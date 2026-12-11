const express = require('express');

/**
 * Safe-Pay Risk Engine & CA Quota Protection Router
 * Handles vendor risk holding, escrow releases, and fair-use quota tracking.
 */
function createSafePayRouter({ getDbPool, getIsDbMockMode, mockDb, authenticateToken, canAccessBusiness }) {
  const router = express.Router();

  async function verifyVoucherBusinessAccess(req, businessId) {
    if (!canAccessBusiness || !businessId) return true;
    const isDbMockMode = getIsDbMockMode();
    if (isDbMockMode) {
      const biz = (mockDb.businesses || []).find(b => Number(b.id) === Number(businessId));
      return biz ? await canAccessBusiness(req, biz) : false;
    }
    const dbPool = getDbPool();
    const [rows] = await dbPool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (rows.length === 0) return false;
    return await canAccessBusiness(req, rows[0]);
  }

  // 1. GET CA Quota & Overage Status
  router.get('/quota-status', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const caId = req.ca ? req.ca.id : (req.user ? req.user.id : 1);

    if (isDbMockMode) {
      const acc = mockDb.accountants.find(a => a.id === caId) || mockDb.accountants[0] || {};
      const tier = acc.plan_tier || 'trial';
      const quota = acc.monthly_invoice_quota || (tier === 'trial' ? 50 : 500);
      const processed = acc.invoices_processed_this_month || 0;
      const overageRate = acc.overage_rate_per_invoice || 1.50;
      const overage = Math.max(0, processed - quota);
      const remaining = Math.max(0, quota - processed);
      const graceBuffer = tier === 'trial' ? 0 : Math.ceil(quota * 0.10);

      return res.json({
        success: true,
        ca_id: caId,
        firm_name: acc.firm_name || 'Firm Workspace',
        plan_tier: tier,
        billing_mode: acc.billing_mode || 'upi_prepaid',
        billing_status: acc.billing_status || 'active',
        topup_credits: Number(acc.topup_credits || 0),
        unbilled_overage_inr: Number(acc.unbilled_overage_inr || 0),
        grace_buffer: graceBuffer,
        monthly_invoice_quota: quota,
        invoices_processed_this_month: processed,
        invoices_remaining: remaining,
        overage_rate_per_invoice: overageRate,
        is_over_quota: processed > quota,
        overage_invoices: overage,
        estimated_overage_charge: Number((overage * overageRate).toFixed(2)),
        quota_reset_date: acc.quota_reset_date || null
      });
    }

    try {
      const [rows] = await dbPool.query(`
        SELECT id, name, firm_name, plan_tier, monthly_invoice_quota, invoices_processed_this_month,
               overage_rate_per_invoice, billing_mode, billing_status, topup_credits, unbilled_overage_inr, quota_reset_date
        FROM accountants WHERE id = ?
      `, [caId]);

      const acc = (rows && rows.length > 0) ? rows[0] : {};
      const tier = acc.plan_tier || 'trial';
      const quota = acc.monthly_invoice_quota || (tier === 'trial' ? 50 : 500);
      const processed = acc.invoices_processed_this_month || 0;
      const overageRate = acc.overage_rate_per_invoice ? parseFloat(acc.overage_rate_per_invoice) : 1.00;
      const overage = Math.max(0, processed - quota);
      const remaining = Math.max(0, quota - processed);
      const graceBuffer = tier === 'trial' ? 0 : Math.ceil(quota * 0.10);

      res.json({
        success: true,
        ca_id: caId,
        firm_name: acc.firm_name || 'Firm Workspace',
        plan_tier: tier,
        billing_mode: acc.billing_mode || 'upi_prepaid',
        billing_status: acc.billing_status || 'active',
        topup_credits: Number(acc.topup_credits || 0),
        unbilled_overage_inr: Number(acc.unbilled_overage_inr || 0),
        grace_buffer: graceBuffer,
        monthly_invoice_quota: quota,
        invoices_processed_this_month: processed,
        invoices_remaining: remaining,
        overage_rate_per_invoice: overageRate,
        is_over_quota: processed > quota,
        overage_invoices: overage,
        estimated_overage_charge: Number((overage * overageRate).toFixed(2)),
        quota_reset_date: acc.quota_reset_date || null
      });
    } catch (err) {
      console.error('[Quota API Error]', err.message);
      res.status(500).json({ error: 'Failed to retrieve CA quota status' });
    }
  });

  // 2. GET Safe-Pay Vouchers (List & Summary)
  router.get('/vouchers', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const { business_id, status } = req.query;

    if (isDbMockMode) {
      if (business_id && !(await verifyVoucherBusinessAccess(req, business_id))) {
        return res.status(403).json({ error: 'Access denied: Business belongs to another tenant' });
      }
      let accessibleBizIds = null;
      if (!business_id && canAccessBusiness && req.role !== 'super_admin' && req.user?.role !== 'super_admin') {
        accessibleBizIds = new Set();
        for (const b of (mockDb.businesses || [])) {
          if (await canAccessBusiness(req, b)) accessibleBizIds.add(Number(b.id));
        }
      }

      let list = [...(mockDb.safe_pay_vouchers || [])];
      if (business_id) {
        list = list.filter(v => v.business_id == business_id);
      } else if (accessibleBizIds) {
        list = list.filter(v => accessibleBizIds.has(Number(v.business_id)));
      }
      if (status && status !== 'all') {
        list = list.filter(v => v.status === status);
      }

      const allBizVouchers = business_id 
        ? (mockDb.safe_pay_vouchers || []).filter(v => v.business_id == business_id)
        : (accessibleBizIds
            ? (mockDb.safe_pay_vouchers || []).filter(v => accessibleBizIds.has(Number(v.business_id)))
            : (mockDb.safe_pay_vouchers || []));

      const totalHeld = allBizVouchers
        .filter(v => v.status === 'active_hold')
        .reduce((sum, v) => sum + (Number(v.held_tax_amount) || 0), 0);
      const totalReleased = allBizVouchers
        .filter(v => v.status === 'released_in_2b' || v.status === 'manual_release')
        .reduce((sum, v) => sum + (Number(v.held_tax_amount) || 0), 0);
      const totalDisputed = allBizVouchers
        .filter(v => v.status === 'disputed')
        .reduce((sum, v) => sum + (Number(v.held_tax_amount) || 0), 0);

      return res.json({
        success: true,
        summary: {
          total_held: totalHeld,
          total_released: totalReleased,
          total_disputed: totalDisputed,
          active_holds_count: allBizVouchers.filter(v => v.status === 'active_hold').length,
          released_count: allBizVouchers.filter(v => v.status === 'released_in_2b' || v.status === 'manual_release').length,
          disputed_count: allBizVouchers.filter(v => v.status === 'disputed').length,
          total_vouchers: allBizVouchers.length
        },
        vouchers: list
      });
    }

    try {
      if (business_id && !(await verifyVoucherBusinessAccess(req, business_id))) {
        return res.status(403).json({ error: 'Access denied: Business belongs to another tenant' });
      }
      const isSuperAdmin = req.role === 'super_admin' || req.user?.role === 'super_admin';
      const caUserId = req.ca?.id || req.user?.id;

      let query = 'SELECT sp.* FROM safe_pay_vouchers sp JOIN businesses b ON sp.business_id = b.id WHERE 1=1';
      const params = [];
      if (business_id) {
        query += ' AND sp.business_id = ?';
        params.push(business_id);
      } else if (!isSuperAdmin && caUserId) {
        query += ' AND b.ca_id = ?';
        params.push(caUserId);
      }
      if (status && status !== 'all') {
        query += ' AND sp.status = ?';
        params.push(status);
      }
      query += ' ORDER BY sp.created_at DESC';

      const [vouchers] = await dbPool.query(query, params);

      let sumQuery = `
        SELECT 
          SUM(CASE WHEN sp.status = 'active_hold' THEN sp.held_tax_amount ELSE 0 END) AS total_held,
          SUM(CASE WHEN sp.status IN ('released_in_2b', 'manual_release') THEN sp.held_tax_amount ELSE 0 END) AS total_released,
          SUM(CASE WHEN sp.status = 'disputed' THEN sp.held_tax_amount ELSE 0 END) AS total_disputed,
          COUNT(CASE WHEN sp.status = 'active_hold' THEN 1 END) AS active_holds_count,
          COUNT(CASE WHEN sp.status IN ('released_in_2b', 'manual_release') THEN 1 END) AS released_count,
          COUNT(CASE WHEN sp.status = 'disputed' THEN 1 END) AS disputed_count,
          COUNT(*) AS total_vouchers
        FROM safe_pay_vouchers sp
        JOIN businesses b ON sp.business_id = b.id
        WHERE 1=1
      `;
      const sumParams = [];
      if (business_id) {
        sumQuery += ' AND sp.business_id = ?';
        sumParams.push(business_id);
      } else if (!isSuperAdmin && caUserId) {
        sumQuery += ' AND b.ca_id = ?';
        sumParams.push(caUserId);
      }
      const [summaryRows] = await dbPool.query(sumQuery, sumParams);
      const summary = summaryRows[0] || {};

      res.json({
        success: true,
        summary: {
          total_held: parseFloat(summary.total_held || 0),
          total_released: parseFloat(summary.total_released || 0),
          total_disputed: parseFloat(summary.total_disputed || 0),
          active_holds_count: parseInt(summary.active_holds_count || 0),
          released_count: parseInt(summary.released_count || 0),
          disputed_count: parseInt(summary.disputed_count || 0),
          total_vouchers: parseInt(summary.total_vouchers || 0)
        },
        vouchers
      });
    } catch (err) {
      console.error('[Safe-Pay List Error]', err.message);
      res.status(500).json({ error: 'Failed to fetch Safe-Pay vouchers' });
    }
  });

  // 3. POST Release Held Tax Amount (Manual or GSTR-2B Verified)
  router.post('/release/:id', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const voucherId = parseInt(req.params.id, 10);
    const { reason = 'manual_release', notes } = req.body;
    const statusToSet = reason === 'reconciled_in_2b' ? 'released_in_2b' : 'manual_release';

    if (isDbMockMode) {
      const voucher = (mockDb.safe_pay_vouchers || []).find(v => v.id === voucherId);
      if (!voucher) return res.status(404).json({ error: 'Safe-Pay voucher not found' });
      if (!(await verifyVoucherBusinessAccess(req, voucher.business_id))) {
        return res.status(403).json({ error: 'Access denied: Voucher belongs to another tenant' });
      }

      voucher.status = statusToSet;
      voucher.released_at = new Date().toISOString();
      if (notes) voucher.notes = (voucher.notes ? voucher.notes + ' | ' : '') + notes;

      return res.json({
        success: true,
        message: `✅ ₹${voucher.held_tax_amount.toLocaleString('en-IN')} GST released to vendor (${voucher.vendor_name || voucher.vendor_gstin})`,
        voucher
      });
    }

    try {
      const [rows] = await dbPool.query('SELECT * FROM safe_pay_vouchers WHERE id = ?', [voucherId]);
      if (rows.length === 0) return res.status(404).json({ error: 'Safe-Pay voucher not found' });
      const voucher = rows[0];
      if (!(await verifyVoucherBusinessAccess(req, voucher.business_id))) {
        return res.status(403).json({ error: 'Access denied: Voucher belongs to another tenant' });
      }

      await dbPool.query(`
        UPDATE safe_pay_vouchers
        SET status = ?, released_at = NOW(), notes = CONCAT(COALESCE(notes, ''), ' | Released: ', ?)
        WHERE id = ?
      `, [statusToSet, notes || 'Verified for payout', voucherId]);

      // Record audit log
      await dbPool.query(`
        INSERT INTO audit_logs (user_id, user_name, user_role, action_type, entity_type, entity_id, description)
        VALUES (?, ?, ?, 'SAFE_PAY_RELEASE', 'voucher', ?, ?)
      `, [
        req.user ? req.user.id : 1,
        req.user ? req.user.name : 'CA Rajesh Shah',
        req.role || 'partner_ca',
        voucherId.toString(),
        `Released ₹${voucher.held_tax_amount} GST for Vendor ${voucher.vendor_gstin}`
      ]);

      voucher.status = statusToSet;
      voucher.released_at = new Date().toISOString();

      res.json({
        success: true,
        message: `✅ ₹${parseFloat(voucher.held_tax_amount).toLocaleString('en-IN')} GST released to vendor (${voucher.vendor_name || voucher.vendor_gstin})`,
        voucher
      });
    } catch (err) {
      console.error('[Safe-Pay Release Error]', err.message);
      res.status(500).json({ error: 'Failed to release Safe-Pay voucher' });
    }
  });

  // 4. POST Dispute Held Tax Amount
  router.post('/dispute/:id', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const voucherId = parseInt(req.params.id, 10);
    const { notes = 'Supplier non-responsive or refuses GSTR-1 filing' } = req.body;

    if (isDbMockMode) {
      const voucher = (mockDb.safe_pay_vouchers || []).find(v => v.id === voucherId);
      if (!voucher) return res.status(404).json({ error: 'Safe-Pay voucher not found' });
      if (!(await verifyVoucherBusinessAccess(req, voucher.business_id))) {
        return res.status(403).json({ error: 'Access denied: Voucher belongs to another tenant' });
      }

      voucher.status = 'disputed';
      voucher.notes = (voucher.notes ? voucher.notes + ' | Disputed: ' : 'Disputed: ') + notes;

      return res.json({
        success: true,
        message: `⚠️ Voucher #${voucherId} marked as DISPUTED. GST payout blocked.`,
        voucher
      });
    }

    try {
      const [rows] = await dbPool.query('SELECT * FROM safe_pay_vouchers WHERE id = ?', [voucherId]);
      if (rows.length === 0) return res.status(404).json({ error: 'Safe-Pay voucher not found' });
      const voucher = rows[0];
      if (!(await verifyVoucherBusinessAccess(req, voucher.business_id))) {
        return res.status(403).json({ error: 'Access denied: Voucher belongs to another tenant' });
      }

      await dbPool.query(`
        UPDATE safe_pay_vouchers
        SET status = 'disputed', notes = CONCAT(COALESCE(notes, ''), ' | Disputed: ', ?)
        WHERE id = ?
      `, [notes, voucherId]);

      voucher.status = 'disputed';
      res.json({
        success: true,
        message: `⚠️ Voucher #${voucherId} marked as DISPUTED. GST payout blocked.`,
        voucher
      });
    } catch (err) {
      console.error('[Safe-Pay Dispute Error]', err.message);
      res.status(500).json({ error: 'Failed to dispute Safe-Pay voucher' });
    }
  });

  return router;
}

module.exports = createSafePayRouter;
