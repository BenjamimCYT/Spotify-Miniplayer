(function () {
  const els = {
    trackName: document.getElementById('trackName'),
    artistName: document.getElementById('artistName'),
    albumArt: document.getElementById('albumArt'),
    noteIcon: document.getElementById('noteIcon'),
    progressFill: document.getElementById('progressFill'),
    btnPrev: document.getElementById('btnPrev'),
    btnNext: document.getElementById('btnNext'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    iconPlay: document.getElementById('iconPlay'),
    iconPause: document.getElementById('iconPause'),
    btnSettings: document.getElementById('btnSettings')
  };

  let currentState = null; // último estado recebido do main
  let localProgressMs = 0;
  let lastUpdateTs = 0;
  let tickHandle = null;

  function applySettings(settings) {
    const root = document.documentElement.style;
    root.setProperty('--radius', settings.cornerRadius + 'px');
    root.setProperty('--accent', settings.accentColor);
    root.setProperty('--bg-opacity', settings.backgroundOpacity);
    root.setProperty('--font-scale', settings.fontScale);
  }

  function renderState(payload) {
    if (!payload.loggedIn) {
      setIdle('Conecte o Spotify', 'Abra as configurações para logar');
      return;
    }
    if (payload.error) {
      setIdle('Erro ao conectar', payload.error);
      return;
    }
    const state = payload.state;
    if (!state) {
      setIdle('Nada tocando', 'Dê play em algo no Spotify');
      return;
    }

    currentState = state;
    els.trackName.textContent = state.trackName || '—';
    els.artistName.textContent = state.artistNames || '';

    if (state.albumArtUrl) {
      els.albumArt.src = state.albumArtUrl;
      els.albumArt.style.display = 'block';
      els.noteIcon.style.display = 'none';
    } else {
      els.albumArt.style.display = 'none';
      els.noteIcon.style.display = 'block';
    }

    els.iconPlay.style.display = state.isPlaying ? 'none' : 'block';
    els.iconPause.style.display = state.isPlaying ? 'block' : 'none';

    localProgressMs = state.progressMs || 0;
    lastUpdateTs = Date.now();
    updateProgressBar();
  }

  function setIdle(title, subtitle) {
    currentState = null;
    els.trackName.textContent = title;
    els.artistName.textContent = subtitle;
    els.albumArt.style.display = 'none';
    els.noteIcon.style.display = 'block';
    els.iconPlay.style.display = 'block';
    els.iconPause.style.display = 'none';
    els.progressFill.style.width = '0%';
  }

  function updateProgressBar() {
    if (!currentState || !currentState.durationMs) {
      els.progressFill.style.width = '0%';
      return;
    }
    let ms = localProgressMs;
    if (currentState.isPlaying) {
      ms += Date.now() - lastUpdateTs;
    }
    const pct = Math.min(100, (ms / currentState.durationMs) * 100);
    els.progressFill.style.width = pct + '%';
  }

  // interpola a barra de progresso suavemente entre um poll e outro
  function startTicking() {
    if (tickHandle) return;
    tickHandle = setInterval(updateProgressBar, 500);
  }

  window.api.onNowPlaying((payload) => renderState(payload));
  window.api.onSettingsUpdated((settings) => applySettings(settings));

  window.api.getSettings().then(applySettings);
  startTicking();

  // --- controles ---
  els.btnPlayPause.addEventListener('click', async () => {
    if (!currentState) return;
    if (currentState.isPlaying) {
      await window.api.pause();
      currentState.isPlaying = false;
    } else {
      await window.api.play();
      currentState.isPlaying = true;
    }
    els.iconPlay.style.display = currentState.isPlaying ? 'none' : 'block';
    els.iconPause.style.display = currentState.isPlaying ? 'block' : 'none';
  });

  els.btnNext.addEventListener('click', () => window.api.next());
  els.btnPrev.addEventListener('click', () => window.api.previous());
  els.btnSettings.addEventListener('click', () => window.api.openSettings());
})();
