import { app, net } from 'electron';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { copyFile, cp, open, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { InstallFile, Installed, Versions } from '../src/lib/host';

const MODULE_REPO = 'operagxnoww/Module';
const EMULATOR_REPO = 'Orion-Executor/Emulator';
const folder = () => join(app.getPath('userData'), 'bin');
const manifest = () => join(folder(), 'installed.json');
// Orion's own copy of Roblox. The normal install in %LOCALAPPDATA%\Roblox is never touched.
export const clients = () => join(process.env.LOCALAPPDATA ?? app.getPath('userData'), 'Orion', 'Roblox', 'Versions');
const CDN = 'https://setup.rbxcdn.com';

// Where Roblox expects each package. Anything not listed belongs in the top folder.
const PLACES: Record<string, string> = {
  'shaders.zip': 'shaders',
  'ssl.zip': 'ssl',
  'WebView2RuntimeInstaller.zip': 'WebView2RuntimeInstaller',
  'content-avatar.zip': 'content/avatar',
  'content-configs.zip': 'content/configs',
  'content-fonts.zip': 'content/fonts',
  'content-models.zip': 'content/models',
  'content-sky.zip': 'content/sky',
  'content-sounds.zip': 'content/sounds',
  'content-textures2.zip': 'content/textures',
  'content-textures3.zip': 'PlatformContent/pc/textures',
  'content-terrain.zip': 'PlatformContent/pc/terrain',
  'content-platform-fonts.zip': 'PlatformContent/pc/fonts',
  'content-platform-dictionaries.zip': 'PlatformContent/pc/shared_compression_dictionaries',
  'extracontent-places.zip': 'ExtraContent/places',
  'extracontent-luapackages.zip': 'ExtraContent/LuaPackages',
  'extracontent-translations.zip': 'ExtraContent/translations',
  'extracontent-models.zip': 'ExtraContent/models',
  'extracontent-textures.zip': 'ExtraContent/textures',
};
const APP_SETTINGS = `<?xml version="1.0" encoding="UTF-8"?>
<Settings>
	<ContentFolder>content</ContentFolder>
	<BaseUrl>http://www.roblox.com</BaseUrl>
</Settings>
`;

export async function json(url: string, init?: RequestInit) {
  const res = await net.fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.json() as Promise<any>;
}

/** What is on this PC, or null when a file is missing. */
export function installed(): Installed | null {
  try {
    const state = JSON.parse(readFileSync(manifest(), 'utf8')) as Installed;
    if (!Object.keys(state.files).every((name) => existsSync(join(folder(), name)))) return null;
    const ready = !!state.client && ['RobloxPlayerBeta.exe', ...Object.keys(state.files)].every((name) => existsSync(join(clients(), state.client, name)));
    return { ...state, client: ready ? state.client : '' };
  } catch {
    return null;
  }
}

/** Release notes as short lines, without the commit hashes. */
function changes(body: string): string[] {
  const list = body.split('\n').filter((l) => /^\s*[-*]\s+\S/.test(l));
  const lines = list.length ? list : body.split('\n').filter((l) => l.trim() && !l.startsWith('#')).slice(0, 1);
  return lines
    .map((l) => l.replace(/^\s*[-*]\s+/, '').replace(/\s*\(`[0-9a-f]+`\)\s*$/, '').replace(/^v?[\d.]+(:\s*|\s*$)/, '').replace(/[*`]/g, '').trim())
    .filter(Boolean);
}

function pick(release: any, name: string): InstallFile | null {
  const asset = release?.assets.find((a: any) => a.name === name);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1];
  return asset && sha256 ? { name, size: asset.size, sha256, url: asset.browser_download_url } : null;
}

interface Package { name: string; md5: string; size: number }
/** Roblox's own list: a header line, then name, MD5, packed size and unpacked size for each file. */
async function packages(hash: string): Promise<Package[]> {
  const res = await net.fetch(`${CDN}/${hash}-rbxPkgManifest.txt`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Roblox answered ${res.status}`);
  const lines = (await res.text()).split(/\r?\n/).slice(1);
  const list: Package[] = [];
  for (let i = 0; i + 3 < lines.length; i += 4) list.push({ name: lines[i], md5: lines[i + 1].toLowerCase(), size: Number(lines[i + 2]) });
  return list.filter((p) => /^[\w-]+\.zip$/.test(p.name) && /^[0-9a-f]{32}$/.test(p.md5) && p.size > 0);
}
let clientPackages: Package[] = [];

/**
 * GitHub allows 60 anonymous requests an hour for a whole network, so each answer is kept on disk:
 * for ten minutes instead of asking again, and after that for when GitHub does not answer.
 */
async function releases(repo: string): Promise<any[]> {
  const path = join(app.getPath('userData'), `releases-${repo.split('/')[1].toLowerCase()}.json`);
  let kept: { at: number; list: any[] } | null = null;
  try {
    kept = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    // Nothing kept yet.
  }
  if (kept && Math.abs(Date.now() - kept.at) < 600_000) return kept.list;
  try {
    const list = (await json(`https://api.github.com/repos/${repo}/releases?per_page=10`)).map((r: any) => ({
      tag_name: r.tag_name, name: r.name, body: r.body, published_at: r.published_at, html_url: r.html_url,
      assets: r.assets.map((a: any) => ({ name: a.name, size: a.size, digest: a.digest, browser_download_url: a.browser_download_url })),
    }));
    await writeFile(path, JSON.stringify({ at: Date.now(), list })).catch(() => {});
    return list;
  } catch {
    return kept?.list ?? [];
  }
}

async function load(): Promise<Versions> {
  // Each source can fail on its own; the UI shows whatever did arrive.
  const [weao, modules, emulators] = await Promise.all([
    json('https://weao.xyz/api/versions/current', { headers: { 'User-Agent': 'WEAO-3PService' } }).catch(() => null),
    releases(MODULE_REPO),
    releases(EMULATOR_REPO),
  ]);
  const roblox = weao?.WindowsResponse
    ? { version: weao.WindowsResponse.version, hash: weao.Windows, at: weao.WindowsResponse.timestamp * 1000 }
    : null;
  const module = modules.find((r: any) => pick(r, 'Module.dll'));
  // The emulator is built for one exact Roblox version, so prefer the release for the live one.
  const usable = emulators.filter((r: any) => pick(r, 'RobloxPlayerBeta.dll'));
  const emulator = usable.find((r: any) => roblox && r.tag_name.includes(roblox.version)) ?? usable[0];
  const built = emulator ? (/\d+(\.\d+){3}/.exec(emulator.tag_name)?.[0] ?? '') : '';
  const hash = /version-[0-9a-f]{16}/.exec(`${emulator?.name} ${emulator?.body}`)?.[0] ?? (roblox?.version === built ? roblox?.hash : undefined);
  clientPackages = hash ? await packages(hash).catch(() => []) : [];
  const client: InstallFile | null = clientPackages.length
    ? { name: 'Roblox', size: clientPackages.reduce((n, p) => n + p.size, 0), sha256: '', url: '' }
    : null;
  return {
    roblox,
    client: client && hash ? { hash, version: built } : null,
    modules: modules.slice(0, 6).map((r: any) => ({
      version: r.tag_name.replace(/^v/, ''), at: Date.parse(r.published_at), url: r.html_url, changes: changes(r.body ?? ''),
    })),
    emulator: emulator ? { tag: emulator.tag_name, roblox: built, url: emulator.html_url } : null,
    module: module?.tag_name.replace(/^v/, '') ?? null,
    files: [client, pick(module, 'Module.dll'), pick(emulator, 'RobloxPlayerBeta.dll'), pick(emulator, 'emu.ini')].filter((f) => !!f),
    installed: null,
  };
}

let cache: { at: number; value: Versions } | null = null;
export async function versions(): Promise<Versions> {
  if (!cache || Date.now() - cache.at > 600_000) {
    const value = await load();
    if (value.files.length < 4 || !value.roblox) return { ...value, installed: installed() };
    cache = { at: Date.now(), value };
  }
  return { ...cache.value, installed: installed() };
}

async function download(url: string, path: string, check: { kind: 'sha256' | 'md5'; value: string }, onBytes: (n: number) => void, signal: AbortSignal) {
  const name = path.split(/[\\/]/).pop()!;
  const res = await net.fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`${new URL(url).hostname} answered ${res.status} for ${name}`);
  const hash = createHash(check.kind);
  const out = await open(`${path}.part`, 'w');
  let bytes = 0;
  try {
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      hash.update(chunk);
      await out.write(chunk);
      onBytes((bytes += chunk.length));
    }
  } finally {
    await out.close();
  }
  if (hash.digest('hex') !== check.value) throw new Error(`${name} does not match its checksum, so it was not installed`);
  await rename(`${path}.part`, path).catch(() => {
    throw new Error(`${name} is in use. Close Roblox and try again.`);
  });
}

const run = promisify(execFile);
const remove = (path: string) => rm(path, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });

/** Downloads and unpacks one Roblox build beside its final place, then moves it in. */
async function installClient(hash: string, onBytes: (n: number) => void, outer: AbortSignal) {
  const target = join(clients(), hash);
  const work = join(clients(), `.download-${hash}`);
  const stage = join(work, 'client');
  await remove(work);
  mkdirSync(stage, { recursive: true });
  const disk = await statfs(work);
  if (disk.bavail * disk.bsize < 1.5e9) throw new Error('Roblox needs 1.5 GB of free space');

  // One failure stops the other downloads too.
  const inner = new AbortController();
  const signal = AbortSignal.any([outer, inner.signal]);
  const queue = clientPackages.toSorted((a, b) => b.size - a.size);
  const got = new Map<string, number>();
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const { name, md5 } = p;
      const zip = join(work, name);
      await download(`${CDN}/${hash}-${name}`, zip, { kind: 'md5', value: md5 }, (n) => {
        got.set(name, n);
        onBytes([...got.values()].reduce((a, b) => a + b, 0));
      }, signal);
      const into = join(stage, PLACES[name] ?? '');
      mkdirSync(into, { recursive: true });
      await run(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', into], { signal, windowsHide: true });
      await rm(zip, { force: true });
    }
  };
  const workers = Array.from({ length: 4 }, worker);
  try {
    await Promise.all(workers);
    await writeFile(join(stage, 'AppSettings.xml'), APP_SETTINGS);
    if (!existsSync(join(stage, 'RobloxPlayerBeta.exe'))) throw new Error('The Roblox download is incomplete');
    if (existsSync(target)) await cp(stage, target, { recursive: true, force: true });
    else await rename(stage, target);
  } finally {
    inner.abort();
    await Promise.allSettled(workers);
    await remove(work);
  }
}

let running: AbortController | null = null;
export const cancelInstall = () => running?.abort();

/** Downloads what is missing or out of date and puts it together. Nothing is run or loaded. */
export async function install(onProgress: (received: number[]) => void) {
  const { files, module, emulator, client } = await versions();
  if (files.length < 4 || !module || !emulator || !client) throw new Error('The downloads could not be found. Check your connection and try again.');
  running?.abort();
  const { signal } = (running = new AbortController());
  mkdirSync(folder(), { recursive: true });
  const have = installed();
  const target = join(clients(), client.hash);
  const received = files.map((f) => ((f.name === 'Roblox' ? have?.client === client.hash : have?.files[f.name] === f.sha256) ? f.size : 0));
  let last = 0;
  const report = (i: number, n: number) => {
    received[i] = n;
    if (n < files[i].size && Date.now() - last < 60) return;
    last = Date.now();
    onProgress(received);
  };
  onProgress(received);
  // The small files first, so a blocked GitHub shows before the long download.
  for (const [i, file] of [...files.entries()].reverse()) {
    if (received[i] === file.size) continue;
    if (file.name === 'Roblox') {
      await installClient(client.hash, (n) => report(i, n), signal);
      continue;
    }
    const path = join(folder(), file.name);
    try {
      await download(file.url, path, { kind: 'sha256', value: file.sha256 }, (n) => report(i, n), signal);
    } finally {
      await rm(`${path}.part`, { force: true });
    }
  }
  for (const { name } of files.slice(1)) {
    const placed = join(target, name);
    // emu.ini holds settings, so one that is already there stays.
    if (name === 'emu.ini' && existsSync(placed)) continue;
    if (!existsSync(join(folder(), name))) throw new Error(`${name} was removed right after the download, most likely by your antivirus`);
    await copyFile(join(folder(), name), placed).catch(() => {
      throw new Error(`${name} is in use. Close Roblox and try again.`);
    });
  }
  const state: Installed = { module, emulator: emulator.tag, client: client.hash, files: Object.fromEntries(files.slice(1).map((f) => [f.name, f.sha256])) };
  await writeFile(manifest(), JSON.stringify(state, null, 2));
}
