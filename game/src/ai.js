// Lanternfall Tactics — Duskbound enemy AI.
// Each foe scores every tile it can reach by the best shot it could take
// from there, preferring kills, wounded keepers, cover and high ground,
// then acts. Hexers curse, brutes hunt the front line, raiders flank.

import {
  allies, attackPreview, canAttack, dist, enemies, hasLineOfSight, key,
  moveUnit, pathTo, pushLog, reachableTiles, resolveAttack, spendAp,
  terrainAt,
} from "./engine.js";

function targetValue(state, foe, target) {
  const preview = attackPreview(state, foe, target);
  let value = preview.expected * 3;
  if (preview.lethal) value += 60;
  value += (1 - target.hp / target.maxHp) * 14;      // finish the wounded
  if (target.kind === "mender") value += 9;           // kill the healer
  if (target.kind === "archer" || target.kind === "spark") value += 6;
  if (target.shield > 0) value -= 7;
  return value;
}

function tileValue(state, foe, tile) {
  const t = terrainAt(state, tile.x, tile.y);
  let value = 0;
  if (t.cover) value += 5;
  if (t.high) value += 7;
  if (state.grid[tile.y][tile.x] === "~") value -= 6;  // avoid the flood
  // Stay near allies so chain lightning is a risk the player must earn.
  const nearFriends = enemies(state).filter(
    (e) => e.id !== foe.id && Math.abs(e.x - tile.x) + Math.abs(e.y - tile.y) <= 2).length;
  value += Math.min(nearFriends, 2) * 1.5;
  return value;
}

// Best plan for one foe: {path, target|null, score}. The foe may attack
// twice if it starts in range, so standing still can beat moving.
export function planFoe(state, foe) {
  const reachable = reachableTiles(state, foe);
  let best = null;
  for (const node of reachable.values()) {
    const ghost = { ...foe, x: node.x, y: node.y };
    let bestShot = null;
    for (const target of allies(state)) {
      if (dist(ghost, target) > foe.range) continue;
      if (dist(ghost, target) > 1 && !hasLineOfSight(state, ghost, target)) continue;
      const value = targetValue(state, ghost, target);
      if (!bestShot || value > bestShot.value) bestShot = { target, value };
    }
    let score = tileValue(state, foe, node) - node.cost * 0.35;
    if (bestShot) {
      score += bestShot.value;
      if (node.cost === 0) score += 10; // already in range: shoot twice
    } else {
      // No shot from here: close the distance to the nearest keeper.
      const nearest = Math.min(...allies(state).map((a) => dist(ghost, a)));
      score -= nearest * 2.4;
      if (foe.range > 1) score -= Math.max(0, foe.range - nearest) * 1.2;
    }
    if (!best || score > best.score) {
      best = { node, target: bestShot ? bestShot.target : null, score };
    }
  }
  best.path = pathTo(reachable, best.node.x, best.node.y);
  return best;
}

// One foe's whole activation, as a list of animation steps the UI plays
// back: {kind:"move", unit, path} then {kind:"events", events}.
export function activateFoe(state, foe) {
  const steps = [];
  if (!foe.alive || state.over) return steps;
  const plan = planFoe(state, foe);
  let moved = false;
  if (plan.path && plan.path.length > 1) {
    const path = plan.path;
    moveUnit(state, foe, path);
    moved = true;
    steps.push({ kind: "move", unit: foe, path });
  }
  // Moving eats an action: a foe that repositions strikes once, a foe
  // already in position strikes twice. Kiting and cover both matter.
  let attacksLeft = moved ? 1 : 2;
  let guard = 0;
  while (foe.ap > 0 && attacksLeft > 0 && foe.alive && !state.over && guard++ < 3) {
    const targets = allies(state).filter((a) => canAttack(state, foe, a));
    if (!targets.length) break;
    targets.sort((a, b) => targetValue(state, foe, b) - targetValue(state, foe, a));
    const target = targets[0];
    // Hexers curse first, then strike: the combo the player must break.
    if (foe.kind === "hexer" && target.hexed === 0 && foe.ap === 2) {
      target.hexed = 2;
      spendAp(state, foe, 1);
      pushLog(state, foe.name + " hexes " + target.name + " (−25% to hit).", "bad");
      steps.push({ kind: "events", events: [{ type: "buff", unit: target, label: "HEXED" }] });
      continue;
    }
    const res = resolveAttack(state, foe, target, { kind: foe.range > 1 ? "shot" : "melee" });
    spendAp(state, foe, 1);
    attacksLeft--;
    steps.push({ kind: "events", events: res.events });
  }
  foe.acted = true;
  return steps;
}

// Foes act fastest-first, matching the turn-order rail the player sees.
export function foeActivationOrder(state) {
  return enemies(state).slice().sort((a, b) => b.speed - a.speed || a.id - b.id);
}

export { key };
