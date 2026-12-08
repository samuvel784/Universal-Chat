import React, { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageSquare, Sun, Moon, LogIn, Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useChatStore } from '../../store/useChatStore';
import { useAuth } from '../../context/AuthContext';


interface SiteLayoutProps {
  children: ReactNode;
}

const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/chat', label: 'Chat' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/guidelines', label: 'Guidelines' },
  { to: '/blog', label: 'Blog' },
];

const footerLinks = [
  { to: '/terms', label: 'Terms of Service' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/daily-deletion', label: 'Daily Chat Deletion' },
  { to: '/guidelines', label: 'Community Guidelines' },
  { to: '/safety', label: 'User Safety' },
  { to: '/support', label: 'Support Center' },
  { to: '/contact', label: 'Contact' },
  { to: '/faq', label: 'FAQ' },
];

const SiteLayout: React.FC<SiteLayoutProps> = ({ children }) => {
  const location = useLocation();
  const { isDarkMode, toggleDarkMode } = useChatStore();
  const { isAuthenticated, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className={cn(
      "min-h-screen flex flex-col transition-colors duration-500 relative",
      isDarkMode ? "dark bg-[#050816] text-gray-100" : "bg-[#fafafa] text-gray-900"
    )}>
      <header className="sticky top-0 z-40 bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl border-b border-gray-200/50 dark:border-gray-800/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform">
                <MessageSquare size={18} />
              </div>
              <span className="font-bold text-lg tracking-tight text-gray-900 dark:text-white">Universal Chat</span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={cn(
                    "px-3 py-2 text-sm font-medium rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]",
                    location.pathname === link.to
                      ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800"
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-1.5">
              <button
                onClick={toggleDarkMode}
                className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]"
                aria-label="Toggle dark mode"
              >
                {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              {isAuthenticated ? (
                <Link
                  to="/profile"
                  className="hidden sm:inline-flex items-center gap-2 px-3 py-2 bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-sm font-bold rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity] hover:bg-indigo-200 dark:hover:bg-indigo-900/60"
                >
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt="" className="w-5 h-5 rounded-full object-cover" />
                  ) : (
                    <span className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-white" style={{ backgroundColor: '#6366F1' }}>{user?.display_name?.charAt(0).toUpperCase() || 'U'}</span>
                  )}
                  {user?.display_name || 'Profile'}
                </Link>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-3 py-2 sm:px-4 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-indigo-500/30 transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98]"
                >
                  <LogIn size={16} />
                  <span className="hidden sm:inline">Sign In</span>
                </Link>
              )}
              <Link
                to="/chat"
                className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm font-bold rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
              >
                Join Chat
              </Link>
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]"
                aria-label="Open menu"
              >
                <Menu size={22} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 md:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 bottom-0 w-72 max-w-[80vw] bg-white/90 dark:bg-gray-900/90 backdrop-blur-xl border-l border-white/20 dark:border-white/10 shadow-2xl z-50 md:hidden flex flex-col"
            >
              <div className="flex items-center justify-between p-5 border-b border-white/20 dark:border-white/10">
                <span className="font-bold text-base text-gray-900 dark:text-white">Menu</span>
                <button onClick={() => setMobileMenuOpen(false)} className="p-2 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                  <X size={20} />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-4 space-y-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "block px-4 py-3 text-sm font-bold rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]",
                      location.pathname === link.to
                        ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800"
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="pt-4 mt-4 border-t border-white/20 dark:border-white/10 space-y-2">
                  {isAuthenticated ? (
                    <Link
                      to="/profile"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 bg-gradient-to-br from-indigo-600 to-purple-600 text-white text-sm font-bold rounded-xl"
                    >
                      <MessageSquare size={16} />
                      {user?.display_name || 'Your profile'}
                    </Link>
                  ) : (
                    <Link
                      to="/auth"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 bg-gradient-to-br from-indigo-600 to-purple-600 text-white text-sm font-bold rounded-xl"
                    >
                      <LogIn size={16} />
                      Sign In with Google
                    </Link>
                  )}
                  <Link
                    to="/chat"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-gray-700 dark:text-gray-300 text-sm font-bold rounded-xl border border-gray-200 dark:border-gray-700"
                  >
                    <MessageSquare size={16} />
                    Join Chat
                  </Link>
                </div>
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="flex-1">
        {children}
      </main>

      <footer className="border-t border-gray-200/50 dark:border-gray-800/50 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center text-white">
                  <MessageSquare size={15} />
                </div>
                <span className="font-bold text-base text-gray-900 dark:text-white">Universal Chat</span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                A text-only chat for friends. Sign in with Google. Conversations clear every day at 3:00 AM IST.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-4">Links</h3>
              <ul className="space-y-2">
                {footerLinks.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="text-sm text-gray-600 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-4">Platform</h3>
              <ul className="space-y-2">
                <li><span className="text-sm text-gray-600 dark:text-gray-400">Built with React + Express</span></li>
                <li><span className="text-sm text-gray-600 dark:text-gray-400">Powered by Vercel + Supabase</span></li>
                <li><span className="text-sm text-gray-600 dark:text-gray-400">Google sign-in required</span></li>
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-gray-200/50 dark:border-gray-800/50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-gray-400 dark:text-gray-500">
              &copy; {new Date().getFullYear()} Universal Chat Area. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default SiteLayout;
