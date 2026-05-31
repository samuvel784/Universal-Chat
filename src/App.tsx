import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import PresenceTracker from './components/PresenceTracker';
import SiteLayout from './components/layout/SiteLayout';
import PageTransition from './components/layout/PageTransition';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const GuidelinesPage = lazy(() => import('./pages/GuidelinesPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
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
        <Route path="/chat" element={<PageTransition><ChatPage /></PageTransition>} />
        <Route path="/auth" element={<PageTransition><AuthPage /></PageTransition>} />
        <Route path="/profile" element={<PageTransition><ProfilePage /></PageTransition>} />
        <Route path="/profile/:userId" element={<PageTransition><UserProfilePage /></PageTransition>} />
        <Route path="/about" element={<PageTransition><SiteLayout><AboutPage /></SiteLayout></PageTransition>} />
        <Route path="/faq" element={<PageTransition><SiteLayout><FaqPage /></SiteLayout></PageTransition>} />
        <Route path="/guidelines" element={<PageTransition><SiteLayout><GuidelinesPage /></SiteLayout></PageTransition>} />
        <Route path="/privacy" element={<PageTransition><SiteLayout><PrivacyPage /></SiteLayout></PageTransition>} />
        <Route path="/terms" element={<PageTransition><SiteLayout><TermsPage /></SiteLayout></PageTransition>} />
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
        <PresenceTracker />
        <Router>
          <Suspense fallback={<LoadingFallback />}>
            <AnimatedRoutes />
          </Suspense>
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
