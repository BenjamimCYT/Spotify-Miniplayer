// auth.js
// Login com o Spotify usando Authorization Code + PKCE.
// Esse fluxo NÃO precisa de client secret (por isso não pedimos um) - só do
// Client ID que você cria em https://developer.spotify.com/dashboard.
//
// Como funciona:
// 1. Geramos um "code_verifier" aleatório e o "code_challenge" (hash dele).
// 2. Abrimos o navegador padrão do usuário na tela de login do Spotify.
// 3. Levantamos um servidor HTTP local temporário em 127.0.0.1:<porta> só
//    para capturar o redirect com o "code" de autorização.
// 4. Trocamos esse code pelos tokens (access_token + refresh_token).

const crypto = require('crypto');
const http = require('http');
const { shell } = require('electron');
const store = require('./store');

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing'
].join(' ');

function base64url(buffer) {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function generateCodeVerifier() {
  return base64url(crypto.randomBytes(64));
}

function generateCodeChallenge(verifier) {
  const hash = crypto.createHash('sha256').update(verifier).digest();
  return base64url(hash);
}

/**
 * Dispara o fluxo de login completo. Resolve quando os tokens forem salvos,
 * rejeita se o usuário fechar a aba sem terminar ou der algum erro.
 */
function login() {
  return new Promise((resolve, reject) => {
    const settings = store.getSettings();
    const clientId = (settings.spotifyClientId || '').trim();
    const port = settings.spotifyRedirectPort || 8888;
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    if (!clientId) {
      reject(new Error('Configure o Client ID do Spotify nas configurações antes de conectar.'));
      return;
    }

    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);
    const state = base64url(crypto.randomBytes(16));

    let server;
    // timeout de segurança: se o usuário não completar o login em 5 minutos, desiste
    const timeout = setTimeout(() => {
      if (server) server.close();
      reject(new Error('Login expirou (tempo esgotado). Tente novamente.'));
    }, 5 * 60 * 1000);

    server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, `http://127.0.0.1:${port}`);
        if (url.pathname !== '/callback') {
          res.writeHead(404);
          res.end();
          return;
        }

        const returnedState = url.searchParams.get('state');
        const code = url.searchParams.get('code');
        const errorParam = url.searchParams.get('error');

        if (errorParam) {
          respondHtml(res, false, 'Login cancelado ou negado.');
          cleanup();
          reject(new Error(`Spotify retornou erro: ${errorParam}`));
          return;
        }

        if (returnedState !== state) {
          respondHtml(res, false, 'Estado inválido, tente novamente.');
          cleanup();
          reject(new Error('State mismatch no callback do OAuth.'));
          return;
        }

        respondHtml(res, true, 'Login feito! Pode fechar essa aba e voltar para o app.');
        cleanup();

        const tokens = await exchangeCodeForTokens({ code, codeVerifier, redirectUri, clientId });
        store.saveTokens(tokens);
        resolve(tokens);
      } catch (err) {
        cleanup();
        reject(err);
      }
    });

    function cleanup() {
      clearTimeout(timeout);
      server.close();
    }

    server.listen(port, '127.0.0.1', () => {
      const authUrl = new URL(AUTHORIZE_URL);
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('scope', SCOPES);
      authUrl.searchParams.set('state', state);
      shell.openExternal(authUrl.toString());
    });

    server.on('error', (err) => {
      clearTimeout(timeout);
      reject(new Error(`Não foi possível abrir o servidor local na porta ${port}: ${err.message}`));
    });
  });
}

function respondHtml(res, success, message) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!DOCTYPE html>
<html lang="pt-br"><head><meta charset="utf-8"><title>SpotifyMiniBar</title>
<style>
  body { background:#121212; color:#fff; font-family: 'Segoe UI', sans-serif; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; }
  .box { text-align:center; }
  h1 { color: ${success ? '#1DB954' : '#ff5555'}; }
</style></head>
<body><div class="box"><h1>${success ? 'Tudo certo!' : 'Ops!'}</h1><p>${message}</p></div></body></html>`);
}

async function exchangeCodeForTokens({ code, codeVerifier, redirectUri, clientId }) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier
  });

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Falha ao trocar code por token (${res.status}): ${text}`);
  }

  const data = await res.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000
  };
}

async function refreshAccessToken() {
  const settings = store.getSettings();
  const clientId = (settings.spotifyClientId || '').trim();
  const current = store.getTokens();
  if (!current || !current.refreshToken) {
    throw new Error('Sem refresh token salvo, é preciso logar novamente.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: current.refreshToken,
    client_id: clientId
  });

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Falha ao renovar token (${res.status}): ${text}`);
  }

  const data = await res.json();
  const updated = {
    accessToken: data.access_token,
    // o Spotify às vezes não devolve um novo refresh_token; se não vier, mantém o antigo
    refreshToken: data.refresh_token || current.refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000
  };
  store.saveTokens(updated);
  return updated;
}

/**
 * Garante que temos um access token válido, renovando se necessário
 * (com uma margem de 60s antes de expirar de verdade).
 */
async function getValidAccessToken() {
  const tokens = store.getTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expiresAt - 60 * 1000) {
    return tokens.accessToken;
  }
  const refreshed = await refreshAccessToken();
  return refreshed.accessToken;
}

function isLoggedIn() {
  return !!store.getTokens();
}

function logout() {
  store.clearTokens();
}

module.exports = {
  login,
  logout,
  isLoggedIn,
  getValidAccessToken,
  refreshAccessToken
};
