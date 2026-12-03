import { Link } from 'react-router-dom';
import PolicyDocumentView from '../components/policy/PolicyDocumentView';
import { POLICIES, POLICY_BY_ID, POLICY_CONTENT_VERSION, POLICY_EFFECTIVE_DATE, type PolicyId } from '../content/policies';
import { useEffect } from 'react';
import { cn } from '../lib/utils';

/** Public, stand-alone page for one policy document (Terms, Privacy, Daily Deletion, Guidelines, Safety). */
export default function PolicyPage({ id }: { id: PolicyId }) {
  const doc = POLICY_BY_ID[id];
  useEffect(() => { document.title = `${doc.title} · Universal Chat`; }, [doc.title]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white text-balance">{doc.title}</h1>
      <p className="mt-2 text-gray-600 dark:text-gray-400">{doc.summary}</p>
      <p className="mt-1 text-xs text-gray-500">Version {POLICY_CONTENT_VERSION} · Effective {POLICY_EFFECTIVE_DATE}</p>

      <nav aria-label="Policies" className="my-6 flex flex-wrap gap-2">
        {POLICIES.map((p) => (
          <Link
            key={p.id}
            to={p.path}
            aria-current={p.id === id ? 'page' : undefined}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-semibold touch-manipulation',
              p.id === id ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 dark:border-white/15 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10',
            )}
          >
            {p.title}
          </Link>
        ))}
      </nav>

      <PolicyDocumentView doc={doc} />
    </div>
  );
}
