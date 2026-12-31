export class MenuScreen {
  constructor(parentEl, onPlay) {
    this.selectedColor = 'green';
    this.startFirst = true;
    this.onPlay = onPlay;

    this.el = document.createElement('div');
    this.el.className = 'menu-screen';
    this.el.innerHTML = `
      <div class="menu-card">
        <div class="menu-badge">The Forest Edition</div>
        <h1 class="menu-title">Wildlife In Focus</h1>
        <div class="menu-subtitle">野攝瞬間 • 2-Player Dice Bidding</div>

        <div class="menu-section-label">Choose Your Dice Colour</div>
        <div class="menu-toggle-row">
          <button type="button" class="choice-btn selected-green" data-color="green">
            <span class="color-dot green"></span> Green
          </button>
          <button type="button" class="choice-btn" data-color="yellow">
            <span class="color-dot gold"></span> Yellow
          </button>
        </div>

        <div class="menu-section-label">Turn Order (Round 1)</div>
        <div class="menu-toggle-row">
          <button type="button" class="choice-btn selected-order" data-order="first">
            Start First
          </button>
          <button type="button" class="choice-btn" data-order="second">
            Start Second
          </button>
        </div>

        <button type="button" class="play-btn" data-action="play">Play</button>
        <div class="menu-hint">Long-press any card during gameplay to preview it enlarged.</div>
      </div>
    `;

    parentEl.appendChild(this.el);
    this._bind();
  }

  _bind() {
    const colorBtns = this.el.querySelectorAll('[data-color]');
    colorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedColor = btn.dataset.color;
        colorBtns.forEach((b) => b.classList.remove('selected-green', 'selected-gold'));
        btn.classList.add(this.selectedColor === 'green' ? 'selected-green' : 'selected-gold');
      });
    });

    const orderBtns = this.el.querySelectorAll('[data-order]');
    orderBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.startFirst = btn.dataset.order === 'first';
        orderBtns.forEach((b) => b.classList.remove('selected-order'));
        btn.classList.add('selected-order');
      });
    });

    this.el.querySelector('[data-action="play"]').addEventListener('click', () => {
      this.onPlay({
        humanColor: this.selectedColor,
        startFirst: this.startFirst,
      });
    });
  }

  show() {
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }
}
