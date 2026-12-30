import { app } from 'electron';
import { existsSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Gates } from '../src/lib/host';

// Orion Module looks for these empty files in %APPDATA%\Orion, which is also this app's data folder.
// "x.on" turns something on that is off by default, "x.off" the other way around.
const MARKERS: Record<keyof Gates, string> = {
  oth: 'oth.off',
  raknet: 'raknet.on',
  net: 'net.on',
  autoexec: 'autoexec.off',
  'internal-ui': 'internal-ui.off',
  'fps-overlay': 'fps-overlay.on',
  mcp: 'mcp.on',
  logs: 'logs.on',
  'auto-update': 'auto-update.on',
};
const path = (marker: string) => join(app.getPath('userData'), marker);

export const gates = () =>
  Object.fromEntries(Object.entries(MARKERS).map(([gate, m]) => [gate, existsSync(path(m)) === m.endsWith('.on')])) as Gates;

export async function setGate(gate: string, on: boolean) {
  if (!Object.hasOwn(MARKERS, gate)) throw new Error(`Unknown switch ${gate}`);
  const marker = MARKERS[gate as keyof Gates];
  if (on === marker.endsWith('.on')) await writeFile(path(marker), '');
  else await rm(path(marker), { force: true });
}
