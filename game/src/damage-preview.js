// THORNBANNER — honest combat maths. The preview the player reads before
// committing is exactly the roll that resolves: damage, hit chance, crit,
// the counterattack coming back, and WHY — hedge cover, high ground, mud, weather, the combo chain,
// a flank, Sera's banner. A miss afterwards repeats its reason out loud.

import { terrainAt, manhattan } from './board-and-terrain.js';
import { weatherMod, comboBonus } from './weather-and-combos.js';

export function bannerAura(units, unit) {
  return units.some(u => u.alive && u.side === unit.side && u.kind === 'banneret' && u !== unit && manhattan(u, unit) <= 2);
}

export function isFlanked(units, attacker, defender) {
  // Another ally of the attacker stands beside the defender: the defender
  // cannot face both, so the strike lands harder and surer.
  return units.some(u => u.alive && u.side === attacker.side && u !== attacker && manhattan(u, defender) === 1);
}

export function previewAttack(board, units, attacker, defender, opts = {}) {
  const notes = [];
  let dmg = attacker.dmg + (opts.dmgBonus || 0);
  let hit = attacker.hit;
  const defTerrain = terrainAt(board, defender.x, defender.y);
  const atkTerrain = terrainAt(board, attacker.x, attacker.y);
  if (bannerAura(units, attacker)) { dmg += 2; notes.push("Sera's banner +2"); }
  if (isFlanked(units, attacker, defender)) { dmg += 2; hit += 10; notes.push('Flanked +2 dmg +10%'); }
  if (defTerrain.cover) { hit -= defTerrain.cover; notes.push(`${defTerrain.name.replace('Thorn ','')} cover -${defTerrain.cover}% hit`); }
  if (defTerrain.name === 'Mud') { hit += 10; notes.push('Target in mud +10% hit'); }
  if (atkTerrain.name === 'High Ground') { hit += 10; notes.push('High ground +10% hit'); }
  const dist0 = manhattan(attacker, defender);
  const wm = weatherMod(opts.weather || 'clear', attacker, dist0);
  if (wm.hit) { hit += wm.hit; if (wm.note) notes.push(wm.note); }
  const combo = comboBonus(opts.combo);
  if (combo) { dmg += combo; notes.push(`Combo x${opts.combo} +${combo} dmg`); }
  if (defTerrain.name === 'High Ground' && atkTerrain.name !== 'High Ground') { hit -= 10; notes.push('Shooting uphill -10% hit'); }
  hit = Math.max(5, Math.min(98, hit));
  const crit = 10 + wm.crit;
  const critDmg = Math.round(dmg * 1.5);
  // Counterattack: defender strikes back if the attacker is inside its range.
  const dist = manhattan(attacker, defender);
  let counter = null;
  if (defender.alive && dist >= defender.minRange && dist <= defender.maxRange) {
    let cHit = defender.hit - (atkTerrain.cover || 0)
      + weatherMod(opts.weather || 'clear', defender, dist).hit;
    counter = {
      dmg: Math.max(1, defender.dmg - 2),
      hit: Math.max(5, Math.min(98, cHit)),
    };
  }
  return { dmg, hit, crit, critDmg, counter, notes, lethal: dmg >= defender.hp };
}

// Resolve one strike. Returns a report the battle log and floating text use,
// including the reason a shot missed — feedback, not silence.
export function resolveStrike(board, units, attacker, defender, rng, opts = {}) {
  const p = previewAttack(board, units, attacker, defender, opts);
  const roll = Math.floor(rng() * 100);
  if (roll >= p.hit) {
    const reason = p.notes.find(n => n.includes('cover')) || p.notes[0] || 'the shot went wide';
    return { hit: false, dmg: 0, crit: false, preview: p, text: `MISS — ${p.hit}% vs ${reason}` };
  }
  const crit = rng() * 100 < p.crit;
  const dmg = crit ? p.critDmg : p.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  if (defender.hp === 0) defender.alive = false;
  return { hit: true, dmg, crit, preview: p, killed: !defender.alive, text: crit ? `CRIT ${dmg}!` : `${dmg}` };
}
