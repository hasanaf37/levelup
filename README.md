# LevelUP — Mobile-First RPG Activity Tracker

**LevelUP** adalah aplikasi web *mobile-first* (PWA-ready) berbasis **HTML5, CSS3, Vanilla JavaScript (ES Modules)**, **Three.js**, **Chart.js**, **Lucide Icons**, dan **Supabase** yang mengubah durasi latihan nyata (**Fisik** & **IQ**) menjadi **EXP**, **Level**, dan **Rank** secara objektif.

## Struktur Proyek

```text
/levelUP
├── index.html              # App shell, header real-time, 5 tab, bottom nav, modals
├── manifest.json           # Konfigurasi PWA (installable di HP)
├── README.md               # Panduan setup Supabase & menjalankan aplikasi
├── assets/
│   └── icon.svg            # Ikon aplikasi SVG
├── supabase/
│   └── schema.sql          # Skema PostgreSQL, RLS, trigger profil, & bucket avatars
├── css/
│   ├── variables.css       # Palet Dark/Light mode eye-friendly & token warna Rank
│   ├── style.css           # Layout mobile-first (480px), glassmorphism, komponen
│   └── animations.css      # Transisi tab, shimmer, modal, & micro-interactions
└── js/
    ├── supabaseClient.js   # Konfigurasi URL & Anon Key Supabase
    ├── state.js            # State global, formula EXP/Level/Rank, & mode demo
    ├── clock.js            # Tanggal lengkap & jam digital real-time (id-ID)
    ├── threeScene.js       # 3D Rank Emblem, 3D Ambient Timer Ring, & Burst 3D
    ├── charts.js           # Grafik tren 7 hari & rasio Fisik vs IQ (Chart.js)
    ├── timer.js            # Timer presisi Date.now() + deteksi keluar aplikasi
    ├── auth.js             # Auth Supabase (Login/Register) & Mode Demo lokal
    └── app.js              # Router 5 tab, CRUD latihan, Leaderboard, & Profil
```

## Cara Menghubungkan ke Proyek Supabase

1. **Buat proyek baru** di [Supabase](https://supabase.com/).
2. Buka menu **SQL Editor** di dashboard Supabase Anda, salin seluruh isi file [`supabase/schema.sql`](./supabase/schema.sql), lalu klik **Run**.
   - Skrip ini otomatis membuat tabel `profiles`, `workouts`, `workout_sessions`, index, kebijakan **Row Level Security (RLS)**, trigger `on_auth_user_created`, serta bucket publik **`avatars`** lengkap dengan kebijakan upload per `user_id`.
3. Pastikan bucket `avatars` berstatus **Public** di menu **Storage**.
4. Buka menu **Project Settings → API**, lalu salin:
   - **Project URL**
   - **anon / public key**
5. Buka [`js/supabaseClient.js`](./js/supabaseClient.js) dan ganti placeholder berikut:
   ```js
   export const SUPABASE_URL = 'https://xxxxx.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIs...';
   ```
6. *(Opsional untuk pengujian cepat)* Di **Authentication → Providers → Email**, Anda dapat mematikan *Confirm email* selama tahap pengembangan agar registrasi langsung bisa login.

## Menjalankan Aplikasi Secara Lokal

Karena aplikasi menggunakan **ES Modules**, jalankan melalui server HTTP lokal (bukan `file://`):

```bash
# Menggunakan Node.js
npx serve .

# Atau menggunakan Python
python -m http.server 5500
```

Kemudian buka `http://localhost:5500` (atau port yang ditampilkan) di browser.

> **Mode Demo Tanpa Supabase:** Jika `SUPABASE_URL` dan `SUPABASE_ANON_KEY` masih berupa placeholder, aplikasi tetap berjalan penuh menggunakan **Mode Demo** berbasis `localStorage` sehingga Anda dapat langsung menguji onboarding pertama kali, form Latihan, Timer anti-cheat, 3D Emblem, grafik Chart.js, Leaderboard detail, dan halaman Profil.

## Formula EXP, Level & Rank

- **Konversi EXP:** `1 menit = 10 EXP` (`duration_seconds / 60 * 10`, dibulatkan ke integer; durasi minimal valid **10 detik**).
- **Formula Level:** `Level = Math.floor(Math.sqrt(total_exp / 50)) + 1`
- **Pemetaan Level ke Rank:**
  - Level 1–4 → **Rank F (Pemula)**
  - Level 5–9 → **Rank E (Pemula)**
  - Level 10–15 → **Rank D (Senior)**
  - Level 16–22 → **Rank C (Senior)**
  - Level 23–30 → **Rank B (Veteran)**
  - Level 31+ → **Rank A (Komandan)**

## Catatan Keamanan

- Seluruh data dari input pengguna / database pada Leaderboard, riwayat aktivitas, dan profil dirender menggunakan `textContent` untuk mencegah kerentanan **XSS**.
- Upload foto profil memvalidasi tipe MIME gambar dan batas ukuran maksimal **2 MB**, serta disimpan di folder `avatars/{user_id}/`.
# levelup
