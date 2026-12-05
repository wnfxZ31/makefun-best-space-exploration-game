# makefun-best-space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/wnfxZ31/makefun-best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/wnfxZ31/makefun-best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Starlight Salvage is an original 2D space exploration game for the browser: pilot a salvage tug across a star map, scan planets and derelicts, and balance fuel against salvage. Collect all 6 Star Charts and reach the Far Beacon to win — run out of fuel and the run is lost.

## Run it

```sh
node serve.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xa2z3p07&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>

## How to play

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | fly the tug |
| `E` | scan the nearest planet or derelict |
| Mouse | click to steer / interact |

The HUD tracks fuel, cargo, Star Charts found, and a log of what your scans turn up. Fuel is spent on every burn, so plan each leg — salvage refills the hold, not the tank.

**The goal:** collect **6 Star Charts** and reach the **Far Beacon** before your fuel runs out.

## Project layout

```
game/           the playable game (index.html + src/*.js), loaded as classic scripts
screenshots/    four renders of the game, the first by name the cover
vendor/         make.fun's dossier library, copied unchanged
main.ts         copies game/ and screenshots/ to the output directory and writes dossier.json
serve.ts        a small static server for game/, for playing locally
```

## Hand in / dossier

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game/`, `out/screenshots/` and a `makefun/dossier/v1`
`out/dossier.json` built with `buildDossier` and the grader's caps. In the
grader's container `MAKEFUN_OUTPUT_DIR` can be left unset and `/output` is used.

## Screenshots

| | |
| --- | --- |
| ![Title](screenshots/01-title.jpg) | ![Play](screenshots/02-play.jpg) |
| ![Explore](screenshots/03-explore.jpg) | ![Win](screenshots/04-win.jpg) |

## License

MIT. See [LICENSE](LICENSE).
