/** The PC version: a window with the web version. It adds the lola:// protocol, the microphone, the file dialogs, the words widget and the reminder. */
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, protocol, screen, session, Tray, type IpcMainInvokeEvent, type Rectangle } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serveFile } from './files';
import { reminderOn, setReminder, startReminder } from './reminder';

const ORIGIN = 'lola://app';
/** `pnpm dev:desktop` shows the Vite server when it is running (scripts/dev.mjs). */
const DEV_URL = app.isPackaged ? undefined : process.env.LOLA_DEV_URL;
const WEB = path.resolve(__dirname, '../../..');
const WEB_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(WEB, 'apps/web/dist');
const CONTENT_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'content') : process.env.LOLA_CONTENT_DIR ?? path.join(WEB, 'content-dist');

if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', `${app.getPath('userData')} (development)`); // not the progress of the installed program

// before "ready": the page is a normal secure origin with storage, streams and fetch
protocol.registerSchemesAsPrivileged([{ scheme: 'lola', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

const ours = (url: string) => { try { const u = new URL(url); return `${u.protocol}//${u.host}` === ORIGIN || (!!DEV_URL && u.origin === new URL(DEV_URL).origin); } catch { return false; } };
let win: BrowserWindow | null = null, widget: BrowserWindow | null = null, tray: Tray | null = null, quitting = false;

// ------------------------------------------------------------------ the size of the window
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function savedBounds(): { bounds?: Rectangle; maximized: boolean } {
  try {
    const { maximized, ...bounds } = JSON.parse(readFileSync(boundsFile(), 'utf8')) as Rectangle & { maximized: boolean };
    const area = screen.getDisplayMatching(bounds).workArea; // the second screen may be gone
    const visible = bounds.x < area.x + area.width - 80 && bounds.x + bounds.width > area.x + 80 && bounds.y >= area.y - 10 && bounds.y < area.y + area.height - 80;
    return { bounds: visible ? bounds : undefined, maximized: maximized === true };
  } catch { return { maximized: false }; }
}

const widgetFile = () => path.join(app.getPath('userData'), 'widget.json');
/** The widget was still there when the program ended. */
function widgetWasOpen(): boolean { try { return (JSON.parse(readFileSync(widgetFile(), 'utf8')) as { open?: boolean }).open === true; } catch { return false; } }
/** The widget is where it was, or in the lower right corner. */
function widgetOptions(): Electron.BrowserWindowConstructorOptions {
  const { workArea } = screen.getPrimaryDisplay(), size = { width: 320, height: 180 };
  let place = { x: workArea.x + workArea.width - size.width - 24, y: workArea.y + workArea.height - size.height - 24 };
  try {
    const last = JSON.parse(readFileSync(widgetFile(), 'utf8')) as Rectangle, area = screen.getDisplayMatching(last).workArea;
    if (last.x >= area.x - 40 && last.x + 80 < area.x + area.width && last.y >= area.y - 10 && last.y + 40 < area.y + area.height) place = { x: last.x, y: last.y };
  } catch { /* the first time */ }
  return {
    ...size, ...place, frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, title: 'Lola Speak', backgroundColor: '#17181f', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false },
  };
}

/** `hidden`: the program started with the PC and draws only the widget. */
function createWindow(hidden = false): void {
  const { bounds, maximized } = savedBounds();
  win = new BrowserWindow({
    width: 1280, height: 860, ...bounds, minWidth: 380, minHeight: 560, title: 'Lola Speak', backgroundColor: '#111111', show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), additionalArguments: [`--lola-version=${app.getVersion()}`],
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
    },
  });
  if (!hidden) win.once('ready-to-show', () => { if (maximized) win?.maximize(); win?.show(); });
  win.on('session-end', () => { quitting = true; }); // Windows shuts down
  win.on('close', (e) => {
    try { writeFileSync(boundsFile(), JSON.stringify({ ...win!.getNormalBounds(), maximized: win!.isMaximized() })); } catch { /* only the size */ }
    if (quitting || !widget) return;
    e.preventDefault(); // this page draws the widget: it goes on without its window, and stops what it played
    win!.hide();
    void win!.webContents.executeJavaScript("location.hash = '#/journey'").catch(() => undefined);
  });
  win.webContents.on('did-create-window', (w) => {
    const keep = (open: boolean) => { try { writeFileSync(widgetFile(), JSON.stringify({ ...w.getBounds(), open })); } catch { /* only the place */ } };
    widget = w; keep(true); updateTray();
    w.setAlwaysOnTop(true, 'floating');
    w.on('close', () => keep(quitting));
    w.on('closed', () => { widget = null; updateTray(); if (win && !win.isVisible() && !win.isMinimized()) win.destroy(); });
  });
  win.on('closed', () => { win = null; for (const w of BrowserWindow.getAllWindows()) w.close(); });
  win.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') win?.reload(); });
  void win.loadURL(DEV_URL ?? `${ORIGIN}/`);
}
function openWindow(): void {
  if (!win) { createWindow(); return; }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

const TRAY: Record<string, [open: string, quit: string]> = { en: ['Open Lola Speak', 'Quit'], ja: ['Lola Speakを開く', '終了'], ru: ['Открыть Lola Speak', 'Выйти'], zh: ['打开 Lola Speak', '退出'] };
/** With a reminder or the words widget the program goes on without its window. The icon in the notification area opens or ends it. */
function updateTray(): void {
  if (!reminderOn() && !widget) { tray?.destroy(); tray = null; return; }
  if (tray) return;
  const [open, quit] = TRAY[app.getLocale().slice(0, 2)] ?? TRAY.en!;
  const icon = nativeImage.createFromPath(app.isPackaged ? path.join(WEB_ROOT, 'icon-192.png') : path.join(WEB, 'apps/web/public/icon-192.png'));
  tray = new Tray(icon.resize({ width: 32, height: 32, quality: 'best' }));
  tray.setToolTip('Lola Speak');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: open, click: openWindow }, { label: quit, click: () => app.quit() }]));
  tray.on('click', openWindow);
}

// ------------------------------------------------------------------ what the page may do
app.on('web-contents-created', (_e, contents) => {
  // the only other window is the words widget (apps/web/src/widget.tsx): an empty page that the app itself fills
  contents.setWindowOpenHandler(({ url, frameName }) => (contents === win?.webContents && url === 'about:blank' && frameName === 'lola-widget' ? { action: 'allow', overrideBrowserWindowOptions: widgetOptions() } : { action: 'deny' }));
  contents.on('will-navigate', (e) => { if (!ours(e.url)) e.preventDefault(); });
  contents.on('will-redirect', (e) => { if (!ours(e.url)) e.preventDefault(); });
  contents.on('will-attach-webview', (e) => e.preventDefault());
});
function secure(): void {
  const s = session.defaultSession;
  const allowed = (permission: string, url: string) => ours(url) && (permission === 'media' || permission === 'persistent-storage');
  s.setPermissionRequestHandler((contents, permission, done, details) => {
    const video = permission === 'media' && 'mediaTypes' in details && details.mediaTypes?.includes('video');
    done(allowed(permission, details.requestingUrl || contents.getURL()) && !video); // the microphone, never the camera
  });
  s.setPermissionCheckHandler((_contents, permission, origin) => allowed(permission, origin));
  // the app is offline: whatever asks for the internet gets nothing
  s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] }, (d, done) => done({ cancel: !DEV_URL || !['localhost', '127.0.0.1'].includes(new URL(d.url).hostname) }));
}
/** Only our page can use the dialogs, and only the main frame. */
const check = (e: IpcMainInvokeEvent) => { if (!e.senderFrame || e.senderFrame.parent || !ours(e.senderFrame.url)) throw new Error('Not allowed'); };

ipcMain.handle('window:focus', (e) => { check(e); openWindow(); });
ipcMain.handle('reminder:set', (e, plan: unknown) => { check(e); setReminder(plan); updateTray(); });
ipcMain.handle('file:save', async (e, name: unknown, bytes: unknown) => {
  check(e);
  if (typeof name !== 'string' || !(bytes instanceof Uint8Array)) throw new TypeError('file:save');
  const extension = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(win!, { defaultPath: path.join(app.getPath('documents'), path.basename(name)), filters: extension ? [{ name: 'Lola Speak', extensions: [extension] }] : [] });
  if (r.canceled || !r.filePath) return false;
  await writeFile(r.filePath, bytes);
  return true;
});
ipcMain.handle('file:open', async (e, extensions: unknown) => {
  check(e);
  const list = Array.isArray(extensions) ? extensions.filter((x): x is string => typeof x === 'string' && /^[a-z0-9]+$/i.test(x)) : [];
  const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: list.length ? [{ name: 'Lola Speak', extensions: list }] : [] });
  const file = r.canceled ? undefined : r.filePaths[0];
  return file ? { name: path.basename(file), bytes: new Uint8Array(await readFile(file)) } : null;
});

// ------------------------------------------------------------------ start
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'com.lolaspeak.desktop' : process.execPath); // notifications need it
if (!app.requestSingleInstanceLock()) app.quit(); // two windows cannot share the database
else {
  app.on('second-instance', openWindow);
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => { if (!reminderOn()) app.quit(); });
  void app.whenReady().then(() => {
    // one origin for the app and its content: no other header is needed for the isolation
    protocol.handle('lola', (request) => {
      const { host, pathname } = new URL(request.url);
      if (host !== 'app' || !['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 404 });
      const range = request.headers.get('Range');
      if (pathname.startsWith('/content/')) return serveFile(CONTENT_ROOT, pathname.slice('/content/'.length), request.method, range);
      return serveFile(WEB_ROOT, pathname === '/' ? 'index.html' : pathname.slice(1), request.method, range);
    });
    secure();
    // no menu bar, but its keys: zoom, full screen, copy and paste
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []), { role: 'editMenu' },
      { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomIn', accelerator: 'CmdOrCtrl+=', visible: false }, { role: 'zoomOut' }, { role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }])] },
    ]));
    startReminder(openWindow);
    // started with the PC: only what is needed there
    if (!process.argv.includes('--hidden')) createWindow(); else if (widgetWasOpen()) createWindow(true); else if (!reminderOn()) { app.quit(); return; }
    updateTray();
    app.on('activate', openWindow);
  });
}
