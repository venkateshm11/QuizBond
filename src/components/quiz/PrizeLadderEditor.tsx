import React from 'react';
import { ShieldCheck, RotateCcw } from 'lucide-react';
import type { PrizeStep } from '../../types';
import { formatVirtualPrize, generatePrizeLadder } from '../../utils/scoring';

interface PrizeLadderEditorProps {
  totalQuestions: number;
  ladder: PrizeStep[];
  onChange: (next: PrizeStep[]) => void;
}

export const PrizeLadderEditor: React.FC<PrizeLadderEditorProps> = ({
  totalQuestions,
  ladder,
  onChange,
}) => {
  const effectiveLadder =
    ladder.length === totalQuestions ? ladder : generatePrizeLadder(Math.max(1, totalQuestions));

  const updateAmount = (idx: number, raw: string) => {
    const num = Math.max(0, parseInt(raw.replace(/[^\d]/g, ''), 10) || 0);
    const next = effectiveLadder.map((step, i) =>
      i === idx ? { ...step, amount: num } : step
    );
    onChange(next);
  };

  const toggleSafe = (idx: number) => {
    const next = effectiveLadder.map((step, i) =>
      i === idx ? { ...step, isSafeLevel: !step.isSafeLevel } : step
    );
    onChange(next);
  };

  return (
    <div className="qb-card-royal rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-amber-200">Virtual Prize Ladder (No Real Money)</h3>
          <p className="text-xs text-slate-300">
            Configure virtual points for all {effectiveLadder.length} question(s) and mark safe milestones.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(generatePrizeLadder(Math.max(1, totalQuestions)))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Auto-Scale
        </button>
      </div>

      <div className="qb-scroll max-h-72 overflow-y-auto space-y-1.5 pr-1">
        {effectiveLadder.map((step, idx) => (
          <div
            key={step.questionNumber}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-xs ${
              step.isSafeLevel
                ? 'border-amber-400/50 bg-amber-500/12'
                : 'border-white/10 bg-[#060f2b]/70'
            }`}
          >
            <span className="w-10 shrink-0 font-bold text-slate-300">Q{step.questionNumber}</span>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`Virtual prize for question ${step.questionNumber}`}
              value={String(step.amount)}
              onChange={(e) => updateAmount(idx, e.target.value)}
              className="w-32 rounded-lg border border-blue-400/25 bg-[#040a1d] px-2.5 py-1 font-mono text-amber-200 outline-none focus:border-amber-400"
            />
            <span className="hidden flex-1 text-slate-400 sm:inline">
              {formatVirtualPrize(step.amount)}
            </span>
            <button
              type="button"
              onClick={() => toggleSafe(idx)}
              className={`ml-auto inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                step.isSafeLevel
                  ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                  : 'border-slate-600/50 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {step.isSafeLevel ? 'Safe' : 'Mark Safe'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
