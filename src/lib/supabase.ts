import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// ============================================================================
// STEP 1: PASTE YOUR SUPABASE CREDENTIALS HERE
// Alternatively, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your
// .env file or AI Studio Secrets panel.
// ============================================================================
const MANUAL_SUPABASE_URL = 'YOUR_SUPABASE_URL';
const MANUAL_SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const SUPABASE_URL =
  envUrl && envUrl !== 'YOUR_SUPABASE_URL' ? envUrl.trim() : MANUAL_SUPABASE_URL;

export const SUPABASE_ANON_KEY =
  envKey && envKey !== 'YOUR_SUPABASE_ANON_KEY' ? envKey.trim() : MANUAL_SUPABASE_ANON_KEY;

export const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
  SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY' &&
  /^https:\/\/.+\.supabase\.co$/i.test(SUPABASE_URL);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
