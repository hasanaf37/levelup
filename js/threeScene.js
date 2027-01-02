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

/** Palet warna medali Guild RPG per Rank (F -> A) */
function getGuildMedalPalette(rankInfo) {
  const rank = String(rankInfo?.rank || 'F').toUpperCase();
  const palettes = {
    F: {
      rim: '#94A3B8',
      rimEmissive: '#475569',
      enamelInner: '#1E293B',
      enamelOuter: '#0F172A',
      border: '#CBD5E1',
      letterTop: '#FFFFFF',
      letterBottom: '#94A3B8',
      star: '#CBD5E1',
      stars: 1,
    },
    E: {
      rim: '#34D399',
      rimEmissive: '#059669',
      enamelInner: '#0E2E24',
      enamelOuter: '#071914',
      border: '#6EE7B7',
      letterTop: '#ECFDF5',
      letterBottom: '#34D399',
      star: '#6EE7B7',
      stars: 2,
    },
    D: {
      rim: '#38BDF8',
      rimEmissive: '#0284C7',
      enamelInner: '#0C273D',
      enamelOuter: '#061422',
      border: '#7DD3FC',
      letterTop: '#F0F9FF',
      letterBottom: '#38BDF8',
      star: '#7DD3FC',
      stars: 3,
    },
    C: {
      rim: '#818CF8',
      rimEmissive: '#4F46E5',
      enamelInner: '#1E1842',
      enamelOuter: '#0E0B22',
      border: '#C4B5FD',
      letterTop: '#F5F3FF',
      letterBottom: '#818CF8',
      star: '#C4B5FD',
      stars: 4,
    },
    B: {
      rim: '#FBBF24',
      rimEmissive: '#D97706',
      enamelInner: '#33230A',
      enamelOuter: '#160F04',
      border: '#FDE68A',
      letterTop: '#FFFBEB',
      letterBottom: '#F59E0B',
      star: '#FDE68A',
      stars: 5,
    },
    A: {
      rim: '#F43F5E',
      rimEmissive: '#F59E0B',
      enamelInner: '#3A0D1B',
      enamelOuter: '#17050B',
      border: '#FDE68A',
      letterTop: '#FFFBEB',
      letterBottom: '#FBBF24',
      star: '#FBBF24',
      stars: 6,
    },
  };
  return palettes[rank] || palettes.F;
}

/** Menggambar bintang 5 sudut untuk hiasan bagian atas medali */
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
 * Membuat tekstur resolusi tinggi 512x512 untuk sisi depan & belakang Medali Guild 3D.
 */
function createGuildMedalTexture(rankInfo) {
  const rank = String(rankInfo?.rank || 'F').toUpperCase();
  const label = String(rankInfo?.label || 'Pemula').toUpperCase();
  const pal = getGuildMedalPalette(rankInfo);

  const texSize = 512;
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d');

  // Background enamel radial gradient
  const bg = ctx.createRadialGradient(cx, cy - 45, 25, cx, cy, size * 0.5);
  bg.addColorStop(0, pal.enamelInner);
  bg.addColorStop(0.75, pal.enamelOuter);
  bg.addColorStop(1, '#090E18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Diagonal subtle metallic sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  // Double engraved guild circular borders
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 228, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Inner notch ticks around rim
  const tickCount = 24;
  for (let i = 0; i < tickCount; i += 1) {
    const a = (i / tickCount) * Math.PI * 2;
    const inner = i % 3 === 0 ? 190 : 197;
    const outer = 205;
    ctx.strokeStyle = i % 3 === 0 ? pal.border : pal.rim;
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  // Subtle guild shield outline behind rank letter
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 115);
  ctx.lineTo(cx + 95, cy - 82);
  ctx.lineTo(cx + 80, cy + 48);
  ctx.lineTo(cx, cy + 110);
  ctx.lineTo(cx - 80, cy + 48);
  ctx.lineTo(cx - 95, cy - 82);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.fill();
  ctx.strokeStyle = pal.rim;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // Top Rank Stars (arc)
  const stars = Math.min(6, Math.max(1, pal.stars));
  const spacing = stars === 1 ? 0 : 28;
  const startAngle = -Math.PI / 2 - ((stars - 1) * 0.14) / 2;
  for (let i = 0; i < stars; i += 1) {
    const angle = stars === 1 ? -Math.PI / 2 : startAngle + i * 0.14;
    const sr = 154;
    const sx = cx + Math.cos(angle) * sr;
    const sy = cy + Math.sin(angle) * sr;
    drawStar(ctx, sx, sy, stars <= 2 ? 15 : 11, stars <= 2 ? 7 : 5, pal.star);
    void spacing;
  }

  // Giant bold metallic Rank Letter ("F", "E", "D", "C", "B", "A")
  const letterGrad = ctx.createLinearGradient(cx, cy - 95, cx, cy + 95);
  letterGrad.addColorStop(0, pal.letterTop);
  letterGrad.addColorStop(1, pal.letterBottom);

  ctx.save();
  ctx.font = '800 220px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(5, 8, 16, 0.72)';
  ctx.strokeText(rank, cx, cy + 6);
  ctx.shadowColor = pal.rim;
  ctx.shadowBlur = 18;
  ctx.fillStyle = letterGrad;
  ctx.fillText(rank, cx, cy + 6);
  ctx.restore();

  // Bottom engraved ribbon label: "RANK F • PEMULA"
  ctx.save();
  const pillW = 286;
  const pillH = 44;
  const pillX = cx - pillW / 2;
  const pillY = cy + 124;
  ctx.fillStyle = 'rgba(8, 12, 22, 0.78)';
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 22);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.letterTop;
  ctx.fillText(`RANK ${rank} • ${label}`, cx, pillY + pillH / 2 + 1);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * 1) 3D Guild Rank Medal Scene (Tab Level)
 * Mempertahankan animasi 3D putar, mengambang, cincin orbit, partikel, & drag sentuh.
 */
export class RankEmblemScene {
  constructor(container, fallbackEl, options = {}) {
    this.container = container;
    this.fallbackEl = fallbackEl;
    this.active = false;
    this.rafId = null;
    this.tier = -1;
    this.currentRankKey = '';
    this.medalTexture = null;
    this.isDragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.targetRotY = 0;
    this.targetRotX = 0.08;
    this.clock = new THREE.Clock();

    this.renderer = createSafeRenderer(container, options);
    if (!this.renderer) {
      fallbackEl?.classList.remove('hidden');
      return;
    }
    fallbackEl?.classList.add('hidden');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, this.getAspect(), 0.1, 100);
    this.camera.position.z = 4.45;

    // Pencahayaan 3 titik agar logam medali berkilau realistis & huruf tetap tajam
    const ambient = new THREE.AmbientLight(0xffffff, 1.05);
    this.frontFill = new THREE.DirectionalLight(0xffffff, 0.9);
    this.frontFill.position.set(0, 0.6, 5);
    this.keyLight = new THREE.DirectionalLight(0x94a3b8, 1.9);
    this.keyLight.position.set(3, 4, 4);
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    this.rimLight.position.set(-4, -2, 3);
    this.scene.add(ambient, this.frontFill, this.keyLight, this.rimLight);

    // Group utama (terpengaruh drag sentuh & floating bob)
    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Sub-group Medali Guild 3D
    this.medalGroup = new THREE.Group();
    this.group.add(this.medalGroup);

    this.rimMaterial = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x475569,
      emissiveIntensity: 0.34,
      metalness: 0.78,
      roughness: 0.24,
    });

    // Badan koin medali (tajam HD, tetap hemat GPU lewat throttle 30fps saat idle)
    const bodySegs = 48;
    const ringSegs = 64;
    const bodyGeo = new THREE.CylinderGeometry(1.02, 1.02, 0.2, bodySegs);
    bodyGeo.rotateX(Math.PI / 2);
    this.medalBody = new THREE.Mesh(bodyGeo, this.rimMaterial);
    this.medalGroup.add(this.medalBody);

    // Bingkai bevel luar medali
    const outerBevelGeo = new THREE.TorusGeometry(1.02, 0.088, 16, ringSegs);
    this.outerBevel = new THREE.Mesh(outerBevelGeo, this.rimMaterial);
    this.medalGroup.add(this.outerBevel);

    // Ring kait gantung khas medal guild di bagian atas
    const bailGeo = new THREE.TorusGeometry(0.16, 0.042, 10, 24);
    this.bailMesh = new THREE.Mesh(bailGeo, this.rimMaterial);
    this.bailMesh.position.set(0, 1.15, 0);
    this.medalGroup.add(this.bailMesh);

    // Sisi depan & belakang dengan CanvasTexture Guild Badge (huruf F, E, D, C, B, A)
    const faceGeo = new THREE.CircleGeometry(0.95, bodySegs);
    this.faceMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.28,
      roughness: 0.35,
    });
    this.frontFace = new THREE.Mesh(faceGeo, this.faceMaterial);
    this.frontFace.position.z = 0.105;
    this.backFace = new THREE.Mesh(faceGeo, this.faceMaterial);
    this.backFace.position.z = -0.105;
    this.backFace.rotation.y = Math.PI;
    this.medalGroup.add(this.frontFace, this.backFace);

    // Ornamen 3D spesifik per tier Rank (rivet, crest, sunburst spikes)
    this.ornamentGroup = new THREE.Group();
    this.medalGroup.add(this.ornamentGroup);

    // Cincin orbit ganda
    const ringGeo1 = new THREE.TorusGeometry(1.5, 0.024, 10, ringSegs);
    this.ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.56,
    });
    this.ring1 = new THREE.Mesh(ringGeo1, this.ringMat1);
    this.ring1.rotation.x = Math.PI * 0.38;
    this.group.add(this.ring1);

    const ringGeo2 = new THREE.TorusGeometry(1.74, 0.015, 8, ringSegs);
    this.ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.34,
    });
    this.ring2 = new THREE.Mesh(ringGeo2, this.ringMat2);
    this.ring2.rotation.x = -Math.PI * 0.32;
    this.ring2.rotation.y = Math.PI * 0.22;
    this.group.add(this.ring2);

    // Partikel debu kosmik halus
    const pCount = 46;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const r = 1.68 + Math.random() * 1.1;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 0.058,
      transparent: true,
      opacity: 0.72,
    });
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.scene.add(this.particles);

    // Default initial Rank F Guild Medal agar langsung tajam sejak render pertama
    this.updateRank({
      rank: 'F',
      label: 'Pemula',
      color: '#94A3B8',
      secondary: '#64748B',
      tier: 0,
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

  clearOrnamentGroup() {
    while (this.ornamentGroup.children.length > 0) {
      const child = this.ornamentGroup.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  }

  rebuildMedalOrnaments(tier, primaryColor, secondaryColor) {
    this.clearOrnamentGroup();

    const accentMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: secondaryColor,
      emissiveIntensity: 0.42,
      metalness: 0.8,
      roughness: 0.22,
    });

    if (tier <= 1) {
      // Rank F (4 rivets) & Rank E (6 studs) — klasik medal guild baja/perunggu
      const count = tier === 0 ? 4 : 6;
      const geo = new THREE.SphereGeometry(0.068, 12, 12);
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + Math.PI / 4;
        const stud = new THREE.Mesh(geo.clone(), accentMat.clone());
        stud.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
        this.ornamentGroup.add(stud);
      }
      geo.dispose();
    } else if (tier <= 3) {
      // Rank D (Hexagon halo + 6 diamond crests) & Rank C (Octagon halo + 8 crests)
      const sides = tier === 2 ? 6 : 8;
      const haloGeo = new THREE.TorusGeometry(1.24, 0.025, 8, sides);
      const halo = new THREE.Mesh(haloGeo, accentMat.clone());
      this.ornamentGroup.add(halo);

      const spikeGeo = new THREE.ConeGeometry(0.075, 0.24, 4);
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2;
        const spike = new THREE.Mesh(spikeGeo.clone(), accentMat.clone());
        spike.position.set(Math.cos(a) * 1.16, Math.sin(a) * 1.16, 0);
        spike.rotation.z = a - Math.PI / 2;
        this.ornamentGroup.add(spike);
      }
      spikeGeo.dispose();
    } else {
      // Rank B (Veteran) & Rank A (Komandan): 12 sunburst rays + glowing outer halo
      const spikes = 12;
      const spikeGeo = new THREE.ConeGeometry(0.072, tier === 5 ? 0.34 : 0.28, 4);
      for (let i = 0; i < spikes; i += 1) {
        const a = (i / spikes) * Math.PI * 2;
        const spike = new THREE.Mesh(spikeGeo.clone(), accentMat.clone());
        const r = i % 2 === 0 ? 1.2 : 1.14;
        spike.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        spike.rotation.z = a - Math.PI / 2;
        if (i % 2 === 1) spike.scale.setScalar(0.76);
        this.ornamentGroup.add(spike);
      }
      spikeGeo.dispose();

      const haloGeo = new THREE.TorusGeometry(1.32, 0.022, 10, 48);
      const halo = new THREE.Mesh(haloGeo, accentMat.clone());
      this.ornamentGroup.add(halo);
    }

    accentMat.dispose();
  }

  bindTouchRotation() {
    const el = this.renderer.domElement;
    const onStart = (x, y) => {
      this.isDragging = true;
      this.lastX = x;
      this.lastY = y;
    };
    const onMove = (x, y) => {
      if (!this.isDragging) return;
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      this.targetRotY += dx * 0.012;
      this.targetRotX = Math.max(-0.75, Math.min(0.75, this.targetRotX + dy * 0.008));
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
    const primaryColor = new THREE.Color(pal.rim);
    const secondaryColor = new THREE.Color(pal.rimEmissive);

    this.rimMaterial.color.copy(primaryColor);
    this.rimMaterial.emissive.copy(secondaryColor);
    this.rimMaterial.emissiveIntensity = 0.28 + (rankInfo.tier || 0) * 0.05;
    this.ringMat1.color.copy(primaryColor);
    this.ringMat2.color.copy(secondaryColor);
    this.particleMat.color.copy(primaryColor);
    this.keyLight.color.copy(primaryColor);
    this.rimLight.color.copy(secondaryColor);

    const rankKey = `${rankInfo.rank}|${rankInfo.label}`;
    if (this.currentRankKey !== rankKey) {
      this.currentRankKey = rankKey;
      const nextTex = createGuildMedalTexture(rankInfo);
      if (this.medalTexture) this.medalTexture.dispose();
      this.medalTexture = nextTex;
      this.faceMaterial.map = nextTex;
      this.faceMaterial.needsUpdate = true;
    }

    if (this.tier !== rankInfo.tier) {
      this.tier = rankInfo.tier || 0;
      this.rebuildMedalOrnaments(this.tier, primaryColor, secondaryColor);
    }
  }

  /**
   * Merender snapshot PNG 3D sudut 3/4 dari Rank tertentu untuk thumbnail 3D list.
   */
  renderRankSnapshot(rankInfo) {
    if (!this.renderer || !rankInfo) return '';
    const wasActive = this.active;
    const prevRotX = this.group.rotation.x;
    const prevRotY = this.group.rotation.y;
    const prevPosY = this.group.position.y;
    const prevCamZ = this.camera.position.z;
    const prevRing1 = this.ring1.visible;
    const prevRing2 = this.ring2.visible;
    const prevParticles = this.particles.visible;

    this.active = false;
    this.ring1.visible = false;
    this.ring2.visible = false;
    this.particles.visible = false;

    this.updateRank(rankInfo);
    this.camera.aspect = 1;
    this.camera.position.z = 3.25;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(160, 160, false);

    this.group.rotation.set(0.14, -0.34, 0);
    this.group.position.set(0, 0, 0);
    this.renderer.render(this.scene, this.camera);

    let dataUrl = '';
    try {
      dataUrl = this.renderer.domElement.toDataURL('image/png');
    } catch {
      dataUrl = '';
    }

    this.ring1.visible = prevRing1;
    this.ring2.visible = prevRing2;
    this.particles.visible = prevParticles;
    this.camera.position.z = prevCamZ;
    this.group.rotation.set(prevRotX, prevRotY, 0);
    this.group.position.y = prevPosY;
    this.resize();
    this.active = wasActive;

    return dataUrl;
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
        this.targetRotY += dt * (0.62 + this.tier * 0.05);
      }

      this.group.rotation.y += (this.targetRotY - this.group.rotation.y) * 0.1;
      const idleTilt = !this.isDragging ? Math.sin(elapsed * 1.4) * 0.08 : 0;
      this.group.rotation.x += (this.targetRotX + idleTilt - this.group.rotation.x) * 0.1;
      this.group.position.y = Math.sin(elapsed * 2.1) * 0.09;

      this.ring1.rotation.z += dt * 0.52;
      this.ring2.rotation.z -= dt * 0.36;
      this.particles.rotation.y -= dt * 0.16;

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
