// ============================================================================
// LevelUP - Authentication & First-Time User Check (Supabase + Demo Mode)
// ============================================================================

import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { store, loadDemoState } from './state.js';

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

/** Memastikan profil pengguna ada di tabel public.profiles */
export async function ensureSupabaseProfile(user, fallbackName = 'Player Baru') {
  if (!supabase || !user) return null;

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (existing && !fetchError) return existing;

  const cleanName =
    String(user.user_metadata?.full_name || fallbackName || 'Player Baru')
      .trim()
      .slice(0, 40) || 'Player Baru';

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      full_name: cleanName,
      total_exp: 0,
      total_duration_seconds: 0,
    })
    .select()
    .single();

  if (insertError) throw insertError;
  return inserted;
}

/** Login dengan Email & Password via Supabase Auth */
export async function signInWithEmail(email, password) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Gunakan Mode Demo untuk mencoba aplikasi.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) throw error;
  store.mode = 'supabase';
  store.user = data.user;
  store.profile = await ensureSupabaseProfile(data.user);
  return data;
}

/** Registrasi akun baru via Supabase Auth */
export async function signUpWithEmail(fullName, email, password) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase belum dikonfigurasi. Gunakan Mode Demo untuk mencoba aplikasi.');
  }

  const cleanName = String(fullName || '').trim().slice(0, 40) || 'Player Baru';
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { full_name: cleanName },
    },
  });

  if (error) throw error;

  // Jika email confirmation dinonaktifkan di Supabase, session langsung tersedia
  if (data.session && data.user) {
    store.mode = 'supabase';
    store.user = data.user;
    store.profile = await ensureSupabaseProfile(data.user, cleanName);
  }
  return data;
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
    await supabase.auth.signOut();
  }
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
