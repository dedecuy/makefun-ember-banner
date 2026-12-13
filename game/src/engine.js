// Ember Banner — pure tactics engine. No DOM, no rendering: the UI (main.js)
// and the headless tests both drive the game through this module.

export const W = 12, H = 9;
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic RNG (mulberry32) so battles and tests are reproducible.
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TERRAIN = {
  '.': { name: 'Plains', cost: 1, def: 0, avo: 0 },
  '=': { name: 'Road', cost: 1, def: 0, avo: 0 },
  'B': { name: 'Bridge', cost: 1, def: 0, avo: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, avo: 20 },
  'H': { name: 'Hill', cost: 2, def: 1, avo: 15, rangeBonus: 1, hitBonus: 10 },
  'T': { name: 'Fort', cost: 1, def: 3, avo: 20, heal: 0.2 },
  'G': { name: 'Gate', cost: 1, def: 3, avo: 20, heal: 0.2 },
  '~': { name: 'River', cost: Infinity, def: 0, avo: 0 },
  '#': { name: 'Wall', cost: Infinity, def: 0, avo: 0 },
};

// weapon: sword > axe > spear > sword. bow/tome/staff are neutral.
export const CLASSES = {
  blade:  { label: 'Blade',      weapon: 'sword', mt: 6, hit: 90, crit: 5,  range: [1, 1], mov: 5, hp: 27, atk: 9,  def: 6, res: 3, skl: 9,  spd: 9,  lck: 6, growth: { hp: .8, atk: .55, def: .4, res: .25, skl: .5, spd: .55, lck: .4 } },
  spear:  { label: 'Spear',      weapon: 'spear', mt: 6, hit: 85, crit: 0,  range: [1, 1], mov: 5, hp: 29, atk: 8,  def: 9, res: 2, skl: 8,  spd: 7,  lck: 5, antiCavalry: true, growth: { hp: .85, atk: .5, def: .55, res: .2, skl: .45, spd: .4, lck: .35 } },
  archer: { label: 'Archer',     weapon: 'bow',   mt: 6, hit: 90, crit: 10, range: [2, 3], mov: 5, hp: 22, atk: 9,  def: 4, res: 4, skl: 11, spd: 9,  lck: 7, growth: { hp: .65, atk: .55, def: .3, res: .3, skl: .6, spd: .55, lck: .45 } },
  mage:   { label: 'Ember Mage', weapon: 'tome',  mt: 7, hit: 85, crit: 5,  range: [1, 2], mov: 5, hp: 21, atk: 11, def: 3, res: 8, skl: 9,  spd: 8,  lck: 6, magic: true, splash: true, growth: { hp: .6, atk: .65, def: .2, res: .55, skl: .5, spd: .5, lck: .4 } },
  mender: { label: 'Mender',     weapon: 'staff', mt: 0, hit: 100, crit: 0, range: [1, 1], mov: 5, hp: 22, atk: 10, def: 4, res: 9, skl: 8,  spd: 8,  lck: 8, healer: true, growth: { hp: .65, atk: .6, def: .3, res: .6, skl: .45, spd: .5, lck: .55 } },
  raider: { label: 'Raider',     weapon: 'sword', mt: 6, hit: 85, crit: 0,  range: [1, 1], mov: 5, hp: 23, atk: 7,  def: 5, res: 2, skl: 7,  spd: 8,  lck: 3 },
  lancer: { label: 'Lancer',     weapon: 'spear', mt: 6, hit: 82, crit: 0,  range: [1, 1], mov: 5, hp: 25, atk: 7,  def: 7, res: 2, skl: 7,  spd: 6,  lck: 3 },
  brute:  { label: 'Brute',      weapon: 'axe',   mt: 9, hit: 72, crit: 5,  range: [1, 1], mov: 5, hp: 28, atk: 9,  def: 6, res: 1, skl: 6,  spd: 5,  lck: 2 },
  bowman: { label: 'Bowman',     weapon: 'bow',   mt: 6, hit: 86, crit: 5,  range: [2, 3], mov: 5, hp: 20, atk: 7,  def: 4, res: 3, skl: 9,  spd: 7,  lck: 3 },
  hexer:  { label: 'Hexer',      weapon: 'tome',  mt: 7, hit: 82, crit: 5,  range: [1, 2], mov: 5, hp: 19, atk: 9,  def: 3, res: 7, skl: 8,  spd: 7,  lck: 3, magic: true, splash: true },
  rider:  { label: 'Ash Rider',  weapon: 'sword', mt: 7, hit: 84, crit: 0,  range: [1, 1], mov: 7, hp: 22, atk: 8,  def: 6, res: 3, skl: 8,  spd: 10, lck: 4, cavalry: true },
  cultist:{ label: 'Cultist',    weapon: 'staff', mt: 0, hit: 100, crit: 0, range: [1, 1], mov: 5, hp: 19, atk: 9,  def: 3, res: 8, skl: 7,  spd: 7,  lck: 4, healer: true },
  warden: { label: 'Pyre Warden',weapon: 'axe',   mt: 11, hit: 80, crit: 10, range: [1, 2], mov: 5, hp: 38, atk: 12, def: 10, res: 7, skl: 11, spd: 8,  lck: 6, boss: true },
};

const TRIANGLE = { sword: 'axe', axe: 'spear', spear: 'sword' };
export function triangle(a, b) {
  if (TRIANGLE[a] === b) return 1;
  if (TRIANGLE[b] === a) return -1;
  return 0;
}

export const DIFFICULTY = {
  story:  { label: 'Story',  enemyHp: -3, enemyAtk: -1, enemySpd: 0, items: 3 },
  banner: { label: 'Banner', enemyHp: 0,  enemyAtk: 0,  enemySpd: 0, items: 2 },
  ember:  { label: 'Ember',  enemyHp: 4,  enemyAtk: 1,  enemySpd: 1, items: 2 },
};

export const ROSTER = [
  { id: 'mara',  name: 'Mara',  cls: 'blade',  leader: true, bonus: { hp: 4, atk: 1, spd: 1, def: 1 } },
  { id: 'tomas', name: 'Tomas', cls: 'spear',  bonus: { hp: 2, def: 1 } },
  { id: 'wren',  name: 'Wren',  cls: 'archer', bonus: { skl: 2, spd: 1 } },
  { id: 'ilya',  name: 'Ilya',  cls: 'mage',   bonus: { atk: 1, res: 1 } },
  { id: 'sella', name: 'Sella', cls: 'mender', bonus: { hp: 2, lck: 2 } },
  { id: 'bram',  name: 'Bram',  cls: 'blade',  bonus: { hp: 4, def: 1, spd: -1 } },
];

export const MAPS = [
  {
    id: 'ford', title: 'Chapter I — Ember Ford', objective: 'Rout the raiders',
    kind: 'rout',
    intro: 'Raiders have seized the ford below Cinderwatch and mean to burn the granary road. Mara unfurls the Ember Banner on the west bank: cross the bridge, break their line, and leave no raider standing.',
    outro: 'The ford is quiet again, and the granary carts roll at dawn. But smoke on the northern road says the raiders were only a screen — the fort gate itself is held.',
    grid: [
      '..F....~.F..',
      '.F..H..~..F.',
      '....F..~.H..',
      '==..F..B....',
      '....F..B..T.',
      '.H.....~....',
      '..F....~.F..',
      '....H..~....',
      '.F.....~..F.',
    ],
    players: [[1, 3], [1, 4], [0, 2], [0, 5], [1, 5], [2, 4]],
    enemies: [
      { cls: 'raider', name: 'Raider', x: 8, y: 3 }, { cls: 'lancer', name: 'Lancer', x: 9, y: 4 },
      { cls: 'bowman', name: 'Bowman', x: 10, y: 2 }, { cls: 'brute', name: 'Brute', x: 9, y: 5 },
      { cls: 'rider', name: 'Ash Rider', x: 10, y: 6 }, { cls: 'raider', name: 'Raider', x: 8, y: 6 },
      { cls: 'hexer', name: 'Hexer', x: 10, y: 4 },
    ],
  },
  {
    id: 'gate', title: 'Chapter II — The Gate of Cinders', objective: 'Mara seizes the gate (or rout the garrison)',
    kind: 'seize',
    intro: 'Cinderwatch gate flies a black banner. The garrison holds the wall and the fort yard; if Mara reaches the gatehouse and seizes it, the town militia will rise and the fight is won.',
    outro: 'The gatehouse bell rings for the Banner again. Beyond the walls, though, the Pyre Warden is lighting his signal fires — and every rider in the ashlands will answer.',
    grid: [
      '####G#######',
      '#..T....T..#',
      '#.F......F.#',
      '....==......',
      '.F..==..H.F.',
      '....==......',
      '..H.==..F...',
      '.F..==......',
      '....==..F...',
    ],
    players: [[5, 8], [4, 8], [3, 7], [6, 8], [5, 7], [7, 8]],
    enemies: [
      { cls: 'lancer', name: 'Gate Lancer', x: 4, y: 1, guard: true },
      { cls: 'brute', name: 'Gate Brute', x: 6, y: 1, guard: true },
      { cls: 'bowman', name: 'Wall Bowman', x: 3, y: 2, guard: true },
      { cls: 'bowman', name: 'Wall Bowman', x: 8, y: 2, guard: true },
      { cls: 'cultist', name: 'Cultist', x: 5, y: 2, guard: true },
      { cls: 'raider', name: 'Raider', x: 2, y: 4 }, { cls: 'rider', name: 'Ash Rider', x: 9, y: 5 },
      { cls: 'hexer', name: 'Hexer', x: 8, y: 4 },
    ],
  },
  {
    id: 'pyre', title: 'Chapter III — The Warden\u2019s Pyre', objective: 'Defeat the Pyre Warden, or hold out 8 turns',
    kind: 'boss', surviveTurns: 8,
    intro: 'On the pyre hill the Warden waits with his ash riders. Break him before the signal fires catch — or hold the fort line until the dawn relief arrives on turn 9.',
    outro: 'The last signal fire gutters out under a grey dawn. The border forts light their ember beacons one by one, and the Banner comes home.',
    grid: [
      '..F...H...F.',
      '.F....T..F..',
      '....F.....H.',
      '.H....F.....',
      '..==....==..',
      '....F..T....',
      '.F......F...',
      '...H....H...',
      '..T..==..T..',
    ],
    players: [[5, 8], [4, 8], [3, 7], [6, 8], [5, 7], [7, 7]],
    enemies: [
      { cls: 'warden', name: 'Pyre Warden', x: 6, y: 1, boss: true },
      { cls: 'cultist', name: 'Cultist', x: 5, y: 1, guard: true },
      { cls: 'hexer', name: 'Hexer', x: 7, y: 2, guard: true },
      { cls: 'rider', name: 'Ash Rider', x: 2, y: 3 }, { cls: 'rider', name: 'Ash Rider', x: 9, y: 3 },
      { cls: 'brute', name: 'Brute', x: 4, y: 4 }, { cls: 'lancer', name: 'Lancer', x: 8, y: 4 },
      { cls: 'bowman', name: 'Bowman', x: 6, y: 3 },
    ],
  },
];

let uid = 1;
export function makeUnit(spec, side, difficulty = 'banner') {
  const c = CLASSES[spec.cls];
  const u = {
    uid: uid++, id: spec.id || (spec.cls + '-' + uid), name: spec.name, cls: spec.cls, side,
    x: spec.x ?? 0, y: spec.y ?? 0, leader: !!spec.leader, boss: !!spec.boss, guard: !!spec.guard,
    level: spec.level || 1, xp: spec.xp || 0, acted: false, alive: true,
    items: side === 'player' ? DIFFICULTY[difficulty].items : 0,
    kills: spec.kills || 0, damageDealt: spec.damageDealt || 0,
  };
  for (const s of ['hp', 'atk', 'def', 'res', 'skl', 'spd', 'lck']) u[s] = c[s] + ((spec.bonus && spec.bonus[s]) || 0);
  if (side === 'enemy') {
    const d = DIFFICULTY[difficulty];
    u.hp += d.enemyHp; u.atk += d.enemyAtk; u.spd += d.enemySpd;
  }
  if (spec.stats) Object.assign(u, spec.stats);
  u.maxHp = u.hp;
  if (spec.hpNow != null) u.hp = Math.min(u.maxHp, spec.hpNow);
  return u;
}

export function createBattle(mapIndex, difficulty = 'banner', rosterState = null, seed = 1) {
  const map = MAPS[mapIndex];
  const units = [];
  ROSTER.forEach((r, i) => {
    const saved = rosterState && rosterState[r.id];
    const spec = { ...r, x: map.players[i][0], y: map.players[i][1] };
    if (saved) {
      spec.level = saved.level; spec.xp = saved.xp; spec.kills = saved.kills;
      spec.damageDealt = saved.damageDealt; spec.stats = saved.stats;
      spec.hpNow = saved.fallen ? Math.ceil((saved.stats.hp) / 2) : saved.stats.hp;
    }
    units.push(makeUnit(spec, 'player', difficulty));
  });
  for (const e of map.enemies) units.push(makeUnit(e, 'enemy', difficulty));
  return {
    mapIndex, map, difficulty, units, turn: 1, phase: 'player',
    rng: makeRng(seed), seed, over: null, log: [],
  };
}

export const terrainAt = (state, x, y) =>
  (x < 0 || y < 0 || x >= W || y >= H) ? null : TERRAIN[state.map.grid[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const alive = (state, side) => state.units.filter(u => u.alive && u.side === side);

// Dijkstra movement range. Enemy units block passage; allies can be passed
// through but not stopped on. Returns Map key -> {x,y,cost,path:[{x,y}...]}.
export function reachable(state, unit) {
  const mov = CLASSES[unit.cls].mov;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const t = terrainAt(state, nx, ny);
      if (!t || !isFinite(t.cost)) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > mov) continue;
      const k = key(nx, ny);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Cannot end on an occupied tile (except own start).
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

export function rangeOf(state, unit, x = unit.x, y = unit.y) {
  const c = CLASSES[unit.cls];
  const t = terrainAt(state, x, y);
  const bonus = (t && t.rangeBonus && c.range[1] > 1) ? t.rangeBonus : 0;
  return [c.range[0], c.range[1] + bonus];
}
export const inRange = (state, unit, target, x = unit.x, y = unit.y) => {
  const [lo, hi] = rangeOf(state, unit, x, y);
  const d = Math.abs(x - target.x) + Math.abs(y - target.y);
  return d >= lo && d <= hi;
};

// Tiles a unit could attack/heal from any reachable tile (danger zone).
export function threatTiles(state, unit) {
  const tiles = new Set();
  const [lo, hi] = rangeOf(state, unit);
  for (const node of reachable(state, unit).values()) {
    for (let dx = -hi; dx <= hi; dx++) for (let dy = -hi; dy <= hi; dy++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < lo || d > hi) continue;
      const x = node.x + dx, y = node.y + dy;
      if (x >= 0 && y >= 0 && x < W && y < H) tiles.add(key(x, y));
    }
  }
  return tiles;
}

function strikeStats(state, att, def, ax = att.x, ay = att.y) {
  const ca = CLASSES[att.cls], cd = CLASSES[def.cls];
  const tri = triangle(ca.weapon, cd.weapon);
  const tDef = terrainAt(state, def.x, def.y) || TERRAIN['.'];
  const tAtt = terrainAt(state, ax, ay) || TERRAIN['.'];
  let dmg = att.atk + ca.mt - (ca.magic ? def.res : def.def) + tri * 2;
  if (!ca.magic) dmg -= tDef.def;
  if (ca.antiCavalry && cd.cavalry) dmg += 6;
  dmg = Math.max(0, dmg);
  const hit = clamp(
    ca.hit + att.skl * 2 + att.lck + tri * 15 + (tAtt.hitBonus && ca.range[1] > 1 ? tAtt.hitBonus : 0)
    - (def.spd * 2 + def.lck + tDef.avo), 5, 100);
  const crit = clamp(ca.crit + Math.floor(att.skl / 2) - def.lck, 0, 60);
  const strikes = att.spd - def.spd >= 4 ? 2 : 1;
  return { dmg, hit, crit, strikes, tri };
}

export function forecast(state, att, def, ax = att.x, ay = att.y) {
  const a = strikeStats(state, att, def, ax, ay);
  const canCounter = def.alive && !CLASSES[def.cls].healer &&
    inRange(state, def, { x: ax, y: ay });
  const d = canCounter ? strikeStats(state, def, att) : null;
  return { att: a, def: d, canCounter, distance: Math.abs(ax - def.x) + Math.abs(ay - def.y) };
}

export function healAmount(unit) { return 8 + unit.atk; }

// Resolve a full combat. Returns an event list for animation:
// {type:'strike', from, to, hit, crit, dmg, killed} / {type:'splash',...}
export function resolveCombat(state, att, def) {
  const events = [];
  const rng = state.rng;
  const doStrike = (a, d) => {
    const s = strikeStats(state, a, d);
    const hit = rng() * 100 < s.hit;
    const crit = hit && rng() * 100 < s.crit;
    const dmg = hit ? s.dmg * (crit ? 3 : 1) : 0;
    if (hit) {
      d.hp -= dmg;
      if (a.side === 'player') a.damageDealt += dmg;
    }
    const killed = hit && d.hp <= 0;
    if (killed) { d.hp = 0; d.alive = false; a.kills++; }
    events.push({ type: 'strike', from: a, to: d, hit, crit, dmg, killed });
    return killed;
  };
  const splash = (a, center) => {
    if (!CLASSES[a.cls].splash) return;
    for (const u of state.units) {
      if (!u.alive || u.side === a.side || u === center) continue;
      if (dist(u, center) === 1) {
        const dmg = Math.max(1, Math.floor(strikeStats(state, a, u).dmg / 2));
        u.hp -= dmg;
        if (a.side === 'player') a.damageDealt += dmg;
        const killed = u.hp <= 0;
        if (killed) { u.hp = 0; u.alive = false; a.kills++; }
        events.push({ type: 'splash', from: a, to: u, hit: true, crit: false, dmg, killed });
      }
    }
  };
  const aStrikes = strikeStats(state, att, def).strikes;
  const dStrikes = forecast(state, att, def).canCounter ? strikeStats(state, def, att).strikes : 0;
  // Order: attacker, defender counter, then follow-ups for whoever doubles.
  if (!doStrike(att, def)) splash(att, def);
  if (def.alive && dStrikes > 0 && att.alive) doStrike(def, att);
  if (att.alive && def.alive && aStrikes > 1) { if (!doStrike(att, def)) splash(att, def); }
  if (att.alive && def.alive && dStrikes > 1) doStrike(def, att);
  // XP for the player side participant(s).
  for (const u of [att, def]) {
    if (u.side !== 'player' || !u.alive) continue;
    const foe = u === att ? def : att;
    const dealt = events.filter(e => e.from === u).reduce((s, e) => s + e.dmg, 0);
    let xp = dealt > 0 ? 12 : 4;
    if (!foe.alive) xp += 28;
    if (foe.boss) xp += 20;
    events.push(...gainXp(state, u, xp));
  }
  checkEnd(state);
  return events;
}

export function resolveHeal(state, healer, target) {
  const amount = Math.min(healAmount(healer), target.maxHp - target.hp);
  target.hp += amount;
  const events = [{ type: 'heal', from: healer, to: target, hit: true, dmg: -amount, amount }];
  if (healer.side === 'player') events.push(...gainXp(state, healer, 16));
  return events;
}

export function gainXp(state, unit, xp) {
  const events = [];
  if (unit.side !== 'player' || !unit.alive) return events;
  unit.xp += xp;
  events.push({ type: 'xp', unit, xp });
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    const g = CLASSES[unit.cls].growth || {};
    const gains = {};
    for (const s of ['hp', 'atk', 'def', 'res', 'skl', 'spd', 'lck']) {
      if (state.rng() < (g[s] || 0)) { gains[s] = 1; unit[s]++; if (s === 'hp') unit.maxHp++; }
    }
    if (!Object.keys(gains).length) { gains.hp = 1; unit.hp++; unit.maxHp++; }
    unit.hp = Math.min(unit.maxHp, unit.hp + (gains.hp || 0));
    events.push({ type: 'levelup', unit, gains, level: unit.level });
  }
  return events;
}

export function checkEnd(state) {
  if (state.over) return state.over;
  const leader = state.units.find(u => u.leader);
  if (!leader.alive || alive(state, 'player').length === 0) state.over = 'defeat';
  else if (state.map.kind === 'boss' && !state.units.some(u => u.boss && u.alive)) state.over = 'victory';
  else if (alive(state, 'enemy').length === 0) state.over = 'victory';
  else if (state.map.kind === 'survive' && state.turn > state.map.surviveTurns) state.over = 'victory';
  else if (state.map.kind === 'boss' && state.turn > state.map.surviveTurns) state.over = 'victory';
  return state.over;
}

export function seize(state, unit) {
  if (state.map.kind !== 'seize' || !unit.leader) return false;
  if (state.map.grid[unit.y][unit.x] !== 'G') return false;
  state.over = 'victory';
  return true;
}

// Start-of-phase fort/gate healing.
export function phaseHealing(state, side) {
  const events = [];
  for (const u of alive(state, side)) {
    const t = terrainAt(state, u.x, u.y);
    if (t && t.heal && u.hp < u.maxHp) {
      const amount = Math.min(Math.ceil(u.maxHp * t.heal), u.maxHp - u.hp);
      u.hp += amount;
      events.push({ type: 'heal', from: u, to: u, amount, dmg: -amount, fort: true });
    }
  }
  return events;
}

// ---- Enemy AI ------------------------------------------------------------
// Returns {type:'attack'|'heal'|'move'|'wait', unit, dest:{x,y,path}, target?}
export function chooseAiAction(state, unit) {
  const reach = reachable(state, unit);
  const foes = alive(state, unit.side === 'enemy' ? 'player' : 'enemy');
  const friends = alive(state, unit.side);
  const cls = CLASSES[unit.cls];

  if (cls.healer) {
    let best = null;
    for (const node of reach.values()) {
      for (const f of friends) {
        if (f === unit || f.hp >= f.maxHp) continue;
        if (Math.abs(node.x - f.x) + Math.abs(node.y - f.y) !== 1) continue;
        const score = (f.maxHp - f.hp) + (f.boss ? 20 : 0) + (terrainAt(state, node.x, node.y)?.def || 0) * 2 - node.cost * 0.1;
        if (!best || score > best.score) best = { score, dest: node, target: f };
      }
    }
    if (best) return { type: 'heal', unit, dest: best.dest, target: best.target };
    // Drift toward the most wounded ally, else hold position.
    const wounded = friends.filter(f => f !== unit && f.hp < f.maxHp)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) return moveToward(state, unit, reach, wounded);
    return { type: 'wait', unit, dest: reach.get(key(unit.x, unit.y)) };
  }

  // Guards hold until a foe comes close or they are hurt.
  if (unit.guard && unit.hp >= unit.maxHp) {
    const near = foes.some(f => dist(f, unit) <= 5);
    if (!near) {
      // Still attack anyone already in range from here.
      const target = foes.find(f => inRange(state, unit, f));
      if (!target) return { type: 'wait', unit, dest: reach.get(key(unit.x, unit.y)) };
    }
  }

  let best = null;
  for (const node of reach.values()) {
    const terr = terrainAt(state, node.x, node.y);
    for (const foe of foes) {
      if (!inRange(state, unit, foe, node.x, node.y)) continue;
      const f = forecast(state, unit, foe, node.x, node.y);
      const expDmg = f.att.dmg * f.att.hit / 100 * f.att.strikes;
      const kill = f.att.dmg * f.att.strikes >= foe.hp ? 60 + foe.level * 4 : 0;
      const counterRisk = f.def ? f.def.dmg * f.def.hit / 100 * f.def.strikes : 0;
      const leaderBonus = foe.leader ? 12 : 0;
      const woundedBonus = (1 - foe.hp / foe.maxHp) * 12;
      let score = expDmg * 2 + kill + leaderBonus + woundedBonus - counterRisk * 1.4
        + (terr.def || 0) * 2 + (terr.avo || 0) * 0.08 - node.cost * 0.15;
      if (cls.range[0] >= 2 && f.canCounter) score -= 8; // archers dislike counters
      if (!best || score > best.score) best = { score, dest: node, target: foe };
    }
  }
  if (best && best.score > -20) return { type: 'attack', unit, dest: best.dest, target: best.target };

  // No attack available: advance on the nearest foe (preferring good terrain,
  // and for ranged units a tile at comfortable shooting distance).
  const target = foes.slice().sort((a, b) => dist(a, unit) - dist(b, unit))[0];
  if (!target) return { type: 'wait', unit, dest: reach.get(key(unit.x, unit.y)) };
  return moveToward(state, unit, reach, target);
}

function moveToward(state, unit, reach, target) {
  const cls = CLASSES[unit.cls];
  let best = null;
  for (const node of reach.values()) {
    const d = Math.abs(node.x - target.x) + Math.abs(node.y - target.y);
    const terr = terrainAt(state, node.x, node.y);
    let score = -d * 4 + (terr.def || 0) * 2 + (terr.avo || 0) * 0.08 - node.cost * 0.1;
    if (cls.range[0] >= 2) score -= Math.abs(d - 3) * 2; // keep shooting distance
    if (d === 0) score -= 100;
    if (!best || score > best.score) best = { score, dest: node };
  }
  return { type: 'move', unit, dest: best.dest };
}

// Apply an AI action instantly (used by tests / AI-vs-AI simulation).
export function applyAiAction(state, action) {
  const u = action.unit;
  u.x = action.dest.x; u.y = action.dest.y;
  let events = [];
  if (action.type === 'attack' && action.target.alive) events = resolveCombat(state, u, action.target);
  else if (action.type === 'heal' && action.target.alive) events = resolveHeal(state, u, action.target);
  u.acted = true;
  checkEnd(state);
  return events;
}

// Snapshot the roster for the next chapter / localStorage.
export function rosterSnapshot(state) {
  const out = {};
  for (const u of state.units.filter(u => u.side === 'player')) {
    out[u.id] = {
      level: u.level, xp: u.xp, kills: u.kills, damageDealt: u.damageDealt,
      fallen: !u.alive,
      stats: { hp: u.maxHp, atk: u.atk, def: u.def, res: u.res, skl: u.skl, spd: u.spd, lck: u.lck },
    };
  }
  return out;
}
