import React, { useState, useEffect, useMemo } from 'react';

export default function Gstr2bImsView({ selectedBusiness, authFetch, showToast }) {
  const [filingPeriod, setFilingPeriod] = useState('072026');
  const [periodError, setPeriodError] = useState('');
  const [imsData, setImsData] = useState(null);
  const [vault, setVault] = useState(null);
  const [showVaultForm, setShowVaultForm] = useState(false);
  const [vaultForm, setVaultForm] = useState({ gsp_provider: 'sandbox', gst_username: '', gst_password: '' });
  const [filterBucket, setFilterBucket] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pollingAll, setPollingAll] = useState(false);
  const [pollJob, setPollJob] = useState(null);
  const [noticeAlerts, setNoticeAlerts] = useState([]);
  const [showNudgeModal, setShowNudgeModal] = useState(false);
  const [nudgeRows, setNudgeRows] = useState([]);
  const [sendingNudges, setSendingNudges] = useState(false);

  const loadAll = async () => {
    if (!selectedBusiness?.id) return;
    setLoading(true);
    try {
      const [imsRes, vaultRes, alertRes] = await Promise.all([
        authFetch(`/gsp/ims/${selectedBusiness.id}?fp=${encodeURIComponent(filingPeriod)}`),
        authFetch(`/gsp/vault/${selectedBusiness.id}`),
        authFetch('/gsp/notices/alerts')
      ]);
      if (imsRes.ok) setImsData(await imsRes.json());
      if (vaultRes.ok) {
        const v = await vaultRes.json();
        setVault(v.vault || null);
      }
      if (alertRes.ok) {
        const a = await alertRes.json();
        setNoticeAlerts(a.alerts || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedIds(new Set());
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusiness?.id, filingPeriod]);

  const filteredItems = useMemo(() => {
    const items = imsData?.items || [];
    if (filterBucket === 'ALL') return items;
    return items.filter((i) => i.recon_status === filterBucket);
  }, [imsData, filterBucket]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isExactImsMatch = (item) => {
    if (!item || item.recon_status !== 'MATCHED') return false;
    const amtDiff = Math.abs(Number(item.amount_diff ?? item.diff_amount ?? 0));
    const dateDiff = Math.abs(Number(item.date_diff_days ?? 0));
    return !item.is_fuzzy && item.match_type !== 'FUZZY' && amtDiff === 0 && dateDiff === 0;
  };

  const exactMatchedIds = useMemo(
    () => (imsData?.items || []).filter(isExactImsMatch).map((i) => i.id),
    [imsData]
  );

  const selectAllMatched = () => {
    setSelectedIds(new Set(exactMatchedIds));
    showToast?.(`Selected ${exactMatchedIds.length} 100% exact match(es); fuzzy rows kept for manual review`, 'info');
  };

  const runImsBulkAction = async (action, overrideIds = null) => {
    const ids = overrideIds || Array.from(selectedIds);
    if (!selectedBusiness?.id || ids.length === 0) {
      showToast?.('Select at least one IMS record (Space/X or M to Select All Matched)', 'error');
      return;
    }
    try {
      const res = await authFetch('/gsp/ims/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          record_ids: ids,
          action
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'IMS action failed', 'error');
        return;
      }
      showToast?.(`Marked ${data.updated_count} IMS record(s) as ${action}`, 'success');
      setSelectedIds(new Set());
      await loadAll();
    } catch (err) {
      showToast?.(err.message, 'error');
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!filteredItems || filteredItems.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((idx) => Math.min(filteredItems.length - 1, idx + 1));
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((idx) => Math.max(0, idx - 1));
      } else if (key === 'x' || e.key === ' ') {
        e.preventDefault();
        const item = filteredItems[focusedIdx];
        if (item?.id) toggleSelect(item.id);
      } else if (key === 'm') {
        e.preventDefault();
        selectAllMatched();
      } else if (key === 'a') {
        e.preventDefault();
        runImsBulkAction('ACCEPTED');
      } else if (key === 'r') {
        e.preventDefault();
        runImsBulkAction('REJECTED');
      } else if (key === 'p') {
        e.preventDefault();
        runImsBulkAction('PENDING');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredItems, focusedIdx, selectedIds, selectedBusiness?.id]);

  const handleSaveVault = async (e) => {
    e.preventDefault();
    if (!selectedBusiness?.id) return;
    try {
      const res = await authFetch(`/gsp/vault/${selectedBusiness.id}`, {
        method: 'PUT',
        body: JSON.stringify(vaultForm)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'Failed to save GSP credentials', 'error');
        return;
      }
      setVault(data.vault);
      setShowVaultForm(false);
      setVaultForm((p) => ({ ...p, gst_password: '' }));
      showToast?.('Saved AES-256 encrypted GSP credentials', 'success');
    } catch (err) {
      showToast?.(err.message, 'error');
    }
  };

  const handleSyncClient = async () => {
    if (!selectedBusiness?.id) return;
    if (!/^(0[1-9]|1[0-2])\d{4}$/.test(filingPeriod.trim())) {
      setPeriodError('Enter valid MMYYYY period (e.g. 072026)');
      showToast?.('Enter a valid MMYYYY filing period before syncing', 'error');
      return;
    }
    setPeriodError('');
    try {
      const res = await authFetch(`/gsp/poll-client/${selectedBusiness.id}`, {
        method: 'POST',
        body: JSON.stringify({ filing_period: filingPeriod })
      });
      const data = await res.json();
      if (data.success) {
        showToast?.(
          `Synced ${selectedBusiness.name}: ${data.new_2b_invoices} new 2B/IMS, ${data.new_notices} new notices`,
          'success'
        );
        await loadAll();
      }
    } catch (err) {
      showToast?.(err.message, 'error');
    }
  };

  const handleOvernightPollAll = async () => {
    setPollingAll(true);
    try {
      const res = await authFetch('/gsp/poll-all', {
        method: 'POST',
        body: JSON.stringify({ filing_period: filingPeriod })
      });
      const data = await res.json();
      if (data.success && data.job_id) {
        showToast?.(`Overnight GSP poll queued for ${data.clients_queued} clients`, 'info');
        setTimeout(async () => {
          const st = await authFetch(`/gsp/poll-status/${data.job_id}`);
          if (st.ok) {
            const j = await st.json();
            setPollJob(j.job);
            await loadAll();
          }
          setPollingAll(false);
        }, 400);
      } else {
        setPollingAll(false);
      }
    } catch (err) {
      setPollingAll(false);
      showToast?.(err.message, 'error');
    }
  };

  const openBatchNudgeModal = async () => {
    const missing = imsData?.missing_in_2b || [];
    if (missing.length === 0) {
      showToast?.('No "Missing in 2B" invoices to nudge vendors for.', 'info');
      return;
    }
    try {
      const res = await authFetch('/gstr2b/nudge-vendors-batch', {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          client_name: selectedBusiness.name,
          missing_invoices: missing
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNudgeRows(
          (data.nudges || []).map((n, i) => ({
            ...n,
            id: `${n.vendor_gstin || i}`,
            whatsapp_phone: n.whatsapp_phone || '',
            email: n.email || '',
            sent: false
          }))
        );
        setShowNudgeModal(true);
      }
    } catch (err) {
      showToast?.(err.message, 'error');
    }
  };

  const sendAllBatchNudges = async () => {
    setSendingNudges(true);
    let sentCount = 0;
    try {
      for (const row of nudgeRows) {
        await authFetch('/gstr2b/nudge-vendor', {
          method: 'POST',
          body: JSON.stringify({
            business_id: selectedBusiness.id,
            vendor_name: row.vendor_name,
            vendor_gstin: row.vendor_gstin,
            vendor_phone: row.whatsapp_phone,
            vendor_email: row.email,
            tax_amount: row.total_tax_at_risk,
            invoices: row.invoices
          })
        });
        sentCount++;
      }
      setNudgeRows((prev) => prev.map((r) => ({ ...r, sent: true })));
      showToast?.(`Dispatched ${sentCount} consolidated vendor nudge(s) (WhatsApp + Email)!`, 'success');
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setSendingNudges(false);
    }
  };

  if (!selectedBusiness) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500">
        Select an active client to open GSTR-2B / IMS Reconciliation &amp; GSP Automation.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* GSP Status, Filing Timestamps & Overnight Poll Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Fuzzy 2B / IMS Reconciler &amp; GSP Automation — {selectedBusiness.name}
            </h2>
            <p className="text-xs text-slate-500">
              GSP Provider: <strong className="uppercase">{vault?.gsp_provider || 'sandbox'}</strong> ·
              Vault: {vault?.has_credentials ? `Encrypted (${vault.gst_username})` : 'Simulated Sandbox Mode'} ·
              GSTR-1: <span className="font-mono text-teal-700">{vault?.gstr1_last_filed || 'Not polled yet'}</span> ·
              GSTR-3B: <span className="font-mono text-teal-700">{vault?.gstr3b_last_filed || 'Not polled yet'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="ims-period-input" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Period (MMYYYY)
              </label>
              <input
                id="ims-period-input"
                type="text"
                value={filingPeriod}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilingPeriod(val);
                  if (periodError && /^(0[1-9]|1[0-2])\d{4}$/.test(val.trim())) {
                    setPeriodError('');
                    showToast?.(null);
                  }
                }}
                className={`w-28 min-h-[44px] md:min-h-0 rounded-lg text-xs font-mono ${
                  periodError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-300'
                }`}
                placeholder="MMYYYY"
              />
              {periodError && <div className="text-[11px] text-rose-700 font-semibold mt-1">{periodError}</div>}
            </div>
            <button
              type="button"
              onClick={() => setShowVaultForm((v) => !v)}
              className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {showVaultForm ? 'Close Vault' : 'AES-256 GSP Vault'}
            </button>
            <button
              type="button"
              onClick={handleSyncClient}
              className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Sync Client via GSP
            </button>
            <button
              type="button"
              onClick={openBatchNudgeModal}
              className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
            >
              Send All Batch Nudges ({imsData?.summary?.missing_in_2b_count || 0})
            </button>
            <button
              type="button"
              disabled={pollingAll}
              onClick={handleOvernightPollAll}
              className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:bg-slate-700 disabled:text-slate-300"
            >
              {pollingAll ? 'Polling All...' : 'Run Overnight Poll (All Clients)'}
            </button>
          </div>
        </div>

        {pollJob?.result && (
          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900">
            Overnight Poll Completed: <strong>{pollJob.result.clients_polled}</strong> clients polled ·{' '}
            <strong>{pollJob.result.new_2b_invoices}</strong> new 2B/IMS records ·{' '}
            <strong>{pollJob.result.new_notices}</strong> new Additional Notices detected.
          </div>
        )}

        {showVaultForm && (
          <form onSubmit={handleSaveVault} className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <select
              value={vaultForm.gsp_provider}
              onChange={(e) => setVaultForm((p) => ({ ...p, gsp_provider: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
            >
              <option value="sandbox">Sandbox.co.in GSP</option>
              <option value="mastersindia">MastersIndia GSP</option>
            </select>
            <input
              type="text"
              placeholder="GST Portal Username"
              value={vaultForm.gst_username}
              onChange={(e) => setVaultForm((p) => ({ ...p, gst_username: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
              required
            />
            <input
              type="password"
              placeholder="GST Portal Password / Secret"
              value={vaultForm.gst_password}
              onChange={(e) => setVaultForm((p) => ({ ...p, gst_password: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
            />
            <button type="submit" className="rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold px-4 py-2">
              Encrypt &amp; Save (AES-256)
            </button>
          </form>
        )}

        {/* Summary KPI Strip */}
        {imsData?.summary && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-emerald-700 font-semibold">Matched</div>
              <div className="text-xl font-bold">{imsData.summary.matched_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-amber-800 font-semibold">Missing in 2B</div>
              <div className="text-xl font-bold">{imsData.summary.missing_in_2b_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-blue-800 font-semibold">Missing in Books</div>
              <div className="text-xl font-bold">{imsData.summary.missing_in_books_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-rose-800 font-semibold">Amount Mismatch</div>
              <div className="text-xl font-bold">{imsData.summary.mismatch_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
              <div className="text-slate-700 font-semibold">IMS Accepted / Pending</div>
              <div className="text-xl font-bold">
                {imsData.ims_counts?.accepted || 0} / {imsData.ims_counts?.pending || 0}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 30-Day Notice Deadline Alerts */}
      {noticeAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2 text-xs">
          <div className="font-bold text-amber-900">
            GST Additional Notices — 30-Day Deadline Countdown ({noticeAlerts.length} open)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {noticeAlerts.slice(0, 4).map((n) => (
              <div key={n.id} className="bg-white rounded-xl border border-amber-200 p-2.5 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">{n.business_name} · {n.form_type}</div>
                  <div className="text-[11px] text-slate-500 font-mono">#{n.notice_number} · Due {n.due_date}</div>
                </div>
                <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  n.alert_level === 'OVERDUE' || n.alert_level === 'CRITICAL_7D'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-900'
                }`}>
                  {n.days_remaining !== null ? `${n.days_remaining}d left` : n.alert_level}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* IMS Action Queue Table with Keyboard Shortcuts */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-teal-400">{selectedIds.size} selected</span>
            <span className="text-[11px] text-slate-400">
              Keys: <kbd className="px-1.5 py-0.5 rounded bg-slate-800">J/K</kbd> Move ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800">Space/X</kbd> Select ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800">M</kbd> All Matched ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800">A</kbd> Accept ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800">R</kbd> Reject ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800">P</kbd> Pending
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exactMatchedIds.length === 0}
              onClick={() => runImsBulkAction('ACCEPTED', exactMatchedIds)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-300 text-white font-bold"
              title="Only 100% exact ₹0-variance matches are bulk accepted; fuzzy rows require manual check"
            >
              Accept All Exact 100% ({exactMatchedIds.length})
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => runImsBulkAction('ACCEPTED')}
              className="min-h-[44px] md:min-h-0 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
            >
              Accept (A)
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => runImsBulkAction('REJECTED')}
              className="min-h-[44px] md:min-h-0 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
            >
              Reject (R)
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => runImsBulkAction('PENDING')}
              className="min-h-[44px] md:min-h-0 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
            >
              Keep Pending (P)
            </button>
          </div>
        </div>

        <div className="px-4 py-2 border-b border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          {['ALL', 'MATCHED', 'AMOUNT_MISMATCH', 'MISSING_IN_BOOKS'].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setFilterBucket(b)}
              className={`min-h-[44px] md:min-h-0 px-2.5 py-1 rounded-lg font-semibold ${
                filterBucket === b ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {b.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        {/* Mobile Card View (390px) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">Loading IMS Queue...</div>
          ) : filteredItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No GSTR-2B / IMS records for this period. Click &ldquo;Sync Client via GSP&rdquo;.
            </div>
          ) : (
            filteredItems.map((item, idx) => (
              <div
                key={`mob-${item.id || 'ims'}-${item.invoice_number || idx}-${idx}`}
                className={`p-4 space-y-2 ${selectedIds.has(item.id) ? 'bg-teal-50/40' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      className="h-5 w-5 rounded border-slate-300 text-teal-600"
                    />
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900">{item.invoice_number}</div>
                      <div className="text-xs text-slate-500">{item.invoice_date}</div>
                    </div>
                  </label>
                  <div className="font-mono font-bold text-sm text-slate-900">
                    ₹{Number(item.total_amount || item.invoice_value || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="text-xs font-semibold text-slate-800">{item.vendor_name || item.supplier_name || 'Vendor'}</div>
                <div className="text-xs font-mono text-slate-500">{item.vendor_gstin || item.supplier_gstin}</div>
                <div className="flex items-center gap-2 pt-1">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    isExactImsMatch(item) ? 'bg-emerald-100 text-emerald-800' :
                    item.recon_status === 'MATCHED' ? 'bg-amber-100 text-amber-900' :
                    item.recon_status === 'AMOUNT_MISMATCH' ? 'bg-rose-100 text-rose-800' :
                    'bg-blue-100 text-blue-800'
                  }`}>
                    {isExactImsMatch(item) ? '100% EXACT' : item.recon_status === 'MATCHED' ? 'FUZZY (CHECK)' : item.recon_status}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    item.ims_action === 'ACCEPTED' ? 'bg-emerald-100 text-emerald-800' :
                    item.ims_action === 'REJECTED' ? 'bg-rose-100 text-rose-800' :
                    'bg-amber-100 text-amber-800'
                  }`}>
                    {item.ims_action || 'PENDING'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5 w-10 text-center"></th>
                <th className="px-3 py-2.5">Invoice # &amp; Date</th>
                <th className="px-3 py-2.5">Supplier &amp; GSTIN</th>
                <th className="px-3 py-2.5 text-right">Total Value</th>
                <th className="px-3 py-2.5 text-center">2B Match</th>
                <th className="px-3 py-2.5 text-center">IMS Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading IMS Queue...</td></tr>
              ) : filteredItems.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No GSTR-2B / IMS records for this period. Click "Sync Client via GSP".</td></tr>
              ) : (
                filteredItems.map((item, idx) => (
                  <tr
                    key={`${item.id || 'ims'}-${item.invoice_number || idx}-${idx}`}
                    onClick={() => setFocusedIdx(idx)}
                    className={`hover:bg-slate-50 ${selectedIds.has(item.id) ? 'bg-teal-50/40' : ''} ${idx === focusedIdx ? 'ring-2 ring-inset ring-teal-500/60' : ''}`}
                  >
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        className="rounded border-slate-300 text-teal-600"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-bold text-slate-900">{item.invoice_number}</div>
                      <div className="text-[11px] text-slate-500">{item.invoice_date}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-800">{item.vendor_name || item.supplier_name || 'Vendor'}</div>
                      <div className="text-[11px] font-mono text-slate-500">{item.vendor_gstin || item.supplier_gstin}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">
                      ₹{Number(item.total_amount || item.invoice_value || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isExactImsMatch(item) ? 'bg-emerald-100 text-emerald-800' :
                        item.recon_status === 'MATCHED' ? 'bg-amber-100 text-amber-900' :
                        item.recon_status === 'AMOUNT_MISMATCH' ? 'bg-rose-100 text-rose-800' :
                        'bg-blue-100 text-blue-800'
                      }`}>
                        {isExactImsMatch(item) ? '100% EXACT' : item.recon_status === 'MATCHED' ? 'FUZZY (CHECK)' : item.recon_status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.ims_action === 'ACCEPTED' ? 'bg-teal-100 text-teal-900' :
                        item.ims_action === 'REJECTED' ? 'bg-rose-100 text-rose-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {item.ims_action || 'PENDING'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filteredItems[focusedIdx] && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-semibold text-slate-700">
              Side-by-Side Proof: <span className="font-mono text-slate-900">{filteredItems[focusedIdx].invoice_number}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono">
              <span>
                2B Portal: <strong>₹{Number(filteredItems[focusedIdx].total_amount || filteredItems[focusedIdx].invoice_value || 0).toLocaleString('en-IN')}</strong> ({filteredItems[focusedIdx].invoice_date || '—'})
              </span>
              <span>
                Books: <strong>₹{Number(filteredItems[focusedIdx].book_amount ?? filteredItems[focusedIdx].total_amount ?? filteredItems[focusedIdx].invoice_value ?? 0).toLocaleString('en-IN')}</strong> ({filteredItems[focusedIdx].book_date || filteredItems[focusedIdx].invoice_date || '—'})
              </span>
              <span className={isExactImsMatch(filteredItems[focusedIdx]) ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                Diff: ₹{Math.abs(Number(filteredItems[focusedIdx].amount_diff ?? filteredItems[focusedIdx].diff_amount ?? 0)).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 1-Click Batch Vendor Nudge Modal (WhatsApp + Email) */}
      {showNudgeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-5 space-y-4 shadow-2xl text-xs max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Batch Vendor Nudges (Missing in 2B) — {selectedBusiness.name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Edit supplier WhatsApp / Email contacts and dispatch consolidated Section 16(2)(aa) reminders.
                </p>
              </div>
              <button type="button" onClick={() => setShowNudgeModal(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>

            <div className="overflow-y-auto space-y-3 flex-1 pr-1">
              {nudgeRows.map((row, idx) => (
                <div key={row.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900">{row.vendor_name}</span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">{row.vendor_gstin}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                      At-Risk ITC: ₹{Number(row.total_tax_at_risk || 0).toLocaleString('en-IN')} ({row.invoices?.length || 0} inv)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Vendor WhatsApp (+91...)"
                      value={row.whatsapp_phone}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNudgeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, whatsapp_phone: val } : r)));
                      }}
                      className="rounded-lg border-slate-300 text-xs bg-white"
                    />
                    <input
                      type="email"
                      placeholder="Vendor Accounts Email"
                      value={row.email}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNudgeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, email: val } : r)));
                      }}
                      className="rounded-lg border-slate-300 text-xs bg-white"
                    />
                  </div>
                  {row.sent && (
                    <div className="text-[11px] font-bold text-emerald-700">Dispatched via WhatsApp + Email</div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={() => setShowNudgeModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold">
                Close
              </button>
              <button
                type="button"
                disabled={sendingNudges || nudgeRows.length === 0}
                onClick={sendAllBatchNudges}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold disabled:opacity-50"
              >
                {sendingNudges ? 'Sending...' : `Send All ${nudgeRows.length} Batch Nudges`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
