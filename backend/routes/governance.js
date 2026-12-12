const express = require('express');
const bcrypt = require('bcryptjs');
const { verifyAuditHashChain } = require('../services/aiSecurityShield');

/**
 * Partner Governance, ICAI SA 230 Audit Trail & Firm Team Management Router.
 */
function createGovernanceRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  logCaAuditAction
}) {
  const router = express.Router();

  function isPartner(req) {
    const r = req.role || req.user?.role;
    return r === 'partner_ca' || r === 'ca' || r === 'super_admin';
  }

  // 1. GET ICAI SA 230 Audit Logs (firm-wide)
  router.get('/audit-logs', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { action_type, user_role } = req.query;

    try {
      let logs = [];
      if (isMock || !dbPool) {
        logs = [...(mockDb.audit_logs || [])];
      } else {
        const [rows] = await dbPool.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200');
        logs = rows;
      }
      if (action_type && action_type !== 'all') {
        logs = logs.filter(l => l.action_type === action_type);
      }
      if (user_role && user_role !== 'all') {
        logs = logs.filter(l => l.user_role === user_role);
      }
      res.json({ success: true, count: logs.length, logs });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. GET Firm Team Members
  router.get('/team', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const CA_ROLES = new Set(['partner_ca', 'article_assistant', 'senior_manager', 'ca']);

    try {
      if (isMock || !dbPool) {
        const members = (mockDb.users || [])
          .filter(u => CA_ROLES.has(u.role))
          .map(({ password_plain, password_hash, ...safe }) => safe);
        return res.json({ success: true, members });
      }
      const [rows] = await dbPool.query(
        'SELECT id, name, firm_name, email, phone, role, status, created_at FROM accountants ORDER BY id ASC'
      );
      res.json({ success: true, members: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. POST Add / Invite Firm Staff Member (Partner CA only)
  router.post('/team', authenticateToken, async (req, res) => {
    if (!isPartner(req)) {
      return res.status(403).json({ success: false, error: 'Only a CA Partner can add team members' });
    }
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { name, email, phone = '9999999999', role = 'article_assistant', password = 'temp123' } = req.body || {};

    if (!name || !email) {
      return res.status(400).json({ success: false, error: 'name and email are required' });
    }
    const allowedRoles = ['article_assistant', 'senior_manager', 'partner_ca'];
    const safeRole = allowedRoles.includes(role) ? role : 'article_assistant';

    try {
      if (isMock || !dbPool) {
        if (!mockDb.users) mockDb.users = [];
        const dup = mockDb.users.find(u => u.email.toLowerCase() === String(email).trim().toLowerCase());
        if (dup) return res.status(409).json({ success: false, error: 'Email already registered' });

        const nextId = mockDb.users.reduce((m, u) => Math.max(m, Number(u.id || 0)), 0) + 1;
        const newUser = {
          id: nextId,
          name: String(name).trim(),
          email: String(email).trim().toLowerCase(),
          phone: String(phone).trim(),
          role: safeRole,
          organization: req.user?.organization || 'Shah & Associates',
          password_plain: password,
          status: 'active',
          created_at: new Date().toISOString()
        };
        mockDb.users.push(newUser);
        const { password_plain, ...safe } = newUser;
        if (typeof logCaAuditAction === 'function') {
          await logCaAuditAction(
            req.user?.id || 1,
            req.user?.name || 'CA Partner',
            'partner_ca',
            'TEAM_MEMBER_ADDED',
            'accountant',
            String(newUser.id),
            `Added ${newUser.name} (${safeRole}) to CA firm team.`
          );
        }
        return res.status(201).json({ success: true, member: safe });
      }

      const hash = await bcrypt.hash(String(password), 10);
      const [ins] = await dbPool.query(
        `INSERT INTO accountants (name, firm_name, email, phone, password_hash, role, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`,
        [String(name).trim(), req.user?.organization || 'CA Firm', String(email).trim().toLowerCase(), String(phone).trim(), hash, safeRole]
      );
      const [rows] = await dbPool.query('SELECT id, name, firm_name, email, phone, role, status, created_at FROM accountants WHERE id = ?', [ins.insertId]);
      res.status(201).json({ success: true, member: rows[0] });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. PATCH Toggle Staff Member Status (active / suspended)
  router.patch('/team/:userId/status', authenticateToken, async (req, res) => {
    if (!isPartner(req)) {
      return res.status(403).json({ success: false, error: 'Only a CA Partner can update team status' });
    }
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const userId = Number(req.params.userId);
    const nextStatus = req.body?.status === 'suspended' ? 'suspended' : 'active';

    try {
      if (isMock || !dbPool) {
        const user = (mockDb.users || []).find(u => Number(u.id) === userId);
        if (!user) return res.status(404).json({ success: false, error: 'Team member not found' });
        user.status = nextStatus;
        const { password_plain, password_hash, ...safe } = user;
        return res.json({ success: true, member: safe });
      }
      await dbPool.query('UPDATE accountants SET status = ? WHERE id = ?', [nextStatus, userId]);
      res.json({ success: true, user_id: userId, status: nextStatus });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 5. GET Verify Tamper-Evident SHA-256 Hash Chain on SA 230 Audit Logs
  router.get('/audit-logs/verify', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const logs = (isMock || !dbPool)
        ? (mockDb.audit_logs || [])
        : (await dbPool.query('SELECT * FROM audit_logs ORDER BY id ASC LIMIT 500'))[0];
      const verification = verifyAuditHashChain(logs);
      res.json({ success: true, ...verification });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6. GET/PUT Firm AI & Data Exfiltration Security Policy
  router.get('/security-policy', authenticateToken, (req, res) => {
    const policy = mockDb.ca_firm_security_policy || {
      ai_pii_redaction: true,
      restrict_article_bulk_export: true,
      sa230_hash_chaining: true,
      zero_data_monetization: true
    };
    res.json({ success: true, policy });
  });

  router.put('/security-policy', authenticateToken, async (req, res) => {
    if (!isPartner(req)) {
      return res.status(403).json({ success: false, error: 'Only a CA Partner can modify firm security policy' });
    }
    const incoming = req.body?.policy || req.body || {};
    mockDb.ca_firm_security_policy = {
      ai_pii_redaction: Boolean(incoming.ai_pii_redaction ?? true),
      restrict_article_bulk_export: Boolean(incoming.restrict_article_bulk_export ?? true),
      sa230_hash_chaining: true,
      zero_data_monetization: true
    };
    if (typeof logCaAuditAction === 'function') {
      await logCaAuditAction(
        req.user?.id || 1,
        req.user?.name || 'CA Partner',
        'partner_ca',
        'SECURITY_POLICY_UPDATED',
        'ca_firm_settings',
        '1',
        `Updated AI PII Redaction (${mockDb.ca_firm_security_policy.ai_pii_redaction}) & Article Bulk Export Guard (${mockDb.ca_firm_security_policy.restrict_article_bulk_export}).`
      );
    }
    res.json({ success: true, policy: mockDb.ca_firm_security_policy });
  });

  return router;
}

module.exports = createGovernanceRouter;
