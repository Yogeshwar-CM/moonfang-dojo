// Ember Foundry: an underground sword foundry lit by its own melt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from '../noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Box with chamfered edges and smooth edge normals, UVs in metres (u along the longest visible run).
function bevelBox(w, h, d, r = 0.015, grain = 'auto') {
  if (Math.min(w, h, d) < 0.045) { // thin slats: a plain box is enough
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < t.count; i++) { const nx = Math.abs(n.getX(i)) > 0.5, ny = Math.abs(n.getY(i)) > 0.5; t.setXY(i, h > w ? (nx ? p.getZ(i) : p.getX(i)) : (ny ? p.getZ(i) : p.getY(i)), h > w ? p.getY(i) : (nx ? p.getZ(i) : p.getX(i))); }
    return g;
  }
  r = Math.min(r, w * 0.3, h * 0.3, d * 0.3);
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], idx = [], vid = {};
  const long = grain === 'auto' ? (h >= w && h >= d ? 1 : w >= d ? 0 : 2) : { x: 0, y: 1, z: 2 }[grain];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const ua = long !== a ? long : b, va = ua === b ? c : b;
    const q = [];
    for (const [sb, sc] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[a] = s * H[a]; p[b] = sb * (H[b] - r); p[c] = sc * (H[c] - r); n[a] = s;
      const i = pos.length / 3; pos.push(...p); nor.push(...n); uv.push(p[va], p[ua]); q.push(i);
      vid[`${a},${s},${sb},${sc}`] = i;
    }
    if (s > 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const corner = (a, sg) => { const b = (a + 1) % 3, c = (a + 2) % 3; return vid[`${a},${sg[a]},${sg[b]},${sg[c]}`]; };
  const tri = (i, j, k) => { // orient outward
    const P = (n) => V(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]), A = P(i), B = P(j), C = P(k);
    const nn = B.clone().sub(A).cross(C.clone().sub(A)); if (nn.dot(A.clone().add(B).add(C)) < 0) idx.push(i, k, j); else idx.push(i, j, k);
  };
  for (let e = 0; e < 3; e++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    const a = (e + 1) % 3, b = (e + 2) % 3, g0 = [0, 0, 0], g1 = [0, 0, 0];
    g0[a] = g1[a] = s1; g0[b] = g1[b] = s2; g0[e] = -1; g1[e] = 1;
    tri(corner(a, g0), corner(b, g0), corner(b, g1)); tri(corner(a, g0), corner(b, g1), corner(a, g1));
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(corner(0, [x, y, z]), corner(1, [x, y, z]), corner(2, [x, y, z]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export default async function build({ quality, tex, glb, rand }) {
  const group = new THREE.Group();
  const U = { time: { value: 0 } };
  const R = (a, b) => a + rand() * (b - a);
  const T = (n, srgb) => tex(`foundry-${n}.webp`, { srgb, repeat: [1, 1] });
  const [sa, sn, sr, ia, in_, ir, ka, kn, farT] = await Promise.all([
    T('stone-a', true), T('stone-n'), T('stone-r'), T('iron-a', true), T('iron-n'), T('iron-r'), T('rock-a', true), T('rock-n'), tex('foundry-far.webp', { srgb: true })]);

  // ---------------------------------------------------------------- light thrown by the melt, per pixel on every solid surface
  const NL = 25;
  const lampPos = Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1));
  const lampCol = Array.from({ length: NL }, () => new THREE.Color(0));
  let nLamp = 0;
  const lamp = (x, y, z, color, power, radius) => { if (nLamp >= NL) return; lampPos[nLamp].set(x, y, z, radius); lampCol[nLamp].set(color).multiplyScalar(power * 1.5); nLamp++; };
  function patch(m) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { lampPos: { value: lampPos }, lampCol: { value: lampCol }, time: U.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vec4 wp4=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            wp4=instanceMatrix*wp4;
          #endif
          vWp=(modelMatrix*wp4).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWp; uniform vec4 lampPos[${NL}]; uniform vec3 lampCol[${NL}]; uniform float time; ${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float big=fbm(vec2(vWp.x+vWp.z*.7, vWp.y*1.3)*.8);
            float streak=vnoise(vec2((vWp.x+vWp.z)*6.,vWp.y*.5));
            diffuseColor.rgb*=.55+.85*big;
            diffuseColor.rgb*=1.-.45*smoothstep(.4,.9,streak)*smoothstep(.25,.8,vnoise(vWp.xy*.7));
            diffuseColor.rgb*=1.-.4*smoothstep(2.5,7.,vWp.y+big*2.);
          }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz);
            vec3 irr=vec3(0.), spec=vec3(0.), vd=normalize(cameraPosition-vWp);
            float fl=.9+.1*sin(time*7.+vWp.x*1.3)*sin(time*4.3+vWp.z);
            for(int i=0;i<${NL};i++){
              vec3 d=lampPos[i].xyz-vWp; float dd=dot(d,d), rr=lampPos[i].w*lampPos[i].w;
              if(dd>rr) continue;
              vec3 l=d*inversesqrt(dd+1e-4);
              float nl=max(dot(nw,l)*.88+.12,0.);
              float f=1.-dd/rr; vec3 e=lampCol[i]*f*f/(dd*.8+.3);
              irr+=e*nl; spec+=e*pow(max(dot(nw,normalize(l+vd)),0.),18.)*step(0.,dot(nw,l));
            }
            reflectedLight.indirectDiffuse+=irr*diffuseColor.rgb*fl;
            reflectedLight.indirectSpecular+=spec*mix(vec3(.04),diffuseColor.rgb,metalnessFactor)*(1.-roughnessFactor)*3.*fl;
          }`);
    };
    m.customProgramCacheKey = () => 'fd';
    return m;
  }
  const rep = (t, k) => { const c = t.clone(); c.repeat.set(k, k); c.needsUpdate = true; return c; };
  const std = (o) => patch(new THREE.MeshStandardMaterial(o));
  const mats = {
    stone: std({ map: rep(sa, 0.5), normalMap: rep(sn, 0.5), roughnessMap: rep(sr, 0.5), color: 0xb4a89c, roughness: 1, normalScale: new THREE.Vector2(1.5, 1.5) }),
    brick: std({ map: rep(sa, 0.9), normalMap: rep(sn, 0.9), roughnessMap: rep(sr, 0.9), color: 0xbc7a58, roughness: 1 }),
    rock: std({ map: rep(ka, 0.45), normalMap: rep(kn, 0.45), color: 0x6c625c, roughness: 0.85, normalScale: new THREE.Vector2(1.8, 1.8) }),
    iron: std({ map: rep(ia, 0.8), normalMap: rep(in_, 0.8), roughnessMap: rep(ir, 0.8), metalnessMap: rep(ir, 0.8), color: 0xa89c94, roughness: 0.75, metalness: 1 }),
    dark: std({ map: rep(ia, 1.3), roughnessMap: rep(ir, 1.3), color: 0x6a605a, roughness: 0.6, metalness: 0.75 }),
    steel: std({ color: 0x8d939c, roughness: 0.28, metalness: 0.95 }),
    wood: std({ map: rep(ka, 2), color: 0x5a3d28, roughness: 0.75 }),
    coal: std({ color: 0x0c0a09, roughness: 0.55 })
  };
  const buckets = {};
  const put = (mat, g, m) => { if (m) g.applyMatrix4(m); (buckets[mat] ||= []).push(g); return g; };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  const B = (mat, w, h, d, x, y, z, r = 0.025, grain) => put(mat, bevelBox(w, h, d, r, grain), M(x, y, z));
  const Cy = (mat, r0, r1, h, seg, m, open) => put(mat, new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), m);
  const rivet = new THREE.SphereGeometry(0.035, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2); rivet.rotateX(Math.PI / 2);
  const rivets = (x0, y0, x1, y1, z, n) => { for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1); put('iron', rivet.clone(), M(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z)); } };
  // displaced rock mass
  const boulder = (x, y, z, sx, sy, sz, det = 3) => {
    const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, uv = g.attributes.uv, s = rand() * 20;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
      const n = 1 + 0.22 * Math.sin(a * 3.1 + s) * Math.sin(b * 2.7 + s * 2) * Math.sin(c * 3.3) + 0.13 * Math.sin(a * 7 + b * 5 + s) * Math.sin(c * 6 - b * 4) + 0.06 * Math.sin((a - c) * 15 + s) * Math.sin(b * 13);
      p.setXYZ(i, a * n * sx, b * n * sy, c * n * sz);
      uv.setXY(i, x + a * sx + c * sz, y + b * sy);
    }
    g.computeVertexNormals(); put('rock', g, M(x, y, z));
  };

  // ---------------------------------------------------------------- hall: walls, pillars, arch
  for (const s of [-1, 1]) {
    B('stone', 8.6, 3.1, 0.5, s * 7.9, 1.55, -9.75);
    B('stone', 8.8, 0.3, 0.72, s * 7.95, 3.22, -9.7, 0.06);
    B('stone', 8.6, 3.4, 0.4, s * 7.9, 5.0, -9.95);
    B('stone', 8.7, 0.45, 0.62, s * 7.95, 0.22, -9.55, 0.07);
    // pilasters
    for (const x of [4.0, 6.55, 10.4]) {
      B('stone', 0.72, 6.6, 0.5, s * x, 3.3, -9.35, 0.07);
      B('stone', 0.96, 0.34, 0.74, s * x, 0.5, -9.3, 0.08); B('stone', 0.96, 0.3, 0.74, s * x, 3.22, -9.3, 0.08);
      for (const y of [1.5, 2.55, 4.3]) { B('iron', 0.8, 0.13, 0.56, s * x, y, -9.33, 0.02); rivets(s * x - 0.3, y, s * x + 0.3, y, -9.04, 4); }
    }
    // riveted iron pillar framing the opening
    B('iron', 0.55, 7.2, 0.55, s * 3.42, 3.6, -9.05, 0.05);
    B('dark', 0.82, 0.55, 0.8, s * 3.42, 0.28, -9.05, 0.08);
    for (const y of [1.1, 2.6, 4.1]) B('dark', 0.68, 0.16, 0.66, s * 3.42, y, -9.05, 0.03);
    rivets(s * 3.25, 0.7, s * 3.25, 5.6, -8.77, 17); rivets(s * 3.59, 0.7, s * 3.59, 5.6, -8.77, 17);
    // rock flanks and ceiling
    boulder(s * 11.6, 1.0, -8.2, 1.9, 2.8, 1.6, 4);
    boulder(s * 10.2, 6.9, -8.6, 2.6, 1.6, 1.5);
    boulder(s * 6.4, 7.6, -9.2, 2.8, 1.3, 1.3);
    boulder(s * 2.9, 7.9, -9.6, 2.0, 1.2, 1.1);
    // foreground pillars, only at the screen edges
    boulder(s * 7.7, 0.2, 3.6, 0.9, 0.9, 0.8);
    B('dark', 0.34, 5.2, 0.34, s * 7.6, 2.6, 3.1, 0.04);
    for (const y of [0.5, 2.2, 3.9]) B('dark', 0.48, 0.14, 0.48, s * 7.6, y, 3.1, 0.02);
  }
  // great arch over the opening
  {
    const sh = new THREE.Shape(); sh.absarc(0, 0, 3.72, Math.PI, 0, true); sh.lineTo(3.12, 0); sh.absarc(0, 0, 3.12, 0, Math.PI, false); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 40 });
    g.scale(1, 0.5, 1); put('iron', g, M(0, 4.55, -9.3));
    for (let i = 0; i <= 26; i++) { const a = Math.PI * i / 26; put('iron', rivet.clone(), M(Math.cos(a) * 3.42, 4.55 + Math.sin(a) * 1.71, -8.9)); }
    B('dark', 7.3, 0.2, 0.3, 0, 6.5, -9.2, 0.03);
  }
  // catwalk railings on the wall ledges
  for (const s of [-1, 1]) {
    for (let x = 3.9; x < 11; x += 0.45) Cy('dark', 0.022, 0.022, 0.75, 5, M(s * x, 3.72, -9.4));
    B('dark', 7.3, 0.06, 0.08, s * 7.5, 4.1, -9.4, 0.015); B('dark', 7.3, 0.035, 0.05, s * 7.5, 3.75, -9.4);
  }

  // ---------------------------------------------------------------- pipes
  const pipe = (pts, r, mat = 'iron') => {
    const path = new THREE.CurvePath(), P = pts.map((p) => V(...p)), bend = r * 2.4;
    let prev = P[0];
    for (let i = 1; i < P.length - 1; i++) {
      const a = P[i].clone().add(P[i - 1].clone().sub(P[i]).setLength(bend)), b = P[i].clone().add(P[i + 1].clone().sub(P[i]).setLength(bend));
      path.add(new THREE.LineCurve3(prev, a)); path.add(new THREE.QuadraticBezierCurve3(a, P[i], b)); prev = b;
    }
    path.add(new THREE.LineCurve3(prev, P[P.length - 1]));
    put(mat, new THREE.TubeGeometry(path, Math.ceil(path.getLength() * 6), r, 9));
    for (let i = 0; i < P.length - 1; i++) {
      const d = P[i + 1].clone().sub(P[i]), L = d.length(); d.normalize();
      for (let t = 0.45; t < L - 0.3; t += 1.5) {
        const m = new THREE.Matrix4().compose(P[i].clone().addScaledVector(d, t), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(1, 1, 1));
        Cy('dark', r * 1.34, r * 1.34, 0.09, 10, m);
      }
    }
  };
  pipe([[-13, 4.55, -9.2], [-6.2, 4.55, -9.2], [-6.2, 2.7, -9.0], [-4.6, 2.7, -9.0], [-4.6, 0.3, -9.0]], 0.13);
  pipe([[13, 2.55, -9.05], [6.0, 2.55, -9.05], [6.0, 6.8, -9.1]], 0.17);
  pipe([[13, 2.15, -9.1], [4.45, 2.15, -9.1], [4.45, 0.2, -9.1]], 0.085);
  pipe([[-10.9, 0, -8.9], [-10.9, 7, -8.9]], 0.2);
  pipe([[10.95, 0, -8.8], [10.95, 7, -8.8]], 0.14);

  // ---------------------------------------------------------------- furnace mouths
  const fireGeos = [];
  const furnace = (x, z, w, h) => {
    const arch = (ww, hh) => { const s = new THREE.Shape(); s.moveTo(-ww / 2, 0); s.lineTo(ww / 2, 0); s.lineTo(ww / 2, hh - ww / 2); s.absarc(0, hh - ww / 2, ww / 2, 0, Math.PI, false); s.closePath(); return s; };
    const outer = arch(w + 0.75, h + 0.5); outer.holes.push(arch(w, h));
    put('brick', new THREE.ExtrudeGeometry(outer, { depth: 0.6, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 20 }), M(x, 0.45, z - 0.25));
    const rim = arch(w + 0.14, h + 0.08); rim.holes.push(arch(w - 0.04, h - 0.04));
    put('iron', new THREE.ExtrudeGeometry(rim, { depth: 0.08, bevelEnabled: false, curveSegments: 20 }), M(x, 0.45, z + 0.36));
    B('stone', w + 1.0, 0.46, 0.95, x, 0.23, z + 0.05, 0.07);
    for (let k = -2; k <= 2; k++) B('dark', 0.035, h * 0.45, 0.035, x + k * w / 5, 0.45 + h * 0.22, z + 0.38);
    B('dark', w + 0.1, 0.05, 0.05, x, 0.45 + h * 0.4, z + 0.39);
    const g = new THREE.PlaneGeometry(w + 0.1, h + 0.05); g.translate(x, 0.45 + h / 2, z - 0.12);
    g.setAttribute('seed', new THREE.Float32BufferAttribute(Array(4).fill(x), 1)); fireGeos.push(g);
    // hood and flue
    put('rock', new THREE.CylinderGeometry(0.42, (w + 0.8) / 1.41, 1.0, 4, 1), M(x, h + 1.45, z - 0.05, 0, Math.PI / 4, 0));
    B('iron', w + 0.85, 0.14, 0.9, x, h + 0.98, z - 0.02, 0.03); rivets(x - w / 2 - 0.3, h + 0.98, x + w / 2 + 0.3, h + 0.98, z + 0.45, 8);
    Cy('dark', 0.34, 0.34, 3.5, 12, M(x, h + 3.6, z - 0.1));
  };
  furnace(-8.4, -9.15, 1.5, 1.7); furnace(7.9, -9.15, 1.7, 1.85); furnace(-5.25, -9.35, 0.85, 1.15);
  group.add(new THREE.Mesh(mergeGeometries(fireGeos), new THREE.ShaderMaterial({
    uniforms: { time: U.time },
    vertexShader: 'attribute float seed; varying vec2 vu; varying float vs; void main(){ vu=uv; vs=seed; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vu; varying float vs; uniform float time; ${NOISE}
      void main(){
        vec2 p=vec2((vu.x-.5)*2.,vu.y);
        float n=fbm(vec2(p.x*2.2+vs, p.y*2.4-time*1.7)), n2=fbm(vec2(p.x*5.-vs, p.y*5.-time*3.));
        float f=smoothstep(.95,.0,p.y*.95+abs(p.x)*.45-(n-.45)*1.3);
        float coals=smoothstep(.3,.08,p.y)*smoothstep(.35,.7,vnoise(p*vec2(9.,26.)+vs+vec2(0.,sin(time+vs)*.3)));
        vec3 c=vec3(.11,.012,.003)+vec3(1.5,.24,.02)*f*(.5+n2)+vec3(2.6,1.2,.25)*pow(f,3.)*n2+vec3(3.2,1.3,.3)*coals;
        gl_FragColor=vec4(c,1.);
      }`
  })));

  // ---------------------------------------------------------------- gears, slowly turning
  const gearSpecs = [[-8.3, 4.85, -9.2, 1.55, 22, 0.11], [-6.35, 3.95, -9.22, 0.62, 9, -0.2694], [8.0, 5.0, -9.25, 1.35, 20, -0.09], [9.75, 4.1, -9.2, 0.6, 9, 0.2]];
  const gears = gearSpecs.map(([x, y, z, r, teeth, spd]) => {
    const s = new THREE.Shape(), depth = 0.11;
    for (let i = 0; i < teeth; i++) {
      const a = i / teeth * Math.PI * 2, st = Math.PI * 2 / teeth;
      [[0, r - depth], [0.18, r - depth], [0.3, r + depth * 0.6], [0.6, r + depth * 0.6], [0.72, r - depth]].forEach(([k, rr], j) => { const q = a + k * st; if (!i && !j) s.moveTo(Math.cos(q) * rr, Math.sin(q) * rr); else s.lineTo(Math.cos(q) * rr, Math.sin(q) * rr); });
    }
    const spokes = r > 1 ? 6 : 4;
    for (let i = 0; i < spokes; i++) {
      const h = new THREE.Path(), a0 = i / spokes * Math.PI * 2 + 0.14, a1 = (i + 1) / spokes * Math.PI * 2 - 0.14;
      h.absarc(0, 0, r * 0.74, a0, a1, false); h.absarc(0, 0, r * 0.3, a1 - 0.08, a0 + 0.08, true); h.closePath(); s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 6 });
    const hub = new THREE.CylinderGeometry(r * 0.17, r * 0.19, 0.3, 14); hub.rotateX(Math.PI / 2); hub.translate(0, 0, 0.12);
    const ring = new THREE.TorusGeometry(r * 0.84, 0.035, 5, 36); ring.translate(0, 0, 0.19);
    const axle = new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.5, 8); axle.rotateX(Math.PI / 2); axle.translate(0, 0, 0.1);
    const mesh = new THREE.Mesh(mergeGeometries([g, hub, ring, axle].map((q) => (q.index ? q.toNonIndexed() : q))), mats.iron);
    mesh.position.set(x, y, z); mesh.rotation.z = rand(); mesh.userData.spd = spd; mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  });

  // ---------------------------------------------------------------- the melt
  const melt = (crust, flowing) => new THREE.ShaderMaterial({
    uniforms: { time: U.time }, side: THREE.DoubleSide, defines: flowing ? { FALL: 1 } : {},
    vertexShader: `attribute vec3 flow; varying vec2 vu; varying vec3 vf; uniform float time;
      void main(){ vu=uv; vf=flow; vec3 p=position;
        #ifdef FALL
          p.x+=sin(uv.y*7.-time*9.+flow.z*6.)*.018*min(uv.y,1.); p.z+=sin(uv.y*11.-time*13.)*.012;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vu; varying vec3 vf; uniform float time; ${NOISE}
      vec3 ramp(float h){
        vec3 c=mix(vec3(.05,.008,.004),vec3(.62,.045,.004),smoothstep(.05,.36,h));
        c=mix(c,vec3(2.2,.36,.015),smoothstep(.33,.62,h));
        c=mix(c,vec3(4.4,1.5,.12),smoothstep(.6,.85,h));
        return mix(c,vec3(6.,3.9,1.2),smoothstep(.84,1.05,h)); }
      void main(){
        #ifdef FALL
          float u=vu.x, d=vu.y; // d = metres fallen
          float n=fbm(vec2(u*5.+vf.z*9., d*1.25-time*3.1)), n2=vnoise(vec2(u*17., d*2.6-time*5.6+vf.z));
          float edge=abs(u-.5)*2.;
          float skin=smoothstep(.5,.68,fbm(vec2(u*9.+vf.z*3.+sin(d*2.-time*3.)*.4, d*.75-time*2.3)));
          float h=.76+(n-.47)*1.15+(n2-.5)*.55-pow(edge,3.)*.5-d*.03-skin*.42;
          if(edge>.72+.28*vnoise(vec2(vf.z*4.+step(.5,u)*7., d*3.-time*4.))) discard;
          gl_FragColor=vec4(ramp(h)*vf.y,1.);
        #else
          vec2 p=vec2(vu.x-time*vf.x, vu.y);
          vec2 w=vec2(fbm(p*1.7+time*.05), fbm(p*1.7+7.3-time*.04))-.47;
          vec2 q=p*vec2(2.1,2.9)+w*2.4;
          // cooling plates with bright cracks between them
          vec2 c=floor(q), f=fract(q); float d1=9., d2=9.;
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 o=h22(c+g); o=.5+.4*sin(time*.25+6.28*o); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
          float crack=1.-smoothstep(.02,.2,d2-d1);
          float hot=fbm(p*.8-time*.11);
          float cr=clamp(vf.y+(.5-hot)*1.2,0.,1.);
          float liquid=.62+(fbm(q*1.6-time*.2)-.47)*.9;
          float plate=.13+.3*smoothstep(.0,.55,d1)*.35+crack*(.5+.3*hot)+(vnoise(q*7.)-.5)*.08;
          float h=mix(liquid,plate,smoothstep(.25,.6,cr));
          float bank=smoothstep(.1,0.,min(vf.z,1.-vf.z)); h=mix(h,.55+.2*vnoise(p*9.),bank*.6);
          gl_FragColor=vec4(ramp(h),1.);
        #endif
      }`
  });
  const flatGeos = [], fallGeos = [];
  // horizontal pool: flow speed, crustiness along x
  const pool = (x0, x1, z0, z1, y, speed, crust) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) * 2), 1); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv, f = [];
    for (let i = 0; i < p.count; i++) { f.push(speed, typeof crust === 'function' ? crust(p.getX(i)) : crust, p.getZ(i) > (z0 + z1) / 2 ? 0 : 1); uv.setXY(i, p.getX(i), p.getZ(i)); }
    g.setAttribute('flow', new THREE.Float32BufferAttribute(f, 3)); flatGeos.push(g);
  };
  // falling stream: from top point, leaving with a little forward speed, to y1
  const fall = (x, y0, z0, y1, zFwd, w0, w1, bright, seed) => {
    const n = 24, g = new THREE.PlaneGeometry(1, 1, 6, n), p = g.attributes.position, uv = g.attributes.uv, f = [];
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), t = 1 - uv.getY(i), y = y0 - (y0 - y1) * t, w = w0 + (w1 - w0) * t;
      p.setXYZ(i, x + (u - 0.5) * w, y, z0 + zFwd * Math.sqrt(t) + Math.sin(u * Math.PI) * w * 0.25);
      uv.setXY(i, u, t * (y0 - y1)); f.push(0, bright, seed);
    }
    g.setAttribute('flow', new THREE.Float32BufferAttribute(f, 3)); fallGeos.push(g);
  };

  // main channel behind the fight lane, calmer and crusted in the middle so the fighters read
  const CZ = -5.75;
  const crustX = (x) => 0.78 - 0.55 * THREE.MathUtils.smoothstep(Math.abs(x), 1.8, 5.2);
  pool(-12.5, 12.5, CZ - 0.8, CZ + 0.72, 0.25, 0.16, crustX);
  for (const [z, h] of [[CZ + 0.86, 0.235], [CZ - 0.96, 0.46]]) {
    let x = -12.5;
    while (x < 12.5) { const w = R(0.7, 1.35); B('stone', w - 0.025, h + R(-0.02, 0.03), 0.34 + R(-0.03, 0.04), x + w / 2, h / 2, z + R(-0.02, 0.02), 0.045); x += w; }
  }
  for (const x of [-7.4, -2.6, 2.6, 7.4]) { B('iron', 0.22, 0.07, 2.1, x, 0.43, CZ - 0.02, 0.015); B('iron', 0.22, 0.45, 0.1, x, 0.23, CZ + 1.05, 0.02); rivets(x, 0.34, x, 0.12, CZ + 1.11, 2); }

  // the great fall on the left: a stone spout high on the wall, into a basin that feeds the channel
  const FX = -5.3;
  B('stone', 1.5, 0.5, 1.7, FX, 4.55, -8.75, 0.08);
  for (const s of [-1, 1]) { B('stone', 0.26, 0.34, 1.75, FX + s * 0.62, 4.93, -8.72, 0.06); B('iron', 0.1, 0.62, 0.1, FX + s * 0.78, 4.72, -7.95); B('dark', 0.16, 0.16, 1.9, FX + s * 0.55, 4.18, -8.8, 0.03); }
  B('iron', 1.7, 0.14, 0.14, FX, 4.36, -7.92, 0.03); rivets(FX - 0.7, 4.36, FX + 0.7, 4.36, -7.84, 7);
  boulder(FX, 5.8, -9.6, 1.6, 1.0, 0.7);
  pool(FX - 0.5, FX + 0.5, -9.4, -7.92, 4.83, 0.0, 0.1);
  fall(FX, 4.84, -7.95, 0.22, 1.55, 0.72, 0.5, 1.0, 0.3);
  fall(FX - 0.34, 4.8, -7.98, 0.22, 1.25, 0.16, 0.1, 0.75, 1.7);
  fall(FX + 0.38, 4.8, -7.98, 0.22, 1.75, 0.11, 0.07, 0.8, 3.1);
  // thin second fall far right
  B('stone', 0.6, 0.3, 1.0, 9.2, 3.9, -9.1, 0.06); pool(9.05, 9.35, -9.0, -8.62, 4.07, 0, 0.1); fall(9.2, 4.07, -8.62, 0.22, 0.6, 0.2, 0.12, 0.8, 5.2);
  pool(8.6, 9.8, -8.7, -7.6, 0.18, 0.02, 0.45);
  B('stone', 1.5, 0.3, 0.3, 9.2, 0.15, -7.5, 0.07);

  // ---------------------------------------------------------------- the crucible on its chains
  const CX = 4.75, CY = 3.15, TILT = 0.5;
  const chains = []; // [top, length]
  {
    const base = M(CX, CY, CZ, 0, 0, TILT);
    const prof = [[0.001, -0.78], [0.5, -0.76], [0.66, -0.66], [0.76, -0.2], [0.86, 0.46], [0.95, 0.5], [0.95, 0.62], [0.82, 0.62], [0.72, 0.3], [0.001, 0.26]].map(([a, b]) => new THREE.Vector2(a, b));
    put('iron', new THREE.LatheGeometry(prof, 28), base);
    for (const [y, r] of [[-0.55, 0.715], [0.0, 0.795], [0.42, 0.86]]) put('dark', new THREE.TorusGeometry(r, 0.05, 6, 30), base.clone().multiply(M(0, y, 0, Math.PI / 2, 0, 0)));
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; put('iron', new THREE.SphereGeometry(0.04, 6, 4), base.clone().multiply(M(Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85))); }
    const top = new THREE.CircleGeometry(0.8, 28); top.rotateX(-Math.PI / 2); top.applyMatrix4(base.clone().multiply(M(0, 0.54, 0)));
    const uv = top.attributes.uv, p = top.attributes.position, f = [];
    for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i), p.getZ(i)); f.push(0.05, 0.3, 0.5); }
    top.setAttribute('flow', new THREE.Float32BufferAttribute(f, 3)); flatGeos.push(top);
    // yoke
    for (const s of [-1, 1]) {
      Cy('dark', 0.13, 0.13, 0.36, 12, M(CX, CY, CZ + s * 0.92, Math.PI / 2, 0, 0));
      B('iron', 0.16, 1.5, 0.12, CX, CY + 0.7, CZ + s * 1.04, 0.02);
    }
    B('iron', 0.34, 0.24, 2.35, CX, CY + 1.52, CZ, 0.04);
    put('dark', new THREE.TorusGeometry(0.18, 0.055, 6, 18), M(CX, CY + 1.8, CZ));
    B('dark', 1.6, 0.2, 0.2, CX, 7.0, CZ, 0.03);
    for (const s of [-1, 1]) chains.push([V(CX + s * 0.55, 7.0, CZ), 5.05, 0.0, V(CX + s * 0.05, CY + 1.93, CZ)]);
    // the pour
    const lx = CX - Math.cos(TILT) * 0.93 + -Math.sin(TILT) * 0.56, ly = CY - Math.sin(TILT) * 0.93 + Math.cos(TILT) * 0.56;
    // pouring spout with metal running along it
    put('iron', bevelBox(0.34, 0.09, 0.34, 0.03, 'x'), M(lx + 0.06, ly - 0.06, CZ, 0, 0, 0.22));
    { // the metal sheeting over the lip, seen from the front
      const g = new THREE.PlaneGeometry(0.5, 0.085, 4, 1), p = g.attributes.position, uv = g.attributes.uv, f = [];
      for (let i = 0; i < p.count; i++) { f.push(0.7, 0.05, p.getY(i) > 0 ? 0.3 : 0.7); uv.setXY(i, p.getX(i), p.getY(i)); }
      g.setAttribute('flow', new THREE.Float32BufferAttribute(f, 3)); g.applyMatrix4(M(lx + 0.13, ly + 0.035, CZ + 0.2, 0, 0, 0.24)); flatGeos.push(g);
    }
    fall(lx - 0.1, ly + 0.04, CZ + 0.2, 0.27, -0.06, 0.16, 0.1, 0.95, 8.4);
    lamp(lx, ly + 0.25, CZ + 0.7, 0xff7a20, 1.0, 2.6); lamp(CX + 0.2, CY - 1.3, CZ + 1.0, 0xff6a18, 1.6, 2.8);
  }
  group.add(new THREE.Mesh(mergeGeometries(flatGeos.map((g) => g.toNonIndexed())), melt(0, false)));
  group.add(new THREE.Mesh(mergeGeometries(fallGeos), melt(0, true)));

  // ---------------------------------------------------------------- anvils on stumps
  const anvil = (x, z, ry, k = 1) => {
    const base = M(x, 0, z, 0, ry, 0).multiply(new THREE.Matrix4().makeScale(k, k, k));
    Cy('wood', 0.3, 0.36, 0.5, 14, base.clone().multiply(M(0, 0.25, 0)));
    for (const y of [0.09, 0.42]) put('dark', new THREE.TorusGeometry(y < 0.2 ? 0.35 : 0.31, 0.018, 5, 20), base.clone().multiply(M(0, y, 0, Math.PI / 2, 0, 0)));
    const ext = (pts, depth) => { const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -depth / 2); return g; };
    put('dark', ext([[-0.27, 0.5], [0.27, 0.5], [0.25, 0.56], [0.13, 0.6], [-0.13, 0.6], [-0.25, 0.56]], 0.24), base);
    put('dark', ext([[-0.13, 0.59], [0.13, 0.59], [0.09, 0.66], [0.11, 0.74], [0.24, 0.79], [-0.24, 0.79], [-0.11, 0.74], [-0.09, 0.66]], 0.13), base);
    put('iron', ext([[-0.38, 0.78], [0.3, 0.78], [0.3, 0.9], [-0.38, 0.9]], 0.19), base);
    const horn = new THREE.ConeGeometry(0.088, 0.34, 12); horn.rotateZ(-Math.PI / 2); horn.scale(1, 0.75, 1); put('iron', horn, base.clone().multiply(M(0.47, 0.83, 0)));
  };
  anvil(-4.7, -3.0, 0.15, 1.1); anvil(5.7, -3.3, Math.PI - 0.3, 1.0); anvil(-8.3, -3.6, -0.4, 0.9);

  // ---------------------------------------------------------------- swords
  const bladeShape = (len, w) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.quadraticCurveTo(w * 0.62, len * 0.6, w * 0.42, len * 0.86); s.quadraticCurveTo(w * 0.25, len * 0.96, -w * 0.3, len); s.quadraticCurveTo(-w * 0.35, len * 0.6, -w / 2, 0); return s; };
  const sword = (m, len = 0.95) => {
    const blade = new THREE.ExtrudeGeometry(bladeShape(len, 0.075), { depth: 0.006, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 5 });
    put('steel', blade, m);
    put('iron', new THREE.CylinderGeometry(0.062, 0.062, 0.022, 10), m.clone().multiply(M(0, -0.012, 0)));
    put('wood', new THREE.CylinderGeometry(0.021, 0.024, 0.26, 7), m.clone().multiply(M(0, -0.155, 0)));
    put('iron', new THREE.SphereGeometry(0.03, 7, 5), m.clone().multiply(M(0, -0.3, 0)));
  };
  const rack = (x, z, ry, n) => {
    const base = M(x, 0, z, 0, ry, 0), W = n * 0.2 + 0.2;
    const P = (mat, w, h, d, px, py, pz) => put(mat, bevelBox(w, h, d, 0.02), base.clone().multiply(M(px, py, pz)));
    for (const s of [-1, 1]) { P('wood', 0.11, 1.65, 0.11, s * W / 2, 0.82, -0.1); P('wood', 0.12, 0.1, 0.62, s * W / 2, 0.05, 0); }
    P('wood', W + 0.15, 0.11, 0.08, 0, 1.45, -0.08); P('wood', W, 0.1, 0.14, 0, 0.32, 0.05); P('dark', W + 0.02, 0.035, 0.03, 0, 1.52, -0.04);
    for (let i = 0; i < n; i++) sword(base.clone().multiply(M(-W / 2 + 0.2 + i * 0.2, 0.68 + R(-0.02, 0.02), 0.04, -0.09, 0, R(-0.02, 0.02))), R(0.85, 1.12));
  };
  rack(-6.45, -4.2, 0.22, 7); rack(6.9, -4.3, -0.25, 6); rack(-3.45, -7.5, 0, 6);
  // fresh blades cooling in a quench trough
  {
    B('wood', 1.5, 0.42, 0.5, 4.05, 0.23, -3.75, 0.03);
    for (const x of [3.45, 4.05, 4.65]) B('dark', 0.07, 0.46, 0.54, x, 0.24, -3.75, 0.012);
    B('coal', 1.36, 0.02, 0.36, 4.05, 0.45, -3.75);
    for (let i = 0; i < 4; i++) sword(M(3.6 + i * 0.3, 0.62, -3.75, 0, 0, Math.PI + R(-0.25, 0.25)), 0.6);
  }
  // tool rail between the racks
  for (let k = 0; k < 9; k++) { const x = 4.0 + k * 0.23, h = R(0.45, 0.8); Cy('dark', 0.016, 0.016, h, 5, M(x, 1.95 - h / 2, -9.0)); B(k % 2 ? 'iron' : 'dark', 0.15, 0.09, 0.09, x, 1.95 - h, -9.0, 0.015); }
  B('dark', 2.2, 0.06, 0.06, 4.9, 1.95, -9.03);

  // coal heaps
  for (const [cx, cz, n] of [[-7.6, -4.9, 40], [8.2, -3.0, 30], [-3.9, -4.4, 14]]) for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = Math.sqrt(rand()) * 0.75, s = R(0.07, 0.15);
    const g = new THREE.IcosahedronGeometry(s, 0); put('coal', g, M(cx + Math.cos(a) * d, (0.75 - d) * 0.45 + s * 0.3, cz + Math.sin(a) * d * 0.6, rand() * 3, rand() * 3, 0));
  }

  // ---------------------------------------------------------------- scanned props
  const prop = async (name, list, tint) => {
    const root = await glb(`foundry-${name}.glb`); root.updateMatrixWorld(true);
    let src; root.traverse((o) => { if (o.isMesh && !src) src = o; });
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    const mat = src.material; if (tint) mat.color.set(tint); patch(mat);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, s = 1, ry = 0, rz = 0, rx = 0], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(s, s, s))));
    im.castShadow = im.receiveShadow = true; group.add(im);
  };
  await Promise.all([
    prop('barrel_03', [[-7.15, 0, -2.4, 1, 0.4], [-7.7, 0, -2.9, 0.9, 2], [7.0, 0, -2.3, 1.05, 1], [7.65, 0, -2.75, 0.95, 3], [-3.8, 0, -8.2, 1.1, 1], [-6.9, 0, 3.2, 1, 0], [7.0, 0, 3.4, 1, 2]], 0x9a8a80),
    prop('wooden_bucket_01', [[-3.75, 0, -2.6, 1.0, 0.6], [6.35, 0, -2.5, 0.9, 2.2], [3.0, 0, -4.2, 0.8, 0]], 0xa08878),
    prop('sledgehammer_01', [[-4.2, 0.0, -2.75, 1, 0.5, 0.28], [6.15, 0.0, -3.0, 0.9, 2.5, -0.3]]),
    prop('rock_07', [[-9.2, 0, -4.6, 4.5, 1], [9.4, 0, -4.9, 5.5, 2], [-10, 0, -2.6, 6, 4], [10.2, 0, -2.0, 5, 5], [-7.5, 0, 3.9, 3.5, 2], [7.6, 0, 3.8, 3.8, 1], [-3.0, 0, -8.0, 2.6, 3], [3.2, 0, -8.1, 3.0, 1.5]], 0x776a62)
  ]);

  // ---------------------------------------------------------------- hanging chains (instanced links, swaying)
  chains.push([V(-6.9, 7.2, -3.2), 4.1], [V(-3.9, 7.4, -7.4), 3.3], [V(-2.5, 7.6, -8.4), 2.6], [V(2.6, 7.6, -8.2), 2.9], [V(6.7, 7.2, -3.6), 3.7], [V(7.3, 7.2, -4.4), 4.6],
    [V(-9.3, 7.2, -5.4), 3.8], [V(8.9, 7.4, -6.8), 3.4], [V(-7.0, 6.6, 3.3), 3.6], [V(6.85, 6.6, 3.0), 2.9]);
  {
    const link = new THREE.TorusGeometry(0.062, 0.018, 4, 9); link.scale(1, 1.45, 1);
    const data = [];
    for (const [top, len, sway = 1, end] of chains) {
      const bottom = end || V(top.x, top.y - len, top.z), d = bottom.clone().sub(top), L = d.length(); d.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d), n = Math.floor(L / 0.135), ph = rand() * 6;
      for (let i = 0; i < n; i++) data.push({ p: top.clone().addScaledVector(d, i * 0.135), q: q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (i % 2) * Math.PI / 2 + 0.3)), sway: sway * Math.pow(i / n, 2) * 0.11 * (len / 4), ph });
      if (!end) { // hook
        const g = new THREE.TorusGeometry(0.11, 0.028, 5, 14, 4.4); data.hooks ||= []; data.hooks.push({ g, p: V(top.x, top.y - n * 0.135 - 0.08, top.z), sway: sway * 0.11 * (len / 4), ph });
      }
    }
    const swayShader = (m, instanced) => {
      patch(m);
      const inner = m.onBeforeCompile;
      m.onBeforeCompile = (s) => {
        inner(s);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sw; uniform float time;')
          .replace('#include <project_vertex>', `
            vec4 mvPosition=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              mvPosition=instanceMatrix*mvPosition;
            #endif
            mvPosition.x+=sin(time*.85+sw.y)*sw.x; mvPosition.z+=sin(time*.62+sw.y*1.7)*sw.x*.5;
            mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
      };
      m.customProgramCacheKey = () => 'fdsw';
      return m;
    };
    const chainMat = swayShader(new THREE.MeshStandardMaterial({ color: 0x3a332e, roughness: 0.42, metalness: 0.85 }));
    const sw = new Float32Array(data.length * 2);
    const im = new THREE.InstancedMesh(link, chainMat, data.length);
    data.forEach((l, i) => { im.setMatrixAt(i, new THREE.Matrix4().compose(l.p, l.q, V(1, 1, 1))); sw.set([l.sway, l.ph], i * 2); });
    link.setAttribute('sw', new THREE.InstancedBufferAttribute(sw, 2));
    im.frustumCulled = false; group.add(im);
    const hooks = data.hooks.map((h) => {
      const g = h.g; g.rotateZ(2.4); g.translate(h.p.x, h.p.y, h.p.z);
      const a = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < a.length; i += 2) a.set([h.sway, h.ph], i);
      g.setAttribute('sw', new THREE.BufferAttribute(a, 2)); return g;
    });
    group.add(new THREE.Mesh(mergeGeometries(hooks), chainMat));
  }

  for (const [name, list] of Object.entries(buckets)) {
    const geos = list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
      return n;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), mats[name]);
    mesh.castShadow = name !== 'rock' && name !== 'coal'; mesh.receiveShadow = true; group.add(mesh);
  }

  // ---------------------------------------------------------------- far cavern matte
  {
    const W = 35, FULL = W * 720 / 1280, top = 1.55 + FULL * 515 / 720, bottom = -0.05, h = top - bottom;
    const g = new THREE.PlaneGeometry(W, h), vMin = 1 - h / FULL * 720 / 610, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, vMin + uv.getY(i) * (1 - vMin));
    const far = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: farT, toneMapped: false, color: new THREE.Color(1.6, 1.65, 1.75) }));
    far.position.set(0, bottom + h / 2, -18.8); group.add(far);
  }

  // ---------------------------------------------------------------- smoke, heat glow, light shaft (soft cards)
  {
    // x, y (centre), z, width, height, kind (0 smoke, 1 glow, 2 shaft), strength, tilt
    const cards = [[-5.2, 0.9, -5.85, 2.6, 2.0, 1, 0.55, 0], [3.9, 0.7, -5.7, 1.8, 1.5, 1, 0.5, 0], [-5.3, 2.4, -7.4, 1.8, 5.0, 1, 0.16, 0], [-5.3, 0.55, -6.1, 1.5, 0.8, 1, 1.1, 0], [-5.0, 1.3, -6.2, 2.6, 2.4, 0, 0.4, 0], [-6.0, 3.2, -6.6, 4.5, 5.0, 0, 0.28, 0], [4.4, 4.6, -6.6, 3.6, 3.4, 0, 0.3, 0],
      [0, 1.6, -13, 14, 4.5, 0, 0.3, 0], [-7, 5.6, -8.4, 7, 3, 0, 0.45, 0], [7.5, 5.8, -8.5, 7, 3, 0, 0.45, 0], [1.9, 4.6, -7.6, 2.7, 9.5, 2, 0.17, -0.33]];
    const geos = cards.map(([x, y, z, w, h, k, a, tilt], i) => {
      const g = new THREE.PlaneGeometry(w, h); g.rotateZ(tilt); g.translate(x, y, z);
      g.setAttribute('info', new THREE.Float32BufferAttribute(Array(4).fill([i * 5.7, k, a]).flat(), 3)); return g;
    });
    const fx = new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({
      uniforms: { time: U.time }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 info; varying vec2 vu; varying vec3 vi, vw; void main(){ vu=uv; vi=info; vw=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vu; varying vec3 vi, vw; uniform float time; ${NOISE}
        void main(){
          vec2 p=(vu-.5)*2.;
          if(vi.y<.5){ // smoke, lit orange from below
            float n=fbm(vec2(vu.x*3.5+vi.x+time*.03, vu.y*2.6-time*.12)+fbm(vu*3.+time*.04));
            float a=smoothstep(.36,.75,n)*smoothstep(1.,.15,length(p))*vi.z;
            vec3 c=mix(vec3(.16,.055,.022),vec3(.035,.038,.05),smoothstep(.1,.8,vu.y));
            gl_FragColor=vec4(c*a,a);
          } else if(vi.y<1.5){
            float a=exp(-dot(p,p)*3.5)*(1.-smoothstep(.7,1.,length(p)))*(.85+.15*sin(time*6.+vi.x))*vi.z;
            gl_FragColor=vec4(vec3(1.1,.32,.04)*a,0.);
          } else {
            float x=p.x/(.45+.55*(1.-vu.y));
            float beam=smoothstep(1.,.0,abs(x))*(.55+.75*fbm(vec2(x*3.5+time*.03,time*.05)));
            float dust=.7+.6*fbm(vec2(vu.x*4.,vu.y*9.+time*.22));
            float a=beam*dust*smoothstep(.02,.45,vu.y)*smoothstep(1.,.8,vu.y)*vi.z;
            gl_FragColor=vec4(vec3(.34,.55,1.)*a,0.);
          }
        }`
    }));
    fx.layers.set(1); group.add(fx);
  }

  // ---------------------------------------------------------------- sparks at the splash points
  {
    const src = [[FX, 0.3, -6.4, 110, 1], [CX - 1.2, 0.3, -5.6, 55, 0.7], [9.2, 0.25, -8.0, 18, 0.6], [FX, 4.85, -7.9, 16, 0.4]];
    const pos = [], vel = [];
    for (const [x, y, z, n, k] of src) for (let i = 0; i < n; i++) { pos.push(x + R(-0.25, 0.25), y, z + R(-0.15, 0.15)); vel.push(R(-1.4, 1.4) * k, R(1.2, 3.8) * k, R(-0.5, 0.8) * k, rand()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('vel', new THREE.Float32BufferAttribute(vel, 4));
    const sparks = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { time: U.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 vel; uniform float time; varying float vl;
        void main(){ float life=.35+vel.w*.55; float t=mod(time+vel.w*13.,life); vec3 p=position+vel.xyz*t; p.y-=4.9*t*t; p.y=max(p.y,.2);
          vl=1.-t/life; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(2.+vel.w*3.5)*(.35+.65*vl)*(38./-mv.z); }`,
      fragmentShader: 'varying float vl; void main(){ float a=smoothstep(.5,.1,length(gl_PointCoord-.5)); gl_FragColor=vec4(vec3(5.,1.8,.3)*vl*a,1.); }'
    }));
    sparks.layers.set(1); sparks.frustumCulled = false; group.add(sparks);
  }

  // light from the melt
  lamp(FX, 0.8, -5.8, 0xff6a18, 6, 5.5); lamp(FX, 2.6, -6.9, 0xff6a18, 4.5, 4.5); lamp(FX, 4.9, -7.6, 0xff7a20, 2.0, 3);
  lamp(-2.4, 0.7, CZ + 0.2, 0xff4c10, 1.2, 3.2); lamp(2.4, 0.7, CZ + 0.2, 0xff4c10, 1.3, 3.2);
  lamp(3.6, 0.8, CZ + 0.2, 0xff6a18, 3.0, 3.8); lamp(6.9, 0.8, CZ + 0.3, 0xff5a14, 3.0, 4.2); lamp(-8.6, 0.8, CZ + 0.2, 0xff5a14, 3.0, 4.2);
  lamp(3.9, 3.9, -5.6, 0xff7a20, 2.0, 2.8);
  lamp(-8.4, 1.3, -8.2, 0xff5c14, 4.5, 4.5); lamp(7.9, 1.4, -8.2, 0xff5c14, 4.5, 4.8); lamp(-5.25, 1.1, -8.6, 0xff5c14, 1.5, 2.5);
  lamp(9.2, 1.2, -7.6, 0xff6a18, 2.5, 3.5);
  lamp(-8.0, 4.6, -7.6, 0xff6a20, 3.0, 4.5); lamp(7.8, 4.7, -7.6, 0xff6a20, 3.0, 4.5);
  lamp(4.4, 2.2, -4.2, 0xff8028, 2.2, 3.4); lamp(-4.2, 3.6, -7.4, 0xff7a20, 2.2, 4);
  lamp(6.0, 5.4, -6.0, 0x5a86ff, 1.6, 4.5);
  lamp(1.0, 5.6, -7.0, 0x5a86ff, 2.6, 6); lamp(-2.5, 4.5, -7.5, 0x4a70d0, 1.0, 4);

  return {
    group,
    key: { dir: [-0.62, 0.55, 0.56], color: 0xffa262, intensity: 2.8 },
    rim: { dir: [0.45, 0.7, -0.6], color: 0x6c9cff, intensity: 2.8 },
    hemi: { sky: 0x46619a, ground: 0x4a2010, intensity: 1.35 },
    points: [
      { pos: [-4.8, 1.3, -4.7], color: 0xff6014, intensity: 20, distance: 10, flicker: 0.6 },
      { pos: [4.0, 1.1, -4.6], color: 0xff6a18, intensity: 14, distance: 8, flicker: 0.6 },
      { pos: [0, 0.6, -5.3], color: 0xff440c, intensity: 4, distance: 5, flicker: 0.8 },
      { pos: [0.6, 5.2, -3.6], color: 0x5080ff, intensity: 5, distance: 8, flicker: 0 }
    ],
    envIntensity: 0.8,
    fog: { color: 0x1a120f, density: 0.022, height: 2.4, shafts: 0.3 },
    grade: { exposure: 1.18, contrast: 1.08, saturation: 1.02, lift: [0.0, 0.002, 0.008], gain: [1.02, 1.0, 1.0], bloom: 0.5 },
    floor: { albedo: 'foundry-floor-a.webp', normal: 'foundry-floor-n.webp', arm: 'foundry-floor-r.webp', repeat: [11, 6.5], tint: 0xc4bcb8, metal: true, wet: 0.15, puddles: 0.12, reflect: 0.7, kind: 'solid' },
    weather: 'embers',
    heat: 1,
    update(t, dt) { U.time.value = t; for (const g of gears) g.rotation.z += g.userData.spd * dt; }
  };
}
