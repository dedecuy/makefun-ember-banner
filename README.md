# makefun-ember-banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dedecuy/makefun-ember-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dedecuy/makefun-ember-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ember Banner** — a complete turn-based tactics campaign in the browser.
Lead Mara's banner-company across three ember-lit border forts: rout the
raiders at Ember Ford, seize the Gate of Cinders, then break the Pyre
Warden — or hold the fort line until dawn. If Mara falls, the banner falls.

## How it plays

- **Grid tactics:** a 12×9 battlefield with plains, roads, forests
  (+2 Def / +20 Avo), hills (+1 Def, +15 Avo, +1 range and +10 hit for
  ranged units), rivers and bridges, walls, and healing forts and a gate.
  Blue tiles show a unit's movement (Dijkstra over terrain costs, enemies
  block, allies can be passed through), red tiles its attack range, and a
  dotted path previews the route. Esc undoes a move before the unit acts.
- **Six heroes, five classes:** Blade, Spear (+6 vs riders), Archer
  (range 2–3, no close counter), Ember Mage (range 1–2, splash damage)
  and Mender (heals allies), plus a second Blade. Enemies field raiders,
  lancers, brutes, bowmen, hexers, ash riders, cultist healers and the
  Pyre Warden boss.
- **Real combat math:** weapon triangle (Sword ▸ Axe ▸ Spear ▸ Sword,
  ±2 damage / ±15 hit), hit and crit chances, counterattacks, double
  strikes when outspeeding a foe by 4+, terrain bonuses, and a forecast
  panel showing damage / hit / crit both ways before you commit.
- **Enemy AI:** foes pathfind to the best tile-and-target by expected
  damage, kill and counter risk; archers keep their distance, cultists
  heal the wounded (the boss first), gate guards hold position until you
  come close, and the Warden presses the attack. A danger-zone toggle (R)
  paints every tile the enemy can strike.
- **Campaign:** three chapters with different objectives (rout / seize /
  defeat the boss or survive 8 turns), intro and outro text, XP and
  level-ups with class growths carried between chapters, vulnery items,
  Story / Banner / Ember difficulties, victory/defeat and campaign-complete
  screens with turns, fallen and MVP, and progress + mute saved locally.
- **Presentation:** everything is drawn in canvas (procedural terrain,
  animated river and braziers, distinct class silhouettes, HP bars, level
  badges, attack lunges, arrows and fireballs, damage numbers, particles,
  phase banners, a turn-order sidebar) and every sound is synthesised
  WebAudio, including a quiet music loop. No image or audio files, no
  network requests.
- **Controls:** mouse, or arrows/WASD cursor, Enter/Z confirm, Esc/X
  cancel/undo, Tab cycle units, Space end turn, R danger zone, M mute,
  H help.

## Run it

```sh
# play in a desktop browser (any static server works)
python3 -m http.server 8080 --directory game
# then open http://localhost:8080

# headless engine tests (333 checks: movement, combat, AI, full battles)
node tests/test-game.mjs

# build the make.fun dossier (copies game/ + screenshots/, writes dossier.json)
MAKEFUN_OUTPUT_DIR=/tmp/ember-out node main.ts
```

The rules engine (`game/src/engine.js`) is pure and DOM-free; the UI
(`game/src/main.js`) and synthesised audio (`game/src/audio.js`) sit on
top of it. Screenshot states are reproducible via `?shot=cover|combat|
campaign|victory&seed=7` (see `shots.json`).

## License

MIT — see `LICENSE`. All names, art and sound are original.
