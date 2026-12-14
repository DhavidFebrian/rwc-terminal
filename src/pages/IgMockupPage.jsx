import React, { useState, useEffect } from 'react';
import {
  Instagram,
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Copy,
  Save,
  Sparkles,
} from 'lucide-react';
import { buildSfrdInstagramCaption } from '../utils/agents';

export default function IgMockupPage({ initialListingId = '', onClearInitialId, addToast }) {
  const [listingId, setListingId] = useState(initialListingId || '');
  const [loading, setLoading] = useState(false);
  const [listing, setListing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [images, setImages] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [caption, setCaption] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);

  const buildDefaultCaption = (l, d) => buildSfrdInstagramCaption({ id: l?.id || d?.id || listingId, detail: d, listingSummary: l });

  const handleLoadListing = async (targetId) => {
    const clean = String(targetId || listingId).replace(/\D/g, '');
    if (!clean) {
      addToast({ type: 'error', title: 'ID Tidak Valid', message: 'Masukkan nomor Listing ID terlebih dahulu.' });
      return;
    }
    setLoading(true);
    const res = await window.rwcApi.lookupListing(clean);
    setLoading(false);
    if (res.ok && (res.listing || res.detail || (res.images && res.images.length > 0))) {
      setListing(res.listing);
      setDetail(res.detail || null);
      setImages((res.images || []).map((i) => i.Image).filter(Boolean));
      setSlideIdx(0);
      setCaption(buildDefaultCaption(res.listing, res.detail));
    } else {
      addToast({ type: 'error', title: 'Listing Tidak Ditemukan', message: res.error || `ID #${clean} tidak ditemukan.` });
    }
  };

  useEffect(() => {
    if (initialListingId) {
      setListingId(initialListingId);
      handleLoadListing(initialListingId);
      onClearInitialId?.();
    }
  }, [initialListingId]);

  const handleCopyCaption = () => {
    if (!caption.trim()) return;
    navigator.clipboard.writeText(caption);
    addToast({ type: 'success', title: 'Caption Disalin', message: 'Siap ditempel ke Instagram!' });
  };

  const handleSaveCaptionToSheets = async () => {
    if (!caption.trim()) return;
    setSavingCaption(true);
    const res = await window.rwcApi.saveCaption({
      idListing: listing?.id || listingId,
      caption,
      title: listing ? `${(listing.propertyTypes || []).join('/')} ${listing.area}` : `Listing #${listingId}`,
    });
    setSavingCaption(false);
    if (res.ok) {
      addToast({ type: 'success', title: 'Caption Tersimpan', message: 'Tersinkron ke Google Sheets.' });
    } else {
      addToast({ type: 'error', title: 'Gagal Menyimpan Caption', message: res.error });
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/[0.06] bg-[#0E1118]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Instagram className="w-5 h-5 text-pink-400" />
            <span>Instagram Feed Mockup & Caption Studio</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Simulasi tampilan carousel Instagram (3:4 Portrait / 1:1 Square) & generator caption otomatis.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLoadListing(listingId);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={listingId}
            onChange={(e) => setListingId(e.target.value)}
            placeholder="Masukkan ID Listing..."
            className="w-48 h-9 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400/60"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Muat Listing</span>
          </button>
        </form>
      </div>

      {/* Main Studio */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Phone Instagram Mockup */}
          <div className="lg:col-span-5 flex flex-col items-center space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Preview Format Asli Foto
            </div>

            {/* Phone Frame */}
            <div className="w-full max-w-[390px] rounded-[28px] bg-[#0F1117] border-2 border-white/10 shadow-2xl overflow-hidden">
              {/* IG Post Header */}
              <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-white/[0.06]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-500 p-[2px]">
                    <div className="w-full h-full rounded-full bg-zinc-950 flex items-center justify-center text-[10px] font-black text-amber-400">
                      RW
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white leading-tight">raywhitecipete</div>
                    <div className="text-[10px] text-zinc-400">{listing?.area || 'Jakarta Selatan'}</div>
                  </div>
                </div>
                {images.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-zinc-300">
                    {slideIdx + 1}/{images.length}
                  </span>
                )}
              </div>

              {/* Carousel Viewport — Natural Original Aspect Ratio */}
              <div className="relative w-full min-h-[260px] bg-black overflow-hidden flex items-center justify-center">
                {images.length > 0 ? (
                  <>
                    <img
                      src={images[slideIdx]}
                      alt=""
                      className="w-full h-auto max-h-[65vh] object-contain block"
                    />
                    {images.length > 1 && (
                      <>
                        <button
                          onClick={() => setSlideIdx((i) => (i > 0 ? i - 1 : images.length - 1))}
                          className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setSlideIdx((i) => (i < images.length - 1 ? i + 1 : 0))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-2 p-6 text-center">
                    <Instagram className="w-8 h-8 text-zinc-700" />
                    <span>Masukkan Nomor Listing ID di kanan atas untuk memuat preview carousel Instagram.</span>
                  </div>
                )}
              </div>

              {/* IG Actions Bar */}
              <div className="px-3.5 py-2.5 flex items-center justify-between text-zinc-200">
                <div className="flex items-center gap-3.5">
                  <Heart className="w-5 h-5" />
                  <MessageCircle className="w-5 h-5" />
                  <Send className="w-5 h-5" />
                </div>
                {images.length > 1 && (
                  <div className="flex items-center gap-1">
                    {images.slice(0, 7).map((_, i) => (
                      <span
                        key={i}
                        className={`w-1.5 h-1.5 rounded-full ${
                          i === slideIdx ? 'bg-amber-400' : 'bg-white/20'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <Bookmark className="w-5 h-5" />
              </div>

              {/* Caption Preview (Exact SFRD Format) */}
              <div className="px-3.5 pb-4 text-[11px] text-zinc-200 leading-relaxed max-h-44 overflow-y-auto whitespace-pre-line">
                {caption || 'Caption postingan akan tampil di sini...'}
              </div>
            </div>
          </div>

          {/* Right: Caption Editor & Slide Selector */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Caption Editor</span>
                </h2>
                <div className="flex items-center gap-2">
                  {(listing || detail) && (
                    <button
                      onClick={() => setCaption(buildDefaultCaption(listing, detail))}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200"
                    >
                      Reset Template
                    </button>
                  )}
                  <button
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.15] text-white"
                  >
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Salin</span>
                  </button>
                  <button
                    onClick={handleSaveCaptionToSheets}
                    disabled={savingCaption || !caption.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 disabled:opacity-50"
                  >
                    {savingCaption ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Simpan ke Sheets</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={12}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tulis atau edit caption Instagram di sini..."
                className="w-full p-3.5 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-zinc-100 leading-relaxed outline-none focus:border-amber-400/50"
              />
            </div>

            {images.length > 0 && (
              <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-3">
                <h2 className="text-sm font-bold text-white">Slide Carousel ({images.length} Foto)</h2>
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {images.map((url, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSlideIdx(idx)}
                      className={`relative h-24 rounded-xl overflow-hidden bg-black border-2 transition-all flex items-center justify-center ${
                        idx === slideIdx ? 'border-amber-400 ring-2 ring-amber-400/25' : 'border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" className="w-full h-full object-contain" />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                        {idx + 1}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
