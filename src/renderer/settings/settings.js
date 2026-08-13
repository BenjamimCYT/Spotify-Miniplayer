(function () {
  const el = (id) => document.getElementById(id);

  const fields = {
    clientId: el('clientId'),
    accentColor: el('accentColor'),
    backgroundOpacity: el('backgroundOpacity'),
    cornerRadius: el('cornerRadius'),
    fontScale: el('fontScale'),
    width: el('width'),
    locked: el('locked'),
    launchAtStartup: el('launchAtStartup'),
    pollIntervalMs: el('pollIntervalMs')
  };

  const labels = {
    opacityValue: el('opacityValue'),
    radiusValue: el('radiusValue'),
    fontScaleValue: el('fontScaleValue'),
    widthValue: el('widthValue')
  };

  const authStatus = el('authStatus');
  const btnAuth = el('btnAuth');
  const savedHint = el('savedHint');

  let saveTimeout = null;
  let loggedIn = false;

  async function load() {
    const settings = await window.api.getSettings();
    fields.clientId.value = settings.spotifyClientId || '';
    fields.accentColor.value = settings.accentColor;
    fields.backgroundOpacity.value = settings.backgroundOpacity;
    fields.cornerRadius.value = settings.cornerRadius;
    fields.fontScale.value = settings.fontScale;
    fields.width.value = settings.width;
    fields.locked.checked = settings.locked;
    fields.launchAtStartup.checked = settings.launchAtStartup;
    fields.pollIntervalMs.value = String(settings.pollIntervalMs);
    el('redirectHint').textContent = `http://127.0.0.1:${settings.spotifyRedirectPort}/callback`;
    updateLabels();
    await refreshAuthStatus();
  }

  function updateLabels() {
    labels.opacityValue.textContent = Number(fields.backgroundOpacity.value).toFixed(2);
    labels.radiusValue.textContent = fields.cornerRadius.value;
    labels.fontScaleValue.textContent = Number(fields.fontScale.value).toFixed(2);
    labels.widthValue.textContent = fields.width.value;
  }

  async function refreshAuthStatus() {
    loggedIn = await window.api.isLoggedIn();
    if (loggedIn) {
      authStatus.textContent = 'Conectado ao Spotify';
      authStatus.className = 'status connected';
      btnAuth.textContent = 'Desconectar';
    } else {
      authStatus.textContent = 'Não conectado';
      authStatus.className = 'status';
      btnAuth.textContent = 'Conectar';
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(save, 250);
  }

  async function save() {
    await window.api.saveSettings({
      spotifyClientId: fields.clientId.value.trim(),
      accentColor: fields.accentColor.value,
      backgroundOpacity: Number(fields.backgroundOpacity.value),
      cornerRadius: Number(fields.cornerRadius.value),
      fontScale: Number(fields.fontScale.value),
      width: Number(fields.width.value),
      locked: fields.locked.checked,
      launchAtStartup: fields.launchAtStartup.checked,
      pollIntervalMs: Number(fields.pollIntervalMs.value)
    });
    showSavedHint();
  }

  let hintTimeout = null;
  function showSavedHint() {
    savedHint.textContent = 'Salvo ✓';
    savedHint.style.opacity = '1';
    clearTimeout(hintTimeout);
    hintTimeout = setTimeout(() => { savedHint.style.opacity = '0'; }, 1200);
  }

  Object.values(fields).forEach((input) => {
    const evt = input.type === 'range' || input.type === 'color' ? 'input' : 'change';
    input.addEventListener(evt, () => {
      updateLabels();
      scheduleSave();
    });
  });

  el('btnResetPosition').addEventListener('click', async () => {
    await window.api.saveSettings({ posX: null, posY: null });
    showSavedHint();
  });

  btnAuth.addEventListener('click', async () => {
    if (loggedIn) {
      await window.api.logout();
      await refreshAuthStatus();
      return;
    }
    btnAuth.disabled = true;
    authStatus.textContent = 'Abrindo o navegador...';
    authStatus.className = 'status';
    try {
      await window.api.login();
      await refreshAuthStatus();
    } catch (err) {
      authStatus.textContent = err.message || 'Falha no login.';
      authStatus.className = 'status error';
    } finally {
      btnAuth.disabled = false;
    }
  });

  load();
})();
