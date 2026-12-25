// Screen pipeline: HDR scene -> ambient occlusion -> volumetric fog and light shafts -> bloom -> film grade.
import * as THREE from 'three';
import { NOISE, IGN } from './noise.js';

const VERT = /* glsl */`out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const mat = (frag, uniforms, extra) => new THREE.RawShaderMaterial(Object.assign({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms,
  vertexShader: 'precision highp float; in vec3 position; in vec2 uv;\n' + VERT,
  fragmentShader: 'precision highp float; precision highp sampler2DShadow; in vec2 vUv; out vec4 o;\n' + frag
}, extra));

const DEPTH = /* glsl */`
uniform highp sampler2D tDepth; uniform mat4 invProj; uniform mat4 invView; uniform vec2 px;
float rawDepth(vec2 uv){ return texture(tDepth,uv).r; }
vec3 viewPos(vec2 uv,float d){ vec4 p=invProj*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }`;

export class Post {
  constructor(renderer, quality) {
    this.r = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.setQuality(quality);
    const cam = { tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, invView: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } };
    this.camU = cam;
    this.ao = mat(DEPTH + IGN + /* glsl */`
      uniform mat4 proj; uniform float radius;
      void main(){
        float d=rawDepth(vUv); if(d>=.99999){ o=vec4(1.); return; }
        vec3 p=viewPos(vUv,d);
        vec3 r1=viewPos(vUv+vec2(px.x,0.),rawDepth(vUv+vec2(px.x,0.)))-p, r2=p-viewPos(vUv-vec2(px.x,0.),rawDepth(vUv-vec2(px.x,0.)));
        vec3 u1=viewPos(vUv+vec2(0.,px.y),rawDepth(vUv+vec2(0.,px.y)))-p, u2=p-viewPos(vUv-vec2(0.,px.y),rawDepth(vUv-vec2(0.,px.y)));
        vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2, abs(u1.z)<abs(u2.z)?u1:u2));
        float rot=ign(gl_FragCoord.xy)*6.2831, occ=0.;
        float rad=radius*proj[1][1]*.5/-p.z;
        for(int i=0;i<SAMPLES;i++){
          float t=(float(i)+.5)/float(SAMPLES); float a=rot+float(i)*2.39996;
          vec2 q=vUv+vec2(cos(a)*px.x/px.y,sin(a))*rad*t*vec2(1.,1.);
          vec3 v=viewPos(q,rawDepth(q))-p; float l=dot(v,v);
          occ+=max(0.,dot(v,n)-.015)/(l+.02)*smoothstep(radius*radius*1.6,0.,l);
        }
        o=vec4(vec3(clamp(1.-occ*STRENGTH/float(SAMPLES),0.,1.)),1.);
      }`, { ...cam, proj: { value: new THREE.Matrix4() }, radius: { value: 0.55 } }, { defines: { SAMPLES: 12, STRENGTH: '1.15' } });
    this.blur = mat(DEPTH + /* glsl */`
      uniform sampler2D tMap; uniform vec2 dir;
      void main(){
        float z=viewPos(vUv,rawDepth(vUv)).z; vec4 s=vec4(0.); float w=0.;
        for(int i=-3;i<=3;i++){ vec2 q=vUv+dir*float(i); float zz=viewPos(q,rawDepth(q)).z;
          float k=exp(-float(i*i)*.16)*max(1e-3,1.-abs(zz-z)*1.4); s+=texture(tMap,q)*k; w+=k; }
        o=s/w;
      }`, { ...cam, tMap: { value: null }, dir: { value: new THREE.Vector2() } });
    this.fog = mat(DEPTH + NOISE + IGN + /* glsl */`
      uniform sampler2DShadow tShadow; uniform mat4 shadowMat; uniform vec3 camPos, fogColor, keyColor, keyDir; uniform float density,height,shafts,time;
      uniform vec3 pPos[5]; uniform vec3 pCol[5]; uniform float pDist[5];
      void main(){
        float d=rawDepth(vUv); vec3 wp=(invView*vec4(viewPos(vUv,d),1.)).xyz; vec3 ray=wp-camPos; float len=min(length(ray),46.); ray=normalize(ray);
        float t0=max(0.,4.); if(len<t0) t0=0.;
        float st=(len-t0)/float(STEPS), t=t0+st*ign(gl_FragCoord.xy);
        float mu=dot(ray,keyDir), g=.62, phase=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.25+.18;
        float T=1.; vec3 L=vec3(0.);
        for(int i=0;i<STEPS;i++){
          vec3 p=camPos+ray*t;
          float n=.45+1.1*vnoise3(p*vec3(.55,.9,.55)+vec3(time*.12,-time*.03,time*.05));
          float dens=density*exp(-max(p.y,0.)/height)*n;
          vec4 s=shadowMat*vec4(p,1.); float lit=1.;
          if(all(greaterThan(s.xyz,vec3(.002)))&&all(lessThan(s.xyz,vec3(.998)))) lit=texture(tShadow,vec3(s.xy,s.z-.002));
          vec3 S=fogColor+keyColor*lit*phase*shafts;
          for(int k=0;k<5;k++){ vec3 q=pPos[k]-p; float dd=dot(q,q); S+=pCol[k]*.035*smoothstep(pDist[k]*pDist[k],0.,dd)/(dd+.25); }
          float a=exp(-dens*st); L+=T*S*(1.-a); T*=a; t+=st;
        }
        o=vec4(L,T);
      }`, { ...cam, tShadow: { value: null }, shadowMat: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() }, fogColor: { value: new THREE.Color() }, keyColor: { value: new THREE.Color() },
      keyDir: { value: new THREE.Vector3() }, density: { value: 0.03 }, height: { value: 2 }, shafts: { value: 1 }, time: { value: 0 },
      pPos: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, -99, 0)) }, pCol: { value: Array.from({ length: 5 }, () => new THREE.Color(0)) }, pDist: { value: [1, 1, 1, 1, 1] } }, { defines: { STEPS: 20 } });
    this.merge = mat(DEPTH + /* glsl */`
      uniform sampler2D tMap,tAO,tFog;
      void main(){ vec4 c=texture(tMap,vUv); float ao=texture(tAO,vUv).r; vec4 f=texture(tFog,vUv);
        float lum=dot(c.rgb,vec3(.3,.6,.1)); ao=mix(ao,1.,smoothstep(.7,2.5,lum));
        c.rgb*=mix(vec3(ao),vec3(1.),c.rgb*(1.-ao)*.35);
        o=vec4(min(c.rgb*f.a+f.rgb,vec3(60.)),1.); }`, { ...cam, tMap: { value: null }, tAO: { value: null }, tFog: { value: null } });
    // lens blur: the fighters stay sharp, the far set and near framing pieces melt a little
    this.dof = mat(DEPTH + IGN + /* glsl */`
      uniform sampler2D tMap; uniform float focus,amount;
      float coc(vec2 uv){ float z=-viewPos(uv,rawDepth(uv)).z; return clamp(max((z-focus-1.6)/(z+2.)*1.7,(focus-2.4-z)/z*2.2),0.,1.); }
      void main(){ vec3 c=texture(tMap,vUv).rgb; float r=coc(vUv); if(r<.02){ o=vec4(c,1.); return; }
        float rot=ign(gl_FragCoord.xy)*6.2831, w=1.; vec3 s=c;
        for(int i=0;i<14;i++){ float t=sqrt((float(i)+.5)/14.), a=rot+float(i)*2.39996; vec2 q=vUv+vec2(cos(a)*px.x/px.y,sin(a))*t*r*amount; float k=smoothstep(0.,.25,coc(q)); vec3 v=texture(tMap,q).rgb; k*=1.+min(2.,dot(v,vec3(.3))); s+=v*k; w+=k; }
        o=vec4(s/w,1.); }`, { ...cam, tMap: { value: null }, focus: { value: 9 }, amount: { value: 0.005 } });
    this.down = mat(/* glsl */`uniform sampler2D tMap; uniform vec2 px; uniform float first;
      vec3 s(vec2 d){ vec3 c=texture(tMap,vUv+d*px).rgb; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=1./(1.+l*.25); c*=smoothstep(.75,1.7,l); } return c; }
      void main(){ vec3 c=s(vec2(0.))*.25+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625; o=vec4(c,1.); }`,
    { tMap: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mat(/* glsl */`uniform sampler2D tMap; uniform vec2 px; uniform float k;
      void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture(tMap,vUv+vec2(x,y)*px*1.2).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(c/16.*k,1.); }`,
    { tMap: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mat(IGN + NOISE + /* glsl */`
      uniform sampler2D tMap,tBloom; uniform vec2 px; uniform float bloom,exposure,contrast,saturation,time,flash,dark,aberr,heat; uniform vec3 lift,gain; uniform vec4 waves[4]; uniform vec3 flashColor;
      vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){
        vec2 uv=vUv, asp=vec2(px.y/px.x,1.), off=vec2(0.);
        for(int i=0;i<4;i++){ vec2 d=(uv-waves[i].xy)*asp; float r=length(d), w=waves[i].z; float ring=exp(-(r-w)*(r-w)*256.)*waves[i].w; off-=normalize(d+1e-5)/asp*ring*.05; }
        if(heat>0.) off+=(vec2(vnoise(uv*vec2(26.,34.)-vec2(0.,time*3.)),vnoise(uv*vec2(30.,26.)+vec2(7.,-time*3.4)))-.5)*.0035*heat*smoothstep(.95,.2,uv.y);
        uv+=off; vec2 cc=uv-.5; float ab=aberr*dot(cc,cc)+length(off)*.35;
        vec3 c=vec3(texture(tMap,uv+cc*ab).r,texture(tMap,uv).g,texture(tMap,uv-cc*ab).b);
        // light sharpening keeps fur and cloth crisp after upscaling
        vec3 nb=texture(tMap,uv+vec2(px.x,0.)).rgb+texture(tMap,uv-vec2(px.x,0.)).rgb+texture(tMap,uv+vec2(0.,px.y)).rgb+texture(tMap,uv-vec2(0.,px.y)).rgb;
        c=max(c+clamp((c-nb*.25)*.3,-.05,.08),0.);
        c+=texture(tBloom,uv).rgb*bloom;
        c*=exposure*(1.-dark*.72); c+=flashColor*flash;
        c=aces(c*gain+lift*.02);
        c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.299,.587,.114));
        c=mix(vec3(l),c,saturation); c=clamp((c-.5)*contrast+.5,0.,1.);
        float v=1.-dot(cc*vec2(1.05,1.15),cc*vec2(1.05,1.15))*1.05; c*=mix(.42,1.,clamp(v,0.,1.));
        c+=(ign(gl_FragCoord.xy+fract(time)*61.)-.5)*.022;
        o=vec4(c,1.);
      }`, { tMap: { value: null }, tBloom: { value: null }, px: { value: new THREE.Vector2() }, bloom: { value: 0.5 }, exposure: { value: 1 }, contrast: { value: 1.05 }, saturation: { value: 1.05 }, time: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Color(1, 1, 1) },
      dark: { value: 0 }, aberr: { value: 0.012 }, heat: { value: 0 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, waves: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
  }
  setQuality(q) {
    this.q = { low: { samples: 0, ao: 0, fog: 10, fogDiv: 4 }, medium: { samples: 2, ao: 8, fog: 14, fogDiv: 3 }, high: { samples: 4, ao: 12, fog: 22, fogDiv: 2, dof: true } }[q];
    if (this.fog) { this.fog.defines.STEPS = this.q.fog; this.fog.needsUpdate = true; if (this.q.ao) { this.ao.defines.SAMPLES = this.q.ao; this.ao.needsUpdate = true; } }
    if (this.w) this.setSize(this.w, this.h);
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.disposeTargets();
    const rt = (ww, hh, o) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(ww)), Math.max(1, Math.round(hh)), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o));
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = rt(w, h, { depthBuffer: true, depthTexture: depth, samples: this.q.samples });
    this.lit = rt(w, h); this.lens = this.q.dof ? rt(w, h) : null;
    this.aoA = rt(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.aoB = this.aoA.clone();
    this.fogA = rt(w / this.q.fogDiv, h / this.q.fogDiv); this.fogB = this.fogA.clone();
    this.mips = [];
    for (let i = 0, a = w / 2, b = h / 2; i < 6 && b > 6; i++, a /= 2, b /= 2) this.mips.push(rt(a, b));
  }
  disposeTargets() { for (const t of [this.main, this.lit, this.lens, this.aoA, this.aoB, this.fogA, this.fogB, ...(this.mips || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  // Everything after the scene itself was drawn into this.main.
  render(camera, light) {
    const { r, w, h } = this;
    const auto = r.autoClear; r.autoClear = false;
    const cu = this.camU;
    cu.tDepth.value = this.main.depthTexture; cu.invProj.value.copy(camera.projectionMatrixInverse); cu.invView.value.copy(camera.matrixWorld);
    if (this.q.ao) {
      cu.px.value.set(1 / w, 1 / h);
      this.ao.uniforms.proj.value.copy(camera.projectionMatrix); this.pass(this.ao, this.aoA);
      this.blur.uniforms.tMap.value = this.aoA.texture; this.blur.uniforms.dir.value.set(2 / w, 0); this.pass(this.blur, this.aoB);
      this.blur.uniforms.tMap.value = this.aoB.texture; this.blur.uniforms.dir.value.set(0, 2 / h); this.pass(this.blur, this.aoA);
    }
    const f = this.fog.uniforms, sh = light.shadow;
    f.tShadow.value = sh.map ? sh.map.depthTexture : null; f.shadowMat.value.copy(sh.matrix); f.camPos.value.copy(camera.position);
    this.pass(this.fog, this.fogA);
    const fd = this.q.fogDiv;
    this.blur.uniforms.tMap.value = this.fogA.texture; this.blur.uniforms.dir.value.set(fd / w, 0); this.pass(this.blur, this.fogB);
    this.blur.uniforms.tMap.value = this.fogB.texture; this.blur.uniforms.dir.value.set(0, fd / h); this.pass(this.blur, this.fogA);
    const m = this.merge.uniforms;
    m.tMap.value = this.main.texture; m.tAO.value = this.q.ao ? this.aoA.texture : this.white; m.tFog.value = this.fogA.texture; this.pass(this.merge, this.lit);
    let src = this.lit; const pic = this.lens || this.lit;
    if (this.lens) { cu.px.value.set(1 / w, 1 / h); this.dof.uniforms.tMap.value = this.lit.texture; this.dof.uniforms.focus.value = this.focus || 9; this.dof.uniforms.amount.value = 0.0042 + 0.02 / (this.focus || 9) ** 1.2; this.pass(this.dof, this.lens); src = this.lens; }
    this.mips.forEach((t, i) => { const u = this.down.uniforms; u.tMap.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.down, t); src = t; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms, a = this.mips[i]; u.tMap.value = a.texture; u.px.value.set(1 / a.width, 1 / a.height); u.k.value = 0.85; this.pass(this.up, this.mips[i - 1]); }
    const u = this.final.uniforms; u.tMap.value = pic.texture; u.tBloom.value = this.mips[0].texture; u.px.value.set(1 / w, 1 / h);
    if (!this.hold) this.pass(this.final, null); // hold: warm-up frames are not shown
    r.autoClear = auto;
  }
}
