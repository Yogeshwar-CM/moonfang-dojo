/* The 2D layer on top of the 3D view: health bars, announcements, combo counters. */
const FONT = 'Impact, "Arial Narrow Bold", "Helvetica Neue", "Arial Black", sans-serif';
const OUT = '#0b0914';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t);

/* Portrait art of the fighters. */
const Portraits = {
  img: {},
  load(base) { return Promise.all(MF.FIGHTERS.map((f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { this.img[f.id] = i; ok(); }; i.onerror = () => no(new Error('portrait ' + f.id)); i.src = base + 'portraits/' + f.id + '.webp' + R3.VER; }))); }
};
function makePortrait(def, size, alt) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(Portraits.img[def.id], 0, 0, size, size);
  if (alt) { g.globalCompositeOperation = 'color'; g.globalAlpha = 0.45; g.fillStyle = '#4a7bff'; g.fillRect(0, 0, size, size); }
  return c;
}

function createHud(match, opts, project) {
  const same = match.f[0].def.id === match.f[1].def.id;
  const portraits = [makePortrait(match.f[0].def, 192, false), makePortrait(match.f[1].def, 192, same)];
  const vis = [0, 1].map(() => ({ ghost: match.f[0].maxHp, combo: 0, comboT: 0, comboDmg: 0 }));
  let pops = [], lines = 0, time = 0, announce = null, superBanner = null;

  const say = (text, sub, frames, color) => { announce = { text, sub, t: 0, max: frames, color: color || '#ffd23f' }; };

  function handle(e) {
    switch (e.t) {
      case 'round':
        say(opts.survival ? 'WAVE ' + opts.survival : 'ROUND ' + e.n, null, 60);
        pops = [];
        vis.forEach((v, i) => { v.ghost = match.f[i].hp; v.combo = 0; v.comboT = 0; });
        break;
      case 'fight': say('FIGHT!', null, 34, '#ff5a4a'); break;
      case 'counter': pops.push({ x: e.x, y: e.y - 30, text: 'COUNTER!', t: 0, color: '#ff5a4a' }); break;
      case 'wall': pops.push({ x: e.x * 0.9, y: e.y - 90, text: 'WALL BOUNCE', t: 0, color: '#ffd23f' }); break;
      case 'super': superBanner = { side: e.side, name: e.name, t: 0 }; lines = 40; break;
      case 'ko': say('K.O.', null, 120, '#ff3b47'); break;
      case 'timeup': say('TIME', null, 90); break;
    }
  }

  function update() {
    time++;
    for (const e of match.events) handle(e);
    for (let i = 0; i < 2; i++) {
      const f = match.f[i], v = vis[i];
      v.ghost = f.hp > v.ghost ? f.hp : Math.max(f.hp, v.ghost - (f.combo > 0 && (f.state === 'hit' || f.state === 'airhit') ? 1 : 7));
      if (f.combo >= 2) { v.combo = f.combo; v.comboDmg = f.comboDmg; v.comboT = 70; } else if (v.comboT > 0) v.comboT--;
    }
    pops = pops.filter((p) => ++p.t < 50);
    if (lines > 0) lines--;
    if (announce && ++announce.t >= announce.max) announce = null;
    if (superBanner && ++superBanner.t >= 46) superBanner = null;
  }

  function drawPops(c) {
    for (const p of pops) {
      const s = project(p.x, p.y);
      c.globalAlpha = Math.min(1, (50 - p.t) / 14);
      text(c, p.text, clamp(s[0], 160, 1120), clamp(s[1], 150, 600) - p.t * 0.5, 34 * (p.t < 6 ? 1.6 - p.t / 10 : 1), p.color);
      c.globalAlpha = 1;
    }
    if (lines > 0 && superBanner) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = match.f[superBanner.side].def.c.fx;
      c.globalAlpha = 0.16 * Math.min(1, lines / 15);
      for (let i = 0; i < 34; i++) {
        const ang = (i / 34) * 6.283 + Math.random() * 0.1, r = 420 + Math.random() * 180;
        c.beginPath();
        c.moveTo(640 + Math.cos(ang) * r, 360 + Math.sin(ang) * r * 0.62);
        c.lineTo(640 + Math.cos(ang - 0.008) * 900, 360 + Math.sin(ang - 0.008) * 900);
        c.lineTo(640 + Math.cos(ang + 0.008) * 900, 360 + Math.sin(ang + 0.008) * 900);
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
  }

  return {
    update,
    draw(c) { drawPops(c); drawHUD(c); }
  };
}
