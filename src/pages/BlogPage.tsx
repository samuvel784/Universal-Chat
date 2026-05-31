import { type FC, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Clock } from 'lucide-react';
import { cn } from '../lib/utils';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const categories = ['All', 'Architecture', 'Privacy', 'Engineering', 'Deployment', 'Community'] as const;
type Category = typeof categories[number];

const articles = [
  { title: 'Why We Migrated from WebSocket Workers to Supabase Realtime', date: 'May 20, 2026', readTime: '8 min', category: 'Architecture' as Category, excerpt: 'The journey from a custom Cloudflare WebSocket worker to Supabase Realtime — why we made the switch, the migration strategy, and the impact on latency and reliability.', color: 'from-indigo-500 to-purple-600' },
  { title: 'Google OAuth in a Privacy-First Chat App: Balancing Identity and Anonymity', date: 'May 18, 2026', readTime: '6 min', category: 'Privacy' as Category, excerpt: 'How we use Google OAuth to provide persistent identity across sessions while maintaining our privacy-first principles — no passwords, no tracking, no data selling.', color: 'from-emerald-500 to-teal-600' },
  { title: 'Building with React 19, TypeScript 6, and Vite 8: Our Stack Decisions', date: 'May 15, 2026', readTime: '7 min', category: 'Engineering' as Category, excerpt: 'Why we chose React 19, TypeScript 6, Vite 8, and Tailwind CSS v4 — and how these technologies work together to deliver a fast, type-safe, and maintainable codebase.', color: 'from-blue-500 to-cyan-600' },
  { title: 'Deploying a Vite + Supabase App on Vercel: Pitfalls and Fixes', date: 'May 12, 2026', readTime: '5 min', category: 'Deployment' as Category, excerpt: 'The deployment challenges we encountered — Vite env prefix issues, Vercel framework detection conflicts, CSP headers, and lazy-load race conditions.', color: 'from-amber-500 to-orange-600' },
  { title: 'How Message Persistence Works: Postgres, Realtime, and IndexedDB', date: 'May 10, 2026', readTime: '10 min', category: 'Architecture' as Category, excerpt: 'A deep dive into the message flow: optimistic rendering, Supabase Realtime Broadcast delivery, Postgres persistence with encrypted-at-rest storage, and IndexedDB local caching.', color: 'from-sky-500 to-blue-600' },
  { title: 'Community Moderation with Google-Authenticated Users', date: 'May 8, 2026', readTime: '6 min', category: 'Community' as Category, excerpt: 'How Google OAuth enables meaningful moderation — account-level enforcement, rate limiting per connection, client-side muting, and automated profanity filtering.', color: 'from-rose-500 to-pink-600' },
  { title: 'Handling Environment Variables Across Development and Production', date: 'May 5, 2026', readTime: '5 min', category: 'Engineering' as Category, excerpt: 'The challenges of env var management with Vite on Vercel — why VITE_ prefix matters, how to debug empty vars, and the lazy initialization pattern for Supabase client.', color: 'from-violet-500 to-indigo-600' },
];

const BlogPage: FC = () => {
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const filtered = useMemo(() => articles.filter((a) => activeCategory === 'All' || a.category === activeCategory), [activeCategory]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-12" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Blog</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Technical deep-dives on building a realtime chat platform with React, Supabase, and Vercel — covering architecture decisions, deployment challenges, and privacy engineering.</p>
      </motion.div>

      {/* Category Filters */}
      <motion.div className="flex flex-wrap items-center justify-center gap-2 mb-12" {...fadeUp}>
        {categories.map((cat) => (
          <button key={cat} onClick={() => setActiveCategory(cat)}
            className={cn("px-4 py-2 text-xs font-bold rounded-xl transition-all", activeCategory === cat ? "bg-indigo-600 text-white shadow-md" : "bg-white/50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/50 dark:border-gray-800/50")}
          >
            {cat}
          </button>
        ))}
      </motion.div>

      {/* Articles Grid */}
      <motion.div className="grid grid-cols-1 md:grid-cols-2 gap-6" {...fadeUp}>
        {filtered.map((article, i) => (
          <motion.article key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}
            className="group p-6 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 hover:shadow-lg hover:border-indigo-500/30 transition-all duration-300 cursor-pointer"
          >
            <div className="flex items-center gap-2 mb-4">
              <span className={`inline-block px-3 py-1 rounded-full bg-gradient-to-r ${article.color} text-white text-[11px] font-bold uppercase tracking-wider`}>
                {article.category}
              </span>
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug">{article.title}</h3>
            <p className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed mb-4">{article.excerpt}</p>
            <div className="flex items-center gap-4 text-[11px] text-gray-500 dark:text-gray-400 font-medium">
              <span className="flex items-center gap-1"><Calendar size={12} />{article.date}</span>
              <span className="flex items-center gap-1"><Clock size={12} />{article.readTime}</span>
            </div>
          </motion.article>
        ))}
      </motion.div>

      {filtered.length === 0 && (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-12">No articles in this category yet.</p>
      )}

      <motion.div className="text-center mt-12" {...fadeUp}>
        <p className="text-sm text-gray-500 dark:text-gray-400">More articles on specific implementation details coming soon.</p>
      </motion.div>
    </div>
  );
};

export default BlogPage;
