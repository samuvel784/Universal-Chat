import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router-dom';
import { Ban, Bell, BellOff, Flag, LifeBuoy, LogOut, Shield, SlidersHorizontal, User } from 'lucide-react';
import PageShell from '../components/layout/PageShell';
import { useAuth } from '../context/AuthContext';
import { useChatStore } from '../store/useChatStore';
import { useSettings } from '../lib/settings';
import { cn } from '../lib/utils';
import { button, ui } from '../lib/ui';
import PrivacySection from './settings/PrivacySection';
import NotificationsSection from './settings/NotificationsSection';
import { BlockedSection, MutedSection } from './settings/RelationshipSections';
import ReportsSection from './settings/ReportsSection';

const SECTIONS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'blocked', label: 'Blocked users', icon: Ban },
  { id: 'muted', label: 'Muted users', icon: BellOff },
  { id: 'reports', label: 'My reports', icon: Flag },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className={ui.label}>{label}</legend>
      <div className="flex gap-2">
        {options.map((o) => (
          <label key={o.value} className={cn('flex-1 cursor-pointer rounded-xl border px-3 py-2 text-center text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-indigo-500', value === o.value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 dark:border-white/15 text-gray-700 dark:text-gray-300')}>
            <input type="radio" name={label} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function GeneralSection() {
  const [settings, update] = useSettings();
  const { isDarkMode, toggleDarkMode } = useChatStore();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <section className={`${ui.card} space-y-5 p-5`} aria-labelledby="prefs-h">
        <h2 id="prefs-h" className={`font-bold ${ui.heading}`}>Preferences</h2>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="text-sm font-medium">Dark mode</span>
          <input type="checkbox" role="switch" checked={isDarkMode} onChange={() => { toggleDarkMode(); try { localStorage.setItem('chat_dark_mode', String(!isDarkMode)); } catch { /* ignore */ } }} className="h-5 w-5 accent-indigo-600" />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="text-sm font-medium">Press Enter to send</span>
          <input type="checkbox" role="switch" checked={settings.enterToSend} onChange={(e) => update({ enterToSend: e.target.checked })} className="h-5 w-5 accent-indigo-600" />
        </label>
        <Segmented label="Text size" value={settings.fontSize} onChange={(v) => update({ fontSize: v })} options={[{ value: 'sm', label: 'Small' }, { value: 'md', label: 'Medium' }, { value: 'lg', label: 'Large' }]} />
        <Segmented label="Message spacing" value={settings.messageDensity} onChange={(v) => update({ messageDensity: v })} options={[{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }]} />
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="acct-h">
        <h2 id="acct-h" className={`font-bold ${ui.heading}`}>Account</h2>
        {user && <p className={`mt-1 text-sm ${ui.muted}`}>Signed in as <strong>{user.display_name}</strong></p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/profile" className={button('secondary')}><User size={16} aria-hidden="true" />Edit profile</Link>
          <Link to="/support" className={button('secondary')}><LifeBuoy size={16} aria-hidden="true" />Support Center</Link>
          <button type="button" className={button('ghost')} onClick={async () => { await logout(); navigate('/'); }}><LogOut size={16} aria-hidden="true" />Sign out</button>
        </div>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  const { section } = useParams<{ section?: string }>();
  const { isAuthenticated, isLoading } = useAuth();
  if (!isLoading && !isAuthenticated) return <Navigate to="/auth" replace />;
  if (section && !SECTIONS.some((s) => s.id === section)) return <Navigate to="/settings" replace />;
  const current = (section ?? 'general') as SectionId;

  return (
    <PageShell title="Settings" wide>
      <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <nav aria-label="Settings sections" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <ul className="flex gap-1 md:flex-col">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id} className="shrink-0">
                <NavLink
                  to={id === 'general' ? '/settings' : `/settings/${id}`}
                  end
                  aria-current={current === id ? 'page' : undefined}
                  className={cn('flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold touch-manipulation', current === id ? 'bg-indigo-600 text-white' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10')}
                >
                  <Icon size={16} aria-hidden="true" />{label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <h2 className={`mb-4 text-xl font-bold ${ui.heading}`}>{SECTIONS.find((s) => s.id === current)?.label}</h2>
          {current === 'general' && <GeneralSection />}
          {current === 'notifications' && <NotificationsSection />}
          {current === 'privacy' && <PrivacySection />}
          {current === 'blocked' && <BlockedSection />}
          {current === 'muted' && <MutedSection />}
          {current === 'reports' && <ReportsSection />}
        </div>
      </div>
    </PageShell>
  );
}
