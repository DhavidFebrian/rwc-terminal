const fs = require('fs');
const path = require('path');
const dns = require('dns');
const { spawn } = require('child_process');
const { app } = require('electron');

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const GITHUB_OWNER = 'DhavidFebrian';
const GITHUB_REPO = 'rwc-terminal';

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

class UpdaterService {
  constructor() {
    this.owner = GITHUB_OWNER;
    this.repo = GITHUB_REPO;
  }

  getCurrentVersion() {
    return app.getVersion() || '1.1.0';
  }

  async checkForUpdates() {
    const currentVersion = this.getCurrentVersion();
    const apiUrl = `https://api.github.com/repos/${this.owner}/${this.repo}/releases/latest`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': `RWC-Terminal/${currentVersion}`,
        Accept: 'application/vnd.github+json',
      },
    });

    if (res.status === 404) {
      return {
        ok: true,
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        message: 'Belum ada rilis baru di GitHub.',
      };
    }
    if (!res.ok) {
      throw new Error(`GitHub API HTTP ${res.status}`);
    }

    const rel = await res.json();
    const latestVersion = String(rel.tag_name || '').replace(/^v/i, '').trim() || currentVersion;
    const assets = Array.isArray(rel.assets) ? rel.assets : [];

    // Prefer NSIS Setup installer .exe, fallback to any .exe asset
    const setupAsset =
      assets.find((a) => /setup.*\.exe$/i.test(a.name)) ||
      assets.find((a) => /\.exe$/i.test(a.name)) ||
      null;

    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

    return {
      ok: true,
      hasUpdate,
      currentVersion,
      latestVersion,
      releaseName: rel.name || `v${latestVersion}`,
      releaseNotes: rel.body || '',
      publishedAt: rel.published_at || '',
      htmlUrl: rel.html_url || `https://github.com/${this.owner}/${this.repo}/releases`,
      downloadUrl: setupAsset?.browser_download_url || '',
      assetName: setupAsset?.name || '',
      assetSize: setupAsset?.size || 0,
    };
  }

  async downloadAndInstall(downloadUrl, assetName, onProgress) {
    if (!downloadUrl) {
      throw new Error('Link installer (.exe) tidak ditemukan pada rilis ini.');
    }

    const updatesDir = path.join(app.getPath('temp'), 'rwc-terminal-updates');
    fs.mkdirSync(updatesDir, { recursive: true });
    const safeName = (assetName || 'RWC-Terminal-Setup.exe').replace(/[<>:"/\\|?*]/g, '_');
    const destPath = path.join(updatesDir, safeName);

    const res = await fetch(downloadUrl, {
      headers: { 'User-Agent': `RWC-Terminal/${this.getCurrentVersion()}` },
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`Gagal mengunduh update (HTTP ${res.status})`);
    }

    const total = Number(res.headers.get('content-length') || 0);
    let downloaded = 0;

    const fileStream = fs.createWriteStream(destPath);
    const reader = res.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        downloaded += value.length;
        fileStream.write(Buffer.from(value));
        if (onProgress) {
          const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
          onProgress({ downloaded, total, percent });
        }
      }
    } finally {
      await new Promise((resolve) => fileStream.end(resolve));
    }

    // Launch installer detached so it can replace the running app cleanly
    const child = spawn(destPath, [], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    setTimeout(() => {
      app.quit();
    }, 600);

    return { ok: true, installerPath: destPath };
  }
}

module.exports = { UpdaterService, GITHUB_OWNER, GITHUB_REPO };
