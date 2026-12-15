// combat.js — one job: turns, terrain and tactical choices.
// Shove enemies onto ice, sidestep telegraphed charges, throw stones as
// distractions, brace against a known strike, use the ground you stand on.

import { GEAR, W, H, isSolid, tileAt, changePass } from './world.js';
import { intentOf } from './actors.js';
import { clamp, dist } from './rng.js';

export function addLog(state, text, cls = '') {
  state.log.push({ text, cls });
  if (state.log.length > 30) state.log.shift();
}
export const regionOf = (state) => state.regions[state.player.region];
export const enemyAt = (region, x, y) => region.enemies.find(e => e.hp > 0 && e.x === x && e.y === y);
const has = (state, gear) => state.player.gear.includes(gear);

export function hurtPlayer(state, dmg, cause) {
  const p = state.player;
  if (p.braced && dmg > 0) dmg = Math.floor(dmg / 2);
  p.hp -= dmg;
  p.hitFlash = 1;
  if (p.hp <= 0 && !state.over) {
    p.hp = 0; state.over = 'dead'; state.cause = cause;
    addLog(state, `Death ends the run: ${cause}.`, 'bad');
  }
  return dmg;
}

function hurtEnemy(state, e, dmg, how) {
  e.hp -= dmg; e.awake = true; e.hitFlash = 1;
  if (e.hp <= 0) {
    state.kills++;
    addLog(state, `${e.glyph} ${e.name} is down (${how}).`, 'good');
    if (e.type === 'beast' && state.quest.type === 'beast' && !state.quest.done) completeQuest(state);
    const region = regionOf(state);
    if (state.rng.chance(0.4)) region.items.push({ kind: 'food', glyph: 'a', name: 'trail food', x: e.x, y: e.y });
  } else addLog(state, `${e.glyph} ${e.name} takes ${dmg} (${how}) — ${e.hp}/${e.maxhp} hp.`);
}

export function completeQuest(state) {
  state.quest.done = true;
  changePass(state);
  state.banner = 'QUEST DONE — THE PASS CHANGES: storm, avalanche, frozen rivers. Get back to the Gate in Region 1!';
  state.bannerStorm = true;
  addLog(state, state.quest.doneText, 'warn');
  addLog(state, 'Avalanches choke old paths, rivers freeze, campfires die, wraiths hunt. The way back is not the way you came.', 'warn');
}

function pickup(state, region) {
  const p = state.player;
  const i = region.items.findIndex(it => it.x === p.x && it.y === p.y);
  if (i < 0) return;
  const it = region.items[i];
  if (it.kind === 'gear') {
    p.gear.push(it.gear); region.items.splice(i, 1);
    addLog(state, `GEAR: ${it.glyph} ${it.name} — ${GEAR[it.gear].opens}.`, 'good');
  } else if (it.kind === 'stone') { p.stones++; region.items.splice(i, 1); addLog(state, `Picked up a throwing stone o (now ${p.stones}).`); }
  else if (it.kind === 'food') { p.food++; region.items.splice(i, 1); addLog(state, `Picked up trail food a (now ${p.food}, eat with [5]).`); }
  else if (it.kind === 'objective' && state.quest.type === 'relic') {
    region.items.splice(i, 1); addLog(state, 'You lift the Sun Relic * from the shrine ice.', 'good'); completeQuest(state);
  }
}

// Terrain answers back when you step on it. Returns false if the step is undone.
function enterTile(state, region, fromX, fromY, dx, dy) {
  const p = state.player, ch = tileAt(region, p.x, p.y);
  if (ch === '~' && !has(state, 'crampons')) {
    if (state.rng.chance(0.45)) {
      const dmg = hurtPlayer(state, 2, 'the thin ice gave way');
      addLog(state, `Thin ice CRACKS under you (-${dmg} hp). Crampons C would bite and hold.`, 'bad');
    } else addLog(state, 'Thin ice groans under your boots... it holds, this time.', 'warn');
  }
  if (ch === '"' && !has(state, 'cloak')) {
    hurtPlayer(state, 1, 'thorn scrub tore you down');
    addLog(state, 'Thorn scrub tears at you (-1 hp). A Storm Cloak K would shrug it off.', 'bad');
  }
  if (ch === '^') {
    if (has(state, 'rope')) addLog(state, 'Rope set, you climb the scree ^: HIGH GROUND (+2 dmg, foes miss uphill).', 'good');
    else if (state.rng.chance(0.5)) {
      p.x = fromX; p.y = fromY;
      hurtPlayer(state, 1, 'scree slid you off the mountain');
      addLog(state, 'Loose scree ^ slides you back (-1 hp). A Climbing Rope R makes this a road.', 'bad');
      return false;
    } else addLog(state, 'You scramble up loose scree ^, stones rattling down.', 'warn');
  }
  if (ch === ',' ) { p.stam = clamp(p.stam - 1, 0, p.maxstam); }
  if (ch === '*' && !has(state, 'crampons')) {
    let slid = 0;
    while (tileAt(region, p.x, p.y) === '*' && slid < 6) {
      const nx = p.x + dx, ny = p.y + dy;
      if (isSolid(tileAt(region, nx, ny)) || enemyAt(region, nx, ny)) break;
      p.x = nx; p.y = ny; slid++;
    }
    if (slid) addLog(state, `Ice * takes your feet — you slide ${slid} tile${slid > 1 ? 's' : ''}. Crampons C stop this.`, 'warn');
  }
  return true;
}

export function playerMove(state, dx, dy) {
  if (state.over) return false;
  const p = state.player, region = regionOf(state);
  const nx = p.x + dx, ny = p.y + dy;
  const foe = enemyAt(region, nx, ny);
  if (foe) { // bump attack; high ground and the Ember Pick bite harder
    let dmg = 3 + (tileAt(region, p.x, p.y) === '^' ? 2 : 0) + (has(state, 'pick') ? 1 : 0);
    hurtEnemy(state, foe, dmg, tileAt(region, p.x, p.y) === '^' ? 'strike from high ground' : 'your strike');
    return true;
  }
  const ch = tileAt(region, nx, ny);
  if (ch === 'I') {
    if (has(state, 'pick')) {
      region.grid[ny][nx] = '.';
      addLog(state, 'Ember Pick P cracks the ice door I open — steam, then silence.', 'good');
    } else addLog(state, 'An ice door I seals the shrine. It needs the Ember Pick P (Region 5).', 'warn');
    return true;
  }
  if (isSolid(ch)) { addLog(state, ch === '%' ? 'Avalanche rubble % blocks the old path.' : 'Rock and pine block the way.'); return false; }
  const fromX = p.x, fromY = p.y;
  p.x = nx; p.y = ny;
  // Region exits and the Gate home.
  if (ch === '+' && (nx === 0 || ny === 0 || nx === W - 1 || ny === H - 1)) {
    const dir = nx === 0 ? 'W' : nx === W - 1 ? 'E' : ny === 0 ? 'N' : 'S';
    const col = region.col + (dir === 'E' ? 1 : dir === 'W' ? -1 : 0);
    const row = region.row + (dir === 'S' ? 1 : dir === 'N' ? -1 : 0);
    p.region = row * 3 + col;
    p.x = dir === 'E' ? 1 : dir === 'W' ? W - 2 : 21;
    p.y = dir === 'S' ? 1 : dir === 'N' ? H - 2 : 11;
    const here = regionOf(state);
    if (!here.visited) { here.visited = true; state.regionsSeen++; }
    addLog(state, `Region ${here.id + 1}/9 — ${here.name}${here.dark && !has(state, 'lantern') ? ' (pitch dark: a Lantern L would open your eyes)' : ''}.`, 'warn');
    pickup(state, here);
    return true;
  }
  if (ch === '+' && region.id === 0) {
    if (state.returning) { state.over = 'won'; addLog(state, 'You reach the Gate. The mountain lets you go — this time.', 'good'); }
    else addLog(state, 'The Gate home. The quest is not done; the mountain is still calling.', 'warn');
    return true;
  }
  if (!enterTile(state, region, fromX, fromY, dx, dy)) return true;
  pickup(state, region);
  return true;
}

export function shove(state, dx, dy) {
  const p = state.player, region = regionOf(state);
  if (p.stam < 2) { addLog(state, 'Too winded to shove (needs 2 stamina). Brace [3] or wait [.].', 'warn'); return false; }
  const foe = enemyAt(region, p.x + dx, p.y + dy);
  if (!foe) { addLog(state, 'No enemy that way to shove.'); return false; }
  p.stam -= 2;
  let x = foe.x, y = foe.y, moved = 0;
  for (let i = 0; i < 2; i++) {
    const nx = x + dx, ny = y + dy;
    if (isSolid(tileAt(region, nx, ny)) || enemyAt(region, nx, ny) || (nx === p.x && ny === p.y)) break;
    x = nx; y = ny; moved++;
  }
  const land = tileAt(region, x, y);
  foe.x = x; foe.y = y;
  if (moved < 2) { foe.stun = Math.max(foe.stun, 2); hurtEnemy(state, foe, 4, 'shoved into rock, stunned'); }
  else if (land === '*') { // ice keeps the shove going
    let sx = x, sy = y;
    while (tileAt(region, sx, sy) === '*') {
      const nx = sx + dx, ny = sy + dy;
      if (isSolid(tileAt(region, nx, ny)) || enemyAt(region, nx, ny)) break;
      sx = nx; sy = ny;
    }
    foe.x = sx; foe.y = sy; foe.stun = Math.max(foe.stun, 1);
    hurtEnemy(state, foe, 3, 'shoved skidding across ice *, stunned');
  }
  else if (land === 'f') { foe.stun = Math.max(foe.stun, 2); hurtEnemy(state, foe, 5, 'shoved into the campfire f'); }
  else if (land === '"') hurtEnemy(state, foe, 3, 'shoved into thorn scrub');
  else if (land === '~') hurtEnemy(state, foe, 3, 'shoved onto cracking thin ice ~');
  else hurtEnemy(state, foe, 1, 'shoved back two tiles');
  return true;
}

export function throwStone(state, dx, dy) {
  const p = state.player, region = regionOf(state);
  if (p.stones < 1) { addLog(state, 'No stones o left. Pick them up off the pass.'); return false; }
  p.stones--;
  let x = p.x, y = p.y, hit = null;
  for (let i = 0; i < 5; i++) {
    x += dx; y += dy;
    if (isSolid(tileAt(region, x, y))) break;
    hit = enemyAt(region, x, y);
    if (hit) break;
  }
  if (hit) hurtEnemy(state, hit, 2, 'a thrown stone');
  else addLog(state, 'Your stone clatters away into the snow.');
  for (const e of region.enemies) {
    if (e.hp > 0 && e !== hit && dist(e.x, e.y, x, y) <= 5 && e.type !== 'beast') {
      e.distracted = { x, y, turns: 2 };
    }
  }
  addLog(state, 'The clatter draws hungry eyes — nearby foes chase the noise for 2 turns.', 'good');
  return true;
}

export function brace(state) {
  const p = state.player;
  p.braced = true;
  p.stam = clamp(p.stam + 3, 0, p.maxstam);
  addLog(state, 'You brace behind your pack: next damage halved, +3 stamina.', 'good');
  return true;
}

export function flare(state) {
  const p = state.player, region = regionOf(state);
  if (!has(state, 'lantern')) { addLog(state, 'No Storm Lantern L yet (Region 4) — nothing to flare.', 'warn'); return false; }
  if (state.flareCd > 0) { addLog(state, `Lantern still guttering (${state.flareCd} turns).`); return false; }
  state.flareCd = 6;
  let n = 0;
  for (const e of region.enemies) {
    if (e.hp > 0 && dist(e.x, e.y, p.x, p.y) <= 3) { e.stun = Math.max(e.stun, 2); n++; }
  }
  addLog(state, n ? `Lantern flare! ${n} foe${n > 1 ? 's' : ''} blinded and stunned.` : 'Lantern flare — nothing close enough to blind.', 'good');
  return true;
}

export function eat(state) {
  const p = state.player;
  if (p.food < 1) { addLog(state, 'No trail food a left.'); return false; }
  p.food--; p.hp = clamp(p.hp + 5, 0, p.maxhp); p.warmth = clamp(p.warmth + 4, 0, 20);
  addLog(state, 'Trail food: +5 hp, +4 warmth.', 'good');
  return true;
}

export function interact(state) {
  const p = state.player, region = regionOf(state);
  const near = region.items.find(it => dist(it.x, it.y, p.x, p.y) <= 1);
  if (near && near.kind === 'objective' && state.quest.type === 'curse') {
    region.items = region.items.filter(it => it !== near);
    addLog(state, 'You ring the curse-bell & — the note rolls over all nine regions.', 'good');
    completeQuest(state);
    return true;
  }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
    if (tileAt(region, p.x + dx, p.y + dy) === 'f') {
      p.hp = clamp(p.hp + 3, 0, p.maxhp); p.warmth = 20;
      addLog(state, 'You rest at the campfire f: +3 hp, warmth full. (Enemies still move.)', 'good');
      return true;
    }
  addLog(state, 'Nothing to interact with here. E rings the bell / rests at a campfire f.');
  return false;
}

function stepToward(state, e, tx, ty, flee = false) {
  const region = regionOf(state), p = state.player;
  const passable = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 &&
    !(x === p.x && y === p.y) && !enemyAt(region, x, y) &&
    (e.type === 'wraith' ? tileAt(region, x, y) !== 'I' : !isSolid(tileAt(region, x, y)));
  if (flee) {
    const options = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
      .map(([dx, dy]) => [e.x + dx, e.y + dy]).filter(([x, y]) => passable(x, y))
      .sort((a, b) => (Math.abs(b[0]-tx)+Math.abs(b[1]-ty)) - (Math.abs(a[0]-tx)+Math.abs(a[1]-ty)));
    if (options.length) { e.x = options[0][0]; e.y = options[0][1]; }
    return;
  }
  // Breadth-first path around rock and pine, so hunters actually arrive.
  const prev = new Map([[e.x + ',' + e.y, null]]), queue = [[e.x, e.y]];
  let found = null;
  while (queue.length && !found) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (prev.has(k)) continue;
      if (nx === tx && ny === ty) { prev.set(k, [x, y]); found = [nx, ny]; break; }
      if (!passable(nx, ny)) continue;
      prev.set(k, [x, y]); queue.push([nx, ny]);
    }
  }
  if (!found) return;
  let cur = found;
  while (prev.get(cur[0] + ',' + cur[1]) &&
         !(prev.get(cur[0] + ',' + cur[1])[0] === e.x && prev.get(cur[0] + ',' + cur[1])[1] === e.y))
    cur = prev.get(cur[0] + ',' + cur[1]);
  if (!(cur[0] === p.x && cur[1] === p.y)) { e.x = cur[0]; e.y = cur[1]; }
}

export function enemyTurn(state) {
  if (state.over) return;
  const p = state.player, region = regionOf(state);
  for (const e of region.enemies) {
    if (e.hp <= 0 || state.over) continue;
    e.hitFlash = 0;
    const d = dist(e.x, e.y, p.x, p.y);
    if (e.stun > 0) { e.stun--; continue; }
    if (e.distracted) {
      stepToward(state, e, e.distracted.x, e.distracted.y);
      if (--e.distracted.turns <= 0) e.distracted = null;
      continue;
    }
    if (d > e.sight && !e.awake) continue;
    e.awake = true;
    // A telegraphed goat charge goes off even if you sidestepped the lane.
    if (e.pendingCharge) {
      const { dx, dy } = e.pendingCharge; e.pendingCharge = null;
      let crashed = false;
      for (let i = 0; i < 7; i++) {
        const nx = e.x + dx, ny = e.y + dy;
        if (nx === p.x && ny === p.y) {
          const dmg = hurtPlayer(state, e.dmg, 'a cliff goat charge');
          addLog(state, `The goat CHARGES down its lane into you (-${dmg} hp). Sidestep the lit lane!`, 'bad');
          crashed = true; break;
        }
        if (isSolid(tileAt(region, nx, ny)) || enemyAt(region, nx, ny)) {
          e.stun = 2; hurtEnemy(state, e, 4, 'crashed headfirst into rock, stunned');
          addLog(state, 'You sidestepped — the goat crashes past you into rock!', 'good');
          crashed = true; break;
        }
        e.x = nx; e.y = ny;
      }
      if (crashed) continue;
    }
    if (e.type === 'goat' && (e.x === p.x || e.y === p.y) && d >= 2 && d <= 6) {
      e.pendingCharge = { dx: Math.sign(p.x - e.x), dy: Math.sign(p.y - e.y) };
      addLog(state, 'g The cliff goat paws the snow — CHARGE lane lit. Sidestep!', 'warn');
      continue;
    }
    if (d <= 1) {
      if (e.type === 'raven' && !e.stole) {
        e.stole = true;
        if (p.stones > 0) { p.stones--; addLog(state, 'r The raven snatches a throwing stone o and flees!', 'bad'); }
        else if (p.food > 0) { p.food--; addLog(state, 'r The raven snatches your trail food a and flees!', 'bad'); }
        else addLog(state, 'r The raven finds nothing to steal and shrieks off.', 'warn');
        continue;
      }
      let dmg = e.dmg;
      if (e.type === 'wolf' && region.enemies.some(o => o !== e && o.type === 'wolf' && o.hp > 0 && dist(o.x, o.y, p.x, p.y) <= 1)) dmg += 2;
      if (tileAt(region, p.x, p.y) === '^' && state.rng.chance(0.5)) {
        addLog(state, `${e.glyph} ${e.name} lunges uphill and misses — high ground ^ holds.`, 'good');
        continue;
      }
      const dealt = hurtPlayer(state, dmg, `a ${e.name}`);
      addLog(state, `${e.glyph} ${e.name} strikes you (-${dealt} hp${p.braced ? ', braced' : ''}).`, 'bad');
      continue;
    }
    if (e.type === 'raven' && e.stole) { stepToward(state, e, p.x, p.y, true); stepToward(state, e, p.x, p.y, true); continue; }
    if (e.type === 'bandit') {
      if (d >= 3 && d <= 6) {
        const dealt = hurtPlayer(state, 2, 'a bandit stone');
        addLog(state, `b Toll bandit throws a stone (-${dealt} hp). Close in or break line of sight.`, 'bad');
      } else if (d < 3) stepToward(state, e, p.x, p.y, true);
      else stepToward(state, e, p.x, p.y);
      continue;
    }
    if (e.type === 'wraith' && has(state, 'lantern') && d <= 2) {
      stepToward(state, e, p.x, p.y, true);
      addLog(state, 'W The frost wraith recoils from your lantern light.', 'good');
      continue;
    }
    stepToward(state, e, p.x, p.y);
    if (e.type === 'raven') stepToward(state, e, p.x, p.y);
  }
  // End-of-turn upkeep: stamina, warmth, brace, cooldowns.
  p.braced = false; p.hitFlash = 0;
  p.stam = clamp(p.stam + 1, 0, p.maxstam);
  if (state.flareCd > 0) state.flareCd--;
  const nearFire = [-1,0,1].some(dy => [-1,0,1].some(dx => tileAt(region, p.x + dx, p.y + dy) === 'f'));
  if (nearFire) p.warmth = clamp(p.warmth + 3, 0, 20);
  const coldEvery = has(state, 'cloak') ? 12 : 6;
  if ((state.storm || p.region >= 4) && state.turn % coldEvery === 0 && !nearFire) {
    p.warmth = clamp(p.warmth - 1, 0, 20);
    if (p.warmth <= 0) {
      hurtPlayer(state, 1, 'the cold took you');
      addLog(state, 'You are freezing (-1 hp/turn). Eat [5], find a campfire f, wear the Storm Cloak K.', 'bad');
    } else if (p.warmth === 5) addLog(state, 'Warmth low (5). Food, fire or the Storm Cloak K — soon.', 'warn');
  }
}

// The tactical heart, spelled out: real options with predicted outcomes,
// computed from the ground, the intents and the gear you actually carry.
export function choiceLines(state) {
  const p = state.player, region = regionOf(state);
  const foes = region.enemies.filter(e => e.hp > 0 && dist(e.x, e.y, p.x, p.y) <= 6)
    .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y));
  // A telegraphed charge outranks distance: it is the decision that matters.
  const charger = foes.find(e => intentOf(state, e).kind === 'charge');
  if (charger && foes[1] !== charger) { foes.splice(foes.indexOf(charger), 1); foes.splice(1, 0, charger); }
  if (!foes.length) {
    const q = state.quest;
    return [
      { key: '→', text: state.returning
        ? 'No foe near. Head back west/north to the Gate in Region 1 — watch for avalanche % and frozen rivers *.'
        : `No foe near. Follow the true clue toward Region 9; grab gear on the way — it opens the danger ahead.` },
      { key: '.', text: 'Wait by a campfire f to heal; eat [5] before warmth runs out.' },
    ];
  }
  const lines = foes.slice(0, 2).map(e => ({ key: '!', text: intentOf(state, e).text }));
  const near = foes[0], d = dist(near.x, near.y, p.x, p.y);
  if (d <= 1) {
    const dx = Math.sign(near.x - p.x), dy = Math.sign(near.y - p.y);
    const lx = near.x + dx * 2, ly = near.y + dy * 2, land = tileAt(region, lx, ly);
    const outcome = isSolid(land) ? 'into rock: 4 dmg + stunned'
      : land === '*' ? 'skidding on ice *: 3 dmg + stun'
      : land === 'f' ? 'into the campfire f: 5 dmg + stunned'
      : land === '"' ? 'into thorn scrub: 3 dmg'
      : land === '~' ? 'onto cracking thin ice ~: 3 dmg'
      : 'back 2 tiles: 1 dmg, breathing room';
    lines.push({ key: '1', text: `SHOVE ${near.glyph} ${near.name} ${outcome} (2 stamina).` });
    lines.push({ key: '3', text: `BRACE: strike halved, +3 stamina — or take scree ^ / ice *.` });
  } else {
    lines.push({ key: '2', text: p.stones > 0
      ? `THROW stone o (${p.stones} left): 2 dmg; clatter distracts pack 2 turns.`
      : 'No stones o — take high ground ^ (+2 dmg) or lure it across ice * / thorn ".' });
    if (has(state, 'lantern') && state.flareCd === 0)
      lines.push({ key: '4', text: 'LANTERN FLARE at 3 tiles: stuns all near, wraiths flee.' });
    else if (tileAt(region, p.x, p.y) !== '^')
      lines.push({ key: '↑', text: 'Reposition: scree ^ gives high ground, a campfire f repels wraiths, deep snow , slows wolves.' });
  }
  return lines.slice(0, 4);
}
