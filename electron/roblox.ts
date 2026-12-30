import { app } from 'electron';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import type { Blocker, ClientState, ConsoleEntry } from '../src/lib/host';
import { clients, installed } from './updates';

// Orion Module runs a small server on 127.0.0.1 inside each client. It leaves the port and a
// one-time token in %LOCALAPPDATA%\Orion\bridge-<pid>.json. The token never leaves this process.
interface Bridge { pid: number; port: number; token: string }
const folder = () => join(process.env.LOCALAPPDATA ?? app.getPath('userData'), 'Orion');

/** Clients that answered, by process id. */
const known = new Map<number, Bridge>();
/** Files left by clients that are gone. Windows reuses process ids, so a live id proves nothing. */
const stale = new Set<string>();
/** Clients this Orion started, the only ones it may close. */
const started = new Map<number, ChildProcess>();

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

class BridgeError extends Error {}
async function ask(bridge: Bridge, method: string, params: object = {}, timeout = 4000): Promise<any> {
  const res = await fetch(`http://127.0.0.1:${bridge.port}/bridge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridge.token}` },
    body: JSON.stringify({ method, params }),
    signal: AbortSignal.timeout(timeout),
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; result?: unknown } | null;
  if (!body?.ok) throw new BridgeError(body?.error ?? `The module answered ${res.status}`);
  return body.result ?? {};
}

async function stateOf(bridge: Bridge): Promise<ClientState> {
  const { pid, self } = await ask(bridge, 'state');
  if (pid !== bridge.pid) throw new BridgeError('That is another client');
  return { pid, placeId: Number(self?.placeId) || 0, jobId: String(self?.jobId ?? '') };
}

/** Registrations whose process id is in use, newest first. */
function registered(after = 0): { at: number; key: string; bridge: Bridge }[] {
  let names: string[] = [];
  try {
    names = readdirSync(folder()).filter((n) => /^bridge-\d+\.json$/.test(n));
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    try {
      const path = join(folder(), name);
      const at = statSync(path).mtimeMs;
      const key = `${name}:${at}`;
      if (at < after || stale.has(key)) return [];
      const { pid, port, token } = JSON.parse(readFileSync(path, 'utf8'));
      if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof token !== 'string' || !token) return [];
      if (!Number.isInteger(pid)) return [];
      if (!alive(pid)) {
        stale.add(key);
        return [];
      }
      return [{ at, key, bridge: { pid, port, token } }];
    } catch {
      // Still being written, so the next look finds it.
      return [];
    }
  }).sort((a, b) => b.at - a.at);
}

/** The newest client that really answers. `after` skips the ones that were there before a launch. */
export async function findClient({ after = 0, skip = [] as number[] } = {}): Promise<ClientState | null> {
  const found = registered(after).filter((r) => !skip.includes(r.bridge.pid));
  const answers = await Promise.all(found.map(async ({ at, key, bridge }) => {
    try {
      const state = await stateOf(bridge);
      known.set(bridge.pid, bridge);
      return state;
    } catch (e) {
      const refused = e instanceof BridgeError || (e as any)?.cause?.code === 'ECONNREFUSED';
      if (refused && Date.now() - at > 60_000) stale.add(key);
      return null;
    }
  }));
  return answers.find((a) => a) ?? null;
}

const run = promisify(execFile);
/** The program behind each process id, for the ones that are Roblox. */
async function robloxPaths(pids: number[]): Promise<Map<number, string>> {
  if (!pids.length) return new Map();
  const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = `Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id)|$($_.Path)" }`;
  const { stdout } = await run(shell, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 10_000 }).catch((e) => ({ stdout: String(e.stdout ?? '') }));
  const rows = stdout.split(/\r?\n/).map((l) => /^(\d+)\|(.+)$/.exec(l.trim())).filter((m) => !!m);
  return new Map(rows.map((m) => [Number(m[1]), m[2]] as const).filter(([, path]) => basename(path).toLowerCase() === 'robloxplayerbeta.exe'));
}

async function stop(pid: number) {
  try {
    process.kill(pid);
  } catch {
    // Already gone, or the check below reports it.
  }
  for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
  if (alive(pid)) throw new Error('The other Roblox could not be closed. Close it from the tray and try again.');
}

/**
 * Every client's module uses the same port, so only the first one can be reached. Roblox also stays in the
 * tray after its window is closed. Orion's own leftovers are closed here, any other one only after asking.
 */
async function clearTheWay(replace: number | undefined, allowed: number[]): Promise<Blocker | null> {
  const open = registered().map((r) => r.bridge);
  const paths = await robloxPaths(open.map((b) => b.pid));
  for (const bridge of open) {
    const path = paths.get(bridge.pid);
    if (!path) continue;
    const { pid } = bridge;
    const ours = started.has(pid) || path.toLowerCase().startsWith((clients() + sep).toLowerCase());
    const inGame = !!(await stateOf(bridge).catch(() => null))?.placeId;
    if (!allowed.includes(pid) && !(ours && (pid === replace || !inGame))) return { pid, inGame };
    await stop(pid);
  }
  return null;
}

/** Starts Orion's own Roblox copy. Roblox signs in with the session it already has. */
export async function launchRoblox(p: { placeId?: number; jobId?: string; replace?: number; close?: number[] }): Promise<{ pid: number; at: number; blocked?: undefined } | { blocked: Blocker }> {
  const client = installed()?.client;
  if (!client) throw new Error('Roblox is not installed in Orion yet. Install it from Overview on Home.');
  const args: string[] = [];
  if (p.placeId !== undefined) {
    if (!Number.isSafeInteger(p.placeId) || p.placeId <= 0) throw new Error('That is not a place ID');
    const link = new URL('roblox://experiences/start');
    link.searchParams.set('placeId', String(p.placeId));
    if (p.jobId && /^[0-9a-f-]{36}$/i.test(p.jobId)) link.searchParams.set('gameInstanceId', p.jobId);
    args.push(link.href);
  }
  const blocked = await clearTheWay(p.replace, p.close ?? []);
  if (blocked) return { blocked };
  const at = Date.now();
  const dir = join(clients(), client);
  let child: ChildProcess;
  try {
    child = spawn(join(dir, 'RobloxPlayerBeta.exe'), args, { cwd: dir, detached: true, stdio: 'ignore' });
    await once(child, 'spawn');
  } catch (e) {
    throw new Error(`Windows could not start Roblox (${(e as NodeJS.ErrnoException).code ?? 'unknown error'}). Install it again from Overview on Home.`);
  }
  const pid = child.pid!;
  started.set(pid, child);
  child.once('exit', () => started.delete(pid));
  child.unref();
  return { pid, at };
}

export const isRunning = (pid: number) => alive(pid);
export const closeRoblox = (pid: number) => void started.get(pid)?.kill();

/** Where the client is and what its console printed since `since`. null once it is gone. */
export async function pollClient({ pid, since }: { pid: number; since: number }): Promise<{ state: ClientState; ready: boolean; entries: ConsoleEntry[]; latest: number } | null> {
  const bridge = known.get(pid);
  if (!bridge || !alive(pid)) {
    known.delete(pid);
    return null;
  }
  const state = await stateOf(bridge);
  if (!state.placeId) return { state, ready: false, entries: [], latest: since };
  try {
    const out = await ask(bridge, 'game.console', { since, limit: 200 });
    const entries = (out.entries ?? []).map((e: any): ConsoleEntry => ({ type: String(e.type ?? ''), text: String(e.text ?? '') }));
    return { state, ready: true, entries, latest: Number(out.latest_seq) || since };
  } catch (e) {
    // "Game is not loaded yet"
    if (e instanceof BridgeError) return { state, ready: false, entries: [], latest: since };
    throw e;
  }
}

export async function execute({ pid, source }: { pid: number; source: string }) {
  const bridge = known.get(pid);
  if (!bridge || !alive(pid)) throw new Error('Roblox is not open anymore');
  await ask(bridge, 'dispatch.exec', { code: source, mode: 'current' }, 30_000).catch((e) => {
    throw e instanceof BridgeError ? e : new Error('Roblox did not answer');
  });
}
