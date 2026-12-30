export type SceneName = 'none' | 'stars' | 'waves' | 'snow' | 'petals' | 'embers' | 'rain' | 'plexus';

export interface Theme {
  id: string;
  name: string;
  light: boolean;
  bg: string;
  card: string;
  raised: string;
  line: string;
  text: string;
  muted: string;
  dim: string;
  /** Used when the accent is left on "Theme". */
  accent: string;
}

// name | tone | bg card raised line text muted dim accent
// The first few are new. The rest are ported from the OrionUI theme catalogue.
const TABLE = `
Orion|dark|101011 18181a 242427 2a2a2d f4f4f5 a5a5ab 7b7b82 f4f4f5
Violet|dark|09090c 121216 1d1d23 25252c f4f4f6 a3a3ad 777783 9a48ee
Obsidian|dark|040405 0d0d10 1a1a1f 212127 f4f4f6 a0a0a8 73737d 4f7dff
Galaxy|dark|04030c 0c0a1c 191530 252040 f1eeff b0a8d6 6b6590 a78bfa
Tokyo Night|dark|16161e 1a1b26 292e42 2f3549 c0caf5 a9b1d6 565f89 7aa2f7
Outrun|dark|0b0614 140c24 241538 3a2156 fff0fa d6b3e0 8a6a9e ff2e97
Aurora|dark|03080c 08121a 122430 1a3038 e4fbf6 94bdb6 557a75 5eead4
Ember|dark|0a0604 140c09 241711 362117 fff1e6 c9a992 7e6453 fb923c
Graphite|dark|1a1b1e 232428 303237 383a40 f3f3f5 b1b3ba 868992 f3f3f5
Fjord|dark|1b212b 252c38 333d4b 3d4857 eceff4 b4bfcd 8895a6 88c0d0
Amethyst|dark|060408 0f0b14 1b1422 271d30 f3e9f7 a99bb1 685b71 a855f7
Starfield|dark|03040a 0a0d1a 151a2e 1e2438 eef2ff a3aecb 5e6886 93c5fd
Mocha|dark|11111b 1e1e2e 313244 45475a cdd6f4 bac2de 6c7086 cba6f7
Dracula|dark|191a21 282a36 3a3d4d 44475a f8f8f2 c9cad6 6272a4 bd93f9
Rose Pine|dark|191724 1f1d2e 2b283d 403d52 e0def4 a5a1bf 6e6a86 c4a7e7
Gruvbox|dark|1d2021 282828 3c3836 504945 ebdbb2 bdae93 928374 fe8019
Synthwave|dark|1e1a2b 262335 34294f 49396b ffffff d7c9f2 848bbd ff7edb
Neon Tokyo|dark|07060c 0f0c18 1e1a2c 302a45 fdf2fa c9b6d6 7e7194 ff4fa3
Matrix|dark|020503 060e09 0e1e13 143220 c8ffd8 6fcf8e 3d7a52 39ff7a
Abyss|dark|020a12 061522 0e2235 18324a e3f4ff 8fb3cc 50708a 38bdf8
Winter|dark|070b12 0f1622 1a2433 26344a eef6ff a8bcd4 64788f 9cd5ff
Sakura Night|dark|100a10 191119 2a1a28 3a2536 fceaf0 c9a8b6 836a76 ff8fb1
Lava|dark|0e0507 190c0f 2a1418 432026 fff0ea d6afa6 8a6a62 ff6b3d
Golden Hour|dark|0c0806 16100b 261c14 3d2d20 fff5e8 d2bba0 85735e f5b971
Paper|light|f4f3f0 ffffff e9e7e2 dbd8d1 1b1a18 5f5c56 7d7972 1b1a18
Arctic|light|e8eef6 ffffff dde5ef cdd7e4 121a26 50607a 6e7d94 2563eb
Latte|light|e3e6ed f7f8fa d6dae3 c3c8d4 3c3f58 5c5f77 7c7f93 8839ef
Sakura|light|fbeff3 ffffff f8dfe8 efc6d3 3a2430 7a5866 98717f c93f72
`;

export const THEMES: Theme[] = TABLE.trim().split('\n').map((row) => {
  const [name, tone, colors] = row.split('|');
  const [bg, card, raised, line, text, muted, dim, accent] = colors.split(' ').map((c) => `#${c}`);
  return { id: name.toLowerCase().replaceAll(' ', '-'), name, light: tone === 'light', bg, card, raised, line, text, muted, dim, accent };
});

export const SCENE_OPTIONS: { value: SceneName; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'stars', label: 'Stars' },
  { value: 'waves', label: 'Waves' },
  { value: 'plexus', label: 'Plexus' },
  { value: 'embers', label: 'Embers' },
  { value: 'snow', label: 'Snow' },
  { value: 'petals', label: 'Petals' },
  { value: 'rain', label: 'Code rain' },
];

/** Still backgrounds. Each has clear shapes, so the glass on top has something to bend. */
export const WALLPAPERS = [
  { id: 'dusk', name: 'Dusk', css: 'radial-gradient(70% 90% at 8% 100%, #ff7a8a, transparent 62%), radial-gradient(60% 80% at 62% 108%, #ffb45e, transparent 58%), radial-gradient(80% 90% at 96% 0%, #4a55e8, transparent 65%), #2a1748' },
  { id: 'lagoon', name: 'Lagoon', css: 'radial-gradient(60% 85% at 90% 100%, #22d3b6, transparent 60%), radial-gradient(75% 90% at 10% 0%, #2f6bff, transparent 65%), radial-gradient(45% 60% at 45% 70%, #0e7fa8, transparent 70%), #06263d' },
  { id: 'orchid', name: 'Orchid', css: 'radial-gradient(65% 85% at 92% 92%, #d65bd2, transparent 60%), radial-gradient(70% 85% at 0% 12%, #7a5cff, transparent 62%), radial-gradient(40% 50% at 52% 40%, #3a2a8c, transparent 70%), #140c30' },
  { id: 'steel', name: 'Steel', css: 'linear-gradient(118deg, transparent 32%, #5b6069 32.2%, #363a41 48%, transparent 48.2%), linear-gradient(118deg, transparent 62%, #474c55 62.2%, #2a2d33 80%, transparent 80.2%), #1d1f23' },
];

export const ACCENTS = [
  { id: 'theme', name: 'Theme', color: '' },
  { id: 'violet', name: 'Violet', color: '#9a48ee' },
  { id: 'blue', name: 'Blue', color: '#3b76f6' },
  { id: 'cyan', name: 'Cyan', color: '#38bdf8' },
  { id: 'teal', name: 'Teal', color: '#2dd4bf' },
  { id: 'green', name: 'Green', color: '#4ade80' },
  { id: 'yellow', name: 'Yellow', color: '#fbbf24' },
  { id: 'orange', name: 'Orange', color: '#fb923c' },
  { id: 'red', name: 'Red', color: '#fb7185' },
  { id: 'pink', name: 'Pink', color: '#f472b6' },
];

let custom: Theme[] = [];
export const setCustomThemes = (list: Theme[]) => void (custom = list);
export const themeById = (id: string) => [...custom, ...THEMES].find((t) => t.id === id) ?? THEMES[0];
export const accentOf = (theme: Theme, id: string) => ACCENTS.find((a) => a.id === id)?.color || theme.accent;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Moves a color toward the text color until it reads on the card. */
function readable(color: string, t: Theme, ratio: number) {
  const from = channels(color);
  const to = channels(t.text);
  let out = color;
  for (let k = 1; contrast(out, t.card) < ratio && k <= 10; k++)
    out = `#${from.map((v, i) => Math.round(v + ((to[i] - v) * k) / 10).toString(16).padStart(2, '0')).join('')}`;
  return out;
}
export const dimOf = (t: Theme) => readable(t.dim, t, 4.5);

/** Fills in every shade from the four colors someone picks. */
export function buildTheme(t: Theme): Theme {
  const mix = (a: string, b: string, k: number) => {
    const to = channels(b);
    return `#${channels(a).map((v, i) => Math.round(v + (to[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
  };
  return {
    ...t,
    light: luminance(t.card) > 0.35,
    raised: mix(t.card, t.text, 0.08),
    line: mix(t.card, t.text, 0.11),
    muted: mix(t.text, t.card, 0.34),
    dim: mix(t.text, t.card, 0.54),
  };
}

export const applyTheme = (themeId: string, accentId: string) => paintTheme(themeById(themeId), accentId);
export function paintTheme(t: Theme, accentId: string) {
  const accent = accentOf(t, accentId);
  const root = document.documentElement;
  const ink = (color: string) => (luminance(color) > 0.3 ? '#121213' : '#ffffff');
  // Artwork is always dark, so an accent made for white paper would vanish on it.
  const artAccent = luminance(accent) < 0.12 ? '#f4f4f5' : accent;
  const vars: Record<string, string> = {
    bg: t.bg, card: t.card, raised: t.raised, line: t.line, text: t.text,
    muted: readable(t.muted, t, 6), dim: dimOf(t), accent,
    'on-accent': ink(accent), 'art-accent': artAccent, 'art-ink': ink(artAccent),
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(`--${k}`, v);
  root.style.colorScheme = t.light ? 'light' : 'dark';
  root.dataset.tone = t.light ? 'light' : 'dark';
}
