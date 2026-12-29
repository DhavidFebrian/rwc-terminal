const { app, BrowserWindow, ipcMain, dialog, shell, webContents } = require('electron');
const dns = require('dns');
const path = require('path');
const fs = require('fs');

// Prefer IPv4 to avoid broken NAT64/IPv6 TLS ECONNRESET on mobile hotspots/ISPs
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}
const { RwcService } = require('./rwcService.cjs');
const { SheetsService, DEFAULT_APPS_SCRIPT_URL } = require('./sheetsService.cjs');
const { DriveBackupService, DEFAULT_DRIVE_BACKUP_FOLDER_ID } = require('./driveBackupService.cjs');
const { UpdaterService } = require('./updaterService.cjs');

// Enable full hardware GPU acceleration (60-120+ FPS scrolling) while bypassing Windows GPU sandbox DLL restriction
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');

const rwcService = new RwcService();
const sheetsService = new SheetsService();
const driveBackupService = new DriveBackupService();
const updaterService = new UpdaterService();
let mainWindow = null;

const DEFAULT_SETTINGS = {
  email: 'sosmedrwc@gmail.com',
  password: 'sosial123$',
  autoLogin: true,
  downloadDir: 'C:\\Users\\dhavi\\Pictures\\UPDATE FOTO LISTING',
  uploadSourceDir: 'C:\\Users\\dhavi\\Pictures\\UPDATE FOTO LISTING\\FINAL',
  exportDir: path.join(app.getPath('downloads'), 'RWC Terminal'),
  appsScriptUrl: DEFAULT_APPS_SCRIPT_URL,
  spreadsheetId: '1L0ajG9dAmhisDQ7ADil5KKNRkzgXp_jdCi41-6mPkIw',
  zoomFactor: 1.0,
  autoBackupToDrive: true,
  driveBackupFolderId: DEFAULT_DRIVE_BACKUP_FOLDER_ID,
  rcloneRemote: 'gdrive',
  theme: 'obsidian-gold',
  language: 'id',
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const p = getSettingsPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(newSettings) {
  const merged = { ...loadSettings(), ...newSettings };
  const p = getSettingsPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(merged, null, 2), 'utf8');
  rwcService.setCredentials(merged.email, merged.password);
  sheetsService.setUrl(merged.appsScriptUrl);
  return merged;
}

function createWindow() {
  const settings = loadSettings();
  rwcService.setCredentials(settings.email, settings.password);
  sheetsService.setUrl(settings.appsScriptUrl);

  const THEME_WINDOW_BG = {
    'obsidian-gold': '#080A0F',
    'editorial-ivory': '#F6F3EC',
    'cyber-terminal': '#04070B',
    'neo-brutal': '#FFFDF5',
    'aurora-glass': '#070818',
  };

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    frame: false,
    show: false,
    backgroundColor: THEME_WINDOW_BG[settings.theme] || '#0B0D12',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  // Restore saved zoom factor & enable Ctrl + / - / 0 zoom shortcuts
  const applyZoom = (nextFactor) => {
    const clamped = Math.round(Math.min(1.6, Math.max(0.6, nextFactor)) * 10) / 10;
    mainWindow?.webContents.setZoomFactor(clamped);
    saveSettings({ zoomFactor: clamped });
    mainWindow?.webContents.send('window:zoomChanged', clamped);
    return clamped;
  };

  mainWindow.webContents.on('did-finish-load', () => {
    const savedZoom = typeof settings.zoomFactor === 'number' ? settings.zoomFactor : 1.0;
    const clamped = Math.round(Math.min(1.6, Math.max(0.6, savedZoom)) * 10) / 10;
    mainWindow?.webContents.setZoomFactor(clamped);
    mainWindow?.webContents.send('window:zoomChanged', clamped);
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const key = input.key;
    const code = input.code;
    if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      event.preventDefault();
      const cur = mainWindow.webContents.getZoomFactor();
      applyZoom(cur + 0.1);
    } else if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      event.preventDefault();
      const cur = mainWindow.webContents.getZoomFactor();
      applyZoom(cur - 0.1);
    } else if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      event.preventDefault();
      applyZoom(1.0);
    }
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximizeChanged', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximizeChanged', false);
  });

  const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL;
  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- Window Controls (sender-aware so detached pop-out windows work independently!) ---
ipcMain.handle('window:minimize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  win?.minimize();
});
ipcMain.handle('window:maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (!win) return false;
  if (win.isMaximized()) {
    win.unmaximize();
    return false;
  } else {
    win.maximize();
    return true;
  }
});
ipcMain.handle('window:close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  win?.close();
});
ipcMain.handle('window:isMaximized', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  return win?.isMaximized() || false;
});
ipcMain.handle('window:getZoom', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  return win?.webContents.getZoomFactor() || 1.0;
});
ipcMain.handle('window:setZoom', (event, factor) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (!win) return 1.0;
  const clamped = Math.round(Math.min(1.6, Math.max(0.6, Number(factor) || 1.0)) * 10) / 10;
  win.webContents.setZoomFactor(clamped);
  if (win === mainWindow) saveSettings({ zoomFactor: clamped });
  win.webContents.send('window:zoomChanged', clamped);
  return clamped;
});

// Open a detached independent window (e.g. Absensi Rapat for dragging to another monitor)
const detachedWindows = new Map();
ipcMain.handle('window:openDetached', async (_, route = 'absensi') => {
  const cleanRoute = String(route || 'absensi').replace(/[^a-z0-9_-]/gi, '');
  const existing = detachedWindows.get(cleanRoute);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return { ok: true, focusedExisting: true };
  }

  const settings = loadSettings();
  const THEME_WINDOW_BG = {
    'obsidian-gold': '#080A0F',
    'editorial-ivory': '#F6F3EC',
    'cyber-terminal': '#04070B',
    'neo-brutal': '#FFFDF5',
    'aurora-glass': '#060A18',
  };

  const childWin = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 720,
    minHeight: 520,
    frame: false,
    show: false,
    backgroundColor: THEME_WINDOW_BG[settings.theme] || '#0B0D12',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  detachedWindows.set(cleanRoute, childWin);
  childWin.on('closed', () => detachedWindows.delete(cleanRoute));
  childWin.once('ready-to-show', () => {
    childWin.show();
    childWin.focus();
  });

  childWin.on('maximize', () => childWin.webContents.send('window:maximizeChanged', true));
  childWin.on('unmaximize', () => childWin.webContents.send('window:maximizeChanged', false));

  // Enable Ctrl + / - / 0 zoom shortcuts inside detached window too
  childWin.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const key = input.key;
    const code = input.code;
    const applyChildZoom = (nextFactor) => {
      const clamped = Math.round(Math.min(1.6, Math.max(0.6, nextFactor)) * 10) / 10;
      childWin.webContents.setZoomFactor(clamped);
      childWin.webContents.send('window:zoomChanged', clamped);
    };
    if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      event.preventDefault();
      applyChildZoom(childWin.webContents.getZoomFactor() + 0.1);
    } else if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      event.preventDefault();
      applyChildZoom(childWin.webContents.getZoomFactor() - 0.1);
    } else if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      event.preventDefault();
      applyChildZoom(1.0);
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    await childWin.loadURL(`${devUrl}#/detached/${cleanRoute}`);
  } else {
    await childWin.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      hash: `/detached/${cleanRoute}`,
    });
  }

  return { ok: true };
});

// --- Settings ---
ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:save', (_, settings) => saveSettings(settings));

// --- Auth ---
ipcMain.handle('rwc:login', async (_, { email, password }) => {
  try {
    const res = await rwcService.login(email, password);
    if (res.ok) {
      if (email && password) saveSettings({ email, password });
      // Pre-warm current month Sheets data in background so Task Edit / Weekly Meeting / Production open in 0ms
      sheetsService.prefetchCurrentMonth();
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:logout', async () => {
  try {
    return await rwcService.logout();
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// --- Listings ---
ipcMain.handle('rwc:fetchListings', async (_, filters) => {
  try {
    return await rwcService.fetchListings(filters);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:prefetchDetail', async () => {
  // Disabled hover prefetch to avoid saturating slow ISP links when moving cursor across cards
  return true;
});

ipcMain.handle('rwc:getEditableImages', async (_, idListing) => {
  try {
    return await rwcService.getListingImages(idListing, 'GetListingImageByIdListing');
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:getSelectedImages', async (_, idListing) => {
  try {
    return await rwcService.getListingImages(idListing, 'GetSelectedListingImage');
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:saveEditedImages', async (_, { idListing, items }) => {
  try {
    return await rwcService.saveEditedImages(idListing, items);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// --- Photo Automation Tools ---
ipcMain.handle('tools:downloadPhotos', async (_, { idListing, baseDir }) => {
  try {
    const settings = loadSettings();
    const targetDir = baseDir || settings.downloadDir;
    return await rwcService.downloadListingPhotos(idListing, targetDir, (progress) => {
      mainWindow?.webContents.send('tools:downloadProgress', { idListing, ...progress });
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('tools:scanFolder', async (_, folderPath) => {
  try {
    const settings = loadSettings();
    return rwcService.scanFolderImages(folderPath || settings.uploadSourceDir);
  } catch (err) {
    return { ok: false, error: err.message, files: [] };
  }
});

ipcMain.handle('tools:autoUpload', async (_, { idListing, filePaths }) => {
  try {
    return await rwcService.autoUploadPhotos(idListing, filePaths, (progress) => {
      mainWindow?.webContents.send('tools:uploadProgress', { idListing, ...progress });
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Visual Live-Browser Upload inside embedded <webview> (NO external Chrome window!)
ipcMain.handle('tools:visualUploadInWebview', async (_, { webContentsId, idListing, filePaths, autoBackup }) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const emit = (percent, message, level = 'info') => {
    mainWindow?.webContents.send('tools:uploadProgress', {
      idListing,
      percent,
      message,
      level,
      time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
  };

  let wc = null;
  let attached = false;

  try {
    if (!filePaths || filePaths.length === 0) {
      return { ok: false, error: 'Tidak ada file foto di antrean.' };
    }

    wc = webContents.fromId(Number(webContentsId));
    if (!wc || wc.isDestroyed()) {
      return { ok: false, error: 'Embedded browser belum siap. Tunggu sebentar lalu coba lagi.' };
    }

    const settings = loadSettings();
    const email = settings.email || 'sosmedrwc@gmail.com';
    const password = settings.password || 'sosial123$';
    const listingStr = String(idListing).trim();

    // Start background original-photo download + Google Drive backup BEFORE overwriting on website!
    const shouldBackup = autoBackup !== undefined ? Boolean(autoBackup) : Boolean(settings.autoBackupToDrive);
    if (shouldBackup) {
      rwcService
        .getListingImages(listingStr, 'GetSelectedListingImage', true)
        .then((imgRes) => {
          const urls = imgRes.ok ? (imgRes.items || []).map((i) => i.Image).filter(Boolean) : [];
          return driveBackupService.backupOriginalPhotos({
            idListing: listingStr,
            originalImageUrls: urls,
            localBackupBaseDir: settings.downloadDir,
            remoteName: settings.rcloneRemote || 'gdrive',
            driveFolderId: settings.driveBackupFolderId || DEFAULT_DRIVE_BACKUP_FOLDER_ID,
            onProgress: (p) => {
              mainWindow?.webContents.send('tools:backupProgress', p);
            },
          });
        })
        .catch((err) => {
          mainWindow?.webContents.send('tools:backupProgress', {
            idListing: listingStr,
            stage: 'error',
            percent: 100,
            message: `Backup gagal: ${err.message}`,
          });
        });
    }

    const waitUntilIdle = async (timeoutMs = 20000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (!wc || wc.isDestroyed()) throw new Error('Embedded browser ditutup.');
        if (!wc.isLoading()) {
          await sleep(250);
          if (!wc.isLoading()) return;
        }
        await sleep(200);
      }
    };

    const safeLoadURL = async (url) => {
      try {
        await wc.loadURL(url);
      } catch (err) {
        // Electron throws ERR_ABORTED (-3) on server 302 redirects (e.g. already logged in) — safe to ignore!
        if (!String(err?.message || '').includes('ERR_ABORTED') && err?.code !== 'ERR_ABORTED') {
          throw err;
        }
      }
      await waitUntilIdle();
    };

    const waitForCondition = async (jsExpr, timeoutMs = 15000, intervalMs = 250) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (!wc || wc.isDestroyed()) throw new Error('Embedded browser ditutup.');
        try {
          const ok = await wc.executeJavaScript(`Boolean(${jsExpr})`);
          if (ok) return true;
        } catch {
          // page may be navigating
        }
        await sleep(intervalMs);
      }
      return false;
    };

    const injectDialogBypass = async () => {
      await wc.executeJavaScript(`
        (function() {
          window.confirm = () => true;
          window.__rwcLastAlert = '';
          window.alert = (msg) => { window.__rwcLastAlert = String(msg || ''); };
          return true;
        })();
      `);
    };

    // 1. Navigate to SocialMedia login/home
    emit(8, 'Membuka https://raywhitecipete.net/SocialMedia/Home...');
    await safeLoadURL('https://raywhitecipete.net/SocialMedia?returnUrl=%2FSocialMedia%2FHome');
    await sleep(400);

    // 2. Auto-login if login form is shown
    const needsLogin = await wc.executeJavaScript(`Boolean(document.querySelector('#Email'))`).catch(() => false);
    if (needsLogin) {
      emit(16, `Login otomatis sebagai ${email}...`);
      await wc.executeJavaScript(`
        (function() {
          const em = document.querySelector('#Email');
          const pw = document.querySelector('#Password');
          if (em) em.value = ${JSON.stringify(email)};
          if (pw) pw.value = ${JSON.stringify(password)};
          const btn = Array.from(document.querySelectorAll('button, input[type="submit"]'))
            .find(b => /login/i.test(b.innerText || b.value || ''));
          if (btn) btn.click();
        })();
      `);
      const loggedInOk = await waitForCondition(`document.querySelector('input[name="RawListingIds"]')`, 15000);
      if (!loggedInOk) {
        return { ok: false, error: 'Gagal login otomatis di embedded browser. Cek email/password di Pengaturan.' };
      }
      await waitUntilIdle();
    }
    emit(26, 'Berhasil masuk ke halaman Social Media.', 'success');

    // 3. Visually fill Listing ID and filter
    emit(34, `Mencari Listing ID #${listingStr}...`);
    const hasFilter = await waitForCondition(`document.querySelector('input[name="RawListingIds"]')`, 10000);
    if (!hasFilter) {
      await safeLoadURL(`https://raywhitecipete.net/SocialMedia/Home?RawListingIds=${encodeURIComponent(listingStr)}&PageSize=100`);
    } else {
      await wc.executeJavaScript(`
        (function() {
          const inp = document.querySelector('input[name="RawListingIds"]');
          const btn = document.querySelector('#btnFilter') || Array.from(document.querySelectorAll('button')).find(b => /Terapkan Filter/i.test(b.innerText));
          if (inp) {
            inp.value = ${JSON.stringify(listingStr)};
            inp.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (btn) btn.click();
        })();
      `);
      await sleep(700);
      await waitUntilIdle();
    }

    // Wait for Edit Foto button of this listing
    const foundEditBtn = await waitForCondition(
      `document.querySelector('.btn-edit-images[data-id="${listingStr}"]') || document.querySelector('.btn-edit-images')`,
      15000
    );
    if (!foundEditBtn) {
      return { ok: false, error: `Listing #${listingStr} tidak ditemukan pada halaman Social Media.` };
    }

    await injectDialogBypass();

    // 4. Open Edit Foto modal
    emit(44, `Membuka modal Edit Foto untuk Listing #${listingStr}...`);
    await wc.executeJavaScript(`
      (function() {
        const btn = document.querySelector('.btn-edit-images[data-id="${listingStr}"]')
          || document.querySelector('.btn-edit-images');
        if (btn) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          btn.click();
        }
      })();
    `);

    const modalVisible = await waitForCondition(
      `(() => { const m = document.getElementById('modalEditImages'); return m && window.getComputedStyle(m).display !== 'none'; })()`,
      12000
    );
    if (!modalVisible) {
      return { ok: false, error: 'Modal Edit Foto tidak terbuka. Coba ulangi.' };
    }
    // Give GetListingImageByIdListing AJAX a moment to populate existing rows
    await sleep(1400);

    // 5. Match image slots to filePaths.length
    const existingSlots = await wc.executeJavaScript(`document.querySelectorAll('#formEditImages .item-row').length`);
    const totalFiles = filePaths.length;
    emit(52, `Menyesuaikan slot foto (Web: ${existingSlots} → Target: ${totalFiles})...`);

    if (existingSlots > totalFiles) {
      const toDelete = existingSlots - totalFiles;
      for (let i = 0; i < toDelete; i++) {
        await wc.executeJavaScript(`
          (function() {
            const btns = document.querySelectorAll('#formEditImages .btn-delete-listing-image');
            if (btns.length > 0) btns[btns.length - 1].click();
          })();
        `);
        await sleep(180);
      }
    } else if (existingSlots < totalFiles) {
      const toAdd = totalFiles - existingSlots;
      for (let i = 0; i < toAdd; i++) {
        await wc.executeJavaScript(`
          (function() {
            const b = document.getElementById('btnAddImageRow');
            if (b) b.click();
          })();
        `);
        await sleep(180);
      }
    }

    await waitForCondition(
      `document.querySelectorAll('#formEditImages input[type="file"][name="ListingImage"]').length >= ${totalFiles}`,
      8000
    );
    await sleep(300);

    // 6. Attach CDP debugger to set files on each <input type="file" name="ListingImage"> visually!
    if (!wc.debugger.isAttached()) {
      wc.debugger.attach('1.3');
      attached = true;
    }

    await wc.debugger.sendCommand('DOM.enable');
    const { root } = await wc.debugger.sendCommand('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeIds } = await wc.debugger.sendCommand('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: '#formEditImages input[type="file"][name="ListingImage"]',
    });

    if (!nodeIds || nodeIds.length === 0) {
      return { ok: false, error: 'Input file slot foto tidak ditemukan di modal Edit Foto.' };
    }

    const uploadCount = Math.min(nodeIds.length, totalFiles);
    for (let i = 0; i < uploadCount; i++) {
      const fp = filePaths[i];
      if (!fs.existsSync(fp)) continue;

      await wc.executeJavaScript(`
        (function() {
          const inputs = document.querySelectorAll('#formEditImages input[type="file"][name="ListingImage"]');
          if (inputs[${i}]) inputs[${i}].scrollIntoView({ behavior: 'smooth', block: 'center' });
        })();
      `);
      await sleep(140);

      await wc.debugger.sendCommand('DOM.setFileInputFiles', {
        nodeId: nodeIds[i],
        files: [fp],
      });

      const pct = 55 + Math.round(((i + 1) / uploadCount) * 33);
      emit(pct, `[${i + 1}/${uploadCount}] Mengisi slot #${i + 1}: ${path.basename(fp)}`);
      await sleep(120);
    }

    if (attached && wc.debugger.isAttached()) {
      wc.debugger.detach();
      attached = false;
    }

    // 7. Click Submit (#btnSubmitEditImages)
    emit(92, 'Mengklik Submit & menyimpan ke server...');
    await wc.executeJavaScript(`
      (function() {
        const btn = document.getElementById('btnSubmitEditImages');
        if (btn) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          btn.click();
        }
      })();
    `);

    // Wait up to 60 seconds for server upload AJAX to finish
    for (let wait = 0; wait < 120; wait++) {
      await sleep(500);
      const state = await wc.executeJavaScript(`
        (function() {
          const btn = document.getElementById('btnSubmitEditImages');
          const modal = document.getElementById('modalEditImages');
          const isOpen = modal && window.getComputedStyle(modal).display !== 'none';
          const isDisabled = btn ? btn.disabled : false;
          return { isOpen, isDisabled, alertMsg: window.__rwcLastAlert || '' };
        })();
      `).catch(() => ({ isOpen: false, isDisabled: false, alertMsg: '' }));

      if (wait >= 2 && !state.isDisabled && (!state.isOpen || state.alertMsg)) {
        break;
      }
    }

    const finalAlert = await wc.executeJavaScript(`window.__rwcLastAlert || ''`).catch(() => '');

    rwcService.detailCache.delete(listingStr);
    rwcService.imagesCache.delete(`GetSelectedListingImage:${listingStr}`);
    rwcService.listingsCache.clear();

    const msg = finalAlert || `Semua ${uploadCount} foto Listing #${listingStr} berhasil diupload!`;
    emit(100, `SELESAI! ${msg}`, 'success');
    return { ok: true, count: uploadCount, message: msg };
  } catch (err) {
    if (attached && wc && !wc.isDestroyed() && wc.debugger.isAttached()) {
      try { wc.debugger.detach(); } catch {}
    }
    emit(100, `Error: ${err.message}`, 'error');
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('tools:getLocalImage', async (_, filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg';
    const b64 = fs.readFileSync(filePath).toString('base64');
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
});

// --- Downloads (Design, Selected Images, PDF) ---
ipcMain.handle('rwc:downloadDesign', async (_, payload) => {
  try {
    const settings = loadSettings();
    return await rwcService.downloadSocialMediaDesign({
      ...payload,
      saveDir: payload.saveDir || settings.exportDir,
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:downloadSelectedImages', async (_, payload) => {
  try {
    const settings = loadSettings();
    return await rwcService.downloadSelectedImages({
      ...payload,
      saveDir: payload.saveDir || settings.downloadDir,
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:downloadPdfForClient', async (_, payload) => {
  try {
    const settings = loadSettings();
    return await rwcService.downloadPdfForClient({
      ...payload,
      saveDir: payload.saveDir || settings.exportDir,
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// --- Google Drive Backup (Per-User Gmail via rclone) ---
ipcMain.handle('drive:getStatus', async (_, remoteName) => {
  const settings = loadSettings();
  return await driveBackupService.getStatus(remoteName || settings.rcloneRemote || 'gdrive');
});

ipcMain.handle('drive:connectAccount', async (_, remoteName) => {
  const settings = loadSettings();
  return await driveBackupService.connectGmailAccount(remoteName || settings.rcloneRemote || 'gdrive');
});

// --- OS Helpers ---
ipcMain.handle('os:openExternal', async (_, url) => {
  if (url) await shell.openExternal(url);
  return true;
});

// --- SFRD Google Sheets Integration ---
// Ultra-fast lookup: fetches public detail page (~350ms, includes full gallery + all agents + specs);
// only falls back to authenticated GetSelectedListingImage if gallery is empty!
ipcMain.handle('rwc:lookupListing', async (_, idListing) => {
  try {
    const cleanId = String(idListing || '').replace(/\D/g, '');
    if (!cleanId) return { ok: false, error: 'ID Listing tidak valid.' };
    const detailRes = await rwcService.fetchListingDetailPage(cleanId).catch(() => ({ ok: false, detail: null }));
    const detail = detailRes.ok ? detailRes.detail : null;
    let images = [];
    if (detail?.gallery?.length > 0) {
      images = detail.gallery.map((url, idx) => ({ Id: idx, Image: url }));
    } else {
      const imgRes = await rwcService
        .getListingImages(cleanId, 'GetSelectedListingImage')
        .catch(() => ({ ok: false, items: [] }));
      images = imgRes.ok ? (imgRes.items || []) : [];
    }
    const listing = detail
      ? {
          id: cleanId,
          thumbnail: images[0]?.Image || detail.gallery?.[0] || '',
          propertyTypes: [],
          area: '',
          kt: detail.kt || '',
          km: detail.km || '',
          ownership: detail.sertifikat || '',
          agent: (detail.agents || []).map((a) => a.name).filter(Boolean).join(', '),
          priceSale: detail.priceSale || '',
          priceRent: detail.priceRent || '',
          isHotListing: Boolean(detail.isHotListing),
          shareUrl: detail.shareUrl,
        }
      : null;
    return { ok: true, listing, images, detail };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('rwc:getListingDetail', async (_, arg) => {
  try {
    const idListing = typeof arg === 'object' ? arg?.idListing : arg;
    const forceRefresh = typeof arg === 'object' ? Boolean(arg?.forceRefresh) : false;
    const cleanId = String(idListing || '').replace(/\D/g, '');
    if (!cleanId) return { ok: false, error: 'ID Listing tidak valid.' };
    const detailRes = await rwcService
      .fetchListingDetailPage(cleanId, forceRefresh)
      .catch(() => ({ ok: false, detail: null }));
    const detail = detailRes.ok ? detailRes.detail : null;
    let images = [];
    if (detail?.gallery?.length > 0) {
      images = detail.gallery.map((url, idx) => ({ Id: idx, Image: url }));
    } else {
      const imgRes = await rwcService
        .getListingImages(cleanId, 'GetSelectedListingImage', forceRefresh)
        .catch(() => ({ ok: false, items: [] }));
      images = imgRes.ok ? (imgRes.items || []) : [];
    }
    return {
      ok: true,
      id: cleanId,
      images,
      detail,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getSchedules', async (_, arg) => {
  try {
    const sheetName = typeof arg === 'string' ? arg : arg?.sheetName;
    const force = typeof arg === 'object' ? Boolean(arg?.force) : false;
    return await sheetsService.getSchedules(sheetName, force);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:mutateSchedule', async (_, payload) => {
  try {
    return await sheetsService.mutateSchedule(payload);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:mutateEditFoto', async (_, payload) => {
  try {
    return await sheetsService.mutateEditFotoTask(payload);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getWeeklyMeeting', async (_, arg) => {
  try {
    const sheetName = typeof arg === 'string' ? arg : arg?.sheetName;
    const force = typeof arg === 'object' ? Boolean(arg?.force) : false;
    const fast = typeof arg === 'object' ? Boolean(arg?.fast) : false;
    return await sheetsService.getWeeklyMeeting(sheetName, force, fast);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getYearlyIgHistory', async () => {
  try {
    return await sheetsService.getYearlyIgHistory();
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:mutateWeeklyMeeting', async (_, payload) => {
  try {
    return await sheetsService.mutateWeeklyMeeting(payload);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getAbsensi', async (_, arg) => {
  try {
    const monthIndex = typeof arg === 'number' ? arg : arg?.monthIndex;
    const force = typeof arg === 'object' ? Boolean(arg?.force) : false;
    return await sheetsService.getAbsensi(monthIndex, force);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:updateAbsensi', async (_, payload) => {
  try {
    return await sheetsService.updateAbsensi(payload);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getReels', async (_, arg) => {
  try {
    const force = typeof arg === 'object' ? Boolean(arg?.force) : Boolean(arg);
    return await sheetsService.getReels(force);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:getCaptions', async () => {
  try {
    return await sheetsService.getCaptions();
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sheets:saveCaption', async (_, payload) => {
  try {
    return await sheetsService.saveCaption(payload);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('os:openPath', async (_, targetPath) => {
  if (targetPath && fs.existsSync(targetPath)) {
    await shell.openPath(targetPath);
    return true;
  }
  return false;
});

ipcMain.handle('os:pickFolder', async (_, defaultPath) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
    properties: ['openDirectory'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  return res.filePaths[0];
});

ipcMain.handle('os:pickImageFiles', async (_, multi = true) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: [
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] },
    ],
  });
  if (res.canceled || res.filePaths.length === 0) return [];
  return res.filePaths;
});

// --- Auto-Updater (GitHub Releases) ---
ipcMain.handle('app:getVersion', async () => {
  return updaterService.getCurrentVersion();
});

ipcMain.handle('app:checkUpdate', async () => {
  try {
    return await updaterService.checkForUpdates();
  } catch (err) {
    return { ok: false, error: err.message, currentVersion: updaterService.getCurrentVersion() };
  }
});

ipcMain.handle('app:downloadAndInstallUpdate', async (_, { downloadUrl, assetName }) => {
  try {
    return await updaterService.downloadAndInstall(downloadUrl, assetName, (progress) => {
      mainWindow?.webContents.send('app:updateProgress', progress);
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
