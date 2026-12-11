/**
 * Pre-Payment ITC Eligibility & Tax/POS Validation Engine
 * Implements FR-1.2 (Section 17(5) Rule Engine), FR-1.3 (Payment Hold Badges),
 * and FR-2.2 (Taxable * Rate == Tax + Intra/Inter-state Place of Supply validation).
 */

const SEC_17_5_RULES = [
  {
    category: 'Motor Vehicles & Conveyance',
    hsnPrefixes: ['8703', '8711', '8702'],
    keywords: ['car repair', 'motor vehicle', 'two wheeler', 'car insurance', 'vehicle service', 'tyre'],
    reason: 'Section 17(5)(a)/(ab) — Motor vehicles, general insurance, servicing & repairs'
  },
  {
    category: 'Food, Beverages & Outdoor Catering',
    hsnPrefixes: ['9963', '2106', '2202'],
    keywords: ['restaurant', 'catering', 'swiggy', 'zomato', 'food', 'beverages', 'refreshment', 'hotel meal'],
    reason: 'Section 17(5)(b)(i) — Food, beverages, outdoor catering & restaurant bills'
  },
  {
    category: 'Health/Life Insurance & Club Membership',
    hsnPrefixes: ['9997', '9971'],
    keywords: ['health insurance', 'life insurance', 'gym', 'fitness', 'club membership', 'beauty treatment'],
    reason: 'Section 17(5)(b)(ii) — Health/life insurance, club & fitness memberships'
  },
  {
    category: 'Works Contract / Immovable Property',
    hsnPrefixes: ['9954'],
    keywords: ['works contract', 'civil construction', 'building renovation'],
    reason: 'Section 17(5)(c)/(d) — Works contract or construction for own immovable property'
  },
  {
    category: 'Personal Consumption / Gifts / Free Samples',
    hsnPrefixes: [],
    keywords: ['personal consumption', 'gift hamper', 'free sample', 'diwali gift'],
    reason: 'Section 17(5)(g)/(h) — Goods/services for personal consumption or disposed as gifts'
  }
];

function evaluateSection175Eligibility({ hsnSacCode = '', lineItems = [], vendorName = '', description = '' } = {}) {
  const cleanHsn = String(hsnSacCode || '').replace(/[^0-9]/g, '');
  const itemText = Array.isArray(lineItems)
    ? lineItems.map(li => `${li.description || li.name || ''} ${li.hsn_sac || li.hsn || ''}`).join(' ')
    : '';
  const combinedText = `${vendorName} ${description} ${itemText}`.toLowerCase();

  for (const rule of SEC_17_5_RULES) {
    const hsnHit = cleanHsn && rule.hsnPrefixes.some(p => cleanHsn.startsWith(p));
    const kwHit = rule.keywords.some(kw => combinedText.includes(kw));
    if (hsnHit || kwHit) {
      return {
        isBlocked: true,
        category: rule.category,
        reason: rule.reason
      };
    }
  }

  return { isBlocked: false, category: null, reason: null };
}

function resolveItcPaymentBadge({ gstinAudit = {}, sec175Result = {} } = {}) {
  if (sec175Result.isBlocked) {
    return {
      badge: 'BLOCKED_SEC_17_5',
      holdRecommended: true,
      advisory: sec175Result.reason || 'Blocked credit under Section 17(5). Do not claim ITC.'
    };
  }
  if (
    gstinAudit.isCancelled ||
    gstinAudit.isComposition ||
    gstinAudit.nonFilerRisk ||
    gstinAudit.isValid === false
  ) {
    return {
      badge: 'HOLD_GST_PORTAL_RISK',
      holdRecommended: true,
      advisory: gstinAudit.message || 'Hold GST portion of vendor payment until GSTIN/GSTR-1 filing is verified.'
    };
  }
  return {
    badge: 'ITC_SAFE',
    holdRecommended: false,
    advisory: 'Vendor GSTIN active & eligible for Input Tax Credit.'
  };
}

function validateTaxRateAndPos({
  taxableAmount = 0,
  cgstAmount = 0,
  sgstAmount = 0,
  igstAmount = 0,
  expectedRate = null,
  vendorGstin = '',
  recipientGstin = ''
} = {}) {
  const taxable = Number(parseFloat(taxableAmount) || 0);
  const cgst = Number(parseFloat(cgstAmount) || 0);
  const sgst = Number(parseFloat(sgstAmount) || 0);
  const igst = Number(parseFloat(igstAmount) || 0);
  const totalTax = Number((cgst + sgst + igst).toFixed(2));
  const warnings = [];

  let rateMathValid = true;
  if (expectedRate !== null && expectedRate !== undefined && taxable > 0) {
    const rate = parseFloat(expectedRate) || 0;
    const expectedTax = Number(((taxable * rate) / 100).toFixed(2));
    if (Math.abs(expectedTax - totalTax) > 2.0) {
      rateMathValid = false;
      warnings.push(`Tax rate mismatch: Taxable ₹${taxable} × ${rate}% = ₹${expectedTax}, but extracted tax is ₹${totalTax}.`);
    }
  }

  let posValid = true;
  const vState = String(vendorGstin || '').trim().slice(0, 2);
  const rState = String(recipientGstin || '').trim().slice(0, 2);
  if (/^\d{2}$/.test(vState) && /^\d{2}$/.test(rState) && totalTax > 0) {
    const isIntraState = vState === rState;
    if (isIntraState && igst > 0) {
      posValid = false;
      warnings.push(`Place of Supply error: Same state (${vState}) should charge CGST+SGST, not IGST.`);
    } else if (!isIntraState && (cgst > 0 || sgst > 0)) {
      posValid = false;
      warnings.push(`Place of Supply error: Inter-state (${vState} → ${rState}) should charge IGST, not CGST/SGST.`);
    }
  }

  return {
    isValid: rateMathValid && posValid,
    rateMathValid,
    posValid,
    warnings
  };
}

module.exports = {
  evaluateSection175Eligibility,
  resolveItcPaymentBadge,
  validateTaxRateAndPos
};
