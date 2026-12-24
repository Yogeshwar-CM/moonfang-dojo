/* Painted arenas with a perspective floor, parallax and drifting atmosphere. */
const BG_W = 1800, BG_H = 900, BG_X = -260;
// floor: where the ground plane begins in the painting; feet: where fighters stand on it.
const ARENA = {
  rooftop: { floor: 0.66, feet: 0.83, reflect: 0.12 },
  shrine: { floor: 0.79, feet: 0.88, reflect: 0 },
  market: { floor: 0.76, feet: 0.87, reflect: 0.2 },
  foundry: { floor: 0.73, feet: 0.87, reflect: 0.1 }
};

const glowCache = new Map();
function glow(color) {
  let cv = glowCache.get(color);
  if (cv) return cv;
  cv = makeCanvas(128, 128);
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

function makeStage(id, res) {
  const cfg = ARENA[id];
  const rnd = MF.rng(id.length * 977 + id.charCodeAt(0));
  const paint = makeCanvas(BG_W * res, BG_H * res);
  const pc = paint.getContext('2d');
  pc.imageSmoothingQuality = 'high';
  pc.drawImage(Assets.bg[id], 0, 0, paint.width, paint.height);

  const top = MF.GROUND - cfg.feet * BG_H;           // where the painting starts on screen
  const floorY = top + cfg.floor * BG_H;
  const motes = [];
  for (let i = 0; i < 80; i++) motes.push({ x: rnd() * 1800 - 260, y: rnd() * 700, s: 0.4 + rnd(), p: rnd() * 6.28 });

  const slice = (c, y, h, p, camX) => {
    const sy = (y - top) * res;
    const sh = Math.min(paint.height - sy, h * res);
    if (sh > 0) c.drawImage(paint, 0, sy, paint.width, sh, BG_X - camX * p, y, BG_W, sh / res + 0.8);
  };

  return {
    id, reflect: cfg.reflect,
    draw(c, camX, t) {
      c.fillStyle = '#05030c';
      c.fillRect(-100, -100, 1480, 920);
      slice(c, Math.max(top, -40), floorY - Math.max(top, -40), 0.45, camX);
      // The floor scrolls faster the closer it is, which reads as real depth.
      for (let y = floorY; y < 760; y += 5) {
        const k = (y - floorY) / (MF.GROUND - floorY);
        slice(c, y, 5, Math.min(1.14, 0.45 + 0.55 * k), camX);
      }
      c.save();
      c.translate(-camX * 0.8, 0);
      c.globalCompositeOperation = 'lighter';
      if (id === 'shrine') {
        for (let i = 0; i < 4; i++) {
          c.save();
          c.translate(980 + i * 110, -60);
          c.rotate(0.55 + i * 0.05);
          c.globalAlpha = 0.05 + 0.03 * Math.sin(t * 0.018 + i * 1.7);
          c.fillStyle = '#ffe9b0';
          c.fillRect(-18 - i * 5, 0, 36 + i * 10, 900);
          c.restore();
        }
      }
      if (id === 'foundry') {
        drawGlow(c, 330, 520, 260, '#ff5a10', 0.16 + 0.07 * Math.sin(t * 0.07));
        drawGlow(c, 960, 520, 260, '#ff5a10', 0.16 + 0.07 * Math.sin(t * 0.09 + 2));
      }
      for (const m of motes) {
        if (id === 'foundry') {
          const y = 660 - ((m.y + t * m.s * 1.7) % 660);
          drawGlow(c, m.x + Math.sin(t * 0.03 + m.p) * 16, y, 3 + m.s * 5, '#ffa030', clamp(y / 500, 0, 1));
        } else if (id === 'market') {
          if (m.s < 0.9) continue;
          const y = 520 - ((m.y + t * m.s * 0.35) % 560);
          drawGlow(c, m.x + Math.sin(t * 0.012 + m.p) * 30, y, 5 + m.s * 5, '#ffb050', 0.45);
        } else if (id === 'rooftop' && m.s > 1.05) {
          const x = m.x + Math.sin(t * 0.012 * m.s + m.p) * 46, y = 380 + (m.y % 240) + Math.cos(t * 0.017 + m.p) * 22;
          drawGlow(c, x, y, 4 + m.s * 3, '#c8ff7a', 0.3 + 0.3 * Math.sin(t * 0.05 + m.p));
        }
      }
      c.globalCompositeOperation = 'source-over';
      if (id === 'shrine' || id === 'rooftop') {
        const count = id === 'shrine' ? 46 : 16;
        c.fillStyle = id === 'shrine' ? '#ffc2d6' : '#e3a9d8';
        for (let i = 0; i < count; i++) {
          const m = motes[i];
          const x = ((m.x + t * m.s * 1.1 + Math.sin(t * 0.02 + m.p) * 34 + 2100) % 1900) - 310;
          const y = (m.y + t * m.s * 0.75) % 700;
          c.beginPath();
          c.ellipse(x, y, 4.5 * m.s + 1, (2.6 * m.s) * Math.abs(Math.sin(t * 0.05 * m.s + m.p)) + 0.6, t * 0.03 * m.s + m.p, 0, 7);
          c.fill();
        }
      }
      c.restore();
    }
  };
}

/* Darkened corners, painted once. */
let vignetteCanvas = null;
function drawVignette(c) {
  if (!vignetteCanvas) {
    vignetteCanvas = makeCanvas(640, 360);
    const v = vignetteCanvas.getContext('2d');
    const g = v.createRadialGradient(320, 190, 150, 320, 180, 390);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(3,1,10,0.55)');
    v.fillStyle = g;
    v.fillRect(0, 0, 640, 360);
  }
  c.drawImage(vignetteCanvas, 0, 0, 1280, 720);
}
