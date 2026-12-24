const MF = {};
MF.W = 1280;
MF.H = 720;
MF.GROUND = 630;
MF.HALF = 780; // stage half width in world units

MF.FIGHTERS = [
  {
    id: 'kaze', name: 'KAZE', species: 'Red Panda', weaponName: 'Bo Staff', style: 'All-rounder',
    height: 222, face: [0.59, 0.15],
    hp: 1000, walk: 4.8, jump: 17.5, power: 0.98, scale: 1.0, bulk: 1.0, reach: 1.09,
    head: 'panda', weapon: 'staff', tail: 'ring',
    c: { skin: '#d4571f', light: '#fbe9cf', dark: '#5a2413', cloth: '#2c3154', cloth2: '#1d2140', accent: '#ff8a2a', fx: '#ffb340' },
    sp1: { type: 'projectile', name: 'Ember Orb', speed: 9.5, size: 26, dmg: 85 },
    sp2: { type: 'rising', name: 'Sky Vault' },
    sup: { type: 'rushSuper', name: 'Comet Cyclone' },
    stats: { power: 3, speed: 3, reach: 4 },
    bio: 'Calm rooftop guardian. Long staff, honest fundamentals.'
  },
  {
    id: 'vex', name: 'VEX', species: 'Axolotl', weaponName: 'War Fans', style: 'Zoner',
    height: 214, face: [0.52, 0.18],
    hp: 980, walk: 5.2, jump: 18, power: 1.0, scale: 0.95, bulk: 0.9, reach: 1.04,
    head: 'axolotl', weapon: 'fans', tail: 'fin',
    c: { skin: '#f47fb0', light: '#ffd3e4', dark: '#8d2f62', cloth: '#14615f', cloth2: '#0d4343', accent: '#39e6d2', fx: '#4ff5e4' },
    sp1: { type: 'projectile', name: 'Tide Ring', speed: 7, size: 36, dmg: 90 },
    sp2: { type: 'slide', name: 'Splash Slide' },
    sup: { type: 'beamSuper', name: 'Maelstrom' },
    stats: { power: 2, speed: 4, reach: 3 },
    bio: 'Smiles while drowning you in water magic. Keeps her distance.'
  },
  {
    id: 'bronk', name: 'BRONK', species: 'Rhino', weaponName: 'Iron Gauntlets', style: 'Bruiser',
    height: 244, face: [0.48, 0.18],
    hp: 1090, walk: 3.9, jump: 16, power: 1.13, scale: 1.08, bulk: 1.34, reach: 1.02,
    head: 'rhino', weapon: 'gauntlets', tail: 'none',
    c: { skin: '#8d93a6', light: '#c3c8d6', dark: '#414659', cloth: '#6b1f26', cloth2: '#48141a', accent: '#ffd23f', fx: '#ffcf4d' },
    sp1: { type: 'rush', name: 'Horn Charge' },
    sp2: { type: 'quake', name: 'Quake Stomp' },
    sup: { type: 'rushSuper', name: 'Stampede' },
    stats: { power: 5, speed: 2, reach: 3 },
    bio: 'A wall with opinions. Slow, but every hit hurts.'
  },
  {
    id: 'sable', name: 'SABLE', species: 'Raven', weaponName: 'Kama Sickle', style: 'Trickster',
    height: 226, face: [0.55, 0.19],
    hp: 990, walk: 5.4, jump: 19, power: 1.06, scale: 1.0, bulk: 0.88, reach: 1.1,
    head: 'raven', weapon: 'kama', tail: 'feathers',
    c: { skin: '#3a3553', light: '#f0b732', dark: '#17142a', cloth: '#4b2a7b', cloth2: '#32195a', accent: '#b77bff', fx: '#c493ff' },
    sp1: { type: 'projectile', name: 'Feather Fang', speed: 14, size: 15, dmg: 68 },
    sp2: { type: 'rising', name: 'Night Talon' },
    sup: { type: 'rushSuper', name: 'Murder Storm' },
    stats: { power: 2, speed: 5, reach: 3 },
    bio: 'Fast, high-jumping and never where you swung.'
  },
  {
    id: 'pip', name: 'PIP', species: 'Tree Frog', weaponName: 'Nunchaku', style: 'Acrobat',
    height: 208, face: [0.52, 0.14],
    hp: 1000, walk: 5.0, jump: 20, power: 1.03, scale: 0.9, bulk: 0.94, reach: 1.08,
    head: 'frog', weapon: 'nunchaku', tail: 'none',
    c: { skin: '#53c43a', light: '#e4f59b', dark: '#1f5a22', cloth: '#1f4f8f', cloth2: '#153866', accent: '#ff4d5e', fx: '#a6ff5c' },
    sp1: { type: 'reach', name: 'Tongue Lash' },
    sp2: { type: 'leap', name: 'Moon Leap' },
    sup: { type: 'beamSuper', name: 'Croak Cannon' },
    stats: { power: 2, speed: 4, reach: 5 },
    bio: 'Bounces everywhere. The tongue reaches further than you think.'
  },
  {
    id: 'nyx', name: 'NYX', species: 'Lynx', weaponName: 'Steel Claws', style: 'Rushdown',
    height: 222, face: [0.52, 0.2],
    hp: 1070, walk: 5.7, jump: 17.5, power: 1.14, scale: 0.98, bulk: 0.95, reach: 1.06,
    head: 'lynx', weapon: 'claws', tail: 'short',
    c: { skin: '#c79a5b', light: '#f7e8c9', dark: '#5c3d1e', cloth: '#1f2a33', cloth2: '#141c23', accent: '#3fd0ff', fx: '#6fdcff' },
    sp1: { type: 'rush', name: 'Claw Dash' },
    sp2: { type: 'rising', name: 'Crescent Kick' },
    sup: { type: 'rushSuper', name: 'Thousand Cuts' },
    stats: { power: 3, speed: 5, reach: 2 },
    bio: 'In your face and staying there.'
  },
  {
    id: 'ashfang', name: 'ASHFANG', species: 'Wolf Shogun', weaponName: 'Katana', style: 'Boss',
    height: 256, face: [0.58, 0.18],
    hp: 1100, walk: 5.0, jump: 17.5, power: 1.06, scale: 1.1, bulk: 1.15, reach: 1.16,
    head: 'wolf', weapon: 'katana', tail: 'bushy', boss: true,
    c: { skin: '#6c6f7d', light: '#c9ccd6', dark: '#262833', cloth: '#1a1a22', cloth2: '#0f0f15', accent: '#ff2d4a', fx: '#ff3b57' },
    sp1: { type: 'projectile', name: 'Blood Moon', speed: 11, size: 32, dmg: 95 },
    sp2: { type: 'rising', name: 'Shogun Ascent' },
    sup: { type: 'beamSuper', name: 'Eclipse' },
    stats: { power: 5, speed: 4, reach: 5 },
    bio: 'Master of the Moonfang clan. Beat the tournament to face him.'
  }
];
MF.byId = (id) => MF.FIGHTERS.find((f) => f.id === id);

MF.STAGES = [
  { id: 'rooftop', name: 'Moonlit Rooftop' },
  { id: 'market', name: 'Lantern Market' },
  { id: 'shrine', name: 'Blossom Shrine' },
  { id: 'foundry', name: 'Ember Foundry' }
];

MF.DIFFICULTY = [
  { id: 'easy', name: 'Easy', desc: 'Slow reactions, rarely blocks.' },
  { id: 'normal', name: 'Normal', desc: 'A fair fight.' },
  { id: 'hard', name: 'Hard', desc: 'Blocks, punishes and anti-airs.' },
  { id: 'nightmare', name: 'Nightmare', desc: 'Very fast. Very rude.' }
];
