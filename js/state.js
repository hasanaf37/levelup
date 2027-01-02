// ============================================================================
// LevelUP - Global State, RPG Level/EXP/Rank Formulas & Demo Mode Store
// ============================================================================

import { getCurrentTimeConfig, t } from './i18n.js';

/** Durasi minimum latihan yang valid (detik) agar tidak terjadi spam EXP */
export const MIN_VALID_DURATION_SECONDS = 10;

/** Durasi minimum latihan Fisik agar Bonus Complete Repetisi ter-ceklis otomatis (detik) */
export const MIN_REP_BONUS_SECONDS = 60;

/** Durasi default per gerakan dalam alur Home Workout (detik) */
export const DEFAULT_MOVE_DURATION_SECONDS = 30;

/** Pengali EXP saat pemain memilih Menyerah (-50% penalti) */
export const SURRENDER_EXP_MULTIPLIER = 0.5;

/** Menghitung EXP setelah penalti Menyerah (-50%) */
export function calcSurrenderExp(normalExp) {
  return Math.max(0, Math.floor((Number(normalExp) || 0) * SURRENDER_EXP_MULTIPLIER));
}

/**
 * Menentukan status sesi latihan ('completed' | 'surrendered').
 * Kompatibel dengan kolom description Supabase tanpa perlu migrasi database.
 */
export function getSessionStatus(session) {
  if (!session) return 'completed';
  if (session.status === 'surrendered') return 'surrendered';
  if (/status:\s*menyerah/i.test(String(session.description || ''))) return 'surrendered';
  return 'completed';
}

/**
 * Konversi waktu -> EXP
 * 1 Menit latihan = 10 EXP (0.167 EXP/detik), dibulatkan integer saat selesai.
 * Ubah konstanta ini jika ingin menyesuaikan kecepatan naik level.
 */
export const EXP_PER_MINUTE = 10;

/**
 * Pembagi kurva kuadratik formula level:
 * Level = Math.floor(Math.sqrt(total_exp / LEVEL_EXP_DIVISOR)) + 1
 */
export const LEVEL_EXP_DIVISOR = 50;

/** Kunci penyimpanan lokal */
export const STORAGE_KEYS = {
  theme: 'levelup_theme',
  lang: 'levelup_lang',
  demoState: 'levelup_demo_state_v1',
  userAvatarBg: 'levelup_user_avatar_bg_v1',
  userCache: 'levelup_user_cache_v1',
  leaderboardCache: 'levelup_leaderboard_cache_v1',
};

/** Menyimpan cache offline profil, daftar latihan, & riwayat sesi user */
export function saveUserCache(userId, { profile = null, workouts = [], sessions = [] } = {}) {
  if (!userId) return;
  try {
    const payload = {
      userId,
      profile,
      workouts: Array.isArray(workouts) ? workouts.slice(0, 60) : [],
      sessions: Array.isArray(sessions) ? sessions.slice(0, 80) : [],
      savedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEYS.userCache, JSON.stringify(payload));
  } catch {
    // Kuota penuh / storage diblokir -> abaikan dengan aman
  }
}

/** Membaca cache offline milik userId tertentu */
export function loadUserCache(userId) {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.userCache);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.userId !== userId || !parsed.profile) return null;
    return {
      profile: parsed.profile,
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      savedAt: Number(parsed.savedAt) || 0,
    };
  } catch {
    return null;
  }
}

/** Menghapus cache offline user saat logout */
export function clearUserCache() {
  try {
    localStorage.removeItem(STORAGE_KEYS.userCache);
  } catch {
    // Abaikan
  }
}

/** Menyimpan cache leaderboard per periode ('day' | 'month' | 'year') */
export function saveLeaderboardCache(period, rows) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.leaderboardCache);
    const map = raw ? JSON.parse(raw) : {};
    map[period] = {
      rows: Array.isArray(rows) ? rows.slice(0, 60) : [],
      savedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEYS.leaderboardCache, JSON.stringify(map));
  } catch {
    // Abaikan
  }
}

/** Membaca cache leaderboard per periode */
export function loadLeaderboardCache(period) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.leaderboardCache);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map?.[period];
    if (!entry || !Array.isArray(entry.rows) || entry.rows.length === 0) return null;
    return entry.rows;
  } catch {
    return null;
  }
}

/**
 * Palet 14 warna gradien cerah untuk background avatar profil (user & bot).
 * Kontras tinggi dengan inisial putih agar tidak monoton hanya biru.
 */
export const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #F43F5E 0%, #FB7185 100%)', // Rose Coral
  'linear-gradient(135deg, #10B981 0%, #34D399 100%)', // Emerald Mint
  'linear-gradient(135deg, #D97706 0%, #FBBF24 100%)', // Amber Gold
  'linear-gradient(135deg, #7C3AED 0%, #A855F7 100%)', // Violet Berry
  'linear-gradient(135deg, #EA580C 0%, #FB923C 100%)', // Sunset Orange
  'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)', // Teal Lagoon
  'linear-gradient(135deg, #DB2777 0%, #F472B6 100%)', // Magenta Fuchsia
  'linear-gradient(135deg, #BE123C 0%, #E11D48 100%)', // Crimson Ruby
  'linear-gradient(135deg, #65A30D 0%, #84CC16 100%)', // Lime Jade
  'linear-gradient(135deg, #4338CA 0%, #6366F1 100%)', // Royal Indigo
  'linear-gradient(135deg, #E11D48 0%, #FB923C 100%)', // Flamingo Peach
  'linear-gradient(135deg, #9333EA 0%, #EC4899 100%)', // Orchid Plum
  'linear-gradient(135deg, #0284C7 0%, #38BDF8 100%)', // Ocean Cyan
  'linear-gradient(135deg, #B45309 0%, #EA580C 100%)', // Terracotta Bronze
];

function stableStringHash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Mengambil atau mengacak 1 warna background profil user SEKALI saat awal buka
 * aplikasi, lalu menguncinya selamanya di localStorage.
 */
export function getOrCreateUserAvatarBg() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.userAvatarBg);
    if (saved && AVATAR_GRADIENTS.includes(saved)) {
      return saved;
    }
    const picked = AVATAR_GRADIENTS[Math.floor(Math.random() * AVATAR_GRADIENTS.length)];
    localStorage.setItem(STORAGE_KEYS.userAvatarBg, picked);
    return picked;
  } catch {
    return AVATAR_GRADIENTS[0];
  }
}

/**
 * Menentukan warna gradien latar avatar untuk user maupun bot/player lain.
 */
export function getAvatarGradientForProfile({
  id = '',
  fullName = '',
  isCurrentUser = false,
  avatarBg = '',
} = {}) {
  if (avatarBg && typeof avatarBg === 'string' && avatarBg.startsWith('linear-gradient')) {
    return avatarBg;
  }
  if (isCurrentUser) {
    return getOrCreateUserAvatarBg();
  }
  const key = String(id || fullName || 'player').trim() || 'player';
  const idx = stableStringHash(key) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[idx];
}

/**
 * Daftar preset tema campuran warna (4 Gelap + 2 Terang) yang nyaman di mata.
 */
export const THEME_PRESETS = [
  {
    id: 'dark-slate',
    name: 'Slate Cyan',
    mode: 'dark',
    desc: 'Gelap • Cyan + Indigo',
    metaColor: '#0F172A',
    swatch: 'linear-gradient(135deg, #0F172A 0%, #38BDF8 55%, #818CF8 100%)',
  },
  {
    id: 'dark-emerald',
    name: 'Emerald Teal',
    mode: 'dark',
    desc: 'Gelap • Hijau + Toska',
    metaColor: '#0C1B18',
    swatch: 'linear-gradient(135deg, #0C1B18 0%, #34D399 55%, #2DD4BF 100%)',
  },
  {
    id: 'dark-sunset',
    name: 'Rose Amber',
    mode: 'dark',
    desc: 'Gelap • Mawar + Emas',
    metaColor: '#1B1118',
    swatch: 'linear-gradient(135deg, #1B1118 0%, #FB7185 55%, #FBBF24 100%)',
  },
  {
    id: 'dark-aurora',
    name: 'Aurora Violet',
    mode: 'dark',
    desc: 'Gelap • Ungu + Langit',
    metaColor: '#151226',
    swatch: 'linear-gradient(135deg, #151226 0%, #A78BFA 55%, #22D3EE 100%)',
  },
  {
    id: 'light-sky',
    name: 'Cloud Sky',
    mode: 'light',
    desc: 'Terang • Biru + Indigo',
    metaColor: '#F8FAFC',
    swatch: 'linear-gradient(135deg, #F8FAFC 0%, #0284C7 55%, #4F46E5 100%)',
  },
  {
    id: 'light-warm',
    name: 'Warm Peach',
    mode: 'light',
    desc: 'Terang • Persik + Berry',
    metaColor: '#FFF8F5',
    swatch: 'linear-gradient(135deg, #FFF8F5 0%, #FB923C 55%, #EC4899 100%)',
  },
];

/** Mengonversi nilai tema lama ('dark'/'light') atau ID preset ke objek preset valid */
export function resolveThemePreset(raw) {
  if (raw === 'dark') return THEME_PRESETS[0];
  if (raw === 'light') return THEME_PRESETS[4];
  return THEME_PRESETS.find((p) => p.id === raw) || THEME_PRESETS[0];
}

/**
 * Menghitung EXP dari durasi detik.
 * Mengembalikan 0 jika durasi kurang dari batas minimum 10 detik.
 */
export function calcExpFromSeconds(seconds, { enforceMin = true } = {}) {
  const safeSec = Math.max(0, Math.floor(Number(seconds) || 0));
  if (enforceMin && safeSec < MIN_VALID_DURATION_SECONDS) return 0;
  if (safeSec === 0) return 0;
  return Math.max(1, Math.round((safeSec / 60) * EXP_PER_MINUTE));
}

/**
 * Katalog Latihan Fisik berbasis Template Tier RPG:
 * Pemula, Senior, Veteran, dan Komandan.
 * Setiap template berisi kombinasi gerakan + jumlah repetisi/langkah + Bonus EXP tetap,
 * ditambah EXP Waktu Penyelesaian (10 EXP/menit).
 */
export const FISIK_CATALOG = {
  'Push-up': {
    label: 'Push-up',
    image: './assets/pushup.jpg',
    unit: 'Rep',
    defaultTemplateId: 'pemula',
    templates: [
      {
        id: 'pemula',
        tier: 'Pemula',
        rankTag: 'Rank F–E',
        minLevel: 1,
        requiredRank: 'F',
        totalTarget: 20,
        bonusExp: 20,
        moves: [
          { name: 'Knee Push-up', count: 10, durationSec: 30 },
          { name: 'Incline Push-up', count: 10, durationSec: 30 },
        ],
      },
      {
        id: 'senior',
        tier: 'Senior',
        rankTag: 'Rank D–C',
        minLevel: 10,
        requiredRank: 'D',
        totalTarget: 45,
        bonusExp: 42,
        moves: [
          { name: 'Standard Push-up', count: 20, durationSec: 30 },
          { name: 'Wide Push-up', count: 15, durationSec: 30 },
          { name: 'Knee Push-up', count: 10, durationSec: 30 },
        ],
      },
      {
        id: 'veteran',
        tier: 'Veteran',
        rankTag: 'Rank B',
        minLevel: 23,
        requiredRank: 'B',
        totalTarget: 60,
        bonusExp: 78,
        moves: [
          { name: 'Standard Push-up', count: 25, durationSec: 30 },
          { name: 'Diamond Push-up', count: 20, durationSec: 30 },
          { name: 'Decline Push-up', count: 15, durationSec: 30 },
        ],
      },
      {
        id: 'komandan',
        tier: 'Komandan',
        rankTag: 'Rank A',
        minLevel: 31,
        requiredRank: 'A',
        totalTarget: 100,
        bonusExp: 135,
        moves: [
          { name: 'Diamond Push-up', count: 30, durationSec: 30 },
          { name: 'Decline Push-up', count: 25, durationSec: 30 },
          { name: 'Archer Push-up', count: 20, durationSec: 30 },
          { name: 'Standard Push-up', count: 25, durationSec: 30 },
        ],
      },
    ],
  },
  Squat: {
    label: 'Squat',
    image: './assets/squat.jpg',
    unit: 'Rep',
    defaultTemplateId: 'pemula',
    templates: [
      {
        id: 'pemula',
        tier: 'Pemula',
        rankTag: 'Rank F–E',
        minLevel: 1,
        requiredRank: 'F',
        totalTarget: 25,
        bonusExp: 20,
        moves: [
          { name: 'Half Squat', count: 15, durationSec: 30 },
          { name: 'Bodyweight Squat', count: 10, durationSec: 30 },
        ],
      },
      {
        id: 'senior',
        tier: 'Senior',
        rankTag: 'Rank D–C',
        minLevel: 10,
        requiredRank: 'D',
        totalTarget: 45,
        bonusExp: 45,
        moves: [
          { name: 'Bodyweight Squat', count: 25, durationSec: 30 },
          { name: 'Sumo Squat', count: 20, durationSec: 30 },
        ],
      },
      {
        id: 'veteran',
        tier: 'Veteran',
        rankTag: 'Rank B',
        minLevel: 23,
        requiredRank: 'B',
        totalTarget: 65,
        bonusExp: 85,
        moves: [
          { name: 'Sumo Squat', count: 25, durationSec: 30 },
          { name: 'Bulgarian Split Squat', count: 20, durationSec: 30 },
          { name: 'Jump Squat', count: 20, durationSec: 30 },
        ],
      },
      {
        id: 'komandan',
        tier: 'Komandan',
        rankTag: 'Rank A',
        minLevel: 31,
        requiredRank: 'A',
        totalTarget: 100,
        bonusExp: 145,
        moves: [
          { name: 'Jump Squat', count: 30, durationSec: 30 },
          { name: 'Bulgarian Split Squat', count: 30, durationSec: 30 },
          { name: 'Pistol Squat', count: 20, durationSec: 30 },
          { name: 'Bodyweight Squat', count: 20, durationSec: 30 },
        ],
      },
    ],
  },
  Lari: {
    label: 'Lari',
    image: './assets/lari.jpg',
    unit: 'Meter',
    defaultTemplateId: 'pemula',
    templates: [
      {
        id: 'pemula',
        tier: 'Pemula',
        rankTag: 'Rank F–E',
        minLevel: 1,
        requiredRank: 'F',
        totalTarget: 1000,
        bonusExp: 22,
        moves: [
          { name: 'Jogging Ringan', count: 600, durationSec: 30 },
          { name: 'Lari Santai', count: 400, durationSec: 30 },
        ],
      },
      {
        id: 'senior',
        tier: 'Senior',
        rankTag: 'Rank D–C',
        minLevel: 10,
        requiredRank: 'D',
        totalTarget: 2500,
        bonusExp: 48,
        moves: [
          { name: 'Jogging Stabil', count: 1500, durationSec: 30 },
          { name: 'Tempo Run', count: 1000, durationSec: 30 },
        ],
      },
      {
        id: 'veteran',
        tier: 'Veteran',
        rankTag: 'Rank B',
        minLevel: 23,
        requiredRank: 'B',
        totalTarget: 5000,
        bonusExp: 92,
        moves: [
          { name: 'Tempo Run', count: 3000, durationSec: 30 },
          { name: 'Interval Sprint', count: 1000, durationSec: 30 },
          { name: 'Lari Stabil', count: 1000, durationSec: 30 },
        ],
      },
      {
        id: 'komandan',
        tier: 'Komandan',
        rankTag: 'Rank A',
        minLevel: 31,
        requiredRank: 'A',
        totalTarget: 10000,
        bonusExp: 165,
        moves: [
          { name: 'Long Run', count: 6000, durationSec: 30 },
          { name: 'Tempo Run', count: 2500, durationSec: 30 },
          { name: 'Sprint Finish', count: 1500, durationSec: 30 },
        ],
      },
    ],
  },
  'Sit-up': {
    label: 'Sit-up',
    image: './assets/situp.jpg',
    unit: 'Rep',
    defaultTemplateId: 'pemula',
    templates: [
      {
        id: 'pemula',
        tier: 'Pemula',
        rankTag: 'Rank F–E',
        minLevel: 1,
        requiredRank: 'F',
        totalTarget: 25,
        bonusExp: 20,
        moves: [
          { name: 'Crunch Dasar', count: 15, durationSec: 30 },
          { name: 'Standard Sit-up', count: 10, durationSec: 30 },
        ],
      },
      {
        id: 'senior',
        tier: 'Senior',
        rankTag: 'Rank D–C',
        minLevel: 10,
        requiredRank: 'D',
        totalTarget: 50,
        bonusExp: 44,
        moves: [
          { name: 'Standard Sit-up', count: 20, durationSec: 30 },
          { name: 'Bicycle Crunch', count: 15, durationSec: 30 },
          { name: 'Russian Twist', count: 15, durationSec: 30 },
        ],
      },
      {
        id: 'veteran',
        tier: 'Veteran',
        rankTag: 'Rank B',
        minLevel: 23,
        requiredRank: 'B',
        totalTarget: 70,
        bonusExp: 82,
        moves: [
          { name: 'Bicycle Crunch', count: 25, durationSec: 30 },
          { name: 'Leg Raise', count: 20, durationSec: 30 },
          { name: 'Russian Twist', count: 25, durationSec: 30 },
        ],
      },
      {
        id: 'komandan',
        tier: 'Komandan',
        rankTag: 'Rank A',
        minLevel: 31,
        requiredRank: 'A',
        totalTarget: 110,
        bonusExp: 140,
        moves: [
          { name: 'Leg Raise', count: 30, durationSec: 30 },
          { name: 'V-Up', count: 25, durationSec: 30 },
          { name: 'Bicycle Crunch', count: 30, durationSec: 30 },
          { name: 'Standard Sit-up', count: 25, durationSec: 30 },
        ],
      },
    ],
  },
};

/**
 * Mengecek apakah template Fisik sudah terbuka sesuai Level/Rank pemain.
 */
export function isFisikTemplateUnlocked(template, userLevel) {
  return Math.max(1, Number(userLevel) || 1) >= Number(template?.minLevel || 1);
}

/**
 * Peta media 3D (video MP4 loop / gambar panduan) per variasi gerakan Fisik.
 * Gerakan yang belum memiliki file di sini otomatis fallback ke animator SVG.
 */
export const EXERCISE_MEDIA_MAP = {
  'knee push-up': {
    type: 'video',
    src: './assets/videos/knee-pushup.mp4',
    poster: './assets/videos/knee-pushup-poster.jpg',
  },
  'incline push-up': {
    type: 'video',
    src: './assets/videos/incline-pushup.mp4',
    poster: './assets/videos/incline-pushup-poster.jpg',
  },
  'standard push-up': {
    type: 'video',
    src: './assets/videos/standard-pushup.mp4',
    poster: './assets/videos/standard-pushup-poster.jpg',
  },
  'wide push-up': {
    type: 'video',
    src: './assets/videos/wide-pushup.mp4',
    poster: './assets/videos/wide-pushup-poster.jpg',
  },
  'diamond push-up': {
    type: 'video',
    src: './assets/videos/diamond-pushup.mp4',
    poster: './assets/videos/diamond-pushup-poster.jpg',
  },
  'decline push-up': {
    type: 'video',
    src: './assets/videos/decline-pushup.mp4',
    poster: './assets/videos/decline-pushup-poster.jpg',
  },
  'archer push-up': {
    type: 'image',
    src: './assets/videos/archer-pushup.jpg',
  },
};

export function getExerciseMedia(moveName) {
  const key = String(moveName || '').trim().toLowerCase();
  return EXERCISE_MEDIA_MAP[key] || null;
}

/**
 * Mengambil Bonus EXP dari template latihan fisik.
 */
export function calcFisikBonusExp(exerciseKey, templateId) {
  const exercise = FISIK_CATALOG[exerciseKey];
  if (!exercise) return 0;
  const tpl =
    exercise.templates.find((t) => t.id === templateId) ||
    exercise.templates[0];
  return tpl ? Number(tpl.bonusExp) || 0 : 0;
}

/** Format deskripsi template Fisik (kompatibel kolom description Supabase) */
export function formatFisikTemplateDescription(template, unit) {
  const movesText = Array.isArray(template?.moves)
    ? template.moves.map((m) => `${m.name} ${m.count}`).join(', ')
    : '';
  const suffix = `Target: ${template.totalTarget} ${unit} • Bonus Repetisi: +${template.bonusExp} EXP`;
  return movesText ? `${movesText} • ${suffix}` : suffix;
}

/** Format deskripsi standar Fisik (alias kompatibilitas) */
export function formatFisikDescription(targetAmount, unit, bonusExp) {
  return `Target: ${targetAmount} ${unit} • Bonus Repetisi: +${bonusExp} EXP`;
}

/**
 * Mengekstrak metadata target repetisi, daftar gerakan, & bonus EXP dari objek workout Fisik.
 * Mendukung field langsung (Demo Mode) maupun parsing description (Supabase tanpa migrasi).
 */
const EXERCISE_ANIM_CLASSES = {
  'Push-up': 'anim-pushup',
  Squat: 'anim-squat',
  Lari: 'anim-lari',
  'Jalan Kaki': 'anim-lari',
  'Sit-up': 'anim-situp',
};

function parseMoveListFromWorkout(workout, catalogEntry, catalogKey, movesSummary, target) {
  if (Array.isArray(workout?.moves) && workout.moves.length > 0) {
    return workout.moves.map((m) => ({
      name: String(m.name || catalogKey).trim(),
      count: Math.max(0, Number(m.count) || 0),
      durationSec: Math.max(5, Number(m.durationSec) || DEFAULT_MOVE_DURATION_SECONDS),
    }));
  }

  if (movesSummary) {
    const parsed = [];
    for (const chunk of movesSummary.split(',')) {
      const m = chunk.trim().match(/^(.+?)\s+(\d+)$/);
      if (m) {
        parsed.push({
          name: m[1].trim(),
          count: Number(m[2]),
          durationSec: DEFAULT_MOVE_DURATION_SECONDS,
        });
      }
    }
    if (parsed.length > 0) return parsed;
  }

  if (catalogEntry && Array.isArray(catalogEntry.templates)) {
    const titleLower = String(workout?.title || '').toLowerCase();
    const matchedTpl = catalogEntry.templates.find(
      (tpl) =>
        tpl.id === workout?.template_id ||
        titleLower.includes(`paket ${tpl.tier.toLowerCase()}`) ||
        titleLower.includes(tpl.tier.toLowerCase())
    );
    if (matchedTpl && Array.isArray(matchedTpl.moves) && matchedTpl.moves.length > 0) {
      return matchedTpl.moves.map((m) => ({
        name: m.name,
        count: m.count,
        durationSec: m.durationSec || DEFAULT_MOVE_DURATION_SECONDS,
      }));
    }
  }

  return [
    {
      name: catalogKey || 'Push-up',
      count: Math.max(0, Number(target) || 0),
      durationSec: DEFAULT_MOVE_DURATION_SECONDS,
    },
  ];
}

export function parseFisikMeta(workout) {
  if (!workout || workout.category !== 'Fisik') return null;

  const titlePrefix = String(workout.title || '').split('•')[0].trim();
  const rawKey = workout.exercise_key || titlePrefix;
  const catalogKey = rawKey === 'Jalan Kaki' ? 'Lari' : rawKey;
  const catalogEntry = FISIK_CATALOG[catalogKey] || null;
  const image = catalogEntry?.image || null;
  const animClass = EXERCISE_ANIM_CLASSES[rawKey] || EXERCISE_ANIM_CLASSES[catalogKey] || 'anim-pushup';

  const desc = String(workout.description || '');
  const movesMatch = desc.split('• Target:')[0]?.trim() || '';
  const movesSummary = movesMatch && movesMatch !== desc.trim() ? movesMatch : '';

  if (Number(workout.rep_target) > 0 && Number(workout.rep_bonus_exp) > 0) {
    const target = Number(workout.rep_target);
    return {
      target,
      unit: workout.rep_unit || 'Rep',
      bonusExp: Number(workout.rep_bonus_exp),
      movesSummary,
      moves: parseMoveListFromWorkout(workout, catalogEntry, catalogKey, movesSummary, target),
      image,
      exerciseKey: catalogKey,
      animClass,
    };
  }

  const match = desc.match(/Target:\s*(\d+)\s*(Rep|Meter|Langkah)\s*•\s*Bonus Repetisi:\s*\+(\d+)\s*EXP/i);
  if (match) {
    const target = Number(match[1]);
    return {
      target,
      unit: match[2],
      bonusExp: Number(match[3]),
      movesSummary,
      moves: parseMoveListFromWorkout(workout, catalogEntry, catalogKey, movesSummary, target),
      image,
      exerciseKey: catalogKey,
      animClass,
    };
  }
  return null;
}

/**
 * Menentukan gerakan aktif pada rutinitas Home Workout berdasarkan durasi berjalan.
 * Contoh: 2 gerakan x 30 detik -> 0-29d = Gerakan 1, 30-59d = Gerakan 2, >=60d = allDone.
 */
export function getActiveWorkoutMove(moves, elapsedSeconds) {
  const safeMoves = Array.isArray(moves) && moves.length > 0
    ? moves.map((m) => ({
        name: String(m.name || 'Push-up'),
        count: Math.max(0, Number(m.count) || 0),
        durationSec: Math.max(1, Number(m.durationSec) || DEFAULT_MOVE_DURATION_SECONDS),
      }))
    : [{ name: 'Push-up', count: 0, durationSec: DEFAULT_MOVE_DURATION_SECONDS }];

  const safeElapsed = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));
  const totalMoves = safeMoves.length;
  const totalRoutineSeconds = safeMoves.reduce((sum, m) => sum + m.durationSec, 0);

  let cursor = 0;
  for (let i = 0; i < totalMoves; i += 1) {
    const move = safeMoves[i];
    const startSec = cursor;
    const endSec = cursor + move.durationSec;
    if (safeElapsed < endSec) {
      const stepElapsed = safeElapsed - startSec;
      const stepRemaining = Math.max(0, move.durationSec - stepElapsed);
      const stepPercent = Math.min(100, Math.max(0, (stepElapsed / move.durationSec) * 100));
      return {
        index: i,
        move,
        nextMove: i + 1 < totalMoves ? safeMoves[i + 1] : null,
        stepElapsed,
        stepRemaining,
        stepPercent,
        totalMoves,
        totalRoutineSeconds,
        allDone: false,
      };
    }
    cursor = endSec;
  }

  const lastIndex = totalMoves - 1;
  return {
    index: lastIndex,
    move: safeMoves[lastIndex],
    nextMove: null,
    stepElapsed: safeMoves[lastIndex].durationSec,
    stepRemaining: 0,
    stepPercent: 100,
    totalMoves,
    totalRoutineSeconds,
    allDone: true,
  };
}

/**
 * State machine terpadu untuk perpindahan gerakan otomatis (setiap 30 detik)
 * maupun manual ("Gerakan Berikutnya") tanpa mengubah timer real-time/EXP.
 */
export function computeGuidedMoveState(moves, elapsedSeconds, currentIndex = 0, stepStartElapsed = 0) {
  const safeMoves = Array.isArray(moves) && moves.length > 0
    ? moves.map((m) => ({
        name: String(m.name || 'Push-up'),
        count: Math.max(0, Number(m.count) || 0),
        durationSec: Math.max(1, Number(m.durationSec) || DEFAULT_MOVE_DURATION_SECONDS),
      }))
    : [{ name: 'Push-up', count: 0, durationSec: DEFAULT_MOVE_DURATION_SECONDS }];

  const totalMoves = safeMoves.length;
  const safeElapsed = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));
  let idx = Math.max(0, Math.min(totalMoves - 1, Math.floor(Number(currentIndex) || 0)));
  let startSec = Math.max(0, Math.min(safeElapsed, Math.floor(Number(stepStartElapsed) || 0)));

  // Auto-advance saat durasi gerakan aktif habis dan masih ada gerakan berikutnya
  while (idx < totalMoves - 1 && safeElapsed - startSec >= safeMoves[idx].durationSec) {
    startSec += safeMoves[idx].durationSec;
    idx += 1;
  }

  const move = safeMoves[idx];
  const rawStepElapsed = Math.max(0, safeElapsed - startSec);
  const allDone = idx === totalMoves - 1 && rawStepElapsed >= move.durationSec;
  const stepElapsed = Math.min(move.durationSec, rawStepElapsed);
  const stepRemaining = Math.max(0, move.durationSec - stepElapsed);
  const stepPercent = Math.min(100, Math.max(0, (stepElapsed / move.durationSec) * 100));

  return {
    index: idx,
    stepStartElapsed: startSec,
    move,
    nextMove: idx + 1 < totalMoves ? safeMoves[idx + 1] : null,
    hasNextMove: idx < totalMoves - 1,
    stepElapsed,
    stepRemaining,
    stepPercent,
    totalMoves,
    allDone,
  };
}

/**
 * Menghitung Level pengguna dari total EXP:
 * Level = Math.floor(Math.sqrt(total_exp / 50)) + 1
 */
export function calcLevel(totalExp) {
  const safeExp = Math.max(0, Math.floor(Number(totalExp) || 0));
  return Math.floor(Math.sqrt(safeExp / LEVEL_EXP_DIVISOR)) + 1;
}

/** Total EXP kumulatif minimum untuk mencapai level tertentu */
export function calcExpForLevel(level) {
  const safeLv = Math.max(1, Math.floor(Number(level) || 1));
  return LEVEL_EXP_DIVISOR * Math.pow(safeLv - 1, 2);
}

/** Rincian progress bar EXP menuju level berikutnya */
export function getLevelProgress(totalExp) {
  const currentExp = Math.max(0, Math.floor(Number(totalExp) || 0));
  const level = calcLevel(currentExp);
  const levelStartExp = calcExpForLevel(level);
  const nextLevelExp = calcExpForLevel(level + 1);
  const expInLevel = currentExp - levelStartExp;
  const expNeeded = Math.max(1, nextLevelExp - levelStartExp);
  const percent = Math.min(100, Math.max(0, (expInLevel / expNeeded) * 100));

  return {
    level,
    currentExp,
    levelStartExp,
    nextLevelExp,
    expInLevel,
    expNeeded,
    percent,
  };
}

/**
 * Status Rank misteri gelap untuk mode tamu sebelum login (Rank ? • Unknown • LVL 0)
 */
export const GUEST_UNKNOWN_RANK = {
  rank: '?',
  label: 'Unknown',
  beast: 'Terkunci',
  minLevel: 0,
  maxLevel: 0,
  minExp: 0,
  color: '#334155',
  secondary: '#0F172A',
  tier: -1,
  stars: 0,
  medalImage: null,
  isMystery: true,
  perk: 'Login untuk membuka Rank & Medali 3D',
};

/**
 * Daftar lengkap seluruh Rank RPG beserta rentang Level, EXP minimum, dan benefit.
 */
export const RANK_TIERS = [
  {
    rank: 'F',
    label: 'Pemula',
    beast: 'Anak Macan',
    minLevel: 1,
    maxLevel: 4,
    minExp: calcExpForLevel(1),
    color: '#C87D55',
    secondary: '#7C4A32',
    tier: 0,
    stars: 1,
    medalImage: './assets/medals/rank-f.png',
    perk: 'Anak Macan • Akses Paket Latihan Pemula',
  },
  {
    rank: 'E',
    label: 'Pemula',
    beast: 'Serigala Hutan',
    minLevel: 5,
    maxLevel: 9,
    minExp: calcExpForLevel(5),
    color: '#34D399',
    secondary: '#059669',
    tier: 1,
    stars: 2,
    medalImage: './assets/medals/rank-e.png',
    perk: 'Serigala Hutan • Medali Perunggu Emerald',
  },
  {
    rank: 'D',
    label: 'Senior',
    beast: 'Beruang Buas',
    minLevel: 10,
    maxLevel: 15,
    minExp: calcExpForLevel(10),
    color: '#38BDF8',
    secondary: '#0284C7',
    tier: 2,
    stars: 3,
    medalImage: './assets/medals/rank-d.png',
    perk: 'Beruang Buas • Membuka Paket Fisik Senior',
  },
  {
    rank: 'C',
    label: 'Senior',
    beast: 'Macan Kumbang',
    minLevel: 16,
    maxLevel: 22,
    minExp: calcExpForLevel(16),
    color: '#A855F7',
    secondary: '#5B21B6',
    tier: 3,
    stars: 4,
    medalImage: './assets/medals/rank-c.png',
    perk: 'Macan Kumbang • Crest Obsidian Ungu',
  },
  {
    rank: 'B',
    label: 'Veteran',
    beast: 'Harimau Loreng',
    minLevel: 23,
    maxLevel: 30,
    minExp: calcExpForLevel(23),
    color: '#FBBF24',
    secondary: '#B45309',
    tier: 4,
    stars: 5,
    medalImage: './assets/medals/rank-b.png',
    perk: 'Harimau Loreng • Membuka Paket Fisik Veteran',
  },
  {
    rank: 'A',
    label: 'Komandan',
    beast: 'Singa Panglima',
    minLevel: 31,
    maxLevel: 45,
    minExp: calcExpForLevel(31),
    color: '#F59E0B',
    secondary: '#DC2626',
    tier: 5,
    stars: 6,
    medalImage: './assets/medals/rank-a.png',
    perk: 'Singa Panglima • Membuka Paket Fisik Komandan',
  },
  {
    rank: 'S',
    label: 'Legenda',
    beast: 'Naga Purba',
    minLevel: 46,
    maxLevel: null,
    minExp: calcExpForLevel(46),
    color: '#38BDF8',
    secondary: '#60A5FA',
    tier: 6,
    stars: 7,
    medalImage: './assets/medals/rank-s.png',
    perk: 'Emblem Legendaris Naga Purba • Aura Petir',
  },
];

/**
 * Pemetaan Level ke Rank & Label Gelar:
 * - Level 1–4   : Rank F (Pemula) — Anak Macan
 * - Level 5–9   : Rank E (Pemula) — Serigala Hutan
 * - Level 10–15 : Rank D (Senior) — Beruang Buas
 * - Level 16–22 : Rank C (Senior) — Macan Kumbang
 * - Level 23–30 : Rank B (Veteran) — Harimau Loreng
 * - Level 31–45 : Rank A (Komandan) — Singa Panglima
 * - Level 46+   : Rank S (Legenda) — Naga Purba
 */
export function getRankInfo(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (lv >= RANK_TIERS[i].minLevel) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

/** Format durasi ringkas terlokalisasi untuk statistik & leaderboard */
export function formatDurationCompact(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const uH = t('unit.h');
  const uM = t('unit.m');
  const uS = t('unit.s');

  if (hours > 0) return `${hours}${uH} ${minutes}${uM}`;
  if (minutes > 0) return `${minutes}${uM} ${remSec}${uS}`;
  return `${remSec}${uS}`;
}

/** Format jam-menit ringkas terlokalisasi untuk kartu total waktu */
export function formatHoursMinutes(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  return `${hours}${t('unit.h')} ${minutes}${t('unit.m')}`;
}

/** Format timer digital real-time (HH:MM:SS) */
export function formatTimerClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/** Format tanggal & waktu terlokalisasi sesuai bahasa aktif & zona waktu */
export function formatDateTimeID(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';

  const cfg = getCurrentTimeConfig();
  const dateOpts = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  const timeOpts = {
    hour: '2-digit',
    minute: '2-digit',
    hour12: cfg.hour12,
  };
  if (cfg.timeZone) {
    dateOpts.timeZone = cfg.timeZone;
    timeOpts.timeZone = cfg.timeZone;
  }

  const datePart = new Intl.DateTimeFormat(cfg.locale, dateOpts).format(date);
  let timePart = new Intl.DateTimeFormat(cfg.locale, timeOpts).format(date);
  if (!cfg.hour12) {
    timePart = timePart.replaceAll('.', ':');
  }

  return cfg.tzLabel ? `${datePart}, ${timePart} ${cfg.tzLabel}` : `${datePart}, ${timePart}`;
}

/** Sanitasi URL avatar untuk mencegah skema berbahaya (hanya izinkan https/http/data:image) */
export function sanitizeAvatarUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(trimmed)) return trimmed;
  return '';
}

/** State global reaktif aplikasi */
export const store = {
  mode: 'supabase', // 'supabase' | 'demo'
  theme: 'dark',
  user: null,
  profile: null,
  workouts: [],
  sessions: [],
  leaderboard: [],
  activeTab: 'level',
  selectedWorkoutId: null,
  demoOpponents: [],
  demoOpponentSessions: {},
};

/** Helper membuat timestamp ISO mundur beberapa hari/jam dari sekarang */
function hoursAgoISO(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}

/**
 * Data demo awal:
 * Pemain demo dimulai dengan 0 sesi agar tampilan Onboarding pertama kali
 * ("Mulai LevelUP Dirimu Sekarang!") dapat langsung diuji, sementara
 * Leaderboard sudah berisi rival yang realistis untuk diuji detail modalnya.
 */
function createInitialDemoState() {
  const playerId = 'demo-user-me';
  const opponents = [
    {
      id: 'demo-rival-1',
      full_name: 'Aria Wijaya',
      avatar_url: null,
      birth_year: 1999,
      total_exp: 46200,
      total_duration_seconds: 277200,
    },
    {
      id: 'demo-rival-2',
      full_name: 'Nadia Kusuma',
      avatar_url: null,
      birth_year: 2001,
      total_exp: 26800,
      total_duration_seconds: 160800,
    },
    {
      id: 'demo-rival-3',
      full_name: 'Bima Saputra',
      avatar_url: null,
      birth_year: 2003,
      total_exp: 14100,
      total_duration_seconds: 84600,
    },
    {
      id: 'demo-rival-4',
      full_name: 'Salsa Maharani',
      avatar_url: null,
      birth_year: 2004,
      total_exp: 6450,
      total_duration_seconds: 38700,
    },
    {
      id: 'demo-rival-5',
      full_name: 'Dimas Pratama',
      avatar_url: null,
      birth_year: 2002,
      total_exp: 1850,
      total_duration_seconds: 11100,
    },
  ];

  const opponentSessions = {
    'demo-rival-1': [
      {
        id: 'ds-101',
        user_id: 'demo-rival-1',
        title: 'Long Run Half Marathon Prep',
        category: 'Fisik',
        description: 'Pace stabil zona 2, fokus pernapasan.',
        duration_seconds: 5400,
        exp_earned: 900,
        completed_at: hoursAgoISO(6),
      },
      {
        id: 'ds-102',
        user_id: 'demo-rival-1',
        title: 'System Design & Arsitektur Backend',
        category: 'IQ',
        description: 'Catatan database sharding dan caching.',
        duration_seconds: 3600,
        exp_earned: 600,
        completed_at: hoursAgoISO(24),
      },
    ],
    'demo-rival-2': [
      {
        id: 'ds-201',
        user_id: 'demo-rival-2',
        title: 'Belajar Algoritma Graf & DP',
        category: 'IQ',
        description: 'Menyelesaikan 4 soal latihan LeetCode Medium.',
        duration_seconds: 4200,
        exp_earned: 700,
        completed_at: hoursAgoISO(10),
      },
      {
        id: 'ds-202',
        user_id: 'demo-rival-2',
        title: 'Upper Body Strength Gym',
        category: 'Fisik',
        description: 'Pull-up, bench press, dan core training.',
        duration_seconds: 2700,
        exp_earned: 450,
        completed_at: hoursAgoISO(32),
      },
    ],
    'demo-rival-3': [
      {
        id: 'ds-301',
        user_id: 'demo-rival-3',
        title: 'Interval Sprint 8x400m',
        category: 'Fisik',
        description: 'Rest 90 detik antar set.',
        duration_seconds: 2100,
        exp_earned: 350,
        completed_at: hoursAgoISO(15),
      },
      {
        id: 'ds-302',
        user_id: 'demo-rival-3',
        title: 'Membaca Buku Atomic Habits',
        category: 'IQ',
        description: 'Bab 5–7 tentang habit stacking.',
        duration_seconds: 1800,
        exp_earned: 300,
        completed_at: hoursAgoISO(40),
      },
    ],
    'demo-rival-4': [
      {
        id: 'ds-401',
        user_id: 'demo-rival-4',
        title: 'Belajar Bahasa Jepang JLPT N4',
        category: 'IQ',
        description: 'Review kanji dan listening 30 menit.',
        duration_seconds: 2400,
        exp_earned: 400,
        completed_at: hoursAgoISO(18),
      },
    ],
    'demo-rival-5': [
      {
        id: 'ds-501',
        user_id: 'demo-rival-5',
        title: 'Jogging Sore Keliling Komplek',
        category: 'Fisik',
        description: 'Pemanasan ringan untuk konsistensi harian.',
        duration_seconds: 1500,
        exp_earned: 250,
        completed_at: hoursAgoISO(20),
      },
    ],
  };

  return {
    user: { id: playerId, email: 'demo@levelup.app' },
    profile: {
      id: playerId,
      full_name: 'Explorer Baru',
      avatar_url: null,
      birth_year: 2004,
      total_exp: 0,
      total_duration_seconds: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    workouts: [],
    sessions: [],
    opponents,
    opponentSessions,
  };
}

/** Muat state Demo Mode dari localStorage (atau buat baru jika kosong) */
export function loadDemoState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.demoState);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.profile && parsed.user) {
        return parsed;
      }
    }
  } catch {
    // Abaikan jika JSON rusak
  }
  const fresh = createInitialDemoState();
  saveDemoState(fresh);
  return fresh;
}

/** Simpan perubahan Demo Mode ke localStorage */
export function saveDemoState(overrideState = null) {
  const payload = overrideState || {
    user: store.user,
    profile: store.profile,
    workouts: store.workouts,
    sessions: store.sessions,
    opponents: store.demoOpponents,
    opponentSessions: store.demoOpponentSessions,
  };
  try {
    localStorage.setItem(STORAGE_KEYS.demoState, JSON.stringify(payload));
  } catch {
    // Kuota localStorage penuh (misal foto besar), tidak menghentikan aplikasi
  }
}

// ---------- Motivasi & Slogan Harian (Berubah Otomatis Tiap Hari WIB) ----------
export const DAILY_MOTIVATION_POOL = [
  {
    motivation: 'Setiap menit latihan hari ini adalah investasi nyata untuk tubuh yang lebih kuat dan pikiran yang lebih tajam.',
    slogan: 'Konsistensi kecil setiap hari mengalahkan niat besar yang ditunda.',
  },
  {
    motivation: 'Jangan tunggu mood bagus untuk mulai bergerak. Cukup satu sesi pendek hari ini dan lihat EXP-mu naik.',
    slogan: 'Mulai dulu, sempurna belakangan — Rank naik lewat aksi nyata.',
  },
  {
    motivation: 'Tubuh kuat dan otak terasah dibangun lewat disiplin harian, bukan keberuntungan sesaat.',
    slogan: 'Keringat dan fokus hari ini adalah kekuatanmu besok.',
  },
  {
    motivation: 'Tidak ada progres yang terlalu kecil. Sepuluh detik pertama selalu lebih berharga daripada nol.',
    slogan: 'Naik level satu repetisi dan satu halaman demi satu waktu.',
  },
  {
    motivation: 'Rivalmu di papan peringkat sedang berlatih. Jadikan hari ini alasan untuk melangkah lebih jauh.',
    slogan: 'Lawannya bukan orang lain, tapi versi dirimu kemarin.',
  },
  {
    motivation: 'Fokus pada Fisik membangun stamina, fokus pada IQ membangun masa depan. Keduanya ada di tanganmu.',
    slogan: 'Otot kuat, pikiran cepat, rank melesat.',
  },
  {
    motivation: 'Lelah itu sementara, tapi rasa bangga saat naik Level akan bertahan jauh lebih lama.',
    slogan: 'Saat ingin berhenti, ingat alasanmu menekan tombol Mulai.',
  },
  {
    motivation: 'Hari baru berarti peluang EXP baru. Pilih satu target yang realistis lalu tuntaskan sampai akhir.',
    slogan: 'Hadir, fokus, tuntaskan — ulangi setiap hari.',
  },
  {
    motivation: 'Disiplin adalah jembatan antara siapa dirimu sekarang dan Rank Komandan yang ingin kamu capai.',
    slogan: 'Motivasi menyalakan api, disiplin menjaganya tetap berkobar.',
  },
  {
    motivation: 'Otak yang terlatih membuatmu lebih tenang menghadapi masalah, tubuh yang bugar membuatmu tahan banting.',
    slogan: 'Asah logika, tempa tenaga, taklukkan harimu.',
  },
  {
    motivation: 'Satu sesi hari ini cukup untuk menjaga momentum tetap hidup. Jangan biarkan rantaimu terputus.',
    slogan: 'Momentum adalah senjata terkuat seorang pemenang.',
  },
  {
    motivation: 'Rasa malas hanya menang kalau kamu memberinya kesempatan pertama. Rebut kembali kendali harimu sekarang.',
    slogan: 'Kalahkan alasan sebelum alasan mengalahkan mimpimu.',
  },
  {
    motivation: 'Latihan yang terasa berat hari ini akan menjadi pemanasan biasa beberapa minggu ke depan.',
    slogan: 'Hari ini sulit, besok jadi kebiasaan, lusa jadi kekuatan.',
  },
  {
    motivation: 'Tidak perlu langsung sempurna. Cukup jadilah 1% lebih baik daripada dirimu saat bangun pagi tadi.',
    slogan: '1% lebih baik setiap hari berarti lompatan besar dalam setahun.',
  },
  {
    motivation: 'Waktu tetap berjalan entah kamu berlatih atau diam. Ubah menit yang lewat menjadi EXP berharga.',
    slogan: 'Waktu yang dipakai berlatih tak pernah terbuang sia-sia.',
  },
  {
    motivation: 'Tantangan bukan penghalang, melainkan misi harian untuk membuka potensi tersembunyimu.',
    slogan: 'Misi diterima — saatnya buktikan batas barumu.',
  },
  {
    motivation: 'Mulai dari gerakan sederhana atau bacaan singkat. Yang penting hatimu dan fokusmu hadir sepenuhnya.',
    slogan: 'Fokus tajam menghasilkan progres yang tak terbantahkan.',
  },
  {
    motivation: 'Setiap tetes usaha yang tidak dilihat orang lain sedang membentuk dirimu di balik layar.',
    slogan: 'Latih dalam diam, biarkan Rank dan hasilmu berbicara.',
  },
  {
    motivation: 'Menjaga kesehatan Fisik dan ketajaman IQ adalah bentuk hadiah terbaik yang bisa kamu beri untuk diri sendiri.',
    slogan: 'Rawat dirimu hari ini agar siap menghadapi esok.',
  },
  {
    motivation: 'Progres sejati tidak datang dari satu lonjakan besar, melainkan dari keberanian mengulang hal baik.',
    slogan: 'Kebiasaan baik hari ini adalah takhta besok.',
  },
  {
    motivation: 'Satu detik yang kamu dedikasikan untuk berkembang sudah memisahkanmu dari dirimu yang lama.',
    slogan: 'Bangkit lebih cepat, bergerak lebih mantap.',
  },
  {
    motivation: 'Kamu punya semua yang dibutuhkan untuk memulai sesi sekarang. Tarik napas dalam dan jalankan.',
    slogan: 'Berani mulai adalah setengah dari kemenangan.',
  },
  {
    motivation: 'Ingat, setiap Komandan pernah berada di Rank F. Yang membedakan hanyalah siapa yang terus melangkah.',
    slogan: 'Semua legenda dimulai dari Level 1.',
  },
  {
    motivation: 'Jangan membandingkan langkah pertamamu dengan langkah keseratus orang lain. Fokus pada progresmu.',
    slogan: 'Kecepatanmu tidak masalah selama arahmu tetap maju.',
  },
  {
    motivation: 'Satu sesi fokus tanpa distraksi jauh lebih bermakna daripada berjam-jam tanpa arah.',
    slogan: 'Tenangkan pikiran, kunci target, eksekusi.',
  },
  {
    motivation: 'Hari ini mungkin terasa sibuk, tapi selalu ada ruang untuk satu langkah pengembangan diri.',
    slogan: 'Buat waktu untuk berkembang, bukan alasan untuk menunda.',
  },
  {
    motivation: 'Semakin sering kamu melatih konsistensi, semakin ringan rasanya menaklukkan target yang lebih tinggi.',
    slogan: 'Latih mental juara sebelum hadiah juara tiba.',
  },
  {
    motivation: 'Setiap latihan yang kamu selesaikan adalah bukti bahwa kamu bisa menepati janji pada diri sendiri.',
    slogan: 'Janji pada diri sendiri adalah kontrak paling penting.',
  },
  {
    motivation: 'Jadikan rasa penasaran dan semangat belajar sebagai bahan bakar utamamu sepanjang hari ini.',
    slogan: 'Terus belajar, terus bergerak, terus LevelUP.',
  },
  {
    motivation: 'Taklukkan target hari ini dengan energi positif. Tubuh dan pikiranmu akan berterima kasih nanti.',
    slogan: 'Hari ini milik orang yang berani bertindak sekarang.',
  },
];

function hashStringFNV1a(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Menghasilkan kata motivasi & slogan harian acak deterministik (WIB)
 * yang otomatis berganti setiap tengah malam tanpa mengulang hari berurutan.
 */
export function getDailyMotivation(now = new Date(), userSeed = '') {
  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth();
  const d = wib.getUTCDate();
  const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const dayNumber = Math.floor(Date.UTC(y, m, d) / 86400000);
  const total = DAILY_MOTIVATION_POOL.length;
  const offset = hashStringFNV1a(String(userSeed || 'levelup')) % total;
  // gcd(7, 30) = 1 -> siklus acak penuh 30 hari tanpa duplikat berurutan
  const idx = (((dayNumber * 7 + offset) % total) + total) % total;
  const picked = DAILY_MOTIVATION_POOL[idx];

  return {
    dateStr,
    motivation: picked.motivation,
    slogan: picked.slogan,
  };
}
