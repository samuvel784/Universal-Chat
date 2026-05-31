import { useMemo, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

interface OrbConfig {
  size: number;
  wrapperClass: string;
  gradient: string;
  x: number[];
  y: number[];
  duration: number;
}

interface BackgroundOrbsProps {
  isDark: boolean;
}

export default function BackgroundOrbs({ isDark }: BackgroundOrbsProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const orbs: OrbConfig[] = useMemo(() => {
    const d = isDark;
    return [
      { size: 700, wrapperClass: '-bottom-40 -left-40', gradient: d ? 'from-purple-500/12 to-pink-600/6' : 'from-purple-400/6 to-pink-500/4', x: [0, -50, 60, 0], y: [0, 70, -40, 0], duration: 32 },
      { size: 500, wrapperClass: 'top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2', gradient: d ? 'from-cyan-500/8 to-blue-600/5' : 'from-cyan-400/5 to-blue-500/3', x: [0, 60, -50, 0], y: [0, -50, 50, 0], duration: 22 },
      { size: 400, wrapperClass: 'top-1/4 right-1/4 -translate-x-1/2 -translate-y-1/2', gradient: d ? 'from-violet-500/10 to-indigo-600/5' : 'from-violet-400/5 to-indigo-500/3', x: [0, -40, 30, 0], y: [0, 40, -50, 0], duration: 18 },
      { size: 300, wrapperClass: 'top-1/2 left-1/4', gradient: d ? 'from-blue-500/8 to-cyan-500/5' : 'from-blue-400/5 to-cyan-400/3', x: [0, -50, 30, 0], y: [0, 20, -40, 0], duration: 20 },
    ];
  }, [isDark]);

  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
      <div className="absolute inset-0 bg-dot-grid" />
      <div className={cn(
        "absolute inset-0",
        isDark
          ? "bg-[radial-gradient(ellipse_at_top_left,#312e8122,transparent_60%),radial-gradient(ellipse_at_bottom_right,#1e1b4b22,transparent_60%)]"
          : "bg-[radial-gradient(ellipse_at_top_left,#e0e7ff15,transparent_60%),radial-gradient(ellipse_at_bottom_right,#f0f0ff15,transparent_60%)]"
      )} />
      {orbs.map((orb, i) => (
        <div key={i} className={`absolute ${orb.wrapperClass}`} style={{ willChange: 'transform' }}>
          <motion.div
            className={`rounded-full bg-gradient-to-br ${orb.gradient} blur-3xl`}
            style={{ width: orb.size, height: orb.size }}
            animate={prefersReducedMotion ? {} : { x: orb.x, y: orb.y }}
            transition={prefersReducedMotion ? {} : { duration: orb.duration, repeat: Infinity, ease: 'easeInOut', delay: i * 0.5 }}
          />
        </div>
      ))}
    </div>
  );
}
