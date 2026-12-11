import { useEffect, useMemo, useState } from 'react';
import type { Entry } from '../../core/entry';
import { formatDate, formatTime, isDateStr, todayIn } from '../../core/dates';
import { chronological, entryRow, toCsv } from '../../core/csv';
import { RANGE_OPTIONS, type RangePreset, inRange, rangeDates, resolveRange } from '../../core/range';
import { countByKind, countsText } from '../../core/summary';
import { mailBody, reportTitle, shareSummary, toText } from '../../core/text';
import { canShareFiles, copyText, mailtoHref, saveFile, shareFiles } from '../../platform/share';
import { useFocusHeading } from '../useFocusHeading';

interface Props {
  entries: Entry[] | undefined;
  name: string;
  onName: (name: string) => void;
  sendTo: string;
  onSendTo: (email: string) => void;
  onBack: () => void;
}

const MailIcon = () => (
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinejoin="round" aria-hidden="true"><rect x="4" y="10" width="40" height="28" rx="4" /><path d="m5 12 19 15 19-15" /></svg>
);
const ShareIcon = () => (
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M24 30V5M15 13l9-9 9 9" /><path d="M14 20H9v24h30V20h-5" /></svg>
);
const SheetIcon = () => (
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="6" width="36" height="36" rx="4" /><path d="M6 18h36M6 30h36M20 6v36" /></svg>
);
const ReportIcon = () => (
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4h20l8 8v32H10Z" /><path d="M30 4v8h8M17 36V28M24 36V22M31 36v-6" /></svg>
);
const CopyIcon = () => (
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinejoin="round" aria-hidden="true"><rect x="14" y="14" width="28" height="28" rx="4" /><path d="M34 14V8a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v24a2 2 0 0 0 2 2h6" /></svg>
);

export function Send({ entries, name: savedName, onName, sendTo, onSendTo, onBack }: Props) {
  const h = useFocusHeading<HTMLHeadingElement>();
  const today = todayIn();
  const [preset, setPreset] = useState<RangePreset>('3m');
  const [custom, setCustom] = useState({ from: '', to: today });
  const [email, setEmail] = useState(sendTo);
  const [name, setName] = useState(savedName);
  const [pdf, setPdf] = useState<{ key: string; file: File } | { key: string; error: true } | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const all = entries ?? [];
  const range = resolveRange(preset, today, all, custom);
  const customProblem =
    preset !== 'custom' ? '' : !isDateStr(custom.from) || !isDateStr(custom.to) ? 'Please choose both dates.' : custom.from > custom.to ? 'The first date needs to be before the second.' : '';
  const list = useMemo(() => (customProblem ? [] : chronological(inRange(all, range))), [all, range.from, range.to, customProblem]);
  const counts = countByKind(list);

  const fileBase = `falls-log-${range.from}-to-${range.to}`;
  const subject = `${reportTitle(name)}, ${rangeDates(range)}`;
  const csvFile = () => new File([toCsv(list)], `${fileBase}.csv`, { type: 'text/csv' });
  const shareAvailable = canShareFiles([new File([''], 'x.csv', { type: 'text/csv' })]);

  // Make the PDF in the background whenever what's in it changes, so it's ready
  // the moment she taps (iPhones only open the share sheet straight after a tap).
  const pdfKey = `${range.from}|${range.to}|${name.trim()}|${list.map((e) => e.id + e.updatedAt).join(',')}`;
  useEffect(() => {
    if (customProblem || !entries) return;
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const { buildPdf, loadFonts } = await import('../../export/pdf');
        const bytes = await buildPdf({ entries: list, range, name: name.trim(), generatedOn: today, fonts: await loadFonts() });
        if (!stale) setPdf({ key: pdfKey, file: new File([bytes as BlobPart], `${fileBase}.pdf`, { type: 'application/pdf' }) });
      } catch {
        if (!stale) setPdf({ key: pdfKey, error: true });
      }
    }, 300);
    return () => { stale = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfKey, customProblem, !entries]);
  const pdfReady = pdf && pdf.key === pdfKey && 'file' in pdf ? pdf.file : null;
  const pdfFailed = !!pdf && pdf.key === pdfKey && 'error' in pdf;
  const pdfBusy = !customProblem && !pdfReady && !pdfFailed;

  async function onShare() {
    const both = pdfReady ? [pdfReady, csvFile()] : [csvFile()];
    const files = canShareFiles(both) ? both : pdfReady && canShareFiles([pdfReady]) ? [pdfReady] : [csvFile()];
    const r = await shareFiles(files, subject, shareSummary(list, range, name));
    if (r === 'shared') setMsg({ text: 'Sent. Thank you.' });
    else if (r === 'cancelled') setMsg(null);
    else if (r === 'unsupported') { window.location.href = mailtoHref(email, subject, mailBody(list, range, name)); }
    else setMsg({ text: "That didn't work. Try “Write an email” or “Copy the log” instead.", bad: true });
  }

  async function save(f: File, what: string, extra = '') {
    const r = await saveFile(f);
    if (r === 'saved') setMsg({ text: `Saved ${f.name}.${extra}` });
    else if (r === 'shared') setMsg({ text: 'Done.' });
    else if (r === 'cancelled') setMsg(null);
    else setMsg({ text: `The ${what} wasn't saved. Try “Share” instead.`, bad: true });
  }
  const onDownloadPdf = () => { if (pdfReady) void save(pdfReady, 'report'); };
  const onDownload = () => void save(csvFile(), 'spreadsheet', ' You can attach it to an email.');

  async function onCopy() {
    const ok = await copyText(toText(list, range, name));
    setMsg(ok ? { text: 'Copied. Now paste it into an email or message.' } : { text: "Couldn't copy here. Try the spreadsheet or email button.", bad: true });
  }

  return (
    <section className="view" aria-labelledby="send-h">
      <div className="bar"><button type="button" className="back" onClick={onBack}>‹ Back</button></div>
      <h2 id="send-h" ref={h} tabIndex={-1}>Send my log</h2>
      <p className="sub">Choose how far back to include.</p>

      <div className="range" role="group" aria-label="How far back">
        {RANGE_OPTIONS.map((o) => (
          <button key={o.value} type="button" className={`chip${o.value === 'custom' ? ' wide' : ''}`} aria-pressed={preset === o.value} onClick={() => {
            if (o.value === 'custom' && preset !== 'custom') setCustom({ from: range.from, to: range.to });
            setPreset(o.value);
            setMsg(null);
          }}>
            {o.label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <div className="two">
          <label className="field"><span>From</span>
            <input type="date" value={custom.from} max={today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} aria-describedby={customProblem ? 'range-err' : undefined} />
          </label>
          <label className="field"><span>To</span>
            <input type="date" value={custom.to} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} aria-describedby={customProblem ? 'range-err' : undefined} />
          </label>
        </div>
      )}
      {customProblem ? (
        <p className="err" id="range-err" role="alert">{customProblem}</p>
      ) : (
        <p className="range-sum" aria-live="polite">
          {countsText(counts)} from {rangeDates(range)}.
        </p>
      )}

      <label className="field">
        <span>Your name (shown on the report)</span>
        <input type="text" autoComplete="name" value={name} placeholder="e.g. Margaret Smith"
          onChange={(e) => { setName(e.target.value); onName(e.target.value.trim()); }} />
      </label>

      <label className="field">
        <span>Send to (email)</span>
        <input type="email" inputMode="email" autoComplete="email" value={email} placeholder="e.g. support coordinator or family"
          onChange={(e) => { setEmail(e.target.value); onSendTo(e.target.value.trim()); }} />
      </label>

      {shareAvailable && (
        <button type="button" className="big primary" onClick={() => void onShare()} disabled={!!customProblem || pdfBusy}>
          <ShareIcon />
          <span>{pdfBusy ? 'Getting the report ready…' : 'Share it'}<small>Opens email or messages with the report and spreadsheet attached{email.trim() ? ` – choose ${email.trim()}` : ''}</small></span>
        </button>
      )}
      <a className={`big${shareAvailable ? '' : ' primary'}${customProblem ? ' off' : ''}`} href={customProblem ? undefined : mailtoHref(email, subject, mailBody(list, range, name))} aria-disabled={!!customProblem || undefined}>
        <MailIcon />
        <span>Write an email<small>Opens your email with the log written in</small></span>
      </a>
      <button type="button" className="big" onClick={onDownloadPdf} disabled={!pdfReady}>
        <ReportIcon />
        <span>{pdfFailed ? 'The report could not be made' : 'Save the report (PDF)'}<small>For NDIS, your GP or OT: totals, a chart and every entry</small></span>
      </button>
      <button type="button" className="big" onClick={onDownload} disabled={!!customProblem}>
        <SheetIcon />
        <span>Save as spreadsheet<small>A .csv file that opens in Excel or Google Sheets</small></span>
      </button>
      <button type="button" className="big" onClick={() => void onCopy()} disabled={!!customProblem}>
        <CopyIcon />
        <span>Copy the log<small>Paste it into a message or document</small></span>
      </button>

      <div role="status" aria-live="polite" className="live">
        {msg && <p className={`msg${msg.bad ? ' bad' : ''}`}>{msg.text}</p>}
      </div>

      <h3 className="preview-h">What will be sent</h3>
      <div className="preview" tabIndex={0} role="region" aria-label="What will be sent">
        <table>
          <thead><tr>{['Date', 'Time', 'Type', 'Where', 'What happened', 'Injury', 'Help to get up', 'Notes'].map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {list.length ? list.map((e) => {
              const row = entryRow(e);
              row[0] = formatDate(e.occurredDate);
              row[1] = (e.timeApproximate ? 'about ' : '') + formatTime(e.occurredTime);
              return <tr key={e.id}>{row.map((v, i) => <td key={i} className={i < 2 ? 'n' : ''}>{v}</td>)}</tr>;
            }) : <tr><td colSpan={8}>No entries in this period.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
