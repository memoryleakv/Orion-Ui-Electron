// Everything the UI asks of the desktop shell goes through here.
type Reply<T> = { ok: true; value: T } | { ok: false; error: string };

declare global {
  interface Window {
    orion?: {
      invoke(channel: string, payload?: unknown): Promise<Reply<unknown>>;
      onWindowState(cb: (maximized: boolean) => void): () => void;
      onInstallProgress(cb: (received: number[]) => void): () => void;
    };
  }
}

async function call<T>(channel: string, payload?: unknown): Promise<T> {
  if (!window.orion) throw new Error('This needs the Orion desktop window');
  const res = (await window.orion.invoke(channel, payload)) as Reply<T>;
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

export interface Game {
  universeId: number;
  placeId: number;
  name: string;
  creator: string;
  playing: number;
  cover: string;
}
export interface RobloxUser {
  id: number;
  name: string;
  displayName: string;
  avatar: string;
}

export interface InstallFile { name: string; size: number; sha256: string; url: string }
/** `client` is the folder name of the Roblox copy, empty while there is none. */
export interface Installed { module: string; emulator: string; client: string; files: Record<string, string> }
export interface Versions {
  /** The live Windows client, from WEAO. */
  roblox: { version: string; hash: string; at: number } | null;
  modules: { version: string; at: number; url: string; changes: string[] }[];
  module: string | null;
  emulator: { tag: string; roblox: string; url: string } | null;
  /** The Roblox build the emulator is made for. */
  client: { hash: string; version: string } | null;
  /** Everything the installer fetches, Roblox first. */
  files: InstallFile[];
  installed: Installed | null;
}

/** `placeId` is 0 while Roblox shows its own home screen. */
export interface ClientState { pid: number; placeId: number; jobId: string }
/** Another Roblox that has to close before a new one can connect. */
export interface Blocker { pid: number; inGame: boolean }
export interface ConsoleEntry { type: string; text: string }

export type Gate = 'oth' | 'raknet' | 'net' | 'autoexec' | 'internal-ui' | 'fps-overlay' | 'mcp' | 'logs' | 'auto-update';
export type Gates = Record<Gate, boolean>;

export const host = {
  minimize: () => call<void>('window:minimize'),
  maximize: () => call<void>('window:maximize'),
  close: () => call<void>('window:close'),
  showWindow: (kind: 'setup' | 'app') => call<void>('window:switch', kind),
  versions: () => call<Versions>('versions'),
  install: () => call<void>('install:start'),
  cancelInstall: () => call<void>('install:cancel'),
  /** Bytes received per file, in the order of Versions.files. */
  onInstallProgress: (cb: (received: number[]) => void) => window.orion?.onInstallProgress(cb) ?? (() => {}),
  /** The module's own switches, stored as marker files it reads. */
  gates: () => call<Gates>('gates:get'),
  setGate: (gate: Gate, on: boolean) => call<void>('gates:set', { gate, on }),
  /** Starts Orion's Roblox copy. `replace` is closed first if it is Orion's, `close` in any case. */
  launchClient: (p: { placeId?: number; jobId?: string; replace?: number; close?: number[] }) =>
    call<{ pid: number; at: number; blocked?: undefined } | { blocked: Blocker }>('client:launch', p),
  /** The newest client with a working module. */
  findClient: (p: { after?: number; skip?: number[] }) => call<ClientState | null>('client:find', p),
  clientRunning: (pid: number) => call<boolean>('client:running', pid),
  /** Only closes a client Orion started. */
  closeClient: (pid: number) => call<void>('client:close', pid),
  /** null once the client is gone. `ready` means scripts can run. */
  pollClient: (pid: number, since: number) =>
    call<{ state: ClientState; ready: boolean; entries: ConsoleEntry[]; latest: number } | null>('client:poll', { pid, since }),
  execute: (pid: number, source: string) => call<void>('client:execute', { pid, source }),
  /** Resolves to false when the dialog was closed. */
  pickWallpaper: () => call<boolean>('wallpaper:pick'),
  onWindowState: (cb: (maximized: boolean) => void) => window.orion?.onWindowState(cb) ?? (() => {}),
  openUrl: (url: string) => call<void>('browser:open', url),
  /** What Discord shows on the profile. null clears it. */
  setPresence: (p: { details: string; state?: string; since: number } | null) => call<void>('discord:presence', p),
  openFile: () => call<{ name: string; content: string } | null>('file:open'),
  saveFile: (name: string, content: string) => call<string | null>('file:save', { name, content }),
  fetchScripts: (query: string, params: Record<string, string>) =>
    call<{ totalPages: number; scripts: any[] }>('scripts:fetch', { query, params }),
  games: (universeIds: number[]) => call<Game[]>('roblox:games', universeIds),
  universeOf: (placeId: number) => call<number | null>('roblox:universe', placeId),
  user: (name: string) => call<RobloxUser | null>('roblox:user', name),
};