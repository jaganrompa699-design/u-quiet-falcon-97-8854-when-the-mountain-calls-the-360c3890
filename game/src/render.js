// render.js — one job: draw the pass and the decision, legibly.
// The map reads at a glance; the panels name the seed, region, quest,
// true clue, gear and the tactical choice in front of you.

import { GEAR, W, H, tileAt } from './world.js';
import { intentOf } from './actors.js';
import { choiceLines, regionOf } from './combat.js';
import { dist } from './rng.js';

const TILE_CSS = {
  '#': 'wall', 'T': 'tree', '.': 'snow', ',': 'deep', '*': 'ice', '~': 'river',
  '^': 'scree', '"': 'thorn', 'f': 'fire', 'x': 'snow', '+': 'gate', '%': 'rubble',
  'I': 'door', '=': 'gate',
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function mapHtml(state) {
  const p = state.player, region = regionOf(state);
  const dark = region.dark && !p.gear.includes('lantern');
  const sight = dark ? 3 : 99;
  const lane = new Set();
  for (const e of region.enemies)
    if (e.hp > 0) for (const [x, y] of intentOf(state, e).lane) lane.add(x + ',' + y);
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (dist(x, y, p.x, p.y) > sight) { html += '<span class="dark"> </span>'; continue; }
      let ch = tileAt(region, x, y), css = TILE_CSS[ch] || 'snow';
      const item = region.items.find(i => i.x === x && i.y === y);
      if (item) {
        ch = item.glyph;
        css = item.kind === 'gear' ? 'gear' : item.kind === 'objective' ? 'objective' : 'loot';
      }
      const foe = region.enemies.find(e => e.hp > 0 && e.x === x && e.y === y);
      if (foe) { ch = foe.glyph; css = foe.css + (foe.hitFlash ? ' hit' : ''); }
      if (x === p.x && y === p.y) { ch = '@'; css = 'player'; }
      if (lane.has(x + ',' + y) && !(x === p.x && y === p.y)) css += ' lane';
      html += `<span class="${css}">${esc(ch)}</span>`;
    }
    html += '\n';
  }
  return html;
}

const bar = (id, v, max) =>
  `<span class="bar"><i id="${id}" style="width:${Math.round(100 * v / max)}%"></i></span>`;

export function render(state, els) {
  const p = state.player, region = regionOf(state), q = state.quest;
  els.banner.style.display = state.banner ? 'block' : 'none';
  els.banner.textContent = state.banner || '';
  els.banner.className = state.bannerStorm ? 'storm' : '';
  els.map.innerHTML = mapHtml(state);
  els.legend.innerHTML =
    '<b>@</b> you &nbsp;<b>w</b> wolf <b>g</b> goat <b>r</b> raven <b>b</b> bandit <b>W</b> wraith &nbsp;' +
    '<b>#</b> rock <b>T</b> pine <b>*</b> ice <b>~</b> thin ice <b>^</b> scree <b>"</b> thorn <b>f</b> campfire ' +
    '<b>+</b> pass/Gate <b>%</b> avalanche <b>I</b> ice door <b>,</b> deep snow<br>' +
    'Credits: original ASCII art &amp; code by ilham-akbar — no external assets, no libraries.';
  const bearing = state.returning ? 'Gate, Region 1 (NW)' : 'Region 9 (SE)';
  els.quest.innerHTML =
    `<h2>SEED ${state.seed} · REGION ${region.id + 1}/9 · TURN ${state.turn}</h2>` +
    `<div><b>${esc(region.name)}</b></div>` +
    `<div class="qtitle">QUEST: ${esc(q.title)}${q.done ? ' — DONE, GET HOME' : ''}</div>` +
    `<div>${esc(q.goal)}</div>` +
    `<div class="clue">${esc(q.clue)} Heading: ${bearing}.</div>`;
  els.stats.innerHTML =
    `HP ${bar('hpfill', p.hp, p.maxhp)}<b>${p.hp}/${p.maxhp}</b> · ` +
    `Stamina <b>${p.stam}/${p.maxstam}</b> · Warmth <b>${p.warmth}/20</b><br>` +
    `Stones o <b>${p.stones}</b> · Food a <b>${p.food}</b> · Kills <b>${state.kills}</b>` +
    (state.storm ? ' · <b style="color:#bfe3ff">STORM — warmth drains</b>' : '');
  els.gear.innerHTML = '<h2>GEAR — IT OPENS THE WAY</h2>' + Object.entries(GEAR).map(([key, g]) => {
    const have = p.gear.includes(key);
    return `<div class="${have ? 'have' : 'miss'}">${have ? '■' : '□'} <b>${g.glyph} ${g.name}</b>${have ? '' : ` (R${g.region + 1})`} — ${esc(g.opens)}</div>`;
  }).join('');
  els.choice.innerHTML = choiceLines(state)
    .map(l => `<div><span class="key">${esc(l.key)}</span> ${esc(l.text)}</div>`).join('') +
    (state.pending ? `<div><span class="key">?</span> ${state.pending === 'shove' ? 'SHOVE which way? Press an arrow / WASD.' : 'THROW which way? Press an arrow / WASD.'}</div>` : '');
  els.log.innerHTML = state.log.slice(-3)
    .map(l => `<div class="${l.cls}">${esc(l.text)}</div>`).join('');
  if (state.over) {
    const won = state.over === 'won';
    const score = state.kills * 25 + state.regionsSeen * 40 + p.gear.length * 30 +
      (q.done ? 200 : 0) + (won ? 300 + p.hp * 5 : 0) - Math.floor(state.turn / 5);
    els.end.style.display = 'block';
    els.end.className = won ? '' : 'dead';
    els.end.innerHTML =
      `<h2>${won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU'}</h2>` +
      `<div class="story">${won
        ? `Quest complete: ${esc(q.title.toLowerCase())}, and you crossed the changed pass home through storm and avalanche.`
        : `Death ends the run — ${esc(state.cause || 'the pass claimed you')}. The quest dies with you: ${esc(q.title.toLowerCase())}.`}</div>` +
      `<div class="score">Seed ${state.seed} · Quest: ${esc(q.title)}<br>` +
      `Regions seen ${state.regionsSeen}/9 · Turns ${state.turn} · Kills ${state.kills} · Gear ${p.gear.length}/5 · HP ${p.hp}/${p.maxhp}<br>` +
      `<b>SCORE ${Math.max(0, score)}</b></div>` +
      `<div class="again">Press <b>R</b> to answer the call again (same seed) · <b>N</b> for a new seed</div>`;
  } else {
    els.end.style.display = 'none';
  }
}
