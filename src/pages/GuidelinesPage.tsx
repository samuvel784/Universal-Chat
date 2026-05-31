import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Shield, Ban, Flag, MessageCircle, ThumbsUp, ThumbsDown } from 'lucide-react';
import { cn } from '../lib/utils';

const guidelines = [
  { icon: ThumbsUp, title: 'Allowed Behavior', desc: 'Respectful conversations, emoji and reactions, constructive feedback, helping other users.', examples: ['Greeting new members with a warm welcome', 'Sharing helpful information and resources', 'Using reactions to show appreciation'] },
  { icon: ThumbsDown, title: 'Prohibited Content', desc: 'Explicit or sexual content, hate speech and discrimination, harassment and bullying, spam and self-promotion, illegal activity.', examples: ['No racial slurs or discriminatory language', 'No sharing of explicit images', 'No targeted harassment of any user'] },
  { icon: Ban, title: 'Spam Policy', desc: 'Message cooldowns enforced automatically. Excessive messaging triggers temporary restrictions. Permanent restrictions for repeat offenders.', examples: ['Repeated copy-paste messages', 'Sending the same link to multiple users', 'Flooding the chat with repeated characters'] },
  { icon: Flag, title: 'Harassment Rules', desc: 'No targeted attacks, doxxing, impersonation, or coordinated harassment. Use the mute and report features for problematic users.', examples: ['Sharing someone\'s personal information', 'Creating accounts to impersonate others', 'Organizing group harassment campaigns'] },
  { icon: MessageCircle, title: 'Reporting Process', desc: 'Click the flag icon on any message to report it. Reports are reviewed by moderators. False reporting may result in restrictions.', examples: ['Report inappropriate content immediately', 'Provide context when possible', 'Don\'t use reports to settle arguments'] },
  { icon: Shield, title: 'Enforcement', desc: 'Automated profanity filtering catches offensive content before it reaches others. Community reports supplement automated systems. Transparency in all moderation actions.', examples: ['Warnings for first-time violations', 'Temporary mutes for repeat offenses', 'Permanent ban for severe violations'] },
];

const GuidelineSection: React.FC<{ guideline: typeof guidelines[0]; isOpen: boolean; onToggle: () => void }> = ({ guideline, isOpen, onToggle }) => (
  <motion.div layout className="bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 overflow-hidden">
    <button onClick={onToggle} className="w-full flex items-center gap-4 p-5 text-left">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-600/10 flex items-center justify-center shrink-0">
        <guideline.icon size={20} className="text-indigo-600 dark:text-indigo-400" />
      </div>
      <div className="flex-1">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">{guideline.title}</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{guideline.desc}</p>
      </div>
      <ChevronDown size={18} className={cn("text-gray-400 transition-transform shrink-0", isOpen && "rotate-180")} />
    </button>
    <AnimatePresence>
      {isOpen && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
          <div className="px-5 pb-5 space-y-2">
            {guideline.examples.map((ex, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                <span className="text-indigo-500 mt-0.5">·</span>
                <span>{ex}</span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </motion.div>
);

const GuidelinesPage = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="max-w-3xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-12" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Community Guidelines</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Our commitment to maintaining a safe, respectful, and welcoming environment for everyone.</p>
      </motion.div>

      {/* Quick Summary Badges */}
      <motion.div className="flex flex-wrap justify-center gap-2 mb-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {guidelines.map((g, i) => (
          <button key={i} onClick={() => setOpenIndex(openIndex === i ? null : i)}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all border", openIndex === i ? "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800" : "bg-white/50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 border-gray-200/50 dark:border-gray-800/50 hover:border-indigo-300 dark:hover:border-indigo-700")}
          >
            <g.icon size={12} />
            {g.title.split(' ')[0]}
          </button>
        ))}
      </motion.div>

      <div className="space-y-3">
        {guidelines.map((guideline, i) => (
          <GuidelineSection key={i} guideline={guideline} isOpen={openIndex === i} onToggle={() => setOpenIndex(openIndex === i ? null : i)} />
        ))}
      </div>

      <motion.div className="mt-10 p-6 bg-amber-50 dark:bg-amber-900/10 rounded-2xl border border-amber-200/50 dark:border-amber-700/30" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}>
        <p className="text-sm text-amber-700 dark:text-amber-300 text-center">Guidelines may be updated to reflect community needs. Check this page periodically for changes. Last updated: May 2026.</p>
      </motion.div>
    </div>
  );
};

export default GuidelinesPage;
