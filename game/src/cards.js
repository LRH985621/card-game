// Ember & Tide — the card pool. Four suits, told apart by colour AND shape:
// Ember (flame, aggression), Tide (drop, healing and draw),
// Stone (peak, guards and armour), Gale (swirl, speed and poison).
// Every card is original: names, numbers and art glyphs were written for this game.

export const SUITS = {
  ember: { name: 'Ember', glyph: '▲', colour: '#ff7a3c', deep: '#7a2408', motto: 'Burn first, ask later' },
  tide: { name: 'Tide', glyph: '●', colour: '#3cc8ff', deep: '#0a3a5c', motto: 'The river always returns' },
  stone: { name: 'Stone', glyph: '■', colour: '#e8b64c', deep: '#5c3d08', motto: 'Stand, and the storm breaks' },
  gale: { name: 'Gale', glyph: '◆', colour: '#7dff9a', deep: '#14532a', motto: 'Gone before you blink' },
};

// kind: 'minion' stands on the table and fights; 'spell' resolves at once.
// kw: rush = may attack the turn it arrives; guard = enemies must attack it first;
//     shield = ignores the first damage it takes; poison = destroys any minion it wounds.
export const CARDS = [
  // ---- Ember: cheap fire, direct damage, a board-clearing wildfire
  { id: 'spark-imp', name: 'Spark Imp', suit: 'ember', cost: 1, kind: 'minion', atk: 2, hp: 1, kw: ['rush'], art: '♨', text: 'Rush. A grin made of cinders.' },
  { id: 'cinder-hound', name: 'Cinder Hound', suit: 'ember', cost: 2, kind: 'minion', atk: 3, hp: 2, kw: [], art: '♞', text: 'It fetches burning sticks. Only burning sticks.' },
  { id: 'forge-golem', name: 'Forge Golem', suit: 'ember', cost: 4, kind: 'minion', atk: 5, hp: 5, kw: [], art: '♜', text: 'Hammered out of a volcano\'s bad mood.' },
  { id: 'flame-lance', name: 'Flame Lance', suit: 'ember', cost: 2, kind: 'spell', art: '➤', text: 'Deal 3 damage to any target.', spell: { type: 'damage', amount: 3, target: 'any' } },
  { id: 'wildfire', name: 'Wildfire', suit: 'ember', cost: 3, kind: 'spell', art: '✹', text: 'Deal 2 damage to all enemy minions.', spell: { type: 'damageAllEnemyMinions', amount: 2 } },

  // ---- Tide: draw, healing, freezing the opponent's plans
  { id: 'mist-sprite', name: 'Mist Sprite', suit: 'tide', cost: 1, kind: 'minion', atk: 1, hp: 3, kw: [], art: '♟', text: 'When played, draw a card.', onPlay: { type: 'draw', amount: 1 } },
  { id: 'river-sage', name: 'River Sage', suit: 'tide', cost: 3, kind: 'minion', atk: 2, hp: 4, kw: [], art: '♝', text: 'When played, heal your hero for 4.', onPlay: { type: 'healHero', amount: 4 } },
  { id: 'deep-leviathan', name: 'Deep Leviathan', suit: 'tide', cost: 6, kind: 'minion', atk: 7, hp: 8, kw: [], art: '♛', text: 'The tide keeps its oldest promise last.' },
  { id: 'undertow', name: 'Undertow', suit: 'tide', cost: 2, kind: 'spell', art: '≋', text: 'Freeze an enemy minion: it cannot attack next turn. Draw a card.', spell: { type: 'freeze', target: 'enemyMinion', draw: 1 } },
  { id: 'spring-tide', name: 'Spring Tide', suit: 'tide', cost: 3, kind: 'spell', art: '❧', text: 'Heal your hero for 6. Draw a card.', spell: { type: 'healHero', amount: 6, draw: 1 } },

  // ---- Stone: guards that must be answered, armour, the quake
  { id: 'pebble-guard', name: 'Pebble Guard', suit: 'stone', cost: 1, kind: 'minion', atk: 0, hp: 4, kw: ['guard'], art: '⬟', text: 'Guard. Small. Immovable. Proud.' },
  { id: 'rampart-knight', name: 'Rampart Knight', suit: 'stone', cost: 3, kind: 'minion', atk: 2, hp: 6, kw: ['guard'], art: '♞', text: 'Guard. Her shield is a door that only opens one way.' },
  { id: 'mountain-elder', name: 'Mountain Elder', suit: 'stone', cost: 5, kind: 'minion', atk: 6, hp: 8, kw: ['guard'], art: '▲', text: 'Guard. He remembers when the valley was a sea.' },
  { id: 'stone-skin', name: 'Stone Skin', suit: 'stone', cost: 1, kind: 'spell', art: '⬢', text: 'Give a friendly minion +0/+3 and Shield.', spell: { type: 'buff', atk: 0, hp: 3, shield: true, target: 'friendlyMinion' } },
  { id: 'quake', name: 'Quake', suit: 'stone', cost: 4, kind: 'spell', art: '⌁', text: 'Deal 3 damage to ALL minions.', spell: { type: 'damageAllMinions', amount: 3 } },

  // ---- Gale: free tempo, poison, attacking twice
  { id: 'swift-sparrow', name: 'Swift Sparrow', suit: 'gale', cost: 0, kind: 'minion', atk: 1, hp: 1, kw: ['rush'], art: '➶', text: 'Rush. Free as the morning it steals.' },
  { id: 'venom-dancer', name: 'Venom Dancer', suit: 'gale', cost: 2, kind: 'minion', atk: 2, hp: 3, kw: ['poison'], art: '♟', text: 'Poison. Every step is the last one you watch.' },
  { id: 'storm-roc', name: 'Storm Roc', suit: 'gale', cost: 4, kind: 'minion', atk: 4, hp: 4, kw: ['rush'], art: '✦', text: 'Rush. Thunder arrives a breath after she does.' },
  { id: 'gust', name: 'Gust', suit: 'gale', cost: 1, kind: 'spell', art: '➳', text: 'Deal 1 damage to any target. Draw a card.', spell: { type: 'damage', amount: 1, target: 'any', draw: 1 } },
  { id: 'second-wind', name: 'Second Wind', suit: 'gale', cost: 2, kind: 'spell', art: '↻', text: 'Give a friendly minion +2/+0. It may attack again.', spell: { type: 'buff', atk: 2, hp: 0, refresh: true, target: 'friendlyMinion' } },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// The 24-card duelling deck both sides draw from. Two copies of the workhorses,
// one of each finisher, so games swing on timing rather than on a rigged list.
export const DECK_RECIPE = [
  'swift-sparrow', 'swift-sparrow', 'spark-imp', 'spark-imp', 'pebble-guard', 'pebble-guard',
  'mist-sprite', 'mist-sprite', 'gust', 'stone-skin',
  'cinder-hound', 'cinder-hound', 'venom-dancer', 'venom-dancer', 'flame-lance', 'flame-lance', 'undertow',
  'rampart-knight', 'river-sage', 'wildfire', 'spring-tide', 'second-wind',
  'forge-golem', 'storm-roc',
];

// The hard opponent trades its weakest cards up; the easy one plays a thinner list.
export const HARD_DECK_RECIPE = [
  'swift-sparrow', 'spark-imp', 'spark-imp', 'pebble-guard', 'pebble-guard',
  'mist-sprite', 'mist-sprite', 'gust', 'gust', 'stone-skin',
  'cinder-hound', 'cinder-hound', 'venom-dancer', 'venom-dancer', 'flame-lance', 'flame-lance', 'undertow', 'undertow',
  'rampart-knight', 'rampart-knight', 'river-sage', 'wildfire', 'second-wind',
  'forge-golem', 'storm-roc', 'mountain-elder', 'deep-leviathan', 'quake',
];

export const KEYWORD_TEXT = {
  rush: 'Rush — may attack the turn it is played',
  guard: 'Guard — enemies must attack this first',
  shield: 'Shield — ignores the first damage it takes',
  poison: 'Poison — destroys any minion it damages',
  frozen: 'Frozen — cannot attack this turn',
};
