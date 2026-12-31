export class HudOverlay {
  constructor(parentEl, callbacks) {
    this.callbacks = callbacks;

    // Top bar: Round/Turn status + Mute toggle
    this.topBar = document.createElement('div');
    this.topBar.className = 'hud-top-bar';
    this.topBar.innerHTML = `
      <div class="hud-pill" data-role="status">Round 1</div>
      <button type="button" class="hud-icon-btn" data-role="mute" aria-label="Toggle Audio">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
        </svg>
      </button>
    `;
    parentEl.appendChild(this.topBar);
    this.statusEl = this.topBar.querySelector('[data-role="status"]');
    this.muteBtn = this.topBar.querySelector('[data-role="mute"]');
    this.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute?.();
      this.setMutedIcon(muted);
    });

    // Prompt pill
    this.promptEl = document.createElement('div');
    this.promptEl.className = 'hud-prompt';
    parentEl.appendChild(this.promptEl);

    // Floating circular buttons above player's dice grid
    this.controlsEl = document.createElement('div');
    this.controlsEl.className = 'dice-controls';
    parentEl.appendChild(this.controlsEl);

    // Pass button
    this.passBtn = document.createElement('button');
    this.passBtn.type = 'button';
    this.passBtn.className = 'pass-btn hidden';
    this.passBtn.textContent = 'Pass';
    this.passBtn.addEventListener('click', () => this.callbacks.onPass?.());
    parentEl.appendChild(this.passBtn);

    // Closed-eye indicator underneath player's 9 dice (A Pitch-dark Night)
    this.closedEyeEl = document.createElement('div');
    this.closedEyeEl.className = 'closed-eye-indicator';
    this.closedEyeEl.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
        <line x1="1" y1="1" x2="23" y2="23"/>
      </svg>
      <span>Concealed</span>
    `;
    parentEl.appendChild(this.closedEyeEl);

    // Layer for placed Focus value pills on centre cards
    this.placedFocusLayer = document.createElement('div');
    this.placedFocusLayer.className = 'placed-focus-layer';
    parentEl.appendChild(this.placedFocusLayer);

    // Live score tallies for earned cards (player bottom-left, AI top-right)
    this.humanScoreEl = document.createElement('div');
    this.humanScoreEl.className = 'score-tally';
    parentEl.appendChild(this.humanScoreEl);

    this.aiScoreEl = document.createElement('div');
    this.aiScoreEl.className = 'score-tally';
    parentEl.appendChild(this.aiScoreEl);
  }

  setMutedIcon(muted) {
    this.muteBtn.innerHTML = muted
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <line x1="23" y1="9" x2="17" y2="15"></line>
          <line x1="17" y1="9" x2="23" y2="15"></line>
        </svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
        </svg>`;
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setPrompt(text, anchorYPercent = 50) {
    if (!text) {
      this.promptEl.classList.remove('visible');
      return;
    }
    this.promptEl.textContent = text;
    this.promptEl.style.top = `${anchorYPercent}%`;
    this.promptEl.classList.add('visible');
  }

  setPassVisible(visible, forced = false) {
    this.passBtn.classList.toggle('hidden', !visible);
    this.passBtn.classList.toggle('forced', forced);
    this.passBtn.textContent = forced ? 'Must Pass' : 'Pass';
  }

  setClosedEyeVisible(visible, screenPos) {
    this.closedEyeEl.classList.toggle('visible', visible);
    if (screenPos) {
      this.closedEyeEl.style.left = `${screenPos.x}px`;
      this.closedEyeEl.style.top = `${screenPos.y}px`;
    }
  }

  /**
   * Renders Focus sum pills below player's placed Focus dice and above AI's placed Focus dice.
   * items: Array<{ x: number, y: number, sum: number }>
   */
  updatePlacedFocusLabels(items) {
    this.placedFocusLayer.innerHTML = '';
    for (const item of items) {
      const pill = document.createElement('div');
      pill.className = 'placed-focus-pill';
      const sign = item.sum > 0 ? '+' : '';
      pill.textContent = `${sign}${item.sum}`;
      pill.style.left = `${item.x}px`;
      pill.style.top = `${item.y}px`;
      this.placedFocusLayer.appendChild(pill);
    }
  }

  /**
   * Updates the live earned-card score tallies:
   * - Player's tally on bottom-left of player's earned cards
   * - AI's tally on top-right of AI's earned cards
   */
  updateScoreTallies({ human, ai }) {
    const apply = (el, info) => {
      if (!info || !info.visible) {
        el.classList.remove('visible');
        return;
      }
      el.className = `score-tally visible ${info.color}`;
      el.textContent = String(info.score);
      el.style.left = `${info.x}px`;
      el.style.top = `${info.y}px`;
    };
    apply(this.humanScoreEl, human);
    apply(this.aiScoreEl, ai);
  }

  /**
   * Renders the floating controls directly above the player's 3x3 dice grid:
   * - Focus sum badge (to the left of buttons when 1+ Focus dice selected)
   * - Circular "=" button (when exactly 1 die selected)
   * - Circular Reroll button (when 1+ dice selected and reroll unused)
   * - Circular "Activate EVENT" button (when 1 or 2 Waiting dice selected)
   */
  updateDiceControls(screenPos, config) {
    this.controlsEl.style.left = `${screenPos.x}px`;
    this.controlsEl.style.top = `${screenPos.y}px`;
    this.controlsEl.innerHTML = '';

    if (!config.visible) return;

    // 1. Focus sum to the left of the circular buttons
    if (config.showFocusSum) {
      const badge = document.createElement('div');
      badge.className = 'focus-sum-badge';
      const sign = config.focusSum > 0 ? '+' : '';
      badge.textContent = `Focus ${sign}${config.focusSum}`;
      this.controlsEl.appendChild(badge);
    }

    // 2. Circular "=" button (when 1 die selected)
    if (config.showEqual) {
      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = 'circle-action-btn icon-only';
      eqBtn.title = 'Select all dice of same type';
      eqBtn.textContent = '=';
      eqBtn.addEventListener('click', () => this.callbacks.onSelectSameType?.());
      this.controlsEl.appendChild(eqBtn);
    }

    // 3. Circular Reroll button (if unused this turn)
    if (config.showReroll) {
      const rrBtn = document.createElement('button');
      rrBtn.type = 'button';
      rrBtn.className = 'circle-action-btn icon-only gold';
      rrBtn.title = 'Reroll selected dice (once per turn)';
      rrBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10"></polyline>
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
        </svg>
      `;
      rrBtn.addEventListener('click', () => this.callbacks.onReroll?.());
      this.controlsEl.appendChild(rrBtn);
    }

    // 4. Circular "Activate EVENT" button (when 1 or 2 Waiting dice selected)
    if (config.showActivateEvent) {
      const evBtn = document.createElement('button');
      evBtn.type = 'button';
      evBtn.className = 'circle-action-btn event-btn';
      evBtn.textContent = 'Activate EVENT';
      evBtn.addEventListener('click', () => this.callbacks.onOpenEventModal?.());
      this.controlsEl.appendChild(evBtn);
    }
  }
}
