// Core game constants and helpers for Wildlife In Focus – The Forest Edition

export const BRAND_COLORS = {
  green: '#3b6e61',
  gold: '#c0a55c', // Exact gold from Y1.svg
  ivory: '#faf8f4',
  paper: '#f4efe4',
  charcoal: '#1e2120',
  danger: '#c94a3d',
};

export const DIE_TYPES = {
  FOCUS: 'focus',
  TRAILING: 'trailing',
  KNOWLEDGE: 'knowledge',
  WAITING: 'waiting',
};

export const DIE_TYPE_ORDER = {
  [DIE_TYPES.FOCUS]: 0,
  [DIE_TYPES.TRAILING]: 1,
  [DIE_TYPES.KNOWLEDGE]: 2,
  [DIE_TYPES.WAITING]: 3,
};

// Faces 1..6:
// 1 = Focus +1 (opposite 3)
// 2 = Focus +2 (opposite 4)
// 3 = Focus -1 (opposite 1)
// 4 = Waiting  (opposite 2)
// 5 = Trailing (opposite 6)
// 6 = Knowledge (opposite 5)
export const FACE_INFO = {
  1: { face: 1, type: DIE_TYPES.FOCUS, focusValue: 1, label: 'Focus +1' },
  2: { face: 2, type: DIE_TYPES.FOCUS, focusValue: 2, label: 'Focus +2' },
  3: { face: 3, type: DIE_TYPES.FOCUS, focusValue: -1, label: 'Focus -1' },
  4: { face: 4, type: DIE_TYPES.WAITING, focusValue: 0, label: 'Waiting' },
  5: { face: 5, type: DIE_TYPES.TRAILING, focusValue: 0, label: 'Trailing' },
  6: { face: 6, type: DIE_TYPES.KNOWLEDGE, focusValue: 0, label: 'Knowledge' },
};

export const OPPOSITE_FACE = {
  1: 3,
  3: 1,
  2: 4,
  4: 2,
  5: 6,
  6: 5,
};

export const PHASES = {
  MENU: 'menu',
  SETUP: 'setup',
  TRACKING_BANNER: 'tracking_banner',
  TRACKING: 'tracking',
  CAMOUFLAGE_SELECT: 'camouflage_select',
  PHOTOGRAPHY_BANNER: 'photography_banner',
  PHOTOGRAPHY: 'photography',
  NEXT_TURN_WAIT: 'next_turn_wait',
  GAME_OVER: 'game_over',
};

export const MAX_ADVANTAGE_CUBES_PER_PLAYER = 2;
export const TOTAL_ADVANTAGE_CUBES = 4;
export const WIN_CARD_THRESHOLD = 7;
export const DICE_PER_PLAYER = 9;
