import React, { useState, useEffect, useCallback } from 'react';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function PortalUploadHubView({
  API_BASE_URL,
  authFetch,
  allBusinesses = [],
  user: _user,
  onInvoicesUpdated,
  onBusinessesUpdated
}) {
  const [activeTab, setActiveTab] = useState('bulk_sort'); // 'per_client' | 'bulk_sort' | 'old_books' | 'handwritten'
  const [clients, setClients] = useState(allBusinesses);
  const [selectedClientId, setSelectedClientId] = useState(allBusinesses[0]?.id ? String(allBusinesses[0].id) : '');
  const [uploading, setUploading] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);

  // Quick-add non-WhatsApp client modal state
  const [showAddClient, setShowAddClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState({ name: '', gstin: '', whatsapp_number: '' });
  const [assignTargetItemId, setAssignTargetItemId] = useState(null);

  // Bulk Auto-Sort Triage state
  const [activeBatch, setActiveBatch] = useState(null);
  const [triageItems, setTriageItems] = useState([]);
  const [triageFilter, setTriageFilter] = useState('all'); // 'all' | 'auto_matched' | 'needs_confirmation' | 'unmatched' | 'duplicates'
  const [perClientResults, setPerClientResults] = useState([]);

  // Old Books / Register & Opening Balance state
  const [bookSubMode, setBookSubMode] = useState('register'); // 'register' | 'opening'
  const [registerItem, setRegisterItem] = useState(null);
  const [registerRows, setRegisterRows] = useState([]);
  const [importedEntries, setImportedEntries] = useState([]);
  const [openingBalances, setOpeningBalances] = useState([
    { party_name: '', particulars: 'Opening Balance (FY)', debit_amount: '', credit_amount: '' }
  ]);
  const [openingAsOfDate, setOpeningAsOfDate] = useState(new Date().toISOString().slice(0, 10));

  // Handwritten Queue state
  const [handwrittenQueue, setHandwrittenQueue] = useState([]);
  const [selectedHandwritten, setSelectedHandwritten] = useState(null);
  const [hwForm, setHwForm] = useState({});

  const doFetch = useCallback(
    async (url, options = {}) => {
      const normalizedUrl = String(url || '').replace(/\/api\/api\//g, '/api/');
      if (authFetch) return authFetch(normalizedUrl, options);
      const token = localStorage.getItem('capos_token');
      return fetch(normalizedUrl, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {})
        }
      });
    },
    [authFetch]
  );

  const loadClients = useCallback(async () => {
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/clients`);
      const data = await res.json();
      if (data.success && Array.isArray(data.clients)) {
        setClients(data.clients);
        if (!selectedClientId && data.clients[0]?.id) {
          setSelectedClientId(String(data.clients[0].id));
        }
      }
    } catch (_) {}
  }, [API_BASE_URL, doFetch, selectedClientId]);

  const loadHandwrittenQueue = useCallback(async () => {
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/handwritten-queue`);
      const data = await res.json();
      if (data.success) {
        setHandwrittenQueue(data.queue || []);
      }
    } catch (_) {}
  }, [API_BASE_URL, doFetch]);

  const loadRegisterEntries = useCallback(async (bizId) => {
    try {
      const q = bizId ? `?businessId=${bizId}` : '';
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/register/entries${q}`);
      const data = await res.json();
      if (data.success) setImportedEntries(data.entries || []);
    } catch (_) {}
  }, [API_BASE_URL, doFetch]);

  useEffect(() => {
    loadClients();
    loadHandwrittenQueue();
  }, [loadClients, loadHandwrittenQueue]);

  useEffect(() => {
    if (activeTab === 'old_books') {
      loadRegisterEntries(selectedClientId);
    }
  }, [activeTab, selectedClientId, loadRegisterEntries]);

  const handleFilesUpload = async (fileList, mode) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;
    if ((mode === 'per_client' || mode === 'register_book') && !selectedClientId) {
      setStatusBanner({ type: 'error', text: 'Please select a client first.' });
      return;
    }

    setUploading(true);
    setStatusBanner(null);
    try {
      const prepared = await Promise.all(
        arr.map(async (file) => ({
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          content: await readFileAsDataUrl(file)
        }))
      );

      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/batch`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          businessId: mode === 'bulk_auto_sort' ? null : Number(selectedClientId),
          files: prepared
        })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Upload failed');
      }

      if (mode === 'per_client') {
        setPerClientResults(data.items || []);
        setStatusBanner({
          type: 'success',
          text: `Uploaded ${data.summary?.total_files || arr.length} bill(s) to client. ${data.summary?.duplicate_count || 0} duplicate(s) skipped.`
        });
        onInvoicesUpdated?.();
        loadHandwrittenQueue();
      } else if (mode === 'bulk_auto_sort') {
        setActiveBatch({ id: data.batchId, ...data.summary });
        setTriageItems(data.items || []);
        setStatusBanner({
          type: 'success',
          text: `Sorted ${data.summary?.total_files || arr.length} files: ${data.summary?.matched_count || 0} Matched, ${data.summary?.ambiguous_count || 0} Need Confirmation, ${data.summary?.unmatched_count || 0} Not in Client List.`
        });
      } else if (mode === 'register_book') {
        const first = data.items?.[0] || null;
        setRegisterItem(first);
        const extracted = typeof first?.extracted_json === 'string'
          ? JSON.parse(first.extracted_json)
          : first?.extracted_json;
        const rows = Array.isArray(extracted?.rows) && extracted.rows.length > 0
          ? extracted.rows
          : [{ entry_date: new Date().toISOString().slice(0, 10), party_name: '', particulars: '', voucher_type: 'journal', debit_amount: 0, credit_amount: 0 }];
        setRegisterRows(rows);
        setStatusBanner({
          type: 'success',
          text: `Register page scanned: ${rows.length} row(s) ready for review.`
        });
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleApproveAllMatched = async () => {
    if (!activeBatch?.id) return;
    setUploading(true);
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/batches/${activeBatch.id}/approve-matched`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setTriageItems(prev =>
          prev.map(i =>
            i.triage_status === 'auto_matched' && !i.is_duplicate
              ? { ...i, triage_status: 'approved' }
              : i
          )
        );
        setStatusBanner({ type: 'success', text: `Approved ${data.approvedCount} matched bill(s) into client registers.` });
        onInvoicesUpdated?.();
        loadHandwrittenQueue();
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleAssignItem = async (itemId, businessId) => {
    if (!businessId) return;
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/triage/${itemId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ businessId: Number(businessId), approveNow: true })
      });
      const data = await res.json();
      if (data.success) {
        setTriageItems(prev =>
          prev.map(i => (i.id === itemId ? { ...i, matched_business_id: Number(businessId), triage_status: 'approved' } : i))
        );
        onInvoicesUpdated?.();
        loadHandwrittenQueue();
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    }
  };

  const handleDiscardItem = async (itemId) => {
    try {
      await doFetch(`${API_BASE_URL}/api/portal-upload/triage/${itemId}/discard`, { method: 'POST' });
      setTriageItems(prev => prev.map(i => (i.id === itemId ? { ...i, triage_status: 'discarded' } : i)));
    } catch (_) {}
  };

  const handleCreateClientSubmit = async (e) => {
    e.preventDefault();
    if (!newClientForm.name.trim()) return;
    try {
      if (assignTargetItemId) {
        const res = await doFetch(`${API_BASE_URL}/api/portal-upload/triage/${assignTargetItemId}/assign`, {
          method: 'POST',
          body: JSON.stringify({
            createAndAssign: true,
            newClientName: newClientForm.name,
            newClientGstin: newClientForm.gstin || null,
            newClientPhone: newClientForm.whatsapp_number || null,
            approveNow: true
          })
        });
        const data = await res.json();
        if (data.success) {
          setTriageItems(prev =>
            prev.map(i => (i.id === assignTargetItemId ? { ...i, matched_business_id: data.businessId, triage_status: 'approved' } : i))
          );
          await loadClients();
          onBusinessesUpdated?.();
          onInvoicesUpdated?.();
        }
      } else {
        const res = await doFetch(`${API_BASE_URL}/api/portal-upload/clients`, {
          method: 'POST',
          body: JSON.stringify(newClientForm)
        });
        const data = await res.json();
        if (data.success && data.client) {
          setClients(prev => [...prev, data.client]);
          setSelectedClientId(String(data.client.id));
          onBusinessesUpdated?.();
          setStatusBanner({ type: 'success', text: `Added client "${data.client.name}" (portal-ready, WhatsApp optional).` });
        }
      }
      setShowAddClient(false);
      setAssignTargetItemId(null);
      setNewClientForm({ name: '', gstin: '', whatsapp_number: '' });
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    }
  };

  const handleImportRegisterRows = async () => {
    if (!selectedClientId || registerRows.length === 0) return;
    setUploading(true);
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/register/${registerItem?.id || 0}/import-rows`, {
        method: 'POST',
        body: JSON.stringify({ businessId: Number(selectedClientId), rows: registerRows })
      });
      const data = await res.json();
      if (data.success) {
        setStatusBanner({ type: 'success', text: `Imported ${data.importedCount} register entries into client ledger.` });
        setRegisterItem(null);
        setRegisterRows([]);
        loadRegisterEntries(selectedClientId);
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveOpeningBalances = async () => {
    if (!selectedClientId) return;
    const valid = openingBalances.filter(b => b.party_name.trim() && (Number(b.debit_amount) > 0 || Number(b.credit_amount) > 0));
    if (valid.length === 0) {
      setStatusBanner({ type: 'error', text: 'Enter at least one party opening balance.' });
      return;
    }
    setUploading(true);
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/legacy/opening-balances`, {
        method: 'POST',
        body: JSON.stringify({ businessId: Number(selectedClientId), asOfDate: openingAsOfDate, balances: valid })
      });
      const data = await res.json();
      if (data.success) {
        setStatusBanner({ type: 'success', text: `Saved ${data.importedCount} opening balance(s).` });
        setOpeningBalances([{ party_name: '', particulars: 'Opening Balance (FY)', debit_amount: '', credit_amount: '' }]);
        loadRegisterEntries(selectedClientId);
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleTrialBalanceUpload = async (file) => {
    if (!file || !selectedClientId) return;
    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/legacy/opening-balances`, {
        method: 'POST',
        body: JSON.stringify({
          businessId: Number(selectedClientId),
          asOfDate: openingAsOfDate,
          fileContent: dataUrl,
          mimeType: file.type || 'image/jpeg'
        })
      });
      const data = await res.json();
      if (data.success) {
        setStatusBanner({
          type: 'success',
          text: `Trial Balance processed: ${data.importedCount} opening balance(s) imported.`
        });
        loadRegisterEntries(selectedClientId);
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const selectHandwrittenItem = (inv) => {
    setSelectedHandwritten(inv);
    setHwForm({
      vendor_name: inv.vendor_name || '',
      vendor_gstin: inv.vendor_gstin || '',
      invoice_number: inv.invoice_number || '',
      invoice_date: inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : '',
      taxable_amount: inv.taxable_amount ?? 0,
      cgst_amount: inv.cgst_amount ?? 0,
      sgst_amount: inv.sgst_amount ?? 0,
      igst_amount: inv.igst_amount ?? 0,
      total_amount: inv.total_amount ?? 0,
      is_kacha_bill: Boolean(inv.is_kacha_bill || !inv.is_itc_eligible)
    });
  };

  const handleVerifyHandwritten = async (e) => {
    e.preventDefault();
    if (!selectedHandwritten) return;
    try {
      const res = await doFetch(`${API_BASE_URL}/api/portal-upload/handwritten/${selectedHandwritten.id}/verify`, {
        method: 'POST',
        body: JSON.stringify(hwForm)
      });
      const data = await res.json();
      if (data.success) {
        setStatusBanner({ type: 'success', text: `Verified handwritten bill #${selectedHandwritten.id}.` });
        setSelectedHandwritten(null);
        loadHandwrittenQueue();
        onInvoicesUpdated?.();
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message });
    }
  };

  const filteredTriage = triageItems.filter(item => {
    if (triageFilter === 'all') return true;
    if (triageFilter === 'duplicates') return Boolean(item.is_duplicate);
    return item.triage_status === triageFilter;
  });

  const getClientName = (id) => clients.find(c => Number(c.id) === Number(id))?.name || `Client #${id}`;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="bg-card border border-card-border rounded-2xl p-4 md:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-brand text-ui-badge font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
            <span>CA &amp; Mehtaji Intake Hub</span>
          </div>
          <h1 className="font-headline-sm text-ui-title md:text-headline-md font-bold text-ink-primary">
            Portal Bill Upload &amp; AI Auto-Sorter
          </h1>
          <p className="text-ui-meta text-ink-muted mt-1">
            Upload bills per client, drop mixed bundles for AI sorting, or digitize handwritten registers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setAssignTargetItemId(null);
            setShowAddClient(true);
          }}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-ui-badge font-bold shadow-xs shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          <span>Add Non-WhatsApp Client</span>
        </button>
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl px-4 py-3 text-ui-meta font-medium flex items-center justify-between border ${
            statusBanner.type === 'error'
              ? 'bg-status-fraud-bg text-status-fraud border-status-fraud-border'
              : 'bg-status-safe-bg text-status-safe border-status-safe-border'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="min-h-[36px] px-2 text-ui-badge underline ml-4 font-bold">Dismiss</button>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex items-center gap-2 bg-canvas border border-card-border p-1.5 rounded-2xl overflow-x-auto">
        {[
          { id: 'bulk_sort', label: 'Mixed Bulk Auto-Sort', icon: 'auto_awesome' },
          { id: 'per_client', label: 'Per-Client Upload', icon: 'folder_shared' },
          { id: 'old_books', label: 'Old Books & Balances', icon: 'menu_book' },
          { id: 'handwritten', label: `Handwritten (${handwrittenQueue.length})`, icon: 'edit_note' }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-ui-badge font-bold whitespace-nowrap transition ${
              activeTab === tab.id ? 'bg-brand text-white shadow-xs' : 'text-ink-muted hover:text-ink-primary hover:bg-card'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: MIXED BULK AUTO-SORT */}
      {activeTab === 'bulk_sort' && (
        <div className="space-y-5">
          <div className="bg-card border-2 border-dashed border-brand-border rounded-2xl p-6 md:p-8 text-center">
            <span className="material-symbols-outlined text-4xl text-brand mb-2">dynamic_feed</span>
            <h2 className="text-ui-section font-bold text-ink-primary">Drop Mixed Bills Across Any Clients</h2>
            <p className="text-ui-meta text-ink-muted mt-1 mb-4 max-w-xl mx-auto">
              AI reads buyer GSTIN/name on every bill, sorts them into your registered clients, and flags duplicates.
            </p>
            <label className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-ui-meta font-bold cursor-pointer shadow-xs">
              <span className="material-symbols-outlined text-[20px]">upload_file</span>
              <span>{uploading ? 'Sorting with AI...' : 'Select Mixed Images / PDFs'}</span>
              <input
                type="file"
                multiple
                accept="image/*,application/pdf"
                className="hidden"
                disabled={uploading}
                onChange={(e) => handleFilesUpload(e.target.files, 'bulk_auto_sort')}
              />
            </label>
          </div>

          {triageItems.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: `All (${triageItems.length})` },
                    { id: 'auto_matched', label: `Matched (${triageItems.filter(i => i.triage_status === 'auto_matched').length})` },
                    { id: 'needs_confirmation', label: `Needs Confirm (${triageItems.filter(i => i.triage_status === 'needs_confirmation').length})` },
                    { id: 'unmatched', label: `Not in Client List (${triageItems.filter(i => i.triage_status === 'unmatched').length})` },
                    { id: 'duplicates', label: `Duplicates (${triageItems.filter(i => i.is_duplicate).length})` }
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setTriageFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                        triageFilter === f.id
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleApproveAllMatched}
                  disabled={uploading || triageItems.filter(i => i.triage_status === 'auto_matched' && !i.is_duplicate).length === 0}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  Approve All Matched
                </button>
              </div>

              {uploading && (
                <div className="p-4 space-y-3 animate-pulse">
                  {[1, 2, 3].map(n => (
                    <div key={n} className="p-4 rounded-xl border border-card-border bg-canvas space-y-2">
                      <div className="flex justify-between">
                        <div className="h-4 bg-slate-200 rounded w-1/2" />
                        <div className="h-5 bg-slate-200 rounded-full w-20" />
                      </div>
                      <div className="h-9 bg-slate-100 rounded-lg w-full" />
                    </div>
                  ))}
                </div>
              )}

              {/* MOBILE TRIAGE CARDS (< 768px) */}
              <div className="md:hidden p-3 space-y-3">
                {filteredTriage.map(item => {
                  const ext = typeof item.extracted_json === 'string' ? JSON.parse(item.extracted_json) : (item.extracted_json || {});
                  return (
                    <div key={item.id} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-ui-body text-ink-primary truncate">{item.file_name}</div>
                          <div className="text-ui-badge text-ink-muted">{ext.vendor_name || 'Unknown Vendor'}</div>
                        </div>
                        <span className="font-mono-num font-bold text-ui-body text-ink-primary shrink-0">
                          ₹{Number(ext.total_amount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-ui-badge">
                        <span className="font-mono-num text-ink-muted">{ext.recipient_gstin || 'No Buyer GSTIN'}</span>
                        {item.is_duplicate ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-status-warn-bg text-status-warn font-bold">Duplicate</span>
                        ) : item.triage_status === 'approved' ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-status-safe-bg text-status-safe font-bold">
                            Approved → {getClientName(item.matched_business_id)}
                          </span>
                        ) : item.triage_status === 'auto_matched' ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-status-info-bg text-status-info font-bold">
                            Matched ({item.match_confidence}%)
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-status-fraud-bg text-status-fraud font-bold">
                            Unmatched
                          </span>
                        )}
                      </div>

                      {item.triage_status !== 'approved' && item.triage_status !== 'discarded' && (
                        <select
                          value={item.matched_business_id || ''}
                          onChange={(e) => handleAssignItem(item.id, e.target.value)}
                          className="w-full min-h-[44px] border border-card-border rounded-xl px-3 py-2 text-ui-body bg-card text-ink-primary"
                        >
                          <option value="">Assign client...</option>
                          {clients.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      )}

                      <div className="flex items-center gap-2">
                        {item.triage_status === 'unmatched' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTargetItemId(item.id);
                              setNewClientForm({
                                name: ext.recipient_name || '',
                                gstin: ext.recipient_gstin || '',
                                whatsapp_number: ''
                              });
                              setShowAddClient(true);
                            }}
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-brand-soft text-brand border border-brand-border text-ui-badge font-bold"
                          >
                            + New Client
                          </button>
                        )}
                        {item.triage_status !== 'approved' && item.triage_status !== 'discarded' && (
                          <button
                            type="button"
                            onClick={() => handleDiscardItem(item.id)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-card border border-card-border text-status-fraud text-ui-badge font-bold"
                          >
                            Discard
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TRIAGE TABLE (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-ui-badge">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="p-3">File / Vendor</th>
                      <th className="p-3">Bill Total</th>
                      <th className="p-3">Detected Buyer</th>
                      <th className="p-3">Match Status</th>
                      <th className="p-3">Assign Client</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTriage.map(item => {
                      const ext = typeof item.extracted_json === 'string' ? JSON.parse(item.extracted_json) : (item.extracted_json || {});
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="p-3">
                            <div className="font-semibold text-slate-900">{item.file_name}</div>
                            <div className="text-slate-500">{ext.vendor_name || 'Unknown Vendor'} {item.is_handwritten ? '• Handwritten' : ''}</div>
                          </td>
                          <td className="p-3 font-semibold">₹{Number(ext.total_amount || 0).toLocaleString('en-IN')}</td>
                          <td className="p-3">
                            <div>{ext.recipient_name || '—'}</div>
                            <div className="text-[11px] text-slate-400">{ext.recipient_gstin || 'No GSTIN'}</div>
                          </td>
                          <td className="p-3">
                            {item.is_duplicate ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">Duplicate</span>
                            ) : item.triage_status === 'approved' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                                Approved → {getClientName(item.matched_business_id)}
                              </span>
                            ) : item.triage_status === 'auto_matched' ? (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                                Matched ({item.match_confidence}%)
                              </span>
                            ) : item.triage_status === 'needs_confirmation' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                                Confirm ({item.match_confidence}%)
                              </span>
                            ) : item.triage_status === 'discarded' ? (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-semibold">Discarded</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">Not in Client List</span>
                            )}
                          </td>
                          <td className="p-3">
                            {item.triage_status !== 'approved' && item.triage_status !== 'discarded' && (
                              <select
                                value={item.matched_business_id || ''}
                                onChange={(e) => handleAssignItem(item.id, e.target.value)}
                                className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white"
                              >
                                <option value="">Select client...</option>
                                {clients.map(c => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="p-3 text-right space-x-2">
                            {item.triage_status === 'unmatched' && (
                              <button
                                onClick={() => {
                                  setAssignTargetItemId(item.id);
                                  setNewClientForm({
                                    name: ext.recipient_name || '',
                                    gstin: ext.recipient_gstin || '',
                                    whatsapp_number: ''
                                  });
                                  setShowAddClient(true);
                                }}
                                className="text-indigo-600 hover:underline font-semibold"
                              >
                                + New Client
                              </button>
                            )}
                            {item.triage_status !== 'approved' && item.triage_status !== 'discarded' && (
                              <button
                                onClick={() => handleDiscardItem(item.id)}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                Discard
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
          )}
        </div>
      )}

      {/* TAB 2: PER-CLIENT UPLOAD */}
      {activeTab === 'per_client' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Select Client</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white"
              >
                <option value="">-- Choose a client --</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.gstin ? `(${c.gstin})` : '(No GSTIN)'}
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-5">
              <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
                <span className="material-symbols-outlined text-[18px]">add_photo_alternate</span>
                {uploading ? 'Uploading...' : 'Upload Bills for Client'}
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  className="hidden"
                  disabled={uploading || !selectedClientId}
                  onChange={(e) => handleFilesUpload(e.target.files, 'per_client')}
                />
              </label>
            </div>
          </div>

          {perClientResults.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-500">Recently Uploaded ({perClientResults.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {perClientResults.map(r => {
                  const ext = typeof r.extracted_json === 'string' ? JSON.parse(r.extracted_json) : (r.extracted_json || {});
                  return (
                    <div key={r.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{r.file_name}</div>
                        <div className="text-slate-500">
                          {ext.vendor_name || 'Vendor'} • ₹{Number(ext.total_amount || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${
                        r.is_duplicate ? 'bg-amber-100 text-amber-800' : r.is_handwritten ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {r.is_duplicate ? 'Duplicate' : r.is_handwritten ? 'Handwritten Queue' : 'Extracted'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: OLD BOOKS, REGISTERS & OPENING BALANCES */}
      {activeTab === 'old_books' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Client for Legacy Books</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                <option value="">-- Choose a client --</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setBookSubMode('register')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                  bookSubMode === 'register' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Bahi-Khata / Register Page (Multi-Row)
              </button>
              <button
                onClick={() => setBookSubMode('opening')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                  bookSubMode === 'opening' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Opening Balances / Trial Balance
              </button>
            </div>
          </div>

          {bookSubMode === 'register' && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-5 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-slate-800">Upload Physical Register / Khata Page</div>
                  <div className="text-xs text-slate-500">AI extracts every row into an editable ledger grid below.</div>
                </div>
                <label className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer">
                  {uploading ? 'Scanning Page...' : 'Upload Register Photo'}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    disabled={uploading || !selectedClientId}
                    onChange={(e) => handleFilesUpload(e.target.files, 'register_book')}
                  />
                </label>
              </div>

              {registerRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase text-slate-500">Extracted Register Grid ({registerRows.length} rows)</h4>
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          setRegisterRows(prev => [
                            ...prev,
                            { entry_date: new Date().toISOString().slice(0, 10), party_name: '', particulars: '', voucher_type: 'journal', debit_amount: 0, credit_amount: 0 }
                          ])
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                      >
                        + Add Row
                      </button>
                      <button
                        onClick={handleImportRegisterRows}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Import {registerRows.length} Entries
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="p-2 text-left">Date</th>
                          <th className="p-2 text-left">Party Name</th>
                          <th className="p-2 text-left">Particulars</th>
                          <th className="p-2 text-left">Type</th>
                          <th className="p-2 text-right">Debit (₹)</th>
                          <th className="p-2 text-right">Credit (₹)</th>
                          <th className="p-2"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {registerRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <input
                                type="date"
                                value={row.entry_date || ''}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, entry_date: e.target.value } : r))}
                                className="border border-slate-200 rounded px-2 py-1 w-32"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.party_name || ''}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, party_name: e.target.value } : r))}
                                placeholder="Party name"
                                className="border border-slate-200 rounded px-2 py-1 w-full"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.particulars || ''}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, particulars: e.target.value } : r))}
                                placeholder="Narration"
                                className="border border-slate-200 rounded px-2 py-1 w-full"
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                value={row.voucher_type || 'journal'}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, voucher_type: e.target.value } : r))}
                                className="border border-slate-200 rounded px-2 py-1"
                              >
                                <option value="purchase">Purchase</option>
                                <option value="sales">Sales</option>
                                <option value="receipt">Receipt</option>
                                <option value="payment">Payment</option>
                                <option value="journal">Journal</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                value={row.debit_amount ?? 0}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, debit_amount: e.target.value } : r))}
                                className="border border-slate-200 rounded px-2 py-1 w-24 text-right"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                value={row.credit_amount ?? 0}
                                onChange={(e) => setRegisterRows(prev => prev.map((r, i) => i === idx ? { ...r, credit_amount: e.target.value } : r))}
                                className="border border-slate-200 rounded px-2 py-1 w-24 text-right"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                onClick={() => setRegisterRows(prev => prev.filter((_, i) => i !== idx))}
                                className="text-rose-500 hover:underline"
                              >
                                ×
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {bookSubMode === 'opening' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div className="text-sm font-bold text-slate-800">Seed Opening Balances from Old Closed Books</div>
                  <div className="text-xs text-slate-500">Enter party balances below or upload a Trial Balance photo/PDF.</div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="date"
                    value={openingAsOfDate}
                    onChange={(e) => setOpeningAsOfDate(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <label className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer">
                    Upload Trial Balance
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => handleTrialBalanceUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                {openingBalances.map((b, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Party / Ledger Name"
                      value={b.party_name}
                      onChange={(e) => setOpeningBalances(prev => prev.map((x, i) => i === idx ? { ...x, party_name: e.target.value } : x))}
                      className="col-span-4 border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Particulars"
                      value={b.particulars}
                      onChange={(e) => setOpeningBalances(prev => prev.map((x, i) => i === idx ? { ...x, particulars: e.target.value } : x))}
                      className="col-span-3 border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Debit ₹"
                      value={b.debit_amount}
                      onChange={(e) => setOpeningBalances(prev => prev.map((x, i) => i === idx ? { ...x, debit_amount: e.target.value } : x))}
                      className="col-span-2 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-right"
                    />
                    <input
                      type="number"
                      placeholder="Credit ₹"
                      value={b.credit_amount}
                      onChange={(e) => setOpeningBalances(prev => prev.map((x, i) => i === idx ? { ...x, credit_amount: e.target.value } : x))}
                      className="col-span-2 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-right"
                    />
                    <button
                      onClick={() => setOpeningBalances(prev => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-500 text-xs font-bold"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setOpeningBalances(prev => [...prev, { party_name: '', particulars: 'Opening Balance (FY)', debit_amount: '', credit_amount: '' }])}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                  >
                    + Add Party
                  </button>
                  <button
                    onClick={handleSaveOpeningBalances}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Save Opening Balances
                  </button>
                </div>
              </div>
            </div>
          )}

          {importedEntries.length > 0 && (
            <div className="border-t border-card-border pt-4">
              <h4 className="text-ui-badge font-bold uppercase text-ink-muted mb-2.5">Imported Register &amp; Opening Entries ({importedEntries.length})</h4>

              {/* MOBILE CARDS (< 768px) */}
              <div className="md:hidden space-y-2.5">
                {importedEntries.map(e => (
                  <div key={e.id} className="p-3.5 rounded-xl border border-card-border bg-canvas space-y-1.5 text-ui-badge">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink-primary truncate">{e.party_name}</span>
                      <span className="uppercase px-2 py-0.5 rounded-full bg-card border border-card-border text-ink-muted font-bold">
                        {e.voucher_type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono-num">
                      <span className="text-ink-muted">{e.entry_date ? String(e.entry_date).slice(0, 10) : '—'}</span>
                      <span className="font-bold text-ink-primary">
                        Dr ₹{Number(e.debit_amount || 0).toLocaleString('en-IN')} / Cr ₹{Number(e.credit_amount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* DESKTOP TABLE (>= 768px) */}
              <div className="hidden md:block max-h-56 overflow-y-auto border border-card-border rounded-xl">
                <table className="w-full text-ui-badge">
                  <thead className="bg-canvas text-ink-muted sticky top-0">
                    <tr>
                      <th className="p-2.5 text-left">Date</th>
                      <th className="p-2.5 text-left">Party</th>
                      <th className="p-2.5 text-left">Type</th>
                      <th className="p-2.5 text-right">Debit</th>
                      <th className="p-2.5 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-card-border">
                    {importedEntries.map(e => (
                      <tr key={e.id}>
                        <td className="p-2.5 font-mono-num">{e.entry_date ? String(e.entry_date).slice(0, 10) : '—'}</td>
                        <td className="p-2.5 font-semibold text-ink-primary">{e.party_name}</td>
                        <td className="p-2.5 uppercase text-ui-badge text-ink-muted">{e.voucher_type}</td>
                        <td className="p-2.5 text-right font-mono-num">₹{Number(e.debit_amount || 0).toLocaleString('en-IN')}</td>
                        <td className="p-2.5 text-right font-mono-num">₹{Number(e.credit_amount || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HANDWRITTEN VERIFICATION QUEUE */}
      {activeTab === 'handwritten' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2 max-h-[540px] overflow-y-auto">
            <h3 className="text-xs font-bold uppercase text-slate-500 px-1">Handwritten / Low-Confidence Bills ({handwrittenQueue.length})</h3>
            {handwrittenQueue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No pending handwritten bills to review.</div>
            ) : (
              handwrittenQueue.map(inv => (
                <button
                  key={inv.id}
                  onClick={() => selectHandwrittenItem(inv)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    selectedHandwritten?.id === inv.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex justify-between text-xs font-semibold text-slate-900">
                    <span>{inv.vendor_name || 'Unknown Vendor'}</span>
                    <span>₹{Number(inv.total_amount || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {inv.business_name || getClientName(inv.business_id)} • {inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : 'No date'}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            {!selectedHandwritten ? (
              <div className="p-12 text-center text-sm text-slate-400">Select a handwritten bill on the left to verify and confirm.</div>
            ) : (
              <form onSubmit={handleVerifyHandwritten} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Verify Bill #{selectedHandwritten.id}</h3>
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                    <input
                      type="checkbox"
                      checked={Boolean(hwForm.is_kacha_bill)}
                      onChange={(e) => setHwForm(f => ({ ...f, is_kacha_bill: e.target.checked }))}
                    />
                    Kachcha / Non-GST Slip (No ITC)
                  </label>
                </div>

                {selectedHandwritten.file_url && (
                  <img
                    src={selectedHandwritten.file_url.startsWith('http') ? selectedHandwritten.file_url : `${API_BASE_URL}${selectedHandwritten.file_url}`}
                    alt="Bill preview"
                    className="w-full max-h-56 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-600">Vendor Name</label>
                    <input
                      type="text"
                      value={hwForm.vendor_name || ''}
                      onChange={(e) => setHwForm(f => ({ ...f, vendor_name: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Vendor GSTIN (optional)</label>
                    <input
                      type="text"
                      value={hwForm.vendor_gstin || ''}
                      onChange={(e) => setHwForm(f => ({ ...f, vendor_gstin: e.target.value.toUpperCase() }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Bill Number</label>
                    <input
                      type="text"
                      value={hwForm.invoice_number || ''}
                      onChange={(e) => setHwForm(f => ({ ...f, invoice_number: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Bill Date</label>
                    <input
                      type="date"
                      value={hwForm.invoice_date || ''}
                      onChange={(e) => setHwForm(f => ({ ...f, invoice_date: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Taxable Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={hwForm.taxable_amount ?? 0}
                      onChange={(e) => setHwForm(f => ({ ...f, taxable_amount: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Total Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={hwForm.total_amount ?? 0}
                      onChange={(e) => setHwForm(f => ({ ...f, total_amount: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 font-bold"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Confirm &amp; Post to Register
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Quick Add Non-WhatsApp Client Modal */}
      {showAddClient && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateClientSubmit} className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {assignTargetItemId ? 'Create New Client & Assign Bill' : 'Add Non-WhatsApp / Legacy Client'}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Client / Business Name *</label>
                <input
                  type="text"
                  required
                  value={newClientForm.name}
                  onChange={(e) => setNewClientForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Sharma Kirana Store"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">GSTIN (Optional for Unregistered / Kachcha)</label>
                <input
                  type="text"
                  value={newClientForm.gstin}
                  onChange={(e) => setNewClientForm(f => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                  placeholder="15-char GSTIN or leave blank"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">WhatsApp Number (Optional)</label>
                <input
                  type="text"
                  value={newClientForm.whatsapp_number}
                  onChange={(e) => setNewClientForm(f => ({ ...f, whatsapp_number: e.target.value }))}
                  placeholder="Leave blank if client doesn't use WhatsApp"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 mt-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddClient(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                {assignTargetItemId ? 'Create & Assign' : 'Add Client'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
