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

  it('applies MEK wrong-answer deduction back to last locked safe level (or ₹0)', () => {
    const ladder = generatePrizeLadder(15); // safe levels at 5 (₹10,000) and 10 (₹3,20,000)
    const safe5 = ladder.find((s) => s.isSafeLevel)!;

    // 4 right, then 1 wrong before reaching safe level -> drops to ₹0!
    const dropToZero = computeMekPrize(
      [
        { answered: true, isCorrect: true, timestampMs: 1 },
        { answered: true, isCorrect: true, timestampMs: 2 },
        { answered: true, isCorrect: true, timestampMs: 3 },
        { answered: true, isCorrect: true, timestampMs: 4 },
        { answered: true, isCorrect: false, timestampMs: 5 },
      ],
      ladder
    );
    expect(dropToZero.currentPrize).toBe(0);
    expect(dropToZero.safePrize).toBe(0);
    expect(dropToZero.droppedAmount).toBe(ladder[3].amount);
    expect(dropToZero.totalLostAmount).toBe(ladder[3].amount);

    // Reach safe level (5 right), get 2 more right (rung 7), then 1 wrong -> drops to safe level 5!
    const outcomes = [];
    for (let i = 1; i <= safe5.questionNumber + 2; i++) {
      outcomes.push({ answered: true, isCorrect: true, timestampMs: i });
    }
    outcomes.push({ answered: true, isCorrect: false, timestampMs: 99 });

    const dropToSafe = computeMekPrize(outcomes, ladder);
    expect(dropToSafe.currentPrize).toBe(safe5.amount);
    expect(dropToSafe.safePrize).toBe(safe5.amount);
    expect(dropToSafe.droppedAmount).toBe(ladder[safe5.questionNumber + 1].amount - safe5.amount);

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
