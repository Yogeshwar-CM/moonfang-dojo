import * as THREE from 'three';
import { World, VER } from './world.js'; import test from './stages/market.js';
import { loadModel, Fighter3D, furIndex } from './fighter.js'; import { loadClips, Animator } from './anim.js'; import { LOOK } from './looks.js';
const cv = document.getElementById('c'), q = new URLSearchParams(location.search);
const w = window.W = new World(cv, { base: '../assets/', quality: q.get('q') || 'high', stages: { _test: test } }); w.setSize(1280, 720);
window.THREE = THREE;
window.go = (async () => {
  const st = await w.loadStage('_test'); w.stage.group.visible = false; const clips = await loadClips('../assets/motion/clips.bin' + VER); const ids = (q.get('f') || 'kaze').split(','); window.A = [];
  for (let i = 0; i < ids.length; i++) { const id = ids[i], b = '../assets/fighters/' + id + '/'; const model = await loadModel(b + 'model.mfm' + VER); const T = async (n, s) => { const t = await new THREE.TextureLoader().loadAsync(b + n + '.webp' + VER); t.colorSpace = s ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.flipY = false; t.needsUpdate = true; return t; };
    const nT = await T('normal'); furIndex(model, nT.image); const body = new Fighter3D(model, { color: await T('color', 1), normal: nT, orm: await T('orm') }, LOOK[id], clips); w.scene.add(body.root); const an = new Animator(body, { id, bulk: 1, scale: 1, jump: 17.5 }); window.A.push(an); }
  const f = window.F = ids.map((_, i) => ({ state: 'idle', t: 0, x: 0, px: 0, y: 0, py: 0, vx: 0, vy: 0, facing: 1, input: {}, hp: 1, def: { bulk: 1 }, walk: 0 }));
  // draw clip `name` at frame `fr`, camera yaw/pitch/dist
  w.shot = (name, fr, { yaw = 0, dist = 5.2, y = 1, x = 0, h = 1.25 } = {}) => { A.forEach((a, i) => { a.choose = () => ({ clip: clips.resolve(name), frame: fr, key: name + fr, blend: 1, mode: 'feet' }); a.dirty = true; F[i].x = F[i].px = (i - (A.length - 1) / 2) * 160; for (let k = 0; k < 24; k++) a.update(F[i], { hitstop: 0, freeze: 0 }, null, 0, 1 / 60, w.time + k / 60); });
    const cam = { x: 0, y: 0, dist: 0, shake: [0, 0], lookY: y }; const la = w.camera.lookAt; cam.x = Math.sin(yaw) * dist + x; cam.y = h; cam.dist = Math.cos(yaw) * dist; cam.lookX = x; w.frame(1 / 60, cam); };
  // sheet([[clip, frame, opts], ...], cols): tiles of the live renderer
  window.sheet = (list, cols = 6, cw = 300, ch = 400, crop = 0.42) => { const c2 = document.getElementById('s'); const rows = Math.ceil(list.length / cols); c2.width = cols * cw; c2.height = rows * ch; c2.style.width = c2.width + 'px'; cv.style.display = 'none'; const g = c2.getContext('2d'); g.font = '14px sans-serif';
    list.forEach((it, i) => { w.shot(it[0], it[1], it[2]); const sw = 720 * cw / ch; g.drawImage(cv, 640 - sw / 2, 0, sw, 720, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); g.fillStyle = '#ff0'; g.fillText(it[0] + ' ' + it[1], (i % cols) * cw + 6, Math.floor(i / cols) * ch + 16); }); };
  w.stage.key.intensity = 4; w.key.intensity = 4; w.hemi.intensity = 2.2; w.post.final.uniforms.exposure.value = 1.5;
  w.shot(q.get('clip') || clips.any, +(q.get('fr') || 0), { yaw: +(q.get('yaw') || 0), dist: +(q.get('d') || 5.2) }); if (q.get('sheet')) sheet(JSON.parse(q.get('sheet')), +(q.get('cols') || 6)); document.title = 'ready';
})().catch((e) => { document.title = 'error ' + e.message; console.error(e); });
