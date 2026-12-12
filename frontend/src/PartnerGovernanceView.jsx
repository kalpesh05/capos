import React, { useState, useEffect } from 'react';

export default function PartnerGovernanceView({ businesses = [], user, authFetch, showToast }) {
  const [tab, setTab] = useState('audit'); // 'audit' | 'time' | 'margin' | 'security' | 'team'
  const [auditLogs, setAuditLogs] = useState([]);
  const [timeSummary, setTimeSummary] = useState(null);
  const [marginXray, setMarginXray] = useState(null);
  const [hashVerify, setHashVerify] = useState(null);
  const [secPolicy, setSecPolicy] = useState({ ai_pii_redaction: true, restrict_article_bulk_export: true });
  const [team, setTeam] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [newMember, setNewMember] = useState({ name: '', email: '', phone: '', role: 'article_assistant' });
  const [loading, setLoading] = useState(false);

  const isPartner = ['partner_ca', 'ca', 'super_admin'].includes(user?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const [aRes, tRes, mRes, rRes, xRes, pRes] = await Promise.all([
        authFetch('/governance/audit-logs'),
        authFetch('/staff-timer/summary'),
        authFetch('/governance/team'),
        authFetch('/health/readiness'),
        authFetch('/practice-billing/margin-xray'),
        authFetch('/governance/security-policy')
      ]);
      if (aRes.ok) {
        const d = await aRes.json();
        setAuditLogs(d.logs || []);
      }
      if (tRes.ok) setTimeSummary(await tRes.json());
      if (mRes.ok) {
        const m = await mRes.json();
        setTeam(m.members || []);
      }
      if (rRes.ok) setReadiness(await rRes.json());
      if (xRes.ok) setMarginXray(await xRes.json());
      if (pRes.ok) {
        const p = await pRes.json();
        if (p.policy) setSecPolicy(p.policy);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authFetch]);

  const exportSa230Package = async () => {
    const res = await authFetch('/ca/audit-papers/export');
    if (res.ok) {
      const jsonText = await res.text();
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ICAI_SA230_Audit_Papers_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast?.('Exported ICAI SA 230 Audit Working Papers', 'success');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    const res = await authFetch('/governance/team', {
      method: 'POST',
      body: JSON.stringify(newMember)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showToast?.(data.error || 'Failed to add team member', 'error');
      return;
    }
    setTeam((prev) => [...prev, data.member]);
    setNewMember({ name: '', email: '', phone: '', role: 'article_assistant' });
    showToast?.(`Added ${data.member.name} (${data.member.role})`, 'success');
  };

  const toggleMemberStatus = async (m) => {
    const nextStatus = m.status === 'suspended' ? 'active' : 'suspended';
    const res = await authFetch(`/governance/team/${m.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus })
    });
    if (res.ok) {
      setTeam((prev) => prev.map((x) => (x.id === m.id ? { ...x, status: nextStatus } : x)));
      showToast?.(`Updated ${m.name} status to ${nextStatus}`, 'info');
    }
  };

  const bizMap = new Map(businesses.map((b) => [Number(b.id), b.name]));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Partner Governance, ICAI SA 230 &amp; Firm Team</h2>
          <p className="text-xs text-slate-500">
            Immutable audit trail, staff time/profitability logs, and Article/Senior role access control.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            ['audit', 'SA 230 Audit Trail'],
            ['margin', 'Client Margin X-Ray'],
            ['security', 'AI Security Shield'],
            ['time', 'Staff Time'],
            ['team', 'Firm Team']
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
          <button
            type="button"
            onClick={exportSa230Package}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
          >
            Export SA 230 JSON
          </button>
        </div>
      </div>

      {readiness?.checks && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">
              Production Pilot Readiness ({readiness.live_integrations}/{readiness.total_checks} live)
            </span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
              readiness.ready_for_pilot ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}>
              {readiness.ready_for_pilot ? 'READY FOR PILOT' : 'SANDBOX / ENV CONFIG NEEDED'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(readiness.checks).map(([k, ok]) => (
              <span key={k} className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-500 border border-slate-200'
              }`}>
                {ok ? 'LIVE' : 'SIM'}: {k}
              </span>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">User &amp; Role</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading audit logs...</td></tr>
                ) : auditLogs.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No audit logs recorded yet.</td></tr>
                ) : (
                  auditLogs.map((l, idx) => (
                    <tr key={l.id || idx} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {String(l.created_at || '').slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{l.user_name}</div>
                        <div className="text-[10px] font-mono text-teal-700">{l.user_role}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold">
                          {l.action_type}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{l.description}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'margin' && marginXray && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Client Margin &amp; Leakage X-Ray</h3>
              <p className="text-[11px] text-slate-500">
                Retainer + Billed Add-ons vs. Staff Hours Cost (₹{marginXray.hourly_cost_inr}/hr) · Recoverable Leakage:{' '}
                <strong className="text-amber-700">₹{marginXray.total_leakage_recoverable.toLocaleString('en-IN')}</strong>
              </p>
            </div>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Client</th>
                  <th className="px-3 py-2 text-right">Retainer</th>
                  <th className="px-3 py-2 text-right">Staff Hrs (Cost)</th>
                  <th className="px-3 py-2 text-right">Unbilled Leakage</th>
                  <th className="px-3 py-2 text-right">Net Margin</th>
                  <th className="px-3 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(marginXray.clients || []).map((c) => (
                  <tr key={c.business_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-900">{c.business_name}</td>
                    <td className="px-3 py-2 text-right font-mono">₹{c.monthly_retainer_fee.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-right font-mono">{c.staff_hours}h (₹{c.staff_cost.toLocaleString('en-IN')})</td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-amber-700">₹{c.unbilled_leakage.toLocaleString('en-IN')}</td>
                    <td className={`px-3 py-2 text-right font-mono font-bold ${c.net_margin_inr < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      ₹{c.net_margin_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.margin_status === 'LOSS_MAKING' ? 'bg-rose-100 text-rose-800' :
                        c.margin_status === 'LEAKAGE_DETECTED' ? 'bg-amber-100 text-amber-900' :
                        'bg-emerald-100 text-emerald-800'
                      }`}>
                        {c.margin_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">AI Security Shield &amp; Tamper-Evident SA 230 Trail</h3>
              <p className="text-[11px] text-slate-500">
                Protects client PAN/GSTIN/Bank data from AI leaks and prevents unauthorized Article bulk exports.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await authFetch('/governance/audit-logs/verify');
                if (res.ok) {
                  const v = await res.json();
                  setHashVerify(v);
                  showToast?.(v.valid ? `SA 230 Hash Chain Verified (${v.verified_count} entries)` : 'Tampering detected!', v.valid ? 'success' : 'error');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
            >
              Verify SA 230 SHA-256 Chain
            </button>
          </div>

          {hashVerify && (
            <div className={`p-3 rounded-xl border ${hashVerify.valid ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
              {hashVerify.valid
                ? `VERIFIED: ${hashVerify.verified_count} SHA-256 hash-chained SA 230 entries intact (Zero tampering).`
                : `ALERT: Tampering detected at audit entry #${hashVerify.tampered_entry_id}!`}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">AI PII Redaction (PAN / GSTIN / Bank A/c)</div>
                <div className="text-[11px] text-slate-500">Masks client identifiers before external LLM calls</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(secPolicy.ai_pii_redaction)}
                onChange={async (e) => {
                  const next = { ...secPolicy, ai_pii_redaction: e.target.checked };
                  setSecPolicy(next);
                  await authFetch('/governance/security-policy', { method: 'PUT', body: JSON.stringify({ policy: next }) });
                  showToast?.('Updated AI PII Redaction policy', 'success');
                }}
                className="rounded border-slate-300 text-teal-600"
              />
            </label>
            <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Article Bulk Export Guard</div>
                <div className="text-[11px] text-slate-500">Blocks non-Partner bulk XML/CSV exfiltration</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(secPolicy.restrict_article_bulk_export)}
                onChange={async (e) => {
                  const next = { ...secPolicy, restrict_article_bulk_export: e.target.checked };
                  setSecPolicy(next);
                  await authFetch('/governance/security-policy', { method: 'PUT', body: JSON.stringify({ policy: next }) });
                  showToast?.('Updated Article Export Guard policy', 'success');
                }}
                className="rounded-lg border-slate-300 text-teal-600"
              />
            </label>
          </div>
        </div>
      )}

      {tab === 'time' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
          <div className="font-bold text-slate-900">Time Logged Per Client Entity</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(timeSummary?.by_business || []).length === 0 ? (
              <div className="text-slate-400 col-span-3">Use "▶ Start Timer" in the top bar to track staff hours per client.</div>
            ) : (
              (timeSummary?.by_business || []).map((b) => (
                <div key={b.business_id} className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="font-bold text-slate-900">{bizMap.get(Number(b.business_id)) || `Client #${b.business_id}`}</div>
                  <div className="text-lg font-mono font-bold text-teal-700 mt-1">
                    {(b.total_seconds / 3600).toFixed(2)} hrs ({Math.round(b.total_seconds / 60)} min)
                  </div>
                  <div className="text-[11px] text-slate-500">{b.entries} session(s)</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          {isPartner && (
            <form onSubmit={handleAddMember} className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Staff Full Name"
                value={newMember.name}
                onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))}
                className="rounded-lg border-slate-300 text-xs"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newMember.email}
                onChange={(e) => setNewMember((p) => ({ ...p, email: e.target.value }))}
                className="rounded-lg border-slate-300 text-xs"
              />
              <input
                type="text"
                placeholder="Phone"
                value={newMember.phone}
                onChange={(e) => setNewMember((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-lg border-slate-300 text-xs"
              />
              <select
                value={newMember.role}
                onChange={(e) => setNewMember((p) => ({ ...p, role: e.target.value }))}
                className="rounded-lg border-slate-300 text-xs"
              >
                <option value="article_assistant">Article Assistant (Maker)</option>
                <option value="senior_manager">Senior / Audit Manager</option>
                <option value="partner_ca">CA Partner (Approver)</option>
              </select>
              <button type="submit" className="min-h-[44px] md:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white font-bold px-3 py-2">
                + Add Staff Member
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Staff Member</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Status</th>
                  {isPartner && <th className="px-4 py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {team.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{m.name}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{m.email}</td>
                    <td className="px-4 py-2.5 font-mono text-teal-800">{m.role}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        m.status === 'suspended' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {m.status || 'active'}
                      </span>
                    </td>
                    {isPartner && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleMemberStatus(m)}
                          className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold"
                        >
                          {m.status === 'suspended' ? 'Activate' : 'Suspend'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
