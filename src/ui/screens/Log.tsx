import { useEffect, useRef, useState } from 'react';
import type { Entry } from '../../core/entry';
import { INJURY_LABEL, KIND_LABEL } from '../../core/entry';
import { formatDate, formatTime } from '../../core/dates';
import { countByKind, countsText, filterByKind, type KindFilter } from '../../core/summary';
import { useFocusHeading } from '../useFocusHeading';

interface Props {
  entries: Entry[] | undefined;
  filter: KindFilter;
  onFilter: (f: KindFilter) => void;
  onBack: () => void;
  onChange: (entry: Entry) => void;
  onDelete: (ids: string[]) => Promise<void>;
  onUndo: (ids: string[]) => Promise<void>;
  /** A message to show when the screen opens, e.g. "Changes saved." */
  notice?: string;
}

const FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'fall', label: 'Falls' },
  { value: 'near_miss', label: 'Near misses' },
];

export const whenText = (e: Entry) => `${formatDate(e.occurredDate)} · ${e.timeApproximate ? 'about ' : ''}${formatTime(e.occurredTime)}`;

export function Log({ entries, filter, onFilter, onBack, onChange, onDelete, onUndo, notice }: Props) {
  const h = useFocusHeading<HTMLHeadingElement>();
  const [armed, setArmed] = useState<string | null>(null); // entry id, or 'all'
  const [undo, setUndo] = useState<{ ids: string[]; text: string } | null>(null);
  const [message, setMessage] = useState(notice ?? '');
  const undoBtn = useRef<HTMLButtonElement>(null);
  const list = entries ?? [];
  const shown = filterByKind(list, filter);
  const counts = countByKind(list);

  useEffect(() => {
    if (undo) undoBtn.current?.focus();
  }, [undo]);

  const arm = (id: string | null, text: string) => {
    setArmed(id);
    setMessage(text);
  };

  async function confirmDelete(ids: string[], text: string) {
    setArmed(null);
    await onDelete(ids);
    setMessage('');
    setUndo({ ids, text });
  }

  async function doUndo() {
    if (!undo) return;
    await onUndo(undo.ids);
    setUndo(null);
    setMessage(undo.ids.length === 1 ? 'The entry is back.' : 'The entries are back.');
    h.current?.focus();
  }

  return (
    <section className="view" aria-labelledby="log-h">
      <div className="bar">
        <button type="button" className="back" onClick={onBack}>‹ Back</button>
      </div>
      <h2 id="log-h" ref={h} tabIndex={-1}>My log</h2>
      <p className="sub">{entries ? `${countsText(counts)} recorded.` : 'Loading…'}</p>

      <div className="filters" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.value} type="button" className="chip" aria-pressed={filter === f.value} onClick={() => { onFilter(f.value); setArmed(null); }}>
            {f.label}
          </button>
        ))}
      </div>

      <div aria-live="polite" role="status" className="live">
        {undo ? (
          <div className="undo">
            <span>{undo.text}</span>
            <button type="button" ref={undoBtn} className="undo-btn" onClick={() => void doUndo()}>Undo</button>
          </div>
        ) : message ? (
          <p className="msg">{message}</p>
        ) : null}
      </div>

      {entries && (
        <ul className="entries">
          {shown.length === 0 && (
            <li className="empty">{list.length === 0 ? 'Nothing here yet.' : filter === 'fall' ? 'No falls recorded.' : 'No near misses recorded.'}</li>
          )}
          {shown.map((e) => {
            const fall = e.kind === 'fall';
            const headId = `e-${e.id}`;
            const isArmed = armed === e.id;
            const details = [e.location, e.cause].filter(Boolean).join(' · ');
            const hurt = fall ? [e.injury ? INJURY_LABEL[e.injury] : null, e.neededHelp ? 'needed help to get up' : null].filter(Boolean).join(' · ') : '';
            return (
              <li key={e.id} className={`entry${fall ? '' : ' near'}`}>
                <h3 id={headId}>
                  <span>{KIND_LABEL[e.kind]}</span> <em>{whenText(e)}</em>
                </h3>
                <p>{details || 'No details'}</p>
                {hurt && <p>{hurt}</p>}
                {e.notes && <p><i>{e.notes}</i></p>}
                <div className="entry-actions">
                  {isArmed ? (
                    <>
                      <button type="button" className="act danger" aria-describedby={headId} onClick={() => void confirmDelete([e.id], `${KIND_LABEL[e.kind]} on ${formatDate(e.occurredDate)} deleted.`)}>
                        Tap again to delete
                      </button>
                      <button type="button" className="act" onClick={() => arm(null, '')}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="act" aria-describedby={headId} onClick={() => { setUndo(null); setMessage(''); onChange(e); }}>Change</button>
                      <button type="button" className="act" aria-describedby={headId} onClick={() => { setUndo(null); arm(e.id, 'Are you sure? Tap again to delete, or tap Cancel to keep it.'); }}>Delete</button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {list.length > 0 && (
        <div className="danger-zone">
          {armed === 'all' ? (
            <>
              <p><b>Delete all {list.length} entries?</b> You can undo this straight after.</p>
              <button type="button" className="act danger wide" onClick={() => void confirmDelete(list.map((e) => e.id), `All ${list.length} entries deleted.`)}>
                Tap again to delete all {list.length}
              </button>
              <button type="button" className="act wide" onClick={() => arm(null, '')}>Cancel</button>
            </>
          ) : (
            <button type="button" className="act wide quiet" onClick={() => { setUndo(null); arm('all', ''); }}>Delete all entries…</button>
          )}
        </div>
      )}
    </section>
  );
}
