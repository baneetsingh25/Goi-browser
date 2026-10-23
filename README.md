# Getting Over It — Browser Edition

An original browser-based 3D physics climbing game inspired by *Getting Over It with Bennett Foddy*, built for a college minor project using **Three.js (WebGL 2.0)**, **Planck.js (Box2D 180Hz planar physics)**, and **Web Audio API procedural synthesis**.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (http://localhost:5173)
npm run dev

# 3. Run the automated headless physics & checkpoint verification suite
npm run test:physics

# 4. Build production bundle into dist/
npm run build
```

---

## Core Features

- **Authentic Coupled Box2D Hammer & Cauldron Physics (`src/physics/PhysicsWorld.js`)**:
  - Continuous-Collision-Detected (`bullet: true`) hammer head and cast-iron cauldron in `planck-js` (Box2D), running at 180Hz sub-stepping.
  - Surface normal & Coulomb friction cone filtering so the hammer bites into rock, wood, and steel while sliding across glacial ice (`friction = 0.08`) and detaching cleanly when lifted into open air.
  - Supports **Hook & Lever Lifting**, **Fast Downward Pogo Vaults**, **Horizontal Rowing**, and **Chimney Wedging**.
- **3D Cauldron, Articulated IK Climber & Yosemite Hammer (`src/entities/PlayerEntity.js`)**:
  - Sculpted 3D cauldron, character upper body with torso lean, and **2-bone analytical Inverse Kinematics (IK) arms** that dynamically grip and follow the hammer shaft through 360° of motion.
  - Real-time 3D particle system for rock/metal sparks, wood splinters, and ice shards.
  - Toggleable **Box2D Physics Wireframe & Force Vector Overlay (`B` key)** for live engineering demonstrations.
- **5-Zone Vertical Mountain Course (`0m` to `118m`) (`src/world/LevelData.js`, `src/world/LevelRenderer.js`)**:
  1. **Zone I (0m – 22m)**: Base Camp & The Gnarled Oak
  2. **Zone II (22m – 48m)**: Devil’s Chimney & Granite Quarry
  3. **Zone III (48m – 74m)**: Abandoned Scaffolding & The Giant Oar
  4. **Zone IV (74m – 98m)**: Frostbite Ledge & The Iron Lanterns
  5. **Zone V (98m – 118m)**: Celestial Radio Spire & The Golden Summit Altar
- **Procedural Web Audio Synthesizer (`src/audio/SoundManager.js`)**:
  - Zero external copyrighted audio dependencies—synthesizes rock clinks, steel anvil rings, timber knocks, ice pings, cauldron landing thuds, surface scraping, altitude-reactive mountain wind, and milestone chimes in real time.

---

## Controls

| Input | Action |
| :--- | :--- |
| **Mouse Movement** | Aim, hook, lever-pull, and pogo-flick the hammer relative to the player's shoulder |
| **Mouse Wheel** | Zoom camera in / out (`8.5m` – `22.0m`) |
| **`P` / `Esc`** | Pause / Resume game |
| **`R`** | Restart climb from Base Camp |
| **`B`** | Toggle Live Box2D Collider Wireframes, Reaction Force Vector & Telemetry Panel |
| **`C`** | Open Zone Checkpoint Warp Menu *(in Checkpoint Practice Mode)* |
| **`M`** | Mute / Unmute audio |
