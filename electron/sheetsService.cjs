const dns = require('dns');
const fs = require('fs');
const path = require('path');
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxigpXtPgjTlAKhTDLeTm_UlVrVtXs3864ybMElNbNA2Yz8sMBXhjPAtZ_NxVQn8qQQ/exec';

function getDiskCachePath() {
  try {
    const { app } = require('electron');
    if (app && typeof app.getPath === 'function') {
      return path.join(app.getPath('userData'), 'sheets-cache.json');
    }
  } catch {
    // standalone node test
  }
  return null;
}

class SheetsService {
  constructor() {
    this.appsScriptUrl = DEFAULT_APPS_SCRIPT_URL;
    this.cache = new Map();
    this.inFlight = new Map();
    this._saveTimer = null;
    this.loadDiskCache();
  }

  loadDiskCache() {
    try {
      const p = getDiskCachePath();
      if (!p || !fs.existsSync(p)) return;
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const now = Date.now();
        Object.entries(parsed).forEach(([k, entry]) => {
          // Keep disk cache entries up to 24 hours for instant cold startup
          if (entry && entry.value && now - (entry.at || 0) < 24 * 60 * 60 * 1000) {
            this.cache.set(k, entry);
          }
        });
      }
    } catch {
      // ignore corrupted cache
    }
  }

  scheduleDiskSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      try {
        const p = getDiskCachePath();
        if (!p) return;
        const obj = {};
        this.cache.forEach((v, k) => {
          obj[k] = v;
        });
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, JSON.stringify(obj), 'utf8');
      } catch {
        // ignore
      }
    }, 800);
  }

  getCached(key, ttlMs = 300000) {
    const entry = this.cache.get(key);
    if (entry && Date.now() - entry.at < ttlMs) return entry.value;
    return null;
  }

  setCached(key, value) {
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 40) {
      this.cache.delete(this.cache.keys().next().value);
    }
    this.scheduleDiskSave();
  }

  async dedupe(key, fn) {
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }
    const p = Promise.resolve()
      .then(fn)
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, p);
    return p;
  }

  prefetchCurrentMonth() {
    const months = [
      'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
      'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
    ];
    const now = new Date();
    const sheetName = `${months[now.getMonth()]} ${now.getFullYear()}`;
    this.getWeeklyMeeting(sheetName, false).catch(() => {});
    this.getSchedules(sheetName, false).catch(() => {});
  }

  invalidatePrefix(prefix) {
    for (const k of this.cache.keys()) {
      if (k.startsWith(prefix)) this.cache.delete(k);
    }
    this.scheduleDiskSave();
  }

  setUrl(url) {
    if (url && url.trim()) {
      this.appsScriptUrl = url.trim();
    } else {
      this.appsScriptUrl = DEFAULT_APPS_SCRIPT_URL;
    }
  }

  getUrl() {
    return this.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL;
  }

  async getJson(params = {}) {
    const base = this.getUrl();
    const url = new URL(base);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    });

    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      throw new Error(`Apps Script HTTP ${res.status}`);
    }

    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('Respons Google Apps Script bukan JSON valid.');
    }
  }

  async postJson(payload = {}) {
    const base = this.getUrl();
    const res = await fetch(base, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      throw new Error(`Apps Script POST HTTP ${res.status}`);
    }

    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { status: 'success', message: text };
    }
  }

  // --- Production Schedules & Edit Foto Tasks ---
  async getSchedules(sheetName, force = false) {
    const key = `schedules:${sheetName}`;
    if (!force) {
      const hit = this.getCached(key);
      if (hit) return hit;
    }
    return this.dedupe(key, async () => {
      const data = await this.getJson({ sheetName });
      const result = {
        ok: true,
        schedules: Array.isArray(data.schedules) ? data.schedules : [],
        editFotoTasks: Array.isArray(data.editFotoTasks) ? data.editFotoTasks : [],
      };
      this.setCached(key, result);
      return result;
    });
  }

  async mutateSchedule(payload) {
    const data = await this.postJson(payload);
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memperbarui jadwal.' };
    }
    this.invalidatePrefix('schedules:');
    return { ok: true, data };
  }

  async mutateEditFotoTask(payload) {
    const data = await this.postJson(payload);
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memperbarui tugas edit foto.' };
    }
    this.invalidatePrefix('schedules:');
    return { ok: true, data };
  }

  // --- Weekly Meeting ---
  async getWeeklyMeeting(sheetName, force = false, fast = false) {
    const key = `meeting:${sheetName}`;
    const prevCached = this.cache.get(key)?.value;
    if (!force) {
      const hit = this.getCached(key);
      if (hit) return hit;
    }
    const dedupeKey = fast ? `${key}:fast` : key;
    return this.dedupe(dedupeKey, async () => {
      const data = await this.getJson({
        action: 'get_all_weekly_meeting_listings',
        sheetName,
      });
      if (data.status === 'error') {
        return { ok: false, error: data.message || 'Gagal memuat Weekly Meeting.' };
      }
      const rawListings = Array.isArray(data.listings) ? data.listings : [];
      const resolvedSheet = data.sheetName || sheetName;

      // Build existing highlight map from previous cache for instant fast-mode sync
      const highlightMap = new Map();
      if (prevCached && Array.isArray(prevCached.listings)) {
        prevCached.listings.forEach((item) => {
          const k = `${String(item.date || '').slice(0, 10)}::${item.no || item.row}::${item.idListing}`;
          highlightMap.set(k, Boolean(item.meHighlighted));
        });
      }

      // Full mode: enrich with live `meHighlighted` (blue #2563eb bg + white text) via per-date endpoint
      if (!fast) {
        const uniqueDates = Array.from(
          new Set(rawListings.map((l) => String(l.date || '').slice(0, 10)).filter(Boolean))
        );
        if (uniqueDates.length > 0) {
          const dateResults = await Promise.all(
            uniqueDates.map((d) =>
              this.getJson({
                action: 'get_weekly_meeting_listings',
                sheetName: resolvedSheet,
                date: d,
              }).catch(() => null)
            )
          );
          dateResults.forEach((dr) => {
            if (dr && Array.isArray(dr.listings)) {
              dr.listings.forEach((item) => {
                const k = `${String(item.date || '').slice(0, 10)}::${item.no || item.row}::${item.idListing}`;
                highlightMap.set(k, Boolean(item.meHighlighted));
              });
            }
          });
        }
      }

      const listings = rawListings.map((item) => {
        const k = `${String(item.date || '').slice(0, 10)}::${item.no || item.row}::${item.idListing}`;
        const meHighlighted = highlightMap.has(k) ? highlightMap.get(k) : Boolean(item.meHighlighted);
        return {
          ...item,
          row: item.row || item.no,
          meHighlighted,
        };
      });

      const result = {
        ok: true,
        sheetName: resolvedSheet,
        listings,
      };
      this.setCached(key, result);
      return result;
    });
  }

  async getYearlyWeeklyMeeting() {
    const data = await this.getJson({
      action: 'get_yearly_weekly_meeting_listings',
    });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memuat data tahunan.' };
    }
    return { ok: true, data };
  }

  async getYearlyIgHistory() {
    const data = await this.getJson({
      action: 'get_yearly_ig_posting_history',
    });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memuat riwayat IG.' };
    }
    return { ok: true, history: data.history || {} };
  }

  async mutateWeeklyMeeting(payload) {
    const data = await this.postJson(payload);
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memperbarui Weekly Meeting.' };
    }
    this.invalidatePrefix('meeting:');
    this.invalidatePrefix('reels:');
    return { ok: true, data };
  }

  // --- Absensi Weekly Meeting ---
  async getAbsensi(monthIndex, force = false) {
    const key = `absensi:${monthIndex}`;
    if (!force) {
      const hit = this.getCached(key);
      if (hit) return hit;
    }
    const data = await this.getJson({
      action: 'get_absensi_meeting',
      monthIndex,
    });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memuat absensi.' };
    }
    const result = {
      ok: true,
      monthIndex: data.monthIndex ?? monthIndex,
      dates: Array.isArray(data.dates) ? data.dates : [],
      marketingList: Array.isArray(data.marketingList) ? data.marketingList : [],
      dateTotals: Array.isArray(data.dateTotals) ? data.dateTotals : [],
    };
    this.setCached(key, result);
    return result;
  }

  async updateAbsensi({ row, col, present }) {
    const data = await this.postJson({
      action: 'update_absensi_meeting',
      row,
      col,
      present,
    });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal update absensi.' };
    }
    this.invalidatePrefix('absensi:');
    return { ok: true, data };
  }

  // --- Reels Publish Sheet (exact SFRD gid=506914265) ---
  async getReels(force = false) {
    const cacheKey = 'reels:all';
    if (!force) {
      const hit = this.getCached(cacheKey, 60000);
      if (hit) return { ok: true, fromCache: true, reels: hit };
    }
    const url =
      'https://docs.google.com/spreadsheets/d/1ydmss-ADSeJpw7KJyQzT44RUNaqu5wJ0UJrIxn_8EmY/gviz/tq?tqx=out:json&gid=506914265&range=B4:H1000';
    let res;
    let lastErr;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        res = await fetch(url, { method: 'GET', redirect: 'follow' });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 300));
      }
    }
    if (lastErr) throw lastErr;
    if (!res.ok) return { ok: false, error: `HTTP ${res.status} saat memuat Reels` };

    const body = await res.text();
    const startIdx = body.indexOf('google.visualization.Query.setResponse(');
    if (startIdx < 0) return { ok: false, error: 'Format respons Reels tidak valid' };
    const afterStart = body.slice(startIdx + 'google.visualization.Query.setResponse('.length);
    const endIdx = afterStart.lastIndexOf(');');
    const jsonText = endIdx >= 0 ? afterStart.slice(0, endIdx) : afterStart;

    const parsedJson = JSON.parse(jsonText);
    const rows = parsedJson?.table?.rows || [];

    const cellText = (cells, pos) => {
      const cell = cells?.[pos];
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
        return String(cell.f).trim();
      }
      if (cell.v === undefined || cell.v === null) return '';
      if (typeof cell.v === 'number') {
        return Number.isInteger(cell.v) ? String(cell.v) : String(cell.v);
      }
      return String(cell.v).trim();
    };

    const extractDriveId = (link = '') => {
      const m1 = String(link).match(/\/file\/d\/([^/?#]+)/i);
      if (m1) return m1[1];
      const m2 = String(link).match(/[?&]id=([^&#]+)/i);
      if (m2) return m2[1];
      return '';
    };

    const normalizeReelDate = (raw = '') => {
      const str = String(raw || '').trim();
      if (!str) return '';
      const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
      const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
      if (dmy) {
        let y = Number(dmy[3]);
        if (y < 100) y += 2000;
        return `${y}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
      }
      const gvizDate = str.match(/Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/);
      if (gvizDate) {
        return `${gvizDate[1]}-${String(Number(gvizDate[2]) + 1).padStart(2, '0')}-${String(gvizDate[3]).padStart(2, '0')}`;
      }
      return str;
    };

    const reels = [];
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i]?.c;
      if (!Array.isArray(cells)) continue;
      const idListing = cellText(cells, 1);
      const driveLink = cellText(cells, 2);
      if (!idListing && !driveLink) continue;

      const postingCell = cells[3];
      const postingIg =
        postingCell?.v === true ||
        String(postingCell?.f || postingCell?.v || '')
          .trim()
          .toLowerCase() === 'true';

      const rawDate = cellText(cells, 4) || (typeof cells[4]?.v === 'string' ? cells[4].v : '');
      const driveFileId = extractDriveId(driveLink);
      const thumbnailUrl = driveFileId ? `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w600` : '';

      reels.push({
        row: i + 5,
        no: Number(cellText(cells, 0)) || i + 1,
        idListing,
        driveLink,
        driveFileId,
        thumbnailUrl,
        postingIg,
        jadwalPosting: normalizeReelDate(rawDate),
        namaMe: cellText(cells, 5),
        catatan: cellText(cells, 6),
      });
    }

    this.setCached(cacheKey, reels);
    return { ok: true, reels };
  }

  // --- Saved Captions ---
  async getCaptions() {
    const data = await this.getJson({ action: 'get_captions' });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal memuat caption.' };
    }
    return { ok: true, captions: data.captions || data.data || [] };
  }

  async saveCaption(payload) {
    const data = await this.postJson({
      action: 'save_caption',
      ...payload,
    });
    if (data.status === 'error') {
      return { ok: false, error: data.message || 'Gagal menyimpan caption.' };
    }
    return { ok: true, data };
  }
}

module.exports = { SheetsService, DEFAULT_APPS_SCRIPT_URL };
