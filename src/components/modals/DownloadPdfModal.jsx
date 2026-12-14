import React, { useState } from 'react';
import { X, FileDown, Loader2 } from 'lucide-react';

export default function DownloadPdfModal({ selectedIds, filter, onClose, addToast }) {
  const [title, setTitle] = useState('');
  const [shortBy, setShortBy] = useState('villages');
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (!title.trim()) {
      addToast({ type: 'error', title: 'Validasi', message: 'Judul PDF harus diisi.' });
      return;
    }

    setDownloading(true);
    const res = await window.rwcApi.downloadPdfForClient({
      title: title.trim(),
      idListings: selectedIds,
      shortBy,
      filter,
    });
    setDownloading(false);

    if (res.ok) {
      addToast({
        type: 'success',
        title: 'PDF Client Berhasil Diunduh',
        message: `File ${res.file.name} berhasil disimpan.`,
        openPath: res.file.path,
      });
      onClose();
    } else {
      addToast({ type: 'error', title: 'Gagal Unduh PDF', message: res.error });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FileDown className="w-4 h-4 text-amber-400" />
            <span>Download PDF for Client</span>
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-200">
            <strong>{selectedIds.length}</strong> listing dipilih:{' '}
            <span className="font-mono text-amber-300/90">
              {selectedIds.slice(0, 8).join(', ')}
              {selectedIds.length > 8 ? ` +${selectedIds.length - 8} lainnya` : ''}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Judul Dokumen PDF <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Rekomendasi Rumah Jakarta Selatan"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-2">Urutkan Berdasarkan</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'villages', label: 'Kelurahan' },
                { id: 'district', label: 'Kecamatan' },
                { id: 'city', label: 'Kota' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShortBy(opt.id)}
                  className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors ${
                    shortBy === opt.id
                      ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                      : 'bg-[#0B0D12] border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#0E1118] flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            disabled={downloading}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06]"
          >
            Batal
          </button>
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 disabled:opacity-50 transition-colors"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
            <span>{downloading ? 'Membuat PDF...' : 'Unduh PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
