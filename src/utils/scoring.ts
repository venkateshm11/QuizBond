import { OPTION_KEYS, type AudiencePollDistribution, type OptionKey, type PrizeStep } from '../types';

const CLASSIC_LADDER_VALUES = [
  1000,
  2000,
  3000,
  5000,
  10000,
  20000,
  40000,
  80000,
  160000,
  320000,
  640000,
  1250000,
  2500000,
  5000000,
  10000000,
];

const TWENTY_LADDER_VALUES = [
  1000,
  2000,
  3000,
  5000,
  10000,
  15000,
  20000,
  30000,
  40000,
  50000,
  100000,
  200000,
  300000,
  500000,
  1000000,
  2000000,
  3500000,
  5000000,
  7500000,
  10000000,
];

/** Generates a KBC-inspired virtual prize ladder matching any question count */
export function generatePrizeLadder(totalQuestions: number): PrizeStep[] {
  const count = Math.max(1, Math.min(totalQuestions, 500));

  if (count === 20) {
    return TWENTY_LADDER_VALUES.map((amount, idx) => ({
      questionNumber: idx + 1,
      amount,
      isSafeLevel: idx + 1 === 5 || idx + 1 === 10 || idx + 1 === 15,
    }));
  }

  if (count <= 15) {
    const startIdx = Math.max(0, CLASSIC_LADDER_VALUES.length - count);
    const slice = CLASSIC_LADDER_VALUES.slice(startIdx);
    const safe1 = Math.max(1, Math.round(count / 3));
    const safe2 = Math.max(safe1 + 1, Math.round((count * 2) / 3));
    return slice.map((amount, idx) => ({
      questionNumber: idx + 1,
      amount,
      isSafeLevel: idx + 1 === safe1 || (count >= 8 && idx + 1 === safe2),
    }));
  }

  // Smooth exponential virtual ladder from ₹1,000 up to ₹1,00,00,000 for large booklets (20–500)
  const steps: PrizeStep[] = [];
  const safeInterval = count <= 30 ? 5 : Math.max(10, Math.round(count / 5));

  for (let i = 1; i <= count; i++) {
    const progress = (i - 1) / (count - 1);
    const rawAmount = 1000 * Math.pow(10000, progress);
    const magnitude = Math.pow(10, Math.max(2, Math.floor(Math.log10(rawAmount)) - 1));
    const rounded = i === count ? 10000000 : Math.round(rawAmount / magnitude) * magnitude;

    steps.push({
      questionNumber: i,
      amount: rounded,
      isSafeLevel: i !== count && i % safeInterval === 0,
    });
  }

  return steps;
}

export function formatVirtualPrize(amount: number): string {
  return `₹${new Intl.NumberFormat('en-IN').format(Math.max(0, Math.round(amount)))}`;
}

export function calculateAccuracy(correct: number, answered: number): number {
  if (answered <= 0) return 0;
  return Math.round((correct / answered) * 1000) / 10;
}

export interface PrizeOutcome {
  isCorrect: boolean;
  answered: boolean;
  /** Optional sort timestamp in milliseconds (e.g. revealedAt / submittedAt) */
  timestampMs?: number;
  /** Fallback order index */
  order?: number;
}

export interface MekPrizeState {
  currentPrize: number;
  safePrize: number;
  currentStepIndex: number;
  safeStepNumber: number;
  droppedAmount: number;
  totalLostAmount: number;
}

/**
 * QuizBond Prize Ladder Rule (fair step-back deduction):
 * - Each correct answer climbs +1 rung on the prize ladder.
 * - Passing a safe level (isSafeLevel: true) locks that guaranteed floor.
 * - A WRONG answer steps back ONLY 1 rung (losing only the previous rung's prize)
 *   and never drops below the last locked safe level or ₹0.
 * - Unanswered / skipped questions neither add nor deduct prize money.
 */
export function computeMekPrize(
  outcomes: PrizeOutcome[],
  prizeLadder: PrizeStep[]
): MekPrizeState {
  if (prizeLadder.length === 0 || outcomes.length === 0) {
    return {
      currentPrize: 0,
      safePrize: 0,
      currentStepIndex: 0,
      safeStepNumber: 0,
      droppedAmount: 0,
      totalLostAmount: 0,
    };
  }

  const ordered = [...outcomes].sort((a, b) => {
    const tA = a.timestampMs ?? Number.MAX_SAFE_INTEGER;
    const tB = b.timestampMs ?? Number.MAX_SAFE_INTEGER;
    if (tA !== tB) return tA - tB;
    return (a.order ?? 0) - (b.order ?? 0);
  });

  let step = 0; // 0 = ₹0, 1 = prizeLadder[0], ...
  let safeStep = 0; // 0 = no safe level locked yet
  let totalLost = 0;
  let lastDropped = 0;

  const amountAt = (s: number): number => {
    if (s <= 0) return 0;
    const idx = Math.min(s - 1, prizeLadder.length - 1);
    return prizeLadder[idx]?.amount ?? 0;
  };

  for (const outcome of ordered) {
    if (!outcome.answered) {
      lastDropped = 0;
      continue;
    }

    if (outcome.isCorrect) {
      step = Math.min(step + 1, prizeLadder.length);
      const reachedStep = prizeLadder[step - 1];
      if (reachedStep?.isSafeLevel) {
        safeStep = Math.max(safeStep, step);
      }
      lastDropped = 0;
    } else {
      // Wrong answer: step back only 1 rung (never below the last locked safe level or ₹0)
      const before = amountAt(step);
      step = Math.max(safeStep, step - 1);
      const after = amountAt(step);
      const loss = Math.max(0, before - after);
      lastDropped = loss;
      totalLost += loss;
    }
  }

  return {
    currentPrize: amountAt(step),
    safePrize: amountAt(safeStep),
    currentStepIndex: step,
    safeStepNumber: safeStep,
    droppedAmount: lastDropped,
    totalLostAmount: totalLost,
  };
}

export function computeAchievedPrize(
  correctCount: number,
  prizeLadder: PrizeStep[]
): number {
  if (correctCount <= 0 || prizeLadder.length === 0) return 0;
  const idx = Math.min(correctCount - 1, prizeLadder.length - 1);
  return prizeLadder[idx]?.amount ?? 0;
}

export function computeSafePrize(
  answeredCorrectlyUpToQuestion: number,
  prizeLadder: PrizeStep[]
): number {
  let safe = 0;
  for (const step of prizeLadder) {
    if (step.isSafeLevel && step.questionNumber <= answeredCorrectlyUpToQuestion) {
      safe = step.amount;
    }
  }
  return safe;
}

/** Deterministic-feeling simulated audience poll (Host-side computation using private answer key) */
export function generateSimulatedAudiencePoll(
  correctOption: OptionKey,
  eliminatedOptions: OptionKey[] = []
): AudiencePollDistribution {
  const activeOptions = OPTION_KEYS.filter((k) => !eliminatedOptions.includes(k));
  const result: AudiencePollDistribution = { A: 0, B: 0, C: 0, D: 0 };

  if (activeOptions.length <= 1) {
    result[correctOption] = 100;
    return result;
  }

  // Bias toward correct option realistically (52% - 76%)
  const correctPct = activeOptions.length === 2
    ? 60 + Math.floor(Math.random() * 20)
    : 48 + Math.floor(Math.random() * 24);

  result[correctOption] = correctPct;
  const remainingOptions = activeOptions.filter((k) => k !== correctOption);
  let remaining = 100 - correctPct;

  remainingOptions.forEach((opt, idx) => {
    if (idx === remainingOptions.length - 1) {
      result[opt] = remaining;
    } else {
      const share = Math.max(2, Math.floor(remaining * (0.25 + Math.random() * 0.4)));
      result[opt] = Math.min(share, remaining - (remainingOptions.length - idx - 1));
      remaining -= result[opt];
    }
  });

  return result;
}

/** Picks two wrong options to eliminate for 50:50 lifeline */
export function pickFiftyFiftyEliminations(correctOption: OptionKey): OptionKey[] {
  const wrong = OPTION_KEYS.filter((k) => k !== correctOption);
  const shuffled = [...wrong].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 2);
}

/** Generates a safe clue without revealing the correct option letter/answer directly */
export function generateFallbackHint(
  correctOption: OptionKey,
  options: Record<OptionKey, string>,
  explanation: string
): string {
  const correctText = options[correctOption] || '';
  if (explanation.trim()) {
    // Redact the exact answer text if it appears verbatim in the explanation
    let clue = explanation.trim();
    if (correctText.length > 2) {
      const escaped = correctText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clue = clue.replace(new RegExp(escaped, 'gi'), '_____');
    }
    if (clue.includes('_____')) {
      return `Clue: ${clue.slice(0, 140)}${clue.length > 140 ? '…' : ''}`;
    }
  }
  const wordCount = correctText.trim().split(/\s+/).filter(Boolean).length;
  const firstLetter = correctText.trim().charAt(0).toUpperCase();
  if (firstLetter) {
    return `Expert clue: The answer has ${wordCount} word${wordCount === 1 ? '' : 's'} and begins with the letter "${firstLetter}".`;
  }
  return 'Expert clue: Read each option carefully and eliminate the least likely choices first.';
}
