const express = require('express');
const {
  encryptVaultPayload,
  decryptVaultPayload,
  computeNoticeUrgency,
  fetchGstinFilingStatus,
  pullGstr2bAndIms,
  pullAdditionalNotices
} = require('../services/gspService');
const { reconcileBooksVsGstr2b } = require('../services/reconciliationEngine');
const { enqueueJob, getJobStatus } = require('../services/jobQueue');

/**
 * GSP Automation & IMS (Invoice Management System) Action Queue Router.
 */
function createGspImsRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  canAccessBusiness,
  logCaAuditAction
}) {
  const router = express.Router();

  async function loadBusiness(businessId, isMock, dbPool) {
    const id = Number(businessId);
    if (!id) return null;
    if (isMock || !dbPool) {
      return (mockDb.businesses || []).find(b => Number(b.id) === id) || null;
    }
    const [rows] = await dbPool.query('SELECT * FROM businesses WHERE id = ?', [id]);
    return rows[0] || null;
  }

  async function getAccessibleBusinesses(req, isMock, dbPool) {
    if (isMock || !dbPool) {
      const list = [];
      for (const b of mockDb.businesses || []) {
        if (await canAccessBusiness(req, b)) list.push(b);
      }
      return list;
    }
    const [rows] = await dbPool.query('SELECT * FROM businesses ORDER BY name ASC');
    const accessible = [];
    for (const b of rows) {
      if (await canAccessBusiness(req, b)) accessible.push(b);
    }
    return accessible;
  }

  function maskVault(biz) {
    let decoded = null;
    if (biz?.gsp_vault_encrypted) {
      try { decoded = decryptVaultPayload(biz.gsp_vault_encrypted); } catch { decoded = null; }
    }
    return {
      business_id: biz.id,
      business_name: biz.name,
      gstin: biz.gstin || null,
      has_credentials: Boolean(biz?.gsp_vault_encrypted && decoded),
      gsp_provider: decoded?.gsp_provider || biz?.gsp_provider || 'sandbox',
      gst_username: decoded?.gst_username ? `${String(decoded.gst_username).slice(0, 3)}***` : null,
      gstr1_last_filed: biz?.gstr1_last_filed || null,
      gstr3b_last_filed: biz?.gstr3b_last_filed || null,
      last_gsp_sync_at: biz?.last_gsp_sync_at || null
    };
  }

  // 1. GET Encrypted GSP Vault metadata (never exposes raw password/secret)
  router.get('/vault/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }
      res.json({ success: true, vault: maskVault(biz) });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. PUT Save AES-256-GCM encrypted GSP / GST Portal credentials
  router.put('/vault/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { gst_username, gst_password, gsp_provider = 'sandbox', api_key } = req.body || {};

    if (!gst_username || !String(gst_username).trim()) {
      return res.status(400).json({ success: false, error: 'gst_username is required' });
    }

    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      const encrypted = encryptVaultPayload({
        gst_username: String(gst_username).trim(),
        gst_password: gst_password ? String(gst_password) : undefined,
        gsp_provider: String(gsp_provider).trim(),
        api_key: api_key ? String(api_key).trim() : undefined,
        updated_at: new Date().toISOString()
      });

      if (isMock || !dbPool) {
        biz.gsp_vault_encrypted = encrypted;
        biz.gsp_provider = String(gsp_provider).trim();
      } else {
        await dbPool.query(
          'UPDATE businesses SET gsp_vault_encrypted = ?, gsp_provider = ? WHERE id = ?',
          [encrypted, String(gsp_provider).trim(), biz.id]
        );
        biz.gsp_vault_encrypted = encrypted;
        biz.gsp_provider = String(gsp_provider).trim();
      }

      if (typeof logCaAuditAction === 'function') {
        await logCaAuditAction(
          req.user?.id || 1,
          req.user?.name || 'CA Partner',
          req.role || 'partner_ca',
          'GSP_VAULT_UPDATED',
          'business',
          String(biz.id),
          `Updated AES-256-GCM encrypted GSP credentials (${gsp_provider}) for ${biz.name}.`
        );
      }

      res.json({ success: true, vault: maskVault(biz) });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. GET Pre-Payment / Live GSTIN GSTR-1 & GSTR-3B Last-Filed Status
  router.get('/gstin-filing-status/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }
      const targetGstin = req.query.gstin || biz.gstin;
      const status = await fetchGstinFilingStatus(targetGstin, biz.gsp_provider || 'sandbox');
      if (!req.query.gstin) {
        if (isMock || !dbPool) {
          biz.gstr1_last_filed = status.gstr1_last_filed;
          biz.gstr3b_last_filed = status.gstr3b_last_filed;
        } else {
          await dbPool.query(
            'UPDATE businesses SET gstr1_last_filed = ?, gstr3b_last_filed = ? WHERE id = ?',
            [status.gstr1_last_filed, status.gstr3b_last_filed, biz.id]
          );
        }
      }
      res.json({ success: true, business_id: biz.id, filing_status: status });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  async function syncSingleClient(biz, filingPeriod, isMock, dbPool) {
    const filingStatus = await fetchGstinFilingStatus(biz.gstin, biz.gsp_provider || 'sandbox');
    const nowIso = new Date().toISOString();

    let new2bCount = 0;
    let newNoticesCount = 0;

    if (isMock || !dbPool) {
      if (!mockDb.gstr2b_records) mockDb.gstr2b_records = [];
      const existing2b = mockDb.gstr2b_records.filter(
        r => Number(r.business_id) === Number(biz.id) && r.filing_period === filingPeriod
      );
      if (existing2b.length === 0) {
        const pulled = await pullGstr2bAndIms(biz, filingPeriod, []);
        mockDb.gstr2b_records.push(...pulled);
        new2bCount = pulled.length;
      }

      if (!mockDb.gst_notices) mockDb.gst_notices = [];
      const pulledNotices = await pullAdditionalNotices(biz, mockDb.gst_notices);
      if (pulledNotices.length > 0) {
        mockDb.gst_notices.unshift(...pulledNotices);
        newNoticesCount = pulledNotices.length;
      }

      biz.gstr1_last_filed = filingStatus.gstr1_last_filed;
      biz.gstr3b_last_filed = filingStatus.gstr3b_last_filed;
      biz.last_gsp_sync_at = nowIso;
    } else {
      await dbPool.query(
        'UPDATE businesses SET gstr1_last_filed = ?, gstr3b_last_filed = ?, last_gsp_sync_at = NOW() WHERE id = ?',
        [filingStatus.gstr1_last_filed, filingStatus.gstr3b_last_filed, biz.id]
      );
    }

    return {
      business_id: biz.id,
      business_name: biz.name,
      filing_status: filingStatus,
      new_2b_invoices: new2bCount,
      new_notices: newNoticesCount
    };
  }

  // 4. POST Immediate Single-Client GSP Sync (2B/IMS + Additional Notices + 1/3B Status)
  router.post('/poll-client/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const filingPeriod = req.body?.filing_period || req.query.fp || '072026';
    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }
      const syncResult = await syncSingleClient(biz, filingPeriod, isMock, dbPool);
      res.json({ success: true, ...syncResult });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 5. POST Overnight Multi-Client GSP Poll (Async Background Job)
  router.post('/poll-all', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const filingPeriod = req.body?.filing_period || '072026';
    const caId = req.ca?.id || req.user?.id || 1;

    try {
      const clients = await getAccessibleBusinesses(req, isMock, dbPool);
      const job = enqueueJob({
        caId,
        jobType: 'GSP_OVERNIGHT_POLL',
        payload: { filing_period: filingPeriod, client_count: clients.length },
        handler: async (setProgress) => {
          const results = [];
          let total2b = 0;
          let totalNotices = 0;
          for (let i = 0; i < clients.length; i++) {
            const r = await syncSingleClient(clients[i], filingPeriod, isMock, dbPool);
            results.push(r);
            total2b += r.new_2b_invoices;
            totalNotices += r.new_notices;
            setProgress(Math.min(95, Math.round(((i + 1) / Math.max(1, clients.length)) * 90)));
          }
          return {
            clients_polled: clients.length,
            new_2b_invoices: total2b,
            new_notices: totalNotices,
            completed_at: new Date().toISOString()
          };
        }
      });

      res.json({
        success: true,
        job_id: job.id,
        status: job.status,
        clients_queued: clients.length
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6. GET Overnight Poll Job Status
  router.get('/poll-status/:jobId', authenticateToken, (req, res) => {
    const job = getJobStatus(req.params.jobId);
    if (!job) return res.status(404).json({ success: false, error: 'Poll job not found' });
    res.json({ success: true, job });
  });

  // 7. GET IMS Action Queue for a Business (GSTR-2B + Fuzzy Match + IMS Action)
  router.get('/ims/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const fp = req.query.fp || '072026';
    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      let booksInvoices = [];
      let gstr2bInvoices = [];

      if (isMock || !dbPool) {
        booksInvoices = (mockDb.invoices || []).filter(
          i => Number(i.business_id) === Number(biz.id) && i.extraction_status !== 'needs_review'
        );
        gstr2bInvoices = (mockDb.gstr2b_records || []).filter(
          r => Number(r.business_id) === Number(biz.id) && (!fp || r.filing_period === fp)
        );
      } else {
        const [bRows] = await dbPool.query(
          'SELECT * FROM invoices WHERE business_id = ? AND extraction_status != "needs_review"',
          [biz.id]
        );
        booksInvoices = bRows;
        const [gRows] = await dbPool.query(
          `SELECT gi.* FROM gstr2b_invoices gi
           JOIN gstr2b_uploads gu ON gi.upload_id = gu.id
           WHERE gu.business_id = ? AND gu.filing_period = ?`,
          [biz.id, fp]
        );
        gstr2bInvoices = gRows;
      }

      const { summary, buckets } = reconcileBooksVsGstr2b(booksInvoices, gstr2bInvoices, [], {
        amountTolerance: 2.0,
        dateWindowDays: 7
      });

      const items = [];
      for (const m of buckets.matched || []) {
        const portal = m.gstr2b_invoice || m.gstr2b || m;
        items.push({
          ...portal,
          id: portal.id || m.book_invoice?.id,
          recon_status: 'MATCHED',
          book_invoice_number: m.book_invoice?.invoice_number || null,
          ims_action: portal.ims_action || 'PENDING'
        });
      }
      for (const mm of (buckets.mismatch_value || buckets.mismatch || [])) {
        const portal = mm.gstr2b_invoice || mm.gstr2b || mm;
        items.push({
          ...portal,
          id: portal.id || mm.book_invoice?.id,
          recon_status: 'AMOUNT_MISMATCH',
          book_total: mm.book_invoice?.total_amount,
          ims_action: portal.ims_action || 'PENDING'
        });
      }
      for (const mib of (buckets.in_2b_missing_in_books || buckets.missing_in_books || [])) {
        const portal = mib.gstr2b_invoice || mib;
        items.push({
          ...portal,
          id: portal.id,
          recon_status: 'MISSING_IN_BOOKS',
          ims_action: portal.ims_action || 'PENDING'
        });
      }

      const imsCounts = {
        total: items.length,
        pending: items.filter(i => i.ims_action === 'PENDING').length,
        accepted: items.filter(i => i.ims_action === 'ACCEPTED').length,
        rejected: items.filter(i => i.ims_action === 'REJECTED').length,
        matched_ready: items.filter(i => i.recon_status === 'MATCHED' && i.ims_action === 'PENDING').length
      };

      res.json({
        success: true,
        business_id: biz.id,
        filing_period: fp,
        summary,
        ims_counts: imsCounts,
        missing_in_2b: buckets.in_books_missing_in_2b || [],
        items
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 8. POST Bulk IMS Action (ACCEPTED / REJECTED / PENDING)
  router.post('/ims/bulk-action', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { business_id, record_ids = [], action = 'ACCEPTED', reason = '' } = req.body || {};

    const ALLOWED_ACTIONS = ['ACCEPTED', 'REJECTED', 'PENDING'];
    if (!business_id) return res.status(400).json({ success: false, error: 'business_id is required' });
    if (!ALLOWED_ACTIONS.includes(action)) {
      return res.status(400).json({ success: false, error: `Invalid IMS action. Must be: ${ALLOWED_ACTIONS.join(', ')}` });
    }
    const ids = Array.isArray(record_ids) ? record_ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) {
      return res.status(400).json({ success: false, error: 'record_ids array is required' });
    }

    try {
      const biz = await loadBusiness(business_id, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      const actorName = req.user?.name || req.ca?.name || 'CA Partner';
      const nowIso = new Date().toISOString();
      let updatedCount = 0;

      if (isMock || !dbPool) {
        for (const rec of mockDb.gstr2b_records || []) {
          if (Number(rec.business_id) === Number(biz.id) && ids.includes(Number(rec.id))) {
            rec.ims_action = action;
            rec.ims_action_at = nowIso;
            rec.ims_action_by = actorName;
            if (reason) rec.ims_reason = reason;
            updatedCount++;
          }
        }
      } else {
        const placeholders = ids.map(() => '?').join(',');
        const [result] = await dbPool.query(
          `UPDATE gstr2b_invoices gi
           JOIN gstr2b_uploads gu ON gi.upload_id = gu.id
           SET gi.ims_action = ?, gi.ims_action_at = NOW(), gi.ims_action_by = ?
           WHERE gu.business_id = ? AND gi.id IN (${placeholders})`,
          [action, actorName, biz.id, ...ids]
        );
        updatedCount = result.affectedRows || 0;
      }

      if (typeof logCaAuditAction === 'function') {
        await logCaAuditAction(
          req.user?.id || 1,
          actorName,
          req.role || 'partner_ca',
          `IMS_BULK_${action}`,
          'gstr2b_ims',
          String(biz.id),
          `${actorName} marked ${updatedCount} IMS record(s) as ${action} for ${biz.name}.`
        );
      }

      res.json({
        success: true,
        business_id: biz.id,
        action,
        updated_count: updatedCount
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 9. GET 30-Day Notice Deadline Countdown Alerts across all accessible clients
  router.get('/notices/alerts', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const clients = await getAccessibleBusinesses(req, isMock, dbPool);
      const clientMap = new Map(clients.map(c => [Number(c.id), c]));

      let notices = [];
      if (isMock || !dbPool) {
        notices = (mockDb.gst_notices || []).filter(n => clientMap.has(Number(n.business_id)));
      } else {
        const bizIds = Array.from(clientMap.keys());
        if (bizIds.length > 0) {
          const placeholders = bizIds.map(() => '?').join(',');
          const [rows] = await dbPool.query(
            `SELECT * FROM gst_notices WHERE business_id IN (${placeholders}) ORDER BY due_date ASC`,
            bizIds
          );
          notices = rows;
        }
      }

      const enriched = notices
        .filter(n => n.status !== 'replied' && n.status !== 'closed')
        .map(n => {
          const urgency = computeNoticeUrgency(n.due_date);
          const biz = clientMap.get(Number(n.business_id));
          return {
            ...n,
            business_name: biz?.name || `Client #${n.business_id}`,
            gstin: biz?.gstin || null,
            ...urgency
          };
        })
        .sort((a, b) => (a.days_remaining ?? 999) - (b.days_remaining ?? 999));

      res.json({
        success: true,
        total_open: enriched.length,
        urgent_30d_count: enriched.filter(n => n.alert_level !== 'NORMAL').length,
        alerts: enriched
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}

module.exports = createGspImsRouter;
