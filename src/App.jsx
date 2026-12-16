import React, { useState, useEffect, useCallback } from 'react';
import { Terminal, Loader2, LogIn, Lock, Mail, Minus, Square, X, UserCheck, ZoomIn, ZoomOut, ArrowUpCircle, Download, Sparkles } from 'lucide-react';
import { applyThemeToDocument, DEFAULT_THEME_ID } from './utils/themes';
import { LanguageProvider, DEFAULT_LANGUAGE } from './utils/i18n';
import Titlebar from './components/Titlebar';
import Sidebar from './components/Sidebar';
import RightRail from './components/RightRail';
import ToastContainer from './components/ToastContainer';
import ListingDetailView from './components/ListingDetailView';
import EditImagesModal from './components/modals/EditImagesModal';
import DownloadDesignModal from './components/modals/DownloadDesignModal';
import DashboardPage from './pages/DashboardPage';
import DownloadToolPage from './pages/DownloadToolPage';
import UploadToolPage from './pages/UploadToolPage';
import ProductionPage from './pages/ProductionPage';
import TaskEditPage from './pages/TaskEditPage';
import WeeklyMeetingPage from './pages/WeeklyMeetingPage';
import AbsensiPage from './pages/AbsensiPage';
import AnalyticsPage from './pages/AnalyticsPage';
import IgMockupPage from './pages/IgMockupPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  const isDetachedAbsensi =
    typeof window !== 'undefined' && window.location.hash === '#/detached/absensi';
  const [settings, setSettings] = useState(null);
  const [language, setLanguage] = useState(() => {
    try {
      const cached = localStorage.getItem('rwc_lang');
      return cached === 'en' ? 'en' : DEFAULT_LANGUAGE;
    } catch {
      return DEFAULT_LANGUAGE;
    }
  });
  const [isConnected, setIsConnected] = useState(false);
  const [booting, setBooting] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [loginEmail, setLoginEmail] = useState('sosmedrwc@gmail.com');
  const [loginPassword, setLoginPassword] = useState('sosial123$');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [mountedTabs, setMountedTabs] = useState(() => new Set(['dashboard']));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const sidebarBeforeDetailRef = React.useRef(null);
  const [rightRailCollapsed, setRightRailCollapsed] = useState(false);
  const [recentListings, setRecentListings] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('rwc_recent_listings') || '[]');
      return Array.isArray(saved) ? saved.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [quickSearchId, setQuickSearchId] = useState('');
  const [quickResetTick, setQuickResetTick] = useState(0);
  const [uploadTargetId, setUploadTargetId] = useState('');
  const [mockupTargetId, setMockupTargetId] = useState('');
  const [detailListing, setDetailListing] = useState(null);
  const [globalEditImagesId, setGlobalEditImagesId] = useState(null);
  const [globalDesignId, setGlobalDesignId] = useState(null);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [showUpdatePopup, setShowUpdatePopup] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(null);
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const performLogin = useCallback(async (email, password) => {
    setLoggingIn(true);
    setLoginError('');
    const res = await window.rwcApi.login(email, password);
    setLoggingIn(false);
    if (res.ok) {
      setIsConnected(true);
      addToast({ type: 'success', title: 'Terhubung', message: `Masuk sebagai ${email}` });
      return true;
    } else {
      setIsConnected(false);
      setLoginError(res.error || 'Gagal login ke server.');
      return false;
    }
  }, [addToast]);

  useEffect(() => {
    try {
      const cachedTheme = localStorage.getItem('rwc_theme');
      if (cachedTheme) applyThemeToDocument(cachedTheme);
    } catch {
      // ignore
    }
    let active = true;
    (async () => {
      const s = await window.rwcApi.getSettings();
      if (!active) return;
      setSettings(s);
      applyThemeToDocument(s.theme || DEFAULT_THEME_ID);
      const nextLang = s.language === 'en' ? 'en' : DEFAULT_LANGUAGE;
      setLanguage(nextLang);
      document.documentElement.lang = nextLang;
      try {
        localStorage.setItem('rwc_lang', nextLang);
      } catch {
        // ignore
      }
      setLoginEmail(s.email || 'sosmedrwc@gmail.com');
      setLoginPassword(s.password || 'sosial123$');

      if (!isDetachedAbsensi && s.autoLogin && s.email && s.password) {
        const res = await window.rwcApi.login(s.email, s.password);
        if (!active) return;
        if (res.ok) {
          setIsConnected(true);
        } else {
          setLoginError(res.error || 'Auto-login gagal. Silakan coba login manual.');
        }
      }
      setBooting(false);

      // Silent background check for GitHub Releases update (shows Popup Modal if a newer version exists)
      window.rwcApi?.checkUpdate?.().then((u) => {
        if (!active || !u?.ok) return;
        setUpdateInfo(u);
        if (u.hasUpdate) {
          setShowUpdatePopup(true);
        }
      });
    })();

    const unsubProgress = window.rwcApi?.onUpdateProgress?.(setUpdateProgress);
    // Periodic background check every 10 minutes so running apps also receive the update popup
    const updateTimer = setInterval(() => {
      if (isDetachedAbsensi) return;
      window.rwcApi?.checkUpdate?.().then((u) => {
        if (!active || !u?.ok) return;
        setUpdateInfo((prev) => {
          if (u.hasUpdate && prev?.latestVersion !== u.latestVersion) {
            setShowUpdatePopup(true);
          }
          return u;
        });
      });
    }, 10 * 60 * 1000);

    return () => {
      active = false;
      unsubProgress && unsubProgress();
      clearInterval(updateTimer);
    };
  }, []);

  const handleInstallUpdateNow = useCallback(async () => {
    if (!updateInfo?.downloadUrl) {
      if (updateInfo?.htmlUrl) window.rwcApi?.openExternal(updateInfo.htmlUrl);
      return;
    }
    setInstallingUpdate(true);
    setUpdateProgress({ percent: 0 });
    const res = await window.rwcApi?.downloadAndInstallUpdate?.({
      downloadUrl: updateInfo.downloadUrl,
      assetName: updateInfo.assetName,
    });
    if (!res?.ok) {
      setInstallingUpdate(false);
      addToast({ type: 'error', title: 'Gagal Install Update', message: res?.error || 'Download gagal.' });
    }
  }, [updateInfo, addToast]);

  const handleSaveSettings = async (partial) => {
    if (partial?.theme) {
      applyThemeToDocument(partial.theme);
    }
    if (partial?.language) {
      const nextLang = partial.language === 'en' ? 'en' : DEFAULT_LANGUAGE;
      setLanguage(nextLang);
      document.documentElement.lang = nextLang;
      try {
        localStorage.setItem('rwc_lang', nextLang);
      } catch {
        // ignore
      }
    }
    const updated = await window.rwcApi.saveSettings(partial);
    setSettings(updated);
    if (updated?.theme) {
      applyThemeToDocument(updated.theme);
    }
    if (updated?.language) {
      const nextLang = updated.language === 'en' ? 'en' : DEFAULT_LANGUAGE;
      setLanguage(nextLang);
      document.documentElement.lang = nextLang;
    }
    return updated;
  };

  const handleLogout = async () => {
    await window.rwcApi.logout();
    setIsConnected(false);
    addToast({ type: 'info', title: 'Logout', message: 'Sesi Anda telah diakhiri.' });
  };

  const handleQuickSearch = useCallback((id) => {
    setDetailListing(null);
    setActiveTab('dashboard');
    setQuickSearchId(id);
  }, []);

  const handleClearQuickSearchRefresh = useCallback(() => {
    setDetailListing(null);
    setQuickSearchId('');
    setActiveTab('dashboard');
    setQuickResetTick((n) => n + 1);
  }, []);

  const handleJumpToUpload = (id) => {
    setDetailListing(null);
    setUploadTargetId(id);
    setActiveTab('upload-tool');
  };

  const handleJumpToMockup = (id) => {
    setDetailListing(null);
    setMockupTargetId(id);
    setActiveTab('ig-mockup');
  };

  const handleSelectTab = useCallback((tab) => {
    setDetailListing(null);
    setActiveTab(tab);
    setMountedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  const handleOpenListingDetail = useCallback((summary) => {
    if (!summary?.id) return;
    // Automatically collapse left sidebar for spacious Posts view (remembering previous state)
    setSidebarCollapsed((prev) => {
      if (sidebarBeforeDetailRef.current === null) {
        sidebarBeforeDetailRef.current = prev;
      }
      return true;
    });
    setDetailListing(summary);
    setRecentListings((prev) => {
      const entry = {
        id: String(summary.id),
        thumbnail: summary.thumbnail || '',
        area: summary.area || '',
        priceSale: summary.priceSale || '',
        priceRent: summary.priceRent || '',
        agent: summary.agent || '',
        propertyTypes: summary.propertyTypes || [],
        ownership: summary.ownership || '',
      };
      const next = [entry, ...prev.filter((p) => String(p.id) !== entry.id)].slice(0, 6);
      try {
        localStorage.setItem('rwc_recent_listings', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleCloseListingDetail = useCallback(() => {
    setDetailListing(null);
    if (sidebarBeforeDetailRef.current !== null) {
      setSidebarCollapsed(sidebarBeforeDetailRef.current);
      sidebarBeforeDetailRef.current = null;
    }
  }, []);

  const handleQuickThemeSelect = useCallback(
    async (theme) => {
      applyThemeToDocument(theme.id);
      const updated = await window.rwcApi.saveSettings({ theme: theme.id });
      setSettings(updated);
      addToast({
        type: 'success',
        title: `Tema: ${theme.name}`,
        message: `Tampilan diubah ke ${theme.badge}.`,
      });
    },
    [addToast]
  );

  const handleClearRecent = useCallback(() => {
    setRecentListings([]);
    try {
      localStorage.removeItem('rwc_recent_listings');
    } catch {
      // ignore
    }
  }, []);

  const [detachedZoom, setDetachedZoom] = useState(1.0);

  useEffect(() => {
    if (!isDetachedAbsensi) return;
    window.rwcApi?.getZoom?.().then((z) => {
      if (typeof z === 'number') setDetachedZoom(z);
    });
    const unsubZoom = window.rwcApi?.onZoomChange?.(setDetachedZoom);
    const handleWheel = (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        window.rwcApi?.getZoom?.().then((cur) => {
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          window.rwcApi?.setZoom?.((cur || 1.0) + delta);
        });
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      unsubZoom && unsubZoom();
      window.removeEventListener('wheel', handleWheel);
    };
  }, [isDetachedAbsensi]);

  if (isDetachedAbsensi) {
    return (
      <LanguageProvider lang={language}>
        <div className="rwc-app-shell h-screen w-screen flex flex-col bg-[#0B0D12] text-zinc-100 overflow-hidden">
          {/* Draggable Mini Titlebar for Multi-Monitor Pop-Out Window */}
          <header className="rwc-titlebar h-10 bg-[#0E1118] border-b border-white/[0.07] flex items-center justify-between px-3 select-none app-drag shrink-0">
            <div className="flex items-center gap-2">
              <div className="rwc-brand-badge w-6 h-6 rounded-md bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center">
                <UserCheck className="w-3.5 h-3.5 text-zinc-950 stroke-[2.5]" />
              </div>
              <span className="rwc-brand-title text-xs font-extrabold tracking-wide text-white">
                ABSENSI RAPAT • RWC TERMINAL
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-semibold">
                Window Terpisah
              </span>
            </div>
            <div className="flex items-center gap-2 app-no-drag">
              <div
                className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]"
                title="Zoom halaman (Ctrl + / Ctrl - / Ctrl 0)"
              >
                <button
                  onClick={() => window.rwcApi?.setZoom?.(detachedZoom - 0.1)}
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                  title="Perkecil (Ctrl -)"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  onClick={() => window.rwcApi?.setZoom?.(1.0)}
                  className="px-1.5 text-[10px] font-mono font-semibold text-zinc-300 hover:text-amber-300 transition-colors"
                  title="Reset Zoom 100% (Ctrl 0)"
                >
                  {Math.round(detachedZoom * 100)}%
                </button>
                <button
                  onClick={() => window.rwcApi?.setZoom?.(detachedZoom + 0.1)}
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                  title="Perbesar (Ctrl +)"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
              </div>
              <div className="h-4 w-px bg-white/10" />
              <div className="flex items-center">
                <button
                  onClick={() => window.rwcApi?.windowMinimize()}
                  className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
                  title="Minimize"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => window.rwcApi?.windowMaximize()}
                  className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
                  title="Maximize"
                >
                  <Square className="w-3 h-3" />
                </button>
                <button
                  onClick={() => window.rwcApi?.windowClose()}
                  className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-rose-500/80"
                  title="Close"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </header>
          <main className="rwc-main flex-1 overflow-hidden">
            <AbsensiPage addToast={addToast} isDetached={true} />
          </main>
          {/* Automatic Update Available Popup Modal */}
      {showUpdatePopup && updateInfo?.hasUpdate && (
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#12151E] border border-emerald-400/35 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-gradient-to-r from-emerald-500/15 to-sky-500/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <ArrowUpCircle className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                    <span>Update Baru Tersedia!</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-[11px] font-mono text-emerald-300">
                    v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                  </div>
                </div>
              </div>
              {!installingUpdate && (
                <button
                  type="button"
                  onClick={() => setShowUpdatePopup(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              {updateInfo.releaseNotes ? (
                <div className="p-3 rounded-xl bg-[#080A0F] border border-white/[0.07] max-h-52 overflow-y-auto text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                  {updateInfo.releaseNotes}
                </div>
              ) : (
                <p className="text-xs text-zinc-300">
                  Versi terbaru <strong>RWC Terminal v{updateInfo.latestVersion}</strong> sudah siap dipasang dengan fitur dan perbaikan terbaru.
                </p>
              )}

              {installingUpdate && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span>Mengunduh installer pembaruan...</span>
                    <span className="font-mono">{updateProgress?.percent ?? 0}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-150"
                      style={{ width: `${updateProgress?.percent ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {!installingUpdate && (
                  <button
                    type="button"
                    onClick={() => setShowUpdatePopup(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                  >
                    Nanti Saja
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleInstallUpdateNow}
                  disabled={installingUpdate}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-zinc-950 transition-colors shadow-lg shadow-emerald-500/20"
                >
                  {installingUpdate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {installingUpdate
                      ? `Mengunduh ${updateProgress?.percent ?? 0}%...`
                      : 'Download & Install Sekarang'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </div>
      </LanguageProvider>
    );
  }

  return (
    <LanguageProvider lang={language}>
    <div className="rwc-app-shell h-screen w-screen flex flex-col bg-[#0B0D12] text-zinc-100 overflow-hidden">
      <Titlebar
        userEmail={settings?.email || loginEmail}
        isConnected={isConnected}
        onQuickSearch={handleQuickSearch}
        onClearQuickSearch={handleClearQuickSearchRefresh}
        updateInfo={updateInfo}
        onOpenUpdate={() => setShowUpdatePopup(true)}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
      />

      {booting ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center shadow-2xl shadow-amber-500/20">
            <Terminal className="w-7 h-7 text-zinc-950 stroke-[2.5]" />
          </div>
          <div className="text-center space-y-1">
            <div className="text-base font-bold tracking-wide text-white">RWC TERMINAL</div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              <span>Menghubungkan ke Ray White Cipete & Google Sheets...</span>
            </div>
          </div>
        </div>
      ) : !isConnected ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              performLogin(loginEmail, loginPassword);
            }}
            className="w-full max-w-md p-7 rounded-3xl bg-[#12151E] border border-white/[0.08] shadow-2xl space-y-5"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-amber-500/20">
                <Terminal className="w-5 h-5 text-zinc-950 stroke-[2.5]" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Masuk ke RWC Terminal</h1>
                <p className="text-xs text-zinc-400">Ray White Cipete Portal + SFRD Suite</p>
              </div>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                {loginError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/15"
            >
              {loggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{loggingIn ? 'Menghubungkan...' : 'Login & Masuk Dashboard'}</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          />
          <main className="rwc-main flex-1 overflow-hidden bg-[#080A0F] relative">
            {/* Keep heavy data pages mounted & visible underneath so Back from Posts is 0ms with ZERO reflow */}
            <div className={activeTab === 'dashboard' ? 'h-full' : 'hidden'}>
              <DashboardPage
                quickSearchId={quickSearchId}
                quickResetTick={quickResetTick}
                onClearQuickSearch={() => setQuickSearchId('')}
                addToast={addToast}
                settings={settings}
                onJumpToUpload={handleJumpToUpload}
                onOpenListingDetail={handleOpenListingDetail}
              />
            </div>

            {mountedTabs.has('production') && (
              <div className={activeTab === 'production' ? 'h-full' : 'hidden'}>
                <ProductionPage
                  addToast={addToast}
                  settings={settings}
                  onJumpToUpload={handleJumpToUpload}
                  onJumpToMockup={handleJumpToMockup}
                  onOpenListingDetail={handleOpenListingDetail}
                />
              </div>
            )}

            {mountedTabs.has('task-edit') && (
              <div className={activeTab === 'task-edit' ? 'h-full' : 'hidden'}>
                <TaskEditPage
                  addToast={addToast}
                  settings={settings}
                  onJumpToUpload={handleJumpToUpload}
                  onJumpToMockup={handleJumpToMockup}
                  onOpenListingDetail={handleOpenListingDetail}
                  onOpenEditImages={(id) => setGlobalEditImagesId(id)}
                />
              </div>
            )}

            {mountedTabs.has('weekly-meeting') && (
              <div className={activeTab === 'weekly-meeting' ? 'h-full' : 'hidden'}>
                <WeeklyMeetingPage
                  addToast={addToast}
                  settings={settings}
                  onJumpToUpload={handleJumpToUpload}
                  onJumpToMockup={handleJumpToMockup}
                  onOpenListingDetail={handleOpenListingDetail}
                />
              </div>
            )}

            {!detailListing && (
              <>
                {activeTab === 'download-tool' && (
                  <DownloadToolPage
                    settings={settings}
                    onUpdateSettings={handleSaveSettings}
                    addToast={addToast}
                  />
                )}
                {activeTab === 'upload-tool' && (
                  <UploadToolPage
                    initialListingId={uploadTargetId}
                    onClearInitialId={() => setUploadTargetId('')}
                    settings={settings}
                    onUpdateSettings={handleSaveSettings}
                    addToast={addToast}
                  />
                )}
                {activeTab === 'absensi' && <AbsensiPage addToast={addToast} />}
                {activeTab === 'analytics' && <AnalyticsPage addToast={addToast} />}
                {activeTab === 'ig-mockup' && (
                  <IgMockupPage
                    initialListingId={mockupTargetId}
                    onClearInitialId={() => setMockupTargetId('')}
                    addToast={addToast}
                  />
                )}
                {activeTab === 'settings' && (
                  <SettingsPage
                    settings={settings}
                    onSaveSettings={handleSaveSettings}
                    onRelogin={performLogin}
                    onLogout={handleLogout}
                    addToast={addToast}
                    updateInfo={updateInfo}
                    onUpdateInfoChange={setUpdateInfo}
                  />
                )}
              </>
            )}

            {/* Posts Detail overlaid as absolute GPU layer — zero reflow of 100-card grid underneath! */}
            {detailListing && (
              <div className="rwc-detail-overlay absolute inset-0 z-20 bg-[#080A0F]">
                <ListingDetailView
                  key={detailListing.id}
                  listingSummary={detailListing}
                  onBack={handleCloseListingDetail}
                  onOpenEditImages={(id) => setGlobalEditImagesId(id)}
                  onOpenDesign={(id) => setGlobalDesignId(id)}
                  onJumpToUpload={handleJumpToUpload}
                  settings={settings}
                  addToast={addToast}
                />
              </div>
            )}
          </main>
          <RightRail
            collapsed={rightRailCollapsed}
            onToggleCollapse={() => setRightRailCollapsed((c) => !c)}
            activeThemeId={settings?.theme || DEFAULT_THEME_ID}
            onSelectTheme={handleQuickThemeSelect}
            onSelectTab={handleSelectTab}
            recentListings={recentListings}
            onOpenListing={handleOpenListingDetail}
            onClearRecent={handleClearRecent}
            settings={settings}
          />
        </div>
      )}

      {globalEditImagesId && (
        <EditImagesModal
          listingId={globalEditImagesId}
          uploadSourceDir={settings?.uploadSourceDir}
          onClose={() => setGlobalEditImagesId(null)}
          addToast={addToast}
        />
      )}

      {globalDesignId && (
        <DownloadDesignModal
          listingId={globalDesignId}
          initialVersion="v1"
          onClose={() => setGlobalDesignId(null)}
          addToast={addToast}
        />
      )}

      {/* Automatic Update Available Popup Modal */}
      {showUpdatePopup && updateInfo?.hasUpdate && (
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#12151E] border border-emerald-400/35 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-gradient-to-r from-emerald-500/15 to-sky-500/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <ArrowUpCircle className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                    <span>Update Baru Tersedia!</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-[11px] font-mono text-emerald-300">
                    v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                  </div>
                </div>
              </div>
              {!installingUpdate && (
                <button
                  type="button"
                  onClick={() => setShowUpdatePopup(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              {updateInfo.releaseNotes ? (
                <div className="p-3 rounded-xl bg-[#080A0F] border border-white/[0.07] max-h-52 overflow-y-auto text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                  {updateInfo.releaseNotes}
                </div>
              ) : (
                <p className="text-xs text-zinc-300">
                  Versi terbaru <strong>RWC Terminal v{updateInfo.latestVersion}</strong> sudah siap dipasang dengan fitur dan perbaikan terbaru.
                </p>
              )}

              {installingUpdate && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span>Mengunduh installer pembaruan...</span>
                    <span className="font-mono">{updateProgress?.percent ?? 0}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-150"
                      style={{ width: `${updateProgress?.percent ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {!installingUpdate && (
                  <button
                    type="button"
                    onClick={() => setShowUpdatePopup(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                  >
                    Nanti Saja
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleInstallUpdateNow}
                  disabled={installingUpdate}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-zinc-950 transition-colors shadow-lg shadow-emerald-500/20"
                >
                  {installingUpdate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {installingUpdate
                      ? `Mengunduh ${updateProgress?.percent ?? 0}%...`
                      : 'Download & Install Sekarang'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
    </LanguageProvider>
  );
}
