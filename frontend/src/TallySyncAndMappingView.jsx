import React, { useState, useEffect } from 'react';

const DEFAULT_MAPPING = {
  tally_company_name: '',
  purchase_ledger: 'Purchase Account',
  sales_ledger: 'Sales Account',
  bank_ledger: 'HDFC Bank Current A/c',
  cgst_ledger: 'Input CGST @ 9%',
  sgst_ledger: 'Input SGST @ 9%',
  igst_ledger: 'Input IGST @ 18%',
  output_cgst_ledger: 'Output CGST @ 9%',
  output_sgst_ledger: 'Output SGST @ 9%',
  output_igst_ledger: 'Output IGST @ 18%',
  roundoff_ledger: 'Round Off Account',
  vendor_ledger_overrides: {}
};

export default function TallySyncAndMappingView({
  selectedBusiness,
  tallyStatus,
  onRefreshStatus,
  authFetch,
  showToast,
  onGoToRegister
}) {
  const [mapping, setMapping] = useState(DEFAULT_MAPPING);
  const [pulledMasters, setPulledMasters] = useState([]);
  const [saving, setSaving] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [gateBlockedInfo, setGateBlockedInfo] = useState(null);
  const [overrideKey, setOverrideKey] = useState('');
  const [overrideLedger, setOverrideLedger] = useState('');

  useEffect(() => {
    if (!selectedBusiness?.id) return;
    setGateBlockedInfo(null);
    (async () => {
      try {
        const res = await authFetch(`/tally/ledger-mapping/${selectedBusiness.id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.mapping) {
            setMapping({ ...DEFAULT_MAPPING, ...data.mapping });
          }
        }
      } catch (e) {
        console.error(e);
      }
    })();
  }, [selectedBusiness?.id, authFetch]);

  const handleSaveMapping = async (e) => {
    e.preventDefault();
    if (!selectedBusiness?.id) return;
    setSaving(true);
    try {
      const res = await authFetch(`/tally/ledger-mapping/${selectedBusiness.id}`, {
        method: 'PUT',
        body: JSON.stringify({ mapping })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'Failed to save Tally ledger mapping', 'error');
        return;
      }
      showToast?.(`Saved TallyPrime ledger mapping for ${selectedBusiness.name}`, 'success');
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePullLedgers = async () => {
    try {
      const res = await authFetch('/tally/sync/pull-ledgers', {
        method: 'POST',
        body: JSON.stringify({ company_name: mapping.tally_company_name || selectedBusiness?.name })
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.masters)) {
        setPulledMasters(data.masters);
        showToast?.(`Pulled ${data.masters.length} master ledgers from TallyPrime`, 'success');
      }
    } catch (err) {
      showToast?.(err.message, 'error');
    }
  };

  const handlePushOrExport = async (mode, allowPartial = false) => {
    if (!selectedBusiness?.id) return;
    setPushing(true);
    setGateBlockedInfo(null);
    try {
      const endpoint = mode === 'push' ? '/tally/sync/push' : '/tally/export-xml';
      const res = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          company_name: mapping.tally_company_name || selectedBusiness.name,
          allow_partial: allowPartial
        })
      });

      if (res.status === 403) {
        const errData = await res.json();
        setGateBlockedInfo(errData);
        showToast?.(errData.error || 'Blocked by Maker-Checker Gate', 'error');
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast?.(errData.error || 'Tally operation failed', 'error');
        return;
      }

      if (mode === 'export') {
        const xml = await res.text();
        const blob = new Blob([xml], { type: 'application/xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CAPOS_Tally_${(mapping.tally_company_name || selectedBusiness.name).replace(/\s+/g, '_')}.xml`;
        a.click();
        URL.revokeObjectURL(url);
        showToast?.(`Exported PARTNER_APPROVED Tally XML for ${selectedBusiness.name}`, 'success');
      } else {
        const data = await res.json();
        showToast?.(data.message || `Pushed ${data.vouchers_imported} vouchers to TallyPrime`, 'success');
      }
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setPushing(false);
    }
  };

  const addVendorOverride = () => {
    const k = overrideKey.trim().toUpperCase();
    const v = overrideLedger.trim();
    if (!k || !v) return;
    setMapping((prev) => ({
      ...prev,
      vendor_ledger_overrides: { ...(prev.vendor_ledger_overrides || {}), [k]: v }
    }));
    setOverrideKey('');
    setOverrideLedger('');
  };

  const removeVendorOverride = (key) => {
    setMapping((prev) => {
      const next = { ...(prev.vendor_ledger_overrides || {}) };
      delete next[key];
      return { ...prev, vendor_ledger_overrides: next };
    });
  };

  return (
    <div className="space-y-4">
      {/* Tally Port 9000 & Maker-Checker Gate Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">TallyPrime Port 9000 &amp; Maker-Checker Gate</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {tallyStatus?.status_message || 'Checking local TallyPrime Port 9000 status...'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefreshStatus}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Probe Port 9000
            </button>
            <button
              type="button"
              onClick={handlePullLedgers}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
            >
              Pull Tally Masters
            </button>
          </div>
        </div>

        {selectedBusiness && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={pushing}
                onClick={() => handlePushOrExport('export', false)}
                className="min-h-[44px] md:min-h-0 px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold disabled:opacity-50 shrink-0"
              >
                Preview &amp; Download Tally XML ({selectedBusiness.name})
              </button>
              <button
                type="button"
                disabled={pushing}
                onClick={() => handlePushOrExport('push', false)}
                className="min-h-[44px] md:min-h-0 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 shrink-0"
              >
                Push Approved Vouchers to Port 9000
              </button>
            </div>
            <div className="text-[11px] text-slate-500">
              Safe default: Download and inspect Tally XML first—nothing touches your live TallyPrime until you push or import.
            </div>
          </div>
        )}

        {gateBlockedInfo && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs space-y-2">
            <div className="font-bold text-amber-900">
              Maker-Checker Gate Active: {gateBlockedInfo.blocked_count || 0} voucher(s) are not PARTNER_APPROVED_LOCKED
            </div>
            <p className="text-amber-800">
              {gateBlockedInfo.error} ({gateBlockedInfo.approved_count || 0} approved, {gateBlockedInfo.blocked_count || 0} pending Partner sign-off).
            </p>
            <div className="flex flex-wrap gap-2">
              {onGoToRegister && (
                <button
                  type="button"
                  onClick={onGoToRegister}
                  className="px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold"
                >
                  Review &amp; Approve in Master Register
                </button>
              )}
              {(gateBlockedInfo.approved_count || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => handlePushOrExport('export', true)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-900 font-semibold"
                >
                  Export Only {gateBlockedInfo.approved_count} Approved Vouchers
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Per-Client Tally Ledger Mapping UI */}
      {selectedBusiness && (
        <form onSubmit={handleSaveMapping} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">
                Per-Client Tally Ledger Mapping — {selectedBusiness.name}
              </h3>
              <p className="text-xs text-slate-500">
                Exact TallyPrime ledger names used when generating Purchase, Sales, Credit/Debit Note &amp; Receipt XMLs.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] md:min-h-0 px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold disabled:opacity-50 shrink-0"
            >
              {saving ? 'Saving...' : 'Save Ledger Mapping'}
            </button>
          </div>

          <datalist id="tally-pulled-masters">
            {pulledMasters.map((m) => (
              <option key={m.name} value={m.name}>{m.parent}</option>
            ))}
          </datalist>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              ['tally_company_name', 'Tally Company Name'],
              ['purchase_ledger', 'Default Purchase Ledger'],
              ['sales_ledger', 'Default Sales Ledger'],
              ['bank_ledger', 'Default Bank / Cash Ledger'],
              ['cgst_ledger', 'Input CGST Ledger'],
              ['sgst_ledger', 'Input SGST Ledger'],
              ['igst_ledger', 'Input IGST Ledger'],
              ['output_cgst_ledger', 'Output CGST Ledger'],
              ['output_sgst_ledger', 'Output SGST Ledger'],
              ['output_igst_ledger', 'Output IGST Ledger'],
              ['roundoff_ledger', 'Round Off Ledger']
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                <input
                  type="text"
                  list="tally-pulled-masters"
                  value={mapping[key] || ''}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-lg border-slate-300 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Vendor-Specific Expense Ledger Overrides */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-xs font-bold text-slate-800">Vendor GSTIN / Name Expense Ledger Overrides</div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Vendor GSTIN or Exact Name"
                value={overrideKey}
                onChange={(e) => setOverrideKey(e.target.value)}
                className="rounded-lg border-slate-300 text-xs flex-1 min-w-[200px]"
              />
              <input
                type="text"
                list="tally-pulled-masters"
                placeholder="Tally Expense Ledger (e.g. Freight & Forwarding)"
                value={overrideLedger}
                onChange={(e) => setOverrideLedger(e.target.value)}
                className="rounded-lg border-slate-300 text-xs flex-1 min-w-[220px]"
              />
              <button
                type="button"
                onClick={addVendorOverride}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Add Override
              </button>
            </div>
            {Object.keys(mapping.vendor_ledger_overrides || {}).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(mapping.vendor_ledger_overrides).map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs">
                    <span className="font-mono font-semibold text-slate-700">{k}</span>
                    <span className="text-slate-400">→</span>
                    <span className="font-semibold text-teal-800">{v}</span>
                    <button
                      type="button"
                      onClick={() => removeVendorOverride(k)}
                      className="text-rose-600 font-bold ml-1"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
