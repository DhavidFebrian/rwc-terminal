const fs = require('fs');
const path = require('path');
const dns = require('dns');
const cheerio = require('cheerio');

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const BASE_URL = 'https://raywhitecipete.net';

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  updateFromResponse(res) {
    let setCookies = [];
    if (typeof res.headers.getSetCookie === 'function') {
      setCookies = res.headers.getSetCookie();
    } else {
      const raw = res.headers.get('set-cookie');
      if (raw) setCookies = [raw];
    }
    for (const sc of setCookies) {
      const pair = sc.split(';')[0];
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1).trim();
        if (value === '' || sc.toLowerCase().includes('max-age=0')) {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, value);
        }
      }
    }
  }

  getHeader() {
    const parts = [];
    for (const [k, v] of this.cookies.entries()) {
      parts.push(`${k}=${v}`);
    }
    return parts.join('; ');
  }

  clear() {
    this.cookies.clear();
  }
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.bmp') return 'image/bmp';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*]+/g, '_').trim();
}

function parseContentDispositionFilename(header, fallback) {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match) return sanitizeFilename(decodeURIComponent(utf8Match[1]));
  const match = header.match(/filename="?([^";]+)"?/i);
  if (match) return sanitizeFilename(match[1]);
  return fallback;
}

class RwcService {
  constructor() {
    this.jar = new CookieJar();
    this.credentials = {
      email: 'sosmedrwc@gmail.com',
      password: 'sosial123$',
    };
    this.loggedIn = false;
    this.detailCache = new Map();
    this.listingsCache = new Map();
    this.imagesCache = new Map();
    this.hotListingIds = new Set();
    this.hotLoadedAt = 0;
  }

  async ensureHotListingIds(force = false) {
    if (!force && this.hotListingIds.size > 0 && Date.now() - this.hotLoadedAt < 5 * 60 * 1000) {
      return this.hotListingIds;
    }
    try {
      const fetchHotPage = async (pageNumber) => {
        const res = await this.fetchWithCookies(
          `/SocialMedia/Home/Index?PageSize=300&PageNumber=${pageNumber}&SortDirection=desc&IsHotListing=true`,
          { method: 'GET' }
        );
        const html = await res.text();
        if (this.isLoginPageHtml(html)) return [];
        const $ = cheerio.load(html);
        const ids = [];
        $('.ckb-select-listing').each((_, el) => {
          const id = String($(el).attr('data-idlisting') || '').trim();
          if (id) ids.push(id);
        });
        return ids;
      };
      const [p1, p2] = await Promise.all([fetchHotPage(1), fetchHotPage(2)]);
      const nextSet = new Set([...p1, ...p2]);
      if (nextSet.size > 0) {
        this.hotListingIds = nextSet;
        this.hotLoadedAt = Date.now();
      }
    } catch {
      // ignore hot listing background fetch errors
    }
    return this.hotListingIds;
  }

  setCredentials(email, password) {
    this.credentials = { email, password };
  }

  async fetchWithCookies(urlPath, options = {}, maxRedirects = 8) {
    let currentUrl = urlPath.startsWith('http') ? urlPath : `${BASE_URL}${urlPath}`;
    let currentOptions = { ...options };

    for (let i = 0; i <= maxRedirects; i++) {
      const headers = new Headers(currentOptions.headers || {});
      const cookieHeader = this.jar.getHeader();
      if (cookieHeader) headers.set('Cookie', cookieHeader);
      if (!headers.has('User-Agent')) {
        headers.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
      }

      let res;
      let lastErr;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          res = await fetch(currentUrl, {
            ...currentOptions,
            headers,
            redirect: 'manual',
          });
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (attempt < 3) {
            await new Promise((r) => setTimeout(r, 300 * attempt));
          }
        }
      }
      if (lastErr) throw lastErr;

      this.jar.updateFromResponse(res);

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return res;
        currentUrl = new URL(loc, currentUrl).toString();
        // Switch POST to GET on 301/302/303 redirect
        if ([301, 302, 303].includes(res.status)) {
          currentOptions = {
            method: 'GET',
            headers: {},
          };
        }
        continue;
      }

      return res;
    }

    throw new Error('Terlalu banyak redirect dari server.');
  }

  isLoginPageHtml(html) {
    return (
      typeof html === 'string' &&
      (html.includes('id="Email"') || html.includes('name="Password"')) &&
      !html.includes('id="tblListingOverview"')
    );
  }

  async login(email, password) {
    if (email) this.credentials.email = email;
    if (password) this.credentials.password = password;

    this.jar.clear();
    this.loggedIn = false;

    // First GET login page to capture any initial cookies/session
    await this.fetchWithCookies('/SocialMedia?returnUrl=%2FSocialMedia%2FHome', { method: 'GET' });

    const body = new URLSearchParams();
    body.set('Email', this.credentials.email);
    body.set('Password', this.credentials.password);

    const res = await this.fetchWithCookies('/SocialMedia?returnUrl=%2FSocialMedia%2FHome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const html = await res.text();
    if (this.isLoginPageHtml(html)) {
      this.loggedIn = false;
      return { ok: false, error: 'Email atau password salah, atau login ditolak server.' };
    }

    this.loggedIn = true;
    // Warm HOT PROPERTY IDs set in background immediately after login
    this.ensureHotListingIds(false).catch(() => {});
    return { ok: true, email: this.credentials.email };
  }

  async ensureLoggedIn() {
    if (!this.loggedIn) {
      const r = await this.login();
      if (!r.ok) throw new Error(r.error);
    }
  }

  async logout() {
    try {
      await this.fetchWithCookies('/SocialMedia/Account/Logout', { method: 'GET' });
    } catch {
      // ignore
    }
    this.jar.clear();
    this.loggedIn = false;
    return { ok: true };
  }

  buildListingQuery(filters = {}) {
    const params = new URLSearchParams();
    params.set('PageSize', String(filters.pageSize || 100));
    params.set('PageNumber', String(filters.pageNumber || 1));
    params.set('SortDirection', filters.sortDirection || 'desc');
    params.set('SortBy', filters.sortBy || '');

    if (filters.isForSale) params.set('IsForSale', 'true');
    if (filters.isForRent) params.set('IsForRent', 'true');

    if (Array.isArray(filters.propertyTypes)) {
      filters.propertyTypes.forEach((v) => params.append('PropertyTypes', String(v)));
    }
    if (filters.rawListingIds) params.set('RawListingIds', String(filters.rawListingIds).trim());
    if (filters.priceMin) params.set('PriceMin', String(filters.priceMin));
    if (filters.priceMax) params.set('PriceMax', String(filters.priceMax));
    if (filters.landSizeMin) params.set('LandSizeMin', String(filters.landSizeMin));
    if (filters.landSizeMax) params.set('LandSizeMax', String(filters.landSizeMax));

    if (Array.isArray(filters.marketingAgents)) {
      filters.marketingAgents.forEach((v) => params.append('MarketingAgents', String(v)));
    }
    if (filters.address) params.set('Address', String(filters.address).trim());

    if (Array.isArray(filters.pointOfCompass)) {
      filters.pointOfCompass.forEach((v) => params.append('PointOfCompass', String(v)));
    }
    if (Array.isArray(filters.roadWidth)) {
      filters.roadWidth.forEach((v) => params.append('RoadWidth', String(v)));
    }
    if (filters.statusListing !== undefined && filters.statusListing !== '' && filters.statusListing !== null) {
      params.set('StatusListing', String(filters.statusListing));
    }
    if (filters.isHotListing) params.set('IsHotListing', 'true');
    if (filters.isDibawahNjop) params.set('IsDibawahNjop', 'true');

    return params.toString();
  }

  parseListingsHtml(html) {
    const $ = cheerio.load(html);

    // Extract dynamic filter options
    const extractOptions = (selector) => {
      const opts = [];
      $(selector).find('option').each((_, el) => {
        const value = $(el).attr('value');
        const label = $(el).text().replace(/\s+/g, ' ').trim();
        if (value !== undefined) {
          opts.push({ value, label });
        }
      });
      return opts;
    };

    const filterOptions = {
      propertyTypes: extractOptions('#propertyTypes'),
      marketingAgents: extractOptions('#marketingAgent'),
      pointOfCompass: extractOptions('select[name="PointOfCompass"]'),
      roadWidth: extractOptions('select[name="RoadWidth"]'),
      statusListing: extractOptions('#status'),
    };

    // Extract listings from table
    const listings = [];
    $('#tblListingOverview table tbody tr').each((_, tr) => {
      const $tr = $(tr);
      const $tds = $tr.find('td');
      if ($tds.length < 3) return;

      const checkbox = $tr.find('.ckb-select-listing');
      const id = String(
        checkbox.attr('data-idlisting') ||
        $tr.find('.btn-edit-images').attr('data-id') ||
        ''
      ).trim();
      if (!id) return;

      const thumbnail = $tds.eq(1).find('img').attr('src') || '';
      const $desc = $tds.eq(2);

      const propertyTypes = [];
      let area = '';
      let kt = '';
      let km = '';
      let ownership = '';
      let agent = '';
      let priceSale = '';
      let priceRent = '';

      // Parse all paragraphs and list items inside description cell
      const descTextLines = [];
      $desc.children().each((_, child) => {
        const $el = $(child);
        const tag = child.tagName?.toLowerCase();
        const text = $el.text().replace(/\s+/g, ' ').trim();
        if (!text) return;

        if (text.startsWith('Area:')) {
          area = text.replace(/^Area:\s*/i, '').trim();
        } else if (text.startsWith('Jenis Kepemilikan:')) {
          ownership = text.replace(/^Jenis Kepemilikan:\s*/i, '').trim();
        } else if (text.startsWith('Agen:')) {
          agent = text.replace(/^Agen:\s*/i, '').trim();
        } else if (tag === 'div') {
          // Could contain property type <ul> or KT/KM <p>
          $el.find('li').each((__, li) => {
            const val = $(li).text().trim();
            if (val) propertyTypes.push(val);
          });
          $el.find('p').each((__, p) => {
            const pt = $(p).text().trim();
            if (/^KT:/i.test(pt)) kt = pt.replace(/^KT:\s*/i, '').trim();
            if (/^KM:/i.test(pt)) km = pt.replace(/^KM:\s*/i, '').trim();
          });
        } else if (tag === 'ul') {
          $el.find('li').each((__, li) => {
            const lt = $(li).text().replace(/\s+/g, ' ').trim();
            if (/^Jual:/i.test(lt)) priceSale = lt.replace(/^Jual:\s*/i, '').trim();
            else if (/^Sewa:/i.test(lt)) priceRent = lt.replace(/^Sewa:\s*/i, '').trim();
          });
        }
        descTextLines.push(text);
      });

      // Fallback regex in case HTML nesting puts Harga ul inside p
      if (!priceSale || !priceRent) {
        $desc.find('li').each((_, li) => {
          const lt = $(li).text().replace(/\s+/g, ' ').trim();
          if (!priceSale && /^Jual:/i.test(lt)) priceSale = lt.replace(/^Jual:\s*/i, '').trim();
          if (!priceRent && /^Sewa:/i.test(lt)) priceRent = lt.replace(/^Sewa:\s*/i, '').trim();
        });
      }

      listings.push({
        id,
        thumbnail,
        propertyTypes,
        area,
        kt,
        km,
        ownership,
        agent,
        priceSale,
        priceRent,
        shareUrl: `${BASE_URL}/ListingView/Detail/${id}`,
      });
    });

    // Extract pagination info
    let currentPage = 1;
    let totalPages = 1;
    const activePageText = $('.pagination li.active a, .pagination li.active span').first().text().trim();
    if (/^\d+$/.test(activePageText)) {
      currentPage = parseInt(activePageText, 10);
    }

    $('.pagination a').each((_, a) => {
      const href = $(a).attr('href') || '';
      const m = href.match(/PageNumber=(\d+)/i);
      if (m) {
        const p = parseInt(m[1], 10);
        if (p > totalPages) totalPages = p;
      }
      const txt = $(a).text().trim();
      if (/^\d+$/.test(txt)) {
        const p = parseInt(txt, 10);
        if (p > totalPages) totalPages = p;
      }
    });
    if (currentPage > totalPages) totalPages = currentPage;

    return {
      listings,
      filterOptions,
      pagination: {
        currentPage,
        totalPages,
        hasNext: currentPage < totalPages,
        hasPrev: currentPage > 1,
      },
    };
  }

  async fetchListings(filters = {}) {
    await this.ensureLoggedIn();
    const forceRefresh = Boolean(filters.forceRefresh);
    const qs = this.buildListingQuery(filters);

    if (!forceRefresh) {
      const cached = this.listingsCache.get(qs);
      if (cached && Date.now() - cached.at < 2 * 60 * 1000) {
        const enriched = (cached.data.listings || []).map((l) => ({
          ...l,
          isHotListing: Boolean(filters.isHotListing) || this.hotListingIds.has(String(l.id)),
        }));
        return { ok: true, fromCache: true, ...cached.data, listings: enriched };
      }
    }

    // Warm HOT PROPERTY IDs in background — NEVER block listing cards/thumbnails waiting for 2x300-row HOT pages
    if (this.hotListingIds.size === 0 || Date.now() - this.hotLoadedAt >= 5 * 60 * 1000) {
      this.ensureHotListingIds(false).catch(() => {});
    }

    const url = `/SocialMedia/Home/Index?${qs}`;

    let res = await this.fetchWithCookies(url, { method: 'GET' });
    let html = await res.text();

    if (this.isLoginPageHtml(html)) {
      const loginRes = await this.login();
      if (!loginRes.ok) return { ok: false, error: loginRes.error };
      res = await this.fetchWithCookies(url, { method: 'GET' });
      html = await res.text();
    }

    const parsed = this.parseListingsHtml(html);
    parsed.listings = parsed.listings.map((l) => ({
      ...l,
      isHotListing: Boolean(filters.isHotListing) || this.hotListingIds.has(String(l.id)),
    }));
    this.listingsCache.set(qs, { at: Date.now(), data: parsed });
    if (this.listingsCache.size > 30) {
      this.listingsCache.delete(this.listingsCache.keys().next().value);
    }

    // Background prefetch next page for instant pagination
    if (parsed.pagination?.hasNext && !filters._isPrefetch) {
      const nextFilters = { ...filters, pageNumber: (filters.pageNumber || 1) + 1, forceRefresh: false, _isPrefetch: true };
      const nextQs = this.buildListingQuery(nextFilters);
      if (!this.listingsCache.has(nextQs)) {
        this.fetchListings(nextFilters).catch(() => {});
      }
    }

    return { ok: true, ...parsed };
  }

  async getListingImages(idListing, endpoint = 'GetListingImageByIdListing', forceRefresh = false) {
    await this.ensureLoggedIn();
    const cacheKey = `${endpoint}:${idListing}`;
    if (!forceRefresh && endpoint === 'GetSelectedListingImage') {
      const cached = this.imagesCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 3 * 60 * 1000) {
        return { ok: true, items: cached.items };
      }
    }

    const url = `/SocialMedia/Home/${endpoint}?id=${encodeURIComponent(idListing)}`;
    let res = await this.fetchWithCookies(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    let text = await res.text();

    if (this.isLoginPageHtml(text)) {
      const loginRes = await this.login();
      if (!loginRes.ok) return { ok: false, error: loginRes.error };
      res = await this.fetchWithCookies(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      text = await res.text();
    }

    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, error: 'Respons server tidak valid (bukan JSON).' };
    }

    if (!json.success) {
      return { ok: false, error: json.message || 'Gagal mengambil data foto listing.' };
    }

    const items = json.entity || [];
    if (endpoint === 'GetSelectedListingImage') {
      this.imagesCache.set(cacheKey, { at: Date.now(), items });
    }

    return { ok: true, items };
  }

  async saveEditedImages(idListing, items) {
    await this.ensureLoggedIn();

    const formData = new FormData();
    formData.append('IdListing', String(idListing));

    for (const item of items) {
      formData.append('IdListingImage', String(item.idListingImage || 0));

      if (item.type === 'youtube') {
        formData.append('ListingImageUrl', '');
        formData.append('ListingImage', new Blob([], { type: 'application/octet-stream' }), '');
        formData.append('LinkYoutube', item.linkYoutube || '');
      } else if (item.localFilePath) {
        const buffer = fs.readFileSync(item.localFilePath);
        const mime = getMimeType(item.localFilePath);
        const fileName = path.basename(item.localFilePath);
        formData.append('ListingImageUrl', '');
        formData.append('ListingImage', new Blob([buffer], { type: mime }), fileName);
        formData.append('LinkYoutube', '');
      } else {
        formData.append('ListingImageUrl', item.listingImageUrl || '');
        formData.append('ListingImage', new Blob([], { type: 'application/octet-stream' }), '');
        formData.append('LinkYoutube', '');
      }
    }

    const res = await this.fetchWithCookies('/SocialMedia/Home/EditListingImages', {
      method: 'POST',
      body: formData,
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, error: `Respons tidak valid (HTTP ${res.status}).` };
    }

    if (json.status != 200) {
      return { ok: false, error: json.message || 'Terjadi kesalahan saat menyimpan foto.' };
    }

    // Invalidate caches for this listing so updated photos show immediately
    const cleanId = String(idListing);
    this.detailCache.delete(cleanId);
    this.imagesCache.delete(`GetSelectedListingImage:${cleanId}`);
    this.listingsCache.clear();

    return { ok: true, message: json.message || 'Foto listing berhasil diperbarui!' };
  }

  async downloadListingPhotos(idListing, baseDir, onProgress) {
    const imgRes = await this.getListingImages(idListing, 'GetSelectedListingImage');
    if (!imgRes.ok) return imgRes;

    const items = imgRes.items.filter((i) => i.Image);
    if (items.length === 0) {
      return { ok: false, error: `Tidak ada foto ditemukan untuk listing #${idListing}.` };
    }

    const outDir = path.join(baseDir, String(idListing));
    fs.mkdirSync(outDir, { recursive: true });

    const total = items.length;
    let completed = 0;
    const downloadedFiles = [];

    const tasks = items.map((img, idx) => async () => {
      const num = String(idx + 1).padStart(2, '0');
      const url = img.Image;
      let ext = '.jpg';
      try {
        const pathname = new URL(url).pathname;
        const parsedExt = path.extname(pathname).toLowerCase();
        if (['.jpg', '.jpeg', '.png', '.webp'].includes(parsedExt)) ext = parsedExt;
      } catch {
        // keep .jpg
      }
      const fileName = `image_${num}${ext}`;
      const filePath = path.join(outDir, fileName);

      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} saat unduh ${fileName}`);
      const arrBuf = await resp.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      fs.writeFileSync(filePath, buf);

      completed++;
      const entry = { index: idx + 1, name: fileName, path: filePath, size: buf.length, url };
      downloadedFiles.push(entry);
      if (onProgress) {
        onProgress({ completed, total, fileName, size: buf.length });
      }
      return entry;
    });

    // Concurrency pool of 5
    const concurrency = 5;
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (cursor < tasks.length) {
        const taskIdx = cursor++;
        await tasks[taskIdx]();
      }
    });

    await Promise.all(workers);
    downloadedFiles.sort((a, b) => a.index - b.index);

    return {
      ok: true,
      count: downloadedFiles.length,
      outDir,
      files: downloadedFiles,
    };
  }

  scanFolderImages(folderPath) {
    if (!folderPath || !fs.existsSync(folderPath)) {
      return { ok: false, error: `Folder tidak ditemukan: ${folderPath}`, files: [] };
    }
    const entries = fs.readdirSync(folderPath)
      .filter((f) => /\.(jpe?g|png|webp|bmp|gif)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    const files = entries.map((name) => {
      const fullPath = path.join(folderPath, name);
      const stat = fs.statSync(fullPath);
      return {
        name,
        path: fullPath,
        size: stat.size,
        mtime: stat.mtimeMs,
      };
    });

    return { ok: true, folderPath, files };
  }

  async autoUploadPhotos(idListing, filePaths, onProgress) {
    if (!filePaths || filePaths.length === 0) {
      return { ok: false, error: 'Tidak ada file foto untuk diupload.' };
    }

    const emit = (step, percent, message, level = 'info') => {
      if (onProgress) {
        onProgress({
          step,
          percent,
          message,
          level,
          time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
        });
      }
    };

    emit('auth', 10, `Memeriksa sesi login ke raywhitecipete.net...`);
    await this.ensureLoggedIn();
    emit('auth', 20, `Sesi terautentikasi (${this.credentials.email}).`, 'success');

    emit('prepare', 30, `Membuka form Edit Foto Listing #${idListing} & menyiapkan ${filePaths.length} slot...`);

    const formData = new FormData();
    formData.append('IdListing', String(idListing));

    let totalBytes = 0;
    for (let i = 0; i < filePaths.length; i++) {
      const fp = filePaths[i];
      const buffer = fs.readFileSync(fp);
      totalBytes += buffer.length;
      const mime = getMimeType(fp);
      const fileName = path.basename(fp);
      formData.append('IdListingImage', '0');
      formData.append('ListingImageUrl', '');
      formData.append('ListingImage', new Blob([buffer], { type: mime }), fileName);
      formData.append('LinkYoutube', '');

      const pct = 30 + Math.round(((i + 1) / filePaths.length) * 35);
      emit('pack', pct, `[${i + 1}/${filePaths.length}] Memuat ${fileName} (${(buffer.length / 1024).toFixed(0)} KB)`);
    }

    const mb = (totalBytes / (1024 * 1024)).toFixed(2);
    emit('upload', 70, `Mengirim ${filePaths.length} foto (${mb} MB) ke /SocialMedia/Home/EditListingImages...`);

    const res = await this.fetchWithCookies('/SocialMedia/Home/EditListingImages', {
      method: 'POST',
      body: formData,
    });

    emit('verify', 90, `Menerima respons server (HTTP ${res.status})...`);

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      emit('error', 100, `Respons server tidak valid (HTTP ${res.status}).`, 'error');
      return { ok: false, error: `Respons tidak valid (HTTP ${res.status}).` };
    }

    if (json.status != 200) {
      const errMsg = json.message || 'Terjadi kesalahan saat menyimpan foto.';
      emit('error', 100, `Gagal: ${errMsg}`, 'error');
      return { ok: false, error: errMsg };
    }

    const cleanId = String(idListing);
    this.detailCache.delete(cleanId);
    this.imagesCache.delete(`GetSelectedListingImage:${cleanId}`);
    this.listingsCache.clear();

    const okMsg = json.message || `Berhasil mengupdate ${filePaths.length} foto untuk Listing #${idListing}!`;
    emit('done', 100, `SELESAI! ${okMsg}`, 'success');
    return { ok: true, count: filePaths.length, message: okMsg };
  }

  async fetchListingDetailPage(idListing, forceRefresh = false) {
    const cleanId = String(idListing || '').replace(/\D/g, '');
    if (!cleanId) return { ok: false, error: 'ID Listing tidak valid.' };

    if (!forceRefresh) {
      const cached = this.detailCache.get(cleanId);
      if (cached && Date.now() - cached.at < 3 * 60 * 1000) {
        return { ok: true, detail: cached.detail };
      }
    }

    const res = await fetch(`${BASE_URL}/ListingView/Detail/${cleanId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} saat memuat detail listing.` };
    }

    const html = await res.text();
    const $ = cheerio.load(html);

    // Gallery images from .d-block-container[data-src]
    const gallery = [];
    $('.d-block-container[data-src]').each((_, el) => {
      const src = $(el).attr('data-src');
      if (src && !gallery.includes(src)) gallery.push(src);
    });

    // Title & Price headings (first h4 can be price; pick first non-Rp h4 as property title)
    const h4Texts = $('h4')
      .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
      .get()
      .filter(Boolean);
    const title = h4Texts.find((t) => !/^Rp\b/i.test(t) && !/Delete this data/i.test(t)) || h4Texts[0] || '';
    const priceHeading = h4Texts.find((t) => /^Rp\b/i.test(t)) || '';

    const luasTanah = $('#showLuasTanah').val() || '';
    const luasBangunan = $('#showLuasLahan').val() || '';

    // Parse spec lines and full description
    let specsText = '';
    let fullDescription = '';
    let priceSale = '';
    let priceRent = '';
    let sertifikat = '';
    let hadap = '';
    let kt = '';
    let km = '';
    let carport = '';

    $('p.card-text').each((_, el) => {
      const rawHtml = $(el).html() || '';
      const textWithNewlines = rawHtml
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&#189;/g, '½')
        .replace(/&#178;/g, '²')
        .replace(/&#177;/g, '±');

      if (textWithNewlines.includes('Listing ID:') || textWithNewlines.includes('Dengan Spek')) {
        specsText = textWithNewlines.trim();
        const grab = (regex) => {
          const m = textWithNewlines.match(regex);
          return m ? m[1].trim() : '';
        };
        priceSale = grab(/Harga Jual\s*:\s*([^\n]+)/i);
        priceRent = grab(/Harga Sewa\s*:\s*([^\n]+)/i);
        sertifikat = grab(/Sertifikat\s*:\s*([^\n]+)/i);
        hadap = grab(/Menghadap ke Arah\s*:\s*([^\n]+)/i);
        kt = grab(/Kamar Tidur\s*:\s*([^\n]+)/i);
        km = grab(/Kamar Mandi\s*:\s*([^\n]+)/i);
        carport = grab(/Carport\s*:\s*([^\n]+)/i);
      }
    });

    // Full description sits right after <h5 class="card-text">Deskripsi Lengkap:</h5>
    const descHeading = $('h5').filter((_, el) => $(el).text().includes('Deskripsi Lengkap')).first();
    if (descHeading.length) {
      const parentHtml = descHeading.parent().html() || '';
      const splitIdx = parentHtml.indexOf('Deskripsi Lengkap:');
      if (splitIdx >= 0) {
        const after = parentHtml.slice(splitIdx + 'Deskripsi Lengkap:'.length);
        fullDescription = after
          .replace(/^<\/h5>/i, '')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&#189;/g, '½')
          .replace(/&#178;/g, '²')
          .replace(/&#177;/g, '±')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      }
    }

    // Agent info from hidden .nameAndTelpAgent
    const agents = [];
    $('.nameAndTelpAgent').each((_, el) => {
      const raw = decodeURIComponent($(el).val() || '');
      const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        agents.push({
          name: parts[0],
          phone: parts[1] || '',
        });
      }
    });

    const isSold = /\bSOLD\b|TERJUAL/i.test($('.badge, .label, .status').text() || '');

    // Build complete portal description (Title + Specs + Prices + Deskripsi Lengkap)
    const specLines = specsText
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const specHeader = specLines.find((l) => /^Dengan Spek/i.test(l)) || '';
    const priceLines = specLines.filter((l) => /^Harga\s+(Jual|Sewa)/i.test(l));
    const coreSpecLines = specLines.filter(
      (l) => !/^Dengan Spek/i.test(l) && !/^Harga\s+(Jual|Sewa)/i.test(l)
    );

    const completeParts = [];
    if (title) completeParts.push(title);
    if (specHeader) completeParts.push(specHeader);
    if (coreSpecLines.length > 0) completeParts.push(coreSpecLines.join('\n'));
    if (priceLines.length > 0) completeParts.push(priceLines.join('\n'));
    const headerBlock = completeParts.join('\n\n');

    let completeDescription = headerBlock;
    if (fullDescription) {
      completeDescription = headerBlock
        ? `${headerBlock}\n\n\nDeskripsi Lengkap:\n${fullDescription}`
        : `Deskripsi Lengkap:\n${fullDescription}`;
    }

    const detail = {
      id: cleanId,
      title,
      priceHeading,
      priceSale,
      priceRent,
      luasTanah,
      luasBangunan,
      sertifikat,
      hadap,
      kt,
      km,
      carport,
      specsText,
      fullDescription,
      completeDescription,
      gallery,
      agents,
      isSold,
      isHotListing: this.hotListingIds.has(cleanId),
      shareUrl: `${BASE_URL}/ListingView/Detail/${cleanId}`,
    };

    this.detailCache.set(cleanId, { at: Date.now(), detail });
    return { ok: true, detail };
  }

  async downloadBinaryToDisk(urlPath, saveDir, fallbackName) {
    await this.ensureLoggedIn();
    const res = await this.fetchWithCookies(urlPath, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`Server mengembalikan HTTP ${res.status}`);
    }
    const cd = res.headers.get('content-disposition');
    const filename = parseContentDispositionFilename(cd, fallbackName);
    fs.mkdirSync(saveDir, { recursive: true });
    const fullPath = path.join(saveDir, filename);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(fullPath, buf);
    return { path: fullPath, name: filename, size: buf.length };
  }

  async downloadSocialMediaDesign({ version, mode, idListing, idListingImages, headline1, headline2, saveDir }) {
    const suffix = version === 'v2' ? 'V2' : version === 'v3' ? 'V3' : '';
    const outDir = path.join(saveDir, `Design_${idListing}_${version.toUpperCase()}`);
    const saved = [];

    if (mode === 'zip') {
      let url = `/SocialMedia/Home/DownloadBatchListingSocialMedia${suffix}?idlistingimages=${idListingImages.join(',')}`;
      url += `&headline1=${encodeURIComponent(headline1 || '')}`;
      if (version === 'v1') {
        url += `&headline2=${encodeURIComponent(headline2 || '')}`;
      }
      const file = await this.downloadBinaryToDisk(url, outDir, `listing_${idListing}_${version}.zip`);
      saved.push(file);
    } else {
      for (let i = 0; i < idListingImages.length; i++) {
        const imgId = idListingImages[i];
        let url = `/SocialMedia/Home/DownloadListingSocialMedia${suffix}?idlistingimage=${imgId}`;
        if (i === 0) {
          url += `&headline1=${encodeURIComponent(headline1 || '')}`;
          if (version === 'v1') {
            url += `&headline2=${encodeURIComponent(headline2 || '')}`;
          }
        }
        const file = await this.downloadBinaryToDisk(url, outDir, `listing_${idListing}_${version}_${String(i + 1).padStart(2, '0')}.jpg`);
        saved.push(file);
      }
    }

    return { ok: true, outDir, files: saved };
  }

  async downloadSelectedImages({ idListing, imageUrls, saveDir }) {
    const outDir = path.join(saveDir, String(idListing));
    fs.mkdirSync(outDir, { recursive: true });
    const saved = [];

    for (let i = 0; i < imageUrls.length; i++) {
      const url = imageUrls[i];
      const num = String(i + 1).padStart(2, '0');
      const fileName = `selected_${num}.jpg`;
      const fullPath = path.join(outDir, fileName);
      const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!resp.ok) throw new Error(`Gagal mengunduh gambar #${i + 1}`);
      const buf = Buffer.from(await resp.arrayBuffer());
      fs.writeFileSync(fullPath, buf);
      saved.push({ path: fullPath, name: fileName, size: buf.length });
    }

    return { ok: true, outDir, files: saved };
  }

  async downloadPdfForClient({ title, idListings, shortBy, filter = {}, saveDir }) {
    const buyOrRent = [];
    if (filter.isForSale) buyOrRent.push('Sale');
    if (filter.isForRent) buyOrRent.push('Rent');

    const params = new URLSearchParams();
    params.set('titlePdfForClient', title || '');
    params.set('buyorrent', buyOrRent.join(','));
    params.set('pricemin', String(filter.priceMin || 0));
    params.set('pricemax', String(filter.priceMax || 0));
    params.set('minlandsize', String(filter.landSizeMin || ''));
    params.set('maxlandsize', String(filter.landSizeMax || ''));
    params.set('minbuildingsize', '');
    params.set('maxbuildingsize', '');
    params.set('bedrooms', '');
    params.set('marketingagent', Array.isArray(filter.marketingAgents) ? filter.marketingAgents.join(',') : '');
    params.set('address', filter.address || '');
    params.set('statusListing', filter.statusListing || '');
    params.set('idListing', filter.rawListingIds || '');
    params.set('hotListing', String(Boolean(filter.isHotListing)));
    params.set('dibawahNJOP', String(Boolean(filter.isDibawahNjop)));
    params.set('propertytypes', Array.isArray(filter.propertyTypes) ? filter.propertyTypes.join(',') : '');
    params.set('compass', Array.isArray(filter.pointOfCompass) ? filter.pointOfCompass.join(',') : '');
    params.set('lebarjalan', Array.isArray(filter.roadWidth) ? filter.roadWidth.join(',') : '');
    params.set('isswimmingpool', 'false');
    params.set('idListings', idListings.join(','));
    params.set('shortBy', shortBy || 'villages');

    const url = `/SocialMedia/Home/DownloadPdfForClient?${params.toString()}`;
    const safeTitle = sanitizeFilename(title || 'Listings') || 'Listings';
    const file = await this.downloadBinaryToDisk(url, saveDir, `${safeTitle}.pdf`);
    return { ok: true, file };
  }
}

module.exports = { RwcService, BASE_URL };
