import type { FC } from 'react';
import { motion } from 'framer-motion';
import { FileText, Scale, AlertTriangle, Ban, Gavel } from 'lucide-react';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const terms = [
  {
    icon: FileText, title: 'Acceptance of Terms',
    summary: 'By using Universal Chat, you agree to these terms.',
    text: 'By accessing or using Universal Chat, you agree to be bound by these Terms of Service. If you do not agree, do not use the service. We reserve the right to update these terms at any time. Continued use after changes constitutes acceptance of the new terms. It is your responsibility to review these terms periodically for updates.',
  },
  {
    icon: Scale, title: 'User Responsibilities',
    summary: 'You must be at least 13 and sign in with Google.',
    text: 'You agree to use Universal Chat in compliance with all applicable laws and regulations. You must be at least 13 years of age to use this service. If you are between 13 and 18, you must have parental consent. You must sign in with a valid Google account — there is no anonymous or email/password registration. You are responsible for all activity associated with your Google-authenticated account. You may not share your Google account credentials with others for the purpose of accessing this service.',
  },
  {
    icon: Ban, title: 'Prohibited Uses',
    summary: 'No harassment, spam, impersonation, or illegal content.',
    text: 'You may not use Universal Chat for any illegal purpose, to harass or abuse others, to distribute spam or malware, to impersonate other users or public figures, to share explicit, violent, or harmful content, or to engage in any activity that disrupts the service for other users. Violation of these prohibitions will result in immediate termination of your access. Because authentication is tied to your Google account, violations may also be reported to Google if they involve illegal activity or Terms of Service breaches.',
  },
  {
    icon: AlertTriangle, title: 'Limitation of Liability',
    summary: 'The service is provided "as is" with no warranties.',
    text: 'Universal Chat is provided "as is" without any warranties, express or implied. We are not liable for any damages arising from your use of the service. We are not responsible for the content, actions, or messages of other users. The service relies on third-party infrastructure (Vercel, Supabase, Google) which may experience downtime or service interruptions outside our control. We make no guarantees about message delivery, data availability, or service continuity.',
  },
  {
    icon: Gavel, title: 'Intellectual Property & Content',
    summary: 'You retain rights to your messages. Google profile data belongs to Google.',
    text: 'The Universal Chat platform — including its code, design, logo, and branding — is owned by the project maintainers. By sending messages, you grant us a limited, non-exclusive license to store, transmit, and display your messages through the service. You retain all other rights to your message content. Your Google profile information (name, email, avatar) remains your property and Google\'s property as governed by Google\'s Terms of Service and Privacy Policy. We claim no ownership over your Google profile data.',
  },
];

const TermsPage: FC = () => (
  <div className="max-w-3xl mx-auto px-4 py-20">
    <motion.div className="text-center mb-16" {...fadeUp}>
      <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Terms of Service</h1>
      <p className="text-lg text-gray-600 dark:text-gray-200">Last updated: May 2026</p>
    </motion.div>

    <div className="space-y-6">
      {terms.map((section, i) => (
        <motion.section key={i} {...fadeUp} transition={{ duration: 0.6, delay: i * 0.05 }}
          className="p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50"
        >
          <div className="flex items-center gap-4 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center shrink-0">
              <section.icon size={20} className="text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">{section.title}</h2>
              <span className="inline-block mt-1 px-3 py-0.5 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold rounded-full">{section.summary}</span>
            </div>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed ml-14">{section.text}</p>
        </motion.section>
      ))}
    </div>

    <motion.div className="mt-10 p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 text-center" {...fadeUp}>
      <p className="text-sm text-gray-600 dark:text-gray-200">Questions about these terms? <a href="https://portfolio-beta-sam.vercel.app" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline">Contact us through my portfolio</a>.</p>
    </motion.div>
  </div>
);

export default TermsPage;
