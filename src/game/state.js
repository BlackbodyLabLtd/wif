import { ALL_CARDS } from '../data/cards.js';
import {
  DICE_PER_PLAYER,
  DIE_TYPES,
  MAX_ADVANTAGE_CUBES_PER_PLAYER,
  PHASES,
  TOTAL_ADVANTAGE_CUBES,
  WIN_CARD_THRESHOLD,
} from './types.js';
import {
  canPlaceTypeOnSlot,
  getDieType,
  rollDieFace,
  shuffleArray,
  sortIdleDice,
} from './rules.js';

export class GameState {
  constructor() {
    this.phase = PHASES.MENU;
    this.round = 1;
    this.humanColor = 'green'; // 'green' | 'yellow'
    this.aiColor = 'yellow';
    this.firstPlayer = 'human'; // 'human' | 'ai'
    this.activePlayer = 'human';
    this.lastPlacedPlayer = 'human';

    this.deck = [];
    this.discard = [];
    this.centreSlots = []; // { card, humanDice: [], aiDice: [], humanCubes: 0, aiCubes: 0 }

    this.players = {
      human: this._createPlayerState('human', 'green'),
      ai: this._createPlayerState('ai', 'yellow'),
    };

    this.poolCubes = TOTAL_ADVANTAGE_CUBES;

    // UI selection state for human turn
    this.selectedDieIds = new Set();
    this.selectedCubeCount = 0;
    this.hasRerolledThisTurn = false;
    this.pendingCamouflageCost = 0;
  }

  _createPlayerState(id, color) {
    const dice = [];
    for (let i = 0; i < DICE_PER_PLAYER; i++) {
      dice.push({
        id: `${id}-die-${i}`,
        owner: id,
        color,
        face: rollDieFace(),
        location: 'idle', // 'idle' | 'centre'
        centreCardId: null,
        usedForEvent: false,
      });
    }
    return {
      id,
      color,
      dice,
      earnedCards: [],
      heldCubes: 0,
      passed: false,
      concealed: false, // A Pitch-dark Night active this round
    };
  }

  startNewGame(humanColor, startFirst) {
    this.humanColor = humanColor;
    this.aiColor = humanColor === 'green' ? 'yellow' : 'green';
    this.firstPlayer = startFirst ? 'human' : 'ai';
    this.activePlayer = this.firstPlayer;
    this.lastPlacedPlayer = this.firstPlayer;
    this.round = 1;
    this.phase = PHASES.SETUP;

    this.deck = shuffleArray(ALL_CARDS.map((c) => ({ ...c })));
    this.discard = [];
    this.centreSlots = [];
    this.poolCubes = TOTAL_ADVANTAGE_CUBES;

    this.players.human = this._createPlayerState('human', this.humanColor);
    this.players.ai = this._createPlayerState('ai', this.aiColor);

    this.clearTurnSelection();

    // Deal 3 initial centre cards
    this.replenishCentreCards(3);
  }

  clearTurnSelection() {
    this.selectedDieIds.clear();
    this.selectedCubeCount = 0;
    this.hasRerolledThisTurn = false;
    this.pendingCamouflageCost = 0;
  }

  getIdleDice(playerId) {
    return sortIdleDice(
      this.players[playerId].dice.filter((d) => d.location === 'idle')
    );
  }

  getSelectedDice() {
    return this.players.human.dice.filter(
      (d) => d.location === 'idle' && !d.usedForEvent && this.selectedDieIds.has(d.id)
    );
  }

  getEarnedEvents(playerId) {
    return this.players[playerId].earnedCards.filter((c) => c.kind === 'event');
  }

  rollAllDiceForRound() {
    for (const pid of ['human', 'ai']) {
      const p = this.players[pid];
      p.passed = false;
      p.concealed = false;
      for (const d of p.dice) {
        d.location = 'idle';
        d.centreCardId = null;
        d.usedForEvent = false;
        d.face = rollDieFace();
      }
    }
    this.clearTurnSelection();
  }

  replenishCentreCards(targetCount = 3) {
    const dealt = [];
    while (this.centreSlots.length < targetCount && this.deck.length > 0) {
      const card = this.deck.pop();
      const slot = {
        card,
        humanDice: [],
        aiDice: [],
        humanCubes: 0,
        aiCubes: 0,
      };
      this.centreSlots.push(slot);
      dealt.push(slot);
    }
    return dealt;
  }

  revealPhotobombCard() {
    if (this.deck.length === 0) return null;
    const card = this.deck.pop();
    const slot = {
      card,
      humanDice: [],
      aiDice: [],
      humanCubes: 0,
      aiCubes: 0,
    };
    this.centreSlots.push(slot);
    return slot;
  }

  rerollDice(playerId, dieIds) {
    const rolled = [];
    for (const d of this.players[playerId].dice) {
      if (d.location === 'idle' && !d.usedForEvent && dieIds.includes(d.id)) {
        d.face = rollDieFace();
        rolled.push(d);
      }
    }
    if (playerId === 'human') {
      this.hasRerolledThisTurn = true;
      this.selectedDieIds.clear();
    }
    return rolled;
  }

  /**
   * Strict rulebook placement: moves ALL idle dice of `dieType` onto `slotIndex`,
   * plus `cubeCount` held Advantage Cubes.
   */
  placeDiceOnSlot(playerId, dieType, slotIndex, cubeCount = 0) {
    const slot = this.centreSlots[slotIndex];
    if (!slot || !canPlaceTypeOnSlot(slot, dieType)) return null;

    const p = this.players[playerId];
    const matchingDice = p.dice.filter(
      (d) => d.location === 'idle' && !d.usedForEvent && getDieType(d.face) === dieType
    );
    if (matchingDice.length === 0) return null;

    const clampedCubes = Math.max(0, Math.min(cubeCount, p.heldCubes, MAX_ADVANTAGE_CUBES_PER_PLAYER));
    for (const d of matchingDice) {
      d.location = 'centre';
      d.centreCardId = slot.card.id;
    }

    if (playerId === 'human') {
      slot.humanDice.push(...matchingDice);
      slot.humanCubes += clampedCubes;
    } else {
      slot.aiDice.push(...matchingDice);
      slot.aiCubes += clampedCubes;
    }

    p.heldCubes -= clampedCubes;
    this.lastPlacedPlayer = playerId;

    if (playerId === 'human') {
      this.selectedDieIds.clear();
      this.selectedCubeCount = 0;
    }

    return {
      slot,
      placedDice: matchingDice,
      placedCubes: clampedCubes,
    };
  }

  /**
   * Consumes `cost` Waiting dice (greying them out for the rest of the round).
   * If specific `preferredDieIds` are given (e.g. player selected specific waiting dice), uses those first.
   */
  consumeWaitingDice(playerId, cost, preferredDieIds = []) {
    const p = this.players[playerId];
    const available = p.dice.filter(
      (d) => d.location === 'idle' && !d.usedForEvent && getDieType(d.face) === DIE_TYPES.WAITING
    );
    if (available.length < cost) return null;

    const chosen = [];
    for (const id of preferredDieIds) {
      const found = available.find((d) => d.id === id);
      if (found && chosen.length < cost) chosen.push(found);
    }
    for (const d of available) {
      if (!chosen.includes(d) && chosen.length < cost) chosen.push(d);
    }

    for (const d of chosen) {
      d.usedForEvent = true;
      this.selectedDieIds.delete(d.id);
    }
    return chosen;
  }

  /**
   * Camouflage effect: takes back all of `playerId`'s dice (and cubes placed with them) from `slotIndex`.
   */
  applyCamouflage(playerId, slotIndex) {
    const slot = this.centreSlots[slotIndex];
    if (!slot) return null;
    const p = this.players[playerId];
    const list = playerId === 'human' ? slot.humanDice : slot.aiDice;
    if (list.length === 0) return null;

    const takenDice = [...list];
    list.length = 0;
    for (const d of takenDice) {
      d.location = 'idle';
      d.centreCardId = null;
    }

    const takenCubes = playerId === 'human' ? slot.humanCubes : slot.aiCubes;
    if (playerId === 'human') slot.humanCubes = 0;
    else slot.aiCubes = 0;
    p.heldCubes = Math.min(MAX_ADVANTAGE_CUBES_PER_PLAYER, p.heldCubes + takenCubes);

    return { slot, takenDice, takenCubes };
  }

  awardTieCubes() {
    const awarded = { human: 0, ai: 0 };
    for (const pid of ['human', 'ai']) {
      if (
        this.poolCubes > 0 &&
        this.players[pid].heldCubes < MAX_ADVANTAGE_CUBES_PER_PLAYER
      ) {
        this.players[pid].heldCubes += 1;
        this.poolCubes -= 1;
        awarded[pid] = 1;
      }
    }
    return awarded;
  }

  returnUsedCubesFromSlot(slot) {
    const returned = slot.humanCubes + slot.aiCubes;
    slot.humanCubes = 0;
    slot.aiCubes = 0;
    this.poolCubes = Math.min(TOTAL_ADVANTAGE_CUBES, this.poolCubes + returned);
    return returned;
  }

  passTurn(playerId) {
    this.players[playerId].passed = true;
    if (playerId === 'human') {
      this.clearTurnSelection();
    }
  }

  bothPlayersPassed() {
    return this.players.human.passed && this.players.ai.passed;
  }

  advanceTurn() {
    if (this.bothPlayersPassed()) return null;
    const other = this.activePlayer === 'human' ? 'ai' : 'human';
    if (!this.players[other].passed) {
      this.activePlayer = other;
    }
    this.hasRerolledThisTurn = false;
    this.selectedDieIds.clear();
    this.selectedCubeCount = 0;
    return this.activePlayer;
  }

  isGameOver() {
    if (
      this.players.human.earnedCards.length >= WIN_CARD_THRESHOLD ||
      this.players.ai.earnedCards.length >= WIN_CARD_THRESHOLD
    ) {
      return true;
    }
    if (this.deck.length === 0 && this.centreSlots.length === 0) {
      return true;
    }
    return false;
  }
}
