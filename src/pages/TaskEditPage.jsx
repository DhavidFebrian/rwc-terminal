import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import {
  Wand2,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Flame,
  DownloadCloud,
  UploadCloud,
  Instagram,
  MapPin,
  User,
  Loader2,
  ClipboardCheck,
  Calendar,
  Film,
  Pencil,
} from 'lucide-react';
import { getMonthOptions, getCurrentSheetName, formatIndoDate } from '../utils/months';
import { useAutoRefresh } from '../utils/useAutoRefresh';
import {
  portalCardCache,
  meetingSheetCache,
  schedulesSheetCache,
  seedPortalCards,
  getPortalSnapshot,
  getCardThumbUrl,
  fetchPortalCardsInChunks,
} from '../utils/pageCache';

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

function parseJadwalPosting(raw) {
  const str = String(raw || '').trim();
  if (!str) return { sortKey: '9999-99-99', label: 'Belum Dijadwalkan', hasDate: false };

  let dt = null;
  // ISO YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  } else {
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmyMatch) {
      let y = Number(dmyMatch[3]);
      if (y < 100) y += 2000;
      dt = new Date(y, Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
    } else {
      // JS Date string e.g. "Thu Dec 17 2026 00:00:00 GMT+0700 (Waktu Indonesia Barat)"
      const cleaned = str.replace(/\s*\([^)]*\)\s*$/, '');
      const parsed = new Date(cleaned);
      if (!Number.isNaN(parsed.getTime())) {
        dt = parsed;
      }
    }
  }

  if (!dt || Number.isNaN(dt.getTime())) {
    return { sortKey: `9998-${str}`, label: str, hasDate: false };
  }

  const y = dt.getFullYear();
  const m = dt.getMonth();
  const d = dt.getDate();
  const sortKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const label = `${HARI_ID[dt.getDay()]}, ${d} ${BULAN_ID[m]} ${y}`;
  return { sortKey, label, hasDate: true };
}

function getCurrentWeekBoundsIso() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(mon), end: fmt(sun) };
}

const TaskEditIgCard = memo(function TaskEditIgCard({
  item,
  portal,
  busy,
  onOpenDetail,
  onToggleEdited,
  onEditImages,
  onDownload,
  onUpload,
  onMockup,
}) {
  const cleanId = String(item.idListing || '').replace(/\D/g, '');
  const isHot = Boolean(portal?.isHotListing) || String(item.keterangan || '').toUpperCase().includes('HOT');
  const isDone = Boolean(item.meHighlighted);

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
      className={`listing-card-perf surface-card rounded-2xl border overflow-hidden transition-colors ${
        cleanId ? 'cursor-pointer' : ''
      } ${isDone ? 'border-emerald-500/35' : 'border-white/[0.08] hover:border-amber-400/45'}`}
    >
      <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
        {portal?.thumbnail ? (
          <img src={getCardThumbUrl(portal.thumbnail, portal._thumbRev)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1">
            <Wand2 className="w-7 h-7 opacity-40" />
            <span>#{item.idListing || '-'}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

        {/* Top Left: ID + HOT */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-black/80 text-xs font-mono font-bold text-amber-300 border border-white/10">
            #{item.idListing || '-'}
          </span>
          {isHot && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
              <Flame className="w-2.5 h-2.5 fill-white" />
              HOT
            </span>
          )}
        </div>

        {/* Top Right: Toggle Edit Done (Blue #2563eb highlight in Sheets) */}
        <div className="absolute top-2.5 right-2.5 z-10" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onToggleEdited(item)}
            disabled={busy}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors shadow ${
              isDone
                ? 'bg-[#2563EB] text-white border-blue-400 hover:bg-blue-700'
                : 'bg-white text-zinc-950 border-zinc-300 hover:bg-[#2563EB] hover:text-white hover:border-blue-400'
            }`}
            title={
              isDone
                ? 'Sudah Edit (Kolom Nama ME biru teks putih di Sheets) — klik untuk kembalikan ke polos'
                : 'Belum Edit (Kolom Nama ME putih teks hitam di Sheets) — klik untuk tandai Sudah Edit'
            }
          >
            {isDone ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            <span>{isDone ? 'Sudah Edit' : 'Belum Edit'}</span>
          </button>
        </div>

        {/* Bottom Overlay */}
        <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2">
          <div className="flex flex-wrap gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded-md bg-pink-500/85 text-white text-[10px] font-extrabold uppercase">
              IG EDIT
            </span>
            {item.jadwalPosting && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-amber-300 text-[10px] font-semibold border border-white/15">
                <Calendar className="w-2.5 h-2.5 shrink-0" />
                <span>{parseJadwalPosting(item.jadwalPosting).label}</span>
              </span>
            )}
          </div>

          {(portal?.priceSale || portal?.priceRent) && (
            <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
              {portal.priceSale && (
                <div className="text-[14px] font-extrabold text-white leading-tight">{portal.priceSale}</div>
              )}
              {portal.priceRent && (
                <div className="text-xs font-bold text-amber-300 leading-tight">Sewa: {portal.priceRent}</div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] overlay-text-shadow pointer-events-none">
            {portal?.area && (
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <MapPin className="w-3 h-3 text-amber-400" /> {portal.area}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md capitalize font-bold text-[10.5px] shadow-sm ${
                isDone
                  ? 'bg-[#2563EB] text-white border border-blue-400/60'
                  : 'bg-white text-zinc-950 border border-zinc-300'
              }`}
              style={{ textShadow: 'none' }}
            >
              <User className={`w-3 h-3 ${isDone ? 'text-white' : 'text-zinc-900'}`} />
              {item.namaMe || portal?.agent || '-'}
            </span>
          </div>

          {item.catatan && (
            <div className="text-[10px] text-zinc-200 bg-black/65 px-2 py-1 rounded-md border border-white/10 line-clamp-2 pointer-events-none">
              📝 {item.catatan}
            </div>
          )}

          {cleanId && (
            <div className="pt-2 border-t border-white/15 grid grid-cols-4 gap-1" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => onEditImages?.(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/35 text-[10px] font-semibold text-sky-200"
                title="Edit Foto Portal (Hapus, Tambah Slot, Replace Foto)"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </button>
              <button
                onClick={() => onDownload(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200"
              >
                <DownloadCloud className="w-3 h-3" />
                <span>Unduh</span>
              </button>
              <button
                onClick={() => onUpload(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-400/35 text-[10px] font-semibold text-amber-200"
              >
                <UploadCloud className="w-3 h-3" />
                <span>Upload</span>
              </button>
              <button
                onClick={() => onMockup(cleanId)}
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

export default function TaskEditPage({
  addToast,
  settings,
  onJumpToUpload,
  onJumpToMockup,
  onOpenListingDetail,
  onOpenEditImages,
}) {
  const currentYear = new Date().getFullYear();
  const monthOptions = useMemo(() => getMonthOptions(currentYear), [currentYear]);
  const [sheetName, setSheetName] = useState(getCurrentSheetName());
  const [tab, setTab] = useState('ig'); // 'ig' | 'done' | 'video' | 'pasca'
  const [scope, setScope] = useState('month'); // 'week' | 'month'
  const [videoStatus, setVideoStatus] = useState('pending'); // 'pending' | 'done' | 'all'
  const [videoScope, setVideoScope] = useState('all_months'); // 'all_months' | 'month'
  const [pascaFilter, setPascaFilter] = useState('Semua');
  const [query, setQuery] = useState('');

  const [meetingListings, setMeetingListings] = useState(() => meetingSheetCache.get(getCurrentSheetName()) || []);
  const [schedules, setSchedules] = useState(() => schedulesSheetCache.get(getCurrentSheetName()) || []);
  const [allMonthsSchedules, setAllMonthsSchedules] = useState(() => schedulesSheetCache.get('ALL_MONTHS_SCHEDULES') || []);
  const [portalMap, setPortalMap] = useState(() => getPortalSnapshot());
  const fetchedIdsRef = useRef(new Set(Array.from(portalCardCache.keys())));
  const [loading, setLoading] = useState(() => !meetingSheetCache.has(getCurrentSheetName()));
  const [busyKey, setBusyKey] = useState('');

  const loadAllMonthsSchedules = useCallback(
    async (force = false) => {
      if (!force && schedulesSheetCache.has('ALL_MONTHS_SCHEDULES')) {
        setAllMonthsSchedules(schedulesSheetCache.get('ALL_MONTHS_SCHEDULES') || []);
      }
      const allLabels = monthOptions.map((m) => m.label);
      const sAll = await Promise.all(
        allLabels.map((lbl) =>
          window.rwcApi
            .getSchedules({ sheetName: lbl, force })
            .then((r) => (r.ok ? (r.schedules || []).map((x) => ({ ...x, _sheetName: lbl })) : []))
            .catch(() => [])
        )
      );
      const mergedS = sAll.flat();
      schedulesSheetCache.set('ALL_MONTHS_SCHEDULES', mergedS);
      setAllMonthsSchedules(mergedS);
    },
    [monthOptions]
  );

  const loadData = useCallback(
    async ({ silent = false, force = false } = {}) => {
      const hasCached = meetingSheetCache.has(sheetName) && schedulesSheetCache.has(sheetName);
      if (hasCached && !force) {
        setMeetingListings(meetingSheetCache.get(sheetName) || []);
        setSchedules(schedulesSheetCache.get(sheetName) || []);
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }

      const [mRes, sRes] = await Promise.all([
        window.rwcApi.getWeeklyMeeting({ sheetName, force }),
        window.rwcApi.getSchedules({ sheetName, force }),
      ]);
      if (mRes.ok) {
        const list = (mRes.listings || []).map((x) => ({ ...x, _sheetName: sheetName }));
        meetingSheetCache.set(sheetName, list);
        setMeetingListings(list);
      }
      if (sRes.ok) {
        const list = (sRes.schedules || []).map((x) => ({ ...x, _sheetName: sheetName }));
        schedulesSheetCache.set(sheetName, list);
        setSchedules(list);
      }
      if (tab === 'video' && videoScope === 'all_months') {
        loadAllMonthsSchedules(force);
      }
      setLoading(false);
    },
    [sheetName, tab, videoScope, loadAllMonthsSchedules]
  );

  useEffect(() => {
    if (tab === 'video' && videoScope === 'all_months') {
      loadAllMonthsSchedules(false);
    }
  }, [tab, videoScope, loadAllMonthsSchedules]);

  useEffect(() => {
    loadData({ silent: false, force: false });
  }, [loadData]);

  // Silent auto-refresh every 60s
  useAutoRefresh(() => loadData({ silent: true, force: true }), 60000, true);

  const weekBounds = useMemo(() => getCurrentWeekBoundsIso(), []);

  // Base IG items from Weekly Meeting (filtered by scope & search)
  const baseIgItems = useMemo(() => {
    return meetingListings.filter((item) => {
      if (String(item.keterangan || '').trim().toLowerCase() !== 'ig') return false;
      if (scope === 'week') {
        const d = String(item.date || '').slice(0, 10);
        if (!d || d < weekBounds.start || d > weekBounds.end) return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        const fmtDate = parseJadwalPosting(item.jadwalPosting).label;
        return `${item.idListing} ${item.namaMe} ${item.catatan} ${fmtDate}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [meetingListings, scope, query, weekBounds]);

  // Tab 1: Edit Foto IG (Belum Edit — kolom Nama ME putih teks hitam)
  const igPendingTasks = useMemo(() => baseIgItems.filter((item) => !item.meHighlighted), [baseIgItems]);

  // Tab 2: Done Edit (Sudah Edit — kolom Nama ME biru #2563EB teks putih)
  const igDoneTasks = useMemo(() => baseIgItems.filter((item) => Boolean(item.meHighlighted)), [baseIgItems]);

  // Group & sort IG tasks: Edit Foto IG = ASCENDING (terdahulu->terkini), Done Edit = DESCENDING (terkini->terdahulu)
  const activeIgList = tab === 'done' ? igDoneTasks : igPendingTasks;
  const groupedIgTasks = useMemo(() => {
    const map = new Map();
    activeIgList.forEach((item) => {
      const parsed = parseJadwalPosting(item.jadwalPosting);
      if (!map.has(parsed.sortKey)) {
        map.set(parsed.sortKey, { sortKey: parsed.sortKey, label: parsed.label, hasDate: parsed.hasDate, items: [] });
      }
      map.get(parsed.sortKey).items.push(item);
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.hasDate && !b.hasDate) return -1;
      if (!a.hasDate && b.hasDate) return 1;
      return tab === 'done'
        ? b.sortKey.localeCompare(a.sortKey)
        : a.sortKey.localeCompare(b.sortKey);
    });
  }, [activeIgList, tab]);

  // Tab 3: Edit Video (exact SFRD Content -> Edit Video logic, supports Semua Bulan by default, sorted earliest first!)
  const videoSourceSchedules = videoScope === 'all_months' ? allMonthsSchedules : schedules;
  const allVideoTasks = useMemo(() => {
    return videoSourceSchedules
      .filter((s) => {
        const typeLow = String(s.type || '').toLowerCase().trim();
        const statusLow = String(s.status || '').toLowerCase().trim();
        if (!typeLow.includes('done')) return false;
        if (!typeLow.includes('video') && !statusLow.includes('video')) return false;
        if (query.trim()) {
          const q = query.toLowerCase();
          return `${s.idListing} ${s.namaMe} ${s.lokasi} ${s.staff} ${s.type} ${s.status}`.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const pa = parseJadwalPosting(a.tanggal);
        const pb = parseJadwalPosting(b.tanggal);
        if (pa.hasDate && !pb.hasDate) return -1;
        if (!pa.hasDate && pb.hasDate) return 1;
        const ka = `${pa.hasDate ? pa.sortKey : '9999-99-99'}T${String(a.jam || '00:00')}`;
        const kb = `${pb.hasDate ? pb.sortKey : '9999-99-99'}T${String(b.jam || '00:00')}`;
        return ka.localeCompare(kb);
      });
  }, [videoSourceSchedules, query]);

  const videoPendingCount = useMemo(
    () => allVideoTasks.filter((s) => String(s.status || '').toLowerCase().trim() !== 'done').length,
    [allVideoTasks]
  );

  const editVideoTasks = useMemo(() => {
    return allVideoTasks.filter((s) => {
      const isDone = String(s.status || '').toLowerCase().trim() === 'done';
      if (videoStatus === 'pending') return !isDone;
      if (videoStatus === 'done') return isDone;
      return true;
    });
  }, [allVideoTasks, videoStatus]);

  // Tab 4: Pasca Shoot Tasks from Schedules (sorted latest first!)
  const pascaTasks = useMemo(() => {
    return schedules
      .filter((s) => {
        const typeLow = String(s.type || '').toLowerCase().trim();
        const statusLow = String(s.status || '').toLowerCase().trim();
        if (!typeLow.includes('done') || statusLow === 'done') return false;
        if (pascaFilter === 'Up Foto' && !`${typeLow} ${statusLow}`.includes('up foto')) return false;
        if (pascaFilter === 'Edit Video' && !`${typeLow} ${statusLow}`.includes('video')) return false;
        if (pascaFilter === 'Garis Tanah' && !`${typeLow} ${statusLow}`.includes('garis') && !`${typeLow} ${statusLow}`.includes('tanah')) return false;
        if (query.trim()) {
          const q = query.toLowerCase();
          return `${s.idListing} ${s.namaMe} ${s.lokasi} ${s.staff} ${s.type} ${s.status}`.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const ka = `${parseJadwalPosting(a.tanggal).hasDate ? parseJadwalPosting(a.tanggal).sortKey : '0000-00-00'}T${String(a.jam || '00:00')}`;
        const kb = `${parseJadwalPosting(b.tanggal).hasDate ? parseJadwalPosting(b.tanggal).sortKey : '0000-00-00'}T${String(b.jam || '00:00')}`;
        return kb.localeCompare(ka);
      });
  }, [schedules, pascaFilter, query]);

  // Progressive parallel chunked portal thumbnail hydration for visible tasks
  const syncPortalPhotos = useCallback(
    (force = false) => {
      const sourceList = tab === 'pasca' ? pascaTasks : tab === 'video' ? editVideoTasks : activeIgList;
      const ids = sourceList
        .map((x) => String(x.idListing || '').replace(/\D/g, ''))
        .filter(Boolean);
      if (ids.length === 0) return;

      fetchPortalCardsInChunks(
        ids,
        (chunkListings) => {
          setPortalMap((prev) => {
            const next = { ...prev };
            chunkListings.forEach((p) => {
              next[String(p.id)] = p;
            });
            return next;
          });
        },
        () => false,
        { force }
      );
    },
    [tab, activeIgList, editVideoTasks, pascaTasks]
  );

  useEffect(() => {
    syncPortalPhotos(false);
  }, [syncPortalPhotos]);

  const handleToggleIgEdited = useCallback(
    async (item) => {
      const targetSheet = item._sheetName || (sheetName === 'ALL_MONTHS' ? getCurrentSheetName() : sheetName);
      const nextVal = !item.meHighlighted;
      const key = `ig-${item.row || item.no}-${item.colIndex}-${targetSheet}`;
      setBusyKey(key);
      const res = await window.rwcApi.mutateWeeklyMeeting({
        action: 'update_weekly_meeting_me_highlight',
        sheetName: targetSheet,
        date: item.date,
        row: item.row || item.no,
        colIndex: item.colIndex,
        idListing: item.idListing,
        highlighted: nextVal,
      });
      setBusyKey('');
      if (res.ok) {
        setMeetingListings((prev) =>
          prev.map((l) =>
            (l.row || l.no) === (item.row || item.no) &&
            l.colIndex === item.colIndex &&
            (l._sheetName || targetSheet) === targetSheet
              ? { ...l, meHighlighted: nextVal }
              : l
          )
        );
        addToast({
          type: 'success',
          title: nextVal ? 'Edit Foto Selesai' : 'Dikembalikan ke Pending',
          message: `Listing #${item.idListing} tersinkron ke Google Sheets (${targetSheet}).`,
        });
      } else {
        addToast({ type: 'error', title: 'Gagal Update', message: res.error });
      }
    },
    [sheetName, addToast]
  );

  const handleToggleScheduleStatus = useCallback(
    async (item) => {
      const targetSheet = item._sheetName || (sheetName === 'ALL_MONTHS' ? getCurrentSheetName() : sheetName);
      const isCurrentlyDone = String(item.status || '').toLowerCase().trim() === 'done';
      const nextStatus = isCurrentlyDone ? 'Pending' : 'DONE';
      setBusyKey(`pasca-${item.no}-${targetSheet}`);

      // 0ms optimistic update on both per-month and all-months lists
      setSchedules((prev) => {
        const next = prev.map((s) =>
          s.no === item.no && s.idListing === item.idListing && (s._sheetName || targetSheet) === targetSheet
            ? { ...s, status: nextStatus }
            : s
        );
        schedulesSheetCache.set(sheetName, next);
        return next;
      });
      setAllMonthsSchedules((prev) => {
        const next = prev.map((s) =>
          s.no === item.no && s.idListing === item.idListing && (s._sheetName || targetSheet) === targetSheet
            ? { ...s, status: nextStatus }
            : s
        );
        schedulesSheetCache.set('ALL_MONTHS_SCHEDULES', next);
        return next;
      });

      const res = await window.rwcApi.mutateSchedule({
        action: 'edit',
        sheetName: targetSheet,
        ...item,
        status: nextStatus,
        originalIdListing: item.idListing,
        originalNamaMe: item.namaMe,
        originalTanggal: item.tanggal,
        originalJam: item.jam,
      });
      setBusyKey('');
      if (res.ok) {
        addToast({
          type: 'success',
          title: nextStatus === 'DONE' ? 'Task Selesai' : 'Dikembalikan ke Pending',
          message: `#${item.idListing || item.lokasi} → ${nextStatus}`,
        });
      } else {
        loadData({ silent: true, force: true });
        addToast({ type: 'error', title: 'Gagal Update', message: res.error });
      }
    },
    [sheetName, addToast, loadData]
  );

  const handleMarkPascaDone = handleToggleScheduleStatus;

  const handleDownload = useCallback(
    async (id) => {
      const res = await window.rwcApi.downloadListingPhotos(id, settings?.downloadDir);
      if (res.ok) {
        addToast({ type: 'success', title: `Foto #${id} Terunduh`, message: `${res.count} foto disimpan.`, openPath: res.outDir });
      } else {
        addToast({ type: 'error', title: 'Gagal Unduh', message: res.error });
      }
    },
    [settings?.downloadDir, addToast]
  );

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#080A0F]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0D1018] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-amber-400" />
            <span>Task Edit</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Sinkron SFRD (Edit Foto IG Weekly Meeting & Task Pasca Shoot) • Auto-refresh aktif
          </p>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={() => loadData({ silent: false, force: true })}
            disabled={loading}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-tabs & Filters */}
      <div className="px-6 py-3 bg-[#0D1018]/50 border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTab('ig')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'ig'
                ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/[0.06]'
            }`}
          >
            Edit Foto IG ({igPendingTasks.length})
          </button>
          <button
            onClick={() => setTab('done')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'done'
                ? 'bg-[#2563EB]/25 text-blue-300 border-blue-400/45'
                : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/[0.06]'
            }`}
          >
            Done Edit ({igDoneTasks.length})
          </button>
          <button
            onClick={() => setTab('video')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'video'
                ? 'bg-violet-500/25 text-violet-200 border-violet-400/45'
                : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/[0.06]'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Edit Video ({videoPendingCount})</span>
          </button>
          <button
            onClick={() => setTab('pasca')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'pasca'
                ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/[0.06]'
            }`}
          >
            Task Pasca Shoot ({pascaTasks.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'ig' || tab === 'done' ? (
            <div className="flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px]">
              {[
                { id: 'month', label: 'Bulan Ini' },
                { id: 'week', label: 'Minggu Ini' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setScope(s.id)}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    scope === s.id ? 'bg-amber-400 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : tab === 'video' ? (
            <>
              <div className="flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px]">
                {[
                  { id: 'all_months', label: `Semua Bulan (${currentYear})` },
                  { id: 'month', label: sheetName },
                ].map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => setVideoScope(sc.id)}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      videoScope === sc.id ? 'bg-amber-400 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px]">
                {[
                  { id: 'pending', label: `Belum Selesai (${videoPendingCount})` },
                  { id: 'done', label: `Selesai (${allVideoTasks.length - videoPendingCount})` },
                  { id: 'all', label: `Semua (${allVideoTasks.length})` },
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setVideoStatus(st.id)}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      videoStatus === st.id ? 'bg-violet-500 text-white font-bold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1">
              {['Semua', 'Up Foto', 'Edit Video', 'Garis Tanah'].map((f) => (
                <button
                  key={f}
                  onClick={() => setPascaFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                    pascaFilter === f
                      ? 'bg-amber-400 text-zinc-950 border-amber-300 font-bold'
                      : 'bg-white/[0.04] text-zinc-400 border-white/[0.07] hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ID, ME, catatan..."
              className="w-48 h-8 pl-8 pr-3 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto smooth-scroll p-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Memuat Task Edit ({sheetName})...</span>
          </div>
        ) : tab === 'ig' || tab === 'done' ? (
          groupedIgTasks.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
              {tab === 'done'
                ? 'Belum ada listing IG yang ditandai Done Edit pada periode ini.'
                : 'Semua task Edit Foto IG pada periode ini sudah selesai! 🎉'}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedIgTasks.map((group) => (
                <section key={group.sortKey} className="space-y-3">
                  {/* Date Section Divider Header (Earliest at top) */}
                  <div className="flex items-center gap-3">
                    <div
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold shrink-0 ${
                        group.hasDate
                          ? tab === 'done'
                            ? 'bg-[#2563EB]/20 border-blue-400/40 text-blue-200'
                            : 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                          : 'bg-white/[0.05] border-white/10 text-zinc-300'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>{group.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                        {group.items.length} postingan
                      </span>
                    </div>
                    <div className="h-px flex-1 bg-white/[0.1]" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {group.items.map((item, idx) => {
                      const cleanId = String(item.idListing || '').replace(/\D/g, '');
                      return (
                        <TaskEditIgCard
                          key={`${item.row || item.no}-${item.colIndex}-${idx}`}
                          item={item}
                          portal={cleanId ? portalMap[cleanId] : null}
                          busy={busyKey === `ig-${item.row || item.no}-${item.colIndex}`}
                          onOpenDetail={onOpenListingDetail}
                          onToggleEdited={handleToggleIgEdited}
                          onEditImages={onOpenEditImages}
                          onDownload={handleDownload}
                          onUpload={onJumpToUpload}
                          onMockup={onJumpToMockup}
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )
        ) : tab === 'video' ? (
          editVideoTasks.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
              {videoStatus === 'pending'
                ? 'Semua task Edit Video pada bulan ini sudah selesai! 🎬'
                : 'Tidak ada data Edit Video untuk filter ini.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {editVideoTasks.map((item, idx) => {
                const cleanId = String(item.idListing || '').replace(/\D/g, '');
                const portal = cleanId ? portalMap[cleanId] : null;
                const isHot = Boolean(portal?.isHotListing);
                const isDone = String(item.status || '').toLowerCase().trim() === 'done';
                return (
                  <div
                    key={`vid-${item.no}-${item.idListing}-${idx}`}
                    onClick={() =>
                      cleanId &&
                      onOpenListingDetail?.({
                        id: cleanId,
                        thumbnail: portal?.thumbnail || '',
                        agent: portal?.agent || item.namaMe,
                        area: portal?.area || item.lokasi,
                        priceSale: portal?.priceSale || '',
                        priceRent: portal?.priceRent || '',
                        isHotListing: isHot,
                      })
                    }
                    onMouseEnter={() => cleanId && window.rwcApi?.prefetchDetail?.(cleanId)}
                    className={`listing-card-perf surface-card rounded-2xl border overflow-hidden transition-colors ${
                      cleanId ? 'cursor-pointer' : ''
                    } ${
                      isDone
                        ? 'border-emerald-500/40'
                        : 'border-violet-400/35 hover:border-violet-400/75'
                    }`}
                  >
                    <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
                      {portal?.thumbnail ? (
                        <img src={getCardThumbUrl(portal.thumbnail, portal._thumbRev)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1">
                          <Film className="w-7 h-7 opacity-40" />
                          <span>#{item.idListing || '-'}</span>
                        </div>
                      )}

                      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

                      {/* Top Left: ID + HOT */}
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
                        <span className="px-2 py-0.5 rounded-md bg-black/80 text-xs font-mono font-bold text-amber-300 border border-white/10">
                          #{item.idListing || '-'}
                        </span>
                        {isHot && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
                            <Flame className="w-2.5 h-2.5 fill-white" />
                            HOT
                          </span>
                        )}
                      </div>

                      {/* Top Right: Toggle DONE */}
                      <div className="absolute top-2.5 right-2.5 z-10" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleToggleScheduleStatus(item)}
                          disabled={busyKey === `pasca-${item.no}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors shadow ${
                            isDone
                              ? 'bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400'
                              : 'bg-violet-500 text-white border-violet-300 hover:bg-emerald-500 hover:text-zinc-950'
                          }`}
                          title={isDone ? 'Klik untuk kembalikan ke Pending' : 'Tandai Edit Video Selesai (DONE)'}
                        >
                          {isDone ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          <span>{isDone ? 'DONE' : 'Tandai DONE'}</span>
                        </button>
                      </div>

                      {/* Bottom Overlay */}
                      <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2">
                        <div className="flex flex-wrap gap-1.5 pointer-events-none">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/90 text-white text-[10px] font-extrabold uppercase">
                            <Film className="w-2.5 h-2.5" /> EDIT VIDEO
                          </span>
                          {item.type && (
                            <span className="px-2 py-0.5 rounded-md bg-black/70 text-amber-300 text-[10px] font-semibold border border-white/15">
                              {item.type}
                            </span>
                          )}
                          {item.status && !isDone && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-400/25 text-amber-200 text-[10px] font-bold border border-amber-400/35">
                              {item.status}
                            </span>
                          )}
                        </div>

                        <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
                          <div className="text-sm font-extrabold text-white leading-snug line-clamp-2 flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>{item.lokasi || portal?.area || 'Lokasi belum diisi'}</span>
                          </div>
                          {item.tanggal && (
                            <div className="text-[11px] font-semibold text-amber-300">
                              📅 {formatIndoDate(item.tanggal)} {item.jam ? `• ${item.jam}` : ''}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-200 overlay-text-shadow pointer-events-none">
                          <span className="inline-flex items-center gap-1 capitalize font-semibold">
                            <User className="w-3 h-3 text-amber-400" /> {item.namaMe || portal?.agent || '-'}
                          </span>
                          {item.staff && (
                            <span className="text-[10px] text-zinc-300 bg-black/60 px-1.5 py-0.5 rounded border border-white/10">
                              Staff: {item.staff}
                            </span>
                          )}
                        </div>

                        {cleanId && (
                          <div className="pt-2 border-t border-white/15 grid grid-cols-4 gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => onOpenEditImages?.(cleanId)}
                              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/35 text-[10px] font-semibold text-sky-200"
                              title="Edit Foto Portal (Hapus, Tambah Slot, Replace Foto)"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => handleDownload(cleanId)}
                              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200"
                            >
                              <DownloadCloud className="w-3 h-3" />
                              <span>Unduh</span>
                            </button>
                            <button
                              onClick={() => onJumpToUpload(cleanId)}
                              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-400/35 text-[10px] font-semibold text-amber-200"
                            >
                              <UploadCloud className="w-3 h-3" />
                              <span>Upload</span>
                            </button>
                            <button
                              onClick={() => onJumpToMockup(cleanId)}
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
              })}
            </div>
          )
        ) : pascaTasks.length === 0 ? (
          <div className="py-20 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
            Semua task pasca-shoot sudah DONE! 🎉
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pascaTasks.map((item, idx) => {
              const cleanId = String(item.idListing || '').replace(/\D/g, '');
              const portal = cleanId ? portalMap[cleanId] : null;
              const isHot = Boolean(portal?.isHotListing);
              return (
                <div
                  key={`${item.no}-${item.idListing}-${idx}`}
                  onClick={() =>
                    cleanId &&
                    onOpenListingDetail?.({
                      id: cleanId,
                      thumbnail: portal?.thumbnail || '',
                      agent: portal?.agent || item.namaMe,
                      area: portal?.area || item.lokasi,
                      priceSale: portal?.priceSale || '',
                      priceRent: portal?.priceRent || '',
                      isHotListing: isHot,
                    })
                  }
                  className={`listing-card-perf surface-card rounded-2xl border border-white/[0.08] hover:border-amber-400/45 overflow-hidden ${
                    cleanId ? 'cursor-pointer' : ''
                  }`}
                >
                  <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
                    {portal?.thumbnail ? (
                      <img src={getCardThumbUrl(portal.thumbnail, portal._thumbRev)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs">
                        #{cleanId || item.lokasi}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
                      {cleanId && (
                        <span className="px-2 py-0.5 rounded-md bg-black/80 text-xs font-mono font-bold text-amber-300 border border-white/10">
                          #{cleanId}
                        </span>
                      )}
                      {isHot && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
                          <Flame className="w-2.5 h-2.5 fill-white" /> HOT
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5 z-10" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => handleMarkPascaDone(item)}
                        disabled={busyKey === `pasca-${item.no}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[10px] font-bold"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>SET DONE</span>
                      </button>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2">
                      <div className="flex flex-wrap gap-1.5 pointer-events-none">
                        <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold uppercase">
                          {item.status || 'Pending'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-black/70 text-zinc-200 text-[10px] font-semibold border border-white/15">
                          {item.type}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white overlay-text-shadow pointer-events-none">
                        {item.lokasi || portal?.area || 'Tanpa Lokasi'}
                      </div>
                      <div className="text-[11px] text-zinc-200 overlay-text-shadow pointer-events-none">
                        📅 {formatIndoDate(item.tanggal)} • 👤 {item.namaMe || '-'} • 🎬 {item.staff || '-'}
                      </div>
                      {cleanId && (
                        <div className="pt-2 border-t border-white/15 grid grid-cols-3 gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => onOpenEditImages?.(cleanId)}
                            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/35 text-[10px] font-semibold text-sky-200"
                            title="Edit Foto Portal (Hapus, Tambah Slot, Replace Foto)"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            onClick={() => handleDownload(cleanId)}
                            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 text-[10px] font-semibold text-emerald-200"
                          >
                            <DownloadCloud className="w-3 h-3" /> Unduh
                          </button>
                          <button
                            onClick={() => onJumpToUpload?.(cleanId)}
                            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 text-[10px] font-semibold text-amber-200"
                          >
                            <UploadCloud className="w-3 h-3" /> Upload
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
