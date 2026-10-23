/**
 * @file CameraController.js
 * Smooth critically-damped tracking camera for Getting Over It — Browser Edition.
 * Features:
 *   - Smooth vertical & horizontal player tracking
 *   - Subtle upward bias so upcoming climbing obstacles above the player are clearly visible
 *   - Velocity & hammer-extension lookahead without high-frequency mouse jitter
 *   - Mouse-wheel and settings-driven zoom (camera distance)
 *   - Screen-shake impulse on heavy landings or falls
 */

import * as THREE from 'three';

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.baseDistance = 11.2;
    this.targetDistance = 11.2;
    this.minDistance = 8.5;
    this.maxDistance = 18.0;

    this.lookaheadStrength = 0.85;

    // Current smoothed camera focal point in world space
    this.currentFocus = new THREE.Vector3(0, 2.0, 0);
    this.currentVelocity = new THREE.Vector3(0, 0, 0);

    // Subtle screen shake state for heavy cauldron impacts
    this.shakeIntensity = 0;
    this.shakeTimer = 0;

    this._bindWheelZoom();
  }

  _bindWheelZoom() {
    if (!this.domElement) return;
    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetDistance = Math.max(
          this.minDistance,
          Math.min(this.maxDistance, this.targetDistance + e.deltaY * 0.008)
        );
      },
      { passive: false }
    );
  }

  setZoomDistance(dist) {
    this.targetDistance = Math.max(this.minDistance, Math.min(this.maxDistance, Number(dist) || 11.2));
  }

  setLookaheadStrength(val) {
    this.lookaheadStrength = Math.max(0, Math.min(2.0, Number(val) ?? 0.85));
  }

  triggerImpactShake(intensity = 0.25) {
    this.shakeIntensity = Math.min(0.65, Math.max(this.shakeIntensity, intensity));
    this.shakeTimer = 0.22;
  }

  snapTo(x, y) {
    this.currentFocus.set(x, y + 0.72, 0);
    this.currentVelocity.set(0, 0, 0);
    this.camera.position.set(x, y + 0.85, this.targetDistance);
    this.camera.lookAt(this.currentFocus);
  }

  /**
   * Updates camera position and orientation smoothly each frame.
   * @param {object} physicsState - Live state from PhysicsWorld
   * @param {number} dt - Frame delta time in seconds
   */
  update(physicsState, dt) {
    const clampedDt = Math.min(dt, 0.05);

    const { potPos, potVel, hammerPos, shoulderPos } = physicsState;

    // Hammer reach vector (heavily low-pass filtered via small weight so rapid mouse wiggles don't shake camera)
    const armDx = hammerPos.x - shoulderPos.x;
    const armDy = hammerPos.y - shoulderPos.y;

    // Velocity lookahead (clamped so big falls frame the drop cleanly)
    const velLookX = Math.max(-2.2, Math.min(2.2, potVel.x * 0.18)) * this.lookaheadStrength;
    const velLookY = Math.max(-2.6, Math.min(2.2, potVel.y * 0.16)) * this.lookaheadStrength;

    const armLookX = armDx * 0.16 * this.lookaheadStrength;
    const armLookY = armDy * 0.14 * this.lookaheadStrength;

    // Bias vertical framing slightly above the cauldron (+0.72m) so climbing ledges above are visible
    const desiredX = potPos.x + velLookX + armLookX;
    const desiredY = Math.max(-4.5, potPos.y + 0.72 + velLookY + armLookY);

    // Smooth exponential damping (faster tracking when falling rapidly so player never leaves screen)
    const isFallingFast = potVel.y < -8.0;
    const smoothSpeedX = 6.5;
    const smoothSpeedY = isFallingFast ? 11.0 : 6.0;

    this.currentFocus.x += (desiredX - this.currentFocus.x) * Math.min(1.0, clampedDt * smoothSpeedX);
    this.currentFocus.y += (desiredY - this.currentFocus.y) * Math.min(1.0, clampedDt * smoothSpeedY);

    // Smooth zoom distance
    this.baseDistance += (this.targetDistance - this.baseDistance) * Math.min(1.0, clampedDt * 7.0);

    // Optional impact shake decay
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer -= clampedDt;
      const decay = Math.max(0, this.shakeTimer / 0.22);
      const mag = this.shakeIntensity * decay;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
    }

    // Position camera looking cleanly onto the 2D/3D climbing plane
    this.camera.position.set(
      this.currentFocus.x + shakeX,
      this.currentFocus.y + 0.22 + shakeY,
      this.baseDistance
    );

    this.camera.lookAt(
      this.currentFocus.x + shakeX * 0.5,
      this.currentFocus.y + shakeY * 0.5,
      0
    );
  }
}
