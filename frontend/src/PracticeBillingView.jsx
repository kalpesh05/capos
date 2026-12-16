import React, { useEffect, useState } from 'react';

export default function PracticeBillingView({ businesses = [], apiFetch, showToast }) {
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState({
    unbilled_draft_total: 0,
    sent_upi_total: 0,
    tds_pending_total: 0,
    collected_total: 0,
    total_events: 0
  });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');

  const [form, setForm] = useState({
    business_id: businesses[0]?.id || '',
    trigger_type: 'ADHOC_FILING',
    fee_type: 'PROFESSIONAL_FEE_TAXABLE',
    description: '',
    base_amount: ''
  });

  const loadEvents = async () => {
    setLoading(true);
    try {
      const qs = filterStatus !== 'all' ? `?invoice_status=${filterStatus}` : '';
      const res = await apiFetch(`/api/practice-billing/events${qs}`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
        if (data.summary) setSummary(data.summary);
      }
    } catch (err) {
      showToast?.(`Failed to load practice billing: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);

  useEffect(() => {
    if (businesses.length > 0) {
      setForm(prev => (prev.business_id ? prev : { ...prev, business_id: businesses[0].id }));
    }
  }, [businesses]);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (!form.business_id || !form.description || !form.base_amount) {
      showToast?.('Select client, enter description, and amount', 'warning');
      return;
    }
    const res = await apiFetch('/api/practice-billing/events', {
      method: 'POST',
      body: JSON.stringify(form)
    });
    if (res.ok) {
      showToast?.('Billable event logged as Unbilled Draft', 'success');
      setForm(prev => ({ ...prev, description: '', base_amount: '' }));
      loadEvents();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast?.(err.error || 'Failed to log billable event', 'error');
    }
  };

  const handleEvaluateOverages = async () => {
    const res = await apiFetch('/api/practice-billing/events/evaluate-overage', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      showToast?.(`Evaluated retainers: ${data.created_count} overage draft(s) created`, 'success');
      loadEvents();
    }
  };

  const handleAction = async (id, action, body = {}) => {
    const res = await apiFetch(`/api/practice-billing/events/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
    if (res.ok) {
      showToast?.(`Updated event #${id}`, 'success');
      loadEvents();
    }
  };

  const formatINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900">CA Practice Billing &amp; 194J TDS Engine</h2>
          <p className="text-sm text-slate-500">
            Capture retainer overages, ad-hoc notice/filing fees, pure-agent Govt challans (0% GST), and 10% TDS settlements.
          </p>
        </div>
        <button
          type="button"
          onClick={handleEvaluateOverages}
          className="px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
        >
          ⚡ Scan Retainer Overages
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500 uppercase">Unbilled Drafts</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{formatINR(summary.unbilled_draft_total)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500 uppercase">Sent (UPI Pending)</div>
          <div className="text-2xl font-bold text-blue-700 mt-1">{formatINR(summary.sent_upi_total)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500 uppercase">194J TDS Pending 26AS</div>
          <div className="text-2xl font-bold text-purple-700 mt-1">{formatINR(summary.tds_pending_total)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500 uppercase">Collected Fee Revenue</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{formatINR(summary.collected_total)}</div>
        </div>
      </div>

      {/* Log New Billable Event */}
      <form onSubmit={handleCreateEvent} className="bg-white p-5 rounded-2xl border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Client Entity</label>
          <select
            value={form.business_id}
            onChange={(e) => setForm({ ...form, business_id: e.target.value })}
            className="w-full rounded-lg border-slate-300 text-sm"
          >
            {businesses.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Trigger</label>
          <select
            value={form.trigger_type}
            onChange={(e) => setForm({ ...form, trigger_type: e.target.value })}
            className="w-full rounded-lg border-slate-300 text-sm"
          >
            <option value="ADHOC_FILING">Ad-Hoc Filing</option>
            <option value="NOTICE_REPLY">Notice Reply</option>
            <option value="RETAINER_CYCLE">Retainer Cycle</option>
            <option value="OVERAGE_AUTO">Overage Auto</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Classification</label>
          <select
            value={form.fee_type}
            onChange={(e) => setForm({ ...form, fee_type: e.target.value })}
            className="w-full rounded-lg border-slate-300 text-sm"
          >
            <option value="PROFESSIONAL_FEE_TAXABLE">Prof. Fee (18% GST + 10% TDS)</option>
            <option value="GOVT_CHALLAN_REIMBURSEMENT">Govt Challan (Pure Agent 0% GST)</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Work / Challan Description</label>
          <input
            type="text"
            placeholder="e.g. ASMT-10 Reply Drafting or ROC MGT-7 Challan"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-lg border-slate-300 text-sm"
          />
        </div>
        <div className="md:col-span-3 flex gap-2 items-end min-w-0">
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Base ₹</label>
            <input
              type="number"
              min="1"
              step="0.01"
              placeholder="5000"
              value={form.base_amount}
              onChange={(e) => setForm({ ...form, base_amount: e.target.value })}
              className="w-full rounded-lg border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 shrink-0 whitespace-nowrap"
          >
            + Add
          </button>
        </div>
      </form>

      {/* Events Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-800">Billable Events Ledger</h3>
          <div className="flex flex-wrap gap-2 text-xs">
            {['all', 'UNBILLED_DRAFT', 'SENT_WITH_UPI', 'PARTIAL_TDS_PENDING', 'PAID'].map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`min-h-[44px] md:min-h-0 px-3 py-1 rounded-full font-semibold ${filterStatus === st ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'}`}
              >
                {st === 'all' ? 'All' : st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Client / Description</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Base + GST</th>
                <th className="px-4 py-3 text-right">194J TDS</th>
                <th className="px-4 py-3 text-right">Net UPI</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">Loading practice ledger...</td></tr>
              ) : events.length === 0 ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">No billable events yet.</td></tr>
              ) : events.map(evt => (
                <tr key={evt.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{evt.business_name}</div>
                    <div className="text-xs text-slate-500">{evt.description}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">{evt.trigger_type}</span>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {evt.fee_type === 'GOVT_CHALLAN_REIMBURSEMENT' ? 'Pure Agent (0% GST)' : `SAC ${evt.sac_code}`}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div>{formatINR(evt.base_amount)}</div>
                    <div className="text-[11px] text-slate-400">+ {formatINR(evt.gst_amount)} GST</div>
                  </td>
                  <td className="px-4 py-3 text-right text-purple-700 font-medium">
                    {evt.tds_deductible ? formatINR(evt.tds_receivable_amount) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900">{formatINR(evt.net_payable_amount)}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-[11px] font-bold ${
                      evt.invoice_status === 'PAID' ? 'bg-emerald-100 text-emerald-800' :
                      evt.invoice_status === 'PARTIAL_TDS_PENDING' ? 'bg-purple-100 text-purple-800' :
                      evt.invoice_status === 'SENT_WITH_UPI' ? 'bg-blue-100 text-blue-800' :
                      'bg-amber-100 text-amber-800'
                    }`}>
                      {evt.invoice_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {evt.invoice_status === 'UNBILLED_DRAFT' && (
                      <button
                        type="button"
                        onClick={() => handleAction(evt.id, 'send-proforma')}
                        className="px-2.5 py-1 rounded bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                      >
                        Send UPI Proforma
                      </button>
                    )}
                    {evt.invoice_status === 'SENT_WITH_UPI' && (
                      <button
                        type="button"
                        onClick={() => handleAction(evt.id, 'settle', { paid_amount: evt.net_payable_amount })}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        Mark Paid (Net TDS)
                      </button>
                    )}
                    {evt.invoice_status === 'PARTIAL_TDS_PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleAction(evt.id, 'verify-26as')}
                        className="px-2.5 py-1 rounded bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
                      >
                        Verify 26AS
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
