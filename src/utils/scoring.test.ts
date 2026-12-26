import { describe, expect, it } from 'vitest';
import {
  calculateAccuracy,
  computeAchievedPrize,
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
