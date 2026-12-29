import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import {
  LayoutGrid,
  Film,
  CalendarClock,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  User,
  Play,
  ExternalLink,
  RefreshCw,
  Loader2,
  X,
  Save,
  Trash2,
  Search,
  Instagram,
  Sparkles,
  Pencil,
} from 'lucide-react';
import { formatIndoDate } from '../utils/months';
import { getCardThumbUrl, fetchPortalCardsInChunks } from '../utils/pageCache';

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function isPostedIg(val) {
  if (val === true) return true;
  const v = String(val || '').trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === 'ya' || v === 'posted' || v === 'done' || v === '✓' || v === '✔' || v === 'v' || v === '1';
}

const BULAN_INDEX_MAP = {
  januari: 0, jan: 0,
  februari: 1, feb: 1,
  maret: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4, may: 4,
  juni: 5, jun: 5,
  juli: 6, jul: 6,
  agustus: 7, agu: 7, aug: 7,
  september: 8, sep: 8,
  oktober: 9, okt: 9, oct: 9,
  november: 10, nov: 10,
  desember: 11, des: 11, dec: 11,
};

function parseJadwalDate(raw) {
  const str = String(raw || '').trim();
  if (!str || str === '-' || str.toLowerCase().includes('belum')) {
    return { sortKey: '0000-00-00', iso: '', label: 'Belum Dijadwalkan', hasDate: false };
  }
  let dt = null;
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  } else {
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmyMatch) {
      let y = Number(dmyMatch[3]);
      if (y < 100) y += 2000;
      dt = new Date(y, Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
    } else {
      // Indonesian date text e.g. "Senin, 05 Oktober 2026" or "5 Okt 2026"
      const indoMatch = str.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
      if (indoMatch && BULAN_INDEX_MAP[indoMatch[2].toLowerCase()] !== undefined) {
        dt = new Date(Number(indoMatch[3]), BULAN_INDEX_MAP[indoMatch[2].toLowerCase()], Number(indoMatch[1]));
      } else {
        const cleaned = str.replace(/\s*\([^)]*\)\s*$/, '');
        const parsed = new Date(cleaned);
        if (!Number.isNaN(parsed.getTime())) dt = parsed;
      }
    }
  }
  if (!dt || Number.isNaN(dt.getTime())) {
    return { sortKey: `0001-${str}`, iso: '', label: str, hasDate: false };
  }
  const y = dt.getFullYear();
  const m = dt.getMonth();
  const d = dt.getDate();
  const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const label = `${HARI_ID[dt.getDay()]}, ${d} ${BULAN_ID[m]} ${y}`;
  return { sortKey: iso, iso, label, hasDate: true };
}

function groupByJadwal(items = [], direction = 'desc') {
  const map = new Map();
  for (const item of items) {
    const parsed = parseJadwalDate(item.jadwalPosting);
    if (!map.has(parsed.sortKey)) {
      map.set(parsed.sortKey, {
        sortKey: parsed.sortKey,
        label: parsed.label,
        hasDate: parsed.hasDate,
        items: [],
      });
    }
    map.get(parsed.sortKey).items.push(item);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.hasDate && !b.hasDate) return -1;
    if (!a.hasDate && b.hasDate) return 1;
    return direction === 'asc'
      ? a.sortKey.localeCompare(b.sortKey)
      : b.sortKey.localeCompare(a.sortKey);
  });
}

const PublishFeedCard = memo(function PublishFeedCard({
  item,
  portal,
  busyIg,
  busySched,
  onOpenDetail,
  onEditSchedule,
  onTogglePosted,
}) {
  const posted = isPostedIg(item.postingIg);
  const cleanId = String(item.idListing || '').replace(/\D/g, '');
  const isHot = Boolean(portal?.isHotListing) || String(item.keterangan || '').toUpperCase().includes('HOT');
  const jadwalInfo = parseJadwalDate(item.jadwalPosting);
  const isEdited = Boolean(item.meHighlighted);

  return (
    <div
      onClick={() =>
        cleanId &&
        onOpenDetail?.({
          id: cleanId,
          thumbnail: portal?.thumbnail || '',
          agent: portal?.agent || item.namaMe,
          area: portal?.area || '',
          kt: portal?.kt || '',
          km: portal?.km || '',
          ownership: portal?.ownership || '',
          priceSale: portal?.priceSale || '',
          priceRent: portal?.priceRent || '',
          propertyTypes: portal?.propertyTypes || ['IG'],
          isHotListing: isHot,
        })
      }
      onMouseEnter={() => cleanId && window.rwcApi?.prefetchDetail?.(cleanId)}
      className={`listing-card-perf surface-card group rounded-2xl border overflow-hidden transition-colors flex flex-col ${
        cleanId ? 'cursor-pointer' : ''
      } ${
        posted
          ? 'border-emerald-500/40 hover:border-emerald-400/70'
          : 'border-white/[0.08] hover:border-amber-400/50'
      }`}
    >
      <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
        {portal?.thumbnail ? (
          <img
            src={getCardThumbUrl(portal.thumbnail, portal._thumbRev)}
            alt={`Listing ${cleanId}`}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1.5">
            <Instagram className="w-7 h-7 opacity-40" />
            <span>#{cleanId || '-'}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/72 to-transparent pointer-events-none" />

        {/* Top Left: ID + HOT + Publish Status */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 z-10 max-w-[65%] pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-black/80 text-xs font-mono font-bold text-amber-300 border border-white/10">
            #{cleanId || '-'}
          </span>
          {isHot && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
              <Flame className="w-2.5 h-2.5 fill-white" /> HOT
            </span>
          )}
        </div>

        {/* Top Right: Published / Unpublished badge */}
        <div className="absolute top-2.5 right-2.5 z-10 pointer-events-none">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
              posted
                ? 'bg-emerald-500 text-zinc-950'
                : 'bg-orange-500 text-white'
            }`}
          >
            {posted ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            <span>{posted ? 'Published' : 'Unpublished'}</span>
          </span>
        </div>

        {/* Bottom Overlay: Info + Edit Jadwal & Sudah Posted buttons */}
        <div className="absolute inset-x-0 bottom-0 p-3 z-10 space-y-2">
          {/* Edit Status & Jadwal Badge */}
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-none">
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                isEdited
                  ? 'bg-[#2563EB] text-white border-blue-400/50'
                  : 'bg-white text-zinc-950 border-zinc-200'
              }`}
            >
              {isEdited ? '✓ Sudah Edit' : 'Belum Edit'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-black/75 text-amber-300 text-[10px] font-semibold border border-amber-400/25">
              📅 {jadwalInfo.label}
            </span>
          </div>

          <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
            {portal?.priceSale && (
              <div className="text-sm font-extrabold text-white leading-tight">{portal.priceSale}</div>
            )}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-zinc-200">
              <span className="inline-flex items-center gap-1 capitalize font-semibold">
                <User className="w-3 h-3 text-amber-400" /> {item.namaMe || portal?.agent || '-'}
              </span>
              {portal?.area && <span className="text-zinc-300 truncate">{portal.area}</span>}
            </div>
            {item.catatan && (
              <div className="text-[10px] text-zinc-300 line-clamp-1 italic">{item.catatan}</div>
            )}
          </div>

          {/* Action Buttons: Edit Jadwal & Sudah Posted */}
          <div
            className="pt-2 border-t border-white/15 grid grid-cols-2 gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onEditSchedule(item)}
              disabled={busySched}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white/12 hover:bg-amber-400 hover:text-zinc-950 text-white border border-white/15 text-[10px] font-bold transition-colors"
            >
              {busySched ? <Loader2 className="w-3 h-3 animate-spin" /> : <Pencil className="w-3 h-3" />}
              <span>Edit Jadwal</span>
            </button>
            <button
              type="button"
              onClick={() => onTogglePosted(item)}
              disabled={busyIg}
              className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors ${
                posted
                  ? 'bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400'
                  : 'bg-emerald-500/20 hover:bg-emerald-500 hover:text-zinc-950 text-emerald-200 border-emerald-400/35'
              }`}
            >
              {busyIg ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              <span>{posted ? 'Sudah Posted' : 'Tandai Posted'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

const PublishReelCard = memo(function PublishReelCard({
  reel,
  portal,
  busyToggle,
  onOpenDetail,
  onTogglePosted,
}) {
  const cleanId = String(reel.idListing || '').replace(/\D/g, '');
  const posted = Boolean(reel.postingIg);
  const jadwalInfo = parseJadwalDate(reel.jadwalPosting);
  const thumb = portal?.thumbnail ? getCardThumbUrl(portal.thumbnail, portal._thumbRev) : reel.thumbnailUrl || '';

  return (
    <div
      onClick={() =>
        cleanId &&
        onOpenDetail?.({
          id: cleanId,
          thumbnail: portal?.thumbnail || reel.thumbnailUrl || '',
          agent: portal?.agent || reel.namaMe,
          area: portal?.area || '',
          priceSale: portal?.priceSale || '',
          priceRent: portal?.priceRent || '',
          propertyTypes: portal?.propertyTypes || ['REELS'],
          isHotListing: Boolean(portal?.isHotListing),
        })
      }
      className={`listing-card-perf surface-card group rounded-2xl border overflow-hidden transition-colors flex flex-col ${
        cleanId ? 'cursor-pointer' : ''
      } ${
        posted
          ? 'border-emerald-500/40 hover:border-emerald-400/70'
          : 'border-white/[0.08] hover:border-pink-400/50'
      }`}
    >
      <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
        {thumb ? (
          <img src={thumb} alt={`Reel ${cleanId}`} loading="lazy" decoding="async" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1.5">
            <Film className="w-8 h-8 opacity-40" />
            <span>#{cleanId || reel.no}</span>
          </div>
        )}

        {/* Center Play Indicator */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-11 h-11 rounded-full bg-black/65 border border-white/25 flex items-center justify-center shadow-xl">
            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

        {/* Top Left: Published / Unpublished */}
        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
              posted ? 'bg-emerald-500 text-zinc-950' : 'bg-orange-500 text-white'
            }`}
          >
            {posted ? 'Published' : 'Unpublished'}
          </span>
        </div>

        {/* Top Right: REELS Badge */}
        <div className="absolute top-2.5 right-2.5 z-10 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-pink-600 text-white text-[10px] font-black tracking-wider">
            REELS
          </span>
        </div>

        {/* Bottom Info + Actions (Drive + Posting IG Checkbox Toggle) */}
        <div className="absolute inset-x-0 bottom-0 p-3 z-10 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded-md bg-black/80 text-amber-300 font-mono text-[11px] font-bold border border-white/10">
              #{reel.no} • ID {cleanId || '-'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-black/75 text-sky-300 text-[10px] font-semibold border border-sky-400/25">
              📅 {jadwalInfo.label}
            </span>
          </div>

          <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
            <div className="text-xs font-bold text-white capitalize flex items-center gap-1">
              <User className="w-3 h-3 text-amber-400" />
              <span className="truncate">{reel.namaMe || portal?.agent || 'Nama ME belum diisi'}</span>
            </div>
            {reel.catatan && (
              <div className="text-[10px] text-zinc-300 line-clamp-2 italic">{reel.catatan}</div>
            )}
          </div>

          <div
            className={`pt-2 border-t border-white/15 grid gap-1.5 ${reel.driveLink ? 'grid-cols-2' : 'grid-cols-1'}`}
            onClick={(e) => e.stopPropagation()}
          >
            {reel.driveLink && (
              <button
                type="button"
                onClick={() => window.rwcApi?.openExternal?.(reel.driveLink)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-pink-500/25 hover:bg-pink-500 text-pink-200 hover:text-white border border-pink-400/35 text-[10px] font-bold transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Video Drive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onTogglePosted?.(reel)}
              disabled={busyToggle}
              className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors ${
                posted
                  ? 'bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400'
                  : 'bg-emerald-500/20 hover:bg-emerald-500 hover:text-zinc-950 text-emerald-200 border-emerald-400/35'
              }`}
              title="Ceklis / batal ceklis kolom Posting IG di spreadsheet Reels"
            >
              {busyToggle ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              <span>{posted ? 'Sudah Posted' : 'Tandai Posted'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default function PublishDeskView({
  sheetName,
  listings = [],
  portalMap = {},
  onPortalMapMerge,
  busyKey = '',
  onOpenListingDetail,
  onToggleIg,
  onUpdateScheduleDate,
  addToast,
}) {
  const [publishMode, setPublishMode] = useState('feeds'); // 'feeds' | 'reels' | 'scheduling'
  const [feedsSubTab, setFeedsSubTab] = useState('unpublished'); // 'unpublished' | 'published'
  const [reelsSubTab, setReelsSubTab] = useState('unpublished'); // 'unpublished' | 'published'
  const [schedSubTab, setSchedSubTab] = useState('unscheduled'); // 'unscheduled' | 'scheduled'
  const [search, setSearch] = useState('');

  // Reels state
  const [reels, setReels] = useState([]);
  const [loadingReels, setLoadingReels] = useState(false);
  const [busyReelRow, setBusyReelRow] = useState(null);

  // Edit Jadwal modal state
  const [editScheduleItem, setEditScheduleItem] = useState(null);
  const [editScheduleDate, setEditScheduleDate] = useState('');

  const handleToggleReelPosted = useCallback(
    async (reel) => {
      const nextVal = !reel.postingIg;
      // 0ms optimistic update
      setReels((prev) => prev.map((r) => (r.row === reel.row ? { ...r, postingIg: nextVal } : r)));
      setBusyReelRow(reel.row);
      const res = await window.rwcApi?.mutateWeeklyMeeting?.({
        action: 'update_weekly_meeting_posting_ig',
        sheetName: 'REELS',
        date: '',
        row: reel.row,
        colIndex: 3, // Col C = ID Listing, Col E (3+2) = Posting IG checkbox, Col F (3+3) = Jadwal Posting
        postingIg: nextVal,
      });
      setBusyReelRow(null);
      if (res?.ok) {
        addToast?.({
          type: 'success',
          title: nextVal ? 'Reels Ditandai Posted' : 'Status Reels Dibatalkan',
          message: `Reels #${reel.idListing || reel.no} tersinkron ke spreadsheet.`,
        });
      } else {
        // Revert optimistic update on failure
        setReels((prev) => prev.map((r) => (r.row === reel.row ? { ...r, postingIg: !nextVal } : r)));
        addToast?.({
          type: 'error',
          title: 'Gagal Update Posting IG Reels',
          message: res?.error || 'Gagal menulis ke spreadsheet Reels.',
        });
      }
    },
    [addToast]
  );

  const loadReels = useCallback(
    async (force = false) => {
      setLoadingReels(true);
      const res = await window.rwcApi?.getReels?.(force);
      setLoadingReels(false);
      if (res?.ok) {
        setReels(res.reels || []);
      } else if (res?.error) {
        addToast?.({ type: 'error', title: 'Gagal Memuat Reels', message: res.error });
      }
    },
    [addToast]
  );

  useEffect(() => {
    if (publishMode === 'reels' && reels.length === 0) {
      loadReels(false);
    }
  }, [publishMode, reels.length, loadReels]);

  // Hydrate portal thumbnails for Reels IDs
  useEffect(() => {
    if (publishMode !== 'reels' || reels.length === 0) return;
    let cancelled = false;
    const ids = reels.map((r) => String(r.idListing || '').replace(/\D/g, '')).filter(Boolean);
    if (ids.length === 0) return;
    fetchPortalCardsInChunks(
      ids,
      (chunkListings) => {
        onPortalMapMerge?.(chunkListings);
      },
      () => cancelled
    );
    return () => {
      cancelled = true;
    };
  }, [publishMode, reels, onPortalMapMerge]);

  // IG listings from selected month (matching SFRD PublishScreen: keterangan === 'IG')
  const igMonthListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((item) => {
      if (String(item.keterangan || '').trim().toLowerCase() !== 'ig') return false;
      if (!q) return true;
      const fmtDate = parseJadwalDate(item.jadwalPosting).label;
      return `${item.idListing} ${item.namaMe} ${item.catatan} ${fmtDate}`.toLowerCase().includes(q);
    });
  }, [listings, search]);

  // Feeds tab lists (Unpublished = Ascending terdahulu->terkini; Published = Descending terkini->terdahulu)
  const feedsUnpublished = useMemo(
    () => igMonthListings.filter((item) => !isPostedIg(item.postingIg)),
    [igMonthListings]
  );
  const feedsPublished = useMemo(
    () => igMonthListings.filter((item) => isPostedIg(item.postingIg)),
    [igMonthListings]
  );
  const feedsUnpublishedGroups = useMemo(() => groupByJadwal(feedsUnpublished, 'asc'), [feedsUnpublished]);
  const feedsPublishedGroups = useMemo(() => groupByJadwal(feedsPublished, 'desc'), [feedsPublished]);

  // Reels tab lists (flat cards without date dividers; Unpublished = Ascending, Published = Descending)
  const filteredReels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reels;
    return reels.filter((r) => `${r.idListing} ${r.namaMe} ${r.catatan} ${r.jadwalPosting}`.toLowerCase().includes(q));
  }, [reels, search]);

  const sortReelsByDate = useCallback((list, direction) => {
    return [...list].sort((a, b) => {
      const pa = parseJadwalDate(a.jadwalPosting);
      const pb = parseJadwalDate(b.jadwalPosting);
      if (pa.hasDate && !pb.hasDate) return -1;
      if (!pa.hasDate && pb.hasDate) return 1;
      const cmp = direction === 'asc' ? pa.sortKey.localeCompare(pb.sortKey) : pb.sortKey.localeCompare(pa.sortKey);
      return cmp !== 0 ? cmp : (a.no || 0) - (b.no || 0);
    });
  }, []);

  const reelsUnpublished = useMemo(
    () => sortReelsByDate(filteredReels.filter((r) => !r.postingIg), 'asc'),
    [filteredReels, sortReelsByDate]
  );
  const reelsPublished = useMemo(
    () => sortReelsByDate(filteredReels.filter((r) => Boolean(r.postingIg)), 'desc'),
    [filteredReels, sortReelsByDate]
  );

  // Scheduling tab lists (exact SFRD SchedulingScreenContent logic)
  const schedUnscheduled = useMemo(
    () =>
      igMonthListings.filter((item) => {
        const parsed = parseJadwalDate(item.jadwalPosting);
        return !parsed.hasDate && !isPostedIg(item.postingIg);
      }),
    [igMonthListings]
  );
  const schedScheduled = useMemo(
    () => igMonthListings.filter((item) => parseJadwalDate(item.jadwalPosting).hasDate),
    [igMonthListings]
  );
  const schedScheduledGroups = useMemo(() => groupByJadwal(schedScheduled, 'desc'), [schedScheduled]);

  const openEditScheduleModal = useCallback((item) => {
    const parsed = parseJadwalDate(item.jadwalPosting);
    setEditScheduleDate(parsed.iso || '');
    setEditScheduleItem(item);
  }, []);

  const handleConfirmScheduleDate = async (e) => {
    e.preventDefault();
    if (!editScheduleItem) return;
    const target = editScheduleItem;
    const nextDate = editScheduleDate || '-';
    setEditScheduleItem(null);
    await onUpdateScheduleDate?.(target, nextDate);
  };

  const handleClearScheduleDate = async () => {
    if (!editScheduleItem) return;
    const target = editScheduleItem;
    setEditScheduleItem(null);
    await onUpdateScheduleDate?.(target, '-');
  };

  const renderDateSectionHeader = (group) => (
    <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600/35 via-indigo-600/25 to-transparent border border-blue-400/25">
      <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span className="text-xs font-extrabold text-white tracking-wide">{group.label}</span>
      <span className="px-2 py-0.5 rounded-full bg-black/50 text-[10px] font-bold text-amber-300 border border-amber-400/25">
        {group.items.length} konten
      </span>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* SFRD Publish Desk Header: 3 Primary Tabs (Feeds, Reels, Scheduling) + Search */}
      <div className="p-3 rounded-2xl bg-[#10131C] border border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'feeds', label: 'Feeds', count: igMonthListings.length, icon: LayoutGrid },
            { id: 'reels', label: 'Reels', count: reels.length, icon: Film },
            { id: 'scheduling', label: 'Scheduling', count: schedScheduled.length, icon: CalendarClock },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = publishMode === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setPublishMode(tabItem.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-amber-400 text-zinc-950 border-amber-300 shadow-md shadow-amber-500/15'
                    : 'bg-white/[0.04] text-zinc-300 hover:text-white border-white/[0.07]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tabItem.label}</span>
                {tabItem.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                      active ? 'bg-black/20 text-zinc-950' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {tabItem.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, ME, catatan..."
              className="w-48 sm:w-56 h-8 pl-8 pr-7 rounded-xl bg-[#080A0F] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {publishMode === 'reels' && (
            <button
              type="button"
              onClick={() => loadReels(true)}
              disabled={loadingReels}
              className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/10"
              title="Refresh Reels"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReels ? 'animate-spin text-amber-400' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: FEEDS (Unpublished / Published with Date Dividers) */}
      {publishMode === 'feeds' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFeedsSubTab('unpublished')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  feedsSubTab === 'unpublished'
                    ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Unpublished ({feedsUnpublished.length})
              </button>
              <button
                type="button"
                onClick={() => setFeedsSubTab('published')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  feedsSubTab === 'published'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Published ({feedsPublished.length})
              </button>
            </div>
            <span className="text-[11px] text-zinc-500">
              Feeds · Instagram · <strong className="text-zinc-300">{sheetName}</strong>
            </span>
          </div>

          {(() => {
            const groups = feedsSubTab === 'unpublished' ? feedsUnpublishedGroups : feedsPublishedGroups;
            if (groups.length === 0) {
              return (
                <div className="py-16 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
                  {feedsSubTab === 'unpublished'
                    ? 'Semua konten Feeds IG bulan ini sudah diposting!'
                    : 'Belum ada konten Feeds IG yang ditandai Published.'}
                </div>
              );
            }
            return (
              <div className="space-y-6">
                {groups.map((group) => (
                  <div key={group.sortKey} className="space-y-3">
                    {renderDateSectionHeader(group)}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {group.items.map((item, idx) => {
                        const cleanId = String(item.idListing || '').replace(/\D/g, '');
                        return (
                          <PublishFeedCard
                            key={`feed-${item.row || item.no}-${item.colIndex}-${idx}`}
                            item={item}
                            portal={cleanId ? portalMap[cleanId] : null}
                            busyIg={busyKey === `ig-${item.row || item.no}-${item.colIndex}`}
                            busySched={busyKey === `sched-${item.row || item.no}-${item.colIndex}`}
                            onOpenDetail={onOpenListingDetail}
                            onEditSchedule={openEditScheduleModal}
                            onTogglePosted={onToggleIg}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: REELS (Unpublished / Published from Google Sheets gid=506914265 with Date Dividers) */}
      {publishMode === 'reels' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReelsSubTab('unpublished')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  reelsSubTab === 'unpublished'
                    ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Unpublished ({reelsUnpublished.length})
              </button>
              <button
                type="button"
                onClick={() => setReelsSubTab('published')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  reelsSubTab === 'published'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Published ({reelsPublished.length})
              </button>
            </div>
            <span className="text-[11px] text-zinc-500">Reels · Video Google Drive</span>
          </div>

          {loadingReels && reels.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2.5 text-zinc-400">
              <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
              <span className="text-xs">Memuat daftar video Reels dari Google Sheets...</span>
            </div>
          ) : (() => {
            const list = reelsSubTab === 'unpublished' ? reelsUnpublished : reelsPublished;
            if (list.length === 0) {
              return (
                <div className="py-16 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
                  {reelsSubTab === 'unpublished' ? 'Tidak ada Reels unpublished.' : 'Belum ada Reels published.'}
                </div>
              );
            }
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {list.map((reel) => {
                  const cleanId = String(reel.idListing || '').replace(/\D/g, '');
                  return (
                    <PublishReelCard
                      key={`reel-${reel.row}-${reel.idListing}`}
                      reel={reel}
                      portal={cleanId ? portalMap[cleanId] : null}
                      busyToggle={busyReelRow === reel.row}
                      onOpenDetail={onOpenListingDetail}
                      onTogglePosted={handleToggleReelPosted}
                    />
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: SCHEDULING (Unscheduled / Scheduled with Date Dividers + Edit Jadwal & Sudah Posted) */}
      {publishMode === 'scheduling' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSchedSubTab('unscheduled')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  schedSubTab === 'unscheduled'
                    ? 'bg-amber-400 text-zinc-950 border-amber-300'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Unscheduled ({schedUnscheduled.length})
              </button>
              <button
                type="button"
                onClick={() => setSchedSubTab('scheduled')}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  schedSubTab === 'scheduled'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Scheduled ({schedScheduled.length})
              </button>
            </div>
            <span className="text-[11px] text-zinc-500">
              Scheduling · <strong className="text-zinc-300">{sheetName}</strong>
            </span>
          </div>

          {schedSubTab === 'unscheduled' ? (
            schedUnscheduled.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
                Semua listing IG bulan ini sudah memiliki jadwal posting!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {schedUnscheduled.map((item, idx) => {
                  const cleanId = String(item.idListing || '').replace(/\D/g, '');
                  return (
                    <PublishFeedCard
                      key={`unsched-${item.row || item.no}-${item.colIndex}-${idx}`}
                      item={item}
                      portal={cleanId ? portalMap[cleanId] : null}
                      busyIg={busyKey === `ig-${item.row || item.no}-${item.colIndex}`}
                      busySched={busyKey === `sched-${item.row || item.no}-${item.colIndex}`}
                      onOpenDetail={onOpenListingDetail}
                      onEditSchedule={openEditScheduleModal}
                      onTogglePosted={onToggleIg}
                    />
                  );
                })}
              </div>
            )
          ) : schedScheduledGroups.length === 0 ? (
            <div className="py-16 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
              Belum ada postingan IG yang terjadwal pada bulan ini.
            </div>
          ) : (
            <div className="space-y-6">
              {schedScheduledGroups.map((group) => (
                <div key={`sched-grp-${group.sortKey}`} className="space-y-3">
                  {renderDateSectionHeader(group)}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {group.items.map((item, idx) => {
                      const cleanId = String(item.idListing || '').replace(/\D/g, '');
                      return (
                        <PublishFeedCard
                          key={`sched-${item.row || item.no}-${item.colIndex}-${idx}`}
                          item={item}
                          portal={cleanId ? portalMap[cleanId] : null}
                          busyIg={busyKey === `ig-${item.row || item.no}-${item.colIndex}`}
                          busySched={busyKey === `sched-${item.row || item.no}-${item.colIndex}`}
                          onOpenDetail={onOpenListingDetail}
                          onEditSchedule={openEditScheduleModal}
                          onTogglePosted={onToggleIg}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Jadwal Posting Modal */}
      {editScheduleItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setEditScheduleItem(null)}
        >
          <form
            onSubmit={handleConfirmScheduleDate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#12151E] border border-white/12 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span>Edit Jadwal Posting IG</span>
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Listing #{editScheduleItem.idListing} • {editScheduleItem.namaMe}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditScheduleItem(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-zinc-400 font-medium mb-1.5">Pilih Tanggal Posting IG</label>
                <input
                  type="date"
                  value={editScheduleDate}
                  onChange={(e) => setEditScheduleDate(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#0B0D12] border border-white/15 text-sm text-white outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={handleClearScheduleDate}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Jadwal</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditScheduleItem(null)}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 text-xs font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan Jadwal</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
