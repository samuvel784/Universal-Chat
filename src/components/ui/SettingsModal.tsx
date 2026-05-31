import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

interface Settings {
  enterToSend: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  messageDensity: 'compact' | 'comfortable';
}

const DEFAULT_SETTINGS: Settings = {
  enterToSend: true,
  fontSize: 'sm',
  messageDensity: 'comfortable',
};

function loadSettings(): Settings {
  try {
    const stored = localStorage.getItem('chat_settings');
    if (stored) return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
  } catch { /* ignore */ }
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: Settings) {
  try { localStorage.setItem('chat_settings', JSON.stringify(settings)); } catch { /* ignore */ }
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsChange?: (settings: Settings) => void;
}

export default function SettingsModal({ isOpen, onClose, onSettingsChange }: SettingsModalProps) {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  const update = (partial: Partial<Settings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    saveSettings(next);
    onSettingsChange?.(next);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-white/20 dark:border-white/10"
          >
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Settings</h3>
              <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-all" aria-label="Close settings">
                <X size={20} />
              </button>
            </div>

            <div className="px-6 py-4 space-y-6">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-medium text-gray-900 dark:text-white">Enter to send</span>
                <input
                  type="checkbox"
                  checked={settings.enterToSend}
                  onChange={(e) => update({ enterToSend: e.target.checked })}
                  className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </label>

              <div>
                <span className="text-sm font-medium text-gray-900 dark:text-white block mb-2">Font size</span>
                <div className="flex gap-2">
                  {(['sm', 'md', 'lg'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => update({ fontSize: size })}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                        settings.fontSize === size
                          ? 'bg-indigo-600 text-white shadow-md'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      {size === 'sm' ? 'Small' : size === 'md' ? 'Medium' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-sm font-medium text-gray-900 dark:text-white block mb-2">Message density</span>
                <div className="flex gap-2">
                  {(['compact', 'comfortable'] as const).map((density) => (
                    <button
                      key={density}
                      onClick={() => update({ messageDensity: density })}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                        settings.messageDensity === density
                          ? 'bg-indigo-600 text-white shadow-md'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      {density === 'compact' ? 'Compact' : 'Comfortable'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                onClick={onClose}
                className="px-6 py-2 bg-gradient-to-br from-indigo-600 to-purple-600 text-white text-sm font-bold rounded-xl hover:from-indigo-700 hover:to-purple-700 transition-all"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export type { Settings };
