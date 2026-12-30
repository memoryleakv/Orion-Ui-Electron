import { host } from '../lib/host';
import { Lens } from './Lens';

const Glyph = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);

/** Orion's own window buttons: a glass capsule whose glyphs act out what they do. */
export function WindowControls({ maximized, onMaximize, onClose = host.close }: { maximized?: boolean; onMaximize?: () => void; onClose?: () => void }) {
  return (
    <div className="controls glass">
      <Lens blur={3} depth={14} bend={70} />
      <button type="button" className="min" aria-label="Minimize" onClick={host.minimize}><Glyph><path d="M3 7h8" /></Glyph></button>
      {onMaximize && (
        <button type="button" className={maximized ? 'max on' : 'max'} aria-label={maximized ? 'Restore' : 'Maximize'} onClick={onMaximize}>
          <Glyph><path d="M8 3h3v3" /><path d="M6 11H3V8" /></Glyph>
        </button>
      )}
      <button type="button" className="close" aria-label="Close" onClick={onClose}><Glyph><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></Glyph></button>
    </div>
  );
}
