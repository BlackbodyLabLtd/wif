export class PhaseBanner {
  constructor(parentEl, canvasContainer) {
    this.canvasContainer = canvasContainer;
    this.el = document.createElement('div');
    this.el.className = 'phase-banner';
    this.el.innerHTML = `
      <div class="phase-banner-box">
        <div class="phase-banner-round"></div>
        <div class="phase-banner-title"></div>
      </div>
    `;
    this.roundEl = this.el.querySelector('.phase-banner-round');
    this.titleEl = this.el.querySelector('.phase-banner-title');
    parentEl.appendChild(this.el);
  }

  /**
   * Shows "Round N" on a line above `title` over blurred gameplay background,
   * auto-dismissing after `durationMs` (default 2000ms).
   */
  show(roundNumber, title, durationMs = 2000) {
    this.roundEl.textContent = `Round ${roundNumber}`;
    this.titleEl.textContent = title;
    this.canvasContainer.classList.add('blurred');
    this.el.classList.add('visible');

    return new Promise((resolve) => {
      setTimeout(() => {
        this.el.classList.remove('visible');
        this.canvasContainer.classList.remove('blurred');
        setTimeout(resolve, 260);
      }, durationMs);
    });
  }
}
