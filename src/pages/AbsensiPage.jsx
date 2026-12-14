import React, { useState, useEffect, useCallback } from 'react';
import {
  UserCheck,
  RefreshCw,
  Search,
  Check,
  Loader2,
  Calendar,
  Users,
} from 'lucide-react';
import { MONTHS_ID } from '../utils/months';
import { getAgentAvatarUrl, findAgentContact } from '../utils/agents';
import { useAutoRefresh } from '../utils/useAutoRefresh';

export default function AbsensiPage({ addToast }) {
  const [monthIndex, setMonthIndex] = useState(new Date().getMonth());
  const [dates, setDates] = useState([]);
  const [marketingList, setMarketingList] = useState([]);
  const [dateTotals, setDateTotals] = useState([]);
  const [activeDateIdx, setActiveDateIdx] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState('');

  const loadAbsensi = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const res = await window.rwcApi.getAbsensi({ monthIndex, force: silent });
      if (res.ok) {
        setDates(res.dates || []);
        setMarketingList(res.marketingList || []);
        setDateTotals(res.dateTotals || []);
        if (!silent) setActiveDateIdx(0);
      } else if (!silent) {
        addToast({ type: 'error', title: 'Gagal Memuat Absensi', message: res.error });
      }
      if (!silent) setLoading(false);
    },
    [monthIndex, addToast]
  );

  useEffect(() => {
    loadAbsensi(false);
  }, [loadAbsensi]);

  useAutoRefresh(() => loadAbsensi(true), 45000, true);

  const handleToggle = async (me, dateIdx) => {
    const dateObj = dates[dateIdx];
    if (!dateObj) return;
    const currentPresent = Boolean(me.attendance?.[dateIdx]);
    const nextPresent = !currentPresent;
    const key = `${me.row}-${dateObj.colIndex}`;
    setUpdatingKey(key);

    // Optimistic update
    setMarketingList((prev) =>
      prev.map((m) => {
        if (m.row !== me.row) return m;
        const att = [...(m.attendance || [])];
        att[dateIdx] = nextPresent;
        return {
          ...m,
          attendance: att,
          totalHadirBulan: att.filter(Boolean).length,
        };
      })
    );

    const res = await window.rwcApi.updateAbsensi({
      row: me.row,
      col: dateObj.colIndex,
      present: nextPresent,
    });
    setUpdatingKey('');

    if (!res.ok) {
      // Revert on error
      loadAbsensi();
      addToast({ type: 'error', title: 'Gagal Sinkron Absensi', message: res.error });
    }
  };

  const filteredList = marketingList.filter((m) =>
    !query.trim() ? true : m.name.toLowerCase().includes(query.toLowerCase())
  );

  const activeDate = dates[activeDateIdx];
  const presentOnActiveDate = marketingList.filter((m) => m.attendance?.[activeDateIdx]).length;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0E1118]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-400" />
            <span>Absensi Weekly Meeting</span>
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

          <button
            onClick={loadAbsensi}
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
            const count = marketingList.filter((m) => m.attendance?.[idx]).length;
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

      {/* Attendance Matrix / Cards */}
      <div className="flex-1 overflow-y-auto p-6">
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
                  {filteredList.map((me) => {
                    const avatar = getAgentAvatarUrl(me.name);
                    const contact = findAgentContact(me.name);
                    return (
                    <tr key={me.row} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={avatar}
                            alt={me.name}
                            loading="lazy"
                            className="w-9 h-9 rounded-full object-cover border border-white/15 bg-zinc-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{me.name}</div>
                            {contact?.phone && (
                              <div className="text-[10px] font-mono text-zinc-500">{contact.phone}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      {dates.map((d, idx) => {
                        const present = Boolean(me.attendance?.[idx]);
                        const busy = updatingKey === `${me.row}-${d.colIndex}`;
                        return (
                          <td
                            key={d.colIndex}
                            className={`p-2.5 text-center ${
                              idx === activeDateIdx ? 'bg-amber-400/[0.03]' : ''
                            }`}
                          >
                            <button
                              onClick={() => handleToggle(me, idx)}
                              disabled={busy}
                              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center border transition-all ${
                                present
                                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 shadow-sm shadow-emerald-500/10'
                                  : 'bg-[#0B0D12] border-white/[0.08] text-zinc-600 hover:border-white/25 hover:text-zinc-300'
                              }`}
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                              ) : present ? (
                                <Check className="w-4 h-4 stroke-[3]" />
                              ) : null}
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
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
