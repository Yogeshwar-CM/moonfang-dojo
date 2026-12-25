// Contact sheets of real fight situations, for judging animation by eye. Load on dist/debug.html.
window.look = (cols, z) => {
  let c = document.getElementById('look'); if (!c) { c = document.createElement('canvas'); c.id = 'look'; c.width = 1800; c.height = 970; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#000'; document.body.appendChild(c); }
  const D = __dbg, g = c.getContext('2d'), cv = D.R3.debug().W.renderer.domElement; g.fillStyle = '#000'; g.fillRect(0, 0, 1800, 970); g.font = '12px sans-serif'; let n = 0; z = z || 1.5; const w = 1800 / cols, h = Math.floor(w * 0.6);
  const L = {
    grab(note) { const m = D.fight.match, sw = cv.width / z, sh = sw * h / w, ax = D.fight.view.project((m.f[0].x + m.f[1].x) / 2, -120)[0] / 1280 * cv.width; g.drawImage(cv, Math.max(0, Math.min(cv.width - sw, ax - sw / 2)), cv.height - sh - 10, sw, sh, (n % cols) * w, Math.floor(n / cols) * h, w - 2, h - 2); g.fillStyle = '#ff0'; g.fillText((note ? note + ': ' : '') + m.f.map((f) => f.state + ' ' + f.t).join(' | '), (n % cols) * w + 4, Math.floor(n / cols) * h + 13); n++; },
    async open(a, b, st, gap) { await D.stage(a, b, st); D.step(110, null, null); this.gap(gap || 150); },
    gap(x) { const m = D.fight.match; m.f[0].x = -x / 2; m.f[1].x = x / 2; m.f[0].meter = 100; m.f[0].hp = m.f[0].maxHp; m.f[1].hp = m.f[1].maxHp; m.timer = 3600; D.step(12, null, null); },
    calm() { for (let i = 0; i < 40 && D.fight.match.f.some((f) => f.state !== 'idle'); i++) D.step(6, null, null); },
    // press keys for one step, then show stills every `every` steps
    move(name, keys, count, every, pre, foe) { D.step(pre == null ? 1 : pre, keys.down ? { down: true } : null, foe); D.step(1, keys, foe); for (let i = 0; i < count; i++) { D.step(every, null, foe); this.grab(i ? '' : name); } }
  };
  return L;
};
