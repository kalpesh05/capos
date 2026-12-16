import { useState, useEffect } from 'react';

export default function TdsAndCalendarView({ selectedBusiness, authFetch, showToast }) {
  const [tab, setTab] = useState('tds'); // 'tds' | 'calendar'
  const [tdsData, setTdsData] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [form, setForm] = useState({
    deductee_name: '',
    deductee_pan: '',
    section_code: '194J_PROF',
    gross_amount: ''
  });

  const loadAll = async () => {
    const reqs = [authFetch('/statutory/calendar')];
    if (selectedBusiness?.id) {
      reqs.push(authFetch(`/statutory/tds/${selectedBusiness.id}`));
    }
    const [calRes, tdsRes] = await Promise.all(reqs);
    if (calRes?.ok) {
      const c = await calRes.json();
      setDeadlines(c.deadlines || []);
    }
    if (tdsRes?.ok) {
      setTdsData(await tdsRes.json());
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusiness?.id, authFetch]);

  const handleRecordTds = async (e) => {
    e.preventDefault();
    if (!selectedBusiness?.id) return;
    const res = await authFetch(`/statutory/tds/${selectedBusiness.id}`, {
      method: 'POST',
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setForm({ deductee_name: '', deductee_pan: '', section_code: '194J_PROF', gross_amount: '' });
      showToast?.(`Recorded TDS ₹${data.entry.tds_amount} (${data.entry.return_form})`, 'success');
      loadAll();
    } else {
      showToast?.(data.error || 'Failed to record TDS', 'error');
    }
  };

  const handleMarkChallan = async (id) => {
    const res = await authFetch(`/statutory/tds/${id}/challan`, {
      method: 'POST',
      body: JSON.stringify({ bsr_code: '0510002', challan_serial: `CH${String(id).padStart(5, '0')}` })
    });
    if (res.ok) {
      showToast?.('Marked Challan 281 as DEPOSITED', 'success');
      loadAll();
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Client TDS (26Q/24Q &amp; Challan 281) &amp; Statutory Due-Date Calendar
          </h2>
          <p className="text-xs text-slate-500">
            Track 194C/194J/194H/194I/192 deductions, Challan 281 deposits &amp; GST/TDS/ROC deadlines.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('tds')}
            className={`min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg font-semibold ${tab === 'tds' ? 'bg-brand text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Client TDS Register ({tdsData?.summary?.count || 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('calendar')}
            className={`min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg font-semibold ${tab === 'calendar' ? 'bg-brand text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Statutory Due-Date Calendar ({deadlines.length})
          </button>
        </div>
      </div>

      {tab === 'tds' && selectedBusiness && (
        <div className="space-y-4">
          {tdsData?.summary && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-semibold">Total TDS Deducted</div>
                <div className="text-xl font-bold font-mono">₹{tdsData.summary.total_deducted.toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
                <div className="text-emerald-700 font-semibold">Deposited (Challan 281)</div>
                <div className="text-xl font-bold font-mono">₹{tdsData.summary.deposited_total.toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200">
                <div className="text-amber-800 font-semibold">Pending Challan 281</div>
                <div className="text-xl font-bold font-mono">₹{tdsData.summary.pending_challan_total.toLocaleString('en-IN')}</div>
              </div>
            </div>
          )}

          <form onSubmit={handleRecordTds} className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Deductee / Vendor Name"
              value={form.deductee_name}
              onChange={(e) => setForm((p) => ({ ...p, deductee_name: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
            />
            <input
              type="text"
              placeholder="PAN (e.g. AAACA1234A)"
              value={form.deductee_pan}
              onChange={(e) => setForm((p) => ({ ...p, deductee_pan: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs font-mono"
            />
            <select
              value={form.section_code}
              onChange={(e) => setForm((p) => ({ ...p, section_code: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
            >
              {Object.entries(tdsData?.sections || { '194J_PROF': { label: '194J(b) - Professional (10%)' } }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.rate != null && !v.label.includes('%') ? `${v.label} (${v.rate}%)` : v.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              placeholder="Gross Bill Amount (₹)"
              value={form.gross_amount}
              onChange={(e) => setForm((p) => ({ ...p, gross_amount: e.target.value }))}
              className="rounded-lg border-slate-300 text-xs"
            />
            <button type="submit" className="min-h-[44px] md:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white font-bold px-3 py-2">
              + Record TDS Entry
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Deductee &amp; PAN</th>
                  <th className="px-4 py-2.5">Section / Form</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">TDS</th>
                  <th className="px-4 py-2.5 text-center">Challan 281</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(tdsData?.items || []).length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No TDS deductions recorded for {selectedBusiness.name} yet.</td></tr>
                ) : (
                  (tdsData?.items || []).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{item.deductee_name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{item.deductee_pan || 'No PAN'}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold">{item.section_label}</span>
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px]">{item.return_form}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">₹{Number(item.gross_amount).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-teal-800">₹{Number(item.tds_amount).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2.5 text-center">
                        {item.challan_status === 'DEPOSITED' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            DEPOSITED ({item.challan_serial})
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMarkChallan(item.id)}
                            className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold"
                          >
                            Mark Challan 281 Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Domain</th>
                <th className="px-4 py-2.5">Statutory Filing / Compliance</th>
                <th className="px-4 py-2.5">Due Date</th>
                <th className="px-4 py-2.5">Applicability</th>
                <th className="px-4 py-2.5 text-center">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deadlines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No statutory deadlines loaded for this period.
                  </td>
                </tr>
              ) : (
                deadlines.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-bold text-teal-800">{d.domain}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{d.title}</td>
                  <td className="px-4 py-2.5 font-mono">{d.due_date}</td>
                  <td className="px-4 py-2.5 text-slate-600">{d.applicability}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      d.urgency === 'OVERDUE' || d.urgency === 'CRITICAL_7D'
                        ? 'bg-rose-100 text-rose-800'
                        : d.urgency === 'DUE_SOON'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-100 text-slate-700'
                    }`}>
                      {d.days_remaining}d ({d.urgency})
                    </span>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
