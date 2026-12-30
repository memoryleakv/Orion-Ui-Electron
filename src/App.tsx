import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Confirm, LaunchModal, Palette, Toasts } from './components/overlays';
import { glassPanels } from './components/Lens';
import { Backdrop } from './components/Scene';
import { Titlebar } from './components/Titlebar';
import { host } from './lib/host';
import { closeTab, detach, go, hasScene, importFile, loadGates, loadVersions, newScript, useStore, watchClient, type Page } from './lib/store';
import { Accounts } from './pages/Accounts';
import { Home } from './pages/Home';
import { Scripts } from './pages/Scripts';
import { Settings } from './pages/Settings';

const Editor = lazy(() => import('./pages/Editor'));
const PAGES: Record<Page, React.ComponentType> = { home: Home, editor: Editor, scripts: Scripts, accounts: Accounts, settings: Settings };
const STATUS: Record<Page, string> = { home: 'On the home page', editor: 'Editing a script', scripts: 'Browsing scripts', accounts: 'Managing accounts', settings: 'In settings' };
const STARTED = Date.now();
const ORDER: Page[] = ['home', 'editor', 'scripts', 'accounts', 'settings'];

export function App() {
  const page = useStore((s) => s.page);
  const launch = useStore((s) => s.launch);
  const confirm = useStore((s) => s.confirm);
  const palette = useStore((s) => s.palette);
  const client = useStore((s) => s.client);
  const { discord, discordGame } = useStore((s) => s.settings);
  const glass = useStore((s) => s.settings.glass);
  const scene = useStore((s) => hasScene(s.settings));
  const [opened, setOpened] = useState<Page[]>([page]);
  const views = useRef<Partial<Record<Page, HTMLElement | null>>>({});
  const last = useRef(page);

  // A page stays loaded once it was opened, so coming back never reloads images or loses your place.
  useEffect(() => setOpened((o) => (o.includes(page) ? o : [...o, page])), [page]);
  // Monaco is large, so it loads by itself once the first page has settled.
  useEffect(() => {
    const t = setTimeout(() => setOpened((o) => (o.includes('editor') ? o : [...o, 'editor'])), 1500);
    return () => clearTimeout(t);
  }, []);
  // Growing into place can never make a page wider than the window, unlike sliding.
  useLayoutEffect(() => {
    if (last.current === page) return;
    last.current = page;
    if (useStore.getState().settings.motion)
      views.current[page]?.lastElementChild?.animate([{ scale: 0.988 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, [page]);
  // Without a background only Home has something behind its cards.
  useEffect(() => (glass ? glassPanels(scene ? '.app .card, .app .side' : '.page-home .card') : undefined), [glass, scene]);
  // The module's own overlay can flip its switches too, so read them again on return.
  useEffect(() => {
    loadGates();
    addEventListener('focus', loadGates);
    return () => removeEventListener('focus', loadGates);
  }, []);
  useEffect(watchClient, []);
  useEffect(() => {
    loadVersions();
    const t = setInterval(loadVersions, 15 * 60_000);
    return () => clearInterval(t);
  }, []);

  // Script names are never shared, and the game only while that setting is on.
  useEffect(() => {
    const state = client ? (discordGame && client.name ? `In ${client.name}` : 'In Roblox') : 'No client attached';
    host.setPresence(discord ? { details: STATUS[page], state, since: STARTED } : null).catch(() => {});
  }, [page, client, discord, discordGame]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      const s = useStore.getState();
      const act =
        key === 'k' ? () => useStore.setState({ palette: true })
        : key === 'n' ? () => newScript()
        : key === 'o' ? importFile
        : key === 'w' ? () => s.page === 'editor' && s.activeTab && closeTab(s.activeTab)
        : key === 'd' && e.shiftKey && s.client ? detach
        : ORDER[Number(key) - 1] ? () => go(ORDER[Number(key) - 1])
        : null;
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    };
    // Capture, so Monaco does not swallow the shortcuts.
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div className="app">
      <Backdrop />
      <Titlebar />
      {ORDER.filter((p) => p === page || opened.includes(p)).map((p) => {
        const View = PAGES[p];
        return (
          <main key={p} ref={(el) => void (views.current[p] = el)} className={`page page-${p}`} data-away={p !== page || undefined}>
            <Suspense fallback={<div className="loading">Opening the editor</div>}><View /></Suspense>
          </main>
        );
      })}
      {launch && <LaunchModal />}
      {confirm && <Confirm {...confirm} />}
      {palette && <Palette />}
      <Toasts />
    </div>
  );
}
