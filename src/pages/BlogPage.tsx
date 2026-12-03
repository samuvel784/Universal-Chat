import { type FC, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const categories = ['All', 'Architecture', 'Privacy', 'Engineering'] as const;
type Category = typeof categories[number];

/**
 * Short engineering notes that describe how this app actually works.
 * There are no separate article pages; these are summaries, not blog posts.
 */
const notes = [
  {
    title: 'Direct messages poll instead of using a paid realtime service',
    category: 'Architecture' as Category,
    excerpt: 'Direct conversations refresh on a short timer while the tab is visible and slow down when it is hidden. Messages still pass through the server, which decides who may read a conversation, so blocking and friendship rules are enforced in one place. No Redis or paid realtime plan is required.',
    color: 'from-indigo-500 to-purple-600',
  },
  {
    title: 'Deleting chats every day at 3:00 AM IST with pg_cron',
    category: 'Engineering' as Category,
    excerpt: 'A scheduled Postgres job calls one function that deletes messages, lets reactions cascade with them, zeroes unread counters and records a reset version. Accounts, friendships, reports and support tickets are deliberately not touched. The version lets each browser drop its local message cache safely.',
    color: 'from-amber-500 to-orange-600',
  },
  {
    title: 'Keeping the browser away from the database',
    category: 'Privacy' as Category,
    excerpt: 'The web app never talks to Postgres directly. It uses a small JSON API that holds the database credentials, applies authentication, rate limits and safety rules, and runs as a privileged role. Row Level Security is enabled with no browser policies, so the anon key cannot read users or messages even if it is exposed.',
    color: 'from-emerald-500 to-teal-600',
  },
];

const BlogPage: FC = () => {
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const filtered = useMemo(() => notes.filter((n) => activeCategory === 'All' || n.category === activeCategory), [activeCategory]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-12" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Engineering Notes</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Three short notes on how Universal Chat Area is built: polling instead of paid realtime, the daily database reset, and keeping the browser away from the database.</p>
      </motion.div>

      <motion.div className="flex flex-wrap items-center justify-center gap-2 mb-12" {...fadeUp}>
        {categories.map((cat) => (
          <button key={cat} onClick={() => setActiveCategory(cat)}
            className={cn("px-4 py-2 text-xs font-bold rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]", activeCategory === cat ? "bg-indigo-600 text-white shadow-md" : "bg-white/50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/50 dark:border-gray-800/50")}
          >
            {cat}
          </button>
        ))}
      </motion.div>

      <motion.div className="grid grid-cols-1 md:grid-cols-2 gap-6" {...fadeUp}>
        {filtered.map((note, i) => (
          <motion.article key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}
            className="p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50"
          >
            <div className="flex items-center gap-2 mb-4">
              <span className={`inline-block px-3 py-1 rounded-full bg-gradient-to-r ${note.color} text-white text-[11px] font-bold uppercase tracking-wider`}>
                {note.category}
              </span>
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-3 leading-snug">{note.title}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed">{note.excerpt}</p>
          </motion.article>
        ))}
      </motion.div>

      {filtered.length === 0 && (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-12">No notes in this category.</p>
      )}

      <motion.div className="text-center mt-12" {...fadeUp}>
        <p className="text-sm text-gray-500 dark:text-gray-400">For product questions, see the <a className="text-indigo-600 dark:text-indigo-400 underline" href="/faq">FAQ</a>.</p>
      </motion.div>
    </div>
  );
};

export default BlogPage;
