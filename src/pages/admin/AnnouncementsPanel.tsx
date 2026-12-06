import { useState } from 'react';
import { Megaphone, Send } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../components/ui/toast-context';
import { button, ui } from '../../lib/ui';

/**
 * Sends a product update, maintenance notice or important account notice to every
 * account. It lands in the in-app notification centre and, when Web Push is
 * configured, as a push notification on each registered device.
 */
export default function AnnouncementsPanel() {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'update' | 'important' | 'security'>('update');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) { setError('Give the notification a title of at least 3 characters.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api.admin.announce({
        title: title.trim(),
        body: body.trim() || undefined,
        url: url.trim() || undefined,
        kind,
      });
      setSent(res.recipients);
      setTitle('');
      setBody('');
      setUrl('');
      toast.show(`Notification sent to ${res.recipients} account${res.recipients === 1 ? '' : 's'}.`, 'success');
    } catch (err) {
      setError((err as { error?: string }).error || 'The notification could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className={`${ui.card} p-5`} aria-labelledby="ann-h">
        <div className="flex items-start gap-3">
          <Megaphone size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="ann-h" className={`font-bold ${ui.heading}`}>Send a notification</h2>
            <p className={`mt-1 text-sm ${ui.muted}`}>
              Every account receives this in the in-app notification centre. If Web Push is configured, it is also delivered to devices where notifications are enabled — including the installed app while it is closed.
            </p>

            <form onSubmit={submit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="ann-title" className={ui.label}>Title</label>
                <input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={ui.input} placeholder="What’s new in Universal Chat" />
              </div>
              <div>
                <label htmlFor="ann-body" className={ui.label}>Message</label>
                <textarea id="ann-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={4} className={ui.input} placeholder="Short explanation people will see in the notification." />
                <p className={`mt-1 text-xs ${ui.hint}`}>{body.length}/1000</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ann-kind" className={ui.label}>Type</label>
                  <select id="ann-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${ui.input} bg-white text-gray-900 dark:bg-gray-900 dark:text-white`}>
                    <option value="update">Product update</option>
                    <option value="important">Important notice</option>
                    <option value="security">Security notice</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ann-url" className={ui.label}>Open when tapped (optional)</label>
                  <input id="ann-url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} className={ui.input} placeholder="/settings/notifications" />
                  <p className={`mt-1 text-xs ${ui.hint}`}>Use an in-app path beginning with “/”.</p>
                </div>
              </div>
              {error && <p role="alert" className={ui.error}>{error}</p>}
              {sent !== null && !error && <p className={`text-sm ${ui.muted}`}>Last notification delivered to {sent} account{sent === 1 ? '' : 's'}.</p>}
              <div className="flex justify-end">
                <button type="submit" className={button('primary')} disabled={busy || !title.trim()}>
                  <Send size={16} aria-hidden="true" />{busy ? 'Sending…' : 'Send to everyone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="ann-tips-h">
        <h2 id="ann-tips-h" className={`font-bold ${ui.heading}`}>A few rules of thumb</h2>
        <ul className={`mt-2 list-disc space-y-1.5 pl-5 text-sm ${ui.muted}`}>
          <li>Use <strong>Product update</strong> for new features and improvements.</li>
          <li>Use <strong>Important notice</strong> for policy changes, downtime or account information that must not be missed.</li>
          <li>Use <strong>Security notice</strong> only for genuine account-safety issues. Reserve it so it keeps its weight.</li>
          <li>Keep titles short: they are the first line people see on a phone notification.</li>
        </ul>
      </section>
    </div>
  );
}
