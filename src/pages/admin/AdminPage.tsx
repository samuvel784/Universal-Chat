import { Navigate, NavLink, useParams } from 'react-router-dom';
import { Activity, Flag, LayoutDashboard, LifeBuoy, Megaphone, ShieldOff, Users } from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import { useAuth } from '../../context/AuthContext';
import { EmptyState, LoadingState } from '../../components/ui/StateViews';
import { cn } from '../../lib/utils';
import OverviewPanel from './OverviewPanel';
import UsersPanel from './UsersPanel';
import ReportsPanel from './ReportsPanel';
import SupportPanel from './SupportPanel';
import ActivityPanel from './ActivityPanel';
import AnnouncementsPanel from './AnnouncementsPanel';

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'support', label: 'Support', icon: LifeBuoy },
  { id: 'announcements', label: 'Notifications', icon: Megaphone },
  { id: 'activity', label: 'Moderation history', icon: Activity },
] as const;

/**
 * UX gate only. `isAdmin` comes from the server, but changing it in the browser grants nothing:
 * every /api/admin call is authorised again on the server from the signed session.
 */
export default function AdminPage() {
  const { section } = useParams<{ section?: string }>();
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <LoadingState />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (!user?.isAdmin) {
    return (
      <PageShell title="Administration">
        <EmptyState title="You don’t have access to this page" icon={<ShieldOff size={28} />}>Administrator tools are only available to authorised accounts.</EmptyState>
      </PageShell>
    );
  }
  if (section && !SECTIONS.some((s) => s.id === section)) return <Navigate to="/admin" replace />;
  const current = section ?? 'overview';

  return (
    <PageShell title="Administration" subtitle="Every action here is recorded in the moderation history" wide>
      <nav aria-label="Admin sections" className="-mx-4 mb-6 overflow-x-auto px-4">
        <ul className="flex gap-1">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <li key={id} className="shrink-0">
              <NavLink to={id === 'overview' ? '/admin' : `/admin/${id}`} end aria-current={current === id ? 'page' : undefined}
                className={cn('flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold touch-manipulation', current === id ? 'bg-indigo-600 text-white' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10')}>
                <Icon size={16} aria-hidden="true" />{label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {current === 'overview' && <OverviewPanel />}
      {current === 'users' && <UsersPanel />}
      {current === 'reports' && <ReportsPanel />}
      {current === 'support' && <SupportPanel />}
      {current === 'announcements' && <AnnouncementsPanel />}
      {current === 'activity' && <ActivityPanel />}
    </PageShell>
  );
}
