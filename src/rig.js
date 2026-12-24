/* Skeleton-animated vector fighters. All coordinates are relative to the point between the feet, facing right. */
const OUT = '#0b0914';

const P = (o) => Object.assign({ h: [0, -96], lean: 0.12, head: 0, fh: [50, -160], bh: [24, -148], ff: [38, 0], bf: [-38, 0], wa: -1.25, rot: 0, kick: 0, face: 'angry' }, o);

const POSES = {
  idle: P({}),
  crouch: P({ h: [-2, -56], lean: 0.34, fh: [50, -108], bh: [24, -100], ff: [48, 0], bf: [-46, 0], wa: -1.0 }),
  jumpUp: P({ h: [0, -108], lean: 0.1, fh: [46, -186], bh: [-6, -168], ff: [30, -52], bf: [-28, -28], wa: -1.4 }),
  jumpDown: P({ h: [0, -100], lean: 0.18, fh: [54, -156], bh: [-22, -160], ff: [34, -26], bf: [-26, -16], wa: -0.9 }),
  block: P({ h: [-8, -92], lean: -0.06, head: 0.16, fh: [42, -186], bh: [36, -154], ff: [34, 0], bf: [-42, 0], wa: -1.55 }),
  cblock: P({ h: [-8, -54], lean: 0.2, head: 0.12, fh: [42, -132], bh: [36, -102], ff: [44, 0], bf: [-46, 0], wa: -1.55 }),
  hit: P({ h: [-18, -92], lean: -0.42, head: -0.42, fh: [22, -128], bh: [-52, -142], ff: [30, 0], bf: [-44, 0], wa: 0.6, face: 'hurt' }),
  chit: P({ h: [-14, -56], lean: -0.1, head: -0.35, fh: [24, -82], bh: [-42, -86], ff: [44, 0], bf: [-46, 0], wa: 0.6, face: 'hurt' }),
  air: P({ h: [-6, -92], lean: -0.95, head: -0.3, fh: [26, -168], bh: [-84, -150], ff: [52, -78], bf: [30, -40], wa: 0.2, face: 'hurt' }),
  down: P({ h: [8, -17], lean: -1.55, head: 0.15, fh: [-52, -8], bh: [-96, -8], ff: [98, -7], bf: [88, -12], wa: 0.05, face: 'ko' }),
  rise: P({ h: [-6, -48], lean: 0.6, fh: [52, -30], bh: [-26, -60], ff: [42, 0], bf: [-42, 0], wa: -0.6 }),
  win: P({ h: [0, -100], lean: -0.06, head: -0.12, fh: [70, -256], bh: [-30, -118], ff: [32, 0], bf: [-32, 0], wa: -1.57, face: 'happy' }),
  lose: P({ h: [-6, -52], lean: 0.56, head: 0.4, fh: [36, -24], bh: [16, -42], ff: [42, 0], bf: [-48, -4], wa: 0.1, face: 'ko' }),
  intro: P({ h: [0, -98], lean: 0.02, fh: [34, -138], bh: [14, -136], ff: [24, 0], bf: [-24, 0], wa: -1.57 }),

  lpW: P({ h: [2, -96], lean: 0.1, fh: [30, -162], bh: [24, -150] }),
  lpS: P({ h: [10, -94], lean: 0.24, fh: [116, -168], bh: [16, -146], ff: [46, 0], wa: -0.06 }),
  lkW: P({ h: [-4, -100], lean: -0.05, ff: [28, -56] }),
  lkS: P({ h: [2, -100], lean: -0.22, fh: [30, -162], bh: [-18, -150], ff: [128, -100], bf: [-20, 0], wa: -1.7 }),
  hpW: P({ h: [-16, -94], lean: -0.14, fh: [-30, -184], bh: [-44, -146], ff: [38, 0], wa: -2.6 }),
  hpS: P({ h: [28, -88], lean: 0.46, fh: [128, -150], bh: [92, -144], ff: [68, 0], bf: [-44, 0], wa: 0.12 }),
  hkW: P({ h: [-6, -102], lean: -0.1, bf: [-20, -66], fh: [46, -166], bh: [-20, -160] }),
  hkS: P({ h: [8, -104], lean: -0.56, head: 0.25, fh: [6, -150], bh: [-62, -148], ff: [-8, 0], bf: [140, -168], wa: -2.3, kick: 1 }),
  clpW: P({ h: [-2, -56], lean: 0.3, fh: [24, -104], bh: [20, -96], ff: [48, 0], bf: [-46, 0] }),
  clpS: P({ h: [8, -56], lean: 0.42, fh: [108, -104], bh: [18, -96], ff: [50, 0], bf: [-46, 0], wa: -0.04 }),
  clkW: P({ h: [-4, -54], lean: 0.26, fh: [40, -106], bh: [10, -96], ff: [30, -12], bf: [-46, 0] }),
  clkS: P({ h: [0, -50], lean: 0.12, fh: [34, -100], bh: [-30, -92], ff: [122, -14], bf: [-40, 0], wa: -1.4 }),
  chpW: P({ h: [0, -50], lean: 0.56, fh: [18, -62], bh: [30, -86], ff: [46, 0], bf: [-42, 0], wa: 0.7 }),
  chpS: P({ h: [8, -110], lean: -0.1, head: -0.2, fh: [66, -262], bh: [8, -130], ff: [34, 0], bf: [-34, 0], wa: -1.35 }),
  chkW: P({ h: [-10, -52], lean: 0.1, fh: [30, -90], bh: [-34, -60], bf: [-46, 0], ff: [10, -8] }),
  chkS: P({ h: [6, -40], lean: -0.42, head: 0.3, fh: [10, -84], bh: [-70, -16], ff: [146, -10], bf: [-30, 0], wa: -2.2 }),
  jlpS: P({ h: [0, -100], lean: 0.38, fh: [96, -108], bh: [-8, -148], ff: [32, -42], bf: [-28, -22], wa: 0.55 }),
  jlkS: P({ h: [0, -108], lean: -0.14, fh: [34, -172], bh: [-34, -166], ff: [118, -56], bf: [-18, -46], wa: -1.8 }),
  jhpW: P({ h: [0, -104], lean: -0.2, fh: [-12, -236], bh: [-26, -222], ff: [28, -40], bf: [-30, -30], wa: -2.4 }),
  jhpS: P({ h: [4, -98], lean: 0.5, fh: [108, -96], bh: [80, -100], ff: [24, -36], bf: [-34, -28], wa: 0.75 }),
  jhkS: P({ h: [-2, -108], lean: -0.5, head: 0.3, fh: [2, -170], bh: [-60, -156], ff: [124, -30], bf: [-6, -70], wa: -2.3 }),

  throwGrab: P({ h: [16, -94], lean: 0.3, fh: [96, -148], bh: [80, -130], ff: [52, 0], bf: [-40, 0], wa: -1.4 }),
  throwToss: P({ h: [-8, -94], lean: -0.3, fh: [-44, -228], bh: [-66, -190], ff: [40, 0], bf: [-46, 0], wa: -2.4 }),

  castW: P({ h: [-14, -90], lean: -0.04, fh: [-26, -124], bh: [-34, -118], ff: [44, 0], bf: [-46, 0], wa: -2.9 }),
  castS: P({ h: [18, -88], lean: 0.34, fh: [112, -146], bh: [96, -132], ff: [62, 0], bf: [-46, 0], wa: -0.1 }),
  riseW: P({ h: [0, -54], lean: 0.44, fh: [22, -70], bh: [-20, -70], ff: [42, 0], bf: [-42, 0], wa: 0.9 }),
  riseS: P({ h: [6, -112], lean: -0.14, head: -0.3, fh: [54, -270], bh: [-36, -128], ff: [44, -62], bf: [-18, -4], wa: -1.45 }),
  rushW: P({ h: [-18, -72], lean: 0.5, fh: [-20, -110], bh: [-36, -100], ff: [42, 0], bf: [-56, 0], wa: -2.8 }),
  rushS: P({ h: [22, -76], lean: 0.82, head: -0.5, fh: [120, -124], bh: [-26, -112], ff: [64, -10], bf: [-66, -18], wa: 0.05 }),
  slideS: P({ h: [0, -34], lean: -0.95, head: 0.7, fh: [-22, -44], bh: [-92, -20], ff: [116, -8], bf: [62, -4], wa: -2.6 }),
  stompW: P({ h: [0, -108], lean: -0.14, fh: [20, -250], bh: [-24, -240], ff: [44, -74], bf: [-30, 0], wa: -1.9 }),
  stompS: P({ h: [6, -62], lean: 0.52, fh: [84, -26], bh: [58, -30], ff: [56, 0], bf: [-52, 0], wa: 0.6 }),
  leapS: P({ h: [0, -92], lean: 0.2, fh: [24, -200], bh: [-44, -188], ff: [56, -6], bf: [8, -24], wa: -2.0 }),
  reachS: P({ h: [8, -90], lean: 0.3, head: -0.12, fh: [32, -128], bh: [-34, -122], ff: [52, 0], bf: [-46, 0], wa: -2.0 }),
  superW: P({ h: [0, -72], lean: 0.2, head: 0.1, fh: [58, -96], bh: [-58, -96], ff: [52, 0], bf: [-52, 0], wa: -1.57 })
};

const lerp = (a, b, k) => a + (b - a) * k;
function mix(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const v = (p, q) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
  return { h: v(a.h, b.h), lean: lerp(a.lean, b.lean, k), head: lerp(a.head, b.head, k), fh: v(a.fh, b.fh), bh: v(a.bh, b.bh), ff: v(a.ff, b.ff), bf: v(a.bf, b.bf), wa: lerp(a.wa, b.wa, k), rot: lerp(a.rot, b.rot, k), kick: k > 0.5 ? b.kick : a.kick, face: k > 0.4 ? b.face : a.face };
}
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const copyPose = (p) => Object.assign({}, p);

function attackPose(f, time) {
  const m = f.move, t = f.t;
  let base = m.crouch ? POSES.crouch : m.air ? (f.vy < 0 ? POSES.jumpUp : POSES.jumpDown) : POSES.idle;
  let w, s;
  switch (m.type) {
    case 'projectile': w = POSES.castW; s = POSES.castS; break;
    case 'beamSuper': w = POSES.superW; s = POSES.castS; break;
    case 'rising': w = POSES.riseW; s = POSES.riseS; break;
    case 'rush': w = POSES.rushW; s = POSES.rushS; break;
    case 'slide': w = POSES.rushW; s = POSES.slideS; break;
    case 'reach': w = POSES.castW; s = POSES.reachS; break;
    case 'quake': w = POSES.stompW; s = POSES.stompS; break;
    case 'leap': w = POSES.riseW; s = POSES.leapS; break;
    case 'rushSuper': w = POSES.superW; s = POSES.rushS; break;
    default:
      w = POSES[m.key + 'W'] || base;
      s = POSES[m.key + 'S'] || base;
  }
  if (t < m.startup) {
    const k = t / m.startup;
    return k < 0.6 ? mix(base, w, ease(k / 0.6)) : mix(w, s, ease((k - 0.6) / 0.4));
  }
  if (m.air) return s;
  if (m.type === 'rushSuper' && t < m.startup + m.active) {
    const cycle = [POSES.rushS, POSES.hpS, POSES.hkS, POSES.lpS, POSES.chpS, POSES.jlkS];
    return f.contact ? cycle[Math.floor(t / 5) % cycle.length] : s;
  }
  if (m.type === 'leap') {
    if (t < m.startup + 10) return mix(s, POSES.jumpUp, 0.7);
    return s;
  }
  const r = t - m.startup - m.active;
  if (r < 0) return s;
  return mix(s, m.crouch ? POSES.crouch : POSES.idle, ease(r / m.recovery));
}

/* f is the live fighter; time is a frame counter used for idle motion. */
function poseFor(f, time) {
  const t = f.t;
  switch (f.state) {
    case 'idle': {
      const b = Math.sin(time * 0.085 + f.side * 2);
      const p = copyPose(POSES.idle);
      p.h = [0, -96 + b * 2.4];
      p.fh = [50, -160 + b * 3.5];
      p.bh = [24, -148 + b * 2.5];
      p.wa = -1.25 + b * 0.04;
      return p;
    }
    case 'walk': {
      const dir = (f.vx * f.facing) >= 0 ? 1 : -1;
      const c = time * 0.2 * dir;
      const p = copyPose(POSES.idle);
      p.ff = [20 + Math.cos(c) * 34, -Math.max(0, Math.sin(c)) * 20];
      p.bf = [-20 - Math.cos(c) * 34, -Math.max(0, -Math.sin(c)) * 20];
      p.h = [0, -97 + Math.abs(Math.sin(c)) * 4];
      p.lean = dir > 0 ? 0.18 : 0.02;
      p.fh = [50, -160 + Math.sin(c * 2) * 3];
      return p;
    }
    case 'crouch': return POSES.crouch;
    case 'block': return POSES.block;
    case 'prejump': return mix(POSES.idle, POSES.crouch, 0.65);
    case 'land': return mix(POSES.crouch, POSES.idle, ease(t / Math.max(4, f.landRec)));
    case 'jump': return mix(POSES.jumpUp, POSES.jumpDown, ease((f.vy + 8) / 16));
    case 'attack': return f.move ? attackPose(f, time) : POSES.idle;
    case 'blockstun': return f.blockLow ? POSES.cblock : POSES.block;
    case 'hit': return mix(f.blockLow ? POSES.chit : POSES.hit, f.blockLow ? POSES.crouch : POSES.idle, ease(1 - f.stun / 12));
    case 'airhit': return POSES.air;
    case 'thrown': return POSES.air;
    case 'down': return t < 6 ? mix(POSES.air, POSES.down, t / 6) : POSES.down;
    case 'getup': return t < 10 ? mix(POSES.down, POSES.rise, ease(t / 10)) : mix(POSES.rise, POSES.idle, ease((t - 10) / 10));
    case 'throw': return f.t < 14 ? mix(POSES.idle, POSES.throwGrab, ease(f.t / 5)) : mix(POSES.throwGrab, POSES.throwToss, ease((f.t - 14) / 10));
    case 'win': {
      const p = copyPose(mix(POSES.idle, POSES.win, ease(t / 18)));
      p.h = [p.h[0], p.h[1] + Math.sin(t * 0.1) * 3];
      return p;
    }
    case 'lose': return mix(POSES.idle, POSES.lose, ease(t / 22));
    case 'intro': return mix(POSES.win, POSES.intro, ease((t - 20) / 30));
  }
  return POSES.idle;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}

function capsule(c, x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 0.01) {
    c.moveTo(x1 + r1, y1);
    c.arc(x1, y1, Math.max(r1, r2), 0, Math.PI * 2);
    return;
  }
  const a = Math.atan2(dy, dx), o = Math.acos((r1 - r2) / d);
  c.moveTo(x1 + Math.cos(a + o) * r1, y1 + Math.sin(a + o) * r1);
  c.arc(x1, y1, r1, a + o, a - o + Math.PI * 2);
  c.arc(x2, y2, r2, a - o, a + o);
  c.closePath();
}

/* Draws connected capsules with one shared outline, a top highlight and a soft under-shadow. */
function limb(c, segs, color) {
  c.lineJoin = 'round';
  c.lineWidth = 5;
  c.strokeStyle = OUT;
  c.beginPath();
  for (const s of segs) capsule(c, s[0], s[1], s[2], s[3], s[4], s[5]);
  c.stroke();
  c.fillStyle = color;
  for (const s of segs) {
    c.beginPath();
    capsule(c, s[0], s[1], s[2], s[3], s[4], s[5]);
    c.fill();
  }
  c.lineCap = 'round';
  for (const s of segs) {
    let nx = -(s[4] - s[1]), ny = s[3] - s[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    for (const [k, col, w] of [[0.48, 'rgba(255,255,255,0.22)', 0.34], [-0.5, 'rgba(0,0,0,0.24)', 0.5]]) {
      c.strokeStyle = col;
      c.lineWidth = Math.max(2, Math.min(s[2], s[5]) * w);
      c.beginPath();
      c.moveTo(s[0] + nx * s[2] * k, s[1] + ny * s[2] * k);
      c.lineTo(s[3] + nx * s[5] * k, s[4] + ny * s[5] * k);
      c.stroke();
    }
  }
}

function shape(c, pts, fill, lw) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.lineJoin = 'round';
  if (lw !== 0) { c.lineWidth = lw || 4.5; c.strokeStyle = OUT; c.stroke(); }
  c.fillStyle = fill;
  c.fill();
}
function ell(c, x, y, rx, ry, rot, fill, lw) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  if (lw !== 0) { c.lineWidth = lw || 4.5; c.strokeStyle = OUT; c.stroke(); }
  c.fillStyle = fill;
  c.fill();
}

function ik(rx, ry, tx, ty, l1, l2, bend) {
  let dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.5, min = Math.abs(l1 - l2) + 0.5;
  const a = Math.atan2(dy, dx);
  const cd = Math.max(min, Math.min(max, d));
  // Stretch slightly for long punches and kicks so the hand reaches its pose.
  const stretch = d > max ? Math.min(1.28, d / max) : 1;
  const a1 = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + cd * cd - l2 * l2) / (2 * l1 * cd))));
  const jx = rx + Math.cos(a + bend * a1) * l1 * stretch, jy = ry + Math.sin(a + bend * a1) * l1 * stretch;
  return [jx, jy, rx + Math.cos(a) * cd * stretch, ry + Math.sin(a) * cd * stretch];
}

function eye(c, x, y, face, iris, size) {
  const s = size || 1;
  c.lineCap = 'round';
  if (face === 'hurt' || face === 'ko') {
    c.strokeStyle = OUT; c.lineWidth = 3.2;
    c.beginPath();
    if (face === 'ko') { c.moveTo(x - 5 * s, y - 5 * s); c.lineTo(x + 5 * s, y + 4 * s); c.moveTo(x + 5 * s, y - 5 * s); c.lineTo(x - 5 * s, y + 4 * s); }
    else { c.moveTo(x - 5 * s, y - 5 * s); c.lineTo(x + 3 * s, y); c.lineTo(x - 5 * s, y + 4 * s); }
    c.stroke();
    return;
  }
  if (face === 'happy') {
    c.strokeStyle = OUT; c.lineWidth = 3.4;
    c.beginPath(); c.arc(x, y + 2, 5.5 * s, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    return;
  }
  ell(c, x, y, 6.6 * s, 5.2 * s, 0, '#ffffff', 2.4);
  ell(c, x + 1.8 * s, y + 0.4, 3.1 * s, 3.8 * s, 0, iris, 0);
  ell(c, x + 2.4 * s, y + 0.4, 1.5 * s, 2.3 * s, 0, '#0b0914', 0);
  ell(c, x + 0.6 * s, y - 1.6, 1.3, 1.3, 0, '#ffffff', 0);
  c.strokeStyle = OUT; c.lineWidth = 3.6;
  c.beginPath(); c.moveTo(x - 8 * s, y - 8 * s); c.lineTo(x + 8 * s, y - 3.4 * s); c.stroke();
}

function mouth(c, x, y, face) {
  c.strokeStyle = OUT; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath();
  if (face === 'happy') c.arc(x - 3, y - 4, 7, 0.2, 2.2);
  else if (face === 'hurt' || face === 'ko') { c.ellipse(x - 2, y + 1, 4, 3.4, 0, 0, Math.PI * 2); c.fillStyle = '#3a0d18'; c.fill(); }
  else { c.moveTo(x - 9, y + 1); c.quadraticCurveTo(x - 2, y - 2, x + 3, y); }
  c.stroke();
}

function ribbon(c, x, y, color, time, wind, len) {
  for (let i = 0; i < 2; i++) {
    const w = Math.sin(time * 0.17 + i * 1.7) * 7;
    const ex = x - len + i * 10 - Math.abs(wind) * 2, ey = y + 10 + i * 15 + w - Math.min(20, Math.abs(wind) * 3);
    c.beginPath();
    c.moveTo(x, y - 4);
    c.quadraticCurveTo(x - len * 0.5, y - 8 + i * 8 - w, ex, ey);
    c.lineTo(ex + 7, ey + 9);
    c.quadraticCurveTo(x - len * 0.45, y + 8 + i * 8 - w, x, y + 5);
    c.closePath();
    c.lineWidth = 3.4; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = i ? shade(color, -0.22) : color;
    c.fill();
  }
}

const HEADS = {
  panda(c, col, face, time) {
    for (const [x, y, k] of [[-18, -22, 0], [13, -25, 1]]) {
      ell(c, x, y, 13, 14, k ? 0.35 : -0.35, col.light);
      ell(c, x + 1, y + 2, 7, 8, 0, col.dark, 0);
    }
    ell(c, 0, 0, 30, 27, 0, col.skin);
    ell(c, 6, 13, 21, 13, -0.08, col.light, 0);
    ell(c, -13, 8, 10, 11, 0, col.light, 0);
    ell(c, 9, -16, 7, 4, -0.2, col.light, 0);
    c.strokeStyle = col.dark; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(10, 0); c.quadraticCurveTo(10, 10, 4, 17); c.stroke();
    ell(c, 24, 7, 5.5, 4, 0.2, OUT, 0);
    mouth(c, 22, 17, face);
  },
  axolotl(c, col, face, time) {
    for (let i = 0; i < 3; i++) {
      const a = -2.55 + i * 0.58 + Math.sin(time * 0.09 + i) * 0.08;
      const x = -22 + Math.cos(a) * 26, y = -4 + Math.sin(a) * 26;
      limb(c, [[-18, -6 + i * 5, 6, x, y, 4]], shade(col.skin, -0.28));
      for (let j = 0.35; j < 1.05; j += 0.32) {
        const bx = -18 + (x + 18) * j, by = -6 + i * 5 + (y + 6 - i * 5) * j;
        ell(c, bx - 3, by - 5, 4, 4, 0, col.accent, 2);
      }
    }
    ell(c, 2, 2, 33, 25, 0, col.skin);
    ell(c, 9, 13, 23, 11, 0, col.light, 0);
    ell(c, -6, -13, 9, 5, -0.3, shade(col.skin, 0.25), 0);
    mouth(c, 28, 13, face);
    ell(c, 30, 3, 2, 2, 0, col.dark, 0);
    ell(c, -1, 9, 6, 3.5, 0, 'rgba(230,50,120,0.45)', 0);
  },
  rhino(c, col, face) {
    shape(c, [-22, -16, -26, -42, -8, -26], col.skin);
    shape(c, [-3, -24, 1, -44, 11, -24], shade(col.skin, -0.15));
    ell(c, -3, -2, 29, 27, 0, col.skin);
    limb(c, [[0, 4, 21, 32, 10, 16]], col.skin);
    ell(c, 12, 20, 22, 10, 0.08, col.light, 0);
    shape(c, [28, -2, 48, -34, 46, 6], col.light);
    shape(c, [17, -6, 24, -20, 28, -2], col.light, 3.5);
    ell(c, 41, 10, 3, 2.4, 0, col.dark, 0);
    mouth(c, 36, 20, face);
    c.strokeStyle = col.dark; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-19, 8); c.quadraticCurveTo(-12, 13, -5, 9); c.stroke();
    ell(c, -17, 14, 4.5, 4.5, 0, 'rgba(0,0,0,0)', 0);
    c.strokeStyle = col.accent; c.lineWidth = 3;
    c.beginPath(); c.arc(-18, 15, 5, 0, Math.PI * 1.7); c.stroke();
  },
  raven(c, col, face, time) {
    const sway = Math.sin(time * 0.12) * 2;
    shape(c, [-8, -22, -48, -34 + sway, -22, -12], col.skin);
    shape(c, [-16, -14, -52, -12 + sway, -24, 2], shade(col.skin, -0.2));
    shape(c, [-2, -24, -26, -46 + sway, -18, -18], col.cloth);
    ell(c, 0, -1, 27, 26, 0, col.skin);
    ell(c, -6, -14, 12, 7, -0.4, shade(col.skin, 0.16), 0);
    const open = face === 'hurt' || face === 'ko' || face === 'happy' ? 6 : 0;
    shape(c, [17, -6, 56, 10, 19, 9], col.light);
    shape(c, [18, 9, 46, 13 + open, 16, 17 + open * 0.5], shade(col.light, -0.25));
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(24, -1); c.lineTo(44, 8); c.stroke();
  },
  frog(c, col, face, time) {
    const puff = Math.max(0, Math.sin(time * 0.07)) * 2.5;
    ell(c, -10, -20, 14, 15, 0, col.skin);
    ell(c, 2, 2, 33, 24, 0, col.skin);
    ell(c, 9, 14, 23 + puff, 11 + puff, 0, col.light, 0);
    ell(c, 14, -20, 14, 15, 0, col.skin);
    c.strokeStyle = OUT; c.lineWidth = 2.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-12, 9); c.quadraticCurveTo(10, face === 'happy' ? 24 : 15, 34, face === 'hurt' || face === 'ko' ? 14 : 5); c.stroke();
    ell(c, 31, -2, 1.8, 1.8, 0, col.dark, 0);
    ell(c, -18, 2, 5, 4, 0, col.dark, 0);
  },
  lynx(c, col, face) {
    for (const [x, s] of [[-19, -1], [10, 1]]) {
      shape(c, [x - 11, -16, x + s * 5, -50, x + 12, -18], col.skin);
      shape(c, [x - 4, -22, x + s * 3, -39, x + 6, -23], col.dark, 0);
      shape(c, [x + s * 2 - 2, -48, x + s * 10, -62, x + s * 7 + 2, -46], OUT, 0);
    }
    shape(c, [-24, 0, -40, 20, -20, 16, -28, 30, -6, 22], col.light);
    ell(c, 0, 0, 29, 26, 0, col.skin);
    ell(c, 11, 13, 19, 12, -0.08, col.light, 0);
    ell(c, 26, 7, 4.6, 3.6, 0.2, '#7a3040', 0);
    mouth(c, 22, 17, face);
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(19, 11); c.lineTo(45, 7); c.moveTo(19, 14); c.lineTo(44, 17);
    c.stroke();
    for (const [x, y] of [[-10, -17], [-2, -20], [6, -19]]) ell(c, x, y, 2.4, 3.6, 0.3, col.dark, 0);
  },
  wolf(c, col, face) {
    shape(c, [-24, -12, -22, -50, -4, -24], col.skin);
    shape(c, [0, -24, 12, -52, 18, -20], col.skin);
    shape(c, [-19, -24, -19, -40, -9, -26], col.dark, 0);
    shape(c, [-22, 2, -40, 18, -20, 16, -26, 32, -2, 22], col.light);
    ell(c, -2, 0, 29, 26, 0, col.skin);
    limb(c, [[2, 5, 17, 36, 12, 10]], col.skin);
    ell(c, 14, 18, 24, 9, 0.12, col.light, 0);
    ell(c, 45, 9, 6, 5, 0.15, OUT, 0);
    mouth(c, 36, 19, face);
    shape(c, [26, 17, 29, 24, 32, 18], '#ffffff', 1.6);
    c.strokeStyle = '#e8a0a0'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(2, -20); c.lineTo(17, 8); c.stroke();
    shape(c, [-6, -26, -16, -58, 2, -36, 10, -64, 10, -34, 26, -52, 16, -24], col.accent);
  }
};

/* Where the eye and ninja mask sit for each species: [eyeX, eyeY, iris, maskWidth, size] */
const FACE = {
  panda: [9, -5, '#7a3b12', 30, 1], axolotl: [13, -7, '#2a1b52', 32, 1.15], rhino: [10, -7, '#7c4a12', 30, 0.85],
  raven: [9, -5, '#e0384a', 27, 1], frog: [16, -22, '#c98a12', 26, 1.2], lynx: [9, -6, '#1f9a62', 29, 1], wolf: [10, -5, '#ff2d4a', 29, 0.95]
};

function drawHead(c, def, x, y, ang, face, time, wind) {
  const col = def.c, f = FACE[def.head];
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const bandY = f[1];
  if (def.head !== 'wolf') ribbon(c, -25, bandY, col.accent, time, wind, 44);
  HEADS[def.head](c, col, face, time);
  if (def.head !== 'wolf') {
    const h = def.head === 'frog' ? 8 : 8.5;
    if (def.head === 'frog') {
      shape(c, [-25, -23, 28, -30, 31, -14, -24, -9], col.accent, 3.4);
    } else {
      shape(c, [-29, bandY - h + 1, f[3] - 2, bandY - h - 1, f[3], bandY + h - 2, -29, bandY + h], col.accent, 3.4);
    }
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fillRect(-25, bandY - h + 2, f[3] + 16, 2.6);
  }
  eye(c, f[0], f[1], face, f[2], f[4]);
  if (def.head === 'wolf' && face === 'angry') {
    c.globalCompositeOperation = 'lighter';
    ell(c, f[0] + 2, f[1], 9, 6, 0, 'rgba(255,40,70,0.35)', 0);
    c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}

function drawTail(c, def, hx, hy, time, wind) {
  const col = def.c, w = Math.sin(time * 0.08) * 8;
  const bx = hx - 14, by = hy + 2;
  if (def.tail === 'ring') {
    const pts = [[bx, by, 12], [bx - 30, by + 6 + w * 0.3, 17], [bx - 56, by - 6 + w * 0.7, 18], [bx - 74, by - 30 + w, 12]];
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]]);
    limb(c, segs, col.skin);
    c.strokeStyle = col.light; c.lineWidth = 6; c.lineCap = 'butt';
    for (let i = 1; i < 3; i++) {
      const [x, y, r] = pts[i];
      c.beginPath(); c.moveTo(x - 4, y - r + 2); c.lineTo(x + 4, y + r - 2); c.stroke();
    }
  } else if (def.tail === 'fin') {
    shape(c, [bx + 4, by - 10, bx - 40, by - 24 + w, bx - 80, by - 2 + w, bx - 44, by + 22 + w * 0.6, bx, by + 10], shade(col.skin, -0.12));
    shape(c, [bx - 8, by - 2, bx - 64, by - 2 + w, bx - 10, by + 6], col.accent, 0);
  } else if (def.tail === 'feathers') {
    for (let i = 0; i < 4; i++) {
      const a = 2.55 - i * 0.2 + w * 0.004 * (i + 1);
      shape(c, [bx, by - 6, bx + Math.cos(a - 0.12) * 66, by + Math.sin(a - 0.12) * 66, bx + Math.cos(a) * 84, by + Math.sin(a) * 84, bx, by + 8], i % 2 ? col.skin : col.cloth, 3.6);
    }
  } else if (def.tail === 'short') {
    limb(c, [[bx, by, 9, bx - 30, by - 12 + w, 8]], col.skin);
    ell(c, bx - 32, by - 13 + w, 8, 8, 0, OUT, 0);
  } else if (def.tail === 'bushy') {
    limb(c, [[bx, by, 11, bx - 38, by - 4 + w * 0.5, 22], [bx - 38, by - 4 + w * 0.5, 22, bx - 84, by - 26 + w, 5]], col.skin);
    ell(c, bx - 74, by - 21 + w, 9, 7, -0.5, col.light, 0);
  }
}

/* Draws a weapon in the given hand; returns the striking tip for motion trails. */
function drawWeapon(c, def, hand, ang, front, time, attacking) {
  const col = def.c, x = hand[0], y = hand[1], dx = Math.cos(ang), dy = Math.sin(ang);
  const metal = '#d9deea';
  switch (def.weapon) {
    case 'staff': {
      if (!front) return null;
      const a = [x - dx * 82, y - dy * 82], b = [x + dx * 96, y + dy * 96];
      limb(c, [[a[0], a[1], 4.6, b[0], b[1], 4.6]], '#9a6335');
      for (const e of [a, b]) limb(c, [[e[0], e[1], 6, e[0] + (e === a ? dx : -dx) * 14, e[1] + (e === a ? dy : -dy) * 14, 6]], '#e8b84a');
      return b;
    }
    case 'fans': {
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 46, -0.85, 0.85); c.closePath();
      c.lineWidth = 4.5; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke();
      c.fillStyle = front ? col.accent : shade(col.accent, -0.3); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2;
      for (let a = -0.66; a <= 0.67; a += 0.33) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); c.stroke(); }
      c.strokeStyle = col.light; c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, 40, -0.8, 0.8); c.stroke();
      c.restore();
      return [x + dx * 46, y + dy * 46];
    }
    case 'gauntlets': {
      const k = front ? 0 : -0.25;
      ell(c, x + 2, y, 21, 19, 0, shade('#8f96a8', k));
      ell(c, x - 8, y - 2, 9, 19, 0, shade(col.accent, k));
      ell(c, x + 8, y - 8, 8, 5, -0.4, 'rgba(255,255,255,0.45)', 0);
      for (let i = -1; i <= 1; i++) ell(c, x + 20, y + i * 9, 4, 4, 0, shade(col.accent, k), 2.4);
      return front ? [x + 22, y] : null;
    }
    case 'kama': {
      if (!front) return null;
      const tx = x + dx * 62, ty = y + dy * 62;
      limb(c, [[x - dx * 18, y - dy * 18, 4, tx, ty, 4]], '#5a3a2a');
      const px = -dy, py = dx;
      c.beginPath();
      c.moveTo(tx - dx * 8, ty - dy * 8);
      c.quadraticCurveTo(tx + px * 30 + dx * 14, ty + py * 30 + dy * 14, tx + px * 52 - dx * 22, ty + py * 52 - dy * 22);
      c.quadraticCurveTo(tx + px * 22 - dx * 2, ty + py * 22 - dy * 2, tx - dx * 20, ty - dy * 20);
      c.closePath();
      c.lineWidth = 4.5; c.strokeStyle = OUT; c.stroke(); c.fillStyle = metal; c.fill();
      return [tx + px * 40, ty + py * 40];
    }
    case 'nunchaku': {
      if (!front) return null;
      const ex = x + dx * 36, ey = y + dy * 36;
      const sw = attacking ? ang + Math.sin(time * 0.9) * 0.35 : ang + 2.1 + Math.sin(time * 0.1) * 0.25;
      const sx = ex + Math.cos(sw) * 22, sy = ey + Math.sin(sw) * 22;
      limb(c, [[x - dx * 10, y - dy * 10, 5, ex, ey, 5]], col.accent);
      c.strokeStyle = OUT; c.lineWidth = 4; c.beginPath(); c.moveTo(ex, ey); c.lineTo(sx, sy); c.stroke();
      c.strokeStyle = metal; c.lineWidth = 1.8; c.setLineDash([4, 3]); c.stroke(); c.setLineDash([]);
      const tip = [sx + Math.cos(sw) * 44, sy + Math.sin(sw) * 44];
      limb(c, [[sx, sy, 5, tip[0], tip[1], 5]], col.accent);
      return tip;
    }
    case 'claws': {
      for (let i = -1; i <= 1; i++) {
        const px = -dy * i * 8, py = dx * i * 8;
        shape(c, [x + px - dy * 3, y + py + dx * 3, x + px + dx * 40 - dy * 4 * i, y + py + dy * 40 + dx * 4 * i, x + px + dy * 3, y + py - dx * 3], front ? metal : '#9aa0b0', 3);
      }
      return front ? [x + dx * 40, y + dy * 40] : null;
    }
    case 'katana': {
      if (!front) return null;
      const tip = [x + dx * 128, y + dy * 128], px = -dy, py = dx;
      shape(c, [x + dx * 16 + px * 5, y + dy * 16 + py * 5, tip[0], tip[1], x + dx * 110 - px * 6, y + dy * 110 - py * 6, x + dx * 16 - px * 4, y + dy * 16 - py * 4], metal, 3.6);
      c.strokeStyle = col.accent; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(x + dx * 20 - px * 2, y + dy * 20 - py * 2); c.lineTo(x + dx * 108 - px * 3, y + dy * 108 - py * 3); c.stroke();
      limb(c, [[x - dx * 20, y - dy * 20, 4.5, x + dx * 12, y + dy * 12, 4.5]], col.accent);
      limb(c, [[x + dx * 14 + px * 11, y + dy * 14 + py * 11, 3.4, x + dx * 14 - px * 11, y + dy * 14 - py * 11, 3.4]], '#e8b84a');
      return tip;
    }
  }
  return null;
}

/* Draws one fighter at the current origin (between the feet), facing right. Returns the weapon tip. */
function drawRig(c, def, p, time, wind, alt) {
  const col = def.c, b = def.bulk;
  const cloth = alt ? shade(col.cloth, 0.28) : col.cloth;
  const cloth2 = alt ? shade(col.cloth2, 0.28) : col.cloth2;
  const skin = alt ? shade(col.skin, -0.14) : col.skin;
  const hx = p.h[0], hy = p.h[1];
  const T = 66, sin = Math.sin(p.lean), cos = Math.cos(p.lean);
  const sx = hx + sin * T, sy = hy - cos * T;
  const headAng = p.lean * 0.45 + p.head;
  const headX = sx + Math.sin(headAng) * 36 + 3, headY = sy - Math.cos(headAng) * 36;

  const arm = (shx, shy, target) => ik(shx, shy, target[0], target[1], 38, 38, 1);
  const leg = (rx, ry, target) => ik(rx, ry, target[0], target[1] - 9, 52, 54, -1);
  const bArm = arm(sx + 12 * b, sy + 6, p.bh), fArm = arm(sx - 12 * b, sy + 8, p.fh);
  const bLeg = leg(hx - 10 * b, hy, p.bf), fLeg = leg(hx + 10 * b, hy, p.ff);
  const attacking = p.fh[0] > 80 || p.ff[0] > 80;
  const handAng = (a) => Math.atan2(a[3] - a[1], a[2] - a[0]);

  const drawArm = (shx, shy, a, front) => {
    const k = front ? 0 : -0.26;
    limb(c, [[shx, shy, 12 * b, a[0], a[1], 9.5 * b], [a[0], a[1], 10 * b, a[2], a[3], 8 * b]], shade(skin, k));
    limb(c, [[shx, shy, 13.5 * b, shx + (a[0] - shx) * 0.45, shy + (a[1] - shy) * 0.45, 11 * b]], shade(cloth, k));
    const wx = a[0] + (a[2] - a[0]) * 0.45, wy = a[1] + (a[3] - a[1]) * 0.45;
    limb(c, [[wx, wy, 10.5 * b, a[0] + (a[2] - a[0]) * 0.9, a[1] + (a[3] - a[1]) * 0.9, 9 * b]], shade(col.accent, k - 0.12));
    let tip = null;
    const wang = def.weapon === 'claws' || def.weapon === 'gauntlets' ? handAng(a) : front ? p.wa : p.wa - 0.5;
    const drawsW = def.weapon === 'gauntlets' || def.weapon === 'claws' || def.weapon === 'fans' || front;
    if (def.weapon === 'staff' || def.weapon === 'kama' || def.weapon === 'katana' || def.weapon === 'nunchaku' || def.weapon === 'fans') {
      if (drawsW) tip = drawWeapon(c, def, [a[2], a[3]], wang, front, time, attacking);
      ell(c, a[2], a[3], 10 * b, 10 * b, 0, shade(skin, k));
    } else {
      ell(c, a[2], a[3], 11 * b, 11 * b, 0, shade(skin, k));
      tip = drawWeapon(c, def, [a[2], a[3]], wang, front, time, attacking);
    }
    return tip;
  };

  const drawLeg = (rx, ry, l, target, front) => {
    const k = front ? 0 : -0.3;
    limb(c, [[rx, ry, 17 * b, l[0], l[1], 13 * b], [l[0], l[1], 13 * b, l[2], l[3], 8.5 * b]], shade(cloth2, k));
    const mx = l[0] + (l[2] - l[0]) * 0.45, my = l[1] + (l[3] - l[1]) * 0.45;
    limb(c, [[mx, my, 11.5 * b, l[2], l[3], 9 * b]], shade(col.accent, k - 0.3));
    const raised = target[1] < -30;
    const fa = raised ? Math.atan2(l[3] - l[1], l[2] - l[0]) - Math.PI / 2 : 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    limb(c, [[l[2] - fx * 3, l[3] - fy * 3 + 1, 9.5 * b, l[2] + fx * 19, l[3] + fy * 19 + 3, 6.5 * b]], shade(skin, k));
  };

  if (def.tail !== 'none') drawTail(c, def, hx, hy, time, wind);
  if (!p.kick) drawLeg(hx - 10 * b, hy, bLeg, p.bf, false);
  drawArm(sx + 12 * b, sy + 6, bArm, false);

  // Torso
  const px = cos, py = sin; // across the body
  const wS = 27 * b, wH = 18 * b;
  c.beginPath();
  c.moveTo(sx - px * wS, sy - py * wS + 4);
  c.quadraticCurveTo(sx + sin * 18, sy - cos * 18, sx + px * wS, sy + py * wS + 4);
  c.quadraticCurveTo(sx + px * wS * 1.12 - sin * 30, sy + py * wS * 1.12 + cos * 30, hx + px * wH, hy + py * wH + 4);
  c.quadraticCurveTo(hx, hy + 18, hx - px * wH, hy - py * wH + 4);
  c.quadraticCurveTo(sx - px * wS * 1.05 - sin * 34, sy - py * wS * 1.05 + cos * 34, sx - px * wS, sy - py * wS + 4);
  c.closePath();
  c.lineWidth = 5.5; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke();
  c.fillStyle = cloth; c.fill();
  c.save();
  c.clip();
  // chest opening, side shadow and rim light
  const at = (u, v) => [hx + sin * T * u + px * v * b, hy - cos * T * u + py * v * b];
  shape(c, [...at(1.15, -4), ...at(1.15, 26), ...at(0.42, 14)], col.light, 0);
  c.fillStyle = 'rgba(0,0,0,0.26)';
  c.beginPath();
  const s1 = at(1.2, -34), s2 = at(1.2, -12), s3 = at(-0.3, -4), s4 = at(-0.3, -34);
  c.moveTo(s1[0], s1[1]); c.lineTo(s2[0], s2[1]); c.lineTo(s3[0], s3[1]); c.lineTo(s4[0], s4[1]); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 6;
  c.beginPath();
  const r1 = at(1.1, 27), r2 = at(0.2, 19);
  c.moveTo(r1[0], r1[1]); c.lineTo(r2[0], r2[1]); c.stroke();
  c.strokeStyle = col.accent; c.lineWidth = 5;
  c.beginPath();
  const l1 = at(1.14, -8), l2 = at(0.4, 15), l3 = at(1.12, 27);
  c.moveTo(l1[0], l1[1]); c.lineTo(l2[0], l2[1]); c.lineTo(l3[0], l3[1]); c.stroke();
  c.restore();
  // belt and knot
  limb(c, [[hx - px * (wH + 1), hy - py * wH - 5, 6.5, hx + px * (wH + 1), hy + py * wH - 5, 6.5]], col.accent);
  const sw = Math.sin(time * 0.13) * 5 - wind * 2;
  shape(c, [hx + 4, hy - 6, hx + 16 + sw, hy + 34, hx + 4 + sw, hy + 36, hx - 4, hy], col.accent, 3.4);
  ell(c, hx + 3, hy - 4, 7, 7, 0, shade(col.accent, -0.2), 3.4);

  drawLeg(hx + 10 * b, hy, fLeg, p.ff, true);
  if (p.kick) drawLeg(hx - 10 * b, hy, bLeg, p.bf, true);
  limb(c, [[sx + sin * 4, sy - cos * 4, 11 * b, headX - 4, headY + 14, 10 * b]], shade(skin, -0.1));
  drawHead(c, def, headX, headY, headAng, p.face, time, wind);
  const tip = drawArm(sx - 12 * b, sy + 8, fArm, true);
  return { tip, head: [headX, headY] };
}

/* Renders a head-and-shoulders portrait into a canvas. */
function makePortrait(def, size, alt) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(size * 0.6, size * 0.35, size * 0.05, size * 0.5, size * 0.5, size * 0.8);
  g.addColorStop(0, shade(def.c.fx, -0.2));
  g.addColorStop(0.55, def.c.cloth);
  g.addColorStop(1, '#0b0914');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  c.globalAlpha = 0.14;
  c.fillStyle = '#ffffff';
  for (let i = -2; i < 8; i++) {
    c.beginPath();
    c.moveTo(i * size * 0.18, size);
    c.lineTo(i * size * 0.18 + size * 0.06, size);
    c.lineTo(i * size * 0.18 + size * 0.56, 0);
    c.lineTo(i * size * 0.18 + size * 0.5, 0);
    c.fill();
  }
  c.globalAlpha = 1;
  const k = size / 128;
  c.save();
  c.translate(size * 0.47, size * 0.54);
  c.scale(k, k);
  c.translate(-13, 196);
  drawRig(c, def, P({ fh: [44, -128], bh: [20, -128], wa: -1.75, lean: 0.08 }), 30, 0, alt);
  c.restore();
  return cv;
}
