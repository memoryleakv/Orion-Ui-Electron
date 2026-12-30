import { useEffect, useId, useRef, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Lens } from './Lens';
import { ICONS, type IconName } from '../lib/icons.gen';

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; look?: 'primary' | 'soft' | 'ghost' | 'danger' };
export function Button({ icon, look = 'soft', className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn ${look} ${children ? '' : 'square'} ${className}`} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />;
}

export function Slider({ label, value, max, unit, onChange }: { label: string; value: number; max: number; unit: string; onChange: (n: number) => void }) {
  return (
    <div className="slider">
      <input type="range" aria-label={label} min={0} max={max} value={value} style={{ '--at': `${(value / max) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{value}{unit}</output>
    </div>
  );
}

export interface MenuItem {
  label: string;
  icon?: IconName;
  image?: string;
  hint?: string;
  danger?: boolean;
  checked?: boolean;
  onSelect: () => void;
}
interface MenuProps {
  label: string;
  items: (MenuItem | null)[];
  children: ReactNode;
  className?: string;
  align?: 'start' | 'end';
}
/** A button with a menu. `null` in items draws a divider. */
export function Menu({ label, items, children, className = 'btn soft square', align = 'end' }: MenuProps) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const options = () => [...list.current!.querySelectorAll<HTMLButtonElement>('button')];
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = options();
    all.at((all.indexOf(document.activeElement as HTMLButtonElement) + step) % all.length)?.focus();
  };
  return (
    <>
      <button type="button" className={className} popoverTarget={id} aria-label={label} aria-haspopup="menu" onClick={(e) => e.stopPropagation()}>
        {children}
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className={`menu ${align}`}
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        onToggle={(e) => e.newState === 'open' && (options().find((b) => b.ariaChecked === 'true') ?? options()[0])?.focus()}
      >
        <Lens blur={7} depth={18} bend={80} />
        {items.map((item, i) =>
          item ? (
            <button
              type="button"
              key={item.label}
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              className={item.danger ? 'danger' : ''}
              onClick={() => {
                list.current?.hidePopover();
                item.onSelect();
              }}
            >
              {item.image ? <img src={item.image} alt="" width={16} height={16} /> : item.icon && <Icon name={item.icon} />}
              <span>{item.label}</span>
              {item.hint && <small>{item.hint}</small>}
              {item.checked && <Icon name="check" />}
            </button>
          ) : (
            <hr key={i} />
          ),
        )}
      </div>
    </>
  );
}

export function Select<T extends string | number>({ label, value, options, onChange, icon }: {
  label: string;
  value: T;
  options: { value: T; label: string; image?: string }[];
  onChange: (value: T) => void;
  icon?: IconName;
}) {
  const chosen = options.find((o) => o.value === value) ?? options[0];
  return (
    <Menu
      label={`${label}: ${chosen.label}`}
      className="btn soft select"
      items={options.map((o) => ({ label: o.label, image: o.image, checked: o.value === value, onSelect: () => onChange(o.value) }))}
    >
      {chosen.image ? <img src={chosen.image} alt="" width={16} height={16} /> : icon && <Icon name={icon} />}
      <span>{chosen.label}</span>
      <Icon name="down" size={14} />
    </Menu>
  );
}

export function Search({ value, onChange, placeholder, autoFocus }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="search">
      <Icon name="search" size={15} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} spellCheck={false} autoFocus={autoFocus} />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')}>
          <Icon name="close" size={13} />
        </button>
      )}
    </label>
  );
}

export function Modal({ onClose, label, className = '', children }: { onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`modal ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <Lens blur={9} depth={28} bend={130} />
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Empty({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={24} />
      <strong>{title}</strong>
      <p>{body}</p>
      {children}
    </div>
  );
}

export function Logo({ height = 15 }: { height?: number }) {
  return (
    <span className="logo">
      <img src="./orion-logo.png" alt="" style={{ height }} draggable={false} />
      Orion
    </span>
  );
}