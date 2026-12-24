/* The bot only produces button presses, exactly like a player. It sees the opponent with a delay. */
MF.AI_LEVELS = {
  easy:      { react: 28, block: 0.16, antiAir: 0.10, punish: 0.10, combo: 0.08, aggro: 0.38, special: 0.10, think: [26, 46], idle: 0.34, super: 0.2, throw: 0.03 },
  normal:    { react: 19, block: 0.42, antiAir: 0.32, punish: 0.38, combo: 0.35, aggro: 0.52, special: 0.18, think: [16, 30], idle: 0.16, super: 0.5, throw: 0.08 },
  hard:      { react: 13, block: 0.70, antiAir: 0.62, punish: 0.70, combo: 0.70, aggro: 0.64, special: 0.22, think: [9, 20], idle: 0.05, super: 0.8, throw: 0.16 },
  nightmare: { react: 8,  block: 0.88, antiAir: 0.85, punish: 0.92, combo: 0.94, aggro: 0.74, special: 0.24, think: [6, 14], idle: 0.0, super: 0.95, throw: 0.24 }
};

MF.rng = function (seed) {
  let s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
};

MF.createAI = function (levelId, seed) {
  const L = MF.AI_LEVELS[levelId] || MF.AI_LEVELS.normal;
  const rand = MF.rng(seed || Math.floor(Math.random() * 1e9) + 1);
  const history = [];
  let plan = { kind: 'wait', t: 0 };
  let queue = [];          // forced button frames
  let guard = 0, guardLow = false;
  let seenAttack = null, seenProj = new Set(), airSeen = false, comboRolled = null, round = 0;

  const chance = (p) => rand() < p;
  const between = (a, b) => a + Math.floor(rand() * (b - a + 1));

  function press(keys, frames) {
    // Release first so the engine registers a fresh press.
    queue = [{}];
    for (let i = 0; i < (frames || 2); i++) queue.push(keys);
  }

  function dash(key) {
    queue = [{}, { [key]: true }, {}, { [key]: true }, { [key]: true }];
  }

  function choose(me, op, dist) {
    const fwd = me.facing === 1 ? 'right' : 'left';
    const back = me.facing === 1 ? 'left' : 'right';
    const ranged = me.def.sp1.type === 'projectile';
    const dur = between(L.think[0], L.think[1]);
    if (chance(L.idle)) return { kind: 'wait', t: dur };
    if (me.meter >= 100 && chance(L.super)) {
      const beam = me.def.sup.type === 'beamSuper';
      if (dist < (beam ? 700 : 260)) { press({ su: true }); return { kind: 'wait', t: 20 }; }
    }
    const r = rand();
    if (dist > 340) {
      if (ranged && r < L.special + 0.18) { press({ sp: true }); return { kind: 'wait', t: dur + 16 }; }
      if (me.def.sp2.type === 'quake' && r < L.special) { press({ down: true, sp: true }, 3); return { kind: 'wait', t: dur + 20 }; }
      if (me.def.sp2.type === 'leap' && r < L.special) { press({ down: true, sp: true }, 3); return { kind: 'wait', t: dur + 30 }; }
      if (r < 0.14 + L.aggro * 0.2) { dash(fwd); return { kind: 'hold', keys: { [fwd]: true }, t: 16 }; }
      if (r < 0.2 + L.aggro * 0.6) return { kind: 'hold', keys: { [fwd]: true }, t: dur + 6 };
      if (r < 0.9) return { kind: 'jump', keys: { up: true, [fwd]: true }, t: 8 };
      return { kind: 'wait', t: dur };
    }
    if (dist > 175) {
      if (r < L.special) {
        const t = me.def.sp1.type;
        if (t === 'rush' || t === 'reach' || t === 'projectile') { press({ sp: true }); return { kind: 'wait', t: dur + 18 }; }
      }
      if (me.def.sp2.type === 'slide' && r < L.special + 0.08) { press({ down: true, sp: true }, 3); return { kind: 'wait', t: dur + 20 }; }
      if (r < L.aggro) return { kind: 'hold', keys: { [fwd]: true }, t: between(8, 18) };
      if (r < L.aggro + 0.14) return { kind: 'jump', keys: { up: true, [fwd]: true }, t: 8 };
      if (r < L.aggro + 0.24) { press({ hk: true }); return { kind: 'wait', t: dur + 10 }; }
      if (r < L.aggro + 0.30) { press({ down: true, hk: true }, 3); return { kind: 'wait', t: dur + 10 }; }
      if (chance(L.aggro * 0.3)) { dash(back); return { kind: 'wait', t: 18 }; }
      return { kind: 'hold', keys: { [back]: true }, t: between(8, 20) };
    }
    // Close range
    const opGuarding = op.state === 'block' || op.state === 'blockstun' || op.state === 'crouch';
    if (dist < 112 && (chance(L.throw) || (opGuarding && chance(L.throw * 2)))) { press({ [fwd]: true, hp: true }, 2); return { kind: 'wait', t: 20 }; }
    if (r < L.aggro) {
      const q = rand();
      if (q < 0.30) press({ lp: true });
      else if (q < 0.52) press({ down: true, lk: true }, 2);
      else if (q < 0.66) press({ lk: true });
      else if (q < 0.77) press({ hp: true });
      else if (q < 0.86) press({ down: true, hk: true }, 2);
      else if (q < 0.93) press({ hk: true });
      else press({ down: true, lp: true }, 2);
      return { kind: 'wait', t: dur };
    }
    if (r < L.aggro + 0.18) return { kind: 'hold', keys: { [back]: true }, t: between(10, 24) };
    if (r < L.aggro + 0.26) return { kind: 'jump', keys: { up: true, [back]: true }, t: 8 };
    return { kind: 'hold', keys: { block: true, down: chance(0.5) }, t: between(8, 22) };
  }

  return {
    think(m, idx) {
      const inp = MF.emptyInput();
      const me = m.f[idx], op = m.f[1 - idx];
      if (m.round !== round) { round = m.round; history.length = 0; queue = []; guard = 0; plan = { kind: 'wait', t: 20 }; seenAttack = null; seenProj = new Set(); }
      if (m.phase !== 'fight' || m.freeze > 0) return inp;

      history.push({ state: op.state, move: op.move, t: op.t, x: op.x, y: op.y, vx: op.vx });
      if (history.length > 40) history.shift();
      const seen = history[Math.max(0, history.length - 1 - L.react)];
      const dist = Math.abs(op.x - me.x);
      const fwd = me.facing === 1 ? 'right' : 'left';
      const free = MF.ACTIONABLE[me.state];

      // Combo follow-up after landing or touching the opponent.
      if (me.state === 'attack' && me.move && me.contact && comboRolled !== me.move) {
        comboRolled = me.move;
        const rank = me.move.rank;
        if (!me.move.air && rank < 6 && chance(L.combo)) {
          if (me.meter >= 100 && rank >= 3 && chance(L.super)) press({ su: true }, 3);
          else if (rank >= 3 && rank < 4) press({ sp: true, down: me.def.sp2.type === 'rising' && chance(0.6) }, 3);
          else if (rank === 2) press({ hp: true }, 3);
          else if (rank === 1) press(chance(0.5) ? { lp: true } : { lk: true }, 3);
        }
      }
      // Jump attack timing.
      if (me.state === 'jump' && !me.airUsed && me.vy > -3 && dist < 190 && chance(0.25 + L.aggro * 0.3)) {
        press(chance(0.5) ? { hk: true } : { hp: true });
      }

      // Projectiles: react once per projectile.
      for (const p of m.proj) {
        if (p.owner === idx || seenProj.has(p)) continue;
        const gap = (me.x - p.x) * Math.sign(p.vx);
        if (p.age >= L.react * 0.6 && gap > 0 && gap < 260 && free) {
          seenProj.add(p);
          if (chance(L.block)) {
            guard = Math.min(60, Math.ceil(gap / Math.abs(p.vx)) + (p.beam ? 40 : 8));
            guardLow = p.level === 'low' && chance(0.5 + L.block / 2);
          } else if (chance(L.antiAir) && !p.beam) press({ up: true, [fwd]: true }, 3);
        }
      }

      // Incoming melee attack: decide once per attack.
      if (seen.state === 'attack' && seen.move && seenAttack !== seen.move) {
        seenAttack = seen.move;
        const threat = dist < (seen.move.speed ? 420 : seen.move.type === 'reach' ? 340 : seen.move.type === 'leap' ? 520 : 230);
        if (threat && !seen.move.proj && chance(L.block)) {
          guard = between(16, 30) + (seen.move.multi ? 30 : 0);
          const correct = chance(0.35 + L.block * 0.65);
          const low = seen.move.level === 'low';
          const high = seen.move.level === 'high';
          guardLow = correct ? low : (high ? true : chance(0.5));
        }
      }

      // Anti-air.
      const opAir = seen.y < -40 && (seen.state === 'jump' || seen.state === 'attack');
      if (opAir && !airSeen && dist < 230 && free) {
        airSeen = true;
        if (chance(L.antiAir)) {
          if (me.def.sp2.type === 'rising' && chance(0.5)) press({ down: true, sp: true }, 3);
          else press({ down: true, hp: true }, 3);
          guard = 0;
        }
      }
      if (seen.y >= -1) airSeen = false;

      // Punish a whiffed or blocked move.
      if (free && seen.state === 'attack' && seen.move && seen.y === 0 && seen.t > seen.move.startup + seen.move.active &&
          op.state === 'attack' && op.move && op.t > op.move.startup + op.move.active && dist < 190 && queue.length === 0) {
        if (op.move.recovery >= 18 && chance(L.punish * 0.25)) {
          if (me.meter >= 100 && chance(L.super)) press({ su: true });
          else press(dist < 140 ? { hp: true } : { hk: true });
          guard = 0;
        }
      }

      if (queue.length) {
        Object.assign(inp, queue.shift());
        return inp;
      }
      if (guard > 0) {
        guard--;
        inp.block = true;
        inp.down = guardLow;
        return inp;
      }
      if (plan.t > 0) plan.t--;
      if (plan.t <= 0 && free) plan = choose(me, op, dist);
      if (plan.keys) {
        Object.assign(inp, plan.keys);
        if (plan.kind === 'jump' && plan.t < 5) inp.up = false;
      }
      return inp;
    }
  };
};
