// ============================================================================
// LevelUP - Supabase Client Configuration
// Ganti placeholder di bawah dengan kredensial proyek Supabase Anda:
// Dashboard Supabase -> Project Settings -> API
// ============================================================================

import { createClient } from '@supabase/supabase-js';

/** URL proyek Supabase Anda (contoh: 'https://abcdefg.supabase.co') */
export const SUPABASE_URL = 'https://mylbrllusuligssugywc.supabase.co';

/** Public Publishable / Anon Key proyek Supabase Anda */
export const SUPABASE_ANON_KEY = 'sb_publishable_N-ktji_DIHxmJTTBn1ICdQ_nAcgy6VF';

/** Alias eksplisit untuk key format baru Supabase (sb_publishable_...) */
export const SUPABASE_PUBLISHABLE_KEY = SUPABASE_ANON_KEY;

/** Nama bucket Storage untuk menyimpan foto profil pengguna */
export const AVATAR_BUCKET = 'avatars';

/**
 * Memeriksa apakah kredensial Supabase sudah diisi dengan benar.
 * Jika masih placeholder, aplikasi otomatis mengaktifkan opsi Mode Demo lokal.
 */
export function isSupabaseConfigured() {
  const urlValid =
    typeof SUPABASE_URL === 'string' &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_SUPABASE_URL');
  const keyValid =
    typeof SUPABASE_ANON_KEY === 'string' &&
    SUPABASE_ANON_KEY.trim().length > 20 &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY');
  return urlValid && keyValid;
}

/**
 * Instance Supabase Client (bernilai null jika belum dikonfigurasi).
 */
export const supabase = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
