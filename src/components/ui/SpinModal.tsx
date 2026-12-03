import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Copy, Check } from 'lucide-react';

interface SpinModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniqueId: number;
}

function randomDigit() {
  return Math.floor(Math.random() * 10);
}

function padId(num: number, len = 6): string {
  return String(num).padStart(len, '0');
}

export default function SpinModal({ isOpen, onClose, uniqueId }: SpinModalProps) {
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  const [digits, setDigits] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [copied, setCopied] = useState(false);
  const intervalsRef = useRef<ReturnType<typeof setInterval>[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetId = padId(uniqueId);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(`#${targetId}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }, [targetId]);

  useEffect(() => {
    return () => {
      intervalsRef.current.forEach(clearInterval);
      intervalsRef.current = [];
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const spin = useCallback(() => {
    if (phase !== 'idle') return;
    setPhase('spinning');

    const targetDigits = targetId.split('').map(Number);
    const settled: number[] = [];

    targetDigits.forEach((finalDigit, i) => {
      const intervalTime = 60;
      const cycles = 8 + Math.floor(Math.random() * 5) + i * 33;
      let count = 0;

      const interval = setInterval(() => {
        setDigits((prev) => {
          const next = [...prev];
          next[i] = randomDigit();
          return next;
        });
        count++;
        if (count >= cycles) {
          clearInterval(interval);
          setDigits((prev) => {
            const next = [...prev];
            next[i] = finalDigit;
            return next;
          });
          settled.push(i);
          if (settled.length === 6) {
            timeoutRef.current = setTimeout(() => setPhase('done'), 300);
          }
        }
      }, intervalTime);

      intervalsRef.current.push(interval);
    });
  }, [phase, targetId]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="bg-[#0a0a1a] border border-white/10 rounded-3xl p-8 shadow-2xl w-full max-w-sm text-center relative overflow-hidden"
          >
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute -top-20 -left-20 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-20 -right-20 w-40 h-40 bg-purple-500/10 rounded-full blur-3xl" />
            </div>

            <div className="relative z-10">
              <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-indigo-500/20">
                <Sparkles size={28} />
              </div>

              <h2 className="text-xl font-bold text-white mb-2">Your Unique ID</h2>
              <p className="text-sm text-gray-400 mb-6">
                Get your personal identifier. Share it with friends so they can find you!
              </p>

              <div className="flex items-center justify-center gap-2 mb-6">
                {digits.map((d, i) => (
                  <motion.div
                    key={i}
                    className="w-10 h-12 bg-white/5 border border-white/10 rounded-lg flex items-center justify-center"
                    animate={phase === 'spinning' ? { scale: [1, 1.1, 1] } : {}}
                    transition={{ duration: 0.15, repeat: phase === 'spinning' ? Infinity : 0 }}
                  >
                    <span className={`text-xl font-mono font-bold ${phase === 'done' ? 'text-indigo-400' : 'text-white'}`}>
                      {d}
                    </span>
                  </motion.div>
                ))}
              </div>

              {phase === 'idle' && (
                <button
                  onClick={spin}
                  className="w-full py-3 bg-gradient-to-br from-indigo-600 to-purple-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-500/30 hover:from-indigo-700 hover:to-purple-700 transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <Sparkles size={18} />
                  Get Your ID
                </button>
              )}

              {phase === 'spinning' && (
                <div className="flex items-center justify-center gap-2 py-3">
                  <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm text-gray-400 font-medium">Revealing...</span>
                </div>
              )}

              {phase === 'done' && (
                <div className="space-y-3">
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center justify-center gap-2"
                  >
                    <span className="text-sm text-indigo-400 font-bold">#{targetId}</span>
                    <button
                      onClick={handleCopy}
                      className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                      title="Copy ID"
                    >
                      {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} className="text-gray-400 hover:text-white" />}
                    </button>
                    <span className="text-sm text-gray-500">— Share this with friends!</span>
                  </motion.div>
                  <button
                    onClick={onClose}
                    className="w-full py-3 bg-white/5 border border-white/10 text-white font-bold rounded-xl hover:bg-white/10 transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98]"
                  >
                    Start Chatting
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
