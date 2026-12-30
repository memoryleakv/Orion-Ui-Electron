import { useEffect, useState, type CSSProperties } from 'react';
import { Lens } from '../components/Lens';
import { Button, Empty, Icon, Menu } from '../components/ui';
import { ago, clock, DAY, longDate, plural, startOfDay } from '../lib/format';
import type { IconName } from '../lib/icons.gen';
import { host } from '../lib/host';
import {
  copy, detach, findScripts, importFile, launch, loadGames, newScript, openSettings, openTab, openUrl, run, useStore,
  type Activity, type Recent,
} from '../lib/store';

const VERB: Record<Activity['kind'], string> = { join: 'Joined', run: 'Ran', save: 'Exported' };
const ACT_ICON: Record<Activity['kind'], IconName> = { join: 'gamepad', run: 'play', save: 'save' };
const shortDate = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const month = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short' });
const dayName = (t: number) => {
  const days = Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : shortDate(t);
};
const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export function Home() {
  const activity = useStore((s) => s.activity);
  const recents = useStore((s) => s.recents);
  const accounts = useStore((s) => s.accounts);
  const art = useHeroArt(useCover(recents[0]?.universeId ?? 0));
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    loadGames(recents.map((r) => r.universeId));
  }, [recents]);

  // The artwork sits beside the moving content, never inside it: a moving parent would resize it.
  return (
    <>
      {art.length > 0 && <div className="hero-art">{art.map((src) => <img key={src} src={src} alt="" decoding="sync" draggable={false} />)}</div>}
      <div className="home">
        <Hero hasArt={art.length > 0} recent={recents[0]} name={accounts[0]?.displayName} activity={activity} />
        <div className="home-main">
          <Recents recents={recents} activity={activity} />
          <Changelog />
        </div>
        <div className="home-side">
          <Overview />
          <Week activity={activity} />
        </div>
      </div>
    </>
  );
}

function useCover(universeId: number) {
  const cover = useStore((s) => s.games[universeId]?.cover);
  const wanted = useStore((s) => s.settings.coverArt);
  return wanted ? cover : undefined;
}

/** Shows a cover behind Home only once it is ready to draw. The old one stays until then. */
function useHeroArt(cover?: string) {
  useEffect(() => {
    if (!cover) {
      useStore.setState({ heroArt: [] });
      return;
    }
    let wanted = true;
    const img = new Image();
    img.src = cover;
    img.decode().then(
      () => wanted && useStore.setState((s) => ({ heroArt: [...s.heroArt.filter((c) => c !== cover).slice(-1), cover] })),
      () => {},
    );
    return () => {
      wanted = false;
    };
  }, [cover]);
  return useStore((s) => s.heroArt);
}

function resume(recent: Recent) {
  const files = useStore.getState().files.filter((f) => recent.files.includes(f.id));
  if (!files.length) return newScript();
  files.forEach((f) => openTab(f.id));
  openTab(files.find((f) => f.id === recent.files[0])?.id ?? files[0].id);
}

function Hero({ hasArt, recent, name, activity }: { hasArt: boolean; recent?: Recent; name?: string; activity: Activity[] }) {
  const client = useStore((s) => s.client);
  const files = useStore((s) => s.files).filter((f) => recent?.files.includes(f.id));
  const now = Date.now();
  const playing = !!client && client.universeId === recent?.universeId;
  return (
    <section className={`hero ${hasArt ? 'has-art' : ''}`}>
      <div className="hero-main">
        <p className="hello"><b>{greeting()}{name && `, ${name}`}</b>{new Date(now).toLocaleDateString('en-US', { weekday: 'long' })}, {shortDate(now)}</p>
        <div>
          <h1>{recent?.name ?? 'Welcome to Orion'}</h1>
          <p>{!recent ? 'Launch Roblox to get started' : playing ? 'Playing now' : `Last played ${ago(recent.at)}`}</p>
          <div className="hero-actions">
            {recent && <Button look="primary" icon="play" onClick={() => launch(recent)}>{playing ? 'Rejoin' : 'Join'}</Button>}
            {client
              ? <button type="button" className="btn glass" onClick={detach}><Lens blur={1.5} depth={15} bend={60} /><Icon name="plug" />Detach</button>
              : <button type="button" className={recent ? 'btn glass' : 'btn primary'} onClick={() => launch()}>{recent && <Lens blur={1.5} depth={15} bend={60} />}<Icon name="rocket" />Launch Roblox</button>}
            {recent && <button type="button" className="btn glass square" aria-label="Open last scripts" title="Open last scripts" onClick={() => resume(recent)}><Lens blur={1.5} depth={15} bend={60} /><Icon name="history" /></button>}
            {recent && <Menu label="More for this game" className="btn glass square" align="start" items={gameMenu(recent)}><Lens blur={1.5} depth={15} bend={60} /><Icon name="dots" /></Menu>}
          </div>
        </div>
        <div className="quick glass">
          <Lens blur={2.5} depth={18} bend={84} />
          {files.slice(0, 2).map((f) => (
            <button type="button" key={f.id} title={`Run ${f.name}`} onClick={() => run(f.name, f.content, f.id)}><Icon name="play" size={12} /><span>{f.name}</span></button>
          ))}
          <i />
          <button type="button" onClick={() => newScript()}><Icon name="plus" size={14} />New script</button>
          <button type="button" onClick={importFile}><Icon name="folder" size={14} />Open file</button>
        </div>
      </div>
      <Heatmap activity={activity} />
    </section>
  );
}

const gameMenu = (r: Recent) => [
  { label: 'Find scripts', icon: 'scripts' as const, onSelect: () => findScripts({ text: '', placeId: r.placeId, name: r.name }) },
  { label: 'Open on Roblox', icon: 'external' as const, onSelect: () => void openUrl(`https://www.roblox.com/games/${r.placeId}`) },
  { label: 'Copy place ID', icon: 'copy' as const, onSelect: () => void copy(String(r.placeId), 'Place ID') },
  null,
  {
    label: 'Remove from recents', icon: 'trash' as const, danger: true,
    onSelect: () => useStore.setState((s) => ({ recents: s.recents.filter((x) => x.universeId !== r.universeId) })),
  },
];

function Recents({ recents, activity }: { recents: Recent[]; activity: Activity[] }) {
  const [tab, setTab] = useState<'games' | 'activity'>('games');
  return (
    <section className="recents">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'games'} onClick={() => setTab('games')}>Recent games</button>
        <button type="button" role="tab" aria-selected={tab === 'activity'} onClick={() => setTab('activity')}>Activity</button>
        <button type="button" className="more" onClick={() => openUrl('https://www.roblox.com/charts')}>All games<Icon name="right" size={13} /></button>
      </div>
      {tab === 'games' ? (
        recents.length ? <div className="games">{recents.slice(0, 4).map((r, i) => <GameCard key={r.universeId} recent={r} index={i} />)}</div>
        : <Empty icon="gamepad" title="Nothing played recently" body="Join a game to see it here." />
      ) : activity.length ? (
        <ul className="activity">
          {activity.slice(0, 30).map((a, i) => (
            <li key={a.at + a.text + i}>
              <Icon name={ACT_ICON[a.kind]} size={14} />
              <span>{VERB[a.kind]} <b>{a.text}</b></span>
              <time>{dayName(a.at)}, {clock(a.at)}</time>
            </li>
          ))}
        </ul>
      ) : <Empty icon="history" title="No activity yet" body="Launches and script runs are listed here." />}
    </section>
  );
}

function GameCard({ recent, index }: { recent: Recent; index: number }) {
  const cover = useCover(recent.universeId);
  const playing = useStore((s) => s.client?.universeId === recent.universeId);
  return (
    <article className="game" style={{ '--i': index } as CSSProperties}>
      <button type="button" className="cover" aria-label={`Join ${recent.name}`} onClick={() => launch(recent)}>
        {cover ? <img src={cover} alt="" decoding="sync" draggable={false} /> : <b>{recent.name[0]}</b>}
        <span className="glass"><Lens blur={1.5} depth={12} bend={50} /><Icon name="play" size={13} />{playing ? 'Join again' : 'Join'}</span>
      </button>
      <div>
        <strong title={recent.name}>{recent.name}</strong>
        <small>{playing ? 'Playing now' : ago(recent.at)}</small>
      </div>
      <Menu label={`More for ${recent.name}`} className="btn ghost square small" items={gameMenu(recent)}><Icon name="dots" /></Menu>
    </article>
  );
}

function Changelog() {
  const releases = useStore((s) => s.versions?.modules);
  return (
    <section className="changelog">
      <div className="section-head">
        <h3>Changelog</h3>
        <button type="button" className="more" onClick={() => openUrl('https://github.com/operagxnoww/Module/releases')}>All releases<Icon name="right" size={13} /></button>
      </div>
      {releases?.length === 0 ? <Empty icon="warning" title="Releases did not load" body="GitHub did not answer." /> : (
        <div className="releases">
          {releases ? releases.slice(0, 3).map((r, i) => (
            <button type="button" key={r.version} className="card" onClick={() => openUrl(r.url)}>
              <header><strong>Module {r.version}</strong>{i === 0 && <span className="version">Latest</span>}</header>
              <small>{ago(r.at)}</small>
              <ul>{(r.changes.length ? r.changes : ['No release notes']).slice(0, 3).map((c) => <li key={c} title={c}>{c}</li>)}</ul>
            </button>
          )) : [0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}
        </div>
      )}
    </section>
  );
}

const WEEKS = 16;
function Heatmap({ activity }: { activity: Activity[] }) {
  const [back, setBack] = useState(0);
  const today = startOfDay(Date.now());
  const monday = today - ((new Date(today).getDay() + 6) % 7) * DAY;
  const start = monday - (WEEKS - 1 + back * WEEKS) * 7 * DAY;
  const tally = new Map<number, number>();
  for (const a of activity) tally.set(startOfDay(a.at), (tally.get(startOfDay(a.at)) ?? 0) + 1);
  // Half a day of slack keeps days aligned across daylight saving changes.
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => startOfDay(start + i * DAY + DAY / 2));
  const total = days.reduce((n, d) => n + (tally.get(d) ?? 0), 0);
  const level = (n: number) => (n === 0 ? 0 : n < 2 ? 1 : n < 4 ? 2 : 3);
  return (
    <section className="heat glass">
      <Lens blur={6} depth={24} bend={120} />
      <header>
        <h3>Activity</h3>
        <small>{month(days[0])} to {month(Math.min(today, days[days.length - 1]))}</small>
        <Button look="ghost" icon="left" className="small" aria-label="Earlier" disabled={back === 2} onClick={() => setBack(back + 1)} />
        <Button look="ghost" icon="right" className="small" aria-label="Later" disabled={back === 0} onClick={() => setBack(back - 1)} />
      </header>
      <div className="heat-months">
        {Array.from({ length: WEEKS }, (_, w) => days[w * 7]).map((d, w, all) => <span key={d}>{w > 0 && w < WEEKS - 1 && month(d) !== month(all[w - 1]) && month(d)}</span>)}
      </div>
      <div className="heat-body">
        <div className="heat-days"><span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span></div>
        <div className="heat-grid" key={back}>
          {days.map((d, i) => {
            const n = tally.get(d) ?? 0;
            return <i key={d} data-level={d > today ? undefined : level(n)} title={d > today ? undefined : `${shortDate(d)}: ${plural(n, 'event')}`} style={{ '--i': Math.floor(i / 7) + (i % 7) } as CSSProperties} />;
          })}
        </div>
      </div>
      <small>{plural(total, 'event')} in {WEEKS} weeks</small>
    </section>
  );
}

function Overview() {
  const client = useStore((s) => s.client);
  const v = useStore((s) => s.versions);
  const current = !!v?.installed && v.installed.module === v.module && v.installed.emulator === v.emulator?.tag && v.installed.client === v.client?.hash;
  const supported = !!v?.roblox && v.emulator?.roblox === v.roblox.version;
  return (
    <section className="card overview">
      <header>
        <h3>Overview</h3>
        {v && v.files.length > 0 && !current
          ? <button type="button" className="more fix" onClick={() => host.showWindow('setup')}>{v.installed ? 'Update' : 'Install'}<Icon name="right" size={13} /></button>
          : <button type="button" className="more" onClick={() => openSettings('module')}>Settings<Icon name="right" size={13} /></button>}
      </header>
      <dl>
        <div><dt>Client</dt><dd><i className={client ? 'dot on' : 'dot'} />{client ? (client.name ?? 'Roblox') : 'Not attached'}</dd></div>
        <div><dt>Roblox</dt><dd title={v?.roblox?.hash}>{!v ? 'Checking' : v.installed?.client ? (!v.client ? 'Installed' : v.client.hash === v.installed.client ? v.client.version : 'Older version') : 'Not installed'}</dd></div>
        <div><dt>Module</dt><dd>{v?.installed?.module ?? 'Not installed'}</dd></div>
        <div><dt>Emulator</dt><dd title={v?.emulator?.tag}>{!v?.emulator ? (!v ? 'Checking' : v.installed?.client ? 'Installed' : 'Not installed') : !v.installed?.client ? 'Not installed' : supported ? <><Icon name="checkCircle" size={14} />Up to date</> : <><Icon name="warning" size={14} />Waiting for update</>}</dd></div>
      </dl>
    </section>
  );
}

function Week({ activity }: { activity: Activity[] }) {
  const today = startOfDay(Date.now());
  const [picked, setPicked] = useState(today);
  const days = Array.from({ length: 7 }, (_, i) => startOfDay(today - (6 - i) * DAY + DAY / 2));
  const on = (day: number) => activity.filter((a) => startOfDay(a.at) === day);
  const latest = on(picked)[0];
  return (
    <section className="card week">
      <header>
        <h3>Last 7 days</h3>
        <small>{plural(days.filter((d) => on(d).length).length, 'active day')}</small>
      </header>
      <div className="days">
        {days.map((d) => (
          <button type="button" key={d} aria-pressed={d === picked} aria-label={`${longDate(d)}, ${plural(on(d).length, 'event')}`} className={on(d).length ? 'active' : ''} onClick={() => setPicked(d)}>
            <small>{new Date(d).toLocaleDateString('en-US', { weekday: 'short' })}</small>
            <b>{new Date(d).getDate()}</b>
          </button>
        ))}
      </div>
      <footer>
        {latest
          ? <><span>{VERB[latest.kind]} <b>{latest.text}</b></span><time>{dayName(latest.at)}, {clock(latest.at)}</time></>
          : <span>Nothing on {shortDate(picked)}</span>}
      </footer>
    </section>
  );
}
