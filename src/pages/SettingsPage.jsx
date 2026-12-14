import React, { useState, useEffect } from 'react';
import {
  Settings,
  Save,
  FolderCog,
  KeyRound,
  LogIn,
  LogOut,
  ExternalLink,
  Loader2,
  Eye,
  EyeOff,
  HardDriveUpload,
  CheckCircle2,
  Palette,
  Sparkles,
  Check,
  Languages,
  RefreshCw,
  Download,
  ArrowUpCircle,
} from 'lucide-react';
import { THEMES, DEFAULT_THEME_ID, applyThemeToDocument } from '../utils/themes';
import { LANGUAGES, DEFAULT_LANGUAGE, useLanguage } from '../utils/i18n';

export default function SettingsPage({
  settings,
  onSaveSettings,
  onRelogin,
  onLogout,
  addToast,
  updateInfo,
  onUpdateInfoChange,
}) {
  const { lang, t } = useLanguage();
  const [form, setForm] = useState(settings || {});
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [driveStatus, setDriveStatus] = useState(null);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [appVersion, setAppVersion] = useState('1.2.0');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(null);

  useEffect(() => {
    window.rwcApi?.getAppVersion?.().then((v) => {
      if (v) setAppVersion(v);
    });
    const unsub = window.rwcApi?.onUpdateProgress?.(setUpdateProgress);
    return () => {
      unsub && unsub();
    };
  }, []);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const res = await window.rwcApi?.checkUpdate?.();
    setCheckingUpdate(false);
    if (res?.ok) {
      onUpdateInfoChange?.(res);
      if (res.hasUpdate) {
        addToast({
          type: 'success',
          title: `Versi Baru v${res.latestVersion} Tersedia`,
          message: 'Klik Download & Install Update untuk memperbarui otomatis.',
        });
      } else {
        addToast({
          type: 'info',
          title: 'Sudah Versi Terbaru',
          message: `RWC Terminal v${res.currentVersion} adalah versi terbaru.`,
        });
      }
    } else {
      addToast({ type: 'error', title: 'Gagal Cek Update', message: res?.error || 'Tidak dapat terhubung ke GitHub.' });
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateInfo?.downloadUrl) {
      if (updateInfo?.htmlUrl) window.rwcApi?.openExternal(updateInfo.htmlUrl);
      return;
    }
    setInstallingUpdate(true);
    setUpdateProgress({ percent: 0 });
    const res = await window.rwcApi?.downloadAndInstallUpdate?.({
      downloadUrl: updateInfo.downloadUrl,
      assetName: updateInfo.assetName,
    });
    if (!res?.ok) {
      setInstallingUpdate(false);
      addToast({ type: 'error', title: 'Gagal Install Update', message: res?.error || 'Download gagal.' });
    }
  };

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  useEffect(() => {
    window.rwcApi?.getDriveStatus?.(settings?.rcloneRemote || 'gdrive').then(setDriveStatus);
  }, [settings?.rcloneRemote]);

  const handleConnectDrive = async () => {
    setConnectingDrive(true);
    addToast({
      type: 'info',
      title: 'Login Google Drive',
      message: 'Browser akan terbuka untuk memilih akun Gmail Anda...',
    });
    const res = await window.rwcApi.connectDriveAccount(form.rcloneRemote || 'gdrive');
    setConnectingDrive(false);
    if (res.ok) {
      setDriveStatus(res.status);
      addToast({ type: 'success', title: 'Google Drive Terhubung', message: 'Akun Gmail berhasil ditautkan untuk Auto Backup.' });
    } else {
      addToast({ type: 'error', title: 'Gagal Menghubungkan', message: res.error });
    }
  };

  const pickFor = async (field) => {
    const picked = await window.rwcApi.pickFolder(form[field]);
    if (picked) {
      setForm((prev) => ({ ...prev, [field]: picked }));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onSaveSettings(form);
    setBusy(false);
    addToast({ type: 'success', title: t('settingsSavedTitle'), message: t('settingsSavedMsg') });
  };

  const handleTestLogin = async () => {
    setBusy(true);
    await onSaveSettings(form);
    await onRelogin(form.email, form.password);
    setBusy(false);
  };

  const handleSelectTheme = async (theme) => {
    setForm((prev) => ({ ...prev, theme: theme.id }));
    applyThemeToDocument(theme.id);
    await onSaveSettings({ theme: theme.id });
    addToast({
      type: 'success',
      title: `Tema: ${theme.name}`,
      message: `Tampilan diubah ke gaya ${theme.name} (${theme.badge}).`,
    });
  };

  const handleSelectLanguage = async (langObj) => {
    setForm((prev) => ({ ...prev, language: langObj.code }));
    await onSaveSettings({ language: langObj.code });
    addToast({
      type: 'success',
      title: langObj.code === 'en' ? 'Language Updated' : 'Bahasa Diperbarui',
      message:
        langObj.code === 'en'
          ? 'Interface switched to English.'
          : 'Antarmuka diubah ke Bahasa Indonesia.',
    });
  };

  const activeThemeId = form.theme || DEFAULT_THEME_ID;
  const activeLang = form.language || lang || DEFAULT_LANGUAGE;

  return (
    <div className="h-full overflow-y-auto smooth-scroll p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-zinc-300 text-[11px] font-semibold mb-2">
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('platformConfig')}</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{t('settingsTitle')}</h1>
          <p className="text-xs text-zinc-400 mt-1">{t('settingsSubtitle')}</p>
        </div>

        {/* Language Section */}
        <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Languages className="w-4 h-4 text-amber-400" />
                <span>{t('languageTitle')}</span>
              </h2>
              <p className="text-[11px] text-zinc-400 mt-0.5">{t('languageSubtitle')}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-[11px] font-bold text-amber-300">
              <span>{t('languageActive')}: {LANGUAGES.find((l) => l.code === activeLang)?.name}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LANGUAGES.map((item) => {
              const selected = activeLang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleSelectLanguage(item)}
                  className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                    selected
                      ? 'bg-amber-400/12 border-amber-400 ring-2 ring-amber-400/25'
                      : 'bg-[#0B0D12] border-white/[0.08] hover:border-amber-400/45'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                        selected
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/[0.06] text-zinc-300 border border-white/10'
                      }`}
                    >
                      {item.short}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{item.name}</div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">{item.tagline}</div>
                    </div>
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme Studio Section */}
        <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Palette className="w-4 h-4 text-amber-400" />
                <span>{t('themeTitle')}</span>
              </h2>
              <p className="text-[11px] text-zinc-400 mt-0.5">{t('themeSubtitle')}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-[11px] font-bold text-amber-300">
              <Sparkles className="w-3 h-3" />
              <span>{t('languageActive')}: {THEMES.find((th) => th.id === activeThemeId)?.name || 'Obsidian Gold'}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {THEMES.map((theme) => {
              const isSelected = activeThemeId === theme.id;
              const p = theme.preview;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => handleSelectTheme(theme)}
                  className={`group text-left p-3 rounded-2xl border transition-all flex flex-col gap-3 relative ${
                    isSelected
                      ? 'bg-amber-400/10 border-amber-400 ring-2 ring-amber-400/30'
                      : 'bg-[#0B0D12] border-white/[0.08] hover:border-amber-400/50'
                  }`}
                >
                  {/* Live Miniature UI Mockup */}
                  <div
                    className="w-full h-24 overflow-hidden flex flex-col p-2 relative"
                    style={{
                      background: p.canvas,
                      borderRadius: p.radius,
                      border: `${p.borderWidth} solid ${p.border}`,
                      boxShadow: p.shadow,
                      fontFamily: p.font,
                    }}
                  >
                    {/* Mini Titlebar */}
                    <div
                      className="h-3 w-full flex items-center justify-between px-1.5 mb-1.5 shrink-0"
                      style={{
                        background: p.sidebar,
                        borderRadius: `calc(${p.radius} * 0.4)`,
                        border: `${p.borderWidth} solid ${p.border}`,
                      }}
                    >
                      <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.accent }} />
                        <span className="text-[7px] font-bold tracking-wider" style={{ color: p.text }}>
                          RWC
                        </span>
                      </div>
                      <div className="flex gap-0.5">
                        <span className="w-1.5 h-1.5 rounded-full opacity-50" style={{ background: p.muted }} />
                        <span className="w-1.5 h-1.5 rounded-full opacity-50" style={{ background: p.muted }} />
                      </div>
                    </div>

                    {/* Mini Body: Sidebar + 2 Cards */}
                    <div className="flex-1 flex gap-1.5 min-h-0">
                      <div
                        className="w-10 p-1 flex flex-col gap-1 shrink-0"
                        style={{
                          background: p.sidebar,
                          borderRadius: `calc(${p.radius} * 0.5)`,
                          border: `${p.borderWidth} solid ${p.border}`,
                        }}
                      >
                        <div className="h-2 w-full" style={{ background: p.accent, borderRadius: `calc(${p.radius} * 0.3)` }} />
                        <div className="h-1.5 w-3/4 opacity-35" style={{ background: p.text, borderRadius: '2px' }} />
                        <div className="h-1.5 w-2/3 opacity-25" style={{ background: p.text, borderRadius: '2px' }} />
                      </div>
                      <div className="flex-1 grid grid-cols-2 gap-1.5">
                        {[0, 1].map((idx) => (
                          <div
                            key={idx}
                            className="p-1.5 flex flex-col justify-between"
                            style={{
                              background: p.card,
                              borderRadius: `calc(${p.radius} * 0.55)`,
                              border: `${p.borderWidth} solid ${p.border}`,
                              boxShadow: p.shadow,
                            }}
                          >
                            <div className="text-[7px] font-bold truncate" style={{ color: p.text }}>
                              #{13230 + idx}
                            </div>
                            <div className="space-y-0.5">
                              <div className="h-1.5 w-4/5 rounded-sm opacity-80" style={{ background: p.text }} />
                              <div
                                className="h-2 w-full flex items-center justify-center text-[6px] font-black"
                                style={{
                                  background: p.accent,
                                  color: p.accentText,
                                  borderRadius: `calc(${p.radius} * 0.3)`,
                                }}
                              >
                                {idx === 0 ? 'JUAL' : 'HOT'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shadow">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </div>

                  {/* Theme Meta */}
                  <div className="space-y-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-white">{theme.name}</span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-zinc-300">
                          {theme.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-snug mt-1">{theme.tagline}</p>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {theme.styleTags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.07] text-zinc-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Account Section */}
          <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>{t('accountTitle')}</span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  window.rwcApi?.openExternal(
                    `https://raywhitecipete.net/SocialMedia/User/ChangePassword?email=${encodeURIComponent(form.email || '')}`
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:underline"
              >
                <span>{t('changePasswordWeb')}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('emailLogin')}</label>
                <input
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white outline-none focus:border-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={form.password || ''}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full h-10 pl-3 pr-9 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white outline-none focus:border-amber-400/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.autoLogin)}
                  onChange={(e) => setForm({ ...form, autoLogin: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
                <span>{t('autoLoginLabel')}</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestLogin}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                  <span>{t('reloginBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('logoutBtn')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Directories Section */}
          <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <FolderCog className="w-4 h-4 text-amber-400" />
              <span>{t('directoriesTitle')}</span>
            </h2>

            {[
              {
                key: 'downloadDir',
                label: t('dirDownloadLabel'),
                hint: t('dirDownloadHint'),
              },
              {
                key: 'uploadSourceDir',
                label: t('dirUploadLabel'),
                hint: t('dirUploadHint'),
              },
              {
                key: 'exportDir',
                label: t('dirExportLabel'),
                hint: t('dirExportHint'),
              },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-medium text-zinc-300 mb-1">{item.label}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form[item.key] || ''}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-zinc-200 outline-none focus:border-amber-400/50"
                  />
                  <button
                    type="button"
                    onClick={() => pickFor(item.key)}
                    className="px-3.5 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200"
                  >
                    {t('chooseBtn')}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">{item.hint}</p>
              </div>
            ))}
          </div>

          {/* Google Sheets SFRD Database Section */}
          <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-400" />
                <span>{t('sheetsTitle')}</span>
              </h2>
              {form.spreadsheetId && (
                <button
                  type="button"
                  onClick={() =>
                    window.rwcApi?.openExternal(`https://docs.google.com/spreadsheets/d/${form.spreadsheetId}/edit`)
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline"
                >
                  <span>{t('openSpreadsheet')}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">{t('appsScriptLabel')}</label>
              <input
                type="text"
                value={form.appsScriptUrl || ''}
                onChange={(e) => setForm({ ...form, appsScriptUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs font-mono text-zinc-200 outline-none focus:border-amber-400/50"
              />
              <p className="text-[11px] text-zinc-500 mt-1">{t('appsScriptHint')}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">{t('spreadsheetIdLabel')}</label>
              <input
                type="text"
                value={form.spreadsheetId || ''}
                onChange={(e) => setForm({ ...form, spreadsheetId: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs font-mono text-zinc-200 outline-none focus:border-amber-400/50"
              />
            </div>
          </div>

          {/* Google Drive Auto Backup (Per-User Gmail) */}
          <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <HardDriveUpload className="w-4 h-4 text-sky-400" />
                <span>{t('driveTitle')}</span>
              </h2>
              <div className="flex items-center gap-2">
                {driveStatus?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> {t('connected')} ({driveStatus.remoteName})
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-[11px] font-semibold text-amber-300">
                    {t('notYetConnected')}
                  </span>
                )}
                {form.driveBackupFolderId && (
                  <button
                    type="button"
                    onClick={() =>
                      window.rwcApi?.openExternal(`https://drive.google.com/drive/folders/${form.driveBackupFolderId}`)
                    }
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                  >
                    <span>{t('openDriveFolder')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {t('driveFolderIdLabel')}
                </label>
                <input
                  type="text"
                  value={form.driveBackupFolderId || ''}
                  onChange={(e) => setForm({ ...form, driveBackupFolderId: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs font-mono text-zinc-200 outline-none focus:border-amber-400/50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">{t('driveRemoteLabel')}</label>
                <input
                  type="text"
                  value={form.rcloneRemote || 'gdrive'}
                  onChange={(e) => setForm({ ...form, rcloneRemote: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs font-mono text-zinc-200 outline-none focus:border-amber-400/50"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoBackupToDrive !== false}
                  onChange={(e) => setForm({ ...form, autoBackupToDrive: e.target.checked })}
                  className="accent-emerald-400 w-4 h-4"
                />
                <span>{t('autoBackupDriveLabel')}</span>
              </label>

              <button
                type="button"
                onClick={handleConnectDrive}
                disabled={connectingDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/30"
              >
                {connectingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDriveUpload className="w-3.5 h-3.5" />}
                <span>{driveStatus?.connected ? t('switchGmailBtn') : t('connectGmailBtn')}</span>
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors shadow-lg shadow-amber-500/15"
            >
              <Save className="w-4 h-4" />
              <span>{t('saveSettingsBtn')}</span>
            </button>
          </div>
        </form>

        {/* Auto-Update & GitHub Release Sync */}
        <div className="p-5 rounded-2xl bg-[#12151E] border border-white/[0.07] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowUpCircle className="w-4 h-4 text-emerald-400" />
                <span>{lang === 'en' ? 'App Updates (GitHub Sync)' : 'Pembaruan Aplikasi (Auto-Update GitHub)'}</span>
              </h2>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {lang === 'en'
                  ? `Installed version: v${appVersion} • Automatically syncs with GitHub Releases across all computers.`
                  : `Versi terpasang: v${appVersion} • Otomatis memeriksa rilis terbaru dari GitHub agar semua komputer selalu sinkron.`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.rwcApi?.openExternal('https://github.com/DhavidFebrian/rwc-terminal/releases')}
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
              >
                <span>GitHub Releases</span>
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={handleCheckUpdate}
                disabled={checkingUpdate || installingUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                <span>{lang === 'en' ? 'Check for Updates' : 'Cek Update'}</span>
              </button>
            </div>
          </div>

          {updateInfo?.hasUpdate && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-emerald-300">
                    Update Tersedia: v{updateInfo.latestVersion}
                  </div>
                  {updateInfo.releaseNotes && (
                    <div className="text-[11px] text-zinc-300 mt-1 whitespace-pre-line line-clamp-4">
                      {updateInfo.releaseNotes}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleInstallUpdate}
                  disabled={installingUpdate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shrink-0"
                >
                  {installingUpdate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>
                    {installingUpdate
                      ? `Mengunduh ${updateProgress?.percent ?? 0}%...`
                      : 'Download & Install Update'}
                  </span>
                </button>
              </div>
              {installingUpdate && (
                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-150"
                    style={{ width: `${updateProgress?.percent ?? 0}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
