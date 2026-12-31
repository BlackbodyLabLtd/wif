const COUNTDOWN_MS = 1500;
const RING_RADIUS = 40;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Top-left circular "Next Turn" button with a 1.5s clockwise filling progress ring:
 * - If not pressed within 1.5s -> triggers automatically.
 * - If pressed during countdown -> stops & cancels the countdown so player can inspect freely.
 * - If pressed again after cancelling -> starts next turn immediately.
 */
export class NextTurnButton {
  constructor(parentEl) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'next-turn-wrap';
    this.wrap.innerHTML = `
      <button type="button" class="next-turn-btn">
        <svg class="next-turn-ring" viewBox="0 0 90 90">
          <circle class="next-turn-ring-bg" cx="45" cy="45" r="${RING_RADIUS}"></circle>
          <circle
            class="next-turn-ring-fg"
            cx="45"
            cy="45"
            r="${RING_RADIUS}"
            stroke-dasharray="${RING_CIRCUMFERENCE}"
            stroke-dashoffset="${RING_CIRCUMFERENCE}"
          ></circle>
        </svg>
        <span class="next-turn-label">Next<br/>Turn</span>
        <span class="next-turn-sub">Tap to pause</span>
      </button>
    `;
    this.btn = this.wrap.querySelector('.next-turn-btn');
    this.ringFg = this.wrap.querySelector('.next-turn-ring-fg');
    this.subEl = this.wrap.querySelector('.next-turn-sub');

    this._rafId = null;
    this._countdownActive = false;
    this._onTrigger = null;

    this.btn.addEventListener('click', () => this._handleClick());
    parentEl.appendChild(this.wrap);
  }

  show(onTrigger) {
    this.hide();
    this._onTrigger = onTrigger;
    this._countdownActive = true;
    this.btn.classList.remove('paused');
    this.subEl.textContent = 'Tap to pause';
    this.ringFg.style.opacity = '1';
    this.ringFg.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    this.wrap.classList.add('visible');

    const startTime = performance.now();
    const tick = (now) => {
      if (!this._countdownActive) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / COUNTDOWN_MS);
      // Fill clockwise from 0 -> 100%
      this.ringFg.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
      if (progress >= 1) {
        const cb = this._onTrigger;
        this.hide();
        cb?.();
        return;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _handleClick() {
    if (this._countdownActive) {
      // First tap: stop & cancel the 1.5s countdown
      this._countdownActive = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this.btn.classList.add('paused');
      this.ringFg.style.opacity = '0';
      this.subEl.textContent = 'Tap to go';
    } else {
      // Second tap: begin next turn immediately
      const cb = this._onTrigger;
      this.hide();
      cb?.();
    }
  }

  hide() {
    this._countdownActive = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._onTrigger = null;
    this.wrap.classList.remove('visible');
  }
}
