// windows.js
// Cria a janela do widget (transparente, sem borda, sempre no topo, flutuando
// por cima da taskbar) e a janela de configurações.
//
// Como o Electron não consegue "virar filho de verdade" da taskbar (isso só
// dá pra fazer nativamente com WinUI3/Win32), a estratégia aqui é:
//   1. detectar onde está a taskbar (comparando bounds x workArea do monitor)
//   2. posicionar nossa janela exatamente em cima dela, com alwaysOnTop no
//      nível mais alto disponível, sem sombra e com fundo transparente
//   3. deixar o usuário arrastar o widget pra posição exata dentro da
//      taskbar (aquele vão vazio) e lembrar essa posição

const path = require('path');
const { BrowserWindow, screen } = require('electron');
const store = require('./store');

let widgetWindow = null;
let settingsWindow = null;

/** Descobre onde está a taskbar no monitor principal, comparando bounds x workArea. */
function detectTaskbar(display) {
  const { bounds, workArea } = display;

  if (workArea.y > bounds.y) {
    // taskbar no topo
    return { edge: 'top', thickness: workArea.y - bounds.y };
  }
  if (workArea.x > bounds.x) {
    // taskbar na esquerda
    return { edge: 'left', thickness: workArea.x - bounds.x };
  }
  if (workArea.x + workArea.width < bounds.x + bounds.width) {
    // taskbar na direita
    return { edge: 'right', thickness: bounds.x + bounds.width - (workArea.x + workArea.width) };
  }
  // padrão: taskbar embaixo (caso mais comum, e é o seu caso)
  const thickness = bounds.y + bounds.height - (workArea.y + workArea.height);
  return { edge: 'bottom', thickness: thickness > 0 ? thickness : 48 };
}

function computeWidgetBounds(settings) {
  const display = screen.getPrimaryDisplay();
  const taskbar = detectTaskbar(display);
  const { bounds } = display;

  const width = settings.width || 320;
  const height = settings.height || Math.max(taskbar.thickness - 4, 32);

  // Se já temos uma posição salva (usuário arrastou antes), usa ela -
  // só garantindo que ainda está dentro da tela (caso a resolução tenha mudado).
  if (settings.posX !== null && settings.posY !== null) {
    const x = Math.min(Math.max(settings.posX, bounds.x), bounds.x + bounds.width - width);
    const y = Math.min(Math.max(settings.posY, bounds.y), bounds.y + bounds.height - height);
    return { x, y, width, height, taskbarEdge: taskbar.edge };
  }

  // Posição inicial padrão: centralizado horizontalmente, encostado na taskbar
  let x = bounds.x + Math.round((bounds.width - width) / 2);
  let y;
  if (taskbar.edge === 'bottom') {
    y = bounds.y + bounds.height - taskbar.thickness + Math.round((taskbar.thickness - height) / 2);
  } else if (taskbar.edge === 'top') {
    y = bounds.y + Math.round((taskbar.thickness - height) / 2);
  } else {
    // left/right: por simplicidade ainda usa a altura da taskbar (layout horizontal)
    y = bounds.y + Math.round((bounds.height - height) / 2);
  }

  return { x, y, width, height, taskbarEdge: taskbar.edge };
}

function createWidgetWindow() {
  const settings = store.getSettings();
  const { x, y, width, height } = computeWidgetBounds(settings);

  widgetWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: true,
    skipTaskbar: true, // não aparece como ícone na própria taskbar nem no alt-tab
    alwaysOnTop: true,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'widgetPreload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // nível mais alto de "always on top" pra garantir que fica por cima da taskbar
  widgetWindow.setAlwaysOnTop(true, 'screen-saver');
  widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  widgetWindow.loadFile(path.join(__dirname, '..', 'renderer', 'widget', 'index.html'));

  widgetWindow.once('ready-to-show', () => widgetWindow.show());

  // salva a posição toda vez que o usuário arrasta o widget (com debounce)
  let moveTimeout = null;
  widgetWindow.on('moved', () => {
    if (settings.locked) return;
    clearTimeout(moveTimeout);
    moveTimeout = setTimeout(() => {
      const [px, py] = widgetWindow.getPosition();
      store.saveSettings({ posX: px, posY: py });
    }, 300);
  });

  // se a resolução/monitor mudar, reposiciona pra não ficar fora da tela
  screen.on('display-metrics-changed', () => repositionWidget());

  widgetWindow.on('closed', () => {
    widgetWindow = null;
  });

  return widgetWindow;
}

function repositionWidget() {
  if (!widgetWindow) return;
  const settings = store.getSettings();
  const { x, y, width, height } = computeWidgetBounds(settings);
  widgetWindow.setBounds({ x, y, width, height });
}

function applyAppearanceSettings() {
  if (!widgetWindow) return;
  const settings = store.getSettings();
  widgetWindow.webContents.send('settings-updated', settings);
  // se o tamanho mudou, reposiciona também
  repositionWidget();
}

function setLocked(locked) {
  if (!widgetWindow) return;
  widgetWindow.setMovable(!locked);
  store.saveSettings({ locked });
}

function createSettingsWindow() {
  if (settingsWindow) {
    settingsWindow.focus();
    return settingsWindow;
  }

  settingsWindow = new BrowserWindow({
    width: 420,
    height: 640,
    resizable: false,
    title: 'SpotifyMiniBar - Configurações',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'settingsPreload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.loadFile(path.join(__dirname, '..', 'renderer', 'settings', 'index.html'));

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  return settingsWindow;
}

function getWidgetWindow() {
  return widgetWindow;
}

function getSettingsWindow() {
  return settingsWindow;
}

module.exports = {
  createWidgetWindow,
  createSettingsWindow,
  getWidgetWindow,
  getSettingsWindow,
  repositionWidget,
  applyAppearanceSettings,
  setLocked
};
