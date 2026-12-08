import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl =
  process.env.EXPO_PUBLIC_GESTESCOLA_SUPABASE_URL
  || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.EXPO_PUBLIC_GESTESCOLA_SUPABASE_ANON_KEY
  || process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const isPlaceholder = (value: string | undefined) =>
  !value
  || value.includes('your-project')
  || value === 'your-anon-key'
  || value === 'your-publishable-key';

export const isSupabaseConfigured =
  !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseKey);

export const supabase = isSupabaseConfigured && supabaseUrl && supabaseKey
  ? createClient<Database>(supabaseUrl, supabaseKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function getSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase não configurado. Defina EXPO_PUBLIC_GESTESCOLA_SUPABASE_URL e EXPO_PUBLIC_GESTESCOLA_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}