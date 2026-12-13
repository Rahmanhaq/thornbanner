// THORNBANNER — board geometry, terrain rules, movement fields and sight lines.
// Terrain is the plan: hedge cover, mud that eats movement, high ground that
// extends a bow, water that only a ford crosses, and thorn walls that block sight.

export const COLS = 12;
export const ROWS = 9;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, passable: true, blocksSight: false, blurb: 'open ground' },
  R: { name: 'Old Road', cost: 1, cover: 0, passable: true, blocksSight: false, blurb: 'fast going, no cover' },
  H: { name: 'Thorn Hedge', cost: 2, cover: 25, passable: true, blocksSight: false, blurb: '+25% evade, slow to push through' },
  M: { name: 'Mud', cost: 2, cover: 0, passable: true, blocksSight: false, blurb: 'costs 2 movement, -10% evade' },
  '^': { name: 'High Ground', cost: 1, cover: 10, passable: true, blocksSight: false, blurb: '+1 bow range, +10% hit' },
  '~': { name: 'River', cost: 99, cover: 0, passable: false, blocksSight: false, blurb: 'impassable — use the ford' },
  F: { name: 'Ford', cost: 1, cover: 0, passable: true, blocksSight: false, blurb: 'the only way across' },
  T: { name: 'Thorn Wall', cost: 99, cover: 0, passable: false, blocksSight: true, blurb: 'impassable, blocks arrows' },
  V: { name: 'Village', cost: 1, cover: 20, passable: true, blocksSight: false, blurb: '+20% evade, mends 3 HP a turn' },
};

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(board, x, y) {
  if (!inBoard(x, y)) return TERRAIN.T;
  return TERRAIN[board[y][x]] || TERRAIN['.'];
}

// Dijkstra movement field: every tile a unit can reach this activation,
// with the cheapest path to it. Occupied tiles block passage and landing.
export function movementField(board, unit, units) {
  const occupied = new Set(units.filter(u => u.alive && u !== unit).map(u => key(u.x, u.y)));
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y, d: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift();
    if (cur.d !== dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny) || occupied.has(key(nx, ny))) continue;
      const t = terrainAt(board, nx, ny);
      if (!t.passable) continue;
      const nd = cur.d + t.cost;
      if (nd > unit.move || nd >= (dist.get(key(nx, ny)) ?? 99)) continue;
      dist.set(key(nx, ny), nd);
      prev.set(key(nx, ny), key(cur.x, cur.y));
      queue.push({ x: nx, y: ny, d: nd });
    }
  }
  const pathTo = (x, y) => {
    const path = [];
    let k = key(x, y);
    while (k && k !== key(unit.x, unit.y)) {
      const [px, py] = k.split(',').map(Number);
      path.unshift({ x: px, y: py });
      k = prev.get(k);
    }
    return path;
  };
  return { dist, pathTo };
}

// Bresenham sight line; thorn walls between shooter and target block the shot.
export function hasLineOfSight(board, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 40; guard++) {
    if (x === b.x && y === b.y) return true;
    if (!(x === a.x && y === a.y) && terrainAt(board, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

// Every tile inside a unit's weapon range from a given tile (for the red overlay).
export function rangeTiles(board, unit, from = unit) {
  const bonus = terrainAt(board, from.x, from.y).name === 'High Ground' && unit.maxRange > 1 ? 1 : 0;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= unit.minRange && d <= unit.maxRange + bonus && hasLineOfSight(board, from, { x, y })) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function canHitFrom(board, attacker, target, from = attacker) {
  const bonus = terrainAt(board, from.x, from.y).name === 'High Ground' && attacker.maxRange > 1 ? 1 : 0;
  const d = manhattan(from, target);
  return d >= attacker.minRange && d <= attacker.maxRange + bonus && hasLineOfSight(board, from, target);
}
