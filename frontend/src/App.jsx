import React, { useState, useEffect, Suspense, lazy } from 'react';
import './App.css';

const PracticeBillingView = lazy(() => import('./PracticeBillingView'));
const PortalUploadHubView = lazy(() => import('./PortalUploadHubView'));
const BankStatementView = lazy(() => import('./BankStatementView'));
const MasterBillRegisterView = lazy(() => import('./MasterBillRegisterView'));
const ExcelAutoMapperView = lazy(() => import('./ExcelAutoMapperView'));
const TallySyncAndMappingView = lazy(() => import('./TallySyncAndMappingView'));

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const NAV_ITEMS = [
  { id: 'client-hub', label: 'Multi-GSTIN Client Hub', icon: 'domain' },
  { id: 'excel-mapper', label: 'Messy Excel Auto-Mapper', icon: 'table_view' },
  { id: 'portal-upload', label: 'Bulk Upload & Auto-Sort', icon: 'cloud_upload' },
  { id: 'master-register', label: 'Master Inward Register', icon: 'table_chart' },
  { id: 'bank-statements', label: 'Bank Statement AI', icon: 'account_balance' },
  { id: 'gstr2b-recon', label: 'GSTR-2B / IMS Recon', icon: 'compare_arrows' },
  { id: 'practice-billing', label: 'Practice Billing & 194J', icon: 'payments' },
  { id: 'tally-sync', label: 'TallyPrime Sync & Mapping', icon: 'sync' },
];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('capos_token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('capos_user') || 'null'); } catch { return null; }
  });
  const [email, setEmail] = useState('rajesh@shah.com');
  const [password, setPassword] = useState('rajesh123');
  const [loginError, setLoginError] = useState('');

  const [activeView, setActiveView] = useState('client-hub');
  const [businesses, setBusinesses] = useState([]);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [clientSearch, setClientSearch] = useState('');
  const [toast, setToast] = useState(null);

  const [reconData, setReconData] = useState(null);
  const [tallyStatus, setTallyStatus] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const authFetch = async (pathOrUrl, options = {}) => {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `${API_BASE_URL}${pathOrUrl.startsWith('/api') ? pathOrUrl.slice(4) : pathOrUrl}`;
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };
    return fetch(url, { ...options, headers });
  };

  const loadWorkspaceData = async () => {
    if (!token) return;
    try {
      const res = await authFetch('/businesses');
      if (res.ok) {
        const list = await res.json();
        const arr = Array.isArray(list) ? list : (list.businesses || []);
        setBusinesses(arr);
        if (!selectedBusiness && arr.length > 0) setSelectedBusiness(arr[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (token) loadWorkspaceData();
  }, [token]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('capos-client-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Invalid credentials');
        return;
      }
      localStorage.setItem('capos_token', data.token);
      localStorage.setItem('capos_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
    } catch (err) {
      setLoginError(`Connection failed: ${err.message}`);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('capos_token');
    localStorage.removeItem('capos_user');
    setToken('');
    setUser(null);
  };

  const loadRecon = async (bizId) => {
    if (!bizId) return;
    const res = await authFetch(`/gstr2b/${bizId}`);
    if (res.ok) setReconData(await res.json());
  };

  const checkTally = async () => {
    const res = await authFetch('/tally/status');
    if (res.ok) setTallyStatus(await res.json());
  };

  const exportTallyXml = async (biz) => {
    if (!biz) return;
    const res = await authFetch('/tally/export-xml', {
      method: 'POST',
      body: JSON.stringify({ business_id: biz.id, company_name: biz.name }),
    });
    if (res.ok) {
      const xml = await res.text();
      const blob = new Blob([xml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CAPOS_Tally_${biz.name.replace(/\s+/g, '_')}.xml`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported TallyPrime XML for ${biz.name}`, 'success');
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-teal-400">CAP OS · Chartered Accountants</span>
            <h1 className="text-2xl font-bold mt-1">CA Practice Operating System</h1>
            <p className="text-xs text-slate-400 mt-1">Zero-leakage compliance, fuzzy 2B/IMS recon, Tally sync &amp; 194J billing.</p>
          </div>
          {loginError && <div className="text-xs bg-rose-950 border border-rose-800 text-rose-200 p-2.5 rounded-lg">{loginError}</div>}
          <div>
            <label className="block text-xs text-slate-400 mb-1">CA Partner / Article Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 font-semibold text-sm text-white">
            Sign In to CAP OS
          </button>
        </form>
      </div>
    );
  }

  const filteredBusinesses = businesses.filter((b) =>
    !clientSearch ||
    (b.name || '').toLowerCase().includes(clientSearch.toLowerCase()) ||
    (b.gstin || '').toLowerCase().includes(clientSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-900 text-slate-100 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-800">
          <div className="text-xs font-bold uppercase tracking-widest text-teal-400">CAP OS</div>
          <div className="font-bold text-sm truncate mt-0.5">{user?.organization || user?.firm_name || 'CA Practice Desk'}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {user?.name} · <span className="text-teal-300 font-semibold">{user?.role || 'partner_ca'}</span>
          </div>
        </div>

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                if (item.id === 'gstr2b-recon' && selectedBusiness) loadRecon(selectedBusiness.id);
                if (item.id === 'tally-sync') checkTally();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors ${
                activeView === item.id ? 'bg-teal-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button type="button" onClick={handleLogout} className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300">
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Active Client:</span>
            <select
              value={selectedBusiness?.id || ''}
              onChange={(e) => {
                const biz = businesses.find((b) => String(b.id) === e.target.value);
                setSelectedBusiness(biz || null);
                if (activeView === 'gstr2b-recon' && biz) loadRecon(biz.id);
              }}
              className="rounded-lg border-slate-300 text-xs font-semibold"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.gstin || 'No GSTIN'})</option>
              ))}
            </select>
          </div>
          <input
            id="capos-client-search"
            type="text"
            placeholder="Quick find client / GSTIN (Cmd+K)..."
            value={clientSearch}
            onChange={(e) => setClientSearch(e.target.value)}
            className="rounded-lg border-slate-300 text-xs w-64"
          />
        </header>

        {toast && (
          <div className={`mx-5 mt-4 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
            toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
            toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
            'bg-slate-100 border-slate-200 text-slate-800'
          }`}>
            {toast.message}
          </div>
        )}

        <div className="p-5 flex-1 overflow-y-auto">
          {activeView === 'client-hub' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Multi-GSTIN Client Hub ({filteredBusinesses.length})</h2>
                  <p className="text-xs text-slate-500">1-click switch across client GSTINs, Email Dropzones &amp; Retainer limits</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Client Entity</th>
                      <th className="px-4 py-3">GSTIN</th>
                      <th className="px-4 py-3">Email Dropzone Alias</th>
                      <th className="px-4 py-3">Retainer Usage</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBusinesses.map((b) => {
                      const alias = b.ingest_email_alias || `${(b.name || 'client').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}@ingest.capos.in`;
                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                          <td className="px-4 py-3 font-mono">{b.gstin || '—'}</td>
                          <td className="px-4 py-3 font-mono text-teal-700">{alias}</td>
                          <td className="px-4 py-3">{b.monthly_invoices_count || 0} / 100</td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button type="button" onClick={() => { setSelectedBusiness(b); setActiveView('gstr2b-recon'); loadRecon(b.id); }} className="px-2.5 py-1 rounded bg-teal-50 text-teal-800 font-semibold">
                              2B Recon
                            </button>
                            <button type="button" onClick={() => exportTallyXml(b)} className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-semibold">
                              Tally XML
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeView === 'practice-billing' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Practice Billing...</div>}>
              <PracticeBillingView businesses={businesses} apiFetch={authFetch} showToast={showToast} />
            </Suspense>
          )}

          {activeView === 'portal-upload' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Bulk Upload...</div>}>
              <PortalUploadHubView API_BASE_URL={API_BASE_URL} authFetch={authFetch} allBusinesses={businesses} user={user} />
            </Suspense>
          )}

          {activeView === 'bank-statements' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Bank Statement AI...</div>}>
              <BankStatementView selectedBusiness={selectedBusiness} businesses={businesses} onSelectBusiness={setSelectedBusiness} showToast={showToast} API_BASE_URL={API_BASE_URL} authFetch={authFetch} />
            </Suspense>
          )}

          {activeView === 'excel-mapper' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Excel Auto-Mapper...</div>}>
              <ExcelAutoMapperView
                selectedBusiness={selectedBusiness}
                authFetch={authFetch}
                showToast={showToast}
                onImported={() => setActiveView('master-register')}
              />
            </Suspense>
          )}

          {activeView === 'master-register' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Master Register...</div>}>
              <MasterBillRegisterView
                business={selectedBusiness}
                businesses={businesses}
                user={user}
                effectiveRole={user?.role || 'partner_ca'}
                authFetch={authFetch}
                API_BASE_URL={API_BASE_URL}
                showToast={showToast}
              />
            </Suspense>
          )}

          {activeView === 'gstr2b-recon' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Fuzzy 2B / IMS Reconciler — {selectedBusiness?.name}</h2>
                  <p className="text-xs text-slate-500">Matches GSTIN + normalized invoice # + ±7d window + ±₹2 tolerance</p>
                </div>
                <button type="button" onClick={() => selectedBusiness && loadRecon(selectedBusiness.id)} className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold">
                  Refresh Match
                </button>
              </div>
              {reconData?.summary && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-emerald-700 font-semibold">Matched</div>
                    <div className="text-xl font-bold">{reconData.summary.matched_count}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-amber-800 font-semibold">Missing in 2B</div>
                    <div className="text-xl font-bold">{reconData.summary.missing_in_2b_count}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-blue-800 font-semibold">Missing in Books</div>
                    <div className="text-xl font-bold">{reconData.summary.missing_in_books_count}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-rose-800 font-semibold">Amount Mismatch</div>
                    <div className="text-xl font-bold">{reconData.summary.mismatch_count}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeView === 'tally-sync' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading TallyPrime Sync &amp; Mapping...</div>}>
              <TallySyncAndMappingView
                selectedBusiness={selectedBusiness}
                tallyStatus={tallyStatus}
                onRefreshStatus={checkTally}
                authFetch={authFetch}
                showToast={showToast}
                onGoToRegister={() => setActiveView('master-register')}
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
