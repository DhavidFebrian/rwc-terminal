const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEFAULT_DRIVE_BACKUP_FOLDER_ID = '18jZVpKaviCFI7Ke2891bphBeNIrNPKPa';

function findRcloneExe() {
  const candidates = [
    'rclone',
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'rclone.exe'),
    'C:\\Program Files\\rclone\\rclone.exe',
  ];
  for (const c of candidates) {
    if (c === 'rclone' || fs.existsSync(c)) return c;
  }
  return 'rclone';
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
   */
  async connectGmailAccount(remoteName = 'gdrive') {
    const cleanRemote = String(remoteName || 'gdrive').replace(/:$/, '');
    const exe = findRcloneExe();

    // Check if remote already exists
    const st = await this.getStatus(cleanRemote);
    const args = st.connected
      ? ['config', 'reconnect', `${cleanRemote}:`]
      : ['config', 'create', cleanRemote, 'drive', 'scope=drive'];

    return new Promise((resolve) => {
      const child = spawn(exe, args, {
        windowsHide: false,
        stdio: 'ignore',
      });
      child.on('error', (err) => {
        resolve({ ok: false, error: err.message });
      });
      child.on('exit', async (code) => {
        if (code === 0) {
          const updated = await this.getStatus(cleanRemote);
          resolve({ ok: true, status: updated });
        } else {
          resolve({ ok: false, error: `Proses login Google Drive dibatalkan atau gagal (kode ${code}).` });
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
