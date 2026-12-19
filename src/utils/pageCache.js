// Shared zero-latency persistent SWR cache across pages (Dashboard, Task Edit, Weekly Meeting, Production)
const PORTAL_STORAGE_KEY = 'rwc_portal_card_cache_v1';
const MAX_PERSISTED_CARDS = 800;

export const portalCardCache = new Map(); // id -> listing summary
export const meetingSheetCache = new Map(); // sheetName -> listings[]
export const schedulesSheetCache = new Map(); // sheetName -> schedules[]

const inflightPortalIds = new Set();
let persistTimer = null;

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
  for (const item of listings) {
    if (item && item.id) {
      const key = String(item.id);
      // Delete and re-insert so Map order reflects most-recently-used for LRU trimming
      portalCardCache.delete(key);
      portalCardCache.set(key, item);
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

/**
 * Return direct image URL so Chromium's native multi-threaded network & HTTP disk cache handles decoding
 * with zero Electron main-process blocking.
 */
export function getCardThumbUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return url;
}

/**
 * Progressive parallel chunked portal metadata/thumbnail hydration.
 * Splits missing IDs into small 16-ID chunks (3 concurrent) so the first visible cards paint in ~300ms
 * instead of stalling behind one giant 80-100 ID server query.
 */
export function fetchPortalCardsInChunks(rawIds = [], onChunk, isCancelled = () => false) {
  const missing = Array.from(
    new Set(
      rawIds
        .map((x) => String(x || '').replace(/\D/g, ''))
        .filter((id) => id && !portalCardCache.has(id) && !inflightPortalIds.has(id))
    )
  );
  if (missing.length === 0) return;

  const CHUNK_SIZE = 16;
  const CONCURRENCY = 3;
  const chunks = [];
  for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
    chunks.push(missing.slice(i, i + CHUNK_SIZE));
  }

  missing.forEach((id) => inflightPortalIds.add(id));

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
        });
        if (res?.ok && Array.isArray(res.listings) && res.listings.length > 0) {
          seedPortalCards(res.listings);
          if (!isCancelled() && typeof onChunk === 'function') {
            onChunk(res.listings);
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
