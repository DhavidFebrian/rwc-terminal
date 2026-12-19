import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  X,
  FolderOpen,
  FolderSearch,
  ImagePlus,
  Copy,
  Trash2,
  UploadCloud,
  Pencil,
  Images,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  User,
  CalendarClock,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Maximize2,
  Play,
  Pause,
  GripVertical,
  Star,
  Instagram,
} from 'lucide-react';
import { formatIndoDate } from '../../utils/months';

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp|gif|heic)$/i;

// Shared in-memory preview cache for local file paths so reopening view or cards is instant
export const localImagePreviewCache = new Map();

export async function loadLocalPreviewCached(filePath) {
  if (!filePath) return '';
  if (localImagePreviewCache.has(filePath)) return localImagePreviewCache.get(filePath);
  try {
    const dataUrl = await window.rwcApi?.getLocalImageDataUrl?.(filePath);
    if (dataUrl) {
      localImagePreviewCache.set(filePath, dataUrl);
      return dataUrl;
    }
  } catch {
    // ignore
  }
  return '';
}

function getParentDir(filePath = '') {
  const clean = String(filePath || '').trim().replace(/[\\/]+$/, '');
  const idx = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'));
  return idx > 0 ? clean.slice(0, idx) : clean;
}

function buildLocalDraftCaption(item) {
  const lokasi = item?.lokasi || 'Jakarta Selatan';
  const me = item?.namaMe || 'Marketing Executive';
  return [
    `✨ ${lokasi}`,
    '',
    `📍 Area: ${lokasi}`,
    `👤 Marketing Executive: ${me}`,
    `📅 Jadwal Produksi: ${formatIndoDate(item?.tanggal)}${item?.jam ? ` • ${item.jam}` : ''}`,
    '',
    'Hubungi kami untuk info lengkap & jadwal survey!',
    '',
    '#RayWhiteCipete #PropertiJakarta #RumahDijual #RayWhiteIndonesia',
  ].join('\n');
}

export default function LocalSchedulePhotosModal({
  item,
  localData,
  onSaveLocalData,
  onOpenEditSchedule,
  onClose,
  addToast,
}) {
  const [files, setFiles] = useState(() => (Array.isArray(localData?.files) ? localData.files : []));
  const [folderPath, setFolderPath] = useState(() => localData?.folderPath || '');
  const [caption, setCaption] = useState(() => localData?.caption || buildLocalDraftCaption(item));
  const [previews, setPreviews] = useState({});
  const [draggingExternal, setDraggingExternal] = useState(false);
  const [scanning, setScanning] = useState(false);

  // IG Carousel state (exact match with ListingDetailView Posts page)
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
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  // Drag-to-reorder state
  const [dragFromIdx, setDragFromIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  const slideCleanupRef = useRef(null);
  const slideIdxRef = useRef(0);
  slideIdxRef.current = slideIdx;
  const thumbStripRef = useRef(null);
  const thumbRefs = useRef([]);

  // Clamp slideIdx if files shrink
  useEffect(() => {
    if (files.length === 0) {
      setSlideIdx(0);
      setPrevSlideIdx(null);
    } else if (slideIdx >= files.length) {
      setSlideIdx(files.length - 1);
    }
  }, [files.length, slideIdx]);

  // Hydrate previews for current file list
  useEffect(() => {
    let active = true;
    const missing = files.filter((fp) => !previews[fp]);
    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (fp) => {
        const url = await loadLocalPreviewCached(fp);
        return [fp, url];
      })
    ).then((entries) => {
      if (!active) return;
      setPreviews((prev) => {
        const next = { ...prev };
        entries.forEach(([fp, url]) => {
          if (url) next[fp] = url;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [files]);

  // Smooth directional slide transition helper
  const goToSlide = useCallback(
    (nextIndex, forcedDir = null) => {
      if (files.length <= 1) return;
      const curr = slideIdxRef.current;
      const target = ((nextIndex % files.length) + files.length) % files.length;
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
    [files.length]
  );

  const handleNextSlide = useCallback(() => {
    if (files.length <= 1) return;
    goToSlide(slideIdxRef.current + 1, 'next');
  }, [goToSlide, files.length]);

  const handlePrevSlide = useCallback(() => {
    if (files.length <= 1) return;
    goToSlide(slideIdxRef.current - 1, 'prev');
  }, [goToSlide, files.length]);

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

  // Auto-slide timer (pauses on hover or lightbox)
  const isAutoSlideRunning = autoSlide && files.length > 1 && lightboxIdx === null && !isHoveringSlide;
  useEffect(() => {
    if (!isAutoSlideRunning) return;
    const timer = setTimeout(() => {
      goToSlide(slideIdxRef.current + 1, 'next');
    }, 3600);
    return () => clearTimeout(timer);
  }, [isAutoSlideRunning, slideIdx, slideAnimKey, goToSlide]);

  // Smoothly center active thumbnail ONLY inside horizontal strip (never scrolls page)
  useEffect(() => {
    const strip = thumbStripRef.current;
    const el = thumbRefs.current[slideIdx];
    if (!strip || !el) return;
    const targetLeft = el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [slideIdx]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lightboxIdx !== null) setLightboxIdx(null);
        else onClose();
      } else if (lightboxIdx !== null && files.length > 1) {
        if (e.key === 'ArrowRight') setLightboxIdx((i) => (i + 1) % files.length);
        if (e.key === 'ArrowLeft') setLightboxIdx((i) => (i - 1 + files.length) % files.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, files.length, onClose]);

  const commitChange = useCallback(
    (nextFiles, nextFolder, nextCaption = caption) => {
      const uniqueFiles = Array.from(new Set(nextFiles.filter(Boolean)));
      const resolvedFolder = nextFolder !== undefined ? nextFolder : uniqueFiles[0] ? getParentDir(uniqueFiles[0]) : '';
      setFiles(uniqueFiles);
      setFolderPath(resolvedFolder);
      onSaveLocalData({ folderPath: resolvedFolder, files: uniqueFiles, caption: nextCaption });
    },
    [onSaveLocalData, caption]
  );

  const handleCaptionChange = (val) => {
    setCaption(val);
    onSaveLocalData({ folderPath, files, caption: val });
  };

  // Reorder helpers
  const movePhoto = useCallback(
    (fromIndex, toIndex) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= files.length || toIndex >= files.length) {
        return;
      }
      const next = [...files];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      commitChange(next, folderPath);
      setSlideIdx(toIndex);
      setPrevSlideIdx(null);
    },
    [files, folderPath, commitChange]
  );

  const makeCover = useCallback(
    (idx) => {
      if (idx <= 0 || idx >= files.length) return;
      movePhoto(idx, 0);
      addToast?.({ type: 'success', title: 'Cover Diperbarui', message: 'Foto dipindahkan ke urutan #1 (Cover).' });
    },
    [files.length, movePhoto, addToast]
  );

  const appendDroppedOrPickedPaths = useCallback(
    async (rawPaths = [], explicitFolder = '') => {
      if (!rawPaths.length) return;
      setScanning(true);
      const collected = [];
      let detectedFolder = explicitFolder || folderPath;

      for (const p of rawPaths) {
        if (!p) continue;
        if (IMAGE_EXT_RE.test(p)) {
          collected.push(p);
          if (!detectedFolder) detectedFolder = getParentDir(p);
        } else {
          try {
            const res = await window.rwcApi?.scanFolderImages?.(p);
            if (res?.ok && Array.isArray(res.files) && res.files.length > 0) {
              detectedFolder = p;
              res.files.forEach((f) => {
                if (f?.path) collected.push(f.path);
              });
            }
          } catch {
            // ignore
          }
        }
      }

      setScanning(false);
      if (collected.length === 0) {
        addToast?.({
          type: 'warning',
          title: 'Tidak Ada Foto Ditemukan',
          message: 'Pastikan file berformat JPG, PNG, WEBP, atau pilih folder berisi foto.',
        });
        return;
      }

      const nextFolder = explicitFolder || (collected[0] ? getParentDir(collected[0]) : detectedFolder);
      commitChange([...files, ...collected], nextFolder);
      addToast?.({
        type: 'success',
        title: `${collected.length} Foto Lokal Ditambahkan`,
        message: nextFolder || 'Tersimpan untuk jadwal ini.',
      });
    },
    [files, folderPath, commitChange, addToast]
  );

  const handleExternalDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingExternal(false);
    // Ignore internal drag-reorder drops
    if (dragFromIdx !== null) return;
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length === 0) return;
    const paths = dropped
      .map((f) => window.rwcApi?.getPathForFile?.(f) || f.path)
      .filter(Boolean);
    await appendDroppedOrPickedPaths(paths);
  };

  const handlePickFolder = async () => {
    const picked = await window.rwcApi?.pickFolder?.(folderPath || undefined);
    if (!picked) return;
    setScanning(true);
    const res = await window.rwcApi?.scanFolderImages?.(picked);
    setScanning(false);
    if (res?.ok && Array.isArray(res.files) && res.files.length > 0) {
      const scannedPaths = res.files.map((f) => f.path).filter(Boolean);
      commitChange(scannedPaths, picked);
      setSlideIdx(0);
      addToast?.({
        type: 'success',
        title: `${scannedPaths.length} Foto Ditemukan`,
        message: picked,
      });
    } else {
      commitChange(files, picked);
      addToast?.({
        type: 'info',
        title: 'Path Folder Disimpan',
        message: 'Belum ada file foto di dalam folder tersebut.',
      });
    }
  };

  const handlePickFiles = async () => {
    const picked = await window.rwcApi?.pickImageFiles?.(true);
    if (!Array.isArray(picked) || picked.length === 0) return;
    await appendDroppedOrPickedPaths(picked);
  };

  const handleRemoveFile = (fp) => {
    const next = files.filter((x) => x !== fp);
    commitChange(next, next.length > 0 ? folderPath : '');
  };

  const handleClearAll = () => {
    commitChange([], '');
    setSlideIdx(0);
  };

  const activePreviewUrl = files[slideIdx] ? previews[files[slideIdx]] || '' : '';
  const prevPreviewUrl = prevSlideIdx !== null && files[prevSlideIdx] ? previews[files[prevSlideIdx]] || '' : '';

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#080A0F] overflow-hidden">
      {/* Top Bar (Exact Posts Page Style) */}
      <div className="rwc-motion-header px-6 py-3 bg-[#0E1119] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 border border-white/[0.08] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 font-mono text-xs font-bold border border-sky-400/30">
                FOTO LOKAL
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 text-[10px] font-bold uppercase border border-amber-400/25">
                {item.type || 'Foto'}
              </span>
              <h2 className="text-sm font-bold text-white truncate">{item.lokasi || 'Jadwal Tanpa ID Listing'}</h2>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handlePickFolder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 border border-white/[0.08]"
          >
            <FolderSearch className="w-3.5 h-3.5 text-amber-400" />
            <span>Pilih Folder</span>
          </button>
          <button
            type="button"
            onClick={handlePickFiles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 border border-white/[0.08]"
          >
            <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Tambah Foto</span>
          </button>
          {folderPath && (
            <button
              type="button"
              onClick={() => window.rwcApi?.openPath?.(folderPath)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 border border-emerald-500/25"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Buka Folder</span>
            </button>
          )}
          {onOpenEditSchedule && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEditSchedule(item);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs font-bold text-zinc-950 transition-colors"
              title="Input ID Listing agar otomatis mengikuti foto dari website"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Input ID Listing</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content (Identical 2-Column Spacious Posts Layout) */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT: IG Post Preview Card (Exact Posts Style) */}
          <div className="rwc-motion-cover-left lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-[540px] flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Preview Foto IG (Lokal) • Rasio 3:4
              </span>
              <span className="text-[10px] font-medium text-zinc-500">
                {files.length > 0 ? 'Klik foto untuk Layar Penuh' : 'Drag & drop foto di kanan atau ke frame ini'}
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
                    <div className="text-[11px] text-zinc-400 truncate">{item.lokasi || 'Jakarta Selatan'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {files.length > 1 && (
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
                    {files.length ? `${slideIdx + 1}/${files.length}` : '0/0'}
                  </span>
                </div>
              </div>

              {/* Locked 3:4 IG Photo Frame (Also accepts Drag & Drop directly!) */}
              <div
                className={`relative w-full aspect-[3/4] bg-black overflow-hidden group flex items-center justify-center shrink-0 transition-colors ${
                  draggingExternal ? 'ring-2 ring-inset ring-amber-400 bg-amber-400/5' : ''
                }`}
                onMouseEnter={() => setIsHoveringSlide(true)}
                onMouseLeave={() => setIsHoveringSlide(false)}
                onDragOver={(e) => {
                  if (dragFromIdx !== null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (!draggingExternal) setDraggingExternal(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraggingExternal(false);
                }}
                onDrop={handleExternalDrop}
              >
                {files.length > 0 ? (
                  <>
                    {prevPreviewUrl && (
                      <img
                        key={`out-${prevSlideIdx}-${slideAnimKey}`}
                        src={prevPreviewUrl}
                        alt=""
                        decoding="async"
                        className={`absolute inset-0 w-full h-full object-contain pointer-events-none select-none z-0 ${
                          slideDir === 'next' ? 'rwc-slide-out-next' : 'rwc-slide-out-prev'
                        }`}
                      />
                    )}

                    {activePreviewUrl ? (
                      <img
                        key={`in-${slideIdx}-${slideAnimKey}`}
                        src={activePreviewUrl}
                        alt=""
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
                    ) : (
                      <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                    )}

                    {/* Translucent Gradient Thumbnail Strip Overlaid Inside Bottom of 3:4 Photo (Draggable to Reorder!) */}
                    {files.length > 1 && (
                      <div
                        className="absolute inset-x-0 bottom-0 z-20 pt-8 pb-2.5 px-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div ref={thumbStripRef} className="flex gap-1.5 overflow-x-auto pb-0.5">
                          {files.map((fp, idx) => (
                            <button
                              key={fp}
                              type="button"
                              draggable
                              onDragStart={() => setDragFromIdx(idx)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (dragFromIdx !== null && dragOverIdx !== idx) setDragOverIdx(idx);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (dragFromIdx !== null) movePhoto(dragFromIdx, idx);
                                setDragFromIdx(null);
                                setDragOverIdx(null);
                              }}
                              onDragEnd={() => {
                                setDragFromIdx(null);
                                setDragOverIdx(null);
                              }}
                              ref={(el) => {
                                thumbRefs.current[idx] = el;
                              }}
                              onClick={() => goToSlide(idx)}
                              title="Klik untuk preview • Seret untuk ubah urutan"
                              className={`relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-black/55 backdrop-blur-sm border-2 transition-all duration-200 flex items-center justify-center cursor-grab active:cursor-grabbing ${
                                dragOverIdx === idx
                                  ? 'border-sky-400 opacity-100 scale-105'
                                  : idx === slideIdx
                                  ? 'border-amber-400 opacity-100 scale-[1.04] shadow-md shadow-black/60'
                                  : 'border-white/20 opacity-55 hover:opacity-95'
                              }`}
                            >
                              {previews[fp] ? (
                                <img src={previews[fp]} alt="" decoding="async" className="w-full h-full object-contain" />
                              ) : (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-600" />
                              )}
                              <span className="absolute bottom-0 right-0 px-1 bg-black/80 text-[8px] font-bold text-amber-300">
                                {idx + 1}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {autoSlide && files.length > 1 && (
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
                      type="button"
                      onClick={() => setLightboxIdx(slideIdx)}
                      className="absolute top-3 right-3 z-20 p-2 rounded-xl bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Lihat Layar Penuh"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>

                    {files.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrevSlide}
                          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-black/95 text-white flex items-center justify-center border border-white/15 transition-transform active:scale-90"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextSlide}
                          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-black/95 text-white flex items-center justify-center border border-white/15 transition-transform active:scale-90"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handlePickFiles}
                    className="w-full h-full flex flex-col items-center justify-center gap-2.5 text-zinc-400 hover:text-amber-300 transition-colors p-6 text-center"
                  >
                    <UploadCloud className="w-10 h-10 text-amber-400/70" />
                    <span className="text-sm font-bold text-white">Drag & Drop Foto Lokal ke Sini</span>
                    <span className="text-xs text-zinc-500 max-w-xs">
                      Atau klik untuk pilih foto / folder lokal yang belum di-upload ke website.
                    </span>
                  </button>
                )}
              </div>

              {/* IG Interaction Row */}
              <div className="px-4 py-2.5 flex items-center justify-between text-white border-t border-white/[0.06] shrink-0">
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setLiked((v) => !v)}>
                    <Heart className={`w-5 h-5 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                  </button>
                  <button type="button" onClick={handlePickFiles} title="Tambah Foto Lokal">
                    <MessageCircle className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (folderPath) {
                        navigator.clipboard.writeText(folderPath);
                        addToast?.({ type: 'info', title: 'Path Folder Disalin', message: folderPath });
                      }
                    }}
                    title="Salin Path Folder"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </div>
                <button type="button" onClick={() => setBookmarked((v) => !v)}>
                  <Bookmark className={`w-5 h-5 ${bookmarked ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>
              </div>

              {/* Live IG Caption Snippet */}
              <div className="px-4 pb-4 text-xs text-zinc-200 leading-relaxed max-h-48 overflow-y-auto whitespace-pre-line">
                {caption}
              </div>
            </div>
          </div>

          {/* RIGHT: Schedule Info, Local Folder Path, Drag & Drop + Reorder Queue, and Draft IG Caption */}
          <div className="rwc-motion-panel-up lg:col-span-6 flex flex-col gap-4 lg:pt-[24px]" style={{ animationDelay: '70ms' }}>
            {/* Schedule Info & Local Folder Path Card */}
            <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] space-y-3 shrink-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h1 className="text-base font-bold text-white leading-snug flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">{item.lokasi || 'Lokasi belum diisi'}</span>
                  </h1>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                      {formatIndoDate(item.tanggal)} {item.jam ? `• ${item.jam}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 capitalize">
                      <User className="w-3.5 h-3.5 text-amber-400" />
                      ME: <strong className="text-zinc-200">{item.namaMe || '-'}</strong>
                    </span>
                    <span>🎬 {item.staff || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Local Folder Path Display */}
              <div className="p-2.5 rounded-xl bg-[#0A0C12] border border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Path Folder Lokal
                    </div>
                    <div
                      className="text-xs font-mono text-sky-300 truncate select-text"
                      title={folderPath || 'Belum ada folder lokal'}
                    >
                      {folderPath || 'Belum ada path — drag & drop foto atau folder di bawah'}
                    </div>
                  </div>
                </div>
                {folderPath && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => window.rwcApi?.openPath?.(folderPath)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold"
                    >
                      Buka
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(folderPath);
                        addToast?.({ type: 'info', title: 'Path Disalin', message: folderPath });
                      }}
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                      title="Salin Path"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Drag & Drop + Reorder Photos Card */}
            <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] space-y-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                  <Images className="w-3.5 h-3.5 text-amber-400" />
                  <span>Atur Urutan Foto Lokal ({files.length})</span>
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePickFolder}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-zinc-200"
                  >
                    <FolderSearch className="w-3 h-3 text-amber-400" />
                    <span>Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePickFiles}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-zinc-200"
                  >
                    <ImagePlus className="w-3 h-3 text-emerald-400" />
                    <span>Foto</span>
                  </button>
                  {files.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-semibold text-rose-300 border border-rose-500/25"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Dropzone */}
              <div
                onDragOver={(e) => {
                  if (dragFromIdx !== null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (!draggingExternal) setDraggingExternal(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraggingExternal(false);
                }}
                onDrop={handleExternalDrop}
                onClick={handlePickFiles}
                className={`rounded-xl border-2 border-dashed px-4 py-3 text-center cursor-pointer transition-all ${
                  draggingExternal
                    ? 'border-amber-400 bg-amber-400/10'
                    : 'border-white/12 bg-[#0A0C12] hover:border-amber-400/45'
                }`}
              >
                {scanning ? (
                  <div className="flex items-center justify-center gap-2 text-xs text-amber-300">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memindai foto lokal...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 text-xs text-zinc-300">
                    <UploadCloud className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      <strong>Drag & drop foto / folder lokal</strong> di sini • Seret kartu foto di bawah untuk ubah urutan
                    </span>
                  </div>
                )}
              </div>

              {/* Reorderable Photo Grid */}
              {files.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {files.map((fp, idx) => {
                    const fileName = fp.split(/[\\/]/).pop() || fp;
                    const src = previews[fp];
                    const isActive = idx === slideIdx;
                    const isDropTarget = dragOverIdx === idx && dragFromIdx !== idx;
                    return (
                      <div
                        key={fp}
                        draggable
                        onDragStart={() => setDragFromIdx(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragFromIdx !== null && dragOverIdx !== idx) setDragOverIdx(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragFromIdx !== null) movePhoto(dragFromIdx, idx);
                          setDragFromIdx(null);
                          setDragOverIdx(null);
                        }}
                        onDragEnd={() => {
                          setDragFromIdx(null);
                          setDragOverIdx(null);
                        }}
                        onClick={() => goToSlide(idx)}
                        className={`group relative rounded-xl bg-[#07090F] border-2 overflow-hidden flex flex-col cursor-grab active:cursor-grabbing transition-all ${
                          isDropTarget
                            ? 'border-sky-400 scale-[1.03]'
                            : isActive
                            ? 'border-amber-400 shadow-sm shadow-amber-400/20'
                            : 'border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        <div className="relative aspect-[3/4] bg-black flex items-center justify-center overflow-hidden">
                          {src ? (
                            <img src={src} alt={fileName} decoding="async" className="w-full h-full object-contain pointer-events-none" />
                          ) : (
                            <Loader2 className="w-4 h-4 animate-spin text-zinc-600" />
                          )}

                          {/* Top Left: Order Badge + Drag Grip */}
                          <span
                            className={`absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase ${
                              idx === 0
                                ? 'bg-amber-400 text-zinc-950'
                                : 'bg-black/80 text-zinc-200 border border-white/10'
                            }`}
                          >
                            <GripVertical className="w-2.5 h-2.5" />
                            {idx === 0 ? '#1 Cover' : `#${idx + 1}`}
                          </span>

                          {/* Top Right: Remove */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveFile(fp);
                            }}
                            className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/80 hover:bg-rose-500 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Hapus foto ini"
                          >
                            <X className="w-3 h-3" />
                          </button>

                          {/* Bottom Hover Quick Reorder Controls */}
                          <div
                            className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => movePhoto(idx, idx - 1)}
                              className="p-1 rounded-md bg-black/85 hover:bg-amber-400 hover:text-zinc-950 disabled:opacity-30 text-white border border-white/15"
                              title="Geser kiri"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => makeCover(idx)}
                                className="px-1.5 py-0.5 rounded-md bg-black/85 hover:bg-amber-400 hover:text-zinc-950 text-[9px] font-bold text-amber-300 border border-amber-400/30 inline-flex items-center gap-0.5"
                                title="Jadikan foto #1 (Cover)"
                              >
                                <Star className="w-2.5 h-2.5" /> #1
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={idx === files.length - 1}
                              onClick={() => movePhoto(idx, idx + 1)}
                              className="p-1 rounded-md bg-black/85 hover:bg-amber-400 hover:text-zinc-950 disabled:opacity-30 text-white border border-white/15"
                              title="Geser kanan"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="px-1.5 py-1 text-[9px] text-zinc-400 truncate border-t border-white/[0.06]" title={fp}>
                          {fileName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Draft Instagram Caption Editor (Matches Posts Page Right Column) */}
            <div className="flex-1 flex flex-col p-4 rounded-2xl bg-[#10131C] border border-white/[0.07] gap-2.5">
              <div className="flex items-center justify-between shrink-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Instagram className="w-3.5 h-3.5 text-pink-400" />
                  <span>Draft Caption IG (Lokal)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(caption);
                    addToast?.({ type: 'success', title: 'Caption Disalin', message: 'Draft caption disalin ke clipboard.' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white"
                >
                  <Copy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Salin Caption</span>
                </button>
              </div>

              <textarea
                rows={7}
                value={caption}
                onChange={(e) => handleCaptionChange(e.target.value)}
                className="flex-1 min-h-[160px] w-full p-3 rounded-xl bg-[#0A0C12] border border-white/[0.08] text-xs text-zinc-200 leading-relaxed outline-none focus:border-amber-400/50 resize-y"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxIdx !== null && files[lightboxIdx] && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center p-6"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx(null);
            }}
            className="fixed top-5 right-5 z-[80] w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center border border-white/20"
          >
            <X className="w-5 h-5" />
          </button>

          {files.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((i) => (i - 1 + files.length) % files.length);
                }}
                className="fixed left-5 top-1/2 -translate-y-1/2 z-[80] w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center border border-white/20"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((i) => (i + 1) % files.length);
                }}
                className="fixed right-5 top-1/2 -translate-y-1/2 z-[80] w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center border border-white/20"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={previews[files[lightboxIdx]] || ''}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-lg shadow-2xl"
          />
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 text-xs text-zinc-200 font-mono">
            {lightboxIdx + 1} / {files.length} • {files[lightboxIdx].split(/[\\/]/).pop()}
          </div>
        </div>
      )}
    </div>
  );
}
