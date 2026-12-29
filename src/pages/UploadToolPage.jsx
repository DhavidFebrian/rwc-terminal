import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  UploadCloud,
  FolderOpen,
  FolderCog,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Plus,
  Monitor,
  AlertTriangle,
  X,
  FileImage,
  Search,
  GripVertical,
  Star,
  HardDriveUpload,
  ExternalLink,
} from 'lucide-react';
import ListingPreviewBanner from '../components/ListingPreviewBanner';
import { getAgentAvatarUrl } from '../utils/agents';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function UploadToolPage({
  initialListingId = '',
  onClearInitialId,
  settings,
  onUpdateSettings,
  addToast,
}) {
  const [listingId, setListingId] = useState(initialListingId || '');
  const [resolvedListing, setResolvedListing] = useState(null);
  const [sourceDir, setSourceDir] = useState(
    settings?.uploadSourceDir || 'C:\\Users\\dhavi\\Pictures\\UPDATE FOTO LISTING\\FINAL'
  );
  const [files, setFiles] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Standby — embedded browser siap menampilkan proses upload live');
  const [lastResult, setLastResult] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [webviewReady, setWebviewReady] = useState(false);
  const [autoBackup, setAutoBackup] = useState(settings?.autoBackupToDrive !== false);
  const [backupState, setBackupState] = useState(null);
  const webviewRef = useRef(null);
  const queueScrollRef = useRef(null);

  useEffect(() => {
    if (initialListingId) {
      setListingId(initialListingId);
      onClearInitialId?.();
    }
  }, [initialListingId, onClearInitialId]);

  useEffect(() => {
    if (settings?.uploadSourceDir) setSourceDir(settings.uploadSourceDir);
  }, [settings?.uploadSourceDir]);

  useEffect(() => {
    const unsubUp = window.rwcApi?.onUploadProgress((data) => {
      if (typeof data?.percent === 'number') setUploadPercent(data.percent);
      if (data?.message) setStatusMessage(data.message);
    });
    const unsubBk = window.rwcApi?.onBackupProgress?.((data) => {
      setBackupState(data);
      if (data?.stage === 'done') {
        addToast({
          type: 'success',
          title: `Backup Google Drive #${data.idListing} Selesai`,
          message: data.message,
        });
      } else if (data?.stage === 'error') {
        addToast({
          type: 'error',
          title: `Backup Google Drive #${data.idListing} Gagal`,
          message: data.message,
        });
      }
    });
    return () => {
      unsubUp && unsubUp();
      unsubBk && unsubBk();
    };
  }, [addToast]);

  useEffect(() => {
    const wv = webviewRef.current;
    if (!wv) return;
    const onReady = () => setWebviewReady(true);
    wv.addEventListener('dom-ready', onReady);
    return () => wv.removeEventListener('dom-ready', onReady);
  }, []);

  const scanFolder = useCallback(async (dir) => {
    setScanning(true);
    const res = await window.rwcApi.scanFolderImages(dir);
    if (res.ok) {
      const withThumbs = await Promise.all(
        res.files.map(async (f) => ({
          ...f,
          preview: await window.rwcApi.getLocalImageDataUrl(f.path),
        }))
      );
      setFiles(withThumbs);
    } else {
      setFiles([]);
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    scanFolder(sourceDir);
  }, [sourceDir, scanFolder]);

  const handlePickFolder = async () => {
    const picked = await window.rwcApi.pickFolder(sourceDir);
    if (picked) {
      setSourceDir(picked);
      onUpdateSettings?.({ uploadSourceDir: picked });
    }
  };

  const appendPathsToQueue = async (paths) => {
    const valid = paths.filter((p) => p && /\.(jpe?g|png|webp|bmp|gif)$/i.test(p));
    if (valid.length === 0) return;
    const added = await Promise.all(
      valid.map(async (fp) => ({
        name: fp.split(/[\\/]/).pop(),
        path: fp,
        size: 0,
        preview: await window.rwcApi.getLocalImageDataUrl(fp),
      }))
    );
    setFiles((prev) => [...prev, ...added]);
    addToast({ type: 'info', title: 'Foto Ditambahkan', message: `${added.length} file ditambahkan ke antrean.` });
  };

  const handleAddFiles = async () => {
    const paths = await window.rwcApi.pickImageFiles(true);
    if (paths?.length) await appendPathsToQueue(paths);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Only show external file drop highlight when dragging files from OS (not internal reorder)
    if (dragIdx === null && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (dragIdx !== null) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length === 0) return;
    const paths = dropped.map((f) => window.rwcApi?.getPathForFile?.(f) || f.path).filter(Boolean);
    await appendPathsToQueue(paths);
  };

  const handleItemDragStart = (e, idx) => {
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const autoScrollQueue = (clientY) => {
    const el = queueScrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const edge = 65;
    if (clientY < rect.top + edge) {
      el.scrollTop -= 20;
    } else if (clientY > rect.bottom - edge) {
      el.scrollTop += 20;
    }
  };

  const handleItemDragOver = (e, idx) => {
    if (dragIdx === null) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    autoScrollQueue(e.clientY);
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  };

  const makeFirstPhoto = (idx) => {
    if (idx <= 0) return;
    setFiles((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.unshift(picked);
      return copy;
    });
    if (queueScrollRef.current) {
      queueScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    addToast({ type: 'info', title: 'Cover #1 Diatur', message: 'Foto dipindahkan ke urutan pertama (#1).' });
  };

  const handleItemDrop = (e, targetIdx) => {
    if (dragIdx === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (dragIdx !== targetIdx) {
      setFiles((prev) => {
        const copy = [...prev];
        const [moved] = copy.splice(dragIdx, 1);
        copy.splice(targetIdx, 0, moved);
        return copy;
      });
    }
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const handleItemDragEnd = () => {
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const moveFile = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setFiles(copy);
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const requestUploadConfirm = (e) => {
    e?.preventDefault();
    const id = listingId.trim();
    if (!/^\d+$/.test(id)) {
      addToast({ type: 'error', title: 'ID Tidak Valid', message: 'Masukkan nomor Listing ID yang valid (angka).' });
      return;
    }
    if (files.length === 0) {
      addToast({ type: 'error', title: 'Tidak Ada Foto', message: 'Folder sumber tidak memiliki foto untuk diupload.' });
      return;
    }
    setShowConfirmModal(true);
  };

  const executeUpload = useCallback(async () => {
    setShowConfirmModal(false);
    const id = listingId.trim();
    const wv = webviewRef.current;
    let wcId = null;
    try {
      wcId = wv?.getWebContentsId?.();
    } catch {
      wcId = null;
    }

    if (!wcId) {
      addToast({
        type: 'error',
        title: 'Embedded Browser Belum Siap',
        message: 'Tunggu 1-2 detik hingga preview website selesai dimuat lalu klik Upload lagi.',
      });
      return;
    }

    setUploading(true);
    setUploadPercent(5);
    setLastResult(null);
    if (autoBackup) {
      setBackupState({
        idListing: id,
        stage: 'downloading',
        percent: 5,
        message: `Menyiapkan backup foto asli #${id} ke Google Drive...`,
      });
    }
    setStatusMessage(`Memulai proses visual upload ${files.length} foto untuk Listing #${id}...`);

    const res = await window.rwcApi.visualUploadInWebview({
      webContentsId: wcId,
      idListing: id,
      filePaths: files.map((f) => f.path),
      autoBackup,
    });

    setUploading(false);
    setLastResult({ id, ...res });

    if (res.ok) {
      setUploadPercent(100);
      addToast({
        type: 'success',
        title: `Listing #${id} Berhasil Diupdate!`,
        message: `${res.count} foto berhasil terupload ke website.`,
      });
    } else {
      addToast({ type: 'error', title: `Gagal Update #${id}`, message: res.error });
    }
  }, [listingId, files, addToast]);

  useEffect(() => {
    if (!showConfirmModal) return;
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'y') {
        e.preventDefault();
        executeUpload();
      } else if (e.key.toLowerCase() === 'n' || e.key === 'Escape') {
        e.preventDefault();
        setShowConfirmModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showConfirmModal, executeUpload]);

  const targetTitle =
    resolvedListing?.detail?.title ||
    (resolvedListing?.listing
      ? `${(resolvedListing.listing.propertyTypes || ['Properti']).join(' / ')} ${resolvedListing.listing.area || ''}`
      : `Listing #${listingId}`);
  const targetMe = resolvedListing?.detail?.agents?.[0]?.name || resolvedListing?.listing?.agent || '-';
  const targetThumb = resolvedListing?.images?.[0]?.Image || resolvedListing?.listing?.thumbnail || '';

  return (
    <div className="h-full overflow-y-auto smooth-scroll p-6 bg-[#080A0F]">
      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-amber-400" />
              <span>Auto Upload & Update Foto Listing</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Kiri: Cari ID & Preview Listing Besar • Kanan: Drag & Drop Foto + Monitor Proses Real-Time
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#10131C] border border-white/10 text-xs text-zinc-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoBackup}
                onChange={(e) => {
                  setAutoBackup(e.target.checked);
                  onUpdateSettings?.({ autoBackupToDrive: e.target.checked });
                }}
                className="accent-emerald-400 w-3.5 h-3.5"
              />
              <HardDriveUpload className="w-3.5 h-3.5 text-emerald-400" />
              <span>Auto Backup Foto Asli → Google Drive</span>
            </label>

            <button
              type="button"
              onClick={requestUploadConfirm}
              disabled={uploading || files.length === 0 || !listingId.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 transition-colors shadow-lg shadow-amber-500/20"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
              <span>{uploading ? `Mengupload (${uploadPercent}%)...` : `Upload ${files.length} Foto ke #${listingId || '...'}`}</span>
            </button>
          </div>
        </div>

        {/* Live Background Google Drive Backup Status Banner */}
        {backupState && (
          <div
            className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
              backupState.stage === 'done'
                ? 'bg-emerald-500/10 border-emerald-500/30'
                : backupState.stage === 'error'
                ? 'bg-rose-500/10 border-rose-500/30'
                : 'bg-[#10131C] border-sky-400/30'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {backupState.stage === 'done' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : backupState.stage === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-semibold text-white truncate">{backupState.message}</div>
                {backupState.stage !== 'done' && backupState.stage !== 'error' && (
                  <div className="w-full max-w-md h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-200"
                      style={{ width: `${backupState.percent || 10}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {backupState.driveUrl && (
                <button
                  type="button"
                  onClick={() => window.rwcApi?.openExternal(backupState.driveUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-xs font-semibold border border-emerald-400/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Google Drive</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBackupState(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 2-Column Studio: LEFT = Search & Large Listing Preview | RIGHT = Drag & Drop + Monitor (Matched Height) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT COLUMN (5 cols): Search ID + Large Preview */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-2">
              <label className="block text-xs font-bold text-zinc-300">
                Cari & Pilih Nomor Listing ID Tujuan <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={listingId}
                  onChange={(e) => setListingId(e.target.value)}
                  placeholder="Ketik ID Listing (misal: 13232)..."
                  disabled={uploading}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#080A0F] border border-white/15 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-400 font-mono"
                />
              </div>
            </div>

            <ListingPreviewBanner listingId={listingId} onResolved={setResolvedListing} />
          </div>

          {/* RIGHT COLUMN (7 cols): Folder + Drag & Drop Queue + Live Process Monitor */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Folder Source Bar */}
            <div className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-zinc-300">Folder Sumber Foto (FINAL)</label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddFiles}
                    disabled={uploading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10"
                  >
                    <Plus className="w-3 h-3 text-amber-400" /> Tambah File
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sourceDir}
                  onChange={(e) => setSourceDir(e.target.value)}
                  disabled={uploading}
                  className="flex-1 h-9 px-3 rounded-xl bg-[#080A0F] border border-white/10 text-xs text-zinc-200 outline-none focus:border-amber-400/60"
                />
                <button
                  type="button"
                  onClick={() => scanFolder(sourceDir)}
                  className="px-2.5 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200"
                  title="Scan Ulang"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin text-amber-400' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handlePickFolder}
                  className="px-2.5 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200"
                  title="Ganti Folder"
                >
                  <FolderCog className="w-3.5 h-3.5 text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={() => window.rwcApi?.openPath(sourceDir)}
                  className="px-2.5 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200"
                  title="Buka di Explorer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-zinc-300" />
                </button>
              </div>
            </div>

            {/* Drag & Drop Queue */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                isDragging
                  ? 'bg-amber-400/10 border-amber-400 border-dashed'
                  : 'bg-[#10131C] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <FileImage className="w-4 h-4 text-amber-400" />
                  <span>Area Drag & Drop • Antrean Upload ({files.length})</span>
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-400 hidden sm:inline">
                    Seret foto dari Explorer atau drag kartu untuk atur urutan
                  </span>
                  {files.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFiles([]);
                        addToast({ type: 'info', title: 'Antrean Dikosongkan', message: 'Semua foto di antrean telah dihapus.' });
                      }}
                      disabled={uploading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear All</span>
                    </button>
                  )}
                </div>
              </div>

              {scanning ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Memindai folder...</span>
                </div>
              ) : files.length === 0 ? (
                <div className="py-14 text-center text-xs text-zinc-400 border-2 border-dashed border-white/10 rounded-xl space-y-2">
                  <UploadCloud className="w-8 h-8 text-amber-400/70 mx-auto" />
                  <div className="font-semibold text-zinc-200">Seret & Lepas (Drag & Drop) foto di sini</div>
                  <div className="text-[11px] text-zinc-500">Atau klik &quot;Tambah File&quot; / taruh di folder FINAL</div>
                </div>
              ) : (
                <div
                  ref={queueScrollRef}
                  onDragOver={(e) => {
                    if (dragIdx !== null) {
                      e.preventDefault();
                      autoScrollQueue(e.clientY);
                    }
                  }}
                  className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[360px] overflow-y-auto pr-1"
                >
                  {files.map((f, idx) => {
                    const isDragged = dragIdx === idx;
                    const isOver = dragOverIdx === idx && dragIdx !== null && dragIdx !== idx;
                    const isFirst = idx === 0;
                    return (
                      <div
                        key={`${f.path}-${idx}`}
                        draggable={!uploading}
                        onDragStart={(e) => handleItemDragStart(e, idx)}
                        onDragOver={(e) => handleItemDragOver(e, idx)}
                        onDrop={(e) => handleItemDrop(e, idx)}
                        onDragEnd={handleItemDragEnd}
                        className={`group rounded-xl overflow-hidden bg-[#080A0F] border flex flex-col cursor-grab active:cursor-grabbing transition-all ${
                          isDragged
                            ? 'opacity-40 border-amber-400/60 scale-95'
                            : isOver
                            ? 'border-amber-400 ring-2 ring-amber-400/40'
                            : isFirst
                            ? 'border-amber-400/70 ring-1 ring-amber-400/25'
                            : 'border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        <div className="relative h-36 bg-black overflow-hidden flex items-center justify-center">
                          {f.preview && (
                            <img
                              src={f.preview}
                              alt={f.name}
                              draggable={false}
                              className="w-full h-full object-contain pointer-events-none select-none"
                            />
                          )}
                          <span
                            className={`absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                              isFirst ? 'bg-amber-400 text-zinc-950' : 'bg-black/80 text-amber-300'
                            }`}
                          >
                            <GripVertical className={`w-2.5 h-2.5 ${isFirst ? 'text-zinc-900' : 'text-zinc-400'}`} />
                            {isFirst ? 'COVER #1' : `#${idx + 1}`}
                          </span>
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                            {!isFirst && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  makeFirstPhoto(idx);
                                }}
                                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-black/80 hover:bg-amber-400 text-amber-300 hover:text-zinc-950 text-[9px] font-bold border border-amber-400/40 transition-colors"
                                title="Jadikan Foto Urutan Pertama (#1 / Cover)"
                              >
                                <Star className="w-2.5 h-2.5" />
                                <span>#1</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeFile(idx)}
                              className="p-1 rounded-lg bg-black/75 hover:bg-rose-500 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Hapus foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="p-2 flex items-center justify-between gap-1">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-zinc-200 truncate">{f.name}</div>
                            {f.size > 0 && <div className="text-[10px] text-zinc-500">{formatBytes(f.size)}</div>}
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveFile(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-zinc-400 hover:text-white"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveFile(idx, 1)}
                              disabled={idx === files.length - 1}
                              className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-zinc-400 hover:text-white"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Embedded Browser Process Monitor (NO external Chrome window! Stretches to match Left Column) */}
            <div className="flex-1 flex flex-col p-4 rounded-2xl bg-[#0D1018] border border-white/[0.08] gap-2.5">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Monitor className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-white truncate">
                    Live Browser Proses Upload
                  </h2>
                  {!webviewReady && (
                    <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Memuat...
                    </span>
                  )}
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    uploading
                      ? 'bg-amber-400/20 text-amber-300'
                      : lastResult?.ok
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : lastResult && !lastResult.ok
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {uploading ? `${uploadPercent}%` : lastResult?.ok ? 'SELESAI' : lastResult ? 'ERROR' : 'READY'}
                </span>
              </div>

              {/* Status Line + Progress Bar */}
              <div className="text-[11px] text-amber-300/95 font-medium truncate shrink-0">{statusMessage}</div>
              <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden shrink-0">
                <div
                  className={`h-full transition-all duration-200 ${
                    lastResult && !lastResult.ok
                      ? 'bg-rose-500'
                      : lastResult?.ok
                      ? 'bg-emerald-400'
                      : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                  }`}
                  style={{ width: `${uploading || lastResult ? uploadPercent : 0}%` }}
                />
              </div>

              {/* Embedded Live Chromium Webview showing login -> filter -> Edit Foto -> slot-by-slot upload */}
              <div className="w-full flex-1 min-h-[640px] rounded-xl overflow-hidden border border-white/10 bg-white flex">
                <webview
                  ref={webviewRef}
                  src="https://raywhitecipete.net/SocialMedia?returnUrl=%2FSocialMedia%2FHome"
                  partition="persist:rwc-upload-browser"
                  style={{ width: '100%', height: '100%', minHeight: '640px', flex: 1 }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Y / N Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#12151E] border border-amber-400/35 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-amber-400/[0.06]">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>Konfirmasi Upload Foto (Y / N)</span>
              </div>
              <button onClick={() => setShowConfirmModal(false)} className="p-1 rounded-lg text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-zinc-300 leading-relaxed">
                Pastikan nomor Listing ID tujuan sudah benar. Seluruh foto lama pada listing ini akan diganti dengan{' '}
                <strong className="text-white">{files.length} foto</strong> baru dari antrean.
              </p>

              <div className="p-3.5 rounded-xl bg-[#080A0F] border border-white/10 flex items-center gap-3">
                {targetThumb && (
                  <img
                    src={targetThumb}
                    alt=""
                    className="w-16 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-zinc-950 font-mono font-extrabold text-xs">
                      #{listingId.trim()}
                    </span>
                    <span className="text-zinc-400">{files.length} foto baru</span>
                  </div>
                  <div className="font-bold text-white truncate">{targetTitle}</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <img src={getAgentAvatarUrl(targetMe)} alt="" className="w-4 h-4 rounded-full object-cover" />
                    <span className="capitalize">ME: {targetMe}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1018] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10"
              >
                Batal (N)
              </button>
              <button
                type="button"
                onClick={executeUpload}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 shadow-lg shadow-amber-500/20"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Ya, Upload Sekarang (Y)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
