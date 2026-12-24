/* Parallax arenas. Static layers are painted once; only small details animate. */
const LW = 1900, LX = -310;

function canvasLayer(res) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(LW * res);
  cv.height = Math.round(760 * res);
  const c = cv.getContext('2d');
  c.scale(res, res);
  c.translate(-LX, 0);
  return { cv, c };
}

function vgrad(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

const glowCache = new Map();
function glow(color) {
  let cv = glowCache.get(color);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.25, color + 'aa');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  glowCache.set(color, cv);
  return cv;
}
function drawGlow(c, x, y, r, color, alpha) {
  const a = c.globalAlpha;
  c.globalAlpha = a * (alpha == null ? 1 : alpha);
  c.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
  c.globalAlpha = a;
}

function floor(c, rnd, top, cols, line, style) {
  c.fillStyle = vgrad(c, top, 760, cols);
  c.fillRect(LX, top, LW, 760 - top);
  c.strokeStyle = line;
  c.lineWidth = 2;
  if (style !== 'grate') {
    let y = top, step = 9;
    while (y < 760) { c.beginPath(); c.moveTo(LX, y); c.lineTo(LX + LW, y); c.stroke(); y += step; step *= 1.45; }
    for (let x = -1500; x <= 2800; x += 110) {
      c.beginPath();
      c.moveTo(640 + (x - 640) * 0.62, top);
      c.lineTo(640 + (x - 640) * 1.55, 760);
      c.stroke();
    }
  } else {
    for (let x = -1500; x <= 2800; x += 34) {
      c.beginPath();
      c.moveTo(640 + (x - 640) * 0.62, top);
      c.lineTo(640 + (x - 640) * 1.55, 760);
      c.stroke();
    }
    for (const y of [top + 28, top + 75]) { c.lineWidth = 7; c.beginPath(); c.moveTo(LX, y); c.lineTo(LX + LW, y); c.stroke(); }
  }
  for (let i = 0; i < 500; i++) {
    const y = top + Math.pow(rnd(), 0.8) * (760 - top);
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
    c.fillRect(LX + rnd() * LW, y, 2 + rnd() * 16, 2);
  }
}

function roof(c, x, y, w, color, edge) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 26, y);
  c.quadraticCurveTo(x + w * 0.2, y - 8, x + w * 0.25, y - 34);
  c.lineTo(x + w * 0.75, y - 34);
  c.quadraticCurveTo(x + w * 0.8, y - 8, x + w + 26, y);
  c.closePath();
  c.fill();
  c.strokeStyle = edge; c.lineWidth = 3; c.stroke();
}

const PAINT = {
  rooftop(sky, far, near, rnd) {
    sky.fillStyle = vgrad(sky, 0, 640, ['#070a24', '#1b1650', '#4a2a78', '#a14d86']);
    sky.fillRect(LX, 0, LW, 760);
    for (let i = 0; i < 320; i++) {
      sky.globalAlpha = 0.25 + rnd() * 0.75;
      sky.fillStyle = '#ffffff';
      const s = rnd() < 0.93 ? 1.4 : 2.8;
      sky.fillRect(LX + rnd() * LW, rnd() * 380, s, s);
    }
    sky.globalAlpha = 1;
    drawGlow(sky, 940, 205, 290, '#b9c8ff', 0.55);
    sky.fillStyle = '#f4f1e2';
    sky.beginPath(); sky.arc(940, 205, 100, 0, 7); sky.fill();
    for (const [x, y, r] of [[905, 175, 22], [972, 232, 30], [960, 160, 11], [900, 240, 13]]) {
      sky.fillStyle = 'rgba(150,150,190,0.3)';
      sky.beginPath(); sky.arc(x, y, r, 0, 7); sky.fill();
    }
    for (const [layer, col, base, hMin, hVar, lit] of [[far, '#2a2260', 610, 120, 200, 0.5], [near, '#130f30', 632, 55, 130, 0.25]]) {
      let x = LX;
      while (x < LX + LW) {
        const w = 70 + rnd() * 100, h = hMin + rnd() * hVar;
        layer.fillStyle = col;
        layer.fillRect(x, base - h, w, h + 40);
        if (rnd() < 0.45) roof(layer, x, base - h, w, col, 'rgba(190,150,255,0.25)');
        for (let wy = base - h + 16; wy < base - 20; wy += 22) {
          for (let wx = x + 10; wx < x + w - 14; wx += 20) {
            if (rnd() < lit * 0.45) {
              layer.fillStyle = rnd() < 0.75 ? 'rgba(255,200,110,0.8)' : 'rgba(110,230,255,0.75)';
              layer.fillRect(wx, wy, 8, 11);
            }
          }
        }
        x += w + 6;
      }
    }
    // water tower
    near.fillStyle = '#0d0a22';
    near.fillRect(150, 390, 130, 100);
    near.fillRect(165, 490, 10, 140); near.fillRect(255, 490, 10, 140);
    near.beginPath(); near.moveTo(140, 390); near.lineTo(215, 345); near.lineTo(290, 390); near.fill();
    near.fillStyle = '#231a44';
    near.fillRect(LX, 560, LW, 80);
    near.fillStyle = '#3b2d68';
    near.fillRect(LX, 556, LW, 10);
    floor(near, rnd, 596, ['#3d3364', '#231c40', '#100c22'], 'rgba(10,8,24,0.55)');
    near.fillStyle = 'rgba(180,190,255,0.25)';
    near.fillRect(LX, 596, LW, 3);
  },
  market(sky, far, near, rnd) {
    sky.fillStyle = vgrad(sky, 0, 640, ['#1a1030', '#522048', '#b8472f', '#ffb35c']);
    sky.fillRect(LX, 0, LW, 760);
    drawGlow(sky, 420, 470, 320, '#ffd28a', 0.6);
    let x = LX;
    while (x < LX + LW) {
      const w = 130 + rnd() * 110, h = 170 + rnd() * 150;
      far.fillStyle = '#43203c';
      far.fillRect(x, 610 - h, w, h);
      roof(far, x, 610 - h, w, '#2c1228', 'rgba(255,170,110,0.45)');
      for (let wx = x + 14; wx < x + w - 30; wx += 40) {
        far.fillStyle = rnd() < 0.6 ? '#ffc56b' : '#6a2f46';
        far.fillRect(wx, 610 - h + 30, 24, 34);
        far.fillStyle = '#43203c';
        far.fillRect(wx + 11, 610 - h + 30, 3, 34);
      }
      x += w + 16;
    }
    x = LX + 40;
    const awn = ['#b5263c', '#1f6f6a', '#c98a1c', '#5a2f8c'];
    while (x < LX + LW) {
      const w = 210;
      near.fillStyle = '#261019';
      near.fillRect(x, 420, 12, 200); near.fillRect(x + w, 420, 12, 200);
      const col = awn[Math.floor(rnd() * 4)];
      for (let i = 0; i < 7; i++) {
        near.fillStyle = i % 2 ? col : '#f1dcc0';
        near.beginPath();
        near.moveTo(x + i * 32 - 4, 450);
        near.lineTo(x + i * 32 + 28, 450);
        near.arc(x + i * 32 + 12, 450, 16, 0, Math.PI);
        near.fill();
        near.fillRect(x + i * 32 - 4, 414, 32, 36);
      }
      near.fillStyle = '#3a1c22';
      near.fillRect(x + 12, 540, w - 12, 80);
      for (let i = 0; i < 16; i++) {
        near.fillStyle = ['#ff7a3c', '#ffd34d', '#8fd14f', '#e8486a'][Math.floor(rnd() * 4)];
        near.beginPath(); near.arc(x + 26 + rnd() * (w - 40), 534 + rnd() * 8, 9 + rnd() * 5, 0, 7); near.fill();
      }
      x += w + 90 + rnd() * 60;
    }
    near.strokeStyle = '#1a0a12'; near.lineWidth = 3;
    near.beginPath();
    for (let i = LX; i < LX + LW; i += 300) { near.moveTo(i, 170); near.quadraticCurveTo(i + 150, 250, i + 300, 170); }
    near.stroke();
    floor(near, rnd, 596, ['#6a3a34', '#3c1f24', '#1a0c12'], 'rgba(20,6,10,0.55)');
  },
  shrine(sky, far, near, rnd) {
    sky.fillStyle = vgrad(sky, 0, 640, ['#5f8fd6', '#a9b8e8', '#f6c6d4', '#ffe4c4']);
    sky.fillRect(LX, 0, LW, 760);
    drawGlow(sky, 640, 330, 340, '#fff4d8', 0.9);
    sky.fillStyle = '#fffaf0';
    sky.beginPath(); sky.arc(640, 330, 70, 0, 7); sky.fill();
    for (const [col, base, amp] of [['#9b8fc4', 470, 230], ['#776ca4', 540, 170]]) {
      far.fillStyle = col;
      far.beginPath();
      far.moveTo(LX, 640);
      let x = LX;
      while (x < LX + LW + 200) {
        const w = 220 + rnd() * 200;
        const peak = base - rnd() * amp;
        far.lineTo(x, base);
        far.lineTo(x + w / 2, peak);
        x += w;
      }
      far.lineTo(x, 640);
      far.fill();
    }
    // torii gate
    near.fillStyle = '#b8303a';
    near.fillRect(430, 290, 34, 330); near.fillRect(816, 290, 34, 330);
    near.fillRect(392, 338, 496, 24);
    near.fillStyle = '#8f1f2d';
    near.beginPath(); near.moveTo(358, 262); near.quadraticCurveTo(640, 300, 922, 262); near.lineTo(908, 296); near.quadraticCurveTo(640, 326, 372, 296); near.closePath(); near.fill();
    near.fillStyle = '#2b1620';
    near.fillRect(622, 312, 36, 30);
    for (const tx of [-90, 170, 1110, 1390]) {
      near.strokeStyle = '#4a2a32'; near.lineCap = 'round';
      near.lineWidth = 30; near.beginPath(); near.moveTo(tx, 620); near.quadraticCurveTo(tx + 20, 480, tx - 10, 390); near.stroke();
      near.lineWidth = 12; near.beginPath(); near.moveTo(tx + 6, 480); near.quadraticCurveTo(tx + 60, 440, tx + 90, 380); near.stroke();
      for (let i = 0; i < 260; i++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd());
        near.fillStyle = ['#ff9fc0', '#ffc3d8', '#f57aa6', '#ffe0ea'][Math.floor(rnd() * 4)];
        near.beginPath(); near.arc(tx + Math.cos(a) * r * 140, 340 + Math.sin(a) * r * 95, 6 + rnd() * 10, 0, 7); near.fill();
      }
    }
    floor(near, rnd, 596, ['#b7a8a6', '#7d6d78', '#453a48'], 'rgba(60,40,56,0.4)');
  },
  foundry(sky, far, near, rnd) {
    sky.fillStyle = vgrad(sky, 0, 640, ['#0d0709', '#22090c', '#4a140e', '#8a2a10']);
    sky.fillRect(LX, 0, LW, 760);
    for (let x = LX + 40; x < LX + LW; x += 330) {
      far.fillStyle = '#1c0e12';
      far.fillRect(x, 200, 180, 430);
      far.fillRect(x + 60, 60, 46, 150);
      far.fillStyle = '#ff7a1e';
      far.beginPath(); far.arc(x + 90, 470, 52, Math.PI, 0); far.lineTo(x + 142, 560); far.lineTo(x + 38, 560); far.fill();
      drawGlow(far, x + 90, 500, 150, '#ff6a1a', 0.65);
      far.fillStyle = '#1c0e12';
      for (let i = 0; i < 4; i++) far.fillRect(x + 48 + i * 26, 415, 9, 150);
      far.fillStyle = '#3a2026';
      for (let i = 0; i < 4; i++) far.fillRect(x - 5, 220 + i * 62, 190, 9);
    }
    for (const [y, t] of [[118, 34], [170, 18]]) {
      near.fillStyle = vgrad(near, y, y + t, ['#6b4a40', '#2c1a18']);
      near.fillRect(LX, y, LW, t);
      for (let x = LX; x < LX + LW; x += 190) { near.fillStyle = '#1a0d0d'; near.fillRect(x, y - 5, 16, t + 10); }
    }
    near.strokeStyle = '#140a0c'; near.lineWidth = 7;
    for (const x of [40, 250, 1010, 1240]) {
      const len = 260 + rnd() * 140;
      for (let y = 180; y < len; y += 22) { near.beginPath(); near.ellipse(x, y, (y / 22) % 2 ? 4 : 9, 13, 0, 0, 7); near.stroke(); }
    }
    floor(near, rnd, 596, ['#4b302c', '#261615', '#0e0808'], 'rgba(255,110,40,0.22)', 'grate');
    near.fillStyle = '#ff8a2a';
    near.fillRect(LX, 596, LW, 3);
  }
};

function makeStage(id, res) {
  const rnd = MF.rng(id.length * 977 + id.charCodeAt(0));
  const sky = canvasLayer(res), far = canvasLayer(res), near = canvasLayer(res);
  PAINT[id](sky.c, far.c, near.c, rnd);
  const motes = [];
  for (let i = 0; i < 70; i++) motes.push({ x: rnd() * 1800 - 260, y: rnd() * 640, s: 0.4 + rnd(), p: rnd() * 6.28 });
  const layer = (c, l, camX, p) => c.drawImage(l.cv, LX - camX * p, 0, LW, 760);

  return {
    id,
    draw(c, camX, t) {
      layer(c, sky, camX, 0.08);
      if (id === 'rooftop') {
        c.fillStyle = 'rgba(160,130,220,0.13)';
        for (let i = 0; i < 4; i++) {
          const x = ((i * 520 + t * (0.18 + i * 0.05)) % 2000) - 360;
          c.beginPath(); c.ellipse(x, 190 + i * 70, 220, 22, 0, 0, 7); c.fill();
        }
      }
      layer(c, far, camX, 0.3);
      layer(c, near, camX, 1);
      c.save();
      c.translate(-camX, 0);
      if (id === 'market') {
        for (let i = -1; i < 7; i++) {
          const x = i * 300 - 160 + 40, sway = Math.sin(t * 0.025 + i) * 9;
          for (const [ox, oy] of [[50, 202], [150, 212], [250, 200]]) {
            const lx = x + ox + sway, ly = oy + 14;
            c.globalCompositeOperation = 'lighter';
            drawGlow(c, lx, ly, 70, '#ff7a30', 0.45);
            c.globalCompositeOperation = 'source-over';
            c.fillStyle = '#e53b2c';
            c.beginPath(); c.ellipse(lx, ly, 19, 23, 0, 0, 7); c.fill();
            c.fillStyle = '#ffd37a';
            c.fillRect(lx - 9, ly - 24, 18, 5); c.fillRect(lx - 9, ly + 20, 18, 5);
            c.fillRect(lx - 1.5, ly + 25, 3, 13);
          }
        }
      }
      c.globalCompositeOperation = id === 'shrine' ? 'source-over' : 'lighter';
      for (const m of motes) {
        if (id === 'shrine') {
          const x = ((m.x + t * m.s * 0.9 + Math.sin(t * 0.02 + m.p) * 30 + 2100) % 1900) - 310;
          const y = (m.y + t * m.s * 0.7) % 640;
          c.fillStyle = '#ffb3cc';
          c.beginPath(); c.ellipse(x, y, 5 * m.s + 1, 3 * m.s, t * 0.03 * m.s + m.p, 0, 7); c.fill();
        } else if (id === 'foundry') {
          const y = 640 - ((m.y + t * m.s * 1.6) % 640);
          drawGlow(c, m.x + Math.sin(t * 0.03 + m.p) * 14, y, 4 + m.s * 5, '#ffa030', y / 640);
        } else if (m.s > 0.8) {
          const x = m.x + Math.sin(t * 0.012 * m.s + m.p) * 46, y = 330 + (m.y % 280) + Math.cos(t * 0.017 + m.p) * 22;
          drawGlow(c, x, y, 5 + m.s * 4, id === 'rooftop' ? '#c8ff7a' : '#ffd27a', 0.35 + 0.35 * Math.sin(t * 0.05 + m.p));
        }
      }
      c.globalCompositeOperation = 'source-over';
      if (id === 'foundry') {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.16 + Math.sin(t * 0.05) * 0.05;
        c.drawImage(glow('#ff5a10'), -500, 520, 2300, 300);
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();
    }
  };
}
