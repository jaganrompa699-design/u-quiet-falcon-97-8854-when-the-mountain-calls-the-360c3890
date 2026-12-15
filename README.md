# When the Mountain Calls: The ASCII Roguelike

[![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/jaganrompa699-design/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/jaganrompa699-design/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)

An original desktop-browser ASCII roguelike. One adventurer `@` crosses a seeded
mountain pass of **nine connected regions**, one keyboard turn at a time. Each seed
sets exactly one quest — recover the Sun Relic, break the winter curse, or drive out
the Beast — with a true clue, gear that opens the danger ahead, and a pass that
changes behind you for the journey home. Death ends the run.

## The tactical heart

Every foe telegraphs its intent — strike, charge lane, steal, throw, phase — and the
**YOUR MOVE** panel spells out real options with predicted outcomes computed from the
ground you stand on: shove a wolf skidding across ice, sidestep a goat's lit charge
lane so it crashes into rock, throw a stone whose clatter distracts the pack, brace
against a known strike, take scree high ground, flare the lantern at wraiths.

Gear gates the pass: Crampons for thin ice, a Rope for scree, a Lantern for the
Hollow Dark, the Ember Pick for the shrine's ice door, a Storm Cloak for thorn and
storm. Finish the quest and the pass changes: avalanche rubble chokes old paths,
rivers freeze into new crossings, campfires die, wraiths hunt, warmth drains.

## Play

```sh
node serve.ts   # then open http://localhost:8080  (offline, no network requests)
```

Move with arrows/WASD/hjkl · `1` shove · `2` throw stone · `3` brace · `4` lantern
flare · `5` eat · `.` wait · `E` interact · `N` new seed · `R` retry after the end.
Add `?seed=1234` for a shared pass.

## Layout

- `game/index.html` — page, layout, credits (original ASCII art & code, no external assets)
- `game/src/rng.js` — deterministic seeded randomness
- `game/src/world.js` — nine seeded regions, quest, gear placement, the changed pass
- `game/src/actors.js` — enemy types and telegraphed intents
- `game/src/combat.js` — turns, terrain, shove/throw/brace/flare, predicted choices
- `game/src/render.js` — ASCII map and decision panels
- `game/src/main.js` — keyboard wiring and screenshot poses
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed. Original work; no forks, ports, libraries or borrowed art.
