import { createClient, SupabaseClient } from '@supabase/supabase-js';

let _client: SupabaseClient | null = null;

interface EnvVarInfo {
  name: string;
  type: string;
  length: number;
  empty: boolean;
  preview: string;
}

function describeVar(name: string): EnvVarInfo {
  const raw = (import.meta.env as Record<string, unknown>)[name];
  const value = typeof raw === 'string' ? raw : undefined;
  return {
    name,
    type: typeof raw,
    length: value?.length ?? 0,
    empty: !value || value.trim().length === 0,
    preview: value ? `${value.slice(0, 6)}...${value.slice(-4)}` : '<undefined>',
  };
}

function getClient(): SupabaseClient {
  if (_client) return _client;

  const url = ((import.meta.env as Record<string, unknown>).VITE_SUPABASE_URL as string | undefined)?.trim();
  const key = ((import.meta.env as Record<string, unknown>).VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

  if (!url || !key) {
    const info = [describeVar('VITE_SUPABASE_URL'), describeVar('VITE_SUPABASE_ANON_KEY')];
    const mode = import.meta.env.MODE;
    throw new Error(
      `Supabase env vars missing or empty. Mode: ${mode}\n` +
      info.map((v) => `  ${v.name} → type=${v.type}, length=${v.length}, empty=${v.empty}, preview=${v.preview}`).join('\n')
    );
  }

  _client = createClient(url, key);
  return _client;
}

export const supabase = new Proxy<SupabaseClient>({} as SupabaseClient, {
  get(_, prop) {
    return getClient()[prop as keyof SupabaseClient];
  },
});
