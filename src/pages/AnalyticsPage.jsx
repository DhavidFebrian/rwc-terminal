import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  RefreshCw,
  Copy,
  Send,
  Loader2,
  Camera,
  Video,
  Plane,
  Instagram,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { getMonthOptions, getCurrentSheetName, formatIndoDate, detectSessionType } from '../utils/months';
import { useAutoRefresh } from '../utils/useAutoRefresh';

function isPostedIg(val) {
  const v = String(val || '').trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === 'ya' || v === 'posted' || v === 'done' || v === '✓' || v === 'v' || v === '1';
}

export default function AnalyticsPage({ addToast }) {
  const monthOptions = getMonthOptions(new Date().getFullYear());
  const [sheetName, setSheetName] = useState(getCurrentSheetName());
  const [reportTab, setReportTab] = useState('production'); // 'production' | 'meeting'

  const [schedules, setSchedules] = useState([]);
  const [meetingListings, setMeetingListings] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const [sRes, mRes] = await Promise.all([
        window.rwcApi.getSchedules({ sheetName, force: silent }),
        window.rwcApi.getWeeklyMeeting({ sheetName, force: silent }),
      ]);
      if (sRes.ok) setSchedules(sRes.schedules || []);
      if (mRes.ok) setMeetingListings(mRes.listings || []);
      if (!silent && !sRes.ok && !mRes.ok) {
        addToast({ type: 'error', title: 'Gagal Memuat Analitik', message: sRes.error || mRes.error });
      }
      if (!silent) setLoading(false);
    },
    [sheetName, addToast]
  );

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  useAutoRefresh(() => loadAll(true), 45000, true);

  // Production session counts & chronological grouping
  const productionStats = useMemo(() => {
    let foto = 0;
    let video = 0;
    let drone = 0;
    const byDate = new Map();

    const sorted = [...schedules].sort((a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')));
    for (const s of sorted) {
      const det = detectSessionType(s.type);
      if (det.hasFoto) foto++;
      if (det.hasVideo) video++;
      if (det.hasDrone) drone++;

      const d = s.tanggal || 'Tanpa Tanggal';
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push({ ...s, det });
    }

    return {
      total: schedules.length,
      foto,
      video,
      drone,
      groups: Array.from(byDate.entries()),
    };
  }, [schedules]);

  // Meeting IG stats
  const meetingStats = useMemo(() => {
    const total = meetingListings.length;
    const posted = meetingListings.filter((l) => isPostedIg(l.postingIg));
    const pending = meetingListings.filter((l) => !isPostedIg(l.postingIg));
    const pct = total > 0 ? Math.round((posted.length / total) * 100) : 0;
    return { total, posted, pending, pct };
  }, [meetingListings]);

  // WhatsApp formatted report
  const waReportText = useMemo(() => {
    if (reportTab === 'production') {
      const lines = [`*Update Foto David - Alan Bulan ${sheetName}*`, ''];
      let globalNum = 1;
      for (const [date, items] of productionStats.groups) {
        lines.push(`*${formatIndoDate(date)}*`);
        for (const item of items) {
          const cleanId = String(item.idListing || '').replace(/\D/g, '');
          const loc = item.lokasi || item.namaMe || 'Lokasi belum diisi';
          const sessionStr = item.det.tags.map((t) => t.label).join(' + ');
          lines.push(`${globalNum}. ${loc} (${sessionStr}) — ME: ${item.namaMe || '-'}`);
          if (cleanId) {
            lines.push(`   https://raywhitecipete.net/ListingView/Detail/${cleanId}`);
          }
          globalNum++;
        }
        lines.push('');
      }
      lines.push(`*Ringkasan ${sheetName}:*`);
      lines.push(`📸 Sesi Foto: ${productionStats.foto}`);
      lines.push(`📹 Sesi Video: ${productionStats.video}`);
      lines.push(`🛸 Sesi Drone: ${productionStats.drone}`);
      lines.push(`Total Jadwal: ${productionStats.total}`);
      return lines.join('\n');
    } else {
      const lines = [
        `*Rekap Weekly Meeting & Status Instagram — ${sheetName}*`,
        '',
        `📊 Total Listing: ${meetingStats.total}`,
        `✅ Sudah Posting IG: ${meetingStats.posted.length} (${meetingStats.pct}%)`,
        `⏳ Pending IG: ${meetingStats.pending.length}`,
        '',
      ];
      if (meetingStats.pending.length > 0) {
        lines.push('*Daftar Listing Pending IG:*');
        meetingStats.pending.forEach((item, i) => {
          const cleanId = String(item.idListing || '').replace(/\D/g, '');
          lines.push(
            `${i + 1}. #${item.idListing} — ${item.namaMe || '-'} ${item.keterangan ? `[${item.keterangan}]` : ''}`
          );
          if (cleanId) {
            lines.push(`   https://raywhitecipete.net/ListingView/Detail/${cleanId}`);
          }
        });
      }
      return lines.join('\n');
    }
  }, [reportTab, sheetName, productionStats, meetingStats]);

  const handleCopyReport = () => {
    navigator.clipboard.writeText(waReportText);
    addToast({ type: 'success', title: 'Laporan Disalin', message: 'Siap di-paste ke grup WhatsApp!' });
  };

  const handleOpenWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(waReportText)}`;
    window.rwcApi?.openExternal(url);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0E1118]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-400" />
            <span>Ringkasan Analisis & Laporan WhatsApp</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Statistik sesi produksi, progres posting Instagram, dan generator laporan otomatis.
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
            onClick={loadAll}
            disabled={loading}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Menghitung statistik {sheetName}...</span>
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-[#12151E] border border-white/[0.07]">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Sesi Foto</span>
                  <Camera className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-2">{productionStats.foto}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">dari {productionStats.total} jadwal</div>
              </div>

              <div className="p-4 rounded-2xl bg-[#12151E] border border-white/[0.07]">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Sesi Video / Reels</span>
                  <Video className="w-4 h-4 text-violet-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-2">{productionStats.video}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">deteksi otomatis</div>
              </div>

              <div className="p-4 rounded-2xl bg-[#12151E] border border-white/[0.07]">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Sesi Drone</span>
                  <Plane className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-2">{productionStats.drone}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">aerial shoot</div>
              </div>

              <div className="p-4 rounded-2xl bg-[#12151E] border border-white/[0.07]">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Progres Posting IG</span>
                  <Instagram className="w-4 h-4 text-pink-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-2">{meetingStats.pct}%</div>
                <div className="w-full h-1.5 rounded-full bg-white/[0.07] mt-2 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                    style={{ width: `${meetingStats.pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {meetingStats.posted.length} posted • {meetingStats.pending.length} pending
                </div>
              </div>
            </div>

            {/* Split View: Chronological List + WhatsApp Generator */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Left: Detailed Breakdown */}
              <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">Rincian Kronologis {sheetName}</h2>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setReportTab('production')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        reportTab === 'production'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                      }`}
                    >
                      Jadwal Foto
                    </button>
                    <button
                      onClick={() => setReportTab('meeting')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        reportTab === 'meeting'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                      }`}
                    >
                      Status IG
                    </button>
                  </div>
                </div>

                {reportTab === 'production' ? (
                  <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                    {productionStats.groups.length === 0 ? (
                      <div className="py-12 text-center text-xs text-zinc-500">Belum ada jadwal di bulan ini.</div>
                    ) : (
                      productionStats.groups.map(([date, items]) => (
                        <div key={date} className="space-y-1.5">
                          <div className="text-xs font-bold text-amber-300">{formatIndoDate(date)}</div>
                          {items.map((it, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl bg-[#0B0D12] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-white truncate">
                                  {it.idListing ? `#${it.idListing} • ` : ''}
                                  {it.lokasi || it.namaMe}
                                </div>
                                <div className="text-[11px] text-zinc-400">
                                  ME: {it.namaMe || '-'} • Staff: {it.staff || '-'}
                                </div>
                              </div>
                              <div className="flex gap-1 shrink-0">
                                {it.det.tags.map((t) => (
                                  <span
                                    key={t.key}
                                    className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] text-zinc-300"
                                  >
                                    {t.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                    {meetingListings.map((item, idx) => {
                      const posted = isPostedIg(item.postingIg);
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-[#0B0D12] border border-white/[0.06] flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {posted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                            )}
                            <span className="font-mono font-bold text-amber-300">#{item.idListing}</span>
                            <span className="text-white truncate">{item.namaMe}</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              posted ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300'
                            }`}
                          >
                            {posted ? 'Posted' : 'Pending'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: WhatsApp Report Generator */}
              <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">Generator Laporan WhatsApp</h2>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyReport}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.07] hover:bg-white/[0.14] text-white border border-white/10"
                    >
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Salin Teks</span>
                    </button>
                    <button
                      onClick={handleOpenWhatsApp}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim WA</span>
                    </button>
                  </div>
                </div>

                <textarea
                  readOnly
                  value={waReportText}
                  className="flex-1 min-h-[420px] p-4 rounded-xl bg-[#0B0D12] border border-white/[0.08] text-xs font-mono text-zinc-200 leading-relaxed outline-none resize-none"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
