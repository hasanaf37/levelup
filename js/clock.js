// ============================================================================
// LevelUP - Real-Time Localized Date & Digital Clock
// ID: WIB (24j) • EN: AM/PM (lokal) • CN: CST (UTC+8) • JP: JST (UTC+9)
// ============================================================================

let clockTimerId = null;
let currentConfig = {
  locale: 'id-ID',
  timeZone: 'Asia/Jakarta',
  hour12: false,
  tzLabel: 'WIB',
};
let activeDateEl = null;
let activeTimeEl = null;
let dateFormatter = null;
let timeFormatter = null;

function normalizeConfig(configOrLocale) {
  if (typeof configOrLocale === 'string') {
    const loc = configOrLocale || 'id-ID';
    if (loc.startsWith('en')) return { locale: loc, timeZone: null, hour12: true, tzLabel: '' };
    if (loc.startsWith('zh')) return { locale: loc, timeZone: 'Asia/Shanghai', hour12: false, tzLabel: 'CST' };
    if (loc.startsWith('ja')) return { locale: loc, timeZone: 'Asia/Tokyo', hour12: false, tzLabel: 'JST' };
    return { locale: loc, timeZone: 'Asia/Jakarta', hour12: false, tzLabel: 'WIB' };
  }
  return {
    locale: configOrLocale?.locale || 'id-ID',
    timeZone: configOrLocale?.timeZone || null,
    hour12: Boolean(configOrLocale?.hour12),
    tzLabel: configOrLocale?.tzLabel || '',
  };
}

function rebuildFormatters(configOrLocale = currentConfig) {
  currentConfig = normalizeConfig(configOrLocale);
  const dateOpts = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  };
  const timeOpts = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: currentConfig.hour12,
  };
  if (currentConfig.timeZone) {
    dateOpts.timeZone = currentConfig.timeZone;
    timeOpts.timeZone = currentConfig.timeZone;
  }
  dateFormatter = new Intl.DateTimeFormat(currentConfig.locale, dateOpts);
  timeFormatter = new Intl.DateTimeFormat(currentConfig.locale, timeOpts);
}

rebuildFormatters(currentConfig);

function renderClockNow() {
  if (!activeDateEl || !activeTimeEl || !dateFormatter || !timeFormatter) return;
  const now = new Date();
  activeDateEl.textContent = dateFormatter.format(now);
  let formattedTime = timeFormatter.format(now);
  if (!currentConfig.hour12) {
    formattedTime = formattedTime.replaceAll('.', ':');
  }
  activeTimeEl.textContent = currentConfig.tzLabel
    ? `${formattedTime} ${currentConfig.tzLabel}`
    : formattedTime;
}

/** Mengubah format tanggal & zona waktu header sesuai bahasa aktif */
export function setClockLocale(configOrLocale) {
  rebuildFormatters(configOrLocale);
  renderClockNow();
}

/**
 * Memulai jam digital real-time pada header aplikasi.
 * @param {HTMLElement|null} dateEl Elemen tanggal lengkap
 * @param {HTMLElement|null} timeEl Elemen jam terlokalisasi
 * @param {object|string} configOrLocale Konfigurasi waktu dari getCurrentTimeConfig()
 */
export function initClock(dateEl, timeEl, configOrLocale = currentConfig) {
  if (!dateEl || !timeEl) return;
  activeDateEl = dateEl;
  activeTimeEl = timeEl;
  rebuildFormatters(configOrLocale);
  renderClockNow();
  if (clockTimerId !== null) clearInterval(clockTimerId);
  clockTimerId = setInterval(renderClockNow, 1000);
}

/** Menghentikan interval jam jika diperlukan */
export function stopClock() {
  if (clockTimerId !== null) {
    clearInterval(clockTimerId);
    clockTimerId = null;
  }
}
