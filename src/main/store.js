// store.js
// Guarda as configurações do app (aparência, posição, client id, tokens) em um
// arquivo JSON dentro da pasta de dados do usuário. Os tokens do Spotify são
// criptografados com o safeStorage do Electron (usa o DPAPI do Windows por
// baixo dos panos), então mesmo que alguém abra o arquivo de config não vê
// nada em texto puro.

const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

const CONFIG_FILENAME = 'config.json';

const DEFAULT_SETTINGS = {
  // Aparência
  theme: 'auto', // 'auto' | 'dark' | 'light'
  accentColor: '#1DB954', // verde do Spotify por padrão, mas é customizável
  backgroundOpacity: 0.55, // 0 a 1
  cornerRadius: 10,
  showAlbumArt: true,
  fontScale: 1,

  // Tamanho / posição (posição é salva automaticamente quando o usuário arrasta o widget)
  width: 320,
  height: null, // null = usa a espessura da taskbar detectada automaticamente
  posX: null,
  posY: null,
  locked: false,

  // Comportamento
  launchAtStartup: false,
  pollIntervalMs: 3000,

  // Spotify
  spotifyClientId: '',
  spotifyRedirectPort: 8888
};

function getConfigPath() {
  return path.join(app.getPath('userData'), CONFIG_FILENAME);
}

function readRawConfig() {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) return {};
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Falha ao ler config.json, usando valores padrão:', err);
    return {};
  }
}

function writeRawConfig(data) {
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2), 'utf-8');
}

function getSettings() {
  const raw = readRawConfig();
  return { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
}

function saveSettings(partialSettings) {
  const raw = readRawConfig();
  const merged = { ...DEFAULT_SETTINGS, ...(raw.settings || {}), ...partialSettings };
  raw.settings = merged;
  writeRawConfig(raw);
  return merged;
}

// --- Tokens do Spotify (criptografados) ---

function saveTokens(tokens) {
  // tokens = { accessToken, refreshToken, expiresAt }
  const raw = readRawConfig();
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(JSON.stringify(tokens));
    raw.tokens = encrypted.toString('base64');
    raw.tokensEncrypted = true;
  } else {
    // fallback (raro no Windows) - guarda sem criptografia
    raw.tokens = JSON.stringify(tokens);
    raw.tokensEncrypted = false;
  }
  writeRawConfig(raw);
}

function getTokens() {
  const raw = readRawConfig();
  if (!raw.tokens) return null;
  try {
    if (raw.tokensEncrypted) {
      const buffer = Buffer.from(raw.tokens, 'base64');
      const decrypted = safeStorage.decryptString(buffer);
      return JSON.parse(decrypted);
    }
    return JSON.parse(raw.tokens);
  } catch (err) {
    console.error('Falha ao decriptar tokens, será preciso logar novamente:', err);
    return null;
  }
}

function clearTokens() {
  const raw = readRawConfig();
  delete raw.tokens;
  delete raw.tokensEncrypted;
  writeRawConfig(raw);
}

module.exports = {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  saveTokens,
  getTokens,
  clearTokens
};
