// actors.js — one job: who lives in the pass, and what they intend to do next.
// Intents are telegraphed every turn so an ordinary encounter is a decision,
// not a dice roll: strike, charge, steal, throw, phase — read it, then answer.

export const ENEMY_TYPES = {
  wolf:   { glyph: 'w', name: 'pass wolf',   hp: 6,  dmg: 3, speed: 1, sight: 7, css: 'wolf',
            blurb: 'packs flank: +2 damage when a packmate also touches you' },
  goat:   { glyph: 'g', name: 'cliff goat',  hp: 7,  dmg: 4, speed: 1, sight: 8, css: 'goat',
            blurb: 'charges in a straight telegraphed lane; sidestep and it crashes' },
  raven:  { glyph: 'r', name: 'thief raven', hp: 3,  dmg: 1, speed: 2, sight: 9, css: 'raven',
            blurb: 'steals a stone or food, then flees; a thrown stone distracts it' },
  bandit: { glyph: 'b', name: 'toll bandit', hp: 8,  dmg: 2, speed: 1, sight: 8, css: 'bandit',
            blurb: 'keeps 3-5 tiles away and throws stones; close in or break line of sight' },
  wraith: { glyph: 'W', name: 'frost wraith', hp: 7, dmg: 3, speed: 1, sight: 9, css: 'wraith',
            blurb: 'phases through rock; fears lantern light and campfire' },
  beast:  { glyph: 'B', name: 'the Beast of the Call', hp: 16, dmg: 5, speed: 1, sight: 10, css: 'beast',
            blurb: 'the quest beast: drive it out — shoves into ice and rock hurt it most' },
};

let nextId = 1;
export function makeEnemy(type, x, y) {
  const t = ENEMY_TYPES[type];
  return {
    id: nextId++, type, glyph: t.glyph, name: t.name, css: t.css,
    x, y, hp: t.hp, maxhp: t.hp, dmg: t.dmg, sight: t.sight,
    stun: 0, distracted: null, stole: false, awake: false, hitFlash: 0,
  };
}

// What this enemy will do on its turn, in words a player can plan around.
// Returns {kind, text, lane} — lane lists telegraphed charge tiles.
export function intentOf(state, e) {
  const p = state.player;
  const dx = p.x - e.x, dy = p.y - e.y;
  const d = Math.max(Math.abs(dx), Math.abs(dy));
  if (e.stun > 0) return { kind: 'stunned', text: `${e.glyph} ${e.name}: STUNNED (${e.stun})`, lane: [] };
  if (e.distracted) return { kind: 'distracted', text: `${e.glyph} ${e.name}: chasing the stone's clatter`, lane: [] };
  if (d > e.sight && !e.awake) return { kind: 'sleep', text: `${e.glyph} ${e.name}: unaware`, lane: [] };
  if (e.type === 'goat' && (dx === 0 || dy === 0) && d >= 2 && d <= 6) {
    const sx = Math.sign(dx), sy = Math.sign(dy), lane = [];
    const region = state.regions[p.region];
    for (let i = 1; i <= d; i++) {
      const lx = e.x + sx * i, ly = e.y + sy * i;
      if (region.grid[ly][lx] === '#' || region.grid[ly][lx] === 'T') break;
      lane.push([lx, ly]);
    }
    return { kind: 'charge', text: `g cliff goat: CHARGE lane — sidestep, it crashes (4)`, lane };
  }
  if (e.type === 'raven' && !e.stole && d <= 4)
    return { kind: 'steal', text: `r thief raven: will STEAL a stone/food, then flee`, lane: [] };
  if (e.type === 'bandit' && d >= 3 && d <= 6)
    return { kind: 'throw', text: `b toll bandit: will THROW stone (2) — close in / cover`, lane: [] };
  if (e.type === 'wraith')
    return { kind: 'phase', text: `W frost wraith: phases through rock — lantern repels it`, lane: [] };
  if (d <= 1) {
    let dmg = e.dmg;
    if (e.type === 'wolf') {
      const region = state.regions[p.region];
      const pack = region.enemies.filter(o => o !== e && o.type === 'wolf' && o.hp > 0 &&
        Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) <= 1).length;
      if (pack > 0) dmg += 2;
    }
    return { kind: 'strike', text: `${e.glyph} ${e.name}: will STRIKE for ${dmg}${p.braced ? ' (braced: halved)' : ''}`, lane: [] };
  }
  return { kind: 'hunt', text: `${e.glyph} ${e.name}: closing in`, lane: [] };
}
