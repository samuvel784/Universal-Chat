import type { ReactNode, FC } from 'react';
import { useTilt } from '../../hooks/useTilt';
import { motion } from 'framer-motion';

interface TiltCardProps {
  children: ReactNode;
}

const TiltCard: FC<TiltCardProps> = ({ children }) => {
  const { ref, handleMouseMove, handleMouseLeave } = useTilt<HTMLDivElement>();
  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      variants={{
        initial: { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
      }}
      initial="initial"
      whileInView="whileInView"
      viewport={{ once: true }}
      style={{ transformStyle: 'preserve-3d' }}
    >
      {children}
    </motion.div>
  );
};

export default TiltCard;
