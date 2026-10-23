/**
 * @file PhysicsWorld.js
 * Planck.js (Box2D) Physics Engine running the exact extracted Getting Over It v1.7
 * 2D PolygonCollider2D / CircleCollider2D / BoxCollider2D geometry, PhysicsMaterial2D
 * friction values, GroundCol sound materials, and coupled Cauldron + Hammer solver.
 */

import * as planck from 'planck-js';

const Vec2 = planck.Vec2;

export const PHYSICS_CONSTANTS = {
  GRAVITY: -30.0,
  SUBSTEPS: 3,
  FIXED_DT: 1 / 60,
  SPAWN_X: -44.28,
  SPAWN_Y: -2.05,
  SHOULDER_OFFSET_X: 0.034,
  SHOULDER_OFFSET_Y: 0.353,
  POT_BASE_OFFSET_Y: -0.975,
  POT_RADIUS: 0.385,
  HAMMER_RADIUS: 0.165,
  MIN_REACH: 0.38,
  MAX_REACH: 3.50,
  MAX_HAMMER_SWEEP_SPEED: 48.0,
  MAX_POT_SPEED: 26.0,
  SUMMIT_ALTITUDE: 358.0
};

export function triangulatePolygon(vertices) {
  const n = vertices.length;
  if (n < 3) return [];
  if (n === 3) return [vertices];

  function area(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  let totalArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    totalArea += vertices[i].x * vertices[j].y - vertices[j].x * vertices[i].y;
  }
  const isCCW = totalArea > 0;

  const indices = [];
  for (let i = 0; i < n; i++) indices.push(i);

  function isPointInTriangle(p, a, b, c) {
    const a0 = area(a, b, p);
    const a1 = area(b, c, p);
    const a2 = area(c, a, p);
    if (isCCW) {
      return a0 >= -1e-6 && a1 >= -1e-6 && a2 >= -1e-6;
    } else {
      return a0 <= 1e-6 && a1 <= 1e-6 && a2 <= 1e-6;
    }
  }

  function isEar(i0, i1, i2) {
    const a = vertices[i0];
    const b = vertices[i1];
    const c = vertices[i2];
    const triArea = area(a, b, c);
    if (isCCW && triArea <= 1e-7) return false;
    if (!isCCW && triArea >= -1e-7) return false;

    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      if (idx === i0 || idx === i1 || idx === i2) continue;
      if (isPointInTriangle(vertices[idx], a, b, c)) return false;
    }
    return true;
  }

  const triangles = [];
  let count = indices.length;
  let attempts = 0;
  const maxAttempts = count * count * 2;

  let curr = 0;
  while (count > 3 && attempts < maxAttempts) {
    attempts++;
    const prev = (curr + count - 1) % count;
    const next = (curr + 1) % count;

    const i0 = indices[prev];
    const i1 = indices[curr];
    const i2 = indices[next];

    if (isEar(i0, i1, i2)) {
      if (isCCW) {
        triangles.push([vertices[i0], vertices[i1], vertices[i2]]);
      } else {
        triangles.push([vertices[i0], vertices[i2], vertices[i1]]);
      }
      indices.splice(curr, 1);
      count--;
      curr = prev % count;
      attempts = 0;
    } else {
      curr = next;
    }
  }

  if (count === 3) {
    const i0 = indices[0], i1 = indices[1], i2 = indices[2];
    if (isCCW) {
      triangles.push([vertices[i0], vertices[i1], vertices[i2]]);
    } else {
      triangles.push([vertices[i0], vertices[i2], vertices[i1]]);
    }
  }

  return triangles;
}

export class PhysicsWorld {
  constructor(levelData = null, callbacks = {}) {
    this.callbacks = {
      onHammerImpact: callbacks.onHammerImpact || (() => {}),
      onPotLand: callbacks.onPotLand || (() => {}),
      onScrape: callbacks.onScrape || (() => {}),
      onWhoosh: callbacks.onWhoosh || (() => {}),
      onZoneChange: callbacks.onZoneChange || (() => {}),
      onBigFall: callbacks.onBigFall || (() => {}),
      onSummitReached: callbacks.onSummitReached || (() => {})
    };

    this.levelData = levelData;
    this.spawners = (levelData && levelData.spawners) || [
      { id: 'Spawn01', label: '1. Starting Dead Tree', x: -44.28, y: -2.05 }
    ];

    this.world = null;
    this.potBody = null;
    this.hammerBody = null;

    // Input target offset relative to shoulder (Hub)
    this.targetOffset = { x: 1.5, y: 0.4 };
    this.prevTargetOffset = { x: 1.5, y: 0.4 };
    this.targetVelocity = { x: 0, y: 0 };

    // Live telemetry & state for renderer and HUD
    this.state = {
      potPos: { x: PHYSICS_CONSTANTS.SPAWN_X, y: PHYSICS_CONSTANTS.SPAWN_Y },
      potVel: { x: 0, y: 0 },
      potTilt: 0,
      potAngularVel: 0,
      shoulderPos: {
        x: PHYSICS_CONSTANTS.SPAWN_X + PHYSICS_CONSTANTS.SHOULDER_OFFSET_X,
        y: PHYSICS_CONSTANTS.SPAWN_Y + PHYSICS_CONSTANTS.SHOULDER_OFFSET_Y
      },
      hammerPos: {
        x: PHYSICS_CONSTANTS.SPAWN_X + 1.5,
        y: PHYSICS_CONSTANTS.SPAWN_Y + 0.75
      },
      hammerVel: { x: 0, y: 0 },
      hammerAngle: 0,
      isPotGrounded: false,
      isHammerGrounded: false,
      hammerContactNormal: { x: 0, y: 1 },
      hammerContactPoint: { x: 0, y: 0 },
      hammerContactMaterial: 'rock',
      hammerContactColor: [0.6, 0.55, 0.5],
      isShaftGrounded: false,
      shaftContactPoint: null,
      lastReactionForce: { x: 0, y: 0 },
      reactionForceMagnitude: 0,
      altitude: 0,
      peakAltitude: 0,
      currentZoneIndex: 0,
      unlockedZoneIndex: 0,
      fallsCount: 0,
      hammerStrokes: 0,
      summitReached: false
    };

    this._highestGroundedY = PHYSICS_CONSTANTS.SPAWN_Y;
    this._wasPotGrounded = false;
    this._wasHammerGrounded = false;
    this._lastHammerImpactTime = 0;
    this._lastPotLandTime = 0;
    this._lastPogoBoostTime = 0;
    this._lastShaftImpactTime = 0;
    this._shaftFulcrum = null;
    this._simTime = 0;
    this._prevPotVy = 0;

    this.initWorld();
  }

  initWorld() {
    this.world = planck.World({
      gravity: Vec2(0, PHYSICS_CONSTANTS.GRAVITY)
    });

    // Build exact extracted Getting Over It 2D Colliders (302 Polygon/Circle/Box colliders)
    const colliders = (this.levelData && this.levelData.colliders) || [];
    for (const col of colliders) {
      const body = this.world.createBody({
        type: 'static',
        position: Vec2(0, 0)
      });

      // Ice Mountain snow slopes have lower friction; normal rock/wood/metal have firm grip
      const isIceSlope = col.sound === 'snow' && col.aabb && col.aabb[1] > 270;
      const effFriction = isIceSlope
        ? 0.14
        : col.friction > 0
        ? Math.max(0.65, col.friction)
        : 0.75;

      const userData = {
        type: 'obstacle',
        obstacle: {
          id: col.id,
          name: col.name,
          path: col.path,
          material: col.sound || 'rock',
          color: col.color || [0.58, 0.55, 0.5],
          isSummit: col.aabb && col.aabb[3] >= PHYSICS_CONSTANTS.SUMMIT_ALTITUDE
        }
      };

      if (col.type === 'circle') {
        body.createFixture({
          shape: planck.Circle(Vec2(col.center[0], col.center[1]), col.radius),
          friction: effFriction,
          restitution: 0.0,
          filterCategoryBits: 0x0001,
          filterMaskBits: 0xFFFF,
          userData
        });
      } else if (col.type === 'polygon' && col.paths) {
        for (const pathPts of col.paths) {
          if (pathPts.length < 3) continue;
          const vecPts = [];
          for (let i = 0; i < pathPts.length; i++) {
            const p = pathPts[i];
            const prev = vecPts[vecPts.length - 1];
            // Skip duplicate adjacent vertices so Box2D Chain never complains about zero-length edges
            if (!prev || Math.hypot(p[0] - prev.x, p[1] - prev.y) > 0.006) {
              vecPts.push(Vec2(p[0], p[1]));
            }
          }
          if (
            vecPts.length >= 3 &&
            Math.hypot(
              vecPts[0].x - vecPts[vecPts.length - 1].x,
              vecPts[0].y - vecPts[vecPts.length - 1].y
            ) <= 0.006
          ) {
            vecPts.pop();
          }
          if (vecPts.length >= 3) {
            // 1. Solid convex polygon triangles: prevents tunneling through thin branches & ledges
            const triangles = triangulatePolygon(vecPts);
            for (const tri of triangles) {
              body.createFixture({
                shape: planck.Polygon(tri),
                friction: effFriction,
                restitution: 0.0,
                filterCategoryBits: 0x0001,
                filterMaskBits: 0xFFFF,
                userData
              });
            }
            // 2. Perimeter chain for smooth boundary transitions
            body.createFixture({
              shape: planck.Chain(vecPts, true),
              friction: effFriction,
              restitution: 0.0,
              filterCategoryBits: 0x0001,
              filterMaskBits: 0xFFFF,
              userData
            });
          }
        }
      }
    }

    // Create Cauldron / Player Dynamic Body matching Player (mass=52) + Hub (mass=10)
    const sx = PHYSICS_CONSTANTS.SPAWN_X;
    const sy = PHYSICS_CONSTANTS.SPAWN_Y;

    this.potBody = this.world.createBody({
      type: 'dynamic',
      position: Vec2(sx, sy),
      fixedRotation: true,
      bullet: true,
      linearDamping: 0.25
    });

    // 1. Cauldron Bottom Base (matches Player/PotCollider bottom at y = -0.975 with PotBottomFriction = 0.30)
    this.potBody.createFixture({
      shape: planck.Circle(
        Vec2(0.03, PHYSICS_CONSTANTS.POT_BASE_OFFSET_Y + PHYSICS_CONSTANTS.POT_RADIUS),
        PHYSICS_CONSTANTS.POT_RADIUS
      ),
      density: 2.4,
      friction: 0.30,
      restitution: 0.0,
      filterCategoryBits: 0x0002,
      filterMaskBits: 0x0001,
      userData: { type: 'pot-base' }
    });

    // 2. Cauldron Sides (matches Player/PotCollider/Sides with NoFriction = 0.0)
    this.potBody.createFixture({
      shape: planck.Box(0.33, 0.34, Vec2(0.03, -0.28), 0),
      density: 1.0,
      friction: 0.0,
      restitution: 0.0,
      filterCategoryBits: 0x0002,
      filterMaskBits: 0x0001,
      userData: { type: 'pot-sides' }
    });

    // 3. Diogenes Upper Torso/Head (matches Player torso collider with NoFriction = 0.0)
    this.potBody.createFixture({
      shape: planck.Circle(Vec2(0.03, 0.48), 0.26),
      density: 0.8,
      friction: 0.0,
      restitution: 0.0,
      filterCategoryBits: 0x0002,
      filterMaskBits: 0x0001,
      userData: { type: 'pot-torso' }
    });

    // Create Hammer Tip Dynamic Body (Category 0x0004, collides only with level obstacles 0x0001)
    this.hammerBody = this.world.createBody({
      type: 'dynamic',
      position: Vec2(sx + 1.5, sy + 0.75),
      fixedRotation: true,
      bullet: true,
      gravityScale: 0.0,
      linearDamping: 0.0
    });

    // 1. Main Hammer Head contact sphere
    this.hammerBody.createFixture({
      shape: planck.Circle(PHYSICS_CONSTANTS.HAMMER_RADIUS),
      density: 1.6,
      friction: 1.0,
      restitution: 0.0,
      filterCategoryBits: 0x0004,
      filterMaskBits: 0x0001,
      userData: { type: 'hammer-head' }
    });

    // 2. Climbing Hammer Pick / Claw Hook (extends down/back to securely hook over branches & ledges)
    this.hammerBody.createFixture({
      shape: planck.Polygon([
        Vec2(-0.06, 0.02),
        Vec2(0.04, 0.02),
        Vec2(0.02, -0.22),
        Vec2(-0.05, -0.24)
      ]),
      density: 1.2,
      friction: 1.0,
      restitution: 0.0,
      filterCategoryBits: 0x0004,
      filterMaskBits: 0x0001,
      userData: { type: 'hammer-claw' }
    });

    this.world.on('pre-solve', (contact) => {
      const fA = contact.getFixtureA();
      const fB = contact.getFixtureB();
      const uA = fA.getUserData() || {};
      const uB = fB.getUserData() || {};
      if (uA.type === 'pot-base' || uB.type === 'pot-base') {
        contact.setRestitution(0.0);
      }
    });
  }

  setHammerTargetOffset(dx, dy) {
    const dist = Math.hypot(dx, dy);
    let clampedX = dx;
    let clampedY = dy;

    if (dist < PHYSICS_CONSTANTS.MIN_REACH) {
      if (dist > 1e-5) {
        const s = PHYSICS_CONSTANTS.MIN_REACH / dist;
        clampedX *= s;
        clampedY *= s;
      } else {
        clampedX = PHYSICS_CONSTANTS.MIN_REACH;
        clampedY = 0;
      }
    } else if (dist > PHYSICS_CONSTANTS.MAX_REACH) {
      const s = PHYSICS_CONSTANTS.MAX_REACH / dist;
      clampedX *= s;
      clampedY *= s;
    }

    this.targetOffset.x = clampedX;
    this.targetOffset.y = clampedY;
  }

  resetPlayer(x = PHYSICS_CONSTANTS.SPAWN_X, y = PHYSICS_CONSTANTS.SPAWN_Y, preserveStats = false) {
    this.targetOffset.x = 1.45;
    this.targetOffset.y = 0.55;
    this.prevTargetOffset.x = 1.45;
    this.prevTargetOffset.y = 0.55;
    this.targetVelocity.x = 0;
    this.targetVelocity.y = 0;

    this.potBody.setPosition(Vec2(x, y));
    this.potBody.setLinearVelocity(Vec2(0, 0));

    const shX = x + PHYSICS_CONSTANTS.SHOULDER_OFFSET_X;
    const shY = y + PHYSICS_CONSTANTS.SHOULDER_OFFSET_Y;
    this.hammerBody.setPosition(Vec2(shX + this.targetOffset.x, shY + this.targetOffset.y));
    this.hammerBody.setLinearVelocity(Vec2(0, 0));

    this._highestGroundedY = y;
    this._prevPotVy = 0;

    if (!preserveStats) {
      this.state.peakAltitude = 0;
      this.state.fallsCount = 0;
      this.state.hammerStrokes = 0;
      this.state.currentZoneIndex = 0;
      this.state.unlockedZoneIndex = 0;
      this.state.summitReached = false;
    }

    this._isResetting = true;
    this._syncState(1 / 60);
    this._isResetting = false;
  }

  step(dt = PHYSICS_CONSTANTS.FIXED_DT) {
    const clampedDt = Math.min(Math.max(dt, 1 / 240), 1 / 20);
    const substeps = PHYSICS_CONSTANTS.SUBSTEPS;
    const subDt = clampedDt / substeps;

    const rawVx = (this.targetOffset.x - this.prevTargetOffset.x) / clampedDt;
    const rawVy = (this.targetOffset.y - this.prevTargetOffset.y) / clampedDt;
    this.prevTargetOffset.x = this.targetOffset.x;
    this.prevTargetOffset.y = this.targetOffset.y;

    this.targetVelocity.x = this.targetVelocity.x * 0.45 + rawVx * 0.55;
    this.targetVelocity.y = this.targetVelocity.y * 0.45 + rawVy * 0.55;

    const swingSpeed = Math.hypot(this.targetVelocity.x, this.targetVelocity.y);
    if (swingSpeed > 18.0 && !this.state.isHammerGrounded) {
      this.callbacks.onWhoosh({ intensity: Math.min(1.0, swingSpeed / 30.0) });
    }
    if (swingSpeed > 34.0) {
      const s = 34.0 / swingSpeed;
      this.targetVelocity.x *= s;
      this.targetVelocity.y *= s;
    }

    let frameReactionX = 0;
    let frameReactionY = 0;

    for (let i = 0; i < substeps; i++) {
      this._simTime += subDt;
      this._stepSubframe(subDt, (rx, ry) => {
        frameReactionX = rx;
        frameReactionY = ry;
      });
    }

    this.state.lastReactionForce.x = frameReactionX;
    this.state.lastReactionForce.y = frameReactionY;
    this.state.reactionForceMagnitude = Math.hypot(frameReactionX, frameReactionY);

    this._syncState(clampedDt);
  }

  _stepSubframe(subDt, recordReaction) {
    const potPos = this.potBody.getPosition();
    const potVel = this.potBody.getLinearVelocity();
    const hammerPos = this.hammerBody.getPosition();

    const shoulderX = potPos.x + PHYSICS_CONSTANTS.SHOULDER_OFFSET_X;
    const shoulderY = potPos.y + PHYSICS_CONSTANTS.SHOULDER_OFFSET_Y;

    // Keep hammer body angle aligned with arm vector so hook claw faces authentic direction
    const curArmDx = hammerPos.x - shoulderX;
    const curArmDy = hammerPos.y - shoulderY;
    const curArmAngle = Math.atan2(curArmDy, curArmDx);
    this.hammerBody.setAngle(curArmAngle);

    // Anti-orphan safety: retract hammer if separated across geometry beyond max reach + margin
    const curArmDist = Math.hypot(curArmDx, curArmDy);
    if (curArmDist > PHYSICS_CONSTANTS.MAX_REACH + 0.95) {
      const pullBackScale = PHYSICS_CONSTANTS.MAX_REACH / curArmDist;
      this.hammerBody.setPosition(
        Vec2(shoulderX + curArmDx * pullBackScale, shoulderY + curArmDy * pullBackScale)
      );
    }

    const desiredHammerX = shoulderX + this.targetOffset.x;
    const desiredHammerY = shoulderY + this.targetOffset.y;

    // --- SHAFT / STICK PHYSICAL COLLISION & FULCRUM RESTING ---
    let shaftHit = null;
    const sPos = Vec2(shoulderX, shoulderY);
    const dPos = Vec2(desiredHammerX, desiredHammerY);

    this.world.rayCast(sPos, dPos, (fixture, point, normal, fraction) => {
      const uData = fixture.getUserData() || {};
      if (uData.type === 'obstacle' && fraction > 0.08 && fraction < 0.94) {
        if (!shaftHit || fraction < shaftHit.fraction) {
          shaftHit = {
            point: { x: point.x, y: point.y },
            normal: { x: normal.x, y: normal.y },
            fraction,
            obstacle: uData.obstacle,
            fixture
          };
        }
        return fraction;
      }
      return 1;
    });

    if (!shaftHit) {
      this.world.rayCast(sPos, hammerPos, (fixture, point, normal, fraction) => {
        const uData = fixture.getUserData() || {};
        if (uData.type === 'obstacle' && fraction > 0.08 && fraction < 0.94) {
          if (!shaftHit || fraction < shaftHit.fraction) {
            shaftHit = {
              point: { x: point.x, y: point.y },
              normal: { x: normal.x, y: normal.y },
              fraction,
              obstacle: uData.obstacle,
              fixture
            };
          }
          return fraction;
        }
        return 1;
      });
    }

    if (shaftHit) {
      this._shaftFulcrum = shaftHit;
    } else if (this._shaftFulcrum) {
      const toFulcX = this._shaftFulcrum.point.x - shoulderX;
      const toFulcY = this._shaftFulcrum.point.y - shoulderY;
      const armLen = Math.hypot(this.targetOffset.x, this.targetOffset.y) || 1e-4;
      const fulcDist = Math.hypot(toFulcX, toFulcY);
      const frac = fulcDist / armLen;

      const cross = this.targetOffset.x * toFulcY - this.targetOffset.y * toFulcX;
      const dot = (toFulcX * this.targetOffset.x + toFulcY * this.targetOffset.y) / (armLen * armLen);

      if (dot > 0.08 && dot < 0.94 && cross < 0.22 && this._shaftFulcrum.normal.y > -0.3) {
        shaftHit = {
          ...this._shaftFulcrum,
          fraction: dot,
          pressDepth: Math.max(0, -cross / armLen)
        };
      } else {
        this._shaftFulcrum = null;
      }
    }

    let shaftReactionVx = 0;
    let shaftReactionVy = 0;

    if (shaftHit) {
      const nx = shaftHit.normal.x;
      const ny = shaftHit.normal.y;
      const frac = shaftHit.fraction;
      const lever = Math.max(0.18, Math.min(0.92, 1.0 - frac));

      const relPushVx = -this.targetVelocity.x;
      const relPushVy = -this.targetVelocity.y;
      const pushNormalV = Math.max(0, relPushVx * nx + relPushVy * ny);
      const pushTangentV = (relPushVx * (-ny) + relPushVy * nx) * 0.45;

      const pressDepth = shaftHit.pressDepth || 0.02;
      const kpShaft = 24.0;
      const kvShaft = 1.05;

      const effPush = pressDepth * kpShaft + pushNormalV * kvShaft;
      shaftReactionVx = (nx * effPush + (-ny) * pushTangentV) * lever;
      shaftReactionVy = (ny * effPush + nx * pushTangentV) * lever;

      const swingSpeed = -(this.targetVelocity.x * nx + this.targetVelocity.y * ny);
      if (swingSpeed > 1.8 && this._simTime - this._lastPogoBoostTime > 0.080) {
        const vaultMultiplier = Math.min(2.1, 0.85 + swingSpeed * 0.10) * lever;
        shaftReactionVx += nx * swingSpeed * vaultMultiplier;
        shaftReactionVy += Math.max(0, ny * swingSpeed * vaultMultiplier);
        this._lastPogoBoostTime = this._simTime;
      }

      // Rest hammer on or above branch so the shaft physically supports Diogenes
      const toHitX = shaftHit.point.x - shoulderX;
      const toHitY = shaftHit.point.y - shoulderY;
      const minArmAngle = Math.atan2(toHitY, toHitX);
      const targetArmAngle = Math.atan2(this.targetOffset.y, this.targetOffset.x);

      if (ny > 0.2 && targetArmAngle < minArmAngle) {
        const armLen = Math.hypot(this.targetOffset.x, this.targetOffset.y);
        const restY = shoulderY + Math.sin(minArmAngle) * armLen;
        const curY = this.hammerBody.getPosition().y;
        if (curY < restY) {
          this.hammerBody.setPosition(Vec2(this.hammerBody.getPosition().x, Math.max(curY, restY)));
        }
      }
    }

    const preHammerContact = this._inspectBodyContacts(this.hammerBody);

    const errBeforeX = desiredHammerX - this.hammerBody.getPosition().x;
    const errBeforeY = desiredHammerY - this.hammerBody.getPosition().y;

    let cmdVx = potVel.x * 0.85 + errBeforeX / subDt;
    let cmdVy = potVel.y * 0.85 + errBeforeY / subDt;

    // Surface bite when pressing hammer into an obstacle
    if (preHammerContact.touching) {
      const nx = preHammerContact.normal.x;
      const ny = preHammerContact.normal.y;
      const tx = -ny;
      const ty = nx;

      const errNormal = errBeforeX * nx + errBeforeY * ny;
      const errTangent = errBeforeX * tx + errBeforeY * ty;

      if (errNormal < 0.015) {
        const surfFriction = preHammerContact.friction;
        const slipFactor = surfFriction < 0.25
          ? 0.86
          : Math.max(0.04, 1.0 - surfFriction * 1.05);

        const vNormal = errNormal / subDt;
        const vTangent = (errTangent / subDt) * slipFactor;

        cmdVx = potVel.x * slipFactor + vNormal * nx + vTangent * tx;
        cmdVy = potVel.y * slipFactor + vNormal * ny + vTangent * ty;
      }
    }

    const cmdSpeed = Math.hypot(cmdVx, cmdVy);
    if (cmdSpeed > PHYSICS_CONSTANTS.MAX_HAMMER_SWEEP_SPEED) {
      const scale = PHYSICS_CONSTANTS.MAX_HAMMER_SWEEP_SPEED / cmdSpeed;
      cmdVx *= scale;
      cmdVy *= scale;
    }

    this.hammerBody.setLinearVelocity(Vec2(cmdVx, cmdVy));

    // Step Box2D world
    this.world.step(subDt, 10, 8);

    const potContact = this._inspectBodyContacts(this.potBody);
    const hammerContact = this._inspectBodyContacts(this.hammerBody);

    const newPotPos = this.potBody.getPosition();
    const newPotVel = this.potBody.getLinearVelocity();
    const newHammerPos = this.hammerBody.getPosition();

    const newShoulderX = newPotPos.x + PHYSICS_CONSTANTS.SHOULDER_OFFSET_X;
    const newShoulderY = newPotPos.y + PHYSICS_CONSTANTS.SHOULDER_OFFSET_Y;

    const targetWorldHammerX = newShoulderX + this.targetOffset.x;
    const targetWorldHammerY = newShoulderY + this.targetOffset.y;

    const residualX = targetWorldHammerX - newHammerPos.x;
    const residualY = targetWorldHammerY - newHammerPos.y;
    const residualDist = Math.hypot(residualX, residualY);

    let reactionForceX = 0;
    let reactionForceY = 0;

    if (hammerContact.touching && residualDist > 0.002) {
      const nx = hammerContact.normal.x;
      const ny = hammerContact.normal.y;
      const tx = -ny;
      const ty = nx;

      const normalDot = residualX * nx + residualY * ny;
      const tangentDot = residualX * tx + residualY * ty;

      if (normalDot < 0.025) {
        const pressDepth = Math.max(0, -normalDot);
        const surfFriction = hammerContact.friction;
        const gripEfficiency = surfFriction < 0.25 ? 0.14 : Math.min(0.96, 0.58 + surfFriction * 0.35);

        const effResidualX = normalDot * nx + tangentDot * gripEfficiency * tx;
        const effResidualY = normalDot * ny + tangentDot * gripEfficiency * ty;

        const relPushVx = -this.targetVelocity.x;
        const relPushVy = -this.targetVelocity.y;

        const pushNormalV = Math.max(0, relPushVx * nx + relPushVy * ny);
        const pushTangentV = (relPushVx * tx + relPushVy * ty) * gripEfficiency;

        const transferVx = pushNormalV * nx + pushTangentV * tx;
        const transferVy = pushNormalV * ny + pushTangentV * ty;

        const kp = 21.0;
        const kv = 0.88;

        let desiredPotVx = -effResidualX * kp + transferVx * kv + shaftReactionVx;
        let desiredPotVy = -effResidualY * kp + transferVy * kv + shaftReactionVy;

        const swingIntoSurfaceSpeed = -(this.targetVelocity.x * nx + this.targetVelocity.y * ny);
        if (
          swingIntoSurfaceSpeed > 2.2 &&
          pressDepth > 0.010 &&
          this._simTime - this._lastPogoBoostTime > 0.080
        ) {
          const pogoMultiplier = Math.min(1.85, 0.65 + swingIntoSurfaceSpeed * 0.082);
          desiredPotVx += nx * swingIntoSurfaceSpeed * pogoMultiplier;
          desiredPotVy += ny * swingIntoSurfaceSpeed * pogoMultiplier;
          this._lastPogoBoostTime = this._simTime;
        }

        const blend = Math.min(1.0, subDt * 40.0);
        let nextVx = newPotVel.x + (desiredPotVx - newPotVel.x) * blend;
        let nextVy = newPotVel.y + (desiredPotVy - newPotVel.y) * blend;

        const nextSpeed = Math.hypot(nextVx, nextVy);
        if (nextSpeed > PHYSICS_CONSTANTS.MAX_POT_SPEED) {
          const s = PHYSICS_CONSTANTS.MAX_POT_SPEED / nextSpeed;
          nextVx *= s;
          nextVy *= s;
        }

        reactionForceX = (nextVx - newPotVel.x) / subDt;
        reactionForceY = (nextVy - newPotVel.y) / subDt;

        this.potBody.setLinearVelocity(Vec2(nextVx, nextVy));
      }
    } else if (shaftHit && (shaftReactionVx !== 0 || shaftReactionVy !== 0)) {
      // Pure Shaft Resting Reaction: Stick supports player across branch or ledge
      const blend = Math.min(1.0, subDt * 40.0);
      let nextVx = newPotVel.x + (shaftReactionVx - newPotVel.x) * blend;
      let nextVy = newPotVel.y + (shaftReactionVy - newPotVel.y) * blend;

      const nextSpeed = Math.hypot(nextVx, nextVy);
      if (nextSpeed > PHYSICS_CONSTANTS.MAX_POT_SPEED) {
        const s = PHYSICS_CONSTANTS.MAX_POT_SPEED / nextSpeed;
        nextVx *= s;
        nextVy *= s;
      }

      reactionForceX = (nextVx - newPotVel.x) / subDt;
      reactionForceY = (nextVy - newPotVel.y) / subDt;

      this.potBody.setLinearVelocity(Vec2(nextVx, nextVy));

      if (this._simTime - this._lastHammerImpactTime > 0.08) {
        this._lastHammerImpactTime = this._simTime;
        this.callbacks.onHammerImpact({
          point: shaftHit.point,
          normal: shaftHit.normal,
          material: (shaftHit.obstacle && shaftHit.obstacle.material) || 'wood',
          intensity: Math.min(1.0, Math.hypot(shaftReactionVx, shaftReactionVy) / 10.0)
        });
      }
    }

    // Ground stability when cauldron rests on a surface
    if (potContact.touching) {
      const v = this.potBody.getLinearVelocity();
      const groundFriction = potContact.friction;
      if (groundFriction > 0.25 && Math.hypot(reactionForceX, reactionForceY) < 15.0) {
        const dampX = Math.max(0, 1.0 - groundFriction * 9.5 * subDt);
        this.potBody.setLinearVelocity(Vec2(v.x * dampX, v.y));
      }
    }

    this._handleContactEvents(potContact, hammerContact, shaftHit, subDt);
    recordReaction(reactionForceX, reactionForceY);
  }

  _inspectBodyContacts(body) {
    let touching = false;
    let sumNx = 0;
    let sumNy = 0;
    let maxFriction = 0;
    let material = 'rock';
    let color = [0.6, 0.55, 0.5];
    let contactPoint = { x: body.getPosition().x, y: body.getPosition().y };
    let obstacleData = null;

    for (let ce = body.getContactList(); ce; ce = ce.next) {
      const contact = ce.contact;
      if (!contact.isTouching()) continue;

      const worldManifold = contact.getWorldManifold(null);
      if (!worldManifold) continue;

      const fA = contact.getFixtureA();
      const fB = contact.getFixtureB();
      const bodyA = fA.getBody();

      const sign = bodyA === body ? -1 : 1;
      const nx = worldManifold.normal.x * sign;
      const ny = worldManifold.normal.y * sign;

      const otherFixture = bodyA === body ? fB : fA;
      const uData = otherFixture.getUserData() || {};
      const obs = uData.obstacle;

      touching = true;
      sumNx += nx;
      sumNy += ny;

      const f = otherFixture.getFriction();
      if (f >= maxFriction) {
        maxFriction = f;
      }
      if (obs) {
        material = obs.material || 'rock';
        color = obs.color || color;
        obstacleData = obs;
      }
      if (worldManifold.points && worldManifold.points.length > 0) {
        contactPoint = {
          x: worldManifold.points[0].x,
          y: worldManifold.points[0].y
        };
      }
    }

    const len = Math.hypot(sumNx, sumNy);
    const normal = len > 1e-5 ? { x: sumNx / len, y: sumNy / len } : { x: 0, y: 1 };

    return {
      touching,
      normal,
      friction: maxFriction || 0.8,
      material,
      color,
      point: contactPoint,
      obstacle: obstacleData
    };
  }

  _handleContactEvents(potContact, hammerContact, shaftHit, subDt) {
    const potVel = this.potBody.getLinearVelocity();
    const potPos = this.potBody.getPosition();

    if (hammerContact.touching && !this._wasHammerGrounded) {
      const relSpeed = Math.hypot(
        this.targetVelocity.x - potVel.x,
        this.targetVelocity.y - potVel.y
      );
      if (this._simTime - this._lastHammerImpactTime > 0.055) {
        this._lastHammerImpactTime = this._simTime;
        this.state.hammerStrokes++;
        this.callbacks.onHammerImpact({
          point: hammerContact.point,
          normal: hammerContact.normal,
          material: hammerContact.material,
          color: hammerContact.color,
          intensity: Math.min(1.0, Math.max(0.15, relSpeed / 16.0))
        });
      }
    }

    if (hammerContact.touching) {
      const scrapeSpeed = Math.hypot(this.targetVelocity.x, this.targetVelocity.y);
      if (scrapeSpeed > 2.2) {
        this.callbacks.onScrape({
          point: hammerContact.point,
          material: hammerContact.material,
          intensity: Math.min(1.0, scrapeSpeed / 15.0),
          dt: subDt
        });
      }
    }

    if (potContact.touching && !this._wasPotGrounded) {
      const impactVy = Math.abs(this._prevPotVy);
      if (impactVy > 2.2 && this._simTime - this._lastPotLandTime > 0.1) {
        this._lastPotLandTime = this._simTime;
        this.callbacks.onPotLand({
          point: potContact.point,
          material: potContact.material,
          color: potContact.color,
          intensity: Math.min(1.0, impactVy / 16.0)
        });
      }

      const fallDrop = this._highestGroundedY - potPos.y;
      if (fallDrop > 11.0) {
        this.state.fallsCount++;
        this.callbacks.onBigFall({
          dropHeight: fallDrop,
          fromY: this._highestGroundedY,
          toY: potPos.y
        });
      }
      this._highestGroundedY = potPos.y;
    }

    if (potContact.touching && potPos.y > this._highestGroundedY) {
      this._highestGroundedY = potPos.y;
    }

    if (
      !this.state.summitReached &&
      potPos.y >= PHYSICS_CONSTANTS.SUMMIT_ALTITUDE
    ) {
      this.state.summitReached = true;
      this.callbacks.onSummitReached({
        altitude: potPos.y - PHYSICS_CONSTANTS.SPAWN_Y,
        fallsCount: this.state.fallsCount,
        hammerStrokes: this.state.hammerStrokes
      });
    }

    const isContactGrounded = hammerContact.touching || Boolean(shaftHit);
    this._wasPotGrounded = potContact.touching;
    this._wasHammerGrounded = isContactGrounded;
    this._prevPotVy = potVel.y;

    this.state.isPotGrounded = potContact.touching;
    this.state.isHammerGrounded = isContactGrounded;
    this.state.isShaftGrounded = Boolean(shaftHit);
    if (hammerContact.touching) {
      this.state.hammerContactNormal = hammerContact.normal;
      this.state.hammerContactPoint = hammerContact.point;
      this.state.hammerContactMaterial = hammerContact.material;
      this.state.hammerContactColor = hammerContact.color;
    } else if (shaftHit) {
      this.state.hammerContactNormal = shaftHit.normal;
      this.state.hammerContactPoint = shaftHit.point;
      this.state.hammerContactMaterial = (shaftHit.obstacle && shaftHit.obstacle.material) || 'wood';
      this.state.hammerContactColor = (shaftHit.obstacle && shaftHit.obstacle.color) || [0.45, 0.35, 0.25];
      this.state.shaftContactPoint = shaftHit.point;
    } else {
      this.state.shaftContactPoint = null;
    }
  }

  _syncState(dt) {
    const potPos = this.potBody.getPosition();
    const potVel = this.potBody.getLinearVelocity();
    const hammerPos = this.hammerBody.getPosition();
    const hammerVel = this.hammerBody.getLinearVelocity();

    this.state.potPos.x = potPos.x;
    this.state.potPos.y = potPos.y;
    this.state.potVel.x = potVel.x;
    this.state.potVel.y = potVel.y;

    this.state.shoulderPos.x = potPos.x + PHYSICS_CONSTANTS.SHOULDER_OFFSET_X;
    this.state.shoulderPos.y = potPos.y + PHYSICS_CONSTANTS.SHOULDER_OFFSET_Y;

    this.state.hammerPos.x = hammerPos.x;
    this.state.hammerPos.y = hammerPos.y;
    this.state.hammerVel.x = hammerVel.x;
    this.state.hammerVel.y = hammerVel.y;

    const armDx = hammerPos.x - this.state.shoulderPos.x;
    const armDy = hammerPos.y - this.state.shoulderPos.y;
    this.state.hammerAngle = Math.atan2(armDy, armDx);

    // Cauldron +-15 deg (0.26 rad) HingeJoint2D tilt simulation
    const targetTilt = Math.max(
      -0.26,
      Math.min(0.26, -potVel.x * 0.032 - armDx * 0.025)
    );
    const tiltForce = (targetTilt - this.state.potTilt) * 45.0 - this.state.potAngularVel * 8.5;
    this.state.potAngularVel += tiltForce * dt;
    this.state.potTilt += this.state.potAngularVel * dt;

    // Altitude relative to starting ground (-2.42m)
    const currentAlt = Math.max(0, potPos.y - PHYSICS_CONSTANTS.SPAWN_Y);
    this.state.altitude = currentAlt;
    if (currentAlt > this.state.peakAltitude) {
      this.state.peakAltitude = currentAlt;
    }

    // Track nearest reached DebugSpawner milestone
    let zoneIdx = 0;
    for (let i = 0; i < this.spawners.length; i++) {
      const sp = this.spawners[i];
      if (i === 1 && potPos.x < -12.0 && potPos.y < 8.0) {
        continue;
      }
      if (potPos.y >= sp.y - 2.0) {
        zoneIdx = i;
      }
    }
    if (zoneIdx !== this.state.currentZoneIndex) {
      const prevUnlocked = this.state.unlockedZoneIndex;
      const isNewUnlock = zoneIdx > prevUnlocked;
      if (isNewUnlock) {
        this.state.unlockedZoneIndex = zoneIdx;
      }
      this.state.currentZoneIndex = zoneIdx;
      if (!this._isResetting) {
        this.callbacks.onZoneChange({
          zoneIndex: zoneIdx,
          zone: this.spawners[zoneIdx],
          spawner: this.spawners[zoneIdx],
          isNewUnlock
        });
      }
    }
  }
}
