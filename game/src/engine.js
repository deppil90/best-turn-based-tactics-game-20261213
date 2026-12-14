// Lanternfall Tactics — deterministic rules engine.
// No DOM here: the same code drives play, enemy AI and screenshot setups.

import { BATTLES, CLASSES, COLS, FOES, FOE_NAMES, KEEPER_NAMES, ROWS, TERRAIN } from "./data.js";

// Small seeded RNG so a battle (and every screenshot) is reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(side, kind, x, y) {
  const base = side === "ally" ? CLASSES[kind] : FOES[kind];
  const name = side === "ally" ? KEEPER_NAMES[kind] : FOE_NAMES[kind];
  return {
    id: nextId++, side, kind, name, title: base.title, glyph: base.glyph,
    x, y, hp: base.hp, maxHp: base.hp, move: base.move, range: base.range,
    dmg: base.dmg, hit: base.hit, speed: base.speed, weapon: base.weapon,
    desc: base.desc, abilities: base.abilities || [],
    ap: 2, moveLeft: base.move, shield: 0,
    marked: 0, soaked: 0, blinded: 0, hexed: 0, dodging: 0,
    cooldowns: {}, alive: true, acted: false,
  };
}

export function newBattle(battleIndex, seed) {
  nextId = 1;
  const spec = BATTLES[battleIndex];
  const grid = spec.map.map((row) => row.split(""));
  const units = [];
  for (const [kind, x, y] of spec.keepers) units.push(makeUnit("ally", kind, x, y));
  for (const [kind, x, y] of spec.foes) units.push(makeUnit("enemy", kind, x, y));
  const lanterns = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (grid[y][x] === "L") lanterns.push({ x, y, lit: false });
    }
  }
  const state = {
    battleIndex, spec, grid, units, lanterns,
    round: 1, phase: "ally", over: null,
    rng: makeRng(seed), seed,
    log: [], bonusApNext: 0, kills: 0, shotsFired: 0, shotsHit: 0,
  };
  startSideTurn(state, "ally");
  pushLog(state, spec.name + " — your move. Blue tiles move, red tiles attack.", "gold");
  return state;
}

export function pushLog(state, text, tone = "") {
  state.log.unshift({ text, tone });
  if (state.log.length > 30) state.log.length = 30;
}

export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const allies = (state) => state.units.filter((u) => u.alive && u.side === "ally");
export const enemies = (state) => state.units.filter((u) => u.alive && u.side === "enemy");

// Turn order rail: everyone alive, fastest first, allies win ties.
export function turnOrder(state) {
  return state.units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === "ally" ? -1 : 1));
}

export function startSideTurn(state, side) {
  state.phase = side;
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    u.ap = 2 + (side === "ally" ? state.bonusApNext : 0);
    u.moveLeft = Math.max(1, u.move - (u.soaked > 0 ? 2 : 0));
    u.acted = false;
    if (u.shield > 0 && side === "ally") u.shield = 0;
    for (const id of Object.keys(u.cooldowns)) {
      if (u.cooldowns[id] > 0) u.cooldowns[id]--;
    }
  }
  if (side === "ally") state.bonusApNext = 0;
}

// Dijkstra over terrain costs; occupied tiles block, allies can be passed
// through but not stopped on. Returns Map key -> {x,y,cost,prev}.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (t.blocks) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.moveCost;
      if (cost > unit.moveLeft) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, prev: cur };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot stop on another unit's tile.
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  let node = reachable.get(key(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

// Bresenham line of sight; broken rock blocks, units do not.
export function hasLineOfSight(state, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  while (!(x === b.x && y === b.y)) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    if (terrainAt(state, x, y).blocks) return false;
  }
  return true;
}

export function flankedBy(state, attacker, target) {
  // Flanking: another ally of the attacker stands on the target's far
  // side, opposite the attacker, on either axis.
  return state.units.some((u) => {
    if (!u.alive || u.side !== attacker.side || u.id === attacker.id) return false;
    if (dist(u, target) !== 1) return false;
    const oppositeX = attacker.x !== target.x &&
      Math.sign(u.x - target.x) === -Math.sign(attacker.x - target.x);
    const oppositeY = attacker.y !== target.y &&
      Math.sign(u.y - target.y) === -Math.sign(attacker.y - target.y);
    return oppositeX || oppositeY;
  });
}

// The heart of criterion 3: every modifier, named, before you commit.
export function attackPreview(state, attacker, target, opts = {}) {
  const reasons = [];
  let hit = attacker.hit;
  let dmg = opts.dmg != null ? opts.dmg : attacker.dmg;
  reasons.push({ label: attacker.weapon + " base", hit: attacker.hit, dmg: 0 });
  const fromHigh = terrainAt(state, attacker.x, attacker.y).high;
  const toCover = terrainAt(state, target.x, target.y).cover;
  if (fromHigh) { hit += 15; dmg += 1; reasons.push({ label: "High ground (lantern)", hit: 15, dmg: 1 }); }
  if (toCover && !opts.ignoreCover) { hit -= toCover; reasons.push({ label: "Target in reeds (cover)", hit: -toCover, dmg: 0 }); }
  if (opts.ignoreCover && toCover) reasons.push({ label: "Piercing ignores reed cover", hit: 0, dmg: 0 });
  if (target.marked > 0 && attacker.side === "ally") {
    hit += 20; dmg += 3;
    reasons.push({ label: "Marked prey (Scout)", hit: 20, dmg: 3 });
  }
  if (flankedBy(state, attacker, target)) {
    hit += 15; dmg += 2;
    reasons.push({ label: "Flanked by an ally", hit: 15, dmg: 2 });
  }
  if (attacker.blinded > 0) { hit -= 35; reasons.push({ label: "Attacker blinded", hit: -35, dmg: 0 }); }
  if (attacker.hexed > 0) { hit -= 25; reasons.push({ label: "Attacker hexed", hit: -25, dmg: 0 }); }
  if (target.dodging > 0) { hit -= 20; reasons.push({ label: "Target reed-dashing", hit: -20, dmg: 0 }); }
  if (dist(attacker, target) > 3 && attacker.range > 1) {
    hit -= 5; reasons.push({ label: "Long shot", hit: -5, dmg: 0 });
  }
  hit = Math.max(5, Math.min(98, hit));
  return {
    hit, dmg, reasons,
    lethal: dmg >= target.hp + target.shield,
    expected: Math.round((hit / 100) * dmg * 10) / 10,
  };
}

export function canAttack(state, attacker, target, range) {
  if (!target.alive || target.side === attacker.side) return false;
  if (dist(attacker, target) > (range != null ? range : attacker.range)) return false;
  if (dist(attacker, target) > 1 && !hasLineOfSight(state, attacker, target)) return false;
  return true;
}

export function attackTiles(state, unit, range) {
  const tiles = [];
  const r = range != null ? range : unit.range;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (Math.abs(x - unit.x) + Math.abs(y - unit.y) > r) continue;
      if (x === unit.x && y === unit.y) continue;
      if (Math.abs(x - unit.x) + Math.abs(y - unit.y) > 1 &&
          !hasLineOfSight(state, unit, { x, y })) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

function applyDamage(state, source, target, amount, events, label) {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) events.push({ type: "shield", unit: target, amount: absorbed });
  }
  target.hp -= remaining;
  events.push({ type: "damage", unit: target, amount, label });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    events.push({ type: "death", unit: target });
    if (target.side === "enemy") state.kills++;
    pushLog(state, target.name + " the " + target.title + " falls!", target.side === "enemy" ? "good" : "bad");
  }
  checkEnd(state);
}

export function checkEnd(state) {
  if (state.over) return state.over;
  if (enemies(state).length === 0) state.over = "victory";
  else if (allies(state).length === 0) state.over = "defeat";
  return state.over;
}

// Resolve one attack roll. Returns events for animation + a log line that
// explains a miss in terms of the modifiers that caused it.
export function resolveAttack(state, attacker, target, opts = {}) {
  const preview = attackPreview(state, attacker, target, opts);
  const events = [{ type: "shoot", from: attacker, to: target, kind: opts.kind || "basic" }];
  state.shotsFired++;
  const roll = Math.floor(state.rng() * 100) + 1;
  if (roll <= preview.hit) {
    state.shotsHit++;
    pushLog(state,
      attacker.name + " hits " + target.name + " for " + preview.dmg +
      " (" + roll + " ≤ " + preview.hit + "%).",
      attacker.side === "ally" ? "good" : "bad");
    applyDamage(state, attacker, target, preview.dmg, events, opts.label || attacker.weapon);
    if (opts.onHit && target.alive) opts.onHit(target, events);
    return { hit: true, roll, preview, events };
  }
  const worst = preview.reasons.filter((r) => r.hit < 0).sort((a, b) => a.hit - b.hit)[0];
  pushLog(state,
    attacker.name + " misses " + target.name + " (" + roll + " > " + preview.hit + "%)" +
    (worst ? " — " + worst.label.toLowerCase() + " (" + worst.hit + "%)." : "."),
    attacker.side === "ally" ? "bad" : "good");
  events.push({ type: "miss", unit: target });
  return { hit: false, roll, preview, events };
}

export function moveUnit(state, unit, path) {
  const dest = path[path.length - 1];
  const reachable = reachableTiles(state, unit);
  const node = reachable.get(key(dest.x, dest.y));
  if (!node) return false;
  unit.x = dest.x;
  unit.y = dest.y;
  unit.moveLeft -= node.cost;
  // Relighting a lantern: bonus AP for the whole squad next round.
  const lantern = state.lanterns.find((l) => l.x === dest.x && l.y === dest.y && !l.lit);
  if (lantern && unit.side === "ally") {
    lantern.lit = true;
    state.bonusApNext = 1;
    pushLog(state, unit.name + " relights a lantern! +1 AP for every keeper next round.", "gold");
    return "lantern";
  }
  return true;
}

export function spendAp(state, unit, amount) {
  unit.ap -= amount;
  if (unit.ap <= 0) { unit.ap = 0; unit.acted = true; }
}

// Ability resolution. Returns events, or null if the target is invalid.
export function useAbility(state, unit, ability, targetTile) {
  const events = [];
  const target = unitAt(state, targetTile.x, targetTile.y);
  const finish = () => {
    spendAp(state, unit, ability.ap);
    if (ability.cooldown) unit.cooldowns[ability.id] = ability.cooldown;
    checkEnd(state);
    return events;
  };

  if (ability.id === "bash") {
    if (!target || !canAttack(state, unit, target, 1)) return null;
    const res = resolveAttack(state, unit, target, { dmg: 6, label: "Shield Bash" });
    events.push(...res.events);
    if (res.hit && target.alive) {
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const nx = target.x + dx, ny = target.y + dy;
      if (inBounds(nx, ny) && !terrainAt(state, nx, ny).blocks && !unitAt(state, nx, ny)) {
        target.x = nx; target.y = ny;
        events.push({ type: "push", unit: target });
        if (state.grid[ny][nx] === "~") {
          target.soaked = 2;
          pushLog(state, target.name + " is shoved into the flood — soaked!", "good");
          applyDamage(state, unit, target, 4, events, "Flood");
        } else {
          pushLog(state, target.name + " is shoved back a tile.", "good");
        }
      }
    }
    return finish();
  }
  if (ability.id === "aegis") {
    if (!target || target.side !== "ally" || dist(unit, target) > ability.range) return null;
    target.shield = Math.max(target.shield, 10);
    events.push({ type: "buff", unit: target, label: "+10 shield" });
    pushLog(state, unit.name + " wraps " + target.name + " in lantern light (+10 shield).", "good");
    return finish();
  }
  if (ability.id === "pierce") {
    if (!target || target.side !== "enemy") return null;
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    if (dx !== 0 && dy !== 0) {
      pushLog(state, "Piercing Shot needs a straight row or column.", "bad");
      return null;
    }
    let x = unit.x + dx, y = unit.y + dy, steps = 0;
    while (inBounds(x, y) && steps < ability.range) {
      if (terrainAt(state, x, y).blocks) break;
      const victim = unitAt(state, x, y);
      if (victim && victim.side === "enemy") {
        const res = resolveAttack(state, unit, victim,
          { dmg: 10, ignoreCover: true, kind: "pierce", label: "Piercing Shot" });
        events.push(...res.events);
      }
      x += dx; y += dy; steps++;
    }
    return finish();
  }
  if (ability.id === "volley" || ability.id === "surge") {
    if (dist(unit, targetTile) > ability.range) return null;
    const dmg = ability.id === "volley" ? 5 : 7;
    let hitAny = false;
    for (let y = targetTile.y - 1; y <= targetTile.y + 1; y++) {
      for (let x = targetTile.x - 1; x <= targetTile.x + 1; x++) {
        if (!inBounds(x, y)) continue;
        const victim = unitAt(state, x, y);
        if (!victim || victim.side !== "enemy") continue;
        if (ability.id === "surge" && !"~r".includes(state.grid[y][x])) continue;
        hitAny = true;
        if (ability.id === "surge") victim.soaked = 2;
        applyDamage(state, unit, victim, dmg, events,
          ability.id === "volley" ? "Rain of Arrows" : "Flood Surge");
      }
    }
    events.push({ type: "aoe", x: targetTile.x, y: targetTile.y, kind: ability.id });
    pushLog(state, unit.name + " unleashes " + ability.name + (hitAny ? "!" : " — no raider caught."), "gold");
    return finish();
  }
  if (ability.id === "mark") {
    if (!target || target.side !== "enemy" || dist(unit, target) > ability.range) return null;
    if (!hasLineOfSight(state, unit, target)) return null;
    target.marked = 2;
    events.push({ type: "buff", unit: target, label: "MARKED" });
    pushLog(state, unit.name + " marks " + target.name + " — allies +20% hit, +3 damage.", "gold");
    return finish();
  }
  if (ability.id === "dash") {
    unit.moveLeft += 4;
    unit.dodging = 2;
    events.push({ type: "buff", unit, label: "+4 move, dodging" });
    pushLog(state, unit.name + " reed-dashes (+4 movement, harder to hit).", "good");
    return finish();
  }
  if (ability.id === "chain") {
    if (!target || !canAttack(state, unit, target, ability.range)) return null;
    const struck = new Set();
    let current = target, amount = 8;
    while (current && amount > 0) {
      struck.add(current.id);
      const wet = current.soaked > 0 || state.grid[current.y][current.x] === "~";
      const total = amount + (wet ? 3 : 0);
      if (wet) pushLog(state, "Lightning loves a wet target: " + current.name + " takes +3.", "gold");
      events.push({ type: "shoot", from: unit, to: current, kind: "chain" });
      applyDamage(state, unit, current, total, events, "Chain Lightning");
      const next = enemies(state)
        .filter((e) => !struck.has(e.id) && dist(e, current) <= 2)
        .sort((a, b) => dist(a, current) - dist(b, current))[0];
      current = next || null;
      amount -= 2;
    }
    return finish();
  }
  if (ability.id === "mend") {
    if (!target || target.side !== "ally" || dist(unit, target) > ability.range) return null;
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    target.soaked = 0;
    events.push({ type: "heal", unit: target, amount: healed });
    pushLog(state, unit.name + " mends " + target.name + " for " + healed + " HP.", "good");
    return finish();
  }
  if (ability.id === "flare") {
    if (!target || !canAttack(state, unit, target, ability.range)) return null;
    const res = resolveAttack(state, unit, target, {
      dmg: 6, kind: "flare", label: "Lantern Flare",
      onHit: (t, ev) => {
        t.blinded = 2;
        ev.push({ type: "buff", unit: t, label: "BLINDED" });
        pushLog(state, t.name + " is blinded (−35% to hit).", "gold");
      },
    });
    events.push(...res.events);
    return finish();
  }
  return null;
}

export function tickStatuses(state, side) {
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    for (const field of ["marked", "soaked", "blinded", "hexed", "dodging"]) {
      if (u[field] > 0) u[field]--;
    }
  }
}

export function endAllyTurn(state) {
  tickStatuses(state, "enemy");
  startSideTurn(state, "enemy");
  pushLog(state, "The Duskbound move…", "bad");
}

export function endEnemyTurn(state) {
  tickStatuses(state, "ally");
  state.round++;
  startSideTurn(state, "ally");
  pushLog(state, "Round " + state.round + " — your move.", "gold");
}
