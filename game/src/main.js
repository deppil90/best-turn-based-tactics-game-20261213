// Lanternfall Tactics — UI, input, animation and screenshot setups.
// Rules live in engine.js, enemy brains in ai.js, drawing in render.js.

import { BATTLES, COLS, ROWS, TERRAIN } from "./data.js";
import {
  allies, attackPreview, attackTiles, canAttack, dist, endAllyTurn,
  endEnemyTurn, enemies, hasLineOfSight, key, moveUnit, newBattle, pathTo,
  pushLog, reachableTiles, resolveAttack, spendAp, terrainAt, turnOrder,
  unitAt, useAbility,
} from "./engine.js";
import { activateFoe, foeActivationOrder } from "./ai.js";
import { BOARD_H, BOARD_W, TILE, drawBoard } from "./render.js";
import { setSoundEnabled, sfx, soundEnabled } from "./audio.js";

const $ = (id) => document.getElementById(id);
const canvas = $("board");
const ctx = canvas.getContext("2d");
canvas.width = BOARD_W;
canvas.height = BOARD_H;

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
const seed = Number(params.get("seed") || 20261213);

let state = newBattle(0, seed);
let selected = null;          // selected keeper (or inspected foe)
let mode = "basic";           // basic | ability id being targeted
let hover = null;             // {x,y} under mouse
let cursor = { x: 1, y: 4 };  // keyboard cursor
let busy = false;             // animating enemy turn / attacks
let undoSnapshot = null;
const view = {
  moveTiles: null, attackTiles: null, aoeTiles: null, path: null,
  cursor: null, hover: null, selected: null, target: null,
  positions: new Map(), projectiles: [], floaters: [], flashes: [],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function currentAbility() {
  if (!selected || mode === "basic") return null;
  return selected.abilities.find((a) => a.id === mode) || null;
}

function refreshOverlays() {
  view.selected = selected;
  view.cursor = cursor;
  view.hover = hover;
  view.moveTiles = null;
  view.attackTiles = null;
  view.aoeTiles = null;
  view.path = null;
  view.target = null;
  if (!selected || !selected.alive || state.over || busy) return;
  if (selected.side !== "ally" || state.phase !== "ally") return;
  const ability = currentAbility();
  if (ability && (ability.kind === "tile")) {
    view.attackTiles = attackTiles(state, selected, ability.range);
    if (hover && dist(selected, hover) <= ability.range) {
      view.aoeTiles = [];
      for (let y = hover.y - 1; y <= hover.y + 1; y++) {
        for (let x = hover.x - 1; x <= hover.x + 1; x++) {
          if (x >= 0 && y >= 0 && x < COLS && y < ROWS) view.aoeTiles.push({ x, y });
        }
      }
    }
    return;
  }
  if (ability) {
    view.attackTiles = attackTiles(state, selected, ability.range);
    return;
  }
  if (selected.moveLeft > 0) view.moveTiles = reachableTiles(state, selected);
  if (selected.ap > 0) view.attackTiles = attackTiles(state, selected);
  const focus = hover || cursor;
  if (focus && view.moveTiles && view.moveTiles.has(key(focus.x, focus.y)) &&
      !(focus.x === selected.x && focus.y === selected.y)) {
    view.path = pathTo(view.moveTiles, focus.x, focus.y);
  }
  if (focus) {
    const u = unitAt(state, focus.x, focus.y);
    if (u && u.side === "enemy") view.target = u;
  }
}

function statCell(label, value) {
  return "<div><dt>" + label + "</dt><dd>" + value + "</dd></div>";
}

function renderHud() {
  $("mission-line").textContent = state.spec.mission;
  $("objective-text").textContent = state.spec.objective;
  $("round-label").textContent = "Round " + state.round;
  const phase = $("phase-label");
  phase.textContent = state.over
    ? (state.over === "victory" ? "Victory" : "Defeat")
    : state.phase === "ally" ? "Your move" : "Duskbound move";
  phase.className = state.phase === "enemy" && !state.over ? "enemy" : "";
  $("lantern-status").textContent =
    state.lanterns.map((l) => (l.lit ? "🏮" : "○")).join(" ") +
    "  " + state.lanterns.filter((l) => l.lit).length + "/" + state.lanterns.length + " lit";

  // Turn-order rail, fastest first; acted units dim.
  const rail = $("turn-rail");
  rail.innerHTML = "";
  const order = turnOrder(state);
  const nowId = state.phase === "ally"
    ? (selected && selected.side === "ally" ? selected.id : null)
    : (order.find((u) => u.side === "enemy" && !u.acted) || {}).id;
  for (const u of order.slice(0, 8)) {
    const li = document.createElement("li");
    li.className = u.side + (u.id === nowId ? " now" : "") +
      (u.acted || (u.side === "ally" && u.ap <= 0) ? " done" : "");
    li.innerHTML = '<span class="dot">' + u.glyph + "</span>" + u.name +
      " ·" + u.speed;
    li.title = u.name + " the " + u.title + " — speed " + u.speed;
    rail.appendChild(li);
  }

  const u = selected;
  if (u) {
    $("unit-name").textContent = u.name + " · " + u.title;
    const pill = $("unit-class");
    pill.textContent = u.side === "ally" ? "Keeper" : "Duskbound";
    pill.className = "pill" + (u.side === "enemy" ? " enemy" : "");
    const frac = Math.max(0, u.hp / u.maxHp);
    $("hp-fill").style.width = frac * 100 + "%";
    $("hp-fill").className = frac <= 0.3 ? "low" : "";
    $("hp-text").textContent = u.hp + " / " + u.maxHp + (u.shield ? " ⛨" + u.shield : "");
    $("unit-stats").innerHTML =
      statCell("Move", u.moveLeft + "/" + u.move) +
      statCell("Range", u.range) +
      statCell("Damage", u.dmg) +
      statCell("Hit", u.hit + "%");
    const terrain = terrainAt(state, u.x, u.y);
    const statuses = [
      u.marked ? "MARKED" : "", u.soaked ? "SOAKED" : "",
      u.blinded ? "BLINDED" : "", u.hexed ? "HEXED" : "",
      u.dodging ? "DODGING" : "",
    ].filter(Boolean).join(" · ");
    $("unit-desc").textContent =
      u.desc + " Weapon: " + u.weapon + ". Standing on " + terrain.name +
      " — " + terrain.blurb + (statuses ? " [" + statuses + "]" : "");
    $("ap-label").textContent = u.side === "ally"
      ? "· " + u.ap + " AP · " + u.moveLeft + " move" : "";
  }

  renderActions();
  renderPreview();
  const logEl = $("log");
  logEl.innerHTML = "";
  for (const entry of state.log.slice(0, 5)) {
    const li = document.createElement("li");
    li.className = entry.tone;
    li.textContent = entry.text;
    logEl.appendChild(li);
  }
  $("end-turn").disabled = busy || !!state.over || state.phase !== "ally";
  $("undo").disabled = !undoSnapshot || busy;
  refreshOverlays();
}

function abilityReady(unit, ability) {
  return unit.ap >= ability.ap && !(unit.cooldowns[ability.id] > 0);
}

function renderActions() {
  const box = $("action-buttons");
  box.innerHTML = "";
  const u = selected;
  if (!u || u.side !== "ally" || state.phase !== "ally" || state.over) {
    box.innerHTML = '<button type="button" disabled>Select a keeper to act</button>';
    return;
  }
  const basic = document.createElement("button");
  basic.type = "button";
  basic.className = mode === "basic" ? "active" : "";
  basic.disabled = busy || u.ap < 1;
  basic.innerHTML = "⚔ Attack — " + u.weapon + " (1 AP)" +
    "<small>" + u.dmg + " damage · range " + u.range + " · " + u.hit +
    "% base. Click a red-ringed raider; preview shows every modifier.</small>";
  basic.onclick = () => { mode = "basic"; sfx.select(); renderHud(); };
  box.appendChild(basic);
  for (const ability of u.abilities) {
    const btn = document.createElement("button");
    btn.type = "button";
    const cd = u.cooldowns[ability.id] || 0;
    btn.className = mode === ability.id ? "active" : "";
    btn.disabled = busy || !abilityReady(u, ability);
    btn.innerHTML = "✦ " + ability.name + " (" + ability.ap + " AP)" +
      (cd ? " · cooldown " + cd : "") + " <kbd>" + ability.key + "</kbd>" +
      "<small>" + ability.text + "</small>";
    btn.onclick = () => chooseAbility(ability);
    box.appendChild(btn);
  }
  const wait = document.createElement("button");
  wait.type = "button";
  wait.disabled = busy || u.ap <= 0;
  wait.innerHTML = "◷ Wait<small>End " + u.name + "'s activation, keeping position and cover.</small>";
  wait.onclick = () => {
    u.ap = 0; u.acted = true; undoSnapshot = null;
    pushLog(state, u.name + " holds position.", "");
    afterAllyAction();
  };
  box.appendChild(wait);
}

function chooseAbility(ability) {
  if (!selected || busy) return;
  if (ability.kind === "self") {
    runAbility(ability, { x: selected.x, y: selected.y });
    return;
  }
  mode = mode === ability.id ? "basic" : ability.id;
  sfx.select();
  renderHud();
}

function previewFor(attacker, target) {
  const ability = currentAbility();
  if (ability && ability.id === "bash") return attackPreview(state, attacker, target, { dmg: 6 });
  if (ability && ability.id === "flare") return attackPreview(state, attacker, target, { dmg: 6 });
  if (ability && ability.id === "pierce") {
    return attackPreview(state, attacker, target, { dmg: 10, ignoreCover: true });
  }
  return attackPreview(state, attacker, target);
}

function renderPreview() {
  const body = $("preview-body");
  const focus = hover || cursor;
  const target = focus ? unitAt(state, focus.x, focus.y) : view.target;
  const ability = currentAbility();
  if (selected && ability && ability.kind === "tile" && focus) {
    const caught = enemies(state).filter(
      (e) => Math.abs(e.x - focus.x) <= 1 && Math.abs(e.y - focus.y) <= 1 &&
        (ability.id !== "surge" || "~r".includes(state.grid[e.y][e.x])));
    body.innerHTML = "<div class='big'><span class='dmg'>" +
      (ability.id === "volley" ? 5 : 7) + " dmg</span>" +
      "<span class='hit'>3×3 area</span></div>" + ability.name + " at (" +
      (focus.x + 1) + "," + (focus.y + 1) + ") catches " +
      (caught.length ? caught.map((e) => e.name).join(", ") : "no raider") +
      ". Click to unleash.";
    return;
  }
  if (!selected || selected.side !== "ally" || !target || target.side !== "enemy") {
    if (focus && TERRAIN[state.grid[focus.y][focus.x]]) {
      const t = terrainAt(state, focus.x, focus.y);
      body.innerHTML = "<b>" + t.name + "</b> — " + t.blurb +
        "<br>Hover a raider for the full shot preview.";
      return;
    }
    body.textContent = "Hover or target an enemy to see damage, hit chance, and exactly why.";
    return;
  }
  const p = previewFor(selected, target);
  const inRange = canAttack(state, selected, target,
    ability ? ability.range : selected.range);
  const rows = p.reasons.map((r) =>
    "<li>" + r.label + ": " + (r.hit >= 0 ? "+" : "") + r.hit + "%" +
    (r.dmg ? ", +" + r.dmg + " dmg" : "") + "</li>").join("");
  body.innerHTML =
    "<div class='big'><span class='dmg'>" + p.dmg + " dmg</span>" +
    "<span class='hit" + (p.hit < 55 ? " bad" : "") + "'>" + p.hit + "% to hit</span></div>" +
    selected.name + " → " + target.name + " (" + target.hp + " HP)" +
    (p.lethal ? " · <span class='kill'>LETHAL</span>" : "") +
    (inRange ? "" : " · <b>out of range / no line of sight</b>") +
    "<ul>" + rows + "</ul>Expected damage: " + p.expected + ".";
}

async function playEvents(events) {
  for (const ev of events) {
    if (ev.type === "shoot") {
      view.projectiles.push({
        from: { x: ev.from.x, y: ev.from.y }, to: { x: ev.to.x, y: ev.to.y },
        kind: ev.kind, t: 0,
      });
      if (ev.kind === "chain" || ev.kind === "flare") sfx.zap();
      else if (ev.kind === "melee") sfx.melee();
      else sfx.shoot();
      await sleep(shotMode ? 0 : 300);
    } else if (ev.type === "damage") {
      view.floaters.push({
        x: ev.unit.x, y: ev.unit.y, text: "-" + ev.amount,
        color: ev.unit.side === "enemy" ? "#ffd76e" : "#ff8a7a", t: 0,
      });
      sfx.hit();
      await sleep(shotMode ? 0 : 240);
    } else if (ev.type === "miss") {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, text: "MISS", color: "#cfe3ef", t: 0 });
      sfx.miss();
      await sleep(shotMode ? 0 : 240);
    } else if (ev.type === "heal") {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, text: "+" + ev.amount, color: "#7ee787", t: 0 });
      sfx.heal();
      await sleep(shotMode ? 0 : 260);
    } else if (ev.type === "buff") {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, text: ev.label, color: "#9fdcff", t: 0 });
      sfx.buff();
      await sleep(shotMode ? 0 : 220);
    } else if (ev.type === "shield") {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, text: "⛨-" + ev.amount, color: "#9fdcff", t: 0 });
      await sleep(shotMode ? 0 : 160);
    } else if (ev.type === "aoe") {
      view.flashes.push({ x: ev.x, y: ev.y, kind: ev.kind, t: 0 });
      sfx.zap();
      await sleep(shotMode ? 0 : 340);
    } else if (ev.type === "death") {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, text: "FALLEN", color: "#ffffff", t: 0 });
      sfx.death();
      await sleep(shotMode ? 0 : 320);
    } else if (ev.type === "push") {
      await sleep(shotMode ? 0 : 180);
    }
    renderHud();
  }
}

async function animateMove(unit, path) {
  if (shotMode) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      view.positions.set(unit.id, {
        x: from.x + (to.x - from.x) * (s / steps),
        y: from.y + (to.y - from.y) * (s / steps),
      });
      await sleep(26);
    }
  }
  view.positions.delete(unit.id);
}

function selectUnit(unit) {
  selected = unit;
  mode = "basic";
  if (unit) cursor = { x: unit.x, y: unit.y };
  sfx.select();
  renderHud();
}

function afterAllyAction() {
  mode = "basic";
  if (state.over) { showEndBanner(); renderHud(); return; }
  if (selected && (!selected.alive || selected.ap <= 0)) {
    const next = allies(state).find((u) => u.ap > 0);
    if (next) selected = next;
  }
  renderHud();
}

async function doMove(unit, tile) {
  const reachable = reachableTiles(state, unit);
  const path = pathTo(reachable, tile.x, tile.y);
  if (!path || path.length < 2) return;
  undoSnapshot = {
    unitId: unit.id, x: unit.x, y: unit.y, moveLeft: unit.moveLeft,
    lanterns: state.lanterns.map((l) => l.lit), bonus: state.bonusApNext,
  };
  const result = moveUnit(state, unit, path);
  busy = true;
  renderHud();
  await animateMove(unit, path);
  busy = false;
  if (result === "lantern") {
    sfx.lantern();
    view.floaters.push({ x: unit.x, y: unit.y, text: "LANTERN LIT +1 AP", color: "#ffc857", t: 0 });
  }
  cursor = { x: unit.x, y: unit.y };
  renderHud();
}

async function doBasicAttack(attacker, target) {
  if (attacker.ap < 1 || !canAttack(state, attacker, target)) return;
  undoSnapshot = null;
  busy = true;
  const res = resolveAttack(state, attacker, target,
    { kind: attacker.range > 1 ? "shot" : "melee" });
  spendAp(state, attacker, 1);
  renderHud();
  await playEvents(res.events);
  busy = false;
  afterAllyAction();
}

async function runAbility(ability, tile) {
  const unit = selected;
  if (!unit || !abilityReady(unit, ability)) return;
  const events = useAbility(state, unit, ability, tile);
  if (!events) { renderHud(); return; }
  undoSnapshot = null;
  busy = true;
  renderHud();
  await playEvents(events);
  busy = false;
  afterAllyAction();
}

async function clickTile(tile) {
  if (busy || state.over || state.phase !== "ally") return;
  cursor = { ...tile };
  const clicked = unitAt(state, tile.x, tile.y);
  const ability = currentAbility();
  if (selected && selected.side === "ally" && ability) {
    if (ability.kind === "tile") { await runAbility(ability, tile); return; }
    if (clicked && ((ability.kind === "enemy" && clicked.side === "enemy") ||
                    (ability.kind === "ally" && clicked.side === "ally"))) {
      await runAbility(ability, tile);
      return;
    }
    mode = "basic";
    renderHud();
    return;
  }
  if (clicked && clicked.side === "ally") { selectUnit(clicked); return; }
  if (selected && selected.side === "ally" && clicked && clicked.side === "enemy" &&
      canAttack(state, selected, clicked) && selected.ap > 0) {
    await doBasicAttack(selected, clicked);
    return;
  }
  if (clicked && clicked.side === "enemy") { selectUnit(clicked); return; }
  if (selected && selected.side === "ally" && selected.moveLeft > 0) {
    const reachable = reachableTiles(state, selected);
    if (reachable.has(key(tile.x, tile.y))) { await doMove(selected, tile); return; }
  }
  renderHud();
}

async function endTurn() {
  if (busy || state.over || state.phase !== "ally") return;
  undoSnapshot = null;
  mode = "basic";
  busy = true;
  endAllyTurn(state);
  renderHud();
  await sleep(shotMode ? 0 : 520);
  for (const foe of foeActivationOrder(state)) {
    if (state.over) break;
    selected = foe;
    renderHud();
    const steps = activateFoe(state, foe);
    for (const step of steps) {
      if (step.kind === "move") await animateMove(step.unit, step.path);
      else await playEvents(step.events);
      renderHud();
    }
    await sleep(shotMode ? 0 : 200);
  }
  busy = false;
  if (state.over) { showEndBanner(); renderHud(); return; }
  endEnemyTurn(state);
  sfx.turn();
  selected = allies(state).find((u) => u.ap > 0) || allies(state)[0] || null;
  if (selected) cursor = { x: selected.x, y: selected.y };
  renderHud();
}

function showEndBanner() {
  const banner = $("banner");
  const victory = state.over === "victory";
  if (victory) sfx.victory(); else sfx.defeat();
  const lit = state.lanterns.filter((l) => l.lit).length;
  const accuracy = state.shotsFired
    ? Math.round((state.shotsHit / state.shotsFired) * 100) : 100;
  const last = state.battleIndex >= BATTLES.length - 1;
  banner.innerHTML =
    '<div class="banner-inner"><h2>' +
    (victory ? (last ? "🏮 The causeway burns bright" : "🏮 Victory") : "The lanterns go dark") +
    "</h2><p>" +
    (victory
      ? state.spec.name + " won in " + state.round + " rounds · " + lit + "/" +
        state.lanterns.length + " lanterns relit · " + allies(state).length +
        " keepers standing · " + accuracy + "% shots hit."
      : "Every keeper has fallen on " + state.spec.name +
        ". Reeds are cover, lanterns are high ground, marks make shots land.") +
    '</p><button type="button" id="banner-next">' +
    (victory ? (last ? "Play again from Battle 1" : "Next battle →") : "Retry battle") +
    "</button></div>";
  banner.hidden = false;
  $("banner-next").onclick = () => {
    banner.hidden = true;
    startBattle(victory ? (last ? 0 : state.battleIndex + 1) : state.battleIndex);
  };
}

function startBattle(index) {
  state = newBattle(index, seed + index * 7919);
  selected = allies(state)[0] || null;
  mode = "basic";
  hover = null;
  undoSnapshot = null;
  view.projectiles = [];
  view.floaters = [];
  view.flashes = [];
  view.positions.clear();
  if (selected) cursor = { x: selected.x, y: selected.y };
  $("banner").hidden = true;
  renderHud();
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * COLS);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * ROWS);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

canvas.addEventListener("mousemove", (event) => {
  hover = tileFromEvent(event);
  renderHud();
});
canvas.addEventListener("mouseleave", () => { hover = null; renderHud(); });
canvas.addEventListener("click", (event) => {
  const tile = tileFromEvent(event);
  if (tile) clickTile(tile);
});

document.addEventListener("keydown", (event) => {
  if (busy) return;
  const k = event.key;
  if (k === "Tab") {
    event.preventDefault();
    const ready = allies(state).filter((u) => u.ap > 0);
    const pool = ready.length ? ready : allies(state);
    if (!pool.length) return;
    const idx = pool.findIndex((u) => selected && u.id === selected.id);
    selectUnit(pool[(idx + 1) % pool.length]);
  } else if (k.startsWith("Arrow")) {
    event.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    cursor = {
      x: Math.max(0, Math.min(COLS - 1, cursor.x + d[0])),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + d[1])),
    };
    hover = null;
    renderHud();
  } else if (k === "Enter") {
    clickTile({ ...cursor });
  } else if (k === " " || k === "Spacebar") {
    event.preventDefault();
    endTurn();
  } else if (k === "Escape") {
    mode = "basic";
    renderHud();
  } else if (["1", "2"].includes(k) && selected && selected.side === "ally") {
    const ability = selected.abilities[Number(k) - 1];
    if (ability && abilityReady(selected, ability)) chooseAbility(ability);
  }
});

$("end-turn").onclick = endTurn;
$("restart").onclick = () => startBattle(state.battleIndex);
$("sound").onclick = () => {
  const on = setSoundEnabled(!soundEnabled());
  $("sound").textContent = on ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(on));
};
$("undo").onclick = () => {
  if (!undoSnapshot || busy) return;
  const unit = state.units.find((u) => u.id === undoSnapshot.unitId);
  if (unit) {
    unit.x = undoSnapshot.x;
    unit.y = undoSnapshot.y;
    unit.moveLeft = undoSnapshot.moveLeft;
    state.lanterns.forEach((l, i) => { l.lit = undoSnapshot.lanterns[i]; });
    state.bonusApNext = undoSnapshot.bonus;
    selected = unit;
    cursor = { x: unit.x, y: unit.y };
  }
  undoSnapshot = null;
  renderHud();
};

// --- Screenshot setups: real mid-battle states, arranged deterministically
// so each shot shows a different pillar of the game at a glance. ---
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  if (hp != null) unit.hp = hp;
}
function byKind(kind) {
  return state.units.find((u) => u.kind === kind);
}

function setupShot(name) {
  if (name === "cover" || name === "play") {
    // Round 2: archer on a lit lantern, brute marked, full preview open.
    state = newBattle(0, seed);
    state.round = 2;
    state.lanterns[0].lit = true;
    place(byKind("warden"), 4, 4, 24);
    place(byKind("archer"), 3, 1, 20);
    place(byKind("scout"), 5, 5, 17);
    place(byKind("spark"), 3, 5, 19);
    place(byKind("mender"), 2, 4, 21);
    const foes = enemies(state);
    place(foes[0], 7, 3, 13);           // raider
    place(foes[1], 8, 5, 20);           // raider
    place(foes[2], 9, 2, 17);           // slinger
    place(foes[3], 5, 2, 26);           // brute, marked, in archer range
    place(foes[4], 10, 6, 11);          // slinger
    place(foes[5], 8, 4, 20);           // raider
    foes[3].marked = 2;
    byKind("warden").shield = 10;
    selected = byKind("archer");
    hover = { x: 5, y: 2 };
    cursor = { x: 5, y: 2 };
    state.log = [
      { text: "Pell marks Brute — allies +20% hit, +3 damage.", tone: "gold" },
      { text: "Tamsin relights a lantern! +1 AP for every keeper next round.", tone: "gold" },
      { text: "Raider misses Bryn (71 > 57%) — target in reeds (cover) (−25%).", tone: "good" },
      { text: "Bryn hits Raider for 11 (34 ≤ 90%).", tone: "good" },
      { text: "Round 2 — your move.", tone: "gold" },
    ];
  } else if (name === "move") {
    // Scout mid-plan: blue movement field, dotted path into the reeds.
    state = newBattle(1, seed + 7919);
    state.round = 1;
    place(byKind("scout"), 5, 6, 22);
    selected = byKind("scout");
    hover = { x: 5, y: 3 };
    cursor = { x: 5, y: 3 };
    state.log = [
      { text: "Battle 2 · Reedmarket Ambush — your move.", tone: "gold" },
      { text: "Reeds give −25% to be hit. Hexers curse from cover.", tone: "" },
      { text: "Pell can reach the reed bed this turn (blue tiles).", tone: "good" },
    ];
  } else if (name === "ability") {
    // Sparkcaller about to chain through a soaked, clustered guard.
    state = newBattle(2, seed + 15838);
    state.round = 3;
    state.lanterns[1].lit = true;
    place(byKind("warden"), 6, 4, 18);
    place(byKind("archer"), 4, 3, 14);
    place(byKind("scout"), 7, 6, 22);
    place(byKind("spark"), 6, 5, 16);
    place(byKind("mender"), 5, 5, 21);
    const foes = enemies(state);
    place(foes[0], 9, 4, 31);           // Captain Vess
    place(foes[1], 8, 3, 20);           // brute
    place(foes[2], 8, 5, 27);           // brute
    place(foes[3], 10, 2, 18);          // hexer
    place(foes[4], 10, 6, 9);           // slinger
    place(foes[5], 8, 4, 12);           // raider, soaked cluster
    place(foes[6], 9, 6, 20);           // raider
    foes[5].soaked = 2;
    foes[5].marked = 1;
    foes[0].marked = 2;
    selected = byKind("spark");
    mode = "chain";
    hover = { x: 8, y: 4 };
    cursor = { x: 8, y: 4 };
    view.projectiles.push({
      from: { x: 6, y: 5 }, to: { x: 8, y: 4 }, kind: "chain", t: 0.5,
    });
    view.floaters.push({ x: 8, y: 4, text: "-11 WET!", color: "#aee6ff", t: 0.15 });
    state.log = [
      { text: "Bryn shoves Raider into the flood — soaked!", tone: "good" },
      { text: "Lightning loves a wet target: Raider takes +3.", tone: "gold" },
      { text: "Pell marks Vess — allies +20% hit, +3 damage.", tone: "gold" },
      { text: "Round 3 — your move. Chain Lightning is ready.", tone: "gold" },
    ];
  } else if (name === "end" || name === "victory") {
    state = newBattle(2, seed + 15838);
    state.round = 6;
    state.lanterns.forEach((l) => { l.lit = true; });
    place(byKind("warden"), 8, 4, 15);
    place(byKind("archer"), 7, 3, 14);
    place(byKind("scout"), 9, 5, 19);
    place(byKind("spark"), 8, 5, 16);
    place(byKind("mender"), 7, 4, 21);
    for (const foe of enemies(state)) { foe.hp = 0; foe.alive = false; }
    state.kills = 7;
    state.shotsFired = 19;
    state.shotsHit = 16;
    state.over = "victory";
    selected = byKind("warden");
    cursor = { x: 8, y: 4 };
    state.log = [
      { text: "Vess the Captain Vess falls!", tone: "good" },
      { text: "Every lantern on the causeway burns again.", tone: "gold" },
    ];
    renderHud();
    showEndBanner();
    return;
  }
  renderHud();
}

if (shotMode) setupShot(shotMode);
else startBattle(0);

// Render loop: floaters/projectiles advance; in shot mode time is frozen
// so screenshots are pixel-stable.
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  if (!shotMode) {
    for (const p of view.projectiles) p.t += dt / 300;
    view.projectiles = view.projectiles.filter((p) => p.t < 1.15);
    for (const f of view.floaters) f.t += dt / 1250;
    view.floaters = view.floaters.filter((f) => f.t < 1);
    for (const f of view.flashes) f.t += dt / 650;
    view.flashes = view.flashes.filter((f) => f.t < 1);
  }
  drawBoard(ctx, state, view, shotMode ? 4200 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { hasLineOfSight, pushLog };
