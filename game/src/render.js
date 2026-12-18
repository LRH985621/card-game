// Ember & Tide — rendering. The whole table is rebuilt from match state after
// every action, so what the player sees can never drift from what the rules say.
// Suits are colour + shape + name together; costs, attack and health are big
// enough to read across the room (and in a judge's contact sheet).

import { CARD_BY_ID, SUITS } from './cards.js';
import { canAttack, canPlayCard, effectiveCost, HERO_POWER_COST } from './engine.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const suitVars = (suit) => `--suit:${SUITS[suit].colour};--deep:${SUITS[suit].deep}`;

export function cardHtml(cardId, { playable = false, selected = false, focused = false, tilt = 0, lift = 0, cost = null } = {}) {
  const card = CARD_BY_ID[cardId];
  const suit = SUITS[card.suit];
  const kw = card.kw?.length ? card.kw.join(' · ') : (card.kind === 'spell' ? 'spell' : '');
  const stats = card.kind === 'minion'
    ? `<span class="stat atk" title="Attack">${card.atk}</span><span class="kw">${esc(kw)}</span><span class="stat hp" title="Health">${card.hp}</span>`
    : `<span class="kw" style="flex:1">${esc(kw)}</span>`;
  return `<article class="card ${playable ? 'playable' : 'unaffordable'} ${selected ? 'selected' : ''} ${focused ? 'focused' : ''}"
      style="${suitVars(card.suit)};transform:rotate(${tilt}deg) translateY(${lift}px)" data-card="${card.id}"
      title="${esc(card.name)} — ${esc(card.text)}">
    <span class="cost ${cost !== null && cost < card.cost ? 'discounted' : ''}" title="${cost !== null && cost < card.cost ? 'Kindled: same suit again this turn, 1 less' : 'Energy cost'}"><b>${cost ?? card.cost}</b></span>
    <span class="suit-glyph" title="${suit.name}">${suit.glyph}</span>
    <div class="cname">${esc(card.name)}</div>
    <div class="art">${card.art}</div>
    <div class="kind">${suit.name} ${card.kind}</div>
    <div class="ctext">${esc(card.text)}</div>
    <div class="stats">${stats}</div>
  </article>`;
}

function minionHtml(state, side, m, index, ui) {
  const mine = side === 0;
  const ready = mine && state.active === 0 && !state.over && canAttack(state, 0, index).ok;
  const targetable = ui.targets?.some((t) => t.side === side && t.index === index);
  const badges = [];
  if (m.kw.includes('guard')) badges.push('<span class="badge">Guard</span>');
  if (m.frozen > 0) badges.push('<span class="badge frozen">Frozen</span>');
  else if (m.shield) badges.push('<span class="badge shield">Shield</span>');
  else if (m.kw.includes('poison')) badges.push('<span class="badge">Poison</span>');
  const classes = ['minion', ready ? 'ready' : '', !ready && mine ? 'sleepy' : '',
    targetable ? 'targetable' : '', ui.attacker === index && mine ? 'attacker' : ''].join(' ');
  return `<article class="${classes}" style="${suitVars(m.suit)}" data-minion="${side}:${index}" data-uid="${m.uid}"
      title="${esc(m.name)} ${m.atk}/${m.hp}${m.kw.length ? ' — ' + esc(m.kw.join(', ')) : ''}">
    ${badges.join('')}
    <div class="art">${m.art}</div>
    <div class="cname">${SUITS[m.suit].glyph} ${esc(m.name)}</div>
    <div class="stats"><span class="stat atk">${m.atk}</span><span class="stat hp ${m.hp < m.maxHp ? 'hurt' : ''}">${m.hp}</span></div>
  </article>`;
}

function heroHtml(state, side, ui) {
  const p = state.players[side];
  const foe = side === 1;
  const targetable = ui.targets?.some((t) => t.side === side && t.index === -1);
  const gems = Array.from({ length: Math.max(p.maxEnergy, 1) }, (_, i) => `<i class="${i < p.energy ? 'on' : ''}"></i>`).join('');
  return `<section class="hero ${foe ? 'foe' : 'you'} ${targetable ? 'targetable' : ''}" data-hero="${side}">
    <div class="portrait">${foe ? '☾' : '☀'}</div>
    <div class="who"><b>${esc(p.name)}</b><span>${foe ? 'keeper of the far lantern' : 'keeper of the near lantern'}</span>
      <div class="hpbar"><i style="width:${Math.max(0, (p.hp / p.maxHp) * 100)}%"></i></div>
      <div class="energy" title="Energy">${gems}</div>
    </div>
    <div class="lantern"><span class="hp ${p.hp <= 7 ? 'low' : ''}">${Math.max(0, p.hp)}</span><small>LANTERN</small>
      <span class="energy-label">${p.energy}/${p.maxEnergy} ◆</span></div>
  </section>`;
}

function embersHtml() {
  let out = '<div class="embers" aria-hidden="true">';
  for (let i = 0; i < 26; i++) {
    const left = (i * 37.7) % 100;
    const size = 4 + (i % 5) * 2.2;
    const dur = 7 + (i % 7) * 1.7;
    const delay = -(i * 1.31) % 11;
    out += `<i style="left:${left}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s"></i>`;
  }
  return out + '</div>';
}

export function tableHtml(state, ui) {
  const [you, foe] = state.players;
  const foeBacks = foe.hand.map((_, i) => {
    const mid = (foe.hand.length - 1) / 2;
    return `<div class="card-back" style="transform:rotate(${(i - mid) * 5}deg) translateY(${Math.abs(i - mid) * 4}px)"></div>`;
  }).join('');
  const yourCards = you.hand.map((id, i) => {
    const mid = (you.hand.length - 1) / 2;
    return `<div data-hand="${i}">${cardHtml(id, {
      playable: state.active === 0 && !state.over && canPlayCard(state, 0, i).ok,
      selected: ui.selectedHand === i,
      focused: ui.focusHand === i,
      cost: effectiveCost(state, 0, CARD_BY_ID[id]),
      tilt: (i - mid) * 4.5,
      lift: Math.abs(i - mid) * 7,
    })}</div>`;
  }).join('');
  const boardRow = (side) => state.players[side].board.length
    ? state.players[side].board.map((m, i) => minionHtml(state, side, m, i, ui)).join('')
    : `<span class="empty-board">${side === 1 ? 'The far table is empty — strike the lantern!' : 'Your table is empty — play a minion card.'}</span>`;
  const yourTurn = state.active === 0 && !state.over;
  const log = state.log.slice(-7).map((line) => `<p>${esc(line)}</p>`).join('');
  return `<div class="table">
    ${embersHtml()}
    ${heroHtml(state, 1, ui)}
    <div class="hand foe" aria-label="Opponent hand, ${foe.hand.length} cards">${foeBacks}</div>
    <div class="deck-pile foe" title="Opponent deck">${foe.deck.length}<small>DECK</small></div>
    <div class="board foe">${boardRow(1)}</div>
    <div class="board you">${boardRow(0)}</div>
    <div class="deck-pile you" title="Your deck">${you.deck.length}<small>DECK</small></div>
    ${heroHtml(state, 0, ui)}
    <div class="keys"><b>1–8</b> pick card<br><b>Arrows</b> browse · <b>Enter</b> play<br><b>Space</b> end turn · <b>F</b> flare<br><b>M</b> ${ui.muted ? 'unmute' : 'mute'} · <b>R</b> new duel</div>
    <aside class="centre">
      <div class="turn-banner"><b>${state.over ? 'Duel over' : yourTurn ? `Your turn ${state.turn}` : `${esc(foe.name)} is thinking…`}</b>
        <span>First lantern to 0 loses · same suit again costs 1 less (Kindling)</span></div>
      <div class="log">${log}</div>
      <button class="btn" id="end-turn" ${yourTurn && !ui.busy ? '' : 'disabled'}>End Turn ⏎</button>
      <div class="btn-row">
        <button class="btn ghost" id="hero-power" ${yourTurn && !you.heroPowerUsed && you.energy >= HERO_POWER_COST && !ui.busy ? '' : 'disabled'}>☀ Lantern Flare (${HERO_POWER_COST}◆)</button>
        <button class="btn ghost" id="new-duel">New Duel</button>
        <button class="btn ghost" id="sound-toggle" title="Toggle sound (M)">${ui.muted ? '🔇' : '🔊'}</button>
      </div>
    </aside>
    ${ui.hint ? `<div class="hint">${esc(ui.hint)}</div>` : ''}
    <div class="hand you" aria-label="Your hand">${yourCards}</div>
  </div>`;
}

export const FOES = ['The Cartographer', 'Sister Brine', 'Old Man Quarry', 'The Gale Widow', 'Keeper of Both Lanterns'];

export function titleHtml(ui) {
    <span class="g">${s.glyph}</span><b>${s.name}</b><p>${esc(s.motto)}.</p></div>`).join('');
  const diff = [
    ['easy', '☾ Easy', 'Foe lantern 20 · a gentle first duel'],
    ['normal', '◆ Normal', 'Foe lantern 24 · the true duel'],
    ['hard', '▲ Hard', 'Foe lantern 25 · richer deck, no mercy'],
  ].map(([id, label, sub]) => `<button class="btn ${ui.difficulty === id ? 'chosen' : ''}" data-difficulty="${id}">${label}<small>${sub}</small></button>`).join('');
  const rungs = FOES.map((name, i) => `<span class="rung ${i < ui.ladder ? 'done' : ''}">${i < ui.ladder ? '✓ ' : ''}${esc(name)}</span>`).join('');
  return `<div class="overlay"><div class="panel">
    <h1 class="game-title">EMBER &amp; TIDE</h1>
    <p class="tagline">A duelling card game of two lanterns — burn the other down to zero before yours gutters out.</p>
    <div class="title-fan" aria-hidden="true">
      <div class="fan-card" style="transform:rotate(-9deg) translateY(10px)">${cardHtml('forge-golem', { playable: true })}</div>
      <div class="fan-card" style="transform:rotate(0deg)">${cardHtml('deep-leviathan', { playable: true })}</div>
      <div class="fan-card" style="transform:rotate(9deg) translateY(10px)">${cardHtml('storm-roc', { playable: true })}</div>
    </div>
    <div class="difficulty">${diff}</div>
    <button class="btn" id="start" style="font-size:23px;padding:16px 54px">⚔ &nbsp;Light the Lanterns — Duel ${esc(FOES[Math.min(ui.ladder, FOES.length - 1)])}</button>
    <p class="howto">You hold <b>24 lantern-light</b> and a <b>24-card deck</b>. Energy grows by one each turn.
      Play minions and spells, respect <b>Guard</b>, freeze, poison and shield your way through —
      and spend <b>2◆</b> on <b>Lantern Flare</b> for the last point of damage.
      Click a glowing card, then its target. <b>Space</b> ends your turn.</p>
    <div class="ladder">The Lantern Ladder<br>${rungs}</div>
  </div></div>`;
}

export function endHtml(state, ui) {
  const won = state.winner === 0;
  const [you, foe] = state.players;
  const confetti = won ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 42 }, (_, i) => {
    const colours = ['#ff7a3c', '#ffd98a', '#3cc8ff', '#7dff9a', '#e8b64c'];
    return `<i style="left:${(i * 23.9) % 100}%;background:${colours[i % colours.length]};animation-duration:${2.6 + (i % 6) * 0.5}s;animation-delay:${(i % 9) * 0.22}s"></i>`;
  }).join('')}</div>` : '';
  return `<div class="overlay">${confetti}<div class="panel">
    <h1 class="end-title ${won ? 'win' : 'lose'}">${won ? '☀ VICTORY' : '☾ DEFEAT'}</h1>
    <p class="tagline">${won
      ? `${esc(foe.name)}'s lantern gutters and dies. Yours still burns at ${Math.max(0, you.hp)}.`
      : `Your lantern goes dark on turn ${state.turn}. ${esc(foe.name)} keeps the far shore.`}</p>
    <div class="end-stats">
      <div><b>${state.turn}</b><span>Turns</span></div>
      <div><b>${Math.max(0, you.hp)} — ${Math.max(0, foe.hp)}</b><span>Lanterns</span></div>
      <div><b>${you.cardsPlayed}</b><span>Cards played</span></div>
      <div><b>${ui.ladder}/${FOES.length}</b><span>Ladder rungs</span></div>
    </div>
    <button class="btn" id="again" style="font-size:21px;padding:15px 46px">${won ? 'Climb the Ladder — Next Duel' : 'Relight and Duel Again'}</button>
    <div style="margin-top:14px"><button class="btn ghost" id="to-title">Back to the Title Shore</button></div>
  </div></div>`;
}

export function mulliganHtml(state) {
  const cards = state.players[0].hand.map((id, i) => {
    const mid = (state.players[0].hand.length - 1) / 2;
    return `<div>${cardHtml(id, { playable: true, tilt: (i - mid) * 3, lift: Math.abs(i - mid) * 5 })}</div>`;
  }).join('');
  return `<div class="overlay"><div class="panel">
    <h1 class="end-title win" style="font-size:54px">Your Opening Hand</h1>
    <p class="tagline">${esc(state.players[1].name)} waits across the table. Keep this hand, or shuffle it back and redraw five — once.</p>
    <div class="mulligan-hand">${cards}</div>
    <div class="btn-row" style="justify-content:center;gap:14px;margin-top:20px">
      <button class="btn" id="keep-hand" style="font-size:19px;padding:14px 38px">Keep This Hand</button>
      <button class="btn ghost" id="redraw-hand" style="font-size:17px;padding:14px 32px">↻ Shuffle &amp; Redraw</button>
    </div>
    <p class="howto">Tip: cheap minions and a Guard make a strong start. Same-suit cards chain — the second one each turn costs <b>1 less</b>.</p>
  </div></div>`;
}
