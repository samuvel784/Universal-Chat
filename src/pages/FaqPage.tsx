import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, User, Zap, Database, Smartphone, Flag, Palette, MessageSquare, Search, ThumbsUp, ThumbsDown } from 'lucide-react';
import { cn } from '../lib/utils';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const P = ({ children }: { children: React.ReactNode }) => <p className="mb-3 last:mb-0">{children}</p>;

const faqs = [
  {
    icon: HelpCircle, color: 'bg-indigo-100 dark:bg-indigo-900/30', iconColor: 'text-indigo-600',
    category: 'General',
    question: 'What is Universal Chat Area?',
    answer: (
      <>
        <P>Universal Chat Area is a text-only chat for friends. You sign in with Google, add friends, and talk in the friends-only #general room or in one-to-one conversations with your friends. You can send text, emoji, replies and reactions. Images, video, audio and files can’t be sent.</P>
        <P>Conversations are cleared automatically every day at 3:00 AM IST. Your account, friends and chat rooms stay.</P>
      </>
    ),
  },
  {
    icon: Database, color: 'bg-amber-100 dark:bg-amber-900/30', iconColor: 'text-amber-600',
    category: 'Privacy',
    question: 'How long are my messages kept?',
    answer: (
      <>
        <P>Messages are stored on our database so they can be delivered, and they are removed in the daily reset at 3:00 AM IST. Reactions are removed with them. After a reset, you and your friends still see each other and start with an empty conversation.</P>
        <P>Your browser also keeps a local copy of recent messages for faster loading. You can remove it any time in Settings → Privacy → Clear Chat Cache, and it is removed when you sign out. Messages are not end-to-end encrypted, so please don’t share passwords or other sensitive details. Read the Privacy Policy for the full picture, including what deletion does and doesn’t guarantee.</P>
      </>
    ),
  },
  {
    icon: User, color: 'bg-emerald-100 dark:bg-emerald-900/30', iconColor: 'text-emerald-600',
    category: 'Usage',
    question: 'How does sign-in and my profile work?',
    answer: (
      <>
        <P>You sign in with your Google account. We receive your name, e-mail address and profile picture from Google, never your password. You can edit your display name, bio, status and avatar from the Profile page; profile edits have a cooldown to prevent impersonation.</P>
        <P>You can delete your account from the Profile page.</P>
      </>
    ),
  },
  {
    icon: Zap, color: 'bg-purple-100 dark:bg-purple-900/30', iconColor: 'text-purple-600',
    category: 'Technical',
    question: 'How do messages get delivered?',
    answer: (
      <P>When you send a message our server first checks that you’re allowed to send it and stores it. #general updates live for friends who are online, with a periodic refresh as a fallback; direct conversations refresh every few seconds. The server decides who can read what: for example, it refuses messages between two people when either has blocked the other. #general is visible only to you and your accepted friends.</P>
    ),
  },
  {
    icon: Database, color: 'bg-cyan-100 dark:bg-cyan-900/30', iconColor: 'text-cyan-600',
    category: 'Usage',
    question: 'What happens if I close my browser?',
    answer: (
      <P>You stay signed in on that browser until you sign out or your session expires. When you come back, your conversations load from our server, so anything that was cleared in the daily reset is gone. A local copy of recent messages in your browser is only a cache and is never used to bring back messages the server has cleared.</P>
    ),
  },
  {
    icon: Smartphone, color: 'bg-pink-100 dark:bg-pink-900/30', iconColor: 'text-pink-600',
    category: 'General',
    question: 'Is there a mobile app?',
    answer: (
      <P>There is no separate app. Universal Chat Area is a web app that adapts to phones and tablets, and most browsers let you add it to your home screen.</P>
    ),
  },
  {
    icon: Flag, color: 'bg-red-100 dark:bg-red-900/30', iconColor: 'text-red-600',
    category: 'Safety',
    question: 'How do I block, mute or report someone?',
    answer: (
      <>
        <P><strong>Block</strong> stops messages and friend requests between you and the other person and hides their messages from you. They aren’t told. Your friendship is kept, and you can unblock them in Settings → Blocked users.</P>
        <P><strong>Mute</strong> silences notifications from a friend. They stay in your friend list, and you can still read their messages when you open the conversation. Manage muted people in Settings → Muted users.</P>
        <P><strong>Report</strong> from a message’s menu or from someone’s profile. Choose a category and add an explanation if you like. We keep a copy of the reported message with the report because chats are deleted every day. Track the status of your reports in Settings → My reports. A status only changes when a moderator actually acts on the report.</P>
      </>
    ),
  },
  {
    icon: MessageSquare, color: 'bg-sky-100 dark:bg-sky-900/30', iconColor: 'text-sky-600',
    category: 'Safety',
    question: 'Who moderates the community, and what can they do?',
    answer: (
      <P>Authorised administrators review reports and support tickets. They can update report statuses, reply to tickets, and temporarily suspend or reinstate accounts. Every administrator action is recorded with who did it, when and why. Messages also pass a basic profanity filter in your browser before they are sent. See the Community Guidelines for what isn’t allowed.</P>
    ),
  },
  {
    icon: Palette, color: 'bg-violet-100 dark:bg-violet-900/30', iconColor: 'text-violet-600',
    category: 'Usage',
    question: 'Can I change how the app looks?',
    answer: (
      <P>Yes. Settings → General has dark mode, text size, message spacing and whether Enter sends your message. These preferences are stored in your browser.</P>
    ),
  },
  {
    icon: MessageSquare, color: 'bg-green-100 dark:bg-green-900/30', iconColor: 'text-green-600',
    category: 'General',
    question: 'How do I get help?',
    answer: (
      <>
        <P>For account, login or messaging problems, open the Support Center from the menu and create a ticket. You’ll get a ticket reference and can follow its status.</P>
        <P>For anything else, use the contact form on my portfolio: <a href="https://portfolio-beta-sam.vercel.app" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 underline">portfolio-beta-sam.vercel.app</a>. If you are in danger, contact your local emergency services first.</P>
      </>
    ),
  },
  {
    icon: User, color: 'bg-indigo-100 dark:bg-indigo-900/30', iconColor: 'text-indigo-600',
    category: 'General',
    question: 'Is there an age requirement?',
    answer: (
      <>
        <P><strong>Universal Chat Area is for adults aged 18 and over only.</strong> It is not designed for children or teenagers. If you are under 18, please do not create an account or use the site.</P>
        <P>If you believe a minor is using the service, report it through the contact form on the portfolio. Accounts that belong to minors may be suspended or removed. Never share personal details, meet strangers, or arrange payments through the chat.</P>
      </>
    ),
  },
  {
    icon: MessageSquare, color: 'bg-sky-100 dark:bg-sky-900/30', iconColor: 'text-sky-600',
    category: 'General',
    question: 'Is #general a public chat room?',
    answer: (
      <>
        <P>No. #general is a friends-only room. Only you and people you have accepted as friends can read it. It is not a global or public lobby, and strangers cannot join it.</P>
        <P>Direct messages are visible only to the two people in the conversation. The server still processes messages to deliver them, enforce blocks and handle reports, so this is not a private anonymous network.</P>
      </>
    ),
  },
  {
    icon: Search, color: 'bg-emerald-100 dark:bg-emerald-900/30', iconColor: 'text-emerald-600',
    category: 'Usage',
    question: 'What is the six-digit #ID next to my name?',
    answer: (
      <>
        <P>Every account gets a unique six-digit public ID the first time it signs in with Google. You do not choose it, and it is never reused after an account is deleted. Your ID is shown in the sidebar and on your profile; you can copy it with the copy button.</P>
        <P>Friends can search for you by display name or by ID in the friend search box. Share your ID only with people you trust. The owner’s account is <strong>#000000</strong>; regular accounts start at <strong>#000001</strong>.</P>
      </>
    ),
  },
  {
    icon: Smartphone, color: 'bg-violet-100 dark:bg-violet-900/30', iconColor: 'text-violet-600',
    category: 'Usage',
    question: 'Can I use the same account on more than one device?',
    answer: (
      <>
        <P>Yes. Sign in with the same Google account on each device and you will see the same account, friends and conversations. Each browser keeps its own local cache of recent messages.</P>
        <P>On a shared or public computer, sign out from the Profile page when you finish. Signing out clears the session cookie; you can also remove the browser’s local chat cache in Settings → Privacy.</P>
      </>
    ),
  },
  {
    icon: User, color: 'bg-teal-100 dark:bg-teal-900/30', iconColor: 'text-teal-600',
    category: 'Privacy',
    question: 'How does online status work?',
    answer: (
      <>
        <P>You appear online to your friends while the site is open and your browser is sending a recent heartbeat. If you close the site, sign out, or your browser stops sending heartbeats, you are shown as offline after about two minutes.</P>
        <P>Only accepted friends see the online list. There is no public directory of who is online. A background tab may keep you online for a short time until the heartbeat stops; signing out marks you offline immediately.</P>
      </>
    ),
  },
  {
    icon: Database, color: 'bg-amber-100 dark:bg-amber-900/30', iconColor: 'text-amber-600',
    category: 'Privacy',
    question: 'What information do you collect, and can I delete it?',
    answer: (
      <>
        <P>From Google we receive your name, e-mail address and profile picture. You may add a display name, bio, status and avatar. We also store your friendships, messages, reactions, reports, support tickets and policy acceptances. We never receive your Google password.</P>
        <P>You can delete your account from the Profile page. That removes your account, profile, friendships, messages and related records from the active database. Messages are also cleared for everyone every day at 3:00 AM IST. Copies may remain for a limited time in provider backups and logs, and other people may have screenshotted what you sent, so deletion cannot guarantee every copy everywhere is erased.</P>
      </>
    ),
  },
  {
    icon: Database, color: 'bg-rose-100 dark:bg-rose-900/30', iconColor: 'text-rose-600',
    category: 'Privacy',
    question: 'Are my chats end-to-end encrypted?',
    answer: (
      <>
        <P>No. Messages are protected in transit and stored so they can be delivered, but they are not end-to-end encrypted. The server processes message text to enforce blocks, handle reports and run basic moderation.</P>
        <P>Please do not send passwords, one-time codes, bank details, medical information or anything else you would not want processed by the service. For sensitive conversations, use a dedicated end-to-end encrypted app instead.</P>
      </>
    ),
  },
  {
    icon: Flag, color: 'bg-red-100 dark:bg-red-900/30', iconColor: 'text-red-600',
    category: 'Safety',
    question: 'How should I use block, mute and report responsibly?',
    answer: (
      <>
        <P>Use these tools to protect yourself and others, not to harass, silence or retaliate against people. Do not create extra accounts to get around a block, do not file knowingly false reports, and do not use reports to target someone because you disagree with them.</P>
        <P>Abusing privacy or safety features can lead to suspension. If someone is threatening you or you fear for your safety, contact your local emergency services first, then use the portfolio contact form to reach the owner. Reports made through a message menu are reviewed by an administrator.</P>
      </>
    ),
  },
  {
    icon: Palette, color: 'bg-fuchsia-100 dark:bg-fuchsia-900/30', iconColor: 'text-fuchsia-600',
    category: 'Usage',
    question: 'Why can I edit my profile only once every three months?',
    answer: (
      <>
        <P>The cooldown exists to prevent impersonation, rapid identity changes and abuse. It applies to your display name, bio, status and avatar. Choose your profile details carefully before saving.</P>
        <P>You can pick a random generated avatar, use your Google picture, or paste an https image URL, then press <strong>Save Profile</strong>. If you change your avatar, refresh the page or reopen the chat if another device still shows the old image.</P>
      </>
    ),
  },
  {
    icon: Database, color: 'bg-slate-100 dark:bg-slate-900/30', iconColor: 'text-slate-600',
    category: 'General',
    question: 'Can I recover messages after the daily reset or after deleting my account?',
    answer: (
      <>
        <P>No. The daily reset permanently deletes messages and reactions from the live database. A browser cache is only a temporary copy and is not a backup; it is cleared when you sign out or when you use Settings → Privacy → Clear Chat Cache.</P>
        <P>Deleting your account removes your account and related records from the active database. Some safety records may be retained as described in the Privacy Policy, and other people may have copied or screenshotted messages before deletion. We cannot restore deleted conversations.</P>
      </>
    ),
  },
  {
    icon: Zap, color: 'bg-purple-100 dark:bg-purple-900/30', iconColor: 'text-purple-600',
    category: 'Technical',
    question: 'Why do messages sometimes take a moment to appear?',
    answer: (
      <>
        <P>The app deliberately avoids paid realtime infrastructure. Direct conversations poll about every 2 seconds while the tab is visible, #general refreshes about every 10 seconds, and both slow down when the tab is hidden. Focusing the tab triggers an immediate refresh.</P>
        <P>This keeps the service free to run and is usually fast enough for a small friends-only chat. It is not instant like a paid realtime service, and delivery can be slower on a poor connection.</P>
      </>
    ),
  },
  {
    icon: MessageSquare, color: 'bg-green-100 dark:bg-green-900/30', iconColor: 'text-green-600',
    category: 'General',
    question: 'How do I contact the owner directly?',
    answer: (
      <>
        <P>Use the contact form on my portfolio: <a href="https://portfolio-beta-sam.vercel.app" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 underline">portfolio-beta-sam.vercel.app</a>. That is the best route for privacy questions, account problems, takedown requests and general feedback.</P>
        <P>For message-level safety issues, use the report option in the message menu so the report includes the message reference. If you are in immediate danger, contact your local emergency services.</P>
      </>
    ),
  },
];

const FaqPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const filtered = useMemo(() => {
    if (!search.trim()) return faqs;
    const q = search.toLowerCase();
    return faqs.filter((faq) => faq.question.toLowerCase().includes(q) || faq.category.toLowerCase().includes(q));
  }, [search]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-10" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Frequently Asked Questions</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Straight answers about messaging, the daily chat reset, privacy, safety and your account.</p>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-100 px-4 py-2 text-xs font-bold text-red-700 dark:bg-red-500/15 dark:text-red-300">
          <Flag size={14} aria-hidden="true" />
          18+ only. Do not use this site if you are under 18.
        </p>
      </motion.div>

      {/* Search */}
      <motion.div className="relative mb-10" {...fadeUp}>
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="text" name="search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions…" aria-label="Search FAQ"
          className="w-full pl-11 pr-4 py-3 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-[color,background-color,border-color,box-shadow,transform,opacity] placeholder:text-gray-400"
        />
      </motion.div>

      {/* Category badges */}
      <motion.div className="flex flex-wrap justify-center gap-2 mb-10" {...fadeUp}>
        {['All', 'General', 'Privacy', 'Safety', 'Usage', 'Technical'].map((cat) => (
          <button key={cat} onClick={() => setSearch(cat === 'All' ? '' : cat.toLowerCase())}
            className={cn("px-3 py-1.5 rounded-full text-[11px] font-bold transition-[color,background-color,border-color,box-shadow,transform,opacity] border", !search && cat === 'All' ? "bg-indigo-600 text-white border-indigo-600" : search.toLowerCase() === cat.toLowerCase() ? "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800" : "bg-white/50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 border-gray-200/50 dark:border-gray-800/50 hover:border-indigo-300")}
          >{cat}</button>
        ))}
      </motion.div>

      {filtered.length === 0 && (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-12">No matching questions found. Try a different search term.</p>
      )}

      <div className="space-y-3">
        {filtered.map((faq, index) => {
          const isOpen = openIndex === index;
          return (
            <motion.div key={index} layout className="bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 overflow-hidden">
              <button onClick={() => setOpenIndex(isOpen ? null : index)} className="w-full flex items-start gap-4 p-5 text-left">
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5", faq.color)}>
                  <faq.icon size={20} className={faq.iconColor} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">{faq.question}</h3>
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold">{faq.category}</span>
                </div>
              </button>
              <AnimatePresence>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                    <div className="px-5 pb-5 ml-0 md:ml-14">
                      <div className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed space-y-2 [&_strong]:text-gray-900 [&_strong]:dark:text-white [&_code]:bg-gray-100 [&_code]:dark:bg-gray-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:font-mono">
                        {faq.answer}
                      </div>
                      <div className="mt-4 flex items-center gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                        <span className="text-[11px] text-gray-400 dark:text-gray-500">Was this helpful?</span>
                        <button type="button" aria-label="Yes, this was helpful" className="p-2 text-gray-400 hover:text-emerald-500 transition-colors"><ThumbsUp size={14} aria-hidden="true" /></button>
                        <button type="button" aria-label="No, this was not helpful" className="p-2 text-gray-400 hover:text-red-500 transition-colors"><ThumbsDown size={14} aria-hidden="true" /></button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default FaqPage;
