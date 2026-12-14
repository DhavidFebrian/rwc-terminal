import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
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
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { THEMES, DEFAULT_THEME_ID } from '../utils/themes';
import { useLanguage } from '../utils/i18n';
import { useAutoRefresh } from '../utils/useAutoRefresh';
import { schedulesSheetCache } from '../utils/pageCache';

const MONTH_SHEET_NAMES = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
];
const MONTH_LABELS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_LABELS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseScheduleDay(raw, targetYear, targetMonth) {
  const s = String(raw || '').trim();
  if (!s) return null;
  let y, m, d;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]) - 1;
    d = Number(iso[3]);
  } else {
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmy) {
      d = Number(dmy[1]);
      m = Number(dmy[2]) - 1;
      y = Number(dmy[3]);
      if (y < 100) y += 2000;
    } else {
      const dt = new Date(s.replace(/\s*\([^)]*\)\s*$/, ''));
      if (!Number.isNaN(dt.getTime())) {
        y = dt.getFullYear();
        m = dt.getMonth();
        d = dt.getDate();
      }
    }
  }
  if (y === targetYear && m === targetMonth && d >= 1 && d <= 31) return d;
  return null;
}

function formatWibClock(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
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

// Isolated 1-second clock widget (only this tiny node re-renders every second)
const LiveClockWidget = memo(function LiveClockWidget({ collapsed, lang }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (collapsed) {
    return (
      <div
        className="flex flex-col items-center justify-center py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]"
        title={`${formatWibClock(now)} WIB • ${formatLocalizedDate(now, lang)}`}
      >
        <Clock className="w-3.5 h-3.5 text-amber-400 mb-0.5" />
        <span className="text-[9px] font-mono font-bold text-zinc-200">
          {String(now.getHours()).padStart(2, '0')}:{String(now.getMinutes()).padStart(2, '0')}
        </span>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-0.5" style={{ contain: 'content' }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
          <Clock className="w-3 h-3 text-amber-400" /> WIB
        </span>
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
      </div>
      <div className="text-lg font-mono font-extrabold text-white tracking-tight leading-tight tabular-nums">
        {formatWibClock(now)}
      </div>
      <div className="text-[11px] text-zinc-400">{formatLocalizedDate(now, lang)}</div>
    </div>
  );
});

// Compact SFRD Activity Calendar Widget (Blue dot = Active, Orange dot = Done)
const ActivityCalendarWidget = memo(function ActivityCalendarWidget({ lang, onJumpToProduction }) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [schedules, setSchedules] = useState(() => {
    const initSheet = `${MONTH_SHEET_NAMES[today.getMonth()]} ${today.getFullYear()}`;
    return schedulesSheetCache.get(initSheet) || [];
  });
  const [selectedDay, setSelectedDay] = useState(today.getDate());

  const sheetName = `${MONTH_SHEET_NAMES[viewMonth]} ${viewYear}`;

  const fetchCalendarSchedules = useCallback(
    async (force = false) => {
      if (!force) {
        const cached = schedulesSheetCache.get(sheetName);
        if (cached) setSchedules(cached);
      }
      const res = await window.rwcApi?.getSchedules?.({ sheetName, force });
      if (res?.ok) {
        const list = res.schedules || [];
        schedulesSheetCache.set(sheetName, list);
        setSchedules(list);
      }
    },
    [sheetName]
  );

  useEffect(() => {
    fetchCalendarSchedules(false);
  }, [fetchCalendarSchedules]);

  // Auto-refresh calendar dots every 30s & on window focus
  useAutoRefresh(() => fetchCalendarSchedules(true), 30000, true);

  const byDay = React.useMemo(() => {
    const map = {};
    for (const s of schedules) {
      const d = parseScheduleDay(s.tanggal, viewYear, viewMonth);
      if (!d) continue;
      if (!map[d]) map[d] = { active: 0, done: 0, items: [] };
      const isDone = String(s.type || '').toLowerCase().includes('done');
      if (isDone) map[d].done++;
      else map[d].active++;
      map[d].items.push({ ...s, isDone });
    }
    return map;
  }, [schedules, viewYear, viewMonth]);

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const isThisMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const shiftMonth = (delta) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setViewMonth(m);
    setViewYear(y);
    setSelectedDay(null);
  };

  const selectedItems = selectedDay && byDay[selectedDay] ? byDay[selectedDay].items : [];
  const dayHeaders = lang === 'en' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['M', 'S', 'S', 'R', 'K', 'J', 'S'];

  return (
    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
          <CalendarIcon className="w-3 h-3 text-amber-400" />
          <span>{lang === 'en' ? 'Activity Calendar' : 'Kalender Kegiatan'}</span>
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="text-[11px] font-bold text-white text-center">
        {(lang === 'en' ? MONTH_LABELS_EN : MONTH_LABELS_ID)[viewMonth]} {viewYear}
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {dayHeaders.map((dh, idx) => (
          <div key={idx} className="text-[9px] font-bold text-zinc-500 py-0.5">
            {dh}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-6" />;
          const info = byDay[day];
          const isToday = isThisMonth && day === today.getDate();
          const isSelected = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day === selectedDay ? null : day)}
              className={`h-6 rounded-md flex flex-col items-center justify-center relative transition-colors ${
                isSelected
                  ? 'bg-amber-400 text-zinc-950 font-extrabold'
                  : isToday
                  ? 'bg-white/15 text-white font-bold ring-1 ring-amber-400/60'
                  : info
                  ? 'text-zinc-100 hover:bg-white/10 font-semibold'
                  : 'text-zinc-500 hover:bg-white/5'
              }`}
              title={
                info
                  ? `${day} ${MONTH_LABELS_ID[viewMonth]}: ${info.active} aktif, ${info.done} selesai`
                  : undefined
              }
            >
              <span className="text-[10px] leading-none">{day}</span>
              {info && (
                <span className="flex items-center gap-0.5 mt-0.5">
                  {info.active > 0 && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
                  {info.done > 0 && <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-3 pt-0.5 border-t border-white/[0.05] text-[9.5px] text-zinc-400">
        <span className="inline-flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
          <span>{lang === 'en' ? 'Active' : 'Aktif'}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
          <span>{lang === 'en' ? 'Done' : 'Selesai'}</span>
        </span>
      </div>

      {/* Selected Day Schedule Peek */}
      {selectedItems.length > 0 && (
        <div className="pt-1.5 border-t border-white/[0.06] space-y-1 max-h-28 overflow-y-auto">
          {selectedItems.map((it, i) => (
            <button
              key={i}
              type="button"
              onClick={onJumpToProduction}
              className="w-full text-left px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] flex items-center gap-1.5 transition-colors"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${it.isDone ? 'bg-orange-400' : 'bg-sky-400'}`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold text-zinc-100 truncate">
                  {it.jam ? `${it.jam} • ` : ''}
                  {it.lokasi || `#${it.idListing}`}
                </div>
                <div className="text-[9px] text-zinc-400 truncate">
                  {it.type} {it.namaMe ? `• ${it.namaMe}` : ''}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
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
  const [width, setWidth] = useState(() => {
    try {
      const saved = parseInt(localStorage.getItem('rwc_right_rail_width') || '', 10);
      return Number.isFinite(saved) ? Math.min(420, Math.max(210, saved)) : 256;
    } catch {
      return 256;
    }
  });
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef(width);
  widthRef.current = width;

  const [openSections, setOpenSections] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('rwc_right_rail_sections') || '{}');
      return {
        notes: saved.notes !== false,
        themes: saved.themes !== false,
        actions: saved.actions !== false,
        recent: saved.recent !== false,
      };
    } catch {
      return { notes: true, themes: true, actions: true, recent: true };
    }
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('rwc_right_rail_sections', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const startResize = (e) => {
    if (collapsed) return;
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startW = widthRef.current;

    const onMove = (ev) => {
      // Dragging left increases right-rail width; dragging right decreases it
      const next = Math.min(420, Math.max(210, startW + (startX - ev.clientX)));
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      try {
        localStorage.setItem('rwc_right_rail_width', String(widthRef.current));
      } catch {}
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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
      style={{ width: collapsed ? 56 : width }}
      className={`rwc-right-rail relative bg-[#0E1118] border-l border-white/[0.06] flex flex-col justify-between shrink-0 ${
        resizing ? 'select-none' : 'transition-[width] duration-150'
      }`}
    >
      {/* Left-Edge Drag Resize Handle */}
      {!collapsed && (
        <div
          onMouseDown={startResize}
          onDoubleClick={() => {
            setWidth(256);
            try {
              localStorage.setItem('rwc_right_rail_width', '256');
            } catch {}
          }}
          title="Seret untuk mengubah lebar Panel Kanan (klik 2x untuk reset)"
          className={`absolute top-0 left-0 bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            resizing ? 'bg-amber-400/70' : 'hover:bg-amber-400/40'
          }`}
        />
      )}

      <div className="flex-1 overflow-y-auto smooth-scroll p-2.5 flex flex-col gap-3">
        {/* Header + Collapse Button */}
        <div className="flex items-center justify-between px-1.5 pb-2 border-b border-white/[0.05] shrink-0">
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

        {/* SFRD Activity Calendar (Blue = Active, Orange = Done) */}
        {!collapsed && (
          <ActivityCalendarWidget
            lang={lang}
            onJumpToProduction={() => onSelectTab?.('production')}
          />
        )}

        {/* Quick Notes / Catatan Cepat (Placed right below Calendar, Expandable/Collapsible) */}
        {!collapsed && (
          <div className={`flex flex-col gap-1.5 ${openSections.notes ? 'min-h-[160px] flex-1' : ''}`}>
            <button
              type="button"
              onClick={() => toggleSection('notes')}
              className="w-full px-1.5 py-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-200 transition-colors shrink-0"
            >
              <span className="flex items-center gap-1">
                <StickyNote className="w-3 h-3 text-amber-400" />
                <span>{t('quickNotes')}</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${openSections.notes ? '' : '-rotate-90'}`}
              />
            </button>
            {openSections.notes && (
              <textarea
                value={note}
                onChange={(e) => handleNoteChange(e.target.value)}
                placeholder={t('quickNotesPlaceholder')}
                className="flex-1 w-full min-h-[140px] p-2.5 rounded-xl bg-[#0B0D12] border border-white/[0.08] text-[11px] text-zinc-200 placeholder-zinc-500 outline-none resize-y leading-relaxed"
              />
            )}
          </div>
        )}

        {/* Quick 5-Theme Switcher (Expandable/Collapsible) */}
        <div className="space-y-1.5 shrink-0">
          {!collapsed && (
            <button
              type="button"
              onClick={() => toggleSection('themes')}
              className="w-full px-1.5 py-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-200 transition-colors"
            >
              <span className="flex items-center gap-1">
                <Palette className="w-3 h-3 text-amber-400" />
                <span>{t('quickThemeSwitch')}</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${openSections.themes ? '' : '-rotate-90'}`}
              />
            </button>
          )}
          {(collapsed || openSections.themes) && (
            <div className={collapsed ? 'flex flex-col items-center gap-1.5' : 'grid grid-cols-5 gap-1.5 px-1'}>
              {THEMES.map((tItem) => {
                const active = activeThemeId === tItem.id;
                return (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => onSelectTheme?.(tItem)}
                    title={`${tItem.name} (${tItem.badge})`}
                    className={`relative rounded-full transition-transform ${
                      collapsed ? 'w-7 h-7' : 'h-8 w-full'
                    } flex items-center justify-center ${
                      active ? 'ring-2 ring-amber-400 scale-105' : 'opacity-75 hover:opacity-100 hover:scale-105'
                    }`}
                    style={{
                      background: tItem.preview.canvas,
                      border: `1.5px solid ${tItem.preview.border}`,
                    }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shadow-sm"
                      style={{ background: tItem.preview.accent }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Actions (Expandable/Collapsible) */}
        <div className="space-y-1 shrink-0">
          {!collapsed && (
            <button
              type="button"
              onClick={() => toggleSection('actions')}
              className="w-full px-1.5 py-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-200 transition-colors"
            >
              <span>{t('quickActions')}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${openSections.actions ? '' : '-rotate-90'}`}
              />
            </button>
          )}
          {(collapsed || openSections.actions) && (
            <div className="space-y-1">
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
          )}
        </div>

        {/* Recent Listings (Expandable/Collapsible) */}
        {!collapsed && (
          <div className="space-y-1.5 shrink-0">
            <div className="px-1.5 py-0.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => toggleSection('recent')}
                className="flex-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-200 transition-colors text-left"
              >
                <History className="w-3 h-3 text-amber-400" />
                <span>{t('recentListings')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 ml-auto transition-transform ${openSections.recent ? '' : '-rotate-90'}`}
                />
              </button>
              {recentListings.length > 0 && openSections.recent && (
                <button
                  type="button"
                  onClick={onClearRecent}
                  className="ml-1.5 text-[10px] text-zinc-500 hover:text-rose-400 transition-colors"
                  title={t('clearHistory')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
            {openSections.recent &&
              (recentListings.length === 0 ? (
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
              ))}
          </div>
        )}
      </div>
    </aside>
  );
});

export default RightRail;
