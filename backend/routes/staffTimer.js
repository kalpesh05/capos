const express = require('express');

/**
 * Per-Client Staff Timer Router
 * Tracks Article / Senior / Partner time spent per client entity for practice profitability.
 */
function createStaffTimerRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  canAccessBusiness
}) {
  const router = express.Router();

  async function ensureBizAccess(req, businessId, isMock, dbPool) {
    if (isMock || !dbPool) {
      const biz = (mockDb.businesses || []).find(b => Number(b.id) === Number(businessId));
      if (!biz) return { ok: false, status: 404, error: 'Client business not found' };
      if (canAccessBusiness && !(await canAccessBusiness(req, biz))) {
        return { ok: false, status: 403, error: 'Access denied: Business belongs to another tenant' };
      }
      return { ok: true, business: biz };
    }
    const [rows] = await dbPool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (rows.length === 0) return { ok: false, status: 404, error: 'Client business not found' };
    if (canAccessBusiness && !(await canAccessBusiness(req, rows[0]))) {
      return { ok: false, status: 403, error: 'Access denied: Business belongs to another tenant' };
    }
    return { ok: true, business: rows[0] };
  }

  // 1. POST Start Per-Client Timer (auto-stops any active timer for the same user)
  router.post('/start', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { business_id, task_type = 'GST_COMPLIANCE' } = req.body || {};
    if (!business_id) return res.status(400).json({ success: false, error: 'business_id is required' });

    const access = await ensureBizAccess(req, business_id, isMock, dbPool);
    if (!access.ok) return res.status(access.status).json({ success: false, error: access.error });

    const userId = req.user?.id || 1;
    const userName = req.user?.name || 'CA Staff';
    const userRole = req.role || req.user?.role || 'partner_ca';
    const caId = req.ca?.id || userId;
    const nowIso = new Date().toISOString();

    try {
      if (isMock || !dbPool) {
        if (!mockDb.staff_time_logs) mockDb.staff_time_logs = [];
        // Auto-stop any currently running timer for this user
        for (const log of mockDb.staff_time_logs) {
          if (Number(log.user_id) === Number(userId) && log.status === 'running') {
            log.ended_at = nowIso;
            log.duration_seconds = Math.max(1, Math.round((Date.now() - new Date(log.started_at).getTime()) / 1000));
            log.status = 'completed';
          }
        }
        const newLog = {
          id: mockDb.staff_time_logs.length + 1,
          ca_id: caId,
          business_id: Number(business_id),
          business_name: access.business.name,
          user_id: userId,
          user_name: userName,
          user_role: userRole,
          task_type,
          started_at: nowIso,
          ended_at: null,
          duration_seconds: 0,
          status: 'running'
        };
        mockDb.staff_time_logs.unshift(newLog);
        return res.json({ success: true, timer: newLog });
      }

      await dbPool.query(
        `UPDATE staff_time_logs
         SET ended_at = NOW(),
             duration_seconds = GREATEST(1, TIMESTAMPDIFF(SECOND, started_at, NOW())),
             status = 'completed'
         WHERE user_id = ? AND status = 'running'`,
        [userId]
      );
      const [ins] = await dbPool.query(
        `INSERT INTO staff_time_logs (ca_id, business_id, user_id, user_name, user_role, task_type, started_at, status)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), 'running')`,
        [caId, business_id, userId, userName, userRole, task_type]
      );
      const [rows] = await dbPool.query('SELECT * FROM staff_time_logs WHERE id = ?', [ins.insertId]);
      res.json({ success: true, timer: { ...rows[0], business_name: access.business.name } });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. POST Stop Running Timer
  router.post('/stop', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const userId = req.user?.id || 1;
    const { timer_id } = req.body || {};

    try {
      if (isMock || !dbPool) {
        if (!mockDb.staff_time_logs) mockDb.staff_time_logs = [];
        const log = mockDb.staff_time_logs.find(l =>
          (timer_id ? Number(l.id) === Number(timer_id) : Number(l.user_id) === Number(userId)) &&
          l.status === 'running'
        );
        if (!log) return res.status(404).json({ success: false, error: 'No active timer found' });
        log.ended_at = new Date().toISOString();
        log.duration_seconds = Math.max(1, Math.round((Date.now() - new Date(log.started_at).getTime()) / 1000));
        log.status = 'completed';
        return res.json({ success: true, timer: log });
      }

      const [rows] = timer_id
        ? await dbPool.query("SELECT * FROM staff_time_logs WHERE id = ? AND status = 'running'", [timer_id])
        : await dbPool.query("SELECT * FROM staff_time_logs WHERE user_id = ? AND status = 'running' ORDER BY id DESC LIMIT 1", [userId]);

      if (rows.length === 0) return res.status(404).json({ success: false, error: 'No active timer found' });
      const target = rows[0];
      await dbPool.query(
        `UPDATE staff_time_logs
         SET ended_at = NOW(),
             duration_seconds = GREATEST(1, TIMESTAMPDIFF(SECOND, started_at, NOW())),
             status = 'completed'
         WHERE id = ?`,
        [target.id]
      );
      const [updated] = await dbPool.query('SELECT * FROM staff_time_logs WHERE id = ?', [target.id]);
      res.json({ success: true, timer: updated[0] });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. GET Staff Time Summary (active timer + per-client totals)
  router.get('/summary', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const userId = req.user?.id || 1;
    const caId = req.ca?.id || userId;
    const businessId = req.query.business_id ? Number(req.query.business_id) : null;

    try {
      let logs = [];
      if (isMock || !dbPool) {
        logs = (mockDb.staff_time_logs || []).filter(l =>
          (req.role === 'super_admin' || Number(l.ca_id) === Number(caId) || Number(l.user_id) === Number(userId)) &&
          (!businessId || Number(l.business_id) === businessId)
        );
      } else {
        const [rows] = businessId
          ? await dbPool.query('SELECT * FROM staff_time_logs WHERE ca_id = ? AND business_id = ? ORDER BY id DESC LIMIT 200', [caId, businessId])
          : await dbPool.query('SELECT * FROM staff_time_logs WHERE ca_id = ? ORDER BY id DESC LIMIT 200', [caId]);
        logs = rows;
      }

      const activeTimer = logs.find(l => Number(l.user_id) === Number(userId) && l.status === 'running') || null;
      const byBusiness = {};
      for (const l of logs) {
        if (!byBusiness[l.business_id]) {
          byBusiness[l.business_id] = { business_id: l.business_id, total_seconds: 0, entries: 0 };
        }
        byBusiness[l.business_id].total_seconds += Number(l.duration_seconds || 0);
        byBusiness[l.business_id].entries += 1;
      }

      res.json({
        success: true,
        active_timer: activeTimer,
        by_business: Object.values(byBusiness),
        recent_logs: logs.slice(0, 20)
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}

module.exports = createStaffTimerRouter;
