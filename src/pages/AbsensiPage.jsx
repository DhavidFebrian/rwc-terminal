import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import {
  UserCheck,
  RefreshCw,
  Search,
  Check,
  Loader2,
  Calendar,
  Users,
  ExternalLink,
} from 'lucide-react';
import { MONTHS_ID } from '../utils/months';
import { getAgentAvatarUrl, findAgentContact } from '../utils/agents';
import { useAutoRefresh } from '../utils/useAutoRefresh';

const AbsensiRow = memo(function AbsensiRow({ me, dates, activeDateIdx, onToggle }) {
  return (
    <tr className="hover:bg-white/[0.025]" style={{ contain: 'layout style' }}>
      <td className="p-3">
        <div className="flex items-center gap-3">
          <img
            src={me._avatar}
            alt={me.name}
            loading="lazy"
            decoding="async"
            className="w-9 h-9 rounded-full object-cover border border-white/15 bg-zinc-900 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-semibold text-white truncate">{me.name}</div>
            {me._phone && (
              <div className="text-[10px] font-mono text-zinc-500">{me._phone}</div>
            )}
          </div>
        </div>
      </td>
      {dates.map((d, idx) => {
        const present = Boolean(me.attendance?.[idx]);
        return (
          <td
            key={d.colIndex}
            className={`p-2.5 text-center ${
              idx === activeDateIdx ? 'bg-amber-400/[0.03]' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => onToggle(me.row, idx, d.colIndex)}
              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center border transition-colors ${
                present
                  ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                  : 'bg-[#0B0D12] border-white/[0.08] text-zinc-600 hover:border-white/25 hover:text-zinc-300'
              }`}
            >
              {present ? <Check className="w-4 h-4 stroke-[3]" /> : null}
            </button>
          </td>
        );
      })}
      <td className="p-3.5 text-center">
        <span className="px-2.5 py-1 rounded-full bg-white/[0.06] font-mono font-bold text-zinc-200">
          {me.totalHadirBulan}
        </span>
      </td>
    </tr>
  );
});

export default function AbsensiPage({ addToast, isDetached = false }) {
  const [monthIndex, setMonthIndex] = useState(new Date().getMonth());
  const [dates, setDates] = useState([]);
  const [marketingList, setMarketingList] = useState([]);
  const [activeDateIdx, setActiveDateIdx] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [syncingCount, setSyncingCount] = useState(0);

  // Sticky optimistic overrides so background auto-refresh NEVER bounces back a fresh checkmark
  // key: `${row}::${dateIdx}` -> { value: boolean, inFlight: boolean, settledAt: number }
  const overridesRef = useRef(new Map());
  const writeQueueRef = useRef(Promise.resolve());
  const marketingListRef = useRef([]);
  marketingListRef.current = marketingList;

  const applyOverridesAndMeta = useCallback((rawList) => {
    const now = Date.now();
    // Prune overrides that settled > 10s ago
    for (const [k, ov] of overridesRef.current.entries()) {
      if (!ov.inFlight && ov.settledAt > 0 && now - ov.settledAt > 10000) {
        overridesRef.current.delete(k);
      }
    }

    return (rawList || []).map((m) => {
      const contact = findAgentContact(m.name);
      const att = [...(m.attendance || [])];
      let modified = false;
      for (let idx = 0; idx < att.length; idx++) {
        const ov = overridesRef.current.get(`${m.row}::${idx}`);
        if (ov) {
          att[idx] = ov.value;
          modified = true;
        }
      }
      return {
        ...m,
        attendance: att,
        totalHadirBulan: modified ? att.filter(Boolean).length : m.totalHadirBulan,
        _avatar: getAgentAvatarUrl(m.name),
        _phone: contact?.phone || '',
      };
    });
  }, []);

  const loadAbsensi = useCallback(
    async (silent = false) => {
      // Never overwrite UI with stale server poll while user writes are actively in-flight
      if (silent) {
        for (const ov of overridesRef.current.values()) {
          if (ov.inFlight) return;
        }
      }
      if (!silent) setLoading(true);
      const res = await window.rwcApi.getAbsensi({ monthIndex, force: silent });
      if (res.ok) {
        setDates(res.dates || []);
        setMarketingList(applyOverridesAndMeta(res.marketingList || []));
        if (!silent) setActiveDateIdx(0);
      } else if (!silent) {
        addToast({ type: 'error', title: 'Gagal Memuat Absensi', message: res.error });
      }
      if (!silent) setLoading(false);
    },
    [monthIndex, addToast, applyOverridesAndMeta]
  );

  useEffect(() => {
    overridesRef.current.clear();
    loadAbsensi(false);
  }, [loadAbsensi]);

  useAutoRefresh(() => loadAbsensi(true), 15000, true);

  const handleToggle = useCallback(
    (row, dateIdx, colIndex) => {
      const targetMe = marketingListRef.current.find((m) => m.row === row);
      if (!targetMe) return;
      const nextPresent = !Boolean(targetMe.attendance?.[dateIdx]);
      const ovKey = `${row}::${dateIdx}`;

      // 1. Lock override immediately so auto-refresh can NEVER bounce this cell back
      overridesRef.current.set(ovKey, {
        value: nextPresent,
        inFlight: true,
        settledAt: 0,
      });

      // 2. 0ms optimistic update (only the single clicked AbsensiRow re-renders!)
      setMarketingList((prev) =>
        prev.map((m) => {
          if (m.row !== row) return m;
          const att = [...(m.attendance || [])];
          att[dateIdx] = nextPresent;
          return {
            ...m,
            attendance: att,
            totalHadirBulan: att.filter(Boolean).length,
          };
        })
      );

      // 3. Serialize Google Sheets writes with 1x auto-retry so rapid clicks never collide or drop
      setSyncingCount((c) => c + 1);
      writeQueueRef.current = writeQueueRef.current
        .then(async () => {
          let res = await window.rwcApi.updateAbsensi({
            row,
            col: colIndex,
            present: nextPresent,
          });
          if (!res?.ok) {
            await new Promise((r) => setTimeout(r, 400));
            res = await window.rwcApi.updateAbsensi({
              row,
              col: colIndex,
              present: nextPresent,
            });
          }
          const latestOv = overridesRef.current.get(ovKey);
          if (res?.ok) {
            if (latestOv && latestOv.value === nextPresent) {
              overridesRef.current.set(ovKey, {
                value: nextPresent,
                inFlight: false,
                settledAt: Date.now(),
              });
            }
          } else {
            if (latestOv && latestOv.value === nextPresent) {
              overridesRef.current.delete(ovKey);
            }
            addToast({ type: 'error', title: 'Gagal Sinkron Absensi', message: res?.error || 'Koneksi gagal.' });
            loadAbsensi(true);
          }
        })
        .catch(() => {})
        .finally(() => {
          setSyncingCount((c) => Math.max(0, c - 1));
        });
    },
    [addToast, loadAbsensi]
  );

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return marketingList;
    return marketingList.filter((m) => m.name.toLowerCase().includes(q));
  }, [marketingList, query]);

  const presentOnActiveDate = useMemo(
    () => marketingList.filter((m) => m.attendance?.[activeDateIdx]).length,
    [marketingList, activeDateIdx]
  );

  const dateCounts = useMemo(
    () => dates.map((_, idx) => marketingList.filter((m) => m.attendance?.[idx]).length),
    [dates, marketingList]
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0E1118]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-400" />
            <span>Absensi Weekly Meeting</span>
            {syncingCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-[10px] font-semibold text-amber-300">
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                Menyimpan ({syncingCount})
              </span>
            )}
          </h1>
          <p className="text-xs text-zinc-400">
            Centang kehadiran Marketing Executive (ME) — sinkron otomatis ke Google Sheets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={monthIndex}
            onChange={(e) => setMonthIndex(Number(e.target.value))}
            className="h-9 px-3 rounded-xl bg-[#12151E] border border-white/10 text-xs text-white outline-none focus:border-amber-400/50"
          >
            {MONTHS_ID.map((m, idx) => (
              <option key={m} value={idx} className="bg-[#12151E]">
                {m} {new Date().getFullYear()}
              </option>
            ))}
          </select>

          {!isDetached && (
            <button
              type="button"
              onClick={() => window.rwcApi?.openDetachedWindow?.('absensi')}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/30 text-xs font-semibold transition-colors"
              title="Buka Absensi di window terpisah agar bisa digeser ke monitor lain"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Window Baru</span>
            </button>
          )}

          <button
            onClick={() => loadAbsensi(false)}
            disabled={loading}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Date Selector & Search */}
      <div className="px-6 py-3 bg-[#0E1118]/40 border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {dates.map((d, idx) => {
            const count = dateCounts[idx] || 0;
            const active = idx === activeDateIdx;
            return (
              <button
                key={d.colIndex}
                onClick={() => setActiveDateIdx(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-amber-400 text-zinc-950 border-amber-300'
                    : 'bg-[#12151E] text-zinc-300 border-white/[0.07] hover:border-white/20'
                }`}
              >
                <Calendar className="w-3 h-3" />
                <span>{d.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    active ? 'bg-zinc-950/20 text-zinc-950' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Hadir: <strong className="text-emerald-400">{presentOnActiveDate}</strong> / {marketingList.length}
            </span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama ME..."
              className="w-44 h-8 pl-8 pr-3 rounded-lg bg-[#0B0D12] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
          </div>
        </div>
      </div>

      {/* Smooth 60-120fps Attendance Matrix */}
      <div className="flex-1 overflow-y-auto smooth-scroll p-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Memuat absensi bulan {MONTHS_ID[monthIndex]}...</span>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#12151E] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#0E1118] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="p-3.5">Marketing Executive</th>
                    {dates.map((d, idx) => (
                      <th
                        key={d.colIndex}
                        className={`p-3.5 text-center ${
                          idx === activeDateIdx ? 'text-amber-300 bg-amber-400/[0.05]' : ''
                        }`}
                      >
                        {d.label}
                      </th>
                    ))}
                    <th className="p-3.5 text-center">Total Bulan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {filteredList.map((me) => (
                    <AbsensiRow
                      key={me.row}
                      me={me}
                      dates={dates}
                      activeDateIdx={activeDateIdx}
                      onToggle={handleToggle}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
