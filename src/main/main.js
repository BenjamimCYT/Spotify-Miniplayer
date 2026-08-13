// main.js - ponto de entrada do app.

const path = require('path');
const { app, Tray, Menu, ipcMain, nativeImage } = require('electron');
const store = require('./store');
const auth = require('./auth');
const spotifyApi = require('./spotifyApi');
const windows = require('./windows');

let tray = null;
let pollTimer = null;
let lastTrackUri = null;

// só uma instância do app por vez
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

app.whenReady().then(() => {
  applyLaunchAtStartupSetting();
  windows.createWidgetWindow();
  createTray();
  registerIpcHandlers();
  startPollingLoop();
});

app.on('window-all-closed', (e) => {
  // no Windows, esse app vive na bandeja - fechar a janela do widget não deve
  // encerrar o processo. Só sai de verdade pelo menu da bandeja.
  e.preventDefault();
});

app.on('before-quit', () => {
  stopPollingLoop();
});

function createTray() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  const image = nativeImage.createFromPath(iconPath);
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image);
  tray.setToolTip('SpotifyMiniBar');
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  const locked = store.getSettings().locked;
  const menu = Menu.buildFromTemplate([
    { label: 'Configurações...', click: () => windows.createSettingsWindow() },
    {
      label: locked ? 'Destravar posição' : 'Travar posição',
      click: () => {
        windows.setLocked(!locked);
        rebuildTrayMenu();
      }
    },
    { label: 'Reposicionar (centralizar)', click: () => resetPosition() },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
}

function resetPosition() {
  store.saveSettings({ posX: null, posY: null });
  windows.repositionWidget();
}

function applyLaunchAtStartupSetting() {
  const settings = store.getSettings();
  app.setLoginItemSettings({ openAtLogin: !!settings.launchAtStartup });
}

// --- loop que consulta o "tocando agora" periodicamente ---

function startPollingLoop() {
  stopPollingLoop();
  const settings = store.getSettings();
  pollTimer = setInterval(pollNowPlaying, settings.pollIntervalMs || 3000);
  pollNowPlaying();
}

function stopPollingLoop() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

async function pollNowPlaying() {
  const widget = windows.getWidgetWindow();
  if (!widget) return;

  if (!auth.isLoggedIn()) {
    widget.webContents.send('now-playing', { loggedIn: false });
    return;
  }

  try {
    const state = await spotifyApi.getPlaybackState();
    widget.webContents.send('now-playing', { loggedIn: true, state });
    lastTrackUri = state ? state.trackUri : null;
  } catch (err) {
    widget.webContents.send('now-playing', {
      loggedIn: true,
      error: err.message || 'Erro ao consultar o Spotify.'
    });
  }
}

// --- IPC: widget (controles) ---

function registerIpcHandlers() {
  ipcMain.handle('spotify:play', () => spotifyApi.play());
  ipcMain.handle('spotify:pause', () => spotifyApi.pause());
  ipcMain.handle('spotify:next', () => spotifyApi.next());
  ipcMain.handle('spotify:previous', () => spotifyApi.previous());
  ipcMain.handle('spotify:setVolume', (_e, percent) => spotifyApi.setVolume(percent));
  ipcMain.handle('spotify:seek', (_e, ms) => spotifyApi.seek(ms));
  ipcMain.handle('spotify:refreshNow', () => pollNowPlaying());

  ipcMain.handle('widget:getSettings', () => store.getSettings());
  ipcMain.handle('widget:openSettings', () => windows.createSettingsWindow());

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:save', (_e, partial) => {
    const updated = store.saveSettings(partial);
    if ('launchAtStartup' in partial) applyLaunchAtStartupSetting();
    if ('pollIntervalMs' in partial) startPollingLoop();
    windows.applyAppearanceSettings();
    rebuildTrayMenu();
    return updated;
  });

  ipcMain.handle('spotify:login', async () => {
    await auth.login();
    pollNowPlaying();
    return { ok: true };
  });

  ipcMain.handle('spotify:logout', () => {
    auth.logout();
    pollNowPlaying();
    return { ok: true };
  });

  ipcMain.handle('spotify:isLoggedIn', () => auth.isLoggedIn());
}
