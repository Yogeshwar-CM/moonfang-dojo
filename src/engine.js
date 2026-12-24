/* Deterministic fight simulation. No DOM access: it runs the same in the browser and in tests. */
MF.GRAV = 0.9;
// Jumps rise floatier than they fall and hang briefly at the top.
MF.jumpGravity = (vy) => (Math.abs(vy) < 2.4 ? 0.62 : vy < 0 ? 0.88 : 1.12);
MF.HEIGHT_FRAME = 0;
// World units per pixel of a fighter's art.
MF.spriteScale = (def) => def.height / MF.ATLAS[def.id][0][3];
// How far (world units) a pose reaches in front of the feet.
MF.poseReach = (def, frame) => { const f = MF.ATLAS[def.id][frame]; return (f[2] - f[4]) * MF.spriteScale(def); };
const REACH_FRAME = { lp: 3, hp: 5, lk: 4, hk: 4, clp: 5, clk: 7, chk: 7 };
MF.KEYS = ['left', 'right', 'up', 'down', 'lp', 'lk', 'hp', 'hk', 'sp', 'su', 'block'];
MF.emptyInput = () => ({ left: false, right: false, up: false, down: false, lp: false, lk: false, hp: false, hk: false, sp: false, su: false, block: false });

MF.NORMALS = {
  lp: { startup: 4, active: 3, recovery: 8, dmg: 40, hitstun: 17, blockstun: 11, push: 5, box: [15, -188, 122, -140], level: 'mid', rank: 1 },
  lk: { startup: 6, active: 4, recovery: 11, dmg: 58, hitstun: 19, blockstun: 13, push: 6, box: [15, -142, 140, -70], level: 'mid', rank: 2 },
  hp: { startup: 10, active: 4, recovery: 18, dmg: 100, hitstun: 24, blockstun: 16, push: 9, box: [15, -195, 150, -128], level: 'mid', rank: 3, step: 4 },
  hk: { startup: 13, active: 5, recovery: 21, dmg: 122, hitstun: 26, blockstun: 17, push: 12, box: [15, -212, 158, -125], level: 'mid', rank: 3 },
  clp: { startup: 4, active: 3, recovery: 8, dmg: 36, hitstun: 16, blockstun: 10, push: 5, box: [15, -128, 115, -78], level: 'mid', rank: 1, crouch: true },
  clk: { startup: 5, active: 3, recovery: 10, dmg: 46, hitstun: 17, blockstun: 11, push: 5, box: [15, -48, 130, 0], level: 'low', rank: 2, crouch: true },
  chp: { startup: 8, active: 6, recovery: 22, dmg: 104, hitstun: 22, blockstun: 15, push: 6, box: [5, -270, 100, -110], level: 'mid', rank: 3, crouch: true, launch: -12 },
  chk: { startup: 9, active: 5, recovery: 25, dmg: 94, hitstun: 0, blockstun: 14, push: 7, box: [15, -45, 168, 0], level: 'low', rank: 3, crouch: true, kd: true },
  jlp: { startup: 5, active: 16, recovery: 0, dmg: 66, hitstun: 20, blockstun: 13, push: 5, box: [0, -160, 112, -45], level: 'high', rank: 1, air: true },
  jlk: { startup: 6, active: 18, recovery: 0, dmg: 80, hitstun: 22, blockstun: 15, push: 7, box: [0, -130, 130, -10], level: 'high', rank: 2, air: true },
  jhp: { startup: 8, active: 12, recovery: 0, dmg: 96, hitstun: 25, blockstun: 16, push: 8, box: [0, -170, 135, -30], level: 'high', rank: 3, air: true },
  jhk: { startup: 9, active: 14, recovery: 0, dmg: 108, hitstun: 26, blockstun: 17, push: 9, box: [0, -135, 150, 0], level: 'high', rank: 3, air: true }
};

MF.specialMove = function (def, key) {
  const s = key === 'su' ? def.sup : key === 'sp1' ? def.sp1 : def.sp2;
  const base = { key, type: s.type, name: s.name, rank: key === 'su' ? 6 : 4, special: true, level: 'mid', chip: true };
  switch (s.type) {
    case 'projectile': return Object.assign(base, { startup: 14, active: 1, recovery: 26, proj: { speed: s.speed, size: s.size, dmg: s.dmg } });
    case 'rising': return Object.assign(base, { startup: 5, active: 18, recovery: 18, dmg: 125, blockstun: 15, hitstun: 24, push: 5, box: [-5, -280, 110, -60], invuln: 11, launch: -13 });
    case 'rush': return Object.assign(base, { startup: 15, active: 18, recovery: 22, dmg: 120, blockstun: 17, hitstun: 26, push: 10, box: [10, -190, 100, -40], kd: true, speed: 13 });
    case 'slide': return Object.assign(base, { startup: 9, active: 20, recovery: 20, dmg: 100, blockstun: 14, hitstun: 24, push: 7, box: [20, -50, 110, 0], level: 'low', kd: true, speed: 12 });
    case 'reach': return Object.assign(base, { startup: 13, active: 6, recovery: 24, dmg: 90, blockstun: 16, hitstun: 27, push: -7, box: [20, -185, 300, -140] });
    case 'quake': return Object.assign(base, { startup: 22, active: 1, recovery: 24, proj: { speed: 10, size: 34, dmg: 95, ground: true } });
    case 'leap': return Object.assign(base, { startup: 8, active: 40, recovery: 20, dmg: 115, blockstun: 17, hitstun: 26, push: 9, box: [-30, -120, 100, 20], level: 'high', kd: true });
    case 'rushSuper': return Object.assign(base, { startup: 9, active: 34, recovery: 34, dmg: 52, blockstun: 12, hitstun: 24, push: 3, box: [-10, -230, 130, -10], invuln: 14, multi: 5, hits: 6, speed: 15 });
    case 'beamSuper': return Object.assign(base, { startup: 18, active: 1, recovery: 34, invuln: 20, proj: { speed: 13, size: 80, dmg: 56, hits: 6, beam: true } });
  }
  throw new Error('unknown special ' + s.type);
};

MF.moveFor = function (f, key) {
  if (key === 'sp1' || key === 'sp2' || key === 'su') return MF.specialMove(f.def, key);
  const m = Object.assign({ key }, MF.NORMALS[key]);
  // Hit areas follow the artwork, so what you see is what connects.
  const frame = REACH_FRAME[key];
  let x2 = m.box[2] * f.def.reach;
  if (frame !== undefined) {
    const art = (MF.poseReach(f.def, frame) + 6) / f.def.scale;
    const max = m.rank === 1 ? 150 : m.rank === 2 ? 172 : 188;
    x2 = Math.max(m.box[2] * 0.85, Math.min(max, art));
  }
  m.box = [m.box[0], m.box[1], x2, m.box[3]];
  return m;
};

MF.makeFighter = function (def, side) {
  return {
    def, side, x: side ? 210 : -210, y: 0, vx: 0, vy: 0, kb: 0, facing: side ? -1 : 1, px: side ? 210 : -210, py: 0,
    hp: def.hp, maxHp: def.hp, meter: 0, state: 'idle', t: 0, move: null, contact: false, hasHit: false, hitCount: 0, lastHitT: -99,
    stun: 0, invuln: 0, juggle: 0, combo: 0, comboDmg: 0, airUsed: false, jumpDir: 0, prev: MF.emptyInput(), buf: {}, input: MF.emptyInput(),
    grabbing: false, bounce: 0, wall: 0, walk: 0, lastTap: 0, tapAt: -99, dashDir: 0, threw: false, throwBack: false, flash: 0, airKd: false, blockLow: false, landRec: 4
  };
};

MF.createMatch = function (opts) {
  const m = {
    opts: Object.assign({ rounds: 2, time: 60 }, opts),
    f: [MF.makeFighter(opts.p1, 0), MF.makeFighter(opts.p2, 1)],
    proj: [], events: [], wins: [0, 0], round: 0, draws: 0, frame: 0,
    phase: 'intro', phaseT: 0, hitstop: 0, freeze: 0, freezeBy: 0, timer: 0, result: null, roundWinner: -1, perfect: false
  };
  MF.startRound(m);
  return m;
};

MF.startRound = function (m) {
  m.round++;
  const prev = m.f;
  m.f = [MF.makeFighter(prev[0].def, 0), MF.makeFighter(prev[1].def, 1)];
  for (let i = 0; i < 2; i++) {
    m.f[i].meter = prev[i].meter;
    m.f[i].prev = prev[i].prev;
    m.f[i].state = 'intro';
  }
  if (m.opts.p1Hp != null) m.f[0].hp = Math.max(1, Math.min(m.f[0].maxHp, Math.round(m.opts.p1Hp)));
  m.proj = [];
  m.phase = 'intro';
  m.phaseT = 0;
  m.hitstop = 0;
  m.freeze = 0;
  m.timer = m.opts.time * 60;
  m.roundWinner = -1;
  m.perfect = false;
  m.events.push({ t: 'round', n: m.round });
};

MF.setState = function (f, s) {
  f.state = s;
  f.t = 0;
  if (s !== 'attack') f.move = null;
  if (s !== 'throw') f.grabbing = false;
};

const ACTIONABLE = { idle: 1, walk: 1, crouch: 1, block: 1 };
// (dash and backdash are committed: no blocking until they end)
MF.ACTIONABLE = ACTIONABLE;

function readInput(f, inp) {
  for (const k of MF.KEYS) {
    if (inp[k] && !f.prev[k]) f.buf[k] = 9;
    f.prev[k] = !!inp[k];
    f.input[k] = !!inp[k];
  }
}
function tickBuffer(f) {
  for (const k of MF.KEYS) if (f.buf[k] > 0) f.buf[k]--;
}

MF.hurtBox = function (f) {
  const s = f.def.scale, b = f.def.bulk;
  const w = 34 * b * s;
  if (f.state === 'down' || f.state === 'getup' || f.state === 'thrown') return null;
  if (f.state === 'attack' && f.move && f.move.type === 'slide' && f.t >= f.move.startup) return [f.x - w - 20, f.y - 80 * s, f.x + w + 20, f.y];
  const crouching = f.state === 'crouch' || (f.state === 'attack' && f.move && f.move.crouch) || ((f.state === 'blockstun' || f.state === 'hit') && f.blockLow);
  if (crouching) return [f.x - w - 4, f.y - 145 * s, f.x + w + 4, f.y];
  if (f.y < 0) return [f.x - w, f.y - 190 * s, f.x + w, f.y - 15];
  return [f.x - w, f.y - 215 * s, f.x + w, f.y];
};

MF.attackBox = function (f) {
  if (f.state !== 'attack' || !f.move || !f.move.box) return null;
  const m = f.move, t = f.t;
  if (t < m.startup || t >= m.startup + m.active) return null;
  if (m.type === 'leap' && f.vy < -2) return null;
  const s = f.def.scale, b = m.box;
  const x1 = f.x + f.facing * b[0] * s, x2 = f.x + f.facing * b[2] * s;
  return [Math.min(x1, x2), f.y + b[1] * s, Math.max(x1, x2), f.y + b[3] * s];
};

const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

function canThrow(f, o) {
  return Math.abs(o.x - f.x) < 80 + 30 * (f.def.bulk + o.def.bulk) / 2 && Math.abs(o.y) < 1 && f.y === 0 &&
    (ACTIONABLE[o.state] || o.state === 'attack' || o.state === 'land') && o.invuln <= 0 && o.hp > 0;
}

function hasOwnProjectile(m, side) {
  return m.proj.some((p) => p.owner === side);
}

MF.startMove = function (m, f, key) {
  const mv = MF.moveFor(f, key);
  if (mv.proj && hasOwnProjectile(m, f.side)) return false;
  if (key === 'su') {
    if (f.meter < 100) return false;
    f.meter = 0;
    m.freeze = 40;
    m.freezeBy = f.side;
    m.events.push({ t: 'super', side: f.side, name: mv.name });
  }
  MF.setState(f, 'attack');
  f.move = mv;
  f.contact = false;
  f.hasHit = false;
  f.hitCount = 0;
  f.lastHitT = -99;
  f.vx = 0;
  if (mv.invuln) f.invuln = Math.max(f.invuln, mv.invuln);
  if (mv.special) m.events.push({ t: 'special', side: f.side, type: mv.type, key });
  else m.events.push({ t: 'swing', heavy: mv.rank >= 3, side: f.side });
  return true;
};

const PRIORITY = ['su', 'sp', 'hp', 'hk', 'lk', 'lp'];

/* Turns buffered buttons into a move. minRank > 0 means "cancel": only stronger moves allowed. */
function checkDash(m, f) {
  for (const [key, d] of [['left', -1], ['right', 1]]) {
    if (f.buf[key] !== 9) continue;
    f.buf[key] = 8;
    if (f.lastTap === d && m.frame - f.tapAt <= 14) {
      f.lastTap = 0;
      f.dashDir = d;
      const fwd = d === f.facing;
      MF.setState(f, fwd ? 'dash' : 'backdash');
      if (!fwd) f.invuln = Math.max(f.invuln, 9);
      m.events.push({ t: 'dash', x: f.x, dir: d });
      return true;
    }
    f.lastTap = d;
    f.tapAt = m.frame;
  }
  return false;
}

function tryAction(m, f, o, minRank, currentKey) {
  const inp = f.input;
  for (const btn of PRIORITY) {
    if (!(f.buf[btn] > 0)) continue;
    let key = btn;
    const fwd = f.facing === 1 ? inp.right : inp.left;
    const back = f.facing === 1 ? inp.left : inp.right;
    if (btn === 'sp') key = inp.down ? 'sp2' : 'sp1';
    else if (btn !== 'su' && inp.down) key = 'c' + btn;

    if (btn === 'hp' && !inp.down && (fwd || back) && minRank === 0 && canThrow(f, o)) {
      f.buf[btn] = 0;
      MF.setState(f, 'throw');
      f.vx = 0;
      f.throwBack = back;
      f.threw = false;
      m.events.push({ t: 'swing', heavy: true, side: f.side });
      return true;
    }
    if (minRank > 0) {
      const rank = btn === 'su' ? 6 : btn === 'sp' ? 4 : MF.NORMALS[key].rank;
      const chainLight = rank === 1 && (currentKey === 'lp' || currentKey === 'clp');
      if (!(rank > minRank || chainLight)) continue;
    }
    if (MF.startMove(m, f, key)) {
      f.buf[btn] = 0;
      return true;
    }
  }
  return false;
}

function neutralReset(f, o) {
  if (ACTIONABLE[f.state] || f.state === 'jump' || f.state === 'land') {
    f.combo = 0;
    f.comboDmg = 0;
    f.juggle = 0;
    f.bounce = 0;
    f.wall = 0;
  }
}

function faceOpponent(f, o) {
  if (Math.abs(o.x - f.x) > 6) f.facing = o.x > f.x ? 1 : -1;
}

function groundControl(m, f, o) {
  const inp = f.input;
  faceOpponent(f, o);
  if (tryAction(m, f, o, 0)) return;
  if (checkDash(m, f)) return;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  if (inp.up) {
    MF.setState(f, 'prejump');
    f.jumpDir = dir;
    f.vx = 0;
    return;
  }
  let next = 'idle';
  if (inp.down) next = 'crouch';
  else if (inp.block) next = 'block';
  else if (dir !== 0) next = 'walk';
  // Momentum: speed builds up and bleeds off instead of switching instantly.
  if (next === 'walk') {
    const want = dir * f.def.walk * (dir === f.facing ? 1 : 0.8);
    f.vx += Math.max(-1.5, Math.min(1.5, want - f.vx));
    f.walk += Math.abs(f.vx) * (dir === f.facing ? 1 : -1);
  } else {
    f.vx *= 0.55;
    if (Math.abs(f.vx) < 0.4) f.vx = 0;
  }
  if (f.state !== next) MF.setState(f, next);
}

function land(m, f, frames) {
  f.y = 0;
  f.vy = 0;
  f.vx = 0;
  MF.setState(f, 'land');
  f.landRec = frames;
  m.events.push({ t: 'land', x: f.x });
}

function spawnProjectile(m, f, mv) {
  const p = mv.proj, s = f.def.scale;
  m.proj.push({
    owner: f.side, x: f.x + f.facing * (p.beam ? 110 : 80), y: p.ground ? -p.size : -150 * s, vx: f.facing * p.speed,
    size: p.size, dmg: p.dmg, level: p.ground ? 'low' : 'mid', hits: p.hits || 1, cd: 0, life: 170, beam: !!p.beam, ground: !!p.ground,
    super: mv.key === 'su', color: f.def.c.fx, kind: f.def.id, hitstun: p.beam ? 22 : 24, blockstun: p.beam ? 12 : 16, age: 0
  });
  m.events.push({ t: 'shoot', side: f.side, beam: !!p.beam });
}

function updateAttack(m, f, o) {
  const mv = f.move;
  const t = f.t;
  const end = mv.startup + mv.active + mv.recovery;
  const inActive = t >= mv.startup && t < mv.startup + mv.active;

  if (mv.air) {
    f.vy += MF.jumpGravity(f.vy);
    if (f.y + f.vy >= 0 && f.vy > 0) land(m, f, 5);
    return;
  }
  switch (mv.type) {
    case 'rising':
      if (t === mv.startup) {
        f.vy = -16;
        f.vx = f.facing * 3.6;
        f.y = -1;
      }
      if (t > mv.startup) {
        f.vy += MF.GRAV;
        if (f.y + f.vy >= 0 && f.vy > 0) land(m, f, mv.recovery);
      }
      break;
    case 'leap':
      if (t === mv.startup) {
        const dist = Math.max(-520, Math.min(520, o.x - f.x - f.facing * 40));
        f.vy = -17;
        f.y = -1;
        f.vx = dist / 37;
      }
      if (t > mv.startup) {
        f.vy += MF.GRAV;
        if (f.y + f.vy >= 0 && f.vy > 0) {
          m.events.push({ t: 'quake', x: f.x });
          land(m, f, mv.recovery);
        }
      }
      return;
    case 'rush':
    case 'slide':
      f.vx = inActive ? f.facing * mv.speed * (mv.type === 'slide' ? 1 - 0.6 * (t - mv.startup) / mv.active : 1) : 0;
      if (mv.type === 'rush' && f.contact && inActive) f.vx = f.facing * 2;
      break;
    case 'rushSuper':
      f.vx = inActive ? f.facing * (f.contact ? 4 : mv.speed) : 0;
      break;
    default:
      if (mv.step && t < mv.startup) f.vx = f.facing * mv.step;
      else { f.vx *= 0.7; if (Math.abs(f.vx) < 0.4) f.vx = 0; }
      if (mv.proj && t === mv.startup) spawnProjectile(m, f, mv);
  }
  if (f.state !== 'attack' || f.move !== mv) return;

  // Cancel a move that touched the opponent into a stronger one.
  if (f.contact && t >= mv.startup && t < mv.startup + mv.active + 9 && f.y === 0 && mv.rank < 6) {
    if (tryAction(m, f, o, mv.rank, mv.key)) return;
  }
  if (t >= end && f.y === 0) MF.setState(f, mv.crouch && f.input.down ? 'crouch' : 'idle');
}

function updateThrow(m, f, o) {
  if (f.t === 5 && !f.grabbing) {
    if (o.state === 'throw' && !o.grabbing) {
      MF.setState(f, 'hit'); f.stun = 16; f.kb = -f.facing * 12;
      MF.setState(o, 'hit'); o.stun = 16; o.kb = f.facing * 12;
      m.events.push({ t: 'block', x: (f.x + o.x) / 2, y: -150 });
      return;
    }
    if (canThrow(f, o)) {
      f.grabbing = true;
      MF.setState(o, 'thrown');
      o.vx = 0; o.vy = 0; o.kb = 0; o.y = 0;
      o.facing = -f.facing;
      m.events.push({ t: 'grab' });
    }
  }
  if (f.grabbing) {
    if (f.t < 24) {
      const want = f.x + f.facing * (f.t < 14 ? 66 : 66 - (f.t - 14) * (f.throwBack ? 13 : 0));
      o.x = Math.max(-MF.HALF + 40, Math.min(MF.HALF - 40, want));
      o.y = f.t > 10 ? -Math.min(90, (f.t - 10) * 8) : 0;
    } else if (f.t === 24) {
      f.grabbing = false;
      f.threw = true;
      const dir = f.throwBack ? -f.facing : f.facing;
      const dmg = Math.round(120 * f.def.power);
      o.hp = Math.max(0, o.hp - dmg);
      o.combo = 1; o.comboDmg = dmg;
      MF.setState(o, 'airhit');
      o.vy = -11; o.vx = dir * 9; o.juggle = 9; o.bounce = 1; o.wall = 1;
      o.invuln = 999;
      f.meter = Math.min(100, f.meter + 12);
      o.meter = Math.min(100, o.meter + 8);
      m.hitstop = 8;
      m.events.push({ t: 'hit', x: o.x, y: -110, heavy: true, side: f.side, color: f.def.c.fx });
    }
    if (f.t >= 42) MF.setState(f, 'idle');
  } else if (f.t >= (f.threw ? 40 : 26)) MF.setState(f, 'idle');
}

function updateFighter(m, f, o) {
  f.t++;
  if (f.invuln > 0 && f.invuln < 900) f.invuln--;
  if (f.flash > 0) f.flash--;
  switch (f.state) {
    case 'idle': case 'walk': case 'crouch': case 'block':
      groundControl(m, f, o);
      break;
    case 'prejump':
      if (f.t >= 4) {
        MF.setState(f, 'jump');
        f.vy = -f.def.jump;
        f.vx = f.jumpDir * f.def.walk * 1.35;
        f.y = -1;
        f.airUsed = false;
        m.events.push({ t: 'jump' });
      }
      break;
    case 'dash': case 'backdash': {
      const back = f.state === 'backdash';
      const len = back ? 18 : 15;
      f.vx = f.dashDir * f.def.walk * (back ? 2.7 : 2.5) * Math.max(0, 1 - f.t / (len + 2));
      // A forward dash can be turned into an attack or a jump.
      if (!back && f.t >= 6) {
        if (tryAction(m, f, o, 0)) { f.vx = f.dashDir * f.def.walk * 0.9; break; }
        if (f.input.up) { f.jumpDir = f.dashDir; MF.setState(f, 'prejump'); break; }
      }
      if (f.t >= len) { MF.setState(f, 'idle'); f.vx = 0; }
      break;
    }
    case 'jump': {
      if (!f.airUsed) {
        for (const btn of ['hp', 'hk', 'lk', 'lp']) {
          if (f.buf[btn] > 0) {
            f.buf[btn] = 0;
            const vx = f.vx, vy = f.vy;
            MF.startMove(m, f, 'j' + btn);
            f.vx = vx; f.vy = vy;
            f.airUsed = true;
            break;
          }
        }
      }
      if (f.state === 'jump') {
        f.vy += MF.jumpGravity(f.vy);
        if (f.y + f.vy >= 0 && f.vy > 0) land(m, f, 4);
      }
      break;
    }
    case 'land':
      faceOpponent(f, o);
      if (f.t >= f.landRec) {
        MF.setState(f, 'idle');
        groundControl(m, f, o);
      }
      break;
    case 'attack':
      updateAttack(m, f, o);
      break;
    case 'throw':
      updateThrow(m, f, o);
      break;
    case 'blockstun': case 'hit':
      f.vx = 0;
      if (--f.stun <= 0) {
        MF.setState(f, f.input.down ? 'crouch' : 'idle');
        f.blockLow = false;
      }
      break;
    case 'airhit': {
      // Each extra juggle hit makes the body fall heavier.
      f.vy += MF.GRAV * (1 + 0.09 * Math.min(6, f.juggle));
      f.vx *= 0.992;
      const wall = MF.HALF - 42;
      if (f.wall > 0 && Math.abs(f.x) >= wall && Math.sign(f.vx) === Math.sign(f.x) && Math.abs(f.vx) > 5) {
        f.wall--;
        f.vx = -f.vx * 0.6;
        f.vy = Math.min(f.vy, -9);
        m.events.push({ t: 'wall', x: f.x, y: f.y - 100 });
      }
      if (f.y + f.vy >= 0 && f.vy > 0) {
        f.y = 0;
        if (f.bounce > 0 && f.vy > 8) {
          f.bounce--;
          f.vy = -f.vy * 0.42;
          f.vx *= 0.7;
          f.y = -1;
          m.events.push({ t: 'bounce', x: f.x, power: -f.vy });
        } else {
          f.vy = 0; f.vx *= 0.45;
          MF.setState(f, 'down');
          m.events.push({ t: 'thud', x: f.x });
        }
      }
      break;
    }
    case 'down':
      f.vx *= 0.86;
      if (f.t >= 34 && f.hp > 0) MF.setState(f, 'getup');
      break;
    case 'getup':
      f.vx = 0;
      if (f.t >= 20) {
        MF.setState(f, 'idle');
        f.invuln = 6;
        f.juggle = 0; f.combo = 0; f.comboDmg = 0;
      }
      break;
    case 'thrown': {
      const holder = o.state === 'throw' && o.grabbing;
      if (!holder) {
        if (f.y < 0) { MF.setState(f, 'airhit'); f.vy = 0; } else MF.setState(f, 'idle');
      }
      break;
    }
    default:
      f.vx = 0;
  }
}

function isBlocking(d, attackerX, level) {
  if (d.y < 0) return false;
  if (!(ACTIONABLE[d.state] || d.state === 'blockstun' || d.state === 'land')) return false;
  const inp = d.input;
  const away = attackerX > d.x ? inp.left && !inp.right : inp.right && !inp.left;
  if (!inp.block && !away && d.state !== 'blockstun') return false;
  if (level === 'low') return inp.down;
  if (level === 'high') return !inp.down;
  return true;
}

/* mv: {dmg, hitstun, blockstun, push, level, kd, launch, chip, super, lastHit} */
function applyHit(m, a, d, mv, srcX, isProj, hx, hy) {
  const dir = srcX === d.x ? a.facing : (d.x > srcX ? 1 : -1);
  const heavy = mv.dmg >= 90 || !!mv.super;
  if (isBlocking(d, srcX, mv.level)) {
    const chip = mv.chip ? Math.ceil(mv.dmg * a.def.power * 0.12) : 0;
    d.hp = Math.max(Math.min(1, d.hp), d.hp - chip);
    d.blockLow = d.input.down;
    MF.setState(d, 'blockstun');
    d.stun = mv.blockstun;
    d.facing = -dir;
    d.kb = dir * Math.abs(mv.push) * 1.15;
    const wall = Math.abs(d.x) > MF.HALF - 60;
    if (!isProj && wall) a.kb = -dir * Math.abs(mv.push);
    a.meter = Math.min(100, a.meter + (mv.super ? 0 : 4));
    d.meter = Math.min(100, d.meter + 4);
    m.hitstop = Math.max(m.hitstop, heavy ? 7 : 5);
    m.events.push({ t: 'block', x: hx, y: hy });
    return;
  }
  const counter = d.state === 'attack' && d.move && d.t < d.move.startup + d.move.active && d.y >= 0;
  d.combo++;
  const scale = Math.max(mv.super ? 0.55 : 0.35, 1 - 0.11 * (d.combo - 1));
  const dmg = Math.max(1, Math.round(mv.dmg * a.def.power * scale * (counter ? 1.2 : 1)));
  d.hp = Math.max(0, d.hp - dmg);
  d.comboDmg += dmg;
  d.flash = 6;
  if (d.state === 'throw') d.grabbing = false;
  a.meter = Math.min(100, a.meter + (mv.super ? 0 : 5 + dmg * 0.07));
  d.meter = Math.min(100, d.meter + 3 + dmg * 0.05);
  m.hitstop = Math.max(m.hitstop, mv.super ? 4 : heavy ? 10 : 7);
  m.events.push({ t: 'hit', x: hx, y: hy, heavy: heavy || counter, side: a.side, color: a.def.c.fx, dir });
  if (counter) m.events.push({ t: 'counter', x: d.x, y: d.y - 200 });

  const airborne = d.y < 0 || d.state === 'airhit';
  d.facing = -dir;
  if (d.hp <= 0) {
    MF.setState(d, 'airhit');
    d.vy = -13; d.vx = dir * 9; d.kb = 0; d.invuln = 999; d.bounce = 2; d.wall = 1;
    if (d.y >= 0) d.y = -1;
    m.hitstop = 18;
    return;
  }
  const multiHit = mv.super && !mv.lastHit;
  if (airborne || mv.kd || mv.launch || (mv.super && mv.lastHit)) {
    MF.setState(d, 'airhit');
    d.juggle++;
    d.vy = multiHit ? -5 : (mv.launch || -9);
    d.vx = multiHit ? dir * 3.5 : dir * Math.max(3, Math.abs(mv.push) * 0.65);
    d.kb = 0;
    if (d.y >= 0) d.y = -1;
    // Hard knockdowns bounce off the floor and walls, once per combo.
    if (!multiHit && (mv.kd || mv.launch || mv.super) && d.juggle <= 1) { d.bounce = 1; d.wall = 1; }
    // Stop endless juggles; supers are allowed to finish.
    if ((d.juggle >= 4 && !multiHit) || (mv.super && mv.lastHit)) d.invuln = 999;
  } else {
    d.blockLow = d.state === 'crouch' || (d.input.down && ACTIONABLE[d.state]) || (d.state === 'attack' && d.move && d.move.crouch);
    MF.setState(d, 'hit');
    d.stun = mv.hitstun + (counter ? 6 : 0);
    d.vx = 0;
    d.kb = dir * mv.push * (multiHit ? 1.3 : 1);
    if (!isProj && !mv.super && Math.abs(d.x) > MF.HALF - 60 && mv.push > 0) a.kb = -dir * mv.push;
  }
}

function resolveHits(m) {
  const pending = [];
  for (let i = 0; i < 2; i++) {
    const a = m.f[i], d = m.f[1 - i];
    const box = MF.attackBox(a);
    if (!box || d.invuln > 0 || d.hp <= 0) continue;
    const mv = a.move;
    if (mv.multi) {
      if (a.t - a.lastHitT < mv.multi || a.hitCount >= mv.hits) continue;
    } else if (a.hasHit) continue;
    const hb = MF.hurtBox(d);
    if (!hb || !overlap(box, hb)) continue;
    const hx = (Math.max(box[0], hb[0]) + Math.min(box[2], hb[2])) / 2;
    const hy = (Math.max(box[1], hb[1]) + Math.min(box[3], hb[3])) / 2;
    pending.push({ a, d, mv, hx, hy, move: a.move });
  }
  for (const p of pending) {
    const { a, d, mv, hx, hy } = p;
    a.hasHit = true;
    a.contact = true;
    a.lastHitT = a.t;
    a.hitCount++;
    const data = Object.assign({}, mv, { super: mv.key === 'su', lastHit: mv.multi ? a.hitCount >= mv.hits : true });
    applyHit(m, a, d, data, a.x, false, hx, hy);
  }
}

function updateProjectiles(m) {
  for (const p of m.proj) {
    p.x += p.vx;
    p.life--;
    p.age++;
    if (p.cd > 0) p.cd--;
  }
  for (let i = 0; i < m.proj.length; i++) {
    for (let j = i + 1; j < m.proj.length; j++) {
      const a = m.proj[i], b = m.proj[j];
      if (a.owner === b.owner || a.hits <= 0 || b.hits <= 0) continue;
      if (Math.abs(a.x - b.x) < (a.size + b.size) * 0.8 && Math.abs(a.y - b.y) < a.size + b.size) {
        if (a.beam && !b.beam) b.hits = 0;
        else if (b.beam && !a.beam) a.hits = 0;
        else { a.hits--; b.hits--; }
        m.events.push({ t: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
  for (const p of m.proj) {
    if (p.hits <= 0 || p.cd > 0) continue;
    const d = m.f[1 - p.owner], a = m.f[p.owner];
    if (d.invuln > 0 || d.hp <= 0) continue;
    const hb = MF.hurtBox(d);
    if (!hb) continue;
    const box = [p.x - p.size, p.y - p.size, p.x + p.size, p.y + p.size];
    if (!overlap(box, hb)) continue;
    p.hits--;
    p.cd = 6;
    const data = { dmg: p.dmg, hitstun: p.hitstun, blockstun: p.blockstun, push: p.beam ? 9 : 7, level: p.level, chip: true, super: p.super, lastHit: p.hits <= 0, kd: p.ground };
    applyHit(m, a, d, data, p.x - p.vx * 8, true, Math.max(hb[0], Math.min(hb[2], p.x)), Math.max(hb[1], Math.min(hb[3], p.y)));
  }
  m.proj = m.proj.filter((p) => p.hits > 0 && p.life > 0 && Math.abs(p.x) < MF.HALF + 140);
}

function move(m) {
  const wall = MF.HALF - 40;
  for (const f of m.f) {
    f.x += f.vx + f.kb;
    f.y += f.vy;
    f.kb *= 0.8;
    if (Math.abs(f.kb) < 0.05) f.kb = 0;
    if (f.y > 0) f.y = 0;
    f.x = Math.max(-wall, Math.min(wall, f.x));
  }
  const [a, b] = m.f;
  const solid = (f) => f.state !== 'down' && f.state !== 'thrown' && f.state !== 'throw' && f.state !== 'airhit';
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < 120) {
    const min = 37 * (a.def.bulk * a.def.scale + b.def.bulk * b.def.scale);
    const dx = b.x - a.x;
    const gap = Math.abs(dx);
    if (gap < min) {
      const s = dx > 0 ? 1 : dx < 0 ? -1 : (a.side < b.side ? 1 : -1);
      const push = (min - gap) / 2;
      a.x -= s * push;
      b.x += s * push;
      // Whoever is pinned on a wall stays; the other takes the whole push.
      for (const [p, q, sq] of [[a, b, s], [b, a, -s]]) {
        if (Math.abs(p.x) > wall) {
          p.x = Math.sign(p.x) * wall;
          q.x = p.x + sq * min;
        }
      }
    }
  }
  const maxGap = 1040;
  if (Math.abs(b.x - a.x) > maxGap) {
    const mid = (a.x + b.x) / 2, s = Math.sign(b.x - a.x);
    a.x = mid - s * maxGap / 2;
    b.x = mid + s * maxGap / 2;
  }
}

function finishRound(m, winner, reason) {
  m.roundWinner = winner;
  m.phase = reason === 'ko' ? 'ko' : 'pose';
  m.phaseT = 0;
  if (winner >= 0) {
    m.wins[winner]++;
    m.perfect = m.f[winner].hp >= m.f[winner].maxHp;
  } else m.draws++;
  m.events.push({ t: reason, winner });
}

MF.stepMatch = function (m, in0, in1) {
  if (m.phase === 'over') return;
  m.frame++;
  const inputs = m.phase === 'fight' ? [in0, in1] : [MF.emptyInput(), MF.emptyInput()];
  for (let i = 0; i < 2; i++) {
    const f = m.f[i];
    f.px = f.x; f.py = f.y;
    readInput(f, inputs[i]);
  }
  for (const p of m.proj) p.px = p.x;
  m.phaseT++;

  if (m.phase === 'intro') {
    if (m.phaseT === 62) m.events.push({ t: 'fight' });
    for (const f of m.f) f.t++;
    if (m.phaseT >= 92) {
      m.phase = 'fight';
      m.phaseT = 0;
      for (const f of m.f) { MF.setState(f, 'idle'); f.buf = {}; }
    }
    return;
  }
  if (m.freeze > 0) { m.freeze--; return; }
  if (m.hitstop > 0) { m.hitstop--; return; }
  // Knock-out slow motion: advance physics every third tick.
  if (m.phase === 'ko' && m.phaseT < 75 && m.phaseT % 3 !== 0) return;

  const [a, b] = m.f;
  neutralReset(a, b);
  neutralReset(b, a);
  // Alternate who updates first so neither side gets a built-in advantage.
  const first = m.frame & 1;
  updateFighter(m, m.f[first], m.f[1 - first]);
  updateFighter(m, m.f[1 - first], m.f[first]);
  move(m);
  resolveHits(m);
  updateProjectiles(m);
  tickBuffer(a);
  tickBuffer(b);

  if (m.phase === 'fight') {
    if (a.hp <= 0 || b.hp <= 0) {
      const winner = a.hp <= 0 && b.hp <= 0 ? -1 : a.hp <= 0 ? 1 : 0;
      finishRound(m, winner, 'ko');
    } else if (--m.timer <= 0) {
      m.timer = 0;
      const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
      finishRound(m, Math.abs(ra - rb) < 0.001 ? -1 : ra > rb ? 0 : 1, 'timeup');
    }
    return;
  }

  // After the round: winner celebrates once back on the ground.
  for (let i = 0; i < 2; i++) {
    const f = m.f[i];
    if (m.phaseT > 40 && ACTIONABLE[f.state]) {
      const won = m.roundWinner === i;
      MF.setState(f, won ? 'win' : 'lose');
      f.vx = 0;
      if (won) m.events.push({ t: 'victory', side: i });
    }
  }
  if (m.phase === 'ko' && m.phaseT >= 110) { m.phase = 'pose'; m.phaseT = 0; }
  else if (m.phase === 'pose' && m.phaseT >= 120) {
    const need = m.opts.rounds;
    let winner = m.wins[0] >= need ? 0 : m.wins[1] >= need ? 1 : -1;
    // Repeated draws must still end the match.
    if (winner < 0 && m.draws >= 3) winner = m.f[0].hp / m.f[0].maxHp >= m.f[1].hp / m.f[1].maxHp ? 0 : 1;
    if (winner >= 0) {
      m.phase = 'over';
      m.result = { winner, hp: m.f[0].hp, wins: m.wins.slice() };
      m.events.push({ t: 'matchEnd', winner });
    } else MF.startRound(m);
  }
};
