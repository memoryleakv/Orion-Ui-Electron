import { useEffect, useRef, useState } from 'react';
import type { IconName } from '../lib/icons.gen';
import {
  cancelLaunch, closeLaunch, findScripts, go, launch, launchReady, newScript, openSettings, openTab, useStore, type State,
} from '../lib/store';
import { SECTIONS } from '../pages/Settings';
import { Lens } from './Lens';
import { Button, Icon, Modal } from './ui';

export function LaunchModal() {
  const { target, steps, step, error, blocked } = useStore((s) => s.launch)!;
  const ready = useStore((s) => launchReady(s.launch));
  // Once Roblox is connected, putting the dialog away leaves it running.
  const connected = step > 1;
  const dismiss = ready || error || blocked || connected ? closeLaunch : cancelLaunch;
  if (blocked)
    return (
      <Modal label="Roblox is already open" className="small" onClose={dismiss}>
        <h2>Roblox is already open</h2>
        <p>{blocked.inGame ? 'Orion can only connect to one Roblox at a time. Closing it takes you out of the game you are in.' : 'It is still running in the background, in the tray, and keeps the new one from connecting.'}</p>
        <footer>
          <Button onClick={dismiss}>Cancel</Button>
          <Button look="primary" autoFocus onClick={() => { closeLaunch(); launch(target, [blocked.pid]); }}>Close it and launch</Button>
        </footer>
      </Modal>
    );
  return (
    <Modal label="Launching Roblox" className="launch" onClose={dismiss}>
      <h2>{error ? 'Roblox did not start' : ready ? 'Roblox is ready' : `Launching ${target.name ?? 'Roblox'}`}</h2>
      <p>{error ?? (ready ? (target.placeId ? 'You are in the game. Continue to run your scripts.' : 'Join a game in Roblox, then run your scripts.') : 'Roblox opens in its own window.')}</p>
      <div className={`bar ${ready ? 'done' : ''}`}><i style={{ width: `${(Math.min(step + (ready ? 0 : 0.5), steps.length) / steps.length) * 100}%` }} /></div>
      <ol>
        {steps.map((label, i) => (
          <li key={label} className={i < step ? 'done' : i === step ? 'now' : ''}>
            {i < step ? <Icon name="check" /> : i === step ? (error ? <Icon name="error" /> : <i className="spinner" />) : <i className="dot" />}
            {label}
          </li>
        ))}
      </ol>
      <footer>
        {error && <Button look="primary" onClick={() => { closeLaunch(); launch(target); }}>Try again</Button>}
        {ready
          ? <Button look="primary" autoFocus onClick={() => { closeLaunch(); go('editor'); }}>Continue</Button>
          : <Button onClick={dismiss}>{error ? 'Close' : connected ? 'Hide' : 'Cancel'}</Button>}
      </footer>
    </Modal>
  );
}

export function Confirm({ title, body, action, run }: NonNullable<State['confirm']>) {
  const close = () => useStore.setState({ confirm: null });
  return (
    <Modal label={title} className="small" onClose={close}>
      <h2>{title}</h2>
      <p>{body}</p>
      <footer>
        <Button onClick={close}>Cancel</Button>
        <Button look="danger" autoFocus onClick={() => { close(); run(); }}>{action}</Button>
      </footer>
    </Modal>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`glass ${t.tone}`}><Lens blur={5} /><Icon name={t.tone === 'ok' ? 'checkCircle' : 'error'} />{t.text}</div>
      ))}
    </div>
  );
}

interface Command { label: string; group: string; icon: IconName; run: () => void }

/** Ctrl+K: pages, scripts, games, settings, or a ScriptBlox search for whatever was typed. */
export function Palette() {
  const files = useStore((s) => s.files);
  const recents = useStore((s) => s.recents);
  const client = useStore((s) => s.client);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const close = () => useStore.setState({ palette: false });

  const all: Command[] = [
    ...(client ? [] : [{ label: 'Launch Roblox', group: 'Action', icon: 'play' as const, run: () => launch() }]),
    { label: 'New script', group: 'Action', icon: 'plus', run: () => newScript() },
    ...files.map((f): Command => ({ label: f.name, group: 'Script', icon: 'file', run: () => openTab(f.id) })),
    ...recents.map((r): Command => ({ label: `Join ${r.name}`, group: 'Game', icon: 'gamepad', run: () => launch(r) })),
    ...SECTIONS.map((s): Command => ({ label: `${s.name} settings`, group: 'Settings', icon: s.icon, run: () => openSettings(s.id) })),
  ];
  const q = query.trim().toLowerCase();
  const found = all.filter((c) => c.label.toLowerCase().includes(q));
  if (q) found.push({ label: `Search ScriptBlox for "${query.trim()}"`, group: 'Script hub', icon: 'scripts', run: () => findScripts({ text: query.trim() }) });

  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  const pick = (c?: Command) => {
    if (!c) return;
    close();
    c.run();
  };

  return (
    <Modal label="Search Orion" className="palette" onClose={close}>
      <label>
        <Icon name="search" size={18} />
        <input
          autoFocus
          value={query}
          placeholder="Search scripts, games and settings"
          aria-label="Search scripts, games and settings"
          onChange={(e) => { setQuery(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') pick(found[at]);
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            setAt((at + step + found.length) % found.length);
          }}
        />
      </label>
      <ul ref={list}>
        {found.map((c, i) => (
          <li key={c.group + c.label + i}>
            <button type="button" tabIndex={-1} className={i === at ? 'on' : ''} onMouseMove={() => setAt(i)} onClick={() => pick(c)}>
              <Icon name={c.icon} />
              <span>{c.label}</span>
              <small>{c.group}</small>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}