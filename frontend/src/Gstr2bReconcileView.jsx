import React from 'react';

export default function Gstr2bReconcileView({
  businesses,
  getGstr2bReconcileData,
  fileInputRef2b,
  handleGstr2bJsonUpload,
  authFetch,
  API_BASE_URL,
  showToast,
  handleSimulateClientRecon,
  handleClearClientSimulation,
  exportFullReconciliationCsv,
  reconcileBizId,
  setReconcileBizId,
  reconcilePeriod,
  setReconcilePeriod,
  setGstr3bBizId,
  setShowGstr3bModal,
  setShowMonthlyDispatchModal,
  loadMonthlySummaries,
  filingSignoffStatus,
  staffRole,
  handleUnlockPeriod,
  handleLockPeriod,
  handleSubmitForSignoff,
  reconcileTab,
  setReconcileTab,
  handleOpenVendorStatement,
  handleNudgeAllMissing,
  activeNudgeTier,
  setActiveNudgeTier,
  nudgedVendors,
  handleNudgeVendor,
  caFirmSettings,
  downloadGstr3bJson,
  requestedBills,
  handleRequestBillFromClient,
  onSwitchToRule37,
  onSwitchToOnboard,
  onSwitchToInward
}) {
  if (businesses.length === 0) {
    return (
      <div className="space-y-lg max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            className="px-3.5 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
            <span>GSTR-2B 2-Way Matcher (Portal vs Books)</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToRule37}
            className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>Rule 37 Tracker (180-Day Aging & Interest)</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto space-y-4 shadow-sm my-8">
          <div className="w-14 h-14 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[32px]">compare_arrows</span>
          </div>
          <h3 className="font-headline-sm text-xl font-bold text-ink-900">No Client Businesses in Live Workspace</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            GSTR-2B 2-way auto-reconciliation compares your client's purchase register against government portal statements. Add a client privately or load practice demo data to test.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={onSwitchToOnboard}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-lg shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">person_add</span>
              <span>＋ Add Client Business</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const reconData = getGstr2bReconcileData();

  return (
    <div className="space-y-lg max-w-7xl mx-auto w-full">
      <input
        type="file"
        ref={fileInputRef2b}
        onChange={handleGstr2bJsonUpload}
        accept=".json"
        className="hidden"
      />

      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          className="px-3.5 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
          <span>GSTR-2B 2-Way Matcher (Portal vs Books)</span>
        </button>
        <button
          type="button"
          onClick={onSwitchToRule37}
          className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">schedule</span>
          <span>Rule 37 Tracker (180-Day Aging & Interest)</span>
        </button>
      </div>

      {/* Header & Controls Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-teal-700 text-2xl">compare_arrows</span>
              <h3 className="font-headline-sm text-lg md:text-xl text-slate-900 font-bold">
                GSTR-2B Two-Way Auto-Reconciler
              </h3>
              <span className="bg-teal-50 text-teal-800 border border-teal-200/90 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider font-mono">
                Sec 16(2)(aa) Guard
              </span>
            </div>
            <p className="text-slate-500 text-xs md:text-sm max-w-3xl leading-relaxed">
              Automated cross-check of your Books inward invoices against official GST portal Form GSTR-2B.
              Prevents illegal ITC claims in GSTR-3B Table 4(A)(5) and sends 1-click WhatsApp follow-ups to non-compliant vendors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef2b.current?.click()}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-md transition-all flex items-center gap-1.5 shadow-2xs"
            >
              <span className="material-symbols-outlined text-[15px] text-teal-700">upload_file</span>
              <span>Upload 2B JSON</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await authFetch(`${API_BASE_URL}/gstr2b/nudge-vendors-batch`, {
                    method: 'POST',
                    body: JSON.stringify({
                      business_id: reconData.selectedBiz?.id,
                      client_name: reconData.selectedBiz?.name,
                      missing_invoices: reconData.inBooksMissingIn2b || []
                    })
                  });
                  if (res.ok) {
                    const data = await res.json();
                    showToast(`Prepared consolidated GSTR-1 nudges for ${data.vendor_count || 0} supplier(s)`, 'success');
                  }
                } catch (e) {
                  showToast(`Batch nudge failed: ${e.message}`, 'error');
                }
              }}
              className="px-3 py-1.5 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-900 font-semibold text-xs rounded-md transition-all flex items-center gap-1.5 shadow-2xs"
              title="Send consolidated missing-invoice notices grouped by supplier"
            >
              <span className="material-symbols-outlined text-[15px] text-amber-700">campaign</span>
              <span>Notify Vendors (Batch)</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const bizId = reconData.selectedBiz?.id || businesses[0]?.id;
                  if (!bizId) return;
                  const res = await authFetch(`${API_BASE_URL}/compliance/gst-offline-json/${bizId}`);
                  if (res.ok) {
                    const data = await res.json();
                    const blob = new Blob([JSON.stringify(data.gst_offline_json, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `GST_Offline_${(reconData.selectedBiz?.name || 'Client').replace(/\s+/g, '_')}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast('Exported GST Portal Offline JSON', 'success');
                  }
                } catch (e) {
                  showToast(`Export failed: ${e.message}`, 'error');
                }
              }}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-md transition-all flex items-center gap-1.5 shadow-2xs"
              title="Download official GST Offline Tool JSON"
            >
              <span className="material-symbols-outlined text-[15px] text-teal-700">download</span>
              <span>GST Offline JSON</span>
            </button>
            <button
              type="button"
              onClick={() => handleSimulateClientRecon(reconData.selectedBiz?.id)}
              className="px-3 py-1.5 bg-teal-50 border border-teal-200 hover:bg-teal-100 text-teal-800 font-semibold text-xs rounded-md transition-all flex items-center gap-1.5 shadow-2xs"
              title="Generate 4 realistic test bills and portal records for this client"
            >
              <span className="material-symbols-outlined text-[15px] text-teal-700">bolt</span>
              <span>⚡ Test Simulation</span>
            </button>
            {(reconData.booksInvoices.length > 0 || reconData.gstr2bInvoices.length > 0) && (
              <button
                type="button"
                onClick={() => handleClearClientSimulation(reconData.selectedBiz?.id)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 font-semibold text-xs rounded-md transition-all flex items-center gap-1"
                title="Reset this client's bills and 2B records back to clean state"
              >
                <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => exportFullReconciliationCsv(reconData)}
              className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white font-semibold text-xs rounded-md transition-all flex items-center gap-1.5 shadow-2xs"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Strip */}
        <div className="pt-3 border-t border-card-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-ui-badge">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
              <label className="text-ui-badge font-bold text-ink-muted uppercase tracking-wider shrink-0">Client:</label>
              <select
                value={reconcileBizId || ''}
                onChange={(e) => setReconcileBizId(Number(e.target.value))}
                className="min-h-[44px] text-ui-body md:text-ui-badge font-semibold border border-card-border rounded-xl px-3 py-2 bg-canvas text-ink-primary focus:outline-none focus:border-brand"
              >
                {businesses.map(b => (
                  <option key={b.id} value={b.id}>{b.name} ({b.gstin})</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
              <label className="text-ui-badge font-bold text-ink-muted uppercase tracking-wider shrink-0">Period:</label>
              <select
                value={reconcilePeriod}
                onChange={(e) => setReconcilePeriod(e.target.value)}
                className="min-h-[44px] text-ui-body md:text-ui-badge font-semibold border border-card-border rounded-xl px-3 py-2 bg-canvas text-ink-primary focus:outline-none focus:border-brand"
              >
                <option value="072026">July 2026 (072026) - Current</option>
                <option value="062026">June 2026 (062026)</option>
                <option value="052026">May 2026 (052026)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setGstr3bBizId(reconcileBizId);
                setShowGstr3bModal(true);
              }}
              className="min-h-[44px] px-3.5 py-2 bg-brand hover:bg-brand-hover text-white rounded-xl text-ui-badge font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
              title="Generate official GSTR-3B Table 4 ITC Auto-Fill"
            >
              <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
              <span>GSTR-3B Table 4</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMonthlyDispatchModal(true);
                loadMonthlySummaries();
              }}
              className="min-h-[44px] px-3.5 py-2 bg-whatsapp hover:bg-whatsapp-hover text-white rounded-xl text-ui-badge font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
              title="1-Click WhatsApp 15th-of-the-month client audit hisab dispatch"
            >
              <span className="material-symbols-outlined text-[18px]">send_to_mobile</span>
              <span>15th Audit Dispatch</span>
            </button>

            <div className="text-ui-badge text-ink-muted flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-status-safe inline-block"></span>
              Accuracy: <span className="font-bold font-mono-num text-ink-primary">{reconData.summary.reconciliation_percentage}%</span>
            </div>

            {(() => {
              const lockKey = `${reconcileBizId}_${reconcilePeriod}`;
              const signoff = filingSignoffStatus[lockKey] || { is_locked: false, status: 'in_progress' };

              if (signoff.is_locked) {
                return (
                  <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 text-emerald-900 px-2.5 py-1 rounded-md text-xs font-semibold shadow-2xs">
                    <span className="material-symbols-outlined text-[15px] text-emerald-700">lock</span>
                    <span>🔒 Signed Off by {signoff.signed_by || 'Partner CA'}</span>
                    {staffRole === 'partner_ca' && (
                      <button
                        type="button"
                        onClick={() => handleUnlockPeriod(reconcileBizId, reconcilePeriod)}
                        className="ml-1 text-[11px] underline text-emerald-800 hover:text-emerald-950 font-bold"
                        title="Unlock period for revisions"
                      >
                        Unlock
                      </button>
                    )}
                  </div>
                );
              }

              if (signoff.status === 'pending_partner_review') {
                return (
                  <div className="flex items-center gap-1.5">
                    <span className="bg-amber-100 border border-amber-300 text-amber-900 px-2.5 py-1 rounded-md text-[11px] font-bold">
                      ⏳ Submitted for Partner Sign-Off
                    </span>
                    {staffRole === 'partner_ca' && (
                      <button
                        type="button"
                        onClick={() => handleLockPeriod(reconcileBizId, reconcilePeriod)}
                        className="px-2.5 py-1 bg-teal-800 hover:bg-teal-900 text-white rounded text-xs font-bold flex items-center gap-1 shadow-xs transition-all"
                      >
                        <span className="material-symbols-outlined text-[14px]">gavel</span>
                        <span>Approve & Lock</span>
                      </button>
                    )}
                  </div>
                );
              }

              return staffRole === 'partner_ca' ? (
                <button
                  type="button"
                  onClick={() => handleLockPeriod(reconcileBizId, reconcilePeriod)}
                  className="px-2.5 py-1 bg-teal-800 hover:bg-teal-900 text-white rounded text-xs font-bold flex items-center gap-1 shadow-xs transition-all active:scale-95"
                  title="Sign off reconciliation and lock filing period"
                >
                  <span className="material-symbols-outlined text-[14px]">verified_user</span>
                  <span>⚖️ Partner Sign-Off & Lock</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmitForSignoff(reconcileBizId, reconcilePeriod)}
                  className="px-2.5 py-1 bg-indigo-700 hover:bg-indigo-800 text-white rounded text-xs font-bold flex items-center gap-1 shadow-xs transition-all active:scale-95"
                  title="Submit reconciled vouchers to Senior Partner for final audit sign-off"
                >
                  <span className="material-symbols-outlined text-[14px]">send</span>
                  <span>📤 Submit to Partner</span>
                </button>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Statutory Caution Alert */}
      <div className="bg-amber-50/80 border border-amber-300/80 p-3.5 rounded-lg text-amber-950 text-xs flex items-start gap-2.5 shadow-2xs">
        <span className="material-symbols-outlined text-amber-600 text-[18px] shrink-0 mt-0.5">gavel</span>
        <div>
          <p className="font-bold text-slate-900">
            Statutory Mandate: Section 16(2)(aa) of CGST Act 2017 & Rule 36(4)
          </p>
          <p className="text-[11px] mt-0.5 text-amber-950/80 leading-relaxed">
            Input Tax Credit can <strong>ONLY</strong> be claimed in GSTR-3B Table 4(A)(5) if the invoice is communicated in Form GSTR-2B.
            Invoices present in your Books but missing in GSTR-2B must NOT be claimed — doing so triggers auto-scrutiny notices (Form DRC-01B) with mandatory 18% p.a. interest.
          </p>
        </div>
      </div>

      {reconData.selectedBiz && reconData.summary.books_count === 0 && reconData.summary.gstr2b_count === 0 && (
        <div className="bg-gradient-to-r from-teal-50 via-slate-50 to-amber-50/60 border-2 border-teal-200/90 rounded-xl p-5 shadow-xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 uppercase tracking-wider">
                  Clean Client Workspace
                </span>
                <h4 className="text-sm font-bold text-ink-900">
                  {reconData.selectedBiz.name} ({reconData.selectedBiz.gstin || 'GST Unregistered'}) is ready for reconciliation
                </h4>
              </div>
              <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                This client currently has 0 purchase invoices in Books and 0 GST portal 2B records. In daily operations, bills arrive automatically via client WhatsApp photos (or Inward Queue), and GSTR-2B is pulled from the GST portal.
                <br className="hidden sm:inline" />
                Want to test the 4-bucket AI matching algorithm, Section 16(2)(aa) flags, and WhatsApp chasers on this client right now?
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSimulateClientRecon(reconData.selectedBiz.id)}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-sm">bolt</span>
                ⚡ 1-Click Test Simulation
              </button>
              <button
                type="button"
                onClick={() => fileInputRef2b.current?.click()}
                className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-ink-900 font-semibold text-xs rounded-lg shadow-xs flex items-center gap-1.5 transition-all"
              >
                <span className="material-symbols-outlined text-sm text-teal-700">upload_file</span>
                Upload Portal JSON
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5-Card Bento Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between hover:shadow-xs transition-shadow">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Books Inward ITC</span>
          <div className="my-1.5">
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900">₹{reconData.summary.books_itc.toLocaleString('en-IN')}</div>
            <span className="text-[11px] text-slate-500">{reconData.summary.books_count} invoices recorded</span>
          </div>
          <span className="text-[10px] text-slate-400 font-medium">From WhatsApp bills</span>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between hover:shadow-xs transition-shadow">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Portal GSTR-2B ITC</span>
          <div className="my-1.5">
            <div className="text-xl font-bold font-mono tabular-nums text-teal-800">₹{reconData.summary.gstr2b_itc.toLocaleString('en-IN')}</div>
            <span className="text-[11px] text-slate-500">{reconData.summary.gstr2b_count} records on portal</span>
          </div>
          <span className="text-[10px] text-teal-700 font-medium">Official GST portal data</span>
        </div>

        <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">100% Matched ITC</span>
            <span className="material-symbols-outlined text-emerald-600 text-[16px]">verified</span>
          </div>
          <div className="my-1.5">
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-900">₹{reconData.summary.matched_itc.toLocaleString('en-IN')}</div>
            <span className="text-[11px] text-emerald-700">{reconData.summary.matched_count} verified invoices</span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700">✓ Safe for GSTR-3B 4(A)(5)</span>
        </div>

        <div className="bg-rose-50/60 border border-rose-200 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800">Missing in 2B (At-Risk)</span>
            <span className="material-symbols-outlined text-rose-600 text-[16px]">warning</span>
          </div>
          <div className="my-1.5">
            <div className="text-xl font-bold font-mono tabular-nums text-rose-900">₹{reconData.summary.at_risk_itc.toLocaleString('en-IN')}</div>
            <span className="text-[11px] text-rose-700">{reconData.summary.missing_in_2b_count} delinquent vendors</span>
          </div>
          <span className="text-[10px] font-bold text-rose-700">⚠️ Hold Claim · Follow up</span>
        </div>

        <div className="bg-sky-50/60 border border-sky-200 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-800">Missing in Books</span>
            <span className="material-symbols-outlined text-sky-600 text-[16px]">receipt_long</span>
          </div>
          <div className="my-1.5">
            <div className="text-xl font-bold font-mono tabular-nums text-sky-900">₹{reconData.summary.uncaptured_itc.toLocaleString('en-IN')}</div>
            <span className="text-[11px] text-sky-700">{reconData.summary.missing_in_books_count} unclaimed on portal</span>
          </div>
          <span className="text-[10px] font-bold text-sky-700">📸 Request receipt from client</span>
        </div>
      </div>

      {/* Interactive Tabs Section */}
      <div className="bg-card border border-card-border rounded-2xl shadow-xs overflow-hidden">
        <div className="border-b border-card-border flex items-center overflow-x-auto bg-canvas px-3 py-2 gap-2">
          <button
            type="button"
            onClick={() => setReconcileTab('missing_in_2b')}
            className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap border ${
              reconcileTab === 'missing_in_2b'
                ? 'bg-status-fraud-bg text-status-fraud border-status-fraud-border shadow-xs'
                : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>Missing in 2B</span>
            <span className="px-2 py-0.5 rounded-full text-ui-badge font-mono-num font-bold bg-card border border-card-border">
              {reconData.inBooksMissingIn2b.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setReconcileTab('matched')}
            className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap border ${
              reconcileTab === 'matched'
                ? 'bg-status-safe-bg text-status-safe border-status-safe-border shadow-xs'
                : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>Matched</span>
            <span className="px-2 py-0.5 rounded-full text-ui-badge font-mono-num font-bold bg-card border border-card-border">
              {reconData.matched.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setReconcileTab('missing_in_books')}
            className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap border ${
              reconcileTab === 'missing_in_books'
                ? 'bg-status-info-bg text-status-info border-status-info-border shadow-xs'
                : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">help</span>
            <span>Missing in Books</span>
            <span className="px-2 py-0.5 rounded-full text-ui-badge font-mono-num font-bold bg-card border border-card-border">
              {reconData.in2bMissingInBooks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setReconcileTab('mismatch_value')}
            className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap border ${
              reconcileTab === 'mismatch_value'
                ? 'bg-status-warn-bg text-status-warn border-status-warn-border shadow-xs'
                : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">difference</span>
            <span>Mismatches</span>
            <span className="px-2 py-0.5 rounded-full text-ui-badge font-mono-num font-bold bg-card border border-card-border">
              {reconData.mismatchValue.length}
            </span>
          </button>
        </div>

        {/* TAB 1: MISSING IN GSTR-2B */}
        {reconcileTab === 'missing_in_2b' && (
          <div className="p-md space-y-md">
            <div className="bg-gradient-to-r from-rose-50 via-slate-50 to-amber-50/70 border border-rose-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-rose-600 text-lg">outgoing_mail</span>
                    <h4 className="font-bold text-rose-950 text-sm">
                      Delinquent Vendor Follow-Up Desk & Escalation Queue
                    </h4>
                    <span className="bg-rose-100 text-rose-900 text-[10px] font-black px-2 py-0.5 rounded border border-rose-300 uppercase">
                      Section 16(4) Guard
                    </span>
                  </div>
                  <p className="text-xs text-rose-800 mt-1 max-w-2xl leading-relaxed">
                    Suppliers who issued tax invoices but failed to upload them into GSTR-1. Select escalation level or generate official CA letterhead statements to recover blocked credit.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {reconData.inBooksMissingIn2b.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenVendorStatement(reconData.inBooksMissingIn2b, reconData.selectedBiz.name)}
                        className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs rounded transition-all shadow-xs flex items-center gap-1.5 active:scale-95"
                        title="Generate printable CA firm reconciliation statement for all delinquent vendors"
                      >
                        <span className="material-symbols-outlined text-sm text-teal-700">description</span>
                        <span>Consolidated Statement</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNudgeAllMissing(reconData.inBooksMissingIn2b, reconData.selectedBiz.name, activeNudgeTier)}
                        className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs rounded transition-all whitespace-nowrap shadow-xs flex items-center gap-1.5 active:scale-95"
                        title="Dispatch automated WhatsApp notices to all delinquent vendors at current escalation tier"
                      >
                        <span className="material-symbols-outlined text-sm">send</span>
                        <span>Nudge All Vendors ({activeNudgeTier === 'level_1_gentle' ? 'L1' : (activeNudgeTier === 'level_3_escalation' ? 'L3' : 'L2')})</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-rose-200/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide mr-1">Chasing Tier:</span>
                  <button
                    type="button"
                    onClick={() => setActiveNudgeTier('level_1_gentle')}
                    className={`px-2.5 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${
                      activeNudgeTier === 'level_1_gentle'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                    <span>Level 1: Courtesy Reminder (T-6 Days)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNudgeTier('level_2_urgent')}
                    className={`px-2.5 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${
                      activeNudgeTier === 'level_2_urgent'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-300"></span>
                    <span>Level 2: Urgent 48h Warning (T-2 Days)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNudgeTier('level_3_escalation')}
                    className={`px-2.5 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${
                      activeNudgeTier === 'level_3_escalation'
                        ? 'bg-rose-800 text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-rose-400"></span>
                    <span>Level 3: Legal Notice & Payment Hold</span>
                  </button>
                </div>

                <span className="text-[11px] text-slate-500 font-mono">
                  Cut-off: 11th August 2026 (GSTR-1)
                </span>
              </div>
            </div>

            {reconData.inBooksMissingIn2b.length === 0 ? (
              <div className="p-xl text-center">
                <span className="material-symbols-outlined text-moss-500 text-5xl mb-xs">verified</span>
                <h4 className="font-bold text-ink-900">Zero At-Risk Invoices</h4>
                <p className="text-xs text-slate-500 mt-1">Every invoice recorded in your Books is corroborated on the GST portal!</p>
              </div>
            ) : (
              <>
                <div className="md:hidden space-y-3">
                  {reconData.inBooksMissingIn2b.map((item, idx) => {
                    const key = `${item.supplier_gstin}_${item.invoice_number}`;
                    const nudgeRecord = nudgedVendors[key];
                    const isNudged = !!nudgeRecord;

                    return (
                      <div key={idx} className="p-4 rounded-xl border border-status-fraud-border bg-canvas space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-ui-body text-ink-primary truncate">{item.supplier_name}</div>
                            <div className="text-ui-badge font-mono-num text-ink-muted">
                              {item.invoice_number} • {item.invoice_date}
                            </div>
                            <div className="text-ui-badge font-mono-num text-ink-muted">{item.supplier_gstin}</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-ui-badge font-bold bg-status-fraud-bg text-status-fraud border border-status-fraud-border shrink-0">
                            Blocked 16(2)(aa)
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                          <div>
                            <span className="text-ink-muted block">Taxable</span>
                            <span className="font-mono-num font-semibold text-ink-primary">
                              ₹{Number(item.taxable_amount || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-ink-muted block">ITC At Risk</span>
                            <span className="font-mono-num font-bold text-status-fraud">
                              ₹{Number(item.at_risk_itc || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {isNudged ? (
                            <span className="min-h-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 bg-status-safe-bg text-status-safe border border-status-safe-border rounded-xl text-ui-badge font-bold">
                              <span className="material-symbols-outlined text-[16px]">done_all</span>
                              <span>{nudgeRecord.level === 'level_3_escalation' ? 'L3 Sent' : (nudgeRecord.level === 'level_1_gentle' ? 'L1 Sent' : 'L2 Sent')}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleNudgeVendor(item, reconData.selectedBiz.name, activeNudgeTier)}
                              className="min-h-[44px] px-3 py-2 bg-whatsapp hover:bg-whatsapp-hover text-white font-bold rounded-xl text-ui-badge inline-flex items-center justify-center gap-1.5"
                            >
                              <span className="material-symbols-outlined text-[16px]">chat</span>
                              <span>Nudge WA</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenVendorStatement(item, reconData.selectedBiz.name)}
                            className="min-h-[44px] px-3 py-2 bg-card border border-card-border hover:bg-card-muted text-ink-primary rounded-xl text-ui-badge font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[16px] text-brand">description</span>
                            <span>Statement</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">Supplier Details</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md">Invoice Date</th>
                        <th className="p-md text-right">Taxable Value</th>
                        <th className="p-md text-right text-rose-800">ITC At Risk</th>
                        <th className="p-md">Section 16(2)(aa) Status</th>
                        <th className="p-md text-center">Chasing & Statement Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reconData.inBooksMissingIn2b.map((item, idx) => {
                        const key = `${item.supplier_gstin}_${item.invoice_number}`;
                        const nudgeRecord = nudgedVendors[key];
                        const isNudged = !!nudgeRecord;

                        return (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="p-md">
                              <div className="font-bold text-ink-900">{item.supplier_name}</div>
                              <div className="text-[11px] font-mono text-slate-500">{item.supplier_gstin}</div>
                            </td>
                            <td className="p-md font-mono font-bold text-ink-900">{item.invoice_number}</td>
                            <td className="p-md text-slate-600">{item.invoice_date}</td>
                            <td className="p-md text-right font-medium text-slate-700">
                              ₹{Number(item.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-right font-bold text-rose-700">
                              ₹{Number(item.at_risk_itc || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                                BLOCKED U/S 16(2)(aa)
                              </span>
                            </td>
                            <td className="p-md text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                {isNudged ? (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-moss-100 text-moss-800 border border-moss-300 rounded text-[11px] font-bold"
                                    title={`Dispatched at ${nudgeRecord.sent_at || 'earlier'}`}
                                  >
                                    <span className="material-symbols-outlined text-xs">done_all</span>
                                    <span>{nudgeRecord.level === 'level_3_escalation' ? 'L3 Legal Sent' : (nudgeRecord.level === 'level_1_gentle' ? 'L1 Sent' : 'L2 Sent')}</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleNudgeVendor(item, reconData.selectedBiz.name, activeNudgeTier)}
                                    className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded text-xs transition-all shadow-xs inline-flex items-center gap-1 active:scale-95"
                                    title={`Dispatch ${activeNudgeTier} notice over WhatsApp`}
                                  >
                                    <span className="material-symbols-outlined text-xs">chat</span>
                                    <span>Nudge on WhatsApp</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenVendorStatement(item, reconData.selectedBiz.name)}
                                  className="px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded text-xs font-semibold shadow-xs flex items-center gap-1"
                                  title="View / Print legal reconciliation statement for this vendor"
                                >
                                  <span className="material-symbols-outlined text-[13px] text-teal-700">description</span>
                                  <span>Statement</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="p-md bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px] flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-teal-700">visibility</span>
                  Active Template Preview ({activeNudgeTier === 'level_1_gentle' ? 'Level 1: Courtesy Reminder' : (activeNudgeTier === 'level_3_escalation' ? 'Level 3: Statutory Legal Notice' : 'Level 2: Urgent 48h Notice')}):
                </span>
                <span className="text-[10px] text-slate-500 font-medium">Auto-formatted for WhatsApp Delivery</span>
              </div>
              <p className="font-mono text-slate-800 text-[11px] bg-white p-sm border border-slate-200 rounded leading-relaxed whitespace-pre-line">
                {activeNudgeTier === 'level_1_gentle' && (
                  `🔔 *GST Compliance Courtesy Reminder*\nDear Accounts Team at [Vendor Name],\nOur client *${reconData.selectedBiz.name}* has recorded your tax purchase invoice(s) in books for July 2026. 📅 *Kindly ensure this invoice is uploaded in your GSTR-1 before the 11th cut-off* so Input Tax Credit is communicated in Form GSTR-2B under CGST Act Section 16(2)(aa).\n— Accounts Desk, ${caFirmSettings.firm_name || 'Shah & Associates, CAs'} (via BillGuru AI)`
                )}
                {activeNudgeTier === 'level_2_urgent' && (
                  `🚨 *URGENT: GSTR-1 Filing Notice (Section 16(2)(aa) Alert)*\nDear Accounts Team at [Vendor Name],\nInvoice #[Invoice] is *MISSING* from official GSTR-2B records for client *${reconData.selectedBiz.name}*. ⚠️ *Action Required within 48 Hours:* If not uploaded by 11th, our client cannot claim ITC, triggering automated scrutiny demand notices (Form DRC-01B) with 18% p.a. interest.\n— Tax Desk, ${caFirmSettings.firm_name || 'Shah & Associates, CAs'} (via BillGuru AI)`
                )}
                {activeNudgeTier === 'level_3_escalation' && (
                  `⚖️ *STATUTORY LEGAL NOTICE: ITC Default & Payment Withholding Advisory*\nTo: Senior Accounts Desk, [Vendor Name] (GSTIN: [GSTIN])\nRef: Section 16(4) & Rule 88D Compliance for Client: *${reconData.selectedBiz.name}*\nAs of today, your invoices remain *UNFILED* in GSTR-1, causing direct monetary loss under Section 16(4). 🛑 *NOTICE:* Our firm has officially advised *${reconData.selectedBiz.name}* to **WITHHOLD the GST component and future disbursements** until GSTR-1 filing ARN proof is furnished.\n— Office of Senior Partner, ${caFirmSettings.firm_name || 'Shah & Associates, CAs'}`
                )}
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: 100% MATCHED */}
        {reconcileTab === 'matched' && (
          <div className="p-md space-y-md">
            <div className="bg-moss-50/60 border border-moss-200 rounded p-md flex items-center justify-between">
              <div>
                <h4 className="font-bold text-moss-950 text-sm flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-moss-600 text-base">verified</span>
                  Corroborated Inward ITC (Ready for GSTR-3B Table 4(A)(5))
                </h4>
                <p className="text-xs text-moss-800 mt-0.5">
                  These invoices are confirmed in your Books and fully reflected on the GST Portal GSTR-2B.
                  These satisfy all 4 conditions of Section 16(2) and are 100% safe to claim.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadGstr3bJson()}
                className="px-md py-sm bg-moss-700 hover:bg-moss-800 text-white font-bold text-xs rounded transition-all whitespace-nowrap shadow-xs flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">download</span>
                Download GSTR-3B JSON
              </button>
            </div>

            {reconData.matched.length === 0 ? (
              <div className="p-xl text-center">
                <span className="material-symbols-outlined text-slate-400 text-5xl mb-xs">info</span>
                <h4 className="font-bold text-ink-900">No Invoices Matched Yet</h4>
                <p className="text-xs text-slate-500 mt-1">Upload a GSTR-2B JSON file or load the sample file to see auto-reconciliation.</p>
              </div>
            ) : (
              <>
                <div className="md:hidden space-y-3">
                  {reconData.matched.map((m, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-status-safe-border bg-canvas space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-ui-body text-ink-primary truncate">{m.book_invoice.vendor_name}</div>
                          <div className="text-ui-badge font-mono-num text-ink-muted">
                            {m.book_invoice.invoice_number} • {m.book_invoice.invoice_date}
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-ui-badge font-bold bg-status-safe-bg text-status-safe border border-status-safe-border shrink-0">
                          100% Matched
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                        <div>
                          <span className="text-ink-muted block">Eligible ITC</span>
                          <span className="font-mono-num font-bold text-status-safe">
                            ₹{m.eligible_itc.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-ink-muted block">Variance</span>
                          <span className="font-mono-num font-bold text-status-safe">₹0.00</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">Supplier</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md">Date</th>
                        <th className="p-md text-right">Books Tax</th>
                        <th className="p-md text-right">Portal 2B Tax</th>
                        <th className="p-md text-center">Variance</th>
                        <th className="p-md">Statutory Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reconData.matched.map((m, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                          <td className="p-md">
                            <div className="font-bold text-ink-900">{m.book_invoice.vendor_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{m.book_invoice.vendor_gstin}</div>
                          </td>
                          <td className="p-md font-mono font-bold text-ink-900">{m.book_invoice.invoice_number}</td>
                          <td className="p-md text-slate-600">{m.book_invoice.invoice_date}</td>
                          <td className="p-md text-right font-medium text-slate-700">
                            ₹{m.eligible_itc.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-md text-right font-bold text-teal-800">
                            ₹{m.eligible_itc.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-md text-center font-mono font-bold text-moss-700">₹0.00</td>
                          <td className="p-md">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-moss-100 text-moss-800 border border-moss-300">
                              <span className="material-symbols-outlined text-[12px]">check</span>
                              Table 4(A)(5) Eligible
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: MISSING IN BOOKS */}
        {reconcileTab === 'missing_in_books' && (
          <div className="p-md space-y-md">
            <div className="bg-blue-50/60 border border-blue-200 rounded p-md">
              <h4 className="font-bold text-blue-950 text-sm flex items-center gap-1.5">
                <span className="material-symbols-outlined text-blue-600 text-base">receipt_long</span>
                Portal Invoices Missing in Client's Books (Unclaimed ITC)
              </h4>
              <p className="text-xs text-blue-800 mt-0.5">
                Suppliers filed these invoices in their GSTR-1 with your client's GSTIN, but the client never snapped or forwarded the receipt.
                Prompt the client on WhatsApp to locate and photograph the physical bill.
              </p>
            </div>

            {reconData.in2bMissingInBooks.length === 0 ? (
              <div className="p-xl text-center">
                <span className="material-symbols-outlined text-moss-500 text-5xl mb-xs">task_alt</span>
                <h4 className="font-bold text-ink-900">All Portal Invoices Booked</h4>
                <p className="text-xs text-slate-500 mt-1">Every invoice on GSTR-2B has already been captured into Books.</p>
              </div>
            ) : (
              <>
                <div className="md:hidden space-y-3">
                  {reconData.in2bMissingInBooks.map((item, idx) => {
                    const key = `${item.supplier_gstin}_${item.invoice_number}`;
                    const isRequested = !!requestedBills[key];
                    return (
                      <div key={idx} className="p-4 rounded-xl border border-status-info-border bg-canvas space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-ui-body text-ink-primary truncate">{item.supplier_name}</div>
                            <div className="text-ui-badge font-mono-num text-ink-muted">
                              {item.invoice_number} • {item.invoice_date}
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-ui-badge font-bold bg-status-info-bg text-status-info border border-status-info-border shrink-0">
                            Unclaimed ITC
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                          <div>
                            <span className="text-ink-muted block">Taxable</span>
                            <span className="font-mono-num font-semibold text-ink-primary">
                              ₹{Number(item.taxable_value || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-ink-muted block">Unclaimed ITC</span>
                            <span className="font-mono-num font-bold text-status-info">
                              ₹{Number(item.uncaptured_itc || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                        {isRequested ? (
                          <span className="w-full min-h-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 bg-status-info-bg text-status-info border border-status-info-border rounded-xl text-ui-badge font-bold">
                            <span className="material-symbols-outlined text-[16px]">check</span> Prompt Sent
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRequestBillFromClient(item, reconData.selectedBiz.name)}
                            className="w-full min-h-[44px] px-3 py-2 bg-brand hover:bg-brand-hover text-white font-bold rounded-xl text-ui-badge inline-flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[16px]">add_a_photo</span>
                            <span>Request Bill on WhatsApp</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">Supplier</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md">Date</th>
                        <th className="p-md text-right">Taxable Value</th>
                        <th className="p-md text-right text-blue-800">Unclaimed ITC</th>
                        <th className="p-md text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reconData.in2bMissingInBooks.map((item, idx) => {
                        const key = `${item.supplier_gstin}_${item.invoice_number}`;
                        const isRequested = !!requestedBills[key];

                        return (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="p-md">
                              <div className="font-bold text-ink-900">{item.supplier_name}</div>
                              <div className="text-[11px] font-mono text-slate-500">{item.supplier_gstin}</div>
                            </td>
                            <td className="p-md font-mono font-bold text-ink-900">{item.invoice_number}</td>
                            <td className="p-md text-slate-600">{item.invoice_date}</td>
                            <td className="p-md text-right font-medium text-slate-700">
                              ₹{Number(item.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-right font-bold text-blue-700">
                              ₹{Number(item.uncaptured_itc || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-center">
                              {isRequested ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-800 border border-blue-300 rounded text-xs font-bold">
                                  <span className="material-symbols-outlined text-xs">check</span>
                                  Prompt Sent
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRequestBillFromClient(item, reconData.selectedBiz.name)}
                                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-xs transition-all shadow-xs inline-flex items-center gap-1"
                                >
                                  <span className="material-symbols-outlined text-xs">add_a_photo</span>
                                  Request Bill on WhatsApp
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: VALUE MISMATCHES */}
        {reconcileTab === 'mismatch_value' && (
          <div className="p-md space-y-md">
            <div className="bg-amber-50/60 border border-amber-200 rounded p-md">
              <h4 className="font-bold text-amber-950 text-sm flex items-center gap-1.5">
                <span className="material-symbols-outlined text-amber-600 text-base">difference</span>
                Amount / Tax Slab Variances
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                Invoices where the invoice number matches, but the tax or taxable amount entered in Books differs from the amount filed by the vendor in GSTR-1.
              </p>
            </div>

            {reconData.mismatchValue.length === 0 ? (
              <div className="p-xl text-center">
                <span className="material-symbols-outlined text-moss-500 text-5xl mb-xs">done_all</span>
                <h4 className="font-bold text-ink-900">Zero Value Discrepancies</h4>
                <p className="text-xs text-slate-500 mt-1">All matched invoices have exact tax figures matching between Books and GSTR-2B.</p>
              </div>
            ) : (
              <>
                <div className="md:hidden space-y-3">
                  {reconData.mismatchValue.map((item, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-status-warn-border bg-canvas space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-ui-body text-ink-primary truncate">{item.book_invoice.vendor_name}</div>
                          <div className="text-ui-badge font-mono-num text-ink-muted">{item.book_invoice.invoice_number}</div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-ui-badge font-bold font-mono-num bg-status-fraud-bg text-status-fraud border border-status-fraud-border shrink-0">
                          Diff: ₹{Number(item.taxDiff).toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                        <div>
                          <span className="text-ink-muted block">Books Tax</span>
                          <span className="font-mono-num font-semibold text-ink-primary">₹{Number(item.bookTax).toFixed(2)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-ink-muted block">Portal 2B Tax</span>
                          <span className="font-mono-num font-semibold text-ink-primary">₹{Number(item.gTax).toFixed(2)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onSwitchToInward}
                        className="w-full min-h-[44px] px-3 py-2 bg-brand hover:bg-brand-hover text-white font-bold rounded-xl text-ui-badge transition-all"
                      >
                        Edit in Review Queue
                      </button>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">Supplier</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md text-right">Books Tax</th>
                        <th className="p-md text-right">Portal 2B Tax</th>
                        <th className="p-md text-right text-rose-700">Variance</th>
                        <th className="p-md text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reconData.mismatchValue.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                          <td className="p-md">
                            <div className="font-bold text-ink-900">{item.book_invoice.vendor_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{item.book_invoice.vendor_gstin}</div>
                          </td>
                          <td className="p-md font-mono font-bold text-ink-900">{item.book_invoice.invoice_number}</td>
                          <td className="p-md text-right font-medium text-slate-700">
                            ₹{Number(item.bookTax).toFixed(2)}
                          </td>
                          <td className="p-md text-right font-medium text-slate-700">
                            ₹{Number(item.gTax).toFixed(2)}
                          </td>
                          <td className="p-md text-right font-bold text-rose-700">
                            ₹{Number(item.taxDiff).toFixed(2)}
                          </td>
                          <td className="p-md text-center">
                            <button
                              type="button"
                              onClick={onSwitchToInward}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-black text-white font-semibold rounded text-xs transition-all shadow-xs"
                            >
                              Edit in Review Queue
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
