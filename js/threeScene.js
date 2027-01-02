// ============================================================================
// LevelUP - Lightweight Mobile-Friendly 3D Motion Graphics (Three.js)
// - RankEmblemScene  : Floating 3D Rank Crystal (touch/drag interactive)
// - ProgressRingScene: Dynamic 3D Ambient Timer Ring
// - CelebrationScene : 3D Particle Burst + Spinning Crystal on Complete
// Optimasi baterai mobile:
// - Pixel ratio dibatasi Math.min(window.devicePixelRatio, 2)
// - Animation loop dihentikan (cancelAnimationFrame) saat tab tersembunyi
// ============================================================================

import * as THREE from 'three';
import { unlockMedalAudio, playMedalBeast360Sfx } from './medalSfx.js';

const isMobileGpu =
  /Android|iPhone|iPad|Mobile|;\s*wv\)/i.test(navigator.userAgent || '') ||
  Boolean(window.Capacitor?.isNativePlatform?.());

/** Buat WebGLRenderer tajam HD dengan error-safe fallback */
function createSafeRenderer(container, { preserveDrawingBuffer = false } = {}) {
  try {
    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 150);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.insertBefore(renderer.domElement, container.firstChild);
    return renderer;
  } catch {
    return null;
  }
}

/** Palet warna & metadata medali Guild RPG per Rank (? -> F -> S) */
function getGuildMedalPalette(rankInfo) {
  const rank = String(rankInfo?.rank || 'F').toUpperCase();
  const palettes = {
    '?': {
      rank: '?',
      label: 'Unknown',
      beast: 'Terkunci',
      rim: '#334155',
      rimEmissive: '#0F172A',
      accent: '#64748B',
      enamelInner: '#111827',
      enamelOuter: '#030712',
      border: '#475569',
      letterTop: '#CBD5E1',
      letterBottom: '#475569',
      star: '#475569',
      stars: 0,
      medalImage: null,
      isMystery: true,
    },
    F: {
      rank: 'F',
      label: 'Pemula',
      beast: 'Anak Macan',
      rim: '#C87D55',
      rimEmissive: '#6E3B21',
      accent: '#E09A6E',
      enamelInner: '#362119',
      enamelOuter: '#18100C',
      border: '#D9A07C',
      letterTop: '#FFF1E6',
      letterBottom: '#C87D55',
      star: '#E09A6E',
      stars: 1,
      medalImage: './assets/medals/rank-f.png',
    },
    E: {
      rank: 'E',
      label: 'Pemula',
      beast: 'Serigala Hutan',
      rim: '#34D399',
      rimEmissive: '#057A55',
      accent: '#B48A5A',
      enamelInner: '#0F2E24',
      enamelOuter: '#071712',
      border: '#6EE7B7',
      letterTop: '#ECFDF5',
      letterBottom: '#34D399',
      star: '#6EE7B7',
      stars: 2,
      medalImage: './assets/medals/rank-e.png',
    },
    D: {
      rank: 'D',
      label: 'Senior',
      beast: 'Beruang Buas',
      rim: '#60A5FA',
      rimEmissive: '#1D4ED8',
      accent: '#93C5FD',
      enamelInner: '#13263E',
      enamelOuter: '#091220',
      border: '#BAE6FD',
      letterTop: '#F0F9FF',
      letterBottom: '#38BDF8',
      star: '#7DD3FC',
      stars: 3,
      medalImage: './assets/medals/rank-d.png',
    },
    C: {
      rank: 'C',
      label: 'Senior',
      beast: 'Macan Kumbang',
      rim: '#A855F7',
      rimEmissive: '#581C87',
      accent: '#C084FC',
      enamelInner: '#211338',
      enamelOuter: '#0E0819',
      border: '#D8B4FE',
      letterTop: '#FAF5FF',
      letterBottom: '#A855F7',
      star: '#C084FC',
      stars: 4,
      medalImage: './assets/medals/rank-c.png',
    },
    B: {
      rank: 'B',
      label: 'Veteran',
      beast: 'Harimau Loreng',
      rim: '#FBBF24',
      rimEmissive: '#B45309',
      accent: '#FDE68A',
      enamelInner: '#36240B',
      enamelOuter: '#170F05',
      border: '#FDE68A',
      letterTop: '#FFFBEB',
      letterBottom: '#F59E0B',
      star: '#FDE68A',
      stars: 5,
      medalImage: './assets/medals/rank-b.png',
    },
    A: {
      rank: 'A',
      label: 'Komandan',
      beast: 'Singa Panglima',
      rim: '#F59E0B',
      rimEmissive: '#DC2626',
      accent: '#FCA5A5',
      enamelInner: '#3B1114',
      enamelOuter: '#180608',
      border: '#FDE68A',
      letterTop: '#FFFBEB',
      letterBottom: '#F59E0B',
      star: '#FBBF24',
      stars: 6,
      medalImage: './assets/medals/rank-a.png',
    },
    S: {
      rank: 'S',
      label: 'Legenda',
      beast: 'Naga Purba',
      rim: '#38BDF8',
      rimEmissive: '#0284C7',
      accent: '#E0F2FE',
      enamelInner: '#0C2B4D',
      enamelOuter: '#040E1F',
      border: '#7DD3FC',
      letterTop: '#F0F9FF',
      letterBottom: '#38BDF8',
      star: '#7DD3FC',
      stars: 7,
      medalImage: './assets/medals/rank-s.png',
    },
  };
  return palettes[rank] || palettes.F;
}

/** Menggambar bintang 5 sudut untuk hiasan bagian belakang medali */
function drawStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Membuat tekstur resolusi tinggi 512x512 untuk sisi belakang Medali Guild 3D
 * (engraved metallic backplate dengan nama beast, huruf rank, & bintang 1–7).
 */
function createGuildMedalBackTexture(rankInfo) {
  const pal = getGuildMedalPalette(rankInfo);
  const rank = pal.rank;
  const label = String(rankInfo?.label || pal.label).toUpperCase();
  const beast = String(rankInfo?.beast || pal.beast).toUpperCase();

  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Deep brushed enamel radial gradient
  const bg = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy, size * 0.52);
  bg.addColorStop(0, pal.enamelInner);
  bg.addColorStop(0.76, pal.enamelOuter);
  bg.addColorStop(1, '#070B14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric lathe rings
  for (let r = 80; r <= 232; r += 16) {
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Diagonal metallic sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.4, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(0.65, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.1)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  // Double engraved borders
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(cx, cy, 200, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Inner notch ticks
  const tickCount = 24;
  for (let i = 0; i < tickCount; i += 1) {
    const a = (i / tickCount) * Math.PI * 2;
    const inner = i % 3 === 0 ? 182 : 190;
    ctx.strokeStyle = i % 3 === 0 ? pal.border : pal.rim;
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 199, cy + Math.sin(a) * 199);
    ctx.stroke();
  }

  // Top Rank Stars (arc 1–7)
  const stars = Math.min(7, Math.max(1, pal.stars));
  const step = stars >= 6 ? 0.145 : 0.17;
  const startAngle = -Math.PI / 2 - ((stars - 1) * step) / 2;
  for (let i = 0; i < stars; i += 1) {
    const angle = stars === 1 ? -Math.PI / 2 : startAngle + i * step;
    const sr = 148;
    drawStar(
      ctx,
      cx + Math.cos(angle) * sr,
      cy + Math.sin(angle) * sr,
      stars <= 2 ? 15 : 11,
      stars <= 2 ? 7 : 5,
      pal.star
    );
  }

  // Giant metallic Rank Letter
  const letterGrad = ctx.createLinearGradient(cx, cy - 90, cx, cy + 75);
  letterGrad.addColorStop(0, pal.letterTop);
  letterGrad.addColorStop(1, pal.letterBottom);
  ctx.save();
  ctx.font = '800 186px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(5, 8, 16, 0.78)';
  ctx.strokeText(rank, cx, cy - 8);
  ctx.shadowColor = pal.rim;
  ctx.shadowBlur = 16;
  ctx.fillStyle = letterGrad;
  ctx.fillText(rank, cx, cy - 8);
  ctx.restore();

  // Beast name engraved text
  ctx.save();
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.border;
  ctx.fillText(beast, cx, cy + 90);
  ctx.restore();

  // Bottom engraved ribbon pill
  ctx.save();
  const pillW = 290;
  const pillH = 42;
  const pillX = cx - pillW / 2;
  const pillY = cy + 122;
  ctx.fillStyle = 'rgba(8, 12, 22, 0.85)';
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 21);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.letterTop;
  ctx.fillText(`RANK ${rank} • ${label}`, cx, pillY + pillH / 2 + 1);
  ctx.restore();

  // Subtle LEVELUP stamp at top arch
  ctx.save();
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillText('LEVELUP GUILD', cx, cy - 178);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Tekstur 512x512 gelap misteri untuk mode tamu sebelum login (Rank ? • Unknown) */
function createMysteryMedalTexture() {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Pitch-dark slate radial enamel
  const bg = ctx.createRadialGradient(cx, cy - 35, 16, cx, cy, size * 0.52);
  bg.addColorStop(0, '#1E293B');
  bg.addColorStop(0.55, '#0B1120');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle dark forged metal rings
  for (let r = 82; r <= 228; r += 20) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer engraved dark iron rim
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(cx, cy, 200, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Inner dark shadow shield silhouette
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 135);
  ctx.lineTo(cx + 112, cy - 92);
  ctx.lineTo(cx + 94, cy + 48);
  ctx.lineTo(cx, cy + 128);
  ctx.lineTo(cx - 94, cy + 48);
  ctx.lineTo(cx - 112, cy - 92);
  ctx.closePath();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // Prominent mysterious '?' emblem
  const qGrad = ctx.createLinearGradient(cx, cy - 110, cx, cy + 85);
  qGrad.addColorStop(0, '#E2E8F0');
  qGrad.addColorStop(0.55, '#94A3B8');
  qGrad.addColorStop(1, '#334155');

  ctx.save();
  ctx.font = '900 228px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeText('?', cx, cy - 4);
  ctx.shadowColor = 'rgba(148, 163, 184, 0.35)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = qGrad;
  ctx.fillText('?', cx, cy - 4);
  ctx.restore();

  // Bottom dark pill: RANK ? • UNKNOWN
  ctx.save();
  const pillW = 290;
  const pillH = 42;
  const pillX = cx - pillW / 2;
  const pillY = cy + 124;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 21);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText('RANK ? • UNKNOWN', cx, pillY + pillH / 2 + 1);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Membuat bump map grayscale dari HTMLImageElement agar pencahayaan relief 3D hidup */
function createBumpTextureFromImage(img) {
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
      const a = d[i + 3] / 255;
      const v = Math.round(lum * a);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const bumpTex = new THREE.CanvasTexture(canvas);
    bumpTex.needsUpdate = true;
    return bumpTex;
  } catch {
    return null;
  }
}

/** Membangun siluet ExtrudeGeometry 3D unik untuk tiap Rank F–S */
function createRankBackingShape(rank) {
  const shape = new THREE.Shape();
  if (rank === '?' || rank === 'F') {
    // 5-point heraldic shield (Unknown / Anak Macan)
    shape.moveTo(0, 0.86);
    shape.lineTo(0.74, 0.62);
    shape.lineTo(0.62, -0.34);
    shape.lineTo(0, -0.94);
    shape.lineTo(-0.62, -0.34);
    shape.lineTo(-0.74, 0.62);
    shape.closePath();
  } else if (rank === 'E') {
    // Crescent-inspired rounded emblem (Serigala Hutan)
    shape.absarc(0, -0.02, 0.84, 0, Math.PI * 2, false);
  } else if (rank === 'D') {
    // Spiked fortress shield (Beruang Buas)
    shape.moveTo(0, 0.9);
    shape.lineTo(0.74, 0.64);
    shape.lineTo(0.68, -0.32);
    shape.lineTo(0, -0.96);
    shape.lineTo(-0.68, -0.32);
    shape.lineTo(-0.74, 0.64);
    shape.closePath();
  } else if (rank === 'C') {
    // 4-point obsidian cross-star (Macan Kumbang)
    shape.moveTo(0, 1.0);
    shape.lineTo(0.32, 0.34);
    shape.lineTo(0.98, 0);
    shape.lineTo(0.32, -0.34);
    shape.lineTo(0, -1.0);
    shape.lineTo(-0.32, -0.34);
    shape.lineTo(-0.98, 0);
    shape.lineTo(-0.32, 0.34);
    shape.closePath();
  } else if (rank === 'B') {
    // Octagonal apex crest (Harimau Loreng)
    const r = 0.86;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
  } else if (rank === 'A') {
    // Paladin lion shield (Singa Panglima)
    shape.moveTo(0, 0.94);
    shape.lineTo(0.68, 0.64);
    shape.lineTo(0.78, 0.04);
    shape.lineTo(0.54, -0.58);
    shape.lineTo(0, -0.96);
    shape.lineTo(-0.54, -0.58);
    shape.lineTo(-0.78, 0.04);
    shape.lineTo(-0.68, 0.64);
    shape.closePath();
  } else {
    // Rank S mythic dragon crest (Naga Purba)
    shape.moveTo(0, 0.96);
    shape.lineTo(0.72, 0.72);
    shape.lineTo(0.88, 0.06);
    shape.lineTo(0.64, -0.58);
    shape.lineTo(0, -0.98);
    shape.lineTo(-0.64, -0.58);
    shape.lineTo(-0.88, 0.06);
    shape.lineTo(-0.72, 0.72);
    shape.closePath();
  }
  return shape;
}

/** Shared cache untuk TextureLoader & bumpMap agar perpindahan rank instan */
const medalTextureLoader = new THREE.TextureLoader();
const medalAssetCache = new Map(); // url -> { colorTex, bumpTex, loaded }

function getOrLoadMedalAsset(url, onLoad) {
  if (!url) return null;
  if (medalAssetCache.has(url)) {
    const entry = medalAssetCache.get(url);
    if (entry.loaded && onLoad) onLoad(entry);
    else if (onLoad) entry.callbacks.push(onLoad);
    return entry;
  }

  const entry = {
    colorTex: null,
    bumpTex: null,
    loaded: false,
    callbacks: onLoad ? [onLoad] : [],
  };
  medalAssetCache.set(url, entry);

  medalTextureLoader.load(
    url,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      entry.colorTex = tex;
      entry.bumpTex = createBumpTextureFromImage(tex.image);
      entry.loaded = true;
      const cbs = entry.callbacks.splice(0);
      cbs.forEach((cb) => cb(entry));
    },
    undefined,
    () => {
      entry.callbacks.length = 0;
    }
  );
  return entry;
}

/**
 * 1) 3D Sculpted Beast Rank Medal Scene (Tab Level & Modal Daftar Rank)
 * - Menampilkan relief HD medali hewan buas (F Anak Macan .. S Naga Purba)
 * - Extruded 3D backing frame, sayap/kapak/spike/obsidian unik tiap rank
 * - Layered metallic thickness stack + engraved guild backplate 180°
 * - Touch/pointer drag 360° mulus + animasi orbit & partikel
 */
export class RankEmblemScene {
  constructor(container, fallbackEl, options = {}) {
    this.container = container;
    this.fallbackEl = fallbackEl;
    this.active = false;
    this.rafId = null;
    this.tier = -1;
    this.currentRankKey = '';
    this.currentRankCode = 'F';
    this.backTexture = null;
    this.isDragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.targetRotY = 0;
    this.targetRotX = 0.06;
    this.clock = new THREE.Clock();

    this.renderer = createSafeRenderer(container, options);
    if (!this.renderer) {
      fallbackEl?.classList.remove('hidden');
      return;
    }
    fallbackEl?.classList.add('hidden');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, this.getAspect(), 0.1, 100);
    this.camera.position.z = 4.65;

    // Pencahayaan 3 titik studio agar relief logam berkilau tajam saat diputar
    const ambient = new THREE.AmbientLight(0xffffff, 1.15);
    this.frontFill = new THREE.DirectionalLight(0xffffff, 1.05);
    this.frontFill.position.set(0, 0.5, 5.5);
    this.keyLight = new THREE.DirectionalLight(0xfde68a, 1.85);
    this.keyLight.position.set(3.2, 4, 4);
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.5);
    this.rimLight.position.set(-4, -2, 3);
    this.backLight = new THREE.DirectionalLight(0xe2e8f0, 1.0);
    this.backLight.position.set(0, 1, -5);
    this.scene.add(ambient, this.frontFill, this.keyLight, this.rimLight, this.backLight);

    // Group utama (drag sentuh & floating bob)
    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Sub-group Medali 3D
    this.medalGroup = new THREE.Group();
    this.group.add(this.medalGroup);

    this.rimMaterial = new THREE.MeshStandardMaterial({
      color: 0xc87d55,
      emissive: 0x6e3b21,
      emissiveIntensity: 0.34,
      metalness: 0.8,
      roughness: 0.24,
    });

    // Dynamic 3D backing frame & rank-specific sculpted ornaments
    this.frameGroup = new THREE.Group();
    this.medalGroup.add(this.frameGroup);

    this.ornamentGroup = new THREE.Group();
    this.medalGroup.add(this.ornamentGroup);

    // Lapisan ketebalan 3D alpha-mask (memberikan depth solid pada sayap/kapak/tanduk)
    this.reliefPlaneGeo = new THREE.PlaneGeometry(2.38, 2.38);
    this.depthSliceMats = [];
    this.depthSlices = [];
    const sliceZ = [0.105, 0.082, 0.058];
    for (let i = 0; i < sliceZ.length; i += 1) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xc87d55,
        emissive: 0x6e3b21,
        emissiveIntensity: 0.24,
        metalness: 0.85,
        roughness: 0.28,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.reliefPlaneGeo, mat);
      mesh.position.z = sliceZ[i];
      mesh.visible = false;
      this.depthSliceMats.push(mat);
      this.depthSlices.push(mesh);
      this.medalGroup.add(mesh);
    }

    // Sisi depan HD Sculpted Relief (PNG transparan + bump map otomatis)
    this.frontReliefMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.05,
      metalness: 0.22,
      roughness: 0.36,
      side: THREE.FrontSide,
    });
    this.frontFace = new THREE.Mesh(this.reliefPlaneGeo, this.frontReliefMat);
    this.frontFace.position.z = 0.132;
    this.frontFace.visible = false;
    this.medalGroup.add(this.frontFace);

    // Sisi depan & belakang lingkaran khusus mode misteri gelap '?' (mode tamu sebelum login)
    const faceDiscGeo = new THREE.CircleGeometry(0.76, 48);
    this.mysteryTexture = null;
    this.mysteryFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.38,
    });
    this.mysteryFrontFace = new THREE.Mesh(faceDiscGeo, this.mysteryFrontMat);
    this.mysteryFrontFace.position.z = 0.088;
    this.mysteryFrontFace.visible = false;
    this.medalGroup.add(this.mysteryFrontFace);

    // Sisi belakang Engraved Guild Backplate (tampak saat diputar 180°)
    this.backMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.26,
      roughness: 0.34,
    });
    this.backFace = new THREE.Mesh(faceDiscGeo, this.backMaterial);
    this.backFace.position.z = -0.105;
    this.backFace.rotation.y = Math.PI;
    this.medalGroup.add(this.backFace);

    // Cincin orbit ganda
    const ringSegs = 64;
    const ringGeo1 = new THREE.TorusGeometry(1.56, 0.022, 10, ringSegs);
    this.ringMat1 = new THREE.MeshBasicMaterial({
      color: 0xc87d55,
      transparent: true,
      opacity: 0.52,
    });
    this.ring1 = new THREE.Mesh(ringGeo1, this.ringMat1);
    this.ring1.rotation.x = Math.PI * 0.38;
    this.group.add(this.ring1);

    const ringGeo2 = new THREE.TorusGeometry(1.8, 0.015, 8, ringSegs);
    this.ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x6e3b21,
      transparent: true,
      opacity: 0.34,
    });
    this.ring2 = new THREE.Mesh(ringGeo2, this.ringMat2);
    this.ring2.rotation.x = -Math.PI * 0.32;
    this.ring2.rotation.y = Math.PI * 0.22;
    this.group.add(this.ring2);

    // Partikel energi kosmik halus
    const pCount = 52;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const r = 1.65 + Math.random() * 1.15;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: 0xc87d55,
      size: 0.056,
      transparent: true,
      opacity: 0.72,
    });
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.scene.add(this.particles);

    // Default Rank F (Anak Macan)
    this.updateRank({
      rank: 'F',
      label: 'Pemula',
      beast: 'Anak Macan',
      color: '#C87D55',
      secondary: '#7C4A32',
      tier: 0,
      medalImage: './assets/medals/rank-f.png',
    });

    this.bindTouchRotation();
    this.handleResize = () => this.resize();
    window.addEventListener('resize', this.handleResize);
  }

  getAspect() {
    const w = Math.max(this.container.clientWidth, 160);
    const h = Math.max(this.container.clientHeight, 150);
    return w / h;
  }

  clearGroup(grp) {
    while (grp.children.length > 0) {
      const child = grp.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  }

  rebuildMedalGeometry(rankCode, primaryColor, secondaryColor, accentColor) {
    this.clearGroup(this.frameGroup);
    this.clearGroup(this.ornamentGroup);

    const backingShape = createRankBackingShape(rankCode);
    const extrudeGeo = new THREE.ExtrudeGeometry(backingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.024,
      bevelSegments: 2,
      curveSegments: 24,
    });
    extrudeGeo.translate(0, 0, -0.06);
    const backingMesh = new THREE.Mesh(extrudeGeo, this.rimMaterial);
    backingMesh.position.z = -0.015;
    this.frameGroup.add(backingMesh);

    // Ring kait gantung kecil di atas medali
    const bailGeo = new THREE.TorusGeometry(0.14, 0.036, 10, 24);
    const bailMesh = new THREE.Mesh(bailGeo, this.rimMaterial);
    bailMesh.position.set(0, rankCode === 'C' ? 1.12 : 1.04, 0);
    this.frameGroup.add(bailMesh);

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: secondaryColor,
      emissiveIntensity: 0.44,
      metalness: 0.82,
      roughness: 0.22,
    });

    if (rankCode === '?') {
      // 4 dark iron corner rivets for locked mystery shield
      const studGeo = new THREE.SphereGeometry(0.052, 10, 10);
      [[-0.68, 0.56], [0.68, 0.56], [-0.56, -0.3], [0.56, -0.3]].forEach(([x, y]) => {
        const stud = new THREE.Mesh(studGeo, accentMat.clone());
        stud.position.set(x, y, 0.02);
        this.ornamentGroup.add(stud);
      });
    } else if (rankCode === 'F') {
      // 4 rivet sudut perisai tembaga
      const studGeo = new THREE.SphereGeometry(0.055, 10, 10);
      [[-0.68, 0.56], [0.68, 0.56], [-0.56, -0.3], [0.56, -0.3]].forEach(([x, y]) => {
        const stud = new THREE.Mesh(studGeo, accentMat.clone());
        stud.position.set(x, y, 0.02);
        this.ornamentGroup.add(stud);
      });
    } else if (rankCode === 'E') {
      // Crescent emerald outer arc
      const arcGeo = new THREE.TorusGeometry(0.95, 0.04, 10, 36, Math.PI * 1.45);
      const arc = new THREE.Mesh(arcGeo, accentMat.clone());
      arc.rotation.z = Math.PI * 0.78;
      this.ornamentGroup.add(arc);
    } else if (rankCode === 'D') {
      // Fortress steel spikes
      const spikeGeo = new THREE.ConeGeometry(0.075, 0.26, 4);
      [
        [-0.78, 0.52, Math.PI * 0.32],
        [0.78, 0.52, -Math.PI * 0.32],
        [-0.82, 0.06, Math.PI * 0.5],
        [0.82, 0.06, -Math.PI * 0.5],
        [-0.68, -0.44, Math.PI * 0.68],
        [0.68, -0.44, -Math.PI * 0.68],
      ].forEach(([x, y, rz]) => {
        const spike = new THREE.Mesh(spikeGeo, accentMat.clone());
        spike.position.set(x, y, 0.01);
        spike.rotation.z = rz;
        this.ornamentGroup.add(spike);
      });
    } else if (rankCode === 'C') {
      // 4 diagonal violet crystal blades
      const bladeGeo = new THREE.OctahedronGeometry(0.14, 0);
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const blade = new THREE.Mesh(bladeGeo, accentMat.clone());
        blade.scale.set(0.55, 1.9, 0.4);
        blade.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0.0);
        blade.rotation.z = a - Math.PI / 2;
        this.ornamentGroup.add(blade);
      }
    } else if (rankCode === 'B') {
      // Crossed golden battle-axe shafts behind crest
      const shaftGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.08, 10);
      [-0.68, 0.68].forEach((rz) => {
        const shaft = new THREE.Mesh(shaftGeo, accentMat.clone());
        shaft.rotation.z = rz;
        shaft.position.z = -0.05;
        this.ornamentGroup.add(shaft);
      });
      const haloGeo = new THREE.TorusGeometry(1.18, 0.022, 10, 48);
      this.ornamentGroup.add(new THREE.Mesh(haloGeo, accentMat.clone()));
    } else if (rankCode === 'A') {
      // Sweeping paladin wing blades & fiery halo
      const wingGeo = new THREE.ConeGeometry(0.1, 0.42, 4);
      [-1, 1].forEach((dir) => {
        for (let i = 0; i < 4; i += 1) {
          const feather = new THREE.Mesh(wingGeo, accentMat.clone());
          feather.position.set(dir * (0.94 + i * 0.06), 0.1 + i * 0.16, -0.03);
          feather.rotation.z = dir * -(Math.PI * 0.42 - i * 0.14);
          this.ornamentGroup.add(feather);
        }
      });
      const haloGeo = new THREE.TorusGeometry(1.24, 0.024, 10, 48);
      this.ornamentGroup.add(new THREE.Mesh(haloGeo, accentMat.clone()));
    } else {
      // Rank S mythic lightning dragon wings + energized double halo
      const wingGeo = new THREE.ConeGeometry(0.095, 0.48, 4);
      [-1, 1].forEach((dir) => {
        for (let i = 0; i < 5; i += 1) {
          const horn = new THREE.Mesh(wingGeo, accentMat.clone());
          horn.position.set(dir * (0.96 + i * 0.055), -0.06 + i * 0.17, -0.02);
          horn.rotation.z = dir * -(Math.PI * 0.48 - i * 0.16);
          this.ornamentGroup.add(horn);
        }
      });
      const halo1 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.026, 10, 56), accentMat.clone());
      this.ornamentGroup.add(halo1);
    }

    accentMat.dispose();
  }

  applyLoadedMedalTexture(assetEntry, expectedRank) {
    if (!assetEntry?.colorTex || this.currentRankCode !== expectedRank) return;
    this.frontReliefMat.map = assetEntry.colorTex;
    this.frontReliefMat.bumpMap = assetEntry.bumpTex || null;
    this.frontReliefMat.bumpScale = 0.075;
    this.frontReliefMat.needsUpdate = true;
    this.frontFace.visible = true;

    for (let i = 0; i < this.depthSliceMats.length; i += 1) {
      const m = this.depthSliceMats[i];
      m.alphaMap = null;
      m.map = assetEntry.colorTex;
      m.needsUpdate = true;
      this.depthSlices[i].visible = true;
    }
  }

  bindTouchRotation() {
    const el = this.renderer.domElement;
    this.spin360Accum = 0;
    const onStart = (x, y) => {
      unlockMedalAudio();
      this.isDragging = true;
      this.lastX = x;
      this.lastY = y;
    };
    const onMove = (x, y) => {
      if (!this.isDragging) return;
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      const deltaAngle = dx * 0.022;
      this.targetRotY += deltaAngle;
      this.targetRotX = Math.max(-0.85, Math.min(0.85, this.targetRotX + dy * 0.009));

      // Akumulasi rotasi horizontal: suara hewan HANYA bunyi ketika genap 360° (2π rad)
      this.spin360Accum += Math.abs(deltaAngle);
      if (this.spin360Accum >= Math.PI * 2) {
        this.spin360Accum -= Math.PI * 2;
        playMedalBeast360Sfx(this.currentRankCode);
      }

      this.lastX = x;
      this.lastY = y;
    };
    const onEnd = () => {
      this.isDragging = false;
    };

    el.addEventListener('pointerdown', (e) => {
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', (e) => {
      onMove(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  updateRank(rankInfo) {
    if (!rankInfo) return;
    if (this.fallbackEl) {
      this.fallbackEl.textContent = rankInfo.rank;
      this.fallbackEl.style.background = `linear-gradient(135deg, ${rankInfo.color}, ${rankInfo.secondary})`;
    }
    if (!this.renderer) return;

    const pal = getGuildMedalPalette(rankInfo);
    const isMystery = Boolean(pal.isMystery);
    const primaryColor = new THREE.Color(pal.rim);
    const secondaryColor = new THREE.Color(pal.rimEmissive);
    const accentColor = new THREE.Color(pal.accent);

    this.rimMaterial.color.copy(primaryColor);
    this.rimMaterial.emissive.copy(secondaryColor);
    this.rimMaterial.emissiveIntensity = isMystery ? 0.14 : 0.28 + (rankInfo.tier || 0) * 0.055;

    for (const m of this.depthSliceMats) {
      m.color.copy(primaryColor).multiplyScalar(0.75);
      m.emissive.copy(secondaryColor);
    }

    this.ringMat1.color.copy(primaryColor);
    this.ringMat1.opacity = isMystery ? 0.34 : 0.52;
    this.ringMat2.color.copy(secondaryColor);
    this.ringMat2.opacity = isMystery ? 0.22 : 0.34;
    this.particleMat.color.copy(pal.rank === 'S' ? accentColor : primaryColor);
    this.particleMat.opacity = isMystery ? 0.35 : 0.72;
    this.keyLight.color.copy(isMystery ? new THREE.Color('#64748B') : primaryColor);
    this.rimLight.color.copy(
      pal.rank === 'S' ? new THREE.Color('#38BDF8') : isMystery ? new THREE.Color('#334155') : secondaryColor
    );

    const rankKey = `${pal.rank}|${rankInfo.label || pal.label}|${pal.beast}`;
    const rankChanged = this.currentRankKey !== rankKey;
    this.currentRankCode = pal.rank;

    if (rankChanged) {
      this.currentRankKey = rankKey;
      this.spin360Accum = 0;
      this.tier = rankInfo.tier ?? 0;
      this.rebuildMedalGeometry(pal.rank, primaryColor, secondaryColor, accentColor);

      if (isMystery) {
        if (!this.mysteryTexture) {
          this.mysteryTexture = createMysteryMedalTexture();
        }
        this.mysteryFrontMat.map = this.mysteryTexture;
        this.mysteryFrontMat.needsUpdate = true;
        this.mysteryFrontFace.visible = true;

        if (this.backTexture) this.backTexture.dispose();
        this.backTexture = null;
        this.backMaterial.map = this.mysteryTexture;
        this.backMaterial.needsUpdate = true;

        this.frontFace.visible = false;
        for (const s of this.depthSlices) s.visible = false;
        return;
      }

      this.mysteryFrontFace.visible = false;
      const nextBackTex = createGuildMedalBackTexture(rankInfo);
      if (this.backTexture) this.backTexture.dispose();
      this.backTexture = nextBackTex;
      this.backMaterial.map = nextBackTex;
      this.backMaterial.needsUpdate = true;

      // Hide previous relief briefly while switching to avoid stale image flash
      this.frontFace.visible = false;
      for (const s of this.depthSlices) s.visible = false;

      const targetRank = pal.rank;
      const imageUrl = rankInfo.medalImage || pal.medalImage;
      getOrLoadMedalAsset(imageUrl, (entry) => {
        this.applyLoadedMedalTexture(entry, targetRank);
      });
    }
  }

  /** Fallback snapshot PNG 3D (utama kini langsung memakai assets/medals/rank-*.png HD) */
  renderRankSnapshot(rankInfo) {
    if (!rankInfo) return '';
    return rankInfo.medalImage || getGuildMedalPalette(rankInfo).medalImage || '';
  }

  resize() {
    if (!this.renderer) return;
    const width = Math.max(this.container.clientWidth, 160);
    const height = Math.max(this.container.clientHeight, 150);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  start() {
    if (!this.renderer || this.active) return;
    this.active = true;
    this.resize();
    this.clock.getDelta();
    let lastRenderMs = 0;
    const tick = (nowMs = 0) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      if (isMobileGpu && !this.isDragging && nowMs - lastRenderMs < 33) return;
      lastRenderMs = nowMs;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      if (!this.isDragging) {
        this.targetRotY += dt * (0.52 + this.tier * 0.045);
      }

      this.group.rotation.y += (this.targetRotY - this.group.rotation.y) * 0.1;
      const idleTilt = !this.isDragging ? Math.sin(elapsed * 1.4) * 0.07 : 0;
      this.group.rotation.x += (this.targetRotX + idleTilt - this.group.rotation.x) * 0.1;
      this.group.position.y = Math.sin(elapsed * 2.0) * 0.085;

      // Subtle lightning pulse for Rank S (Naga Purba)
      if (this.currentRankCode === 'S') {
        this.ringMat1.opacity = 0.5 + Math.sin(elapsed * 6.5) * 0.22;
        this.rimMaterial.emissiveIntensity = 0.55 + Math.sin(elapsed * 5.2) * 0.2;
      }

      this.ring1.rotation.z += dt * 0.54;
      this.ring2.rotation.z -= dt * 0.36;
      this.particles.rotation.y -= dt * 0.18;

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

/**
 * 2) 3D Ambient Timer Ring Scene (Tab Progress)
 */
export class ProgressRingScene {
  constructor(container, fallbackEl) {
    this.container = container;
    this.fallbackEl = fallbackEl;
    this.active = false;
    this.isRunning = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.renderer = createSafeRenderer(container);
    if (!this.renderer) {
      fallbackEl?.classList.remove('hidden');
      return;
    }
    fallbackEl?.classList.add('hidden');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.z = 4.6;

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    const point = new THREE.PointLight(0x38bdf8, 2.2, 20);
    point.position.set(2, 2, 4);
    this.scene.add(ambient, point);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.outerMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.28,
    });
    this.outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.085, 18, 90),
      this.outerMat
    );
    this.group.add(this.outerRing);

    this.innerMat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    this.innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.3, 0.04, 10, 48),
      this.innerMat
    );
    this.group.add(this.innerRing);

    // Orbit node indicator
    this.orbitNodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.orbitNode = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), this.orbitNodeMat);
    this.orbitNode.position.set(1.52, 0, 0);
    this.orbitPivot = new THREE.Group();
    this.orbitPivot.add(this.orbitNode);
    this.group.add(this.orbitPivot);

    // Micro particles
    const pCount = 34;
    const pos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.62 + Math.random() * 0.42;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.055,
      transparent: true,
      opacity: 0.7,
    });
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.group.add(this.particles);
  }

  setCategory(category) {
    if (!this.renderer) return;
    const isIq = category === 'IQ';
    const primary = new THREE.Color(isIq ? '#818CF8' : '#38BDF8');
    const emissive = new THREE.Color(isIq ? '#4F46E5' : '#0284C7');
    this.outerMat.color.copy(primary);
    this.outerMat.emissive.copy(emissive);
    this.innerMat.color.copy(isIq ? new THREE.Color('#38BDF8') : new THREE.Color('#818CF8'));
    this.particleMat.color.copy(primary);
  }

  setRunning(running) {
    this.isRunning = Boolean(running);
  }

  resize() {
    if (!this.renderer) return;
    const width = Math.max(this.container.clientWidth, 180);
    const height = Math.max(this.container.clientHeight, 180);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  start() {
    if (!this.renderer || this.active) return;
    this.active = true;
    this.resize();
    this.clock.getDelta();
    let lastRenderMs = 0;
    const tick = (nowMs = 0) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      if (isMobileGpu && nowMs - lastRenderMs < 33) return;
      lastRenderMs = nowMs;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const t = this.clock.elapsedTime;
      const speed = this.isRunning ? 1.85 : 0.25;

      this.orbitPivot.rotation.z -= dt * speed;
      this.innerRing.rotation.z += dt * (this.isRunning ? 0.9 : 0.14);
      this.particles.rotation.z -= dt * (this.isRunning ? 0.45 : 0.08);
      this.outerRing.rotation.x = Math.sin(t * (this.isRunning ? 2.4 : 0.8)) * (this.isRunning ? 0.16 : 0.05);
      this.outerRing.rotation.y = Math.cos(t * (this.isRunning ? 1.8 : 0.6)) * (this.isRunning ? 0.12 : 0.04);

      const pulse = this.isRunning ? 1 + Math.sin(t * 5.2) * 0.035 : 1;
      this.outerRing.scale.setScalar(pulse);
      this.outerMat.emissiveIntensity = this.isRunning ? 0.68 : 0.28;

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

/**
 * 3) 3D Particle Burst Celebration Scene (Modal Selesai Latihan / Level Up)
 */
export class CelebrationScene {
  constructor(container, fallbackEl) {
    this.container = container;
    this.fallbackEl = fallbackEl;
    this.active = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.renderer = createSafeRenderer(container);
    if (!this.renderer) {
      fallbackEl?.classList.remove('hidden');
      return;
    }
    fallbackEl?.classList.add('hidden');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 2, 0.1, 100);
    this.camera.position.z = 4.3;

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    const dir = new THREE.DirectionalLight(0xfbbf24, 1.8);
    dir.position.set(2, 3, 4);
    this.scene.add(ambient, dir);

    this.trophyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.48,
      metalness: 0.72,
      roughness: 0.2,
      flatShading: true,
    });
    this.trophy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 0), this.trophyMat);
    this.scene.add(this.trophy);

    // Burst particles
    this.particleCount = 90;
    this.positions = new Float32Array(this.particleCount * 3);
    this.velocities = [];
    const colors = new Float32Array(this.particleCount * 3);
    const palette = [
      new THREE.Color('#38BDF8'),
      new THREE.Color('#818CF8'),
      new THREE.Color('#FBBF24'),
      new THREE.Color('#34D399'),
    ];

    for (let i = 0; i < this.particleCount; i += 1) {
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      this.velocities.push(new THREE.Vector3());
    }

    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pMat = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 1,
    });
    this.burst = new THREE.Points(this.pGeo, this.pMat);
    this.scene.add(this.burst);
  }

  triggerBurst(isLevelUp = false) {
    if (!this.renderer) return;
    this.trophyMat.color.set(isLevelUp ? '#FBBF24' : '#38BDF8');
    this.trophyMat.emissive.set(isLevelUp ? '#D97706' : '#4F46E5');

    for (let i = 0; i < this.particleCount; i += 1) {
      this.positions[i * 3] = 0;
      this.positions[i * 3 + 1] = 0;
      this.positions[i * 3 + 2] = 0;
      const speed = 1.6 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      this.velocities[i].set(
        speed * Math.sin(phi) * Math.cos(theta),
        speed * Math.sin(phi) * Math.sin(theta),
        speed * Math.cos(phi)
      );
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pMat.opacity = 1;
    this.burstTime = 0;
    this.start();
  }

  start() {
    if (!this.renderer || this.active) return;
    this.active = true;
    const width = Math.max(this.container.clientWidth, 240);
    const height = Math.max(this.container.clientHeight, 150);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.clock.getDelta();

    const tick = () => {
      if (!this.active) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.burstTime = (this.burstTime || 0) + dt;

      this.trophy.rotation.y += dt * 1.9;
      this.trophy.rotation.x += dt * 0.7;
      this.trophy.scale.setScalar(1 + Math.sin(this.burstTime * 4) * 0.08);

      for (let i = 0; i < this.particleCount; i += 1) {
        this.positions[i * 3] += this.velocities[i].x * dt;
        this.positions[i * 3 + 1] += this.velocities[i].y * dt;
        this.positions[i * 3 + 2] += this.velocities[i].z * dt;
        this.velocities[i].multiplyScalar(0.96);
      }
      this.pGeo.attributes.position.needsUpdate = true;
      this.pMat.opacity = Math.max(0.25, 1 - this.burstTime * 0.35);

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
