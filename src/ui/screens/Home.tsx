import type { Entry, Kind } from '../../core/entry';
import { formatDateLong, todayIn, windowStart } from '../../core/dates';
import { FallIcon, LogIcon, NearIcon, SendIcon } from '../icons';
import { useFocusHeading } from '../useFocusHeading';

interface Props {
  entries: Entry[] | undefined;
  name: string;
  onRecord: (kind: Kind) => void;
  onLog: () => void;
  onSend: () => void;
  onSettings: () => void;
}

export function countLastDays(entries: Entry[], days: number, today: string) {
  const from = windowStart(days, today);
  const recent = entries.filter((e) => e.occurredDate >= from && e.occurredDate <= today);
  return { falls: recent.filter((e) => e.kind === 'fall').length, near: recent.filter((e) => e.kind === 'near_miss').length };
}

export function Home({ entries, name, onRecord, onLog, onSend, onSettings }: Props) {
  const h = useFocusHeading<HTMLHeadingElement>();
  const today = todayIn();
  const c = countLastDays(entries ?? [], 30, today);
  return (
    <section className="view" aria-labelledby="home-h">
      <div className="home-top">
        <h1 id="home-h" ref={h} tabIndex={-1}>{name ? `Hello, ${name}` : 'Hello'}</h1>
        <span className="sub">{formatDateLong(today)}</span>
      </div>
      <p className="sub">What would you like to do?</p>
      <div className="tiles">
        <button className="tile t-fall" onClick={() => onRecord('fall')}>
          <FallIcon />
          <span>I had a fall<small>Tap to record it</small></span>
        </button>
        <button className="tile t-near" onClick={() => onRecord('near_miss')}>
          <NearIcon />
          <span>Nearly fell<small>A near miss</small></span>
        </button>
        <button className="tile t-plain" onClick={onLog}>
          <LogIcon />
          <span>My log<small>See past entries</small></span>
        </button>
        <button className="tile t-plain t-wide" onClick={onSend}>
          <SendIcon />
          <span>Send my log<small>Email or spreadsheet for NDIS, doctor or family</small></span>
        </button>
      </div>
      <div className="stats" aria-live="polite">
        <p className="stat"><b>{entries ? c.falls : '–'}</b> <span>{c.falls === 1 ? 'fall' : 'falls'} in the last 30 days</span></p>
        <p className="stat"><b>{entries ? c.near : '–'}</b> <span>{c.near === 1 ? 'near miss' : 'near misses'} in the last 30 days</span></p>
      </div>
      <button type="button" className="act wide quiet settings-link" onClick={onSettings}>Settings</button>
    </section>
  );
}
