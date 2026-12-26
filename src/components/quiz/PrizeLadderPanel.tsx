import React, { useState } from 'react';
import { Trophy, ShieldCheck, ChevronDown, ChevronUp } from 'lucide-react';
import type { PrizeStep } from '../../types';
import { formatVirtualPrize } from '../../utils/scoring';

interface PrizeLadderPanelProps {
  ladder: PrizeStep[];
  currentQuestionNumber: number;
  currentOrder: number;
}

export const PrizeLadderPanel: React.FC<PrizeLadderPanelProps> = ({
  ladder,
  currentOrder,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!ladder || ladder.length === 0) return null;

  const currentIdx = Math.max(0, Math.min(currentOrder, ladder.length - 1));
  const currentStep = ladder[currentIdx];
  const nextMilestone = ladder.find((s, i) => i > currentIdx && s.isSafeLevel) ?? ladder[ladder.length - 1];
  const previousSafe = [...ladder]
    .reverse()
    .find((s, revIdx) => {
      const idx = ladder.length - 1 - revIdx;
      return idx < currentIdx && s.isSafeLevel;
    });

  // Compact window around current step when collapsed
  const start = Math.max(0, currentIdx - 2);
  const end = Math.min(ladder.length, currentIdx + 4);
  const displaySteps = expanded ? [...ladder].reverse() : ladder.slice(start, end).reverse();

  return (
    <div className="qb-card-royal rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
              Virtual Prize Ladder
            </span>
            <p className="text-sm font-extrabold text-amber-300">
              {currentStep ? formatVirtualPrize(currentStep.amount) : '—'}
              {nextMilestone && nextMilestone.questionNumber !== currentStep?.questionNumber && (
                <span className="ml-2 text-[11px] font-medium text-slate-300">
                  Next milestone: {formatVirtualPrize(nextMilestone.amount)} (Q{nextMilestone.questionNumber})
                </span>
              )}
            </p>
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

      {previousSafe && (
        <p className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Safe level passed: {formatVirtualPrize(previousSafe.amount)}
        </p>
      )}

      <div className={`mt-2.5 qb-scroll overflow-y-auto space-y-1 pr-0.5 ${expanded ? 'max-h-56' : ''}`}>
        {displaySteps.map((step) => {
          const isCurrent = step.questionNumber === currentStep?.questionNumber;
          const isPassed = currentStep && step.questionNumber < currentStep.questionNumber;
          return (
            <div
              key={step.questionNumber}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-xs font-semibold ${
                isCurrent
                  ? 'border border-amber-300/70 bg-gradient-to-r from-amber-500/30 to-amber-600/20 text-amber-100'
                  : step.isSafeLevel
                  ? 'border border-amber-400/25 bg-white/5 text-amber-200'
                  : isPassed
                  ? 'text-emerald-300/80'
                  : 'text-slate-400'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="font-mono w-8">Q{step.questionNumber}</span>
                {step.isSafeLevel && <ShieldCheck className="h-3 w-3 text-amber-300" />}
              </span>
              <span className="font-mono">{formatVirtualPrize(step.amount)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
