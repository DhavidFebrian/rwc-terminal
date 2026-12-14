import React, { useEffect, useState } from 'react';
import { X, Download, Check, Loader2, Images } from 'lucide-react';

export default function DownloadSelectedModal({ listingId, onClose, addToast }) {
  const [images, setImages] = useState([]);
  const [selectedUrls, setSelectedUrls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.rwcApi.getSelectedImages(listingId).then((res) => {
      if (!active) return;
      if (res.ok) {
        const list = res.items || [];
        setImages(list);
        setSelectedUrls(list.map((i) => i.Image));
      } else {
        addToast({ type: 'error', title: 'Gagal memuat foto', message: res.error });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [listingId]);

  const toggle = (url) => {
    setSelectedUrls((prev) => (prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]));
  };

  const handleDownload = async () => {
    if (selectedUrls.length === 0) {
      addToast({ type: 'error', title: 'Pilih Foto', message: 'Silakan pilih minimal 1 foto untuk diunduh.' });
      return;
    }
    setDownloading(true);
    const res = await window.rwcApi.downloadSelectedImages({
      idListing: listingId,
      imageUrls: selectedUrls,
    });
    setDownloading(false);

    if (res.ok) {
      addToast({
        type: 'success',
        title: `Unduh Foto #${listingId} Selesai`,
        message: `${res.files.length} foto resolusi asli berhasil disimpan.`,
        openPath: res.outDir,
      });
      onClose();
    } else {
      addToast({ type: 'error', title: 'Gagal Unduh', message: res.error });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[86vh] bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Images className="w-4 h-4 text-amber-400" />
              <span>Download Foto Listing #{listingId}</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Pilih foto resolusi asli yang ingin diunduh ke komputer Anda.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-[#0E1118] border-b border-white/[0.06] flex items-center justify-between text-xs">
          <span className="text-zinc-400">
            Dipilih: <strong className="text-white">{selectedUrls.length}</strong> / {images.length} foto
          </span>
          <div className="flex gap-3">
            <button
              onClick={() => setSelectedUrls(images.map((i) => i.Image))}
              className="text-amber-400 hover:underline font-medium"
            >
              Pilih Semua
            </button>
            <button
              onClick={() => setSelectedUrls([])}
              className="text-zinc-400 hover:underline"
            >
              Hapus Pilihan
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span className="text-xs">Memuat foto...</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {images.map((img, i) => {
                const checked = selectedUrls.includes(img.Image);
                return (
                  <button
                    key={img.Id || i}
                    type="button"
                    onClick={() => toggle(img.Image)}
                    className={`relative rounded-xl overflow-hidden bg-black border-2 h-44 flex items-center justify-center transition-all ${
                      checked
                        ? 'border-amber-400 ring-2 ring-amber-400/20'
                        : 'border-white/[0.08] opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img src={img.Image} alt="" className="w-full h-full object-contain" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                      #{i + 1}
                    </span>
                    {checked && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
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
            disabled={downloading || loading || selectedUrls.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 disabled:opacity-50 transition-colors"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{downloading ? 'Mengunduh...' : `Unduh ${selectedUrls.length} Foto`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
