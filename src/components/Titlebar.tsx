import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { VERSION } from '../lib/backend';
import { host } from '../lib/host';
import type { IconName } from '../lib/icons.gen';
import { go, useStore, type Page } from '../lib/store';
import { Lens } from './Lens';
import { Icon, Logo } from './ui';
import { WindowControls } from './WindowControls';

const TABS: { page: Page; label: string; icon: IconName }[] = [
  { page: 'home', label: 'Home', icon: 'home' },
  { page: 'editor', label: 'Editor', icon: 'editor' },
  { page: 'scripts', label: 'Scripts', icon: 'scripts' },
  { page: 'accounts', label: 'Accounts', icon: 'accounts' },
  { page: 'settings', label: 'Settings', icon: 'settings' },
];

export function Titlebar() {
  const page = useStore((s) => s.page);
  const account = useStore((s) => s.accounts[0]);
  const overArt = useStore((s) => s.page === 'home' && s.heroArt.length > 0);
  const [maximized, setMaximized] = useState(false);
  const drop = useRef<HTMLElement>(null);
  const at = TABS.findIndex((t) => t.page === page);
  const was = useRef(at);
  useEffect(() => host.onWindowState(setMaximized), []);

  // The droplet stretches while it travels and settles when it lands.
  useEffect(() => {
    const far = Math.abs(at - was.current);
    was.current = at;
    if (!far || !useStore.getState().settings.motion) return;
    drop.current!.animate(
      [{ scale: '1 1' }, { scale: `${1.12 + far * 0.08} 0.8`, offset: 0.3 }, { scale: '0.94 1.08', offset: 0.65 }, { scale: '1 1' }],
      { duration: 560, easing: 'ease-out' },
    );
  }, [at]);

  const close = () => {
    const s = useStore.getState();
    if (!s.settings.confirmClose || !s.client) return host.close();
    useStore.setState({ confirm: { title: 'Close Orion?', body: 'A client is still attached. Closing Orion detaches it.', action: 'Close', run: host.close } });
  };

  return (
    <header className={overArt ? 'titlebar over-art' : 'titlebar'}>
      <div className="drag" />
      <div className="titlebar-side">
        <Logo height={16} />
        <span className="version">{VERSION}</span>
      </div>
      <nav aria-label="Main" className="glass">
        <Lens blur={3} depth={19} bend={96} />
        {TABS.map((t) => (
          <button type="button" key={t.page} aria-current={page === t.page ? 'page' : undefined} onClick={() => go(t.page)}>
            <Icon name={t.icon} size={15} />
            {t.label}
          </button>
        ))}
        <i ref={drop} className="drop glass" style={{ '--at': at } as CSSProperties}><Lens blur={0} depth={9} bend={15} /></i>
      </nav>
      <div className="titlebar-side end">
        <button type="button" className="bar-btn glass" aria-label="Search (Ctrl+K)" title="Search (Ctrl+K)" onClick={() => useStore.setState({ palette: true })}>
          <Lens blur={3} depth={14} bend={70} />
          <Icon name="search" size={16} />
        </button>
        {account && (
          <button type="button" className="avatar" aria-label="Roblox accounts" title={account.displayName} onClick={() => go('accounts')}>
            {account.avatar ? <img src={account.avatar} alt="" /> : account.displayName[0].toUpperCase()}
          </button>
        )}
        <WindowControls maximized={maximized} onMaximize={host.maximize} onClose={close} />
      </div>
    </header>
  );
}
