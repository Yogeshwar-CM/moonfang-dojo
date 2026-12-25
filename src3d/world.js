// One arena on screen: lights, shadows, reflections, camera, and the post pipeline.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Post } from './post.js';
import { makeFloor } from './floor.js';

// Softer directional shadows: 12 rotated samples instead of 5.
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5[\s\S]*?\) \* 0\.2;/,
  'shadow = 0.0; for ( int i = 0; i < 12; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, phi ) * radius, shadowCoord.z ) ); shadow /= 12.0;');

// added to every asset address so browsers never mix old and new files
export const VER = typeof __VER__ === 'undefined' ? '?t=' + Date.now() : __VER__;
export const LAYER_NOREFLECT = 1; // particles, fur shells: skipped by the mirror pass

export function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class World {
  constructor(canvas, { base = 'assets/', quality = 'high', stages = {} } = {}) {
    this.base = base; this.quality = quality; this.stages = stages;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(31, 16 / 9, 0.3, 90);
    this.camera.layers.enable(LAYER_NOREFLECT);
    this.mirror = new THREE.PerspectiveCamera(31, 16 / 9, 0.3, 90);
    this.key = new THREE.DirectionalLight(0xffffff, 3); this.key.castShadow = true;
    const c = this.key.shadow.camera; c.left = -10; c.right = 10; c.top = 8; c.bottom = -7; c.near = 1; c.far = 45;
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.025; this.key.shadow.radius = 4;
    this.rim = new THREE.DirectionalLight(0xffffff, 1);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
    this.points = [0, 1, 2, 3].map(() => new THREE.PointLight(0xffffff, 0, 8, 2));
    this.fxLight = new THREE.PointLight(0xffffff, 0, 7, 2);
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.hemi, ...this.points, this.fxLight);
    this.post = new Post(r, quality);
    this.reflection = { texture: null, matrix: new THREE.Matrix4() };
    this.reflRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.reflection.texture = this.reflRT.texture;
    this.texCache = new Map(); this.loader = new THREE.TextureLoader(); this.gltf = new GLTFLoader();
    this.pmrem = new THREE.PMREMGenerator(r);
    this.time = 0; this.look = new THREE.Vector3();
    this.stage = null; this.cache = new Map();
    this.applyQuality();
  }
  applyQuality() {
    const s = { low: 1024, medium: 1536, high: 2048 }[this.quality];
    this.key.shadow.mapSize.set(s, s);
    if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
  }
  setQuality(q) { if (q === this.quality) return; this.quality = q; this.applyQuality(); this.post.setQuality(q); this.setSize(this.w, this.h); if (this.floor) this.floor.uniforms.reflectK.value = q === 'low' ? 0 : this.stage.floor.reflect; }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.post.setSize(w, h);
    const k = this.quality === 'high' ? 0.5 : 0.36; this.reflRT.setSize(Math.round(w * k), Math.round(h * k));
  }
  tex(name, { srgb = false, repeat = null, aniso = 8 } = {}) {
    const key = name + srgb + repeat;
    if (!this.texCache.has(key)) this.texCache.set(key, this.loader.loadAsync(this.base + 'stage/' + name + VER).then((t) => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
      t.anisotropy = Math.min(aniso, this.renderer.capabilities.getMaxAnisotropy()); return t;
    }));
    return this.texCache.get(key);
  }
  async loadStage(id) {
    if (this.stageId === id) return this.stage;
    const st = this.cache.get(id) || await this.buildStage(id);
    this.cache.set(id, st);
    if (this.stage) { this.scene.remove(this.stage.group, this.floor.mesh); }
    this.stage = st; this.stageId = id; this.floor = st.floorObj; this.floor.clear();
    this.scene.add(st.group, this.floor.mesh);
    this.scene.environment = st.env; this.scene.environmentIntensity = st.envIntensity || 1;
    this.key.color.set(st.key.color); this.key.intensity = st.key.intensity; this.keyDir = new THREE.Vector3(...st.key.dir).normalize();
    this.rim.color.set(st.rim.color); this.rim.intensity = st.rim.intensity; this.rim.position.set(...st.rim.dir).normalize().multiplyScalar(20);
    this.hemi.color.set(st.hemi.sky); this.hemi.groundColor.set(st.hemi.ground); this.hemi.intensity = st.hemi.intensity;
    this.points.forEach((p, i) => { const s = st.points[i]; p.intensity = 0; if (s) { p.position.set(...s.pos); p.color.set(s.color); p.distance = s.distance; } });
    const f = this.post.fog.uniforms, g = this.post.final.uniforms, gr = st.grade;
    f.fogColor.value.set(st.fog.color); f.density.value = st.fog.density; f.height.value = st.fog.height; f.shafts.value = st.fog.shafts;
    f.keyColor.value.set(st.key.color).multiplyScalar(st.key.intensity * 0.35); f.keyDir.value.copy(this.keyDir);
    g.exposure.value = gr.exposure; g.contrast.value = gr.contrast; g.saturation.value = gr.saturation; g.bloom.value = gr.bloom; g.heat.value = st.heat || 0;
    g.lift.value.set(...(gr.lift || [0, 0, 0])); g.gain.value.set(...(gr.gain || [1, 1, 1]));
    return st;
  }
  async buildStage(id) {
    const st = await this.stages[id]({ quality: this.quality, renderer: this.renderer, tex: (n, o) => this.tex(n, o), glb: (n) => this.gltf.loadAsync(this.base + 'stage/' + n + VER).then((g) => g.scene), rand: seeded(id.length * 7919 + id.charCodeAt(0)) });
    const f = st.floor, rep = f.repeat;
    const [albedo, normal, arm] = await Promise.all([this.tex(f.albedo, { srgb: true, repeat: rep }), this.tex(f.normal, { repeat: rep }), this.tex(f.arm, { repeat: rep })]);
    st.floorObj = makeFloor(Object.assign({ rain: st.weather === 'rain' }, f), { albedo, normal, arm }, this.reflection, this.quality);
    // Image based light: a small studio built from the arena's own lights.
    const env = new THREE.Scene(), col = (c, k) => new THREE.Color(c).multiplyScalar(k);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: col(st.hemi.sky, 0.9) }, b: { value: col(st.hemi.ground, 0.7) } },
      vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; uniform vec3 a,b; void main(){ float y=normalize(p).y; gl_FragColor=vec4(mix(b,a,smoothstep(-.25,.7,y)),1.); }' }));
    env.add(dome);
    const card = (dir, c, k, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: col(c, k), side: THREE.DoubleSide })); m.position.set(...dir).normalize().multiplyScalar(18); m.lookAt(0, 0, 0); env.add(m); };
    card(st.key.dir, st.key.color, st.key.intensity * 2.2, 9); card(st.rim.dir, st.rim.color, st.rim.intensity * 2, 9); card([-1, 0.35, 1.2], st.hemi.sky, 2.2, 10);
    for (const p of st.points) card([p.pos[0] * 0.6, p.pos[1], p.pos[2] - 1], p.color, 5, 3);
    st.env = this.pmrem.fromScene(env, 0.03).texture;
    st.group.traverse((o) => { if (o.isMesh) o.frustumCulled = o.frustumCulled !== false; });
    return st;
  }
  // cam: {x, y, dist, shake:[x,y], roll}
  frame(dt, cam) {
    const { camera, renderer: r } = this, st = this.stage;
    this.time += dt;
    st.update(this.time, dt, cam.x);
    st.points.forEach((s, i) => { const n = Math.sin(this.time * 11.3 + i * 5) * 0.5 + Math.sin(this.time * 23.7 + i * 3) * 0.3 + Math.sin(this.time * 5.1 + i) * 0.2; this.points[i].intensity = s.intensity * (1 + n * 0.22 * (s.flicker || 0)); });
    camera.position.set(cam.x + cam.shake[0], cam.y + cam.shake[1], cam.dist);
    this.look.set(cam.lookX == null ? cam.x : cam.lookX, cam.lookY, 0); camera.lookAt(this.look); camera.rotateZ(cam.roll || 0);
    camera.updateMatrixWorld(); if (this.skip) return;
    const tx = cam.x * 0.8;
    this.key.target.position.set(tx, 1, -2); this.key.position.copy(this.keyDir).multiplyScalar(22).add(this.key.target.position); this.rim.target.position.set(0, 1, 0);
    const f = this.post.fog.uniforms, u = this.floor.uniforms;
    f.time.value = this.time; u.time.value = this.time;
    [...this.points, this.fxLight].forEach((p, i) => { f.pPos.value[i].copy(p.position); f.pCol.value[i].copy(p.color).multiplyScalar(p.intensity * (i < 4 ? 1 : 0.5)); f.pDist.value[i] = p.distance; });
    r.info.reset();
    if (u.reflectK.value > 0) {
      const m = this.mirror; m.fov = camera.fov; m.aspect = camera.aspect; m.updateProjectionMatrix();
      m.position.copy(camera.position); m.position.y *= -1; this.look.y *= -1; m.up.set(0, 1, 0); m.lookAt(this.look); m.updateMatrixWorld();
      this.reflection.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      // tilt the near plane onto the floor, so nothing below ground shows up in the reflection
      const pl = this.clipP || (this.clipP = new THREE.Plane()), c4 = this.clipV || (this.clipV = new THREE.Vector4()), e = m.projectionMatrix.elements;
      pl.normal.set(0, 1, 0); pl.constant = 0.02; pl.applyMatrix4(m.matrixWorldInverse); c4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
      const qx = (Math.sign(c4.x) + e[8]) / e[0], qy = (Math.sign(c4.y) + e[9]) / e[5], qw = (1 + e[10]) / e[14]; c4.multiplyScalar(2 / (c4.x * qx + c4.y * qy - c4.z + c4.w * qw));
      e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1; e[14] = c4.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
      this.floor.mesh.visible = false; r.setRenderTarget(this.reflRT); r.clear(); r.render(this.scene, m); this.floor.mesh.visible = true;
      r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    }
    r.setRenderTarget(this.post.main); r.clear(); r.render(this.scene, camera);
    r.shadowMap.autoUpdate = true;
    this.post.final.uniforms.time.value = this.time;
    this.post.focus = cam.dist; this.post.render(camera, this.key);
  }
}
