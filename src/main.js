/* Screens, input, game modes and the main loop. */
const $ = (id) => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d'), ui = $('ui'), box = $('box'), touchLayer = $('touch');

const store = {
  get(k, d) { try { const v = localStorage.getItem('moonfang.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('moonfang.' + k, JSON.stringify(v)); } catch (e) { /* storage may be blocked */ } }
};

const prefs = { difficulty: store.get('difficulty', 'normal'), rounds: store.get('rounds', 2), stage: store.get('stage', 'random'), muted: store.get('muted', false) };
let unlocked = store.get('bossUnlocked', false);
Sound.setMuted(prefs.muted);

let touchMode = ('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let qualityCap = 1920, scale = 1, res = 1;
let screen = 'title', backFn = null;
let fight = null;   // the match being shown (real fight or background demo)
let run = null;     // mode progress
const pick = { p1: 'kaze', p2: 'vex' };
let previewId = null;

/* ---------- layout ---------- */
function resize() {
  const w = window.innerWidth || 1280, h = window.innerHeight || 720;
  scale = Math.max(0.1, Math.min(w / 1280, h / 720));
  box.style.width = 1280 * scale + 'px';
  box.style.height = 720 * scale + 'px';
  ui.style.transform = 'scale(' + scale + ')';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(Math.max(640, Math.min(qualityCap, 1280 * scale * dpr)));
  if (canvas.width !== cw) {
    canvas.width = cw;
    canvas.height = Math.round(cw * 9 / 16);
  }
  res = Math.max(0.75, Math.min(1.5, cw / 1280));
  const portrait = touchMode && h > w * 1.05;
  $('rotate').style.display = portrait ? 'flex' : 'none';
  if (portrait && screen === 'fight') pause();
  document.body.classList.toggle('touch', touchMode);
}

/* ---------- input ---------- */
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyJ: 'lp', KeyK: 'lk', KeyU: 'hp', KeyI: 'hk', KeyL: 'sp', KeyO: 'su', Space: 'block'
};
const sources = {};                // source id -> button name, for everything currently held
let tapped = {};                   // presses not yet seen by the simulation
function press(id, name) { if (sources[id] === name) return; sources[id] = name; tapped[name] = true; }
function release(id) { delete sources[id]; }
function clearInput() { for (const k in sources) delete sources[k]; tapped = {}; resetStick(); document.querySelectorAll('.tbtn.on').forEach((b) => b.classList.remove('on')); }
function playerInput() {
  const inp = MF.emptyInput();
  for (const k in sources) inp[sources[k]] = true;
  for (const k in tapped) inp[k] = true;
  tapped = {};
  return inp;
}

window.addEventListener('keydown', (e) => {
  Sound.init();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (screen === 'fight') {
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) pause(); return; }
    const k = KEYMAP[e.code];
    if (k) { e.preventDefault(); if (!e.repeat) press(e.code, k); }
    return;
  }
  if (screen === 'pause' && e.code === 'KeyP') { e.preventDefault(); resume(); return; }
  if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); if (backFn && !e.repeat) { Sound.play('ui'); backFn(); } return; }
  const dir = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
  if (dir) { e.preventDefault(); moveFocus(dir[0], dir[1]); return; }
  if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') && document.activeElement && ui.contains(document.activeElement)) {
    e.preventDefault();
    if (e.repeat) return;
    const el = document.activeElement;
    if (el.dataset.fighter && el._confirm) el._confirm();
    else el.click();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') e.preventDefault();
  release(e.code);
});
window.addEventListener('blur', () => { clearInput(); if (screen === 'fight') pause(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearInput(); if (screen === 'fight') pause(); Sound.suspend(); }
  else Sound.resume();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointerdown', () => { Sound.init(); window.focus(); });
window.addEventListener('touchstart', () => { if (!touchMode) { touchMode = true; resize(); updateTouch(); } }, { passive: true });

function moveFocus(dx, dy) {
  const items = [...ui.querySelectorAll('button:not([disabled])')];
  if (!items.length) return;
  const cur = items.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { items[0].focus(); return; }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best = null, bestD = 1e12;
  for (const el of items) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect(), ox = r.left + r.width / 2 - cx, oy = r.top + r.height / 2 - cy;
    const along = ox * dx + oy * dy, across = Math.abs(ox * dy) + Math.abs(oy * dx);
    if (along < 4) continue;
    const d = along + across * 2.5;
    if (d < bestD) { bestD = d; best = el; }
  }
  if (best) { best.focus(); Sound.play('hover'); }
}

/* ---------- touch controls ---------- */
const stick = $('stick'), knob = $('knob');
let stickId = null;
function resetStick() { stickId = null; knob.style.transform = 'translate(-50%,-50%)'; release('sx'); release('sy'); }
function stickMove(e) {
  const r = stick.getBoundingClientRect();
  let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
  const max = r.width / 2, d = Math.hypot(x, y);
  if (d > max) { x *= max / d; y *= max / d; }
  knob.style.transform = 'translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px))';
  const dead = max * 0.3;
  if (x > dead) press('sx', 'right'); else if (x < -dead) press('sx', 'left'); else release('sx');
  if (y > max * 0.42) press('sy', 'down'); else if (y < -max * 0.5) press('sy', 'up'); else release('sy');
}
stick.addEventListener('pointerdown', (e) => { e.preventDefault(); stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } stickMove(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickMove(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, (e) => { if (e.pointerId === stickId) resetStick(); });
document.querySelectorAll('.tbtn').forEach((b) => {
  const name = b.dataset.k;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } press('t' + name, name); b.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { release('t' + name); b.classList.remove('on'); });
});
function updateTouch() {
  touchLayer.style.display = touchMode && screen === 'fight' ? 'block' : 'none';
}

/* ---------- screens ---------- */
function show(name, html, back) {
  screen = name;
  backFn = back || null;
  ui.innerHTML = html || '';
  ui.className = 'screen-' + name;
  $('bar').style.display = name === 'fight' ? 'flex' : 'none';
  updateTouch();
}
function on(id, fn) {
  const el = $(id);
  if (el) el.addEventListener('click', () => { Sound.init(); Sound.play('ui'); fn(); });
}
function focusFirst(id) {
  const el = id ? $(id) : ui.querySelector('button');
  if (el) el.focus({ preventScroll: true });
}

function titleScreen() {
  run = null;
  if (!fight || !fight.demo) startDemo();
  Sound.setMode('menu');
  show('title', `
    <div class="logo"><span>MOONFANG</span><em>DOJO</em></div>
    <p class="tag">Mutant ninja clans. One rooftop. Settle it.</p>
    <div class="menu">
      <button id="m-vs" class="big">1 VS 1<small>Pick your fighter and your opponent</small></button>
      <button id="m-cup" class="big">TOURNAMENT<small>Six fights, rising difficulty, one boss</small></button>
      <button id="m-surv" class="big">SURVIVAL<small>Endless bots. Health carries over</small></button>
      <button id="m-help">HOW TO PLAY</button>
      <button id="m-mute">${Sound.muted ? 'SOUND: OFF' : 'SOUND: ON'}</button>
    </div>
    <p class="foot">Keyboard or touch. Click once to enable sound.</p>`);
  on('m-vs', () => selectScreen('vs', 'p1'));
  on('m-cup', () => selectScreen('cup', 'p1'));
  on('m-surv', () => selectScreen('surv', 'p1'));
  on('m-help', () => helpScreen(titleScreen));
  on('m-mute', () => { toggleMute(); $('m-mute').textContent = Sound.muted ? 'SOUND: OFF' : 'SOUND: ON'; });
  focusFirst('m-vs');
}

function toggleMute() {
  Sound.setMuted(!Sound.muted);
  prefs.muted = Sound.muted;
  store.set('muted', prefs.muted);
  $('b-mute').textContent = Sound.muted ? 'SOUND OFF' : 'SOUND ON';
}

const CONTROLS = [
  ['Move / jump / crouch', 'A D / W / S or arrow keys', 'Left stick'],
  ['Dash / backstep', 'Tap A or D twice', 'Flick the stick twice'],
  ['Punch / Kick', 'J / K', 'PUNCH / KICK'],
  ['Heavy punch / Heavy kick', 'U / I', 'H.PUNCH / H.KICK'],
  ['Special 1', 'L', 'SPECIAL'],
  ['Special 2', 'S + L', 'Down + SPECIAL'],
  ['Super (full meter)', 'O', 'SUPER'],
  ['Block', 'Space, or hold away', 'BLOCK, or hold away'],
  ['Throw (up close)', 'toward or away + U', 'Stick sideways + H.PUNCH'],
  ['Pause', 'Esc or P', 'II button']
];
function helpScreen(back) {
  show('help', `
    <h2>HOW TO PLAY</h2>
    <table><tr><th>Action</th><th>Keyboard</th><th>Touch</th></tr>
    ${CONTROLS.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>
    <ul class="tips">
      <li><b>Combos:</b> when a hit lands, press a stronger attack right away: Punch, Kick, Heavy, Special, Super.</li>
      <li><b>Low attacks</b> (crouch kicks) must be blocked crouching. <b>Jump attacks</b> must be blocked standing.</li>
      <li><b>Anti-air:</b> S + U is an uppercut that swats jumpers.</li>
    </ul>
    <div class="row"><button id="h-back">BACK</button></div>`, back);
  on('h-back', back);
  focusFirst('h-back');
}

const bars = (n) => '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(5 - n);
function selectScreen(mode, slot) {
  const opp = slot === 'p2';
  const back = opp ? () => selectScreen(mode, 'p1') : titleScreen;
  const roster = MF.FIGHTERS;
  show('select', `
    <h2>${opp ? 'CHOOSE YOUR OPPONENT' : 'CHOOSE YOUR FIGHTER'}</h2>
    <canvas id="preview" width="420" height="500"></canvas>
    <div class="grid">
      ${roster.map((f) => {
        const locked = f.boss && !opp && !unlocked;
        return `<button class="card${locked ? ' locked' : ''}" data-fighter="${f.id}" id="c-${f.id}"><span class="ph" id="ph-${f.id}"></span><b>${locked ? '???' : f.name}</b></button>`;
      }).join('')}
      ${opp ? '<button class="card" id="c-random"><span class="ph q">?</span><b>RANDOM</b></button>' : ''}
    </div>
    <div class="info" id="info"></div>
    <div class="row"><button id="s-back">BACK</button><button id="s-ok" class="primary">CHOOSE</button></div>`, back);

  let current = opp ? pick.p2 : pick.p1;
  if (!opp && MF.byId(current).boss && !unlocked) current = 'kaze';
  const isLocked = (id) => MF.byId(id).boss && !opp && !unlocked;
  const choose = (id) => {
    if (isLocked(id)) return;
    if (opp) { pick.p2 = id; setupScreen(mode); } else {
      pick.p1 = id;
      if (mode === 'vs') selectScreen(mode, 'p2'); else setupScreen(mode);
    }
  };
  const preview = (id) => {
    current = id;
    const f = MF.byId(id), locked = isLocked(id);
    previewId = locked ? null : id;
    ui.querySelectorAll('.card').forEach((c) => c.classList.toggle('sel', c.id === 'c-' + id));
    $('s-ok').disabled = locked;
    $('s-ok').textContent = locked ? 'LOCKED' : 'CHOOSE ' + f.name;
    $('info').innerHTML = locked
      ? '<h3>???</h3><p>Win the tournament to unlock this fighter.</p>'
      : `<h3 style="color:${f.c.fx}">${f.name} <small>${f.species} · ${f.weaponName} · ${f.style}</small></h3>
         <p>${f.bio}</p>
         <div class="stats"><span>Power</span>${bars(f.stats.power)}<span>Speed</span>${bars(f.stats.speed)}<span>Reach</span>${bars(f.stats.reach)}</div>
         <p class="moves"><b>L</b> ${f.sp1.name} &nbsp; <b>S+L</b> ${f.sp2.name} &nbsp; <b>O</b> ${f.sup.name}</p>`;
  };
  roster.forEach((f) => {
    const el = $('c-' + f.id);
    const p = makePortrait(f, 128, false);
    if (isLocked(f.id)) p.style.filter = 'brightness(0.12)';
    $('ph-' + f.id).appendChild(p);
    el._confirm = () => { Sound.init(); Sound.play('ui'); choose(f.id); };
    el.addEventListener('focus', () => preview(f.id));
    el.addEventListener('click', () => { Sound.init(); Sound.play('ui'); preview(f.id); });
    el.addEventListener('dblclick', () => choose(f.id));
  });
  if (opp) {
    on('c-random', () => {
      const pool = roster.filter((f) => f.id !== pick.p1);
      pick.p2 = pool[Math.floor(Math.random() * pool.length)].id;
      setupScreen(mode);
    });
  }
  on('s-back', back);
  on('s-ok', () => choose(current));
  preview(current);
  $('c-' + current).focus({ preventScroll: true });
}

function setupScreen(mode) {
  const back = () => selectScreen(mode, mode === 'vs' ? 'p2' : 'p1');
  const opt = (group, val, label, sel, extra) => `<button class="opt${sel ? ' sel' : ''}" data-g="${group}" data-v="${val}" id="o-${group}-${val}">${label}${extra || ''}</button>`;
  show('setup', `
    <h2>${mode === 'vs' ? MF.byId(pick.p1).name + '  VS  ' + MF.byId(pick.p2).name : mode === 'cup' ? 'TOURNAMENT' : 'SURVIVAL'}</h2>
    <h4>DIFFICULTY</h4>
    <div class="row">${MF.DIFFICULTY.map((d) => opt('difficulty', d.id, d.name.toUpperCase(), prefs.difficulty === d.id, `<small>${d.desc}</small>`)).join('')}</div>
    ${mode === 'vs' ? `<h4>ARENA</h4><div class="row">${MF.STAGES.map((s) => opt('stage', s.id, s.name, prefs.stage === s.id)).join('')}${opt('stage', 'random', 'Random', prefs.stage === 'random')}</div>
    <h4>MATCH LENGTH</h4><div class="row">${[[1, '1 round'], [2, 'Best of 3'], [3, 'Best of 5']].map((r) => opt('rounds', r[0], r[1], prefs.rounds === r[0])).join('')}</div>` : ''}
    <div class="row gap"><button id="s-back">BACK</button><button id="s-go" class="primary">FIGHT!</button></div>`, back);
  ui.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
    Sound.init(); Sound.play('ui');
    const g = b.dataset.g;
    prefs[g] = g === 'rounds' ? Number(b.dataset.v) : b.dataset.v;
    store.set(g, prefs[g]);
    ui.querySelectorAll('.opt[data-g="' + g + '"]').forEach((o) => o.classList.toggle('sel', o === b));
  }));
  on('s-back', back);
  on('s-go', () => startMode(mode));
  focusFirst('s-go');
}

/* ---------- modes ---------- */
const LEVELS = ['easy', 'normal', 'hard', 'nightmare'];
const levelAt = (base, offset) => LEVELS[Math.max(0, Math.min(3, LEVELS.indexOf(base) + offset))];
const randomStage = () => MF.STAGES[Math.floor(Math.random() * MF.STAGES.length)].id;
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function startMode(mode) {
  if (mode === 'vs') {
    run = { mode, stage: prefs.stage === 'random' ? randomStage() : prefs.stage };
    startFight();
  } else if (mode === 'cup') {
    const others = shuffle(MF.FIGHTERS.filter((f) => !f.boss && f.id !== pick.p1).map((f) => f.id));
    if (pick.p1 === 'ashfang') others.pop();
    const stages = shuffle(MF.STAGES.map((s) => s.id));
    run = { mode, index: 0, list: others.slice(0, 5).concat(['ashfang']), stages, base: prefs.difficulty };
    ladderScreen();
  } else {
    run = { mode, wave: 1, hp: null, meter: 0, base: prefs.difficulty, last: null };
    startFight();
  }
}

function cupLevel(i) { return levelAt(run.base, i < 2 ? -1 : i < run.list.length - 1 ? 0 : 1); }

function ladderScreen() {
  if (!fight || !fight.demo) startDemo();
  Sound.setMode('menu');
  const n = run.list.length;
  show('ladder', `
    <h2>THE ROAD TO THE SHOGUN</h2>
    <div class="ladder">${run.list.map((id, i) => {
      const f = MF.byId(id);
      const state = i < run.index ? 'done' : i === run.index ? 'next' : 'todo';
      return `<div class="rung ${state}"><span class="ph" id="l-${i}"></span><b>${f.name}</b><small>${state === 'done' ? 'DEFEATED' : cupLevel(i).toUpperCase()}</small></div>`;
    }).join('')}</div>
    <p class="vs">Fight ${run.index + 1} of ${n}: <b>${MF.byId(pick.p1).name}</b> vs <b>${MF.byId(run.list[run.index]).name}</b></p>
    <div class="row"><button id="l-quit">QUIT</button><button id="l-go" class="primary">FIGHT!</button></div>`, titleScreen);
  run.list.forEach((id, i) => $('l-' + i).appendChild(makePortrait(MF.byId(id), 128, false)));
  on('l-quit', titleScreen);
  on('l-go', startFight);
  focusFirst('l-go');
}

function startFight() {
  let p2, level, stage, rounds = 2, label, p1Hp = null;
  if (run.mode === 'vs') {
    p2 = pick.p2; level = prefs.difficulty; stage = run.stage; rounds = prefs.rounds;
    label = level.toUpperCase();
  } else if (run.mode === 'cup') {
    p2 = run.list[run.index]; level = cupLevel(run.index); stage = run.stages[run.index % run.stages.length];
    label = 'FIGHT ' + (run.index + 1) + '/' + run.list.length + ' · ' + level.toUpperCase();
  } else {
    const boss = run.wave % 5 === 0;
    const pool = MF.FIGHTERS.filter((f) => !f.boss && f.id !== run.last && f.id !== pick.p1);
    p2 = boss ? 'ashfang' : pool[Math.floor(Math.random() * pool.length)].id;
    run.last = p2;
    level = levelAt(run.base, Math.floor((run.wave - 1) / 4));
    stage = randomStage(); rounds = 1; p1Hp = run.hp;
    label = 'WAVE ' + run.wave + ' · ' + level.toUpperCase();
  }
  const match = MF.createMatch({ p1: MF.byId(pick.p1), p2: MF.byId(p2), rounds, time: 60, p1Hp });
  if (run.mode === 'surv') match.f[0].meter = run.meter;
  clearInput();
  if (document.activeElement) document.activeElement.blur();
  fight = {
    demo: false, match, ai: MF.createAI(level), over: false, overT: 0,
    renderer: createRenderer(match, stage, res, { label, touch: touchMode, survival: run.mode === 'surv' ? run.wave : 0 })
  };
  Sound.setMode('fight');
  show('fight', !store.get('seenHint', false) ? `<div class="hint">${touchMode ? 'Stick to move. Tap the buttons to attack. Hold BLOCK to guard.' : 'Move A/D · Jump W · Crouch S · Punch J · Kick K · Heavy U/I · Special L · Super O · Block Space'}</div>` : '');
  store.set('seenHint', true);
  resize();
}

function startDemo() {
  const ids = shuffle(MF.FIGHTERS.map((f) => f.id));
  const match = MF.createMatch({ p1: MF.byId(ids[0]), p2: MF.byId(ids[1]), rounds: 2, time: 60 });
  fight = { demo: true, match, ai0: MF.createAI('hard'), ai: MF.createAI('hard'), over: false, overT: 0, renderer: createRenderer(match, randomStage(), res, { cpuOnly: true }) };
}

function pause() {
  if (screen !== 'fight') return;
  clearInput();
  show('pause', `
    <h2>PAUSED</h2>
    <div class="menu">
      <button id="p-go" class="big primary">RESUME</button>
      <button id="p-help">HOW TO PLAY</button>
      <button id="p-restart">${run.mode === 'surv' ? 'RESTART RUN' : 'RESTART FIGHT'}</button>
      <button id="p-quit">QUIT TO MENU</button>
    </div>`, resume);
  bindPause();
}
function bindPause() {
  on('p-go', resume);
  on('p-help', () => helpScreen(() => { screen = 'fight'; pause(); }));
  on('p-restart', () => { if (run.mode === 'surv') startMode('surv'); else startFight(); });
  on('p-quit', titleScreen);
  focusFirst('p-go');
}
function resume() {
  if (document.activeElement) document.activeElement.blur();
  clearInput();
  show('fight', '');
}

function resultScreen() {
  const m = fight.match, won = m.result.winner === 0;
  const me = MF.byId(pick.p1), foe = m.f[1].def;
  Sound.setMode('menu');
  Sound.play(won ? 'victory' : 'round');
  let title = won ? 'VICTORY' : 'DEFEAT', sub = '', buttons;
  if (run.mode === 'vs') {
    sub = (won ? me.name : foe.name) + ' wins ' + Math.max(...m.result.wins) + ' to ' + Math.min(...m.result.wins);
    buttons = [['REMATCH', startFight, true], ['CHANGE FIGHTERS', () => selectScreen('vs', 'p1')], ['MAIN MENU', titleScreen]];
  } else if (run.mode === 'cup') {
    if (won && run.index === run.list.length - 1) {
      const first = !unlocked;
      unlocked = true;
      store.set('bossUnlocked', true);
      title = 'CHAMPION';
      sub = me.name + ' rules the Moonfang Dojo.' + (first ? ' ASHFANG is now unlocked!' : '');
      buttons = [['MAIN MENU', titleScreen, true]];
    } else if (won) {
      sub = foe.name + ' is down. ' + (run.list.length - run.index - 1) + ' to go.';
      buttons = [['NEXT FIGHT', () => { run.index++; ladderScreen(); }, true], ['QUIT', titleScreen]];
    } else {
      sub = foe.name + ' stopped you at fight ' + (run.index + 1) + '.';
      buttons = [['TRY AGAIN', startFight, true], ['QUIT', titleScreen]];
    }
  } else {
    if (won) {
      run.hp = Math.min(me.hp, m.f[0].hp + Math.round(me.hp * 0.3));
      run.meter = m.f[0].meter;
      title = 'WAVE ' + run.wave + ' CLEARED';
      sub = 'You recovered some health.';
      buttons = [['NEXT WAVE', () => { run.wave++; startFight(); }, true], ['QUIT', titleScreen]];
    } else {
      const beaten = run.wave - 1, best = Math.max(beaten, store.get('best', 0));
      store.set('best', best);
      title = 'GAME OVER';
      sub = 'Waves cleared: ' + beaten + ' · Best: ' + best;
      buttons = [['TRY AGAIN', () => startMode('surv'), true], ['MAIN MENU', titleScreen]];
    }
  }
  show('result', `
    <h2 class="${won ? 'win' : 'lose'}">${title}</h2><p>${sub}</p>
    <div class="row">${buttons.map((b, i) => `<button id="r-${i}" class="${b[2] ? 'primary' : ''}">${b[0]}</button>`).join('')}</div>`, titleScreen);
  // A short delay so held attack keys cannot skip the result.
  const els = [...ui.querySelectorAll('button')];
  els.forEach((e) => { e.disabled = true; });
  buttons.forEach((b, i) => on('r-' + i, b[1]));
  setTimeout(() => { if (screen === 'result') { els.forEach((e) => { e.disabled = false; }); focusFirst('r-0'); } }, 700);
}

/* ---------- loop ---------- */
const STEP = 1000 / 60;
let last = 0, acc = 0, slow = 0, frames = 0, spent = 0, previewT = 0;

function tick() {
  if (!fight) return;
  if (screen === 'pause' || (screen === 'help' && !fight.demo)) return;
  const m = fight.match;
  if (fight.demo) {
    MF.stepMatch(m, fight.ai0.think(m, 0), fight.ai.think(m, 1));
    fight.renderer.update();
    m.events.length = 0;
    if (m.phase === 'over' && ++fight.overT > 60) startDemo();
    return;
  }
  MF.stepMatch(m, screen === 'fight' ? playerInput() : MF.emptyInput(), fight.ai.think(m, 1));
  fight.renderer.update();
  if (touchMode) document.querySelector('.tbtn[data-k="su"]').classList.toggle('ready', m.f[0].meter >= 100);
  for (const e of m.events) {
    if (e.t === 'swing') Sound.play('swing', e.heavy);
    else if (e.t === 'hit') Sound.play('hit', e.heavy);
    else if (e.t === 'super') Sound.play('super');
    else if (e.t === 'shoot') Sound.play('shoot', e.beam);
    else if (e.t === 'special') { if (e.key !== 'su') Sound.play('special'); }
    else if (e.t !== 'matchEnd' && e.t !== 'victory' && e.t !== 'timeup') Sound.play(e.t);
    else if (e.t === 'victory') Sound.play('victory');
  }
  m.events.length = 0;
  if (m.phase === 'over' && !fight.over && screen === 'fight' && ++fight.overT > 20) {
    fight.over = true;
    resultScreen();
  }
}

function drawPreview() {
  const cv = $('preview');
  if (!cv) return;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  if (!previewId) return;
  const def = MF.byId(previewId);
  previewT++;
  c.save();
  c.translate(cv.width / 2, cv.height - 40);
  drawGlow(c, 0, -170, 230, def.c.fx, 0.34);
  c.fillStyle = 'rgba(0,0,0,0.4)';
  c.beginPath(); c.ellipse(0, 4, 110 * def.bulk, 18, 0, 0, 7); c.fill();
  c.scale(1.55, 1.55);
  drawPose(c, def, Assets.atlas[def.id], FR.IDLE, animate({ state: 'idle', t: previewT, side: 0, vx: 0, facing: 1 }, previewT));
  c.restore();
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = last ? Math.min(100, now - last) : STEP;
  last = now;
  if (Math.abs(dt - STEP) < 1) dt = STEP;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) { tick(); acc -= STEP; n++; }
  if (acc >= STEP) acc = 0;
  const frozen = screen === 'pause' || (screen === 'help' && fight && !fight.demo);
  const t0 = performance.now();
  if (fight) {
    ctx.setTransform(canvas.width / 1280, 0, 0, canvas.width / 1280, 0, 0);
    fight.renderer.draw(ctx, frozen ? 1 : acc / STEP, fight.demo);
  }
  if (screen === 'select') drawPreview();
  // If a device cannot keep up, render at a lower resolution.
  spent += performance.now() - t0;
  if (dt > 24) slow++;
  if (++frames >= 120) {
    if ((slow > 45 || spent / frames > 12) && qualityCap > 960) { qualityCap = qualityCap > 1280 ? 1280 : 960; resize(); }
    frames = 0; slow = 0; spent = 0;
  }
}

$('b-pause').addEventListener('click', () => pause());
$('b-mute').addEventListener('click', () => { toggleMute(); $('b-mute').blur(); });
$('b-mute').textContent = Sound.muted ? 'SOUND OFF' : 'SOUND ON';
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

function boot() {
  show('loading', `
    <div class="logo"><span>MOONFANG</span><em>DOJO</em></div>
    <div class="load"><i id="load-bar"></i></div>
    <p class="foot" id="load-note">Loading the dojo...</p>`);
  Assets.load(window.MF_BASE || 'assets/', (k) => { const b = $('load-bar'); if (b) b.style.width = Math.round(k * 100) + '%'; })
    .then(() => { titleScreen(); requestAnimationFrame(frame); })
    .catch((err) => {
      console.error(err);
      $('load-note').innerHTML = 'Some art did not load. <button id="retry">TRY AGAIN</button>';
      $('retry').addEventListener('click', boot);
    });
}
boot();
