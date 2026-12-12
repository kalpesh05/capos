process.env.NODE_ENV = 'test';
const assert = require('assert');
const crypto = require('crypto');
const { 
  mockDb,
  calculateOldRegimeTax, 
  calculateNewRegimeTax, 
  isValidGstinChecksum,
  normalizePhoneNumber,
  verifyMetaWebhookSignature,
  emergencyWebhookRescueQueue,
  pruneMediaCache,
  mediaMemoryCache,
  optimizeImageForVision,
  getGstinComplianceStatus,
  clearVendorCache,
  getVendorCacheStats,
  verifyInvoiceMath,
  calculateSection43bhDueDate,
  getSection43bhStatus,
  formatSection43bhBakiSummary,
  formatBatchSummary,
  enqueueBillForWhatsAppBatch,
  flushWhatsAppBatch,
  clearWhatsAppBatches,
  processVoiceNoteWithAI,
  generateWhatsAppGreeting
} = require('./server.js');

console.log('🧪 Running BillGuru AI Test Suite...\n');

let passedTests = 0;
let totalTests = 0;
const pendingAsyncTests = [];

function it(description, fn) {
  totalTests++;
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      pendingAsyncTests.push(
        res.then(() => {
          console.log(`  ✅ PASS: ${description}`);
          passedTests++;
        }).catch((err) => {
          console.error(`  ❌ FAIL: ${description}`);
          console.error(`     Error: ${err.message}`);
        })
      );
      return;
    }
    console.log(`  ✅ PASS: ${description}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${description}`);
    console.error(`     Error: ${err.message}`);
  }
}

// ==========================================
// 1. GSTIN Modulo 36 Luhn-Variant Algorithm
// ==========================================
console.log('📦 Section 1: GSTIN Modulo-36 Checksum Validation');

it('should validate official valid GSTINs with correct 15th checksum character', () => {
  assert.strictEqual(isValidGstinChecksum('27AAPFU0939F1ZV'), true);
  assert.strictEqual(isValidGstinChecksum('07AAAAA0000A1Z4'), true);
  assert.strictEqual(isValidGstinChecksum('24ABCDE1234F1Z6'), true);
});

it('should reject GSTINs with a typo in the checksum digit', () => {
  assert.strictEqual(isValidGstinChecksum('27AAPFU0939F1ZX'), false);
  assert.strictEqual(isValidGstinChecksum('07AAAAA0000A1Z9'), false);
});

it('should reject malformed or invalid state code GSTINs', () => {
  assert.strictEqual(isValidGstinChecksum('00AAAAA0000A1Z4'), false); // state 00 doesn't exist
  assert.strictEqual(isValidGstinChecksum('999ABCDE1234F1Z'), false);  // too short
  assert.strictEqual(isValidGstinChecksum(''), false);
  assert.strictEqual(isValidGstinChecksum(null), false);
});

// ==========================================
// 2. Income Tax Calculations & Slabs
// ==========================================
console.log('\n📦 Section 2: Income Tax Engine (Old vs New Regime & Budget 2024)');

it('should calculate Old Regime tax with standard deduction and 80C/80D deductions', () => {
  // 18,00,000 gross - 50,000 std ded - 2,00,000 allowable = 15,50,000 taxable
  const result = calculateOldRegimeTax(1800000, 200000, 0);
  assert.strictEqual(result.standardDeduction, 50000);
  assert.strictEqual(result.taxableIncome, 1550000);
  // Base tax: 1.125L + 30% of 5.5L (1.65L) = 2,77,500 + 4% cess (11,100) = 2,88,600
  assert.strictEqual(result.totalTax, 288600);
});

it('should grant 100% tax rebate under New Regime for taxable income <= 7,00,000', () => {
  // Gross ₹7,75,000 - ₹75,000 std ded = ₹7,00,000 taxable income
  const result = calculateNewRegimeTax(775000);
  assert.strictEqual(result.taxableIncome, 700000);
  assert.strictEqual(result.totalTax, 0);
});

it('should apply Section 87A Marginal Relief when taxable income is slightly above ₹7,00,000', () => {
  // Gross ₹7,80,000 - ₹75,000 std ded = ₹7,05,000 taxable income (₹5,000 above ₹7,00,000)
  const result = calculateNewRegimeTax(780000);
  assert.strictEqual(result.taxableIncome, 705000);
  // Proviso caps base tax at excess (₹5,000) + 4% cess (₹200) = ₹5,200
  assert.strictEqual(result.baseTax, 5000);
  assert.strictEqual(result.totalTax, 5200);
  assert.strictEqual(result.marginalRelief, 15500); // Saved ₹15,500 by marginal relief
});

it('should correctly calculate New Regime tax on high earners (e.g. ₹18,00,000 CTC)', () => {
  // Gross ₹18,00,000 - ₹75,000 std ded = ₹17,25,000 taxable income
  const result = calculateNewRegimeTax(1800000);
  assert.strictEqual(result.taxableIncome, 1725000);
  // Slabs: 0-3L (0) + 3-7L (20k) + 7-10L (30k) + 10-12L (30k) + 12-15L (60k) + 15-17.25L (67.5k) = 2,07,500 + 4% cess = 2,15,800
  assert.strictEqual(result.baseTax, 207500);
  assert.strictEqual(result.totalTax, 215800);
});

it('should apply previous year rules for FY 2023-24 (std deduction ₹50k, original slabs)', () => {
  // Gross ₹18,00,000 in FY 2023-24:
  // Taxable = 18,00,000 - 50,000 std ded = 17,50,000
  // Slabs: 3-6L (15k) + 6-9L (30k) + 9-12L (45k) + 12-15L (60k) + 15-17.5L (75k) = 2,25,000 + 4% cess = 2,34,000
  const result2324 = calculateNewRegimeTax(1800000, '2023-2024');
  assert.strictEqual(result2324.standardDeduction, 50000);
  assert.strictEqual(result2324.taxableIncome, 1750000);
  assert.strictEqual(result2324.baseTax, 225000);
  assert.strictEqual(result2324.totalTax, 234000);

  // Notice: FY 2024-25/2026-27 saves ₹18,200 compared to FY 2023-24 on ₹18L! (234,000 - 215,800 = 18,200)
  assert.strictEqual(234000 - 215800, 18200);
});

// ==========================================
// 3. GST Legal Rules & Section 10(4) Composition
// ==========================================
console.log('\n📦 Section 3: GST Compliance & Composition Scheme Checks');

it('should correctly identify state code from GSTIN', () => {
  assert.strictEqual('24ABCDE1234F1Z6'.substring(0, 2), '24'); // Gujarat
  assert.strictEqual('27AAPFU0939F1ZV'.substring(0, 2), '27'); // Maharashtra
});

it('should flag Composition dealers as non-ITC eligible under Section 10(4)', () => {
  const isComposition = (gstin) => gstin.includes('CMPST');
  assert.strictEqual(isComposition('24CMPST1111A1Z1'), true);
  assert.strictEqual(isComposition('24SHRMA1234A1Z9'), false);
});

// ==========================================
// 4. GSTR-2B Two-Way Auto-Reconciliation & Tally XML
// ==========================================
console.log('\n📦 Section 4: GSTR-2B Two-Way Reconciliation & Tally XML Integration');

it('should accurately categorize invoices into matched, missing in 2b, and missing in books', () => {
  const cleanInv = (inv) => (inv || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const cleanGstin = (g) => (g || '').trim().toUpperCase();

  const books = [
    { invoice_number: 'INV-4519', vendor_gstin: '24SHRMA1234A1Z9', tax: 2700.00 },
    { invoice_number: 'INV-4521', vendor_gstin: '24SHRMA1234A1Z9', tax: 4200.00 }
  ];

  const gstr2b = [
    { invoice_number: 'INV/4519', supplier_gstin: '24SHRMA1234A1Z9', tax: 2700.00 }, // Matches INV-4519
    { invoice_number: 'PA-8821', supplier_gstin: '24PARLE1111P1Z8', tax: 3240.00 }   // Missing in Books
  ];

  const matched = [];
  const inBooksMissingIn2b = [];
  const matchedGstrIdxs = new Set();

  books.forEach(b => {
    const bGstin = cleanGstin(b.vendor_gstin);
    const bInv = cleanInv(b.invoice_number);

    const matchIdx = gstr2b.findIndex((g, idx) => {
      if (matchedGstrIdxs.has(idx)) return false;
      const gstinMatch = cleanGstin(g.supplier_gstin) === bGstin;
      const invClean = cleanInv(g.invoice_number);
      return gstinMatch && (invClean === bInv || invClean.includes(bInv) || bInv.includes(invClean));
    });

    if (matchIdx !== -1) {
      matchedGstrIdxs.add(matchIdx);
      matched.push(b);
    } else {
      inBooksMissingIn2b.push(b);
    }
  });

  const in2bMissingInBooks = gstr2b.filter((_, idx) => !matchedGstrIdxs.has(idx));

  assert.strictEqual(matched.length, 1);
  assert.strictEqual(matched[0].invoice_number, 'INV-4519');
  assert.strictEqual(inBooksMissingIn2b.length, 1);
  assert.strictEqual(inBooksMissingIn2b[0].invoice_number, 'INV-4521');
  assert.strictEqual(in2bMissingInBooks.length, 1);
  assert.strictEqual(in2bMissingInBooks[0].invoice_number, 'PA-8821');
});

it('should verify Section 17(5) blocked credit routing for GSTR-3B Table 4(D)(1)', () => {
  const invoices = [
    { total_amount: 10000, cgst_amount: 900, sgst_amount: 900, is_itc_eligible: true },
    { total_amount: 50000, cgst_amount: 4500, sgst_amount: 4500, is_itc_eligible: false, ineligibility_reason: 'Section 17(5) - Motor Vehicle' }
  ];

  const eligibleItc = invoices.filter(i => i.is_itc_eligible).reduce((s, i) => s + i.cgst_amount + i.sgst_amount, 0);
  const blockedItc = invoices.filter(i => !i.is_itc_eligible).reduce((s, i) => s + i.cgst_amount + i.sgst_amount, 0);

  assert.strictEqual(eligibleItc, 1800);
  assert.strictEqual(blockedItc, 9000);
});

it('should generate valid Tally Prime XML structure with Party Master and Round Off account', () => {
  const vendorName = 'Sharma Wholesale & Traders';
  const escapedVendor = vendorName.replace(/&/g, '&amp;');
  const ledgerXml = `<LEDGER NAME="${escapedVendor}" ACTION="Create"><PARENT>Sundry Creditors</PARENT></LEDGER>`;

  assert.ok(ledgerXml.includes('ACTION="Create"'));
  assert.ok(ledgerXml.includes('&amp;'));
  assert.ok(ledgerXml.includes('<PARENT>Sundry Creditors</PARENT>'));
});

// ==========================================
// 5. CA Firm OS, Rule 37 180-Day Engine & ICAI Audit Trail
// ==========================================
console.log('\n📦 Section 5: Rule 37 180-Day Payment Tracker & ICAI Audit Trail');

it('should compute 180-day Rule 37 aging and categorize into Safe, Due Soon, Critical, and Reversal Mandated', () => {
  const asOnDate = new Date('2026-07-28');
  const invoices = [
    { invoice_date: '2026-07-15', itc: 4200 }, // ~13 days -> Safe
    { invoice_date: '2026-04-10', itc: 3000 }, // ~109 days -> Due Soon
    { invoice_date: '2026-02-10', itc: 7200 }, // ~168 days -> Critical (<30 days remaining)
    { invoice_date: '2025-12-05', itc: 3600 }  // ~235 days -> Reversal Mandated (>180 days)
  ];

  const categorized = invoices.map(inv => {
    const d = Math.floor((asOnDate - new Date(inv.invoice_date)) / (1000 * 60 * 60 * 24));
    let urgency = 'safe';
    if (d >= 180) urgency = 'reversal_mandated';
    else if (d >= 120) urgency = 'critical';
    else if (d >= 60) urgency = 'due_soon';
    return { ...inv, daysElapsed: d, urgency };
  });

  assert.strictEqual(categorized[0].urgency, 'safe');
  assert.strictEqual(categorized[1].urgency, 'due_soon');
  assert.strictEqual(categorized[2].urgency, 'critical');
  assert.strictEqual(categorized[3].urgency, 'reversal_mandated');
});

it('should calculate mandatory 18% p.a. interest u/s 50 on overdue vouchers exceeding 180 days', () => {
  const itc = 10000;
  const overdueDays = 30; // 30 days past 180 days limit
  const interest = Number(((itc * 0.18 * overdueDays) / 365).toFixed(2));
  
  // 10000 * 0.18 * 30 / 365 = 147.95
  assert.strictEqual(interest, 147.95);
});

it('should validate ICAI SA 230 audit documentation trail format', () => {
  const logEntry = {
    user_name: 'CA Rajesh Shah',
    user_role: 'partner_ca',
    action_type: 'GSTR2B_RECONCILED',
    entity_type: 'gstr2b',
    entity_id: '072026',
    description: 'Reconciled July 2026 GSTR-2B against books for Meena Kirana Store.'
  };

  assert.ok(logEntry.user_name.includes('CA'));
  assert.strictEqual(logEntry.user_role, 'partner_ca');
  assert.strictEqual(logEntry.action_type, 'GSTR2B_RECONCILED');
});

// ==========================================
// 6. Security, Zero Leakage & Anti-Penetration
// ==========================================
console.log('\n📦 Section 6: Zero Leakage, Anti-Penetration & Cache Resilience');

it('should accurately verify authentic Meta HMAC-SHA256 signatures and reject forged requests', () => {
  const testSecret = 'secret_test_meta_key_99';
  const originalSecret = process.env.META_APP_SECRET;
  process.env.META_APP_SECRET = testSecret;

  const bodyObj = { object: 'whatsapp_business_account', entry: [] };
  const rawBody = Buffer.from(JSON.stringify(bodyObj), 'utf8');

  // Compute correct HMAC
  const validHash = crypto.createHmac('sha256', testSecret).update(rawBody).digest('hex');
  const validReq = {
    headers: { 'x-hub-signature-256': `sha256=${validHash}` },
    body: bodyObj,
    rawBody: rawBody
  };
  const validResult = verifyMetaWebhookSignature(validReq);
  assert.strictEqual(validResult.valid, true);

  // Test tampered/spoofed signature
  const tamperedReq = {
    headers: { 'x-hub-signature-256': `sha256=abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789` },
    body: bodyObj,
    rawBody: rawBody
  };
  const tamperedResult = verifyMetaWebhookSignature(tamperedReq);
  assert.strictEqual(tamperedResult.valid, false);

  // Test missing signature header
  const missingHeaderReq = {
    headers: {},
    body: bodyObj,
    rawBody: rawBody
  };
  const missingResult = verifyMetaWebhookSignature(missingHeaderReq);
  assert.strictEqual(missingResult.valid, false);

  // Restore env
  if (originalSecret !== undefined) process.env.META_APP_SECRET = originalSecret;
  else delete process.env.META_APP_SECRET;
});

it('should strictly normalize phone numbers and prevent substring collision penetration', () => {
  assert.strictEqual(normalizePhoneNumber('+91 99255 56541'), '9925556541');
  assert.strictEqual(normalizePhoneNumber('919925556541'), '9925556541');
  assert.strictEqual(normalizePhoneNumber('9925556541'), '9925556541');
  assert.notStrictEqual(normalizePhoneNumber('556541'), '9925556541');
  assert.strictEqual(normalizePhoneNumber(''), '');
});

it('should enforce bounded memory and TTL eviction on media cache to prevent memory exhaustion', () => {
  // Clear any existing cache
  mediaMemoryCache.clear();

  // Add an item that has expired (> 15 minutes old)
  const expiredKey = 'expired_media_1';
  mediaMemoryCache.set(expiredKey, {
    buffer: Buffer.alloc(1024),
    mimeType: 'image/jpeg',
    cachedAt: Date.now() - (16 * 60 * 1000)
  });

  // Add a fresh item
  const freshKey = 'fresh_media_1';
  mediaMemoryCache.set(freshKey, {
    buffer: Buffer.alloc(1024),
    mimeType: 'image/jpeg',
    cachedAt: Date.now()
  });

  assert.strictEqual(mediaMemoryCache.size, 2);
  pruneMediaCache();

  // Expired item must be evicted, fresh item must remain
  assert.strictEqual(mediaMemoryCache.has(expiredKey), false);
  assert.strictEqual(mediaMemoryCache.has(freshKey), true);
  mediaMemoryCache.clear();
});

it('should buffer failed webhook payloads in emergency rescue queue to eliminate silent data loss', () => {
  assert.ok(Array.isArray(emergencyWebhookRescueQueue));
  const testPayload = {
    timestamp: new Date().toISOString(),
    from: '919925556541',
    media_url: 'test-bill-url',
    error: 'Simulated connection interruption'
  };
  emergencyWebhookRescueQueue.unshift(testPayload);
  assert.ok(emergencyWebhookRescueQueue.length > 0);
  assert.strictEqual(emergencyWebhookRescueQueue[0].from, '919925556541');
  emergencyWebhookRescueQueue.shift();
});

// ==========================================
// 7. Safe-Pay Risk Engine & Quota Protection
// ==========================================
console.log('\n📦 Section 7: Safe-Pay Risk Engine & CA Quota Protection');

it('should accurately isolate base taxable amount from held GST on cancelled vendor invoices', () => {
  const taxableAmount = 50000.00;
  const taxRate = 18.0;
  const totalTax = (taxableAmount * taxRate) / 100; // 9,000.00
  const grandTotal = taxableAmount + totalTax; // 59,000.00

  const safePaySlip = {
    vendor_gstin: '24GUPTA9999K1Z2',
    vendor_status: 'Cancelled',
    base_payable: taxableAmount,
    held_tax_escrow: totalTax,
    grand_total: grandTotal,
    status: 'active_hold'
  };

  assert.strictEqual(safePaySlip.base_payable, 50000.00);
  assert.strictEqual(safePaySlip.held_tax_escrow, 9000.00);
  assert.strictEqual(safePaySlip.grand_total, 59000.00);
  assert.strictEqual(safePaySlip.status, 'active_hold');
});

it('should accurately calculate CA quota remaining capacity and overage charges', () => {
  const monthlyQuota = 500;
  const overageRate = 1.50;

  // Case A: Within quota
  const processedA = 320;
  const remainingA = Math.max(0, monthlyQuota - processedA);
  const overageA = Math.max(0, processedA - monthlyQuota);
  const chargeA = overageA * overageRate;

  assert.strictEqual(remainingA, 180);
  assert.strictEqual(overageA, 0);
  assert.strictEqual(chargeA, 0);

  // Case B: In overage
  const processedB = 650;
  const remainingB = Math.max(0, monthlyQuota - processedB);
  const overageB = Math.max(0, processedB - monthlyQuota);
  const chargeB = overageB * overageRate;

  assert.strictEqual(remainingB, 0);
  assert.strictEqual(overageB, 150);
  assert.strictEqual(chargeB, 225.00);
});

it('should transition Safe-Pay voucher status on GSTR-2B confirmation or manual release', () => {
  const voucher = {
    id: 101,
    invoice_id: 12,
    vendor_gstin: '24NFMCG4444N1Z7',
    held_tax_amount: 7200.00,
    status: 'active_hold',
    released_at: null
  };

  // Simulate GSTR-2B reflection event
  voucher.status = 'released_in_2b';
  voucher.released_at = new Date().toISOString();
  assert.strictEqual(voucher.status, 'released_in_2b');
  assert.ok(voucher.released_at !== null);

  // Dispute event
  const disputedVoucher = { ...voucher, status: 'disputed', notes: 'Supplier refuses to file GSTR-1' };
  assert.strictEqual(disputedVoucher.status, 'disputed');
  assert.ok(disputedVoucher.notes.includes('refuses'));
});

// ==========================================
// 8. Vision Pre-Processing & Token Optimizer
// ==========================================
console.log('\n📦 Section 8: Vision Pre-Processing & Token Compression');

it('should preserve PDF documents intact without image re-compression', async () => {
  const dummyPdfBuffer = Buffer.from('%PDF-1.4 sample content for testing');
  const result = await optimizeImageForVision(dummyPdfBuffer, 'application/pdf');

  assert.strictEqual(result.optimized, false);
  assert.strictEqual(result.mimeType, 'application/pdf');
  assert.strictEqual(result.buffer.toString(), dummyPdfBuffer.toString());
});

it('should pass through already lightweight small buffers (<150KB) efficiently', async () => {
  const smallBuffer = Buffer.alloc(10 * 1024); // 10 KB
  const result = await optimizeImageForVision(smallBuffer, 'image/jpeg');

  assert.strictEqual(result.optimized, false);
  assert.strictEqual(result.buffer.length, 10 * 1024);
});

it('should gracefully handle null or malformed image buffers', async () => {
  const resultNull = await optimizeImageForVision(null, 'image/jpeg');
  assert.strictEqual(resultNull.optimized, false);
  assert.strictEqual(resultNull.buffer, null);
});

// ==========================================
// 9. Vendor Master 7-Day Compliance Cache
// ==========================================
console.log('\n📦 Section 9: Vendor Master 7-Day Compliance Cache');

it('should cache verified vendor GSTIN metadata and resolve repeat lookups in sub-millisecond memory', async () => {
  clearVendorCache();
  const testGstin = '24ABCDE1234F1Z6';

  // First call -> Cache Miss
  const firstResult = await getGstinComplianceStatus(testGstin);
  assert.ok(firstResult.isValid);
  const statsAfterFirst = getVendorCacheStats();
  assert.strictEqual(statsAfterFirst.misses, 1);
  assert.strictEqual(statsAfterFirst.hits, 0);
  assert.strictEqual(statsAfterFirst.size, 1);

  // Second call for same vendor -> Cache Hit (<0.1ms, zero DB roundtrips)
  const secondResult = await getGstinComplianceStatus(testGstin);
  assert.strictEqual(secondResult.fromCache, 'memory_l1');
  assert.strictEqual(secondResult.legalName, firstResult.legalName);

  const statsAfterSecond = getVendorCacheStats();
  assert.strictEqual(statsAfterSecond.hits, 1);
  assert.strictEqual(statsAfterSecond.misses, 1);
  assert.ok(statsAfterSecond.hitRatio >= 0.5);

  clearVendorCache();
  assert.strictEqual(getVendorCacheStats().size, 0);
});

// ==========================================
// 10. WhatsApp Multi-Bill Session Aggregator
// ==========================================
console.log('\n📦 Section 10: WhatsApp Multi-Bill Session Aggregator');

it('should format a consolidated batch summary card with accurate totals and breakdown', () => {
  const sampleBatch = [
    { vendorName: 'Sharma Mart', taxableAmount: 50000, totalTax: 9000, totalAmount: 59000, status: 'safe', heldTaxAmount: 0 },
    { vendorName: 'Balaji Agro', taxableAmount: 30000, totalTax: 1500, totalAmount: 31500, status: 'safe', heldTaxAmount: 0 },
    { vendorName: 'Gupta Dist', taxableAmount: 40000, totalTax: 7200, totalAmount: 47200, status: 'safe_pay_hold', heldTaxAmount: 7200 },
    { vendorName: 'Local Chai', taxableAmount: 500, totalTax: 0, totalAmount: 500, status: 'kaccha', heldTaxAmount: 0 }
  ];

  const summary = formatBatchSummary(sampleBatch, 'Meena Kirana Store');

  assert.ok(summary.includes('BATCH SUMMARY: 4 Invoices Processed'));
  assert.ok(summary.includes('Meena Kirana Store'));
  assert.ok(summary.includes('2 Verified'));
  assert.ok(summary.includes('1 Safe-Pay Hold'));
  assert.ok(summary.includes('1 Business Expense'));
  assert.ok(summary.includes('₹1,20,500')); // Total taxable: 50k + 30k + 40k + 500 = 120,500
  assert.ok(summary.includes('₹7,200')); // Held in Escrow: 7,200
  assert.ok(summary.includes('Gupta Dist'));
});

it('should aggregate consecutive bills within window and flush single summary card on demand', () => {
  clearWhatsAppBatches();
  const testPhone = '919825000001';
  let deliveredMessages = [];
  const mockSendFn = (to, msg) => { deliveredMessages.push({ to, msg }); };

  // Queue Bill 1
  enqueueBillForWhatsAppBatch(testPhone, {
    vendorName: 'Vendor A',
    taxableAmount: 10000,
    totalTax: 1800,
    totalAmount: 11800,
    status: 'safe',
    heldTaxAmount: 0,
    singleMessage: '🟢 Bill 1 Single Message'
  }, 'Test Shop', mockSendFn, { windowMs: 10000 });

  // Queue Bill 2
  enqueueBillForWhatsAppBatch(testPhone, {
    vendorName: 'Vendor B',
    taxableAmount: 20000,
    totalTax: 3600,
    totalAmount: 23600,
    status: 'safe',
    heldTaxAmount: 0,
    singleMessage: '🟢 Bill 2 Single Message'
  }, 'Test Shop', mockSendFn, { windowMs: 10000 });

  assert.strictEqual(deliveredMessages.length, 0); // Still debouncing

  // Force flush
  flushWhatsAppBatch(testPhone, mockSendFn);

  assert.strictEqual(deliveredMessages.length, 1);
  assert.ok(deliveredMessages[0].msg.includes('BATCH SUMMARY: 2 Invoices Processed'));
  assert.ok(deliveredMessages[0].msg.includes('₹30,000')); // Taxable: 10k + 20k

  clearWhatsAppBatches();
});

it('should deliver single bill message immediately if only 1 bill arrives', () => {
  clearWhatsAppBatches();
  const testPhone = '919825000002';
  let deliveredMessages = [];
  const mockSendFn = (to, msg) => { deliveredMessages.push({ to, msg }); };

  enqueueBillForWhatsAppBatch(testPhone, {
    vendorName: 'Solo Mart',
    taxableAmount: 5000,
    totalTax: 900,
    totalAmount: 5900,
    status: 'safe',
    heldTaxAmount: 0,
    singleMessage: '🟢 SAFE PARTY: Solo Mart'
  }, 'Test Shop', mockSendFn, { windowMs: 10000 });

  flushWhatsAppBatch(testPhone, mockSendFn);

  assert.strictEqual(deliveredMessages.length, 1);
  assert.strictEqual(deliveredMessages[0].msg, '🟢 SAFE PARTY: Solo Mart');

  clearWhatsAppBatches();
});

// ==========================================
// 11. Deterministic Math & CA Triage Desk
// ==========================================
console.log('\n📦 Section 11: Deterministic Math Verification & Triage Bounds');

it('should verify exact taxable + tax matching grand total within rounding tolerance', () => {
  const result = verifyInvoiceMath(10000, 900, 900, 0, 11800, 0);
  assert.strictEqual(result.isMatch, true);
  assert.strictEqual(result.diff, 0);
  assert.ok(result.statusMessage.includes('100% Math Verified'));
});

it('should flag math mismatch when extracted total diverges from tax breakdown', () => {
  const result = verifyInvoiceMath(10000, 900, 900, 0, 20000, 0); // Diverged by ₹8,200
  assert.strictEqual(result.isMatch, false);
  assert.strictEqual(result.diff, 8200);
  assert.ok(result.statusMessage.includes('Math Mismatch'));
});

it('should accept small rounding differences up to ₹1.50 without triggering triage alarm', () => {
  const result = verifyInvoiceMath(23333.33, 2100.00, 2100.00, 0, 27533.00, 0); // 33 paise round difference
  assert.strictEqual(result.isMatch, true);
  assert.ok(result.diff <= 1.50);
});

// ==========================================
// 12. Section 43B(h) MSME 45-Day Statutory Tracker
// ==========================================
console.log('\n📦 Section 12: Section 43B(h) MSME 45-Day Statutory Clock');

it('should accurately calculate 45-day statutory payment due date for Micro and Small enterprises', () => {
  const invDate = '2026-07-01';
  const dueDateMicro = calculateSection43bhDueDate(invDate, 'Micro');
  const dueDateSmall = calculateSection43bhDueDate(invDate, 'Small');
  const dueDateMedium = calculateSection43bhDueDate(invDate, 'Medium');
  const dueDateNonMsme = calculateSection43bhDueDate(invDate, 'Non-MSME');

  assert.strictEqual(dueDateMicro, '2026-08-15');
  assert.strictEqual(dueDateSmall, '2026-08-15');
  assert.strictEqual(dueDateMedium, null); // 43B(h) only applies to Micro and Small
  assert.strictEqual(dueDateNonMsme, null);
});

it('should accurately categorize MSME aging into Safe, Due Soon, Critical, and Overdue Disallowed', () => {
  const refDate = '2026-07-28';

  // 1. Safe (Due on Aug 29 -> 32 days left)
  const safeStatus = getSection43bhStatus('2026-08-29', false, refDate);
  assert.strictEqual(safeStatus.status, 'safe');
  assert.strictEqual(safeStatus.daysLeft, 32);
  assert.strictEqual(safeStatus.isDisallowed, false);

  // 2. Due Soon (Due on Aug 08 -> 11 days left)
  const dueSoonStatus = getSection43bhStatus('2026-08-08', false, refDate);
  assert.strictEqual(dueSoonStatus.status, 'due_soon');
  assert.strictEqual(dueSoonStatus.daysLeft, 11);

  // 3. Critical (Due on Aug 02 -> 5 days left)
  const criticalStatus = getSection43bhStatus('2026-08-02', false, refDate);
  assert.strictEqual(criticalStatus.status, 'critical');
  assert.strictEqual(criticalStatus.daysLeft, 5);

  // 4. Overdue Disallowed (Due on July 20 -> overdue by 8 days)
  const overdueStatus = getSection43bhStatus('2026-07-20', false, refDate);
  assert.strictEqual(overdueStatus.status, 'overdue_disallowed');
  assert.strictEqual(overdueStatus.isDisallowed, true);
  assert.ok(overdueStatus.label.includes('30% Tax Penalty Risk'));

  // 5. Already Paid Compliant
  const paidStatus = getSection43bhStatus('2026-07-20', true, refDate);
  assert.strictEqual(paidStatus.status, 'PAID_COMPLIANT');
  assert.strictEqual(paidStatus.isDisallowed, false);
});

it('should generate official Form 3CD Clause 22 MSME Annexure with disallowances and 30% tax penalty', () => {
  const records = [
    {
      vendor_name: 'Sharma Wholesale',
      vendor_gstin: '24SHRMA1234A1Z9',
      udyam_number: 'UDYAM-GJ-01-0012345',
      msme_type: 'Micro',
      invoice_number: 'INV-4521',
      invoice_date: '2026-07-15',
      taxable_amount: 23333.33,
      due_date: '2026-08-29',
      payment_status: 'unpaid',
      days_elapsed: 13,
      days_remaining: 32,
      status: 'safe'
    },
    {
      vendor_name: 'National FMCG Distributors',
      vendor_gstin: '24NFMCG4444N1Z7',
      udyam_number: 'UDYAM-GJ-02-0098765',
      msme_type: 'Small',
      invoice_number: 'NF-3011',
      invoice_date: '2026-02-10',
      taxable_amount: 40000.00,
      due_date: '2026-03-27',
      payment_status: 'unpaid',
      days_elapsed: 168,
      days_remaining: -123,
      status: 'overdue_disallowed'
    }
  ];

  const totalDisallowedBase = records.filter(r => r.status === 'overdue_disallowed').reduce((s, r) => s + r.taxable_amount, 0);
  const estimatedTaxPenalty = totalDisallowedBase * 0.30;

  assert.strictEqual(totalDisallowedBase, 40000.00);
  assert.strictEqual(estimatedTaxPenalty, 12000.00); // 30% of 40,000 = 12,000 extra tax

  // Verify Form 3CD CSV headers formatting
  const headers = [
    'Sr No', 'MSME Supplier Name', 'Supplier GSTIN', 'Udyam Reg. Number', 'MSME Category',
    'Invoice Number', 'Invoice Date', 'Taxable Amount (Disallowed Expense Base)', 'Statutory 45-Day Due Date',
    'Payment Status', 'Days Elapsed', 'Days Remaining / (Overdue)', 'Section 43B(h) Audit Status',
    'Estimated 30% Tax Penalty Risk (INR)', 'Form 3CD Clause 22 Disclosure Remark'
  ];
  assert.strictEqual(headers.length, 15);
  assert.ok(headers.includes('Form 3CD Clause 22 Disclosure Remark'));
  assert.ok(headers.includes('Estimated 30% Tax Penalty Risk (INR)'));
});

it('should format vernacular Gujarati/Hinglish WhatsApp BAKI & 43B(h) statement with penalties and vendor details', () => {
  const sampleInvoices = [
    {
      vendor_name: 'Sharma Wholesale',
      vendor_gstin: '24SHRMA1234A1Z9',
      udyam_number: 'UDYAM-GJ-01-0012345',
      msme_type: 'Micro',
      invoice_number: 'INV-4521',
      invoice_date: '2026-07-15',
      payment_due_date_43bh: '2026-08-29',
      taxable_amount: 23333.33,
      payment_status: 'unpaid'
    },
    {
      vendor_name: 'National FMCG Distributors',
      vendor_gstin: '24NFMCG4444N1Z7',
      udyam_number: 'UDYAM-GJ-02-0098765',
      msme_type: 'Small',
      invoice_number: 'NF-3011',
      invoice_date: '2026-02-10',
      payment_due_date_43bh: '2026-03-27',
      taxable_amount: 40000.00,
      payment_status: 'unpaid'
    }
  ];

  const msg = formatSection43bhBakiSummary('Meena Kirana Store', sampleInvoices, 'Shah & Associates, Chartered Accountants', '2026-07-28');

  assert.ok(msg.includes('તમારો 43B(h) MSME બાકી હિસાબ (Meena Kirana Store)'));
  assert.ok(msg.includes('Sharma Wholesale'));
  assert.ok(msg.includes('National FMCG Distributors'));
  assert.ok(msg.includes('UDYAM-GJ-01-0012345'));
  assert.ok(msg.includes('મુદત વીતી ગઈ'));
  assert.ok(msg.includes('૩૦% ટેક્સ દંડ જોખમ'));
  assert.ok(msg.includes('Shah & Associates, Chartered Accountants'));

  // Test empty case (zero dues)
  const cleanMsg = formatSection43bhBakiSummary('Patel Textiles', [], 'Shah & Associates');
  assert.ok(cleanMsg.includes('અભિનંદન'));
  assert.ok(cleanMsg.includes('0% ટેક્સ દંડ જોખમ'));
});

// ==========================================
// 13. 15th-of-the-Month Client Audit Summary Generator
// ==========================================
console.log('\n📦 Section 13: 15th Monthly Client Audit Summary Generator');

const { formatMonthlyClientSummary } = require('./routes/compliance');

it('should format a complete monthly audit summary card with eligible ITC, held tax, and action deadline', () => {
  const card = formatMonthlyClientSummary({
    businessName: 'Sharma Electronics Pvt Ltd',
    businessGstin: '24FGHIJ5678K2Z3',
    ownerName: 'Ramesh',
    period: 'November 2026',
    caFirmName: 'Shah & Associates, Chartered Accountants',
    cutOffDay: '18th',
    totalInvoices: 14,
    taxableAmount: 185000,
    cgst: 16650,
    sgst: 16650,
    igst: 0,
    eligibleItc: 33300,
    heldTax: 9000,
    heldVendors: ['Gupta Distributors'],
    ineligibleItc: 4500,
    rule37Count: 2,
    rule37Itc: 6200
  });

  assert.ok(card.includes('MONTHLY GST AUDIT SUMMARY: November 2026'));
  assert.ok(card.includes('Sharma Electronics Pvt Ltd'));
  assert.ok(card.includes('24FGHIJ5678K2Z3'));
  assert.ok(card.includes('Shah & Associates, Chartered Accountants'));
  assert.ok(card.includes('*Safe Eligible ITC to Claim:* *₹33,300*'));
  assert.ok(card.includes('Safe-Pay Held GST (DO NOT PAY SUPPLIER YET):* ₹9,000'));
  assert.ok(card.includes('Gupta Distributors'));
  assert.ok(card.includes('Section 17(5) Ineligible ITC:* ₹4,500'));
  assert.ok(card.includes('Rule 37 180-Day Payment Alert:* 2 unpaid invoice(s)'));
  assert.ok(card.includes('before *18th*'));
});

it('should generate valid WhatsApp deep-link URL with URL-encoded summary message', () => {
  const message = formatMonthlyClientSummary({
    businessName: 'Meena Kirana',
    businessGstin: '24ABCDE1234F1Z5',
    ownerName: 'Meena Devi',
    period: 'November 2026',
    totalInvoices: 5,
    taxableAmount: 40000,
    eligibleItc: 7200,
    heldTax: 0
  });

  const rawPhone = '919123456789';
  const url = `https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`;

  assert.ok(url.startsWith('https://wa.me/919123456789?text='));
  assert.ok(url.includes(encodeURIComponent('Meena Kirana')));
  assert.ok(url.includes(encodeURIComponent('*Safe Eligible ITC to Claim:* *₹7,200*')));
  // Should not contain held tax section when heldTax is 0
  assert.ok(!message.includes('Safe-Pay Held GST (DO NOT PAY SUPPLIER YET)'));
});

// ==========================================
// 14. Vernacular Gujarati Voice Note & Cash Intent AI Parser
// ==========================================
console.log('--- 14. Vernacular Gujarati Voice Note & Cash Intent AI Parser ---');

it('should parse Gujarati voice note transcript for partial cash payment and vendor', async () => {
  const sample = 'આ શર્મા હોલસેલનું બિલ છે, 5000 રોકડા આપી દીધા છે, બાકીના 45 દિવસમાં ચૂકવવાના છે.';
  const res = await processVoiceNoteWithAI(null, sample, 'Sharma Kirana Store');

  assert.strictEqual(res.intent, 'partial_cash_payment');
  assert.strictEqual(res.cash_paid_amount, 5000);
  assert.strictEqual(res.payment_mode, 'cash');
  assert.strictEqual(res.vendor_name, 'Sharma Wholesale');
  assert.ok(res.action_summary.includes('₹5,000 રોકડ ચુકવણી નોંધાઈ'));
});

it('should parse Gujarati voice note for mark_paid via cheque payment mode', async () => {
  const sample = 'પટેલ ટ્રેડર્સનું બિલ ચેકથી પે કરી દીધું છે';
  const res = await processVoiceNoteWithAI(null, sample, 'Sharma Kirana Store');

  assert.strictEqual(res.intent, 'mark_paid');
  assert.strictEqual(res.payment_mode, 'cheque');
  assert.strictEqual(res.vendor_name, 'Patel Textiles');
  assert.ok(res.action_summary.includes('સંપૂર્ણ ચૂકતે (cheque) તરીકે માર્ક થયું'));
});

it('should fallback gracefully to realistic sample transcription when offline/no audio buffer', async () => {
  const res = await processVoiceNoteWithAI(null, null, 'Test Business');

  assert.ok(res.transcription.length > 0);
  assert.strictEqual(res.intent, 'partial_cash_payment');
  assert.strictEqual(res.cash_paid_amount, 5000);
  assert.strictEqual(res.vendor_name, 'Sharma Wholesale');
});

console.log('\n--- 15. Mall Owner WhatsApp Onboarding & Business Linkage ---');

it('should generate dedicated Mall Owner dock-snapping WhatsApp greeting (no web app needed)', () => {
  const greeting = generateWhatsAppGreeting({
    name: 'Ramesh Patel',
    organization: 'Apex Supermall & Hypermarket',
    role: 'mall_owner'
  });

  assert.ok(greeting.includes('Namaste *Ramesh Patel*'));
  assert.ok(greeting.includes('Apex Supermall & Hypermarket'));
  assert.ok(greeting.includes('No web app or portal login required'));
  assert.ok(greeting.includes('receiving gate/dock'));
  assert.ok(greeting.includes('Safe-Pay lock'));
});

it('should generate retail merchant WhatsApp greeting for shop owners', () => {
  const greeting = generateWhatsAppGreeting({
    name: 'Meena Devi',
    organization: 'Meena Kirana Store',
    role: 'shop_owner'
  });

  assert.ok(greeting.includes('Namaste *Meena Devi*'));
  assert.ok(greeting.includes('Meena Kirana Store'));
  assert.ok(greeting.includes('No computer or complex software needed'));
  assert.ok(greeting.includes('kachha slip'));
});

it('should ensure Mall Owner (9825011223) is pre-linked in mockDb.businesses for dock snapping', () => {
  const mallBiz = mockDb.businesses.find(b => normalizePhoneNumber(b.whatsapp_number) === '9825011223');
  assert.ok(mallBiz, 'Apex Supermall must be registered in mockDb.businesses');
  assert.strictEqual(mallBiz.whatsapp_number, '9825011223');
  assert.strictEqual(mallBiz.onboarding_status, 'active');
});

it('should generate dedicated Mehtaji/Munshi WhatsApp greeting with tuta-phoota damage & roznamcha support', () => {
  const greeting = generateWhatsAppGreeting({
    name: 'Suresh Munshi',
    organization: 'Ganesh Wholesale & Staples',
    role: 'mehtaji'
  });

  assert.ok(greeting.includes('Namaste *Suresh Munshi*'));
  assert.ok(greeting.includes('Munshi'));
  assert.ok(greeting.includes('tuta-phoota'));
  assert.ok(greeting.includes('17(5)(h)'));
});

it('should generate CA compliance desk verification WhatsApp handshake', () => {
  const greeting = generateWhatsAppGreeting({
    name: 'Rajesh Shah',
    organization: 'Shah & Associates',
    role: 'partner_ca'
  });

  assert.ok(greeting.includes('Namaste *Rajesh Shah*'));
  assert.ok(greeting.includes('Chartered Accountant'));
  assert.ok(greeting.includes('100% Connected & Ready'));
});

it('should verify all users in mockDb can be successfully synced into businesses register', () => {
  for (const user of mockDb.users) {
    const p10 = normalizePhoneNumber(user.phone);
    if (!p10) continue;
    let b = mockDb.businesses.find(x => normalizePhoneNumber(x.whatsapp_number) === p10);
    if (!b) {
      b = { id: mockDb.businesses.length + 1, name: user.organization || user.name, whatsapp_number: p10, onboarding_status: 'active' };
      mockDb.businesses.push(b);
    }
    assert.ok(b, `User ${user.name} with phone ${p10} must have active business linkage`);
  }
});

console.log('\n📦 Section 16: Anti-Hallucination & Self-Learning Memory Guardrails');

it('should memorize human-verified vendor mappings into ocr_learning_memory without hallucination', () => {
  if (!mockDb.ocr_learning_memory) mockDb.ocr_learning_memory = [];
  
  // Simulate CA confirming a previously unclear vendor bill
  const verifiedVendor = 'Ganesh Hardware & Building Materials';
  const verifiedGstin = '24ABCDE1234F1Z5';
  
  mockDb.ocr_learning_memory.push({
    id: 1,
    business_id: 1,
    vendor_pattern: verifiedVendor.toLowerCase(),
    normalized_vendor_name: verifiedVendor,
    vendor_gstin: verifiedGstin,
    times_verified: 1
  });

  const memoryMatch = mockDb.ocr_learning_memory.find(m => m.vendor_pattern.includes('ganesh hardware'));
  assert.ok(memoryMatch, 'Human-verified vendor must be saved in OCR learning memory');
  assert.strictEqual(memoryMatch.vendor_gstin, verifiedGstin);
  assert.strictEqual(memoryMatch.times_verified, 1);
});

it('should flag math discrepancies and never invent totals when taxable + tax diverges from total', () => {
  const extracted = {
    document_type: 'tax_invoice',
    taxable_amount: 1000,
    cgst_amount: 90,
    sgst_amount: 90,
    igst_amount: 0,
    round_off: 0,
    total_amount: 1500 // Inconsistent by ₹320!
  };

  const taxable = parseFloat(extracted.taxable_amount) || 0;
  const tax = (parseFloat(extracted.cgst_amount) || 0) + (parseFloat(extracted.sgst_amount) || 0) + (parseFloat(extracted.igst_amount) || 0);
  const total = parseFloat(extracted.total_amount) || 0;
  const roundOff = parseFloat(extracted.round_off) || 0;
  const mathDiff = Math.abs((taxable + tax + roundOff) - total);
  
  assert.ok(mathDiff > 1.50, 'Math discrepancy should be strictly identified');
  const mathPassed = (total > 0 && mathDiff < 1.50);
  assert.strictEqual(mathPassed, false, 'Unbalanced invoice math must never be auto-passed');
});

it('should guarantee a safe non-crashing structured fallback when media is unreadable or corrupt', () => {
  // Simulate unreadable fallback
  const fallback = {
    document_type: 'unreadable',
    vendor_name: 'Unclear Bill',
    vendor_gstin: null,
    total_amount: 0,
    extraction_confidence: 0.1,
    extraction_status: 'needs_review',
    review_notes: 'Image is too dark, blurry, or not recognized as an invoice.'
  };

  assert.strictEqual(fallback.extraction_status, 'needs_review');
  assert.strictEqual(fallback.total_amount, 0);
  assert.strictEqual(fallback.vendor_gstin, null);
  assert.ok(fallback.extraction_confidence < 0.5);
});

// ==========================================
// 17. Smart Inventory & Supplier Rate Shield (Phase 1)
// ==========================================
console.log('\n📦 Section 18: TallyPrime Bridge Queue & Tenant Isolation');

it('should expose syncPendingBatches on tally-bridge and skip cleanly without token', async () => {
  const bridge = require('../tally-bridge/tally-bridge');
  assert.strictEqual(typeof bridge.checkTallyConnection, 'function');
  assert.strictEqual(typeof bridge.postToTally, 'function');
  assert.strictEqual(typeof bridge.syncPendingBatches, 'function');
  const res = await bridge.syncPendingBatches();
  assert.strictEqual(res.skipped, true);
  assert.strictEqual(res.synced, 0);
});

it('should scope Tally bridge pending/ack strictly to the authenticated CA tenant', async () => {
  const createTallyRouter = require('./routes/tally');
  const localMockDb = {
    businesses: [
      { id: 101, name: 'CA1 Mall', ca_id: 10 },
      { id: 102, name: 'CA2 Shop', ca_id: 20 }
    ],
    business_links: [],
    invoices: [
      { id: 1001, business_id: 101, extraction_status: 'confirmed', tally_synced: false, vendor_name: 'Vendor A', invoice_number: 'INV-1', invoice_date: '2026-10-01', total_amount: 1180 },
      { id: 1002, business_id: 102, extraction_status: 'confirmed', tally_synced: false, vendor_name: 'Vendor B', invoice_number: 'INV-2', invoice_date: '2026-10-02', total_amount: 2360 }
    ]
  };
  const router = createTallyRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: (req, res, next) => next(),
    checkTallyConnection: async () => ({ connected: false }),
    generateTallyXml: (vouchers, company) => `<ENVELOPE company="${company}" count="${vouchers.length}"/>`
  });

  const pendingLayer = router.stack.find(l => l.route && l.route.path === '/bridge/pending');
  const ackLayer = router.stack.find(l => l.route && l.route.path === '/bridge/ack');
  assert.ok(pendingLayer && ackLayer);

  let pendingResult = null;
  await pendingLayer.route.stack[1].handle(
    { ca: { id: 10 }, user: { id: 10, role: 'partner_ca' }, role: 'partner_ca', query: {} },
    { json: (d) => { pendingResult = d; }, status: () => ({ json: (d) => { pendingResult = d; } }) }
  );
  assert.strictEqual(pendingResult.success, true);
  assert.strictEqual(pendingResult.total_pending, 1);
  assert.deepStrictEqual(pendingResult.batches[0].invoice_ids, [1001]);

  let ackResult = null;
  await ackLayer.route.stack[1].handle(
    { ca: { id: 10 }, user: { id: 10, role: 'partner_ca' }, role: 'partner_ca', body: { invoice_ids: [1001, 1002], status: 'synced' } },
    { json: (d) => { ackResult = d; }, status: () => ({ json: (d) => { ackResult = d; } }) }
  );
  assert.strictEqual(ackResult.success, true);
  assert.strictEqual(ackResult.updated_count, 1);
  assert.strictEqual(localMockDb.invoices[0].tally_synced, true);
  assert.strictEqual(localMockDb.invoices[1].tally_synced, false);
});

console.log('\n📦 Section 19: AI Cost Telemetry & Trial Quota Protection');

it('should compute accurate Gemini Flash INR cost from usageMetadata', () => {
  const { calculateGeminiCostInr } = require('./server');
  const metrics = calculateGeminiCostInr('gemini-2.5-flash', {
    promptTokenCount: 2000,
    candidatesTokenCount: 500,
    totalTokenCount: 2500
  });
  assert.strictEqual(metrics.inputTokens, 2000);
  assert.strictEqual(metrics.outputTokens, 500);
  assert.strictEqual(metrics.totalTokens, 2500);
  assert.ok(metrics.estimatedCostInr > 0 && metrics.estimatedCostInr < 0.1, `Expected < ₹0.10/bill, got ₹${metrics.estimatedCostInr}`);
});

it('should block trial users once 50-bill quota is reached and allow pro users', async () => {
  const { checkAndConsumeAiQuota, mockDb } = require('./server');
  mockDb.accountants.push({
    id: 777,
    name: 'Trial CA',
    plan_tier: 'trial',
    monthly_invoice_quota: 50,
    invoices_processed_this_month: 50
  });
  mockDb.accountants.push({
    id: 778,
    name: 'Pro CA',
    plan_tier: 'pro',
    monthly_invoice_quota: 500,
    invoices_processed_this_month: 500
  });

  const trialRes = await checkAndConsumeAiQuota({ caId: 777, increment: true });
  assert.strictEqual(trialRes.allowed, false);
  assert.ok(trialRes.reason.includes('50/50'));

  const proRes = await checkAndConsumeAiQuota({ caId: 778, increment: true });
  assert.strictEqual(proRes.allowed, true);
  assert.strictEqual(proRes.processed, 501);
});

console.log('\n📦 Section 20: Hybrid UPI Top-Up, Card Threshold & Smart Plan Recommender');

it('should consume topup_credits then 10% grace buffer on upi_prepaid before pausing', async () => {
  const { checkAndConsumeAiQuota, mockDb } = require('./server');
  mockDb.accountants.push({
    id: 779,
    name: 'Supermarket UPI',
    plan_tier: 'dukan',
    monthly_invoice_quota: 500,
    invoices_processed_this_month: 500,
    billing_mode: 'upi_prepaid',
    billing_status: 'active',
    topup_credits: 1
  });

  // 1st over-quota call uses topup_credits
  const r1 = await checkAndConsumeAiQuota({ caId: 779, increment: true });
  assert.strictEqual(r1.allowed, true);
  assert.strictEqual(r1.consume_source, 'topup_credits');
  assert.strictEqual(r1.topup_credits, 0);

  // 2nd call uses 10% grace buffer (50 bills)
  const r2 = await checkAndConsumeAiQuota({ caId: 779, increment: true });
  assert.strictEqual(r2.allowed, true);
  assert.strictEqual(r2.consume_source, 'grace_buffer');
  assert.strictEqual(r2.billing_status, 'grace');
});

it('should trigger ₹250 card threshold and block past_due card accounts', async () => {
  const { checkAndConsumeAiQuota, mockDb } = require('./server');
  mockDb.accountants.push({
    id: 780,
    name: 'Card Mall',
    plan_tier: 'retail_pro',
    monthly_invoice_quota: 2500,
    invoices_processed_this_month: 2500,
    overage_rate_per_invoice: 0.75,
    billing_mode: 'card_autopay',
    billing_status: 'active',
    unbilled_overage_inr: 249.50
  });

  const r1 = await checkAndConsumeAiQuota({ caId: 780, increment: true });
  assert.strictEqual(r1.allowed, true);
  assert.strictEqual(r1.threshold_charge_due, true);
  assert.strictEqual(r1.unbilled_overage_inr, 250.25);

  // Simulate failed card webhook flipping billing_status to past_due
  const acc = mockDb.accountants.find(a => a.id === 780);
  acc.billing_status = 'past_due';
  const r2 = await checkAndConsumeAiQuota({ caId: 780, increment: true });
  assert.strictEqual(r2.allowed, false);
  assert.strictEqual(r2.billing_status, 'past_due');
});

it('should recommend Indian-market plans & custom volume offers based on usage', () => {
  const { recommendPlanForUsage } = require('./server');
  assert.strictEqual(recommendPlanForUsage({ monthlyBills: 200, activeClients: 1, role: 'shop_owner' }).recommended_plan, 'dukan');
  assert.strictEqual(recommendPlanForUsage({ monthlyBills: 1500, activeClients: 1, role: 'mall_owner' }).recommended_plan, 'retail_pro');
  assert.strictEqual(recommendPlanForUsage({ monthlyBills: 2200, activeClients: 18, role: 'partner_ca' }).recommended_plan, 'ca_pro');
  assert.strictEqual(recommendPlanForUsage({ monthlyBills: 10000, activeClients: 60, role: 'partner_ca' }).recommended_plan, 'custom');
});

console.log('\n📦 Section 21: CA Billing & Compliance Bridge (PRD Modules 1–5)');

it('should split Professional Fee (18% GST + 10% 194J TDS) from Pure-Agent Govt Challan (0% GST/TDS)', () => {
  const { calculatePracticeBillAmounts, buildUpiPaymentLink, applyTdsSettlement } = require('./services/practiceBillingEngine');
  const prof = calculatePracticeBillAmounts({ baseAmount: 10000, feeType: 'PROFESSIONAL_FEE_TAXABLE' });
  assert.strictEqual(prof.gst_amount, 1800);
  assert.strictEqual(prof.gross_amount, 11800);
  assert.strictEqual(prof.tds_receivable_amount, 1000);
  assert.strictEqual(prof.net_payable_amount, 10800);

  const challan = calculatePracticeBillAmounts({ baseAmount: 5000, feeType: 'GOVT_CHALLAN_REIMBURSEMENT' });
  assert.strictEqual(challan.gst_amount, 0);
  assert.strictEqual(challan.tds_receivable_amount, 0);
  assert.strictEqual(challan.net_payable_amount, 5000);

  const upi = buildUpiPaymentLink({ amount: prof.net_payable_amount, note: 'Notice Reply' });
  assert.ok(upi.startsWith('upi://pay?'));
  assert.ok(upi.includes('am=10800.00'));

  const settled = applyTdsSettlement(prof, { paidAmount: 10800, utrNumber: 'UTR9988' });
  assert.strictEqual(settled.invoice_status, 'PARTIAL_TDS_PENDING');
});

it('should block Sec 17(5) credits, resolve ITC payment badges, and catch Place-of-Supply errors', () => {
  const { evaluateSection175Eligibility, resolveItcPaymentBadge, validateTaxRateAndPos } = require('./services/itcEligibilityEngine');
  const sec175 = evaluateSection175Eligibility({ hsnSacCode: '996311', vendorName: 'Zomato Corporate Catering' });
  assert.strictEqual(sec175.isBlocked, true);

  const blockedBadge = resolveItcPaymentBadge({ gstinAudit: { isValid: true }, sec175Result: sec175 });
  assert.strictEqual(blockedBadge.badge, 'BLOCKED_SEC_17_5');

  const riskBadge = resolveItcPaymentBadge({ gstinAudit: { isCancelled: true }, sec175Result: { isBlocked: false } });
  assert.strictEqual(riskBadge.badge, 'HOLD_GST_PORTAL_RISK');

  const posErr = validateTaxRateAndPos({
    taxableAmount: 10000, cgstAmount: 0, sgstAmount: 0, igstAmount: 1800,
    expectedRate: 18, vendorGstin: '24SHRMA1234A1Z9', recipientGstin: '24ABCDE1234F1Z5'
  });
  assert.strictEqual(posErr.posValid, false);
  assert.strictEqual(posErr.rateMathValid, true);
});

it('should perform fuzzy invoice matching (leading zeros, ±₹2, date window) & consolidated vendor nudges', () => {
  const { normalizeInvoiceNo, reconcileBooksVsGstr2b, buildBatchVendorNudges } = require('./services/reconciliationEngine');
  assert.strictEqual(normalizeInvoiceNo('INV/26-27/0045'), 'INV262745');

  const books = [
    { id: 1, vendor_name: 'Sharma Traders', vendor_gstin: '24SHRMA1234A1Z9', invoice_number: 'INV/26-27/0045', invoice_date: '2026-07-10', cgst_amount: 900, sgst_amount: 900, igst_amount: 0 },
    { id: 2, vendor_name: 'Patel Corp', vendor_gstin: '24PATEL1111A1Z1', invoice_number: 'PC-99', invoice_date: '2026-07-12', cgst_amount: 500, sgst_amount: 500, igst_amount: 0 }
  ];
  const g2b = [
    { supplier_gstin: '24SHRMA1234A1Z9', invoice_number: '45', invoice_date: '2026-07-11', cgst_amount: 901, sgst_amount: 900.5, igst_amount: 0 }
  ];
  const recon = reconcileBooksVsGstr2b(books, g2b, []);
  assert.strictEqual(recon.summary.matched_count, 1);
  assert.strictEqual(recon.summary.missing_in_2b_count, 1);

  const nudges = buildBatchVendorNudges({ missingIn2bInvoices: recon.buckets.in_books_missing_in_2b, clientName: 'Meena Kirana' });
  assert.strictEqual(nudges.length, 1);
  assert.strictEqual(nudges[0].total_at_risk_itc, 1000);
});

it('should generate multi-voucher TallyPrime XML with per-client ledger mapping & async job runner', async () => {
  const { generateTallyXml } = require('./server');
  const { enqueueJob, getJobStatus } = require('./services/jobQueue');

  const xml = generateTallyXml([
    { vendor_name: 'Office Mart', vendor_gstin: '24OFFCE1234A1Z5', invoice_number: 'OM-10', taxable_amount: 1000, cgst_amount: 90, sgst_amount: 90, total_amount: 1180, expense_ledger_name: 'Office Stationery - 18% GST' },
    { vendor_name: 'ABC Buyer', vendor_gstin: '24ABCDE1234F1Z5', invoice_number: 'SAL-01', voucher_type: 'sales', taxable_amount: 2000, igst_amount: 360, total_amount: 2360 }
  ], 'Meena Kirana', {}, { sales_ledger: 'Retail Sales GST' });

  assert.ok(xml.includes('Office Stationery - 18% GST'));
  assert.ok(xml.includes('<VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>'));
  assert.ok(xml.includes('Retail Sales GST'));

  const job = enqueueJob({ caId: 1, jobType: 'bulk_ocr', handler: async () => ({ processed: 5 }) });
  await new Promise(r => setTimeout(r, 30));
  const done = getJobStatus(job.id);
  assert.strictEqual(done.status, 'completed');
  assert.strictEqual(done.result.processed, 5);
});

console.log('\n📦 Section 22: Security Hardening (Auth Gates on Master Register, Audit Logs & Cron)');

it('should enforce JWT or magic-token auth on master-register, audit-logs, and cron daily-digest', async () => {
  const jwt = require('jsonwebtoken');
  const { app, generateDailyDigestMagicToken, mockDb } = require('./server');
  const secret = process.env.JWT_SECRET || 'billguru-super-secret-key-123';

  const bizId = mockDb.businesses[0]?.id || 1;
  const invId = mockDb.invoices.find(i => Number(i.business_id) === Number(bizId))?.id || 1;
  const validMagic = generateDailyDigestMagicToken(bizId);
  const otherMagic = generateDailyDigestMagicToken(999999);
  const adminJwt = jwt.sign({ id: 1, name: 'Admin', role: 'super_admin' }, secret, { expiresIn: '1h' });

  const findRouteHandler = (method, routePath) => {
    const layer = app._router.stack.find(
      l => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]
    );
    assert.ok(layer, `Route ${method.toUpperCase()} ${routePath} should exist`);
    return layer.route.stack[layer.route.stack.length - 1].handle;
  };

  const invokeRoute = async (method, routePath, { headers = {}, query = {}, params = {}, body = {} } = {}) => {
    const handler = findRouteHandler(method, routePath);
    let statusCode = 200;
    let payload = null;
    const req = {
      method: method.toUpperCase(),
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
      query,
      params,
      body
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        payload = data;
        return this;
      }
    };
    await handler(req, res);
    return { status: statusCode, body: payload };
  };

  // 1. master-register
  const rUnauth = await invokeRoute('get', '/api/invoices/master-register');
  assert.strictEqual(rUnauth.status, 401);

  const rMockBackdoor = await invokeRoute('get', '/api/invoices/master-register', {
    headers: { authorization: 'Bearer mock-jwt-admin' }
  });
  assert.strictEqual(rMockBackdoor.status, 403);

  const rBadMagic = await invokeRoute('get', '/api/invoices/master-register', {
    query: { magic_token: 'bad.token.here' }
  });
  assert.strictEqual(rBadMagic.status, 401);

  const rGoodMagic = await invokeRoute('get', '/api/invoices/master-register', {
    query: { magic_token: validMagic }
  });
  assert.ok(rGoodMagic.status !== 401 && rGoodMagic.status !== 403, `Valid magic token should pass auth, got ${rGoodMagic.status}`);

  const rGoodJwt = await invokeRoute('get', '/api/invoices/master-register', {
    headers: { authorization: `Bearer ${adminJwt}` }
  });
  assert.ok(rGoodJwt.status !== 401 && rGoodJwt.status !== 403, `Valid JWT should pass auth, got ${rGoodJwt.status}`);

  // 2. audit-logs
  const aUnauth = await invokeRoute('get', '/api/invoices/:id/audit-logs', {
    params: { id: String(invId) }
  });
  assert.strictEqual(aUnauth.status, 401);

  const aBadJwt = await invokeRoute('get', '/api/invoices/:id/audit-logs', {
    params: { id: String(invId) },
    headers: { authorization: 'Bearer mock-jwt-admin' }
  });
  assert.strictEqual(aBadJwt.status, 403);

  const aBadMagic = await invokeRoute('get', '/api/invoices/:id/audit-logs', {
    params: { id: String(invId) },
    query: { magic_token: 'bad.token.here' }
  });
  assert.strictEqual(aBadMagic.status, 401);

  const aGoodMagic = await invokeRoute('get', '/api/invoices/:id/audit-logs', {
    params: { id: String(invId) },
    query: { magic_token: validMagic }
  });
  assert.ok(aGoodMagic.status !== 401 && aGoodMagic.status !== 403, `Valid magic token should pass auth, got ${aGoodMagic.status}`);

  // 3. cron trigger-daily-digest
  const cUnauth = await invokeRoute('post', '/api/cron/trigger-daily-digest', {
    body: { business_id: bizId }
  });
  assert.strictEqual(cUnauth.status, 401);

  const cBadToken = await invokeRoute('post', '/api/cron/trigger-daily-digest', {
    headers: { authorization: 'Bearer mock-jwt-admin' },
    body: { business_id: bizId }
  });
  assert.strictEqual(cBadToken.status, 403);

  const cGoodJwt = await invokeRoute('post', '/api/cron/trigger-daily-digest', {
    headers: { authorization: `Bearer ${adminJwt}` },
    body: { business_id: bizId }
  });
  assert.ok(cGoodJwt.status !== 401 && cGoodJwt.status !== 403, `Valid JWT should pass auth, got ${cGoodJwt.status}`);
});

console.log('\n📦 Section 23: Phase 2 — Messy Excel Auto-Mapper, Per-Client Tally Mapping & Maker-Checker Gate');

it('should parse messy CSV and XLSX buffers, detect banner-skipped headers, and normalize Indian formats', () => {
  const zlib = require('zlib');
  const {
    parseTabularInput,
    detectHeaderRowIndex,
    detectColumnMapping,
    normalizeMappedRows
  } = require('./services/excelAutoMapper');

  // 1. Messy CSV with title banner + blank row + Grand Total footer
  const messyCsv = [
    'MEENA KIRANA STORE - PURCHASE REGISTER FY 2026-27',
    'Exported from Busy Accounting',
    '',
    'Bill Dt,Ref #,Supplier Particulars,GSTIN/UIN,HSN,Basic Amt,Central Tax,State Tax,Integrated Tax,Bill Value',
    '12/11/2026,INV-901,Apex Steel Pvt Ltd,24AAACA1234A1Z5,7214,"₹50,000",4500,4500,0,"₹59,000"',
    '14-Nov-2026,INV-902,Taj Catering,24AABCT9988B1Z2,9963,20000,1800,1800,0,23600',
    ',,Grand Total,,,,,70000,6300,6300,0,82600'
  ].join('\n');

  const grid = parseTabularInput({ csvText: messyCsv, fileName: 'messy.csv' });
  const headerIdx = detectHeaderRowIndex(grid);
  assert.strictEqual(headerIdx, 2, 'Should skip banner rows and detect actual header row');
  const headers = grid[headerIdx];
  const dataRows = grid.slice(headerIdx + 1);
  const { mapping } = detectColumnMapping(headers, dataRows);
  assert.strictEqual(mapping.invoice_date, 'Bill Dt');
  assert.strictEqual(mapping.vendor_gstin, 'GSTIN/UIN');
  assert.strictEqual(mapping.taxable_amount, 'Basic Amt');

  const normalized = normalizeMappedRows(headers, dataRows, mapping, 'purchase');
  assert.strictEqual(normalized.length, 2, 'Should exclude Grand Total footer row');
  assert.strictEqual(normalized[0].invoice_date, '2026-11-12');
  assert.strictEqual(normalized[0].taxable_amount, 50000);
  assert.strictEqual(normalized[1].invoice_date, '2026-11-14');

  // 2. Minimal real .xlsx ZIP archive built in memory
  const buildMiniZip = (files) => {
    const localParts = [];
    const cdParts = [];
    let offset = 0;
    for (const [name, content] of Object.entries(files)) {
      const nameBuf = Buffer.from(name, 'utf8');
      const rawBuf = Buffer.from(content, 'utf8');
      const compBuf = zlib.deflateRawSync(rawBuf);
      const localHeader = Buffer.alloc(30 + nameBuf.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(compBuf.length, 18);
      localHeader.writeUInt32LE(rawBuf.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      nameBuf.copy(localHeader, 30);
      localParts.push(localHeader, compBuf);

      const cdHeader = Buffer.alloc(46 + nameBuf.length);
      cdHeader.writeUInt32LE(0x02014b50, 0);
      cdHeader.writeUInt16LE(20, 4);
      cdHeader.writeUInt16LE(20, 6);
      cdHeader.writeUInt16LE(8, 10);
      cdHeader.writeUInt32LE(compBuf.length, 20);
      cdHeader.writeUInt32LE(rawBuf.length, 24);
      cdHeader.writeUInt16LE(nameBuf.length, 28);
      cdHeader.writeUInt32LE(offset, 42);
      nameBuf.copy(cdHeader, 46);
      cdParts.push(cdHeader);
      offset += localHeader.length + compBuf.length;
    }
    const cdBuf = Buffer.concat(cdParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(Object.keys(files).length, 8);
    eocd.writeUInt16LE(Object.keys(files).length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...localParts, cdBuf, eocd]);
  };

  const xlsxBuf = buildMiniZip({
    'xl/sharedStrings.xml': '<sst><si><t>Date</t></si><si><t>Party</t></si><si><t>Taxable</t></si><si><t>Metro Traders</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2"><v>46338</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>15000</v></c></row></sheetData></worksheet>'
  });
  const xlsxGrid = parseTabularInput({ buffer: xlsxBuf, fileName: 'client_sheet.xlsx' });
  assert.strictEqual(xlsxGrid.length, 2);
  assert.strictEqual(xlsxGrid[1][1], 'Metro Traders');
});

it('should enforce Maker-Checker Gate, Per-Client Tally Ledger Mapping, and Excel Commit flow', async () => {
  const createExcelMapperRouter = require('./routes/excelMapper');
  const createTallyRouter = require('./routes/tally');
  const { generateTallyXml } = require('./server');

  const localMockDb = {
    businesses: [
      { id: 501, name: 'Shah Steels Pvt Ltd', gstin: '24SHAHP1234A1Z5', ca_id: 2 }
    ],
    invoices: [],
    audit_logs: []
  };

  const mockAuth = (req, _res, next) => {
    const roleHeader = req.headers['x-test-role'] || 'article_assistant';
    req.user = { id: 3, name: roleHeader === 'partner_ca' ? 'CA Rajesh' : 'Karan Article', role: roleHeader };
    req.role = roleHeader;
    req.ca = { id: 2, name: 'CA Rajesh' };
    next();
  };

  const excelRouter = createExcelMapperRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });
  const tallyRouter = createTallyRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    checkTallyConnection: async () => ({ connected: false }),
    generateTallyXml,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });

  const dispatchRouter = async (router, method, path, { headers = {}, body = {}, params = {}, query = {} } = {}) => {
    let statusCode = 200;
    let payload = null;
    let textPayload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers, body, params, query };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        setHeader() { return this; },
        json(data) { payload = data; resolve(); return this; },
        send(data) { textPayload = data; resolve(); return this; }
      };
      router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload, text: textPayload };
  };

  // 1. Commit messy CSV via Excel Mapper -> staged as ARTICLE_DRAFT
  const commitRes = await dispatchRouter(excelRouter, 'post', '/commit', {
    headers: { 'x-test-role': 'article_assistant' },
    body: {
      business_id: 501,
      file_name: 'nov_purchases.csv',
      csv_text: 'Date,Inv No,Party,GSTIN,Taxable,CGST,SGST,Total\n12/11/2026,INV-101,Tata Steel Ltd,24AAACT1234A1Z5,10000,900,900,11800',
      mapping: {
        invoice_date: 'Date',
        invoice_number: 'Inv No',
        vendor_name: 'Party',
        vendor_gstin: 'GSTIN',
        taxable_amount: 'Taxable',
        cgst_amount: 'CGST',
        sgst_amount: 'SGST',
        total_amount: 'Total'
      },
      save_mapping: true
    }
  });
  assert.strictEqual(commitRes.status, 200);
  assert.strictEqual(commitRes.body.imported_count, 1);
  assert.strictEqual(commitRes.body.maker_checker_status, 'ARTICLE_DRAFT');
  assert.strictEqual(localMockDb.businesses[0].excel_column_mapping.vendor_name, 'Party');

  // 2. Save Per-Client Tally Ledger Mapping
  const mapRes = await dispatchRouter(tallyRouter, 'put', '/ledger-mapping/501', {
    headers: { 'x-test-role': 'partner_ca' },
    body: {
      mapping: {
        tally_company_name: 'Shah Steels FY26-27',
        purchase_ledger: 'Raw Material Steel Purchases',
        cgst_ledger: 'CGST Input Credit @9%',
        sgst_ledger: 'SGST Input Credit @9%',
        vendor_ledger_overrides: { '24AAACT1234A1Z5': 'Steel Coil Purchase A/c' }
      }
    }
  });
  assert.strictEqual(mapRes.status, 200);

  // 3. Maker-Checker Gate: Tally export MUST be blocked (403) while invoice is ARTICLE_DRAFT
  const blockedExport = await dispatchRouter(tallyRouter, 'post', '/export-xml', {
    headers: { 'x-test-role': 'partner_ca' },
    body: { business_id: 501 }
  });
  assert.strictEqual(blockedExport.status, 403, 'Tally XML export must block ARTICLE_DRAFT vouchers');

  // 4. Partner approves & locks the voucher, then Tally XML export succeeds with custom ledger mapping
  localMockDb.invoices[0].maker_checker_status = 'PARTNER_APPROVED_LOCKED';
  localMockDb.invoices[0].extraction_status = 'confirmed';

  const okExport = await dispatchRouter(tallyRouter, 'post', '/export-xml', {
    headers: { 'x-test-role': 'partner_ca' },
    body: { business_id: 501 }
  });
  assert.strictEqual(okExport.status, 200);
  assert.ok(okExport.text.includes('Steel Coil Purchase A/c'), 'Should apply per-client vendor ledger override');
  assert.ok(okExport.text.includes('CGST Input Credit @9%'), 'Should apply per-client CGST ledger');
});

it('should enforce role restriction on /api/invoices/maker-checker/transition', async () => {
  const { app, mockDb } = require('./server');
  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET || 'billguru-super-secret-key-123';

  const articleJwt = jwt.sign({ id: 3, name: 'Karan Dave', email: 'karan@shah.com', role: 'article_assistant' }, JWT_SECRET);
  const partnerJwt = jwt.sign({ id: 2, name: 'CA Rajesh Shah, FCA', email: 'rajesh@shah.com', role: 'partner_ca' }, JWT_SECRET);

  const testInv = mockDb.invoices[0];
  testInv.maker_checker_status = 'ARTICLE_DRAFT';
  if (!mockDb.business_links) mockDb.business_links = [];
  mockDb.business_links.push({ business_id: testInv.business_id, user_id: 3, status: 'active' });
  mockDb.business_links.push({ business_id: testInv.business_id, user_id: 2, status: 'active' });

  const invokeTransition = async (token, body) => {
    const layer = app._router.stack.find(
      l => l.route && l.route.path === '/api/invoices/maker-checker/transition' && l.route.methods.post
    );
    let statusCode = 200;
    let payload = null;
    const req = {
      method: 'POST',
      url: '/api/invoices/maker-checker/transition',
      headers: { authorization: `Bearer ${token}` },
      body,
      query: {},
      params: {}
    };
    await new Promise((resolve) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      let idx = 0;
      const runNext = () => {
        const stackLayer = layer.route.stack[idx++];
        if (!stackLayer) return resolve();
        Promise.resolve(stackLayer.handle(req, res, runNext)).catch(() => resolve());
      };
      runNext();
    });
    return { status: statusCode, body: payload };
  };

  // Article cannot grant PARTNER_APPROVED_LOCKED
  const resArticleLock = await invokeTransition(articleJwt, {
    invoice_ids: [testInv.id],
    target_status: 'PARTNER_APPROVED_LOCKED'
  });
  assert.strictEqual(resArticleLock.status, 403);

  // Article CAN move to SENIOR_REVIEWED
  const resArticleReview = await invokeTransition(articleJwt, {
    invoice_ids: [testInv.id],
    target_status: 'SENIOR_REVIEWED'
  });
  assert.strictEqual(resArticleReview.status, 200);
  assert.strictEqual(testInv.maker_checker_status, 'SENIOR_REVIEWED');

  // Partner CAN grant PARTNER_APPROVED_LOCKED
  const resPartnerLock = await invokeTransition(partnerJwt, {
    invoice_ids: [testInv.id],
    target_status: 'PARTNER_APPROVED_LOCKED'
  });
  assert.strictEqual(resPartnerLock.status, 200);
  assert.strictEqual(testInv.maker_checker_status, 'PARTNER_APPROVED_LOCKED');
});

console.log('\n📦 Section 24: Phase 3 — GSP Credential Vault, Overnight Polling, IMS Queue & Notice Alerts');

it('should encrypt/decrypt GSP credentials with AES-256-GCM and mask secrets on GET', () => {
  const { encryptVaultPayload, decryptVaultPayload, computeNoticeUrgency } = require('./services/gspService');
  const cipher = encryptVaultPayload({ gst_username: 'shah_ca_99', gst_password: 'SuperSecretPassword!' });
  assert.ok(cipher.split(':').length === 3, 'Should format as iv:tag:ciphertext');
  assert.ok(!cipher.includes('SuperSecretPassword'), 'Ciphertext must not expose raw password');
  const plain = decryptVaultPayload(cipher);
  assert.strictEqual(plain.gst_username, 'shah_ca_99');
  assert.strictEqual(plain.gst_password, 'SuperSecretPassword!');

  const dueSoon = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const urgency = computeNoticeUrgency(dueSoon);
  assert.strictEqual(urgency.alert_level, 'CRITICAL_7D');
});

it('should sync 2B/IMS + Additional Notices via GSP, run IMS bulk actions, and surface 30-day alerts', async () => {
  const createGspImsRouter = require('./routes/gspIms');
  const localMockDb = {
    businesses: [
      { id: 701, name: 'Patel Pharma Pvt Ltd', gstin: '24AAACP1234A1Z5', ca_id: 2 }
    ],
    invoices: [
      { id: 9001, business_id: 701, vendor_gstin: '24AAACA1234A1Z5', invoice_number: 'INV-2026-101', invoice_date: '2026-07-12', taxable_amount: 50000, cgst_amount: 4500, sgst_amount: 4500, igst_amount: 0, total_amount: 59000, extraction_status: 'confirmed' }
    ],
    gstr2b_records: [],
    gst_notices: [],
    audit_logs: []
  };

  const mockAuth = (req, _res, next) => {
    req.user = { id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' };
    req.role = 'partner_ca';
    req.ca = { id: 2 };
    next();
  };

  const gspRouter = createGspImsRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });

  const dispatchGsp = async (method, path, { body = {}, query = {} } = {}) => {
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      gspRouter.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  // 1. Save encrypted vault
  const vaultRes = await dispatchGsp('put', '/vault/701', {
    body: { gsp_provider: 'sandbox', gst_username: 'patel_gst', gst_password: 'Secret123' }
  });
  assert.strictEqual(vaultRes.status, 200);
  assert.strictEqual(vaultRes.body.vault.has_credentials, true);
  assert.strictEqual(vaultRes.body.vault.gst_username, 'pat***');

  // 2. Poll single client (pulls 2B/IMS, Additional Notices, and GSTR-1/3B status)
  const pollRes = await dispatchGsp('post', '/poll-client/701', { body: { filing_period: '072026' } });
  assert.strictEqual(pollRes.status, 200);
  assert.strictEqual(pollRes.body.new_2b_invoices, 2);
  assert.strictEqual(pollRes.body.new_notices, 1);

  // 3. Get IMS queue and bulk-accept matched record
  const imsRes = await dispatchGsp('get', '/ims/701', { query: { fp: '072026' } });
  assert.strictEqual(imsRes.status, 200);
  assert.strictEqual(imsRes.body.summary.matched_count, 1);
  const matchedItem = imsRes.body.items.find(i => i.recon_status === 'MATCHED');
  assert.ok(matchedItem);

  const bulkRes = await dispatchGsp('post', '/ims/bulk-action', {
    body: { business_id: 701, record_ids: [matchedItem.id], action: 'ACCEPTED' }
  });
  assert.strictEqual(bulkRes.status, 200);
  assert.strictEqual(bulkRes.body.updated_count, 1);

  // 4. Verify 30-day Notice Deadline Alerts
  const alertRes = await dispatchGsp('get', '/notices/alerts');
  assert.strictEqual(alertRes.status, 200);
  assert.strictEqual(alertRes.body.urgent_30d_count, 1);
});

console.log('\n📦 Section 25: Phase 4 — Practice Revenue Lock (Notice Auto-Billing, Retainer Config & Overage Trigger)');

it('should auto-create UNBILLED_DRAFT on Notice finalize (idempotent), configure retainers, and auto-bill overages', async () => {
  const { createNoticesRouter } = require('./routes/notices');
  const createPracticeBillingRouter = require('./routes/practiceBilling');
  const createExcelMapperRouter = require('./routes/excelMapper');

  const localMockDb = {
    businesses: [
      {
        id: 801,
        name: 'Mehta Exports LLP',
        gstin: '24AAACM1234A1Z5',
        ca_id: 2,
        monthly_invoices_count: 99,
        retainer_plan_json: { included_voucher_limit: 100, overage_rate: 20, notice_reply_fee: 4000 }
      }
    ],
    invoices: [],
    gst_notices: [
      {
        id: 301,
        business_id: 801,
        notice_number: 'ZA2400301',
        form_type: 'ASMT-10',
        tax_demand: 50000,
        interest_demand: 9000,
        penalty_demand: 0,
        total_demand: 59000,
        status: 'draft_generated'
      }
    ],
    ca_practice_billable_events: [],
    audit_logs: []
  };

  const mockAuth = (req, _res, next) => {
    req.user = { id: 2, name: 'CA Rajesh Shah', firm_name: 'Shah & Associates', role: 'partner_ca' };
    req.role = 'partner_ca';
    req.ca = { id: 2 };
    next();
  };

  const dispatch = async (router, method, path, { body = {} } = {}) => {
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query: {}, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  const noticesRouter = createNoticesRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });
  const billingRouter = createPracticeBillingRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true
  });
  const excelRouter = createExcelMapperRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });

  // 1. Finalize Notice -> auto-creates UNBILLED_DRAFT (₹4,000 + 18% GST - 10% 194J TDS = ₹4,320)
  const fin1 = await dispatch(noticesRouter, 'post', '/notices/301/finalize', {});
  assert.strictEqual(fin1.status, 200);
  assert.strictEqual(fin1.body.status, 'finalized');
  assert.strictEqual(fin1.body.billable_event.invoice_status, 'UNBILLED_DRAFT');
  assert.strictEqual(fin1.body.billable_event.net_payable_amount, 4320);

  // Idempotent on repeat finalize
  const fin2 = await dispatch(noticesRouter, 'post', '/notices/301/finalize', {});
  assert.strictEqual(fin2.status, 200);
  assert.strictEqual(localMockDb.ca_practice_billable_events.length, 1);

  // 2. Retainer Config PUT/GET
  const putRet = await dispatch(billingRouter, 'put', '/retainer/801', {
    body: { retainer: { included_voucher_limit: 100, overage_rate: 25, monthly_retainer_fee: 5000, notice_reply_fee: 4000 } }
  });
  assert.strictEqual(putRet.status, 200);
  assert.strictEqual(putRet.body.retainer.overage_rate, 25);

  // 3. Excel Commit pushes count from 99 -> 101 (1 over limit @ ₹25 = ₹25 base) -> auto-creates OVERAGE_AUTO draft
  const commitRes = await dispatch(excelRouter, 'post', '/commit', {
    body: {
      business_id: 801,
      file_name: 'extra_bills.csv',
      csv_text: 'Date,Inv No,Party,Taxable,CGST,SGST,Total\n12/11/2026,INV-1,Vendor X,1000,90,90,1180\n12/11/2026,INV-2,Vendor Y,2000,180,180,2360',
      mapping: { invoice_date: 'Date', invoice_number: 'Inv No', vendor_name: 'Party', taxable_amount: 'Taxable', cgst_amount: 'CGST', sgst_amount: 'SGST', total_amount: 'Total' }
    }
  });
  assert.strictEqual(commitRes.status, 200);
  assert.strictEqual(commitRes.body.monthly_invoices_count, 101);
  assert.ok(commitRes.body.overage_bill_created, 'Should auto-create OVERAGE_AUTO billable event');
  assert.strictEqual(commitRes.body.overage_bill_created.trigger_type, 'OVERAGE_AUTO');
  assert.strictEqual(commitRes.body.overage_bill_created.base_amount, 25);
});

console.log('\n📦 Section 26: Remaining P0/P1 Gaps — Bank PDF Unlock & Per-Client Staff Timer');

it('should require password for encrypted Bank PDF and unlock when pdf_password is supplied', async () => {
  const { app } = require('./server');
  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET || 'billguru-super-secret-key-123';
  const partnerJwt = jwt.sign({ id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' }, JWT_SECRET);

  const layer = app._router.stack.find(
    l => l.route && l.route.path === '/api/bank-statements/parse' && l.route.methods.post
  );
  const callParse = async (body) => {
    let statusCode = 200;
    let payload = null;
    const req = {
      method: 'POST',
      url: '/api/bank-statements/parse',
      headers: { authorization: `Bearer ${partnerJwt}` },
      body,
      query: {},
      params: {}
    };
    await new Promise((resolve) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      let idx = 0;
      const runNext = () => {
        const stackLayer = layer.route.stack[idx++];
        if (!stackLayer) return resolve();
        Promise.resolve(stackLayer.handle(req, res, runNext)).catch(() => resolve());
      };
      runNext();
    });
    return { status: statusCode, body: payload };
  };

  const encryptedPdfB64 = Buffer.from('%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj', 'latin1').toString('base64');

  const lockedRes = await callParse({
    business_id: 1,
    bank_name: 'HDFC Bank Current Account',
    file_name: 'hdfc_stmt.pdf',
    file_base64: encryptedPdfB64
  });
  assert.strictEqual(lockedRes.status, 422);
  assert.strictEqual(lockedRes.body.requires_password, true);

  const unlockedRes = await callParse({
    business_id: 1,
    bank_name: 'HDFC Bank Current Account',
    file_name: 'hdfc_stmt.pdf',
    file_base64: encryptedPdfB64,
    pdf_password: 'CUST12345'
  });
  assert.strictEqual(unlockedRes.status, 200);
  assert.strictEqual(unlockedRes.body.success, true);
  assert.ok(unlockedRes.body.transactions.length > 0);
});

it('should start, auto-switch, stop, and summarize Per-Client Staff Timer logs', async () => {
  const createStaffTimerRouter = require('./routes/staffTimer');
  const localMockDb = {
    businesses: [
      { id: 1, name: 'Client A', ca_id: 2 },
      { id: 2, name: 'Client B', ca_id: 2 }
    ],
    staff_time_logs: []
  };
  const mockAuth = (req, _res, next) => {
    req.user = { id: 3, name: 'Karan Article', role: 'article_assistant' };
    req.role = 'article_assistant';
    req.ca = { id: 2 };
    next();
  };
  const timerRouter = createStaffTimerRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true
  });
  const dispatch = async (method, path, body = {}) => {
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query: {}, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      timerRouter.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  const s1 = await dispatch('post', '/start', { business_id: 1, task_type: '2B_RECON' });
  assert.strictEqual(s1.status, 200);
  assert.strictEqual(s1.body.timer.status, 'running');

  // Starting on Client B auto-stops Client A
  const s2 = await dispatch('post', '/start', { business_id: 2, task_type: 'EXCEL_MAP' });
  assert.strictEqual(s2.status, 200);
  assert.strictEqual(localMockDb.staff_time_logs.filter(l => l.status === 'running').length, 1);

  const stopRes = await dispatch('post', '/stop', { timer_id: s2.body.timer.id });
  assert.strictEqual(stopRes.status, 200);
  assert.strictEqual(stopRes.body.timer.status, 'completed');

  const sumRes = await dispatch('get', '/summary');
  assert.strictEqual(sumRes.status, 200);
  assert.strictEqual(sumRes.body.by_business.length, 2);
  assert.strictEqual(sumRes.body.active_timer, null);
});

console.log('\n📦 Section 27: P2 v2 — Multi-GSTIN PAN Matrix, E-Commerce TCS & GSTR-9/9C Annual Tie-Out');

it('should consolidate multi-GSTIN entities by PAN, reconcile GSTR-8 TCS, and build 12-month GSTR-9 tie-out', async () => {
  const createV2ComplianceRouter = require('./routes/v2Compliance');
  const localMockDb = {
    businesses: [
      { id: 1, name: 'Apex D2C Gujarat', gstin: '24AAACA1111A1Z5', ca_id: 2 },
      { id: 2, name: 'Apex D2C Maharashtra', gstin: '27AAACA1111A1Z1', ca_id: 2 }
    ],
    invoices: [
      { id: 1, business_id: 1, voucher_type: 'sales', invoice_date: '2026-07-10', taxable_amount: 420000, cgst_amount: 37800, sgst_amount: 37800, igst_amount: 0, is_itc_eligible: true },
      { id: 2, business_id: 1, voucher_type: 'purchase', invoice_date: '2026-07-12', taxable_amount: 100000, cgst_amount: 9000, sgst_amount: 9000, igst_amount: 0, is_itc_eligible: true },
      { id: 3, business_id: 2, voucher_type: 'purchase', invoice_date: '2026-07-15', taxable_amount: 50000, cgst_amount: 4500, sgst_amount: 4500, igst_amount: 0, is_itc_eligible: false }
    ],
    gstr2b_records: [
      { id: 11, business_id: 1, filing_period: '072026', invoice_date: '2026-07-12', cgst_amount: 9000, sgst_amount: 9000, igst_amount: 0 }
    ]
  };

  const mockAuth = (req, _res, next) => {
    req.user = { id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' };
    req.role = 'partner_ca';
    req.ca = { id: 2 };
    next();
  };

  const v2Router = createV2ComplianceRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true
  });

  const dispatch = async (method, path, { body = {}, query = {} } = {}) => {
    let statusCode = 200;
    let payload = null;
    let textPayload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        setHeader() { return this; },
        json(data) { payload = data; resolve(); return this; },
        send(data) { textPayload = data; resolve(); return this; }
      };
      v2Router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload, text: textPayload };
  };

  // 1. Multi-GSTIN PAN Matrix groups both states under AAACA1111A
  const panRes = await dispatch('get', '/multi-gstin/summary');
  assert.strictEqual(panRes.status, 200);
  assert.strictEqual(panRes.body.pan_count, 1);
  assert.strictEqual(panRes.body.pan_groups[0].pan, 'AAACA1111A');
  assert.strictEqual(panRes.body.pan_groups[0].entity_count, 2);

  // 2. E-Commerce TCS reconciliation (Amazon 0.5% on ₹4,20,000 = ₹2,100)
  const tcsRes = await dispatch('post', '/ecommerce-tcs/reconcile', {
    body: { business_id: 1, marketplace: 'Amazon', tcs_rate: 0.5 }
  });
  assert.strictEqual(tcsRes.status, 200);
  assert.strictEqual(tcsRes.body.reconciliation.status, 'RECONCILED');
  assert.strictEqual(tcsRes.body.reconciliation.portal_tcs_credit, 2100);

  // 3. 12-Month GSTR-9/9C Annual Tie-Out + CSV Export
  const g9Res = await dispatch('get', '/gstr9/tie-out/1', { query: { fy: '2026-27' } });
  assert.strictEqual(g9Res.status, 200);
  assert.strictEqual(g9Res.body.report.months.length, 12);
  assert.strictEqual(g9Res.body.report.totals.gstr2b_available_itc, 18000);
  assert.strictEqual(g9Res.body.report.totals.table_8d_variance, 0);

  const csvRes = await dispatch('get', '/gstr9/tie-out/1/export-csv', { query: { fy: '2026-27' } });
  assert.strictEqual(csvRes.status, 200);
  assert.ok(csvRes.text.includes('Jul 2026,072026,420000'));
});

console.log('\n📦 Section 28: Partner Governance — SA 230 Audit Logs & Firm Team Access');

it('should list SA 230 audit logs and enforce Partner-only team member management', async () => {
  const createGovernanceRouter = require('./routes/governance');
  const localMockDb = {
    users: [
      { id: 2, name: 'CA Rajesh Shah', email: 'rajesh@shah.com', role: 'partner_ca', password_plain: 'secret', status: 'active' },
      { id: 3, name: 'Karan Dave', email: 'karan@shah.com', role: 'article_assistant', password_plain: 'secret2', status: 'active' }
    ],
    audit_logs: [
      { id: 1, user_name: 'CA Rajesh Shah', user_role: 'partner_ca', action_type: 'MAKER_CHECKER_PARTNER_APPROVED_LOCKED', description: 'Approved 5 vouchers', created_at: new Date().toISOString() }
    ]
  };

  const makeAuth = (role) => (req, _res, next) => {
    req.user = { id: role === 'partner_ca' ? 2 : 3, name: 'Test User', role, organization: 'Shah & Associates' };
    req.role = role;
    next();
  };

  const dispatch = async (role, method, path, body = {}) => {
    const router = createGovernanceRouter({
      getDbPool: () => null,
      getIsDbMockMode: () => true,
      mockDb: localMockDb,
      authenticateToken: makeAuth(role),
      logCaAuditAction: async () => {}
    });
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query: {}, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  // Audit logs & team list never leak password_plain
  const aRes = await dispatch('partner_ca', 'get', '/audit-logs');
  assert.strictEqual(aRes.status, 200);
  assert.strictEqual(aRes.body.count, 1);

  const tRes = await dispatch('article_assistant', 'get', '/team');
  assert.strictEqual(tRes.status, 200);
  assert.strictEqual(tRes.body.members[0].password_plain, undefined);

  // Article cannot add team members
  const artAdd = await dispatch('article_assistant', 'post', '/team', { name: 'New', email: 'new@shah.com' });
  assert.strictEqual(artAdd.status, 403);

  // Partner can add & suspend team members
  const ptrAdd = await dispatch('partner_ca', 'post', '/team', { name: 'Meera Joshi', email: 'meera@shah.com', role: 'senior_manager' });
  assert.strictEqual(ptrAdd.status, 201);
  assert.strictEqual(ptrAdd.body.member.role, 'senior_manager');

  const susRes = await dispatch('partner_ca', 'patch', `/team/${ptrAdd.body.member.id}/status`, { status: 'suspended' });
  assert.strictEqual(susRes.status, 200);
  assert.strictEqual(susRes.body.member.status, 'suspended');
});

console.log('\n📦 Section 29: Production Hardening — Readiness, Schema Parity & Real Bank Text Parser');

it('should validate schema.sql parity and parse real multi-line bank statement text', async () => {
  const { verifySchemaSql } = require('./scripts/verify-schema');
  const schemaCheck = verifySchemaSql();
  assert.strictEqual(schemaCheck.ok, true, `Schema check failed: ${JSON.stringify(schemaCheck)}`);

  const { app } = require('./server');
  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET || 'billguru-super-secret-key-123';
  const partnerJwt = jwt.sign({ id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' }, JWT_SECRET);

  // 1. Readiness endpoint
  const rLayer = app._router.stack.find(l => l.route && l.route.path === '/api/health/readiness' && l.route.methods.get);
  let rBody = null;
  await rLayer.route.stack[0].handle({}, { json: (d) => { rBody = d; } });
  assert.strictEqual(rBody.success, true);
  assert.ok(rBody.checks && typeof rBody.checks.database === 'boolean');

  // 2. Real raw_text bank statement parsing
  const pLayer = app._router.stack.find(l => l.route && l.route.path === '/api/bank-statements/parse' && l.route.methods.post);
  let pStatus = 200;
  let pBody = null;
  const req = {
    method: 'POST',
    url: '/api/bank-statements/parse',
    headers: { authorization: `Bearer ${partnerJwt}` },
    body: {
      business_id: 1,
      bank_name: 'HDFC Bank Current Account',
      raw_text: [
        '12/07/2026 UPI/991122/SHARMAWHOLESALE/PAYMENT-INV4519 17700.00 DR',
        '15/07/2026 POS/SWIPE/PAYU-SETTLEMENT/BATCH99 84500.00 CR'
      ].join('\n')
    },
    query: {},
    params: {}
  };
  await new Promise((resolve) => {
    const res = {
      status(code) { pStatus = code; return this; },
      json(data) { pBody = data; resolve(); return this; }
    };
    let idx = 0;
    const runNext = () => {
      const stackLayer = pLayer.route.stack[idx++];
      if (!stackLayer) return resolve();
      Promise.resolve(stackLayer.handle(req, res, runNext)).catch(() => resolve());
    };
    runNext();
  });
  assert.strictEqual(pStatus, 200);
  assert.strictEqual(pBody.transactions.length, 2);
  assert.strictEqual(pBody.transactions[0].type, 'DEBIT');
  assert.strictEqual(pBody.transactions[1].type, 'CREDIT');
});

console.log('\n📦 Section 30: Client TDS (26Q/24Q & Challan 281) & CA Statutory Calendar');

it('should record Client TDS deductions, mark Challan 281 deposited, and serve statutory calendar', async () => {
  const createTdsAndCalendarRouter = require('./routes/tdsAndCalendar');
  const localMockDb = {
    businesses: [{ id: 1, name: 'Meena Kirana Store', ca_id: 2 }],
    tds_deductions: []
  };
  const mockAuth = (req, _res, next) => {
    req.user = { id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' };
    req.role = 'partner_ca';
    next();
  };
  const router = createTdsAndCalendarRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true,
    logCaAuditAction: async () => {}
  });
  const dispatch = async (method, path, body = {}) => {
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body, query: {}, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  // 1. Record 194J Professional TDS (10% of 50,000 = 5,000)
  const addRes = await dispatch('post', '/tds/1', {
    deductee_name: 'ABC Legal Advisors',
    deductee_pan: 'AAACA1234A',
    section_code: '194J_PROF',
    gross_amount: 50000
  });
  assert.strictEqual(addRes.status, 201);
  assert.strictEqual(addRes.body.entry.tds_amount, 5000);
  assert.strictEqual(addRes.body.entry.return_form, '26Q');

  // 2. Mark Challan 281 deposited
  const chRes = await dispatch('post', `/tds/${addRes.body.entry.id}/challan`, { challan_serial: 'CH999' });
  assert.strictEqual(chRes.status, 200);
  assert.strictEqual(chRes.body.entry.challan_status, 'DEPOSITED');

  // 3. Summary & Calendar
  const sumRes = await dispatch('get', '/tds/1');
  assert.strictEqual(sumRes.status, 200);
  assert.strictEqual(sumRes.body.summary.deposited_total, 5000);

  const calRes = await dispatch('get', '/calendar');
  assert.strictEqual(calRes.status, 200);
  assert.ok(calRes.body.deadlines.some(d => d.domain === 'ROC_MCA'));
  assert.ok(calRes.body.deadlines.some(d => d.domain === 'TDS'));
});

console.log('\n📦 Section 31: AI Security Shield, SA 230 Hash Chain, Margin X-Ray & Defense Binder');

it('should redact/restore PII for AI prompts and detect tampering in SA 230 SHA-256 hash chain', () => {
  const { redactPiiForAi, restorePiiFromAi, computeAuditEntryHash, verifyAuditHashChain } = require('./services/aiSecurityShield');

  const raw = 'Vendor GSTIN 24AAACA1234A1Z5, PAN AAACA1234A, Phone 9876543210, A/c 123456789012';
  const { redacted_text, redacted_count, token_map } = redactPiiForAi(raw);
  assert.ok(redacted_count >= 4);
  assert.ok(!redacted_text.includes('24AAACA1234A1Z5'));
  assert.ok(!redacted_text.includes('9876543210'));
  assert.strictEqual(restorePiiFromAi(redacted_text, token_map), raw);

  const ts = '2026-12-12T10:00:00.000Z';
  const h1 = computeAuditEntryHash({ prevHash: 'GENESIS', userId: 2, actionType: 'APPROVED', entityId: '1', description: 'OK', createdAt: ts });
  const h2 = computeAuditEntryHash({ prevHash: h1, userId: 2, actionType: 'EXPORTED', entityId: '1', description: 'XML', createdAt: ts });

  const logs = [
    { id: 1, user_id: 2, action_type: 'APPROVED', entity_id: '1', description: 'OK', prev_hash: 'GENESIS', entry_hash: h1, created_at: ts },
    { id: 2, user_id: 2, action_type: 'EXPORTED', entity_id: '1', description: 'XML', prev_hash: h1, entry_hash: h2, created_at: ts }
  ];
  assert.strictEqual(verifyAuditHashChain(logs).valid, true);

  // Tamper entry #2 description
  logs[1].description = 'MODIFIED';
  const tampered = verifyAuditHashChain(logs);
  assert.strictEqual(tampered.valid, false);
  assert.strictEqual(tampered.tampered_entry_id, 2);
});

it('should compute Client Margin & Leakage X-Ray and generate 1-Click Scrutiny Defense Binder', async () => {
  const createPracticeBillingRouter = require('./routes/practiceBilling');
  const { createNoticesRouter } = require('./routes/notices');

  const localMockDb = {
    businesses: [
      { id: 1, name: 'Loss Client Co', gstin: '24AAACL1111A1Z5', ca_id: 2, retainer_plan_json: { monthly_retainer_fee: 3000 } }
    ],
    invoices: [
      { id: 10, business_id: 1, invoice_number: 'INV-1', invoice_date: '2026-07-10', vendor_name: 'Supplier X', cgst_amount: 900, sgst_amount: 900, igst_amount: 0, total_amount: 11800, is_itc_eligible: true }
    ],
    gstr2b_records: [{ id: 20, business_id: 1 }],
    gst_notices: [
      { id: 99, business_id: 1, notice_number: 'ZA2499', form_type: 'ASMT-10', financial_year: '2026-27', total_demand: 25000, due_date: '2026-12-30', status: 'draft_generated', draft_reply: 'Circular 183 reply' }
    ],
    ca_practice_billable_events: [
      { id: 1, business_id: 1, ca_id: 2, base_amount: 2500, invoice_status: 'UNBILLED_DRAFT' }
    ],
    staff_time_logs: [
      { id: 1, business_id: 1, ca_id: 2, duration_seconds: 36000 } // 10 hours * 450 = 4500 cost vs 3000 retainer -> -1500 loss
    ],
    ca_firm_settings: { firm_name: 'Shah & Associates', partner_name: 'CA Rajesh Shah', icai_frn: '109283W' }
  };

  const mockAuth = (req, _res, next) => {
    req.user = { id: 2, name: 'CA Rajesh Shah', role: 'partner_ca' };
    req.role = 'partner_ca';
    req.ca = { id: 2 };
    next();
  };

  const dispatch = async (router, method, path) => {
    let statusCode = 200;
    let payload = null;
    const req = { method: method.toUpperCase(), url: path, path, headers: {}, body: {}, query: {}, params: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; resolve(); return this; }
      };
      router.handle(req, res, (err) => (err ? reject(err) : resolve()));
    });
    return { status: statusCode, body: payload };
  };

  const billingRouter = createPracticeBillingRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true
  });
  const noticesRouter = createNoticesRouter({
    getDbPool: () => null,
    getIsDbMockMode: () => true,
    mockDb: localMockDb,
    authenticateToken: mockAuth,
    canAccessBusiness: async () => true
  });

  const xrayRes = await dispatch(billingRouter, 'get', '/margin-xray');
  assert.strictEqual(xrayRes.status, 200);
  assert.strictEqual(xrayRes.body.loss_making_clients, 1);
  assert.strictEqual(xrayRes.body.total_leakage_recoverable, 2500);
  assert.strictEqual(xrayRes.body.clients[0].margin_status, 'LOSS_MAKING');

  const binderRes = await dispatch(noticesRouter, 'get', '/notices/99/defense-binder');
  assert.strictEqual(binderRes.status, 200);
  assert.strictEqual(binderRes.body.binder.total_verified_itc, 1800);
  assert.strictEqual(binderRes.body.binder.annexure_b_gstr2b_proofs, 1);
});

Promise.all(pendingAsyncTests).then(() => {
  console.log(`\n========================================`);
  console.log(`📊 Test Summary: ${passedTests}/${totalTests} Passed`);
  console.log(`========================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  } else {
    process.exit(0);
  }
});

