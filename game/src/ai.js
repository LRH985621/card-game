// Ember & Tide — the opponent's brain. It reads the same legal moves the player
// sees and scores them the way a person would: lethal first, then favourable
// trades, then pressure. Difficulty is how often it second-guesses itself and
// how deep it values the board — never hidden information or rigged draws.

import { CARD_BY_ID } from './cards.js';
import { attackTargets, canAttack, canPlayCard, effectiveCost, spellTargets, HERO_POWER_COST } from './engine.js';

function minionValue(m) {
  let v = m.atk * 1.6 + m.hp * 1.1;
  if (m.kw.includes('guard')) v += 2.2;
  if (m.kw.includes('poison')) v += 2.6;
  if (m.kw.includes('rush')) v += 1.2;
  if (m.shield) v += 1.8;
  if (m.frozen > 0) v -= 2.4;
  return v;
}

function boardValue(state, pi) {
  return state.players[pi].board.reduce((sum, m) => sum + minionValue(m), 0);
}

// One scored option per legal action. The UI asks for actions one at a time so
// the player watches the foe think, card by card, instead of a frozen table.
export function scoreActions(state, pi) {
  const foe = 1 - pi;
  const me = state.players[pi];
  const them = state.players[foe];
  const options = [];

  me.hand.forEach((cardId, handIndex) => {
    const gate = canPlayCard(state, pi, handIndex);
    if (!gate.ok) return;
    const card = CARD_BY_ID[cardId];
    if (card.kind === 'minion') {
      let score = minionValue({ atk: card.atk, hp: card.hp, kw: card.kw, shield: false, frozen: 0 }) - effectiveCost(state, pi, card) * 0.7;
      if (effectiveCost(state, pi, card) < card.cost) score += 1.1; // kindled: chain the suit
      if (card.kw.includes('rush') && them.board.some((m) => m.kw.includes('guard'))) score += 1.5;
      if (card.onPlay?.type === 'draw') score += 2.4;
      if (card.onPlay?.type === 'healHero') score += me.hp <= 14 ? 3.4 : 1.1;
      options.push({ kind: 'play', handIndex, target: null, score, label: `play ${card.name}` });
      return;
    }
    const s = card.spell;
    if (!s.target) {
      let score = 0;
      if (s.type === 'damageAllEnemyMinions') {
        score = them.board.reduce((sum, m) => sum + (m.hp <= s.amount ? minionValue(m) : s.amount * 0.8), 0) - 2.5;
      } else if (s.type === 'damageAllMinions') {
        const hurt = (b) => b.reduce((sum, m) => sum + (m.hp <= s.amount ? minionValue(m) : s.amount * 0.7), 0);
        score = hurt(them.board) - hurt(me.board) - 1.5;
      } else if (s.type === 'healHero') {
        score = me.hp <= 12 ? 6.5 : me.hp <= 18 ? 3.2 : 0.4;
      }
      options.push({ kind: 'play', handIndex, target: null, score, label: `cast ${card.name}` });
      return;
    }
    for (const target of spellTargets(state, pi, card)) {
      let score = -3;
      if (s.type === 'damage') {
        if (target.side === foe && target.index === -1) {
          score = s.amount >= them.hp ? 100 : s.amount * 1.15 - (them.board.length ? 1.2 : 0);
        } else if (target.side === foe) {
          const m = them.board[target.index];
          score = m.hp <= s.amount ? minionValue(m) + 1 : s.amount * 0.55;
          if (m.shield) score -= 2;
        } else if (target.index >= 0) score = -6;
      } else if (s.type === 'freeze') {
        const m = them.board[target.index];
        score = m.atk * 1.5 + (m.kw.includes('guard') ? 2.5 : 0);
      } else if (s.type === 'buff') {
        const m = me.board[target.index];
        score = s.atk * 1.4 + s.hp * 0.9 + (s.shield ? 1.6 : 0) + (s.refresh && !m.canAttack ? m.atk * 1.3 : 0);
        if (s.refresh && them.hp <= m.atk + s.atk && !them.board.some((x) => x.kw.includes('guard'))) score += 60;
      }
      if (s.draw) score += 2.2;
      options.push({ kind: 'play', handIndex, target, score, label: `cast ${card.name}` });
    }
  });

  me.board.forEach((m, boardIndex) => {
    if (!canAttack(state, pi, boardIndex).ok) return;
    for (const target of attackTargets(state, pi)) {
      let score;
      if (target.index === -1) {
        score = m.atk >= them.hp ? 100 : m.atk * 1.25 + (them.hp <= 10 ? 2.5 : 0);
      } else {
        const d = them.board[target.index];
        const kills = m.atk >= d.hp || m.kw.includes('poison');
        const dies = d.atk >= m.hp && !m.shield;
        score = (kills ? minionValue(d) : m.atk * 0.6) - (dies ? minionValue(m) * 0.92 : d.atk * 0.35);
        if (d.kw.includes('guard')) score += 2.0;
        if (m.kw.includes('poison') && d.hp >= 4) score += 2.5;
      }
      options.push({ kind: 'attack', boardIndex, target, score, label: `${m.name} attacks` });
    }
  });

  if (!me.heroPowerUsed && me.energy >= HERO_POWER_COST) {
    if (them.hp <= 1) options.push({ kind: 'heroPower', target: { side: foe, index: -1 }, score: 100, label: 'Lantern Flare for lethal' });
    them.board.forEach((m, i) => {
      if (m.hp === 1 && !m.shield) options.push({ kind: 'heroPower', target: { side: foe, index: i }, score: minionValue(m) - 0.5, label: 'Lantern Flare pings a minion' });
    });
    if (me.hand.every((id) => CARD_BY_ID[id].cost > me.energy - HERO_POWER_COST)) {
      options.push({ kind: 'heroPower', target: { side: foe, index: -1 }, score: 1.3, label: 'Lantern Flare to the face' });
    }
  }

  // Ending the turn is always an option; its score is the bar every play must clear.
  const pressure = boardValue(state, pi) - boardValue(state, foe);
  options.push({ kind: 'end', score: pressure > 6 ? 1.6 : 0.2, label: 'end turn' });
  return options.sort((a, b) => b.score - a.score);
}

const MISTAKE_RATE = { easy: 0.38, normal: 0.14, hard: 0.0 };

// Pick the foe's next single action. Easy sometimes grabs a merely-decent line;
// hard always takes the best one it can see.
export function chooseAiAction(state, pi, rng = Math.random) {
  const options = scoreActions(state, pi);
  if (!options.length) return { kind: 'end', score: 0, label: 'end turn' };
  const rate = MISTAKE_RATE[state.difficulty] ?? 0.14;
  if (rng() < rate && options.length > 2) {
    const decent = options.slice(1, Math.min(5, options.length));
    return decent[Math.floor(rng() * decent.length)];
  }
  return options[0];
}
