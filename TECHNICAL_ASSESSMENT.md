# Technical Assessment & Architecture Report
## Project: Getting Over It — Browser Edition (v1.7 Direct Extraction & WebGL 2.0 Engine)

---

## 1. Phase One: Environment & Binary Inspection (`Getting.Over.It.with.Bennett.Foddy.v1.7`)

### 1.1 Installed Windows Build Structure
Inspecting `Getting.Over.It.with.Bennett.Foddy.v1.7/` confirmed the following standalone Windows (`x86_64`) distribution:

| File / Directory | Role in Unity Runtime |
| :--- | :--- |
| `GettingOverIt.exe` (`651 KB`) | Native Windows PE64 bootstrapper executable that initializes `UnityPlayer.dll`. |
| `UnityPlayer.dll` (`28.4 MB`) | Native C++ engine runtime compiled for Windows x86_64 (Direct3D 11, Win32, FMOD). |
| `UnityCrashHandler64.exe` | Out-of-process Windows crash dump handler. |
| `MonoBleedingEdge/` | Embedded Mono `.NET 4.x` runtime (`EmbedRuntime/mono-2.0-bdwgc.dll`). |
| `GettingOverIt_Data/` | Serialized Unity binary asset bundles (`globalgamemanagers`, `level0`, `level1`, `sharedassets0.assets`, `sharedassets1.assets`, `sharedassets1.assets.resS` (`534 MB`), `resources.assets`, `StreamingAssets/aa/Windows/props_assets_all.bundle`) and `Managed/` CIL assemblies. |
| `Redist/` | Windows Visual C++ Redistributable installer (`vc_redist.x64.exe`). |

### 1.2 Answers to the 8 Inspection Questions

1. **Is the original Unity source project available?**
   - **No.** The folder is a compiled Windows Standalone distribution rather than an uncompiled Unity Editor source project (`Assets/`, `ProjectSettings/`).
2. **Which Unity version does the game use?**
   - Inspecting the binary headers of `GettingOverIt_Data/level1` and `globalgamemanagers` confirmed **Unity `2020.3.25f1`**.
3. **Does the game use Mono or IL2CPP?**
   - **Mono (`MonoBleedingEdge`).**
4. **Are managed assemblies present in `GettingOverIt_Data/Managed/`?**
   - **Yes.** All 50 managed `.dll` assemblies are present in `GettingOverIt_Data/Managed/`, including `UnityEngine.Physics2DModule.dll`, `UnityEngine.CoreModule.dll`, and `Assembly-CSharp.dll`.
5. **Does `Assembly-CSharp.dll` exist?**
   - **Yes** (`GettingOverIt_Data/Managed/Assembly-CSharp.dll`, `433,152` bytes). Inspecting its CIL metadata and IL bytecode revealed the exact un-obfuscated gameplay classes:
     - `PlayerControl` (`maxReach = 3.5f`, `HammerCollisions`, `HingeJoint2D`, `SliderJoint2D`, `WheelJoint2D`)
     - `HammerCollisions` (`tip`, `potCollider`, `Ignorer`, `ImpactFilter`)
     - `GroundCol` (`groundCol`, `SoundMaterial` enum: `rock=0, wood=1, metal=2, plastic=3, furniture=4, snow=5, cardboard=6, none=7, snake=8, solidmetal=9`)
     - `Saviour` (`DebugSpawners`, `LevelSpline`, `willPlayAnimation`)
     - `PoseControl` & `CameraControl`
6. **Are useful game assets, scenes, models, textures, and audio files present?**
   - **Yes!** Using `UnityPy` ([tools/extract_exact_game.py](file:///c:/Users/JASPREET%20KAUR/OneDrive/Desktop/goi-browser/tools/extract_exact_game.py) and [tools/extract_audio.py](file:///c:/Users/JASPREET%20KAUR/OneDrive/Desktop/goi-browser/tools/extract_audio.py)), we extracted directly from `GettingOverIt_Data/` (without modifying any original files):
     - **302 active 2D physics colliders** (`PolygonCollider2D`, `CircleCollider2D`, `BoxCollider2D`) from `level1` in exact world space `(x, y)` with `PhysicsMaterial2D` friction and `GroundCol` sound materials ([public/extracted/level_data.json](file:///c:/Users/JASPREET%20KAUR/OneDrive/Desktop/goi-browser/public/extracted/level_data.json)).
     - **All 23 official `DebugSpawners`** (`Spawn01` at `(-45.93, -1.25)` through `Spawn22` Radio Tower at `(62.05, 359.61)` and `Spawn23` Space at `(62.40, 501.00)`).
     - **2,585 active 3D mountain & prop meshes** (`1,041,553` vertices, `686,758` triangles) packed into [public/extracted/mountain_meshes.bin](file:///c:/Users/JASPREET%20KAUR/OneDrive/Desktop/goi-browser/public/extracted/mountain_meshes.bin) (`34.68 MB`).
     - **Exact 3D Player Meshes & PBR Textures**: Cauldron (`Mesh[2330]`), Diogenes (`Mesh[2364]`), Eyes (`Mesh[2354]`), Yosemite Hammer Head (`Mesh[2310]`), and Handle (`Mesh[2304]`) ([public/extracted/player_meshes.json](file:///c:/Users/JASPREET%20KAUR/OneDrive/Desktop/goi-browser/public/extracted/player_meshes.json)) + `pot_albedo.png`, `pot_gold_albedo.png`, `pot_normal.png`, `dude_diffuse.png`, `dude_normal.png`, `hammer_albedo.png`, `hammer_normal.png`, `handle_albedo.png`.
     - **45 Authentic `.wav` Audio Clips** from `sharedassets1.assets.resS` (`hit_stoneb_*`, `hardhit_stoneb_*`, `hit_woodb_*`, `hit_metal_*`, `hardhits_solidmetal_*`, `hit_plastic_*`, `Snow_Impact_*`, `scrape_*`, `Whoosh1/2`, `potrattle1/2`, `Big_Splash_Audio`, and Bennett Foddy voiceovers).
7. **Why direct EXE-to-WebGL conversion is not possible without extraction:**
   - `GettingOverIt.exe` and `UnityPlayer.dll` are compiled Windows x86_64 binaries with Direct3D 11 DXBC shaders. Instead of running the Windows `.exe`, extracting the exact `level1` Box2D colliders, 3D meshes, PBR textures, and WAV audio into a native **Three.js (WebGL 2.0) + Planck.js (Box2D)** engine runs the authentic *Getting Over It v1.7* level, models, and physics natively in the browser at 60 FPS.

---

## 2. System Architecture & Separation of Concerns

```
goi-browser/
├── Getting.Over.It.with.Bennett.Foddy.v1.7/  # Untouched original Windows v1.7 installation
├── tools/
│   ├── extract_exact_game.py       # Extracts 302 colliders, 23 spawners, 686K-tri mountain & player meshes
│   └── extract_audio.py            # Extracts 45 authentic WAV sound effects & voiceovers
├── public/extracted/               # Extracted binary/JSON assets served to the browser
│   ├── level_data.json             # 302 exact Box2D colliders, 23 DebugSpawners, player colliders
│   ├── mountain_meshes.bin         # 34.68 MB packed WebGL vertex/normal/color/index buffers (686,758 tris)
│   ├── player_meshes.json          # Exact Pot, Diogenes, Hammer Head & Handle 3D meshes
│   ├── textures/                   # 8 extracted PBR albedo & normal maps (including Golden Pot)
│   └── audio/                      # 45 extracted WAV audio files + audio_manifest.json
├── src/
│   ├── main.js                     # Application bootstrap & game loop coordinator
│   ├── physics/
│   │   └── PhysicsWorld.js         # Planck.js (Box2D) simulation of all 302 level1 colliders & player
│   ├── controls/
│   │   └── HammerController.js     # Mouse tracking (relative & Pointer Lock), 3.5m reach clamping
│   ├── world/
│   │   ├── LevelData.js            # Fallback zone metadata & quotes
│   │   └── LevelRenderer.js        # Streams mountain_meshes.bin into Three.js WebGL 2.0
│   ├── entities/
│   │   └── PlayerEntity.js         # Renders extracted Cauldron, Diogenes (with arm articulation) & Hammer
│   ├── camera/
│   │   └── CameraController.js     # Smooth tracking camera framed for (-44.28, -2.42) to (62.05, 359.61)
│   ├── audio/
│   │   └── SoundManager.js         # Plays extracted WAV impacts, scrapes, splashes & Foddy voiceovers
│   └── ui/
│       └── UIManager.js            # Landing screen, HUD, 23 DebugSpawners warp menu, Golden Pot toggle
└── tests/
    └── verify-physics.js           # Automated headless physics verification on the 302 extracted colliders
```

