const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // controles
  play: () => ipcRenderer.invoke('spotify:play'),
  pause: () => ipcRenderer.invoke('spotify:pause'),
  next: () => ipcRenderer.invoke('spotify:next'),
  previous: () => ipcRenderer.invoke('spotify:previous'),
  setVolume: (percent) => ipcRenderer.invoke('spotify:setVolume', percent),
  seek: (ms) => ipcRenderer.invoke('spotify:seek', ms),

  // config
  getSettings: () => ipcRenderer.invoke('widget:getSettings'),
  openSettings: () => ipcRenderer.invoke('widget:openSettings'),

  // eventos vindos do main
  onNowPlaying: (callback) => {
    ipcRenderer.on('now-playing', (_e, payload) => callback(payload));
  },
  onSettingsUpdated: (callback) => {
    ipcRenderer.on('settings-updated', (_e, settings) => callback(settings));
  }
});
