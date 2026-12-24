# Moonfang Dojo

A 2D ninja fighting game that runs in the browser. Pick a mutant-animal fighter and take on the bots.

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

## How it looks and feels
- Painted sprites (16 poses per fighter) and painted arenas with depth scrolling.
- Momentum walking, dashes, juggles, ground and wall bounces, counter hits.

## Development
No dependencies to play or build. Code lives in `src/`, and `index.html` is generated from it.

```sh
node build.js      # rebuild index.html
node test/sim.js   # simulate hundreds of fights and check for bugs
python3 tools/slice.py  # only after changing art-source/ (needs pillow, numpy, scipy)
```

All characters and arenas are original. Their art was generated with an AI image model and cut into sprites by `tools/slice.py`. Music and sound effects are synthesised in code.
