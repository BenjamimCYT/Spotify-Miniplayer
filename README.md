# SpotifyMiniBar

Mini player do Spotify que fica flutuando encostado na barra de tarefas do
Windows 11, com fundo transparente e visual customizável.

## Como funciona (leia antes de usar)

O Windows 11 não deixa nenhum app de terceiro "morar de verdade" dentro da
taskbar (a antiga API de deskband foi descontinuada). Por isso esse app cria
uma janelinha sem borda, transparente e sempre-no-topo, e a posiciona
exatamente em cima da taskbar — na prática parece que está embutida, mas é
uma janela flutuante independente. Você arrasta ela pra posição exata que
quiser (aquele vão vazio no meio da sua taskbar) e o app lembra a posição.

Funciona melhor com a taskbar **embaixo** da tela (o padrão). Taskbar em
cima/lateral não foi testada.

## 1. Instalar dependências

Precisa do [Node.js](https://nodejs.org) instalado (LTS mais recente).

```bash
cd spotify-minibar
npm install
```

## 2. Criar um app no Spotify (pra conseguir um Client ID)

1. Acesse https://developer.spotify.com/dashboard e faça login.
2. Clique em **Create app**.
3. Em **Redirect URI** adicione exatamente: `http://127.0.0.1:8888/callback`
   (se você mudar a porta nas configurações do app, ajuste aqui também).
4. Marque a API **Web API**.
5. Salve e copie o **Client ID** (não precisa do Client Secret — o login usa
   PKCE, que é seguro sem ele).

> Controle de reprodução (play/pause/pular) só funciona com conta **Spotify
> Premium** — é uma limitação da própria API do Spotify, não do app. Sem
> Premium ainda dá pra ver o que está tocando.

## 3. Rodar

```bash
npm start
```

Um ícone vai aparecer na bandeja do sistema (perto do relógio). Clique nele
→ **Configurações** → cole o Client ID → **Conectar** → faça login no
navegador que abrir. O widget deve aparecer flutuando perto da taskbar;
arraste ele (clique e segure em qualquer área sem botão) até a posição que
quiser.

## 4. Customizar

Pelo menu da bandeja (clique direito no ícone) ou pela janela de
Configurações dá pra ajustar:

- Cor de destaque, opacidade do fundo, arredondamento dos cantos, tamanho do texto
- Largura do widget
- Travar a posição (evita arrastar sem querer)
- Abrir automaticamente com o Windows
- Frequência de atualização do "tocando agora"

## 5. Gerar um instalador (.exe)

```bash
npm run dist
```

O instalador fica em `dist/`. **Precisa rodar isso no Windows** (o
`electron-builder` com target `nsis` não empacota um build Windows a partir
de Linux/Mac sem configuração extra).

## Estrutura do projeto

```
src/
  main/        processo principal (janelas, tray, loop de polling, IPC)
    main.js
    windows.js     posicionamento da janela em cima da taskbar
    auth.js        login OAuth PKCE com o Spotify
    spotifyApi.js  chamadas à Web API (tocando agora, play/pause/next/prev)
    store.js       configurações + tokens criptografados (safeStorage)
  preload/     pontes seguras IPC (contextBridge) entre main e renderer
  renderer/
    widget/        UI do mini player
    settings/       UI da janela de configurações
assets/
  icon.png     ícone da bandeja do sistema
```

## Limitações conhecidas / próximos passos possíveis

- Sem suporte multi-monitor (usa sempre o monitor principal).
- Sem auto-hide sincronizado com o auto-hide da taskbar (se você usa taskbar
  automática, o widget continua visível mesmo com a taskbar escondida).
- Sem controle de volume na UI ainda (a função já existe em `spotifyApi.js`,
  só falta o slider no widget).
- Multi-idioma: por enquanto só em português.
