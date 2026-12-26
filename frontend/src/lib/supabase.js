import { createClient } from '@supabase/supabase-js';

const url = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const looksReal = (value) =>
  Boolean(value) && !/your-|YOUR_|example|changeme/i.test(value);

export const isSupabaseConfigured = looksReal(url) && looksReal(anonKey) && url.startsWith('http');

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
