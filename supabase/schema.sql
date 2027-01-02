-- ============================================================================
-- LevelUP - Supabase PostgreSQL Schema Lengkap (Siap Copy-Paste & Idempotent)
-- Mencakup: Akun (Auto-Confirm tanpa verifikasi email), Profil, Level, Rank,
-- Latihan (Fisik/IQ), Progress (Sessions), Leaderboard View (All-Time & Bulanan WIB),
-- Index Performa, Grant & RLS Policies, Triggers, dan Storage Bucket 'avatars'.
--
-- Cara pakai:
--   1. Buka Dashboard Supabase -> SQL Editor -> New Query.
--   2. Tempel (paste) SELURUH skrip ini lalu klik Run.
--   3. (Disarankan) Authentication -> Providers -> Email -> matikan "Confirm email".
-- ============================================================================

-- 0. Pastikan ekstensi UUID tersedia
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABEL PROFILES (Akun, Profil, Level & Rank Otomatis)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Player Baru',
  avatar_url TEXT,
  birth_year INT CHECK (birth_year >= 1920 AND birth_year <= 2030),
  total_exp INT NOT NULL DEFAULT 0 CHECK (total_exp >= 0),
  total_duration_seconds BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_seconds >= 0),
  current_level INT GENERATED ALWAYS AS (
    FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1
  ) STORED,
  current_rank TEXT GENERATED ALWAYS AS (
    CASE
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 31 THEN 'A'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 23 THEN 'B'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 16 THEN 'C'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 10 THEN 'D'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 5 THEN 'E'
      ELSE 'F'
    END
  ) STORED,
  rank_label TEXT GENERATED ALWAYS AS (
    CASE
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 31 THEN 'Komandan'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 23 THEN 'Veteran'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 10 THEN 'Senior'
      ELSE 'Pemula'
    END
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tambahan kolom aman jika tabel profiles lama sudah ada sebelumnya
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS current_level INT GENERATED ALWAYS AS (
    FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1
  ) STORED,
  ADD COLUMN IF NOT EXISTS current_rank TEXT GENERATED ALWAYS AS (
    CASE
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 31 THEN 'A'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 23 THEN 'B'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 16 THEN 'C'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 10 THEN 'D'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 5 THEN 'E'
      ELSE 'F'
    END
  ) STORED,
  ADD COLUMN IF NOT EXISTS rank_label TEXT GENERATED ALWAYS AS (
    CASE
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 31 THEN 'Komandan'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 23 THEN 'Veteran'
      WHEN FLOOR(SQRT(GREATEST(total_exp, 0)::DOUBLE PRECISION / 50.0))::INT + 1 >= 10 THEN 'Senior'
      ELSE 'Pemula'
    END
  ) STORED;

-- ----------------------------------------------------------------------------
-- 2. TABEL MASTER RANK_TIERS (Referensi Rank, Gelar & Minimum EXP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rank_tiers (
  rank_code TEXT PRIMARY KEY,
  rank_label TEXT NOT NULL,
  min_level INT NOT NULL,
  max_level INT,
  min_exp INT NOT NULL,
  sort_order INT NOT NULL
);

INSERT INTO public.rank_tiers (rank_code, rank_label, min_level, max_level, min_exp, sort_order)
VALUES
  ('F', 'Pemula',   1,  4,     0, 1),
  ('E', 'Pemula',   5,  9,   800, 2),
  ('D', 'Senior',  10, 15,  4050, 3),
  ('C', 'Senior',  16, 22, 11250, 4),
  ('B', 'Veteran', 23, 30, 24200, 5),
  ('A', 'Komandan', 31, NULL, 45000, 6)
ON CONFLICT (rank_code) DO UPDATE SET
  rank_label = EXCLUDED.rank_label,
  min_level  = EXCLUDED.min_level,
  max_level  = EXCLUDED.max_level,
  min_exp    = EXCLUDED.min_exp,
  sort_order = EXCLUDED.sort_order;

-- ----------------------------------------------------------------------------
-- 3. TABEL WORKOUTS (Tab Latihan - Daftar Latihan Fisik & IQ Aktif)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Fisik', 'IQ')),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. TABEL WORKOUT_SESSIONS (Tab Progress, History Latihan & Statistik Level)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  workout_id UUID REFERENCES public.workouts(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Fisik', 'IQ')),
  description TEXT,
  duration_seconds INT NOT NULL CHECK (duration_seconds > 0),
  exp_earned INT NOT NULL CHECK (exp_earned >= 0),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. VIEW LEADERBOARD (All-Time & Bulanan WIB / Reset Otomatis Tiap Bulan)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.leaderboard_view
WITH (security_invoker = true) AS
SELECT
  ROW_NUMBER() OVER (
    ORDER BY p.total_duration_seconds DESC, p.total_exp DESC, p.created_at ASC
  ) AS rank_position,
  p.id,
  p.full_name,
  p.avatar_url,
  p.birth_year,
  p.total_exp,
  p.total_duration_seconds,
  p.current_level,
  p.current_rank,
  p.rank_label,
  COUNT(ws.id)::INT AS total_sessions,
  p.updated_at
FROM public.profiles p
LEFT JOIN public.workout_sessions ws ON ws.user_id = p.id
GROUP BY
  p.id,
  p.full_name,
  p.avatar_url,
  p.birth_year,
  p.total_exp,
  p.total_duration_seconds,
  p.current_level,
  p.current_rank,
  p.rank_label,
  p.created_at,
  p.updated_at
ORDER BY p.total_duration_seconds DESC, p.total_exp DESC, p.created_at ASC;

CREATE OR REPLACE VIEW public.leaderboard_monthly_view
WITH (security_invoker = true) AS
WITH month_bounds AS (
  SELECT (date_trunc('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS month_start
),
monthly_agg AS (
  SELECT
    ws.user_id,
    COALESCE(SUM(ws.exp_earned), 0)::INT AS period_exp,
    COALESCE(SUM(ws.duration_seconds), 0)::BIGINT AS period_duration_seconds,
    COUNT(ws.id)::INT AS period_sessions
  FROM public.workout_sessions ws
  CROSS JOIN month_bounds mb
  WHERE ws.completed_at >= mb.month_start
  GROUP BY ws.user_id
)
SELECT
  ROW_NUMBER() OVER (
    ORDER BY COALESCE(ma.period_duration_seconds, 0) DESC,
             COALESCE(ma.period_exp, 0) DESC,
             p.total_exp DESC,
             p.created_at ASC
  ) AS rank_position,
  p.id,
  p.full_name,
  p.avatar_url,
  p.birth_year,
  p.total_exp,
  p.total_duration_seconds,
  p.current_level,
  p.current_rank,
  p.rank_label,
  COALESCE(ma.period_exp, 0)::INT AS period_exp,
  COALESCE(ma.period_duration_seconds, 0)::BIGINT AS period_duration_seconds,
  COALESCE(ma.period_sessions, 0)::INT AS period_sessions,
  p.updated_at
FROM public.profiles p
LEFT JOIN monthly_agg ma ON ma.user_id = p.id
ORDER BY COALESCE(ma.period_duration_seconds, 0) DESC,
         COALESCE(ma.period_exp, 0) DESC,
         p.total_exp DESC,
         p.created_at ASC;

-- ----------------------------------------------------------------------------
-- 6. INDEX PERFORMA
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_total_duration_exp
  ON public.profiles (total_duration_seconds DESC, total_exp DESC);

CREATE INDEX IF NOT EXISTS idx_workouts_user_status
  ON public.workouts (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_user_completed
  ON public.workout_sessions (user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_completed_at
  ON public.workout_sessions (completed_at DESC);

-- ----------------------------------------------------------------------------
-- 7. HAK AKSES (GRANT) & ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON TABLE public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

GRANT SELECT ON TABLE public.rank_tiers TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workouts TO authenticated;

GRANT SELECT ON TABLE public.workout_sessions TO anon;
GRANT SELECT, INSERT ON TABLE public.workout_sessions TO authenticated;

GRANT SELECT ON TABLE public.leaderboard_view TO anon, authenticated;
GRANT SELECT ON TABLE public.leaderboard_monthly_view TO anon, authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rank_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;

-- Profiles: Publik bisa melihat leaderboard, hanya pemilik yang bisa insert/update profil sendiri
DROP POLICY IF EXISTS "Public profiles readable" ON public.profiles;
CREATE POLICY "Public profiles readable"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Rank Tiers: Read-only untuk semua pengguna
DROP POLICY IF EXISTS "Rank tiers publicly readable" ON public.rank_tiers;
CREATE POLICY "Rank tiers publicly readable"
  ON public.rank_tiers FOR SELECT
  TO anon, authenticated
  USING (true);

-- Workouts: Hanya pemilik akun yang bisa melihat, menambah, mengubah, & menghapus latihannya
DROP POLICY IF EXISTS "Users manage own workouts" ON public.workouts;
CREATE POLICY "Users manage own workouts"
  ON public.workouts FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workout Sessions: Publik bisa membaca untuk detail modal Leaderboard, hanya pemilik yang bisa menambah
DROP POLICY IF EXISTS "Sessions readable for leaderboard details" ON public.workout_sessions;
CREATE POLICY "Sessions readable for leaderboard details"
  ON public.workout_sessions FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own sessions" ON public.workout_sessions;
CREATE POLICY "Users insert own sessions"
  ON public.workout_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 8. TRIGGERS (Auto-Confirm User Baru, Auto-Create Profile & Updated At)
-- ----------------------------------------------------------------------------
-- Auto-confirm email saat user baru daftar (agar form login username bisa langsung masuk)
CREATE OR REPLACE FUNCTION public.auto_confirm_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.email_confirmed_at := COALESCE(NEW.email_confirmed_at, NOW());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_auto_confirm ON auth.users;
CREATE TRIGGER on_auth_user_auto_confirm
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_confirm_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_birth_year INT;
BEGIN
  v_birth_year := CASE
    WHEN (NEW.raw_user_meta_data ->> 'birth_year') ~ '^\d{4}$'
      AND (NEW.raw_user_meta_data ->> 'birth_year')::INT BETWEEN 1920 AND 2030
    THEN (NEW.raw_user_meta_data ->> 'birth_year')::INT
    ELSE NULL
  END;

  INSERT INTO public.profiles (id, username, full_name, birth_year, total_exp, total_duration_seconds)
  VALUES (
    NEW.id,
    NULLIF(LOWER(TRIM(NEW.raw_user_meta_data ->> 'username')), ''),
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''), 'Player Baru'),
    v_birth_year,
    0,
    0
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profiles_updated ON public.profiles;
CREATE TRIGGER on_profiles_updated
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. SUPABASE STORAGE BUCKET 'avatars' (Foto Profil dari Galeri, maks 2MB)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;
CREATE POLICY "Avatar images are publicly accessible"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
CREATE POLICY "Users can upload own avatar"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;
CREATE POLICY "Users can update own avatar"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete own avatar" ON storage.objects;
CREATE POLICY "Users can delete own avatar"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 10. RPC HAPUS AKUN SENDIRI (Hapus Permanen Profil, Latihan, Sesi & Auth User)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Tidak ada sesi pengguna aktif.';
  END IF;

  DELETE FROM public.workout_sessions WHERE user_id = v_uid;
  DELETE FROM public.workouts WHERE user_id = v_uid;
  DELETE FROM public.profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- ----------------------------------------------------------------------------
-- 11. KONFIRMASI & BACKFILL AKUN LAMA + RELOAD SCHEMA CACHE
-- ----------------------------------------------------------------------------
UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email_confirmed_at IS NULL;

INSERT INTO public.profiles (id, username, full_name, birth_year, total_exp, total_duration_seconds)
SELECT
  u.id,
  NULLIF(LOWER(TRIM(u.raw_user_meta_data ->> 'username')), ''),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''), 'Player Baru'),
  CASE
    WHEN (u.raw_user_meta_data ->> 'birth_year') ~ '^\d{4}$'
      AND (u.raw_user_meta_data ->> 'birth_year')::INT BETWEEN 1920 AND 2030
    THEN (u.raw_user_meta_data ->> 'birth_year')::INT
    ELSE NULL
  END,
  0,
  0
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
