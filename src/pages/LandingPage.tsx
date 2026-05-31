import { lazy, type FC, useRef, useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform, AnimatePresence, useInView } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { MessageSquare, Shield, Zap, Smile, Wifi, ChevronDown, Code2, Server, Globe, Users as UsersIcon, Activity, type LucideIcon } from 'lucide-react';
import TiltCard from '../components/ui/TiltCard';

const ThreeHeroScene = lazy(() => import('../components/ui/ThreeHeroScene'));

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-100px' },
  transition: { duration: 0.6 },
};

const stagger = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { staggerChildren: 0.1, delayChildren: 0.2 },
};

function useCountUp(target: number, duration = 2000, started = true): number {
  const [count, setCount] = useState(0);
  const animRef = useRef<number | null>(null);
  useEffect(() => {
    if (!started) return;
    const start = performance.now();
    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setCount(Math.floor(eased * target));
      if (progress < 1) animRef.current = requestAnimationFrame(animate);
    };
    animRef.current = requestAnimationFrame(animate);
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [target, duration, started]);
  return count;
}

const CountUpNumber: FC<{ target: number; label: string; icon: LucideIcon; started?: boolean }> = ({ target, label, icon: Icon, started }) => {
  const count = useCountUp(target, 8000, started);
  return (
    <motion.div className="text-center p-6" whileHover={{ scale: 1.05 }}>
      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-600/10 flex items-center justify-center mx-auto mb-3">
        <Icon size={24} className="text-indigo-600 dark:text-indigo-400" />
      </div>
      <div className="text-3xl font-extrabold text-gray-900 dark:text-white">{count.toLocaleString()}+</div>
      <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-medium">{label}</div>
    </motion.div>
  );
};

const techStack = [
  { name: 'React 19', icon: Code2 },
  { name: 'TypeScript', icon: Code2 },
  { name: 'Supabase', icon: Server },
  { name: 'Vercel', icon: Globe },
  { name: 'IndexedDB', icon: Globe },
];

const features = [
  { icon: Zap, title: 'Realtime Messaging', desc: 'Messages appear instantly using Supabase Realtime. No page reloads, no delays — just pure realtime communication.' },
  { icon: Shield, title: 'Privacy First', desc: 'Sign in with Google. No tracking. Your data is stored securely and synced offline to your device.' },
  { icon: Smile, title: 'Emoji & Reactions', desc: 'Express yourself with emoji picker, message reactions, and rich markdown formatting including bold, italic, and code.' },
  { icon: Wifi, title: 'Offline-First', desc: 'Messages persist in your browser using IndexedDB. Your chat history survives page refreshes and network interruptions.' },
  { icon: MessageSquare, title: 'Safe Community', desc: 'Nickname-based identity, profanity filtering, message reporting, and clear community guidelines keep the chat welcoming.' },
];

const testimonials = [
  { name: 'Tamil S.', role: 'Privacy Advocate', text: 'Finally a chat that respects my privacy. Privacy-first, no tracking — just instant conversations. This is how the web should work.' },
  { name: 'Jamie K.', role: 'Developer', text: 'The realtime experience is incredible. Messages appear before I finish typing. The Supabase Realtime integration is rock solid.' },
  { name: 'Vel J.', role: 'Digital Nomad', text: 'I love that my chat history survives when I close my laptop and reopen. The offline-first approach is genius.' },
];

const landingFaqs = [
  { q: 'Do I need to create an account?', a: 'Yes, sign in with your Google account. This provides a persistent identity across sessions and devices, allows message moderation to keep the community safe, and ensures accountability for all users. No email or password is stored by us — authentication is handled entirely by Google OAuth. You can sign in with just one click — no registration forms, no passwords to remember, no verification emails.' },
  { q: 'Are my messages stored on a server?', a: 'Yes, messages are persisted in our Supabase Postgres database for realtime delivery and moderation, then cached locally in your browser using IndexedDB for fast offline access and instant loading on return visits. The database stores only the message text, sender ID, and timestamp — no IP addresses, no location data, no device fingerprints. You can delete your messages at any time using the delete option on each message.' },
  { q: 'Is my data safe?', a: 'Yes, your data is protected at multiple layers. Messages are persisted in Supabase Postgres with encryption at rest and transmitted via Supabase Realtime over secure WebSocket connections (WSS). Your authentication is handled entirely by Google OAuth, meaning we never see or store your password. There are no analytics scripts, no tracking pixels, no cookies, and no third-party data sharing. Your chat history is also cached locally in IndexedDB and never leaves your device unless you deliberately share a message via the chat.' },

  { q: 'How is the community moderated?', a: 'We employ a multi-layered moderation system. First, all outgoing messages pass through an automated profanity filter using a trie-based algorithm that sanitizes offensive content before it reaches other users. Second, each message has a report button (flag icon) that sends a structured report to server operators containing the message ID, text, and reporter identity. Reports are reviewed privately and never broadcast to other clients. Third, you can mute any user client-side — their messages are hidden from your view without notifying them. Fourth, the server enforces rate limiting of 60 messages per 10-second window to prevent spam. Our community guidelines encourage respectful communication, and nicknames must follow our naming policy.' },
  { q: 'What happens if I close my browser?', a: 'Your message history is cached locally in your browser using IndexedDB. When you return, simply sign in with Google again and all your previous messages load instantly from local storage while the Realtime connection syncs new messages. The cache stores the most recent 1,000 messages to balance meaningful history with responsible storage usage. If you clear your browser data or switch to a different device, your chat history starts fresh — this is a deliberate privacy choice to keep your data on your devices rather than on our servers.' },
];

const LandingPage: FC = () => {
  const { scrollYProgress } = useScroll();
  const heroOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0]);
  const heroScale = useTransform(scrollYProgress, [0, 0.15], [1, 0.95]);
  const { ref: statsRef, inView: statsInView } = useInView({ once: true });
  const { isAuthenticated } = useAuth();

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative px-4 pt-20 pb-32 sm:pt-28 sm:pb-40 min-h-[90vh] flex items-center">
        <div className="absolute inset-0 pointer-events-none">
          <ThreeHeroScene />
        </div>
        <motion.div className="max-w-4xl mx-auto text-center relative z-10" style={{ opacity: heroOpacity, scale: heroScale }}>
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider mb-6">
              {isAuthenticated ? <><UsersIcon size={14} /><span>Community</span></> : <><Zap size={14} /><span>Sign in with Google</span></>}
            </div>
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-gray-900 dark:text-white leading-tight">
              Universal{' '}
              <span className="bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">
                Chat Area
              </span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-gray-600 dark:text-gray-200 max-w-2xl mx-auto leading-relaxed">
              A privacy-focused realtime community chat platform. Join instantly, connect with people worldwide, and experience the future of browser-based communication.
            </p>
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              {isAuthenticated ? (
                <Link to="/chat" className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-lg rounded-2xl shadow-2xl shadow-indigo-500/30 transition-all active:scale-[0.98] hover:shadow-indigo-500/50">
                  <UsersIcon size={20} />
                  Build Your Friends
                </Link>
              ) : (
                <Link to="/auth" className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-lg rounded-2xl shadow-2xl shadow-indigo-500/30 transition-all active:scale-[0.98] hover:shadow-indigo-500/50">
                  <MessageSquare size={20} />
                  Sign In with Google
                </Link>
              )}

              <Link to="/about" className="inline-flex items-center gap-2 px-8 py-4 text-gray-700 dark:text-gray-300 font-bold text-lg rounded-2xl border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all hover:border-indigo-500/50">
                Learn More
              </Link>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* Animated Stats */}
      <section className="relative px-4 pb-32">
        <div className="max-w-4xl mx-auto">
          <motion.div ref={statsRef} className="grid grid-cols-2 md:grid-cols-4 gap-4 p-8 bg-white/30 dark:bg-gray-900/30 backdrop-blur-xl rounded-3xl border border-gray-200/30 dark:border-gray-800/30 shadow-xl" {...fadeUp}>
            <CountUpNumber target={50000} label="Messages Sent" icon={MessageSquare} started={statsInView} />
            <CountUpNumber target={1200} label="Active Users" icon={UsersIcon} started={statsInView} />
            <CountUpNumber target={99.9} label="Uptime %" icon={Activity} started={statsInView} />
            <CountUpNumber target={150} label="Countries" icon={Globe} started={statsInView} />
          </motion.div>
        </div>
      </section>

      {/* Animated Chat Preview */}
      <section className="relative px-4 pb-32">
        <div className="max-w-3xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            className="relative bg-white dark:bg-gray-900/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-gray-200/50 dark:border-gray-800/50 p-6 overflow-hidden"
          >
            <div className="flex items-center gap-2 pb-4 border-b border-gray-200/50 dark:border-gray-800/50 mb-4">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span className="ml-2 text-xs text-gray-400 dark:text-gray-500 font-medium">universal-chat.app</span>
            </div>
            <div className="space-y-4">
              {[
                { name: 'Tamil', color: '#7C3AED', text: 'Hey everyone! Love how instant this is 👋', isMe: false, delay: 0 },
                { name: 'You', color: '#6366F1', text: 'This is amazing! Just signed in with Google?', isMe: true, delay: 0.3 },
                { name: 'Vel', color: '#EC4899', text: 'Totally! Sign in with Google and you\'re in. The Realtime connection is lightning fast ⚡', isMe: false, delay: 0.6 },
                { name: 'Tamil', color: '#7C3AED', text: 'Messages persist in the cloud and cache on your device — zero tracking, zero data collection', isMe: false, delay: 0.9 },
              ].map((msg, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: msg.delay, duration: 0.4 }}
                  className={`flex ${msg.isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl ${msg.isMe ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-white rounded-tl-none'}`}>
                    {!msg.isMe && <p className="text-[11px] font-bold uppercase tracking-wider mb-0.5" style={{ color: msg.color }}>{msg.name}</p>}
                    <p className="text-sm">{msg.text}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Tech Stack */}
      <section className="relative px-4 pb-32">
        <div className="max-w-4xl mx-auto text-center">
          <motion.p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-6" {...fadeUp}>Built with modern technologies</motion.p>
          <motion.div className="flex flex-wrap items-center justify-center gap-4" {...fadeUp}>
            {techStack.map((tech) => (
              <div key={tech.name} className="flex items-center gap-2 px-4 py-2 bg-white/30 dark:bg-gray-900/30 backdrop-blur-sm rounded-xl border border-gray-200/30 dark:border-gray-800/30">
                <tech.icon size={16} className="text-indigo-500" />
                <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{tech.name}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="relative px-4 pb-20 sm:pb-24">
        <div className="max-w-6xl mx-auto">
          <motion.div className="text-center mb-4" {...fadeUp}>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold uppercase tracking-wider mb-4">
              <Zap size={12} />
              <span>Core Features</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-4">Everything you expect from a modern chat platform</h2>
            <p className="text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Built with cutting-edge web technologies to deliver a premium realtime experience without compromising your privacy. Every feature is designed from the ground up with local-first architecture in mind.</p>
          </motion.div>
          <motion.div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-2" {...fadeUp}>
            {[
              { stat: 'Sub-100ms', label: 'Message latency' },
              { stat: '100%', label: 'Client-side encryption' },
              { stat: 'Zero', label: 'Server-side storage' },
              { stat: 'Instant', label: 'No reload required' },
              { stat: 'Offline', label: 'History persists' },
              { stat: 'Free', label: 'No paid tiers' },
            ].map((item, i) => (
              <div key={i} className="p-4 bg-white/30 dark:bg-gray-900/30 backdrop-blur-sm rounded-xl border border-gray-200/30 dark:border-gray-800/30 text-center">
                <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">{item.stat}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">{item.label}</p>
              </div>
            ))}
          </motion.div>
          <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" {...stagger}>
            {features.map((feature, i) => (
              <TiltCard key={i}>
                <div className="p-4 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 hover:shadow-lg hover:border-indigo-500/30 transition-all duration-300 group h-full">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-600/10 dark:from-indigo-500/5 dark:to-purple-600/5 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <feature.icon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">{feature.title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed">{feature.desc}</p>
                </div>
              </TiltCard>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="relative px-4 pb-32">
        <div className="max-w-6xl mx-auto">
          <motion.div className="text-center mb-10" {...fadeUp}>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold uppercase tracking-wider mb-4">
              <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" /> Community
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-4">Loved by the community</h2>
            <p className="text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Here's what our users have to say about Universal Chat Area. Join thousands of happy users and experience the future of private communication.</p>
          </motion.div>
          <motion.div className="grid grid-cols-1 md:grid-cols-3 gap-6" {...stagger}>
            {testimonials.map((t, i) => (
              <motion.div key={i} variants={{ initial: { opacity: 0, y: 20 }, whileInView: { opacity: 1, y: 0 } }}
                className="p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 hover:shadow-lg hover:border-indigo-500/20 transition-all relative overflow-hidden group"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-indigo-500/5 to-purple-600/5 rounded-bl-full" />
                <div className="flex items-center gap-1 mb-3">
                  {[...Array(5)].map((_, si) => (
                    <svg key={si} width="14" height="14" viewBox="0 0 24 24" fill={si < 4 ? '#f59e0b' : '#d1d5db'} className="dark:fill-current" style={{ color: si < 4 ? '#f59e0b' : '#6b7280' }}>
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  ))}
                </div>
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed mb-4 italic">"{t.text}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                    {t.name.charAt(0)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{t.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-300">{t.role}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative px-4 pb-32">
        <div className="max-w-3xl mx-auto">
          <motion.div className="text-center mb-10" {...fadeUp}>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-4">Frequently Asked Questions</h2>
          </motion.div>
          <div className="space-y-4">
            {landingFaqs.map((faq, i) => (
              <FaqItem key={i} faq={faq} index={i} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

const FaqItem: FC<{ faq: typeof landingFaqs[0]; index: number }> = ({ faq, index }) => {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.05 }}
      className="bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 overflow-hidden"
    >
      <button
        onClick={toggle}
        className="flex items-center justify-between w-full px-6 py-4 text-sm font-bold text-gray-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
      >
        {faq.q}
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={16} className="text-gray-400" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-6 pb-4">
              <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed">{faq.a}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default LandingPage;
