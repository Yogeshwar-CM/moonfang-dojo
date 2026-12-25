// Weapons, built from curves with real materials, held in the hands.
import * as THREE from 'three';
import { NOISE } from './noise.js';

function matter(color, rough, metal, kind) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 1.3 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;' + NOISE)
      .replace('#include <color_fragment>', kind === 'wood' ? 'float gr=vnoise3(vO*vec3(90.,90.,4.))*.6+vnoise3(vO*vec3(240.,240.,9.))*.4; diffuseColor.rgb*=.55+.8*gr;' : kind === 'cloth' ? 'diffuseColor.rgb*=.7+.5*vnoise3(vO*160.);' : 'float sc=vnoise3(vO*vec3(300.,300.,30.)); diffuseColor.rgb*=.8+.3*sc;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*(.7+.7*vnoise3(vO*' + (kind === 'steel' ? '46.' : '70.') + ')),.04,1.);');
  };
  m.customProgramCacheKey = () => 'gear' + kind;
  return m;
}
const mesh = (g, m, p, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = true; return o; };
const rod = (r, l, m, z = 0) => mesh(new THREE.CylinderGeometry(r, r, l, 20, 1), m, [0, 0, z], [Math.PI / 2, 0, 0]);

// A curved, bevelled blade in the x=0 plane, running along +z. spine(t) -> [y, z], width(t)
function blade(spine, width, thick, m, seg = 40) {
  const pos = [], idx = []; const at = (t) => { const p = spine(t), q = spine(Math.min(1, t + 0.01)), pr = spine(Math.max(0, t - 0.01)); let dy = q[0] - pr[0], dz = q[1] - pr[1]; const l = Math.hypot(dy, dz) || 1; return { p, n: [-dz / l, dy / l] }; };
  for (let i = 0; i <= seg; i++) { const t = i / seg, { p, n } = at(t), w = width(t), th = thick * Math.min(1, (1 - t) * 8 + 0.05); // back edge, ridge both sides, cutting edge
    pos.push(th * 0.5, p[0], p[1], -th * 0.5, p[0], p[1], th * 0.5, p[0] + n[0] * w * 0.62, p[1] + n[1] * w * 0.62, -th * 0.5, p[0] + n[0] * w * 0.62, p[1] + n[1] * w * 0.62, 0, p[0] + n[0] * w, p[1] + n[1] * w); }
  for (let i = 0; i < seg; i++) { const a = i * 5, b = a + 5; for (const [p, q] of [[0, 2], [2, 4], [4, 3], [3, 1], [1, 0]]) idx.push(a + p, b + p, b + q, a + p, b + q, a + q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); const o = mesh(f, m.clone()); o.material.onBeforeCompile = m.onBeforeCompile; o.material.customProgramCacheKey = m.customProgramCacheKey; o.material.side = THREE.DoubleSide; return o;
}

const STEEL = () => matter(0xd6dce6, 0.2, 1, 'steel'), DARK = () => matter(0x2a2c33, 0.45, 0.9, 'steel'), GOLD = () => matter(0xc9963f, 0.32, 1, 'steel');
const BUILD = {
  staff() { const g = new THREE.Group(), w = matter(0x6b3d1f, 0.42, 0, 'wood'), au = GOLD(); g.add(rod(0.0165, 1.62, w)); for (const s of [-1, 1]) { g.add(rod(0.0215, 0.13, au, s * 0.76)); g.add(rod(0.0235, 0.014, DARK(), s * 0.69)); g.add(rod(0.0195, 0.02, au, s * 0.5)); } g.add(rod(0.0185, 0.26, matter(0x7a2f14, 0.9, 0, 'cloth'))); g.userData.tip = 0.8; return { R: g }; },
  katana() { const g = new THREE.Group(); g.add(blade((t) => [0.055 * t * t + 0.0, 0.14 + t * 0.82], (t) => -0.031 * (t > 0.93 ? (1 - t) / 0.07 : 1), 0.0075, STEEL())); g.add(mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.007, 28), GOLD(), [0, 0, 0.125], [Math.PI / 2, 0, 0])); g.add(rod(0.0155, 0.27, matter(0x16161c, 0.85, 0, 'cloth'), -0.015)); for (let i = 0; i < 9; i++) { const r = mesh(new THREE.TorusGeometry(0.0165, 0.0026, 6, 18), matter(0x7d1420, 0.8, 0, 'cloth'), [0, 0, -0.13 + i * 0.028], [0, i % 2 ? 0.35 : -0.35, 0]); g.add(r); } g.add(rod(0.0175, 0.02, GOLD(), -0.16)); g.userData.tip = 0.95; return { R: g }; },
  kama() { const g = new THREE.Group(); g.add(rod(0.0145, 0.5, matter(0x3b2418, 0.5, 0, 'wood'), 0.1)); g.add(rod(0.0185, 0.05, DARK(), 0.33)); g.add(rod(0.0165, 0.12, matter(0x4b2a7b, 0.9, 0, 'cloth'), 0)); const b = blade((t) => [-0.02 - Math.sin(t * 1.9) * 0.25, 0.335 + 0.1 * Math.sin(t * 2.6) - 0.09 * t * t], (t) => -0.045 * Math.pow(1 - t, 0.7) - 0.002, 0.006, STEEL(), 30); g.add(b); g.userData.tip = 0.38; return { R: g }; },
  nunchaku() { const st = () => { const s = new THREE.Group(); s.add(rod(0.0155, 0.29, matter(0x8c1f28, 0.35, 0, 'wood'), 0)); s.add(rod(0.0175, 0.028, STEEL(), 0.14)); s.add(rod(0.0165, 0.02, STEEL(), -0.14)); return s; }; const g = new THREE.Group(); const a = st(); a.position.z = 0.02; g.add(a); const free = new THREE.Group(), b = st(); b.position.z = 0.29; free.add(b); const links = new THREE.Group(); for (let i = 0; i < 6; i++) links.add(mesh(new THREE.TorusGeometry(0.009, 0.0028, 6, 12), STEEL(), [0, 0, 0.012 + i * 0.02], [0, i % 2 ? 1.57 : 0, 0])); free.add(links); free.position.z = 0.165; g.add(free); g.userData.free = free; g.userData.tip = 0.55; return { R: g }; },
  claws() { const mk = (s) => { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(0.075, 0.016, 0.045, 2, 2, 2), DARK(), [s * 0.0, 0.028, 0])); for (const k of [-1, 0, 1]) { const b = blade((t) => [0.03 - 0.055 * t * t, t * 0.27], (t) => -0.02 * Math.pow(1 - t, 0.6) - 0.001, 0.005, STEEL(), 18); const h = new THREE.Group(); h.add(b); h.rotation.y = s * Math.PI / 2; h.position.set(s * 0.02, 0, k * 0.026); g.add(h); } g.userData.along = true; g.userData.tip = 0.27; return g; }; return { R: mk(-1), L: mk(1) }; },
  fans() { const mk = () => { const g = new THREE.Group(), n = 17, R0 = 0.05, R1 = 0.34, sp = 2.5, pos = [], uv = [], idx = []; for (let i = 0; i <= n; i++) { const a = -sp / 2 + (sp * i) / n, z = i % 2 ? 0.007 : -0.007; pos.push(z, Math.sin(a) * R0 * 2.2, Math.cos(a) * R0 * 2.2, z, Math.sin(a) * R1, Math.cos(a) * R1); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
      let ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge = ge.toNonIndexed(); ge.computeVertexNormals(); const cl = matter(0x1d9d96, 0.6, 0.1, 'cloth'); cl.side = THREE.DoubleSide; g.add(mesh(ge, cl));
      const ribs = STEEL(); for (let i = 0; i <= n; i += 2) { const a = -sp / 2 + (sp * i) / n; const r = mesh(new THREE.BoxGeometry(0.004, 0.009, R1 + 0.02), ribs); r.position.set(0, Math.sin(a) * (R1 + 0.02) / 2, Math.cos(a) * (R1 + 0.02) / 2); r.rotation.x = -a; g.add(r); } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = -sp / 2 + (sp * i) / 12; return new THREE.Vector3(0, Math.sin(a) * R1, Math.cos(a) * R1); })), 40, 0.0042, 6), GOLD())); g.userData.fold = true; g.userData.tip = 0.34; return g; }; return { R: mk(), L: mk() }; }
};
export function attachGear(body, kind) {
  if (!kind || !BUILD[kind]) return null;
  const set = BUILD[kind](), out = {};
  for (const s of ['L', 'R']) if (set[s]) {
    const hi = body.index['Hand' + s], hand = body.bones[hi], k = body.h.height / 1.78, g = set[s], sock = new THREE.Group();
    // Neutral pose: fingers along x, thumb towards +z, palm down. Undo the bone's rest alignment so the grip is true to that frame.
    sock.quaternion.copy(body.align[hi]).invert(); const palm = new THREE.Vector3((s === 'L' ? 1 : -1) * 0.085, -0.028, 0.0).multiplyScalar(k).applyQuaternion(sock.quaternion); sock.position.copy(palm);
    if (g.userData.along) sock.position.multiplyScalar(0.5); g.scale.setScalar(k);
    // a relaxed wrist: the weapon leans away from the forearm instead of standing square to it
    g.rotation.y = (s === 'L' ? 1 : -1) * ({ kama: 0.85, katana: 0.62, nunchaku: 0.6, fans: 0.7, staff: 0.22 }[kind] || 0); sock.add(g); hand.add(sock); out[s] = g;
  }
  return out;
}
