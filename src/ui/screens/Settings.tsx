import { useRef, useState } from 'react';
import type { Entry } from '../../core/entry';
import { formatDateShort, todayIn, nowIn } from '../../core/dates';
import { addItem, addProblem, moveItem, removeItem } from '../../core/lists';
import { type MergePlan, type SettingRowLike, makeBackup, parseBackup, planMerge, planSettings } from '../../core/backup';
import { countByKind, countsText } from '../../core/summary';
import type { Settings as SettingsT, TextSize } from '../../data/settings';
import { saveFile } from '../../platform/share';
import { useFocusHeading } from '../useFocusHeading';

interface Props {
  settings: SettingsT;
  entries: Entry[] | undefined; // live (not deleted)
  onSet: <K extends keyof SettingsT>(key: K, value: SettingsT[K]) => void;
  onBack: () => void;
  backup: {
    listAll: () => Promise<Entry[]>;
    settingRows: () => Promise<SettingRowLike[]>;
    restore: (entries: Entry[], settings: SettingRowLike[]) => Promise<void>;
  };
  onDeleteAll: (ids: string[]) => Promise<void>;
  onUndoDeleteAll: (ids: string[]) => Promise<void>;
  defaults: { locations: string[]; causes: string[] };
}

type Msg = { text: string; bad?: boolean; undo?: () => void } | null;

function Status({ msg, onDone }: { msg: Msg; onDone: () => void }) {
  return (
    <div role="status" aria-live="polite" className="live">
      {msg?.undo ? (
        <div className="undo">
          <span>{msg.text}</span>
          <button type="button" className="undo-btn" onClick={() => { msg.undo!(); onDone(); }}>Undo</button>
        </div>
      ) : msg ? (
        <p className={`msg${msg.bad ? ' bad' : ''}`}>{msg.text}</p>
      ) : null}
    </div>
  );
}

function ListEditor({ id, title, help, addLabel, items, defaults, onChange }: {
  id: string; title: string; help: string; addLabel: string; items: string[]; defaults: string[]; onChange: (l: string[]) => void;
}) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const change = (next: string[], undoText?: string) => {
    const before = items;
    onChange(next);
    setMsg(undoText ? { text: undoText, undo: () => onChange(before) } : null);
  };
  const add = () => {
    const p = addProblem(items, text);
    setProblem(p);
    if (p) return;
    change(addItem(items, text));
    setMsg({ text: `Added “${text.trim()}”.` });
    setText('');
  };
  const same = items.length === defaults.length && items.every((x, i) => x === defaults[i]);
  return (
    <section className="set-section" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{title}</h3>
      <p className="sub">{help}</p>
      <ul className="list-edit">
        {items.map((item, i) => (
          <li key={item}>
            <span className="item">{item}</span>
            <div className="item-actions">
              <button type="button" className="act" aria-label={`Move ${item} up`} disabled={i === 0} onClick={() => change(moveItem(items, i, -1))}>↑ Up</button>
              <button type="button" className="act" aria-label={`Move ${item} down`} disabled={i === items.length - 1} onClick={() => change(moveItem(items, i, 1))}>↓ Down</button>
              <button type="button" className="act" aria-label={`Remove ${item}`} disabled={items.length <= 1} onClick={() => change(removeItem(items, i), `Removed “${item}”.`)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <Status msg={msg} onDone={() => setMsg(null)} />
      <div className="add-row">
        <label className="field">
          <span>{addLabel}</span>
          <input type="text" value={text} maxLength={60} onChange={(e) => { setText(e.target.value); setProblem(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} aria-describedby={problem ? `${id}-err` : undefined} />
        </label>
        <button type="button" className="act add-btn" onClick={add}>Add</button>
      </div>
      {problem && <p className="err" id={`${id}-err`} role="alert">{problem}</p>}
      {!same && (
        <button type="button" className="act wide quiet" onClick={() => change(defaults, 'The usual list is back.')}>Use the usual list</button>
      )}
    </section>
  );
}

export function Settings({ settings, entries, onSet, onBack, backup, onDeleteAll, onUndoDeleteAll, defaults }: Props) {
  const h = useFocusHeading<HTMLHeadingElement>();
  const [name, setName] = useState(settings.name);
  const [email, setEmail] = useState(settings.sendTo);
  const [backupMsg, setBackupMsg] = useState<Msg>(null);
  const [pending, setPending] = useState<{ plan: MergePlan; settings: SettingRowLike[]; exportedAt: string; skipped: number; count: number } | null>(null);
  const [delArmed, setDelArmed] = useState(false);
  const [delMsg, setDelMsg] = useState<Msg>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const live = entries ?? [];

  async function saveBackup() {
    try {
      const file = makeBackup(await backup.listAll(), await backup.settingRows());
      const f = new File([JSON.stringify(file, null, 1)], `fall-log-backup-${todayIn()}.json`, { type: 'application/json' });
      const r = await saveFile(f);
      if (r === 'saved') setBackupMsg({ text: `Saved ${f.name}. Keep it somewhere safe, like your email or cloud storage.` });
      else if (r === 'shared') setBackupMsg({ text: 'Done. Keep the backup somewhere safe.' });
      else if (r === 'cancelled') setBackupMsg(null);
      else setBackupMsg({ text: "The backup wasn't saved. Please try again.", bad: true });
    } catch {
      setBackupMsg({ text: "The backup wasn't saved. Please try again.", bad: true });
    }
  }

  async function pickedFile(file: File | undefined) {
    setPending(null);
    if (!file) return;
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setBackupMsg({ text: parsed.problem, bad: true });
      return;
    }
    const local = await backup.listAll();
    const plan = planMerge(local, parsed.entries);
    const settingsToApply = planSettings(await backup.settingRows(), parsed.settings);
    setBackupMsg(null);
    setPending({ plan, settings: settingsToApply, exportedAt: parsed.exportedAt, skipped: parsed.skipped, count: parsed.entries.filter((e) => !e.deletedAt).length });
  }

  async function restore() {
    if (!pending) return;
    try {
      await backup.restore([...pending.plan.add, ...pending.plan.update], pending.settings);
      const { add, update } = pending.plan;
      setBackupMsg({ text: add.length || update.length ? `Restored. ${add.length} added, ${update.length} updated.` : 'Everything in the backup was already on this phone.' });
      const n = pending.settings.find((s) => s.key === 'name');
      if (n && typeof n.value === 'string') setName(n.value);
      const s = pending.settings.find((x) => x.key === 'sendTo');
      if (s && typeof s.value === 'string') setEmail(s.value);
    } catch {
      setBackupMsg({ text: "The backup couldn't be restored. Nothing was changed.", bad: true });
    }
    setPending(null);
  }

  const backupDate = pending?.exportedAt ? formatDateShort(nowIn(undefined, new Date(pending.exportedAt)).date) : '';

  return (
    <section className="view settings" aria-labelledby="set-h">
      <div className="bar"><button type="button" className="back" onClick={onBack}>‹ Back</button></div>
      <h2 id="set-h" ref={h} tabIndex={-1}>Settings</h2>
      <p className="sub">Changes are saved straight away.</p>

      <section className="set-section" aria-labelledby="you-h">
        <h3 id="you-h">About you</h3>
        <label className="field">
          <span>Your name (shown on the report and the start screen)</span>
          <input type="text" autoComplete="name" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); onSet('name', e.target.value.trim()); }} />
        </label>
        <label className="field">
          <span>Send the log to (email)</span>
          <input type="email" inputMode="email" autoComplete="email" value={email} placeholder="Email address"
            onChange={(e) => { setEmail(e.target.value); onSet('sendTo', e.target.value.trim()); }} />
        </label>
      </section>

      <section className="set-section" aria-labelledby="size-h">
        <h3 id="size-h">Text size</h3>
        <div className="filters" role="group" aria-labelledby="size-h">
          {([['large', 'Large'], ['xlarge', 'Extra large']] as [TextSize, string][]).map(([v, l]) => (
            <button key={v} type="button" className="chip" aria-pressed={settings.textSize === v} onClick={() => onSet('textSize', v)}>{l}</button>
          ))}
        </div>
      </section>

      <ListEditor id="where" title="Places" help="The choices for “Where were you?”" addLabel="Add a place" items={settings.locations} defaults={defaults.locations} onChange={(l) => onSet('locations', l)} />
      <ListEditor id="what" title="What happened" help="The choices for “What happened?”" addLabel="Add a choice" items={settings.causes} defaults={defaults.causes} onChange={(l) => onSet('causes', l)} />
      <p className="note">Changing these lists never changes entries already in the log.</p>

      <section className="set-section" aria-labelledby="bk-h">
        <h3 id="bk-h">Backup</h3>
        <p className="sub">A backup file has the whole log and these settings. Use it to move to a new phone, or to keep a copy safe.</p>
        <button type="button" className="big" onClick={() => void saveBackup()}>
          <span>Save a backup<small>{live.length ? `${countsText(countByKind(live))}` : 'Nothing recorded yet'}</small></span>
        </button>
        <button type="button" className="big" onClick={() => fileInput.current?.click()}>
          <span>Restore from a backup<small>Adds anything missing. Nothing on this phone is deleted.</small></span>
        </button>
        <input ref={fileInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { void pickedFile(e.target.files?.[0]); e.target.value = ''; }} />
        {pending && (
          <div className="confirm" role="region" aria-labelledby="restore-h">
            <h4 id="restore-h">Restore this backup?</h4>
            <p>{`It has ${pending.count} ${pending.count === 1 ? 'entry' : 'entries'}${backupDate ? `, saved on ${backupDate}` : ''}.`}</p>
            <p><b>{pending.plan.add.length}</b> will be added, <b>{pending.plan.update.length}</b> updated, and {pending.plan.same} {pending.plan.same === 1 ? 'is' : 'are'} already here.{pending.skipped ? ` ${pending.skipped} couldn't be read and will be left out.` : ''}</p>
            <p>Nothing on this phone will be deleted.</p>
            <button type="button" className="next" onClick={() => void restore()}>Restore</button>
            <button type="button" className="act wide" onClick={() => setPending(null)}>Cancel</button>
          </div>
        )}
        <Status msg={backupMsg} onDone={() => setBackupMsg(null)} />
      </section>

      <section className="set-section danger-zone" aria-labelledby="del-h">
        <h3 id="del-h">Delete all entries</h3>
        <p className="sub">For clearing test entries. Save a backup first if you might want them.</p>
        {delArmed ? (
          <>
            <p><b>{live.length === 1 ? 'Delete the 1 entry?' : `Delete all ${live.length} entries?`}</b> You can undo this straight after.</p>
            <button type="button" className="act danger wide" onClick={async () => {
              const ids = live.map((e) => e.id);
              setDelArmed(false);
              await onDeleteAll(ids);
              setDelMsg({ text: ids.length === 1 ? 'The entry was deleted.' : `All ${ids.length} entries deleted.`, undo: () => void onUndoDeleteAll(ids) });
            }}>{live.length === 1 ? 'Tap again to delete it' : `Tap again to delete all ${live.length}`}</button>
            <button type="button" className="act wide" onClick={() => setDelArmed(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" className="act wide" disabled={!live.length} onClick={() => { setDelMsg(null); setDelArmed(true); }}>Delete all entries…</button>
        )}
        <Status msg={delMsg} onDone={() => setDelMsg(null)} />
      </section>

      <p className="note">Fall log keeps everything on this phone. Nothing is sent anywhere unless you send it.</p>
    </section>
  );
}
