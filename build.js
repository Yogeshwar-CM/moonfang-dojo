// Bundles the 3D renderer and the game into one page. Run: node build.js
const fs = require('fs'), path = require('path'), esbuild = require('esbuild');
const dir = __dirname, read = (p) => fs.readFileSync(path.join(dir, p), 'utf8');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (fs.statSync(path.join(d, e.name)).isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)])).sort();
const ver = files(path.join(dir, 'assets')).reduce((h, f) => h.update(fs.readFileSync(f)), require('crypto').createHash('sha1')).digest('hex').slice(0, 8);
const r3 = esbuild.buildSync({ entryPoints: [path.join(dir, 'src3d/render3d.js')], bundle: true, write: false, minify: true, format: 'iife', globalName: 'R3', target: 'es2020', define: { __VER__: JSON.stringify('?v=' + ver) }, legalComments: 'none' }).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const code = ['data', 'atlas', 'engine', 'ai', 'render', 'audio', 'main'].map((n) => read('src/' + n + '.js')).join('\n');
new Function('R3', code); // syntax check
const page = read('src/page.html');
const fill = (c) => page.replace('/*__R3__*/', () => r3).replace('/*__CODE__*/', () => c);
const icon = "<link rel=\"icon\" href=\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>\u{1F977}</text></svg>\">";
const doc = (h) => '<!doctype html>\n<html lang="en">\n' + h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + icon);
// GitHub Pages serves this one.
fs.writeFileSync(path.join(dir, 'index.html'), doc(fill(code)));
// Local test page with hooks for the automated checks.
const hook = `
window.__errors = window.__errors || [];
window.__dbg = { get fight() { return fight; }, set fight(v) { fight = v; }, get screen() { return screen; }, get run() { return run; }, get pick() { return pick; }, get gfx() { return [gfxLevel, GFX[gfxLevel], prefs.gfx]; }, set gfxLevel(v) { gfxLevel = v; applyGfx(); },
  tick, resume, pause, MF, resize, show, titleScreen, selectScreen, startFight, startMode, openFight, resultScreen, press, release, showView, R3, prefs, stop(v) { boot.stopped = v !== false; },
  // start any fight and hold it still for inspection
  async stage(a, b, st, o) { boot.stopped = true; const match = MF.createMatch({ p1: MF.byId(a), p2: MF.byId(b), rounds: 2, time: 60 }); const f = { demo: false, match, ai0: MF.createAI('hard', 5), ai: MF.createAI('hard', 7), over: false, overT: 0 }; run = run || { mode: 'vs', stage: st }; await openFight(f, st, Object.assign({ label: 'TEST' }, o)); show('fight', ''); },
  // advance n steps: inp = object of held keys for player one, 'ai' for bots, null for nothing
  step(n, inp, inp2) { const m = fight.match, E = MF.emptyInput, mk = (i, ai, s) => i === 'ai' ? ai.think(m, s) : Object.assign(E(), i || {}); const W3 = R3.debug().W; for (let i = 0; i < n; i++) { W3.skip = i < n - 1; MF.stepMatch(m, mk(inp, fight.ai0, 0), mk(inp2, fight.ai, 1)); fight.renderer.update(); m.events.length = 0; fight.view.draw(1, 1 / 60); } ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(canvas.width / 1280, 0, 0, canvas.width / 1280, 0, 0); fight.hud.draw(ctx); return m.f.map((f) => [f.state, f.t, f.move && f.move.key, Math.round(f.x)]).concat([m.phase, m.phaseT]); },
  // contact sheet of n stills taken every k steps
  strip(n, k, inp, inp2, cols, crop) { let c = document.getElementById('strip'); if (!c) { c = document.createElement('canvas'); c.id = 'strip'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#000'; document.body.appendChild(c); } const w = Math.floor(1800 / cols), h = Math.round(w * 9 / 16); c.width = w * cols; c.height = h * Math.ceil(n / cols); const g = c.getContext('2d'); g.font = '13px sans-serif'; for (let i = 0; i < n; i++) { const r = this.step(k, inp, inp2), z = crop || 1, sw = glCanvas.width / z, sh = glCanvas.height / z; g.drawImage(glCanvas, (glCanvas.width - sw) / 2, (glCanvas.height - sh) * 0.62, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h); g.fillStyle = '#ff0'; g.fillText(r[0].slice(0, 3).join(' ') + ' | ' + r[1].slice(0, 3).join(' '), (i % cols) * w + 4, Math.floor(i / cols) * h + 14); } return 'ok'; },
  unstrip() { const c = document.getElementById('strip'); if (c) c.remove(); }, setTouch(v) { touchMode = v; resize(); updateTouch(); } };`;
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist/debug.html'), doc(fill(code + hook)).replace('<script>', () => '<script>window.MF_BASE="../assets/";window.__errors=[];addEventListener("error",(e)=>__errors.push(String(e.message)+" @"+e.lineno));addEventListener("unhandledrejection",(e)=>__errors.push("promise "+(e.reason&&e.reason.stack||e.reason)));</script>\n<script>'));
console.log('built', (fs.statSync(path.join(dir, 'index.html')).size / 1024).toFixed(0) + ' KB');
