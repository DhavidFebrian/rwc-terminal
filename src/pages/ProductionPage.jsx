import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  CalendarClock,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  Wand2,
  Loader2,
  X,
  Save,
  DownloadCloud,
  UploadCloud,
  Instagram,
  Flame,
  MapPin,
  User,
} from 'lucide-react';
import { getMonthOptions, getCurrentSheetName, formatIndoDate, detectSessionType } from '../utils/months';
import { useAutoRefresh } from '../utils/useAutoRefresh';
import {
  portalCardCache,
  schedulesSheetCache,
  seedPortalCards,
  getPortalSnapshot,
} from '../utils/pageCache';

const EMPTY_SCHEDULE = {
  idListing: '',
  namaMe: '',
  lokasi: '',
  tanggal: new Date().toISOString().slice(0, 10),
  jam: '10:00',
  staff: 'David',
  type: 'Foto',
  status: 'Pending',
};

function isTypeDone(item) {
  return String(item?.type || '').toLowerCase().includes('done');
}

const ProductionCard = memo(function ProductionCard({
  item,
  portal,
  busyToggle,
  onOpenDetail,
  onToggleTypeDone,
  onEdit,
  onDelete,
  onDownload,
  onUpload,
  onMockup,
}) {
  const doneByType = isTypeDone(item);
  const session = detectSessionType(item.type);
  const cleanId = String(item.idListing || '').replace(/\D/g, '');
  const isHot = Boolean(portal?.isHotListing);

  return (
    <div
      onClick={() =>
        cleanId &&
        onOpenDetail?.({
          id: cleanId,
          thumbnail: portal?.thumbnail || '',
          agent: portal?.agent || item.namaMe,
          area: portal?.area || item.lokasi,
          kt: portal?.kt || '',
          km: portal?.km || '',
          ownership: portal?.ownership || '',
          priceSale: portal?.priceSale || '',
          priceRent: portal?.priceRent || '',
          propertyTypes: portal?.propertyTypes || (item.type ? [item.type] : []),
          isHotListing: isHot,
        })
      }
      onMouseEnter={() => cleanId && window.rwcApi?.prefetchDetail?.(cleanId)}
      className={`listing-card-perf surface-card rounded-2xl border overflow-hidden transition-colors ${
        cleanId ? 'cursor-pointer' : ''
      } ${
        doneByType
          ? 'border-emerald-500/35 hover:border-amber-400/45'
          : 'border-white/[0.08] hover:border-amber-400/50'
      }`}
    >
      <div className="relative aspect-[3/4] bg-[#06080D] overflow-hidden flex items-center justify-center">
        {portal?.thumbnail ? (
          <img
            src={portal.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1.5 px-4 text-center">
            <CalendarClock className="w-8 h-8 opacity-40" />
            <span className="font-semibold text-zinc-400">{item.lokasi || `#${cleanId || '-'}`}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none" />

        {/* Top Left: ID + HOT + Type Done Toggle */}
        <div
          className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 z-10 max-w-[68%]"
          onClick={(e) => e.stopPropagation()}
        >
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
          <button
            onClick={() => onToggleTypeDone(item)}
            disabled={busyToggle}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
              doneByType
                ? 'bg-emerald-500/90 border-emerald-400 text-zinc-950'
                : 'bg-amber-400/90 border-amber-300 text-zinc-950 hover:bg-amber-300'
            }`}
            title={doneByType ? 'Klik untuk ubah ke Aktif' : 'Klik untuk tandai Done'}
          >
            {doneByType ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            <span>{doneByType ? 'DONE' : 'AKTIF'}</span>
          </button>
        </div>

        {/* Top Right: Edit & Delete */}
        <div
          className="absolute top-2.5 right-2.5 flex items-center gap-1 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onEdit(item)}
            className="p-1.5 rounded-lg bg-black/75 border border-white/10 text-zinc-200 hover:text-white"
            title="Edit Jadwal"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(item)}
            className="p-1.5 rounded-lg bg-black/75 border border-white/10 text-zinc-300 hover:text-rose-400"
            title="Hapus Jadwal"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom Overlay */}
        <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2">
          <div className="flex flex-wrap gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold uppercase">
              {item.type || 'Foto'}
            </span>
            {session.tags.map((t) => (
              <span
                key={t.key}
                className="px-1.5 py-0.5 rounded-md bg-black/70 text-zinc-100 text-[10px] font-semibold border border-white/15"
              >
                {t.label}
              </span>
            ))}
          </div>

          <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
            <div className="text-sm font-extrabold text-white leading-snug line-clamp-2 flex items-start gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>{item.lokasi || portal?.area || 'Lokasi belum diisi'}</span>
            </div>
            <div className="text-[11px] font-semibold text-amber-300">
              📅 {formatIndoDate(item.tanggal)} {item.jam ? `• ${item.jam}` : ''}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-200 overlay-text-shadow pointer-events-none">
            <span className="inline-flex items-center gap-1 capitalize font-semibold">
              <User className="w-3 h-3 text-amber-400" /> {item.namaMe || '-'}
            </span>
            <span>🎬 {item.staff || '-'}</span>
          </div>

          {cleanId && (
            <div
              className="pt-2 border-t border-white/15 grid grid-cols-3 gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => onDownload(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200"
              >
                <DownloadCloud className="w-3 h-3" /> Unduh
              </button>
              <button
                onClick={() => onUpload?.(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-400/35 text-[10px] font-semibold text-amber-200"
              >
                <UploadCloud className="w-3 h-3" /> Upload
              </button>
              <button
                onClick={() => onMockup?.(cleanId)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-pink-500/25 hover:bg-pink-500/40 border border-pink-400/35 text-[10px] font-semibold text-pink-200"
              >
                <Instagram className="w-3 h-3" /> Mockup
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default function ProductionPage({ addToast, settings, onJumpToUpload, onJumpToMockup, onOpenListingDetail }) {
  const monthOptions = getMonthOptions(new Date().getFullYear());
  const [sheetName, setSheetName] = useState(getCurrentSheetName());
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'AKTIF' | 'DONE'
  const [staffFilter, setStaffFilter] = useState('ALL');

  const [schedules, setSchedules] = useState(() => schedulesSheetCache.get(getCurrentSheetName()) || []);
  const [portalMap, setPortalMap] = useState(() => getPortalSnapshot());
  const fetchedIdsRef = useRef(new Set(Array.from(portalCardCache.keys())));
  const [loading, setLoading] = useState(() => !schedulesSheetCache.has(getCurrentSheetName()));
  const [busyKey, setBusyKey] = useState('');

  const [scheduleModal, setScheduleModal] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      const cached = schedulesSheetCache.get(sheetName);
      if (cached && !silent) {
        setSchedules(cached);
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }
      const res = await window.rwcApi.getSchedules({ sheetName, force: silent });
      if (res.ok) {
        const list = res.schedules || [];
        schedulesSheetCache.set(sheetName, list);
        setSchedules(list);
      } else if (!silent) {
        addToast({ type: 'error', title: 'Gagal Memuat Spreadsheet', message: res.error });
      }
      setLoading(false);
    },
    [sheetName, addToast]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Silent auto-refresh every 60s
  useAutoRefresh(() => loadData(true), 60000, true);

  // Batch-fetch portal thumbnails once per ID
  useEffect(() => {
    const missing = Array.from(
      new Set(
        schedules
          .map((s) => String(s.idListing || '').replace(/\D/g, ''))
          .filter((id) => id && !fetchedIdsRef.current.has(id))
      )
    );
    if (missing.length === 0) return;
    missing.forEach((id) => fetchedIdsRef.current.add(id));

    window.rwcApi
      .fetchListings({ rawListingIds: missing.join(','), pageSize: 100, pageNumber: 1 })
      .then((res) => {
        if (!res.ok || !res.listings) return;
        seedPortalCards(res.listings);
        setPortalMap((prev) => {
          const next = { ...prev };
          res.listings.forEach((p) => {
            next[String(p.id)] = p;
          });
          return next;
        });
      });
  }, [schedules]);

  const handleAutoFillFromPortal = async (idListing) => {
    const cleanId = String(idListing || '').replace(/\D/g, '');
    if (!cleanId) return;
    setLookingUp(true);
    const cachedCard = portalCardCache.get(cleanId);
    const [lookupRes, cardRes] = await Promise.all([
      window.rwcApi.lookupListing(cleanId).catch(() => ({ ok: false })),
      cachedCard?.area
        ? Promise.resolve({ ok: true, listings: [cachedCard] })
        : window.rwcApi.fetchListings({ rawListingIds: cleanId, pageSize: 1, pageNumber: 1 }).catch(() => ({ ok: false })),
    ]);
    setLookingUp(false);

    const card = cardRes?.ok && cardRes.listings?.[0] ? cardRes.listings[0] : cachedCard;
    if (card) seedPortalCards([card]);

    if ((lookupRes?.ok && (lookupRes.listing || lookupRes.detail)) || card) {
      // Collect ALL marketing executive names (supports 2, 3+ MEs)
      const detailAgents = (lookupRes?.detail?.agents || [])
        .map((a) => String(a.name || '').trim())
        .filter(Boolean);
      const allAgents =
        detailAgents.length > 0
          ? Array.from(new Set(detailAgents)).join(' / ')
          : card?.agent || lookupRes?.listing?.agent || '';

      // Pick ONLY clean Area/Location name (never full long listing title)
      let cleanArea = String(card?.area || lookupRes?.listing?.area || '').trim();
      if (!cleanArea && lookupRes?.detail?.title) {
        const m = String(lookupRes.detail.title).match(/\bdi\s+([^,|•\n]{3,45})/i);
        if (m) cleanArea = m[1].trim();
      }

      setScheduleModal((prev) =>
        prev
          ? {
              ...prev,
              data: {
                ...prev.data,
                namaMe: allAgents || prev.data.namaMe,
                lokasi: cleanArea || prev.data.lokasi,
              },
            }
          : prev
      );
      addToast({
        type: 'success',
        title: `Auto-Fill #${cleanId}`,
        message: `${allAgents || '-'} • ${cleanArea || 'Area belum tersedia'}`,
      });
    } else {
      addToast({ type: 'info', title: 'Tidak ditemukan di portal', message: 'Isi Nama ME & Lokasi secara manual.' });
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleModal) return;
    const { mode, data, original } = scheduleModal;
    setBusyKey('save-schedule');
    const payload =
      mode === 'add'
        ? { action: 'add', sheetName, ...data, source: 'RWC Terminal' }
        : {
            action: 'edit',
            sheetName,
            ...data,
            originalIdListing: original?.idListing || '',
            originalNamaMe: original?.namaMe || '',
            originalTanggal: original?.tanggal || '',
            originalJam: original?.jam || '',
            source: original?.source || 'RWC Terminal',
          };

    const res = await window.rwcApi.mutateSchedule(payload);
    setBusyKey('');
    if (res.ok) {
      addToast({
        type: 'success',
        title: mode === 'add' ? 'Jadwal Ditambahkan' : 'Jadwal Diperbarui',
        message: `Sinkron ke Google Sheets (${sheetName}).`,
      });
      setScheduleModal(null);
      loadData(false);
    } else {
      addToast({ type: 'error', title: 'Gagal Menyimpan', message: res.error });
    }
  };

  // Toggle Done prefix on `type` (e.g. "Foto" <-> "Done Foto")
  const handleToggleTypeDone = useCallback(
    async (item) => {
      const curType = String(item.type || 'Foto').trim();
      const alreadyDone = isTypeDone(item);
      const nextType = alreadyDone ? curType.replace(/^done\s+/i, '').trim() || 'Foto' : `Done ${curType}`;
      const key = `toggle-${item.no}-${item.idListing}`;
      setBusyKey(key);
      const res = await window.rwcApi.mutateSchedule({
        action: 'edit',
        sheetName,
        ...item,
        type: nextType,
        originalIdListing: item.idListing,
        originalNamaMe: item.namaMe,
        originalTanggal: item.tanggal,
        originalJam: item.jam,
      });
      setBusyKey('');
      if (res.ok) {
        setSchedules((prev) =>
          prev.map((s) =>
            s.no === item.no && s.idListing === item.idListing && s.tanggal === item.tanggal
              ? { ...s, type: nextType }
              : s
          )
        );
        addToast({ type: 'success', title: 'Tipe Sesi Diperbarui', message: `${item.lokasi || item.idListing} → ${nextType}` });
      } else {
        addToast({ type: 'error', title: 'Gagal Update', message: res.error });
      }
    },
    [sheetName, addToast]
  );

  const handleDeleteSchedule = useCallback(
    async (item) => {
      if (!window.confirm(`Hapus jadwal #${item.idListing || item.namaMe} (${item.tanggal}) dari spreadsheet?`)) return;
      const res = await window.rwcApi.mutateSchedule({
        action: 'delete',
        sheetName,
        ...item,
        originalIdListing: item.idListing,
        originalNamaMe: item.namaMe,
        originalTanggal: item.tanggal,
        originalJam: item.jam,
      });
      if (res.ok) {
        addToast({ type: 'success', title: 'Jadwal Dihapus', message: 'Data dihapus dari Google Sheets.' });
        loadData(false);
      } else {
        addToast({ type: 'error', title: 'Gagal Menghapus', message: res.error });
      }
    },
    [sheetName, addToast, loadData]
  );

  const handleQuickDownload = useCallback(
    async (id) => {
      const res = await window.rwcApi.downloadListingPhotos(id, settings?.downloadDir);
      if (res.ok) {
        addToast({ type: 'success', title: `Foto #${id} Terunduh`, message: `${res.count} foto tersimpan.`, openPath: res.outDir });
      } else {
        addToast({ type: 'error', title: `Gagal Unduh #${id}`, message: res.error });
      }
    },
    [settings?.downloadDir, addToast]
  );

  const staffOptions = Array.from(
    new Set(
      schedules
        .flatMap((s) => String(s.staff || '').split(/[,/&+]+/))
        .map((n) => n.trim())
        .filter(Boolean)
    )
  ).sort();

  const filteredSchedules = schedules.filter((s) => {
    const done = isTypeDone(s);
    if (statusFilter === 'DONE' && !done) return false;
    if (statusFilter === 'AKTIF' && done) return false;
    if (staffFilter !== 'ALL' && !String(s.staff || '').toLowerCase().includes(staffFilter.toLowerCase())) {
      return false;
    }
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${s.idListing} ${s.namaMe} ${s.lokasi} ${s.staff} ${s.type} ${s.tanggal}`.toLowerCase().includes(q);
  });

  const activeSchedules = filteredSchedules.filter((s) => !isTypeDone(s));
  const doneSchedules = filteredSchedules.filter((s) => isTypeDone(s));

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#080A0F]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0D1018] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-amber-400" />
            <span>Jadwal Produksi</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Aktif: <strong className="text-amber-300">{activeSchedules.length}</strong> • Done:{' '}
            <strong className="text-emerald-400">{doneSchedules.length}</strong> • {sheetName} • Auto-refresh aktif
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
            onClick={() => setScheduleModal({ mode: 'add', data: { ...EMPTY_SCHEDULE } })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors shadow-lg shadow-amber-500/15"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Jadwal</span>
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

      {/* Filter Bar */}
      <div className="px-6 py-3 bg-[#0D1018]/50 border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-xs">
          {[
            { id: 'ALL', label: `Semua (${filteredSchedules.length})` },
            { id: 'AKTIF', label: `Aktif (${activeSchedules.length})` },
            { id: 'DONE', label: `Sudah Done (${doneSchedules.length})` },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                statusFilter === st.id ? 'bg-amber-400 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-zinc-200 outline-none focus:border-amber-400/50"
          >
            <option value="ALL" className="bg-[#12151E]">Semua Staff</option>
            {staffOptions.map((st) => (
              <option key={st} value={st} className="bg-[#12151E]">
                Staff: {st}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ID, ME, lokasi, staff..."
              className="w-52 h-8 pl-8 pr-3 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto smooth-scroll p-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Sinkronisasi Jadwal Produksi ({sheetName})...</span>
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="py-20 text-center rounded-2xl bg-[#10131C] border border-white/[0.06] text-xs text-zinc-500">
            Belum ada jadwal produksi untuk filter ini.
          </div>
        ) : (
          <div className="space-y-8">
            {[
              { key: 'active', title: 'Jadwal Aktif (Belum Done)', dot: 'bg-amber-400', items: activeSchedules },
              { key: 'done', title: 'Sudah DONE (Tipe Sesi Done)', dot: 'bg-emerald-400', items: doneSchedules },
            ]
              .filter((sec) => sec.items.length > 0)
              .map((sec) => (
                <div key={sec.key} className="space-y-3">
                  <div className="flex items-center gap-2 px-1">
                    <span className={`w-2 h-2 rounded-full ${sec.dot}`} />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">{sec.title}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[10px] font-bold text-zinc-300">
                      {sec.items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {sec.items.map((item, idx) => {
                      const cleanId = String(item.idListing || '').replace(/\D/g, '');
                      return (
                        <ProductionCard
                          key={`${sec.key}-${item.no}-${item.idListing}-${idx}`}
                          item={item}
                          portal={cleanId ? portalMap[cleanId] : null}
                          busyToggle={busyKey === `toggle-${item.no}-${item.idListing}`}
                          onOpenDetail={onOpenListingDetail}
                          onToggleTypeDone={handleToggleTypeDone}
                          onEdit={(it) => setScheduleModal({ mode: 'edit', data: { ...it }, original: it })}
                          onDelete={handleDeleteSchedule}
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
        )}
      </div>

      {/* Add/Edit Schedule Modal */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveSchedule}
            className="w-full max-w-lg bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {scheduleModal.mode === 'add' ? 'Tambah Jadwal Produksi' : 'Edit Jadwal Produksi'}
              </h3>
              <button
                type="button"
                onClick={() => setScheduleModal(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-zinc-400 font-medium mb-1">ID Listing</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scheduleModal.data.idListing}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, idListing: e.target.value } })
                    }
                    placeholder="Contoh: 13232"
                    className="flex-1 h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white font-mono outline-none focus:border-amber-400/50"
                  />
                  <button
                    type="button"
                    onClick={() => handleAutoFillFromPortal(scheduleModal.data.idListing)}
                    disabled={lookingUp}
                    className="inline-flex items-center gap-1.5 px-3 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/25 font-semibold"
                  >
                    {lookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    <span>Auto-Fill</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Nama ME</label>
                  <input
                    type="text"
                    value={scheduleModal.data.namaMe}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, namaMe: e.target.value } })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Lokasi / Area</label>
                  <input
                    type="text"
                    value={scheduleModal.data.lokasi}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, lokasi: e.target.value } })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Tanggal (Klik untuk Kalender)</label>
                  <input
                    type="date"
                    value={scheduleModal.data.tanggal}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch {}
                    }}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, tanggal: e.target.value } })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50 cursor-pointer [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Jam (Pilih / Ketik Manual)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      list="rwc-jam-presets"
                      value={scheduleModal.data.jam}
                      onChange={(e) =>
                        setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, jam: e.target.value } })
                      }
                      placeholder="10:00"
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white font-mono outline-none focus:border-amber-400/50"
                    />
                    <input
                      type="time"
                      aria-label="Pilih jam"
                      value={/^\d{2}:\d{2}$/.test(scheduleModal.data.jam || '') ? scheduleModal.data.jam : ''}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch {}
                      }}
                      onChange={(e) =>
                        setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, jam: e.target.value } })
                      }
                      className="w-10 h-9 px-1.5 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50 cursor-pointer [color-scheme:dark]"
                      title="Pilih jam dari jam picker"
                    />
                  </div>
                  <datalist id="rwc-jam-presets">
                    {['08:00', '09:00', '09:30', '10:00', '10:30', '11:00', '13:00', '13:30', '14:00', '14:30', '15:00', '16:00', '17:00'].map((tm) => (
                      <option key={tm} value={tm} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Staff</label>
                  <select
                    value={scheduleModal.data.staff || 'David'}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, staff: e.target.value } })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50"
                  >
                    {Array.from(
                      new Set(
                        ['David', 'Alan', 'David, Alan', scheduleModal.data.staff].filter(Boolean)
                      )
                    ).map((st) => (
                      <option key={st} value={st} className="bg-[#12151E]">
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Tipe Sesi</label>
                  <select
                    value={scheduleModal.data.type}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, type: e.target.value } })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50"
                  >
                    {['Foto', 'Foto + Video', 'Foto + Drone', 'Done Foto', 'Done Foto + Video', 'Done Foto + Drone'].map(
                      (opt) => (
                        <option key={opt} value={opt} className="bg-[#12151E]">
                          {opt}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Status</label>
                  <input
                    type="text"
                    list="rwc-status-presets"
                    value={scheduleModal.data.status}
                    onChange={(e) =>
                      setScheduleModal({ ...scheduleModal, data: { ...scheduleModal.data, status: e.target.value } })
                    }
                    placeholder="Pending / DONE"
                    className="w-full h-9 px-3 rounded-lg bg-[#080A0F] border border-white/10 text-white outline-none focus:border-amber-400/50"
                  />
                  <datalist id="rwc-status-presets">
                    <option value="Pending" />
                    <option value="DONE" />
                  </datalist>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#0D1018] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleModal(null)}
                className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-schedule'}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950"
              >
                {busyKey === 'save-schedule' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Simpan ke Sheets</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
