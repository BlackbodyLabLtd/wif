import {
  DIE_TYPES,
  DIE_TYPE_ORDER,
  FACE_INFO,
  MAX_ADVANTAGE_CUBES_PER_PLAYER,
} from './types.js';

export function getFaceInfo(face) {
  return FACE_INFO[face];
}

export function getDieType(face) {
  return FACE_INFO[face].type;
}

export function getFocusValue(face) {
  return FACE_INFO[face].focusValue;
}

export function rollDieFace(rng = Math.random) {
  return Math.floor(rng() * 6) + 1;
}

export function shuffleArray(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sorts idle dice for grid display (top-left to bottom-right):
 * Order: Focus (+2, +1, -1) -> Trailing -> Knowledge -> Waiting (active before greyed-out).
 */
export function sortIdleDice(diceList) {
  return [...diceList].sort((a, b) => {
    const typeA = DIE_TYPE_ORDER[getDieType(a.face)];
    const typeB = DIE_TYPE_ORDER[getDieType(b.face)];
    if (typeA !== typeB) return typeA - typeB;
    // Active waiting before used/greyed-out waiting
    if (a.usedForEvent !== b.usedForEvent) return a.usedForEvent ? 1 : -1;
    // Within Focus, order +2, +1, -1 (descending focusValue)
    const valDiff = getFocusValue(b.face) - getFocusValue(a.face);
    if (valDiff !== 0) return valDiff;
    if (a.face !== b.face) return a.face - b.face;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Computes the Focus sum of a list of dice (only counts Focus type dice).
 */
export function computeFocusSum(diceList) {
  return diceList.reduce((acc, d) => {
    const info = FACE_INFO[d.face];
    return info.type === DIE_TYPES.FOCUS ? acc + info.focusValue : acc;
  }, 0);
}

/**
 * Inspects a player's currently selected idle dice.
 */
export function analyzeSelection(selectedDice) {
  if (selectedDice.length === 0) {
    return {
      count: 0,
      types: [],
      isSingleType: false,
      singleType: null,
      isMixed: false,
      hasFocus: false,
      focusSum: 0,
      isWaitingOnly: false,
      canPlaceOnCentre: false,
    };
  }
  const typeSet = new Set(selectedDice.map((d) => getDieType(d.face)));
  const types = [...typeSet];
  const isSingleType = types.length === 1;
  const singleType = isSingleType ? types[0] : null;
  const hasFocus = typeSet.has(DIE_TYPES.FOCUS);
  const focusSum = computeFocusSum(selectedDice);
  const isWaitingOnly = isSingleType && singleType === DIE_TYPES.WAITING;
  const canPlaceOnCentre = isSingleType && singleType !== DIE_TYPES.WAITING;

  return {
    count: selectedDice.length,
    types,
    isSingleType,
    singleType,
    isMixed: types.length > 1,
    hasFocus,
    focusSum,
    isWaitingOnly,
    canPlaceOnCentre,
  };
}

/**
 * Determines the current die type placed on a centre card slot (or null if empty).
 */
export function getSlotDieType(slot) {
  const allDice = [...slot.humanDice, ...slot.aiDice];
  if (allDice.length === 0) return null;
  return getDieType(allDice[0].face);
}

/**
 * Checks whether a player can place dice of `dieType` onto `slot`.
 * Rulebook:
 * - Cannot place Waiting dice on centre cards.
 * - Either the card has no dice yet, OR the dice match the type already on the card.
 * - Also you cannot place on a card where you ALREADY placed the same type? Wait:
 *   Rulebook says: "Choose a dice type (except Waiting) and place all Idle dice of that type onto a card in the centre.
 *   You must follow one of these conditions: a. The card currently has no dice placed on it, or
 *   b. The dice you place match the type of dice already on the card."
 *   (So you CAN even reinforce your own card if you rerolled into that type later!)
 */
export function canPlaceTypeOnSlot(slot, dieType) {
  if (!dieType || dieType === DIE_TYPES.WAITING) return false;
  const existing = getSlotDieType(slot);
  return existing === null || existing === dieType;
}

/**
 * Checks if a player has at least one legal placement move with their current idle dice.
 */
export function hasAnyLegalPlacement(idleDice, centreSlots) {
  const availableTypes = new Set(
    idleDice
      .filter((d) => !d.usedForEvent && getDieType(d.face) !== DIE_TYPES.WAITING)
      .map((d) => getDieType(d.face))
  );
  for (const t of availableTypes) {
    for (const slot of centreSlots) {
      if (canPlaceTypeOnSlot(slot, t)) return true;
    }
  }
  return false;
}

/**
 * Evaluates a single centre card slot during the Photography Phase.
 * Returns:
 * - { outcome: 'uncontested' } if neither player placed dice on the card
 * - { outcome: 'win', winner: 'human' | 'ai', reason: string }
 * - { outcome: 'tie', reason: string }
 */
export function evaluateCentreSlot(slot) {
  const hDice = slot.humanDice;
  const aDice = slot.aiDice;

  if (hDice.length === 0 && aDice.length === 0) {
    return { outcome: 'uncontested', reason: 'No dice placed' };
  }
  if (hDice.length > 0 && aDice.length === 0) {
    return { outcome: 'win', winner: 'human', reason: 'Unopposed bid' };
  }
  if (aDice.length > 0 && hDice.length === 0) {
    return { outcome: 'win', winner: 'ai', reason: 'Unopposed bid' };
  }

  const dieType = getSlotDieType(slot);

  if (dieType === DIE_TYPES.FOCUS) {
    const hSum = computeFocusSum(hDice);
    const aSum = computeFocusSum(aDice);
    const hDist = Math.abs(hSum);
    const aDist = Math.abs(aSum);
    if (hDist !== aDist) {
      const winner = hDist < aDist ? 'human' : 'ai';
      return {
        outcome: 'win',
        winner,
        reason: `Focus closer to 0 (${hSum >= 0 ? '+' : ''}${hSum} vs ${aSum >= 0 ? '+' : ''}${aSum})`,
      };
    }
  }

  // Tie-breaker for Focus, or primary rule for Trailing/Knowledge: more dice wins
  if (hDice.length !== aDice.length) {
    const winner = hDice.length > aDice.length ? 'human' : 'ai';
    return {
      outcome: 'win',
      winner,
      reason: `More dice (${hDice.length} vs ${aDice.length})`,
    };
  }

  // Next tie-breaker: more Advantage Cubes placed on this card
  if (slot.humanCubes !== slot.aiCubes) {
    const winner = slot.humanCubes > slot.aiCubes ? 'human' : 'ai';
    return {
      outcome: 'win',
      winner,
      reason: `More Advantage Cubes (${slot.humanCubes} vs ${slot.aiCubes})`,
    };
  }

  return {
    outcome: 'tie',
    reason: 'Exact tie — each player earns 1 Advantage Cube and card is discarded',
  };
}

/**
 * Calculates full end-of-game score breakdown for a player.
 * Rulebook:
 * - Wildlife Cards: sum of score
 * - Event Cards: sum of Event Cost
 * - Album Exhibition: +3 points for every 3 cards with the same Rarity, Diet, or Chronotype
 *   (the same card can be exhibited in different albums)
 * - Advantage Cubes: +1 point per held cube (max 2)
 */
export function calculatePlayerScore(earnedCards, heldCubes) {
  let wildlifePoints = 0;
  let eventPoints = 0;

  const rarityCounts = {};
  const chronotypeCounts = {};
  const dietCounts = {};

  for (const card of earnedCards) {
    if (card.kind === 'wildlife') {
      wildlifePoints += card.score;
      rarityCounts[card.rarity] = (rarityCounts[card.rarity] || 0) + 1;
      chronotypeCounts[card.chronotype] = (chronotypeCounts[card.chronotype] || 0) + 1;
      dietCounts[card.diet] = (dietCounts[card.diet] || 0) + 1;
    } else if (card.kind === 'event') {
      eventPoints += card.cost;
    }
  }

  const albums = [];
  let albumPoints = 0;

  const tallyCategory = (category, counts) => {
    for (const [label, count] of Object.entries(counts)) {
      const sets = Math.floor(count / 3);
      if (sets > 0) {
        const pts = sets * 3;
        albumPoints += pts;
        albums.push({ category, label, count, sets, points: pts });
      }
    }
  };

  tallyCategory('Rarity', rarityCounts);
  tallyCategory('Chronotype', chronotypeCounts);
  tallyCategory('Diet', dietCounts);

  const cubePoints = Math.min(heldCubes, MAX_ADVANTAGE_CUBES_PER_PLAYER);
  const total = wildlifePoints + eventPoints + albumPoints + cubePoints;

  return {
    wildlifePoints,
    eventPoints,
    albumPoints,
    albums,
    cubePoints,
    total,
    cardCount: earnedCards.length,
  };
}
