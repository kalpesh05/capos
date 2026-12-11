const express = require('express');
const {
  ensureMockPortalStores,
  parseDataUrlOrBase64,
  saveUploadedFileLocally,
  matchDocumentToClient,
  detectDuplicateInvoice,
  extractRegisterPageWithGemini,
  extractTrialBalanceWithGemini
} = require('../services/portalTriageService');

/**
 * Portal Upload, AI Client Auto-Sorter & Legacy/Handwritten Intake Router.
 * Supports both MySQL and in-memory Mock DB modes.
 */
function createPortalUploadRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  extractInvoiceFromBuffer
}) {
  const router = express.Router();

  function resolveCaId(req) {
    return Number(req.query.caId || req.body?.caId || req.user?.ca_id || req.user?.id || 1);
  }

  async function getCaBusinesses(caId, isMock, dbPool) {
    if (isMock) {
      return (mockDb.businesses || []).filter(b => {
        if (caId === 999) return true;
        if (!caId) return false;
        const linked = (mockDb.business_links || []).some(
          l => Number(l.business_id) === Number(b.id) && Number(l.user_id) === caId && (!l.status || l.status === 'active')
        );
        return Number(b.ca_id) === caId || linked;
      });
    }
    const [rows] = await dbPool.query(
      caId === 999
        ? 'SELECT id, name, gstin, whatsapp_number, ca_id, onboarding_status FROM businesses ORDER BY name ASC'
        : "SELECT id, name, gstin, whatsapp_number, ca_id, onboarding_status FROM businesses WHERE ca_id = ? OR id IN (SELECT business_id FROM business_links WHERE user_id = ? AND status = 'active') ORDER BY name ASC",
      caId === 999 ? [] : [caId, caId]
    );
    return rows;
  }

  async function insertInvoiceFromExtracted({ businessId, fileUrl, extracted, isMock, dbPool }) {
    const confidence = Number(extracted?.extraction_confidence ?? 0.85);
    const isHandwritten = Boolean(extracted?.is_handwritten || extracted?.is_kacha_bill);
    const status = (isHandwritten || confidence < 0.85) ? 'needs_review' : 'extracted';

    const payload = {
      business_id: Number(businessId),
      source_type: 'web_upload',
      file_url: fileUrl,
      vendor_name: extracted?.vendor_name || 'Unknown Vendor',
      vendor_gstin: extracted?.vendor_gstin || null,
      recipient_gstin: extracted?.recipient_gstin || null,
      invoice_number: extracted?.invoice_number || null,
      invoice_date: extracted?.invoice_date || new Date().toISOString().slice(0, 10),
      taxable_amount: Number(extracted?.taxable_amount || 0),
      cgst_rate: Number(extracted?.cgst_rate || 0),
      cgst_amount: Number(extracted?.cgst_amount || 0),
      sgst_rate: Number(extracted?.sgst_rate || 0),
      sgst_amount: Number(extracted?.sgst_amount || 0),
      igst_rate: Number(extracted?.igst_rate || 0),
      igst_amount: Number(extracted?.igst_amount || 0),
      total_amount: Number(extracted?.total_amount || 0),
      extraction_confidence: confidence,
      extraction_status: status,
      is_itc_eligible: extracted?.is_kacha_bill ? false : true,
      ineligibility_reason: extracted?.is_kacha_bill ? 'Kachcha / Non-GST Slip' : null,
      line_items_json: extracted?.line_items || [],
      raw_llm_response: extracted || {},
      is_handwritten: isHandwritten,
      is_kacha_bill: Boolean(extracted?.is_kacha_bill)
    };

    if (isMock) {
      const nextId = (mockDb.invoices || []).reduce((m, i) => Math.max(m, Number(i.id || 0)), 0) + 1;
      const newInv = { id: nextId, ...payload, created_at: new Date().toISOString() };
      mockDb.invoices.push(newInv);
      return newInv;
    }

    const [result] = await dbPool.query(
      `INSERT INTO invoices (
        business_id, source_type, file_url, vendor_name, vendor_gstin, recipient_gstin,
        invoice_number, invoice_date, taxable_amount, cgst_rate, cgst_amount,
        sgst_rate, sgst_amount, igst_rate, igst_amount, total_amount,
        extraction_confidence, extraction_status, is_itc_eligible, ineligibility_reason,
        line_items_json, raw_llm_response
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.business_id, payload.source_type, payload.file_url, payload.vendor_name,
        payload.vendor_gstin, payload.recipient_gstin, payload.invoice_number, payload.invoice_date,
        payload.taxable_amount, payload.cgst_rate, payload.cgst_amount,
        payload.sgst_rate, payload.sgst_amount, payload.igst_rate, payload.igst_amount,
        payload.total_amount, payload.extraction_confidence, payload.extraction_status,
        payload.is_itc_eligible, payload.ineligibility_reason,
        JSON.stringify(payload.line_items_json), JSON.stringify(payload.raw_llm_response)
      ]
    );
    return { id: result.insertId, ...payload };
  }

  // 1. List clients under CA/Mehtaji
  router.get('/clients', authenticateToken, async (req, res) => {
    const caId = resolveCaId(req);
    const isMock = getIsDbMockMode();
    try {
      const clients = await getCaBusinesses(caId, isMock, getDbPool());
      res.json({ success: true, clients });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. Quick-create a client (supports non-WhatsApp & non-GST legacy clients)
  router.post('/clients', authenticateToken, async (req, res) => {
    const caId = resolveCaId(req);
    const isMock = getIsDbMockMode();
    const { name, gstin, whatsapp_number } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Client name is required' });
    }
    const cleanName = String(name).trim();
    const cleanGstin = gstin ? String(gstin).trim().toUpperCase() : null;
    const cleanPhone = whatsapp_number ? String(whatsapp_number).replace(/\D/g, '').slice(-10) : null;

    try {
      if (isMock) {
        const nextId = (mockDb.businesses || []).reduce((m, b) => Math.max(m, Number(b.id || 0)), 0) + 1;
        const biz = {
          id: nextId,
          name: cleanName,
          gstin: cleanGstin,
          ca_id: caId,
          whatsapp_number: cleanPhone,
          onboarding_status: cleanPhone ? 'invited' : 'active',
          created_at: new Date().toISOString()
        };
        mockDb.businesses.push(biz);
        return res.json({ success: true, client: biz });
      }

      const [result] = await getDbPool().query(
        `INSERT INTO businesses (name, gstin, ca_id, whatsapp_number, onboarding_status)
         VALUES (?, ?, ?, ?, ?)`,
        [cleanName, cleanGstin, caId, cleanPhone, cleanPhone ? 'invited' : 'active']
      );
      res.json({
        success: true,
        client: { id: result.insertId, name: cleanName, gstin: cleanGstin, ca_id: caId, whatsapp_number: cleanPhone }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Upload Batch (per_client | bulk_auto_sort | register_book)
  router.post('/batch', authenticateToken, async (req, res) => {
    const caId = resolveCaId(req);
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const {
      mode = 'bulk_auto_sort',
      businessId = null,
      files = []
    } = req.body || {};

    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ success: false, error: 'Please attach at least one file.' });
    }
    if (mode === 'per_client' && !businessId) {
      return res.status(400).json({ success: false, error: 'businessId is required for per_client upload mode.' });
    }

    try {
      if (isMock) ensureMockPortalStores(mockDb);
      const caBusinesses = await getCaBusinesses(caId, isMock, dbPool);

      let batchId;
      if (isMock) {
        batchId = mockDb.portal_upload_batches.reduce((m, b) => Math.max(m, Number(b.id || 0)), 0) + 1;
        mockDb.portal_upload_batches.push({
          id: batchId,
          ca_id: caId,
          uploaded_by_user_id: req.user?.id || null,
          uploaded_by_role: req.user?.role || 'ca',
          target_business_id: businessId ? Number(businessId) : null,
          upload_mode: mode,
          total_files: files.length,
          matched_count: 0,
          ambiguous_count: 0,
          unmatched_count: 0,
          duplicate_count: 0,
          status: mode === 'per_client' ? 'completed' : 'ready_for_review',
          created_at: new Date().toISOString()
        });
      } else {
        const [bRes] = await dbPool.query(
          `INSERT INTO portal_upload_batches
           (ca_id, uploaded_by_user_id, uploaded_by_role, target_business_id, upload_mode, total_files, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            caId,
            req.user?.id || null,
            req.user?.role || 'ca',
            businessId ? Number(businessId) : null,
            mode,
            files.length,
            mode === 'per_client' ? 'completed' : 'ready_for_review'
          ]
        );
        batchId = bRes.insertId;
      }

      const results = [];
      let matchedCount = 0;
      let ambiguousCount = 0;
      let unmatchedCount = 0;
      let duplicateCount = 0;

      for (const f of files) {
        const fileName = f.fileName || f.name || 'bill.jpg';
        const { buffer, mimeType } = parseDataUrlOrBase64(f.content || f.dataUrl || '', f.mimeType || 'image/jpeg');
        const fileUrl = f.fileUrl || (buffer ? saveUploadedFileLocally({ fileName, buffer, mimeType }) : null);

        // Mode: Register / Bahi-Khata multi-row page
        if (mode === 'register_book') {
          const regData = f.mock_extracted || (buffer ? await extractRegisterPageWithGemini(buffer, mimeType) : { rows: [] });
          const itemPayload = {
            batch_id: batchId,
            file_name: fileName,
            file_url: fileUrl,
            mime_type: mimeType,
            doc_type: 'register_page',
            is_handwritten: true,
            extracted_json: regData,
            matched_business_id: businessId ? Number(businessId) : null,
            match_confidence: businessId ? 100 : 0,
            match_reason: businessId ? 'per_client_selected' : 'register_page',
            candidate_businesses_json: [],
            is_duplicate: false,
            duplicate_invoice_id: null,
            triage_status: businessId ? 'auto_matched' : 'needs_confirmation'
          };
          const savedItem = await saveTriageItem(itemPayload, isMock, dbPool, mockDb);
          results.push(savedItem);
          continue;
        }

        // Standard / Handwritten Bill Extraction
        let extracted = f.mock_extracted || null;
        if (!extracted && buffer && typeof extractInvoiceFromBuffer === 'function') {
          extracted = await extractInvoiceFromBuffer(buffer, mimeType);
        }
        if (!extracted) {
          extracted = {
            document_type: 'tax_invoice',
            is_handwritten: false,
            extraction_confidence: 0.4,
            vendor_name: fileName.replace(/\.[^.]+$/, ''),
            total_amount: 0
          };
        }

        // Mode: Per-Client Direct Upload
        if (mode === 'per_client') {
          const dup = await detectDuplicateInvoice({
            businessId: Number(businessId),
            vendorGstin: extracted.vendor_gstin,
            invoiceNumber: extracted.invoice_number,
            totalAmount: extracted.total_amount,
            dbPool,
            isMock,
            mockDb
          });
          if (dup.isDuplicate) duplicateCount++;
          const createdInv = dup.isDuplicate
            ? null
            : await insertInvoiceFromExtracted({ businessId: Number(businessId), fileUrl, extracted, isMock, dbPool });

          const itemPayload = {
            batch_id: batchId,
            file_name: fileName,
            file_url: fileUrl,
            mime_type: mimeType,
            doc_type: extracted.is_handwritten ? 'handwritten_slip' : 'tax_invoice',
            is_handwritten: Boolean(extracted.is_handwritten || extracted.is_kacha_bill),
            extracted_json: extracted,
            matched_business_id: Number(businessId),
            match_confidence: 100,
            match_reason: 'per_client_selected',
            candidate_businesses_json: [],
            is_duplicate: dup.isDuplicate,
            duplicate_invoice_id: dup.duplicateInvoiceId,
            triage_status: dup.isDuplicate ? 'discarded' : 'approved',
            approved_invoice_id: createdInv?.id || null
          };
          const savedItem = await saveTriageItem(itemPayload, isMock, dbPool, mockDb);
          matchedCount++;
          results.push(savedItem);
          continue;
        }

        // Mode: Bulk Auto-Sort across CA's clients
        const match = matchDocumentToClient(extracted, caBusinesses);
        const dup = match.matchedBusinessId
          ? await detectDuplicateInvoice({
              businessId: match.matchedBusinessId,
              vendorGstin: extracted.vendor_gstin,
              invoiceNumber: extracted.invoice_number,
              totalAmount: extracted.total_amount,
              dbPool,
              isMock,
              mockDb
            })
          : { isDuplicate: false, duplicateInvoiceId: null };

        if (dup.isDuplicate) duplicateCount++;
        if (match.triageStatus === 'auto_matched') matchedCount++;
        else if (match.triageStatus === 'needs_confirmation') ambiguousCount++;
        else unmatchedCount++;

        const itemPayload = {
          batch_id: batchId,
          file_name: fileName,
          file_url: fileUrl,
          mime_type: mimeType,
          doc_type: extracted.is_handwritten ? 'handwritten_slip' : 'tax_invoice',
          is_handwritten: Boolean(extracted.is_handwritten || extracted.is_kacha_bill),
          extracted_json: extracted,
          matched_business_id: match.matchedBusinessId,
          match_confidence: match.matchConfidence,
          match_reason: match.matchReason,
          candidate_businesses_json: match.candidates,
          is_duplicate: dup.isDuplicate,
          duplicate_invoice_id: dup.duplicateInvoiceId,
          triage_status: match.triageStatus,
          approved_invoice_id: null
        };
        const savedItem = await saveTriageItem(itemPayload, isMock, dbPool, mockDb);
        results.push(savedItem);
      }

      // Update batch summary counts
      if (isMock) {
        const b = mockDb.portal_upload_batches.find(x => x.id === batchId);
        if (b) {
          b.matched_count = matchedCount;
          b.ambiguous_count = ambiguousCount;
          b.unmatched_count = unmatchedCount;
          b.duplicate_count = duplicateCount;
        }
      } else {
        await dbPool.query(
          `UPDATE portal_upload_batches
           SET matched_count = ?, ambiguous_count = ?, unmatched_count = ?, duplicate_count = ?
           WHERE id = ?`,
          [matchedCount, ambiguousCount, unmatchedCount, duplicateCount, batchId]
        );
      }

      res.json({
        success: true,
        batchId,
        mode,
        summary: {
          total_files: files.length,
          matched_count: matchedCount,
          ambiguous_count: ambiguousCount,
          unmatched_count: unmatchedCount,
          duplicate_count: duplicateCount
        },
        items: results
      });
    } catch (err) {
      console.error('Portal upload batch error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Get recent batches
  router.get('/batches', authenticateToken, async (req, res) => {
    const caId = resolveCaId(req);
    const isMock = getIsDbMockMode();
    try {
      if (isMock) {
        ensureMockPortalStores(mockDb);
        const batches = mockDb.portal_upload_batches
          .filter(b => Number(b.ca_id) === caId || caId === 999)
          .sort((a, b) => Number(b.id) - Number(a.id));
        return res.json({ success: true, batches });
      }
      const [rows] = await getDbPool().query(
        'SELECT * FROM portal_upload_batches WHERE ca_id = ? ORDER BY id DESC LIMIT 25',
        [caId]
      );
      res.json({ success: true, batches: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 5. Get single batch + sorted triage list
  router.get('/batches/:batchId', authenticateToken, async (req, res) => {
    const batchId = Number(req.params.batchId);
    const isMock = getIsDbMockMode();
    try {
      if (isMock) {
        ensureMockPortalStores(mockDb);
        const batch = mockDb.portal_upload_batches.find(b => Number(b.id) === batchId);
        if (!batch) return res.status(404).json({ success: false, error: 'Batch not found' });
        const items = mockDb.portal_triage_items.filter(i => Number(i.batch_id) === batchId);
        return res.json({ success: true, batch, items });
      }
      const [bRows] = await getDbPool().query('SELECT * FROM portal_upload_batches WHERE id = ?', [batchId]);
      if (bRows.length === 0) return res.status(404).json({ success: false, error: 'Batch not found' });
      const [items] = await getDbPool().query('SELECT * FROM portal_triage_items WHERE batch_id = ? ORDER BY id ASC', [batchId]);
      res.json({ success: true, batch: bRows[0], items });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6. One-click Approve All Auto-Matched (non-duplicate) items in a batch
  router.post('/batches/:batchId/approve-matched', authenticateToken, async (req, res) => {
    const batchId = Number(req.params.batchId);
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    try {
      let items;
      if (isMock) {
        ensureMockPortalStores(mockDb);
        items = mockDb.portal_triage_items.filter(
          i => Number(i.batch_id) === batchId && i.triage_status === 'auto_matched' && !i.is_duplicate && i.matched_business_id
        );
      } else {
        const [rows] = await dbPool.query(
          `SELECT * FROM portal_triage_items
           WHERE batch_id = ? AND triage_status = 'auto_matched' AND is_duplicate = FALSE AND matched_business_id IS NOT NULL`,
          [batchId]
        );
        items = rows;
      }

      let approvedCount = 0;
      for (const item of items) {
        const extracted = typeof item.extracted_json === 'string' ? JSON.parse(item.extracted_json) : item.extracted_json;
        const inv = await insertInvoiceFromExtracted({
          businessId: item.matched_business_id,
          fileUrl: item.file_url,
          extracted,
          isMock,
          dbPool
        });
        if (isMock) {
          item.triage_status = 'approved';
          item.approved_invoice_id = inv.id;
        } else {
          await dbPool.query(
            `UPDATE portal_triage_items SET triage_status = 'approved', approved_invoice_id = ? WHERE id = ?`,
            [inv.id, item.id]
          );
        }
        approvedCount++;
      }

      res.json({ success: true, approvedCount });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 7. Assign/Reassign a triage item to a client (or create new client & assign)
  router.post('/triage/:itemId/assign', authenticateToken, async (req, res) => {
    const itemId = Number(req.params.itemId);
    const caId = resolveCaId(req);
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { businessId, createAndAssign, newClientName, newClientGstin, newClientPhone, approveNow = true } = req.body || {};

    try {
      let item;
      if (isMock) {
        ensureMockPortalStores(mockDb);
        item = mockDb.portal_triage_items.find(i => Number(i.id) === itemId);
      } else {
        const [rows] = await dbPool.query('SELECT * FROM portal_triage_items WHERE id = ?', [itemId]);
        item = rows[0];
      }
      if (!item) return res.status(404).json({ success: false, error: 'Triage item not found' });

      let targetBizId = businessId ? Number(businessId) : null;
      if (createAndAssign) {
        if (!newClientName || !String(newClientName).trim()) {
          return res.status(400).json({ success: false, error: 'newClientName is required when creating a client' });
        }
        const cleanName = String(newClientName).trim();
        const cleanGstin = newClientGstin ? String(newClientGstin).trim().toUpperCase() : null;
        const cleanPhone = newClientPhone ? String(newClientPhone).replace(/\D/g, '').slice(-10) : null;
        if (isMock) {
          targetBizId = (mockDb.businesses || []).reduce((m, b) => Math.max(m, Number(b.id || 0)), 0) + 1;
          mockDb.businesses.push({
            id: targetBizId,
            name: cleanName,
            gstin: cleanGstin,
            ca_id: caId,
            whatsapp_number: cleanPhone,
            onboarding_status: 'active'
          });
        } else {
          const [bRes] = await dbPool.query(
            `INSERT INTO businesses (name, gstin, ca_id, whatsapp_number, onboarding_status) VALUES (?, ?, ?, ?, 'active')`,
            [cleanName, cleanGstin, caId, cleanPhone]
          );
          targetBizId = bRes.insertId;
        }
      }

      if (!targetBizId) {
        return res.status(400).json({ success: false, error: 'Target businessId is required' });
      }

      let approvedInvoice = null;
      if (approveNow) {
        const extracted = typeof item.extracted_json === 'string' ? JSON.parse(item.extracted_json) : item.extracted_json;
        approvedInvoice = await insertInvoiceFromExtracted({
          businessId: targetBizId,
          fileUrl: item.file_url,
          extracted,
          isMock,
          dbPool
        });
      }

      if (isMock) {
        item.matched_business_id = targetBizId;
        item.triage_status = approveNow ? 'approved' : 'auto_matched';
        item.approved_invoice_id = approvedInvoice?.id || null;
      } else {
        await dbPool.query(
          `UPDATE portal_triage_items
           SET matched_business_id = ?, triage_status = ?, approved_invoice_id = ?
           WHERE id = ?`,
          [targetBizId, approveNow ? 'approved' : 'auto_matched', approvedInvoice?.id || null, itemId]
        );
      }

      res.json({ success: true, businessId: targetBizId, invoice: approvedInvoice });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 8. Discard a triage item
  router.post('/triage/:itemId/discard', authenticateToken, async (req, res) => {
    const itemId = Number(req.params.itemId);
    const isMock = getIsDbMockMode();
    try {
      if (isMock) {
        ensureMockPortalStores(mockDb);
        const item = mockDb.portal_triage_items.find(i => Number(i.id) === itemId);
        if (!item) return res.status(404).json({ success: false, error: 'Item not found' });
        item.triage_status = 'discarded';
        return res.json({ success: true });
      }
      await getDbPool().query(`UPDATE portal_triage_items SET triage_status = 'discarded' WHERE id = ?`, [itemId]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 9. Import verified multi-row Khata / Register entries
  router.post('/register/:itemId/import-rows', authenticateToken, async (req, res) => {
    const itemId = Number(req.params.itemId);
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { businessId, rows = [] } = req.body || {};

    if (!businessId || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, error: 'businessId and non-empty rows are required' });
    }

    try {
      let item = null;
      if (itemId > 0) {
        if (isMock) {
          ensureMockPortalStores(mockDb);
          item = mockDb.portal_triage_items.find(i => Number(i.id) === itemId);
        } else {
          const [iRows] = await dbPool.query('SELECT * FROM portal_triage_items WHERE id = ?', [itemId]);
          item = iRows[0];
        }
      }

      const inserted = [];
      for (const r of rows) {
        const entry = {
          business_id: Number(businessId),
          batch_id: item?.batch_id || null,
          triage_item_id: itemId > 0 ? itemId : null,
          source_image_url: item?.file_url || null,
          entry_date: r.entry_date || null,
          party_name: String(r.party_name || 'Cash / Sundry').trim(),
          particulars: r.particulars ? String(r.particulars).trim() : null,
          voucher_type: r.voucher_type || 'journal',
          debit_amount: Number(r.debit_amount || 0),
          credit_amount: Number(r.credit_amount || 0),
          is_verified: true,
          synced_to_tally: false
        };

        if (isMock) {
          ensureMockPortalStores(mockDb);
          const nextId = mockDb.khata_register_entries.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0) + 1;
          const saved = { id: nextId, ...entry, created_at: new Date().toISOString() };
          mockDb.khata_register_entries.push(saved);
          inserted.push(saved);
        } else {
          const [resDb] = await dbPool.query(
            `INSERT INTO khata_register_entries
             (business_id, batch_id, triage_item_id, source_image_url, entry_date, party_name, particulars, voucher_type, debit_amount, credit_amount, is_verified)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
            [
              entry.business_id, entry.batch_id, entry.triage_item_id, entry.source_image_url,
              entry.entry_date, entry.party_name, entry.particulars, entry.voucher_type,
              entry.debit_amount, entry.credit_amount
            ]
          );
          inserted.push({ id: resDb.insertId, ...entry });
        }
      }

      if (item) {
        if (isMock) item.triage_status = 'approved';
        else await dbPool.query(`UPDATE portal_triage_items SET triage_status = 'approved' WHERE id = ?`, [itemId]);
      }

      res.json({ success: true, importedCount: inserted.length, entries: inserted });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 10. List Khata / Register / Opening Balance entries for a business
  router.get('/register/entries', authenticateToken, async (req, res) => {
    const businessId = Number(req.query.businessId || 0);
    const isMock = getIsDbMockMode();
    try {
      if (isMock) {
        ensureMockPortalStores(mockDb);
        const entries = mockDb.khata_register_entries
          .filter(e => !businessId || Number(e.business_id) === businessId)
          .sort((a, b) => Number(b.id) - Number(a.id));
        return res.json({ success: true, entries });
      }
      const [rows] = await getDbPool().query(
        businessId
          ? 'SELECT * FROM khata_register_entries WHERE business_id = ? ORDER BY entry_date DESC, id DESC'
          : 'SELECT * FROM khata_register_entries ORDER BY id DESC LIMIT 200',
        businessId ? [businessId] : []
      );
      res.json({ success: true, entries: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 11. Legacy Opening Balances (Manual / CSV / Trial Balance Image OCR)
  router.post('/legacy/opening-balances', authenticateToken, async (req, res) => {
    const isMock = getIsDbMockMode();
    const dbPool = getDbPool();
    const { businessId, asOfDate, balances = [], fileContent, mimeType } = req.body || {};

    if (!businessId) {
      return res.status(400).json({ success: false, error: 'businessId is required' });
    }

    try {
      let rowsToImport = Array.isArray(balances) ? balances : [];
      let parsedFromFile = null;

      if (rowsToImport.length === 0 && fileContent) {
        const { buffer, mimeType: detectedMime } = parseDataUrlOrBase64(fileContent, mimeType || 'image/jpeg');
        if (buffer) {
          parsedFromFile = await extractTrialBalanceWithGemini(buffer, detectedMime);
          rowsToImport = parsedFromFile.balances || [];
        }
      }

      if (rowsToImport.length === 0) {
        return res.json({ success: true, importedCount: 0, entries: [], parsedFromFile });
      }

      const entryDate = asOfDate || parsedFromFile?.as_of_date || new Date().toISOString().slice(0, 10);
      const inserted = [];
      for (const b of rowsToImport) {
        const entry = {
          business_id: Number(businessId),
          batch_id: null,
          triage_item_id: null,
          source_image_url: null,
          entry_date: entryDate,
          party_name: String(b.party_name || 'Opening Party').trim(),
          particulars: b.particulars || 'Opening Balance (Legacy Books)',
          voucher_type: 'opening_balance',
          debit_amount: Number(b.debit_amount || 0),
          credit_amount: Number(b.credit_amount || 0),
          is_verified: true,
          synced_to_tally: false
        };
        if (isMock) {
          ensureMockPortalStores(mockDb);
          const nextId = mockDb.khata_register_entries.reduce((m, e) => Math.max(m, Number(e.id || 0)), 0) + 1;
          const saved = { id: nextId, ...entry, created_at: new Date().toISOString() };
          mockDb.khata_register_entries.push(saved);
          inserted.push(saved);
        } else {
          const [resDb] = await dbPool.query(
            `INSERT INTO khata_register_entries
             (business_id, entry_date, party_name, particulars, voucher_type, debit_amount, credit_amount, is_verified)
             VALUES (?, ?, ?, ?, 'opening_balance', ?, ?, TRUE)`,
            [entry.business_id, entry.entry_date, entry.party_name, entry.particulars, entry.debit_amount, entry.credit_amount]
          );
          inserted.push({ id: resDb.insertId, ...entry });
        }
      }

      res.json({ success: true, importedCount: inserted.length, entries: inserted });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 12. Handwritten / Low-Confidence Review Queue
  router.get('/handwritten-queue', authenticateToken, async (req, res) => {
    const caId = resolveCaId(req);
    const businessId = req.query.businessId ? Number(req.query.businessId) : null;
    const isMock = getIsDbMockMode();
    try {
      if (isMock) {
        const caBizIds = new Set(
          (mockDb.businesses || [])
            .filter(b => {
              if (caId === 999) return true;
              if (!caId) return false;
              const linked = (mockDb.business_links || []).some(
                l => Number(l.business_id) === Number(b.id) && Number(l.user_id) === caId && (!l.status || l.status === 'active')
              );
              return Number(b.ca_id) === caId || linked;
            })
            .map(b => Number(b.id))
        );
        const queue = (mockDb.invoices || []).filter(inv => {
          if (businessId && Number(inv.business_id) !== businessId) return false;
          if (!businessId && caBizIds.size > 0 && !caBizIds.has(Number(inv.business_id))) return false;
          return inv.extraction_status === 'needs_review' || Boolean(inv.is_handwritten) || Number(inv.extraction_confidence || 1) < 0.85;
        });
        return res.json({ success: true, queue });
      }

      const [rows] = await getDbPool().query(
        businessId
          ? `SELECT i.*, b.name AS business_name FROM invoices i
             JOIN businesses b ON b.id = i.business_id
             WHERE i.business_id = ? AND (i.extraction_status = 'needs_review' OR COALESCE(i.extraction_confidence, 1) < 0.85)
             ORDER BY i.id DESC LIMIT 100`
          : `SELECT i.*, b.name AS business_name FROM invoices i
             JOIN businesses b ON b.id = i.business_id
             WHERE (b.ca_id = ? OR ? = 999) AND (i.extraction_status = 'needs_review' OR COALESCE(i.extraction_confidence, 1) < 0.85)
             ORDER BY i.id DESC LIMIT 100`,
        businessId ? [businessId] : [caId, caId]
      );
      res.json({ success: true, queue: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 13. Verify & confirm a handwritten / needs_review invoice
  router.post('/handwritten/:invoiceId/verify', authenticateToken, async (req, res) => {
    const invoiceId = Number(req.params.invoiceId);
    const isMock = getIsDbMockMode();
    const {
      vendor_name,
      vendor_gstin,
      invoice_number,
      invoice_date,
      taxable_amount,
      cgst_amount,
      sgst_amount,
      igst_amount,
      total_amount,
      is_kacha_bill
    } = req.body || {};

    try {
      if (isMock) {
        const inv = (mockDb.invoices || []).find(i => Number(i.id) === invoiceId);
        if (!inv) return res.status(404).json({ success: false, error: 'Invoice not found' });
        if (vendor_name !== undefined) inv.vendor_name = vendor_name;
        if (vendor_gstin !== undefined) inv.vendor_gstin = vendor_gstin;
        if (invoice_number !== undefined) inv.invoice_number = invoice_number;
        if (invoice_date !== undefined) inv.invoice_date = invoice_date;
        if (taxable_amount !== undefined) inv.taxable_amount = Number(taxable_amount);
        if (cgst_amount !== undefined) inv.cgst_amount = Number(cgst_amount);
        if (sgst_amount !== undefined) inv.sgst_amount = Number(sgst_amount);
        if (igst_amount !== undefined) inv.igst_amount = Number(igst_amount);
        if (total_amount !== undefined) inv.total_amount = Number(total_amount);
        if (is_kacha_bill !== undefined) {
          inv.is_kacha_bill = Boolean(is_kacha_bill);
          inv.is_itc_eligible = !is_kacha_bill;
        }
        inv.extraction_status = 'confirmed';
        inv.is_user_corrected = true;
        return res.json({ success: true, invoice: inv });
      }

      await getDbPool().query(
        `UPDATE invoices
         SET vendor_name = COALESCE(?, vendor_name),
             vendor_gstin = ?,
             invoice_number = COALESCE(?, invoice_number),
             invoice_date = COALESCE(?, invoice_date),
             taxable_amount = COALESCE(?, taxable_amount),
             cgst_amount = COALESCE(?, cgst_amount),
             sgst_amount = COALESCE(?, sgst_amount),
             igst_amount = COALESCE(?, igst_amount),
             total_amount = COALESCE(?, total_amount),
             is_itc_eligible = ?,
             extraction_status = 'confirmed',
             is_user_corrected = TRUE,
             last_corrected_at = NOW()
         WHERE id = ?`,
        [
          vendor_name ?? null,
          vendor_gstin ?? null,
          invoice_number ?? null,
          invoice_date ?? null,
          taxable_amount !== undefined ? Number(taxable_amount) : null,
          cgst_amount !== undefined ? Number(cgst_amount) : null,
          sgst_amount !== undefined ? Number(sgst_amount) : null,
          igst_amount !== undefined ? Number(igst_amount) : null,
          total_amount !== undefined ? Number(total_amount) : null,
          is_kacha_bill ? false : true,
          invoiceId
        ]
      );
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  async function saveTriageItem(payload, isMock, dbPool, mockDb) {
    if (isMock) {
      const nextId = mockDb.portal_triage_items.reduce((m, i) => Math.max(m, Number(i.id || 0)), 0) + 1;
      const saved = { id: nextId, ...payload, created_at: new Date().toISOString() };
      mockDb.portal_triage_items.push(saved);
      return saved;
    }
    const [resDb] = await dbPool.query(
      `INSERT INTO portal_triage_items (
        batch_id, file_name, file_url, mime_type, doc_type, is_handwritten,
        extracted_json, matched_business_id, match_confidence, match_reason,
        candidate_businesses_json, is_duplicate, duplicate_invoice_id, triage_status, approved_invoice_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.batch_id,
        payload.file_name,
        payload.file_url,
        payload.mime_type,
        payload.doc_type,
        payload.is_handwritten,
        JSON.stringify(payload.extracted_json || {}),
        payload.matched_business_id,
        payload.match_confidence,
        payload.match_reason,
        JSON.stringify(payload.candidate_businesses_json || []),
        payload.is_duplicate,
        payload.duplicate_invoice_id,
        payload.triage_status,
        payload.approved_invoice_id || null
      ]
    );
    return { id: resDb.insertId, ...payload };
  }

  return router;
}

module.exports = createPortalUploadRouter;
