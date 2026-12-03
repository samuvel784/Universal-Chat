import { lazy, type FC, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { MessageSquare, Shield, Zap, Smile, Wifi, ChevronDown, Code2, Server, Globe, Users as UsersIcon } from 'lucide-react';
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

const techStack = [
  { name: 'React 19', icon: Code2 },
  { name: 'TypeScript', icon: Code2 },
  { name: 'Supabase', icon: Server },
  { name: 'Vercel', icon: Globe },
  { name: 'IndexedDB', icon: Globe },
];

const features = [
  { icon: Zap, title: 'Fast messaging', desc: 'Messages in #general refresh every few seconds while your tab is open, and direct conversations sync on a short timer.' },
  { icon: Shield, title: 'Sign in with Google', desc: 'No new password to remember. We never see your Google password.' },
  { icon: Smile, title: 'Emoji & Reactions', desc: 'Express yourself with emoji, reactions, replies and simple text formatting. Chats are text only: no attachments.' },
  { icon: Wifi, title: 'Fresh Every Day', desc: 'Conversations are cleared automatically every day at 3:00 AM IST. Your friends and chat rooms stay.' },
  { icon: MessageSquare, title: 'Safety Tools', desc: 'Block, mute and report people, get help from the Support Center, and read clear community guidelines.' },
];


const landingFaqs = [
  { q: 'Do I need to create an account?', a: 'Yes. You sign in with your Google account. We receive your name, e-mail address and profile picture from Google, never your password.' },
  { q: 'Are my messages stored on a server?', a: 'Yes. Messages are stored in our database so they can be delivered, and they are cleared automatically every day at 3:00 AM IST. Your browser may keep a local copy of recent messages, which you can clear in Settings. Messages are not end-to-end encrypted.' },
  { q: 'What gets deleted every day?', a: 'Messages and their reactions. Your account, friends, chat rooms, profile and settings stay, so you and your friends start each day with an empty conversation.' },
  { q: 'How is the community kept safe?', a: 'You can block, mute and report people. Moderators review reports and can temporarily suspend accounts, and every moderation action is recorded. Be careful with people you don’t know and never share passwords or one-time codes.' },
  { q: 'Can I send images, files or voice messages?', a: 'No. Universal Chat Area is text only: messages, emoji, replies and reactions.' },
];

const LandingPage: FC = () => {
  const { scrollYProgress } = useScroll();
  const heroOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0]);
  const heroScale = useTransform(scrollYProgress, [0, 0.15], [1, 0.95]);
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
              {isAuthenticated ? <><UsersIcon size={14} /><span>Friends-only chat</span></> : <><Zap size={14} /><span>Sign in with Google</span></>}
            </div>
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-gray-900 dark:text-white leading-tight">
              Universal{' '}
              <span className="bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">
                Chat Area
              </span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-gray-600 dark:text-gray-200 max-w-2xl mx-auto leading-relaxed">
              A small, text-only chat for you and your friends. Sign in with Google, send a friend request, and talk in a friends-only #general room or one-to-one.
            </p>
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              {isAuthenticated ? (
                <Link to="/chat" className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-lg rounded-2xl shadow-2xl shadow-indigo-500/30 transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98] hover:shadow-indigo-500/50">
                  <UsersIcon size={20} />
                  Build Your Friends
                </Link>
              ) : (
                <Link to="/auth" className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-lg rounded-2xl shadow-2xl shadow-indigo-500/30 transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98] hover:shadow-indigo-500/50">
                  <MessageSquare size={20} />
                  Sign In with Google
                </Link>
              )}

              <Link to="/about" className="inline-flex items-center gap-2 px-8 py-4 text-gray-700 dark:text-gray-300 font-bold text-lg rounded-2xl border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-[color,background-color,border-color,box-shadow,transform,opacity] hover:border-indigo-500/50">
                Learn More
              </Link>
            </div>
          </motion.div>
        </motion.div>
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
                { name: 'Tamil', color: '#7C3AED', text: 'Hey everyone! Love how simple this is 👋', isMe: false, delay: 0 },
                { name: 'You', color: '#6366F1', text: 'This is amazing! Just signed in with Google?', isMe: true, delay: 0.3 },
                { name: 'Vel', color: '#EC4899', text: 'Totally! Sign in with Google and you\'re in. Block, mute and report tools are built in ⚡', isMe: false, delay: 0.6 },
                { name: 'Tamil', color: '#7C3AED', text: 'Conversations clear automatically every day at 3:00 AM IST — your friends stay 🙌', isMe: false, delay: 0.9 },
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
            <p className="text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">A focused, text-only chat with the safety tools and privacy controls you’d expect: block, mute, report, a support center and automatic daily cleanup.</p>
          </motion.div>
          <motion.div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-2" {...fadeUp}>
            {[
              { stat: 'Text only', label: 'No attachments' },
  { stat: '3:00 AM IST', label: 'Daily chat reset' },
  { stat: 'Google', label: 'Sign-in, no passwords' },
  { stat: 'Block', label: 'Mute and report' },
  { stat: 'Support', label: 'Ticket Center' },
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
                <div className="p-4 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 hover:shadow-lg hover:border-indigo-500/30 transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-300 group h-full">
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
