const fs = require('fs');
const path = require('path');

const PORTAL_UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'portal');

function ensureMockPortalStores(mockDb) {
  if (!mockDb.portal_upload_batches) mockDb.portal_upload_batches = [];
  if (!mockDb.portal_triage_items) mockDb.portal_triage_items = [];
  if (!mockDb.khata_register_entries) mockDb.khata_register_entries = [];
  return mockDb;
}

function parseDataUrlOrBase64(rawContent, fallbackMime = 'image/jpeg') {
  if (!rawContent || typeof rawContent !== 'string') {
    return { buffer: null, mimeType: fallbackMime };
  }
  const match = rawContent.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return {
      mimeType: match[1] || fallbackMime,
      buffer: Buffer.from(match[2], 'base64')
    };
  }
  return {
    mimeType: fallbackMime,
    buffer: Buffer.from(rawContent, 'base64')
  };
}

function saveUploadedFileLocally({ fileName, buffer, mimeType }) {
  if (!buffer || buffer.length === 0) return null;
  if (!fs.existsSync(PORTAL_UPLOAD_DIR)) {
    fs.mkdirSync(PORTAL_UPLOAD_DIR, { recursive: true });
  }
  const extFromMime = mimeType && mimeType.includes('/')
    ? '.' + mimeType.split('/')[1].replace(/[^a-z0-9]/gi, '').slice(0, 6)
    : '.jpg';
  const safeBase = (fileName || 'bill')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const finalName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeBase}${extFromMime}`;
  const fullPath = path.join(PORTAL_UPLOAD_DIR, finalName);
  fs.writeFileSync(fullPath, buffer);
  return `/uploads/portal/${finalName}`;
}

function normalizeText(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/\b(pvt|ltd|private|limited|llp|m\/s|ms|shri|sri|traders|enterprise|enterprises|stores|store)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreNameSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 96;
  if (na.includes(nb) || nb.includes(na)) return 86;

  const tokensA = new Set(na.split(' ').filter(Boolean));
  const tokensB = new Set(nb.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  const jaccard = overlap / Math.max(tokensA.size, tokensB.size);
  return Math.round(jaccard * 90);
}

/**
 * Match extracted bill metadata against all businesses registered under the CA/Mehtaji.
 * Returns { matchedBusinessId, matchConfidence, matchReason, triageStatus, candidates }.
 */
function matchDocumentToClient(extracted, caBusinesses = []) {
  if (!Array.isArray(caBusinesses) || caBusinesses.length === 0) {
    return {
      matchedBusinessId: null,
      matchConfidence: 0,
      matchReason: 'no_clients_registered',
      triageStatus: 'unmatched',
      candidates: []
    };
  }

  const recipientGstin = String(extracted?.recipient_gstin || '').trim().toUpperCase();
  const recipientPhone = String(extracted?.recipient_phone || '').replace(/\D/g, '').slice(-10);
  const recipientName = String(extracted?.recipient_name || extracted?.buyer_name || '').trim();

  // 1. Exact GSTIN match
  if (recipientGstin && recipientGstin.length === 15) {
    const exact = caBusinesses.find(b => String(b.gstin || '').trim().toUpperCase() === recipientGstin);
    if (exact) {
      return {
        matchedBusinessId: exact.id,
        matchConfidence: 99,
        matchReason: 'exact_gstin',
        triageStatus: 'auto_matched',
        candidates: [{ id: exact.id, name: exact.name, gstin: exact.gstin, score: 99 }]
      };
    }
  }

  // 2. Phone match
  if (recipientPhone && recipientPhone.length === 10) {
    const phoneMatch = caBusinesses.find(
      b => String(b.whatsapp_number || '').replace(/\D/g, '').slice(-10) === recipientPhone
    );
    if (phoneMatch) {
      return {
        matchedBusinessId: phoneMatch.id,
        matchConfidence: 92,
        matchReason: 'phone_match',
        triageStatus: 'auto_matched',
        candidates: [{ id: phoneMatch.id, name: phoneMatch.name, gstin: phoneMatch.gstin, score: 92 }]
      };
    }
  }

  // 3. Fuzzy trade-name match
  if (recipientName) {
    const scored = caBusinesses
      .map(b => ({
        id: b.id,
        name: b.name,
        gstin: b.gstin || null,
        score: scoreNameSimilarity(recipientName, b.name)
      }))
      .filter(c => c.score >= 35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (scored.length > 0) {
      const top = scored[0];
      const second = scored[1];
      const hasClearLead = !second || top.score - second.score >= 15;
      if (top.score >= 80 && hasClearLead) {
        return {
          matchedBusinessId: top.id,
          matchConfidence: top.score,
          matchReason: 'name_match',
          triageStatus: 'auto_matched',
          candidates: scored
        };
      }
      return {
        matchedBusinessId: top.id,
        matchConfidence: top.score,
        matchReason: 'ambiguous_name',
        triageStatus: 'needs_confirmation',
        candidates: scored
      };
    }
  }

  // 4. Unmatched (not in CA's client list or buyer details missing)
  return {
    matchedBusinessId: null,
    matchConfidence: 0,
    matchReason: recipientName || recipientGstin ? 'not_in_client_list' : 'buyer_details_missing',
    triageStatus: 'unmatched',
    candidates: caBusinesses.slice(0, 3).map(b => ({ id: b.id, name: b.name, gstin: b.gstin || null, score: 0 }))
  };
}

async function detectDuplicateInvoice({ businessId, vendorGstin, invoiceNumber, totalAmount, dbPool, isMock, mockDb }) {
  if (!businessId || (!invoiceNumber && !totalAmount)) {
    return { isDuplicate: false, duplicateInvoiceId: null };
  }
  const invNoNorm = String(invoiceNumber || '').trim().toLowerCase();
  const amt = Number(totalAmount || 0);
  const vGstin = String(vendorGstin || '').trim().toUpperCase();

  if (isMock) {
    const match = (mockDb.invoices || []).find(inv => {
      if (Number(inv.business_id) !== Number(businessId)) return false;
      const sameNo = invNoNorm && String(inv.invoice_number || '').trim().toLowerCase() === invNoNorm;
      const sameAmt = amt > 0 && Math.abs(Number(inv.total_amount || 0) - amt) < 0.5;
      const sameVendor = !vGstin || !inv.vendor_gstin || String(inv.vendor_gstin).trim().toUpperCase() === vGstin;
      return sameNo && sameAmt && sameVendor;
    });
    return { isDuplicate: Boolean(match), duplicateInvoiceId: match ? match.id : null };
  }

  if (!invNoNorm) return { isDuplicate: false, duplicateInvoiceId: null };
  const [rows] = await dbPool.query(
    `SELECT id FROM invoices
     WHERE business_id = ?
       AND LOWER(TRIM(COALESCE(invoice_number, ''))) = ?
       AND ABS(COALESCE(total_amount, 0) - ?) < 0.5
     LIMIT 1`,
    [businessId, invNoNorm, amt]
  );
  return { isDuplicate: rows.length > 0, duplicateInvoiceId: rows[0]?.id || null };
}

function getGeminiApiKey() {
  const apiKey = (
    process.env.OCR_GEMINI_API_KEY ||
    process.env.GEMINI_OCR_API_KEY ||
    process.env.OCR_GEMINI_KEY ||
    process.env.GEMINI_API_KEY ||
    ''
  ).trim();
  if (!apiKey || apiKey.includes('YOUR_GEMINI_API_KEY') || apiKey.includes('YOUR_GOOGLE_AI_STUDIO_API_KEY') || apiKey.includes('YOUR_OCR_GEMINI_API_KEY')) {
    return null;
  }
  return apiKey;
}

async function callGeminiJson(buffer, mimeType, prompt) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType: mimeType || 'image/jpeg', data: buffer.toString('base64') } }
        ]
      }
    ],
    config: { responseMimeType: 'application/json', temperature: 0.1 }
  });
  const text = response?.text || '';
  const cleaned = text.replace(/```json\s*|\s*```/g, '').trim();
  return JSON.parse(cleaned);
}

/**
 * Extract multi-row entries from an old handwritten Khata / Bahi-Khata / Register page.
 */
async function extractRegisterPageWithGemini(buffer, mimeType) {
  const prompt = `You are an expert Indian Munshi/Mehtaji & Chartered Accountant OCR assistant.
Analyze this image of a physical accounting register / Bahi-Khata / Khata book page (may be handwritten in English, Hindi, or Gujarati).
Extract EVERY transaction row visible on the page as a structured JSON object. Do NOT invent rows or numbers.
Return strictly JSON:
{
  "book_title": "string or null",
  "page_date_range": "string or null",
  "is_handwritten": true,
  "extraction_confidence": 0.0 to 1.0,
  "rows": [
    {
      "entry_date": "YYYY-MM-DD or null",
      "party_name": "string",
      "particulars": "string or null",
      "voucher_type": "purchase" | "sales" | "receipt" | "payment" | "journal",
      "debit_amount": number (0 if credit),
      "credit_amount": number (0 if debit)
    }
  ]
}`;
  try {
    const parsed = await callGeminiJson(buffer, mimeType, prompt);
    if (parsed && Array.isArray(parsed.rows)) return parsed;
  } catch (err) {
    console.warn('Register OCR fallback:', err.message);
  }
  return {
    book_title: null,
    page_date_range: null,
    is_handwritten: true,
    extraction_confidence: 0.5,
    rows: []
  };
}

/**
 * Extract opening ledger balances from a physical Trial Balance / Balance Sheet page.
 */
async function extractTrialBalanceWithGemini(buffer, mimeType) {
  const prompt = `You are a Chartered Accountant assistant. Extract party/ledger opening balances from this Trial Balance or Balance Sheet image/PDF.
Return strictly JSON:
{
  "as_of_date": "YYYY-MM-DD or null",
  "balances": [
    {
      "party_name": "string",
      "particulars": "Opening Balance",
      "debit_amount": number,
      "credit_amount": number
    }
  ]
}`;
  try {
    const parsed = await callGeminiJson(buffer, mimeType, prompt);
    if (parsed && Array.isArray(parsed.balances)) return parsed;
  } catch (err) {
    console.warn('Trial Balance OCR fallback:', err.message);
  }
  return { as_of_date: null, balances: [] };
}

module.exports = {
  ensureMockPortalStores,
  parseDataUrlOrBase64,
  saveUploadedFileLocally,
  matchDocumentToClient,
  detectDuplicateInvoice,
  extractRegisterPageWithGemini,
  extractTrialBalanceWithGemini
};
