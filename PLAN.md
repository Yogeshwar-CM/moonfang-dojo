# Moonfang Dojo: game plan

Original 2D fighter: mutant-animal ninjas. No third-party characters, art or music.

## Modes
- Versus: pick your fighter, the opponent, the stage and difficulty. Best of 3.
- Tournament: 6 fights, getting harder, ending in a boss.
- Survival: endless bots, health carries over.

## Fighters
Kaze (red panda, staff), Vex (axolotl, fans), Bronk (rhino, gauntlets), Sable (raven, sickle),
Pip (frog, nunchaku), Nyx (lynx, claws), boss Ashfang (wolf, katana).

## Fighting system
Punch, kick, heavy punch, heavy kick, 2 specials, 1 super, block, throw, sweeps, anti-airs,
jump attacks, combos with damage scaling, hit-stop, KO slow motion.

## Difficulty
Easy, Normal, Hard, Nightmare: reaction time, blocking, anti-air, punishing, combos.
The bot presses the same buttons as a player (no cheating stats).

## Tech
- One self-contained HTML file, no downloads. Canvas 2D.
- Fixed 60 updates per second with smooth in-between drawing.
- Skeleton-animated vector characters (sharp on any screen), portraits from the same art.
- Sound and music synthesised in the browser.
- Keyboard and touch.

## Quality gates
1. Headless simulation of thousands of fights: no crashes, no stuck states, no out-of-bounds.
2. Harder bots must beat easier bots.
3. Real browser play-through of every screen and mode.
