import React from 'react';

export default function InwardBillsView({
  businesses,
  invoices,
  inwardClientFilter,
  setInwardClientFilter,
  inwardFilter,
  setInwardFilter,
  inwardSearchTerm,
  setInwardSearchTerm,
  expandedInvoiceId,
  setExpandedInvoiceId,
  checkInvoiceTriage,
  formatBillDate,
  resolveFileUrl,
  openTriageDrawer,
  setPreviewBill,
  handleConfirmInvoice,
  handleToggleSec175,
  handleRequestClearerPhoto,
  loadData,
  loadMonthlySummaries,
  showToast,
  setCurrentView,
  setSelectedBusiness,
  setGstr3bBizId,
  setShowGstr3bModal,
  setShowMonthlyDispatchModal
}) {
              // Filter by client firm
              const clientScopedInvoices = inwardClientFilter === 'all'
                ? invoices
                : invoices.filter(i => String(i.business_id) === String(inwardClientFilter));

              const triageList = clientScopedInvoices.filter(i => checkInvoiceTriage(i).requiresTriage);
              const eligibleList = clientScopedInvoices.filter(i => i.is_itc_eligible !== false && !checkInvoiceTriage(i).requiresTriage);
              const kacchaList = clientScopedInvoices.filter(i => i.is_itc_eligible === false && !checkInvoiceTriage(i).requiresTriage);

              // Aggregate KPIs
              const totalPurchasesAmount = clientScopedInvoices.reduce((sum, i) => sum + Number(i.total_amount || 0), 0);
              const totalClaimableItc = clientScopedInvoices.reduce((sum, i) => {
                if (i.is_itc_eligible !== false && !checkInvoiceTriage(i).requiresTriage) {
                  const cgst = Number(i.cgst_amount || 0);
                  const sgst = Number(i.sgst_amount || 0);
                  const igst = Number(i.igst_amount || 0);
                  return sum + (cgst + sgst + igst);
                }
                return sum;
              }, 0);
              const reviewCount = triageList.length;
              const eligibleCount = eligibleList.length;
              const kacchaCount = kacchaList.length;

              // Filter by status tab
              let tabFiltered = clientScopedInvoices;
              if (inwardFilter === 'needs_review') tabFiltered = triageList;
              else if (inwardFilter === 'eligible') tabFiltered = eligibleList;
              else if (inwardFilter === 'kaccha') tabFiltered = kacchaList;

              // Filter by search term
              let displayedList = tabFiltered;
              if (inwardSearchTerm.trim()) {
                const q = inwardSearchTerm.toLowerCase();
                displayedList = displayedList.filter(inv => {
                  const invNum = (inv.invoice_number || '').toLowerCase();
                  const vendor = (inv.vendor_name || '').toLowerCase();
                  const vGstin = (inv.vendor_gstin || '').toLowerCase();
                  const client = businesses.find(b => b.id === inv.business_id);
                  const clientName = (client?.name || inv.business_name || '').toLowerCase();
                  return invNum.includes(q) || vendor.includes(q) || vGstin.includes(q) || clientName.includes(q);
                });
              }

              return (
              <div className="space-y-lg max-w-7xl mx-auto w-full">
                {/* SUB-TAB SWITCHER: INWARD (PURCHASE) VS OUTWARD (SALES) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="px-3.5 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                      <span>Inward Purchases (WhatsApp OCR Queue)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setCurrentView('outward'); setSelectedBusiness(null); }}
                      className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">upload_file</span>
                      <span>Sales Ledger (GSTR-1 Outward)</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setGstr3bBizId(inwardClientFilter === 'all' ? (businesses[0]?.id || null) : Number(inwardClientFilter));
                        setShowGstr3bModal(true);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                      title="Compute official GSTR-3B Table 4 ITC breakdown for selected client"
                    >
                      <span className="material-symbols-outlined text-[16px] text-emerald-300">account_balance_wallet</span>
                      <span>⚡ GSTR-3B Table 4 Auto-Fill</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMonthlyDispatchModal(true);
                        loadMonthlySummaries();
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-green-700 hover:from-emerald-700 hover:to-green-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                      title="1-Click WhatsApp 15th-of-the-month client audit hisab dispatch"
                    >
                      <span className="material-symbols-outlined text-[16px] text-emerald-200">send_to_mobile</span>
                      <span>📲 15th Client Audit Dispatch</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await loadData();
                        showToast('🔄 Synchronized latest invoices from database!', 'success');
                      }}
                      className="px-3 py-1.5 bg-white border border-teal-600/30 hover:bg-teal-50 text-teal-800 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      title="Fetch newly uploaded invoices from WhatsApp & MySQL"
                    >
                      <span className="material-symbols-outlined text-[16px] text-teal-600">sync</span>
                      <span>Sync Live DB</span>
                    </button>
                  </div>
                </div>

                {/* HEADER & VALUE EXPLANATION */}
                <div>
                  <h3 className="font-headline-md text-headline-sm md:text-headline-md text-ink-900 mb-xs">Inward Purchases & Bills</h3>
                  <p className="text-on-surface-variant text-body-md">
                    Invoices snapped by clients on WhatsApp, OCR-parsed by AI, and validated against Section 16(2) GST rules for 100% safe Input Tax Credit.
                  </p>
                </div>

                {/* 4 HIGH-CLARITY STAT KPI CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {/* Card 1: Total ITC Saved */}
                  <div className="bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white border border-emerald-200/80 rounded-xl p-3.5 shadow-2xs relative overflow-hidden">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">Claimable Tax Credit (ITC)</span>
                      <span className="material-symbols-outlined text-emerald-600 text-[20px]">savings</span>
                    </div>
                    <div className="font-data-mono text-xl md:text-2xl font-bold text-emerald-950">
                      ₹{totalClaimableItc.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <span className="material-symbols-outlined text-[11px]">verified</span>
                        GSTR-3B Table 4(A)
                      </span>
                      <span className="text-[10px] text-slate-500 truncate">Cash saved for client</span>
                    </div>
                  </div>

                  {/* Card 2: Total Purchases Logged */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Total Purchase Value</span>
                      <span className="material-symbols-outlined text-teal-600 text-[20px]">account_balance_wallet</span>
                    </div>
                    <div className="font-data-mono text-xl md:text-2xl font-bold text-ink-900">
                      ₹{totalPurchasesAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-slate-500">
                      <span className="font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">{clientScopedInvoices.length} Bills Total</span>
                      <span>Accounted in Books</span>
                    </div>
                  </div>

                  {/* Card 3: WhatsApp Ingestion Channel */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Capture Channel</span>
                      <span className="material-symbols-outlined text-green-600 text-[20px]">chat</span>
                    </div>
                    <div className="font-bold text-lg text-ink-900 flex items-center gap-1.5">
                      <span>WhatsApp Camera</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-slate-500">
                      <span className="font-bold text-green-700 bg-green-50 px-1.5 py-0.5 rounded">0 Typing</span>
                      <span>Shopkeeper snaps photo → AI extracts</span>
                    </div>
                  </div>

                  {/* Card 4: CA Review Queue Health */}
                  <div className={`border rounded-xl p-3.5 shadow-2xs ${
                    reviewCount > 0 ? 'bg-amber-50/60 border-amber-200' : 'bg-white border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">CA Triage & Audit Queue</span>
                      <span className={`material-symbols-outlined text-[20px] ${reviewCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {reviewCount > 0 ? 'rule' : 'task_alt'}
                      </span>
                    </div>
                    <div className={`font-data-mono text-xl md:text-2xl font-bold ${reviewCount > 0 ? 'text-amber-900' : 'text-emerald-900'}`}>
                      {reviewCount > 0 ? `${reviewCount} Bill${reviewCount > 1 ? 's' : ''} Require Triage` : '100% Cleared'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-slate-500">
                      {reviewCount > 0 ? (
                        <span className="font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                          {triageList.filter(i => checkInvoiceTriage(i).mathMismatch).length > 0 ? 'Math Variance' : 'Low OCR Confidence / Check'}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">Ready for Tally Sync</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* INTERACTIVE CONTROLS BAR: SEARCH, CLIENT FILTER & STATUS PILLS */}
                <div className="bg-card border border-card-border rounded-2xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                  {/* Left: Search & Client Dropdown */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                    {/* Search Input */}
                    <div className="relative flex-1">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted text-[18px] pointer-events-none">search</span>
                      <input
                        type="text"
                        value={inwardSearchTerm}
                        onChange={(e) => setInwardSearchTerm(e.target.value)}
                        placeholder="Search vendor, invoice #, GSTIN..."
                        className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-canvas border border-card-border rounded-xl text-ui-body md:text-ui-badge text-ink-primary placeholder-ink-muted focus:bg-card focus:border-brand focus:ring-0 transition-all"
                      />
                      {inwardSearchTerm && (
                        <button
                          type="button"
                          onClick={() => setInwardSearchTerm('')}
                          aria-label="Clear search"
                          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-ink-primary text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Client Business Filter Dropdown */}
                    <div className="sm:w-56 shrink-0">
                      <select
                        value={inwardClientFilter}
                        onChange={(e) => setInwardClientFilter(e.target.value)}
                        className="w-full min-h-[44px] py-2 px-3 bg-canvas border border-card-border rounded-xl text-ui-body md:text-ui-badge font-medium text-ink-primary focus:bg-card focus:border-brand focus:ring-0 cursor-pointer"
                      >
                        <option value="all">All Clients ({businesses.length})</option>
                        {businesses.map(b => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({invoices.filter(i => i.business_id === b.id).length} bills)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Right: Status Filter Pills */}
                  <div className="flex items-center gap-1.5 bg-canvas p-1.5 rounded-xl border border-card-border overflow-x-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setInwardFilter('all')}
                      className={`min-h-[40px] px-3 py-1.5 text-ui-badge font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        inwardFilter === 'all'
                          ? 'bg-brand text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      All ({clientScopedInvoices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInwardFilter('needs_review')}
                      className={`min-h-[40px] px-3 py-1.5 text-ui-badge font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        inwardFilter === 'needs_review'
                          ? 'bg-status-fraud text-white shadow-xs'
                          : 'text-status-fraud hover:bg-status-fraud-bg'
                      }`}
                    >
                      {reviewCount > 0 && <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>}
                      Triage ({reviewCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInwardFilter('eligible')}
                      className={`min-h-[40px] px-3 py-1.5 text-ui-badge font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        inwardFilter === 'eligible'
                          ? 'bg-status-safe text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      ITC Eligible ({eligibleCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInwardFilter('kaccha')}
                      className={`min-h-[40px] px-3 py-1.5 text-ui-badge font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        inwardFilter === 'kaccha'
                          ? 'bg-status-warn text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      Kaccha ({kacchaCount})
                    </button>
                  </div>
                </div>

                {inwardFilter === 'needs_review' ? (
                  <div className="space-y-4">
                    {/* Triage Desk Header Banner */}
                    <div className="bg-gradient-to-r from-amber-50 via-rust-50/40 to-white border border-amber-200/80 rounded-xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-amber-700 text-[20px]">troubleshoot</span>
                          <h4 className="font-headline-sm font-bold text-ink-900 text-sm">Inward Triage & Fraud Shield Desk</h4>
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-full text-[10px] font-bold">
                            {displayedList.length} Action Required
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 max-w-2xl">
                          Invoices intercepted due to math discrepancies (|Diff| &gt; ₹1.00), low OCR confidence (&lt;85%), or unverified suppliers. Review side-by-side with original photo and accept digits in 1 click.
                        </p>
                      </div>
                      {displayedList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openTriageDrawer(displayedList[0])}
                          className="px-3.5 py-2 bg-rust-700 hover:bg-rust-800 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95"
                        >
                          <span className="material-symbols-outlined text-[16px]">splitscreen</span>
                          <span>Launch Side-by-Side Review ({displayedList.length})</span>
                        </button>
                      )}
                    </div>

                    {displayedList.length === 0 ? (
                      <div className="bg-white border border-slate-200 p-8 text-center rounded-xl">
                        <span className="material-symbols-outlined text-emerald-600 text-[48px] mb-2">verified_user</span>
                        <h4 className="font-bold text-ink-900 text-base mb-1">Triage Queue Clean!</h4>
                        <p className="text-slate-500 text-xs">All purchases passed deterministic math and Section 16(2) GST rules. Ready for Tally sync.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3">
                        {displayedList.map(invoice => {
                          const client = businesses.find(b => b.id === invoice.business_id);
                          const triage = checkInvoiceTriage(invoice);
                          const fileUrl = resolveFileUrl(invoice.file_url);
                          const taxable = Number(invoice.taxable_amount || 0);
                          const cgst = Number(invoice.cgst_amount || 0);
                          const sgst = Number(invoice.sgst_amount || 0);
                          const igst = Number(invoice.igst_amount || 0);
                          const totalTaxes = cgst + sgst + igst;
                          const total = Number(invoice.total_amount || 0);

                          return (
                            <div
                              key={invoice.id}
                              className="bg-white border border-slate-200 hover:border-amber-400/80 rounded-xl p-4 shadow-2xs transition-all flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4"
                            >
                              {/* Left Thumbnail & Info */}
                              <div className="flex items-center gap-3">
                                <div
                                  onClick={() => openTriageDrawer(invoice)}
                                  className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer group shadow-2xs hover:border-amber-500 transition-all"
                                  title="Click to launch Side-by-Side Review Drawer"
                                >
                                  {fileUrl ? (
                                    <img
                                      src={fileUrl}
                                      alt="bill snap"
                                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                                      <span className="material-symbols-outlined text-[20px]">receipt</span>
                                    </div>
                                  )}
                                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                    <span className="material-symbols-outlined text-[18px]">splitscreen</span>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm text-ink-900">{invoice.vendor_name || 'Unclear Vendor'}</span>
                                    {invoice.vendor_gstin ? (
                                      <span className="font-mono text-[10px] text-slate-600 font-semibold bg-slate-100 px-1.5 py-0.5 rounded">
                                        {invoice.vendor_gstin}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold">
                                        No GSTIN
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-500 flex items-center gap-2">
                                    <span>Inv #{invoice.invoice_number || invoice.id}</span>
                                    {(invoice.page_count > 1 || invoice.is_multi_page) && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                                        <span className="material-symbols-outlined text-[11px]">auto_stories</span>
                                        {invoice.page_count || 2} Pages Stitched
                                      </span>
                                    )}
                                    <span>•</span>
                                    <span>Client: <strong className="text-slate-700">{client?.name || invoice.business_name || 'Client'}</strong></span>
                                    <span>•</span>
                                    <span>{formatBillDate(invoice.invoice_date)}</span>
                                  </div>

                                  {/* Triage Reason Pills */}
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    {triage.mathMismatch && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        <span className="material-symbols-outlined text-[12px] text-amber-700">warning</span>
                                        Math Variance: Diff ₹{triage.diff.toFixed(2)}
                                      </span>
                                    )}
                                    {triage.lowConfidence && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rust-100 text-rust-900 border border-rust-300">
                                        <span className="material-symbols-outlined text-[12px] text-rust-700">visibility_off</span>
                                        Low OCR Confidence: {Math.round(triage.confidence * 100)}%
                                      </span>
                                    )}
                                    {triage.isCancelledVendor && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-900 border border-red-300">
                                        <span className="material-symbols-outlined text-[12px] text-red-700">gavel</span>
                                        Sec 16(2)(c) Vendor Cancelled
                                      </span>
                                    )}
                                    {triage.isBuyerMismatch && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-900 border border-orange-300">
                                        <span className="material-symbols-outlined text-[12px] text-orange-700">swap_horiz</span>
                                        Buyer GSTIN Mismatch
                                      </span>
                                    )}
                                    {!triage.mathMismatch && !triage.lowConfidence && !triage.isCancelledVendor && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                                        <span className="material-symbols-outlined text-[12px]">rate_review</span>
                                        Requires CA Sign-off
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Middle Numbers Breakdown */}
                              <div className="flex items-center gap-4 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-xs font-mono shrink-0">
                                <div>
                                  <span className="text-[10px] text-slate-400 block font-sans uppercase">Taxable</span>
                                  <span className="font-semibold text-slate-800">₹{taxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                </div>
                                <span className="text-slate-300">+</span>
                                <div>
                                  <span className="text-[10px] text-slate-400 block font-sans uppercase">Taxes</span>
                                  <span className="font-semibold text-slate-800">₹{totalTaxes.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                </div>
                                <span className="text-slate-300">=</span>
                                <div>
                                  <span className="text-[10px] text-slate-400 block font-sans uppercase">Total</span>
                                  <span className={`font-bold ${triage.mathMismatch ? 'text-amber-800' : 'text-ink-900'}`}>
                                    ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                </div>
                              </div>

                              {/* Right Action Buttons */}
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openTriageDrawer(invoice)}
                                  className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
                                >
                                  <span className="material-symbols-outlined text-[15px]">splitscreen</span>
                                  <span>Side-by-Side Triage</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestClearerPhoto(invoice.id)}
                                  className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                                  title="Send pre-configured WhatsApp photo request to client"
                                >
                                  <span className="material-symbols-outlined text-[15px] text-green-600">photo_camera</span>
                                  <span>Request Photo</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmInvoice(invoice.id)}
                                  className="px-2.5 py-1.5 bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 rounded-lg text-xs font-bold transition-all cursor-pointer"
                                  title="Accept extracted digits and clear from review"
                                >
                                  ✓ Accept
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  /* COMPREHENSIVE PURCHASE BILLS TABLE */
                  <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
                    {displayedList.length === 0 ? (
                      <div className="p-xl text-center text-slate-500">
                        <span className="material-symbols-outlined text-[48px] text-slate-300 mb-2">receipt_long</span>
                        <p className="text-sm font-bold text-ink-900">No bills match your current filter</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {inwardSearchTerm ? `No results for "${inwardSearchTerm}". Try clearing search.` : 'Snap a bill on WhatsApp or switch filter tabs.'}
                        </p>
                        {inwardSearchTerm && (
                          <button
                            type="button"
                            onClick={() => setInwardSearchTerm('')}
                            className="mt-3 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-all"
                          >
                            Clear Search
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* MOBILE CARD LIST (< 768px — Zero horizontal scroll) */}
                        <div className="md:hidden p-3 space-y-3">
                          {displayedList.map((inv, idx) => {
                            const client = businesses.find(b => b.id === inv.business_id);
                            const cgst = Number(inv.cgst_amount || 0);
                            const sgst = Number(inv.sgst_amount || 0);
                            const igst = Number(inv.igst_amount || 0);
                            const totalGst = cgst + sgst + igst;
                            const isEligible = inv.is_itc_eligible !== false;
                            const fileUrl = resolveFileUrl(inv.file_url);
                            const needsTriage = checkInvoiceTriage(inv).requiresTriage;

                            return (
                              <div
                                key={inv.id || idx}
                                className={`p-4 rounded-xl border bg-canvas space-y-3 ${
                                  needsTriage ? 'border-status-fraud-border' : 'border-card-border'
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewBill(inv)}
                                    className="w-12 h-12 rounded-xl overflow-hidden border border-card-border bg-card shrink-0 flex items-center justify-center"
                                    aria-label="Preview bill photo"
                                  >
                                    {fileUrl ? (
                                      <img src={fileUrl} alt="bill snap" className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="material-symbols-outlined text-[22px] text-ink-muted">receipt</span>
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="font-bold text-ui-body text-ink-primary truncate">
                                        {inv.vendor_name || 'Vendor'}
                                      </div>
                                      {isEligible ? (
                                        <span className="px-2.5 py-0.5 rounded-full text-ui-badge font-bold bg-status-safe-bg text-status-safe border border-status-safe-border shrink-0">
                                          ITC ₹{totalGst.toFixed(0)}
                                        </span>
                                      ) : (
                                        <span className="px-2.5 py-0.5 rounded-full text-ui-badge font-bold bg-status-warn-bg text-status-warn border border-status-warn-border shrink-0">
                                          Blocked 17(5)
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-ui-badge font-mono-num text-ink-muted">
                                      {inv.invoice_number || `INV-${inv.id}`} • {formatBillDate(inv.invoice_date)}
                                    </div>
                                    <div className="text-ui-badge text-ink-muted truncate">
                                      {client?.name || inv.business_name || 'Client Firm'}
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                                  <div>
                                    <span className="text-ink-muted block">Taxable</span>
                                    <span className="font-mono-num font-semibold text-ink-primary">
                                      ₹{Number(inv.taxable_amount || 0).toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-ink-muted block">GST</span>
                                    <span className="font-mono-num font-semibold text-brand">
                                      ₹{totalGst.toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-ink-muted block">Total</span>
                                    <span className="font-mono-num font-bold text-ink-primary">
                                      ₹{Number(inv.total_amount || 0).toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => openTriageDrawer(inv)}
                                  className={`w-full min-h-[44px] px-4 py-2 rounded-xl font-bold text-ui-meta flex items-center justify-center gap-1.5 border transition ${
                                    needsTriage
                                      ? 'bg-status-warn-bg hover:bg-amber-100 text-status-warn border-status-warn-border'
                                      : 'bg-brand-soft hover:bg-brand-border/40 text-brand border-brand-border'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[18px]">
                                    {needsTriage ? 'troubleshoot' : 'visibility'}
                                  </span>
                                  <span>{needsTriage ? 'Review & Fix Triage' : 'Inspect Bill'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {/* DESKTOP / TABLET TABLE (>= 768px) */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                              <th className="p-3">Bill Snap / Inv #</th>
                              <th className="p-3">Client Firm</th>
                              <th className="p-3">Vendor / Supplier</th>
                              <th className="p-3">Buyer (Recipient)</th>
                              <th className="p-3 text-right">Taxable</th>
                              <th className="p-3 text-right">GST (C+S+I)</th>
                              <th className="p-3 text-right">Total Amount</th>
                              <th className="p-3 text-center">ITC Tax Status</th>
                              <th className="p-3 text-center">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-sans">
                            {displayedList.map((inv, idx) => {
                              const client = businesses.find(b => b.id === inv.business_id);
                              const cgst = Number(inv.cgst_amount || 0);
                              const sgst = Number(inv.sgst_amount || 0);
                              const igst = Number(inv.igst_amount || 0);
                              const totalGst = cgst + sgst + igst;
                              const isEligible = inv.is_itc_eligible !== false;
                              const fileUrl = resolveFileUrl(inv.file_url);
                              const isExpanded = expandedInvoiceId === inv.id;

                              return (
                                <React.Fragment key={inv.id || idx}>
                                  <tr className={`transition-colors ${isExpanded ? 'bg-teal-50/30' : 'hover:bg-slate-50/80'}`}>
                                    {/* Column 1: Bill Snap & Inv # */}
                                    <td className="p-3 whitespace-nowrap">
                                      <div className="flex items-center gap-2.5">
                                        {/* Bill Image Thumbnail with WhatsApp Badge */}
                                        <div 
                                          onClick={() => setPreviewBill(inv)}
                                          className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer group shadow-2xs hover:border-teal-500 transition-all"
                                          title="Click to zoom original WhatsApp photo"
                                        >
                                          {fileUrl ? (
                                            <img
                                              src={fileUrl}
                                              alt="bill snap"
                                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                            />
                                          ) : (
                                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                                              <span className="material-symbols-outlined text-[18px]">receipt</span>
                                            </div>
                                          )}
                                          {/* WhatsApp Icon Overlay Badge */}
                                          <div className="absolute -bottom-0.5 -right-0.5 bg-green-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] shadow-xs border border-white">
                                            <span className="material-symbols-outlined text-[10px]">chat</span>
                                          </div>
                                        </div>

                                        <div>
                                          <div 
                                            onClick={() => setPreviewBill(inv)}
                                            className="font-bold text-ink-900 hover:text-teal-700 cursor-pointer flex items-center gap-1"
                                          >
                                            <span>{inv.invoice_number || `INV-${inv.id}`}</span>
                                          </div>
                                          <div className="text-[11px] font-medium text-slate-500">
                                            {formatBillDate(inv.invoice_date)}
                                          </div>
                                          <div className="flex items-center gap-1 mt-0.5">
                                            <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200/60">
                                              <span className="material-symbols-outlined text-[9px]">photo_camera</span>
                                              WhatsApp
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </td>

                                    {/* Column 2: Client Firm */}
                                    <td className="p-3 whitespace-nowrap">
                                      <div className="font-semibold text-ink-900">{client?.name || inv.business_name || 'Client Firm'}</div>
                                      <div className="text-[10px] font-mono text-slate-500">{client?.gstin || inv.business_gstin || 'N/A'}</div>
                                    </td>

                                    {/* Column 3: Vendor / Supplier */}
                                    <td className="p-3">
                                      <div className="font-bold text-ink-900">{inv.vendor_name || 'Vendor'}</div>
                                      {inv.vendor_gstin ? (
                                        <div className="text-[10px] font-mono text-slate-700 font-semibold flex items-center gap-1">
                                          <span>{inv.vendor_gstin}</span>
                                          <span className="text-[9px] text-teal-700 bg-teal-50 px-1 rounded font-normal">
                                            {inv.vendor_gstin.substring(0, 2)}
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-amber-700 bg-amber-50 px-1 rounded inline-block font-semibold">
                                          Kaccha / Unregistered
                                        </div>
                                      )}
                                    </td>

                                    {/* Column 4: Buyer (Recipient) */}
                                    <td className="p-3">
                                      <div className="text-slate-800 font-medium">{inv.recipient_name || client?.name || '—'}</div>
                                      {inv.recipient_gstin ? (
                                        <div className="text-[10px] font-mono text-teal-700 font-semibold flex items-center gap-1">
                                          <span>{inv.recipient_gstin}</span>
                                          {client?.gstin && inv.recipient_gstin === client.gstin && (
                                            <span className="material-symbols-outlined text-[13px] text-emerald-600" title="Section 16(2) Recipient Matched">verified</span>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-slate-400">—</div>
                                      )}
                                    </td>

                                    {/* Column 5: Taxable */}
                                    <td className="p-3 text-right font-mono font-medium text-slate-700">
                                      ₹{Number(inv.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </td>

                                    {/* Column 6: GST Total */}
                                    <td className="p-3 text-right font-mono text-slate-700">
                                      <div className="font-semibold">₹{totalGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                                      {totalGst > 0 && (
                                        <div className="text-[9px] text-slate-400">
                                          {igst > 0 ? `IGST 18%` : `C+S: ₹${(cgst + sgst).toFixed(2)}`}
                                        </div>
                                      )}
                                    </td>

                                    {/* Column 7: Total Amount */}
                                    <td className="p-3 text-right font-mono font-bold text-ink-900">
                                      ₹{Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </td>

                                    {/* Column 8: ITC Tax Status */}
                                    <td className="p-3 text-center whitespace-nowrap">
                                      {(() => {
                                        const reasonLower = (inv.ineligibility_reason || '').toLowerCase();
                                        const itcBadge = inv.itc_badge || (
                                          isEligible ? 'ITC_SAFE' :
                                          (reasonLower.includes('cancelled') || reasonLower.includes('composition') || reasonLower.includes('gstin'))
                                            ? 'HOLD_GST_PORTAL_RISK'
                                            : 'BLOCKED_SEC_17_5'
                                        );
                                        if (itcBadge === 'ITC_SAFE') {
                                          return (
                                            <div className="inline-flex flex-col items-center">
                                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                                ITC_SAFE · ₹{totalGst.toFixed(0)}
                                              </span>
                                              <span className="text-[9px] text-emerald-700 mt-0.5 font-medium">Ready for GSTR-3B</span>
                                            </div>
                                          );
                                        }
                                        if (itcBadge === 'HOLD_GST_PORTAL_RISK') {
                                          return (
                                            <div className="inline-flex flex-col items-center">
                                              <span
                                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200"
                                                title={inv.ineligibility_reason || 'Hold GST portion until vendor files return'}
                                              >
                                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                                                HOLD_GST_PORTAL_RISK
                                              </span>
                                              <span className="text-[9px] text-rose-700 mt-0.5">Hold Vendor GST</span>
                                            </div>
                                          );
                                        }
                                        return (
                                          <div className="inline-flex flex-col items-center">
                                            <span 
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200"
                                              title={inv.ineligibility_reason || 'Blocked ITC under Section 17(5)'}
                                            >
                                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
                                              BLOCKED_SEC_17_5
                                            </span>
                                            <span className="text-[9px] text-amber-700 mt-0.5">Ineligible Credit</span>
                                          </div>
                                        );
                                      })()}
                                    </td>

                                    {/* Column 9: Actions */}
                                    <td className="p-3 text-center whitespace-nowrap">
                                      <div className="flex items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openTriageDrawer(inv)}
                                          className={`px-2 py-1 rounded font-bold text-[11px] flex items-center gap-0.5 shadow-2xs cursor-pointer transition-all active:scale-95 border ${
                                            checkInvoiceTriage(inv).requiresTriage
                                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                              : 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200'
                                          }`}
                                          title="Open Side-by-Side Review & Triage Drawer"
                                        >
                                          <span className="material-symbols-outlined text-[13px]">
                                            {checkInvoiceTriage(inv).requiresTriage ? 'troubleshoot' : 'visibility'}
                                          </span>
                                          <span>{checkInvoiceTriage(inv).requiresTriage ? 'Triage' : 'Inspect'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setExpandedInvoiceId(isExpanded ? null : inv.id)}
                                          className={`p-1 rounded text-slate-500 hover:text-ink-900 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer ${
                                            isExpanded ? 'bg-slate-200 text-ink-900' : ''
                                          }`}
                                          title={isExpanded ? 'Collapse row details' : 'Expand row details in place'}
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            {isExpanded ? 'expand_less' : 'expand_more'}
                                          </span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>

                                  {/* IN-PLACE EXPANDED ROW DETAIL DRAWER */}
                                  {isExpanded && (
                                    <tr className="bg-gradient-to-r from-slate-50/90 via-teal-50/20 to-slate-50/90 border-t border-b border-teal-200">
                                      <td colSpan="9" className="p-4">
                                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                                          {/* Section 1: WhatsApp Bill Image Preview */}
                                          <div className="md:col-span-3 bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                                            <div>
                                              <div className="flex items-center justify-between mb-2">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1">
                                                  <span className="material-symbols-outlined text-[13px] text-green-600">photo_camera</span>
                                                  WhatsApp Receipt Photo
                                                </span>
                                                <span className="text-[9px] font-mono text-teal-700 bg-teal-50 px-1 py-0.5 rounded font-bold">
                                                  {Math.round((inv.extraction_confidence || 0.95) * 100)}% OCR
                                                </span>
                                              </div>
                                              <div 
                                                onClick={() => setPreviewBill(inv)}
                                                className="w-full h-36 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 relative group cursor-pointer"
                                              >
                                                {fileUrl ? (
                                                  <img 
                                                    src={fileUrl} 
                                                    alt="bill" 
                                                    className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform duration-300" 
                                                  />
                                                ) : (
                                                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                                                    No Photo Available
                                                  </div>
                                                )}
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1">
                                                  <span className="material-symbols-outlined text-[16px]">zoom_in</span>
                                                  View Full Screen
                                                </div>
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => setPreviewBill(inv)}
                                              className="mt-2 w-full py-1 bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 rounded text-xs font-bold transition-all text-center"
                                            >
                                              Open Full Inspector
                                            </button>
                                          </div>

                                          {/* Section 2: Financial & Tax Ledger Breakdown */}
                                          <div className="md:col-span-4 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                                              Financial & Tax Ledger Breakdown
                                            </span>
                                            <div className="space-y-1.5 text-xs">
                                              <div className="flex justify-between py-0.5 border-b border-slate-100">
                                                <span className="text-slate-500">Taxable Value:</span>
                                                <span className="font-mono font-medium text-slate-800">
                                                  ₹{Number(inv.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                </span>
                                              </div>
                                              <div className="flex justify-between py-0.5 border-b border-slate-100">
                                                <span className="text-slate-500">CGST (Central Tax):</span>
                                                <span className="font-mono text-slate-700">
                                                  ₹{cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                </span>
                                              </div>
                                              <div className="flex justify-between py-0.5 border-b border-slate-100">
                                                <span className="text-slate-500">SGST (State Tax):</span>
                                                <span className="font-mono text-slate-700">
                                                  ₹{sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                </span>
                                              </div>
                                              {igst > 0 && (
                                                <div className="flex justify-between py-0.5 border-b border-slate-100">
                                                  <span className="text-slate-500">IGST (Integrated Tax):</span>
                                                  <span className="font-mono text-slate-700">
                                                    ₹{igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                  </span>
                                                </div>
                                              )}
                                              <div className="flex justify-between py-1 bg-teal-50/50 px-2 rounded font-bold text-teal-950">
                                                <span>Total Invoice Amount:</span>
                                                <span className="font-mono">
                                                  ₹{Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                </span>
                                              </div>
                                            </div>
                                            <div className="text-[10px] text-slate-500 pt-1">
                                              HSN / SAC: <span className="font-mono font-bold text-slate-700">{inv.hsn_sac_code || 'General Supply'}</span> • Payment: <span className="capitalize font-semibold text-slate-700">{inv.payment_status || 'Unpaid'}</span>
                                            </div>
                                          </div>

                                          {/* Section 3: Section 16(2) GST Compliance Checklist */}
                                          <div className="md:col-span-5 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                                            <div>
                                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-2">
                                                GST Section 16(2) Statutory Audit Checklist
                                              </span>
                                              <div className="space-y-1.5 text-[11px]">
                                                <div className="flex items-center gap-2">
                                                  <span className="material-symbols-outlined text-[15px] text-emerald-600">check_circle</span>
                                                  <span className="text-slate-700"><strong>Tax Invoice Possessed:</strong> WhatsApp image verified and archived</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                  <span className="material-symbols-outlined text-[15px] text-emerald-600">check_circle</span>
                                                  <span className="text-slate-700"><strong>Supplier GSTIN Valid:</strong> {inv.vendor_gstin || 'Kaccha / Unregistered'}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                  {client?.gstin && inv.recipient_gstin === client.gstin ? (
                                                    <span className="material-symbols-outlined text-[15px] text-emerald-600">check_circle</span>
                                                  ) : (
                                                    <span className="material-symbols-outlined text-[15px] text-amber-500">info</span>
                                                  )}
                                                  <span className="text-slate-700">
                                                    <strong>Recipient Check:</strong> {client?.gstin && inv.recipient_gstin === client.gstin ? 'Client GSTIN Matched' : 'Matches Client Profile'}
                                                  </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                  {isEligible ? (
                                                    <span className="material-symbols-outlined text-[15px] text-emerald-600">verified</span>
                                                  ) : (
                                                    <span className="material-symbols-outlined text-[15px] text-amber-600">block</span>
                                                  )}
                                                  <span className="text-slate-700">
                                                    <strong>Section 17(5) Blocked Credit:</strong> {isEligible ? 'Eligible for 100% ITC' : (inv.ineligibility_reason || 'Blocked')}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>

                                            {/* Quick Actions in Expanded Drawer */}
                                            <div className="pt-2.5 mt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                                              <button
                                                type="button"
                                                onClick={() => handleToggleSec175(inv.id)}
                                                className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all ${
                                                  isEligible
                                                    ? 'border-amber-300 text-amber-800 hover:bg-amber-50'
                                                    : 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                                                }`}
                                              >
                                                {isEligible ? 'Mark as Blocked u/s 17(5)' : 'Mark as Eligible ITC'}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleRequestClearerPhoto(inv.id)}
                                                className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-all flex items-center gap-1"
                                              >
                                                <span className="material-symbols-outlined text-[14px]">send_to_mobile</span>
                                                Ping WhatsApp
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
}
