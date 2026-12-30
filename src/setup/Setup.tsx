import { useEffect, useState } from 'react';
import { Button, Icon, Logo } from '../components/ui';
import { WindowControls } from '../components/WindowControls';
import { VERSION } from '../lib/backend';
import { longDate, message, plural } from '../lib/format';
import { host, type Versions } from '../lib/host';

type Stage = 'start' | 'installing' | 'done';
const size = (bytes: number) => (bytes < 1e5 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
const LABELS: Record<string, string> = { 'Module.dll': 'Orion module', 'RobloxPlayerBeta.dll': 'Emulator', 'emu.ini': 'Emulator settings' };
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

export function Setup() {
  const [stage, setStage] = useState<Stage>('start');
  const [versions, setVersions] = useState<Versions | null>(null);
  const [error, setError] = useState('');
  const [received, setReceived] = useState<number[]>([]);
  const [started, setStarted] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const files = versions?.files ?? [];
  const complete = files.length === 4;

  const check = () => {
    setError('');
    setVersions(null);
    host.versions().then((v) => {
      setVersions(v);
      if (v.files.length < 4) setError(v.emulator ? 'The Roblox download could not be found. Try again in a moment.' : 'GitHub did not answer. Check your connection, or try again in an hour.');
    }, (e) => setError(message(e)));
  };
  useEffect(check, []);
  useEffect(() => host.onInstallProgress(setReceived), []);

  const install = async () => {
    const from = Date.now();
    setError('');
    setReceived([]);
    setStarted(from);
    setStage('installing');
    try {
      await host.install();
      setSeconds(Math.max(1, Math.round((Date.now() - from) / 1000)));
      setStage('done');
    } catch (e) {
      const text = message(e);
      if (!/abort/i.test(text)) setError(text);
      setStage('start');
    }
  };

  const total = sum(files.map((f) => f.size));
  const got = sum(received);
  const percent = stage === 'done' ? 100 : total ? Math.floor((got / total) * 100) : 0;
  const speed = got / Math.max(0.5, (Date.now() - started) / 1000);
  const left = Math.ceil((total - got) / Math.max(1, speed));
  const title = { start: versions?.installed ? 'Update Orion' : 'Install Orion', installing: 'Downloading files', done: 'Files installed' }[stage];

  return (
    <div className="setup">
      <header>
        <Logo />
        <span className="version">{VERSION}</span>
        <WindowControls />
      </header>
      <main>
        <section className="setup-left card">
          <img className="setup-mark" src="./orion-logo.png" alt="" draggable={false} />
          <span className="chip">
            <Icon name={stage === 'start' ? 'stars' : 'download'} size={14} />
            {versions?.module ? `Module ${versions.module}` : `Orion ${VERSION}`}
          </span>
          {stage === 'start' ? <Clock /> : (
            <div className="setup-hero" role="status">
              <p>{stage === 'done' ? 'Orion is ready' : 'Installing Orion'}</p>
              <Rolling value={percent} />
              <p>{stage === 'done' ? `Installed in ${plural(seconds, 'second')}` : got >= total && total ? 'Putting everything in place' : got ? `${plural(left, 'second')} left, ${size(speed)}/s` : 'Connecting'}</p>
              <div className={`bar ${stage}`}><i style={{ width: `${percent}%` }} /></div>
            </div>
          )}
          <h2>
            {stage === 'start' && <>Your game, <span>your scripts, your rules.</span></>}
            {stage === 'installing' && <>Almost ready, <span>hang tight.</span></>}
            {stage === 'done' && <>All set, <span>enjoy Orion.</span></>}
          </h2>
        </section>
        <section className="setup-right card">
          <h1>{title}</h1>
          <p className="sub">
            {stage === 'done' ? 'Every file matches its checksum.'
              : versions?.roblox ? 'Everything Orion needs, Roblox included.'
              : error ? 'The latest files could not be loaded.' : 'Checking for the latest files'}
          </p>
          <ul className="files">
            {files.map((f, i) => {
              const done = stage === 'done' || (stage === 'installing' && received[i] >= f.size);
              const active = stage === 'installing' && received[i] > 0 && !done;
              return (
                <li key={f.name} className={stage === 'installing' && !done && !active ? 'waiting' : ''}>
                  <div>
                    <strong>{f.name === 'Roblox' ? `Roblox ${versions?.client?.version}` : (LABELS[f.name] ?? f.name)}</strong>
                    <span>{active ? `${size(Math.min(received[i], f.size))} of ${size(f.size)}` : size(f.size)}</span>
                  </div>
                  {done ? <Icon name="check" size={18} /> : active && <b>{Math.floor((received[i] / f.size) * 100)}%</b>}
                </li>
              );
            })}
          </ul>
          {error && <p className="setup-error" role="alert">{error}</p>}
          {stage === 'start' && (complete
            ? <Button look="primary" className="wide" autoFocus onClick={install}>{error ? 'Try again' : versions?.installed ? 'Update' : 'Install'}</Button>
            : <Button look="primary" className="wide" disabled={!error} onClick={check}>{error ? 'Try again' : 'Checking'}</Button>)}
          {stage === 'start' && <Button look="ghost" className="wide" onClick={() => host.showWindow('app')}>{error ? 'Open without installing' : 'Not now'}</Button>}
          {stage === 'installing' && <Button look="ghost" className="wide" onClick={host.cancelInstall}>Cancel</Button>}
          {stage === 'done' && <Button look="primary" className="wide" autoFocus onClick={() => host.showWindow('app')}>Open Orion</Button>}
        </section>
      </main>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const h = new Date(now).getHours();
  return (
    <div className="setup-hero">
      <p>Good {h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}</p>
      <div className="big">{new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
      <p>{longDate(now)}</p>
    </div>
  );
}

/** A percentage whose digits roll into place. */
function Rolling({ value }: { value: number }) {
  return (
    <div className="big rolling" aria-label={`${value}%`}>
      {[...String(value)].map((digit, i, all) => (
        <span key={all.length - i} aria-hidden>
          <i style={{ translate: `0 ${-Number(digit)}em` }}>{'0123456789'.split('').map((n) => <b key={n}>{n}</b>)}</i>
        </span>
      ))}
      <em aria-hidden>%</em>
    </div>
  );
}
