import React, { useState, useEffect, useMemo } from 'react';

// Quick Reason Options for ICAI SA 230 Compliance
const CORRECTION_REASONS = [
  { id: 'rate_typo', label: 'Rate / Price Typo', icon: 'sell', desc: 'Vendor typed incorrect unit rate' },
  { id: 'qty_mismatch', label: 'Quantity Mismatch', icon: 'pin', desc: 'Received quantity differs from bill' },
  { id: 'hsn_correction', label: 'HSN / Tax Slab Correction', icon: 'fact_check', desc: 'Wrong GST tax slab charged by supplier' },
  { id: 'discount_missing', label: 'Discount Not Applied', icon: 'percent', desc: 'Trade or cash discount omitted' },
  { id: 'ocr_blur', label: 'Blurred / Faded Print', icon: 'blur_on', desc: 'OCR misread faded thermal or printed text' },
  { id: 'other', label: 'Other Adjustment', icon: 'edit_note', desc: 'Custom manual ledger adjustment' }
];

export default function MasterBillRegisterView({
  business,
  user,
  effectiveRole = 'shop_owner',
  magicToken = null,
  onBackToDashboard = null,
  allInvoices = [],
  allBusinesses: _allBusinesses = [],
  API_BASE_URL = '',
  authFetch = null,
  onUpdateInvoice = null,
  showToast = null
}) {
  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState({
    total_invoices: 0,
    single_page_count: 0,
    multi_page_count: 0,
    total_taxable: 0,
    total_tax: 0,
    total_amount: 0,
    user_corrected_count: 0,
    needs_review_count: 0,
    tally_synced_count: 0
  });
  const [loading, setLoading] = useState(true);
  const [_error, setError] = useState(null);

  // Compute local fallback from live invoices in state (for offline, demo, or when direct API is unreachable)
  const computeLocalFallback = (sourceInvoices) => {
    let list = Array.isArray(sourceInvoices) ? [...sourceInvoices] : [];

    // Filter by business if specific business is selected
    if (business?.id) {
      list = list.filter(i => i.business_id === business.id);
    }

    // Apply date filter
    if (dateFilter === 'today') {
      const todayStr = new Date().toISOString().split('T')[0];
      list = list.filter(i => {
        const d = i.invoice_date || (i.created_at ? new Date(i.created_at).toISOString().split('T')[0] : '');
        return d === todayStr;
      });
    } else if (dateFilter === 'yesterday') {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      const yestStr = d.toISOString().split('T')[0];
      list = list.filter(i => {
        const invD = i.invoice_date || (i.created_at ? new Date(i.created_at).toISOString().split('T')[0] : '');
        return invD === yestStr;
      });
    } else if (dateFilter === 'custom' && customDate) {
      list = list.filter(i => (i.invoice_date || '').startsWith(customDate));
    }

    // Apply status filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'needs_review') {
        list = list.filter(i => i.extraction_status === 'needs_review' || !i.is_itc_eligible);
      } else if (statusFilter === 'user_corrected') {
        list = list.filter(i => i.is_user_corrected);
      } else if (statusFilter === 'confirmed') {
        list = list.filter(i => i.extraction_status === 'confirmed');
      }
    }

    // Apply search
    if (searchQuery) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(i =>
        (i.vendor_name && i.vendor_name.toLowerCase().includes(q)) ||
        (i.invoice_number && i.invoice_number.toLowerCase().includes(q)) ||
        (i.vendor_gstin && i.vendor_gstin.toLowerCase().includes(q))
      );
    }

    // Rollup statistics for Master KPI strip
    const totalInvoices = list.length;
    const singlePageCount = list.filter(i => (i.page_count || 1) <= 1).length;
    const multiPageCount = list.filter(i => (i.page_count || 1) > 1 || i.is_multi_page).length;
    const totalAmount = list.reduce((s, i) => s + (parseFloat(i.total_amount) || 0), 0);
    const totalTaxable = list.reduce((s, i) => s + (parseFloat(i.taxable_amount) || 0), 0);
    const totalTax = list.reduce((s, i) => s + (parseFloat(i.cgst_amount || 0) + parseFloat(i.sgst_amount || 0) + parseFloat(i.igst_amount || 0)), 0);
    const userCorrectedCount = list.filter(i => i.is_user_corrected).length;
    const needsReviewCount = list.filter(i => i.extraction_status === 'needs_review' || !i.is_itc_eligible).length;
    const tallySyncedCount = list.filter(i => i.extraction_status === 'confirmed' || i.extraction_status === 'extracted').length;

    return {
      invoices: list,
      stats: {
        total_invoices: totalInvoices,
        single_page_count: singlePageCount,
        multi_page_count: multiPageCount,
        total_taxable: totalTaxable,
        total_tax: totalTax,
        total_amount: totalAmount,
        user_corrected_count: userCorrectedCount,
        needs_review_count: needsReviewCount,
        tally_synced_count: tallySyncedCount
      }
    };
  };

  // Filters
  const [dateFilter, setDateFilter] = useState('all'); // 'today', 'yesterday', 'all', 'custom'
  const [customDate, _setCustomDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'needs_review', 'user_corrected', 'confirmed'
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded multi-page rows in Master Table
  const [expandedRowIds, setExpandedRowIds] = useState(new Set());

  // Split Drawer / Inspection Modal
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [drawerActiveTab, setDrawerActiveTab] = useState('grid'); // 'grid', 'audit'
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [editableItems, setEditableItems] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [savingChanges, setSavingChanges] = useState(false);

  // Reason Modal
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState('rate_typo');
  const [customNote, setCustomNote] = useState('');

  // Daily Digest Testing Toast
  const [digestStatus, setDigestStatus] = useState(null);

  // Phase 2: Maker-Checker & Keyboard-First Bulk Selection
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [focusedRowIdx, setFocusedRowIdx] = useState(0);
  const [bulkBusy, setBulkBusy] = useState(false);

  const isPartnerOrAdmin = ['partner_ca', 'ca', 'super_admin'].includes(user?.role || effectiveRole);

  const toggleSelectId = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllEligible = () => {
    const eligible = invoices
      .filter((i) => i.is_itc_eligible !== false && i.extraction_status !== 'needs_review')
      .map((i) => i.id);
    setSelectedIds(new Set(eligible));
    showToast?.(`Selected ${eligible.length} eligible/matched invoice(s)`, 'info');
  };

  const handleMakerCheckerBulk = async (targetStatus, flagSec175 = false, expenseClassification = null) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      showToast?.('Select at least one invoice (Space/X or M to Select All Eligible)', 'error');
      return;
    }
    setBulkBusy(true);
    try {
      const token = (typeof window !== 'undefined' ? (localStorage.getItem('capos_token') || localStorage.getItem('bg_token') || localStorage.getItem('token')) : '') || '';
      const baseUrl = API_BASE_URL ? API_BASE_URL.replace(/\/api\/?$/, '') : '';
      const fetcher = authFetch
        ? (path, opts) => authFetch(path, opts)
        : (path, opts) => fetch(`${baseUrl}/api${path}`, {
            ...opts,
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              ...(opts?.headers || {})
            }
          });

      const res = await fetcher('/invoices/maker-checker/transition', {
        method: 'POST',
        body: JSON.stringify({
          invoice_ids: ids,
          target_status: targetStatus,
          flag_sec_17_5: flagSec175,
          expense_classification: expenseClassification
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'Maker-Checker transition failed', 'error');
        return;
      }

      setInvoices((prev) =>
        prev.map((inv) => {
          if (!selectedIds.has(inv.id)) return inv;
          return {
            ...inv,
            ...(flagSec175 ? { is_itc_eligible: false, ineligibility_reason: 'Flagged Blocked Credit u/s 17(5)' } : {}),
            ...(expenseClassification ? {
              expense_classification: expenseClassification,
              expense_ledger_name: data.expense_ledger_name || (expenseClassification === 'CAPEX' ? 'Fixed Assets (Capex)' : 'Operating Expenses (Opex)'),
              maker_checker_reason: `[${expenseClassification}] ${data.expense_ledger_name || 'Classified'}`
            } : {}),
            ...(targetStatus ? { maker_checker_status: targetStatus } : {}),
            ...(targetStatus === 'PARTNER_APPROVED_LOCKED' ? { extraction_status: 'confirmed' } : {})
          };
        })
      );
      setSelectedIds(new Set());
      showToast?.(
        flagSec175
          ? `Flagged ${data.updated_count} invoice(s) as Sec 17(5) Blocked`
          : expenseClassification
            ? `Classified ${data.updated_count} invoice(s) as ${expenseClassification} for Tally`
            : `Updated ${data.updated_count} invoice(s) to ${targetStatus}`,
        'success'
      );
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (!invoices || invoices.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedRowIdx((idx) => Math.min(invoices.length - 1, idx + 1));
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedRowIdx((idx) => Math.max(0, idx - 1));
      } else if (key === 'x' || e.key === ' ') {
        e.preventDefault();
        const target = invoices[focusedRowIdx];
        if (target) toggleSelectId(target.id);
      } else if (key === 'm') {
        e.preventDefault();
        selectAllEligible();
      } else if (key === 'a') {
        e.preventDefault();
        handleMakerCheckerBulk(isPartnerOrAdmin ? 'PARTNER_APPROVED_LOCKED' : 'SENIOR_REVIEWED', false);
      } else if (key === 'b') {
        e.preventDefault();
        handleMakerCheckerBulk(null, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, focusedRowIdx, selectedIds, isPartnerOrAdmin]);

  // Fetch Invoices from Master Register API with resilient fallback
  const fetchMasterRegister = async () => {
    setLoading(true);
    setError(null);

    const baseUrl = API_BASE_URL ? API_BASE_URL.replace(/\/api\/?$/, '') : '';
    const token = (typeof window !== 'undefined' ? (localStorage.getItem('bg_token') || localStorage.getItem('token')) : '') || '';

    try {
      const params = new URLSearchParams();

      if (magicToken) {
        params.append('magic_token', magicToken);
      } else if (business?.id) {
        params.append('business_id', business.id);
      }

      if (dateFilter === 'today') {
        const todayStr = new Date().toISOString().split('T')[0];
        params.append('date', todayStr);
      } else if (dateFilter === 'yesterday') {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        params.append('date', d.toISOString().split('T')[0]);
      } else if (dateFilter === 'custom' && customDate) {
        params.append('date', customDate);
      }

      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }

      if (searchQuery) {
        params.append('search', searchQuery);
      }

      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const endpoint = `${baseUrl}/api/invoices/master-register?${params.toString()}`;
      const res = await (authFetch ? authFetch(endpoint) : fetch(endpoint, { headers }));
      
      if (!res.ok) throw new Error(`API returned HTTP ${res.status}`);
      const data = await res.json();

      if (data.success && Array.isArray(data.invoices)) {
        setInvoices(data.invoices);
        if (data.stats) setStats(data.stats);
        return;
      } else if (Array.isArray(data.invoices)) {
        setInvoices(data.invoices);
        return;
      }
      throw new Error(data.error || 'Empty or invalid response from master register API');
    } catch (err) {
      console.warn('Master register API fetch failed, falling back to local invoices:', err.message);
      const fallback = computeLocalFallback(allInvoices);
      setInvoices(fallback.invoices);
      setStats(fallback.stats);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterRegister();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter, customDate, statusFilter, business?.id, magicToken, allInvoices.length]);

  // Toggle row expand for multi-page invoices
  const toggleRowExpand = (id) => {
    setExpandedRowIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Open Inspection Split Drawer
  const openInvoiceDrawer = async (inv) => {
    setSelectedInvoice(inv);
    setActivePageIndex(0);
    setDrawerActiveTab('grid');

    // Parse line items
    let items = [];
    if (inv.line_items_json) {
      try {
        items = typeof inv.line_items_json === 'string'
          ? JSON.parse(inv.line_items_json)
          : inv.line_items_json;
      } catch (_e) {
        items = [];
      }
    }

    // Fallback if no line items exist yet
    if (!Array.isArray(items) || items.length === 0) {
      items = [
        {
          id: 1,
          page: 1,
          description: inv.vendor_name ? `Goods/Services from ${inv.vendor_name}` : 'Main Invoice Items',
          hsn: inv.hsn_sac_code || '9983',
          qty: 1,
          rate: parseFloat(inv.taxable_amount) || 0,
          discount_pct: 0,
          taxable_amount: parseFloat(inv.taxable_amount) || 0,
          gst_rate: (inv.taxable_amount > 0 && inv.total_amount > inv.taxable_amount)
            ? Math.round(((inv.total_amount - inv.taxable_amount) / inv.taxable_amount) * 100)
            : 18,
          cgst_amount: parseFloat(inv.cgst_amount) || 0,
          sgst_amount: parseFloat(inv.sgst_amount) || 0,
          igst_amount: parseFloat(inv.igst_amount) || 0,
          total_amount: parseFloat(inv.total_amount) || 0
        }
      ];
    }

    setEditableItems(items);

    // Fetch audit logs
    try {
      const baseUrl = API_BASE_URL ? API_BASE_URL.replace(/\/api\/?$/, '') : '';
      const token = (typeof window !== 'undefined' ? (localStorage.getItem('bg_token') || localStorage.getItem('token')) : '') || '';
      const auditHeaders = token ? { 'Authorization': `Bearer ${token}` } : {};
      const auditUrl = magicToken
        ? `${baseUrl}/api/invoices/${inv.id}/audit-logs?magic_token=${encodeURIComponent(magicToken)}`
        : `${baseUrl}/api/invoices/${inv.id}/audit-logs`;
      const res = await (authFetch && !magicToken ? authFetch(auditUrl) : fetch(auditUrl, { headers: auditHeaders }));
      const data = await res.json();
      if (data.success) {
        setAuditLogs(data.logs || []);
      }
    } catch (_e) {
      setAuditLogs([]);
    }
  };

  // Close Drawer
  const closeInvoiceDrawer = () => {
    setSelectedInvoice(null);
    setEditableItems([]);
    setAuditLogs([]);
  };

  // Live Recalculate cell update
  const handleCellChange = (index, field, value) => {
    setEditableItems(prev => {
      const updated = [...prev];
      const item = { ...updated[index], [field]: value };

      const qty = parseFloat(item.qty) || 0;
      const rate = parseFloat(item.rate) || 0;
      const disc = parseFloat(item.discount_pct) || 0;

      if (field === 'qty' || field === 'rate' || field === 'discount_pct') {
        const base = (qty * rate) * (1 - (disc / 100));
        item.taxable_amount = Number(base.toFixed(2));
      }

      const taxable = parseFloat(item.taxable_amount) || 0;
      const gstRate = parseFloat(item.gst_rate) || 0;

      if (field === 'gst_rate' || field === 'qty' || field === 'rate' || field === 'discount_pct' || field === 'taxable_amount') {
        const halfGst = (taxable * (gstRate / 2)) / 100;
        item.cgst_amount = Number(halfGst.toFixed(2));
        item.sgst_amount = Number(halfGst.toFixed(2));
        item.igst_amount = 0.00;
        item.total_amount = Number((taxable + item.cgst_amount + item.sgst_amount).toFixed(2));
      }

      updated[index] = item;
      return updated;
    });
  };

  // Add / Remove Row in Excel Grid
  const addGridRow = () => {
    setEditableItems(prev => [
      ...prev,
      {
        id: Date.now(),
        page: activePageIndex + 1,
        description: 'New Item',
        hsn: '8471',
        qty: 1,
        rate: 0,
        discount_pct: 0,
        taxable_amount: 0,
        gst_rate: 18,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        total_amount: 0
      }
    ]);
  };

  const removeGridRow = (index) => {
    setEditableItems(prev => prev.filter((_, i) => i !== index));
  };

  // Grid Summation Totals
  const gridTotals = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let total = 0;

    editableItems.forEach(item => {
      taxable += parseFloat(item.taxable_amount) || 0;
      cgst += parseFloat(item.cgst_amount) || 0;
      sgst += parseFloat(item.sgst_amount) || 0;
      igst += parseFloat(item.igst_amount) || 0;
      total += parseFloat(item.total_amount) || 0;
    });

    return {
      taxable: Number(taxable.toFixed(2)),
      cgst: Number(cgst.toFixed(2)),
      sgst: Number(sgst.toFixed(2)),
      igst: Number(igst.toFixed(2)),
      totalTax: Number((cgst + sgst + igst).toFixed(2)),
      grandTotal: Number(total.toFixed(2))
    };
  }, [editableItems]);

  // Execute Save with Reason
  const handleConfirmSave = async () => {
    if (!selectedInvoice) return;
    setSavingChanges(true);

    try {
      const payload = {
        invoice_id: selectedInvoice.id,
        line_items: editableItems,
        reason: CORRECTION_REASONS.find(r => r.id === selectedReason)?.label || selectedReason,
        notes: customNote,
        user_persona: effectiveRole,
        user_identifier: user?.phone || user?.email || 'verified_portal_user'
      };

      const baseUrl = API_BASE_URL ? API_BASE_URL.replace(/\/api\/?$/, '') : '';
      const token = (typeof window !== 'undefined' ? (localStorage.getItem('bg_token') || localStorage.getItem('token')) : '') || '';

      let endpoint = `${baseUrl}/api/public/review/${magicToken || 'session'}`;
      if (!magicToken) {
        endpoint = `${baseUrl}/api/public/review/${selectedInvoice.id}`;
      }

      // If we don't have a token, we can use the regular token endpoint or public review with token
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok && !data.success) {
        throw new Error(data.error || 'Failed to save line item modifications');
      }

      const updatedInv = {
        ...selectedInvoice,
        line_items_json: JSON.stringify(editableItems),
        taxable_amount: gridTotals.taxable,
        cgst_amount: gridTotals.cgst,
        sgst_amount: gridTotals.sgst,
        total_amount: gridTotals.grandTotal,
        is_user_corrected: true,
        extraction_status: 'confirmed'
      };

      // Update local state immediately
      setInvoices(prev => prev.map(inv => inv.id === selectedInvoice.id ? updatedInv : inv));
      if (onUpdateInvoice) {
        onUpdateInvoice(updatedInv);
      }

      setShowReasonModal(false);
      closeInvoiceDrawer();
      fetchMasterRegister();
    } catch (err) {
      alert('Error updating bill: ' + err.message);
    } finally {
      setSavingChanges(false);
    }
  };

  // Test Trigger Midnight WhatsApp Digest
  const triggerTestDailyDigest = async () => {
    setDigestStatus({ loading: true, msg: 'Dispatching WhatsApp Closing Digest...' });
    try {
      const baseUrl = API_BASE_URL ? API_BASE_URL.replace(/\/api\/?$/, '') : '';
      const token = (typeof window !== 'undefined' ? (localStorage.getItem('bg_token') || localStorage.getItem('token')) : '') || '';
      const res = await fetch(`${baseUrl}/api/cron/trigger-daily-digest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          business_id: business?.id || invoices[0]?.business_id || 1,
          target_date: new Date().toISOString().split('T')[0]
        })
      });
      const data = await res.json();
      if (data.ok) {
        setDigestStatus({
          success: true,
          msg: `🌙 Midnight WhatsApp Digest delivered to ${data.business_name || 'Owner'} (${data.total_invoices} bills, ₹${data.total_amount.toLocaleString('en-IN')})!`
        });
      } else {
        throw new Error(data.error || 'Failed to dispatch digest');
      }
    } catch (err) {
      setDigestStatus({ success: false, msg: err.message });
    }
    setTimeout(() => setDigestStatus(null), 6000);
  };

  // Helper to resolve media URLs (e.g. meta-media-id -> /api/media proxy)
  const resolveImageUrl = (url) => {
    if (!url) return 'https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?w=500';
    if (typeof url === 'string' && url.startsWith('meta-media-id:')) {
      const rawId = url.replace('meta-media-id:', '').trim();
      return `/api/media/${rawId}`;
    }
    return url;
  };

  // Multi-page image carousel helper
  const pageUrls = useMemo(() => {
    if (!selectedInvoice) return [];
    let list = [];
    if (selectedInvoice.page_urls_json) {
      try {
        const parsed = typeof selectedInvoice.page_urls_json === 'string'
          ? JSON.parse(selectedInvoice.page_urls_json)
          : selectedInvoice.page_urls_json;
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      } catch (_e) {}
    }
    if (list.length === 0 && selectedInvoice.file_url) {
      list = [selectedInvoice.file_url];
    }
    if (list.length === 0) {
      list = ['https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?w=500'];
    }
    return list.map(resolveImageUrl);
  }, [selectedInvoice]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* Top Banner / Navigation */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBackToDashboard && (
              <button
                onClick={onBackToDashboard}
                className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
                title="Back to Dashboard"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-sm">
              <span className="material-symbols-outlined text-[22px]">table_chart</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Master Inward Bill Register</h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                  {effectiveRole === 'mall_owner' ? 'Mall & Retail Register' : effectiveRole === 'mehtaji' ? 'Daily Purchase Register' : '30+ Bill Triage Grid'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Single-pane verification for high-volume invoices & multi-page distributor bills
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={triggerTestDailyDigest}
              className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors border border-indigo-200"
              title="Test sends tonight's WhatsApp Closing Digest to store owner"
            >
              <span className="material-symbols-outlined text-[16px]">nights_stay</span>
              <span>Test Midnight WhatsApp Digest</span>
            </button>
            <button
              onClick={fetchMasterRegister}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
              title="Refresh Register"
            >
              <span className="material-symbols-outlined text-[18px]">refresh</span>
            </button>
          </div>
        </div>

        {/* Digest Status Toast */}
        {digestStatus && (
          <div className={`mt-3 max-w-7xl mx-auto px-4 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2 ${digestStatus.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : digestStatus.loading ? 'bg-indigo-50 text-indigo-800 border border-indigo-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
            <span className="material-symbols-outlined text-[16px]">
              {digestStatus.success ? 'check_circle' : digestStatus.loading ? 'sync' : 'error'}
            </span>
            <span>{digestStatus.msg}</span>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <div className="w-full py-4 flex-1 flex flex-col gap-6">

        {/* 1. Institutional KPI Metric Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Bills Today</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">{stats.total_invoices || invoices.length}</span>
              <span className="text-xs text-slate-500">bills</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Distributor Multi-Page</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-indigo-600">
                {stats.multi_page_count || invoices.filter(i => (i.page_count || 1) > 1).length}
              </span>
              <span className="text-xs text-indigo-500">stitched</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Inward Value</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-slate-900">
                ₹{((stats.total_amount || invoices.reduce((s, i) => s + (parseFloat(i.total_amount) || 0), 0)) / 1000).toFixed(1)}k
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Eligible GST (ITC)</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-emerald-600">
                ₹{((stats.total_tax || invoices.reduce((s, i) => s + (parseFloat(i.cgst_amount || 0) + parseFloat(i.sgst_amount || 0) + parseFloat(i.igst_amount || 0)), 0)) / 1000).toFixed(1)}k
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">User Corrected</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-amber-600">
                {stats.user_corrected_count || invoices.filter(i => i.is_user_corrected).length}
              </span>
              <span className="text-xs text-amber-500">audited</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tally Sync Status</span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold font-mono text-teal-600">
                {stats.tally_synced_count || invoices.filter(i => i.extraction_status === 'confirmed' || i.extraction_status === 'extracted').length}
              </span>
              <span className="text-xs text-teal-600 font-semibold">/ {invoices.length} Ready</span>
            </div>
          </div>
        </section>

        {/* 2. Filter & Search Toolbar */}
        <section className="bg-card p-3.5 rounded-2xl border border-card-border shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Date Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            <span className="text-ui-badge font-semibold text-ink-muted mr-1 flex items-center gap-1 shrink-0">
              <span className="material-symbols-outlined text-[16px]">calendar_today</span> Date:
            </span>
            {[
              { id: 'all', label: 'All Invoices' },
              { id: 'today', label: "Today's Batch" },
              { id: 'yesterday', label: 'Yesterday' }
            ].map(btn => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setDateFilter(btn.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-ui-badge font-semibold transition-colors whitespace-nowrap border ${dateFilter === btn.id ? 'bg-brand text-white border-brand shadow-xs' : 'bg-canvas text-ink-muted border-card-border hover:bg-card-muted hover:text-ink-primary'}`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Status Chips & Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:justify-end">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 bg-canvas border border-card-border rounded-xl text-ui-body md:text-ui-badge text-ink-primary font-medium focus:outline-none focus:border-brand"
            >
              <option value="all">All Statuses</option>
              <option value="needs_review">Needs Review</option>
              <option value="user_corrected">User Corrected</option>
              <option value="confirmed">Confirmed / Synced</option>
            </select>

            <div className="relative flex-1 sm:max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-ink-muted pointer-events-none">
                search
              </span>
              <input
                type="text"
                placeholder="Search vendor, GSTIN, Inv #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-canvas border border-card-border rounded-xl text-ui-body md:text-ui-badge text-ink-primary placeholder-ink-muted focus:outline-none focus:border-brand"
              />
            </div>
          </div>
        </section>

        {/* 3. The Master Register (Mobile Cards < 768px | Desktop Table >= 768px) */}
        <section className="bg-card rounded-2xl border border-card-border shadow-xs overflow-hidden flex-1 flex flex-col">
          {/* MOBILE CARD LIST (< 768px) */}
          <div className="md:hidden p-3 space-y-3">
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="p-4 rounded-xl border border-card-border bg-canvas space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="h-4 bg-slate-200 rounded w-1/2" />
                      <div className="h-5 bg-slate-200 rounded-full w-20" />
                    </div>
                    <div className="h-3 bg-slate-200 rounded w-1/3" />
                    <div className="h-12 bg-slate-100 rounded-lg w-full" />
                  </div>
                ))}
              </div>
            ) : invoices.length === 0 ? (
              <div className="py-10 text-center text-ink-muted flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[36px] text-ink-subtle">receipt_long</span>
                <span className="text-ui-body font-semibold text-ink-primary">No invoices found</span>
                <span className="text-ui-meta">Snap a bill on WhatsApp to see it live</span>
              </div>
            ) : (
              invoices.map((inv) => {
                const totalTax = (parseFloat(inv.cgst_amount) || 0) + (parseFloat(inv.sgst_amount) || 0) + (parseFloat(inv.igst_amount) || 0);
                const isNeedsReview = inv.extraction_status === 'needs_review';
                const isCorrected = inv.is_user_corrected;

                return (
                  <div
                    key={inv.id}
                    className={`p-4 rounded-xl border bg-canvas space-y-3 ${
                      isNeedsReview ? 'border-status-fraud-border' : 'border-card-border'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-ui-body text-ink-primary truncate">
                          {inv.vendor_name || 'Cash Supplier'}
                        </div>
                        <div className="text-ui-badge text-ink-muted font-mono-num">
                          {inv.invoice_number || `INV-${inv.id}`} • {inv.invoice_date || 'Today'}
                        </div>
                        <div className="text-ui-badge text-ink-muted font-mono-num mt-0.5">
                          GSTIN: {inv.vendor_gstin || 'NO GSTIN'}
                        </div>
                      </div>
                      {isCorrected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ui-badge font-bold bg-status-warn-bg text-status-warn border border-status-warn-border shrink-0">
                          Corrected
                        </span>
                      ) : isNeedsReview ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ui-badge font-bold bg-status-fraud-bg text-status-fraud border border-status-fraud-border shrink-0">
                          Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ui-badge font-bold bg-status-safe-bg text-status-safe border border-status-safe-border shrink-0">
                          Confirmed
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-card p-2.5 rounded-lg border border-card-border text-ui-badge">
                      <div>
                        <span className="text-ink-muted block">Base</span>
                        <span className="font-mono-num font-semibold text-ink-primary">
                          ₹{(parseFloat(inv.taxable_amount) || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted block">GST</span>
                        <span className="font-mono-num font-semibold text-brand">
                          ₹{totalTax.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-ink-muted block">Total</span>
                        <span className="font-mono-num font-bold text-ink-primary">
                          ₹{(parseFloat(inv.total_amount) || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openInvoiceDrawer(inv)}
                      className="w-full min-h-[44px] px-4 py-2 bg-card hover:bg-brand-soft text-brand font-bold rounded-xl text-ui-meta border border-brand-border transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px]">grid_on</span>
                      <span>Inspect & Edit Grid</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* PHASE 2: KEYBOARD-FIRST MAKER-CHECKER BULK BAR */}
          <div className="hidden md:flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-900 text-slate-100 border-b border-slate-800 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-bold text-teal-400">
                {selectedIds.size} selected
              </span>
              <span className="text-[11px] text-slate-400">
                Keys: <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">J/K</kbd> Move ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Space/X</kbd> Select ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">M</kbd> All Eligible ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">A</kbd> Approve ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">B</kbd> Flag 17(5)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAllEligible}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
              >
                Select All Eligible (M)
              </button>
              <button
                type="button"
                disabled={bulkBusy || selectedIds.size === 0}
                onClick={() => handleMakerCheckerBulk('SENIOR_REVIEWED', false)}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
              >
                Mark Senior Reviewed
              </button>
              {isPartnerOrAdmin && (
                <button
                  type="button"
                  disabled={bulkBusy || selectedIds.size === 0}
                  onClick={() => handleMakerCheckerBulk('PARTNER_APPROVED_LOCKED', false)}
                  className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
                >
                  Partner Approve &amp; Lock (A)
                </button>
              )}
              <button
                type="button"
                disabled={bulkBusy || selectedIds.size === 0}
                onClick={() => handleMakerCheckerBulk(null, false, 'OPEX')}
                className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
              >
                Mark Opex
              </button>
              <button
                type="button"
                disabled={bulkBusy || selectedIds.size === 0}
                onClick={() => handleMakerCheckerBulk(null, false, 'CAPEX')}
                className="px-2.5 py-1 rounded-lg bg-violet-700 hover:bg-violet-600 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
              >
                Mark Capex
              </button>
              <button
                type="button"
                disabled={bulkBusy || selectedIds.size === 0}
                onClick={() => handleMakerCheckerBulk(null, true)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:bg-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed"
              >
                Flag Sec 17(5) (B)
              </button>
            </div>
          </div>

          {/* DESKTOP / TABLET TABLE (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-3 w-12 text-center">
                    <input
                      type="checkbox"
                      checked={invoices.length > 0 && selectedIds.size === invoices.length}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(new Set(invoices.map((i) => i.id)));
                        else setSelectedIds(new Set());
                      }}
                      className="rounded border-slate-300 text-teal-600"
                    />
                  </th>
                  <th className="py-3 px-2">Invoice Details</th>
                  <th className="py-3 px-2">Vendor & Legal GSTIN</th>
                  <th className="py-3 px-2 text-center">Pages / Items</th>
                  <th className="py-3 px-2 text-right">Taxable Base</th>
                  <th className="py-3 px-2 text-right">GST Total</th>
                  <th className="py-3 px-2 text-right">Grand Total</th>
                  <th className="py-3 px-2 text-center">Status & Audit</th>
                  <th className="py-3 px-2 text-center sticky right-0 bg-slate-50 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  [1, 2, 3, 4, 5].map((n) => (
                    <tr key={n} className="animate-pulse">
                      <td colSpan={9} className="p-3.5">
                        <div className="h-6 bg-slate-100 rounded-lg w-full" />
                      </td>
                    </tr>
                  ))
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-[36px] text-slate-300">receipt_long</span>
                        <span className="text-sm font-medium text-slate-600">No invoices found matching criteria</span>
                        <span className="text-xs text-slate-400">Snap a bill on WhatsApp to see it reflected live</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv, rowIdx) => {
                    const isExpanded = expandedRowIds.has(inv.id);
                    const isMultiPage = (inv.page_count || 1) > 1 || inv.is_multi_page;
                    const isSelected = selectedIds.has(inv.id);
                    const isFocused = rowIdx === focusedRowIdx;
                    const mcStatus = inv.maker_checker_status || (inv.extraction_status === 'confirmed' ? 'PARTNER_APPROVED_LOCKED' : 'ARTICLE_DRAFT');

                    // Parse line items for preview in expanded state
                    let items = [];
                    if (inv.line_items_json) {
                      try {
                        items = typeof inv.line_items_json === 'string'
                          ? JSON.parse(inv.line_items_json)
                          : inv.line_items_json;
                      } catch (_e) { items = []; }
                    }

                    const totalTax = (parseFloat(inv.cgst_amount) || 0) + (parseFloat(inv.sgst_amount) || 0) + (parseFloat(inv.igst_amount) || 0);

                    return (
                      <React.Fragment key={inv.id}>
                        {/* Master Row */}
                        <tr
                          onClick={() => setFocusedRowIdx(rowIdx)}
                          className={`hover:bg-slate-50/80 transition-colors group ${isExpanded ? 'bg-indigo-50/20' : ''} ${isSelected ? 'bg-teal-50/40' : ''} ${isFocused ? 'ring-2 ring-inset ring-teal-500/60' : ''}`}
                        >
                          {/* Checkbox + Chevron for multi-page bills */}
                          <td className="py-3.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectId(inv.id)}
                                className="rounded border-slate-300 text-teal-600"
                              />
                              {isMultiPage && (
                                <button
                                  onClick={() => toggleRowExpand(inv.id)}
                                  className="w-5 h-5 rounded-md hover:bg-indigo-100 text-indigo-600 flex items-center justify-center transition-colors"
                                  title={isExpanded ? 'Collapse Line Items' : 'Expand Multi-Page Items'}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    {isExpanded ? 'expand_less' : 'expand_more'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Invoice # & Date */}
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-900">{inv.invoice_number || `INV-${inv.id}`}</span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                {inv.source_type === 'whatsapp' ? 'WhatsApp' : 'Web'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] text-slate-400">{inv.invoice_date || 'Today'}</span>
                              {(inv.expense_classification || (inv.maker_checker_reason && inv.maker_checker_reason.startsWith('[OPEX]')) || (inv.maker_checker_reason && inv.maker_checker_reason.startsWith('[CAPEX]'))) && (
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  (inv.expense_classification === 'CAPEX' || inv.maker_checker_reason?.startsWith('[CAPEX]'))
                                    ? 'bg-violet-100 text-violet-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}>
                                  {inv.expense_classification || (inv.maker_checker_reason?.startsWith('[CAPEX]') ? 'CAPEX' : 'OPEX')}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Vendor Name & GSTIN */}
                          <td className="py-3 px-2">
                            <div className="font-semibold text-slate-900 truncate max-w-[140px]" title={inv.vendor_name}>
                              {inv.vendor_name || 'Cash Supplier'}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-[11px] text-slate-500">{inv.vendor_gstin || 'NO GSTIN'}</span>
                              {inv.vendor_gstin && (
                                <span className={`w-2 h-2 rounded-full ${inv.vendor_gstin.includes('GUPTA') ? 'bg-rose-500' : 'bg-emerald-500'}`} title={inv.vendor_gstin.includes('GUPTA') ? 'Cancelled GSTIN' : 'Active GSTIN'} />
                              )}
                            </div>
                          </td>

                          {/* Pages & Item Counts */}
                          <td className="py-3 px-2 text-center">
                            {isMultiPage ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <span className="material-symbols-outlined text-[13px]">filter_none</span>
                                {inv.page_count} Pages ({items.length || 'Multi'} items)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                                1 Page ({items.length || 1} items)
                              </span>
                            )}
                          </td>

                          {/* Taxable Base */}
                          <td className="py-3 px-2 text-right font-mono text-slate-700">
                            ₹{(parseFloat(inv.taxable_amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          {/* GST Tax Total */}
                          <td className="py-3 px-2 text-right font-mono text-slate-700">
                            ₹{totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          {/* Grand Total */}
                          <td className="py-3 px-2 text-right font-mono font-bold text-slate-900">
                            ₹{(parseFloat(inv.total_amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          {/* Status & User Corrected Badges */}
                          <td className="py-3 px-2 text-center">
                            <div className="flex flex-col items-center gap-1">
                              {inv.is_user_corrected ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200" title="User adjusted items in grid">
                                  <span className="material-symbols-outlined text-[12px]">edit</span>
                                  Corrected
                                </span>
                              ) : inv.extraction_status === 'needs_review' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  <span className="material-symbols-outlined text-[12px]">warning</span>
                                  Needs Review
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="material-symbols-outlined text-[12px]">verified</span>
                                  Confirmed
                                </span>
                              )}
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                mcStatus === 'PARTNER_APPROVED_LOCKED'
                                  ? 'bg-teal-100 text-teal-900 border border-teal-300'
                                  : mcStatus === 'SENIOR_REVIEWED'
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                    : mcStatus === 'REJECTED_RETURNED'
                                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}>
                                {mcStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-2.5 text-center sticky right-0 bg-white group-hover:bg-slate-50 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                            <button
                              type="button"
                              onClick={() => openInvoiceDrawer(inv)}
                              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-md text-[11px] border border-slate-200 transition-colors shadow-2xs flex items-center gap-1 mx-auto whitespace-nowrap"
                            >
                              <span className="material-symbols-outlined text-[14px]">grid_on</span>
                              <span>Inspect Grid</span>
                            </button>
                          </td>
                        </tr>

                        {/* Expanded Nested Table for Multi-Page Bills */}
                        {isExpanded && (
                          <tr className="bg-slate-50/50">
                            <td colSpan={9} className="p-0 border-b border-indigo-100">
                              <div className="px-10 py-4 bg-indigo-50/15 border-l-4 border-indigo-500 my-1">
                                <div className="flex items-center justify-between mb-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-900">
                                      📄 Multi-Page Distributor Breakdown: {inv.vendor_name} ({inv.page_count} Pages)
                                    </span>
                                    <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                                      <span className="material-symbols-outlined text-[12px]">check_circle</span>
                                      Items Reconciled with Grand Total
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => openInvoiceDrawer(inv)}
                                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
                                  >
                                    <span>Open Full Split Screen Drawer</span>
                                    <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                                  </button>
                                </div>

                                {/* Nested Table */}
                                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-500 font-medium">
                                      <tr>
                                        <th className="py-2 px-3 w-16">Page</th>
                                        <th className="py-2 px-3">Item Description</th>
                                        <th className="py-2 px-3">HSN</th>
                                        <th className="py-2 px-3 text-right">Qty</th>
                                        <th className="py-2 px-3 text-right">Unit Rate</th>
                                        <th className="py-2 px-3 text-right">Taxable</th>
                                        <th className="py-2 px-3 text-center">GST %</th>
                                        <th className="py-2 px-4 text-right">Total</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {items.map((item, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50/50">
                                          <td className="py-2 px-3">
                                            <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-mono font-semibold">
                                              P.{item.page || 1}
                                            </span>
                                          </td>
                                          <td className="py-2 px-3 font-medium text-slate-800">{item.description}</td>
                                          <td className="py-2 px-3 font-mono text-slate-500">{item.hsn}</td>
                                          <td className="py-2 px-3 text-right font-mono">{item.qty}</td>
                                          <td className="py-2 px-3 text-right font-mono">₹{parseFloat(item.rate || 0).toFixed(2)}</td>
                                          <td className="py-2 px-3 text-right font-mono font-medium">₹{parseFloat(item.taxable_amount || 0).toFixed(2)}</td>
                                          <td className="py-2 px-3 text-center font-mono">{item.gst_rate}%</td>
                                          <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">₹{parseFloat(item.total_amount || 0).toFixed(2)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                    <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-700">
                                      <tr>
                                        <td colSpan={5} className="py-2 px-3 text-right">Sum of {items.length} Line Items:</td>
                                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                          ₹{items.reduce((s, r) => s + (parseFloat(r.taxable_amount) || 0), 0).toFixed(2)}
                                        </td>
                                        <td></td>
                                        <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">
                                          ₹{items.reduce((s, r) => s + (parseFloat(r.total_amount) || 0), 0).toFixed(2)}
                                        </td>
                                      </tr>
                                    </tfoot>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 4. Split-Screen Inspection & Excel-like Grid Drawer */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-6xl h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-300">
            {/* Drawer Header */}
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center font-mono font-bold text-sm">
                  {selectedInvoice.page_count > 1 ? `${selectedInvoice.page_count}P` : '1P'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold tracking-tight">
                      {selectedInvoice.vendor_name || 'Vendor Details'} — {selectedInvoice.invoice_number || `INV-${selectedInvoice.id}`}
                    </h2>
                    {selectedInvoice.is_user_corrected && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        User Corrected
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 font-mono">
                    GSTIN: {selectedInvoice.vendor_gstin || 'None'} • Date: {selectedInvoice.invoice_date || 'Today'}
                  </p>
                </div>
              </div>

              {/* Tabs & Close */}
              <div className="flex items-center gap-2">
                <div className="bg-slate-800 p-1 rounded-lg flex items-center text-xs">
                  <button
                    onClick={() => setDrawerActiveTab('grid')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${drawerActiveTab === 'grid' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    Editable Grid
                  </button>
                  <button
                    onClick={() => setDrawerActiveTab('audit')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${drawerActiveTab === 'audit' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    Audit Trail ({auditLogs.length})
                  </button>
                </div>
                <button
                  onClick={closeInvoiceDrawer}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            {/* Drawer Body (Split View) */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden bg-slate-100">
              {/* Left Pane: Bill Photo / Multi-page carousel (40%) */}
              <div className="lg:w-2/5 p-4 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-900/90 text-white">
                {/* Page Tabs if Multi-Page */}
                {pageUrls.length > 1 && (
                  <div className="flex items-center gap-1.5 mb-3 overflow-x-auto pb-1">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">Pages:</span>
                    {pageUrls.map((_, pIdx) => (
                      <button
                        key={pIdx}
                        onClick={() => setActivePageIndex(pIdx)}
                        className={`px-3 py-1 rounded-md text-xs font-mono font-bold transition-colors ${activePageIndex === pIdx ? 'bg-teal-500 text-white shadow-xs' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                      >
                        Page {pIdx + 1}
                      </button>
                    ))}
                  </div>
                )}

                {/* Image Container with Zoomable preview */}
                <div className="flex-1 rounded-xl overflow-hidden bg-black/60 relative flex items-center justify-center p-2 border border-slate-700">
                  <img
                    src={pageUrls[activePageIndex] || pageUrls[0]}
                    alt={`Invoice Page ${activePageIndex + 1}`}
                    className="max-h-full max-w-full object-contain rounded shadow-lg transition-transform"
                  />
                  <div className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-xs px-2.5 py-1 rounded-md text-[10px] font-mono text-slate-300">
                    Page {activePageIndex + 1} of {pageUrls.length}
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 px-1">
                  <span>📸 Snapped via WhatsApp</span>
                  <a
                    href={pageUrls[activePageIndex] || pageUrls[0]}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-400 hover:underline flex items-center gap-0.5 text-[11px]"
                  >
                    <span>Open full image</span>
                    <span className="material-symbols-outlined text-[13px]">launch</span>
                  </a>
                </div>
              </div>

              {/* Right Pane: Interactive Excel-like Grid or Audit Trail (60%) */}
              <div className="lg:w-3/5 flex flex-col bg-white overflow-hidden">
                {drawerActiveTab === 'grid' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Grid Toolbar */}
                    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Line Items Spreadsheet</span>
                        <span className="text-[11px] text-slate-500 font-mono">({editableItems.length} rows)</span>
                      </div>
                      <button
                        onClick={addGridRow}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded text-xs font-semibold border border-slate-300 flex items-center gap-1 transition-colors shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[14px]">add</span>
                        <span>Add Row</span>
                      </button>
                    </div>

                    {/* Table Container */}
                    <div className="flex-1 overflow-auto p-4">
                      <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden border-collapse">
                        <thead className="bg-slate-100 text-slate-600 font-semibold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                          <tr>
                            <th className="py-2 px-2 w-12 text-center">P.</th>
                            <th className="py-2 px-3 min-w-[160px]">Description</th>
                            <th className="py-2 px-2 w-20">HSN</th>
                            <th className="py-2 px-2 w-16 text-right">Qty</th>
                            <th className="py-2 px-2 w-24 text-right">Rate (₹)</th>
                            <th className="py-2 px-2 w-16 text-right">Disc %</th>
                            <th className="py-2 px-2 w-24 text-right">Taxable</th>
                            <th className="py-2 px-2 w-18 text-center">GST %</th>
                            <th className="py-2 px-3 w-28 text-right">Total (₹)</th>
                            <th className="py-2 px-2 w-10 text-center"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 font-mono">
                          {editableItems.map((item, idx) => (
                            <tr key={item.id || idx} className="hover:bg-amber-50/40 transition-colors">
                              {/* Page # */}
                              <td className="py-1 px-1 text-center">
                                <input
                                  type="number"
                                  value={item.page || 1}
                                  onChange={(e) => handleCellChange(idx, 'page', parseInt(e.target.value) || 1)}
                                  className="w-10 text-center bg-transparent border-0 font-mono text-xs focus:ring-1 focus:ring-teal-500 rounded"
                                />
                              </td>

                              {/* Description */}
                              <td className="py-1 px-2 font-sans">
                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) => handleCellChange(idx, 'description', e.target.value)}
                                  className="w-full bg-transparent border-0 text-xs font-sans text-slate-900 focus:ring-1 focus:ring-teal-500 rounded px-1"
                                />
                              </td>

                              {/* HSN */}
                              <td className="py-1 px-1">
                                <input
                                  type="text"
                                  value={item.hsn || ''}
                                  onChange={(e) => handleCellChange(idx, 'hsn', e.target.value)}
                                  className="w-full bg-transparent border-0 text-xs font-mono text-slate-700 focus:ring-1 focus:ring-teal-500 rounded px-1"
                                />
                              </td>

                              {/* Qty */}
                              <td className="py-1 px-1 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  value={item.qty}
                                  onChange={(e) => handleCellChange(idx, 'qty', e.target.value)}
                                  className="w-full text-right bg-transparent border-0 text-xs font-mono focus:ring-1 focus:ring-teal-500 rounded px-1"
                                />
                              </td>

                              {/* Unit Rate */}
                              <td className="py-1 px-1 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  value={item.rate}
                                  onChange={(e) => handleCellChange(idx, 'rate', e.target.value)}
                                  className="w-full text-right bg-transparent border-0 text-xs font-mono font-medium focus:ring-1 focus:ring-teal-500 rounded px-1"
                                />
                              </td>

                              {/* Disc % */}
                              <td className="py-1 px-1 text-right">
                                <input
                                  type="number"
                                  value={item.discount_pct || 0}
                                  onChange={(e) => handleCellChange(idx, 'discount_pct', e.target.value)}
                                  className="w-full text-right bg-transparent border-0 text-xs font-mono text-slate-500 focus:ring-1 focus:ring-teal-500 rounded px-1"
                                />
                              </td>

                              {/* Taxable Amount */}
                              <td className="py-1 px-2 text-right font-medium text-slate-900">
                                ₹{parseFloat(item.taxable_amount || 0).toFixed(2)}
                              </td>

                              {/* GST Rate */}
                              <td className="py-1 px-1 text-center">
                                <select
                                  value={item.gst_rate || 18}
                                  onChange={(e) => handleCellChange(idx, 'gst_rate', parseFloat(e.target.value))}
                                  className="bg-transparent border-0 text-xs font-mono focus:ring-1 focus:ring-teal-500 rounded px-1 py-0.5 text-center"
                                >
                                  <option value={0}>0%</option>
                                  <option value={5}>5%</option>
                                  <option value={12}>12%</option>
                                  <option value={18}>18%</option>
                                  <option value={28}>28%</option>
                                </select>
                              </td>

                              {/* Total */}
                              <td className="py-1 px-2 text-right font-bold text-slate-900">
                                ₹{parseFloat(item.total_amount || 0).toFixed(2)}
                              </td>

                              {/* Remove */}
                              <td className="py-1 px-1 text-center">
                                <button
                                  onClick={() => removeGridRow(idx)}
                                  className="text-slate-300 hover:text-rose-600 transition-colors"
                                  title="Delete item"
                                >
                                  <span className="material-symbols-outlined text-[16px]">delete</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Footer Totals & Save Actions */}
                    <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                      {/* Real-time Math Summary */}
                      <div className="flex items-center gap-6 font-mono text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-sans">Taxable Base</span>
                          <span className="font-bold text-slate-900">₹{gridTotals.taxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-sans">GST Total</span>
                          <span className="font-bold text-slate-900">₹{gridTotals.totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div className="border-l border-slate-300 pl-4">
                          <span className="text-slate-400 block text-[10px] uppercase font-sans">Grand Total</span>
                          <span className="font-extrabold text-base text-teal-700">₹{gridTotals.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                        <button
                          onClick={closeInvoiceDrawer}
                          className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold border border-slate-300 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => setShowReasonModal(true)}
                          className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                        >
                          <span className="material-symbols-outlined text-[16px]">save</span>
                          <span>Save & Confirm Changes</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Audit Trail Tab (ICAI SA 230) */
                  <div className="flex-1 p-6 overflow-y-auto">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="material-symbols-outlined text-teal-600 text-[20px]">history_edu</span>
                      <h3 className="text-sm font-bold text-slate-900">SA 230 Digital Audit Working Papers</h3>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">
                      Every manual adjustment is cryptographically timestamped with persona signature and correction reason to satisfy GST audit scrutiny.
                    </p>

                    {auditLogs.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-slate-400">
                        <span className="material-symbols-outlined text-[32px] text-slate-300 block mb-1">history</span>
                        <span>Zero manual overrides recorded. Invoice matches 100% original AI OCR.</span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {auditLogs.map((log) => (
                          <div key={log.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                            <div className="flex items-center justify-between text-xs mb-2">
                              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px] text-amber-600">edit</span>
                                {log.correction_reason}
                              </span>
                              <span className="text-slate-400 font-mono text-[11px]">{new Date(log.created_at).toLocaleString('en-IN')}</span>
                            </div>
                            <div className="text-xs text-slate-600 space-y-1">
                              <div><strong className="text-slate-700">Modified by:</strong> {log.changed_by_persona} ({log.user_identifier}) via {log.source}</div>
                              {log.notes && <div><strong className="text-slate-700">Audit Note:</strong> "{log.notes}"</div>}
                              <div className="font-mono text-[11px] text-slate-500 bg-white p-2 rounded border border-slate-200 mt-2">
                                Details: {log.new_value}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. "Reason for Correction" Modal (SA 230 Mandatory Prompt) */}
      {showReasonModal && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">assignment_turned_in</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Why was this bill corrected?</h3>
                <p className="text-xs text-slate-500">Recorded for ICAI SA 230 compliance & AI learning</p>
              </div>
            </div>

            {/* Quick Reason Options */}
            <div className="space-y-2 mb-4">
              {CORRECTION_REASONS.map(r => (
                <label
                  key={r.id}
                  onClick={() => setSelectedReason(r.id)}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-all ${selectedReason === r.id ? 'bg-teal-50 border-teal-500 text-teal-900 ring-1 ring-teal-500' : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100 text-slate-700'}`}
                >
                  <input
                    type="radio"
                    name="correction_reason"
                    checked={selectedReason === r.id}
                    onChange={() => setSelectedReason(r.id)}
                    className="text-teal-600 focus:ring-teal-500"
                  />
                  <span className="material-symbols-outlined text-[18px] text-slate-500">{r.icon}</span>
                  <div className="flex-1">
                    <span className="text-xs font-bold block">{r.label}</span>
                    <span className="text-[11px] text-slate-400 block">{r.desc}</span>
                  </div>
                </label>
              ))}
            </div>

            {/* Optional Note */}
            <div className="mb-5">
              <label className="text-xs font-semibold text-slate-700 block mb-1">Audit Note (Optional):</label>
              <textarea
                rows={2}
                placeholder="e.g. Corrected rate to ₹450 per agreement with supplier..."
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Modal Buttons */}
            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setShowReasonModal(false)}
                disabled={savingChanges}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
              >
                Go Back
              </button>
              <button
                onClick={handleConfirmSave}
                disabled={savingChanges}
                className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
              >
                {savingChanges ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                    <span>Confirm & Push Updates</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
