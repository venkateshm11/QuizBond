import React from 'react';
import { Split, BarChart3, Lightbulb, Lock, Crown } from 'lucide-react';
import { OPTION_KEYS, type LifelineType, type Room } from '../../types';

interface LifelinesBarProps {
  room: Room;
  isHost: boolean;
  busy?: boolean;
  onActivateLifeline: (type: LifelineType) => void;
}

export const LifelinesBar: React.FC<LifelinesBarProps> = ({
  room,
  isHost,
  busy = false,
  onActivateLifeline,
}) => {
  if (!room.lifelinesEnabled || room.strictMode) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {room.strictMode ? 'Strict Exam Mode — Lifelines Disabled' : 'Lifelines Disabled by Host'}
      </div>
    );
  }

  const ll = room.lifelines;
  const activeQ = room.currentQuestionId;
  const canHostActivate =
    isHost &&
    !busy &&
    room.status === 'active' &&
    room.questionVisible &&
    !room.answerRevealed &&
    Boolean(activeQ);

  const items: Array<{
    type: LifelineType;
    label: string;
    usedCount: number;
    limit: number;
    activeOnCurrentQ: boolean;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      type: 'fiftyFifty',
      label: '50:50',
      usedCount: ll.fiftyFiftyUsedCount,
      limit: ll.fiftyFiftyLimit,
      activeOnCurrentQ: Boolean(activeQ && ll.fiftyFiftyQuestionId === activeQ),
      Icon: Split,
    },
    {
      type: 'audiencePoll',
      label: 'Audience Poll',
      usedCount: ll.audiencePollUsedCount,
      limit: ll.audiencePollLimit,
      activeOnCurrentQ: Boolean(activeQ && ll.audiencePollQuestionId === activeQ),
      Icon: BarChart3,
    },
    {
      type: 'expertHint',
      label: 'Expert Hint',
      usedCount: ll.expertHintUsedCount,
      limit: ll.expertHintLimit,
      activeOnCurrentQ: Boolean(activeQ && ll.expertHintQuestionId === activeQ),
      Icon: Lightbulb,
    },
  ];

  const showPoll = Boolean(
    activeQ && ll.audiencePollQuestionId === activeQ && ll.audiencePollData
  );
  const showHint = Boolean(
    activeQ && ll.expertHintQuestionId === activeQ && ll.expertHintText
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
          {isHost && <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />}
          Lifelines:
        </span>

        {items.map((item) => {
          const remaining = Math.max(0, item.limit - item.usedCount);
          const exhausted = remaining === 0;
          const countLabel = item.limit === 0 ? 'Off' : `${remaining}/${item.limit}`;

          if (isHost) {
            return (
              <button
                key={item.type}
                type="button"
                disabled={!canHostActivate || exhausted || item.activeOnCurrentQ}
                onClick={() => onActivateLifeline(item.type)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  item.activeOnCurrentQ
                    ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100 cursor-default'
                    : exhausted
                    ? 'border-slate-600/40 bg-slate-800/60 text-slate-500 line-through cursor-not-allowed'
                    : 'border-amber-400/55 bg-amber-500/18 text-amber-200 hover:bg-amber-500/30 disabled:opacity-45'
                }`}
                title={
                  item.limit === 0
                    ? `${item.label} disabled for this room`
                    : item.activeOnCurrentQ
                    ? `${item.label} is already active on this question`
                    : exhausted
                    ? `No ${item.label} uses remaining (${item.usedCount}/${item.limit} used)`
                    : `Host control: click to trigger ${item.label} (${remaining} of ${item.limit} left)`
                }
              >
                <item.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
                <span
                  className={`ml-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                    item.activeOnCurrentQ
                      ? 'bg-emerald-400/25 text-emerald-100'
                      : exhausted
                      ? 'bg-slate-700/70 text-slate-400'
                      : 'bg-amber-400/20 text-amber-100'
                  }`}
                >
                  {item.activeOnCurrentQ ? 'Active' : countLabel}
                </span>
              </button>
            );
          }

          // Contestant: read-only status indicator (Host controls activation)
          return (
            <span
              key={item.type}
              aria-label={`${item.label}: ${remaining} of ${item.limit} remaining`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                item.activeOnCurrentQ
                  ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100'
                  : exhausted
                  ? 'border-slate-600/40 bg-slate-800/60 text-slate-500 line-through'
                  : 'border-blue-400/30 bg-blue-500/10 text-blue-100'
              }`}
              title={
                exhausted
                  ? `${item.label}: no uses left`
                  : `${item.label}: ${remaining} of ${item.limit} left — ask your Host in chat to activate`
              }
            >
              <item.Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
              <span className="ml-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                {item.activeOnCurrentQ ? 'Active' : countLabel}
              </span>
            </span>
          );
        })}

        {!isHost && (
          <span className="text-[11px] text-slate-400">
            (Host controlled — ask in chat to use)
          </span>
        )}
      </div>

      {/* Active Simulated Audience Poll Display */}
      {showPoll && ll.audiencePollData && (
        <div className="rounded-2xl border border-blue-400/35 bg-[#071640]/90 p-3.5 animate-qb-enter">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-blue-200">
              <BarChart3 className="h-4 w-4 text-amber-300" />
              Simulated Audience Poll
            </span>
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              Simulated — not a real vote
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {OPTION_KEYS.map((key) => {
              const pct = ll.audiencePollData?.[key] ?? 0;
              return (
                <div key={key} className="flex flex-col items-center">
                  <span className="mb-1 text-xs font-bold text-amber-200">{pct}%</span>
                  <div className="flex h-16 w-full items-end rounded-lg bg-[#040a1d] p-1">
                    <div
                      className="w-full rounded-md bg-gradient-to-t from-blue-600 via-blue-400 to-amber-300 transition-all duration-500"
                      style={{ height: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <span className="mt-1 text-xs font-extrabold text-white">{key}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Expert Hint Display */}
      {showHint && (
        <div className="rounded-2xl border border-amber-400/45 bg-amber-500/12 p-3.5 text-sm text-amber-100 animate-qb-enter">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Lightbulb className="h-4 w-4" /> Expert Hint
          </div>
          <p className="leading-snug">{ll.expertHintText}</p>
        </div>
      )}
    </div>
  );
};
