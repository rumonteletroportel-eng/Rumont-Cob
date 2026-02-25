import { createClient } from '@supabase/supabase-js';

// Helper to get environment variables in both Vite and Node environments
const getEnv = (key: string): string => {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key];
  }
  if (typeof process !== 'undefined' && process.env) {
    // Try both prefixed and non-prefixed for Node
    return process.env[key] || process.env[key.replace('VITE_', '')] || '';
  }
  return '';
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL') || 'https://ckahqtnswblooyhkvhfz.supabase.co';
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY') || 'sb_publishable_8cXxACD-1R8pgvGUAWgwMg_0QO2H9k2';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Use service_role key on server to bypass RLS for stats, but anon key on client
const isServer = typeof window === 'undefined';
const keyToUse = (isServer && supabaseServiceKey) ? supabaseServiceKey : supabaseAnonKey;

export const supabase = createClient(supabaseUrl, keyToUse);
