const express = require('express');
const {
  buildMultiGstinPanMatrix,
  reconcileEcommerceTcs,
  buildGstr9AnnualTieOut
} = require('../services/annualAndTcsEngine');
const { parseTabularInput } = require('../services/excelAutoMapper');

/**
 * P2 v2 Compliance Router:
 * - Multi-GSTIN PAN-level Consolidation
 * - E-Commerce TCS (GSTR-8 / Sec 52) Reconciler
 * - GSTR-9 & 9C 12-Month Annual Tie-Out & CSV Export
 */
function createV2ComplianceRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  canAccessBusiness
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

  // 1. GET Multi-GSTIN PAN-level Matrix
  router.get('/multi-gstin/summary', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const businesses = await getAccessibleBusinesses(req, isMock, dbPool);
      const bizIds = businesses.map(b => Number(b.id));
      let invoices = [];
      if (isMock || !dbPool) {
        invoices = (mockDb.invoices || []).filter(i => bizIds.includes(Number(i.business_id)));
      } else if (bizIds.length > 0) {
        const placeholders = bizIds.map(() => '?').join(',');
        const [rows] = await dbPool.query(`SELECT * FROM invoices WHERE business_id IN (${placeholders})`, bizIds);
        invoices = rows;
      }

      const panGroups = buildMultiGstinPanMatrix(businesses, invoices);
      res.json({
        success: true,
        pan_count: panGroups.length,
        total_gstins: businesses.length,
        pan_groups: panGroups
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. POST E-Commerce TCS (GSTR-8) Reconciliation
  router.post('/ecommerce-tcs/reconcile', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const {
      business_id,
      marketplace = 'Amazon',
      tcs_rate = 0.5,
      tcs_records,
      csv_text
    } = req.body || {};

    if (!business_id) return res.status(400).json({ success: false, error: 'business_id is required' });

    try {
      const biz = await loadBusiness(business_id, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      let parsedRecords = Array.isArray(tcs_records) ? tcs_records : [];
      if (parsedRecords.length === 0 && csv_text) {
        const grid = parseTabularInput({ csvText: csv_text, fileName: 'gstr8.csv' });
        if (grid.length >= 2) {
          const headers = grid[0].map(h => h.toLowerCase());
          const idxGross = headers.findIndex(h => h.includes('gross'));
          const idxRet = headers.findIndex(h => h.includes('return'));
          const idxNet = headers.findIndex(h => h.includes('net'));
          const idxTcs = headers.findIndex(h => h.includes('tcs'));
          const idxPeriod = headers.findIndex(h => h.includes('period') || h.includes('month'));
          parsedRecords = grid.slice(1).map(r => ({
            marketplace,
            period: idxPeriod >= 0 ? r[idxPeriod] : '072026',
            gross_sales: idxGross >= 0 ? parseFloat(String(r[idxGross]).replace(/[₹,\s]/g, '')) || 0 : 0,
            sales_returns: idxRet >= 0 ? parseFloat(String(r[idxRet]).replace(/[₹,\s]/g, '')) || 0 : 0,
            net_taxable_value: idxNet >= 0 ? parseFloat(String(r[idxNet]).replace(/[₹,\s]/g, '')) || undefined : undefined,
            tcs_amount: idxTcs >= 0 ? parseFloat(String(r[idxTcs]).replace(/[₹,\s]/g, '')) || undefined : undefined
          }));
        }
      }

      if (parsedRecords.length === 0) {
        parsedRecords = [
          {
            marketplace,
            operator_gstin: marketplace === 'Flipkart' ? '29AABCF1234M1Z1' : '29AABCA1234E1Z5',
            period: '072026',
            gross_sales: 450000,
            sales_returns: 30000,
            net_taxable_value: 420000,
            tcs_amount: Number(((420000 * Number(tcs_rate)) / 100).toFixed(2))
          }
        ];
      }

      let bookSales = [];
      if (isMock || !dbPool) {
        bookSales = (mockDb.invoices || []).filter(
          i => Number(i.business_id) === Number(biz.id) &&
            String(i.voucher_type || i.direction || '').toLowerCase().includes('sale')
        );
      } else {
        const [rows] = await dbPool.query(
          "SELECT * FROM invoices WHERE business_id = ? AND LOWER(COALESCE(voucher_type, '')) LIKE '%sale%'",
          [biz.id]
        );
        bookSales = rows;
      }

      const reconciliation = reconcileEcommerceTcs({
        marketplace,
        gstr8Records: parsedRecords,
        bookSalesInvoices: bookSales,
        tcsRate: Number(tcs_rate)
      });

      res.json({ success: true, business_id: biz.id, business_name: biz.name, reconciliation });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. GET 12-Month GSTR-9 & 9C Annual Tie-Out
  router.get('/gstr9/tie-out/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const fy = req.query.fy || '2026-27';

    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      let invoices = [];
      let gstr2bRecords = [];
      if (isMock || !dbPool) {
        invoices = (mockDb.invoices || []).filter(i => Number(i.business_id) === Number(biz.id));
        gstr2bRecords = (mockDb.gstr2b_records || []).filter(r => Number(r.business_id) === Number(biz.id));
      } else {
        const [invRows] = await dbPool.query('SELECT * FROM invoices WHERE business_id = ?', [biz.id]);
        invoices = invRows;
        const [gRows] = await dbPool.query(
          `SELECT gi.*, gu.filing_period FROM gstr2b_invoices gi
           JOIN gstr2b_uploads gu ON gi.upload_id = gu.id
           WHERE gu.business_id = ?`,
          [biz.id]
        );
        gstr2bRecords = gRows;
      }

      const report = buildGstr9AnnualTieOut({ business: biz, invoices, gstr2bRecords, fy });
      res.json({ success: true, report });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. GET Export 12-Month GSTR-9 / 9C Tie-Out CSV
  router.get('/gstr9/tie-out/:businessId/export-csv', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const fy = req.query.fy || '2026-27';

    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      const invoices = isMock || !dbPool
        ? (mockDb.invoices || []).filter(i => Number(i.business_id) === Number(biz.id))
        : (await dbPool.query('SELECT * FROM invoices WHERE business_id = ?', [biz.id]))[0];
      const gstr2bRecords = isMock || !dbPool
        ? (mockDb.gstr2b_records || []).filter(r => Number(r.business_id) === Number(biz.id))
        : (await dbPool.query(
            `SELECT gi.*, gu.filing_period FROM gstr2b_invoices gi JOIN gstr2b_uploads gu ON gi.upload_id = gu.id WHERE gu.business_id = ?`,
            [biz.id]
          ))[0];

      const report = buildGstr9AnnualTieOut({ business: biz, invoices, gstr2bRecords, fy });
      const lines = [
        'Month,Filing Period,Books Outward,GSTR-1 Outward,GSTR-3B Outward,Outward Variance,Books ITC,GSTR-2B ITC,GSTR-3B Claimed,Table 8D Variance,Blocked 17(5),Status',
        ...report.months.map(m =>
          [
            m.month_label, m.filing_period, m.books_outward_taxable, m.gstr1_outward_taxable,
            m.gstr3b_outward_taxable, m.outward_variance, m.books_inward_itc, m.gstr2b_available_itc,
            m.gstr3b_itc_claimed, m.table_8d_variance, m.blocked_sec_17_5, m.status
          ].join(',')
        )
      ];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="GSTR9_TieOut_${biz.name.replace(/\s+/g, '_')}_FY${fy}.csv"`);
      res.status(200).send(lines.join('\n'));
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}

module.exports = createV2ComplianceRouter;
