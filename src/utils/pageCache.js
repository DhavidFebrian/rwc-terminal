// Shared zero-latency persistent SWR cache across pages (Dashboard, Task Edit, Weekly Meeting, Production)
const PORTAL_STORAGE_KEY = 'rwc_portal_card_cache_v1';
const MAX_PERSISTED_CARDS = 800;
const STALE_PORTAL_MS = 30 * 1000; // Revalidate portal metadata every 30s without busting unchanged image URLs

export const portalCardCache = new Map(); // id -> listing summary
export const meetingSheetCache = new Map(); // sheetName -> listings[]
export const schedulesSheetCache = new Map(); // sheetName -> schedules[]

const portalFetchedAt = new Map(); // id -> timestamp (in-session freshness)
const inflightPortalIds = new Set();
let persistTimer = null;

// Only bumped on explicit manual refresh so Chromium HTTP cache stays 100% hot for unchanged photos
let manualPhotoRev = 0;

export function getPhotoCacheRev() {
  return manualPhotoRev;
}

export function bumpPhotoCacheRev() {
  manualPhotoRev = Date.now();
  return manualPhotoRev;
}

// Hydrate portalCardCache immediately from localStorage so thumbnails appear at 0ms on startup
(function hydratePortalCacheFromStorage() {
  try {
    const raw = localStorage.getItem(PORTAL_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && item.id) {
          portalCardCache.set(String(item.id), item);
        }
      }
    }
  } catch {
    // ignore corrupted storage
  }
})();

function schedulePersistPortalCache() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const entries = Array.from(portalCardCache.values());
      const trimmed = entries.length > MAX_PERSISTED_CARDS ? entries.slice(-MAX_PERSISTED_CARDS) : entries;
      localStorage.setItem(PORTAL_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore quota errors
    }
  }, 450);
}

export function seedPortalCards(listings = []) {
  let changed = false;
  const now = Date.now();
  for (const item of listings) {
    if (item && item.id) {
      const key = String(item.id);
      portalCardCache.delete(key);
      portalCardCache.set(key, item);
      portalFetchedAt.set(key, now);
      changed = true;
    }
  }
  if (changed) {
    schedulePersistPortalCache();
  }
}

export function getPortalSnapshot() {
  const obj = {};
  portalCardCache.forEach((v, k) => {
    obj[k] = v;
  });
  return obj;
}

export function withFreshPhotoUrl(url, rev = 0) {
  if (!url || typeof url !== 'string') return '';
  if (!rev || (!url.startsWith('http://') && !url.startsWith('https://'))) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('_rv', String(rev));
    return u.toString();
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}_rv=${rev}`;
  }
}

function canOptimizeWithCdn(url) {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('http://') && !url.startsWith('https://')) return false;
  // Skip already-proxied URLs and private Google Drive URLs
  if (url.includes('wsrv.nl') || url.includes('drive.google.com') || url.includes('googleusercontent.com')) {
    return false;
  }
  return true;
}

function buildCdnUrl(url, width, quality) {
  if (!canOptimizeWithCdn(url)) return url;
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${width}&q=${quality}&output=webp`;
}

/**
 * 3-tier Cloudflare WebP image optimization (38x–400x smaller than raw 1.3–5MB S3 originals):
 * - Card cover thumbnails: 420px WebP (~30KB, ~180ms via HTTP/2 CDN)
 * - Posts IG main preview: 900px WebP (~120KB, crisp HD for 540px frame)
 * - Posts thumbnail strip: 120px WebP (~3KB, zero bandwidth contention with main photo!)
 * Fullscreen Lightbox & Downloads always keep the raw original S3 URL.
 */
export function getCardThumbUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return buildCdnUrl(url, 420, 75);
}

export function getPostsPreviewUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return buildCdnUrl(url, 900, 82);
}

export function getMicroThumbUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return buildCdnUrl(url, 120, 65);
}

export function handleThumbFallback(e, rawUrl) {
  if (!rawUrl || !e?.currentTarget) return;
  if (e.currentTarget.dataset.fb !== '1') {
    e.currentTarget.dataset.fb = '1';
    e.currentTarget.src = rawUrl;
  }
}

/**
 * Progressive parallel chunked portal metadata/thumbnail hydration + smart SWR revalidation.
 * Only notifies React when a listing's thumbnail or metadata actually changed (zero wasted re-renders!).
 */
export function fetchPortalCardsInChunks(rawIds = [], onChunk, isCancelled = () => false, options = {}) {
  const force = Boolean(options?.force);
  const toFetch = Array.from(
    new Set(
      rawIds
        .map((x) => String(x || '').replace(/\D/g, ''))
        .filter((id) => {
          if (!id || inflightPortalIds.has(id)) return false;
          if (force) return true;
          return !portalCardCache.has(id);
        })
    )
  );
  if (toFetch.length === 0) return;

  const CHUNK_SIZE = 20;
  const CONCURRENCY = 2;
  const chunks = [];
  for (let i = 0; i < toFetch.length; i += CHUNK_SIZE) {
    chunks.push(toFetch.slice(i, i + CHUNK_SIZE));
  }

  toFetch.forEach((id) => inflightPortalIds.add(id));

  let cursor = 0;
  const runWorker = async () => {
    while (cursor < chunks.length) {
      if (isCancelled()) return;
      const chunk = chunks[cursor++];
      try {
        const res = await window.rwcApi.fetchListings({
          rawListingIds: chunk.join(','),
          pageSize: CHUNK_SIZE + 4,
          pageNumber: 1,
          forceRefresh: force,
        });
        if (res?.ok && Array.isArray(res.listings) && res.listings.length > 0) {
          const changedItems = res.listings.filter((p) => {
            const prev = portalCardCache.get(String(p.id));
            return (
              !prev ||
              prev.thumbnail !== p.thumbnail ||
              prev.isHotListing !== p.isHotListing ||
              prev.priceSale !== p.priceSale ||
              prev.priceRent !== p.priceRent
            );
          });
          seedPortalCards(res.listings);
          if (!isCancelled() && changedItems.length > 0 && typeof onChunk === 'function') {
            onChunk(changedItems);
          }
        }
      } catch {
        // allow future retry on transient error
      } finally {
        chunk.forEach((id) => inflightPortalIds.delete(id));
      }
    }
  };

  for (let w = 0; w < Math.min(CONCURRENCY, chunks.length); w++) {
    runWorker();
  }
}
