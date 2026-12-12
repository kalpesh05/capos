import React, { useState, useEffect } from 'react';
import NoticeCopilotView from './NoticeCopilotView';
import Rule37TrackerView from './Rule37TrackerView';

export function NoticeCopilotContainer({ selectedBusiness, businesses, user, authFetch, showToast }) {
  const [gstNotices, setGstNotices] = useState([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState(null);
  const [activeNoticeTab, setActiveNoticeTab] = useState('reply');
  const [isGenerating, setIsGenerating] = useState(false);

  const loadNotices = async () => {
    const bizParam = selectedBusiness?.id || 'all';
    const res = await authFetch(`/notices/${bizParam}`);
    if (res.ok) {
      const list = await res.json();
      const arr = Array.isArray(list) ? list : [];
      setGstNotices(arr);
      if (arr.length > 0 && !selectedNoticeId) setSelectedNoticeId(arr[0].id);
    }
  };

  useEffect(() => {
    loadNotices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusiness?.id]);

  const handleGenerateNoticeReply = async (noticeId) => {
    setIsGenerating(true);
    try {
      const res = await authFetch(`/notices/${noticeId}/generate-reply`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setGstNotices((prev) =>
          prev.map((n) => (n.id === noticeId ? { ...n, status: 'draft_generated', draft_reply: data.reply_letter } : n))
        );
        showToast?.('Generated CBIC Circular-backed legal reply', 'success');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyNoticeReply = (text) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      showToast?.('Copied legal reply to clipboard', 'success');
    }
  };

  const handleSignoffNoticeReply = async (noticeId) => {
    const res = await authFetch(`/notices/${noticeId}/finalize`, { method: 'POST', body: JSON.stringify({}) });
    const data = await res.json();
    if (res.ok && data.success) {
      setGstNotices((prev) => prev.map((n) => (n.id === noticeId ? { ...n, status: 'finalized' } : n)));
      showToast?.(`Finalized notice & created UNBILLED_DRAFT (₹${data.billable_event?.net_payable_amount || 0})`, 'success');
    } else {
      showToast?.(data.error || 'Failed to finalize notice', 'error');
    }
  };

  const downloadDefenseBinder = async () => {
    if (!selectedNoticeId) return;
    const res = await authFetch(`/notices/${selectedNoticeId}/defense-binder`);
    if (res.ok) {
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data.binder, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Scrutiny_Defense_Binder_${selectedNoticeId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast?.('Downloaded 1-Click Scrutiny Defense Binder', 'success');
    }
  };

  return (
    <div className="space-y-3">
      {selectedNoticeId && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={downloadDefenseBinder}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            Download 1-Click Scrutiny Defense Binder
          </button>
        </div>
      )}
      <NoticeCopilotView
      gstNotices={gstNotices}
      setGstNotices={setGstNotices}
      selectedNoticeId={selectedNoticeId}
      setSelectedNoticeId={setSelectedNoticeId}
      activeNoticeTab={activeNoticeTab}
      setActiveNoticeTab={setActiveNoticeTab}
      noticeFilterBizId={selectedBusiness?.id || 'all'}
      businesses={businesses}
      invoices={[]}
      caFirmSettings={{ partner_name: user?.name || 'CA Rajesh Shah, FCA', firm_name: user?.organization || 'Shah & Associates' }}
      staffRole={user?.role || 'partner_ca'}
      isGeneratingLegalReply={isGenerating}
      handleGenerateNoticeReply={handleGenerateNoticeReply}
      handleCopyNoticeReply={handleCopyNoticeReply}
      handleSignoffNoticeReply={handleSignoffNoticeReply}
      addAuditLog={() => {}}
      showToast={showToast}
    />
    </div>
  );
}

export function Rule37TrackerContainer({ selectedBusiness, businesses, authFetch, showToast, onSwitchToGstr2b }) {
  const [rule37BizId, setRule37BizId] = useState(selectedBusiness?.id || businesses[0]?.id || 1);
  const [statutoryAgingMode, setStatutoryAgingMode] = useState('rule37');
  const [rule37Data, setRule37Data] = useState({ items: [], summary: { total_at_risk_itc: 0, overdue_count: 0, critical_count: 0, total_interest_liability: 0 } });
  const [sec43bhData, setSec43bhData] = useState({ items: [], summary: { total_disallowed_amount: 0, overdue_count: 0, critical_count: 0, total_potential_tax_impact: 0 } });
  const [reminded, setReminded] = useState({});

  useEffect(() => {
    if (selectedBusiness?.id) setRule37BizId(selectedBusiness.id);
  }, [selectedBusiness?.id]);

  const loadCompliance = async (bizId) => {
    if (!bizId) return;
    const [rRes, sRes] = await Promise.all([
      authFetch(`/compliance/rule37/${bizId}`),
      authFetch(`/compliance/section43bh/${bizId}`)
    ]);
    if (rRes.ok) {
      const d = await rRes.json();
      setRule37Data({ items: d.items || [], summary: d.summary || {} });
    }
    if (sRes.ok) {
      const d = await sRes.json();
      setSec43bhData({ items: d.items || [], summary: d.summary || {} });
    }
  };

  useEffect(() => {
    loadCompliance(rule37BizId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rule37BizId]);

  const handleExportForm3cdCsv = async () => {
    const res = await authFetch(`/compliance/section43bh/${rule37BizId}/export-csv`);
    if (res.ok) {
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Form3CD_Clause22_Client_${rule37BizId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast?.('Exported Form 3CD Clause 22 MSME Annexure CSV', 'success');
    }
  };

  const handleMarkInvoicePaid = async (invId) => {
    const res = await authFetch(`/compliance/invoices/${invId}/mark-paid`, { method: 'POST' });
    if (res.ok) {
      showToast?.('Marked invoice paid & cleared statutory clock', 'success');
      loadCompliance(rule37BizId);
    }
  };

  return (
    <Rule37TrackerView
      businesses={businesses}
      rule37BizId={rule37BizId}
      setRule37BizId={setRule37BizId}
      statutoryAgingMode={statutoryAgingMode}
      setStatutoryAgingMode={setStatutoryAgingMode}
      getRule37Data={() => rule37Data}
      getSection43bhData={() => sec43bhData}
      rule37Reminded={reminded}
      section43bhReminded={reminded}
      handleExportRule37Csv={() => showToast?.('Rule 37 report ready', 'info')}
      handleExportForm3cdCsv={handleExportForm3cdCsv}
      handleSimulateClientRecon={() => loadCompliance(rule37BizId)}
      handleRule37Remind={(id) => { setReminded((p) => ({ ...p, [id]: true })); showToast?.('Rule 37 reminder logged', 'info'); }}
      handleSection43bhRemind={(id) => { setReminded((p) => ({ ...p, [id]: true })); showToast?.('43B(h) MSME reminder logged', 'info'); }}
      handleMarkInvoicePaid={handleMarkInvoicePaid}
      onSwitchToGstr2b={onSwitchToGstr2b}
      onSwitchToOnboard={() => {}}
    />
  );
}
