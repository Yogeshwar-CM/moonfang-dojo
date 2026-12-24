/* Match renderer: camera, fighters, effects and HUD. */
const FONT = 'Impact, "Arial Narrow Bold", "Helvetica Neue", "Arial Black", sans-serif';

function createRenderer(match, stageId, res, opts) {
  const stage = makeStage(stageId, res);
  const same = match.f[0].def.id === match.f[1].def.id;
  const portraits = [makePortrait(match.f[0].def, 128, false), makePortrait(match.f[1].def, 128, same)];
  const skins = [makeSkin(match.f[0].def, stageId, false), makeSkin(match.f[1].def, stageId, same)];
  const vis = [0, 1].map(() => ({ pose: null, ghost: match.f[0].maxHp, after: [], combo: 0, comboT: 0, comboDmg: 0 }));
  let decals = [], pops = [], zoomKick = 0, lines = 0;
  let parts = [], time = 0, shake = 0, flash = 0, camX = 0, pCamX = 0, zoom = 1.08, pZoom = 1.08;
  let announce = null, superBanner = null;

  const say = (text, sub, frames, color) => { announce = { text, sub, t: 0, max: frames, color: color || '#ffd23f' }; };

  const G = MF.GROUND;
  function spark(x, y, color, heavy, dir) {
    const n = heavy ? 26 : 13;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = (heavy ? 6 : 4) + Math.random() * (heavy ? 14 : 8);
      parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v + (dir || 0) * 4, vy: Math.sin(a) * v - 2, t: 0, max: 16 + Math.random() * 20, color: i % 3 ? color : '#ffffff' });
    }
    parts.push({ k: 'flash', x, y, t: 0, max: heavy ? 12 : 8, r: heavy ? 130 : 80, color });
    parts.push({ k: 'star', x, y, t: 0, max: heavy ? 11 : 7, r: heavy ? 120 : 70, color: '#ffffff', a: Math.random() * 3 });
    parts.push({ k: 'ring', x, y, t: 0, max: heavy ? 18 : 11, r: heavy ? 110 : 60, color: '#ffffff' });
  }
  function dust(x, n, spread, drift) {
    for (let i = 0; i < n; i++) {
      parts.push({ k: 'dust', x: x + (Math.random() - 0.5) * spread, y: G - 4, vx: (Math.random() - 0.5) * 5 + (drift || 0), vy: -Math.random() * 1.8, t: 0, max: 24 + Math.random() * 22, r: 8 + Math.random() * 14 });
    }
  }
  function debris(x, n, power) {
    for (let i = 0; i < n; i++) {
      parts.push({ k: 'debris', x: x + (Math.random() - 0.5) * 90, y: G - 4, vx: (Math.random() - 0.5) * power * 1.2, vy: -3 - Math.random() * power, t: 0, max: 46 + Math.random() * 30, r: 3 + Math.random() * 6, a: Math.random() * 6, spin: (Math.random() - 0.5) * 0.5 });
    }
  }
  function slam(x, power) {
    dust(x, 14 + power, 140);
    debris(x, 6 + Math.floor(power / 2), 5 + power * 0.4);
    parts.push({ k: 'floorring', x, y: G + 4, t: 0, max: 24, r: 120 + power * 8 });
    const cracks = [];
    for (let i = 0; i < 7; i++) cracks.push([(i / 7) * 6.283 + Math.random() * 0.5, 40 + Math.random() * 70, Math.random() - 0.5]);
    decals.push({ x, t: 0, cracks });
    if (decals.length > 5) decals.shift();
  }

  function handle(e) {
    switch (e.t) {
      case 'round':
        say(opts.survival ? 'WAVE ' + opts.survival : 'ROUND ' + e.n, null, 60);
        parts = []; decals = []; pops = [];
        vis.forEach((v, i) => { v.ghost = match.f[i].hp; v.after = []; v.combo = 0; v.comboT = 0; v.pose = null; });
        break;
      case 'fight': say('FIGHT!', null, 34, '#ff5a4a'); zoomKick = 0.06; break;
      case 'hit':
        spark(e.x, G + e.y, e.color, e.heavy, e.dir);
        shake = Math.max(shake, e.heavy ? 15 : 6);
        if (e.heavy) zoomKick = Math.max(zoomKick, 0.035);
        break;
      case 'block': spark(e.x, G + e.y, '#8fd8ff', false); shake = Math.max(shake, 3); break;
      case 'counter': pops.push({ x: e.x, y: G + e.y - 30, text: 'COUNTER!', t: 0, color: '#ff5a4a' }); break;
      case 'clash': spark(e.x, G + e.y, '#ffffff', true); break;
      case 'land': dust(e.x, 7, 80); break;
      case 'dash': dust(e.x, 9, 40, -e.dir * 3); break;
      case 'thud': slam(e.x, 6); shake = Math.max(shake, 9); break;
      case 'bounce': slam(e.x, Math.min(16, e.power * 2)); shake = Math.max(shake, 13); break;
      case 'wall': spark(e.x, G + e.y, '#ffffff', true); debris(e.x, 12, 9); shake = 18; zoomKick = 0.05; pops.push({ x: e.x * 0.9, y: G + e.y - 90, text: 'WALL BOUNCE', t: 0, color: '#ffd23f' }); break;
      case 'quake': slam(e.x, 16); shake = Math.max(shake, 17); break;
      case 'super': superBanner = { side: e.side, name: e.name, t: 0 }; lines = 40; break;
      case 'ko': say('K.O.', null, 120, '#ff3b47'); flash = 14; shake = 24; zoomKick = 0.1; break;
      case 'timeup': say('TIME', null, 90); break;
    }
  }

  function update() {
    time++;
    for (const e of match.events) handle(e);
    const frozen = match.hitstop > 0 || match.freeze > 0;
    for (let i = 0; i < 2; i++) {
      const f = match.f[i], v = vis[i];
      v.pose = animate(f, time);
      v.ghost = f.hp > v.ghost ? f.hp : Math.max(f.hp, v.ghost - (f.combo > 0 && (f.state === 'hit' || f.state === 'airhit') ? 1 : 7));
      if (f.combo >= 2) { v.combo = f.combo; v.comboDmg = f.comboDmg; v.comboT = 70; } else if (v.comboT > 0) v.comboT--;
      const m = f.move;
      if (!frozen) {
        if (f.state === 'intro' && f.t === 26) { slam(f.x, 7); shake = Math.max(shake, 9); }
        const fast = f.state === 'dash' || f.state === 'backdash' || (f.state === 'airhit' && Math.abs(f.vx) > 6) ||
          (f.state === 'attack' && m && (m.type === 'rush' || m.type === 'rushSuper' || m.type === 'rising' || m.type === 'leap' || m.type === 'slide'));
        if (fast && time % 3 === 0) v.after.push({ x: f.x, y: f.y, pose: v.pose, facing: f.facing, t: 0 });
        v.after = v.after.filter((a) => ++a.t < 15);
      }
      if (f.meter >= 100 && time % 4 === 0 && f.hp > 0) parts.push({ k: 'aura', x: f.x + (Math.random() - 0.5) * 100, y: G + f.y - Math.random() * 90, vx: 0, vy: -2.8, t: 0, max: 36, color: f.def.c.fx });
    }
    for (const p of match.proj) {
      if (p.ground) { if (time % 2 === 0) { dust(p.x, 2, 30); debris(p.x, 1, 6); } }
      else parts.push({ k: 'aura', x: p.x - p.vx + (Math.random() - 0.5) * p.size, y: G + p.y + (Math.random() - 0.5) * p.size, vx: -p.vx * 0.12, vy: (Math.random() - 0.5) * 2, t: 0, max: 18, color: p.color, r: p.size * 0.45 });
    }
    for (const p of parts) {
      p.t++;
      if (p.vx == null) continue;
      p.x += p.vx; p.y += p.vy;
      if (p.k === 'spark' || p.k === 'debris') {
        p.vx *= p.k === 'spark' ? 0.9 : 0.99;
        p.vy = p.k === 'spark' ? p.vy * 0.9 + 0.5 : p.vy + 0.55;
        // Sparks and rubble bounce off the floor.
        if (p.y > G && p.vy > 0) { p.y = G; p.vy *= -0.45; p.vx *= 0.7; if (p.spin) p.spin *= 0.5; }
        if (p.spin) p.a += p.spin;
      }
    }
    parts = parts.filter((p) => p.t < p.max);
    if (parts.length > 300) parts.splice(0, parts.length - 300);
    decals = decals.filter((d) => ++d.t < 150);
    pops = pops.filter((p) => ++p.t < 50);
    shake *= 0.84;
    zoomKick *= 0.88;
    if (lines > 0) lines--;
    if (flash > 0) flash--;
    if (announce && ++announce.t >= announce.max) announce = null;
    if (superBanner && ++superBanner.t >= 46) superBanner = null;

    const [a, b] = match.f;
    const dist = Math.abs(a.x - b.x);
    const wantZ = Math.max(1, Math.min(1.16, 1.16 - (dist - 360) / 2400));
    pZoom = zoom; pCamX = camX;
    zoom += (wantZ - zoom) * 0.08;
    const limit = MF.HALF - 640 / zoom;
    const wantX = Math.max(-limit, Math.min(limit, (a.x + b.x) / 2));
    camX += (wantX - camX) * 0.14;
    camX = Math.max(-limit, Math.min(limit, camX));
  }

  function drawFighterAt(c, i, x, y, pose, facing, source, alpha) {
    const f = match.f[i];
    c.save();
    c.translate(x, G + y);
    c.scale(facing, 1);
    if (alpha != null) c.globalAlpha = alpha;
    drawPose(c, f.def, source, pose.frame, pose);
    c.restore();
  }

  /* A glowing blade of motion that follows each attack. */
  function drawSwoosh(c, f, x, y) {
    const m = f.move;
    if (!m || m.proj) return;
    const a = f.t - m.startup;
    const len = Math.min(m.active + 5, 16);
    if (a < -1 || a > len) return;
    const k = clamp((a + 1) / len, 0, 1);
    const reach = (m.box ? m.box[2] : 130) * f.def.scale;
    const kind = m.type === 'rising' || m.key === 'chp' ? 'up' : m.key === 'lp' || m.key === 'clp' || m.key === 'jlp' || m.type === 'rush' || m.type === 'reach' ? 'thrust'
      : m.key === 'clk' || m.key === 'chk' || m.type === 'slide' ? 'low' : m.key === 'hp' || m.key === 'jhp' ? 'down' : m.type === 'rushSuper' ? 'flurry' : 'kick';
    if (m.type === 'reach') return;
    c.save();
    c.translate(x, G + y);
    c.scale(f.facing, 1);
    c.globalCompositeOperation = 'lighter';
    const fade = 1 - k;
    const blade = (cx, cy, r, a0, a1, width, squash) => {
      const head = lerp(a0, a1, easeOut(k * 1.7)), tail = lerp(a0, a1, ease(k * 1.25 - 0.2));
      if (Math.abs(head - tail) < 0.05) return;
      c.save();
      c.translate(cx, cy);
      c.scale(1, squash || 1);
      const ccw = head < tail;
      for (const [w, color, alpha] of [[width, f.def.c.fx, 0.75], [width * 0.34, '#ffffff', 0.95]]) {
        c.globalAlpha = alpha * fade;
        c.fillStyle = color;
        c.beginPath();
        c.arc(0, 0, r, tail, head, ccw);
        c.quadraticCurveTo(Math.cos((head + tail) / 2) * (r - w) * 1.06, Math.sin((head + tail) / 2) * (r - w) * 1.06, Math.cos(tail) * r, Math.sin(tail) * r);
        c.fill();
      }
      c.restore();
    };
    if (kind === 'thrust') {
      c.globalAlpha = fade;
      for (let i = -1; i <= 1; i++) {
        const yy = (m.key === 'clp' ? -92 : -150) + i * 17;
        const g = c.createLinearGradient(20, 0, reach + 26, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, i ? f.def.c.fx : '#ffffff');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(20, yy); c.lineTo(reach + 26 - Math.abs(i) * 30, yy - (i ? 2 : 5)); c.lineTo(reach + 26 - Math.abs(i) * 30, yy + (i ? 2 : 5)); c.fill();
      }
    } else if (kind === 'kick') blade(14, -105, reach * 0.9, 1.1, -0.65, 46);
    else if (kind === 'down') blade(20, -130, reach * 0.88, -2.0, 0.7, 54);
    else if (kind === 'up') blade(8, -130, reach * 1.05, 1.0, -1.8, 56);
    else if (kind === 'low') blade(6, -24, reach, -0.5, 0.9, 50, 0.45);
    else for (let i = 0; i < 2; i++) blade(30, -130 + i * 30, reach * (0.8 + i * 0.2), -1.8 + ((f.t * 0.9 + i * 2) % 3), 1 + ((f.t * 0.9) % 2), 36);
    c.restore();
  }

  function drawTongue(c, f, x) {
    const m = f.move;
    if (!m || m.type !== 'reach') return;
    const t = f.t - m.startup + 3;
    if (t < 0) return;
    const k = t < 4 ? t / 4 : t < m.active + 4 ? 1 : Math.max(0, 1 - (t - m.active - 4) / 8);
    const s = f.def.scale;
    const x0 = x + f.facing * f.def.height * 0.33, y0 = MF.GROUND + f.y - f.def.height * 0.855;
    const x1 = x0 + f.facing * 250 * s * k;
    c.lineCap = 'round';
    for (const [w, col] of [[19, OUT], [13, '#ff5f8f'], [4, '#ffb3ca']]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, y0 + 16 * (1 - k), x1, y0); c.stroke();
    }
    if (k > 0.1) {
      c.fillStyle = '#ff5f8f'; c.strokeStyle = OUT; c.lineWidth = 3;
      c.beginPath(); c.ellipse(x1, y0, 14, 13, 0, 0, 7); c.fill(); c.stroke();
    }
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
        c.fillStyle = i % 2 ? '#8a6a52' : '#b08a64'; c.strokeStyle = OUT; c.lineWidth = 3.5;
        c.beginPath(); c.moveTo(bx - 16, s); c.lineTo(bx + 4, s - h); c.lineTo(bx + 18, s); c.closePath(); c.fill(); c.stroke();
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
      c.fillStyle = p.color; c.strokeStyle = OUT; c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(26, 0);
      for (const [px, py] of [[0, -11], [-36, -6], [-24, 0], [-36, 7], [0, 10]]) c.lineTo(px, py);
      c.closePath(); c.fill(); c.stroke();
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
    const z = lerp(pZoom, zoom, a) + zoomKick, cx = lerp(pCamX, camX, a);
    c.save();
    if (shake > 0.6) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    c.translate(640, G);
    c.scale(z, z);
    c.translate(-640, -G);
    stage.draw(c, cx, time);
    if (match.freeze > 0) {
      c.fillStyle = 'rgba(8,4,24,0.7)';
      c.fillRect(-200, -100, 1700, 900);
    }
    c.translate(640 - cx, 0);

    for (const d of decals) {
      c.strokeStyle = 'rgba(8,4,14,' + 0.55 * Math.min(1, (150 - d.t) / 60) + ')';
      c.lineWidth = 2.6;
      for (const [ang, len, bend] of d.cracks) {
        c.beginPath();
        c.moveTo(d.x, G + 6);
        c.lineTo(d.x + Math.cos(ang + bend * 0.5) * len * 0.55, G + 6 + Math.sin(ang + bend * 0.5) * len * 0.14);
        c.lineTo(d.x + Math.cos(ang) * len, G + 6 + Math.sin(ang) * len * 0.22);
        c.stroke();
      }
    }

    const xs = match.f.map((f) => lerp(f.px, f.x, a));
    const ys = match.f.map((f) => lerp(f.py, f.y, a));
    const poses = [0, 1].map((i) => vis[i].pose || animate(match.f[i], time));
    for (let i = 0; i < 2; i++) {
      // wet floors mirror the fighters
      if (stage.reflect) {
        c.save();
        c.translate(xs[i], G + 6 - ys[i] * 0.6);
        c.scale(match.f[i].facing, -0.62);
        c.globalAlpha = stage.reflect;
        drawPose(c, match.f[i].def, skins[i].img, poses[i].frame, Object.assign({}, poses[i], { lift: null, rot: 0 }));
        c.restore();
      }
      const air = Math.max(0.35, 1 + (ys[i] + Math.min(0, poses[i].dy || 0)) / 460);
      for (const [rx, al] of [[92, 0.22], [62, 0.34]]) {
        c.fillStyle = 'rgba(2,1,8,' + al * air + ')';
        c.beginPath(); c.ellipse(xs[i] + (poses[i].dx || 0) * 0.5, G + 6, rx * air * match.f[i].def.bulk, rx * 0.17 * air, 0, 0, 7); c.fill();
      }
    }
    // Draw whoever is attacking on top.
    const order = match.f[0].state === 'attack' || match.f[0].state === 'throw' ? [1, 0] : [0, 1];
    for (const i of order) {
      const f = match.f[i], v = vis[i], pose = poses[i];
      c.globalCompositeOperation = 'lighter';
      for (const g of v.after) drawFighterAt(c, i, g.x, g.y, g.pose, g.facing, skins[i].fx, 0.42 * (1 - g.t / 15));
      if (f.meter >= 100 && f.hp > 0 || (f.state === 'attack' && f.move && f.move.special)) {
        drawGlow(c, xs[i], G + ys[i] - 110, 170, f.def.c.fx, 0.3 + Math.sin(time * 0.3) * 0.08);
        // outline flare
        drawFighterAt(c, i, xs[i] - 4, ys[i] - 3, pose, f.facing, skins[i].fx, 0.28);
        drawFighterAt(c, i, xs[i] + 4, ys[i] - 3, pose, f.facing, skins[i].fx, 0.28);
      }
      c.globalCompositeOperation = 'source-over';
      const jitter = match.hitstop > 0 && (f.state === 'hit' || f.state === 'blockstun' || f.state === 'airhit') ? (time % 2 ? 5 : -5) : 0;
      drawFighterAt(c, i, xs[i] + jitter, ys[i], pose, f.facing, skins[i].img);
      if (f.flash > 0) drawFighterAt(c, i, xs[i] + jitter, ys[i], pose, f.facing, skins[i].white, Math.min(0.5, f.flash / 13));
      if (f.state === 'attack') { drawTongue(c, f, xs[i]); drawSwoosh(c, f, xs[i], ys[i]); }
    }
    for (const p of match.proj) drawProjectile(c, p, a);

    for (const p of parts) {
      const k = p.t / p.max;
      if (p.k === 'dust') {
        drawGlow(c, p.x, p.y, p.r * (1.3 + k * 1.4), '#b8a8a4', 0.34 * (1 - k));
        continue;
      }
      if (p.k === 'debris') {
        c.save();
        c.translate(p.x, p.y); c.rotate(p.a);
        c.globalAlpha = Math.min(1, (1 - k) * 2.5);
        c.fillStyle = '#5b4c55'; c.strokeStyle = OUT; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-p.r, -p.r * 0.5); c.lineTo(p.r * 0.7, -p.r); c.lineTo(p.r, p.r * 0.6); c.lineTo(-p.r * 0.4, p.r); c.closePath(); c.fill(); c.stroke();
        c.restore();
        continue;
      }
      c.globalCompositeOperation = 'lighter';
      if (p.k === 'spark') {
        c.strokeStyle = p.color; c.lineWidth = 4.5 * (1 - k); c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); c.stroke();
      } else if (p.k === 'flash') drawGlow(c, p.x, p.y, p.r * (0.6 + k), p.color, 1 - k);
      else if (p.k === 'star') {
        c.fillStyle = p.color; c.globalAlpha = 1 - k;
        for (let j = 0; j < 4; j++) {
          const ang = p.a + j * 1.5708, len = p.r * (j % 2 ? 0.55 : 1) * (0.5 + k);
          c.beginPath(); c.moveTo(p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len);
          c.lineTo(p.x + Math.cos(ang + 1.5708) * 9 * (1 - k), p.y + Math.sin(ang + 1.5708) * 9 * (1 - k));
          c.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
          c.lineTo(p.x + Math.cos(ang - 1.5708) * 9 * (1 - k), p.y + Math.sin(ang - 1.5708) * 9 * (1 - k));
          c.fill();
        }
        c.globalAlpha = 1;
      } else if (p.k === 'ring' || p.k === 'floorring') {
        c.strokeStyle = p.color || '#ffe9d0'; c.globalAlpha = 1 - k; c.lineWidth = 8 * (1 - k);
        c.beginPath();
        if (p.k === 'ring') c.arc(p.x, p.y, p.r * k + 8, 0, 7);
        else c.ellipse(p.x, p.y, p.r * easeOut(k), p.r * 0.16 * easeOut(k), 0, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
      } else drawGlow(c, p.x, p.y, (p.r || 9) * (1 - k * 0.6), p.color, 0.8 * (1 - k));
      c.globalCompositeOperation = 'source-over';
    }
    for (const p of pops) {
      c.globalAlpha = Math.min(1, (50 - p.t) / 14);
      text(c, p.text, clamp(p.x, cx - 420, cx + 420), p.y - p.t * 0.5, 34 * (p.t < 6 ? 1.6 - p.t / 10 : 1), p.color);
      c.globalAlpha = 1;
    }
    c.restore();
    drawVignette(c);
    if (lines > 0) {
      // speed lines while a super is charging
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = match.f[superBanner ? superBanner.side : 0].def.c.fx;
      c.globalAlpha = 0.35 * Math.min(1, lines / 15);
      for (let i = 0; i < 38; i++) {
        const ang = (i / 38) * 6.283 + Math.random() * 0.1, r = 330 + Math.random() * 180;
        c.beginPath();
        c.moveTo(640 + Math.cos(ang) * r, 360 + Math.sin(ang) * r * 0.62);
        c.lineTo(640 + Math.cos(ang - 0.012) * 900, 360 + Math.sin(ang - 0.012) * 900);
        c.lineTo(640 + Math.cos(ang + 0.012) * 900, 360 + Math.sin(ang + 0.012) * 900);
        c.fill();
      }
      c.restore();
    }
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
