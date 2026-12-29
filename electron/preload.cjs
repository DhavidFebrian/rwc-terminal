const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('rwcApi', {
  // File path helper for Drag & Drop in Electron 33+
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file?.path || '';
    }
  },
  // Window controls
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  getZoom: () => ipcRenderer.invoke('window:getZoom'),
  setZoom: (factor) => ipcRenderer.invoke('window:setZoom', factor),
  openDetachedWindow: (route) => ipcRenderer.invoke('window:openDetached', route),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),

  // Auth
  login: (email, password) => ipcRenderer.invoke('rwc:login', { email, password }),
  logout: () => ipcRenderer.invoke('rwc:logout'),

  // Listings
  fetchListings: (filters) => ipcRenderer.invoke('rwc:fetchListings', filters),
  lookupListing: (idListing) => ipcRenderer.invoke('rwc:lookupListing', idListing),
  getListingDetail: (idListing, forceRefresh = false) =>
    ipcRenderer.invoke('rwc:getListingDetail', forceRefresh ? { idListing, forceRefresh: true } : idListing),
  prefetchDetail: (idListing) => ipcRenderer.invoke('rwc:prefetchDetail', idListing),
  getEditableImages: (idListing) => ipcRenderer.invoke('rwc:getEditableImages', idListing),
  getSelectedImages: (idListing) => ipcRenderer.invoke('rwc:getSelectedImages', idListing),
  saveEditedImages: (idListing, items) => ipcRenderer.invoke('rwc:saveEditedImages', { idListing, items }),

  // SFRD Google Sheets Database
  getSchedules: (sheetName) => ipcRenderer.invoke('sheets:getSchedules', sheetName),
  mutateSchedule: (payload) => ipcRenderer.invoke('sheets:mutateSchedule', payload),
  mutateEditFoto: (payload) => ipcRenderer.invoke('sheets:mutateEditFoto', payload),
  getWeeklyMeeting: (sheetName) => ipcRenderer.invoke('sheets:getWeeklyMeeting', sheetName),
  getYearlyIgHistory: () => ipcRenderer.invoke('sheets:getYearlyIgHistory'),
  mutateWeeklyMeeting: (payload) => ipcRenderer.invoke('sheets:mutateWeeklyMeeting', payload),
  getAbsensi: (monthIndex) => ipcRenderer.invoke('sheets:getAbsensi', monthIndex),
  updateAbsensi: (payload) => ipcRenderer.invoke('sheets:updateAbsensi', payload),
  getReels: (force) => ipcRenderer.invoke('sheets:getReels', force),
  getCaptions: () => ipcRenderer.invoke('sheets:getCaptions'),
  saveCaption: (payload) => ipcRenderer.invoke('sheets:saveCaption', payload),

  // Photo Automation Tools
  downloadListingPhotos: (idListing, baseDir) =>
    ipcRenderer.invoke('tools:downloadPhotos', { idListing, baseDir }),
  scanFolderImages: (folderPath) => ipcRenderer.invoke('tools:scanFolder', folderPath),
  autoUploadPhotos: (idListing, filePaths) =>
    ipcRenderer.invoke('tools:autoUpload', { idListing, filePaths }),
  visualUploadInWebview: (payload) =>
    ipcRenderer.invoke('tools:visualUploadInWebview', payload),
  getLocalImageDataUrl: (filePath) => ipcRenderer.invoke('tools:getLocalImage', filePath),

  // Downloads (Design, Selected Images, PDF)
  downloadSocialMediaDesign: (payload) => ipcRenderer.invoke('rwc:downloadDesign', payload),
  downloadSelectedImages: (payload) => ipcRenderer.invoke('rwc:downloadSelectedImages', payload),
  downloadPdfForClient: (payload) => ipcRenderer.invoke('rwc:downloadPdfForClient', payload),

  // Google Drive Backup (Per-User Gmail)
  getDriveStatus: (remoteName) => ipcRenderer.invoke('drive:getStatus', remoteName),
  connectDriveAccount: (remoteName) => ipcRenderer.invoke('drive:connectAccount', remoteName),

  // App Version & GitHub Auto-Updater
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  downloadAndInstallUpdate: (payload) => ipcRenderer.invoke('app:downloadAndInstallUpdate', payload),

  // OS Helpers
  openExternal: (url) => ipcRenderer.invoke('os:openExternal', url),
  openPath: (targetPath) => ipcRenderer.invoke('os:openPath', targetPath),
  pickFolder: (defaultPath) => ipcRenderer.invoke('os:pickFolder', defaultPath),
  pickImageFiles: (multi) => ipcRenderer.invoke('os:pickImageFiles', multi),

  // Events
  onDownloadProgress: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('tools:downloadProgress', handler);
    return () => ipcRenderer.removeListener('tools:downloadProgress', handler);
  },
  onUploadProgress: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('tools:uploadProgress', handler);
    return () => ipcRenderer.removeListener('tools:uploadProgress', handler);
  },
  onBackupProgress: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('tools:backupProgress', handler);
    return () => ipcRenderer.removeListener('tools:backupProgress', handler);
  },
  onMaximizeChange: (callback) => {
    const handler = (_, isMax) => callback(isMax);
    ipcRenderer.on('window:maximizeChanged', handler);
    return () => ipcRenderer.removeListener('window:maximizeChanged', handler);
  },
  onZoomChange: (callback) => {
    const handler = (_, factor) => callback(factor);
    ipcRenderer.on('window:zoomChanged', handler);
    return () => ipcRenderer.removeListener('window:zoomChanged', handler);
  },
  onUpdateProgress: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('app:updateProgress', handler);
    return () => ipcRenderer.removeListener('app:updateProgress', handler);
  },
});
