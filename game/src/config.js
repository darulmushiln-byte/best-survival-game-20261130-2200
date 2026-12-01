// Emberfall tuning: every number the game balances on lives here, so a balance
// pass edits one file and the world, the enemies and the recipes all follow it.
export const VIEW = { w: 1280, h: 720 };
export const WORLD = { w: 2400, h: 1600 };
export const DAY_LEN = 75; // seconds of daylight before dusk
export const NIGHT_LEN = 60; // seconds of night before dawn
export const PHASE_FADE = 8; // seconds dusk and dawn take to cross over
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  speed: 178,
  radius: 14,
  maxHp: 100,
  axeDamage: 12,
  axeRange: 54,
  axeArc: 2.0, // radians of the swing's arc
  swingTime: 0.34,
  gatherTime: 0.45, // seconds a chop or pick takes
  pickupRadius: 30,
};

export const FIRE = { x: 1200, y: 800, radius: 220, radiusUpgraded: 330, warmth: 280 };

export const NEEDS = {
  hungerDrain: 0.55, // per second; a full bar lasts about three minutes
  hungerWarn: 30,
  warmthDrainNight: 1.15, // per second, away from the fire at night
  warmthRecover: 5, // per second, inside the fire's warmth
  hpDrainStarving: 2, // per second at zero hunger
  hpDrainFreezing: 2, // per second at zero warmth
  hpRegen: 1.5, // per second while well fed
  regenHungerAbove: 55,
};

// One entry per craftable thing. `build` recipes are placed on the ground
// through build mode instead of landing in the inventory.
export const RECIPES = [
  { id: 'torch', name: 'Torch', key: '1', cost: { wood: 2, fiber: 1 },
    blurb: 'Light that walks with you. Warmth drains half as fast at night.' },
  { id: 'meal', name: 'Hearty Meal', key: '2', cost: { berries: 3 },
    blurb: 'Cooked berries. Restores 45 hunger and 12 health.' },
  { id: 'bandage', name: 'Bandage', key: '3', cost: { fiber: 2 },
    blurb: 'Woven fiber. Restores 30 health at once.' },
  { id: 'wall', name: 'Wooden Wall', key: '4', cost: { wood: 4 }, build: 'wall',
    blurb: 'A stout wall. Blocks gloomlings and wolves until broken.' },
  { id: 'trap', name: 'Spike Trap', key: '5', cost: { wood: 3, stone: 2 }, build: 'trap',
    blurb: 'Hidden spikes. 40 damage to the first three creatures that step on it.' },
  { id: 'fire2', name: 'Bonfire', key: '6', cost: { wood: 8, stone: 6 }, once: true,
    blurb: 'Raise the campfire. A wider ring of light and warmth, for good.' },
];

export const ENEMY_TYPES = {
  gloomling: {
    name: 'Gloomling', hp: 30, speed: 96, damage: 8, radius: 13,
    windup: 1.0, lungeSpeed: 320, lungeTime: 0.45, color: '#8b7ff0',
    daylightBurn: 5, // damage per second while the sun is up
  },
  wolf: {
    name: 'Bramble Wolf', hp: 62, speed: 185, damage: 14, radius: 16,
    windup: 0.8, lungeSpeed: 420, lungeTime: 0.5, color: '#c96a3b',
    daylightBurn: 0, firstNight: 3,
    // Faster than the survivor (178) and never slowed by firelight: a wolf
    // in the open catches you, so walls and traps are the answer, not legs.
  },
  stalker: {
    name: 'Ash Stalker', hp: 26, speed: 212, damage: 6, radius: 11,
    windup: 0.55, lungeSpeed: 380, lungeTime: 0.4, color: '#7fe0a8',
    daylightBurn: 5, firstNight: 2,
    // Frail but the fastest thing in the wood: it darts in a zigzag, so a
    // swing aimed at where it was misses — track it, don't chase it.
  },
  emberfiend: {
    name: 'Emberfiend', hp: 200, speed: 78, damage: 18, radius: 26,
    windup: 1.4, lungeSpeed: 560, lungeTime: 0.6, color: '#ff5a2a',
    daylightBurn: 0, firstNight: 5, boss: true,
    // Night 5 only. Slow to turn, but its charge is telegraphed for a full
    // 1.4 s with a burning line — step aside, then punish it while it
    // recovers. It smashes walls twice as fast as anything else.
  },
};

export const NODES = {
  tree: { hp: 3, yield: { wood: 3 }, respawn: 90, radius: 22 },
  rock: { hp: 3, yield: { stone: 3 }, respawn: 120, radius: 20 },
  berry: { hp: 1, yield: { berries: 2 }, respawn: 60, radius: 16 },
  bramble: { hp: 2, yield: { fiber: 2 }, respawn: 75, radius: 16 },
  mushroom: { hp: 1, yield: { berries: 1 }, respawn: 70, radius: 12 },
};

export const SCORE = { night: 1000, kill: 50, gather: 5, build: 100, craft: 25 };
