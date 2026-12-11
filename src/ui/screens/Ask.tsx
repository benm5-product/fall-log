import { useEffect, useMemo, useRef, useState } from 'react';
import type { EntryInput, Injury, Kind, WhenChoice } from '../../core/entry';
import { INJURY_OPTIONS } from '../../core/entry';
import { APP_TIME_ZONE, addDays, isDateStr, isTimeStr, nowIn } from '../../core/dates';
import { useFocusHeading } from '../useFocusHeading';

type StepKey = 'kind' | 'when' | 'where' | 'what' | 'injury' | 'help' | 'notes';

interface Answers {
  whenChoice: WhenChoice;
  date: string;
  time: string;
  timeEdited: boolean;
  whenTouched: boolean;
  location: string | null;
  cause: string | null;
  injury: Injury | null;
  neededHelp: boolean | null;
  notes: string;
}

interface Props {
  kind: Kind;
  /** When editing an entry: its current answers. */
  initial?: EntryInput;
  locations: string[];
  causes: string[];
  onCancel: () => void;
  onSave: (input: EntryInput) => Promise<void>;
  /** Lets the app send the phone's Back button here. Return true if handled. */
  registerBack?: (fn: (() => boolean) | null) => void;
}

const AUTO_ADVANCE_MS = 250;

const WHEN_OPTIONS: { value: WhenChoice; label: string }[] = [
  { value: 'now', label: 'Just now' },
  { value: 'earlier_today', label: 'Earlier today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'picked', label: 'Another day' },
];

function startAnswers(initial?: EntryInput): Answers {
  const n = nowIn();
  if (initial) {
    return {
      whenChoice: 'picked',
      date: initial.occurredDate,
      time: initial.occurredTime,
      timeEdited: !initial.timeApproximate,
      whenTouched: false,
      location: initial.location,
      cause: initial.cause,
      injury: initial.injury,
      neededHelp: initial.neededHelp,
      notes: initial.notes,
    };
  }
  return { whenChoice: 'now', date: n.date, time: n.time, timeEdited: false, whenTouched: false, location: null, cause: null, injury: null, neededHelp: null, notes: '' };
}

/** Why the "when" answer can't be used yet, in plain words, or '' if it's fine. */
export function whenProblem(a: Pick<Answers, 'whenChoice' | 'date' | 'time'>, now = nowIn()): string {
  if (a.whenChoice === 'now') return '';
  if (a.whenChoice === 'picked' && !isDateStr(a.date)) return 'Please choose the day.';
  if (!isTimeStr(a.time)) return 'Please choose about what time.';
  if (a.date > now.date) return "That day hasn't happened yet. Please choose another day.";
  if (a.date === now.date && a.time > now.time) return "That time hasn't happened yet today. Please choose an earlier time.";
  return '';
}

export function Ask({ kind: startKind, initial, locations, causes, onCancel, onSave, registerBack }: Props) {
  const [kind, setKind] = useState<Kind>(startKind);
  const fall = kind === 'fall';
  const editing = !!initial;
  const steps = useMemo<StepKey[]>(() => {
    const s: StepKey[] = fall ? ['when', 'where', 'what', 'injury', 'help', 'notes'] : ['when', 'where', 'what', 'notes'];
    return editing ? ['kind', ...s] : s;
  }, [fall, editing]);
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>(() => startAnswers(initial));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const advancing = useRef<number | null>(null);
  const h = useFocusHeading<HTMLHeadingElement>(step);
  const key = steps[step];
  const last = step === steps.length - 1;

  useEffect(() => () => { if (advancing.current) clearTimeout(advancing.current); }, []);

  const goBack = () => {
    if (advancing.current) { clearTimeout(advancing.current); advancing.current = null; }
    if (step > 0) { setStep(step - 1); return true; }
    return false;
  };
  useEffect(() => {
    registerBack?.(goBack);
    return () => registerBack?.(null);
  });

  const set = (patch: Partial<Answers>) => setA((prev) => ({ ...prev, ...patch }));

  async function save(final: Answers) {
    if (saving) return;
    setSaving(true);
    setSaveError('');
    let date = final.date;
    let time = final.time;
    let whenChoice = final.whenChoice;
    let timeApproximate = final.whenChoice !== 'now' && !final.timeEdited;
    if (initial && !final.whenTouched) {
      whenChoice = initial.whenChoice;
      timeApproximate = initial.timeApproximate;
    } else if (final.whenChoice === 'now') {
      ({ date, time } = nowIn());
    }
    try {
      await onSave({
        kind,
        occurredDate: date,
        occurredTime: time,
        timeZone: initial?.timeZone ?? APP_TIME_ZONE,
        whenChoice,
        timeApproximate,
        location: final.location,
        cause: final.cause,
        injury: fall ? final.injury : null,
        neededHelp: fall ? final.neededHelp : null,
        notes: final.notes,
      });
    } catch {
      setSaving(false);
      setSaveError("Sorry, that didn't save. Please tap Save again.");
    }
  }

  function next() {
    if (advancing.current) { clearTimeout(advancing.current); advancing.current = null; }
    if (last) void save(a);
    else setStep((s) => Math.min(s + 1, steps.length - 1));
  }

  /** Records a tapped answer, shows it selected for a moment, then moves on. */
  function choose(patch: Partial<Answers>) {
    set(patch);
    if (advancing.current) clearTimeout(advancing.current);
    advancing.current = window.setTimeout(() => {
      advancing.current = null;
      setStep((s) => Math.min(s + 1, steps.length - 1));
    }, AUTO_ADVANCE_MS);
  }

  function chooseWhen(choice: WhenChoice) {
    const n = nowIn();
    const patch: Partial<Answers> = { whenChoice: choice, whenTouched: true, timeEdited: false };
    if (choice === 'now' || choice === 'earlier_today') { patch.date = n.date; patch.time = n.time; }
    if (choice === 'yesterday') { patch.date = addDays(n.date, -1); patch.time = '12:00'; }
    if (choice === 'picked') { patch.date = a.whenChoice === 'picked' ? a.date : addDays(n.date, -1); patch.time = a.whenChoice === 'picked' ? a.time : '12:00'; }
    if (choice === 'now') choose(patch);
    else set(patch);
  }

  const problem = key === 'when' ? whenProblem(a) : '';
  const answered: Record<StepKey, boolean> = {
    kind: true,
    when: !problem,
    where: a.location !== null,
    what: a.cause !== null,
    injury: a.injury !== null,
    help: a.neededHelp !== null,
    notes: true,
  };

  const title: Record<StepKey, string> = {
    kind: 'Was it a fall or a near miss?',
    when: 'When did it happen?',
    where: 'Where were you?',
    what: 'What happened?',
    injury: 'Were you hurt?',
    help: 'Did you need help to get up?',
    notes: 'Anything else?',
  };
  const help: Partial<Record<StepKey, string>> = {
    when: 'Tap one.',
    what: 'Pick the closest one.',
    notes: 'Optional. A few words is fine.',
  };

  const withCurrent = (list: string[], cur: string | null) => (cur && !list.includes(cur) ? [...list, cur] : list);

  function optionButtons<T>(opts: { value: T; label: string }[], current: T | null, onPick: (v: T) => void) {
    return (
      <div className="opts" role="group" aria-labelledby="q-title">
        {opts.map((o, i) => (
          <button
            key={o.label}
            type="button"
            className={`opt${opts.length % 2 && i === opts.length - 1 ? ' wide' : ''}`}
            aria-pressed={current === o.value}
            onClick={() => onPick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  let body: React.ReactNode = null;
  if (key === 'kind') {
    body = optionButtons<Kind>([{ value: 'fall', label: 'A fall' }, { value: 'near_miss', label: 'A near miss' }], kind, (v) => {
      setKind(v);
      choose({});
    });
  } else if (key === 'when') {
    const today = nowIn().date;
    body = (
      <>
        {optionButtons(WHEN_OPTIONS, a.whenChoice, chooseWhen)}
        {a.whenChoice !== 'now' && (
          <div>
            {a.whenChoice === 'picked' && (
              <label className="field">
                <span>Day</span>
                <input type="date" value={a.date} max={today} onChange={(e) => set({ date: e.target.value })} aria-describedby={problem ? 'when-err' : undefined} />
              </label>
            )}
            <label className="field">
              <span>About what time?</span>
              <input type="time" value={a.time} onChange={(e) => set({ time: e.target.value, timeEdited: true })} aria-describedby={problem ? 'when-err' : undefined} />
            </label>
            {problem && <p className="err" id="when-err" role="alert">{problem}</p>}
          </div>
        )}
      </>
    );
  } else if (key === 'where') {
    body = optionButtons(withCurrent(locations, a.location).map((l) => ({ value: l, label: l })), a.location, (v) => choose({ location: v }));
  } else if (key === 'what') {
    body = optionButtons(withCurrent(causes, a.cause).map((l) => ({ value: l, label: l })), a.cause, (v) => choose({ cause: v }));
  } else if (key === 'injury') {
    body = optionButtons(INJURY_OPTIONS, a.injury, (v) => choose({ injury: v }));
  } else if (key === 'help') {
    body = optionButtons([{ value: false, label: 'No' }, { value: true, label: 'Yes' }], a.neededHelp, (v) => choose({ neededHelp: v }));
  } else {
    body = (
      <label className="field">
        <span className="sr-only">Notes</span>
        <textarea value={a.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. wet floor, new shoes, felt unwell" />
      </label>
    );
  }

  const kindText = initial ? (fall ? 'Changing a fall' : 'Changing a near miss') : fall ? 'Recording a fall' : 'Recording a near miss';

  return (
    <section className="view" aria-labelledby="q-title">
      <div className="bar">
        <button type="button" className="back" onClick={() => { if (!goBack()) onCancel(); }}>
          ‹ Back
        </button>
        <ol className="dots" aria-label={`Question ${step + 1} of ${steps.length}`}>
          {steps.map((s, i) => <li key={s} className={i <= step ? 'on' : ''} aria-hidden="true" />)}
        </ol>
      </div>
      <span className={`kind ${fall ? 'k-fall' : 'k-near'}`}>{kindText}</span>
      <h2 id="q-title" ref={h} tabIndex={-1}>
        {title[key]}
      </h2>
      <p className="sub">{help[key] ?? ''}</p>
      {body}
      <button type="button" className="next" onClick={next} disabled={!answered[key] || saving}>
        {last ? (saving ? 'Saving…' : 'Save') : 'Next'}
      </button>
      {saveError && <p className="err" role="alert">{saveError}</p>}
      {key !== 'when' && key !== 'kind' && !last && (
        <button
          type="button"
          className="skip"
          onClick={() => {
            const clear: Partial<Answers> = key === 'where' ? { location: null } : key === 'what' ? { cause: null } : key === 'injury' ? { injury: null } : { neededHelp: null };
            set(clear);
            next();
          }}
        >
          Skip this question
        </button>
      )}
    </section>
  );
}
