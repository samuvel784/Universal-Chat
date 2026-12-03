import { ShieldAlert } from 'lucide-react';
import { SAFETY_NOTICE, type PolicyDoc } from '../../content/policies';

/** Renders one complete policy. Headings start at h2 so the host page keeps a single h1. */
export default function PolicyDocumentView({ doc }: { doc: PolicyDoc }) {
  return (
    <article className="space-y-6 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
      {doc.sections.map((s) => {
        const isNotice = doc.id === 'safety' && s.paragraphs?.[0] === SAFETY_NOTICE;
        return (
          <section key={s.heading} aria-labelledby={`${doc.id}-${s.heading.replace(/\W+/g, '-')}`}>
            <h2 id={`${doc.id}-${s.heading.replace(/\W+/g, '-')}`} className="mb-2 scroll-mt-20 text-base font-bold text-gray-900 dark:text-white">{s.heading}</h2>
            {isNotice ? (
              <div role="note" className="flex gap-3 rounded-xl border-2 border-amber-400/70 bg-amber-50 p-4 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
                <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p className="font-medium">{SAFETY_NOTICE}</p>
              </div>
            ) : (
              s.paragraphs?.map((p) => <p key={p} className="mb-2">{p}</p>)
            )}
            {s.bullets && (
              <ul className="list-disc space-y-1.5 pl-5">
                {s.bullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
            )}
          </section>
        );
      })}
    </article>
  );
}
