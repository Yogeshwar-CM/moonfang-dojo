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
| Punch / kick | J / K | PUNCH / KICK |
| Heavy punch / heavy kick | U / I | H.PUNCH / H.KICK |
| Special 1 / special 2 | L / S + L | SPECIAL / down + SPECIAL |
| Super (full meter) | O | SUPER |
| Block | Space, or hold away | BLOCK, or hold away |
| Throw (up close) | toward or away + U | stick sideways + H.PUNCH |
| Pause | Esc or P | II button |

## Development
No dependencies. Code lives in `src/`, and `index.html` is generated from it.

```sh
node build.js      # rebuild index.html
node test/sim.js   # simulate hundreds of fights and check for bugs
```

All characters, art, stages and music are original and drawn or synthesised in code.
