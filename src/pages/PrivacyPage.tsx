import { type FC } from 'react';
import { motion } from 'framer-motion';
import { Shield, Database, Wifi, Eye, FileText, Check, X } from 'lucide-react';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const comparisonData = [
  { feature: 'Authentication', us: 'Google OAuth (no password stored)', others: 'Email/password or phone' },
  { feature: 'Message Storage', us: 'Postgres database + IndexedDB cache', others: 'Proprietary server database' },
  { feature: 'Email Required', us: <X size={16} className="text-red-500" />, others: <Check size={16} className="text-emerald-500" /> },
  { feature: 'Phone Required', us: <X size={16} className="text-red-500" />, others: <Check size={16} className="text-emerald-500" /> },
  { feature: 'Tracking / Analytics', us: <X size={16} className="text-red-500" />, others: <Check size={16} className="text-emerald-500" /> },
  { feature: 'Data Portability', us: 'Request via portfolio contact', others: 'Request deletion form' },
];

const PrivacyPage: FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-16" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Privacy Policy</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Last updated: May 2026</p>
      </motion.div>

      {/* Data Flow Visualization */}
      <motion.section className="mb-16" {...fadeUp}>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6 text-center">Data Flow</h2>
        <div className="p-8 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-3xl border border-gray-200/50 dark:border-gray-800/50">
          <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6 text-center">
            <div className="p-4">
              <div className="w-20 h-20 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mx-auto mb-2">
                <Shield size={36} className="text-emerald-600" />
              </div>
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Your Browser</p>
              <p className="text-[11px] text-gray-400 dark:text-gray-500">Google Auth · IndexedDB cache</p>
            </div>
            <motion.div className="text-2xl text-gray-300 dark:text-gray-600" animate={{ x: [0, 3, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <ArrowRightIcon />
            </motion.div>
            <div className="p-4">
              <div className="w-20 h-20 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mx-auto mb-2">
                <Wifi size={36} className="text-indigo-600" />
              </div>
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Supabase Realtime</p>
              <p className="text-[11px] text-gray-400 dark:text-gray-500">WebSocket broadcast · Presence</p>
            </div>
            <motion.div className="text-2xl text-gray-300 dark:text-gray-600" animate={{ x: [0, 3, 0] }} transition={{ duration: 2, repeat: Infinity, delay: 0.3 }}>
              <ArrowRightIcon />
            </motion.div>
            <div className="p-4">
              <div className="w-20 h-20 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-2">
                <Database size={36} className="text-amber-600" />
              </div>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400">Server Persistence</p>
               <p className="text-[11px] text-gray-400 dark:text-gray-500">Postgres</p>
            </div>
            <motion.div className="text-2xl text-gray-300 dark:text-gray-600" animate={{ x: [0, 3, 0] }} transition={{ duration: 2, repeat: Infinity, delay: 0.6 }}>
              <ArrowRightIcon />
            </motion.div>
            <div className="p-4">
              <div className="w-20 h-20 rounded-2xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mx-auto mb-2">
                <Database size={36} className="text-blue-600" />
              </div>
              <p className="text-xs font-bold text-blue-600 dark:text-blue-400">Local Cache</p>
              <p className="text-[11px] text-gray-400 dark:text-gray-500">IndexedDB on your device</p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Comparison Table */}
      <motion.section className="mb-16" {...fadeUp}>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6 text-center">What We Store vs What Others Store</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-3xl border border-gray-200/50 dark:border-gray-800/50">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Data</th>
                <th className="px-4 py-3 text-center text-xs font-bold text-emerald-600 uppercase tracking-wider">Universal Chat</th>
                <th className="px-4 py-3 text-center text-xs font-bold text-red-500 uppercase tracking-wider">Other Platforms</th>
              </tr>
            </thead>
            <tbody>
              {comparisonData.map((row, i) => (
                <tr key={i} className="border-b border-gray-100 dark:border-gray-800/50">
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300 font-medium">{row.feature}</td>
                  <td className="px-4 py-3 text-center text-xs text-gray-600 dark:text-gray-400 align-middle">{row.us}</td>
                  <td className="px-4 py-3 text-center text-xs text-gray-600 dark:text-gray-400 align-middle">{row.others}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.section>

      {/* Policy Sections */}
      <div className="space-y-8">
        {[
          { icon: Shield, title: 'Authentication (Google OAuth)', text: 'When you sign in with Google, we receive your Google profile information: your name, email address, and avatar URL. This is the minimum required to create a persistent identity on the platform. We never see or store your Google password — authentication is handled entirely by Google\'s OAuth 2.0 system. Your Google account ID is stored in our database and used to associate your messages and profile with your identity across sessions.' },
          { icon: Database, title: 'Message Persistence', text: 'Your messages are stored in a Supabase Postgres database. Each message record contains the message text, your sender ID (linked to your Google account), and a timestamp. Messages are encrypted at rest (Postgres transparent data encryption) and transmitted over TLS/SSL. There are no IP logs, user agent logs, or session metadata associated with your messages. You can delete your individual messages using the delete option on each message bubble.' },
          { icon: Wifi, title: 'Realtime Communication', text: 'Messages are transmitted through Supabase Realtime — a WebSocket-based engine built on PostgreSQL replication. When you send a message, your browser publishes it via Realtime Broadcast, which delivers it to all other connected clients. Connection metadata (online status, typing indicators) is shared only through Realtime Presence events and is never logged server-side. When you disconnect, your presence is automatically removed and a leave event is broadcast to other clients.' },
          { icon: Database, title: 'Local Cache (IndexedDB)', text: 'For performance and offline access, your chat history is cached locally on your device using IndexedDB, a browser-based structured database. The cache stores the most recent 1,000 messages per room. This data never syncs across devices — it is local to your browser profile. You can clear it at any time via browser settings. Clearing your cache does not delete messages from the server database.' },
          { icon: Eye, title: 'Data Collection & Use', text: 'We collect only the minimum data required for the service to function. Specifically: your Google profile name, email, and avatar URL (for authentication and display), your message text and metadata (for the chat experience), and connection presence (for online indicators). There are NO tracking scripts, NO analytics services (no Google Analytics, no Mixpanel, no Hotjar), NO advertising cookies, NO fingerprinting libraries, and NO third-party data sharing. We do not sell, rent, or share your personal information with any third parties.' },
          { icon: FileText, title: 'Your Rights', text: 'You have the right to access, export, and delete your data. To request data deletion or export, please contact us through our portfolio site. You can also delete individual messages using the delete option on each message bubble in the chat. Clearing your browser data removes your local cache but does not delete data from the server — a deletion request is required for complete removal. We will respond to all data requests within 30 days as required by applicable privacy regulations.' },
        ].map((section, i) => (
          <motion.section key={i} {...fadeUp} transition={{ duration: 0.6, delay: i * 0.05 }} className="p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center shrink-0">
                <section.icon size={20} className="text-indigo-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">{section.title}</h2>
                <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed">{section.text}</p>
              </div>
            </div>
          </motion.section>
        ))}
      </div>
    </div>
  );
};

function ArrowRightIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 5l7 7-7 7"/></svg>;
}

export default PrivacyPage;
