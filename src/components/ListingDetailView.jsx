import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Instagram,
  MessageCircle,
  Images,
  Pencil,
  Sparkles,
  DownloadCloud,
  UploadCloud,
  ExternalLink,
  Copy,
  Save,
  Send,
  ChevronLeft,
  ChevronRight,
  Heart,
  Bookmark,
  Maximize2,
  X,
  Loader2,
  MapPin,
  BedDouble,
  Bath,
  Car,
  Compass,
  FileBadge,
  Ruler,
  Home,
  Phone,
  User,
  Check,
  Flame,
  Play,
  Pause,
  RefreshCw,
} from 'lucide-react';
import { buildSfrdInstagramCaption, findAgentContact, getAgentAvatarUrl } from '../utils/agents';
import { useLanguage } from '../utils/i18n';
import { getPostsPreviewUrl, getMicroThumbUrl, getCardThumbUrl, handleThumbFallback } from '../utils/pageCache';

function normalizeWaPhone(raw = '') {
  let clean = String(raw).replace(/[^\d]/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return clean || '6285169671344';
}

export default function ListingDetailView({
  listingSummary,
  onBack,
  onOpenEditImages,
  onOpenDesign,
  onJumpToUpload,
  settings,
  addToast,
}) {
  const { t } = useLanguage();
  const listingId = String(listingSummary?.id || '').replace(/\D/g, '');
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'followup' | 'gallery'
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [images, setImages] = useState(() => (listingSummary?.thumbnail ? [listingSummary.thumbnail] : []));
  const [slideIdx, setSlideIdx] = useState(0);
  const [prevSlideIdx, setPrevSlideIdx] = useState(null);
  const [slideDir, setSlideDir] = useState('next');
  const [slideAnimKey, setSlideAnimKey] = useState(0);
  const [autoSlide, setAutoSlide] = useState(() => {
    try {
      const saved = localStorage.getItem('rwc_posts_auto_slide');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isHoveringSlide, setIsHoveringSlide] = useState(false);
  const slideCleanupRef = useRef(null);
  const slideIdxRef = useRef(0);
  slideIdxRef.current = slideIdx;
  const thumbStripRef = useRef(null);
  const thumbRefs = useRef([]);
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const [caption, setCaption] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  // Follow-up state
  const [selectedAgentIdx, setSelectedAgentIdx] = useState(0);
  const [followUpMsg, setFollowUpMsg] = useState('');

  const loadDetail = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      if (!forceRefresh) {
        setSlideIdx(0);
        setPrevSlideIdx(null);
        if (listingSummary?.thumbnail) {
          setImages([listingSummary.thumbnail]);
        }
      }
      const res = await window.rwcApi.getListingDetail(listingId, forceRefresh);
      if (res.ok) {
        const d = res.detail || null;
        setDetail(d);
        const galleryImgs = d?.gallery?.length ? d.gallery : [];
        const apiImgs = (res.images || []).map((i) => i.Image).filter(Boolean);
        const merged =
          galleryImgs.length > 0
            ? galleryImgs
            : apiImgs.length > 0
            ? apiImgs
            : listingSummary?.thumbnail
            ? [listingSummary.thumbnail]
            : [];
        setImages(merged);
        setCaption(buildSfrdInstagramCaption({ id: listingId, detail: d, listingSummary }));
        if (forceRefresh) {
          addToast({ type: 'success', title: 'Foto Diperbarui', message: `${merged.length} foto terbaru dimuat dari website.` });
        }
      } else {
        addToast({ type: 'error', title: 'Gagal Memuat Detail', message: res.error });
      }
      setLoading(false);
    },
    [listingId]
  );

  useEffect(() => {
    loadDetail(false);
  }, [loadDetail]);

  // Smooth directional slide transition helper
  const goToSlide = useCallback(
    (nextIndex, forcedDir = null) => {
      if (images.length <= 1) return;
      const curr = slideIdxRef.current;
      const target = ((nextIndex % images.length) + images.length) % images.length;
      if (target === curr) return;
      const dir = forcedDir || (target > curr ? 'next' : 'prev');
      setPrevSlideIdx(curr);
      setSlideDir(dir);
      setSlideIdx(target);
      setSlideAnimKey((k) => k + 1);
      if (slideCleanupRef.current) clearTimeout(slideCleanupRef.current);
      slideCleanupRef.current = setTimeout(() => {
        setPrevSlideIdx(null);
      }, 560);
    },
    [images.length]
  );

  const handleNextSlide = useCallback(() => {
    if (images.length <= 1) return;
    goToSlide(slideIdxRef.current + 1, 'next');
  }, [goToSlide, images.length]);

  const handlePrevSlide = useCallback(() => {
    if (images.length <= 1) return;
    goToSlide(slideIdxRef.current - 1, 'prev');
  }, [goToSlide, images.length]);

  const toggleAutoSlide = useCallback(() => {
    setAutoSlide((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rwc_posts_auto_slide', String(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (slideCleanupRef.current) clearTimeout(slideCleanupRef.current);
    };
  }, []);

  // Auto-slide timer (pauses on hover, lightbox, or non-posts tab; resets on manual navigation)
  const isAutoSlideRunning =
    autoSlide && activeTab === 'posts' && images.length > 1 && lightboxIdx === null && !isHoveringSlide;

  useEffect(() => {
    if (!isAutoSlideRunning) return;
    const timer = setTimeout(() => {
      goToSlide(slideIdxRef.current + 1, 'next');
    }, 3600);
    return () => clearTimeout(timer);
  }, [isAutoSlideRunning, slideIdx, slideAnimKey, goToSlide]);

  // Smoothly keep active thumbnail centered ONLY inside the horizontal strip (never scrolls the page!)
  useEffect(() => {
    const strip = thumbStripRef.current;
    const el = thumbRefs.current[slideIdx];
    if (!strip || !el) return;
    const targetLeft = el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [slideIdx]);

  // Preload next 2 & previous slide images so swiping is 0ms instant
  useEffect(() => {
    if (images.length <= 1) return;
    const toPreload = [
      images[(slideIdx + 1) % images.length],
      images[(slideIdx + 2) % images.length],
      images[(slideIdx - 1 + images.length) % images.length],
    ];
    toPreload.forEach((src) => {
      if (src) {
        const img = new Image();
        img.src = getPostsPreviewUrl(src);
      }
    });
  }, [images, slideIdx]);

  const agentsList = useMemo(() => {
    if (detail?.agents?.length) return detail.agents;
    if (listingSummary?.agent) return [{ name: listingSummary.agent, phone: '' }];
    return [{ name: 'Marketing Executive', phone: '' }];
  }, [detail, listingSummary]);

  const activeAgent = agentsList[selectedAgentIdx] || agentsList[0];

  useEffect(() => {
    const title = detail?.title || `Listing #${listingId}`;
    const msg = [
      `Halo Bapak/Ibu ${activeAgent?.name || ''},`,
      '',
      `Terkait listing properti *#${listingId}* (${title}):`,
      `🔗 https://raywhitecipete.net/ListingView/Detail/${listingId}`,
      '',
      `Mohon konfirmasinya apakah status properti ini masih *Available* dan ada update terbaru untuk materi promosi Social Media Ray White Cipete?`,
      '',
      `Terima kasih 🙏`,
    ].join('\n');
    setFollowUpMsg(msg);
  }, [activeAgent, detail, listingId]);

  // Keyboard navigation for lightbox & Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lightboxIdx !== null) setLightboxIdx(null);
        else onBack();
      } else if (lightboxIdx !== null && images.length > 1) {
        if (e.key === 'ArrowRight') setLightboxIdx((i) => (i + 1) % images.length);
        if (e.key === 'ArrowLeft') setLightboxIdx((i) => (i - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, images.length, onBack]);

  const handleDownloadAll = async () => {
    setDownloadingAll(true);
    const res = await window.rwcApi.downloadListingPhotos(listingId, settings?.downloadDir);
    setDownloadingAll(false);
    if (res.ok) {
      addToast({
        type: 'success',
        title: `Foto #${listingId} Terunduh`,
        message: `${res.count} foto resolusi asli berhasil disimpan.`,
        openPath: res.outDir,
      });
    } else {
      addToast({ type: 'error', title: 'Gagal Unduh', message: res.error });
    }
  };

  const handleSaveCaption = async () => {
    if (!caption.trim()) return;
    setSavingCaption(true);
    const res = await window.rwcApi.saveCaption({
      idListing: listingId,
      caption,
      title: detail?.title || `Listing #${listingId}`,
    });
    setSavingCaption(false);
    if (res.ok) {
      setBookmarked(true);
      addToast({ type: 'success', title: 'Caption Disimpan', message: 'Tersinkron ke Google Sheets.' });
    } else {
      addToast({ type: 'error', title: 'Gagal Simpan Caption', message: res.error });
    }
  };

  const displayTitle = detail?.title || `${(listingSummary?.propertyTypes || ['Properti']).join(' / ')} ${listingSummary?.area || ''}`.trim();
  const displayPriceSale = detail?.priceSale || listingSummary?.priceSale;
  const displayPriceRent = detail?.priceRent || listingSummary?.priceRent;

  return (
    <div className="h-full flex flex-col bg-[#080A0F] overflow-hidden">
      {/* Top Bar */}
      <div className="rwc-motion-header px-6 py-3 bg-[#0E1119] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 border border-white/[0.08] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 font-mono text-xs font-bold border border-amber-400/25">
                #{listingId}
              </span>
              {(detail?.isHotListing || listingSummary?.isHotListing) && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-black uppercase">
                  <Flame className="w-3 h-3 fill-white" /> HOT PROPERTY
                </span>
              )}
              {detail?.isSold && (
                <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black tracking-wider">
                  SOLD
                </span>
              )}
              <h2 className="text-sm font-bold text-white truncate">{displayTitle}</h2>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => loadDetail(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 border border-white/[0.08]"
            title="Muat ulang foto terbaru langsung dari website"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Foto</span>
          </button>
          {onOpenEditImages && (
            <button
              onClick={() => onOpenEditImages(listingId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 border border-white/[0.08]"
            >
              <Pencil className="w-3.5 h-3.5 text-amber-400" />
              <span>Edit Foto</span>
            </button>
          )}
          {onOpenDesign && (
            <button
              onClick={() => onOpenDesign(listingId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 border border-white/[0.08]"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Design 1-3</span>
            </button>
          )}
          <button
            onClick={handleDownloadAll}
            disabled={downloadingAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 border border-emerald-500/25"
          >
            {downloadingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
            <span>Auto Unduh</span>
          </button>
          {onJumpToUpload && (
            <button
              onClick={() => onJumpToUpload(listingId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-xs font-semibold text-amber-300 border border-amber-400/25"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload FINAL</span>
            </button>
          )}
          <button
            onClick={() => window.rwcApi?.openExternal(`https://raywhitecipete.net/ListingView/Detail/${listingId}`)}
            className="p-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08]"
            title="Buka di Portal Web"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* SFRD-style Sub-Navigation Tabs */}
      <div className="px-6 py-2 bg-[#0C0F16] border-b border-white/[0.06] flex items-center gap-2 shrink-0">
        {[
          { id: 'posts', label: 'Posts (Detail & IG)', icon: Instagram },
          { id: 'followup', label: 'Follow Up ME', icon: MessageCircle },
          { id: 'gallery', label: `Galeri HD (${images.length})`, icon: Images },
        ].map((tabItem) => {
          const Icon = tabItem.icon;
          const active = activeTab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              onClick={() => setActiveTab(tabItem.id)}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-amber-400 text-zinc-950 border-amber-300 shadow-sm shadow-amber-500/20'
                  : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/[0.06]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tabItem.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-5">
        {loading && images.length === 0 ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
            <span className="text-xs">Mengambil detail lengkap & galeri HD Listing #{listingId}...</span>
          </div>
        ) : activeTab === 'posts' ? (
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT: Spacious Classic IG Post Card (3:4 Photo + In-Frame Thumbnails above Like/Comment/Share + IG Caption) */}
            <div className="rwc-motion-cover-left lg:col-span-6 flex flex-col items-center">
              <div className="w-full max-w-[540px] flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Preview Foto IG • Rasio 3:4 {loading && '(memuat galeri...)'}
                </span>
                <span className="text-[10px] font-medium text-zinc-500">
                  Klik foto untuk Layar Penuh
                </span>
              </div>

              <div className="rwc-keep-dark w-full max-w-[540px] flex-1 flex flex-col rounded-[24px] bg-[#000000] border border-white/12 shadow-2xl overflow-hidden">
                {/* IG Header */}
                <div className="px-4 py-3 flex items-center justify-between border-b border-white/[0.08] shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-500 p-[2px] shrink-0">
                      <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-[11px] font-black text-amber-400">
                        RW
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-white leading-tight truncate">raywhitecipete</div>
                      <div className="text-[11px] text-zinc-400 truncate">{listingSummary?.area || 'Jakarta Selatan'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {images.length > 1 && (
                      <button
                        type="button"
                        onClick={toggleAutoSlide}
                        title={autoSlide ? 'Matikan Auto Slide Foto' : 'Aktifkan Auto Slide Foto'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                          autoSlide
                            ? 'bg-amber-400/18 text-amber-300 border-amber-400/40 shadow-sm shadow-amber-500/10'
                            : 'bg-white/[0.06] text-zinc-400 hover:text-zinc-200 border-white/10'
                        }`}
                      >
                        {autoSlide ? (
                          <Pause className="w-3 h-3 fill-amber-300 text-amber-300" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        <span>Auto Slide</span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            autoSlide
                              ? isHoveringSlide
                                ? 'bg-amber-300/60'
                                : 'bg-emerald-400 animate-pulse'
                              : 'bg-zinc-500'
                          }`}
                        />
                      </button>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-mono text-zinc-200">
                      {images.length ? `${slideIdx + 1}/${images.length}` : '0/0'}
                    </span>
                  </div>
                </div>

                {/* Locked 3:4 IG Photo Frame (Spacious, Landscape shows black top/bottom bars) */}
                <div
                  className="relative w-full aspect-[3/4] bg-black overflow-hidden group flex items-center justify-center shrink-0"
                  onMouseEnter={() => setIsHoveringSlide(true)}
                  onMouseLeave={() => setIsHoveringSlide(false)}
                >
                  {images.length > 0 ? (
                    <>
                      {/* Outgoing layer for smooth depth-parallax slide transition */}
                      {prevSlideIdx !== null && images[prevSlideIdx] && (
                        <img
                          key={`out-${prevSlideIdx}-${slideAnimKey}`}
                          src={getPostsPreviewUrl(images[prevSlideIdx])}
                          onError={(e) => handleThumbFallback(e, images[prevSlideIdx])}
                          alt=""
                          decoding="async"
                          className={`absolute inset-0 w-full h-full object-contain pointer-events-none select-none z-0 ${
                            slideDir === 'next' ? 'rwc-slide-out-next' : 'rwc-slide-out-prev'
                          }`}
                        />
                      )}

                      {/* Active incoming photo */}
                      <img
                        key={`in-${slideIdx}-${slideAnimKey}`}
                        src={getPostsPreviewUrl(images[slideIdx])}
                        onError={(e) => handleThumbFallback(e, images[slideIdx])}
                        alt=""
                        fetchPriority="high"
                        decoding="async"
                        onClick={() => setLightboxIdx(slideIdx)}
                        className={`relative z-10 w-full h-full object-contain cursor-zoom-in block select-none ${
                          prevSlideIdx !== null
                            ? slideDir === 'next'
                              ? 'rwc-slide-in-next'
                              : 'rwc-slide-in-prev'
                            : ''
                        }`}
                      />

                      {/* Translucent Gradient Thumbnail Strip Overlaid Inside Bottom of 3:4 Photo (3KB micro WebP!) */}
                      {images.length > 1 && (
                        <div
                          className="absolute inset-x-0 bottom-0 z-20 pt-8 pb-2.5 px-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div
                            ref={thumbStripRef}
                            className="flex gap-1.5 overflow-x-auto pb-0.5"
                          >
                            {images.map((url, idx) => (
                              <button
                                key={idx}
                                ref={(el) => {
                                  thumbRefs.current[idx] = el;
                                }}
                                onClick={() => goToSlide(idx)}
                                className={`w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-black/55 backdrop-blur-sm border-2 transition-all duration-200 flex items-center justify-center ${
                                  idx === slideIdx
                                    ? 'border-amber-400 opacity-100 scale-[1.04] shadow-md shadow-black/60'
                                    : 'border-white/20 opacity-55 hover:opacity-95'
                                }`}
                              >
                                <img
                                  src={getMicroThumbUrl(url)}
                                  onError={(e) => handleThumbFallback(e, url)}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-contain"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Subtle progress bar when Auto Slide is active */}
                      {autoSlide && images.length > 1 && (
                        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10 z-30 pointer-events-none overflow-hidden">
                          {isAutoSlideRunning ? (
                            <div
                              key={`prog-${slideIdx}-${slideAnimKey}`}
                              className="h-full w-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 rwc-autoslide-bar"
                            />
                          ) : (
                            <div className="h-full w-full bg-amber-400/35" />
                          )}
                        </div>
                      )}

                      <button
                        onClick={() => setLightboxIdx(slideIdx)}
                        className="absolute top-3 right-3 z-20 p-2 rounded-xl bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Lihat Layar Penuh"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                      {images.length > 1 && (
                        <>
                          <button
                            onClick={handlePrevSlide}
                            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-black/95 text-white flex items-center justify-center border border-white/15 transition-transform active:scale-90"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            onClick={handleNextSlide}
                            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-black/95 text-white flex items-center justify-center border border-white/15 transition-transform active:scale-90"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                      Tidak ada foto
                    </div>
                  )}
                </div>

                {/* IG Interaction Row */}
                <div className="px-4 py-2.5 flex items-center justify-between text-white border-t border-white/[0.06] shrink-0">
                  <div className="flex items-center gap-4">
                    <button onClick={() => setLiked((v) => !v)}>
                      <Heart className={`w-5 h-5 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <button onClick={() => setActiveTab('followup')}>
                      <MessageCircle className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`https://raywhitecipete.net/ListingView/Detail/${listingId}`);
                        addToast({ type: 'info', title: 'Link Disalin', message: `Listing #${listingId}` });
                      }}
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                  <button onClick={handleSaveCaption}>
                    <Bookmark className={`w-5 h-5 ${bookmarked ? 'fill-amber-400 text-amber-400' : ''}`} />
                  </button>
                </div>

                {/* Live Caption Snippet (Exact SFRD Format) */}
                <div className="px-4 pb-4 text-xs text-zinc-200 leading-relaxed max-h-52 overflow-y-auto whitespace-pre-line">
                  {caption}
                </div>
              </div>
            </div>

            {/* RIGHT: Spacious Property Details, Full Description & Enlarged IG Caption Studio (Matched Height) */}
            <div className="rwc-motion-panel-up lg:col-span-6 flex flex-col gap-4 lg:pt-[24px]" style={{ animationDelay: '70ms' }}>
              {/* Price & Spec Bento Card */}
              <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] space-y-3 shrink-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="text-base font-bold text-white leading-snug">{displayTitle}</h1>
                    <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-zinc-400">
                      {listingSummary?.area && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-amber-400" />
                          {listingSummary.area}
                        </span>
                      )}
                      {activeAgent?.name && (
                        <span className="inline-flex items-center gap-1 capitalize">
                          <User className="w-3.5 h-3.5 text-amber-400" />
                          ME: <strong className="text-zinc-200">{activeAgent.name}</strong>
                          {activeAgent.phone && <span className="text-zinc-500">({activeAgent.phone})</span>}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {displayPriceSale && (
                      <div className="text-base font-extrabold text-white">{displayPriceSale}</div>
                    )}
                    {displayPriceRent && (
                      <div className="text-xs font-semibold text-amber-300 mt-0.5">Sewa: {displayPriceRent}</div>
                    )}
                  </div>
                </div>

                {/* Specs Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06]">
                  {[
                    { label: 'Luas Tanah', value: detail?.luasTanah, icon: Ruler },
                    { label: 'Luas Bangunan', value: detail?.luasBangunan, icon: Home },
                    { label: 'Kamar Tidur', value: detail?.kt || listingSummary?.kt, icon: BedDouble },
                    { label: 'Kamar Mandi', value: detail?.km || listingSummary?.km, icon: Bath },
                    { label: 'Carport', value: detail?.carport, icon: Car },
                    { label: 'Sertifikat', value: detail?.sertifikat || listingSummary?.ownership, icon: FileBadge },
                    { label: 'Hadap', value: detail?.hadap, icon: Compass },
                  ]
                    .filter((s) => s.value)
                    .map((spec) => {
                      const Icon = spec.icon;
                      return (
                        <div
                          key={spec.label}
                          className="p-2 rounded-xl bg-[#0A0C12] border border-white/[0.06] flex items-center gap-2"
                        >
                          <Icon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] text-zinc-500 leading-tight">{spec.label}</div>
                            <div className="text-xs font-bold text-zinc-100 truncate">{spec.value}</div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Full Portal Description (All: Title + Specs + Price + Deskripsi Lengkap) */}
              {(detail?.completeDescription || detail?.fullDescription) && (
                <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] space-y-2 shrink-0">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      {t('fullDescPortal')}
                    </h3>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(detail.completeDescription || detail.fullDescription);
                        addToast({ type: 'success', title: 'Deskripsi Disalin', message: 'Seluruh deskripsi berhasil disalin ke clipboard.' });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-zinc-300"
                    >
                      <Copy className="w-3 h-3 text-amber-400" />
                      <span>{t('copyBtn')}</span>
                    </button>
                  </div>
                  <div className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line max-h-56 overflow-y-auto pr-1">
                    {detail.completeDescription || detail.fullDescription}
                  </div>
                </div>
              )}

              {/* Enlarged Instagram Caption Editor (Stretches to align cleanly with bottom of Left IG Column) */}
              <div className="flex-1 flex flex-col p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] gap-3">
                <div className="flex items-center justify-between shrink-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Instagram className="w-3.5 h-3.5 text-pink-400" />
                    <span>{t('igCaptionTitle')}</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(caption);
                        addToast({ type: 'success', title: 'Caption Disalin', message: 'Siap di-paste ke Instagram!' });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white"
                    >
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      <span>{t('copyCaptionBtn')}</span>
                    </button>
                    <button
                      onClick={handleSaveCaption}
                      disabled={savingCaption}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold"
                    >
                      {savingCaption ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{t('saveToSheetsBtn')}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={12}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="flex-1 min-h-[260px] w-full p-3.5 rounded-xl bg-[#0A0C12] border border-white/[0.08] text-xs text-zinc-200 leading-relaxed outline-none focus:border-amber-400/50 resize-y"
                />
              </div>
            </div>
          </div>
        ) : activeTab === 'followup' ? (
          /* FOLLOW UP TAB */
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="p-5 rounded-2xl bg-[#10131C] border border-white/[0.07] space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Phone className="w-4 h-4 text-emerald-400" />
                <span>Kontak Marketing Executive (ME)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {agentsList.map((ag, idx) => {
                  const selected = idx === selectedAgentIdx;
                  const contact = findAgentContact(ag.name);
                  const phoneDisplay = ag.phone || contact?.phone || 'Nomor belum tercantum';
                  const avatar = getAgentAvatarUrl(ag.name);
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedAgentIdx(idx)}
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2.5 ${
                        selected
                          ? 'bg-amber-400/12 border-amber-400/40'
                          : 'bg-[#0A0C12] border-white/[0.07] hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={avatar}
                          alt={ag.name}
                          className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0 bg-zinc-900"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white capitalize truncate">{ag.name}</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 font-mono truncate">{phoneDisplay}</div>
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Pesan Follow Up WhatsApp
                </label>
                <textarea
                  rows={8}
                  value={followUpMsg}
                  onChange={(e) => setFollowUpMsg(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#0A0C12] border border-white/[0.08] text-xs text-zinc-200 leading-relaxed outline-none focus:border-amber-400/50"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(followUpMsg);
                    addToast({ type: 'success', title: 'Pesan Disalin', message: 'Siap dikirim ke ME.' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white"
                >
                  <Copy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Salin Pesan</span>
                </button>
                <button
                  onClick={() => {
                    const phone = normalizeWaPhone(activeAgent?.phone);
                    const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(followUpMsg)}`;
                    window.rwcApi?.openExternal(url);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* GALLERY HD TAB */
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400">
                Klik foto mana saja untuk melihat ukuran penuh (Full-Screen Lightbox).
              </div>
              <button
                onClick={handleDownloadAll}
                disabled={downloadingAll}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold"
              >
                {downloadingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
                <span>Unduh Semua {images.length} Foto Original</span>
              </button>
            </div>

            <div className="columns-2 sm:columns-3 md:columns-4 gap-3.5 space-y-3.5">
              {images.map((url, idx) => (
                <button
                  key={idx}
                  onClick={() => setLightboxIdx(idx)}
                  className="group relative w-full break-inside-avoid rounded-2xl overflow-hidden bg-black border border-white/[0.08] hover:border-amber-400/50 transition-colors block"
                >
                  <img
                    src={getCardThumbUrl(url)}
                    onError={(e) => handleThumbFallback(e, url)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto object-contain block"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-[10px] font-mono font-bold text-white">
                    #{idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Full-Screen Lightbox rendered via Portal above Titlebar (fixes X button bug) */}
      {lightboxIdx !== null &&
        images[lightboxIdx] &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/95 flex items-center justify-center p-6 app-no-drag"
            onClick={() => setLightboxIdx(null)}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIdx(null);
              }}
              className="fixed top-14 right-6 z-[10000] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-rose-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 border border-white/20 shadow-2xl cursor-pointer transition-colors app-no-drag"
              title="Tutup (Esc)"
            >
              <X className="w-4 h-4" />
              <span>Tutup</span>
            </button>
            <div className="fixed top-14 left-6 z-[10000] px-3 py-1.5 rounded-xl bg-white/15 text-xs font-mono text-white border border-white/15">
              {lightboxIdx + 1} / {images.length}
            </div>
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((i) => (i - 1 + images.length) % images.length);
                  }}
                  className="fixed left-6 top-1/2 -translate-y-1/2 z-[10000] p-3 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((i) => (i + 1) % images.length);
                  }}
                  className="fixed right-6 top-1/2 -translate-y-1/2 z-[10000] p-3 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
            <img
              src={images[lightboxIdx]}
              alt=""
              onClick={(e) => e.stopPropagation()}
              className="max-h-[84vh] max-w-[88vw] object-contain rounded-xl shadow-2xl select-none"
            />
          </div>,
          document.body
        )}
    </div>
  );
}
