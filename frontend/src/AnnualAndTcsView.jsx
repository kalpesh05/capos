import React, { useState, useEffect } from 'react';

export default function AnnualAndTcsView({ selectedBusiness, authFetch, showToast }) {
  const [tab, setTab] = useState('gstr9'); // 'gstr9' | 'tcs' | 'pan'
  const [fy, setFy] = useState('2026-27');
  const [gstr9Report, setGstr9Report] = useState(null);
  const [panMatrix, setPanMatrix] = useState(null);

  const [marketplace, setMarketplace] = useState('Amazon');
  const [tcsRate, setTcsRate] = useState(0.5);
  const [tcsCsv, setTcsCsv] = useState('');
  const [tcsResult, setTcsResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadGstr9 = async () => {
    if (!selectedBusiness?.id) return;
    setLoading(true);
    try {
      const res = await authFetch(`/v2/gstr9/tie-out/${selectedBusiness.id}?fy=${encodeURIComponent(fy)}`);
      if (res.ok) {
        const data = await res.json();
        setGstr9Report(data.report || null);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadPanMatrix = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/v2/multi-gstin/summary');
      if (res.ok) setPanMatrix(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'gstr9') loadGstr9();
    if (tab === 'pan') loadPanMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedBusiness?.id, fy]);

  const runTcsReconcile = async () => {
    if (!selectedBusiness?.id) return;
    setLoading(true);
    try {
      const res = await authFetch('/v2/ecommerce-tcs/reconcile', {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          marketplace,
          tcs_rate: Number(tcsRate),
          csv_text: tcsCsv || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTcsResult(data.reconciliation);
        showToast?.(`Reconciled ${marketplace} GSTR-8 TCS for ${selectedBusiness.name}`, 'success');
      } else {
        showToast?.(data.error || 'TCS reconciliation failed', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const exportGstr9Csv = async () => {
    if (!selectedBusiness?.id) return;
    const res = await authFetch(`/v2/gstr9/tie-out/${selectedBusiness.id}/export-csv?fy=${encodeURIComponent(fy)}`);
    if (res.ok) {
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GSTR9_TieOut_${selectedBusiness.name.replace(/\s+/g, '_')}_FY${fy}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast?.('Exported 12-Month GSTR-9/9C Tie-Out CSV', 'success');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            GSTR-9 / 9C Annual Tie-Out, Multi-GSTIN &amp; E-Commerce TCS
          </h2>
          <p className="text-xs text-slate-500">
            12-month GSTR-1/3B/2B/Books reconciliation, PAN-level multi-GSTIN rollup &amp; Section 52 GSTR-8 TCS matching.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {[
            ['gstr9', 'GSTR-9 / 9C Annual'],
            ['tcs', 'E-Commerce TCS (GSTR-8)'],
            ['pan', 'Multi-GSTIN PAN Matrix']
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg font-semibold ${
                tab === id ? 'bg-brand text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'gstr9' && selectedBusiness && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-slate-700">Financial Year:</span>
              <select value={fy} onChange={(e) => setFy(e.target.value)} className="rounded-lg border-slate-300 text-xs font-mono">
                <option value="2026-27">FY 2026-27</option>
                <option value="2025-26">FY 2025-26</option>
              </select>
              {gstr9Report && (
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  gstr9Report.gstr9c_applicable ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'
                }`}>
                  {gstr9Report.gstr9c_applicable ? 'GSTR-9C Audit Applicable (>= ₹5 Cr)' : 'GSTR-9C Below ₹5 Cr Threshold'}
                </span>
              )}
            </div>
            <button type="button" onClick={exportGstr9Csv} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">
              Export 12-Month Tie-Out CSV
            </button>
          </div>

          {gstr9Report && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500 font-semibold">Books Outward (Annual)</div>
                  <div className="text-lg font-bold font-mono">₹{gstr9Report.totals.books_outward_taxable.toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-700 font-semibold">GSTR-2B Available ITC</div>
                  <div className="text-lg font-bold font-mono">₹{gstr9Report.totals.gstr2b_available_itc.toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-blue-700 font-semibold">GSTR-3B Claimed ITC</div>
                  <div className="text-lg font-bold font-mono">₹{gstr9Report.totals.gstr3b_itc_claimed.toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-amber-800 font-semibold">Table 8D Variance</div>
                  <div className="text-lg font-bold font-mono">₹{gstr9Report.totals.table_8d_variance.toLocaleString('en-IN')}</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Month</th>
                      <th className="px-3 py-2 text-right">Books Outward</th>
                      <th className="px-3 py-2 text-right">GSTR-1 / 3B</th>
                      <th className="px-3 py-2 text-right">Books ITC</th>
                      <th className="px-3 py-2 text-right">GSTR-2B ITC</th>
                      <th className="px-3 py-2 text-right">Table 8D Var</th>
                      <th className="px-3 py-2 text-right">Blocked 17(5)</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gstr9Report.months.map((m) => (
                      <tr key={m.filing_period} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold">{m.month_label}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{m.books_outward_taxable.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{m.gstr3b_outward_taxable.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{m.books_inward_itc.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{m.gstr2b_available_itc.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{m.table_8d_variance.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono text-rose-700">₹{m.blocked_sec_17_5.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            m.status === 'TIED_OUT' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {m.status}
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

      {tab === 'tcs' && !selectedBusiness && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500 text-center">
          Select an active client business to reconcile GSTR-8 E-Commerce TCS.
        </div>
      )}

      {tab === 'tcs' && selectedBusiness && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Marketplace Operator</label>
              <select value={marketplace} onChange={(e) => setMarketplace(e.target.value)} className="w-full rounded-lg border-slate-300 text-xs">
                <option value="Amazon">Amazon Seller Services</option>
                <option value="Flipkart">Flipkart Internet Pvt Ltd</option>
                <option value="Meesho">Meesho (Fashnear)</option>
                <option value="Swiggy">Swiggy / Zomato</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">TCS Rate u/s 52 (%)</label>
              <input type="number" step="0.1" value={tcsRate} onChange={(e) => setTcsRate(e.target.value)} className="w-full rounded-lg border-slate-300 text-xs" />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={loading}
                onClick={runTcsReconcile}
                className="w-full min-h-[44px] md:min-h-0 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white font-bold"
              >
                Reconcile GSTR-8 TCS vs Books
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            placeholder="Optional: Paste GSTR-8 / Marketplace CSV (Period,Gross Sales,Sales Returns,Net Taxable,TCS Amount). Leave blank to run sample Amazon/Flipkart check."
            value={tcsCsv}
            onChange={(e) => setTcsCsv(e.target.value)}
            className="w-full rounded-xl border-slate-300 text-xs font-mono"
          />

          {tcsResult && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-semibold">Portal Net Sales</div>
                <div className="text-lg font-bold font-mono">₹{tcsResult.portal_net_sales.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-emerald-700 font-semibold">GSTR-8 TCS Credit</div>
                <div className="text-lg font-bold font-mono">₹{tcsResult.portal_tcs_credit.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-blue-700 font-semibold">Books Sales</div>
                <div className="text-lg font-bold font-mono">₹{tcsResult.books_net_sales.toLocaleString('en-IN')}</div>
              </div>
              <div className={`p-3 rounded-xl border ${tcsResult.status === 'RECONCILED' ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
                <div className="font-semibold">TCS Variance ({tcsResult.status})</div>
                <div className="text-lg font-bold font-mono">₹{tcsResult.tcs_variance.toLocaleString('en-IN')}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'pan' && !panMatrix && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500 text-center">
          {loading ? 'Loading PAN-level Multi-GSTIN Matrix...' : 'No multi-GSTIN PAN data available yet.'}
        </div>
      )}

      {tab === 'pan' && panMatrix && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <div className="font-bold text-slate-900">
            PAN-Level Multi-GSTIN Consolidation ({panMatrix.pan_count} PANs · {panMatrix.total_gstins} GSTINs)
          </div>
          <div className="space-y-3">
            {(panMatrix.pan_groups || []).map((g) => (
              <div key={g.pan} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900">PAN: {g.pan} ({g.entity_count} GSTINs)</span>
                  <div className="flex gap-4 font-mono">
                    <span>Inward: ₹{g.total_inward_taxable.toLocaleString('en-IN')}</span>
                    <span className="text-emerald-700 font-bold">Eligible ITC: ₹{g.total_eligible_itc.toLocaleString('en-IN')}</span>
                    <span className="text-rose-700">Blocked 17(5): ₹{g.total_blocked_itc.toLocaleString('en-IN')}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.gstins.map((st) => (
                    <span key={st.business_id} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono text-[11px]">
                      {st.name} · {st.gstin || 'No GSTIN'}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
