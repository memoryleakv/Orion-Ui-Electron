// Discord Rich Presence over Discord's local named pipe. No dependency, no network, no secret:
// the application ID is public and is all Discord needs for this.
import { randomUUID } from 'node:crypto';
import { connect, type Socket } from 'node:net';

const APPLICATION_ID = '1587621024369999956';
const RETRY_MS = 20_000;
const enum Op { Handshake, Frame, Close, Ping, Pong }

export interface Presence {
  details: string;
  state?: string;
  since: number;
}

let socket: Socket | null = null;
let ready = false;
let opening = false;
let wanted: Presence | null = null;
let retry: NodeJS.Timeout | undefined;

function send(to: Socket, op: Op, body: unknown) {
  const json = Buffer.from(JSON.stringify(body));
  const head = Buffer.alloc(8);
  head.writeUInt32LE(op, 0);
  head.writeUInt32LE(json.length, 4);
  to.write(Buffer.concat([head, json]));
}

// Discord rejects text outside 2 to 128 characters.
const fit = (text?: string) => (text && text.trim().length >= 2 ? text.trim().slice(0, 128) : undefined);

function publish() {
  if (!socket || !ready) return;
  send(socket, Op.Frame, {
    cmd: 'SET_ACTIVITY',
    nonce: randomUUID(),
    args: {
      pid: process.pid,
      activity: wanted && {
        details: fit(wanted.details),
        state: fit(wanted.state),
        timestamps: { start: wanted.since },
        // Shows once an image named "orion" is uploaded under Rich Presence, Art Assets.
        assets: { large_image: 'orion', large_text: 'Orion' },
      },
    },
  });
}

/** Discord listens on the first free pipe of ten. */
const openPipe = (n = 0): Promise<Socket | null> =>
  new Promise((resolve) => {
    if (n > 9) return resolve(null);
    const pipe = connect(`\\\\?\\pipe\\discord-ipc-${n}`);
    pipe.once('connect', () => {
      pipe.removeAllListeners('error');
      resolve(pipe);
    });
    pipe.once('error', () => resolve(openPipe(n + 1)));
  });

function retryLater() {
  clearTimeout(retry);
  if (wanted) retry = setTimeout(open, RETRY_MS);
}

async function open() {
  if (socket || opening) return;
  opening = true;
  const pipe = await openPipe();
  opening = false;
  // Discord is not running, or presence was turned off while connecting.
  if (!pipe) return retryLater();
  if (!wanted) return pipe.destroy();

  socket = pipe;
  let pending = Buffer.alloc(0);
  pipe.on('error', () => pipe.destroy());
  pipe.on('close', () => {
    socket = null;
    ready = false;
    retryLater();
  });
  pipe.on('data', (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= 8) {
      const size = pending.readUInt32LE(4);
      if (pending.length < 8 + size) return;
      const op = pending.readUInt32LE(0);
      const text = pending.toString('utf8', 8, 8 + size);
      pending = pending.subarray(8 + size);
      if (op === Op.Close) {
        console.warn('Discord closed the connection:', text);
        return pipe.destroy();
      }
      const body = JSON.parse(text);
      if (op === Op.Ping) send(pipe, Op.Pong, body);
      else if (body.evt === 'READY') {
        ready = true;
        publish();
      } else if (body.evt === 'ERROR') console.warn('Discord:', body.data?.message);
    }
  });
  send(pipe, Op.Handshake, { v: 1, client_id: APPLICATION_ID });
}

/** Pass null to clear the status. */
export function setPresence(next: Presence | null) {
  wanted = next;
  if (socket) publish();
  else if (next) open();
}
