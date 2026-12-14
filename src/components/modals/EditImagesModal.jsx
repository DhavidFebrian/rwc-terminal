import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Image as ImageIcon,
  Youtube,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Loader2,
  FolderSync,
  Save,
} from 'lucide-react';

export default function EditImagesModal({ listingId, onClose, onSaved, addToast, uploadSourceDir }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.rwcApi.getEditableImages(listingId).then((res) => {
      if (!active) return;
      if (res.ok) {
        const mapped = (res.items || []).map((val, idx) => ({
          uid: `srv-${val.Id || idx}-${Date.now()}`,
          type: val.LinkYoutube ? 'youtube' : 'image',
          idListingImage: val.Id || 0,
          listingImageUrl: val.Image || '',
          localFilePath: '',
          previewUrl: val.Image || '',
          linkYoutube: val.LinkYoutube || '',
        }));
        setItems(mapped);
      } else {
        addToast({ type: 'error', title: 'Gagal memuat foto', message: res.error });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [listingId]);

  const moveItem = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    setItems(copy);
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addImagesFromPicker = async () => {
    const paths = await window.rwcApi.pickImageFiles(true);
    if (!paths || paths.length === 0) return;

    const newEntries = await Promise.all(
      paths.map(async (fp, idx) => {
        const preview = await window.rwcApi.getLocalImageDataUrl(fp);
        return {
          uid: `local-${Date.now()}-${idx}`,
          type: 'image',
          idListingImage: 0,
          listingImageUrl: '',
          localFilePath: fp,
          previewUrl: preview || '',
          linkYoutube: '',
        };
      })
    );
    setItems((prev) => [...prev, ...newEntries]);
  };

  const replaceImageAt = async (index) => {
    const paths = await window.rwcApi.pickImageFiles(false);
    if (!paths || paths.length === 0) return;
    const fp = paths[0];
    const preview = await window.rwcApi.getLocalImageDataUrl(fp);
    setItems((prev) =>
      prev.map((it, i) =>
        i === index
          ? { ...it, localFilePath: fp, listingImageUrl: '', previewUrl: preview || '' }
          : it
      )
    );
  };

  const addYoutubeRow = () => {
    setItems((prev) => [
      ...prev,
      {
        uid: `yt-${Date.now()}`,
        type: 'youtube',
        idListingImage: 0,
        listingImageUrl: '',
        localFilePath: '',
        previewUrl: '',
        linkYoutube: '',
      },
    ]);
  };

  const loadFromFinalFolder = async () => {
    const scan = await window.rwcApi.scanFolderImages(uploadSourceDir);
    if (!scan.ok || scan.files.length === 0) {
      addToast({
        type: 'error',
        title: 'Folder FINAL kosong',
        message: scan.error || `Tidak ada foto di ${uploadSourceDir}`,
      });
      return;
    }

    const newEntries = await Promise.all(
      scan.files.map(async (f, idx) => {
        const preview = await window.rwcApi.getLocalImageDataUrl(f.path);
        return {
          uid: `final-${Date.now()}-${idx}`,
          type: 'image',
          idListingImage: 0,
          listingImageUrl: '',
          localFilePath: f.path,
          previewUrl: preview || '',
          linkYoutube: '',
        };
      })
    );
    setItems(newEntries);
    addToast({
      type: 'info',
      title: 'Dimuat dari Folder FINAL',
      message: `${newEntries.length} foto siap disimpan. Klik Simpan Perubahan untuk mengupload.`,
    });
  };

  const handleSave = async () => {
    setSaving(true);
    const payload = items.map((it) => ({
      type: it.type,
      idListingImage: it.idListingImage,
      listingImageUrl: it.listingImageUrl,
      localFilePath: it.localFilePath,
      linkYoutube: it.linkYoutube,
    }));
    const res = await window.rwcApi.saveEditedImages(listingId, payload);
    setSaving(false);
    if (res.ok) {
      addToast({
        type: 'success',
        title: `Listing #${listingId} Diperbarui`,
        message: res.message || 'Foto listing berhasil disimpan.',
      });
      onSaved?.();
      onClose();
    } else {
      addToast({ type: 'error', title: 'Gagal Menyimpan', message: res.error });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#12151E] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-amber-400" />
              <span>Edit Foto Listing #{listingId}</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Atur urutan, ganti foto, tambah YouTube, atau muat langsung dari folder FINAL.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="px-5 py-3 bg-[#0E1118] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-zinc-400">
            Total slot: <span className="text-white font-semibold">{items.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadFromFinalFolder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/25 transition-colors"
            >
              <FolderSync className="w-3.5 h-3.5" />
              <span>Ganti Semua dari Folder FINAL</span>
            </button>
            <button
              onClick={addImagesFromPicker}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.07] hover:bg-white/[0.12] text-white border border-white/10 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>Tambah Gambar</span>
            </button>
            <button
              onClick={addYoutubeRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.07] hover:bg-white/[0.12] text-white border border-white/10 transition-colors"
            >
              <Youtube className="w-3.5 h-3.5 text-rose-400" />
              <span>Tambah YouTube</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span className="text-xs">Memuat foto listing...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-zinc-500 text-xs">
              Belum ada foto. Klik &quot;Tambah Gambar&quot; atau &quot;Ganti Semua dari Folder FINAL&quot;.
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.uid}
                className="flex items-center gap-4 p-3 rounded-xl bg-[#181C28] border border-white/[0.06] hover:border-white/[0.12] transition-colors"
              >
                {/* Index & Reorder */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded bg-white/[0.05] hover:bg-white/10 disabled:opacity-25 text-zinc-300"
                    title="Pindah ke atas"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono text-zinc-500">#{idx + 1}</span>
                  <button
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1 rounded bg-white/[0.05] hover:bg-white/10 disabled:opacity-25 text-zinc-300"
                    title="Pindah ke bawah"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Preview */}
                {item.type === 'image' ? (
                  <div className="w-36 h-28 rounded-lg bg-black border border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
                    {item.previewUrl ? (
                      <img src={item.previewUrl} alt="" className="w-full h-full object-contain" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-zinc-600" />
                    )}
                  </div>
                ) : (
                  <div className="w-36 h-24 rounded-lg bg-rose-500/10 border border-rose-500/20 shrink-0 flex flex-col items-center justify-center gap-1 text-rose-300">
                    <Youtube className="w-6 h-6" />
                    <span className="text-[10px] font-medium">YouTube Embed</span>
                  </div>
                )}

                {/* Details / Controls */}
                <div className="flex-1 min-w-0">
                  {item.type === 'image' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            item.localFilePath
                              ? 'bg-amber-400/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {item.localFilePath ? 'File Lokal Baru' : 'Tersimpan di Server'}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        {item.localFilePath || item.listingImageUrl || 'Belum ada file'}
                      </div>
                      <button
                        onClick={() => replaceImageAt(idx)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-zinc-200 transition-colors"
                      >
                        <Upload className="w-3 h-3 text-amber-400" />
                        <span>Ganti File Foto</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-zinc-400">URL Embed YouTube</label>
                      <input
                        type="text"
                        value={item.linkYoutube}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, linkYoutube: e.target.value } : it))
                          )
                        }
                        placeholder="https://www.youtube.com/embed/..."
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                      />
                    </div>
                  )}
                </div>

                {/* Delete */}
                <button
                  onClick={() => removeItem(idx)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                  title="Hapus slot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#0E1118] flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            Batal
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 transition-colors shadow-lg shadow-amber-500/15"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Menyimpan ke Server...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
