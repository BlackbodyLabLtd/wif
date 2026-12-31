import { ALL_CARDS } from '../data/cards.js';
import { OPPOSITE_FACE } from './types.js';
import {
  calculatePlayerScore,
  evaluateCentreSlot,
  sortIdleDice,
} from './rules.js';

function assert(cond, msg) {
  if (!cond) throw new Error(`Rule test failed: ${msg}`);
}

export function runRulesTests() {
  const results = [];

  // 1. Opposite face mapping
  assert(OPPOSITE_FACE[1] === 3 && OPPOSITE_FACE[3] === 1, '1 opposite 3');
  assert(OPPOSITE_FACE[2] === 4 && OPPOSITE_FACE[4] === 2, '2 opposite 4');
  assert(OPPOSITE_FACE[5] === 6 && OPPOSITE_FACE[6] === 5, '5 opposite 6');
  results.push('PASS: Opposite die face mapping (1↔3, 2↔4, 5↔6)');

  // 2. Dice sorting: Focus (+2, +1, -1) -> Trailing -> Knowledge -> Waiting
  const unsorted = [
    { id: 'a', face: 4, usedForEvent: false }, // Waiting
    { id: 'b', face: 6, usedForEvent: false }, // Knowledge
    { id: 'c', face: 3, usedForEvent: false }, // Focus -1
    { id: 'd', face: 5, usedForEvent: false }, // Trailing
    { id: 'e', face: 1, usedForEvent: false }, // Focus +2
    { id: 'f', face: 2, usedForEvent: false }, // Focus +1
  ];
  const sortedFaces = sortIdleDice(unsorted).map((d) => d.face);
  assert(
    JSON.stringify(sortedFaces) === JSON.stringify([2, 1, 3, 5, 6, 4]),
    `Expected [2,1,3,5,6,4], got ${JSON.stringify(sortedFaces)}`
  );
  results.push('PASS: Dice sorting order (Focus → Trailing → Knowledge → Waiting)');

  // 3. Photography Focus closest-to-0 & tie-breakers (face 1 = +1, face 2 = +2, face 3 = -1)
  const slotFocusWin = {
    humanDice: [{ face: 1 }, { face: 3 }], // +1 + (-1) = 0
    aiDice: [{ face: 2 }], // +2
    humanCubes: 0,
    aiCubes: 0,
  };
  assert(evaluateCentreSlot(slotFocusWin).winner === 'human', 'Focus 0 beats +2');

  const slotFocusDiceTieBreaker = {
    humanDice: [{ face: 2 }, { face: 3 }], // +2 + (-1) = +1 (2 dice)
    aiDice: [{ face: 1 }], // +1 (1 die)
    humanCubes: 0,
    aiCubes: 0,
  };
  assert(evaluateCentreSlot(slotFocusDiceTieBreaker).winner === 'human', 'Focus tie broken by more dice');

  const slotCubeTieBreaker = {
    humanDice: [{ face: 5 }, { face: 5 }],
    aiDice: [{ face: 5 }, { face: 5 }],
    humanCubes: 0,
    aiCubes: 1,
  };
  assert(evaluateCentreSlot(slotCubeTieBreaker).winner === 'ai', 'Trailing tie broken by Advantage Cubes');

  const slotExactTie = {
    humanDice: [{ face: 6 }],
    aiDice: [{ face: 6 }],
    humanCubes: 1,
    aiCubes: 1,
  };
  assert(evaluateCentreSlot(slotExactTie).outcome === 'tie', 'Exact tie returns outcome=tie');
  results.push('PASS: Photography Phase comparison & tie-breakers');

  // 4. End-game Album Exhibition & Event/Cube scoring
  // Cards 1, 6, 7 are ALL Common + Diurnal + Carnivores (each worth 4 pts)!
  // That's 12 Wildlife pts + 3 Common (+3) + 3 Diurnal (+3) + 3 Carnivores (+3) = 9 Album pts!
  // Plus Event card 13 (cost 2) + 2 Advantage Cubes (+2) = 25 total!
  const sampleEarned = [ALL_CARDS[0], ALL_CARDS[5], ALL_CARDS[6], ALL_CARDS[12]];
  const score = calculatePlayerScore(sampleEarned, 2);
  assert(score.wildlifePoints === 12, `Expected 12 wildlife pts, got ${score.wildlifePoints}`);
  assert(score.eventPoints === 2, `Expected 2 event pts, got ${score.eventPoints}`);
  assert(score.albumPoints === 9, `Expected 9 album pts, got ${score.albumPoints}`);
  assert(score.cubePoints === 2, `Expected 2 cube pts, got ${score.cubePoints}`);
  assert(score.total === 25, `Expected 25 total, got ${score.total}`);
  results.push('PASS: End-game scoring (Wildlife + Event + overlapping Albums + Advantage Cubes)');

  return { ok: true, results };
}
