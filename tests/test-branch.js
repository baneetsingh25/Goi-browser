import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levelData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/extracted/level_data.json'), 'utf-8'));

const sim = new PhysicsWorld(levelData);

// Reset player right in front of the Dead Tree
// Rock base is at x=-30.8, y=-1.8
sim.resetPlayer(-30.8, -1.8);

// Settle onto rock
for (let i = 0; i < 60; i++) sim.step(1 / 60);

console.log(`Settled at Deadtree base: Pot (${sim.state.potPos.x.toFixed(2)}, ${sim.state.potPos.y.toFixed(2)})`);

const startY = sim.state.potPos.y;

// 1. Raise hammer up near torso/chin to clear tree trunk
sim.setHammerTargetOffset(0.4, 2.2);
for (let i = 0; i < 20; i++) sim.step(1 / 60);

// 2. Extend hammer out over the first branch (branch tip is at x = -29.45, y = -0.37)
sim.setHammerTargetOffset(1.6, 2.2);
for (let i = 0; i < 20; i++) sim.step(1 / 60);

console.log(`Hammer over branch: Hammer (${sim.state.hammerPos.x.toFixed(2)}, ${sim.state.hammerPos.y.toFixed(2)})`);

// 3. Lay stick across the branch and pull down to vault up into the tree:
let maxY = sim.state.potPos.y;
for (let i = 0; i < 45; i++) {
  const t = (i + 1) / 45;
  sim.setHammerTargetOffset(1.6, 2.2 - t * 2.4);
  sim.step(1 / 60);
  if (sim.state.potPos.y > maxY) maxY = sim.state.potPos.y;
}

console.log(`Max Pot Y during branch pull: ${maxY.toFixed(2)} (Start Y: ${startY.toFixed(2)})`);
console.log(`Height gain: ${(maxY - startY).toFixed(2)}m`);

if (maxY < startY + 1.2) {
  console.error(`❌ FAILED: Height gain should be >= 1.2m, got ${(maxY - startY).toFixed(2)}m`);
  process.exit(1);
} else {
  console.log(`✅ PASS: Stick rested across first branch and vaulted Diogenes +${(maxY - startY).toFixed(2)}m up into Deadtree!`);
}
