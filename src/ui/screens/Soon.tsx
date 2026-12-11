import { useFocusHeading } from '../useFocusHeading';

/** Stand-in for screens that arrive in a later update. */
export function Soon({ title, onBack }: { title: string; onBack: () => void }) {
  const h = useFocusHeading<HTMLHeadingElement>();
  return (
    <section className="view" aria-labelledby="soon-h">
      <div className="bar"><button type="button" className="back" onClick={onBack}>‹ Back</button></div>
      <h2 id="soon-h" ref={h} tabIndex={-1}>{title}</h2>
      <p className="soon">This part is coming in the next update. Everything you record is being saved.</p>
    </section>
  );
}
