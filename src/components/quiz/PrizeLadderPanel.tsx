import React, { useState } from 'react';
import {
  Trophy,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  TrendingDown,
} from 'lucide-react';
import type { PrizeStep } from '../../types';
import { formatVirtualPrize, type MekPrizeState } from '../../utils/scoring';

interface PrizeLadderPanelProps {
  ladder: PrizeStep[];
  mekState: MekPrizeState;
  correctCount: number;
  incorrectCount: number;
}

export const PrizeLadderPanel: React.FC<PrizeLadderPanelProps> = ({
  ladder,
  mekState,
  correctCount,
  incorrectCount,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!ladder || ladder.length === 0) return null;

  const heldStep = mekState.currentStepIndex;
  const nextStepIdx = heldStep;
  const nextStep = nextStepIdx < ladder.length ? ladder[nextStepIdx] : null;
  const nextSafeMilestone =
    ladder.find((s) => s.isSafeLevel && s.questionNumber > mekState.safeStepNumber) ?? null;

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
              Current Virtual Prize
            </span>
            <p className="font-mono text-base font-extrabold text-amber-300">
              {formatVirtualPrize(mekState.currentPrize)}
              {nextStep && (
                <span className="ml-2 font-sans text-[11px] font-medium text-slate-300">
                  Next correct: {formatVirtualPrize(nextStep.amount)}
                </span>
              )}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> {correctCount} correct
              </span>
              {incorrectCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-red-300">
                  <XCircle className="h-3 w-3" /> {incorrectCount} wrong
                </span>
              )}
              {mekState.totalLostAmount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                  <TrendingDown className="h-3 w-3" /> Lost {formatVirtualPrize(mekState.totalLostAmount)}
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
        MEK rule: Correct answers climb the ladder. A wrong answer drops your prize back to the last locked Safe Level (or ₹0).
      </p>

      {mekState.safePrize > 0 ? (
        <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Safe level locked: {formatVirtualPrize(mekState.safePrize)} (guaranteed minimum)
        </p>
      ) : (
        nextSafeMilestone && (
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-300/60" /> First safe level: {formatVirtualPrize(nextSafeMilestone.amount)} (rung #{nextSafeMilestone.questionNumber})
          </p>
        )
      )}

      <div className={`mt-2.5 qb-scroll overflow-y-auto space-y-1 pr-0.5 ${expanded ? 'max-h-56' : ''}`}>
        {displaySteps.map((step) => {
          const isHeld = step.questionNumber <= heldStep;
          const isNextTarget = step.questionNumber === heldStep + 1;
          const isLockedSafe = step.isSafeLevel && step.questionNumber <= mekState.safeStepNumber;
          return (
            <div
              key={step.questionNumber}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-xs font-semibold ${
                isNextTarget
                  ? 'border border-amber-300/70 bg-gradient-to-r from-amber-500/30 to-amber-600/20 text-amber-100'
                  : isLockedSafe
                  ? 'border border-emerald-300/50 bg-emerald-500/18 text-emerald-100'
                  : isHeld
                  ? 'border border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                  : step.isSafeLevel
                  ? 'border border-amber-400/25 bg-white/5 text-amber-200'
                  : 'text-slate-400'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="font-mono w-8">#{step.questionNumber}</span>
                {step.isSafeLevel && (
                  <ShieldCheck
                    className={`h-3 w-3 ${isLockedSafe ? 'text-emerald-300' : 'text-amber-300'}`}
                  />
                )}
                {isHeld && !isLockedSafe && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
              </span>
              <span className="font-mono">{formatVirtualPrize(step.amount)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
