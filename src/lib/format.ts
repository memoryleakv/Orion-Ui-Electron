export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });

export const count = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const UNITS: [number, string, string][] = [
  [31_536_000, 'y', 'year'],
  [2_592_000, 'mo', 'month'],
  [86_400, 'd', 'day'],
  [3_600, 'h', 'hour'],
  [60, 'm', 'minute'],
];
export function ago(at: number, long = false) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  for (const [size, short, word] of UNITS) {
    if (s >= size) {
      const n = Math.floor(s / size);
      return long ? `${plural(n, word)} ago` : `${n}${short} ago`;
    }
  }
  return 'just now';
}

export const DAY = 86_400_000;
export const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
export const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const clockSeconds = (t: number) => new Date(t).toLocaleTimeString('en-GB');
export const longDate = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export const uid = () => crypto.randomUUID();
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Drops the "[FREE UPDATE]" style tags games put in their names. */
export const cleanName = (name: string) => name.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() || name;

export function fileName(title: string) {
  const base = title.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'script';
  return /\.(lua|luau)$/i.test(base) ? base : `${base}.lua`;
}