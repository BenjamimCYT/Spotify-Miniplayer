// spotifyApi.js
// Chamadas diretas à Web API do Spotify (sem depender de nenhuma lib extra).
// Todas as funções aqui pegam um access token válido via auth.getValidAccessToken()
// antes de cada chamada, então quem usa esse módulo não precisa se preocupar
// com renovação de token.

const auth = require('./auth');

const BASE_URL = 'https://api.spotify.com/v1';

class PremiumRequiredError extends Error {}
class NoActiveDeviceError extends Error {}

async function apiRequest(method, endpoint, { body, query } = {}) {
  const accessToken = await auth.getValidAccessToken();
  if (!accessToken) {
    const err = new Error('Não conectado ao Spotify.');
    err.code = 'NOT_LOGGED_IN';
    throw err;
  }

  let url = `${BASE_URL}${endpoint}`;
  if (query) {
    const qs = new URLSearchParams(query).toString();
    if (qs) url += `?${qs}`;
  }

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });

  // 204 = sucesso sem conteúdo (comum nos endpoints de controle e quando nada está tocando)
  if (res.status === 204) return null;

  if (res.status === 403) {
    throw new PremiumRequiredError('Esse controle exige conta Spotify Premium.');
  }
  if (res.status === 404) {
    throw new NoActiveDeviceError('Nenhum dispositivo Spotify ativo no momento. Abra o Spotify e dê play em algo.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Spotify API respondeu ${res.status}: ${text}`);
    err.status = res.status;
    throw err;
  }

  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** Estado atual de reprodução: faixa, progresso, se está tocando, volume, etc. */
async function getPlaybackState() {
  const data = await apiRequest('GET', '/me/player');
  if (!data) return null; // nada tocando / nenhum dispositivo ativo

  return {
    isPlaying: data.is_playing,
    progressMs: data.progress_ms,
    durationMs: data.item ? data.item.duration_ms : 0,
    trackName: data.item ? data.item.name : '',
    artistNames: data.item ? data.item.artists.map((a) => a.name).join(', ') : '',
    albumName: data.item && data.item.album ? data.item.album.name : '',
    albumArtUrl: data.item && data.item.album && data.item.album.images.length
      ? data.item.album.images[0].url
      : null,
    volumePercent: data.device ? data.device.volume_percent : null,
    deviceName: data.device ? data.device.name : null,
    trackUri: data.item ? data.item.uri : null
  };
}

async function play() {
  return apiRequest('PUT', '/me/player/play');
}

async function pause() {
  return apiRequest('PUT', '/me/player/pause');
}

async function next() {
  return apiRequest('POST', '/me/player/next');
}

async function previous() {
  return apiRequest('POST', '/me/player/previous');
}

async function setVolume(percent) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return apiRequest('PUT', '/me/player/volume', { query: { volume_percent: clamped } });
}

async function seek(positionMs) {
  return apiRequest('PUT', '/me/player/seek', { query: { position_ms: Math.round(positionMs) } });
}

module.exports = {
  getPlaybackState,
  play,
  pause,
  next,
  previous,
  setVolume,
  seek,
  PremiumRequiredError,
  NoActiveDeviceError
};
