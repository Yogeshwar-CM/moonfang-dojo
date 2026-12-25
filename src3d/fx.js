// Everything that flies, glows, splashes or crumbles. All pools are fixed size, nothing is allocated while fighting.
import * as THREE from 'three';
import { NOISE } from './noise.js';
import { LAYER_NOREFLECT } from './world.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), V = THREE.Vector3;
const col = new THREE.Color(), v1 = new V(), v2 = new V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

class Pool { // camera facing quads
  constructor(n, frag, blending, uniforms) {
    this.n = n; this.p = []; this.g = quad(); this.a = {};
    for (const [k, s] of [['iPos', 3], ['iVel', 3], ['iCol', 4], ['iDat', 4]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); this.a[k] = b; }
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: uniforms || {}, premultipliedAlpha: blending === THREE.NormalBlending ? true : false,
      vertexShader: `attribute vec3 iPos,iVel; attribute vec4 iCol,iDat; varying vec2 vP; varying vec4 vC; varying vec4 vD; varying vec3 vW;
        void main(){ vP=position.xy; vC=iCol; vD=iDat; vec4 mv=viewMatrix*vec4(iPos,1.); vec3 v=(viewMatrix*vec4(iVel,0.)).xyz; float sp=length(v.xy); vec2 ax=iDat.y>0.&&sp>.01?v.xy/sp:vec2(cos(iDat.w),sin(iDat.w)); vec2 ay=vec2(-ax.y,ax.x);
          mv.xy+=ax*position.x*(iDat.x+sp*iDat.y)+ay*position.y*iDat.x; vW=iPos; gl_Position=projectionMatrix*mv; }`, fragmentShader: frag });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.layers.set(LAYER_NOREFLECT); this.g.instanceCount = 0;
  }
  add(o) { if (this.p.length >= this.n) this.p.shift(); this.p.push(o); o.t = 0; return o; }
  clear() { this.p.length = 0; this.g.instanceCount = 0; }
  update(dt) {
    let j = 0; const { iPos, iVel, iCol, iDat } = this.a, p = this.p;
    for (let i = 0; i < p.length; i++) {
      const o = p[i]; o.t += dt; if (o.t >= o.life) continue; const k = o.t / o.life;
      const d = Math.exp(-(o.drag || 0) * dt); o.vx *= d; o.vy = o.vy * d - (o.g || 0) * dt; o.vz *= d; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.floor && o.y < 0.02 && o.vy < 0) { if (o.floor < 0) continue; o.y = 0.02; o.vy *= -o.floor; o.vx *= 0.7; o.vz *= 0.7; }
      const s = o.s0 + (o.s1 - o.s0) * (o.ease ? 1 - (1 - k) * (1 - k) * (1 - k) : k), a = o.a * (o.fadeIn ? Math.min(1, k / o.fadeIn) : 1) * (1 - k ** (o.pow || 1));
      iPos.array.set([o.x, o.y, o.z], j * 3); iVel.array.set([o.vx, o.vy, o.vz], j * 3); iCol.array.set([o.r, o.gr, o.b, a], j * 4); iDat.array.set([s, o.str || 0, o.kind || 0, o.rot || 0], j * 4); p[j++] = o;
    }
    p.length = j; this.g.instanceCount = j; this.mesh.visible = j > 0; for (const k in this.a) { const b = this.a[k]; b.clearUpdateRanges(); b.addUpdateRange(0, j * b.itemSize); b.needsUpdate = true; }
  }
}

const GLOW = `varying vec2 vP; varying vec4 vC,vD;
  void main(){ float r=length(vP), a=0.; if(vD.z<.5){ a=smoothstep(1.,0.,abs(vP.y))*smoothstep(1.,.2,abs(vP.x)); a*=a; } else if(vD.z<1.5){ a=max(0.,exp(-r*r*4.)-.018); } else if(vD.z<2.5){ float q=(r-.86)/.07; a=exp(-q*q)*smoothstep(1.,.93,r); }
    else { a=exp(-abs(vP.y)*26.)*exp(-abs(vP.x)*2.4)*(1.-vP.x*vP.x)+exp(-abs(vP.x)*30.)*exp(-abs(vP.y)*4.5)*(1.-vP.y*vP.y)+max(0.,exp(-r*r*46.)); }
    if(a<.002) discard; gl_FragColor=vec4(vC.rgb*vC.a*a,1.); }`;
const PUFF = `varying vec2 vP; varying vec4 vC,vD; varying vec3 vW; uniform vec3 keyC,skyC,rimC; ${NOISE}
  void main(){ float r=length(vP); if(r>1.) discard; vec2 s=vP*1.5+vD.zw*7.3; float n=fbm(s), n2=fbm(s+vec2(.18,.22)); float d=smoothstep(1.,.15,r+(n-.5)*1.15); float a=d*vC.a; if(a<.004) discard;
    float lit=clamp(.5+(n-n2)*2.6+vP.y*.28,0.,1.3); vec3 c=vC.rgb*(skyC*.55+keyC*lit*.34+rimC*smoothstep(.35,1.,r)*.12); gl_FragColor=vec4(c*a,a); }`;

const WEATHER = {
  rain: { n: [1500, 800, 350], box: [22, 9, 12], vel: [-1.1, -13, 0], add: true },
  petals: { n: [190, 120, 60], box: [18, 6.5, 10], vel: [-0.75, -0.5, 0.1], add: false },
  embers: { n: [320, 180, 90], box: [18, 6, 10], vel: [0.25, 0.75, 0], add: true },
  dust: { n: [240, 130, 60], box: [16, 5, 9], vel: [0.1, 0.03, 0], add: true }
};
function makeWeather(kind, q, tint) {
  const w = WEATHER[kind]; if (!w) return null; const n = w.n[{ high: 0, medium: 1, low: 2 }[q]], g = quad(), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = R(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: w.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { time: { value: 0 }, camX: { value: 0 }, tint: { value: new THREE.Color(tint) }, box: { value: new V(...w.box) }, vel: { value: new V(...w.vel) }, light: { value: new THREE.Color(1, 1, 1) } }, defines: { [kind.toUpperCase()]: 1 },
    vertexShader: `attribute vec4 seed; uniform float time,camX; uniform vec3 box,vel; varying vec2 vP; varying float vA; varying float vS;
      void main(){ vP=position.xy; vS=seed.w; vec3 v=vel*(.75+.5*seed.w); vec3 c=vec3(camX,box.y*.5-.1,-2.2); vec3 p=seed.xyz*box+v*time;
        #ifndef RAIN
          p+=vec3(sin(time*.9+seed.w*40.),sin(time*1.3+seed.x*30.)*.4,cos(time*.8+seed.y*30.))*(.12+.5*seed.z);
        #endif
        p=mod(p-c+box*.5,box)-box*.5+c; vA=smoothstep(0.,.8,p.z+box.z*.5+2.2)*smoothstep(box.x*.5,box.x*.5-1.5,abs(p.x-camX));
        vec4 mv=viewMatrix*vec4(p,1.);
        #ifdef RAIN
          vec2 ax=normalize((viewMatrix*vec4(v,0.)).xy); mv.xy+=ax*position.x*(.13+.12*seed.x)+vec2(-ax.y,ax.x)*position.y*.0035;
        #elif defined(PETALS)
          float a=time*(1.4+seed.x*2.2)+seed.w*50., b=time*(1.+seed.y*1.8)+seed.x*60.; vec3 q=vec3(position.x*.036,position.y*.026,0.); q.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.yz; q.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*q.xz; mv.xyz+=q; vA*=.75+.35*abs(cos(a));
        #elif defined(EMBERS)
          mv.xy+=position.xy*(.008+.014*seed.x*seed.x); vA*=(.4+.6*abs(sin(time*(3.+seed.y*9.)+seed.w*30.)))*smoothstep(6.,3.,p.y);
        #else
          mv.xy+=position.xy*(.006+.011*seed.x); vA*=.35+.65*abs(sin(time*.6+seed.w*30.));
        #endif
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vP; varying float vA,vS; uniform vec3 tint,light;
      void main(){ float r=length(vP);
        #ifdef RAIN
          float a=(1.-abs(vP.y))*(1.-vP.x*vP.x)*.42*vA; gl_FragColor=vec4(tint*light*a,1.);
        #elif defined(PETALS)
          float s=r+.25*vP.x-.35*smoothstep(.35,0.,abs(vP.y))*smoothstep(.55,1.,vP.x); if(s>.92) discard; gl_FragColor=vec4(mix(tint,vec3(1.,.86,.9),smoothstep(-.6,.9,vP.x)*.55)*light*vA,min(1.,vA*1.2));
        #elif defined(EMBERS)
          float a=max(0.,exp(-r*r*5.)-.01)*vA; gl_FragColor=vec4(mix(vec3(9.,2.2,.3),vec3(12.,6.,1.6),vS)*a,1.);
        #else
          float a=max(0.,exp(-r*r*4.)-.02)*vA; gl_FragColor=vec4(tint*light*a*.6,1.);
        #endif
      }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 12; o.layers.set(LAYER_NOREFLECT); return o;
}

// A glowing sheet swept by a fist, foot or blade.
const TN = 20, SUB = 3;
class Trail {
  constructor(color) {
    const n = (TN - 1) * SUB + 1; this.n = n; this.h = []; this.g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.pos.setUsage(THREE.DynamicDrawUsage); this.dat = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.dat.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('position', this.pos); this.g.setAttribute('dat', this.dat);
    const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader: 'attribute vec3 dat; varying vec3 d; void main(){ d=dat; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 c; ${NOISE} void main(){ float age=clamp(d.x,0.,1.), v=clamp(d.y,0.,1.), s=clamp(d.z,0.,1.5); float st=.55+.75*vnoise(vec2(v*26.,age*3.)); float e=pow(v,2.2); float a=pow(1.-age,2.)*s*(e*.95+.10)*st*smoothstep(0.,.06,v)*smoothstep(1.,.97,v); vec3 k=mix(c*1.15,vec3(1.5),pow(v,14.)*(1.-age)); gl_FragColor=vec4(k*a*1.35,1.); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.layers.set(LAYER_NOREFLECT); this.mesh.visible = false;
  }
  clear() { this.h.length = 0; this.mesh.visible = false; }
  // add the current edge (a: inner point, b: outer point), power 0..1
  push(a, b, power, dt) {
    for (const s of this.h) s.t += dt * 7.5; if (dt > 0) this.h.unshift({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, p: power, t: 0 }); if (this.h.length > TN) this.h.pop(); while (this.h.length && this.h[this.h.length - 1].t > 1) this.h.pop();
    const h = this.h, m = h.length; let any = false; for (const s of h) if (s.p > 0.02) any = true; this.mesh.visible = any && m > 2; if (!this.mesh.visible) return;
    const P = this.pos.array, D = this.dat.array, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < this.n; i++) { const f = Math.min(m - 1, i / SUB), k = Math.min(m - 2, Math.floor(f)), t = f - k, A = h[Math.max(0, k - 1)], B = h[k], C = h[k + 1], E2 = h[Math.min(m - 1, k + 2)], j = i * 6;
      P[j] = cr(A.ax, B.ax, C.ax, E2.ax, t); P[j + 1] = cr(A.ay, B.ay, C.ay, E2.ay, t); P[j + 2] = cr(A.az, B.az, C.az, E2.az, t); P[j + 3] = cr(A.bx, B.bx, C.bx, E2.bx, t); P[j + 4] = cr(A.by, B.by, C.by, E2.by, t); P[j + 5] = cr(A.bz, B.bz, C.bz, E2.bz, t);
      const age = Math.min(1, B.t + (C.t - B.t) * t), p = B.p + (C.p - B.p) * t; D[j] = age; D[j + 1] = 0; D[j + 2] = p; D[j + 3] = age; D[j + 4] = 1; D[j + 5] = p; }
    this.pos.needsUpdate = this.dat.needsUpdate = true;
  }
}

const SAT = '\n#ifndef saturate\n#define saturate(a) clamp(a,0.,1.)\n#endif\n';
const orbMat = (c, mode) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: mode === 2 ? THREE.DoubleSide : THREE.FrontSide, blending: mode === 1 ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, time: { value: 0 }, k: { value: 1 } }, defines: { MODE: mode },
  vertexShader: `varying vec3 vN,vV,vO; varying vec2 vU; uniform float time; ${NOISE}
    void main(){ vU=uv; vO=position; vec3 p=position;
      #if MODE<2
        p+=normal*(vnoise3(position*4.+vec3(time*5.,time*2.,0.))-.4)*.28;
      #endif
      vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN,vV,vO; varying vec2 vU; uniform vec3 c; uniform float time,k; ${SAT} ${NOISE}
    void main(){ float nv=saturate(abs(dot(normalize(vN),vV)));
      #if MODE==0
        float n=vnoise3(vO*5.+vec3(-time*7.,time*2.,time)); float n2=vnoise3(vO*11.+vec3(-time*12.,0.,time*3.)); float core=pow(nv,2.2); float e=smoothstep(.25,.85,n*.7+n2*.35); vec3 r=c*(2.*e+.35)*(1.-core*.3)+mix(c,vec3(1.,.95,.86),.65)*pow(nv,5.)*(.35+1.7*e); gl_FragColor=vec4(r*smoothstep(0.,.45,nv)*k,1.);
      #elif MODE==1
        float n=vnoise3(vO*7.+vec3(-time*4.,time*2.,0.)); float fr=pow(1.-nv,2.4); float sp=pow(saturate(n*1.35-.25+nv*.25),14.)*7.; float a=saturate(.28+fr*.8+sp)*k; gl_FragColor=vec4(c*(.18+fr*1.5+.35*n)+vec3(sp),a);
      #elif MODE==2
        float x=vU.x,y=abs(vU.y*2.-1.); float n=vnoise(vec2(vU.x*9.-time*14.,vU.y*7.)),n2=vnoise(vec2(vU.x*24.-time*30.,vU.y*16.)); float core=pow(nv,3.); float br=smoothstep(.3,.8,n*.65+n2*.45); vec3 r=c*(br*1.9+.22)*pow(nv,.8)+mix(c,vec3(1.),.6)*pow(nv,6.)*(.35+1.3*br); gl_FragColor=vec4(r*k,1.);
      #else
        float r0=length(vO.xy-vec2(-.55,0.)),q=(r0-1.05)/.34; float ang=atan(vO.y,vO.x+.55); float w=smoothstep(1.35,.1,abs(ang)); float n=vnoise(vec2(ang*5.,r0*9.-time*9.)); float edge=smoothstep(-1.,.72,q)*smoothstep(1.,.8,q); float a=edge*w*(.45+.8*n); vec3 r=c*a*3.4+vec3(1.,.85,.8)*pow(edge,6.)*w*2.2; gl_FragColor=vec4(r*k,1.);
      #endif
    }` });

export class FX {
  constructor(world, quality) {
    this.w = world; this.q = quality; this.group = new THREE.Group(); world.scene.add(this.group); const s = quality === 'low' ? 0.5 : 1;
    this.lightU = { keyC: { value: new THREE.Color() }, skyC: { value: new THREE.Color() }, rimC: { value: new THREE.Color() } };
    this.puff = new Pool(Math.round(170 * s), PUFF, THREE.NormalBlending, this.lightU); this.glow = new Pool(Math.round(520 * s), GLOW, THREE.AdditiveBlending); this.puff.m.blending = THREE.CustomBlending; this.puff.m.blendSrc = THREE.OneFactor; this.puff.m.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.puff.mesh.renderOrder = 8; this.group.add(this.puff.mesh, this.glow.mesh);
    const rg = new THREE.IcosahedronGeometry(1, 1), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { v1.fromBufferAttribute(rp, i); const k = 0.72 + 0.5 * Math.abs(Math.sin(v1.x * 5.1 + 1) * Math.sin(v1.y * 4.3 + 2) * Math.cos(v1.z * 4.7)); rp.setXYZ(i, v1.x * k, v1.y * k * 0.8, v1.z * k); } rg.computeVertexNormals();
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x6d6660, roughness: 0.85, flatShading: true }); this.rocks = new THREE.InstancedMesh(rg, this.rockMat, 70); this.rocks.castShadow = this.rocks.receiveShadow = true; this.rocks.frustumCulled = false; this.rocks.count = 0; this.rk = [];
    const sg = new THREE.ConeGeometry(0.5, 1, 6, 4); const sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { v1.fromBufferAttribute(sp, i); const y = v1.y + 0.5; const k = 1 + 0.35 * Math.sin(v1.x * 9 + y * 11) * (1 - y); sp.setXYZ(i, v1.x * k + y * y * 0.22, y, v1.z * k); } sg.computeVertexNormals(); this.spikes = new THREE.InstancedMesh(sg, this.rockMat, 26); this.spikes.castShadow = true; this.spikes.frustumCulled = false; this.spikes.count = 0; this.sk = [];
    this.group.add(this.rocks, this.spikes);
    this.trails = []; this.proj = new Map(); this.wv = []; this.weather = null; this.light = 0; this.lightC = new THREE.Color(); this.time = 0; this.flash = 0;
    const tm = new THREE.MeshPhysicalMaterial({ color: 0xc23a5c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15 }); this.tongue = new THREE.Group(); const tc = new THREE.CylinderGeometry(1, 1, 1, 14, 24, true); tc.rotateZ(-Math.PI / 2); tc.translate(0.5, 0, 0); this.tongueTube = new THREE.Mesh(tc, tm); this.tongueTip = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), tm); this.tongue.add(this.tongueTube, this.tongueTip); this.tongue.traverse((o) => { o.castShadow = true; o.frustumCulled = false; }); this.tongue.visible = false; this.group.add(this.tongue);
    this.orbG = new THREE.IcosahedronGeometry(1, 5); this.torG = new THREE.TorusGeometry(1, 0.3, 20, 60); this.planeG = new THREE.PlaneGeometry(3.4, 3.4); this.tubeG = new THREE.CylinderGeometry(1, 1, 1, 26, 30, true); this.tubeG.rotateZ(-Math.PI / 2); this.tubeG.translate(0.5, 0, 0); // uv.x along? cylinder uv.y runs along the axis
    const uv = this.tubeG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 4, uv.getX(i));
    const sh = new THREE.Shape(); sh.moveTo(1, 0); sh.quadraticCurveTo(0.35, 0.34, -0.55, 0.2); sh.lineTo(-1, 0); sh.lineTo(-0.55, -0.12); sh.quadraticCurveTo(0.35, -0.22, 1, 0); this.featherG = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
  }
  stage(st) {
    if (this.weather) { this.group.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather = null; }
    this.st = st; const tint = { rain: 0xb9cfff, petals: 0xf59ab4, embers: 0xff8030, dust: 0xffd9a0 }[st.weather]; this.weather = makeWeather(st.weather, this.q, tint || 0xffffff);
    if (this.weather) { this.group.add(this.weather); const u = this.weather.material.uniforms; u.light.value.set(st.hemi.sky).multiplyScalar(st.hemi.intensity * 0.5).add(col.set(st.key.color).multiplyScalar(st.key.intensity * 0.22)).multiplyScalar(st.weather === 'petals' ? 0.55 : 0.6); }
    this.lightU.keyC.value.set(st.key.color).multiplyScalar(st.key.intensity * 0.3); this.lightU.skyC.value.set(st.hemi.sky).multiplyScalar(st.hemi.intensity * 0.45); this.lightU.rimC.value.set(st.rim.color).multiplyScalar(st.rim.intensity * 0.3);
    this.wet = st.floor.wet || 0; this.water = st.floor.kind === 'water'; this.rockMat.color.set({ foundry: 0x4a4038, shrine: 0x6e736a, rooftop: 0x59606c, market: 0x6b6259 }[this.w.stageId] || 0x666666); this.reset();
  }
  reset() { this.puff.clear(); this.glow.clear(); this.rk.length = this.sk.length = 0; this.wv.length = 0; this.light = 0; for (const t of this.trails) t.clear(); for (const p of this.proj.values()) this.drop(p); this.proj.clear(); }
  g(o, c, k = 1) { col.set(c); o.r = col.r * k; o.gr = col.g * k; o.b = col.b * k; return this.glow.add(o); }
  dustCloud(x, n, spread, drift = 0, pow = 1) {
    if (this.water || this.wet > 0.6) { this.splash(x, 0.02, Math.round(n * 1.6), pow); n = Math.ceil(n * 0.4); }
    for (let i = 0; i < n; i++) { const d = R() < 0.5 ? -1 : 1; this.puff.add({ x: x + rr(-spread, spread), y: rr(0.02, 0.12), z: rr(-0.4, 0.5), vx: d * rr(0.3, 1.6) * pow + drift, vy: rr(0.1, 0.7) * pow, vz: rr(-0.3, 0.5), drag: 2.4, life: rr(0.5, 1.15), s0: rr(0.1, 0.2), s1: rr(0.4, 0.85) * (0.7 + 0.4 * pow), a: 0.34, r: 0.62, gr: 0.56, b: 0.5, kind: R(), rot: R() * 6, ease: 1, fadeIn: 0.08 }); }
  }
  splash(x, y, n, pow = 1) {
    const c = this.lightU.skyC.value, k = 1.6; for (let i = 0; i < n; i++) { const a = R() * 6.28, v = rr(0.5, 2.4) * pow; const o = this.glow.add({ x: x + Math.cos(a) * 0.12, y: y + 0.03, z: rr(-0.1, 0.4), vx: Math.cos(a) * v, vy: rr(1, 3.9) * pow, vz: Math.sin(a) * v * 0.6, g: 9.8, life: rr(0.35, 0.8), s0: rr(0.007, 0.016), s1: 0.004, a: 0.8, str: 0.018, kind: 0, floor: -1, pow: 3 }); o.r = 0.25 + c.r * k; o.gr = 0.28 + c.g * k; o.b = 0.32 + c.b * k; }
    this.w.floor.ripple(x, 0, this.w.time, (0.5 + pow * 0.5) * (this.water ? 1 : 0.3));
  }
  debris(x, n, pow) { for (let i = 0; i < n; i++) { if (this.rk.length >= 70) this.rk.shift(); this.rk.push({ x: x + rr(-0.35, 0.35), y: 0.05, z: rr(-0.3, 0.45), vx: rr(-1, 1) * pow, vy: rr(1.6, 2.2 + pow * 1.3), vz: rr(-0.5, 0.8), s: rr(0.015, 0.06) * (0.8 + pow * 0.12), ax: R() * 6, ay: R() * 6, wx: rr(-14, 14), wy: rr(-14, 14), t: 0, life: rr(1.3, 2.4) }); } }
  impact(x, y, c, heavy, dir = 0, soft) {
    const z = 0.32, n = heavy ? 40 : 20;
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = (heavy ? rr(2, 10.5) : rr(1.4, 6)), h = rr(0.012, 0.045); this.g({ x: x + Math.cos(a) * v * h, y: y + Math.sin(a) * v * h, z, vx: Math.cos(a) * v + dir * (heavy ? 3.6 : 2), vy: Math.sin(a) * v * 0.9 + 0.7, vz: rr(-1, 2.4), drag: 3.4, g: 7, life: rr(0.18, heavy ? 0.7 : 0.45), s0: heavy ? 0.014 : 0.011, s1: 0.003, a: 1, str: 0.03, kind: 0, floor: 0.4, pow: 2 }, i % 3 ? c : 0xfff2d8, i % 3 ? 4.5 : 4); }
    this.g({ x, y, z: z + 0.05, vx: 0, vy: 0, vz: 0, life: heavy ? 0.2 : 0.13, s0: heavy ? 0.44 : 0.2, s1: heavy ? 0.74 : 0.33, a: 1, kind: 3, rot: rr(-0.5, 0.5) }, 0xfff0d8, heavy ? 1.05 : 0.8);
    this.g({ x, y, z, vx: 0, vy: 0, vz: 0, life: heavy ? 0.3 : 0.18, s0: 0.2, s1: heavy ? 0.7 : 0.42, a: 1, kind: 1 }, c, heavy ? 0.45 : 0.32);
    if (!soft) { this.g({ x, y, z, vx: 0, vy: 0, vz: 0, life: heavy ? 0.3 : 0.2, s0: 0.1, s1: heavy ? 0.75 : 0.36, a: 0.16, kind: 2, ease: 1 }, c, 1.1); // sweat and dust knocked off the body
      for (let i = 0; i < (heavy ? 5 : 2); i++) this.puff.add({ x: x + rr(-0.08, 0.08), y: y + rr(-0.08, 0.08), z: 0.25, vx: dir * rr(0.6, 2.4), vy: rr(-0.1, 0.9), vz: 0.2, drag: 3, life: rr(0.3, 0.6), s0: 0.08, s1: rr(0.3, 0.5), a: 0.22, r: 0.75, gr: 0.72, b: 0.7, kind: R(), rot: R() * 6, ease: 1 });
      for (let i = 0; i < (heavy ? 12 : 5); i++) this.g({ x, y: y + rr(-0.1, 0.1), z: 0.3, vx: dir * rr(0.6, 4.2) + rr(-0.8, 0.8), vy: rr(0.2, 3), vz: rr(-0.4, 1.2), g: 9.8, drag: 0.8, life: rr(0.3, 0.75), s0: rr(0.006, 0.013), s1: 0.004, a: 0.55, str: 0.016, kind: 0, floor: -1, pow: 3 }, 0xcfe0ff, 1.1); }
    this.pulse(x, y, c, heavy ? 9 : 4.5); this.wave(x, y, heavy ? 0.6 : 0.24, heavy ? 1.1 : 0.7);
  }
  guard(x, y, dir) { for (let i = 0; i < 18; i++) { const a = rr(-1.2, 1.2); this.g({ x, y: y + rr(-0.15, 0.15), z: 0.34, vx: Math.cos(a) * rr(1, 6) * -dir, vy: Math.sin(a) * rr(1, 5) + 0.6, vz: rr(0, 1.6), drag: 4, g: 5, life: rr(0.12, 0.35), s0: 0.009, s1: 0.002, a: 1, str: 0.026, kind: 0, pow: 2 }, i % 2 ? 0xbfe4ff : 0x7ec8ff, 4.4); } this.g({ x, y, z: 0.36, vx: 0, vy: 0, vz: 0, life: 0.2, s0: 0.2, s1: 0.5, a: 0.7, kind: 2, ease: 1 }, 0x8fd8ff, 1.6); this.g({ x, y, z: 0.3, vx: 0, vy: 0, vz: 0, life: 0.14, s0: 0.35, s1: 0.5, a: 0.8, kind: 1 }, 0x8fd8ff, 0.9); this.pulse(x, y, 0x8fd8ff, 8); }
  slam(x, pow) { this.dustCloud(x, 8 + pow, 0.4, 0, 0.8 + pow * 0.07); this.debris(x, 5 + Math.floor(pow / 1.4), 0.8 + pow * 0.1); if (this.water) { this.splash(x, 0.02, 40 + pow * 3, 1 + pow * 0.05); this.w.floor.ripple(x, 0, this.w.time, 2); } else if (pow > 5) this.w.floor.crack(x, 0.05, this.w.time, 0.5 + pow * 0.055); this.g({ x, y: 0.05, z: 0, vx: 0, vy: 0, vz: 0, life: 0.25, s0: 0.3, s1: 1.2 + pow * 0.05, a: 0.35, kind: 1 }, 0xffe2c0, 0.6); this.wave(x, 0.25, 0.2 + pow * 0.03, 0.8); }
  pulse(x, y, c, i) { if (i < this.light * 0.7) return; this.light = i; this.lightC.set(c); this.lx = x; this.ly = y; }
  wave(x, y, str, speed) { this.wv.push({ x, y, t: 0, s: str, v: speed }); if (this.wv.length > 4) this.wv.shift(); }
  chargeUp(x, y, c, dt) { if (R() < dt * 60) { const a = R() * 6.28, d = rr(0.7, 1.5); this.g({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.9, z: rr(-0.2, 0.5), vx: -Math.cos(a) * d * 2.6, vy: -Math.sin(a) * d * 2.3, vz: 0, life: 0.36, s0: 0.012, s1: 0.005, a: 1, str: 0.05, kind: 0, fadeIn: 0.3 }, c, 4); } }
  aura(x, y, c, dt) { if (R() < dt * 26) this.g({ x: x + rr(-0.34, 0.34), y: y + rr(0, 1), z: rr(-0.25, 0.3), vx: rr(-0.1, 0.1), vy: rr(0.7, 1.9), vz: 0, life: rr(0.4, 0.9), s0: 0.013, s1: 0.002, a: 1, str: 0.05, kind: 0, fadeIn: 0.2 }, c, 3.4); }
  trail(i, c) { if (!this.trails[i]) { const t = new Trail(c); this.trails[i] = t; this.group.add(t.mesh); } this.trails[i].m.uniforms.c.value.set(c); return this.trails[i]; }
  // ---- projectiles ----
  drop(e) { this.group.remove(e.o); for (const m of e.mats) m.dispose(); }
  make(p) {
    const o = new THREE.Group(), mats = [], add = (g, m) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = 9; if (!mats.includes(m)) mats.push(m); o.add(x); return x; }, s = p.size / 125; let kind = p.ground ? 'ground' : p.beam ? 'beam' : p.kind;
    if (kind === 'beam') { const a = add(this.tubeG, orbMat(p.color, 2)); const b = add(this.orbG, orbMat(p.color, 0)); a.name = 'tube'; b.scale.setScalar(s * 0.62); b.name = 'head'; }
    else if (kind === 'vex') { const t = add(this.torG, orbMat(p.color, 1)); t.scale.setScalar(s * 0.95); t.rotation.y = 1.15; t.name = 'ring'; const i = add(this.orbG, orbMat(p.color, 1)); i.scale.setScalar(s * 0.4); }
    else if (kind === 'sable') { const m = new THREE.MeshStandardMaterial({ color: 0x1c1430, roughness: 0.35, metalness: 0.3, emissive: p.color, emissiveIntensity: 0.9 }); for (let i = 0; i < 3; i++) { const f = add(this.featherG, m); f.scale.setScalar(0.24 - i * 0.03); f.position.set(-i * 0.14, (i - 1) * 0.1, (i - 1) * 0.05); f.castShadow = true; } }
    else if (kind === 'ashfang') { const a = add(this.planeG, orbMat(p.color, 3)); a.scale.setScalar(s * 1.7); }
    else if (kind !== 'ground') { const a = add(this.orbG, orbMat(p.color, 0)); a.scale.setScalar(s * 0.9); }
    this.group.add(o); return { o, mats, kind, last: null, x0: p.x };
  }
  projectiles(list, alpha, match, animators, dt) {
    for (const [p, e] of this.proj) if (!list.includes(p)) { const x = e.lx, y = e.ly; if (e.kind === 'ground') this.dustCloud(x, 6, 0.3); else { for (let i = 0; i < 22; i++) { const a = R() * 6.28, v = rr(0.6, 4.6); this.g({ x, y, z: 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rr(-1, 1.5), drag: 3, g: e.kind === 'vex' ? 8 : 1, life: rr(0.2, 0.6), s0: 0.013, s1: 0.003, a: 1, str: 0.025, kind: 0 }, p.color, 4); } this.g({ x, y, z: 0.2, vx: 0, vy: 0, vz: 0, life: 0.25, s0: 0.4, s1: 1, a: 1, kind: 1 }, p.color, 1.4); } this.drop(e); this.proj.delete(p); }
    for (const p of list) {
      let e = this.proj.get(p); if (!e) this.proj.set(p, e = this.make(p)); const x = ((p.px == null ? p.x : p.px + (p.x - p.px) * alpha)) / 125, y = -p.y / 125, d = Math.sign(p.vx) || 1, s = p.size / 125; e.lx = x; e.ly = y; e.o.position.set(x, y, 0.05); e.o.scale.set(d, 1, 1); for (const m of e.mats) if (m.uniforms) m.uniforms.time.value = this.time;
      if (e.kind === 'ground') { if (e.last == null || Math.abs(x - e.last) > 0.2) { e.last = x; for (let i = 0; i < 2; i++) { if (this.sk.length >= 26) this.sk.shift(); this.sk.push({ x: x + rr(-0.08, 0.08), z: rr(-0.28, 0.3), h: rr(0.32, 0.8), w: rr(0.16, 0.34), r: R() * 6, tilt: d * rr(0.1, 0.5), t: 0 }); } this.debris(x, 3, 1.4); this.dustCloud(x, 2, 0.2, d); if (this.water) this.splash(x, 0, 8, 1.2); } continue; }
      const em = dt * 60;
      if (e.kind === 'beam') { const an = animators[p.owner]; an.point('HandR', v1, false); const tube = e.o.getObjectByName('tube'), len = Math.max(0.2, Math.abs(x - v1.x)); tube.position.set(-len, (v1.y - y) * 0.0, 0); const w = s * 0.42 * (1 + 0.08 * Math.sin(this.time * 60)); tube.scale.set(len, w, w); this.glow.p.length < 480 && this.g({ x: x + rr(-0.2, 0.2), y: y + rr(-s, s) * 0.6, z: 0.2, vx: d * rr(1, 6), vy: rr(-2, 2), vz: rr(0, 1), drag: 2, life: 0.35, s0: 0.016, s1: 0.004, a: 1, str: 0.03, kind: 0 }, p.color, 4); this.g({ x, y, z: 0.2, vx: 0, vy: 0, vz: 0, life: 0.05, s0: s * 1.5, s1: s * 1.5, a: 0.3, kind: 1 }, p.color, 0.7); if (R() < 0.3 * em) this.dustCloud(x - d * rr(0, len), 1, 0.2); this.pulse(x - d * 0.6, y, p.color, 14); continue; }
      if (e.kind === 'vex') e.o.children[0].rotation.x += dt * 6; if (e.kind === 'sable') e.o.rotation.x += dt * 9; if (e.kind === 'ashfang') e.o.children[0].rotation.x = Math.sin(this.time * 30) * 0.12;
      if (R() < em * 0.9) this.g({ x: x + rr(-s, s) * 0.5, y: y + rr(-s, s) * 0.8, z: rr(-0.1, 0.2), vx: -d * rr(0, 1.2), vy: e.kind === 'vex' ? rr(-0.5, 0.8) : rr(0, 1.2), vz: 0, g: e.kind === 'vex' ? 6 : -0.6, drag: 1, life: rr(0.25, 0.6), s0: rr(0.01, 0.024), s1: 0.003, a: 1, str: 0.02, kind: 0 }, p.color, 4);
      if (e.kind === 'kaze' && R() < em * 0.5) this.puff.add({ x: x - d * s, y, z: 0, vx: -d * 0.4, vy: 0.5, vz: 0, drag: 1, life: 0.6, s0: 0.1, s1: 0.4, a: 0.16, r: 0.3, gr: 0.27, b: 0.25, kind: R(), rot: R() * 6 });
      this.g({ x, y, z: -0.05, vx: 0, vy: 0, vz: 0, life: 0.05, s0: s * 3, s1: s * 3, a: 0.45, kind: 1 }, p.color, 1); this.pulse(x, y, p.color, 9);
    }
  }
  lash(on, x, y, dir, len) { this.tongue.visible = on && len > 0.03; if (!this.tongue.visible) return; this.tongue.position.set(x, y, 0.02); this.tongue.scale.set(dir, 1, 1); const w = 0.034; this.tongueTube.scale.set(len, w, w * 1.25); this.tongueTip.position.x = len; this.tongueTip.scale.set(0.062, 0.05, 0.06); }
  update(dt) { // dt already slowed during hit stop
    this.time += dt; const w = this.w; this.puff.update(dt); this.glow.update(dt);
    let j = 0; for (const o of this.rk) { o.t += dt; if (o.t > o.life) continue; o.vy -= 11 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < o.s * 0.6 && o.vy < 0) { o.y = o.s * 0.6; o.vy *= -0.34; o.vx *= 0.62; o.vz *= 0.62; o.wx *= 0.5; o.wy *= 0.5; if (Math.abs(o.vy) < 0.3) { o.vy = 0; o.wx = o.wy = 0; } } o.ax += o.wx * dt; o.ay += o.wy * dt; const s = o.s * Math.min(1, (o.life - o.t) * 3); M.compose(v1.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.ax, o.ay, 0)), v2.setScalar(s)); this.rocks.setMatrixAt(j, M); this.rk[j++] = o; } this.rk.length = j; this.rocks.count = j; this.rocks.visible = j > 0; this.rocks.instanceMatrix.needsUpdate = true;
    j = 0; for (const o of this.sk) { o.t += dt; if (o.t > 0.85) continue; const up = Math.min(1, o.t * 14), dn = Math.max(0, (o.t - 0.45) / 0.4); M.compose(v1.set(o.x, -dn * o.h * 1.1, o.z), Q.setFromEuler(E.set(0, o.r, -o.tilt)), v2.set(o.w, o.h * (up * (2 - up)), o.w)); this.spikes.setMatrixAt(j, M); this.sk[j++] = o; } this.sk.length = j; this.spikes.count = j; this.spikes.visible = j > 0; this.spikes.instanceMatrix.needsUpdate = true;
    this.light *= Math.exp(-dt * 9); const L = w.fxLight; L.intensity = this.light < 0.05 ? 0 : this.light; if (this.lx != null) { L.color.copy(this.lightC); L.position.set(this.lx, this.ly + 0.1, 0.9); }
    if (this.weather) { this.weather.material.uniforms.time.value = w.time; this.weather.material.uniforms.camX.value = w.camera.position.x; }
    const W = w.post.final.uniforms.waves.value; for (let i = 0; i < 4; i++) { const o = this.wv[i]; if (!o) { W[i].set(0, 0, 0, 0); continue; } o.t += dt; const k = o.t / 0.42; if (k >= 1) { this.wv.splice(i, 1); W[i].set(0, 0, 0, 0); continue; } v1.set(o.x, o.y, 0.2).project(w.camera); W[i].set(v1.x * 0.5 + 0.5, v1.y * 0.5 + 0.5, 0.02 + o.t * o.v, o.s * (1 - k) * (1 - k)); }
  }
}
