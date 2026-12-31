import * as THREE from 'three';

const LONG_PRESS_MS = 430;
const MOVE_CANCEL_PX = 14;

/**
 * Handles touch & mouse raycasting on the 3D canvas:
 * - Short tap -> onTap(hitData)
 * - Long press (~430ms) on any card -> onLongPressCard(cardId)
 */
export class InputHandler {
  constructor(domElement, camera, getInteractiveObjects, callbacks) {
    this.domElement = domElement;
    this.camera = camera;
    this.getInteractiveObjects = getInteractiveObjects;
    this.callbacks = callbacks;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._downPos = null;
    this._downHit = null;
    this._longPressTimer = null;
    this._longPressFired = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.domElement.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.domElement.addEventListener('pointermove', (e) => this._onPointerMove(e));
    this.domElement.addEventListener('pointerup', (e) => this._onPointerUp(e));
    this.domElement.addEventListener('pointercancel', () => this._cancelPress());
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _raycast(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const objects = this.getInteractiveObjects();
    const hits = this.raycaster.intersectObjects(objects, true);

    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData && obj.userData.kind) {
          return obj.userData;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  _onPointerDown(e) {
    this._cancelPress();
    this._downPos = { x: e.clientX, y: e.clientY };
    this._downHit = this._raycast(e.clientX, e.clientY);
    this._longPressFired = false;

    if (this._downHit && this._downHit.kind === 'card') {
      const cardId = this._downHit.cardId;
      this._longPressTimer = setTimeout(() => {
        this._longPressFired = true;
        this.callbacks.onLongPressCard?.(cardId);
      }, LONG_PRESS_MS);
    }
  }

  _onPointerMove(e) {
    if (!this._downPos) return;
    const dx = e.clientX - this._downPos.x;
    const dy = e.clientY - this._downPos.y;
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
      this._cancelPress();
    }
  }

  _onPointerUp(e) {
    const wasLongPress = this._longPressFired;
    const hit = this._downHit || this._raycast(e.clientX, e.clientY);
    this._cancelPress();

    if (wasLongPress) return;
    if (hit) {
      this.callbacks.onTap?.(hit);
    } else {
      this.callbacks.onTapEmpty?.();
    }
  }

  _cancelPress() {
    if (this._longPressTimer) {
      clearTimeout(this._longPressTimer);
      this._longPressTimer = null;
    }
    this._downPos = null;
    this._downHit = null;
  }
}
