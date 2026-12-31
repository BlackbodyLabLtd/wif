// Smooth procedural 3D tweening system (position, rotation, scale, arc jump, dice tumble)

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class Animator {
  constructor() {
    this.tweens = [];
  }

  /**
   * Adds a generic tween running over `durationMs`.
   * `onUpdate(progress)` receives 0..1. Returns a Promise resolved on completion.
   */
  add(durationMs, onUpdate, delayMs = 0) {
    return new Promise((resolve) => {
      this.tweens.push({
        elapsed: -delayMs,
        duration: Math.max(1, durationMs),
        onUpdate,
        resolve,
      });
    });
  }

  /**
   * Smoothly animates an Object3D's position, optional scale, optional Y arc jump, and optional Euler rotation.
   */
  moveObject(obj, target, durationMs = 600, options = {}) {
    const {
      arcHeight = 0.6,
      delayMs = 0,
      easing = easeInOutCubic,
      targetRotation = null,
      targetScale = null,
    } = options;

    const startPos = obj.position.clone();
    const endX = target.x ?? startPos.x;
    const endY = target.y ?? startPos.y;
    const endZ = target.z ?? startPos.z;

    const startScale = obj.scale.x;
    const endScale = targetScale ?? target.scale ?? startScale;

    const startRot = obj.rotation.clone();

    return this.add(
      durationMs,
      (t) => {
        const e = easing(t);
        obj.position.x = startPos.x + (endX - startPos.x) * e;
        obj.position.z = startPos.z + (endZ - startPos.z) * e;
        const baseY = startPos.y + (endY - startPos.y) * e;
        obj.position.y = baseY + Math.sin(t * Math.PI) * arcHeight;

        const sc = startScale + (endScale - startScale) * e;
        obj.scale.setScalar(sc);

        if (targetRotation) {
          obj.rotation.x = startRot.x + (targetRotation[0] - startRot.x) * e;
          obj.rotation.y = startRot.y + (targetRotation[1] - startRot.y) * e;
          obj.rotation.z = startRot.z + (targetRotation[2] - startRot.z) * e;
        }
      },
      delayMs
    );
  }

  /**
   * Procedural 3D dice tumble & bounce animation that lands cleanly on `endEuler` at `targetPos`.
   */
  tumbleDie(obj, targetPos, endEuler, durationMs = 900, delayMs = 0) {
    const startPos = obj.position.clone();
    const spinX = endEuler[0] + (Math.floor(Math.random() * 2) + 2) * Math.PI * 2;
    const spinY = endEuler[1] + (Math.floor(Math.random() * 2) + 1) * Math.PI * 2;
    const spinZ = endEuler[2] + (Math.floor(Math.random() * 2) + 2) * Math.PI * 2;
    const startRot = obj.rotation.clone();
    const startScale = obj.scale.x;
    const endScale = targetPos.scale ?? 1;

    return this.add(
      durationMs,
      (t) => {
        const e = easeOutCubic(t);
        obj.position.x = startPos.x + (targetPos.x - startPos.x) * e;
        obj.position.z = startPos.z + (targetPos.z - startPos.z) * e;

        // Two-hop realistic bounce curve
        let hop = 0;
        if (t < 0.65) {
          const u = t / 0.65;
          hop = Math.sin(u * Math.PI) * 1.9;
        } else {
          const u = (t - 0.65) / 0.35;
          hop = Math.sin(u * Math.PI) * 0.45;
        }
        obj.position.y = targetPos.y + hop;

        obj.rotation.x = startRot.x + (spinX - startRot.x) * e;
        obj.rotation.y = startRot.y + (spinY - startRot.y) * e;
        obj.rotation.z = startRot.z + (spinZ - startRot.z) * e;

        const sc = startScale + (endScale - startScale) * e;
        obj.scale.setScalar(sc);

        if (t >= 1) {
          obj.rotation.set(endEuler[0], endEuler[1], endEuler[2]);
        }
      },
      delayMs
    );
  }

  /**
   * Flips a card from face-down (rotation.z = Math.PI) to face-up (rotation.z = 0) while arcing to target.
   */
  flipCardFromDeck(obj, startPos, targetPos, durationMs = 750, delayMs = 0) {
    obj.position.set(startPos.x, startPos.y, startPos.z);
    obj.rotation.set(0, 0, Math.PI);
    obj.scale.setScalar(startPos.scale ?? 0.88);
    obj.visible = true;

    const startScale = startPos.scale ?? 0.88;
    const endScale = targetPos.scale ?? 0.96;

    return this.add(
      durationMs,
      (t) => {
        const e = easeInOutCubic(t);
        obj.position.x = startPos.x + (targetPos.x - startPos.x) * e;
        obj.position.z = startPos.z + (targetPos.z - startPos.z) * e;
        obj.position.y = targetPos.y + Math.sin(t * Math.PI) * 1.4;
        obj.rotation.z = Math.PI * (1 - e);
        obj.scale.setScalar(startScale + (endScale - startScale) * e);
      },
      delayMs
    );
  }

  update(dtMs) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.elapsed += dtMs;
      if (tw.elapsed < 0) continue;
      const t = Math.min(1, tw.elapsed / tw.duration);
      tw.onUpdate(t);
      if (t >= 1) {
        this.tweens.splice(i, 1);
        tw.resolve();
      }
    }
  }

  clear() {
    for (const tw of this.tweens) {
      tw.resolve();
    }
    this.tweens = [];
  }
}

export function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
