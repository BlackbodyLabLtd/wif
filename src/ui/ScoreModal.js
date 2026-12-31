import { calculatePlayerScore } from '../game/rules.js';

export class ScoreModal {
  constructor(parentEl, canvasContainer, callbacks) {
    this.canvasContainer = canvasContainer;
    this.callbacks = callbacks;

    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop';
    this.el.innerHTML = `<div class="score-modal-box"></div>`;
    this.boxEl = this.el.querySelector('.score-modal-box');

    parentEl.appendChild(this.el);
  }

  show(state) {
    const hScore = calculatePlayerScore(
      state.players.human.earnedCards,
      state.players.human.heldCubes
    );
    const aScore = calculatePlayerScore(
      state.players.ai.earnedCards,
      state.players.ai.heldCubes
    );

    let headline = "It's a Tie!";
    if (hScore.total > aScore.total) headline = 'You Win!';
    else if (aScore.total > hScore.total) headline = 'Computer Wins!';

    const renderCol = (title, score, isWinner) => `
      <div class="score-col ${isWinner ? 'winner' : ''}">
        <div class="score-col-header">
          <span>${title}</span>
          <span>${score.cardCount} cards</span>
        </div>
        <div class="score-line"><span>Wildlife Cards</span><strong>${score.wildlifePoints}</strong></div>
        <div class="score-line"><span>Event Cards</span><strong>${score.eventPoints}</strong></div>
        <div class="score-line"><span>Album Exhibition</span><strong>+${score.albumPoints}</strong></div>
        ${score.albums
          .map(
            (a) =>
              `<div class="score-line" style="font-size:10px;opacity:0.8"><span>• ${a.label} (×${a.count})</span><span>+${a.points}</span></div>`
          )
          .join('')}
        <div class="score-line"><span>Advantage Cubes</span><strong>+${score.cubePoints}</strong></div>
        <div class="score-total-line"><span>Total</span><span>${score.total}</span></div>
      </div>
    `;

    this.boxEl.innerHTML = `
      <h2 class="score-winner-title">${headline}</h2>
      <p class="score-subtitle">Final Photography Exhibition Scoring (Round ${state.round})</p>
      <div class="score-grid">
        ${renderCol('You', hScore, hScore.total >= aScore.total)}
        ${renderCol('Computer', aScore, aScore.total >= hScore.total)}
      </div>
      <div class="score-actions">
        <button type="button" class="play-btn" style="margin:0;padding:12px;font-size:15px" data-action="again">Play Again</button>
        <button type="button" class="modal-close-btn" style="margin:0;padding:12px;font-size:15px;border-radius:16px" data-action="menu">Main Menu</button>
      </div>
    `;

    this.boxEl.querySelector('[data-action="again"]').addEventListener('click', () => {
      this.hide();
      this.callbacks.onPlayAgain?.();
    });
    this.boxEl.querySelector('[data-action="menu"]').addEventListener('click', () => {
      this.hide();
      this.callbacks.onMenu?.();
    });

    this.canvasContainer.classList.add('blurred');
    this.el.classList.add('visible');
  }

  hide() {
    this.el.classList.remove('visible');
    this.canvasContainer.classList.remove('blurred');
  }
}
