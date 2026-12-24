/* All sound is synthesised with WebAudio, so there is nothing to download. */
const Sound = (() => {
  let ac = null, master, sfxBus, musicBus, noise, timer = null, step = 0, nextT = 0, muted = false, mode = 'menu';

  function init() {
    if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { return; }
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp); comp.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.75; sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    nextT = ac.currentTime + 0.1;
    timer = setInterval(schedule, 40);
  }

  function tone(type, f0, f1, dur, vol, when, bus) {
    const o = ac.createOscillator(), g = ac.createGain(), t = when || ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(type, f0, f1, dur, vol, when, bus, q) {
    const s = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain(), t = when || ac.currentTime;
    s.buffer = noise;
    flt.type = type; flt.Q.value = q || 1;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(bus || sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  const SFX = {
    swing: (heavy) => hiss('bandpass', heavy ? 600 : 1100, heavy ? 2400 : 3400, heavy ? 0.16 : 0.09, 0.22, 0, null, 2),
    hit: (heavy) => {
      tone('sine', heavy ? 160 : 230, 40, heavy ? 0.22 : 0.11, heavy ? 0.9 : 0.55);
      hiss('lowpass', heavy ? 3000 : 4200, 300, heavy ? 0.16 : 0.08, heavy ? 0.7 : 0.45);
      if (heavy) tone('square', 90, 45, 0.12, 0.25);
    },
    block: () => { tone('square', 720, 480, 0.06, 0.18); hiss('highpass', 2600, 2000, 0.08, 0.3); },
    jump: () => tone('sine', 220, 480, 0.11, 0.14),
    land: () => hiss('lowpass', 500, 120, 0.09, 0.3),
    thud: () => { tone('sine', 100, 34, 0.24, 0.6); hiss('lowpass', 800, 100, 0.2, 0.35); },
    shoot: (beam) => { tone('sawtooth', beam ? 90 : 420, beam ? 420 : 140, beam ? 0.6 : 0.24, 0.22); hiss('bandpass', 800, 3000, beam ? 0.6 : 0.2, 0.25); },
    special: () => tone('triangle', 300, 900, 0.18, 0.25),
    super: () => { [262, 330, 392, 523].forEach((f, i) => tone('sawtooth', f, f * 2, 0.55, 0.13, ac.currentTime + i * 0.05)); hiss('bandpass', 200, 5000, 0.6, 0.35); },
    clash: () => { tone('square', 500, 120, 0.2, 0.25); hiss('highpass', 1800, 900, 0.2, 0.35); },
    bounce: () => { tone('sine', 120, 36, 0.2, 0.7); hiss('lowpass', 900, 120, 0.16, 0.4); },
    wall: () => { tone('sine', 90, 30, 0.35, 0.95); hiss('lowpass', 2200, 100, 0.3, 0.7); tone('square', 140, 60, 0.16, 0.2); },
    dash: () => hiss('bandpass', 500, 1600, 0.13, 0.3, 0, null, 1.4),
    grab: () => hiss('lowpass', 1500, 400, 0.1, 0.45),
    quake: () => { tone('sine', 80, 28, 0.4, 0.9); hiss('lowpass', 600, 80, 0.35, 0.6); },
    ko: () => { tone('sine', 140, 28, 0.9, 1); hiss('lowpass', 2500, 80, 0.8, 0.7); tone('sawtooth', 220, 55, 0.6, 0.2); },
    round: () => { [196, 294, 392].forEach((f) => tone('triangle', f, f * 0.98, 0.9, 0.22)); },
    fight: () => { tone('square', 392, 392, 0.1, 0.2); tone('square', 587, 587, 0.28, 0.2, ac.currentTime + 0.1); },
    victory: () => [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f, 0.4, 0.22, ac.currentTime + i * 0.11)),
    ui: () => tone('triangle', 660, 880, 0.07, 0.18),
    hover: () => tone('sine', 520, 560, 0.04, 0.08)
  };

  // Original pentatonic groove: taiko, bass and a plucked melody.
  const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
  const note = (n, oct) => 110 * Math.pow(2, (n + 12 * (oct || 0)) / 12);
  const BASS = [0, 0, 0, 0, -2, -2, -4, -5];
  const LEAD = [4, -1, 5, -1, 3, 4, -1, 2, 1, -1, 2, -1, 3, -1, 0, -1, 4, -1, 6, -1, 5, 4, -1, 3, 2, -1, 1, -1, 0, -1, -1, -1];

  function schedule() {
    if (!ac || ac.state !== 'running') return;
    const spb = 60 / (mode === 'fight' ? 128 : 96) / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.02;
    while (nextT < ac.currentTime + 0.18) {
      const s = step % 16, bar = Math.floor(step / 16);
      if (mode === 'fight') {
        if (s === 0 || s === 6 || s === 8 || (s === 14 && bar % 2)) tone('sine', 120, 42, 0.2, 0.8, nextT, musicBus);
        if (s === 4 || s === 12) hiss('bandpass', 1800, 900, 0.12, 0.45, nextT, musicBus);
        if (s % 2 === 0) hiss('highpass', 7000, 6000, 0.03, 0.14, nextT, musicBus);
      } else if (s === 0) tone('sine', 90, 40, 0.3, 0.5, nextT, musicBus);
      if (s % 2 === 0) {
        const root = BASS[(bar * 2 + Math.floor(s / 8)) % 8];
        tone('triangle', note(root, -1), note(root, -1), spb * 1.7, s % 4 === 0 ? 0.55 : 0.3, nextT, musicBus);
      }
      const l = LEAD[step % 32];
      if (l >= 0 && (mode === 'fight' ? bar % 4 >= 1 : s % 4 === 0)) {
        tone('square', note(SCALE[l], 1), note(SCALE[l], 1) * 0.995, spb * 1.6, mode === 'fight' ? 0.07 : 0.05, nextT, musicBus);
        tone('triangle', note(SCALE[l], 2), note(SCALE[l], 2), spb, 0.06, nextT + 0.004, musicBus);
      }
      nextT += spb;
      step++;
    }
  }

  return {
    init,
    play(name, arg) { if (ac && ac.state === 'running' && !muted && SFX[name]) SFX[name](arg); },
    setMode(m) { if (m !== mode) { mode = m; step = 0; } },
    setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.8; },
    get muted() { return muted; },
    suspend() { if (ac && ac.state === 'running') ac.suspend(); },
    resume() { if (ac && ac.state === 'suspended') ac.resume(); }
  };
})();
