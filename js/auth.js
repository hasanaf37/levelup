// ============================================================================
// LevelUP - Authentication & First-Time User Check (Supabase + Demo Mode)
// Mendukung login/daftar berbasis Username & Password via Supabase Auth.
// Catatan Supabase: Nonaktifkan "Confirm email" pada Authentication ->
// Providers -> Email agar akun username bisa langsung masuk tanpa verifikasi.
// ============================================================================

import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { store, loadDemoState, clearUserCache } from './state.js';

const AUTH_EMAIL_DOMAIN = 'levelup.app';
const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

/** Normalisasi username: huruf kecil, tanpa spasi, dan hapus '@' di awal */
export function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
}

/** Validasi format username (3–24 karakter: huruf, angka, titik, _, -) */
export function validateUsername(raw) {
  const username = normalizeUsername(raw);
  if (!username) {
    return { valid: false, username: '', error: 'Username wajib diisi.' };
  }
  if (username.length < 3 || username.length > 24) {
    return {
      valid: false,
      username,
      error: 'Username harus terdiri dari 3 sampai 24 karakter.',
    };
  }
  if (!USERNAME_REGEX.test(username)) {
    return {
      valid: false,
      username,
      error: 'Username hanya boleh berisi huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).',
    };
  }
  return { valid: true, username, error: '' };
}

/** Mengubah username menjadi alamat email internal deterministik untuk Supabase Auth */
export function usernameToAuthEmail(username) {
  const clean = normalizeUsername(username);
  return `${clean}@${AUTH_EMAIL_DOMAIN}`;
}

/** Mengonversi input umur (5–100) ke birth_year yang valid (1920–2025) */
export function ageToBirthYear(ageRaw) {
  const age = Math.floor(Number(ageRaw));
  if (!Number.isFinite(age) || age < 5 || age > 100) return null;
  const currentYear = new Date().getFullYear();
  return Math.min(2025, Math.max(1920, currentYear - age));
}

/** Menerjemahkan pesan error umum Supabase Auth ke bahasa Indonesia yang ramah */
export function mapAuthErrorMessage(err) {
  const msg = String(err?.message || '');
  if (/invalid login credentials/i.test(msg)) {
    return 'Username atau password salah.';
  }
  if (/user already registered/i.test(msg)) {
    return 'Username sudah terdaftar. Silakan gunakan username lain atau masuk.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Akun belum terkonfirmasi. Matikan opsi "Confirm email" di Supabase (Authentication → Providers → Email) untuk login langsung dengan username.';
  }
  return msg || 'Autentikasi gagal. Periksa username dan password Anda.';
}

/**
 * Menentukan apakah pengguna berstatus First-Time User (belum pernah
 * menyelesaikan satu pun sesi latihan).
 */
export function isFirstTimeUser(profile, sessions) {
  const hasSessions = Array.isArray(sessions) && sessions.length > 0;
  const hasDuration = Number(profile?.total_duration_seconds || 0) > 0;
  const hasExp = Number(profile?.total_exp || 0) > 0;
  return !hasSessions && !hasDuration && !hasExp;
}

/** Memastikan profil pengguna ada di tabel public.profiles dan menyinkronkan birth_year */
export async function ensureSupabaseProfile(
  user,
  fallbackName = 'Player Baru',
  fallbackBirthYear = null
) {
  if (!supabase || !user) return null;

  const metaBirthYear = Number(user.user_metadata?.birth_year);
  const resolvedBirthYear =
    fallbackBirthYear ??
    (Number.isFinite(metaBirthYear) && metaBirthYear >= 1920 && metaBirthYear <= 2025
      ? metaBirthYear
      : null);

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (existing && !fetchError) {
    if (!existing.birth_year && resolvedBirthYear) {
      const { data: updated, error: updateErr } = await supabase
        .from('profiles')
        .update({ birth_year: resolvedBirthYear, updated_at: new Date().toISOString() })
        .eq('id', user.id)
        .select()
        .single();
      if (!updateErr && updated) return updated;
    }
    return existing;
  }

  const cleanName =
    String(user.user_metadata?.full_name || fallbackName || 'Player Baru')
      .trim()
      .slice(0, 40) || 'Player Baru';

  const cleanUsername = normalizeUsername(user.user_metadata?.username);
  const insertPayload = {
    id: user.id,
    full_name: cleanName,
    total_exp: 0,
    total_duration_seconds: 0,
  };
  if (cleanUsername) {
    insertPayload.username = cleanUsername;
  }
  if (resolvedBirthYear) {
    insertPayload.birth_year = resolvedBirthYear;
  }

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert(insertPayload)
    .select()
    .single();

  if (insertError) throw insertError;
  return inserted;
}

/** Login dengan Username & Password via Supabase Auth */
export async function signInWithUsername(rawUsername, password) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Gunakan Mode Demo untuk mencoba aplikasi.');
  }

  const check = validateUsername(rawUsername);
  if (!check.valid) throw new Error(check.error);

  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToAuthEmail(check.username),
    password,
  });

  if (error) throw new Error(mapAuthErrorMessage(error));
  store.mode = 'supabase';
  store.user = data.user;
  store.profile = await ensureSupabaseProfile(data.user);
  return data;
}

/** Registrasi akun baru dengan Nama Lengkap, Username, Password, dan Umur */
export async function signUpWithUsername({ fullName, username: rawUsername, password, age }) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Gunakan Mode Demo untuk mencoba aplikasi.');
  }

  const check = validateUsername(rawUsername);
  if (!check.valid) throw new Error(check.error);

  const cleanName = String(fullName || '').trim().slice(0, 40) || 'Player Baru';
  const birthYear = ageToBirthYear(age);

  const { data, error } = await supabase.auth.signUp({
    email: usernameToAuthEmail(check.username),
    password,
    options: {
      data: {
        full_name: cleanName,
        username: check.username,
        age: birthYear ? Math.floor(Number(age)) : null,
        birth_year: birthYear,
      },
    },
  });

  if (error) throw new Error(mapAuthErrorMessage(error));

  // Jika Confirm email dinonaktifkan di Supabase, session langsung aktif.
  // Fallback: jika trigger auto-confirm SQL sudah mengisi email_confirmed_at,
  // coba login otomatis sekali agar user langsung masuk ke aplikasi.
  let activeSession = data.session;
  let activeUser = data.user;
  if (activeUser && !activeSession) {
    try {
      const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
        email: usernameToAuthEmail(check.username),
        password,
      });
      if (!loginError && loginData?.session && loginData?.user) {
        activeSession = loginData.session;
        activeUser = loginData.user;
      }
    } catch {
      // Biarkan fallback mengembalikan data registrasi asli
    }
  }

  if (activeSession && activeUser) {
    store.mode = 'supabase';
    store.user = activeUser;
    store.profile = await ensureSupabaseProfile(activeUser, cleanName, birthYear);
    return { ...data, session: activeSession, user: activeUser };
  }
  return data;
}

/** Alias kompatibilitas */
export async function signInWithEmail(identifier, password) {
  return signInWithUsername(identifier, password);
}

export async function signUpWithEmail(fullName, identifier, password, age = null) {
  return signUpWithUsername({ fullName, username: identifier, password, age });
}

/** Mengambil sesi aktif Supabase jika masih tersimpan */
export async function getActiveSupabaseSession() {
  if (!isSupabaseConfigured() || !supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data?.session || null;
}

/** Logout dari mode Supabase maupun Mode Demo */
export async function signOutUser() {
  if (store.mode === 'supabase' && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Abaikan jika offline agar tetap bisa logout lokal
    }
  }
  clearUserCache();
  store.user = null;
  store.profile = null;
  store.workouts = [];
  store.sessions = [];
  store.leaderboard = [];
  store.selectedWorkoutId = null;
}

/** Hapus akun permanen (Supabase RPC delete_own_account + fallback lokal) */
export async function deleteUserAccount() {
  if (store.mode === 'supabase' && supabase && store.user) {
    const uid = store.user.id;
    let rpcOk = false;
    try {
      const { error } = await supabase.rpc('delete_own_account');
      if (!error) rpcOk = true;
    } catch {
      rpcOk = false;
    }

    if (!rpcOk) {
      // Fallback jika fungsi SQL delete_own_account belum dijalankan di Supabase
      try {
        await supabase.from('workouts').delete().eq('user_id', uid);
      } catch {
        // Abaikan error fallback
      }
    }

    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Abaikan
    }
  } else if (store.mode === 'demo') {
    try {
      localStorage.removeItem('levelup_demo_state_v1');
    } catch {
      // Abaikan
    }
  }

  clearUserCache();
  store.user = null;
  store.profile = null;
  store.workouts = [];
  store.sessions = [];
  store.leaderboard = [];
  store.selectedWorkoutId = null;
}

/** Mengaktifkan Mode Demo lokal tanpa memerlukan backend Supabase */
export function startDemoMode() {
  const demo = loadDemoState();
  store.mode = 'demo';
  store.user = demo.user;
  store.profile = demo.profile;
  store.workouts = Array.isArray(demo.workouts) ? demo.workouts : [];
  store.sessions = Array.isArray(demo.sessions) ? demo.sessions : [];
  store.demoOpponents = Array.isArray(demo.opponents) ? demo.opponents : [];
  store.demoOpponentSessions = demo.opponentSessions || {};
  store.selectedWorkoutId = store.workouts.find((w) => w.status === 'active')?.id || null;
  return demo;
}
