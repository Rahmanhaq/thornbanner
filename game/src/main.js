// THORNBANNER — hold the hedge line. A complete turn-based tactics campaign:
// 8 maps that end under rain, fog, wind and storm, 6 unit classes whose
// abilities combine into a combo chain, secondary objectives, mid-battle
// reinforcements, a memorial wall for the fallen, terrain that changes the
// plan, a readable turn order, and damage previews before you commit.
// Click a unit, click a blue tile to move, click a red-ringed enemy to
// preview, click again to strike. Space ends the turn, Tab cycles units.

import { COLS, ROWS, TERRAIN, terrainAt, movementField, rangeTiles, canHitFrom, manhattan, key } from './board-and-terrain.js';
import { CLASSES, ENEMY_KINDS, COMPANY, makeUnit } from './unit-classes.js';
import { MAPS } from './campaign-maps.js';
import { previewAttack, resolveStrike } from './damage-preview.js';
import { planEnemyMove, enemyIntent } from './enemy-ai.js';
import { CELL, BOARD_X, BOARD_Y, tileCenter, drawTerrain, drawUnit, pill, roundRect } from './render-board.js';
import { sfx, toggleMute, muted } from './sound.js';
import { WEATHER, weatherMod, comboBonus } from './weather-and-combos.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const rng = Math.random;

const save = JSON.parse(localStorage.getItem('thornbanner') || '{"unlocked":1,"medals":{},"glory":0}');
save.stars = save.stars || {}; save.memorial = save.memorial || [];
function persist() { localStorage.setItem('thornbanner', JSON.stringify(save)); }

let screen = 'title';           // title | campaign | battle
let showHelp = false;
let buttons = [];
let battle = null;
let cursor = { x: 1, y: 4 };
let hover = null;

function log(text) { battle.log.unshift(text); battle.log = battle.log.slice(0, 6); }
function floater(x, y, text, color = '#fff') {
  battle.floaters.push({ x, y, text, color, t: performance.now() });
}

function startBattle(mapIdx, opts = {}) {
  const map = MAPS[mapIdx];
  const board = map.rows.map(r => r.split(''));
  const units = [];
  COMPANY.forEach((c, i) => {
    const [x, y] = map.players[i];
    const u = makeUnit(c.cls, 'player', x, y, c.name);
    if (opts.companyHp && opts.companyHp[c.name]) u.hp = Math.min(u.maxHp, opts.companyHp[c.name]);
    units.push(u);
  });
  const scale = opts.skirmish ? 1.1 : 1;
  for (const [kind, x, y] of map.enemies) units.push(makeUnit(kind, 'enemy', x, y, null, scale));
  battle = {
    mapIdx, map, board, units, turn: 1, phase: 'player',
    selected: null, field: null, previewTarget: null, abilityMode: false,
    log: [], floaters: [], glory: 0, fallen: [], over: false, result: null,
    weather: map.weather || 'clear', combo: 0, bestCombo: 0, reinforced: false,
    skirmish: !!opts.skirmish, busy: false, preMove: null, startedAt: performance.now(),
    showIntents: true, intentCache: null,
  };
  log(map.intro);
  log(`Objective: ${map.objective}. Secondary: ${map.secondary} (+50 glory).`);
  log(`${WEATHER[battle.weather].icon} Weather: ${WEATHER[battle.weather].blurb}.`);
  screen = 'battle';
  selectUnit(units.find(u => u.side === 'player'));
}

function players() { return battle.units.filter(u => u.side === 'player'); }
function enemies() { return battle.units.filter(u => u.side === 'enemy'); }
function unitAt(x, y) { return battle.units.find(u => u.alive && u.x === x && u.y === y); }

function selectUnit(u) {
  battle.selected = u || null;
  battle.previewTarget = null;
  battle.abilityMode = false;
  battle.field = u && u.side === 'player' && !u.acted && !u.moved
    ? movementField(battle.board, u, battle.units) : null;
  if (u) { cursor = { x: u.x, y: u.y }; sfx.select(); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function animatePath(u, path, fast = false) {
  for (const step of path) {
    const sx = u.x, sy = u.y, steps = fast ? 1 : 6;
    for (let i = 1; i <= steps; i++) {
      u.x = sx + (step.x - sx) * i / steps;
      u.y = sy + (step.y - sy) * i / steps;
      if (!fast) await sleep(16);
    }
    u.x = step.x; u.y = step.y;
    if (!fast) sfx.step();
  }
}

function checkEnd() {
  if (battle.over) return true;
  const tyrant = enemies().find(u => u.kind === 'tyrant');
  let win = null;
  if (battle.map.kind === 'boss' && tyrant && !tyrant.alive) win = true;
  else if (battle.map.kind === 'rout' && enemies().every(u => !u.alive)) win = true;
  else if (battle.map.kind === 'hold' && battle.turn > battle.map.holdTurns) win = true;
  if (players().every(u => !u.alive)) win = false;
  if (win === null) return false;
  battle.over = true;
  const fallenNames = battle.fallen;
  const medal = win ? (battle.turn <= battle.map.par && !fallenNames.length ? 'GOLD' : battle.turn <= battle.map.par + 2 ? 'SILVER' : 'BRONZE') : null;
  const secondary = win && secondaryDone();
  const glory = win ? 100 + Math.max(0, (battle.map.par + 3 - battle.turn)) * 15
    + players().filter(u => u.alive).length * 10 + (secondary ? 50 : 0) : 0;
  battle.result = { win, medal, glory, turns: battle.turn, fallen: fallenNames, secondary };
  for (const n of fallenNames) {
    const entry = `${n} — fell on ${(battle.map.name.split('· ')[1] || battle.map.name)}`;
    if (!save.memorial.some(m => m.startsWith(n + ' '))) save.memorial.push(entry);
  }
  if (secondary && !battle.skirmish) save.stars[battle.mapIdx] = true;
  persist();
  if (win && !battle.skirmish) {
    save.unlocked = Math.max(save.unlocked, Math.min(8, battle.mapIdx + 2));
    const rank = { GOLD: 3, SILVER: 2, BRONZE: 1 };
    if (!save.medals[battle.mapIdx] || rank[medal] > rank[save.medals[battle.mapIdx]]) save.medals[battle.mapIdx] = medal;
    save.glory += glory; persist();
  }
  if (win) sfx.win(); else sfx.lose();
  return true;
}

function secondaryDone() {
  switch (battle.map.secondaryKind) {
    case 'no-fallen': return battle.fallen.length === 0;
    case 'slay-brute': return enemies().filter(e => e.kind === 'brute').every(e => !e.alive);
    case 'slay-crossbows': return enemies().filter(e => e.kind === 'crossbow').every(e => !e.alive);
    case 'under-par': return battle.turn < battle.map.par;
    default: return false;
  }
}

// The Tyrant at half health: the hedge wakes up angry — +2 damage and
// +1 range for the rest of the fight, announced where everyone can see it.
function maybeEnrage(u) {
  if (u.kind !== 'tyrant' || !u.alive || u.enraged || u.hp > u.maxHp / 2) return;
  u.enraged = true; u.dmg += 2; u.maxRange += 1;
  floater(u.x, u.y, '🌩 THORNS AWAKEN! +2 DMG', '#ff8a7a');
  log('🌩 The Thorn Tyrant is wounded — THORNS AWAKEN: +2 damage, +1 range!');
  sfx.crit();
}

// Mid-battle reinforcements march in from the map edge on their turn.
function spawnReinforcements() {
  const r = battle.map.reinforcements;
  if (!r || battle.reinforced || battle.turn < r.turn) return;
  battle.reinforced = true;
  let arrived = 0;
  for (const [kind, x, y] of r.units) {
    const spots = [[x, y], [x, y + 1], [x, y - 1], [x + (x === 0 ? 1 : -1), y]];
    const spot = spots.find(([sx, sy]) => sx >= 0 && sy >= 0 && sx < COLS && sy < ROWS
      && TERRAIN[battle.board[sy][sx]].passable && !unitAt(sx, sy));
    if (!spot) continue;
    const u = makeUnit(kind, 'enemy', spot[0], spot[1]);
    battle.units.push(u); arrived++;
    floater(spot[0], spot[1], '⚠ REINFORCEMENTS', '#ff8a7a');
  }
  if (arrived) { log(`⚠ Enemy reinforcements arrive — ${arrived} more to defeat!`); sfx.bell(); }
}

function bumpCombo(u, why) {
  if (u.side !== 'player') return;
  battle.combo++;
  battle.bestCombo = Math.max(battle.bestCombo, battle.combo);
  if (battle.combo >= 2) {
    floater(u.x, u.y, `COMBO x${battle.combo} +${comboBonus(battle.combo)} dmg next`, '#ffd873');
    log(`Combo x${battle.combo} (${why}) — next strike +${comboBonus(battle.combo)} damage.`);
  }
}

function afterAction(u) {
  u.acted = true;
  battle.previewTarget = null;
  battle.abilityMode = false;
  battle.field = null;
  if (checkEnd()) return;
  const next = players().find(p => p.alive && !p.acted);
  selectUnit(next || u);
}

async function strike(attacker, defender, opts = {}) {
  if (attacker.maxRange > 1) sfx.bow(); else sfx.spear();
  await sleep(opts.fast ? 0 : 160);
  opts = { ...opts, weather: battle.weather,
    combo: attacker.side === 'player' ? battle.combo : 0 };
  const r = resolveStrike(battle.board, battle.units, attacker, defender, rng, opts);
  floater(defender.x, defender.y, r.text, r.hit ? (r.crit ? '#ffd873' : '#ffffff') : '#bcd6ff');
  if (r.hit) { if (r.crit) sfx.crit(); else sfx.hit(); } else sfx.miss();
  log(r.hit
    ? `${attacker.name} hits ${defender.name} for ${r.dmg}${r.crit ? ' (CRIT)' : ''}${r.killed ? ' — fallen!' : ''}`
    : `${attacker.name} → ${defender.name}: ${r.text}`);
  if (r.killed) {
    sfx.fall();
    if (defender.side === 'player') battle.fallen.push(defender.name);
    else { battle.glory += defender.kind === 'tyrant' ? 150 : 25; bumpCombo(attacker, 'kill'); }
  }
  maybeEnrage(defender);
  await sleep(opts.fast ? 0 : 320);
  // Counterattack, if the defender still stands and can reach back.
  if (defender.alive && r.preview.counter && !opts.noCounter) {
    const back = resolveStrike(battle.board, battle.units, defender, attacker, rng,
      { dmgBonus: -2, weather: battle.weather });
    floater(attacker.x, attacker.y, back.hit ? `counter ${back.dmg}` : 'counter MISS', '#ffb3a3');
    log(back.hit ? `${defender.name} counters ${attacker.name} for ${back.dmg}` : `${defender.name}'s counter misses`);
    if (back.killed) {
      sfx.fall();
      if (attacker.side === 'player') battle.fallen.push(attacker.name);
    }
    await sleep(opts.fast ? 0 : 300);
  }
  return r;
}

async function doAttack(target) {
  const u = battle.selected;
  if (!u || battle.busy) return;
  battle.busy = true;
  await strike(u, target);
  battle.busy = false;
  afterAction(u);
}

function abilityTiles(u) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(u, { x, y });
    if (u.kind === 'lancer' && d >= 1 && d <= 2 && unitAt(x, y)?.side === 'enemy') tiles.push({ x, y });
    if (u.kind === 'archer' && d >= 2 && d <= 4) tiles.push({ x, y });
    if (u.kind === 'sapper' && d >= 1 && d <= 2) tiles.push({ x, y });
    if (u.kind === 'chirurgeon' && d <= 2 && unitAt(x, y)?.side === 'player' && unitAt(x, y).hp < unitAt(x, y).maxHp) tiles.push({ x, y });
    if (u.kind === 'warden' && d >= 1 && d <= 2 && unitAt(x, y)?.side === 'enemy') tiles.push({ x, y });
  }
  return tiles;
}

async function useAbility(x, y) {
  const u = battle.selected;
  if (!u || battle.busy) return;
  battle.busy = true;
  const target = unitAt(x, y);
  if (u.kind === 'lancer' && target) {
    log(`${u.name} charges — Piercing Charge!`);
    await strike(u, target, { dmgBonus: 4 });
  } else if (u.kind === 'archer') {
    sfx.bow(); log(`${u.name} looses a Thorn Volley!`);
    for (const e of enemies().filter(e => e.alive && manhattan(e, { x, y }) <= 1)) {
      e.hp = Math.max(0, e.hp - 5); e.flash = 1;
      floater(e.x, e.y, 'volley 5', '#ffd873');
      if (e.hp === 0) { e.alive = false; battle.glory += 25; log(`${e.name} falls to the volley`); }
    }
    await sleep(350);
  } else if (u.kind === 'sapper') {
    if (battle.board[y][x] === 'H') {
      battle.board[y][x] = '.';
      sfx.fire(); floater(x, y, 'HEDGE BURNED', '#ff9a3c');
      log(`${u.name} burns the hedge — cover gone!`);
    } else {
      sfx.fire(); log(`${u.name} bombs the tile!`);
      for (const e of enemies().filter(e => e.alive && manhattan(e, { x, y }) <= 1)) {
        e.hp = Math.max(0, e.hp - 6); e.flash = 1;
        floater(e.x, e.y, 'bomb 6', '#ff9a3c');
        if (e.hp === 0) { e.alive = false; battle.glory += 25; log(`${e.name} falls to the bomb`); }
      }
    }
    await sleep(350);
  } else if (u.kind === 'chirurgeon' && target) {
    target.hp = Math.min(target.maxHp, target.hp + 10);
    sfx.heal(); floater(target.x, target.y, '+10 HP', '#8fe388');
    log(`${u.name} mends ${target.name} for 10`);
    await sleep(300);
  } else if (u.kind === 'warden' && target) {
    target.rooted = 1;
    target.hp = Math.max(0, target.hp - 3); target.flash = 1;
    if (target.hp === 0) { target.alive = false; battle.glory += 25; }
    floater(target.x, target.y, 'ROOTED -3', '#a8c686');
    log(`${u.name} roots ${target.name} in place`);
    await sleep(320);
  }
  u.cooldown = u.cooldownMax;
  bumpCombo(u, u.ability);
  battle.busy = false;
  afterAction(u);
}

async function rally() {
  const u = battle.selected;
  if (!u || battle.busy) return;
  battle.busy = true;
  sfx.bell();
  for (const p of players().filter(p => p.alive && manhattan(p, u) <= 2)) {
    p.hp = Math.min(p.maxHp, p.hp + 6);
    floater(p.x, p.y, '+6 rally', '#ffb3c8');
  }
  log(`${u.name} rallies the company (+6 HP around the banner)`);
  u.cooldown = u.cooldownMax;
  bumpCombo(u, 'Rally');
  await sleep(350);
  battle.busy = false;
  afterAction(u);
}

async function endTurn(fast = false) {
  if (!battle || battle.over || battle.phase !== 'player' || battle.busy) return;
  battle.combo = 0;
  battle.phase = 'enemy';
  battle.selected = null; battle.field = null; battle.previewTarget = null;
  log(`— Enemy turn ${battle.turn} —`);
  for (const e of enemies().filter(e => e.alive).sort((a, b) => b.speed - a.speed)) {
    if (battle.over) break;
    const plan = planEnemyMove(battle.board, battle.units, e);
    battle.activeEnemy = e;
    if (plan.path.length) await animatePath(e, plan.path, fast);
    if (plan.target && plan.target.alive && canHitFrom(battle.board, e, plan.target)) {
      await strike(e, plan.target, { fast });
    }
    if (e.rooted > 0) e.rooted--;
    if (checkEnd()) break;
    if (!fast) await sleep(140);
  }
  battle.activeEnemy = null;
  if (battle.over) return;
  battle.turn++;
  battle.phase = 'player';
  for (const u of battle.units) {
    u.acted = false; u.moved = false;
    if (u.cooldown > 0) u.cooldown--;
    if (u.alive && battle.board[u.y][u.x] === 'V') {
      u.hp = Math.min(u.maxHp, u.hp + 3);
      floater(u.x, u.y, 'village +3', '#8fe388');
    }
  }
  log(`— Your turn ${battle.turn}: ${battle.map.objective} —`);
  spawnReinforcements();
  if (!checkEnd()) selectUnit(players().find(p => p.alive));
}

async function clickTile(x, y) {
  if (!battle || battle.over || battle.phase !== 'player' || battle.busy) return;
  cursor = { x, y };
  const clicked = unitAt(x, y);
  const sel = battle.selected;
  if (battle.abilityMode && sel) {
    if (abilityTiles(sel).some(t => t.x === x && t.y === y)) { await useAbility(x, y); return; }
    battle.abilityMode = false; return;
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
  if (!sel || sel.acted) return;
  if (clicked && clicked.side === 'enemy') {
    if (canHitFrom(battle.board, sel, clicked)) {
      if (battle.previewTarget === clicked) { await doAttack(clicked); }
      else { battle.previewTarget = clicked; sfx.select(); }
    } else {
      battle.previewTarget = clicked; // still show why: out of range
      log(`${clicked.name} is out of ${sel.name}'s range — move closer (blue tiles).`);
    }
    return;
  }
  if (battle.field && battle.field.dist.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
    battle.busy = true;
    battle.preMove = { x: sel.x, y: sel.y };
    await animatePath(sel, battle.field.pathTo(x, y));
    sel.moved = true;
    battle.field = null;
    battle.busy = false;
    const t = terrainAt(battle.board, x, y);
    log(`${sel.name} moves to ${t.name}${t.cover ? ` (+${t.cover}% evade)` : ''}. Now strike, use an ability, or Wait.`);
    // Auto-preview the best target in range so the damage panel is one glance away.
    const inRange = enemies().filter(e => e.alive && canHitFrom(battle.board, sel, e));
    battle.previewTarget = inRange[0] || null;
  }
}

// ---------------------------------------------------------------- drawing
function button(x, y, w, h, label, action, opts = {}) {
  buttons.push({ x, y, w, h, label, action, disabled: opts.disabled });
  ctx.fillStyle = opts.disabled ? 'rgba(70,70,60,0.85)' : (opts.bg || '#31481f');
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.border || '#d8c9a3'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#a9a294' : '#f7efda';
  ctx.font = `700 ${opts.size || 16}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(22,28,17,0.94)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#8a7a52'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}
function text(str, x, y, size = 15, color = '#f3ead2', bold = false, align = 'left') {
  ctx.font = `${bold ? '700 ' : ''}${size}px Georgia, serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y); ctx.textAlign = 'left';
}

function drawTurnOrder() {
  // The turn order ribbon: every living unit by speed, acted ones dimmed,
  // the selected unit ringed in gold — whose move it is, at a glance.
  const order = battle.units.filter(u => u.alive).slice().sort((a, b) => b.speed - a.speed || a.id - b.id);
  pill(ctx, 20, 14, 'TURN ORDER', { size: 14, bg: '#31481f', border: '#d8c9a3' });
  let x = 158;
  for (const u of order) {
    const w = 74;
    if (x + w > 1050) break;
    ctx.fillStyle = u.side === 'player' ? 'rgba(39,78,120,0.92)' : 'rgba(126,31,22,0.92)';
    if (u.acted || (battle.phase === 'enemy' && u.side === 'player')) ctx.fillStyle = 'rgba(60,60,52,0.85)';
    roundRect(ctx, x, 12, w, 34, 8); ctx.fill();
    if (battle.selected === u || battle.activeEnemy === u) {
      ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 3; roundRect(ctx, x, 12, w, 34, 8); ctx.stroke();
    }
    text(u.glyph, x + 8, 29, 17, '#fff', true);
    text(u.name.slice(0, 7), x + 26, 23, 11.5, '#fff', true);
    text(`HP ${u.hp}`, x + 26, 37, 10.5, '#ffe9b8');
    x += w + 5;
  }
  pill(ctx, 1062, 14, battle.phase === 'player' ? `▶ YOUR TURN ${battle.turn}` : `✖ ENEMY TURN ${battle.turn}`,
    { size: 15, bg: battle.phase === 'player' ? '#274e78' : '#7e1f16', border: '#ffd873' });
}

function drawOverlays() {
  const sel = battle.selected;
  if (battle.phase !== 'player' || !sel || sel.acted) return;
  // Range overlay first (translucent red — never hides the board),
  // then movement tiles (translucent blue) on top.
  for (const t of rangeTiles(battle.board, sel)) {
    ctx.fillStyle = 'rgba(224,52,36,0.38)';
    ctx.fillRect(BOARD_X + t.x * CELL + 2, BOARD_Y + t.y * CELL + 2, CELL - 4, CELL - 4);
    ctx.strokeStyle = 'rgba(255,110,88,0.95)'; ctx.lineWidth = 2.2;
    ctx.strokeRect(BOARD_X + t.x * CELL + 2.5, BOARD_Y + t.y * CELL + 2.5, CELL - 5, CELL - 5);
  }
  if (battle.field) {
    for (const k of battle.field.dist.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x === sel.x && y === sel.y) continue;
      ctx.fillStyle = 'rgba(52,132,255,0.42)';
      ctx.fillRect(BOARD_X + x * CELL + 2, BOARD_Y + y * CELL + 2, CELL - 4, CELL - 4);
      ctx.strokeStyle = 'rgba(170,212,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(BOARD_X + x * CELL + 2.5, BOARD_Y + y * CELL + 2.5, CELL - 5, CELL - 5);
      ctx.fillStyle = 'rgba(235,246,255,0.95)';
      ctx.beginPath(); ctx.arc(BOARD_X + x * CELL + CELL / 2, BOARD_Y + y * CELL + CELL / 2, 4.5, 0, 7); ctx.fill();
    }
    if (hover && battle.field.dist.has(key(hover.x, hover.y))) {
      ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 3.4; ctx.setLineDash([7, 5]);
      ctx.beginPath();
      let p = tileCenter(sel.x, sel.y); ctx.moveTo(p.px, p.py);
      for (const s of battle.field.pathTo(hover.x, hover.y)) { p = tileCenter(s.x, s.y); ctx.lineTo(p.px, p.py); }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (battle.abilityMode) {
    for (const t of abilityTiles(sel)) {
      ctx.fillStyle = 'rgba(190,90,255,0.38)';
      ctx.fillRect(BOARD_X + t.x * CELL + 2, BOARD_Y + t.y * CELL + 2, CELL - 4, CELL - 4);
      ctx.strokeStyle = '#e2b6ff'; ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X + t.x * CELL + 2.5, BOARD_Y + t.y * CELL + 2.5, CELL - 5, CELL - 5);
    }
  }
  // Enemies this unit can strike right now get a pulsing red ring.
  for (const e of enemies().filter(e => e.alive && canHitFrom(battle.board, sel, e))) {
    const p = tileCenter(e.x, e.y);
    ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(p.px, p.py, 25 + Math.sin(performance.now() / 220) * 2, 0, 7); ctx.stroke();
  }
  const sp = tileCenter(sel.x, sel.y);
  ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.arc(sp.px, sp.py, 28, 0, 7); ctx.stroke();
  pill(ctx, sp.px - 38, sp.py - 58, sel.name.toUpperCase(), { size: 13, bg: '#274e78', border: '#ffd873' });
  if (battle.previewTarget && battle.previewTarget.alive) {
    const tp = tileCenter(battle.previewTarget.x, battle.previewTarget.y);
    // Attacker → target arrow: who is about to hit whom, in one glance.
    const ang = Math.atan2(tp.py - sp.py, tp.px - sp.px);
    ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 3.4; ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.moveTo(sp.px + Math.cos(ang) * 32, sp.py + Math.sin(ang) * 32);
    ctx.lineTo(tp.px - Math.cos(ang) * 36, tp.py - Math.sin(ang) * 36);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ffd873';
    ctx.beginPath();
    ctx.moveTo(tp.px - Math.cos(ang) * 30, tp.py - Math.sin(ang) * 30);
    ctx.lineTo(tp.px - Math.cos(ang - 0.45) * 46, tp.py - Math.sin(ang - 0.45) * 46);
    ctx.lineTo(tp.px - Math.cos(ang + 0.45) * 46, tp.py - Math.sin(ang + 0.45) * 46);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.8; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(tp.px, tp.py, 31, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    const label = battle.previewTarget.name.toUpperCase();
    ctx.font = '800 13px Georgia, serif';
    pill(ctx, tp.px - ctx.measureText(label).width / 2 - 10, tp.py - 60, label,
      { size: 13, bg: '#8f2418', border: '#ffb3a3' });
  }
}

function drawIntents() {
  // 👁 Enemy intent: crimson dashed arrows from each foe to the company
  // member its brain means to strike next turn, pill = damage it would deal.
  // Computed by the real AI (enemyIntent), cached until the board changes.
  if (!battle.showIntents || battle.phase !== 'player' || battle.over) return;
  const sig = battle.units.map(u => `${u.x},${u.y},${u.hp},${u.alive ? 1 : 0},${u.rooted}`).join('|')
    + battle.weather;
  if (!battle.intentCache || battle.intentCache.sig !== sig) {
    battle.intentCache = {
      sig,
      list: enemies().filter(e => e.alive)
        .map(e => enemyIntent(battle.board, battle.units, e, battle.weather))
        .filter(i => i.target),
    };
  }
  const placedLabels = [];
  for (const intent of battle.intentCache.list) {
    const a = tileCenter(intent.enemy.x, intent.enemy.y);
    const b = tileCenter(intent.target.x, intent.target.y);
    const ang = Math.atan2(b.py - a.py, b.px - a.px);
    const lethal = intent.preview.lethal;
    ctx.strokeStyle = lethal ? 'rgba(255,64,48,0.95)' : 'rgba(224,72,52,0.78)';
    ctx.lineWidth = lethal ? 3.6 : 2.8; ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(a.px + Math.cos(ang) * 26, a.py + Math.sin(ang) * 26);
    ctx.lineTo(b.px - Math.cos(ang) * 34, b.py - Math.sin(ang) * 34);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = lethal ? '#ff4030' : '#e04834';
    ctx.beginPath();
    ctx.moveTo(b.px - Math.cos(ang) * 29, b.py - Math.sin(ang) * 29);
    ctx.lineTo(b.px - Math.cos(ang - 0.5) * 43, b.py - Math.sin(ang - 0.5) * 43);
    ctx.lineTo(b.px - Math.cos(ang + 0.5) * 43, b.py - Math.sin(ang + 0.5) * 43);
    ctx.closePath(); ctx.fill();
    // target ring + damage pill at the midpoint
    ctx.strokeStyle = 'rgba(255,96,80,0.9)'; ctx.lineWidth = 2.4; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(b.px, b.py, 27, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    const label = `${lethal ? '☠ ' : ''}${intent.preview.dmg} → ${intent.target.name}`;
    ctx.font = '800 12px Georgia, serif';
    // Offset the pill off the arrow line, alternating sides, and skip it
    // entirely when another pill already sits there — arrows always show.
    const side = intent.enemy.id % 2 ? 1 : -1;
    const mx = (a.px + b.px) / 2 - Math.sin(ang) * 17 * side;
    const my = (a.py + b.py) / 2 + Math.cos(ang) * 17 * side;
    if (!lethal && placedLabels.some(q => Math.hypot(q.x - mx, q.y - my) < 52)) continue;
    placedLabels.push({ x: mx, y: my });
    pill(ctx, mx - ctx.measureText(label).width / 2 - 9, my - 13, label,
      { size: 12, bg: lethal ? '#8f2418' : 'rgba(90,24,16,0.92)', border: '#ffb3a3' });
  }
}

function drawSidePanel() {
  const X = 712, Wp = 548;
  panel(X, 56, Wp, 648);
  text(battle.map.name, X + 18, 82, 23, '#ffd873', true);
  pill(ctx, X + 18, 98, `🎯 ${battle.map.objective}`, { size: 15, bg: '#7e1f16', border: '#ffb3a3' });
  pill(ctx, X + 330, 98, `Turn ${battle.turn}${battle.map.kind === 'hold' ? ' / ' + battle.map.holdTurns : ''} · par ${battle.map.par}`, { size: 14 });
  const wth = WEATHER[battle.weather];
  pill(ctx, X + 18, 128, `${wth.icon} ${wth.name.toUpperCase()}`, { size: 14, bg: '#274e78', border: '#bcd6ff' });
  pill(ctx, X + 196, 128, battle.combo >= 2 ? `🔥 COMBO x${battle.combo} (+${comboBonus(battle.combo)} dmg)` : `Combo x${battle.combo}`,
    { size: 14, bg: battle.combo >= 2 ? '#8f5a18' : 'rgba(60,60,52,0.9)', border: '#ffd873' });
  pill(ctx, X + 408, 128, battle.showIntents ? '👁 ENEMY INTENT' : '👁 intent off (I)',
    { size: 13, bg: battle.showIntents ? '#8f2418' : 'rgba(60,60,52,0.9)', border: '#ffb3a3' });
  text(`★ Secondary objective: ${battle.map.secondary} (+50 glory)`, X + 18, 168, 13.5, '#ffe9b8', true);
  const sel = battle.selected;
  let y = 198;
  if (sel) {
    const cls = CLASSES[sel.kind];
    text(`${sel.name} — ${sel.className}`, X + 18, y, 21, '#fff', true);
    text(`HP ${sel.hp}/${sel.maxHp} · Move ${sel.move} · Range ${sel.minRange}-${sel.maxRange} · Dmg ${sel.dmg} · Hit ${sel.hit}%`, X + 18, y + 24, 15, '#d9e6c8');
    text(cls.blurb, X + 18, y + 46, 13.5, '#b9c4a6');
    const terr = terrainAt(battle.board, sel.x, sel.y);
    text(`Standing: ${terr.name} — ${terr.blurb} · ${wth.blurb}`, X + 18, y + 66, 13, '#ffe9b8');
    y += 84;
    if (battle.phase === 'player' && !sel.acted && !battle.over) {
      const cd = sel.cooldown > 0;
      button(X + 18, y, 248, 42, cd ? `✦ ${sel.ability} (${sel.cooldown})` : `✦ ${sel.ability}`,
        () => { if (sel.kind === 'banneret') rally(); else { battle.abilityMode = !battle.abilityMode; } },
        { disabled: cd, bg: '#5b2a6e', border: '#e2b6ff' });
      button(X + 278, y, 118, 42, 'Wait', () => afterAction(sel));
      button(X + 408, y, 122, 42, '↩ Undo move', () => {
        if (battle.preMove && sel.moved && !sel.acted) {
          sel.x = battle.preMove.x; sel.y = battle.preMove.y; sel.moved = false;
          battle.field = movementField(battle.board, sel, battle.units);
          battle.previewTarget = null;
        }
      }, { disabled: !(sel.moved && battle.preMove) });
      y += 54;
      text(battle.abilityMode ? '✦ Click a purple tile to use the ability (Esc cancels).'
        : sel.moved ? 'Click a red-ringed enemy to preview, again to strike.'
        : 'Blue = move · red wash = weapon range · click enemy to preview.', X + 18, y + 8, 13.5, '#ffd873');
      y += 30;
    }
  }
  // Damage preview — the commit panel.
  const tgt = battle.previewTarget;
  if (sel && tgt && tgt.alive) {
    panel(X + 14, y, Wp - 28, 132);
    const inRange = canHitFrom(battle.board, sel, tgt);
    text(`⚔ ${sel.name} → ${tgt.name} (${tgt.className})`, X + 30, y + 24, 18, '#fff', true);
    if (inRange) {
      const p = previewAttack(battle.board, battle.units, sel, tgt,
        { weather: battle.weather, combo: battle.combo });
      text(`Damage ${p.dmg}${p.lethal ? ' ☠LETHAL' : ''} · Hit ${p.hit}% · Crit ${p.crit}%`, X + 30, y + 50, 16.5, '#ffd873', true);
      text(p.counter ? `Counterattack back: ${p.counter.dmg} dmg at ${p.counter.hit}%` : 'No counterattack — safe shot.', X + 30, y + 72, 14.5, '#ffb3a3');
      const notes = p.notes.length ? p.notes : ['Clean shot, no terrain tricks.'];
      const lines = [''];
      for (const n of notes) {
        if ((lines[lines.length - 1] + ' · ' + n).length > 66 && lines.length < 2) lines.push(n);
        else lines[lines.length - 1] = lines[lines.length - 1] ? lines[lines.length - 1] + ' · ' + n : n;
      }
      lines.forEach((l, i) => text(l, X + 30, y + 94 + i * 19, 12.5, '#bcd6ff'));
      button(X + Wp - 176, y + 34, 148, 48, '⚔ ATTACK', () => doAttack(tgt), { bg: '#8f2418', border: '#ffd873', size: 18 });
    } else {
      text(`Out of range (${manhattan(sel, tgt)} tiles; ${sel.name} reaches ${sel.minRange}-${sel.maxRange}). Move first.`, X + 30, y + 54, 15, '#ffb3a3');
      text(`${tgt.className}: HP ${tgt.hp}/${tgt.maxHp} · Dmg ${tgt.dmg} · Move ${tgt.move}`, X + 30, y + 80, 13.5, '#b9c4a6');
    }
    y += 144;
  }
  // Battle log
  text('BATTLE LOG', X + 18, y + 6, 13, '#8a7a52', true);
  battle.log.slice(0, 4).forEach((line, i) => {
    text(line.length > 74 ? line.slice(0, 74) + '…' : line, X + 18, y + 28 + i * 20, 13, i === 0 ? '#f3ead2' : '#a9b596');
  });
  // Legend + end turn
  const ly = 618;
  text('Hedge +25% evade · High +1 bow range · Mud slow · Ford crosses · Village mends', X + 18, ly, 12.5, '#8fa37a');
  // (weather + combo are priced into every preview above)
  button(X + 18, ly + 16, 330, 52, battle.phase === 'player' ? `▶ END TURN ${battle.turn}  (Space)` : '✖ Enemy moving…',
    () => endTurn(), { bg: '#274e78', border: '#ffd873', size: 19, disabled: battle.phase !== 'player' || battle.over });
  button(X + 360, ly + 16, 170, 52, '☰ Campaign', () => { screen = 'campaign'; });
}

function drawBattle(time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#22331a'); g.addColorStop(1, '#141f10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  drawTurnOrder();
  drawTerrain(ctx, battle.board, time);
  drawWeather(time);
  drawOverlays();
  const sorted = battle.units.slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) { if (u.flash > 0) u.flash -= 0.04; drawUnit(ctx, u, time); }
  drawIntents();
  // cursor
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  ctx.strokeRect(BOARD_X + cursor.x * CELL + 4.5, BOARD_Y + cursor.y * CELL + 4.5, CELL - 9, CELL - 9);
  drawSidePanel();
  // floaters
  const now = performance.now();
  battle.floaters = battle.floaters.filter(f => now - f.t < 1500);
  for (const f of battle.floaters) {
    const p = tileCenter(f.x, f.y);
    const age = (now - f.t) / 1500;
    ctx.globalAlpha = 1 - age * age;
    ctx.font = '800 21px Georgia, serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,18,12,0.9)';
    ctx.strokeText(f.text, p.px, p.py - 34 - age * 34);
    ctx.fillStyle = f.color; ctx.fillText(f.text, p.px, p.py - 34 - age * 34);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
  if (battle.over && battle.result) drawResult();
}

function drawWeather(time) {
  // Rain streaks, fog bands, wind-blown leaves, storm gloom — light enough
  // that the board and overlays stay readable underneath.
  const bx = BOARD_X, by = BOARD_Y, bw = COLS * CELL, bh = ROWS * CELL;
  ctx.save();
  ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
  if (battle.weather === 'rain' || battle.weather === 'storm') {
    if (battle.weather === 'storm') {
      ctx.fillStyle = `rgba(24,26,44,${0.16 + 0.05 * Math.sin(time / 900)})`;
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.strokeStyle = 'rgba(174,205,255,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = bx + ((i * 173 + time / 6) % (bw + 60)) - 30;
      const y = by + ((i * 271 + time / 2.2) % (bh + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15);
    }
    ctx.stroke();
  } else if (battle.weather === 'fog') {
    for (let i = 0; i < 5; i++) {
      const y = by + ((i * 137 + time / 90) % (bh + 90)) - 45;
      const g = ctx.createLinearGradient(0, y - 34, 0, y + 34);
      g.addColorStop(0, 'rgba(226,232,222,0)');
      g.addColorStop(0.5, 'rgba(226,232,222,0.34)');
      g.addColorStop(1, 'rgba(226,232,222,0)');
      ctx.fillStyle = g; ctx.fillRect(bx, y - 34, bw, 68);
    }
  } else if (battle.weather === 'wind') {
    ctx.fillStyle = 'rgba(168,198,134,0.75)';
    for (let i = 0; i < 42; i++) {
      const x = bx + ((i * 211 + time / 3.4) % (bw + 40)) - 20;
      const y = by + ((i * 149 + Math.sin(time / 500 + i) * 16) % bh + bh) % bh;
      ctx.beginPath(); ctx.ellipse(x, y, 4.5, 2.2, time / 700 + i, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

function drawResult() {
  const r = battle.result;
  ctx.fillStyle = 'rgba(10,14,8,0.72)'; ctx.fillRect(0, 0, W, H);
  panel(340, 150, 600, 420);
  text(r.win ? '🏆 VICTORY' : '💀 THE LINE BREAKS', 640, 205, 44, r.win ? '#ffd873' : '#ff8a7a', true, 'center');
  text(battle.map.name + ' — ' + battle.map.objective, 640, 248, 17, '#d9e6c8', false, 'center');
  if (r.win) {
    text(`Medal: ${r.medal}    Turns: ${r.turns} (par ${battle.map.par})    Glory +${r.glory}`, 640, 292, 19, '#fff', true, 'center');
    text(`Company standing: ${players().filter(p => p.alive).length}/6 · Best combo x${battle.bestCombo}`, 640, 326, 16, '#b9c4a6', false, 'center');
    text(r.secondary ? `★ Secondary complete: ${battle.map.secondary} (+50 glory)`
      : `☆ Secondary missed: ${battle.map.secondary}`, 640, 348, 15, r.secondary ? '#ffd873' : '#a9b596', true, 'center');
  }
  if (r.fallen.length) {
    text('Glory for the fallen:', 640, 362, 16, '#ffb3a3', true, 'center');
    r.fallen.forEach((n, i) => text(`✝ ${n} — held the hedge to the last`, 640, 390 + i * 24, 15, '#f3ead2', false, 'center'));
  } else if (r.win) text('Everyone comes home. The hedge remembers.', 640, 366, 16, '#8fe388', false, 'center');
  const last = battle.mapIdx >= 7;
  if (r.win && last && !battle.skirmish) {
    text('👑 THE TYRANT FALLS — CAMPAIGN COMPLETE!', 640, 430, 20, '#ffd873', true, 'center');
    button(490, 462, 300, 52, '☰ Campaign Map', () => { screen = 'campaign'; }, { bg: '#274e78', size: 18 });
  } else if (r.win) {
    button(400, 462, 220, 52, battle.skirmish ? '↻ New Skirmish' : '▶ Next Map', () => {
      if (battle.skirmish) startBattle(Math.floor(rng() * 8), { skirmish: true });
      else {
        const hp = {};
        for (const p of players()) hp[p.name] = p.alive ? Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp / 2)) : Math.ceil(p.maxHp / 2);
        startBattle(battle.mapIdx + 1, { companyHp: hp });
      }
    }, { bg: '#31481f', border: '#ffd873', size: 18 });
    button(640, 462, 200, 52, '☰ Campaign', () => { screen = 'campaign'; });
  } else {
    button(420, 462, 210, 52, '↻ Retry Map', () => startBattle(battle.mapIdx, { skirmish: battle.skirmish }), { bg: '#8f2418', border: '#ffd873', size: 18 });
    button(650, 462, 210, 52, '☰ Campaign', () => { screen = 'campaign'; });
  }
}

function drawTitle(time) {
  const demo = MAPS[0];
  ctx.fillStyle = '#1a2a14'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = 0.85; ctx.translate(430, 30); ctx.scale(1.12, 1.12);
  drawTerrain(ctx, demo.rows.map(r => r.split('')), time);
  ctx.restore();
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(14,20,10,0.97)'); g.addColorStop(0.55, 'rgba(14,20,10,0.78)'); g.addColorStop(1, 'rgba(14,20,10,0.18)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('🌿 THORNBANNER', 64, 128, 76, '#ffd873', true);
  text('Hold the hedge line.', 68, 186, 32, '#f3ead2', true);
  text('Turn-based tactics where terrain is the plan: hedge cover, mud,', 68, 232, 19, '#d9e6c8');
  text('high ground and one ford — and a damage preview before you commit.', 68, 260, 19, '#d9e6c8');
  let x = 64;
  for (const s of ['8 campaign maps', '6 unit classes', 'rain · fog · storm', 'turn order ribbon']) {
    x += pill(ctx, x, 292, s, { size: 15, bg: '#31481f', border: '#d8c9a3' }) + 10;
  }
  x = 64;
  for (const s of ['combo chains', '👁 enemy intents', 'secondary objectives', 'memorial wall']) {
    x += pill(ctx, x, 338, s, { size: 15, bg: '#274e78', border: '#bcd6ff' }) + 10;
  }
  button(64, 404, 300, 60, '▶ CAMPAIGN', () => { screen = 'campaign'; }, { bg: '#31481f', border: '#ffd873', size: 24 });
  button(384, 404, 240, 60, '⚔ Skirmish', () => startBattle(Math.floor(rng() * 8), { skirmish: true }), { bg: '#7e1f16', size: 21 });
  button(64, 482, 300, 50, '📖 How to Play', () => { showHelp = !showHelp; });
  button(384, 482, 240, 50, muted ? '🔇 Sound Off' : '🔊 Sound On', () => toggleMute());
  text('Click unit → blue tile moves → red-ringed enemy previews → click again strikes.', 68, 578, 16, '#ffe9b8', true);
  text('Tab cycles units · Space ends turn · I enemy intent · Esc cancels · M mute · H help', 68, 606, 15, '#b9c4a6');
  // The company itself, lined up on the hedge — six silhouettes, six names.
  pill(ctx, 742, 512, 'THE COMPANY — 6 CLASSES', { size: 14, bg: '#31481f', border: '#ffd873' });
  COMPANY.forEach((c, i) => {
    const px = 786 + i * 84, py = 612;
    const u = makeUnit(c.cls, 'player', (px - 48) / CELL, (py - 124) / CELL, c.name);
    u.id = i + 1;
    drawUnit(ctx, u, time);
    text(c.name, px, py + 48, 14, '#fff', true, 'center');
    text(CLASSES[c.cls].name, px, py + 68, 11.5, '#ffd873', false, 'center');
  });
  if (save.glory) text(`Campaign glory so far: ${save.glory} · maps unlocked ${save.unlocked}/8`, 68, 644, 15, '#ffd873');
  if (showHelp) drawHelp();
}

function drawHelp() {
  panel(300, 90, 680, 540);
  text('📖 HOW TO PLAY', 640, 132, 30, '#ffd873', true, 'center');
  const lines = [
    'Each turn every company member acts once, in any order.',
    'The TURN ORDER ribbon (top) shows who is left, by speed.',
    '',
    '1. Click a unit — blue tiles are movement, red wash is weapon range.',
    '2. Click a blue tile to move (Undo takes it back before you strike).',
    '3. Click a red-ringed enemy — the preview shows damage, hit %,',
    '   crit, the counterattack, and why (hedge cover, flank, banner).',
    '4. Click ATTACK or the enemy again to commit. Misses explain themselves.',
    '',
    '✦ Abilities combine: Sera\'s aura +2 feeds Bram\'s charge; Odile burns',
    'the hedge Wren shoots around; Hollis roots what Tomas cannot out-heal.',
    '',
    'Terrain: Hedge +25% evade · Village +20% & mends · High ground',
    '+1 bow range & +10% hit · Mud costs 2 & -10% evade · Ford crosses.',
    'Flank an enemy (ally beside it) for +2 damage and +10% hit.',
    '',
    'Maps end: rout them, hold the ford/hill, or kill the Thorn Tyrant.',
    'Weather matters: rain/fog/wind/storm are priced into the preview.',
    'Kills + abilities chain a COMBO: +1 damage per link (max +3).',
    '★ Secondary objective per map pays +50 glory; reinforcements may',
    'march in mid-battle; the fallen are carved on the memorial wall.',
    '👁 Red intent arrows show whom each enemy means to strike, and for',
    'how much — move the target, root the attacker, or kill it first. (I)',
  ];
  lines.forEach((l, i) => text(l, 348, 168 + i * 23, 16, '#f3ead2'));
  button(540, 566, 200, 46, 'Close (H)', () => { showHelp = false; });
}

function drawCampaign() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#26381c'); g.addColorStop(1, '#141f10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('🌿 THORNBANNER — CAMPAIGN', 56, 62, 40, '#ffd873', true);
  pill(ctx, 56, 92, `Glory ${save.glory}`, { size: 16, bg: '#31481f', border: '#ffd873' });
  pill(ctx, 200, 92, `Maps unlocked ${save.unlocked}/8`, { size: 16 });
  if (save.memorial.length) {
    pill(ctx, 398, 92, `✝ MEMORIAL WALL: ${save.memorial.map(m => m.split(' — ')[0]).join(' · ')}`,
      { size: 14, bg: '#3a2b3f', border: '#c9a8d8' });
  }
  // winding path of map nodes
  const pos = MAPS.map((m, i) => ({ x: 120 + i * 148, y: 300 + Math.sin(i * 1.15) * 92 }));
  ctx.strokeStyle = '#8a7a52'; ctx.lineWidth = 5; ctx.setLineDash([12, 9]);
  ctx.beginPath(); pos.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.setLineDash([]);
  MAPS.forEach((m, i) => {
    const p = pos[i], unlocked = i < save.unlocked, medal = save.medals[i];
    ctx.fillStyle = unlocked ? (medal ? '#31481f' : '#274e78') : 'rgba(60,60,52,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 44, 0, 7); ctx.fill();
    ctx.strokeStyle = medal === 'GOLD' ? '#ffd873' : '#d8c9a3'; ctx.lineWidth = 3; ctx.stroke();
    text(unlocked ? `${i + 1}` : '🔒', p.x, p.y - 6, 30, '#fff', true, 'center');
    if (medal) text(medal, p.x, p.y + 20, 12, '#ffd873', true, 'center');
    text(m.name.split('· ')[1] || m.name, p.x, p.y + 66, 15, unlocked ? '#f3ead2' : '#8a8a7a', true, 'center');
    text(m.objective, p.x, p.y + 88, 12, '#b9c4a6', false, 'center');
    text(`${WEATHER[m.weather].icon} ${WEATHER[m.weather].name}${save.stars[i] ? ' · ★ secondary' : ''}`,
      p.x, p.y + 106, 11.5, save.stars[i] ? '#ffd873' : '#8fa37a', save.stars[i], 'center');
    if (unlocked) buttons.push({ x: p.x - 52, y: p.y - 52, w: 104, h: 104, action: () => startBattle(i) });
  });
  text('THE COMPANY', 56, 548, 16, '#8a7a52', true);
  COMPANY.forEach((c, i) => {
    const cls = CLASSES[c.cls], x = 56 + i * 198;
    panel(x, 570, 186, 96);
    const u = makeUnit(c.cls, 'player', (x + 34 - 48) / CELL, (612 - 124) / CELL, c.name);
    u.id = i + 1;
    drawUnit(ctx, u, 0);
    text(`${cls.glyph} ${c.name}`, x + 64, 590, 17, '#fff', true);
    text(cls.name, x + 64, 612, 14, '#ffd873');
    text(`✦ ${cls.ability}`, x + 64, 632, 12, '#e2b6ff');
    text(`HP ${cls.hp} · Dmg ${cls.dmg} · Rng ${cls.minRange}-${cls.maxRange}`, x + 64, 652, 11.5, '#b9c4a6');
  });
  button(1030, 40, 194, 48, '← Title', () => { screen = 'title'; });
  text('Click a map node to fight. Win to unlock the next; medals by par turns and keeping everyone alive.', 56, 512, 15, '#d9e6c8');
}

function frame(time) {
  buttons = [];
  if (screen === 'title') drawTitle(time);
  else if (screen === 'campaign') drawCampaign();
  else drawBattle(time);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', e => {
  const p = toGame(e);
  const tx = Math.floor((p.x - BOARD_X) / CELL), ty = Math.floor((p.y - BOARD_Y) / CELL);
  hover = tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? { x: tx, y: ty } : null;
});
canvas.addEventListener('click', e => {
  const p = toGame(e);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  if (screen === 'battle' && hover) clickTile(hover.x, hover.y);
});
window.addEventListener('keydown', e => {
  if (e.key === 'm' || e.key === 'M') toggleMute();
  if (e.key === 'h' || e.key === 'H') showHelp = !showHelp;
  if ((e.key === 'i' || e.key === 'I') && battle) battle.showIntents = !battle.showIntents;
  if (screen !== 'battle' || !battle) return;
  if (e.key === 'Escape') { battle.abilityMode = false; battle.previewTarget = null; showHelp = false; }
  if (e.key === ' ' && battle.phase === 'player') { e.preventDefault(); endTurn(); }
  if (e.key === 'Tab') {
    e.preventDefault();
    const ready = players().filter(p => p.alive && !p.acted);
    if (ready.length) {
      const idx = ready.indexOf(battle.selected);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  }
  const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (dirs[e.key]) {
    e.preventDefault();
    cursor.x = Math.max(0, Math.min(COLS - 1, cursor.x + dirs[e.key][0]));
    cursor.y = Math.max(0, Math.min(ROWS - 1, cursor.y + dirs[e.key][1]));
  }
  if (e.key === 'Enter') clickTile(cursor.x, cursor.y);
});

// ------------------------------------------------- staged screenshot states
function stageShot(name) {
  if (name === 'title') { screen = 'title'; return; }
  if (name === 'campaign') {
    save.unlocked = Math.max(save.unlocked, 6);
    save.medals = { 0: 'GOLD', 1: 'SILVER', 2: 'GOLD', 3: 'BRONZE', 4: 'SILVER' };
    save.glory = Math.max(save.glory, 640);
    save.stars = { 0: true, 2: true, 4: true };
    save.memorial = ['Pell — fell on Mudwater Ford', 'Marta — fell on The Sunken Road'];
    screen = 'campaign'; return;
  }
  if (name === 'climax') {
    startBattle(7);
    const place = (u, x, y, hp) => { u.x = x; u.y = y; if (hp) u.hp = hp; };
    const P = players(), E = enemies();
    place(P[5], 6, 4, 19); place(P[0], 5, 4, 14); place(P[1], 3, 6); place(P[3], 5, 6, 12);
    place(P[2], 7, 6); place(P[4], 4, 7);
    place(E[0], 6, 3, 18); // Tyrant below half — THORNS AWAKEN, Hollis in his face
    E[0].enraged = true; E[0].dmg += 2; E[0].maxRange += 1;
    battle.combo = 2; battle.bestCombo = 3;
    place(E[1], 7, 4, 12); place(E[2], 8, 5, 9);
    battle.turn = 6;
    battle.log = ['🌩 The Thorn Tyrant is wounded — THORNS AWAKEN: +2 damage, +1 range!',
      'Bram hits Brute for 13 (CRIT) — fallen! Combo x2.',
      'Wren → Thorn Tyrant: MISS — 56% vs Thorn Hedge cover -25% hit, storm -5%',
      'Objective: Defeat the Thorn Tyrant. ★ Bring everyone home.'];
    battle.floaters = [
      { x: 6, y: 3, text: '🌩 THORNS AWAKEN!', color: '#ff8a7a', t: performance.now() - 150 },
      { x: 7, y: 4, text: 'CRIT 13!', color: '#ffd873', t: performance.now() - 250 },
      { x: 8, y: 5, text: 'ROOTED -3', color: '#a8c686', t: performance.now() - 350 },
    ];
    selectUnit(P[5]); // Warden beside the Tyrant
    battle.previewTarget = E[0];
    return;
  }
  // cover: hero battle, mid-fight, every required element in one frame —
  // Wren on high ground, Sera's banner behind her, Bram flanking the
  // Crossbow hiding in the hedge: banner + flank + cover + high ground
  // all priced into one damage preview.
  startBattle(0);
  const place = (u, x, y, hp) => { u.x = x; u.y = y; if (hp) u.hp = hp; };
  const P = players(), E = enemies();
  place(P[1], 2, 1);            // Wren the Archer on high ground
  place(P[3], 2, 3);            // Sera's banner within 2 — aura in the preview
  place(P[0], 4, 2, 17);        // Bram beside the Crossbow — flanked
  place(P[5], 4, 5, 26); place(P[2], 1, 6); place(P[4], 1, 4);
  place(E[2], 5, 2, 11);        // Crossbow inside the hedge — cover in the preview
  place(E[0], 6, 4, 13); place(E[1], 7, 5); place(E[3], 8, 6, 9); place(E[4], 7, 2);
  P[3].acted = true;
  battle.turn = 3;
  battle.combo = 2; battle.bestCombo = 2;
  battle.log = ['Bram hits Raider for 11 — flanked! Combo x2 (+2 dmg next).',
    "Sera's banner: allies within 2 deal +2 · 🌧 rain: bows -10% hit",
    'Hollis roots the Skirmisher in place', 'Objective: Rout the raiders. ★ No one falls.'];
  battle.floaters = [
    { x: 6, y: 4, text: '11 flanked!', color: '#ffffff', t: performance.now() - 250 },
    { x: 4, y: 5, text: 'ROOTED', color: '#a8c686', t: performance.now() - 450 },
  ];
  selectUnit(P[1]);
  battle.previewTarget = E[2];
}

async function autotest() {
  const results = [];
  const ok = (name, cond) => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  try {
    startBattle(0);
    ok('battle starts with 6 company', players().length === 6);
    ok('enemies present', enemies().length === 5);
    const lancer = players()[0];
    selectUnit(lancer);
    ok('movement field computed', battle.field && battle.field.dist.size > 5);
    const dest = [...battle.field.dist.keys()].map(k => k.split(',').map(Number)).find(([x, y]) => x === 3 && y === 3)
      || [...battle.field.dist.keys()].map(k => k.split(',').map(Number))[3];
    await clickTile(dest[0], dest[1]);
    ok('unit moved', lancer.moved && lancer.x === dest[0]);
    // teleport an enemy into range and strike through the preview flow
    const foe = enemies()[0]; foe.x = lancer.x + 1; foe.y = lancer.y; foe.hp = 3;
    await clickTile(foe.x, foe.y);
    ok('damage preview set', battle.previewTarget === foe);
    const pv = previewAttack(battle.board, battle.units, lancer, foe);
    ok('preview honest numbers', pv.hit >= 5 && pv.dmg >= 9);
    await doAttack(foe);
    ok('attack resolved, unit acted', lancer.acted);
    await endTurn(true);
    ok('enemy turn ran, back to player turn 2', battle.phase === 'player' && battle.turn === 2);
    // ability: sapper burns hedge
    const sapper = players().find(p => p.kind === 'sapper');
    sapper.x = 3; sapper.y = 3; selectUnit(sapper); battle.abilityMode = true;
    ok('ability tiles include hedge', abilityTiles(sapper).some(t => battle.board[t.y][t.x] === 'H'));
    await useAbility(4, 3);
    ok('hedge burned to meadow', battle.board[3][4] === '.');
    // win path
    for (const e of enemies()) { e.hp = 0; e.alive = false; }
    ok('rout victory detected', checkEnd() && battle.result.win === true);
    // lose path on a fresh map
    startBattle(1);
    for (const p of players()) { p.hp = 0; p.alive = false; }
    ok('defeat detected', checkEnd() && battle.result.win === false);
    // every map: spawns passable, rows well-formed
    let mapsOk = true;
    for (const m of MAPS) {
      if (m.rows.length !== ROWS || m.rows.some(r => r.length !== COLS)) mapsOk = false;
      for (const [x, y] of [...m.players, ...m.enemies.map(e => [e[1], e[2]])]) {
        if (!TERRAIN[m.rows[y][x]].passable) mapsOk = false;
      }
    }
    ok('all 8 maps well-formed, spawns passable', mapsOk);
    // AI plans a legal move on every map
    let aiOk = true;
    for (let i = 0; i < 8; i++) {
      startBattle(i);
      for (const e of enemies()) {
        const plan = planEnemyMove(battle.board, battle.units, e);
        if (!TERRAIN[battle.board[plan.dest.y][plan.dest.x]].passable) aiOk = false;
      }
    }
    ok('enemy AI plans legal moves on all maps', aiOk);
    // weather + combo are priced into the preview, honestly
    startBattle(0);
    ok('map 1 fights in rain', battle.weather === 'rain');
    const archer = players()[1], prey = enemies()[0];
    prey.x = archer.x + 3; prey.y = archer.y;
    const dry = previewAttack(battle.board, battle.units, archer, prey, { weather: 'clear' });
    const wet = previewAttack(battle.board, battle.units, archer, prey, { weather: 'rain' });
    ok('rain costs the bow 10% hit', wet.hit === dry.hit - 10
      && wet.notes.some(n => n.includes('Rain')));
    battle.combo = 2;
    const chained = previewAttack(battle.board, battle.units, archer, prey,
      { weather: 'rain', combo: battle.combo });
    ok('combo x2 adds +2 damage', chained.dmg === wet.dmg + 2);
    ok('secondary no-fallen holds', secondaryDone() === true);
    battle.fallen.push('Bram');
    ok('secondary breaks when someone falls', secondaryDone() === false);
    // reinforcements march in on schedule
    startBattle(1);
    const before = enemies().length;
    battle.turn = 3; spawnReinforcements();
    ok('reinforcements arrive turn 3', enemies().length > before && battle.reinforced);
    // the Tyrant enrages at half health
    startBattle(7);
    const tyrant = enemies().find(e => e.kind === 'tyrant');
    tyrant.hp = Math.floor(tyrant.maxHp / 2);
    maybeEnrage(tyrant);
    ok('tyrant enrages: +2 dmg, +1 range', tyrant.enraged && tyrant.dmg === 13 && tyrant.maxRange === 3);
    ok('every map has weather + secondary', MAPS.every(m => WEATHER[m.weather] && m.secondary));
    // enemy intent telegraphs the real AI plan, with honest numbers
    startBattle(0);
    const raider = enemies()[0], victim = players()[0];
    raider.x = victim.x + 2; raider.y = victim.y;
    const intent = enemyIntent(battle.board, battle.units, raider, battle.weather);
    ok('intent names a company target', !!intent.target && intent.target.side === 'player');
    const plan = planEnemyMove(battle.board, battle.units, raider);
    ok('intent matches the AI plan', intent.target === plan.target
      && intent.dest.x === plan.dest.x && intent.dest.y === plan.dest.y);
    ok('intent preview is honest', intent.preview.dmg >= raider.dmg
      && intent.preview.hit >= 5 && intent.preview.hit <= 98);
    victim.hp = 1;
    const lethalIntent = enemyIntent(battle.board, battle.units, raider, battle.weather);
    ok('intent flags a lethal strike', !lethalIntent.target || lethalIntent.preview.lethal
      || lethalIntent.target !== victim);
  } catch (err) {
    results.push('FAIL exception: ' + err.message);
  }
  const div = document.createElement('div');
  div.id = 'test-result';
  div.textContent = results.join('\n');
  document.body.appendChild(div);
  document.title = results.some(r => r.startsWith('FAIL')) ? 'AUTOTEST FAIL' : 'AUTOTEST PASS';
  startBattle(0);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
if (params.get('autotest')) autotest();
