// Milliseconds per drawn frame, waiting for the graphics chip each time.
window.speed = function (n, w) {
  const { W } = __dbg.R3.debug(), gl = W.renderer.getContext(), px = new Uint8Array(4), v = __dbg.fight.view, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), t = [];
  for (let i = 0; i < 4; i++) { v.draw(1, 1 / 60); sync(); }
  let cpu = 0; for (let i = 0; i < (n || 20); i++) { const a = performance.now(); v.draw(1, 1 / 60); const b = performance.now(); sync(); cpu += b - a; t.push(performance.now() - a); }
  t.sort((a, b) => a - b); return { ms: +t[t.length >> 1].toFixed(1), cpu: +(cpu / t.length).toFixed(1), tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls };
};
