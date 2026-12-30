import { useEffect, useState, type FormEvent } from 'react';
import { Button, Empty, Icon, Menu, Modal, Search, Toggle } from '../components/ui';
import { ago, cleanName, count, message, plural } from '../lib/format';
import { host, type Game } from '../lib/host';
import { change, copy, launch, loadGames, openUrl, toast, useStore } from '../lib/store';

export function Accounts() {
  const accounts = useStore((s) => s.accounts);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const q = query.toLowerCase();
  const shown = accounts.filter((a) => a.name.toLowerCase().includes(q) || a.displayName.toLowerCase().includes(q));

  return (
    <div className="accounts">
      <div className="accounts-main">
        <div className="page-head">
          <div>
            <h1>Roblox accounts</h1>
            <p>{accounts.length ? `${plural(accounts.length, 'account')}. The main one is used when you join.` : 'Keep the accounts you play on in one place.'}</p>
          </div>
          {accounts.length > 0 && <Button look="primary" icon="plus" onClick={() => setAdding(true)}>Add account</Button>}
        </div>
        {accounts.length > 3 && <Search value={query} onChange={setQuery} placeholder="Search accounts" />}
        {!accounts.length ? (
          <div className="card">
            <Empty icon="accounts" title="No accounts yet" body="Add a Roblox account by username.">
              <Button look="primary" icon="plus" onClick={() => setAdding(true)}>Add account</Button>
            </Empty>
          </div>
        ) : !shown.length ? <Empty icon="search" title="No match" body={`No account matches "${query}".`} /> : (
          <ul className="card people">
            {shown.map((a) => (
              <li key={a.id}>
                {a.avatar ? <img src={a.avatar} alt="" /> : <span className="face">{a.displayName[0]}</span>}
                <div><strong>{a.displayName}</strong><small>@{a.name}, added {ago(a.addedAt)}</small></div>
                {a === accounts[0] && <span className="badge good"><Icon name="check" size={13} />Main</span>}
                <Menu
                  label={`More for ${a.displayName}`}
                  className="btn ghost square"
                  items={[
                    ...(a === accounts[0] ? [] : [{ label: 'Make main', icon: 'user' as const, onSelect: () => useStore.setState((s) => ({ accounts: [a, ...s.accounts.filter((x) => x.id !== a.id)] })) }]),
                    { label: 'View profile', icon: 'external', onSelect: () => void openUrl(`https://www.roblox.com/users/${a.id}/profile`) },
                    { label: 'Copy user ID', icon: 'copy', onSelect: () => void copy(String(a.id), 'User ID') },
                    null,
                    { label: 'Remove', icon: 'trash', danger: true, onSelect: () => useStore.setState((s) => ({ accounts: s.accounts.filter((x) => x.id !== a.id) })) },
                  ]}
                >
                  <Icon name="dots" />
                </Menu>
              </li>
            ))}
          </ul>
        )}
      </div>
      <JoinPanel />
      {adding && <AddAccount onClose={() => setAdding(false)} />}
    </div>
  );
}

function AddAccount({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const wanted = name.trim().replace(/^@/, '');
    if (!wanted) return setError('Enter a Roblox username');
    setBusy(true);
    try {
      const user = await host.user(wanted);
      if (!user) return setError(`No Roblox user is called ${wanted}`);
      if (useStore.getState().accounts.some((a) => a.id === user.id)) return setError(`${user.name} is already added`);
      useStore.setState((s) => ({ accounts: [...s.accounts, { ...user, addedAt: Date.now() }] }));
      toast(`Added ${user.displayName}`);
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal label="Add account" className="small" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Add account</h2>
        <p>Orion looks up the public profile. It never asks for your Roblox password.</p>
        <label className="field">
          <span>Roblox username</span>
          <div className={error ? 'input bad' : 'input'}>
            <Icon name="user" />
            <input autoFocus value={name} spellCheck={false} placeholder="Username" onChange={(e) => { setName(e.target.value); setError(''); }} />
          </div>
          {error && <em role="alert">{error}</em>}
        </label>
        <footer>
          <Button onClick={onClose}>Cancel</Button>
          <Button look="primary" type="submit" disabled={busy}>{busy ? 'Looking up' : 'Add'}</Button>
        </footer>
      </form>
    </Modal>
  );
}

/** Accepts a place ID, a roblox.com link, or the name of a recent game. */
function JoinPanel() {
  const { settings, recents, launch: launching } = useStore();
  const [text, setText] = useState('');
  const [game, setGame] = useState<Game | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setGame(null);
    const q = text.trim();
    setNote(q ? 'Looking it up' : 'Look up a game to see it here');
    if (!q) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const id = /games\/(\d+)/.exec(q)?.[1] ?? (/^\d+$/.test(q) ? q : null);
        const recent = recents.find((r) => r.name.toLowerCase().includes(q.toLowerCase()));
        const universe = id ? await host.universeOf(Number(id)) : recent?.universeId;
        if (!universe) throw new Error(id ? 'No game has that place ID' : 'Paste a place ID or a Roblox link');
        await loadGames([universe]);
        const found = useStore.getState().games[universe];
        if (!found) throw new Error('Roblox did not return that game');
        if (live) setGame(found);
      } catch (e) {
        if (live) setNote(message(e));
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, recents]);

  const join = () => game && launch({ placeId: game.placeId, universeId: game.universeId, name: cleanName(game.name) });
  return (
    <aside className="card join">
      <h3>Join a game</h3>
      <Search value={text} onChange={setText} placeholder="Place ID, link or recent game" />
      <div className="join-preview">
        {game ? (
          <>
            {game.cover && <img src={game.cover} alt="" />}
            <strong>{cleanName(game.name)}</strong>
            <small>{game.creator}, {count(game.playing)} playing</small>
          </>
        ) : <p>{note}</p>}
      </div>
      <div className="join-row"><span>Join with</span><b>Your Roblox login</b></div>
      <div className="join-row"><span>Rejoin the same server</span><Toggle label="Rejoin the same server" on={settings.sameServer} onChange={(sameServer) => change({ sameServer })} /></div>
      <Button look="primary" icon="play" className="wide" disabled={!game || !!launching} onClick={join}>Join</Button>
    </aside>
  );
}
