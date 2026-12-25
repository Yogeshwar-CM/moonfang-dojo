// Turns the fight simulation into poses: captured motion re-timed to the engine's hit frames, inertial blending,
// lunges that reach the opponent, body lean, hit recoil, floor contact and springy tails, sashes and ribbons.
import * as THREE from 'three';
import { V, Q, UP } from './fighter.js';
import { moveName, FALLBACK, LIMB } from './moves.js';

export class Clips {
  constructor(buf) {
    const hl = new DataView(buf).getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    const nb = this.head.bones.length, base = 4 + hl; this.c = {};
    for (const [k, c] of Object.entries(this.head.clips)) { const q = new Int16Array(buf, base + c.o, c.n * nb * 4), h = new Int16Array(buf, base + c.o + c.n * nb * 8, c.n * 3), hf = new Float32Array(h.length); for (let i = 0; i < h.length; i++) hf[i] = h[i] / 10000; this.c[k] = { name: k, n: c.n, loop: c.loop, s: c.s, hit: c.h, e: c.e, limb: c.l || null, q, h: hf }; }
    this.any = Object.keys(this.c)[0];
  }
  resolve(name) { let g = 0; while (!this.c[name] && FALLBACK[name] && g++ < 6) name = FALLBACK[name]; return this.c[name] ? name : this.any; }
  get(name) { return this.c[name]; }
}
export async function loadClips(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return new Clips(await r.arrayBuffer()); }

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);
const q1 = new Q(), q2 = new Q(), q3 = new Q(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), AX = new V(1, 0, 0), AZ = new V(0, 0, 1);
const PPM = 125; // engine units per metre

export class Animator {
  constructor(body, def) {
    this.b = body; this.def = def; this.id = def.id; const n = body.bones.length;
    this.pose = body.bones.map(() => new Q()); this.R = body.bones.map(() => new Q()); this.P = body.bones.map(() => new V()); this.out = body.bones.map(() => new Q()); this.last = body.bones.map(() => new Q());
    this.off = body.bones.map(() => new Q()); this.hip = new V(); this.hipOut = new V(); this.hipOff = new V();
    this.key = ''; this.bt = 1; this.bl = 1; this.lunge = 0; this.recoil = 0; this.recoilV = 0; this.recoilSide = 0; this.leanV = 0; this.walkF = 0; this.rootX = null; this.groundY = 0; this.lift = 0;
    this.yaw = new Q().setFromAxisAngle(UP, Math.PI / 2);
    this.tips = body.bones.map((_, i) => (body.driven.has(i) ? null : { p: new V(), v: new V(), on: false }));
    this.len = body.bones.map((_, i) => body.tip[i].distanceTo(body.rest[i])); this.dir = body.bones.map((_, i) => body.tip[i].clone().sub(body.rest[i]).normalize());
    this.parent = body.h.bones.map((b) => b.p); this.idx = body.index; this.hitKind = 'hitHead'; this.fist = 1; this.dirty = true;
  }
  name(k) { return this.b.clips.resolve(moveName(this.id, k)); }
  hit(e) { this.hitKind = e.y > -75 ? 'hitLow' : e.y > -132 ? 'hitBody' : e.heavy ? 'hitHeavy' : 'hitHead'; this.recoilV += e.heavy ? 0.34 : 0.2; this.recoilSide = (this.recoilSide || 1) > 0 ? -1 : 1; }
  // -> {clip, frame, key, blend, mode, fist}
  choose(f, t, m, o) {
    const C = this.b.clips, D = (k, frame, blend, mode, extra) => Object.assign({ clip: this.name(k), frame, key: k, blend: blend || 7, mode: mode || 'feet' }, extra);
    const nat = t * 0.5;
    switch (f.state) {
      case 'intro': { const c = C.get(this.name('intro')); return D('intro', Math.min(c.n - 1, nat * Math.max(1, c.n / 46)), 8); }
      case 'walk': return D('walk', nat, 7, 'feet', { clip: this.name('idle'), step: f.walk / PPM }); // legs are placed by stride() so the feet never skate
      case 'dash': { const c = C.get(this.name('dash')); return D('dash', lerp(c.s, c.e, clamp(t / 15, 0, 1)), 4); }
      case 'backdash': { const c = C.get(this.name('backdash')); return D('backdash', lerp(c.s, c.e, clamp(t / 18, 0, 1)), 4); }
      case 'crouch': return D('crouch', nat, 7);
      case 'prejump': return D('crouch', 0, 4);
      case 'jump': { const flip = f.jumpDir * f.facing > 0 && Math.abs(f.vx) > 1; const c = C.get(this.name(flip ? 'flip' : 'jump')); const p = clamp((f.vy + this.def.jump) / (this.def.jump * 2.1), 0, 1); return D(flip ? 'flip' : 'jump', lerp(c.s, c.e, 0.12 + p * 0.76), 6, 'air'); }
      case 'land': return D('crouch', 0, 4, 'feet', { sink: 1 - t / 8 });
      case 'block': return D(f.input.down ? 'blockLow' : 'block', nat, 4);
      case 'blockstun': return D(f.blockLow ? 'blockLow' : 'block', nat, 3);
      case 'hit': { const c = C.get(this.name(this.hitKind)); const total = Math.max(14, this.stun0 || 20); return D(this.hitKind, lerp(c.s, c.e, 1 - Math.pow(1 - clamp(t / total, 0, 1), 1.5)), 3, 'feet', f.blockLow ? { sink: 0.6 } : null); }
      case 'airhit': { const c = C.get(this.name('fall')); let p = clamp((f.vy + 12) / 24, 0, 1); if (this.key === 'fall' && f.t >= (this.lastT || 0)) p = Math.max(p, this.fallP || 0); this.fallP = p; /* a bounce keeps the body flat */ return D('fall', lerp(c.s, c.hit, 0.1 + 0.88 * p), 4, 'body'); }
      case 'down': if (t > 14 && f.hp > 0) { const c = C.get(this.name('getup')); return D('getup', lerp(c.s, c.e, smooth(clamp((t - 14) / 40, 0, 1))), 6, 'body'); } return D('lying', nat, 7, 'body');
      case 'getup': { const c = C.get(this.name('getup')); return D('getup', lerp(c.s, c.e, smooth(clamp((t + 20) / 40, 0, 1))), 6, 'body'); }
      case 'thrown': { const c = C.get(this.name('thrown')); return D('thrown', c.loop ? nat * 1.4 : (nat * 1.4) % c.n, 5, 'air'); }
      case 'throw': { const c = C.get(this.name('throw')); const fr = t < 5 ? lerp(c.s, lerp(c.s, c.hit, 0.45), t / 5) : t < 24 ? lerp(lerp(c.s, c.hit, 0.45), c.hit, smooth((t - 5) / 19)) : lerp(c.hit, c.e, clamp((t - 24) / 18, 0, 1)); return D('throw', fr, 4, 'feet', { fist: 0.5 }); }
      case 'win': { const nat = this.poseT * 0.5, c = C.get(this.name('win')); return D('win', c.loop ? nat : Math.min(c.e, nat), 12, c.name === 'win_flip' ? 'free' : 'feet'); }
      case 'lose': { const nat = this.poseT * 0.5, c = C.get(this.name('lose')); return D('lose', c.loop ? nat : Math.min(c.e, nat), 14); }
      case 'attack': {
        const mv = f.move, k = mv.type || mv.key, c = C.get(this.name(k)), S = mv.startup, A = mv.active, Rc = mv.recovery;
        let fr;
        if (mv.type === 'rushSuper') fr = t < S ? lerp(0, c.s, t / S) : lerp(c.s, c.e, clamp((t - S) / (A + 8), 0, 1));
        else if (mv.type === 'rising') fr = t < S ? lerp(c.s, lerp(c.s, c.hit, 0.5), t / S) : lerp(lerp(c.s, c.hit, 0.5), c.e, clamp((t - S) / (A + Rc), 0, 1));
        else if (mv.type === 'leap') fr = t < S ? lerp(c.s, lerp(c.s, c.hit, 0.35), t / S) : lerp(lerp(c.s, c.hit, 0.35), c.hit, clamp((f.vy + 17) / 34, 0, 1));
        else if (mv.air) fr = t < S ? lerp(c.s, c.hit, smooth(t / S)) : lerp(c.hit, lerp(c.hit, c.e, 0.35), clamp((t - S) / 26, 0, 1));
        else if (mv.type === 'rush' || mv.type === 'slide') fr = t < S ? lerp(c.s, c.hit, smooth(t / S)) : t < S + A ? c.hit + (t - S) * (mv.type === 'rush' ? 0.35 : 0.08) : lerp(c.hit + A * 0.2, c.e, clamp((t - S - A) / Rc, 0, 1));
        else {
          const u = clamp(t / S, 0, 1); fr = t <= S ? lerp(c.s, c.hit, u < 0.45 ? u * 0.8 : 0.36 + (u - 0.45) / 0.55 * 0.64)
            : t < S + A ? c.hit + (t - S) / A * Math.min(2.2, (c.e - c.hit) * 0.18) : lerp(c.hit + Math.min(2.2, (c.e - c.hit) * 0.18), c.e, smooth(clamp((t - S - A) / Rc, 0, 1)));
        }
        const w = t < S ? smooth(clamp(t / S, 0, 1)) : t < S + A ? 1 : 1 - smooth(clamp((t - S - A) / Rc, 0, 1));
        const open = k === 'projectile' || k === 'beamSuper' || k === 'reach' || k === 'slide';
        return D(k, fr, S < 6 ? 2.5 : 4, mv.air || f.y < 0 ? 'air' : 'feet', { reachW: mv.box && mv.type !== 'rising' && mv.type !== 'leap' && mv.type !== 'reach' ? w : 0, x2: mv.box ? mv.box[2] * this.def.scale : 0, strike: LIMB[this.name(k)], fist: open ? 0.15 : 1, hold: w });
      }
    }
    return D('idle', nat, 8);
  }
  update(f, m, o, alpha, dt, time) {
    const b = this.b, nb = b.bones.length, frozen = m.hitstop > 0 || (m.freeze > 0);
    if (f.state === 'hit' && this.prevState !== 'hit') this.stun0 = f.stun; if (f.state === 'hit' && f.t === 0) this.stun0 = f.stun; this.prevState = f.state;
    // victory and defeat poses keep playing after the simulation has stopped
    if (f.state === 'win' || f.state === 'lose') this.poseT = Math.max(f.t + alpha, (this.poseT || 0) + dt * 60); else this.poseT = 0;
    const t = f.t + (frozen ? 0 : alpha), d = this.choose(f, t, m, o), fresh = d.key !== this.key || (d.key.startsWith('hit') && f.t < (this.lastT || 0)) || (f.state === 'attack' && f.t < (this.lastT || 0) - 1);
    this.lastT = f.t; this.d = d;
    b.sample(d.clip, d.frame, this.pose, this.hip);
    // charging across the arena: the legs run while the upper body holds the strike
    if (f.state === 'attack' && f.move.type === 'rush' && t >= f.move.startup * 0.7) {
      const k = clamp((t - f.move.startup * 0.7) / 4, 0, 1) * (1 - clamp((t - f.move.startup - f.move.active) / 8, 0, 1)); this.run = (this.run || 0) + (frozen ? 0 : dt * 17.5);
      for (const [s, ph] of [['L', 0], ['R', Math.PI]]) {
        const a = this.run + ph, th = 0.38 + 1.0 * Math.sin(a), kn = 0.3 + 1.25 * Math.max(0, Math.cos(a)), an = kn - th + 0.12 + 0.35 * Math.max(0, -Math.cos(a) - Math.sin(a) * 0.6);
        this.pose[this.idx['Leg' + s]].slerp(q1.setFromAxisAngle(AX, -th), k); this.pose[this.idx['Shin' + s]].slerp(q1.setFromAxisAngle(AX, kn - th), k); this.pose[this.idx['Foot' + s]].slerp(q1.setFromAxisAngle(AX, an), k); this.pose[this.idx['Toe' + s]].slerp(q1.setFromAxisAngle(AX, an), k);
      }
    }
    // hands
    const fist = d.fist == null ? 0.92 : d.fist, hs = b.look.grip || {};
    for (const s of ['L', 'R']) { const sg = s === 'L' ? -1 : 1, c = Math.max(fist, hs[s] ? 1 : 0), H = this.pose[this.idx['Hand' + s]]; const f1 = this.pose[this.idx['Fin1' + s]], f2 = this.pose[this.idx['Fin2' + s]], th = this.pose[this.idx['Thumb' + s]];
      f1.copy(H).multiply(q1.setFromAxisAngle(AZ, sg * (0.18 + 1.32 * c))); f2.copy(f1).multiply(q1.setFromAxisAngle(AZ, sg * (0.15 + 1.5 * c))); th.copy(H).multiply(q1.setFromAxisAngle(UP, -sg * 0.75 * c)).multiply(q1.setFromAxisAngle(AZ, sg * 1.05 * c)); }
    if (fresh || this.dirty) {
      if (this.dirty) { for (let i = 0; i < nb; i++) this.off[i].identity(); this.hipOff.set(0, 0, 0); this.bt = this.bl = 1; }
      else { for (const i of b.map) this.off[i].copy(this.last[i]).multiply(q1.copy(this.pose[i]).invert()); this.hipOff.copy(this.hipLast).sub(this.hip); this.bt = 0; this.bl = d.blend; }
      this.key = d.key; this.dirty = false;
    } else if (!frozen) this.bt = Math.min(this.bl, this.bt + dt * 60);
    const w = 1 - smooth(clamp(this.bt / this.bl, 0, 1));
    for (const i of b.map) { const p = this.pose[i]; if (w > 0) { q1.identity().slerp(this.off[i].w < 0 ? q2.set(-this.off[i].x, -this.off[i].y, -this.off[i].z, -this.off[i].w) : this.off[i], w); p.premultiply(q1); } this.last[i].copy(p); }
    this.hipOut.copy(this.hip).addScaledVector(this.hipOff, w); (this.hipLast || (this.hipLast = new V())).copy(this.hipOut);
    // recoil and lean, as extra bend along the spine
    this.recoilV += (-this.recoil * 260 - this.recoilV * 20) * dt; this.recoil += this.recoilV * dt * 14; this.recoil = clamp(this.recoil, -0.5, 0.5);
    const lean = clamp(f.vx * f.facing * 0.012, -0.1, 0.17) * (f.state === 'walk' || f.state === 'dash' || f.state === 'backdash' ? 1 : f.state === 'attack' && f.move.type === 'rush' ? 1.6 : 0); this.leanV += (lean - this.leanV) * Math.min(1, dt * 12);
    // clip space (faces +z) -> game space (faces +x)
    const bend = this.leanV - this.recoil * 0.55, twist = this.recoil * 0.4 * this.recoilSide;
    // three-quarter view: turn the body a little towards the camera, less while striking
    const turn = d.key === 'win' || d.key === 'intro' || d.key === 'lose' ? 0.75 : d.hold ? 0.38 * (1 - d.hold * 0.65) : /hit|fall|lying|getup|thrown/.test(d.key) ? 0.12 : 0.4; this.turn = this.turn == null ? turn : this.turn + (turn - this.turn) * Math.min(1, dt * 14); this.yaw.setFromAxisAngle(UP, Math.PI / 2 - this.turn);
    for (let i = 0; i < nb; i++) if (b.driven.has(i)) this.R[i].copy(this.yaw).multiply(this.pose[i]);
    const sp = ['Spine1', 'Spine2', 'Chest', 'Neck', 'Head'];
    if (Math.abs(bend) + Math.abs(twist) > 1e-4) for (let i = 0; i < nb; i++) if (b.driven.has(i)) { const n = b.h.bones[i].n; let k = n === 'Spine1' ? 0.25 : n === 'Spine2' ? 0.55 : /^(Leg|Shin|Foot|Toe|Hips)/.test(n) ? 0 : n === 'Head' ? 1.35 : 1; if (k) this.R[i].premultiply(q1.setFromAxisAngle(AZ, -bend * k)).premultiply(q1.setFromAxisAngle(UP, twist * k)); }
    // look at the opponent
    if (o && !/fall|lying|getup|thrown|flip|win|lose|ko|intro|spin/.test(d.key + d.clip)) { const h = this.R[this.idx.Head]; v1.set(0, 0, 1).applyQuaternion(h); v2.set(1, clamp((f.y - o.y) / PPM * 0.35, -0.5, 0.5), 0.12).normalize(); q1.setFromUnitVectors(v1, v2); const a = 2 * Math.acos(clamp(Math.abs(q1.w), 0, 1)); q2.identity().slerp(q1, a > 1.4 ? 0.25 : 0.55); h.premultiply(q2); this.R[this.idx.Neck].premultiply(q3.identity().slerp(q2, 0.4)); }
    // hips
    const H = b.hipH, hip = this.P[0], air = d.mode === 'air';
    const fwd = clamp(this.hipOut.z, -0.45, 0.6) * H, side = clamp(this.hipOut.x, -0.2, 0.2) * H * 0.5;
    hip.set(fwd, H * (1 + clamp(this.hipOut.y, -1, 0.05)), -side);
    if (air) hip.y = H * (1 + clamp(this.hipOut.y, -0.3, 0.02));
    if (d.mode === 'free') hip.y = H * (1 + clamp(this.hipOut.y, -1, 0.8));
    this.solve(1);
    this.stride(d, dt);
    // floor contact
    let low = 9; const feet = d.mode === 'feet';
    if (!air) { for (let i = 0; i < nb; i++) { if (!b.driven.has(i)) continue; const n = b.h.bones[i].n; const foot = n.startsWith('Toe') || n.startsWith('Foot'); if (feet && !foot) continue; v1.copy(this.dir[i]).multiplyScalar(this.len[i]).applyQuaternion(q1.copy(this.R[i]).multiply(b.align[i])).add(this.P[i]); const rad = n.startsWith('Toe') ? 0.025 : n.startsWith('Foot') ? 0.03 : /Hips|Spine|Chest|Head/.test(n) ? 0.13 * (this.def.bulk || 1) : /Neck/.test(n) ? 0.09 : 0.055; low = Math.min(low, v1.y - rad, this.P[i].y - (n.startsWith('Foot') ? 0.07 : rad)); } }
    let want = air ? 0 : d.mode === 'free' ? Math.max(0, -low) : -low; if (f.state === 'airhit') want = clamp(-low, -0.9, 0.6) * smooth(clamp(1 + f.y / 90, 0, 1)); if (d.sink) want -= 0;
    this.groundY += (want - this.groundY) * (fresh || Math.abs(want - this.groundY) > 0.5 ? (this.first ? 0.55 : 1) : Math.min(1, dt * 30)); this.first = true;
    if (!air) this.groundY = Math.max(this.groundY, -low); 
    let dy = this.groundY, dx = 0;
    // reach: slide the body forward so the strike lands on the opponent
    let lungeT = 0;
    if (d.reachW && d.strike && o) { const L = this.P[this.idx[d.strike]], ti = this.idx[d.strike]; v1.copy(this.dir[ti]).multiplyScalar(this.len[ti]).applyQuaternion(q1.copy(this.R[ti]).multiply(b.align[ti])).add(L); const reach = Math.max(v1.x, L.x) + (b.look.weaponReach && /Hand/.test(d.strike) ? b.look.weaponReach : 0); const gap = Math.abs(o.x - f.x) / PPM - 0.2 * (o.def.bulk || 1); const wantR = Math.min(d.x2 / PPM, gap); this.reachWant = clamp(wantR - reach, -0.25, 0.5); lungeT = this.reachWant * d.reachW; }
    this.lunge += (lungeT - this.lunge) * Math.min(1, dt * 26); dx = this.lunge;
    for (let i = 0; i < nb; i++) if (b.driven.has(i)) { this.P[i].x += dx; this.P[i].y += dy; }
    // place in the arena
    const X = lerp(f.px, f.x, frozen ? 1 : alpha) / PPM, Y = -lerp(f.py, f.y, frozen ? 1 : alpha) / PPM, jit = m.hitstop > 0 && (f.state === 'hit' || f.state === 'airhit' || f.state === 'blockstun') ? Math.sin(time * 140) * 0.022 : 0;
    const face = f.facing; let mx = 0, my = 0; if (this.rootX != null) { mx = clamp((X - this.rootX) * face, -0.3, 0.3); my = clamp(Y - this.rootY, -0.3, 0.3); } if (this.face !== face) { mx = 0; for (const s of this.tips) if (s) s.on = false; }
    this.rootX = X; this.rootY = Y; this.face = face;
    b.root.position.set(X + jit, Y, 0); b.root.scale.set(face, 1, 1);
    this.chains(dt, mx, my, time, f);
    // write bones
    for (let i = 0; i < nb; i++) { const bone = b.bones[i], p = this.parent[i]; q1.copy(this.R[i]).multiply(b.align[i]); this.out[i].copy(q1); if (p < 0) { bone.position.copy(this.P[i]); bone.quaternion.copy(q1); } else bone.quaternion.copy(q2.copy(this.out[p]).invert()).multiply(q1); }
    b.inner.updateMatrixWorld(true);
  }
  // Fighting shuffle: the lead foot steps, the rear foot follows, and a planted foot stays exactly where it is on the floor.
  stride(d, dt) {
    if (d.step != null) this.stepP = d.step;
    this.wk = (this.wk || 0) + ((d.step != null ? 1 : 0) - (this.wk || 0)) * Math.min(1, dt * 15); if (this.wk < 0.02 || d.mode !== 'feet') return;
    const D = 1.02 * this.b.hipH, W = 0.4, e = D * (1 - W) / 2, ph = this.stepP / D;
    for (const [s, st] of [['L', 0], ['R', 0.5]]) {
      let u = ph + st; u -= Math.floor(u); const k = u / W, x = u < W ? lerp(-e, e, smooth(k)) : lerp(e, -e, (u - W) / (1 - W)), y = u < W ? Math.sin(Math.PI * k) * 0.085 : 0;
      const f = this.idx['Foot' + s]; this.leg(s, v4.copy(this.P[f]).add(v5.set(x * this.wk, y * this.wk, 0)));
    }
  }
  // two bone reach: put an ankle on a point, the knee keeps bending the way it already does
  leg(s, T) {
    const a = this.idx['Leg' + s], b = this.idx['Shin' + s], c = this.idx['Foot' + s], t = this.idx['Toe' + s], A = this.P[a], B = this.P[b], C = this.P[c], l1 = A.distanceTo(B), l2 = B.distanceTo(C);
    const dir = v1.copy(T).sub(A); let n = dir.length(); const m = clamp(n, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995); dir.multiplyScalar(1 / n); T.copy(A).addScaledVector(dir, m); n = m;
    const p = (l1 * l1 - l2 * l2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, l1 * l1 - p * p)), pole = v2.copy(B).sub(A); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-5) pole.set(1, 0, 0); pole.normalize();
    const K = v3.copy(A).addScaledVector(dir, p).addScaledVector(pole, h), o = this.kv || (this.kv = [new V(), new V()]);
    o[0].copy(B).sub(A).normalize(); o[1].copy(K).sub(A).normalize(); this.R[a].premultiply(q1.setFromUnitVectors(o[0], o[1]));
    o[0].copy(C).sub(B).normalize(); o[1].copy(T).sub(K).normalize(); this.R[b].premultiply(q1.setFromUnitVectors(o[0], o[1]));
    B.copy(K); if (t != null) this.P[t].sub(C).add(T); C.copy(T);
  }
  // forward kinematics for driven bones: P from R
  solve() { const b = this.b; for (let i = 1; i < b.bones.length; i++) { const p = this.parent[i]; if (!b.driven.has(i)) continue; v1.copy(b.rest[i]).sub(b.rest[p]).applyQuaternion(q1.copy(this.R[p]).multiply(b.align[p])); this.P[i].copy(this.P[p]).add(v1); } }
  chains(dt, mx, my, time, f) {
    const b = this.b, st = Math.min(dt, 1 / 30), hu = v5.set(0, 1, 0).applyQuaternion(this.R[0]), flat = clamp((0.75 - hu.y) / 0.6, 0, 1); // lying down: the tail rests along the legs, not through the body
    for (let i = 0; i < b.bones.length; i++) {
      const s = this.tips[i]; if (!s) continue; const p = this.parent[i], pq = q3.copy(this.R[p]).multiply(b.align[p]);
      this.P[i].copy(b.rest[i]).sub(b.rest[p]).applyQuaternion(pq).add(this.P[p]);
      const n = b.h.bones[i].n, tail = n.startsWith('Tail'), L = this.len[i];
      v1.copy(this.dir[i]).applyQuaternion(pq); if (tail) { v1.y += (b.look.tailLift == null ? 0.25 : b.look.tailLift) + 0.06 * Math.sin(time * 2.2 + i); v1.z += 0.22 * Math.sin(time * 1.9 + i * 0.7); v1.normalize(); if (flat > 0) { v1.lerp(v4.set(-hu.x, -0.1, 0.35 + 0.25 * Math.sin(i)), flat).normalize(); } }
      v2.copy(v1).multiplyScalar(L).add(this.P[i]); // where it wants to be
      if (!s.on) { s.p.copy(v2); s.v.set(0, 0, 0); s.on = true; }
      s.p.x -= mx * 0.75; s.p.y -= my * 0.75;
      const k = tail ? 95 : n.startsWith('Rib') ? 26 : 34, c = tail ? 9 : 5.5, g = tail ? 0 : n.startsWith('Rib') ? 2.6 : 7.5;
      v3.copy(v2).sub(s.p).multiplyScalar(k).addScaledVector(s.v, -c); v3.y -= g; if (!tail) { v3.x += -1.6 + Math.sin(time * 3.1 + i) * 1.3; v3.z += Math.cos(time * 2.3 + i * 2) * 1.2; }
      s.v.addScaledVector(v3, st); s.v.clampLength(0, 9); s.p.addScaledVector(s.v, st);
      if (s.p.y + b.root.position.y < 0.05) { s.p.y = 0.05 - b.root.position.y; s.v.y = Math.max(0, s.v.y); }
      v3.copy(s.p).sub(this.P[i]); const ln = v3.length() || 1; v3.multiplyScalar(1 / ln); s.p.copy(v3).multiplyScalar(L).add(this.P[i]);
      // rotation: parent's, bent towards the simulated direction
      v1.copy(this.dir[i]).applyQuaternion(pq); q1.setFromUnitVectors(v1, v3); this.R[i].copy(q1).multiply(pq); // align of a chain bone is identity
    }
  }
  // world position of a bone tip or joint, mirrored for facing
  point(name, out, tip) { const i = this.idx[name]; out.copy(this.P[i]); if (tip) out.add(v1.copy(this.dir[i]).multiplyScalar(this.len[i]).applyQuaternion(this.out[i])); out.x *= this.b.root.scale.x; return out.add(this.b.root.position); }
}
