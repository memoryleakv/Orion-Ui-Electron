import { useEffect, useState } from 'react';
import { change, useStore } from '../lib/store';
import { applyTheme, buildTheme, contrast, paintTheme, type Theme } from '../lib/themes';
import { Button, Modal } from './ui';

const COLORS = [
  ['bg', 'Background'],
  ['card', 'Panels'],
  ['text', 'Text'],
  ['accent', 'Accent'],
] as const;

/** Edits a copy of `start` and shows it on the whole app while it is open. */
export function ThemeEditor({ start, onClose }: { start: Theme; onClose: () => void }) {
  const [draft, setDraft] = useState(start);
  const theme = buildTheme(draft);
  const exists = useStore((s) => s.settings.customThemes.some((t) => t.id === start.id));
  useEffect(() => paintTheme(buildTheme(draft), 'theme'), [draft]);
  useEffect(() => () => {
    const { theme: id, accent } = useStore.getState().settings;
    applyTheme(id, accent);
  }, []);

  const others = () => useStore.getState().settings.customThemes.filter((t) => t.id !== start.id);
  const save = () => {
    change({ customThemes: [...others(), { ...theme, name: draft.name.trim() || 'My theme' }], theme: draft.id, accent: 'theme' });
    onClose();
  };
  const remove = () => {
    change({ customThemes: others(), ...(useStore.getState().settings.theme === start.id && { theme: 'orion' }) });
    onClose();
  };

  return (
    <Modal label={exists ? 'Edit theme' : 'New theme'} className="small theme-editor" onClose={onClose}>
      <h2>{exists ? 'Edit theme' : 'New theme'}</h2>
      <p>Orion works out the shades in between.</p>
      <label className="field">
        <span>Name</span>
        <div className="input"><input value={draft.name} maxLength={24} autoFocus onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
      </label>
      <div className="swatches">
        {COLORS.map(([key, label]) => (
          <label key={key}>
            <input type="color" value={draft[key]} aria-label={label} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            <span>{label}</span>
            <code>{draft[key]}</code>
          </label>
        ))}
      </div>
      {contrast(draft.text, draft.card) < 4.5 && <p className="hint">Text is hard to read on these panels.</p>}
      <footer>
        {exists && <Button look="danger" onClick={remove}>Delete</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button look="primary" onClick={save}>Save</Button>
      </footer>
    </Modal>
  );
}
