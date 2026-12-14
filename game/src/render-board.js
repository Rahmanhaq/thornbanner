// THORNBANNER — canvas art, all vector, no assets. A readable grid: meadow
// checker, hedge blobs with thorns, mud, high ground, river and ford, village
// roofs. Unit classes are silhouettes first — spear, bow, bomb barrel, banner,
// surgeon's cross, thorn shield — so the board reads at contact-sheet size.

import { COLS, ROWS } from './board-and-terrain.js';

export const CELL = 56;
export const BOARD_X = 20;
export const BOARD_Y = 96;
export const tileCenter = (x, y) => ({ px: BOARD_X + x * CELL + CELL / 2, py: BOARD_Y + y * CELL + CELL / 2 });

export function pill(ctx, x, y, text, opts = {}) {
  ctx.font = `700 ${opts.size || 15}px Georgia, serif`;
  const w = ctx.measureText(text).width + 20;
  ctx.fillStyle = opts.bg || 'rgba(18,22,14,0.88)';
  roundRect(ctx, x, y, w, (opts.size || 15) + 13, 8); ctx.fill();
  if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1.5; roundRect(ctx, x, y, w, (opts.size || 15) + 13, 8); ctx.stroke(); }
  ctx.fillStyle = opts.fg || '#f3ead2';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 10, y + ((opts.size || 15) + 13) / 2 + 1);
  return w;
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const seeded = (x, y, n) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };

export function drawTerrain(ctx, board, time = 0) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = BOARD_X + x * CELL, py = BOARD_Y + y * CELL;
    const ch = board[y][x];
    ctx.fillStyle = (x + y) % 2 ? '#7d9b52' : '#87a75a';
    ctx.fillRect(px, py, CELL, CELL);
    // grass strokes
    ctx.strokeStyle = 'rgba(60,90,35,0.35)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const gx = px + 8 + seeded(x, y, i) * 40, gy = py + 34 + seeded(y, x, i) * 16;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 7); ctx.stroke();
    }
    if (ch === 'R') {
      ctx.fillStyle = '#c2a878'; ctx.fillRect(px, py + 14, CELL, 28);
      ctx.fillStyle = 'rgba(120,95,55,0.5)';
      ctx.fillRect(px, py + 14, CELL, 3); ctx.fillRect(px, py + 39, CELL, 3);
    } else if (ch === 'M') {
      ctx.fillStyle = '#6d5136'; roundRect(ctx, px + 3, py + 6, CELL - 6, CELL - 12, 12); ctx.fill();
      ctx.fillStyle = '#7d5f40';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(px + 12 + seeded(x, y, i + 9) * 32, py + 14 + seeded(y, x, i + 9) * 28, 7, 4, 0, 0, 7); ctx.fill(); }
      label(ctx, px, py, 'MUD');
    } else if (ch === '^') {
      ctx.fillStyle = '#b8a06a'; ctx.beginPath();
      ctx.moveTo(px + 4, py + CELL - 6); ctx.lineTo(px + CELL / 2, py + 8); ctx.lineTo(px + CELL - 4, py + CELL - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cdb47e'; ctx.beginPath();
      ctx.moveTo(px + CELL / 2, py + 8); ctx.lineTo(px + CELL - 4, py + CELL - 6); ctx.lineTo(px + CELL / 2, py + CELL - 6); ctx.closePath(); ctx.fill();
      label(ctx, px, py, 'HIGH');
    } else if (ch === '~' || ch === 'F') {
      ctx.fillStyle = ch === '~' ? '#2b74ad' : '#4d94bd'; ctx.fillRect(px, py, CELL, CELL);
      ctx.strokeStyle = 'rgba(230,245,255,0.65)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = py + 16 + i * 24 + Math.sin(time / 700 + x + i) * 2;
        ctx.beginPath(); ctx.moveTo(px + 6, wy);
        ctx.quadraticCurveTo(px + 18, wy - 5, px + 30, wy);
        ctx.quadraticCurveTo(px + 42, wy + 5, px + 52, wy); ctx.stroke();
      }
      if (ch === 'F') {
        ctx.fillStyle = '#9a938a';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(px + 9 + i * 10, py + 20 + (i % 2) * 16, 7, 5, 0, 0, 7); ctx.fill(); }
        label(ctx, px, py, 'FORD');
      }
    } else if (ch === 'H' || ch === 'T') {
      const dark = ch === 'T';
      for (let i = 0; i < 6; i++) {
        const bx = px + 10 + seeded(x, y, i + 20) * 36, by = py + 12 + seeded(y, x, i + 20) * 32;
        ctx.fillStyle = dark ? '#2c4a22' : '#3a6329';
        ctx.beginPath(); ctx.arc(bx, by, 13 - i, 0, 7); ctx.fill();
        ctx.fillStyle = dark ? '#3d6330' : '#4d7d36';
        ctx.beginPath(); ctx.arc(bx - 3, by - 4, 8, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) {
        const tx = px + 10 + seeded(x, y, i + 40) * 36, ty = py + 12 + seeded(y, x, i + 40) * 32;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + 5, ty - 7); ctx.stroke();
      }
      if (dark) label(ctx, px, py, 'WALL');
    } else if (ch === 'V') {
      ctx.fillStyle = '#e6d7b8'; ctx.fillRect(px + 10, py + 24, 36, 26);
      ctx.fillStyle = '#a34a32'; ctx.beginPath();
      ctx.moveTo(px + 5, py + 26); ctx.lineTo(px + 28, py + 8); ctx.lineTo(px + 51, py + 26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a3d26'; ctx.fillRect(px + 23, py + 34, 10, 16);
      ctx.fillStyle = '#ffd873'; ctx.fillRect(px + 14, py + 32, 7, 7); ctx.fillRect(px + 36, py + 32, 7, 7);
    }
    ctx.strokeStyle = 'rgba(30,45,20,0.28)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
  }
  ctx.strokeStyle = '#2c3d1e'; ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, COLS * CELL + 2, ROWS * CELL + 2);
}
function label(ctx, px, py, text) {
  ctx.font = '800 11px Georgia, serif';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(14,18,10,0.85)'; roundRect(ctx, px + 2, py + CELL - 17, w, 15, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(243,234,210,0.55)'; ctx.lineWidth = 1;
  roundRect(ctx, px + 2, py + CELL - 17, w, 15, 4); ctx.stroke();
  ctx.fillStyle = '#fff6dd'; ctx.textBaseline = 'middle';
  ctx.fillText(text, px + 7, py + CELL - 9);
}

// One unit: shadow, body in class colour, silhouette gear, face, HP bar,
// name tag for the company, acted dimming, rooted vines, hit flash.
export function drawUnit(ctx, u, time = 0) {
  const { px, py } = tileCenter(u.x, u.y);
  const bob = u.alive && !u.acted ? Math.sin(time / 450 + u.id) * 1.6 : 0;
  ctx.save();
  ctx.translate(px, py + bob);
  // Bosses and brutes tower; everyone reads bigger at contact-sheet size.
  const scale = u.kind === 'tyrant' ? 1.62 : u.kind === 'brute' ? 1.26 : u.kind === 'warden' ? 1.18 : 1.14;
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(20,30,15,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 6, 0, 0, 7); ctx.fill();
  if (u.kind === 'tyrant' && u.alive) { // boss aura: thorn ring, pulsing
    ctx.strokeStyle = 'rgba(255,80,56,0.85)'; ctx.lineWidth = 2.2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(0, -2, 27 + Math.sin(time / 300) * 1.6, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  if (!u.alive) {
    ctx.rotate(1.35); ctx.globalAlpha = 0.55;
  }
  if (u.acted && u.alive) ctx.globalAlpha = 0.62;
  const enemy = u.side === 'enemy';
  // body cloak
  ctx.fillStyle = u.flash > 0 ? '#fff2d8' : u.color;
  ctx.beginPath();
  ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-15, -6, -7, -14);
  ctx.lineTo(7, -14); ctx.quadraticCurveTo(15, -6, 13, 20); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = u.dark; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = u.dark; ctx.fillRect(-13, 12, 26, 5); // belt / hem
  // head
  ctx.fillStyle = '#eec39a'; ctx.beginPath(); ctx.arc(0, -19, 8.5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,35,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(-3, -19, 1.3, 0, 7); ctx.arc(3, -19, 1.3, 0, 7); ctx.fill();
  drawGear(ctx, u);
  if (enemy) { // red plume marks the foe at a glance
    ctx.strokeStyle = '#c22e22'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, -27); ctx.quadraticCurveTo(8, -34, 13, -29); ctx.stroke();
  }
  if (u.rooted > 0 && u.alive) {
    ctx.strokeStyle = '#3a6329'; ctx.lineWidth = 2.6;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 14, 20);
      ctx.quadraticCurveTo(s * 4, 6, s * 12, -4); ctx.stroke();
    }
  }
  ctx.restore();
  if (!u.alive) return;
  // HP bar
  const w = 46, frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(12,15,9,0.9)'; roundRect(ctx, px - w / 2, py + 24, w, 10, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#69c24a' : frac > 0.25 ? '#e0a83c' : '#d84a35';
  if (frac > 0) { roundRect(ctx, px - w / 2 + 1, py + 25, (w - 2) * frac, 8, 2); ctx.fill(); }
  ctx.font = '800 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.fillText(`${u.hp}`, px, py + 29.5);
  ctx.textAlign = 'left';
  // glyph badge
  ctx.fillStyle = enemy ? '#8f2418' : '#274e78';
  ctx.beginPath(); ctx.arc(px - 23, py - 26, 10.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#f3ead2'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '800 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(u.glyph, px - 23, py - 25.5); ctx.textAlign = 'left';
}

function drawGear(ctx, u) {
  ctx.lineCap = 'round';
  if (u.kind === 'lancer' || u.kind === 'raider') {
    ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(11, 18); ctx.lineTo(19, -30); ctx.stroke();
    ctx.fillStyle = '#d9dee6'; ctx.beginPath();
    ctx.moveTo(19, -38); ctx.lineTo(23, -27); ctx.lineTo(15.5, -28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = u.dark; ctx.beginPath(); ctx.arc(-11, 2, 9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (u.kind === 'archer' || u.kind === 'crossbow' || u.kind === 'skirmisher') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(13, -4, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#f0e8d8'; ctx.lineWidth = 1.2;
    const a = 1.25;
    ctx.beginPath();
    ctx.moveTo(13 + Math.cos(-a) * 17, -4 + Math.sin(-a) * 17);
    ctx.lineTo(13 + Math.cos(a) * 17, -4 + Math.sin(a) * 17); ctx.stroke();
    ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(24, -4); ctx.stroke();
  } else if (u.kind === 'sapper') {
    ctx.fillStyle = '#5a3d26'; roundRect(ctx, 8, 0, 15, 19, 4); ctx.fill();
    ctx.strokeStyle = '#2e2013'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#c9a227'; ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(20, 6); ctx.moveTo(11, 13); ctx.lineTo(20, 13); ctx.stroke();
    ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.quadraticCurveTo(19, -7, 15, -11); ctx.stroke();
    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.arc(15, -12, 3, 0, 7); ctx.fill();
  } else if (u.kind === 'banneret') {
    ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, 20); ctx.lineTo(12, -36); ctx.stroke();
    ctx.fillStyle = '#b03a5b'; ctx.beginPath();
    ctx.moveTo(12, -36); ctx.lineTo(34, -30); ctx.lineTo(12, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(18, -29, 3.4, 0, 7); ctx.fill();
  } else if (u.kind === 'chirurgeon') {
    ctx.fillStyle = '#f6f1e2'; roundRect(ctx, -9, -8, 18, 22, 3); ctx.fill();
    ctx.fillStyle = '#c22e22';
    ctx.fillRect(-2.4, -3, 4.8, 13); ctx.fillRect(-6.5, 1.6, 13, 4.8);
    ctx.fillStyle = '#8a5a33'; roundRect(ctx, 10, 6, 13, 11, 3); ctx.fill();
  } else if (u.kind === 'warden' || u.kind === 'brute' || u.kind === 'tyrant') {
    const big = u.kind !== 'warden';
    ctx.fillStyle = u.dark;
    roundRect(ctx, -19, -16, big ? 24 : 20, 36, 8); ctx.fill();
    ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#a8c686'; ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-17, -10 + i * 9); ctx.lineTo(-24, -15 + i * 9); ctx.stroke();
    }
    if (u.kind === 'tyrant') {
      ctx.fillStyle = '#c9a227'; ctx.beginPath();
      ctx.moveTo(-9, -26); ctx.lineTo(-6, -36); ctx.lineTo(-2, -28); ctx.lineTo(2, -38);
      ctx.lineTo(6, -28); ctx.lineTo(9, -36); ctx.lineTo(10, -25); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(13, 16); ctx.lineTo(20, -14); ctx.stroke();
    ctx.fillStyle = '#8a8f98'; roundRect(ctx, 14, -24, 13, 11, 2); ctx.fill();
  }
}
