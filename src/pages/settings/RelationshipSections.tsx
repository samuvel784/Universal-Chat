import { useEffect, useState } from 'react';
import { BellOff, Ban } from 'lucide-react';
import { useSafetyStore } from '../../store/useSafetyStore';
import { formatDate } from '../../lib/format';
import Avatar from '../../components/ui/Avatar';
import { EmptyState, ErrorState, LoadingState, UnavailableState } from '../../components/ui/StateViews';
import { useToast } from '../../components/ui/toast-context';
import { button, ui } from '../../lib/ui';

interface Row { userId: string; displayName: string; avatarUrl: string; uniqueId: number | null; since: string }

function useRelationships() {
  const status = useSafetyStore((s) => s.status);
  const load = useSafetyStore((s) => s.load);
  useEffect(() => { void load(); }, [load]);
  return { status, load };
}

function List({ rows, verb, sinceLabel, onAction }: { rows: Row[]; verb: string; sinceLabel: string; onAction: (r: Row) => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
      {rows.map((r) => (
        <li key={r.userId} className="flex items-center gap-3 p-3 sm:p-4">
          <Avatar name={r.displayName} url={r.avatarUrl} size={40} />
          <div className="min-w-0 flex-1">
            <p className={`truncate text-sm font-semibold ${ui.heading}`}>{r.displayName}</p>
            <p className={`truncate text-xs ${ui.hint}`}>{r.uniqueId != null && <span className="tabular-nums">#{r.uniqueId} · </span>}{sinceLabel} {formatDate(r.since)}</p>
          </div>
          <button
            type="button"
            className={button('secondary', 'px-3 py-2')}
            disabled={busyId === r.userId}
            aria-label={`${verb} ${r.displayName}`}
            onClick={async () => { setBusyId(r.userId); try { await onAction(r); } finally { setBusyId(null); } }}
          >
            {busyId === r.userId ? 'Working…' : verb}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Frame({ status, retry, feature, children }: { status: string; retry: () => void; feature: string; children: React.ReactNode }) {
  if (status === 'idle' || status === 'loading') return <LoadingState />;
  if (status === 'unavailable') return <UnavailableState feature={feature} />;
  if (status === 'error') return <ErrorState message={`We couldn’t load this list.`} onRetry={retry} />;
  return <>{children}</>;
}

export function BlockedSection() {
  const { status, load } = useRelationships();
  const blocks = useSafetyStore((s) => s.blocks);
  const unblock = useSafetyStore((s) => s.unblock);
  const toast = useToast();
  return (
    <div className="space-y-4">
      <p className={`text-sm ${ui.muted}`}>Blocked people can’t message you or send friend requests, and you won’t see their messages. They aren’t told. Friendships are kept, so unblocking restores the conversation.</p>
      <Frame status={status} retry={load} feature="Blocking">
        {blocks.length === 0
          ? <EmptyState title="You haven’t blocked anyone" icon={<Ban size={28} />}>You can block someone from their profile, from a message menu, or from your friend list.</EmptyState>
          : (
            <List
              rows={blocks.map((b) => ({ ...b, since: b.blockedAt }))}
              verb="Unblock"
              sinceLabel="Blocked"
              onAction={async (r) => {
                try { await unblock(r.userId); toast.show(`${r.displayName} is unblocked.`, 'success'); }
                catch (err) { toast.show((err as { error?: string }).error || 'Could not unblock. Please try again.', 'error'); }
              }}
            />
          )}
      </Frame>
    </div>
  );
}

export function MutedSection() {
  const { status, load } = useRelationships();
  const mutes = useSafetyStore((s) => s.mutes);
  const unmute = useSafetyStore((s) => s.unmute);
  const toast = useToast();
  return (
    <div className="space-y-4">
      <p className={`text-sm ${ui.muted}`}>Muting silences notifications from a friend. They stay in your friend list and their messages still arrive; you can read them whenever you open the conversation. They aren’t told.</p>
      <Frame status={status} retry={load} feature="Muting">
        {mutes.length === 0
          ? <EmptyState title="You haven’t muted anyone" icon={<BellOff size={28} />}>Mute someone from their profile or from a message menu.</EmptyState>
          : (
            <List
              rows={mutes.map((m) => ({ ...m, since: m.mutedAt }))}
              verb="Unmute"
              sinceLabel="Muted"
              onAction={async (r) => {
                try { await unmute(r.userId); toast.show(`Notifications from ${r.displayName} are back on.`, 'success'); }
                catch (err) { toast.show((err as { error?: string }).error || 'Could not unmute. Please try again.', 'error'); }
              }}
            />
          )}
      </Frame>
    </div>
  );
}
