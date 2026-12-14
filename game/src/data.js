// Lanternfall Tactics — classes, terrain and the three causeway battles.
// Everything here is original: names, units, maps and flavour.

export const COLS = 12;
export const ROWS = 9;

// Terrain codes used by the map strings below.
//   . stone causeway    ~ shallow water (slow)   r reeds (cover)
//   L lantern platform  # broken rock (blocks)   = wooden bridge
export const TERRAIN = {
  ".": { name: "Causeway stone", moveCost: 1, cover: 0, high: false, blocks: false, blurb: "Open stone. No cover." },
  "=": { name: "Wooden bridge", moveCost: 1, cover: 0, high: false, blocks: false, blurb: "Planks over the flood. No cover." },
  "~": { name: "Shallow water", moveCost: 2, cover: 0, high: false, blocks: false, blurb: "Wading costs 2 movement." },
  "r": { name: "Reed bed", moveCost: 1, cover: 25, high: false, blocks: false, blurb: "Cover: attackers suffer −25% to hit." },
  "L": { name: "Lantern platform", moveCost: 1, cover: 0, high: true, blocks: false, blurb: "High ground: +15% to hit, +1 damage. Stand here to relight it." },
  "#": { name: "Broken rock", moveCost: 99, cover: 0, high: false, blocks: true, blurb: "Blocks movement and line of sight." },
};

// Five keeper classes. Each has a basic attack plus two abilities that
// combine: mark + pierce, push into water, chain off a marked target…
export const CLASSES = {
  warden: {
    title: "Warden", glyph: "W", hp: 34, move: 4, range: 1, dmg: 9, hit: 90, speed: 5,
    weapon: "Lantern maul",
    desc: "Front-line keeper. Shoves raiders into the flood and shields the keeper beside her.",
    abilities: [
      { id: "bash", name: "Shield Bash", key: "1", kind: "enemy", range: 1, ap: 1,
        text: "6 damage and push the target 1 tile. Pushed into water: +4 damage and soaked (−2 move)." },
      { id: "aegis", name: "Lantern Aegis", key: "2", kind: "ally", range: 2, ap: 1,
        text: "An ally gains a 10-point shield until your next turn." },
    ],
  },
  archer: {
    title: "Longbow", glyph: "A", hp: 23, move: 4, range: 5, dmg: 8, hit: 82, speed: 7,
    weapon: "Yew longbow",
    desc: "Long reach, fragile up close. Deadly from a lantern platform, blinded by reeds.",
    abilities: [
      { id: "pierce", name: "Piercing Shot", key: "1", kind: "enemy", range: 6, ap: 1, cooldown: 2,
        text: "10 damage in a straight line — hits every enemy the arrow passes through, ignores reed cover." },
      { id: "volley", name: "Rain of Arrows", key: "2", kind: "tile", range: 5, ap: 2, cooldown: 3,
        text: "5 damage to every enemy in a 3×3 patch. No hit roll — positioning is the defence." },
    ],
  },
  scout: {
    title: "Scout", glyph: "S", hp: 25, move: 6, range: 3, dmg: 6, hit: 88, speed: 9,
    weapon: "Throwing knives",
    desc: "Fastest keeper. Marks targets so every ally hits harder, then slips away.",
    abilities: [
      { id: "mark", name: "Mark Prey", key: "1", kind: "enemy", range: 5, ap: 1,
        text: "Mark an enemy: allies gain +20% to hit and +3 damage against it for 2 rounds." },
      { id: "dash", name: "Reed Dash", key: "2", kind: "self", range: 0, ap: 1, cooldown: 2,
        text: "Gain +4 movement this turn and +20% dodge until your next turn." },
    ],
  },
  spark: {
    title: "Sparkcaller", glyph: "K", hp: 22, move: 4, range: 4, dmg: 7, hit: 84, speed: 6,
    weapon: "Storm lantern",
    desc: "Bottled lightning. Chains through clustered raiders — and through the flood itself.",
    abilities: [
      { id: "chain", name: "Chain Lightning", key: "1", kind: "enemy", range: 4, ap: 1, cooldown: 2,
        text: "8 damage, arcing to up to 2 more enemies within 2 tiles (6, then 4). Wet targets take +3." },
      { id: "surge", name: "Flood Surge", key: "2", kind: "tile", range: 4, ap: 2, cooldown: 3,
        text: "Electrify a 3×3 patch of water/reeds: enemies there take 7 and are soaked." },
    ],
  },
  mender: {
    title: "Mender", glyph: "M", hp: 24, move: 4, range: 3, dmg: 5, hit: 86, speed: 6,
    weapon: "Sling of river stones",
    desc: "Keeps the line alive. Her light also burns the Duskbound where they stand.",
    abilities: [
      { id: "mend", name: "Mend", key: "1", kind: "ally", range: 4, ap: 1,
        text: "Restore 12 HP to an ally and cleanse soak." },
      { id: "flare", name: "Lantern Flare", key: "2", kind: "enemy", range: 4, ap: 1, cooldown: 2,
        text: "6 damage and blind: the target suffers −35% to hit for 1 round." },
    ],
  },
};

// Enemy classes — the Duskbound, who snuff lanterns for a living.
export const FOES = {
  brute: {
    title: "Dusk Brute", glyph: "B", hp: 32, move: 3, range: 1, dmg: 8, hit: 80, speed: 4,
    weapon: "Wrecking hook", desc: "Slow, huge, hits like a falling gate.",
  },
  raider: {
    title: "Dusk Raider", glyph: "R", hp: 20, move: 5, range: 1, dmg: 7, hit: 84, speed: 7,
    weapon: "Short axe", desc: "Fast flankers who hunt your back line.",
  },
  slinger: {
    title: "Mire Slinger", glyph: "G", hp: 17, move: 4, range: 4, dmg: 6, hit: 78, speed: 6,
    weapon: "Mud sling", desc: "Pesters from the reeds; hates high ground.",
  },
  hexer: {
    title: "Gloom Hexer", glyph: "H", hp: 19, move: 4, range: 4, dmg: 7, hit: 82, speed: 6,
    weapon: "Snuffing hex", desc: "Curses keepers: −25% to hit while hexed.",
  },
  captain: {
    title: "Captain Vess", glyph: "V", hp: 40, move: 4, range: 2, dmg: 9, hit: 86, speed: 8,
    weapon: "Grave-lantern spear", desc: "She snuffed the first lantern herself. End this.",
  },
};

// Three battles. Win by defeating every foe; relighting lanterns (end a
// keeper's move on L) grants +1 AP to the whole squad next round.
export const BATTLES = [
  {
    name: "Battle 1 · The Sunken Causeway",
    mission: "Hold the flooded causeway. Relight the three lanterns.",
    objective: "Defeat the Duskbound raiders · relight lanterns for bonus AP",
    map: [
      "~~..rr...~~.",
      "~..L..##.r..",
      "..r...#..rr.",
      ".====..===..",
      "rr..~.L.~.rr",
      "..===..===..",
      ".rr..#...r..",
      "..r.##..L...",
      ".~~...rr..~~",
    ],
    keepers: [
      ["warden", 1, 4], ["archer", 0, 3], ["scout", 1, 5],
      ["spark", 0, 5], ["mender", 0, 4],
    ],
    foes: [
      ["raider", 9, 3], ["raider", 10, 5], ["slinger", 10, 2],
      ["brute", 9, 4], ["slinger", 11, 6], ["raider", 10, 4],
    ],
  },
  {
    name: "Battle 2 · Reedmarket Ambush",
    mission: "The reedmarket stalls hide hexers. Use the cover — or burn it.",
    objective: "Defeat the ambush · reeds give −25% to be hit",
    map: [
      ".rr..~~..rr.",
      "r..L.~~.L..r",
      "..##....##..",
      ".r..rrrr..r.",
      "..=.r..r.=..",
      ".r..rrrr..r.",
      "..##....##..",
      "r..L.~~....r",
      ".rr..~~..rr.",
    ],
    keepers: [
      ["warden", 5, 8], ["archer", 4, 8], ["scout", 6, 8],
      ["spark", 5, 7], ["mender", 6, 7],
    ],
    foes: [
      ["hexer", 2, 2], ["hexer", 9, 2], ["raider", 1, 4], ["raider", 10, 4],
      ["slinger", 5, 1], ["brute", 6, 3], ["raider", 5, 4],
    ],
  },
  {
    name: "Battle 3 · Captain Vess",
    mission: "Vess holds the last lantern. Take it back.",
    objective: "Defeat Captain Vess and her guard",
    map: [
      "~~...L...~~.",
      "~..##...##..",
      "..r.....r...",
      ".===.L.===..",
      "rr...#...rr.",
      "..===.===...",
      ".r..r.r..r..",
      "..##.....##.",
      ".~~..L...~~.",
    ],
    keepers: [
      ["warden", 1, 4], ["archer", 0, 3], ["scout", 1, 6],
      ["spark", 0, 5], ["mender", 0, 4],
    ],
    foes: [
      ["captain", 10, 4], ["brute", 9, 3], ["brute", 9, 5],
      ["hexer", 11, 2], ["slinger", 11, 6], ["raider", 8, 4], ["raider", 10, 6],
    ],
  },
];

export const KEEPER_NAMES = {
  warden: "Bryn", archer: "Tamsin", scout: "Pell", spark: "Odile", mender: "Sister Wren",
};
export const FOE_NAMES = {
  brute: "Brute", raider: "Raider", slinger: "Slinger", hexer: "Hexer", captain: "Vess",
};
