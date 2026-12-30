// Vite dev server with hot reload, plus Electron pointed at it.
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';
import './gen-icons.mjs';
import './build-electron.mjs';

const server = await createServer();
await server.listen();
const child = spawn(electron, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, ORION_DEV_URL: server.resolvedUrls.local[0] },
});
child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});