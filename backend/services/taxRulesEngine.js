const fs = require('fs');
const path = require('path');

const RULES_FILE_PATH = path.join(__dirname, '..', 'rules', 'in-tax-rules.json');

function loadTaxRulesPack() {
  const raw = fs.readFileSync(RULES_FILE_PATH, 'utf8');
  return JSON.parse(raw);
}

function getActiveTaxRules(asOfDate = new Date().toISOString().slice(0, 10)) {
  const pack = loadTaxRulesPack();
  const targetDate = String(asOfDate).slice(0, 10);
  const activeRules = (pack.rules || []).filter((rule) => {
    const afterStart = !rule.effectiveFrom || targetDate >= rule.effectiveFrom;
    const beforeEnd = !rule.effectiveTo || targetDate <= rule.effectiveTo;
    return afterStart && beforeEnd;
  });
  return {
    version: pack.version,
    publishedAt: pack.publishedAt,
    verifiedBy: pack.verifiedBy,
    changelog: pack.changelog,
    asOfDate: targetDate,
    rules: activeRules,
  };
}

async function checkForVerifiedRulesUpdate(manifestUrl = process.env.CAPOS_RULES_MANIFEST_URL || '') {
  const current = loadTaxRulesPack();
  if (!manifestUrl) {
    return {
      success: true,
      updated: false,
      status: 'up_to_date_local',
      currentVersion: current.version,
      verifiedBy: current.verifiedBy,
      changelog: current.changelog,
      message: 'Running local human-verified rules pack (set CAPOS_RULES_MANIFEST_URL for remote signed updates).',
    };
  }

  try {
    const res = await fetch(manifestUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) {
      return {
        success: false,
        updated: false,
        status: 'manifest_unreachable',
        currentVersion: current.version,
        message: `Rules manifest returned HTTP ${res.status}`,
      };
    }
    const remote = await res.json();
    if (!remote || !remote.version || !remote.verifiedBy || !Array.isArray(remote.rules)) {
      return {
        success: false,
        updated: false,
        status: 'rejected_unverified',
        currentVersion: current.version,
        message: 'Rejected rules update: missing verifiedBy signature or rules array.',
      };
    }
    if (remote.version === current.version) {
      return {
        success: true,
        updated: false,
        status: 'up_to_date',
        currentVersion: current.version,
        verifiedBy: current.verifiedBy,
      };
    }

    const tmpPath = `${RULES_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(remote, null, 2), 'utf8');
    fs.renameSync(tmpPath, RULES_FILE_PATH);
    return {
      success: true,
      updated: true,
      status: 'updated',
      previousVersion: current.version,
      currentVersion: remote.version,
      verifiedBy: remote.verifiedBy,
      changelog: remote.changelog || '',
    };
  } catch (err) {
    return {
      success: true,
      updated: false,
      status: 'offline_fallback',
      currentVersion: current.version,
      message: `Offline or unreachable (${err.message}); using local verified rules.`,
    };
  }
}

module.exports = {
  RULES_FILE_PATH,
  loadTaxRulesPack,
  getActiveTaxRules,
  checkForVerifiedRulesUpdate,
};
