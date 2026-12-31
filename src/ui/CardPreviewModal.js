export class CardPreviewModal {
  constructor(parentEl, canvasContainer) {
    this.canvasContainer = canvasContainer;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop';
    this.el.innerHTML = `
      <div class="preview-card-box">
        <img alt="Card Preview" />
        <div class="preview-meta"></div>
        <div class="preview-sub"></div>
      </div>
    `;
    this.imgEl = this.el.querySelector('img');
    this.metaEl = this.el.querySelector('.preview-meta');
    this.subEl = this.el.querySelector('.preview-sub');

    this.el.addEventListener('click', () => this.hide());
    parentEl.appendChild(this.el);
  }

  show(cardData) {
    if (!cardData) return;
    this.imgEl.src = cardData.image;
    if (cardData.kind === 'wildlife') {
      this.metaEl.textContent = `${cardData.nameEn} (${cardData.nameZh}) • ${cardData.score} pts`;
      this.subEl.textContent = `${cardData.rarity} • ${cardData.chronotype} • ${cardData.diet} — Tap anywhere to close`;
    } else {
      this.metaEl.textContent = `${cardData.nameEn} (${cardData.nameZh}) • Cost ×${cardData.cost}`;
      this.subEl.textContent = `${cardData.descEn} — Tap anywhere to close`;
    }
    this.canvasContainer.classList.add('blurred');
    this.el.classList.add('visible');
  }

  hide() {
    this.el.classList.remove('visible');
    this.canvasContainer.classList.remove('blurred');
  }
}
