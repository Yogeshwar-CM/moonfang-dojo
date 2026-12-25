// The fight floor: real-time planar reflections, procedural puddles, rain rings, cracks, or shallow water with caustics.
import * as THREE from 'three';
import { NOISE } from './noise.js';

export function makeFloor(spec, maps, reflection, quality) {
  const uniforms = {
    tReflect: { value: reflection.texture }, reflMat: { value: reflection.matrix }, time: { value: 0 }, wet: { value: spec.wet || 0 }, puddles: { value: spec.puddles || 0 },
    reflectK: { value: quality === 'low' ? 0 : spec.reflect == null ? 0.6 : spec.reflect }, rain: { value: spec.rain ? 1 : 0 },
    ripples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) }, cracks: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -99, 0)) },
    waterCol: { value: new THREE.Color(spec.waterColor || 0x0a2a30) }, causticCol: { value: new THREE.Color(spec.causticColor || 0xbfe8ff) }, keyDirW: { value: new THREE.Vector3(0, 1, 0) }
  };
  const m = new THREE.MeshStandardMaterial({
    map: maps.albedo, normalMap: maps.normal, roughnessMap: maps.arm, aoMap: maps.arm, metalnessMap: spec.metal ? maps.arm : null,
    metalness: spec.metal ? 1 : 0, roughness: 1, color: spec.tint == null ? 0xffffff : spec.tint, normalScale: new THREE.Vector2(1.1, 1.1), envMapIntensity: 0.55
  });
  const water = spec.kind === 'water';
  m.defines = Object.assign(m.defines || {}, water ? { WATER: 1 } : {});
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D tReflect; uniform mat4 reflMat; uniform float time,wet,puddles,reflectK,rain; uniform vec4 ripples[8]; uniform vec4 cracks[5]; uniform vec3 waterCol,causticCol,keyDirW;
      ${NOISE}
      vec2 rainRings(vec2 p){ vec2 g=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(2.6+float(k)*1.7)+float(k)*17.3; vec2 id=floor(q),f=fract(q)-.5; float n=h21(id); float t=fract(time*(.9+n*.5)+n*7.); vec2 c=(h22(id+floor(time*(.9+n*.5)+n*7.))-.5)*.5;
          vec2 d=f-c; float r=length(d); float w=sin((r-t*.45)*70.)*exp(-pow((r-t*.45)*18.,2.))*(1.-t)*step(.35,n); g+=d/(r+1e-3)*w; } return g; }
      vec2 waves(vec2 p){ vec2 g=vec2(0.); for(int i=0;i<8;i++){ vec4 r=ripples[i]; float a=time-r.z; if(a<0.||a>2.6) continue; vec2 d=p-r.xy; float l=length(d), f=l-a*1.5; g+=d/(l+1e-3)*sin(f*20.)*exp(-f*f*14.)*exp(-a*1.5)*r.w; } return g; }
      float caustic(vec2 p){ mat2 m=mat2(1.6,1.2,-1.2,1.6)*.62; float c=1.; vec2 q=p*1.7; for(int i=0;i<3;i++){ q=m*q+vec2(time*.11,-time*.09); vec2 w=q+vec2(sin(q.y*1.9+time*.7),cos(q.x*1.7-time*.6)); c=min(c,abs(vnoise(w)*2.-1.)); } return pow(1.-c,7.); }
      vec2 gWave; float gPuddle; vec2 gFlat;`)
      .replace('#include <map_fragment>', `
        gWave=waves(vWp.xz); gPuddle=0.;
        #ifdef WATER
          vec2 sw=vec2(vnoise(vWp.xz*1.3+time*.22)-vnoise(vWp.xz*1.3+vec2(.12,0.)+time*.22), vnoise(vWp.xz*1.3+time*.22)-vnoise(vWp.xz*1.3+vec2(0.,.12)+time*.22));
          vec2 sw2=vec2(vnoise(vWp.xz*4.1-time*.35)-vnoise(vWp.xz*4.1+vec2(.2,0.)-time*.35), vnoise(vWp.xz*4.1-time*.35)-vnoise(vWp.xz*4.1+vec2(0.,.2)-time*.35));
          gWave=gWave*.5+sw*.55+sw2*.16; gPuddle=1.;
          vec4 sampledDiffuseColor=texture2D(map,vMapUv+gWave*.05); diffuseColor*=sampledDiffuseColor;
          diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.62,.8,.82),waterCol,.35+.25*vnoise(vWp.xz*.35));
        #else
          float macro=fbm(vWp.xz*.33+3.7);
          float th=.86-.42*puddles; gPuddle=smoothstep(th,th+.07,macro+.18*vnoise(vWp.xz*2.3));
          if(rain>.5) gWave=gWave*.6+rainRings(vWp.xz)*.55; else gWave*=.6;
          vec4 sampledDiffuseColor=texture2D(map,vMapUv); diffuseColor*=sampledDiffuseColor;
          diffuseColor.rgb*=.78+.5*fbm(vWp.xz*1.1);
          for(int i=0;i<5;i++){ vec4 c=cracks[i]; float a=time-c.z; if(a>6.) continue; vec2 d=(vWp.xz-c.xy); float l=length(d), an=atan(d.y,d.x); float cell=abs(fract(an*1.43+vnoise(vec2(an*2.,l*3.+c.x))*.55)-.5);
            float line=smoothstep(.05+.0*l,.0,cell*l*.9)*smoothstep(c.w,c.w*.35,l); float pit=smoothstep(c.w*.42,0.,l)*vnoise(d*14.); diffuseColor.rgb*=1.-(.85*line+.5*pit)*smoothstep(6.,4.,a); }
          diffuseColor.rgb*=mix(1.,.52,wet*.55+gPuddle*.45);
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor=roughness*texture2D(roughnessMap,vRoughnessMapUv).g;
        roughnessFactor=mix(roughnessFactor,roughnessFactor*.45+.06,wet); roughnessFactor=mix(roughnessFactor,.05,gPuddle);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 nFlat=normalize((viewMatrix*vec4(normalize(vec3(-gWave.x,1.,-gWave.y)),0.)).xyz);
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,nFlat,gPuddle*.97));
        vec3 nWorld=normalize((vec4(normal,0.)*viewMatrix).xyz);`)
      .replace('#include <opaque_fragment>', `
        vec4 rc=reflMat*vec4(vWp,1.); vec2 ruv=rc.xy/rc.w; ruv+=nWorld.xz*vec2(.09,.16);
        float lod=roughnessFactor*5.5; vec3 refl=textureLod(tReflect,ruv,lod).rgb;
        float cosV=saturate(dot(normalize(vViewPosition),normal)); float fr=.04+.96*pow(1.-cosV,5.);
        float k=reflectK*fr*(1.-roughnessFactor*roughnessFactor)*(1.-smoothstep(.55,.95,roughnessFactor));
        outgoingLight=outgoingLight*(1.-k)+refl*k*mix(vec3(1.),diffuseColor.rgb*2.,metalnessFactor*.6);
        #ifdef WATER
          float sh=1.; 
          #if NUM_DIR_LIGHT_SHADOWS > 0
            sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
          #endif
          outgoingLight+=causticCol*caustic(vWp.xz+gWave*.8)*.42*(.25+.75*sh)*(1.-k);
        #endif
        #include <opaque_fragment>`);
  };
  const g = new THREE.PlaneGeometry(44, 26); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.z = -7; mesh.receiveShadow = true;
  let ri = 0, ci = 0;
  return {
    mesh, uniforms, water,
    ripple(x, z, t, power) { uniforms.ripples.value[ri++ % 8].set(x, z, t, power); },
    crack(x, z, t, size) { uniforms.cracks.value[ci++ % 5].set(x, z, t, size); },
    clear() { for (const r of uniforms.ripples.value) r.z = -99; for (const r of uniforms.cracks.value) r.z = -99; }
  };
}
