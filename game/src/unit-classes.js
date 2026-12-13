// THORNBANNER — six company classes with distinct silhouettes and one active
// ability each, plus four enemy kinds and the Thorn Tyrant who ends the campaign.
// Abilities are built to combine: the Banneret's aura feeds the Lancer's charge,
// the Sapper burns the hedge the Archer was shooting around, the Warden roots
// what the Chirurgeon cannot out-heal.

export const CLASSES = {
  lancer: {
    name: 'Lancer', glyph: 'L', hp: 24, move: 5, minRange: 1, maxRange: 1, dmg: 9, hit: 88, speed: 8,
    color: '#3f7fbf', dark: '#274e78', ability: 'Piercing Charge', cooldown: 3,
    blurb: 'Long spear, longer reach. Charge hits at range 2 for +4.',
  },
  archer: {
    name: 'Archer', glyph: 'A', hp: 17, move: 4, minRange: 2, maxRange: 3, dmg: 8, hit: 86, speed: 9,
    color: '#4d9e57', dark: '#2e6336', ability: 'Thorn Volley', cooldown: 3,
    blurb: 'Range 2-3, +1 from high ground. Volley splashes a cross of tiles.',
  },
  sapper: {
    name: 'Sapper', glyph: 'S', hp: 19, move: 4, minRange: 1, maxRange: 2, dmg: 6, hit: 84, speed: 6,
    color: '#c47b2a', dark: '#7d4c16', ability: 'Burn / Bomb', cooldown: 2,
    blurb: 'Burns a hedge tile away, or bombs a cross of enemies for 6.',
  },
  banneret: {
    name: 'Banneret', glyph: 'B', hp: 21, move: 4, minRange: 1, maxRange: 1, dmg: 7, hit: 87, speed: 7,
    color: '#b03a5b', dark: '#6e2138', ability: 'Rally', cooldown: 3,
    blurb: 'Aura: allies within 2 deal +2. Rally mends allies within 2 for 6.',
  },
  chirurgeon: {
    name: 'Chirurgeon', glyph: 'C', hp: 16, move: 4, minRange: 1, maxRange: 2, dmg: 4, hit: 82, speed: 10,
    color: '#e8e3d5', dark: '#8a8271', ability: 'Mend', cooldown: 1,
    blurb: 'Field surgeon. Mend restores 10 HP at range 2 — no counterattack.',
  },
  warden: {
    name: 'Thornwarden', glyph: 'W', hp: 32, move: 3, minRange: 1, maxRange: 1, dmg: 10, hit: 85, speed: 4,
    color: '#5b7a3a', dark: '#36491f', ability: 'Root', cooldown: 3,
    blurb: 'A walking hedge. Root pins an enemy in place for a turn.',
  },
};

export const ENEMY_KINDS = {
  raider: {
    name: 'Raider', glyph: 'R', hp: 18, move: 5, minRange: 1, maxRange: 1, dmg: 7, hit: 84, speed: 7,
    color: '#a03c2e', dark: '#5f2118', blurb: 'Fast and greedy; runs at the nearest banner.',
  },
  crossbow: {
    name: 'Crossbow', glyph: 'X', hp: 15, move: 3, minRange: 2, maxRange: 3, dmg: 7, hit: 83, speed: 5,
    color: '#7a4a8f', dark: '#472a57', blurb: 'Keeps its distance and shoots over the hedge.',
  },
  brute: {
    name: 'Brute', glyph: 'U', hp: 30, move: 3, minRange: 1, maxRange: 1, dmg: 11, hit: 80, speed: 3,
    color: '#6e3b2a', dark: '#402216', blurb: 'Slow, enormous, hits like a falling gate.',
  },
  skirmisher: {
    name: 'Skirmisher', glyph: 'K', hp: 14, move: 6, minRange: 1, maxRange: 2, dmg: 6, hit: 88, speed: 11,
    color: '#b8862b', dark: '#6e5014', blurb: 'Darts in, throws, darts out. Hunt the wounded.',
  },
  tyrant: {
    name: 'Thorn Tyrant', glyph: '♛', hp: 40, move: 3, minRange: 1, maxRange: 2, dmg: 11, hit: 86, speed: 6,
    color: '#3d2b4f', dark: '#1e1429', blurb: 'The hedge itself, crowned. Defeat him to end the war.',
  },
};

export const COMPANY = [
  { cls: 'lancer', name: 'Bram' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'sapper', name: 'Odile' },
  { cls: 'banneret', name: 'Sera' },
  { cls: 'chirurgeon', name: 'Tomas' },
  { cls: 'warden', name: 'Hollis' },
];

let nextId = 1;
export function makeUnit(kind, side, x, y, name = null, hpScale = 1) {
  const base = side === 'player' ? CLASSES[kind] : ENEMY_KINDS[kind];
  const hp = Math.round(base.hp * hpScale);
  return {
    id: nextId++, kind, side, x, y,
    name: name || base.name,
    className: base.name, glyph: base.glyph,
    hp, maxHp: hp, move: base.move,
    minRange: base.minRange, maxRange: base.maxRange,
    dmg: base.dmg, hit: base.hit, speed: base.speed,
    color: base.color, dark: base.dark,
    ability: base.ability || null, cooldownMax: base.cooldown || 0, cooldown: 0,
    acted: false, moved: false, alive: true, rooted: 0, flash: 0,
  };
}
