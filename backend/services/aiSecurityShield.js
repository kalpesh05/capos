const crypto = require('crypto');

/**
 * AI Security Shield & Tamper-Evident ICAI SA 230 Hash-Chaining Service.
 * 1. Masks sensitive Indian PII (PAN, GSTIN, Bank A/c, Phone) before external LLM calls.
 * 2. Computes SHA-256 hash chains across SA 230 audit logs to detect tampering.
 */

const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const GSTIN_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g;
const PHONE_RE = /(?:\+91[\-\s]?)?[6-9]\d{9}\b/g;
const BANK_AC_RE = /\b\d{11,18}\b/g;

function redactPiiForAi(text) {
  const tokenMap = {};
  let counter = 0;
  const makeToken = (prefix, original) => {
    counter += 1;
    const tok = `[[${prefix}_${counter}]]`;
    tokenMap[tok] = original;
    return tok;
  };

  let redacted = String(text || '');
  // Order matters: GSTIN contains PAN, so redact GSTIN first
  redacted = redacted.replace(GSTIN_RE, (m) => makeToken('GSTIN', m));
  redacted = redacted.replace(PAN_RE, (m) => makeToken('PAN', m));
  redacted = redacted.replace(PHONE_RE, (m) => makeToken('PHONE', m));
  redacted = redacted.replace(BANK_AC_RE, (m) => makeToken('BANK_AC', m));

  return {
    redacted_text: redacted,
    redacted_count: counter,
    token_map: tokenMap
  };
}

function restorePiiFromAi(text, tokenMap = {}) {
  let out = String(text || '');
  for (const [tok, original] of Object.entries(tokenMap)) {
    out = out.split(tok).join(original);
  }
  return out;
}

function computeAuditEntryHash({ prevHash = 'GENESIS', userId, actionType, entityId, description, createdAt }) {
  const payload = `${prevHash}|${userId || ''}|${actionType || ''}|${entityId || ''}|${description || ''}|${createdAt || ''}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function verifyAuditHashChain(logs = []) {
  // Expects logs ordered oldest -> newest (or reverses if newest -> oldest)
  const ordered = logs.length >= 2 && new Date(logs[0].created_at) > new Date(logs[logs.length - 1].created_at)
    ? [...logs].reverse()
    : [...logs];

  let prevHash = 'GENESIS';
  let verifiedCount = 0;
  for (const entry of ordered) {
    if (!entry.entry_hash) {
      // Legacy unhashed entry before shield activation
      continue;
    }
    const expected = computeAuditEntryHash({
      prevHash: entry.prev_hash || prevHash,
      userId: entry.user_id,
      actionType: entry.action_type,
      entityId: entry.entity_id,
      description: entry.description,
      createdAt: entry.created_at
    });
    if (expected !== entry.entry_hash) {
      return {
        valid: false,
        tampered_entry_id: entry.id,
        verified_count: verifiedCount,
        total_hashed: ordered.filter(l => Boolean(l.entry_hash)).length
      };
    }
    prevHash = entry.entry_hash;
    verifiedCount += 1;
  }

  return {
    valid: true,
    tampered_entry_id: null,
    verified_count: verifiedCount,
    total_hashed: ordered.filter(l => Boolean(l.entry_hash)).length
  };
}

module.exports = {
  redactPiiForAi,
  restorePiiFromAi,
  computeAuditEntryHash,
  verifyAuditHashChain
};
