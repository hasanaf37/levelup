// ============================================================================
// LevelUP - Real-Time Indonesian Date & Digital Clock
// Menggunakan Intl.DateTimeFormat('id-ID')
// ============================================================================

let clockTimerId = null;

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

const timeFormatter = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: 'Asia/Jakarta',
});

/**
 * Memulai jam digital real-time pada header aplikasi.
 * @param {HTMLElement|null} dateEl Elemen tanggal lengkap
 * @param {HTMLElement|null} timeEl Elemen jam HH:MM:SS WIB
 */
export function initClock(dateEl, timeEl) {
  if (!dateEl || !timeEl) return;

  const update = () => {
    const now = new Date();
    dateEl.textContent = dateFormatter.format(now);
    const formattedTime = timeFormatter.format(now).replaceAll('.', ':');
    timeEl.textContent = `${formattedTime} WIB`;
  };

  update();
  if (clockTimerId !== null) clearInterval(clockTimerId);
  clockTimerId = setInterval(update, 1000);
}

/** Menghentikan interval jam jika diperlukan */
export function stopClock() {
  if (clockTimerId !== null) {
    clearInterval(clockTimerId);
    clockTimerId = null;
  }
}
