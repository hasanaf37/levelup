// ============================================================================
// LevelUP - Drift-Free Real-Time Timer + Anti-Cheat App Exit Detection
// Menggunakan selisih Date.now() agar akurat dan Page Visibility API + blur.
// ============================================================================

import { calcExpFromSeconds } from './state.js';

const AUTO_STOP_MESSAGE =
  'Latihan Dihentikan Sementara! Timer berhenti otomatis karena Anda keluar dari aplikasi.';

export class WorkoutTimer {
  /**
   * @param {Object} callbacks
   * @param {(payload: {elapsedSeconds: number, liveExp: number, isRunning: boolean}) => void} callbacks.onTick
   * @param {(payload: {message: string, elapsedSeconds: number}) => void} callbacks.onAutoStop
   */
  constructor({ onTick, onAutoStop } = {}) {
    this.onTick = onTick;
    this.onAutoStop = onAutoStop;

    this.accumulatedMs = 0;
    this.startedAtMs = null;
    this.isRunning = false;
    this.intervalId = null;
    this.isRequestingPermission = false;
    this.lastAutoStopAt = 0;

    this.handleVisibilityChange = () => {
      if (document.hidden && this.isRunning) {
        this.triggerAutoStop();
      }
    };

    this.handleWindowBlur = () => {
      if (this.isRunning && !this.isRequestingPermission) {
        this.triggerAutoStop();
      }
    };

    this.handleBeforeUnload = (e) => {
      if (!this.isRunning) return;
      this.pause();
      e.preventDefault();
      e.returnValue = AUTO_STOP_MESSAGE;
    };

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
  }

  /** Meminta izin Web Notification tanpa memicu false-positive blur */
  async ensureNotificationPermission() {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    try {
      this.isRequestingPermission = true;
      await Notification.requestPermission();
    } catch {
      // Abaikan jika browser menolak
    } finally {
      setTimeout(() => {
        this.isRequestingPermission = false;
      }, 250);
    }
  }

  /** Total waktu berjalan saat ini dalam milidetik (presisi Date.now()) */
  getElapsedMs() {
    if (this.isRunning && this.startedAtMs !== null) {
      return this.accumulatedMs + Math.max(0, Date.now() - this.startedAtMs);
    }
    return this.accumulatedMs;
  }

  /** Total waktu berjalan dalam detik penuh */
  getElapsedSeconds() {
    return Math.floor(this.getElapsedMs() / 1000);
  }

  /** Mulai atau lanjutkan timer */
  start() {
    if (this.isRunning) return;
    this.ensureNotificationPermission();
    this.isRunning = true;
    this.startedAtMs = Date.now();
    this.emitTick();
    if (this.intervalId !== null) clearInterval(this.intervalId);
    this.intervalId = setInterval(() => this.emitTick(), 250);
  }

  /** Jeda timer dan simpan akumulasi durasi valid */
  pause() {
    if (!this.isRunning) return;
    this.accumulatedMs = this.getElapsedMs();
    this.startedAtMs = null;
    this.isRunning = false;
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.emitTick();
  }

  /** Reset timer kembali ke 00:00:00 */
  reset() {
    this.isRunning = false;
    this.startedAtMs = null;
    this.accumulatedMs = 0;
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.emitTick();
  }

  /** Menghentikan timer otomatis karena user meninggalkan aplikasi */
  triggerAutoStop() {
    const now = Date.now();
    if (!this.isRunning || now - this.lastAutoStopAt < 600) return;
    this.lastAutoStopAt = now;

    this.pause();
    const elapsedSeconds = this.getElapsedSeconds();

    // Kirim Web Notification jika izin sudah diberikan
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('LevelUP — Timer Dihentikan', {
          body: AUTO_STOP_MESSAGE,
          icon: './assets/app-icon.png',
          tag: 'levelup-anticheat-pause',
        });
      } catch {
        // Beberapa mobile WebView memblokir constructor Notification langsung
      }
    }

    if (typeof this.onAutoStop === 'function') {
      this.onAutoStop({
        message: AUTO_STOP_MESSAGE,
        elapsedSeconds,
      });
    }
  }

  emitTick() {
    if (typeof this.onTick !== 'function') return;
    const elapsedSeconds = this.getElapsedSeconds();
    const liveExp = calcExpFromSeconds(elapsedSeconds, { enforceMin: false });
    this.onTick({
      elapsedSeconds,
      liveExp,
      isRunning: this.isRunning,
    });
  }

  destroy() {
    this.pause();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
  }
}
