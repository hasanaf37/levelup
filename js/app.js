// ============================================================================
// LevelUP - Main Application Controller (Router, CRUD, Leaderboard, Profile)
// Keamanan: Semua data user dirender dengan textContent (tanpa innerHTML mentah)
// ============================================================================

import { supabase, isSupabaseConfigured, AVATAR_BUCKET } from './supabaseClient.js';
import {
  store,
  STORAGE_KEYS,
  THEME_PRESETS,
  resolveThemePreset,
  MIN_VALID_DURATION_SECONDS,
  MIN_REP_BONUS_SECONDS,
  DEFAULT_MOVE_DURATION_SECONDS,
  FISIK_CATALOG,
  isFisikTemplateUnlocked,
  calcExpFromSeconds,
  calcSurrenderExp,
  getSessionStatus,
  calcFisikBonusExp,
  formatFisikTemplateDescription,
  parseFisikMeta,
  getActiveWorkoutMove,
  computeGuidedMoveState,
  getExerciseMedia,
  GUEST_UNKNOWN_RANK,
  RANK_TIERS,
  getLevelProgress,
  getRankInfo,
  formatDurationCompact,
  formatHoursMinutes,
  formatTimerClock,
  formatDateTimeID,
  sanitizeAvatarUrl,
  getOrCreateUserAvatarBg,
  getAvatarGradientForProfile,
  getDailyMotivation,
  loadUserCache,
  saveUserCache,
  loadLeaderboardCache,
  saveLeaderboardCache,
  saveDemoState,
} from './state.js';
import { getDailyBots, getBotSessions, getPeriodRangeWib } from './bots.js';

let leaderboardPeriod = 'month'; // Default: reset otomatis tiap awal bulan (WIB)
let leaderboardAutoRefreshId = null;
let leaderboardFetchSeq = 0;
let lastLeaderboardRows = [];
const LEADERBOARD_AUTO_REFRESH_MS = 30000;
import { initClock, setClockLocale } from './clock.js';
import {
  SUPPORTED_LANGUAGES,
  getCurrentLanguage,
  getCurrentTimeConfig,
  initLanguage,
  setLanguage,
  t,
  translateRankLabel,
  translateRankBeast,
  getLocalizedDailyMotivation,
} from './i18n.js';
import { RankEmblemScene, ProgressRingScene, CelebrationScene } from './threeScene.js';
import { unlockMedalAudio, playSystemWelcomeSfx, playSystemDeniedSfx } from './medalSfx.js';
import { ExerciseAnimator } from './exerciseAnimator.js';
import { renderCharts, updateChartsTheme } from './charts.js';
import { WorkoutTimer } from './timer.js';
import {
  isFirstTimeUser,
  ensureSupabaseProfile,
  normalizeUsername,
  validateUsername,
  checkUsernameAvailability,
  signInWithUsername,
  signUpWithUsername,
  getActiveSupabaseSession,
  signOutUser,
  deleteUserAccount,
} from './auth.js';

// ---------- Helper DOM & Icons ----------
const $ = (id) => document.getElementById(id);

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/** Membuat elemen teks avatar berwarna unik permanen (atau <img> aman jika avatar_url valid) */
function renderAvatarElement(container, name, avatarUrl, options = {}) {
  if (!container) return;
  container.textContent = '';
  container.style.background = getAvatarGradientForProfile({
    id: options.id,
    fullName: name,
    isCurrentUser: Boolean(options.isCurrentUser),
    avatarBg: options.avatarBg || '',
  });
  const safeUrl = sanitizeAvatarUrl(avatarUrl);
  if (safeUrl) {
    const img = document.createElement('img');
    img.src = safeUrl;
    img.alt = name || 'Avatar';
    img.addEventListener('error', () => {
      container.textContent = getInitials(name);
    });
    container.appendChild(img);
    return;
  }
  container.textContent = getInitials(name);
}

function getInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Menampilkan Toast notification */
function showToast(message, type = 'info') {
  const container = $('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const iconName =
    type === 'success'
      ? 'check-circle-2'
      : type === 'warning'
        ? 'alert-triangle'
        : type === 'error'
          ? 'x-circle'
          : 'info';

  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', iconName);

  const text = document.createElement('span');
  text.textContent = message;

  toast.append(icon, text);
  container.appendChild(toast);
  refreshIcons();

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3400);
}

// ---------- State Lokal UI ----------
let onboardingBannerMinimized = false;
let rankScene = null;
let rankGuideScene = null;
let ringScene = null;
let celebrationScene = null;
let exerciseAnimator = null;
let inspectedRankKey = null;
const rankMedalSnapshots = new Map();

function ensureRankScene() {
  if (!window.__levelupIntroDone) return null;
  if (!rankScene) {
    rankScene = new RankEmblemScene($('rankCanvasWrap'), $('rank3dFallback'));
    if (isGuestMode()) {
      rankScene.updateRank(GUEST_UNKNOWN_RANK);
    } else {
      const profile = store.profile || { total_exp: 0 };
      const lv = getLevelProgress(Math.max(0, Number(profile.total_exp) || 0)).level;
      rankScene.updateRank(getRankInfo(lv));
    }
  }
  return rankScene;
}

function ensureRingScene() {
  if (!ringScene) {
    ringScene = new ProgressRingScene($('progressRingCanvasWrap'), $('progressRingFallback'));
  }
  return ringScene;
}

function ensureCelebrationScene() {
  if (!celebrationScene) {
    celebrationScene = new CelebrationScene(
      $('celebrationCanvasWrap'),
      $('celebrationIconFallback')
    );
  }
  return celebrationScene;
}
let timer = null;
let authMode = 'login';
let activeLatihanMode = null; // null | 'Fisik' | 'IQ'
let selectedFisikOption = 'Push-up';
let selectedFisikTemplateId = 'pemula';
let isFisikRankListOpen = false;
let progressViewMode = 'list'; // 'list' | 'timer'
let repBonusToastShown = false;
let previewMoveIndex = 0;
let guidedMoveIndex = 0;
let guidedMoveStartElapsed = 0;
let lastActiveMoveKey = null;
let moveFlashTimeoutId = null;
let pendingAvatarFile = null;
let pendingAvatarDataUrl = null;

function getCurrentUserLevel() {
  return getLevelProgress(store.profile?.total_exp || 0).level;
}

function getSelectedFisikExercise() {
  return FISIK_CATALOG[selectedFisikOption] || FISIK_CATALOG['Push-up'];
}

function getSelectedFisikTemplate(exercise = getSelectedFisikExercise()) {
  return (
    exercise.templates.find((t) => t.id === selectedFisikTemplateId) ||
    exercise.templates.find((t) => t.id === exercise.defaultTemplateId) ||
    exercise.templates[0]
  );
}

function setFisikRankListOpen(open) {
  isFisikRankListOpen = Boolean(open);
  const accordion = $('fisikRankAccordion');
  const toggleBtn = $('fisikRankToggleBtn');
  const drawer = $('fisikTemplatesWrap');

  accordion?.classList.toggle('open', isFisikRankListOpen);
  toggleBtn?.setAttribute('aria-expanded', String(isFisikRankListOpen));
  drawer?.setAttribute('aria-hidden', String(!isFisikRankListOpen));

  if (isFisikRankListOpen) {
    // Re-trigger staggered cascade animation cleanly each time user opens the list
    const cards = drawer?.querySelectorAll('.template-card') || [];
    cards.forEach((card) => {
      card.style.animation = 'none';
      void card.offsetWidth;
      card.style.animation = '';
    });
  }
}

function setLaunchCardIcon(container, iconName) {
  if (!container) return;
  const existing = container.querySelector('svg, i');
  if (existing) existing.remove();
  const nextIcon = document.createElement('i');
  nextIcon.setAttribute('data-lucide', iconName);
  container.insertBefore(nextIcon, container.firstChild);
}

function updateLaunchCardState(cardEl, {
  isOpen,
  openDesc,
  defaultTitle,
  defaultDesc,
  defaultCta,
  defaultIcon,
}) {
  if (!cardEl) return;
  cardEl.classList.toggle('selected', isOpen);
  cardEl.classList.toggle('is-close-mode', isOpen);
  cardEl.setAttribute('aria-pressed', String(isOpen));
  cardEl.setAttribute('aria-label', isOpen ? `Tutup latihan ${defaultTitle}` : `Pilih latihan ${defaultTitle}`);

  const orbEl = cardEl.querySelector('.launch-card-orb');
  const titleEl = cardEl.querySelector('.launch-card-title');
  const descEl = cardEl.querySelector('.launch-card-desc');
  const ctaEl = cardEl.querySelector('.launch-card-cta');
  const ctaTextEl = ctaEl?.querySelector('span');

  if (titleEl) titleEl.textContent = isOpen ? t('common.close') : defaultTitle;
  if (descEl) descEl.textContent = isOpen ? openDesc : defaultDesc;
  if (ctaTextEl) ctaTextEl.textContent = isOpen ? t('common.close') : defaultCta;

  setLaunchCardIcon(orbEl, isOpen ? 'x' : defaultIcon);
  if (ctaEl) {
    const existingCtaIcon = ctaEl.querySelector('svg, i');
    if (existingCtaIcon) existingCtaIcon.remove();
    const nextCtaIcon = document.createElement('i');
    nextCtaIcon.setAttribute('data-lucide', isOpen ? 'chevron-up' : 'arrow-right');
    ctaEl.appendChild(nextCtaIcon);
  }
}

function setLatihanMode(mode) {
  activeLatihanMode = mode === 'Fisik' || mode === 'IQ' ? mode : null;
  const fisikCard = $('chooseFisikCard');
  const iqCard = $('chooseIqCard');

  const isFisik = activeLatihanMode === 'Fisik';
  const isIq = activeLatihanMode === 'IQ';

  updateLaunchCardState(fisikCard, {
    isOpen: isFisik,
    openDesc: t('latihan.closeFisikDesc'),
    defaultTitle: t('cat.fisik'),
    defaultDesc: t('latihan.fisikDesc'),
    defaultCta: t('latihan.pickFisik'),
    defaultIcon: 'dumbbell',
  });

  updateLaunchCardState(iqCard, {
    isOpen: isIq,
    openDesc: t('latihan.closeIqDesc'),
    defaultTitle: t('cat.iq'),
    defaultDesc: t('latihan.iqDesc'),
    defaultCta: t('latihan.pickIq'),
    defaultIcon: 'brain',
  });

  $('latihanPickHint')?.classList.toggle('hidden', activeLatihanMode !== null);
  $('fisikForm')?.classList.toggle('hidden', !isFisik);
  $('iqForm')?.classList.toggle('hidden', !isIq);

  if (isFisik) {
    setFisikRankListOpen(false);
    renderFisikTemplates({ resetTier: false });
  } else if (activeLatihanMode === null) {
    setFisikRankListOpen(false);
  }

  refreshIcons();
}

function updateFisikExpPreview() {
  const exercise = getSelectedFisikExercise();
  const tpl = getSelectedFisikTemplate(exercise);
  const bonusExp = calcFisikBonusExp(selectedFisikOption, tpl.id);

  const imgEl = $('fisikPreviewImg');
  const summaryEl = $('fisikPreviewSummary');
  const targetEl = $('fisikPreviewTarget');
  const bonusEl = $('fisikBonusExpValue');
  if (imgEl && exercise.image) {
    imgEl.src = exercise.image;
    imgEl.alt = `Preview ${exercise.label}`;
  }
  if (summaryEl) summaryEl.textContent = `${exercise.label} • Paket ${tpl.tier}`;
  if (targetEl) targetEl.textContent = `${tpl.totalTarget} ${exercise.unit}`;
  if (bonusEl) bonusEl.textContent = `+${bonusExp} EXP`;

  const seqEl = $('fisikPreviewSequence');
  if (seqEl) {
    seqEl.textContent = '';
    const moves = Array.isArray(tpl.moves) ? tpl.moves : [];
    moves.forEach((m, idx) => {
      if (idx > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'move-seq-arrow';
        arrow.textContent = '→';
        arrow.setAttribute('aria-hidden', 'true');
        seqEl.appendChild(arrow);
      }
      const chip = document.createElement('span');
      chip.className = 'move-seq-chip';
      chip.textContent = `${idx + 1}. ${m.name} (${m.durationSec || DEFAULT_MOVE_DURATION_SECONDS}d)`;
      seqEl.appendChild(chip);
    });
  }
}

function renderFisikTemplates({ resetTier = false } = {}) {
  const exercise = getSelectedFisikExercise();
  const userLevel = getCurrentUserLevel();
  const currentTpl = exercise.templates.find((t) => t.id === selectedFisikTemplateId);
  if (resetTier || !currentTpl || !isFisikTemplateUnlocked(currentTpl, userLevel)) {
    selectedFisikTemplateId =
      exercise.templates.find((t) => isFisikTemplateUnlocked(t, userLevel))?.id ||
      exercise.defaultTemplateId ||
      exercise.templates[0].id;
  }

  $('fisikTemplatesLabel').textContent = `2. Pilih Rank ${exercise.label}`;
  const activeTpl = getSelectedFisikTemplate(exercise);
  const rankPillEl = $('fisikSelectedRankPill');
  if (rankPillEl && activeTpl) {
    rankPillEl.textContent = `Terpilih: ${activeTpl.tier} (${activeTpl.rankTag})`;
  }

  const grid = $('fisikTemplatesGrid');
  grid.textContent = '';
  exercise.templates.forEach((tpl, idx) => {
    const unlocked = isFisikTemplateUnlocked(tpl, userLevel);
    const isSelected = unlocked && tpl.id === selectedFisikTemplateId;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `template-card${isSelected ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
    btn.style.setProperty('--stagger-index', String(idx));
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));
    btn.setAttribute('aria-disabled', String(!unlocked));

    const head = document.createElement('div');
    head.className = 'template-card-head';

    const tierGroup = document.createElement('div');
    tierGroup.className = 'template-tier-group';

    const tierTag = document.createElement('span');
    tierTag.className = `tier-tag ${tpl.id}`;
    tierTag.textContent = tpl.tier;

    const rankSub = document.createElement('span');
    rankSub.className = 'template-rank-sub';
    rankSub.textContent = tpl.rankTag;

    tierGroup.append(tierTag, rankSub);

    if (unlocked) {
      const bonusPill = document.createElement('span');
      bonusPill.className = 'template-bonus-pill';
      bonusPill.textContent = `+${tpl.bonusExp} EXP`;
      head.append(tierGroup, bonusPill);
    } else {
      const lockPill = document.createElement('span');
      lockPill.className = 'template-lock-pill';
      const lockIcon = document.createElement('i');
      lockIcon.setAttribute('data-lucide', 'lock');
      const lockText = document.createElement('span');
      lockText.textContent = `Rank ${tpl.requiredRank} (LV ${tpl.minLevel})`;
      lockPill.append(lockIcon, lockText);
      head.append(tierGroup, lockPill);
    }

    const movesWrap = document.createElement('div');
    movesWrap.className = 'template-moves';
    tpl.moves.forEach((m, idx) => {
      const chip = document.createElement('span');
      chip.className = 'move-chip';
      chip.textContent = `${idx + 1}. ${m.name} × ${m.count} • ${m.durationSec || DEFAULT_MOVE_DURATION_SECONDS}d`;
      movesWrap.appendChild(chip);
    });

    const foot = document.createElement('span');
    foot.className = 'template-card-foot';
    foot.textContent = unlocked
      ? `Total: ${tpl.totalTarget} ${exercise.unit} • Bonus Complete +${tpl.bonusExp} EXP`
      : `Terkunci — Capai Rank ${tpl.requiredRank} (LV ${tpl.minLevel}) untuk membuka (+${tpl.bonusExp} EXP)`;

    btn.append(head, movesWrap, foot);
    btn.addEventListener('click', () => {
      if (!unlocked) {
        showToast(
          `Template ${tpl.tier} terkunci! Capai Rank ${tpl.requiredRank} (Level ${tpl.minLevel}) untuk membuka.`,
          'warning'
        );
        return;
      }
      selectedFisikTemplateId = tpl.id;
      renderFisikTemplates({ resetTier: false });
      setFisikRankListOpen(false);
    });
    grid.appendChild(btn);
  });

  refreshIcons();
  updateFisikExpPreview();
}

// ---------- Theme Color Blend Picker Popup ----------
function applyTheme(themeId) {
  const preset = resolveThemePreset(themeId);
  store.theme = preset.id;
  document.documentElement.dataset.theme = preset.id;
  document.documentElement.dataset.mode = preset.mode;
  try {
    localStorage.setItem(STORAGE_KEYS.theme, preset.id);
  } catch {
    // Abaikan jika storage diblokir
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', preset.metaColor);

  const modeText = $('themeModeText');
  if (modeText) {
    modeText.textContent = `${preset.name} (${preset.desc})`;
  }

  renderThemeOptions();
  refreshIcons();
  updateChartsTheme(store.sessions);
}

function renderThemeOptions() {
  const grid = $('themeOptionsGrid');
  if (!grid) return;
  grid.textContent = '';

  for (const preset of THEME_PRESETS) {
    const isSelected = store.theme === preset.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-option${isSelected ? ' selected' : ''}`;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));
    btn.setAttribute('data-theme-id', preset.id);

    const swatch = document.createElement('div');
    swatch.className = 'theme-swatch';
    swatch.style.background = preset.swatch;

    const modeChip = document.createElement('span');
    modeChip.className = 'theme-mode-chip';
    modeChip.textContent = preset.mode === 'light' ? t('theme.light') : t('theme.dark');

    const checkDot = document.createElement('span');
    checkDot.className = 'theme-check-dot';
    const checkIcon = document.createElement('i');
    checkIcon.setAttribute('data-lucide', 'check');
    checkDot.appendChild(checkIcon);

    swatch.append(modeChip, checkDot);

    const nameEl = document.createElement('span');
    nameEl.className = 'theme-option-name';
    nameEl.textContent = preset.name;

    const descEl = document.createElement('span');
    descEl.className = 'theme-option-desc';
    const descKey = `theme.desc.${preset.id}`;
    const localizedDesc = t(descKey);
    descEl.textContent = localizedDesc === descKey ? preset.desc : localizedDesc;

    btn.append(swatch, nameEl, descEl);
    btn.addEventListener('click', () => {
      applyTheme(preset.id);
      $('themeModalBackdrop')?.classList.add('hidden');
      showToast(`Tema diubah ke ${preset.name}!`, 'info');
    });
    grid.appendChild(btn);
  }
}

function openThemeModal() {
  renderThemeOptions();
  $('themeModalBackdrop')?.classList.remove('hidden');
  refreshIcons();
}

// ---------- Multi-Language Picker Popup (ID / EN / CN / JP) ----------
function renderLangOptions() {
  const grid = $('langOptionsGrid');
  if (!grid) return;
  const active = getCurrentLanguage();
  grid.textContent = '';

  for (const lang of SUPPORTED_LANGUAGES) {
    const isSelected = lang.code === active;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lang-option-card${isSelected ? ' active' : ''}`;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));
    btn.addEventListener('click', () => {
      applyAppLanguage(lang.code, { persist: true, silent: false });
      $('langModalBackdrop')?.classList.add('hidden');
    });

    const badge = document.createElement('span');
    badge.className = 'lang-option-badge';
    badge.textContent = lang.code;

    const name = document.createElement('span');
    name.className = 'lang-option-name';
    name.textContent = lang.nativeName;

    const region = document.createElement('span');
    region.className = 'lang-option-region';
    region.textContent = lang.region;

    btn.append(badge, name, region);

    if (isSelected) {
      const check = document.createElement('i');
      check.setAttribute('data-lucide', 'check-circle-2');
      check.className = 'lang-option-check';
      btn.appendChild(check);
    }

    grid.appendChild(btn);
  }
}

function openLangModal() {
  renderLangOptions();
  $('langModalBackdrop')?.classList.remove('hidden');
  refreshIcons();
}

function applyAppLanguage(langCode, { persist = true, silent = false } = {}) {
  const applied = setLanguage(langCode, { persist });
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === applied) || SUPPORTED_LANGUAGES[0];
  setClockLocale(getCurrentTimeConfig());

  renderLangOptions();
  renderThemeOptions();
  renderAllTabs();
  const authOpen = !$('authScreen')?.classList.contains('hidden');
  setAuthMode(authMode, { preserveValidation: authOpen });
  if (authOpen) {
    validateAuthFormState({
      showAll: !$('authSlAlertBox')?.classList.contains('hidden'),
    });
  }
  setLatihanMode(activeLatihanMode);
  updateRankPeriodUI();
  if (lastLeaderboardRows.length > 0) {
    renderLeaderboard(lastLeaderboardRows);
  }
  if (!$('rankGuideSheetBackdrop')?.classList.contains('hidden')) {
    renderRankGuideList();
    const targetTier =
      inspectedRankKey === '?'
        ? GUEST_UNKNOWN_RANK
        : RANK_TIERS.find((item) => item.rank === inspectedRankKey) || getRankInfo(getCurrentUserLevel());
    selectInspectedRank(targetTier);
  }
  refreshIcons();

  if (!silent) {
    showToast(t('lang.changed', { name: meta.nativeName }), 'info');
  }
}

// ---------- Router 5 Tab ----------
function switchTab(tabName) {
  const validTabs = ['rank', 'progress', 'level', 'latihan', 'profil'];
  const target = validTabs.includes(tabName) ? tabName : 'level';

  // Khusus tab Profil: wajib login terlebih dahulu
  if (target === 'profil' && isGuestMode()) {
    openAuthModal('login');
    return;
  }

  store.activeTab = target;

  document.querySelectorAll('.tab-view').forEach((section) => {
    section.classList.toggle('active', section.id === `tab-${target}`);
  });

  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    const isActive = btn.dataset.tab === target;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  // Optimasi baterai: jalankan hanya loop 3D/animasi tab yang sedang terlihat
  if (target === 'level') {
    stopLeaderboardAutoRefresh();
    if (window.__levelupIntroDone) ensureRankScene()?.start();
    ringScene?.stop();
    pauseExerciseMedia();
    renderLevelTab();
  } else if (target === 'progress') {
    stopLeaderboardAutoRefresh();
    rankScene?.stop();
    if (!timer?.isRunning && (timer?.getElapsedSeconds() || 0) === 0) {
      progressViewMode = 'list';
    }
    renderProgressTab();
  } else {
    rankScene?.stop();
    ringScene?.stop();
    pauseExerciseMedia();
    if (target === 'rank') {
      loadLeaderboard({ showSkeleton: true });
      startLeaderboardAutoRefresh();
    } else {
      stopLeaderboardAutoRefresh();
      if (target === 'latihan') {
        setLatihanMode(null);
        renderLatihanTab();
      } else if (target === 'profil') {
        renderProfilTab();
      }
    }
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Fetch Data (Supabase / Demo / Guest) ----------
function isGuestMode() {
  return store.mode === 'guest' || !store.user;
}

function persistCurrentUserCache() {
  if (store.mode === 'supabase' && store.user?.id && store.profile) {
    saveUserCache(store.user.id, {
      profile: store.profile,
      workouts: store.workouts,
      sessions: store.sessions,
    });
  }
}

async function hydrateUserData({ background = false } = {}) {
  if (store.mode === 'demo') {
    renderAllTabs();
    return;
  }

  if (isGuestMode()) {
    renderAllTabs();
    return;
  }

  if (!supabase || !store.user) return;

  try {
    const [workoutsRes, sessionsRes] = await Promise.all([
      supabase
        .from('workouts')
        .select('*')
        .eq('user_id', store.user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('workout_sessions')
        .select('*')
        .eq('user_id', store.user.id)
        .order('completed_at', { ascending: false }),
    ]);

    if (!workoutsRes.error && Array.isArray(workoutsRes.data)) {
      store.workouts = workoutsRes.data;
    }
    if (!sessionsRes.error && Array.isArray(sessionsRes.data)) {
      store.sessions = sessionsRes.data;
    }

    const firstActive = store.workouts.find((w) => w.status === 'active');
    if (!store.selectedWorkoutId || !store.workouts.some((w) => w.id === store.selectedWorkoutId)) {
      store.selectedWorkoutId = firstActive ? firstActive.id : null;
    }

    persistCurrentUserCache();
    renderAllTabs();
  } catch {
    // Offline: biarkan data cache lokal tetap tampil tanpa error
    if (!background) renderAllTabs();
  }
}

function renderAllTabs() {
  renderLevelTab();
  renderLatihanTab();
  renderProgressTab();
  renderProfilTab();
}

// ---------- Render Tab 3: LEVEL ----------
function renderLevelTab() {
  const guest = isGuestMode();
  const profile = store.profile || { full_name: guest ? 'Unknown' : 'Player Baru', total_exp: 0, total_duration_seconds: 0 };
  const totalExp = guest ? 0 : Math.max(0, Number(profile.total_exp) || 0);
  const totalDuration = guest ? 0 : Math.max(0, Number(profile.total_duration_seconds) || 0);
  const progress = getLevelProgress(totalExp);
  const rank = guest ? GUEST_UNKNOWN_RANK : getRankInfo(progress.level);

  // Onboarding Banner (Guest) / Greeting & Motivasi Harian (Sudah Login)
  const firstTime = isFirstTimeUser(profile, store.sessions);
  const banner = $('onboardingBanner');
  if (banner) {
    banner.classList.remove('hidden');
    const tagText = $('onboardingTagText');
    const titleEl = $('onboardingTitle');
    const descEl = $('onboardingDesc');
    const sloganEl = $('onboardingSlogan');
    const ctaText = $('onboardingCtaText');

    banner.classList.toggle('is-minimized', onboardingBannerMinimized);
    banner.setAttribute('aria-expanded', String(!onboardingBannerMinimized));

    if (!guest) {
      const displayName = String(profile.full_name || 'Player').trim() || 'Player';
      const daily = getLocalizedDailyMotivation(
        new Date(),
        store.user?.id || displayName,
        getDailyMotivation
      );
      if (tagText) tagText.textContent = t('level.tagDaily');
      if (titleEl) titleEl.textContent = t('level.haloGreet', { name: displayName });
      if (descEl) descEl.textContent = daily.motivation;
      if (sloganEl) {
        sloganEl.textContent = `“${daily.slogan}”`;
        sloganEl.classList.remove('hidden');
      }
      if (ctaText) {
        ctaText.textContent = onboardingBannerMinimized
          ? t('level.shortCta')
          : firstTime
          ? t('level.onboardCta')
          : t('level.dailyCta');
      }
    } else {
      if (tagText) tagText.textContent = t('level.tagStart');
      if (titleEl) titleEl.textContent = t('level.onboardTitle');
      if (descEl) descEl.textContent = t('level.onboardDesc');
      if (sloganEl) {
        if (onboardingBannerMinimized) {
          sloganEl.textContent = `“${t('level.onboardTitle')}”`;
          sloganEl.classList.remove('hidden');
        } else {
          sloganEl.textContent = '';
          sloganEl.classList.add('hidden');
        }
      }
      if (ctaText) {
        ctaText.textContent = onboardingBannerMinimized ? t('level.shortCta') : t('level.onboardCta');
      }
    }
  }

  // Hero Rank color token
  const heroCard = $('rankHeroCard');
  if (heroCard) heroCard.style.setProperty('--rank-active-color', rank.color);

  const greetingPrefix = $('heroGreetingPrefix');
  const heroName = $('heroPlayerName');
  const rankPill = $('heroRankPill');
  const rankPillText = $('heroRankPillText');
  const expLabelPrefix = $('heroExpLabelPrefix');

  if (guest) {
    if (greetingPrefix) greetingPrefix.textContent = '';
    if (heroName) heroName.textContent = t('level.unknown');
    if (rankPillText) rankPillText.textContent = t('level.rankUnknown');
    if (rankPill) {
      rankPill.style.background = '#334155';
      rankPill.style.color = '#E2E8F0';
    }
    $('heroLevelPill').textContent = 'LVL 0';
    if (expLabelPrefix) expLabelPrefix.textContent = t('level.expGuestPrefix');
    $('heroNextLevel').textContent = 'LVL 0';
    $('heroExpProgressText').textContent = '0 / 0 EXP';
    $('heroExpBarFill').style.width = '0%';
    $('heroExpProgressBarTrack')?.setAttribute('aria-valuenow', '0');
  } else {
    if (greetingPrefix) greetingPrefix.textContent = t('level.haloPrefix');
    if (heroName) heroName.textContent = profile.full_name || 'Player Baru';
    if (rankPillText) rankPillText.textContent = `Rank ${rank.rank} (${translateRankLabel(rank.label)})`;
    if (rankPill) {
      rankPill.style.background = rank.color;
      rankPill.style.color = '';
    }
    $('heroLevelPill').textContent = `LV ${progress.level}`;
    if (expLabelPrefix) expLabelPrefix.textContent = t('level.expToLv');
    $('heroNextLevel').textContent = String(progress.level + 1);
    $('heroExpProgressText').textContent = `${progress.expInLevel} / ${progress.expNeeded} EXP`;
    $('heroExpBarFill').style.width = `${progress.percent.toFixed(1)}%`;
    $('heroExpProgressBarTrack')?.setAttribute('aria-valuenow', String(Math.round(progress.percent)));
  }

  // 3D Rank Emblem (ditunda sampai intro selesai agar tidak berebut GPU)
  if (window.__levelupIntroDone) {
    const rs = ensureRankScene();
    rs?.updateRank(rank);
    if (store.activeTab === 'level') {
      rs?.start();
    }
  }

  // Statistik 2x2
  let fisikSec = 0;
  let iqSec = 0;
  for (const s of store.sessions) {
    const dur = Math.max(0, Number(s.duration_seconds) || 0);
    if (s.category === 'Fisik') fisikSec += dur;
    else if (s.category === 'IQ') iqSec += dur;
  }
  const catTotal = fisikSec + iqSec;
  const fisikPct = catTotal > 0 ? Math.round((fisikSec / catTotal) * 100) : 0;
  const iqPct = catTotal > 0 ? 100 - fisikPct : 0;

  $('statTotalTime').textContent = formatHoursMinutes(totalDuration);
  $('statTotalExp').textContent = totalExp.toLocaleString('id-ID');
  $('statTotalSessions').textContent = String(store.sessions.length);
  $('statFocusRatio').textContent = `${fisikPct}% / ${iqPct}%`;

  // Grafik Chart.js
  renderCharts(store.sessions);
}

// ---------- Visual 3D Rank Guide Bottom Sheet ----------
function ensureRankGuideSceneAndSnapshots() {
  if (!rankGuideScene) {
    rankGuideScene = new RankEmblemScene(
      $('rankGuideCanvasWrap'),
      $('rankGuide3dFallback'),
      { preserveDrawingBuffer: false }
    );
  }
}

function selectInspectedRank(tier) {
  if (!tier) return;
  inspectedRankKey = tier.rank;
  const lvRange = tier.isMystery
    ? 'LVL 0'
    : tier.maxLevel
    ? `LV ${tier.minLevel}–${tier.maxLevel}`
    : `LV ${tier.minLevel}+`;
  const beastName = translateRankBeast(tier.rank, tier.beast || '');
  const beastSuffix = beastName ? ` — ${beastName}` : '';

  const stage = $('rankGuide3dStage');
  if (stage) stage.style.setProperty('--preview-tier-color', tier.color);
  $('rankGuideStageTitle').textContent = `Rank ${tier.rank} • ${translateRankLabel(tier.label)}${beastSuffix}`;
  $('rankGuideStageSub').textContent = tier.isMystery
    ? t('level.rankGuideSubMystery')
    : t('level.rankGuideSub', { lvRange, exp: tier.minExp.toLocaleString('id-ID') });

  rankGuideScene?.updateRank(tier);
  rankGuideScene?.start();

  document.querySelectorAll('#rankGuideList .rank-guide-item').forEach((el) => {
    el.classList.toggle('is-previewing', el.dataset.rank === tier.rank);
  });
}

function renderRankGuideList() {
  const guest = isGuestMode();
  const totalExp = guest ? 0 : Math.max(0, Number(store.profile?.total_exp) || 0);
  const progress = getLevelProgress(totalExp);
  const currentRank = guest ? GUEST_UNKNOWN_RANK : getRankInfo(progress.level);

  $('rankGuideUserStatus').textContent = guest
    ? t('level.rankGuideStatusGuest')
    : t('level.rankGuideStatusUser', {
        rank: currentRank.rank,
        label: translateRankLabel(currentRank.label),
        lv: progress.level,
        exp: totalExp.toLocaleString('id-ID'),
      });

  const listEl = $('rankGuideList');
  listEl.textContent = '';

  const currentIdx = guest ? -1 : RANK_TIERS.findIndex((t) => t.rank === currentRank.rank);

  RANK_TIERS.forEach((tier, idx) => {
    const isCurrent = !guest && tier.rank === currentRank.rank;
    const isReached = !guest && idx < currentIdx;
    const isNext = !guest && idx === currentIdx + 1;
    const isPreviewing = tier.rank === inspectedRankKey;

    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.rank = tier.rank;
    item.className = `rank-guide-item${isCurrent ? ' is-current' : isReached ? ' is-reached' : ' is-locked'}${isPreviewing ? ' is-previewing' : ''}`;
    item.style.setProperty('--tier-color', tier.color);
    item.addEventListener('click', () => {
      unlockMedalAudio();
      selectInspectedRank(tier);
      $('rankGuide3dStage')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    const medalWrap = document.createElement('div');
    medalWrap.className = 'rank-guide-medal-3d';
    const thumbUrl = tier.medalImage || rankMedalSnapshots.get(tier.rank);
    if (thumbUrl) {
      const img = document.createElement('img');
      img.src = thumbUrl;
      img.alt = `Medali 3D Rank ${tier.rank}${tier.beast ? ` ${tier.beast}` : ''}`;
      img.loading = 'lazy';
      medalWrap.appendChild(img);
    } else {
      const fb = document.createElement('span');
      fb.className = 'rank-guide-medal-fallback';
      fb.style.background = `linear-gradient(135deg, ${tier.color} 0%, ${tier.secondary} 100%)`;
      fb.textContent = tier.rank;
      medalWrap.appendChild(fb);
    }

    const info = document.createElement('div');
    info.className = 'rank-guide-info';

    const head = document.createElement('div');
    head.className = 'rank-guide-head';

    const title = document.createElement('span');
    title.className = 'rank-guide-title';
    title.textContent = `Rank ${tier.rank} • ${translateRankLabel(tier.label)}`;

    const lvPill = document.createElement('span');
    lvPill.className = 'rank-guide-level';
    lvPill.textContent = tier.maxLevel ? `LV ${tier.minLevel}–${tier.maxLevel}` : `LV ${tier.minLevel}+`;

    head.append(title, lvPill);

    const stars = document.createElement('span');
    stars.className = 'rank-guide-stars';
    stars.style.color = tier.color;
    stars.textContent = '★'.repeat(tier.stars);

    const perk = document.createElement('span');
    perk.className = 'rank-guide-perk';
    const perkKey = `rankPerk.${tier.rank}`;
    const localizedPerk = t(perkKey);
    perk.textContent = localizedPerk === perkKey ? tier.perk : localizedPerk;

    info.append(head, stars, perk);

    if (isNext) {
      const span = Math.max(1, tier.minExp - currentRank.minExp);
      const pct = Math.min(100, Math.max(0, ((totalExp - currentRank.minExp) / span) * 100));
      const miniBar = document.createElement('div');
      miniBar.className = 'rank-guide-mini-bar';
      const miniFill = document.createElement('div');
      miniFill.className = 'rank-guide-mini-fill';
      miniFill.style.width = `${pct.toFixed(1)}%`;
      miniFill.style.background = tier.color;
      miniBar.appendChild(miniFill);
      info.appendChild(miniBar);
    }

    const right = document.createElement('div');
    right.className = 'rank-guide-right';

    const minExpEl = document.createElement('span');
    minExpEl.className = 'rank-guide-minexp';
    minExpEl.textContent = `${tier.minExp.toLocaleString('id-ID')} EXP`;

    const status = document.createElement('span');
    if (isCurrent) {
      status.className = 'rank-guide-status current';
      status.textContent = t('level.rankStatusCurrent');
    } else if (isReached) {
      status.className = 'rank-guide-status reached';
      status.textContent = t('level.rankStatusReached');
    } else if (guest && idx === 0) {
      status.className = 'rank-guide-status locked';
      status.textContent = t('level.rankStatusLogin');
    } else {
      const missing = Math.max(0, tier.minExp - totalExp);
      status.className = 'rank-guide-status locked';
      status.textContent = t('level.rankStatusMissing', { exp: missing.toLocaleString('id-ID') });
    }

    right.append(minExpEl, status);
    item.append(medalWrap, info, right);
    listEl.appendChild(item);
  });
}

function openRankGuideSheet() {
  const backdrop = $('rankGuideSheetBackdrop');
  if (!backdrop) return;
  backdrop.classList.remove('hidden');
  rankScene?.stop();

  ensureRankGuideSceneAndSnapshots();
  const currentRank = isGuestMode() ? GUEST_UNKNOWN_RANK : getRankInfo(getCurrentUserLevel());
  inspectedRankKey = currentRank.rank;
  renderRankGuideList();
  selectInspectedRank(currentRank);
  refreshIcons();
}

function closeRankGuideSheet() {
  rankGuideScene?.stop();
  $('rankGuideSheetBackdrop')?.classList.add('hidden');
  if (store.activeTab === 'level' && !document.hidden) {
    rankScene?.start();
  }
}

// ---------- Render Tab 4: LATIHAN (History Latihan) ----------
function syncWorkoutHistoryMaxHeight(listEl = $('workoutHistoryList')) {
  if (!listEl) return;
  const items = listEl.querySelectorAll('.history-item');
  if (items.length <= 2) {
    listEl.classList.remove('is-scrollable');
    listEl.style.maxHeight = '';
    return;
  }

  listEl.classList.add('is-scrollable');
  window.requestAnimationFrame(() => {
    const h1 = items[0].getBoundingClientRect().height;
    const h2 = items[1].getBoundingClientRect().height;
    if (h1 > 0 && h2 > 0) {
      const styles = window.getComputedStyle(listEl);
      const gap = parseFloat(styles.rowGap || styles.gap) || 10;
      listEl.style.maxHeight = `${Math.ceil(h1 + h2 + gap)}px`;
    }
  });
}

function renderWorkoutHistory() {
  const sessions = Array.isArray(store.sessions) ? store.sessions : [];
  const countEl = $('historySessionCount');
  const listEl = $('workoutHistoryList');
  const emptyEl = $('workoutHistoryEmpty');
  if (!listEl || !emptyEl) return;
  if (countEl) countEl.textContent = t('common.sessions', { n: sessions.length });
  listEl.textContent = '';

  if (sessions.length === 0) {
    emptyEl.classList.remove('hidden');
    syncWorkoutHistoryMaxHeight(listEl);
    return;
  }

  emptyEl.classList.add('hidden');
  for (const s of sessions) {
    const status = getSessionStatus(s);
    const isSurrendered = status === 'surrendered';

    const item = document.createElement('div');
    item.className = `history-item${isSurrendered ? ' surrendered' : ''}`;

    const top = document.createElement('div');
    top.className = 'history-top';

    const badges = document.createElement('div');
    badges.className = 'history-badges';

    const catBadge = document.createElement('span');
    catBadge.className = `badge ${s.category === 'IQ' ? 'badge-iq' : 'badge-fisik'}`;
    catBadge.textContent = s.category === 'IQ' ? t('cat.iq') : t('cat.fisik');

    const statusBadge = document.createElement('span');
    statusBadge.className = `badge ${isSurrendered ? 'badge-status-surrender' : 'badge-status-done'}`;
    statusBadge.textContent = isSurrendered ? t('progress.statusSurrender') : t('progress.statusDone');

    badges.append(catBadge, statusBadge);

    const expEl = document.createElement('span');
    expEl.className = 'history-exp';
    expEl.textContent = `+${Number(s.exp_earned || 0)} EXP`;

    top.append(badges, expEl);

    const title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = s.title;

    item.append(top, title);

    if (s.description) {
      const desc = document.createElement('p');
      desc.className = 'history-desc';
      desc.textContent = s.description;
      item.appendChild(desc);
    }

    const meta = document.createElement('div');
    meta.className = 'history-meta';

    const dateEl = document.createElement('span');
    dateEl.textContent = formatDateTimeID(s.completed_at);

    const durEl = document.createElement('span');
    durEl.textContent = t('common.duration', { dur: formatDurationCompact(s.duration_seconds) });

    meta.append(dateEl, durEl);
    item.appendChild(meta);
    listEl.appendChild(item);
  }

  syncWorkoutHistoryMaxHeight(listEl);
  refreshIcons();
}

function renderLatihanTab() {
  renderWorkoutHistory();
}

async function saveNewWorkout({ title, category, description, fisikExtra = null, submitBtn }) {
  submitBtn.disabled = true;
  try {
    let created = null;
    if (store.mode === 'demo') {
      created = {
        id: `demo-w-${Date.now()}`,
        user_id: store.user.id,
        title,
        category,
        description,
        status: 'active',
        created_at: new Date().toISOString(),
        ...(fisikExtra || {}),
      };
      store.workouts.unshift(created);
      saveDemoState();
    } else {
      const { data, error } = await supabase
        .from('workouts')
        .insert({
          user_id: store.user.id,
          title,
          category,
          description: description || null,
          status: 'active',
        })
        .select()
        .single();
      if (error) throw error;
      created = data;
      store.workouts.unshift(created);
      persistCurrentUserCache();
    }

    if (timer?.isRunning) timer.pause();
    timer?.reset();
    repBonusToastShown = false;
    previewMoveIndex = 0;
    guidedMoveIndex = 0;
    guidedMoveStartElapsed = 0;
    lastActiveMoveKey = null;
    store.selectedWorkoutId = created.id;
    progressViewMode = 'list';

    showToast(`Latihan ${category} dibuat! Pilih dari daftar di Progress.`, 'success');
    switchTab('progress');
    return true;
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan latihan.', 'error');
    return false;
  } finally {
    submitBtn.disabled = false;
  }
}

async function handleFisikSubmit(e) {
  e.preventDefault();
  const exercise = getSelectedFisikExercise();
  const tpl = getSelectedFisikTemplate(exercise);
  const userLevel = getCurrentUserLevel();

  if (!isFisikTemplateUnlocked(tpl, userLevel)) {
    showToast(
      `Template ${tpl.tier} terkunci! Capai Rank ${tpl.requiredRank} (Level ${tpl.minLevel}) terlebih dahulu.`,
      'warning'
    );
    return;
  }

  $('fisikOptionError')?.classList.add('hidden');
  const title = `${exercise.label} • Paket ${tpl.tier}`;
  const description = formatFisikTemplateDescription(tpl, exercise.unit);

  await saveNewWorkout({
    title,
    category: 'Fisik',
    description,
    fisikExtra: {
      exercise_key: selectedFisikOption,
      template_id: tpl.id,
      rep_target: tpl.totalTarget,
      rep_unit: exercise.unit,
      rep_bonus_exp: tpl.bonusExp,
      moves: tpl.moves.map((m) => ({
        name: m.name,
        count: m.count,
        durationSec: m.durationSec || DEFAULT_MOVE_DURATION_SECONDS,
      })),
    },
    submitBtn: $('saveFisikBtn'),
  });
}

async function handleIqSubmit(e) {
  e.preventDefault();
  const titleInput = $('workoutTitle');
  const descInput = $('workoutDesc');
  const errorEl = $('workoutTitleError');

  const title = titleInput.value.trim();
  const description = descInput.value.trim();

  if (!title) {
    errorEl.textContent = 'Nama latihan IQ wajib diisi.';
    errorEl.classList.remove('hidden');
    titleInput.focus();
    return;
  }
  if (title.length < 3) {
    errorEl.textContent = 'Nama latihan minimal 3 karakter.';
    errorEl.classList.remove('hidden');
    titleInput.focus();
    return;
  }
  errorEl.classList.add('hidden');

  const ok = await saveNewWorkout({
    title,
    category: 'IQ',
    description,
    submitBtn: $('saveIqBtn'),
  });
  if (ok) {
    titleInput.value = '';
    descInput.value = '';
  }
}

async function deleteWorkout(workoutId) {
  try {
    if (store.mode === 'demo') {
      store.workouts = store.workouts.filter((w) => w.id !== workoutId);
      saveDemoState();
    } else {
      const { error } = await supabase.from('workouts').delete().eq('id', workoutId);
      if (error) throw error;
      store.workouts = store.workouts.filter((w) => w.id !== workoutId);
    }

    if (store.selectedWorkoutId === workoutId) {
      timer?.reset();
      store.selectedWorkoutId = store.workouts.find((w) => w.status === 'active')?.id || null;
    }

    renderLatihanTab();
    renderProgressTab();
    showToast('Latihan dihapus.', 'info');
  } catch (err) {
    showToast(err.message || 'Gagal menghapus latihan.', 'error');
  }
}

// ---------- Render Tab 2: PROGRESS (TIMER) ----------
function getSelectedWorkout() {
  const active = store.workouts.filter((w) => w.status === 'active');
  if (active.length === 0) return null;
  return active.find((w) => w.id === store.selectedWorkoutId) || active[0];
}

function renderProgressList(activeWorkouts) {
  $('progressListCount').textContent = `${activeWorkouts.length} latihan siap`;
  const listEl = $('progressWorkoutList');
  listEl.textContent = '';

  activeWorkouts.forEach((w, idx) => {
    const fisikMeta = parseFisikMeta(w);
    const card = document.createElement('div');
    card.className = `progress-workout-card${idx === 0 ? ' is-latest' : ''}`;

    const head = document.createElement('div');
    head.className = 'progress-workout-head';

    if (fisikMeta?.image) {
      const thumb = document.createElement('img');
      thumb.className = 'fisik-thumb';
      thumb.src = fisikMeta.image;
      thumb.alt = w.title;
      head.appendChild(thumb);
    } else {
      const iconBox = document.createElement('span');
      iconBox.className = 'progress-iq-icon';
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', w.category === 'IQ' ? 'brain' : 'dumbbell');
      iconBox.appendChild(icon);
      head.appendChild(iconBox);
    }

    const info = document.createElement('div');
    info.className = 'progress-workout-info';

    const badges = document.createElement('div');
    badges.className = 'progress-workout-badges';

    const catBadge = document.createElement('span');
    catBadge.className = `badge ${w.category === 'IQ' ? 'badge-iq' : 'badge-fisik'}`;
    catBadge.textContent = w.category;
    badges.appendChild(catBadge);

    if (idx === 0) {
      const newBadge = document.createElement('span');
      newBadge.className = 'badge badge-rank';
      newBadge.textContent = 'Terbaru';
      badges.appendChild(newBadge);
    }

    if (fisikMeta) {
      const bonusBadge = document.createElement('span');
      bonusBadge.className = 'badge badge-rank';
      bonusBadge.textContent = `Bonus +${fisikMeta.bonusExp} EXP (≥1 mnt)`;
      badges.appendChild(bonusBadge);
    }

    const title = document.createElement('h3');
    title.className = 'progress-workout-title';
    title.textContent = w.title;

    info.append(badges, title);

    if (w.description) {
      const desc = document.createElement('p');
      desc.className = 'progress-workout-desc';
      desc.textContent = w.description;
      info.appendChild(desc);
    }

    head.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'progress-workout-actions';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn btn-primary';
    const playIcon = document.createElement('i');
    playIcon.setAttribute('data-lucide', 'play');
    const playText = document.createElement('span');
    playText.textContent = 'Mulai Latihan';
    startBtn.append(playIcon, playText);
    startBtn.addEventListener('click', () => {
      if (timer?.isRunning && store.selectedWorkoutId !== w.id) {
        timer.pause();
      }
      store.selectedWorkoutId = w.id;
      repBonusToastShown = false;
      previewMoveIndex = 0;
      guidedMoveIndex = 0;
      guidedMoveStartElapsed = 0;
      lastActiveMoveKey = null;
      progressViewMode = 'timer';
      timer?.reset();
      renderProgressTab();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn';
    delBtn.setAttribute('aria-label', `Hapus latihan ${w.title}`);
    const delIcon = document.createElement('i');
    delIcon.setAttribute('data-lucide', 'trash-2');
    delBtn.appendChild(delIcon);
    delBtn.addEventListener('click', () => deleteWorkout(w.id));

    actions.append(startBtn, delBtn);
    card.append(head, actions);
    listEl.appendChild(card);
  });
}

function triggerMoveSwitchFlash() {
  const visual = $('timerExerciseVisual');
  if (!visual) return;
  visual.classList.remove('move-switch-flash');
  void visual.offsetWidth; // Reflow agar animasi flash bisa terulang
  visual.classList.add('move-switch-flash');
  if (moveFlashTimeoutId !== null) clearTimeout(moveFlashTimeoutId);
  moveFlashTimeoutId = setTimeout(() => {
    visual.classList.remove('move-switch-flash');
    moveFlashTimeoutId = null;
  }, 680);
}

let currentStageMoveName = null;

function pauseExerciseMedia() {
  exerciseAnimator?.stop();
  const video = $('timerExerciseVideo');
  if (video && !video.paused) {
    try { video.pause(); } catch {}
  }
}

function syncExerciseMediaStage(moveName, shouldPlay) {
  const visual = $('timerExerciseVisual');
  const svgHost = $('timerExerciseSvgHost');
  const video = $('timerExerciseVideo');
  const img = $('timerExerciseImage');
  if (!visual || !svgHost || !video || !img) return;

  currentStageMoveName = moveName;
  const media = getExerciseMedia(moveName);

  if (media?.type === 'video') {
    svgHost.classList.add('hidden');
    exerciseAnimator?.stop();
    img.classList.add('hidden');
    visual.classList.remove('is-image-guide');
    video.classList.remove('hidden');
    video.setAttribute('aria-label', `Animasi 3D gerakan ${moveName}`);

    if (video.dataset.src !== media.src) {
      video.dataset.src = media.src;
      video.poster = media.poster || '';
      video.src = media.src;
      video.load();
    }
    if (shouldPlay) {
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
    return;
  }

  if (media?.type === 'image') {
    svgHost.classList.add('hidden');
    exerciseAnimator?.stop();
    video.classList.add('hidden');
    if (!video.paused) video.pause();
    img.classList.remove('hidden');
    visual.classList.add('is-image-guide');
    if (img.dataset.src !== media.src) {
      img.dataset.src = media.src;
      img.src = media.src;
    }
    img.alt = `Panduan gerakan ${moveName}`;
    return;
  }

  // Fallback untuk gerakan lain (Squat, Lari, Sit-up) yang belum punya video 3D
  video.classList.add('hidden');
  if (!video.paused) video.pause();
  img.classList.add('hidden');
  visual.classList.remove('is-image-guide');
  svgHost.classList.remove('hidden');
  svgHost.setAttribute('aria-label', `Animasi gerakan ${moveName}`);
  exerciseAnimator?.setExercise(moveName);
  exerciseAnimator?.setRunning(Boolean(shouldPlay));
}

function renderTimerMovePlaylist(moves, activeIndex, allDone, canPreview, unit) {
  const playlistEl = $('timerMovePlaylist');
  if (!playlistEl) return;
  const safeMoves = Array.isArray(moves) ? moves : [];

  const signature = `${activeIndex}|${allDone ? 1 : 0}|${canPreview ? 1 : 0}|${safeMoves
    .map((m) => `${m.name}:${m.count}:${m.durationSec}`)
    .join(',')}`;
  if (playlistEl.dataset.sig === signature) return;
  playlistEl.dataset.sig = signature;

  playlistEl.textContent = '';
  safeMoves.forEach((m, idx) => {
    const isDone = allDone || idx < activeIndex;
    const isActive = !allDone && idx === activeIndex;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'listitem');
    btn.className = `hw-move-item${isActive ? ' active' : ''}${isDone ? ' done' : ''}${
      canPreview ? ' previewable' : ''
    }`;
    btn.setAttribute('aria-current', isActive ? 'step' : 'false');

    const idxBadge = document.createElement('span');
    idxBadge.className = 'hw-move-index';
    idxBadge.textContent = isDone ? '✓' : String(idx + 1);

    const nameEl = document.createElement('span');
    nameEl.textContent = m.count > 0 ? `${m.name} (${m.count} ${unit})` : m.name;

    const durEl = document.createElement('span');
    durEl.className = 'hw-move-dur';
    durEl.textContent = `${m.durationSec || DEFAULT_MOVE_DURATION_SECONDS}d`;

    btn.append(idxBadge, nameEl, durEl);

    if (canPreview) {
      btn.addEventListener('click', () => {
        previewMoveIndex = idx;
        updateTimerControlsUI(
          timer?.getElapsedSeconds() || 0,
          calcExpFromSeconds(timer?.getElapsedSeconds() || 0, { enforceMin: false }),
          Boolean(timer?.isRunning)
        );
      });
    } else {
      btn.disabled = true;
    }

    playlistEl.appendChild(btn);
  });
}

function updateGuidedMoveUI(current, fisikMeta, elapsedSeconds, isRunning) {
  if (!fisikMeta) return;
  const moves =
    Array.isArray(fisikMeta.moves) && fisikMeta.moves.length > 0
      ? fisikMeta.moves
      : [
          {
            name: fisikMeta.exerciseKey || 'Push-up',
            count: fisikMeta.target || 0,
            durationSec: DEFAULT_MOVE_DURATION_SECONDS,
          },
        ];

  const moveState = computeGuidedMoveState(
    moves,
    elapsedSeconds,
    guidedMoveIndex,
    guidedMoveStartElapsed
  );
  const canPreview = elapsedSeconds === 0 && !isRunning;

  if (canPreview) {
    guidedMoveIndex = 0;
    guidedMoveStartElapsed = 0;
  } else {
    guidedMoveIndex = moveState.index;
    guidedMoveStartElapsed = moveState.stepStartElapsed;
    previewMoveIndex = moveState.index;
  }
  const displayIdx = canPreview
    ? Math.max(0, Math.min(moves.length - 1, previewMoveIndex))
    : moveState.index;
  const displayMove = moves[displayIdx] || moves[0];
  const displayNext = displayIdx + 1 < moves.length ? moves[displayIdx + 1] : null;
  const displayDur = displayMove.durationSec || DEFAULT_MOVE_DURATION_SECONDS;
  const displayRemaining = canPreview ? displayDur : moveState.stepRemaining;
  const displayPercent = canPreview ? 0 : moveState.stepPercent;
  const allDone = !canPreview && moveState.allDone;

  // Simpan nama gerakan aktif untuk sinkronisasi video 3D / gambar / fallback SVG
  currentStageMoveName = displayMove.name;
  const shouldPlayMove =
    Boolean(isRunning) && store.activeTab === 'progress' && progressViewMode === 'timer';
  syncExerciseMediaStage(displayMove.name, shouldPlayMove);

  // Deteksi pergantian gerakan otomatis (mis. 00:30 Knee Push-up -> Incline Push-up)
  const activeKey = `${current?.id || 'w'}:${displayIdx}:${displayMove.name}`;
  if (isRunning && elapsedSeconds > 0 && !allDone) {
    if (lastActiveMoveKey && lastActiveMoveKey !== activeKey) {
      triggerMoveSwitchFlash();
      showToast(`Ganti Gerakan: ${displayMove.name} (${displayDur} detik)!`, 'info');
    }
    lastActiveMoveKey = activeKey;
  } else if (elapsedSeconds === 0) {
    lastActiveMoveKey = `${current?.id || 'w'}:0:${moves[0].name}`;
  }

  const stepBadge = $('timerMoveStepBadge');
  if (stepBadge) {
    stepBadge.textContent = allDone ? 'SELESAI' : `GERAKAN ${displayIdx + 1}/${moves.length}`;
    stepBadge.classList.toggle('done', allDone);
  }

  const countdownBadge = $('timerMoveCountdownBadge');
  if (countdownBadge) {
    const mm = String(Math.floor(displayRemaining / 60)).padStart(2, '0');
    const ss = String(displayRemaining % 60).padStart(2, '0');
    countdownBadge.textContent = `${mm}:${ss}`;
  }

  const activeNameEl = $('timerActiveMoveName');
  if (activeNameEl) {
    activeNameEl.textContent = displayMove.name;
  }

  const activeMetaEl = $('timerActiveMoveMeta');
  if (activeMetaEl) {
    const unit = fisikMeta.unit || 'Rep';
    const countLabel = displayMove.count > 0 ? `${displayMove.count} ${unit}` : `${displayDur} detik`;
    if (allDone) {
      activeMetaEl.textContent = 'Semua gerakan selesai! Tekan Selesaikan Latihan.';
    } else if (displayNext) {
      activeMetaEl.textContent = `${countLabel} • Berikutnya: ${displayNext.name}`;
    } else {
      activeMetaEl.textContent = `${countLabel} • Gerakan terakhir!`;
    }
  }

  const progressFill = $('timerMoveProgressFill');
  if (progressFill) {
    progressFill.style.width = `${displayPercent.toFixed(1)}%`;
  }

  renderTimerMovePlaylist(moves, displayIdx, allDone, canPreview, fisikMeta.unit || 'Rep');

  return {
    moves,
    displayIdx,
    displayMove,
    displayNext,
    hasNextMove: displayIdx < moves.length - 1,
    allDone,
  };
}

function renderProgressTab() {
  const active = store.workouts.filter((w) => w.status === 'active');
  const listViewEl = $('progressListView');
  const emptyEl = $('progressEmpty');
  const cardEl = $('progressTimerCard');

  if (active.length === 0) {
    ringScene?.stop();
    pauseExerciseMedia();
    listViewEl.classList.add('hidden');
    cardEl.classList.add('hidden');
    emptyEl.classList.remove('hidden');
    renderWorkoutHistory();
    return;
  }

  emptyEl.classList.add('hidden');

  if (progressViewMode !== 'timer') {
    ringScene?.stop();
    pauseExerciseMedia();
    cardEl.classList.add('hidden');
    listViewEl.classList.remove('hidden');
    renderProgressList(active);
    renderWorkoutHistory();
    refreshIcons();
    return;
  }

  const current = getSelectedWorkout();
  store.selectedWorkoutId = current.id;

  listViewEl.classList.add('hidden');
  cardEl.classList.remove('hidden');

  const badge = $('timerCategoryBadge');
  badge.className = `badge ${current.category === 'IQ' ? 'badge-iq' : 'badge-fisik'}`;
  badge.textContent = current.category === 'IQ' ? 'Kategori IQ' : 'Kategori Fisik';
  $('timerWorkoutTitle').textContent = current.title;
  $('timerWorkoutDesc').textContent = current.description || 'Fokus dan selesaikan dengan konsisten.';

  const fisikMeta = parseFisikMeta(current);
  const targetBox = $('timerFisikTargetBox');
  const exerciseVisual = $('timerExerciseVisual');
  if (fisikMeta) {
    targetBox?.classList.remove('hidden');
    exerciseVisual?.classList.remove('hidden');
    $('timerFisikTargetText').textContent = `${fisikMeta.target} ${fisikMeta.unit} • +${fisikMeta.bonusExp} EXP`;
  } else {
    targetBox?.classList.add('hidden');
    exerciseVisual?.classList.add('hidden');
    exerciseVisual?.classList.remove('is-animating', 'is-image-guide');
    pauseExerciseMedia();
  }

  const activeRing = ensureRingScene();
  activeRing?.setCategory(current.category);
  if (store.activeTab === 'progress') {
    activeRing?.start();
  }
  updateTimerControlsUI(
    timer?.getElapsedSeconds() || 0,
    calcExpFromSeconds(timer?.getElapsedSeconds() || 0, { enforceMin: false }),
    Boolean(timer?.isRunning)
  );
  renderWorkoutHistory();
  refreshIcons();
}

function updateTimerControlsUI(elapsedSeconds, liveExp, isRunning) {
  const current = getSelectedWorkout();
  const fisikMeta = parseFisikMeta(current);
  const repUnlocked = Boolean(fisikMeta) && elapsedSeconds >= MIN_REP_BONUS_SECONDS;
  const bonusExp = repUnlocked ? fisikMeta.bonusExp : 0;

  let guidedState = null;
  if (fisikMeta) {
    guidedState = updateGuidedMoveUI(current, fisikMeta, elapsedSeconds, isRunning);
  } else if (elapsedSeconds === 0 && !isRunning) {
    guidedMoveIndex = 0;
    guidedMoveStartElapsed = 0;
  }

  // Toggle visual gerakan 3D / gambar / SVG strictly while timer runs on Tab Progress
  const exerciseVisual = $('timerExerciseVisual');
  const motionTag = $('timerExerciseMotionTag');
  const shouldAnimate =
    Boolean(fisikMeta) &&
    Boolean(isRunning) &&
    store.activeTab === 'progress' &&
    progressViewMode === 'timer';
  exerciseVisual?.classList.toggle('is-animating', shouldAnimate);
  motionTag?.classList.toggle('hidden', !shouldAnimate);
  if (!fisikMeta) {
    pauseExerciseMedia();
  } else if (!shouldAnimate && currentStageMoveName) {
    syncExerciseMediaStage(currentStageMoveName, false);
  }

  if (elapsedSeconds === 0) {
    repBonusToastShown = false;
  }

  // Auto-ceklis status Target Repetisi (non-clickable, terbuka otomatis di >= 60 detik)
  if (fisikMeta) {
    const statusEl = $('timerRepsStatus');
    const statusLabel = $('timerRepsStatusLabel');
    const statusBadge = $('timerRepsBonusBadge');
    const indicator = statusEl?.querySelector('.rep-check-indicator');

    if (statusEl) {
      statusEl.classList.toggle('checked', repUnlocked);
      statusEl.classList.toggle('pending', !repUnlocked);
    }
    if (statusBadge) {
      statusBadge.className = `badge ${repUnlocked ? 'badge-fisik' : 'badge-rank'}`;
      statusBadge.textContent = `+${fisikMeta.bonusExp} EXP`;
    }
    if (repUnlocked) {
      if (statusLabel) statusLabel.textContent = 'Target Repetisi Tercapai (Auto Ceklis)';
      if (indicator && indicator.dataset.state !== 'checked') {
        indicator.dataset.state = 'checked';
        indicator.textContent = '';
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', 'check');
        indicator.appendChild(icon);
        refreshIcons();
      }
      if (!repBonusToastShown) {
        repBonusToastShown = true;
        showToast(`1 menit tercapai! Bonus Repetisi +${fisikMeta.bonusExp} EXP terbuka.`, 'success');
      }
    } else {
      const remaining = Math.max(1, MIN_REP_BONUS_SECONDS - elapsedSeconds);
      if (statusLabel) statusLabel.textContent = `Target Repetisi (Auto ceklis dalam ${remaining}d)`;
      if (indicator && indicator.dataset.state !== 'pending') {
        indicator.dataset.state = 'pending';
        indicator.textContent = '';
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', 'clock');
        indicator.appendChild(icon);
        refreshIcons();
      }
    }
  }

  $('timerDisplay').textContent = formatTimerClock(elapsedSeconds);
  $('timerLiveExp').textContent = `+${liveExp + bonusExp} EXP`;

  const bonusHintEl = $('timerBonusHint');
  if (bonusHintEl) {
    if (fisikMeta) {
      bonusHintEl.classList.remove('hidden');
      if (repUnlocked) {
        bonusHintEl.classList.remove('muted');
        bonusHintEl.textContent = `Waktu +${liveExp} • Rep +${fisikMeta.bonusExp}`;
      } else {
        bonusHintEl.classList.add('muted');
        bonusHintEl.textContent = 'Bonus Rep auto ceklis di 01:00';
      }
    } else {
      bonusHintEl.classList.add('hidden');
    }
  }

  const stateLabel = $('timerStateLabel');
  const antiCheatPill = $('antiCheatPill');
  const antiCheatText = $('antiCheatText');
  const dot = antiCheatPill?.querySelector('.anti-cheat-dot');

  const toggleBtn = $('timerToggleBtn');
  const surrenderBtn = $('timerSurrenderBtn');
  const completeBtn = $('timerCompleteBtn');

  ringScene?.setRunning(isRunning);

  const setToggleState = (mode, label, iconName, btnClass) => {
    if (!toggleBtn) return;
    if (toggleBtn.dataset.mode === mode) return;
    toggleBtn.dataset.mode = mode;
    toggleBtn.className = `btn ${btnClass}`;
    toggleBtn.textContent = '';
    const ic = document.createElement('i');
    ic.setAttribute('data-lucide', iconName);
    const sp = document.createElement('span');
    sp.textContent = label;
    toggleBtn.append(ic, sp);
    refreshIcons();
  };

  const setCompleteButtonState = (mode, label, iconName, btnClass) => {
    if (!completeBtn) return;
    if (completeBtn.dataset.mode === mode) return;
    completeBtn.dataset.mode = mode;
    completeBtn.className = `btn ${btnClass}`;
    completeBtn.textContent = '';
    const ic = document.createElement('i');
    ic.setAttribute('data-lucide', iconName);
    const sp = document.createElement('span');
    sp.textContent = label;
    completeBtn.append(ic, sp);
    refreshIcons();
  };

  const showNextMoveBtn = Boolean(fisikMeta && guidedState?.hasNextMove);
  if (showNextMoveBtn) {
    setCompleteButtonState(
      'next-move',
      'Gerakan Berikutnya',
      'skip-forward',
      'btn-primary btn-span-2'
    );
  } else {
    setCompleteButtonState(
      'complete',
      'Selesaikan Latihan',
      'check-circle-2',
      'btn-success btn-span-2'
    );
  }

  if (isRunning) {
    stateLabel.textContent = 'Sedang Berjalan';
    antiCheatPill.className = 'anti-cheat-pill running';
    antiCheatText.textContent = 'Anti-Cheat Aktif';
    dot?.classList.add('pulse-dot');
    setToggleState('pause', 'Jeda', 'pause', 'btn-warning');
    surrenderBtn.disabled = false;
    completeBtn.disabled = showNextMoveBtn ? false : elapsedSeconds < MIN_VALID_DURATION_SECONDS;
  } else if (elapsedSeconds > 0) {
    stateLabel.textContent = 'Dijeda Sementara';
    antiCheatPill.className = 'anti-cheat-pill paused';
    antiCheatText.textContent = 'Timer Dijeda';
    dot?.classList.remove('pulse-dot');
    setToggleState('resume', 'Lanjutkan', 'play', 'btn-primary');
    surrenderBtn.disabled = false;
    completeBtn.disabled = showNextMoveBtn ? false : elapsedSeconds < MIN_VALID_DURATION_SECONDS;
  } else {
    stateLabel.textContent = 'Siap Dimulai';
    antiCheatPill.className = 'anti-cheat-pill';
    antiCheatText.textContent = 'Siaga Anti-Cheat';
    dot?.classList.remove('pulse-dot');
    setToggleState('start', 'Mulai', 'play', 'btn-primary');
    surrenderBtn.disabled = true;
    completeBtn.disabled = true;
  }
}

function handleAdvanceOrCompleteWorkout() {
  const current = getSelectedWorkout();
  const fisikMeta = parseFisikMeta(current);
  const moves = fisikMeta?.moves || [];
  const elapsed = timer?.getElapsedSeconds() || 0;
  const isRunning = Boolean(timer?.isRunning);

  if (fisikMeta && moves.length > 0 && guidedMoveIndex < moves.length - 1) {
    if (!isRunning && elapsed === 0) return;
    guidedMoveIndex += 1;
    guidedMoveStartElapsed = elapsed;
    updateTimerControlsUI(
      elapsed,
      calcExpFromSeconds(elapsed, { enforceMin: false }),
      isRunning
    );
    return;
  }

  handleCompleteWorkout();
}

function getProjectedSessionExp(workout, durationSeconds) {
  const timeExp = calcExpFromSeconds(durationSeconds, { enforceMin: true });
  const fisikMeta = parseFisikMeta(workout);
  const repUnlocked = Boolean(fisikMeta) && durationSeconds >= MIN_REP_BONUS_SECONDS;
  const repBonusExp = repUnlocked ? fisikMeta.bonusExp : 0;
  return {
    timeExp,
    fisikMeta,
    repUnlocked,
    repBonusExp,
    normalExp: timeExp + repBonusExp,
  };
}

function openSurrenderModal() {
  const workout = getSelectedWorkout();
  if (!workout || !timer) return;
  const elapsed = timer.getElapsedSeconds();
  if (elapsed <= 0) return;

  timer.pause();
  const { normalExp } = getProjectedSessionExp(workout, elapsed);
  const penaltyExp = calcSurrenderExp(normalExp);

  $('surrenderPenaltyText').textContent =
    normalExp > 0
      ? `EXP yang didapat akan dipotong -50% (dari +${normalExp} EXP menjadi +${penaltyExp} EXP) dan sesi dicatat dengan status Menyerah.`
      : 'Sesi ini akan dihentikan dan dicatat dengan status Menyerah (+0 EXP karena durasi belum mencapai 10 detik).';

  $('surrenderModalBackdrop').classList.remove('hidden');
  refreshIcons();
}

async function finalizeWorkoutSession({ surrendered = false } = {}) {
  const workout = getSelectedWorkout();
  if (!workout || !timer) return;

  timer.pause();
  const rawElapsed = timer.getElapsedSeconds();
  const durationSeconds = surrendered ? Math.max(1, rawElapsed) : rawElapsed;

  if (!surrendered && durationSeconds < MIN_VALID_DURATION_SECONDS) {
    showToast(`Durasi minimal ${MIN_VALID_DURATION_SECONDS} detik untuk memperoleh EXP.`, 'warning');
    return;
  }

  const completeBtn = $('timerCompleteBtn');
  const confirmSurrenderBtn = $('confirmSurrenderBtn');
  completeBtn.disabled = true;
  if (confirmSurrenderBtn) confirmSurrenderBtn.disabled = true;

  const { timeExp, fisikMeta, repUnlocked, repBonusExp, normalExp } = getProjectedSessionExp(
    workout,
    durationSeconds
  );
  const expEarned = surrendered ? calcSurrenderExp(normalExp) : normalExp;
  const baseDesc = fisikMeta
    ? `Target: ${fisikMeta.target} ${fisikMeta.unit} (${repUnlocked ? 'Tercapai ≥1 mnt' : 'Belum 1 mnt'}) • Waktu +${timeExp} EXP${repBonusExp > 0 ? ` + Bonus Rep +${repBonusExp} EXP` : ''}`
    : workout.description || '';
  const sessionDescription = surrendered
    ? `${baseDesc ? `${baseDesc} • ` : ''}Status: Menyerah (-50% EXP)`
    : baseDesc;

  const prevTotalExp = Math.max(0, Number(store.profile?.total_exp) || 0);
  const prevDuration = Math.max(0, Number(store.profile?.total_duration_seconds) || 0);
  const prevLevel = getLevelProgress(prevTotalExp).level;
  const prevRank = getRankInfo(prevLevel).rank;

  const newTotalExp = prevTotalExp + expEarned;
  const newDuration = prevDuration + durationSeconds;
  const newLevel = getLevelProgress(newTotalExp).level;
  const newRankInfo = getRankInfo(newLevel);
  const completedAt = new Date().toISOString();

  try {
    let savedSession = null;

    if (store.mode === 'demo') {
      savedSession = {
        id: `demo-s-${Date.now()}`,
        workout_id: workout.id,
        user_id: store.user.id,
        title: workout.title,
        category: workout.category,
        description: sessionDescription,
        status: surrendered ? 'surrendered' : 'completed',
        duration_seconds: durationSeconds,
        exp_earned: expEarned,
        completed_at: completedAt,
      };
      store.sessions.unshift(savedSession);
      const targetW = store.workouts.find((w) => w.id === workout.id);
      if (targetW) targetW.status = 'completed';

      store.profile = {
        ...store.profile,
        total_exp: newTotalExp,
        total_duration_seconds: newDuration,
        updated_at: completedAt,
      };
      saveDemoState();
    } else {
      const { data: sessData, error: sessError } = await supabase
        .from('workout_sessions')
        .insert({
          workout_id: workout.id,
          user_id: store.user.id,
          title: workout.title,
          category: workout.category,
          description: sessionDescription || null,
          duration_seconds: durationSeconds,
          exp_earned: expEarned,
          completed_at: completedAt,
        })
        .select()
        .single();
      if (sessError) throw sessError;
      savedSession = sessData;

      const { error: wError } = await supabase
        .from('workouts')
        .update({ status: 'completed' })
        .eq('id', workout.id);
      if (wError) throw wError;

      const { data: profData, error: profError } = await supabase
        .from('profiles')
        .update({
          total_exp: newTotalExp,
          total_duration_seconds: newDuration,
          updated_at: completedAt,
        })
        .eq('id', store.user.id)
        .select()
        .single();
      if (profError) throw profError;

      store.sessions.unshift(savedSession);
      const targetW = store.workouts.find((w) => w.id === workout.id);
      if (targetW) targetW.status = 'completed';
      store.profile = profData;
      persistCurrentUserCache();
    }

    timer.reset();
    repBonusToastShown = false;
    previewMoveIndex = 0;
    guidedMoveIndex = 0;
    guidedMoveStartElapsed = 0;
    lastActiveMoveKey = null;
    progressViewMode = 'list';
    store.selectedWorkoutId = store.workouts.find((w) => w.status === 'active')?.id || null;
    $('surrenderModalBackdrop')?.classList.add('hidden');

    renderAllTabs();
    loadLeaderboard({ silent: true, showSkeleton: false });

    if (surrendered) {
      showToast(
        `Latihan dihentikan (Menyerah). Diperoleh +${expEarned} EXP (-50% penalti).`,
        'warning'
      );
    } else {
      openCelebrationModal({
        workoutTitle: workout.title,
        durationSeconds,
        expEarned,
        timeExp,
        repBonusExp,
        hasBreakdown: Boolean(fisikMeta),
        leveledUp: newLevel > prevLevel,
        rankedUp: newRankInfo.rank !== prevRank,
        newLevel,
        newRankInfo,
      });
    }
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan sesi latihan.', 'error');
    completeBtn.disabled = false;
  } finally {
    if (confirmSurrenderBtn) confirmSurrenderBtn.disabled = false;
  }
}

async function handleCompleteWorkout() {
  await finalizeWorkoutSession({ surrendered: false });
}

function openCelebrationModal({
  workoutTitle,
  durationSeconds,
  expEarned,
  timeExp = 0,
  repBonusExp = 0,
  hasBreakdown = false,
  leveledUp,
  rankedUp,
  newLevel,
  newRankInfo,
}) {
  $('celebrationTitle').textContent = rankedUp
    ? `Rank Up ke ${newRankInfo.rank}!`
    : leveledUp
      ? `Level Up ke LV ${newLevel}!`
      : 'Latihan Selesai!';

  $('celebrationExp').textContent = `+${expEarned} EXP`;
  $('celebrationSummary').textContent = `"${workoutTitle}" selesai dalam ${formatDurationCompact(
    durationSeconds
  )}.`;

  const breakdownEl = $('celebrationBreakdown');
  if (hasBreakdown) {
    breakdownEl.classList.remove('hidden');
    $('celebrationTimeExp').textContent = `+${timeExp} EXP`;
    $('celebrationRepBonusExp').textContent = `+${repBonusExp} EXP`;
  } else {
    breakdownEl.classList.add('hidden');
  }

  const pill = $('celebrationLevelUpPill');
  const pillText = $('celebrationLevelUpText');
  if (rankedUp) {
    pillText.textContent = `Promosi! Rank ${newRankInfo.rank} (${newRankInfo.label}) • LV ${newLevel}`;
    pill.classList.remove('hidden');
  } else if (leveledUp) {
    pillText.textContent = `Selamat! Kamu mencapai Level ${newLevel}`;
    pill.classList.remove('hidden');
  } else {
    pill.classList.add('hidden');
  }

  $('celebrationModalBackdrop').classList.remove('hidden');
  refreshIcons();
  ensureCelebrationScene()?.triggerBurst(leveledUp || rankedUp);
}

// ---------- Helper Periode & Auto-Refresh Leaderboard ----------
function updateRankPeriodUI(now = new Date()) {
  const range = getPeriodRangeWib(leaderboardPeriod, now);
  const subtitleEl = $('rankPeriodSubtitle');
  if (subtitleEl) {
    subtitleEl.textContent =
      range.period === 'day'
        ? t('rank.subDay')
        : range.period === 'year'
        ? t('rank.subYear')
        : t('rank.subMonth');
  }

  document.querySelectorAll('#rankPeriodFilter .rank-period-btn').forEach((btn) => {
    const active = btn.dataset.period === range.period;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function setLeaderboardPeriod(period) {
  const normalized = period === 'day' || period === 'year' ? period : 'month';
  if (leaderboardPeriod === normalized) return;
  leaderboardPeriod = normalized;
  updateRankPeriodUI(new Date());
  loadLeaderboard({ showSkeleton: true });
}

function stopLeaderboardAutoRefresh() {
  if (leaderboardAutoRefreshId !== null) {
    clearInterval(leaderboardAutoRefreshId);
    leaderboardAutoRefreshId = null;
  }
}

function startLeaderboardAutoRefresh() {
  stopLeaderboardAutoRefresh();
  if (store.activeTab !== 'rank' || document.hidden) return;
  leaderboardAutoRefreshId = window.setInterval(() => {
    if (store.activeTab === 'rank' && !document.hidden) {
      loadLeaderboard({ silent: true, showSkeleton: false });
    } else {
      stopLeaderboardAutoRefresh();
    }
  }, LEADERBOARD_AUTO_REFRESH_MS);
}

// ---------- Render Tab 1: RANK (LEADERBOARD) ----------
async function loadLeaderboard({ silent = false, showSkeleton = true } = {}) {
  const fetchSeq = ++leaderboardFetchSeq;
  const now = new Date();
  const range = getPeriodRangeWib(leaderboardPeriod, now);
  updateRankPeriodUI(now);

  const skeleton = $('leaderboardSkeleton');
  const podiumEl = $('podiumGrid');
  const listEl = $('leaderboardList');
  const emptyEl = $('leaderboardEmpty');

  let effectiveShowSkeleton = showSkeleton;
  if (showSkeleton) {
    const cachedRows = loadLeaderboardCache(leaderboardPeriod);
    if (cachedRows) {
      skeleton.classList.add('hidden');
      emptyEl.classList.add('hidden');
      store.leaderboard = cachedRows;
      renderLeaderboard(cachedRows);
      effectiveShowSkeleton = false;
    } else {
      skeleton.classList.remove('hidden');
      podiumEl.textContent = '';
      listEl.textContent = '';
      emptyEl.classList.add('hidden');
    }
  }

  try {
    const botRows = getDailyBots(now, leaderboardPeriod);
    let realRows = [];

    if (store.mode === 'demo') {
      const calcDemoPeriod = (sessionsList = []) => {
        let exp = 0;
        let duration = 0;
        for (const s of sessionsList) {
          const ts = new Date(s.completed_at).getTime();
          if (Number.isFinite(ts) && ts >= range.startMs) {
            exp += Math.max(0, Number(s.exp_earned) || 0);
            duration += Math.max(0, Number(s.duration_seconds) || 0);
          }
        }
        return { exp, duration };
      };

      const candidates = [store.profile, ...(store.demoOpponents || [])].filter(Boolean);
      realRows = candidates.map((p) => {
        const isMe = store.user && p.id === store.user.id;
        const srcSessions = isMe ? store.sessions : store.demoOpponentSessions?.[p.id] || [];
        const pt = calcDemoPeriod(srcSessions);
        return {
          ...p,
          period_exp: pt.exp,
          period_duration_seconds: pt.duration,
        };
      });
    } else if (supabase && isSupabaseConfigured()) {
      try {
        const [profilesRes, sessionsRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, full_name, avatar_url, birth_year, total_exp, total_duration_seconds')
            .order('total_duration_seconds', { ascending: false })
            .limit(100),
          supabase
            .from('workout_sessions')
            .select('user_id, duration_seconds, exp_earned, completed_at')
            .gte('completed_at', range.startIso)
            .limit(1000),
        ]);
        if (profilesRes.error) throw profilesRes.error;
        if (sessionsRes.error) throw sessionsRes.error;

        const periodMap = new Map();
        for (const s of sessionsRes.data || []) {
          if (!s || !s.user_id) continue;
          const prev = periodMap.get(s.user_id) || { exp: 0, duration: 0 };
          prev.exp += Math.max(0, Number(s.exp_earned) || 0);
          prev.duration += Math.max(0, Number(s.duration_seconds) || 0);
          periodMap.set(s.user_id, prev);
        }

        realRows = (profilesRes.data || []).map((p) => {
          const pt = periodMap.get(p.id) || { exp: 0, duration: 0 };
          return {
            ...p,
            period_exp: pt.exp,
            period_duration_seconds: pt.duration,
          };
        });
      } catch (err) {
        if (!silent && !isGuestMode()) {
          showToast(err.message || 'Gagal memuat pemain online. Menampilkan rival harian.', 'warning');
        }
      }
    }

    if (fetchSeq !== leaderboardFetchSeq) return;

    // Gabungkan pemain asli (Supabase) + 10 bot harian, hindari duplikasi ID
    const byId = new Map();
    for (const r of realRows) {
      if (r && r.id) byId.set(r.id, r);
    }
    for (const b of botRows) {
      if (!byId.has(b.id)) byId.set(b.id, b);
    }

    const rows = Array.from(byId.values()).sort((a, b) => {
      const durDiff =
        Number(b.period_duration_seconds || 0) - Number(a.period_duration_seconds || 0);
      if (durDiff !== 0) return durDiff;
      const expDiff = Number(b.period_exp || 0) - Number(a.period_exp || 0);
      if (expDiff !== 0) return expDiff;
      const totalExpDiff = Number(b.total_exp || 0) - Number(a.total_exp || 0);
      if (totalExpDiff !== 0) return totalExpDiff;
      return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'id');
    });

    store.leaderboard = rows;
    saveLeaderboardCache(leaderboardPeriod, rows);
    renderLeaderboard(rows);
  } catch (err) {
    if (fetchSeq !== leaderboardFetchSeq) return;
    if (!silent && !isGuestMode()) {
      showToast(err.message || 'Gagal memuat papan peringkat.', 'error');
    }
    if (effectiveShowSkeleton) {
      emptyEl.classList.remove('hidden');
    }
  } finally {
    if (fetchSeq === leaderboardFetchSeq && effectiveShowSkeleton) {
      skeleton.classList.add('hidden');
    }
  }
}

function renderLeaderboard(rows) {
  lastLeaderboardRows = Array.isArray(rows) ? rows : [];
  const podiumEl = $('podiumGrid');
  const listEl = $('leaderboardList');
  const emptyEl = $('leaderboardEmpty');

  podiumEl.textContent = '';
  listEl.textContent = '';

  if (!Array.isArray(rows) || rows.length === 0) {
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  // Urutan visual podium: #2 (kiri), #1 (tengah), #3 (kanan)
  const top3 = rows.slice(0, 3);
  const podiumOrder = [
    { data: top3[1], rankNum: 2 },
    { data: top3[0], rankNum: 1 },
    { data: top3[2], rankNum: 3 },
  ];

  for (const slot of podiumOrder) {
    if (!slot.data) {
      const spacer = document.createElement('div');
      podiumEl.appendChild(spacer);
      continue;
    }

    const p = slot.data;
    const lv = getLevelProgress(p.total_exp).level;
    const r = getRankInfo(lv);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `podium-card pos-${slot.rankNum}`;
    card.addEventListener('click', () => openPlayerDetailSheet(p));

    const crown = document.createElement('span');
    crown.className = 'podium-crown';
    crown.textContent = `#${slot.rankNum}`;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    const isSlotMe = Boolean(store.user && p.id === store.user.id);
    renderAvatarElement(avatar, p.full_name, p.avatar_url, {
      id: p.id,
      isCurrentUser: isSlotMe,
      avatarBg: p.avatar_bg,
    });

    const name = document.createElement('span');
    name.className = 'podium-name';
    name.textContent = p.full_name || 'Player';

    const time = document.createElement('span');
    time.className = 'podium-time';
    time.textContent = formatDurationCompact(p.period_duration_seconds);

    const exp = document.createElement('span');
    exp.className = 'podium-exp';
    exp.textContent = `${Number(p.period_exp || 0).toLocaleString('id-ID')} EXP`;

    const rankLabel = document.createElement('span');
    rankLabel.className = 'podium-rank-label';
    rankLabel.textContent = `Rank ${r.rank} • ${translateRankLabel(r.label)}`;

    card.append(crown, avatar, name, time, exp, rankLabel);
    podiumEl.appendChild(card);
  }

  // Daftar seluruh peringkat (tampilkan semua #1 ke bawah bila <= 3 atau #4+ bila ada)
  const listRows = rows.length > 3 ? rows.slice(3) : rows;
  const startPos = rows.length > 3 ? 4 : 1;

  listRows.forEach((p, idx) => {
    const pos = startPos + idx;
    const lv = getLevelProgress(p.total_exp).level;
    const r = getRankInfo(lv);
    const isMe = store.user && p.id === store.user.id;

    const row = document.createElement('button');
    row.type = 'button';
    row.className = `leader-row${isMe ? ' is-me' : ''}`;
    row.addEventListener('click', () => openPlayerDetailSheet(p));

    const posEl = document.createElement('span');
    posEl.className = 'leader-position';
    posEl.textContent = `#${pos}`;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    renderAvatarElement(avatar, p.full_name, p.avatar_url, {
      id: p.id,
      isCurrentUser: isMe,
      avatarBg: p.avatar_bg,
    });

    const info = document.createElement('div');
    info.className = 'leader-info';

    const name = document.createElement('span');
    name.className = 'leader-name';
    name.textContent = isMe ? `${p.full_name}${t('rank.youSuffix')}` : p.full_name || 'Player';

    const sub = document.createElement('div');
    sub.className = 'leader-sub';

    const badge = document.createElement('span');
    badge.className = 'badge badge-rank';
    badge.style.borderColor = r.color;
    badge.style.color = r.color;
    badge.textContent = `Rank ${r.rank} • ${translateRankLabel(r.label)}`;

    const lvText = document.createElement('span');
    lvText.textContent = `LV ${lv}`;

    sub.append(badge, lvText);
    info.append(name, sub);

    const stats = document.createElement('div');
    stats.className = 'leader-stats';

    const time = document.createElement('span');
    time.className = 'leader-time';
    time.textContent = formatDurationCompact(p.period_duration_seconds);

    const exp = document.createElement('span');
    exp.className = 'leader-exp';
    exp.textContent = `${Number(p.period_exp || 0).toLocaleString('id-ID')} EXP`;

    stats.append(time, exp);
    row.append(posEl, avatar, info, stats);
    listEl.appendChild(row);
  });
}

async function openPlayerDetailSheet(player) {
  const backdrop = $('playerSheetBackdrop');
  const loading = $('sheetLoading');
  const listEl = $('sheetSessionList');
  const emptyEl = $('sheetEmptyText');

  const lv = getLevelProgress(player.total_exp).level;
  const r = getRankInfo(lv);

  const now = new Date();
  const range = getPeriodRangeWib(leaderboardPeriod, now);
  const isSheetMe = Boolean(store.user && player.id === store.user.id);
  renderAvatarElement($('sheetPlayerAvatar'), player.full_name, player.avatar_url, {
    id: player.id,
    isCurrentUser: isSheetMe,
    avatarBg: player.avatar_bg,
  });
  const periodText =
    range.period === 'day'
      ? t('rank.periodLabelDay')
      : range.period === 'year'
      ? t('rank.periodLabelYear')
      : t('rank.periodLabelMonth');
  $('sheetPlayerName').textContent = player.full_name || 'Player';
  $('sheetPlayerMeta').textContent = `Rank ${r.rank} • ${translateRankLabel(r.label)} • ${periodText}: ${formatDurationCompact(
    player.period_duration_seconds
  )} (${Number(player.period_exp || 0).toLocaleString('id-ID')} EXP)`;

  listEl.textContent = '';
  emptyEl.classList.add('hidden');
  loading.classList.remove('hidden');
  backdrop.classList.remove('hidden');

  try {
    let sessions = [];
    if (player.is_bot) {
      sessions = getBotSessions(player.id, now, leaderboardPeriod);
    } else if (store.mode === 'demo') {
      const baseSessions =
        store.user && player.id === store.user.id
          ? store.sessions
          : store.demoOpponentSessions[player.id] || [];
      sessions = baseSessions.filter((s) => new Date(s.completed_at).getTime() >= range.startMs);
    } else {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, title, category, description, duration_seconds, exp_earned, completed_at')
        .eq('user_id', player.id)
        .gte('completed_at', range.startIso)
        .order('completed_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      sessions = data || [];
    }

    if (sessions.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }

    for (const s of sessions) {
      const item = document.createElement('div');
      item.className = 'session-item';

      const top = document.createElement('div');
      top.className = 'session-top';

      const title = document.createElement('span');
      title.className = 'session-title';
      title.textContent = s.title;

      const badge = document.createElement('span');
      badge.className = `badge ${s.category === 'IQ' ? 'badge-iq' : 'badge-fisik'}`;
      badge.textContent = s.category === 'IQ' ? t('cat.iq') : t('cat.fisik');

      top.append(title, badge);
      item.appendChild(top);

      if (s.description) {
        const desc = document.createElement('p');
        desc.className = 'session-desc';
        desc.textContent = s.description;
        item.appendChild(desc);
      }

      const meta = document.createElement('div');
      meta.className = 'session-meta';

      const durExp = document.createElement('span');
      const strongExp = document.createElement('strong');
      strongExp.textContent = `+${Number(s.exp_earned || 0)} EXP`;
      durExp.textContent = `${formatDurationCompact(s.duration_seconds)} • `;
      durExp.appendChild(strongExp);

      const date = document.createElement('span');
      date.textContent = formatDateTimeID(s.completed_at);

      meta.append(durExp, date);
      item.appendChild(meta);
      listEl.appendChild(item);
    }
  } catch (err) {
    showToast(err.message || 'Gagal memuat detail aktivitas player.', 'error');
    emptyEl.classList.remove('hidden');
  } finally {
    loading.classList.add('hidden');
  }
}

// ---------- Render Tab 5: PROFIL ----------
function updateAgeCalculation() {
  const input = $('profileBirthYearInput');
  const display = $('profileAgeDisplay');
  const errorEl = $('profileBirthYearError');
  const raw = input.value.trim();

  if (!raw) {
    display.classList.add('hidden');
    errorEl.classList.add('hidden');
    return true;
  }

  const year = Number.parseInt(raw, 10);
  if (!Number.isInteger(year) || year < 1920 || year > 2025) {
    display.classList.add('hidden');
    errorEl.textContent = 'Masukkan tahun lahir valid antara 1920 hingga 2025.';
    errorEl.classList.remove('hidden');
    return false;
  }

  const currentYear = new Date().getFullYear();
  const age = Math.max(0, currentYear - year);
  errorEl.classList.add('hidden');
  display.textContent = `Usia: ${age} Tahun`;
  display.classList.remove('hidden');
  return true;
}

function renderProfilTab() {
  const guest = isGuestMode();
  const profile = store.profile || {
    full_name: 'Unknown',
    total_exp: 0,
    total_duration_seconds: 0,
  };
  const totalExp = guest ? 0 : Math.max(0, Number(profile.total_exp) || 0);
  const totalDuration = guest ? 0 : Math.max(0, Number(profile.total_duration_seconds) || 0);
  const progress = getLevelProgress(totalExp);
  const lv = guest ? 0 : progress.level;
  const r = guest ? GUEST_UNKNOWN_RANK : getRankInfo(lv);

  renderAvatarElement(
    $('profileAvatarInner'),
    guest ? '?' : profile.full_name,
    pendingAvatarDataUrl || profile.avatar_url,
    { id: profile.id, isCurrentUser: true }
  );
  $('profileDisplayName').textContent = guest ? 'Unknown' : profile.full_name || 'Player Baru';

  const username = profile.username || store.user?.user_metadata?.username || '';
  $('profileEmail').textContent = guest
    ? 'Belum masuk • Ketuk tombol untuk Masuk / Daftar'
    : store.mode === 'demo'
    ? 'Mode Demo Lokal'
    : username
    ? `@${username}`
    : store.user?.email || '';

  const rankBadge = $('profileRankBadge');
  if (rankBadge) {
    rankBadge.textContent = guest
      ? 'Rank ? • Unknown • LVL 0'
      : `Rank ${r.rank} • ${r.label} • LV ${lv}`;
    rankBadge.style.borderColor = r.color;
    rankBadge.style.color = guest ? '#94A3B8' : r.color;
  }

  // Solo Leveling Status Strip & EXP Bar
  const slLv = $('profileSlLevel');
  const slRank = $('profileSlRank');
  const slTitle = $('profileSlTitle');
  if (slLv) slLv.textContent = guest ? 'LVL 0' : `LV ${lv}`;
  if (slRank) {
    slRank.textContent = `RANK ${r.rank}`;
    slRank.style.color = guest ? '#94A3B8' : r.color;
  }
  if (slTitle) slTitle.textContent = r.label;

  const slExpText = $('profileSlExpText');
  const slExpFill = $('profileSlExpFill');
  const slExpTrack = $('profileSlExpTrack');
  if (slExpText) {
    slExpText.textContent = guest ? '0 / 0 EXP' : `${progress.expInLevel} / ${progress.expNeeded} EXP`;
  }
  if (slExpFill) slExpFill.style.width = guest ? '0%' : `${progress.percent.toFixed(1)}%`;
  if (slExpTrack) slExpTrack.setAttribute('aria-valuenow', guest ? '0' : String(Math.round(progress.percent)));

  // Solo Leveling 2x2 Attribute Grid (STR / INT / STA / QUEST)
  let fisikSec = 0;
  let iqSec = 0;
  for (const s of store.sessions || []) {
    const dur = Math.max(0, Number(s.duration_seconds) || 0);
    if (s.category === 'Fisik') fisikSec += dur;
    else if (s.category === 'IQ') iqSec += dur;
  }
  const strEl = $('profileStatStr');
  const intEl = $('profileStatInt');
  const staEl = $('profileStatSta');
  const questEl = $('profileStatQuest');
  if (strEl) strEl.textContent = formatDurationCompact(fisikSec);
  if (intEl) intEl.textContent = formatDurationCompact(iqSec);
  if (staEl) staEl.textContent = formatHoursMinutes(totalDuration);
  if (questEl) questEl.textContent = `${(store.sessions || []).length} Sesi`;

  $('profileNameInput').value = guest ? '' : profile.full_name || '';
  $('profileBirthYearInput').value = !guest && profile.birth_year ? String(profile.birth_year) : '';
  updateAgeCalculation();

  const logoutBtn = $('logoutBtn');
  if (logoutBtn) {
    const labelText = guest ? 'Masuk / Daftar Akun' : 'Keluar (Logout)';
    const iconName = guest ? 'log-in' : 'log-out';
    if (logoutBtn.dataset.guest !== String(guest)) {
      logoutBtn.dataset.guest = String(guest);
      logoutBtn.className = guest
        ? 'btn btn-primary btn-full sl-submit-btn'
        : 'btn btn-danger-outline btn-full sl-logout-btn';
      logoutBtn.textContent = '';
      const ic = document.createElement('i');
      ic.setAttribute('data-lucide', iconName);
      const sp = document.createElement('span');
      sp.textContent = labelText;
      logoutBtn.append(ic, sp);
      refreshIcons();
    }
  }
}

function handleAvatarFileChange(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Pilih file gambar (JPG, PNG, atau WebP).', 'error');
    e.target.value = '';
    return;
  }
  const MAX_BYTES = 2 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    showToast('Ukuran foto maksimal 2 MB.', 'error');
    e.target.value = '';
    return;
  }

  pendingAvatarFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    pendingAvatarDataUrl = typeof reader.result === 'string' ? reader.result : null;
    renderAvatarElement(
      $('profileAvatarInner'),
      store.profile?.full_name,
      pendingAvatarDataUrl,
      { id: store.profile?.id, isCurrentUser: true }
    );
    showToast('Pratinjau foto siap! Tekan Simpan Perubahan.', 'info');
  };
  reader.readAsDataURL(file);
}

async function handleProfileSubmit(e) {
  e.preventDefault();
  const nameInput = $('profileNameInput');
  const nameError = $('profileNameError');
  const birthInput = $('profileBirthYearInput');
  const saveBtn = $('saveProfileBtn');

  const fullName = nameInput.value.trim();
  if (!fullName) {
    nameError.textContent = 'Nama pengguna tidak boleh kosong.';
    nameError.classList.remove('hidden');
    nameInput.focus();
    return;
  }
  nameError.classList.add('hidden');

  if (!updateAgeCalculation()) {
    birthInput.focus();
    return;
  }

  const birthYear = birthInput.value.trim() ? Number.parseInt(birthInput.value.trim(), 10) : null;
  saveBtn.disabled = true;

  try {
    let avatarUrl = store.profile?.avatar_url || null;

    if (store.mode === 'demo') {
      if (pendingAvatarDataUrl) {
        avatarUrl = pendingAvatarDataUrl;
      }
      store.profile = {
        ...store.profile,
        full_name: fullName,
        birth_year: birthYear,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      };
      saveDemoState();
    } else {
      if (pendingAvatarFile && store.user) {
        const ext = (pendingAvatarFile.name.split('.').pop() || 'jpg')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '') || 'jpg';
        const filePath = `${store.user.id}/avatar.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from(AVATAR_BUCKET)
          .upload(filePath, pendingAvatarFile, { upsert: true, cacheControl: '3600' });
        if (uploadError) throw uploadError;

        const { data: pubData } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(filePath);
        avatarUrl = `${pubData.publicUrl}?t=${Date.now()}`;
      }

      const { data: updated, error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName,
          birth_year: birthYear,
          avatar_url: avatarUrl,
          updated_at: new Date().toISOString(),
        })
        .eq('id', store.user.id)
        .select()
        .single();
      if (updateError) throw updateError;
      store.profile = updated;
      persistCurrentUserCache();
    }

    pendingAvatarFile = null;
    pendingAvatarDataUrl = null;
    renderProfilTab();
    renderLevelTab();
    showToast('Profil berhasil diperbarui!', 'success');
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan profil.', 'error');
  } finally {
    saveBtn.disabled = false;
  }
}

// ---------- Auth Screen Flow & Live Solo Leveling Validation ----------
let authSubmitting = false;
let authTouched = { fullName: false, username: false, password: false, age: false };
let usernameCheckTimer = null;
let usernameCheckSeq = 0;
let usernameAvailability = { value: '', state: 'idle' }; // 'idle' | 'checking' | 'available' | 'taken'

function renderAuthAlertBox(items, { shake = false } = {}) {
  const box = $('authSlAlertBox');
  const list = $('authSlAlertList');
  const titleEl = $('authSlAlertTitle');
  if (!box || !list) return;
  if (titleEl) titleEl.textContent = t('auth.alertHeader');
  list.textContent = '';

  if (!Array.isArray(items) || items.length === 0) {
    box.classList.add('hidden');
    box.classList.remove('is-shake');
    return;
  }

  for (const item of items) {
    const li = document.createElement('li');
    if (item.label) {
      const badge = document.createElement('span');
      badge.className = 'sl-alert-field';
      badge.textContent = `[${item.label}]`;
      li.appendChild(badge);
    }
    const textNode = document.createTextNode(item.msg);
    li.appendChild(textNode);
    list.appendChild(li);
  }

  box.classList.remove('hidden');
  if (shake) {
    box.classList.remove('is-shake');
    void box.offsetWidth;
    box.classList.add('is-shake');
  }
}

function setAuthFieldState(el, state) {
  if (!el) return;
  el.classList.toggle('sl-input-invalid', state === 'invalid');
  el.classList.toggle('sl-input-valid', state === 'valid');
}

function setAuthStatusPill(el, state, text) {
  if (!el) return;
  el.classList.remove('is-err', 'is-ok', 'is-checking', 'hidden');
  if (!text) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  if (state === 'err') el.classList.add('is-err');
  else if (state === 'ok') el.classList.add('is-ok');
  else if (state === 'checking') el.classList.add('is-checking');
  el.textContent = text;
}

function resetAuthValidationState() {
  if (usernameCheckTimer) {
    clearTimeout(usernameCheckTimer);
    usernameCheckTimer = null;
  }
  usernameCheckSeq += 1;
  authTouched = { fullName: false, username: false, password: false, age: false };
  usernameAvailability = { value: '', state: 'idle' };

  renderAuthAlertBox([]);
  setAuthStatusPill($('authUsernameStatus'), '', '');
  setAuthStatusPill($('authPasswordMeter'), '', '');
  ['authFullName', 'authUsername', 'authPassword', 'authAge'].forEach((id) => {
    setAuthFieldState($(id), 'neutral');
  });
}

function scheduleUsernameAvailabilityCheck(rawUsername) {
  if (usernameCheckTimer) {
    clearTimeout(usernameCheckTimer);
    usernameCheckTimer = null;
  }
  if (authMode !== 'register') {
    usernameAvailability = { value: '', state: 'idle' };
    return;
  }

  const check = validateUsername(rawUsername);
  if (!check.valid) {
    usernameAvailability = { value: '', state: 'idle' };
    validateAuthFormState({ showAll: false });
    return;
  }

  if (
    usernameAvailability.value === check.username &&
    (usernameAvailability.state === 'available' || usernameAvailability.state === 'taken')
  ) {
    validateAuthFormState({ showAll: false });
    return;
  }

  usernameAvailability = { value: check.username, state: 'checking' };
  validateAuthFormState({ showAll: false });

  const currentSeq = ++usernameCheckSeq;
  usernameCheckTimer = setTimeout(async () => {
    const res = await checkUsernameAvailability(check.username);
    if (currentSeq !== usernameCheckSeq || authMode !== 'register') return;
    if (!res.available && res.code === 'taken') {
      usernameAvailability = { value: check.username, state: 'taken' };
      authTouched.username = true;
    } else if (res.checked && res.available) {
      usernameAvailability = { value: check.username, state: 'available' };
    } else {
      usernameAvailability = { value: check.username, state: 'idle' };
    }
    validateAuthFormState({ showAll: false });
  }, 320);
}

function validateAuthFormState({ showAll = false, shake = false } = {}) {
  const fullNameEl = $('authFullName');
  const usernameEl = $('authUsername');
  const passwordEl = $('authPassword');
  const ageEl = $('authAge');
  const submitBtn = $('authSubmitBtn');
  const usernameStatusEl = $('authUsernameStatus');
  const passwordMeterEl = $('authPasswordMeter');

  const isRegister = authMode === 'register';
  const fullNameVal = (fullNameEl?.value || '').trim();
  const usernameRaw = usernameEl?.value || ''; // Jangan trim sebelum cek spasi!
  const passwordVal = passwordEl?.value || '';
  const ageRaw = (ageEl?.value || '').trim();

  const allErrors = [];
  const visibleErrors = [];
  let usernamePending = false;

  // 1. Nama Lengkap (khusus Register)
  if (isRegister) {
    const validName = fullNameVal.length >= 2;
    const showNameErr = showAll || authTouched.fullName;
    if (!validName) {
      const errObj = {
        field: 'fullName',
        label: t('auth.fullName'),
        msg: t('auth.errFullName'),
        el: fullNameEl,
      };
      allErrors.push(errObj);
      if (showNameErr) visibleErrors.push(errObj);
      setAuthFieldState(fullNameEl, showNameErr ? 'invalid' : 'neutral');
    } else {
      setAuthFieldState(fullNameEl, 'valid');
    }
  } else {
    setAuthFieldState(fullNameEl, 'neutral');
  }

  // 2. Username (tanpa spasi, 3-24 char, cek duplikat saat Register)
  const uCheck = validateUsername(usernameRaw);
  const showUserErr = showAll || authTouched.username;
  if (!uCheck.valid) {
    const errObj = {
      field: 'username',
      label: t('auth.username'),
      msg: uCheck.error,
      el: usernameEl,
    };
    allErrors.push(errObj);
    if (showUserErr || uCheck.code === 'space') {
      visibleErrors.push(errObj);
      setAuthFieldState(usernameEl, 'invalid');
      setAuthStatusPill(usernameStatusEl, 'err', `✕ ${uCheck.error}`);
    } else {
      setAuthFieldState(usernameEl, 'neutral');
      setAuthStatusPill(usernameStatusEl, '', '');
    }
  } else if (isRegister) {
    if (usernameAvailability.value === uCheck.username && usernameAvailability.state === 'taken') {
      const errObj = {
        field: 'username',
        label: t('auth.username'),
        msg: t('auth.errUsernameTaken'),
        el: usernameEl,
      };
      allErrors.push(errObj);
      visibleErrors.push(errObj);
      setAuthFieldState(usernameEl, 'invalid');
      setAuthStatusPill(usernameStatusEl, 'err', `✕ ${t('auth.errUsernameTaken')}`);
    } else if (usernameAvailability.value === uCheck.username && usernameAvailability.state === 'available') {
      setAuthFieldState(usernameEl, 'valid');
      setAuthStatusPill(usernameStatusEl, 'ok', `✓ ${t('auth.usernameAvailable')}`);
    } else if (usernameAvailability.value === uCheck.username && usernameAvailability.state === 'checking') {
      usernamePending = true;
      setAuthFieldState(usernameEl, 'neutral');
      setAuthStatusPill(usernameStatusEl, 'checking', `◌ ${t('auth.usernameChecking')}`);
    } else {
      setAuthFieldState(usernameEl, 'neutral');
      setAuthStatusPill(usernameStatusEl, '', '');
    }
  } else {
    setAuthFieldState(usernameEl, 'valid');
    setAuthStatusPill(usernameStatusEl, '', '');
  }

  // 3. Password (wajib minimal 8 karakter)
  const validPw = passwordVal.length >= 8;
  const showPwErr = showAll || authTouched.password;
  if (!validPw) {
    const pwMsg = t('auth.errPasswordLen', { cur: passwordVal.length });
    const errObj = {
      field: 'password',
      label: t('auth.password'),
      msg: pwMsg,
      el: passwordEl,
    };
    allErrors.push(errObj);
    if (showPwErr) {
      visibleErrors.push(errObj);
      setAuthFieldState(passwordEl, 'invalid');
      setAuthStatusPill(passwordMeterEl, 'err', `✕ ${pwMsg}`);
    } else if (passwordVal.length > 0) {
      setAuthFieldState(passwordEl, 'invalid');
      setAuthStatusPill(passwordMeterEl, 'err', pwMsg);
    } else {
      setAuthFieldState(passwordEl, 'neutral');
      setAuthStatusPill(passwordMeterEl, '', '');
    }
  } else {
    setAuthFieldState(passwordEl, 'valid');
    setAuthStatusPill(passwordMeterEl, 'ok', `✓ ${t('auth.passwordOk', { cur: passwordVal.length })}`);
  }

  // 4. Umur (khusus Register)
  if (isRegister) {
    const parsedAge = Math.floor(Number(ageRaw));
    const validAge = Boolean(ageRaw) && Number.isFinite(parsedAge) && parsedAge >= 5 && parsedAge <= 100;
    const showAgeErr = showAll || authTouched.age;
    if (!validAge) {
      const errObj = {
        field: 'age',
        label: t('auth.age'),
        msg: t('auth.errAge'),
        el: ageEl,
      };
      allErrors.push(errObj);
      if (showAgeErr) visibleErrors.push(errObj);
      setAuthFieldState(ageEl, showAgeErr ? 'invalid' : 'neutral');
    } else {
      setAuthFieldState(ageEl, 'valid');
    }
  } else {
    setAuthFieldState(ageEl, 'neutral');
  }

  renderAuthAlertBox(visibleErrors, { shake });

  const canSubmit = allErrors.length === 0 && !usernamePending && !authSubmitting;
  if (submitBtn) {
    submitBtn.disabled = !canSubmit;
    submitBtn.classList.toggle('sl-submit-locked', !canSubmit);
    submitBtn.setAttribute('aria-disabled', String(!canSubmit));
  }

  return {
    canSubmit,
    allErrors,
    visibleErrors,
    usernamePending,
    firstInvalidEl: allErrors[0]?.el || null,
  };
}

function openAuthDeniedOverlay(message) {
  const overlay = $('authDeniedOverlay');
  if (!overlay) return;
  const tagEl = $('authDeniedTag');
  const titleEl = $('authDeniedTitle');
  const msgEl = $('authDeniedMsg');
  const footerEl = $('authDeniedFooter');
  const btnEl = $('closeAuthDeniedBtn');

  if (tagEl) tagEl.textContent = t('auth.deniedTag');
  if (titleEl) titleEl.textContent = t('auth.deniedTitle');
  if (msgEl) msgEl.textContent = message || t('auth.deniedSub');
  if (footerEl) footerEl.textContent = t('auth.deniedFooter');
  if (btnEl) btnEl.textContent = t('auth.deniedBtn');

  overlay.classList.remove('hidden');
  refreshIcons();
  unlockMedalAudio();
  playSystemDeniedSfx();
}

function closeAuthDeniedOverlay() {
  const overlay = $('authDeniedOverlay');
  if (!overlay) return;
  overlay.classList.add('hidden');
  if (!$('authScreen')?.classList.contains('hidden')) {
    $('authPassword')?.focus({ preventScroll: true });
  }
}

function setAuthMode(mode, { preserveValidation = false } = {}) {
  authMode = mode === 'register' ? 'register' : 'login';
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    const active = btn.dataset.authMode === authMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  $('authNameGroup').classList.toggle('hidden', authMode !== 'register');
  $('authAgeGroup')?.classList.toggle('hidden', authMode !== 'register');
  $('authUsername').setAttribute(
    'placeholder',
    authMode === 'register' ? t('auth.usernamePhReg') : t('auth.usernamePhLogin')
  );
  $('authSubmitBtn').querySelector('span').textContent =
    authMode === 'register' ? t('auth.submitReg') : t('auth.submitLogin');
  $('authPassword').setAttribute(
    'autocomplete',
    authMode === 'register' ? 'new-password' : 'current-password'
  );
  if (!preserveValidation) {
    resetAuthValidationState();
  }
  validateAuthFormState({ showAll: false });
}

function setAuthPasswordVisible(visible) {
  const input = $('authPassword');
  const btn = $('toggleAuthPasswordBtn');
  if (!input || !btn) return;
  input.type = visible ? 'text' : 'password';
  btn.setAttribute('aria-pressed', String(visible));
  btn.setAttribute('aria-label', visible ? t('auth.hidePw') : t('auth.showPw'));
  const existing = btn.querySelector('svg, i');
  if (existing) existing.remove();
  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', visible ? 'eye-off' : 'eye');
  btn.appendChild(icon);
  refreshIcons();
}

function openAuthModal(mode = 'login') {
  setAuthMode(mode);
  setAuthPasswordVisible(false);
  $('authScreen').classList.remove('hidden');
  $('authConfigNotice').classList.toggle('hidden', isSupabaseConfigured());
  refreshIcons();
  setTimeout(() => {
    const focusEl = mode === 'register' ? $('authFullName') : $('authUsername');
    focusEl?.focus({ preventScroll: true });
  }, 50);
}

function closeAuthModal() {
  setAuthPasswordVisible(false);
  $('authScreen').classList.add('hidden');
  resetAuthValidationState();
}

let welcomeAnimRunning = false;
function playSoloLevelingWelcomeTransition(displayName, isRegister = false) {
  const overlay = $('welcomeSlOverlay');
  if (!overlay || welcomeAnimRunning) return Promise.resolve();
  welcomeAnimRunning = true;

  const cleanName = String(displayName || 'Player').trim() || 'Player';
  const tagEl = $('welcomeSlTag');
  const titleEl = $('welcomeSlTitle');
  const subEl = $('welcomeSlSub');

  if (tagEl) tagEl.textContent = isRegister ? t('auth.welcomeTagReg') : t('auth.welcomeTagLogin');
  if (titleEl) titleEl.textContent = t('auth.welcomeTitle', { name: cleanName });
  if (subEl) {
    subEl.textContent = isRegister ? t('auth.welcomeSubReg') : t('auth.welcomeSubLogin');
  }

  overlay.classList.remove('hidden', 'is-exit', 'is-active');
  void overlay.offsetWidth; // trigger reflow for animation replay
  overlay.classList.add('is-active');
  unlockMedalAudio();
  playSystemWelcomeSfx();

  return new Promise((resolve) => {
    window.setTimeout(() => {
      overlay.classList.add('is-exit');
      window.setTimeout(() => {
        overlay.classList.add('hidden');
        overlay.classList.remove('is-active', 'is-exit');
        welcomeAnimRunning = false;
        resolve();
      }, 420);
    }, 1850);
  });
}

async function enterGuestMode() {
  timer?.pause();
  timer?.reset();
  store.mode = 'guest';
  store.user = null;
  store.profile = {
    id: null,
    full_name: 'Unknown',
    avatar_url: null,
    birth_year: null,
    total_exp: 0,
    total_duration_seconds: 0,
  };
  store.workouts = [];
  store.sessions = [];
  store.selectedWorkoutId = null;

  closeAuthModal();
  $('appShell').classList.remove('hidden');
  $('modeBadge')?.classList.add('hidden');
  refreshIcons();
  await hydrateUserData();
  switchTab('level');
}

async function enterAppShell() {
  closeAuthModal();
  $('appShell').classList.remove('hidden');
  $('modeBadge')?.classList.toggle('hidden', store.mode !== 'demo');
  refreshIcons();
  await hydrateUserData();
  switchTab('level');
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const state = validateAuthFormState({ showAll: true, shake: true });
  if (!state.canSubmit) {
    unlockMedalAudio();
    playSystemDeniedSfx();
    state.firstInvalidEl?.focus();
    return;
  }

  const fullName = $('authFullName').value.trim();
  const rawUsername = $('authUsername').value;
  const userCheck = validateUsername(rawUsername);
  const password = $('authPassword').value;
  const ageRaw = $('authAge')?.value.trim() || '';
  const parsedAge = authMode === 'register' ? Math.floor(Number(ageRaw)) : null;

  authSubmitting = true;
  validateAuthFormState({ showAll: false });

  let serverErrorShown = false;
  try {
    const isRegisterFlow = authMode === 'register';
    if (isRegisterFlow) {
      const result = await signUpWithUsername({
        fullName,
        username: userCheck.username,
        password,
        age: parsedAge,
      });
      if (!result.session) {
        showToast(t('auth.errNotConfirmed'), 'warning');
        setAuthMode('login');
        return;
      }
    } else {
      await signInWithUsername(userCheck.username, password);
    }

    const welcomeName =
      String(store.profile?.full_name || '').trim() ||
      (isRegisterFlow ? fullName : userCheck.username) ||
      'Player';

    closeAuthModal();
    const welcomePromise = playSoloLevelingWelcomeTransition(welcomeName, isRegisterFlow);
    await enterAppShell();
    await welcomePromise;
  } catch (err) {
    serverErrorShown = true;
    const msg = err?.message || t('auth.errAuthGeneric');
    if (authMode === 'login') {
      setAuthFieldState($('authUsername'), 'invalid');
      setAuthFieldState($('authPassword'), 'invalid');
      renderAuthAlertBox([{ label: t('auth.loginTab'), msg }], { shake: true });
      openAuthDeniedOverlay(msg);
    } else {
      const isDuplicate =
        err?.code === 'USERNAME_TAKEN' ||
        /sudah digunakan|already taken|already registered|已被使用|既に使用/i.test(msg);
      if (isDuplicate) {
        usernameAvailability = { value: normalizeUsername(rawUsername), state: 'taken' };
        authTouched.username = true;
        validateAuthFormState({ showAll: true, shake: true });
        unlockMedalAudio();
        playSystemDeniedSfx();
        $('authUsername')?.focus();
      } else {
        renderAuthAlertBox([{ label: t('auth.registerTab'), msg }], { shake: true });
        unlockMedalAudio();
        playSystemDeniedSfx();
      }
    }
  } finally {
    authSubmitting = false;
    if (!serverErrorShown && !$('authScreen')?.classList.contains('hidden')) {
      validateAuthFormState({ showAll: false });
    } else if ($('authSubmitBtn')) {
      const canSubmitNow =
        authMode === 'register'
          ? usernameAvailability.state !== 'taken' && usernameAvailability.state !== 'checking'
          : true;
      $('authSubmitBtn').disabled = !canSubmitNow;
      $('authSubmitBtn').classList.toggle('sl-submit-locked', !canSubmitNow);
      $('authSubmitBtn').setAttribute('aria-disabled', String(!canSubmitNow));
    }
  }
}

// ---------- Inisialisasi Aplikasi ----------
async function initApp() {
  // 0. Kunci warna background profil random user SEKALI saat awal buka aplikasi
  getOrCreateUserAvatarBg();

  // 1. Bahasa default otomatis mengikuti bahasa HP / pilihan tersimpan
  initLanguage();

  // 1b. Tema tersimpan di localStorage (default: dark)
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
  applyTheme(savedTheme);

  // 2. Jam digital & tanggal real-time sesuai bahasa & zona waktu aktif
  initClock($('clockDate'), $('clockTime'), getCurrentTimeConfig());

  // 3. Lazy-init 3D Scenes agar intro video mulus tanpa berebut GPU
  if (window.__levelupIntroDone) {
    ensureRankScene();
  } else {
    window.addEventListener(
      'levelup:intro-done',
      () => {
        if (store.activeTab === 'level' && !document.hidden) {
          ensureRankScene()?.start();
        }
      },
      { once: true }
    );
  }
  exerciseAnimator = new ExerciseAnimator($('timerExerciseSvgHost'));

  // 4. Inisialisasi Timer real-time + Anti-Cheat visibilitychange/blur
  timer = new WorkoutTimer({
    onTick: ({ elapsedSeconds, liveExp, isRunning }) => {
      updateTimerControlsUI(elapsedSeconds, liveExp, isRunning);
    },
    onAutoStop: ({ message }) => {
      showToast(message, 'warning');
      $('antiCheatModalBackdrop').classList.remove('hidden');
      refreshIcons();
    },
  });

  // 5. Event Listeners Navigasi & Tombol Global
  $('headerLangBtn')?.addEventListener('click', openLangModal);
  $('closeLangModalBtn')?.addEventListener('click', () =>
    $('langModalBackdrop')?.classList.add('hidden')
  );
  $('langModalBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });

  $('headerThemeBtn').addEventListener('click', openThemeModal);
  $('closeThemeModalBtn').addEventListener('click', () =>
    $('themeModalBackdrop').classList.add('hidden')
  );
  $('themeModalBackdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });

  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('onboardingCtaBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    switchTab('latihan');
  });
  $('onboardingBanner')?.addEventListener('click', (e) => {
    if (e.target.closest('#onboardingCtaBtn')) return;
    onboardingBannerMinimized = !onboardingBannerMinimized;
    renderLevelTab();
  });
  $('onboardingBanner')?.addEventListener('keydown', (e) => {
    if (e.target.closest('#onboardingCtaBtn')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onboardingBannerMinimized = !onboardingBannerMinimized;
      renderLevelTab();
    }
  });

  // Whole Rank Hero Card clickable (drag-safe agar geser putar 3D tidak memicu modal)
  let rankCardDownX = 0;
  let rankCardDownY = 0;
  const rankHeroCardEl = $('rankHeroCard');
  rankHeroCardEl?.addEventListener('pointerdown', (e) => {
    rankCardDownX = e.clientX;
    rankCardDownY = e.clientY;
  });
  rankHeroCardEl?.addEventListener('click', (e) => {
    if (e.target.closest('#heroRankPill')) return;
    const dx = Math.abs(e.clientX - rankCardDownX);
    const dy = Math.abs(e.clientY - rankCardDownY);
    if (dx > 8 || dy > 8) return;
    openRankGuideSheet();
  });
  rankHeroCardEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openRankGuideSheet();
    }
  });

  $('heroRankPill').addEventListener('click', (e) => {
    e.stopPropagation();
    openRankGuideSheet();
  });

  // Solo Leveling Stat Detail Modal (2x2 Grid Cards)
  function appendStatDetailRow(container, keyText, valText) {
    const row = document.createElement('div');
    row.className = 'sl-detail-row';
    const k = document.createElement('span');
    k.className = 'sl-detail-key';
    k.textContent = keyText;
    const v = document.createElement('span');
    v.className = 'sl-detail-val';
    v.textContent = valText;
    row.append(k, v);
    container.appendChild(row);
  }

  function openStatDetailModal(statKey) {
    const backdrop = $('statDetailModalBackdrop');
    const titleEl = $('statDetailTitle');
    const heroValEl = $('statDetailHeroValue');
    const heroSubEl = $('statDetailHeroSub');
    const barWrap = $('statDetailBarWrap');
    const barPrimary = $('statDetailBarPrimary');
    const barSecondary = $('statDetailBarSecondary');
    const barLegend = $('statDetailBarLegend');
    const rowsEl = $('statDetailRows');
    if (!backdrop || !rowsEl) return;

    const profile = store.profile || { total_exp: 0, total_duration_seconds: 0 };
    const sessions = Array.isArray(store.sessions) ? store.sessions : [];
    const totalExp = Math.max(0, Number(profile.total_exp) || 0);
    const totalSec = Math.max(0, Number(profile.total_duration_seconds) || 0);
    const progress = getLevelProgress(totalExp);
    const rank = getRankInfo(progress.level);
    const currentIdx = RANK_TIERS.findIndex((t) => t.rank === rank.rank);
    const nextTier = currentIdx >= 0 && currentIdx + 1 < RANK_TIERS.length ? RANK_TIERS[currentIdx + 1] : null;

    let fisikSec = 0;
    let iqSec = 0;
    let fisikExp = 0;
    let iqExp = 0;
    let fisikCount = 0;
    let iqCount = 0;
    let surrenderCount = 0;
    for (const s of sessions) {
      const dur = Math.max(0, Number(s.duration_seconds) || 0);
      const exp = Math.max(0, Number(s.exp_earned) || 0);
      if (s.category === 'Fisik') {
        fisikSec += dur;
        fisikExp += exp;
        fisikCount += 1;
      } else if (s.category === 'IQ') {
        iqSec += dur;
        iqExp += exp;
        iqCount += 1;
      }
      if (getSessionStatus(s) === 'surrendered') surrenderCount += 1;
    }

    const catTotalSec = fisikSec + iqSec;
    const fisikPct = catTotalSec > 0 ? Math.round((fisikSec / catTotalSec) * 100) : 0;
    const iqPct = catTotalSec > 0 ? 100 - fisikPct : 0;
    const avgSec = sessions.length > 0 ? Math.round(totalSec / sessions.length) : 0;
    const avgExp = sessions.length > 0 ? Math.round(totalExp / sessions.length) : 0;
    const completedCount = Math.max(0, sessions.length - surrenderCount);

    rowsEl.textContent = '';
    barLegend.textContent = '';
    barWrap.classList.add('hidden');
    barSecondary.style.width = '0%';

    if (statKey === 'time') {
      titleEl.textContent = t('stat.timeTitle');
      heroValEl.textContent = formatHoursMinutes(totalSec);
      heroSubEl.textContent = t('stat.timeSub', { sec: totalSec.toLocaleString('id-ID') });
      appendStatDetailRow(rowsEl, t('stat.rowStr'), formatDurationCompact(fisikSec));
      appendStatDetailRow(rowsEl, t('stat.rowInt'), formatDurationCompact(iqSec));
      appendStatDetailRow(rowsEl, t('stat.rowAvgSess'), formatDurationCompact(avgSec));
      appendStatDetailRow(rowsEl, t('stat.rowTotalSess'), t('common.sessions', { n: sessions.length }));
    } else if (statKey === 'exp') {
      const guest = isGuestMode();
      titleEl.textContent = t('stat.expTitle');
      heroValEl.textContent = `${totalExp.toLocaleString('id-ID')} EXP`;
      heroSubEl.textContent = guest
        ? 'Rank ? (Unknown) • LVL 0'
        : `Rank ${rank.rank} (${translateRankLabel(rank.label)}) • LV ${progress.level}`;
      barWrap.classList.remove('hidden');
      barPrimary.style.width = guest ? '0%' : `${progress.percent.toFixed(1)}%`;
      const lg1 = document.createElement('span');
      lg1.textContent = guest ? 'LVL 0 (0%)' : `LV ${progress.level} (${progress.percent.toFixed(0)}%)`;
      const lg2 = document.createElement('span');
      lg2.textContent = guest ? '0 / 0 EXP' : `${progress.expInLevel} / ${progress.expNeeded} EXP`;
      barLegend.append(lg1, lg2);
      appendStatDetailRow(rowsEl, t('stat.rowExpFisik'), `+${fisikExp.toLocaleString('id-ID')} EXP`);
      appendStatDetailRow(rowsEl, t('stat.rowExpIq'), `+${iqExp.toLocaleString('id-ID')} EXP`);
      appendStatDetailRow(
        rowsEl,
        guest ? t('stat.rowGuestTarget') : t('stat.rowNextLv', { lv: progress.level + 1 }),
        guest ? t('stat.rowGuestTargetVal') : `${Math.max(0, progress.expNeeded - progress.expInLevel)} EXP`
      );
      appendStatDetailRow(
        rowsEl,
        guest ? t('stat.rowGuestStatus') : nextTier ? t('stat.rowTargetRank', { rank: nextTier.rank }) : t('stat.rowMaxRank'),
        guest
          ? t('level.rankUnknown')
          : nextTier
          ? t('stat.rowMissingExp', { exp: Math.max(0, nextTier.minExp - totalExp).toLocaleString('id-ID') })
          : t('stat.rowMaxAchieved')
      );
    } else if (statKey === 'sessions') {
      titleEl.textContent = t('stat.sessionsTitle');
      heroValEl.textContent = t('common.sessions', { n: sessions.length });
      heroSubEl.textContent = t('stat.sessionsSub', { done: completedCount, surrender: surrenderCount });
      appendStatDetailRow(rowsEl, t('stat.rowQuestFisik'), t('common.sessions', { n: fisikCount }));
      appendStatDetailRow(rowsEl, t('stat.rowQuestIq'), t('common.sessions', { n: iqCount }));
      appendStatDetailRow(rowsEl, t('stat.rowAvgExp'), t('stat.perSession', { exp: avgExp }));
      appendStatDetailRow(rowsEl, t('stat.rowAvgDur'), formatDurationCompact(avgSec));
    } else {
      titleEl.textContent = t('stat.ratioTitle');
      heroValEl.textContent = `${fisikPct}% / ${iqPct}%`;
      heroSubEl.textContent =
        catTotalSec === 0
          ? t('stat.ratioEmpty')
          : fisikPct > iqPct
          ? t('stat.ratioFisik')
          : iqPct > fisikPct
          ? t('stat.ratioIq')
          : t('stat.ratioBalanced');
      barWrap.classList.remove('hidden');
      barPrimary.style.width = `${fisikPct}%`;
      barSecondary.style.width = `${iqPct}%`;
      const lg1 = document.createElement('span');
      lg1.textContent = `Fisik ${fisikPct}%`;
      const lg2 = document.createElement('span');
      lg2.textContent = `IQ ${iqPct}%`;
      barLegend.append(lg1, lg2);
      appendStatDetailRow(rowsEl, 'Durasi Fisik', formatDurationCompact(fisikSec));
      appendStatDetailRow(rowsEl, 'Durasi IQ', formatDurationCompact(iqSec));
      appendStatDetailRow(rowsEl, 'Sesi Fisik / IQ', `${fisikCount} / ${iqCount}`);
      appendStatDetailRow(rowsEl, 'EXP Fisik / IQ', `${fisikExp} / ${iqExp}`);
    }

    backdrop.classList.remove('hidden');
    refreshIcons();
  }

  document.querySelectorAll('.stat-card-btn').forEach((btn) => {
    btn.addEventListener('click', () => openStatDetailModal(btn.dataset.statKey));
  });
  $('closeStatDetailBtn')?.addEventListener('click', () =>
    $('statDetailModalBackdrop')?.classList.add('hidden')
  );
  $('closeStatDetailFooterBtn')?.addEventListener('click', () =>
    $('statDetailModalBackdrop')?.classList.add('hidden')
  );
  $('statDetailModalBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });
  $('closeRankGuideBtn').addEventListener('click', closeRankGuideSheet);
  $('rankGuideSheetBackdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeRankGuideSheet();
  });
  $('progressGoLatihanBtn').addEventListener('click', () => switchTab('latihan'));
  $('progressAddNewBtn').addEventListener('click', () => switchTab('latihan'));
  $('progressBackToListBtn').addEventListener('click', () => {
    if (timer?.isRunning) {
      showToast('Jeda timer terlebih dahulu sebelum kembali ke daftar latihan.', 'warning');
      return;
    }
    progressViewMode = 'list';
    renderProgressTab();
  });
  document.querySelectorAll('#rankPeriodFilter .rank-period-btn').forEach((btn) => {
    btn.addEventListener('click', () => setLeaderboardPeriod(btn.dataset.period));
  });
  updateRankPeriodUI(new Date());

  // 2 Card Kategori Kiri-Kanan (Fisik & IQ) — klik lagi untuk minimize/tutup
  $('chooseFisikCard').addEventListener('click', () => {
    if (activeLatihanMode === 'Fisik') {
      setLatihanMode(null);
      return;
    }
    setLatihanMode('Fisik');
    $('fisikForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('chooseIqCard').addEventListener('click', () => {
    if (activeLatihanMode === 'IQ') {
      setLatihanMode(null);
      return;
    }
    setLatihanMode('IQ');
    $('iqForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Pilihan Gerakan Fisik (Push-up, Squat, Jalan Kaki, Sit-up)
  document.querySelectorAll('.fisik-option-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedFisikOption = card.dataset.fisik;
      document.querySelectorAll('.fisik-option-card').forEach((c) => {
        const active = c.dataset.fisik === selectedFisikOption;
        c.classList.toggle('selected', active);
        c.setAttribute('aria-checked', String(active));
      });
      $('fisikOptionError')?.classList.add('hidden');
      setFisikRankListOpen(false);
      renderFisikTemplates({ resetTier: false });
    });
  });

  $('fisikRankToggleBtn').addEventListener('click', () => {
    setFisikRankListOpen(!isFisikRankListOpen);
  });

  setLatihanMode(null);
  renderFisikTemplates({ resetTier: true });
  $('fisikForm').addEventListener('submit', handleFisikSubmit);
  $('iqForm').addEventListener('submit', handleIqSubmit);

  // Timer Controls (Tab Progress): Toggle Mulai/Jeda/Lanjutkan + Menyerah (-50% EXP) + Selesai
  $('timerToggleBtn').addEventListener('click', () => {
    if (timer.isRunning) {
      timer.pause();
    } else {
      timer.start();
    }
  });
  $('timerSurrenderBtn').addEventListener('click', openSurrenderModal);
  $('timerCompleteBtn').addEventListener('click', handleAdvanceOrCompleteWorkout);

  $('cancelSurrenderBtn').addEventListener('click', () => {
    $('surrenderModalBackdrop').classList.add('hidden');
    if (store.activeTab === 'progress' && timer && timer.getElapsedSeconds() > 0) {
      timer.start();
    }
  });
  $('confirmSurrenderBtn').addEventListener('click', () => {
    finalizeWorkoutSession({ surrendered: true });
  });

  // Profil
  $('avatarPickerBtn').addEventListener('click', () => $('avatarFileInput').click());
  $('avatarFileInput').addEventListener('change', handleAvatarFileChange);
  $('profileBirthYearInput').addEventListener('input', updateAgeCalculation);
  $('profileForm').addEventListener('submit', handleProfileSubmit);

  // Guest Auth Gate:
  // - Ubah Tema (#headerThemeBtn, #profileThemeBtn, #themeModalBackdrop) bebas tanpa login
  // - Bottom Nav Bar: Rank, Progress, Level, Latihan bebas; khusus Profil -> popup login
  // - Tombol/elemen interaktif lain di luar nav bar -> popup login Solo Leveling
  const appShellEl = $('appShell');
  const handleGuestIntercept = (e) => {
    if (!isGuestMode()) return;
    if (
      e.target.closest(
        '#headerLangBtn, #langModalBackdrop, #headerThemeBtn, #themeModalBackdrop, #rankPeriodFilter, #rankHeroCard, #rankGuideSheetBackdrop, .stat-card-btn, #statDetailModalBackdrop'
      )
    ) {
      return;
    }
    if (e.target.closest('#onboardingBanner') && !e.target.closest('#onboardingCtaBtn')) {
      return;
    }
    if (e.target.closest('.bottom-nav')) {
      const navBtn = e.target.closest('.nav-item');
      if (navBtn && navBtn.dataset.tab === 'profil') {
        e.preventDefault();
        e.stopPropagation();
        openAuthModal('login');
      }
      return;
    }
    if (e.type === 'submit') {
      e.preventDefault();
      e.stopPropagation();
      openAuthModal('login');
      return;
    }
    const interactive = e.target.closest(
      'button, a, [role="button"], [role="radio"], input, textarea, select, label, .podium-card, .leader-row, .launch-card'
    );
    if (interactive) {
      e.preventDefault();
      e.stopPropagation();
      openAuthModal('login');
    }
  };
  appShellEl?.addEventListener('click', handleGuestIntercept, true);
  appShellEl?.addEventListener('submit', handleGuestIntercept, true);

  // ---------- Solo Leveling Cinematic Flows: Hapus Akun & Logout ----------
  let deleteAnimRunning = false;
  let logoutAnimRunning = false;

  async function playGameOverDeleteSequence() {
    if (deleteAnimRunning) return;
    deleteAnimRunning = true;

    const backdrop = $('deleteAccountModalBackdrop');
    const confirmBtn = $('confirmDeleteAccountBtn');
    const overlay = $('gameOverOverlay');
    backdrop?.classList.add('hidden');
    if (confirmBtn) confirmBtn.disabled = true;

    // Hentikan animasi & timer agar fokus penuh ke transisi sinematik
    stopLeaderboardAutoRefresh();
    rankScene?.stop();
    rankGuideScene?.stop();
    ringScene?.stop();
    celebrationScene?.stop();
    pauseExerciseMedia();
    timer?.reset();
    pendingAvatarFile = null;
    pendingAvatarDataUrl = null;

    if (overlay) {
      overlay.classList.remove('hidden', 'is-cracking', 'is-gameover', 'is-fading-out');
      void overlay.offsetWidth; // Reflow agar animasi stroke-dashoffset mulai dari awal
      overlay.classList.add('is-cracking');
    }

    // Hapus akun di background bersamaan dengan efek kaca retak
    const deleteTask = deleteUserAccount().catch(() => {});

    // Setelah retakan menyebar, gelap penuh + muncul tulisan GAME OVER
    setTimeout(() => {
      overlay?.classList.add('is-gameover');
    }, 1050);

    await deleteTask;

    setTimeout(async () => {
      overlay?.classList.add('is-fading-out');
      setTimeout(async () => {
        overlay?.classList.add('hidden');
        overlay?.classList.remove('is-cracking', 'is-gameover', 'is-fading-out');
        if (confirmBtn) confirmBtn.disabled = false;
        deleteAnimRunning = false;
        await enterGuestMode();
        showToast('Akun telah dihapus. Anda kembali sebagai tamu.', 'info');
      }, 450);
    }, 3150);
  }

  async function playLogoutCrtSequence() {
    if (logoutAnimRunning) return;
    logoutAnimRunning = true;

    const backdrop = $('logoutModalBackdrop');
    const confirmBtn = $('confirmLogoutBtn');
    const overlay = $('logoutCrtOverlay');
    const standbyBox = $('logoutStandbyBox');
    backdrop?.classList.add('hidden');
    if (confirmBtn) confirmBtn.disabled = true;

    stopLeaderboardAutoRefresh();
    rankScene?.stop();
    rankGuideScene?.stop();
    ringScene?.stop();
    celebrationScene?.stop();
    pauseExerciseMedia();
    timer?.reset();
    pendingAvatarFile = null;
    pendingAvatarDataUrl = null;

    if (standbyBox) standbyBox.classList.add('hidden');
    if (overlay) {
      overlay.classList.remove('hidden', 'phase-tv-off', 'phase-standby');
      overlay.classList.add('phase-message');
    }

    const signOutTask = signOutUser().catch(() => {});

    // Fase 2: Efek televisi CRT mati
    setTimeout(() => {
      overlay?.classList.remove('phase-message');
      overlay?.classList.add('phase-tv-off');
    }, 1700);

    await signOutTask;

    // Fase 3: Keluar aplikasi (Android Native / Web close / Standby fallback)
    setTimeout(() => {
      if (window.LevelUPNative && typeof window.LevelUPNative.exitApp === 'function') {
        try {
          window.LevelUPNative.exitApp();
          return;
        } catch {
          // Fallback ke mode standby bila native bridge tidak merespons
        }
      }
      try {
        window.close();
      } catch {
        // Browser modern biasanya memblokir window.close()
      }
      setTimeout(() => {
        overlay?.classList.remove('phase-tv-off');
        overlay?.classList.add('phase-standby');
        standbyBox?.classList.remove('hidden');
        if (confirmBtn) confirmBtn.disabled = false;
        logoutAnimRunning = false;
      }, 240);
    }, 2600);
  }

  // Tombol Hapus Akun (di Pengaturan Sistem)
  $('deleteAccountBtn')?.addEventListener('click', () => {
    if (isGuestMode()) {
      openAuthModal('login');
      return;
    }
    $('deleteAccountModalBackdrop')?.classList.remove('hidden');
    refreshIcons();
  });
  $('cancelDeleteAccountBtn')?.addEventListener('click', () => {
    $('deleteAccountModalBackdrop')?.classList.add('hidden');
  });
  $('deleteAccountModalBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });
  $('confirmDeleteAccountBtn')?.addEventListener('click', playGameOverDeleteSequence);

  // Tombol Logout (munculkan popup konfirmasi Solo Leveling dulu)
  $('logoutBtn')?.addEventListener('click', () => {
    if (isGuestMode()) {
      openAuthModal('login');
      return;
    }
    $('logoutModalBackdrop')?.classList.remove('hidden');
    refreshIcons();
  });
  $('cancelLogoutBtn')?.addEventListener('click', () => {
    $('logoutModalBackdrop')?.classList.add('hidden');
  });
  $('logoutModalBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });
  $('confirmLogoutBtn')?.addEventListener('click', playLogoutCrtSequence);

  // Fallback web setelah CRT TV-off
  $('reopenAfterLogoutBtn')?.addEventListener('click', async () => {
    const overlay = $('logoutCrtOverlay');
    overlay?.classList.add('hidden');
    overlay?.classList.remove('phase-message', 'phase-tv-off', 'phase-standby');
    $('logoutStandbyBox')?.classList.add('hidden');
    await enterGuestMode();
  });

  // Auth Popup Modal Events (Solo Leveling System Window)
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
  });
  $('authForm').addEventListener('submit', handleAuthSubmit);

  // Live validation & debounced duplicate username check
  $('authFullName')?.addEventListener('input', (e) => {
    if (e.target.value.length > 0) authTouched.fullName = true;
    validateAuthFormState({ showAll: false });
  });
  $('authFullName')?.addEventListener('blur', () => {
    authTouched.fullName = true;
    validateAuthFormState({ showAll: false });
  });

  $('authUsername')?.addEventListener('input', (e) => {
    authTouched.username = true;
    const raw = e.target.value;
    const norm = normalizeUsername(raw);
    if (usernameAvailability.value !== norm) {
      usernameAvailability = { value: '', state: 'idle' };
    }
    validateAuthFormState({ showAll: false });
    scheduleUsernameAvailabilityCheck(raw);
  });
  $('authUsername')?.addEventListener('blur', () => {
    authTouched.username = true;
    validateAuthFormState({ showAll: false });
  });

  $('authPassword')?.addEventListener('input', () => {
    authTouched.password = true;
    validateAuthFormState({ showAll: false });
  });
  $('authPassword')?.addEventListener('blur', () => {
    authTouched.password = true;
    validateAuthFormState({ showAll: false });
  });

  $('authAge')?.addEventListener('input', (e) => {
    if (e.target.value.length > 0) authTouched.age = true;
    validateAuthFormState({ showAll: false });
  });
  $('authAge')?.addEventListener('blur', () => {
    authTouched.age = true;
    validateAuthFormState({ showAll: false });
  });

  // Klik tombol terkunci -> goyang alert Solo Leveling, bunyi peringatan, fokus field salah
  $('authSubmitWrap')?.addEventListener('click', () => {
    const submitBtn = $('authSubmitBtn');
    if (!submitBtn || !submitBtn.disabled || authSubmitting) return;
    const state = validateAuthFormState({ showAll: true, shake: true });
    unlockMedalAudio();
    playSystemDeniedSfx();
    state.firstInvalidEl?.focus();
  });

  $('closeAuthDeniedBtn')?.addEventListener('click', closeAuthDeniedOverlay);
  $('authDeniedOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAuthDeniedOverlay();
  });

  $('toggleAuthPasswordBtn')?.addEventListener('click', () => {
    const input = $('authPassword');
    setAuthPasswordVisible(input?.type === 'password');
  });
  $('closeAuthModalBtn').addEventListener('click', closeAuthModal);
  $('authScreen').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAuthModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('authDeniedOverlay')?.classList.contains('hidden')) {
      closeAuthDeniedOverlay();
    } else if (!$('authScreen').classList.contains('hidden')) {
      closeAuthModal();
    } else if (!$('statDetailModalBackdrop')?.classList.contains('hidden')) {
      $('statDetailModalBackdrop').classList.add('hidden');
    } else if (!$('deleteAccountModalBackdrop')?.classList.contains('hidden')) {
      $('deleteAccountModalBackdrop').classList.add('hidden');
    } else if (!$('logoutModalBackdrop')?.classList.contains('hidden')) {
      $('logoutModalBackdrop').classList.add('hidden');
    }
  });

  // Modals & Bottom Sheet Close Handlers
  $('closePlayerSheetBtn').addEventListener('click', () =>
    $('playerSheetBackdrop').classList.add('hidden')
  );
  $('playerSheetBackdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });

  $('closeCelebrationBtn').addEventListener('click', () => {
    celebrationScene?.stop();
    $('celebrationModalBackdrop').classList.add('hidden');
    switchTab('level');
  });

  $('closeAntiCheatBtn').addEventListener('click', () => {
    $('antiCheatModalBackdrop').classList.add('hidden');
  });

  // Optimasi baterai saat browser tab tidak terlihat
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLeaderboardAutoRefresh();
      rankScene?.stop();
      rankGuideScene?.stop();
      ringScene?.stop();
      celebrationScene?.stop();
      pauseExerciseMedia();
    } else if (!$('appShell').classList.contains('hidden')) {
      const sheetOpen = !$('rankGuideSheetBackdrop').classList.contains('hidden');
      if (sheetOpen) {
        rankGuideScene?.start();
      } else if (store.activeTab === 'level') {
        rankScene?.start();
      } else if (store.activeTab === 'rank') {
        loadLeaderboard({ silent: true, showSkeleton: false });
        startLeaderboardAutoRefresh();
      }
      if (store.activeTab === 'progress') {
        ringScene?.start();
        if (
          progressViewMode === 'timer' &&
          timer?.isRunning &&
          parseFisikMeta(getSelectedWorkout()) &&
          currentStageMoveName
        ) {
          syncExerciseMediaStage(currentStageMoveName, true);
        }
      }
    }
  });

  window.addEventListener('resize', () => {
    if (store.activeTab === 'progress') {
      syncWorkoutHistoryMaxHeight();
    }
  });

  // 6. Cek sesi login Supabase saat startup (Instant Offline-First Boot)
  if (isSupabaseConfigured()) {
    const session = await getActiveSupabaseSession();
    if (session?.user) {
      store.mode = 'supabase';
      store.user = session.user;
      const cached = loadUserCache(session.user.id);
      if (cached?.profile) {
        // Tampilkan data lokal langsung (0ms) lalu sync diam-diam di background
        store.profile = cached.profile;
        store.workouts = cached.workouts;
        store.sessions = cached.sessions;
        const firstActive = store.workouts.find((w) => w.status === 'active');
        store.selectedWorkoutId = firstActive ? firstActive.id : null;
        await enterAppShell();
        (async () => {
          try {
            const freshProfile = await ensureSupabaseProfile(session.user);
            if (freshProfile) {
              store.profile = freshProfile;
              persistCurrentUserCache();
              renderAllTabs();
            }
          } catch {
            // Sedang offline -> tetap pakai data cache
          }
          await hydrateUserData({ background: true });
        })();
        return;
      }

      try {
        store.profile = await ensureSupabaseProfile(session.user);
        persistCurrentUserCache();
      } catch {
        store.profile = {
          id: session.user.id,
          full_name: session.user.user_metadata?.full_name || 'Player Baru',
          username: session.user.user_metadata?.username || null,
          avatar_url: null,
          birth_year: null,
          total_exp: 0,
          total_duration_seconds: 0,
        };
      }
      await enterAppShell();
      return;
    }
  }

  refreshIcons();
  await enterGuestMode();
}

document.addEventListener('DOMContentLoaded', initApp);
