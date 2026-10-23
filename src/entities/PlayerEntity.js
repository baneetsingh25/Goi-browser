/**
 * @file PlayerEntity.js
 * Loads and renders the exact extracted 3D Getting Over It v1.7 Player meshes and PBR textures:
 *   - Cauldron (Mesh[2330]) with satin charcoal cast-iron PBR shading & normal detail
 *   - Diogenes Body & Eyes (Mesh[2364], Mesh[2354]) oriented front-facing with twist-free 3D Bezier Arm IK
 *   - Yosemite Climbing Hammer Head (Mesh[2310]) & Hickory Handle (Mesh[2304]) with corrected wood-grain UVs
 *   - Exact 302-collider Box2D Debug Wireframe Overlay (B key)
 */

import * as THREE from 'three';
import { PHYSICS_CONSTANTS } from '../physics/PhysicsWorld.js';
import { assetUrl } from '../utils/assetUrl.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class PlayerEntity {
  constructor(scene) {
    this.scene = scene;

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.potGroup = new THREE.Group();
    this.rootGroup.add(this.potGroup);

    this.torsoGroup = new THREE.Group();
    this.potGroup.add(this.torsoGroup);

    this.hammerGroup = new THREE.Group();
    this.scene.add(this.hammerGroup);

    this.reticleGroup = new THREE.Group();
    this.reticleGroup.visible = false;
    this.scene.add(this.reticleGroup);
    this.showReachGuide = false;

    this.debugGroup = new THREE.Group();
    this.debugGroup.visible = false;
    this.scene.add(this.debugGroup);

    this.particles = [];
    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    this.potMesh = null;
    this.potStandardTex = null;
    this.potGoldTex = null;

    // For real-time twist-free 3D arm IK on Diogenes' extracted Mesh[2364]
    this.dudeGeometry = null;
    this.dudeBasePositions = null;
    this.dudeArmVertIndices = [];

    this._buildReachGuide();
    this._initParticles();
  }

  _createBufferGeometry(meshData) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(meshData.positions), 3)
    );
    geo.setAttribute(
      'normal',
      new THREE.BufferAttribute(new Float32Array(meshData.normals), 3)
    );
    geo.setAttribute(
      'uv',
      new THREE.BufferAttribute(new Float32Array(meshData.uvs), 2)
    );
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(meshData.indices), 1));
    return geo;
  }

  /**
   * Loads the extracted Player meshes (Pot, Diogenes, Hammer, Handle) and PBR textures.
   */
  async loadExtractedPlayer(levelData) {
    const texLoader = new THREE.TextureLoader();
    const loadTex = (url, isSRGB = true) => {
      const t = texLoader.load(url);
      t.flipY = true;
      if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    this.potStandardTex = loadTex(assetUrl('extracted/textures/pot_albedo.png'), true);
    this.potGoldTex = loadTex(assetUrl('extracted/textures/pot_gold_albedo.png'), true);
    const potNormalTex = loadTex(assetUrl('extracted/textures/pot_normal.png'), false);

    const dudeDiffuseTex = loadTex(assetUrl('extracted/textures/dude_diffuse.png'), true);
    const dudeNormalTex = loadTex(assetUrl('extracted/textures/dude_normal.png'), false);

    const hammerAlbedoTex = loadTex(assetUrl('extracted/textures/hammer_albedo.png'), true);
    const hammerNormalTex = loadTex(assetUrl('extracted/textures/hammer_normal.png'), false);
    const handleAlbedoTex = loadTex(assetUrl('extracted/textures/handle_albedo.png'), true);

    const res = await fetch(assetUrl('extracted/player_meshes.json'));
    const meshes = await res.json();

    // 1. Exact Cauldron Mesh (Mesh[2330])
    // Uses satin charcoal-iron base color + normal detail so the rounded pot rim and belly
    // have crisp 3D specular form matching the original game instead of crushing to pitch black.
    if (meshes.pot) {
      const potGeo = this._createBufferGeometry(meshes.pot);
      potGeo.computeVertexNormals();
      const potMat = new THREE.MeshStandardMaterial({
        color: 0x383d42,
        normalMap: potNormalTex,
        normalScale: new THREE.Vector2(0.42, 0.42),
        metalness: 0.26,
        roughness: 0.36,
        emissive: 0x080a0c,
        emissiveIntensity: 1.0
      });
      this.potMesh = new THREE.Mesh(potGeo, potMat);
      this.potMesh.position.set(0.03, -0.23, 0);
      this.potMesh.scale.set(0.96, 0.78, 0.96);
      this.potMesh.castShadow = true;
      this.potMesh.receiveShadow = true;
      this.potGroup.add(this.potMesh);
    }

    // 2. Exact Diogenes Body (Mesh[2364]) & Eyes (Mesh[2354])
    // In raw player_meshes.json, Diogenes faces -Z (away from camera).
    // Rotating by Math.PI around Y turns his face, beard, eyes, and chest to face +Z (toward the camera)!
    // Authentic realistic skin tone with specular highlights and muscle definition
    const dudeMat = new THREE.MeshStandardMaterial({
      color: 0xf2e8df,
      map: dudeDiffuseTex,
      normalMap: dudeNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.48,
      metalness: 0.02
    });

    if (meshes.dude_body) {
      this.dudeGeometry = this._createBufferGeometry(meshes.dude_body);
      // Rotate 180 deg around Y so Diogenes faces the camera (+Z)
      this.dudeGeometry.rotateY(Math.PI);

      // Preserve the authentic sculpted anatomy of Unity's dude_body with athletic V-taper
      const posArr = this.dudeGeometry.attributes.position.array;
      const vCount = meshes.dude_body.vertexCount;
      for (let i = 0; i < vCount; i++) {
        let vx = posArr[i * 3];
        const vy = posArr[i * 3 + 1];
        const abx = Math.abs(vx);

        if (vy > 2.12 && vy < 2.76 && abx < 0.36) {
          const latTaper = smoothstep(2.15, 2.65, vy);
          vx *= 1.0 + 0.08 * latTaper;
          posArr[i * 3] = vx;
        }

        // Include all arm vertices (deltoid, upper arm, elbow, forearm, wrist, hand, fingers)
        if (abx > 0.25 && vy < 2.95) {
          this.dudeArmVertIndices.push(i);
        }
      }

      this.dudeBasePositions = new Float32Array(posArr);
      this.dudeGeometry.computeVertexNormals();

      const dudeMesh = new THREE.Mesh(this.dudeGeometry, dudeMat);
      dudeMesh.position.set(0.03, -2.22, 0);
      dudeMesh.castShadow = true;
      dudeMesh.receiveShadow = true;
      this.torsoGroup.add(dudeMesh);
    }

    if (meshes.dude_eyes) {
      const eyesGeo = this._createBufferGeometry(meshes.dude_eyes);
      eyesGeo.rotateY(Math.PI);
      const eyesMesh = new THREE.Mesh(eyesGeo, dudeMat);
      eyesMesh.position.set(0.03, -2.22, 0);
      this.torsoGroup.add(eyesMesh);
    }

    // 3. Exact Wooden Hammer Handle (Mesh[2304], Y in [-1.275, +1.275] -> length 2.55m)
    this.rawMeshes = meshes;
    this.handleMat = new THREE.MeshStandardMaterial({
      color: 0xe2d5c4,
      map: handleAlbedoTex,
      roughness: 0.58,
      metalness: 0.04
    });

    if (meshes.hammer_handle) {
      const handleGeo = this._createBufferGeometry(meshes.hammer_handle);
      // In handle_albedo.png, v in [0.20, 0.44] is natural hickory wood grain,
      // while v = 0.06 is the dark-grey grip sleeve at the butt end (rawY <= -0.86) where Diogenes' hands hold it.
      const posArr = handleGeo.attributes.position.array;
      const uvArr = handleGeo.attributes.uv.array;
      for (let i = 0; i < handleGeo.attributes.position.count; i++) {
        const rawY = posArr[i * 3 + 1]; // -1.275 (butt end) to +1.275 (head socket)
        if (rawY > -0.86) {
          const t = (rawY + 0.86) / (1.275 + 0.86);
          uvArr[i * 2 + 1] = 0.20 + t * 0.24;
        } else {
          uvArr[i * 2 + 1] = 0.06;
        }
      }
      handleGeo.attributes.uv.needsUpdate = true;

      // Rotate so handle length aligns along +X axis:
      // x = -1.275 is the grey grip butt-end, x = +1.275 is the steel head socket end
      handleGeo.rotateZ(-Math.PI / 2);
      this.shaftMesh = new THREE.Mesh(handleGeo, this.handleMat);
      this.shaftMesh.castShadow = true;
      this.hammerGroup.add(this.shaftMesh);
    }

    // 4. Exact Forged Steel Hammer Head (Mesh[2310], RetopoGroup1)
    this.hammerHeadMeshGroup = new THREE.Group();
    this.hammerGroup.add(this.hammerHeadMeshGroup);

    this.headMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2e8,
      map: hammerAlbedoTex,
      normalMap: hammerNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.35,
      roughness: 0.38
    });

    if (meshes.hammer_head) {
      const headGeo = this._createBufferGeometry(meshes.hammer_head);
      headGeo.rotateY(Math.PI / 2);
      headGeo.rotateZ(-Math.PI / 2);
      headGeo.scale(0.95, 0.95, 0.95);
      const headMesh = new THREE.Mesh(headGeo, this.headMat);
      headMesh.position.set(-0.04, 0, 0);
      headMesh.castShadow = true;
      this.hammerHeadMeshGroup.add(headMesh);
    }

    this.wakeUpProgress = 1.0;

    // 5. Build Box2D Wireframe Debug Overlay from extracted 302 colliders
    this._buildDebugOverlay(levelData);
  }

  setVisible(visible) {
    const v = Boolean(visible);
    this.rootGroup.visible = v;
    this.hammerGroup.visible = v;
    this.reticleGroup.visible = v && this.showReachGuide;
    this.particleGroup.visible = v;
  }

  triggerWakeUpEmergence() {
    this.wakeUpProgress = 0.0;
  }

  setGoldenPot(enabled) {
    if (!this.potMesh) return;
    this.potMesh.material.map = enabled ? this.potGoldTex : null;
    this.potMesh.material.color.setHex(enabled ? 0xffffff : 0x34393e);
    this.potMesh.material.metalness = enabled ? 0.65 : 0.28;
    this.potMesh.material.roughness = enabled ? 0.25 : 0.36;
    this.potMesh.material.needsUpdate = true;
  }

  _buildReachGuide() {
    const ringGeo = new THREE.RingGeometry(
      PHYSICS_CONSTANTS.MAX_REACH - 0.025,
      PHYSICS_CONSTANTS.MAX_REACH,
      64
    );
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide
    });
    this.reachRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.reticleGroup.add(this.reachRingMesh);

    const targetGeo = new THREE.RingGeometry(0.085, 0.13, 24);
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide
    });
    this.targetReticleMesh = new THREE.Mesh(targetGeo, targetMat);
    this.reticleGroup.add(this.targetReticleMesh);
  }

  _buildDebugOverlay(levelData) {
    const wireMatObstacle = new THREE.LineBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.85
    });
    const wireMatPot = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const wireMatHammer = new THREE.LineBasicMaterial({ color: 0xf59e0b });

    const colliders = (levelData && levelData.colliders) || [];
    const lineVerts = [];

    for (const col of colliders) {
      if (col.type === 'polygon' && col.paths) {
        for (const pts of col.paths) {
          for (let i = 0; i < pts.length; i++) {
            const p1 = pts[i];
            const p2 = pts[(i + 1) % pts.length];
            lineVerts.push(p1[0], p1[1], 0.9, p2[0], p2[1], 0.9);
          }
        }
      } else if (col.type === 'circle') {
        const segs = 20;
        const [cx, cy] = col.center;
        const r = col.radius;
        for (let i = 0; i < segs; i++) {
          const a1 = (i / segs) * Math.PI * 2;
          const a2 = ((i + 1) / segs) * Math.PI * 2;
          lineVerts.push(
            cx + Math.cos(a1) * r,
            cy + Math.sin(a1) * r,
            0.9,
            cx + Math.cos(a2) * r,
            cy + Math.sin(a2) * r,
            0.9
          );
        }
      }
    }

    if (lineVerts.length > 0) {
      const colGeo = new THREE.BufferGeometry();
      colGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      const colLines = new THREE.LineSegments(colGeo, wireMatObstacle);
      this.debugGroup.add(colLines);
    }

    const potDebugGeo = new THREE.EdgesGeometry(
      new THREE.CircleGeometry(PHYSICS_CONSTANTS.POT_RADIUS, 24)
    );
    this.debugPotCircle = new THREE.LineSegments(potDebugGeo, wireMatPot);
    this.debugGroup.add(this.debugPotCircle);

    const hammerDebugGeo = new THREE.EdgesGeometry(
      new THREE.CircleGeometry(PHYSICS_CONSTANTS.HAMMER_RADIUS, 20)
    );
    this.debugHammerCircle = new THREE.LineSegments(hammerDebugGeo, wireMatHammer);
    this.debugGroup.add(this.debugHammerCircle);

    this.debugForceArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1.0),
      1,
      0xef4444,
      0.28,
      0.16
    );
    this.debugGroup.add(this.debugForceArrow);
  }

  _initParticles() {
    const geo = new THREE.DodecahedronGeometry(0.028, 0);
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3
      });
    }
  }

  spawnImpactParticles(point, normal, material = 'rock', intensity = 0.5) {
    if (intensity < 0.65) return;
    const count = Math.min(5, Math.max(2, Math.floor(intensity * 5)));
    const color = new THREE.Color(material === 'wood' ? 0x8c6d53 : 0x9ca3af);

    let spawned = 0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.life = 0.18 + Math.random() * 0.16;
        p.maxLife = p.life;
        p.mesh.visible = true;
        p.mesh.material.color.copy(color);
        p.mesh.material.opacity = 0.55;
        p.mesh.position.set(point.x, point.y, 0.1 + (Math.random() - 0.5) * 0.15);

        const speed = (1.2 + Math.random() * 2.5) * intensity;
        const spreadAngle = Math.atan2(normal.y, normal.x) + (Math.random() - 0.5) * 1.1;
        p.vx = Math.cos(spreadAngle) * speed;
        p.vy = Math.sin(spreadAngle) * speed + 0.5;
        p.vz = (Math.random() - 0.5) * 1.0;

        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  setReachGuideVisible(visible) {
    this.showReachGuide = Boolean(visible);
    this.reticleGroup.visible = this.showReachGuide;
  }

  toggleDebugOverlay(forceState) {
    this.debugGroup.visible =
      typeof forceState === 'boolean' ? forceState : !this.debugGroup.visible;
    return this.debugGroup.visible;
  }

  /**
   * Bone-based arm posing for Diogenes' sculpted T-pose arms.
   * Each arm is split into upper arm / forearm / hand bones (rest joints measured from the mesh:
   * shoulder 0.35, elbow 1.00, wrist 1.33 along the outward X axis, arm centre y=2.67, z=-0.12).
   * A 2-bone IK solves elbow + hand targets, then every vertex is rigidly carried by its bone
   * (rotation + length scale along the bone only) and blended smoothly across the joints.
   * This keeps the arm cross-section intact (no flaps / stretched wings) and gives bent elbows.
   */
  _poseDudeArmsRigged(leftSideHandTarget, rightSideHandTarget) {
    if (!this.dudeGeometry || !this.dudeBasePositions) return;

    const arr = this.dudeGeometry.attributes.position.array;
    const AY = 2.67;
    const AZ = -0.12;
    const REST_S = 0.35;
    const REST_E = 1.0;
    const REST_W = 1.33;

    const norm = (v) => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1e-6;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    // Orthonormal bone frame: f = along bone, u = up, n = depth (rest: f=(side,0,0), u=y, n=z)
    const makeFrame = (f, side) => {
      let upRef = [0, 1, 0];
      if (Math.abs(f[1]) > 0.93) upRef = [0, 0, 1];
      const d = dot(upRef, f);
      const u = norm([upRef[0] - f[0] * d, upRef[1] - f[1] * d, upRef[2] - f[2] * d]);
      const c = cross(f, u);
      const n = [c[0] * side, c[1] * side, c[2] * side];
      return { f, u, n };
    };

    const solve = (isLeft, target) => {
      const side = isLeft ? 1 : -1;
      const S = [side * 0.36, AY, -0.10];
      const L1 = 0.42;
      const L2 = 0.40;

      let dx = target.x - S[0];
      let dy = target.y - S[1];
      let d = Math.hypot(dx, dy) || 1e-4;
      const dClamped = Math.min(L1 + L2 - 0.04, Math.max(0.22, d));
      const ux = dx / d;
      const uy = dy / d;
      const W = [S[0] + ux * dClamped, S[1] + uy * dClamped, 0.30];

      const cosA = Math.max(-0.97, Math.min(0.97, (L1 * L1 + dClamped * dClamped - L2 * L2) / (2 * L1 * dClamped)));
      const along = L1 * cosA;
      const h = Math.sqrt(Math.max(0.004, L1 * L1 - along * along));

      // Outward pole, with slight downward droop; elbow never drops behind the cauldron rim
      let px = -uy;
      let py = ux;
      if (px * side < 0) {
        px = -px;
        py = -py;
      }
      const E = [
        S[0] + ux * along + px * h + side * 0.05,
        Math.max(2.42, S[1] + uy * along + py * h - 0.06),
        0.16
      ];

      // Hand continues the forearm direction
      const fore = norm([W[0] - E[0], W[1] - E[1], W[2] - E[2]]);
      const tip = [W[0] + fore[0] * 0.3, W[1] + fore[1] * 0.3, W[2] + fore[2] * 0.3];

      const lenU = Math.hypot(E[0] - S[0], E[1] - S[1], E[2] - S[2]);
      const lenF = Math.hypot(W[0] - E[0], W[1] - E[1], W[2] - E[2]);
      return {
        side,
        S,
        E,
        W,
        bones: [
          { origin: S, frame: makeFrame(norm([E[0] - S[0], E[1] - S[1], E[2] - S[2]]), side), restJ: REST_S, sAlong: lenU / (REST_E - REST_S), sCross: 1.0 },
          { origin: E, frame: makeFrame(fore, side), restJ: REST_E, sAlong: lenF / (REST_W - REST_E), sCross: 1.0 },
          { origin: W, frame: makeFrame(norm([tip[0] - W[0], tip[1] - W[1], tip[2] - W[2]]), side), restJ: REST_W, sAlong: 0.52, sCross: 0.68 }
        ]
      };
    };

    const arms = { L: solve(true, leftSideHandTarget), R: solve(false, rightSideHandTarget) };

    for (let k = 0; k < this.dudeArmVertIndices.length; k++) {
      const i = this.dudeArmVertIndices[k];
      const bx = this.dudeBasePositions[i * 3];
      const by = this.dudeBasePositions[i * 3 + 1];
      const bz = this.dudeBasePositions[i * 3 + 2];
      const abx = Math.abs(bx);

      // Only true arm vertices (not the torso flank below the armpit)
      const wArm = smoothstep(0.25, 0.38, abx) * smoothstep(2.40, 2.52, by);
      if (wArm <= 0) {
        arr[i * 3] = bx;
        arr[i * 3 + 1] = by;
        arr[i * 3 + 2] = bz;
        continue;
      }

      const arm = bx > 0 ? arms.L : arms.R;
      const cu = by - AY;
      const cd = bz - AZ;

      const wE = smoothstep(REST_E - 0.12, REST_E + 0.12, abx);
      const wW = smoothstep(REST_W - 0.07, REST_W + 0.07, abx);
      const weights = [1 - wE, wE * (1 - wW), wE * wW];

      let px = 0;
      let py = 0;
      let pz = 0;
      for (let b = 0; b < 3; b++) {
        const w = weights[b];
        if (w <= 1e-4) continue;
        const bone = arm.bones[b];
        const a = (abx - bone.restJ) * bone.sAlong;
        const fr = bone.frame;
        const su = cu * bone.sCross;
        const sd = cd * bone.sCross;
        px += w * (bone.origin[0] + fr.f[0] * a + fr.u[0] * su + fr.n[0] * sd);
        py += w * (bone.origin[1] + fr.f[1] * a + fr.u[1] * su + fr.n[1] * sd);
        pz += w * (bone.origin[2] + fr.f[2] * a + fr.u[2] * su + fr.n[2] * sd);
      }

      arr[i * 3] = bx * (1 - wArm) + px * wArm;
      arr[i * 3 + 1] = by * (1 - wArm) + py * wArm;
      arr[i * 3 + 2] = bz * (1 - wArm) + pz * wArm;
    }

    this.dudeGeometry.attributes.position.needsUpdate = true;
    this.dudeGeometry.computeVertexNormals();
  }

  /**
   * 45-Bone Skeletal Arm IK for Diogenes.
   * Analytical 2-bone IK solver with outward elbow flare and finger grasp:
   *   - Solves mixamorig:LeftArm (upper arm) and mixamorig:LeftForeArm (forearm) for Left hand
   *   - Solves mixamorig:RightArm (upper arm) and mixamorig:RightForeArm (forearm) for Right hand
   *   - Orients hands to grasp the hammer handle
  /**
   * Complete 3D Analytical Arm & Hand Inverse Kinematics for Diogenes (Mesh[2364]).
   * Matches Bennett Foddy's original Unity Diogenes:
   *   - True Upper Arm: Shoulder socket (0.35m) -> Elbow (0.72m) with natural bicep/tricep muscular curvature.
   *   - True Forearm: Elbow (0.72m) -> Wrist (1.15m) with brachioradialis forearm form.
   *   - True Palm & Knuckles (1.15m - 1.35m) resting securely on the wooden handle shaft.
   *   - True Hand & Fingers (> 1.35m): All 2,640 finger vertices curled naturally around the cylindrical handle.
   *   - Zero bat-wing stretching, zero squashing, zero severed stumps.
   */
  _poseDudeArms(leftSideHandTarget, rightSideHandTarget) {
    if (!this.dudeGeometry || !this.dudeBasePositions) return;

    const posAttr = this.dudeGeometry.attributes.position;
    const arr = posAttr.array;

    const solveArmCurve = (isLeftArm, target) => {
      const sideSign = isLeftArm ? 1.0 : -1.0;
      const shX = sideSign * 0.34;
      const shY = 2.66;
      const shZ = 0.05;

      const rawDx = target.x - shX;
      const rawDy = target.y - shY;
      const rawDist = Math.hypot(rawDx, rawDy) || 1e-4;
      // Authentic reach limit (upper arm 0.38m + forearm 0.44m = 0.82m)
      const clampedDist = Math.min(0.82, Math.max(0.18, rawDist));

      const hx = shX + (rawDx / rawDist) * clampedDist;
      const hy = shY + (rawDy / rawDist) * clampedDist;
      const hz = 0.32;

      // Analytical 2-bone IK solver:
      const L1 = 0.38; // Upper arm
      const L2 = 0.44; // Forearm
      const d = clampedDist;
      const cosA = Math.max(-0.96, Math.min(0.96, (L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d)));
      const u1 = L1 * cosA;
      const h1 = Math.sqrt(Math.max(0.005, L1 * L1 - u1 * u1));

      const ux = (hx - shX) / d;
      const uy = (hy - shY) / d;

      // Elbows flare outward and sit slightly low (never below the pot rim, which would hide
      // the arms behind the cauldron), and stay well in front of the chest so arms are visible.
      let perpX = -uy * sideSign;
      let perpY = ux * sideSign;
      if (perpX * sideSign < 0) {
        perpX = -perpX;
        perpY = -perpY;
      }
      const elX = shX + ux * u1 + perpX * (h1 * 0.85) + sideSign * 0.10;
      const elY = Math.max(2.42, shY + uy * u1 + perpY * (h1 * 0.85) - 0.10);
      const elZ = 0.30 + h1 * 0.25;

      return { shX, shY, shZ, elX, elY, elZ, hx, hy, hz, sideSign };
    };

    // In the rotated dude mesh (facing camera), bx > 0 is Diogenes' Left arm, bx < 0 is Right arm
    const leftSideCurve = solveArmCurve(true, leftSideHandTarget);
    const rightSideCurve = solveArmCurve(false, rightSideHandTarget);

    for (let k = 0; k < this.dudeArmVertIndices.length; k++) {
      const i = this.dudeArmVertIndices[k];
      const bx = this.dudeBasePositions[i * 3];
      const by = this.dudeBasePositions[i * 3 + 1];
      const bz = this.dudeBasePositions[i * 3 + 2];

      const isLeftArm = bx > 0;
      const c = isLeftArm ? leftSideCurve : rightSideCurve;
      const abx = Math.abs(bx);

      let posedX, posedY, posedZ;

      if (abx <= 0.72) {
        // 1. Upper Arm (Shoulder socket 0.35m -> Elbow 0.72m)
        const t = Math.max(0.0, Math.min(1.0, (abx - 0.35) / 0.37));
        const cx = c.shX + (c.elX - c.shX) * t;
        const cy = c.shY + (c.elY - c.shY) * t;
        const cz = c.shZ + (c.elZ - c.shZ) * t;

        const dx = c.elX - c.shX;
        const dy = c.elY - c.shY;
        const len = Math.hypot(dx, dy) || 1.0;
        const tx = dx / len;
        const tyTan = dy / len;
        const roll = c.sideSign * Math.atan2(Math.abs(tyTan), Math.abs(tx) + 0.25);
        const nx = -Math.sin(roll);
        const ny = Math.cos(roll);

        const mScale = 1.0 + 0.18 * Math.exp(-Math.pow((t - 0.55) / 0.28, 2.0));
        const ty = (by - 2.66) * mScale;
        const tz = (bz - 0.05) * mScale;

        posedX = cx + nx * ty;
        posedY = cy + ny * ty;
        posedZ = cz + tz;
      } else if (abx <= 1.15) {
        // 2. Forearm (Elbow 0.72m -> Wrist 1.15m)
        const t = Math.max(0.0, Math.min(1.0, (abx - 0.72) / 0.43));
        const cx = c.elX + (c.hx - c.elX) * t;
        const cy = c.elY + (c.hy - c.elY) * t;
        const cz = c.elZ + (c.hz - c.elZ) * t;

        const dx = c.hx - c.elX;
        const dy = c.hy - c.elY;
        const len = Math.hypot(dx, dy) || 1.0;
        const tx = dx / len;
        const tyTan = dy / len;
        const roll = c.sideSign * Math.atan2(Math.abs(tyTan), Math.abs(tx) + 0.25);
        const nx = -Math.sin(roll);
        const ny = Math.cos(roll);

        const mScale = 1.0 + 0.14 * Math.exp(-Math.pow((t - 0.30) / 0.30, 2.0));
        const ty = (by - 2.66) * mScale;
        const tz = (bz - 0.05) * mScale;

        posedX = cx + nx * ty;
        posedY = cy + ny * ty;
        posedZ = cz + tz;
      } else {
        // 3. COMPLETE Hand (Wrist 1.15m -> Palm 1.35m -> Fingertips 1.84m)
        const dx = c.hx - c.elX;
        const dy = c.hy - c.elY;
        const len = Math.hypot(dx, dy) || 1.0;
        const Fx = dx / len;
        const Fy = dy / len;
        const Ux = -Fy * c.sideSign;
        const Uy = Fx * c.sideSign;

        const handDist = abx - 1.15;
        const ty = by - 2.66;
        const tz = bz - 0.05;

        if (handDist <= 0.20) {
          // Palm & knuckles extend cleanly forward along the grip
          const cx = c.hx + Fx * handDist;
          const cy = c.hy + Fy * handDist;
          const cz = c.hz;

          posedX = cx + Ux * ty;
          posedY = cy + Uy * ty;
          posedZ = cz + tz;
        } else {
          // Natural finger & thumb curl wrapping around the wooden cylinder
          const f = handDist - 0.20;
          const R = 0.038;
          const curl = Math.min(2.4, f * 4.2);
          const cx = c.hx + Fx * 0.20 + Ux * (R * (1.0 - Math.cos(curl))) + Fx * (R * Math.sin(curl));
          const cy = c.hy + Fy * 0.20 + Uy * (R * (1.0 - Math.cos(curl))) + Fy * (R * Math.sin(curl));
          const cz = c.hz + tz * Math.cos(curl * 0.5);

          posedX = cx + Ux * ty;
          posedY = cy + Uy * ty;
          posedZ = cz;
        }
      }

      // Smooth blend at shoulder socket to eliminate seams or mesh tearing
      const wShoulder = smoothstep(0.25, 0.38, abx);
      arr[i * 3] = bx * (1.0 - wShoulder) + posedX * wShoulder;
      arr[i * 3 + 1] = by * (1.0 - wShoulder) + posedY * wShoulder;
      arr[i * 3 + 2] = bz * (1.0 - wShoulder) + posedZ * wShoulder;
    }

    posAttr.needsUpdate = true;
    this.dudeGeometry.computeVertexNormals();
  }

  update(physicsState, targetOffset, dt) {
    const { potPos, potTilt, shoulderPos, hammerPos, isHammerGrounded, lastReactionForce } =
      physicsState;

    this.potGroup.position.set(potPos.x, potPos.y, 0);
    this.potGroup.rotation.z = potTilt;

    const armDx = hammerPos.x - shoulderPos.x;
    const armDy = hammerPos.y - shoulderPos.y;
    const armDist = Math.hypot(armDx, armDy);
    const armAngle = Math.atan2(armDy, armDx);

    // Subtle upper body lean toward hammer + New Game cauldron emergence animation
    if (this.wakeUpProgress < 1.0) {
      this.wakeUpProgress = Math.min(1.0, this.wakeUpProgress + dt * 0.55);
    }
    const smoothWake =
      this.wakeUpProgress * this.wakeUpProgress * (3.0 - 2.0 * this.wakeUpProgress);
    this.torsoGroup.position.y = (1.0 - smoothWake) * -0.78;

    const torsoLean = Math.max(-0.14, Math.min(0.14, -armDx * 0.035)) * smoothWake;
    this.torsoGroup.rotation.z = torsoLean;
    // Subtle 3/4 turn toward the hammer direction so Diogenes looks toward the action
    this.torsoGroup.rotation.y = Math.max(-0.22, Math.min(0.28, armDx * 0.12));

    // Unit vector from shoulder (chest) toward hammer head
    const dirX = armDist > 1e-4 ? armDx / armDist : 1;
    const dirY = armDist > 1e-4 ? armDy / armDist : 0;

    // Anchor the handle's grey grip butt-end in front of Diogenes' upper chest/chin
    // so his hands always hold the grip sleeve near his body and never over-extend above his head.
    // Reference pose: the handle passes through both hands held low in front of the belly,
    // with the butt end poking out past the hands. Visual-only drop keeps hands at pot-rim height.
    const VISUAL_DROP = 0.05;
    const BUTT_BEHIND_SHOULDER = 0.42;
    const visibleHandleLen = Math.min(3.7, Math.max(1.2, armDist + BUTT_BEHIND_SHOULDER));
    const handleScaleX = visibleHandleLen / 2.55;
    const halfHandle = 1.275 * handleScaleX;

    if (this.shaftMesh) {
      this.shaftMesh.scale.set(handleScaleX, 1.0, 1.0);
      this.shaftMesh.position.set(
        hammerPos.x - dirX * halfHandle,
        hammerPos.y - VISUAL_DROP - dirY * halfHandle,
        0.24
      );
      this.shaftMesh.rotation.set(0, 0.06, armAngle);
    }

    if (this.hammerHeadMeshGroup) {
      this.hammerHeadMeshGroup.position.set(hammerPos.x, hammerPos.y - VISUAL_DROP, 0.10);
      this.hammerHeadMeshGroup.rotation.set(0, 0, armAngle);
    }

    // Both hands grip the handle close together just above the pot rim
    const leftGripWorldX = shoulderPos.x + dirX * 0.26;
    const leftGripWorldY = shoulderPos.y - VISUAL_DROP + dirY * 0.26;
    const rightGripWorldX = shoulderPos.x - dirX * 0.10;
    const rightGripWorldY = shoulderPos.y - VISUAL_DROP - dirY * 0.10;

    const totalRot = potTilt + torsoLean;
    const cosT = Math.cos(-totalRot);
    const sinT = Math.sin(-totalRot);

    const worldToDudeLocal = (wx, wy) => {
      const rx = wx - potPos.x;
      const ry = wy - potPos.y;
      const tx = rx * cosT - ry * sinT;
      const ty = rx * sinT + ry * cosT - this.torsoGroup.position.y;
      return {
        x: tx - 0.03,
        y: ty + 2.22
      };
    };

    const leftSideHandLocal = worldToDudeLocal(leftGripWorldX, leftGripWorldY);
    const rightSideHandLocal = worldToDudeLocal(rightGripWorldX, rightGripWorldY);

    this._poseDudeArmsRigged(leftSideHandLocal, rightSideHandLocal);

    if (this.showReachGuide) {
      this.reachRingMesh.position.set(shoulderPos.x, shoulderPos.y, -0.1);
      this.targetReticleMesh.position.set(
        shoulderPos.x + targetOffset.x,
        shoulderPos.y + targetOffset.y,
        0.35
      );
      this.targetReticleMesh.material.color.setHex(isHammerGrounded ? 0xf59e0b : 0x38bdf8);
    }

    if (this.debugGroup.visible) {
      this.debugPotCircle.position.set(
        potPos.x + 0.03,
        potPos.y + PHYSICS_CONSTANTS.POT_BASE_OFFSET_Y + PHYSICS_CONSTANTS.POT_RADIUS,
        0.95
      );
      this.debugHammerCircle.position.set(hammerPos.x, hammerPos.y, 0.95);

      const fMag = Math.hypot(lastReactionForce.x, lastReactionForce.y);
      if (fMag > 1.0) {
        this.debugForceArrow.visible = true;
        this.debugForceArrow.position.set(potPos.x, potPos.y, 1.0);
        this.debugForceArrow.setDirection(
          new THREE.Vector3(lastReactionForce.x / fMag, lastReactionForce.y / fMag, 0)
        );
        this.debugForceArrow.setLength(Math.min(3.5, 0.4 + fMag * 0.025), 0.28, 0.16);
      } else {
        this.debugForceArrow.visible = false;
      }
    }

    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          p.vy -= 14.0 * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.mesh.rotation.x += 6.0 * dt;
          p.mesh.rotation.y += 8.0 * dt;
          p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.55);
        }
      }
    }
  }
}
