// Headless stress test: runs many bot-vs-bot matches and random-input matches and checks invariants.
const fs = require('fs');
const path = require('path');
const src = ['data.js', 'atlas.js', 'engine.js', 'ai.js'].map((f) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
const MF = new Function(src + '\nreturn MF;')();

const problems = new Map();
const bad = (k, info) => { if (!problems.has(k)) problems.set(k, { n: 0, info }); problems.get(k).n++; };

function check(m, stuck) {
  for (let i = 0; i < 2; i++) {
    const f = m.f[i];
    for (const k of ['x', 'y', 'vx', 'vy', 'kb', 'hp', 'meter']) if (!Number.isFinite(f[k])) bad('nan_' + k, f.def.id + ' ' + f.state);
    if (Math.abs(f.x) > MF.HALF - 39) bad('out_of_bounds', f.def.id + ' ' + f.x);
    if (f.y > 0 || f.y < -640) bad('bad_y', f.def.id + ' ' + f.y + ' ' + f.state);
    if (f.hp < 0 || f.hp > f.maxHp) bad('bad_hp', f.hp);
    if (f.meter < 0 || f.meter > 100) bad('bad_meter', f.meter);
    const grounded = ['dash', 'backdash', 'idle', 'walk', 'crouch', 'block', 'land', 'prejump', 'blockstun', 'hit', 'down', 'getup', 'throw'];
    if (grounded.includes(f.state) && f.y !== 0) bad('floating_' + f.state, f.def.id + ' y=' + f.y);
    const key = f.state + ':' + (f.move ? f.move.key : '');
    if (stuck[i].key === key && m.phase === 'fight') stuck[i].n++; else stuck[i] = { key, n: 0 };
    const free = ['idle', 'walk', 'crouch', 'block'];
    if (!free.includes(f.state) && stuck[i].n > 400) { bad('stuck_' + key, f.def.id); stuck[i].n = 0; }
    if (f.invuln >= 900 && ['idle', 'walk', 'crouch', 'block', 'jump'].includes(f.state) && f.hp > 0) bad('perma_invuln', f.def.id + ' ' + f.state);
  }
}

function play(a, b, l1, l2, seed, fuzz) {
  const m = MF.createMatch({ p1: MF.byId(a), p2: MF.byId(b), rounds: 2, time: 60 });
  const rnd = MF.rng(seed * 7 + 3);
  const bots = [MF.createAI(l1, seed), MF.createAI(l2, seed + 991)];
  const stuck = [{ key: '', n: 0 }, { key: '', n: 0 }];
  let held = MF.emptyInput();
  const stats = { bounces: 0, walls: 0, dashes: 0, counters: 0, hits: 0, blocks: 0, specials: 0, supers: 0, throws: 0, ko: 0, time: 0 };
  let n = 0;
  for (; n < 60 * 60 * 9 && m.phase !== 'over'; n++) {
    let i0 = bots[0].think(m, 0);
    if (fuzz) {
      if (rnd() < 0.18) { const k = MF.KEYS[Math.floor(rnd() * MF.KEYS.length)]; held[k] = !held[k]; }
      i0 = held;
      if (rnd() < 0.002) m.f[0].meter = 100;
      if (rnd() < 0.002) m.f[1].meter = 100;
    }
    MF.stepMatch(m, i0, bots[1].think(m, 1));
    for (const e of m.events) {
      if (e.t === 'hit') stats.hits++;
      if (e.t === 'block') stats.blocks++;
      if (e.t === 'special') stats.specials++;
      if (e.t === 'super') stats.supers++;
      if (e.t === 'grab') stats.throws++;
      if (e.t === 'ko') stats.ko++;
      if (e.t === 'timeup') stats.time++;
      if (e.t === 'bounce') stats.bounces++;
      if (e.t === 'wall') stats.walls++;
      if (e.t === 'dash') stats.dashes++;
      if (e.t === 'counter') stats.counters++;
    }
    m.events.length = 0;
    check(m, stuck);
  }
  if (m.phase !== 'over') bad('match_never_ended', a + ' v ' + b + ' ' + m.phase);
  return { m, stats, frames: n };
}

const ids = MF.FIGHTERS.map((f) => f.id);
const levels = Object.keys(MF.AI_LEVELS);
const total = { bounces: 0, walls: 0, dashes: 0, counters: 0, hits: 0, blocks: 0, specials: 0, supers: 0, throws: 0, ko: 0, time: 0, frames: 0, matches: 0 };
const add = (r) => { for (const k in r.stats) total[k] += r.stats[k]; total.frames += r.frames; total.matches++; };

let seed = 1;
// Every pairing at every level.
for (const lv of levels) for (const a of ids) for (const b of ids) add(play(a, b, lv, lv, seed++));
// Random button mashing.
for (let i = 0; i < 700; i++) add(play(ids[i % 7], ids[(i * 3 + 1) % 7], 'hard', levels[i % 4], seed++, true));
console.log('totals', total);

// Difficulty ladder: the harder bot should clearly win.
for (const [hi, lo] of [['normal', 'easy'], ['hard', 'normal'], ['nightmare', 'hard'], ['nightmare', 'easy']]) {
  let w = 0, n = 0;
  for (const a of ids.slice(0, 6)) for (let k = 0; k < 12; k++) {
    const b = ids[(ids.indexOf(a) + k) % 6];
    const side = k & 1;
    const r = side ? play(b, a, lo, hi, seed++) : play(a, b, hi, lo, seed++);
    if (r.m.result && r.m.result.winner === side) w++;
    n++;
  }
  console.log(`${hi} beats ${lo}: ${(100 * w / n).toFixed(0)}%`);
}
// Character balance at hard.
const wins = {}, games = {};
for (const a of ids) for (const b of ids) {
  if (a === b) continue;
  for (let k = 0; k < 10; k++) {
    const r = play(a, b, 'hard', 'hard', seed++);
    games[a] = (games[a] || 0) + 1; games[b] = (games[b] || 0) + 1;
    const winner = r.m.result && r.m.result.winner === 0 ? a : b;
    wins[winner] = (wins[winner] || 0) + 1;
  }
}
console.log('balance %', Object.fromEntries(ids.map((i) => [i, Math.round(100 * (wins[i] || 0) / games[i])])));
{
  const idle = MF.emptyInput();
  const finish = (m, tweak) => { let n = 0; while (m.phase !== 'over' && n++ < 60 * 600) { if (tweak) tweak(m); MF.stepMatch(m, idle, idle); m.events.length = 0; } return m; };
  const d = finish(MF.createMatch({ p1: MF.byId('kaze'), p2: MF.byId('kaze'), rounds: 2, time: 10 }));
  if (d.phase !== 'over') bad('draw_match_never_ends', d.phase);
  const t = finish(MF.createMatch({ p1: MF.byId('kaze'), p2: MF.byId('vex'), rounds: 2, time: 10 }), (m) => { if (m.phase === 'fight' && m.phaseT === 5) m.f[0].hp -= 100; });
  if (!t.result || t.result.winner !== 1) bad('timeup_wrong_winner', JSON.stringify(t.result));
  // forward + heavy punch up close must throw, deal damage and release both fighters
  for (const back of [false, true]) {
    const m = MF.createMatch({ p1: MF.byId('kaze'), p2: MF.byId('vex'), rounds: 2, time: 60 });
    while (m.phase !== 'fight') MF.stepMatch(m, idle, idle);
    m.f[0].x = -40; m.f[1].x = 40;
    MF.stepMatch(m, Object.assign(MF.emptyInput(), back ? { left: true, hp: true } : { right: true, hp: true }), idle);
    if (m.f[0].state !== 'throw') bad('throw_not_started', m.f[0].state);
    for (let i = 0; i < 150; i++) MF.stepMatch(m, idle, idle);
    if (m.f[1].hp >= m.f[1].maxHp || m.f[0].state !== 'idle' || m.f[1].state !== 'idle') bad('throw_broken', [m.f[0].state, m.f[1].state, m.f[1].hp].join());
  }
  console.log('time-up, draw and throw checks done');
}
console.log('problems', problems.size ? Object.fromEntries(problems) : 'none');
