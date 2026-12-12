const express = require('express');

/**
 * Client TDS (26Q/24Q + Challan 281) & CA Statutory Due-Date Calendar Router.
 */
const TDS_SECTION_RATES = {
  '194C_IND': { label: '194C - Contractor (Ind/HUF)', rate: 1, form: '26Q' },
  '194C_CO': { label: '194C - Contractor (Company/Firm)', rate: 2, form: '26Q' },
  '194J_TECH': { label: '194J(a) - Technical Services', rate: 2, form: '26Q' },
  '194J_PROF': { label: '194J(b) - Professional Fees', rate: 10, form: '26Q' },
  '194H': { label: '194H - Commission / Brokerage', rate: 2, form: '26Q' },
  '194I_RENT': { label: '194I(b) - Land/Building Rent', rate: 10, form: '26Q' },
  '192': { label: '192 - Salary TDS', rate: 10, form: '24Q' }
};

function createTdsAndCalendarRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  canAccessBusiness,
  logCaAuditAction
}) {
  const router = express.Router();

  async function ensureBiz(req, businessId, isMock, dbPool) {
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

  // 1. GET Client TDS Deductions & Challan 281 Summary
  router.get('/tds/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const access = await ensureBiz(req, req.params.businessId, isMock, dbPool);
    if (!access.ok) return res.status(access.status).json({ success: false, error: access.error });

    if (!mockDb.tds_deductions) mockDb.tds_deductions = [];
    const items = mockDb.tds_deductions.filter(d => Number(d.business_id) === Number(access.business.id));

    const summary = {
      total_deducted: Number(items.reduce((s, i) => s + Number(i.tds_amount || 0), 0).toFixed(2)),
      deposited_total: Number(items.filter(i => i.challan_status === 'DEPOSITED').reduce((s, i) => s + Number(i.tds_amount || 0), 0).toFixed(2)),
      pending_challan_total: Number(items.filter(i => i.challan_status !== 'DEPOSITED').reduce((s, i) => s + Number(i.tds_amount || 0), 0).toFixed(2)),
      count: items.length
    };

    res.json({
      success: true,
      business_id: access.business.id,
      sections: TDS_SECTION_RATES,
      summary,
      items
    });
  });

  // 2. POST Record TDS Deduction
  router.post('/tds/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const access = await ensureBiz(req, req.params.businessId, isMock, dbPool);
    if (!access.ok) return res.status(access.status).json({ success: false, error: access.error });

    const {
      deductee_name,
      deductee_pan,
      section_code = '194J_PROF',
      gross_amount,
      payment_date = new Date().toISOString().slice(0, 10)
    } = req.body || {};

    if (!deductee_name || !gross_amount) {
      return res.status(400).json({ success: false, error: 'deductee_name and gross_amount are required' });
    }

    const secInfo = TDS_SECTION_RATES[section_code] || TDS_SECTION_RATES['194J_PROF'];
    const gross = Number(gross_amount) || 0;
    const tdsAmount = Number(((gross * secInfo.rate) / 100).toFixed(2));
    const netPaid = Number((gross - tdsAmount).toFixed(2));

    if (!mockDb.tds_deductions) mockDb.tds_deductions = [];
    const entry = {
      id: mockDb.tds_deductions.length + 1,
      business_id: access.business.id,
      deductee_name: String(deductee_name).trim(),
      deductee_pan: deductee_pan ? String(deductee_pan).trim().toUpperCase() : null,
      section_code,
      section_label: secInfo.label,
      return_form: secInfo.form,
      tds_rate: secInfo.rate,
      gross_amount: gross,
      tds_amount: tdsAmount,
      net_paid: netPaid,
      payment_date,
      challan_status: 'PENDING_CHALLAN_281',
      bsr_code: null,
      challan_serial: null,
      created_at: new Date().toISOString()
    };
    mockDb.tds_deductions.unshift(entry);

    if (typeof logCaAuditAction === 'function') {
      await logCaAuditAction(
        req.user?.id || 1,
        req.user?.name || 'CA Staff',
        req.role || 'partner_ca',
        'TDS_DEDUCTION_RECORDED',
        'tds_deduction',
        String(entry.id),
        `Recorded ${secInfo.label} TDS of ₹${tdsAmount} on ₹${gross} for ${entry.deductee_name}.`
      );
    }

    res.status(201).json({ success: true, entry });
  });

  // 3. POST Record Challan 281 Deposit
  router.post('/tds/:deductionId/challan', authenticateToken, async (req, res) => {
    const id = Number(req.params.deductionId);
    const { bsr_code = '0510002', challan_serial = 'CH281001', deposit_date = new Date().toISOString().slice(0, 10) } = req.body || {};
    if (!mockDb.tds_deductions) mockDb.tds_deductions = [];
    const entry = mockDb.tds_deductions.find(d => Number(d.id) === id);
    if (!entry) return res.status(404).json({ success: false, error: 'TDS deduction record not found' });

    entry.challan_status = 'DEPOSITED';
    entry.bsr_code = bsr_code;
    entry.challan_serial = challan_serial;
    entry.deposit_date = deposit_date;

    res.json({ success: true, entry });
  });

  // 4. GET CA Statutory Due-Date Calendar (GST + TDS + Advance Tax + ROC/MCA)
  router.get('/calendar', authenticateToken, (req, res) => {
    const now = new Date();
    const yr = now.getFullYear();
    const mo = now.getMonth(); // 0-indexed
    const pad = (n) => String(n).padStart(2, '0');
    const nextMonthYr = mo === 11 ? yr + 1 : yr;
    const nextMonth = mo === 11 ? 1 : mo + 2;

    const deadlines = [
      { id: 'tds-281', domain: 'TDS', title: 'TDS / TCS Monthly Deposit (Challan 281)', due_date: `${nextMonthYr}-${pad(nextMonth)}-07`, applicability: 'All Tax Deductors' },
      { id: 'gstr-1', domain: 'GST', title: 'GSTR-1 Monthly Outward Return', due_date: `${nextMonthYr}-${pad(nextMonth)}-11`, applicability: 'Regular GST Taxpayers' },
      { id: 'gstr-2b', domain: 'GST', title: 'GSTR-2B Auto-Draft & IMS Cut-off', due_date: `${nextMonthYr}-${pad(nextMonth)}-14`, applicability: 'All Regular GSTINs' },
      { id: 'gstr-3b', domain: 'GST', title: 'GSTR-3B Monthly Summary & Tax Payment', due_date: `${nextMonthYr}-${pad(nextMonth)}-20`, applicability: 'Regular GST Taxpayers' },
      { id: 'adv-tax', domain: 'INCOME_TAX', title: 'Advance Tax Quarterly Installment', due_date: `${yr}-12-15`, applicability: 'Tax Liability >= ₹10,000' },
      { id: 'gstr-9', domain: 'GST', title: 'GSTR-9 & 9C Annual Return / Reconciliation', due_date: `${yr}-12-31`, applicability: 'Turnover > ₹2 Cr / ₹5 Cr' },
      { id: 'tds-26q', domain: 'TDS', title: 'Quarterly TDS Returns (Form 24Q / 26Q / 27Q)', due_date: `${yr + 1}-01-31`, applicability: 'All TAN Holders' },
      { id: 'roc-aoc4', domain: 'ROC_MCA', title: 'ROC Form AOC-4 & MGT-7 Annual Filings', due_date: `${yr}-10-30`, applicability: 'Pvt Ltd / OPC / LLP' }
    ].map((d) => {
      const daysLeft = Math.ceil((new Date(d.due_date).getTime() - now.getTime()) / 86400000);
      return {
        ...d,
        days_remaining: daysLeft,
        urgency: daysLeft < 0 ? 'OVERDUE' : daysLeft <= 7 ? 'CRITICAL_7D' : daysLeft <= 30 ? 'DUE_SOON' : 'UPCOMING'
      };
    }).sort((a, b) => a.days_remaining - b.days_remaining);

    res.json({ success: true, count: deadlines.length, deadlines });
  });

  return router;
}

module.exports = createTdsAndCalendarRouter;
