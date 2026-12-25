// Lantern Market: a narrow old-town night market street after rain.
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
  const T = (n, srgb) => tex(`market-${n}.webp`, { srgb, repeat: [1, 1] });
  const [wa, wn, wr, pa, pn, pr, ra, rn, ca, cn, farT] = await Promise.all([
    T('wood-a', true), T('wood-n'), T('wood-r'), T('plaster-a', true), T('plaster-n'), T('plaster-r'), T('roof-a', true), T('roof-n'), T('cloth-a', true), T('cloth-n'),
    tex('market-far.webp', { srgb: true })]);

  // ---------------------------------------------------------------- virtual lamps
  // Warm spill from the many lanterns and windows, evaluated in the shader of every solid surface.
  const NL = 22;
  const lampPos = Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1));
  const lampCol = Array.from({ length: NL }, () => new THREE.Color(0));
  let nLamp = 0;
  const lamp = (x, y, z, color, power, radius) => { if (nLamp >= NL) return; lampPos[nLamp].set(x, y, z, radius); lampCol[nLamp].set(color).multiplyScalar(power * 1.3); nLamp++; };

  function patch(m, o = {}) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { lampPos: { value: lampPos }, lampCol: { value: lampCol }, time: U.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float time; ${o.sway ? 'attribute vec2 sway;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${o.sway ? `float ph=position.x*1.7+position.z*2.3;
          float wv=sin(time*1.6+ph+sway.y*2.4)*.6+sin(time*2.9+ph*1.7-position.y*3.)*.4;
          transformed.z+=wv*sway.x*.085; transformed.x+=sin(time*1.1+ph)*sway.x*.02; transformed.y+=wv*sway.x*.012;` : ''}`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vec4 wp4=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            wp4=instanceMatrix*wp4;
          #endif
          vWp=(modelMatrix*wp4).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWp; uniform vec4 lampPos[${NL}]; uniform vec3 lampCol[${NL}]; ${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float big=fbm(vec2(vWp.x+vWp.z*.7, vWp.y*1.4)*.9);
            float streak=vnoise(vec2((vWp.x+vWp.z)*7.,vWp.y*.6));
            diffuseColor.rgb*=.62+.75*big;
            diffuseColor.rgb*=1.-.35*smoothstep(.45,.9,streak)*smoothstep(.2,.8,vnoise(vWp.xy*.8));
            float low=smoothstep(.9,0.,vWp.y+big*.5-.25);
            diffuseColor.rgb*=1.-.45*low;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.78,.48),low*smoothstep(.4,.75,vnoise(vWp.xz*5.+vWp.y*4.)));
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor*=mix(.55,1.,smoothstep(.15,1.4,vWp.y+vnoise(vWp.xz*2.)*.6));`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz);
            vec3 irr=vec3(0.);
            for(int i=0;i<${NL};i++){
              vec3 d=lampPos[i].xyz-vWp; float dd=dot(d,d), rr=lampPos[i].w*lampPos[i].w;
              if(dd>rr) continue;
              float nl=max(dot(nw,d*inversesqrt(dd+1e-4))*.85+.15,0.);
              float f=1.-dd/rr; irr+=lampCol[i]*nl*f*f/(dd*.9+.25);
            }
            reflectedLight.indirectDiffuse+=irr*diffuseColor.rgb;
          }`);
    };
    m.customProgramCacheKey = () => 'mk' + (o.sway ? 's' : '');
    return m;
  }
  const rep = (t, k) => { const c = t.clone(); c.repeat.set(k, k); c.needsUpdate = true; return c; };
  const std = (o, p) => patch(new THREE.MeshStandardMaterial(o), p);
  const mats = {
    beam: std({ map: rep(wa, 0.7), normalMap: rep(wn, 0.7), roughnessMap: rep(wr, 0.7), color: 0x9a7a62, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) }),
    plank: std({ map: rep(wa, 0.55), normalMap: rep(wn, 0.55), roughnessMap: rep(wr, 0.55), color: 0xc2a488, roughness: 1 }),
    plaster: std({ map: rep(pa, 0.6), normalMap: rep(pn, 0.6), roughnessMap: rep(pr, 0.6), color: 0x8f8880, roughness: 1 }),
    roof: std({ map: rep(ra, 0.8), normalMap: rep(rn, 0.8), color: 0x353f4e, roughness: 0.62, normalScale: new THREE.Vector2(1.5, 1.5) }),
    stone: std({ map: rep(pa, 0.9), normalMap: rep(pn, 0.9), color: 0x50545a, roughness: 0.55 }),
    cloth: std({ map: rep(ca, 2), normalMap: rep(cn, 2), color: 0xffffff, vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }, { sway: true }),
    sack: std({ map: rep(ca, 2.5), normalMap: rep(cn, 2.5), color: 0xc4a87c, roughness: 0.95 }),
    iron: std({ color: 0x16130f, roughness: 0.5, metalness: 0.6 }),
    gold: std({ color: 0x8a6a30, roughness: 0.38, metalness: 0.75 })
  };
  const buckets = {};
  const put = (mat, g, m) => { if (m) g.applyMatrix4(m); (buckets[mat] ||= []).push(g); return g; };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));

  // ---------------------------------------------------------------- paper screens (emissive)
  const paperGeos = [];
  const paper = (w, h, m, warm, kind = 0) => {
    const g = new THREE.PlaneGeometry(w, h), n = g.attributes.position.count, info = new Float32Array(n * 4), seed = rand() * 100;
    for (let i = 0; i < n; i++) info.set([warm, seed, kind, w / h], i * 4);
    g.setAttribute('info', new THREE.BufferAttribute(info, 4)); g.applyMatrix4(m); paperGeos.push(g);
  };
  const paperMat = new THREE.ShaderMaterial({
    uniforms: { time: U.time },
    vertexShader: 'attribute vec4 info; varying vec2 vu; varying vec4 vi; varying vec3 vw; void main(){ vu=uv; vi=info; vec4 w=modelMatrix*vec4(position,1.); vw=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vu; varying vec4 vi; varying vec3 vw; uniform float time; ${NOISE}
      void main(){
        float warm=vi.x, seed=vi.y; vec2 q=vec2(vu.x*vi.w,vu.y);
        vec2 lc=vec2((.25+.5*h21(vec2(seed,3.)))*vi.w,.42+.25*h21(vec2(seed,7.)));
        float fall=exp(-dot(q-lc,q-lc)*3.2/max(vi.w*vi.w,.6));
        float fib=.86+.28*vnoise(q*vec2(26.,9.)+seed)+.1*vnoise(q*70.);
        vec3 amber=mix(vec3(.85,.2,.035),vec3(1.15,.55,.15),fall);
        vec3 c=amber*(.16+.95*fall)*fib*warm;
        // soft shapes of things and people behind the paper
        float sh=smoothstep(.52,.72,fbm(vec2(q.x*2.6+seed,q.y*1.5)))*smoothstep(.8,.25,vu.y);
        float man=0.; if(h21(vec2(seed,1.))>.72){ vec2 p=q-vec2(vi.w*.5+sin(time*.23+seed)*vi.w*.18,0.); man=max(smoothstep(.17,.13,length((p-vec2(0.,.56))*vec2(1.25,1.))), smoothstep(.3,.24,length((p-vec2(0.,.22))*vec2(1.15,.85)))); }
        c*=1.-.55*sh; c*=1.-.72*man;
        if(vi.z>.5){ // open shop: shelves with jars in a lamp lit room
          float sy=fract(vu.y*3.6); float shelf=smoothstep(.0,.03,sy)*smoothstep(.12,.09,sy);
          vec2 cell=vec2(floor(q.x*7.+seed),floor(vu.y*3.6)); float fx=fract(q.x*7.+seed)-.5;
          float hh=.3+.4*h21(cell); float jar=step(.1,sy)*smoothstep(hh+.12,hh,sy)*smoothstep(.36,.3,abs(fx)*(1.+.5*sin(sy*14.))) *step(.25,h21(cell+4.));
          vec3 wall=vec3(.5,.19,.055)*(.08+.8*fall*fall);
          c=wall*(1.-.75*jar)+vec3(.9,.45,.12)*jar*smoothstep(.1,.36,fx)*fall*.5;
          c*=1.-.8*shelf; c*=smoothstep(.0,.35,vu.y)*.85+.15; c*=warm;
        }
        c*=smoothstep(.0,.12,vu.y)*.45+.55; c*=1.-.35*smoothstep(.82,1.,vu.y);
        c*=1.+.045*sin(time*7.+seed*9.)*sin(time*3.1+seed);
        gl_FragColor=vec4(c,1.);
      }`
  });

  // ---------------------------------------------------------------- cloth
  // w hanging downward from its top edge; sway.x = how free the vertex is.
  const clothPanel = (w, h, color, m, o = {}) => {
    const g = new THREE.PlaneGeometry(w, h, o.sx || 4, o.sy || 7); g.translate(0, -h / 2, 0);
    const p = g.attributes.position, n = p.count, sway = new Float32Array(n * 2), col = new Float32Array(n * 3), c = new THREE.Color(color), uv = g.attributes.uv, ph = rand() * 6;
    for (let i = 0; i < n; i++) {
      const t = -p.getY(i) / h, x = p.getX(i);
      p.setZ(i, Math.sin(x / w * 11 + ph) * 0.028 * (0.3 + t) + Math.sin(x / w * 23 + ph * 2) * 0.008);
      sway.set([t * t * (o.free == null ? 1 : o.free), x * 3 + ph], i * 2);
      const band = o.band && t > 0.16 && t < 0.24 ? 1.9 : 1;
      const k = band * (0.8 + 0.2 * Math.sin(x / w * 11 + ph)); col.set([c.r * k, c.g * k, c.b * k], i * 3);
      uv.setXY(i, x, p.getY(i));
    }
    g.setAttribute('sway', new THREE.BufferAttribute(sway, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals(); put('cloth', g, m);
  };
  // Sloped canvas awning with a scalloped front flap.
  const awning = (x, y, z, w, depth, color, ry = 0) => {
    const base = M(x, y, z, 0, ry, 0), slope = 0.42;
    const mk = (g, shade) => {
      const n = g.attributes.position.count, sway = new Float32Array(n * 2), col = new Float32Array(n * 3), c = new THREE.Color(color), p = g.attributes.position;
      for (let i = 0; i < n; i++) {
        const s = shade(p.getX(i), p.getY(i), p.getZ(i)); sway.set([s, p.getX(i) * 2], i * 2);
        const k = 0.78 + 0.22 * Math.abs(Math.sin(p.getX(i) * Math.PI / 0.5)); col.set([c.r * k, c.g * k, c.b * k], i * 3);
      }
      g.setAttribute('sway', new THREE.BufferAttribute(sway, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); put('cloth', g, base.clone());
    };
    const seg = Math.round(w * 8);
    const top = new THREE.PlaneGeometry(w, depth, seg, 5), p = top.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), t = 0.5 - p.getY(i) / depth; // 0 at wall, 1 at front
      const sag = Math.sin(t * Math.PI) * 0.07 + Math.abs(Math.sin(u * Math.PI / 1.0)) * 0.035 * t;
      p.setXYZ(i, u, -t * depth * slope - sag, t * depth);
    }
    mk(top, (u, yy, zz) => (zz / depth) * 0.3);
    const flap = new THREE.PlaneGeometry(w, 0.24, seg, 2), q = flap.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const u = q.getX(i), t = 0.5 - q.getY(i) / 0.24;
      q.setXYZ(i, u, -depth * slope - t * (0.17 + 0.07 * Math.abs(Math.sin(u * Math.PI / 0.25))) - Math.abs(Math.sin(u * Math.PI)) * 0.035, depth);
    }
    mk(flap, (u, yy) => Math.max(0, -yy - depth * slope) * 2.2);
    for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
      const len = Math.hypot(depth, depth * slope);
      put('beam', bevelBox(0.045, 0.045, len), base.clone().multiply(M(sx, -depth * slope / 2 - 0.05, depth / 2, Math.atan(slope), 0, 0)));
    }
  };

  // ---------------------------------------------------------------- tiled roof
  const ridgeGeo = new THREE.CylinderGeometry(0.052, 0.058, 1, 7, 1, false, -Math.PI / 2, Math.PI); ridgeGeo.rotateX(Math.PI / 2); // half round, length along z, arched up
  const roof = (w, yHigh, zBack, depth, drop, base, o = {}) => {
    const len = Math.hypot(depth, drop), ang = Math.atan2(drop, depth);
    const slab = bevelBox(w, 0.07, len, 0.02, 'z');
    { const uv = slab.attributes.uv, p = slab.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); }
    const m = base.clone().multiply(M(0, yHigh - drop / 2, zBack + depth / 2, ang, 0, 0));
    put('roof', slab, m);
    const n = Math.floor(w / 0.2);
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 0.04 + i * (w - 0.08) / n;
      const g = ridgeGeo.clone(); g.scale(1, 1, len * 0.985);
      put('roof', g, m.clone().multiply(M(x, 0.035, 0.01)));
      const cap = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 9); cap.rotateX(Math.PI / 2);
      put('roof', cap, m.clone().multiply(M(x, 0.02, len / 2)));
    }
    // fascia, rafters and ridge
    put('beam', bevelBox(w + 0.04, 0.11, 0.07), base.clone().multiply(M(0, yHigh - drop - 0.085, zBack + depth - 0.06)));
    for (let x = -w / 2 + 0.2; x < w / 2; x += 0.42) put('beam', bevelBox(0.075, 0.1, len * 0.96), m.clone().multiply(M(x, -0.085, -0.02)));
    put('roof', bevelBox(w + 0.06, 0.17, 0.2, 0.05, 'x'), base.clone().multiply(M(0, yHigh + 0.07, zBack + 0.06)));
    if (o.horns) for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([V(s * (w / 2 - 0.35), 0, 0), V(s * (w / 2 - 0.05), 0.02, 0), V(s * (w / 2 + 0.14), 0.13, 0), V(s * (w / 2 + 0.22), 0.34, 0)]);
      put('roof', new THREE.TubeGeometry(c, 8, 0.065, 6), base.clone().multiply(M(0, yHigh - drop + 0.02, zBack + depth - 0.08)));
      put('roof', new THREE.TubeGeometry(c, 8, 0.07, 6), base.clone().multiply(M(0, yHigh + 0.12, zBack + 0.06)));
    }
  };

  // lattice in front of a paper panel
  const lattice = (w, h, base, x, y, z, nx, ny, t = 0.022) => {
    for (let i = 1; i < nx; i++) put('beam', bevelBox(t, h, 0.028, 0.006), base.clone().multiply(M(x - w / 2 + i * w / nx, y, z)));
    for (let j = 1; j < ny; j++) put('beam', bevelBox(w, t, 0.024, 0.006, 'x'), base.clone().multiply(M(x, y - h / 2 + j * h / ny, z)));
    for (const s of [-1, 1]) {
      put('beam', bevelBox(0.06, h + 0.06, 0.05), base.clone().multiply(M(x + s * w / 2, y, z + 0.004)));
      put('beam', bevelBox(w + 0.06, 0.06, 0.05), base.clone().multiply(M(x, y + s * h / 2, z + 0.004)));
    }
  };

  // ---------------------------------------------------------------- a shop house
  // Local frame: front wall on z=0 facing +z, centred on x.
  function house(width, base, o = {}) {
    const B = (mat, w, h, d, x, y, z, r, grain) => put(mat, bevelBox(w, h, d, r, grain), base.clone().multiply(M(x, y, z)));
    const nb = Math.max(1, Math.round(width / 1.75)), bw = width / nb;
    const g1 = 2.62, warm = o.warm == null ? 1 : o.warm;
    // back fill so nothing shows through
    B('plank', width, g1, 0.1, 0, g1 / 2 + 0.2, -0.42);
    // stone plinth and step
    B('stone', width + 0.1, 0.22, 0.7, 0, 0.11, -0.12, 0.035);
    B('stone', width - 0.4, 0.09, 0.34, 0, 0.045, 0.4, 0.025);
    for (let i = 0; i <= nb; i++) {
      const x = -width / 2 + i * bw;
      B('beam', 0.17, g1, 0.2, x, 0.22 + g1 / 2, 0.04, 0.025);
      B('stone', 0.27, 0.13, 0.3, x, 0.27, 0.05, 0.035);
      B('beam', 0.12, 0.34, 0.34, x, g1 - 0.02, 0.2, 0.03); // bracket
      B('beam', 0.1, 0.12, 0.6, x, g1 + 0.19, 0.34, 0.02);
    }
    B('beam', width + 0.14, 0.2, 0.2, 0, g1 + 0.08, 0.07, 0.025);
    B('beam', width, 0.09, 0.12, 0, 2.18, 0.03);
    for (let i = 0; i < nb; i++) {
      const x = -width / 2 + (i + 0.5) * bw, iw = bw - 0.2;
      const type = o.types ? o.types[i % o.types.length] : ['screen', 'open', 'shutter', 'screen'][Math.floor(rand() * 4)];
      // transom grille with glow
      paper(iw, 0.36, base.clone().multiply(M(x, 2.42, -0.06)), warm * 0.55);
      lattice(iw, 0.36, base, x, 2.42, -0.015, Math.round(iw / 0.13), 1, 0.02);
      if (type === 'screen') {
        const pw = iw / 2;
        for (const s of [-1, 1]) {
          const z = s < 0 ? -0.07 : -0.11, cx = x + s * pw / 2;
          paper(pw - 0.04, 1.38, base.clone().multiply(M(cx, 1.45, z - 0.015)), warm * R(0.75, 1.1));
          lattice(pw - 0.04, 1.38, base, cx, 1.45, z, 3, 6, 0.018);
          B('plank', pw, 0.54, 0.05, cx, 0.49, z, 0.012, 'y');
        }
      } else if (type === 'open') {
        paper(iw, 1.93, base.clone().multiply(M(x, 1.19, -0.36)), warm * 1.15, 1);
        // counter with goods
        B('plank', iw, 0.72, 0.34, x, 0.58, -0.02, 0.02, 'x');
        B('beam', iw + 0.06, 0.07, 0.46, x, 0.975, 0.0, 0.02);
        for (let k = 0; k < 4; k++) {
          const px = x - iw / 2 + 0.18 + k * (iw - 0.36) / 3 + R(-0.05, 0.05), s = R(0.7, 1.25);
          const prof = [[0.001, 0], [0.07, 0], [0.11, 0.07], [0.1, 0.16], [0.045, 0.21], [0.055, 0.24], [0.001, 0.24]].map(([a, b]) => new THREE.Vector2(a * s, b * s));
          put(k % 2 ? 'stone' : 'sack', new THREE.LatheGeometry(prof, 10), base.clone().multiply(M(px, 1.01, 0.02)));
        }
      } else {
        for (let k = 0, n = Math.round(iw / 0.24); k < n; k++) B('plank', iw / n - 0.012, 1.92, 0.045, x - iw / 2 + (k + 0.5) * iw / n, 1.18, -0.07 - (k % 2) * 0.008, 0.008, 'y');
        B('beam', iw, 0.09, 0.05, x, 0.75, -0.035); B('beam', iw, 0.09, 0.05, x, 1.65, -0.035);
      }
      if (o.noren && o.noren[i % o.noren.length]) {
        const col = o.noren[i % o.noren.length], strips = 3, sw = iw / strips;
        B('beam', iw + 0.08, 0.035, 0.035, x, 2.17, 0.13);
        for (let k = 0; k < strips; k++) clothPanel(sw - 0.025, type === 'screen' ? 0.55 : 0.72, col, base.clone().multiply(M(x - iw / 2 + (k + 0.5) * sw, 2.165, 0.13)), { band: true });
      }
    }
    // lower eave
    roof(width + 0.3, 3.3, -0.35, 1.45, 0.52, base, { horns: o.horns });
    // upper storey
    const y0 = 3.2, h2 = o.h2 || 1.55;
    B('plaster', width - 0.1, h2, 0.14, 0, y0 + h2 / 2, -0.42);
    for (let i = 0; i <= nb; i++) B('beam', 0.14, h2, 0.14, -width / 2 + i * bw * (width - 0.2) / width + 0.1 * (1 - 2 * i / nb) * 0, y0 + h2 / 2, -0.32, 0.02);
    B('beam', width, 0.14, 0.14, 0, y0 + h2 - 0.04, -0.31); B('beam', width, 0.1, 0.12, 0, y0 + 0.33, -0.31);
    for (let i = 0; i < nb; i++) {
      const x = -width / 2 + (i + 0.5) * bw, ww = bw * 0.68;
      const lit = rand() > 0.28;
      if (lit) paper(ww, 0.82, base.clone().multiply(M(x, y0 + 0.86, -0.34)), warm * R(0.35, 0.85));
      else B('plank', ww, 0.82, 0.04, x, y0 + 0.86, -0.34, 0.008, 'y');
      lattice(ww, 0.82, base, x, y0 + 0.86, -0.3, 5, 3, 0.02);
    }
    // balcony rail
    B('beam', width, 0.07, 0.1, 0, y0 + 0.5, 0.02);
    for (let x = -width / 2 + 0.08; x < width / 2; x += 0.19) B('beam', 0.04, 0.46, 0.04, x, y0 + 0.27, 0.02, 0.008);
    roof(width + 0.36, y0 + h2 + 0.62, -1.0, 1.7, 0.62, base, { horns: true });
  }

  // Front rows either side of the gap, then side walls leading into the far street.
  const red = 0x7a1a12, indigo = 0x1d2e5a, ochre = 0x8a551a, teal = 0x184a48;
  house(3.7, M(-5.75, 0, -6.1), { types: ['open', 'screen'], noren: [indigo, null], sign: 1, horns: true, h2: 1.6 });
  house(3.9, M(-9.7, 0, -5.7), { types: ['shutter', 'screen'], noren: [null, red], h2: 1.35 });
  house(3.6, M(5.65, 0, -6.4), { types: ['screen', 'open'], noren: [red, null], horns: true, h2: 1.45 });
  house(4.1, M(9.65, 0, -5.8), { types: ['screen', 'shutter'], noren: [teal, null], h2: 1.7 });
  house(3.4, M(-4.25, 0, -8.1, 0, Math.PI / 2, 0), { types: ['screen', 'shutter'], noren: [null, ochre], warm: 0.75 });
  house(3.4, M(4.15, 0, -8.4, 0, -Math.PI / 2, 0), { types: ['open', 'screen'], noren: [indigo, null], warm: 0.75 });
  house(3.0, M(-5.1, 0, -11.6), { types: ['screen', 'shutter'], warm: 0.55, h2: 1.8, horns: true });
  house(3.0, M(5.0, 0, -12.2), { types: ['shutter', 'screen'], warm: 0.55, h2: 1.3, horns: true });

  // ---------------------------------------------------------------- food stall (left)
  {
    const sx = -4.85, sz = -3.35, base = M(sx, 0, sz, 0, 0.16, 0);
    const B = (mat, w, h, d, x, y, z, r, grain) => put(mat, bevelBox(w, h, d, r, grain), base.clone().multiply(M(x, y, z)));
    for (const x of [-1.05, 1.05]) { B('beam', 0.09, 2.45, 0.09, x, 1.22, -0.45); B('beam', 0.09, 2.15, 0.09, x, 1.07, 0.45); }
    for (let k = 0; k < 9; k++) B('plank', 0.225, 0.74, 0.05, -0.92 + k * 0.23, 0.45, 0.4, 0.01, 'y');
    B('beam', 2.25, 0.07, 0.86, 0, 0.87, 0.06, 0.02, 'x'); B('beam', 2.15, 0.08, 0.06, 0, 0.12, 0.44); B('beam', 2.15, 0.06, 0.06, 0, 0.76, 0.44);
    B('plank', 2.1, 0.06, 0.3, 0, 1.55, -0.5, 0.012, 'x');
    // steamer stacks and pots
    for (const [x, n, r] of [[-0.6, 3, 0.23], [-0.08, 2, 0.2]]) {
      for (let i = 0; i < n; i++) {
        put('sack', new THREE.CylinderGeometry(r, r, 0.11, 18), base.clone().multiply(M(x, 0.96 + i * 0.125, 0.05)));
        put('beam', new THREE.TorusGeometry(r, 0.012, 5, 20), base.clone().multiply(M(x, 1.01 + i * 0.125, 0.05, Math.PI / 2, 0, 0)));
      }
      put('sack', new THREE.ConeGeometry(r * 1.02, 0.1, 18), base.clone().multiply(M(x, 0.96 + n * 0.125, 0.05)));
    }
    const pot = [[0.001, 0], [0.17, 0], [0.24, 0.1], [0.23, 0.22], [0.2, 0.25], [0.21, 0.27], [0.001, 0.29]].map(([a, b]) => new THREE.Vector2(a, b));
    put('iron', new THREE.LatheGeometry(pot, 18), base.clone().multiply(M(0.62, 0.9, 0.04)));
    for (let k = 0; k < 7; k++) put(k % 2 ? 'stone' : 'iron', new THREE.CylinderGeometry(0.075, 0.055, 0.06, 12), base.clone().multiply(M(-0.8 + k * 0.27 + R(-0.03, 0.03), 1.61, -0.5)));
    // utensils hanging from a rail
    B('iron', 2.1, 0.02, 0.02, 0, 2.02, -0.45);
    for (let k = 0; k < 8; k++) { const h = R(0.2, 0.42); B('iron', 0.018, h, 0.018, -0.85 + k * 0.24, 2.02 - h / 2, -0.45); put('iron', new THREE.SphereGeometry(R(0.04, 0.07), 9, 6, 0, 6.3, 1.4, 1.75), base.clone().multiply(M(-0.85 + k * 0.24, 2.02 - h, -0.45))); }
    awning(sx - 0.05, 2.5, sz - 0.55, 2.55, 1.2, red, 0.16);
  }
  awning(5.6, 2.5, -6.1, 3.0, 1.15, ochre);
  awning(-9.6, 2.5, -5.4, 2.6, 1.0, teal);

  // carved shop boards with painted crests (no lettering)
  for (const [x, y, z, k] of [[-7.55, 2.95, -4.75, 0], [3.95, 2.9, -5.15, 1], [7.5, 3.0, -4.9, 2], [-3.9, 2.95, -5.0, 1]]) {
    put('beam', bevelBox(0.46, 0.95, 0.07, 0.025), M(x, y - 0.1, z));
    put('beam', bevelBox(0.56, 0.08, 0.11, 0.02, 'x'), M(x, y + 0.4, z));
    for (const s of [-0.18, 0.18]) put('iron', new THREE.CylinderGeometry(0.008, 0.008, 0.45, 4), M(x + s, y + 0.64, z));
    put('gold', new THREE.TorusGeometry(0.13, 0.017, 5, 24), M(x, y + 0.08, z + 0.045));
    if (k === 0) put('gold', new THREE.CircleGeometry(0.06, 16), M(x, y + 0.08, z + 0.045));
    if (k === 1) for (let a = 0; a < 3; a++) put('gold', new THREE.CircleGeometry(0.038, 10), M(x + Math.sin(a * 2.09) * 0.062, y + 0.08 + Math.cos(a * 2.09) * 0.062, z + 0.045));
    if (k === 2) put('gold', new THREE.TorusGeometry(0.065, 0.02, 4, 14, 4.2), M(x + 0.01, y + 0.08, z + 0.045, 0, 0, 0.8));
    for (let j = 0; j < 3; j++) put('gold', bevelBox(0.22 - j * 0.05, 0.018, 0.012), M(x, y - 0.24 - j * 0.085, z + 0.04));
  }

  // tall cloth banners on poles
  for (const [x, z, col] of [[-3.55, -5.2, red], [3.7, -5.6, indigo], [7.6, -4.2, red]]) {
    put('beam', new THREE.CylinderGeometry(0.035, 0.045, 3.5, 8), M(x, 1.75, z));
    put('beam', bevelBox(0.6, 0.035, 0.035), M(x + 0.27, 3.4, z));
    clothPanel(0.46, 2.0, col, M(x + 0.31, 3.38, z), { band: true, sy: 14, free: 0.8 });
  }

  // handcart on the right
  {
    const base = M(4.95, 0, -3.4, 0, -0.35, 0);
    const B = (mat, w, h, d, x, y, z, r, grain) => put(mat, bevelBox(w, h, d, r, grain), base.clone().multiply(M(x, y, z)));
    for (let k = 0; k < 5; k++) B('plank', 1.6, 0.05, 0.17, 0, 0.6, -0.36 + k * 0.18, 0.012, 'x');
    for (const z of [-0.45, 0.45]) { B('beam', 1.75, 0.09, 0.07, 0.04, 0.65, z); B('beam', 0.9, 0.055, 0.055, 1.25, 0.6, z); }
    for (const z of [-0.54, 0.54]) {
      put('beam', new THREE.TorusGeometry(0.42, 0.038, 6, 28), base.clone().multiply(M(-0.1, 0.46, z)));
      put('iron', new THREE.TorusGeometry(0.455, 0.014, 5, 28), base.clone().multiply(M(-0.1, 0.46, z)));
      for (let a = 0; a < 6; a++) B('beam', 0.032, 0.8, 0.032, 0, 0, 0, 0.006), buckets.beam[buckets.beam.length - 1].applyMatrix4(new THREE.Matrix4().copy(base).invert()).applyMatrix4(base.clone().multiply(M(-0.1, 0.46, z, 0, 0, a * Math.PI / 6)));
      put('iron', new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), base.clone().multiply(M(-0.1, 0.46, z, Math.PI / 2, 0, 0)));
    }
    B('beam', 0.06, 0.55, 0.06, 0.72, 0.3, 0.4);
  }

  // ---------------------------------------------------------------- sacks
  {
    const sackGeo = new THREE.SphereGeometry(1, 18, 14), p = sackGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      const sq = (a, k) => Math.sign(a) * Math.pow(Math.abs(a), k);
      let x = sq(v.x, 0.75) * 0.27, y = sq(v.y, 0.7) * 0.34, z = sq(v.z, 0.8) * 0.22;
      const t = (v.y + 1) / 2, neck = THREE.MathUtils.smoothstep(t, 0.72, 0.95);
      const flare = 0.5 * THREE.MathUtils.smoothstep(t, 0.93, 1);
      x *= 1 - 0.62 * neck + flare + 0.12 * (1 - t) * (t > 0.08 ? 1 : 0); z *= 1 - 0.62 * neck + flare;
      const wr = Math.sin(v.x * 7 + v.y * 5) * Math.sin(v.z * 6 - v.y * 9) * 0.014 + Math.sin(Math.atan2(v.z, v.x) * 9) * 0.02 * neck;
      y += 0.34 + (t > 0.9 ? Math.sin(Math.atan2(v.z, v.x) * 5) * 0.045 + 0.04 : 0);
      p.setXYZ(i, x + wr, Math.max(0.015, y), z + wr);
    }
    sackGeo.computeVertexNormals();
    for (const [x, z, s, ry, lean] of [[-6.3, -2.5, 1, 0.3, 0.05], [-5.85, -2.3, 0.85, -0.5, -0.12], [-3.45, -3.9, 0.9, 0.8, 0.08], [3.75, -4.6, 1.05, 0.2, 0], [4.15, -4.85, 0.9, 1.3, 0.1], [6.6, -3.9, 1, -0.3, -0.06]])
    {
      put('sack', sackGeo.clone().scale(s, s, s), M(x, 0, z, 0, ry, lean));
      put('iron', new THREE.TorusGeometry(0.13 * s, 0.016 * s, 5, 14), M(x, 0, z, 0, ry, lean).multiply(M(0, 0.59 * s, 0, Math.PI / 2, 0, 0)));
    }
  }

  // ---------------------------------------------------------------- scanned props, instanced
  const prop = async (name, list) => {
    const root = await glb(`market-${name}.glb`); root.updateMatrixWorld(true);
    let src; root.traverse((o) => { if (o.isMesh && !src) src = o; });
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    const mat = src.material; mat.roughness = Math.min(1, mat.roughness); patch(mat);
    if (name.startsWith('ceramic')) mat.color.set(name.endsWith('01') ? 0x8a5a3c : 0x52646a);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, s = 1, ry = 0, rz = 0], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), V(s, s, s))));
    im.castShadow = im.receiveShadow = true; group.add(im);
  };
  await Promise.all([
    prop('wooden_crate_02', [[6.35, 0, -2.6, 1, 0.2], [6.9, 0, -2.9, 0.85, -0.3], [-7.4, 0, -2.9, 1.0, 0.5], [3.4, 0, -6.0, 0.7, 0.3], [4.95, 0.62, -3.4, 0.55, -0.35], [-3.2, 0, -5.0, 0.65, -0.2], [7.6, 0, -2.4, 0.7, 1.2],
      [-7.1, 0, 3.7, 1.0, 0.5], [7.25, 0, 3.4, 0.9, -0.4]]),
    prop('wine_barrel_01', [[-6.9, 0, -2.3, 0.95, 0.5], [-7.25, 0.71, -2.45, 0.8, 1.4], [6.55, 0, -4.4, 1.05, 0.1], [7.3, 0, -4.1, 1.0, 2.2], [6.9, 0.78, -4.3, 0.9, 1.0], [-3.55, 0, -7.0, 0.9, 1.5], [-6.9, 0, 3.0, 1.0, 1.2], [6.85, 0, 2.8, 1.0, 0.3]]),
    prop('ceramic_vase_01', [[5.75, 0, -2.45, 1.7, 0], [6.0, 0, -2.0, 1.15, 2], [-3.55, 0, -3.0, 1.6, 1], [3.2, 0, -5.5, 1.9, 0.5], [-7.9, 0, -3.6, 2.1, 3], [4.6, 0.63, -3.3, 0.8, 0]]),
    prop('ceramic_vase_02', [[5.35, 0, -2.3, 1.5, 0.3], [-3.3, 0, -2.6, 1.3, 2], [3.5, 0, -5.0, 1.7, 1], [-6.45, 0, -1.95, 1.2, 4], [5.2, 0.63, -3.2, 0.9, 2], [-8.0, 0, -2.4, 1.8, 0]]),
    prop('brass_pot_01', [[-5.0, 0.91, -3.45, 0.85, 0.5], [4.2, 0.63, -3.15, 1.0, 1], [-4.05, 0, -2.45, 1.2, 0]]),
    prop('wooden_stool_01', [[-5.45, 0, -2.35, 1.1, 0.3], [-4.55, 0, -2.25, 1.1, 1.1]])
  ]);

  // woven baskets heaped with produce
  {
    const prof = [[0.001, 0], [0.13, 0], [0.19, 0.06], [0.22, 0.15], [0.2, 0.15], [0.16, 0.08], [0.001, 0.07]].map(([a, b]) => new THREE.Vector2(a, b));
    for (const [x, y, z, k] of [[4.55, 0.63, -3.55, 1], [5.45, 0.63, -3.55, 0.9], [-4.0, 0.91, -3.05, 0.8], [-3.75, 0, -2.55, 1.2]]) {
      put('sack', new THREE.LatheGeometry(prof, 16), M(x, y, z, 0, 0, 0).multiply(new THREE.Matrix4().makeScale(k, k, k)));
      put('beam', new THREE.TorusGeometry(0.215 * k, 0.018 * k, 5, 18), M(x, y + 0.15 * k, z, Math.PI / 2, 0, 0));
      for (let i = 0; i < 9; i++) put(i % 3 ? 'gold' : 'iron', new THREE.IcosahedronGeometry(0.055 * k, 1), M(x + Math.cos(i * 2.4) * 0.12 * k * Math.sqrt(i / 9), y + (0.15 - i * 0.006) * k, z + Math.sin(i * 2.4) * 0.12 * k * Math.sqrt(i / 9)));
    }
  }

  // ---------------------------------------------------------------- lanterns on strings
  const lanterns = [];
  const cableGeos = [];
  const string = (a, b, sag, n, o = {}) => {
    const A = V(...a), Bv = V(...b), pt = (t) => A.clone().lerp(Bv, t).add(V(0, -sag * 4 * t * (1 - t), 0));
    cableGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => pt(i / 12))), 20, o.r || 0.009, 3));
    for (let i = 0; i < n; i++) {
      const p = pt((i + 0.5 + R(-0.12, 0.12)) / n);
      lanterns.push({ p, s: (o.s || 1) * R(0.88, 1.1), amber: o.col === 'mix' ? (i % 3 === 1) : o.col === 'amber', k: o.k || 1 });
    }
  };
  string([-7.5, 4.55, -2.6], [7.5, 4.75, -3.0], 0.75, 11, { s: 0.95, col: 'mix', k: 0.8 });
  string([-8, 5.6, -4.6], [8, 5.0, -5.2], 0.9, 13, { s: 1.0, col: 'red', k: 0.9 });
  string([-4.4, 4.5, -7.2], [4.4, 4.9, -7.8], 0.8, 9, { s: 0.9, col: 'mix' });
  string([-4.2, 4.1, -10.2], [4.2, 3.9, -10.4], 0.65, 10, { s: 0.8, col: 'red' });
  string([-4.0, 4.6, -13.4], [4.0, 4.4, -13.6], 0.75, 9, { s: 0.85, col: 'amber' });
  string([-3.6, 3.7, -16.5], [3.6, 3.9, -16.5], 0.5, 8, { s: 0.75, col: 'mix' });
  // hanging by the shop doors
  const door = [[-7.65, 2.5, -5.2], [-4.0, 2.45, -5.3], [3.95, 2.45, -5.6], [7.45, 2.5, -5.3], [-3.75, 2.3, -9.0], [3.65, 2.3, -9.4], [-3.85, 2.35, -7.0], [3.75, 2.35, -7.3]];
  for (const [x, y, z] of door) lanterns.push({ p: V(x, y + 0.08, z), s: 1.25, amber: rand() > 0.6, k: 0.85 });
  lanterns.push({ p: V(-5.75, 2.08, -2.6), s: 0.95, amber: true, k: 0.9 }, { p: V(-3.9, 2.05, -2.85), s: 0.8, amber: false, k: 0.9 });
  // foreground pair, only seen at the screen edges
  for (const s of [-1, 1]) {
    put('beam', bevelBox(0.16, 4.2, 0.16, 0.03), M(s * 7.15, 2.1, 3.2));
    put('beam', bevelBox(0.8, 0.09, 0.09, 0.02), M(s * 6.8, 3.05, 3.2));
    lanterns.push({ p: V(s * 6.55, 3.0, 3.2), s: 1.2, amber: s > 0, k: 0.45 });
  }

  {
    const prof = [];
    const H = 0.36, RR = 0.17, N = 10;
    for (let i = 0; i <= N; i++) { const t = i / N, a = (t - 0.5) * 2.25; prof.push(new THREE.Vector2(RR * Math.cos(a) * (i % 2 ? 0.975 : 1.012), Math.sin(a) / Math.sin(1.125) * H / 2)); }
    const body = new THREE.LatheGeometry(prof, 14); body.translate(0, -0.14 - H / 2, 0);
    const capT = new THREE.CylinderGeometry(0.075, 0.09, 0.045, 12); capT.translate(0, -0.125, 0);
    const capB = new THREE.CylinderGeometry(0.085, 0.065, 0.045, 12); capB.translate(0, -0.155 - H, 0);
    const cord = new THREE.CylinderGeometry(0.005, 0.005, 0.12, 4); cord.translate(0, -0.06, 0);
    const knot = new THREE.SphereGeometry(0.022, 5, 3); knot.translate(0, -0.2 - H, 0);
    const tas = new THREE.CylinderGeometry(0.014, 0.038, 0.17, 8, 1, true); tas.translate(0, -0.3 - H, 0);
    const trim = mergeGeometries([capT, capB, cord, knot, tas]);
    const phase = new Float32Array(lanterns.length * 2);
    lanterns.forEach((l, i) => phase.set([rand() * 6.28, l.k], i * 2));
    const SWAY = `
      attribute vec2 ph; uniform float time;
      vec3 swing(vec3 p){
        float a=sin(time*1.25+ph.x)*.07+sin(time*2.3+ph.x*2.1)*.025, b=sin(time*.9+ph.x*1.7)*.05;
        p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy; p.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.yz; return p; }`;
    const glow = new THREE.ShaderMaterial({
      uniforms: { time: U.time },
      vertexShader: `${SWAY} varying vec2 vu; varying vec3 vn, vc, vv; varying float fl;
        void main(){ vu=uv; vec3 p=swing(position); vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
          vn=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*swing(normal)); vv=-mv.xyz; vc=instanceColor;
          fl=ph.y*(1.+.09*sin(time*9.+ph.x*5.)*sin(time*5.3+ph.x)+.05*sin(time*17.+ph.x*3.));
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vu; varying vec3 vn, vc, vv; varying float fl; ${NOISE}
        void main(){
          float f=abs(dot(normalize(vn),normalize(vv)));
          float mid=1.-pow(abs(vu.y-.46)*2.,2.);
          float rib=1.-.3*pow(abs(cos(vu.y*3.14159*12.)),10.);
          float seam=1.-.22*pow(abs(cos(vu.x*3.14159*8.)),24.);
          float fib=.8+.4*vnoise(vu*vec2(60.,22.)+vc.g*40.);
          float core=pow(f,2.5)*mid;
          vec3 c=vc*(.18+.55*f*(.35+.65*mid))*rib*seam*fib + vec3(1.,.55,.16)*core*core*.75*(.4+vc.g);
          gl_FragColor=vec4(c*fl*1.55,1.);
        }`
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 0.5, metalness: 0.35, emissive: 0x1a0803, emissiveIntensity: 1 });
    trimMat.onBeforeCompile = (s) => {
      s.uniforms.time = U.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SWAY}`).replace('#include <begin_vertex>', 'vec3 transformed=swing(position);');
    };
    const bodies = new THREE.InstancedMesh(body, glow, lanterns.length), trims = new THREE.InstancedMesh(trim, trimMat, lanterns.length);
    body.setAttribute('ph', new THREE.InstancedBufferAttribute(phase, 2)); trim.setAttribute('ph', new THREE.InstancedBufferAttribute(phase, 2));
    lanterns.forEach((l, i) => {
      const m = new THREE.Matrix4().compose(l.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * 6, 0)), V(l.s, l.s, l.s));
      bodies.setMatrixAt(i, m); trims.setMatrixAt(i, m);
      bodies.setColorAt(i, l.amber ? new THREE.Color(1.35, 0.52, 0.09) : new THREE.Color(1.25, 0.075, 0.025));
    });
    bodies.frustumCulled = trims.frustumCulled = false;
    group.add(bodies, trims);
    for (const g of cableGeos) put('iron', g);
  }

  // Spill light: under the lantern strings and in front of the lit shops.
  lamp(-5.75, 1.9, -5.2, 0xff8a30, 3.0, 4.2); lamp(5.65, 1.9, -5.5, 0xff8a30, 3.0, 4.2);
  lamp(-9.4, 1.9, -4.9, 0xff7a28, 2.4, 4); lamp(9.4, 1.9, -5.0, 0xff7a28, 2.4, 4);
  lamp(-3.4, 2.0, -8.0, 0xff8030, 2.2, 3.5); lamp(3.3, 2.0, -8.3, 0xff8030, 2.2, 3.5);
  lamp(-4.0, 2.4, -5.1, 0xff5a1c, 1.5, 2.6); lamp(4.0, 2.4, -5.3, 0xff5a1c, 1.5, 2.6);
  lamp(-4.8, 1.85, -2.9, 0xffa850, 2.6, 3.2); lamp(5.5, 2.3, -2.4, 0xff8438, 1.8, 3.4);
  lamp(-2.5, 3.6, -3.2, 0xff5522, 2.0, 4.5); lamp(2.5, 3.6, -3.2, 0xff7a30, 2.0, 4.5);
  lamp(-5.0, 4.4, -4.6, 0xff5522, 2.0, 4); lamp(5.0, 4.3, -5.0, 0xff5522, 2.0, 4);
  lamp(-4.8, 2.0, -10.6, 0xff8838, 1.8, 3.5); lamp(4.8, 2.0, -11.2, 0xff8838, 1.8, 3.5);
  lamp(-6.4, 1.1, -1.7, 0xff9440, 1.1, 2.2); lamp(6.2, 1.3, -1.9, 0xff9440, 1.3, 2.4);
  lamp(0, 3.2, -13.5, 0xff6a2a, 2.2, 5.5); lamp(0, 3.2, -8, 0xff6a2a, 1.4, 4.5);

  for (const [name, list] of Object.entries(buckets)) {
    const geos = list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', ...(name === 'cloth' ? ['color', 'sway'] : [])].includes(k)) n.deleteAttribute(k);
      return n;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), mats[name]);
    mesh.castShadow = name !== 'plaster'; mesh.receiveShadow = true; group.add(mesh);
  }
  group.add(new THREE.Mesh(mergeGeometries(paperGeos), paperMat));

  // ---------------------------------------------------------------- far street matte
  {
    const W = 36, FULL = W * 720 / 1280, top = 1.55 + FULL * 500 / 720, bottom = -0.05, h = top - bottom;
    const g = new THREE.PlaneGeometry(W, h);
    const vMin = 1 - (top - bottom) / FULL * 720 / 580;
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, vMin + uv.getY(i) * (1 - vMin));
    const far = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: farT, toneMapped: false, color: new THREE.Color(1.3, 1.28, 1.3) }));
    far.position.set(0, bottom + h / 2, -18.5); group.add(far);
  }

  // ---------------------------------------------------------------- steam
  {
    const plumes = [[-5.45, 1.3, -2.95, 0.85, 1.6, 1.0], [-4.9, 1.2, -3.0, 0.65, 1.3, 0.8], [-4.25, 1.15, -3.1, 0.75, 1.45, 0.9], [3.4, 0.0, -9.5, 1.8, 2.2, 0.18]];
    const geos = plumes.map(([x, y, z, w, h, a], i) => {
      const g = new THREE.PlaneGeometry(w, h, 1, 1); g.translate(x, y + h / 2, z);
      g.setAttribute('info', new THREE.Float32BufferAttribute(Array(4).fill([i * 7.3, a]).flat(), 2)); return g;
    });
    const steam = new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({
      uniforms: { time: U.time }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 info; varying vec2 vu, vi; void main(){ vu=uv; vi=info; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vu, vi; uniform float time; ${NOISE}
        void main(){
          vec2 p=vec2((vu.x-.5)*(1.+.2*vu.y),vu.y);
          p.x+=(fbm(vec2(vu.y*2.5-time*.5,vi.x))-.47)*.55*vu.y;
          float body=smoothstep(.12+.3*vu.y,0.,abs(p.x));
          float n=fbm(vec2(p.x*5.+vi.x,p.y*3.5-time*.75));
          float a=body*smoothstep(.34,.72,n)*smoothstep(0.,.14,vu.y)*smoothstep(1.,.35,vu.y);
          gl_FragColor=vec4(vec3(.62,.42,.28),a*vi.y);
        }`
    }));
    steam.layers.set(1); group.add(steam);
  }

  return {
    group,
    key: { dir: [-0.5, 0.85, 0.6], color: 0xffdcc0, intensity: 2.1 },
    rim: { dir: [0.45, 0.45, -0.8], color: 0xff9a68, intensity: 1.7 },
    hemi: { sky: 0x5577b8, ground: 0x2a1c16, intensity: 1.15 },
    points: [
      { pos: [-4.6, 2.2, -2.3], color: 0xff9a3c, intensity: 9, distance: 7, flicker: 0.5 },
      { pos: [4.6, 1.9, -1.9], color: 0xff7a34, intensity: 7, distance: 6, flicker: 0.4 },
      { pos: [0, 3.0, -5.5], color: 0xff7030, intensity: 12, distance: 9, flicker: 0.3 },
      { pos: [0.5, 2.4, -12.5], color: 0xff8a40, intensity: 14, distance: 9, flicker: 0.3 }
    ],
    envIntensity: 0.8,
    fog: { color: 0x2a2838, density: 0.017, height: 2.6, shafts: 0.35 },
    grade: { exposure: 1.14, contrast: 1.07, saturation: 1.04, lift: [0.0, 0.002, 0.012], gain: [1.03, 1.0, 0.98], bloom: 0.55 },
    floor: { albedo: 'market-cob-a.webp', normal: 'market-cob-n.webp', arm: 'market-cob-r.webp', repeat: [22, 13], tint: 0x8a93a6, wet: 0.62, puddles: 0.5, reflect: 1, kind: 'solid' },
    weather: 'dust',
    update(t) { U.time.value = t; }
  };
}
