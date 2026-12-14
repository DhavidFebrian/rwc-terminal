const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { shell } = require('electron');

const DEFAULT_DRIVE_BACKUP_FOLDER_ID = '18jZVpKaviCFI7Ke2891bphBeNIrNPKPa';

function findRcloneExe() {
  const candidates = [
    path.join(process.resourcesPath || '', 'bin', 'rclone.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'rclone.exe'),
    'C:\\Program Files\\rclone\\rclone.exe',
    'C:\\ProgramData\\chocolatey\\bin\\rclone.exe',
    path.join(process.env.USERPROFILE || '', 'scoop', 'shims', 'rclone.exe'),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return 'rclone';
}

function getDefaultRcloneConfigDir() {
  return path.join(process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming'), 'rclone');
}

function runRclone(args, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const exe = findRcloneExe();
    execFile(exe, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr?.trim() || err.message));
      }
      resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

class DriveBackupService {
  constructor() {
    this.activeAuthChild = null;
  }

  async ensureRcloneInstalled() {
    try {
      await runRclone(['version'], 6000);
      return { ok: true, exe: findRcloneExe() };
    } catch {
      // Auto-install rclone via winget on Windows PCs that don't have it yet
      return new Promise((resolve) => {
        const child = spawn(
          'winget',
          [
            'install',
            '--id',
            'Rclone.Rclone',
            '-e',
            '--accept-source-agreements',
            '--accept-package-agreements',
            '--silent',
          ],
          { windowsHide: true, stdio: 'pipe' }
        );
        let errOut = '';
        child.stderr.on('data', (c) => {
          errOut += c.toString();
        });
        child.on('error', (err) => {
          resolve({
            ok: false,
            error: `rclone belum terpasang dan winget gagal dijalankan (${err.message}). Jalankan "winget install Rclone.Rclone" di PowerShell.`,
          });
        });
        child.on('exit', async (code) => {
          if (code === 0) {
            resolve({ ok: true, exe: findRcloneExe() });
          } else {
            resolve({
              ok: false,
              error: `Gagal memasang rclone otomatis (kode ${code}). ${errOut.trim().slice(0, 180)}`,
            });
          }
        });
      });
    }
  }

  async getStatus(remoteName = 'gdrive') {
    const cleanRemote = String(remoteName || 'gdrive').replace(/:$/, '');
    try {
      const { stdout } = await runRclone(['listremotes'], 8000);
      const remotes = stdout
        .split(/\r?\n/)
        .map((s) => s.trim().replace(/:$/, ''))
        .filter(Boolean);

      const connected = remotes.includes(cleanRemote);
      if (!connected) {
        return {
          ok: true,
          rcloneInstalled: true,
          connected: false,
          remoteName: cleanRemote,
          remotes,
        };
      }

      // Quick quota/about check to confirm token is valid
      let about = null;
      try {
        const res = await runRclone(['about', `${cleanRemote}:`, '--json'], 12000);
        about = JSON.parse(res.stdout);
      } catch {
        // token might still work for shared folder even if about fails
      }

      return {
        ok: true,
        rcloneInstalled: true,
        connected: true,
        remoteName: cleanRemote,
        remotes,
        about,
      };
    } catch (err) {
      return {
        ok: false,
        rcloneInstalled: false,
        connected: false,
        remoteName: cleanRemote,
        error: err.message,
      };
    }
  }

  /**
   * Opens Google OAuth login in the user's browser via rclone so each user can connect their own Gmail account.
   * Captures the local OAuth URL from rclone stderr and opens it explicitly via Electron shell.openExternal
   * so it works reliably on every Windows PC without interactive stdin prompts.
   */
  async connectGmailAccount(remoteName = 'gdrive') {
    const cleanRemote = String(remoteName || 'gdrive').replace(/:$/, '');

    // Ensure rclone is installed (auto-installs via winget if missing)
    const installed = await this.ensureRcloneInstalled();
    if (!installed.ok) {
      return { ok: false, error: installed.error };
    }

    // Kill any previous stuck auth attempt so port 53682 is free
    if (this.activeAuthChild && !this.activeAuthChild.killed) {
      try {
        this.activeAuthChild.kill();
      } catch {
        // ignore
      }
      this.activeAuthChild = null;
      await new Promise((r) => setTimeout(r, 300));
    }

    // Ensure config directory exists so rclone can write rclone.conf cleanly
    try {
      fs.mkdirSync(getDefaultRcloneConfigDir(), { recursive: true });
    } catch {
      // ignore
    }

    const exe = findRcloneExe();
    // `config create` cleanly creates OR overwrites the remote with zero interactive prompts
    const args = [
      'config',
      'create',
      cleanRemote,
      'drive',
      'scope=drive',
      'config_is_local=true',
    ];

    return new Promise((resolve) => {
      const child = spawn(exe, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.activeAuthChild = child;

      let outputBuf = '';
      let openedBrowser = false;
      let finished = false;

      // 3 minute timeout so the promise never hangs forever if user closes browser
      const timeoutId = setTimeout(() => {
        if (!finished) {
          finished = true;
          try {
            child.kill();
          } catch {}
          this.activeAuthChild = null;
          resolve({
            ok: false,
            error: 'Waktu login Google Drive habis (3 menit). Silakan coba klik Hubungkan Akun Gmail lagi.',
          });
        }
      }, 180000);

      const handleChunk = (chunk) => {
        const text = chunk.toString();
        outputBuf += text;
        if (!openedBrowser) {
          const match = text.match(/https?:\/\/127\.0\.0\.1:\d+\/auth[^\s"'<>]*/i);
          if (match && match[0]) {
            openedBrowser = true;
            try {
              shell.openExternal(match[0]);
            } catch {
              // rclone may have already opened it
            }
          }
        }
      };

      child.stdout.on('data', handleChunk);
      child.stderr.on('data', handleChunk);

      child.on('error', (err) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        this.activeAuthChild = null;
        resolve({ ok: false, error: `Gagal menjalankan rclone: ${err.message}` });
      });

      child.on('exit', async (code) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        this.activeAuthChild = null;
        if (code === 0) {
          const updated = await this.getStatus(cleanRemote);
          resolve({ ok: true, status: updated });
        } else {
          const errLines = outputBuf
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !/NOTICE: If your browser|NOTICE: Waiting for code|NOTICE: Make sure your Redirect/i.test(l));
          const detail = errLines.slice(-2).join(' ') || `kode ${code}`;
          resolve({
            ok: false,
            error: `Gagal menghubungkan Google Drive (${detail}).`,
          });
        }
      });
    });
  }

  /**
   * Downloads original photos for idListing (from pre-captured URLs) and uploads them
   * to Google Drive folder BACKUP FOTO LISTING RWC/<idListing>/.
   */
  async backupOriginalPhotos({
    idListing,
    originalImageUrls,
    localBackupBaseDir,
    remoteName = 'gdrive',
    driveFolderId = DEFAULT_DRIVE_BACKUP_FOLDER_ID,
    onProgress,
  }) {
    const cleanId = String(idListing).trim();
    const cleanRemote = String(remoteName || 'gdrive').replace(/:$/, '');
    const emit = (stage, percent, message, extra = {}) => {
      onProgress?.({ idListing: cleanId, stage, percent, message, ...extra });
    };

    try {
      if (!originalImageUrls || originalImageUrls.length === 0) {
        emit('skipped', 100, `Tidak ada foto lama di server untuk Listing #${cleanId} (backup dilewati).`);
        return { ok: true, skipped: true, count: 0 };
      }

      const outDir = path.join(localBackupBaseDir, 'BACKUP', cleanId);
      fs.mkdirSync(outDir, { recursive: true });

      const total = originalImageUrls.length;
      let completed = 0;
      emit('downloading', 10, `Backup: mengunduh ${total} foto asli Listing #${cleanId}...`);

      // Download concurrently (5 at a time)
      const tasks = originalImageUrls.map((url, idx) => async () => {
        const num = String(idx + 1).padStart(2, '0');
        let ext = '.jpg';
        try {
          const parsedExt = path.extname(new URL(url).pathname).toLowerCase();
          if (['.jpg', '.jpeg', '.png', '.webp'].includes(parsedExt)) ext = parsedExt;
        } catch {}
        const fileName = `backup_${num}${ext}`;
        const filePath = path.join(outDir, fileName);

        const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} saat unduh ${fileName}`);
        const buf = Buffer.from(await resp.arrayBuffer());
        fs.writeFileSync(filePath, buf);

        completed++;
        const pct = 10 + Math.round((completed / total) * 45);
        emit('downloading', pct, `Backup: unduh foto asli ${completed}/${total}...`);
      });

      let cursor = 0;
      const workers = Array.from({ length: Math.min(5, tasks.length) }, async () => {
        while (cursor < tasks.length) {
          const idx = cursor++;
          await tasks[idx]();
        }
      });
      await Promise.all(workers);

      // Upload to Google Drive folder BACKUP FOTO LISTING RWC/<cleanId>
      emit('uploading_drive', 62, `Backup: mengupload ${total} foto asli ke Google Drive / ${cleanId}...`);

      const exe = findRcloneExe();
      const target = `${cleanRemote}:${cleanId}`;
      const args = [
        'copy',
        outDir,
        target,
        '--drive-root-folder-id',
        driveFolderId || DEFAULT_DRIVE_BACKUP_FOLDER_ID,
        '--transfers',
        '4',
        '--checkers',
        '4',
        '--stats-one-line',
        '-v',
      ];

      await new Promise((resolve, reject) => {
        const child = spawn(exe, args, { windowsHide: true });
        let errText = '';
        child.stderr.on('data', (chunk) => {
          const s = chunk.toString();
          errText += s;
          if (/Transferred:/i.test(s)) {
            emit('uploading_drive', 82, `Backup Drive: menyalin foto asli #${cleanId}...`);
          }
        });
        child.on('error', (err) => reject(err));
        child.on('exit', (code) => {
          if (code === 0) resolve();
          else reject(new Error(errText.trim().split('\n').slice(-2).join(' ') || `rclone exit ${code}`));
        });
      });

      const driveUrl = `https://drive.google.com/drive/folders/${driveFolderId || DEFAULT_DRIVE_BACKUP_FOLDER_ID}`;
      emit('done', 100, `Backup selesai! ${total} foto asli #${cleanId} tersimpan di Google Drive.`, {
        localDir: outDir,
        driveUrl,
        count: total,
      });

      return { ok: true, count: total, localDir: outDir, driveUrl };
    } catch (err) {
      emit('error', 100, `Backup Drive gagal: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }
}

module.exports = { DriveBackupService, DEFAULT_DRIVE_BACKUP_FOLDER_ID };
