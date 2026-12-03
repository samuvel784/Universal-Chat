import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import PresenceTracker from './components/PresenceTracker';
import SiteLayout from './components/layout/SiteLayout';
import PageTransition from './components/layout/PageTransition';
import PolicyGate from './components/policy/PolicyGate';
import { ToastProvider } from './components/ui/Toast';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const PolicyPage = lazy(() => import('./pages/PolicyPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const SupportPage = lazy(() => import('./pages/SupportPage'));
// Administration is a separate chunk that ordinary users never download.
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#050816] flex items-center justify-center">
      <div className="flex items-center gap-1.5">
        <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
      <AnimatePresence mode="popLayout">
        <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><SiteLayout><LandingPage /></SiteLayout></PageTransition>} />
        <Route path="/chat" element={<PageTransition><PolicyGate><ChatPage /></PolicyGate></PageTransition>} />
        <Route path="/auth" element={<PageTransition><AuthPage /></PageTransition>} />
        <Route path="/profile" element={<PageTransition><PolicyGate><ProfilePage /></PolicyGate></PageTransition>} />
        <Route path="/profile/:userId" element={<PageTransition><PolicyGate><UserProfilePage /></PolicyGate></PageTransition>} />
        <Route path="/settings" element={<PageTransition><PolicyGate><SettingsPage /></PolicyGate></PageTransition>} />
        <Route path="/settings/:section" element={<PageTransition><PolicyGate><SettingsPage /></PolicyGate></PageTransition>} />
        <Route path="/support" element={<PageTransition><SupportPage /></PageTransition>} />
        <Route path="/support/:ticketId" element={<PageTransition><SupportPage /></PageTransition>} />
        <Route path="/admin" element={<PageTransition><AdminPage /></PageTransition>} />
        <Route path="/admin/:section" element={<PageTransition><AdminPage /></PageTransition>} />
        <Route path="/about" element={<PageTransition><SiteLayout><AboutPage /></SiteLayout></PageTransition>} />
        <Route path="/faq" element={<PageTransition><SiteLayout><FaqPage /></SiteLayout></PageTransition>} />
        <Route path="/terms" element={<PageTransition><SiteLayout><PolicyPage id="terms" /></SiteLayout></PageTransition>} />
        <Route path="/privacy" element={<PageTransition><SiteLayout><PolicyPage id="privacy" /></SiteLayout></PageTransition>} />
        <Route path="/daily-deletion" element={<PageTransition><SiteLayout><PolicyPage id="daily-deletion" /></SiteLayout></PageTransition>} />
        <Route path="/guidelines" element={<PageTransition><SiteLayout><PolicyPage id="community-guidelines" /></SiteLayout></PageTransition>} />
        <Route path="/safety" element={<PageTransition><SiteLayout><PolicyPage id="safety" /></SiteLayout></PageTransition>} />
        <Route path="/contact" element={<PageTransition><SiteLayout><ContactPage /></SiteLayout></PageTransition>} />
        <Route path="/blog" element={<PageTransition><SiteLayout><BlogPage /></SiteLayout></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <PresenceTracker />
          <Router>
            <Suspense fallback={<LoadingFallback />}>
              <AnimatedRoutes />
            </Suspense>
          </Router>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
