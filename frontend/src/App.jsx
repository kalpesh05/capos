import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import './App.css';

const PracticeBillingView = lazy(() => import('./PracticeBillingView'));
const PortalUploadHubView = lazy(() => import('./PortalUploadHubView'));
const BankStatementView = lazy(() => import('./BankStatementView'));
const MasterBillRegisterView = lazy(() => import('./MasterBillRegisterView'));
const ExcelAutoMapperView = lazy(() => import('./ExcelAutoMapperView'));
const TallySyncAndMappingView = lazy(() => import('./TallySyncAndMappingView'));
const Gstr2bImsView = lazy(() => import('./Gstr2bImsView'));
const AnnualAndTcsView = lazy(() => import('./AnnualAndTcsView'));
const PartnerGovernanceView = lazy(() => import('./PartnerGovernanceView'));
const TdsAndCalendarView = lazy(() => import('./TdsAndCalendarView'));
const NoticeCopilotContainer = lazy(() => import('./ComplianceContainers').then((m) => ({ default: m.NoticeCopilotContainer })));
const Rule37TrackerContainer = lazy(() => import('./ComplianceContainers').then((m) => ({ default: m.Rule37TrackerContainer })));

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const NAV_GROUPS = [
  {
    title: 'Clients & Ingest',
    items: [
      { id: 'client-hub', label: 'Multi-GSTIN Client Hub', icon: 'domain' },
      { id: 'excel-mapper', label: 'Messy Excel Auto-Mapper', icon: 'table_view' },
      { id: 'portal-upload', label: 'Bulk Upload & Auto-Sort', icon: 'cloud_upload' },
      { id: 'master-register', label: 'Master Inward Register', icon: 'table_chart' },
      { id: 'bank-statements', label: 'Bank Statement AI', icon: 'account_balance' },
    ],
  },
  {
    title: 'GST & Compliance',
    items: [
      { id: 'gstr2b-recon', label: 'GSTR-2B / IMS Recon', icon: 'compare_arrows' },
      { id: 'rule37-43bh', label: 'Rule 37 & 43B(h) MSME', icon: 'schedule' },
      { id: 'notices', label: 'Notice Copilot (ASMT-10)', icon: 'gavel' },
      { id: 'annual-tcs', label: 'GSTR-9/9C & E-Com TCS', icon: 'assessment' },
      { id: 'tds-calendar', label: 'Client TDS & Due Dates', icon: 'event_note' },
    ],
  },
  {
    title: 'Practice & Tally',
    items: [
      { id: 'practice-billing', label: 'Practice Billing & 194J', icon: 'payments' },
      { id: 'tally-sync', label: 'TallyPrime Sync & Mapping', icon: 'sync' },
      { id: 'governance', label: 'Partner Governance & SA 230', icon: 'verified_user' },
    ],
  },
];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('capos_token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('capos_user') || 'null'); } catch { return null; }
  });
  const [email, setEmail] = useState('rajesh@shah.com');
  const [password, setPassword] = useState('rajesh123');
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [regName, setRegName] = useState('');
  const [regFirmName, setRegFirmName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginHelp, setLoginHelp] = useState('');
  const [loginError, setLoginError] = useState('');
  const [serverWakeState, setServerWakeState] = useState('checking'); // 'checking' | 'waking' | 'online' | 'offline'
  const [wakeSeconds, setWakeSeconds] = useState(0);
  const [signingIn, setSigningIn] = useState(false);

  const [activeView, setActiveView] = useState('client-hub');
  const [uiMode, setUiMode] = useState(() => localStorage.getItem('capos_ui_mode') || 'simple');
  const [rulesInfo, setRulesInfo] = useState({ version: '2026.12.1', verifiedBy: 'CAP OS Statutory Review Board' });
  useEffect(() => {
    fetch(`${API_BASE_URL}/rules/active`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.version) setRulesInfo({ version: d.version, verifiedBy: d.verifiedBy || 'Verified' });
      })
      .catch(() => {});
  }, []);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [businesses, setBusinesses] = useState([]);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [clientSearch, setClientSearch] = useState('');
  const [toast, setToast] = useState(null);

  const [_reconData, setReconData] = useState(null);
  const [tallyStatus, setTallyStatus] = useState(null);
  const [retainerModalBiz, setRetainerModalBiz] = useState(null);
  const [retainerForm, setRetainerForm] = useState({
    included_voucher_limit: 100,
    overage_rate: 15,
    monthly_retainer_fee: 3500,
    notice_reply_fee: 2500,
    gst_filing_fee: 1500
  });
  const [activeTimer, setActiveTimer] = useState(null);
  const [timerElapsedSec, setTimerElapsedSec] = useState(0);

  const SIMPLE_MODE_IDS = new Set(['client-hub', 'excel-mapper', 'gstr2b-recon', 'tally-sync']);
  const visibleNavGroups = uiMode === 'simple'
    ? [
        {
          title: 'Simple 4-Step Flow',
          items: NAV_GROUPS.flatMap((g) => g.items).filter((i) => SIMPLE_MODE_IDS.has(i.id)),
        },
      ]
    : NAV_GROUPS;

  const toggleUiMode = (mode) => {
    setUiMode(mode);
    localStorage.setItem('capos_ui_mode', mode);
  };

  const copySanitizedBugReport = async () => {
    const report = {
      app: 'CAP OS',
      timestamp: new Date().toISOString(),
      activeView,
      uiMode,
      rulesVersion: rulesInfo.version,
      userRole: user?.role || 'unknown',
      hasSelectedClient: Boolean(selectedBusiness),
      clientIsSample: Boolean(selectedBusiness?.is_sample),
      tallyConnected: Boolean(tallyStatus?.connected),
      redacted: 'Client names, GSTINs, invoices, and rupee amounts stripped automatically.',
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      showToast('Copied sanitized issue report (zero client GSTINs, names, or amounts).', 'success');
    } catch {
      showToast('Could not access clipboard; copy blocked by browser.', 'error');
    }
  };

  const loadSampleMessyClient = () => {
    const sampleBiz = {
      id: 'sample-sharma-trading',
      name: 'Sharma Trading Co. (Sample)',
      gstin: '27AABCS1429B1Z5',
      ingest_email_alias: 'sharma@ingest.capos.in',
      monthly_invoices_count: 118,
      retainer_plan_json: JSON.stringify({ included_voucher_limit: 100, overage_rate: 15, monthly_retainer_fee: 3500 }),
      is_sample: true,
    };
    setBusinesses((prev) => (prev.some((b) => b.id === sampleBiz.id) ? prev : [sampleBiz, ...prev]));
    setSelectedBusiness(sampleBiz);
    if (!token) {
      setUser({ name: 'CA Demo Desk', organization: 'Sample Practice (Sandbox)', role: 'partner_ca' });
      setToken('sample-sandbox-token');
    }
    setActiveView('excel-mapper');
    showToast('Loaded Sample Messy Client (Sharma Trading Co.) — safe sandbox mode, zero live Tally changes.', 'success');
  };

  const showToast = (message, type = 'info') => {
    if (!message) {
      setToast(null);
      return;
    }
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const authFetch = useCallback(async (pathOrUrl, options = {}) => {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `${API_BASE_URL}${pathOrUrl.startsWith('/api') ? pathOrUrl.slice(4) : pathOrUrl}`;
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };
    return fetch(url, { ...options, headers });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const res = await authFetch('/businesses');
        if (res.ok) {
          const list = await res.json();
          const arr = Array.isArray(list) ? list : (list.businesses || []);
          setBusinesses(arr);
          setSelectedBusiness((prev) => prev || arr[0] || null);
        }
      } catch (e) {
        console.error(e);
      }
    })();
    authFetch('/staff-timer/summary')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.active_timer) setActiveTimer(d.active_timer);
      })
      .catch(() => {});
  }, [token, authFetch]);

  useEffect(() => {
    if (!activeTimer?.started_at) {
      setTimerElapsedSec(0);
      return;
    }
    const tick = () => {
      const sec = Math.max(0, Math.floor((Date.now() - new Date(activeTimer.started_at).getTime()) / 1000));
      setTimerElapsedSec(sec);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  const toggleStaffTimer = async () => {
    if (!selectedBusiness?.id) return;
    if (activeTimer) {
      const res = await authFetch('/staff-timer/stop', {
        method: 'POST',
        body: JSON.stringify({ timer_id: activeTimer.id })
      });
      if (res.ok) {
        const data = await res.json();
        setActiveTimer(null);
        showToast(`Logged ${Math.max(1, Math.round((data.timer?.duration_seconds || 0) / 60))} min for ${activeTimer.business_name || selectedBusiness.name}`, 'success');
      }
    } else {
      const res = await authFetch('/staff-timer/start', {
        method: 'POST',
        body: JSON.stringify({ business_id: selectedBusiness.id, task_type: activeView.toUpperCase() })
      });
      if (res.ok) {
        const data = await res.json();
        setActiveTimer(data.timer);
        showToast(`Started timer for ${selectedBusiness.name}`, 'info');
      }
    }
  };

  const formatTimer = (sec) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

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

  useEffect(() => {
    let active = true;
    setServerWakeState('checking');
    setWakeSeconds(0);

    const slowTimer = setTimeout(() => {
      if (active) setServerWakeState('waking');
    }, 1500);

    const tickTimer = setInterval(() => {
      if (active) setWakeSeconds((s) => s + 1);
    }, 1000);

    fetch(`${API_BASE_URL}/health`)
      .then((res) => {
        if (!active) return;
        setServerWakeState(res.ok ? 'online' : 'offline');
      })
      .catch(() => {
        if (active) setServerWakeState('offline');
      })
      .finally(() => {
        clearTimeout(slowTimer);
        clearInterval(tickTimer);
      });

    return () => {
      active = false;
      clearTimeout(slowTimer);
      clearInterval(tickTimer);
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSigningIn(true);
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
    } finally {
      setSigningIn(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSigningIn(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          firm_name: regFirmName.trim(),
          email: email.trim(),
          phone: regPhone.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Could not create account. Please check all fields.');
        return;
      }
      localStorage.setItem('capos_token', data.token);
      localStorage.setItem('capos_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
    } catch (err) {
      setLoginError(`Connection failed: ${err.message}`);
    } finally {
      setSigningIn(false);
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

  const openRetainerConfig = async (biz) => {
    setRetainerModalBiz(biz);
    try {
      const res = await authFetch(`/practice-billing/retainer/${biz.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.retainer) setRetainerForm(data.retainer);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const saveRetainerConfig = async (e) => {
    e.preventDefault();
    if (!retainerModalBiz) return;
    try {
      const res = await authFetch(`/practice-billing/retainer/${retainerModalBiz.id}`, {
        method: 'PUT',
        body: JSON.stringify({ retainer: retainerForm })
      });
      if (res.ok) {
        setBusinesses((prev) =>
          prev.map((b) => (b.id === retainerModalBiz.id ? { ...b, retainer_plan_json: retainerForm } : b))
        );
        showToast(`Saved retainer config for ${retainerModalBiz.name}`, 'success');
        setRetainerModalBiz(null);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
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
        <form onSubmit={authMode === 'login' ? handleLogin : handleRegister} className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-teal-400">CAP OS · Chartered Accountants</span>
            <h1 className="text-2xl font-bold mt-1">CA Practice Operating System</h1>
            <p className="text-xs text-slate-400 mt-1">Zero-leakage compliance, fuzzy 2B/IMS recon, Tally sync &amp; 194J billing.</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setLoginError(''); }}
              className={`py-2 rounded-lg transition-colors ${authMode === 'login' ? 'bg-brand text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setLoginError('');
                if (email === 'rajesh@shah.com') setEmail('');
                if (password === 'rajesh123') setPassword('');
              }}
              className={`py-2 rounded-lg transition-colors ${authMode === 'register' ? 'bg-brand text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Try Beta (Sign Up)
            </button>
          </div>
          {serverWakeState === 'waking' && (
            <div className="flex items-center gap-2.5 text-xs bg-amber-950/70 border border-amber-700/60 text-amber-200 px-3 py-2 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
              <span>Waking up cloud server (cold start ~20–45s)... <strong className="font-mono">{wakeSeconds}s</strong></span>
            </div>
          )}
          {serverWakeState === 'online' && (
            <div className="flex items-center gap-2 text-[11px] text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 px-3 py-1.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span>Cloud server online &middot; Ready</span>
            </div>
          )}
          {serverWakeState === 'offline' && (
            <div className="flex items-center gap-2 text-[11px] text-rose-200 bg-rose-950/60 border border-rose-800/60 px-3 py-1.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
              <span>Server unreachable right now &mdash; retrying on sign in</span>
            </div>
          )}
          {loginError && <div className="text-xs bg-rose-950 border border-rose-800 text-rose-200 p-2.5 rounded-lg">{loginError}</div>}
          {authMode === 'register' && (
            <>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Your Name</label>
                <input
                  required
                  placeholder="e.g. CA Rajesh Shah"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">CA Firm Name</label>
                <input
                  required
                  placeholder="e.g. Shah & Associates"
                  value={regFirmName}
                  onChange={(e) => setRegFirmName(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Mobile Number</label>
                <input
                  required
                  placeholder="e.g. 9876543210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">CA Partner / Article Email</label>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@cafirm.in" className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 pr-16 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-semibold text-teal-300 hover:text-teal-200"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={signingIn}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 font-semibold text-sm text-white transition-colors"
          >
            {signingIn
              ? (serverWakeState === 'waking'
                  ? `Waking server & ${authMode === 'login' ? 'signing in' : 'creating account'} (${wakeSeconds}s)...`
                  : (authMode === 'login' ? 'Signing in...' : 'Creating beta account...'))
              : (authMode === 'login' ? 'Sign In to CAP OS' : 'Create Free Beta Account')}
          </button>
          <button
            type="button"
            onClick={loadSampleMessyClient}
            className="w-full min-h-[44px] py-2 rounded-xl border border-teal-500/40 bg-teal-950/40 hover:bg-teal-900/50 text-teal-300 font-semibold text-xs transition-colors"
          >
            Try Sample Messy Client (No Login / Dummy Data)
          </button>
          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => setLoginHelp(loginHelp === 'forgot' ? '' : 'forgot')}
              className="text-slate-300 hover:text-teal-300 underline-offset-2 hover:underline py-1"
            >
              Forgot Password?
            </button>
            <button
              type="button"
              onClick={() => setLoginHelp(loginHelp === 'access' ? '' : 'access')}
              className="text-teal-300 hover:text-teal-200 font-semibold py-1"
            >
              Request Firm Access
            </button>
          </div>
          {loginHelp === 'forgot' && (
            <div className="text-xs bg-slate-950 border border-slate-700 text-slate-300 p-3 rounded-lg">
              Ask your CA Firm Partner to reset your article/staff password in <strong className="text-white">Partner Governance &amp; SA 230</strong>, or email <span className="font-mono text-teal-300">support@capos.in</span>.
            </div>
          )}
          {loginHelp === 'access' && (
            <div className="text-xs bg-slate-950 border border-slate-700 text-slate-300 p-3 rounded-lg">
              CAP OS is invite-only for ICAI-registered CA firms. Partners can onboard at <span className="font-mono text-teal-300">onboarding@capos.in</span> with their FRN.
            </div>
          )}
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
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col md:flex-row">
      {/* Mobile Sticky Top Bar */}
      <div className="md:hidden sticky top-0 z-30 bg-slate-900 text-slate-100 px-3 h-14 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileNavOpen(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-100"
          >
            <span className="material-symbols-outlined text-[22px]">menu</span>
          </button>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-widest text-teal-400 leading-none">CAP OS</div>
            <div className="text-xs font-semibold truncate mt-0.5">{user?.organization || user?.firm_name || 'CA Practice Desk'}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[44px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 shrink-0"
        >
          Sign Out
        </button>
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 md:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (Slide-over Drawer on Mobile, Persistent Rail on Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-900 text-slate-100 flex flex-col shrink-0 transition-transform duration-150 md:static md:w-64 md:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-widest text-teal-400">CAP OS</div>
            <div className="font-bold text-sm truncate mt-0.5">{user?.organization || user?.firm_name || 'CA Practice Desk'}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {user?.name} · <span className="text-teal-300 font-semibold">{user?.role || 'partner_ca'}</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="md:hidden min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-300"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="px-3 pt-3 pb-1">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => toggleUiMode('simple')}
              className={`py-1.5 rounded-md transition-colors ${
                uiMode === 'simple' ? 'bg-brand text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Simple (4-Step)
            </button>
            <button
              type="button"
              onClick={() => toggleUiMode('full')}
              className={`py-1.5 rounded-md transition-colors ${
                uiMode === 'full' ? 'bg-brand text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Tools (13)
            </button>
          </div>
        </div>

        <nav className="flex-1 p-2 space-y-3 overflow-y-auto">
          {visibleNavGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setToast(null);
                    setMobileNavOpen(false);
                    if (item.id === 'gstr2b-recon' && selectedBusiness) loadRecon(selectedBusiness.id);
                    if (item.id === 'tally-sync') checkTally();
                  }}
                  className={`w-full min-h-[44px] md:min-h-0 flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors ${
                    activeView === item.id ? 'bg-brand text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-400 flex items-center justify-between gap-2">
            <span className="truncate">Tax Rules v{rulesInfo.version}</span>
            <span className="text-emerald-400 font-semibold shrink-0">Verified</span>
          </div>
          <button
            type="button"
            onClick={copySanitizedBugReport}
            className="w-full min-h-[44px] md:min-h-0 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300"
            title="Copies technical diagnostics with all client GSTINs, names, and amounts stripped"
          >
            Report Issue (No Client Data)
          </button>
          <button type="button" onClick={handleLogout} className="w-full min-h-[44px] md:min-h-0 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300">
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
              style={{ backgroundImage: 'none' }}
              className="rounded-lg border-slate-300 text-xs font-semibold pr-3"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.gstin || 'No GSTIN'})</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            {selectedBusiness && (
              <button
                type="button"
                onClick={toggleStaffTimer}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                  activeTimer
                    ? 'bg-rose-50 border-rose-300 text-rose-800 animate-pulse'
                    : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {activeTimer ? `■ ${formatTimer(timerElapsedSec)} (${activeTimer.business_name?.slice(0, 12)})` : '▶ Start Timer'}
              </button>
            )}
            <input
              id="capos-client-search"
              type="text"
              placeholder="Quick find client / GSTIN (Cmd+K)..."
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              className="rounded-lg border-slate-300 text-xs w-64"
            />
          </div>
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
            <div className="space-y-4">
              <div className="bg-teal-950 text-white rounded-2xl p-4 border border-teal-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">CA Quick-Start Workflow</div>
                  <div className="text-xs text-teal-100 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span><strong className="text-white">1.</strong> Select a Client GSTIN below</span>
                    <span><strong className="text-white">2.</strong> Upload Excel / Bills for Maker-Checker review</span>
                    <span><strong className="text-white">3.</strong> Reconcile 2B/IMS &amp; Export TallyPrime XML</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveView('excel-mapper')}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white"
                  >
                    Try Excel Auto-Mapper
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('master-register')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
                  >
                    Open Bill Register
                  </button>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Multi-GSTIN Client Hub ({filteredBusinesses.length})</h2>
                  <p className="text-xs text-slate-500">1-click switch across client GSTINs, Email Dropzones &amp; Retainer limits</p>
                </div>
                <button
                  type="button"
                  onClick={loadSampleMessyClient}
                  className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold shrink-0"
                >
                  + Try Sample Messy Client
                </button>
              </div>
              {/* Mobile Card List (390px) */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredBusinesses.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <div className="text-sm font-semibold text-slate-700">No matching client or GSTIN</div>
                    <div className="text-xs text-slate-500 mt-1">
                      No client entities matched &ldquo;{clientSearch}&rdquo;.
                    </div>
                    {clientSearch && (
                      <button
                        type="button"
                        onClick={() => setClientSearch('')}
                        className="mt-3 min-h-[44px] px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  filteredBusinesses.map((b) => {
                    const alias = b.ingest_email_alias || `${(b.name || 'client').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}@ingest.capos.in`;
                    const plan = typeof b.retainer_plan_json === 'string' ? JSON.parse(b.retainer_plan_json || '{}') : (b.retainer_plan_json || {});
                    const limit = Number(plan.included_voucher_limit || 100);
                    const count = Number(b.monthly_invoices_count || 0);
                    const isOver = count > limit;
                    return (
                      <div key={b.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900">{b.name}</div>
                            <div className="text-xs font-mono text-slate-500 mt-0.5">{b.gstin || '—'}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-xs font-mono ${isOver ? 'font-bold text-rose-700' : 'text-slate-700'}`}>
                              {count} / {limit}
                            </div>
                            {isOver && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                OVERAGE
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-xs font-mono text-teal-700 truncate">{alias}</div>
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <button type="button" onClick={() => openRetainerConfig(b)} className="min-h-[44px] px-2 py-2 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold">
                            Retainer
                          </button>
                          <button type="button" onClick={() => { setSelectedBusiness(b); setActiveView('gstr2b-recon'); loadRecon(b.id); }} className="min-h-[44px] px-2 py-2 rounded-lg bg-teal-50 text-teal-800 text-xs font-semibold">
                            2B Recon
                          </button>
                          <button type="button" onClick={() => exportTallyXml(b)} className="min-h-[44px] px-2 py-2 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold">
                            Tally XML
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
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
                    {filteredBusinesses.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center">
                          <div className="text-sm font-semibold text-slate-700">No matching client or GSTIN</div>
                          <div className="text-xs text-slate-500 mt-1">
                            No client entities matched &ldquo;{clientSearch}&rdquo;.
                          </div>
                          {clientSearch && (
                            <button
                              type="button"
                              onClick={() => setClientSearch('')}
                              className="mt-3 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold"
                            >
                              Clear search
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                    {filteredBusinesses.map((b) => {
                      const alias = b.ingest_email_alias || `${(b.name || 'client').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}@ingest.capos.in`;
                      const plan = typeof b.retainer_plan_json === 'string' ? JSON.parse(b.retainer_plan_json || '{}') : (b.retainer_plan_json || {});
                      const limit = Number(plan.included_voucher_limit || 100);
                      const count = Number(b.monthly_invoices_count || 0);
                      const isOver = count > limit;
                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                          <td className="px-4 py-3 font-mono">{b.gstin || '—'}</td>
                          <td className="px-4 py-3 font-mono text-teal-700">{alias}</td>
                          <td className="px-4 py-3">
                            <span className={isOver ? 'font-bold text-rose-700' : ''}>
                              {count} / {limit}
                            </span>
                            {isOver && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                OVERAGE
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button type="button" onClick={() => openRetainerConfig(b)} className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 font-semibold">
                              Retainer
                            </button>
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
            <Suspense fallback={<div className="text-xs text-slate-400">Loading GSTR-2B / IMS &amp; GSP Automation...</div>}>
              <Gstr2bImsView
                selectedBusiness={selectedBusiness}
                authFetch={authFetch}
                showToast={showToast}
              />
            </Suspense>
          )}

          {activeView === 'annual-tcs' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading GSTR-9/9C &amp; E-Com TCS...</div>}>
              <AnnualAndTcsView
                selectedBusiness={selectedBusiness}
                authFetch={authFetch}
                showToast={showToast}
              />
            </Suspense>
          )}

          {activeView === 'tds-calendar' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Client TDS &amp; Due Dates...</div>}>
              <TdsAndCalendarView
                selectedBusiness={selectedBusiness}
                authFetch={authFetch}
                showToast={showToast}
              />
            </Suspense>
          )}

          {activeView === 'rule37-43bh' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Rule 37 &amp; 43B(h) Tracker...</div>}>
              <Rule37TrackerContainer
                selectedBusiness={selectedBusiness}
                businesses={businesses}
                authFetch={authFetch}
                showToast={showToast}
                onSwitchToGstr2b={() => setActiveView('gstr2b-recon')}
              />
            </Suspense>
          )}

          {activeView === 'notices' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Notice Copilot...</div>}>
              <NoticeCopilotContainer
                selectedBusiness={selectedBusiness}
                businesses={businesses}
                user={user}
                authFetch={authFetch}
                showToast={showToast}
              />
            </Suspense>
          )}

          {activeView === 'governance' && (
            <Suspense fallback={<div className="text-xs text-slate-400">Loading Partner Governance &amp; SA 230...</div>}>
              <PartnerGovernanceView
                businesses={businesses}
                user={user}
                authFetch={authFetch}
                showToast={showToast}
              />
            </Suspense>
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

        {/* Desktop Tally-Style Command Strip (Direction A + C) */}
        <footer className="hidden md:flex items-center justify-between px-5 py-2 bg-slate-900 text-slate-300 border-t border-slate-800 text-[11px] font-mono shrink-0">
          <div className="flex items-center gap-4 flex-wrap">
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">Cmd+K</kbd> Quick Client</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">J/K</kbd> Move Row</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">Space</kbd> Select</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">M</kbd> All Matched</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">A</kbd> Approve / Accept</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">R</kbd> Reject</span>
          </div>
          <div className="text-teal-300 font-semibold">Sovereign Ledger · ICAI SA 230 Audit Active</div>
        </footer>
      </main>

      {retainerModalBiz && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={saveRetainerConfig} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Retainer Config — {retainerModalBiz.name}</h3>
              <button type="button" onClick={() => setRetainerModalBiz(null)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Included Vouchers / Mo</label>
                <input
                  type="number"
                  value={retainerForm.included_voucher_limit}
                  onChange={(e) => setRetainerForm((p) => ({ ...p, included_voucher_limit: Number(e.target.value) }))}
                  className="w-full rounded-lg border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Overage Rate (₹ / Voucher)</label>
                <input
                  type="number"
                  value={retainerForm.overage_rate}
                  onChange={(e) => setRetainerForm((p) => ({ ...p, overage_rate: Number(e.target.value) }))}
                  className="w-full rounded-lg border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Monthly Retainer (₹)</label>
                <input
                  type="number"
                  value={retainerForm.monthly_retainer_fee}
                  onChange={(e) => setRetainerForm((p) => ({ ...p, monthly_retainer_fee: Number(e.target.value) }))}
                  className="w-full rounded-lg border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Notice Copilot Fee (₹)</label>
                <input
                  type="number"
                  value={retainerForm.notice_reply_fee}
                  onChange={(e) => setRetainerForm((p) => ({ ...p, notice_reply_fee: Number(e.target.value) }))}
                  className="w-full rounded-lg border-slate-300 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRetainerModalBiz(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold">
                Save Retainer Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
