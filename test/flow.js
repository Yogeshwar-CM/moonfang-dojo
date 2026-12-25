// Plays whole modes by keyboard on dist/debug.html. Load it as a script there, then run flow('cup'), flow('surv', 6) or flow('vs').
// A background tab gets no animation frames, so the test brings its own clock: every frame counts as 1/60 s.
{
  const ch = new MessageChannel(), q = [], px = new Uint8Array(4); let clock = performance.now(), n = 0;
  ch.port1.onmessage = () => { const f = q.splice(0), W = __dbg.R3.debug().W, draw = n++ % 12 === 0; clock += 1000 / 60; W.skip = !draw; for (const x of f) x(clock); W.skip = false; if (draw) W.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px); };
  window.requestAnimationFrame = (f) => { if (q.push(f) === 1) { if (n % 90 === 89) { n++; setTimeout(() => ch.port2.postMessage(0), 30); } else ch.port2.postMessage(0); } return 0; };
  window.nextFrames = (n) => new Promise((r) => { const g = () => (n-- > 0 ? requestAnimationFrame(g) : r()); g(); });
  addEventListener('blur', (e) => e.stopImmediatePropagation(), true);
}
window.flow = async function (mode, rounds, o) {
  o = o || {};
  const D = __dbg, log = window.T = [], wait = (ms) => nextFrames(Math.ceil(ms / 16.7));
  const until = async (fn, ms) => { const t = performance.now(); while (!fn()) { if (performance.now() - t > ms) return false; await wait(40); } return true; };
  const key = (t, code) => dispatchEvent(new KeyboardEvent('key' + t, { code, bubbles: true }));
  const click = async (id) => { const ok = await until(() => { const e = document.getElementById(id); return e && !e.disabled; }, 9000); if (!ok) throw new Error('no button ' + id + ' on ' + D.screen); const e = document.getElementById(id), s = e.textContent; e.click(); return s; };
  if (o.p1) D.pick.p1 = o.p1; if (o.p2) D.pick.p2 = o.p2;
  D.startMode(mode);
  for (let k = 0; k < (rounds || 99); k++) {
    if (D.screen === 'ladder') await click('l-go');
    let t = performance.now();
    if (!await until(() => D.screen === 'fight' || D.screen === 'pause', 40000)) { log.push('STUCK on ' + D.screen); break; }
    const load = Math.round(performance.now() - t), foe = D.fight.match.f[1].def.id, lose = o.loseAt === k; t = performance.now();
    while ((D.screen === 'fight' || D.screen === 'pause') && performance.now() - t < 90000) {
      if (D.screen === 'pause') { D.resume(); window.paused = (window.paused || 0) + 1; }
      const m = D.fight.match, a = m.f[0], b = m.f[1];
      if (m.phase === 'fight') {
        if (lose) a.hp = Math.min(a.hp, 1); else { a.hp = Math.max(a.hp, a.maxHp * 0.5); b.hp = Math.min(b.hp, o.hp || 1); }
        const dx = b.x - a.x, dir = dx > 0 ? 'KeyD' : 'KeyA';
        if (!lose) { key('down', dir); if (Math.abs(dx) < 190) { const c = ['KeyJ', 'KeyK', 'KeyU', 'KeyI', 'KeyL', 'KeyO'][k % 6]; key('down', c); await wait(50); key('up', c); } await wait(50); key('up', dir); }
      }
      await wait(30);
    }
    if (!await until(() => D.screen === 'result', 4000)) { log.push('NO RESULT vs ' + foe + ' on ' + D.screen); break; }
    await wait(900);
    const title = document.querySelector('#ui h2').textContent, last = document.getElementById('r-0').textContent;
    log.push([k + 1, foe, 'load ' + load, 'fight ' + Math.round(performance.now() - t), title, last, 'gfx ' + D.gfx[0], 'mem ' + JSON.stringify(D.R3.debug().W.renderer.info.memory)].join(' | '));
    if (last === 'MAIN MENU') { await click('r-0'); await wait(500); log.push('back on ' + D.screen); break; }
    if (k + 1 < (rounds || 99)) { await click('r-0'); await wait(150); }
  }
  log.push('DONE errors: ' + JSON.stringify(window.__errors)); window.TD = true; return log;
};
