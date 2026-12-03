import type { FC } from 'react';
import { motion } from 'framer-motion';
import { Shield, Heart, Lock, ArrowRight, Server, Monitor, Wifi, Users } from 'lucide-react';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const steps = [
  { icon: Monitor, title: '1. Open the site', desc: 'Universal Chat Area runs in your browser. There is nothing to install.' },
  { icon: Heart, title: '2. Sign in with Google', desc: 'Your Google name, e-mail address and picture identify your account. We never see your password.' },
  { icon: Users, title: '3. Add friends', desc: '#general is friends-only. Send a request, and once it is accepted you can talk.' },
  { icon: Wifi, title: '4. Chat', desc: '#general refreshes every few seconds. Direct conversations refresh faster while open.' },
  { icon: Lock, title: '5. A fresh start each day', desc: 'Messages and reactions are deleted every day at 3:00 AM IST. Accounts, friends and rooms stay.' },
];

const AboutPage: FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-16" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">About Universal Chat Area</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">A small, text-only chat platform for you and the people you choose to connect with.</p>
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

      {/* Architecture */}
      <section className="mb-20">
        <motion.h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-8 text-center" {...fadeUp}>Architecture</motion.h2>
        <motion.div className="p-8 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-3xl border border-gray-200/50 dark:border-gray-800/50" {...fadeUp}>
          <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8">
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg">
                <Monitor size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Your browser</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Interface · local message cache</span>
            </div>
            <motion.div className="hidden md:block text-2xl text-indigo-400" animate={{ x: [0, 5, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <Wifi size={24} />
            </motion.div>
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg">
                <Server size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Our API</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Redis-free Express service</span>
            </div>
            <motion.div className="hidden md:block text-2xl text-indigo-400" animate={{ x: [0, 5, 0] }} transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}>
              <Wifi size={24} />
            </motion.div>
            <div className="flex flex-col items-center gap-2 p-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg">
                <Shield size={32} />
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Postgres</span>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">Supabase-hosted database</span>
            </div>
          </div>
          <div className="mt-6 text-center">
            <span className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold rounded-full">
              <Lock size={12} /> Traffic is served over HTTPS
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
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Our approach</h2>
            <p className="text-gray-600 dark:text-gray-200 leading-relaxed">
              Universal Chat Area is deliberately small. It asks for a Google sign-in, keeps conversations to friends, and deletes messages every day. We don’t run advertising or sell data. Messages are not end-to-end encrypted, so please don’t share passwords or other sensitive details. Read the <a className="text-indigo-600 dark:text-indigo-400 underline" href="/privacy">Privacy Policy</a> and <a className="text-indigo-600 dark:text-indigo-400 underline" href="/terms">Terms of Service</a> for the full picture.
            </p>
          </div>
        </div>
      </motion.section>
    </div>
  );
};

export default AboutPage;
