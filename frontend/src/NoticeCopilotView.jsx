import React from 'react';

export default function NoticeCopilotView({
  gstNotices,
  setGstNotices,
  selectedNoticeId,
  setSelectedNoticeId,
  activeNoticeTab,
  setActiveNoticeTab,
  noticeFilterBizId,
  businesses,
  invoices,
  caFirmSettings,
  staffRole,
  isGeneratingLegalReply,
  handleGenerateNoticeReply,
  handleCopyNoticeReply,
  handleSignoffNoticeReply,
  addAuditLog,
  showToast
}) {
  const filteredNotices = noticeFilterBizId === 'all'
    ? gstNotices
    : gstNotices.filter(n => n.business_id === Number(noticeFilterBizId));
  const activeNotice = gstNotices.find(n => n.id === selectedNoticeId) || filteredNotices[0] || gstNotices[0];
  const clientBiz = businesses.find(b => b.id === activeNotice?.business_id) || {
    name: activeNotice?.business_name || 'Client',
    gstin: activeNotice?.gstin || '24ABCDE1234F1Z5'
  };

  const totalNoticesCount = gstNotices.length;
  const totalDemandAll = gstNotices.reduce((s, n) => s + (Number(n.total_demand) || 0), 0);
  const pendingCount = gstNotices.filter(n => n.status === 'pending_reply').length;
  const draftsCount = gstNotices.filter(n => n.status === 'draft_generated').length;
  const matchingInvoices = invoices.filter(i => i.business_id === activeNotice?.business_id && i.is_itc_eligible);

  return (
    <div className="space-y-lg max-w-7xl mx-auto w-full">
      {/* View Header */}
      <div className="bg-white border border-slate-200 rounded p-lg shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-teal-700 text-2xl">gavel</span>
              <h3 className="font-headline-md text-headline-sm md:text-headline-md text-ink-900 font-bold">
                GST Notice & Scrutiny Copilot (ASMT-10 / DRC-01)
              </h3>
              <span className="bg-teal-100 text-teal-800 text-xs font-semibold px-2.5 py-0.5 rounded uppercase tracking-wider">
                Problem 3 Shield
              </span>
            </div>
            <p className="text-on-surface-variant text-body-md max-w-3xl">
              AI Scrutiny Notice Reader, Evidence Cross-Reconciliation against WhatsApp purchase bills, and automated legal response drafting citing CBIC Circular No. 183/15/2022-GST.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedNoticeId(1);
                setActiveNoticeTab('reconciliation');
                showToast('Loaded ASMT-10 Return Scrutiny Notice (M/s Meena Kirana Store)', 'info');
              }}
              className="min-h-[44px] px-3.5 py-2 bg-brand-soft hover:bg-brand-border/40 text-brand border border-brand-border font-bold text-ui-badge rounded-xl transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">bolt</span>
              <span>Sample ASMT-10</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedNoticeId(2);
                setActiveNoticeTab('reconciliation');
                showToast('Loaded DRC-01A SCN Notice (M/s Sharma Electronics)', 'info');
              }}
              className="min-h-[44px] px-3.5 py-2 bg-status-fraud-bg hover:bg-rose-100 text-status-fraud border border-status-fraud-border font-bold text-ui-badge rounded-xl transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">bolt</span>
              <span>Sample DRC-01A</span>
            </button>
          </div>
        </div>

        {/* 4-Card Bento Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-card-border">
          <div className="bg-canvas border border-card-border rounded-xl p-3.5 flex flex-col justify-between">
            <span className="text-ui-badge font-bold text-ink-muted">Active Notices</span>
            <div className="my-1">
              <span className="text-ui-title font-extrabold font-mono-num text-ink-primary">{totalNoticesCount}</span>
            </div>
            <span className="text-ui-badge text-ink-muted">Scrutiny cases</span>
          </div>

          <div className="bg-status-fraud-bg border border-status-fraud-border rounded-xl p-3.5 flex flex-col justify-between">
            <span className="text-ui-badge font-bold text-status-fraud">Demand at Risk</span>
            <div className="my-1">
              <span className="text-ui-title font-extrabold font-mono-num text-status-fraud">₹{totalDemandAll.toLocaleString('en-IN')}</span>
            </div>
            <span className="text-ui-badge text-status-fraud">Tax + 18% interest</span>
          </div>

          <div className="bg-status-warn-bg border border-status-warn-border rounded-xl p-3.5 flex flex-col justify-between">
            <span className="text-ui-badge font-bold text-status-warn">Pending Reply</span>
            <div className="my-1">
              <span className="text-ui-title font-extrabold font-mono-num text-status-warn">{pendingCount}</span>
            </div>
            <span className="text-ui-badge text-status-warn">30-day timeline</span>
          </div>

          <div className="bg-status-safe-bg border border-status-safe-border rounded-xl p-3.5 flex flex-col justify-between">
            <span className="text-ui-badge font-bold text-status-safe">Drafts Ready</span>
            <div className="my-1">
              <span className="text-ui-title font-extrabold font-mono-num text-status-safe">{draftsCount}</span>
            </div>
            <span className="text-ui-badge text-status-safe">Replies drafted</span>
          </div>
        </div>
      </div>

      {/* Main Dual-Pane Scrutiny Workspace */}
      {activeNotice && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
          {/* LEFT COLUMN: Notice Selector & Extracted Allegations */}
          <div className="lg:col-span-5 space-y-md">
            <div className="space-y-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                Select Active Scrutiny Notice:
              </span>
              {filteredNotices.map(notice => {
                const isSelected = notice.id === selectedNoticeId;
                const isAsmt10 = notice.form_type === 'ASMT-10';

                return (
                  <div
                    key={notice.id}
                    onClick={() => setSelectedNoticeId(notice.id)}
                    className={`p-md rounded-lg border transition-all cursor-pointer shadow-xs ${
                      isSelected
                        ? 'bg-white border-teal-700 ring-2 ring-teal-600/20'
                        : 'bg-white/80 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          isAsmt10 ? 'bg-teal-100 text-teal-800 border border-teal-300' : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}>
                          {notice.form_type}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-700">#{notice.notice_number}</span>
                      </div>
                      <span className="text-[11px] font-bold text-rose-700">
                        ₹{Number(notice.total_demand).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <h4 className="font-bold text-ink-900 text-sm mb-1">{notice.business_name}</h4>
                    <p className="text-xs text-slate-600 line-clamp-2">{notice.title}</p>

                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>Due: <strong className="text-slate-800">{notice.due_date}</strong></span>
                      <span className={`font-semibold ${notice.status === 'draft_generated' ? 'text-teal-700' : 'text-amber-700'}`}>
                        {notice.status === 'draft_generated' ? '✓ Legal Draft Ready' : '⏳ Awaiting Reply'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-md shadow-xs space-y-sm text-xs">
              <h4 className="font-bold text-ink-900 text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
                Extracted Notice Parameters
              </h4>
              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Issuing Office:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{activeNotice.issuing_authority}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Assessment Period:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{activeNotice.financial_year}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Principal Tax Demand:</span>
                  <p className="font-bold text-rose-800 mt-0.5">₹{activeNotice.tax_demand.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Sec 50 Interest:</span>
                  <p className="font-bold text-amber-800 mt-0.5">₹{activeNotice.interest_demand.toLocaleString('en-IN')}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-bold block uppercase mb-1">Specific Allegations:</span>
                {activeNotice.grounds.map((g, idx) => (
                  <div key={idx} className="bg-rose-50 border border-rose-200 rounded p-2 text-rose-950 text-xs">
                    <p className="font-bold mb-0.5">{g.code}</p>
                    <p className="text-[11px] leading-relaxed">{g.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Evidence Cross-Check & Legal Reply Generator */}
          <div className="lg:col-span-7 bg-card border border-card-border rounded-2xl shadow-xs flex flex-col overflow-hidden">
            <div className="flex items-center overflow-x-auto border-b border-card-border bg-canvas px-3 py-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveNoticeTab('reconciliation')}
                className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeNoticeTab === 'reconciliation'
                    ? 'bg-brand text-white border-brand shadow-xs'
                    : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">fact_check</span>
                <span>1. Evidence Cross-Check</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNoticeTab('legal_reply')}
                className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeNoticeTab === 'legal_reply'
                    ? 'bg-brand text-white border-brand shadow-xs'
                    : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">description</span>
                <span>2. Legal Reply Letter</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNoticeTab('statutory_citations')}
                className={`min-h-[44px] px-3.5 py-2 text-ui-badge font-bold rounded-xl border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeNoticeTab === 'statutory_citations'
                    ? 'bg-brand text-white border-brand shadow-xs'
                    : 'bg-card text-ink-muted border-card-border hover:text-ink-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">menu_book</span>
                <span>3. Precedents & Cir. 183</span>
              </button>
            </div>

            <div className="p-4 md:p-6 flex-1 overflow-y-auto space-y-4">
              {activeNoticeTab === 'reconciliation' && (
                <div className="space-y-4 text-ui-badge">
                  <div className="bg-status-safe-bg border border-status-safe-border rounded-xl p-4 flex items-start gap-2.5 text-status-safe">
                    <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">verified</span>
                    <div>
                      <h4 className="font-bold text-ui-meta">Documentary Evidence Found in Client Books</h4>
                      <p className="text-ui-badge text-ink-primary leading-relaxed mt-0.5">
                        Matched WhatsApp vouchers for <strong>{clientBiz.name}</strong> satisfying Section 16(2):
                      </p>
                    </div>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {matchingInvoices.slice(0, 3).map((inv, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-card-border bg-canvas space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-ui-meta text-ink-primary truncate">{inv.vendor_name}</span>
                          <span className="px-2 py-0.5 rounded-full text-ui-badge font-bold bg-status-safe-bg text-status-safe border border-status-safe-border shrink-0">
                            Paid via Bank
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-ui-badge font-mono-num">
                          <span className="text-ink-muted">{inv.invoice_number}</span>
                          <span className="font-bold text-status-safe">
                            ITC: ₹{((Number(inv.cgst_amount) || 0) + (Number(inv.sgst_amount) || 0) + (Number(inv.igst_amount) || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block border border-card-border rounded-xl overflow-hidden">
                    <table className="w-full text-left text-ui-badge border-collapse">
                      <thead>
                        <tr className="bg-canvas text-ink-muted font-bold uppercase tracking-wider border-b border-card-border">
                          <th className="p-2.5">Invoice #</th>
                          <th className="p-2.5">Supplier</th>
                          <th className="p-2.5 text-right">Taxable</th>
                          <th className="p-2.5 text-right text-status-safe">ITC Claimed</th>
                          <th className="p-2.5">Bank Realization</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-card-border">
                        {matchingInvoices.slice(0, 3).map((inv, idx) => (
                          <tr key={idx} className="hover:bg-canvas/70">
                            <td className="p-2.5 font-mono-num font-bold text-ink-primary">{inv.invoice_number}</td>
                            <td className="p-2.5 text-ink-primary">{inv.vendor_name}</td>
                            <td className="p-2.5 text-right font-mono-num font-medium">₹{Number(inv.taxable_amount || 0).toLocaleString('en-IN')}</td>
                            <td className="p-2.5 text-right font-mono-num font-bold text-status-safe">₹{((Number(inv.cgst_amount) || 0) + (Number(inv.sgst_amount) || 0) + (Number(inv.igst_amount) || 0)).toLocaleString('en-IN')}</td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded-full text-ui-badge font-bold bg-status-safe-bg text-status-safe border border-status-safe-border">
                                Paid via Bank
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-canvas border border-card-border rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-brand font-bold text-ui-badge uppercase tracking-wider">
                      <span className="material-symbols-outlined text-[16px]">shield</span>
                      <span>CBIC Circular No. 183/15/2022-GST</span>
                    </div>
                    <p className="text-ui-badge text-ink-muted leading-relaxed">
                      Paragraph 4 of Circular 183 provides that where a genuine recipient holds genuine invoices and payment has been made, credit cannot be denied.
                    </p>
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={isGeneratingLegalReply}
                      onClick={() => handleGenerateNoticeReply(activeNotice.id)}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-brand hover:bg-brand-hover text-white font-bold text-ui-badge rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[18px]">smart_toy</span>
                      <span>{isGeneratingLegalReply ? 'Generating Legal Defense...' : '1-Click Generate Legal Reply'}</span>
                    </button>
                  </div>
                </div>
              )}

              {activeNoticeTab === 'legal_reply' && (
                <div className="space-y-4 text-ui-badge">
                  {activeNotice.draft_reply ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-3">
                        <span className="font-bold text-ink-primary uppercase tracking-wider text-ui-badge flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[18px] text-brand">verified</span>
                          ICAI Legal Written Submissions
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyNoticeReply(activeNotice.draft_reply)}
                            className="min-h-[44px] px-3 py-2 bg-canvas border border-card-border hover:bg-card-muted text-ink-primary rounded-xl text-ui-badge font-bold flex items-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[16px] text-brand">content_copy</span>
                            <span>Copy</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="min-h-[44px] px-3 py-2 bg-canvas border border-card-border hover:bg-card-muted text-ink-primary rounded-xl text-ui-badge font-bold flex items-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[16px]">print</span>
                            <span>Print / PDF</span>
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={14}
                        value={activeNotice.draft_reply}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGstNotices(prev => prev.map(n => n.id === activeNotice.id ? { ...n, draft_reply: val } : n));
                        }}
                        className="w-full font-mono-num text-ui-body md:text-ui-badge text-ink-primary bg-canvas border border-card-border rounded-xl p-3.5 focus:bg-card focus:outline-none focus:border-brand leading-relaxed"
                      />

                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-card-border">
                        <span className="text-ui-badge text-ink-muted font-medium">
                          Authorized Signatory: {caFirmSettings.partner_name}
                        </span>
                        {staffRole === 'partner_ca' ? (
                          <button
                            type="button"
                            onClick={() => handleSignoffNoticeReply(activeNotice.id)}
                            className="min-h-[44px] px-4 py-2 bg-brand hover:bg-brand-hover text-white font-bold text-ui-badge rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[18px]">gavel</span>
                            <span>Partner Sign-Off & Approve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              addAuditLog('NOTICE_REPLY_SUBMITTED_TO_PARTNER', 'gst_notice', activeNotice.notice_number, `Article Assistant submitted draft legal response for Partner review.`);
                              showToast('Draft legal response submitted to Partner CA for final review!', 'success');
                            }}
                            className="min-h-[44px] px-4 py-2 bg-brand hover:bg-brand-hover text-white font-bold text-ui-badge rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[18px]">send</span>
                            <span>Submit Draft to Partner</span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="p-xl text-center space-y-sm">
                      <span className="material-symbols-outlined text-slate-400 text-5xl">gavel</span>
                      <h4 className="font-bold text-ink-900">No Draft Formulated Yet</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Click below to let BillGuru AI parse the notice grounds, map internal bank records, and formulate a formal legal response citing CBIC circulars.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleGenerateNoticeReply(activeNotice.id)}
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded transition-all shadow-sm inline-flex items-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-sm">smart_toy</span>
                        <span>Generate Legal Response</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeNoticeTab === 'statutory_citations' && (
                <div className="space-y-md text-xs text-slate-700">
                  <div className="bg-slate-50 p-md rounded border border-slate-200 space-y-1">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1">
                      <span className="material-symbols-outlined text-teal-700 text-base">balance</span>
                      Judicial & Board Authorities Embedded in Copilot:
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Standard defense citations automatically referenced during notice drafting:
                    </p>
                  </div>

                  <div className="space-y-sm">
                    <div className="border border-slate-200 rounded p-sm bg-white space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink-900">CBIC Circular No. 183/15/2022-GST (27th Dec 2022)</span>
                        <span className="text-[10px] font-bold bg-teal-100 text-teal-800 px-2 py-0.5 rounded">CBIC Binding</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Clarifies procedure for verification of ITC in cases where GSTR-3B ITC exceeds GSTR-2A/2B. Prohibits mechanical denial where invoice and banking proof exist.
                      </p>
                    </div>

                    <div className="border border-slate-200 rounded p-sm bg-white space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink-900">CBIC Circular No. 193/05/2023-GST (17th July 2023)</span>
                        <span className="text-[10px] font-bold bg-teal-100 text-teal-800 px-2 py-0.5 rounded">CBIC Binding</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Extends the protective principles of Circular 183 to subsequent periods up to December 2021, providing statutory shelter for bona fide purchasing dealers.
                      </p>
                    </div>

                    <div className="border border-slate-200 rounded p-sm bg-white space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink-900">Calcutta High Court: LGW Industries Ltd vs UOI (WPA 23512 of 2019)</span>
                        <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">High Court Ruling</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Held that where purchasing dealer paid consideration with tax via bank, department cannot deny ITC merely due to subsequent retrospective supplier cancellation.
                      </p>
                    </div>

                    <div className="border border-slate-200 rounded p-sm bg-white space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink-900">Hon'ble Supreme Court: Eicher Motors Ltd vs UOI</span>
                        <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">Apex Court Ruling</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Settled the constitutional principle that credit genuinely earned on bona fide inputs is a vested property right and cannot be arbitrarily divested.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
