// Arena preview used while building: window.preview.show('shrine', camX), then a frame is drawn on demand.
import * as THREE from 'three';
import { World } from './world.js';
const stages = __STAGES__;
const cv = document.getElementById('c'); const q = new URLSearchParams(location.search);
const w = window.preview = new World(cv, { base: '../assets/', quality: q.get('q') || 'high', stages });
w.setSize(1280, 720);
const man = (x, c) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }); const add = (geo, px, py) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, 0); o.castShadow = o.receiveShadow = true; g.add(o); };
  add(new THREE.CapsuleGeometry(0.2, 0.45, 6, 16), 0, 1.15); add(new THREE.SphereGeometry(0.17, 20, 16), 0, 1.65); add(new THREE.CapsuleGeometry(0.09, 0.65, 4, 12), -0.17, 0.42); add(new THREE.CapsuleGeometry(0.09, 0.65, 4, 12), 0.17, 0.42); g.position.x = x; w.scene.add(g); };
man(-1.3, 0x9a5a34); man(1.3, 0x47505f);
w.stats = () => ({ calls: w.renderer.info.render.calls, tris: w.renderer.info.render.triangles });
w.draw = (camX = 0, t = 0.5) => { w.time = Math.max(w.time, t); w.frame(1 / 60, { x: camX, y: 1.55, lookY: 1.42, dist: 10.6, shake: [0, 0] }); return w.stats(); };
w.show = async (id, camX = 0) => { await w.loadStage(id); w.draw(camX); w.draw(camX); return w.stats(); };
const id = q.get('stage'); if (id) w.show(id, +(q.get('x') || 0)).then((s) => { document.title = 'ready ' + JSON.stringify(s); const loop = () => { w.draw(+(q.get('x') || 0)); if (!q.get('still')) requestAnimationFrame(loop); }; loop(); }).catch((e) => { document.title = 'error ' + e.message; console.error(e); });
