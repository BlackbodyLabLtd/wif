import { DIE_TYPES } from './types.js';
import {
  canPlaceTypeOnSlot,
  computeFocusSum,
  getDieType,
  getSlotDieType,
} from './rules.js';

/**
 * Heuristic Computer AI for Wildlife In Focus – The Forest Edition.
 * Respects `state.players.human.concealed` (A Pitch-dark Night): when true,
 * the AI ignores the human player's idle dice completely.
 */

function evaluateCardDesirability(card, aiEarnedCards) {
  let value = card.kind === 'wildlife' ? card.score : card.cost + 1.5;

  if (card.kind === 'wildlife') {
    // Album Exhibition synergy: bonus for building sets of 3
    let rarityMatches = 0;
    let chronoMatches = 0;
    let dietMatches = 0;
    for (const c of aiEarnedCards) {
      if (c.kind !== 'wildlife') continue;
      if (c.rarity === card.rarity) rarityMatches++;
      if (c.chronotype === card.chronotype) chronoMatches++;
      if (c.diet === card.diet) dietMatches++;
    }
    const synergy = (m) => {
      const rem = m % 3;
      if (rem === 2) return 2.8; // Completes a +3 album!
      if (rem === 1) return 1.0; // Builds toward a set
      return 0.2;
    };
    value += synergy(rarityMatches) + synergy(chronoMatches) + synergy(dietMatches);
  }
  return value;
}

function getIdleByType(idleDice) {
  const groups = {
    [DIE_TYPES.FOCUS]: [],
    [DIE_TYPES.TRAILING]: [],
    [DIE_TYPES.KNOWLEDGE]: [],
    [DIE_TYPES.WAITING]: [],
  };
  for (const d of idleDice) {
    if (d.usedForEvent) continue;
    groups[getDieType(d.face)].push(d);
  }
  return groups;
}

/**
 * Step 0: Should AI activate an earned Event card before acting?
 */
export function decideAiEvent(state) {
  const ai = state.players.ai;
  const idle = state.getIdleDice('ai');
  const waiting = idle.filter((d) => !d.usedForEvent && getDieType(d.face) === DIE_TYPES.WAITING);
  if (waiting.length === 0) return null;

  const events = state.getEarnedEvents('ai');
  if (events.length === 0) return null;

  // 1. A Pitch-dark Night (cost 1): great early in the round when AI still has many idle dice
  const night = events.find((e) => e.eventId === 'pitch_dark_night');
  if (night && !ai.concealed && waiting.length >= 1 && idle.length >= 5) {
    return { eventCard: night, cost: 1 };
  }

  // 2. Camouflage (cost 2): if AI is clearly losing a contested slot with 2+ dice
  const camo = events.find((e) => e.eventId === 'camouflage');
  if (camo && waiting.length >= 2) {
    for (let i = 0; i < state.centreSlots.length; i++) {
      const slot = state.centreSlots[i];
      if (slot.aiDice.length === 0 || slot.humanDice.length === 0) continue;
      const type = getSlotDieType(slot);
      let losing = false;
      if (type === DIE_TYPES.FOCUS) {
        const hDist = Math.abs(computeFocusSum(slot.humanDice));
        const aDist = Math.abs(computeFocusSum(slot.aiDice));
        losing = aDist > hDist || (aDist === hDist && slot.aiDice.length < slot.humanDice.length);
      } else {
        losing = slot.aiDice.length < slot.humanDice.length;
      }
      if (losing && slot.aiDice.length >= 2) {
        return { eventCard: camo, cost: 2, targetSlotIndex: i };
      }
    }
  }

  // 3. Photobomb (cost 2): if deck has cards and centre has <= 3 slots and AI has leftover dice
  const photo = events.find((e) => e.eventId === 'photobomb');
  if (photo && waiting.length >= 2 && state.deck.length > 0 && state.centreSlots.length < 4 && idle.length >= 4) {
    return { eventCard: photo, cost: 2 };
  }

  return null;
}

/**
 * Step 1: Decide which idle dice (if any) the AI should reroll once this turn.
 */
export function decideAiReroll(state) {
  const idle = state.getIdleDice('ai');
  const groups = getIdleByType(idle);
  const toReroll = [];

  // Check if AI has any legal placement right now
  const canPlaceAny = [DIE_TYPES.FOCUS, DIE_TYPES.TRAILING, DIE_TYPES.KNOWLEDGE].some(
    (t) => groups[t].length > 0 && state.centreSlots.some((s) => canPlaceTypeOnSlot(s, t))
  );

  if (!canPlaceAny) {
    // Reroll everything active to try to get a legal die type
    return idle.filter((d) => !d.usedForEvent).map((d) => d.id);
  }

  // Reroll excess Waiting dice if we don't have usable Event cards
  const hasEvents = state.getEarnedEvents('ai').length > 0;
  if (!hasEvents && groups[DIE_TYPES.WAITING].length > 0) {
    toReroll.push(...groups[DIE_TYPES.WAITING].map((d) => d.id));
  }

  // If Focus group has a bad sum (|sum| >= 3), reroll the extreme Focus dice
  const focusDice = groups[DIE_TYPES.FOCUS];
  if (focusDice.length > 0) {
    const sum = computeFocusSum(focusDice);
    if (Math.abs(sum) >= 3) {
      // Reroll dice pushing the sum away from 0 (face 2 is +2, face 3 is -1)
      for (const d of focusDice) {
        if ((sum > 0 && d.face === 2) || (sum < 0 && d.face === 3)) {
          toReroll.push(d.id);
        }
      }
    }
  }

  // Only bother rerolling if we selected at least 1 die
  return toReroll;
}

/**
 * Step 2 & 3: Decide which die type to place on which centre card, and how many Advantage Cubes (0..2),
 * or return `{ action: 'pass' }`.
 */
export function decideAiPlacement(state) {
  const ai = state.players.ai;
  const idle = state.getIdleDice('ai');
  const groups = getIdleByType(idle);
  const humanConcealed = state.players.human.concealed;
  const humanIdleCount = humanConcealed
    ? 4 // neutral assumption when concealed
    : state.getIdleDice('human').filter((d) => !d.usedForEvent).length;

  let bestMove = null;
  let bestScore = -Infinity;

  const candidateTypes = [DIE_TYPES.FOCUS, DIE_TYPES.TRAILING, DIE_TYPES.KNOWLEDGE];

  for (const type of candidateTypes) {
    const dice = groups[type];
    if (dice.length === 0) continue;

    for (let slotIndex = 0; slotIndex < state.centreSlots.length; slotIndex++) {
      const slot = state.centreSlots[slotIndex];
      if (!canPlaceTypeOnSlot(slot, type)) continue;

      const cardValue = evaluateCardDesirability(slot.card, ai.earnedCards);
      const newAiDice = [...slot.aiDice, ...dice];
      const hDice = slot.humanDice;

      let winProb = 0.7;
      let cubesToUse = 0;

      if (hDice.length === 0) {
        // Unclaimed card so far
        if (type === DIE_TYPES.FOCUS) {
          const dist = Math.abs(computeFocusSum(newAiDice));
          winProb = dist === 0 ? 0.92 : dist === 1 ? 0.78 : dist === 2 ? 0.55 : 0.35;
        } else {
          winProb = Math.min(0.92, 0.45 + newAiDice.length * 0.16);
        }
        // Slight penalty if human still has lots of dice and could counter
        if (humanIdleCount >= 5) winProb -= 0.08;
      } else {
        // Contested card!
        if (type === DIE_TYPES.FOCUS) {
          const hDist = Math.abs(computeFocusSum(hDice));
          const aDist = Math.abs(computeFocusSum(newAiDice));
          if (aDist < hDist) {
            winProb = 0.92;
          } else if (aDist === hDist) {
            if (newAiDice.length > hDice.length) {
              winProb = 0.88;
            } else if (newAiDice.length === hDice.length) {
              // Cube tie-breaker!
              const needed = slot.humanCubes - slot.aiCubes + 1;
              if (needed > 0 && needed <= ai.heldCubes) {
                cubesToUse = needed;
                winProb = 0.86;
              } else if (slot.aiCubes > slot.humanCubes) {
                winProb = 0.85;
              } else {
                winProb = 0.3; // Tie gives cube + discards card
              }
            } else {
              winProb = 0.1; // Losing tie-breaker
            }
          } else {
            winProb = 0.05; // Worse focus sum
          }
        } else {
          // Trailing / Knowledge
          if (newAiDice.length > hDice.length) {
            winProb = 0.9;
          } else if (newAiDice.length === hDice.length) {
            const needed = slot.humanCubes - slot.aiCubes + 1;
            if (needed > 0 && needed <= ai.heldCubes && cardValue >= 5) {
              cubesToUse = needed;
              winProb = 0.86;
            } else if (slot.aiCubes > slot.humanCubes) {
              winProb = 0.85;
            } else {
              winProb = 0.32;
            }
          } else {
            winProb = 0.05;
          }
        }
      }

      // Cost of spending dice & cubes
      const moveScore = cardValue * winProb - dice.length * 0.35 - cubesToUse * 1.1;

      if (moveScore > bestScore) {
        bestScore = moveScore;
        bestMove = {
          action: 'place',
          dieType: type,
          slotIndex,
          cubeCount: cubesToUse,
          expectedScore: moveScore,
        };
      }
    }
  }

  // If no legal move exists, must pass.
  // Also pass voluntarily if the only moves are clearly hopeless losses (bestScore < 0.25) and human already passed or AI already leads cards.
  if (!bestMove) {
    return { action: 'pass' };
  }
  if (bestMove.expectedScore < 0.2 && state.players.human.passed) {
    return { action: 'pass' };
  }

  return bestMove;
}
