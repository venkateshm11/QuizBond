import React from 'react';
import { Split, BarChart3, Lightbulb, Minus, Plus } from 'lucide-react';
import type { LifelineLimits } from '../../types';

interface LifelineLimitsEditorProps {
  limits: LifelineLimits;
  disabled?: boolean;
  onChange: (next: LifelineLimits) => void;
  compact?: boolean;
}

const MAX_LIMIT = 50;

function clampLimit(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(MAX_LIMIT, Math.floor(v)));
}

export const LifelineLimitsEditor: React.FC<LifelineLimitsEditorProps> = ({
  limits,
  disabled = false,
  onChange,
  compact = false,
}) => {
  const items: Array<{
    key: keyof LifelineLimits;
    label: string;
    description: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      key: 'fiftyFifty',
      label: '50:50',
      description: 'Eliminate two incorrect options',
      Icon: Split,
    },
    {
      key: 'audiencePoll',
      label: 'Audience Poll',
      description: 'Simulated poll chart distribution',
      Icon: BarChart3,
    },
    {
      key: 'expertHint',
      label: 'Expert Hint',
      description: 'Show a clue without revealing the answer',
      Icon: Lightbulb,
    },
  ];

  const applyPreset = (value: number) => {
    onChange({
      fiftyFifty: value,
      audiencePoll: value,
      expertHint: value,
    });
  };

  const updateKey = (key: keyof LifelineLimits, value: number) => {
    onChange({ ...limits, [key]: clampLimit(value) });
  };

  return (
    <div className={`space-y-3 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-amber-200/90">
            Uses Allowed Per Quiz (Host-Controlled)
          </span>
          {!compact && (
            <span className="text-xs text-slate-400">
              Set how many times each lifeline can be activated across the entire quiz (0–{MAX_LIMIT}).
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[1, 2, 3, 5].map((preset) => {
            const isActive =
              limits.fiftyFifty === preset &&
              limits.audiencePoll === preset &&
              limits.expertHint === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={disabled}
                onClick={() => applyPreset(preset)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  isActive
                    ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:border-amber-400/40 hover:text-amber-200'
                }`}
              >
                {preset} each
              </button>
            );
          })}
        </div>
      </div>

      <div className={compact ? 'space-y-2' : 'grid gap-3 sm:grid-cols-3'}>
        {items.map((item) => {
          const val = limits[item.key];
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-blue-400/25 bg-[#060f2b]/80 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <item.Icon className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  {item.label}
                </span>
                {!compact && (
                  <span className="mt-0.5 block text-[11px] text-slate-400">
                    {item.description}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={disabled || val <= 0}
                  onClick={() => updateKey(item.key, val - 1)}
                  aria-label={`Decrease ${item.label} uses`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-30"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  max={MAX_LIMIT}
                  value={val}
                  disabled={disabled}
                  onChange={(e) => updateKey(item.key, parseInt(e.target.value, 10) || 0)}
                  aria-label={`${item.label} uses allowed`}
                  className="h-8 w-12 rounded-lg border border-blue-400/30 bg-[#040a1d] text-center font-mono text-sm font-bold text-amber-200 outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  disabled={disabled || val >= MAX_LIMIT}
                  onClick={() => updateKey(item.key, val + 1)}
                  aria-label={`Increase ${item.label} uses`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-30"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
