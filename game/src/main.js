// Ember & Tide — the table controller. Clicks and keys become engine actions;
// engine events become lunges, shakes, floating numbers and synthesised sound.
// The foe acts one visible step at a time so its choices can be read and countered.

import { CARD_BY_ID } from './cards.js';
import {
  createMatch, presetBattle, playCard, attack, endTurn, heroPower,
  canPlayCard, canAttack, attackTargets, spellTargets, makeRng, mulligan,
} from './engine.js';
import { chooseAiAction } from './ai.js';
import { tableHtml, titleHtml, endHtml, mulliganHtml, FOES } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const app = document.getElementById('app');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const ui = {
  screen: 'title',
  difficulty: params.get('difficulty') || localStorage.getItem('ember-tide-difficulty') || 'normal',
  ladder: Math.min(FOES.length, Number(localStorage.getItem('ember-tide-ladder') || 0)),
  selectedHand: null, attacker: null, targets: null, hint: '', focusHand: null,
  busy: false, muted: false, flareArmed: false,
};
let state = null;
let aiRng = makeRng(Date.now() % 2147483647);

function announce(text) { status.textContent = text; }

function render() {
  if (ui.screen === 'title') {
    // The title floats over a real, already-dealt table so the first glance is the game.
    if (!state) state = presetBattle();
    app.innerHTML = tableHtml(state, ui) + titleHtml(ui);
  } else if (ui.screen === 'mulligan') {
    app.innerHTML = tableHtml(state, ui) + mulliganHtml(state);
  } else if (ui.screen === 'end') {
    app.innerHTML = tableHtml(state, ui) + endHtml(state, ui);
  } else {
    app.innerHTML = tableHtml(state, ui);
  }
  wire();
}

function floatText(anchorSelector, text, kind = '') {
  const el = app.querySelector(anchorSelector);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const span = document.createElement('span');
  span.className = `float ${kind}`;
  span.textContent = text;
  span.style.left = `${rect.left + rect.width / 2}px`;
  span.style.top = `${rect.top + rect.height / 2}px`;
  document.body.appendChild(span);
  setTimeout(() => span.remove(), 1150);
}

function animateEvents(events) {
  for (const ev of events) {
    if (ev.type === 'summon') {
      app.querySelector(`[data-uid="${ev.uid}"]`)?.classList.add('summoned');
      sfx.summon();
    } else if (ev.type === 'attack') {
      app.querySelector(`[data-uid="${ev.uid}"]`)?.classList.add(ev.side === 0 ? 'lunge-up' : 'lunge-down');
      sfx.attack();
    } else if (ev.type === 'damage' || ev.type === 'poison') {
      const el = app.querySelector(`[data-uid="${ev.uid}"]`);
      el?.classList.add('shake');
      floatText(`[data-uid="${ev.uid}"]`, ev.type === 'poison' ? '☠' : `-${ev.amount}`);
      sfx.hurt();
    } else if (ev.type === 'heroDamage' || ev.type === 'fatigue') {
      floatText(`[data-hero="${ev.side ?? ev.player}"]`, `-${ev.amount}`);
      sfx.hurt();
    } else if (ev.type === 'heal' && ev.amount > 0) {
      floatText(`[data-hero="${ev.side}"]`, `+${ev.amount}`, 'heal');
      sfx.heal();
    } else if (ev.type === 'freeze') {
      floatText(`[data-uid="${ev.uid}"]`, '❄ FROZEN', 'info');
      sfx.freeze();
    } else if (ev.type === 'shieldPop') {
      floatText(`[data-uid="${ev.uid}"]`, 'SHIELD!', 'info');
      sfx.shield();
    } else if (ev.type === 'buff') {
      floatText(`[data-uid="${ev.uid}"]`, 'SURGE!', 'heal');
      sfx.heal();
    } else if (ev.type === 'death') {
      sfx.death();
    } else if (ev.type === 'draw' && ev.player === 0) {
      sfx.draw();
    } else if (ev.type === 'heroPower') {
      sfx.flare();
    } else if (ev.type === 'play') {
      sfx.play();
      const card = CARD_BY_ID[ev.cardId];
      if (card?.kind === 'spell') {
        const flash = document.createElement('div');
        flash.className = 'cast-flash';
        flash.style.background = `radial-gradient(700px 420px at 50% 46%, ${{ ember: 'rgba(255,122,60,.34)', tide: 'rgba(60,200,255,.34)', stone: 'rgba(232,182,76,.34)', gale: 'rgba(125,255,154,.30)' }[card.suit]}, transparent 70%)`;
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 620);
      }
    }
  }
}

function clearSelection() {
  ui.selectedHand = null; ui.attacker = null; ui.targets = null; ui.hint = ''; ui.flareArmed = false;
}

function afterAction(events) {
  render();
  animateEvents(events);
  const last = state.log[state.log.length - 1];
  if (last) announce(last);
  if (state.over && ui.screen === 'battle') {
    ui.busy = true;
    setTimeout(() => {
      ui.screen = 'end';
      ui.busy = false;
      if (state.winner === 0) {
        sfx.win();
        if (ui.ladder < FOES.length) {
          ui.ladder += 1;
          localStorage.setItem('ember-tide-ladder', String(ui.ladder));
        }
      } else sfx.lose();
      render();
    }, 1250);
  }
}

function startDuel() {
  const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
  aiRng = makeRng(seed ^ 0x9e3779b9);
  state = createMatch({
    seed,
    difficulty: ui.difficulty,
    foeName: FOES[Math.min(ui.ladder, FOES.length - 1)],
  });
  clearSelection();
  // The foe quietly redraws a hand it cannot play early; the player chooses on screen.
  const foeHand = state.players[1].hand.map((id) => CARD_BY_ID[id].cost);
  if (foeHand.reduce((a, b) => a + b, 0) / foeHand.length > 3.1) mulligan(state, 1, aiRng);
  ui.screen = 'mulligan';
  ui.busy = false;
  render();
  announce(`Duel against ${state.players[1].name}. Choose your opening hand.`);
}

// The foe takes one scored action, the table breathes, then it thinks again.
function runFoeTurn() {
  if (state.over) return;
  ui.busy = true;
  render();
  const step = () => {
    if (state.over || state.active !== 1) { ui.busy = false; render(); return; }
    const action = chooseAiAction(state, 1, aiRng);
    let result;
    if (action.kind === 'play') result = playCard(state, 1, action.handIndex, action.target);
    else if (action.kind === 'attack') result = attack(state, 1, action.boardIndex, action.target);
    else if (action.kind === 'heroPower') result = heroPower(state, 1, action.target);
    else result = { ok: true, events: endTurn(state) };
    if (!result.ok) result = { ok: true, events: endTurn(state) };
    afterAction(result.events);
    if (state.over) return;
    if (state.active === 0) {
      ui.busy = false;
      sfx.turn();
      ui.hint = `Your turn ${state.turn} — ${state.players[0].energy} energy. Glowing cards can be played.`;
      render();
      setTimeout(() => { if (ui.hint.startsWith('Your turn')) { ui.hint = ''; render(); } }, 2600);
      return;
    }
    setTimeout(step, 780);
  };
  setTimeout(step, 650);
}

function playerEndTurn() {
  if (ui.screen !== 'battle' || ui.busy || state.active !== 0 || state.over) return;
  clearSelection();
  afterAction(endTurn(state));
  if (!state.over) runFoeTurn();
}

function tryPlayHand(handIndex) {
  if (ui.busy || state.active !== 0 || state.over) return;
  const gate = canPlayCard(state, 0, handIndex);
  if (!gate.ok) {
    ui.hint = `Cannot play that: ${gate.why}.`;
    sfx.error();
    render();
    return;
  }
  const card = gate.card;
  if (card.kind === 'spell' && card.spell?.target) {
    ui.selectedHand = handIndex; ui.attacker = null; ui.flareArmed = false;
    ui.targets = spellTargets(state, 0, card);
    ui.hint = `${card.name}: choose a glowing target (Esc cancels).`;
    sfx.select();
    render();
    return;
  }
  clearSelection();
  const result = playCard(state, 0, handIndex, null);
  if (result.ok) afterAction(result.events);
}

function trySelectAttacker(boardIndex) {
  if (ui.busy || state.active !== 0 || state.over) return;
  const gate = canAttack(state, 0, boardIndex);
  if (!gate.ok) {
    ui.hint = gate.why + '.';
    sfx.error();
    render();
    return;
  }
  ui.attacker = boardIndex; ui.selectedHand = null; ui.flareArmed = false;
  ui.targets = attackTargets(state, 0);
  const guards = state.players[1].board.some((m) => m.kw.includes('guard'));
  ui.hint = `${gate.minion.name} (${gate.minion.atk} attack): choose a glowing target${guards ? ' — a Guard blocks the lantern' : ''}.`;
  sfx.select();
  render();
}

function tryTarget(side, index) {
  if (!ui.targets?.some((t) => t.side === side && t.index === index)) return false;
  const target = { side, index };
  let result = null;
  if (ui.selectedHand !== null) result = playCard(state, 0, ui.selectedHand, target);
  else if (ui.attacker !== null) result = attack(state, 0, ui.attacker, target);
  else if (ui.flareArmed) result = heroPower(state, 0, target);
  clearSelection();
  if (result?.ok) afterAction(result.events);
  else { ui.hint = result?.why || 'That target will not do.'; sfx.error(); render(); }
  return true;
}

function wire() {
  app.querySelector('#start')?.addEventListener('click', startDuel);
  app.querySelector('#keep-hand')?.addEventListener('click', () => {
    ui.screen = 'battle'; render(); sfx.turn();
    ui.hint = 'Your turn 1 — glowing cards can be played. Same suit again costs 1 less.';
    render();
  });
  app.querySelector('#redraw-hand')?.addEventListener('click', () => {
    mulligan(state, 0, aiRng);
    ui.screen = 'battle'; render(); sfx.draw();
    ui.hint = 'Fresh hand drawn. Your turn 1 — glowing cards can be played.';
    render();
  });
  app.querySelector('#again')?.addEventListener('click', startDuel);
  app.querySelector('#to-title')?.addEventListener('click', () => { ui.screen = 'title'; state = presetBattle(); render(); });
  app.querySelector('#new-duel')?.addEventListener('click', () => { ui.screen = 'title'; state = presetBattle(); render(); });
  app.querySelector('#end-turn')?.addEventListener('click', playerEndTurn);
  app.querySelector('#sound-toggle')?.addEventListener('click', () => {
    ui.muted = !isMuted(); setMuted(ui.muted);
    ui.hint = ui.muted ? 'Sound off.' : 'Sound on.';
    render();
  });
  app.querySelector('#hero-power')?.addEventListener('click', () => {
    if (ui.busy || state.active !== 0) return;
    ui.flareArmed = true; ui.selectedHand = null; ui.attacker = null;
    ui.targets = [{ side: 1, index: -1 }, { side: 0, index: -1 },
      ...state.players[1].board.map((_, i) => ({ side: 1, index: i })),
      ...state.players[0].board.map((_, i) => ({ side: 0, index: i }))];
    ui.hint = 'Lantern Flare: choose a target for 1 damage (Esc cancels).';
    sfx.select();
    render();
  });
  app.querySelectorAll('[data-difficulty]').forEach((btn) => btn.addEventListener('click', () => {
    ui.difficulty = btn.dataset.difficulty;
    localStorage.setItem('ember-tide-difficulty', ui.difficulty);
    sfx.select();
    render();
  }));
  app.querySelectorAll('[data-hand]').forEach((wrap) => wrap.addEventListener('click', () => {
    if (ui.screen === 'battle') tryPlayHand(Number(wrap.dataset.hand));
  }));
  app.querySelectorAll('[data-minion]').forEach((el) => el.addEventListener('click', () => {
    if (ui.screen !== 'battle') return;
    const [side, index] = el.dataset.minion.split(':').map(Number);
    if (tryTarget(side, index)) return;
    if (side === 0) trySelectAttacker(index);
  }));
  app.querySelectorAll('[data-hero]').forEach((el) => el.addEventListener('click', () => {
    if (ui.screen === 'battle') tryTarget(Number(el.dataset.hero), -1);
  }));
}

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'm' || key === 'M') {
    ui.muted = !isMuted();
    setMuted(ui.muted);
    ui.hint = ui.muted ? 'Sound off.' : 'Sound on.';
    render();
    return;
  }
  if (ui.screen === 'title' && (key === 'Enter' || key === ' ')) { event.preventDefault(); startDuel(); return; }
  if (ui.screen === 'end' && key === 'Enter') { startDuel(); return; }
  if (ui.screen !== 'battle') return;
  if (key === 'Escape') { clearSelection(); render(); return; }
  if (key === ' ') { event.preventDefault(); playerEndTurn(); return; }
  if (key === 'r' || key === 'R') { ui.screen = 'title'; state = presetBattle(); render(); return; }
  if (key === 'f' || key === 'F') { app.querySelector('#hero-power')?.click(); return; }
  if (/^[1-8]$/.test(key)) { tryPlayHand(Number(key) - 1); return; }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const n = state.players[0].hand.length;
    if (!n) return;
    const delta = key === 'ArrowRight' ? 1 : -1;
    ui.focusHand = ((ui.focusHand ?? 0) + delta + n) % n;
    const card = CARD_BY_ID[state.players[0].hand[ui.focusHand]];
    ui.hint = `${card.name} — ${card.cost} energy. ${card.text} Press Enter to play.`;
    render();
    return;
  }
  if (key === 'Enter' && ui.focusHand !== null) tryPlayHand(ui.focusHand);
});

// Screenshot states are real renders of this same code over real match state:
// ?shot=battle is a hand-built mid-duel, win/loss are that duel resolved.
function bootShot() {
  state = presetBattle();
  ui.ladder = 2;
  if (shot === 'title') { ui.screen = 'title'; }
  else if (shot === 'win' || shot === 'loss') {
    ui.screen = 'end';
    state.over = true;
    state.winner = shot === 'win' ? 0 : 1;
    if (shot === 'win') { state.players[1].hp = 0; state.players[0].cardsPlayed = 14; }
    else { state.players[0].hp = 0; state.players[1].hp = 9; state.players[0].cardsPlayed = 11; }
  } else {
    ui.screen = 'battle';
    ui.selectedHand = 0;
    ui.targets = spellTargets(state, 0, CARD_BY_ID['flame-lance']);
    ui.hint = 'Flame Lance, kindled to 1◆ — choose a glowing target. A Guard blocks attacks, not spells.';
  }
  render();
}

if (shot) bootShot();
else { state = presetBattle(); render(); }
