const express = require('express');
const {
  CANONICAL_FIELDS,
  parseTabularInput,
  detectHeaderRowIndex,
  detectColumnMapping,
  normalizeMappedRows
} = require('../services/excelAutoMapper');
const { evaluateSection175Eligibility, validateTaxRateAndPos } = require('../services/itcEligibilityEngine');
const {
  evaluateRetainerOverage,
  calculatePracticeBillAmounts,
  buildUpiPaymentLink
} = require('../services/practiceBillingEngine');

function evaluateRowCompliance(row, recipientGstin) {
  const sec175 = evaluateSection175Eligibility({
    hsnSacCode: row.hsn_sac_code || '',
    vendorName: row.vendor_name || ''
  });
  const taxSum = Number(row.cgst_amount || 0) + Number(row.sgst_amount || 0) + Number(row.igst_amount || 0);
  const expectedTotal = Number(row.taxable_amount || 0) + taxSum;
  const mathDiff = Math.abs(expectedTotal - Number(row.total_amount || 0));
  const posCheck = validateTaxRateAndPos({
    taxableAmount: row.taxable_amount,
    cgstAmount: row.cgst_amount,
    sgstAmount: row.sgst_amount,
    igstAmount: row.igst_amount,
    vendorGstin: row.vendor_gstin,
    recipientGstin
  });
  const mathValid = mathDiff <= 2 && (posCheck?.isValid !== false);
  return {
    is_itc_eligible: !sec175.isBlocked,
    ineligibility_reason: sec175.isBlocked ? sec175.reason : null,
    itc_badge: sec175.isBlocked ? 'BLOCKED_SEC_17_5' : 'ITC_SAFE',
    math_valid: mathValid
  };
}

/**
 * Messy Excel (.xlsx / .csv) Auto-Mapper Router.
 * Parses arbitrary client registers, detects headers, saves per-client column mappings,
 * runs ITC compliance checks, and commits normalized rows as ARTICLE_DRAFT.
 */
function createExcelMapperRouter({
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
    if (isMock) {
      return (mockDb.businesses || []).find(b => Number(b.id) === id) || null;
    }
    const [rows] = await dbPool.query('SELECT * FROM businesses WHERE id = ?', [id]);
    return rows[0] || null;
  }

  function parseJsonSafe(val) {
    if (!val) return null;
    if (typeof val === 'object') return val;
    try { return JSON.parse(val); } catch { return null; }
  }

  // 1. GET saved per-client Excel column mapping
  router.get('/mapping/:businessId', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      const biz = await loadBusiness(req.params.businessId, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }
      const saved = parseJsonSafe(biz.excel_column_mapping) || {};
      res.json({ success: true, business_id: biz.id, mapping: saved, canonical_fields: CANONICAL_FIELDS });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. POST preview & auto-detect messy Excel/CSV columns
  router.post('/preview', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { business_id, file_name = 'register.csv', file_base64, csv_text, direction = 'purchase' } = req.body || {};

    if (!business_id) {
      return res.status(400).json({ success: false, error: 'business_id is required' });
    }

    try {
      const biz = await loadBusiness(business_id, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      let buffer = null;
      if (file_base64) {
        const cleaned = String(file_base64).includes(',') ? String(file_base64).split(',')[1] : String(file_base64);
        buffer = Buffer.from(cleaned, 'base64');
      }

      const grid = parseTabularInput({ buffer, csvText: csv_text, fileName: file_name });
      if (!grid || grid.length < 2) {
        return res.status(400).json({ success: false, error: 'Spreadsheet has fewer than 2 non-empty rows' });
      }

      const headerRowIndex = detectHeaderRowIndex(grid);
      const rawHeaders = grid[headerRowIndex] || [];
      const headers = rawHeaders.map((h, i) => (String(h || '').trim() || `Column_${i + 1}`));
      const dataRows = grid.slice(headerRowIndex + 1);

      const savedMapping = parseJsonSafe(biz.excel_column_mapping);
      const { mapping, confidence_by_field } = detectColumnMapping(headers, dataRows, savedMapping);

      const normalized = normalizeMappedRows(headers, dataRows, mapping, direction);
      const previewNormalized = normalized.slice(0, 50).map(row => {
        const compliance = evaluateRowCompliance(row, biz.gstin);
        return {
          ...row,
          is_itc_eligible: compliance.is_itc_eligible,
          ineligibility_reason: compliance.ineligibility_reason,
          itc_badge: compliance.itc_badge,
          math_valid: compliance.math_valid
        };
      });

      res.json({
        success: true,
        business_id: biz.id,
        business_name: biz.name,
        file_name,
        header_row_index: headerRowIndex,
        headers,
        total_rows: normalized.length,
        mapping,
        confidence_by_field,
        used_saved_mapping: Boolean(savedMapping && Object.keys(savedMapping).length > 0),
        canonical_fields: CANONICAL_FIELDS,
        raw_sample_rows: dataRows.slice(0, 5),
        preview_rows: previewNormalized
      });
    } catch (err) {
      res.status(400).json({ success: false, error: `Failed to parse spreadsheet: ${err.message}` });
    }
  });

  // 3. POST commit normalized rows into invoices as ARTICLE_DRAFT + optionally save client mapping
  router.post('/commit', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const {
      business_id,
      file_name = 'excel_import.csv',
      file_base64,
      csv_text,
      mapping,
      save_mapping = true,
      direction = 'purchase',
      rows: preNormalizedRows
    } = req.body || {};

    if (!business_id) {
      return res.status(400).json({ success: false, error: 'business_id is required' });
    }

    try {
      const biz = await loadBusiness(business_id, isMock, dbPool);
      if (!biz) return res.status(404).json({ success: false, error: 'Client business not found' });
      if (!(await canAccessBusiness(req, biz))) {
        return res.status(403).json({ success: false, error: 'Access denied: Business belongs to another tenant' });
      }

      // Save per-client column mapping if provided
      if (save_mapping && mapping && typeof mapping === 'object') {
        if (isMock) {
          biz.excel_column_mapping = mapping;
        } else {
          await dbPool.query(
            'UPDATE businesses SET excel_column_mapping = ? WHERE id = ?',
            [JSON.stringify(mapping), biz.id]
          );
        }
      }

      let rowsToInsert = Array.isArray(preNormalizedRows) ? preNormalizedRows : null;
      if (!rowsToInsert) {
        let buffer = null;
        if (file_base64) {
          const cleaned = String(file_base64).includes(',') ? String(file_base64).split(',')[1] : String(file_base64);
          buffer = Buffer.from(cleaned, 'base64');
        }
        const grid = parseTabularInput({ buffer, csvText: csv_text, fileName: file_name });
        const headerRowIndex = detectHeaderRowIndex(grid);
        const headers = (grid[headerRowIndex] || []).map((h, i) => (String(h || '').trim() || `Column_${i + 1}`));
        const dataRows = grid.slice(headerRowIndex + 1);
        rowsToInsert = normalizeMappedRows(headers, dataRows, mapping || {}, direction);
      }

      if (!rowsToInsert || rowsToInsert.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid invoice rows found to import' });
      }

      const insertedInvoices = [];
      let blockedCount = 0;

      for (const row of rowsToInsert) {
        const compliance = evaluateRowCompliance(row, biz.gstin);
        if (!compliance.is_itc_eligible) blockedCount++;

        const status = compliance.math_valid ? 'extracted' : 'needs_review';
        const invPayload = {
          business_id: biz.id,
          source_type: 'web_upload',
          file_url: `excel://${file_name}`,
          vendor_name: row.vendor_name || 'Unknown Party',
          vendor_gstin: row.vendor_gstin || null,
          recipient_gstin: biz.gstin || null,
          invoice_number: row.invoice_number || null,
          invoice_date: row.invoice_date || new Date().toISOString().slice(0, 10),
          taxable_amount: Number(row.taxable_amount || 0),
          cgst_rate: 0,
          cgst_amount: Number(row.cgst_amount || 0),
          sgst_rate: 0,
          sgst_amount: Number(row.sgst_amount || 0),
          igst_rate: 0,
          igst_amount: Number(row.igst_amount || 0),
          total_amount: Number(row.total_amount || 0),
          hsn_sac_code: row.hsn_sac_code || null,
          voucher_type: row.voucher_type || direction,
          extraction_confidence: 0.95,
          extraction_status: status,
          maker_checker_status: 'ARTICLE_DRAFT',
          is_itc_eligible: compliance.is_itc_eligible,
          ineligibility_reason: compliance.ineligibility_reason,
          tally_synced: false
        };

        if (isMock) {
          const nextId = (mockDb.invoices || []).reduce((m, i) => Math.max(m, Number(i.id || 0)), 0) + 1;
          const created = { id: nextId, ...invPayload, created_at: new Date().toISOString() };
          mockDb.invoices.push(created);
          insertedInvoices.push(created);
        } else {
          const [result] = await dbPool.query(
            `INSERT INTO invoices (
              business_id, source_type, file_url, vendor_name, vendor_gstin, recipient_gstin,
              invoice_number, invoice_date, taxable_amount, cgst_rate, cgst_amount,
              sgst_rate, sgst_amount, igst_rate, igst_amount, total_amount, hsn_sac_code,
              extraction_confidence, extraction_status, maker_checker_status,
              is_itc_eligible, ineligibility_reason
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              invPayload.business_id, invPayload.source_type, invPayload.file_url, invPayload.vendor_name,
              invPayload.vendor_gstin, invPayload.recipient_gstin, invPayload.invoice_number, invPayload.invoice_date,
              invPayload.taxable_amount, invPayload.cgst_rate, invPayload.cgst_amount,
              invPayload.sgst_rate, invPayload.sgst_amount, invPayload.igst_rate, invPayload.igst_amount,
              invPayload.total_amount, invPayload.hsn_sac_code, invPayload.extraction_confidence,
              invPayload.extraction_status, invPayload.maker_checker_status,
              invPayload.is_itc_eligible ? 1 : 0, invPayload.ineligibility_reason
            ]
          );
          insertedInvoices.push({ id: result.insertId, ...invPayload });
        }
      }

      if (typeof logCaAuditAction === 'function') {
        await logCaAuditAction(
          req.user?.id || 1,
          req.user?.name || 'CA Staff',
          req.role || 'article_assistant',
          'EXCEL_BATCH_IMPORTED',
          'business',
          String(biz.id),
          `Imported ${insertedInvoices.length} rows from "${file_name}" as ARTICLE_DRAFT (${blockedCount} Sec 17(5)/ineligible flagged).`
        );
      }

      // Phase 4: Update monthly_invoices_count & auto-create UNBILLED_DRAFT on retainer overage
      let overageBillCreated = null;
      const newMonthlyCount = Number(biz.monthly_invoices_count || 0) + insertedInvoices.length;
      if (isMock) {
        biz.monthly_invoices_count = newMonthlyCount;
      } else {
        await dbPool.query('UPDATE businesses SET monthly_invoices_count = ? WHERE id = ?', [newMonthlyCount, biz.id]);
        biz.monthly_invoices_count = newMonthlyCount;
      }

      const overageEval = evaluateRetainerOverage(biz);
      if (overageEval.is_over_limit && overageEval.overage_amount > 0) {
        const calc = calculatePracticeBillAmounts({
          baseAmount: overageEval.overage_amount,
          feeType: 'PROFESSIONAL_FEE_TAXABLE',
          gstRate: 18,
          tdsDeductible: true,
          tdsRate: 10
        });
        const desc = `Retainer Overage: ${overageEval.overage_units} extra vouchers @ ₹${overageEval.overage_rate}/voucher (Limit: ${overageEval.included_voucher_limit})`;
        const upiLink = buildUpiPaymentLink({
          payeeName: req.user?.firm_name || 'CA Practice Desk',
          amount: calc.net_payable_amount,
          note: `${biz.name} Retainer Overage`
        });
        const caId = biz.ca_id || req.ca?.id || req.user?.id || 1;
        if (isMock) {
          if (!mockDb.ca_practice_billable_events) mockDb.ca_practice_billable_events = [];
          overageBillCreated = {
            id: mockDb.ca_practice_billable_events.length + 1,
            ca_id: caId,
            business_id: biz.id,
            business_name: biz.name,
            trigger_type: 'OVERAGE_AUTO',
            ...calc,
            description: desc,
            paid_amount: 0,
            upi_payment_link: upiLink,
            utr_number: null,
            tds_26as_verified: false,
            invoice_status: 'UNBILLED_DRAFT',
            created_at: new Date().toISOString()
          };
          mockDb.ca_practice_billable_events.unshift(overageBillCreated);
        } else {
          const [ins] = await dbPool.query(
            `INSERT INTO ca_practice_billable_events
             (ca_id, business_id, trigger_type, fee_type, description, sac_code, base_amount, gst_rate, gst_amount, gross_amount, tds_deductible, tds_rate, tds_receivable_amount, net_payable_amount, upi_payment_link, invoice_status)
             VALUES (?, ?, 'OVERAGE_AUTO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNBILLED_DRAFT')`,
            [
              caId, biz.id, calc.fee_type, desc, calc.sac_code,
              calc.base_amount, calc.gst_rate, calc.gst_amount, calc.gross_amount,
              calc.tds_deductible ? 1 : 0, calc.tds_rate, calc.tds_receivable_amount,
              calc.net_payable_amount, upiLink
            ]
          );
          overageBillCreated = { id: ins.insertId, business_id: biz.id, trigger_type: 'OVERAGE_AUTO', ...calc, description: desc, invoice_status: 'UNBILLED_DRAFT' };
        }
      }

      res.json({
        success: true,
        business_id: biz.id,
        imported_count: insertedInvoices.length,
        blocked_itc_count: blockedCount,
        maker_checker_status: 'ARTICLE_DRAFT',
        saved_mapping: Boolean(save_mapping && mapping),
        monthly_invoices_count: newMonthlyCount,
        overage_bill_created: overageBillCreated,
        invoices: insertedInvoices
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}

module.exports = createExcelMapperRouter;
