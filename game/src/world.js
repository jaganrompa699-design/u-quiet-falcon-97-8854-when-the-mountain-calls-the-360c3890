// world.js — one job: build the seeded pass of nine connected regions,
// place the one quest and the gear that gates its dangers, and change
// the pass behind the player for the journey home.

import { makeRng } from './rng.js';
import { makeEnemy } from './actors.js';

export const W = 42, H = 22;

export const GEAR = {
  crampons: { glyph: 'C', name: 'Crampons',    region: 1, opens: 'ice ~/*: cross safe, never slide' },
  rope:     { glyph: 'R', name: 'Climbing Rope', region: 2, opens: 'scree ^ high ground: +2 dmg' },
  lantern:  { glyph: 'L', name: 'Storm Lantern', region: 3, opens: 'dark sight; flare [4] stuns' },
  pick:     { glyph: 'P', name: 'Ember Pick',  region: 4, opens: 'cracks ice doors I (shrine!)' },
  cloak:    { glyph: 'K', name: 'Storm Cloak', region: 5, opens: 'thorn/storm: no cuts, warm' },
};

const NAME_POOLS = [
  ['Gate of Pines', 'Pine Gate', 'The First Pines'],
  ['Frozen Ford', 'The Thin-Ice Ford', 'Ford of Teeth'],
  ['Scree Stair', 'The Loose Stair', 'Stair of Stones'],
  ['Raven Roost', 'Roost of Thieves', 'The Black Roost'],
  ['White Saddle', 'Saddle of Wolves', 'The Howling Saddle'],
  ['Hollow Dark', 'The Lightless Hollow', 'Dark Between Peaks'],
  ['Wind Teeth', 'Teeth of the Wind', 'The Thorn Teeth'],
  ['Goat Ledge', 'Ledge of Horns', 'The Charging Ledge'],
  ['Shrine of the Call', 'Shrine of the Mountain', 'The Listening Shrine'],
];

const QUESTS = [
  { type: 'relic', title: 'RECOVER THE SUN RELIC', glyph: '*',
    goal: 'Take the Sun Relic * from the shrine; carry it back to the Gate, Region 1.',
    doneText: 'The Sun Relic is warm in your pack. Now the mountain wants it back.' },
  { type: 'curse', title: 'BREAK THE WINTER CURSE', glyph: '&',
    goal: 'Ring the curse-bell & in the shrine; then return to the Gate, Region 1.',
    doneText: 'The bell cracks the curse like lake ice. The pass answers with a storm.' },
  { type: 'beast', title: 'DRIVE OUT THE BEAST', glyph: 'B',
    goal: 'Drive out the Beast B (shove it into ice/rock); return to the Gate, Region 1.',
    doneText: 'The Beast flees over the ridge, howling. The pass turns against you.' },
];

export const isSolid = (ch) => ch === '#' || ch === 'T' || ch === '%' || ch === 'I';
export const tileAt = (region, x, y) =>
  (x < 0 || y < 0 || x >= W || y >= H) ? '#' : region.grid[y][x];

function reachable(region, sx, sy) {
  const seen = new Set([sx + ',' + sy]), queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (isSolid(region.grid[ny][nx])) continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return seen;
}

function carve(region, x0, y0, x1, y1, rng) {
  let x = x0, y = y0;
  while (x !== x1 || y !== y1) {
    if (region.grid[y][x] === '#' || region.grid[y][x] === 'T') region.grid[y][x] = '.';
    if (x !== x1 && (y === y1 || rng.chance(0.6))) x += Math.sign(x1 - x);
    else y += Math.sign(y1 - y);
  }
  if (region.grid[y][x] === '#' || region.grid[y][x] === 'T') region.grid[y][x] = '.';
}

function scatter(region, rng, ch, n, keepClear) {
  let placed = 0, guard = 0;
  while (placed < n && guard++ < n * 30) {
    const x = rng.range(2, W - 3), y = rng.range(2, H - 3);
    if (region.grid[y][x] !== '.' || keepClear(x, y)) continue;
    region.grid[y][x] = ch; placed++;
  }
}

function buildRegion(idx, rng) {
  const col = idx % 3, row = Math.floor(idx / 3);
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let x = 0; x < W; x++) { grid[0][x] = '#'; grid[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { grid[y][0] = '#'; grid[y][W - 1] = '#'; }
  const exits = {};
  if (row > 0) { grid[0][21] = '+'; exits.N = [21, 0]; }
  if (row < 2) { grid[H - 1][21] = '+'; exits.S = [21, H - 1]; }
  if (col > 0) { grid[11][0] = '+'; exits.W = [0, 11]; }
  if (col < 2) { grid[11][W - 1] = '+'; exits.E = [W - 1, 11]; }
  const region = {
    id: idx, col, row, name: rng.pick(NAME_POOLS[idx]), grid, exits,
    enemies: [], items: [], visited: false, dark: idx === 5,
  };
  const nearExit = (x, y) => Object.values(exits).some(([ex, ey]) => Math.abs(ex - x) + Math.abs(ey - y) < 4);
  // Theme dressing first, then carve honest paths between every exit.
  const themes = [
    [['T', 52], [',', 26], ['#', 10]], [['T', 22], [',', 34], ['*', 12]], [['^', 38], ['#', 24], [',', 16]],
    [['T', 58], [',', 20], ['#', 8]], [['*', 48], [',', 30], ['#', 16], ['T', 10]], [['"', 30], ['#', 30], [',', 14]],
    [['"', 44], ['^', 22], ['#', 16]], [['^', 48], ['#', 24], [',', 12]], [['*', 28], ['#', 20], [',', 22]],
  ][idx];
  for (const [ch, n] of themes) scatter(region, rng, ch, n, nearExit);
  if (idx === 1) { // the frozen ford: a thin-ice river across the whole region
    for (let y = 1; y < H - 1; y++) for (const x of [20, 21, 22]) grid[y][x] = '~';
    grid[11][20] = grid[11][21] = grid[11][22] = '*';
  }
  if (idx === 8) { // the shrine chamber, sealed by an ice door
    for (let y = 1; y < H - 1; y++) grid[y][33] = '#';
    grid[11][33] = 'I';
    for (let y = 8; y <= 14; y++) for (let x = 35; x <= 39; x++) grid[y][x] = '*';
  }
  const anchors = [...Object.values(exits), [21, 11], [6, 11], [35, 11]];
  for (let i = 1; i < anchors.length; i++)
    carve(region, anchors[0][0], anchors[0][1], anchors[i][0], anchors[i][1], rng);
  if (idx === 1) for (let y = 1; y < H - 1; y++) for (const x of [20, 21, 22])
    if (grid[y][x] === '.') grid[y][x] = '~';
  if (idx === 8) { for (let y = 1; y < H - 1; y++) if (y !== 11) grid[y][33] = '#'; grid[11][33] = 'I'; }
  // Carving may nibble the border; restore the mountain wall, keep the passes.
  for (let x = 0; x < W; x++) { grid[0][x] = '#'; grid[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { grid[y][0] = '#'; grid[y][W - 1] = '#'; }
  for (const [ex, ey] of Object.values(exits)) grid[ey][ex] = '+';
  return region;
}

function freeTile(region, rng, minFromExit = 5) {
  const exits = Object.values(region.exits);
  for (let tries = 0; tries < 300; tries++) {
    const x = rng.range(3, W - 4), y = rng.range(3, H - 4);
    if (region.grid[y][x] !== '.' && region.grid[y][x] !== ',') continue;
    if (exits.some(([ex, ey]) => Math.abs(ex - x) + Math.abs(ey - y) < minFromExit)) continue;
    if (region.items.some(i => i.x === x && i.y === y)) continue;
    if (region.enemies.some(e => e.x === x && e.y === y)) continue;
    return [x, y];
  }
  return [6, 6];
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const regions = Array.from({ length: 9 }, (_, i) => buildRegion(i, rng));
  const quest = { ...QUESTS[Math.abs(seed) % 3], done: false };
  // Gear sits one region before the danger it opens.
  for (const [key, g] of Object.entries(GEAR)) {
    const region = regions[g.region];
    const [x, y] = g.region === 1 ? [8, 8] : freeTile(region, rng, 6);
    region.items.push({ kind: 'gear', gear: key, glyph: g.glyph, name: g.name, x, y });
  }
  // Supplies and campfires.
  for (const region of regions) {
    for (let i = 0; i < 2; i++) {
      const [x, y] = freeTile(region, rng);
      region.items.push({ kind: 'stone', glyph: 'o', name: 'throwing stone', x, y });
    }
    const [fx, fy] = freeTile(region, rng);
    region.items.push({ kind: 'food', glyph: 'a', name: 'trail food', x: fx, y: fy });
    if ([0, 3, 6].includes(region.id)) {
      const [cx, cy] = freeTile(region, rng, 7);
      region.grid[cy][cx] = 'f';
    }
  }
  regions[0].grid[11][3] = '+'; // the Gate home, with a clear step in front of it
  regions[0].grid[11][4] = '.'; regions[0].grid[11][5] = '.';
  regions[8].grid[11][32] = '.'; regions[8].grid[11][31] = '.'; // clear step before the ice door
  // Inhabitants, by region character.
  const fauna = [
    ['wolf'], ['wolf', 'raven'], ['goat', 'raven'], ['raven', 'raven', 'bandit'],
    ['wolf', 'wolf', 'goat'], ['wraith', 'wolf'], ['bandit', 'goat', 'raven'],
    ['goat', 'goat', 'wolf'], ['wraith', 'wolf'],
  ];
  for (const region of regions) {
    for (const type of fauna[region.id]) {
      // Region 1's wolf hunts the far pines, never the Gate where you start.
      const [x, y] = region.id === 0 ? [30, 6] : freeTile(region, rng, 8);
      region.enemies.push(makeEnemy(type, x, y));
    }
  }
  // The objective, inside the shrine chamber.
  const shrine = regions[8];
  if (quest.type === 'beast') shrine.enemies.push(makeEnemy('beast', 37, 11));
  else shrine.items.push({ kind: 'objective', glyph: quest.glyph, name: quest.type === 'relic' ? 'Sun Relic' : 'curse-bell', x: 37, y: 11 });
  quest.clue = `True clue: ${quest.type === 'beast' ? 'the Beast lairs' : quest.type === 'relic' ? 'the Sun Relic sleeps' : 'the curse-bell hangs'} ` +
    `in Region 9, ${shrine.name} (SE). Ice door I needs Ember Pick P, Region 5.`;
  return { regions, quest };
}

// The pass changes behind you: storm, avalanche, frozen rivers, new hunters.
export function changePass(state) {
  const rng = makeRng(state.seed ^ 0x5eed);
  state.storm = true;
  state.returning = true;
  for (const region of state.regions) {
    // Avalanche rubble % chokes old paths — but never seals a region shut.
    let placed = 0, guard = 0;
    while (placed < 5 && guard++ < 80) {
      const x = rng.range(3, W - 4), y = rng.range(3, H - 4);
      if (region.grid[y][x] !== '.') continue;
      region.grid[y][x] = '%';
      const seen = reachable(region, 21, 11);
      const ok = Object.values(region.exits).every(([ex, ey]) => seen.has(ex + ',' + ey)) &&
        (region.id !== 0 || seen.has('4,11'));
      if (ok) placed++; else region.grid[y][x] = '.';
    }
    // Rivers freeze hard (a new, slippery crossing); low ice melts thin.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (region.grid[y][x] === '~') region.grid[y][x] = '*';
      else if (region.grid[y][x] === '*' && region.id < 3 && rng.chance(0.5)) region.grid[y][x] = '~';
    }
    // Campfires gutter out; the storm sends hunters into every region.
    if (region.id % 2 === 1)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
        if (region.grid[y][x] === 'f') region.grid[y][x] = 'x';
    const [x, y] = freeTile(region, rng, 9);
    region.enemies.push(makeEnemy(region.id >= 4 ? 'wraith' : 'wolf', x, y));
  }
}
