// Responsive 3-session top-view board layout in world coordinates (Y = 0 table plane)
// Virtual board: width = 10.0 (-5..+5), height = 17.6 (-8.8..+8.8)

export const BOARD_W = 10.0;
export const BOARD_H = 17.6;

export const DIE_SIZE = 1.12;
export const CUBE_SIZE = DIE_SIZE * 0.5; // Half edge length = 1/8th volume

// Unified card dimensions (exact 473:621 aspect ratio of cards/1.jpg..16.jpg)
// Used identically (scale = 1.0) for deck, 3 centre cards, and both players' earned cards!
export const CARD_W = 2.60;
export const CARD_H = 3.41;
export const CARD_THICKNESS = 0.04;

export const PLACED_DIE_SCALE = 0.48;

/**
 * Computes world position for an idle die in a 3x3 (or 2x2 if count <= 4) grid.
 * Top-left to bottom-right ordering.
 */
export function getIdleDiePosition(playerId, index, totalIdleCount) {
  const cols = totalIdleCount <= 4 ? 2 : 3;
  const rows = totalIdleCount <= 4 ? 2 : 3;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const spacing = DIE_SIZE * 1.22;

  // Top-left (2/3 width): AI dice centered around x = -1.25, z = -6.25
  // Bottom-right (2/3 width): Human dice centered around x = +1.95, z = +6.35
  const centerX = playerId === 'ai' ? -1.25 : 1.95;
  const centerZ = playerId === 'ai' ? -6.25 : 6.35;

  const offsetX = (col - (cols - 1) / 2) * spacing;
  const offsetZ = (row - (rows - 1) / 2) * spacing;

  return {
    x: centerX + offsetX,
    y: DIE_SIZE * 0.5,
    z: centerZ + offsetZ,
  };
}

/**
 * Computes world position for held Advantage Cubes (shown to the LEFT of the player's dice).
 */
export function getHeldCubePosition(playerId, index) {
  const baseX = playerId === 'ai' ? -4.15 : -0.95;
  const baseZ = playerId === 'ai' ? -6.65 : 5.95;
  return {
    x: baseX,
    y: CUBE_SIZE * 0.5,
    z: baseZ + index * (CUBE_SIZE * 1.45),
  };
}

/**
 * Hidden centre pool position (unowned Advantage Cubes are hidden in the centre).
 */
export function getPoolCubePosition(index) {
  return {
    x: -6.2 + index * 0.4,
    y: CUBE_SIZE * 0.5,
    z: 0,
  };
}

/**
 * Remaining deck positioned off the left edge of the screen so ONLY the right 10%
 * of the deck is visible on the mobile screen (same unified scale = 1.0).
 */
export function getDeckPosition(cardIndexInDeck = 0) {
  // Left edge of virtual screen is x = -5.0.
  // Right edge of deck = x + CARD_W/2 = -5.0 + 0.10 * CARD_W => x = -5.0 - 0.40 * CARD_W
  return {
    x: -5.0 - CARD_W * 0.4,
    y: CARD_THICKNESS * 0.5 + cardIndexInDeck * 0.014,
    z: 0.0,
    scale: 1.0,
  };
}

/**
 * Computes world position & scale for centre face-up cards.
 * For 1–3 cards: unified scale = 1.0, enlarged across the right ~90% of the screen.
 * If Photobomb reveals a 4th+ card, scales down slightly to fit cleanly.
 */
export function getCentreCardTransform(slotIndex, totalSlots) {
  const leftEdge = -4.45;
  const rightEdge = 4.82;
  const availW = rightEdge - leftEdge;
  const count = Math.max(1, totalSlots);

  const scale = count <= 3 ? 1.0 : count === 4 ? 0.78 : 0.64;
  const step = availW / count;
  const x = leftEdge + step * (slotIndex + 0.5);

  return {
    x,
    y: CARD_THICKNESS * 0.5 + 0.02,
    z: 0.0,
    scale,
  };
}

/**
 * Computes world position for a die placed on a centre card.
 * Human dice go BELOW the card; AI dice go ABOVE the card.
 */
export function getPlacedDiePosition(slotIndex, totalSlots, owner, dieIndex, totalOwnerDice) {
  const cardT = getCentreCardTransform(slotIndex, totalSlots);
  const s = DIE_SIZE * PLACED_DIE_SCALE;
  const gap = s * 1.1;
  const maxPerRow = totalSlots <= 3 ? (totalOwnerDice >= 7 ? 4 : 3) : 2;
  const row = Math.floor(dieIndex / maxPerRow);
  const col = dieIndex % maxPerRow;
  const colsInRow = Math.min(maxPerRow, totalOwnerDice - row * maxPerRow);

  const dir = owner === 'human' ? 1 : -1;
  const cardHalfH = (CARD_H * cardT.scale) * 0.5;
  const baseZ = cardT.z + dir * (cardHalfH + s * 0.58);

  return {
    x: cardT.x + (col - (colsInRow - 1) / 2) * gap,
    y: s * 0.5,
    z: baseZ + dir * row * (s * 1.06),
    scale: PLACED_DIE_SCALE,
  };
}

/**
 * Computes world anchor for the Focus sum label shown:
 * - BELOW the player's placed Focus dice
 * - ABOVE the AI's placed Focus dice
 */
export function getPlacedFocusLabelPosition(slotIndex, totalSlots, owner, totalOwnerDice) {
  const cardT = getCentreCardTransform(slotIndex, totalSlots);
  const s = DIE_SIZE * PLACED_DIE_SCALE;
  const maxPerRow = totalSlots <= 3 ? (totalOwnerDice >= 7 ? 4 : 3) : 2;
  const rows = Math.max(1, Math.ceil(totalOwnerDice / maxPerRow));
  const dir = owner === 'human' ? 1 : -1;
  const cardHalfH = (CARD_H * cardT.scale) * 0.5;
  const z = cardT.z + dir * (cardHalfH + s * 0.58 + (rows - 1) * s * 1.06 + s * 0.95);
  return { x: cardT.x, y: 0.3, z };
}

/**
 * Computes world position for an Advantage Cube placed next to a player's dice on a centre card.
 */
export function getPlacedCubePosition(slotIndex, totalSlots, owner, cubeIndex) {
  const cardT = getCentreCardTransform(slotIndex, totalSlots);
  const dir = owner === 'human' ? 1 : -1;
  const cardHalfH = (CARD_H * cardT.scale) * 0.5;
  const cardHalfW = (CARD_W * cardT.scale) * 0.5;

  return {
    x: cardT.x - cardHalfW + CUBE_SIZE * 0.4,
    y: CUBE_SIZE * 0.5,
    z: cardT.z + dir * (cardHalfH + CUBE_SIZE * 0.72 + cubeIndex * CUBE_SIZE * 1.12),
  };
}

/**
 * Computes world position for earned cards stacked at UNIFIED size (scale = 1.0):
 * - Human: bottom-left (1/3 width)
 * - Computer: top-right (1/3 width)
 * BOTH stack right-side-up with a 15% upward offset (-Z) so the bottom 15%
 * of EVERY stacked card remains visible.
 */
export function getEarnedCardTransform(owner, stackIndex, totalCards) {
  const scale = 1.0;
  const stepZ = CARD_H * 0.15; // Exact 15% upward offset
  const effStep = totalCards > 7 ? stepZ * 0.8 : stepZ;

  if (owner === 'human') {
    const baseZ = 6.75;
    return {
      x: -3.42,
      y: CARD_THICKNESS * 0.5 + stackIndex * 0.025,
      z: baseZ - stackIndex * effStep,
      scale,
    };
  } else {
    const baseZ = -5.15;
    return {
      x: 3.42,
      y: CARD_THICKNESS * 0.5 + stackIndex * 0.025,
      z: baseZ - stackIndex * effStep,
      scale,
    };
  }
}

/**
 * Computes world anchor for the live earned-card score tally:
 * - Player: bottom-left of player's earned cards
 * - AI: top-right of AI's earned cards
 */
export function getScoreTallyAnchor(owner, totalCards) {
  if (owner === 'human') {
    const base = getEarnedCardTransform('human', 0, Math.max(1, totalCards));
    return {
      x: base.x - CARD_W * 0.48,
      y: 0.3,
      z: base.z + CARD_H * 0.46,
    };
  } else {
    const topIdx = Math.max(0, totalCards - 1);
    const topCard = getEarnedCardTransform('ai', topIdx, Math.max(1, totalCards));
    return {
      x: topCard.x + CARD_W * 0.48,
      y: 0.3,
      z: topCard.z - CARD_H * 0.46,
    };
  }
}

/**
 * Discard pile off to the far right edge (off-screen slide target).
 */
export function getDiscardPosition() {
  return {
    x: 8.0,
    y: 0.1,
    z: 0,
    scale: 1.0,
  };
}

/**
 * Reference world coordinates for HUD anchors (projected to screen pixels).
 */
export const HUD_ANCHORS = {
  // Above human player's dice grid for circular action buttons & Focus sum
  playerControlsAbove: { x: 1.95, y: 0.2, z: 3.95 },
  // Underneath human player's 9 dice for "closed eye" icon (A Pitch-dark Night)
  playerClosedEyeBelow: { x: 1.95, y: 0.2, z: 8.45 },
};
