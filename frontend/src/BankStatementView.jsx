import React, { useState, useEffect } from 'react';

export default function BankStatementView({ 
  selectedBusiness, 
  businesses = [], 
  onSelectBusiness: _onSelectBusiness,
  showToast = (msg, _type) => console.log(msg),
  API_BASE_URL = 'http://localhost:5001/api',
  authFetch
}) {
  const [loading, setLoading] = useState(false);
  const [statementData, setStatementData] = useState(null);
  const [filterMode, setFilterMode] = useState('ALL');
  const [filterStatus, _setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBank, setActiveBank] = useState('HDFC');
  const [showXmlModal, setShowXmlModal] = useState(false);
  const [xmlContent, setXmlContent] = useState('');
  const [pushingToTally, setPushingToTally] = useState(false);
  const [showPdfUnlockModal, setShowPdfUnlockModal] = useState(false);
  const [pendingPdfPayload, setPendingPdfPayload] = useState(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfUnlockError, setPdfUnlockError] = useState('');

  const currentBusiness = selectedBusiness || businesses[0] || null;

  // Fetch statement data
  const loadStatement = async () => {
    if (!currentBusiness?.id) return;
    setLoading(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/bank-statements/${currentBusiness.id}`);
      const data = await res.json();
      if (data.success && data.statement) {
        setStatementData(data.statement);
      }
    } catch (err) {
      console.warn('Error loading bank statement:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatement();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBusiness?.id]);

  // Handle parsing a sample or new statement
  const handleParseSample = async (bankType) => {
    setActiveBank(bankType);
    setLoading(true);
    try {
      const bankName = bankType === 'HDFC' 
        ? 'HDFC Bank Current Account' 
        : bankType === 'ICICI' 
          ? 'ICICI Smart Business Account' 
          : 'State Bank of India Current A/c';

      const res = await authFetch(`${API_BASE_URL}/bank-statements/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bank_name: bankName,
          business_id: currentBusiness.id
        })
      });
      const data = await res.json();
      if (data.success) {
        setStatementData(prev => ({
          ...prev,
          bank_name: bankName,
          transactions: data.transactions,
          metrics: {
            ...prev?.metrics,
            total_transactions: data.transactions.length,
            auto_mapped_count: data.transactions.filter(t => t.status === 'auto_matched').length,
            needs_review_count: data.transactions.filter(t => t.status === 'needs_review').length
          }
        }));
        showToast(`⚡ AI Narration Engine parsed ${data.transactions.length} entries for ${bankName}!`, 'success');
      }
    } catch (err) {
      showToast('Error parsing statement: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const submitPdfParse = async (payload, password = '') => {
    setLoading(true);
    setPdfUnlockError('');
    try {
      const res = await authFetch(`${API_BASE_URL}/bank-statements/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          pdf_password: password || undefined
        })
      });
      const data = await res.json();
      if (res.status === 422 && data.requires_password) {
        setPendingPdfPayload(payload);
        setShowPdfUnlockModal(true);
        if (password) setPdfUnlockError(data.error || 'Incorrect password');
        return;
      }
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to parse bank PDF', 'error');
        return;
      }
      setStatementData(prev => ({
        ...prev,
        bank_name: payload.bank_name,
        transactions: data.transactions,
        metrics: {
          ...prev?.metrics,
          total_transactions: data.transactions.length,
          auto_mapped_count: data.transactions.filter(t => t.status === 'auto_matched').length,
          needs_review_count: data.transactions.filter(t => t.status === 'needs_review').length
        }
      }));
      setShowPdfUnlockModal(false);
      setPendingPdfPayload(null);
      setPdfPassword('');
      showToast(
        password
          ? `Unlocked & parsed ${data.transactions.length} entries from ${payload.file_name}`
          : `Parsed ${data.transactions.length} entries from ${payload.file_name}`,
        'success'
      );
    } catch (err) {
      showToast('Error parsing PDF: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleBankPdfUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentBusiness?.id) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const b64 = result.includes(',') ? result.split(',')[1] : result;
      const bankName = activeBank === 'HDFC'
        ? 'HDFC Bank Current Account'
        : activeBank === 'ICICI'
          ? 'ICICI Smart Business Account'
          : 'State Bank of India Current A/c';
      submitPdfParse({
        business_id: currentBusiness.id,
        bank_name: bankName,
        file_name: file.name,
        file_base64: b64
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Quick Accept / Verify Transaction
  const handleVerifyTxn = async (txnId) => {
    try {
      await authFetch(`${API_BASE_URL}/bank-statements/transaction/${txnId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'verified' })
      });
      setStatementData(prev => ({
        ...prev,
        transactions: prev.transactions.map(t => t.id === txnId ? { ...t, status: 'verified' } : t)
      }));
      showToast('Transaction verified and locked for Tally.', 'success');
    } catch (_err) {
      showToast('Failed to update transaction', 'error');
    }
  };

  // Change suggested ledger
  const handleLedgerChange = (txnId, newLedger) => {
    setStatementData(prev => ({
      ...prev,
      transactions: prev.transactions.map(t => t.id === txnId ? { ...t, suggested_ledger: newLedger, status: 'verified' } : t)
    }));
    showToast(`Ledger updated to "${newLedger}"`, 'info');
  };

  // Push to Tally Prime
  const handlePushToTally = async () => {
    setPushingToTally(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/bank-statements/${currentBusiness.id}/push-tally`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success) {
        setXmlContent(data.tally_xml_payload);
        showToast(data.message, 'success');
        setShowXmlModal(true);
      }
    } catch (err) {
      showToast('Tally sync error: ' + err.message, 'error');
    } finally {
      setPushingToTally(false);
    }
  };

  // Filter transactions
  const txns = statementData?.transactions || [];
  const filteredTxns = txns.filter(t => {
    if (filterMode !== 'ALL' && t.payment_mode !== filterMode) return false;
    if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        t.raw_narration?.toLowerCase().includes(q) ||
        t.clean_entity?.toLowerCase().includes(q) ||
        t.suggested_ledger?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const metrics = statementData?.metrics || {
    total_transactions: txns.length,
    auto_mapped_count: txns.filter(t => t.status === 'auto_matched').length,
    needs_review_count: txns.filter(t => t.status === 'needs_review').length,
    mapping_accuracy_percent: txns.length > 0 ? 96 : 0,
    recoverable_itc_bank_charges: 0,
    rule37_settlements_linked: 0,
    rule37_saved_itc: 0
  };

  const debitTotal = txns
    .filter(t => String(t.type || t.txn_type || '').toUpperCase() === 'DEBIT' || Number(t.debit || 0) > 0)
    .reduce((sum, t) => sum + Number(t.amount || t.debit || 0), 0);
  const creditTotal = txns
    .filter(t => String(t.type || t.txn_type || '').toUpperCase() === 'CREDIT' || Number(t.credit || 0) > 0)
    .reduce((sum, t) => sum + Number(t.amount || t.credit || 0), 0);

  const getModeBadgeClass = (mode) => {
    switch (mode) {
      case 'UPI': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'NEFT': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'POS': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'ACH': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'Cheque': return 'bg-slate-100 text-slate-800 border-slate-300';
      default: return 'bg-teal-100 text-teal-800 border-teal-200';
    }
  };

  return (
    <div className="space-y-4 md:space-y-6 p-2 md:p-6 max-w-7xl mx-auto">
      {/* Top Banner / Context Header */}
      <div className="bg-card border border-card-border rounded-2xl p-4 md:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft text-brand text-ui-badge font-bold border border-brand-border">
              <span className="material-symbols-outlined text-[16px]">auto_fix_high</span>
              <span>AI Narration Engine</span>
            </div>
            <h1 className="font-headline-sm text-ui-title md:text-headline-md font-bold text-ink-primary">
              Bank Statement AI Parser
            </h1>
            <p className="text-ink-muted text-ui-meta max-w-2xl">
              Clean UPI, NEFT, ACH & POS bank narrations, auto-map Tally ledgers, and link payments to Rule 37.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePushToTally}
              disabled={pushingToTally}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white font-bold text-ui-badge shadow-xs transition-all active:scale-[0.98]"
            >
              <span className="material-symbols-outlined text-[18px]">sync_alt</span>
              <span>{pushingToTally ? 'Pushing...' : 'Push to Tally'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handlePushToTally();
                showToast('Tally XML Ready for Download!', 'info');
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-soft hover:bg-brand-border/40 text-brand font-bold text-ui-badge border border-brand-border transition-all"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              <span>Export XML</span>
            </button>
          </div>
        </div>

        {/* Bank Selection Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-card-border">
          <span className="text-ui-badge text-ink-muted font-semibold mr-1 flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">account_balance</span>
            Bank:
          </span>
          {['HDFC', 'ICICI', 'SBI'].map(bank => (
            <button
              key={bank}
              type="button"
              onClick={() => handleParseSample(bank)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-ui-badge font-bold border transition-colors ${
                activeBank === bank
                  ? 'bg-brand text-white border-brand shadow-xs'
                  : 'bg-canvas text-ink-muted border-card-border hover:bg-card-muted hover:text-ink-primary'
              }`}
            >
              {bank} Current A/c
            </button>
          ))}
          <label className="min-h-[44px] px-3.5 py-2 rounded-xl text-ui-badge font-bold border border-dashed border-brand text-brand bg-brand-soft/40 hover:bg-brand-soft cursor-pointer inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">upload_file</span>
            <span>Upload Bank PDF</span>
            <input type="file" accept=".pdf" onChange={handleBankPdfUpload} className="hidden" />
          </label>
          <div className="sm:ml-auto flex items-center gap-2 text-ui-badge text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full font-semibold">
            <span className="w-2 h-2 rounded-full bg-teal-600" />
            <span>Tally XML Export Ready</span>
          </div>
        </div>
      </div>

      {/* KPI Bento Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-card p-4 rounded-2xl border border-card-border shadow-xs">
          <div className="text-ink-muted text-ui-badge font-semibold">Total Processed</div>
          <div className="text-ui-title font-extrabold text-ink-primary mt-1 font-mono-num">
            {metrics.total_transactions} txns
          </div>
          <div className="text-ui-badge text-ink-muted mt-1 flex flex-wrap gap-x-2">
            <span className="text-status-fraud font-semibold font-mono-num">-₹{debitTotal.toLocaleString('en-IN')}</span>
            <span className="text-status-safe font-semibold font-mono-num">+₹{creditTotal.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-card-border shadow-xs">
          <div className="text-ink-muted text-ui-badge font-semibold">AI Accuracy</div>
          <div className="text-ui-title font-extrabold text-brand mt-1 flex items-center gap-1.5 font-mono-num">
            <span>{metrics.total_transactions > 0 ? `${metrics.mapping_accuracy_percent}%` : '—'}</span>
            {metrics.total_transactions > 0 && (
              <span className="material-symbols-outlined text-[20px] text-status-safe">verified</span>
            )}
          </div>
          <div className="text-ui-badge text-ink-muted mt-1">
            {metrics.auto_mapped_count || 0} mapped • {metrics.needs_review_count || 0} review
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-card-border shadow-xs">
          <div className="text-ink-muted text-ui-badge font-semibold">Rule 37 Saved</div>
          <div className="text-ui-title font-extrabold text-status-safe mt-1 font-mono-num">
            ₹{Number(metrics.rule37_saved_itc || 0).toLocaleString('en-IN')} ITC
          </div>
          <div className="text-ui-badge text-status-safe mt-1">
            {metrics.rule37_settlements_linked || 0} supplier clocks cleared
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-card-border shadow-xs">
          <div className="text-ink-muted text-ui-badge font-semibold">Bank Fee ITC</div>
          <div className="text-ui-title font-extrabold text-brand mt-1 font-mono-num">
            ₹{metrics.recoverable_itc_bank_charges}
          </div>
          <div className="text-ui-badge text-ink-muted mt-1">
            18% GST auto-tagged
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-card p-3.5 rounded-2xl border border-card-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <span className="text-ui-badge font-bold text-ink-muted mr-1 shrink-0">MODE:</span>
          {['ALL', 'UPI', 'NEFT', 'ACH', 'POS', 'Cheque', 'Bank Charge'].map(mode => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-ui-badge font-bold transition-all whitespace-nowrap border ${
                filterMode === mode
                  ? 'bg-brand text-white border-brand'
                  : 'bg-canvas text-ink-muted border-card-border hover:bg-card-muted hover:text-ink-primary'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted text-[18px] pointer-events-none">search</span>
          <input
            type="text"
            placeholder="Search narration, entity..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-ui-body md:text-ui-badge rounded-xl bg-canvas border border-card-border text-ink-primary placeholder-ink-muted focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Main Bank Statement Register (Mobile Cards < 768px | Desktop Table >= 768px) */}
      <div className="bg-card rounded-2xl border border-card-border shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-card-border bg-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-brand shrink-0">receipt_long</span>
            <h2 className="text-ui-meta font-bold text-ink-primary truncate">
              {statementData?.bank_name || 'HDFC Bank Current Account'}
            </h2>
            <span className="text-ui-badge px-2.5 py-0.5 rounded-full bg-brand-soft text-brand border border-brand-border font-mono-num font-bold shrink-0">
              {filteredTxns.length}
            </span>
          </div>

          <div className="text-ui-badge text-ink-muted font-mono-num shrink-0">
            A/c: <strong>{statementData?.account_number || '•••• •••• 9102'}</strong>
          </div>
        </div>

        {/* MOBILE CARD LIST (< 768px) */}
        <div className="md:hidden p-3 space-y-3">
          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                  <div className="flex justify-between">
                    <div className="h-4 bg-slate-200 rounded w-1/2" />
                    <div className="h-4 bg-slate-200 rounded w-20" />
                  </div>
                  <div className="h-10 bg-slate-100 rounded-lg w-full" />
                </div>
              ))}
            </div>
          ) : filteredTxns.map((txn) => {
            const isDebit = txn.type === 'DEBIT';
            return (
              <div key={txn.id} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-ui-body text-ink-primary truncate">{txn.clean_entity}</div>
                    <div className="text-ui-badge text-ink-muted font-mono-num truncate">{txn.raw_narration}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-bold font-mono-num text-ui-body ${isDebit ? 'text-status-fraud' : 'text-status-safe'}`}>
                      {isDebit ? '-' : '+'}₹{txn.amount.toLocaleString('en-IN')}
                    </div>
                    <span className={`inline-block px-2 py-0.5 rounded text-ui-badge font-bold border ${getModeBadgeClass(txn.payment_mode)}`}>
                      {txn.payment_mode}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-ui-badge font-semibold text-ink-muted block mb-1">Tally Ledger</label>
                  <select
                    value={txn.suggested_ledger}
                    onChange={(e) => handleLedgerChange(txn.id, e.target.value)}
                    className="w-full min-h-[44px] bg-card border border-card-border rounded-xl px-3 py-2 text-ui-body font-semibold text-ink-primary focus:outline-none focus:border-brand"
                  >
                    <option value={txn.suggested_ledger}>{txn.suggested_ledger}</option>
                    <option value="Sundry Creditors - General">Sundry Creditors - General</option>
                    <option value="Sundry Debtors - Trade">Sundry Debtors - Trade</option>
                    <option value="Direct Sales - POS Clearing">Direct Sales - POS Clearing</option>
                    <option value="Duties & Taxes - GST Electronic Cash">Duties & Taxes - GST Electronic Cash</option>
                    <option value="Bank Charges (ITC Eligible)">Bank Charges (ITC Eligible)</option>
                    <option value="Office & Administrative Expenses">Office & Administrative Expenses</option>
                    <option value="Director Remuneration">Director Remuneration</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-ui-badge text-ink-muted font-mono-num">
                    {txn.txn_date} • {Math.round(txn.confidence * 100)}% AI
                  </span>
                  {txn.status === 'verified' ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-status-safe-bg text-status-safe border border-status-safe-border text-ui-badge font-bold">
                      <span className="material-symbols-outlined text-[16px]">check_circle</span> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleVerifyTxn(txn.id)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white font-bold text-ui-badge inline-flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">check</span> Accept
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* DESKTOP / TABLET TABLE (>= 768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-ui-meta border-collapse">
            <thead>
              <tr className="bg-canvas text-ink-muted font-semibold border-b border-card-border uppercase tracking-wider text-ui-badge">
                <th className="py-3 px-4">Date & Mode</th>
                <th className="py-3 px-4">Bank Narration / Counterparty</th>
                <th className="py-3 px-4">Type & Amount</th>
                <th className="py-3 px-4">AI Suggested Tally Ledger</th>
                <th className="py-3 px-4">Tax & Compliance Link</th>
                <th className="py-3 px-4 text-center">Status & Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {loading ? (
                [1, 2, 3, 4, 5].map((n) => (
                  <tr key={n} className="animate-pulse">
                    <td colSpan={6} className="p-3.5">
                      <div className="h-6 bg-slate-100 rounded-lg w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredTxns.map((txn) => {
                const isDebit = txn.type === 'DEBIT';
                return (
                  <tr key={txn.id} className="hover:bg-canvas/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-ink-primary font-mono-num">{txn.txn_date}</div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded text-ui-badge font-bold border ${getModeBadgeClass(txn.payment_mode)}`}>
                        {txn.payment_mode}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-bold text-ink-primary flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-brand">verified_user</span>
                        {txn.clean_entity}
                      </div>
                      <div className="text-ui-badge font-mono-num text-ink-muted truncate mt-0.5" title={txn.raw_narration}>
                        {txn.raw_narration}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap font-mono-num">
                      <div className={`font-bold ${isDebit ? 'text-status-fraud' : 'text-status-safe'}`}>
                        {isDebit ? '-' : '+'} ₹{txn.amount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-ui-badge text-ink-muted">
                        {isDebit ? 'Payment' : 'Receipt'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1">
                        <select
                          value={txn.suggested_ledger}
                          onChange={(e) => handleLedgerChange(txn.id, e.target.value)}
                          className="bg-card border border-card-border rounded-lg px-2.5 py-1.5 text-ui-badge font-semibold text-ink-primary focus:outline-none focus:border-brand"
                        >
                          <option value={txn.suggested_ledger}>{txn.suggested_ledger}</option>
                          <option value="Sundry Creditors - General">Sundry Creditors - General</option>
                          <option value="Sundry Debtors - Trade">Sundry Debtors - Trade</option>
                          <option value="Direct Sales - POS Clearing">Direct Sales - POS Clearing</option>
                          <option value="Duties & Taxes - GST Electronic Cash">Duties & Taxes - GST Electronic Cash</option>
                          <option value="Bank Charges (ITC Eligible)">Bank Charges (ITC Eligible)</option>
                          <option value="Office & Administrative Expenses">Office & Administrative Expenses</option>
                          <option value="Director Remuneration">Director Remuneration</option>
                        </select>
                        <span className="text-ui-badge text-ink-muted">
                          {txn.ledger_group} • <strong className="text-brand">{Math.round(txn.confidence * 100)}%</strong>
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-ui-badge">
                      {txn.matched_invoice ? (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-status-safe-bg text-status-safe border border-status-safe-border font-semibold">
                          <span className="material-symbols-outlined text-[14px]">link</span>
                          Invoice #{txn.matched_invoice}
                        </div>
                      ) : (
                        <span className="text-ink-muted">{txn.itc_rule_link || 'Standard Entry'}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {txn.status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-status-safe-bg text-status-safe border border-status-safe-border text-ui-badge font-bold">
                          <span className="material-symbols-outlined text-[14px]">check_circle</span>
                          Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleVerifyTxn(txn.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-soft hover:bg-brand-border/40 text-brand font-bold text-ui-badge border border-brand-border transition-colors inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">check</span>
                          Accept
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tally XML Bottom Sheet / Modal */}
      {showXmlModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-card border border-card-border rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden bottom-sheet-enter pb-safe">
            <div className="p-4 bg-ink-primary text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-400">code</span>
                <h3 className="font-bold text-ui-meta">Tally Prime XML Payload</h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowXmlModal(false)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-300 hover:text-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-4 bg-slate-950 font-mono-num text-ui-badge text-emerald-400 overflow-y-auto max-h-[55vh]">
              <pre>{xmlContent}</pre>
            </div>
            <div className="p-4 bg-canvas border-t border-card-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-ui-badge text-ink-muted">
                Ready for Port 9000 import.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(xmlContent);
                    showToast('Tally XML copied to clipboard!', 'success');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-card-border bg-card text-ui-meta font-semibold text-ink-primary hover:bg-card-muted"
                >
                  Copy XML
                </button>
                <button
                  type="button"
                  onClick={() => setShowXmlModal(false)}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-brand text-white text-ui-meta font-bold hover:bg-brand-hover"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Bank PDF Password-Unlock Modal */}
      {showPdfUnlockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pendingPdfPayload) submitPdfParse(pendingPdfPayload, pdfPassword);
            }}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-600 text-[20px]">lock</span>
                <h3 className="text-sm font-bold text-slate-900">Unlock Password-Protected Bank PDF</h3>
              </div>
              <button
                type="button"
                onClick={() => { setShowPdfUnlockModal(false); setPendingPdfPayload(null); setPdfPassword(''); }}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-slate-600">
              File: <strong className="font-mono">{pendingPdfPayload?.file_name}</strong>
              <br />
              Common formats: HDFC (Customer ID), ICICI (First 4 letters + DDMM), SBI (Account/Mobile).
            </p>
            {pdfUnlockError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                {pdfUnlockError}
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">PDF Password</label>
              <input
                type="password"
                required
                autoFocus
                placeholder="Enter Bank PDF password..."
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                className="w-full rounded-lg border-slate-300 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => { setShowPdfUnlockModal(false); setPendingPdfPayload(null); setPdfPassword(''); }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !pdfPassword.trim()}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold disabled:opacity-50"
              >
                {loading ? 'Unlocking...' : 'Unlock & Parse PDF'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
