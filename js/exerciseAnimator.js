// ============================================================================
// LevelUP - Articulated SVG Home Workout Coach (2D Kinematics + IK)
// Mendukung semua variasi gerakan: Push-up (Knee, Incline, Decline, Diamond,
// Wide, Archer, Standard), Sit-up/Core (Crunch, Sit-up, Bicycle, Leg Raise,
// V-Up, Russian Twist), Squat (Half, Bodyweight, Sumo, Jump, Bulgarian Split,
// Pistol), dan Lari (Jogging, Sprint).
// ViewBox widescreen 180x100, lantai matras y=82, 0 WebGL context tambahan.
// ============================================================================

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAT_Y = 80; // Permukaan kontak kaki/tangan di atas matras (matras rect y=82)

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function setLine(el, p1, p2) {
  el.setAttribute('x1', p1.x.toFixed(2));
  el.setAttribute('y1', p1.y.toFixed(2));
  el.setAttribute('x2', p2.x.toFixed(2));
  el.setAttribute('y2', p2.y.toFixed(2));
}

function setCircle(el, p) {
  el.setAttribute('cx', p.x.toFixed(2));
  el.setAttribute('cy', p.y.toFixed(2));
}

function solveTwoBoneIK(ax, ay, bx, by, len1, len2, bendSign = 1) {
  const dx = bx - ax;
  const dy = by - ay;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.01;
  const maxDist = len1 + len2 - 0.01;
  const d = clamp(rawDist, minDist, maxDist);

  const cosA = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const baseAngle = Math.atan2(dy, dx);
  const jointAngle = baseAngle + bendSign * Math.acos(cosA);

  return {
    x: ax + len1 * Math.cos(jointAngle),
    y: ay + len1 * Math.sin(jointAngle),
  };
}

/**
 * Memetakan label gerakan spesifik (mis. "Knee Push-up", "Incline Push-up")
 * ke kunci varian kinematika unik.
 */
export function resolveMoveVariant(label) {
  const key = String(label || '').trim().toLowerCase();

  // Push-up family
  if (key.includes('knee') && key.includes('push')) return 'knee-pushup';
  if (key.includes('incline') && key.includes('push')) return 'incline-pushup';
  if (key.includes('decline') && key.includes('push')) return 'decline-pushup';
  if (key.includes('diamond') && key.includes('push')) return 'diamond-pushup';
  if (key.includes('wide') && key.includes('push')) return 'wide-pushup';
  if (key.includes('archer') && key.includes('push')) return 'archer-pushup';
  if (key.includes('push')) return 'standard-pushup';

  // Core / Sit-up family
  if (key.includes('bicycle')) return 'bicycle-crunch';
  if (key.includes('leg raise')) return 'leg-raise';
  if (key.includes('v-up') || key.includes('v up')) return 'v-up';
  if (key.includes('russian') || key.includes('twist')) return 'russian-twist';
  if (key.includes('crunch')) return 'crunch';
  if (key.includes('sit')) return 'situp';

  // Squat family
  if (key.includes('bulgarian') || key.includes('split squat')) return 'bulgarian-split-squat';
  if (key.includes('pistol')) return 'pistol-squat';
  if (key.includes('jump') && key.includes('squat')) return 'jump-squat';
  if (key.includes('half') && key.includes('squat')) return 'half-squat';
  if (key.includes('sumo')) return 'sumo-squat';
  if (key.includes('squat')) return 'squat';

  // Lari family
  if (key.includes('sprint') || key.includes('tempo')) return 'sprint';
  if (key.includes('lari') || key.includes('jog') || key.includes('run') || key.includes('jalan')) {
    return 'jogging';
  }

  return 'standard-pushup';
}

export class ExerciseAnimator {
  constructor(containerEl) {
    this.container = containerEl;
    this.exercise = 'Knee Push-up';
    this.variant = resolveMoveVariant(this.exercise);
    this.phase = 0;
    this.isRunning = false;
    this.rafId = null;
    this.lastTime = 0;
    this.instanceId = Math.random().toString(36).slice(2, 8);
    this.parts = null;
    this.svg = null;

    if (this.container) {
      this._buildScene();
      this._renderPose();
    }
  }

  _id(name) {
    return `ex-${this.instanceId}-${name}`;
  }

  getVariant() {
    return this.variant;
  }

  _buildScene() {
    this.container.textContent = '';

    const svg = createSvgEl('svg', {
      viewBox: '0 0 180 100',
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      'data-move-variant': this.variant,
      'aria-hidden': 'true',
      focusable: 'false',
    });

    const defs = createSvgEl('defs');

    const bgGrad = createSvgEl('linearGradient', {
      id: this._id('bg'),
      x1: '0%',
      y1: '0%',
      x2: '0%',
      y2: '100%',
    });
    bgGrad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#091120' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#13223D' })
    );

    const spotGrad = createSvgEl('radialGradient', {
      id: this._id('spot'),
      cx: '50%',
      cy: '52%',
      r: '54%',
    });
    spotGrad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#38BDF8', 'stop-opacity': '0.18' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#38BDF8', 'stop-opacity': '0' })
    );

    const torsoGrad = createSvgEl('linearGradient', {
      id: this._id('torso'),
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '100%',
    });
    torsoGrad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#38BDF8' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#818CF8' })
    );

    const limbGrad = createSvgEl('linearGradient', {
      id: this._id('limb'),
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '100%',
    });
    limbGrad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#BAE6FD' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#38BDF8' })
    );

    const benchGrad = createSvgEl('linearGradient', {
      id: this._id('bench'),
      x1: '0%',
      y1: '0%',
      x2: '0%',
      y2: '100%',
    });
    benchGrad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#334155' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#1E293B' })
    );

    const glowFilter = createSvgEl('filter', {
      id: this._id('glow'),
      x: '-25%',
      y: '-50%',
      width: '150%',
      height: '200%',
    });
    glowFilter.append(createSvgEl('feGaussianBlur', { stdDeviation: '1.8', result: 'blur' }));
    const merge = createSvgEl('feMerge');
    merge.append(
      createSvgEl('feMergeNode', { in: 'blur' }),
      createSvgEl('feMergeNode', { in: 'SourceGraphic' })
    );
    glowFilter.append(merge);

    defs.append(bgGrad, spotGrad, torsoGrad, limbGrad, benchGrad, glowFilter);
    svg.append(defs);

    // Layer 1: Backdrop & subtle grid lines
    svg.append(
      createSvgEl('rect', {
        x: '0',
        y: '0',
        width: '180',
        height: '100',
        rx: '12',
        fill: `url(#${this._id('bg')})`,
      }),
      createSvgEl('rect', {
        x: '0',
        y: '0',
        width: '180',
        height: '100',
        fill: `url(#${this._id('spot')})`,
      }),
      createSvgEl('line', {
        x1: '18',
        y1: '40',
        x2: '162',
        y2: '40',
        stroke: '#38BDF8',
        'stroke-opacity': '0.07',
        'stroke-width': '0.8',
        'stroke-dasharray': '3 4',
      }),
      createSvgEl('line', {
        x1: '18',
        y1: '61',
        x2: '162',
        y2: '61',
        stroke: '#38BDF8',
        'stroke-opacity': '0.07',
        'stroke-width': '0.8',
        'stroke-dasharray': '3 4',
      })
    );

    // Speed lines (visible during Jogging / Sprint while running)
    const speedGroup = createSvgEl('g', { opacity: '0' });
    const speedLines = [
      createSvgEl('line', {
        x1: '14',
        y1: '26',
        x2: '44',
        y2: '26',
        stroke: '#38BDF8',
        'stroke-width': '1.8',
        'stroke-linecap': 'round',
        'stroke-opacity': '0.58',
      }),
      createSvgEl('line', {
        x1: '116',
        y1: '44',
        x2: '148',
        y2: '44',
        stroke: '#818CF8',
        'stroke-width': '1.6',
        'stroke-linecap': 'round',
        'stroke-opacity': '0.5',
      }),
      createSvgEl('line', {
        x1: '24',
        y1: '62',
        x2: '52',
        y2: '62',
        stroke: '#7DD3FC',
        'stroke-width': '1.4',
        'stroke-linecap': 'round',
        'stroke-opacity': '0.42',
      }),
    ];
    speedLines.forEach((line) => speedGroup.append(line));
    svg.append(speedGroup);

    // Layer 2: Floor mat & dynamic ground shadow
    const matShadow = createSvgEl('ellipse', {
      cx: '90',
      cy: '82.2',
      rx: '44',
      ry: '3.6',
      fill: '#020617',
      opacity: '0.68',
    });
    const mat = createSvgEl('rect', {
      x: '14',
      y: '82',
      width: '152',
      height: '5',
      rx: '2.5',
      fill: '#1E293B',
      stroke: '#334155',
      'stroke-width': '0.8',
    });
    const matEdge = createSvgEl('line', {
      x1: '18',
      y1: '82.3',
      x2: '162',
      y2: '82.3',
      stroke: '#38BDF8',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.88',
      filter: `url(#${this._id('glow')})`,
    });
    svg.append(mat, matEdge, matShadow);

    // Layer 2.5: Reusable Elevated Bench / Plyo Box Prop
    const benchGroup = createSvgEl('g', {
      class: 'hw-bench-prop',
      opacity: '0',
    });
    const benchBody = createSvgEl('rect', {
      x: '26',
      y: '56',
      width: '40',
      height: '26',
      rx: '3.5',
      fill: `url(#${this._id('bench')})`,
      stroke: '#475569',
      'stroke-width': '1.1',
    });
    const benchStripe = createSvgEl('rect', {
      x: '30',
      y: '62',
      width: '32',
      height: '16',
      rx: '2',
      fill: '#0F172A',
      'fill-opacity': '0.45',
    });
    const benchTop = createSvgEl('rect', {
      x: '24',
      y: '54.5',
      width: '44',
      height: '4.5',
      rx: '2.2',
      fill: '#6366F1',
      stroke: '#818CF8',
      'stroke-width': '0.9',
    });
    const benchGlow = createSvgEl('line', {
      x1: '27',
      y1: '55.2',
      x2: '65',
      y2: '55.2',
      stroke: '#BAE6FD',
      'stroke-width': '1.3',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.85',
    });
    benchGroup.append(benchBody, benchStripe, benchTop, benchGlow);
    svg.append(benchGroup);

    const makeLimb = (stroke, width) =>
      createSvgEl('line', {
        stroke,
        'stroke-width': width,
        'stroke-linecap': 'round',
      });

    // Layer 3: Back limbs (depth)
    const backThigh = makeLimb('#6366F1', 5.8);
    backThigh.setAttribute('stroke-opacity', '0.62');
    const backShin = makeLimb('#6366F1', 5.0);
    backShin.setAttribute('stroke-opacity', '0.62');
    const backUpperArm = makeLimb('#475569', 4.6);
    backUpperArm.setAttribute('stroke-opacity', '0.78');
    const backForearm = makeLimb('#475569', 4.1);
    backForearm.setAttribute('stroke-opacity', '0.78');
    const backFoot = createSvgEl('circle', { r: '2.5', fill: '#64748B', opacity: '0.75' });
    const backHand = createSvgEl('circle', { r: '2.1', fill: '#64748B', opacity: '0.75' });
    svg.append(backThigh, backShin, backFoot, backUpperArm, backForearm, backHand);

    // Layer 4: Torso & highlight
    const torso = createSvgEl('line', {
      stroke: `url(#${this._id('torso')})`,
      'stroke-width': '9.4',
      'stroke-linecap': 'round',
    });
    const torsoHighlight = createSvgEl('line', {
      stroke: '#E0F2FE',
      'stroke-width': '2.0',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.45',
    });
    svg.append(torso, torsoHighlight);

    // Layer 5: Head + directional visor/eye
    const head = createSvgEl('circle', {
      r: '6.8',
      fill: '#E2E8F0',
      stroke: '#38BDF8',
      'stroke-width': '1.5',
    });
    const headband = createSvgEl('line', {
      stroke: '#38BDF8',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    });
    const eyeDot = createSvgEl('circle', { r: '1.05', fill: '#0F172A' });
    svg.append(head, headband, eyeDot);

    // Layer 6: Front limbs & joint caps
    const frontThigh = makeLimb(`url(#${this._id('limb')})`, 6.4);
    const frontShin = makeLimb('#7DD3FC', 5.5);
    const frontUpperArm = makeLimb('#BAE6FD', 5.0);
    const frontForearm = makeLimb('#38BDF8', 4.6);

    const frontFoot = createSvgEl('circle', {
      r: '2.9',
      fill: '#F8FAFC',
      stroke: '#38BDF8',
      'stroke-width': '1.1',
    });
    const frontHand = createSvgEl('circle', {
      r: '2.5',
      fill: '#E0F2FE',
      stroke: '#38BDF8',
      'stroke-width': '1.0',
    });

    const shoulderCap = createSvgEl('circle', { r: '2.4', fill: '#E0F2FE' });
    const elbowCap = createSvgEl('circle', { r: '1.9', fill: '#BAE6FD' });
    const hipCap = createSvgEl('circle', { r: '2.5', fill: '#818CF8' });
    const kneeCap = createSvgEl('circle', { r: '2.0', fill: '#E0F2FE' });

    svg.append(
      frontThigh,
      frontShin,
      kneeCap,
      frontFoot,
      hipCap,
      shoulderCap,
      frontUpperArm,
      frontForearm,
      elbowCap,
      frontHand
    );

    this.svg = svg;
    this.parts = {
      speedGroup,
      speedLines,
      matShadow,
      benchGroup,
      benchBody,
      benchStripe,
      benchTop,
      benchGlow,
      backThigh,
      backShin,
      backFoot,
      backUpperArm,
      backForearm,
      backHand,
      torso,
      torsoHighlight,
      head,
      headband,
      eyeDot,
      frontThigh,
      frontShin,
      frontFoot,
      frontUpperArm,
      frontForearm,
      frontHand,
      shoulderCap,
      elbowCap,
      hipCap,
      kneeCap,
    };

    this.container.append(svg);
  }

  _setBench(cfg) {
    const p = this.parts;
    if (!p) return;
    if (!cfg) {
      p.benchGroup.setAttribute('opacity', '0');
      return;
    }
    p.benchGroup.setAttribute('opacity', '1');
    p.benchBody.setAttribute('x', String(cfg.x));
    p.benchBody.setAttribute('y', String(cfg.y));
    p.benchBody.setAttribute('width', String(cfg.width));
    p.benchBody.setAttribute('height', String(cfg.height));

    p.benchStripe.setAttribute('x', String(cfg.x + 4));
    p.benchStripe.setAttribute('y', String(cfg.y + 6));
    p.benchStripe.setAttribute('width', String(Math.max(4, cfg.width - 8)));
    p.benchStripe.setAttribute('height', String(Math.max(4, cfg.height - 10)));

    p.benchTop.setAttribute('x', String(cfg.x - 2));
    p.benchTop.setAttribute('y', String(cfg.y - 1.5));
    p.benchTop.setAttribute('width', String(cfg.width + 4));
    p.benchTop.setAttribute('height', '4.6');

    p.benchGlow.setAttribute('x1', String(cfg.x + 1));
    p.benchGlow.setAttribute('y1', String(cfg.y - 0.6));
    p.benchGlow.setAttribute('x2', String(cfg.x + cfg.width - 1));
    p.benchGlow.setAttribute('y2', String(cfg.y - 0.6));
  }

  setExercise(label) {
    const nextVariant = resolveMoveVariant(label);
    const changed = nextVariant !== this.variant;
    this.exercise = String(label || 'Knee Push-up');
    this.variant = nextVariant;
    if (changed) {
      this.phase = 0;
    }
    if (this.svg) {
      this.svg.setAttribute('data-move-variant', this.variant);
    }
    this._renderPose();
  }

  setRunning(isRunning) {
    if (isRunning) this.start();
    else this.stop();
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    this._renderPose();
    this.rafId = requestAnimationFrame((now) => this._tick(now));
  }

  stop() {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._renderPose();
  }

  destroy() {
    this.stop();
    if (this.container) this.container.textContent = '';
    this.parts = null;
    this.svg = null;
  }

  _getCycleSpeed() {
    switch (this.variant) {
      case 'sprint':
        return 11.2;
      case 'jogging':
        return 8.2;
      case 'bicycle-crunch':
        return 5.4;
      case 'russian-twist':
        return 4.8;
      case 'jump-squat':
        return 4.4;
      case 'knee-pushup':
      case 'incline-pushup':
      case 'decline-pushup':
      case 'diamond-pushup':
      case 'wide-pushup':
      case 'archer-pushup':
      case 'standard-pushup':
        return 4.0;
      case 'crunch':
      case 'situp':
      case 'leg-raise':
      case 'v-up':
        return 3.6;
      default:
        return 3.7;
    }
  }

  _tick(now) {
    if (!this.isRunning) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.phase += dt * this._getCycleSpeed();
    this._renderPose();
    this.rafId = requestAnimationFrame((t) => this._tick(t));
  }

  _applyPose(p) {
    const parts = this.parts;
    if (!parts) return;

    this._setBench(p.bench || null);

    setLine(parts.backThigh, p.backHip, p.backKnee);
    setLine(parts.backShin, p.backKnee, p.backFoot);
    setCircle(parts.backFoot, p.backFoot);
    setLine(parts.backUpperArm, p.backShoulder, p.backElbow);
    setLine(parts.backForearm, p.backElbow, p.backHand);
    setCircle(parts.backHand, p.backHand);

    setLine(parts.torso, p.hip, p.shoulder);
    const hlOffset = p.torsoHighlightOffset || { x: 0, y: -2.2 };
    setLine(
      parts.torsoHighlight,
      { x: p.hip.x + hlOffset.x, y: p.hip.y + hlOffset.y },
      { x: p.shoulder.x + hlOffset.x, y: p.shoulder.y + hlOffset.y }
    );

    setCircle(parts.head, p.head);
    const dir = p.facingDir || 1;
    setLine(
      parts.headband,
      { x: p.head.x - 4.8 * dir, y: p.head.y - 2.6 },
      { x: p.head.x + 5.6 * dir, y: p.head.y - 1.7 }
    );
    setCircle(parts.eyeDot, { x: p.head.x + 3.2 * dir, y: p.head.y + 0.5 });

    setLine(parts.frontThigh, p.hip, p.knee);
    setLine(parts.frontShin, p.knee, p.foot);
    setCircle(parts.frontFoot, p.foot);
    setLine(parts.frontUpperArm, p.shoulder, p.elbow);
    setLine(parts.frontForearm, p.elbow, p.hand);
    setCircle(parts.frontHand, p.hand);

    setCircle(parts.shoulderCap, p.shoulder);
    setCircle(parts.elbowCap, p.elbow);
    setCircle(parts.hipCap, p.hip);
    setCircle(parts.kneeCap, p.knee);

    parts.matShadow.setAttribute('cx', p.shadow.cx.toFixed(2));
    parts.matShadow.setAttribute('rx', p.shadow.rx.toFixed(2));
    parts.matShadow.setAttribute('opacity', p.shadow.opacity.toFixed(2));
  }

  _updateSpeedLines() {
    if (!this.parts) return;
    const isRunner = this.variant === 'jogging' || this.variant === 'sprint';
    const active = isRunner && this.isRunning;
    this.parts.speedGroup.setAttribute('opacity', active ? (this.variant === 'sprint' ? '1' : '0.82') : '0');
    if (!active) return;

    const mult = this.variant === 'sprint' ? 1.45 : 1.0;
    const specs = [
      { y: 24, len: 28 * mult, speed: 78 * mult, offset: 0 },
      { y: 42, len: 34 * mult, speed: 96 * mult, offset: 58 },
      { y: 60, len: 26 * mult, speed: 70 * mult, offset: 112 },
    ];
    this.parts.speedLines.forEach((line, idx) => {
      const s = specs[idx];
      const travel = (this.phase * (s.speed / 8.2) + s.offset) % 210;
      const x2 = 190 - travel;
      line.setAttribute('x1', (x2 - s.len).toFixed(2));
      line.setAttribute('x2', x2.toFixed(2));
      line.setAttribute('y1', String(s.y));
      line.setAttribute('y2', String(s.y));
    });
  }

  _computePoseForVariant(variant) {
    switch (variant) {
      case 'knee-pushup':
        return this._poseKneePushup();
      case 'incline-pushup':
        return this._poseInclinePushup();
      case 'decline-pushup':
        return this._poseDeclinePushup();
      case 'diamond-pushup':
        return this._poseFloorPushup({ handX: 68, armLen: 15.2, shadowBias: -2 });
      case 'wide-pushup':
        return this._poseFloorPushup({ handX: 56, armLen: 16.0, angleMax: 0.39, angleMin: 0.16 });
      case 'archer-pushup':
        return this._poseFloorPushup({ archer: true });
      case 'standard-pushup':
        return this._poseFloorPushup();
      case 'crunch':
        return this._poseSitup({ maxTheta: -2.18, headExtra: 0.18 });
      case 'situp':
        return this._poseSitup({ maxTheta: -1.12, headExtra: 0.28 });
      case 'bicycle-crunch':
        return this._poseBicycleCrunch();
      case 'leg-raise':
        return this._poseLegRaise();
      case 'v-up':
        return this._poseVUp();
      case 'russian-twist':
        return this._poseRussianTwist();
      case 'half-squat':
        return this._poseSquat({ maxDropX: 12, maxDropY: 9 });
      case 'sumo-squat':
        return this._poseSquat({ footX: 94, backFootX: 82, maxDropX: 20, maxDropY: 16 });
      case 'jump-squat':
        return this._poseJumpSquat();
      case 'bulgarian-split-squat':
        return this._poseBulgarianSplitSquat();
      case 'pistol-squat':
        return this._posePistolSquat();
      case 'squat':
        return this._poseSquat();
      case 'sprint':
        return this._poseRunner({ lean: 9.5, cadenceAmp: 0.88, lift: 6.2 });
      case 'jogging':
      default:
        return this._poseRunner({ lean: 5.5, cadenceAmp: 0.72, lift: 4.5 });
    }
  }

  _renderPose() {
    if (!this.parts) return;
    this._updateSpeedLines();
    this._applyPose(this._computePoseForVariant(this.variant));
  }

  // ==================== PUSH-UP FAMILY ====================

  /**
   * Knee Push-up: Lutut menapak di matras, tulang kering & kaki terangkat ke atas.
   */
  _poseKneePushup() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const angle = lerp(0.46, 0.17, u);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const knee = { x: 122, y: MAT_Y };
    const foot = { x: 145, y: 63 + u * 2.0 };
    const hip = { x: knee.x - 28 * cosA, y: knee.y - 28 * sinA };
    const shoulder = { x: knee.x - 63 * cosA, y: knee.y - 63 * sinA };
    const head = {
      x: shoulder.x - 12.2 * cosA,
      y: shoulder.y - 12.2 * sinA - 1.8,
    };

    const hand = { x: 64, y: MAT_Y };
    const elbow = solveTwoBoneIK(shoulder.x, shoulder.y, hand.x, hand.y, 15.2, 15.2, -1);

    const backKnee = { x: knee.x + 3.2, y: knee.y - 1.2 };
    const backFoot = { x: foot.x + 3.2, y: foot.y - 2.0 };
    const backHip = { x: hip.x + 2.5, y: hip.y - 1.2 };
    const backShoulder = { x: shoulder.x + 3.6, y: shoulder.y - 1.4 };
    const backHand = { x: hand.x + 4.8, y: hand.y - 1.0 };
    const backElbow = solveTwoBoneIK(
      backShoulder.x,
      backShoulder.y,
      backHand.x,
      backHand.y,
      14.9,
      14.9,
      -1
    );

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder,
      backElbow,
      backHand,
      facingDir: -1,
      torsoHighlightOffset: { x: 0.4, y: -2.2 },
      shadow: {
        cx: 92,
        rx: lerp(38, 43, u),
        opacity: lerp(0.55, 0.78, u),
      },
    };
  }

  /**
   * Incline Push-up: Bangku elevated di KIRI (y=56), tangan menapak di atas bangku,
   * kaki lurus menapak di lantai matras (y=80).
   */
  _poseInclinePushup() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const angle = lerp(0.58, 0.37, u);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const foot = { x: 146, y: MAT_Y };
    const hand = { x: 60, y: 54.5 };
    const hip = { x: foot.x - 42 * cosA, y: foot.y - 42 * sinA };
    const knee = { x: foot.x - 21 * cosA, y: foot.y - 21 * sinA };
    const shoulder = { x: foot.x - 80 * cosA, y: foot.y - 80 * sinA };
    const head = {
      x: shoulder.x - 12.2 * cosA,
      y: shoulder.y - 12.2 * sinA - 1.5,
    };

    // Ensure shoulder stays well within stage top
    const elbow = solveTwoBoneIK(shoulder.x, shoulder.y, hand.x, hand.y, 14.5, 14.5, -1);

    const backFoot = { x: foot.x + 3.2, y: foot.y - 0.8 };
    const backHip = { x: hip.x + 2.2, y: hip.y - 1.2 };
    const backKnee = { x: knee.x + 2.4, y: knee.y - 1.0 };
    const backShoulder = { x: shoulder.x + 3.5, y: shoulder.y - 1.4 };
    const backHand = { x: hand.x - 4.5, y: hand.y - 0.6 };
    const backElbow = solveTwoBoneIK(
      backShoulder.x,
      backShoulder.y,
      backHand.x,
      backHand.y,
      14.3,
      14.3,
      -1
    );

    return {
      bench: { x: 24, y: 56, width: 42, height: 26 },
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder,
      backElbow,
      backHand,
      facingDir: -1,
      torsoHighlightOffset: { x: 0.6, y: -2.2 },
      shadow: {
        cx: 108,
        rx: lerp(38, 42, u),
        opacity: lerp(0.5, 0.68, u),
      },
    };
  }

  /**
   * Decline Push-up: Bangku elevated di KANAN (y=60), kaki di atas bangku, tangan di lantai.
   */
  _poseDeclinePushup() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const angle = lerp(0.18, -0.02, u);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const foot = { x: 132, y: 58.5 };
    const hand = { x: 64, y: MAT_Y };
    const hip = { x: foot.x - 40 * cosA, y: foot.y - 40 * sinA };
    const knee = { x: foot.x - 20 * cosA, y: foot.y - 20 * sinA };
    const shoulder = { x: foot.x - 74 * cosA, y: foot.y - 74 * sinA };
    const head = {
      x: shoulder.x - 11.8 * cosA,
      y: Math.min(72, shoulder.y - 11.8 * sinA - 1.5),
    };

    const elbow = solveTwoBoneIK(shoulder.x, shoulder.y, hand.x, hand.y, 16.0, 16.0, -1);

    const backFoot = { x: foot.x + 3.5, y: foot.y - 0.5 };
    const backHip = { x: hip.x + 2, y: hip.y - 1.2 };
    const backKnee = { x: knee.x + 2.5, y: knee.y - 1 };
    const backShoulder = { x: shoulder.x + 3.5, y: shoulder.y - 1.2 };
    const backHand = { x: hand.x + 4.5, y: hand.y - 0.6 };
    const backElbow = solveTwoBoneIK(
      backShoulder.x,
      backShoulder.y,
      backHand.x,
      backHand.y,
      15.8,
      15.8,
      -1
    );

    return {
      bench: { x: 122, y: 60, width: 40, height: 22 },
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder,
      backElbow,
      backHand,
      facingDir: -1,
      torsoHighlightOffset: { x: 0.4, y: -2.2 },
      shadow: {
        cx: 86,
        rx: lerp(38, 43, u),
        opacity: lerp(0.55, 0.78, u),
      },
    };
  }

  /**
   * Floor Push-up: Standard, Wide, Diamond, Archer (semua siku di atas matras).
   */
  _poseFloorPushup({ handX = 62, armLen = 15.5, angleMax = 0.41, angleMin = 0.17, archer = false } = {}) {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const angle = lerp(angleMax, angleMin, u);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const foot = { x: 142, y: MAT_Y };
    const hand = { x: handX + 10, y: MAT_Y };
    const hip = { x: foot.x - 40 * cosA, y: foot.y - 40 * sinA };
    const knee = { x: foot.x - 20 * cosA, y: foot.y - 20 * sinA };
    const shoulder = { x: foot.x - 75 * cosA, y: foot.y - 75 * sinA };
    const head = {
      x: shoulder.x - 12.2 * cosA,
      y: shoulder.y - 12.2 * sinA - 1.8,
    };

    const elbow = solveTwoBoneIK(shoulder.x, shoulder.y, hand.x, hand.y, armLen, armLen, -1);

    const backFoot = { x: foot.x + 3.2, y: foot.y - 0.8 };
    const backHip = { x: hip.x + 2, y: hip.y - 1.2 };
    const backKnee = { x: knee.x + 2.5, y: knee.y - 1.0 };
    const backShoulder = { x: shoulder.x + 3.5, y: shoulder.y - 1.3 };
    const backHand = archer
      ? { x: hand.x - 24, y: MAT_Y }
      : { x: hand.x + 4.8, y: hand.y - 0.8 };
    const backElbow = archer
      ? { x: (backShoulder.x + backHand.x) / 2, y: (backShoulder.y + backHand.y) / 2 - 2.5 }
      : solveTwoBoneIK(backShoulder.x, backShoulder.y, backHand.x, backHand.y, armLen - 0.3, armLen - 0.3, -1);

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder,
      backElbow,
      backHand,
      facingDir: -1,
      torsoHighlightOffset: { x: 0.4, y: -2.2 },
      shadow: {
        cx: 96,
        rx: lerp(46, 51, u),
        opacity: lerp(0.55, 0.78, u),
      },
    };
  }

  // ==================== CORE / SIT-UP FAMILY ====================

  _poseSitup({ maxTheta = -1.12, headExtra = 0.28 } = {}) {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const theta = lerp(-3.0, maxTheta, u);

    const foot = { x: 136, y: MAT_Y };
    const hip = { x: 80, y: 76 };
    const knee = { x: 112, y: 49 };

    const shoulder = {
      x: hip.x + 36 * Math.cos(theta),
      y: hip.y + 36 * Math.sin(theta),
    };
    const headAngle = theta + headExtra + 0.2 * u;
    const head = {
      x: shoulder.x + 12 * Math.cos(headAngle),
      y: Math.min(73, shoulder.y + 12 * Math.sin(headAngle)),
    };

    const elbow = {
      x: shoulder.x + 15.5 * Math.cos(theta + 0.85),
      y: Math.min(75, shoulder.y + 15.5 * Math.sin(theta + 0.85)),
    };
    const hand = {
      x: head.x + 2.6 * Math.cos(theta + 1.2),
      y: Math.min(74, head.y + 2.6 * Math.sin(theta + 1.2)),
    };

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 1.5, y: hip.y - 1 },
      backKnee: { x: knee.x - 3.2, y: knee.y - 1.2 },
      backFoot: { x: foot.x - 3.2, y: foot.y - 0.8 },
      backShoulder: { x: shoulder.x + 2.0, y: shoulder.y - 1.2 },
      backElbow: { x: elbow.x + 2.0, y: elbow.y - 1.6 },
      backHand: { x: hand.x + 1.6, y: hand.y - 1.0 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.0, y: -2.0 },
      shadow: {
        cx: lerp(86, 98, u),
        rx: lerp(52, 36, u),
        opacity: lerp(0.76, 0.56, u),
      },
    };
  }

  _poseBicycleCrunch() {
    const p = this.phase;
    const hip = { x: 86, y: 74 };
    const torsoAngle = -2.42 + Math.sin(p) * 0.14;
    const shoulder = {
      x: hip.x + 34 * Math.cos(torsoAngle),
      y: hip.y + 34 * Math.sin(torsoAngle),
    };
    const head = { x: shoulder.x + 4.5, y: shoulder.y - 10.5 };

    const leg = (offset) => {
      const lp = p + offset;
      const extend = 0.5 + 0.5 * Math.sin(lp); // 0=tucked, 1=extended
      const knee = {
        x: hip.x + lerp(16, 26, extend),
        y: hip.y - lerp(22, 11, extend),
      };
      const foot = {
        x: knee.x + lerp(10, 22, extend),
        y: knee.y + lerp(8, 2, extend),
      };
      return { knee, foot };
    };

    const fLeg = leg(0);
    const bLeg = leg(Math.PI);

    const elbowReach = 0.5 - 0.5 * Math.sin(p);
    const elbow = {
      x: shoulder.x + lerp(10, 24, elbowReach),
      y: shoulder.y + lerp(-6, -12, elbowReach),
    };
    const hand = { x: head.x + 2, y: head.y - 1.5 };

    const backElbow = {
      x: shoulder.x + lerp(22, 8, elbowReach),
      y: shoulder.y + lerp(-12, -5, elbowReach),
    };

    return {
      bench: null,
      hip,
      knee: fLeg.knee,
      foot: fLeg.foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 1.5, y: hip.y - 1 },
      backKnee: bLeg.knee,
      backFoot: bLeg.foot,
      backShoulder: { x: shoulder.x - 1.5, y: shoulder.y - 1.2 },
      backElbow,
      backHand: { x: head.x - 1, y: head.y - 2 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1, y: -2 },
      shadow: { cx: 88, rx: 38, opacity: 0.65 },
    };
  }

  _poseLegRaise() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const legAngle = lerp(-0.14, -1.48, u);
    const hip = { x: 88, y: 76 };
    const shoulder = { x: 52, y: 76 };
    const head = { x: 40, y: 71 };

    const knee = {
      x: hip.x + 23 * Math.cos(legAngle),
      y: hip.y + 23 * Math.sin(legAngle),
    };
    const foot = {
      x: knee.x + 21 * Math.cos(legAngle),
      y: Math.min(MAT_Y, knee.y + 21 * Math.sin(legAngle)),
    };

    const elbow = { x: 68, y: 79 };
    const hand = { x: 84, y: MAT_Y };

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 1, y: hip.y - 1 },
      backKnee: { x: knee.x - 2.5, y: knee.y - 1 },
      backFoot: { x: foot.x - 2.5, y: foot.y - 1 },
      backShoulder: { x: shoulder.x, y: shoulder.y - 1.5 },
      backElbow: { x: elbow.x - 1, y: elbow.y - 1 },
      backHand: { x: hand.x - 1, y: hand.y - 1 },
      facingDir: 1,
      torsoHighlightOffset: { x: 0, y: -2.4 },
      shadow: { cx: lerp(88, 72, u), rx: lerp(50, 32, u), opacity: 0.72 },
    };
  }

  _poseVUp() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const hip = { x: 90, y: 76 };
    const torsoAngle = lerp(-2.96, -2.1, u);
    const legAngle = lerp(-0.14, -1.04, u);

    const shoulder = {
      x: hip.x + 36 * Math.cos(torsoAngle),
      y: hip.y + 36 * Math.sin(torsoAngle),
    };
    const head = {
      x: shoulder.x + 11.5 * Math.cos(torsoAngle + 0.16),
      y: Math.min(72, shoulder.y + 11.5 * Math.sin(torsoAngle + 0.16)),
    };
    const knee = {
      x: hip.x + 22 * Math.cos(legAngle),
      y: hip.y + 22 * Math.sin(legAngle),
    };
    const foot = {
      x: knee.x + 21 * Math.cos(legAngle),
      y: Math.min(MAT_Y, knee.y + 21 * Math.sin(legAngle)),
    };
    const handAngle = lerp(-2.85, -0.35, u);
    const elbow = {
      x: shoulder.x + 15 * Math.cos(handAngle),
      y: Math.min(74, shoulder.y + 15 * Math.sin(handAngle)),
    };
    const hand = {
      x: elbow.x + 15 * Math.cos(handAngle),
      y: Math.min(74, elbow.y + 15 * Math.sin(handAngle)),
    };

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 1, y: hip.y - 1 },
      backKnee: { x: knee.x - 2.5, y: knee.y - 1 },
      backFoot: { x: foot.x - 2.5, y: foot.y - 1 },
      backShoulder: { x: shoulder.x + 1.5, y: shoulder.y - 1 },
      backElbow: { x: elbow.x + 1.5, y: elbow.y - 1 },
      backHand: { x: hand.x + 1.5, y: hand.y - 1 },
      facingDir: 1,
      torsoHighlightOffset: { x: 0.8, y: -2 },
      shadow: { cx: 90, rx: lerp(54, 24, u), opacity: 0.68 },
    };
  }

  _poseRussianTwist() {
    const twist = Math.sin(this.phase);
    const hip = { x: 88, y: 76 };
    const shoulder = { x: 70, y: 45 };
    const head = { x: 73, y: 33 };
    const knee = { x: 112, y: 55 };
    const foot = { x: 132, y: 69 };

    const swingX = twist * 14;
    const elbow = { x: shoulder.x + 12 + swingX * 0.5, y: shoulder.y + 12 };
    const hand = { x: elbow.x + 11 + swingX * 0.5, y: elbow.y + 2 };

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 2, y: hip.y - 1 },
      backKnee: { x: knee.x - 3, y: knee.y - 1 },
      backFoot: { x: foot.x - 3, y: foot.y - 1 },
      backShoulder: { x: shoulder.x - 2, y: shoulder.y - 1 },
      backElbow: { x: shoulder.x + 8 + swingX * 0.5, y: shoulder.y + 14 },
      backHand: { x: hand.x - 2, y: hand.y + 1 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.4, y: -0.6 },
      shadow: { cx: 92, rx: 28, opacity: 0.62 },
    };
  }

  // ==================== SQUAT FAMILY ====================

  _poseSquat({ footX = 90, backFootX = 82, maxDropX = 20, maxDropY = 16 } = {}) {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const foot = { x: footX, y: MAT_Y };
    const hip = { x: lerp(footX - 2, footX - 2 - maxDropX, u), y: lerp(48, 48 + maxDropY, u) };
    const knee = solveTwoBoneIK(hip.x, hip.y, foot.x, foot.y, 19.5, 19.5, -1);

    const torsoAngle = lerp(-Math.PI / 2 + 0.08, -Math.PI / 2 + 0.52, u);
    const shoulder = {
      x: hip.x + 24 * Math.cos(torsoAngle),
      y: hip.y + 24 * Math.sin(torsoAngle),
    };
    const head = {
      x: shoulder.x + 10.5 * Math.cos(torsoAngle - 0.14),
      y: shoulder.y + 10.5 * Math.sin(torsoAngle - 0.14),
    };

    const armAngle = lerp(1.38, 0.05, u);
    const elbow = {
      x: shoulder.x + 14 * Math.cos(armAngle),
      y: shoulder.y + 14 * Math.sin(armAngle),
    };
    const hand = {
      x: elbow.x + 13 * Math.cos(armAngle - 0.08),
      y: elbow.y + 13 * Math.sin(armAngle - 0.08),
    };

    const backFoot = { x: backFootX, y: MAT_Y - 0.5 };
    const backHip = { x: hip.x - 3.2, y: hip.y - 0.6 };
    const backKnee = solveTwoBoneIK(backHip.x, backHip.y, backFoot.x, backFoot.y, 19.2, 19.2, -1);

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder: { x: shoulder.x - 2.6, y: shoulder.y - 0.6 },
      backElbow: { x: elbow.x - 2.2, y: elbow.y - 1.2 },
      backHand: { x: hand.x - 2.2, y: hand.y - 1.2 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.5, y: -0.5 },
      shadow: {
        cx: lerp(footX - 3, footX - 10, u),
        rx: lerp(22, 30, u),
        opacity: lerp(0.56, 0.74, u),
      },
    };
  }

  _poseJumpSquat() {
    const s = Math.sin(this.phase); // <0 squat down, >0 jump up
    const squatU = s < 0 ? -s : 0;
    const jumpU = s > 0 ? s : 0;

    const footY = MAT_Y - jumpU * 14;
    const foot = { x: 90, y: footY };
    const hip = {
      x: 88 - squatU * 18,
      y: 48 + squatU * 15 - jumpU * 13,
    };
    const knee = solveTwoBoneIK(hip.x, hip.y, foot.x, foot.y, 19.5, 19.5, -1);
    const torsoAngle = -Math.PI / 2 + 0.08 + squatU * 0.44 - jumpU * 0.08;
    const shoulder = {
      x: hip.x + 23 * Math.cos(torsoAngle),
      y: hip.y + 23 * Math.sin(torsoAngle),
    };
    const head = {
      x: shoulder.x + 10 * Math.cos(torsoAngle - 0.1),
      y: Math.max(10, shoulder.y + 10 * Math.sin(torsoAngle - 0.1)),
    };
    const armAngle = squatU > 0 ? lerp(1.2, 0.1, squatU) : lerp(1.3, 2.0, jumpU);
    const elbow = {
      x: shoulder.x + 13 * Math.cos(armAngle),
      y: shoulder.y + 13 * Math.sin(armAngle),
    };
    const hand = {
      x: elbow.x + 12 * Math.cos(armAngle),
      y: elbow.y + 12 * Math.sin(armAngle),
    };

    const backFoot = { x: 82, y: footY - 0.5 };
    const backHip = { x: hip.x - 3, y: hip.y - 0.5 };
    const backKnee = solveTwoBoneIK(backHip.x, backHip.y, backFoot.x, backFoot.y, 19.2, 19.2, -1);

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip,
      backKnee,
      backFoot,
      backShoulder: { x: shoulder.x - 2.5, y: shoulder.y - 0.6 },
      backElbow: { x: elbow.x - 2, y: elbow.y - 1 },
      backHand: { x: hand.x - 2, y: hand.y - 1 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.5, y: -0.5 },
      shadow: {
        cx: 88,
        rx: lerp(24, 15, jumpU),
        opacity: lerp(0.68, 0.34, jumpU),
      },
    };
  }

  _poseBulgarianSplitSquat() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const foot = { x: 112, y: MAT_Y };
    const backFoot = { x: 52, y: 58.5 };
    const hip = { x: lerp(88, 86, u), y: lerp(47, 62, u) };
    const knee = solveTwoBoneIK(hip.x, hip.y, foot.x, foot.y, 21, 21, -1);
    const backKnee = solveTwoBoneIK(hip.x - 2, hip.y, backFoot.x, backFoot.y, 21, 21, 1);

    const shoulder = { x: hip.x + 5, y: hip.y - 24 };
    const head = { x: shoulder.x + 2.5, y: shoulder.y - 10.5 };
    const elbow = { x: shoulder.x + 12, y: shoulder.y + 10 };
    const hand = { x: elbow.x + 10, y: elbow.y - 1 };

    return {
      bench: { x: 22, y: 60, width: 38, height: 22 },
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 2, y: hip.y - 0.5 },
      backKnee,
      backFoot,
      backShoulder: { x: shoulder.x - 2, y: shoulder.y - 0.5 },
      backElbow: { x: elbow.x - 2, y: elbow.y - 1 },
      backHand: { x: hand.x - 2, y: hand.y - 1 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.5, y: -0.5 },
      shadow: { cx: 92, rx: 32, opacity: 0.64 },
    };
  }

  _posePistolSquat() {
    const u = 0.5 - 0.5 * Math.cos(this.phase);
    const foot = { x: 86, y: MAT_Y };
    const hip = { x: lerp(82, 60, u), y: lerp(48, 65, u) };
    const knee = solveTwoBoneIK(hip.x, hip.y, foot.x, foot.y, 19.5, 19.5, -1);
    const torsoAngle = lerp(-Math.PI / 2 + 0.12, -Math.PI / 2 + 0.55, u);
    const shoulder = {
      x: hip.x + 23 * Math.cos(torsoAngle),
      y: hip.y + 23 * Math.sin(torsoAngle),
    };
    const head = {
      x: shoulder.x + 10 * Math.cos(torsoAngle - 0.12),
      y: shoulder.y + 10 * Math.sin(torsoAngle - 0.12),
    };
    const extAngle = lerp(1.1, 0.04, u);
    const backKnee = { x: hip.x + 19 * Math.cos(extAngle), y: hip.y + 19 * Math.sin(extAngle) };
    const backFoot = {
      x: backKnee.x + 19 * Math.cos(extAngle),
      y: Math.min(MAT_Y - 1, backKnee.y + 19 * Math.sin(extAngle)),
    };
    const elbow = { x: shoulder.x + 15, y: shoulder.y + 1 };
    const hand = { x: elbow.x + 14, y: elbow.y };

    return {
      bench: null,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      head,
      backHip: { x: hip.x - 1, y: hip.y },
      backKnee,
      backFoot,
      backShoulder: { x: shoulder.x - 2, y: shoulder.y - 1 },
      backElbow: { x: elbow.x - 1, y: elbow.y - 2 },
      backHand: { x: hand.x - 1, y: hand.y - 2 },
      facingDir: 1,
      torsoHighlightOffset: { x: 1.5, y: -0.5 },
      shadow: { cx: 82, rx: lerp(22, 32, u), opacity: 0.65 },
    };
  }

  // ==================== LARI FAMILY ====================

  _poseRunner({ lean = 5.5, cadenceAmp = 0.72, lift = 4.5 } = {}) {
    const p = this.phase;
    const hop = Math.abs(Math.sin(p)) * lift;
    const hip = { x: 88, y: 49 - hop };
    const shoulder = { x: hip.x + lean, y: hip.y - 21 };
    const head = { x: shoulder.x + 2.8, y: Math.max(11, shoulder.y - 10.5) };

    const legPose = (phaseOffset) => {
      const lp = p + phaseOffset;
      const thighAngle = Math.PI / 2 - Math.sin(lp) * cadenceAmp;
      const knee = {
        x: hip.x + 17 * Math.cos(thighAngle),
        y: hip.y + 17 * Math.sin(thighAngle),
      };
      const shinBend = 0.28 + (0.5 - 0.5 * Math.cos(lp - 0.6)) * 1.18;
      const shinAngle = thighAngle + shinBend;
      const foot = {
        x: knee.x + 16 * Math.cos(shinAngle),
        y: Math.min(MAT_Y, knee.y + 16 * Math.sin(shinAngle)),
      };
      return { knee, foot };
    };

    const armPose = (phaseOffset) => {
      const ap = p + phaseOffset;
      const upperAngle = Math.PI / 2 + Math.sin(ap) * cadenceAmp;
      const elbow = {
        x: shoulder.x + 13 * Math.cos(upperAngle),
        y: shoulder.y + 13 * Math.sin(upperAngle),
      };
      const foreAngle = upperAngle - 1.38;
      const hand = {
        x: elbow.x + 11.5 * Math.cos(foreAngle),
        y: elbow.y + 11.5 * Math.sin(foreAngle),
      };
      return { elbow, hand };
    };

    const fLeg = legPose(0);
    const bLeg = legPose(Math.PI);
    const fArm = armPose(0);
    const bArm = armPose(Math.PI);

    return {
      bench: null,
      hip,
      knee: fLeg.knee,
      foot: fLeg.foot,
      shoulder,
      elbow: fArm.elbow,
      hand: fArm.hand,
      head,
      backHip: { x: hip.x - 1.8, y: hip.y - 0.6 },
      backKnee: bLeg.knee,
      backFoot: bLeg.foot,
      backShoulder: { x: shoulder.x - 1.8, y: shoulder.y - 0.6 },
      backElbow: bArm.elbow,
      backHand: bArm.hand,
      facingDir: 1,
      torsoHighlightOffset: { x: 1.6, y: -0.6 },
      shadow: {
        cx: 88,
        rx: lerp(28, 19, hop / Math.max(1, lift)),
        opacity: lerp(0.68, 0.38, hop / Math.max(1, lift)),
      },
    };
  }
}
