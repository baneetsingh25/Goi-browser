/**
 * @file verify-physics.js
 * Headless automated physics verification suite for PhysicsWorld.js.
 * Validates gravity, ground stability, free-air hammer tracking, lever lifting,
 * fast-flick pogo vaulting, horizontal rowing, zone checkpoints, and summit detection.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PhysicsWorld, PHYSICS_CONSTANTS } from '../src/physics/PhysicsWorld.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levelDataPath = path.resolve(__dirname, '../public/extracted/level_data.json');
const levelData = JSON.parse(fs.readFileSync(levelDataPath, 'utf-8'));

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    process.exit(1);
  } else {
    console.log(`✅ PASS: ${message}`);
  }
}

console.log('=== Running Getting Over It v1.7 — Extracted Box2D Physics Verification ===\n');

let summitTriggered = false;
const sim = new PhysicsWorld(levelData, {
  onSummitReached: () => {
    summitTriggered = true;
  }
});

// 0. Verify Extracted Level1 Data Integrity
assert(
  levelData.colliders.length === 302,
  `Loaded all 302 extracted 2D colliders from GettingOverIt_Data/level1 (got ${levelData.colliders.length})`
);
assert(
  sim.spawners.length === 23,
  `Loaded all 23 official DebugSpawners from GettingOverIt_Data/level1 (got ${sim.spawners.length})`
);

// 1. Test Gravity & Ground Landing Stability at Authentic Spawn (-44.28, -2.05)
const spawnX = PHYSICS_CONSTANTS.SPAWN_X;
const spawnY = PHYSICS_CONSTANTS.SPAWN_Y;
sim.resetPlayer(spawnX, spawnY);
for (let i = 0; i < 90; i++) {
  sim.step(1 / 60);
}
console.log(
  `1. Settling at authentic spawn (${spawnX}, ${spawnY}) -> potPos=(${sim.state.potPos.x.toFixed(3)}, ${sim.state.potPos.y.toFixed(3)}), grounded=${sim.state.isPotGrounded}`
);
assert(
  sim.state.isPotGrounded,
  'Cauldron settles and detects ground contact on extracted starting PolygonCollider2D'
);
assert(
  sim.state.potPos.y > -4.0 && sim.state.potPos.y < 0.0,
  `Cauldron rests stably on the starting ground collider (y=${sim.state.potPos.y.toFixed(3)}m)`
);

// 2. Test Free-Air Hammer Tracking (up to 3.5m MAX_REACH)
sim.setHammerTargetOffset(0.0, 2.8);
for (let i = 0; i < 20; i++) {
  sim.step(1 / 60);
}
const expectedHammerY = sim.state.shoulderPos.y + 2.8;
console.log(
  `2. Free-air hammer target y=${expectedHammerY.toFixed(3)}, actual y=${sim.state.hammerPos.y.toFixed(3)}`
);
assert(
  Math.abs(sim.state.hammerPos.y - expectedHammerY) < 0.1,
  'Hammer tracks free-air mouse target accurately'
);

// 3. Test Slow Lever Push Against Extracted Ground (Lifting the Cauldron)
const restingY = sim.state.potPos.y;
for (let i = 0; i < 45; i++) {
  const t = (i + 1) / 45;
  sim.setHammerTargetOffset(0.25, 1.0 - t * 3.8);
  sim.step(1 / 60);
}
console.log(
  `3. Slow lever push down -> Cauldron lifted from y=${restingY.toFixed(2)}m to y=${sim.state.potPos.y.toFixed(2)}m`
);
assert(
  sim.state.potPos.y > restingY + 0.85,
  `Slow downward hammer press against extracted terrain lifts cauldron upward (lifted to ${sim.state.potPos.y.toFixed(2)}m)`
);

// 4. Test Clean Release When Lifting Hammer Back Up Into Free Air
for (let i = 0; i < 15; i++) {
  sim.setHammerTargetOffset(0.2, 2.4);
  sim.step(1 / 60);
}
assert(
  !sim.state.isHammerGrounded,
  'Hammer detaches cleanly when pulled up into open air (no sticky floor)'
);

// 5. Test Fast Downward Flick (Pogo Vault Jump) on Extracted Terrain
sim.resetPlayer(spawnX, spawnY);
for (let i = 0; i < 40; i++) sim.step(1 / 60);
const baseGroundY = sim.state.potPos.y;
sim.setHammerTargetOffset(0.15, 1.5);
for (let i = 0; i < 10; i++) sim.step(1 / 60);

let maxPogoHeight = sim.state.potPos.y;
for (let i = 0; i < 45; i++) {
  if (i < 8) {
    const frac = (i + 1) / 8;
    sim.setHammerTargetOffset(0.15, 1.5 - frac * 4.8);
  }
  sim.step(1 / 60);
  if (sim.state.potPos.y > maxPogoHeight) {
    maxPogoHeight = sim.state.potPos.y;
  }
}
const jumpGain = maxPogoHeight - baseGroundY;
console.log(
  `5. Fast downward pogo flick -> Max cauldron height gain: +${jumpGain.toFixed(2)}m (from ${baseGroundY.toFixed(2)}m to ${maxPogoHeight.toFixed(2)}m)`
);
assert(
  jumpGain > 2.2,
  `Fast downward flick launches cauldron into a high pogo vault (+${jumpGain.toFixed(2)}m)`
);

// 6. Test Horizontal Rowing / Pulling Across Extracted Starting Ground
sim.resetPlayer(spawnX, spawnY);
for (let i = 0; i < 40; i++) sim.step(1 / 60);
const startX = sim.state.potPos.x;
sim.setHammerTargetOffset(2.4, -0.3);
for (let i = 0; i < 10; i++) sim.step(1 / 60);
for (let i = 0; i < 35; i++) {
  const frac = (i + 1) / 35;
  sim.setHammerTargetOffset(2.4 - frac * 2.0, -1.65);
  sim.step(1 / 60);
}
console.log(
  `6. Horizontal row pull -> Cauldron moved from x=${startX.toFixed(2)}m to x=${sim.state.potPos.x.toFixed(2)}m`
);
assert(
  sim.state.potPos.x > startX + 0.5,
  `Rowing motion pulls cauldron forward horizontally across extracted rock (deltaX = +${(sim.state.potPos.x - startX).toFixed(2)}m)`
);

// 7. Test Stick Resting & Vault Over First Branch of Deadtree (-30.85, -2.28)
sim.resetPlayer(-30.8, -1.8, true);
for (let i = 0; i < 40; i++) sim.step(1 / 60);
const dtStartY = sim.state.potPos.y;

// Circle hammer over branch
sim.setHammerTargetOffset(0.4, 2.2);
for (let i = 0; i < 15; i++) sim.step(1 / 60);
sim.setHammerTargetOffset(1.6, 2.2);
for (let i = 0; i < 15; i++) sim.step(1 / 60);

let dtMaxY = sim.state.potPos.y;
for (let i = 0; i < 45; i++) {
  const t = (i + 1) / 45;
  sim.setHammerTargetOffset(1.6, 2.2 - t * 2.4);
  sim.step(1 / 60);
  if (sim.state.potPos.y > dtMaxY) dtMaxY = sim.state.potPos.y;
}
const dtGain = dtMaxY - dtStartY;
console.log(
  `7. Deadtree branch stick vault -> Lifted cauldron +${dtGain.toFixed(2)}m (from ${dtStartY.toFixed(2)}m to ${dtMaxY.toFixed(2)}m)`
);
assert(
  dtGain > 1.2,
  `Hammer shaft rests physically on Deadtree first branch and vaults Diogenes (+${dtGain.toFixed(2)}m)`
);

// 8. Verify Radio Tower Summit Detection (Spawn22 at 62.05, 359.61)
const radioSpawner = sim.spawners[21];
sim.resetPlayer(radioSpawner.x, radioSpawner.y, true);
for (let i = 0; i < 30; i++) sim.step(1 / 60);
assert(
  summitTriggered && sim.state.summitReached,
  `Reaching the Radio Tower Summit (${radioSpawner.x}, ${radioSpawner.y}) triggers Victory state`
);

console.log('\n🎉 ALL EXTRACTED GETTING OVER IT v1.7 PHYSICS & COLLIDER SUITES PASSED!');
