# Getting Over It Online — GOI Browser Edition ⛰️🔨

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Three.js](https://img.shields.io/badge/WebGL_2.0-Three.js_r170-black.svg)](https://threejs.org/)
[![Physics](https://img.shields.io/badge/Physics-Box2D_(Planck.js_180Hz)-blue.svg)](https://piqnt.com/planck.js/)
[![Vite](https://img.shields.io/badge/Bundler-Vite_5-646CFF.svg)](https://vitejs.dev/)

> **Play Getting Over It with Bennett Foddy directly in your web browser!**  
> An authentic, web-native recreation featuring 180Hz Box2D physics, 680,000+ polygon 3D mountain, dynamic Foley soundscapes, and Bennett Foddy's original philosophical commentary. **Zero download. Free & unblocked.**

---

## 🎮 Play Online

- **Live URL**: [https://baneetsingh25.github.io/Goi-browser/](https://baneetsingh25.github.io/Goi-browser/)
- **Target Keywords**: `goi browser`, `getting over it online`, `getting over it unblocked`, `play getting over it in browser`, `getting over it web`

---

## ⚡ Key Features

- **100% Web-Native & No Install**: Runs smoothly at 60 FPS in Google Chrome, Safari, Firefox, Edge, and Opera using WebGL 2.0. Unblocked on Chromebooks and school/office networks.
- **Authentic Box2D Physics Simulation (`src/physics/PhysicsWorld.js`)**:
  - 180Hz continuous collision sub-stepping (`bullet: true`) with exact 302 terrain polygon colliders.
  - Surface normal and Coulomb friction cones: hammer bites into rock, wood, and steel while sliding across ice.
  - Supports true **Lever Pulling**, **Pogo Jumps**, **Chimney Wedging**, and **Branch Vaults**.
- **680K+ Triangle 3D Mountain Mesh (`src/world/LevelRenderer.js`)**:
  - True world-space triplanar rock shading (`rock_albedo.png`, `rock_normal.png`) and micro-bump maps.
  - Progressive streaming via browser `DecompressionStream('gzip')` (<19 MB total download bundle).
- **Articulated IK Climber & Yosemite Sledgehammer (`src/entities/PlayerEntity.js`)**:
  - Two-bone analytical Inverse Kinematics (IK) arms dynamically grip and follow the hammer handle through 360° of movement.
  - Authentic cast-iron cauldron with dynamic tilt, roll, and physical landing thuds.
- **Audio & Philosophical Narration (`src/audio/SoundManager.js`)**:
  - High-fidelity Foley impacts, scrape audio, and Bennett Foddy's original voice lines on progress and major falls.

---

## 🕹️ Controls Guide

| Input | Action |
| :--- | :--- |
| **Mouse Movement** | Aim, hook, lever-pull, and pogo-flick the hammer relative to the player's shoulder |
| **Mouse Wheel** | Zoom camera in / out (`8.5m` – `22.0m`) |
| **`P` / `Esc`** | Pause / Resume game |
| **`R`** | Restart climb from Base Camp |
| **`B`** | Toggle Live Box2D Collider Wireframes & Force Vector Telemetry |
| **`C`** | Open Zone Checkpoint Warp Menu *(in Checkpoint Practice Mode)* |
| **`M`** | Mute / Unmute audio |
| **`Alt + Enter`** | Toggle Fullscreen Mode |

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Clone the repository
git clone https://github.com/baneetsingh25/Goi-browser.git
cd Goi-browser

# 2. Install dependencies
npm install

# 3. Start local development server (http://localhost:5173)
npm run dev

# 4. Run automated physics & checkpoint verification suite
npm run test:physics

# 5. Build optimized production bundle
npm run build
```

---

## ❓ Frequently Asked Questions (FAQ)

### Can I play Getting Over It online without downloading anything?
Yes. GOI Browser is designed specifically to stream and execute entirely inside modern web browsers. No Steam client, Flash emulator, or local installation is required.

### Is Getting Over It browser edition unblocked?
Yes. Since it runs over standard HTTPS as a static WebGL application, it operates smoothly on Chromebooks, school Wi-Fi, and restricted networks.

### How do I pogo jump?
Place the hammer head directly against the ground or rock below your pot and quickly flick your mouse downward. The physics reaction force will fling Diogenes upward.

---

## 📜 Disclaimer & Credits

*Getting Over It Browser Edition* is an open-source educational web tribute. All original game design, level layout, voiceover, and concepts are the intellectual property of **Bennett Foddy**. Please support Bennett Foddy by purchasing the original game on [Steam](https://store.steampowered.com/app/240720/Getting_Over_It_with_Bennett_Foddy/) or the App Store.

Distributed under the MIT License.
