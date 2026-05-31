import { motion } from 'framer-motion';
import { ExternalLink, MessageCircle, HelpCircle } from 'lucide-react';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const ContactPage = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-16" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Contact Us</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Have a question, suggestion, or need help? Reach out through my portfolio.</p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {[
          { icon: ExternalLink, title: 'Portfolio', desc: 'Visit my portfolio', sub: 'Contact me directly through my site' },
          { icon: MessageCircle, title: 'Community', desc: 'Join the chat room', sub: 'Get instant help from the community' },
          { icon: HelpCircle, title: 'FAQ', desc: 'Visit our FAQ page', sub: 'Quick answers to common questions' },
        ].map((card, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}
            className="p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 text-center hover:shadow-lg hover:border-indigo-500/20 transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-600/10 flex items-center justify-center mx-auto mb-4">
              <card.icon size={24} className="text-indigo-600 dark:text-indigo-400" />
            </div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-1">{card.title}</h3>
            <p className="text-sm text-indigo-600 dark:text-indigo-400 font-medium mb-1">{card.desc}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">{card.sub}</p>
          </motion.div>
        ))}
      </div>

      <motion.div className="max-w-xl mx-auto" {...fadeUp}>
        <a
          href="https://portfolio-beta-sam.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-3 px-8 py-5 bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-lg rounded-2xl shadow-2xl shadow-indigo-500/30 transition-all active:scale-[0.98] hover:shadow-indigo-500/50"
        >
          <ExternalLink size={22} />
          Visit Portfolio
        </a>
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-4">
          Visit my portfolio to send me a message, see my work, or connect on social media.
        </p>
      </motion.div>
    </div>
  );
};

export default ContactPage;
