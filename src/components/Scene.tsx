import { useEffect, useRef } from 'react';
import { useStore } from '../lib/store';
import { WALLPAPERS, type SceneName } from '../lib/themes';

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
type Ink = { accent: string; text: string };
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const many = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

// Positions are fractions of the window, so a resize never needs a restart.
const SCENES: Record<Exclude<SceneName, 'none'>, (ink: Ink) => Draw> = {
  stars({ text }) {
    const stars = many(130, () => ({ x: Math.random(), y: Math.random(), r: rand(0.35, 1.05), p: rand(0, 6.3), s: rand(0.6, 1.9), drift: rand(0.0008, 0.003) }));
    let comet = { x: 0, y: 0, at: rand(2, 6) };
    return (ctx, w, h, t) => {
      ctx.fillStyle = text;
      for (const s of stars) {
        ctx.globalAlpha = 0.1 + 0.34 * (0.5 + 0.5 * Math.sin(t * s.s + s.p));
        ctx.beginPath();
        ctx.arc(((s.x + t * s.drift) % 1) * w, s.y * h, s.r, 0, 6.3);
        ctx.fill();
      }
      const age = t - comet.at;
      if (age > 1) comet = { x: rand(0.15, 0.9), y: rand(0, 0.4), at: t + rand(5, 12) };
      else if (age > 0) {
        const x = comet.x * w - age * 300;
        const y = comet.y * h + age * 150;
        const tail = ctx.createLinearGradient(x, y, x + 90, y - 45);
        tail.addColorStop(0, text);
        tail.addColorStop(1, 'transparent');
        ctx.strokeStyle = tail;
        ctx.globalAlpha = Math.sin(age * Math.PI) * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 90, y - 45);
        ctx.stroke();
      }
    };
  },
  waves({ accent }) {
    return (ctx, w, h, t) => {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 14; i++) {
        ctx.globalAlpha = 0.05 + 0.2 * Math.sin((i / 13) * Math.PI);
        ctx.beginPath();
        for (let x = 0; x <= w + 12; x += 12) {
          const y = h * (0.56 + i * 0.024) + Math.sin(x * 0.0052 + t * 0.35 + i * 0.24) * 56 + Math.sin(x * 0.0021 - t * 0.22 + i * 0.11) * 64;
          if (x) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    };
  },
  snow({ text }) {
    const flakes = many(90, () => ({ x: Math.random(), y: Math.random(), r: rand(0.8, 2.6), v: rand(0.018, 0.05), p: rand(0, 6.3) }));
    return (ctx, w, h, t) => {
      ctx.fillStyle = text;
      for (const f of flakes) {
        ctx.globalAlpha = 0.12 + f.r * 0.12;
        ctx.beginPath();
        ctx.arc(f.x * w + Math.sin(t * 0.5 + f.p) * 16, ((f.y + t * f.v) % 1.04) * h, f.r, 0, 6.3);
        ctx.fill();
      }
    };
  },
  petals({ accent }) {
    const petals = many(34, () => ({ x: Math.random(), y: Math.random(), r: rand(3, 6.5), v: rand(0.02, 0.045), p: rand(0, 6.3) }));
    return (ctx, w, h, t) => {
      ctx.fillStyle = accent;
      for (const f of petals) {
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.ellipse(((f.x + t * 0.008) % 1) * w + Math.sin(t * 0.7 + f.p) * 24, ((f.y + t * f.v) % 1.06) * h, f.r, f.r * (0.35 + 0.25 * Math.sin(t + f.p)), t * 0.5 + f.p, 0, 6.3);
        ctx.fill();
      }
    };
  },
  embers({ accent }) {
    const sparks = many(64, () => ({ x: Math.random(), y: Math.random(), r: rand(0.8, 2.3), v: rand(0.03, 0.09), p: rand(0, 6.3) }));
    return (ctx, w, h, t) => {
      ctx.fillStyle = accent;
      for (const s of sparks) {
        const rise = (s.y + t * s.v) % 1;
        const x = s.x * w + Math.sin(t * 0.9 + s.p) * 20;
        const y = h * (1.02 - rise);
        ctx.globalAlpha = (1 - rise) * 0.75;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, 6.3);
        ctx.fill();
        ctx.globalAlpha = (1 - rise) * 0.13;
        ctx.beginPath();
        ctx.arc(x, y, s.r * 4.5, 0, 6.3);
        ctx.fill();
      }
    };
  },
  rain({ accent }) {
    const glyphs = '01<>{}[]=+*/luau';
    const columns = many(90, () => ({ y: rand(0, 60), v: rand(3, 9), len: Math.floor(rand(6, 18)), seed: Math.floor(rand(0, 99)) }));
    return (ctx, w, h, t) => {
      ctx.fillStyle = accent;
      ctx.font = '500 12px "Inter Variable"';
      const rows = h / 16;
      columns.slice(0, Math.ceil(w / 18)).forEach((c, i) => {
        const head = Math.floor((c.y + t * c.v) % (rows + c.len));
        for (let k = 0; k < c.len; k++) {
          ctx.globalAlpha = (1 - k / c.len) * 0.18;
          ctx.fillText(glyphs[(c.seed + head - k + glyphs.length * 9) % glyphs.length], i * 18, (head - k) * 16);
        }
      });
    };
  },
  plexus({ accent, text }) {
    const dots = many(52, () => ({ x: Math.random(), y: Math.random(), vx: rand(-0.012, 0.012), vy: rand(-0.012, 0.012) }));
    const bounce = (n: number) => Math.abs((((n % 2) + 2) % 2) - 1);
    return (ctx, w, h, t) => {
      const at = dots.map((d) => [bounce(d.x + t * d.vx) * w, bounce(d.y + t * d.vy) * h]);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      at.forEach(([x, y], i) => {
        for (const [x2, y2] of at.slice(i + 1)) {
          const near = 1 - Math.hypot(x - x2, y - y2) / 140;
          if (near <= 0) continue;
          ctx.globalAlpha = near * 0.32;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.fillStyle = text;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      });
    };
  },
};

/** The optional picture and animated scene behind the app. */
export function Backdrop() {
  const { wallpaper, wallpaperAt, wallpaperDim, wallpaperBlur } = useStore((s) => s.settings);
  const css = wallpaper === 'image' ? `url("orion://ui/wallpaper?${wallpaperAt}") center / cover` : WALLPAPERS.find((w) => w.id === wallpaper)?.css;
  return (
    <>
      {css && (
        <div className="wallpaper" aria-hidden>
          {/* Grown past the window, so the blur has no pale border. */}
          <i style={{ background: css, inset: -wallpaperBlur * 2, filter: wallpaperBlur ? `blur(${wallpaperBlur}px)` : undefined }} />
          <i style={{ background: 'var(--bg)', opacity: wallpaperDim / 100 }} />
        </div>
      )}
      <Scene />
    </>
  );
}

function Scene() {
  const { theme: themeId, accent, backdrop, motion } = useStore((s) => s.settings);
  const canvas = useRef<HTMLCanvasElement>(null);
  const name = backdrop as SceneName;

  useEffect(() => {
    const el = canvas.current;
    if (!el || name === 'none') return;
    const ctx = el.getContext('2d')!;
    const style = getComputedStyle(document.documentElement);
    const draw = SCENES[name]({ accent: style.getPropertyValue('--accent'), text: style.getPropertyValue('--text') });
    const started = performance.now();
    let frame = 0;
    let last = 0;
    const paint = (now: number) => {
      const ratio = devicePixelRatio;
      const w = innerWidth;
      const h = innerHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h, (now - started) / 1000 + 20);
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 32) return;
      last = now;
      paint(now);
    };
    // Holds still while another window has focus, so it costs nothing while you play.
    const update = () => {
      cancelAnimationFrame(frame);
      if (motion && document.hasFocus()) frame = requestAnimationFrame(loop);
      else paint(last || started);
    };
    update();
    addEventListener('focus', update);
    addEventListener('blur', update);
    addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('focus', update);
      removeEventListener('blur', update);
      removeEventListener('resize', update);
    };
  }, [name, motion, themeId, accent]);

  return name === 'none' ? null : <canvas ref={canvas} className="ambient" aria-hidden />;
}
