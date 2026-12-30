import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { basename, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setPresence, type Presence } from './discord';
import { gates, setGate } from './gates';
import { closeRoblox, execute, findClient, isRunning, launchRoblox, pollClient } from './roblox';
import { cancelInstall, install, installed, json, versions } from './updates';

const DEV_URL = process.env.ORION_DEV_URL;
const DIST = join(__dirname, '..', 'dist');
type Kind = 'setup' | 'app';

// A real origin (instead of file://) lets Monaco start its worker and keeps localStorage shared
// between the setup window and the main window.
protocol.registerSchemesAsPrivileged([
  { scheme: 'orion', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let current: BrowserWindow | null = null;

function openWindow(kind: Kind) {
  const setup = kind === 'setup';
  const win = new BrowserWindow({
    width: setup ? 780 : 1025,
    height: setup ? 520 : 768,
    minWidth: setup ? 780 : 960,
    minHeight: setup ? 520 : 680,
    resizable: !setup,
    maximizable: !setup,
    frame: false,
    show: false,
    backgroundColor: '#101011',
    icon: join(DIST, 'orion-icon.png'),
    webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
  });
  win.once('ready-to-show', () => win.show());
  const sendState = () => win.webContents.send('window-state', win.isMaximized());
  win.on('maximize', sendState);
  win.on('unmaximize', sendState);
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL(`${DEV_URL ?? 'orion://ui/index.html'}#${kind}`);

  const previous = current;
  current = win;
  previous?.close();
}

const EXTERNAL_HOSTS = ['roblox.com', 'scriptblox.com', 'github.com', 'discord.com', 'discord.gg'];
function openExternal(raw: string) {
  const url = new URL(raw);
  const allowed = EXTERNAL_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  if (url.protocol === 'https:' && allowed) return shell.openExternal(url.href);
  throw new Error('That link is not on the allowed list');
}

const wallpaper = () => join(app.getPath('userData'), 'wallpaper');
const LUA_FILTER = [
  { name: 'Lua scripts', extensions: ['lua', 'luau', 'txt'] },
  { name: 'All files', extensions: ['*'] },
];

const handlers: Record<string, (win: BrowserWindow, p: any) => unknown> = {
  'window:minimize': (win) => win.minimize(),
  'window:maximize': (win) => (win.isMaximized() ? win.unmaximize() : win.maximize()),
  'window:close': (win) => win.close(),
  'window:switch': (_win, kind: Kind) => openWindow(kind === 'app' ? 'app' : 'setup'),
  'versions': versions,
  'install:start': (win) => install((received) => !win.isDestroyed() && win.webContents.send('install-progress', received)),
  'install:cancel': cancelInstall,
  'gates:get': gates,
  'gates:set': (_win, p: { gate: string; on: boolean }) => setGate(p.gate, p.on),
  'client:launch': (_win, p: Parameters<typeof launchRoblox>[0]) => launchRoblox(p),
  'client:find': (_win, p: Parameters<typeof findClient>[0]) => findClient(p),
  'client:running': (_win, pid: number) => isRunning(pid),
  'client:close': (_win, pid: number) => closeRoblox(pid),
  'client:poll': (_win, p: Parameters<typeof pollClient>[0]) => pollClient(p),
  'client:execute': (_win, p: Parameters<typeof execute>[0]) => execute(p),
  'discord:presence': (_win, p: Presence | null) => setPresence(p),
  'browser:open': (_win, url: string) => openExternal(url),

  // Copied into Orion's own folder, so the background survives the original being moved.
  'wallpaper:pick': async (win) => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] }],
      properties: ['openFile'],
    });
    if (!filePaths[0]) return false;
    await copyFile(filePaths[0], wallpaper());
    return true;
  },

  'file:open': async (win) => {
    const { filePaths } = await dialog.showOpenDialog(win, { filters: LUA_FILTER, properties: ['openFile'] });
    if (!filePaths[0]) return null;
    return { name: basename(filePaths[0]), content: await readFile(filePaths[0], 'utf8') };
  },
  'file:save': async (win, p: { name: string; content: string }) => {
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: p.name, filters: LUA_FILTER });
    if (!filePath) return null;
    await writeFile(filePath, p.content, 'utf8');
    return basename(filePath);
  },

  'scripts:fetch': async (_win, p: { query: string; params: Record<string, string> }) => {
    const qs = new URLSearchParams(p.params);
    if (p.query) {
      qs.set('q', p.query);
      qs.set('mode', 'free');
    }
    const body = await json(`https://scriptblox.com/api/script/${p.query ? 'search' : 'fetch'}?${qs}`);
    if (!Array.isArray(body?.result?.scripts)) throw new Error('ScriptBlox returned no results');
    return body.result;
  },

  'roblox:games': async (_win, ids: number[]) => {
    const list = ids.filter(Number.isSafeInteger).slice(0, 50).join(',');
    if (!list) return [];
    const [games, thumbs] = await Promise.all([
      json(`https://games.roblox.com/v1/games?universeIds=${list}`),
      json(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${list}&countPerUniverse=1&defaults=true&size=768x432&format=Png`),
    ]);
    return games.data.map((g: any) => ({
      universeId: g.id,
      placeId: g.rootPlaceId,
      name: g.name,
      creator: g.creator?.name ?? '',
      playing: g.playing ?? 0,
      cover: thumbs.data.find((t: any) => t.universeId === g.id)?.thumbnails?.[0]?.imageUrl ?? '',
    }));
  },
  'roblox:universe': async (_win, placeId: number) => {
    if (!Number.isSafeInteger(placeId)) throw new Error('That is not a place ID');
    return (await json(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`)).universeId ?? null;
  },
  'roblox:user': async (_win, username: string) => {
    const found = await json('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
    });
    const user = found.data?.[0];
    if (!user) return null;
    const heads = await json(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${user.id}&size=150x150&format=Png&isCircular=false`,
    ).catch(() => null);
    return { id: user.id, name: user.name, displayName: user.displayName, avatar: heads?.data?.[0]?.imageUrl ?? '' };
  },
};

ipcMain.handle('orion', async (event, channel: string, payload: unknown) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const handler = Object.hasOwn(handlers, channel) ? handlers[channel] : undefined;
  if (!win || !handler) return { ok: false, error: `Unknown channel ${channel}` };
  try {
    return { ok: true, value: await handler(win, payload) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
});

app.whenReady().then(() => {
  protocol.handle('orion', (req) => {
    const { pathname } = new URL(req.url);
    if (pathname === '/wallpaper') return net.fetch(pathToFileURL(wallpaper()).href);
    const file = normalize(join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST + sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file).href);
  });
  openWindow(installed()?.client ? 'app' : 'setup');
});
app.on('window-all-closed', () => app.quit());