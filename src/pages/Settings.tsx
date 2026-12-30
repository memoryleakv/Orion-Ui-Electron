import { useState, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ThemeEditor } from '../components/ThemeEditor';
import { Button, Empty, Icon, Search, Select, Slider, Toggle } from '../components/ui';
import { VERSION } from '../lib/backend';
import { uid } from '../lib/format';
import { host, type Gate } from '../lib/host';
import type { IconName } from '../lib/icons.gen';
import {
  change, copy, DEFAULT_SETTINGS, fail, openUrl, pickWallpaper, setGate, toast, useStore, type Page, type Settings as Values,
} from '../lib/store';
import { accentOf, ACCENTS, SCENE_OPTIONS, themeById, THEMES, WALLPAPERS, type Theme } from '../lib/themes';

type Key = keyof Values;
type BoolKey = { [K in Key]: Values[K] extends boolean ? K : never }[Key];
type Row = { title: string; note: string; keys?: Key[]; control: (v: Values) => ReactNode; block?: boolean };
interface Section { id: string; name: string; note: string; icon: IconName; groups: { name: string; rows: Row[] }[] }

const flag = (key: BoolKey, title: string, note: string): Row => ({
  title, note, keys: [key],
  control: (v) => <Toggle label={title} on={v[key]} onChange={(on) => change({ [key]: on })} />,
});
function GateToggle({ gate, label }: { gate: Gate; label: string }) {
  const on = useStore((s) => s.gates?.[gate] ?? false);
  return <Toggle label={label} on={on} onChange={(value) => setGate(gate, value)} />;
}
const gate = (id: Gate, title: string, note: string): Row => ({ title, note, control: () => <GateToggle gate={id} label={title} /> });
type Choice<K extends Key> = Values[K] & (string | number);
const choice = <K extends Key>(key: K, title: string, note: string, options: { value: Choice<K>; label: string; image?: string }[]): Row => ({
  title, note, keys: [key],
  control: (v) => <Select label={title} value={v[key] as Choice<K>} options={options} onChange={(value) => change({ [key]: value })} />,
});
const same = <T extends string | number>(...values: T[]) => values.map((value) => ({ value, label: String(value) }));

const START_PAGES: { value: Page; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'editor', label: 'Editor' },
  { value: 'scripts', label: 'Scripts' },
  { value: 'accounts', label: 'Accounts' },
];
const SHORTCUTS = [
  ['Execute', 'Ctrl Enter'], ['Search everything', 'Ctrl K'], ['New script', 'Ctrl N'], ['Open file', 'Ctrl O'],
  ['Export script', 'Ctrl S'], ['Close tab', 'Ctrl W'], ['Switch page', 'Ctrl 1 to 5'],
];

const saveLog = () => {
  const text = useStore.getState().log.map((l) => `${new Date(l.at).toISOString()} [${l.level}] ${l.text}`).join('\n');
  host.saveFile('orion.log', text).then((name) => name && toast(`Saved ${name}`), fail);
};

export const SECTIONS: Section[] = [
  {
    id: 'general', name: 'General', note: 'Startup and Discord.', icon: 'settings',
    groups: [
      { name: 'Startup', rows: [
        choice('startPage', 'Start page', 'The page shown when Orion opens.', START_PAGES),
        flag('confirmClose', 'Ask before closing', 'Only asks while a client is attached.'),
      ] },
      { name: 'Discord', rows: [
        flag('discord', 'Discord status', 'Show Orion on your Discord profile while it is open.'),
        flag('discordGame', 'Show the game', 'Include the name of the game you are in.'),
      ] },
    ],
  },
  {
    id: 'editor', name: 'Editor', note: 'Text and display.', icon: 'editor',
    groups: [
      { name: 'Text', rows: [
        choice('fontSize', 'Font size', 'Text size in the script editor.', same(11, 12, 13, 14, 15, 16, 18)),
        choice('lineSpacing', 'Line spacing', 'Room between lines.', same('Compact', 'Normal', 'Relaxed')),
        choice('whitespace', 'Show whitespace', 'Draws dots where spaces are.', same('None', 'Selection', 'All')),
        flag('wordWrap', 'Word wrap', 'Wrap long lines instead of scrolling sideways.'),
      ] },
      { name: 'Typing', rows: [flag('autocomplete', 'Autocomplete', 'Suggest Luau, Roblox and executor names.')] },
      { name: 'Display', rows: [
        flag('lineNumbers', 'Line numbers', 'Number each line on the left.'),
        flag('minimap', 'Minimap', 'An outline of the script by the scrollbar.'),
        flag('lineHighlight', 'Highlight current line', 'Tint the line the caret is on.'),
        flag('indentGuides', 'Indent guides', 'Vertical lines for each indent level.'),
        flag('bracketColors', 'Bracket colors', 'Color matching brackets by depth.'),
      ] },
    ],
  },
  {
    id: 'execution', name: 'Execution', note: 'How scripts run on attached clients.', icon: 'bolt',
    groups: [
      { name: 'Running', rows: [
        flag('clearOnRun', 'Clear console on execute', 'Start every run with an empty console.'),
        flag('confirmDetach', 'Ask before detaching', 'Scripts that already ran keep going.'),
      ] },
    ],
  },
  {
    id: 'module', name: 'Module', note: 'Switches the Orion module reads by itself.', icon: 'cpu',
    groups: [
      { name: 'Libraries, applied on the next launch or teleport', rows: [
        gate('raknet', 'RakNet library', 'Legacy packet hooks. Raises the risk to your account.'),
        gate('net', 'Net library', 'Newer packet API. Raises the risk to your account.'),
        gate('oth', 'OTH library', 'Off-thread hooks and trampoline_call.'),
      ] },
      { name: 'In game', rows: [
        gate('autoexec', 'Auto Execute', 'Run the Auto Execute folder when you join a game.'),
        gate('internal-ui', 'In-game menu', "Orion's own panel and its hotkeys."),
        gate('fps-overlay', 'FPS counter', 'Show the frame rate over the game.'),
      ] },
      { name: 'Background', rows: [
        gate('auto-update', 'Check for updates', 'Let the module look for new versions.'),
        gate('mcp', 'MCP server', 'A local server that AI tools can connect to.'),
        gate('logs', 'Log file', 'Write Logs.log next to Module.dll.'),
      ] },
    ],
  },
  {
    id: 'console', name: 'Console', note: 'Output, timestamps and history.', icon: 'terminal',
    groups: [{ name: 'Output', rows: [
      flag('timestamps', 'Timestamps', 'Start each line with the time.'),
      flag('autoScroll', 'Follow output', 'Keep the newest line in view.'),
      flag('clearOnAttach', 'Clear on attach', 'Start with an empty console for every client.'),
      choice('history', 'History', 'Lines kept before the oldest are dropped.', [200, 1000, 5000].map((value) => ({ value, label: `${value.toLocaleString('en')} lines` }))),
      { title: 'Export log', note: 'Save every console line to a file.', control: () => <Button onClick={saveLog}>Export</Button> },
    ] }],
  },
  {
    id: 'appearance', name: 'Appearance', note: 'Theme, glass, background and motion.', icon: 'palette',
    groups: [
      { name: 'Theme', rows: [{ title: 'Theme', note: 'Colors for the whole app, editor included.', keys: ['theme'], block: true, control: (v) => <Themes values={v} /> }] },
      { name: 'Accent', rows: [{ title: 'Accent color', note: 'Main buttons, switches and selected items.', keys: ['accent'], control: (v) => <Accents values={v} /> }] },
      { name: 'Background', rows: [
        { title: 'Background', note: 'A picture of yours, or one of these.', keys: ['wallpaper', 'wallpaperDim', 'wallpaperBlur'], block: true, control: (v) => <Wallpapers values={v} /> },
        choice('backdrop', 'Animation', 'Pauses while Orion is not focused.', SCENE_OPTIONS),
      ] },
      { name: 'Effects', rows: [
        flag('glass', 'Liquid glass', 'Glass panels, buttons and menus. Off uses solid colors.'),
        flag('motion', 'Animations', 'Transitions, smooth typing and moving backgrounds.'),
        flag('coverArt', 'Game artwork', 'Show Roblox covers on Home.'),
      ] },
    ],
  },
  {
    id: 'about', name: 'About', note: 'Version and shortcuts.', icon: 'info',
    groups: [
      { name: 'Orion', rows: [
        { title: 'Version', note: `Orion ${VERSION}`, control: () => <Button onClick={() => copy(`Orion ${VERSION}, ${navigator.userAgent}`, 'System info')}>Copy system info</Button> },
        { title: 'Release notes', note: 'Every change, on GitHub.', control: () => <Button icon="external" onClick={() => openUrl('https://github.com/operagxnoww/Module/releases')}>Open</Button> },
      ] },
      { name: 'Shortcuts', rows: SHORTCUTS.map(([title, keys]) => ({ title, note: '', control: () => <kbd>{keys}</kbd> })) },
    ],
  },
];

export function Settings() {
  const values = useStore((s) => s.settings);
  const active = useStore((s) => s.settingsSection);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];
  const hits = q
    ? SECTIONS.map((s) => ({ name: s.name, rows: s.groups.flatMap((g) => g.rows).filter((r) => `${r.title} ${r.note}`.toLowerCase().includes(q)) })).filter((g) => g.rows.length)
    : null;
  const keys = section.groups.flatMap((g) => g.rows).flatMap((r) => r.keys ?? []);
  const changed = keys.some((k) => values[k] !== DEFAULT_SETTINGS[k]);
  const reset = () => {
    change(Object.fromEntries(keys.map((k) => [k, DEFAULT_SETTINGS[k]])));
    toast(`${section.name} settings reset`);
  };

  return (
    <div className="settings">
      <aside className="side">
        <Search value={query} onChange={setQuery} placeholder="Search settings" />
        {SECTIONS.map((s) => (
          <button type="button" key={s.id} aria-current={!q && s === section} onClick={() => { setQuery(''); useStore.setState({ settingsSection: s.id }); }}>
            <Icon name={s.icon} /><span>{s.name}</span>
          </button>
        ))}
      </aside>
      <div className="settings-main" key={q ? 'search' : section.id}>
        <div className="page-head">
          <div>
            <h1>{q ? 'Search results' : section.name}</h1>
            <p>{q ? `Settings that match "${query.trim()}"` : section.note}</p>
          </div>
          {!q && changed && <Button icon="rejoin" look="ghost" onClick={reset}>Reset to defaults</Button>}
        </div>
        {(hits ?? section.groups).map((g) => (
          <section key={g.name}>
            <h3>{g.name}</h3>
            <div className="card rows">
              {g.rows.map((r) => (
                <div key={r.title} className={r.block ? 'row block' : 'row'}>
                  <div><strong>{r.title}</strong>{r.note && <small>{r.note}</small>}</div>
                  {r.control(values)}
                </div>
              ))}
            </div>
          </section>
        ))}
        {hits?.length === 0 && <Empty icon="search" title="No setting found" body="Try a shorter word." />}
      </div>
    </div>
  );
}

/** The new colors spread out from the click. */
function pickLook(patch: Partial<Values>, e: MouseEvent) {
  if (!useStore.getState().settings.motion) return change(patch);
  document.documentElement.style.setProperty('--vx', `${e.clientX}px`);
  document.documentElement.style.setProperty('--vy', `${e.clientY}px`);
  document.startViewTransition(() => flushSync(() => change(patch)));
}

const TONES = ['All', 'Dark', 'Light'] as const;
function Themes({ values }: { values: Values }) {
  const [tone, setTone] = useState<(typeof TONES)[number]>('All');
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<Theme | null>(null);
  const mine = values.customThemes.find((t) => t.id === values.theme);
  const match = [...values.customThemes, ...THEMES].filter((t) => tone === 'All' || t.light === (tone === 'Light'));
  const shown = all ? match : match.filter((t, i) => i < 8 || t.id === values.theme);
  return (
    <>
      <div className="block-tools">
        {mine && <Button look="ghost" icon="pen" onClick={() => setEditing(mine)}>Edit</Button>}
        <Button icon="plus" onClick={() => setEditing({ ...themeById(values.theme), id: `custom-${uid()}`, name: 'My theme' })}>New theme</Button>
        <div className="segments" role="group" aria-label="Show">
          {TONES.map((t) => <button type="button" key={t} aria-pressed={tone === t} onClick={() => setTone(t)}>{t}</button>)}
        </div>
      </div>
      {editing && <ThemeEditor start={editing} onClose={() => setEditing(null)} />}
      <div className="themes" role="radiogroup" aria-label="Theme">
        {shown.map((t) => {
          const accent = accentOf(t, values.accent);
          const tile = (n: number) => `color-mix(in srgb, ${accent} ${n}%, ${t.raised})`;
          return (
            <button type="button" key={t.id} role="radio" aria-checked={values.theme === t.id} onClick={(e) => pickLook({ theme: t.id }, e)}>
              <span className="mini" style={{ background: t.bg, borderColor: t.line }}>
                <i className="mini-side" style={{ background: t.card }}>{[t.text, t.dim, t.dim, t.dim].map((c, i) => <i key={i} style={{ background: c }} />)}</i>
                <i className="mini-hero" style={{ background: t.card }}><i style={{ background: t.text }} /><i style={{ background: accent }} /></i>
                {[45, 30, 15].map((n) => <i key={n} className="mini-tile" style={{ background: tile(n) }} />)}
                <i className="mini-foot" style={{ background: t.card }}><i style={{ background: t.dim }} /></i>
              </span>
              {t.name}
              {values.theme === t.id && <Icon name="check" />}
            </button>
          );
        })}
      </div>
      {match.length > 8 && <Button look="ghost" className="themes-all" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${match.length} themes`}</Button>}
    </>
  );
}

function Wallpapers({ values }: { values: Values }) {
  const { wallpaper, wallpaperAt, wallpaperDim, wallpaperBlur } = values;
  const tile = (id: string, name: string, css?: string) => (
    <button type="button" key={id} role="radio" aria-checked={wallpaper === id} onClick={() => change({ wallpaper: id })}>
      <span style={{ background: css }} />
      {name}
      {wallpaper === id && <Icon name="check" />}
    </button>
  );
  return (
    <>
      <div className="block-tools"><Button icon="image" onClick={pickWallpaper}>{wallpaperAt ? 'Change image' : 'Choose image'}</Button></div>
      <div className="wallpapers" role="radiogroup" aria-label="Background">
        {tile('none', 'None')}
        {wallpaperAt > 0 && tile('image', 'Your image', `url("orion://ui/wallpaper?${wallpaperAt}") center / cover`)}
        {WALLPAPERS.map((w) => tile(w.id, w.name, w.css))}
      </div>
      {wallpaper !== 'none' && (
        <div className="adjust">
          <span>Dim</span><Slider label="Dim" value={wallpaperDim} max={90} unit="%" onChange={(n) => change({ wallpaperDim: n })} />
          <span>Blur</span><Slider label="Blur" value={wallpaperBlur} max={40} unit="px" onChange={(n) => change({ wallpaperBlur: n })} />
        </div>
      )}
    </>
  );
}

function Accents({ values }: { values: Values }) {
  return (
    <div className="accents" role="radiogroup" aria-label="Accent color">
      {ACCENTS.filter((a) => a.color !== themeById(values.theme).accent || a.id === values.accent).map((a) => (
        <button
          type="button" key={a.id} role="radio" aria-checked={values.accent === a.id} aria-label={a.name} title={a.name}
          style={{ background: a.color || themeById(values.theme).accent }} onClick={(e) => pickLook({ accent: a.id }, e)}
        />
      ))}
    </div>
  );
}
