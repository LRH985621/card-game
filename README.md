# Ember & Tide

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/LRH985621/card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/LRH985621/card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An original duelling card game for make.fun's “Make the best card game” bounty. Two lantern-keepers face each other across a brass-trimmed table; each holds 24 lantern-light and a 24-card deck. Burn the other lantern down to zero before yours gutters out.

## How to play

- **Click a glowing card** in your hand to play it; spells then ask for a glowing target. Click a glowing minion, then what it should strike.
- **Energy** grows by one each turn (◆ gems beside your lantern). Cards cost 0–6.
- **Four suits**, told apart by colour and shape: ▲ **Ember** burns, ● **Tide** heals and draws, ■ **Stone** guards, ◆ **Gale** strikes fast and poisons.
- Keywords: **Rush** attacks at once, **Guard** must be attacked first, **Shield** ignores the first hit, **Poison** destroys any minion it wounds, **Frozen** minions sit out a turn.
- **Kindling** — the second and later cards of one suit in a turn cost 1 less, so committing to a suit's plan beats playing whatever glows.
- **Opening mulligan** — keep your five cards or shuffle them back and redraw, once.
- **Lantern Flare** — once a turn, 2◆ for 1 damage anywhere. The last point is a decision, not an accident.
- When a deck runs dry, **fatigue** burns its keeper for 1, then 2, then 3…
- Keyboard: **1–8** play a card, **←/→** browse, **Enter** confirm, **Space** end turn, **F** flare, **M** mute, **R** new duel, **Esc** cancel.
- Three difficulties (foe lantern 20 / 24 / 25, the hard foe also fields a richer deck) and a five-rung **Lantern Ladder** of named opponents, remembered between visits.

## What is inside

- `game/` — the playable game as static files, no build step and no network requests: `index.html`, `style.css`, and ES modules with one job each — `src/cards.js` (the 20-card pool), `src/engine.js` (pure rules), `src/ai.js` (the opponent's scored decisions), `src/audio.js` (WebAudio-synthesised sound), `src/render.js` (the table), `src/main.js` (input and animation).
- The opponent reads the same legal moves you do and scores them — lethal first, then favourable trades, then pressure — acting one visible step at a time so its choices can be read and countered. Difficulty is how often it second-guesses itself, never hidden information.
- `tools/selftest.mjs` — 480 AI-vs-AI duels through the shipped engine, ~389,000 invariant checks, zero failures. Measured foe win rates (AI brain both seats): Easy 50.6%, Normal 48.8%, Hard 87.5%.
- `main.ts` hands the game in; `vendor/makefun-game.ts` is the kit's library, unchanged. `screenshots/` holds four real renders: a mid-duel cover, the title shore, victory and defeat.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node tools/selftest.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
