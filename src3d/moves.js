// Which captured motion plays for each fight state, per fighter.
const BASE = {
  idle: 'idle_guard', walkF: 'walk_fwd', walkB: 'walk_back', dash: 'dash_fwd', backdash: 'dash_back', crouch: 'crouch_idle', jump: 'jump_up', flip: 'jump_flip', land: 'land', block: 'block_high', blockLow: 'block_low',
  lp: 'jab', lk: 'front_kick_quick', hp: 'cross_heavy', hk: 'roundhouse_head', clp: 'crouch_jab', clk: 'crouch_low_kick', chp: 'uppercut', chk: 'leg_sweep', jlp: 'air_punch', jlk: 'air_kick', jhp: 'air_punch', jhk: 'air_spin_kick',
  projectile: 'cast_projectile', rising: 'rising_uppercut', rush: 'shoulder_charge', slide: 'slide_tackle', reach: 'cast_projectile', quake: 'ground_stomp', leap: 'ground_slam', rushSuper: 'flurry', beamSuper: 'cast_beam',
  throw: 'throw_grab', thrown: 'thrown', hitHead: 'hit_head_light', hitHeavy: 'hit_head_heavy', hitBody: 'hit_body', hitLow: 'hit_low', fall: 'knockback_fall', lying: 'lying_back', getup: 'getup', ko: 'ko_fall', intro: 'intro_bow', win: 'win_fist_pump', lose: 'lose_kneel'
};
export const MOVES = {
  kaze: { idle: 'idle_staff', lp: 'staff_poke', hp: 'staff_swing_heavy', hk: 'spin_kick', chk: 'staff_sweep_low', rushSuper: 'staff_spin', intro: 'intro_bow', win: 'win_bow' },
  vex: { idle: 'idle_light', lp: 'claw_swipe_quick', hp: 'hook_heavy', lk: 'side_kick', intro: 'intro_taunt', win: 'win_arms_crossed' },
  bronk: { idle: 'idle_heavy', hp: 'hook_heavy', lk: 'side_kick', jhk: 'air_stomp', intro: 'intro_crack_knuckles', win: 'win_fist_pump' },
  sable: { idle: 'idle_low', lp: 'kama_slash', hp: 'claw_double_slash', hk: 'spin_kick', rising: 'spin_kick', intro: 'intro_taunt', win: 'win_arms_crossed' },
  pip: { idle: 'idle_light', hk: 'spin_kick', hp: 'elbow', intro: 'intro_taunt', win: 'win_flip' },
  nyx: { idle: 'idle_low', lp: 'claw_swipe_quick', hp: 'claw_double_slash', rising: 'spin_kick', rush: 'sword_thrust', intro: 'intro_crack_knuckles', win: 'win_fist_pump' },
  ashfang: { idle: 'idle_sword', lp: 'sword_slash_quick', hp: 'sword_slash_heavy', chp: 'sword_rising', clp: 'crouch_jab', projectile: 'sword_slash_heavy', rising: 'sword_rising', intro: 'intro_taunt', win: 'win_arms_crossed' }
};
export const FALLBACK = { idle_staff: 'idle_guard', idle_sword: 'idle_guard', idle_heavy: 'idle_guard', idle_low: 'idle_guard', idle_light: 'idle_guard', block_low: 'crouch_idle', jump_flip: 'jump_up', land: 'idle_guard', side_kick: 'front_kick_quick', spin_kick: 'roundhouse_head', elbow: 'cross_heavy', hook_heavy: 'cross_heavy',
  staff_poke: 'jab', staff_swing_heavy: 'cross_heavy', staff_sweep_low: 'leg_sweep', claw_swipe_quick: 'jab', claw_double_slash: 'cross_heavy', kama_slash: 'jab', sword_slash_quick: 'jab', sword_slash_heavy: 'cross_heavy', sword_rising: 'uppercut', air_spin_kick: 'air_kick', air_stomp: 'air_kick',
  cast_projectile: 'cross_heavy', cast_beam: 'cast_projectile', rising_uppercut: 'uppercut', shoulder_charge: 'dash_fwd', slide_tackle: 'leg_sweep', ground_stomp: 'uppercut', ground_slam: 'air_punch', flurry: 'cross_heavy', throw_grab: 'cross_heavy', thrown: 'knockback_fall', hit_body: 'hit_head_light', hit_low: 'hit_head_light', ko_fall: 'knockback_fall',
  intro_bow: 'idle_guard', intro_taunt: 'idle_guard', intro_crack_knuckles: 'idle_guard', win_fist_pump: 'idle_guard', win_bow: 'idle_guard', win_arms_crossed: 'idle_guard', win_flip: 'idle_guard', lose_kneel: 'crouch_idle', dash_fwd: 'walk_fwd', dash_back: 'walk_back', jump_up: 'idle_guard' };
export const moveName = (id, key) => (MOVES[id] && MOVES[id][key]) || BASE[key];
export const ALL = BASE;
// Limb that lands the hit, used to stretch the lunge to the opponent and to draw trails.
export const LIMB = { jab: 'HandL', cross_heavy: 'HandR', hook_heavy: 'HandR', elbow: 'ForeR', front_kick_quick: 'FootR', side_kick: 'FootR', roundhouse_head: 'FootR', spin_kick: 'FootR', crouch_jab: 'HandL', crouch_low_kick: 'FootR', uppercut: 'HandR', leg_sweep: 'FootR', air_punch: 'HandR', air_kick: 'FootR', air_stomp: 'FootR', air_spin_kick: 'FootR',
  sword_slash_quick: 'HandR', sword_slash_heavy: 'HandR', sword_thrust: 'HandR', sword_rising: 'HandR', staff_poke: 'HandR', staff_swing_heavy: 'HandR', staff_sweep_low: 'HandR', staff_spin: 'HandR', claw_swipe_quick: 'HandR', claw_double_slash: 'HandR', kama_slash: 'HandR', rising_uppercut: 'HandR', flurry: 'HandR', shoulder_charge: 'ArmL', slide_tackle: 'FootR', ground_slam: 'HandR', ground_stomp: 'FootR', cast_projectile: 'HandR', cast_beam: 'HandR', throw_grab: 'HandR' };
