// Lanternfall Tactics — canvas renderer.
// A flooded causeway at dusk: stone, planks, reeds, lantern light.
// Overlays never hide the board: move tiles are translucent blue with a
// bright rim, attack tiles translucent red, the path is a dotted gold line.

import { COLS, ROWS } from "./data.js";
import { key } from "./engine.js";

export const TILE = 80;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

const ALLY_BODY = "#2e6fb7";
const ALLY_TRIM = "#bfe4ff";
const FOE_BODY = "#8e2f35";
const FOE_TRIM = "#ffc4bd";

// Deterministic per-tile decoration hash (no RNG state to disturb).
function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const code = state.grid[y][x];
      const px = x * TILE, py = y * TILE;
      const jitter = hash(x, y, 1) * 10 - 5;
      if (code === "~") {
        const g = ctx.createLinearGradient(px, py, px, py + TILE);
        g.addColorStop(0, "#175d75");
        g.addColorStop(1, "#0f4358");
        ctx.fillStyle = g;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = "rgba(160,225,255,0.35)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = py + 16 + i * 24 + Math.sin(time / 700 + x + i * 2) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 8 + hash(x, y, i + 2) * 14, wy);
          ctx.quadraticCurveTo(px + TILE / 2, wy - 5, px + TILE - 10, wy);
          ctx.stroke();
        }
      } else if (code === "=") {
        ctx.fillStyle = "#6d4c2f";
        ctx.fillRect(px, py, TILE, TILE);
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 ? "#7a5736" : "#63452a";
          ctx.fillRect(px + 2, py + i * 20 + 2, TILE - 4, 16);
        }
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        for (const nx of [10, TILE - 12]) {
          for (const ny of [10, TILE - 12]) {
            ctx.beginPath(); ctx.arc(px + nx, py + ny, 2.4, 0, 7); ctx.fill();
          }
        }
      } else if (code === "r") {
        ctx.fillStyle = "#2c5a43";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "rgba(20,70,60,0.55)";
        ctx.fillRect(px, py + TILE - 16, TILE, 16);
        for (let i = 0; i < 9; i++) {
          const rx = px + 7 + hash(x, y, i + 5) * (TILE - 14);
          const rh = 30 + hash(x, y, i + 20) * 34;
          const sway = Math.sin(time / 900 + rx) * 3;
          ctx.strokeStyle = i % 3 ? "#57a05e" : "#7fbf6a";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(rx, py + TILE - 4);
          ctx.quadraticCurveTo(rx + sway, py + TILE - rh * 0.6, rx + sway * 1.6, py + TILE - rh);
          ctx.stroke();
          ctx.fillStyle = "#c9a86a";
          ctx.beginPath();
          ctx.ellipse(rx + sway * 1.6, py + TILE - rh, 3, 6, 0.3, 0, 7);
          ctx.fill();
        }
      } else if (code === "#") {
        ctx.fillStyle = "#3a4a52";
        ctx.fillRect(px, py, TILE, TILE);
        const rock = (cx, cy, r, tone) => {
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.moveTo(cx - r, cy + r * 0.7);
          ctx.lineTo(cx - r * 0.55, cy - r * 0.5);
          ctx.lineTo(cx + r * 0.1, cy - r);
          ctx.lineTo(cx + r * 0.85, cy - r * 0.35);
          ctx.lineTo(cx + r, cy + r * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(0,0,0,0.4)";
          ctx.lineWidth = 2;
          ctx.stroke();
        };
        rock(px + 30, py + 52, 27, "#5b6d76");
        rock(px + 56, py + 58, 20, "#48565f");
        rock(px + 44, py + 34, 16, "#6b7f89");
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.ellipse(px + 38, py + 26, 9, 4, -0.5, 0, 7);
        ctx.fill();
      } else {
        // Causeway stone and lantern platform share dressed stone.
        const base = code === "L" ? 96 : 78;
        ctx.fillStyle = "rgb(" + (base + jitter) + "," + (base + 14 + jitter) + "," + (base + 26 + jitter) + ")";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = "rgba(10,20,28,0.5)";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = "rgba(255,255,255,0.10)";
        ctx.beginPath();
        ctx.moveTo(px + 6, py + TILE / 2);
        ctx.lineTo(px + TILE - 6, py + TILE / 2);
        ctx.stroke();
        if (hash(x, y, 7) > 0.62) {
          ctx.fillStyle = "rgba(70,110,80,0.5)";
          ctx.beginPath();
          ctx.ellipse(px + 14 + hash(x, y, 8) * 50, py + 12 + hash(x, y, 9) * 54, 9, 5, 0.6, 0, 7);
          ctx.fill();
        }
      }
      if (code === "L") drawLantern(ctx, state, x, y, time);
    }
  }
  // Grid lines, soft enough to read terrain through.
  ctx.strokeStyle = "rgba(6,14,20,0.42)";
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, BOARD_H); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(BOARD_W, y * TILE); ctx.stroke();
  }
}

function drawLantern(ctx, state, x, y, time) {
  const lantern = state.lanterns.find((l) => l.x === x && l.y === y);
  const lit = lantern && lantern.lit;
  const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
  if (lit) {
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 92);
    glow.addColorStop(0, "rgba(255,205,92,0.55)");
    glow.addColorStop(1, "rgba(255,205,92,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 92, cy - 92, 184, 184);
  }
  // Post and cage in the corner so a unit can stand on the platform.
  const px = x * TILE + TILE - 17, py = y * TILE + 8;
  ctx.fillStyle = "#26313a";
  ctx.fillRect(px + 5, py + 18, 5, 34);
  ctx.fillRect(px - 2, py + 50, 19, 5);
  const flicker = lit ? 0.85 + Math.sin(time / 130 + x * 3) * 0.15 : 1;
  ctx.fillStyle = lit ? "rgba(255,214,110," + flicker + ")" : "#31424e";
  rounded(ctx, px, py, 15, 20, 4);
  ctx.fill();
  ctx.strokeStyle = lit ? "#ffc857" : "#5b7182";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px + 2, py); ctx.lineTo(px + 7.5, py - 6); ctx.lineTo(px + 13, py);
  ctx.stroke();
  if (!lit) {
    ctx.fillStyle = "rgba(255,233,176,0.9)";
    ctx.font = "800 13px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RELIGHT", cx, y * TILE + TILE - 8);
  }
}

function drawOverlays(ctx, view) {
  const { moveTiles, attackTiles, aoeTiles, path, cursor, hover, selected } = view;
  if (moveTiles) {
    for (const node of moveTiles.values()) {
      if (selected && node.x === selected.x && node.y === selected.y) continue;
      ctx.fillStyle = "rgba(87,182,255,0.27)";
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(150,215,255,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (attackTiles) {
    for (const t of attackTiles) {
      ctx.fillStyle = "rgba(255,80,64,0.19)";
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(255,130,110,0.9)";
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      // Corner ticks read as "in range" even shrunk to thumbnail size.
      ctx.strokeStyle = "#ffd9d2";
      ctx.lineWidth = 3;
      const x0 = t.x * TILE + 7, y0 = t.y * TILE + 7, x1 = x0 + TILE - 14, y1 = y0 + TILE - 14;
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * 11, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * 11);
        ctx.stroke();
      }
    }
  }
  if (aoeTiles) {
    for (const t of aoeTiles) {
      ctx.fillStyle = "rgba(255,200,87,0.42)";
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "#ffc857";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (path && path.length > 1) {
    ctx.strokeStyle = "#ffc857";
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = "round";
    ctx.beginPath();
    path.forEach((p, i) => {
      const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = path[path.length - 1];
    ctx.fillStyle = "#ffc857";
    ctx.beginPath();
    ctx.arc(end.x * TILE + TILE / 2, end.y * TILE + TILE / 2, 7, 0, 7);
    ctx.fill();
  }
  for (const [tile, color, width] of [[hover, "rgba(255,255,255,0.75)", 2.5], [cursor, "#ffc857", 3.5]]) {
    if (!tile) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    rounded(ctx, tile.x * TILE + 4, tile.y * TILE + 4, TILE - 8, TILE - 8, 9);
    ctx.stroke();
  }
}

// Distinct silhouettes per class: shield, bow, hood+knives, storm orb,
// mender's cross; foes get horns, axes, slings, hex rings, a spear.
function drawFigure(ctx, unit, cx, cy, time) {
  const ally = unit.side === "ally";
  const body = ally ? ALLY_BODY : FOE_BODY;
  const trim = ally ? ALLY_TRIM : FOE_TRIM;
  const bob = Math.sin(time / 480 + unit.id * 1.7) * 1.6;
  cy += bob;
  // Shadow + base ring
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 24, 8, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = ally ? "#57b6ff" : "#ff6b5e";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 25, 9, 0, 0, 7); ctx.stroke();
  // Cloak / torso
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy + 26);
  ctx.quadraticCurveTo(cx - 19, cy - 6, cx - 9, cy - 14);
  ctx.lineTo(cx + 9, cy - 14);
  ctx.quadraticCurveTo(cx + 19, cy - 6, cx + 17, cy + 26);
  ctx.quadraticCurveTo(cx, cy + 31, cx - 17, cy + 26);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Belt + trim
  ctx.fillStyle = trim;
  ctx.fillRect(cx - 13, cy + 8, 26, 4);
  // Head
  ctx.fillStyle = ally ? "#f2c79b" : "#c9b8a6";
  ctx.beginPath(); ctx.arc(cx, cy - 22, 10.5, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.stroke();
  // Eyes
  ctx.fillStyle = "#18222c";
  ctx.beginPath(); ctx.arc(cx - 3.6, cy - 22, 1.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.6, cy - 22, 1.5, 0, 7); ctx.fill();

  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  if (unit.kind === "warden") {
    // Tower shield with lantern sigil + maul
    ctx.fillStyle = "#3f7fbf";
    rounded(ctx, cx - 30, cy - 14, 21, 38, 7); ctx.fill();
    ctx.strokeStyle = "#bfe4ff"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = "#ffc857";
    ctx.beginPath(); ctx.arc(cx - 19.5, cy + 2, 5.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#5b4632"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 14); ctx.lineTo(cx + 27, cy - 12); ctx.stroke();
    ctx.fillStyle = "#8fa6b5";
    rounded(ctx, cx + 20, cy - 24, 15, 14, 3); ctx.fill();
  } else if (unit.kind === "archer") {
    ctx.strokeStyle = "#7a5736"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx + 17, cy - 2, 21, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.6;
    const topX = cx + 17 + Math.cos(-1.25) * 21, topY = cy - 2 + Math.sin(-1.25) * 21;
    const botX = cx + 17 + Math.cos(1.25) * 21, botY = cy - 2 + Math.sin(1.25) * 21;
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(botX, botY); ctx.stroke();
    ctx.strokeStyle = "#d9c9a3"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx + 2, cy - 2); ctx.lineTo(cx + 34, cy - 2); ctx.stroke();
    ctx.fillStyle = "#57b6ff";
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 30); ctx.lineTo(cx + 11, cy - 30); ctx.lineTo(cx, cy - 40);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === "scout") {
    // Hood + twin knives
    ctx.fillStyle = "#1f5f6e";
    ctx.beginPath(); ctx.arc(cx, cy - 23, 13, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 22); ctx.lineTo(cx, cy - 42); ctx.lineTo(cx + 13, cy - 22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#dfe9ef"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 16, cy + 10); ctx.lineTo(cx - 28, cy - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 16, cy + 10); ctx.lineTo(cx + 28, cy - 4); ctx.stroke();
    ctx.fillStyle = "#35d0ba";
    ctx.beginPath(); ctx.arc(cx, cy + 1, 4, 0, 7); ctx.fill();
  } else if (unit.kind === "spark") {
    // Storm orb crackling above an open hand
    const pulse = 1 + Math.sin(time / 140 + unit.id) * 0.14;
    const glow = ctx.createRadialGradient(cx + 22, cy - 18, 2, cx + 22, cy - 18, 24 * pulse);
    glow.addColorStop(0, "rgba(190,240,255,0.95)");
    glow.addColorStop(0.45, "rgba(87,182,255,0.65)");
    glow.addColorStop(1, "rgba(87,182,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx + 22, cy - 18, 24 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = "#dff6ff";
    ctx.beginPath(); ctx.arc(cx + 22, cy - 18, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#bfe4ff"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 22, cy - 30); ctx.lineTo(cx + 16, cy - 18); ctx.lineTo(cx + 25, cy - 17); ctx.lineTo(cx + 19, cy - 5);
    ctx.stroke();
    ctx.fillStyle = "#7c5cbf";
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 29); ctx.lineTo(cx + 12, cy - 29); ctx.lineTo(cx + 3, cy - 44);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === "mender") {
    ctx.fillStyle = "#f3ead8";
    ctx.fillRect(cx - 3.5, cy - 8, 7, 22);
    ctx.fillRect(cx - 11, cy - 1, 22, 7);
    ctx.strokeStyle = "#ffc857"; ctx.lineWidth = 2;
    ctx.strokeRect(cx - 3.5, cy - 8, 7, 22);
    ctx.fillStyle = "#ffc857";
    ctx.beginPath(); ctx.arc(cx, cy - 36, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,200,87,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy - 36, 10, 0, 7); ctx.stroke();
  } else if (unit.kind === "brute") {
    ctx.fillStyle = "#5e2126";
    ctx.beginPath(); ctx.ellipse(cx, cy + 2, 24, 27, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2b2b2b"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx + 18, cy + 16); ctx.lineTo(cx + 32, cy - 18); ctx.stroke();
    ctx.strokeStyle = "#9fb2bf"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx + 33, cy - 20, 9, 0.4, 2.6); ctx.stroke();
    ctx.fillStyle = "#d8cdb8";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 9, cy - 30); ctx.lineTo(cx + s * 17, cy - 42); ctx.lineTo(cx + s * 15, cy - 27);
      ctx.closePath(); ctx.fill();
    }
  } else if (unit.kind === "raider") {
    ctx.strokeStyle = "#5b4632"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 14); ctx.lineTo(cx + 28, cy - 14); ctx.stroke();
    ctx.fillStyle = "#c7d3dc";
    ctx.beginPath();
    ctx.moveTo(cx + 28, cy - 22); ctx.quadraticCurveTo(cx + 42, cy - 12, cx + 30, cy - 2);
    ctx.lineTo(cx + 24, cy - 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#3a2c3f";
    ctx.fillRect(cx - 12, cy - 33, 24, 7);
  } else if (unit.kind === "slinger") {
    ctx.strokeStyle = "#d9c9a3"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx + 20, cy - 20, 13, -0.6, 2.4); ctx.stroke();
    ctx.fillStyle = "#8a7355";
    ctx.beginPath(); ctx.arc(cx + 31, cy - 27, 5, 0, 7); ctx.fill();
    ctx.fillStyle = "#4d6b3a";
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 29); ctx.lineTo(cx + 12, cy - 29); ctx.lineTo(cx, cy - 39);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === "hexer") {
    ctx.strokeStyle = "#b388ff"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 27, time / 900, time / 900 + 4.4); ctx.stroke();
    ctx.fillStyle = "#2c2140";
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 28); ctx.lineTo(cx + 13, cy - 28); ctx.lineTo(cx + 4, cy - 48);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b388ff";
    ctx.beginPath(); ctx.arc(cx + 24, cy - 14, 6, 0, 7); ctx.fill();
  } else if (unit.kind === "captain") {
    ctx.strokeStyle = "#3d2c1e"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + 20, cy + 24); ctx.lineTo(cx + 26, cy - 40); ctx.stroke();
    ctx.fillStyle = "#e8eef2";
    ctx.beginPath();
    ctx.moveTo(cx + 26, cy - 52); ctx.lineTo(cx + 20, cy - 36); ctx.lineTo(cx + 32, cy - 36);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffc857";
    ctx.fillRect(cx - 13, cy - 34, 26, 6);
    for (const dx of [-11, 0, 11]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 4, cy - 34); ctx.lineTo(cx + dx, cy - 44); ctx.lineTo(cx + dx + 4, cy - 34);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#5e2126";
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 10); ctx.lineTo(cx - 30, cy + 28); ctx.lineTo(cx - 8, cy + 26);
    ctx.closePath(); ctx.fill();
  }
}

function drawUnit(ctx, state, unit, view, time) {
  const pos = view.positions.get(unit.id) || { x: unit.x, y: unit.y };
  const cx = pos.x * TILE + TILE / 2;
  const cy = pos.y * TILE + TILE / 2 + 4;
  const selected = view.selected && view.selected.id === unit.id;
  const targeted = view.target && view.target.id === unit.id;
  if (selected) {
    ctx.strokeStyle = "#ffc857";
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -time / 40;
    ctx.beginPath(); ctx.arc(cx, cy, 36, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (targeted) {
    ctx.strokeStyle = "#ff5040";
    ctx.lineWidth = 3.5;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 34, cy + dy * 22);
      ctx.lineTo(cx + dx * 34, cy + dy * 34);
      ctx.lineTo(cx + dx * 22, cy + dy * 34);
      ctx.stroke();
    }
  }
  const exhausted = unit.side === "ally" && state.phase === "ally" && unit.ap <= 0;
  ctx.save();
  if (exhausted) ctx.globalAlpha = 0.55;
  drawFigure(ctx, unit, cx, cy, time);
  ctx.restore();

  // Name plate + HP bar + AP pips: readable at thumbnail size.
  const plateW = 76;
  const px = cx - plateW / 2, py = pos.y * TILE + TILE - 21;
  ctx.fillStyle = "rgba(8,16,24,0.82)";
  rounded(ctx, px, py, plateW, 18, 6);
  ctx.fill();
  ctx.strokeStyle = unit.side === "ally" ? "rgba(87,182,255,0.8)" : "rgba(255,107,94,0.8)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#f3ead8";
  ctx.font = "800 11px Trebuchet MS, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(unit.name.replace("Sister ", ""), px + 5, py + 13);
  ctx.textAlign = "right";
  ctx.fillStyle = unit.hp <= unit.maxHp * 0.3 ? "#ff8a7a" : "#bfe8c9";
  ctx.fillText(unit.hp + "/" + unit.maxHp, px + plateW - 5, py + 13);
  // HP bar above the head
  const bw = 52, bx = cx - bw / 2, by = pos.y * TILE + 5;
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  rounded(ctx, bx - 1, by - 1, bw + 2, 9, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#3ddc84" : frac > 0.28 ? "#ffc857" : "#ff5040";
  if (frac > 0) { rounded(ctx, bx, by, bw * frac, 7, 3.5); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = "#9fdcff";
    ctx.font = "800 11px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("⛨" + unit.shield, bx + bw + 3, by + 8);
  }
  if (unit.side === "ally" && state.phase === "ally") {
    for (let i = 0; i < Math.min(unit.ap, 3); i++) {
      ctx.fillStyle = "#ffc857";
      ctx.beginPath(); ctx.arc(bx + 5 + i * 11, by + 17, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  // Status badges
  const badges = [];
  if (unit.marked > 0) badges.push(["MARK", "#ffc857"]);
  if (unit.soaked > 0) badges.push(["SOAKED", "#57b6ff"]);
  if (unit.blinded > 0) badges.push(["BLIND", "#e8eef2"]);
  if (unit.hexed > 0) badges.push(["HEX", "#b388ff"]);
  if (unit.dodging > 0) badges.push(["DODGE", "#35d0ba"]);
  badges.slice(0, 2).forEach(([label, color], i) => {
    ctx.font = "900 9.5px Trebuchet MS, sans-serif";
    const w = ctx.measureText(label).width + 9;
    const bx2 = cx - w / 2, by2 = pos.y * TILE + 16 + i * 14;
    ctx.fillStyle = "rgba(8,16,24,0.85)";
    rounded(ctx, bx2, by2, w, 12, 6); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(label, cx, by2 + 9.5);
  });
}

export function drawBoard(ctx, state, view, time) {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  drawTerrain(ctx, state, time);
  drawOverlays(ctx, view);
  const sorted = state.units.filter((u) => u.alive)
    .slice().sort((a, b) => a.y - b.y || a.id - b.id);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, time);

  // Projectiles / lightning arcs
  for (const p of view.projectiles) {
    const t = Math.min(1, p.t);
    const x = (p.from.x + (p.to.x - p.from.x) * t) * TILE + TILE / 2;
    const y = (p.from.y + (p.to.y - p.from.y) * t) * TILE + TILE / 2 -
      Math.sin(t * Math.PI) * (p.kind === "shot" ? 26 : 6);
    if (p.kind === "chain" || p.kind === "flare") {
      ctx.strokeStyle = p.kind === "chain" ? "#aee6ff" : "#ffd76e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const fx = p.from.x * TILE + TILE / 2, fy = p.from.y * TILE + TILE / 2 - 14;
      const tx = p.to.x * TILE + TILE / 2, ty = p.to.y * TILE + TILE / 2 - 14;
      ctx.moveTo(fx, fy);
      for (let i = 1; i < 6; i++) {
        const f = i / 6;
        ctx.lineTo(fx + (tx - fx) * f + Math.sin(i * 12.9 + time / 30) * 9,
                   fy + (ty - fy) * f + Math.cos(i * 9.1 + time / 30) * 9);
      }
      ctx.lineTo(tx, ty);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.kind === "melee" ? "#ffffff" : "#ffe9b0";
      ctx.beginPath(); ctx.arc(x, y, p.kind === "melee" ? 5 : 4, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,233,176,0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - (p.to.x - p.from.x) * 7, y - (p.to.y - p.from.y) * 7 + 4);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }
  // Area flashes
  for (const flash of view.flashes) {
    const alpha = Math.max(0, 0.55 - flash.t * 0.55);
    ctx.fillStyle = flash.kind === "surge"
      ? "rgba(87,182,255," + alpha + ")" : "rgba(255,180,84," + alpha + ")";
    for (let y = flash.y - 1; y <= flash.y + 1; y++) {
      for (let x = flash.x - 1; x <= flash.x + 1; x++) {
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
  // Floating combat text
  ctx.textAlign = "center";
  for (const f of view.floaters) {
    const alpha = Math.max(0, 1 - f.t);
    ctx.font = "900 21px Trebuchet MS, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0," + alpha * 0.8 + ")";
    const x = f.x * TILE + TILE / 2;
    const y = f.y * TILE + 22 - f.t * 44;
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.globalAlpha = alpha;
    ctx.fillText(f.text, x, y);
    ctx.globalAlpha = 1;
  }
  // Dusk vignette
  const vignette = ctx.createRadialGradient(
    BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.42, BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.95);
  vignette.addColorStop(0, "rgba(10,8,24,0)");
  vignette.addColorStop(1, "rgba(10,8,24,0.34)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}

export { key };
