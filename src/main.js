import { ALL_CARDS, CARD_BY_ID } from './data/cards.js';
import { DIE_TYPES, PHASES, TOTAL_ADVANTAGE_CUBES } from './game/types.js';
import {
  analyzeSelection,
  canPlaceTypeOnSlot,
  computeFocusSum,
  evaluateCentreSlot,
  getDieType,
  getSlotDieType,
  hasAnyLegalPlacement,
} from './game/rules.js';
import { GameState } from './game/state.js';
import { decideAiEvent, decideAiPlacement, decideAiReroll } from './game/ai.js';

import { SceneManager } from './scene/SceneManager.js';
import { Animator, waitMs } from './scene/Animator.js';
import { DieMesh, FACE_TOP_EULER } from './scene/DieMesh.js';
import { CardMesh, preloadAllCardTextures } from './scene/CardMesh.js';
import { CubeMesh } from './scene/CubeMesh.js';
import { InputHandler } from './scene/InputHandler.js';
import {
  getCentreCardTransform,
  getDeckPosition,
  getDiscardPosition,
  getEarnedCardTransform,
  getHeldCubePosition,
  getIdleDiePosition,
  getPlacedCubePosition,
  getPlacedDiePosition,
  getPlacedFocusLabelPosition,
  getPoolCubePosition,
  getScoreTallyAnchor,
  HUD_ANCHORS,
} from './scene/Layout.js';

import { MenuScreen } from './ui/MenuScreen.js';
import { PhaseBanner } from './ui/PhaseBanner.js';
import { HudOverlay } from './ui/HudOverlay.js';
import { EventModal } from './ui/EventModal.js';
import { CardPreviewModal } from './ui/CardPreviewModal.js';
import { NextTurnButton } from './ui/NextTurnButton.js';
import { ScoreModal } from './ui/ScoreModal.js';
import { SoundManager } from './audio/SoundManager.js';
import { runRulesTests } from './game/rules.test.js';

class WildlifeInFocusApp {
  constructor() {
    this.canvasContainer = document.getElementById('canvas-container');
    this.uiLayer = document.getElementById('ui-layer');

    this.state = new GameState();
    this.sceneMgr = new SceneManager(this.canvasContainer);
    this.animator = new Animator();
    this.sound = new SoundManager();

    this.dieMeshes = new Map(); // dieId -> DieMesh
    this.cardMeshes = new Map(); // cardId -> CardMesh
    this.cubeMeshes = []; // 4 CubeMesh instances

    this.busy = false;
    this.lastFrameTime = performance.now();

    this._initUI();
    this._initInput();
    preloadAllCardTextures();

    window.addEventListener('resize', () => {
      this.sceneMgr.resize();
      this._refreshHudPositions();
    });

    // Expose rules test runner for automated verification
    window.__runRulesTests = runRulesTests;
    window.__wifApp = this;

    this._startLoop();
  }

  _initUI() {
    this.menuScreen = new MenuScreen(this.uiLayer, ({ humanColor, startFirst }) => {
      this.sound.unlock();
      this.sound.playTap(580);
      this.startMatch(humanColor, startFirst);
    });

    this.phaseBanner = new PhaseBanner(this.uiLayer, this.canvasContainer);

    this.hud = new HudOverlay(this.uiLayer, {
      onToggleMute: () => {
        this.sound.unlock();
        return this.sound.toggleMute();
      },
      onSelectSameType: () => this._handleSelectSameType(),
      onReroll: () => this._handleHumanReroll(),
      onOpenEventModal: () => this._handleOpenEventModal(),
      onPass: () => this._handleHumanPass(),
    });

    this.eventModal = new EventModal(this.uiLayer, this.canvasContainer);
    this.cardPreviewModal = new CardPreviewModal(this.uiLayer, this.canvasContainer);
    this.nextTurnBtn = new NextTurnButton(this.uiLayer);
    this.scoreModal = new ScoreModal(this.uiLayer, this.canvasContainer, {
      onPlayAgain: () => {
        this.sound.playTap(560);
        this.startMatch(this.state.humanColor, this.state.firstPlayer === 'human');
      },
      onMenu: () => {
        this.sound.playTap(440);
        this.state.phase = PHASES.MENU;
        this.menuScreen.show();
      },
    });
  }

  _initInput() {
    this.input = new InputHandler(
      this.sceneMgr.renderer.domElement,
      this.sceneMgr.camera,
      () => this._getInteractiveMeshes(),
      {
        onTap: (hit) => this._handleSceneTap(hit),
        onTapEmpty: () => {
          if (this.busy || this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') return;
          if (this.state.selectedDieIds.size > 0) {
            this.state.selectedDieIds.clear();
            this._syncSelectionVisuals();
          }
        },
        onLongPressCard: (cardId) => {
          if (this.state.phase === PHASES.MENU) return;
          // Only preview face-up cards (centre cards or earned cards)
          const isCentre = this.state.centreSlots.some((s) => s.card.id === cardId);
          const isEarned =
            this.state.players.human.earnedCards.some((c) => c.id === cardId) ||
            this.state.players.ai.earnedCards.some((c) => c.id === cardId);
          if (!isCentre && !isEarned) return;
          this.sound.playTap(660);
          this.cardPreviewModal.show(CARD_BY_ID.get(cardId));
        },
      }
    );
  }

  _getInteractiveMeshes() {
    const list = [];
    for (const dm of this.dieMeshes.values()) list.push(dm.group);
    for (const cm of this.cardMeshes.values()) {
      if (cm.group.visible) list.push(cm.group);
    }
    for (const cube of this.cubeMeshes) list.push(cube.group);
    return list;
  }

  _clearBoardMeshes() {
    this.animator.clear();
    for (const dm of this.dieMeshes.values()) this.sceneMgr.scene.remove(dm.group);
    for (const cm of this.cardMeshes.values()) this.sceneMgr.scene.remove(cm.group);
    for (const cube of this.cubeMeshes) this.sceneMgr.scene.remove(cube.group);
    this.dieMeshes.clear();
    this.cardMeshes.clear();
    this.cubeMeshes = [];
  }

  _buildBoardMeshes() {
    this._clearBoardMeshes();

    // 18 Dice (9 human + 9 ai)
    for (const pid of ['human', 'ai']) {
      for (const die of this.state.players[pid].dice) {
        const dm = new DieMesh(die);
        this.sceneMgr.scene.add(dm.group);
        this.dieMeshes.set(die.id, dm);
      }
    }

    // 15 Cards (all start stacked face-down on the deck)
    const deckCards = [...this.state.deck, ...this.state.centreSlots.map((s) => s.card)];
    deckCards.forEach((card, idx) => {
      const cm = new CardMesh(card);
      const pos = getDeckPosition(idx);
      cm.group.position.set(pos.x, pos.y, pos.z);
      cm.group.rotation.set(0, 0, Math.PI); // face-down
      cm.group.scale.setScalar(pos.scale);
      this.sceneMgr.scene.add(cm.group);
      this.cardMeshes.set(card.id, cm);
    });

    // 4 Matte-Black Advantage Cubes (half-edge of a die) — hidden while in centre pool
    for (let i = 0; i < TOTAL_ADVANTAGE_CUBES; i++) {
      const cube = new CubeMesh(i);
      const pos = getPoolCubePosition(i);
      cube.group.position.set(pos.x, pos.y, pos.z);
      cube.group.visible = false;
      this.sceneMgr.scene.add(cube.group);
      this.cubeMeshes.push(cube);
    }
  }

  async startMatch(humanColor, startFirst) {
    this.busy = true;
    this.menuScreen.hide();
    this.nextTurnBtn.hide();
    this.hud.setPrompt('');
    this.hud.setPassVisible(false);
    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });

    this.state.startNewGame(humanColor, startFirst);
    this._buildBoardMeshes();
    this._refreshBoardOverlays();

    // Position all dice initially slightly above their grids before rolling
    for (const pid of ['human', 'ai']) {
      const sorted = this.state.getIdleDice(pid);
      sorted.forEach((die, idx) => {
        const pos = getIdleDiePosition(pid, idx, sorted.length);
        const dm = this.dieMeshes.get(die.id);
        dm.group.position.set(pos.x, pos.y + 1.8, pos.z);
      });
    }

    this.hud.setStatus(`Round ${this.state.round} • Setup`);

    // 1.5s Game Setup animation: dice rerolling + 3 cards flipping from deck
    this.sound.playDiceRoll();
    const anims = [];

    for (const pid of ['human', 'ai']) {
      const sorted = this.state.getIdleDice(pid);
      sorted.forEach((die, idx) => {
        const dm = this.dieMeshes.get(die.id);
        const target = getIdleDiePosition(pid, idx, sorted.length);
        anims.push(
          this.animator.tumbleDie(dm.group, target, FACE_TOP_EULER[die.face], 1050, idx * 45)
        );
      });
    }

    const deckTopPos = getDeckPosition(this.state.deck.length);
    this.state.centreSlots.forEach((slot, i) => {
      const cm = this.cardMeshes.get(slot.card.id);
      const target = getCentreCardTransform(i, this.state.centreSlots.length);
      anims.push(
        (async () => {
          await waitMs(220 + i * 260);
          this.sound.playCardFlip();
          await this.animator.flipCardFromDeck(cm.group, deckTopPos, target, 720, 0);
        })()
      );
    });

    await Promise.all(anims);
    await waitMs(220);

    await this._beginTrackingPhase();
  }

  async _beginTrackingPhase() {
    this.state.phase = PHASES.TRACKING_BANNER;
    this.hud.setStatus(`Round ${this.state.round} • Tracking`);
    this.hud.setPrompt('');
    this.hud.setPassVisible(false);
    this._syncSelectionVisuals();

    this.sound.playChime(true);
    await this.phaseBanner.show(this.state.round, 'The Tracking Phase Begins', 2000);

    this.state.phase = PHASES.TRACKING;
    this.busy = false;
    this._onTurnStart();
  }

  async _onTurnStart() {
    if (this.state.bothPlayersPassed()) {
      await this._beginPhotographyPhase();
      return;
    }

    if (this.state.activePlayer === 'human') {
      if (this.state.players.human.passed) {
        this.state.advanceTurn();
        this._onTurnStart();
        return;
      }
      // Auto-pass when player has no active idle dice left
      const activeHumanDice = this.state.getIdleDice('human').filter((d) => !d.usedForEvent);
      if (activeHumanDice.length === 0) {
        this.busy = true;
        this.state.passTurn('human');
        this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
        this.hud.setPassVisible(false);
        this.hud.setPrompt('No dice left — Auto Pass', 35.5);
        await waitMs(650);
        this.hud.setPrompt('');
        this.state.advanceTurn();
        this._onTurnStart();
        return;
      }
      this.busy = false;
      this.hud.setStatus(`Round ${this.state.round} • Your Turn`);
      this._syncSelectionVisuals();
    } else {
      if (this.state.players.ai.passed) {
        this.state.advanceTurn();
        this._onTurnStart();
        return;
      }
      // Auto-pass when AI has no active idle dice left
      const activeAiDice = this.state.getIdleDice('ai').filter((d) => !d.usedForEvent);
      if (activeAiDice.length === 0) {
        this.busy = true;
        this.state.passTurn('ai');
        this.hud.setPrompt('Computer has no dice left — Auto Pass', 35.5);
        await waitMs(650);
        this.hud.setPrompt('');
        this.state.advanceTurn();
        this._onTurnStart();
        return;
      }
      await this._runAiTurn();
    }
  }

  _handleSceneTap(hit) {
    if (this.busy) return;
    if (this.state.activePlayer !== 'human') return;

    // Camouflage target selection mode
    if (this.state.phase === PHASES.CAMOUFLAGE_SELECT) {
      if (hit.kind === 'card') {
        const slotIndex = this.state.centreSlots.findIndex((s) => s.card.id === hit.cardId);
        if (slotIndex !== -1 && this.state.centreSlots[slotIndex].humanDice.length > 0) {
          this._completeHumanCamouflage(slotIndex);
        }
      }
      return;
    }

    if (this.state.phase !== PHASES.TRACKING) return;

    if (hit.kind === 'die' && hit.owner === 'human') {
      const die = this.state.players.human.dice.find((d) => d.id === hit.dieId);
      if (!die || die.location !== 'idle' || die.usedForEvent) return;

      this.sound.playTap(540);
      if (this.state.selectedDieIds.has(die.id)) {
        this.state.selectedDieIds.delete(die.id);
      } else {
        this.state.selectedDieIds.add(die.id);
      }
      this._syncSelectionVisuals();
      return;
    }

    if (hit.kind === 'cube') {
      // Check if this cube is currently one of the human's held Advantage Cubes
      const heldIndices = this._getCubeOwnership().humanHeld;
      const idxInHeld = heldIndices.indexOf(hit.cubeIndex);
      if (idxInHeld !== -1) {
        this.sound.playTap(620);
        // Toggle: if clicking a selected cube or cycling 0 -> 1 -> 2 -> 0
        if (idxInHeld < this.state.selectedCubeCount) {
          this.state.selectedCubeCount = idxInHeld;
        } else {
          this.state.selectedCubeCount = idxInHeld + 1;
        }
        this._syncSelectionVisuals();
      }
      return;
    }

    if (hit.kind === 'card') {
      const slotIndex = this.state.centreSlots.findIndex((s) => s.card.id === hit.cardId);
      if (slotIndex === -1) return;

      const selected = this.state.getSelectedDice();
      const analysis = analyzeSelection(selected);
      if (!analysis.canPlaceOnCentre) return;

      const slot = this.state.centreSlots[slotIndex];
      if (!canPlaceTypeOnSlot(slot, analysis.singleType)) return;

      this._executeHumanPlacement(analysis.singleType, slotIndex);
    }
  }

  _handleSelectSameType() {
    if (this.busy || this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') return;
    const selected = this.state.getSelectedDice();
    if (selected.length === 0) return;

    const targetType = getDieType(selected[0].face);
    this.sound.playTap(640);
    for (const d of this.state.players.human.dice) {
      if (d.location === 'idle' && !d.usedForEvent && getDieType(d.face) === targetType) {
        this.state.selectedDieIds.add(d.id);
      }
    }
    this._syncSelectionVisuals();
  }

  async _handleHumanReroll() {
    if (this.busy || this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') return;
    if (this.state.hasRerolledThisTurn) return;
    const ids = [...this.state.selectedDieIds];
    if (ids.length === 0) return;

    this.busy = true;
    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
    this.hud.setPrompt('');
    this.sound.playDiceRoll();

    const rolled = this.state.rerollDice('human', ids);
    const rolledSet = new Set(rolled.map((d) => d.id));
    await this._animateIdleTray('human', rolledSet);

    this.busy = false;
    this._syncSelectionVisuals();
  }

  _handleOpenEventModal() {
    if (this.busy || this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') return;
    const selected = this.state.getSelectedDice();
    const analysis = analyzeSelection(selected);
    if (!analysis.isWaitingOnly || selected.length < 1 || selected.length > 2) return;

    this.sound.playTap(600);
    const earnedEvents = this.state.getEarnedEvents('human');
    this.eventModal.show(earnedEvents, selected.length, (eventCard) => {
      this._activateHumanEvent(eventCard, selected.map((d) => d.id));
    });
  }

  async _activateHumanEvent(eventCard, selectedWaitingIds) {
    this.busy = true;
    this.sound.playChime(true);

    if (eventCard.eventId === 'photobomb') {
      if (this.state.deck.length === 0) {
        this.hud.setPrompt('Deck is empty — cannot reveal a new card', 48);
        this.busy = false;
        return;
      }
      this.state.consumeWaitingDice('human', eventCard.cost, selectedWaitingIds);
      const newSlot = this.state.revealPhotobombCard();
      await Promise.all([
        this._animateIdleTray('human'),
        this._animateCentreRowLayout(newSlot ? newSlot.card.id : null),
      ]);
      this.busy = false;
      this._syncSelectionVisuals();
      return;
    }

    if (eventCard.eventId === 'pitch_dark_night') {
      this.state.consumeWaitingDice('human', eventCard.cost, selectedWaitingIds);
      this.state.players.human.concealed = true;
      await this._animateIdleTray('human');
      this.busy = false;
      this._syncSelectionVisuals();
      return;
    }

    if (eventCard.eventId === 'camouflage') {
      const hasAnyPlaced = this.state.centreSlots.some((s) => s.humanDice.length > 0);
      if (!hasAnyPlaced) {
        this.hud.setPrompt('You have no dice on centre cards to take back', 48);
        this.busy = false;
        return;
      }
      this.state.consumeWaitingDice('human', eventCard.cost, selectedWaitingIds);
      this.state.phase = PHASES.CAMOUFLAGE_SELECT;
      await this._animateIdleTray('human');
      this.busy = false;
      this._syncSelectionVisuals();
    }
  }

  async _completeHumanCamouflage(slotIndex) {
    this.busy = true;
    this.sound.playCardFlip();
    this.state.applyCamouflage('human', slotIndex);
    this.state.phase = PHASES.TRACKING;

    await Promise.all([
      this._animateIdleTray('human'),
      this._animateAllCubes(550),
    ]);
    this._refreshBoardOverlays();
    this.busy = false;
    this._syncSelectionVisuals();
  }

  async _executeHumanPlacement(dieType, slotIndex) {
    this.busy = true;
    this.sound.playTap(480);

    const cubesToPlace = this.state.selectedCubeCount;
    this.state.placeDiceOnSlot('human', dieType, slotIndex, cubesToPlace);

    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
    this.hud.setPrompt('');
    this.hud.setPassVisible(false);
    this._clearCardOverlays();

    await Promise.all([
      this._animateCentreSlotDice(slotIndex, 600),
      this._animateIdleTray('human'),
      this._animateAllCubes(600),
    ]);
    this._refreshBoardOverlays();

    this.state.advanceTurn();
    await waitMs(220);
    this._onTurnStart();
  }

  async _handleHumanPass() {
    if (this.busy || this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') return;
    this.busy = true;
    this.sound.playTap(340);
    this.state.passTurn('human');
    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
    this.hud.setPassVisible(false);
    this.hud.setPrompt('You Passed', 48);
    this._clearCardOverlays();
    this._syncDieSelectionGlows();

    await waitMs(550);
    this.hud.setPrompt('');
    this.state.advanceTurn();
    this._onTurnStart();
  }

  async _runAiTurn() {
    this.busy = true;
    this.hud.setStatus(`Round ${this.state.round} • Computer's Turn`);
    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
    this.hud.setPassVisible(false);
    this._clearCardOverlays();
    this.hud.setPrompt("Computer is thinking…", 28);

    await waitMs(650);

    // Step 0: Optional Event activation
    const evDecision = decideAiEvent(this.state);
    if (evDecision) {
      const { eventCard, cost, targetSlotIndex } = evDecision;
      this.state.consumeWaitingDice('ai', cost);
      this.sound.playChime(false);
      this.hud.setPrompt(`Computer activates ${eventCard.nameEn}!`, 28);

      if (eventCard.eventId === 'pitch_dark_night') {
        this.state.players.ai.concealed = true;
        await this._animateIdleTray('ai');
      } else if (eventCard.eventId === 'photobomb') {
        const newSlot = this.state.revealPhotobombCard();
        await Promise.all([
          this._animateIdleTray('ai'),
          this._animateCentreRowLayout(newSlot ? newSlot.card.id : null),
        ]);
      } else if (eventCard.eventId === 'camouflage' && targetSlotIndex !== undefined) {
        this.state.applyCamouflage('ai', targetSlotIndex);
        await Promise.all([
          this._animateIdleTray('ai'),
          this._animateAllCubes(550),
        ]);
      }
      await waitMs(750);
    }

    // Step 1: Optional Reroll (once per turn)
    const rerollIds = decideAiReroll(this.state);
    if (rerollIds.length > 0) {
      this.hud.setPrompt(`Computer rerolls ${rerollIds.length} dice…`, 28);
      this.sound.playDiceRoll();
      const rolled = this.state.rerollDice('ai', rerollIds);
      await this._animateIdleTray('ai', new Set(rolled.map((d) => d.id)));
      await waitMs(500);
    }

    // Step 2 & 3: Placement or Pass
    const move = decideAiPlacement(this.state);
    if (move.action === 'place') {
      const slot = this.state.centreSlots[move.slotIndex];
      this.hud.setPrompt(`Computer bids on ${slot.card.nameEn}`, 35.5);
      // Briefly highlight AI's chosen dice & target card with white glowing outline
      const aiMatching = this.state
        .getIdleDice('ai')
        .filter((d) => !d.usedForEvent && getDieType(d.face) === move.dieType);
      for (const d of aiMatching) this.dieMeshes.get(d.id)?.setSelected(true);
      this.cardMeshes.get(slot.card.id)?.setHighlighted(true);
      await waitMs(380);
      this.cardMeshes.get(slot.card.id)?.setHighlighted(false);

      this.sound.playTap(440);
      this.state.placeDiceOnSlot('ai', move.dieType, move.slotIndex, move.cubeCount);

      await Promise.all([
        this._animateCentreSlotDice(move.slotIndex, 650),
        this._animateIdleTray('ai'),
        this._animateAllCubes(650),
      ]);
      this._refreshBoardOverlays();
      await waitMs(450);
    } else {
      this.hud.setPrompt('Computer Passed', 35.5);
      this.sound.playTap(320);
      this.state.passTurn('ai');
      await waitMs(650);
    }

    this.hud.setPrompt('');
    this.state.advanceTurn();
    this._onTurnStart();
  }

  async _beginPhotographyPhase() {
    this.busy = true;
    this.state.phase = PHASES.PHOTOGRAPHY_BANNER;
    this.hud.setStatus(`Round ${this.state.round} • Photography`);
    this.hud.setPrompt('');
    this.hud.setPassVisible(false);
    this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
    this._clearCardOverlays();

    this.sound.playChime(true);
    await this.phaseBanner.show(this.state.round, 'The Photography Phase Begins', 2000);
    this.state.phase = PHASES.PHOTOGRAPHY;

    // Reveal computer's idle dice if concealed
    if (this.state.players.ai.concealed) {
      this.state.players.ai.concealed = false;
      this._syncConcealedVisuals();
    }
    this.state.players.human.concealed = false;
    this._refreshHudPositions();

    const remainingSlots = [];

    // Evaluate centre cards left to right (1 second for each movement animation)
    for (let i = 0; i < this.state.centreSlots.length; i++) {
      const slot = this.state.centreSlots[i];
      const result = evaluateCentreSlot(slot);
      const cm = this.cardMeshes.get(slot.card.id);

      if (result.outcome === 'uncontested') {
        remainingSlots.push(slot);
        continue;
      }

      if (result.outcome === 'win') {
        const winner = result.winner;
        const winnerLabel = winner === 'human' ? 'You earn' : 'Computer earns';
        this.hud.setPrompt(`${winnerLabel} ${slot.card.nameEn}! (${result.reason})`, 50);
        this.sound.playChime(winner === 'human');

        this.state.players[winner].earnedCards.push(slot.card);
        const totalEarned = this.state.players[winner].earnedCards.length;

        // Animate card to winner's stack (1000ms) & reflow stack smoothly
        const stackAnims = this.state.players[winner].earnedCards.map((c, idx) => {
          const mesh = this.cardMeshes.get(c.id);
          const target = getEarnedCardTransform(winner, idx, totalEarned);
          return this.animator.moveObject(mesh.group, target, 1000, {
            arcHeight: c.id === slot.card.id ? 1.5 : 0.1,
            targetRotation: [0, 0, 0],
          });
        });
        await Promise.all(stackAnims);
        this._refreshBoardOverlays();
      } else if (result.outcome === 'tie') {
        this.hud.setPrompt(`Tie on ${slot.card.nameEn}! +1 Advantage Cube each`, 50);
        this.sound.playTap(400);

        this.state.awardTieCubes();
        this.state.discard.push(slot.card);

        // Animate card to discard + awarded Advantage Cubes (1000ms)
        await Promise.all([
          this.animator.moveObject(cm.group, getDiscardPosition(), 1000, { arcHeight: 1.0 }),
          this._animateAllCubes(1000),
        ]);
        cm.group.visible = false;
      }

      // Return dice & used Advantage Cubes from this resolved card (1000ms)
      const returnedDice = [...slot.humanDice, ...slot.aiDice];
      for (const d of returnedDice) {
        d.location = 'idle';
        d.centreCardId = null;
      }
      slot.humanDice = [];
      slot.aiDice = [];
      this.state.returnUsedCubesFromSlot(slot);

      await Promise.all([
        this._animateIdleTray('human', null, 1000),
        this._animateIdleTray('ai', null, 1000),
        this._animateAllCubes(1000),
      ]);
      this._refreshBoardOverlays();
    }

    // Update centreSlots to keep only uncontested cards, then replenish up to 3 from deck
    this.state.centreSlots = remainingSlots;
    const newlyDealt = this.state.replenishCentreCards(3);
    const newlyDealtIds = new Set(newlyDealt.map((s) => s.card.id));

    if (newlyDealt.length > 0 || remainingSlots.length > 0) {
      this.hud.setPrompt('Replenishing centre cards…', 50);
      await this._animateCentreRowLayout(null, newlyDealtIds, 1000);
    }

    // Reset used Waiting dice visuals for clean look at end of round
    for (const pid of ['human', 'ai']) {
      for (const d of this.state.players[pid].dice) {
        d.usedForEvent = false;
        this.dieMeshes.get(d.id)?.setUsedForEvent(false);
      }
    }

    this.hud.setPrompt('');

    // Check Game End condition (>= 7 cards or no cards left)
    if (this.state.isGameOver()) {
      this.state.phase = PHASES.GAME_OVER;
      this.sound.playChime(true);
      this.scoreModal.show(this.state);
      return;
    }

    // Show top-left circular "Next Turn" button with 1.5s clockwise countdown
    this.state.phase = PHASES.NEXT_TURN_WAIT;
    this.hud.setStatus(`Round ${this.state.round} Complete`);
    this.nextTurnBtn.show(() => this._startNextRound());
  }

  async _startNextRound() {
    this.busy = true;
    this.state.round += 1;
    this.state.activePlayer = this.state.lastPlacedPlayer;
    this.state.rollAllDiceForRound();
    this.hud.setStatus(`Round ${this.state.round} • Rolling Dice`);

    this.sound.playDiceRoll();
    const allHuman = new Set(this.state.players.human.dice.map((d) => d.id));
    const allAi = new Set(this.state.players.ai.dice.map((d) => d.id));

    await Promise.all([
      this._animateIdleTray('human', allHuman, 1050),
      this._animateIdleTray('ai', allAi, 1050),
    ]);

    await this._beginTrackingPhase();
  }

  // ---------- 3D ANIMATION & VISUAL SYNC HELPERS ----------

  async _animateIdleTray(playerId, tumblingDieIds = null, durationMs = 650) {
    const sorted = this.state.getIdleDice(playerId);
    const anims = [];

    sorted.forEach((die, idx) => {
      const dm = this.dieMeshes.get(die.id);
      dm.setUsedForEvent(die.usedForEvent);
      dm.setConcealed(playerId === 'ai' && this.state.players.ai.concealed);

      const target = getIdleDiePosition(playerId, idx, sorted.length);
      if (tumblingDieIds && tumblingDieIds.has(die.id)) {
        anims.push(
          this.animator.tumbleDie(
            dm.group,
            { ...target, scale: 1 },
            FACE_TOP_EULER[die.face],
            Math.max(durationMs, 850),
            idx * 35
          )
        );
      } else {
        anims.push(
          this.animator.moveObject(dm.group, target, durationMs, {
            arcHeight: 0.35,
            targetScale: 1,
            targetRotation: FACE_TOP_EULER[die.face],
          })
        );
      }
    });

    await Promise.all(anims);
  }

  async _animateCentreSlotDice(slotIndex, durationMs = 600) {
    const slot = this.state.centreSlots[slotIndex];
    if (!slot) return;
    const totalSlots = this.state.centreSlots.length;
    const anims = [];

    const moveOwnerDice = (diceList, owner) => {
      diceList.forEach((die, idx) => {
        const dm = this.dieMeshes.get(die.id);
        dm.setSelected(false);
        dm.setConcealed(false); // Placed dice are always revealed
        const target = getPlacedDiePosition(slotIndex, totalSlots, owner, idx, diceList.length);
        anims.push(
          this.animator.moveObject(dm.group, target, durationMs, {
            arcHeight: 1.0,
            targetScale: target.scale,
            targetRotation: FACE_TOP_EULER[die.face],
          })
        );
      });
    };

    moveOwnerDice(slot.humanDice, 'human');
    moveOwnerDice(slot.aiDice, 'ai');
    await Promise.all(anims);
  }

  async _animateCentreRowLayout(singleNewCardId = null, flipCardIdSet = null, durationMs = 700) {
    const totalSlots = this.state.centreSlots.length;
    const deckTop = getDeckPosition(this.state.deck.length);
    const anims = [];

    this.state.centreSlots.forEach((slot, idx) => {
      const cm = this.cardMeshes.get(slot.card.id);
      const target = getCentreCardTransform(idx, totalSlots);
      const shouldFlip =
        slot.card.id === singleNewCardId || (flipCardIdSet && flipCardIdSet.has(slot.card.id));

      if (shouldFlip) {
        this.sound.playCardFlip();
        anims.push(this.animator.flipCardFromDeck(cm.group, deckTop, target, durationMs, idx * 140));
      } else {
        anims.push(
          this.animator.moveObject(cm.group, target, durationMs, {
            arcHeight: 0.25,
            targetRotation: [0, 0, 0],
          })
        );
      }
      anims.push(this._animateCentreSlotDice(idx, durationMs));
    });

    anims.push(this._animateAllCubes(durationMs));
    await Promise.all(anims);
  }

  /**
   * Assigns the 4 physical CubeMeshes deterministically across:
   * - Centre slots (placed human & ai cubes)
   * - Human held cubes (to the left of human dice)
   * - AI held cubes (to the left of AI dice)
   * - Centre pool row (below the deck)
   */
  _getCubeOwnership() {
    let cursor = 0;
    const assignments = [];
    const humanHeld = [];

    // 1. Placed on centre cards (visible)
    const totalSlots = this.state.centreSlots.length;
    this.state.centreSlots.forEach((slot, slotIdx) => {
      for (let i = 0; i < slot.humanCubes && cursor < TOTAL_ADVANTAGE_CUBES; i++) {
        assignments.push({
          cubeIndex: cursor++,
          visible: true,
          pos: getPlacedCubePosition(slotIdx, totalSlots, 'human', i),
        });
      }
      for (let i = 0; i < slot.aiCubes && cursor < TOTAL_ADVANTAGE_CUBES; i++) {
        assignments.push({
          cubeIndex: cursor++,
          visible: true,
          pos: getPlacedCubePosition(slotIdx, totalSlots, 'ai', i),
        });
      }
    });

    // 2. Human held cubes (visible, to the left of human dice)
    for (let i = 0; i < this.state.players.human.heldCubes && cursor < TOTAL_ADVANTAGE_CUBES; i++) {
      const idx = cursor++;
      humanHeld.push(idx);
      assignments.push({
        cubeIndex: idx,
        visible: true,
        pos: getHeldCubePosition('human', i),
      });
    }

    // 3. AI held cubes (visible, to the left of AI dice)
    for (let i = 0; i < this.state.players.ai.heldCubes && cursor < TOTAL_ADVANTAGE_CUBES; i++) {
      assignments.push({
        cubeIndex: cursor++,
        visible: true,
        pos: getHeldCubePosition('ai', i),
      });
    }

    // 4. Remaining cubes in centre pool (HIDDEN in centre)
    let poolSlot = 0;
    while (cursor < TOTAL_ADVANTAGE_CUBES) {
      assignments.push({
        cubeIndex: cursor++,
        visible: false,
        pos: getPoolCubePosition(poolSlot++),
      });
    }

    return { assignments, humanHeld };
  }

  async _animateAllCubes(durationMs = 600) {
    const { assignments } = this._getCubeOwnership();
    const anims = assignments.map(({ cubeIndex, pos, visible }) => {
      const cube = this.cubeMeshes[cubeIndex];
      if (visible) {
        cube.group.visible = true;
        return this.animator.moveObject(cube.group, pos, durationMs, { arcHeight: 0.7 });
      }
      return this.animator.moveObject(cube.group, pos, durationMs, { arcHeight: 0.4 }).then(() => {
        cube.group.visible = false;
      });
    });
    await Promise.all(anims);
    this._syncCubeSelectionGlows();
  }

  _syncDieSelectionGlows() {
    for (const dm of this.dieMeshes.values()) {
      dm.setSelected(this.state.selectedDieIds.has(dm.dieId));
    }
  }

  _syncCubeSelectionGlows() {
    const { humanHeld } = this._getCubeOwnership();
    this.cubeMeshes.forEach((cube, i) => {
      const posInHeld = humanHeld.indexOf(i);
      const isSelected =
        this.state.phase === PHASES.TRACKING &&
        this.state.activePlayer === 'human' &&
        posInHeld !== -1 &&
        posInHeld < this.state.selectedCubeCount;
      cube.setSelected(isSelected);
    });
  }

  _syncConcealedVisuals() {
    for (const die of this.state.players.ai.dice) {
      const dm = this.dieMeshes.get(die.id);
      dm?.setConcealed(die.location === 'idle' && this.state.players.ai.concealed);
    }
  }

  _clearCardOverlays() {
    for (const cm of this.cardMeshes.values()) {
      cm.setForbidden(false);
      cm.setHighlighted(false);
    }
  }

  _refreshBoardOverlays() {
    if (this.state.phase === PHASES.MENU) {
      this.hud.updatePlacedFocusLabels([]);
      this.hud.updateScoreTallies({ human: null, ai: null });
      return;
    }

    // 1. Placed Focus value pills below player's Focus dice & above AI's Focus dice
    const focusItems = [];
    const totalSlots = this.state.centreSlots.length;
    this.state.centreSlots.forEach((slot, idx) => {
      if (getSlotDieType(slot) !== DIE_TYPES.FOCUS) return;
      if (slot.humanDice.length > 0) {
        const wPos = getPlacedFocusLabelPosition(idx, totalSlots, 'human', slot.humanDice.length);
        const sPos = this.sceneMgr.worldToScreen(wPos);
        focusItems.push({ x: sPos.x, y: sPos.y, sum: computeFocusSum(slot.humanDice) });
      }
      if (slot.aiDice.length > 0) {
        const wPos = getPlacedFocusLabelPosition(idx, totalSlots, 'ai', slot.aiDice.length);
        const sPos = this.sceneMgr.worldToScreen(wPos);
        focusItems.push({ x: sPos.x, y: sPos.y, sum: computeFocusSum(slot.aiDice) });
      }
    });
    this.hud.updatePlacedFocusLabels(focusItems);

    // 2. Live earned-card score tallies (sum of earned Wildlife + Event card scores)
    const sumEarnedCards = (cards) =>
      cards.reduce((acc, c) => acc + (c.kind === 'wildlife' ? c.score : c.cost), 0);

    const hCards = this.state.players.human.earnedCards;
    const aCards = this.state.players.ai.earnedCards;

    const hAnchor = this.sceneMgr.worldToScreen(getScoreTallyAnchor('human', hCards.length));
    const aAnchor = this.sceneMgr.worldToScreen(getScoreTallyAnchor('ai', aCards.length));

    this.hud.updateScoreTallies({
      human: {
        visible: hCards.length > 0,
        score: sumEarnedCards(hCards),
        color: this.state.humanColor,
        x: hAnchor.x,
        y: hAnchor.y,
      },
      ai: {
        visible: aCards.length > 0,
        score: sumEarnedCards(aCards),
        color: this.state.aiColor,
        x: aAnchor.x,
        y: aAnchor.y,
      },
    });
  }

  _refreshHudPositions() {
    const eyePos = this.sceneMgr.worldToScreen(HUD_ANCHORS.playerClosedEyeBelow);
    this.hud.setClosedEyeVisible(this.state.players.human.concealed, eyePos);
    this._refreshBoardOverlays();

    if (this.state.phase === PHASES.TRACKING && this.state.activePlayer === 'human' && !this.busy) {
      this._syncSelectionVisuals();
    }
  }

  _syncSelectionVisuals() {
    this._syncDieSelectionGlows();
    this._syncCubeSelectionGlows();
    this._clearCardOverlays();

    const eyePos = this.sceneMgr.worldToScreen(HUD_ANCHORS.playerClosedEyeBelow);
    this.hud.setClosedEyeVisible(this.state.players.human.concealed, eyePos);

    // Special Camouflage selection mode
    if (this.state.phase === PHASES.CAMOUFLAGE_SELECT) {
      this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
      this.hud.setPassVisible(false);
      this.hud.setPrompt('Camouflage: Tap a card to take back your dice', 35.5);
      for (const slot of this.state.centreSlots) {
        const cm = this.cardMeshes.get(slot.card.id);
        if (slot.humanDice.length > 0) {
          cm.setHighlighted(true, 0xc0a55c);
        } else {
          cm.setForbidden(true);
        }
      }
      return;
    }

    if (this.state.phase !== PHASES.TRACKING || this.state.activePlayer !== 'human') {
      this.hud.updateDiceControls({ x: 0, y: 0 }, { visible: false });
      this.hud.setPassVisible(false);
      return;
    }

    const idleHuman = this.state.getIdleDice('human');
    const canPlaceAny = hasAnyLegalPlacement(idleHuman, this.state.centreSlots);
    const forcedPass = !canPlaceAny && this.state.hasRerolledThisTurn;
    this.hud.setPassVisible(true, forcedPass);

    const selected = this.state.getSelectedDice();
    const analysis = analyzeSelection(selected);
    const controlsPos = this.sceneMgr.worldToScreen(HUD_ANCHORS.playerControlsAbove);

    const canReroll = !this.state.hasRerolledThisTurn && analysis.count >= 1;
    const showEqual = analysis.count === 1;
    const hasEarnedEvents = this.state.getEarnedEvents('human').length > 0;
    const showActivateEvent =
      hasEarnedEvents && analysis.isWaitingOnly && (analysis.count === 1 || analysis.count === 2);

    this.hud.updateDiceControls(controlsPos, {
      visible: analysis.count >= 1,
      showFocusSum: analysis.hasFocus,
      focusSum: analysis.focusSum,
      showEqual,
      showReroll: canReroll,
      showActivateEvent,
    });

    // Update centre card forbidden icons & prompt message
    if (analysis.count === 0) {
      this.hud.setPrompt(
        forcedPass
          ? 'No legal placement left — tap Must Pass'
          : 'Tap your dice to select, reroll, or bid',
        35.5
      );
      return;
    }

    if (analysis.isWaitingOnly || analysis.isMixed) {
      for (const slot of this.state.centreSlots) {
        this.cardMeshes.get(slot.card.id)?.setForbidden(true);
      }
      this.hud.setPrompt(
        analysis.isWaitingOnly
          ? hasEarnedEvents
            ? 'Tap "Activate EVENT" or Reroll Waiting dice'
            : 'Waiting dice cannot bid — Reroll or pick another type'
          : 'Mixed dice — Reroll or select one type',
        35.5
      );
      return;
    }

    if (analysis.canPlaceOnCentre) {
      let validCount = 0;
      for (const slot of this.state.centreSlots) {
        const cm = this.cardMeshes.get(slot.card.id);
        if (canPlaceTypeOnSlot(slot, analysis.singleType)) {
          cm?.setHighlighted(true, 0xc0a55c);
          validCount++;
        } else {
          cm?.setForbidden(true);
        }
      }
      this.hud.setPrompt(
        validCount > 0
          ? 'Tap a centre card to place this type'
          : 'No valid card for this type — Reroll or pass',
        35.5
      );
    }
  }

  _startLoop() {
    const loop = (now) => {
      const dt = Math.min(50, now - this.lastFrameTime);
      this.lastFrameTime = now;
      const tSec = now * 0.001;

      this.animator.update(dt);

      for (const dm of this.dieMeshes.values()) dm.pulseGlow(tSec);
      for (const cm of this.cardMeshes.values()) cm.pulseGlow(tSec);
      for (const cube of this.cubeMeshes) cube.pulseGlow(tSec);

      this.sceneMgr.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

new WildlifeInFocusApp();
