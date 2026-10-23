/**
 * @file LevelRenderer.js
 * Renders both:
 *   1. Stage 1 (level0 Main Menu): Exact recreation of the Getting Over It v1.7 Loader scene
 *      (massive craggy dark rock cliff on the left, misty sage-teal cloudy sky on the right, and
 *      the extracted 3D Yosemite Hammer standing vertically beside the rock edge).
 *   2. Stage 2 (level1 Mountain Ascent): The 686,758-triangle extracted mountain & props geometry
 *      with True World-Space Triplanar Photographic Rock Albedo (`rock_albedo.png`) & Normal Map
 *      (`rock_normal.png`), overcast slate-grey sky backdrop, and rippled water at the base.
 */

import * as THREE from 'three';
import { assetUrl } from '../utils/assetUrl.js';

/**
 * Fetches `${url}.gz` (pre-compressed, ~3.5x smaller) and decompresses it in the browser.
 * Falls back to the raw `url` if the .gz file is missing. Reports real download progress (0..1).
 */
async function fetchCompressedBinary(url, onProgress = () => {}) {
  let res = await fetch(`${url}.gz`);
  if (!res.ok) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load ${url}`);
  }

  const total = Number(res.headers.get('content-length')) || 0;
  let received = 0;
  const chunks = [];
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total) onProgress(Math.min(1, received / total));
  }
  const raw = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    raw.set(c, offset);
    offset += c.length;
  }

  // gzip magic bytes: if the host already decoded it, the data is plain and used as-is
  const isGzip = raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b;
  if (!isGzip) return raw.buffer;

  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}

export class LevelRenderer {
  constructor(scene) {
    this.scene = scene;

    // Group for level1 (Main Mountain Climb)
    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    // Group for level0 (Authentic Getting Over It v1.7 Main Menu Scene)
    this.menuGroup = new THREE.Group();
    this.scene.add(this.menuGroup);

    this.spawnerBeacons = [];
    this.waterMesh = null;
    this.inGameSkyMesh = null;
    this.menuHammerPivot = null;
    this.menuHammerInner = null;
    this.menuHammerAngle = 0.0;
    this.menuHammerLift = 0.0;

    const texLoader = new THREE.TextureLoader();

    // Authentic seamless photographic rock diffuse & normal maps extracted from sharedassets1.assets
    this.rockAlbedoTexture = texLoader.load(assetUrl('extracted/textures/rock_albedo.png'));
    this.rockAlbedoTexture.wrapS = THREE.RepeatWrapping;
    this.rockAlbedoTexture.wrapT = THREE.RepeatWrapping;
    this.rockAlbedoTexture.colorSpace = THREE.SRGBColorSpace;

    this.rockNormalTexture = texLoader.load(assetUrl('extracted/textures/rock_normal.png'));
    this.rockNormalTexture.wrapS = THREE.RepeatWrapping;
    this.rockNormalTexture.wrapT = THREE.RepeatWrapping;

    this.detailTexture = this._createTriplanarDetailTexture();
    this.menuSkyTexture = this._createMistySageSkyTexture();
    this.inGameSkyTexture = this._createInGameSlateSkyTexture();

    this._buildInGameSkyBackdrop();
    this._buildSpawnTreeAndFoliage();
    this._buildWaterAndGroundBackdrop();
    this._buildAtmosphericStars();
    this._buildMenuRockAndHammerScene();
  }

  /**
   * Attaches a World-Space 3-Scale Triplanar Diffuse + Crevice/Moss Detail shader hook to a MeshStandardMaterial
   * so vertical cliff walls, horizontal ledges, and boulders have razor-sharp photographic granite detail.
   */
  _applyTriplanarRockShader(material) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float rockness;
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNorm;
          varying float vRockness;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vTriWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTriWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          vRockness = rockness;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNorm;
          varying float vRockness;`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec3 triW = pow(abs(vTriWorldNorm), vec3(4.0));
            triW /= max(triW.x + triW.y + triW.z, 0.0001);

            // Scale 1: Macro boulder fractures & strata
            vec2 uvX1 = vTriWorldPos.yz * 0.28;
            vec2 uvY1 = vTriWorldPos.xz * 0.28;
            vec2 uvZ1 = vTriWorldPos.xy * 0.28;
            vec3 macroCol = (texture2D(map, uvX1) * triW.x
                           + texture2D(map, uvY1) * triW.y
                           + texture2D(map, uvZ1) * triW.z).rgb;

            // Scale 2: Medium crags & mineral veins
            vec3 medCol = (texture2D(map, vTriWorldPos.xy * 0.92 + vec2(0.37, 0.71)) * 0.55
                         + texture2D(map, vTriWorldPos.yz * 0.92 + vec2(0.19, 0.43)) * 0.45).rgb;

            // Scale 3: High-frequency crystalline stone pores & surface grit
            vec3 microCol = (texture2D(map, vTriWorldPos.xy * 2.75) * 0.5
                           + texture2D(map, vTriWorldPos.xz * 2.75) * 0.5).rgb;

            vec3 rockTex = macroCol * 0.52 + medCol * 0.32 + microCol * 0.16;

            // High-contrast boulder fractures matching reference screenshot:
            // Crisp white mineral highlights, warm sunlit tops, and deep crevices
            vec3 crispRock = pow(clamp(rockTex * 1.30, 0.26, 1.62), vec3(1.25));

            // Natural moss/lichen in upward-facing rock pockets
            float mossMask = smoothstep(0.48, 0.85, vTriWorldNorm.y)
                           * smoothstep(0.55, 0.25, rockTex.g)
                           * (0.5 + 0.5 * sin(vTriWorldPos.x * 1.7 + vTriWorldPos.y * 1.3));
            vec3 finalMod = mix(crispRock, crispRock * vec3(0.84, 0.98, 0.76), mossMask * 0.35);

            // Apply rock texture modulation only to stone/rock surfaces.
            // Props (blue door, window, metal stairs, green ivy, furniture) retain their pure vivid colors!
            diffuseColor.rgb *= mix(vec3(1.0), finalMod, clamp(vRockness, 0.0, 1.0));
          #endif`
        );
    };
    material.needsUpdate = true;
  }

  /**
   * Generates a procedural multi-scale rock/wood/surface grain texture for bump & roughness detail.
   */
  _createTriplanarDetailTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    const hash = (x, y) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    };

    const smoothNoise = (x, y, scale) => {
      const sx = (x / size) * scale;
      const sy = (y / size) * scale;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      const fx = sx - ix;
      const fy = sy - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);

      const a = hash(ix % scale, iy % scale);
      const b = hash((ix + 1) % scale, iy % scale);
      const c = hash(ix % scale, (iy + 1) % scale);
      const d = hash((ix + 1) % scale, (iy + 1) % scale);

      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n1 = smoothNoise(x, y, 6);
        const n2 = smoothNoise(x, y, 18) * 0.55;
        const n3 = smoothNoise(x, y, 52) * 0.3;
        const n4 = hash(x, y) * 0.15;
        const val = Math.min(255, Math.max(0, Math.floor(((n1 + n2 + n3 + n4) / 2.0) * 255)));
        const idx = (y * size + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Generates the authentic moody overcast slate-grey sky with soft volumetric cloud layers
   * matching Getting Over It v1.7 level1 (media_1792702213949_41d5daa6.jpg).
   */
  _createInGameSlateSkyTexture() {
    const w = 1024;
    const h = 576;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 1. Soft atmospheric overcast slate-teal vertical gradient matching media_1792707378718_cc715098.jpg
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0.0, '#5a6769');
    skyGrad.addColorStop(0.35, '#677577');
    skyGrad.addColorStop(0.70, '#707e81');
    skyGrad.addColorStop(1.0, '#79878a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Ultra-soft subtle atmospheric haze (no harsh blobs)
    const clouds = [
      { x: 0.20, y: 0.25, rx: 0.40, ry: 0.22, col: 'rgba(125, 140, 143, 0.12)' },
      { x: 0.65, y: 0.35, rx: 0.45, ry: 0.25, col: 'rgba(135, 150, 153, 0.10)' },
      { x: 0.45, y: 0.70, rx: 0.50, ry: 0.28, col: 'rgba(105, 120, 123, 0.14)' }
    ];
    for (const c of clouds) {
      const cx = c.x * w;
      const cy = c.y * h;
      const r = Math.max(c.rx * w, c.ry * h);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale((c.rx * w) / r, (c.ry * h) / r);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, c.col);
      g.addColorStop(1, 'rgba(105, 120, 123, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _buildInGameSkyBackdrop() {
    const geo = new THREE.PlaneGeometry(64, 38);
    const mat = new THREE.MeshBasicMaterial({
      map: this.inGameSkyTexture,
      depthWrite: false,
      fog: false
    });
    this.inGameSkyMesh = new THREE.Mesh(geo, mat);
    this.inGameSkyMesh.position.set(-44.0, -1.8, -24);
    this.inGameSkyMesh.renderOrder = -10;
    this.levelGroup.add(this.inGameSkyMesh);
  }

  /**
   * Builds the tall rough-barked pine tree with lush green leafy canopy on the left of the spawn ledge
   * (x = -46.15, y = -3.45) and the small dry bush on the far-left rock, matching the user's screenshot.
   */
  _buildSpawnTreeAndFoliage() {
    this.spawnTreeGroup = new THREE.Group();
    this.spawnTreeGroup.position.set(-46.12, -3.45, -0.35);
    this.levelGroup.add(this.spawnTreeGroup);

    // 1. Procedural rough bark texture for the tree trunk & branches
    const barkCanvas = document.createElement('canvas');
    barkCanvas.width = 256;
    barkCanvas.height = 256;
    const bCtx = barkCanvas.getContext('2d');
    bCtx.fillStyle = '#4a3f34';
    bCtx.fillRect(0, 0, 256, 256);
    let bSeed = 4123;
    const bRand = () => {
      bSeed = (bSeed * 1664525 + 1013904223) >>> 0;
      return bSeed / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      const x = bRand() * 256;
      const y = bRand() * 256;
      const w = 2 + bRand() * 5;
      const h = 14 + bRand() * 42;
      const shade = bRand() > 0.45 ? '#2b241d' : '#6e6050';
      bCtx.fillStyle = shade;
      bCtx.globalAlpha = 0.35 + bRand() * 0.4;
      bCtx.fillRect(x, y, w, h);
    }
    const barkTex = new THREE.CanvasTexture(barkCanvas);
    barkTex.wrapS = THREE.RepeatWrapping;
    barkTex.wrapT = THREE.RepeatWrapping;
    barkTex.repeat.set(2, 8);
    barkTex.colorSpace = THREE.SRGBColorSpace;

    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      bumpMap: this.detailTexture,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04
    });

    // Main trunk rising from y = 0 (world -3.45) to y = 5.9 (world +2.45) with subtle organic curve
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -0.2, 0.0),
      new THREE.Vector3(-0.04, 1.4, 0.02),
      new THREE.Vector3(0.05, 3.0, -0.02),
      new THREE.Vector3(0.02, 4.6, 0.0),
      new THREE.Vector3(-0.03, 5.95, 0.02)
    ]);
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 28, 0.18, 12, false);
    // Taper trunk radius from bottom (1.18x) to top (0.55x)
    const tPos = trunkGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vy = tPos.getY(i);
      const vz = tPos.getZ(i);
      const u = Math.max(0, Math.min(1, (vy + 0.2) / 6.15));
      const pt = trunkCurve.getPointAt(u);
      const scale = 1.18 * (1 - u) + 0.52 * u;
      tPos.setXYZ(
        i,
        pt.x + (vx - pt.x) * scale,
        vy,
        pt.z + (vz - pt.z) * scale
      );
    }
    trunkGeo.computeVertexNormals();
    const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    this.spawnTreeGroup.add(trunkMesh);

    // Pruned lower branch stubs & upper canopy branches matching the screenshot
    const branches = [
      // Lower-left stub
      [new THREE.Vector3(-0.06, 1.55, 0.04), new THREE.Vector3(-0.28, 1.72, 0.08), 0.065],
      // Lower-right stub
      [new THREE.Vector3(0.06, 1.92, 0.02), new THREE.Vector3(0.36, 2.18, 0.05), 0.075],
      // Mid-right stub
      [new THREE.Vector3(0.08, 3.42, 0.0), new THREE.Vector3(0.34, 3.82, 0.04), 0.065],
      // Upper canopy boughs
      [new THREE.Vector3(-0.02, 5.15, 0.0), new THREE.Vector3(-1.35, 6.15, 0.12), 0.06],
      [new THREE.Vector3(0.02, 5.35, 0.0), new THREE.Vector3(1.15, 5.95, 0.10), 0.06],
      [new THREE.Vector3(0.0, 5.65, 0.0), new THREE.Vector3(-0.65, 6.55, -0.08), 0.05],
      [new THREE.Vector3(0.0, 5.70, 0.0), new THREE.Vector3(0.65, 6.45, -0.06), 0.05]
    ];
    for (const [p0, p1, rad] of branches) {
      const bCurve = new THREE.LineCurve3(p0, p1);
      const bGeo = new THREE.TubeGeometry(bCurve, 6, rad, 8, false);
      const bMesh = new THREE.Mesh(bGeo, barkMat);
      bMesh.castShadow = true;
      this.spawnTreeGroup.add(bMesh);
    }

    // 2. Lush layered green pine/conifer foliage clusters at the top of the tree (y = 5.1 to 7.2)
    const foliagePositions = [];
    const foliageNormals = [];
    const foliageColors = [];
    const tmpCol = new THREE.Color();

    const clusterCenters = [
      // Left sweeping bough foliage
      { x: -1.45, y: 6.25, z: 0.15, rx: 0.72, ry: 0.42, rz: 0.45, count: 150 },
      { x: -0.92, y: 5.95, z: 0.18, rx: 0.62, ry: 0.38, rz: 0.42, count: 130 },
      { x: -1.75, y: 6.62, z: 0.08, rx: 0.55, ry: 0.36, rz: 0.38, count: 110 },
      // Central crown foliage
      { x: -0.25, y: 5.75, z: 0.22, rx: 0.58, ry: 0.36, rz: 0.42, count: 130 },
      { x: -0.45, y: 6.45, z: 0.12, rx: 0.75, ry: 0.46, rz: 0.48, count: 160 },
      { x: 0.15, y: 6.55, z: 0.08, rx: 0.68, ry: 0.44, rz: 0.45, count: 140 },
      // Right sweeping bough foliage
      { x: 0.85, y: 5.88, z: 0.16, rx: 0.65, ry: 0.38, rz: 0.42, count: 130 },
      { x: 1.38, y: 6.12, z: 0.12, rx: 0.62, ry: 0.38, rz: 0.40, count: 120 },
      { x: 0.65, y: 6.38, z: 0.10, rx: 0.58, ry: 0.36, rz: 0.38, count: 110 }
    ];

    for (const cl of clusterCenters) {
      for (let i = 0; i < cl.count; i++) {
        const theta = bRand() * Math.PI * 2;
        const phi = Math.acos(2 * bRand() - 1);
        const rFrac = Math.pow(bRand(), 0.45);
        const lx = cl.x + Math.sin(phi) * Math.cos(theta) * cl.rx * rFrac;
        const ly = cl.y + Math.cos(phi) * cl.ry * rFrac;
        const lz = cl.z + Math.sin(phi) * Math.sin(theta) * cl.rz * rFrac;

        // Needle/leaf sprig orientation fanning upward & outward
        const dirX = (lx - cl.x) * 0.5 + (bRand() - 0.5) * 0.3;
        const dirY = 0.25 + bRand() * 0.35;
        const dirZ = 0.15 + (bRand() - 0.5) * 0.25;
        const len = Math.hypot(dirX, dirY, dirZ) || 1;
        const ux = (dirX / len) * 0.22;
        const uy = (dirY / len) * 0.22;
        const uz = (dirZ / len) * 0.22;

        // Perpendicular leaf width vector
        const wx = -uy * 0.28;
        const wy = ux * 0.28;
        const wz = (bRand() - 0.5) * 0.08;

        const p0x = lx - wx;
        const p0y = ly - wy;
        const p0z = lz - wz;
        const p1x = lx + wx;
        const p1y = ly + wy;
        const p1z = lz + wz;
        const p2x = lx + ux;
        const p2y = ly + uy;
        const p2z = lz + uz;

        foliagePositions.push(p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z);
        foliageNormals.push(0, 0.6, 0.8, 0, 0.6, 0.8, 0, 0.6, 0.8);

        // Natural weathered pine/olive foliage tones matching the overcast slate atmosphere
        const lightVal = Math.max(
          0,
          Math.min(1, (ly - (cl.y - cl.ry)) / (2 * cl.ry) * 0.65 + (cl.x - lx) * 0.25 + bRand() * 0.25)
        );
        if (lightVal > 0.72) {
          tmpCol.setHex(0x66784c);
        } else if (lightVal > 0.45) {
          tmpCol.setHex(0x4c5d36);
        } else if (lightVal > 0.22) {
          tmpCol.setHex(0x364425);
        } else {
          tmpCol.setHex(0x222c16);
        }

        foliageColors.push(
          tmpCol.r, tmpCol.g, tmpCol.b,
          tmpCol.r, tmpCol.g, tmpCol.b,
          Math.min(1, tmpCol.r * 1.12), Math.min(1, tmpCol.g * 1.12), Math.min(1, tmpCol.b * 1.12)
        );
      }
    }

    const foliageGeo = new THREE.BufferGeometry();
    foliageGeo.setAttribute('position', new THREE.Float32BufferAttribute(foliagePositions, 3));
    foliageGeo.setAttribute('normal', new THREE.Float32BufferAttribute(foliageNormals, 3));
    foliageGeo.setAttribute('color', new THREE.Float32BufferAttribute(foliageColors, 3));

    const foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    const foliageMesh = new THREE.Mesh(foliageGeo, foliageMat);
    foliageMesh.castShadow = true;
    this.spawnTreeGroup.add(foliageMesh);
  }

  /**
   * Generates the exact misty sage-teal cloudy sky background from Getting Over It v1.7's Main Menu.
   */
  _createMistySageSkyTexture() {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0.0, '#78918c');
    baseGrad.addColorStop(0.45, '#9cb5b0');
    baseGrad.addColorStop(0.78, '#87a19c');
    baseGrad.addColorStop(1.0, '#6a827d');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    const blobs = [
      { x: 0.58, y: 0.72, r: 0.42, col: 'rgba(196, 219, 214, 0.42)' },
      { x: 0.75, y: 0.42, r: 0.38, col: 'rgba(178, 203, 198, 0.36)' },
      { x: 0.92, y: 0.68, r: 0.35, col: 'rgba(102, 125, 120, 0.38)' },
      { x: 0.64, y: 0.18, r: 0.34, col: 'rgba(116, 139, 134, 0.32)' },
      { x: 0.84, y: 0.85, r: 0.36, col: 'rgba(186, 210, 205, 0.34)' },
      { x: 0.52, y: 0.48, r: 0.3, col: 'rgba(190, 214, 209, 0.3)' }
    ];

    for (const b of blobs) {
      const cx = b.x * w;
      const cy = b.y * h;
      const rad = b.r * w;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, b.col);
      g.addColorStop(1, 'rgba(140, 165, 160, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _buildMenuRockAndHammerScene() {
    const skyGeo = new THREE.PlaneGeometry(16, 10);
    const skyMat = new THREE.MeshBasicMaterial({ map: this.menuSkyTexture });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 0, -1.6);
    this.menuGroup.add(skyMesh);

    const segsX = 110;
    const segsY = 110;
    const rockGeo = new THREE.BufferGeometry();
    const vertices = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    const rockNoise = (x, y) => {
      const n1 = Math.sin(x * 2.1 + y * 1.7) * Math.cos(x * 1.4 - y * 2.3);
      const n2 = Math.abs(Math.sin(x * 5.3 - y * 4.1 + 1.2)) * 0.55;
      const n3 = Math.abs(Math.cos(x * 11.7 + y * 9.3)) * 0.25;
      const n4 = Math.sin(x * 23.0 - y * 19.0) * 0.1;
      return n1 * 0.45 - n2 - n3 + n4;
    };

    const getRightEdgeX = (y) => {
      const normY = y / 2.5;
      let edge = 0.09 - 0.18 * normY * normY;
      if (normY > 0.15) {
        edge -= Math.pow(normY - 0.15, 1.55) * 0.78;
      }
      edge += 0.035 * Math.sin(y * 3.8 + 0.5) + 0.018 * Math.cos(y * 9.2);
      return edge;
    };

    const leftMostX = -4.8;
    for (let iy = 0; iy <= segsY; iy++) {
      const v = iy / segsY;
      const y = -2.75 + v * 5.5;
      const rightEdgeX = getRightEdgeX(y);

      for (let ix = 0; ix <= segsX; ix++) {
        const u = ix / segsX;
        const x = leftMostX + u * (rightEdgeX - leftMostX);

        const distFromRight = Math.max(0, 1.0 - u);
        const rimCurve = Math.pow(Math.min(1.0, distFromRight / 0.12), 0.55);
        const crag = rockNoise(x, y);
        const z = -0.55 + rimCurve * 0.68 + crag * 0.28 * Math.min(1.0, distFromRight / 0.04);

        vertices.push(x, y, z);
        uvs.push((x + 5.0) * 0.45, (y + 3.0) * 0.45);

        const leftDarken = Math.min(1.0, Math.max(0.08, (u - 0.12) * 1.15));
        const facet = Math.abs(Math.sin(x * 6.5 + y * 4.8 + crag * 3.0));
        const rust = Math.max(0, Math.sin(x * 3.2 - y * 2.7));
        const r = (0.07 + 0.19 * facet + 0.06 * rust) * leftDarken;
        const g = (0.065 + 0.165 * facet + 0.035 * rust) * leftDarken;
        const b = (0.06 + 0.145 * facet) * leftDarken;
        colors.push(r, g, b);
      }
    }

    for (let iy = 0; iy < segsY; iy++) {
      for (let ix = 0; ix < segsX; ix++) {
        const a = iy * (segsX + 1) + ix;
        const b = a + 1;
        const c = a + (segsX + 1);
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    rockGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    rockGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rockGeo.setIndex(indices);
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.rockAlbedoTexture,
      normalMap: this.rockNormalTexture,
      normalScale: new THREE.Vector2(1.15, 1.15),
      bumpMap: this.detailTexture,
      bumpScale: 0.055,
      roughness: 0.78,
      metalness: 0.10
    });

    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    this.menuGroup.add(rockMesh);

    this.menuHammerPivot = new THREE.Group();
    this.menuHammerPivot.position.set(0.34, -2.48, 0.12);
    this.menuGroup.add(this.menuHammerPivot);

    this.menuHammerInner = new THREE.Group();
    this.menuHammerPivot.add(this.menuHammerInner);
  }

  setMenuHammerMeshes(rawHeadData, rawHandleData, headMat, handleMat) {
    if (!this.menuHammerInner) return;
    while (this.menuHammerInner.children.length > 0) {
      this.menuHammerInner.remove(this.menuHammerInner.children[0]);
    }

    const buildGeo = (meshData) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(meshData.positions), 3)
      );
      geo.setAttribute(
        'normal',
        new THREE.BufferAttribute(new Float32Array(meshData.normals), 3)
      );
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(meshData.uvs), 2));
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(meshData.indices), 1));
      return geo;
    };

    const handleGeo = buildGeo(rawHandleData);
    const handleMesh = new THREE.Mesh(handleGeo, handleMat);
    handleMesh.scale.set(1.68, 1.56, 1.68);
    handleMesh.position.set(0, 1.98, 0);
    handleMesh.castShadow = true;
    handleMesh.receiveShadow = true;
    this.menuHammerInner.add(handleMesh);

    const headGeo = buildGeo(rawHeadData);
    headGeo.rotateY(-Math.PI / 2);
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.scale.set(3.25, 3.25, 3.25);
    headMesh.position.set(-0.02, 4.02, 0.02);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.menuHammerInner.add(headMesh);
  }

  setStageMode(stage) {
    const isMenu = stage === 'menu' || stage === 'launcher';
    this.menuGroup.visible = isMenu;
    this.levelGroup.visible = !isMenu;
    if (this.waterMesh) this.waterMesh.visible = !isMenu;
  }

  updateMenuHammer(mouseNDCX, mouseNDCY, dt) {
    if (!this.menuHammerPivot || !this.menuGroup.visible) return;
    const targetTilt = Math.max(-0.045, Math.min(0.018, -mouseNDCX * 0.032));
    const targetLift = Math.max(-0.06, Math.min(0.08, mouseNDCY * 0.05));

    this.menuHammerAngle += (targetTilt - this.menuHammerAngle) * Math.min(1, dt * 8.0);
    this.menuHammerLift += (targetLift - this.menuHammerLift) * Math.min(1, dt * 8.0);

    this.menuHammerPivot.rotation.z = this.menuHammerAngle;
    this.menuHammerInner.position.y = this.menuHammerLift;
  }

  buildInstantColliderProxy(levelData) {
    if (!levelData || !Array.isArray(levelData.colliders) || this.mountainLoaded) return;
    if (this.proxyGroup) {
      this.levelGroup.remove(this.proxyGroup);
    }
    this.proxyGroup = new THREE.Group();

    const matColors = {
      rock: 0x4b4e50,
      wood: 0x6b4c32,
      metal: 0x525b66,
      solidmetal: 0x3e4752,
      plastic: 0xb45309,
      cardboard: 0x92400e,
      furniture: 0x5b3016,
      snow: 0xcbd5e1,
      ice: 0x93c5fd
    };

    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const tmpColor = new THREE.Color();

    const pushVertex = (x, y, z, nx, ny, nz, r, g, b) => {
      positions.push(x, y, z);
      normals.push(nx, ny, nz);
      uvs.push(x * 0.35, y * 0.35);
      const grain = 0.82 + 0.18 * Math.sin(x * 3.9 + y * 4.3);
      colors.push(r * grain, g * grain, b * grain);
    };

    for (const col of levelData.colliders) {
      const hex = matColors[col.material] || 0x4b4e50;
      tmpColor.setHex(hex);
      const r = tmpColor.r;
      const g = tmpColor.g;
      const b = tmpColor.b;

      if (col.type === 'polygon' && col.paths) {
        for (const pts of col.paths) {
          if (pts.length < 3) continue;
          let cx = 0;
          let cy = 0;
          for (const p of pts) {
            cx += p[0];
            cy += p[1];
          }
          cx /= pts.length;
          cy /= pts.length;

          for (let i = 0; i < pts.length; i++) {
            const p1 = pts[i];
            const p2 = pts[(i + 1) % pts.length];
            const dx = p2[0] - p1[0];
            const dy = p2[1] - p1[1];
            const len = Math.hypot(dx, dy) || 1;
            const nx = dy / len;
            const ny = -dx / len;

            pushVertex(p1[0], p1[1], 0.55, nx, ny, 0.25, r, g, b);
            pushVertex(p2[0], p2[1], 0.55, nx, ny, 0.25, r, g, b);
            pushVertex(p2[0], p2[1], -0.85, nx, ny, 0.25, r * 0.65, g * 0.65, b * 0.65);

            pushVertex(p1[0], p1[1], 0.55, nx, ny, 0.25, r, g, b);
            pushVertex(p2[0], p2[1], -0.85, nx, ny, 0.25, r * 0.65, g * 0.65, b * 0.65);
            pushVertex(p1[0], p1[1], -0.85, nx, ny, 0.25, r * 0.65, g * 0.65, b * 0.65);

            pushVertex(cx, cy, 0.35, 0, 0, 1, r * 0.75, g * 0.75, b * 0.75);
            pushVertex(p1[0], p1[1], 0.55, nx * 0.4, ny * 0.4, 0.9, r * 0.9, g * 0.9, b * 0.9);
            pushVertex(p2[0], p2[1], 0.55, nx * 0.4, ny * 0.4, 0.9, r * 0.9, g * 0.9, b * 0.9);
          }
        }
      }
    }

    if (positions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: this.rockAlbedoTexture,
        normalMap: this.rockNormalTexture,
        normalScale: new THREE.Vector2(1.05, 1.05),
        bumpMap: this.detailTexture,
        bumpScale: 0.055,
        roughness: 0.80,
        metalness: 0.06,
        side: THREE.DoubleSide
      });
      this._applyTriplanarRockShader(mat);
      const mesh = new THREE.Mesh(geo, mat);
      this.proxyGroup.add(mesh);
      this.levelGroup.add(this.proxyGroup);
    }
  }

  /**
   * Loads the packed binary 3D mountain & props geometry extracted from GettingOverIt_Data/level1.
   * Applies:
   *   1. True World-Space Triplanar photographic rock texture (`rock_albedo.png`) so every corner
   *      of every stone has crisp 1024x1024 cracks, pores, and surface detail without UV stretching.
   *   2. Unswizzled tangent-space rock normal map (`rock_normal.png`) + micro-bump map.
   *   3. Desaturation/tone-mapping of yellow GroundCol fallback vertex colors into authentic
   *      weathered dark granite & slate stone matching Getting Over It level1.
   */
  async loadExtractedMountain(spawners = [], onProgress = () => {}) {
    onProgress(0.15, 'Fetching extracted 3D mountain metadata...');
    const metaRes = await fetch(assetUrl('extracted/mountain_meshes.json'));
    if (!metaRes.ok) {
      throw new Error('Failed to load mountain_meshes.json');
    }
    const meta = await metaRes.json();

    onProgress(0.20, 'Streaming 3D mountain & prop meshes (686,758 triangles)...');
    const buffer = await fetchCompressedBinary(assetUrl('extracted/mountain_meshes.bin'), (p) => {
      onProgress(0.20 + p * 0.60, `Streaming 3D mountain & prop meshes (${Math.round(p * 100)}%)...`);
    });

    onProgress(0.82, 'Uploading 686,758 triangles to WebGL 2.0 GPU...');

    const positions = new Float32Array(
      buffer,
      meta.positionsByteOffset,
      meta.positionsByteLength / 4
    );
    const normals = new Float32Array(
      buffer,
      meta.normalsByteOffset,
      meta.normalsByteLength / 4
    );
    const indices = new Uint32Array(
      buffer,
      meta.indicesByteOffset,
      meta.indicesByteLength / 4
    );
    const rawColors = new Uint8Array(
      buffer,
      meta.colorsByteOffset,
      meta.colorsByteLength
    );

    const vCount = meta.vertexCount;
    const colors = new Uint8Array(rawColors.length);
    const uvs = new Float32Array(vCount * 2);

    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      const i2 = i * 2;
      const vx = positions[i3];
      const vy = positions[i3 + 1];
      const vz = positions[i3 + 2];
      const nx = normals[i3];
      const ny = normals[i3 + 1];
      const nz = normals[i3 + 2];

      // Multi-axis UV coordinates for normalMap & bumpMap so vertical faces don't stretch
      const absNx = Math.abs(nx);
      const absNy = Math.abs(ny);
      if (absNx > 0.65) {
        uvs[i2] = vy * 0.36;
        uvs[i2 + 1] = vz * 0.36;
      } else if (absNy > 0.65) {
        uvs[i2] = vx * 0.36;
        uvs[i2 + 1] = vz * 0.36;
      } else {
        uvs[i2] = vx * 0.36;
        uvs[i2 + 1] = vy * 0.36;
      }

      let r = rawColors[i3];
      let g = rawColors[i3 + 1];
      let b = rawColors[i3 + 2];

      // Normalize all pale/beige/yellow GroundCol fallback rock vertex colors into authentic
      // multi-toned weathered granite & slate matching media_1792702213949_41d5daa6.jpg
      const isFallbackRock =
        vy < 98 && r > 90 && g > 84 && r >= b * 1.02 && r - g < 55;
      if (isFallbackRock) {
        // Bright, crisp granite tone mapping matching reference screenshot (media_1792707378718_cc715098.jpg)
        const lum = (r * 0.299 + g * 0.587 + b * 0.114) * 0.88;
        const mossTint = Math.max(0, ny - 0.35) * 0.12;
        r = lum * (0.96 - mossTint * 0.20);
        g = lum * (0.98 + mossTint * 0.30);
        b = lum * (0.99 - mossTint * 0.25);
      }

      // Crevice ambient occlusion & multi-scale rock facet shading
      const n1 = Math.sin(vx * 3.1 + vy * 3.7 + vz * 2.9);
      const n2 = Math.cos(vx * 11.3 - vy * 9.7 + vz * 7.5);
      const undersideAO = ny < -0.05 ? Math.max(0.45, 1.0 + (ny + 0.05) * 0.55) : 1.0;
      const topHighlight = ny > 0.30 ? 1.0 + (ny - 0.30) * 0.24 : 1.0;
      const depthDarken = vz < -0.4 ? Math.max(0.55, 1.0 + (vz + 0.4) * 0.20) : 1.0;
      const shade = (0.92 + 0.08 * n1 + 0.05 * n2) * undersideAO * topHighlight * depthDarken;

      colors[i3] = Math.min(255, Math.max(15, Math.round(r * shade)));
      colors[i3 + 1] = Math.min(255, Math.max(15, Math.round(g * shade)));
      colors[i3 + 2] = Math.min(255, Math.max(15, Math.round(b * shade)));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
    geometry.setAttribute('rockness', new THREE.BufferAttribute(new Float32Array(vCount).fill(1.0), 1));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();

    const mountainMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.rockAlbedoTexture,
      normalMap: this.rockNormalTexture,
      normalScale: new THREE.Vector2(1.28, 1.28),
      bumpMap: this.detailTexture,
      bumpScale: 0.058,
      roughness: 0.76,
      metalness: 0.06,
      side: THREE.DoubleSide
    });
    this._applyTriplanarRockShader(mountainMaterial);

    const mountainMesh = new THREE.Mesh(geometry, mountainMaterial);
    mountainMesh.castShadow = true;
    mountainMesh.receiveShadow = true;
    this.levelGroup.add(mountainMesh);
    this.mountainLoaded = true;

    // Stream and render Mountain_NoCollide (Blue Door, Window, Stairs, Vines, Cobblestone Arch) + Background props
    try {
      const envMetaRes = await fetch(assetUrl('extracted/env_meshes.json'));
      if (envMetaRes.ok) {
        const envMeta = await envMetaRes.json();
        const envBuffer = await fetchCompressedBinary(assetUrl('extracted/env_meshes.bin'), (p) => {
          onProgress(0.85 + p * 0.10, `Streaming props and environment (${Math.round(p * 100)}%)...`);
        });
        if (envBuffer) {
          const envPositions = new Float32Array(envBuffer, envMeta.positionsByteOffset, envMeta.positionsByteLength / 4);
          const envNormals = new Float32Array(envBuffer, envMeta.normalsByteOffset, envMeta.normalsByteLength / 4);
          const envIndices = new Uint32Array(envBuffer, envMeta.indicesByteOffset, envMeta.indicesByteLength / 4);
          const envRawColors = new Uint8Array(envBuffer, envMeta.colorsByteOffset, envMeta.colorsByteLength);
          const envRawRockness = new Uint8Array(envBuffer, envMeta.rocknessByteOffset, envMeta.rocknessByteLength);

          const envVCount = envMeta.vertexCount;
          const envUvs = new Float32Array(envVCount * 2);
          const envRockness = new Float32Array(envVCount);

          for (let i = 0; i < envVCount; i++) {
            const i3 = i * 3;
            const i2 = i * 2;
            const vx = envPositions[i3];
            const vy = envPositions[i3 + 1];
            envUvs[i2] = vx * 0.36;
            envUvs[i2 + 1] = vy * 0.36;
            envRockness[i] = envRawRockness[i] / 255.0;
          }

          const envGeo = new THREE.BufferGeometry();
          envGeo.setAttribute('position', new THREE.BufferAttribute(envPositions, 3));
          envGeo.setAttribute('normal', new THREE.BufferAttribute(envNormals, 3));
          envGeo.setAttribute('uv', new THREE.BufferAttribute(envUvs, 2));
          envGeo.setAttribute('color', new THREE.BufferAttribute(envRawColors, 3, true));
          envGeo.setAttribute('rockness', new THREE.BufferAttribute(envRockness, 1));
          envGeo.setIndex(new THREE.BufferAttribute(envIndices, 1));
          envGeo.computeBoundingSphere();

          const envMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            map: this.rockAlbedoTexture,
            normalMap: this.rockNormalTexture,
            normalScale: new THREE.Vector2(1.10, 1.10),
            bumpMap: this.detailTexture,
            bumpScale: 0.05,
            roughness: 0.78,
            metalness: 0.08,
            side: THREE.DoubleSide
          });
          this._applyTriplanarRockShader(envMaterial);

          const envMesh = new THREE.Mesh(envGeo, envMaterial);
          envMesh.castShadow = true;
          envMesh.receiveShadow = true;
          this.levelGroup.add(envMesh);

          // Add glowing lantern sprites and warm point light
          if (envMeta.lights && Array.isArray(envMeta.lights)) {
            this._buildEnvironmentLights(envMeta.lights);
          }
        }
      }
    } catch (e) {
      console.warn('Could not stream env_meshes:', e);
    }

    if (this.proxyGroup) {
      this.levelGroup.remove(this.proxyGroup);
      this.proxyGroup = null;
    }

    this._buildSpawnerBeacons(spawners);
  }

  /**
   * Adds glowing lantern sprites and authentic warm point light at Devil's Chimney lantern.
   */
  _buildEnvironmentLights(lights) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 240, 200, 1.0)');
    g.addColorStop(0.22, 'rgba(255, 200, 110, 0.72)');
    g.addColorStop(0.55, 'rgba(255, 140, 40, 0.25)');
    g.addColorStop(1.0, 'rgba(255, 100, 20, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const glowTex = new THREE.CanvasTexture(canvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;

    const spriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });

    for (const lt of lights) {
      const [x, y, z] = lt.pos;
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(x, y, z);
      const s = 1.6 * (lt.intensity || 1.0);
      sprite.scale.set(s, s, 1.0);
      this.levelGroup.add(sprite);

      // Add warm point light for Devil's Chimney lantern
      if (y > 70 && y < 76 && x > 20 && x < 30) {
        const pointLight = new THREE.PointLight(0xffdfaa, 2.5, 18.0, 1.8);
        pointLight.position.set(x, y, z + 0.6);
        this.levelGroup.add(pointLight);
      }
    }
  }

  /**
   * Builds the translucent slate-teal foreground water cross-section with a subtle surface
   * meniscus line across the base of the spawn rocks (y ≈ -3.92).
   */
  _buildWaterAndGroundBackdrop() {
    this.waterMesh = new THREE.Group();
    this.waterMesh.position.set(-20, -3.92, 0);
    this.scene.add(this.waterMesh);

    const segsX = 180;
    const width = 220;
    const depthY = 2.4;

    // 1. Translucent murky slate-teal underwater cross-section plane in front of submerged rock bases
    const frontGeo = new THREE.BufferGeometry();
    const fPos = [];
    const fCols = [];
    const fIdx = [];
    for (let i = 0; i <= segsX; i++) {
      const u = i / segsX;
      const x = (u - 0.5) * width;
      const waveY =
        Math.sin(x * 1.45) * 0.04 +
        Math.cos(x * 0.65 + 1.1) * 0.025;

      // Top vertex at wavy waterline
      fPos.push(x, waveY, 1.08);
      fCols.push(0.24, 0.32, 0.30);

      // Bottom vertex inside deep pond
      fPos.push(x, -depthY, 1.08);
      fCols.push(0.09, 0.13, 0.13);
    }
    for (let i = 0; i < segsX; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      fIdx.push(a, b, c, b, d, c);
    }
    frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
    frontGeo.setAttribute('color', new THREE.Float32BufferAttribute(fCols, 3));
    frontGeo.setIndex(fIdx);

    const frontWaterMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const frontWaterMesh = new THREE.Mesh(frontGeo, frontWaterMat);
    this.waterMesh.add(frontWaterMesh);

    // 2. Wavy pale-slate water surface meniscus ribbon along y = waveY
    const rimGeo = new THREE.BufferGeometry();
    const rPos = [];
    const rCols = [];
    const rIdx = [];
    for (let i = 0; i <= segsX; i++) {
      const u = i / segsX;
      const x = (u - 0.5) * width;
      const waveY =
        Math.sin(x * 1.45) * 0.04 +
        Math.cos(x * 0.65 + 1.1) * 0.025;

      rPos.push(x, waveY + 0.04, 1.09);
      rCols.push(0.52, 0.60, 0.58);

      rPos.push(x, waveY - 0.03, 1.09);
      rCols.push(0.28, 0.36, 0.35);
    }
    for (let i = 0; i < segsX; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      rIdx.push(a, b, c, b, d, c);
    }
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCols, 3));
    rimGeo.setIndex(rIdx);

    const rimMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    this.waterMesh.add(rimMesh);
  }

  _buildSpawnerBeacons(spawners) {
    const orbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.7
    });

    spawners.forEach((sp, idx) => {
      const mesh = new THREE.Mesh(orbGeo, baseMat);
      mesh.position.set(sp.x, sp.y + 1.4, -0.6);
      mesh.visible = false;
      this.levelGroup.add(mesh);
      this.spawnerBeacons.push({ mesh, phase: idx * 0.7, baseY: sp.y + 1.4 });
    });
  }

  setUnlockedZone(_zoneIdx) {}

  setSpawnerBeaconsVisible(_visible) {
    for (const b of this.spawnerBeacons) {
      b.mesh.visible = false;
    }
  }

  _buildAtmosphericStars() {
    const count = 450;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -80 + Math.random() * 260;
      positions[i * 3 + 1] = 220 + Math.random() * 340;
      positions[i * 3 + 2] = -12 - Math.random() * 35;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.22,
      transparent: true,
      opacity: 0.65
    });

    this.starPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starPoints);
  }

  update(timeSeconds, _dt, cameraPos = null) {
    if (this.waterMesh && this.waterMesh.visible) {
      this.waterMesh.position.y = -3.92 + Math.sin(timeSeconds * 1.6) * 0.018;
    }
    if (this.inGameSkyMesh && cameraPos) {
      this.inGameSkyMesh.position.x = cameraPos.x;
      this.inGameSkyMesh.position.y = cameraPos.y + 0.55;
    }
  }
}
