import React, { useEffect, useState } from 'react';
import { X, Download, Archive, Loader2, Check, Sparkles } from 'lucide-react';

export default function DownloadDesignModal({ listingId, initialVersion = 'v1', onClose, addToast }) {
  const [version, setVersion] = useState(initialVersion);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  const [coverId, setCoverId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [headline1, setHeadline1] = useState('');
  const [headline2, setHeadline2] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.rwcApi.getSelectedImages(listingId).then((res) => {
      if (!active) return;
      if (res.ok) {
        const list = res.items || [];
        setImages(list);
        if (list.length > 0) {
          setCoverId(list[0].Id);
          setSelectedIds(list.map((i) => i.Id));
        }
      } else {
        addToast({ type: 'error', title: 'Gagal memuat foto', message: res.error });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [listingId]);

  const toggleImage = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDownload = async (mode) => {
    if (!coverId) {
      addToast({ type: 'error', title: 'Validasi', message: 'Pilih gambar untuk halaman pertama!' });
      return;
    }
    if (!headline1.trim()) {
      addToast({ type: 'error', title: 'Validasi', message: 'Judul gambar (Headline 1) harus diisi!' });
      return;
    }

    const orderedIds = [coverId, ...selectedIds.filter((id) => id !== coverId)];

    setDownloading(true);
    const res = await window.rwcApi.downloadSocialMediaDesign({
      version,
      mode,
      idListing: listingId,
      idListingImages: orderedIds,
      headline1: headline1.trim(),
      headline2: headline2.trim(),
    });
    setDownloading(false);

    if (res.ok) {
      addToast({
        type: 'success',
        title: `Design ${version.toUpperCase()} Selesai`,
        message: `${res.files.length} file berhasil disimpan.`,
        openPath: res.outDir,
      });
      onClose();
    } else {
      addToast({ type: 'error', title: 'Gagal Mengunduh', message: res.error });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[88vh] bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Download Foto Design — Listing #{listingId}</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Generate template Social Media langsung dari server Ray White Cipete.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Version Tabs */}
        <div className="px-5 pt-3 pb-2 bg-[#0E1118] border-b border-white/[0.06] flex items-center gap-2">
          {[
            { id: 'v1', label: 'Design 1' },
            { id: 'v2', label: 'Design 2' },
            { id: 'v3', label: 'Design 3' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setVersion(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                version === tab.id
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-white/[0.05] text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span className="text-xs">Memuat foto listing...</span>
            </div>
          ) : (
            <>
              {/* Headlines */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={version === 'v1' ? '' : 'md:col-span-2'}>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Judul Gambar (Headline 1) <span className="text-rose-400">*</span>
                  </label>
                  {version === 'v1' ? (
                    <input
                      type="text"
                      value={headline1}
                      onChange={(e) => setHeadline1(e.target.value)}
                      placeholder="Contoh: RUMAH MEWAH PONDOK INDAH"
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                    />
                  ) : (
                    <textarea
                      rows={2}
                      value={headline1}
                      onChange={(e) => setHeadline1(e.target.value)}
                      placeholder="Judul gambar (headline 1)..."
                      className="w-full p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                    />
                  )}
                </div>

                {version === 'v1' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                      Deskripsi (Headline 2)
                    </label>
                    <input
                      type="text"
                      value={headline2}
                      onChange={(e) => setHeadline2(e.target.value)}
                      placeholder="Opsional..."
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                    />
                  </div>
                )}
              </div>

              {/* Cover Image Selection */}
              <div>
                <div className="text-xs font-semibold text-zinc-300 mb-2">
                  1. Pilih Cover (Halaman Pertama) <span className="text-rose-400">*</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {images.map((img, i) => {
                    const isCover = coverId === img.Id;
                    return (
                      <button
                        key={img.Id}
                        type="button"
                        onClick={() => setCoverId(img.Id)}
                        className={`relative rounded-xl overflow-hidden bg-black border-2 h-36 flex items-center justify-center transition-all ${
                          isCover
                            ? 'border-amber-400 ring-2 ring-amber-400/30'
                            : 'border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        <img src={img.Image} alt="" className="w-full h-full object-contain" />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                          #{i + 1}
                        </span>
                        {isCover && (
                          <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold">
                            COVER
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Additional Images Selection */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-zinc-300">
                    2. Pilih Foto untuk Diunduh ({selectedIds.length}/{images.length})
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(images.map((i) => i.Id))}
                      className="text-[11px] text-amber-400 hover:underline"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] text-zinc-400 hover:underline"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {images.map((img, i) => {
                    const checked = selectedIds.includes(img.Id);
                    return (
                      <button
                        key={img.Id}
                        type="button"
                        onClick={() => toggleImage(img.Id)}
                        className={`relative rounded-xl overflow-hidden bg-black border-2 h-36 flex items-center justify-center transition-all ${
                          checked
                            ? 'border-emerald-400/80'
                            : 'border-white/[0.06] opacity-55 hover:opacity-85'
                        }`}
                      >
                        <img src={img.Image} alt="" className="w-full h-full object-contain" />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                          #{i + 1}
                        </span>
                        {checked && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#0E1118] flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            disabled={downloading}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06]"
          >
            Batal
          </button>
          <button
            onClick={() => handleDownload('zip')}
            disabled={downloading || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 disabled:opacity-50 transition-colors"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
            <span>Unduh ZIP</span>
          </button>
          <button
            onClick={() => handleDownload('individual')}
            disabled={downloading || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 disabled:opacity-50 transition-colors"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Unduh Foto</span>
          </button>
        </div>
      </div>
    </div>
  );
}
