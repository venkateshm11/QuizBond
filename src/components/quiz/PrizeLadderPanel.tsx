import React, { useState } from 'react';
import { Trophy, ShieldCheck, ChevronDown, ChevronUp, CheckCircle2, XCircle } from 'lucide-react';
import type { PrizeStep } from '../../types';
import { computeAchievedPrize, formatVirtualPrize } from '../../utils/scoring';

interface PrizeLadderPanelProps {
  ladder: PrizeStep[];
  correctCount: number;
  incorrectCount: number;
}

export const PrizeLadderPanel: React.FC<PrizeLadderPanelProps> = ({
  ladder,
  correctCount,
  incorrectCount,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!ladder || ladder.length === 0) return null;

  const safeCorrect = Math.max(0, Math.min(correctCount, ladder.length));
  const earnedPrize = computeAchievedPrize(safeCorrect, ladder);
  const nextStepIdx = safeCorrect; // 0-indexed next target step
  const nextStep = nextStepIdx < ladder.length ? ladder[nextStepIdx] : null;
  const nextSafeMilestone =
    ladder.find((s) => s.isSafeLevel && s.questionNumber > safeCorrect) ?? null;
  const achievedSafe = [...ladder]
    .reverse()
    .find((s) => s.isSafeLevel && s.questionNumber <= safeCorrect);

  // Compact window centered around next target step when collapsed
  const anchorIdx = Math.min(nextStepIdx, ladder.length - 1);
  const start = Math.max(0, anchorIdx - 2);
  const end = Math.min(ladder.length, anchorIdx + 4);
  const displaySteps = expanded ? [...ladder].reverse() : ladder.slice(start, end).reverse();

  return (
    <div className="qb-card-royal rounded-2xl p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
              Earned Virtual Prize
            </span>
            <p className="font-mono text-base font-extrabold text-amber-300">
              {formatVirtualPrize(earnedPrize)}
              {nextStep && (
                <span className="ml-2 font-sans text-[11px] font-medium text-slate-300">
                  Next correct: {formatVirtualPrize(nextStep.amount)}
                </span>
              )}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> {safeCorrect} correct
              </span>
              {incorrectCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-red-300">
                  <XCircle className="h-3 w-3" /> {incorrectCount} wrong (₹0)
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
        >
          {expanded ? 'Collapse' : `All ${ladder.length}`}
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <p className="mt-1.5 text-[10px] text-slate-400">
        Only correct answers advance the ladder — wrong &amp; skipped answers add ₹0.
      </p>

      {achievedSafe && (
        <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Safe level unlocked: {formatVirtualPrize(achievedSafe.amount)}
        </p>
      )}
      {!achievedSafe && nextSafeMilestone && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-300/60" /> Next safe level: {formatVirtualPrize(nextSafeMilestone.amount)} ({nextSafeMilestone.questionNumber} correct)
        </p>
      )}

      <div className={`mt-2.5 qb-scroll overflow-y-auto space-y-1 pr-0.5 ${expanded ? 'max-h-56' : ''}`}>
        {displaySteps.map((step) => {
          const isEarned = step.questionNumber <= safeCorrect;
          const isNextTarget = step.questionNumber === safeCorrect + 1;
          return (
            <div
              key={step.questionNumber}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-xs font-semibold ${
                isNextTarget
                  ? 'border border-amber-300/70 bg-gradient-to-r from-amber-500/30 to-amber-600/20 text-amber-100'
                  : isEarned
                  ? 'border border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                  : step.isSafeLevel
                  ? 'border border-amber-400/25 bg-white/5 text-amber-200'
                  : 'text-slate-400'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="font-mono w-8">#{step.questionNumber}</span>
                {step.isSafeLevel && <ShieldCheck className="h-3 w-3 text-amber-300" />}
                {isEarned && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
              </span>
              <span className="font-mono">{formatVirtualPrize(step.amount)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
