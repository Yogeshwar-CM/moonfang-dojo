/* Match renderer: camera, fighters, projectiles, particles and HUD. */
const FONT = 'Impact, "Arial Narrow Bold", "Helvetica Neue", "Arial Black", sans-serif';

function createRenderer(match, stageId, res, opts) {
  const stage = makeStage(stageId, res);
  const same = match.f[0].def.id === match.f[1].def.id;
  const portraits = [makePortrait(match.f[0].def, 128, false), makePortrait(match.f[1].def, 128, same)];
  const vis = [0, 1].map(() => ({ pose: null, prev: null, ghost: match.f[0].maxHp, trail: [], after: [], combo: 0, comboT: 0, comboDmg: 0 }));
  let parts = [], time = 0, shake = 0, flash = 0, camX = 0, pCamX = 0, zoom = 1.08, pZoom = 1.08;
  let announce = null, superBanner = null;

  const say = (text, sub, frames, color) => { announce = { text, sub, t: 0, max: frames, color: color || '#ffd23f' }; };

  function spark(x, y, color, heavy) {
    const n = heavy ? 20 : 11;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = (heavy ? 7 : 5) + Math.random() * (heavy ? 12 : 8);
      parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, max: 12 + Math.random() * 12, color: i % 3 ? color : '#ffffff' });
    }
    parts.push({ k: 'flash', x, y, t: 0, max: heavy ? 12 : 8, r: heavy ? 110 : 70, color });
    parts.push({ k: 'ring', x, y, t: 0, max: heavy ? 16 : 11, r: heavy ? 90 : 56, color: '#ffffff' });
  }
  function dust(x, n, spread) {
    for (let i = 0; i < n; i++) {
      parts.push({ k: 'dust', x: x + (Math.random() - 0.5) * spread, y: MF.GROUND - 4, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 1.6, t: 0, max: 20 + Math.random() * 18, r: 6 + Math.random() * 10 });
    }
  }

  function handle(e) {
    const G = MF.GROUND;
    switch (e.t) {
      case 'round': say(opts.survival ? 'WAVE ' + opts.survival : 'ROUND ' + e.n, null, 60); parts = []; vis.forEach((v, i) => { v.ghost = match.f[i].hp; v.trail = []; v.after = []; v.combo = 0; v.comboT = 0; v.pose = null; }); break;
      case 'fight': say('FIGHT!', null, 34, '#ff5a4a'); break;
      case 'hit': spark(e.x, G + e.y, e.color, e.heavy); shake = Math.max(shake, e.heavy ? 13 : 6); break;
      case 'block': spark(e.x, G + e.y, '#8fd8ff', false); shake = Math.max(shake, 3); break;
      case 'clash': spark(e.x, G + e.y, '#ffffff', true); break;
      case 'land': dust(e.x, 6, 70); break;
      case 'thud': dust(e.x, 16, 130); shake = Math.max(shake, 7); break;
      case 'quake': dust(e.x, 26, 200); shake = Math.max(shake, 14); break;
      case 'super': superBanner = { side: e.side, name: e.name, t: 0 }; break;
      case 'ko': say('K.O.', null, 120, '#ff3b47'); flash = 14; shake = 20; break;
      case 'timeup': say('TIME', null, 90); break;
      case 'matchEnd': break;
    }
  }

  function update() {
    time++;
    for (const e of match.events) handle(e);
    for (let i = 0; i < 2; i++) {
      const f = match.f[i], v = vis[i];
      const frozen = match.hitstop > 0 || match.freeze > 0;
      const target = poseFor(f, time);
      v.prev = v.pose || target;
      v.pose = v.pose ? mix(v.pose, target, f.state === 'attack' ? 0.72 : 0.5) : target;
      v.ghost = f.hp > v.ghost ? f.hp : Math.max(f.hp, v.ghost - (f.combo > 0 && (f.state === 'hit' || f.state === 'airhit') ? 1 : 7));
      if (f.combo >= 2) { v.combo = f.combo; v.comboDmg = f.comboDmg; v.comboT = 70; } else if (v.comboT > 0) v.comboT--;
      const m = f.move;
      const swinging = f.state === 'attack' && m && f.t >= m.startup - 3 && f.t < m.startup + m.active + 4;
      if (!frozen) {
        if (swinging && v.tip) v.trail.push(v.tip.slice());
        else if (v.trail.length) v.trail.shift();
        if (v.trail.length > 7) v.trail.shift();
        const fast = f.state === 'attack' && m && (m.type === 'rush' || m.type === 'rushSuper' || m.type === 'rising' || m.type === 'leap' || m.type === 'slide');
        if (fast && time % 3 === 0) v.after.push({ x: f.x, y: f.y, pose: v.pose, facing: f.facing, t: 0 });
        v.after = v.after.filter((a) => ++a.t < 14);
      }
      if (f.meter >= 100 && time % 5 === 0 && f.hp > 0) parts.push({ k: 'aura', x: f.x + (Math.random() - 0.5) * 80, y: MF.GROUND + f.y - Math.random() * 60, vx: 0, vy: -2.4, t: 0, max: 34, color: f.def.c.fx });
    }
    for (const p of match.proj) {
      if (p.ground) { if (time % 2 === 0) dust(p.x, 2, 30); }
      else parts.push({ k: 'ember', x: p.x - p.vx + (Math.random() - 0.5) * p.size, y: MF.GROUND + p.y + (Math.random() - 0.5) * p.size, vx: -p.vx * 0.12, vy: (Math.random() - 0.5) * 2, t: 0, max: 18, color: p.color, r: p.size * 0.45 });
    }
    for (const p of parts) {
      p.t++;
      if (p.vx != null) { p.x += p.vx; p.y += p.vy; }
      if (p.k === 'spark') { p.vx *= 0.86; p.vy = p.vy * 0.86 + 0.25; }
    }
    parts = parts.filter((p) => p.t < p.max);
    if (parts.length > 260) parts.splice(0, parts.length - 260);
    shake *= 0.84;
    if (flash > 0) flash--;
    if (announce && ++announce.t >= announce.max) announce = null;
    if (superBanner && ++superBanner.t >= 46) superBanner = null;

    const [a, b] = match.f;
    const dist = Math.abs(a.x - b.x);
    const wantZ = Math.max(1, Math.min(1.14, 1.14 - (dist - 380) / 2600));
    pZoom = zoom; pCamX = camX;
    zoom += (wantZ - zoom) * 0.08;
    const limit = MF.HALF - 640 / zoom;
    const wantX = Math.max(-limit, Math.min(limit, (a.x + b.x) / 2));
    camX += (wantX - camX) * 0.14;
    camX = Math.max(-limit, Math.min(limit, camX));
  }

  function drawFighterAt(c, i, x, y, pose, facing, alpha) {
    const f = match.f[i];
    c.save();
    c.translate(x, MF.GROUND + y);
    c.scale(facing * f.def.scale, f.def.scale);
    if (alpha != null) c.globalAlpha = alpha;
    const res = drawRig(c, f.def, pose, time + i * 37, f.vx * facing, i === 1 && same);
    c.restore();
    return res;
  }

  function drawTongue(c, f, x) {
    const m = f.move;
    if (!m || m.type !== 'reach') return;
    const t = f.t - m.startup + 3;
    if (t < 0) return;
    const k = t < 4 ? t / 4 : t < m.active + 4 ? 1 : Math.max(0, 1 - (t - m.active - 4) / 8);
    const s = f.def.scale;
    const x0 = x + f.facing * 52 * s, y0 = MF.GROUND + f.y - 160 * s;
    const x1 = x0 + f.facing * 250 * s * k;
    c.lineCap = 'round';
    for (const [w, col] of [[19, OUT], [13, '#ff5f8f'], [4, '#ffb3ca']]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, y0 + 16 * (1 - k), x1, y0); c.stroke();
    }
    if (k > 0.1) ell(c, x1, y0, 14, 13, 0, '#ff5f8f');
  }

  function drawProjectile(c, p, a) {
    const x = p.px != null ? lerp(p.px, p.x, a) : p.x, y = MF.GROUND + p.y, s = p.size;
    const d = Math.sign(p.vx);
    c.save();
    c.translate(x, y);
    c.scale(d, 1);
    if (p.ground) {
      c.globalCompositeOperation = 'lighter';
      drawGlow(c, 0, s * 0.6, s * 2.4, p.color, 0.7);
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 4; i++) {
        const h = s * (1.7 - i * 0.3) + Math.sin(time * 0.8 + i) * 6, bx = -i * 22;
        shape(c, [bx - 16, s, bx + 4, s - h, bx + 18, s], i % 2 ? '#8a6a52' : '#b08a64');
      }
      c.restore();
      return;
    }
    c.globalCompositeOperation = 'lighter';
    drawGlow(c, 0, 0, s * 2.6, p.color, 0.9);
    if (p.beam) {
      c.drawImage(glow(p.color), -s * 5.5, -s * 1.1, s * 6.5, s * 2.2);
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = i === 1 ? '#ffffff' : p.color;
        c.lineWidth = 7 - i * 1.5;
        c.beginPath();
        c.ellipse(-i * 34, 0, s * (0.45 - i * 0.06), s * (1 - i * 0.16) + Math.sin(time * 0.6 + i) * 6, 0, 0, 7);
        c.stroke();
      }
    }
    if (p.kind === 'sable') {
      c.globalCompositeOperation = 'source-over';
      c.rotate(Math.sin(time * 0.5) * 0.12);
      shape(c, [26, 0, 0, -11, -36, -6, -24, 0, -36, 7, 0, 10], p.color, 3.4);
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(20, 0); c.lineTo(-24, 0); c.stroke();
    } else if (p.kind === 'ashfang' && !p.beam) {
      c.strokeStyle = p.color; c.lineWidth = 14; c.lineCap = 'round';
      c.beginPath(); c.arc(-s * 0.4, 0, s * 1.1, -1.25, 1.25); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.stroke();
    } else if (p.kind === 'vex' && !p.beam) {
      c.lineWidth = 6;
      for (let i = 0; i < 2; i++) {
        c.strokeStyle = i ? '#ffffff' : p.color;
        c.beginPath(); c.ellipse(0, 0, s * (0.55 + i * 0.1), s * (1 - i * 0.4), time * 0.12, 0, 7); c.stroke();
      }
    } else {
      drawGlow(c, 0, 0, s * 1.2, '#ffffff', 0.9);
      c.strokeStyle = p.color; c.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const r = time * 0.3 + i * 2.1;
        c.beginPath(); c.arc(0, 0, s * (0.75 + i * 0.14), r, r + 1.7); c.stroke();
      }
    }
    c.restore();
  }

  function drawWorld(c, a) {
    const z = lerp(pZoom, zoom, a), cx = lerp(pCamX, camX, a);
    c.save();
    if (shake > 0.6) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    c.translate(640, MF.GROUND);
    c.scale(z, z);
    c.translate(-640, -MF.GROUND);
    stage.draw(c, cx, time);
    if (match.freeze > 0) {
      c.fillStyle = 'rgba(8,4,24,0.66)';
      c.fillRect(-200, -100, 1700, 900);
    }
    c.translate(640 - cx, 0);

    const xs = match.f.map((f) => lerp(f.px, f.x, a));
    const ys = match.f.map((f) => lerp(f.py, f.y, a));
    for (let i = 0; i < 2; i++) {
      const k = Math.max(0.35, 1 + ys[i] / 420);
      c.fillStyle = 'rgba(4,2,12,' + 0.45 * k + ')';
      c.beginPath(); c.ellipse(xs[i], MF.GROUND + 4, 66 * k * match.f[i].def.bulk, 13 * k, 0, 0, 7); c.fill();
    }
    // Draw whoever is attacking on top.
    const order = match.f[0].state === 'attack' || match.f[0].state === 'throw' ? [1, 0] : [0, 1];
    for (const i of order) {
      const f = match.f[i], v = vis[i];
      for (const g of v.after) {
        c.globalCompositeOperation = 'lighter';
        drawGlow(c, g.x, MF.GROUND + g.y - 110, 100, f.def.c.fx, 0.35 * (1 - g.t / 14));
        c.globalCompositeOperation = 'source-over';
        drawFighterAt(c, i, g.x, g.y, g.pose, g.facing, 0.22 * (1 - g.t / 14));
      }
      if (f.meter >= 100 && f.hp > 0 || (f.state === 'attack' && f.move && f.move.special)) {
        c.globalCompositeOperation = 'lighter';
        drawGlow(c, xs[i], MF.GROUND + ys[i] - 110, 150, f.def.c.fx, 0.26 + Math.sin(time * 0.3) * 0.08);
        c.globalCompositeOperation = 'source-over';
      }
      const pose = v.pose ? mix(v.prev, v.pose, a) : poseFor(f, time);
      const jitter = match.hitstop > 0 && (f.state === 'hit' || f.state === 'blockstun' || f.state === 'airhit') ? (time % 2 ? 4 : -4) : 0;
      const out = drawFighterAt(c, i, xs[i] + jitter, ys[i], pose, f.facing);
      if (out.tip) v.tip = [xs[i] + out.tip[0] * f.def.scale * f.facing, MF.GROUND + ys[i] + out.tip[1] * f.def.scale];
      if (f.flash > 3) {
        c.globalCompositeOperation = 'lighter';
        drawGlow(c, xs[i], MF.GROUND + ys[i] - 130, 110, '#ffffff', 0.55);
        c.globalCompositeOperation = 'source-over';
      }
      if (f.state === 'attack') drawTongue(c, f, xs[i]);
      if (v.trail.length > 2) {
        c.globalCompositeOperation = 'lighter';
        c.lineCap = 'round';
        for (let k = 1; k < v.trail.length; k++) {
          const p0 = v.trail[k - 1], p1 = v.trail[k], q = k / v.trail.length;
          if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 190) continue;
          c.strokeStyle = f.def.c.fx;
          c.globalAlpha = q * 0.6;
          c.lineWidth = 4 + q * 20;
          c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
        }
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
      }
    }
    for (const p of match.proj) drawProjectile(c, p, a);

    for (const p of parts) {
      const k = p.t / p.max;
      if (p.k === 'dust') {
        c.fillStyle = 'rgba(210,190,190,' + 0.3 * (1 - k) + ')';
        c.beginPath(); c.arc(p.x, p.y, p.r * (1 + k), 0, 7); c.fill();
        continue;
      }
      c.globalCompositeOperation = 'lighter';
      if (p.k === 'spark') {
        c.strokeStyle = p.color; c.lineWidth = 4.5 * (1 - k); c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); c.stroke();
      } else if (p.k === 'flash') drawGlow(c, p.x, p.y, p.r * (0.6 + k), p.color, 1 - k);
      else if (p.k === 'ring') {
        c.strokeStyle = p.color; c.globalAlpha = 1 - k; c.lineWidth = 8 * (1 - k);
        c.beginPath(); c.arc(p.x, p.y, p.r * k + 8, 0, 7); c.stroke();
        c.globalAlpha = 1;
      } else drawGlow(c, p.x, p.y, (p.r || 9) * (1 - k * 0.6), p.color, 0.8 * (1 - k));
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  }

  function text(c, str, x, y, size, fill, align, stroke) {
    c.font = 'italic ' + size + 'px ' + FONT;
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = stroke == null ? Math.max(3, size * 0.14) : stroke;
    c.strokeStyle = OUT;
    if (c.lineWidth > 0 && stroke !== 0) c.strokeText(str, x, y);
    c.fillStyle = fill;
    c.fillText(str, x, y);
  }

  function skewBar(c, x, y, w, h, skew) {
    c.beginPath();
    c.moveTo(x + skew, y);
    c.lineTo(x + w + skew, y);
    c.lineTo(x + w - skew, y + h);
    c.lineTo(x - skew, y + h);
    c.closePath();
  }

  function drawHUD(c) {
    const W = 480;
    for (let i = 0; i < 2; i++) {
      const f = match.f[i], v = vis[i], mir = i === 1;
      c.save();
      if (mir) { c.translate(1280, 0); c.scale(-1, 1); }
      const x = 106, y = 30;
      c.fillStyle = OUT;
      c.fillRect(14, 16, 80, 80);
      c.drawImage(portraits[i], 18, 20, 72, 72);
      c.strokeStyle = f.def.c.accent; c.lineWidth = 3; c.strokeRect(18, 20, 72, 72);
      skewBar(c, x - 4, y - 4, W + 8, 36, 9); c.fillStyle = OUT; c.fill();
      skewBar(c, x, y, W, 28, 7); c.fillStyle = '#3a1220'; c.fill();
      const ghost = Math.max(0, v.ghost / f.maxHp), hp = f.hp / f.maxHp;
      if (ghost > 0) { skewBar(c, x + W * (1 - ghost), y, W * ghost, 28, 7); c.fillStyle = '#ff5348'; c.fill(); }
      if (hp > 0) {
        skewBar(c, x + W * (1 - hp), y, W * hp, 28, 7);
        const g = c.createLinearGradient(0, y, 0, y + 28);
        const low = hp < 0.25;
        g.addColorStop(0, low ? '#ffb38a' : '#fff3a0');
        g.addColorStop(0.5, low ? (time % 30 < 15 ? '#ff7a30' : '#ff9a30') : '#ffc92e');
        g.addColorStop(1, low ? '#c2361c' : '#e2830f');
        c.fillStyle = g; c.fill();
      }
      // super meter (top on touch screens, so thumbs do not cover it)
      const my = opts.touch ? 100 : 678, mw = opts.touch ? 260 : 360, mx = opts.touch ? 110 : 40;
      skewBar(c, mx - 4, my, mw, 20, 6); c.fillStyle = OUT; c.fill();
      skewBar(c, mx, my + 3, mw - 8, 14, 5); c.fillStyle = '#1d1a38'; c.fill();
      if (f.meter > 0) {
        const full = f.meter >= 100;
        skewBar(c, mx, my + 3, (mw - 8) * Math.min(1, f.meter / 100), 14, 5);
        c.fillStyle = full ? (time % 16 < 8 ? '#ffffff' : f.def.c.fx) : '#4aa8ff';
        c.fill();
      }
      c.restore();
      const nx = mir ? 1280 - 110 : 110;
      const label = f.def.name + (opts.cpuOnly || i === 0 ? '' : '  CPU');
      text(c, label, nx, 82, 28, '#ffffff', mir ? 'right' : 'left');
      for (let r = 0; r < match.opts.rounds; r++) {
        const px = mir ? 1280 - 560 + r * 30 : 560 - r * 30;
        c.beginPath(); c.arc(px, 80, 10, 0, 7);
        c.fillStyle = match.wins[i] > r ? '#ffd23f' : '#1d1a38';
        c.fill(); c.lineWidth = 3.5; c.strokeStyle = OUT; c.stroke();
      }
      const sx = mir ? 1280 - 44 : 44;
      if (!opts.touch) text(c, f.meter >= 100 ? (i === 0 && !opts.cpuOnly ? 'SUPER READY  [' + (opts.touch ? 'SUPER' : 'O') + ']' : 'SUPER READY') : 'SUPER', sx, 662, 20, f.meter >= 100 ? '#ffd23f' : '#c8cbe8', mir ? 'right' : 'left');
      if (v.comboT > 0) {
        const cx = mir ? 150 : 1130;
        const pop = v.comboT > 62 ? 1 + (v.comboT - 62) * 0.04 : 1;
        c.globalAlpha = Math.min(1, v.comboT / 20);
        text(c, v.combo + ' HITS', cx, 190, 50 * pop, '#ffd23f');
        text(c, v.comboDmg + ' damage', cx, 230, 24, '#ffffff');
        c.globalAlpha = 1;
      }
    }
    c.beginPath(); c.arc(640, 50, 40, 0, 7); c.fillStyle = 'rgba(11,9,20,0.9)'; c.fill();
    c.lineWidth = 3; c.strokeStyle = '#ffd23f'; c.stroke();
    const secs = Math.ceil(match.timer / 60);
    text(c, String(secs), 640, 53, 46, secs <= 10 ? '#ff5a4a' : '#ffffff', 'center', 0);
    if (opts.label) text(c, opts.label, 640, 108, 20, '#d8daf5');

    if (superBanner) {
      const k = Math.min(1, superBanner.t / 8), out = superBanner.t > 36 ? (superBanner.t - 36) / 10 : 0;
      const left = superBanner.side === 0;
      const x = left ? -520 + 520 * ease(k) - 540 * out : 1280 - 520 * ease(k) + 540 * out;
      const f = match.f[superBanner.side];
      c.fillStyle = 'rgba(11,9,20,0.88)';
      skewBar(c, x, 230, 520, 120, 24); c.fill();
      c.fillStyle = f.def.c.accent; c.fillRect(x + 6, 342, 500, 6);
      c.drawImage(portraits[superBanner.side], left ? x + 24 : x + 388, 236, 108, 108);
      text(c, superBanner.name.toUpperCase(), left ? x + 148 : x + 372, 292, 40, '#ffffff', left ? 'left' : 'right');
    }
    if (announce) {
      const k = announce.t / announce.max;
      const sc = announce.t < 8 ? 2.2 - ease(announce.t / 8) * 1.2 : 1;
      c.globalAlpha = k > 0.82 ? Math.max(0, (1 - k) / 0.18) : Math.min(1, announce.t / 5);
      text(c, announce.text, 640, 300, 130 * sc, announce.color);
      if (announce.sub) text(c, announce.sub, 640, 390, 32, '#ffffff');
      c.globalAlpha = 1;
    }
    if (match.phase === 'pose' && match.phaseT > 10) {
      const w = match.roundWinner;
      const msg = w < 0 ? 'DRAW' : match.f[w].def.name + ' WINS';
      text(c, msg, 640, 280, 76, '#ffffff');
      if (w >= 0 && match.perfect) text(c, 'PERFECT!', 640, 350, 44, '#ffd23f');
    }
    if (flash > 0) {
      c.fillStyle = 'rgba(255,255,255,' + flash / 18 + ')';
      c.fillRect(0, 0, 1280, 720);
    }
  }

  return {
    update,
    draw(c, alpha, noHud) {
      drawWorld(c, alpha);
      if (!noHud) drawHUD(c);
    }
  };
}
