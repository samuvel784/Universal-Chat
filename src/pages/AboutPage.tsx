import type { FC } from 'react';
import { motion } from 'framer-motion';
import { Shield, Globe, Heart, Lock, ArrowRight, Server, Monitor, Wifi } from 'lucide-react';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const steps = [
  { icon: Monitor, title: '1. Open Browser', desc: 'No installation needed. Visit the site and you\'re ready.' },
  { icon: Heart, title: '2. Choose Identity', desc: 'Pick a nickname and color. Stored in your browser only.' },
  { icon: Wifi, title: '3. Connect via Supabase Realtime', desc: 'A secure realtime channel connects you to the chat room.' },
  { icon: Globe, title: '4. Chat Realtime', desc: 'Messages broadcast instantly to everyone in the room.' },
  { icon: Lock, title: '5. Local Storage', desc: 'Your history saves to IndexedDB. You control your data.' },
];

const AboutPage: FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-16" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">About Universal Chat</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">A privacy-first realtime communication platform built for people, not for profit.</p>
      </motion.div>

      {/* How It Works */}
      <section className="mb-20">
        <motion.h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-10 text-center" {...fadeUp}>How It Works</motion.h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {steps.map((step, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}
              className="relative text-center p-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-600/10 flex items-center justify-center mx-auto mb-3">
                <step.icon size={28} className="text-indigo-600 dark:text-indigo-400" />
              </div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-1">{step.title}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">{step.desc}</p>
              {i < steps.length - 1 && (
                <ArrowRight size={20} className="hidden md:block absolute -right-3 top-8 text-gray-300 dark:text-gray-600" />
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* Architecture Diagram */}
      <section className="mb-20">
        <motion.h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-8 text-center" {...fadeUp}>Architecture</motion.h2>
        <motion.div className="p-8 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-3xl border border-gray-200/50 dark:border-gray-800/50" {...fadeUp}>
          <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8">
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg">
                <Monitor size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Your Browser</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Identity · History · UI</span>
            </div>
            <motion.div className="hidden md:block text-2xl text-indigo-400" animate={{ x: [0, 5, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <Wifi size={24} />
            </motion.div>
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg">
                <Server size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Supabase</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Realtime · Auth · Database</span>
            </div>
            <motion.div className="hidden md:block text-2xl text-indigo-400" animate={{ x: [0, 5, 0] }} transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}>
              <Wifi size={24} />
            </motion.div>
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg">
                <Globe size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Other Browsers</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Connected peers</span>
            </div>
          </div>
          <div className="mt-6 text-center">
            <span className="inline-flex items-center gap-2 px-4 py-2 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[11px] font-bold rounded-full">
              <Lock size={12} /> Data encrypted at rest
            </span>
          </div>
        </motion.div>
      </section>

      {/* Mission */}
      <motion.section className="mb-16 p-8 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-3xl border border-gray-200/50 dark:border-gray-800/50" {...fadeUp}>
        <div className="flex items-start gap-4 mb-6">
          <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center shrink-0">
            <Shield size={24} className="text-indigo-600" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Our Mission</h2>
            <p className="text-gray-600 dark:text-gray-200 leading-relaxed">To provide a private, instant, and accessible communication platform where anyone can connect without surrendering their personal information. We believe that meaningful conversation shouldn't require an account, an email address, or a data trail.</p>
          </div>
        </div>
      </motion.section>
    </div>
  );
};

export default AboutPage;
