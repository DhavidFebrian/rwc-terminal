import React, { useState, useEffect, memo } from 'react';
import {
  PanelRightClose,
  PanelRightOpen,
  Clock,
  Palette,
  UploadCloud,
  DownloadCloud,
  ClipboardCheck,
  HardDriveUpload,
  History,
  StickyNote,
  ExternalLink,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { THEMES, DEFAULT_THEME_ID } from '../utils/themes';
import { useLanguage } from '../utils/i18n';

function formatWibClock(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatLocalizedDate(date, lang) {
  if (lang === 'en') {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  }
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

// Isolated clock widget so ticks never re-render the rest of RightRail
const LiveClockWidget = memo(function LiveClockWidget({ collapsed, lang }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);

  if (collapsed) {
    return (
      <div
        className="flex flex-col items-center justify-center py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]"
        title={`${formatWibClock(now)} WIB • ${formatLocalizedDate(now, lang)}`}
      >
        <Clock className="w-3.5 h-3.5 text-amber-400 mb-0.5" />
        <span className="text-[9px] font-mono font-bold text-zinc-200">{formatWibClock(now)}</span>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-0.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
          <Clock className="w-3 h-3 text-amber-400" /> WIB
        </span>
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
      </div>
      <div className="text-lg font-mono font-extrabold text-white tracking-tight leading-tight">
        {formatWibClock(now)}
      </div>
      <div className="text-[11px] text-zinc-400">{formatLocalizedDate(now, lang)}</div>
    </div>
  );
});

const RightRail = memo(function RightRail({
  collapsed,
  onToggleCollapse,
  activeThemeId = DEFAULT_THEME_ID,
  onSelectTheme,
  onSelectTab,
  recentListings = [],
  onOpenListing,
  onClearRecent,
  settings,
}) {
  const { lang, t } = useLanguage();
  const [note, setNote] = useState(() => {
    try {
      return localStorage.getItem('rwc_quick_note') || '';
    } catch {
      return '';
    }
  });

  const handleNoteChange = (val) => {
    setNote(val);
    try {
      localStorage.setItem('rwc_quick_note', val);
    } catch {
      // ignore
    }
  };

  const quickActions = [
    { id: 'upload-tool', label: t('navUpload'), icon: UploadCloud, color: 'text-amber-400' },
    { id: 'download-tool', label: t('navDownload'), icon: DownloadCloud, color: 'text-sky-400' },
    { id: 'task-edit', label: t('navTaskEdit'), icon: ClipboardCheck, color: 'text-emerald-400' },
  ];

  return (
    <aside
      className={`rwc-right-rail ${
        collapsed ? 'w-[56px]' : 'w-60'
      } bg-[#0E1118] border-l border-white/[0.06] flex flex-col justify-between transition-all duration-200 shrink-0`}
    >
      <div className="flex-1 overflow-y-auto smooth-scroll p-2.5 flex flex-col gap-3.5">
        {/* Header + Collapse Button */}
        <div className="flex items-center justify-between px-1.5 pb-2 border-b border-white/[0.05]">
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            title={collapsed ? t('expandRightRail') : t('collapseRightRail')}
          >
            {collapsed ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
          </button>
          {!collapsed && (
            <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              {t('studioDock')}
            </span>
          )}
        </div>

        {/* Live Clock Widget */}
        <LiveClockWidget collapsed={collapsed} lang={lang} />

        {/* Quick 5-Theme Switcher */}
        <div className="space-y-1.5">
          {!collapsed && (
            <div className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
              <Palette className="w-3 h-3 text-amber-400" />
              <span>{t('quickThemeSwitch')}</span>
            </div>
          )}
          <div className={collapsed ? 'flex flex-col items-center gap-1.5' : 'grid grid-cols-5 gap-1.5 px-1'}>
            {THEMES.map((t) => {
              const active = activeThemeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTheme?.(t)}
                  title={`${t.name} (${t.badge})`}
                  className={`relative rounded-full transition-transform ${
                    collapsed ? 'w-7 h-7' : 'h-8 w-full'
                  } flex items-center justify-center ${
                    active ? 'ring-2 ring-amber-400 scale-105' : 'opacity-75 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{
                    background: t.preview.canvas,
                    border: `1.5px solid ${t.preview.border}`,
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shadow-sm"
                    style={{ background: t.preview.accent }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-1.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t('quickActions')}
            </div>
          )}
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onSelectTab?.(act.id)}
                title={act.label}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'
                } rounded-xl text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition-colors`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${act.color}`} />
                {!collapsed && <span className="truncate">{act.label}</span>}
              </button>
            );
          })}
          {settings?.driveBackupFolderId && (
            <button
              type="button"
              onClick={() =>
                window.rwcApi?.openExternal(`https://drive.google.com/drive/folders/${settings.driveBackupFolderId}`)
              }
              title="Buka Folder Google Drive Backup"
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'
              } rounded-xl text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition-colors`}
            >
              <HardDriveUpload className="w-4 h-4 shrink-0 text-sky-400" />
              {!collapsed && (
                <>
                  <span className="truncate flex-1 text-left">Drive Backup</span>
                  <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0" />
                </>
              )}
            </button>
          )}
        </div>

        {/* Recent Listings */}
        {!collapsed && (
          <div className="space-y-1.5">
            <div className="px-1.5 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                <History className="w-3 h-3 text-amber-400" />
                <span>{t('recentListings')}</span>
              </span>
              {recentListings.length > 0 && (
                <button
                  type="button"
                  onClick={onClearRecent}
                  className="text-[10px] text-zinc-500 hover:text-rose-400 transition-colors"
                  title={t('clearHistory')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
            {recentListings.length === 0 ? (
              <div className="px-2.5 py-2 rounded-xl bg-white/[0.02] border border-white/[0.05] text-[10.5px] text-zinc-500">
                {t('noRecentListings')}
              </div>
            ) : (
              <div className="space-y-1">
                {recentListings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenListing?.(item)}
                    className="w-full flex items-center gap-2 p-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-left transition-colors"
                  >
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={`#${item.id}`}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 bg-black/40"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center text-[9px] font-mono text-amber-400 shrink-0">
                        #{item.id}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-mono font-bold text-amber-300 leading-tight">
                        #{item.id}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {item.area || item.priceSale || t('viewDetail')}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quick Scratchpad Note (stretches to bottom) */}
        {!collapsed && (
          <div className="flex-1 flex flex-col gap-1.5 min-h-[200px]">
            <div className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1 shrink-0">
              <StickyNote className="w-3 h-3 text-amber-400" />
              <span>{t('quickNotes')}</span>
            </div>
            <textarea
              value={note}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder={t('quickNotesPlaceholder')}
              className="flex-1 w-full min-h-[180px] p-2.5 rounded-xl bg-[#0B0D12] border border-white/[0.08] text-[11px] text-zinc-200 placeholder-zinc-500 outline-none resize-none leading-relaxed"
            />
          </div>
        )}
      </div>
    </aside>
  );
});

export default RightRail;
