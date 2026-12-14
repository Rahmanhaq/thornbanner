// THORNBANNER — enemy brains. Raiders charge the nearest banner, skirmishers
// hunt the wounded, crossbows keep their distance and prefer hedge cover,
// brutes walk at the toughest target, and the Tyrant goes for Sera's banner.
// Every enemy scores every tile it can reach by the shot it would get there.

import { movementField, canHitFrom, terrainAt, manhattan } from './board-and-terrain.js';
import { previewAttack } from './damage-preview.js';

function preferredTarget(enemy, players) {
  const alive = players.filter(p => p.alive);
  if (!alive.length) return null;
  if (enemy.kind === 'skirmisher') return alive.slice().sort((a, b) => a.hp - b.hp)[0];
  if (enemy.kind === 'tyrant') return alive.find(p => p.kind === 'banneret') || alive[0];
  if (enemy.kind === 'brute') return alive.slice().sort((a, b) => b.maxHp - a.maxHp)[0];
  return alive.slice().sort((a, b) => manhattan(enemy, a) - manhattan(enemy, b))[0];
}

// Plan one enemy activation: where to move, whom to strike (or null).
export function planEnemyMove(board, units, enemy) {
  const players = units.filter(u => u.side === 'player');
  const target = preferredTarget(enemy, players);
  if (!target) return { path: [], dest: { x: enemy.x, y: enemy.y }, target: null };
  const field = enemy.rooted > 0
    ? { dist: new Map([[enemy.x + ',' + enemy.y, 0]]), pathTo: () => [] }
    : movementField(board, enemy, units);
  let best = null;
  for (const k of field.dist.keys()) {
    const [x, y] = k.split(',').map(Number);
    const from = { ...enemy, x, y };
    let score = -manhattan(from, target) * 2;
    const t = terrainAt(board, x, y);
    score += t.cover * 0.12;                       // hedge and village are worth standing in
    if (t.name === 'High Ground' && enemy.maxRange > 1) score += 3;
    if (t.name === 'Mud') score -= 2;
    let strike = null;
    for (const p of players.filter(p => p.alive)) {
      if (!canHitFrom(board, enemy, p, from)) continue;
      const pv = previewAttack(board, units, from, p);
      const value = pv.dmg * (pv.hit / 100) + (pv.lethal ? 14 : 0) + (p === target ? 4 : 0)
        - (pv.counter ? pv.counter.dmg * (pv.counter.hit / 100) * 0.6 : 0);
      if (!strike || value > strike.value) strike = { target: p, value };
    }
    if (strike) score += 30 + strike.value;
    if (enemy.kind === 'crossbow' && manhattan(from, target) < 2) score -= 12; // keep distance
    if (!best || score > best.score) best = { score, dest: { x, y }, strike };
  }
  return {
    path: field.pathTo(best.dest.x, best.dest.y),
    dest: best.dest,
    target: best.strike ? best.strike.target : null,
  };
}

// Telegraph one enemy's intent for the player: run the same brain the enemy
// turn will run, and report whom it means to strike, from where, and for how
// much — so positioning is a plan, not a guess. Null target = it advances.
export function enemyIntent(board, units, enemy, weather = 'clear') {
  const plan = planEnemyMove(board, units, enemy);
  if (!plan.target) return { enemy, dest: plan.dest, target: null, preview: null };
  const from = { ...enemy, x: plan.dest.x, y: plan.dest.y };
  const preview = previewAttack(board, units, from, plan.target, { weather });
  return { enemy, dest: plan.dest, target: plan.target, preview };
}
