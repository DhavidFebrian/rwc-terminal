import React, { useState, useEffect, useCallback } from 'react';
import { Terminal, Loader2, LogIn, Lock, Mail } from 'lucide-react';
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

      if (s.autoLogin && s.email && s.password) {
        const res = await window.rwcApi.login(s.email, s.password);
        if (!active) return;
        if (res.ok) {
          setIsConnected(true);
        } else {
          setLoginError(res.error || 'Auto-login gagal. Silakan coba login manual.');
        }
      }
      setBooting(false);

      // Silent background check for GitHub Releases update
      window.rwcApi?.checkUpdate?.().then((u) => {
        if (!active || !u?.ok) return;
        setUpdateInfo(u);
        if (u.hasUpdate) {
          addToast({
            type: 'info',
            title: `Update v${u.latestVersion} Tersedia!`,
            message: 'Buka Pengaturan → Pembaruan Aplikasi untuk download & install otomatis.',
          });
        }
      });
    })();
    return () => {
      active = false;
    };
  }, []);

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

  return (
    <LanguageProvider lang={language}>
    <div className="rwc-app-shell h-screen w-screen flex flex-col bg-[#0B0D12] text-zinc-100 overflow-hidden">
      <Titlebar
        userEmail={settings?.email || loginEmail}
        isConnected={isConnected}
        onQuickSearch={handleQuickSearch}
        onClearQuickSearch={handleClearQuickSearchRefresh}
        updateInfo={updateInfo}
        onOpenUpdate={() => handleSelectTab('settings')}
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
            {/* Keep heavy data pages mounted once visited so tab switching & Back from Posts are 0ms instant */}
            <div className={activeTab === 'dashboard' && !detailListing ? 'h-full' : 'hidden'}>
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
              <div className={activeTab === 'production' && !detailListing ? 'h-full' : 'hidden'}>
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
              <div className={activeTab === 'task-edit' && !detailListing ? 'h-full' : 'hidden'}>
                <TaskEditPage
                  addToast={addToast}
                  settings={settings}
                  onJumpToUpload={handleJumpToUpload}
                  onJumpToMockup={handleJumpToMockup}
                  onOpenListingDetail={handleOpenListingDetail}
                />
              </div>
            )}

            {mountedTabs.has('weekly-meeting') && (
              <div className={activeTab === 'weekly-meeting' && !detailListing ? 'h-full' : 'hidden'}>
                <WeeklyMeetingPage
                  addToast={addToast}
                  settings={settings}
                  onJumpToUpload={handleJumpToUpload}
                  onJumpToMockup={handleJumpToMockup}
                  onOpenListingDetail={handleOpenListingDetail}
                />
              </div>
            )}

            {detailListing ? (
              <ListingDetailView
                listingSummary={detailListing}
                onBack={() => setDetailListing(null)}
                onOpenEditImages={(id) => setGlobalEditImagesId(id)}
                onOpenDesign={(id) => setGlobalDesignId(id)}
                onJumpToUpload={handleJumpToUpload}
                settings={settings}
                addToast={addToast}
              />
            ) : (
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
    </LanguageProvider>
  );
}
