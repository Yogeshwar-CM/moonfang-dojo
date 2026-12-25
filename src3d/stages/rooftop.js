// Moonlit Rooftop: a rain-soaked temple terrace under a huge moon. All geometry is built here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from '../noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = THREE.MathUtils.lerp;

export default async function build({ tex, rand }) {
  const [woodA, woodN, woodR, plaster, stoneA, stoneN, stoneR, city, moon] = await Promise.all([
    tex('rooftop-wood_a.webp', { srgb: true, repeat: [1, 1] }), tex('rooftop-wood_n.webp', { repeat: [1, 1] }), tex('rooftop-wood_r.webp', { repeat: [1, 1] }),
    tex('rooftop-plaster.webp', { srgb: true, repeat: [1, 1] }),
    tex('rooftop-floor_a.webp', { srgb: true, repeat: [16, 9.5] }), tex('rooftop-floor_n.webp', { repeat: [16, 9.5] }), tex('rooftop-floor_r.webp', { repeat: [16, 9.5] }),
    tex('rooftop-city.webp', { srgb: true }), tex('rooftop-moon.webp', { srgb: true })
  ]);
  const group = new THREE.Group();
  const time = { value: 0 };

  // ---------- materials ----------
  // Rain sheen: everything that faces up gets glossy, with darker soaked streaks running down.
  const wetten = (m, { streak = 0.35, moss = 0, key }) => {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWn;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vWn=normalize(mat3(modelMatrix)*objectNormal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWn;\n${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float drip=smoothstep(.45,.75,vnoise(vec2(vW.x*9.+vW.z*3.,vW.y*.9)));
          float blotch=fbm(vW.xy*1.7+vW.z);
          diffuseColor.rgb*=(.65+.7*blotch)*(1.-drip*float(${streak}));
          float mo=float(${moss})*smoothstep(.52,.72,fbm(vW.xz*2.6+vW.y*1.3))*smoothstep(.1,.8,vWn.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.032,.012),mo);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor*=mix(1.,.45,clamp(vWn.y*.8+drip*.6,0.,1.)); roughnessFactor=mix(roughnessFactor,.85,mo);`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {
    wood: wetten(std({ map: woodA, normalMap: woodN, roughnessMap: woodR, aoMap: woodR, vertexColors: true, roughness: 1, color: 0xffffff }), { key: 'w' }),
    tile: wetten(std({ vertexColors: true, roughness: 0.42, metalness: 0.15, normalMap: woodN, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.1 }), { streak: 0.25, moss: 0.55, key: 't' }),
    plaster: wetten(std({ map: plaster, vertexColors: true, roughness: 0.85 }), { streak: 0.45, key: 'p' }),
    stone: wetten(std({ map: stoneA.clone(), normalMap: stoneN.clone(), roughnessMap: stoneR.clone(), vertexColors: true, roughness: 0.8 }), { streak: 0.3, moss: 0.8, key: 's' })
  };
  for (const k of ['map', 'normalMap', 'roughnessMap']) { mats.stone[k].repeat.set(1, 1); mats.stone[k].needsUpdate = true; }
  // lit shoji windows: warm paper behind a wooden lattice, uv in metres
  mats.glow = std({ color: 0x050302, roughness: 0.7, vertexColors: true });
  mats.glow.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvU=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vU; uniform float time;\n${NOISE}`)
      .replace('#include <emissivemap_fragment>', `
        vec2 g=abs(fract(vU/vec2(.17,.25))-.5); float lat=smoothstep(.45,.40,max(g.x,g.y));
        float big=smoothstep(.47,.43,abs(fract(vU.x/.68)-.5));
        float glow=.35+.9*fbm(vU*1.6+7.)+.05*sin(time*7.+vU.x*3.);
        totalEmissiveRadiance=vec3(1.0,.46,.13)*vColor.r*glow*lat*big*1.25;
        diffuseColor.rgb=vec3(.02,.012,.008);`);
  };

  // ---------- geometry buckets ----------
  const buckets = new Map();
  const tmpC = new THREE.Color();
  // add(material, geometry, {color, matrix, uvScale, grain}) ; grain: project uv from world space, along the longest side
  function add(name, geo, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.matrix) g.applyMatrix4(o.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(V(0, 0, 0)), ctr = g.boundingBox.getCenter(V(0, 0, 0));
    if (o.grain !== false) {
      const uv = new Float32Array(p.count * 2), sc = o.uvScale || 0.8;
      const long = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
      for (let i = 0; i < p.count; i++) {
        const c = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
        const d = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2;
        const rest = [0, 1, 2].filter((k) => k !== d);
        let [u, v] = rest;
        if (u === long) [u, v] = [v, u];
        uv[i * 2] = c[u] * sc + ctr.x * 0.37; uv[i * 2 + 1] = c[v] * sc + ctr.y * 0.53;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    tmpC.set(o.color == null ? 0xffffff : o.color);
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    // everything distant goes into one unshadowed mesh
    const key = name === 'glow' ? 'glow|far' : ctr.z > -10.5 ? name + '|near' : 'tile|far';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  }
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  // bevelled box
  function box(name, w, h, d, x, y, z, o = {}) {
    const b = Math.min(o.bevel == null ? 0.018 : o.bevel, w / 2.2, h / 2.2, d / 2.2);
    let g;
    if (b > 0.004) {
      const s = new THREE.Shape(); const hw = w / 2 - b, hh = h / 2 - b;
      s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh);
      g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 });
      g.translate(0, 0, -(d - 2 * b) / 2);
    } else g = new THREE.BoxGeometry(w, h, d);
    add(name, g, { ...o, matrix: M(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0) });
  }
  // sweep a 2D profile [[side, up], ...] along points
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

  // ---------- curved tiled roof ----------
  const TILE = 0x252c38, TILE_D = 0x161a22, WOOD_D = 0x574034, RED = 0x7a2d20;
  function roof({ cx, cz, ry, D, H, Lr, Le, lift = 0.42, pitch = 0.3, detail = 1, ornaments = true, under = true }) {
    const halfW = (t) => lerp(Lr, Le, Math.pow(t, 1.5));
    const P = (X, t, dy = 0) => {
      const s = Math.min(1, Math.abs(X) / halfW(t));
      return V(cx + X, ry - H * (1 - Math.pow(1 - t, 1.75)) + lift * Math.pow(s, 5) * t * t + dy, cz + D * t + 0.12 * Math.pow(s, 4) * t);
    };
    // pan surface
    const nu = 28, nv = 8;
    const surf = (dy, col, name, flip) => {
      const pos = [];
      const at = (i, j) => P((i / nu * 2 - 1) * halfW(j / nv), j / nv, dy);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        const q = flip ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
        for (const v of q) pos.push(v.x, v.y, v.z);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      add(name, g, { color: col, uvScale: 1.3 });
    };
    surf(0, TILE_D, 'tile', false);
    if (under) surf(-0.13, 0x2a1c14, 'wood', true);
    // tile rolls
    const N = Math.floor(2 * Le / pitch), segs = detail > 0.7 ? 9 : 5;
    for (let k = 0; k <= N; k++) {
      const X = -Le + (k + 0.5) * (2 * Le / (N + 1));
      let t0 = 0; if (Math.abs(X) > Lr) t0 = Math.pow((Math.abs(X) - Lr) / (Le - Lr), 1 / 1.5);
      if (t0 > 0.93) continue;
      const pts = Array.from({ length: segs + 1 }, (_, i) => P(X, lerp(t0, 1, i / segs), 0.015));
      // stepped profile: every segment swells slightly, like overlapping barrel tiles
      add('tile', sweep(pts, circle(0.075, detail > 0.7 ? 4 : 3, 0, Math.PI), { closed: false, scale: (u) => (Math.round(u * segs) % 2 ? 0.86 : 1.06) }), { color: detail > 0.7 ? TILE : 0x3a465c });
      const e = pts[segs], cap = new THREE.CircleGeometry(0.095, detail > 0.7 ? 8 : 6);
      add('tile', cap, { color: 0x3a4250, matrix: M(e.x, e.y + 0.02, e.z + 0.012, -0.25, 0, 0) });
    }
    // eave fascia and rafters
    const eave = Array.from({ length: 25 }, (_, i) => P((i / 24 * 2 - 1) * Le, 1, -0.09));
    add('wood', sweep(eave, rect(0.08, 0.11), { caps: true }), { color: WOOD_D });
    if (under) for (let X = -Le + 0.2; X < Le - 0.1; X += 0.36) {
      const a = P(X, 0.6, -0.19), b = P(X, 0.99, -0.19);
      add('wood', sweep([a, b], rect(0.09, 0.11), { caps: true }), { color: RED });
    }
    // hip ridges to the upturned corners
    for (const s of [-1, 1]) {
      const hip = Array.from({ length: 11 }, (_, i) => P(s * halfW(i / 10), i / 10, 0.08));
      const tip = hip[10].clone(); hip.push(tip.clone().add(V(s * 0.22, 0.16, 0.06)));
      add('tile', sweep(hip, circle(0.11, 6), { caps: true }), { color: TILE });
      add('tile', sweep(hip.map((p) => p.clone().add(V(0, 0.12, 0))), circle(0.055, 5), { caps: true }), { color: 0x323a47 });
      if (ornaments) onigawara(hip[9].x, hip[9].y + 0.05, hip[9].z + 0.1, 0.55);
    }
    // main ridge with stacked courses and upswept ends
    const ridge = (dy, ext, k) => Array.from({ length: 21 }, (_, i) => { const s = i / 10 - 1; return V(cx + s * (Lr + ext), ry + dy + k * Math.pow(Math.abs(s), 6), cz); });
    add('tile', sweep(ridge(0.1, 0.12, 0.18), rect(0.3, 0.22), { caps: true }), { color: TILE_D });
    add('tile', sweep(ridge(0.25, 0.18, 0.24), rect(0.38, 0.06), { caps: true }), { color: 0x303846 });
    add('tile', sweep(ridge(0.33, 0.22, 0.3), circle(0.1, 7), { caps: true }), { color: TILE });
    if (ornaments) for (const s of [-1, 1]) shibi(cx + s * (Lr + 0.05), ry + 0.44, cz, s);
    return { P, halfW };
  }
  // fish-tail ridge ornament
  function shibi(x, y, z, s) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.28, 0); sh.lineTo(0.22, 0); sh.bezierCurveTo(0.34, 0.25, 0.2, 0.42, 0.06, 0.5); sh.bezierCurveTo(-0.02, 0.62, 0.06, 0.74, 0.2, 0.8);
    sh.bezierCurveTo(-0.14, 0.82, -0.3, 0.6, -0.24, 0.36); sh.bezierCurveTo(-0.2, 0.22, -0.26, 0.1, -0.28, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 2, curveSegments: 7 });
    g.translate(0, 0, -0.06); g.scale(s * 0.66, 0.66, 0.66);
    if (s < 0) { const p = g.index ? g.toNonIndexed() : g; const a = p.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]]; p.computeVertexNormals(); add('tile', p, { color: 0x39414e, matrix: M(x, y, z) }); } else add('tile', g, { color: 0x39414e, matrix: M(x, y, z) });
  }
  function onigawara(x, y, z, k) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.3, -0.18); sh.lineTo(0.3, -0.18); sh.quadraticCurveTo(0.22, 0.05, 0.24, 0.2); sh.quadraticCurveTo(0.12, 0.2, 0, 0.42); sh.quadraticCurveTo(-0.12, 0.2, -0.24, 0.2); sh.quadraticCurveTo(-0.22, 0.05, -0.3, -0.18);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 1, curveSegments: 4 });
    g.scale(k, k, k); add('tile', g, { color: 0x343c49, matrix: M(x, y, z - 0.05 * k) });
    add('tile', new THREE.TorusGeometry(0.11 * k, 0.03 * k, 5, 10), { color: 0x404856, matrix: M(x, y + 0.02, z + 0.1 * k) });
  }

  // timber hall body: posts, beams, plaster, lit shoji, stacked bracket blocks under the eave
  function hall({ cx, z, w, y0, y1, bays, lit }) {
    const bw = w / bays;
    box('plaster', w, y1 - y0, 0.2, cx, (y0 + y1) / 2, z - 0.15, { color: 0x6b675e, bevel: 0 });
    for (let i = 0; i <= bays; i++) {
      const x = cx - w / 2 + i * bw;
      add('wood', new THREE.CylinderGeometry(0.11, 0.125, y1 - y0, 10), { color: RED, matrix: M(x, (y0 + y1) / 2, z + 0.02) });
      // bracket stack
      box('wood', 0.34, 0.12, 0.34, x, y1 - 0.02, z + 0.06, { color: WOOD_D });
      box('wood', 0.62, 0.1, 0.2, x, y1 + 0.1, z + 0.14, { color: RED });
      for (const s of [-1, 0, 1]) box('wood', 0.16, 0.11, 0.22, x + s * 0.23, y1 + 0.2, z + 0.16, { color: WOOD_D });
      box('wood', 0.14, 0.12, 0.55, x, y1 + 0.12, z + 0.3, { color: RED });
    }
    box('wood', w + 0.3, 0.16, 0.16, cx, y1 + 0.3, z + 0.14, { color: WOOD_D });
    box('wood', w + 0.2, 0.18, 0.2, cx, y1 - 0.14, z, { color: WOOD_D });
    box('wood', w + 0.2, 0.14, 0.18, cx, y0 + 0.75, z, { color: WOOD_D });
    for (let i = 0; i < bays; i++) {
      const x = cx - w / 2 + (i + 0.5) * bw;
      if (lit.includes(i)) {
        const g = new THREE.PlaneGeometry(bw - 0.42, (y1 - y0) - 1.15);
        const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (bw - 0.42) + x, uv.getY(k) * ((y1 - y0) - 1.15));
        add('glow', g, { color: tmpC.setRGB(0.45 + rand() * 0.55, 0, 0).getHex(THREE.LinearSRGBColorSpace), grain: false, matrix: M(x, y0 + 0.85 + ((y1 - y0) - 1.15) / 2, z - 0.02) });
        box('wood', bw - 0.34, 0.07, 0.08, x, y1 - 0.3, z + 0.02, { color: WOOD_D });
        for (const s of [-1, 1]) box('wood', 0.08, y1 - y0 - 1.0, 0.08, x + s * (bw / 2 - 0.2), y0 + 0.82 + (y1 - y0 - 1.0) / 2, z + 0.02, { color: WOOD_D });
      } else for (let k = 0; k < 5; k++) box('wood', 0.06, y1 - y0 - 1.05, 0.06, x - 0.34 + k * 0.17, y0 + 0.82 + (y1 - y0 - 1.05) / 2, z, { color: WOOD_D });
    }
  }

  // ---------- midground buildings ----------
  // left: two-storey pavilion
  roof({ cx: -9.0, cz: -9.4, ry: 5.25, D: 2.5, H: 1.6, Lr: 2.5, Le: 4.3, lift: 0.6 });
  hall({ cx: -9.0, z: -8.3, w: 5.4, y0: 2.0, y1: 3.45, bays: 4, lit: [2, 3] });
  roof({ cx: -9.2, cz: -8.2, ry: 2.55, D: 1.6, H: 0.8, Lr: 3.3, Le: 4.5, lift: 0.45, ornaments: false });
  hall({ cx: -9.2, z: -7.5, w: 6.4, y0: 0, y1: 1.45, bays: 4, lit: [3] });
  // right: long hall
  roof({ cx: 9.6, cz: -10.0, ry: 4.35, D: 2.6, H: 1.6, Lr: 2.4, Le: 4.3, lift: 0.55 });
  hall({ cx: 9.6, z: -8.6, w: 5.6, y0: 0, y1: 2.45, bays: 4, lit: [0, 1, 3] });
  // lower roofs stepping back into the mist
  roof({ cx: -3.9, cz: -13.0, ry: 2.5, D: 2.3, H: 1.25, Lr: 1.5, Le: 2.9, lift: 0.4, pitch: 0.36, detail: 0.5, under: false });
  roof({ cx: 4.5, cz: -15.5, ry: 1.7, D: 2.4, H: 1.3, Lr: 1.9, Le: 3.3, lift: 0.45, pitch: 0.4, detail: 0.5, under: false });
  roof({ cx: -10.5, cz: -16, ry: 3.4, D: 2.4, H: 1.3, Lr: 2.0, Le: 3.4, lift: 0.45, pitch: 0.45, detail: 0.5, under: false, ornaments: false });
  roof({ cx: 0.4, cz: -18.5, ry: 1.7, D: 2.2, H: 1.0, Lr: 1.6, Le: 2.8, lift: 0.35, pitch: 0.45, detail: 0.5, under: false, ornaments: false });
  for (const [x, z, w, h] of [[-3.9, -11.4, 3.6, 1.2], [4.5, -13.9, 4.6, 0.7], [-10.5, -14.4, 4.6, 2.1]]) {
    box('wood', w, h, 0.4, x, h / 2, z - 0.4, { color: 0x20160f, bevel: 0 });
    for (let i = 0; i <= 5; i++) box('wood', 0.14, h, 0.14, x - w / 2 + i * w / 5, h / 2, z - 0.14, { color: 0x4a2418, bevel: 0 });
    box('wood', w + 0.2, 0.12, 0.18, x, h * 0.86, z - 0.14, { color: 0x4a2418, bevel: 0 });
    for (let i = 0; i < 3; i++) if (rand() > 0.15) {
      const g = new THREE.PlaneGeometry(0.5, 0.34), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.5, uv.getY(k) * 0.34);
      add('glow', g, { color: 0x999999, grain: false, matrix: M(x - w * 0.3 + i * w * 0.3, h * 0.55, z - 0.19) });
    }
  }

  // ---------- five storey pagoda ----------
  {
    const px = 9.2, pz = -27;
    let y = 0.2;
    for (let i = 0; i < 5; i++) {
      const w = 2.5 - i * 0.27, h = 1.15 - i * 0.06;
      box('wood', w, h, w, px, y + h / 2, pz, { color: 0x241812, bevel: 0 });
      for (const s of [-1, 0, 1]) if (rand() > 0.45) add('glow', new THREE.PlaneGeometry(0.2, 0.3), { color: 0x777777, matrix: M(px + s * w * 0.28, y + h * 0.6, pz + w / 2 + 0.02) });
      box('wood', w + 0.5, 0.07, w + 0.5, px, y + h * 0.3, pz, { color: 0x34150f, bevel: 0 });
      const prof = [[1.0, 0], [0.82, 0.1], [0.62, 0.24], [0.5, 0.46]].map(([r, v]) => new THREE.Vector2(r * (w * 1.28), v * 1.15));
      const g = new THREE.LatheGeometry(prof, 16, Math.PI / 4).toNonIndexed(), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const vx = p.getX(k), vz = p.getZ(k), a = Math.atan2(vz, vx), r = Math.hypot(vx, vz), sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        const corner = Math.pow((sq - 1) / (Math.SQRT2 - 1), 3);
        const rr = r * 0.74 * sq;
        p.setXYZ(k, Math.cos(a) * rr, p.getY(k) + corner * 0.3 * (r / (w * 1.28)), Math.sin(a) * rr);
      }
      g.computeVertexNormals();
      add('tile', g, { color: 0x1c222c, matrix: M(px, y + h - 0.08, pz) });
      y += h + 0.38;
    }
    add('tile', new THREE.CylinderGeometry(0.035, 0.09, 2.4, 6), { color: 0x2a2620, matrix: M(px, y + 1.1, pz) });
    for (let i = 0; i < 7; i++) add('tile', new THREE.TorusGeometry(0.22 - i * 0.015, 0.035, 4, 10), { color: 0x3a3226, matrix: M(px, y + 0.5 + i * 0.2, pz, Math.PI / 2) });
  }

  // ---------- terrace balustrade ----------
  const BZ = -5.7;
  box('stone', 30, 0.2, 0.55, 0, 0.1, BZ, { color: 0x8a8f9a, bevel: 0.05, uvScale: 1.1 });
  box('stone', 30, 0.07, 0.7, 0, 0.035, BZ + 0.03, { color: 0x6c707c, bevel: 0.025, uvScale: 1.1 });
  const giboshi = new THREE.LatheGeometry([[0.001, 0], [0.1, 0], [0.11, 0.03], [0.07, 0.06], [0.072, 0.09], [0.11, 0.14], [0.105, 0.2], [0.06, 0.25], [0.018, 0.29], [0.001, 0.31]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  for (let i = -8; i <= 8; i++) {
    const x = i * 1.7 + 0.85;
    box('wood', 0.17, 1.0, 0.17, x, 0.68, BZ, { color: RED, bevel: 0.025 });
    box('tile', 0.2, 0.09, 0.2, x, 1.16, BZ, { color: 0x4a4232, bevel: 0.02 });
    add('tile', giboshi.clone(), { color: 0x58503c, matrix: M(x, 1.2, BZ) });
    for (let k = 1; k < 6; k++) box('wood', 0.055, 0.42, 0.055, x + k * 1.7 / 6, 0.47, BZ, { color: 0x5a281e, bevel: 0.008 });
  }
  add('wood', sweep([V(-13.5, 1.0, BZ + 0.02), V(13.5, 1.0, BZ + 0.02)], circle(0.075, 9), { caps: true }), { color: RED });
  box('wood', 27, 0.09, 0.1, 0, 0.71, BZ, { color: RED });
  box('wood', 27, 0.1, 0.12, 0, 0.27, BZ, { color: WOOD_D });

  // stone lamps on the terrace corners and dark foreground posts that show when the camera pans
  function andon(x, z, k) {
    box('stone', 0.6, 0.18, 0.6, x, 0.09, z, { color: 0x7d818c, bevel: 0.04 });
    add('stone', new THREE.CylinderGeometry(0.1 * k, 0.16 * k, 0.7 * k, 8), { color: 0x80848e, matrix: M(x, 0.18 + 0.35 * k, z) });
    add('stone', new THREE.CylinderGeometry(0.3 * k, 0.16 * k, 0.14 * k, 6), { color: 0x80848e, matrix: M(x, 0.18 + 0.76 * k, z) });
    const g = new THREE.PlaneGeometry(0.26 * k, 0.28 * k), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.34 + 0.0, uv.getY(i) * 0.5);
    add('glow', g, { color: 0xeeeeee, grain: false, matrix: M(x, 0.18 + 0.98 * k, z + 0.17 * k) });
    for (const a of [-1, 1]) for (const b of [-1, 1]) box('stone', 0.07 * k, 0.3 * k, 0.07 * k, x + a * 0.16 * k, 0.18 + 0.98 * k, z + b * 0.16 * k, { color: 0x70747e });
    add('stone', new THREE.CylinderGeometry(0.07 * k, 0.44 * k, 0.24 * k, 6), { color: 0x6a6e78, matrix: M(x, 0.18 + 1.25 * k, z) });
    add('stone', new THREE.SphereGeometry(0.08 * k, 8, 6), { color: 0x6a6e78, matrix: M(x, 0.18 + 1.42 * k, z) });
  }
  andon(-6.6, -3.6, 1.0); andon(6.8, -3.9, 1.05);
  for (const s of [-1, 1]) {
    box('wood', 0.3, 1.3, 0.3, s * 6.55, 0.65, 3.4, { color: 0x1a100c, bevel: 0.04 });
    add('tile', giboshi.clone().scale(1.6, 1.6, 1.6), { color: 0x2a261c, matrix: M(s * 6.55, 1.3, 3.4) });
    box('wood', 2.2, 0.14, 0.14, s * 7.6, 1.0, 3.4, { color: 0x1a100c });
  }

  // ---------- paper lanterns on cords ----------
  const hang = []; // {x,y,z (pivot), len, s}
  const rope = (a, b, sag) => { const pts = Array.from({ length: 13 }, (_, i) => { const t = i / 12; const p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); return p; }); add('wood', sweep(pts, circle(0.012, 4)), { color: 0x14100c }); return pts; };
  {
    const l = rope(V(-9.5, 3.5, -6.7), V(-4.6, 3.25, -6.6), 0.4), r = rope(V(5.6, 3.0, -7.0), V(10.5, 3.1, -7.0), 0.35);
    for (const i of [2, 5, 8, 11]) hang.push({ p: l[i], len: 0.14, s: 0.92 });
    for (const i of [1, 4, 7, 10]) hang.push({ p: r[i], len: 0.12, s: 0.82 });
    hang.push({ p: V(-4.6, 3.25, -6.6), len: 0.22, s: 1.15 }, { p: V(5.6, 3.0, -7.0), len: 0.2, s: 1.05 });
    for (const x of [-4.6, 5.6]) box('wood', 0.09, x < 0 ? 3.3 : 3.05, 0.09, x, (x < 0 ? 3.3 : 3.05) / 2, x < 0 ? -6.6 : -7.0, { color: WOOD_D });
  }
  const prof = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; prof.push(new THREE.Vector2(0.1 + 0.12 * Math.pow(Math.sin(Math.PI * (0.06 + t * 0.88)), 0.65) - (i % 2 ? 0.006 : 0), -0.46 + t * 0.46)); }
  const paper = new THREE.LatheGeometry(prof, 20).toNonIndexed();
  const part = (g, v) => { g.setAttribute('cap', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const paperMat = std({ color: 0x1a0804, roughness: 0.75 });
  paperMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cap; varying float vCap; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position; vCap=cap;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCap; varying vec3 vL;').replace('#include <emissivemap_fragment>', `
      float h=(vL.y+.46)/.46;
      float rib=1.-.45*smoothstep(.3,.5,abs(fract(h*11.)-.5));
      float core=exp(-pow((h-.42)*2.4,2.));
      // crest: a crescent moon
      vec2 q=vec2(atan(vL.x,vL.z)*.2,vL.y+.23);
      float crest=vL.z>0.?smoothstep(.085,.075,length(q))*smoothstep(.062,.072,length(q-vec2(.035,.02))):0.;
      totalEmissiveRadiance=mix(vec3(.85,.13,.025),vec3(1.5,.62,.17),core)*rib*(.45+1.15*core)*(1.-.9*crest);
      if(vCap>.5){ totalEmissiveRadiance=vec3(0.); diffuseColor.rgb=vec3(.008,.006,.005); }`);
  };
  const capG = mergeGeometries([new THREE.CylinderGeometry(0.11, 0.125, 0.07, 14).translate(0, 0.015, 0), new THREE.CylinderGeometry(0.125, 0.11, 0.07, 14).translate(0, -0.475, 0), new THREE.CylinderGeometry(0.02, 0.03, 0.16, 5).translate(0, -0.58, 0)]);
  const lanterns = new THREE.InstancedMesh(mergeGeometries([part(paper, 0), part(capG.toNonIndexed(), 1)]), paperMat, hang.length);
  lanterns.frustumCulled = false;
  group.add(lanterns);
  const q = new THREE.Quaternion(), eu = new THREE.Euler(), mm = new THREE.Matrix4(), off = V(0, 0, 0), sv = V(1, 1, 1), at = V(0, 0, 0);
  function swing(t) {
    hang.forEach((h, i) => {
      eu.set(Math.sin(t * 1.3 + i * 1.7) * 0.05, Math.sin(t * 0.6 + i) * 0.25, Math.sin(t * 1.7 + i * 2.3) * 0.08 + Math.sin(t * 0.43) * 0.03);
      q.setFromEuler(eu); off.set(0, -h.len, 0).applyQuaternion(q); at.copy(h.p).add(off); sv.setScalar(h.s);
      mm.compose(at, q, sv); lanterns.setMatrixAt(i, mm);
    });
    lanterns.instanceMatrix.needsUpdate = true;
  }
  swing(0);

  // ---------- war banners ----------
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 512;
  {
    const c = cv.getContext('2d');
    c.fillStyle = '#4a1418'; c.fillRect(0, 0, 128, 512);
    c.fillStyle = '#1a1c2c'; c.fillRect(0, 0, 128, 70); c.fillRect(0, 440, 128, 72);
    c.strokeStyle = '#b0946a'; c.lineWidth = 3; c.strokeRect(9, 9, 110, 494);
    c.fillStyle = '#c9b48c'; c.beginPath(); c.arc(64, 160, 40, 0, 7); c.fill();
    c.fillStyle = '#4a1418'; c.beginPath(); c.arc(80, 148, 36, 0, 7); c.fill();
    c.fillStyle = '#c9b48c';
    for (const [x, h] of [[42, 120], [64, 170], [86, 120]]) { c.beginPath(); c.moveTo(x - 9, 230); c.quadraticCurveTo(x + 14, 230 + h * 0.5, x - 4, 230 + h); c.quadraticCurveTo(x - 2, 230 + h * 0.45, x - 12, 232); c.fill(); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${rand() > 0.5 ? '0,0,0' : '210,190,160'},${0.05 + rand() * 0.12})`; c.fillRect(rand() * 128, rand() * 512, 1 + rand() * 2, 1 + rand() * 7); }
  }
  const bTex = new THREE.CanvasTexture(cv); bTex.colorSpace = THREE.SRGBColorSpace; bTex.anisotropy = 4;
  const banners = [];
  for (const [x, z] of [[-6.0, -5.2], [6.3, -5.2]]) {
    const g = new THREE.PlaneGeometry(0.72, 2.3, 10, 24); g.translate(x + 0.4, 2.0, z); banners.push(g);
    const col = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < col.count; i++) col.setXYZ(i, g.attributes.uv.getX(i), g.attributes.uv.getY(i), x);
    g.setAttribute('wave', col);
    add('wood', new THREE.CylinderGeometry(0.035, 0.045, 3.45, 8), { color: 0x241a14, matrix: M(x, 1.72, z) });
    add('wood', new THREE.CylinderGeometry(0.025, 0.025, 0.86, 6), { color: 0x241a14, matrix: M(x + 0.4, 3.17, z, 0, 0, Math.PI / 2) });
    add('tile', new THREE.SphereGeometry(0.06, 8, 6), { color: 0x6a5c38, matrix: M(x, 3.47, z) });
  }
  const bMat = std({ map: bTex, normalMap: woodN, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.75, side: THREE.DoubleSide });
  const waveHead = `#include <common>\nattribute vec3 wave; uniform float time;
    float bz(vec2 u,float ph){ float free=.25+.75*(1.-u.y); return (sin(u.y*7.+u.x*4.-time*3.1+ph)*.09+sin(u.y*13.-time*5.3+ph*2.+u.x*7.)*.03)*u.x*free*1.7+sin(time*.9+ph)*.08*(1.-u.y)*u.x; }`;
  bMat.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', waveHead)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float e=.02; float dx=(bz(wave.xy+vec2(e,0.),wave.z)-bz(wave.xy,wave.z))/(e*.72); float dy=(bz(wave.xy+vec2(0.,e),wave.z)-bz(wave.xy,wave.z))/(e*2.3); objectNormal=normalize(vec3(-dx,-dy,1.)); }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=bz(wave.xy,wave.z); transformed.x-=abs(bz(wave.xy,wave.z))*.25;');
  };
  const bDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  bDepth.onBeforeCompile = (s) => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', waveHead).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=bz(wave.xy,wave.z);'); };
  const bMesh = new THREE.Mesh(mergeGeometries(banners), bMat);
  bMesh.castShadow = bMesh.receiveShadow = true; bMesh.customDepthMaterial = bDepth;
  group.add(bMesh);

  // ---------- rain dripping off the near eaves ----------
  const drips = [];
  for (let x = -12; x < -4.8; x += 0.29) drips.push([x, 1.73, -6.55, rand()]);
  for (let x = 5.4; x < 12; x += 0.31) drips.push([x, 2.62, -7.35, rand()]);
  const dripGeo = new THREE.BufferGeometry();
  dripGeo.setAttribute('position', new THREE.Float32BufferAttribute(drips.flatMap((d) => [d[0], d[1], d[2], d[0], d[1], d[2]]), 3));
  dripGeo.setAttribute('a', new THREE.Float32BufferAttribute(drips.flatMap((d) => [d[3], 0, d[3], 1]), 2));
  const dripMesh = new THREE.LineSegments(dripGeo, new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec2 a; uniform float time; varying float k; void main(){ float t=fract(time*(.7+a.x*.5)+a.x*17.); vec3 p=position; p.y-=t*t*(p.y)+a.y*(.02+t*.16); k=(1.-a.y)*.7+.1; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying float k; void main(){ gl_FragColor=vec4(vec3(.35,.48,.75),k*.5); }'
  }));
  dripMesh.frustumCulled = false; group.add(dripMesh);

  // ---------- sky: city matte, the moon and drifting cloud ----------
  const sky = new THREE.ShaderMaterial({
    uniforms: { time, tCity: { value: city }, tMoon: { value: moon } },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float time; uniform sampler2D tCity,tMoon;
      ${NOISE}
      float cl(vec2 p){ vec2 w=vec2(fbm(p*1.7+time*.013),fbm(p*1.7+9.-time*.01)); return fbm(p+w*1.2+vec2(time*.035,0.)); }
      void main(){
        float y=vU.y;
        vec3 c=texture2D(tCity,vec2(clamp(1.-abs(mod(vU.x,2.)-1.),.002,.998),clamp(y,0.,1.))).rgb;
        if(vW.y>23.) c=mix(c,vec3(.003,.008,.03),smoothstep(23.,28.,vW.y));
        // city windows twinkle and bloom
        float warm=smoothstep(.05,.35,c.r-c.b*.8)*step(vW.y,8.);
        c*=1.25; c+=c*warm*2.6*(.8+.3*sin(time*2.+h21(floor(vU*vec2(320.,160.)))*30.));
        vec2 mp=vW.xy-vec2(-9.6,11.6); float R=3.25, d=length(mp);
        float sk=smoothstep(6.5,10.,vW.y);
        // halo
        c+=vec3(.10,.17,.32)*(exp(-max(d-R,0.)*.55)*.9+exp(-d*.12)*.35)*sk;
        float disc=smoothstep(R,R-.07,d);
        vec3 m=texture2D(tMoon,mp/(2.*R)+.5).rgb;
        c=mix(c,m*vec3(1.55,1.75,2.1)+vec3(.08,.12,.2),disc);
        // two layers of moving cloud, silver where they cross the moon
        vec2 p=vec2(vW.x*.075,vW.y*.2);
        float a=smoothstep(.40,.74,cl(p))*sk;
        float edge=smoothstep(.45,.6,cl(p))*(1.-smoothstep(.6,.78,cl(p)));
        vec3 cc=vec3(.008,.014,.036)+vec3(.5,.68,1.)*exp(-d*.3)*(.1+edge*.75);
        c=mix(c,cc,a*.88);
        float b=smoothstep(.55,.9,cl(p*2.3+vec2(time*.03,4.)))*sk;
        c=mix(c,vec3(.014,.024,.055)+vec3(.35,.48,.8)*exp(-d*.4)*.4,b*.5);
        gl_FragColor=vec4(c,1.);
      }`
  });
  // rows 0..640 of the picture: from world y -0.5 up to 22.7; above that the top colour repeats
  const skyG = new THREE.PlaneGeometry(150, 34, 1, 1); skyG.translate(0, 15, -44);
  { const uv = skyG.attributes.uv, p = skyG.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 34) / 68, (p.getY(i) + 1.0) / 24); }
  group.add(new THREE.Mesh(skyG, sky));

  // ---------- banks of mist drifting between the roof layers ----------
  const mistG = mergeGeometries([[-10.9, 0.5, 2.6], [-17.2, 0.9, 3.0], [-23, 1.6, 3.6]].map(([z, y, h]) => new THREE.PlaneGeometry(44, h).translate(0, y, z)));
  const mist = new THREE.Mesh(mistG, new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float time;
      ${NOISE}
      void main(){ vec2 p=vec2(vW.x*.22+time*.045+vW.z,vW.y*.9);
        float n=fbm(p+fbm(p*1.9-time*.03)); float a=smoothstep(.28,.75,n)*sin(vU.y*3.14159);
        gl_FragColor=vec4(vec3(.028,.052,.115)*(.7+n),a*.62); }`
  }));
  group.add(mist);

  // ---------- assemble ----------
  for (const [key, list] of buckets) {
    const [name, where] = key.split('|');
    const mesh = new THREE.Mesh(mergeGeometries(list), mats[name]);
    mesh.castShadow = where === 'near' && name !== 'glow'; mesh.receiveShadow = where === 'near';
    group.add(mesh);
  }

  return {
    group,
    key: { dir: [-0.5, 0.62, -0.6], color: 0x9fbcff, intensity: 3.4 },
    rim: { dir: [0.75, 0.4, 0.5], color: 0x93aff2, intensity: 3.0 },
    hemi: { sky: 0x3d5590, ground: 0x241a16, intensity: 2.1 },
    points: [
      { pos: [-5.2, 2.55, -5.8], color: 0xff8a36, intensity: 16, distance: 9, flicker: 0.35 },
      { pos: [6.0, 2.3, -6.1], color: 0xff8a36, intensity: 14, distance: 9, flicker: 0.35 },
      { pos: [-8.2, 1.2, -6.4], color: 0xff9a48, intensity: 8, distance: 7, flicker: 0.2 },
      { pos: [8.4, 2.0, -6.4], color: 0xff9440, intensity: 9, distance: 7, flicker: 0.5 }
    ],
    fog: { color: 0x15223e, density: 0.022, height: 2.6, shafts: 0.55 },
    grade: { exposure: 1.12, contrast: 1.06, saturation: 1.05, lift: [0.0, 0.004, 0.014], gain: [0.98, 1.0, 1.05], bloom: 0.55 },
    floor: { albedo: 'rooftop-floor_a.webp', normal: 'rooftop-floor_n.webp', arm: 'rooftop-floor_r.webp', repeat: [16, 9.5], tint: 0x8a92a0, wet: 0.7, puddles: 0.6, reflect: 1, kind: 'solid' },
    weather: 'rain',
    update(t) { time.value = t; swing(t); }
  };
}
