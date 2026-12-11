/**
 * Automated 3-Way Reconciliation Engine (Books vs. GSTR-2B vs. E-Invoice/E-Way)
 * Implements FR-4.1 (Fuzzy Invoice Matching: GSTIN + Date window + ±₹2 tolerance),
 * FR-4.2 (4 Actionable Exception Buckets), and FR-4.3 (Consolidated Vendor Nudge Loop).
 */

function normalizeInvoiceNo(num) {
  const cleaned = String(num || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  // Strip leading zeros on trailing numeric block (e.g. INV26270045 -> INV262745, 0045 -> 45)
  return cleaned.replace(/0+(\d+)$/, '$1');
}

function daysBetween(dateA, dateB) {
  if (!dateA || !dateB) return null;
  const d1 = new Date(dateA);
  const d2 = new Date(dateB);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return null;
  return Math.abs(Math.round((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24)));
}

function reconcileBooksVsGstr2b(booksInvoices = [], gstr2bInvoices = [], eInvoices = [], options = {}) {
  const amountTolerance = options.amountTolerance ?? 2.00;
  const dateWindowDays = options.dateWindowDays ?? 7;

  const cleanGstin = (g) => String(g || '').trim().toUpperCase();
  const matched = [];
  const inBooksMissingIn2b = [];
  const mismatchValue = [];
  const matchedGstrIds = new Set();

  const eInvMap = new Map();
  for (const eInv of (eInvoices || [])) {
    const key = `${cleanGstin(eInv.supplier_gstin)}::${normalizeInvoiceNo(eInv.invoice_number)}`;
    eInvMap.set(key, eInv);
  }

  for (const bInv of booksInvoices) {
    const bookTax = (Number(bInv.cgst_amount) || 0) + (Number(bInv.sgst_amount) || 0) + (Number(bInv.igst_amount) || 0);
    const bookInvNum = normalizeInvoiceNo(bInv.invoice_number);
    const bookGstin = cleanGstin(bInv.vendor_gstin);
    const eInvMatch = eInvMap.get(`${bookGstin}::${bookInvNum}`) || null;

    const matchIdx = gstr2bInvoices.findIndex((g, idx) => {
      if (matchedGstrIds.has(idx)) return false;
      if (cleanGstin(g.supplier_gstin) !== bookGstin) return false;

      const gInvNum = normalizeInvoiceNo(g.invoice_number);
      const invMatch = gInvNum === bookInvNum ||
        (bookInvNum.length >= 2 && gInvNum.endsWith(bookInvNum)) ||
        (gInvNum.length >= 2 && bookInvNum.endsWith(gInvNum));
      if (!invMatch) return false;

      const dateDiff = daysBetween(bInv.invoice_date, g.invoice_date);
      if (dateDiff !== null && dateDiff > dateWindowDays) return false;
      return true;
    });

    if (matchIdx !== -1) {
      matchedGstrIds.add(matchIdx);
      const gInv = gstr2bInvoices[matchIdx];
      const gTax = (Number(gInv.cgst_amount) || 0) + (Number(gInv.sgst_amount) || 0) + (Number(gInv.igst_amount) || 0);
      const taxDiff = Math.abs(bookTax - gTax);

      if (taxDiff <= amountTolerance) {
        matched.push({
          book_invoice: bInv,
          gstr2b_invoice: gInv,
          einvoice_record: eInvMatch,
          three_way_verified: Boolean(eInvMatch),
          eligible_itc: bookTax,
          status: 'matched'
        });
      } else {
        mismatchValue.push({
          book_invoice: bInv,
          gstr2b_invoice: gInv,
          einvoice_record: eInvMatch,
          difference: Number((bookTax - gTax).toFixed(2)),
          status: 'mismatch_value'
        });
      }
    } else {
      inBooksMissingIn2b.push({
        book_invoice: bInv,
        einvoice_record: eInvMatch,
        at_risk_itc: bookTax,
        vendor_name: bInv.vendor_name,
        vendor_gstin: bInv.vendor_gstin,
        invoice_number: bInv.invoice_number,
        invoice_date: bInv.invoice_date,
        total_amount: bInv.total_amount,
        status: 'in_books_missing_in_2b'
      });
    }
  }

  const in2bMissingInBooks = gstr2bInvoices
    .filter((_, idx) => !matchedGstrIds.has(idx))
    .map(g => ({
      gstr2b_invoice: g,
      uncaptured_itc: (Number(g.cgst_amount) || 0) + (Number(g.sgst_amount) || 0) + (Number(g.igst_amount) || 0),
      supplier_name: g.supplier_name,
      supplier_gstin: g.supplier_gstin,
      invoice_number: g.invoice_number,
      invoice_date: g.invoice_date,
      invoice_value: g.invoice_value,
      status: 'in_2b_missing_in_books'
    }));

  const totalMatchedItc = matched.reduce((s, m) => s + m.eligible_itc, 0);
  const totalMissingIn2bItc = inBooksMissingIn2b.reduce((s, m) => s + m.at_risk_itc, 0);
  const totalUncapturedItc = in2bMissingInBooks.reduce((s, m) => s + m.uncaptured_itc, 0);

  return {
    summary: {
      matched_count: matched.length,
      matched_itc: Number(totalMatchedItc.toFixed(2)),
      missing_in_2b_count: inBooksMissingIn2b.length,
      missing_in_2b_itc: Number(totalMissingIn2bItc.toFixed(2)),
      missing_in_books_count: in2bMissingInBooks.length,
      missing_in_books_itc: Number(totalUncapturedItc.toFixed(2)),
      mismatch_count: mismatchValue.length
    },
    buckets: {
      matched,
      in_books_missing_in_2b: inBooksMissingIn2b,
      in_2b_missing_in_books: in2bMissingInBooks,
      mismatch_value: mismatchValue
    }
  };
}

function buildBatchVendorNudges({ missingIn2bInvoices = [], clientName = 'Our Client', firmName = 'CA Tax Desk' } = {}) {
  const byVendor = new Map();
  for (const item of missingIn2bInvoices) {
    const gstin = String(item.vendor_gstin || 'UNREGISTERED').toUpperCase();
    if (!byVendor.has(gstin)) {
      byVendor.set(gstin, {
        vendor_gstin: gstin,
        vendor_name: item.vendor_name || 'Vendor',
        invoices: [],
        total_at_risk_itc: 0
      });
    }
    const group = byVendor.get(gstin);
    group.invoices.push(item);
    group.total_at_risk_itc = Number((group.total_at_risk_itc + (Number(item.at_risk_itc) || 0)).toFixed(2));
  }

  return Array.from(byVendor.values()).map(group => {
    const lines = group.invoices.map(i =>
      `• Inv #${i.invoice_number} (Dt: ${i.invoice_date || 'N/A'}) — At-Risk ITC: ₹${Number(i.at_risk_itc || 0).toLocaleString('en-IN')}`
    ).join('\n');
    const message =
      `🚨 *Consolidated GSTR-1 Missing Invoice Notice*\n\n` +
      `Dear Accounts Team at *${group.vendor_name}* (${group.vendor_gstin}),\n` +
      `The following ${group.invoices.length} invoice(s) for *${clientName}* are missing in Form GSTR-2B:\n${lines}\n\n` +
      `Total Blocked ITC: *₹${group.total_at_risk_itc.toLocaleString('en-IN')}*\n` +
      `Please file GSTR-1/IFF immediately so GST payout is not withheld.\n— ${firmName}`;
    return { ...group, message };
  });
}

module.exports = {
  normalizeInvoiceNo,
  reconcileBooksVsGstr2b,
  buildBatchVendorNudges
};
