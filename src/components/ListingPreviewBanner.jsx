import React, { useEffect, useState } from 'react';
import {
  Loader2,
  MapPin,
  BedDouble,
  Bath,
  Car,
  Ruler,
  Home,
  FileBadge,
  Phone,
  ExternalLink,
  AlertCircle,
  Send,
  ChevronLeft,
  ChevronRight,
  Flame,
  Image as ImageIcon,
  Copy,
  FileText,
} from 'lucide-react';
import { findAgentContact, getAgentAvatarUrl } from '../utils/agents';
import { portalCardCache } from '../utils/pageCache';

export default function ListingPreviewBanner({ listingId, onResolved }) {
  const cleanId = String(listingId || '').replace(/\D/g, '');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [photoIdx, setPhotoIdx] = useState(0);

  useEffect(() => {
    if (!cleanId || cleanId.length < 4) {
      setData(null);
      setError('');
      setPhotoIdx(0);
      onResolved?.(null);
      return;
    }

    // 0ms instant preview from shared portalCardCache if available
    const cachedSummary = portalCardCache.get(cleanId);
    if (cachedSummary) {
      setData({
        ok: true,
        listing: cachedSummary,
        detail: null,
        images: cachedSummary.thumbnail ? [{ Image: cachedSummary.thumbnail }] : [],
      });
      setPhotoIdx(0);
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!cachedSummary) setLoading(true);
      setError('');
      const res = await window.rwcApi.lookupListing(cleanId);
      if (cancelled) return;
      setLoading(false);
      if (res.ok && (res.listing || res.detail || (res.images && res.images.length > 0))) {
        setData(res);
        setPhotoIdx(0);
        onResolved?.(res);
      } else if (!cachedSummary) {
        setData(null);
        setError(`Listing #${cleanId} tidak ditemukan di portal.`);
        onResolved?.(null);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanId]);

  if (!cleanId || cleanId.length < 4) {
    return (
      <div className="p-8 rounded-2xl bg-[#10131C] border border-dashed border-white/10 text-center space-y-2 text-zinc-500">
        <ImageIcon className="w-8 h-8 mx-auto opacity-40" />
        <div className="text-xs font-medium text-zinc-400">Ketik Nomor Listing ID (min. 4 digit)</div>
        <div className="text-[11px] text-zinc-500">
          Foto properti, spesifikasi, harga, & kontak Marketing Executive akan tampil otomatis di sini.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 rounded-2xl bg-[#10131C] border border-amber-400/25 flex items-center justify-center gap-2.5 text-xs text-amber-300">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Memuat foto, spek & kontak marketing #{cleanId}...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-xs text-rose-200">
        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!data) return null;

  const { listing, detail, images = [] } = data;
  const photos =
    detail?.gallery?.length > 0
      ? detail.gallery
      : images.length > 0
      ? images.map((i) => i.Image).filter(Boolean)
      : listing?.thumbnail
      ? [listing.thumbnail]
      : [];
  const title = detail?.title || `${(listing?.propertyTypes || ['Properti']).join(' / ')} ${listing?.area || ''}`.trim();
  const priceSale = detail?.priceSale || listing?.priceSale;
  const priceRent = detail?.priceRent || listing?.priceRent;
  const isHot = Boolean(detail?.isHotListing || listing?.isHotListing);

  // Build ALL Marketing Executives (supports 1, 2, 3+ co-listing MEs like #12000 Donny & Iskandar)
  const agentsList = (() => {
    const list = [];
    const seen = new Set();
    const pushAgent = (name, phone = '') => {
      const cleanName = String(name || '').trim();
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const contact = findAgentContact(cleanName);
      const resolvedPhone = phone || contact?.phone || '';
      list.push({
        name: cleanName,
        phone: resolvedPhone,
        instagram: contact?.instagram || '',
        avatar: getAgentAvatarUrl(cleanName),
        waPhone: resolvedPhone.replace(/[^\d]/g, '').replace(/^0/, '62'),
      });
    };

    if (Array.isArray(detail?.agents) && detail.agents.length > 0) {
      detail.agents.forEach((a) => pushAgent(a.name, a.phone));
    }
    if (list.length === 0 && listing?.agent) {
      String(listing.agent)
        .split(/[,/&]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((n) => pushAgent(n));
    }
    return list;
  })();

  return (
    <div className="rounded-2xl bg-[#10131C] border border-amber-400/30 overflow-hidden shadow-xl space-y-0">
      {/* 3:4 Full Portrait Photo Viewer */}
      {photos.length > 0 && (
        <div className="relative bg-black border-b border-white/[0.08]">
          <div className="relative aspect-[3/4] w-full max-w-[360px] mx-auto flex items-center justify-center overflow-hidden bg-black">
            <img
              src={photos[photoIdx]}
              alt=""
              decoding="async"
              className="w-full h-full object-cover"
            />
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i > 0 ? i - 1 : photos.length - 1))}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center border border-white/15"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i < photos.length - 1 ? i + 1 : 0))}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center border border-white/15"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/80 text-[10px] font-mono text-white border border-white/15">
              {photoIdx + 1} / {photos.length}
            </span>
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 font-mono text-xs font-extrabold">
                #{cleanId}
              </span>
              {isHot && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-black uppercase">
                  <Flame className="w-3 h-3 fill-white" /> HOT PROPERTY
                </span>
              )}
              {detail?.isSold && (
                <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black">SOLD</span>
              )}
            </div>
          </div>

          {/* Larger Thumbnail Strip */}
          {photos.length > 1 && (
            <div className="p-2 bg-[#080A0F] flex gap-1.5 overflow-x-auto">
              {photos.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  className={`h-16 w-20 rounded-lg overflow-hidden bg-black shrink-0 border-2 flex items-center justify-center transition-colors ${
                    idx === photoIdx ? 'border-amber-400' : 'border-white/10 opacity-65 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="" loading="lazy" className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Details & Marketing Contact */}
      <div className="p-4 space-y-3.5">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white leading-snug">{title}</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {priceSale && <span className="font-extrabold text-emerald-400">Jual: {priceSale}</span>}
            {priceRent && <span className="font-bold text-amber-300">Sewa: {priceRent}</span>}
          </div>
          {listing?.area && (
            <div className="inline-flex items-center gap-1 text-xs text-zinc-400">
              <MapPin className="w-3.5 h-3.5 text-amber-400" /> {listing.area}
            </div>
          )}
        </div>

        {/* Specs Grid */}
        <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-200">
          {detail?.luasTanah && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <Ruler className="w-3 h-3 text-amber-400" /> LT {detail.luasTanah}
            </span>
          )}
          {detail?.luasBangunan && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <Home className="w-3 h-3 text-amber-400" /> LB {detail.luasBangunan}
            </span>
          )}
          {(detail?.kt || listing?.kt) && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <BedDouble className="w-3 h-3 text-amber-400" /> KT {detail?.kt || listing?.kt}
            </span>
          )}
          {(detail?.km || listing?.km) && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <Bath className="w-3 h-3 text-amber-400" /> KM {detail?.km || listing?.km}
            </span>
          )}
          {detail?.carport && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <Car className="w-3 h-3 text-amber-400" /> Carport {detail.carport}
            </span>
          )}
          {(detail?.sertifikat || listing?.ownership) && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F] border border-white/[0.07]">
              <FileBadge className="w-3 h-3 text-amber-400" /> {detail?.sertifikat || listing?.ownership}
            </span>
          )}
        </div>

        {/* All Marketing Executive Contact Cards (supports 1, 2, 3+ MEs) */}
        {agentsList.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Marketing Executive ({agentsList.length})
              </span>
              <button
                type="button"
                onClick={() => window.rwcApi?.openExternal(`https://raywhitecipete.net/ListingView/Detail/${cleanId}`)}
                className="inline-flex items-center gap-1 text-[10px] text-amber-400 hover:underline"
                title="Buka di Portal"
              >
                <span>Buka Portal</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2">
              {agentsList.map((ag, idx) => (
                <div
                  key={`${ag.name}-${idx}`}
                  className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.08] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ag.avatar}
                      alt={ag.name}
                      className="w-10 h-10 rounded-full object-cover border border-amber-400/40 bg-zinc-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white capitalize truncate">
                        {ag.name}
                        {agentsList.length > 1 && (
                          <span className="ml-1.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300">
                            ME {idx + 1}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400" />
                        <span>{ag.phone || '-'}</span>
                      </div>
                      {ag.instagram && <div className="text-[10px] text-pink-300">@{ag.instagram}</div>}
                    </div>
                  </div>
                  {ag.waPhone && (
                    <button
                      type="button"
                      onClick={() => window.rwcApi?.openExternal(`https://api.whatsapp.com/send?phone=${ag.waPhone}`)}
                      className="p-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 shrink-0"
                      title={`Chat WhatsApp ${ag.name}`}
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full Portal Description (fills column height cleanly & gives full context) */}
        {(detail?.completeDescription || detail?.fullDescription) && (
          <div className="p-3.5 rounded-xl bg-[#080A0F] border border-white/[0.07] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                <span>Deskripsi Lengkap (Web)</span>
              </span>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(detail.completeDescription || detail.fullDescription)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-medium text-zinc-300"
                title="Salin deskripsi"
              >
                <Copy className="w-3 h-3 text-amber-400" />
                <span>Salin</span>
              </button>
            </div>
            <div className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line max-h-[380px] overflow-y-auto pr-1">
              {detail.completeDescription || detail.fullDescription}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
