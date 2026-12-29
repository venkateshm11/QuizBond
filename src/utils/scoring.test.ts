import { describe, expect, it } from 'vitest';
import {
  calculateAccuracy,
  computeAchievedPrize,
  computeMekPrize,
  formatVirtualPrize,
  generateFallbackHint,
  generatePrizeLadder,
  generateSimulatedAudiencePoll,
  pickFiftyFiftyEliminations,
} from './scoring';

describe('scoring & lifelines utils', () => {
  it('generates prize ladder for 15, 20, and 100 questions', () => {
    const l15 = generatePrizeLadder(15);
    expect(l15).toHaveLength(15);
    expect(l15[14].amount).toBe(10000000);

    const l20 = generatePrizeLadder(20);
    expect(l20).toHaveLength(20);
    expect(l20[0].amount).toBe(1000);
    expect(l20[19].amount).toBe(10000000);
    expect(l20.filter((s) => s.isSafeLevel).length).toBe(3);

    const l100 = generatePrizeLadder(100);
    expect(l100).toHaveLength(100);
    expect(l100[99].amount).toBe(10000000);
  });

  it('formats Indian Rupee virtual prizes properly', () => {
    expect(formatVirtualPrize(1000)).toBe('₹1,000');
    expect(formatVirtualPrize(10000000)).toBe('₹1,00,00,000');
  });

  it('computes accuracy and achieved virtual prize strictly from correct answers', () => {
    expect(calculateAccuracy(3, 4)).toBe(75);
    expect(calculateAccuracy(0, 0)).toBe(0);
    const ladder = generatePrizeLadder(10);
    // 0 correct (even if 5 wrong) = ₹0
    expect(computeAchievedPrize(0, ladder)).toBe(0);
    // 1 correct = step 1 amount, 3 correct = step 3 amount
    expect(computeAchievedPrize(1, ladder)).toBe(ladder[0].amount);
    expect(computeAchievedPrize(3, ladder)).toBe(ladder[2].amount);
    // Never exceeds ladder length
    expect(computeAchievedPrize(99, ladder)).toBe(ladder[9].amount);
  });

  it('steps back only 1 rung on wrong answer and respects locked safe levels and ₹0 floor', () => {
    const ladder = generatePrizeLadder(15); // safe levels at 5 (₹10,000) and 10 (₹3,20,000)
    const safe5 = ladder.find((s) => s.isSafeLevel)!;

    // 4 right (rung 4 = ₹5,000), then 1 wrong -> steps back 1 rung to rung 3 (₹3,000)
    const stepBack = computeMekPrize(
      [
        { answered: true, isCorrect: true, timestampMs: 1 },
        { answered: true, isCorrect: true, timestampMs: 2 },
        { answered: true, isCorrect: true, timestampMs: 3 },
        { answered: true, isCorrect: true, timestampMs: 4 },
        { answered: true, isCorrect: false, timestampMs: 5 },
      ],
      ladder
    );
    expect(stepBack.currentStepIndex).toBe(3);
    expect(stepBack.currentPrize).toBe(ladder[2].amount);
    expect(stepBack.droppedAmount).toBe(ladder[3].amount - ladder[2].amount);
    expect(stepBack.totalLostAmount).toBe(ladder[3].amount - ladder[2].amount);

    // Wrong answer at ₹0 stays at ₹0 (never negative)
    const floorZero = computeMekPrize([{ answered: true, isCorrect: false, timestampMs: 1 }], ladder);
    expect(floorZero.currentPrize).toBe(0);
    expect(floorZero.droppedAmount).toBe(0);

    // Reach safe level 5 (₹10,000), get 2 more right (rung 7), then 1 wrong -> steps back to rung 6 (NOT safe level 5!)
    const outcomes = [];
    for (let i = 1; i <= safe5.questionNumber + 2; i++) {
      outcomes.push({ answered: true, isCorrect: true, timestampMs: i });
    }
    outcomes.push({ answered: true, isCorrect: false, timestampMs: 99 });

    const aboveSafeDrop = computeMekPrize(outcomes, ladder);
    expect(aboveSafeDrop.currentStepIndex).toBe(safe5.questionNumber + 1);
    expect(aboveSafeDrop.currentPrize).toBe(ladder[safe5.questionNumber].amount);
    expect(aboveSafeDrop.safePrize).toBe(safe5.amount);
    expect(aboveSafeDrop.droppedAmount).toBe(
      ladder[safe5.questionNumber + 1].amount - ladder[safe5.questionNumber].amount
    );

    // Sitting right ON safe level 5 -> wrong answer is protected by safe floor (loss = ₹0)
    const onSafeOutcomes = [];
    for (let i = 1; i <= safe5.questionNumber; i++) {
      onSafeOutcomes.push({ answered: true, isCorrect: true, timestampMs: i });
    }
    onSafeOutcomes.push({ answered: true, isCorrect: false, timestampMs: 99 });
    const protectedBySafe = computeMekPrize(onSafeOutcomes, ladder);
    expect(protectedBySafe.currentPrize).toBe(safe5.amount);
    expect(protectedBySafe.droppedAmount).toBe(0);

    // Skipped / unanswered questions neither add nor deduct money
    const withSkip = computeMekPrize(
      [
        { answered: true, isCorrect: true, timestampMs: 1 },
        { answered: false, isCorrect: false, timestampMs: 2 },
      ],
      ladder
    );
    expect(withSkip.currentPrize).toBe(ladder[0].amount);
    expect(withSkip.totalLostAmount).toBe(0);
  });

  it('50:50 eliminates exactly two wrong options', () => {
    const eliminated = pickFiftyFiftyEliminations('C');
    expect(eliminated).toHaveLength(2);
    expect(eliminated).not.toContain('C');
    expect(new Set(eliminated).size).toBe(2);
  });

  it('simulated audience poll sums to 100 and zeroes eliminated options', () => {
    const poll = generateSimulatedAudiencePoll('B', ['A', 'D']);
    expect(poll.A).toBe(0);
    expect(poll.D).toBe(0);
    expect(poll.A + poll.B + poll.C + poll.D).toBe(100);
    expect(poll.B).toBeGreaterThan(0);
  });

  it('fallback hint redacts exact answer text', () => {
    const hint = generateFallbackHint(
      'B',
      { A: 'Iron', B: 'Copper', C: 'Gold', D: 'Silver' },
      'Copper was among the earliest metals used by humans.'
    );
    expect(hint).not.toContain('Copper');
    expect(hint).toContain('_____');
  });
});
