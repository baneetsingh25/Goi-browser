/**
 * @file HammerController.js
 * Manages mouse and pointer input for controlling the hammer relative to the player's shoulder.
 * Supports two seamless input modes:
 *   1. World-Relative Cursor Mode (default): Projects the mouse cursor onto the Z=0 gameplay plane
 *      and computes the vector from the player's shoulder to the cursor, scaled by sensitivity.
 *   2. Pointer Lock Mode (optional, toggleable via Settings or double-click): Tracks raw relative
 *      mouse deltas (movementX/Y) so the player never hits screen edges during frantic climbs.
 */

import * as THREE from 'three';
import { PHYSICS_CONSTANTS } from '../physics/PhysicsWorld.js';

export class HammerController {
  constructor(domElement, camera) {
    this.domElement = domElement;
    this.camera = camera;

    this.enabled = false;
    this.sensitivity = 1.0;
    this.usePointerLock = false;
    this.isPointerLocked = false;

    // Normalized device coordinates of cursor (-1 to +1)
    this.mouseNDC = new THREE.Vector2(0.25, 0.15);
    this.hasMouseMoved = false;

    // Virtual offset used in Pointer Lock mode (or smoothed world offset)
    this.virtualOffset = { x: 1.4, y: 0.6 };
    this.smoothedOffset = { x: 1.4, y: 0.6 };

    // Raycaster & Z=0 plane for World-Relative Cursor Mode
    this._raycaster = new THREE.Raycaster();
    this._planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._worldHit = new THREE.Vector3();

    this._bindEvents();
  }

  _bindEvents() {
    this._onMouseMove = (e) => {
      if (!this.enabled) return;

      if (this.isPointerLocked) {
        // Convert pixel delta to world meters (~0.0085m per pixel at 1.0 sensitivity)
        const scale = 0.0085 * this.sensitivity;
        this.virtualOffset.x += e.movementX * scale;
        this.virtualOffset.y -= e.movementY * scale;

        // Soft-clamp virtual offset slightly beyond MAX_REACH so the player doesn't have to
        // unwind a mile of dead-zone when reversing direction
        const dist = Math.hypot(this.virtualOffset.x, this.virtualOffset.y);
        const maxVirtual = PHYSICS_CONSTANTS.MAX_REACH * 1.08;
        if (dist > maxVirtual) {
          const s = maxVirtual / dist;
          this.virtualOffset.x *= s;
          this.virtualOffset.y *= s;
        } else if (dist < PHYSICS_CONSTANTS.MIN_REACH * 0.85 && dist > 1e-4) {
          const s = (PHYSICS_CONSTANTS.MIN_REACH * 0.85) / dist;
          this.virtualOffset.x *= s;
          this.virtualOffset.y *= s;
        }
      } else {
        const rect = this.domElement.getBoundingClientRect();
        this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.hasMouseMoved = true;
      }
    };

    this._onTouchMove = (e) => {
      if (!this.enabled || e.touches.length === 0) return;
      const touch = e.touches[0];
      const rect = this.domElement.getBoundingClientRect();
      this.mouseNDC.x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNDC.y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;
      this.hasMouseMoved = true;
    };

    this._onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === this.domElement;
    };

    this._onCanvasClick = () => {
      if (this.enabled && this.usePointerLock && !this.isPointerLocked) {
        this.requestPointerLock();
      }
    };

    window.addEventListener('mousemove', this._onMouseMove, { passive: true });
    window.addEventListener('touchmove', this._onTouchMove, { passive: true });
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    this.domElement.addEventListener('mousedown', this._onCanvasClick);
  }

  requestPointerLock() {
    if (this.domElement.requestPointerLock) {
      this.domElement.requestPointerLock();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.domElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  setSensitivity(value) {
    this.sensitivity = Math.max(0.3, Math.min(2.5, Number(value) || 1.0));
  }

  setPointerLockMode(enabled) {
    this.usePointerLock = Boolean(enabled);
    if (!this.usePointerLock) {
      this.exitPointerLock();
    }
  }

  reset(dx = 1.4, dy = 0.6) {
    this.virtualOffset.x = dx;
    this.virtualOffset.y = dy;
    this.smoothedOffset.x = dx;
    this.smoothedOffset.y = dy;
  }

  /**
   * Computes the target hammer offset relative to the player's current shoulder position.
   * @param {{x: number, y: number}} shoulderPos
   * @param {number} dt
   * @returns {{x: number, y: number}}
   */
  update(shoulderPos, dt) {
    if (!this.enabled) {
      return this.smoothedOffset;
    }

    if (!this.isPointerLocked && this.hasMouseMoved) {
      // Unproject mouse NDC onto the Z=0 gameplay plane
      this._raycaster.setFromCamera(this.mouseNDC, this.camera);
      const hit = this._raycaster.ray.intersectPlane(this._planeZ0, this._worldHit);
      if (hit) {
        const rawDx = (this._worldHit.x - shoulderPos.x) * this.sensitivity;
        const rawDy = (this._worldHit.y - shoulderPos.y) * this.sensitivity;
        this.virtualOffset.x = rawDx;
        this.virtualOffset.y = rawDy;
      }
    }

    // Clamp to physical arm reach limits [MIN_REACH, MAX_REACH]
    let tx = this.virtualOffset.x;
    let ty = this.virtualOffset.y;
    const dist = Math.hypot(tx, ty);

    if (dist < PHYSICS_CONSTANTS.MIN_REACH) {
      if (dist > 1e-5) {
        const s = PHYSICS_CONSTANTS.MIN_REACH / dist;
        tx *= s;
        ty *= s;
      } else {
        tx = PHYSICS_CONSTANTS.MIN_REACH;
        ty = 0;
      }
    } else if (dist > PHYSICS_CONSTANTS.MAX_REACH) {
      const s = PHYSICS_CONSTANTS.MAX_REACH / dist;
      tx *= s;
      ty *= s;
    }

    // High-frequency responsive interpolation (~45Hz cutoff) for silky-smooth control
    const alpha = Math.min(1.0, dt * 48.0);
    this.smoothedOffset.x += (tx - this.smoothedOffset.x) * alpha;
    this.smoothedOffset.y += (ty - this.smoothedOffset.y) * alpha;

    return this.smoothedOffset;
  }
}
