// The 3D view of a fight. Reads the simulation, never changes it.
import * as THREE from 'three';
import { World, VER } from './world.js';
import { FX } from './fx.js';
import { loadModel, Fighter3D, furIndex } from './fighter.js';
import { loadClips, Animator } from './anim.js';
import { LOOK } from './looks.js';
import rooftop from './stages/rooftop.js';
import market from './stages/market.js';
import shrine from './stages/shrine.js';
import foundry from './stages/foundry.js';

// each arena's own light colours, softened, facing the fighters
const FILL = { rooftop: 2.6, market: 1.3, shrine: 1.0, foundry: 2.2 }, fc = new THREE.Color();
function setFill(u, st, look) { fc.set(st.hemi.sky); const k = Math.max(fc.r, fc.g, fc.b) || 1; u.fillCol.value.copy(fc).multiplyScalar(0.55 / k).addScalar(0.28); fc.set(st.key.color); u.fillCol.value.lerp(fc, 0.3).multiplyScalar((FILL[W.stageId] || 1) * (look && look.fill || 1)); }
const PPM = 125, V = THREE.Vector3, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const a1 = new V(), a2 = new V(), a3 = new V();
let W = null, fx = null, base = 'assets/', clips = null, quality = 'high', texSize = 2048;
const models = new Map(), ready = new Map(), bodies = [], order = [];
const HUE = { kaze: 0x8a1f2c, vex: 0x6a2f8f, bronk: 0x1f4f7a, sable: 0x8f2f3f, pip: 0x9a5a1a, nyx: 0x7a2430, ashfang: 0x2f5a8a };

export function supported() { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); return !!(g && g.getExtension('EXT_color_buffer_float') || g && g.getExtension('EXT_color_buffer_half_float')); } catch (e) { return false; } }
export function init(canvas, opts) {
  base = opts.base; quality = opts.quality; texSize = opts.texSize || 2048;
  W = new World(canvas, { base, quality, stages: { rooftop, market, shrine, foundry } }); fx = new FX(W, quality); W.setSize(opts.w, opts.h); return W;
}
export const setSize = (w, h) => { if (W && (W.w !== w || W.h !== h)) W.setSize(w, h); };
export function setQuality(q) { if (!W || q === quality) return; quality = q; W.setQuality(q); for (const b of bodies) if (b) fur(b.body); }
const fur = (body) => { if (!body.fur) return; const n = { high: 14, medium: 9, low: 0 }[quality]; body.fur.visible = n > 0; body.fur.geometry.instanceCount = Math.max(1, n); body.u.shells.value = Math.max(1, n); };

async function texture(url, srgb) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const blob = await r.blob(); let bmp;
  const o = texSize < 2048 ? { resizeWidth: texSize, resizeHeight: texSize, resizeQuality: 'high' } : undefined;
  try { bmp = await createImageBitmap(blob, o); } catch (e) { bmp = await createImageBitmap(blob); }
  if (bmp.width > texSize) { const c = document.createElement('canvas'); c.width = c.height = texSize; c.getContext('2d').drawImage(bmp, 0, 0, texSize, texSize); bmp.close(); bmp = c; }
  const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = quality === 'low' ? 2 : 8; t.needsUpdate = true; return t;
}
export function loadFighter(id) {
  if (!models.has(id)) { const d = base + 'fighters/' + id + '/', p = Promise.all([loadModel(d + 'model.mfm' + VER), texture(d + 'color.webp' + VER, true), texture(d + 'normal.webp' + VER), texture(d + 'orm.webp' + VER)]).then(([model, color, normal, orm]) => { if (LOOK[id].fur) furIndex(model, normal.image); const m = { id, model, maps: { color, normal, orm } }; ready.set(id, m); return m; }); p.catch(() => models.delete(id)); models.set(id, p); }
  const i = order.indexOf(id); if (i >= 0) order.splice(i, 1); order.push(id); return models.get(id);
}
// Keep only a few fighters in video memory.
function trim(keep) { while (order.length > 4) { const id = order.find((x) => !keep.includes(x)); if (!id) return; order.splice(order.indexOf(id), 1); models.delete(id); const m = ready.get(id); ready.delete(id); if (m) { for (const k in m.maps) { m.maps[k].dispose(); if (m.maps[k].image.close) m.maps[k].image.close(); } m.model.geometry.dispose(); } } }

function setBody(slot, id, def, mirror) {
  const cur = bodies[slot]; if (cur && cur.id === id && cur.mirror === mirror && cur.src === ready.get(id)) { cur.an.dirty = true; cur.an.rootX = null; return cur; }
  if (cur) { W.scene.remove(cur.body.root); cur.body.root.traverse((o) => { if (o.material && !o.material.map) o.material.dispose && o.material.dispose(); if (o.geometry && o.geometry !== cur.src.model.geometry) o.geometry.dispose(); }); cur.body.mesh.material.dispose(); if (cur.body.fur) { cur.body.fur.material.dispose(); cur.body.fur.geometry.dispose(); } cur.body.skeleton.dispose(); }
  const m = ready.get(id), body = new Fighter3D(m.model, m.maps, LOOK[id], clips); fur(body); if (mirror) { body.u.hueMix.value = 0.92; body.u.hueTo.value.set(HUE[id]); }
  W.scene.add(body.root); return bodies[slot] = { id, mirror, src: m, body, an: new Animator(body, def) };
}
let job = Promise.resolve(), stageShown = null;
// Load everything a fight needs. ids: 1 or 2 fighters.
export function prepare(ids, stageId, onStep) {
  let done = 0; const list = [clips ? null : loadClips(base + 'motion/clips.bin' + VER).then((c) => { clips = c; }), ...ids.map(loadFighter), W.cache.has(stageId) ? null : W.buildStage(stageId).then((s) => { W.cache.set(stageId, s); })].filter(Boolean), step = (x) => { done++; if (onStep) onStep(done / list.length); return x; };
  return Promise.all(list.map((p) => p.then(step)));
}
export const warm = (id) => loadFighter(id).catch(() => {});

function limbEdge(an, name, look, gear, inner, outer) { // the edge that draws the glowing sweep
  const side = name.endsWith('L') ? 'L' : 'R'; const g = gear && gear[side];
  if (g && /Hand/.test(name)) { const t = g.userData.free || g; t.updateWorldMatrix(true, false); const tip = g.userData.free ? 0.42 : g.userData.tip; outer.set(0, 0, tip).applyMatrix4(t.matrixWorld); inner.set(0, 0, tip * 0.28).applyMatrix4(t.matrixWorld); if (g.userData.two) { a3.set(0, 0, -tip).applyMatrix4(t.matrixWorld); if (Math.abs(a3.x - an.b.root.position.x) > Math.abs(outer.x - an.b.root.position.x)) outer.copy(a3); } return; }
  const lower = name.startsWith('Hand') ? 'Fore' + side : name.startsWith('Foot') ? 'Shin' + side : name; an.point(lower, inner, false); an.point(name, outer, !name.startsWith('Foot')); inner.lerp(outer, 0.35); if (name.startsWith('Foot')) an.point('Toe' + side, outer, false);
}

// Vex keeps the war fans folded and snaps them open for strikes, blocks and poses.
function foldFans(gear, b, open, dt) { if (!gear || !gear.R || !gear.R.userData.fold) return; b.fan = b.fan == null ? 0 : b.fan + ((open ? 1 : 0) - b.fan) * Math.min(1, dt * (open ? 26 : 11)); for (const s in gear) { const k = gear[s].scale.x; gear[s].scale.y = k * (0.07 + 0.93 * b.fan); } }

export class FightView {
  constructor(match, stageId, opts) {
    this.m = match; this.stageId = stageId; this.opts = opts || {}; const [p, q] = match.f; this.same = p.def.id === q.def.id;
    this.cam = { x: 0, y: 1.5, dist: 9, lookX: 0, lookY: 1.4, shake: [0, 0], roll: 0 }; this.v = { x: 0, y: 0, dist: 0, lookX: 0, lookY: 0 }; this.trauma = 0; this.kick = 0; this.flash = 0; this.dark = 0; this.wet = [0, 0]; this.aberr = 0; this.slowT = 0; this.bound = false; this.koSide = 0; this.t = 0; this.steps = [0, 0];
  }
  bind() {
    const [p, q] = this.m.f; this.b = [setBody(0, p.def.id, p.def, false), setBody(1, q.def.id, q.def, this.same)]; trim([p.def.id, q.def.id]); if (bodies[2]) bodies[2].body.root.visible = false;
    this.b.forEach((b, i) => { b.body.root.visible = true; fx.trail(i * 2, LOOK[b.id].fx).clear(); fx.trail(i * 2 + 1, LOOK[b.id].fx).clear(); for (const k of ['flash', 'aura', 'dissolve', 'wetness']) b.body.u[k].value = 0; });
    return W.loadStage(this.stageId).then((st) => { if (fx.st !== st) fx.stage(st); else fx.reset(); this.st = st; this.bound = true; this.snap(); });
  }
  async compile() { // draw every effect once behind the loading screen so nothing hitches later
    fx.impact(0, 1.2, 0xffffff, true, 1); fx.dustCloud(0, 4, 0.2); fx.debris(0, 3, 1); fx.sk.push({ x: 0, z: 0, h: 0.4, w: 0.2, r: 0, tilt: 0.2, t: 0.1 }); const mk = ['kaze', 'vex', 'sable', 'ashfang'].map((k) => fx.make({ size: 30, color: '#ffffff', kind: k, x: 0 })); mk.push(fx.make({ size: 60, color: '#ffffff', kind: 'x', beam: true, x: 0 })); fx.lash(true, 0, 1, 1, 0.5); for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) fx.trails[i].push(a1.set(k * 0.1, 1, 0), a2.set(k * 0.1, 1.5, 0), 1, 0.01);
    try { await W.renderer.compileAsync(W.scene, W.camera); } catch (e) { /* drawn below anyway */ }
    W.post.hold = !!this.opts.cpuOnly; this.draw(1, 1 / 60); this.draw(1, 1 / 60); W.post.hold = false; mk.forEach((e) => fx.drop(e)); fx.lash(false); fx.reset(); this.snap();
  }
  snap() { for (const b of this.b) { b.an.dirty = true; b.an.rootX = null; b.an.recoil = b.an.recoilV = 0; } this.wantCam(); Object.assign(this.cam, this.want); for (const k in this.v) this.v[k] = 0; }
  event(e) {
    if (!this.bound) return; const x = e.x / PPM, y = e.y == null ? 1.2 : -e.y / PPM, m = this.m;
    switch (e.t) {
      case 'round': fx.reset(); this.snap(); this.intro = 0; break;
      case 'hit': { const d = 1 - e.side; const b = this.b[d]; fx.impact(x, y, e.color, e.heavy, e.dir || 0); b.an.hit({ y: e.y, heavy: e.heavy }); this.trauma = Math.max(this.trauma, e.heavy ? 0.62 : 0.26); if (e.heavy) { this.kick = Math.max(this.kick, 0.05); this.aberr = 0.05; } break; }
      case 'block': fx.guard(x, y, m.f[0].x < e.x ? 1 : -1); this.trauma = Math.max(this.trauma, 0.16); for (const [i, f] of m.f.entries()) if (f.state === 'blockstun') this.b[i].an.recoilV += 0.1; break;
      case 'clash': fx.impact(x, y, '#ffffff', true, 0, true); this.trauma = 0.5; break;
      case 'land': fx.dustCloud(x, 5, 0.25, 0, 0.8); break;
      case 'dash': fx.dustCloud(x, 6, 0.15, -e.dir * 1.4, 0.8); break;
      case 'thud': fx.slam(x, 5); this.trauma = Math.max(this.trauma, 0.42); break;
      case 'bounce': fx.slam(x, Math.min(16, e.power * 2)); this.trauma = Math.max(this.trauma, 0.6); break;
      case 'wall': fx.impact(x, y, '#fff0d0', true, -Math.sign(x)); fx.debris(x, 14, 3); fx.dustCloud(x, 8, 0.3); this.trauma = 0.85; this.kick = 0.05; break;
      case 'quake': fx.slam(x, 16); this.trauma = Math.max(this.trauma, 0.85); break;
      case 'super': this.superSide = e.side; this.superT = 0; fx.wave(m.f[e.side].x / PPM, 1.2 - m.f[e.side].y / PPM, 0.8, 1.2); break;
      case 'ko': this.flash = 0.8; this.trauma = 1; this.kick = 0.12; this.koT = 0; this.aberr = 0.09; { const l = m.f[0].hp <= 0 ? m.f[0] : m.f[1]; fx.wave(l.x / PPM, 1.2 - l.y / PPM, 1, 1.4); } break;
    }
  }
  // once per simulation step: remember where the last slow-motion step started
  tick() { const m = this.m; for (const e of m.events) this.event(e); if (m.phase !== 'ko' || m.phaseT % 3 === 0) this.sub = m.f.map((f) => [f.px, f.py]); }
  project(x, y) { a1.set(x / PPM, -y / PPM, 0).project(W.camera); return [(a1.x * 0.5 + 0.5) * 1280, (0.5 - a1.y * 0.5) * 720]; }
  wantCam() { // where the camera would like to be
    const m = this.m, [a, b] = m.f, ax = a.x / PPM, bx = b.x / PPM, mid = (ax + bx) / 2, sep = Math.abs(ax - bx), hi = Math.max(-a.y, -b.y) / PPM; const w = this.want || (this.want = {});
    w.dist = clamp((sep + 2.7) / 0.986, 6.1, 10.6) + hi * 0.85; const half = w.dist * 0.493, lim = Math.max(0, 6.9 - half); w.x = clamp(mid, -lim, lim); w.lookX = w.x; w.y = 1.28 + w.dist * 0.035 + hi * 0.4; w.lookY = 0.86 + w.dist * 0.055 + hi * 0.56; w.roll = 0; this.stiff = 7;
    if (m.phase === 'intro') { const k = 1 - smooth(m.phaseT / 74), s = m.round % 2 ? 1 : -1; w.dist -= k * 1.3; w.x += s * 2.4 * k; w.lookX += s * 1.1 * k; w.y -= 0.75 * k; w.lookY += 0.12 * k; w.roll = 0.03 * s * k; if (m.phaseT < 2) this.stiff = 99; }
    if (m.freeze > 0 && this.superSide != null) { const f = m.f[this.superSide]; const fx0 = f.x / PPM; w.dist = 4.1; w.lookX = fx0 + f.facing * 0.35; w.x = fx0 + f.facing * 1.75; w.y = 0.95 - f.y / PPM; w.lookY = 1.18 - f.y / PPM; w.roll = -0.05 * f.facing; this.stiff = 16; }
    if (m.phase === 'ko') { const l = a.hp <= 0 ? a : b; const k = smooth(m.phaseT / 16) * (1 - smooth((m.phaseT - 62) / 40)); w.dist = lerp(w.dist, 5.2, k); w.lookX = lerp(w.lookX, l.x / PPM * 0.75 + mid * 0.25, k); w.x = lerp(w.x, w.lookX - l.facing * 0.9, k); w.y = lerp(w.y, 0.8, k); w.lookY = lerp(w.lookY, 1.05 - l.y / PPM * 0.8, k); w.roll = 0.035 * k * l.facing; this.stiff = 10; }
    if ((m.phase === 'pose' || m.phase === 'over') && m.roundWinner >= 0) { const f = m.f[m.roundWinner], k = smooth((m.phase === 'over' ? 200 : m.phaseT) / 50), o = Math.sin(this.t * 0.35) * 0.35; w.dist = lerp(w.dist, 4.6, k); w.lookX = lerp(w.lookX, f.x / PPM + f.facing * 0.15, k); w.x = lerp(w.x, f.x / PPM + f.facing * (1.0 + o), k); w.y = lerp(w.y, 1.02, k); w.lookY = lerp(w.lookY, 1.17, k); this.stiff = 4; }
    if (m.phase === 'fight' && this.kick > 0.004) { w.dist *= 1 - this.kick; }
    return w;
  }
  draw(alpha, dt) {
    if (!this.bound) return; const m = this.m, frozen = m.hitstop > 0 || m.freeze > 0, slow = m.freeze > 0 ? 0.22 : m.hitstop > 0 ? 0.16 : m.phase === 'ko' && m.phaseT < 75 ? 0.36 : 1; this.t += dt; const sdt = dt * slow; const ko = m.phase === 'ko' && m.phaseT < 75, keep = []; if (ko) { alpha = (m.phaseT % 3 + alpha) / 3; m.f.forEach((f, i) => { keep.push([f.px, f.py]); const s = this.sub && this.sub[i]; if (s) { f.px = s[0]; f.py = s[1]; } }); }
    for (let i = 0; i < 2; i++) { const f = m.f[i], o = m.f[1 - i], b = this.b[i]; b.an.update(f, m, o, alpha, m.freeze > 0 && this.superSide === i ? dt * 0.6 : sdt, W.time); this.dress(i, f, b, dt, sdt); }
    if (ko) m.f.forEach((f, i) => { f.px = keep[i][0]; f.py = keep[i][1]; });
    // whoever attacks stands slightly in front, bodies never cut through each other
    const at = m.f[0].state === 'attack' || m.f[0].state === 'throw' ? 0 : m.f[1].state === 'attack' || m.f[1].state === 'throw' ? 1 : -1; for (let i = 0; i < 2; i++) { const z = at < 0 ? 0 : i === at ? 0.12 : -0.1; const r = this.b[i].body.root; this.b[i].z = lerp(this.b[i].z || 0, z, Math.min(1, dt * 12)); r.position.z = this.b[i].z; r.updateMatrixWorld(true); }
    fx.projectiles(m.proj, alpha, m, this.b.map((b) => b.an), sdt); fx.update(sdt);
    // camera: springs towards the target, trauma based shake
    const w = this.wantCam(), c = this.cam, s = this.stiff; for (const k of ['x', 'y', 'dist', 'lookX', 'lookY']) { if (s > 90) { c[k] = w[k]; this.v[k] = 0; continue; } const om = s, q = Math.exp(-om * dt), x0 = c[k] - w[k], v0 = this.v[k] + om * x0; c[k] = w[k] + (x0 + v0 * dt) * q; this.v[k] = (this.v[k] - om * v0 * dt) * q; }
    c.roll += (w.roll - c.roll) * Math.min(1, dt * 8); this.trauma = Math.max(0, this.trauma - dt * 1.9); this.kick *= Math.exp(-dt * 7); const tr = this.trauma * this.trauma * 0.15, tt = this.t * 31; const roll0 = c.roll; c.shake[0] = tr * (Math.sin(tt) + Math.sin(tt * 2.13 + 1) * 0.6); c.shake[1] = tr * (Math.sin(tt * 1.31 + 2) + Math.sin(tt * 2.7) * 0.5); c.roll += tr * 0.12 * Math.sin(tt * 0.9);
    // breathing hand-held drift
    const px = c.x, py = c.y; c.x += Math.sin(this.t * 0.5) * 0.03; c.y += Math.sin(this.t * 0.73) * 0.018;
    const u = W.post.final.uniforms; this.flash = Math.max(0, this.flash - dt * 2.4); this.dark += ((m.freeze > 0 ? 0.8 : 0) - this.dark) * Math.min(1, dt * 14); this.aberr *= Math.exp(-dt * 8); u.flash.value = this.flash; u.dark.value = this.dark * 0.8; u.aberr.value = 0.004 + this.aberr;
    const pu = W.post; if (pu.keepLit) { pu.keepLit.value = this.dark; }
    W.frame(sdt < dt ? sdt : dt, c); c.roll = roll0; c.x = px; c.y = py;
  }
  dress(i, f, b, dt, sdt) {
    const u = b.body.u, look = LOOK[b.id], m = this.m, st = this.st; setFill(u, st, look); u.time.value = W.time; u.flash.value = Math.max(0, Math.min(0.42, f.flash / 20)); const wetT = st.weather === 'rain' ? 0.75 : fx.water ? 0.25 : st.weather === 'embers' ? 0.35 : 0.12; const tired = 1 - f.hp / f.maxHp; u.wetness.value += (Math.min(1, wetT + tired * 0.35) - u.wetness.value) * Math.min(1, dt);
    const mv = f.move, sup = mv && mv.key === 'su', spec = mv && mv.special; const au = f.hp <= 0 ? 0 : sup || (m.freeze > 0 && this.superSide === i) ? 1.5 : spec ? 0.75 : f.meter >= 100 ? 0.34 : 0; u.aura.value += (au - u.aura.value) * Math.min(1, dt * 12);
    const rx = b.body.root.position.x, ry = b.body.root.position.y; if (u.aura.value > 0.25 && m.phase === 'fight') fx.aura(rx, ry, look.fx, sdt * (u.aura.value > 0.9 ? 2.2 : 1)); if (m.freeze > 0 && this.superSide === i) fx.chargeUp(rx, ry + 1.1, look.fx, dt);
    // feet: dust or ripples when a foot lands
    if (f.state === 'walk') { const ph = Math.floor(Math.abs(f.walk) / PPM / 0.95 * 2); if (ph !== this.steps[i]) { this.steps[i] = ph; if (fx.water || fx.wet > 0.6) fx.splash(rx, 0, 5, 0.45); else fx.dustCloud(rx, 1, 0.1, 0, 0.4); } }
    if (f.state === 'intro' && f.t >= 26 && !b.slammed) { b.slammed = true; } if (f.state !== 'intro') b.slammed = false;
    // sweeps
    const d = b.an.d || {}, limbs = []; if (f.state === 'attack' && d.strike) { limbs.push(d.strike); if (mv.type === 'rushSuper' || mv.type === 'rush' || d.clip === 'claw_double_slash' || d.clip === 'flurry') limbs.push(d.strike.endsWith('R') ? d.strike.slice(0, -1) + 'L' : d.strike.slice(0, -1) + 'R'); }
    const on = f.state === 'attack' && f.t >= mv.startup - 3 && f.t <= mv.startup + mv.active + 2; const pw = on ? (spec ? 1.25 : mv.rank >= 3 ? 1 : 0.62) : 0;
    for (let k = 0; k < 2; k++) { const T = fx.trails[i * 2 + k]; if (limbs[k]) { limbEdge(b.an, limbs[k], look, b.body.gear, a1, a2); T.push(a1, a2, pw, sdt); } else if (T.h.length) { const h = T.h[0]; T.push(a1.set(h.ax, h.ay, h.az), a2.set(h.bx, h.by, h.bz), 0, sdt); } }
    // slides and charges kick up dust
    if (f.state === 'attack' && (mv.type === 'rush' || mv.type === 'slide' || mv.type === 'rushSuper') && on && f.y >= -5 && Math.random() < sdt * 40) fx.dustCloud(rx, 1, 0.12, -f.facing * 1.2, 0.9); if ((f.state === 'hit' || f.state === 'blockstun') && Math.abs(f.vx) + Math.abs(f.kb || 0) > 3 && Math.random() < sdt * 30) fx.dustCloud(rx, 1, 0.12, 0, 0.6);
    // tongue lash
    if (mv && mv.type === 'reach') { const t = f.t - mv.startup + 3, k = t < 0 ? 0 : t < 4 ? t / 4 : t < mv.active + 4 ? 1 : Math.max(0, 1 - (t - mv.active - 4) / 8); b.an.point('Head', a1, false); fx.lash(true, a1.x + f.facing * 0.14, a1.y + 0.05, f.facing, Math.max(0, 300 * f.def.scale / PPM * k - 0.14)); this.lashI = i; } else if (this.lashI === i) { fx.lash(false); this.lashI = null; }
    foldFans(b.body.gear, b, !/^(idle|walk|crouch|prejump|dash|backdash|jump|land)/.test(f.state) && (f.state !== 'attack' || !/k/.test(mv.key)), sdt);
    // the loose half of the nunchaku whips with the hand
    const g = b.body.gear && b.body.gear.R, fr = g && g.userData.free; if (fr) { b.an.point('HandR', a1, false); const n = b.nc || (b.nc = { x: 0, y: 0, vx: 0, vy: 0, p: a1.clone() }); const hx = (a1.x - n.p.x), hy = (a1.y - n.p.y); n.p.copy(a1); n.vx += (-n.x * 130 - n.vx * 7) * sdt - hx * 26; n.vy += (-n.y * 130 - n.vy * 7) * sdt - hy * 26; n.x = clamp(n.x + n.vx * sdt, -2.3, 2.3); n.y = clamp(n.y + n.vy * sdt, -2.3, 2.3); fr.rotation.set(n.y + 0.5, n.x * f.facing, 0); }
  }
}

// One fighter on show, for the select screen.
export class ShowView {
  constructor() { this.id = null; this.t = 0; this.busy = null; this.f = { state: 'idle', t: 0, x: 0, px: 0, y: 0, py: 0, vx: 0, vy: 0, facing: 1, side: 0, input: {}, hp: 1, maxHp: 1, meter: 0, flash: 0, walk: 0 }; this.m = { hitstop: 0, freeze: 0, f: [this.f, this.f] }; this.cam = { x: 0.4, y: 1.15, dist: 4.7, lookX: 1.24, lookY: 0.98, shake: [0, 0], roll: 0 }; }
  async show(def, stageId) { const token = this.busy = {}; if (this.id === def.id) return; await prepare([def.id], stageId || 'rooftop'); if (this.busy !== token) return; const st = await W.loadStage(stageId || 'rooftop'); if (fx.st !== st) fx.stage(st); if (this.busy !== token) return; for (let i = 0; i < 2; i++) if (bodies[i]) bodies[i].body.root.visible = false; for (const t of fx.trails) t.clear(); this.b = setBody(2, def.id, def, false); this.b.body.root.visible = true; this.b.an.def = def; trim([def.id]); this.id = def.id; this.f.def = def; this.f.state = 'win'; this.f.t = 0; this.t = 0; fx.g({ x: 0, y: 1, z: -0.5, vx: 0, vy: 0, vz: 0, life: 0.5, s0: 0.8, s1: 2, a: 0.8, kind: 1 }, LOOK[def.id].fx, 1); fx.dustCloud(0, 8, 0.3); }
  hide() { this.id = null; this.busy = null; if (bodies[2]) bodies[2].body.root.visible = false; }
  draw(dt) { if (!this.b || !this.id) return false; this.t += dt; const f = this.f; f.t += dt * 60; if (f.state === 'win' && f.t > 150) { f.state = 'idle'; f.t = 0; } if (this.t > 9) { f.state = 'win'; f.t = 0; this.t = 0; } this.b.an.update(f, this.m, null, 0, dt, W.time); foldFans(this.b.body.gear, this.b, f.state !== 'idle' && f.t > 50, dt); const u = this.b.body.u; setFill(u, W.stage, LOOK[this.id]); u.fillCol.value.multiplyScalar(1.25); u.time.value = W.time; u.wetness.value = 0.2; u.aura.value = 0; fx.update(dt); const c = this.cam; c.x = 0.45 + Math.sin(W.time * 0.4) * 0.45; const uf = W.post.final.uniforms; uf.dark.value = 0; uf.flash.value = 0; uf.aberr.value = 0.004; W.frame(dt, c); return true; }
}
export const debug = () => ({ W, fx, bodies, THREE, clips, models, ready });
export { THREE, VER };
