// Responsive 3-session top-view board layout in world coordinates (Y = 0 table plane)
// Virtual board: width = 10.0 (-5..+5), height = 17.6 (-8.8..+8.8)

export const BOARD_W = 10.0;
export const BOARD_H = 17.6;

export const DIE_SIZE = 1.12;
export const CUBE_SIZE = DIE_SIZE * 0.5; // Half edge length = 1/8th volume
export const CARD_W = 2.02;
export const CARD_H = 2.84;
export const CARD_THICKNESS = 0.04;

export const PLACED_DIE_SCALE = 0.50;

/**
 * Computes world position for an idle die in a 3x3 (or 2x2 if count <= 4) grid.
 * Top-left to bottom-right ordering.
 */
export function getIdleDiePosition(playerId, index, totalIdleCount) {
  const cols = totalIdleCount <= 4 ? 2 : 3;
  const rows = totalIdleCount <= 4 ? 2 : 3;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const spacing = DIE_SIZE * 1.24;

  // Center of each player's dice tray
  // Top-left (2/3 width): AI dice centered around x = -1.15, z = -6.05
  // Bottom-right (2/3 width): Human dice centered around x = +1.95, z = +6.15
  const centerX = playerId === 'ai' ? -1.15 : 1.95;
  const centerZ = playerId === 'ai' ? -6.05 : 6.15;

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
  const baseX = playerId === 'ai' ? -4.1 : -0.95;
  const baseZ = playerId === 'ai' ? -6.45 : 5.75;
  return {
    x: baseX,
    y: CUBE_SIZE * 0.5,
    z: baseZ + index * (CUBE_SIZE * 1.45),
  };
}

/**
 * Computes world position for the 4 Advantage Cubes in a row below the deck.
 */
export function getPoolCubePosition(index) {
  const startX = -4.55;
  const gap = CUBE_SIZE * 1.22;
  return {
    x: startX + index * gap,
    y: CUBE_SIZE * 0.5,
    z: 1.55,
  };
}

/**
 * Computes world position for the remaining deck in the middle-left.
 */
export function getDeckPosition(cardIndexInDeck = 0) {
  return {
    x: -3.65,
    y: CARD_THICKNESS * 0.5 + cardIndexInDeck * 0.014,
    z: -0.25,
    scale: 0.88,
  };
}

/**
 * Computes world position & scale for centre face-up cards (handles 3 cards normally, or 4+ with Photobomb).
 */
export function getCentreCardTransform(slotIndex, totalSlots) {
  const leftEdge = -2.25;
  const rightEdge = 4.75;
  const availW = rightEdge - leftEdge;
  const count = Math.max(1, totalSlots);

  const scale = count <= 3 ? 0.96 : count === 4 ? 0.78 : 0.65;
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
  const gap = s * 1.12;
  const maxPerRow = totalSlots <= 3 ? (totalOwnerDice >= 7 ? 4 : 3) : 2;
  const row = Math.floor(dieIndex / maxPerRow);
  const col = dieIndex % maxPerRow;
  const colsInRow = Math.min(maxPerRow, totalOwnerDice - row * maxPerRow);

  const dir = owner === 'human' ? 1 : -1;
  const cardHalfH = (CARD_H * cardT.scale) * 0.5;
  const baseZ = cardT.z + dir * (cardHalfH + s * 0.62);

  return {
    x: cardT.x + (col - (colsInRow - 1) / 2) * gap,
    y: s * 0.5,
    z: baseZ + dir * row * (s * 1.08),
    scale: PLACED_DIE_SCALE,
  };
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
    x: cardT.x - cardHalfW + CUBE_SIZE * 0.45,
    y: CUBE_SIZE * 0.5,
    z: cardT.z + dir * (cardHalfH + CUBE_SIZE * 0.8 + cubeIndex * CUBE_SIZE * 1.15),
  };
}

/**
 * Computes world position for earned cards stacked in:
 * - Human: bottom-left (1/3 width)
 * - Computer: top-right (1/3 width)
 * BOTH stack right-side-up with a 15% upward offset (-Z) so the bottom 15%
 * (Score, Rarity, Chronotype, Diet / Event Cost) of EVERY stacked card remains visible!
 */
export function getEarnedCardTransform(owner, stackIndex, totalCards) {
  const scale = 0.82;
  const cardH = CARD_H * scale;
  const stepZ = cardH * 0.15; // Exact 15% upward offset

  if (owner === 'human') {
    // Bottom-left session (x = -3.35), base near bottom so upward stacking stays in bottom-left
    const baseZ = 7.05;
    // Compress slightly only if huge stack (> 7) to keep within screen
    const effStep = totalCards > 8 ? stepZ * 0.85 : stepZ;
    return {
      x: -3.35,
      y: CARD_THICKNESS * 0.5 + stackIndex * 0.025,
      z: baseZ - stackIndex * effStep,
      scale,
    };
  } else {
    // Top-right session (x = +3.35), right-side-up, 15% upward offset (-Z)
    const baseZ = -4.85;
    const effStep = totalCards > 8 ? stepZ * 0.85 : stepZ;
    return {
      x: 3.35,
      y: CARD_THICKNESS * 0.5 + stackIndex * 0.025,
      z: baseZ - stackIndex * effStep,
      scale,
    };
  }
}

/**
 * Discard pile off to the far right edge (off-screen slide target).
 */
export function getDiscardPosition() {
  return {
    x: 7.5,
    y: 0.1,
    z: 0,
    scale: 0.7,
  };
}

/**
 * Reference world coordinates for HUD anchors (projected to screen pixels).
 */
export const HUD_ANCHORS = {
  // Above human player's dice grid for circular action buttons & Focus sum
  playerControlsAbove: { x: 1.95, y: 0.2, z: 3.72 },
  // Underneath human player's 9 dice for "closed eye" icon (A Pitch-dark Night)
  playerClosedEyeBelow: { x: 1.95, y: 0.2, z: 8.35 },
};
