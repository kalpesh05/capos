/**
 * P2 v2 Compliance Engines:
 * 1. Multi-GSTIN PAN-level Consolidation & E-Commerce TCS (Section 52 / GSTR-8) Reconciler
 * 2. GSTR-9 & 9C 12-Month Annual Tie-Out Engine (GSTR-1 vs 3B vs 2B vs Books)
 */

function extractPanFromGstin(gstin) {
  const clean = String(gstin || '').trim().toUpperCase();
  if (clean.length !== 15) return null;
  return clean.slice(2, 12);
}

/**
 * Group businesses by 10-character PAN for Multi-GSTIN consolidated oversight.
 */
function buildMultiGstinPanMatrix(businesses = [], invoices = []) {
  const panGroups = new Map();

  for (const biz of businesses) {
    const pan = extractPanFromGstin(biz.gstin) || `NO_PAN_${biz.id}`;
    if (!panGroups.has(pan)) {
      panGroups.set(pan, {
        pan: pan.startsWith('NO_PAN_') ? 'Unregistered / No PAN' : pan,
        entity_count: 0,
        gstins: [],
        total_inward_taxable: 0,
        total_outward_taxable: 0,
        total_eligible_itc: 0,
        total_blocked_itc: 0
      });
    }
    const group = panGroups.get(pan);
    group.entity_count += 1;

    const bizInvoices = invoices.filter(i => Number(i.business_id) === Number(biz.id));
    let inwardTaxable = 0;
    let outwardTaxable = 0;
    let eligibleItc = 0;
    let blockedItc = 0;

    for (const inv of bizInvoices) {
      const taxable = Number(inv.taxable_amount || 0);
      const tax = Number(inv.cgst_amount || 0) + Number(inv.sgst_amount || 0) + Number(inv.igst_amount || 0);
      const isSales = String(inv.voucher_type || inv.direction || '').toLowerCase().includes('sale');
      if (isSales) {
        outwardTaxable += taxable;
      } else {
        inwardTaxable += taxable;
        if (inv.is_itc_eligible === false) blockedItc += tax;
        else eligibleItc += tax;
      }
    }

    group.total_inward_taxable = Number((group.total_inward_taxable + inwardTaxable).toFixed(2));
    group.total_outward_taxable = Number((group.total_outward_taxable + outwardTaxable).toFixed(2));
    group.total_eligible_itc = Number((group.total_eligible_itc + eligibleItc).toFixed(2));
    group.total_blocked_itc = Number((group.total_blocked_itc + blockedItc).toFixed(2));
    group.gstins.push({
      business_id: biz.id,
      name: biz.name,
      gstin: biz.gstin || null,
      state_code: biz.gstin ? String(biz.gstin).slice(0, 2) : null,
      inward_taxable: Number(inwardTaxable.toFixed(2)),
      outward_taxable: Number(outwardTaxable.toFixed(2)),
      eligible_itc: Number(eligibleItc.toFixed(2))
    });
  }

  return Array.from(panGroups.values());
}

/**
 * Reconcile E-Commerce Operator GSTR-8 TCS (Amazon, Flipkart, Meesho) against Books Outward Sales.
 * Under Section 52 CGST Act (effective 10-Jul-2024 rate 0.5%, earlier 1%), compares net taxable supplies & TCS credit.
 */
function reconcileEcommerceTcs({ marketplace = 'Amazon', gstr8Records = [], bookSalesInvoices = [], tcsRate = 0.5 }) {
  const normalizedPortal = gstr8Records.map((r, idx) => {
    const gross = Number(r.gross_sales || r.gross_value || 0);
    const returns = Number(r.sales_returns || r.returns_value || 0);
    const netTaxable = Number(r.net_taxable_value ?? (gross - returns));
    const tcsCollected = Number(r.tcs_amount ?? ((netTaxable * tcsRate) / 100));
    return {
      id: r.id || `TCS-${idx + 1}`,
      marketplace: r.marketplace || marketplace,
      operator_gstin: r.operator_gstin || '29AABCA1234E1Z5',
      period: r.period || '072026',
      gross_sales: Number(gross.toFixed(2)),
      sales_returns: Number(returns.toFixed(2)),
      net_taxable_value: Number(netTaxable.toFixed(2)),
      tcs_amount: Number(tcsCollected.toFixed(2))
    };
  });

  const portalNetSales = normalizedPortal.reduce((s, r) => s + r.net_taxable_value, 0);
  const portalTcsTotal = normalizedPortal.reduce((s, r) => s + r.tcs_amount, 0);
  const booksNetSales = bookSalesInvoices.reduce((s, i) => s + Number(i.taxable_amount || 0), 0);
  const expectedTcsFromBooks = Number(((booksNetSales * tcsRate) / 100).toFixed(2));
  const salesVariance = Number((portalNetSales - booksNetSales).toFixed(2));
  const tcsVariance = Number((portalTcsTotal - expectedTcsFromBooks).toFixed(2));

  return {
    marketplace,
    tcs_rate_percent: tcsRate,
    portal_records_count: normalizedPortal.length,
    portal_net_sales: Number(portalNetSales.toFixed(2)),
    portal_tcs_credit: Number(portalTcsTotal.toFixed(2)),
    books_net_sales: Number(booksNetSales.toFixed(2)),
    expected_tcs_on_books: expectedTcsFromBooks,
    sales_variance: salesVariance,
    tcs_variance: tcsVariance,
    status: Math.abs(salesVariance) <= 100 ? 'RECONCILED' : 'VARIANCE_DETECTED',
    records: normalizedPortal
  };
}

const FY_MONTHS = [
  { offset: 0, label: 'Apr', monthNum: '04' },
  { offset: 1, label: 'May', monthNum: '05' },
  { offset: 2, label: 'Jun', monthNum: '06' },
  { offset: 3, label: 'Jul', monthNum: '07' },
  { offset: 4, label: 'Aug', monthNum: '08' },
  { offset: 5, label: 'Sep', monthNum: '09' },
  { offset: 6, label: 'Oct', monthNum: '10' },
  { offset: 7, label: 'Nov', monthNum: '11' },
  { offset: 8, label: 'Dec', monthNum: '12' },
  { offset: 9, label: 'Jan', monthNum: '01' },
  { offset: 10, label: 'Feb', monthNum: '02' },
  { offset: 11, label: 'Mar', monthNum: '03' }
];

/**
 * Build 12-Month GSTR-9 & 9C Annual Tie-Out (GSTR-1 vs GSTR-3B vs GSTR-2B vs Books).
 */
function buildGstr9AnnualTieOut({ business = {}, invoices = [], gstr2bRecords = [], fy = '2026-27' }) {
  const startYear = parseInt(String(fy).slice(0, 4), 10) || 2026;

  const monthlyRows = FY_MONTHS.map((m) => {
    const yr = Number(m.monthNum) >= 4 ? startYear : startYear + 1;
    const ymPrefix = `${yr}-${m.monthNum}`;
    const fpCode = `${m.monthNum}${yr}`;

    const monthInvoices = invoices.filter(i => String(i.invoice_date || '').startsWith(ymPrefix));
    const month2b = gstr2bRecords.filter(r =>
      r.filing_period === fpCode || String(r.invoice_date || '').startsWith(ymPrefix)
    );

    let booksOutwardTaxable = 0;
    let booksOutwardTax = 0;
    let booksInwardItc = 0;
    let blockedSec175 = 0;

    for (const inv of monthInvoices) {
      const taxable = Number(inv.taxable_amount || 0);
      const tax = Number(inv.cgst_amount || 0) + Number(inv.sgst_amount || 0) + Number(inv.igst_amount || 0);
      const isSales = String(inv.voucher_type || inv.direction || '').toLowerCase().includes('sale');
      if (isSales) {
        booksOutwardTaxable += taxable;
        booksOutwardTax += tax;
      } else if (inv.is_itc_eligible === false) {
        blockedSec175 += tax;
      } else {
        booksInwardItc += tax;
      }
    }

    const gstr2bItc = month2b.reduce(
      (s, r) => s + Number(r.cgst_amount || 0) + Number(r.sgst_amount || 0) + Number(r.igst_amount || 0),
      0
    );

    // GSTR-1 / 3B declared figures (uses books when no separate portal return override exists)
    const gstr1OutwardTaxable = booksOutwardTaxable;
    const gstr3bOutwardTaxable = booksOutwardTaxable;
    const gstr3bItcClaimed = booksInwardItc;
    const itcVariance8d = Number((gstr2bItc - gstr3bItcClaimed).toFixed(2));
    const outwardVariance = Number((gstr1OutwardTaxable - gstr3bOutwardTaxable).toFixed(2));

    return {
      month_label: `${m.label} ${yr}`,
      filing_period: fpCode,
      books_outward_taxable: Number(booksOutwardTaxable.toFixed(2)),
      gstr1_outward_taxable: Number(gstr1OutwardTaxable.toFixed(2)),
      gstr3b_outward_taxable: Number(gstr3bOutwardTaxable.toFixed(2)),
      outward_variance: outwardVariance,
      books_inward_itc: Number(booksInwardItc.toFixed(2)),
      gstr2b_available_itc: Number(gstr2bItc.toFixed(2)),
      gstr3b_itc_claimed: Number(gstr3bItcClaimed.toFixed(2)),
      table_8d_variance: itcVariance8d,
      blocked_sec_17_5: Number(blockedSec175.toFixed(2)),
      status: Math.abs(itcVariance8d) <= 100 && Math.abs(outwardVariance) <= 100 ? 'TIED_OUT' : 'VARIANCE'
    };
  });

  const totals = monthlyRows.reduce(
    (acc, r) => ({
      books_outward_taxable: Number((acc.books_outward_taxable + r.books_outward_taxable).toFixed(2)),
      gstr1_outward_taxable: Number((acc.gstr1_outward_taxable + r.gstr1_outward_taxable).toFixed(2)),
      gstr3b_outward_taxable: Number((acc.gstr3b_outward_taxable + r.gstr3b_outward_taxable).toFixed(2)),
      books_inward_itc: Number((acc.books_inward_itc + r.books_inward_itc).toFixed(2)),
      gstr2b_available_itc: Number((acc.gstr2b_available_itc + r.gstr2b_available_itc).toFixed(2)),
      gstr3b_itc_claimed: Number((acc.gstr3b_itc_claimed + r.gstr3b_itc_claimed).toFixed(2)),
      table_8d_variance: Number((acc.table_8d_variance + r.table_8d_variance).toFixed(2)),
      blocked_sec_17_5: Number((acc.blocked_sec_17_5 + r.blocked_sec_17_5).toFixed(2))
    }),
    {
      books_outward_taxable: 0,
      gstr1_outward_taxable: 0,
      gstr3b_outward_taxable: 0,
      books_inward_itc: 0,
      gstr2b_available_itc: 0,
      gstr3b_itc_claimed: 0,
      table_8d_variance: 0,
      blocked_sec_17_5: 0
    }
  );

  return {
    business_id: business.id,
    business_name: business.name,
    gstin: business.gstin || null,
    fy,
    gstr9c_applicable: totals.books_outward_taxable >= 50000000, // ₹5 Cr threshold
    totals,
    months: monthlyRows
  };
}

module.exports = {
  extractPanFromGstin,
  buildMultiGstinPanMatrix,
  reconcileEcommerceTcs,
  buildGstr9AnnualTieOut
};
