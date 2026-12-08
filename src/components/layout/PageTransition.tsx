import { type ReactNode } from 'react';

/**
 * Route pages render immediately. A previous framer-motion page transition started
 * every page at `opacity: 0`; when the enter animation did not run (background tab,
 * reduced motion, interrupted navigation) the page stayed completely blank while the
 * route had already mounted. Content visibility is more important than a fade.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
