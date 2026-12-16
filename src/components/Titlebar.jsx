import React, { useEffect, useState, memo } from 'react';
import {
  Minus,
  Square,
  Copy,
  X,
  Search,
  Wifi,
  WifiOff,
  Terminal,
  ZoomIn,
  ZoomOut,
  ArrowUpCircle,
  LayoutGrid,
  DownloadCloud,
  UploadCloud,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Settings,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';

const QUICK_ACCESS_ITEMS = [
  { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutGrid },
  { id: 'download-tool', labelKey: 'navDownload', icon: DownloadCloud },
  { id: 'upload-tool', labelKey: 'navUpload', icon: UploadCloud },
  { id: 'production', labelKey: 'navProduction', icon: CalendarClock },
  { id: 'task-edit', labelKey: 'navTaskEdit', icon: ClipboardCheck },
  { id: 'weekly-meeting', labelKey: 'navWeeklyMeeting', icon: ClipboardList },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

const Titlebar = memo(function Titlebar({
  userEmail,
  isConnected,
  onQuickSearch,
  onClearQuickSearch,
  updateInfo,
  onOpenUpdate,
  activeTab,
  onSelectTab,
}) {
  const { t } = useLanguage();
  const [isMaximized, setIsMaximized] = useState(false);
  const [quickId, setQuickId] = useState('');
  const [zoom, setZoom] = useState(1.0);
  const [appVersion, setAppVersion] = useState('1.5.0');

  useEffect(() => {
    window.rwcApi?.getAppVersion?.().then((v) => {
      if (v) setAppVersion(v);
    });
    window.rwcApi?.windowIsMaximized().then(setIsMaximized);
    window.rwcApi?.getZoom?.().then((z) => {
      if (typeof z === 'number') setZoom(z);
    });
    const unsubMax = window.rwcApi?.onMaximizeChange(setIsMaximized);
    const unsubZoom = window.rwcApi?.onZoomChange?.(setZoom);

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
      unsubMax && unsubMax();
      unsubZoom && unsubZoom();
      window.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handleQuickSubmit = (e) => {
    e.preventDefault();
    if (quickId.trim()) {
      onQuickSearch(quickId.trim());
    }
  };

  return (
    <header className="rwc-titlebar relative h-12 bg-[#0E1118] border-b border-white/[0.06] flex items-center justify-between px-3.5 select-none app-drag shrink-0 z-50">
      {/* Left: Enlarged Brand + Quick Access Feature Icons */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="rwc-brand-badge w-7 h-7 rounded-lg bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center shadow-md shadow-amber-500/25">
            <Terminal className="w-4 h-4 text-zinc-950 stroke-[2.6]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="rwc-brand-title text-sm font-extrabold tracking-wide text-white leading-none">
              RWC TERMINAL
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30 leading-none">
              v{appVersion}
            </span>
            {updateInfo?.hasUpdate && (
              <button
                type="button"
                onClick={onOpenUpdate}
                className="app-no-drag inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold transition-colors"
                title={`Update v${updateInfo.latestVersion} tersedia! Klik untuk install.`}
              >
                <ArrowUpCircle className="w-3 h-3" />
                <span>v{updateInfo.latestVersion}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Access Feature Icons */}
        {isConnected && onSelectTab && (
          <div className="hidden xl:flex items-center gap-0.5 pl-2.5 border-l border-white/[0.08] app-no-drag">
            {QUICK_ACCESS_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={t(item.labelKey)}
                  className={`p-1.5 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* True Center: Quick Listing ID Jump with Clear (X) & Auto-Refresh */}
      <form
        onSubmit={handleQuickSubmit}
        className="app-no-drag absolute left-1/2 -translate-x-1/2 flex items-center"
      >
        <div className="relative group">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 group-focus-within:text-amber-400 transition-colors" />
          <input
            type="text"
            value={quickId}
            onChange={(e) => setQuickId(e.target.value)}
            placeholder={t('quickSearchPlaceholder')}
            className="w-64 lg:w-72 xl:w-80 h-8 pl-8 pr-8 text-xs bg-white/[0.05] hover:bg-white/[0.08] focus:bg-[#141824] border border-white/[0.09] focus:border-amber-400/55 rounded-xl text-zinc-100 placeholder-zinc-500 outline-none transition-all"
          />
          {quickId && (
            <button
              type="button"
              onClick={() => {
                setQuickId('');
                onClearQuickSearch?.();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/15 transition-colors"
              title="Hapus pencarian & refresh halaman"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>

      {/* Right: Zoom Controls, Connection Status & Window Controls */}
      <div className="flex items-center gap-2 app-no-drag shrink-0">
        <div
          className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]"
          title={t('zoomTooltip')}
        >
          <button
            onClick={() => window.rwcApi?.setZoom?.(zoom - 0.1)}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            title={t('zoomOut')}
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.rwcApi?.setZoom?.(1.0)}
            className="px-1.5 text-[10px] font-mono font-semibold text-zinc-300 hover:text-amber-300 transition-colors"
            title={t('zoomReset')}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={() => window.rwcApi?.setZoom?.(zoom + 0.1)}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            title={t('zoomIn')}
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>

        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
            isConnected
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/20'
          }`}
        >
          {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span className="max-w-[140px] truncate">
            {isConnected ? userEmail : t('notConnected')}
          </span>
        </div>

        <div className="h-4 w-px bg-white/10 mx-0.5" />

        <div className="flex items-center">
          <button
            onClick={() => window.rwcApi?.windowMinimize()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            title="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.rwcApi?.windowMaximize()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            title={isMaximized ? 'Restore' : 'Maximize'}
          >
            {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            onClick={() => window.rwcApi?.windowClose()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-rose-500/80 transition-colors"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
});

export default Titlebar;
