import { useCallback, useState } from 'react';

export interface ChatSettings {
  enterToSend: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  messageDensity: 'compact' | 'comfortable';
}

export const DEFAULT_SETTINGS: ChatSettings = { enterToSend: true, fontSize: 'sm', messageDensity: 'comfortable' };
const KEY = 'chat_settings';

export function loadSettings(): ChatSettings {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
  } catch { /* ignore corrupt or unavailable storage */ }
  return DEFAULT_SETTINGS;
}

export function useSettings(): [ChatSettings, (patch: Partial<ChatSettings>) => void] {
  const [settings, setSettings] = useState<ChatSettings>(loadSettings);
  const update = useCallback((patch: Partial<ChatSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  return [settings, update];
}
