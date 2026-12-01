// Emberfall's drawing: the world, the firelight, the HUD and every screen,
// all on one canvas so a screenshot always shows the whole game. The palette
// is one system — deep teal night, warm amber fire, ember orange accents —
// and the HUD is drawn in the same art as the world, never a browser chrome.
import { VIEW, WORLD, FIRE, NODES, ENEMY_TYPES, RECIPES, PLAYER, DAY_LEN, NIGHT_LEN, PHASE_FADE } from './config.js';
import { fireRadius, warmthRadius } from './world.js';

const TAU = Math.PI * 2;
const PANEL = 'rgba(8, 12, 22, 0.78)';
const PANEL_LINE = 'rgba(255, 214, 140, 0.28)';
const INK = '#f4ead2';
const DIM = '#b8ad93';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function bar(ctx, x, y, w, h, frac, color, glow) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'; ctx.fill();
  if (frac > 0) {
    rr(ctx, x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * frac), h - 3, (h - 3) / 2);
    ctx.fillStyle = color; ctx.fill();
    if (glow && frac > 0.25) { ctx.shadowColor = color; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0; }
  }
}
function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function panel(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 10); ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1; ctx.stroke();
}

function groundColor(light) {
  const day = [74, 106, 62]; const night = [22, 34, 30];
  const c = day.map((d, i) => Math.round(d + (night[i] - d) * (1 - light)));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function drawWorld(ctx, world, cam) {
  const light = world.light;
  ctx.fillStyle = groundColor(light);
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Soft patches of darker grass so the ground is never a flat slab.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (let i = 0; i < world.decor.length; i += 1) {
    const d = world.decor[i];
    if (d.x < cam.x - 40 || d.x > cam.x + VIEW.w + 40 || d.y < cam.y - 40 || d.y > cam.y + VIEW.h + 40) continue;
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a); ctx.globalAlpha = 0.5;
    if (d.kind === 'grass') { ctx.strokeStyle = '#2c4a28'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-2, -8 * d.s); ctx.moveTo(0, 0); ctx.lineTo(0, -10 * d.s); ctx.moveTo(4, 0); ctx.lineTo(2, -8 * d.s); ctx.stroke(); }
    else if (d.kind === 'flower') { ctx.fillStyle = '#e0789a'; circle(ctx, 0, -4, 3); ctx.fill(); ctx.strokeStyle = '#2c4a28'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -6); ctx.stroke(); }
    else if (d.kind === 'leaf') { ctx.fillStyle = '#a86a2e'; ctx.fillRect(-4, -2, 8 * d.s, 4 * d.s); }
    else { ctx.fillStyle = '#5d5a52'; circle(ctx, 0, 0, 3 * d.s); ctx.fill(); }
    ctx.restore();
  }
  // Nodes: trees, rocks, berry bushes, brambles, mushrooms.
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    if (n.x < cam.x - 60 || n.x > cam.x + VIEW.w + 60 || n.y < cam.y - 60 || n.y > cam.y + VIEW.h + 60) continue;
    const sway = Math.sin(world.time * 0.7 + n.sway) * 0.03;
    if (n.kind === 'tree') {
      ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(sway);
      ctx.fillStyle = '#4a2f1d'; ctx.fillRect(-5, -6, 10, 26);
      ctx.fillStyle = '#c96a2e'; circle(ctx, 0, -26, 24); ctx.fill();
      ctx.fillStyle = '#e07f35'; circle(ctx, -10, -34, 16); ctx.fill();
      ctx.fillStyle = '#8f4a1a'; circle(ctx, 10, -18, 10); ctx.fill();
      if (n.hp < n.maxHp) { ctx.fillStyle = '#f4ead2'; text(ctx, `${n.hp}/${n.maxHp}`, 0, -52, '700 11px system-ui, sans-serif', '#f4ead2', 'center'); }
      ctx.restore();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#8d8578'; circle(ctx, n.x, n.y, 20); ctx.fill();
      ctx.fillStyle = '#a89f8d'; circle(ctx, n.x - 6, n.y - 6, 11); ctx.fill();
      ctx.fillStyle = '#6e675c'; circle(ctx, n.x + 7, n.y + 5, 7); ctx.fill();
    } else if (n.kind === 'berry') {
      ctx.fillStyle = '#2e5d2a'; circle(ctx, n.x, n.y, 15); ctx.fill();
      ctx.fillStyle = '#ff5d7a'; circle(ctx, n.x - 6, n.y - 4, 3.5); ctx.fill(); circle(ctx, n.x + 5, n.y - 6, 3.5); ctx.fill(); circle(ctx, n.x + 1, n.y + 5, 3.5); ctx.fill();
    } else if (n.kind === 'bramble') {
      ctx.strokeStyle = '#6a7a3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(n.x - 12, n.y + 8); ctx.quadraticCurveTo(n.x, n.y - 14, n.x + 12, n.y + 6); ctx.stroke();
      ctx.fillStyle = '#d8e6a0'; circle(ctx, n.x - 5, n.y - 4, 2.5); ctx.fill(); circle(ctx, n.x + 6, n.y - 2, 2.5); ctx.fill();
    } else {
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(n.x - 2, n.y - 6, 4, 10);
      ctx.fillStyle = '#d95f4b'; circle(ctx, n.x, n.y - 8, 7); ctx.fill();
      ctx.fillStyle = '#f4ead2'; circle(ctx, n.x - 2, n.y - 10, 1.5); ctx.fill(); circle(ctx, n.x + 3, n.y - 7, 1.5); ctx.fill();
    }
  }
  // Campfire: stone ring, logs, flame, smoke.
  const flick = 1 + Math.sin(world.time * 11) * 0.08 + Math.sin(world.time * 23) * 0.05;
  ctx.fillStyle = '#6e675c';
  for (let i = 0; i < 8; i += 1) { const a = (i / 8) * TAU; circle(ctx, FIRE.x + Math.cos(a) * 26, FIRE.y + Math.sin(a) * 26, 7); ctx.fill(); }
  ctx.strokeStyle = '#4a2f1d'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(FIRE.x - 14, FIRE.y + 8); ctx.lineTo(FIRE.x + 14, FIRE.y - 8); ctx.moveTo(FIRE.x + 14, FIRE.y + 8); ctx.lineTo(FIRE.x - 14, FIRE.y - 8); ctx.stroke();
  const flameH = 30 * flick * (world.player.fireUpgraded ? 1.35 : 1);
  const fg = ctx.createRadialGradient(FIRE.x, FIRE.y - 10, 2, FIRE.x, FIRE.y - 10, 46 * flick);
  fg.addColorStop(0, 'rgba(255, 236, 160, 0.95)'); fg.addColorStop(0.45, 'rgba(255, 166, 66, 0.85)'); fg.addColorStop(1, 'rgba(255, 90, 30, 0)');
  ctx.fillStyle = fg; circle(ctx, FIRE.x, FIRE.y - 10, 46 * flick); ctx.fill();
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath(); ctx.moveTo(FIRE.x, FIRE.y - 12 - flameH); ctx.quadraticCurveTo(FIRE.x + 12, FIRE.y - 6, FIRE.x, FIRE.y + 4); ctx.quadraticCurveTo(FIRE.x - 12, FIRE.y - 6, FIRE.x, FIRE.y - 12 - flameH); ctx.fill();
  // The warmth ring: a dashed line around the fire, only when the cold
  // bites — step inside it and warmth stops draining. Drawn in the world,
  // before the structures, so walls and traps sit on top of it.
  if (world.phase === 'night' || world.phase === 'dusk') {
    ctx.save();
    ctx.globalAlpha = 0.30 + Math.sin(world.time * 2.2) * 0.08;
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.setLineDash([12, 9]);
    circle(ctx, FIRE.x, FIRE.y, warmthRadius(world)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.85;
    text(ctx, 'WARMTH', FIRE.x, FIRE.y - warmthRadius(world) - 10, '700 11px system-ui, sans-serif', '#ffb347', 'center');
    ctx.restore();
  }
  // Structures.
  for (const s of world.structures) {
    if (s.kind === 'wall') {
      ctx.fillStyle = '#8a6a42'; ctx.fillRect(s.x - 22, s.y - 22, 44, 44);
      ctx.fillStyle = '#a5814f'; ctx.fillRect(s.x - 22, s.y - 22, 44, 10);
      ctx.strokeStyle = '#5d4226'; ctx.lineWidth = 2; ctx.strokeRect(s.x - 22, s.y - 22, 44, 44);
      if (s.hp < s.maxHp) bar(ctx, s.x - 22, s.y - 30, 44, 5, s.hp / s.maxHp, '#e07840', false);
    } else {
      ctx.fillStyle = '#7a6a4a';
      for (let i = 0; i < 5; i += 1) { const a = (i / 5) * TAU; ctx.beginPath(); ctx.moveTo(s.x + Math.cos(a) * 4, s.y + Math.sin(a) * 4); ctx.lineTo(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 16); ctx.lineTo(s.x + Math.cos(a + 0.5) * 4, s.y + Math.sin(a + 0.5) * 4); ctx.fill(); }
      ctx.fillStyle = '#e8e0c8'; circle(ctx, s.x, s.y, 5); ctx.fill();
    }
  }
  // Pickups.
  for (const pk of world.pickups) {
    const bob = Math.sin(pk.t * 5) * 3;
    ctx.fillStyle = '#ff5d7a'; circle(ctx, pk.x, pk.y + bob, 6); ctx.fill();
    ctx.fillStyle = '#2e5d2a'; ctx.fillRect(pk.x - 1, pk.y + bob - 11, 2, 5);
  }
  // Enemies, with their wind-up telegraph drawn loud: a growing glow ring and
  // a swell, a full 0.8–1.0 s before the lunge, so the hit is always readable.
  for (const e of world.enemies) {
    const t = ENEMY_TYPES[e.type];
    const flash = e.flash > 0;
    if (e.state === 'windup') {
      const prog = 1 - Math.max(0, e.stateT) / t.windup;
      ctx.strokeStyle = e.type === 'wolf' ? '#ff8a3c' : '#b7a8ff';
      ctx.lineWidth = 3;
      circle(ctx, e.x, e.y, t.radius + 8 + prog * 14); ctx.globalAlpha = 0.4 + prog * 0.6; ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.save(); ctx.translate(e.x, e.y);
    const squash = e.state === 'windup' ? 1 + (1 - Math.max(0, e.stateT) / t.windup) * 0.25 : 1;
    ctx.scale(squash, 1 / squash);
    if (e.type === 'gloomling') {
      ctx.fillStyle = flash ? '#ffffff' : t.color;
      ctx.beginPath(); ctx.arc(0, 0, t.radius, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(20, 12, 46, 0.9)';
      circle(ctx, -5, -3, 3.5); ctx.fill(); circle(ctx, 5, -3, 3.5); ctx.fill();
      ctx.fillStyle = '#e8e2ff'; circle(ctx, -5, -3, 1.6); ctx.fill(); circle(ctx, 5, -3, 1.6); ctx.fill();
      ctx.strokeStyle = t.color; ctx.lineWidth = 3; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.moveTo(-8, 8); ctx.quadraticCurveTo(0, 16, 8, 8); ctx.stroke(); ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = flash ? '#ffffff' : '#7a4a28';
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 12, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -8); ctx.lineTo(22, -14); ctx.lineTo(20, -2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(22, 14); ctx.lineTo(20, 2); ctx.fill();
      ctx.fillStyle = '#ffcf5e'; circle(ctx, 12, -4, 2.5); ctx.fill();
      ctx.fillStyle = '#3a2412'; ctx.beginPath(); ctx.moveTo(-20, -4); ctx.lineTo(-30, 0); ctx.lineTo(-20, 4); ctx.fill();
    }
    ctx.restore();
    if (e.hp < e.maxHp) bar(ctx, e.x - 16, e.y - t.radius - 12, 32, 5, e.hp / e.maxHp, '#ff6b6b', false);
  }
  // The player: a hooded survivor with an axe, drawn to read at a glance.
  const p = world.player;
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.hurtT > 0 && Math.floor(world.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  const swingA = p.swingT > 0 ? (1 - p.swingT / PLAYER.swingTime) * Math.PI * 1.1 : 0;
  ctx.rotate(p.facing + (p.swingT > 0 ? swingA - 0.5 : 0));
  ctx.fillStyle = '#3b6ea5'; circle(ctx, 0, 0, PLAYER.radius); ctx.fill();
  ctx.fillStyle = '#f4ead2'; circle(ctx, 8, -4, 3); ctx.fill(); circle(ctx, 8, 4, 3); ctx.fill();
  ctx.fillStyle = '#2c4a28'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(12, 0); ctx.lineTo(0, 10); ctx.fill();
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(24, 0); ctx.stroke();
  ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.moveTo(24, -7); ctx.lineTo(32, 0); ctx.lineTo(24, 7); ctx.fill();
  ctx.restore();
  if (p.torch) {
    const tg = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 90);
    tg.addColorStop(0, 'rgba(255, 190, 90, 0.30)'); tg.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = tg; circle(ctx, p.x, p.y, 90); ctx.fill();
  }
  // Particles and floating numbers.
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color; circle(ctx, pt.x, pt.y, pt.size); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of world.floats) {
    ctx.globalAlpha = Math.min(1, f.life);
    text(ctx, f.text, f.x, f.y, '700 14px system-ui, sans-serif', f.color, 'center');
  }
  ctx.globalAlpha = 1;
  // Drifting embers and ash.
  for (const m of world.motes) {
    if (m.x < cam.x - 10 || m.x > cam.x + VIEW.w + 10 || m.y < cam.y - 10 || m.y > cam.y + VIEW.h + 10) continue;
    ctx.globalAlpha = m.ember ? 0.75 : 0.35;
    ctx.fillStyle = m.ember ? '#ffb347' : '#cfd4dc';
    circle(ctx, m.x, m.y, m.s); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawLighting(ctx, world, cam) {
  const dark = (1 - world.light) * 0.66;
  if (dark <= 0.01) return;
  ctx.fillStyle = `rgba(7, 10, 26, ${dark})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Warm pools of light: the fire, then the player (wider with a torch).
  const fx = FIRE.x - cam.x; const fy = FIRE.y - cam.y;
  const fr = fireRadius(world) * 1.7;
  let g = ctx.createRadialGradient(fx, fy, 10, fx, fy, fr);
  g.addColorStop(0, 'rgba(255, 170, 70, 0.34)'); g.addColorStop(1, 'rgba(255, 170, 70, 0)');
  ctx.fillStyle = g; ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  const p = world.player;
  const pr = p.torch ? 150 : 70;
  g = ctx.createRadialGradient(p.x - cam.x, p.y - cam.y, 4, p.x - cam.x, p.y - cam.y, pr);
  g.addColorStop(0, 'rgba(255, 200, 110, 0.22)'); g.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = g; ctx.fillRect(p.x - cam.x - pr, p.y - cam.y - pr, pr * 2, pr * 2);
  // Vignette: the edges of the night close in.
  const vg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.85);
  vg.addColorStop(0, 'rgba(5, 8, 20, 0)'); vg.addColorStop(1, `rgba(5, 8, 20, ${0.25 + dark * 0.3})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawBars(ctx, world) {
  const p = world.player;
  panel(ctx, 14, 12, 268, 92);
  text(ctx, 'SURVIVOR', 26, 28, '700 11px system-ui, sans-serif', DIM);
  const rows = [
    ['Health', p.hp / PLAYER.maxHp, '#ff6b6b', `${Math.ceil(p.hp)}%`],
    ['Hunger', p.hunger / 100, '#9be15d', `${Math.ceil(p.hunger)}%`],
    ['Warmth', p.warmth / 100, '#ffb347', `${Math.ceil(p.warmth)}%`],
  ];
  rows.forEach(([label, frac, color, pct], i) => {
    const y = 40 + i * 20;
    text(ctx, label, 26, y, '600 11px system-ui, sans-serif', INK);
    bar(ctx, 82, y - 6, 138, 11, frac, color, true);
    text(ctx, pct, 228, y, '700 11px system-ui, sans-serif', frac < 0.3 ? '#ff8a7a' : INK);
  });
  if (p.hunger <= 30 || p.warmth <= 30) {
    text(ctx, p.hunger <= 30 ? 'Hungry — eat something!' : 'Freezing — get to the fire!', 26, 116, '700 12px system-ui, sans-serif', '#ff8a7a');
  }
}

function drawClock(ctx, world) {
  const cx = VIEW.w / 2; const cy = 34;
  panel(ctx, cx - 150, 12, 300, 46);
  const cyclePos = ((world.time % (DAY_LEN + PHASE_FADE + NIGHT_LEN + PHASE_FADE)) / (DAY_LEN + PHASE_FADE + NIGHT_LEN + PHASE_FADE));
  ctx.strokeStyle = 'rgba(244, 234, 210, 0.25)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx - 128, cy, 12, 0, TAU); ctx.stroke();
  const sunA = -Math.PI / 2 + cyclePos * TAU;
  ctx.fillStyle = world.phase === 'night' || world.phase === 'dusk' ? '#cfd4dc' : '#ffd166';
  circle(ctx, cx - 128 + Math.cos(sunA) * 12, cy + Math.sin(sunA) * 12, 5); ctx.fill();
  const label = world.won
    ? 'Dawn of Day 6 — you survived'
    : world.over
      ? 'The night took you'
      : world.phase === 'day'
        ? `Day ${world.day} of 5 — night in ${Math.max(0, Math.ceil((DAY_LEN - world.phaseT) + PHASE_FADE))}s`
        : world.phase === 'dusk'
          ? `Dusk — night falls in ${Math.max(0, Math.ceil(PHASE_FADE - world.phaseT))}s`
          : world.phase === 'night'
            ? `Night ${world.night} of 5 — dawn in ${Math.max(0, Math.ceil((NIGHT_LEN - world.phaseT) + PHASE_FADE))}s`
            : `Dawn — day ${world.day + 1} breaks`;
  text(ctx, label, cx - 106, cy + 1, '700 13px system-ui, sans-serif', INK);
}

function drawScore(ctx, world) {
  panel(ctx, VIEW.w - 214, 12, 200, 46);
  text(ctx, `SCORE ${world.score}`, VIEW.w - 202, 28, '700 13px system-ui, sans-serif', INK);
  text(ctx, `${world.stats.kills} foes  ·  ${world.stats.gathered} gathered  ·  ${world.stats.built} built`, VIEW.w - 202, 46, '600 11px system-ui, sans-serif', DIM);
}

function drawInventory(ctx, world, ui) {
  const p = world.player;
  const slots = [
    ['Wood', p.inv.wood, '#c9a06a', ''],
    ['Stone', p.inv.stone, '#b8b0a4', ''],
    ['Berries', p.inv.berries, '#ff5d7a', 'F eat'],
    ['Fiber', p.inv.fiber, '#d8e6a0', ''],
    ['Meals', p.inv.meals, '#ffb347', 'F eat'],
    ['Bandages', p.inv.bandages, '#7dd8ff', 'F use'],
  ];
  const w = 92; const gap = 8; const total = slots.length * (w + gap) - gap;
  let x = (VIEW.w - total) / 2; const y = VIEW.h - 66;
  slots.forEach(([label, count, color, hint], i) => {
    panel(ctx, x, y, w, 44);
    circle(ctx, x + 16, y + 16, 7); ctx.fillStyle = color; ctx.fill();
    text(ctx, label, x + 30, y + 13, '700 12px system-ui, sans-serif', INK);
    text(ctx, `× ${count}`, x + 30, y + 30, '600 12px system-ui, sans-serif', count > 0 ? INK : DIM);
    if (hint && count > 0) text(ctx, hint, x + w - 8, y + 30, '600 10px system-ui, sans-serif', DIM, 'right');
    x += w + gap;
  });
  if (p.torch) {
    panel(ctx, (VIEW.w - total) / 2 - 52, y, 44, 44);
    ctx.fillStyle = '#ffcf5e'; ctx.beginPath(); ctx.moveTo((VIEW.w - total) / 2 - 30, y + 8); ctx.quadraticCurveTo((VIEW.w - total) / 2 - 22, y + 20, (VIEW.w - total) / 2 - 30, y + 34); ctx.quadraticCurveTo((VIEW.w - total) / 2 - 38, y + 20, (VIEW.w - total) / 2 - 30, y + 8); ctx.fill();
  }
  text(ctx, 'WASD move  ·  E / click chop & fight  ·  F eat  ·  C craft  ·  B build  ·  M mute  ·  P pause', VIEW.w / 2, VIEW.h - 10, '600 11px system-ui, sans-serif', DIM, 'center');
}

function drawToasts(ctx, world) {
  world.log.forEach((l, i) => {
    ctx.globalAlpha = Math.min(1, l.t);
    const y = 74 + i * 24;
    text(ctx, l.text, VIEW.w / 2, y, '700 13px system-ui, sans-serif', '#ffe9a8', 'center');
  });
  ctx.globalAlpha = 1;
}

function drawCraftPanel(ctx, world, ui) {
  const x = VIEW.w - 320; const y = 66; const w = 306;
  panel(ctx, x, y, w, 34 + RECIPES.length * 52);
  text(ctx, 'CRAFT  —  press 1–6 or click', x + 14, y + 18, '700 12px system-ui, sans-serif', INK);
  ui.buttons = ui.buttons || [];
  RECIPES.forEach((r, i) => {
    const ry = y + 30 + i * 52;
    const near = Math.hypot(world.player.x - FIRE.x, world.player.y - FIRE.y) <= 170;
    const afford = canAffordLocal(world.player.inv, r.cost);
    const done = r.once && r.id === 'fire2' && world.player.fireUpgraded;
    const have = r.id === 'torch' && world.player.torch;
    ctx.fillStyle = afford && !done && !have ? 'rgba(255, 214, 140, 0.08)' : 'rgba(255,255,255,0.03)';
    rr(ctx, x + 8, ry + 2, w - 16, 46, 8); ctx.fill();
    text(ctx, `${r.key}  ${r.name}`, x + 18, ry + 14, '700 13px system-ui, sans-serif', done || have ? DIM : INK);
    text(ctx, done ? 'Built' : have ? 'Lit' : Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join('  ·  '), x + 18, ry + 32, '600 11px system-ui, sans-serif', afford ? '#9be15d' : '#ff8a7a');
    text(ctx, near ? '' : 'at fire', x + w - 18, ry + 14, '600 11px system-ui, sans-serif', DIM, 'right');
    ui.buttons.push({ id: `craft:${r.id}`, x: x + 8, y: ry + 2, w: w - 16, h: 46 });
  });
  text(ctx, 'Every craft spends what you gathered.', x + 14, y + 34 + RECIPES.length * 52 - 8, '600 11px system-ui, sans-serif', DIM);
}
function canAffordLocal(inv, cost) { return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v); }

function drawBuildHint(ctx, world, ui) {
  const p = world.player;
  const gx = Math.round((ui.mouse.x + ui.cam.x) / 48) * 48;
  const gy = Math.round((ui.mouse.y + ui.cam.y) / 48) * 48;
  const near = Math.hypot(gx - FIRE.x, gy - FIRE.y) <= 460;
  const recipe = RECIPES.find((r) => r.build === ui.buildKind);
  const afford = recipe ? canAffordLocal(p.inv, recipe.cost) : false;
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = near && afford ? '#9be15d' : '#ff8a7a';
  ctx.fillRect(gx - 22, gy - 22, 44, 44);
  ctx.restore();
  ctx.strokeStyle = near && afford ? '#9be15d' : '#ff8a7a'; ctx.lineWidth = 2;
  ctx.strokeRect(gx - 22, gy - 22, 44, 44);
  panel(ctx, VIEW.w / 2 - 190, VIEW.h - 110, 380, 30);
  text(ctx, recipe ? `Placing ${recipe.name} — click to build, right-click / B to stop` : 'Choose wall or trap (4 / 5)', VIEW.w / 2, VIEW.h - 95, '700 12px system-ui, sans-serif', INK, 'center');
}

function drawGuide(ctx, ui) {
  ctx.fillStyle = 'rgba(5, 8, 18, 0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 560; const h = 380; const x = (VIEW.w - w) / 2; const y = (VIEW.h - h) / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'HOW TO SURVIVE', x + 28, y + 34, '700 22px Georgia, serif', INK);
  const steps = [
    ['1  Gather by day', 'Chop trees, crack rocks, pick berries and brambles. The sun is your safe hour.'],
    ['2  Craft at the fire', 'Press C: torch, meals, bandages, walls, traps — and raise the bonfire itself.'],
    ['3  Hold the night', 'Wolves outrun you: build walls, set traps. Stay inside the dashed warmth ring.'],
    ['4  See dawn five times', 'Survive Night 5 and the sun rises on a win. Hunger and cold kill as surely as teeth.'],
  ];
  steps.forEach(([t, b], i) => {
    const sy = y + 70 + i * 62;
    text(ctx, t, x + 28, sy, '700 15px system-ui, sans-serif', '#ffd166');
    text(ctx, b, x + 28, sy + 22, '600 13px system-ui, sans-serif', DIM);
  });
  ui.buttons.push({ id: 'guide:close', x: x + w / 2 - 90, y: y + h - 52, w: 180, h: 38 });
  rr(ctx, x + w / 2 - 90, y + h - 52, 180, 38, 9);
  ctx.fillStyle = '#ffb347'; ctx.fill();
  text(ctx, 'Got it — survive', x + w / 2, y + h - 33, '700 14px system-ui, sans-serif', '#241a08', 'center');
}

function drawTitle(ctx, world, ui) {
  ctx.fillStyle = 'rgba(5, 8, 18, 0.45)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'EMBERFALL', VIEW.w / 2, 168, '700 92px Georgia, serif', '#ffd166', 'center');
  ctx.shadowColor = '#ff9a3c'; ctx.shadowBlur = 34;
  text(ctx, 'EMBERFALL', VIEW.w / 2, 168, '700 92px Georgia, serif', '#ffd166', 'center');
  ctx.shadowBlur = 0;
  text(ctx, 'Survive five nights in the ash-wood. Gather by day. Build by dusk. Hold the fire by night.', VIEW.w / 2, 232, '600 17px system-ui, sans-serif', INK, 'center');
  text(ctx, 'WASD move  ·  E or click to chop & fight  ·  F eat  ·  C craft  ·  B build', VIEW.w / 2, 262, '600 14px system-ui, sans-serif', DIM, 'center');
  const bw = 240; const bh = 54; const bx = VIEW.w / 2 - bw / 2; const by = 330;
  ui.buttons.push({ id: 'title:start', x: bx, y: by, w: bw, h: bh });
  rr(ctx, bx, by, bw, bh, 12); ctx.fillStyle = '#ffb347'; ctx.fill();
  ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0;
  text(ctx, 'BEGIN — DAY 1', VIEW.w / 2, by + 28, '700 19px system-ui, sans-serif', '#241a08', 'center');
  ui.buttons.push({ id: 'title:guide', x: bx, y: by + 70, w: bw, h: 44 });
  rr(ctx, bx, by + 70, bw, 44, 10); ctx.fillStyle = PANEL; ctx.fill(); ctx.strokeStyle = PANEL_LINE; ctx.stroke();
  text(ctx, 'How to survive', VIEW.w / 2, by + 93, '700 15px system-ui, sans-serif', INK, 'center');
  if (ui.best > 0) text(ctx, `Best score: ${ui.best}`, VIEW.w / 2, by + 150, '700 14px system-ui, sans-serif', '#ffd166', 'center');
  text(ctx, 'A complete survival game — health, hunger, warmth, crafting, building, five nights.', VIEW.w / 2, VIEW.h - 26, '600 12px system-ui, sans-serif', DIM, 'center');
}

function drawEnd(ctx, world, ui, won) {
  ctx.fillStyle = won ? 'rgba(20, 26, 10, 0.62)' : 'rgba(12, 6, 10, 0.66)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, won ? 'DAWN OF DAY 6' : 'THE NIGHT TOOK YOU', VIEW.w / 2, 180, '700 64px Georgia, serif', won ? '#ffd166' : '#ff8a7a', 'center');
  text(ctx, won ? 'Five nights survived. The fire never went out — and neither did you.' : world.endReason, VIEW.w / 2, 238, '600 17px system-ui, sans-serif', INK, 'center');
  const rows = [
    ['Score', `${world.score}`],
    ['Nights survived', `${world.day - 1} of 5`],
    ['Foes driven off', `${world.stats.kills}`],
    ['Gathered', `${world.stats.gathered}  ·  Built ${world.stats.built}  ·  Crafted ${world.stats.crafted}`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, VIEW.w / 2 - 130, 300 + i * 32, '600 15px system-ui, sans-serif', DIM);
    text(ctx, v, VIEW.w / 2 + 130, 300 + i * 32, '700 15px system-ui, sans-serif', INK, 'right');
  });
  const bw = 220; const by = 470;
  ui.buttons.push({ id: 'end:again', x: VIEW.w / 2 - bw - 12, y: by, w: bw, h: 50 });
  rr(ctx, VIEW.w / 2 - bw - 12, by, bw, 50, 11); ctx.fillStyle = '#ffb347'; ctx.fill();
  text(ctx, 'PLAY AGAIN', VIEW.w / 2 - bw / 2 - 12, by + 26, '700 16px system-ui, sans-serif', '#241a08', 'center');
  ui.buttons.push({ id: 'end:title', x: VIEW.w / 2 + 12, y: by, w: bw, h: 50 });
  rr(ctx, VIEW.w / 2 + 12, by, bw, 50, 11); ctx.fillStyle = PANEL; ctx.fill(); ctx.strokeStyle = PANEL_LINE; ctx.stroke();
  text(ctx, 'TITLE SCREEN', VIEW.w / 2 + bw / 2 + 12, by + 26, '700 16px system-ui, sans-serif', INK, 'center');
}

function drawPause(ctx, ui) {
  ctx.fillStyle = 'rgba(5, 8, 18, 0.6)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'PAUSED', VIEW.w / 2, 300, '700 56px Georgia, serif', INK, 'center');
  text(ctx, 'Press P to keep surviving', VIEW.w / 2, 352, '600 15px system-ui, sans-serif', DIM, 'center');
  ui.buttons.push({ id: 'pause:resume', x: VIEW.w / 2 - 110, y: 390, w: 220, h: 48 });
  rr(ctx, VIEW.w / 2 - 110, 390, 220, 48, 10); ctx.fillStyle = '#ffb347'; ctx.fill();
  text(ctx, 'RESUME', VIEW.w / 2, 415, '700 16px system-ui, sans-serif', '#241a08', 'center');
}

function drawMute(ctx, ui) {
  const x = VIEW.w - 46; const y = VIEW.h - 112;
  ui.buttons.push({ id: 'ui:mute', x, y, w: 32, h: 32 });
  panel(ctx, x, y, 32, 32);
  // A drawn speaker, never a glyph: cone plus sound arcs, crossed when muted.
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.moveTo(x + 8, y + 13); ctx.lineTo(x + 13, y + 13); ctx.lineTo(x + 17, y + 9); ctx.lineTo(x + 17, y + 23); ctx.lineTo(x + 13, y + 19); ctx.lineTo(x + 8, y + 19); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  if (ui.muted) {
    ctx.beginPath(); ctx.moveTo(x + 20, y + 11); ctx.lineTo(x + 26, y + 21); ctx.moveTo(x + 26, y + 11); ctx.lineTo(x + 20, y + 21); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(x + 19, y + 16, 4, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 19, y + 16, 7, -0.9, 0.9); ctx.stroke();
  }
}

// The frame: world first, then light, then the HUD and the screen on top.
// Returns the clickable buttons of this frame for main.js to hit-test.
export function draw(ctx, world, ui) {
  ui.buttons = [];
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  const cam = { x: ui.cam.x + shakeX, y: ui.cam.y + shakeY };
  ctx.save();
  drawWorld(ctx, world, cam);
  drawLighting(ctx, world, cam);
  ctx.restore();
  if (ui.screen === 'title') { drawTitle(ctx, world, ui); drawMute(ctx, ui); return ui.buttons; }
  drawBars(ctx, world);
  drawClock(ctx, world);
  drawScore(ctx, world);
  drawInventory(ctx, world, ui);
  drawToasts(ctx, world);
  drawMute(ctx, ui);
  if (ui.buildKind) drawBuildHint(ctx, world, ui);
  if (ui.craftOpen) drawCraftPanel(ctx, world, ui);
  if (ui.screen === 'pause') drawPause(ctx, ui);
  if (ui.screen === 'over') drawEnd(ctx, world, ui, false);
  if (ui.screen === 'win') drawEnd(ctx, world, ui, true);
  if (ui.guide) drawGuide(ctx, ui);
  return ui.buttons;
}

export function cameraFor(world) {
  const p = world.player;
  return {
    x: Math.max(0, Math.min(WORLD.w - VIEW.w, p.x - VIEW.w / 2)),
    y: Math.max(0, Math.min(WORLD.h - VIEW.h, p.y - VIEW.h / 2)),
  };
}
