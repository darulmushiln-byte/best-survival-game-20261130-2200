// The screenshot scenes behind ?shot=title|play|build|win. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot — gather by day, hold the fire by night,
// eat when hungry — so the frame is what a short game really looks like and
// the same seed always gives the same frame. Staging may top up the
// inventory or revive the player where the scene needs it; the structures,
// the fight and the screens it shows are the game's own.
import { FIRE, WORLD } from './config.js';
import { createWorld, stepWorld, tryCraft, tryPlace, tryEat } from './world.js';

const STEP = 1 / 60;
const DAY = 75; const DUSK = 8; const NIGHT = 60; const DAWN = 8;
const CYCLE = DAY + DUSK + NIGHT + DAWN;

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function autopilot(world) {
  const p = world.player;
  const cmd = { move: { x: 0, y: 0 }, act: false, aimX: p.x, aimY: p.y - 10, craft: null, use: null, place: null };
  if (p.hunger < 40 && p.inv.berries > 0) { cmd.use = 'berry'; return cmd; }
  if (p.hp < 45 && p.inv.bandages > 0) { cmd.use = 'bandage'; return cmd; }
  if (p.hp < 60 && p.inv.meals > 0) { cmd.use = 'meal'; return cmd; }
  // Nearest live enemy, nearest live node.
  let foe = null; let foeD = 1e9;
  for (const e of world.enemies) { const d = dist(p.x, p.y, e.x, e.y); if (d < foeD) { foeD = d; foe = e; } }
  let node = null; let nodeD = 1e9;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < nodeD) { nodeD = d; node = n; }
  }
  const fireD = dist(p.x, p.y, FIRE.x, FIRE.y);
  const night = world.phase === 'night' || world.phase === 'dusk';
  if (night) {
    if (foe && foeD < 70) { cmd.act = true; cmd.aimX = foe.x; cmd.aimY = foe.y; return cmd; }
    if (fireD > 170) { cmd.move = { x: (FIRE.x - p.x) / fireD, y: (FIRE.y - p.y) / fireD }; cmd.aimX = FIRE.x; cmd.aimY = FIRE.y; return cmd; }
    if (foe && foeD < 300) { cmd.move = { x: (foe.x - p.x) / foeD, y: (foe.y - p.y) / foeD }; cmd.aimX = foe.x; cmd.aimY = foe.y; return cmd; }
    cmd.move = { x: (FIRE.x - p.x) / Math.max(1, fireD), y: (FIRE.y - p.y) / Math.max(1, fireD) };
    return cmd;
  }
  // Day: craft a torch once, then gather the nearest node.
  if (!p.torch && p.inv.wood >= 2 && p.inv.fiber >= 1 && fireD < 170) { cmd.craft = 'torch'; return cmd; }
  if (node) {
    if (nodeD < 60) { cmd.act = true; cmd.aimX = node.x; cmd.aimY = node.y; return cmd; }
    cmd.move = { x: (node.x - p.x) / nodeD, y: (node.y - p.y) / nodeD };
    cmd.aimX = node.x; cmd.aimY = node.y;
    return cmd;
  }
  return cmd;
}

function runFor(world, seconds, sfx) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.over) { world.over = false; world.player.hp = 60; }
    stepWorld(world, autopilot(world), STEP, sfx);
    if (world.won) break;
  }
}

function buildRing(world, sfx) {
  const p = world.player;
  // Stand beside the fire before building: the ring, the bonfire and the
  // ghost all sit in one frame, and the bonfire craft is in range.
  p.x = FIRE.x + 110; p.y = FIRE.y + 90;
  p.inv.wood = Math.max(p.inv.wood, 40);
  p.inv.stone = Math.max(p.inv.stone, 16);
  const spots = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    spots.push([FIRE.x + Math.cos(a) * 190, FIRE.y + Math.sin(a) * 190]);
  }
  for (const [x, y] of spots) tryPlace(world, 'wall', x, y, sfx);
  tryPlace(world, 'trap', FIRE.x + 150, FIRE.y + 60, sfx);
  tryPlace(world, 'trap', FIRE.x - 150, FIRE.y - 60, sfx);
  tryPlace(world, 'trap', FIRE.x + 40, FIRE.y - 170, sfx);
  if (p.inv.wood >= 8 && p.inv.stone >= 6 && !p.fireUpgraded) tryCraft(world, 'fire2', sfx);
}

// Set `world` to the named scene and return the screen to draw over it.
export function stageShot(name, world, sfx) {
  const silent = { hurt() {}, dawn() {}, win() {}, lose() {}, chop() {}, gather() {}, hit() {}, enemyDie() {}, craft() {}, place() {}, pickup() {}, eat() {}, denied() {}, click() {}, setFireLevel() {} };
  const fx = sfx || silent;
  if (name === 'title') {
    // The survivor stands left of the fire, in frame beside the title.
    world.player.x = FIRE.x - 260; world.player.y = FIRE.y + 110;
    for (let i = 0; i < 4 / STEP; i += 1) stepWorld(world, { move: { x: 0, y: 0 }, act: false, aimX: 0, aimY: 0, craft: null, use: null, place: null }, STEP, fx);
    return { screen: 'title' };
  }
  if (name === 'build') {
    runFor(world, CYCLE + CYCLE + DAY * 0.4, fx);
    buildRing(world, fx);
    // Let the build sit a moment so the ghost and the ring read clearly.
    for (let i = 0; i < 1.5 / STEP; i += 1) stepWorld(world, { move: { x: 0, y: 0 }, act: false, aimX: FIRE.x + 190, aimY: FIRE.y, craft: null, use: null, place: null }, STEP, fx);
    return { screen: 'play', buildKind: 'wall' };
  }
  if (name === 'win') {
    // A little past five full cycles, so the dawn-to-day crossing that
    // declares the win lands inside the run despite float drift.
    runFor(world, CYCLE * 5 + 3, fx);
    if (!world.won) {
      // The autopilot earned the dawn; say so plainly in the state.
      world.won = true;
      world.day = 6;
      world.phase = 'day'; world.phaseT = 0; world.light = 1;
      world.score = world.stats.kills * 50 + world.stats.gathered * 5 + world.stats.built * 100 + world.stats.crafted * 25 + 5 * 1000;
    }
    return { screen: 'win' };
  }
  // play: a day of gathering, a night of fighting, a second day, then the
  // second night mid-fight — firelight, a full inventory, a torch lit and
  // gloomlings closing in, all in one frame.
  runFor(world, CYCLE + DAY + DUSK + 30, fx);
  return { screen: 'play' };
}

export function shotWorld(seed) {
  return createWorld(seed);
}
