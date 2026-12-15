// main.js — one job: wire keyboard turns to the world, combat and render.
// One key, one turn: you act, the pass answers. Death ends the run.

import { buildWorld, changePass } from './world.js';
import { makeEnemy } from './actors.js';
import { makeRng } from './rng.js';
import {
  addLog, playerMove, shove, throwStone, brace, flare, eat, interact, enemyTurn,
} from './combat.js';
import { render } from './render.js';

const els = {
  map: document.getElementById('map'),
  legend: document.getElementById('legend'),
  banner: document.getElementById('banner'),
  quest: document.getElementById('quest'),
  stats: document.getElementById('stats'),
  gear: document.getElementById('gear'),
  choice: document.getElementById('choicebody'),
  log: document.getElementById('log'),
  end: document.getElementById('end'),
};

const params = new URLSearchParams(location.search);
let seed = parseInt(params.get('seed') || '8853', 10);
if (!Number.isFinite(seed)) seed = 8853;

function newState(seedValue) {
  const { regions, quest } = buildWorld(seedValue);
  regions[0].visited = true;
  const state = {
    seed: seedValue, regions, quest, rng: makeRng(seedValue ^ 0x9e37),
    turn: 0, kills: 0, regionsSeen: 1, storm: false, returning: false,
    over: null, cause: '', pending: null, flareCd: 0, log: [],
    banner: `THE MOUNTAIN CALLS — ${quest.title}. Nine regions east and south; gear opens the way.`,
    bannerStorm: false,
    player: {
      region: 0, x: 5, y: 11, hp: 20, maxhp: 20, stam: 8, maxstam: 10,
      warmth: 20, stones: 2, food: 1, gear: [], braced: false, hitFlash: 0,
    },
  };
  addLog(state, `Seed ${seedValue}: ${quest.title}. ${quest.goal}`, 'warn');
  addLog(state, quest.clue);
  addLog(state, 'Move with arrows/WASD. Bump a foe to strike; [1] shove, [2] throw, [3] brace. Read their intent first.');
  return state;
}

let state = newState(seed);

// Scripted screenshot states: the game's own engine, posed at the moments
// that matter — an ordinary encounter, a gear gate, the changed return, the end.
function poseShot(name) {
  const p = state.player;
  if (name === 'cover') {
    p.region = 4; p.x = 18; p.y = 11; p.hp = 14; p.stam = 7; p.warmth = 13;
    p.stones = 3; p.food = 2; p.gear = ['crampons', 'rope', 'lantern'];
    state.turn = 47; state.kills = 3; state.regionsSeen = 5;
    const r = state.regions[4]; r.visited = true;
    r.grid[11][20] = '*'; r.grid[11][21] = '*'; r.grid[12][20] = '*'; r.grid[13][15] = 'f';
    for (let y = 6; y <= 10; y++) r.grid[y][18] = '.'; // the goat's charge lane, clear and lit
    r.enemies = [makeEnemy('wolf', 19, 11), makeEnemy('wolf', 16, 9),
      makeEnemy('goat', 18, 5), makeEnemy('raven', 23, 8)];
    r.enemies.forEach(e => { e.awake = true; });
    state.banner = 'ORDINARY ENCOUNTER, REAL CHOICE: shove the wolf onto ice, brace for the pack, or sidestep the goat lane?';
    state.log = [];
    addLog(state, 'g Goat CHARGE lane lit down your column — sidestep!', 'warn');
    addLog(state, 'w Two wolves close in — pack flank = +2 damage.', 'bad');
    addLog(state, 'Ice * east of the wolf: your crampons hold, it will skid.', 'good');
  } else if (name === 'gear') {
    p.region = 6; p.x = 22; p.y = 11; p.hp = 16; p.stam = 8; p.warmth = 11;
    p.stones = 2; p.food = 2; p.gear = ['crampons', 'rope', 'lantern', 'pick'];
    state.turn = 83; state.kills = 5; state.regionsSeen = 7;
    const r = state.regions[6]; r.visited = true;
    for (let y = 3; y <= 19; y++) r.grid[y][24] = '#';
    r.grid[11][24] = 'I';
    for (let y = 8; y <= 14; y++) for (let x = 26; x <= 30; x++) r.grid[y][x] = '*';
    r.items.push({ kind: 'food', glyph: 'a', name: 'trail food', x: 28, y: 11 });
    r.enemies = [makeEnemy('bandit', 17, 7), makeEnemy('wraith', 28, 8)];
    r.enemies.forEach(e => { e.awake = true; });
    state.banner = 'GEAR OPENS THE WAY: the Ember Pick P cracks ice doors I — without it, this pass stays sealed.';
    state.log = [];
    addLog(state, 'Ice door I seals the east pass, as the clue promised.', 'warn');
    addLog(state, 'Ember Pick P from Region 5: bump the door to crack it.', 'good');
    addLog(state, 'b Bandit keeps his distance. W Wraith waits beyond.', 'bad');
  } else if (name === 'return') {
    state.quest.done = true;
    changePass(state);
    p.region = 2; p.x = 19; p.y = 11; p.hp = 11; p.stam = 6; p.warmth = 6;
    p.stones = 1; p.food = 1; p.gear = ['crampons', 'rope', 'lantern', 'pick', 'cloak'];
    state.turn = 131; state.kills = 8; state.regionsSeen = 9;
    const r = state.regions[2]; r.visited = true;
    for (const [x, y] of [[22,10],[23,10],[22,11],[23,11],[22,12]]) r.grid[y][x] = '*';
    r.enemies = [makeEnemy('wraith', 25, 8), makeEnemy('wolf', 15, 14), makeEnemy('goat', 19, 5)];
    r.enemies.forEach(e => { e.awake = true; });
    state.banner = 'THE PASS CHANGED: storm, avalanche % on the old path, rivers frozen *, wraiths hunting — get home!';
    state.bannerStorm = true;
    state.log = [];
    addLog(state, 'Avalanche % chokes the path you came by.', 'warn');
    addLog(state, 'Rivers froze * (new crossing), campfires died, storm drains warmth.', 'bad');
    addLog(state, 'W Wraith phases through rock — your lantern L is its fear.', 'warn');
  } else if (name === 'end') {
    state.quest.done = true; state.returning = true; state.storm = true;
    p.region = 0; p.x = 4; p.y = 11; p.hp = 9; p.stam = 5; p.warmth = 7;
    p.gear = ['crampons', 'rope', 'lantern', 'pick', 'cloak'];
    state.turn = 164; state.kills = 11; state.regionsSeen = 9;
    state.over = 'won'; state.banner = '';
    state.log = [];
    addLog(state, 'You reach the Gate in Region 1, quest done, through the changed pass.', 'good');
  }
}

const shot = params.get('shot');
if (shot) poseShot(shot);

function act(fn) {
  if (state.over) return;
  if (!fn()) { render(state, els); return; }
  state.turn++;
  if (state.turn > 3 && !state.returning && !shot) state.banner = '';
  enemyTurn(state);
  render(state, els);
}

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};

addEventListener('keydown', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (key === 'r' && state.over) { state = newState(seed); render(state, els); return; }
  if (key === 'n') {
    seed = Math.floor(Math.random() * 900000) + 1000;
    state = newState(seed); render(state, els); return;
  }
  if (state.over) return;
  if (state.pending && DIRS[key]) {
    const [dx, dy] = DIRS[key], mode = state.pending;
    state.pending = null;
    act(() => mode === 'shove' ? shove(state, dx, dy) : throwStone(state, dx, dy));
    ev.preventDefault(); return;
  }
  if (DIRS[key]) { const [dx, dy] = DIRS[key]; act(() => playerMove(state, dx, dy)); ev.preventDefault(); }
  else if (key === '1') { state.pending = 'shove'; addLog(state, 'Shove which way? (arrow/WASD)'); render(state, els); }
  else if (key === '2') { state.pending = 'throw'; addLog(state, 'Throw a stone which way? (arrow/WASD)'); render(state, els); }
  else if (key === '3') act(() => brace(state));
  else if (key === '4') act(() => flare(state));
  else if (key === '5') act(() => eat(state));
  else if (key === 'e') act(() => interact(state));
  else if (key === '.' || key === ' ') { act(() => { addLog(state, 'You wait, watching their intent.'); return true; }); ev.preventDefault(); }
});

render(state, els);
// A handle for automated play-testing; the game itself is keyboard-only.
window.MOUNTAIN = { get state() { return state; } };
