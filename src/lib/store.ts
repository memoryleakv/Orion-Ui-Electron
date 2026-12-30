import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { cleanName, fileName, message, sleep, uid } from './format';
import { host, type Blocker, type ClientState, type Game, type Gate, type Gates, type RobloxUser, type Versions } from './host';
import { sampleActivity, sampleFiles, sampleRecents } from './sample';
import type { Theme } from './themes';

export type Page = 'home' | 'editor' | 'scripts' | 'accounts' | 'settings';
export type Folder = 'workspace' | 'autoexec';
export type Level = 'output' | 'info' | 'warn' | 'error';

export interface ScriptFile { id: string; name: string; folder: Folder; content: string }
export interface Recent { universeId: number; placeId: number; name: string; at: number; files: string[] }
export interface Activity { at: number; kind: 'join' | 'run' | 'save'; text: string }
export interface Account extends RobloxUser { addedAt: number }
export interface LogLine { id: string; at: number; level: Level; text: string }
export interface LaunchTarget { placeId?: number; universeId?: number; name?: string }
/** An attached client. The name follows once Roblox has told us which game it is. */
export interface Client extends ClientState { universeId?: number; name?: string; ready: boolean }

export const DEFAULT_SETTINGS = {
  // General
  startPage: 'home' as Page,
  confirmClose: true,
  discord: true,
  discordGame: true,
  // Editor
  fontSize: 13,
  lineSpacing: 'Normal',
  whitespace: 'None',
  autocomplete: true,
  lineNumbers: true,
  minimap: false,
  lineHighlight: true,
  indentGuides: true,
  bracketColors: true,
  wordWrap: false,
  // Execution
  clearOnRun: false,
  confirmDetach: true,
  // Console
  timestamps: true,
  autoScroll: true,
  history: 1000,
  clearOnAttach: true,
  // Appearance
  theme: 'orion',
  accent: 'theme',
  coverArt: true,
  glass: true,
  motion: true,
  customThemes: [] as Theme[],
  /** 'none', 'image' or the id of a built-in one. */
  wallpaper: 'none',
  /** Changes with every new image, so the old one is not shown from cache. */
  wallpaperAt: 0,
  wallpaperDim: 30,
  wallpaperBlur: 0,
  backdrop: 'none',
  // Joining
  sameServer: true,
};
export type Settings = typeof DEFAULT_SETTINGS;

interface Saved {
  settings: Settings;
  files: ScriptFile[];
  tabs: string[];
  activeTab: string | null;
  recents: Recent[];
  activity: Activity[];
  accounts: Account[];
  savedScripts: string[];
  /** Kept between starts, so covers are there right away. */
  games: Record<number, Game>;
}
interface Live {
  page: Page;
  settingsSection: string;
  hubQuery: { text: string; placeId?: number; name?: string };
  client: Client | null;
  /** A client that was let go on purpose, so it is not picked up again by itself. */
  detached: number | null;
  launch: { target: LaunchTarget; steps: string[]; step: number; error?: string; blocked?: Blocker } | null;
  confirm: { title: string; body: string; action: string; run: () => void } | null;
  palette: boolean;
  log: LogLine[];
  toasts: { id: string; text: string; tone: 'ok' | 'error' }[];
  /** Covers behind Home that have finished loading, the current one last. */
  heroArt: string[];
  versions: Versions | null;
  gates: Gates | null;
}
export type State = Saved & Live;

const firstRun: Saved = {
  settings: DEFAULT_SETTINGS,
  files: sampleFiles,
  tabs: ['welcome', 'fps'],
  activeTab: 'welcome',
  recents: sampleRecents,
  activity: sampleActivity,
  accounts: [],
  savedScripts: [],
  games: {},
};

// Saving is held back until things go quiet, so typing never waits for the disk.
let unsaved: (() => void) | null = null;
let saveTimer = 0;
const save = () => {
  clearTimeout(saveTimer);
  unsaved?.();
  unsaved = null;
};
const storage: PersistStorage<Saved> = {
  getItem: (name) => JSON.parse(localStorage.getItem(name) ?? 'null'),
  setItem: (name, value) => {
    unsaved = () => localStorage.setItem(name, JSON.stringify(value));
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(save, 600);
  },
  removeItem: (name) => localStorage.removeItem(name),
};
addEventListener('pagehide', () => {
  flushDraft();
  save();
});

export const useStore = create<State>()(
  persist(
    (): State => ({
      ...firstRun,
      page: 'home',
      settingsSection: 'general',
      hubQuery: { text: '' },
      client: null,
      detached: null,
      launch: null,
      confirm: null,
      palette: false,
      log: [{ id: uid(), at: Date.now(), level: 'info', text: 'Orion is ready.' }],
      toasts: [],
      heroArt: [],
      versions: null,
      gates: null,
    }),
    {
      name: 'orion-ui',
      version: 1,
      storage,
      partialize: ({ settings, files, tabs, activeTab, recents, activity, accounts, savedScripts, games }): Saved => ({
        settings, files, tabs, activeTab, recents, activity, accounts, savedScripts, games,
      }),
      merge: (saved, initial) => {
        const s = (saved ?? {}) as Partial<Saved>;
        const settings = { ...DEFAULT_SETTINGS, ...s.settings };
        return { ...initial, ...s, settings, page: settings.startPage };
      },
    },
  ),
);

const set = useStore.setState;
const get = useStore.getState;

// ---- Navigation and feedback -----------------------------------------------
export const go = (page: Page) => set({ page });
export const openSettings = (settingsSection: string) => set({ page: 'settings', settingsSection });
export const findScripts = (hubQuery: State['hubQuery']) => set({ page: 'scripts', hubQuery });
export const change = (patch: Partial<Settings>) => set((s) => ({ settings: { ...s.settings, ...patch } }));

export const hasScene = (s: Settings) => s.wallpaper !== 'none' || s.backdrop !== 'none';

export function toast(text: string, tone: 'ok' | 'error' = 'ok') {
  const id = uid();
  set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3600);
}
export const fail = (e: unknown) => toast(message(e), 'error');
export const copy = (text: string, what: string) =>
  navigator.clipboard.writeText(text).then(() => toast(`${what} copied`), fail);
export const openUrl = (url: string) => host.openUrl(url).catch(fail);

const printAll = (lines: { level: Level; text: string }[]) =>
  set((s) => ({ log: [...s.log, ...lines.map((l) => ({ id: uid(), at: Date.now(), ...l }))].slice(-s.settings.history) }));
export const print = (level: Level, text: string) => printAll([{ level, text }]);
const track = (kind: Activity['kind'], text: string) =>
  set((s) => ({ activity: [{ at: Date.now(), kind, text }, ...s.activity].slice(0, 300) }));

// ---- Files and tabs --------------------------------------------------------
export function openTab(id: string) {
  set((s) => ({ page: 'editor', activeTab: id, tabs: s.tabs.includes(id) ? s.tabs : [...s.tabs, id] }));
}
export function closeTab(id: string) {
  set((s) => {
    const i = s.tabs.indexOf(id);
    const tabs = s.tabs.filter((t) => t !== id);
    return { tabs, activeTab: s.activeTab === id ? (tabs[Math.min(i, tabs.length - 1)] ?? null) : s.activeTab };
  });
}
const freeName = (name: string, folder: Folder, except?: string) => {
  const taken = new Set(get().files.filter((f) => f.folder === folder && f.id !== except).map((f) => f.name.toLowerCase()));
  const [, base, ext] = /^(.*?)(\.[^.]*)?$/.exec(name)!;
  let next = name;
  for (let n = 2; taken.has(next.toLowerCase()); n++) next = `${base} ${n}${ext ?? ''}`;
  return next;
};
export function addFile(name: string, content: string, folder: Folder = 'workspace') {
  const file: ScriptFile = { id: uid(), name: freeName(fileName(name), folder), folder, content };
  set((s) => ({ files: [...s.files, file] }));
  return file;
}
export const newScript = (folder: Folder = 'workspace') => openTab(addFile('Untitled.lua', '', folder).id);

// The editor owns the text while someone types and hands it over once they pause.
let draft: { id: string; read: () => string } | null = null;
let draftTimer = 0;
export function draftFile(id: string, read: () => string) {
  if (draft && draft.id !== id) flushDraft();
  draft = { id, read };
  clearTimeout(draftTimer);
  draftTimer = window.setTimeout(flushDraft, 350);
}
export function flushDraft() {
  clearTimeout(draftTimer);
  if (!draft) return;
  const { id, read } = draft;
  draft = null;
  const content = read();
  set((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, content } : f)) }));
}
/** The open script with everything typed so far. */
export function openFile() {
  flushDraft();
  return get().files.find((f) => f.id === get().activeTab);
}
export const moveTab = (id: string, to: number) =>
  set((s) => ({ tabs: s.tabs.filter((t) => t !== id).toSpliced(to, 0, id) }));
export const renameFile = (id: string, name: string) =>
  set((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, name: freeName(fileName(name), f.folder, id) } : f)) }));
export const moveFile = (id: string, folder: Folder) =>
  set((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, folder, name: freeName(f.name, folder, id) } : f)) }));

export function deleteFile(id: string) {
  const file = get().files.find((f) => f.id === id);
  if (!file) return;
  set({
    confirm: {
      title: `Delete ${file.name}?`,
      body: 'The script is removed from Orion. You cannot undo this.',
      action: 'Delete',
      run: () => {
        closeTab(id);
        set((s) => ({
          files: s.files.filter((f) => f.id !== id),
          recents: s.recents.map((r) => ({ ...r, files: r.files.filter((f) => f !== id) })),
        }));
      },
    },
  });
}
export const importFile = () =>
  host.openFile().then((f) => f && openTab(addFile(f.name, f.content).id)).catch(fail);
export function exportFile(file: ScriptFile) {
  return host.saveFile(file.name, file.content).then((name) => {
    if (!name) return;
    track('save', name);
    toast(`Saved ${name}`);
  }).catch(fail);
}

// ---- Client ----------------------------------------------------------------
let launching: AbortController | null = null;
/** Console lines up to this one are already shown. */
let seen = 0;

function attach(state: ClientState) {
  if (get().client?.pid === state.pid) return;
  seen = 0;
  if (get().settings.clearOnAttach) set({ log: [] });
  set({ client: { pid: state.pid, placeId: 0, jobId: '', ready: false }, detached: null });
  print('info', 'Attached to Roblox.');
  moved(state);
}

/** The client went to another game or server, or back to Roblox's home screen. */
async function moved({ pid, placeId, jobId }: ClientState) {
  const before = get().client;
  if (before?.pid !== pid || (before.placeId === placeId && before.jobId === jobId)) return;
  seen = 0;
  set({ client: { pid, placeId, jobId, ready: false } });
  if (!placeId) return print('info', 'Roblox is on its home screen.');

  const recent = get().recents.find((r) => r.placeId === placeId);
  let game = recent && { universeId: recent.universeId, placeId, name: recent.name };
  if (!game) {
    const universeId = await host.universeOf(placeId).catch(() => null);
    if (universeId) await loadGames([universeId]);
    const found = universeId ? get().games[universeId] : undefined;
    if (found) game = { universeId: found.universeId, placeId: found.placeId, name: cleanName(found.name) };
  }
  const now = get().client;
  if (now?.pid !== pid || now.placeId !== placeId || now.jobId !== jobId) return;
  print('info', `Joined ${game?.name ?? `place ${placeId}`}.`);
  if (!game) return;
  const { universeId, name } = game;
  const known = get().recents.find((r) => r.universeId === universeId);
  set((s) => ({
    client: { ...now, ...s.client, universeId, name },
    recents: [{ ...game, at: Date.now(), files: known?.files ?? [] }, ...s.recents.filter((r) => r !== known)].slice(0, 12),
  }));
  track('join', name);
}

const levelOf = (type: string): Level =>
  /error/i.test(type) ? 'error' : /warn/i.test(type) ? 'warn' : /info/i.test(type) ? 'info' : 'output';

/** Keeps up with the attached client, or looks for one. Returns a cleanup. */
export function watchClient() {
  let stop = false;
  let misses = 0;
  const look = async () => {
    const { client, launch, detached } = get();
    if (!client) {
      if (launch) return;
      const found = await host.findClient({ skip: detached ? [detached] : [] });
      // One on its home screen is usually just the copy Roblox leaves in the tray.
      if (found?.placeId && !get().client && !get().launch && found.pid !== get().detached) attach(found);
      return;
    }
    const { pid } = client;
    // A busy client can miss an answer, so only a few in a row count as gone.
    const answer = await host.pollClient(pid, seen).catch(() => undefined);
    if (get().client?.pid !== pid) return;
    if (answer === undefined && ++misses < 8) return;
    misses = 0;
    if (!answer) {
      set({ client: null });
      return print('info', answer === null ? 'Roblox was closed.' : 'Roblox stopped answering.');
    }
    const { state } = answer;
    if (state.placeId !== client.placeId || state.jobId !== client.jobId) return void moved(state);
    seen = answer.latest;
    if (answer.entries.length) printAll(answer.entries.map((e) => ({ level: levelOf(e.type), text: e.text })));
    if (!answer.ready || get().client?.ready) return;
    set((s) => ({ client: s.client && { ...s.client, ready: true } }));
    if (get().gates?.autoexec !== false)
      for (const f of get().files.filter((x) => x.folder === 'autoexec' && x.content.trim())) await run(f.name, f.content, f.id);
  };
  (async () => {
    while (!stop) {
      await look().catch(() => {});
      await sleep(get().client || get().launch ? 700 : 3000);
    }
  })();
  return () => {
    stop = true;
  };
}

export async function launch(target: LaunchTarget = {}, close: number[] = []) {
  if (get().launch) return;
  flushDraft();
  const { signal } = (launching = new AbortController());
  const steps = ['Starting Roblox', 'Connecting to the module', ...(target.placeId ? ['Joining the game'] : [])];
  // The dialog can be put away while Roblox is still joining.
  const at = (step: number) => set((s) => (s.launch?.target === target ? { launch: { target, steps, step } } : {}));
  set({ launch: { target, steps, step: 0 } });
  let started = 0;
  try {
    const { client, settings } = get();
    const again = !!client?.universeId && client.universeId === target.universeId;
    const start = await host.launchClient({
      close,
      placeId: target.placeId,
      jobId: again && settings.sameServer ? client.jobId : undefined,
      replace: target.placeId ? client?.pid : undefined,
    });
    if (start.blocked) {
      const { blocked } = start;
      return set((s) => (s.launch?.target === target ? { launch: { target, steps, step: 0, blocked } } : {}));
    }
    const { pid, at: since } = start;
    started = pid;
    signal.throwIfAborted();
    at(1);

    let found: ClientState | null = null;
    let gone = 0;
    for (const end = Date.now() + 45_000; !found; ) {
      await sleep(400, signal);
      found = await host.findClient({ after: since });
      if (found) break;
      if (!(await host.clientRunning(pid)) && ++gone > 15) {
        // Roblox can hand over to a client that was already open.
        found = await host.findClient({});
        if (!found) throw new Error('Roblox closed before the Orion module connected. Check that your antivirus did not remove Module.dll.');
      } else if (Date.now() > end) throw new Error('Roblox is open, but the Orion module did not connect. Check that your antivirus did not remove Module.dll.');
    }
    signal.throwIfAborted();
    const { pid: attached } = found;
    attach(found);
    at(2);

    if (target.placeId) {
      for (const end = Date.now() + 120_000; !get().client?.ready; await sleep(300, signal)) {
        if (get().client?.pid !== attached) throw new Error('Roblox closed before it joined the game.');
        if (Date.now() > end) throw new Error('Roblox is open but has not joined the game. If it asks you to sign in, do that and join again.');
      }
      at(3);
    }
  } catch (e) {
    if (signal.aborted) {
      if (started) host.closeClient(started).catch(() => {});
      return set({ launch: null });
    }
    set((s) => (s.launch?.target === target ? { launch: { target, steps, step: s.launch.step, error: message(e) } } : {}));
  }
}
export const launchReady = (l: State['launch']) => !!l && l.step >= l.steps.length;
export const cancelLaunch = () => launching?.abort();
export const closeLaunch = () => set({ launch: null });

export function detach() {
  const run = () => {
    set((s) => ({ detached: s.client?.pid ?? null, client: null }));
    print('info', 'Detached. Roblox stays open.');
  };
  if (!get().settings.confirmDetach) return run();
  set({ confirm: { title: 'Detach from Roblox?', body: 'Roblox stays open, and scripts that already ran keep going. Orion just stops talking to it.', action: 'Detach', run } });
}
/** Goes back to a client that was detached. */
export const reattach = () =>
  host.findClient({}).then((found) => {
    if (found) return attach(found);
    set({ detached: null });
    toast('Roblox is not open anymore', 'error');
  }).catch(fail);

export async function run(name: string, source: string, fileId?: string) {
  const { client, settings } = get();
  const blocked = !client ? 'Launch Roblox first' : !client.placeId ? 'Join a game first' : !client.ready ? 'The game is still loading' : null;
  if (!client || blocked) {
    print('warn', `${name} did not run. ${blocked}.`);
    return toast(blocked!, 'error');
  }
  if (!source.trim()) return toast(`${name} is empty`, 'error');
  if (settings.clearOnRun) set({ log: [] });
  try {
    await host.execute(client.pid, source);
  } catch (e) {
    print('error', `${name} did not run. ${message(e)}`);
    return fail(e);
  }
  print('info', `${name} sent to Roblox.`);
  track('run', name);
  if (fileId && client.universeId)
    set((s) => ({
      recents: s.recents.map((r) => (r.universeId === client.universeId ? { ...r, files: [fileId, ...r.files.filter((f) => f !== fileId)].slice(0, 6) } : r)),
    }));
}

// ---- Games -----------------------------------------------------------------
const asked = new Set<number>();
/** Refreshes each game once per start. Without a connection the last known cover stays. */
export async function loadGames(ids: number[]) {
  const wanted = ids.filter((id) => !asked.has(id));
  if (!wanted.length) return;
  wanted.forEach((id) => asked.add(id));
  const games = await host.games(wanted).catch(() => {
    wanted.forEach((id) => asked.delete(id));
    return [];
  });
  if (!games.length) return;
  set((s) => ({ games: { ...s.games, ...Object.fromEntries(games.map((g) => [g.universeId, g])) } }));
}

/** The live Roblox version and the newest Module and Emulator. Keeps the last answer when offline. */
export const loadVersions = () => host.versions().then((versions) => set({ versions }), () => {});

// ---- Module switches -------------------------------------------------------
export const loadGates = () => host.gates().then((gates) => set({ gates }), () => {});
export function setGate(gate: Gate, on: boolean) {
  const flip = (value: boolean) => set((s) => ({ gates: s.gates && { ...s.gates, [gate]: value } }));
  flip(on);
  host.setGate(gate, on).catch((e) => {
    flip(!on);
    fail(e);
  });
}
export const pickWallpaper = () =>
  host.pickWallpaper().then((picked) => picked && change({ wallpaper: 'image', wallpaperAt: Date.now() })).catch(fail);
