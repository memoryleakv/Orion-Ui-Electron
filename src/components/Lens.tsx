import { useLayoutEffect, useRef } from 'react';

// Liquid glass. Chromium can run an SVG filter on whatever is behind an element, so each piece of
// glass draws a displacement map of its own rounded rectangle and bends the backdrop along the rim.
const NS = 'http://www.w3.org/2000/svg';
const defs = document.body.appendChild(document.createElementNS(NS, 'svg'));
defs.setAttribute('width', '0');
defs.setAttribute('height', '0');
defs.setAttribute('aria-hidden', 'true');
defs.style.position = 'absolute';
let serial = 0;

/** Red and green hold the x and y offset at each pixel, 128 meaning "straight through". */
function drawMap(w: number, h: number, radius: number, depth: number) {
  // Large panels are drawn at half size. The map is smooth, so stretching it does not show.
  const q = w * h > 90_000 ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * q);
  canvas.height = Math.ceil(h * q);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const r = Math.min(radius, w / 2, h / 2);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const dx = (x + 0.5) / q - w / 2;
      const dy = (y + 0.5) / q - h / 2;
      const qx = Math.abs(dx) - (w / 2 - r);
      const qy = Math.abs(dy) - (h / 2 - r);
      const corner = qx > 0 && qy > 0;
      const len = corner ? Math.hypot(qx, qy) : Math.max(qx, qy);
      const t = Math.min(1, Math.max(0, 1 - (r - len) / depth));
      // The profile of a round bevel: flat in the middle, steep at the very edge.
      const bend = 1 - Math.sqrt(1 - t * t);
      const nx = corner ? qx / len : qx > qy ? 1 : 0;
      const ny = corner ? qy / len : qx > qy ? 0 : 1;
      const i = (y * canvas.width + x) * 4;
      image.data[i] = 128 - Math.sign(dx) * nx * bend * 127;
      image.data[i + 1] = 128 - Math.sign(dy) * ny * bend * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const displace = (scale: number) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>`;
// Glass bends blue more than red. Bending each channel by its own amount gives the colored fringe.
const FRINGE = [
  { name: 'r', bend: 0.8, keep: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'g', bend: 0.9, keep: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'b', bend: 1, keep: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
];

interface Glass { blur: number; depth: number; bend: number; fringe?: boolean }

/** Turns an element's backdrop into glass and keeps it fitted. Returns a cleanup. */
function applyGlass(el: HTMLElement, { blur, depth, bend, fringe = true }: Glass) {
  const filter = defs.appendChild(document.createElementNS(NS, 'filter'));
  filter.setAttribute('filterUnits', 'userSpaceOnUse');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  let size = '';
  const fit = () => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (!w || !h || size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h })) filter.setAttribute(k, String(v));
    filter.innerHTML =
      `<feImage href="${drawMap(w, h, radius, Math.min(depth, h / 2))}" x="0" y="0" width="${w}" height="${h}" result="map" preserveAspectRatio="none"/>` +
      (fringe
        ? FRINGE.map((c) => `${displace(bend * c.bend)}<feColorMatrix values="${c.keep}" result="${c.name}"/>`).join('') +
          '<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>'
        : displace(bend));
    // A new id each time, because Chromium caches backdrop filters by reference.
    filter.id = `lens-${++serial}`;
    el.style.backdropFilter = `${blur ? `blur(${blur}px) ` : ''}url(#${filter.id}) saturate(1.35)`;
  };
  fit();
  let timer = 0;
  const watch = new ResizeObserver(() => {
    // Small glass refits at once; a panel being dragged waits until it settles.
    clearTimeout(timer);
    if (fringe) fit();
    else timer = window.setTimeout(fit, 90);
  });
  watch.observe(el);
  return () => {
    clearTimeout(timer);
    watch.disconnect();
    filter.remove();
    el.style.backdropFilter = '';
  };
}

/** Drop inside any positioned element with `isolation: isolate`; it fills it from behind. */
export function Lens({ blur = 2, depth = 16, bend = 70 }: Partial<Glass>) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => applyGlass(ref.current!, { blur, depth, bend }), [blur, depth, bend]);
  return <i ref={ref} className="lens" aria-hidden />;
}

/** Turns every panel that matches into glass, also ones that show up later. Returns a cleanup. */
export function glassPanels(selector: string) {
  const live = new Map<HTMLElement, () => void>();
  let queued = 0;
  const scan = () => {
    queued = 0;
    for (const [el, off] of live) {
      if (el.isConnected) continue;
      off();
      live.delete(el);
    }
    for (const el of document.querySelectorAll<HTMLElement>(selector))
      if (!live.has(el)) live.set(el, applyGlass(el, { blur: 9, depth: 20, bend: 70, fringe: false }));
  };
  scan();
  // Monaco rewrites its own DOM on every key press, which never adds a panel.
  const seen = new MutationObserver((records) => {
    if (!queued && records.some((r) => !(r.target as Element).closest('.monaco'))) queued = requestAnimationFrame(scan);
  });
  seen.observe(document.getElementById('root')!, { childList: true, subtree: true });
  return () => {
    cancelAnimationFrame(queued);
    seen.disconnect();
    live.forEach((off) => off());
  };
}
