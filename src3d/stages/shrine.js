// Blossom Shrine: golden hour, ankle-deep water, a tunnel of old torii and cherry trees in full flower.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from '../noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const NOREFLECT = 1; // world.js LAYER_NOREFLECT

export default async function build({ quality, tex, rand }) {
  const rp = { repeat: [1, 1] }, rs = { repeat: [1, 1], srgb: true };
  const [barkD, barkN, rockD, rockN, woodD, woodN, skyT, blossom] = await Promise.all([
    tex('shrine-bark_d.webp', rs), tex('shrine-bark_n.webp', rp), tex('shrine-rock_d.webp', rs), tex('shrine-rock_n.webp', rp),
    tex('shrine-wood_d.webp', rs), tex('shrine-wood_n.webp', rp), tex('shrine-sky.webp', { srgb: true }), tex('shrine-blossom.webp', { srgb: true, aniso: 4 })
  ]);
  const group = new THREE.Group();
  const time = { value: 0 };
  const rr = (a, b) => a + (b - a) * rand();

  // ---------- materials ----------
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // weathering shared by wood, tile and stone: blotches, peeling lacquer, moss on top, damp foot
  const weather = (m, { key, moss = 0, peel = 0 }) => {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWn;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vWn=normalize(mat3(modelMatrix)*objectNormal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWn;\n${NOISE}`)
        .replace('#include <color_fragment>', `
          float red=step(vColor.g*2.6,vColor.r)*float(${peel});
          vec3 lac=vColor.rgb*(.55+3.*dot(diffuseColor.rgb,vec3(.3,.6,.1)));
          diffuseColor.rgb=mix(diffuseColor.rgb*vColor.rgb, lac, red);
          float blotch=fbm(vW.xy*1.9+vW.z*1.3);
          diffuseColor.rgb*=.62+.75*blotch;
          float flake=red*smoothstep(.62,.70,fbm(vec2(vW.x*5.+vW.z*5.,vW.y*2.2))+.18*(1.-smoothstep(0.,1.4,vW.y)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.045,.032)*(.6+blotch),flake);
          float mo=float(${moss})*smoothstep(.45,.68,fbm(vW.xz*2.3+vW.y*1.7)+.25*vWn.y-.12)*smoothstep(-.1,.7,vWn.y);
          mo=max(mo,float(${moss})*(1.-smoothstep(.04,.28,vW.y+vnoise(vW.xz*7.)*.1))*.85);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.085,.014)*(.45+1.2*vnoise(vW.xz*23.+vW.y*19.)),mo);
          diffuseColor.rgb*=mix(.5,1.,smoothstep(0.,.16,vW.y));`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.95,mo); roughnessFactor=mix(.15,roughnessFactor,smoothstep(0.,.12,vW.y));`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const mats = {
    wood: weather(std({ map: woodD, normalMap: woodN, vertexColors: true, roughness: 0.62 }), { key: 'w', peel: 1, moss: 0.25 }),
    tile: weather(std({ normalMap: woodN, normalScale: new THREE.Vector2(0.6, 0.6), vertexColors: true, roughness: 0.55, metalness: 0.2 }), { key: 't', moss: 0.6 }),
    rock: weather(std({ map: rockD, normalMap: rockN, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 0.88 }), { key: 'r', moss: 1 }),
    plaster: weather(std({ vertexColors: true, roughness: 0.85, normalMap: rockN, normalScale: new THREE.Vector2(0.25, 0.25) }), { key: 'p' }),
    bark: weather(std({ map: barkD, normalMap: barkN, normalScale: new THREE.Vector2(1.6, 1.6), vertexColors: true, roughness: 0.8 }), { key: 'b', moss: 0.45 })
  };
  // fire behind paper and lattice, uv in metres
  mats.glow = std({ color: 0x080402, roughness: 0.8, vertexColors: true });
  mats.glow.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvU=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU; uniform float time;\n${NOISE}`)
      .replace('#include <emissivemap_fragment>', `
        vec2 g=abs(fract(vU/vec2(.13,.2))-.5); float lat=smoothstep(.45,.39,max(g.x,g.y));
        float n=vnoise(vU*4.+vec2(0.,-time*2.3))*.6+vnoise(vU*11.+vec2(time*1.7,-time*4.))*.4;
        totalEmissiveRadiance=vec3(1.,.42,.09)*vColor.r*(.35+1.1*n)*lat*1.7;`);
  };

  // ---------- geometry buckets ----------
  const buckets = new Map();
  const C = new THREE.Color();
  function add(name, geo, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (o.matrix) g.applyMatrix4(o.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(V(0, 0, 0)), ctr = g.boundingBox.getCenter(V(0, 0, 0));
    if (o.keepUv !== true) {
      // box projection, one axis per triangle, grain along the longest side
      const uv = new Float32Array(p.count * 2), sc = o.uvScale || 0.8, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
      const long = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        const d = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x) > Math.abs(n.z) ? 0 : Math.abs(n.y) > Math.abs(n.z) ? 1 : 2;
        let [u, v] = [0, 1, 2].filter((k) => k !== d);
        if (u === long) [u, v] = [v, u];
        [a, b, c].forEach((q, k) => { const e = q.toArray(); uv[(i + k) * 2] = e[u] * sc + ctr.x * 0.37; uv[(i + k) * 2 + 1] = e[v] * sc + ctr.y * 0.53; });
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    C.set(o.color == null ? 0xffffff : o.color);
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) col.set([C.r, C.g, C.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const key = name + (name !== 'glow' && ctr.z > -10.5 ? '|near' : '|far');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  }
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  function box(name, w, h, d, x, y, z, o = {}) {
    const b = Math.min(o.bevel == null ? 0.02 : o.bevel, w / 2.2, h / 2.2, d / 2.2);
    let g;
    if (b > 0.004) {
      const s = new THREE.Shape(), hw = w / 2 - b, hh = h / 2 - b;
      s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh);
      g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 });
      g.translate(0, 0, -(d - 2 * b) / 2);
    } else g = new THREE.BoxGeometry(w, h, d);
    add(name, g, { ...o, matrix: M(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0) });
  }
  function sweep(pts, prof, { closed = true, caps = false, scale = null } = {}) {
    const pos = [], n = prof.length, rings = pts.map((p, i) => {
      const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      const side = t.clone().cross(UP).normalize(), up = side.clone().cross(t).normalize();
      const k = scale ? scale(i / (pts.length - 1)) : 1;
      return prof.map(([a, b]) => p.clone().addScaledVector(side, a * k).addScaledVector(up, b * k));
    });
    const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j];
      tri(a, b, c); tri(a, c, d);
    }
    if (caps) for (const [r, flip] of [[rings[0], true], [rings[pts.length - 1], false]]) for (let j = 1; j < n - 1; j++) flip ? tri(r[0], r[j + 1], r[j]) : tri(r[0], r[j], r[j + 1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  const circle = (r, n, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: a1 - a0 >= 6.28 ? n : n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const rect = (w, h) => [[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]];

  // ---------- torii ----------
  const RED = 0xa42512, BLACK = 0x17100d;
  function torii(x, z, w, h, turn) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (lx, y, lz = 0) => V(x + lx * c, y, z - lx * s + lz);
    for (const side of [-1, 1]) {
      const a = at(side * w * 0.5, 0), b = at(side * w * 0.47, h * 0.93);
      const g = new THREE.CylinderGeometry(w * 0.042, w * 0.052, b.y, 14, 4);
      const m = M((a.x + b.x) / 2, b.y / 2, (a.z + b.z) / 2, 0, turn, side * Math.atan2(w * 0.03, b.y));
      add('wood', g, { color: RED, matrix: m, uvScale: 1.1 });
      add('wood', new THREE.CylinderGeometry(w * 0.064, w * 0.069, h * 0.13, 14), { color: BLACK, matrix: M(a.x, h * 0.065, a.z, 0, turn, 0) });
      add('rock', new THREE.CylinderGeometry(w * 0.09, w * 0.11, 0.14, 10), { color: 0x8a867c, matrix: M(a.x, 0.04, a.z) });
      const wedge = at(side * w * 0.47, h * 0.74, 0);
      box('wood', w * 0.05, h * 0.05, w * 0.15, wedge.x, wedge.y, wedge.z, { color: BLACK, ry: turn });
    }
    const curve = (y, ext, rise) => Array.from({ length: 17 }, (_, i) => { const u = i / 8 - 1; return at(u * w * ext, y + rise * Math.pow(Math.abs(u), 2.6)); });
    add('wood', sweep(curve(h * 1.0, 0.7, h * 0.085), rect(w * 0.085, h * 0.06), { caps: true }), { color: RED });
    add('wood', sweep(curve(h * 1.052, 0.735, h * 0.095), rect(w * 0.115, h * 0.042), { caps: true }), { color: BLACK });
    add('tile', sweep(curve(h * 1.083, 0.745, h * 0.1), rect(w * 0.135, h * 0.018), { caps: true }), { color: 0x1c1a18 });
    const n = at(0, h * 0.78);
    box('wood', w * 1.22, h * 0.072, w * 0.06, n.x, n.y, n.z, { color: RED, ry: turn });
    const g = at(0, h * 0.885);
    box('wood', w * 0.14, h * 0.15, w * 0.05, g.x, g.y, g.z, { color: RED, ry: turn });
    box('wood', w * 0.1, h * 0.115, w * 0.02, g.x, g.y, g.z + w * 0.035, { color: BLACK, ry: turn });
  }
  torii(4.35, -6.4, 3.2, 3.35, -0.07);
  torii(3.8, -8.6, 3.0, 3.1, -0.04);
  torii(3.15, -11.0, 2.9, 3.0, 0);
  torii(2.5, -13.6, 2.8, 2.9, 0.04);
  torii(2.1, -16.4, 2.7, 2.8, 0.07);

  // ---------- stone lanterns ----------
  const fires = [];
  function lantern(x, z, k) {
    const hex = (r0, r1, h, y, col = 0x9a968a, seg = 6) => add('rock', new THREE.CylinderGeometry(r1 * k, r0 * k, h * k, seg), { color: col, matrix: M(x, (y + h / 2) * k, z), uvScale: 1.5 });
    hex(0.46, 0.4, 0.2, 0); hex(0.34, 0.24, 0.14, 0.2);
    add('rock', new THREE.LatheGeometry([[0.19, 0], [0.135, 0.12], [0.12, 0.34], [0.16, 0.37], [0.16, 0.42], [0.12, 0.45], [0.13, 0.62], [0.18, 0.72]].map(([a, b]) => new THREE.Vector2(a * k, b * k)), 10), { color: 0x9a968a, matrix: M(x, 0.34 * k, z), uvScale: 1.5 });
    hex(0.19, 0.36, 0.14, 1.04); hex(0.36, 0.34, 0.07, 1.18);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add('rock', new THREE.BoxGeometry(0.075 * k, 0.36 * k, 0.075 * k), { color: 0x8c887c, matrix: M(x + Math.sin(a) * 0.245 * k, 1.43 * k, z + Math.cos(a) * 0.245 * k, 0, a, 0) }); }
    const core = new THREE.CylinderGeometry(0.205 * k, 0.205 * k, 0.34 * k, 6, 1, true), uv = core.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.28 * k + 0.065, uv.getY(i) * 0.34 * k + 0.02);
    add('glow', core, { color: 0xffffff, keepUv: true, matrix: M(x, 1.43 * k, z, 0, Math.PI / 6, 0) });
    hex(0.33, 0.33, 0.06, 1.6);
    const roof = new THREE.LatheGeometry([[0.62, 0], [0.55, 0.05], [0.36, 0.13], [0.18, 0.26], [0.09, 0.3]].map(([a, b]) => new THREE.Vector2(a * k, b * k)), 6).toNonIndexed();
    const p = roof.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI / 3); const corner = Math.pow(Math.abs(a - Math.floor(a) - 0.5) * 2, 0); const r = Math.hypot(p.getX(i), p.getZ(i)) / k; if (r > 0.5) p.setY(i, p.getY(i) + (corner * 0.06) * k); }
    roof.computeVertexNormals();
    add('rock', roof, { color: 0x7e7a70, matrix: M(x, 1.63 * k, z), uvScale: 1.5 });
    hex(0.6, 0.62, 0.035, 1.615, 0x6e6a60);
    add('rock', new THREE.LatheGeometry([[0.001, 0], [0.09, 0.02], [0.06, 0.05], [0.11, 0.12], [0.07, 0.19], [0.001, 0.24]].map(([a, b]) => new THREE.Vector2(a * k, b * k)), 8), { color: 0x8c887c, matrix: M(x, 1.92 * k, z) });
    fires.push(V(x, 1.43 * k, z + 0.35 * k));
  }
  lantern(-3.5, -4.6, 0.92);
  lantern(6.55, -3.1, 1.05);
  lantern(-6.6, -3.3, 1.1);
  lantern(0.7, -10.2, 0.95);
  lantern(5.6, -12.4, 0.95);

  // ---------- mossy rocks ----------
  const noise3 = (() => {
    const T = Array.from({ length: 512 }, () => rand());
    const h = (x, y, z) => T[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0 & 511];
    const f = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j), w = f(z - k);
      return lerp(lerp(lerp(h(i, j, k), h(i + 1, j, k), u), lerp(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), lerp(lerp(h(i, j, k + 1), h(i + 1, j, k + 1), u), lerp(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w); };
  })();
  function rock(x, z, sx, sy, sz, detail = 7, col = 0x8f8c80) {
    let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
    const p = g.attributes.position, o = rand() * 40, v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = noise3(v.x * 1.3 + o, v.y * 1.3, v.z * 1.3) * 0.75 + noise3(v.x * 3.1 + o, v.y * 3.1, v.z * 3.1) * 0.3 + noise3(v.x * 8 + o, v.y * 8, v.z * 8) * 0.08;
      v.multiplyScalar(0.55 + n * 0.8);
      p.setXYZ(i, v.x * sx, Math.max(v.y * sy, -0.06), v.z * sz);
    }
    g.computeVertexNormals();
    add('rock', g, { color: col, matrix: M(x, sy * 0.12, z, 0, rand() * 6, 0), uvScale: 0.9 });
  }
  for (const [x, z, sx, sy, sz] of [[-6.2, -2.7, 0.85, 0.5, 0.6], [-5.3, -2.5, 0.4, 0.26, 0.4], [-4.3, -5.0, 0.55, 0.35, 0.5], [6.1, -2.4, 0.5, 0.3, 0.45], [7.3, -3.4, 1.1, 0.85, 0.8],
    [5.9, -5.9, 0.7, 0.42, 0.6], [-0.9, -8.6, 0.6, 0.26, 0.5], [0.1, -9.6, 0.85, 0.45, 0.6], [-7.4, -5.6, 1.2, 0.9, 0.9], [7.9, -8.2, 1.3, 0.8, 1], [6.9, -11.6, 1.0, 0.7, 0.9], [-1.8, -12.8, 0.9, 0.4, 0.8]]) rock(x, z, sx, sy, sz, 6);
  // far bank that closes the water
  for (let x = -20; x <= 20; x += rr(1.3, 2.4)) rock(x, rr(-19.6, -18.2), rr(1.2, 2.2), rr(0.45, 1.0), rr(0.8, 1.4), 2, 0x55584a);
  // foreground framing stones, dark
  rock(-6.7, 3.2, 0.9, 0.55, 0.7, 6, 0x22201c); rock(6.8, 3.4, 0.9, 0.5, 0.7, 6, 0x22201c);

  // ---------- shrine hall ----------
  const hx = -6.6, hz = -10.2;
  box('rock', 7.4, 0.62, 3.4, hx, 0.31, hz, { color: 0x86827a, bevel: 0.08 });
  for (let i = 0; i < 3; i++) box('rock', 2.4, 0.2, 0.4, hx + 1.2, 0.1 + i * 0.2, hz + 2.6 - i * 0.36, { color: 0x96928a, bevel: 0.04 });
  box('wood', 7.2, 0.14, 3.1, hx, 0.7, hz, { color: 0x6a3c24 });
  box('plaster', 5.8, 2.0, 0.2, hx, 1.77, hz - 0.2, { color: 0x988d7a, bevel: 0 });
  for (let i = 0; i <= 4; i++) {
    const x = hx - 2.9 + i * 1.45;
    add('wood', new THREE.CylinderGeometry(0.12, 0.135, 2.2, 12), { color: RED, matrix: M(x, 1.87, hz + 0.95) });
    add('rock', new THREE.CylinderGeometry(0.17, 0.2, 0.12, 10), { color: 0x97928a, matrix: M(x, 0.83, hz + 0.95) });
    box('wood', 0.44, 0.12, 0.36, x, 3.0, hz + 0.98, { color: BLACK });
    box('wood', 0.74, 0.1, 0.2, x, 3.11, hz + 1.04, { color: RED });
    box('wood', 0.14, 0.12, 0.7, x, 3.15, hz + 1.2, { color: RED });
  }
  box('wood', 6.2, 0.2, 0.18, hx, 2.86, hz + 0.95, { color: RED });
  box('wood', 6.4, 0.15, 0.18, hx, 3.23, hz + 1.1, { color: RED });
  for (let i = 0; i < 4; i++) {
    const x = hx - 2.175 + i * 1.45;
    const g = new THREE.PlaneGeometry(1.02, 1.5), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 1.02 + x, uv.getY(k) * 1.5);
    add('glow', g, { color: tone(i === 1 || i === 2 ? 0.55 : 0.2), keepUv: true, matrix: M(x, 1.55, hz - 0.08) });
    for (const s of [-0.55, 0, 0.55]) box('wood', 0.07, 1.6, 0.08, x + s, 1.57, hz - 0.04, { color: 0x4a2416 });
    box('wood', 1.2, 0.08, 0.1, x, 2.34, hz - 0.03, { color: 0x4a2416 }); box('wood', 1.2, 0.1, 0.1, x, 1.0, hz - 0.03, { color: 0x4a2416 });
  }
  function tone(v) { return C.setRGB(v, v, v).getHex(THREE.LinearSRGBColorSpace); }
  // veranda rail
  for (let x = hx - 3.5; x <= hx + 3.5; x += 0.5) if (Math.abs(x - hx - 1.2) > 0.9) box('wood', 0.06, 0.45, 0.06, x, 0.99, hz + 1.5, { color: RED });
  box('wood', 2.55, 0.07, 0.09, hx - 2.25, 1.23, hz + 1.5, { color: RED }); box('wood', 1.3, 0.07, 0.09, hx + 2.9, 1.23, hz + 1.5, { color: RED });
  // thick bark roof with a copper ridge
  {
    const cx = hx, cz = hz - 0.4, ry = 5.5, D = 2.6, H = 2.05, Lr = 2.3, Le = 4.3, lift = 0.6;
    const halfW = (t) => lerp(Lr, Le, Math.pow(t, 1.4));
    const P = (X, t, dy = 0) => { const s = Math.min(1, Math.abs(X) / halfW(t)); return V(cx + X, ry - H * (1 - Math.pow(1 - t, 1.8)) + lift * Math.pow(s, 4) * t * t + dy, cz + D * t + 0.14 * Math.pow(s, 4) * t); };
    const nu = 40, nv = 14;
    const shell = (dy, col, name, flip, ripple) => {
      const pos = [], at = (i, j) => P((i / nu * 2 - 1) * halfW(j / nv), j / nv, dy + (j % 2 ? ripple : 0));
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        for (const v of flip ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) pos.push(v.x, v.y, v.z);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      add(name, g, { color: col, uvScale: 1.6 });
    };
    shell(0, 0x3b2c22, 'tile', false, 0.035);
    shell(-0.26, 0x6a2c18, 'wood', true, 0);
    const eave = (dy) => Array.from({ length: 33 }, (_, i) => P((i / 16 - 1) * Le, 1, dy));
    add('tile', sweep(eave(-0.07), rect(0.1, 0.16), { caps: true }), { color: 0x2a1e18 });
    add('wood', sweep(eave(-0.22), rect(0.08, 0.14), { caps: true }), { color: RED });
    for (let X = -Le + 0.2; X < Le - 0.1; X += 0.34) add('wood', sweep([P(X, 0.62, -0.34), P(X, 0.99, -0.33)], rect(0.09, 0.11), { caps: true }), { color: RED });
    for (const s of [-1, 1]) {
      const hip = Array.from({ length: 13 }, (_, i) => P(s * halfW(i / 12), i / 12, 0.05));
      add('tile', sweep(hip, circle(0.13, 7), { caps: true }), { color: 0x2f5144 });
      // crossed finials
      for (const k of [-1, 1]) box('wood', 0.11, 1.15, 0.09, cx + s * (Lr - 0.1) + k * 0.2, ry + 0.62, cz + k * 0.05, { color: 0x3a2216, rz: -k * 0.5 });
    }
    const ridge = (dy, ext) => Array.from({ length: 17 }, (_, i) => { const s = i / 8 - 1; return V(cx + s * (Lr + ext), ry + dy + 0.16 * Math.pow(Math.abs(s), 4), cz); });
    add('tile', sweep(ridge(0.14, 0.15), rect(0.36, 0.3), { caps: true }), { color: 0x2f5144 });
    add('tile', sweep(ridge(0.33, 0.22), rect(0.46, 0.07), { caps: true }), { color: 0x3d6656 });
    for (let i = -3; i <= 3; i++) add('tile', new THREE.CylinderGeometry(0.11, 0.11, 0.6, 10), { color: 0x8a6a2a, matrix: M(cx + i * 0.62, ry + 0.48, cz, Math.PI / 2) });
  }
  // sacred rope with paper streamers
  {
    const y = 2.72, z = hz + 1.14, pts = Array.from({ length: 41 }, (_, i) => { const t = i / 40; return V(hx - 1.55 + t * 3.1, y - 0.22 * 4 * t * (1 - t), z); });
    for (const ph of [0, Math.PI]) add('plaster', sweep(pts.map((p, i) => p.clone().add(V(0, Math.sin(i * 1.1 + ph) * 0.035, Math.cos(i * 1.1 + ph) * 0.035))), circle(1, 6), { caps: true, scale: (u) => 0.025 + 0.04 * Math.sin(Math.PI * u) }), { color: 0x8a6c3c });
    for (const t of [0.2, 0.4, 0.6, 0.8]) {
      const p = pts[Math.round(t * 40)];
      for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.11, 0.13); add('plaster', g, { color: 0xd8d0c0, matrix: M(p.x + (k % 2) * 0.07, p.y - 0.1 - k * 0.11, z + 0.03, 0, 0, 0.12) }); }
    }
  }

  // ---------- cherry trees ----------
  const cards = []; // {p, s, tilt, n(cluster normal), tint, kind}
  function limb(pts, r0, r1, sides) {
    const curve = new THREE.CatmullRomCurve3(pts), len = curve.getLength(), segs = Math.max(3, Math.round(len / (sides > 6 ? 0.22 : 0.3)));
    const pos = [], uv = [], nor = [], idx = [], frames = curve.computeFrenetFrames(segs, false), v = V(0, 0, 0);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPointAt(t), r = lerp(r0, r1, Math.pow(t, 0.8));
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * Math.PI * 2;
        v.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
        const k = r * (1 + (noise3(p.x * 3 + j * 1.7, p.y * 3, p.z * 3) - 0.5) * (sides > 6 ? 0.55 : 0.2) + (i === 0 && sides > 8 ? 0.45 : 0));
        pos.push(p.x + v.x * k, p.y + v.y * k, p.z + v.z * k); nor.push(v.x, v.y, v.z);
        uv.push(j / sides * Math.max(1, Math.round(r0 * 7)), t * len * 0.7);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    add('bark', g, { keepUv: true, color: 0xa08478 });
    return curve;
  }
  function puff(c, R, n, size, kindP = 0.62) {
    for (let i = 0; i < n; i++) {
      const d = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(), r = R * Math.pow(rand(), 0.45);
      const p = c.clone().add(V(d.x * r * 1.25, d.y * r * 0.7, d.z * r * 0.8));
      cards.push({ p, s: size * rr(0.75, 1.25), tilt: [rr(-0.55, 0.55), rr(-0.7, 0.7), rr(0, 6.28)], n: V(d.x, d.y * 0.9 + 0.25, d.z * 0.5 + 0.7).normalize(), tint: rr(0, 1), shade: 0.62 + 0.38 * Math.min(1, Math.max(0, d.y * 0.6 + 0.5)) * (0.6 + 0.4 * r / R), kind: rand() < kindP ? 0 : 1 });
    }
  }
  function branch(start, dir, len, r, depth, dense) {
    const d = dir.clone().normalize(), mid = start.clone().addScaledVector(d, len * 0.5).add(V(rr(-.2, .2) * len, rr(-.05, .25) * len, rr(-.15, .15) * len));
    const end = start.clone().addScaledVector(d, len).add(V(rr(-.15, .15) * len, rr(-.15, .1) * len, 0));
    const c = limb([start, mid, end], r, r * 0.4, depth > 1 ? 6 : 4);
    if (depth > 0) for (let i = 0; i < 3; i++) {
      const t = 0.35 + i * 0.27 + rr(-.08, .08), p = c.getPointAt(Math.min(t, 0.98));
      const nd = d.clone().add(V(rr(-.8, .8), rr(-.3, .9), rr(-.5, .5))).normalize();
      branch(p, nd, len * rr(0.42, 0.62), r * 0.45, depth - 1, dense);
    }
    if (depth <= 1) { puff(end, 0.4, Math.round(15 * dense), 0.36, 0.5); puff(c.getPointAt(0.6), 0.32, Math.round(8 * dense), 0.34, 0.25); }
  }
  function tree(trunk, r, limbs, dense) {
    const c = limb(trunk, r, r * 0.55, 12);
    for (const [pts, r0] of limbs) {
      const lc = limb(pts, r0, r0 * 0.3, 7);
      const L = lc.getLength();
      for (let s = 0.28; s < 1; s += 0.6 / L) {
        const p = lc.getPointAt(s), t = lc.getTangentAt(s);
        const nd = V(t.x * 0.5 + rr(-.6, .6), rr(-.25, 1), t.z * 0.5 + rr(-.6, .4));
        branch(p, nd, rr(0.5, 1.05), r0 * 0.3, 1, dense);
      }
      puff(pts[pts.length - 1], 0.6, Math.round(32 * dense), 0.4);
    }
    // roots
    const b = trunk[0];
    for (let i = 0; i < 5; i++) { const a = i * 1.35 + 0.3; limb([V(b.x, b.y + 0.35, b.z), V(b.x + Math.cos(a) * r * 1.7, 0.1, b.z + Math.sin(a) * r * 1.7), V(b.x + Math.cos(a) * r * 3.3, -0.1, b.z + Math.sin(a) * r * 3.3)], r * 0.45, r * 0.08, 5); }
    return c;
  }
  // left old tree: leans out over the water and reaches across the top of the frame
  tree([V(-7.4, 0, -5.2), V(-7.15, 1.1, -5.3), V(-6.8, 2.1, -5.1), V(-6.9, 3.2, -5.2)], 0.42, [
    [[V(-6.85, 2.5, -5.15), V(-5.6, 3.7, -4.8), V(-4.2, 4.2, -4.6), V(-2.7, 4.55, -4.9), V(-1.5, 4.5, -5.0)], 0.21],
    [[V(-6.9, 3.0, -5.2), V(-6.3, 4.3, -5.8), V(-5.0, 5.2, -6.0), V(-3.3, 5.5, -6.2)], 0.19],
    [[V(-6.9, 3.1, -5.2), V(-8.2, 4.2, -5.4), V(-9.6, 4.5, -5.0)], 0.17]
  ], 1.0);
  tree([V(8.0, 0, -5.6), V(7.65, 1.3, -5.5), V(7.9, 2.5, -5.8), V(7.55, 3.4, -5.7)], 0.36, [
    [[V(7.75, 2.9, -5.75), V(6.6, 4.1, -5.3), V(5.3, 4.55, -5.4), V(3.9, 4.95, -5.6), V(2.7, 4.85, -5.8)], 0.18],
    [[V(7.6, 3.3, -5.7), V(7.2, 4.9, -6.4), V(5.9, 5.8, -6.8)], 0.15],
    [[V(7.6, 3.2, -5.7), V(8.8, 4.1, -5.4), V(10.2, 4.2, -5.6)], 0.15]
  ], 1.0);
  // grove further back: fewer, larger cards
  function farTree(x, z, h, w, n) {
    limb([V(x, 0, z), V(x + rr(-.3, .3), h * 0.35, z), V(x + rr(-.4, .4), h * 0.62, z)], 0.22 * h / 3.5, 0.09, 6);
    for (let i = 0; i < 4; i++) { const e = V(x + (i - 1.5) * w * 0.4 + rr(-.3, .3), h * rr(0.68, 0.95), z + rr(-.4, .4)); limb([V(x, h * 0.42, z), e.clone().lerp(V(x, h * 0.45, z), 0.45).add(V(0, 0.3, 0)), e], 0.1, 0.025, 4); puff(e, w * 0.36, n, 0.82, 0.8); }
    puff(V(x, h * 0.92, z), w * 0.42, n, 0.85, 0.8);
  }
  farTree(-2.9, -17.2, 3.4, 2.8, 34);
  farTree(7.4, -14.8, 4.2, 3.2, 40);
  farTree(10.8, -11.4, 4.4, 3.0, 36);
  farTree(-11.6, -14.5, 5.2, 3.8, 40);
  farTree(-13.5, -8.5, 4.5, 3.0, 30);
  farTree(14.5, -17, 4.6, 3.6, 30);

  const swayHead = `#include <common>\nuniform float time;`;
  const sway = `#include <begin_vertex>
    { vec3 ip=instanceMatrix[3].xyz; float ph=ip.x*1.7+ip.y*2.3+ip.z;
      float gust=.55+.45*sin(time*.7+ip.x*.25);
      transformed.x+=(sin(time*1.6+ph)*.09+sin(time*4.1+ph*2.+position.y*5.)*.03)*gust;
      transformed.y+=(sin(time*2.1+ph*1.3)*.05+sin(time*5.+ph+position.x*6.)*.025)*gust; }`;
  {
    const count = quality === 'low' ? Math.floor(cards.length * 0.6) : cards.length;
    // shuffle so the low setting thins evenly
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    const g = new THREE.PlaneGeometry(1, 1);
    const inor = new Float32Array(count * 3), ikind = new Float32Array(count * 2);
    const mat = std({ map: blossom, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, envMapIntensity: 0.6, alphaToCoverage: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', swayHead + '\nattribute vec3 inor; attribute vec2 ikind; varying float vShade;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x=(vMapUv.x+ikind.x)*.5; vShade=ikind.y;')
        .replace('#include <begin_vertex>', sway)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize(mat3(viewMatrix)*inor);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        // thin petals let the low sun through
        .replace('#include <emissivemap_fragment>', 'diffuseColor.rgb*=vShade; totalEmissiveRadiance=diffuseColor.rgb*vec3(.5,.33,.29)*(.35+1.3*smoothstep(.65,1.,vShade));');
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blossom, alphaTest: 0.45, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', swayHead + '\nattribute vec2 ikind;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x=(vMapUv.x+ikind.x)*.5;').replace('#include <begin_vertex>', sway);
    };
    const near = new THREE.InstancedMesh(g, mat, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(1, 1, 1), tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const c = cards[i];
      q.setFromEuler(e.set(c.tilt[0], c.tilt[1], c.tilt[2])); s.setScalar(c.s);
      near.setMatrixAt(i, m.compose(c.p, q, s));
      tint.setRGB(1, lerp(0.8, 1.12, c.tint * c.tint), lerp(0.82, 1.04, c.tint * c.tint)); near.setColorAt(i, tint);
      inor.set([c.n.x, c.n.y, c.n.z], i * 3); ikind.set([c.kind, c.shade], i * 2);
    }
    g.setAttribute('inor', new THREE.InstancedBufferAttribute(inor, 3)); g.setAttribute('ikind', new THREE.InstancedBufferAttribute(ikind, 2));
    near.customDepthMaterial = depth; near.castShadow = true; near.frustumCulled = false;
    group.add(near);
  }

  // ---------- reeds ----------
  {
    const pos = [], sway01 = [], col = [];
    const clump = (x, z, n, h) => {
      for (let i = 0; i < n; i++) {
        const bx = x + rr(-.28, .28), bz = z + rr(-.18, .18), H = h * rr(0.55, 1.15), lx = rr(-.35, .35), w = rr(0.008, 0.017), shade = rr(0.5, 1.2);
        const P = (t, s) => [bx + lx * t * t + s * w * (1 - t), H * t - Math.abs(lx) * t * t * t * 0.4, bz + lx * 0.3 * t * t];
        for (let k = 0; k < 3; k++) {
          const a = k / 3, b = (k + 1) / 3;
          for (const [t, s] of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]]) { pos.push(...P(t, s)); sway01.push(t * t); col.push(0.05 * shade * (1 + t * 2.4), 0.065 * shade * (1 + t * 1.5), 0.016 * shade); }
        }
      }
    };
    for (const [x, z, n, h] of [[-5.6, -3.1, 55, 0.75], [-6.9, -2.9, 40, 0.9], [-3.9, -5.4, 30, 0.55], [6.8, -2.7, 50, 0.8], [5.4, -5.6, 30, 0.6], [-0.4, -9.1, 35, 0.6], [7.5, -6.9, 40, 0.9], [-6.3, 3.4, 30, 0.6], [6.4, 3.6, 30, 0.55], [0.9, -12.9, 25, 0.5]]) clump(x, z, n, h);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(sway01, 1)); g.computeVertexNormals();
    const mat = std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', swayHead + '\nattribute float k;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x+=(sin(time*1.8+position.x*2.+position.z*3.)*.07+sin(time*3.7+position.x*9.)*.015)*k;');
    };
    const reeds = new THREE.Mesh(g, mat); reeds.receiveShadow = true; group.add(reeds);
  }

  // ---------- petals resting on the water ----------
  {
    const n = 650, g = new THREE.CircleGeometry(0.5, 7);
    { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXY(i, x * (0.7 + 0.3 * y), y > 0.4 && Math.abs(x) < 0.05 ? 0.28 : y); } }
    g.rotateX(-Math.PI / 2);
    const mat = std({ color: 0xffffff, roughness: 0.45, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', swayHead)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 ip=instanceMatrix[3].xyz; float ph=ip.x*3.1+ip.z*5.7; transformed.x+=sin(time*.37+ph)*2.2; transformed.z+=cos(time*.29+ph)*1.6; }');
    };
    const petals = new THREE.InstancedMesh(g, mat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(1, 1, 1), p = V(0, 0, 0), col = new THREE.Color();
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      if (i % 26 === 0) { cx = rr(-9, 9); cz = i % 52 ? rr(-9, -1.5) : rr(-3, 4); }
      const a = rand() * 6.28, r = Math.pow(rand(), 0.8) * 1.3;
      p.set(cx + Math.cos(a) * r * 1.5, 0.008 + rand() * 0.004, cz + Math.sin(a) * r * 0.6);
      q.setFromEuler(e.set(rr(-.07, .07), rand() * 6.28, rr(-.07, .07))); s.setScalar(rr(0.045, 0.075));
      petals.setMatrixAt(i, m.compose(p, q, s));
      col.setRGB(0.82, rr(0.36, 0.55), rr(0.45, 0.62)); petals.setColorAt(i, col);
    }
    petals.layers.set(NOREFLECT); petals.receiveShadow = true; petals.frustumCulled = false;
    group.add(petals);
  }

  // ---------- sky, mountains, low sun ----------
  skyT.wrapS = THREE.MirroredRepeatWrapping; skyT.needsUpdate = true;
  const sky = new THREE.ShaderMaterial({
    uniforms: { time, tSky: { value: skyT } },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float time; uniform sampler2D tSky;
      ${NOISE}
      void main(){
        vec2 uv=vec2(vU.x, clamp(vU.y,.002,.998));
        // valley mist creeps between the ridges
        float band=smoothstep(.18,.3,uv.y)*(1.-smoothstep(.45,.56,uv.y));
        uv.x+=(vnoise(vec2(vU.x*9.-time*.02,uv.y*26.))-.5)*.008*band;
        vec3 c=texture2D(tSky,uv).rgb;
        float m=fbm(vec2(vW.x*.12-time*.03,vW.y*.55));
        c=mix(c,vec3(.78,.44,.30),smoothstep(.45,.85,m)*band*.4);
        vec2 sp=vW.xy-vec2(12.4,9.0); float d=length(sp);
        c*=.92;
        c+=vec3(1.,.55,.2)*(smoothstep(.62,.45,d)*7.+exp(-d*1.1)*.9+exp(-d*.22)*.14);
        if(vW.y>18.) c=mix(c,vec3(.19,.17,.27),smoothstep(18.,24.,vW.y));
        gl_FragColor=vec4(c,1.);
      }`
  });
  const skyG = new THREE.PlaneGeometry(150, 34); skyG.translate(0, 12, -44);
  { const uv = skyG.attributes.uv, p = skyG.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 39) / 66, (p.getY(i) + 5) / 23.1); }
  group.add(new THREE.Mesh(skyG, sky));

  for (const [key, list] of buckets) {
    const [name, where] = key.split('|');
    const mesh = new THREE.Mesh(mergeGeometries(list), mats[name]);
    mesh.castShadow = where === 'near'; mesh.receiveShadow = where === 'near';
    group.add(mesh);
  }

  const pt = (p, color, intensity, distance, flicker) => ({ pos: [p.x, p.y, p.z], color, intensity, distance, flicker });
  return {
    group,
    key: { dir: [0.42, 0.5, -0.76], color: 0xffae5c, intensity: 4.2 },
    rim: { dir: [-0.75, 0.4, 0.5], color: 0xffc0b8, intensity: 2.0 },
    hemi: { sky: 0xb9a0bc, ground: 0x5a4030, intensity: 1.5 },
    points: [
      pt(fires[0], 0xff8c30, 7, 6, 0.7), pt(fires[1], 0xff8c30, 7, 6, 0.7), pt(fires[2], 0xff8c30, 6, 6, 0.6),
      pt(V(hx + 0.5, 2.0, hz + 0.7), 0xffa050, 9, 7, 0.25)
    ],
    fog: { color: 0x59394a, density: 0.014, height: 2.8, shafts: 0.55 },
    grade: { exposure: 1.0, contrast: 1.07, saturation: 1.08, lift: [0.012, 0.002, 0.01], gain: [1.04, 0.99, 0.96], bloom: 0.5 },
    floor: { albedo: 'shrine-floor_a.webp', normal: 'shrine-floor_n.webp', arm: 'shrine-floor_r.webp', repeat: [17, 10], tint: 0xa89c8c, wet: 0.5, puddles: 0, reflect: 0.72, kind: 'water', waterColor: 0x0d2a2a, causticColor: 0x7a5c38 },
    weather: 'petals',
    update(t) { time.value = t; }
  };
}
