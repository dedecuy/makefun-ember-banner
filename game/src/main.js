// Ember Banner — UI, canvas art, input and animation. All rules live in engine.js.
import {
  W, H, CLASSES, TERRAIN, MAPS, DIFFICULTY, createBattle, reachable, threatTiles,
  forecast, resolveCombat, resolveHeal, gainXp, checkEnd, seize, phaseHealing,
  chooseAiAction, rosterSnapshot, terrainAt, unitAt, alive, inRange, healAmount,
  key, dist, clamp,
} from './engine.js';
import { ensureAudio, sfx, setMuted, isMuted } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const TILE = 66, BX = 18, BY = 86, SIDE_X = 826;
const params = new URLSearchParams(location.search);
const seedBase = parseInt(params.get('seed') || '7', 10) || 7;

const G = {
  screen: 'title', time: 0, mouse: { x: -99, y: -99 }, buttons: [],
  difficulty: 'banner', mapIndex: 0, roster: null,
  stats: { turns: 0, lost: 0, kills: 0 },
  battle: null, cursor: { x: 1, y: 3 }, selected: null, reach: null,
  mode: 'idle', menu: [], menuIndex: 0, targets: [], targetKind: null,
  forecastPair: null, danger: false, busy: false, banner: null,
  floaters: [], particles: [], projectiles: [], levelup: null,
  movedFrom: null, hoverUnit: null, message: '', save: loadSave(),
  victoryInfo: null, facing: new Map(), displayHp: new Map(), flash: new Map(),
  shake: new Map(), lunge: new Map(), fade: new Map(),
};

function loadSave() {
  try { return JSON.parse(localStorage.getItem('ember-banner-save') || 'null'); }
  catch (e) { return null; }
}
function persist() {
  try {
    localStorage.setItem('ember-banner-save', JSON.stringify({
      mapIndex: G.mapIndex, difficulty: G.difficulty, roster: G.roster, stats: G.stats,
    }));
  } catch (e) { /* private mode */ }
  G.save = loadSave();
}

// ---------- small helpers ----------
const px = x => BX + x * TILE, py = y => BY + y * TILE;
const cx = x => px(x) + TILE / 2, cy = y => py(y) + TILE / 2;
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, fill = 'rgba(26,17,34,0.92)', stroke = '#8a6238') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(x, y, w, h, 12); ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  rr(x, y, w, h, 12); ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
  rr(x + 4, y + 4, w - 8, h - 8, 9); ctx.strokeStyle = 'rgba(255,190,110,.22)'; ctx.lineWidth = 1; ctx.stroke();
}
function text(str, x, y, size = 16, color = '#f3e6cf', align = 'left', weight = '400', font = 'Georgia, serif') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, lh, size = 16, color = '#f3e6cf', align = 'left') {
  ctx.font = `400 ${size}px Georgia, serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(line, x, yy, size, color, align); line = w; yy += lh;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(line, x, yy, size, color, align);
  return yy + lh;
}
function button(x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const dis = opts.disabled;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (dis) { grad.addColorStop(0, '#3a3340'); grad.addColorStop(1, '#2a2430'); }
  else if (opts.primary) { grad.addColorStop(0, hover ? '#ffb35c' : '#f08a3c'); grad.addColorStop(1, hover ? '#e06a1e' : '#c2510f'); }
  else { grad.addColorStop(0, hover ? '#5a4258' : '#46334a'); grad.addColorStop(1, hover ? '#43304a' : '#33253c'); }
  rr(x, y, w, h, 9); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = dis ? '#554c5e' : (opts.primary ? '#ffd9a0' : '#9a744a'); ctx.lineWidth = 1.4; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 16, dis ? '#8d8496' : (opts.primary ? '#2a1404' : '#f6e8d2'), 'center', '700');
  if (!dis) G.buttons.push({ x, y, w, h, action });
  return hover;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function floater(x, y, str, color = '#fff', size = 22) {
  G.floaters.push({ x, y, str, color, size, t: 0 });
}
function burst(x, y, color, n = 16, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.5 + Math.random() * 0.5, color, r: 2 + Math.random() * 3 });
  }
}
async function showBanner(str, sub = '', color = '#ffd9a0') {
  G.banner = { str, sub, color, t: 0 };
  await wait(1150);
  G.banner = null;
}

// ---------- campaign flow ----------
function newCampaign(difficulty) {
  G.difficulty = difficulty; G.mapIndex = 0; G.roster = null;
  G.stats = { turns: 0, lost: 0, kills: 0 };
  startChapter(0);
}
function continueCampaign() {
  const s = G.save; if (!s) return;
  G.difficulty = s.difficulty || 'banner'; G.roster = s.roster; G.stats = s.stats || G.stats;
  startChapter(Math.min(s.mapIndex || 0, MAPS.length - 1));
}
function startChapter(i) {
  G.mapIndex = i;
  G.battle = createBattle(i, G.difficulty, G.roster, seedBase + i * 131);
  G.selected = null; G.mode = 'idle'; G.danger = false; G.busy = false;
  G.floaters = []; G.particles = []; G.levelup = null;
  G.displayHp.clear(); G.fade.clear();
  for (const u of G.battle.units) { G.displayHp.set(u.uid, u.hp); G.facing.set(u.uid, u.side === 'player' ? 1 : -1); }
  const leader = G.battle.units.find(u => u.leader);
  G.cursor = { x: leader.x, y: leader.y };
  G.message = '';
  G.screen = 'intro';
  persist();
}
async function beginBattle() {
  G.screen = 'battle';
  ensureAudio(); sfx.phase();
  await showBanner('Player Phase', G.battle.map.objective);
}
function chapterWon() {
  const b = G.battle;
  G.stats.turns += b.turn;
  const fallen = b.units.filter(u => u.side === 'player' && !u.alive).length;
  G.stats.lost += fallen;
  G.stats.kills += b.units.filter(u => u.side === 'player').reduce((s, u) => s + u.kills, 0);
  G.roster = rosterSnapshot(b);
  const mvp = b.units.filter(u => u.side === 'player')
    .slice().sort((a, c) => c.kills - a.kills || c.damageDealt - a.damageDealt)[0];
  G.victoryInfo = { turns: b.turn, fallen, mvp, final: G.mapIndex >= MAPS.length - 1 };
  if (!G.victoryInfo.final) G.mapIndex++;
  persist();
  sfx.victory();
  G.screen = G.victoryInfo.final ? 'complete' : 'victory';
}
function chapterLost() { sfx.defeat(); G.screen = 'defeat'; }

// ---------- battle interaction ----------
function selectUnit(u) {
  G.selected = u; G.mode = 'selected'; G.movedFrom = null;
  G.reach = reachable(G.battle, u);
  G.cursor = { x: u.x, y: u.y };
  sfx.select();
}
function deselect() {
  G.selected = null; G.mode = 'idle'; G.reach = null; G.menu = []; G.targets = [];
}
function attackTargets(u) {
  if (CLASSES[u.cls].healer) return [];
  return alive(G.battle, 'enemy').filter(e => inRange(G.battle, u, e));
}
function healTargets(u) {
  if (!CLASSES[u.cls].healer) return [];
  return alive(G.battle, 'player').filter(f => f !== u && f.hp < f.maxHp && dist(f, u) === 1);
}
function openMenu() {
  const u = G.selected, b = G.battle;
  G.menu = [];
  if (attackTargets(u).length) G.menu.push({ label: 'Attack', act: () => startTarget('attack') });
  if (healTargets(u).length) G.menu.push({ label: 'Heal', act: () => startTarget('heal') });
  if (b.map.kind === 'seize' && u.leader && b.map.grid[u.y][u.x] === 'G')
    G.menu.push({ label: 'Seize Gate!', act: doSeize });
  if (u.items > 0 && u.hp < u.maxHp) G.menu.push({ label: `Vulnery ×${u.items} (+12)`, act: useItem });
  G.menu.push({ label: 'Wait', act: finishUnit });
  G.menuIndex = 0; G.mode = 'menu';
}
function startTarget(kind) {
  G.targetKind = kind;
  G.targets = kind === 'attack' ? attackTargets(G.selected) : healTargets(G.selected);
  G.mode = 'target';
  if (G.targets[0]) G.cursor = { x: G.targets[0].x, y: G.targets[0].y };
  sfx.select();
}
async function moveUnitAlong(u, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    G.facing.set(u.uid, to.x > from.x ? 1 : to.x < from.x ? -1 : G.facing.get(u.uid));
    const t0 = performance.now();
    await new Promise(res => {
      const stepFn = now => {
        const t = Math.min(1, (now - t0) / 130);
        u._rx = from.x + (to.x - from.x) * t;
        u._ry = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 0.12;
        if (t < 1) requestAnimationFrame(stepFn); else res();
      };
      requestAnimationFrame(stepFn);
    });
    u.x = to.x; u.y = to.y;
  }
  u._rx = u.x; u._ry = u.y;
}
async function clickTile(x, y) {
  const b = G.battle;
  if (G.busy || b.phase !== 'player' || b.over) return;
  G.cursor = { x, y };
  const u = unitAt(b, x, y);
  if (G.mode === 'idle') {
    if (u && u.side === 'player' && !u.acted) selectUnit(u);
    else if (u) { G.hoverUnit = u; sfx.select(); }
    return;
  }
  if (G.mode === 'selected') {
    const sel = G.selected;
    if (u === sel) { openMenu(); return; }
    if (u && u.side === 'player' && !u.acted) { selectUnit(u); return; }
    const node = G.reach.get(key(x, y));
    if (node) {
      G.busy = true;
      G.movedFrom = { x: sel.x, y: sel.y };
      await moveUnitAlong(sel, node.path);
      G.busy = false;
      openMenu();
    } else { sfx.cancel(); }
    return;
  }
  if (G.mode === 'target') {
    const t = G.targets.find(t2 => t2.x === x && t2.y === y);
    if (!t) { sfx.cancel(); return; }
    if (G.targetKind === 'heal') { await doHeal(t); return; }
    G.forecastPair = { att: G.selected, def: t };
    G.mode = 'forecast';
    sfx.select();
    return;
  }
}
function cancel() {
  if (G.busy) return;
  if (G.mode === 'forecast') { G.mode = 'target'; sfx.cancel(); }
  else if (G.mode === 'target') { openMenu(); sfx.cancel(); }
  else if (G.mode === 'menu') {
    const u = G.selected;
    if (G.movedFrom && (u.x !== G.movedFrom.x || u.y !== G.movedFrom.y)) {
      u.x = G.movedFrom.x; u.y = G.movedFrom.y; u._rx = u.x; u._ry = u.y;
      G.movedFrom = null;
      G.reach = reachable(G.battle, u);
      G.mode = 'selected';
      G.message = 'Move undone.';
    } else deselect();
    sfx.cancel();
  } else if (G.mode === 'selected') { deselect(); sfx.cancel(); }
}
async function doSeize() {
  const u = G.selected;
  u.acted = true; deselect();
  if (seize(G.battle, u)) {
    sfx.seize(); burst(cx(u.x), cy(u.y), '#ffd35c', 42, 140);
    await wait(900);
    chapterWon();
  }
}
async function useItem() {
  const u = G.selected;
  u.items--;
  const amt = Math.min(12, u.maxHp - u.hp);
  u.hp += amt;
  sfx.heal(); floater(cx(u.x), cy(u.y) - 34, '+' + amt, '#8dff9a', 24);
  burst(cx(u.x), cy(u.y), '#8dff9a', 18, 70);
  await animateHp(u);
  finishUnit();
}
async function doHeal(target) {
  G.busy = true;
  const healer = G.selected;
  const events = resolveHeal(G.battle, healer, target);
  await playEvents(events);
  healer.acted = true; deselect(); G.busy = false;
  afterPlayerAction();
}
async function confirmForecast() {
  const { att, def } = G.forecastPair;
  G.mode = 'anim'; G.busy = true;
  const events = resolveCombat(G.battle, att, def);
  await playEvents(events);
  att.acted = true;
  deselect(); G.busy = false;
  afterPlayerAction();
}
function finishUnit() {
  if (G.selected) G.selected.acted = true;
  deselect();
  afterPlayerAction();
}
function afterPlayerAction() {
  const b = G.battle;
  if (checkEnd(b)) {
    setTimeout(() => { b.over === 'victory' ? chapterWon() : chapterLost(); }, 500);
    return;
  }
  if (alive(b, 'player').every(u => u.acted)) endTurn();
}
async function animateHp(u) {
  const from = G.displayHp.get(u.uid) ?? u.hp, to = u.hp;
  const t0 = performance.now();
  await new Promise(res => {
    const f = now => {
      const t = Math.min(1, (now - t0) / 320);
      G.displayHp.set(u.uid, from + (to - from) * t);
      if (t < 1) requestAnimationFrame(f); else res();
    };
    requestAnimationFrame(f);
  });
}
const WEAPON_SFX = { sword: 'sword', spear: 'spear', axe: 'axe', bow: 'bow', tome: 'fire', staff: 'heal' };
async function playEvents(events) {
  for (const e of events) {
    if (e.type === 'strike' || e.type === 'splash') {
      const a = e.from, d = e.to;
      G.facing.set(a.uid, d.x >= a.x ? 1 : -1);
      const w = CLASSES[a.cls].weapon;
      if (e.type === 'strike') {
        sfx[WEAPON_SFX[w]]();
        if (w === 'bow' || w === 'tome') {
          G.projectiles.push({ x0: cx(a._rx ?? a.x), y0: cy(a._ry ?? a.y) - 18, x1: cx(d.x), y1: cy(d.y) - 16, t: 0, kind: w });
          await wait(240);
        } else {
          G.lunge.set(a.uid, { dx: Math.sign(d.x - a.x) * 20, dy: Math.sign(d.y - a.y) * 14, t: 0 });
          await wait(200);
        }
      }
      if (!e.hit) { sfx.miss(); floater(cx(d.x), cy(d.y) - 40, 'MISS', '#cfd8ff', 20); }
      else {
        if (e.crit) { sfx.crit(); floater(cx(d.x), cy(d.y) - 58, 'CRIT!', '#ffd35c', 24); }
        else sfx.hurt();
        floater(cx(d.x), cy(d.y) - 40, String(e.dmg), e.crit ? '#ffd35c' : '#ffffff', e.crit ? 30 : 24);
        G.flash.set(d.uid, 1); G.shake.set(d.uid, 1);
        burst(cx(d.x), cy(d.y) - 14, w === 'tome' ? '#ff9a3c' : '#ffd9a0', e.crit ? 30 : 16, 110);
      }
      await animateHp(d);
      if (e.killed) {
        sfx.death();
        floater(cx(d.x), cy(d.y) - 66, d.name + ' falls!', '#ff9a8a', 19);
        burst(cx(d.x), cy(d.y) - 10, '#b8a8d8', 30, 90);
        G.fade.set(d.uid, 0);
        await wait(520);
      } else await wait(170);
    } else if (e.type === 'heal') {
      sfx.heal();
      floater(cx(e.to.x), cy(e.to.y) - 40, '+' + e.amount, '#8dff9a', 24);
      burst(cx(e.to.x), cy(e.to.y) - 8, '#8dff9a', 18, 60);
      await animateHp(e.to);
      await wait(200);
    } else if (e.type === 'xp') {
      floater(cx(e.unit.x), cy(e.unit.y) - 62, '+' + e.xp + ' XP', '#aee2ff', 16);
      await wait(160);
    } else if (e.type === 'levelup') {
      sfx.levelup();
      burst(cx(e.unit.x), cy(e.unit.y) - 16, '#ffd35c', 40, 130);
      G.levelup = e;
      await wait(1750);
      G.levelup = null;
    }
  }
}
async function endTurn() {
  const b = G.battle;
  if (G.busy || b.phase !== 'player' || b.over) return;
  deselect(); G.busy = true;
  b.phase = 'enemy';
  sfx.enemyPhase();
  await showBanner('Enemy Phase', 'Turn ' + b.turn, '#ff9a8a');
  const healEvents = phaseHealing(b, 'enemy');
  if (healEvents.length) await playEvents(healEvents);
  const order = alive(b, 'enemy').slice().sort((a, c) => c.spd - a.spd);
  for (const u of order) {
    if (!u.alive || b.over) continue;
    G.cursor = { x: u.x, y: u.y };
    await wait(240);
    const action = chooseAiAction(b, u);
    if (action.dest && (action.dest.x !== u.x || action.dest.y !== u.y))
      await moveUnitAlong(u, action.dest.path);
    if (action.type === 'attack' && action.target.alive) {
      const events = resolveCombat(b, u, action.target);
      await playEvents(events);
    } else if (action.type === 'heal' && action.target.alive) {
      await playEvents(resolveHeal(b, u, action.target));
    }
    u.acted = true;
    if (checkEnd(b)) break;
    await wait(140);
  }
  if (b.over) {
    G.busy = false;
    await wait(500);
    b.over === 'victory' ? chapterWon() : chapterLost();
    return;
  }
  b.turn++;
  if (checkEnd(b) === 'victory') { // survived the pyre
    G.busy = false;
    await showBanner('Dawn Relief!', 'The banner holds until morning.');
    chapterWon();
    return;
  }
  b.phase = 'player';
  for (const u of b.units) u.acted = false;
  const heal2 = phaseHealing(b, 'player');
  sfx.phase();
  await showBanner('Player Phase', 'Turn ' + b.turn + ' — ' + b.map.objective);
  if (heal2.length) await playEvents(heal2);
  G.busy = false;
  const first = alive(b, 'player')[0];
  if (first) G.cursor = { x: first.x, y: first.y };
}

// ---------- terrain & unit art ----------
function drawTile(x, y) {
  const b = G.battle, ch = b.map.grid[y][x];
  const X = px(x), Y = py(y), h1 = hash(x, y), h2 = hash(x, y, 3);
  const grass = ['#5d7d3c', '#648544', '#56753a', '#6b8c47'][(h1 * 4) | 0];
  ctx.fillStyle = grass; ctx.fillRect(X, Y, TILE, TILE);
  // texture speckles + grass tufts
  ctx.fillStyle = 'rgba(255,255,220,.10)';
  for (let i = 0; i < 5; i++) ctx.fillRect(X + hash(x, y, i + 7) * 60, Y + hash(x, y, i + 13) * 60, 3, 2);
  ctx.strokeStyle = 'rgba(30,55,20,.45)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const gx = X + 8 + hash(x, y, i + 21) * 50, gy = Y + 14 + hash(x, y, i + 31) * 44;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8); ctx.stroke();
  }
  if (h2 > 0.86 && ch === '.') { // wildflowers
    ctx.fillStyle = h1 > .5 ? '#ffd9ec' : '#fff3b0';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(X + 12 + hash(x, y, i + 41) * 42, Y + 12 + hash(x, y, i + 51) * 42, 2.4, 0, 7); ctx.fill(); }
  }
  if (ch === '=') {
    ctx.fillStyle = '#c9ad7d'; rr(X + 3, Y + 8, TILE - 6, TILE - 16, 10); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,55,.5)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(X + 10 + hash(x, y, i + 61) * 46, Y + 16 + hash(x, y, i + 71) * 34, 4, 2.6, h1, 0, 7); ctx.fill(); }
  }
  if (ch === '~' || ch === 'B') {
    const g = ctx.createLinearGradient(X, Y, X, Y + TILE);
    g.addColorStop(0, '#2e6ea8'); g.addColorStop(1, '#1d4e7d');
    ctx.fillStyle = g; ctx.fillRect(X, Y, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = Y + 14 + i * 20 + Math.sin(G.time * 1.6 + x * 1.3 + i * 2) * 2.5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) ctx.lineTo(X + 6 + s * 13.5, wy + Math.sin(G.time * 2.4 + s * 1.7 + y) * 2.2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.20)';
    ctx.fillRect(X + hash(x, y, 81) * 44, Y + 8 + hash(x, y, 91) * 44, 12, 2.4);
  }
  if (ch === 'B') {
    ctx.fillStyle = '#8a6238'; rr(X + 2, Y + 10, TILE - 4, TILE - 20, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(60,38,18,.65)'; ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(X + i * TILE / 5, Y + 11); ctx.lineTo(X + i * TILE / 5, Y + TILE - 11); ctx.stroke(); }
    ctx.fillStyle = '#6e4c28'; ctx.fillRect(X + 2, Y + 8, TILE - 4, 5); ctx.fillRect(X + 2, Y + TILE - 13, TILE - 4, 5);
  }
  if (ch === 'H') {
    ctx.fillStyle = '#a8895a';
    ctx.beginPath(); ctx.ellipse(cx(x), cy(y) + 12, 29, 20, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#bfa06e';
    ctx.beginPath(); ctx.ellipse(cx(x) - 4, cy(y) + 8, 21, 14, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(X + 16 + hash(x, y, i + 101) * 34, Y + 34 + hash(x, y, i + 111) * 18, 5, 3.6, 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(90,65,35,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx(x), cy(y) + 14, 17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }
  if (ch === 'F') {
    ctx.fillStyle = 'rgba(24,48,26,.35)'; ctx.beginPath(); ctx.ellipse(cx(x), cy(y) + 18, 28, 10, 0, 0, 7); ctx.fill();
    const trees = [[-15, 4, 1], [13, -2, 1.15], [0, 12, .85]];
    for (const [ox, oy, s] of trees) {
      const tx = cx(x) + ox, ty = cy(y) + oy;
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 2.4 * s, ty + 8 * s, 4.8 * s, 10 * s);
      for (let i = 0; i < 3; i++) {
        const wdt = (17 - i * 4.4) * s, top = ty - (24 - i * 9) * s;
        ctx.fillStyle = ['#2c5a30', '#356b38', '#3f7d40'][i];
        ctx.beginPath(); ctx.moveTo(tx - wdt, top + 16 * s); ctx.lineTo(tx, top); ctx.lineTo(tx + wdt, top + 16 * s); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,220,150,.35)';
      ctx.beginPath(); ctx.arc(tx - 4 * s, ty - 12 * s, 2, 0, 7); ctx.fill();
    }
  }
  if (ch === 'T' || ch === 'G' || ch === '#') {
    ctx.fillStyle = '#7d7f8c'; ctx.fillRect(X, Y, TILE, TILE);
    ctx.strokeStyle = 'rgba(40,42,55,.55)'; ctx.lineWidth = 1.6;
    for (let r = 0; r < 4; r++) {
      ctx.beginPath(); ctx.moveTo(X, Y + r * 16.5); ctx.lineTo(X + TILE, Y + r * 16.5); ctx.stroke();
      for (let cix = 0; cix < 3; cix++) {
        const vx = X + ((cix + (r % 2) * .5) * 22) % TILE;
        ctx.beginPath(); ctx.moveTo(vx, Y + r * 16.5); ctx.lineTo(vx, Y + r * 16.5 + 16.5); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(X, Y, TILE, 7);
  }
  if (ch === '#') {
    ctx.fillStyle = '#5d5f6e';
    for (let i = 0; i < 4; i++) ctx.fillRect(X + 3 + i * 16.5, Y + 2, 11, 13);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(X, Y + TILE - 12, TILE, 12);
  }
  if (ch === 'T') {
    ctx.fillStyle = '#5d5f6e';
    for (let i = 0; i < 4; i++) ctx.fillRect(X + 3 + i * 16.5, Y + 2, 11, 11);
    // ember banner on a pole
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx(x), Y + 52); ctx.lineTo(cx(x), Y + 10); ctx.stroke();
    const wav = Math.sin(G.time * 3 + x) * 2;
    ctx.fillStyle = '#e06a1e';
    ctx.beginPath(); ctx.moveTo(cx(x), Y + 11); ctx.lineTo(cx(x) + 19, Y + 15 + wav); ctx.lineTo(cx(x), Y + 23); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd35c'; ctx.beginPath(); ctx.arc(cx(x) + 6, Y + 16 + wav * .4, 3, 0, 7); ctx.fill();
  }
  if (ch === 'G') {
    ctx.fillStyle = '#3a2c22'; rr(X + 14, Y + 12, TILE - 28, TILE - 12, 16); ctx.fill();
    ctx.strokeStyle = '#23232c'; ctx.lineWidth = 3.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(X + 20 + i * 9, Y + 16); ctx.lineTo(X + 20 + i * 9, Y + TILE - 4); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(X + 15, Y + 34); ctx.lineTo(X + TILE - 15, Y + 34); ctx.stroke();
    for (const bx of [X + 8, X + TILE - 8]) { // braziers
      const fl = 1 + Math.sin(G.time * 9 + bx) * .22;
      const g = ctx.createRadialGradient(bx, Y + 22, 1, bx, Y + 22, 15 * fl);
      g.addColorStop(0, 'rgba(255,220,140,.95)'); g.addColorStop(.5, 'rgba(255,130,40,.65)'); g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, Y + 22, 15 * fl, 0, 7); ctx.fill();
      ctx.fillStyle = '#2c2c34'; ctx.fillRect(bx - 4, Y + 26, 8, 12);
    }
    text('SEIZE', cx(x), Y + TILE - 7, 10, '#ffd35c', 'center', '700');
  }
  ctx.strokeStyle = 'rgba(20,26,18,.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(X + .5, Y + .5, TILE - 1, TILE - 1);
}

const PALETTES = {
  player: { main: '#e07a2e', dark: '#9c4a12', cloak: '#1f6f6b', trim: '#ffd35c', skin: '#f2c79b' },
  enemy: { main: '#7a4a8c', dark: '#4c2c5e', cloak: '#3a2c4e', trim: '#c8b8e8', skin: '#d8b090' },
};
function drawUnit(u) {
  const b = G.battle;
  const rx = u._rx ?? u.x, ry = u._ry ?? u.y;
  let X = cx(rx), Y = cy(ry);
  const lunge = G.lunge.get(u.uid);
  if (lunge) { const s = Math.sin(Math.min(1, lunge.t) * Math.PI); X += lunge.dx * s; Y += lunge.dy * s; }
  const shake = G.shake.get(u.uid) || 0;
  if (shake > 0) X += Math.sin(G.time * 70 + u.uid) * 3.4 * shake;
  const fade = u.alive ? 1 : Math.max(0, 1 - (G.fade.get(u.uid) ?? 1));
  if (!u.alive && fade <= 0) return;
  const p = PALETTES[u.side];
  const f = G.facing.get(u.uid) || 1;
  const bob = u.acted && u.side === 'player' ? 0 : Math.sin(G.time * 2.6 + u.uid * 1.7) * 1.6;
  const scale = u.boss ? 1.22 : (u.cls === 'brute' ? 1.12 : 1);
  ctx.save();
  ctx.globalAlpha = fade;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(X, Y + 24, 19 * scale, 6.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? 'rgba(255,170,70,.9)' : 'rgba(210,120,255,.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(X, Y + 24, 19 * scale, 6.5, 0, 0, 7); ctx.stroke();
  ctx.translate(X, Y + bob); ctx.scale(f * scale, scale);
  const cls = u.cls;
  if (cls === 'rider') { // horse
    ctx.fillStyle = '#4e3a2e';
    ctx.beginPath(); ctx.ellipse(-2, 12, 20, 9, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, 3, 8, 5.5, -.6, 0, 7); ctx.fill(); // neck/head
    ctx.fillStyle = '#2c2018';
    for (const lx of [-15, -7, 7, 14]) ctx.fillRect(lx, 17, 4, 11);
    ctx.strokeStyle = '#2c2018'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-20, 8); ctx.quadraticCurveTo(-27, 16, -24, 25); ctx.stroke();
    ctx.fillStyle = p.main; ctx.fillRect(-9, 3, 15, 8); // saddle cloth
  }
  const baseY = cls === 'rider' ? -2 : 22;
  // cloak / body
  ctx.fillStyle = p.cloak;
  ctx.beginPath();
  ctx.moveTo(-11, baseY); ctx.quadraticCurveTo(-13, baseY - 24, -5, baseY - 30);
  ctx.lineTo(6, baseY - 30); ctx.quadraticCurveTo(13, baseY - 22, 11, baseY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.main;
  ctx.beginPath();
  ctx.moveTo(-8, baseY); ctx.quadraticCurveTo(-9, baseY - 20, -4, baseY - 27);
  ctx.lineTo(5, baseY - 27); ctx.quadraticCurveTo(10, baseY - 18, 8, baseY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.trim; ctx.fillRect(-8, baseY - 13, 16, 3); // belt/sash
  // head
  ctx.fillStyle = p.dark;
  ctx.beginPath(); ctx.arc(-8, baseY - 25, 5, 0, 7); ctx.arc(9, baseY - 25, 5, 0, 7); ctx.fill();
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(1, baseY - 35, 7.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1c14';
  ctx.beginPath(); ctx.arc(-1.6, baseY - 35, 1.15, 0, 7); ctx.arc(4.2, baseY - 35, 1.15, 0, 7); ctx.fill();
  // class headgear + weapon
  ctx.lineCap = 'round';
  if (cls === 'blade' || cls === 'raider') {
    ctx.fillStyle = p.dark; ctx.beginPath(); ctx.arc(1, baseY - 38, 7.8, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, baseY - 16); ctx.lineTo(24, baseY - 34); ctx.stroke();
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, baseY - 13); ctx.lineTo(12, baseY - 19); ctx.stroke();
  } else if (cls === 'spear' || cls === 'lancer') {
    ctx.fillStyle = '#9aa2ae'; ctx.beginPath(); ctx.arc(1, baseY - 37, 8, Math.PI, 0); ctx.fill();
    ctx.fillRect(-7, baseY - 38, 16, 3.4);
    ctx.strokeStyle = '#7a5636'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(13, baseY + 2); ctx.lineTo(16, baseY - 52); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(13.4, baseY - 50); ctx.lineTo(16, baseY - 61); ctx.lineTo(18.6, baseY - 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.main; rr(-16, baseY - 26, 10, 17, 4); ctx.fill();
    ctx.strokeStyle = p.trim; ctx.lineWidth = 1.6; rr(-16, baseY - 26, 10, 17, 4); ctx.stroke();
  } else if (cls === 'archer' || cls === 'bowman') {
    ctx.fillStyle = '#3f6b35'; ctx.beginPath(); ctx.arc(1, baseY - 38, 7.8, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-7, baseY - 38); ctx.lineTo(10, baseY - 38); ctx.lineTo(2, baseY - 46); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5636'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(15, baseY - 22, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(15 + 15 * Math.cos(-1.25), baseY - 22 + 15 * Math.sin(-1.25));
    ctx.lineTo(15 + 15 * Math.cos(1.25), baseY - 22 + 15 * Math.sin(1.25)); ctx.stroke();
  } else if (cls === 'mage' || cls === 'hexer') {
    ctx.fillStyle = cls === 'mage' ? '#8c3a1e' : '#33244a';
    ctx.beginPath(); ctx.moveTo(-9, baseY - 40); ctx.lineTo(3, baseY - 60); ctx.lineTo(11, baseY - 40); ctx.closePath(); ctx.fill();
    ctx.fillRect(-11, baseY - 42, 24, 3.6);
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(13, baseY + 2); ctx.lineTo(15, baseY - 40); ctx.stroke();
    const glow = ctx.createRadialGradient(15, baseY - 45, 1, 15, baseY - 45, 11);
    glow.addColorStop(0, 'rgba(255,230,160,1)'); glow.addColorStop(.45, 'rgba(255,140,50,.8)'); glow.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(15, baseY - 45, 11, 0, 7); ctx.fill();
  } else if (cls === 'mender' || cls === 'cultist') {
    ctx.fillStyle = cls === 'mender' ? '#e8ddc4' : '#4c2c5e';
    ctx.beginPath(); ctx.arc(1, baseY - 36, 9.4, Math.PI * .95, Math.PI * 2.05); ctx.lineTo(9, baseY - 26); ctx.lineTo(-7, baseY - 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(13, baseY + 2); ctx.lineTo(14, baseY - 42); ctx.stroke();
    ctx.fillStyle = cls === 'mender' ? '#8dff9a' : '#c89aff';
    ctx.beginPath(); ctx.arc(14, baseY - 46, 4.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(14, baseY - 50); ctx.lineTo(14, baseY - 42); ctx.moveTo(10, baseY - 46); ctx.lineTo(18, baseY - 46); ctx.stroke();
  } else if (cls === 'brute' || cls === 'warden') {
    ctx.fillStyle = '#565b68'; ctx.beginPath(); ctx.arc(1, baseY - 37, 8.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 3.2; // horns
    ctx.beginPath(); ctx.moveTo(-6, baseY - 42); ctx.quadraticCurveTo(-14, baseY - 48, -13, baseY - 56); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, baseY - 42); ctx.quadraticCurveTo(16, baseY - 48, 15, baseY - 56); ctx.stroke();
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(10, baseY - 8); ctx.lineTo(22, baseY - 38); ctx.stroke();
    ctx.fillStyle = u.boss ? '#ff8a3c' : '#b9c1cc';
    ctx.beginPath(); ctx.moveTo(22, baseY - 40); ctx.quadraticCurveTo(34, baseY - 34, 30, baseY - 20);
    ctx.quadraticCurveTo(25, baseY - 27, 20, baseY - 26); ctx.closePath(); ctx.fill();
    if (u.boss) {
      const fl = ctx.createRadialGradient(27, baseY - 32, 1, 27, baseY - 32, 15);
      fl.addColorStop(0, 'rgba(255,220,140,.9)'); fl.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(27, baseY - 32, 15, 0, 7); ctx.fill();
    }
  } else if (cls === 'rider') {
    ctx.fillStyle = '#565b68'; ctx.beginPath(); ctx.arc(1, baseY - 37, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c2510f'; ctx.fillRect(-1, baseY - 50, 4, 9); // plume
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(10, baseY - 14); ctx.lineTo(25, baseY - 28); ctx.stroke();
  }
  if (u.leader) { // little banner on her back
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-9, baseY - 6); ctx.lineTo(-12, baseY - 46); ctx.stroke();
    const wav = Math.sin(G.time * 4) * 2;
    ctx.fillStyle = '#e06a1e';
    ctx.beginPath(); ctx.moveTo(-12, baseY - 46); ctx.lineTo(-26, baseY - 42 + wav); ctx.lineTo(-12, baseY - 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd35c'; ctx.beginPath(); ctx.arc(-17, baseY - 40 + wav * .4, 2.6, 0, 7); ctx.fill();
  }
  ctx.restore();
  // flash overlay
  const fl = G.flash.get(u.uid) || 0;
  if (fl > 0) {
    ctx.save(); ctx.globalAlpha = fl * .55; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(X, Y - 8, 17, 26, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  if (u.acted && u.side === 'player' && b.phase === 'player') {
    ctx.save(); ctx.globalAlpha = .30; ctx.fillStyle = '#14101e';
    ctx.beginPath(); ctx.ellipse(X, Y - 4, 16, 25, 0, 0, 7); ctx.fill(); ctx.restore();
    text('✓', X + 15, Y - 34, 15, '#b8f0b0', 'center', '700');
  }
  // HP bar + level badge
  const dh = clamp(G.displayHp.get(u.uid) ?? u.hp, 0, u.maxHp);
  const bw = 44, bx2 = X - bw / 2, by2 = Y + 29;
  ctx.fillStyle = 'rgba(10,8,16,.78)'; rr(bx2 - 1.5, by2 - 1.5, bw + 3, 8.5, 3); ctx.fill();
  const frac = dh / u.maxHp;
  ctx.fillStyle = frac > .5 ? '#69d66b' : frac > .25 ? '#ffb35c' : '#ff6b5c';
  if (frac > 0) { rr(bx2, by2, bw * frac, 5.5, 2.5); ctx.fill(); }
  ctx.fillStyle = u.side === 'player' ? '#8c4a12' : '#4c2c5e';
  ctx.beginPath(); ctx.arc(bx2 - 6, by2 + 2.5, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 1.2; ctx.stroke();
  text(String(u.level), bx2 - 6, by2 + 3.5, 10.5, '#fff', 'center', '700');
  if (u.boss) text('★ BOSS', X, Y - 52, 12, '#ffd35c', 'center', '700');
}

// ---------- board & sidebar ----------
function drawBackdrop() {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#2c1c38'); g.addColorStop(.45, '#1e1428'); g.addColorStop(1, '#130c1a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  // drifting embers
  for (let i = 0; i < 42; i++) {
    const ex = (hash(i, 7) * 1280 + G.time * (6 + hash(i, 9) * 14)) % 1280;
    const ey = 720 - ((hash(i, 11) * 720 + G.time * (10 + hash(i, 13) * 22)) % 720);
    ctx.fillStyle = `rgba(255,${140 + (hash(i, 15) * 80) | 0},60,${.14 + hash(i, 17) * .3})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1 + hash(i, 19) * 2.2, 0, 7); ctx.fill();
  }
}
function drawTopBar() {
  const b = G.battle;
  panel(14, 10, 1252, 62, 'rgba(24,15,32,0.94)');
  // banner mark
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(44, 62); ctx.lineTo(44, 20); ctx.stroke();
  const wav = Math.sin(G.time * 3.4) * 2.4;
  ctx.fillStyle = '#e06a1e';
  ctx.beginPath(); ctx.moveTo(44, 21); ctx.lineTo(76, 27 + wav); ctx.lineTo(44, 38); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd35c'; ctx.beginPath(); ctx.arc(55, 28 + wav * .4, 4, 0, 7); ctx.fill();
  text('EMBER BANNER', 88, 32, 25, '#ffd9a0', 'left', '700');
  text(b ? b.map.title : '', 88, 56, 14.5, '#cbb894');
  if (b) {
    text('Objective: ' + b.map.objective, 640, 32, 16.5, '#f3e6cf', 'center', '700');
    const left = alive(b, 'enemy').length, mine = alive(b, 'player').length;
    text(`Turn ${b.turn}${b.map.surviveTurns ? ' / hold to ' + (b.map.surviveTurns + 1) : ''} · ${b.phase === 'player' ? 'Player' : 'Enemy'} phase · Banner ${mine} vs Foe ${left} · ${DIFFICULTY[G.difficulty].label}`,
      640, 56, 14.5, '#cbb894', 'center');
  }
  button(1130, 22, 118, 38, isMuted() ? '♪ Sound: Off' : '♪ Sound: On', () => { ensureAudio(); setMuted(!isMuted()); }, { size: 14 });
}
function drawBoard() {
  const b = G.battle;
  // frame + sky glow behind board
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 22;
  rr(BX - 6, BY - 6, W * TILE + 12, H * TILE + 12, 14);
  ctx.fillStyle = '#241832'; ctx.fill();
  ctx.restore();
  rr(BX - 6, BY - 6, W * TILE + 12, H * TILE + 12, 14);
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  rr(BX, BY, W * TILE, H * TILE, 8); ctx.clip();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(x, y);
  // danger zone
  if (G.danger && b.phase === 'player') {
    const tiles = new Set();
    for (const e of alive(b, 'enemy')) if (!CLASSES[e.cls].healer)
      for (const t of threatTiles(b, e)) tiles.add(t);
    ctx.fillStyle = 'rgba(255,60,50,.20)';
    for (const t of tiles) { const [x, y] = t.split(',').map(Number); ctx.fillRect(px(x), py(y), TILE, TILE); }
    ctx.fillStyle = 'rgba(255,90,70,.5)';
    for (const t of tiles) { const [x, y] = t.split(',').map(Number); ctx.beginPath(); ctx.arc(cx(x), cy(y), 2.2, 0, 7); ctx.fill(); }
  }
  // move range + attack range from reachable tiles
  if (G.selected && (G.mode === 'selected')) {
    const atk = new Set();
    const [lo, hi] = (() => { const c = CLASSES[G.selected.cls]; return [c.range[0], c.range[1] + 1]; })();
    for (const node of G.reach.values())
      for (let dx = -hi; dx <= hi; dx++) for (let dy = -hi; dy <= hi; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < lo || d > hi) continue;
        const x = node.x + dx, y = node.y + dy;
        if (x >= 0 && y >= 0 && x < W && y < H && !G.reach.has(key(x, y))) atk.add(key(x, y));
      }
    ctx.fillStyle = 'rgba(255,55,40,.42)';
    for (const t of atk) { const [x, y] = t.split(',').map(Number); ctx.fillRect(px(x) + 2, py(y) + 2, TILE - 4, TILE - 4); }
    for (const node of G.reach.values()) {
      ctx.fillStyle = 'rgba(70,150,255,.34)';
      rr(px(node.x) + 2, py(node.y) + 2, TILE - 4, TILE - 4, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(170,215,255,.75)'; ctx.lineWidth = 1.4;
      rr(px(node.x) + 2, py(node.y) + 2, TILE - 4, TILE - 4, 7); ctx.stroke();
    }
    // path preview to cursor
    const node = G.reach.get(key(G.cursor.x, G.cursor.y));
    if (node && node.path.length > 1) {
      ctx.fillStyle = 'rgba(255,240,190,.95)';
      for (const p of node.path.slice(1)) { ctx.beginPath(); ctx.arc(cx(p.x), cy(p.y), 5, 0, 7); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,220,140,.9)'; ctx.lineWidth = 3; ctx.setLineDash([2, 7]);
      ctx.beginPath();
      node.path.forEach((p, i) => i ? ctx.lineTo(cx(p.x), cy(p.y)) : ctx.moveTo(cx(p.x), cy(p.y)));
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // target highlights
  if (G.mode === 'target' || G.mode === 'forecast') {
    for (const t of G.targets.length ? G.targets : (G.forecastPair ? [G.forecastPair.def] : [])) {
      const col = G.targetKind === 'heal' ? 'rgba(110,255,140,' : 'rgba(255,80,60,';
      ctx.fillStyle = col + (0.22 + Math.sin(G.time * 6) * 0.08) + ')';
      rr(px(t.x) + 2, py(t.y) + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = col + '0.95)'; ctx.lineWidth = 2.6;
      rr(px(t.x) + 2, py(t.y) + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
    }
  }
  // units sorted by row
  const units = b.units.filter(u => u.alive || (G.fade.get(u.uid) ?? 1) < 1)
    .slice().sort((a, c) => (a._ry ?? a.y) - (c._ry ?? c.y));
  for (const u of units) drawUnit(u);
  // cursor brackets
  if (G.screen === 'battle' && !G.busy) {
    const X = px(G.cursor.x), Y = py(G.cursor.y), L = 15, o = 3 + Math.sin(G.time * 5) * 1.6;
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      const bx2 = X + sx * TILE - sx * o + (sx ? 0 : o), by2 = Y + sy * TILE - sy * o + (sy ? 0 : o);
      ctx.beginPath();
      ctx.moveTo(bx2 + dx * L, by2); ctx.lineTo(bx2, by2); ctx.lineTo(bx2, by2 + dy * L);
      ctx.stroke();
    }
  }
  // projectiles
  for (const pr of G.projectiles) {
    const t = Math.min(1, pr.t);
    const x = pr.x0 + (pr.x1 - pr.x0) * t, y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 26;
    if (pr.kind === 'bow') {
      const ang = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8ddc4'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(5, -3.4); ctx.lineTo(5, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 17);
      g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(.4, 'rgba(255,140,50,.9)'); g.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fill();
      if (Math.random() < .8) G.particles.push({ x, y, vx: -30 + Math.random() * 40, vy: -10 + Math.random() * 30, t: 0, life: .35, color: '#ff9a3c', r: 2.6 });
    }
  }
  // particles + floaters
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 5;
    text(f.str, f.x, f.y - f.t * 42, f.size, f.color, 'center', '700');
    ctx.restore();
  }
  ctx.restore(); // unclip
}
function unitCard(u, x, y, w) {
  panel(x, y, w, 178);
  if (!u) {
    text('Select a unit', x + 16, y + 30, 17, '#ffd9a0', 'left', '700');
    wrap('Blue tiles are movement, red tiles are attack range. Forests and forts grant cover; hills extend ranged reach. Check the forecast before you commit!',
      x + 16, y + 60, w - 32, 21, 14.5, '#d8c8a8');
    return;
  }
  const c = CLASSES[u.cls];
  const terr = terrainAt(G.battle, u.x, u.y);
  // mini portrait: reuse unit drawing on a fake tile position
  ctx.save();
  ctx.beginPath(); rr(x + 10, y + 10, 74, 92, 9); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + 102);
  g.addColorStop(0, u.side === 'player' ? '#4a2c48' : '#2c2440'); g.addColorStop(1, '#1a1226');
  ctx.fillStyle = g; ctx.fillRect(x + 10, y + 10, 74, 92);
  ctx.restore();
  const saved = { x: u.x, y: u.y, rx: u._rx, ry: u._ry };
  u._rx = (x + 47 - BX) / TILE - .5; u._ry = (y + 58 - BY) / TILE - .5;
  const actedSave = u.acted; u.acted = false;
  drawUnit(u);
  u._rx = saved.rx; u._ry = saved.ry; u.acted = actedSave;
  text(u.name + (u.leader ? ' ★' : ''), x + 96, y + 26, 20, '#ffd9a0', 'left', '700');
  text(`${c.label} · Lv ${u.level}${u.side === 'player' ? ' · XP ' + u.xp + '/100' : ''}`, x + 96, y + 49, 14.5, '#cbb894');
  const dh = Math.round(clamp(G.displayHp.get(u.uid) ?? u.hp, 0, u.maxHp));
  text(`HP ${dh}/${u.maxHp}`, x + 96, y + 72, 15, '#f3e6cf', 'left', '700');
  ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(x + 162, y + 66, w - 178, 11, 5); ctx.fill();
  const frac = dh / u.maxHp;
  ctx.fillStyle = frac > .5 ? '#69d66b' : frac > .25 ? '#ffb35c' : '#ff6b5c';
  if (frac > 0) { rr(x + 162, y + 66, (w - 178) * frac, 11, 5); ctx.fill(); }
  const stats = [
    ['Atk', u.atk + c.mt], ['Def', u.def], ['Res', u.res], ['Skl', u.skl],
    ['Spd', u.spd], ['Lck', u.lck], ['Mov', c.mov], ['Rng', c.range[0] === c.range[1] ? c.range[0] : c.range[0] + '-' + c.range[1]],
  ];
  stats.forEach(([k2, v], i) => {
    const sx = x + 16 + (i % 4) * ((w - 24) / 4), sy = y + 118 + ((i / 4) | 0) * 24;
    text(k2, sx, sy, 13.5, '#a89478');
    text(String(v), sx + 36, sy, 15, '#fff', 'left', '700');
  });
  const bits = [];
  if (c.weapon === 'sword') bits.push('Sword ▸ Axe');
  if (c.weapon === 'spear') bits.push('Spear ▸ Sword' + (c.antiCavalry ? ' · +6 vs riders' : ''));
  if (c.weapon === 'axe') bits.push('Axe ▸ Spear');
  if (c.splash) bits.push('Splash damage');
  if (c.healer) bits.push('Heals ' + healAmount(u));
  if (u.side === 'player' && u.items) bits.push('Vulnery ×' + u.items);
  if (terr) bits.push(terr.name + (terr.def ? ` +${terr.def} Def` : '') + (terr.avo ? ` +${terr.avo} Avo` : ''));
  text(bits.join(' · '), x + 16, y + 164, 13.5, '#ffd9a0');
}
function drawSidebar() {
  const b = G.battle, x = SIDE_X, w = 436;
  // turn order
  panel(x, BY, w, 252);
  text('TURN ORDER', x + 16, BY + 20, 14, '#ffb35c', 'left', '700');
  text(b.phase === 'player' ? 'Your move — any order' : 'Enemy acting by speed', x + w - 16, BY + 20, 13, '#a89478', 'right');
  const players = b.units.filter(u => u.side === 'player');
  const enemies = b.units.filter(u => u.side === 'enemy').slice().sort((a, c) => c.spd - a.spd);
  const rows = [...players.map(u => ({ u, ph: 'player' })), ...enemies.map(u => ({ u, ph: 'enemy' }))];
  rows.forEach(({ u, ph }, i) => {
    const col = i % 2, row = (i / 2) | 0;
    const rx = x + 12 + col * (w / 2), ry = BY + 42 + row * 29.5;
    const activePhase = b.phase === ph;
    const current = G.selected === u || (b.phase === 'enemy' && G.cursor.x === u.x && G.cursor.y === u.y && u.alive && !u.acted);
    if (current) { ctx.fillStyle = 'rgba(255,170,70,.20)'; rr(rx - 4, ry - 12, w / 2 - 14, 26, 7); ctx.fill(); }
    ctx.globalAlpha = !u.alive ? .32 : (activePhase ? 1 : .62);
    ctx.fillStyle = u.side === 'player' ? '#e07a2e' : '#9a6ac8';
    ctx.beginPath(); ctx.arc(rx + 7, ry, 6.5, 0, 7); ctx.fill();
    text({ sword: '⚔', spear: '↑', axe: '🪓', bow: '➶', tome: '✦', staff: '✚' }[CLASSES[u.cls].weapon] || '•',
      rx + 7, ry + .5, 10, '#fff', 'center', '700');
    const label = u.name.length > 13 ? u.name.slice(0, 12) + '…' : u.name;
    text(label, rx + 18, ry, 13.5, u.acted && activePhase ? '#9a8d78' : '#f3e6cf', 'left', u.leader || u.boss ? '700' : '400');
    // hp ticks
    const dh = clamp(G.displayHp.get(u.uid) ?? u.hp, 0, u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(rx + 118, ry - 4, 62, 8, 4); ctx.fill();
    ctx.fillStyle = dh / u.maxHp > .5 ? '#69d66b' : dh / u.maxHp > .25 ? '#ffb35c' : '#ff6b5c';
    if (u.alive && dh > 0) { rr(rx + 118, ry - 4, 62 * dh / u.maxHp, 8, 4); ctx.fill(); }
    text(!u.alive ? '✕' : (u.acted && activePhase ? '✓' : ''), rx + 192, ry, 13, '#b8f0b0', 'center', '700');
    ctx.globalAlpha = 1;
  });
  // unit card: selected, else hovered/cursor unit
  const focus = G.selected || unitAt(b, G.cursor.x, G.cursor.y) || G.hoverUnit;
  unitCard(focus && focus.alive ? focus : null, x, BY + 264, w);
  // message + buttons
  if (G.message) text(G.message, x + 4, BY + 458, 14, '#ffd9a0');
  const canAct = b.phase === 'player' && !G.busy && !b.over;
  button(x, BY + 472, 158, 46, 'End Turn ⏎', () => endTurn(), { primary: true, disabled: !canAct, size: 17 });
  button(x + 168, BY + 472, 128, 46, G.danger ? 'Danger: On' : 'Danger (R)', () => { G.danger = !G.danger; sfx.select(); }, { disabled: !canAct, size: 15 });
  button(x + 306, BY + 472, 130, 46, 'Help (H)', () => { G.screen = 'howto'; G.returnTo = 'battle'; }, { size: 15 });
  text('Tab next unit · Esc undo/cancel · Space end turn', x + 4, BY + 540, 13, '#a89478');
}
function drawMenu() {
  const u = G.selected; if (!u) return;
  const w = 196, h = G.menu.length * 42 + 14;
  let x = clamp(px(u.x) + TILE + 8, BX, BX + W * TILE - w - 4);
  let y = clamp(py(u.y) - 6, BY, BY + H * TILE - h - 4);
  panel(x, y, w, h);
  G.menu.forEach((m, i) => {
    const my = y + 7 + i * 42;
    if (i === G.menuIndex) { ctx.fillStyle = 'rgba(255,170,70,.25)'; rr(x + 6, my, w - 12, 38, 8); ctx.fill(); }
    button(x + 6, my, w - 12, 38, (i === G.menuIndex ? '▸ ' : '') + m.label,
      () => { G.menuIndex = i; m.act(); }, { size: 16 });
  });
}
function drawForecast() {
  const { att, def } = G.forecastPair;
  const f = forecast(G.battle, att, def);
  const w = 470, h = 216, x = BX + 150, y = BY + H * TILE - h - 14;
  panel(x, y, w, h, 'rgba(22,13,30,0.96)', '#c8873f');
  text('COMBAT FORECAST', x + w / 2, y + 24, 15, '#ffb35c', 'center', '700');
  const side = (u, s, sx, col) => {
    text(u.name, sx, y + 52, 19, col, 'center', '700');
    text(`${CLASSES[u.cls].label} · Lv ${u.level}`, sx, y + 74, 13.5, '#cbb894', 'center');
    text(`HP ${Math.max(0, u.hp)}/${u.maxHp}`, sx, y + 96, 15, '#fff', 'center', '700');
    if (s) {
      text(`Dmg ${s.dmg}${s.strikes > 1 ? ' ×2' : ''}`, sx, y + 120, 17, '#ffd9a0', 'center', '700');
      text(`Hit ${s.hit}% · Crit ${s.crit}%`, sx, y + 143, 14.5, '#f3e6cf', 'center');
      if (s.tri) text(s.tri > 0 ? '▲ weapon advantage' : '▼ weapon disadvantage', sx, y + 163, 12.5, s.tri > 0 ? '#8dff9a' : '#ff9a8a', 'center');
    } else text('— no counter —', sx, y + 128, 15, '#a89478', 'center');
  };
  side(att, f.att, x + 118, '#ffb35c');
  text('⚔', x + w / 2, y + 96, 30, '#ffd35c', 'center');
  side(def, f.def, x + w - 118, '#d8b8ff');
  const lethal = f.att.dmg * f.att.strikes >= def.hp;
  if (lethal) text('Lethal if it hits!', x + w / 2, y + 163, 13.5, '#8dff9a', 'center', '700');
  button(x + 70, y + h - 46, 150, 36, 'Strike! ⏎', () => confirmForecast(), { primary: true, size: 16 });
  button(x + w - 220, y + h - 46, 150, 36, 'Back (Esc)', () => cancel(), { size: 15 });
}
function drawLevelup() {
  const e = G.levelup; if (!e) return;
  const w = 360, h = 196, x = 640 - w / 2, y = 210;
  panel(x, y, w, h, 'rgba(30,20,16,0.97)', '#ffd35c');
  text('LEVEL UP!', x + w / 2, y + 32, 26, '#ffd35c', 'center', '700');
  text(`${e.unit.name} reached level ${e.level}`, x + w / 2, y + 64, 17, '#f3e6cf', 'center');
  const names = { hp: 'HP', atk: 'Atk', def: 'Def', res: 'Res', skl: 'Skl', spd: 'Spd', lck: 'Lck' };
  Object.entries(e.gains).forEach(([k2, v], i) => {
    const gx = x + 60 + (i % 3) * 105, gy = y + 102 + ((i / 3) | 0) * 34;
    text(`${names[k2]} +${v}`, gx, gy, 18, '#8dff9a', 'center', '700');
  });
}
function drawBanner() {
  if (!G.banner) return;
  const t = G.banner.t;
  const a = Math.min(1, t * 4) * Math.min(1, Math.max(0, (1.15 - t) * 4));
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 300, 0, 420);
  g.addColorStop(0, 'rgba(16,10,24,0)'); g.addColorStop(.5, 'rgba(16,10,24,.88)'); g.addColorStop(1, 'rgba(16,10,24,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 292, 1280, 136);
  ctx.strokeStyle = 'rgba(255,190,110,.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(240, 322); ctx.lineTo(1040, 322); ctx.moveTo(240, 398); ctx.lineTo(1040, 398); ctx.stroke();
  text(G.banner.str, 640, 352, 44, G.banner.color, 'center', '700');
  if (G.banner.sub) text(G.banner.sub, 640, 386, 17, '#e8dcc2', 'center');
  ctx.restore();
}

// ---------- screens ----------
function drawScenery() {
  // dusk sky, hills, fort silhouette — title / end screens
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#1c1230'); g.addColorStop(.5, '#4a2440'); g.addColorStop(.78, '#a84e2c'); g.addColorStop(1, '#2a1830');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,240,210,${.25 + hash(i, 3) * .6})`;
    ctx.fillRect(hash(i, 5) * 1280, hash(i, 7) * 300, 2, 2);
  }
  const sun = ctx.createRadialGradient(640, 470, 10, 640, 470, 260);
  sun.addColorStop(0, 'rgba(255,220,150,.95)'); sun.addColorStop(.35, 'rgba(255,150,70,.55)'); sun.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(640, 470, 260, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(640, 470, 52, 0, 7); ctx.fill();
  const hill = (base, amp, col, seed) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 40)
      ctx.lineTo(x, base - Math.abs(Math.sin(x * .004 + seed)) * amp - hash(x, seed) * 14);
    ctx.lineTo(1280, 720); ctx.closePath(); ctx.fill();
  };
  hill(560, 90, '#38204a', 2); hill(620, 70, '#261636', 5);
  // fort silhouette with lit windows + banner (left of the menu column)
  ctx.save(); ctx.translate(-352, 16);
  ctx.fillStyle = '#180f24';
  ctx.fillRect(520, 430, 240, 150);
  ctx.fillRect(490, 390, 54, 190); ctx.fillRect(736, 390, 54, 190);
  for (let i = 0; i < 6; i++) ctx.fillRect(524 + i * 40, 414, 22, 18);
  for (let i = 0; i < 2; i++) { ctx.fillRect(494 + i * 26, 374, 16, 18); ctx.fillRect(740 + i * 26, 374, 16, 18); }
  ctx.fillStyle = '#ffca7a';
  for (let i = 0; i < 14; i++) if (hash(i, 21) > .35) ctx.fillRect(536 + hash(i, 23) * 210, 452 + hash(i, 29) * 104, 7, 10);
  ctx.strokeStyle = '#0e0916'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(640, 430); ctx.lineTo(640, 330); ctx.stroke();
  const wav = Math.sin(G.time * 3) * 5;
  ctx.fillStyle = '#e06a1e';
  ctx.beginPath(); ctx.moveTo(640, 332); ctx.quadraticCurveTo(690, 340 + wav, 726, 352 + wav);
  ctx.quadraticCurveTo(688, 362 + wav * .5, 640, 370); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd35c'; ctx.beginPath(); ctx.arc(668, 350 + wav * .5, 9, 0, 7); ctx.fill();
  ctx.restore();
  hill(680, 36, '#150c20', 9);
  // pine silhouettes
  ctx.fillStyle = '#100818';
  for (let i = 0; i < 16; i++) {
    const tx = hash(i, 31) * 1280, th = 46 + hash(i, 37) * 60;
    if (tx > 470 && tx < 810) continue;
    ctx.beginPath(); ctx.moveTo(tx - th * .32, 700); ctx.lineTo(tx, 700 - th); ctx.lineTo(tx + th * .32, 700); ctx.closePath(); ctx.fill();
  }
}
function drawTitle() {
  drawScenery();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 18;
  text('EMBER BANNER', 640, 118, 76, '#ffe2b0', 'center', '700');
  ctx.restore();
  text('— a turn-based tactics campaign in three battles —', 640, 164, 19, '#f0d4ae', 'center');
  wrap('Lead Mara\u2019s banner-company across the ember-lit border forts: move on the grid, mind the weapon triangle, and break the Pyre Warden before his signal fires catch.',
    640, 202, 760, 25, 16.5, '#e8dcc2', 'center');
  let y = 268;
  if (G.save && G.save.mapIndex < MAPS.length) {
    button(490, y, 300, 50, `Continue — ${MAPS[G.save.mapIndex].title.split('—')[0].trim()}`, () => { ensureAudio(); continueCampaign(); }, { primary: true, size: 17 });
    y += 64;
  }
  text('New campaign — choose difficulty:', 640, y + 8, 15.5, '#f0d4ae', 'center', '700');
  const diffs = [['story', 'Story', 'gentler foes'], ['banner', 'Banner', 'the intended fight'], ['ember', 'Ember', 'hardened foes']];
  diffs.forEach(([id, label, sub], i) => {
    const x = 340 + i * 205;
    button(x, y + 26, 190, 52, label, () => { ensureAudio(); newCampaign(id); }, { primary: !G.save && id === 'banner', size: 19 });
    text(sub, x + 95, y + 92, 13, '#d8c8a8', 'center');
  });
  y += 122;
  button(490, y, 300, 46, 'How to Play (H)', () => { G.screen = 'howto'; G.returnTo = 'title'; }, { size: 16 });
  button(490, y + 58, 300, 46, isMuted() ? '♪ Sound: Off (M)' : '♪ Sound: On (M)',
    () => { ensureAudio(); setMuted(!isMuted()); }, { size: 16 });
  text('Keyboard + mouse · progress saves on this device · no network, ever', 640, 692, 13.5, '#b8a888', 'center');
}
function drawHowto() {
  drawBackdrop();
  panel(190, 36, 900, 648);
  text('HOW TO PLAY', 640, 76, 32, '#ffd9a0', 'center', '700');
  const lines = [
    ['Goal', 'Win all three chapters: rout the raiders, seize the gate with Mara (★), then defeat the Pyre Warden — or hold out until dawn on turn 9. If Mara falls, the campaign is lost.'],
    ['Your phase', 'Click a unit (or Tab to cycle), blue tiles show movement, red tiles its attack range. Click a tile to move, then Attack / Heal / Vulnery / Wait. Esc undoes a move before acting. Space or End Turn hands over to the enemy.'],
    ['Combat', 'The forecast shows damage, hit and crit both ways. Sword ▸ Axe ▸ Spear ▸ Sword grants +2 damage and +15 hit. Spears deal +6 to riders. Outspeed a foe by 4+ to strike twice. Archers shoot 2–3 tiles and cannot counter up close; ember mages splash neighbours.'],
    ['Terrain', 'Forest +2 Def/+20 Avo · Hill +1 Def/+15 Avo and +1 range & +10 hit for ranged units · Fort/Gate +3 Def/+20 Avo and heals 20% each phase · Rivers and walls block movement; bridges cross.'],
    ['Growth', 'Fighting and healing earn XP; level-ups raise stats. The roster carries between chapters — fallen companions return at half health next chapter, but Mara must survive.'],
    ['Keys', 'Arrows/WASD cursor · Enter/Z confirm · Esc/X cancel/undo · Tab next unit · Space end turn · R danger zone · M mute · H help.'],
  ];
  let y = 118;
  for (const [head, body] of lines) {
    text(head, 240, y, 17, '#ffb35c', 'left', '700');
    y = wrap(body, 240, y + 26, 800, 22, 15.5, '#e8dcc2') + 12;
  }
  button(540, 622, 200, 44, 'Back (Esc)', () => { G.screen = G.returnTo || 'title'; }, { primary: true, size: 16 });
}
function drawIntro() {
  drawTopBar(); drawBoard(); drawSidebar();
  ctx.fillStyle = 'rgba(12,7,18,.62)'; ctx.fillRect(0, 0, 1280, 720);
  const m = G.battle.map;
  panel(290, 160, 700, 348, 'rgba(26,17,34,0.97)', '#c8873f');
  text(m.title, 640, 204, 30, '#ffd9a0', 'center', '700');
  text('Objective: ' + m.objective, 640, 240, 17, '#ffb35c', 'center', '700');
  wrap(m.intro, 350, 288, 580, 26, 17, '#e8dcc2');
  text(`${alive(G.battle, 'player').length} of the Banner vs ${alive(G.battle, 'enemy').length} foes · ${DIFFICULTY[G.difficulty].label} difficulty`,
    640, 404, 15, '#cbb894', 'center');
  button(515, 428, 250, 54, 'To Battle! ⏎', () => beginBattle(), { primary: true, size: 19 });
}
function rosterLines(x, y) {
  const b = G.battle;
  b.units.filter(u => u.side === 'player').forEach((u, i) => {
    const rx = x + (i % 3) * 235, ry = y + ((i / 3) | 0) * 34;
    text(`${u.name}`, rx, ry, 16, u.alive ? '#f3e6cf' : '#9a8d78', 'left', '700');
    text(`Lv ${u.level} · ${u.kills} kills${u.alive ? '' : ' · fallen'}`, rx + 78, ry, 14, '#cbb894');
  });
}
function drawVictory() {
  drawScenery();
  ctx.fillStyle = 'rgba(12,7,18,.45)'; ctx.fillRect(0, 0, 1280, 720);
  const v = G.victoryInfo, m = MAPS[G.mapIndex - 1] || G.battle.map;
  panel(250, 92, 780, 520, 'rgba(26,17,34,0.96)', '#c8873f');
  text('VICTORY', 640, 140, 44, '#ffd35c', 'center', '700');
  text(m.title + ' — won in ' + v.turns + ' turns', 640, 180, 17, '#f3e6cf', 'center');
  wrap(m.outro, 320, 222, 640, 25, 16, '#e8dcc2');
  text(`MVP: ${v.mvp.name} (${v.mvp.kills} kills, ${v.mvp.damageDealt} damage) · Fallen this chapter: ${v.fallen}`,
    640, 322, 16, '#ffb35c', 'center', '700');
  rosterLines(330, 366);
  text('Progress saved. Fallen companions return at half health.', 640, 462, 14, '#a89478', 'center');
  button(480, 492, 320, 54, 'Next Chapter ⏎', () => startChapter(G.mapIndex), { primary: true, size: 18 });
  button(480, 556, 320, 42, 'Title Screen', () => { G.screen = 'title'; }, { size: 15 });
}
function drawComplete() {
  drawScenery();
  ctx.fillStyle = 'rgba(12,7,18,.4)'; ctx.fillRect(0, 0, 1280, 720);
  const v = G.victoryInfo;
  panel(230, 76, 820, 556, 'rgba(26,17,34,0.96)', '#ffd35c');
  text('CAMPAIGN COMPLETE', 640, 126, 42, '#ffd35c', 'center', '700');
  text('The Ember Banner flies over every border fort.', 640, 164, 18, '#f3e6cf', 'center');
  wrap(MAPS[2].outro, 310, 204, 660, 25, 16, '#e8dcc2');
  const mvp = G.battle.units.filter(u => u.side === 'player')
    .slice().sort((a, c) => c.kills - a.kills || c.damageDealt - a.damageDealt)[0];
  text(`Total turns: ${G.stats.turns} · Companions fallen: ${G.stats.lost} · Final MVP: ${mvp.name}`,
    640, 300, 17, '#ffb35c', 'center', '700');
  text('Difficulty: ' + DIFFICULTY[G.difficulty].label, 640, 330, 15, '#cbb894', 'center');
  rosterLines(320, 376);
  button(470, 486, 340, 54, 'Play Again ⏎', () => { G.screen = 'title'; }, { primary: true, size: 18 });
  text('Thank you for defending the border.', 640, 574, 15, '#a89478', 'center');
}
function drawDefeat() {
  drawScenery();
  ctx.fillStyle = 'rgba(10,6,16,.66)'; ctx.fillRect(0, 0, 1280, 720);
  panel(320, 170, 640, 360, 'rgba(26,17,34,0.97)', '#8c4a5e');
  text('THE BANNER FALLS', 640, 228, 38, '#ff9a8a', 'center', '700');
  wrap('Mara\u2019s banner touches the ash, and the company breaks. The forts will light their beacons for another captain — or for Mara, tried again with a wiser plan.',
    380, 282, 520, 26, 16.5, '#e8dcc2');
  button(470, 392, 340, 52, 'Retry Chapter ⏎', () => startChapter(G.mapIndex), { primary: true, size: 18 });
  button(470, 456, 340, 44, 'Title Screen', () => { G.screen = 'title'; }, { size: 15 });
}
function drawBattle() {
  drawBackdrop();
  drawTopBar();
  drawBoard();
  drawSidebar();
  if (G.mode === 'menu') drawMenu();
  if (G.mode === 'forecast') drawForecast();
  drawLevelup();
  drawBanner();
  if (G.mode === 'target')
    text(G.targetKind === 'heal' ? 'Choose an ally to heal (Esc to go back)' : 'Choose a target (Esc to go back)',
      BX + W * TILE / 2, BY - 22 + 8, 15, '#ffd9a0', 'center', '700');
}

// ---------- input ----------
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 720 / r.height };
}
cv.addEventListener('mousemove', e => {
  G.mouse = toGame(e);
  if (G.screen === 'battle' && !G.busy) {
    const tx = Math.floor((G.mouse.x - BX) / TILE), ty = Math.floor((G.mouse.y - BY) / TILE);
    if (tx >= 0 && ty >= 0 && tx < W && ty < H) G.cursor = { x: tx, y: ty };
  }
});
cv.addEventListener('mousedown', e => {
  ensureAudio(); cv.focus();
  const p = toGame(e); G.mouse = p;
  if (e.button === 2) { if (G.screen === 'battle') cancel(); return; }
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const btn = G.buttons[i];
    if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) { btn.action(); return; }
  }
  if (G.screen === 'battle') {
    const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
    if (tx >= 0 && ty >= 0 && tx < W && ty < H) clickTile(tx, ty);
  }
});
cv.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
  const k = e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(k)) e.preventDefault();
  ensureAudio();
  if (k === 'm' || k === 'M') { setMuted(!isMuted()); return; }
  if (G.screen === 'title') {
    if (k === 'h' || k === 'H') { G.screen = 'howto'; G.returnTo = 'title'; }
    else if (k === 'Enter') { G.save ? continueCampaign() : newCampaign('banner'); }
    else if (k === '1') newCampaign('story');
    else if (k === '2') newCampaign('banner');
    else if (k === '3') newCampaign('ember');
    return;
  }
  if (G.screen === 'howto') {
    if (k === 'Escape' || k === 'h' || k === 'H' || k === 'Enter') G.screen = G.returnTo || 'title';
    return;
  }
  if (G.screen === 'intro') { if (k === 'Enter' || k === ' ') beginBattle(); return; }
  if (G.screen === 'victory') { if (k === 'Enter') startChapter(G.mapIndex); return; }
  if (G.screen === 'complete' || G.screen === 'defeat') {
    if (k === 'Enter') G.screen === 'defeat' ? startChapter(G.mapIndex) : (G.screen = 'title');
    return;
  }
  if (G.screen !== 'battle' || G.busy) return;
  const b = G.battle;
  const dirs = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
                 ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
  if (k === 'r' || k === 'R') { G.danger = !G.danger; sfx.select(); return; }
  if (k === 'h' || k === 'H') { G.screen = 'howto'; G.returnTo = 'battle'; return; }
  if (G.mode === 'menu') {
    if (k === 'ArrowUp' || k === 'w' || k === 'W') G.menuIndex = (G.menuIndex + G.menu.length - 1) % G.menu.length;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') G.menuIndex = (G.menuIndex + 1) % G.menu.length;
    else if (k === 'Enter' || k === 'z' || k === 'Z') G.menu[G.menuIndex].act();
    else if (k === 'Escape' || k === 'x' || k === 'X') cancel();
    return;
  }
  if (G.mode === 'forecast') {
    if (k === 'Enter' || k === 'z' || k === 'Z') confirmForecast();
    else if (k === 'Escape' || k === 'x' || k === 'X') cancel();
    return;
  }
  if (dirs[k]) {
    G.cursor.x = clamp(G.cursor.x + dirs[k][0], 0, W - 1);
    G.cursor.y = clamp(G.cursor.y + dirs[k][1], 0, H - 1);
    return;
  }
  if (k === 'Tab') {
    const ready = alive(b, 'player').filter(u => !u.acted);
    if (!ready.length) return;
    const cur = ready.indexOf(G.selected);
    selectUnit(ready[(cur + 1) % ready.length]);
  } else if (k === 'Enter' || k === 'z' || k === 'Z') clickTile(G.cursor.x, G.cursor.y);
  else if (k === 'Escape' || k === 'x' || k === 'X') cancel();
  else if (k === ' ') endTurn();
});

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  G.time += dt;
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter(f => f.t < 1.15);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const pr of G.projectiles) pr.t += dt / .26;
  G.projectiles = G.projectiles.filter(pr => pr.t < 1.15);
  for (const [uid, v] of G.flash) { const nv = v - dt * 3.2; nv <= 0 ? G.flash.delete(uid) : G.flash.set(uid, nv); }
  for (const [uid, v] of G.shake) { const nv = v - dt * 2.6; nv <= 0 ? G.shake.delete(uid) : G.shake.set(uid, nv); }
  for (const [uid, l] of G.lunge) { l.t += dt / .34; if (l.t >= 1) G.lunge.delete(uid); }
  if (G.battle) for (const u of G.battle.units)
    if (!u.alive && G.fade.has(u.uid)) G.fade.set(u.uid, Math.min(1, G.fade.get(u.uid) + dt * 1.8));
  if (G.banner) G.banner.t += dt;
  G.buttons = [];
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'howto') drawHowto();
  else if (G.screen === 'intro') { drawBackdrop(); drawIntro(); }
  else if (G.screen === 'battle') drawBattle();
  else if (G.screen === 'victory') drawVictory();
  else if (G.screen === 'complete') drawComplete();
  else if (G.screen === 'defeat') drawDefeat();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
cv.focus();
window.__ember = G; // test/debug handle (read-only use)

// ---------- deterministic screenshot hooks (?shot=cover|combat|campaign|victory) ----------
(function shotHook() {
  const shot = params.get('shot');
  if (!shot) return;
  const place = (u, x, y, hp) => { u.x = x; u.y = y; u._rx = x; u._ry = y; if (hp) { u.hp = hp; G.displayHp.set(u.uid, hp); } };
  if (shot === 'cover' || shot === 'combat') {
    G.difficulty = 'banner'; G.roster = null;
    startChapter(0);
    G.screen = 'battle';
    const b = G.battle;
    const by = id => b.units.find(u => u.id === id);
    const foe = b.units.filter(u => u.side === 'enemy');
    place(by('mara'), 6, 4); place(by('tomas'), 6, 3); place(by('wren'), 5, 5);
    place(by('ilya'), 5, 3); place(by('sella'), 4, 4, 15); place(by('bram'), 6, 5, 21);
    place(foe[0], 8, 4, 16); place(foe[1], 9, 3); place(foe[2], 10, 2);
    place(foe[3], 9, 5, 24); place(foe[4], 10, 6); place(foe[5], 8, 6, 12); place(foe[6], 10, 4);
    b.turn = 3;
    by('bram').acted = true;
    if (shot === 'cover') {
      selectUnit(by('mara'));
      G.cursor = { x: 8, y: 4 };
      G.danger = false;
      G.message = 'Mara: blue = move, red = sword range';
    } else {
      place(by('mara'), 8, 5);
      G.selected = by('mara');
      G.targets = [foe[3]];
      G.targetKind = 'attack';
      G.forecastPair = { att: by('mara'), def: foe[3] };
      G.mode = 'forecast';
      G.cursor = { x: 9, y: 5 };
    }
  } else if (shot === 'campaign') {
    G.difficulty = 'banner';
    G.roster = null;
    startChapter(1); // intro screen over the gate map
  } else if (shot === 'victory') {
    G.difficulty = 'banner'; G.roster = null;
    startChapter(0);
    const b = G.battle;
    for (const e of b.units.filter(u => u.side === 'enemy')) { e.alive = false; e.hp = 0; }
    const mara = b.units.find(u => u.id === 'mara');
    mara.kills = 3; mara.damageDealt = 41; mara.level = 3;
    b.units.find(u => u.id === 'wren').level = 2;
    b.units.find(u => u.id === 'ilya').kills = 2;
    b.turn = 6;
    chapterWon();
  }
})();
