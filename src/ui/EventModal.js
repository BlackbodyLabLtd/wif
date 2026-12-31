export class EventModal {
  constructor(parentEl, canvasContainer) {
    this.canvasContainer = canvasContainer;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop';
    this.el.innerHTML = `
      <div class="event-modal-box">
        <h2 class="event-modal-title">Activate Event Card</h2>
        <div class="event-modal-sub"></div>
        <div class="event-cards-row"></div>
        <button type="button" class="modal-close-btn">Cancel</button>
      </div>
    `;
    this.subEl = this.el.querySelector('.event-modal-sub');
    this.rowEl = this.el.querySelector('.event-cards-row');
    this.closeBtn = this.el.querySelector('.modal-close-btn');

    this.closeBtn.addEventListener('click', () => this.hide());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.hide();
    });

    parentEl.appendChild(this.el);
  }

  show(earnedEvents, selectedWaitingCount, onSelectEvent) {
    this.rowEl.innerHTML = '';
    if (earnedEvents.length === 0) {
      this.subEl.textContent = 'You have not earned any Event Cards yet.';
    } else {
      this.subEl.textContent = `Selected Waiting dice: ${selectedWaitingCount}. Tap an Event Card to activate.`;
    }

    for (const card of earnedEvents) {
      const canAfford = selectedWaitingCount >= card.cost;
      const item = document.createElement('div');
      item.className = `event-card-item ${canAfford ? '' : 'disabled'}`;
      item.innerHTML = `
        <img src="${card.image}" alt="${card.nameEn}" />
        ${
          canAfford
            ? ''
            : `<div class="event-forbidden-overlay">
                <svg width="52" height="52" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r="24" fill="rgba(30,33,32,0.75)" stroke="#c94a3d" stroke-width="6"/>
                  <line x1="16" y1="16" x2="48" y2="48" stroke="#c94a3d" stroke-width="6" stroke-linecap="round"/>
                </svg>
              </div>`
        }
      `;
      if (canAfford) {
        item.addEventListener('click', () => {
          this.hide();
          onSelectEvent(card);
        });
      }
      this.rowEl.appendChild(item);
    }

    this.canvasContainer.classList.add('blurred');
    this.el.classList.add('visible');
  }

  hide() {
    this.el.classList.remove('visible');
    this.canvasContainer.classList.remove('blurred');
  }
}
