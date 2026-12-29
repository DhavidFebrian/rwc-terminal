import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  Filter,
  RotateCcw,
  Search,
  LayoutGrid,
  List,
  ArrowUpDown,
  FileDown,
  Pencil,
  Sparkles,
  Images,
  Share2,
  DownloadCloud,
  UploadCloud,
  Copy,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  User,
  BedDouble,
  Bath,
  FileBadge,
  Check,
  RefreshCw,
  Eye,
  Flame,
} from 'lucide-react';
import MultiSelect from '../components/MultiSelect';
import { useAutoRefresh } from '../utils/useAutoRefresh';
import { useLanguage } from '../utils/i18n';
import { seedPortalCards, getCardThumbUrl, handleThumbFallback } from '../utils/pageCache';
import EditImagesModal from '../components/modals/EditImagesModal';
import DownloadDesignModal from '../components/modals/DownloadDesignModal';
import DownloadSelectedModal from '../components/modals/DownloadSelectedModal';
import DownloadPdfModal from '../components/modals/DownloadPdfModal';

const INITIAL_FILTERS = {
  pageSize: 100,
  pageNumber: 1,
  sortDirection: 'desc',
  sortBy: 'id_listing',
  isForSale: false,
  isForRent: false,
  propertyTypes: [],
  rawListingIds: '',
  priceMin: '',
  priceMax: '',
  landSizeMin: '',
  landSizeMax: '',
  marketingAgents: [],
  address: '',
  pointOfCompass: [],
  roadWidth: [],
  statusListing: '-1',
  isHotListing: false,
  isDibawahNjop: false,
};

const ListingCard = memo(function ListingCard({
  item,
  priority,
  isSelected,
  isDownloading,
  onOpenDetail,
  onToggleSelect,
  onCopyShare,
  onEditImages,
  onOpenDesign,
  onQuickDownload,
  onOpenSelectedImages,
  onJumpToUpload,
}) {
  return (
    <div
      onClick={() => onOpenDetail(item)}
      onMouseEnter={() => window.rwcApi?.prefetchDetail?.(item.id)}
      className={`listing-card-perf surface-card group rounded-2xl border overflow-hidden flex flex-col cursor-pointer transition-colors ${
        isSelected
          ? 'border-amber-400/80 ring-1 ring-amber-400/30'
          : 'border-white/[0.07] hover:border-amber-400/35'
      }`}
    >
      {/* 3:4 Full-Bleed Card with Full-Fill Cover Image */}
      <div className="relative aspect-[3/4] bg-[#05070B] overflow-hidden flex items-center justify-center">
        {item.thumbnail ? (
          <img
            src={getCardThumbUrl(item.thumbnail)}
            onError={(e) => handleThumbFallback(e, item.thumbnail)}
            alt={`Listing ${item.id}`}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs">
            No Image
          </div>
        )}

        {/* Smooth Bottom Gradient for Legible Overlay Text */}
        <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/95 via-black/65 to-transparent pointer-events-none" />

        {/* Top Left: Select + ID */}
        <div
          className="absolute top-2.5 left-2.5 flex items-center gap-2 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onToggleSelect(item.id)}
            className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
              isSelected
                ? 'bg-amber-400 border-amber-400 text-zinc-950'
                : 'bg-black/75 border-white/30 hover:border-amber-400'
            }`}
            title="Pilih untuk PDF"
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </button>
          <span className="px-2 py-0.5 rounded-md bg-black/75 text-xs font-mono font-bold text-amber-300 border border-white/10">
            #{item.id}
          </span>
          {item.isHotListing && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase tracking-wide shadow">
              <Flame className="w-2.5 h-2.5 fill-white" />
              HOT
            </span>
          )}
        </div>

        {/* Top Right: Quick Detail & Copy Link */}
        <div
          className="absolute top-2.5 right-2.5 flex items-center gap-1 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onOpenDetail(item)}
            className="p-1.5 rounded-lg bg-black/75 hover:bg-amber-400 hover:text-zinc-950 text-zinc-200 border border-white/10 transition-colors"
            title="Lihat Detail Posts"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onCopyShare(item)}
            className="p-1.5 rounded-lg bg-black/75 hover:bg-white/20 text-zinc-200 border border-white/10 transition-colors"
            title="Salin Link Client"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom Transparent Overlay: Badges + Price + Area + ME + Specs + Actions */}
        <div className="absolute inset-x-0 bottom-0 p-3.5 z-10 space-y-2.5">
          {/* Property Types & Certificate */}
          <div className="flex flex-wrap gap-1.5 pointer-events-none">
            {item.propertyTypes.map((pt, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold uppercase tracking-wide"
              >
                {pt}
              </span>
            ))}
            {item.ownership && (
              <span className="px-2 py-0.5 rounded-md bg-black/65 text-zinc-100 text-[10px] font-semibold border border-white/15">
                {item.ownership}
              </span>
            )}
          </div>

          {/* Prices (Transparent Overlay) */}
          <div className="space-y-0.5 overlay-text-shadow pointer-events-none">
            {item.priceSale && (
              <div className="text-[15px] font-extrabold text-white tracking-tight flex items-baseline gap-1.5 leading-tight">
                <span className="text-[10px] font-bold uppercase text-emerald-400">Jual</span>
                <span>{item.priceSale}</span>
              </div>
            )}
            {item.priceRent && (
              <div className="text-xs font-bold text-amber-300 flex items-baseline gap-1.5 leading-tight">
                <span className="text-[10px] font-bold uppercase text-amber-400/90">Sewa</span>
                <span>{item.priceRent}</span>
              </div>
            )}
          </div>

          {/* Area, ME, KT/KM (Transparent Overlay) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-200 overlay-text-shadow pointer-events-none">
            {item.area && (
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <MapPin className="w-3 h-3 text-amber-400" />
                {item.area}
              </span>
            )}
            {item.agent && (
              <span className="inline-flex items-center gap-1 capitalize text-zinc-200">
                <User className="w-3 h-3 text-zinc-300" />
                {item.agent}
              </span>
            )}
            {item.kt && (
              <span className="inline-flex items-center gap-1 text-zinc-200">
                <BedDouble className="w-3 h-3 text-zinc-300" />
                {item.kt}
              </span>
            )}
            {item.km && (
              <span className="inline-flex items-center gap-1 text-zinc-200">
                <Bath className="w-3 h-3 text-zinc-300" />
                {item.km}
              </span>
            )}
          </div>

          {/* Translucent Action Strip */}
          <div
            className="pt-2 border-t border-white/15 grid grid-cols-4 gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => onEditImages(item.id)}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-black/60 hover:bg-black/85 border border-white/10 text-[10px] font-semibold text-zinc-100 transition-colors"
              title="Edit Foto"
            >
              <Pencil className="w-3 h-3 text-amber-400" />
              <span>Edit</span>
            </button>

            <button
              onClick={() => onOpenDesign(item.id)}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-black/60 hover:bg-black/85 border border-white/10 text-[10px] font-semibold text-zinc-100 transition-colors"
              title="Download Design 1-3"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Design</span>
            </button>

            <button
              onClick={() => onQuickDownload(item.id)}
              disabled={isDownloading}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200 transition-colors"
              title="Auto Download Semua Foto Original"
            >
              {isDownloading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <DownloadCloud className="w-3 h-3" />
              )}
              <span>Unduh</span>
            </button>

            <button
              onClick={() => onJumpToUpload(item.id)}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-400/35 text-[10px] font-semibold text-amber-200 transition-colors"
              title="Auto Upload dari Folder FINAL"
            >
              <UploadCloud className="w-3 h-3" />
              <span>Upload</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default function DashboardPage({
  quickSearchId,
  quickResetTick,
  onClearQuickSearch,
  addToast,
  settings,
  onJumpToUpload,
  onOpenListingDetail,
}) {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState('grid');

  const [listings, setListings] = useState([]);
  const [visibleCount, setVisibleCount] = useState(24);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, hasNext: false, hasPrev: false });
  const [filterOptions, setFilterOptions] = useState({
    propertyTypes: [],
    marketingAgents: [],
    pointOfCompass: [],
    roadWidth: [],
    statusListing: [],
  });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [quickDownloadingId, setQuickDownloadingId] = useState(null);

  // Modals
  const [editModalId, setEditModalId] = useState(null);
  const [designModal, setDesignModal] = useState(null);
  const [selectedImagesModalId, setSelectedImagesModalId] = useState(null);
  const [showPdfModal, setShowPdfModal] = useState(false);

  const loadMoreRef = useRef(null);

  const loadListings = useCallback(
    async (f, forceRefresh = false) => {
      setLoading(true);
      const res = await window.rwcApi.fetchListings({ ...f, forceRefresh });
      if (res.ok) {
        const list = res.listings || [];
        seedPortalCards(list);
        setListings(list);
        setVisibleCount(24);
        setPagination(res.pagination || { currentPage: 1, totalPages: 1, hasNext: false, hasPrev: false });
        if (res.filterOptions) setFilterOptions(res.filterOptions);
        setSelectedIds([]);
      } else {
        addToast({ type: 'error', title: 'Gagal memuat listing', message: res.error });
      }
      setLoading(false);
    },
    [addToast]
  );

  useEffect(() => {
    loadListings(appliedFilters, false);
  }, [appliedFilters, loadListings]);

  // Handle quick search clear (X) from titlebar: reset ID filter & immediately refresh listings
  useEffect(() => {
    if (quickResetTick > 0) {
      const next = { ...INITIAL_FILTERS, pageNumber: 1 };
      setFilters(next);
      setAppliedFilters(next);
      loadListings(next, true);
    }
  }, [quickResetTick, loadListings]);

  // Silent background auto-refresh every 30 seconds (plus window focus) — keeps HTTP cache hot for unchanged photos!
  useAutoRefresh(() => {
    window.rwcApi.fetchListings({ ...appliedFilters, forceRefresh: true }).then((res) => {
      if (res.ok && res.listings) {
        seedPortalCards(res.listings);
        setListings(res.listings);
        if (res.pagination) setPagination(res.pagination);
      }
    });
  }, 30000, true);

  // Progressive reveal as user scrolls (keeps DOM lightweight and 60fps smooth)
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= listings.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(c + 24, listings.length));
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, listings.length]);

  // Handle quick search from titlebar
  useEffect(() => {
    if (quickSearchId) {
      const next = { ...INITIAL_FILTERS, rawListingIds: quickSearchId, pageNumber: 1 };
      setFilters(next);
      setAppliedFilters(next);
      onClearQuickSearch?.();
    }
  }, [quickSearchId, onClearQuickSearch]);

  const handleApplyFilters = (e) => {
    e?.preventDefault();
    setAppliedFilters({ ...filters, pageNumber: 1 });
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
  };

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) =>
      prev.length === listings.length && listings.length > 0 ? [] : listings.map((l) => l.id)
    );
  }, [listings]);

  const toggleSelectOne = useCallback((id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleToggleSort = () => {
    const nextDir = appliedFilters.sortDirection === 'desc' ? 'asc' : 'desc';
    const next = { ...appliedFilters, sortDirection: nextDir, sortBy: 'id_listing', pageNumber: 1 };
    setFilters(next);
    setAppliedFilters(next);
  };

  const handlePageSizeChange = (size) => {
    const next = { ...appliedFilters, pageSize: Number(size), pageNumber: 1 };
    setFilters(next);
    setAppliedFilters(next);
  };

  const goToPage = (page) => {
    if (page < 1 || page > pagination.totalPages || page === pagination.currentPage) return;
    const next = { ...appliedFilters, pageNumber: page };
    setFilters(next);
    setAppliedFilters(next);
  };

  const handleQuickDownload = useCallback(
    async (id) => {
      setQuickDownloadingId(id);
      const res = await window.rwcApi.downloadListingPhotos(id, settings?.downloadDir);
      setQuickDownloadingId(null);
      if (res.ok) {
        addToast({
          type: 'success',
          title: `Foto #${id} Terunduh`,
          message: `${res.count} foto resolusi asli disimpan.`,
          openPath: res.outDir,
        });
      } else {
        addToast({ type: 'error', title: `Gagal Unduh #${id}`, message: res.error });
      }
    },
    [settings?.downloadDir, addToast]
  );

  const handleCopyShareLink = useCallback(
    (listing) => {
      navigator.clipboard.writeText(listing.shareUrl);
      addToast({ type: 'info', title: 'Link Disalin', message: listing.shareUrl });
    },
    [addToast]
  );

  const handleOpenDesign = useCallback((id) => setDesignModal({ id, version: 'v1' }), []);

  const activeFilterCount = [
    appliedFilters.isForSale,
    appliedFilters.isForRent,
    appliedFilters.propertyTypes.length > 0,
    appliedFilters.rawListingIds,
    appliedFilters.priceMin,
    appliedFilters.priceMax,
    appliedFilters.landSizeMin,
    appliedFilters.landSizeMax,
    appliedFilters.marketingAgents.length > 0,
    appliedFilters.address,
    appliedFilters.pointOfCompass.length > 0,
    appliedFilters.roadWidth.length > 0,
    appliedFilters.statusListing && appliedFilters.statusListing !== '-1',
    appliedFilters.isHotListing,
    appliedFilters.isDibawahNjop,
  ].filter(Boolean).length;

  const displayedListings = listings.slice(0, visibleCount);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#080A0F]">
      {/* Sleek Header */}
      <div className="px-6 py-3.5 border-b border-white/[0.06] bg-[#0D1018] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-base font-bold text-white tracking-tight">{t('dashboardTitle')}</h1>
          <p className="text-[11px] text-zinc-400">
            <strong className="text-zinc-200">{listings.length}</strong> listing •{' '}
            <strong className="text-zinc-200">{pagination.currentPage}</strong>/{pagination.totalPages} •{' '}
            <span className="text-amber-300 font-medium">{t('dashboardSubtitleSuffix')}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Inline Quick Filter Form */}
          <form onSubmit={handleApplyFilters} className="hidden md:flex items-center gap-1.5">
            <input
              type="text"
              value={filters.rawListingIds}
              onChange={(e) => setFilters({ ...filters, rawListingIds: e.target.value })}
              placeholder={t('searchIdPlaceholder')}
              className="w-32 h-8 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50 font-mono"
            />
            <input
              type="text"
              value={filters.address}
              onChange={(e) => setFilters({ ...filters, address: e.target.value })}
              placeholder={t('searchAreaPlaceholder')}
              className="w-36 h-8 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold transition-colors"
            >
              {t('searchBtn')}
            </button>
          </form>

          {/* Bulk PDF */}
          <button
            onClick={() => {
              if (selectedIds.length === 0) {
                addToast({ type: 'info', title: 'Pilih Listing', message: 'Centang minimal 1 listing untuk membuat PDF.' });
                return;
              }
              setShowPdfModal(true);
            }}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border transition-colors ${
              selectedIds.length > 0
                ? 'bg-amber-400 text-zinc-950 border-amber-300'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}</span>
          </button>

          {/* Filter Lanjutan Toggle */}
          <button
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium border transition-colors ${
              showFilters || activeFilterCount > 0
                ? 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                : 'bg-white/[0.04] text-zinc-300 hover:text-white border-white/[0.08]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Sort */}
          <button
            onClick={handleToggleSort}
            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
            <span>{appliedFilters.sortDirection === 'desc' ? 'Terbaru' : 'Terlama'}</span>
          </button>

          {/* Page Size */}
          <select
            value={appliedFilters.pageSize}
            onChange={(e) => handlePageSizeChange(e.target.value)}
            className="h-8 px-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-200 outline-none"
          >
            <option value={100} className="bg-[#12151E]">100</option>
            <option value={200} className="bg-[#12151E]">200</option>
            <option value={300} className="bg-[#12151E]">300</option>
          </select>

          {/* View Switcher */}
          <div className="flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08]">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1 rounded-md ${
                viewMode === 'grid' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
              title="Kartu"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1 rounded-md ${
                viewMode === 'table' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
              title="Tabel"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => loadListings(appliedFilters, true)}
            disabled={loading}
            className="p-1.5 h-8 w-8 flex items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
            title="Refresh paksa dari server"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Subtle top progress bar when refreshing with existing listings visible */}
      {loading && listings.length > 0 && (
        <div className="h-0.5 w-full bg-amber-400/20 overflow-hidden shrink-0">
          <div className="h-full w-1/2 bg-amber-400 animate-pulse" />
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto smooth-scroll p-6 space-y-5">
        {/* Advanced Filter Drawer */}
        {showFilters && (
          <form
            onSubmit={handleApplyFilters}
            className="p-4 rounded-2xl bg-[#10131C] border border-white/[0.08] space-y-4"
          >
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">No. Listing</label>
                <input
                  type="text"
                  value={filters.rawListingIds}
                  onChange={(e) => setFilters({ ...filters, rawListingIds: e.target.value })}
                  placeholder="Pisahkan koma (,)"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <MultiSelect
                label="Kategori"
                options={filterOptions.propertyTypes}
                selected={filters.propertyTypes}
                onChange={(val) => setFilters({ ...filters, propertyTypes: val })}
                placeholder="Semua Kategori"
              />

              <MultiSelect
                label="Agen Marketing"
                options={filterOptions.marketingAgents}
                selected={filters.marketingAgents}
                onChange={(val) => setFilters({ ...filters, marketingAgents: val })}
                placeholder="Semua Agen"
              />

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Alamat / Area</label>
                <input
                  type="text"
                  value={filters.address}
                  onChange={(e) => setFilters({ ...filters, address: e.target.value })}
                  placeholder="Multi lokasi koma (,)"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Harga Min (Rp)</label>
                <input
                  type="number"
                  value={filters.priceMin}
                  onChange={(e) => setFilters({ ...filters, priceMin: e.target.value })}
                  placeholder="0"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Harga Max (Rp)</label>
                <input
                  type="number"
                  value={filters.priceMax}
                  onChange={(e) => setFilters({ ...filters, priceMax: e.target.value })}
                  placeholder="Tanpa batas"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">LT Min (m²)</label>
                <input
                  type="number"
                  value={filters.landSizeMin}
                  onChange={(e) => setFilters({ ...filters, landSizeMin: e.target.value })}
                  placeholder="Min LT"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">LT Max (m²)</label>
                <input
                  type="number"
                  value={filters.landSizeMax}
                  onChange={(e) => setFilters({ ...filters, landSizeMax: e.target.value })}
                  placeholder="Max LT"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400/50"
                />
              </div>

              <MultiSelect
                label="Hadap (Compass)"
                options={filterOptions.pointOfCompass}
                selected={filters.pointOfCompass}
                onChange={(val) => setFilters({ ...filters, pointOfCompass: val })}
                placeholder="Semua Arah"
              />

              <MultiSelect
                label="Lebar Jalan"
                options={filterOptions.roadWidth}
                selected={filters.roadWidth}
                onChange={(val) => setFilters({ ...filters, roadWidth: val })}
                placeholder="Semua Lebar"
              />

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Status</label>
                <select
                  value={filters.statusListing}
                  onChange={(e) => setFilters({ ...filters, statusListing: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#080A0F] border border-white/[0.08] text-xs text-white outline-none focus:border-amber-400/50"
                >
                  {filterOptions.statusListing.length === 0 ? (
                    <option value="-1">Semua</option>
                  ) : (
                    filterOptions.statusListing.map((o) => (
                      <option key={o.value} value={o.value} className="bg-[#12151E]">
                        {o.label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'isForSale', label: 'For Sale' },
                    { key: 'isForRent', label: 'For Rent' },
                    { key: 'isHotListing', label: 'Hot' },
                    { key: 'isDibawahNjop', label: '< NJOP' },
                  ].map((pill) => {
                    const active = filters[pill.key];
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => setFilters({ ...filters, [pill.key]: !active })}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                            : 'bg-[#080A0F] text-zinc-400 border-white/[0.08] hover:text-white'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white"
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border ${
                    selectedIds.length === listings.length && listings.length > 0
                      ? 'bg-amber-400 border-amber-400 text-zinc-950'
                      : 'border-white/20 bg-[#080A0F]'
                  }`}
                >
                  {selectedIds.length === listings.length && listings.length > 0 && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </span>
                <span>Pilih Semua ({selectedIds.length}/{listings.length})</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Terapkan Filter</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Listings Display */}
        {loading && listings.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl bg-[#10131C] border border-white/[0.05] overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/10] bg-white/[0.04]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 w-2/3 bg-white/[0.06] rounded" />
                  <div className="h-3 w-1/2 bg-white/[0.04] rounded" />
                  <div className="h-8 w-full bg-white/[0.04] rounded-lg mt-3" />
                </div>
              </div>
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="py-24 text-center rounded-2xl bg-[#10131C] border border-white/[0.06]">
            <p className="text-sm font-semibold text-zinc-300">Tidak ada listing ditemukan</p>
            <p className="text-xs text-zinc-500 mt-1">Coba ubah atau reset filter pencarian Anda.</p>
          </div>
        ) : viewMode === 'grid' ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {displayedListings.map((item, idx) => (
                <ListingCard
                  key={item.id}
                  item={item}
                  priority={idx < 12}
                  isSelected={selectedIds.includes(item.id)}
                  isDownloading={quickDownloadingId === item.id}
                  onOpenDetail={onOpenListingDetail}
                  onToggleSelect={toggleSelectOne}
                  onCopyShare={handleCopyShareLink}
                  onEditImages={setEditModalId}
                  onOpenDesign={handleOpenDesign}
                  onQuickDownload={handleQuickDownload}
                  onOpenSelectedImages={setSelectedImagesModalId}
                  onJumpToUpload={onJumpToUpload}
                />
              ))}
            </div>
            {visibleCount < listings.length && (
              <div ref={loadMoreRef} className="py-4 text-center text-xs text-zinc-500">
                Memuat listing lainnya ({visibleCount}/{listings.length})...
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl bg-[#10131C] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#0D1018] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="p-3 w-10">
                      <button
                        onClick={toggleSelectAll}
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          selectedIds.length === listings.length && listings.length > 0
                            ? 'bg-amber-400 border-amber-400 text-zinc-950'
                            : 'border-white/25'
                        }`}
                      >
                        {selectedIds.length === listings.length && listings.length > 0 && (
                          <Check className="w-3 h-3 stroke-[3]" />
                        )}
                      </button>
                    </th>
                    <th className="p-3 w-28">Foto</th>
                    <th className="p-3">Detail Listing</th>
                    <th className="p-3">Harga</th>
                    <th className="p-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {displayedListings.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    const isDownloading = quickDownloadingId === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => onOpenListingDetail(item)}
                        className={`cursor-pointer hover:bg-white/[0.03] transition-colors ${
                          isSelected ? 'bg-amber-400/[0.05]' : ''
                        }`}
                      >
                        <td className="p-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => toggleSelectOne(item.id)}
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              isSelected ? 'bg-amber-400 border-amber-400 text-zinc-950' : 'border-white/25'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>
                        </td>
                        <td className="p-3">
                          <img
                            src={getCardThumbUrl(item.thumbnail, item._thumbRev)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="w-24 h-20 object-contain rounded-lg border border-white/10 bg-black"
                          />
                        </td>
                        <td className="p-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-amber-300">#{item.id}</span>
                            {item.isHotListing && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
                                <Flame className="w-2.5 h-2.5 fill-white" /> HOT
                              </span>
                            )}
                            {item.propertyTypes.map((pt, i) => (
                              <span
                                key={i}
                                className="px-1.5 py-0.5 rounded bg-white/[0.08] text-[10px] font-semibold text-zinc-200"
                              >
                                {pt}
                              </span>
                            ))}
                            {item.ownership && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                <FileBadge className="w-3 h-3" /> {item.ownership}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                            {item.area && <span>Area: <strong className="text-zinc-200">{item.area}</strong></span>}
                            {item.agent && <span className="capitalize">Agen: <strong className="text-zinc-200">{item.agent}</strong></span>}
                            {item.kt && <span>KT: {item.kt}</span>}
                            {item.km && <span>KM: {item.km}</span>}
                          </div>
                        </td>
                        <td className="p-3 space-y-0.5 whitespace-nowrap">
                          {item.priceSale && <div className="font-semibold text-white">Jual: {item.priceSale}</div>}
                          {item.priceRent && <div className="text-amber-300">Sewa: {item.priceRent}</div>}
                        </td>
                        <td className="p-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={() => setEditModalId(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-zinc-200"
                            >
                              Edit Foto
                            </button>
                            <button
                              onClick={() => setDesignModal({ id: item.id, version: 'v1' })}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-zinc-200"
                            >
                              Design
                            </button>
                            <button
                              onClick={() => setSelectedImagesModalId(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-zinc-200"
                            >
                              Pilih Foto
                            </button>
                            <button
                              onClick={() => handleQuickDownload(item.id)}
                              disabled={isDownloading}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-medium text-emerald-300"
                            >
                              {isDownloading ? '...' : 'Unduh'}
                            </button>
                            <button
                              onClick={() => onJumpToUpload(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 text-[11px] font-medium text-amber-300"
                            >
                              Upload
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {visibleCount < listings.length && (
              <div ref={loadMoreRef} className="py-4 text-center text-xs text-zinc-500">
                Memuat baris lainnya ({visibleCount}/{listings.length})...
              </div>
            )}
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 pb-4">
            <div className="text-xs text-zinc-400">
              Halaman <strong className="text-white">{pagination.currentPage}</strong> dari{' '}
              <strong className="text-white">{pagination.totalPages}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => goToPage(pagination.currentPage - 1)}
                disabled={!pagination.hasPrev}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10131C] border border-white/[0.08] text-xs text-zinc-300 hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                onClick={() => goToPage(pagination.currentPage + 1)}
                disabled={!pagination.hasNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10131C] border border-white/[0.08] text-xs text-zinc-300 hover:text-white disabled:opacity-35"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {editModalId && (
        <EditImagesModal
          listingId={editModalId}
          uploadSourceDir={settings?.uploadSourceDir}
          onClose={() => setEditModalId(null)}
          onSaved={() => loadListings(appliedFilters)}
          addToast={addToast}
        />
      )}

      {designModal && (
        <DownloadDesignModal
          listingId={designModal.id}
          initialVersion={designModal.version}
          onClose={() => setDesignModal(null)}
          addToast={addToast}
        />
      )}

      {selectedImagesModalId && (
        <DownloadSelectedModal
          listingId={selectedImagesModalId}
          onClose={() => setSelectedImagesModalId(null)}
          addToast={addToast}
        />
      )}

      {showPdfModal && (
        <DownloadPdfModal
          selectedIds={selectedIds}
          filter={appliedFilters}
          onClose={() => setShowPdfModal(false)}
          addToast={addToast}
        />
      )}
    </div>
  );
}
