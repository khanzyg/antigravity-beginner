/* ==========================================================================
   visual-stage.js — Multi-World WebGL Procedural Stage, 5-State Telemetry
   Synchronizer, Automatic Approval Detection & Tactile Micro-Interactions.
   Zero dependencies. WebGL1-compatible (Windows Electron / ANGLE / SwiftShader).
   ========================================================================== */
(function () {
  'use strict';

  const VALID_STATES = ['idle', 'thinking', 'working', 'approval', 'done'];
  const STATE_INDEX = { idle: 0, thinking: 1, working: 2, approval: 3, done: 4 };

  const STATE_DEFAULTS = {
    idle:     { label: '대기 중',   hint: '일을 골라보세요' },
    thinking: { label: '생각 중',   hint: '지시문 조립 중이에요' },
    working:  { label: '작업 중',   hint: '안티그래비티가 일하는 중이에요' },
    approval: { label: '승인 대기', hint: '내용을 읽고 버튼을 눌러 결정하세요' },
    done:     { label: '완료!',     hint: '작업을 마쳤어요' }
  };

  /* Speed & energy targets per state */
  const STATE_SPEED  = { idle: 0.45, thinking: 1.0, working: 1.9, approval: 1.3, done: 0.85 };
  const STATE_ENERGY = { idle: 0.45, thinking: 1.0, working: 1.9, approval: 1.35, done: 1.1 };

  /* 10-Theme RGB Palettes (0..1) */
  const THEME_PALETTES = {
    aurora:    [[0.20, 0.84, 0.74], [0.13, 0.83, 0.93], [0.96, 0.45, 0.71]],
    silk:      [[0.90, 0.76, 0.42], [0.76, 0.58, 0.26], [0.97, 0.88, 0.64]],
    swordsman: [[0.84, 0.88, 0.94], [0.56, 0.62, 0.70], [0.88, 0.16, 0.20]],
    candy:     [[0.98, 0.65, 0.84], [0.77, 0.68, 0.99], [0.98, 0.45, 0.72]],
    forest:    [[0.48, 0.90, 0.60], [0.26, 0.80, 0.46], [0.96, 0.82, 0.24]],
    sunset:    [[0.99, 0.70, 0.44], [0.98, 0.54, 0.24], [0.90, 0.22, 0.38]],
    cyber:     [[0.64, 0.92, 0.22], [0.12, 0.98, 0.80], [0.99, 0.18, 0.66]],
    ocean:     [[0.38, 0.90, 0.97], [0.08, 0.64, 0.94], [0.50, 0.54, 0.98]],
    lavender:  [[0.76, 0.69, 0.99], [0.64, 0.52, 0.96], [0.94, 0.64, 0.97]],
    mono:      [[0.86, 0.88, 0.90], [0.60, 0.62, 0.65], [0.44, 0.46, 0.49]]
  };

  /* 10 Layouts -> 6 Genuine Procedural Worlds + World Base Color */
  const WORLD_CONFIGS = {
    cockpit:   { world: 0, sub: 0.0, intensity: 1.00, bg: [0.020, 0.035, 0.078] },
    minimal:   { world: 0, sub: 1.0, intensity: 0.30, bg: [0.032, 0.036, 0.048] },
    hud:       { world: 1, sub: 0.0, intensity: 0.95, bg: [0.014, 0.038, 0.072] },
    arcade:    { world: 1, sub: 1.0, intensity: 1.15, bg: [0.030, 0.012, 0.058] },
    swordsman: { world: 2, sub: 0.0, intensity: 1.00, bg: [0.026, 0.030, 0.038] },
    paper:     { world: 3, sub: 0.0, intensity: 1.00, bg: [0.953, 0.925, 0.878] },
    terminal:  { world: 4, sub: 0.0, intensity: 0.95, bg: [0.008, 0.039, 0.016] },
    silk:      { world: 5, sub: 0.0, intensity: 0.95, bg: [0.052, 0.039, 0.024] },
    candy:     { world: 5, sub: 1.0, intensity: 1.05, bg: [0.086, 0.039, 0.112] },
    cafe:      { world: 5, sub: 2.0, intensity: 0.95, bg: [0.086, 0.051, 0.027] }
  };

  const DEFAULT_APPROVAL_COPY =
    '안티그래비티가 확인을 기다리고 있어요. 아래 선택지를 보고 결정해 주세요.';

  const reducedMql = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };
  let isReducedMotion = !!reducedMql.matches;

  function normalizeState(s) {
    return Object.prototype.hasOwnProperty.call(STATE_DEFAULTS, s) ? s : 'idle';
  }

  function readBodyState() {
    return normalizeState(document.body.dataset.state || 'idle');
  }

  function readBodyTheme() {
    const t = document.body.dataset.theme || 'aurora';
    return THEME_PALETTES[t] ? t : 'aurora';
  }

  function readBodyLayout() {
    const l = document.body.dataset.layout || 'cockpit';
    return WORLD_CONFIGS[l] ? l : 'cockpit';
  }

  /* Belt-and-suspenders: ensure background canvases never intercept pointer events */
  const dustCanvas = document.getElementById('dust');
  if (dustCanvas) {
    dustCanvas.style.pointerEvents = 'none';
    dustCanvas.style.display = 'none';
  }

  /* ========================================================================
     1. MULTI-WORLD + 5-STATE WEBGL PROCEDURAL SHADER (#gl)
     ======================================================================== */
  const stage = (function initWebGLStage() {
    const canvas = document.getElementById('gl');
    const noop = {
      setTheme: function () {},
      setLayout: function () {},
      setState: function () {},
      renderStatic: function () {}
    };
    if (!canvas) return noop;
    canvas.style.pointerEvents = 'none';

    let gl = null;
    try {
      gl = canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'default'
      }) || canvas.getContext('experimental-webgl', { antialias: false, alpha: false });
    } catch (e) {
      gl = null;
    }

    if (!gl) {
      document.body.classList.add('no-gl');
      return noop;
    }

    const VERT_SRC = [
      'attribute vec2 p;',
      'void main() {',
      '  gl_Position = vec4(p, 0.0, 1.0);',
      '}'
    ].join('\n');

    const FRAG_SRC = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH',
      'precision highp float;',
      '#else',
      'precision mediump float;',
      '#endif',
      '',
      'uniform vec2  uRes;',
      'uniform float uTime;',
      'uniform vec2  uMouse;',
      'uniform vec3  uTint;',
      'uniform vec3  uTint2;',
      'uniform vec3  uTint3;',
      'uniform vec3  uBg;',
      'uniform float uWorld;',
      'uniform float uSub;',
      'uniform float uIntensity;',
      'uniform float uState;',
      'uniform float uApproval;',
      'uniform float uEnergy;',
      'uniform vec4  uStateMix;',
      'uniform float uReduced;',
      '',
      'float hash21(vec2 p) {',
      '  p = fract(p * vec2(123.34, 456.21));',
      '  p += dot(p, p + 45.32);',
      '  return fract(p.x * p.y);',
      '}',
      '',
      'float noise(vec2 p) {',
      '  vec2 i = floor(p);',
      '  vec2 f = fract(p);',
      '  f = f * f * (3.0 - 2.0 * f);',
      '  float a = hash21(i);',
      '  float b = hash21(i + vec2(1.0, 0.0));',
      '  float c = hash21(i + vec2(0.0, 1.0));',
      '  float d = hash21(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
      '}',
      '',
      'float fbm(vec2 p) {',
      '  float v = 0.0;',
      '  float a = 0.5;',
      '  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);',
      '  for (int i = 0; i < 4; i++) {',
      '    v += a * noise(p);',
      '    p = rot * p * 2.03 + vec2(9.2, 5.7);',
      '    a *= 0.52;',
      '  }',
      '  return v;',
      '}',
      '',
      '/* Crisp cell-centered starfield for orbital space */',
      'float starLayer(vec2 uv, float scale, float t) {',
      '  vec2 gv = fract(uv * scale) - 0.5;',
      '  vec2 id = floor(uv * scale);',
      '  float n = hash21(id);',
      '  if (n < 0.90) return 0.0;',
      '  vec2 offs = vec2(hash21(id + 17.1), hash21(id + 31.7)) - 0.5;',
      '  float d = length(gv - offs * 0.65);',
      '  float size = mix(0.025, 0.075, fract(n * 19.3));',
      '  float core = smoothstep(size, 0.0, d);',
      '  float tw = mix(0.62 + 0.38 * sin(t * 2.8 + n * 62.8), 0.85, uReduced);',
      '  return core * tw;',
      '}',
      '',
      '/* World 0: Cockpit & Minimal — Orbital space, planetary horizon, aurora ribbons, stars */',
      'vec3 renderOrbital(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  vec2 p = uv + uMouse * 0.06;',
      '  float n1 = fbm(vec2(p.x * 1.4 + t * 0.14, p.y * 1.6 - t * 0.09));',
      '  float n2 = fbm(vec2(p.x * 2.1 - t * 0.11 + n1 * 1.4, p.y * 1.4 + t * 0.12));',
      '  float ribbon = exp(-pow((p.y - 0.16 + 0.24 * sin(p.x * 1.8 + n1 * 3.2 + t * 0.25)) * 3.2, 2.0));',
      '  float ribbon2 = exp(-pow((p.y + 0.05 + 0.22 * cos(p.x * 1.4 - n2 * 2.8 - t * 0.20)) * 3.8, 2.0));',
      '  col += uTint  * (ribbon * 0.38 + pow(smoothstep(0.35, 0.95, n2), 2.1) * 0.26) * uIntensity;',
      '  col += uTint2 * (ribbon2 * 0.26 + pow(smoothstep(0.45, 0.98, n1), 2.4) * 0.18) * uIntensity;',
      '  col += uTint3 * pow(smoothstep(0.55, 1.0, n1 * n2 * 1.6), 2.2) * 0.16 * uIntensity;',
      '  /* Curved planetary horizon glow */',
      '  float hRad = length(uv - vec2(uMouse.x * 0.08, -1.68));',
      '  float horizon = exp(-abs(hRad - 1.32) * 26.0);',
      '  float atmo = smoothstep(1.52, 1.30, hRad) * smoothstep(1.18, 1.32, hRad);',
      '  col += mix(uTint, uTint2, 0.5) * (horizon * 0.52 + atmo * 0.18) * (0.45 + 0.55 * uIntensity);',
      '  /* Stars */',
      '  float stars = starLayer(uv + uMouse * 0.02, 14.0, t) * 0.85',
      '              + starLayer(uv + uMouse * 0.04 + 3.1, 26.0, t * 1.3) * 0.55;',
      '  col += mix(vec3(0.95, 0.97, 1.0), uTint, 0.22) * stars * smoothstep(0.85, 0.15, ribbon) * (0.45 + 0.55 * uIntensity);',
      '  /* Cursor glow */',
      '  float md = length(uv - uMouse);',
      '  col += uTint * exp(-md * md * 3.8) * 0.12 * uIntensity;',
      '  col *= 1.0 - 0.26 * dot(sUv, sUv);',
      '  return col;',
      '}',
      '',
      '/* World 1: HUD & Arcade — Perspective flight-grid, glowing horizon band, radar sweep */',
      'vec3 renderCyberGrid(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  float hy = 0.08 + uMouse.y * 0.035;',
      '  float isArcade = step(0.5, uSub);',
      '  /* Upper sky glow + subtle orbital ticks */',
      '  float above = smoothstep(hy - 0.02, hy + 0.08, uv.y);',
      '  vec2 rc = uv - vec2(uMouse.x * 0.05, hy + 0.20);',
      '  float rd = length(rc);',
      '  float ring1 = exp(-abs(rd - 0.24) * 90.0);',
      '  float ring2 = exp(-abs(rd - 0.40) * 95.0);',
      '  float ang = atan(rc.y, rc.x);',
      '  float sweepAng = mix(fract(t * 0.22) * 6.2831853 - 3.1415926, 0.65, uReduced);',
      '  float dAng = mod(ang - sweepAng + 6.2831853, 6.2831853);',
      '  float sweep = exp(-dAng * 3.2) * smoothstep(0.42, 0.02, rd);',
      '  col += uTint2 * (ring1 * 0.34 + ring2 * 0.20 + sweep * 0.22) * above * uIntensity;',
      '  if (isArcade > 0.5) {',
      '    float sun = smoothstep(0.23, 0.21, length(uv - vec2(0.0, hy + 0.14)));',
      '    float stripes = step(0.28, fract((uv.y - hy) * 28.0));',
      '    col += mix(uTint3, uTint, smoothstep(hy, hy + 0.35, uv.y)) * sun * stripes * 0.28;',
      '  }',
      '  /* Perspective floor flight-grid */',
      '  if (uv.y < hy) {',
      '    float depth = max(hy - uv.y, 0.022);',
      '    float z = 0.44 / depth;',
      '    float gx = (uv.x - uMouse.x * 0.14) * z;',
      '    float gz = z + t * (1.1 + uStateMix.y * 1.4);',
      '    vec2 grid = abs(fract(vec2(gx * 0.9, gz * 0.75) - 0.5) - 0.5);',
      '    float lw = 0.032 + depth * 0.04;',
      '    float lineX = 1.0 - smoothstep(0.0, lw, grid.x);',
      '    float lineZ = 1.0 - smoothstep(0.0, lw * 1.15, grid.y);',
      '    float gLine = max(lineX, lineZ);',
      '    float fade = smoothstep(0.02, 0.28, depth) * exp(-depth * 1.15);',
      '    vec3 gCol = mix(uTint2, uTint, isArcade * 0.5 + 0.25);',
      '    col += gCol * gLine * fade * (0.58 + 0.25 * isArcade) * uIntensity;',
      '  }',
      '  /* Horizon glow band */',
      '  float hBand = exp(-abs(uv.y - hy) * 18.0);',
      '  vec3 hCol = mix(uTint, uTint3, isArcade * 0.55);',
      '  col += hCol * hBand * 0.55 * uIntensity;',
      '  col *= 1.0 - 0.28 * dot(sUv, sUv);',
      '  return col;',
      '}',
      '',
      '/* World 2: Swordsman — Sumi-e ink-wash mist, silver moon halo, katana glint */',
      'vec3 renderSwordsman(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  vec2 p = uv + uMouse * 0.04;',
      '  float w1 = fbm(vec2(p.x * 1.8 - t * 0.08, p.y * 2.2 + t * 0.05));',
      '  float w2 = fbm(vec2(p.x * 3.1 + w1 * 1.8, p.y * 2.6 - w1 * 1.4 - t * 0.06));',
      '  float inkMist = smoothstep(0.28, 0.88, w2);',
      '  float valley = smoothstep(0.55, 0.15, w1);',
      '  col = mix(col * 0.72, col + uTint * 0.16 + uTint2 * 0.10, inkMist * (1.0 - valley * 0.45));',
      '  /* Luminous silver-moon halo */',
      '  vec2 moonPos = vec2(0.36, 0.24) + uMouse * 0.03;',
      '  float md = length(uv - moonPos);',
      '  float halo = exp(-md * 3.4) * 0.34 + exp(-md * 9.0) * 0.28;',
      '  float disc = smoothstep(0.105, 0.095, md) * 0.42;',
      '  col += mix(vec3(0.92, 0.95, 1.0), uTint, 0.35) * (halo + disc) * (0.72 + 0.28 * (1.0 - inkMist));',
      '  /* Subtle diagonal katana glint shimmer */',
      '  float bladeCoord = (uv.y - uv.x * 0.58 + 0.06);',
      '  float bladeLine = exp(-abs(bladeCoord) * 145.0);',
      '  float sweepPos = mix(mod(t * 0.42, 3.2) - 1.6, 0.18, uReduced);',
      '  float glint = exp(-pow((uv.x - sweepPos) * 4.5, 2.0));',
      '  col += vec3(0.96, 0.98, 1.0) * bladeLine * (0.08 + 0.45 * glint);',
      '  col += uTint3 * exp(-abs(bladeCoord - 0.014) * 55.0) * (0.14 + 0.22 * glint);',
      '  col *= 1.0 - 0.24 * dot(sUv, sUv);',
      '  return col;',
      '}',
      '',
      '/* World 3: Paper — Warm daylight atelier paper, woven fiber grain, sunlit caustics */',
      'vec3 renderPaper(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  /* Fine woven paper fiber grain */',
      '  vec2 px = gl_FragCoord.xy;',
      '  float weaveX = sin(px.x * 1.15 + noise(px * 0.06) * 2.4) * 0.5 + 0.5;',
      '  float weaveY = sin(px.y * 1.15 + noise(px * 0.06 + 7.3) * 2.4) * 0.5 + 0.5;',
      '  float tooth = hash21(floor(px * 0.75)) - 0.5;',
      '  float paperTex = (weaveX * 0.5 + weaveY * 0.5 - 0.5) * 0.018 + tooth * 0.020;',
      '  col += vec3(paperTex * 0.95, paperTex * 0.88, paperTex * 0.75);',
      '  /* Warm diagonal sunlit window caustics */',
      '  float diag = uv.x * 0.72 + uv.y * 0.68;',
      '  float drift = fbm(vec2(uv.x * 2.0 + t * 0.06, uv.y * 2.0 - t * 0.04));',
      '  float shaft1 = smoothstep(0.15, 0.88, 0.5 + 0.5 * sin(diag * 4.8 + drift * 2.4));',
      '  float shaft2 = exp(-pow((diag - 0.22 + uMouse.x * 0.06) * 2.6, 2.0));',
      '  vec3 sunTint = vec3(1.0, 0.975, 0.915);',
      '  vec3 shadowTint = vec3(0.895, 0.855, 0.790);',
      '  col = mix(col, sunTint, (shaft1 * 0.24 + shaft2 * 0.28));',
      '  col = mix(col, shadowTint, (1.0 - shaft1) * 0.12 + 0.14 * dot(sUv, sUv));',
      '  /* Soft sunlit cursor warmth */',
      '  float md = length(uv - uMouse);',
      '  col = mix(col, vec3(1.0, 0.985, 0.94), exp(-md * md * 4.2) * 0.14);',
      '  return col;',
      '}',
      '',
      '/* World 4: Terminal — Phosphor CRT matrix grid, scanline shimmer, radial phosphor glow */',
      'vec3 renderTerminal(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  /* Radial phosphor tube glow */',
      '  float rad = exp(-dot(sUv, sUv) * 1.45);',
      '  vec3 phos = mix(vec3(0.18, 0.92, 0.44), uTint, 0.42);',
      '  col += phos * rad * 0.12;',
      '  /* Crisp matrix grid */',
      '  vec2 gUv = (uv + uMouse * 0.025) * 14.0;',
      '  vec2 cell = abs(fract(gUv) - 0.5);',
      '  float gridLine = max(1.0 - smoothstep(0.45, 0.50, cell.x), 1.0 - smoothstep(0.45, 0.50, cell.y));',
      '  col += phos * gridLine * 0.08 * rad;',
      '  /* Ambient vertical data-rain columns */',
      '  float colId = floor(uv.x * 26.0);',
      '  float colSeed = hash21(vec2(colId, 3.7));',
      '  float rainY = fract(uv.y * 1.4 + t * (0.18 + colSeed * 0.28) + colSeed * 7.0);',
      '  float drop = smoothstep(0.82, 0.99, rainY) * step(0.62, colSeed);',
      '  float xMask = smoothstep(0.42, 0.12, abs(fract(uv.x * 26.0) - 0.5));',
      '  col += phos * drop * xMask * 0.16 * uIntensity;',
      '  /* CRT scanlines + slow refresh bar */',
      '  float scan = 0.93 + 0.07 * sin(gl_FragCoord.y * 1.9);',
      '  float barY = mix(1.0 - mod(t * 0.26, 2.2) + 0.55, 0.2, uReduced);',
      '  float bar = exp(-abs(uv.y - barY) * 18.0) * 0.09;',
      '  col = (col + phos * bar) * scan;',
      '  col *= 1.0 - 0.32 * dot(sUv, sUv);',
      '  return col;',
      '}',
      '',
      '/* World 5: Silk / Candy / Cafe — Iridescent silk folds, pastel prism waves, warm lantern bokeh */',
      'vec3 renderLuxe(vec2 uv, vec2 sUv, float t) {',
      '  vec3 col = uBg;',
      '  vec2 p = uv + uMouse * 0.05;',
      '  float q1 = fbm(vec2(p.x * 1.5 + t * 0.12, p.y * 1.5 - t * 0.08));',
      '  float q2 = fbm(vec2(p.x * 1.9 - q1 * 1.5 - t * 0.07, p.y * 1.7 + q1 * 1.3 + t * 0.09));',
      '  float wave = sin(p.x * 3.0 + p.y * 2.2 + q2 * 5.2 + t * 0.22);',
      '  float fold = pow(0.5 + 0.5 * wave, 2.6);',
      '  float sheen = pow(0.5 + 0.5 * cos(p.x * 2.4 - p.y * 2.8 + q1 * 4.5 - t * 0.18), 3.4);',
      '  if (uSub < 0.5) {',
      '    /* Silk: liquid-gold velvet folds */',
      '    col += uTint  * fold * 0.34 * uIntensity;',
      '    col += uTint2 * sheen * 0.24 * uIntensity;',
      '    col += uTint3 * pow(fold * sheen, 1.4) * 0.32 * uIntensity;',
      '  } else if (uSub < 1.5) {',
      '    /* Candy: pastel prism caustic waves */',
      '    float prism = 0.5 + 0.5 * sin(q2 * 7.0 + uv.x * 2.5 + t * 0.30);',
      '    col += mix(uTint, uTint2, prism) * fold * 0.38 * uIntensity;',
      '    col += uTint3 * sheen * 0.28 * uIntensity;',
      '  } else {',
      '    /* Cafe: warm velvet caustics + floating amber lantern bokeh */',
      '    col += mix(uTint, uTint2, 0.5) * fold * 0.22 * uIntensity;',
      '    vec3 bokeh = vec3(0.0);',
      '    for (int i = 0; i < 6; i++) {',
      '      float fi = float(i);',
      '      float seed = hash21(vec2(fi * 13.7, 4.1));',
      '      vec2 bPos = vec2(',
      '        sin(fi * 2.13 + t * 0.14 + seed * 6.28) * 0.62,',
      '        fract(seed + t * (0.03 + 0.015 * fract(seed * 9.1))) * 1.3 - 0.65',
      '      ) + uMouse * 0.04;',
      '      float br = 0.08 + 0.08 * fract(seed * 5.3);',
      '      float bd = length(uv - bPos);',
      '      float orb = smoothstep(br, br * 0.15, bd) * (0.55 + 0.45 * smoothstep(br * 0.72, br * 0.96, bd));',
      '      bokeh += mix(vec3(1.0, 0.74, 0.38), uTint, 0.35) * orb * 0.16;',
      '    }',
      '    col += bokeh * uIntensity;',
      '  }',
      '  float md = length(uv - uMouse);',
      '  col += uTint * exp(-md * md * 3.5) * 0.10 * uIntensity;',
      '  col *= 1.0 - 0.26 * dot(sUv, sUv);',
      '  return col;',
      '}',
      '',
      '/* 5-State Reactive Telemetry Layer (harmonized for dark worlds + light paper) */',
      'vec3 applyStateLayer(vec3 col, vec2 uv, vec2 sUv, float t, float isPaper) {',
      '  /* Thinking: synaptic ripple rings from center-top */',
      '  if (uStateMix.x > 0.005) {',
      '    float d = length(uv - vec2(0.0, 0.22));',
      '    float wavePhase = mix(d * 10.5 - t * 2.2, d * 10.5 - 1.2, uReduced);',
      '    float ripple = pow(0.5 + 0.5 * sin(wavePhase), 6.0) * exp(-d * 1.9);',
      '    vec3 thinkCol = mix(uTint2, vec3(0.74, 0.50, 0.98), 0.55);',
      '    if (isPaper > 0.5) {',
      '      col = mix(col, vec3(0.56, 0.38, 0.82), ripple * 0.24 * uStateMix.x);',
      '    } else {',
      '      col += thinkCol * (ripple * 0.28 + exp(-d * 3.2) * 0.10) * uStateMix.x;',
      '    }',
      '  }',
      '',
      '  /* Working: kinetic forward warp-flow & accelerated telemetry sweep */',
      '  if (uStateMix.y > 0.005) {',
      '    float flowA = atan(uv.y, uv.x);',
      '    float flowR = length(uv);',
      '    float streaks = pow(0.5 + 0.5 * sin(flowA * 18.0 + flowR * 4.0), 8.0);',
      '    float warpPulse = mix(fract(flowR * 1.4 - t * 0.85), 0.5, uReduced);',
      '    float sweep = exp(-abs(uv.x - mix(mod(t * 0.75, 2.8) - 1.4, 0.2, uReduced)) * 7.0);',
      '    vec3 workCol = vec3(0.22, 0.86, 0.98);',
      '    float energyMask = (streaks * smoothstep(0.15, 0.95, flowR) * warpPulse * 0.24 + sweep * 0.14);',
      '    if (isPaper > 0.5) {',
      '      col = mix(col, vec3(0.10, 0.52, 0.76), energyMask * 0.65 * uStateMix.y);',
      '    } else {',
      '      col += mix(uTint, workCol, 0.62) * energyMask * uStateMix.y;',
      '    }',
      '  }',
      '',
      '  /* Approval: UNMISTAKABLE AMBER-CORAL RADAR BEACON + PERIMETER PULSE */',
      '  if (uApproval > 0.005) {',
      '    vec3 amber = vec3(0.98, 0.56, 0.22);',
      '    vec3 coral = vec3(0.95, 0.25, 0.36);',
      '    vec2 bc = uv - vec2(0.0, 0.14);',
      '    float bd = length(bc);',
      '    /* Expanding radial radar rings (static crisp rings when reduced-motion) */',
      '    float rPhase1 = mix(fract(t * 0.42), 0.34, uReduced);',
      '    float rPhase2 = mix(fract(t * 0.42 + 0.5), 0.72, uReduced);',
      '    float ring1 = exp(-abs(bd - rPhase1 * 1.05) * 32.0) * (1.0 - rPhase1 * 0.78);',
      '    float ring2 = exp(-abs(bd - rPhase2 * 1.05) * 32.0) * (1.0 - rPhase2 * 0.78);',
      '    float rings = (ring1 + ring2);',
      '    /* Perimeter horizon beacon glow */',
      '    vec2 edge = abs(sUv);',
      '    float perim = smoothstep(0.56, 1.02, max(edge.x, edge.y));',
      '    float pulse = mix(0.72 + 0.28 * sin(t * 3.6), 0.88, uReduced);',
      '    vec3 beaconCol = mix(amber, coral, smoothstep(0.18, 0.92, bd));',
      '    if (isPaper > 0.5) {',
      '      col = mix(col, mix(vec3(0.92, 0.40, 0.14), coral, 0.45), (rings * 0.42 + perim * 0.30 * pulse) * uApproval);',
      '    } else {',
      '      col += beaconCol * (rings * 0.52 + exp(-bd * 3.2) * 0.16 * pulse) * uApproval;',
      '      col += mix(coral, amber, 0.45) * perim * 0.46 * pulse * uApproval;',
      '    }',
      '  }',
      '',
      '  /* Done: celebratory emerald-gold aurora bloom */',
      '  if (uStateMix.w > 0.005) {',
      '    float d = length(uv - vec2(0.0, 0.10));',
      '    float bloom = exp(-d * 1.65) * (0.55 + 0.45 * sin(mix(d * 5.0 - t * 1.2, 0.8, uReduced)));',
      '    vec3 emerald = vec3(0.28, 0.88, 0.52);',
      '    vec3 gold    = vec3(0.98, 0.84, 0.42);',
      '    vec3 doneCol = mix(emerald, gold, smoothstep(0.6, 0.0, d) * 0.42);',
      '    if (isPaper > 0.5) {',
      '      col = mix(col, vec3(0.16, 0.62, 0.38), bloom * 0.22 * uStateMix.w);',
      '    } else {',
      '      col += doneCol * (bloom * 0.30 + exp(-abs(uv.y + 0.25) * 4.5) * 0.12) * uStateMix.w;',
      '    }',
      '  }',
      '',
      '  return col;',
      '}',
      '',
      'void main() {',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);',
      '  vec2 sUv = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;',
      '  float t = uTime;',
      '  vec3 col;',
      '  float isPaper = 0.0;',
      '  if (uWorld < 0.5) {',
      '    col = renderOrbital(uv, sUv, t);',
      '  } else if (uWorld < 1.5) {',
      '    col = renderCyberGrid(uv, sUv, t);',
      '  } else if (uWorld < 2.5) {',
      '    col = renderSwordsman(uv, sUv, t);',
      '  } else if (uWorld < 3.5) {',
      '    col = renderPaper(uv, sUv, t);',
      '    isPaper = 1.0;',
      '  } else if (uWorld < 4.5) {',
      '    col = renderTerminal(uv, sUv, t);',
      '  } else {',
      '    col = renderLuxe(uv, sUv, t);',
      '  }',
      '  col = applyStateLayer(col, uv, sUv, t, isPaper);',
      '  float energyGain = mix(0.92 + 0.08 * clamp(uEnergy, 0.3, 2.0), 1.0, isPaper);',
      '  col *= energyGain;',
      '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
      '}'
    ].join('\n');

    function compile(type, src) {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      document.body.classList.add('no-gl');
      return noop;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      document.body.classList.add('no-gl');
      return noop;
    }

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const U = function (name) { return gl.getUniformLocation(prog, name); };
    const uniforms = {
      uRes:       U('uRes'),
      uTime:      U('uTime'),
      uMouse:     U('uMouse'),
      uTint:      U('uTint'),
      uTint2:     U('uTint2'),
      uTint3:     U('uTint3'),
      uBg:        U('uBg'),
      uWorld:     U('uWorld'),
      uSub:       U('uSub'),
      uIntensity: U('uIntensity'),
      uState:     U('uState'),
      uApproval:  U('uApproval'),
      uEnergy:    U('uEnergy'),
      uStateMix:  U('uStateMix'),
      uReduced:   U('uReduced')
    };

    /* Smoothly interpolated shader parameters */
    const initTheme = readBodyTheme();
    const initLayout = readBodyLayout();
    const initState = readBodyState();
    const initWorldCfg = WORLD_CONFIGS[initLayout];

    const paletteCur  = THEME_PALETTES[initTheme].map(function (c) { return c.slice(); });
    let   paletteGoal = THEME_PALETTES[initTheme];
    const bgCur       = initWorldCfg.bg.slice();
    let   bgGoal      = initWorldCfg.bg;
    let   worldId     = initWorldCfg.world;
    let   subCur      = initWorldCfg.sub;
    let   subGoal     = initWorldCfg.sub;
    let   intCur      = initWorldCfg.intensity;
    let   intGoal     = initWorldCfg.intensity;

    let stateId       = STATE_INDEX[initState];
    let energyCur     = STATE_ENERGY[initState];
    let energyGoal    = STATE_ENERGY[initState];
    let speedCur      = STATE_SPEED[initState];
    let speedGoal     = STATE_SPEED[initState];
    let approvalCur   = initState === 'approval' ? 1.0 : 0.0;
    let approvalGoal  = approvalCur;
    const mixCur      = [
      initState === 'thinking' ? 1 : 0,
      initState === 'working'  ? 1 : 0,
      initState === 'approval' ? 1 : 0,
      initState === 'done'     ? 1 : 0
    ];
    let mixGoal = mixCur.slice();

    let mx = 0.0, my = 0.15, tx = 0.0, ty = 0.15;
    let phase = 4.0;
    let rafId = 0;
    let lastNow = 0;
    let contextLost = false;

    function resize() {
      if (contextLost) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function snapToGoals() {
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 3; i++) paletteCur[k][i] = paletteGoal[k][i];
        bgCur[k] = bgGoal[k];
      }
      subCur = subGoal;
      intCur = intGoal;
      energyCur = energyGoal;
      speedCur = speedGoal;
      approvalCur = approvalGoal;
      for (let m = 0; m < 4; m++) mixCur[m] = mixGoal[m];
    }

    function drawFrame() {
      if (contextLost) return;
      gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uTime, phase);
      gl.uniform2f(uniforms.uMouse, mx, my);
      gl.uniform3f(uniforms.uTint,  paletteCur[0][0], paletteCur[0][1], paletteCur[0][2]);
      gl.uniform3f(uniforms.uTint2, paletteCur[1][0], paletteCur[1][1], paletteCur[1][2]);
      gl.uniform3f(uniforms.uTint3, paletteCur[2][0], paletteCur[2][1], paletteCur[2][2]);
      gl.uniform3f(uniforms.uBg, bgCur[0], bgCur[1], bgCur[2]);
      gl.uniform1f(uniforms.uWorld, worldId);
      gl.uniform1f(uniforms.uSub, subCur);
      gl.uniform1f(uniforms.uIntensity, intCur);
      gl.uniform1f(uniforms.uState, stateId);
      gl.uniform1f(uniforms.uApproval, approvalCur);
      gl.uniform1f(uniforms.uEnergy, energyCur);
      gl.uniform4f(uniforms.uStateMix, mixCur[0], mixCur[1], mixCur[2], mixCur[3]);
      gl.uniform1f(uniforms.uReduced, isReducedMotion ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function renderStatic() {
      snapToGoals();
      drawFrame();
    }

    function tick(now) {
      rafId = 0;
      if (document.hidden || isReducedMotion || contextLost) return;
      const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
      lastNow = now;

      const lerpFast = 1 - Math.exp(-dt * 5.2);
      const lerpSlow = 1 - Math.exp(-dt * 3.4);

      mx += (tx - mx) * lerpFast;
      my += (ty - my) * lerpFast;

      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 3; i++) {
          paletteCur[k][i] += (paletteGoal[k][i] - paletteCur[k][i]) * lerpSlow;
        }
        bgCur[k] += (bgGoal[k] - bgCur[k]) * lerpFast;
      }

      subCur      += (subGoal - subCur) * lerpFast;
      intCur      += (intGoal - intCur) * lerpFast;
      energyCur   += (energyGoal - energyCur) * lerpFast;
      speedCur    += (speedGoal - speedCur) * lerpSlow;
      approvalCur += (approvalGoal - approvalCur) * lerpFast;
      for (let m = 0; m < 4; m++) {
        mixCur[m] += (mixGoal[m] - mixCur[m]) * lerpFast;
      }

      phase += dt * speedCur;
      drawFrame();
      rafId = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (document.hidden || isReducedMotion || contextLost || rafId) return;
      lastNow = 0;
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('pointermove', function (e) {
      if (isReducedMotion) return;
      const m = Math.min(window.innerWidth, window.innerHeight) || 1;
      tx = (e.clientX - window.innerWidth * 0.5) / m;
      ty = -(e.clientY - window.innerHeight * 0.5) / m;
    }, { passive: true });

    window.addEventListener('resize', function () {
      resize();
      if (isReducedMotion) renderStatic();
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLoop();
      } else if (isReducedMotion) {
        renderStatic();
      } else {
        startLoop();
      }
    });

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      contextLost = true;
      stopLoop();
    });
    canvas.addEventListener('webglcontextrestored', function () {
      contextLost = false;
      resize();
      if (isReducedMotion) renderStatic();
      else startLoop();
    });

    if (typeof reducedMql.addEventListener === 'function') {
      reducedMql.addEventListener('change', function (ev) {
        isReducedMotion = !!ev.matches;
        if (isReducedMotion) {
          stopLoop();
          renderStatic();
        } else {
          startLoop();
        }
      });
    }

    resize();
    if (isReducedMotion) {
      renderStatic();
    } else {
      startLoop();
    }

    return {
      setTheme: function (themeId) {
        const pal = THEME_PALETTES[themeId];
        if (!pal) return;
        paletteGoal = pal;
        if (isReducedMotion) renderStatic();
      },
      setLayout: function (layoutId) {
        const cfg = WORLD_CONFIGS[layoutId] || WORLD_CONFIGS.cockpit;
        worldId = cfg.world;
        subGoal = cfg.sub;
        intGoal = cfg.intensity;
        bgGoal  = cfg.bg;
        if (isReducedMotion) renderStatic();
      },
      setState: function (rawState) {
        const st = normalizeState(rawState);
        stateId      = STATE_INDEX[st];
        energyGoal   = STATE_ENERGY[st];
        speedGoal    = STATE_SPEED[st];
        approvalGoal = st === 'approval' ? 1.0 : 0.0;
        mixGoal = [
          st === 'thinking' ? 1 : 0,
          st === 'working'  ? 1 : 0,
          st === 'approval' ? 1 : 0,
          st === 'done'     ? 1 : 0
        ];
        if (isReducedMotion) renderStatic();
      },
      renderStatic: renderStatic
    };
  })();

  /* ========================================================================
     2. 5-STATE TELEMETRY SYNCHRONIZER & AUTOMATIC APPROVAL DETECTION
     ======================================================================== */
  const stateLabelEl     = document.getElementById('stateLabel');
  const stateHintEl      = document.getElementById('stateHint');
  const stateRailEl      = document.getElementById('stateRail');
  const approvalDockEl   = document.getElementById('approvalDock');
  const approvalTextEl   = document.getElementById('approvalDockText');
  const btnJumpApproval  = document.getElementById('btnJumpApproval');
  const cockpitBeaconEl  = document.getElementById('cockpitBeacon');
  const chatLogEl        = document.getElementById('chatLog');
  const chatCardEl       = document.getElementById('chatCard');

  let lastObservedState = readBodyState();

  const ALL_DEFAULT_LABELS = new Set(VALID_STATES.map(function (s) { return STATE_DEFAULTS[s].label; }));
  const ALL_DEFAULT_HINTS  = new Set(VALID_STATES.map(function (s) { return STATE_DEFAULTS[s].hint; }));

  function isBlankOrUndefined(text) {
    const trimmed = String(text == null ? '' : text).trim();
    return !trimmed || trimmed === 'undefined' || trimmed === 'null';
  }

  function syncStateLabels(state, explicitLabel, explicitHint, prevState, forceDefault) {
    const def = STATE_DEFAULTS[state] || STATE_DEFAULTS.idle;
    const prevDef = STATE_DEFAULTS[prevState] || null;

    if (stateLabelEl) {
      if (!isBlankOrUndefined(explicitLabel)) {
        stateLabelEl.textContent = explicitLabel;
      } else if (forceDefault) {
        stateLabelEl.textContent = def.label;
      } else {
        const cur = stateLabelEl.textContent.trim();
        if (
          isBlankOrUndefined(cur) ||
          (prevState !== state && (ALL_DEFAULT_LABELS.has(cur) || (prevDef && cur === prevDef.label)))
        ) {
          stateLabelEl.textContent = def.label;
        }
      }
    }
    if (stateHintEl) {
      if (!isBlankOrUndefined(explicitHint)) {
        stateHintEl.textContent = explicitHint;
      } else if (forceDefault) {
        stateHintEl.textContent = def.hint;
      } else {
        const cur = stateHintEl.textContent.trim();
        if (
          isBlankOrUndefined(cur) ||
          (prevState !== state && (ALL_DEFAULT_HINTS.has(cur) || (prevDef && cur === prevDef.hint)))
        ) {
          stateHintEl.textContent = def.hint;
        }
      }
    }
  }

  function syncStateChrome(state) {
    if (stateRailEl) {
      const pills = stateRailEl.querySelectorAll('.sr-pill');
      for (let i = 0; i < pills.length; i++) {
        const pill = pills[i];
        const active = pill.dataset.s === state;
        pill.classList.toggle('active', active);
        pill.classList.toggle('on', active);
        if (active) pill.setAttribute('aria-current', 'step');
        else pill.removeAttribute('aria-current');
      }
    }
    if (approvalDockEl) {
      approvalDockEl.hidden = (state !== 'approval');
    }
    if (cockpitBeaconEl) {
      cockpitBeaconEl.dataset.state = state;
      cockpitBeaconEl.classList.toggle('active', state === 'approval');
    }
  }

  function applyStateSync(rawState, explicitLabel, explicitHint, forceDefault) {
    const st = normalizeState(rawState);
    const prev = lastObservedState;
    lastObservedState = st;
    stage.setState(st);
    syncStateLabels(st, explicitLabel, explicitHint, prev, !!forceDefault);
    syncStateChrome(st);
  }

  /* Public API & legacy shader hooks */
  window.__setCockpitState = function (state, label, hint) {
    const st = normalizeState(state);
    if (document.body.dataset.state !== st) {
      document.body.dataset.state = st;
    }
    applyStateSync(st, label, hint, true);
  };

  window.__setShaderState = function (state) {
    applyStateSync(state);
  };

  window.__setShaderTheme = function (theme) {
    stage.setTheme(theme);
  };

  /* Observe body attribute changes (data-state, data-theme, data-layout) */
  const bodyObserver = new MutationObserver(function (mutations) {
    let sawState = false;
    let sawTheme = false;
    let sawLayout = false;
    for (let i = 0; i < mutations.length; i++) {
      const attr = mutations[i].attributeName;
      if (attr === 'data-state') sawState = true;
      else if (attr === 'data-theme') sawTheme = true;
      else if (attr === 'data-layout') sawLayout = true;
    }
    if (sawTheme)  stage.setTheme(readBodyTheme());
    if (sawLayout) stage.setLayout(readBodyLayout());
    if (sawState)  applyStateSync(readBodyState());
  });
  bodyObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-state', 'data-theme', 'data-layout']
  });

  /* Initial sync on load */
  stage.setTheme(readBodyTheme());
  stage.setLayout(readBodyLayout());
  applyStateSync(readBodyState());

  /* Approval detection inside #chatLog */
  const APPROVAL_KEYWORDS = /허락|승인|ask_permission/i;
  const seenApprovalNodes = typeof WeakSet === 'function' ? new WeakSet() : null;

  function findLatestActiveChoiceBar() {
    if (!chatLogEl) return null;
    const bars = chatLogEl.querySelectorAll('.choiceBar');
    for (let i = bars.length - 1; i >= 0; i--) {
      if (bars[i].querySelector('.choiceBtn:not(:disabled)')) return bars[i];
    }
    return null;
  }

  function hasApprovalToolChip() {
    if (!chatLogEl) return false;
    const chips = chatLogEl.querySelectorAll('.toolChip');
    for (let i = 0; i < chips.length; i++) {
      if (APPROVAL_KEYWORDS.test((chips[i].textContent || '').trim())) return true;
    }
    return false;
  }

  function isChatBusy() {
    try {
      if (typeof chatBusy !== 'undefined' && chatBusy) return true;
    } catch (err) {}
    if (window.chatBusy === true) return true;
    const sendBtn = document.getElementById('btnChatSend');
    if (sendBtn && sendBtn.disabled) return true;
    return false;
  }

  function triggerApproval(contextText) {
    if (approvalTextEl) {
      approvalTextEl.textContent = contextText || DEFAULT_APPROVAL_COPY;
    }
    window.__setCockpitState('approval');
  }

  function inspectNodeForApproval(node) {
    if (!node || node.nodeType !== 1) return;

    /* Case 1: Active .choiceBar with at least one enabled .choiceBtn */
    const bars = [];
    if (node.matches && node.matches('.choiceBar')) bars.push(node);
    if (node.querySelectorAll) {
      const nestedBars = node.querySelectorAll('.choiceBar');
      for (let i = 0; i < nestedBars.length; i++) bars.push(nestedBars[i]);
    }
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i];
      if (seenApprovalNodes && seenApprovalNodes.has(bar)) continue;
      const enabledBtns = bar.querySelectorAll('.choiceBtn:not(:disabled)');
      if (enabledBtns.length > 0) {
        if (seenApprovalNodes) seenApprovalNodes.add(bar);
        const labels = [];
        for (let j = 0; j < Math.min(enabledBtns.length, 3); j++) {
          const txt = enabledBtns[j].textContent.trim();
          if (txt) labels.push(txt);
        }
        const ctx = labels.length
          ? '선택지가 도착했어요 (' + labels.join(' · ') + '). 아래에서 골라 결정해 주세요.'
          : DEFAULT_APPROVAL_COPY;
        triggerApproval(ctx);
        return;
      }
    }

    /* Case 2: .toolChip mentioning 허락 / 승인 / ask_permission */
    const chips = [];
    if (node.matches && node.matches('.toolChip')) chips.push(node);
    if (node.querySelectorAll) {
      const nestedChips = node.querySelectorAll('.toolChip');
      for (let i = 0; i < nestedChips.length; i++) chips.push(nestedChips[i]);
    }
    for (let i = 0; i < chips.length; i++) {
      const chip = chips[i];
      if (seenApprovalNodes && seenApprovalNodes.has(chip)) continue;
      const txt = (chip.textContent || '').trim();
      if (APPROVAL_KEYWORDS.test(txt)) {
        if (seenApprovalNodes) seenApprovalNodes.add(chip);
        triggerApproval('안티그래비티가 실행 허락을 기다리고 있어요 (' + txt + '). 내용을 확인하고 결정해 주세요.');
        return;
      }
    }
  }

  if (chatLogEl) {
    const chatObserver = new MutationObserver(function (mutations) {
      let sawRemoval = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'childList') {
          if (m.removedNodes && m.removedNodes.length > 0) {
            sawRemoval = true;
          }
          for (let j = 0; j < m.addedNodes.length; j++) {
            inspectNodeForApproval(m.addedNodes[j]);
          }
          /* Also inspect parent chip if label text was populated right after append */
          if (m.target && m.target.nodeType === 1) {
            const parentChip = m.target.closest ? m.target.closest('.toolChip') : null;
            if (parentChip) inspectNodeForApproval(parentChip);
          }
        }
      }
      /* When #btnNewChat (or chat clear) removes active choice/approval nodes, return to idle */
      if (sawRemoval && readBodyState() === 'approval' && !findLatestActiveChoiceBar() && !hasApprovalToolChip()) {
        if (approvalTextEl) approvalTextEl.textContent = DEFAULT_APPROVAL_COPY;
        window.__setCockpitState('idle');
      }
    });
    chatObserver.observe(chatLogEl, { childList: true, subtree: true });

    /* Sync if loadChat() already restored an active choice bar before this script ran */
    inspectNodeForApproval(chatLogEl);

    /* Clear approval -> working when user picks a choice or submits opinion */
    chatLogEl.addEventListener('click', function (e) {
      if (readBodyState() !== 'approval' || isChatBusy()) return;
      const choiceBtn = e.target.closest ? e.target.closest('.choiceBtn') : null;
      if (choiceBtn && !choiceBtn.disabled) {
        window.__setCockpitState('working');
        return;
      }
      const opinionBtn = e.target.closest ? e.target.closest('.opinionRow button') : null;
      if (opinionBtn && !opinionBtn.disabled) {
        const row = opinionBtn.closest('.opinionRow');
        const input = row ? row.querySelector('input') : null;
        if (!input || (!input.disabled && input.value.trim().length > 0)) {
          window.__setCockpitState('working');
        }
      }
    }, true);

    chatLogEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || readBodyState() !== 'approval' || isChatBusy()) return;
      if (e.target && !e.target.disabled && e.target.matches && e.target.matches('.opinionRow input')) {
        if (e.target.value.trim().length > 0) {
          window.__setCockpitState('working');
        }
      }
    }, true);
  }

  /* Wire #btnJumpApproval: smooth-scroll to active choice bar (or chat card) & focus first choice */
  if (btnJumpApproval) {
    btnJumpApproval.addEventListener('click', function () {
      const bar = findLatestActiveChoiceBar()
        || (chatLogEl ? chatLogEl.querySelector('.choiceBar:last-of-type') : null);
      const scrollTarget = bar || chatCardEl || chatLogEl;
      if (scrollTarget && typeof scrollTarget.scrollIntoView === 'function') {
        scrollTarget.scrollIntoView({
          behavior: isReducedMotion ? 'auto' : 'smooth',
          block: 'center'
        });
      }
      const focusTarget = (bar && (bar.querySelector('.choiceBtn:not(:disabled)') || bar.querySelector('.opinionRow input')))
        || document.getElementById('chatText');
      if (focusTarget && typeof focusTarget.focus === 'function') {
        setTimeout(function () {
          try {
            focusTarget.focus({ preventScroll: true });
          } catch (err) {
            focusTarget.focus();
          }
        }, isReducedMotion ? 0 : 260);
      }
    });
  }

  /* ========================================================================
     3. TACTILE MICRO-INTERACTIONS (emil-design-eng)
     ======================================================================== */
  /* Lightweight pointer spotlight on .card & .type (--mx, --my ONLY; NO 3D tilt) */
  let spotlightRaf = 0;
  let lastPtrEvent = null;

  function applySpotlight() {
    spotlightRaf = 0;
    const e = lastPtrEvent;
    if (!e || isReducedMotion) return;
    const target = e.target;
    if (!target || !target.closest) return;

    const card = target.closest('.card');
    if (card) {
      const r = card.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        card.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 100).toFixed(2) + '%');
        card.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 100).toFixed(2) + '%');
      }
    }

    const typeBtn = target.closest('.type');
    if (typeBtn) {
      const r = typeBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        typeBtn.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 100).toFixed(2) + '%');
        typeBtn.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 100).toFixed(2) + '%');
      }
    }
  }

  document.addEventListener('pointermove', function (e) {
    if (isReducedMotion) return;
    lastPtrEvent = e;
    if (!spotlightRaf) {
      spotlightRaf = requestAnimationFrame(applySpotlight);
    }
  }, { passive: true });

  /* Clean ripple on button.act and .type ONLY (never touches .swatch or tooltip buttons) */
  document.addEventListener('pointerdown', function (e) {
    if (isReducedMotion || e.button !== 0) return;
    const btn = e.target && e.target.closest ? e.target.closest('button.act, .type') : null;
    if (!btn || btn.disabled) return;

    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.0;
    const rip = document.createElement('span');
    rip.className = 'ripple';
    rip.setAttribute('aria-hidden', 'true');
    rip.style.width = size + 'px';
    rip.style.height = size + 'px';
    rip.style.left = (e.clientX - r.left) + 'px';
    rip.style.top = (e.clientY - r.top) + 'px';

    if (getComputedStyle(btn).position === 'static') {
      btn.style.position = 'relative';
    }
    btn.style.overflow = 'hidden';
    btn.appendChild(rip);

    let removed = false;
    function cleanup() {
      if (removed) return;
      removed = true;
      if (rip.parentNode) rip.parentNode.removeChild(rip);
    }
    rip.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 750);
  }, { passive: true });
})();
