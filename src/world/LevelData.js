/**
 * @file LevelData.js
 * Defines the complete vertical climbing course ("Mount Sisyphus") from 0m to 120m.
 * All coordinates are in meters in the X-Y physics plane (Y is vertical altitude).
 * Calibrated specifically for:
 *   - Cauldron base offset: -0.55m from pot center
 *   - Shoulder pivot offset: +0.55m from pot center (1.10m above ground when resting)
 *   - Hammer max reach: 3.55m from shoulder (can hook ledges up to ~4.3m high from standing,
 *     or vault ~6.2m high with a fast downward pogo flick).
 */

export const ZONES = [
  {
    id: 'zone-1',
    name: 'Zone I: Base Camp & The Gnarled Oak',
    minY: 0,
    maxY: 22,
    checkpoint: { x: 0, y: 1.2 },
    ambientColor: 0x1e293b,
    skyTop: '#090d16',
    skyBottom: '#1e293b',
    quote: 'Every ascent begins in the mud, armed only with a hammer and stubbornness.'
  },
  {
    id: 'zone-2',
    name: 'Zone II: Devil’s Chimney & Granite Quarry',
    minY: 22,
    maxY: 48,
    checkpoint: { x: 11.2, y: 23.8 },
    ambientColor: 0x27272a,
    skyTop: '#0c0a1d',
    skyBottom: '#312e81',
    quote: 'Between two cold stones, pressure becomes upward motion.'
  },
  {
    id: 'zone-3',
    name: 'Zone III: Abandoned Scaffolding & The Giant Oar',
    minY: 48,
    maxY: 74,
    checkpoint: { x: -4.5, y: 50.2 },
    ambientColor: 0x292524,
    skyTop: '#181028',
    skyBottom: '#4c1d95',
    quote: 'Rust and timber left by previous climbers who thought stairs were too easy.'
  },
  {
    id: 'zone-4',
    name: 'Zone IV: Frostbite Ledge & The Iron Lanterns',
    minY: 74,
    maxY: 98,
    checkpoint: { x: 10.5, y: 76.2 },
    ambientColor: 0x1e3a5f,
    skyTop: '#081c24',
    skyBottom: '#0e7490',
    quote: 'Precision over haste. One careless swing above the abyss undoes a hundred careful hooks.'
  },
  {
    id: 'zone-5',
    name: 'Zone V: Celestial Radio Spire & The Summit',
    minY: 98,
    maxY: 130,
    checkpoint: { x: -2.0, y: 100.2 },
    ambientColor: 0x3b2f1e,
    skyTop: '#090514',
    skyBottom: '#b45309',
    quote: 'The air grows thin. Only the summit remains above you.'
  }
];

export const FALL_QUOTES = [
  'Gravity never takes a coffee break. Breathe, reset your grip, and climb again.',
  'To fall is to measure the mountain twice.',
  'A single slip of the wrist—and suddenly you are intimately reacquainted with the valley.',
  'Frustration is heavier than the cauldron. Leave it at the bottom.',
  'No save files in nature, only muscle memory and patience.',
  'The rocks did not move; only your ambition exceeded your friction.',
  'Every great climber knows the view from the bottom better than anyone.'
];

export const SUMMIT_ALTITUDE = 118.0;

/**
 * Helper to create obstacle definitions cleanly.
 * angle is in degrees (counter-clockwise).
 */
function box(id, x, y, width, height, angleDeg = 0, material = 'rock', extra = {}) {
  return {
    id,
    shape: 'box',
    x,
    y,
    width,
    height,
    angle: (angleDeg * Math.PI) / 180,
    material,
    friction: getDefaultFriction(material),
    ...extra
  };
}

function circle(id, x, y, radius, material = 'rock', extra = {}) {
  return {
    id,
    shape: 'circle',
    x,
    y,
    radius,
    angle: 0,
    material,
    friction: getDefaultFriction(material),
    ...extra
  };
}

function getDefaultFriction(material) {
  switch (material) {
    case 'grass': return 0.92;
    case 'rock': return 0.88;
    case 'wood': return 0.82;
    case 'metal': return 0.76;
    case 'gold': return 0.90;
    case 'ice': return 0.08;
    default: return 0.85;
  }
}

export const LEVEL_OBSTACLES = [
  // =========================================================================
  // ZONE 1: BASE CAMP & THE GNARLED OAK (0m - 22m)
  // =========================================================================
  // Starting ground bed
  box('ground-main', 0, -1.5, 28, 3.0, 0, 'grass', { depth: 5.0, label: 'Starting Meadow' }),
  // Left boundary cliff at spawn so player doesn't wander off left forever
  box('cliff-left-bound', -13.5, 6.0, 3.0, 16.0, 0, 'rock', { depth: 4.5 }),
  circle('spawn-stump', -4.2, 0.4, 0.75, 'wood', { label: 'Practice Stump' }),

  // Warm-up stepping boulders to the right
  circle('boulder-1', 3.4, 0.7, 1.15, 'rock'),
  box('ledge-1', 6.2, 1.8, 3.0, 1.2, 4, 'rock'),
  circle('boulder-2', 8.8, 3.2, 1.25, 'rock'),

  // The Gnarled Dead Tree (iconic first test: hook the horizontal limbs!)
  box('tree-trunk-base', 11.8, 4.5, 1.3, 6.5, -6, 'wood', { depth: 1.6 }),
  box('tree-branch-low', 9.7, 5.7, 3.4, 0.55, 8, 'wood', { depth: 1.1, isHookLedge: true }),
  box('tree-trunk-upper', 12.1, 9.2, 1.1, 5.2, 5, 'wood', { depth: 1.4 }),
  box('tree-branch-high', 9.6, 9.0, 3.8, 0.55, -5, 'wood', { depth: 1.1, isHookLedge: true }),
  box('tree-crown-ledge', 13.4, 11.6, 3.6, 0.7, 2, 'wood', { depth: 1.4 }),

  // Stepping back left over the Old Quarry Arch (11.5m -> 22m)
  circle('arch-boulder-1', 9.2, 13.2, 1.2, 'rock'),
  box('arch-ledge-1', 5.8, 15.2, 3.4, 0.9, -4, 'rock'),
  circle('arch-boulder-2', 2.6, 17.4, 1.15, 'rock'),
  box('arch-ledge-2', 5.6, 19.8, 3.2, 0.9, 3, 'rock'),
  // Zone 2 Checkpoint Platform
  box('z2-checkpoint-plat', 10.6, 22.0, 5.2, 1.2, 0, 'rock', { isCheckpoint: true, zoneIndex: 1 }),

  // =========================================================================
  // ZONE 2: DEVIL'S CHIMNEY & GRANITE QUARRY (22m - 48m)
  // =========================================================================
  // Vertical chimney with alternating side ledges inside (classic GOI chimney climb!)
  box('chimney-wall-left', 7.8, 29.5, 1.2, 13.5, 0, 'rock', { depth: 3.0 }),
  box('chimney-wall-right', 13.6, 29.5, 1.2, 13.5, 0, 'rock', { depth: 3.0 }),
  // Internal tooth ledges inside the chimney for reliable hooking/wedging
  box('chimney-tooth-1', 12.3, 25.2, 1.8, 0.65, 0, 'rock'),
  box('chimney-tooth-2', 9.1, 28.0, 1.8, 0.65, 0, 'rock'),
  box('chimney-tooth-3', 12.3, 30.8, 1.8, 0.65, 0, 'rock'),
  box('chimney-tooth-4', 9.1, 33.6, 1.8, 0.65, 0, 'rock'),
  box('chimney-top-right', 14.5, 36.2, 3.6, 1.0, 0, 'rock'),
  box('chimney-top-left', 6.4, 36.4, 3.8, 1.0, 0, 'rock'),

  // Granite Quarry Sloped Ascent (heading left from top of chimney)
  circle('quarry-knob-1', 3.4, 38.6, 1.05, 'rock'),
  box('quarry-ramp-1', 0.2, 41.0, 3.8, 0.85, -12, 'rock'),
  circle('quarry-knob-2', -2.8, 43.4, 1.1, 'rock'),
  box('quarry-ledge-high', -0.4, 46.0, 3.2, 0.85, 4, 'rock'),

  // Zone 3 Checkpoint Platform
  box('z3-checkpoint-plat', -4.8, 48.4, 5.2, 1.2, 0, 'wood', { isCheckpoint: true, zoneIndex: 2 }),

  // =========================================================================
  // ZONE 3: ABANDONED SCAFFOLDING & THE GIANT OAR (48m - 74m)
  // =========================================================================
  // Steel I-beams and wooden planks zig-zagging upward
  box('girder-1', -8.2, 51.2, 3.6, 0.65, 0, 'metal'),
  box('plank-1', -4.8, 54.0, 3.4, 0.55, 6, 'wood'),
  box('girder-2', -1.2, 56.8, 3.6, 0.65, 0, 'metal'),
  // The Giant Wooden Oar / Seesaw Ramp
  box('giant-oar', 3.2, 59.6, 5.2, 0.55, 16, 'wood', { label: 'The Giant Oar' }),
  circle('oar-fulcrum', 3.2, 58.7, 0.7, 'metal'),

  // Steel Crane Hook & Container Ledges
  box('crane-beam-1', 7.4, 62.4, 3.4, 0.65, 0, 'metal'),
  circle('steel-drum-1', 10.4, 65.0, 1.0, 'metal'),
  box('crane-beam-2', 7.2, 67.8, 3.5, 0.65, -4, 'metal'),
  box('scaff-top', 10.6, 70.6, 3.4, 0.7, 0, 'wood'),
  circle('scaff-boulder', 7.6, 72.8, 1.05, 'rock'),

  // Zone 4 Checkpoint Platform (above the Snake Pit drop on the right!)
  box('z4-checkpoint-plat', 11.0, 74.6, 5.0, 1.2, 0, 'rock', { isCheckpoint: true, zoneIndex: 3 }),

  // =========================================================================
  // ZONE 4: FROSTBITE LEDGE & THE IRON LANTERNS (74m - 98m)
  // =========================================================================
  // Icy sloped hazard paired with rock piton hooks above it so player can hook over the ice!
  box('ice-slope-1', 6.8, 77.2, 4.2, 0.8, -18, 'ice', { label: 'Frostbite Slope' }),
  circle('ice-piton-1', 6.4, 79.4, 0.55, 'metal', { isLantern: true }),
  box('rock-refuge-1', 2.8, 80.2, 3.2, 0.9, 0, 'rock'),

  // Hanging Iron Lanterns & Anvil Crags (precision hooks!)
  circle('lantern-1', -0.4, 82.8, 0.62, 'metal', { isLantern: true }),
  box('anvil-ledge-1', -3.6, 84.8, 3.0, 0.85, 0, 'metal', { label: 'The Anvil' }),
  circle('lantern-2', -6.6, 87.4, 0.62, 'metal', { isLantern: true }),
  box('crag-ledge-2', -3.4, 89.8, 3.2, 0.85, 5, 'rock'),
  box('ice-slope-2', -0.2, 92.2, 3.4, 0.75, 15, 'ice'),
  circle('lantern-3', -0.4, 94.4, 0.62, 'metal', { isLantern: true }),
  box('crag-ledge-3', -3.4, 96.4, 3.0, 0.85, 0, 'rock'),

  // Zone 5 Checkpoint Platform
  box('z5-checkpoint-plat', -1.8, 98.8, 4.8, 1.1, 0, 'rock', { isCheckpoint: true, zoneIndex: 4 }),

  // =========================================================================
  // ZONE 5: CELESTIAL RADIO SPIRE & THE SUMMIT (98m - 120m)
  // =========================================================================
  // Narrow Radio Tower Lattice Struts leading straight to the heavens
  box('tower-strut-1', 1.6, 101.6, 2.8, 0.55, 0, 'metal'),
  box('tower-strut-2', -1.4, 104.4, 2.6, 0.55, 0, 'metal'),
  box('tower-strut-3', 1.6, 107.2, 2.6, 0.55, 0, 'metal'),
  circle('tower-dish-hub', -1.2, 110.0, 0.85, 'metal'),
  box('tower-strut-4', 1.4, 112.6, 2.5, 0.55, 0, 'metal'),
  circle('summit-approach-rock', -1.0, 115.2, 0.95, 'rock'),

  // THE GOLDEN SUMMIT ALTAR (Finish Point at 118m!)
  box('summit-pedestal', 0.0, 118.0, 7.5, 1.4, 0, 'gold', {
    isSummit: true,
    depth: 4.0,
    label: 'The Celestial Summit'
  })
];
