/**
 * CA Practice Billing & Section 194J TDS Engine
 * Handles retainer overages, task-to-invoice triggers, pure-agent govt challan splits,
 * UPI payment intent links, and 10% TDS-aware settlements pending 26AS/AIS verification.
 */

function calculatePracticeBillAmounts({
  baseAmount,
  feeType = 'PROFESSIONAL_FEE_TAXABLE',
  gstRate = 18,
  tdsDeductible,
  tdsRate = 10
}) {
  const base = Number((parseFloat(baseAmount) || 0).toFixed(2));
  const isPureAgentChallan = feeType === 'GOVT_CHALLAN_REIMBURSEMENT';

  const effectiveGstRate = isPureAgentChallan ? 0 : (parseFloat(gstRate) || 18);
  const gstAmount = Number(((base * effectiveGstRate) / 100).toFixed(2));
  const grossAmount = Number((base + gstAmount).toFixed(2));

  // Pure-agent government challan reimbursements are neither subject to GST nor 194J TDS
  const isTdsApplicable = isPureAgentChallan ? false : (tdsDeductible !== undefined ? Boolean(tdsDeductible) : true);
  const effectiveTdsRate = isTdsApplicable ? (parseFloat(tdsRate) || 10) : 0;
  // Section 194J TDS is deducted on base professional fees (excluding GST) per CBDT Circular 23/2017
  const tdsReceivableAmount = isTdsApplicable ? Number(((base * effectiveTdsRate) / 100).toFixed(2)) : 0;
  const netPayableAmount = Number((grossAmount - tdsReceivableAmount).toFixed(2));

  return {
    base_amount: base,
    fee_type: feeType,
    sac_code: isPureAgentChallan ? 'PURE_AGENT' : '998222',
    gst_rate: effectiveGstRate,
    gst_amount: gstAmount,
    gross_amount: grossAmount,
    tds_deductible: isTdsApplicable,
    tds_rate: effectiveTdsRate,
    tds_receivable_amount: tdsReceivableAmount,
    net_payable_amount: netPayableAmount
  };
}

function buildUpiPaymentLink({ upiId = 'shahassociates@icici', payeeName = 'CA Practice Desk', amount, note = 'Professional Fee' }) {
  const cleanAmount = Number(parseFloat(amount) || 0).toFixed(2);
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: cleanAmount,
    cu: 'INR',
    tn: note.slice(0, 80)
  });
  return `upi://pay?${params.toString()}`;
}

function evaluateRetainerOverage(business = {}) {
  const plan = typeof business.retainer_plan_json === 'string'
    ? JSON.parse(business.retainer_plan_json || '{}')
    : (business.retainer_plan_json || {});
  const includedLimit = Number(plan.included_voucher_limit || 100);
  const overageRate = Number(plan.overage_rate || 15);
  const processedCount = Number(business.monthly_invoices_count || 0);
  const overageUnits = Math.max(0, processedCount - includedLimit);

  return {
    business_id: business.id,
    business_name: business.name,
    included_voucher_limit: includedLimit,
    processed_count: processedCount,
    overage_units: overageUnits,
    overage_rate: overageRate,
    overage_amount: Number((overageUnits * overageRate).toFixed(2)),
    is_over_limit: overageUnits > 0
  };
}

function applyTdsSettlement(event, { paidAmount, tdsDeducted, utrNumber }) {
  const paid = Number((parseFloat(paidAmount) || 0).toFixed(2));
  const tds = tdsDeducted !== undefined
    ? Number((parseFloat(tdsDeducted) || 0).toFixed(2))
    : Number(event.tds_receivable_amount || 0);

  const gross = Number(event.gross_amount || 0);
  const nextStatus = tds > 0 && !event.tds_26as_verified
    ? 'PARTIAL_TDS_PENDING'
    : (paid + tds >= gross - 1 ? 'PAID' : 'PARTIAL_TDS_PENDING');

  return {
    paid_amount: paid,
    tds_receivable_amount: tds,
    utr_number: utrNumber || event.utr_number || null,
    invoice_status: nextStatus
  };
}

module.exports = {
  calculatePracticeBillAmounts,
  buildUpiPaymentLink,
  evaluateRetainerOverage,
  applyTdsSettlement
};
