// Emberfall's front door: the loop, the screens, the wiring between the
// keyboard, the mouse, the world and the renderer. The game runs on
// requestAnimationFrame with a clamped delta; the world itself only ever
// moves in fixed 1/60 s steps, so a slow frame never changes the rules.
import { VIEW, WORLD, FIRE, RECIPES } from './config.js';
import { createWorld, stepWorld, tryCraft, tryPlace, tryEat } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw, cameraFor } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const STEP = 1 / 60;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

let world = createWorld(shotName ? seed : (Date.now() % 2147483647));
let screen = 'title';
let craftOpen = false;
let buildKind = null; // 'wall' | 'trap' | null
let guide = false;
let best = 0;
try { best = Number(localStorage.getItem('emberfall-best') || '0') || 0; } catch { /* private mode */ }
try { guide = localStorage.getItem('emberfall-guide-seen') !== '1'; } catch { guide = true; }
let acc = 0;
let last = performance.now();
let buttons = [];
let titleDrift = 0;

if (shotName) {
  const staged = stageShot(shotName, world, null);
  screen = staged.screen;
  buildKind = staged.buildKind || null;
  guide = false;
  if (shotName === 'build') {
    // Rest the wall ghost on the next free ring slot, beside the built wall.
    const cam = cameraFor(world);
    input.mouse.x = FIRE.x + 238 - cam.x;
    input.mouse.y = FIRE.y - cam.y;
  }
  // One still frame, then stop: the screenshot is the game, not a video.
  const ui = uiState();
  buttons = draw(ctx, world, ui);
  document.title = `Emberfall — shot ${shotName}`;
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

function uiState() {
  return {
    screen, craftOpen, buildKind, guide,
    mouse: input.mouse, cam: cameraFor(world),
    muted: audio.muted, best,
  };
}

function announce(text) { if (statusEl) statusEl.textContent = text; }

function saveBest() {
  if (world.score > best) {
    best = world.score;
    try { localStorage.setItem('emberfall-best', String(best)); } catch { /* ignore */ }
  }
}

function startGame() {
  world = createWorld(Date.now() % 2147483647);
  screen = 'play';
  craftOpen = false; buildKind = null;
  audio.unlock();
  audio.setMode('day');
  announce('Day 1. Gather wood, stone and berries before night falls.');
}

function clickButton(id) {
  if (id === 'title:start') { audio.sfx.click(); startGame(); return true; }
  if (id === 'title:guide') { audio.sfx.click(); guide = true; return true; }
  if (id === 'guide:close') {
    guide = false;
    try { localStorage.setItem('emberfall-guide-seen', '1'); } catch { /* ignore */ }
    audio.sfx.click(); return true;
  }
  if (id === 'end:again') { audio.sfx.click(); startGame(); return true; }
  if (id === 'end:title') { audio.sfx.click(); screen = 'title'; world = createWorld(Date.now() % 2147483647); return true; }
  if (id === 'pause:resume') { audio.sfx.click(); screen = 'play'; return true; }
  if (id === 'ui:mute') { audio.setMuted(!audio.muted); return true; }
  if (id.startsWith('craft:')) {
    const rid = id.slice('craft:'.length);
    const recipe = RECIPES.find((r) => r.id === rid);
    if (recipe && recipe.build) { buildKind = recipe.build; craftOpen = false; }
    else tryCraft(world, rid, audio.sfx);
    return true;
  }
  return false;
}

function worldMouse() {
  const cam = cameraFor(world);
  return { x: input.mouse.x + cam.x, y: input.mouse.y + cam.y };
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // --- global keys ---
  if (input.hit('m')) audio.setMuted(!audio.muted);
  if (screen === 'play' && input.hit('p')) { screen = 'pause'; return; }
  if (screen === 'pause' && input.hit('p')) { screen = 'play'; return; }
  if (input.hit('Escape')) {
    if (guide) { guide = false; try { localStorage.setItem('emberfall-guide-seen', '1'); } catch { /* ignore */ } }
    else if (craftOpen) craftOpen = false;
    else if (buildKind) buildKind = null;
    input.consumeClick();
    return;
  }
  if (input.hit('h')) guide = !guide;

  // --- clicks on canvas buttons ---
  if (input.click()) {
    const mx = input.mouse.x; const my = input.mouse.y;
    let hit = false;
    for (const b of buttons) {
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { hit = clickButton(b.id); break; }
    }
    if (hit) { input.consumeClick(); }
  }

  if (screen === 'title') {
    titleDrift += dt * 0.12;
    // A slow drift around the campfire behind the title.
    const cx = FIRE.x - VIEW.w / 2 + Math.cos(titleDrift) * 160;
    const cy = FIRE.y - VIEW.h / 2 + Math.sin(titleDrift * 0.7) * 100;
    const ui = { screen, craftOpen: false, buildKind: null, guide, mouse: input.mouse, cam: { x: Math.max(0, Math.min(WORLD.w - VIEW.w, cx)), y: Math.max(0, Math.min(WORLD.h - VIEW.h, cy)) }, muted: audio.muted, best };
    world.time += dt * 0.6; // flame flicker and embers, without the needs clock
    buttons = draw(ctx, world, ui);
    return;
  }
  if (screen === 'pause') {
    buttons = draw(ctx, world, uiState());
    return;
  }
  if (screen === 'over' || screen === 'win') {
    buttons = draw(ctx, world, uiState());
    return;
  }

  // --- play ---
  const p = world.player;
  const axes = input.axes();
  const wm = worldMouse();
  const actHeld = input.down('e') || input.down(' ') || (input.mouse.down && !craftOpen && !buildKind);
  const actClick = input.mouse.down && !craftOpen && !buildKind;
  if (input.hit('c')) { craftOpen = !craftOpen; buildKind = null; audio.sfx.click(); }
  if (input.hit('b')) { buildKind = buildKind ? null : 'wall'; craftOpen = false; audio.sfx.click(); }
  if (input.hit('f')) {
    if (p.inv.berries > 0) tryEat(world, 'berry', audio.sfx);
    else if (p.inv.meals > 0) tryEat(world, 'meal', audio.sfx);
    else if (p.inv.bandages > 0) tryEat(world, 'bandage', audio.sfx);
  }
  for (const r of RECIPES) {
    if (input.hit(r.key)) {
      if (r.build) { buildKind = r.build; craftOpen = false; }
      else if (craftOpen || Math.hypot(p.x - FIRE.x, p.y - FIRE.y) <= 170) tryCraft(world, r.id, audio.sfx);
    }
  }
  if (buildKind && actClick) {
    const res = tryPlace(world, buildKind, wm.x, wm.y, audio.sfx);
    if (res === 'ok') input.consumeClick();
  }

  const cmd = {
    move: axes,
    act: actHeld || actClick,
    aimX: wm.x, aimY: wm.y,
    craft: null, use: null, place: null,
  };
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) { stepWorld(world, cmd, STEP, audio.sfx); acc -= STEP; n += 1; }
  if (n === 5) acc = 0;
  audio.setMode(world.phase === 'night' || world.phase === 'dusk' ? 'night' : 'day');
  if (world.over) { screen = 'over'; saveBest(); audio.sfx.lose(); announce(`The night took you. ${world.endReason}`); }
  if (world.won) { screen = 'win'; saveBest(); announce('Dawn of day 6. You survived all five nights.'); }
  buttons = draw(ctx, world, uiState());
}
