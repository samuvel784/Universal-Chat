import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell, BellRing, Check, ChevronLeft, ChevronRight, Download, MessageSquare,
  ShieldCheck, Smartphone, Sparkles, Users,
} from 'lucide-react';
import Modal from '../ui/Modal';
import Avatar from '../ui/Avatar';
import { button } from '../../lib/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/toast-context';
import { enablePush, getPushState, isInstalledApp, pushSupported, type PushState } from '../../lib/push';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const STORAGE_PREFIX = 'uc_onboarding_v1_';
const STEP_COUNT = 3;

const features = [
  { icon: MessageSquare, title: 'Direct messages', body: 'Message friends one-to-one with live unread counts and a notification centre.' },
  { icon: Users, title: '#general is friends-only', body: 'The shared room is only for people you have added. There is no public or anonymous room.' },
  { icon: ShieldCheck, title: 'Privacy you control', body: 'Hide your online status, mute people, block, or report from any conversation.' },
  { icon: Sparkles, title: '18+ community', body: 'Universal Chat is for adults. Be kind, and follow the community guidelines.' },
];

/**
 * Shown once per account after sign-in. Requests notification permission from a
 * button tap (browsers require a user gesture), explains installing the PWA, and
 * introduces the main features. Everything is optional and skippable.
 */
export default function OnboardingModal() {
  const { user } = useAuth();
  const toast = useToast();
  const storageKey = useMemo(() => (user ? `${STORAGE_PREFIX}${user.id}` : null), [user]);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [pushState, setPushState] = useState<PushState>('unsupported');
  const [enablingPush, setEnablingPush] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState(isInstalledApp);
  const installEventRef = useRef<InstallPromptEvent | null>(null);

  // Decide whether to show for this account.
  useEffect(() => {
    if (!user || !storageKey) return;
    let seen: boolean;
    try { seen = localStorage.getItem(storageKey) === '1'; } catch { seen = true; }
    if (seen) return;
    // Let the app paint first so the modal does not block the initial render.
    const timer = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(timer);
  }, [user, storageKey]);

  // Capture the browser's install prompt while the modal is in scope.
  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      installEventRef.current = event as InstallPromptEvent;
      setInstallEvent(installEventRef.current);
    };
    const installedHandler = () => { setInstalled(true); setInstallEvent(null); installEventRef.current = null; };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    void getPushState().then(setPushState);
  }, [open]);

  const markSeen = useCallback(() => {
    if (storageKey) {
      try { localStorage.setItem(storageKey, '1'); } catch { /* storage can be unavailable */ }
    }
    setOpen(false);
  }, [storageKey]);

  const turnOnNotifications = async () => {
    setEnablingPush(true);
    try {
      const next = await enablePush();
      setPushState(next);
      if (next === 'subscribed') toast.show('Notifications are on for this device.', 'success');
      else if (next === 'blocked') toast.show('Notifications are blocked in your browser settings.', 'error');
      else if (next === 'unsupported') toast.show('This browser cannot receive push notifications.', 'error');
      else if (next === 'server-unconfigured') toast.show('Push is not configured yet. In-app notifications still work.', 'info');
    } catch {
      toast.show('Could not enable notifications. You can try again in Settings.', 'error');
    } finally {
      setEnablingPush(false);
    }
  };

  const installApp = async () => {
    const prompt = installEventRef.current;
    if (!prompt) return;
    setInstalling(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        toast.show('Installing Universal Chat…', 'success');
      }
      installEventRef.current = null;
      setInstallEvent(null);
    } catch {
      toast.show('Could not open the install prompt. Use your browser menu instead.', 'error');
    } finally {
      setInstalling(false);
    }
  };

  if (!open || !user) return null;

  const isLast = step === STEP_COUNT - 1;
  const notificationReady = pushState === 'subscribed';
  const notificationBlocked = pushState === 'blocked' || pushState === 'unsupported' || !pushSupported();

  const footer = (
    <>
      <button type="button" onClick={markSeen} className={button('ghost', 'sm:mr-auto')}>
        Skip
      </button>
      {step > 0 && (
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} className={button('secondary')}>
          <ChevronLeft size={16} aria-hidden="true" />Back
        </button>
      )}
      {isLast ? (
        <button type="button" onClick={markSeen} className={button('primary')}>
          Start chatting<ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" onClick={() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1))} className={button('primary')}>
          Next<ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </>
  );

  return (
    <Modal
      open={open}
      onClose={markSeen}
      title="Welcome to Universal Chat"
      description={`Signed in as ${user.display_name}. Let’s get your account set up in a few seconds.`}
      footer={footer}
      size="md"
    >
      <div className="mb-4 flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEP_COUNT}`}>
        {Array.from({ length: STEP_COUNT }).map((_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-indigo-500' : 'bg-gray-200 dark:bg-white/10'}`}
          />
        ))}
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.display_name} url={user.avatar_url} color={user.avatar_color} size={48} />
            <div className="min-w-0">
              <p className="truncate font-bold text-gray-900 dark:text-white">Hi, {user.display_name} 👋</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Your ID is #{user.unique_id != null ? String(user.unique_id).padStart(6, '0') : '------'}
              </p>
            </div>
          </div>
          <div className="grid gap-2.5">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-3 rounded-xl border border-gray-200/70 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white">{title}</span>
                  <span className="block text-xs text-gray-600 dark:text-gray-400">{body}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
              {notificationReady ? <BellRing size={22} aria-hidden="true" /> : <Bell size={22} aria-hidden="true" />}
            </span>
            <div>
              <p className="font-bold text-gray-900 dark:text-white">Get notified when you’re away</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">New messages and important notices, even when the tab is closed.</p>
            </div>
          </div>

          {notificationReady ? (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <Check size={16} aria-hidden="true" />Notifications are on for this device.
            </p>
          ) : notificationBlocked ? (
            <div className="rounded-xl border border-amber-300/50 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              {pushState === 'unsupported'
                ? 'This browser does not support push notifications. You will still see in-app notifications while the app is open.'
                : 'Notifications are blocked. Allow them in your browser’s site settings, then try again.'}
            </div>
          ) : (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Tap the button below and choose <strong>Allow</strong>. You can turn this off any time in Settings.
            </p>
          )}

          <button
            type="button"
            onClick={() => void turnOnNotifications()}
            disabled={enablingPush || notificationReady || notificationBlocked}
            className={button(notificationReady ? 'secondary' : 'primary', 'w-full')}
          >
            {notificationReady ? <><Check size={16} aria-hidden="true" />Enabled</> :
              enablingPush ? 'Enabling…' :
                notificationBlocked ? '<Bell size={16} aria-hidden="true" />Unavailable' :
                  <><Bell size={16} aria-hidden="true" />Enable notifications</>}
          </button>

          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            For reliable background notifications on phones, install the app first (next step), then enable notifications.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
              {installed ? <Check size={22} aria-hidden="true" /> : <Smartphone size={22} aria-hidden="true" />}
            </span>
            <div>
              <p className="font-bold text-gray-900 dark:text-white">Install the app</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">Add Universal Chat to your home screen or desktop for faster access and working push notifications.</p>
            </div>
          </div>

          {installed ? (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <Check size={16} aria-hidden="true" />The app is installed on this device.
            </p>
          ) : installEvent ? (
            <button type="button" onClick={() => void installApp()} disabled={installing} className={button('primary', 'w-full')}>
              <Download size={16} aria-hidden="true" />{installing ? 'Opening…' : 'Install Universal Chat'}
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-gray-200/70 bg-white/60 p-3 text-xs text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-gray-400">
              <p className="font-semibold text-gray-800 dark:text-gray-200">How to install</p>
              <p><strong>Chrome / Edge on desktop:</strong> open the browser menu → “Install Universal Chat” or the install icon in the address bar.</p>
              <p><strong>Android Chrome:</strong> menu (⋮) → “Add to Home screen” → “Install”.</p>
              <p><strong>iPhone / iPad Safari:</strong> Share → “Add to Home Screen”.</p>
            </div>
          )}

          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            You can revisit this guide any time from Settings → Notifications.
          </p>
        </div>
      )}
    </Modal>
  );
}
