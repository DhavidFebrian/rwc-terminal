import React, { useState, useEffect } from 'react';
import {
  DownloadCloud,
  FolderOpen,
  FolderCog,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
} from 'lucide-react';
import ListingPreviewBanner from '../components/ListingPreviewBanner';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DownloadToolPage({ settings, onUpdateSettings, addToast }) {
  const [inputIds, setInputIds] = useState('');
  const [targetDir, setTargetDir] = useState(settings?.downloadDir || 'C:\\Users\\dhavi\\Pictures\\UPDATE FOTO LISTING');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [results, setResults] = useState([]);

  useEffect(() => {
    if (settings?.downloadDir) setTargetDir(settings.downloadDir);
  }, [settings?.downloadDir]);

  useEffect(() => {
    const unsub = window.rwcApi?.onDownloadProgress((data) => {
      setProgress(data);
    });
    return () => unsub && unsub();
  }, []);

  const handlePickFolder = async () => {
    const picked = await window.rwcApi.pickFolder(targetDir);
    if (picked) {
      setTargetDir(picked);
      onUpdateSettings?.({ downloadDir: picked });
    }
  };

  const handleStart = async (e) => {
    e.preventDefault();
    const ids = inputIds
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s));

    if (ids.length === 0) {
      addToast({ type: 'error', title: 'ID Tidak Valid', message: 'Masukkan minimal 1 nomor Listing ID (angka).' });
      return;
    }

    setRunning(true);
    setResults([]);
    setProgress(null);

    const newResults = [];
    for (const id of ids) {
      setProgress({ idListing: id, completed: 0, total: 0, fileName: 'Mengambil daftar foto...' });
      const res = await window.rwcApi.downloadListingPhotos(id, targetDir);
      newResults.push({ id, ...res });
      setResults([...newResults]);

      if (res.ok) {
        addToast({
          type: 'success',
          title: `Listing #${id} Selesai`,
          message: `${res.count} foto resolusi asli tersimpan.`,
          openPath: res.outDir,
        });
      } else {
        addToast({ type: 'error', title: `Listing #${id} Gagal`, message: res.error });
      }
    }

    setRunning(false);
    setProgress(null);
  };

  const previewId = inputIds.split(/[\s,;]+/).find((s) => /^\d{4,}$/.test(s.trim())) || '';

  return (
    <div className="h-full overflow-y-auto smooth-scroll p-6 bg-[#080A0F]">
      <div className="max-w-[1440px] mx-auto space-y-5">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <DownloadCloud className="w-5 h-5 text-emerald-400" />
            <span>Auto Download Foto Listing</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Kiri: Cari ID & Preview Foto Besar + Spek & Marketing • Kanan: Pengaturan Folder & Hasil Unduhan Original
          </p>
        </div>

        {/* 2-Column Studio */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT (5 cols): Search & Large Live Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-2">
              <label className="block text-xs font-bold text-zinc-300">
                Nomor Listing ID <span className="text-amber-400">(bisa lebih dari satu, pisahkan koma)</span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inputIds}
                  onChange={(e) => setInputIds(e.target.value)}
                  placeholder="Contoh: 13232 atau 13232, 13231"
                  disabled={running}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#080A0F] border border-white/15 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-400 font-mono"
                />
              </div>
            </div>

            <ListingPreviewBanner listingId={previewId} />
          </div>

          {/* RIGHT (7 cols): Destination Folder, Action & Downloaded Results */}
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={handleStart}
              className="p-5 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">Folder Tujuan Penyimpanan</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={targetDir}
                    onChange={(e) => setTargetDir(e.target.value)}
                    disabled={running}
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#080A0F] border border-white/10 text-xs text-zinc-200 outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="button"
                    onClick={handlePickFolder}
                    className="px-3 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200"
                    title="Pilih Folder"
                  >
                    <FolderCog className="w-4 h-4 text-amber-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => window.rwcApi?.openPath(targetDir)}
                    className="px-3 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200"
                    title="Buka di Explorer"
                  >
                    <FolderOpen className="w-4 h-4 text-zinc-300" />
                  </button>
                </div>
              </div>

              {running && progress && (
                <div className="p-3.5 rounded-xl bg-[#080A0F] border border-amber-400/25 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-amber-300 font-semibold flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Listing #{progress.idListing} — {progress.fileName}
                    </span>
                    <span className="font-mono text-zinc-300">
                      {progress.completed} / {progress.total || '?'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-200"
                      style={{
                        width: progress.total ? `${Math.round((progress.completed / progress.total) * 100)}%` : '20%',
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={running || !inputIds.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 transition-colors shadow-lg shadow-amber-500/15"
                >
                  {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                  <span>{running ? 'Sedang Mengunduh...' : 'Mulai Download Resolusi Asli'}</span>
                </button>
              </div>
            </form>

            {results.length > 0 && (
              <div className="space-y-4">
                {results.map((r) => (
                  <div key={r.id} className="p-5 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        {r.ok ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <AlertCircle className="w-5 h-5 text-rose-400" />
                        )}
                        <div>
                          <div className="text-sm font-bold text-white">Listing #{r.id}</div>
                          <div className="text-xs text-zinc-400">
                            {r.ok ? `${r.count} foto tersimpan di ${r.outDir}` : r.error}
                          </div>
                        </div>
                      </div>
                      {r.ok && (
                        <button
                          onClick={() => window.rwcApi?.openPath(r.outDir)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/25 text-xs font-semibold"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Buka Folder</span>
                        </button>
                      )}
                    </div>

                    {r.ok && r.files && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                        {r.files.map((f) => (
                          <div key={f.name} className="rounded-xl overflow-hidden bg-[#080A0F] border border-white/[0.07]">
                            <div className="h-36 bg-black overflow-hidden flex items-center justify-center">
                              <img src={f.url} alt={f.name} className="w-full h-full object-contain" />
                            </div>
                            <div className="px-2 py-1.5 flex items-center justify-between text-[10px]">
                              <span className="font-mono text-zinc-300 truncate">{f.name}</span>
                              <span className="text-zinc-500 shrink-0 ml-1">{formatBytes(f.size)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
