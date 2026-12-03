import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MessageSquare, Shield, Zap, Wifi, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SpinModal from '../components/ui/SpinModal';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (resp: { credential: string }) => void; auto_select?: boolean }) => void;
          renderButton: (el: HTMLElement, config: Record<string, unknown>) => void;
          cancel: () => void;
        };
      };
    };
  }
}

const benefits = [
  { icon: MessageSquare, text: 'Text chat with friends and #general' },
  { icon: Shield, text: 'Block, mute and report tools' },
  { icon: Zap, text: 'Friend notifications' },
  { icon: Wifi, text: 'Chats clear daily at 3:00 AM IST' },
];

export default function AuthPage() {
  const { login, isAuthenticated, isLoading, user, suspension } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [showSpin, setShowSpin] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const btnRef = useRef<HTMLDivElement>(null);
  const gsiInitializedRef = useRef(false);

  useEffect(() => {
    if (clientId) return;
    const base = window.location.origin;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch(`${base}/api/auth/client-id`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        const id = d.clientId || '';
        console.debug(`[auth] client ID loaded from API: ...${id.slice(-4)}`);
        setClientId(id);
      })
      .catch((err) => {
        const fallback = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
        console.debug(`[auth] client ID API failed (${err?.message || 'network'}), using VITE_GOOGLE_CLIENT_ID: ...${fallback.slice(-4)}`);
        setClientId(fallback);
      })
      .finally(() => clearTimeout(timeout));
  }, [clientId]);

  useEffect(() => {
    if (isLoading || isAuthenticated || !btnRef.current || !clientId || gsiInitializedRef.current) return;

    const init = () => {
      if (!window.google || !btnRef.current || gsiInitializedRef.current) return;
      gsiInitializedRef.current = true;
      console.debug('[auth] GSI initialize: clientId suffix=...%s', (clientId || '').slice(-4));
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp) => {
          console.debug('[auth] GSI callback: credential=%s type=%s', resp?.credential ? 'present' : 'MISSING', typeof resp?.credential);
          if (!resp.credential) {
            setError('Google sign-in failed');
            return;
          }
          setLoggingIn(true);
          setError('');
          try {
            await login(resp.credential);
            setLoggingIn(false);
          } catch {
            setError('Authentication failed. Please try again.');
            setLoggingIn(false);
          }
        },
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        type: 'standard',
        shape: 'pill',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
      });
    };

    if (window.google) {
      init();
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = init;
      script.onerror = () => setError('Failed to load Google sign-in. Please check your connection or disable ad blockers.');
      document.head.appendChild(script);
    }
  }, [isLoading, isAuthenticated, login, clientId]);

  useEffect(() => {
    if (isAuthenticated && user && user.unique_id != null) {
      const seenKey = `has_seen_id_${user.id}`;
      const hasSeen = (() => { try { return localStorage.getItem(seenKey); } catch { return null; } })();
      if (!hasSeen) {
        setShowSpin(true);
      } else {
        navigate('/', { replace: true });
      }
    }
  }, [isAuthenticated, user, navigate]);

  const handleSpinClose = () => {
    if (user) {
      try { localStorage.setItem(`has_seen_id_${user.id}`, 'true'); } catch { /* storage unavailable */ }
    }
    setShowSpin(false);
    navigate('/', { replace: true });
  };

  if (isLoading || !clientId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050816]">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050816] p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-500/5 rounded-full blur-3xl" />
      </div>

      <div className="flex flex-col lg:flex-row items-center gap-8 lg:gap-16 w-full max-w-4xl relative z-10">
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="flex-1 max-w-md"
        >
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-white mb-6 shadow-lg shadow-indigo-500/20">
            <MessageSquare size={28} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white mb-3 leading-tight">
            Sign in to<br />
            <span className="bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">Universal Chat</span>
          </h1>
          <p className="text-gray-400 mb-8 leading-relaxed">
            Sign in with Google to unlock synced profiles, friend notifications, and a unique ID to share with friends.
          </p>

          <div className="space-y-4 mb-8">
            {benefits.map((b, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className="flex items-center gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0">
                  <b.icon size={16} className="text-indigo-400" />
                </div>
                <span className="text-sm text-gray-300">{b.text}</span>
              </motion.div>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Check size={14} className="text-green-400" />
            <span>Free &bull; No spam &bull; One-click sign-in</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="w-full max-w-sm"
        >
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-indigo-500/20">
              <MessageSquare size={32} />
            </div>
            <h2 className="text-xl font-bold text-white mb-1">Welcome Back</h2>
            <p className="text-sm text-gray-400 mb-8">Sign in with your Google account</p>

            {suspension && (
              <div role="alert" className="mb-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
                <p className="font-semibold">This account is suspended.</p>
                <p className="mt-1 text-amber-100/80">
                  {suspension.until ? `Access is restricted until ${new Date(suspension.until).toLocaleString()}.` : 'Access is restricted until the account is reviewed.'}{' '}
                  If you think this is a mistake, contact us through the <Link to="/contact" className="underline">contact page</Link>.
                </p>
              </div>
            )}
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-sm text-red-400 mb-4 bg-red-500/10 rounded-xl px-4 py-2"
              >
                {error}
              </motion.p>
            )}

            {loggingIn ? (
              <div className="flex items-center justify-center gap-1.5 py-6">
                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                <span className="text-sm text-gray-400 ml-2">Signing in…</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <div ref={btnRef} className="flex justify-center" />
                <p className="text-xs text-gray-500 mt-2">
                  By signing in, you agree to our{' '}
                  <Link to="/terms" className="text-indigo-400 hover:text-indigo-300 underline">Terms</Link>
                  {' '}and{' '}
                  <Link to="/privacy" className="text-indigo-400 hover:text-indigo-300 underline">Privacy Policy</Link>
                </p>
              </div>
            )}

          </div>
        </motion.div>
      </div>

      {user && user.unique_id != null && (
        <SpinModal isOpen={showSpin} onClose={handleSpinClose} uniqueId={user.unique_id} />
      )}
    </div>
  );
}
