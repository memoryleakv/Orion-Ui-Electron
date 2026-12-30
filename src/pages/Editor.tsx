import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { Button, Empty, Icon, Menu, Search, Select } from '../components/ui';
import { clockSeconds, plural } from '../lib/format';
import { monaco, setEditorTheme } from '../lib/luau';
import {
  closeTab, copy, deleteFile, detach, draftFile, exportFile, importFile, launch, moveFile, moveTab, newScript, openFile, openTab, reattach, renameFile, run, useStore,
  type Folder, type Level, type ScriptFile, type Settings,
} from '../lib/store';
import { themeById } from '../lib/themes';

const FOLDERS: { id: Folder; name: string }[] = [
  { id: 'workspace', name: 'Workspace' },
  { id: 'autoexec', name: 'Auto Execute' },
];
/** Runs an action on the open script, including text typed a moment ago. */
const withOpen = (act: (f: ScriptFile) => void) => () => {
  const f = openFile();
  if (f) act(f);
};
const execute = withOpen((f) => run(f.name, f.content, f.id));

export default function Editor() {
  const files = useStore((s) => s.files);
  const tabs = useStore((s) => s.tabs);
  const activeTab = useStore((s) => s.activeTab);
  const client = useStore((s) => s.client);
  const detached = useStore((s) => s.detached);
  const shown = useStore((s) => s.page === 'editor');
  const caret = useRef<HTMLSpanElement>(null);
  const file = files.find((f) => f.id === activeTab);
  // Written straight to the page, so moving the caret does not render anything.
  const showCaret = useCallback((line: number, column: number) => {
    if (caret.current) caret.current.textContent = `Ln ${line}, Col ${column}`;
  }, []);

  return (
    <div className="editor">
      <Explorer files={files} active={activeTab} />
      <div className="editor-main">
        <div className="card code">
          <header className="code-bar">
            <Tabs tabs={tabs.map((id) => files.find((f) => f.id === id)).filter((f) => !!f)} active={activeTab} />
            {file && (
              <Menu
                label="Script actions"
                className="btn ghost square"
                items={[
                  { label: 'Open file', icon: 'import', hint: 'Ctrl O', onSelect: importFile },
                  { label: 'Export', icon: 'save', hint: 'Ctrl S', onSelect: withOpen((f) => void exportFile(f)) },
                  { label: 'Copy all', icon: 'copy', onSelect: withOpen((f) => void copy(f.content, 'Script')) },
                  null,
                  { label: 'Delete', icon: 'trash', danger: true, onSelect: () => deleteFile(file.id) },
                ]}
              >
                <Icon name="dots" />
              </Menu>
            )}
            <div className="run">
              <Menu
                label="Client"
                className="run-client"
                items={client
                  ? [{ label: 'Detach', icon: 'plug', danger: true, onSelect: detach }]
                  : [
                    ...(detached ? [{ label: 'Attach again', icon: 'plug' as const, onSelect: () => void reattach() }] : []),
                    { label: 'Launch Roblox', icon: 'rocket', onSelect: () => void launch() },
                  ]}
              >
                <i className={client ? 'dot on' : 'dot'} />
                <span>{client ? (client.name ?? 'Roblox') : 'No client'}</span>
                <Icon name="down" size={13} />
              </Menu>
              <button type="button" className="run-go" title="Ctrl+Enter" disabled={!file} onClick={execute}><Icon name="play" size={14} />Execute</button>
            </div>
          </header>
          {file ? <Code file={file} shown={shown} onCaret={showCaret} /> : (
            <Empty icon="editor" title="No script open" body="Pick one on the left, or start a new one.">
              <div className="inline"><Button look="primary" icon="plus" onClick={() => newScript()}>New script</Button><Button icon="folder" onClick={importFile}>Open file</Button></div>
            </Empty>
          )}
          {file && (
            <footer className="status">
              <span>{FOLDERS.find((f) => f.id === file.folder)!.name} / <b>{file.name}</b></span>
              <span ref={caret}>Ln 1, Col 1</span>
              <span>{plural(file.content.split('\n').length, 'line')}</span>
              <span>Luau</span>
            </footer>
          )}
        </div>
        <Console />
      </div>
    </div>
  );
}

function Tabs({ tabs, active }: { tabs: ScriptFile[]; active: string | null }) {
  const row = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // One highlight slides between the tabs.
  useLayoutEffect(() => {
    const el = row.current!;
    const place = () => {
      const tab = el.querySelector<HTMLElement>('[aria-selected="true"]');
      el.style.setProperty('--x', `${tab?.offsetLeft ?? 0}px`);
      el.style.setProperty('--w', `${tab?.offsetWidth ?? 0}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    for (const tab of el.querySelectorAll('[role="tab"]')) watch.observe(tab, { box: 'border-box' });
    return () => watch.disconnect();
  }, [tabs, active]);
  useEffect(() => {
    row.current!.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [active]);

  const shut = async (id: string, tab: HTMLElement) => {
    if (useStore.getState().settings.motion)
      await tab.animate([{ width: `${tab.offsetWidth}px` }, { width: '0', paddingInline: '0', opacity: 0 }], { duration: 150, easing: 'ease-out' }).finished;
    closeTab(id);
  };
  const over = (e: DragEvent<HTMLElement>, to: number) => {
    e.preventDefault();
    const from = tabs.findIndex((t) => t.id === dragging);
    if (from < 0 || from === to) return;
    // Swap once the pointer is past the middle, so tabs of different widths do not flicker.
    const box = e.currentTarget.getBoundingClientRect();
    const past = e.clientX > box.x + box.width / 2;
    if (past === to > from) moveTab(dragging!, to);
  };

  return (
    <div ref={row} className="tab-list" role="tablist" onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}>
      <i className="glide" />
      {tabs.map((f, i) => (
        <div
          key={f.id} role="tab" tabIndex={0} aria-selected={f.id === active} title={f.name}
          draggable data-dragging={f.id === dragging || undefined}
          onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragging(f.id); }}
          onDragOver={(e) => over(e, i)}
          onDragEnd={() => setDragging(null)}
          onClick={() => openTab(f.id)}
          onKeyDown={(e) => e.key === 'Enter' && openTab(f.id)}
          onAuxClick={(e) => e.button === 1 && shut(f.id, e.currentTarget)}
        >
          <span>{f.name}</span>
          <button type="button" aria-label={`Close ${f.name}`} onClick={(e) => { e.stopPropagation(); shut(f.id, e.currentTarget.parentElement!); }}><Icon name="close" size={12} /></button>
        </div>
      ))}
      <Button look="ghost" icon="plus" className="small" aria-label="New script" title="New script (Ctrl+N)" onClick={() => newScript()} />
    </div>
  );
}

function Explorer({ files, active }: { files: ScriptFile[]; active: string | null }) {
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Folder[]>([]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const q = query.toLowerCase();
  return (
    <aside className="side explorer">
      <Search value={query} onChange={setQuery} placeholder="Search scripts" />
      {FOLDERS.map((folder) => {
        const inside = files.filter((f) => f.folder === folder.id && f.name.toLowerCase().includes(q));
        const open = !!q || !closed.includes(folder.id);
        return (
          <section key={folder.id}>
            <header>
              <button type="button" aria-expanded={open} onClick={() => setClosed((c) => (c.includes(folder.id) ? c.filter((x) => x !== folder.id) : [...c, folder.id]))}>
                <Icon name={open ? 'down' : 'right'} size={13} />
                <Icon name={open ? 'folderOpen' : 'folder'} />
                <span>{folder.name}</span>
                <small>{inside.length}</small>
              </button>
              <Button look="ghost" icon="plus" className="small" aria-label={`New script in ${folder.name}`} title="New script" onClick={() => newScript(folder.id)} />
            </header>
            {open && (
              <ul>
                {inside.map((f) => (
                  <li key={f.id} className={f.id === active ? 'on' : ''}>
                    {renaming === f.id ? (
                      <input
                        autoFocus
                        defaultValue={f.name}
                        aria-label="Script name"
                        onFocus={(e) => e.target.setSelectionRange(0, f.name.lastIndexOf('.'))}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') e.currentTarget.value = f.name;
                          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const name = e.target.value.trim();
                          if (name && name !== f.name) renameFile(f.id, name);
                          setRenaming(null);
                        }}
                      />
                    ) : (
                      <>
                        <button type="button" onClick={() => openTab(f.id)} onDoubleClick={() => setRenaming(f.id)} title={f.name}><Icon name="file" size={14} /><span>{f.name}</span></button>
                        <Menu
                          label={`More for ${f.name}`}
                          className="btn ghost square small"
                          align="start"
                          items={[
                            { label: 'Rename', icon: 'pen', onSelect: () => setRenaming(f.id) },
                            { label: folder.id === 'workspace' ? 'Move to Auto Execute' : 'Move to Workspace', icon: 'folder', onSelect: () => moveFile(f.id, folder.id === 'workspace' ? 'autoexec' : 'workspace') },
                            { label: 'Export', icon: 'save', onSelect: () => void exportFile(f) },
                            null,
                            { label: 'Delete', icon: 'trash', danger: true, onSelect: () => deleteFile(f.id) },
                          ]}
                        >
                          <Icon name="dots" />
                        </Menu>
                      </>
                    )}
                  </li>
                ))}
                {!inside.length && <li className="none">{q ? 'No match' : 'Empty'}</li>}
              </ul>
            )}
          </section>
        );
      })}
    </aside>
  );
}

// Kept outside React so undo history and scroll position survive closing and reopening a tab.
const models = new Map<string, { model: monaco.editor.ITextModel; view: monaco.editor.ICodeEditorViewState | null }>();

const WHITESPACE: Record<string, 'none' | 'selection' | 'all'> = { None: 'none', Selection: 'selection', All: 'all' };
const SPACING: Record<string, number> = { Compact: 1.45, Normal: 1.7, Relaxed: 2 };
const editorOptions = (s: Settings): monaco.editor.IEditorOptions => ({
  fontSize: s.fontSize,
  lineHeight: SPACING[s.lineSpacing],
  renderWhitespace: WHITESPACE[s.whitespace],
  quickSuggestions: s.autocomplete,
  suggestOnTriggerCharacters: s.autocomplete,
  lineNumbers: s.lineNumbers ? 'on' : 'off',
  minimap: { enabled: s.minimap, renderCharacters: false },
  renderLineHighlight: s.lineHighlight ? 'all' : 'none',
  guides: { indentation: s.indentGuides, bracketPairs: s.indentGuides ? 'active' : false },
  wordWrap: s.wordWrap ? 'on' : 'off',
  cursorSmoothCaretAnimation: s.motion ? 'on' : 'off',
  smoothScrolling: s.motion,
});

function Code({ file, shown, onCaret }: { file: ScriptFile; shown: boolean; onCaret: (line: number, column: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor>(null);
  const settings = useStore((s) => s.settings);

  useEffect(() => {
    const ed = (editor.current = monaco.editor.create(box.current!, {
      model: null,
      theme: 'orion',
      automaticLayout: true,
      fontFamily: '"Inter Variable", "Segoe UI", sans-serif',
      // Digits of equal width keep numbers lined up in a proportional font.
      fontLigatures: '"tnum", "calt"',
      letterSpacing: 0.2,
      padding: { top: 12, bottom: 24 },
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 14,
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      overviewRulerBorder: false,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
      cursorBlinking: 'smooth',
      cursorWidth: 2,
      mouseWheelZoom: true,
      tabSize: 4,
      fixedOverflowWidgets: true,
      stickyScroll: { enabled: false },
      suggestLineHeight: 28,
      suggest: { showStatusBar: false, preview: true },
      unicodeHighlight: { ambiguousCharacters: false },
    }));
    const subs = [
      ed.onDidChangeCursorPosition((e) => onCaret(e.position.lineNumber, e.position.column)),
      ed.onDidChangeModelContent(() => {
        const model = ed.getModel();
        const id = [...models].find(([, m]) => m.model === model)?.[0];
        if (id && model) draftFile(id, () => model.getValue());
      }),
    ];
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, execute);
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, withOpen((f) => void exportFile(f)));
    // Monaco measures characters once, so measure again when the font arrives.
    document.fonts.load('13px "Inter Variable"').then(() => monaco.editor.remeasureFonts());
    return () => {
      subs.forEach((s) => s.dispose());
      ed.dispose();
    };
  }, [onCaret]);

  // The model owns the text once it exists, so this only follows the open file.
  useEffect(() => {
    const ed = editor.current!;
    const entry = models.get(file.id) ?? { model: monaco.editor.createModel(file.content, 'luau'), view: null };
    models.set(file.id, entry);
    ed.setModel(entry.model);
    if (entry.view) ed.restoreViewState(entry.view);
    const p = ed.getPosition();
    if (p) onCaret(p.lineNumber, p.column);
    ed.focus();
    if (useStore.getState().settings.motion)
      box.current!.animate([{ opacity: 0.2, translate: '0 5px' }, { opacity: 1, translate: '0' }], { duration: 190, easing: 'ease-out' });
    return () => {
      entry.view = ed.saveViewState() ?? entry.view;
      if (!useStore.getState().files.some((f) => f.id === file.id)) {
        entry.model.dispose();
        models.delete(file.id);
      }
    };
  }, [file.id, onCaret]);
  useEffect(() => {
    if (shown) editor.current!.focus();
  }, [shown]);

  useEffect(() => setEditorTheme(themeById(settings.theme)), [settings.theme, settings.customThemes]);
  useEffect(() => {
    editor.current!.updateOptions(editorOptions(settings));
    for (const { model } of models.values())
      model.updateOptions({ bracketColorizationOptions: { enabled: settings.bracketColors, independentColorPoolPerBracketType: false } });
  }, [settings, file.id]);

  return <div ref={box} className="monaco" />;
}

const LEVELS: { value: 'all' | Level; label: string }[] = [
  { value: 'all', label: 'All levels' },
  { value: 'output', label: 'Output' },
  { value: 'info', label: 'Info' },
  { value: 'warn', label: 'Warnings' },
  { value: 'error', label: 'Errors' },
];

function Console() {
  const log = useStore((s) => s.log);
  const { timestamps, autoScroll } = useStore((s) => s.settings);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<'all' | Level>('all');
  const [height, setHeight] = useState(180);
  const [open, setOpen] = useState(true);
  const [dragging, setDragging] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = useMemo(
    () => log.filter((l) => (level === 'all' || l.level === level) && l.text.toLowerCase().includes(query.toLowerCase())),
    [log, level, query],
  );
  const tally = (l: Level) => log.filter((x) => x.level === l).length;

  useEffect(() => {
    if (autoScroll) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [shown, autoScroll, open]);

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { movementY } = e;
    setHeight((h) => Math.min(innerHeight - 320, Math.max(110, h - movementY)));
  };
  return (
    <section className="card console" data-dragging={dragging || undefined} style={{ height: open ? height : 44 }} aria-label="Console">
      {open && <div className="grip" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); }} onPointerMove={drag} onLostPointerCapture={() => setDragging(false)} />}
      <header>
        <strong>Console</strong>
        <Search value={query} onChange={setQuery} placeholder="Filter" />
        <span className="tally" title="Errors"><Icon name="error" size={14} />{tally('error')}</span>
        <span className="tally warn" title="Warnings"><Icon name="warning" size={14} />{tally('warn')}</span>
        <Select label="Level" value={level} options={LEVELS} onChange={setLevel} />
        <Button look="ghost" icon="copy" aria-label="Copy console" title="Copy" disabled={!shown.length} onClick={() => copy(shown.map((l) => `${clockSeconds(l.at)} ${l.text}`).join('\n'), 'Console')} />
        <Button look="ghost" icon="trash" aria-label="Clear console" title="Clear" disabled={!log.length} onClick={() => useStore.setState({ log: [] })} />
        <button type="button" className={`btn ghost square ${open ? '' : 'up'}`} aria-label={open ? 'Collapse console' : 'Expand console'} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="down" /></button>
      </header>
      <ul ref={list} inert={!open}>
        {shown.map((l) => <li key={l.id} className={l.level}>{timestamps && <time>{clockSeconds(l.at)}</time>}<span>{l.text}</span></li>)}
        {!shown.length && <li className="none">{log.length ? 'Nothing matches the filter.' : 'Output from your scripts shows up here.'}</li>}
      </ul>
    </section>
  );
}
