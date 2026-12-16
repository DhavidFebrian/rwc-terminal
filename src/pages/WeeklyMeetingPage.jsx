import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import {
  ClipboardList,
  Calendar,
  Plus,
  RefreshCw,
  Search,
  Wand2,
  Pencil,
  Trash2,
  Star,
  Instagram,
  CheckCircle2,
  Clock,
  Loader2,
  X,
  Save,
  DownloadCloud,
  UploadCloud,
  ExternalLink,
  MapPin,
  User,
  BedDouble,
  Bath,
  Flame,
} from 'lucide-react';
import { getMonthOptions, getCurrentSheetName, formatIndoDate } from '../utils/months';
import { useAutoRefresh } from '../utils/useAutoRefresh';
import {
  portalCardCache,
  meetingSheetCache,
  seedPortalCards,
  getPortalSnapshot,
} from '../utils/pageCache';

const KETERANGAN_PRESETS = [
  { value: 'HOT PROPERTY', color: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  { value: 'IG', color: 'bg-pink-500/20 text-pink-300 border-pink-500/30' },
  { value: 'FOTO ULANG', color: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  { value: 'VIDEO / REELS', color: 'bg-violet-500/20 text-violet-300 border-violet-500/30' },
];

const QUICK_NOTES = ['ratio', 'perspective', 'remove object', 'retouch', 'drone'];

const MONTH_NAME_MAP = {
  JANUARI: 0,
  FEBRUARI: 1,
  MARET: 2,
  APRIL: 3,
  MEI: 4,
  JUNI: 5,
  JULI: 6,
  AGUSTUS: 7,
  SEPTEMBER: 8,
  OKTOBER: 9,
  NOVEMBER: 10,
  DESEMBER: 11,
};

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getMonthTuesdays(sheetName) {
  const parts = String(sheetName || '').trim().toUpperCase().split(/\s+/);
  const monthIdx = MONTH_NAME_MAP[parts[0]];
  const year = parseInt(parts[1], 10) || new Date().getFullYear();
  if (monthIdx === undefined) return [];
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const out = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIdx, d);
    if (dt.getDay() === 2) {
      out.push(`${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }
  return out;
}

function getKeteranganBadgeClass(ket = '') {
  const k = ket.toUpperCase();
  if (k.includes('HOT')) return 'bg-orange-500/25 text-orange-300 border-orange-500/40';
  if (k === 'IG' || k.includes('IG')) return 'bg-blue-500/25 text-blue-300 border-blue-500/40';
  if (k.includes('FOTO') || k.includes('RESHOOT') || k.includes('RE-SHOOT'))
    return 'bg-rose-500/25 text-rose-300 border-rose-500/40';
  if (k.includes('VIDEO') || k.includes('REELS')) return 'bg-violet-500/20 text-violet-300 border-violet-500/30';
  return 'bg-white/[0.08] text-zinc-300 border-white/10';
}

function getKeteranganOutlineClass(ket = '') {
  const k = String(ket || '').trim().toUpperCase();
  if (k === 'IG') return 'border-2 border-blue-500 ring-1 ring-blue-500/35 hover:border-blue-400';
  if (k.includes('HOT')) return 'border-2 border-orange-500 ring-1 ring-orange-500/35 hover:border-orange-400';
  if (k.includes('FOTO ULANG') || k.includes('RESHOOT') || k.includes('RE-SHOOT'))
    return 'border-2 border-rose-500 ring-1 ring-rose-500/35 hover:border-rose-400';
  return 'border border-white/[0.08] hover:border-amber-400/45';
}

function isPostedIg(val) {
  const v = String(val || '').trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === 'ya' || v === 'posted' || v === 'done' || v === '✓' || v === 'v' || v === '1';
}

const MeetingCard = memo(function MeetingCard({
  item,
  portal,
  busyIg,
  onOpenDetail,
  onToggleIg,
  onToggleHighlight,
  onEdit,
  onDelete,
  onDownload,
  onUpload,
  onMockup,
}) {
  const posted = isPostedIg(item.postingIg);
  const cleanId = String(item.idListing || '').replace(/\D/g, '');
  const isHot = Boolean(portal?.isHotListing) || String(item.keterangan || '').toUpperCase().includes('HOT');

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
          propertyTypes: portal?.propertyTypes || (item.keterangan ? [item.keterangan] : []),
          isHotListing: isHot,
        })
      }
      onMouseEnter={() => cleanId && window.rwcApi?.prefetchDetail?.(cleanId)}
      className={`listing-card-perf surface-card group rounded-2xl overflow-hidden transition-colors ${
        cleanId ? 'cursor-pointer' : ''
      } ${getKeteranganOutlineClass(item.keterangan)}`}
    >
      <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
        {portal?.thumbnail ? (
          <img
            src={portal.thumbnail}
            alt={`Listing ${cleanId}`}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1">
            <ClipboardList className="w-7 h-7 opacity-40" />
            <span>#{item.idListing || '-'}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

        {/* Top Left: ID + HOT + Status IG */}
        <div
          className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 z-10 max-w-[65%]"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="px-2 py-0.5 rounded-md bg-black/80 text-xs font-mono font-bold text-amber-300 border border-white/10">
            #{item.idListing || '-'}
          </span>
          {isHot && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
              <Flame className="w-2.5 h-2.5 fill-white" /> HOT
            </span>
          )}
          <button
            onClick={() => onToggleIg(item)}
            disabled={busyIg}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
              posted
                ? 'bg-emerald-500/85 border-emerald-400 text-zinc-950'
                : 'bg-black/75 border-white/15 text-zinc-200 hover:border-amber-400'
            }`}
            title="Klik untuk ubah status Posting IG"
          >
            {posted ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            <span>{posted ? 'Posted' : 'Pending'}</span>
          </button>
        </div>

        {/* Top Right: Highlight, Edit, Delete */}
        <div
          className="absolute top-2.5 right-2.5 flex items-center gap-1 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onToggleHighlight(item)}
            className={`p-1.5 rounded-lg bg-black/75 border border-white/10 transition-colors ${
              item.meHighlighted ? 'text-amber-400' : 'text-zinc-300 hover:text-amber-300'
            }`}
            title="Highlight ME"
          >
            <Star className={`w-3.5 h-3.5 ${item.meHighlighted ? 'fill-amber-400' : ''}`} />
          </button>
          <button
            onClick={() => onEdit(item)}
            className="p-1.5 rounded-lg bg-black/75 border border-white/10 text-zinc-200 hover:text-white"
            title="Edit Detail"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(item)}
            className="p-1.5 rounded-lg bg-black/75 border border-white/10 text-zinc-300 hover:text-rose-400"
            title="Hapus"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom Transparent Overlay */}
        <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2">
          <div className="flex flex-wrap gap-1.5 pointer-events-none">
            {item.keterangan && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${getKeteranganBadgeClass(
                  item.keterangan
                )}`}
              >
                {item.keterangan}
              </span>
            )}
            {portal?.propertyTypes?.map((pt, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold uppercase"
              >
                {pt}
              </span>
            ))}
            {portal?.ownership && (
              <span className="px-2 py-0.5 rounded-md bg-black/65 text-zinc-100 text-[10px] font-semibold border border-white/15">
                {portal.ownership}
              </span>
            )}
          </div>

          {(portal?.priceSale || portal?.priceRent) && (
            <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
              {portal.priceSale && (
                <div className="text-[14px] font-extrabold text-white flex items-baseline gap-1.5 leading-tight">
                  <span className="text-[10px] font-bold uppercase text-emerald-400">Jual</span>
                  <span>{portal.priceSale}</span>
                </div>
              )}
              {portal.priceRent && (
                <div className="text-xs font-bold text-amber-300 flex items-baseline gap-1.5 leading-tight">
                  <span className="text-[10px] font-bold uppercase text-amber-400/90">Sewa</span>
                  <span>{portal.priceRent}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-200 overlay-text-shadow pointer-events-none">
            {portal?.area && (
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <MapPin className="w-3 h-3 text-amber-400" />
                {portal.area}
              </span>
            )}
            <span className="inline-flex items-center gap-1 capitalize font-semibold text-zinc-100">
              <User className="w-3 h-3 text-amber-400" />
              {item.namaMe || portal?.agent || '-'}
            </span>
            {portal?.kt && (
              <span className="inline-flex items-center gap-1">
                <BedDouble className="w-3 h-3 text-zinc-300" />
                {portal.kt}
              </span>
            )}
            {portal?.km && (
              <span className="inline-flex items-center gap-1">
                <Bath className="w-3 h-3 text-zinc-300" />
                {portal.km}
              </span>
            )}
          </div>

          {item.catatan && (
            <div className="text-[10px] text-zinc-200 bg-black/60 px-2 py-1 rounded-md border border-white/10 line-clamp-2 pointer-events-none">
              📝 {item.catatan}
            </div>
          )}

          {cleanId && (
            <div
              className="pt-2 border-t border-white/15 grid grid-cols-3 gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => onDownload(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200"
              >
                <DownloadCloud className="w-3 h-3" />
                <span>Unduh</span>
              </button>
              <button
                onClick={() => onUpload?.(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-400/35 text-[10px] font-semibold text-amber-200"
              >
                <UploadCloud className="w-3 h-3" />
                <span>Upload</span>
              </button>
              <button
                onClick={() => onMockup?.(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-pink-500/25 hover:bg-pink-500/40 border border-pink-400/35 text-[10px] font-semibold text-pink-200"
              >
                <Instagram className="w-3 h-3" />
                <span>Mockup</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default function WeeklyMeetingPage({ addToast, settings, onJumpToUpload, onJumpToMockup, onOpenListingDetail }) {
  const monthOptions = getMonthOptions(new Date().getFullYear());
  const [sheetName, setSheetName] = useState(getCurrentSheetName());
  const [viewTab, setViewTab] = useState('meeting'); // 'meeting' | 'scheduling'
  const [schedTab, setSchedTab] = useState('unscheduled'); // 'unscheduled' | 'scheduled'
  const [selectedDate, setSelectedDate] = useState(() => {
    const tuesdays = getMonthTuesdays(getCurrentSheetName());
    const todayLocal = getLocalTodayIso();
    const pastOrToday = tuesdays.filter((d) => d <= todayLocal);
    return pastOrToday.length > 0 ? pastOrToday[pastOrToday.length - 1] : tuesdays[0] || 'ALL';
  });
  const [keteranganFilter, setKeteranganFilter] = useState('ALL'); // 'ALL' | 'IG' | 'HOT PROPERTY' | 'FOTO ULANG'
  const [query, setQuery] = useState('');

  const [listings, setListings] = useState(() => meetingSheetCache.get(getCurrentSheetName()) || []);
  const [portalMap, setPortalMap] = useState(() => getPortalSnapshot());
  const fetchedIdsRef = useRef(new Set(Array.from(portalCardCache.keys())));
  const scrollContainerRef = useRef(null);
  const prevRowKeysRef = useRef(null);
  const initialLoadDoneRef = useRef(false);
  const lastDayIsoRef = useRef(getLocalTodayIso());
  const [loading, setLoading] = useState(() => !meetingSheetCache.has(getCurrentSheetName()));
  const [busyKey, setBusyKey] = useState('');

  // Add / Edit Modal
  const [formModal, setFormModal] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  const pickCurrentWeekMeetingDate = useCallback((list, targetSheet) => {
    const tuesdays = getMonthTuesdays(targetSheet || sheetName);
    const listDates = (list || []).map((l) => l.date).filter(Boolean);
    const dates = Array.from(new Set([...tuesdays, ...listDates])).sort();
    if (dates.length === 0) return 'ALL';
    const todayLocal = getLocalTodayIso();
    const pastOrToday = dates.filter((d) => d <= todayLocal);
    if (pastOrToday.length > 0) return pastOrToday[pastOrToday.length - 1];
    return dates[0];
  }, [sheetName]);

  const lastSigRef = useRef('');

  const loadData = useCallback(
    async (silent = false, fast = false) => {
      const cached = meetingSheetCache.get(sheetName);
      if (cached && !silent) {
        setListings(cached);
        setSelectedDate((prev) => (prev === 'ALL' ? pickCurrentWeekMeetingDate(cached) : prev));
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }
      const res = await window.rwcApi.getWeeklyMeeting({ sheetName, force: silent, fast });
      if (res.ok) {
        const list = res.listings || [];
        const sig = JSON.stringify(list);
        if (sig !== lastSigRef.current) {
          lastSigRef.current = sig;
          meetingSheetCache.set(sheetName, list);
          setListings(list);
        }
        if (!silent) setSelectedDate((prev) => (prev === 'ALL' ? pickCurrentWeekMeetingDate(list) : prev));
      } else if (!silent) {
        addToast({ type: 'error', title: 'Gagal Memuat Weekly Meeting', message: res.error });
      }
      setLoading(false);
    },
    [sheetName, addToast, pickCurrentWeekMeetingDate]
  );

  useEffect(() => {
    lastSigRef.current = '';
    prevRowKeysRef.current = null;
    initialLoadDoneRef.current = false;
    setSelectedDate(pickCurrentWeekMeetingDate(meetingSheetCache.get(sheetName) || [], sheetName));
    loadData(false, false).finally(() => {
      initialLoadDoneRef.current = true;
    });
  }, [loadData, sheetName, pickCurrentWeekMeetingDate]);

  // Automatically switch selected meeting date if local WIB date crosses midnight (e.g. Mon 23:59 -> Tue 00:00)
  useEffect(() => {
    const timer = setInterval(() => {
      const todayLocal = getLocalTodayIso();
      if (todayLocal !== lastDayIsoRef.current) {
        lastDayIsoRef.current = todayLocal;
        setSelectedDate(pickCurrentWeekMeetingDate(listings, sheetName));
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [listings, sheetName, pickCurrentWeekMeetingDate]);

  // Near-real-time live sync every 4 seconds (fast single-call polling with zero flicker)
  useAutoRefresh(() => loadData(true, true), 4000, true);

  // Include ALL Tuesdays of the selected month (e.g. 1, 8, 15, 22, 29) + any dates present in listings
  const uniqueDates = useMemo(() => {
    const tuesdays = getMonthTuesdays(sheetName);
    const set = new Set([...tuesdays, ...listings.map((l) => l.date).filter(Boolean)]);
    return Array.from(set).sort();
  }, [sheetName, listings]);

  const dateScopedListings = useMemo(() => {
    return listings.filter((item) => {
      if (selectedDate !== 'ALL' && item.date !== selectedDate) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return `${item.idListing} ${item.namaMe} ${item.keterangan} ${item.catatan} ${item.date} ${item.jadwalPosting}`
        .toLowerCase()
        .includes(q);
    });
  }, [listings, selectedDate, query]);

  const keteranganCounts = useMemo(() => {
    let ig = 0;
    let hot = 0;
    let fotoUlang = 0;
    for (const item of dateScopedListings) {
      const k = String(item.keterangan || '').trim().toUpperCase();
      if (k === 'IG') ig++;
      else if (k.includes('HOT')) hot++;
      else if (k.includes('FOTO ULANG') || k.includes('RESHOOT') || k.includes('RE-SHOOT')) fotoUlang++;
    }
    return { total: dateScopedListings.length, ig, hot, fotoUlang };
  }, [dateScopedListings]);

  const filteredListings = useMemo(() => {
    if (keteranganFilter === 'ALL') return dateScopedListings;
    return dateScopedListings.filter((item) => {
      const k = String(item.keterangan || '').trim().toUpperCase();
      if (keteranganFilter === 'IG') return k === 'IG';
      if (keteranganFilter === 'HOT PROPERTY') return k.includes('HOT');
      if (keteranganFilter === 'FOTO ULANG') return k.includes('FOTO ULANG') || k.includes('RESHOOT') || k.includes('RE-SHOOT');
      return true;
    });
  }, [dateScopedListings, keteranganFilter]);

  // Reset auto-scroll tracker when user explicitly switches date/filter/search/tab
  useEffect(() => {
    prevRowKeysRef.current = null;
  }, [selectedDate, keteranganFilter, query, viewTab, sheetName]);

  // Auto-scroll smoothly to bottom ONLY when NEW listing card(s) arrive AFTER initial load is complete
  useEffect(() => {
    if (loading || !initialLoadDoneRef.current) {
      prevRowKeysRef.current = null;
      return;
    }
    const currentKeys = new Set(
      filteredListings.map((l) => `${l.date || ''}::${l.idListing || ''}::${l.row || l.no || ''}`)
    );
    if (prevRowKeysRef.current === null) {
      prevRowKeysRef.current = currentKeys;
      return;
    }
    let hasNew = false;
    for (const k of currentKeys) {
      if (!prevRowKeysRef.current.has(k)) {
        hasNew = true;
        break;
      }
    }
    prevRowKeysRef.current = currentKeys;

    if (hasNew && scrollContainerRef.current) {
      requestAnimationFrame(() => {
        const el = scrollContainerRef.current;
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
      });
    }
  }, [filteredListings, loading]);

  // Batch-fetch portal thumbnails once per unique ID (ref-guarded — zero cascade re-renders!)
  useEffect(() => {
    const idsToFetch = Array.from(
      new Set(
        filteredListings
          .map((l) => String(l.idListing || '').replace(/\D/g, ''))
          .filter((id) => id && !fetchedIdsRef.current.has(id))
      )
    );
    if (idsToFetch.length === 0) return;
    idsToFetch.forEach((id) => fetchedIdsRef.current.add(id));

    let cancelled = false;
    window.rwcApi
      .fetchListings({ rawListingIds: idsToFetch.join(','), pageSize: 100, pageNumber: 1 })
      .then((res) => {
        if (cancelled || !res.ok || !res.listings) return;
        setPortalMap((prev) => {
          const next = { ...prev };
          res.listings.forEach((p) => {
            next[String(p.id)] = p;
          });
          return next;
        });
      });
    return () => {
      cancelled = true;
    };
  }, [filteredListings]);

  const groupedByDate = useMemo(() => {
    const map = new Map();
    for (const item of filteredListings) {
      const d = item.date || 'Tanpa Tanggal';
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(item);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredListings]);

  const unscheduledItems = useMemo(
    () => filteredListings.filter((i) => !String(i.jadwalPosting || '').trim()),
    [filteredListings]
  );
  const scheduledItems = useMemo(
    () => filteredListings.filter((i) => Boolean(String(i.jadwalPosting || '').trim())),
    [filteredListings]
  );

  const handleAutoFill = async (idListing) => {
    if (!idListing?.trim()) return;
    setLookingUp(true);
    const res = await window.rwcApi.lookupListing(idListing.trim());
    setLookingUp(false);
    if (res.ok && res.listing) {
      setFormModal((prev) =>
        prev
          ? {
              ...prev,
              data: {
                ...prev.data,
                namaMe: res.listing.agent || prev.data.namaMe,
                lokasi: res.listing.area || prev.data.lokasi || '',
              },
            }
          : prev
      );
      addToast({
        type: 'success',
        title: `Auto-Fill #${res.listing.id}`,
        message: `ME: ${res.listing.agent || '-'} • Area: ${res.listing.area || '-'}`,
      });
    } else {
      addToast({ type: 'info', title: 'Listing tidak ditemukan', message: 'Isi Nama ME secara manual.' });
    }
  };

  const handleSaveListing = (e) => {
    e.preventDefault();
    if (!formModal) return;
    const { mode, data } = formModal;
    const snapshot = listings;

    // 0ms instant optimistic update & close modal immediately
    if (mode === 'add') {
      const tempItem = {
        no: Date.now(),
        row: Date.now(),
        colIndex: 0,
        date: data.date,
        idListing: String(data.idListing || '').trim(),
        namaMe: data.namaMe || '',
        keterangan: data.keterangan || '',
        catatan: data.catatan || '',
        postingIg: '',
        jadwalPosting: '',
        meHighlighted: false,
      };
      setListings((prev) => {
        const next = [...prev, tempItem];
        meetingSheetCache.set(sheetName, next);
        return next;
      });
    } else {
      setListings((prev) => {
        const next = prev.map((l) =>
          (l.row || l.no) === (data.row || data.no) && l.colIndex === data.colIndex
            ? {
                ...l,
                idListing: data.idListing,
                namaMe: data.namaMe,
                keterangan: data.keterangan,
                catatan: data.catatan,
              }
            : l
        );
        meetingSheetCache.set(sheetName, next);
        return next;
      });
    }
    setFormModal(null);

    const payload =
      mode === 'add'
        ? {
            action: 'add_weekly_meeting_listing',
            sheetName,
            date: data.date,
            idListing: data.idListing,
            namaMe: data.namaMe,
            keterangan: data.keterangan,
            catatan: data.catatan,
            lokasi: data.lokasi || '',
          }
        : {
            action: 'update_weekly_meeting_details',
            sheetName,
            date: data.date,
            row: data.row || data.no,
            colIndex: data.colIndex,
            idListing: data.idListing,
            namaMe: data.namaMe,
            keterangan: data.keterangan,
            catatan: data.catatan,
          };

    window.rwcApi.mutateWeeklyMeeting(payload).then((res) => {
      if (res.ok) {
        addToast({
          type: 'success',
          title: mode === 'add' ? 'Listing Meeting Ditambahkan' : 'Listing Meeting Diperbarui',
          message: `Tersinkron ke Google Sheets (${sheetName}).`,
        });
        loadData(true, true);
      } else {
        setListings(snapshot);
        meetingSheetCache.set(sheetName, snapshot);
        addToast({ type: 'error', title: 'Gagal Menyimpan', message: res.error });
      }
    });
  };

  const handleTogglePostingIg = (item) => {
    const nextVal = !isPostedIg(item.postingIg);
    // 0ms optimistic toggle
    setListings((prev) => {
      const next = prev.map((l) =>
        (l.row || l.no) === (item.row || item.no) && l.colIndex === item.colIndex
          ? { ...l, postingIg: nextVal ? 'TRUE' : '' }
          : l
      );
      meetingSheetCache.set(sheetName, next);
      return next;
    });

    window.rwcApi
      .mutateWeeklyMeeting({
        action: 'update_weekly_meeting_posting_ig',
        sheetName,
        date: item.date,
        row: item.row || item.no,
        colIndex: item.colIndex,
        postingIg: nextVal,
      })
      .then((res) => {
        if (!res.ok) {
          loadData(true, true);
          addToast({ type: 'error', title: 'Gagal Update IG', message: res.error });
        }
      });
  };

  const handleToggleHighlight = (item) => {
    const nextVal = !item.meHighlighted;
    // 0ms optimistic toggle
    setListings((prev) => {
      const next = prev.map((l) =>
        (l.row || l.no) === (item.row || item.no) && l.colIndex === item.colIndex
          ? { ...l, meHighlighted: nextVal }
          : l
      );
      meetingSheetCache.set(sheetName, next);
      return next;
    });

    window.rwcApi
      .mutateWeeklyMeeting({
        action: 'update_weekly_meeting_me_highlight',
        sheetName,
        date: item.date,
        row: item.row || item.no,
        colIndex: item.colIndex,
        idListing: item.idListing,
        highlighted: nextVal,
      })
      .then((res) => {
        if (!res.ok) {
          loadData(true, false);
          addToast({ type: 'error', title: 'Gagal Highlight ME', message: res.error });
        }
      });
  };

  const handleUpdateScheduleDate = (item, newDate) => {
    // 0ms optimistic schedule date update
    setListings((prev) => {
      const next = prev.map((l) =>
        (l.row || l.no) === (item.row || item.no) && l.colIndex === item.colIndex
          ? { ...l, jadwalPosting: newDate }
          : l
      );
      meetingSheetCache.set(sheetName, next);
      return next;
    });

    window.rwcApi
      .mutateWeeklyMeeting({
        action: 'update_weekly_meeting_schedule',
        sheetName,
        date: item.date,
        row: item.row || item.no,
        colIndex: item.colIndex,
        jadwalPosting: newDate,
      })
      .then((res) => {
        if (res.ok) {
          addToast({
            type: 'success',
            title: 'Jadwal Posting Disimpan',
            message: `#${item.idListing} dijadwalkan untuk ${newDate || 'Unscheduled'}`,
          });
        } else {
          loadData(true, true);
          addToast({ type: 'error', title: 'Gagal Simpan Jadwal', message: res.error });
        }
      });
  };

  const handleDelete = (item) => {
    if (!window.confirm(`Hapus listing #${item.idListing} dari Weekly Meeting (${item.date})?`)) return;
    const snapshot = listings;

    // 0ms instant optimistic remove
    setListings((prev) => {
      const next = prev.filter(
        (l) => !((l.row || l.no) === (item.row || item.no) && l.colIndex === item.colIndex)
      );
      meetingSheetCache.set(sheetName, next);
      return next;
    });

    window.rwcApi
      .mutateWeeklyMeeting({
        action: 'delete_weekly_meeting_listing',
        sheetName,
        date: item.date,
        row: item.row || item.no,
        colIndex: item.colIndex,
        idListing: item.idListing,
      })
      .then((res) => {
        if (res.ok) {
          addToast({ type: 'success', title: 'Dihapus', message: `Listing #${item.idListing} dihapus dari sheet.` });
          loadData(true, true);
        } else {
          setListings(snapshot);
          meetingSheetCache.set(sheetName, snapshot);
          addToast({ type: 'error', title: 'Gagal Menghapus', message: res.error });
        }
      });
  };

  const handleQuickDownload = async (id) => {
    const cleanId = String(id || '').replace(/\D/g, '');
    if (!cleanId) return;
    setBusyKey(`dl-${cleanId}`);
    const res = await window.rwcApi.downloadListingPhotos(cleanId, settings?.downloadDir);
    setBusyKey('');
    if (res.ok) {
      addToast({
        type: 'success',
        title: `Foto #${cleanId} Terunduh`,
        message: `${res.count} foto tersimpan.`,
        openPath: res.outDir,
      });
    } else {
      addToast({ type: 'error', title: `Gagal Unduh #${cleanId}`, message: res.error });
    }
  };

  const postedCount = listings.filter((l) => isPostedIg(l.postingIg)).length;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0E1118]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-amber-400" />
            <span>Weekly Meeting & Scheduling Desk</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Total <strong className="text-zinc-200">{listings.length}</strong> listing •{' '}
            <strong className="text-emerald-400">{postedCount}</strong> sudah posting IG •{' '}
            <strong className="text-amber-300">{listings.length - postedCount}</strong> pending
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sheetName}
            onChange={(e) => setSheetName(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#12151E] border border-white/10 text-xs text-white outline-none focus:border-amber-400/50"
          >
            {monthOptions.map((m) => (
              <option key={m.label} value={m.label} className="bg-[#12151E]">
                {m.label}
              </option>
            ))}
          </select>

          <button
            onClick={() =>
              setFormModal({
                mode: 'add',
                data: {
                  date: selectedDate !== 'ALL' ? selectedDate : pickCurrentWeekMeetingDate(listings, sheetName),
                  idListing: '',
                  namaMe: '',
                  keterangan: 'HOT PROPERTY',
                  catatan: '',
                  lokasi: '',
                },
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors shadow-lg shadow-amber-500/15"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Listing</span>
          </button>

          <button
            onClick={() => loadData(false)}
            disabled={loading}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-tabs & Filter bar */}
      <div className="px-6 py-3 bg-[#0E1118]/40 border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewTab('meeting')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              viewTab === 'meeting'
                ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                : 'text-zinc-400 hover:text-white bg-white/[0.03] border border-white/[0.06]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Workspace Meeting</span>
          </button>
          <button
            onClick={() => setViewTab('scheduling')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              viewTab === 'scheduling'
                ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                : 'text-zinc-400 hover:text-white bg-white/[0.03] border border-white/[0.06]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Scheduling Desk IG ({scheduledItems.length}/{filteredListings.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#0B0D12] border border-white/[0.08] text-xs text-zinc-200 outline-none focus:border-amber-400/50"
          >
            <option value="ALL">Semua Tanggal Rapat ({uniqueDates.length})</option>
            {uniqueDates.map((d) => (
              <option key={d} value={d} className="bg-[#12151E]">
                {formatIndoDate(d)}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ID, ME, label, catatan..."
              className="w-52 h-8 pl-8 pr-3 rounded-lg bg-[#0B0D12] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
          </div>
        </div>
      </div>

      {/* Keterangan Filter & Live Counters (Total, IG, HOT PROPERTY, FOTO ULANG) */}
      {viewTab === 'meeting' && (
        <div className="px-6 py-2.5 bg-[#0B0D12]/60 border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                id: 'ALL',
                label: 'Total Listing',
                count: keteranganCounts.total,
                activeCls: 'bg-amber-400 text-zinc-950 border-amber-300',
                badgeCls: 'bg-black/20 text-zinc-950',
              },
              {
                id: 'IG',
                label: 'IG',
                count: keteranganCounts.ig,
                activeCls: 'bg-blue-500 text-white border-blue-400',
                badgeCls: 'bg-black/25 text-white',
              },
              {
                id: 'HOT PROPERTY',
                label: 'HOT PROPERTY',
                count: keteranganCounts.hot,
                activeCls: 'bg-orange-500 text-white border-orange-400',
                badgeCls: 'bg-black/25 text-white',
              },
              {
                id: 'FOTO ULANG',
                label: 'FOTO ULANG',
                count: keteranganCounts.fotoUlang,
                activeCls: 'bg-rose-500 text-white border-rose-400',
                badgeCls: 'bg-black/25 text-white',
              },
            ].map((chip) => {
              const active = keteranganFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setKeteranganFilter(chip.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? chip.activeCls
                      : 'bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 border-white/[0.08]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold ${
                      active ? chip.badgeCls : 'bg-white/[0.08] text-amber-300'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-zinc-400">
            Menampilkan <strong className="text-white">{filteredListings.length}</strong> dari{' '}
            <strong className="text-amber-300">{keteranganCounts.total}</strong> listing
          </div>
        </div>
      )}

      {/* Main Content */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto smooth-scroll p-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Memuat data Weekly Meeting ({sheetName})...</span>
          </div>
        ) : viewTab === 'meeting' ? (
          groupedByDate.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-[#12151E] border border-white/[0.06] text-xs text-zinc-500">
              Belum ada data listing rapat pada bulan ini.
            </div>
          ) : (
            <div className="space-y-6">
              {groupedByDate.map(([date, items]) => (
                <div key={date} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                        {formatIndoDate(date)}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-semibold text-zinc-400">
                        {items.length} listing
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {items.map((item, idx) => {
                      const cleanId = String(item.idListing || '').replace(/\D/g, '');
                      return (
                        <MeetingCard
                          key={`${item.row || item.no}-${item.colIndex}-${idx}`}
                          item={item}
                          portal={cleanId ? portalMap[cleanId] : null}
                          busyIg={busyKey === `ig-${item.row || item.no}-${item.colIndex}`}
                          onOpenDetail={onOpenListingDetail}
                          onToggleIg={handleTogglePostingIg}
                          onToggleHighlight={handleToggleHighlight}
                          onEdit={(it) => setFormModal({ mode: 'edit', data: { ...it } })}
                          onDelete={handleDelete}
                          onDownload={handleQuickDownload}
                          onUpload={onJumpToUpload}
                          onMockup={onJumpToMockup}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          /* Scheduling Desk View */
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSchedTab('unscheduled')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  schedTab === 'unscheduled'
                    ? 'bg-amber-400 text-zinc-950 border-amber-300'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Unscheduled ({unscheduledItems.length})
              </button>
              <button
                onClick={() => setSchedTab('scheduled')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  schedTab === 'scheduled'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                    : 'bg-[#12151E] text-zinc-400 border-white/[0.07] hover:text-white'
                }`}
              >
                Scheduled ({scheduledItems.length})
              </button>
            </div>

            <div className="space-y-2.5">
              {(schedTab === 'unscheduled' ? unscheduledItems : scheduledItems).map((item, idx) => (
                <div
                  key={`${item.row || item.no}-${item.colIndex}-${idx}`}
                  className="p-4 rounded-2xl bg-[#12151E] border border-white/[0.07] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 font-mono text-xs font-bold">
                        #{item.idListing}
                      </span>
                      <span className="text-xs font-bold text-white">{item.namaMe}</span>
                      {item.keterangan && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getKeteranganBadgeClass(
                            item.keterangan
                          )}`}
                        >
                          {item.keterangan}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Rapat: {formatIndoDate(item.date)} {item.catatan ? `• ${item.catatan}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-zinc-400">Tanggal Posting IG:</label>
                    <input
                      type="date"
                      defaultValue={item.jadwalPosting || ''}
                      onChange={(e) => handleUpdateScheduleDate(item, e.target.value)}
                      disabled={busyKey === `sched-${item.row || item.no}-${item.colIndex}`}
                      className="h-9 px-3 rounded-xl bg-[#0B0D12] border border-white/15 text-xs text-white outline-none focus:border-amber-400/60"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Meeting Listing Modal */}
      {formModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveListing}
            className="w-full max-w-lg bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {formModal.mode === 'add' ? 'Tambah Listing Weekly Meeting' : 'Edit Listing Weekly Meeting'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Tanggal Rapat</label>
                  <input
                    type="date"
                    required
                    value={formModal.data.date || ''}
                    disabled={formModal.mode === 'edit'}
                    onChange={(e) => setFormModal({ ...formModal, data: { ...formModal.data, date: e.target.value } })}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-white disabled:opacity-50 outline-none focus:border-amber-400/50"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">ID Listing</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      value={formModal.data.idListing || ''}
                      onChange={(e) =>
                        setFormModal({ ...formModal, data: { ...formModal.data, idListing: e.target.value } })
                      }
                      placeholder="13232"
                      className="flex-1 h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-white font-mono outline-none focus:border-amber-400/50"
                    />
                    <button
                      type="button"
                      onClick={() => handleAutoFill(formModal.data.idListing)}
                      disabled={lookingUp}
                      className="px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/25"
                      title="Auto-Fill dari Portal"
                    >
                      {lookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 font-medium mb-1">Nama ME (Marketing Executive)</label>
                <input
                  type="text"
                  required
                  value={formModal.data.namaMe || ''}
                  onChange={(e) => setFormModal({ ...formModal, data: { ...formModal.data, namaMe: e.target.value } })}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-white outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-zinc-400 font-medium mb-1.5">Keterangan / Label</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {KETERANGAN_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setFormModal({ ...formModal, data: { ...formModal.data, keterangan: p.value } })}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all ${
                        formModal.data.keterangan === p.value
                          ? `${p.color} ring-1 ring-white/30`
                          : 'bg-[#0B0D12] text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {p.value}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={formModal.data.keterangan || ''}
                  onChange={(e) =>
                    setFormModal({ ...formModal, data: { ...formModal.data, keterangan: e.target.value } })
                  }
                  placeholder="Atau ketik label custom..."
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-white outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-zinc-400 font-medium mb-1">Catatan Edit / Rapat</label>
                <textarea
                  rows={2}
                  value={formModal.data.catatan || ''}
                  onChange={(e) => setFormModal({ ...formModal, data: { ...formModal.data, catatan: e.target.value } })}
                  className="w-full p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-white outline-none focus:border-amber-400/50"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {QUICK_NOTES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setFormModal({
                          ...formModal,
                          data: {
                            ...formModal.data,
                            catatan: formModal.data.catatan ? `${formModal.data.catatan}, ${n}` : n,
                          },
                        })
                      }
                      className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-amber-400/20 text-[10px] text-zinc-300"
                    >
                      + {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#0E1118] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-wm'}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950"
              >
                {busyKey === 'save-wm' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Simpan ke Sheets</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
