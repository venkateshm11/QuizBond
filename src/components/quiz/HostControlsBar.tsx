import React from 'react';
import {
  Eye,
  EyeOff,
  Pause,
  Play,
  Lock,
  Unlock,
  CheckCircle2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Square,
  RotateCcw,
} from 'lucide-react';
import type { AnswerSubmission, Room, RoomAnswerKey } from '../../types';

interface HostControlsBarProps {
  room: Room;
  submission: AnswerSubmission | null;
  answerKey: RoomAnswerKey | null;
  busy: boolean;
  onToggleQuestionVisible: () => void;
  onTogglePause: () => void;
  onToggleLock: () => void;
  onResetSubmission: () => void;
  onRevealAnswer: () => void;
  onShowExplanation: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onNext: () => void;
  onEndQuizRequest: () => void;
}

export const HostControlsBar: React.FC<HostControlsBarProps> = ({
  room,
  submission,
  answerKey,
  busy,
  onToggleQuestionVisible,
  onTogglePause,
  onToggleLock,
  onResetSubmission,
  onRevealAnswer,
  onShowExplanation,
  onPrev,
  onSkip,
  onNext,
  onEndQuizRequest,
}) => {
  const isPaused = room.status === 'paused';
  const hasPrev = room.currentQuestionOrder > 0;
  const hasNext = room.currentQuestionOrder < room.questionOrderIds.length - 1;
  const contestantIsCorrect =
    submission && answerKey ? submission.selectedOption === answerKey.correctOption : null;

  return (
    <div className="qb-card rounded-2xl border-amber-400/35 p-4 space-y-3">
      {/* Host Live Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-400/25 bg-[#050d26]/90 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold uppercase tracking-wider text-amber-300">Host Panel</span>
          <span className="text-slate-300">
            Status:{' '}
            <strong className={isPaused ? 'text-amber-300' : 'text-emerald-300'}>
              {room.status.toUpperCase()}
            </strong>
          </span>
          <span className="text-slate-300">
            Submission:{' '}
            {submission ? (
              <strong className="text-amber-200">
                Option {submission.selectedOption}
                {contestantIsCorrect !== null && (
                  <span className={contestantIsCorrect ? ' text-emerald-300' : ' text-red-300'}>
                    {' '}({contestantIsCorrect ? 'CORRECT' : 'WRONG'})
                  </span>
                )}
              </strong>
            ) : (
              <strong className="text-slate-400">Waiting…</strong>
            )}
          </span>
          {answerKey && (
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono font-bold text-emerald-300">
              Key: {answerKey.correctOption}
            </span>
          )}
        </div>
        {submission && !room.answerRevealed && (
          <button
            type="button"
            disabled={busy}
            onClick={onResetSubmission}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> Reset Answer
          </button>
        )}
      </div>

      {/* Control Buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onToggleQuestionVisible}
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-500/15 px-3 py-2 text-xs font-bold text-blue-100 hover:bg-blue-500/25 disabled:opacity-45"
        >
          {room.questionVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {room.questionVisible ? 'Hide Q' : 'Show Question'}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onTogglePause}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-45"
        >
          {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          {isPaused ? 'Resume Quiz' : 'Pause Quiz'}
        </button>

        <button
          type="button"
          disabled={busy || room.answerRevealed}
          onClick={onToggleLock}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-45"
        >
          {room.answerLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {room.answerLocked ? 'Unlock Answer' : 'Lock Answer'}
        </button>

        <button
          type="button"
          disabled={busy || room.answerRevealed}
          onClick={onRevealAnswer}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-45"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Reveal Correct Answer
        </button>

        <button
          type="button"
          disabled={busy || !room.answerRevealed || room.explanationVisible}
          onClick={onShowExplanation}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-45"
        >
          <BookOpen className="h-3.5 w-3.5" />
          Show Explanation
        </button>

        <div className="flex flex-wrap gap-2 ml-auto">
          <button
            type="button"
            disabled={busy || !hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>

          <button
            type="button"
            disabled={busy || !hasNext || room.answerRevealed}
            onClick={onSkip}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 disabled:opacity-35"
          >
            <SkipForward className="h-3.5 w-3.5" /> Skip
          </button>

          <button
            type="button"
            disabled={busy || !hasNext}
            onClick={onNext}
            className="qb-btn-gold inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            Next Question <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onEndQuizRequest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-600/25 px-3.5 py-2 text-xs font-bold text-red-100 hover:bg-red-600/40 disabled:opacity-45"
          >
            <Square className="h-3 w-3 fill-current" /> End Quiz
          </button>
        </div>
      </div>
    </div>
  );
};
