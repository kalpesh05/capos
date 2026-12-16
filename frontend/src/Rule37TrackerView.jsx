import React from 'react';

export default function Rule37TrackerView({
  businesses,
  rule37BizId,
  setRule37BizId,
  statutoryAgingMode,
  setStatutoryAgingMode,
  getRule37Data,
  getSection43bhData,
  rule37Reminded,
  section43bhReminded,
  handleExportRule37Csv,
  handleExportForm3cdCsv,
  handleSimulateClientRecon,
  handleRule37Remind,
  handleSection43bhRemind,
  handleMarkInvoicePaid,
  onSwitchToGstr2b,
  onSwitchToOnboard
}) {
  if (businesses.length === 0) {
    return (
      <div className="space-y-lg max-w-7xl mx-auto w-full">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={onSwitchToGstr2b}
            className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
            <span>GSTR-2B 2-Way Matcher (Portal vs Books)</span>
          </button>
          <button
            type="button"
            onClick={() => setStatutoryAgingMode('rule37')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all ${
              statutoryAgingMode === 'rule37' ? 'bg-rose-700 text-white' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>Rule 37 Tracker (180-Day GST Clock)</span>
          </button>
          <button
            type="button"
            onClick={() => setStatutoryAgingMode('section43bh')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all ${
              statutoryAgingMode === 'section43bh' ? 'bg-indigo-700 text-white' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">gavel</span>
            <span>Section 43B(h) MSME (45-Day Tax Clock)</span>
            <span className="bg-amber-400 text-slate-900 text-[10px] font-extrabold px-1.5 py-0.2 rounded uppercase">New</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto space-y-4 shadow-sm my-8">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[32px]">schedule</span>
          </div>
          <h3 className="font-headline-sm text-xl font-bold text-ink-900">No Client Businesses in Live Workspace</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Under GST Rule 37 & Income Tax Section 43B(h), vendor unpaid invoices past 180 or 45 days require tax reversals or disallowance with heavy penalties. Add a client business or load practice demo data to explore.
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

  const rule37Data = getRule37Data();
  const section43bhData = getSection43bhData();
  const { records = [], summary = {} } = rule37Data || {};
  const selectedBiz = rule37Data.selectedBiz || section43bhData.selectedBiz;

  return (
    <div className="space-y-lg max-w-7xl mx-auto w-full">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={onSwitchToGstr2b}
          className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
          <span>GSTR-2B 2-Way Matcher (Portal vs Books)</span>
        </button>
        <button
          type="button"
          onClick={() => setStatutoryAgingMode('rule37')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all ${
            statutoryAgingMode === 'rule37' ? 'bg-rose-700 text-white' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">schedule</span>
          <span>Rule 37 Tracker (180-Day GST Clock)</span>
        </button>
        <button
          type="button"
          onClick={() => setStatutoryAgingMode('section43bh')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all ${
            statutoryAgingMode === 'section43bh' ? 'bg-indigo-700 text-white' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">gavel</span>
          <span>Section 43B(h) MSME (45-Day Tax Clock)</span>
          <span className="bg-amber-400 text-slate-900 text-[10px] font-extrabold px-1.5 py-0.2 rounded uppercase">New</span>
        </button>
      </div>

      {statutoryAgingMode === 'rule37' ? (
        <>
          <div className="bg-white border border-slate-200 rounded p-lg shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-md">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="material-symbols-outlined text-rose-700 text-2xl">schedule</span>
                  <h3 className="font-headline-md text-headline-sm md:text-headline-md text-ink-900 font-bold">
                    180-Day Rule 37 Payment & ITC Aging Desk
                  </h3>
                  <span className="bg-rose-100 text-rose-800 text-xs font-semibold px-2.5 py-0.5 rounded uppercase tracking-wider">
                    Sec 16(2) Proviso 2
                  </span>
                </div>
                <p className="text-on-surface-variant text-body-md max-w-3xl">
                  Under CGST Rule 37, Input Tax Credit availed must be reversed in GSTR-3B Table 4(B)(2) if supplier invoices remain unpaid beyond 180 days, with mandatory 18% p.a. interest under Section 50.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={() => handleExportRule37Csv(selectedBiz, records, summary)}
                  className="px-md py-sm bg-rose-50 border border-rose-300 hover:bg-rose-100 text-rose-800 font-semibold text-sm rounded transition-all flex items-center gap-1.5 shadow-xs"
                  title="Download complete Rule 37 180-Day ITC reversal schedule for GSTR-3B Table 4(B)(2) working papers"
                >
                  <span className="material-symbols-outlined text-sm text-rose-700">download</span>
                  <span>📥 Export Rule 37 Schedule (CSV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateClientRecon(selectedBiz?.id)}
                  className="px-md py-sm bg-teal-50 border border-teal-300 hover:bg-teal-100 text-teal-800 font-semibold text-sm rounded transition-all flex items-center gap-1.5 shadow-xs"
                  title="Generate test purchase bills with 180-day aging data"
                >
                  <span className="material-symbols-outlined text-sm text-teal-700">bolt</span>
                  ⚡ Simulate Aging Test
                </button>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded px-3 py-1.5 text-xs">
                  <span className="text-slate-500 font-medium">Aging As On:</span>
                  <span className="font-bold text-ink-900">28 July 2026</span>
                </div>
              </div>
            </div>

            <div className="pt-md border-t border-slate-100 flex flex-wrap items-center justify-between gap-md">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Client Business:</label>
                <select
                  value={rule37BizId || ''}
                  onChange={(e) => setRule37BizId(Number(e.target.value))}
                  className="text-sm font-semibold border border-slate-300 rounded px-3 py-1.5 bg-slate-50 text-ink-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                >
                  {businesses.map(b => (
                    <option key={b.id} value={b.id}>{b.name} ({b.gstin})</option>
                  ))}
                </select>
              </div>

              <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block animate-pulse"></span>
                Rule 37 Monitor Active: <span className="font-bold text-ink-900">{records.length} unpaid vouchers</span>
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border-l-4 border-amber-500 p-md rounded-r text-amber-900 text-sm flex items-start gap-3 shadow-xs">
            <span className="material-symbols-outlined text-amber-600 mt-0.5">gavel</span>
            <div>
              <p className="font-bold text-ink-900">
                Statutory Mandate: Second Proviso to Section 16(2) & Rule 37 CGST Rules
              </p>
              <p className="text-xs mt-0.5 text-amber-950/80 leading-relaxed">
                Where a recipient fails to pay to the supplier the amount towards the value of supply along with tax within <strong>180 days</strong> from the date of issue of invoice, an amount equal to the ITC availed shall be added to the output tax liability in GSTR-3B Table 4(B)(2) with <strong>18% interest</strong>. Once paid, the credit can be re-availed without any time bar.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-md">
            <div className="bg-white border border-slate-200 rounded p-md shadow-xs flex flex-col justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Unpaid ITC</span>
              <div className="my-sm">
                <div className="text-2xl font-bold text-ink-900">₹{(summary.total_unpaid_itc || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-slate-500">{summary.total_unpaid_invoices || 0} invoices pending payment</span>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">Inward supply register</span>
            </div>

            <div className="bg-moss-50/60 border border-moss-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-moss-800">Safe ITC (0-60 Days)</span>
                <span className="material-symbols-outlined text-moss-600 text-sm">check_circle</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-moss-900">₹{(summary.safe_itc || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-moss-700">Plenty of time to clear payment</span>
              </div>
              <span className="text-[11px] font-bold text-moss-700">✓ No reversal risk</span>
            </div>

            <div className="bg-amber-50/60 border border-amber-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Approaching 180 Days</span>
                <span className="material-symbols-outlined text-amber-600 text-sm">timer</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-amber-900">₹{(summary.critical_itc || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-amber-700">121–179 days elapsed</span>
              </div>
              <span className="text-[11px] font-bold text-amber-700">⚠️ Send payment reminder</span>
            </div>

            <div className="bg-rose-50/60 border border-rose-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-800">Reversal Mandated (&gt;180d)</span>
                <span className="material-symbols-outlined text-rose-600 text-sm">dangerous</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-rose-900">₹{(summary.mandated_reversal_itc || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-rose-700">Exceeded 180 days!</span>
              </div>
              <span className="text-[11px] font-bold text-rose-700">🚨 Reverse in Table 4(B)(2)</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded shadow-sm overflow-hidden">
            <div className="p-md border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-md bg-slate-50/80">
              <div>
                <h4 className="font-bold text-ink-900 text-sm flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-teal-700 text-base">hourglass_bottom</span>
                  Unpaid Purchase Ledger Aging Breakdown
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Monitor days elapsed for each supplier invoice. Invoices exceeding 180 days must be reversed on the 20th of the month.
                </p>
              </div>
            </div>

            {records.length === 0 ? (
              <div className="p-xl text-center space-y-3">
                <span className="material-symbols-outlined text-moss-500 text-5xl mb-xs">verified</span>
                <h4 className="font-bold text-ink-900">All Vouchers Paid / No Overdue Invoices</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Zero unpaid vouchers recorded for {selectedBiz?.name || 'this client'}. Want to test the 180-day aging counter, WhatsApp reminder notice, and Section 16(2) reversal interest calculator?
                </p>
                <button
                  type="button"
                  onClick={() => handleSimulateClientRecon(selectedBiz?.id)}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-lg shadow-sm inline-flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-sm">bolt</span>
                  Simulate Test Bills (Includes 180-Day Overdue)
                </button>
              </div>
            ) : (
              <>
                <div className="md:hidden p-3 space-y-3">
                  {records.map((item, idx) => {
                    const isReminded = !!rule37Reminded[item.invoice_number];
                    const progressPct = Math.min(100, Math.round((item.days_elapsed / 180) * 100));
                    let badgeColor = 'bg-status-safe-bg text-status-safe border-status-safe-border';
                    let badgeLabel = `Safe (${item.days_elapsed}d)`;
                    let barColor = 'bg-status-safe';

                    if (item.urgency === 'reversal_mandated') {
                      badgeColor = 'bg-status-fraud-bg text-status-fraud border-status-fraud-border';
                      badgeLabel = `OVERDUE (${item.overdue_days}d)`;
                      barColor = 'bg-status-fraud';
                    } else if (item.urgency === 'critical') {
                      badgeColor = 'bg-status-warn-bg text-status-warn border-status-warn-border';
                      badgeLabel = `CRITICAL: ${item.days_remaining}d left`;
                      barColor = 'bg-status-warn';
                    } else if (item.urgency === 'due_soon') {
                      badgeColor = 'bg-status-info-bg text-status-info border-status-info-border';
                      badgeLabel = `Due Soon (${item.days_remaining}d)`;
                      barColor = 'bg-status-info';
                    }

                    return (
                      <div key={idx} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-ui-body text-ink-primary truncate">{item.vendor_name}</div>
                            <div className="text-ui-badge font-mono-num text-ink-muted">
                              {item.invoice_number} • {item.invoice_date}
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-ui-badge font-bold border shrink-0 ${badgeColor}`}>
                            {badgeLabel}
                          </span>
                        </div>

                        <div>
                          <div className="flex justify-between text-ui-badge text-ink-muted mb-1 font-mono-num">
                            <span>{item.days_elapsed}d elapsed</span>
                            <span>180d limit</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className={`h-full ${barColor}`} style={{ width: `${progressPct}%` }} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                          <div>
                            <span className="text-ink-muted block">Taxable</span>
                            <span className="font-mono-num font-semibold text-ink-primary">
                              ₹{item.taxable_amount.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-ink-muted block">ITC Amount</span>
                            <span className="font-mono-num font-bold text-brand">
                              ₹{item.itc_amount.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {item.urgency !== 'safe' && (
                            isReminded ? (
                              <span className="min-h-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 bg-status-safe-bg text-status-safe border border-status-safe-border rounded-xl text-ui-badge font-bold">
                                <span className="material-symbols-outlined text-[16px]">done</span> Reminded
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRule37Remind(item, selectedBiz.name)}
                                className="min-h-[44px] px-3 py-2 bg-status-warn text-white font-bold rounded-xl text-ui-badge inline-flex items-center justify-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[16px]">warning</span> Nudge Client
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => handleMarkInvoicePaid(item.invoice_number)}
                            className={`min-h-[44px] px-3 py-2 bg-brand hover:bg-brand-hover text-white font-bold rounded-xl text-ui-badge ${item.urgency === 'safe' ? 'col-span-2' : ''}`}
                          >
                            Mark Paid
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">Supplier Details</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md">Invoice Date</th>
                        <th className="p-md text-right">Taxable Value</th>
                        <th className="p-md text-right">ITC Amount</th>
                        <th className="p-md text-center">180-Day Countdown</th>
                        <th className="p-md">Compliance Status</th>
                        <th className="p-md text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {records.map((item, idx) => {
                        const isReminded = !!rule37Reminded[item.invoice_number];
                        const progressPct = Math.min(100, Math.round((item.days_elapsed / 180) * 100));

                        let badgeColor = 'bg-moss-100 text-moss-800 border-moss-300';
                        let badgeLabel = `Safe (${item.days_elapsed}d elapsed)`;
                        let barColor = 'bg-moss-500';

                        if (item.urgency === 'reversal_mandated') {
                          badgeColor = 'bg-rose-100 text-rose-900 border-rose-300';
                          badgeLabel = `REVERSAL MANDATED (${item.overdue_days}d overdue)`;
                          barColor = 'bg-rose-600';
                        } else if (item.urgency === 'critical') {
                          badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
                          badgeLabel = `CRITICAL: ${item.days_remaining}d remaining`;
                          barColor = 'bg-amber-500';
                        } else if (item.urgency === 'due_soon') {
                          badgeColor = 'bg-blue-100 text-blue-900 border-blue-300';
                          badgeLabel = `Due Soon (${item.days_remaining}d left)`;
                          barColor = 'bg-blue-500';
                        }

                        return (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="p-md">
                              <div className="font-bold text-ink-900">{item.vendor_name}</div>
                              <div className="text-[11px] font-mono text-slate-500">{item.vendor_gstin}</div>
                            </td>
                            <td className="p-md font-mono font-bold text-ink-900">{item.invoice_number}</td>
                            <td className="p-md text-slate-600">{item.invoice_date}</td>
                            <td className="p-md text-right font-medium text-slate-700">
                              ₹{item.taxable_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-right font-bold text-ink-900">
                              ₹{item.itc_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-center">
                              <div className="w-28 mx-auto">
                                <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                                  <span>{item.days_elapsed}d</span>
                                  <span>180d</span>
                                </div>
                                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                  <div className={`h-full ${barColor}`} style={{ width: `${progressPct}%` }} />
                                </div>
                              </div>
                            </td>
                            <td className="p-md">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                                {badgeLabel}
                              </span>
                            </td>
                            <td className="p-md text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                {item.urgency !== 'safe' && (
                                  isReminded ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-moss-100 text-moss-800 border border-moss-300 rounded text-[11px] font-bold">
                                      <span className="material-symbols-outlined text-xs">done</span>
                                      Reminded
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleRule37Remind(item, selectedBiz.name)}
                                      className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded text-[11px] transition-all shadow-xs flex items-center gap-1"
                                      title="Send urgent WhatsApp payment reminder to client"
                                    >
                                      <span className="material-symbols-outlined text-xs">warning</span>
                                      Nudge Client
                                    </button>
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleMarkInvoicePaid(item.invoice_number)}
                                  className="px-2 py-1 bg-slate-800 hover:bg-black text-white font-semibold rounded text-[11px] transition-all shadow-xs"
                                  title="Mark voucher as paid to clear reversal risk"
                                >
                                  Mark Paid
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
          </div>
        </>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded p-lg shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-md">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="material-symbols-outlined text-indigo-700 text-2xl">gavel</span>
                  <h3 className="font-headline-md text-headline-sm md:text-headline-md text-ink-900 font-bold">
                    Section 43B(h) MSME 45-Day Statutory Payment Desk
                  </h3>
                  <span className="bg-indigo-100 text-indigo-800 text-xs font-semibold px-2.5 py-0.5 rounded uppercase tracking-wider">
                    IT Act Sec 43B(h) + MSMED Act Sec 15
                  </span>
                </div>
                <p className="text-on-surface-variant text-body-md max-w-3xl">
                  Purchases from Micro and Small enterprises must be settled within <strong>45 days</strong> (with written agreement) or 15 days (without agreement). Year-end unpaid dues are permanently disallowed from business P&L under Section 43B(h), triggering up to a <strong>30% corporate / business tax penalty</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={() => handleExportForm3cdCsv(selectedBiz, section43bhData.records, section43bhData.summary)}
                  className="px-md py-sm bg-indigo-50 border border-indigo-300 hover:bg-indigo-100 text-indigo-900 font-semibold text-sm rounded transition-all flex items-center gap-1.5 shadow-xs"
                  title="Download official Form 3CD Clause 22 Annexure statement for Tax Audit Report"
                >
                  <span className="material-symbols-outlined text-sm text-indigo-700">download</span>
                  <span>📥 Export Form 3CD (Clause 22) CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateClientRecon(selectedBiz?.id)}
                  className="px-md py-sm bg-teal-50 border border-teal-300 hover:bg-teal-100 text-teal-800 font-semibold text-sm rounded transition-all flex items-center gap-1.5 shadow-xs"
                  title="Generate test purchase bills with MSME Udyam data"
                >
                  <span className="material-symbols-outlined text-sm text-teal-700">bolt</span>
                  ⚡ Simulate Aging Test
                </button>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded px-3 py-1.5 text-xs">
                  <span className="text-slate-500 font-medium">Aging As On:</span>
                  <span className="font-bold text-ink-900">28 July 2026</span>
                </div>
              </div>
            </div>

            <div className="pt-md border-t border-slate-100 flex flex-wrap items-center justify-between gap-md">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Client Business:</label>
                <select
                  value={rule37BizId || ''}
                  onChange={(e) => setRule37BizId(Number(e.target.value))}
                  className="text-sm font-semibold border border-slate-300 rounded px-3 py-1.5 bg-slate-50 text-ink-900 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                >
                  {businesses.map(b => (
                    <option key={b.id} value={b.id}>{b.name} ({b.gstin})</option>
                  ))}
                </select>
              </div>

              <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block animate-pulse"></span>
                43B(h) Engine Active: <span className="font-bold text-ink-900">{section43bhData?.summary?.total_unpaid_count || 0} unpaid MSME vouchers</span>
              </div>
            </div>
          </div>

          <div className="bg-indigo-50 border-l-4 border-indigo-600 p-md rounded-r text-indigo-950 text-sm flex items-start gap-3 shadow-xs">
            <span className="material-symbols-outlined text-indigo-700 mt-0.5">balance</span>
            <div>
              <p className="font-bold text-indigo-950">
                Statutory Mandate: Section 43B(h) inserted by Finance Act 2023 & Form 3CD Clause 22
              </p>
              <p className="text-xs mt-0.5 text-indigo-900/80 leading-relaxed">
                Applies to <strong>Micro</strong> (Turnover ≤₹5 Cr, Inv ≤₹1 Cr) and <strong>Small</strong> (Turnover ≤₹50 Cr, Inv ≤₹10 Cr) suppliers registered on Udyam. Any bill unpaid beyond 45 days is disallowed as an expense in the year of purchase and attracts <strong>30% income tax penalty</strong>. CAs must mandatorily disclose defaults in <strong>Tax Audit Form 3CD Clause 22</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-md">
            <div className="bg-white border border-slate-200 rounded p-md shadow-xs flex flex-col justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total MSME Dues Unpaid</span>
              <div className="my-sm">
                <div className="text-2xl font-bold text-ink-900">₹{Number(section43bhData?.summary?.total_taxable_unpaid || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-slate-500">{section43bhData?.summary?.total_unpaid_count || 0} MSME vouchers pending</span>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">Micro & Small registered vendors</span>
            </div>

            <div className="bg-moss-50/60 border border-moss-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-moss-800">Safe Runway (&gt;15 Days)</span>
                <span className="material-symbols-outlined text-moss-600 text-sm">check_circle</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-moss-900">₹{Number(section43bhData?.summary?.safe_taxable || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-moss-700">Within statutory payment window</span>
              </div>
              <span className="text-[11px] font-bold text-moss-700">✓ No disallowance risk</span>
            </div>

            <div className="bg-amber-50/60 border border-amber-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Critical Countdown (≤7d)</span>
                <span className="material-symbols-outlined text-amber-600 text-sm">timer</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-amber-900">₹{Number(section43bhData?.summary?.critical_taxable || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-amber-700">{section43bhData?.summary?.critical_count || 0} invoices near 45d cutoff</span>
              </div>
              <span className="text-[11px] font-bold text-amber-700">⚠️ Issue cheque / RTGS urgent</span>
            </div>

            <div className="bg-rose-50/60 border border-rose-300 rounded p-md shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-800">Disallowed Base (&gt;45d)</span>
                <span className="material-symbols-outlined text-rose-600 text-sm">dangerous</span>
              </div>
              <div className="my-sm">
                <div className="text-2xl font-bold text-rose-900">₹{Number(section43bhData?.summary?.overdue_disallowed_taxable || 0).toLocaleString('en-IN')}</div>
                <span className="text-xs text-rose-700">{section43bhData?.summary?.overdue_count || 0} vouchers overdue</span>
              </div>
              <span className="text-[11px] font-bold text-rose-700">🔥 30% Tax Hit: ₹{Number(section43bhData?.summary?.estimated_disallowance_tax_penalty || 0).toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded shadow-sm overflow-hidden">
            <div className="p-md border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-md bg-slate-50/80">
              <div>
                <h4 className="font-bold text-ink-900 text-sm flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-indigo-700 text-base">hourglass_bottom</span>
                  MSME Supplier 45-Day Payment Aging & Tax Penalty Register
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tracking Micro & Small vendors registered on Udyam. Bills unpaid past 45 days will be disallowed in Year-End Tax Audit.
                </p>
              </div>
            </div>

            {(section43bhData?.records || []).length === 0 ? (
              <div className="p-xl text-center space-y-3">
                <span className="material-symbols-outlined text-moss-500 text-5xl mb-xs">verified</span>
                <h4 className="font-bold text-ink-900">Zero MSME Disallowance Risk</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  No overdue Micro or Small enterprise invoices found for {selectedBiz?.name || 'this client'}.
                </p>
              </div>
            ) : (
              <>
                <div className="md:hidden p-3 space-y-3">
                  {(section43bhData?.records || []).map((item, idx) => {
                    const isReminded = !!section43bhReminded[item.invoice_number];
                    const progressPct = Math.min(100, Math.round((item.days_elapsed / 45) * 100));
                    let badgeColor = 'bg-status-safe-bg text-status-safe border-status-safe-border';
                    let badgeLabel = `Safe (${item.days_remaining}d left)`;
                    let barColor = 'bg-status-safe';

                    if (item.status === 'paid') {
                      badgeColor = 'bg-canvas text-ink-muted border-card-border';
                      badgeLabel = 'PAID';
                      barColor = 'bg-slate-400';
                    } else if (item.status === 'overdue_disallowed') {
                      badgeColor = 'bg-status-fraud-bg text-status-fraud border-status-fraud-border';
                      badgeLabel = `DISALLOWED (+30% Tax)`;
                      barColor = 'bg-status-fraud';
                    } else if (item.status === 'critical') {
                      badgeColor = 'bg-status-warn-bg text-status-warn border-status-warn-border';
                      badgeLabel = `CRITICAL: ${item.days_remaining}d left`;
                      barColor = 'bg-status-warn';
                    } else if (item.status === 'due_soon') {
                      badgeColor = 'bg-status-info-bg text-status-info border-status-info-border';
                      badgeLabel = `Due Soon (${item.days_remaining}d)`;
                      barColor = 'bg-status-info';
                    }

                    return (
                      <div key={idx} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-ui-body text-ink-primary truncate">{item.vendor_name}</div>
                            <div className="text-ui-badge font-mono-num text-ink-muted">
                              {item.invoice_number} • Due: {item.due_date}
                            </div>
                            <div className="text-ui-badge font-mono-num text-brand">
                              {item.udyam_number || 'Udyam Pending'}
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-ui-badge font-bold border shrink-0 ${badgeColor}`}>
                            {badgeLabel}
                          </span>
                        </div>

                        <div>
                          <div className="flex justify-between text-ui-badge text-ink-muted mb-1 font-mono-num">
                            <span>{item.days_elapsed}d elapsed</span>
                            <span>45d MSME limit</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className={`h-full ${barColor}`} style={{ width: `${progressPct}%` }} />
                          </div>
                        </div>

                        <div className="flex items-center justify-between bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                          <span className="text-ink-muted">Taxable Base (P&L)</span>
                          <span className="font-mono-num font-bold text-ink-primary">
                            ₹{item.taxable_amount.toLocaleString('en-IN')}
                          </span>
                        </div>

                        {item.payment_status !== 'paid' && (
                          <div className="grid grid-cols-2 gap-2">
                            {item.status !== 'safe' && (
                              isReminded ? (
                                <span className="min-h-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 bg-status-safe-bg text-status-safe border border-status-safe-border rounded-xl text-ui-badge font-bold">
                                  <span className="material-symbols-outlined text-[16px]">done</span> Reminded
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSection43bhRemind(item, selectedBiz.name)}
                                  className="min-h-[44px] px-3 py-2 bg-status-warn text-white font-bold rounded-xl text-ui-badge inline-flex items-center justify-center gap-1"
                                >
                                  <span className="material-symbols-outlined text-[16px]">warning</span> Nudge Client
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              onClick={() => handleMarkInvoicePaid(item.invoice_number)}
                              className={`min-h-[44px] px-3 py-2 bg-brand hover:bg-brand-hover text-white font-bold rounded-xl text-ui-badge ${item.status === 'safe' ? 'col-span-2' : ''}`}
                            >
                              Mark Paid
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                        <th className="p-md">MSME Supplier & Udyam #</th>
                        <th className="p-md">Invoice #</th>
                        <th className="p-md">Invoice Date</th>
                        <th className="p-md text-right">Taxable Value (P&L Base)</th>
                        <th className="p-md text-center">45-Day Due Date</th>
                        <th className="p-md text-center">Countdown</th>
                        <th className="p-md">43B(h) Risk Status</th>
                        <th className="p-md text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(section43bhData?.records || []).map((item, idx) => {
                        const isReminded = !!section43bhReminded[item.invoice_number];
                        const progressPct = Math.min(100, Math.round((item.days_elapsed / 45) * 100));

                        let badgeColor = 'bg-moss-100 text-moss-800 border-moss-300';
                        let badgeLabel = `Safe (${item.days_remaining}d left)`;
                        let barColor = 'bg-moss-500';

                        if (item.status === 'paid') {
                          badgeColor = 'bg-slate-100 text-slate-700 border-slate-300';
                          badgeLabel = 'PAID (Cleared)';
                          barColor = 'bg-slate-400';
                        } else if (item.status === 'overdue_disallowed') {
                          badgeColor = 'bg-rose-100 text-rose-900 border-rose-300';
                          badgeLabel = `DISALLOWED (+30% Tax Hit: ~₹${Math.round(item.estimated_tax_risk).toLocaleString('en-IN')})`;
                          barColor = 'bg-rose-600';
                        } else if (item.status === 'critical') {
                          badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
                          badgeLabel = `CRITICAL: ${item.days_remaining}d remaining`;
                          barColor = 'bg-amber-500';
                        } else if (item.status === 'due_soon') {
                          badgeColor = 'bg-blue-100 text-blue-900 border-blue-300';
                          badgeLabel = `Due Soon (${item.days_remaining}d left)`;
                          barColor = 'bg-blue-500';
                        }

                        return (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="p-md">
                              <div className="font-bold text-ink-900 flex items-center gap-1.5">
                                <span>{item.vendor_name}</span>
                                <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-800 text-[10px] font-bold rounded">
                                  {item.msme_type}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-indigo-700 flex items-center gap-1 mt-0.5">
                                <span className="material-symbols-outlined text-[13px]">badge</span>
                                <span>{item.udyam_number || 'Udyam Not Extracted'}</span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">{item.vendor_gstin}</div>
                            </td>
                            <td className="p-md font-mono font-bold text-ink-900">{item.invoice_number}</td>
                            <td className="p-md text-slate-600">{item.invoice_date}</td>
                            <td className="p-md text-right font-medium text-slate-700">
                              ₹{item.taxable_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-md text-center font-bold text-ink-900 font-mono">
                              {item.due_date}
                            </td>
                            <td className="p-md text-center">
                              <div className="w-28 mx-auto">
                                <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                                  <span>{item.days_elapsed}d</span>
                                  <span>45d</span>
                                </div>
                                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                  <div className={`h-full ${barColor}`} style={{ width: `${progressPct}%` }} />
                                </div>
                              </div>
                            </td>
                            <td className="p-md">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                                {badgeLabel}
                              </span>
                            </td>
                            <td className="p-md text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                {item.payment_status !== 'paid' && item.status !== 'safe' && (
                                  isReminded ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-moss-100 text-moss-800 border border-moss-300 rounded text-[11px] font-bold">
                                      <span className="material-symbols-outlined text-xs">done</span>
                                      Reminded
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleSection43bhRemind(item, selectedBiz.name)}
                                      className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-[11px] transition-all shadow-xs flex items-center gap-1"
                                      title="Send statutory 43B(h) WhatsApp alert notice to client accounts desk"
                                    >
                                      <span className="material-symbols-outlined text-xs">warning</span>
                                      Nudge Client
                                    </button>
                                  )
                                )}
                                {item.payment_status !== 'paid' && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkInvoicePaid(item.invoice_number)}
                                    className="px-2 py-1 bg-slate-800 hover:bg-black text-white font-semibold rounded text-[11px] transition-all shadow-xs"
                                    title="Mark voucher as paid to clear 43B(h) disallowance risk"
                                  >
                                    Mark Paid
                                  </button>
                                )}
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
          </div>
        </>
      )}
    </div>
  );
}
