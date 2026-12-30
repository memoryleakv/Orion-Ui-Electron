import { useCallback, useEffect, useRef, useState } from 'react';
import { Lens } from '../components/Lens';
import { Button, Empty, Icon, Menu, Modal, Search, Select } from '../components/ui';
import { ago, cleanName, count, fileName, message } from '../lib/format';
import { host } from '../lib/host';
import { addFile, copy, loadGames, openTab, openUrl, run, toast, useStore } from '../lib/store';

interface HubScript {
  id: string;
  slug: string;
  title: string;
  game: string;
  author: string;
  image: string;
  source: string;
  description: string;
  views: number;
  likes: number;
  dislikes: number;
  createdAt: number;
  verified: boolean;
  key: boolean;
  patched: boolean;
}

const SITE = 'https://scriptblox.com';
const absolute = (path = '') => (!path || path.startsWith('http') ? path : `${SITE}${path.startsWith('/') ? '' : '/'}${path}`);
const toScript = (s: any): HubScript => ({
  id: String(s._id),
  slug: String(s.slug ?? ''),
  title: String(s.title || 'Untitled'),
  game: s.isUniversal ? 'Universal' : cleanName(String(s.game?.name ?? 'Unknown game')),
  author: String(s.credits?.[0] ?? s.owner?.username ?? ''),
  image: absolute(s.image || s.game?.imageUrl),
  source: String(s.script || `loadstring(game:HttpGet("${SITE}/raw/${s.slug}"))()`),
  description: String(s.features ?? s.description ?? ''),
  views: Number(s.views) || 0,
  likes: Number(s.likeCount) || 0,
  dislikes: Number(s.dislikeCount) || 0,
  createdAt: Date.parse(s.createdAt) || Date.now(),
  verified: !!s.verified,
  key: !!s.key,
  patched: !!s.isPatched,
});

const FILTERS = [
  { id: 'all', label: 'All', params: {} },
  { id: 'keyless', label: 'Keyless', params: { key: '0' } },
  { id: 'verified', label: 'Verified', params: { verified: '1' } },
  { id: 'key', label: 'Key system', params: { key: '1' } },
  { id: 'universal', label: 'Universal', params: { universal: '1' } },
] as const;
type Sort = 'updatedAt' | 'views' | 'likeCount' | 'createdAt';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'updatedAt', label: 'Recently updated' },
  { value: 'views', label: 'Most viewed' },
  { value: 'likeCount', label: 'Most liked' },
  { value: 'createdAt', label: 'Newest' },
];

export function Scripts() {
  const hub = useStore((s) => s.hubQuery);
  const recents = useStore((s) => s.recents);
  const games = useStore((s) => s.games);
  const [text, setText] = useState(hub.text);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [sort, setSort] = useState<Sort>('updatedAt');
  const [items, setItems] = useState<HubScript[]>([]);
  const [page, setPage] = useState({ at: 0, total: 1 });
  const [status, setStatus] = useState<'loading' | 'more' | 'idle' | 'error'>('loading');
  const [error, setError] = useState('');
  const [open, setOpen] = useState<HubScript | null>(null);
  const request = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadGames(recents.map((r) => r.universeId));
  }, [recents]);
  useEffect(() => setText(hub.text), [hub.text]);
  // Search as you type, once typing pauses.
  useEffect(() => {
    if (text.trim() === hub.text) return;
    const t = setTimeout(() => useStore.setState({ hubQuery: { ...hub, text: text.trim() } }), 400);
    return () => clearTimeout(t);
  }, [text, hub]);

  const load = useCallback(async (at: number) => {
    const id = ++request.current;
    if (at === 1) setItems([]);
    setStatus(at === 1 ? 'loading' : 'more');
    try {
      const res = await host.fetchScripts(hub.text, {
        page: String(at),
        sortBy: sort,
        order: 'desc',
        ...FILTERS.find((f) => f.id === filter)!.params,
        ...(hub.placeId ? { placeId: String(hub.placeId) } : {}),
      });
      if (id !== request.current) return;
      const next = res.scripts.map(toScript);
      setItems((old) => [...old, ...next.filter((n) => !old.some((o) => o.id === n.id))]);
      setPage({ at, total: res.totalPages || 1 });
      setStatus('idle');
    } catch (e) {
      if (id !== request.current) return;
      setError(message(e));
      setStatus('error');
    }
  }, [hub.text, hub.placeId, filter, sort]);

  useEffect(() => {
    load(1);
    return () => void request.current++;
  }, [load]);

  useEffect(() => {
    if (status !== 'idle' || page.at >= page.total) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && load(page.at + 1), { rootMargin: '400px' });
    seen.observe(sentinel.current!);
    return () => seen.disconnect();
  }, [status, page, load]);

  const pickGame = (g?: { placeId: number; name: string }) =>
    useStore.setState({ hubQuery: { text: hub.text, placeId: g?.placeId, name: g?.name } });
  const clear = () => {
    setFilter('all');
    useStore.setState({ hubQuery: { text: '' } });
  };
  const cover = games[recents.find((r) => r.placeId === hub.placeId)?.universeId ?? 0]?.cover;
  // "Find more" can point at a game that has since left the recents list.
  const extra = hub.placeId && !recents.some((r) => r.placeId === hub.placeId) ? hub : null;

  return (
    <div className="hub">
      <aside className="side">
        <h3>Your games</h3>
        <button type="button" aria-current={!hub.placeId} onClick={() => pickGame()}>
          <span className="tile"><Icon name="universal" size={14} /></span><span>All games</span>
        </button>
        {extra?.name && <button type="button" aria-current><span className="tile">{extra.name[0]}</span><span>{extra.name}</span></button>}
        {recents.map((r) => (
          <button type="button" key={r.universeId} aria-current={hub.placeId === r.placeId} onClick={() => pickGame(r)}>
            <span className="tile">{games[r.universeId]?.cover ? <img src={games[r.universeId].cover} alt="" /> : r.name[0]}</span>
            <span>{r.name}</span>
          </button>
        ))}
        <button type="button" className="side-foot" onClick={() => openUrl('https://www.roblox.com/charts')}><Icon name="external" /><span>Browse Roblox</span></button>
      </aside>
      <div className="hub-main">
        <header className="card banner">
          {cover && <i style={{ backgroundImage: `url("${cover}")` }} />}
          <span className="tile">{cover ? <img src={cover} alt="" /> : <Icon name="universal" size={20} />}</span>
          <div>
            <h1>{hub.name ?? 'All games'}</h1>
            <p>{items.length ? `${`${page.total.toLocaleString('en-US')} pages`} of scripts from ScriptBlox` : 'Scripts from ScriptBlox'}</p>
          </div>
        </header>
        <div className="hub-tools glass">
          <Lens blur={7} depth={22} bend={100} />
          <div className="hub-bar">
            <Search value={text} onChange={setText} placeholder={hub.name ? `Search ${hub.name} scripts` : 'Search ScriptBlox'} />
            <Select label="Sort" value={sort} options={SORTS} onChange={setSort} icon="sort" />
            <Button icon="refresh" aria-label="Refresh" title="Refresh" onClick={() => load(1)} />
          </div>
          <div className="chips" role="group" aria-label="Filter">
            {FILTERS.map((f) => (
              <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
            ))}
            {items.length > 0 && <span>Page {page.at.toLocaleString('en')} of {page.total.toLocaleString('en')}</span>}
          </div>
        </div>
        <div className="hub-scroll">
          {status === 'error' && !items.length ? (
            <Empty icon="warning" title="ScriptBlox did not load" body={error}><Button icon="refresh" onClick={() => load(1)}>Try again</Button></Empty>
          ) : status === 'idle' && !items.length ? (
            <Empty icon="search" title="No scripts found" body="Try another word, or clear the filters."><Button onClick={clear}>Clear filters</Button></Empty>
          ) : (
            <div className="cards">
              {items.map((s) => <Card key={s.id} script={s} onOpen={() => setOpen(s)} />)}
              {(status === 'loading' || status === 'more') && Array.from({ length: status === 'loading' ? 9 : 3 }, (_, i) => (
                <div key={i} className="card script skeleton" />
              ))}
            </div>
          )}
          {status === 'error' && items.length > 0 && <Button icon="refresh" className="retry" onClick={() => load(page.at + 1)}>Could not load more, try again</Button>}
          <div ref={sentinel} />
        </div>
      </div>
      {open && <Detail script={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

const save = (s: HubScript) => toast(`Saved ${addFile(s.title, s.source).name} to your workspace`);
const openInEditor = (s: HubScript) => {
  const name = fileName(s.title);
  const existing = useStore.getState().files.find((f) => f.name === name && f.content === s.source);
  openTab((existing ?? addFile(name, s.source)).id);
};
const visit = (s: HubScript) => void openUrl(`${SITE}/script/${s.slug}`);

function Art({ script }: { script: HubScript }) {
  const [broken, setBroken] = useState(false);
  return script.image && !broken
    ? <img src={script.image} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} />
    : <b>{script.title.replace(/[^\p{L}\p{N}]/gu, '')[0] ?? '?'}</b>;
}

function Badges({ script: s, compact }: { script: HubScript; compact?: boolean }) {
  return (
    <>
      {s.verified && <span className="badge good" title="Verified"><Icon name="verified" size={compact ? 15 : 13} />{!compact && 'Verified'}</span>}
      {s.patched
        ? <span className="badge bad"><Icon name="warning" size={13} />Patched</span>
        : <span className="badge"><Icon name="key" size={13} />{s.key ? 'Key' : 'Keyless'}</span>}
    </>
  );
}

function Card({ script: s, onOpen }: { script: HubScript; onOpen: () => void }) {
  return (
    <article className="card script">
      <button type="button" className="script-open" onClick={onOpen} aria-label={`Details for ${s.title}`}>
        <span className="script-art"><Art script={s} /></span>
        <span className="script-text">
          <strong title={s.title}>{s.title}</strong>
          <span className="meta">{s.game}</span>
          <span className="stats"><Icon name="eye" size={12} />{count(s.views)}<Icon name="clock" size={12} />{ago(s.createdAt)}</span>
        </span>
        <span className="blurb">{s.description || (s.author ? `By ${s.author}` : 'No description')}</span>
      </button>
      <footer>
        <Badges script={s} compact />
        <Menu
          label={`More for ${s.title}`}
          className="btn ghost square small"
          items={[
            { label: 'Open in editor', icon: 'editor', onSelect: () => openInEditor(s) },
            { label: 'Save to workspace', icon: 'save', onSelect: () => save(s) },
            { label: 'Copy source', icon: 'copy', onSelect: () => void copy(s.source, 'Source') },
            { label: 'View on ScriptBlox', icon: 'external', onSelect: () => visit(s) },
          ]}
        >
          <Icon name="dots" />
        </Menu>
        <Button icon="play" className="small" onClick={() => run(s.title, s.source)}>Execute</Button>
      </footer>
    </article>
  );
}

function Detail({ script: s, onClose }: { script: HubScript; onClose: () => void }) {
  const lines = s.source.split('\n');
  return (
    <Modal label={s.title} className="detail" onClose={onClose}>
      <div className="detail-head">
        <span className="script-art"><Art script={s} /></span>
        <div>
          <h2>{s.title}</h2>
          <p>{[s.game, s.author && `by ${s.author}`].filter(Boolean).join(', ')}</p>
          <div className="badges"><Badges script={s} /></div>
        </div>
        <Button look="ghost" icon="close" aria-label="Close" onClick={onClose} />
      </div>
      <dl>
        <div><dt>Views</dt><dd>{count(s.views)}</dd></div>
        <div><dt>Likes</dt><dd>{count(s.likes)}</dd></div>
        <div><dt>Dislikes</dt><dd>{count(s.dislikes)}</dd></div>
        <div><dt>Created</dt><dd>{ago(s.createdAt, true)}</dd></div>
      </dl>
      {s.description && <p className="about">{s.description}</p>}
      <div className="source">
        <header>
          <Icon name="file" size={14} />Source<small>{lines.length} {lines.length === 1 ? 'line' : 'lines'}</small>
          <Button look="ghost" icon="copy" className="small" onClick={() => copy(s.source, 'Source')}>Copy</Button>
        </header>
        <pre>{lines.slice(0, 400).join('\n')}</pre>
      </div>
      <footer>
        <Button look="ghost" icon="external" aria-label="View on ScriptBlox" title="View on ScriptBlox" onClick={() => visit(s)} />
        <Button look="ghost" icon="save" aria-label="Save to workspace" title="Save to workspace" onClick={() => save(s)} />
        <Button icon="play" onClick={() => { onClose(); run(s.title, s.source); }}>Execute</Button>
        <Button look="primary" icon="pen" onClick={() => { onClose(); openInEditor(s); }}>Open in editor</Button>
      </footer>
    </Modal>
  );
}
