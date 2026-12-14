# thornbanner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Rahmanhaq/thornbanner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Rahmanhaq/thornbanner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**THORNBANNER** — hold the hedge line. A complete turn-based tactics campaign in the browser: six named company members, eight maps that end under rain, fog, wind and storm, and terrain that is the plan.

- **8 campaign maps** — The Hedge Line to The Thorn Tyrant: rout the raiders, hold the ford, save the village, hold the hill, kill the boss. Medals by par turns, glory score, company HP carries between maps.
- **6 unit classes** with silhouettes you can tell apart (Lancer, Archer, Sapper, Banneret, Chirurgeon, Thornwarden), each with an active ability built to combine: the banner aura feeds the charge, the sapper burns the hedge the archer shoots around, the warden roots what the surgeon cannot out-heal.
- **4 enemy kinds + a boss** with distinct brains: raiders charge, skirmishers hunt the wounded, crossbows keep distance and take cover, brutes walk at your toughest, the Tyrant goes for the banner — and at half health **THORNS AWAKEN**: +2 damage, +1 range.
- **Weather on every map**: rain drowns bowstrings (-10% bow hit), fog eats long shots, high wind bends arrows but feeds melee, the final storm makes everyone sloppy and crits likelier — all priced into the preview, all visible over the board.
- **Enemy intent telegraphs** (👁, toggle I): crimson dashed arrows show whom each foe's brain means to strike next turn and for how much — computed by the real AI, lethal strikes flagged ☠ — so you move the target, root the attacker, or kill it first.
- **Combo chains**: kills and abilities in one player turn build a combo; each link adds +1 damage to the next strike (max +3), so activation order is a plan.
- **Secondary objectives** (+50 glory, ★ on the campaign map), **mid-battle reinforcements** that march in from the edge, and a **memorial wall** where the fallen stay carved between sessions.
- **Terrain that changes the plan**: thorn hedge +25% evade, village +20% and mends, high ground +1 bow range, mud that eats movement, rivers crossed only at fords, thorn walls that block arrows.
- **A readable turn order ribbon**, blue movement tiles, translucent red weapon-range wash that never hides the board, and an honest **damage preview** before you commit — damage, hit %, crit, counterattack, and why. Misses explain themselves ("MISS — 71% vs Thorn Hedge cover").
- Flanking, counterattacks, undo-move, battle log, floating damage, synthesised WebAudio, skirmish mode, keyboard (Tab/Space/Esc/arrows) and mouse.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` in desktop Chrome — static files, no network, no assets; all art is canvas vector and all sound is WebAudio.

## How it is built

- `game/src/board-and-terrain.js` — grid, terrain rules, Dijkstra movement fields, sight lines, range overlays.
- `game/src/unit-classes.js` — six company classes, four enemy kinds, the Thorn Tyrant.
- `game/src/campaign-maps.js` — the eight maps and their objectives.
- `game/src/damage-preview.js` — honest combat maths: preview equals the roll, miss reasons included.
- `game/src/enemy-ai.js` — per-kind target preference and tile scoring.
- `game/src/render-board.js` — terrain and unit-silhouette canvas art.
- `game/src/main.js` — screens, turn flow, abilities, animations, staged screenshots (`?shot=cover|title|campaign|climax`), autotest (`?autotest=1`).
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`.

MIT licensed. An original game: its own idea, art, sounds and names.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
