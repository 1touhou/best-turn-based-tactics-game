// render.js — all canvas drawing: terrain art, unit silhouettes per class,
// movement/attack overlays, path preview, particles and damage floaters.
// Pure presentation: it reads the state main.js owns and never mutates it.
import { COLS, ROWS, TILE, CLASSES } from './data.js';
import { key } from './engine.js';

function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

const PLAIN = ['#9a7c55', '#937550', '#a1835c', '#8d7050'];

function drawTerrainTile(ctx, ch, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const v = tileHash(x, y);
  ctx.fillStyle = PLAIN[Math.floor(v * 4)];
  ctx.fillRect(px, py, TILE, TILE);
  // scattered ash flecks and pebbles, stable per tile
  ctx.fillStyle = 'rgba(60,42,24,0.35)';
  for (let i = 0; i < 5; i++) {
    const fx = px + 6 + tileHash(x, y, i + 1) * 52;
    const fy = py + 6 + tileHash(x, y, i + 11) * 52;
    ctx.fillRect(fx, fy, 3, 2);
  }
  if (ch === 'r') {
    ctx.fillStyle = '#7d7468'; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = 'rgba(40,34,28,0.6)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 10, py + 10, TILE - 20, TILE - 20);
    ctx.beginPath(); ctx.moveTo(px + TILE / 2, py + 4); ctx.lineTo(px + TILE / 2, py + TILE - 4); ctx.stroke();
  } else if (ch === 'f') {
    ctx.fillStyle = 'rgba(46,66,38,0.55)'; ctx.fillRect(px, py, TILE, TILE);
    for (const [ox, oy, s] of [[16, 40, 1], [38, 30, 1.25], [50, 46, 0.85], [26, 52, 0.8]]) {
      const cx = px + ox, base = py + oy + 14 * s;
      ctx.fillStyle = '#4a3220'; ctx.fillRect(cx - 2.5 * s, base - 8 * s, 5 * s, 9 * s);
      for (let tier = 0; tier < 3; tier++) {
        const w = (17 - tier * 4.5) * s, top = base - (16 + tier * 11) * s;
        ctx.fillStyle = tier % 2 ? '#2f5230' : '#38603a';
        ctx.beginPath();
        ctx.moveTo(cx - w, top + 15 * s); ctx.lineTo(cx, top); ctx.lineTo(cx + w, top + 15 * s);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,150,70,0.5)';
      ctx.beginPath(); ctx.arc(cx + 5 * s, base - 26 * s, 1.8 * s, 0, 7); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.fillStyle = '#b08d5a'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#c29e68';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 54); ctx.lineTo(px + 26, py + 16); ctx.lineTo(px + 44, py + 40);
    ctx.lineTo(px + 54, py + 26); ctx.lineTo(px + 62, py + 54); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,62,32,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8d9b8';
    ctx.beginPath(); ctx.moveTo(px + 20, py + 26); ctx.lineTo(px + 26, py + 16); ctx.lineTo(px + 32, py + 26);
    ctx.lineTo(px + 26, py + 30); ctx.closePath(); ctx.fill();
  } else if (ch === '~') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#1d4d63'); g.addColorStop(1, '#14384e');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(160,220,240,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(t / 700 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6 + ((x * 13 + i * 17) % 18), wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 38, wy);
      ctx.quadraticCurveTo(px + 48, wy + 4, px + 58, wy - 1);
      ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#1d4d63'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = '#77592f';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 13, py + 8, 3, TILE - 16);
    ctx.fillStyle = '#5d4426'; ctx.fillRect(px, py + 5, TILE, 5); ctx.fillRect(px, py + TILE - 10, TILE, 5);
  } else if (ch === '#') {
    ctx.fillStyle = '#6e675e'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = '#7f776c';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 16); ctx.fillRect(px + 2, py + 34, TILE - 4, 14);
    ctx.strokeStyle = 'rgba(30,26,22,0.75)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 18); ctx.lineTo(px + TILE - 2, py + 18);
    ctx.moveTo(px + 2, py + 34); ctx.lineTo(px + TILE - 2, py + 34);
    ctx.moveTo(px + 24, py + 2); ctx.lineTo(px + 24, py + 18);
    ctx.moveTo(px + 44, py + 18); ctx.lineTo(px + 44, py + 34);
    ctx.moveTo(px + 20, py + 34); ctx.lineTo(px + 20, py + TILE - 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,34,28,0.5)';
    ctx.beginPath(); ctx.moveTo(px + 40, py + 2); ctx.lineTo(px + 62, py + 2); ctx.lineTo(px + 62, py + 14); ctx.closePath(); ctx.fill();
  } else if (ch === 'F') {
    ctx.fillStyle = '#8d8578'; ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 12);
    ctx.strokeStyle = '#5d564c'; ctx.lineWidth = 2; ctx.strokeRect(px + 6, py + 6, TILE - 12, TILE - 12);
    const pulse = 0.65 + Math.sin(t / 500 + x) * 0.3;
    ctx.strokeStyle = `rgba(255,180,94,${pulse})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + 32, py + 32, 15, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 17); ctx.lineTo(px + 45, py + 40); ctx.lineTo(px + 19, py + 40);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffb45e';
    ctx.beginPath(); ctx.arc(px + 32, py + 32, 4, 0, 7); ctx.fill();
  } else if (ch === 'e') {
    ctx.fillStyle = '#3a2c22'; ctx.fillRect(px, py, TILE, TILE);
    const glow = 0.7 + Math.sin(t / 380 + x * 2 + y) * 0.3;
    ctx.strokeStyle = `rgba(255,110,40,${glow})`; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 44); ctx.lineTo(px + 24, py + 32); ctx.lineTo(px + 34, py + 42);
    ctx.lineTo(px + 48, py + 26); ctx.lineTo(px + 58, py + 34);
    ctx.moveTo(px + 24, py + 32); ctx.lineTo(px + 28, py + 16);
    ctx.moveTo(px + 34, py + 42); ctx.lineTo(px + 40, py + 56);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,170,70,${glow})`;
    ctx.beginPath(); ctx.arc(px + 34, py + 42, 3.5, 0, 7); ctx.fill();
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// One unit, drawn as a little cloaked figure whose gear names its class:
// plume+sword, tower shield, horse+lance, bow, flame staff, mending rod,
// horns and tatters for the ash-born. (cx, cy) is the feet-centre point.
export function drawUnitFigure(ctx, unit, cx, cy, t, scale = 1) {
  const cls = CLASSES[unit.cls];
  const dir = unit.side === 'player' ? 1 : -1;
  const bob = Math.sin(t / 480 + unit.x * 1.7 + unit.y) * 1.4;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(dir * scale, scale);
  const col = cls.color, dark = shade(col, 0.55), darker = shade(col, 0.38);
  // shadow + team ring
  ctx.fillStyle = 'rgba(20,12,6,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 2, 19, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#57b6e8' : '#e85a4a';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 2, 20, 7, 0, 0, 7); ctx.stroke();

  if (unit.cls === 'lancer') {
    // horse
    ctx.fillStyle = '#6b4a30';
    ctx.beginPath(); ctx.ellipse(-2, -16, 21, 10, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(24, -34); ctx.lineTo(30, -30); ctx.lineTo(20, -14); ctx.closePath(); ctx.fill();
    ctx.fillRect(-18, -12, 5, 14); ctx.fillRect(-6, -12, 5, 14); ctx.fillRect(8, -12, 5, 14); ctx.fillRect(16, -12, 5, 14);
    ctx.strokeStyle = '#3d2a18'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, -20); ctx.quadraticCurveTo(-30, -8, -26, 0); ctx.stroke();
    ctx.fillStyle = dark; ctx.fillRect(-12, -27, 18, 8); // saddle blanket
  }
  const big = unit.cls === 'brute' || unit.cls === 'vaulteater' ? 1.28 : unit.cls === 'stinger' ? 0.82 : 1;
  const baseY = unit.cls === 'lancer' ? -24 : 0;
  ctx.translate(0, baseY);
  ctx.scale(big, big);
  // cloak / body
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-13, 0); ctx.quadraticCurveTo(-15, -26, -7, -34);
  ctx.lineTo(7, -34); ctx.quadraticCurveTo(15, -26, 13, 0);
  ctx.quadraticCurveTo(0, -5, -13, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-8, -2); ctx.quadraticCurveTo(-9, -24, -4, -32);
  ctx.lineTo(4, -32); ctx.quadraticCurveTo(9, -24, 8, -2);
  ctx.quadraticCurveTo(0, -6, -8, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = darker; ctx.fillRect(-8, -16, 16, 4); // belt
  // head
  const skin = unit.side === 'player' ? '#f0c8a0' : '#c9b8a0';
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -40, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(3, -42, 2.4, 2.4); // eye
  // class gear
  ctx.lineCap = 'round';
  if (unit.cls === 'warden') {
    ctx.fillStyle = '#c9cfd6'; ctx.beginPath(); ctx.arc(0, -42, 8.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-2, -50); ctx.quadraticCurveTo(-12, -52, -15, -42); ctx.stroke();
    ctx.strokeStyle = '#dfe6ec'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, -24); ctx.lineTo(24, -40); ctx.stroke();
    ctx.strokeStyle = '#8a6535'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, -20); ctx.lineTo(13, -28); ctx.stroke();
    ctx.fillStyle = '#7a4a1d'; ctx.beginPath();
    ctx.moveTo(-16, -30); ctx.lineTo(-7, -30); ctx.lineTo(-7, -14); ctx.lineTo(-11.5, -8); ctx.lineTo(-16, -14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb45e'; ctx.beginPath(); ctx.arc(-11.5, -21, 3, 0, 7); ctx.fill();
  } else if (unit.cls === 'bulwark') {
    ctx.fillStyle = '#aeb8c2'; ctx.fillRect(-8, -50, 16, 9);
    ctx.fillStyle = '#5d6a76'; ctx.fillRect(-8, -43, 16, 3);
    ctx.fillStyle = '#4a6a86'; ctx.beginPath();
    ctx.moveTo(8, -36); ctx.lineTo(24, -36); ctx.lineTo(24, -6); ctx.lineTo(16, 0); ctx.lineTo(8, -6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#cfe4f2'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#cfe4f2'; ctx.beginPath(); ctx.arc(16, -21, 4, 0, 7); ctx.fill();
  } else if (unit.cls === 'lancer') {
    ctx.strokeStyle = '#dfe6ec'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(30, -44); ctx.stroke();
    ctx.fillStyle = '#b7e26b';
    ctx.beginPath(); ctx.moveTo(16, -40); ctx.lineTo(24, -42); ctx.lineTo(17, -34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9cfd6'; ctx.beginPath(); ctx.arc(0, -42, 8.5, Math.PI, 0); ctx.fill();
  } else if (unit.cls === 'archer') {
    ctx.fillStyle = '#2f6a54';
    ctx.beginPath(); ctx.moveTo(-9, -36); ctx.quadraticCurveTo(0, -54, 9, -36); ctx.lineTo(6, -34); ctx.lineTo(-6, -34); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a1d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, -26, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,210,0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(14 + 15 * Math.cos(-1.25), -26 + 15 * Math.sin(-1.25));
    ctx.lineTo(14 + 15 * Math.cos(1.25), -26 + 15 * Math.sin(1.25)); ctx.stroke();
  } else if (unit.cls === 'pyromancer' || unit.cls === 'acolyte') {
    ctx.fillStyle = darker;
    ctx.beginPath(); ctx.moveTo(-9, -34); ctx.lineTo(0, -56); ctx.lineTo(10, -34); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d4426'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(13, -2); ctx.lineTo(17, -44); ctx.stroke();
    const fl = 0.8 + Math.sin(t / 160 + unit.x) * 0.25;
    ctx.fillStyle = unit.cls === 'pyromancer' ? '#ff9a3d' : '#b8a8ff';
    ctx.beginPath(); ctx.arc(17, -49, 6.5 * fl, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(17, -49, 3 * fl, 0, 7); ctx.fill();
  } else if (unit.cls === 'mender') {
    ctx.fillStyle = '#f2e4ee';
    ctx.beginPath(); ctx.moveTo(-9, -34); ctx.quadraticCurveTo(0, -54, 9, -34); ctx.lineTo(5, -32); ctx.lineTo(-5, -32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6535'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(15, -42); ctx.stroke();
    ctx.strokeStyle = '#ffd9ec'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(15, -48); ctx.lineTo(15, -38); ctx.moveTo(10, -43); ctx.lineTo(20, -43); ctx.stroke();
  } else if (unit.cls === 'spitter') {
    ctx.fillStyle = shade(col, 0.8);
    ctx.beginPath(); ctx.ellipse(4, -24, 12, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d8e89a';
    ctx.beginPath(); ctx.arc(10, -34, 4, 0, 7); ctx.arc(2, -18, 3.4, 0, 7); ctx.arc(12, -14, 3, 0, 7); ctx.fill();
  } else if (unit.cls === 'stinger') {
    ctx.strokeStyle = darker; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-10, -14); ctx.quadraticCurveTo(-26, -22, -24, -40); ctx.stroke();
    ctx.fillStyle = '#e8d8ff';
    ctx.beginPath(); ctx.moveTo(-24, -40); ctx.lineTo(-19, -30); ctx.lineTo(-28, -30); ctx.closePath(); ctx.fill();
  } else {
    // husk / brute / vault-eater: horns, tatters, rust blade
    ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-6, -46); ctx.quadraticCurveTo(-14, -52, -13, -60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -46); ctx.quadraticCurveTo(14, -52, 13, -60); ctx.stroke();
    ctx.fillStyle = '#ff5a3d';
    ctx.beginPath(); ctx.arc(3, -41, 1.9, 0, 7); ctx.arc(-3, -41, 1.9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#9a8a76'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, -22); ctx.lineTo(23, -34); ctx.stroke();
    if (unit.cls === 'vaulteater') {
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath();
      ctx.moveTo(-9, -50); ctx.lineTo(-9, -59); ctx.lineTo(-4, -53); ctx.lineTo(0, -61);
      ctx.lineTo(4, -53); ctx.lineTo(9, -59); ctx.lineTo(9, -50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,110,40,0.85)';
      ctx.beginPath(); ctx.arc(0, -24, 5 + Math.sin(t / 200) * 1.2, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

function drawHpBar(ctx, unit, cx, topY) {
  const w = 46, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(16,10,5,0.82)';
  ctx.fillRect(cx - w / 2 - 1, topY - 1, w + 2, 8);
  ctx.fillStyle = unit.side === 'player' ? (frac < 0.32 ? '#e2704a' : '#8fd14f') : '#e85a4a';
  ctx.fillRect(cx - w / 2, topY, w * frac, 6);
  ctx.strokeStyle = 'rgba(255,233,196,0.5)'; ctx.lineWidth = 1;
  ctx.strokeRect(cx - w / 2 - 1, topY - 1, w + 2, 8);
  if (unit.level > 1) {
    ctx.fillStyle = '#ffd23d'; ctx.font = 'bold 10px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('★'.repeat(Math.min(4, unit.level - 1)), cx, topY - 3);
  }
}

// The whole board for one frame. state carries overlays and effects (see main.js).
export function drawBoard(ctx, state, t) {
  const { map, units } = state;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, map.rows[y][x], x, y, t);
  ctx.strokeStyle = 'rgba(40,26,14,0.35)'; ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, ROWS * TILE); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(COLS * TILE, y * TILE); ctx.stroke(); }

  // attack-range overlay (red, under the blue move overlay)
  if (state.threat) {
    ctx.fillStyle = 'rgba(232,70,50,0.38)';
    for (const k of state.threat) {
      if (state.range && state.range.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  if (state.range) {
    ctx.fillStyle = 'rgba(70,150,230,0.30)';
    ctx.strokeStyle = 'rgba(160,215,255,0.85)'; ctx.lineWidth = 1.5;
    for (const node of state.range.values()) {
      ctx.fillRect(node.x * TILE + 1, node.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeRect(node.x * TILE + 1.5, node.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
  // heal targets glow green, attack targets get a pulsing red frame
  for (const u of units) {
    if (u.hp <= 0) continue;
    if (state.healTargets && state.healTargets.has(u.id)) {
      ctx.strokeStyle = '#8fd14f'; ctx.lineWidth = 3;
      ctx.strokeRect(u.x * TILE + 3, u.y * TILE + 3, TILE - 6, TILE - 6);
    }
    if (state.targets && state.targets.has(u.id)) {
      const p = 3 + Math.sin(t / 220) * 1.6;
      ctx.strokeStyle = '#ff4a3d'; ctx.lineWidth = 3.5;
      ctx.strokeRect(u.x * TILE + p, u.y * TILE + p, TILE - 2 * p, TILE - 2 * p);
      ctx.fillStyle = '#ff4a3d'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('⚔', u.x * TILE + TILE - 11, u.y * TILE + 19);
    }
  }
  // path preview: dotted line with an arrowhead
  if (state.path && state.path.length > 1) {
    ctx.strokeStyle = '#fff3dd'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.setLineDash([1, 11]);
    ctx.beginPath();
    state.path.forEach((p, i) => {
      const cx = p.x * TILE + 32, cy = p.y * TILE + 34;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const last = state.path[state.path.length - 1];
    ctx.fillStyle = '#fff3dd';
    ctx.beginPath(); ctx.arc(last.x * TILE + 32, last.y * TILE + 34, 6, 0, 7); ctx.fill();
  }
  // hover + keyboard cursor
  if (state.hover) {
    ctx.strokeStyle = 'rgba(255,243,221,0.9)'; ctx.lineWidth = 2;
    ctx.strokeRect(state.hover.x * TILE + 1, state.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
  if (state.cursor && state.keyboardMode) {
    const cx = state.cursor.x * TILE, cy = state.cursor.y * TILE;
    ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 3.5;
    for (const [ox, oy, dx, dy] of [[2, 2, 1, 1], [TILE - 2, 2, -1, 1], [2, TILE - 2, 1, -1], [TILE - 2, TILE - 2, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox + dx * 13, cy + oy); ctx.lineTo(cx + ox, cy + oy); ctx.lineTo(cx + ox, cy + oy + dy * 13);
      ctx.stroke();
    }
  }
  // units, back row first so southern units overlap naturally
  const sorted = [...units].filter((u) => u.hp > 0 || u.deathT > 0).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const alpha = u.deathT > 0 ? Math.max(0, u.deathT) : (u.acted && u.side === 'player' && state.phase === 'player' ? 0.55 : 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (state.selected === u) {
      const p = 0.5 + Math.sin(t / 240) * 0.5;
      ctx.strokeStyle = `rgba(255,210,61,${0.55 + p * 0.45})`; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(u.px, u.py + 2, 27, 10, 0, 0, 7); ctx.stroke();
    }
    drawUnitFigure(ctx, u, u.px, u.py, t, u.cls === 'vaulteater' ? 1.12 : 1);
    if (u.flash > 0) {
      ctx.globalAlpha = Math.min(0.75, u.flash);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(u.px, u.py - 26, 20, 30, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = alpha;
    }
    if (u.hp > 0) drawHpBar(ctx, u, u.px, u.py - (u.cls === 'vaulteater' ? 80 : 62));
    ctx.restore();
  }
  // projectiles (arrows, bile, ember bolts)
  for (const p of state.projectiles) {
    ctx.strokeStyle = p.color; ctx.lineWidth = p.width || 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 3, 0, 7); ctx.fill();
  }
  // particles
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // drifting ambient embers
  ctx.fillStyle = 'rgba(255,160,80,0.5)';
  for (let i = 0; i < 26; i++) {
    const ex = (tileHash(i, 7) * COLS * TILE + t * 0.012 * (1 + tileHash(i, 3))) % (COLS * TILE);
    const ey = (tileHash(i, 13) * ROWS * TILE - t * 0.02 * (0.5 + tileHash(i, 5))) % (ROWS * TILE);
    ctx.beginPath(); ctx.arc(ex, ey < 0 ? ey + ROWS * TILE : ey, 1.6, 0, 7); ctx.fill();
  }
  // floating combat text
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `bold ${f.size || 21}px Georgia`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,4,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  // vignette
  const vg = ctx.createRadialGradient(448, 320, 330, 448, 320, 640);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(24,12,4,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}

export { key };
