// ============================================================================
// LevelUP - Deterministic Daily Rival Bots Engine
// 10 bot unik dengan penambahan EXP harian realistis:
//   - Setiap sesi: 2 - 15 EXP
//   - Total harian per bot: maksimal 20 EXP / hari
//   - Durasi selaras dengan rumus LevelUP (10 EXP / menit -> 6 detik / EXP)
//   - Warna latar profil unik permanen dari palet AVATAR_GRADIENTS
// ============================================================================

import { AVATAR_GRADIENTS } from './state.js';
import { getCurrentLanguage } from './i18n.js';

const BOT_EPOCH_DATE = '2027-01-02'; // Tanggal awal progres harian (WIB / UTC+7)
const BOT_START_ISO = '2027-01-02T11:00:00+07:00'; // Mulai dari 0 EXP saat ini
const BOT_START_MS = new Date(BOT_START_ISO).getTime();
const MAX_DAILY_EXP = 20;
const MIN_SESSION_EXP = 2;
const MAX_SESSION_EXP = 15;
const WIB_OFFSET_MS = 7 * 3600 * 1000;

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const BOT_ROSTER = [
  { id: 'bot-01', full_name: 'Arjun Mahendra', birth_year: 2001, baseExp: 0, avatarBg: AVATAR_GRADIENTS[0] },
  { id: 'bot-02', full_name: 'Nadia Kusuma',   birth_year: 2002, baseExp: 0, avatarBg: AVATAR_GRADIENTS[1] },
  { id: 'bot-03', full_name: 'Dimas Anggara',  birth_year: 1999, baseExp: 0, avatarBg: AVATAR_GRADIENTS[2] },
  { id: 'bot-04', full_name: 'Sinta Dewi',     birth_year: 2003, baseExp: 0, avatarBg: AVATAR_GRADIENTS[3] },
  { id: 'bot-05', full_name: 'Bagas Saputra',  birth_year: 2000, baseExp: 0, avatarBg: AVATAR_GRADIENTS[4] },
  { id: 'bot-06', full_name: 'Alika Putri',    birth_year: 2004, baseExp: 0, avatarBg: AVATAR_GRADIENTS[5] },
  { id: 'bot-07', full_name: 'Fajar Nugroho',  birth_year: 1998, baseExp: 0, avatarBg: AVATAR_GRADIENTS[6] },
  { id: 'bot-08', full_name: 'Kirana Lestari', birth_year: 2005, baseExp: 0, avatarBg: AVATAR_GRADIENTS[7] },
  { id: 'bot-09', full_name: 'Hendra Wijaya',  birth_year: 2001, baseExp: 0, avatarBg: AVATAR_GRADIENTS[8] },
  { id: 'bot-10', full_name: 'Tari Ramadhani', birth_year: 2003, baseExp: 0, avatarBg: AVATAR_GRADIENTS[10] },
];

const FISIK_SESSION_TEMPLATES = [
  {
    category: 'Fisik',
    i18n: {
      ID: { title: 'Push-up • Paket Pemula', description: 'Knee Push-up 10, Incline Push-up 10 • Target: 20 Rep' },
      EN: { title: 'Push-up • Novice Pack', description: 'Knee Push-up 10, Incline Push-up 10 • Target: 20 Reps' },
      CN: { title: '俯卧撑 • 新手套餐', description: '跪姿俯卧撑 10 次，上斜俯卧撑 10 次 • 目标：20 次' },
      JP: { title: '腕立て • 初心者パック', description: '膝つき 10 回、インクライン 10 回 • 目標：20 回' },
    },
  },
  {
    category: 'Fisik',
    i18n: {
      ID: { title: 'Squat • Paket Pemula', description: 'Half Squat 15, Bodyweight Squat 10 • Target: 25 Rep' },
      EN: { title: 'Squat • Novice Pack', description: 'Half Squat 15, Bodyweight Squat 10 • Target: 25 Reps' },
      CN: { title: '深蹲 • 新手套餐', description: '半蹲 15 次，自重深蹲 10 次 • 目标：25 次' },
      JP: { title: 'スクワット • 初心者パック', description: 'ハーフ 15 回、自重スクワット 10 回 • 目標：25 回' },
    },
  },
  {
    category: 'Fisik',
    i18n: {
      ID: { title: 'Sit-up • Paket Pemula', description: 'Crunch Dasar 15, Standard Sit-up 10 • Target: 25 Rep' },
      EN: { title: 'Sit-up • Novice Pack', description: 'Basic Crunch 15, Standard Sit-up 10 • Target: 25 Reps' },
      CN: { title: '仰卧起坐 • 新手套餐', description: '基础卷腹 15 次，标准仰卧起坐 10 次 • 目标：25 次' },
      JP: { title: '腹筋 • 初心者パック', description: 'クランチ 15 回、シットアップ 10 回 • 目標：25 回' },
    },
  },
  {
    category: 'Fisik',
    i18n: {
      ID: { title: 'Lari • Paket Pemula', description: 'Jogging Ringan 600, Lari Santai 400 • Target: 1000 Meter' },
      EN: { title: 'Running • Novice Pack', description: 'Light Jog 600m, Easy Run 400m • Target: 1000m' },
      CN: { title: '跑步 • 新手套餐', description: '慢跑 600 米，轻松跑 400 米 • 目标：1000 米' },
      JP: { title: 'ラン • 初心者パック', description: 'ジョグ 600m、イージーラン 400m • 目標：1000m' },
    },
  },
];

const IQ_SESSION_TEMPLATES = [
  {
    category: 'IQ',
    i18n: {
      ID: { title: 'Membaca Buku', description: 'Fokus membaca & merangkum poin penting.' },
      EN: { title: 'Reading Books', description: 'Focused reading & summarizing key points.' },
      CN: { title: '阅读书籍', description: '专注阅读并整理核心要点。' },
      JP: { title: '読書', description: '集中して読み、要点をまとめる。' },
    },
  },
  {
    category: 'IQ',
    i18n: {
      ID: { title: 'Latihan Logika', description: 'Menyelesaikan soal penalaran harian.' },
      EN: { title: 'Logic Practice', description: 'Solving daily reasoning exercises.' },
      CN: { title: '逻辑训练', description: '完成每日推理练习题。' },
      JP: { title: '論理トレーニング', description: '毎日の思考力問題を解く。' },
    },
  },
  {
    category: 'IQ',
    i18n: {
      ID: { title: 'Belajar Coding', description: 'Praktik algoritma dan struktur data.' },
      EN: { title: 'Coding Study', description: 'Practicing algorithms and data structures.' },
      CN: { title: '编程学习', description: '练习算法与数据结构。' },
      JP: { title: 'プログラミング学習', description: 'アルゴリズムとデータ構造の実践。' },
    },
  },
  {
    category: 'IQ',
    i18n: {
      ID: { title: 'Riset Materi', description: 'Mencatat insight baru dari artikel teknis.' },
      EN: { title: 'Topic Research', description: 'Taking notes on new technical insights.' },
      CN: { title: '专题研究', description: '记录技术文章中的新洞察。' },
      JP: { title: 'リサーチ', description: '技術記事から新しい知見を整理。' },
    },
  },
];

function resolveBotSessionText(tpl) {
  const lang = getCurrentLanguage();
  return tpl.i18n[lang] || tpl.i18n.ID;
}

/** Hash FNV-1a 32-bit stabil untuk seed PRNG deterministik */
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** PRNG deterministik Mulberry32 (menghasilkan [0, 1)) */
function createRng(seedStr) {
  let s = hashSeed(seedStr) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function parseDateUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatWibDateStr(dateObj) {
  const wib = new Date(dateObj.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeWibIso(dateStr, hour, minute) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hour, minute, 0) - WIB_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

function generateBotDaySessions(bot, dateStr) {
  const rng = createRng(`${bot.id}:${dateStr}`);
  const sessions = [];

  // Sesi 1 wajib: 2 - 15 EXP
  const exp1 = randInt(rng, MIN_SESSION_EXP, MAX_SESSION_EXP);
  const isFisik1 = rng() < 0.52;
  const tplList1 = isFisik1 ? FISIK_SESSION_TEMPLATES : IQ_SESSION_TEMPLATES;
  const tpl1 = tplList1[Math.floor(rng() * tplList1.length)];
  const hour1 = randInt(rng, 5, 11);
  const min1 = randInt(rng, 0, 59);

  const txt1 = resolveBotSessionText(tpl1);
  sessions.push({
    id: `${bot.id}-${dateStr}-1`,
    user_id: bot.id,
    title: txt1.title,
    category: tpl1.category,
    description: txt1.description,
    exp_earned: exp1,
    duration_seconds: Math.max(12, Math.round(exp1 * 6)),
    completed_at: makeWibIso(dateStr, hour1, min1),
    date_str: dateStr,
  });

  // Sesi 2 opsional: hanya jika sisa kuota harian >= 2 dan total tetap <= 20 EXP
  const remaining = MAX_DAILY_EXP - exp1;
  if (remaining >= MIN_SESSION_EXP && rng() > 0.45) {
    const exp2 = randInt(rng, MIN_SESSION_EXP, Math.min(MAX_SESSION_EXP, remaining));
    const isFisik2 = !isFisik1 ? true : rng() < 0.4;
    const tplList2 = isFisik2 ? FISIK_SESSION_TEMPLATES : IQ_SESSION_TEMPLATES;
    const tpl2 = tplList2[Math.floor(rng() * tplList2.length)];
    const hour2 = randInt(rng, 16, 21);
    const min2 = randInt(rng, 0, 59);
    const txt2 = resolveBotSessionText(tpl2);

    sessions.push({
      id: `${bot.id}-${dateStr}-2`,
      user_id: bot.id,
      title: txt2.title,
      category: tpl2.category,
      description: txt2.description,
      exp_earned: exp2,
      duration_seconds: Math.max(12, Math.round(exp2 * 6)),
      completed_at: makeWibIso(dateStr, hour2, min2),
      date_str: dateStr,
    });
  }

  return sessions;
}

/** Mengembalikan rentang awal periode leaderboard dalam zona waktu WIB */
function getPeriodRangeWib(period = 'month', now = new Date()) {
  const normalized = period === 'day' || period === 'year' ? period : 'month';
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth();
  const d = wib.getUTCDate();

  let startMs;
  let label;
  let subtitle;

  if (normalized === 'day') {
    startMs = Date.UTC(y, m, d, 0, 0, 0) - WIB_OFFSET_MS;
    label = 'Hari Ini';
    subtitle = 'Top Hari Ini • Update otomatis';
  } else if (normalized === 'year') {
    startMs = Date.UTC(y, 0, 1, 0, 0, 0) - WIB_OFFSET_MS;
    label = 'Tahun Ini';
    subtitle = `Top Tahun ${y} • Update otomatis`;
  } else {
    startMs = Date.UTC(y, m, 1, 0, 0, 0) - WIB_OFFSET_MS;
    label = 'Bulan Ini';
    subtitle = `Top ${ID_MONTHS[m]} ${y} • Reset otomatis tiap awal bulan`;
  }

  return {
    period: normalized,
    startMs,
    startIso: new Date(startMs).toISOString(),
    label,
    subtitle,
  };
}

function computeBotProgress(bot, now = new Date(), period = 'month') {
  const nowMs = now.getTime();
  const range = getPeriodRangeWib(period, now);
  const epochMs = parseDateUTC(BOT_EPOCH_DATE);
  const todayStr = formatWibDateStr(now);
  const todayMs = parseDateUTC(todayStr);

  // Jendela penuh 366 hari agar filter hari, bulan, dan tahun selalu akurat
  const daysElapsed = todayMs >= epochMs ? Math.floor((todayMs - epochMs) / 86400000) : -1;
  const startDayOffset = daysElapsed >= 0 ? Math.max(0, daysElapsed - 365) : 0;

  let totalExp = bot.baseExp + startDayOffset * 11; // Estimasi stabil sebelum jendela 366 hari
  let totalDuration = totalExp * 6;
  let periodExp = 0;
  let periodDuration = 0;
  let todayExp = 0;
  const periodSessions = [];

  if (daysElapsed >= 0) {
    for (let d = startDayOffset; d <= daysElapsed; d += 1) {
      const dateStr = formatWibDateStr(
        new Date(epochMs + d * 86400000 - WIB_OFFSET_MS + 12 * 3600 * 1000)
      );
      const daySessions = generateBotDaySessions(bot, dateStr);
      for (const s of daySessions) {
        const ts = new Date(s.completed_at).getTime();
        // Abaikan sesi sebelum waktu mulai (0 EXP dari sekarang) atau di masa depan
        if (ts < BOT_START_MS || ts > nowMs) continue;
        totalExp += s.exp_earned;
        totalDuration += s.duration_seconds;
        if (s.date_str === todayStr) todayExp += s.exp_earned;
        if (ts >= range.startMs) {
          periodExp += s.exp_earned;
          periodDuration += s.duration_seconds;
          periodSessions.push(s);
        }
      }
    }
  }

  periodSessions.sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime());

  return {
    profile: {
      id: bot.id,
      full_name: bot.full_name,
      avatar_url: null,
      avatar_bg: bot.avatarBg,
      birth_year: bot.birth_year,
      total_exp: totalExp,
      total_duration_seconds: totalDuration,
      period_exp: periodExp,
      period_duration_seconds: periodDuration,
      today_exp: Math.min(MAX_DAILY_EXP, todayExp),
      is_bot: true,
    },
    sessions: periodSessions.slice(0, 30),
  };
}

/** Mengembalikan daftar 10 bot harian siap tampil di Leaderboard */
export function getDailyBots(now = new Date(), period = 'month') {
  return BOT_ROSTER.map((bot) => computeBotProgress(bot, now, period).profile);
}

/** Mengembalikan riwayat sesi latihan seorang bot pada periode terpilih (terbaru di atas) */
export function getBotSessions(botId, now = new Date(), period = 'month') {
  const bot = BOT_ROSTER.find((b) => b.id === botId);
  if (!bot) return [];
  return computeBotProgress(bot, now, period).sessions;
}

/** Ekspos helper periode & generator harian untuk aplikasi dan pengujian unit */
export {
  getPeriodRangeWib,
  BOT_START_ISO,
  generateBotDaySessions,
  MAX_DAILY_EXP,
  MIN_SESSION_EXP,
  MAX_SESSION_EXP,
};
