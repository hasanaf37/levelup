// ============================================================================
// LevelUP - Multi-Language (i18n) Module — 100% Offline
// Mendukung 4 bahasa:
// - ID : Bahasa Indonesia (id-ID)
// - EN : English (en-US)
// - CN : 中文 / Simplified Chinese (zh-CN)
// - JP : 日本語 / Japanese (ja-JP)
// Default otomatis mengikuti bahasa perangkat/handphone pengguna.
// ============================================================================

export const LANG_STORAGE_KEY = 'levelup_lang';

export const SUPPORTED_LANGUAGES = [
  {
    code: 'ID',
    htmlLang: 'id',
    locale: 'id-ID',
    nativeName: 'Bahasa Indonesia',
    region: 'Indonesia',
    timeZone: 'Asia/Jakarta',
    hour12: false,
    tzLabel: 'WIB',
  },
  {
    code: 'EN',
    htmlLang: 'en',
    locale: 'en-US',
    nativeName: 'English',
    region: 'International',
    timeZone: null,
    hour12: true,
    tzLabel: '',
  },
  {
    code: 'CN',
    htmlLang: 'zh-CN',
    locale: 'zh-CN',
    nativeName: '中文 (简体)',
    region: '中国',
    timeZone: 'Asia/Shanghai',
    hour12: false,
    tzLabel: 'CST',
  },
  {
    code: 'JP',
    htmlLang: 'ja',
    locale: 'ja-JP',
    nativeName: '日本語',
    region: '日本',
    timeZone: 'Asia/Tokyo',
    hour12: false,
    tzLabel: 'JST',
  },
];

const LANG_MAP = new Map(SUPPORTED_LANGUAGES.map((item) => [item.code, item]));

let currentLang = 'ID';

const DICT = {
  ID: {
    'lang.title': 'Pilih Bahasa',
    'lang.subtitle': 'Ubah bahasa antarmuka aplikasi LevelUP',
    'lang.changed': 'Bahasa diubah ke {name}',

    'theme.title': 'Pilih Tema Warna',
    'theme.subtitle': 'Perpaduan warna gelap & terang yang nyaman di mata',

    'nav.rank': 'Rank',
    'nav.progress': 'Progress',
    'nav.level': 'Level',
    'nav.latihan': 'Latihan',
    'nav.profil': 'Profil',

    'auth.subtitle': 'Saatnya Ubah Latihan Fisik & Asah IQ Jadi EXP, Naik Level, dan Raih Rank Nyata! 🔥💪',
    'auth.loginTab': 'Masuk',
    'auth.registerTab': 'Daftar',
    'auth.fullName': 'Nama Lengkap',
    'auth.fullNamePh': 'Contoh: Raka Pratama',
    'auth.username': 'Username',
    'auth.usernamePhLogin': 'Masukkan username',
    'auth.usernamePhReg': 'Contoh: raka_pratama (tanpa spasi)',
    'auth.password': 'Password',
    'auth.passwordPh': 'Minimal 8 karakter',
    'auth.passwordErr': 'Password minimal 8 karakter.',
    'auth.showPw': 'Tampilkan password',
    'auth.hidePw': 'Sembunyikan password',
    'auth.age': 'Umur',
    'auth.agePh': 'Contoh: 22',
    'auth.submitLogin': 'Masuk ke LevelUP',
    'auth.submitReg': 'Buat Akun Baru',
    'auth.footer': 'SYSTEM READY • PLAYER AUTHENTICATION',
    'auth.welcomeTitle': 'Selamat Datang, {name}',
    'auth.welcomeTagLogin': 'SYSTEM • ACCESS GRANTED',
    'auth.welcomeTagReg': 'SYSTEM • PLAYER AWAKENING',
    'auth.welcomeSubLogin': 'STATUS PLAYER TERVERIFIKASI • MEMASUKI LEVELUP...',
    'auth.welcomeSubReg': 'IDENTITAS BARU TERDAFTAR • MEMASUKI LEVELUP...',
    'auth.alertHeader': 'SYSTEM ALERT • VALIDASI GAGAL',
    'auth.errFullName': 'Minimal 2 karakter.',
    'auth.errUsernameEmpty': 'Username wajib diisi.',
    'auth.errUsernameSpace': 'Username tidak boleh mengandung spasi.',
    'auth.errUsernameLen': 'Username harus 3–24 karakter.',
    'auth.errUsernameChars': 'Hanya huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).',
    'auth.errUsernameTaken': 'Username sudah digunakan player lain. Pilih username berbeda.',
    'auth.usernameChecking': 'Memeriksa ketersediaan username...',
    'auth.usernameAvailable': 'Username tersedia',
    'auth.errPasswordLen': 'Minimal 8 karakter ({cur}/8).',
    'auth.passwordOk': 'Kekuatan panjang terpenuhi ({cur}/8)',
    'auth.errAge': 'Masukkan umur valid antara 5 – 100 tahun.',
    'auth.errInvalidCreds': 'Username atau password salah. Periksa kembali identitas akun Anda.',
    'auth.errNotConfirmed': 'Akun belum terkonfirmasi. Matikan opsi "Confirm email" di Supabase.',
    'auth.errAuthGeneric': 'Autentikasi gagal. Periksa username dan password Anda.',
    'auth.errNoSupabase': 'Koneksi server Supabase belum siap.',
    'auth.deniedTag': 'SYSTEM ALERT • SECURITY',
    'auth.deniedTitle': 'AKSES DITOLAK',
    'auth.deniedSub': 'Identitas player tidak cocok. Username atau password salah.',
    'auth.deniedFooter': 'ACCESS VIOLATION • AUTHENTICATION FAILED',
    'auth.deniedBtn': 'Coba Lagi',

    'cat.fisik': 'Fisik',
    'cat.iq': 'IQ',
    'common.close': 'Tutup',
    'common.yes': 'Ya',
    'common.no': 'Tidak',
    'common.save': 'Simpan Perubahan',
    'common.sessions': '{n} sesi',
    'common.duration': 'Durasi: {dur}',

    'level.tagStart': 'Petualangan Dimulai',
    'level.tagDaily': 'Semangat Hari Ini',
    'level.onboardTitle': 'Mulai LevelUP Dirimu Sekarang!',
    'level.onboardDesc': 'Catat sesi latihan Fisik atau IQ pertamamu dan lihat EXP, Level, serta 3D Emblem Rank milikmu berkembang.',
    'level.onboardCta': 'Buat Latihan Pertamaku',
    'level.dailyCta': 'Mulai Latihan Hari Ini',
    'level.shortCta': 'Latihan',
    'level.haloPrefix': 'Halo, ',
    'level.haloGreet': 'Halo, {name}! 👋',
    'level.unknown': 'Unknown',
    'level.rankUnknown': 'Rank ? (Unknown)',
    'level.expToLv': 'Progress EXP ke LV ',
    'level.expGuestPrefix': 'Progress EXP • ',
    'level.dragHint': 'Geser putar • Ketuk lihat Rank',
    'level.statTime': 'Total Waktu',
    'level.statExp': 'Total EXP',
    'level.statSessions': 'Sesi Selesai',
    'level.statRatio': 'Rasio Fokus',
    'level.chartTrendTitle': 'Tren EXP 7 Hari Terakhir',
    'level.chartTrendSub': '1 Menit latihan nyata = 10 EXP',
    'level.chartTrendEmpty': 'Belum ada sesi latihan dalam 7 hari terakhir',
    'level.chartRatioTitle': 'Perbandingan Fokus',
    'level.chartRatioSub': 'Persentase waktu Fisik vs IQ',
    'level.chartRatioEmpty': 'Belum ada data perbandingan',
    'level.dailyExpLabel': 'EXP Harian',
    'level.rankGuideTitle': 'Daftar Rank & Syarat EXP',
    'level.rankGuideHint': 'Ketuk kartu Rank di bawah untuk memutar medali 3D-nya',
    'level.rankGuideStatusGuest': 'Saat ini: Rank ? (Unknown) • LVL 0 • 0 EXP',
    'level.rankGuideStatusUser': 'Saat ini: Rank {rank} ({label}) • LV {lv} • {exp} EXP',
    'level.rankGuideSubMystery': 'LVL 0 • 0 EXP • Login untuk membuka',
    'level.rankGuideSub': '{lvRange} • Min. {exp} EXP',
    'level.rankStatusCurrent': 'Saat Ini',
    'level.rankStatusReached': 'Tercapai ✓',
    'level.rankStatusLogin': 'Login untuk mulai',
    'level.rankStatusMissing': 'Kurang {exp}',
    'level.statDetailHint': 'Tap card untuk detail',

    'rank.title': 'Papan Peringkat',
    'rank.filterDay': 'Hari',
    'rank.filterMonth': 'Bulan',
    'rank.filterYear': 'Tahun',
    'rank.subDay': 'Top Hari Ini • Update otomatis',
    'rank.subMonth': 'Top Bulan Ini • Reset otomatis tiap awal bulan',
    'rank.subYear': 'Top Tahun Ini • Akumulasi sepanjang tahun',
    'rank.emptyTitle': 'Belum Ada Data Player',

    'latihan.title': 'Pilih Kategori Latihan',
    'latihan.subtitle': 'Pilih kartu Fisik atau IQ untuk memulai latihan',
    'latihan.fisikDesc': 'Push-up, Squat, Lari, Sit-up',
    'latihan.iqDesc': 'Belajar, membaca, coding, riset',
    'latihan.pickFisik': 'Pilih Fisik',
    'latihan.pickIq': 'Pilih IQ',
    'latihan.closeFisikDesc': 'Ketuk untuk menutup latihan Fisik',
    'latihan.closeIqDesc': 'Ketuk untuk menutup latihan IQ',
    'latihan.pickHint': 'Ketuk kartu Fisik atau IQ di atas untuk membuka pilihan latihan.',
    'latihan.fisikTitle': 'Latihan Fisik',
    'latihan.fisikSub': 'Pilih gerakan lalu pilih template level siap pakai',
    'latihan.step1Fisik': '1. Pilih Gerakan Fisik',
    'latihan.iqTitle': 'Latihan IQ',
    'latihan.iqSub': 'Belajar, membaca, coding, atau riset (10 EXP / menit)',
    'latihan.iqNameLabel': 'Nama Latihan',
    'latihan.iqNamePh': 'Contoh: Belajar Struktur Data atau Membaca Buku',
    'latihan.iqDescLabel': 'Keterangan / Target',
    'latihan.iqDescPh': 'Contoh: Selesaikan Modul 3 atau ringkas 2 bab',
    'latihan.saveFisik': 'Simpan & Mulai Latihan Fisik',
    'latihan.saveIq': 'Simpan & Mulai Latihan IQ',

    'progress.title': 'Progress Latihan',
    'progress.subtitle': 'Konversi waktu nyata menjadi EXP (1 menit = 10 EXP)',
    'progress.readyCount': '{n} latihan siap',
    'progress.addNew': 'Tambah Latihan',
    'progress.emptyTitle': 'Belum Ada Latihan Aktif',
    'progress.btnStart': 'Mulai',
    'progress.btnPause': 'Jeda',
    'progress.btnResume': 'Lanjutkan',
    'progress.btnSurrender': 'Menyerah',
    'progress.btnNextMove': 'Gerakan Berikutnya',
    'progress.btnComplete': 'Selesaikan Latihan',
    'progress.historyTitle': 'History Latihan',
    'progress.historyEmpty': 'Belum ada riwayat latihan. Selesaikan latihan di tab Progress untuk melihat history.',
    'progress.statusDone': 'Selesai',
    'progress.statusSurrender': 'Menyerah (-50% EXP)',

    'profil.identityTitle': 'Data Identitas Player',
    'profil.settingsTitle': 'Pengaturan Sistem',
    'profil.displayName': 'Nama Tampilan',
    'profil.birthYear': 'Tahun Lahir',
    'profil.saveBtn': 'Simpan Perubahan',
    'profil.deleteBtn': 'Hapus Akun',
    'profil.logoutBtn': 'Keluar (Logout)',
    'profil.guestHint': 'Belum masuk • Ketuk tombol untuk Masuk / Daftar',
    'profil.deleteConfirmTitle': 'Kamu yakin menghapus akun?',
    'profil.logoutConfirmTitle': 'Logout akun?',
    'profil.farewellTitle': 'Selamat beristirahat, wahai pejuang',
    'profil.gameOverTitle': 'GAME OVER',

    'rankLabel.Pemula': 'Pemula',
    'rankLabel.Senior': 'Senior',
    'rankLabel.Veteran': 'Veteran',
    'rankLabel.Komandan': 'Komandan',
    'rankLabel.Legenda': 'Legenda',
    'rankLabel.Unknown': 'Unknown',

    'beast.?': 'Terkunci',
    'beast.F': 'Anak Macan',
    'beast.E': 'Serigala Hutan',
    'beast.D': 'Beruang Buas',
    'beast.C': 'Macan Kumbang',
    'beast.B': 'Harimau Loreng',
    'beast.A': 'Singa Panglima',
    'beast.S': 'Naga Purba',

    'rankPerk.F': 'Anak Macan • Akses Paket Latihan Pemula',
    'rankPerk.E': 'Serigala Hutan • Medali Perunggu Emerald',
    'rankPerk.D': 'Beruang Buas • Membuka Paket Fisik Senior',
    'rankPerk.C': 'Macan Kumbang • Crest Obsidian Ungu',
    'rankPerk.B': 'Harimau Loreng • Membuka Paket Fisik Veteran',
    'rankPerk.A': 'Singa Panglima • Membuka Paket Fisik Komandan',
    'rankPerk.S': 'Emblem Legendaris Naga Purba • Aura Petir',

    'unit.h': 'j',
    'unit.m': 'm',
    'unit.s': 'd',

    'theme.dark': 'Gelap',
    'theme.light': 'Terang',
    'theme.desc.dark-slate': 'Gelap • Cyan + Indigo',
    'theme.desc.dark-emerald': 'Gelap • Hijau + Toska',
    'theme.desc.dark-sunset': 'Gelap • Mawar + Emas',
    'theme.desc.dark-aurora': 'Gelap • Ungu + Langit',
    'theme.desc.light-sky': 'Terang • Biru + Indigo',
    'theme.desc.light-warm': 'Terang • Persik + Berry',

    'rank.youSuffix': ' (Kamu)',
    'rank.periodLabelDay': 'Hari Ini',
    'rank.periodLabelMonth': 'Bulan Ini',
    'rank.periodLabelYear': 'Tahun Ini',
    'rank.emptyDesc': 'Mulai latihan pertamamu untuk tampil di puncak papan peringkat.',
    'rank.sheetHistoryTitle': 'Riwayat Latihan',
    'rank.sheetLoading': 'Memuat riwayat aktivitas...',
    'rank.sheetEmpty': 'Belum ada sesi latihan pada periode ini.',

    'stat.timeTitle': 'Rincian Total Waktu',
    'stat.timeSub': '{sec} detik latihan tervalidasi',
    'stat.expTitle': 'Rincian Total EXP',
    'stat.sessionsTitle': 'Rincian Sesi Selesai',
    'stat.sessionsSub': '{done} Tuntas • {surrender} Menyerah',
    'stat.ratioTitle': 'Rincian Rasio Fokus',
    'stat.ratioEmpty': 'Belum ada sesi — mulai latihan pertamamu',
    'stat.ratioFisik': 'Dominan: Latihan Fisik (STR)',
    'stat.ratioIq': 'Dominan: Latihan IQ (INT)',
    'stat.ratioBalanced': 'Seimbang sempurna: Fisik & IQ',
    'stat.rowStr': 'STR • Fisik',
    'stat.rowInt': 'INT • IQ',
    'stat.rowAvgDur': 'Rata-rata Durasi',
    'stat.rowAvgSess': 'Rata-rata / Sesi',
    'stat.rowAvgExp': 'Rata-rata EXP',
    'stat.rowTotalSess': 'Total Sesi',
    'stat.rowQuestFisik': 'Quest Fisik',
    'stat.rowQuestIq': 'Quest IQ',
    'stat.rowExpFisik': 'EXP Fisik',
    'stat.rowExpIq': 'EXP IQ',
    'stat.rowNextLv': 'Kurang ke LV {lv}',
    'stat.rowTargetRank': 'Target Rank {rank}',
    'stat.rowMaxRank': 'Rank Tertinggi',
    'stat.rowMaxAchieved': 'Tercapai (Legenda)',
    'stat.rowGuestTarget': 'Target Awal',
    'stat.rowGuestTargetVal': 'Login untuk mulai LVL 1',
    'stat.rowGuestStatus': 'Status Rank',
    'stat.rowMissingExp': 'Kurang {exp} EXP',
    'stat.perSession': '+{exp} EXP / sesi',

    'profil.ageDisplay': 'Usia: {age} Tahun',
    'profil.deleteDesc': 'Hapus permanen akun, profil, dan semua progres',
    'profil.deleteWarn': 'Semua data profil, riwayat latihan, dan progres EXP Anda akan dihapus permanen.',
    'profil.logoutHint': 'Sesi Anda akan diakhiri dan keluar dari aplikasi.',
    'profil.standbyText': 'Sesi telah ditutup. Kamu dapat menutup jendela aplikasi ini.',
    'profil.reopenBtn': 'Buka Kembali LevelUP',
  },

  EN: {
    'lang.title': 'Select Language',
    'lang.subtitle': 'Choose the display language for LevelUP',
    'lang.changed': 'Language changed to {name}',

    'theme.title': 'Select Color Theme',
    'theme.subtitle': 'Eye-friendly dark & light color palettes',

    'nav.rank': 'Rank',
    'nav.progress': 'Progress',
    'nav.level': 'Level',
    'nav.latihan': 'Workout',
    'nav.profil': 'Profile',

    'auth.subtitle': 'Turn Real Physical & IQ Training into EXP, Level Up, and Earn True Rank! 🔥💪',
    'auth.loginTab': 'Sign In',
    'auth.registerTab': 'Register',
    'auth.fullName': 'Full Name',
    'auth.fullNamePh': 'Example: Alex Mercer',
    'auth.username': 'Username',
    'auth.usernamePhLogin': 'Enter username',
    'auth.usernamePhReg': 'Example: alex_mercer (no spaces)',
    'auth.password': 'Password',
    'auth.passwordPh': 'Minimum 8 characters',
    'auth.passwordErr': 'Password must be at least 8 characters.',
    'auth.showPw': 'Show password',
    'auth.hidePw': 'Hide password',
    'auth.age': 'Age',
    'auth.agePh': 'Example: 22',
    'auth.submitLogin': 'Enter LevelUP',
    'auth.submitReg': 'Create New Account',
    'auth.footer': 'SYSTEM READY • PLAYER AUTHENTICATION',
    'auth.welcomeTitle': 'Welcome, {name}',
    'auth.welcomeTagLogin': 'SYSTEM • ACCESS GRANTED',
    'auth.welcomeTagReg': 'SYSTEM • PLAYER AWAKENING',
    'auth.welcomeSubLogin': 'PLAYER STATUS VERIFIED • ENTERING LEVELUP...',
    'auth.welcomeSubReg': 'NEW IDENTITY REGISTERED • ENTERING LEVELUP...',
    'auth.alertHeader': 'SYSTEM ALERT • VALIDATION ERROR',
    'auth.errFullName': 'Must be at least 2 characters.',
    'auth.errUsernameEmpty': 'Username is required.',
    'auth.errUsernameSpace': 'Username cannot contain spaces.',
    'auth.errUsernameLen': 'Username must be 3–24 characters.',
    'auth.errUsernameChars': 'Only lowercase letters, numbers, dot (.), underscore (_), or hyphen (-).',
    'auth.errUsernameTaken': 'Username is already taken. Choose a different username.',
    'auth.usernameChecking': 'Checking username availability...',
    'auth.usernameAvailable': 'Username is available',
    'auth.errPasswordLen': 'Minimum 8 characters required ({cur}/8).',
    'auth.passwordOk': 'Length requirement met ({cur}/8)',
    'auth.errAge': 'Enter a valid age between 5 and 100.',
    'auth.errInvalidCreds': 'Incorrect username or password. Please check your credentials.',
    'auth.errNotConfirmed': 'Account not confirmed. Disable "Confirm email" in Supabase.',
    'auth.errAuthGeneric': 'Authentication failed. Check your username and password.',
    'auth.errNoSupabase': 'Supabase server connection is not configured.',
    'auth.deniedTag': 'SYSTEM ALERT • SECURITY',
    'auth.deniedTitle': 'ACCESS DENIED',
    'auth.deniedSub': 'Player credentials rejected. Incorrect username or password.',
    'auth.deniedFooter': 'ACCESS VIOLATION • AUTHENTICATION FAILED',
    'auth.deniedBtn': 'Try Again',

    'cat.fisik': 'Physical',
    'cat.iq': 'IQ',
    'common.close': 'Close',
    'common.yes': 'Yes',
    'common.no': 'No',
    'common.save': 'Save Changes',
    'common.sessions': '{n} sessions',
    'common.duration': 'Duration: {dur}',

    'level.tagStart': 'Adventure Begins',
    'level.tagDaily': 'Daily Motivation',
    'level.onboardTitle': 'Start Your LevelUP Journey Now!',
    'level.onboardDesc': 'Record your first Physical or IQ session and watch your EXP, Level, and 3D Rank Medal evolve.',
    'level.onboardCta': 'Create First Workout',
    'level.dailyCta': 'Start Today’s Training',
    'level.shortCta': 'Train',
    'level.haloPrefix': 'Hello, ',
    'level.haloGreet': 'Hello, {name}! 👋',
    'level.unknown': 'Unknown',
    'level.rankUnknown': 'Rank ? (Unknown)',
    'level.expToLv': 'EXP Progress to LV ',
    'level.expGuestPrefix': 'EXP Progress • ',
    'level.dragHint': 'Drag to spin • Tap for Ranks',
    'level.statTime': 'Total Time',
    'level.statExp': 'Total EXP',
    'level.statSessions': 'Sessions',
    'level.statRatio': 'Focus Ratio',
    'level.chartTrendTitle': '7-Day EXP Trend',
    'level.chartTrendSub': '1 Minute real training = 10 EXP',
    'level.chartTrendEmpty': 'No training sessions in the last 7 days',
    'level.chartRatioTitle': 'Focus Breakdown',
    'level.chartRatioSub': 'Physical vs IQ time percentage',
    'level.chartRatioEmpty': 'No comparison data yet',
    'level.dailyExpLabel': 'Daily EXP',
    'level.rankGuideTitle': 'Rank List & EXP Requirements',
    'level.rankGuideHint': 'Tap a Rank card below to spin its 3D medal',
    'level.rankGuideStatusGuest': 'Current: Rank ? (Unknown) • LVL 0 • 0 EXP',
    'level.rankGuideStatusUser': 'Current: Rank {rank} ({label}) • LV {lv} • {exp} EXP',
    'level.rankGuideSubMystery': 'LVL 0 • 0 EXP • Sign in to unlock',
    'level.rankGuideSub': '{lvRange} • Min. {exp} EXP',
    'level.rankStatusCurrent': 'Current',
    'level.rankStatusReached': 'Reached ✓',
    'level.rankStatusLogin': 'Sign in to start',
    'level.rankStatusMissing': '{exp} needed',
    'level.statDetailHint': 'Tap card for details',

    'rank.title': 'Leaderboard',
    'rank.filterDay': 'Day',
    'rank.filterMonth': 'Month',
    'rank.filterYear': 'Year',
    'rank.subDay': 'Top Today • Auto updates',
    'rank.subMonth': 'Top This Month • Resets every month',
    'rank.subYear': 'Top This Year • Yearly total',
    'rank.emptyTitle': 'No Player Data Yet',

    'latihan.title': 'Choose Workout Category',
    'latihan.subtitle': 'Select Physical or IQ card to start training',
    'latihan.fisikDesc': 'Push-up, Squat, Run, Sit-up',
    'latihan.iqDesc': 'Study, reading, coding, research',
    'latihan.pickFisik': 'Select Physical',
    'latihan.pickIq': 'Select IQ',
    'latihan.closeFisikDesc': 'Tap to close Physical workout',
    'latihan.closeIqDesc': 'Tap to close IQ workout',
    'latihan.pickHint': 'Tap the Physical or IQ card above to open workout options.',
    'latihan.fisikTitle': 'Physical Workout',
    'latihan.fisikSub': 'Choose a movement then pick a rank template',
    'latihan.step1Fisik': '1. Choose Physical Exercise',
    'latihan.iqTitle': 'IQ Workout',
    'latihan.iqSub': 'Study, reading, coding, or research (10 EXP / min)',
    'latihan.iqNameLabel': 'Workout Title',
    'latihan.iqNamePh': 'Example: Data Structures or Reading a Book',
    'latihan.iqDescLabel': 'Notes / Target',
    'latihan.iqDescPh': 'Example: Complete Module 3 or summarize 2 chapters',
    'latihan.saveFisik': 'Save & Start Physical Workout',
    'latihan.saveIq': 'Save & Start IQ Workout',

    'progress.title': 'Workout Progress',
    'progress.subtitle': 'Convert real-time duration into EXP (1 min = 10 EXP)',
    'progress.readyCount': '{n} workouts ready',
    'progress.addNew': 'Add Workout',
    'progress.emptyTitle': 'No Active Workouts',
    'progress.btnStart': 'Start',
    'progress.btnPause': 'Pause',
    'progress.btnResume': 'Resume',
    'progress.btnSurrender': 'Give Up',
    'progress.btnNextMove': 'Next Move',
    'progress.btnComplete': 'Complete Workout',
    'progress.historyTitle': 'Workout History',
    'progress.historyEmpty': 'No workout history yet. Finish a workout in Progress to see history.',
    'progress.statusDone': 'Completed',
    'progress.statusSurrender': 'Surrendered (-50% EXP)',

    'profil.identityTitle': 'Player Identity Data',
    'profil.settingsTitle': 'System Settings',
    'profil.displayName': 'Display Name',
    'profil.birthYear': 'Birth Year',
    'profil.saveBtn': 'Save Changes',
    'profil.deleteBtn': 'Delete Account',
    'profil.logoutBtn': 'Log Out',
    'profil.guestHint': 'Not signed in • Tap to Sign In / Register',
    'profil.deleteConfirmTitle': 'Are you sure you want to delete your account?',
    'profil.logoutConfirmTitle': 'Log out of your account?',
    'profil.farewellTitle': 'Rest well, brave warrior',
    'profil.gameOverTitle': 'GAME OVER',

    'rankLabel.Pemula': 'Novice',
    'rankLabel.Senior': 'Senior',
    'rankLabel.Veteran': 'Veteran',
    'rankLabel.Komandan': 'Commander',
    'rankLabel.Legenda': 'Legend',
    'rankLabel.Unknown': 'Unknown',

    'beast.?': 'Locked',
    'beast.F': 'Tiger Cub',
    'beast.E': 'Forest Wolf',
    'beast.D': 'Grizzly Bear',
    'beast.C': 'Black Panther',
    'beast.B': 'Apex Tiger',
    'beast.A': 'War Lion Emperor',
    'beast.S': 'Mythic Dragon',

    'rankPerk.F': 'Tiger Cub • Unlocks Novice Workout Packs',
    'rankPerk.E': 'Forest Wolf • Emerald Bronze Medal',
    'rankPerk.D': 'Grizzly Bear • Unlocks Senior Workout Packs',
    'rankPerk.C': 'Black Panther • Violet Obsidian Crest',
    'rankPerk.B': 'Apex Tiger • Unlocks Veteran Workout Packs',
    'rankPerk.A': 'War Lion Emperor • Unlocks Commander Packs',
    'rankPerk.S': 'Mythic Dragon Legend • Lightning Aura',

    'unit.h': 'h',
    'unit.m': 'm',
    'unit.s': 's',

    'theme.dark': 'Dark',
    'theme.light': 'Light',
    'theme.desc.dark-slate': 'Dark • Cyan + Indigo',
    'theme.desc.dark-emerald': 'Dark • Green + Teal',
    'theme.desc.dark-sunset': 'Dark • Rose + Gold',
    'theme.desc.dark-aurora': 'Dark • Violet + Sky',
    'theme.desc.light-sky': 'Light • Blue + Indigo',
    'theme.desc.light-warm': 'Light • Peach + Berry',

    'rank.youSuffix': ' (You)',
    'rank.periodLabelDay': 'Today',
    'rank.periodLabelMonth': 'This Month',
    'rank.periodLabelYear': 'This Year',
    'rank.emptyDesc': 'Start your first workout to appear at the top of the leaderboard.',
    'rank.sheetHistoryTitle': 'Workout History',
    'rank.sheetLoading': 'Loading activity history...',
    'rank.sheetEmpty': 'No training sessions in this period yet.',

    'stat.timeTitle': 'Total Time Breakdown',
    'stat.timeSub': '{sec} seconds of validated training',
    'stat.expTitle': 'Total EXP Breakdown',
    'stat.sessionsTitle': 'Completed Sessions Breakdown',
    'stat.sessionsSub': '{done} Completed • {surrender} Surrendered',
    'stat.ratioTitle': 'Focus Ratio Breakdown',
    'stat.ratioEmpty': 'No sessions yet — start your first workout',
    'stat.ratioFisik': 'Dominant: Physical Training (STR)',
    'stat.ratioIq': 'Dominant: IQ Training (INT)',
    'stat.ratioBalanced': 'Perfect balance: Physical & IQ',
    'stat.rowStr': 'STR • Physical',
    'stat.rowInt': 'INT • IQ',
    'stat.rowAvgDur': 'Average Duration',
    'stat.rowAvgSess': 'Average / Session',
    'stat.rowAvgExp': 'Average EXP',
    'stat.rowTotalSess': 'Total Sessions',
    'stat.rowQuestFisik': 'Physical Quests',
    'stat.rowQuestIq': 'IQ Quests',
    'stat.rowExpFisik': 'Physical EXP',
    'stat.rowExpIq': 'IQ EXP',
    'stat.rowNextLv': 'Needed for LV {lv}',
    'stat.rowTargetRank': 'Target Rank {rank}',
    'stat.rowMaxRank': 'Highest Rank',
    'stat.rowMaxAchieved': 'Achieved (Legend)',
    'stat.rowGuestTarget': 'Starting Goal',
    'stat.rowGuestTargetVal': 'Sign in to start LVL 1',
    'stat.rowGuestStatus': 'Rank Status',
    'stat.rowMissingExp': '{exp} EXP needed',
    'stat.perSession': '+{exp} EXP / session',

    'profil.ageDisplay': 'Age: {age} yrs',
    'profil.deleteDesc': 'Permanently delete account, profile, and all progress',
    'profil.deleteWarn': 'All profile data, workout history, and EXP progress will be permanently deleted.',
    'profil.logoutHint': 'Your session will end and close the app.',
    'profil.standbyText': 'Session closed. You may close this window.',
    'profil.reopenBtn': 'Reopen LevelUP',
  },

  CN: {
    'lang.title': '选择语言',
    'lang.subtitle': '切换 LevelUP 应用显示语言',
    'lang.changed': '语言已切换为 {name}',

    'theme.title': '选择配色主题',
    'theme.subtitle': '护眼的深色与浅色主题配色',

    'nav.rank': '排名',
    'nav.progress': '进度',
    'nav.level': '等级',
    'nav.latihan': '训练',
    'nav.profil': '我的',

    'auth.subtitle': '将体能与智力训练化为真实经验值，升级并赢得荣耀段位！🔥💪',
    'auth.loginTab': '登录',
    'auth.registerTab': '注册',
    'auth.fullName': '姓名',
    'auth.fullNamePh': '例如：林枫',
    'auth.username': '用户名',
    'auth.usernamePhLogin': '请输入用户名',
    'auth.usernamePhReg': '例如：lin_feng（无空格）',
    'auth.password': '密码',
    'auth.passwordPh': '至少 8 位字符',
    'auth.passwordErr': '密码至少需要 8 位字符。',
    'auth.showPw': '显示密码',
    'auth.hidePw': '隐藏密码',
    'auth.age': '年龄',
    'auth.agePh': '例如：22',
    'auth.submitLogin': '进入 LevelUP',
    'auth.submitReg': '创建新账号',
    'auth.footer': 'SYSTEM READY • 玩家认证',
    'auth.welcomeTitle': '欢迎回来，{name}',
    'auth.welcomeTagLogin': '系统 • 验证通过',
    'auth.welcomeTagReg': '系统 • 玩家觉醒',
    'auth.welcomeSubLogin': '玩家状态已确认 • 正在进入 LEVELUP...',
    'auth.welcomeSubReg': '新身份已注册 • 正在进入 LEVELUP...',
    'auth.alertHeader': '系统警告 • 验证未通过',
    'auth.errFullName': '至少需要 2 个字符。',
    'auth.errUsernameEmpty': '请输入用户名。',
    'auth.errUsernameSpace': '用户名不能包含空格。',
    'auth.errUsernameLen': '用户名长度须为 3–24 位字符。',
    'auth.errUsernameChars': '仅允许小写字母、数字、点(.)、下划线(_)或连字符(-)。',
    'auth.errUsernameTaken': '该用户名已被使用，请更换其他用户名。',
    'auth.usernameChecking': '正在检查用户名是否可用...',
    'auth.usernameAvailable': '用户名可用',
    'auth.errPasswordLen': '密码至少需要 8 位字符（{cur}/8）。',
    'auth.passwordOk': '密码长度已达标（{cur}/8）',
    'auth.errAge': '请输入 5 – 100 之间的有效年龄。',
    'auth.errInvalidCreds': '用户名或密码错误，请核对您的账号信息。',
    'auth.errNotConfirmed': '账号尚未验证，请在 Supabase 中关闭 "Confirm email"。',
    'auth.errAuthGeneric': '身份验证失败，请检查用户名和密码。',
    'auth.errNoSupabase': 'Supabase 服务器连接尚未配置。',
    'auth.deniedTag': '系统警告 • 安全拦截',
    'auth.deniedTitle': '访问被拒绝',
    'auth.deniedSub': '玩家身份验证未通过，用户名或密码不正确。',
    'auth.deniedFooter': '安全拦截 • 身份认证失败',
    'auth.deniedBtn': '重试',

    'cat.fisik': '体能',
    'cat.iq': '智力',
    'common.close': '关闭',
    'common.yes': '确定',
    'common.no': '取消',
    'common.save': '保存更改',
    'common.sessions': '{n} 次训练',
    'common.duration': '时长：{dur}',

    'level.tagStart': '冒险开启',
    'level.tagDaily': '今日激励',
    'level.onboardTitle': '立即开启你的 LevelUP 之旅！',
    'level.onboardDesc': '记录你的第一次体能或智力训练，见证经验值、等级与 3D 徽章进化。',
    'level.onboardCta': '创建首次训练',
    'level.dailyCta': '开始今日训练',
    'level.shortCta': '训练',
    'level.haloPrefix': '你好，',
    'level.haloGreet': '你好，{name}！👋',
    'level.unknown': 'Unknown',
    'level.rankUnknown': '段位 ? (Unknown)',
    'level.expToLv': '距离 LV ',
    'level.expGuestPrefix': '经验进度 • ',
    'level.dragHint': '拖动旋转 • 点击查看段位',
    'level.statTime': '总时长',
    'level.statExp': '总经验',
    'level.statSessions': '完成次数',
    'level.statRatio': '专注比例',
    'level.chartTrendTitle': '近 7 天 EXP 趋势',
    'level.chartTrendSub': '1 分钟真实训练 = 10 EXP',
    'level.chartTrendEmpty': '近 7 天暂无训练记录',
    'level.chartRatioTitle': '专注对比',
    'level.chartRatioSub': '体能与智力时间占比',
    'level.chartRatioEmpty': '暂无对比数据',
    'level.dailyExpLabel': '每日 EXP',
    'level.rankGuideTitle': '段位列表与 EXP 要求',
    'level.rankGuideHint': '点击下方段位卡片预览 3D 徽章',
    'level.rankGuideStatusGuest': '当前：段位 ? (Unknown) • LVL 0 • 0 EXP',
    'level.rankGuideStatusUser': '当前：段位 {rank} ({label}) • LV {lv} • {exp} EXP',
    'level.rankGuideSubMystery': 'LVL 0 • 0 EXP • 登录后解锁',
    'level.rankGuideSub': '{lvRange} • 最低 {exp} EXP',
    'level.rankStatusCurrent': '当前段位',
    'level.rankStatusReached': '已达成 ✓',
    'level.rankStatusLogin': '登录后开启',
    'level.rankStatusMissing': '还差 {exp}',
    'level.statDetailHint': '点击查看详情',

    'rank.title': '排行榜',
    'rank.filterDay': '日',
    'rank.filterMonth': '月',
    'rank.filterYear': '年',
    'rank.subDay': '今日榜单 • 自动刷新',
    'rank.subMonth': '本月榜单 • 每月初自动重置',
    'rank.subYear': '年度榜单 • 全年累计',
    'rank.emptyTitle': '暂无玩家数据',

    'latihan.title': '选择训练类别',
    'latihan.subtitle': '点击体能或智力卡片开始训练',
    'latihan.fisikDesc': '俯卧撑、深蹲、跑步、仰卧起坐',
    'latihan.iqDesc': '学习、阅读、编程、研究',
    'latihan.pickFisik': '选择体能',
    'latihan.pickIq': '选择智力',
    'latihan.closeFisikDesc': '点击收起体能训练',
    'latihan.closeIqDesc': '点击收起智力训练',
    'latihan.pickHint': '点击上方体能或智力卡片展开训练选项。',
    'latihan.fisikTitle': '体能训练',
    'latihan.fisikSub': '选择动作并挑选对应段位模板',
    'latihan.step1Fisik': '1. 选择体能动作',
    'latihan.iqTitle': '智力训练',
    'latihan.iqSub': '学习、阅读、编程或研究（10 EXP / 分钟）',
    'latihan.iqNameLabel': '训练名称',
    'latihan.iqNamePh': '例如：学习数据结构或阅读书籍',
    'latihan.iqDescLabel': '备注 / 目标',
    'latihan.iqDescPh': '例如：完成第 3 模块或总结 2 章',
    'latihan.saveFisik': '保存并开始体能训练',
    'latihan.saveIq': '保存并开始智力训练',

    'progress.title': '训练进度',
    'progress.subtitle': '实时时长换算为经验值（1 分钟 = 10 EXP）',
    'progress.readyCount': '{n} 个训练就绪',
    'progress.addNew': '添加训练',
    'progress.emptyTitle': '暂无进行中的训练',
    'progress.btnStart': '开始',
    'progress.btnPause': '暂停',
    'progress.btnResume': '继续',
    'progress.btnSurrender': '放弃',
    'progress.btnNextMove': '下一个动作',
    'progress.btnComplete': '完成训练',
    'progress.historyTitle': '训练记录',
    'progress.historyEmpty': '暂无训练记录。在进度页完成训练即可查看。',
    'progress.statusDone': '已完成',
    'progress.statusSurrender': '已放弃 (-50% EXP)',

    'profil.identityTitle': '玩家身份信息',
    'profil.settingsTitle': '系统设置',
    'profil.displayName': '显示名称',
    'profil.birthYear': '出生年份',
    'profil.saveBtn': '保存更改',
    'profil.deleteBtn': '删除账号',
    'profil.logoutBtn': '退出登录',
    'profil.guestHint': '未登录 • 点击登录 / 注册',
    'profil.deleteConfirmTitle': '确定要删除账号吗？',
    'profil.logoutConfirmTitle': '确定要退出登录吗？',
    'profil.farewellTitle': '好好休息吧，勇敢的战士',
    'profil.gameOverTitle': 'GAME OVER',

    'rankLabel.Pemula': '新手',
    'rankLabel.Senior': '资深',
    'rankLabel.Veteran': '老兵',
    'rankLabel.Komandan': '指挥官',
    'rankLabel.Legenda': '传说',
    'rankLabel.Unknown': 'Unknown',

    'beast.?': '未解锁',
    'beast.F': '幼虎',
    'beast.E': '森林狼',
    'beast.D': '狂暴灰熊',
    'beast.C': '黑豹',
    'beast.B': '斑纹猛虎',
    'beast.A': '狮王统帅',
    'beast.S': '上古巨龙',

    'rankPerk.F': '幼虎 • 解锁新手训练套餐',
    'rankPerk.E': '森林狼 • 翡翠青铜徽章',
    'rankPerk.D': '狂暴灰熊 • 解锁资深体能套餐',
    'rankPerk.C': '黑豹 • 紫晶黑曜石纹章',
    'rankPerk.B': '斑纹猛虎 • 解锁老兵体能套餐',
    'rankPerk.A': '狮王统帅 • 解锁指挥官套餐',
    'rankPerk.S': '传说上古巨龙徽章 • 雷电光环',

    'unit.h': '时',
    'unit.m': '分',
    'unit.s': '秒',

    'theme.dark': '深色',
    'theme.light': '浅色',
    'theme.desc.dark-slate': '深色 • 青蓝 + 靛紫',
    'theme.desc.dark-emerald': '深色 • 翠绿 + 青绿',
    'theme.desc.dark-sunset': '深色 • 玫瑰 + 流金',
    'theme.desc.dark-aurora': '深色 • 极光紫 + 天蓝',
    'theme.desc.light-sky': '浅色 • 晴蓝 + 靛紫',
    'theme.desc.light-warm': '浅色 • 蜜桃 + 浆果',

    'rank.youSuffix': ' (你)',
    'rank.periodLabelDay': '今日',
    'rank.periodLabelMonth': '本月',
    'rank.periodLabelYear': '今年',
    'rank.emptyDesc': '开始你的首次训练，登上排行榜之巅。',
    'rank.sheetHistoryTitle': '训练记录',
    'rank.sheetLoading': '正在加载训练记录...',
    'rank.sheetEmpty': '该周期暂无训练记录。',

    'stat.timeTitle': '总时长明细',
    'stat.timeSub': '已验证训练 {sec} 秒',
    'stat.expTitle': '总经验明细',
    'stat.sessionsTitle': '完成次数明细',
    'stat.sessionsSub': '已完成 {done} 次 • 放弃 {surrender} 次',
    'stat.ratioTitle': '专注比例明细',
    'stat.ratioEmpty': '暂无记录 — 开始你的第一次训练',
    'stat.ratioFisik': '主导：体能训练 (STR)',
    'stat.ratioIq': '主导：智力训练 (INT)',
    'stat.ratioBalanced': '完美平衡：体能与智力',
    'stat.rowStr': 'STR • 体能',
    'stat.rowInt': 'INT • 智力',
    'stat.rowAvgDur': '平均时长',
    'stat.rowAvgSess': '每次平均',
    'stat.rowAvgExp': '平均经验',
    'stat.rowTotalSess': '总训练次数',
    'stat.rowQuestFisik': '体能任务',
    'stat.rowQuestIq': '智力任务',
    'stat.rowExpFisik': '体能经验',
    'stat.rowExpIq': '智力经验',
    'stat.rowNextLv': '距 LV {lv} 还差',
    'stat.rowTargetRank': '目标段位 {rank}',
    'stat.rowMaxRank': '最高段位',
    'stat.rowMaxAchieved': '已达成（传说）',
    'stat.rowGuestTarget': '初始目标',
    'stat.rowGuestTargetVal': '登录开启 LVL 1',
    'stat.rowGuestStatus': '段位状态',
    'stat.rowMissingExp': '还差 {exp} EXP',
    'stat.perSession': '+{exp} EXP / 次',

    'profil.ageDisplay': '年龄：{age} 岁',
    'profil.deleteDesc': '永久删除账号、资料与全部进度',
    'profil.deleteWarn': '所有个人资料、训练记录和经验进度将被永久删除。',
    'profil.logoutHint': '将结束当前会话并退出应用。',
    'profil.standbyText': '会话已关闭，你可以关闭此窗口。',
    'profil.reopenBtn': '重新打开 LevelUP',
  },

  JP: {
    'lang.title': '言語を選択',
    'lang.subtitle': 'LevelUP の表示言語を切り替えます',
    'lang.changed': '言語を {name} に変更しました',

    'theme.title': 'カラーテーマ選択',
    'theme.subtitle': '目に優しいダーク＆ライトテーマ',

    'nav.rank': 'ランク',
    'nav.progress': '進行',
    'nav.level': 'レベル',
    'nav.latihan': 'トレ',
    'nav.profil': 'プロフ',

    'auth.subtitle': '運動と知力トレをEXPに変え、レベルアップして真のランクを掴め！🔥💪',
    'auth.loginTab': 'ログイン',
    'auth.registerTab': '新規登録',
    'auth.fullName': '氏名',
    'auth.fullNamePh': '例：佐藤 蓮',
    'auth.username': 'ユーザー名',
    'auth.usernamePhLogin': 'ユーザー名を入力',
    'auth.usernamePhReg': '例：ren_sato（空白なし）',
    'auth.password': 'パスワード',
    'auth.passwordPh': '8文字以上',
    'auth.passwordErr': 'パスワードは8文字以上で入力してください。',
    'auth.showPw': 'パスワードを表示',
    'auth.hidePw': 'パスワードを隠す',
    'auth.age': '年齢',
    'auth.agePh': '例：22',
    'auth.submitLogin': 'LevelUP に入る',
    'auth.submitReg': 'アカウント作成',
    'auth.footer': 'SYSTEM READY • プレイヤー認証',
    'auth.welcomeTitle': 'ようこそ、{name}',
    'auth.welcomeTagLogin': 'SYSTEM • アクセス許可',
    'auth.welcomeTagReg': 'SYSTEM • プレイヤー覚醒',
    'auth.welcomeSubLogin': 'ステータス確認完了 • LEVELUP へ接続中...',
    'auth.welcomeSubReg': '新規ID登録完了 • LEVELUP へ接続中...',
    'auth.alertHeader': 'システム警告 • 入力エラー',
    'auth.errFullName': '2文字以上で入力してください。',
    'auth.errUsernameEmpty': 'ユーザー名を入力してください。',
    'auth.errUsernameSpace': 'ユーザー名にスペースは使用できません。',
    'auth.errUsernameLen': 'ユーザー名は3〜24文字で入力してください。',
    'auth.errUsernameChars': '英小文字・数字・ドット(.)・アンダースコア(_)・ハイフン(-)のみ使用できます。',
    'auth.errUsernameTaken': 'このユーザー名は既に使用されています。別の名前を入力してください。',
    'auth.usernameChecking': 'ユーザー名の空き状況を確認中...',
    'auth.usernameAvailable': 'このユーザー名は使用可能です',
    'auth.errPasswordLen': '8文字以上が必要です（{cur}/8）。',
    'auth.passwordOk': '文字数条件を満たしています（{cur}/8）',
    'auth.errAge': '5〜100歳の有効な年齢を入力してください。',
    'auth.errInvalidCreds': 'ユーザー名またはパスワードが正しくありません。',
    'auth.errNotConfirmed': 'アカウント未認証です。Supabaseで「Confirm email」を無効にしてください。',
    'auth.errAuthGeneric': '認証に失敗しました。ユーザー名とパスワードを確認してください。',
    'auth.errNoSupabase': 'Supabase サーバー接続が設定されていません。',
    'auth.deniedTag': 'システム警告 • セキュリティ',
    'auth.deniedTitle': 'アクセス拒否',
    'auth.deniedSub': 'プレイヤー認証に失敗しました。ユーザー名またはパスワードが誤っています。',
    'auth.deniedFooter': 'セキュリティ警告 • 認証エラー',
    'auth.deniedBtn': '再試行',

    'cat.fisik': 'フィジカル',
    'cat.iq': 'IQ',
    'common.close': '閉じる',
    'common.yes': 'はい',
    'common.no': 'いいえ',
    'common.save': '変更を保存',
    'common.sessions': '{n} 回',
    'common.duration': '時間：{dur}',

    'level.tagStart': '冒険の始まり',
    'level.tagDaily': '今日のモチベ',
    'level.onboardTitle': '今すぐ LevelUP を始めよう！',
    'level.onboardDesc': '最初の運動・IQセッションを記録して、EXP・レベル・3Dメダルを成長させよう。',
    'level.onboardCta': '最初のトレを作成',
    'level.dailyCta': '今日のトレを開始',
    'level.shortCta': 'トレ',
    'level.haloPrefix': 'こんにちは、',
    'level.haloGreet': 'こんにちは、{name}！👋',
    'level.unknown': 'Unknown',
    'level.rankUnknown': 'ランク ? (Unknown)',
    'level.expToLv': '次のLVまでのEXP ',
    'level.expGuestPrefix': 'EXP進行 • ',
    'level.dragHint': 'ドラッグで回転 • タップで一覧',
    'level.statTime': '合計時間',
    'level.statExp': '合計EXP',
    'level.statSessions': '完了回数',
    'level.statRatio': '集中比率',
    'level.chartTrendTitle': '過去7日間のEXP推移',
    'level.chartTrendSub': '実時間1分 = 10 EXP',
    'level.chartTrendEmpty': '過去7日間の記録がありません',
    'level.chartRatioTitle': '集中バランス',
    'level.chartRatioSub': 'フィジカル vs IQ 時間比率',
    'level.chartRatioEmpty': '比較データがありません',
    'level.dailyExpLabel': '日別 EXP',
    'level.rankGuideTitle': 'ランク一覧と必要EXP',
    'level.rankGuideHint': 'カードをタップして3Dメダルを回転プレビュー',
    'level.rankGuideStatusGuest': '現在：ランク ? (Unknown) • LVL 0 • 0 EXP',
    'level.rankGuideStatusUser': '現在：ランク {rank} ({label}) • LV {lv} • {exp} EXP',
    'level.rankGuideSubMystery': 'LVL 0 • 0 EXP • ログインで解放',
    'level.rankGuideSub': '{lvRange} • 必要 {exp} EXP',
    'level.rankStatusCurrent': '現在',
    'level.rankStatusReached': '達成 ✓',
    'level.rankStatusLogin': 'ログインで開始',
    'level.rankStatusMissing': 'あと {exp}',
    'level.statDetailHint': 'タップで詳細',

    'rank.title': 'ランキング',
    'rank.filterDay': '日',
    'rank.filterMonth': '月',
    'rank.filterYear': '年',
    'rank.subDay': '今日のトップ • 自動更新',
    'rank.subMonth': '今月のトップ • 毎月リセット',
    'rank.subYear': '今年のトップ • 年間累計',
    'rank.emptyTitle': 'プレイヤーデータなし',

    'latihan.title': 'トレーニング選択',
    'latihan.subtitle': 'フィジカルまたはIQカードを選択してください',
    'latihan.fisikDesc': '腕立て・スクワット・ラン・腹筋',
    'latihan.iqDesc': '学習・読書・開発・リサーチ',
    'latihan.pickFisik': 'フィジカル選択',
    'latihan.pickIq': 'IQ選択',
    'latihan.closeFisikDesc': 'タップしてフィジカルを閉じる',
    'latihan.closeIqDesc': 'タップしてIQを閉じる',
    'latihan.pickHint': '上のカードをタップしてメニューを開いてください。',
    'latihan.fisikTitle': 'フィジカルトレ',
    'latihan.fisikSub': '種目とランクテンプレートを選択',
    'latihan.step1Fisik': '1. 種目を選択',
    'latihan.iqTitle': 'IQトレーニング',
    'latihan.iqSub': '学習・読書・開発（10 EXP / 分）',
    'latihan.iqNameLabel': 'トレーニング名',
    'latihan.iqNamePh': '例：アルゴリズム学習・読書',
    'latihan.iqDescLabel': 'メモ / 目標',
    'latihan.iqDescPh': '例：第3章を完了する',
    'latihan.saveFisik': '保存してフィジカル開始',
    'latihan.saveIq': '保存してIQ開始',

    'progress.title': '進行中トレーニング',
    'progress.subtitle': '実時間をEXPに変換（1分 = 10 EXP）',
    'progress.readyCount': '{n} 件準備完了',
    'progress.addNew': '追加',
    'progress.emptyTitle': '進行中のトレがありません',
    'progress.btnStart': '開始',
    'progress.btnPause': '一時停止',
    'progress.btnResume': '再開',
    'progress.btnSurrender': 'ギブアップ',
    'progress.btnNextMove': '次の種目',
    'progress.btnComplete': 'トレーニング完了',
    'progress.historyTitle': 'トレーニング履歴',
    'progress.historyEmpty': '履歴がありません。トレーニングを完了すると表示されます。',
    'progress.statusDone': '完了',
    'progress.statusSurrender': 'ギブアップ (-50% EXP)',

    'profil.identityTitle': 'プレイヤー情報',
    'profil.settingsTitle': 'システム設定',
    'profil.displayName': '表示名',
    'profil.birthYear': '生まれ年',
    'profil.saveBtn': '変更を保存',
    'profil.deleteBtn': 'アカウント削除',
    'profil.logoutBtn': 'ログアウト',
    'profil.guestHint': '未ログイン • タップしてログイン / 登録',
    'profil.deleteConfirmTitle': '本当にアカウントを削除しますか？',
    'profil.logoutConfirmTitle': 'ログアウトしますか？',
    'profil.farewellTitle': 'ゆっくり休め、勇敢な戦士よ',
    'profil.gameOverTitle': 'GAME OVER',

    'rankLabel.Pemula': '初心者',
    'rankLabel.Senior': '上級',
    'rankLabel.Veteran': 'ベテラン',
    'rankLabel.Komandan': '司令官',
    'rankLabel.Legenda': 'レジェンド',
    'rankLabel.Unknown': 'Unknown',

    'beast.?': '未解放',
    'beast.F': '子虎',
    'beast.E': '森の狼',
    'beast.D': '暴れ熊',
    'beast.C': '黒豹',
    'beast.B': '猛虎',
    'beast.A': '獅子将軍',
    'beast.S': '古龍',

    'rankPerk.F': '子虎 • 初心者ワークアウト解放',
    'rankPerk.E': '森の狼 • エメラルド青銅メダル',
    'rankPerk.D': '暴れ熊 • 上級ワークアウト解放',
    'rankPerk.C': '黒豹 • 紫晶オブシディアン紋章',
    'rankPerk.B': '猛虎 • ベテランワークアウト解放',
    'rankPerk.A': '獅子将軍 • 司令官パック解放',
    'rankPerk.S': '伝説の古龍エンブレム • 雷電オーラ',

    'unit.h': '時間',
    'unit.m': '分',
    'unit.s': '秒',

    'theme.dark': 'ダーク',
    'theme.light': 'ライト',
    'theme.desc.dark-slate': 'ダーク • シアン + インディゴ',
    'theme.desc.dark-emerald': 'ダーク • グリーン + ティール',
    'theme.desc.dark-sunset': 'ダーク • ローズ + ゴールド',
    'theme.desc.dark-aurora': 'ダーク • バイオレット + スカイ',
    'theme.desc.light-sky': 'ライト • ブルー + インディゴ',
    'theme.desc.light-warm': 'ライト • ピーチ + ベリー',

    'rank.youSuffix': ' (あなた)',
    'rank.periodLabelDay': '今日',
    'rank.periodLabelMonth': '今月',
    'rank.periodLabelYear': '今年',
    'rank.emptyDesc': '最初のトレーニングを始めてランキングに載ろう。',
    'rank.sheetHistoryTitle': 'トレーニング履歴',
    'rank.sheetLoading': '履歴を読み込み中...',
    'rank.sheetEmpty': 'この期間の記録はまだありません。',

    'stat.timeTitle': '合計時間の内訳',
    'stat.timeSub': '有効トレーニング {sec} 秒',
    'stat.expTitle': '合計EXPの内訳',
    'stat.sessionsTitle': '完了回数の内訳',
    'stat.sessionsSub': '完了 {done} 回 • ギブアップ {surrender} 回',
    'stat.ratioTitle': '集中比率の内訳',
    'stat.ratioEmpty': '記録なし — 最初のトレーニングを始めよう',
    'stat.ratioFisik': '優勢：フィジカル (STR)',
    'stat.ratioIq': '優勢：IQトレ (INT)',
    'stat.ratioBalanced': '完璧なバランス：フィジカル & IQ',
    'stat.rowStr': 'STR • フィジカル',
    'stat.rowInt': 'INT • IQ',
    'stat.rowAvgDur': '平均時間',
    'stat.rowAvgSess': '1回あたり平均',
    'stat.rowAvgExp': '平均EXP',
    'stat.rowTotalSess': '総セッション数',
    'stat.rowQuestFisik': 'フィジカル任務',
    'stat.rowQuestIq': 'IQ任務',
    'stat.rowExpFisik': 'フィジカルEXP',
    'stat.rowExpIq': 'IQ EXP',
    'stat.rowNextLv': 'LV {lv} まで残り',
    'stat.rowTargetRank': '目標ランク {rank}',
    'stat.rowMaxRank': '最高ランク',
    'stat.rowMaxAchieved': '達成済み（レジェンド）',
    'stat.rowGuestTarget': '最初の目標',
    'stat.rowGuestTargetVal': 'ログインして LVL 1 開始',
    'stat.rowGuestStatus': 'ランク状態',
    'stat.rowMissingExp': 'あと {exp} EXP',
    'stat.perSession': '+{exp} EXP / 回',

    'profil.ageDisplay': '年齢：{age} 歳',
    'profil.deleteDesc': 'アカウント・プロフィール・全進捗を完全削除',
    'profil.deleteWarn': 'プロフィール、履歴、EXP進捗がすべて完全に削除されます。',
    'profil.logoutHint': 'セッションを終了してアプリを閉じます。',
    'profil.standbyText': 'セッションを終了しました。このウィンドウを閉じることができます。',
    'profil.reopenBtn': 'LevelUP を開き直す',
  },
};

export function normalizeLangCode(raw) {
  const code = String(raw || '').trim().toUpperCase();
  return LANG_MAP.has(code) ? code : null;
}

/** Mendeteksi bahasa default dari pengaturan handphone/browser */
export function detectDeviceLanguage() {
  const list = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language || ''];

  for (const tag of list) {
    const low = String(tag || '').toLowerCase();
    if (low.startsWith('id') || low.startsWith('in')) return 'ID';
    if (low.startsWith('zh')) return 'CN';
    if (low.startsWith('ja')) return 'JP';
    if (low.startsWith('en')) return 'EN';
  }
  return 'EN';
}

export function getCurrentLanguage() {
  return currentLang;
}

export function getCurrentLanguageMeta() {
  return LANG_MAP.get(currentLang) || SUPPORTED_LANGUAGES[0];
}

export function getCurrentLocale() {
  return getCurrentLanguageMeta().locale;
}

/** Konfigurasi zona waktu & format jam (ID: WIB, EN: AM/PM lokal, CN: CST, JP: JST) */
export function getCurrentTimeConfig() {
  const meta = getCurrentLanguageMeta();
  return {
    code: meta.code,
    locale: meta.locale,
    timeZone: meta.timeZone || null,
    hour12: Boolean(meta.hour12),
    tzLabel: meta.tzLabel || '',
  };
}

export function t(key, params = null) {
  const table = DICT[currentLang] || DICT.ID;
  let str = table[key] ?? DICT.ID[key] ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function translateRankLabel(label) {
  return t(`rankLabel.${label}`, null) || label;
}

export function translateRankBeast(rankCode, fallback = '') {
  const key = `beast.${String(rankCode || '').toUpperCase()}`;
  const res = t(key);
  return res === key ? fallback : res;
}

/** Menerapkan terjemahan statis ke semua elemen [data-i18n] & [data-i18n-placeholder] */
export function applyStaticTranslations() {
  const meta = getCurrentLanguageMeta();
  document.documentElement.lang = meta.htmlLang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (!key) return;
    el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (!key) return;
    el.setAttribute('placeholder', t(key));
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    if (!key) return;
    el.setAttribute('aria-label', t(key));
  });

  const langCodeEl = document.getElementById('headerLangCode');
  if (langCodeEl) langCodeEl.textContent = meta.code;
}

export function initLanguage() {
  try {
    const saved = normalizeLangCode(localStorage.getItem(LANG_STORAGE_KEY));
    currentLang = saved || detectDeviceLanguage();
  } catch {
    currentLang = detectDeviceLanguage();
  }
  applyStaticTranslations();
  return currentLang;
}

export function setLanguage(code, { persist = true } = {}) {
  const valid = normalizeLangCode(code) || 'ID';
  currentLang = valid;
  if (persist) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, valid);
    } catch {
      // Abaikan jika storage diblokir
    }
  }
  applyStaticTranslations();
  return currentLang;
}

// ============================================================================
// Localized Daily Motivation & Slogan Pools (EN, CN, JP; ID uses state.js)
// ============================================================================
const MOTIVATION_POOLS = {
  EN: [
    { motivation: 'You already have everything needed to start today’s session. Take a deep breath and execute.', slogan: 'Starting is half the victory.' },
    { motivation: 'Remember, every Commander started at Rank F. Consistency is the only separator.', slogan: 'Every legend starts at Level 1.' },
    { motivation: 'Do not compare your day one with someone else’s day one hundred. Own your own progress.', slogan: 'Speed matters less than moving forward.' },
    { motivation: 'One focused session without distractions beats hours spent drifting.', slogan: 'Calm the mind, lock the target, execute.' },
    { motivation: 'Today may feel busy, yet there is always room for one step of growth.', slogan: 'Make time to evolve, not excuses to delay.' },
    { motivation: 'Every workout you finish proves you can keep a promise to yourself.', slogan: 'A promise to yourself is the strongest contract.' },
    { motivation: 'Channel your curiosity and discipline into fuel throughout the day.', slogan: 'Keep learning, keep moving, keep leveling up.' },
    { motivation: 'Conquer today’s quest with steady energy. Your future self will thank you.', slogan: 'Today belongs to those who act now.' },
    { motivation: 'Small gains stacked daily turn into unstoppable power over time.', slogan: '1% stronger every single day.' },
    { motivation: 'Physical strength sharpens the mind, and sharp intellect elevates your life.', slogan: 'Forge both body and mind.' },
    { motivation: 'Discipline bridges who you are today with the Legend you are becoming.', slogan: 'Motivation sparks the fire; discipline keeps it burning.' },
    { motivation: 'Even a short ten-minute session beats zero. Momentum builds strength.', slogan: 'Never break the chain.' },
    { motivation: 'Rest when needed, never quit when challenged.', slogan: 'Rise stronger after every set.' },
    { motivation: 'Your daily habits quietly build your next rank.', slogan: 'Real grind produces real EXP.' },
    { motivation: 'Step into the arena today and claim your progress.', slogan: 'Act today, rank up tomorrow.' },
  ],
  CN: [
    { motivation: '你已经拥有开始今天训练的一切条件。深呼吸，立刻行动吧。', slogan: '勇敢开始，就是成功的一半。' },
    { motivation: '记住，每一位指挥官都曾是 F 级。拉开差距的唯有坚持。', slogan: '所有传奇，都始于 Level 1。' },
    { motivation: '不要用自己的第一步去比较别人的第一百步，专注自己的成长。', slogan: '只要方向向前，快慢都算数。' },
    { motivation: '一次全神贯注的训练，胜过数小时漫无目的的努力。', slogan: '静心、锁定目标、全力执行。' },
    { motivation: '即使今天再忙，也总能挤出一步自我提升的时间。', slogan: '为成长留出时间，不为拖延找借口。' },
    { motivation: '每一次完成的训练，都是你兑现自我承诺的证明。', slogan: '对自己的承诺是最重要的契约。' },
    { motivation: '用好奇心和自律点燃今天的能量。', slogan: '持续学习，持续行动，持续 LevelUP。' },
    { motivation: '带着积极能量完成今日任务，未来的你一定会感谢现在。', slogan: '今天属于立刻行动的人。' },
    { motivation: '每天一点点的积累，终将汇聚成不可阻挡的力量。', slogan: '每天变强 1%。' },
    { motivation: '强健体魄锐化思维，强大心智重塑人生。', slogan: '体能与智力同步淬炼。' },
    { motivation: '自律是连接现在的你与传奇段位之间的桥梁。', slogan: '动力点燃火焰，自律守护燃烧。' },
    { motivation: '哪怕只是十分钟的训练，也远胜于零。', slogan: '保持节奏，永不断档。' },
    { motivation: '累了可以休息，但绝不要在挑战面前放弃。', slogan: '每一组训练都让你更强大。' },
    { motivation: '你的日常习惯正在悄悄塑造你的下一个段位。', slogan: '真实汗水，换来真实 EXP。' },
    { motivation: '现在就踏上训练场，赢取属于你的成长。', slogan: '今天行动，明天升段。' },
  ],
  JP: [
    { motivation: '今日のトレーニングを始める準備はもう整っている。深呼吸して踏み出そう。', slogan: '始める勇気が勝利の半分。' },
    { motivation: 'すべての司令官も最初はFランクだった。差を生むのは継続だけ。', slogan: 'すべての伝説は Level 1 から始まる。' },
    { motivation: '他人の100歩目と自分の1歩目を比べず、自分の成長に集中しよう。', slogan: '前に進んでいるなら速度は関係ない。' },
    { motivation: '集中した1回のトレは、だらだら過ごした数時間に勝る。', slogan: '心を整え、目標を定め、実行せよ。' },
    { motivation: '忙しい日でも、自分を磨く一歩の時間だけは必ず作れる。', slogan: '言い訳ではなく、成長の時間を作ろう。' },
    { motivation: 'やり切った一回一回が、自分との約束を守った証になる。', slogan: '自分への約束が一番大切な契約。' },
    { motivation: '好奇心と規律を今日の原動力にしよう。', slogan: '学び続け、動き続け、LevelUP し続けよう。' },
    { motivation: '前向きなエネルギーで今日のクエストを制覇しよう。未来の自分が感謝する。', slogan: '今日を掴むのは今動く人。' },
    { motivation: '毎日の小さな積み重ねが、やがて止められない力になる。', slogan: '昨日より 1% 強く。' },
    { motivation: '鍛えた体が思考を研ぎ澄まし、知性が人生を引き上げる。', slogan: 'フィジカルと知力を同時に鍛えよ。' },
    { motivation: '規律こそ、今の自分と伝説ランクを結ぶ架け橋。', slogan: '意欲が火をつけ、規律が燃やし続ける。' },
    { motivation: 'たとえ10分のトレでも、ゼロよりはるかに価値がある。', slogan: '連続記録を絶対に途切れさせない。' },
    { motivation: '必要な時は休んでいい。ただし挑戦から逃げるな。', slogan: 'セットのたびに強くなれ。' },
    { motivation: '毎日の習慣が静かに次のランクを築いていく。', slogan: '本物の努力が本物のEXPを生む。' },
    { motivation: 'さあ今すぐステージへ。自分の成長を手に入れよう。', slogan: '今日動き、明日ランクアップ。' },
  ],
};

function hashSeedStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Menghasilkan motivasi & slogan harian sesuai bahasa aktif */
export function getLocalizedDailyMotivation(now = new Date(), userSeed = '', idFallbackFn = null) {
  if (currentLang === 'ID' && typeof idFallbackFn === 'function') {
    return idFallbackFn(now, userSeed);
  }
  const pool = MOTIVATION_POOLS[currentLang];
  if (!pool || pool.length === 0) {
    return typeof idFallbackFn === 'function'
      ? idFallbackFn(now, userSeed)
      : { dateStr: '', motivation: '', slogan: '' };
  }
  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth();
  const d = wib.getUTCDate();
  const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dayNumber = Math.floor(Date.UTC(y, m, d) / 86400000);
  const offset = hashSeedStr(String(userSeed || 'levelup')) % pool.length;
  const idx = (((dayNumber * 7 + offset) % pool.length) + pool.length) % pool.length;
  const picked = pool[idx];
  return {
    dateStr,
    motivation: picked.motivation,
    slogan: picked.slogan,
  };
}
