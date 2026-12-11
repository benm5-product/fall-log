import type { Entry } from '../../core/entry';
import { INJURY_LABEL, KIND_LABEL, showEmergencyHint } from '../../core/entry';
import { formatDate, formatTime } from '../../core/dates';
import { TickIcon } from '../icons';
import { useFocusHeading } from '../useFocusHeading';

export function Done({ entry, onHome }: { entry: Entry; onHome: () => void }) {
  const h = useFocusHeading<HTMLHeadingElement>();
  const details = [
    entry.location,
    entry.cause,
    entry.injury ? INJURY_LABEL[entry.injury] : null,
    entry.neededHelp ? 'Needed help to get up' : null,
  ].filter(Boolean) as string[];
  return (
    <section className="view done" aria-labelledby="done-h">
      <TickIcon />
      <h2 id="done-h" ref={h} tabIndex={-1}>Saved</h2>
      <p className="sub">Thank you. It's in your log.</p>
      <div className="summary">
        <p>
          <b>{KIND_LABEL[entry.kind]}</b> · {formatDate(entry.occurredDate)}, {entry.timeApproximate ? 'about ' : ''}
          {formatTime(entry.occurredTime)}
        </p>
        {details.map((d) => <p key={d}>{d}</p>)}
        {entry.notes && <p><i>{entry.notes}</i></p>}
      </div>
      {showEmergencyHint(entry) && (
        <p className="hint" role="note">
          If you are hurt or can't get up, call <b>000</b> for an ambulance.
        </p>
      )}
      <button type="button" className="next" onClick={onHome}>Back to start</button>
    </section>
  );
}
