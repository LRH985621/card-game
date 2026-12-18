// Ember & Tide — the pure rules engine. No DOM, no timers: a match is plain data,
// every action validates itself and returns the events the table animates.
// The self-test drives thousands of AI-vs-AI matches through exactly these functions.

import { CARD_BY_ID, DECK_RECIPE, HARD_DECK_RECIPE } from './cards.js';

export const BOARD_LIMIT = 5;
export const HAND_LIMIT = 8;
export const START_HP = 24;
export const HERO_POWER_COST = 2;

// Small deterministic RNG so a seed always deals the same duel (screenshots included).
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(ids, rng) {
  const deck = ids.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

let uidCounter = 1;
export function makeMinion(cardId) {
  const card = CARD_BY_ID[cardId];
  return {
    uid: uidCounter++, cardId, name: card.name, suit: card.suit, art: card.art,
    atk: card.atk, hp: card.hp, maxHp: card.hp,
    kw: card.kw.slice(), shield: card.kw.includes('shield'),
    canAttack: card.kw.includes('rush'), frozen: 0, justPlayed: true,
  };
}

function makePlayer(name, hp, recipe, rng) {
  return {
    name, hp, maxHp: hp, energy: 0, maxEnergy: 0,
    hand: [], deck: shuffled(recipe, rng), board: [],
    fatigue: 0, heroPowerUsed: false, cardsPlayed: 0, chainSuit: null, chainCount: 0,
  };
}

// difficulty only bends the opponent: easy is frailer and sloppier, hard is tougher
// with a richer deck. The player's side is identical at every level.
export function createMatch({ seed = 1, difficulty = 'normal', playerName = 'You', foeName = 'The Cartographer' } = {}) {
  const rng = makeRng(seed);
  const foeHp = difficulty === 'easy' ? 20 : difficulty === 'hard' ? 26 : START_HP;
  const foeRecipe = difficulty === 'hard' ? HARD_DECK_RECIPE : DECK_RECIPE;
  const state = {
    seed, difficulty, turn: 1, active: 0, winner: null, over: false,
    players: [makePlayer(playerName, START_HP, DECK_RECIPE, rng), makePlayer(foeName, foeHp, foeRecipe, rng)],
    log: [], lastEvents: [],
  };
  // Opening hands: five cards each, then the player's first turn begins.
  for (let i = 0; i < 5; i++) drawCard(state, 0, true);
  for (let i = 0; i < 5; i++) drawCard(state, 1, true);
  beginTurn(state, 0);
  logLine(state, `The duel begins. ${playerName} to play — first to burn the other's lantern down to 0 wins.`);
  return state;
}

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function drawCard(state, pi, silent = false) {
  const p = state.players[pi];
  const events = [];
  if (p.deck.length === 0) {
    p.fatigue += 1;
    p.hp -= p.fatigue;
    events.push({ type: 'fatigue', player: pi, amount: p.fatigue });
    logLine(state, `${p.name}'s deck is empty — fatigue burns for ${p.fatigue}.`);
    checkWinner(state);
    return events;
  }
  const id = p.deck.pop();
  if (p.hand.length >= HAND_LIMIT) {
    events.push({ type: 'burned', player: pi, cardId: id });
    if (!silent) logLine(state, `${p.name}'s hand is full — ${CARD_BY_ID[id].name} burns away.`);
  } else {
    p.hand.push(id);
    events.push({ type: 'draw', player: pi, cardId: id });
  }
  return events;
}

function beginTurn(state, pi) {
  const p = state.players[pi];
  p.maxEnergy = Math.min(8, p.maxEnergy + 1);
  p.energy = p.maxEnergy;
  p.heroPowerUsed = false;
  p.chainSuit = null;
  p.chainCount = 0;
  for (const m of p.board) {
    m.justPlayed = false;
    if (m.frozen > 0) { m.frozen -= 1; m.canAttack = false; }
    else m.canAttack = m.atk > 0;
  }
}

export function endTurn(state) {
  if (state.over) return [];
  const events = [{ type: 'endTurn', player: state.active }];
  state.active = 1 - state.active;
  if (state.active === 0) state.turn += 1;
  beginTurn(state, state.active);
  events.push(...drawCard(state, state.active));
  logLine(state, `Turn ${state.turn} — ${state.players[state.active].name} draws and plays with ${state.players[state.active].energy} energy.`);
  state.lastEvents = events;
  return events;
}

// Targets are { side: 0|1, index: -1 for the hero, otherwise a board index }.
export function spellTargets(state, pi, card) {
  const foe = 1 - pi;
  const out = [];
  const kind = card.spell?.target;
  if (!kind) return out;
  if (kind === 'any') {
    out.push({ side: foe, index: -1 }, { side: pi, index: -1 });
    state.players[foe].board.forEach((_, i) => out.push({ side: foe, index: i }));
    state.players[pi].board.forEach((_, i) => out.push({ side: pi, index: i }));
  } else if (kind === 'enemyMinion') {
    state.players[foe].board.forEach((_, i) => out.push({ side: foe, index: i }));
  } else if (kind === 'friendlyMinion') {
    state.players[pi].board.forEach((_, i) => out.push({ side: pi, index: i }));
  }
  return out;
}

// Kindling: the second and later cards of one suit in a single turn cost 1 less.
// It rewards committing to a suit's plan instead of playing whatever glows.
export function effectiveCost(state, pi, card) {
  const p = state.players[pi];
  const kindled = p.chainSuit === card.suit && p.chainCount >= 1;
  return Math.max(0, card.cost - (kindled ? 1 : 0));
}

export function canPlayCard(state, pi, handIndex) {
  if (state.over || state.active !== pi) return { ok: false, why: 'not your turn' };
  const p = state.players[pi];
  const card = CARD_BY_ID[p.hand[handIndex]];
  if (!card) return { ok: false, why: 'no such card' };
  if (effectiveCost(state, pi, card) > p.energy) return { ok: false, why: 'not enough energy' };
  if (card.kind === 'minion' && p.board.length >= BOARD_LIMIT) return { ok: false, why: 'the table is full' };
  if (card.kind === 'spell' && card.spell?.target && spellTargets(state, pi, card).length === 0) {
    return { ok: false, why: 'no legal target' };
  }
  return { ok: true, card };
}

function damageMinion(state, side, index, amount, events, sourceKw = []) {
  const board = state.players[side].board;
  const m = board[index];
  if (!m || amount <= 0) return;
  if (m.shield) {
    m.shield = false;
    events.push({ type: 'shieldPop', side, index, uid: m.uid });
    logLine(state, `${m.name}'s shield shatters and takes the blow.`);
    return;
  }
  m.hp -= amount;
  events.push({ type: 'damage', side, index, uid: m.uid, amount });
  if (sourceKw.includes('poison') && m.hp > 0) {
    m.hp = 0;
    events.push({ type: 'poison', side, index, uid: m.uid });
    logLine(state, `Poison finishes ${m.name}.`);
  }
}

function sweepDead(state, events) {
  for (let side = 0; side < 2; side++) {
    const board = state.players[side].board;
    for (let i = board.length - 1; i >= 0; i--) {
      if (board[i].hp <= 0) {
        events.push({ type: 'death', side, index: i, uid: board[i].uid, name: board[i].name });
        logLine(state, `${board[i].name} falls.`);
        board.splice(i, 1);
      }
    }
  }
}

function damageHero(state, side, amount, events) {
  const p = state.players[side];
  p.hp -= amount;
  events.push({ type: 'heroDamage', side, amount });
}

function healHero(state, side, amount, events) {
  const p = state.players[side];
  const healed = Math.min(amount, p.maxHp - p.hp);
  p.hp += healed;
  events.push({ type: 'heal', side, amount: healed });
  return healed;
}

export function checkWinner(state) {
  const [a, b] = state.players;
  if (a.hp <= 0 && b.hp <= 0) { state.winner = a.hp >= b.hp ? 0 : 1; state.over = true; }
  else if (b.hp <= 0) { state.winner = 0; state.over = true; }
  else if (a.hp <= 0) { state.winner = 1; state.over = true; }
  if (state.over) logLine(state, `${state.players[state.winner].name} wins the duel with ${Math.max(0, state.players[state.winner].hp)} lantern-light to spare.`);
  return state.over;
}

export function playCard(state, pi, handIndex, target = null) {
  const gate = canPlayCard(state, pi, handIndex);
  if (!gate.ok) return { ok: false, why: gate.why, events: [] };
  const p = state.players[pi];
  const foe = 1 - pi;
  const card = gate.card;
  if (card.kind === 'spell' && card.spell?.target) {
    const legal = spellTargets(state, pi, card);
    if (!target || !legal.some((t) => t.side === target.side && t.index === target.index)) {
      return { ok: false, why: 'choose a target', events: [] };
    }
  }
  const paid = effectiveCost(state, pi, card);
  p.hand.splice(handIndex, 1);
  p.energy -= paid;
  if (p.chainSuit === card.suit) p.chainCount += 1;
  else { p.chainSuit = card.suit; p.chainCount = 1; }
  p.cardsPlayed += 1;
  const events = [{ type: 'play', player: pi, cardId: card.id }];
  logLine(state, `${p.name} plays ${card.name} (${paid} energy${paid < card.cost ? ', kindled' : ''}).`);

  if (card.kind === 'minion') {
    const m = makeMinion(card.id);
    p.board.push(m);
    events.push({ type: 'summon', side: pi, index: p.board.length - 1, uid: m.uid });
    if (card.onPlay?.type === 'draw') events.push(...drawCard(state, pi));
    if (card.onPlay?.type === 'healHero') {
      const healed = healHero(state, pi, card.onPlay.amount, events);
      if (healed) logLine(state, `${card.name} mends ${p.name} for ${healed}.`);
    }
  } else {
    const s = card.spell;
    if (s.type === 'damage') {
      if (target.index === -1) { damageHero(state, target.side, s.amount, events); logLine(state, `${card.name} scorches ${state.players[target.side].name} for ${s.amount}.`); }
      else damageMinion(state, target.side, target.index, s.amount, events);
    } else if (s.type === 'damageAllEnemyMinions') {
      for (let i = state.players[foe].board.length - 1; i >= 0; i--) damageMinion(state, foe, i, s.amount, events);
    } else if (s.type === 'damageAllMinions') {
      for (let side = 0; side < 2; side++) for (let i = state.players[side].board.length - 1; i >= 0; i--) damageMinion(state, side, i, s.amount, events);
    } else if (s.type === 'freeze') {
      const m = state.players[target.side].board[target.index];
      if (m) { m.frozen = 1; m.canAttack = false; events.push({ type: 'freeze', side: target.side, index: target.index, uid: m.uid }); logLine(state, `${m.name} is caught in the undertow and frozen.`); }
    } else if (s.type === 'healHero') {
      const healed = healHero(state, pi, s.amount, events);
      logLine(state, `${card.name} restores ${healed} lantern-light to ${p.name}.`);
    } else if (s.type === 'buff') {
      const m = state.players[target.side].board[target.index];
      if (m) {
        m.atk += s.atk; m.hp += s.hp; m.maxHp += s.hp;
        if (s.shield) m.shield = true;
        if (s.refresh && m.atk > 0) { m.canAttack = true; m.justPlayed = false; }
        events.push({ type: 'buff', side: target.side, index: target.index, uid: m.uid });
        logLine(state, `${m.name} surges to ${m.atk}/${m.hp}.`);
      }
    }
    if (s.draw) events.push(...drawCard(state, pi));
  }
  sweepDead(state, events);
  checkWinner(state);
  state.lastEvents = events;
  return { ok: true, events };
}

export function attackTargets(state, pi) {
  const foeBoard = state.players[1 - pi].board;
  const guards = foeBoard.map((m, i) => (m.kw.includes('guard') ? i : -1)).filter((i) => i >= 0);
  if (guards.length) return guards.map((i) => ({ side: 1 - pi, index: i }));
  return [{ side: 1 - pi, index: -1 }, ...foeBoard.map((_, i) => ({ side: 1 - pi, index: i }))];
}

export function canAttack(state, pi, boardIndex) {
  if (state.over || state.active !== pi) return { ok: false, why: 'not your turn' };
  const m = state.players[pi].board[boardIndex];
  if (!m) return { ok: false, why: 'no such minion' };
  if (m.atk <= 0) return { ok: false, why: `${m.name} cannot attack` };
  if (m.frozen > 0) return { ok: false, why: `${m.name} is frozen` };
  if (!m.canAttack) return { ok: false, why: m.justPlayed ? 'summoning sickness — it attacks next turn' : 'already attacked' };
  return { ok: true, minion: m };
}

export function attack(state, pi, boardIndex, target) {
  const gate = canAttack(state, pi, boardIndex);
  if (!gate.ok) return { ok: false, why: gate.why, events: [] };
  const legal = attackTargets(state, pi);
  if (!target || !legal.some((t) => t.side === target.side && t.index === target.index)) {
    return { ok: false, why: 'a Guard blocks that path', events: [] };
  }
  const attacker = gate.minion;
  attacker.canAttack = false;
  const events = [{ type: 'attack', side: pi, index: boardIndex, uid: attacker.uid, target }];
  if (target.index === -1) {
    damageHero(state, target.side, attacker.atk, events);
    logLine(state, `${attacker.name} strikes ${state.players[target.side].name} for ${attacker.atk}.`);
  } else {
    const defender = state.players[target.side].board[target.index];
    logLine(state, `${attacker.name} (${attacker.atk}/${attacker.hp}) clashes with ${defender.name} (${defender.atk}/${defender.hp}).`);
    damageMinion(state, target.side, target.index, attacker.atk, events, attacker.kw);
    damageMinion(state, pi, boardIndex, defender.atk, events, defender.kw);
  }
  sweepDead(state, events);
  checkWinner(state);
  state.lastEvents = events;
  return { ok: true, events };
}

// Lantern Flare: once a turn, 2 energy for 1 damage anywhere. Small, but it is
// the decision that turns "almost lethal" into lethal — and spends energy you
// might have saved for a card.
export function heroPower(state, pi, target) {
  const p = state.players[pi];
  if (state.over || state.active !== pi) return { ok: false, why: 'not your turn', events: [] };
  if (p.heroPowerUsed) return { ok: false, why: 'Lantern Flare already used', events: [] };
  if (p.energy < HERO_POWER_COST) return { ok: false, why: 'not enough energy', events: [] };
  const legal = [];
  legal.push({ side: 1 - pi, index: -1 }, { side: pi, index: -1 });
  state.players[1 - pi].board.forEach((_, i) => legal.push({ side: 1 - pi, index: i }));
  p.board.forEach((_, i) => legal.push({ side: pi, index: i }));
  if (!target || !legal.some((t) => t.side === target.side && t.index === target.index)) {
    return { ok: false, why: 'choose a target', events: [] };
  }
  p.energy -= HERO_POWER_COST;
  p.heroPowerUsed = true;
  const events = [{ type: 'heroPower', player: pi, target }];
  if (target.index === -1) damageHero(state, target.side, 1, events);
  else damageMinion(state, target.side, target.index, 1, events);
  logLine(state, `${p.name}'s lantern flares for 1 damage.`);
  sweepDead(state, events);
  checkWinner(state);
  state.lastEvents = events;
  return { ok: true, events };
}

// A hand-built mid-duel position for the cover screenshot: both tables developed,
// both lanterns dented, a Guard standing, energy mid-spend. Real state, real render.
export function presetBattle() {
  const state = createMatch({ seed: 20261218, difficulty: 'normal' });
  const [you, foe] = state.players;
  you.hp = 17; foe.hp = 14; state.turn = 6; state.active = 0;
  you.maxEnergy = 6; you.energy = 4; foe.maxEnergy = 5; foe.energy = 0;
  you.hand = ['flame-lance', 'storm-roc', 'spring-tide', 'venom-dancer', 'gust'];
  foe.hand = ['quake', 'mountain-elder', 'spark-imp', 'undertow'];
  you.deck = you.deck.slice(0, 11); foe.deck = foe.deck.slice(0, 12);
  const mk = (id, hp, canAttack) => { const m = makeMinion(id); m.hp = hp; m.justPlayed = false; m.canAttack = canAttack; return m; };
  you.board = [mk('rampart-knight', 4, true), mk('cinder-hound', 2, true), mk('mist-sprite', 3, false)];
  foe.board = [mk('forge-golem', 3, false), mk('venom-dancer', 3, false), mk('pebble-guard', 2, false)];
  you.board[0].shield = true;
  you.chainSuit = 'ember'; you.chainCount = 1;
  state.log = [
    'Turn 6 — You draw and play with 6 energy.',
    'The Cartographer plays Forge Golem (4 energy).',
    'Venom Dancer clashes with Rampart Knight (2/6).',
    'Your lantern: 17. The Cartographer: 14. A Guard blocks the way.',
  ];
  return state;
}

// Opening mulligan: shuffle the whole hand back and draw the same number, once.
// A hand of six-cost finishers on turn one is a non-game; this keeps duels honest.
export function mulligan(state, pi, rng) {
  const p = state.players[pi];
  const count = p.hand.length;
  p.deck.push(...p.hand);
  p.hand = [];
  for (let i = p.deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]];
  }
  for (let i = 0; i < count; i++) drawCard(state, pi, true);
  logLine(state, `${p.name} shuffles the opening hand back and redraws ${count}.`);
  return count;
}
