# Moonfang Dojo

A 3D ninja fighting game that runs in the browser. Pick a mutant-animal fighter and take on the bots.

**Play: https://yogeshwar-cm.github.io/moonfang-dojo/**

## Modes
- **1 vs 1:** choose your fighter, opponent, arena, match length and difficulty.
- **Tournament:** six fights with rising difficulty and a boss at the end.
- **Survival:** endless bots, your health carries over.

Difficulty levels: Easy, Normal, Hard, Nightmare.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move / jump / crouch | A D / W / S or arrows | Left stick |
| Dash / backstep | tap A or D twice | flick the stick twice |
| Punch / kick | J / K | PUNCH / KICK |
| Heavy punch / heavy kick | U / I | H.PUNCH / H.KICK |
| Special 1 / special 2 | L / S + L | SPECIAL / down + SPECIAL |
| Super (full meter) | O | SUPER |
| Block | Space, or hold away | BLOCK, or hold away |
| Throw (up close) | toward or away + U | stick sideways + H.PUNCH |
| Pause | Esc or P | II button |

## Graphics
Real-time 3D in WebGL 2, no plug-ins:
- **Fighters:** sculpted models with colour, normal, roughness, metal and ambient-occlusion maps, light that bleeds through skin and ears (subsurface scattering), layered fur, rim light, wetness, springy tails, ribbons and sashes.
- **Arenas:** scanned materials with procedural noise for dirt, moss and wet patches, planar reflections, puddles with rain rings, shallow water with caustics, soft directional shadows, volumetric fog and light shafts.
- **Lens:** HDR light, bloom, screen-space ambient occlusion, depth of field, film grade, heat haze and shock waves.
- **Motion:** captured-style fight motions, re-timed to the exact hit frames, blended with inertia, with body lean, hit recoil, floor contact and strikes that reach the opponent.

The picture quality adapts to the device. You can also fix it to high, medium or low in the menu.

The live page counts visits and fights started anonymously with GoatCounter, with no cookies.

## Development
```sh
npm install        # three.js and esbuild
node build.js      # rebuild index.html
node test/sim.js   # simulate hundreds of fights and check the rules for bugs
```
- `src/`: fight rules, bots, menus, sound. `src3d/`: renderer, fighters, animation, effects, arenas.
- `tools/`: the offline steps that turn a sculpt into a game fighter (bake, rig, paint) and pack motions.
- `index.html` is generated.

## Credits
Characters and arenas are original designs. See [CREDITS.md](CREDITS.md) for the tools and free materials used.
