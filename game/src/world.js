// Emberfall's world: generation, the day-night clock, needs, gathering,
// crafting, building and the night waves. Pure simulation — it knows nothing
// about the canvas or the keyboard; main.js feeds it one command object per
// frame and render.js draws the state it leaves behind.
import {
  DAY_LEN, NIGHT_LEN, PHASE_FADE, NIGHTS_TO_WIN, PLAYER, FIRE, NEEDS,
  RECIPES, ENEMY_TYPES, NODES, SCORE, WORLD,
} from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;
const CYCLE = DAY_LEN + PHASE_FADE + NIGHT_LEN + PHASE_FADE;

export function createWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const kinds = ['tree', 'tree', 'tree', 'rock', 'rock', 'berry', 'berry', 'bramble', 'mushroom'];
  // A ring of resources around the campfire, then scattered across the map.
  for (let i = 0; i < 64; i += 1) {
    const kind = kinds[i % kinds.length];
    const angle = rng.next() * TAU;
    const dist = 190 + rng.next() * 820;
    const x = FIRE.x + Math.cos(angle) * dist;
    const y = FIRE.y + Math.sin(angle) * dist * 0.72;
    if (x < 70 || x > WORLD.w - 70 || y < 70 || y > WORLD.h - 70) continue;
    if (Math.hypot(x - FIRE.x, y - FIRE.y) < 150) continue;
    nodes.push({ kind, x, y, hp: NODES[kind].hp, maxHp: NODES[kind].hp, respawnT: 0, sway: rng.next() * TAU });
  }
  // Decorations carry no gameplay: grass, flowers, fallen leaves.
  const decor = [];
  for (let i = 0; i < 260; i += 1) {
    decor.push({
      x: rng.range(30, WORLD.w - 30), y: rng.range(30, WORLD.h - 30),
      kind: rng.pick(['grass', 'grass', 'grass', 'flower', 'leaf', 'pebble']),
      s: rng.range(0.6, 1.4), a: rng.next() * TAU,
    });
  }
  // Drifting embers and ash: the weather. They never stop, day or night.
  const motes = [];
  for (let i = 0; i < 90; i += 1) {
    motes.push({ x: rng.range(0, WORLD.w), y: rng.range(0, WORLD.h), v: rng.range(6, 22), s: rng.range(1, 2.6), ember: rng.chance(0.4) });
  }
  return {
    seed, rng, time: 0, day: 1, night: 1, nextId: 1,
    phase: 'day', phaseT: 0, light: 1,
    player: {
      x: FIRE.x + 90, y: FIRE.y + 60, vx: 0, vy: 0, facing: -Math.PI / 2,
      hp: PLAYER.maxHp, hunger: 100, warmth: 100,
      inv: { wood: 0, stone: 0, berries: 0, fiber: 0, meals: 0, bandages: 0 },
      torch: false, swingT: 0, swingId: 0, gatherT: 0, gatherNode: null,
      hitStop: 0, hurtT: 0, fireUpgraded: false,
    },
    nodes, decor, motes,
    enemies: [], structures: [], pickups: [], particles: [], floats: [],
    spawnQueue: [], spawnT: 0,
    stats: { kills: 0, gathered: 0, built: 0, crafted: 0 },
    log: [], shake: 0,
    over: false, won: false, score: 0, endReason: '',
  };
}

function toast(world, text) {
  world.log.push({ text, t: 4.2 });
  if (world.log.length > 4) world.log.shift();
}
function floatText(world, x, y, text, color) {
  world.floats.push({ x, y, text, color, life: 1.1 });
}
function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * TAU;
    const v = speed * (0.4 + Math.random() * 0.8);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3 });
  }
  if (world.particles.length > 420) world.particles.splice(0, world.particles.length - 420);
}
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function fireRadius(world) { return world.player.fireUpgraded ? FIRE.radiusUpgraded : FIRE.radius; }
export function warmthRadius(world) { return fireRadius(world) + 60; }
export function lightLevel(world) { return world.light; }
export function playerScore(world) {
  return (world.day - 1) * SCORE.night + world.stats.kills * SCORE.kill
    + world.stats.gathered * SCORE.gather + world.stats.built * SCORE.build
    + world.stats.crafted * SCORE.craft;
}

function phaseAt(t) {
  const c = t % CYCLE;
  if (c < DAY_LEN) return { phase: 'day', t: c, light: 1 };
  if (c < DAY_LEN + PHASE_FADE) return { phase: 'dusk', t: c - DAY_LEN, light: 1 - (0.8 * (c - DAY_LEN)) / PHASE_FADE };
  if (c < DAY_LEN + PHASE_FADE + NIGHT_LEN) return { phase: 'night', t: c - DAY_LEN - PHASE_FADE, light: 0.2 };
  return { phase: 'dawn', t: c - DAY_LEN - PHASE_FADE - NIGHT_LEN, light: 0.2 + (0.8 * (c - DAY_LEN - PHASE_FADE - NIGHT_LEN)) / PHASE_FADE };
}

function startNight(world, sfx) {
  const n = world.night;
  // One wolf from night 3, then one more each night: the pack is what makes
  // walls and traps necessary, not decoration. Stalkers dart in from night 2.
  // Night 5 trades two gloomlings for the Emberfiend — one boss, same wave size.
  const wolves = n >= ENEMY_TYPES.wolf.firstNight ? Math.min(n - 2, 3) : 0;
  const stalkers = n >= ENEMY_TYPES.stalker.firstNight ? Math.min(n - 1, 2) : 0;
  const boss = n >= ENEMY_TYPES.emberfiend.firstNight ? 1 : 0;
  const total = 3 + 2 * n;
  world.spawnQueue = [];
  // The boss leads the night-5 wave: spawned last it would still be walking
  // in from the map edge at dawn, a boss the player never meets. First in,
  // it reaches the fire mid-night and the fight actually happens.
  for (let i = 0; i < boss; i += 1) world.spawnQueue.push('emberfiend');
  for (let i = 0; i < total - wolves - stalkers - boss; i += 1) world.spawnQueue.push('gloomling');
  for (let i = 0; i < wolves; i += 1) world.spawnQueue.push('wolf');
  for (let i = 0; i < stalkers; i += 1) world.spawnQueue.push('stalker');
  for (let i = 0; i < boss; i += 1) world.spawnQueue.push('emberfiend');
  world.spawnT = 2;
  if (boss) toast(world, 'Night 5 — the EMBERFIEND stirs. Mind its charge!');
  else toast(world, `Night ${n} — they are coming. Stay near the fire.`);
  if (sfx) sfx.hurt();
}

function spawnEnemy(world) {
  const type = world.spawnQueue.shift();
  if (!type) return;
  const rng = world.rng;
  const edge = rng.int(0, 3);
  const m = 60;
  let x = 0; let y = 0;
  if (edge === 0) { x = rng.range(m, WORLD.w - m); y = m; }
  if (edge === 1) { x = rng.range(m, WORLD.w - m); y = WORLD.h - m; }
  if (edge === 2) { x = m; y = rng.range(m, WORLD.h - m); }
  if (edge === 3) { x = WORLD.w - m; y = rng.range(m, WORLD.h - m); }
  const t = ENEMY_TYPES[type];
  world.enemies.push({
    id: world.nextId++, type, x, y, vx: 0, vy: 0, hp: t.hp, maxHp: t.hp, state: 'chase', stateT: 0,
    hitStop: 0, lx: 0, ly: 0, flash: 0,
  });
}

function damageEnemy(world, e, dmg, kx, ky, sfx) {
  e.hp -= dmg;
  e.flash = 0.12;
  e.hitStop = 0.07;
  e.vx += kx; e.vy += ky;
  floatText(world, e.x, e.y - 20, `-${dmg}`, '#ffd166');
  burst(world, e.x, e.y, '#ffd166', 7, 130);
  if (sfx) sfx.hit();
  if (e.hp <= 0) {
    e.dead = true;
    world.stats.kills += 1;
    burst(world, e.x, e.y, ENEMY_TYPES[e.type].color, 16, 190);
    if (world.rng.chance(0.4)) world.pickups.push({ kind: 'berry', x: e.x, y: e.y, t: 0 });
    if (sfx) sfx.enemyDie();
  }
}

function hurtPlayer(world, dmg, sfx) {
  const p = world.player;
  if (p.hurtT > 0) return;
  p.hp -= dmg;
  p.hurtT = 0.7;
  p.hitStop = 0.09;
  world.shake = Math.max(world.shake, 7);
  burst(world, p.x, p.y, '#ff5d5d', 10, 150);
  if (sfx) sfx.hurt();
  if (p.hp <= 0) { p.hp = 0; world.over = true; world.endReason = `Fell on night ${world.night}.`; }
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}
export function payCost(inv, cost) {
  Object.entries(cost).forEach(([k, v]) => { inv[k] -= v; });
}

export function tryCraft(world, id, sfx) {
  const p = world.player;
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe || world.over || world.won) return 'nope';
  if (recipe.once && id === 'fire2' && p.fireUpgraded) return 'done';
  if (recipe.build) return 'build';
  if (dist(p.x, p.y, FIRE.x, FIRE.y) > 170) { toast(world, 'Craft at the campfire.'); if (sfx) sfx.denied(); return 'far'; }
  if (!canAfford(p.inv, recipe.cost)) { toast(world, `Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(', ')}.`); if (sfx) sfx.denied(); return 'poor'; }
  payCost(p.inv, recipe.cost);
  world.stats.crafted += 1;
  if (id === 'torch') { p.torch = true; toast(world, 'Torch lit — the dark feels smaller.'); }
  if (id === 'meal') { p.inv.meals += 1; toast(world, 'Hearty meal cooked.'); }
  if (id === 'bandage') { p.inv.bandages += 1; toast(world, 'Bandage woven.'); }
  if (id === 'fire2') { p.fireUpgraded = true; toast(world, 'The bonfire roars higher.'); }
  burst(world, FIRE.x, FIRE.y, '#ffb347', 14, 120);
  if (sfx) sfx.craft();
  return 'ok';
}

export function tryPlace(world, kind, x, y, sfx) {
  const p = world.player;
  const recipe = RECIPES.find((r) => r.build === kind);
  if (!recipe || world.over || world.won) return 'nope';
  const gx = Math.round(x / 48) * 48;
  const gy = Math.round(y / 48) * 48;
  if (dist(gx, gy, FIRE.x, FIRE.y) > 460) { toast(world, 'Build closer to the campfire.'); if (sfx) sfx.denied(); return 'far'; }
  if (gx < 50 || gx > WORLD.w - 50 || gy < 50 || gy > WORLD.h - 50) return 'far';
  if (world.structures.some((s) => dist(s.x, s.y, gx, gy) < 44)) { if (sfx) sfx.denied(); return 'busy'; }
  if (world.nodes.some((n) => n.hp > 0 && dist(n.x, n.y, gx, gy) < 44)) { if (sfx) sfx.denied(); return 'busy'; }
  if (!canAfford(p.inv, recipe.cost)) { toast(world, `Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(', ')}.`); if (sfx) sfx.denied(); return 'poor'; }
  payCost(p.inv, recipe.cost);
  world.structures.push(kind === 'wall'
    ? { kind, x: gx, y: gy, hp: 80, maxHp: 80 }
    : { kind, x: gx, y: gy, hp: 1, maxHp: 1, triggers: 3, hit: new Set() });
  world.stats.built += 1;
  burst(world, gx, gy, '#c9a06a', 10, 90);
  if (sfx) sfx.place();
  return 'ok';
}

export function tryEat(world, kind, sfx) {
  const p = world.player;
  if (kind === 'berry') {
    if (p.inv.berries < 1) { if (sfx) sfx.denied(); return 'poor'; }
    p.inv.berries -= 1; p.hunger = Math.min(100, p.hunger + 18);
    floatText(world, p.x, p.y - 26, '+18 food', '#9be15d');
  } else if (kind === 'meal') {
    if (p.inv.meals < 1) { if (sfx) sfx.denied(); return 'poor'; }
    p.inv.meals -= 1; p.hunger = Math.min(100, p.hunger + 45); p.hp = Math.min(PLAYER.maxHp, p.hp + 12);
    floatText(world, p.x, p.y - 26, '+45 food  +12 health', '#9be15d');
  } else if (kind === 'bandage') {
    if (p.inv.bandages < 1) { if (sfx) sfx.denied(); return 'poor'; }
    p.inv.bandages -= 1; p.hp = Math.min(PLAYER.maxHp, p.hp + 30);
    floatText(world, p.x, p.y - 26, '+30 health', '#7dd8ff');
  } else return 'nope';
  if (sfx) sfx.eat();
  return 'ok';
}

function nearestNode(world, x, y, range) {
  let best = null; let bestD = range;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}
function nearestEnemy(world, x, y, range) {
  let best = null; let bestD = range;
  for (const e of world.enemies) {
    if (e.dead) continue;
    const d = dist(x, y, e.x, e.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function swing(world, cmd, sfx) {
  const p = world.player;
  p.swingT = PLAYER.swingTime;
  p.swingId += 1;
  const aim = Math.atan2(cmd.aimY - p.y, cmd.aimX - p.x);
  // Magnetism: snap the swing toward the nearest thing worth hitting.
  const node = nearestNode(world, p.x, p.y, PLAYER.axeRange + 26);
  const foe = nearestEnemy(world, p.x, p.y, PLAYER.axeRange + 26);
  let target = null; let targetKind = '';
  if (foe && (!node || dist(p.x, p.y, foe.x, foe.y) <= dist(p.x, p.y, node.x, node.y))) { target = foe; targetKind = 'foe'; }
  else if (node) { target = node; targetKind = 'node'; }
  if (target) p.facing = Math.atan2(target.y - p.y, target.x - p.x);
  else p.facing = aim;
  if (targetKind === 'foe') {
    const t = ENEMY_TYPES[target.type];
    const kb = 150;
    damageEnemy(world, target, PLAYER.axeDamage, Math.cos(p.facing) * kb, Math.sin(p.facing) * kb, sfx);
    target.state = 'stagger'; target.stateT = 0.25;
    world.shake = Math.max(world.shake, 3);
  } else if (targetKind === 'node') {
    target.hp -= 1;
    p.gatherT = 0.12;
    burst(world, target.x, target.y, target.kind === 'tree' ? '#7ec850' : target.kind === 'rock' ? '#b8b0a4' : '#ff8fa3', 6, 90);
    if (sfx) sfx.chop();
    if (target.hp <= 0) {
      const y = NODES[target.kind].yield;
      Object.entries(y).forEach(([k, v]) => { p.inv[k] = (p.inv[k] || 0) + v; });
      world.stats.gathered += 1;
      target.respawnT = NODES[target.kind].respawn;
      floatText(world, target.x, target.y - 24, `+${Object.entries(y).map(([k, v]) => `${v} ${k}`).join(' ')}`, '#ffe9a8');
      if (sfx) sfx.gather();
    }
  } else if (sfx) sfx.chop();
}

// One fixed step of the simulation. `cmd` is built fresh by main.js each frame.
export function stepWorld(world, cmd, dt, sfx) {
  const p = world.player;
  if (world.over || world.won) return;
  world.time += dt;
  const ph = phaseAt(world.time);
  const prevPhase = world.phase;
  world.phase = ph.phase; world.phaseT = ph.t; world.light = ph.light;
  if (world.phase === 'night' && prevPhase !== 'night') startNight(world, sfx);
  if (world.phase === 'dawn' && prevPhase !== 'dawn' && sfx) sfx.dawn();
  if (world.phase === 'day' && prevPhase === 'dawn') {
    world.day += 1; world.night = world.day;
    if (world.day > NIGHTS_TO_WIN) {
      world.won = true; world.score = playerScore(world);
      if (sfx) sfx.win();
      return;
    }
    toast(world, `Day ${world.day} — gather, build, be ready.`);
  }

  // --- needs ---
  p.hunger = Math.max(0, p.hunger - NEEDS.hungerDrain * dt);
  const fireD = dist(p.x, p.y, FIRE.x, FIRE.y);
  const nightCold = (world.phase === 'night' || world.phase === 'dusk') && fireD > warmthRadius(world);
  if (nightCold) p.warmth = Math.max(0, p.warmth - NEEDS.warmthDrainNight * (p.torch ? 0.5 : 1) * dt);
  else p.warmth = Math.min(100, p.warmth + NEEDS.warmthRecover * dt);
  if (p.hunger <= 0) p.hp -= NEEDS.hpDrainStarving * dt;
  if (p.warmth <= 0) p.hp -= NEEDS.hpDrainFreezing * dt;
  if (p.hunger > NEEDS.regenHungerAbove && p.hp > 0) p.hp = Math.min(PLAYER.maxHp, p.hp + NEEDS.hpRegen * dt);
  if (p.hp <= 0) { p.hp = 0; world.over = true; world.endReason = p.hunger <= 0 ? 'Starved under the cold stars.' : p.warmth <= 0 ? 'Froze in the dark.' : `Fell on night ${world.night}.`; if (sfx) sfx.lose(); return; }

  // --- player movement (frozen during hit-stop) ---
  p.hitStop = Math.max(0, p.hitStop - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.gatherT = Math.max(0, p.gatherT - dt);
  if (p.hitStop <= 0) {
    const sp = PLAYER.speed * (cmd.move.x || cmd.move.y ? 1 : 0);
    p.vx = cmd.move.x * sp; p.vy = cmd.move.y * sp;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (cmd.move.x || cmd.move.y) p.facing = Math.atan2(cmd.move.y, cmd.move.x);
  } else { p.vx = 0; p.vy = 0; }
  p.x = Math.max(30, Math.min(WORLD.w - 30, p.x));
  p.y = Math.max(30, Math.min(WORLD.h - 30, p.y));
  // Push out of solid nodes and walls.
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const r = NODES[n.kind].radius + PLAYER.radius - 2;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < r && d > 0.01) { p.x = n.x + ((p.x - n.x) / d) * r; p.y = n.y + ((p.y - n.y) / d) * r; }
  }
  for (const s of world.structures) {
    if (s.kind !== 'wall') continue;
    const r = 24 + PLAYER.radius - 2;
    const d = dist(p.x, p.y, s.x, s.y);
    if (d < r && d > 0.01) { p.x = s.x + ((p.x - s.x) / d) * r; p.y = s.y + ((p.y - s.y) / d) * r; }
  }
  if (cmd.act && p.swingT <= 0) swing(world, cmd, sfx);
  if (cmd.craft) tryCraft(world, cmd.craft, sfx);
  if (cmd.use) tryEat(world, cmd.use, sfx);
  if (cmd.place) tryPlace(world, cmd.place.kind, cmd.place.x, cmd.place.y, sfx);

  // --- nodes regrow ---
  for (const n of world.nodes) {
    if (n.hp <= 0) {
      n.respawnT -= dt;
      if (n.respawnT <= 0) { n.hp = NODES[n.kind].hp; n.maxHp = n.hp; }
    }
  }

  // --- spawning ---
  if (world.spawnQueue.length > 0) {
    world.spawnT -= dt;
    if (world.spawnT <= 0) { spawnEnemy(world); world.spawnT = 4; }
  }

  // --- enemies ---
  for (const e of world.enemies) {
    if (e.dead) continue;
    e.hitStop = Math.max(0, e.hitStop - dt);
    e.flash = Math.max(0, e.flash - dt);
    e.stateT -= dt;
    const t = ENEMY_TYPES[e.type];
    const dPlayer = dist(e.x, e.y, p.x, p.y);
    if (t.daylightBurn && world.phase === 'day') e.hp -= t.daylightBurn * dt;
    if (e.hp <= 0) { e.dead = true; world.stats.kills += 1; burst(world, e.x, e.y, t.color, 16, 190); if (sfx) sfx.enemyDie(); continue; }
    if (e.hitStop > 0) { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.86; e.vy *= 0.86; continue; }
    if (e.state === 'stagger' && e.stateT > 0) { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.86; e.vy *= 0.86; continue; }
    if (e.state === 'stagger') e.state = 'chase';
    if (e.state === 'windup') {
      if (e.stateT <= 0) { e.state = 'lunge'; e.stateT = t.lungeTime; e.vx = Math.cos(Math.atan2(e.ly - e.y, e.lx - e.x)) * t.lungeSpeed; e.vy = Math.sin(Math.atan2(e.ly - e.y, e.lx - e.x)) * t.lungeSpeed; }
      continue;
    }
    if (e.state === 'lunge') {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (dist(e.x, e.y, p.x, p.y) < t.radius + PLAYER.radius + 2) {
        hurtPlayer(world, t.damage, sfx);
        if (t.boss) world.shake = Math.max(world.shake, 12);
        e.state = 'chase'; e.stateT = 0; e.vx = 0; e.vy = 0;
      }
      else if (e.stateT <= 0) { e.state = 'chase'; e.vx = 0; e.vy = 0; }
      continue;
    }
    // Chase: steer at the player, slowed inside the fire's light.
    const inLight = dist(e.x, e.y, FIRE.x, FIRE.y) < fireRadius(world);
    const speed = t.speed * (inLight && e.type === 'gloomling' ? 0.55 : 1);
    // A stalker never runs straight: it weaves side to side, so a swing
    // aimed at where it was a blink ago whiffs.
    const weave = e.type === 'stalker' ? Math.sin(world.time * 6 + e.id * 2.1) * 0.85 : 0;
    const a = Math.atan2(p.y - e.y, p.x - e.x) + weave * 0.45;
    // A wall in the way gets attacked instead of walked through.
    let blocked = null;
    for (const s of world.structures) {
      if (s.kind !== 'wall') continue;
      if (dist(e.x, e.y, s.x, s.y) < 46 && dist(s.x, s.y, p.x, p.y) < dist(e.x, e.y, p.x, p.y)) { blocked = s; break; }
    }
    if (blocked) {
      // The Emberfiend smashes walls twice as fast as anything else.
      blocked.hp -= (t.boss ? 26 : 10) * dt;
      if (blocked.hp <= 0) { world.structures.splice(world.structures.indexOf(blocked), 1); burst(world, blocked.x, blocked.y, '#c9a06a', 12, 120); }
    } else {
      e.x += Math.cos(a) * speed * dt;
      e.y += Math.sin(a) * speed * dt;
    }
    if (dPlayer < t.radius + PLAYER.radius + 26) {
      e.state = 'windup'; e.stateT = t.windup; e.lx = p.x; e.ly = p.y;
    }
  }
  world.enemies = world.enemies.filter((e) => !e.dead);
  // Enemies push each other apart so they never stack into one blob.
  for (let i = 0; i < world.enemies.length; i += 1) {
    for (let j = i + 1; j < world.enemies.length; j += 1) {
      const a = world.enemies[i]; const b = world.enemies[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = ENEMY_TYPES[a.type].radius + ENEMY_TYPES[b.type].radius;
      if (d < min && d > 0.01) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d; const ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // --- traps ---
  // A trap bites each creature once: the set remembers who it already
  // caught, so one wolf standing on the spikes cannot eat all three charges
  // in three frames while its hit-stop holds it in place.
  for (const s of [...world.structures]) {
    if (s.kind !== 'trap') continue;
    for (const e of world.enemies) {
      if (e.dead || s.hit.has(e.id)) continue;
      if (dist(e.x, e.y, s.x, s.y) < 26) {
        s.hit.add(e.id);
        damageEnemy(world, e, 40, 0, 0, sfx);
        s.triggers -= 1;
        burst(world, s.x, s.y, '#e8e0c8', 8, 110);
        if (s.triggers <= 0) world.structures.splice(world.structures.indexOf(s), 1);
        break;
      }
    }
  }

  // --- pickups drift to the player ---
  for (const pk of world.pickups) {
    pk.t += dt;
    const d = dist(pk.x, pk.y, p.x, p.y);
    if (d < 70) { pk.x += ((p.x - pk.x) / d) * 260 * dt; pk.y += ((p.y - pk.y) / d) * 260 * dt; }
    if (d < PLAYER.pickupRadius) {
      pk.taken = true;
      p.inv.berries += 1;
      floatText(world, p.x, p.y - 26, '+1 berries', '#ff8fa3');
      if (sfx) sfx.pickup();
    }
  }
  world.pickups = world.pickups.filter((pk) => !pk.taken && pk.t < 25);

  // --- particles, floats, toasts, shake, motes ---
  for (const pt of world.particles) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.96; pt.vy *= 0.96; }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  for (const f of world.floats) { f.life -= dt; f.y -= 26 * dt; }
  world.floats = world.floats.filter((f) => f.life > 0);
  for (const l of world.log) l.t -= dt;
  world.log = world.log.filter((l) => l.t > 0);
  world.shake = Math.max(0, world.shake - 26 * dt);
  for (const m of world.motes) {
    m.x += Math.sin(world.time * 0.4 + m.y * 0.01) * 6 * dt + m.v * 0.2 * dt;
    m.y -= m.v * dt;
    if (m.y < -10) { m.y = WORLD.h + 10; m.x = world.rng.range(0, WORLD.w); }
    if (m.x < -10) m.x = WORLD.w + 10;
    if (m.x > WORLD.w + 10) m.x = -10;
  }
  if (sfx && sfx.setFireLevel) sfx.setFireLevel(Math.max(0, 1 - fireD / 500));
  world.score = playerScore(world);
}
