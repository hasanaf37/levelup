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
  saveDemoState,
} from './state.js';
import { getDailyBots, getBotSessions, getPeriodRangeWib } from './bots.js';

let leaderboardPeriod = 'month'; // Default: reset otomatis tiap awal bulan (WIB)
let leaderboardAutoRefreshId = null;
let leaderboardFetchSeq = 0;
const LEADERBOARD_AUTO_REFRESH_MS = 30000;
import { initClock } from './clock.js';
import { RankEmblemScene, ProgressRingScene, CelebrationScene } from './threeScene.js';
import { ExerciseAnimator } from './exerciseAnimator.js';
import { renderCharts, updateChartsTheme } from './charts.js';
import { WorkoutTimer } from './timer.js';
import {
  isFirstTimeUser,
  ensureSupabaseProfile,
  validateUsername,
  signInWithUsername,
  signUpWithUsername,
  getActiveSupabaseSession,
  signOutUser,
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
let rankScene = null;
let rankGuideScene = null;
let ringScene = null;
let celebrationScene = null;
let exerciseAnimator = null;
let inspectedRankKey = null;
const rankMedalSnapshots = new Map();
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

function setLatihanMode(mode) {
  activeLatihanMode = mode === 'Fisik' || mode === 'IQ' ? mode : null;
  const fisikCard = $('chooseFisikCard');
  const iqCard = $('chooseIqCard');

  fisikCard?.classList.toggle('selected', activeLatihanMode === 'Fisik');
  fisikCard?.setAttribute('aria-pressed', String(activeLatihanMode === 'Fisik'));
  iqCard?.classList.toggle('selected', activeLatihanMode === 'IQ');
  iqCard?.setAttribute('aria-pressed', String(activeLatihanMode === 'IQ'));

  $('latihanPickHint')?.classList.toggle('hidden', activeLatihanMode !== null);
  $('fisikForm')?.classList.toggle('hidden', activeLatihanMode !== 'Fisik');
  $('iqForm')?.classList.toggle('hidden', activeLatihanMode !== 'IQ');

  if (activeLatihanMode === 'Fisik') {
    setFisikRankListOpen(false);
    renderFisikTemplates({ resetTier: false });
  }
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
    modeChip.textContent = preset.mode === 'light' ? 'Terang' : 'Gelap';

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
    descEl.textContent = preset.desc;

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
    rankScene?.start();
    ringScene?.stop();
    exerciseAnimator?.stop();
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
    exerciseAnimator?.stop();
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

async function hydrateUserData() {
  if (store.mode === 'demo') {
    renderAllTabs();
    await loadLeaderboard();
    return;
  }

  if (isGuestMode()) {
    renderAllTabs();
    await loadLeaderboard({ silent: true });
    return;
  }

  if (!supabase || !store.user) return;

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

  renderAllTabs();
  await loadLeaderboard();
}

function renderAllTabs() {
  renderLevelTab();
  renderLatihanTab();
  renderProgressTab();
  renderProfilTab();
}

// ---------- Render Tab 3: LEVEL ----------
function renderLevelTab() {
  const profile = store.profile || { full_name: 'Player Baru', total_exp: 0, total_duration_seconds: 0 };
  const totalExp = Math.max(0, Number(profile.total_exp) || 0);
  const totalDuration = Math.max(0, Number(profile.total_duration_seconds) || 0);
  const progress = getLevelProgress(totalExp);
  const rank = getRankInfo(progress.level);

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

    if (!isGuestMode()) {
      const displayName = String(profile.full_name || 'Player').trim() || 'Player';
      const daily = getDailyMotivation(new Date(), store.user?.id || displayName);
      if (tagText) tagText.textContent = 'Semangat Hari Ini';
      if (titleEl) titleEl.textContent = `Halo, ${displayName}! 👋`;
      if (descEl) descEl.textContent = daily.motivation;
      if (sloganEl) {
        sloganEl.textContent = `“${daily.slogan}”`;
        sloganEl.classList.remove('hidden');
      }
      if (ctaText) {
        ctaText.textContent = firstTime ? 'Buat Latihan Pertamaku' : 'Mulai Latihan Hari Ini';
      }
    } else {
      if (tagText) tagText.textContent = 'Petualangan Dimulai';
      if (titleEl) titleEl.textContent = 'Mulai LevelUP Dirimu Sekarang!';
      if (descEl) {
        descEl.textContent =
          'Catat sesi latihan Fisik atau IQ pertamamu dan lihat EXP, Level, serta 3D Emblem Rank milikmu berkembang.';
      }
      if (sloganEl) {
        sloganEl.textContent = '';
        sloganEl.classList.add('hidden');
      }
      if (ctaText) ctaText.textContent = 'Buat Latihan Pertamaku';
    }
  }

  // Hero Rank color token
  const heroCard = $('rankHeroCard');
  if (heroCard) heroCard.style.setProperty('--rank-active-color', rank.color);

  $('heroPlayerName').textContent = profile.full_name || 'Player Baru';
  const rankPill = $('heroRankPill');
  const rankPillText = $('heroRankPillText');
  if (rankPillText) {
    rankPillText.textContent = `Rank ${rank.rank} (${rank.label})`;
  }
  if (rankPill) {
    rankPill.style.background = rank.color;
  }
  $('heroLevelPill').textContent = `LV ${progress.level}`;
  $('heroNextLevel').textContent = String(progress.level + 1);
  $('heroExpProgressText').textContent = `${progress.expInLevel} / ${progress.expNeeded} EXP`;
  $('heroExpBarFill').style.width = `${progress.percent.toFixed(1)}%`;
  $('heroExpProgressBarTrack')?.setAttribute('aria-valuenow', String(Math.round(progress.percent)));

  // 3D Rank Emblem
  rankScene?.updateRank(rank);
  if (store.activeTab === 'level') {
    rankScene?.start();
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
      { preserveDrawingBuffer: true }
    );
  }
  for (const tier of RANK_TIERS) {
    if (!rankMedalSnapshots.has(tier.rank)) {
      const snap = rankGuideScene.renderRankSnapshot(tier);
      if (snap) rankMedalSnapshots.set(tier.rank, snap);
    }
  }
}

function selectInspectedRank(tier) {
  if (!tier) return;
  inspectedRankKey = tier.rank;
  const lvRange = tier.maxLevel ? `LV ${tier.minLevel}–${tier.maxLevel}` : `LV ${tier.minLevel}+`;

  const stage = $('rankGuide3dStage');
  if (stage) stage.style.setProperty('--preview-tier-color', tier.color);
  $('rankGuideStageTitle').textContent = `Rank ${tier.rank} • ${tier.label}`;
  $('rankGuideStageSub').textContent = `${lvRange} • Min. ${tier.minExp.toLocaleString('id-ID')} EXP`;

  rankGuideScene?.updateRank(tier);
  rankGuideScene?.start();

  document.querySelectorAll('#rankGuideList .rank-guide-item').forEach((el) => {
    el.classList.toggle('is-previewing', el.dataset.rank === tier.rank);
  });
}

function renderRankGuideList() {
  const totalExp = Math.max(0, Number(store.profile?.total_exp) || 0);
  const progress = getLevelProgress(totalExp);
  const currentRank = getRankInfo(progress.level);

  $('rankGuideUserStatus').textContent =
    `Saat ini: Rank ${currentRank.rank} (${currentRank.label}) • LV ${progress.level} • ${totalExp.toLocaleString('id-ID')} EXP`;

  const listEl = $('rankGuideList');
  listEl.textContent = '';

  const currentIdx = RANK_TIERS.findIndex((t) => t.rank === currentRank.rank);

  RANK_TIERS.forEach((tier, idx) => {
    const isCurrent = tier.rank === currentRank.rank;
    const isReached = idx < currentIdx;
    const isNext = idx === currentIdx + 1;
    const isPreviewing = tier.rank === inspectedRankKey;

    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.rank = tier.rank;
    item.className = `rank-guide-item${isCurrent ? ' is-current' : isReached ? ' is-reached' : ' is-locked'}${isPreviewing ? ' is-previewing' : ''}`;
    item.style.setProperty('--tier-color', tier.color);
    item.addEventListener('click', () => {
      selectInspectedRank(tier);
      $('rankGuide3dStage')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    const medalWrap = document.createElement('div');
    medalWrap.className = 'rank-guide-medal-3d';
    const snapUrl = rankMedalSnapshots.get(tier.rank);
    if (snapUrl) {
      const img = document.createElement('img');
      img.src = snapUrl;
      img.alt = `Medali 3D Rank ${tier.rank}`;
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
    title.textContent = `Rank ${tier.rank} • ${tier.label}`;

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
    perk.textContent = tier.perk;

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
      status.textContent = 'Saat Ini';
    } else if (isReached) {
      status.className = 'rank-guide-status reached';
      status.textContent = 'Tercapai ✓';
    } else {
      const missing = Math.max(0, tier.minExp - totalExp);
      status.className = 'rank-guide-status locked';
      status.textContent = `Kurang ${missing.toLocaleString('id-ID')}`;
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
  const currentRank = getRankInfo(getCurrentUserLevel());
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
function renderLatihanTab() {
  const sessions = Array.isArray(store.sessions) ? store.sessions : [];
  $('historySessionCount').textContent = `${sessions.length} sesi`;

  const listEl = $('workoutHistoryList');
  const emptyEl = $('workoutHistoryEmpty');
  listEl.textContent = '';

  if (sessions.length === 0) {
    emptyEl.classList.remove('hidden');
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
    catBadge.textContent = s.category;

    const statusBadge = document.createElement('span');
    statusBadge.className = `badge ${isSurrendered ? 'badge-status-surrender' : 'badge-status-done'}`;
    statusBadge.textContent = isSurrendered ? 'Menyerah (-50% EXP)' : 'Selesai';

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
    durEl.textContent = `Durasi: ${formatDurationCompact(s.duration_seconds)}`;

    meta.append(dateEl, durEl);
    item.appendChild(meta);
    listEl.appendChild(item);
  }

  refreshIcons();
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

  // Sinkronisasi animasi SVG ke gerakan yang sedang aktif/dipratinjau
  exerciseAnimator?.setExercise(displayMove.name);
  const svgHost = $('timerExerciseSvgHost');
  svgHost?.setAttribute('aria-label', `Animasi gerakan ${displayMove.name}`);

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
    exerciseAnimator?.stop();
    listViewEl.classList.add('hidden');
    cardEl.classList.add('hidden');
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');

  if (progressViewMode !== 'timer') {
    ringScene?.stop();
    exerciseAnimator?.stop();
    cardEl.classList.add('hidden');
    listViewEl.classList.remove('hidden');
    renderProgressList(active);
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
    exerciseVisual?.classList.remove('is-animating');
    exerciseAnimator?.stop();
  }

  ringScene?.setCategory(current.category);
  if (store.activeTab === 'progress') {
    ringScene?.start();
  }
  updateTimerControlsUI(
    timer?.getElapsedSeconds() || 0,
    calcExpFromSeconds(timer?.getElapsedSeconds() || 0, { enforceMin: false }),
    Boolean(timer?.isRunning)
  );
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

  // Toggle live articulated SVG animation strictly while timer runs on Tab Progress
  const exerciseVisual = $('timerExerciseVisual');
  const motionTag = $('timerExerciseMotionTag');
  const shouldAnimate =
    Boolean(fisikMeta) &&
    Boolean(isRunning) &&
    store.activeTab === 'progress' &&
    progressViewMode === 'timer';
  exerciseVisual?.classList.toggle('is-animating', shouldAnimate);
  motionTag?.classList.toggle('hidden', !shouldAnimate);
  exerciseAnimator?.setRunning(shouldAnimate);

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
  celebrationScene?.triggerBurst(leveledUp || rankedUp);
}

// ---------- Helper Periode & Auto-Refresh Leaderboard ----------
function updateRankPeriodUI(now = new Date()) {
  const range = getPeriodRangeWib(leaderboardPeriod, now);
  const subtitleEl = $('rankPeriodSubtitle');
  if (subtitleEl) subtitleEl.textContent = range.subtitle;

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

  if (showSkeleton) {
    skeleton.classList.remove('hidden');
    podiumEl.textContent = '';
    listEl.textContent = '';
    emptyEl.classList.add('hidden');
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
    renderLeaderboard(rows);
  } catch (err) {
    if (fetchSeq !== leaderboardFetchSeq) return;
    if (!silent && !isGuestMode()) {
      showToast(err.message || 'Gagal memuat papan peringkat.', 'error');
    }
    if (showSkeleton) {
      emptyEl.classList.remove('hidden');
    }
  } finally {
    if (fetchSeq === leaderboardFetchSeq && showSkeleton) {
      skeleton.classList.add('hidden');
    }
  }
}

function renderLeaderboard(rows) {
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
    rankLabel.textContent = `Rank ${r.rank} • ${r.label}`;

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
    name.textContent = isMe ? `${p.full_name} (Kamu)` : p.full_name || 'Player';

    const sub = document.createElement('div');
    sub.className = 'leader-sub';

    const badge = document.createElement('span');
    badge.className = 'badge badge-rank';
    badge.style.borderColor = r.color;
    badge.style.color = r.color;
    badge.textContent = `Rank ${r.rank} • ${r.label}`;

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
  $('sheetPlayerName').textContent = player.full_name || 'Player';
  $('sheetPlayerMeta').textContent = `Rank ${r.rank} • ${r.label} • ${range.label}: ${formatDurationCompact(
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
      badge.textContent = s.category;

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
  const profile = store.profile || { full_name: 'Tamu LevelUP', total_exp: 0 };
  const lv = getLevelProgress(profile.total_exp).level;
  const r = getRankInfo(lv);

  renderAvatarElement(
    $('profileAvatarInner'),
    profile.full_name,
    pendingAvatarDataUrl || profile.avatar_url,
    { id: profile.id, isCurrentUser: true }
  );
  $('profileDisplayName').textContent = guest ? 'Tamu LevelUP' : profile.full_name || 'Player Baru';
  $('profileEmail').textContent = guest
    ? 'Belum masuk • Ketuk tombol untuk Masuk / Daftar'
    : store.mode === 'demo'
    ? 'Mode Demo Lokal (data tersimpan di perangkat)'
    : store.user?.email || '';
  $('profileRankBadge').textContent = `Rank ${r.rank} • ${r.label} • LV ${lv}`;

  $('profileNameInput').value = guest ? '' : profile.full_name || '';
  $('profileBirthYearInput').value = !guest && profile.birth_year ? String(profile.birth_year) : '';
  updateAgeCalculation();

  const logoutBtn = $('logoutBtn');
  if (logoutBtn) {
    const labelText = guest ? 'Masuk / Daftar Akun' : 'Keluar';
    const iconName = guest ? 'log-in' : 'log-out';
    if (logoutBtn.dataset.guest !== String(guest)) {
      logoutBtn.dataset.guest = String(guest);
      logoutBtn.className = guest ? 'btn btn-primary btn-full' : 'btn btn-danger-outline btn-full';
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

// ---------- Auth Screen Flow ----------
function setAuthMode(mode) {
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
    authMode === 'register' ? 'Contoh: raka_pratama (tanpa spasi)' : 'Masukkan username'
  );
  $('authError').classList.add('hidden');
  $('authSubmitBtn').querySelector('span').textContent =
    authMode === 'register' ? 'Buat Akun Baru' : 'Masuk ke LevelUP';
  $('authPassword').setAttribute(
    'autocomplete',
    authMode === 'register' ? 'new-password' : 'current-password'
  );
}

function openAuthModal(mode = 'login') {
  setAuthMode(mode);
  $('authScreen').classList.remove('hidden');
  $('authConfigNotice').classList.toggle('hidden', isSupabaseConfigured());
  refreshIcons();
  setTimeout(() => {
    const focusEl = mode === 'register' ? $('authFullName') : $('authUsername');
    focusEl?.focus({ preventScroll: true });
  }, 50);
}

function closeAuthModal() {
  $('authScreen').classList.add('hidden');
  $('authError')?.classList.add('hidden');
}

async function enterGuestMode() {
  timer?.pause();
  timer?.reset();
  store.mode = 'guest';
  store.user = null;
  store.profile = {
    id: null,
    full_name: 'Tamu LevelUP',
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
  const errorEl = $('authError');
  const submitBtn = $('authSubmitBtn');
  const fullName = $('authFullName').value.trim();
  const rawUsername = $('authUsername').value.trim();
  const password = $('authPassword').value;
  const ageRaw = $('authAge')?.value.trim() || '';

  if (authMode === 'register' && fullName.length < 2) {
    errorEl.textContent = 'Nama lengkap wajib diisi (minimal 2 karakter).';
    errorEl.classList.remove('hidden');
    $('authFullName').focus();
    return;
  }

  const userCheck = validateUsername(rawUsername);
  if (!userCheck.valid) {
    errorEl.textContent = userCheck.error;
    errorEl.classList.remove('hidden');
    $('authUsername').focus();
    return;
  }

  if (!password || password.length < 6) {
    errorEl.textContent = 'Password minimal 6 karakter.';
    errorEl.classList.remove('hidden');
    $('authPassword').focus();
    return;
  }

  let parsedAge = null;
  if (authMode === 'register') {
    parsedAge = Math.floor(Number(ageRaw));
    if (!ageRaw || !Number.isFinite(parsedAge) || parsedAge < 5 || parsedAge > 100) {
      errorEl.textContent = 'Masukkan umur yang valid (5 – 100 tahun).';
      errorEl.classList.remove('hidden');
      $('authAge')?.focus();
      return;
    }
  }

  errorEl.classList.add('hidden');
  submitBtn.disabled = true;

  try {
    if (authMode === 'register') {
      const result = await signUpWithUsername({
        fullName,
        username: userCheck.username,
        password,
        age: parsedAge,
      });
      if (!result.session) {
        showToast(
          'Akun dibuat! Matikan "Confirm email" di Supabase (Auth → Providers → Email) agar bisa langsung login dengan username.',
          'warning'
        );
        setAuthMode('login');
        return;
      }
      showToast('Akun berhasil dibuat! Selamat datang di LevelUP.', 'success');
    } else {
      await signInWithUsername(userCheck.username, password);
      showToast('Berhasil masuk!', 'success');
    }
    await enterAppShell();
  } catch (err) {
    errorEl.textContent = err.message || 'Autentikasi gagal. Periksa username dan password Anda.';
    errorEl.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
  }
}

// ---------- Inisialisasi Aplikasi ----------
async function initApp() {
  // 0. Kunci warna background profil random user SEKALI saat awal buka aplikasi
  getOrCreateUserAvatarBg();

  // 1. Tema tersimpan di localStorage (default: dark)
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
  applyTheme(savedTheme);

  // 2. Jam digital & tanggal real-time Indonesia
  initClock($('clockDate'), $('clockTime'));

  // 3. Inisialisasi 3D Scenes (Three.js)
  rankScene = new RankEmblemScene($('rankCanvasWrap'), $('rank3dFallback'));
  ringScene = new ProgressRingScene($('progressRingCanvasWrap'), $('progressRingFallback'));
  celebrationScene = new CelebrationScene(
    $('celebrationCanvasWrap'),
    $('celebrationIconFallback')
  );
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
  $('headerThemeBtn').addEventListener('click', openThemeModal);
  $('profileThemeBtn').addEventListener('click', openThemeModal);
  $('closeThemeModalBtn').addEventListener('click', () =>
    $('themeModalBackdrop').classList.add('hidden')
  );
  $('themeModalBackdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
  });

  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('onboardingCtaBtn').addEventListener('click', () => switchTab('latihan'));
  $('heroRankPill').addEventListener('click', openRankGuideSheet);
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

  // 2 Card Kategori Kiri-Kanan (Fisik & IQ)
  $('chooseFisikCard').addEventListener('click', () => {
    setLatihanMode('Fisik');
    $('fisikForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('chooseIqCard').addEventListener('click', () => {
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
    if (e.target.closest('#headerThemeBtn, #profileThemeBtn, #themeModalBackdrop, #rankPeriodFilter')) return;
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

  $('logoutBtn').addEventListener('click', async () => {
    if (isGuestMode()) {
      openAuthModal('login');
      return;
    }
    timer?.reset();
    pendingAvatarFile = null;
    pendingAvatarDataUrl = null;
    await signOutUser();
    showToast('Anda telah keluar.', 'info');
    await enterGuestMode();
  });

  // Auth Popup Modal Events (Solo Leveling System Window)
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
  });
  $('authForm').addEventListener('submit', handleAuthSubmit);
  $('closeAuthModalBtn').addEventListener('click', closeAuthModal);
  $('authScreen').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAuthModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('authScreen').classList.contains('hidden')) {
      closeAuthModal();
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
      exerciseAnimator?.stop();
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
          parseFisikMeta(getSelectedWorkout())
        ) {
          exerciseAnimator?.start();
        }
      }
    }
  });

  // 6. Cek sesi login Supabase saat startup
  if (isSupabaseConfigured()) {
    const session = await getActiveSupabaseSession();
    if (session?.user) {
      store.mode = 'supabase';
      store.user = session.user;
      store.profile = await ensureSupabaseProfile(session.user);
      await enterAppShell();
      return;
    }
  }

  refreshIcons();
  await enterGuestMode();
}

document.addEventListener('DOMContentLoaded', initApp);
