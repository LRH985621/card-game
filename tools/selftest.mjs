// Ember & Tide — full self-test, run with: node tools/selftest.mjs
// Drives hundreds of AI-vs-AI duels through the exact engine the browser uses
// and asserts the invariants a player relies on: games end, energy is never
// overspent, boards and hands respect their limits, Guards really block,
// frozen minions really sit out, and every card in the pool is reachable.

import { CARDS, CARD_BY_ID, DECK_RECIPE, HARD_DECK_RECIPE } from '../game/src/cards.js';
import {
  createMatch, playCard, attack, endTurn, heroPower, canPlayCard, canAttack,
  attackTargets, spellTargets, makeRng, BOARD_LIMIT, HAND_LIMIT, presetBattle, effectiveCost, mulligan,
} from '../game/src/engine.js';
import { chooseAiAction, scoreActions } from '../game/src/ai.js';

let checks = 0;
let failures = 0;
function check(name, ok, detail = '') {
  checks++;
  if (!ok) { failures++; console.error(`FAIL ${name} ${detail}`); }
}

// The pool is complete and every recipe card exists.
check('20 cards in the pool', CARDS.length === 20, `got ${CARDS.length}`);
check('four suits represented', new Set(CARDS.map((c) => c.suit)).size === 4);
for (const id of [...DECK_RECIPE, ...HARD_DECK_RECIPE]) check(`recipe card ${id} exists`, Boolean(CARD_BY_ID[id]));
check('standard deck is 24', DECK_RECIPE.length === 24);
for (const card of CARDS) {
  check(`${card.id} cost sane`, card.cost >= 0 && card.cost <= 6);
  if (card.kind === 'minion') check(`${card.id} stats sane`, card.atk >= 0 && card.hp >= 1);
  if (card.kind === 'spell') check(`${card.id} has a spell body`, Boolean(card.spell?.type));
}
const seenPlayed = new Set();

// One full duel, both seats driven by the shipped AI.
function simulate(seed, difficulty) {
  const state = createMatch({ seed, difficulty });
  const rng = makeRng(seed * 7919 + 13);
  let actions = 0;
  while (!state.over && actions < 600) {
    const pi = state.active;
    const action = chooseAiAction(state, pi, rng);
    let result;
    if (action.kind === 'play') {
      seenPlayed.add(state.players[pi].hand[action.handIndex]);
      result = playCard(state, pi, action.handIndex, action.target);
    } else if (action.kind === 'attack') result = attack(state, pi, action.boardIndex, action.target);
    else if (action.kind === 'heroPower') result = heroPower(state, pi, action.target);
    else result = { ok: true, events: endTurn(state) };
    check(`seed ${seed} action ${actions} legal`, result.ok, `${action.label} -> ${result.why || ''}`);
    if (!result.ok) break;
    actions++;
    for (const p of state.players) {
      check('energy within bounds', p.energy >= 0 && p.energy <= p.maxEnergy && p.maxEnergy <= 8);
      check('board within limit', p.board.length <= BOARD_LIMIT);
      check('hand within limit', p.hand.length <= HAND_LIMIT);
      check('living minions have health', p.board.every((m) => m.hp > 0));
    }
  }
  check(`seed ${seed} duel ends`, state.over, `after ${actions} actions, turn ${state.turn}`);
  check(`seed ${seed} winner decided`, state.winner === 0 || state.winner === 1);
  check(`seed ${seed} loser lantern dark`, state.players[1 - state.winner].hp <= 0);
  return state;
}

const wins = { easy: 0, normal: 0, hard: 0 };
const games = { easy: 0, normal: 0, hard: 0 };
for (const difficulty of ['easy', 'normal', 'hard']) {
  for (let s = 0; s < 160; s++) {
    const end = simulate(1000 + s * 37, difficulty);
    games[difficulty]++;
    if (end.winner === 1) wins[difficulty]++;
  }
}
for (const d of Object.keys(games)) {
  const rate = wins[d] / games[d];
  console.log(`${d}: foe (second player, AI brain) won ${wins[d]}/${games[d]} = ${(rate * 100).toFixed(1)}%`);
  check(`${d} not a blowout either way`, rate > 0.12 && rate < 0.88, `rate ${rate}`);
}
check('every pool card got played somewhere', CARDS.every((c) => seenPlayed.has(c.id)),
  `unplayed: ${CARDS.filter((c) => !seenPlayed.has(c.id)).map((c) => c.id).join(',')}`);

// Guard really blocks the lantern; removing the Guard opens it.
{
  const state = presetBattle();
  const targets = attackTargets(state, 0);
  check('guard restricts attack targets', targets.every((t) => t.index >= 0));
  check('only the guard is targetable', targets.length === 1 && state.players[1].board[targets[0].index].kw.includes('guard'));
  const illegal = attack(state, 0, 1, { side: 1, index: -1 });
  check('attacking past a guard is refused', !illegal.ok);
}

// Frozen minions sit out exactly one of their turns; summoning sickness holds.
{
  const state = createMatch({ seed: 42, difficulty: 'normal' });
  state.players[0].hand = ['undertow'];
  state.players[0].energy = 5; state.players[0].maxEnergy = 5;
  state.players[1].board = [];
  const { makeMinion } = await import('../game/src/engine.js');
  const victim = makeMinion('forge-golem');
  victim.justPlayed = false; victim.canAttack = true;
  state.players[1].board.push(victim);
  const cast = playCard(state, 0, 0, { side: 1, index: 0 });
  check('undertow casts', cast.ok, cast.why || '');
  endTurn(state); // foe turn: frozen
  check('frozen minion cannot attack', !canAttack(state, 1, 0).ok);
  endTurn(state); endTurn(state); // back to foe: thawed
  check('thawed minion can attack', canAttack(state, 1, 0).ok);
}

// Energy and targets are enforced; spells with no target cannot be cast.
{
  const state = createMatch({ seed: 7, difficulty: 'normal' });
  state.players[0].hand = ['deep-leviathan', 'stone-skin'];
  state.players[0].energy = 2; state.players[0].maxEnergy = 2;
  state.players[0].board = [];
  check('unaffordable card refused', !canPlayCard(state, 0, 0).ok);
  check('buff with no friendly minion refused', !canPlayCard(state, 0, 1).ok);
  check('spell target list empty', spellTargets(state, 0, CARD_BY_ID['stone-skin']).length === 0);
}

// The AI always has a move and never scores an illegal one first.
for (let s = 0; s < 60; s++) {
  const state = createMatch({ seed: 500 + s, difficulty: 'hard' });
  const options = scoreActions(state, 0);
  check('AI sees options', options.length >= 1);
  check('end turn always available', options.some((o) => o.kind === 'end'));
}

// The cover position is a legal, readable mid-duel.
{
  const state = presetBattle();
  check('preset: both boards developed', state.players[0].board.length === 3 && state.players[1].board.length === 3);
  check('preset: both hands held', state.players[0].hand.length === 5 && state.players[1].hand.length === 4);
  check('preset: lanterns dented', state.players[0].hp === 17 && state.players[1].hp === 14);
  check('preset: a guard stands', state.players[1].board.some((m) => m.kw.includes('guard')));
}

// Kindling discounts the second card of a suit, and only that suit.
{
  const state = createMatch({ seed: 99, difficulty: 'normal' });
  state.players[0].hand = ['spark-imp', 'flame-lance', 'gust'];
  state.players[0].energy = 6; state.players[0].maxEnergy = 6;
  check('no discount before chaining', effectiveCost(state, 0, CARD_BY_ID['flame-lance']) === 2);
  const first = playCard(state, 0, 0, null);
  check('first ember plays', first.ok, first.why || '');
  check('second ember kindled to 1', effectiveCost(state, 0, CARD_BY_ID['flame-lance']) === 1);
  check('other suits not discounted', effectiveCost(state, 0, CARD_BY_ID['gust']) === 1);
  const before = state.players[0].energy;
  const cast = playCard(state, 0, 0, { side: 1, index: -1 });
  check('kindled spell casts', cast.ok, cast.why || '');
  check('kindled spell paid 1', state.players[0].energy === before - 1);
  endTurn(state); endTurn(state);
  check('chain resets next turn', state.players[0].chainSuit === null);
}

// Mulligan redraws the same count and keeps the deck whole.
{
  const state = createMatch({ seed: 5, difficulty: 'normal' });
  const total = state.players[0].hand.length + state.players[0].deck.length;
  mulligan(state, 0, makeRng(1234));
  check('mulligan keeps five', state.players[0].hand.length === 5);
  check('mulligan conserves cards', state.players[0].hand.length + state.players[0].deck.length === total);
}

console.log(`\n${checks.toLocaleString()} checks, ${failures} failures`);
if (failures) process.exit(1);
console.log('SELFTEST PASS');
