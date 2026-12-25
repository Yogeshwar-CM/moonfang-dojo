// Fighter model: packed mesh + skeleton, layered skin/fur/cloth material, fur shells, pose solving.
import * as THREE from 'three';
import { NOISE } from './noise.js';
import { LAYER_NOREFLECT } from './world.js';
import { attachGear } from './gear.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V(0, 1, 0), FWD = new V(0, 0, 1);

export async function loadModel(url) {
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  const b = await res.arrayBuffer(), hl = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl)));
  let o = 4 + hl; const part = h.sizes.map((s) => { const p = o; o += s + (-s & 3); return p; }), n = h.verts;
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1;
  const pos = new Float32Array(n * 3), src = new Uint16Array(b, part[0], n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = h.min[k] + src[i * 4 + k] / 65535 * (h.max[k] - h.min[k]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(b, part[1], n * 4), 4), 3, 0, true));
  const uv = new Uint16Array(b.slice(part[2], part[2] + n * 4)); for (let i = 1; i < uv.length; i += 2) uv[i] = 65535 - uv[i]; // pictures are uploaded top row first
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, part[3], n * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, part[4], n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(h.index32 ? new Uint32Array(b, part[5], h.tris * 3) : new Uint16Array(b, part[5], h.tris * 3), 1));
  return { head: h, geometry: g };
}

// Only the triangles that carry fur are repeated for the fur layers.
export function furIndex(model, picture) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data;
  const uv = model.geometry.attributes.uv.array, ix = model.geometry.index.array, n = uv.length / 2, m = new Uint8Array(n), at = (u, v) => d[(Math.min(N - 1, Math.floor(v * N)) * N + Math.min(N - 1, Math.floor(u * N))) * 4 + 2] > 165;
  for (let i = 0; i < n; i++) m[i] = at(uv[i * 2] / 65535, uv[i * 2 + 1] / 65535) ? 1 : 0;
  const out = []; for (let i = 0; i < ix.length; i += 3) if (m[ix[i]] || m[ix[i + 1]] || m[ix[i + 2]]) out.push(ix[i], ix[i + 1], ix[i + 2]);
  model.fur = out.length ? new THREE.BufferAttribute(n > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1) : null;
}

// One shader for body and fur. Mask (normal map blue channel): 0 cloth/leather/metal, 0.5 bare skin or hide, 1 fur/feathers.
function bodyMaterial(maps, u, look, shell) {
  const m = new THREE.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, roughnessMap: maps.orm, metalnessMap: maps.orm, aoMap: maps.orm, metalness: 1, roughness: 1, envMapIntensity: 0.9 });
  if (shell) { m.alphaToCoverage = true; m.side = THREE.FrontSide; }
  m.defines = Object.assign(m.defines || {}, shell ? { SHELL: 1 } : {});
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vBind; varying float vLayer; varying vec3 vBindN; uniform float furLen,shells,wind,time; uniform sampler2D normalMap; uniform vec3 gravityB;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBind=position; vBindN=normal; vLayer=0.;
        #ifdef SHELL
          float mk=smoothstep(.72,.92,texture2D(normalMap,uv).b); vLayer=(float(gl_InstanceID)+1.)/shells;
          vec3 comb=normalize(objectNormal+vec3(0.,-.75,0.)*vLayer+vec3(sin(time*2.+position.y*9.),0.,cos(time*1.7+position.x*8.))*.10*vLayer);
          float tl=smoothstep(-.16,-.3,position.z)*smoothstep(1.35,1.1,position.y); transformed+=comb*furLen*(1.+1.5*tl)*vLayer*mk-(1.-step(.05,mk))*objectNormal*.01;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBind; varying float vLayer; varying vec3 vBindN; uniform float time,flash,wetness,aura,furLen,dissolve,skinGloss; uniform vec3 flashCol,auraCol,sssCol,rimBoost,hueTo; uniform float hueMix; uniform vec3 fillCol;
      ${NOISE}
      float gMask; float gThin;`)
      .replace('#include <map_fragment>', `
        vec4 texelC=texture2D(map,vMapUv); diffuseColor.rgb*=texelC.rgb;
        vec3 nm=texture2D(normalMap,vNormalMapUv).xyz; gMask=nm.z;
        if(hueMix>0.){ float l=dot(diffuseColor.rgb,vec3(.3,.6,.1)); float cloth=1.-smoothstep(.1,.35,gMask); diffuseColor.rgb=mix(diffuseColor.rgb,hueTo*(l*2.6+.02),hueMix*cloth); }
        #ifdef SHELL
          float fur=smoothstep(.72,.92,gMask); if(fur<.3) discard;
          vec3 cp=vBind*620.; vec3 ci=floor(cp), cf=fract(cp)-.5; float rnd=h31(ci); vec3 jit=(vec3(h31(ci+7.),h31(ci+19.),h31(ci+31.))-.5)*.45; float dd=length(cf-jit);
          float len=.45+.55*rnd; if(vLayer>len||dd>mix(.62,.12,vLayer/len)) discard;
          diffuseColor.rgb*=mix(.42,1.22,vLayer)*(.8+.4*rnd);
        #else
          float mic=vnoise3(vBind*420.); diffuseColor.rgb*=.93+.14*mic; diffuseColor.rgb*=.88+.24*vnoise3(vBind*9.);
          if(gMask>.75) diffuseColor.rgb*=.78;
        #endif
        if(dissolve>0.){ float dn=vnoise3(vBind*14.); if(dn<dissolve) discard; }`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor=texture2D(roughnessMap,vRoughnessMapUv).g; float isSkin=smoothstep(.25,.45,gMask)*(1.-smoothstep(.6,.75,gMask)), isFur=smoothstep(.72,.9,gMask);
        roughnessFactor=clamp(roughnessFactor+(vnoise3(vBind*60.)-.5)*.14,.05,1.);
        roughnessFactor=mix(roughnessFactor,roughnessFactor*skinGloss,isSkin); roughnessFactor=mix(roughnessFactor,max(.55,roughnessFactor),isFur);
        roughnessFactor=mix(roughnessFactor,roughnessFactor*.5,wetness*(1.-isFur*.5)*smoothstep(.2,.7,vnoise3(vBind*6.+vec3(0.,time*.15,0.)))); diffuseColor.rgb*=1.-wetness*.22;`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor*=1.-smoothstep(.2,.4,gMask);')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN=vec3(nm.x*2.-1.,1.-nm.y*2.,0.); mapN.z=sqrt(saturate(1.-dot(mapN.xy,mapN.xy)));
        // procedural micro detail: cloth weave, skin pores
        #ifdef SHELL
          mapN.xy*=.35;
        #else
          float e=.0016; float w0=vnoise3(vBind*330.); vec2 dn2=vec2(vnoise3((vBind+vec3(e,0.,0.))*330.)-w0,vnoise3((vBind+vec3(0.,e,0.))*330.)-w0); mapN.xy+=dn2*mix(.38,.22,isSkin);
        #endif
        mapN.xy*=normalScale; normal=normalize(tbn*mapN);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float aoT=texture2D(aoMap,vAoMapUv).r; gThin=aoT;
        reflectedLight.directDiffuse*=mix(.55,1.,aoT); reflectedLight.directSpecular*=mix(.35,1.,aoT)*mix(1.,.3,isFur); reflectedLight.indirectSpecular*=mix(1.,.45,isFur);
        // soft bounce card in front of the stage, only for the fighters
        vec3 Lf=normalize(vec3(.35,.55,.85)); float nf=max(0.,(dot(normal,Lf)+.35)/1.35); vec3 hf=normalize(Lf+geometryViewDir); float sf=pow(saturate(dot(normal,hf)),mix(70.,6.,material.roughness))*mix(.9,.08,material.roughness);
        reflectedLight.directDiffuse+=fillCol*nf*nf*diffuseColor.rgb*(1.-metalnessFactor*.7)*mix(.5,1.,aoT); reflectedLight.directSpecular+=fillCol*sf*mix(vec3(.12),diffuseColor.rgb*1.6,metalnessFactor)*aoT*(1.-.7*isFur);
        #if NUM_DIR_LIGHTS > 1
          vec3 Lk=directionalLights[0].direction, Lr=directionalLights[1].direction; float nv=saturate(dot(normal,geometryViewDir));
          float shd=1.;
          #if NUM_DIR_LIGHT_SHADOWS > 0
            shd=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias-.0015,directionalLightShadows[0].shadowRadius*2.,vDirectionalShadowCoord[0]);
          #endif
          float ndl=dot(normal,Lk); float wrap=max(0.,(ndl+.55)/1.55); wrap=wrap*wrap-max(0.,ndl)*.62;
          vec3 scat=directionalLights[0].color*max(0.,wrap)*(.35+.65*shd)*sssCol*(isSkin*.75+isFur*.28);
          float back=pow(saturate(dot(geometryViewDir,-normalize(Lk+normal*.45))),3.)+.6*pow(saturate(dot(geometryViewDir,-normalize(Lr+normal*.45))),3.);
          scat+=(directionalLights[0].color+directionalLights[1].color)*back*sssCol*aoT*(isSkin*.8+isFur*.5);
          reflectedLight.directDiffuse+=scat*diffuseColor.rgb*.32;
          float fr=pow(1.-nv,3.2)*smoothstep(-.35,.55,dot(normal,Lr));
          reflectedLight.directSpecular+=directionalLights[1].color*fr*rimBoost*mix(.35,1.,aoT)*(.10+.22*isFur+.10*isSkin);
        #endif`)
      .replace('#include <opaque_fragment>', `
        float nvA=1.-saturate(dot(normal,normalize(vViewPosition)));
        float nvG=1.-saturate(dot(nonPerturbedNormal,normalize(vViewPosition))); outgoingLight+=auraCol*aura*pow(mix(nvG,nvA,.25),4.6)*1.05*(.55+.75*vnoise3(vBind*vec3(7.,5.,7.)-vec3(0.,time*3.2,0.)));
        outgoingLight=mix(outgoingLight,flashCol*(.05+1.3*nvG*nvG)+outgoingLight*1.3,flash);
        if(!(outgoingLight.x+outgoingLight.y+outgoingLight.z<1e3)) outgoingLight=diffuseColor.rgb*.15; // never let a broken texel sparkle
        outgoingLight=min(outgoingLight,vec3(mix(14.,1.1,isFur)));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'body' + (shell ? 1 : 0);
  return m;
}

export class Fighter3D {
  constructor(model, maps, look, clips) {
    const h = model.head; this.h = h; this.look = look; this.clips = clips;
    this.root = new THREE.Group();       // placed in the arena, mirrored for the other side
    this.inner = new THREE.Group(); this.root.add(this.inner);
    this.bones = []; this.index = {};
    h.bones.forEach((b, i) => { const o = new THREE.Bone(); o.name = b.n; this.index[b.n] = i; this.bones.push(o); const p = b.p < 0 ? [0, 0, 0] : h.bones[b.p].h; o.position.set(b.h[0] - p[0], b.h[1] - p[1], b.h[2] - p[2]); if (b.p < 0) this.inner.add(o); else this.bones[b.p].add(o); });
    this.rest = h.bones.map((b) => new V(...b.h)); this.tip = h.bones.map((b) => new V(...b.t));
    const inv = this.rest.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    this.u = { time: { value: 0 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(1, 0.95, 0.85) }, wetness: { value: 0 }, aura: { value: 0 }, auraCol: { value: new THREE.Color(look.fx) }, dissolve: { value: 0 }, skinGloss: { value: look.skinGloss || 1 },
      sssCol: { value: new THREE.Color(look.sss || 0xff7a55) }, rimBoost: { value: new V(1, 1, 1) }, furLen: { value: look.fur || 0 }, shells: { value: 14 }, wind: { value: 0 }, gravityB: { value: new V(0, -1, 0) }, hueTo: { value: new THREE.Color(0xffffff) }, hueMix: { value: 0 }, fillCol: { value: new THREE.Color(0.3, 0.3, 0.32) } };
    this.mesh = new THREE.SkinnedMesh(model.geometry, bodyMaterial(maps, this.u, look, false));
    this.mesh.bind(this.skeleton, new THREE.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    if (look.fur && model.fur !== null) {
      const g = model.geometry.clone(); if (model.fur) g.setIndex(model.fur); g.instanceCount = 14; this.fur = new THREE.SkinnedMesh(g, bodyMaterial(maps, this.u, look, true));
      this.fur.bind(this.skeleton, new THREE.Matrix4()); this.fur.receiveShadow = true; this.fur.frustumCulled = false; this.fur.layers.set(LAYER_NOREFLECT); this.root.add(this.fur);
    }
    // rest direction -> neutral T pose direction, per bone (world space, shared by all fighters)
    const T = { ArmL: [1, 0, 0], ForeL: [1, 0, 0], HandL: [1, 0, 0], Fin1L: [1, 0, 0], Fin2L: [1, 0, 0], LegL: [0, -1, 0], ShinL: [0, -1, 0] };
    this.align = h.bones.map((b, i) => {
      const q = new Q(), side = b.n.endsWith('R') ? -1 : 1, key = b.n.replace(/R$/, 'L'), dir = this.tip[i].clone().sub(this.rest[i]).normalize();
      if (T[key]) q.setFromUnitVectors(dir, new V(T[key][0] * side, T[key][1], T[key][2]));
      else if (key === 'FootL' || key === 'ToeL') { const f = this.tip[this.index[key === 'FootL' ? b.n : b.n]].clone().sub(this.rest[this.index['Foot' + (side > 0 ? 'L' : 'R')]]); q.setFromAxisAngle(UP, -Math.atan2(f.x, f.z)); }
      else if (key === 'ThumbL') q.copy(new Q().setFromUnitVectors(this.tip[this.index['Hand' + (side > 0 ? 'L' : 'R')]].clone().sub(this.rest[this.index['Hand' + (side > 0 ? 'L' : 'R')]]).normalize(), new V(side, 0, 0)));
      return q;
    });
    // Sculpts hold their hands differently: roll wrists (and half the forearm) until the thumb points forward like in the neutral pose.
    for (const [s, sg] of [['L', 1], ['R', -1]]) {
      const H = this.index['Hand' + s], t = this.tip[this.index['Thumb' + s]].clone().sub(this.rest[H]).applyQuaternion(this.align[H]); let a = Math.PI / 2 - Math.atan2(t.z, t.y); a = look.roll === 0 ? 0 : Math.atan2(Math.sin(a), Math.cos(a));
      const X = new V(1, 0, 0), q = new Q(); for (const [n, k] of [['Fore', 0.45], ['Hand', 1], ['Fin1', 1], ['Fin2', 1], ['Thumb', 1]]) this.align[this.index[n + s]].premultiply(q.setFromAxisAngle(X, a * k));
    }
    this.hipH = this.rest[0].y;
    this.world = this.bones.map(() => new Q());   // current world rotation of every bone (before facing)
    this.offs = this.bones.map(() => new Q());    // inertialisation offsets
    this.hip = new V(); this.hipOff = new V();
    this.prev = this.bones.map(() => new Q()); this.prevHip = new V(); this.blend = 1; this.blendLen = 1;
    this.map = clips.head.bones.map((b) => this.index[b]);
    this.driven = new Set(this.map);
    this.springs = this.bones.map((_, i) => (this.driven.has(i) ? null : { p: new V(), v: new V(), init: false })).map((s) => s);
    this.yaw = Math.PI / 2;
    this.gear = attachGear(this, look.weapon);
  }
  // World-delta pose of a clip at a (fractional) frame -> this.world / this.hip
  sample(name, frame, out, hip) {
    const c = this.clips.get(name), n = c.n; let f = c.loop ? ((frame % n) + n) % n : Math.max(0, Math.min(n - 1, frame));
    const a = Math.floor(f), b = c.loop ? (a + 1) % n : Math.min(n - 1, a + 1), t = f - a, nb = this.map.length, d = c.q;
    for (let i = 0; i < nb; i++) { const k = this.map[i]; if (k === undefined) continue; const x = (a * nb + i) * 4, y = (b * nb + i) * 4; const o = out[k];
      let s = 1 - t, u = t; if (d[x] * d[y] + d[x + 1] * d[y + 1] + d[x + 2] * d[y + 2] + d[x + 3] * d[y + 3] < 0) u = -u;
      o.set(d[x] * s + d[y] * u, d[x + 1] * s + d[y + 1] * u, d[x + 2] * s + d[y + 2] * u, d[x + 3] * s + d[y + 3] * u).normalize(); }
    const p = c.h; hip.set(p[a * 3] * (1 - t) + p[b * 3] * t, p[a * 3 + 1] * (1 - t) + p[b * 3 + 1] * t, p[a * 3 + 2] * (1 - t) + p[b * 3 + 2] * t);
  }
}
export { V, Q, UP, FWD };
