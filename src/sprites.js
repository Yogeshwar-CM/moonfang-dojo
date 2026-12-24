/* Painted sprite art: loading, lighting, and the animation that brings the poses to life. */
const OUT = '#0b0914';
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

// Pose numbers in every fighter's sheet.
const FR = { IDLE: 0, WALK1: 1, WALK2: 2, THRUST: 3, KICK: 4, SMASH: 5, CROUCH: 6, SWEEP: 7, JUMP: 8, AIRKICK: 9, UPPER: 10, BLOCK: 11, HIT: 12, DOWN: 13, DASH: 14, WIN: 15 };

const Assets = {
  atlas: {}, bg: {},
  load(base, onProgress) {
    const list = MF.FIGHTERS.map((f) => ['atlas', f.id, f.id + '.webp']).concat(MF.STAGES.map((s) => ['bg', s.id, 'bg-' + s.id + '.webp']));
    let done = 0;
    return Promise.all(list.map(([group, id, file]) => new Promise((resolve, reject) => {
      const attempt = (left) => {
        const img = new Image();
        img.onload = () => { this[group][id] = img; onProgress(++done / list.length); resolve(); };
        img.onerror = () => (left > 0 ? setTimeout(() => attempt(left - 1), 700) : reject(new Error(file)));
        img.src = base + file;
      };
      attempt(2);
    })));
  }
};

function makeCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  return cv;
}

function silhouette(img, color, k) {
  const cv = makeCanvas(img.width * k, img.height * k), c = cv.getContext('2d');
  c.drawImage(img, 0, 0, cv.width, cv.height);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

const LIGHT = {
  rooftop: { tint: 'rgba(40,60,150,0.13)', rim: '#9fc0ff' },
  shrine: { tint: 'rgba(255,170,110,0.07)', rim: '#ffe2ac' },
  market: { tint: 'rgba(150,60,30,0.10)', rim: '#ffa860' },
  foundry: { tint: 'rgba(150,40,10,0.14)', rim: '#ff7a2a' },
  none: { tint: 'rgba(0,0,0,0)', rim: '#ffffff' }
};

/* A copy of the art lit for one arena: ambient tint plus a thin rim light on the top edges. */
const skinCache = new Map();
function makeSkin(def, stageId, alt) {
  const id = def.id + '|' + stageId + '|' + (alt ? 1 : 0);
  if (skinCache.has(id)) return skinCache.get(id);
  const img = Assets.atlas[def.id], light = LIGHT[stageId] || LIGHT.none;
  const cv = makeCanvas(img.width, img.height), c = cv.getContext('2d');
  c.drawImage(img, 0, 0);
  if (alt) {
    // Second player in a mirror match gets a different colour scheme.
    c.globalCompositeOperation = 'hue';
    c.fillStyle = '#2fd08a';
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(img, 0, 0);
  }
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = light.tint;
  c.fillRect(0, 0, cv.width, cv.height);
  const edge = silhouette(img, light.rim, 1), e = edge.getContext('2d');
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(img, -3, 4);
  c.globalAlpha = 0.75;
  c.drawImage(edge, 0, 0);
  const skin = { img: cv, white: silhouette(img, '#ffffff', 0.5), fx: silhouette(img, def.c.fx, 0.5) };
  skinCache.set(id, skin);
  if (skinCache.size > 4) skinCache.delete(skinCache.keys().next().value);
  return skin;
}

/* Draws one pose with its feet at the current origin, facing right.
   tr: dx, dy, rot, sx, sy, skew (forward lean) and lift (walking step cycle). */
function drawPose(c, def, source, frame, tr) {
  const f = MF.ATLAS[def.id][frame];
  const x = f[0], y = f[1], w = f[2], h = f[3], ax = f[4], ay = f[5];
  const k = source.width / Assets.atlas[def.id].width;
  const s = MF.spriteScale(def);
  c.save();
  c.translate(tr.dx || 0, tr.dy || 0);
  if (tr.rot) {
    c.translate(0, -def.height * 0.45);
    c.rotate(tr.rot);
    c.translate(0, def.height * 0.45);
  }
  if (tr.skew) c.transform(1, 0, -tr.skew, 1, 0, 0);
  c.scale((tr.sx || 1) * s, (tr.sy || 1) * s);
  if (tr.lift != null) {
    // Stepping: the hips stay put while each foot lifts in turn.
    const hip = Math.round(h * 0.64), legs = h - hip, step = 9, amp = 17 / s;
    c.drawImage(source, x * k, y * k, w * k, (hip + 1) * k, -ax, -ay, w, hip + 1);
    const front = Math.max(0, Math.sin(tr.lift)) * amp, back = Math.max(0, -Math.sin(tr.lift)) * amp;
    const stride = Math.cos(tr.lift) * amp * 0.55;
    for (let cx = 0; cx < w; cx += step) {
      const cw = Math.min(step + 1, w - cx);
      const side = ease((cx + step / 2 - ax) / (90 / s) + 0.5);
      const up = lerp(back, front, side);
      const shift = lerp(-stride, stride, side);
      c.save();
      c.transform(1, 0, shift / legs, 1 - up / legs, -ax + cx - (shift / legs) * (-ay + hip), -ay + hip - (1 - up / legs) * (-ay + hip));
      c.translate(0, -ay + hip);
      c.drawImage(source, (x + cx) * k, (y + hip) * k, cw * k, legs * k, 0, 0, cw, legs);
      c.restore();
    }
  } else c.drawImage(source, x * k, y * k, w * k, h * k, -ax, -ay, w, h);
  c.restore();
}

const NORMAL_ART = {
  lp: { wind: FR.IDLE, hit: FR.THRUST, lunge: 16 },
  lk: { wind: FR.IDLE, hit: FR.KICK, lunge: 10 },
  hp: { wind: FR.WIN, hit: FR.SMASH, lunge: 30 },
  hk: { wind: FR.CROUCH, hit: FR.KICK, lunge: 34, spin: true },
  clp: { wind: FR.CROUCH, hit: FR.SMASH, lunge: 14, squash: 0.84 },
  clk: { wind: FR.CROUCH, hit: FR.SWEEP, lunge: 12 },
  chk: { wind: FR.CROUCH, hit: FR.SWEEP, lunge: 36, squash: 0.92 },
  chp: { wind: FR.CROUCH, hit: FR.UPPER, lunge: 8, rise: 26 }
};

function attackPose(f, o) {
  const m = f.move, t = f.t;
  const k = t / m.startup;                                  // wind-up progress
  const a = t - m.startup;                                  // frames since becoming active
  const r = clamp((t - m.startup - m.active) / m.recovery, 0, 1);
  const hitting = a >= 0 && a < m.active;

  if (m.air) {
    if (a < 0) { o.frame = FR.JUMP; o.rot = -0.25 * ease(k); return; }
    const kick = m.key === 'jlk' || m.key === 'jhk';
    o.frame = kick ? FR.AIRKICK : FR.THRUST;
    o.rot = kick ? 0.14 : 0.34;
    o.sx = a < 4 ? 1.1 : 1;
    return;
  }
  const n = NORMAL_ART[m.key];
  if (n) {
    if (a < 0) {
      o.frame = k < 0.6 ? n.wind : n.hit;
      o.dx = -12 * Math.sin(Math.min(1, k) * Math.PI * 0.85);
      o.skew = -0.09 * Math.sin(Math.min(1, k) * Math.PI);
      o.sy = 1 - 0.05 * Math.sin(Math.min(1, k) * Math.PI);
      if (k >= 0.6) o.dx += n.lunge * 0.4 * ease((k - 0.6) / 0.4);
    } else if (hitting || r < 0.45) {
      o.frame = n.hit;
      const punch = hitting ? Math.max(0, 1 - a / 4) : 0;   // overshoot, then settle
      o.dx = n.lunge * (hitting ? 1 : 1 - r * 0.6);
      o.sx = 1 + 0.09 * punch;
      o.sy = 1 - 0.05 * punch;
      o.skew = 0.05 * punch;
    } else {
      o.frame = m.crouch ? FR.CROUCH : FR.IDLE;
      o.dx = n.lunge * 0.4 * (1 - ease((r - 0.45) / 0.55));
    }
    if (n.squash && o.frame === n.hit) o.sy = (o.sy || 1) * n.squash;
    if (n.rise && a >= 0) o.dy = -n.rise * Math.sin(Math.PI * clamp(a / (m.active + m.recovery * 0.6), 0, 1));
    if (n.spin && a >= 0 && r < 0.45) o.rot = -0.16 * (1 - r);
    return;
  }

  const rec = (frame) => { if (r > 0.6) frame = FR.IDLE; return frame; };
  switch (m.type) {
    case 'projectile':
      if (a < 0) { o.frame = FR.BLOCK; o.dx = -16 * ease(k); o.skew = -0.14 * ease(k); }
      else { o.frame = rec(FR.THRUST); o.dx = 24 * (1 - r); o.sx = a < 4 ? 1.1 : 1; }
      break;
    case 'rising':
      if (a < 0) { o.frame = FR.CROUCH; o.sy = 1 - 0.14 * ease(k); o.sx = 1 + 0.08 * ease(k); }
      else { o.frame = FR.UPPER; o.sy = f.vy < -6 ? 1.1 : 1; o.sx = f.vy < -6 ? 0.94 : 1; o.rot = clamp(f.vy * 0.012, -0.2, 0.15); }
      break;
    case 'rush':
      if (a < 0) { o.frame = FR.CROUCH; o.dx = -20 * ease(k) + (t % 2 ? 2 : -2) * k; o.skew = 0.12 * ease(k); }
      else { o.frame = hitting ? FR.DASH : rec(FR.DASH); o.skew = hitting ? 0.16 : 0.16 * (1 - r); o.sx = hitting ? 1.1 : 1; }
      break;
    case 'slide':
      if (a < 0) { o.frame = FR.CROUCH; o.skew = -0.1 * ease(k); }
      else { o.frame = hitting || r < 0.4 ? FR.SWEEP : FR.CROUCH; o.sx = hitting ? 1.12 : 1; o.sy = hitting ? 0.86 : 1; o.rot = hitting ? -0.1 : 0; }
      break;
    case 'reach':
      if (a < 0) { o.frame = FR.IDLE; o.dx = -14 * ease(k); o.skew = -0.14 * ease(k); o.sy = 1 + 0.05 * ease(k); }
      else { o.frame = rec(FR.THRUST); o.skew = 0.1 * (1 - r); }
      break;
    case 'quake':
      if (a < 0) { o.frame = FR.WIN; o.dy = -46 * Math.sin(Math.min(1, k) * Math.PI); o.sy = 1 + 0.07 * Math.sin(Math.min(1, k) * Math.PI); }
      else { o.frame = rec(FR.SMASH); const slam = Math.max(0, 1 - a / 9); o.sy = 1 - 0.18 * slam; o.sx = 1 + 0.16 * slam; }
      break;
    case 'leap':
      if (a < 0) { o.frame = FR.CROUCH; o.sy = 1 - 0.18 * ease(k); }
      else { o.frame = f.vy < -3 ? FR.JUMP : FR.AIRKICK; o.rot = f.vy < -3 ? (a / 22) * Math.PI * 2 : 0.3; }
      break;
    case 'rushSuper':
      if (a < 0) { o.frame = FR.WIN; o.dx = (t % 2 ? 3 : -3); o.sy = 1 + 0.06 * ease(k); }
      else if (hitting && f.contact) {
        const cycle = [FR.DASH, FR.THRUST, FR.KICK, FR.SMASH, FR.UPPER, FR.AIRKICK];
        o.frame = cycle[Math.floor(a / 5) % cycle.length];
        o.dx = 18; o.sx = a % 5 < 2 ? 1.12 : 1;
      } else { o.frame = rec(FR.DASH); o.skew = 0.18 * (1 - r); o.sx = hitting ? 1.1 : 1; }
      break;
    case 'beamSuper':
      if (a < 0) { o.frame = FR.WIN; o.dx = (t % 2 ? 3 : -3) * k; o.sy = 1 + 0.08 * ease(k); }
      else { o.frame = rec(FR.THRUST); o.dx = -18 * (1 - r); o.sx = a < 5 ? 1.12 : 1; o.skew = -0.06 * (1 - r); }
      break;
    default: o.frame = FR.IDLE;
  }
}

/* Chooses the pose and transform for a fighter this instant. */
function animate(f, time) {
  const o = { frame: FR.IDLE, dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, skew: 0, lift: null };
  const t = f.t;
  const fwdSpeed = f.vx * f.facing;
  switch (f.state) {
    case 'idle': {
      const b = Math.sin(time * 0.085 + f.side * 2.3);
      o.sy = 1 + 0.018 * b;
      o.sx = 1 - 0.008 * b;
      break;
    }
    case 'walk':
      o.lift = f.walk * 0.07;
      o.dy = -Math.abs(Math.cos(f.walk * 0.07)) * 5;
      o.skew = clamp(fwdSpeed * 0.009, -0.05, 0.07);
      break;
    case 'dash':
      o.frame = t < 11 ? FR.DASH : FR.CROUCH;
      o.skew = 0.14 * (1 - t / 15);
      o.sx = 1.08 - 0.08 * (t / 15);
      break;
    case 'backdash':
      o.frame = t < 13 ? FR.JUMP : FR.CROUCH;
      o.dy = t < 13 ? -34 * Math.sin((t / 13) * Math.PI) : 0;
      o.rot = t < 13 ? -0.22 * Math.sin((t / 13) * Math.PI) : 0;
      break;
    case 'crouch': o.frame = FR.CROUCH; o.sy = 1 + 0.012 * Math.sin(time * 0.09); break;
    case 'block': o.frame = FR.BLOCK; break;
    case 'prejump': o.frame = FR.CROUCH; o.sy = 0.9; o.sx = 1.08; break;
    case 'land': {
      const k = 1 - clamp(t / Math.max(4, f.landRec), 0, 1);
      o.frame = k > 0.25 ? FR.CROUCH : FR.IDLE;
      o.sy = 1 - 0.13 * k;
      o.sx = 1 + 0.12 * k;
      break;
    }
    case 'jump': {
      o.frame = FR.JUMP;
      const stretch = clamp(-f.vy * 0.007, 0, 0.11);
      o.sy = 1 + stretch;
      o.sx = 1 - stretch * 0.6;
      // Forward and backward jumps somersault.
      const dir = f.jumpDir * f.facing;
      if (dir && t > 5 && t < 33) o.rot = dir * ease((t - 5) / 28) * Math.PI * 2;
      break;
    }
    case 'attack': if (f.move) attackPose(f, o); break;
    case 'blockstun': {
      const k = clamp(f.stun / 14, 0, 1);
      o.frame = f.blockLow ? FR.CROUCH : FR.BLOCK;
      o.skew = -0.09 * k;
      o.sx = 1 - 0.04 * k;
      break;
    }
    case 'hit': {
      const k = clamp(f.stun / 18, 0, 1);
      if (f.blockLow) { o.frame = FR.CROUCH; o.skew = -0.24 * k; }
      else { o.frame = f.stun > 4 ? FR.HIT : FR.IDLE; o.skew = -0.13 * k; }
      o.sy = 1 - 0.07 * Math.max(0, 1 - t / 7);
      o.sx = 1 + 0.07 * Math.max(0, 1 - t / 7);
      break;
    }
    case 'airhit':
      o.frame = FR.HIT;
      o.rot = -Math.min(1.45, 0.1 + t * (f.hp <= 0 ? 0.08 : 0.055));
      o.dy = o.rot * 24;
      break;
    case 'thrown': o.frame = FR.HIT; o.rot = -Math.min(1.3, t * 0.05); break;
    case 'down': {
      o.frame = FR.DOWN;
      const k = Math.max(0, 1 - t / 9);
      o.sy = 1 - 0.14 * k * Math.abs(Math.sin(t));
      o.sx = 1 + 0.1 * k;
      break;
    }
    case 'getup':
      if (t < 6) o.frame = FR.DOWN;
      else if (t < 15) { o.frame = FR.CROUCH; o.sy = 0.85 + (t - 6) * 0.017; o.dy = -12 * Math.sin(((t - 6) / 9) * Math.PI); }
      else o.frame = FR.IDLE;
      break;
    case 'throw':
      if (t < 12) { o.frame = FR.THRUST; o.dx = 14 * ease(t / 5); }
      else if (t < 24) { o.frame = FR.WIN; o.skew = -0.12 * ease((t - 12) / 10); }
      else { o.frame = FR.SMASH; o.sy = 1 - 0.1 * Math.max(0, 1 - (t - 24) / 10); }
      break;
    case 'win': {
      o.frame = t < 9 ? FR.CROUCH : FR.WIN;
      o.dy = t >= 9 && t < 33 ? -38 * Math.sin(((t - 9) / 24) * Math.PI) : 0;
      if (t >= 33) o.sy = 1 + 0.015 * Math.sin(time * 0.1);
      break;
    }
    case 'lose': {
      o.frame = FR.CROUCH;
      o.sy = 0.96 + 0.014 * Math.sin(time * 0.07);
      o.skew = 0.08 * ease(t / 25);
      break;
    }
    case 'intro':
      // Drop in from above, land, then salute.
      if (t < 26) { o.frame = FR.JUMP; o.dy = -600 * (1 - Math.pow(t / 26, 2)); o.sy = 1.08; o.sx = 0.95; }
      else if (t < 38) { const k = 1 - (t - 26) / 12; o.frame = FR.CROUCH; o.sy = 1 - 0.18 * k; o.sx = 1 + 0.16 * k; }
      else if (t < 66) o.frame = FR.WIN;
      else o.sy = 1 + 0.018 * Math.sin(time * 0.085 + f.side * 2.3);
      break;
  }
  return o;
}

/* Renders a head-and-shoulders portrait into a canvas. */
function makePortrait(def, size, alt) {
  const cv = makeCanvas(size, size), c = cv.getContext('2d');
  const g = c.createRadialGradient(size * 0.62, size * 0.32, size * 0.05, size * 0.5, size * 0.5, size * 0.85);
  g.addColorStop(0, def.c.fx);
  g.addColorStop(0.5, def.c.cloth);
  g.addColorStop(1, '#0b0914');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  c.globalAlpha = 0.13;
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
  // Only a recoloured portrait needs a prepared copy of the sheet.
  const source = alt ? makeSkin(def, 'none', true).img : Assets.atlas[def.id];
  const [x, y, w, h] = MF.ATLAS[def.id][FR.IDLE];
  const crop = h * 0.5;
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, x + w * def.face[0] - crop / 2, y + h * def.face[1] - crop * 0.42, crop, crop, 0, 0, size, size);
  return cv;
}
