import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Lock,
  PauseCircle,
  Volume2,
  VolumeX,
  ArrowLeft,
  Crown,
  User,
  Send,
  BookOpen,
} from 'lucide-react';
import { QuizBondLogo } from '../../components/common/QuizBondLogo';
import { ConnectionBadge } from '../../components/common/ConnectionBadge';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { LiveChatPanel } from '../../components/chat/LiveChatPanel';
import { LifelinesBar } from '../../components/lifelines/LifelinesBar';
import { PrizeLadderPanel } from '../../components/quiz/PrizeLadderPanel';
import { HostControlsBar } from '../../components/quiz/HostControlsBar';
import { FormattedQuestionText } from '../../components/quiz/FormattedQuestionText';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConnectionStatus, useSound } from '../../hooks/useAppHooks';
import {
  activateLifeline,
  endQuizRoom,
  getRoomAnswerKey,
  getRoomQuestion,
  navigateToQuestionOrder,
  pauseOrResumeRoom,
  revealCorrectAnswer,
  setAnswerLock,
  setQuestionVisibility,
  showExplanationForQuestion,
  subscribeToAllRevealedAnswers,
  subscribeToParticipants,
  subscribeToRevealedAnswer,
  subscribeToRoom,
  updateParticipantPresence,
} from '../../services/roomService';
import {
  resetSubmission,
  submitAnswer,
  subscribeToSubmission,
} from '../../services/submissionService';
import {
  OPTION_KEYS,
  type AnswerSubmission,
  type LifelineType,
  type OptionKey,
  type RevealedAnswer,
  type Room,
  type RoomAnswerKey,
  type RoomParticipant,
  type RoomQuestion,
} from '../../types';
import { computeMekPrize, formatVirtualPrize } from '../../utils/scoring';
import { getFirebaseErrorMessage } from '../../utils/validation';

export const LiveQuizPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const { muted, toggleMute, play } = useSound();
  const connection = useConnectionStatus();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [question, setQuestion] = useState<RoomQuestion | null>(null);
  const [answerKey, setAnswerKey] = useState<RoomAnswerKey | null>(null);
  const [submission, setSubmission] = useState<AnswerSubmission | null>(null);
  const [revealed, setRevealed] = useState<RevealedAnswer | null>(null);
  const [allRevealed, setAllRevealed] = useState<RevealedAnswer[]>([]);

  const [draftSelection, setDraftSelection] = useState<OptionKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  const prevQuestionIdRef = useRef<string | null>(null);
  const prevRevealedRef = useRef<boolean>(false);

  const isHost = Boolean(room && user && user.uid === room.hostId);
  const userRole = isHost ? 'host' : 'contestant';

  // Subscribe to room & participants & lifeline requests
  useEffect(() => {
    if (!roomId) return;
    const unsubRoom = subscribeToRoom(
      roomId,
      (data) => {
        setRoom(data);
        setLoading(false);
        if (!data) {
          setError('This room does not exist or you do not have access.');
        } else if (data.status === 'ended') {
          navigate(`/room/${roomId}/results`, { replace: true });
        } else if (data.status === 'waiting') {
          navigate(`/room/${roomId}/waiting`, { replace: true });
        }
      },
      (err) => {
        setError(getFirebaseErrorMessage(err));
        setLoading(false);
      }
    );

    const unsubParticipants = subscribeToParticipants(roomId, setParticipants);
    const unsubAllRevealed = subscribeToAllRevealedAnswers(roomId, setAllRevealed);

    return () => {
      unsubRoom();
      unsubParticipants();
      unsubAllRevealed();
    };
  }, [roomId, navigate]);

  // Update presence
  useEffect(() => {
    if (!roomId || !user || !profile || !room) return;
    const role = user.uid === room.hostId ? 'host' : user.uid === room.contestantId ? 'contestant' : null;
    if (!role) return;
    void updateParticipantPresence(roomId, user.uid, role, profile.displayName, true);
    return () => {
      void updateParticipantPresence(roomId, user.uid, role, profile.displayName, false).catch(() => undefined);
    };
  }, [roomId, user, profile, room?.hostId, room?.contestantId]);

  // Load current question, submission, revealed answer, and (HOST ONLY) private answer key
  useEffect(() => {
    if (!roomId || !room?.currentQuestionId) {
      setQuestion(null);
      setAnswerKey(null);
      setSubmission(null);
      setRevealed(null);
      return;
    }

    const qId = room.currentQuestionId;
    if (prevQuestionIdRef.current !== qId) {
      prevQuestionIdRef.current = qId;
      setDraftSelection(null);
      play('question');
    }

    let active = true;
    getRoomQuestion(roomId, qId)
      .then((q) => {
        if (active) setQuestion(q);
      })
      .catch((err) => {
        console.error('Failed to fetch question:', err);
      });

    if (user?.uid === room.hostId) {
      getRoomAnswerKey(roomId, qId)
        .then((k) => {
          if (active) setAnswerKey(k);
        })
        .catch(() => undefined);
    } else {
      // Contestants never fetch answerKeys — enforced by Firestore Security Rules too.
      setAnswerKey(null);
    }

    const unsubSub = subscribeToSubmission(roomId, qId, (sub) => {
      setSubmission(sub);
      if (sub) setDraftSelection(sub.selectedOption);
    });

    const unsubRev = subscribeToRevealedAnswer(roomId, qId, (rev) => {
      setRevealed(rev);
      if (rev && !prevRevealedRef.current) {
        prevRevealedRef.current = true;
        play(rev.selectedOption ? (rev.isCorrect ? 'correct' : 'incorrect') : 'reveal');
      } else if (!rev) {
        prevRevealedRef.current = false;
      }
    });

    return () => {
      active = false;
      unsubSub();
      unsubRev();
    };
  }, [roomId, room?.currentQuestionId, room?.hostId, user?.uid, play]);

  if (loading) return <LoadingScreen message="Connecting to live quiz arena…" />;

  if (error || !room || !user || !profile) {
    return (
      <div className="qb-stage-bg flex min-h-screen items-center justify-center p-6">
        <div className="qb-card max-w-md rounded-3xl p-8 text-center">
          <h1 className="text-xl font-bold text-red-200">Access Denied or Room Unavailable</h1>
          <p className="mt-2 text-sm text-slate-300">{error || 'Unable to load quiz room.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="qb-btn-gold mt-5 rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const isMember = user.uid === room.hostId || user.uid === room.contestantId;
  if (!isMember) {
    return (
      <div className="qb-stage-bg flex min-h-screen items-center justify-center p-6">
        <div className="qb-card max-w-md rounded-3xl p-8 text-center">
          <h1 className="text-xl font-bold text-red-200">Private Room</h1>
          <p className="mt-2 text-sm text-slate-300">
            This room is restricted to its designated Host and Contestant.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="qb-btn-gold mt-5 rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const contestantOnline = participants.find((p) => p.role === 'contestant')?.online ?? false;
  const hostOnline = participants.find((p) => p.role === 'host')?.online ?? false;

  const progressPct =
    room.totalQuestions > 0
      ? Math.round(((room.currentQuestionOrder + 1) / room.totalQuestions) * 100)
      : 0;

  const eliminatedOptions: OptionKey[] =
    room.currentQuestionId &&
    room.lifelines.fiftyFiftyQuestionId === room.currentQuestionId
      ? room.lifelines.fiftyFiftyEliminated
      : [];

  // MEK / KBC deduction rule: wrong answer drops back to last locked Safe Level (or ₹0)
  const correctRevealedCount = allRevealed.filter(
    (r) => r.selectedOption !== null && r.isCorrect
  ).length;
  const incorrectRevealedCount = allRevealed.filter(
    (r) => r.selectedOption !== null && !r.isCorrect
  ).length;
  const mekState = computeMekPrize(
    allRevealed.map((r) => ({
      answered: r.selectedOption !== null,
      isCorrect: r.isCorrect,
      timestampMs: r.revealedAt ? r.revealedAt.toMillis() : undefined,
      order: r.questionNumber,
    })),
    room.prizeLadder
  );

  const canContestantPick =
    !isHost &&
    room.status === 'active' &&
    room.questionVisible &&
    !room.answerLocked &&
    !room.answerRevealed &&
    !submission?.locked;

  const handleSelectOption = (key: OptionKey) => {
    if (!canContestantPick || eliminatedOptions.includes(key)) return;
    play('select');
    setDraftSelection(key);
  };

  const handleSubmitAnswer = async () => {
    if (!canContestantPick || !draftSelection || !room.currentQuestionId) return;
    setSubmitting(true);
    try {
      await submitAnswer({
        roomId: room.roomId,
        questionId: room.currentQuestionId,
        questionNumber: question?.questionNumber ?? room.currentQuestionNumber,
        userId: user.uid,
        selectedOption: draftSelection,
        lockOnSubmit: true,
      });
      play('lock');
      showToast(`Option ${draftSelection} locked in! Waiting for Host to reveal.`, 'success');
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateLifeline = async (type: LifelineType) => {
    if (!isHost || !room.currentQuestionId) return;
    await runHostAction(async () => {
      await activateLifeline(room, type);
      play('lifeline');
      showToast(
        `Activated ${
          type === 'fiftyFifty'
            ? '50:50'
            : type === 'audiencePoll'
            ? 'Simulated Audience Poll'
            : 'Expert Hint'
        }!`,
        'info'
      );
    });
  };

  const runHostAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const getOptionState = (key: OptionKey): string | undefined => {
    if (revealed) {
      if (key === revealed.correctOption) return 'correct';
      if (revealed.selectedOption === key && key !== revealed.correctOption) return 'incorrect';
    }
    if (eliminatedOptions.includes(key)) return 'eliminated';
    if (submission?.selectedOption === key) return submission.locked || room.answerLocked ? 'locked' : 'selected';
    if (!isHost && draftSelection === key) return 'selected';
    return undefined;
  };

  return (
    <div className="qb-stage-bg flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      {/* Compact Permanent Header */}
      <header className="shrink-0 border-b border-amber-400/25 bg-[#050c22]/95 px-3 py-2.5 sm:px-5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              title="Back to Dashboard"
              aria-label="Back to Dashboard"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:border-amber-400/40 hover:text-amber-200"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="hidden sm:block">
              <QuizBondLogo size="sm" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white sm:text-base">
                {room.quizTitle}
              </h1>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Crown className={`h-3 w-3 ${hostOnline ? 'text-amber-300' : 'text-slate-500'}`} />
                  {room.hostName}
                </span>
                <span className="text-slate-500">vs</span>
                <span className="inline-flex items-center gap-1">
                  <User className={`h-3 w-3 ${contestantOnline ? 'text-emerald-300' : 'text-slate-500'}`} />
                  {room.contestantName || 'Contestant'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-1 font-mono text-xs font-extrabold text-amber-200 md:inline-flex"
              title={`Current prize: ${formatVirtualPrize(mekState.currentPrize)} · Safe level: ${formatVirtualPrize(mekState.safePrize)} (wrong answer drops to safe level)`}
            >
              Prize: {formatVirtualPrize(mekState.currentPrize)}
            </span>
            <span className="rounded-full border border-blue-400/35 bg-blue-500/15 px-2.5 py-1 text-[11px] font-bold uppercase text-blue-100">
              {isHost ? 'Host' : 'Contestant'}
            </span>
            <ConnectionBadge status={connection} compact />
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:text-amber-200"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN SPLIT LAYOUT: Desktop ~65% Quiz / ~35% Chat (always visible!) */}
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:overflow-hidden">
        {/* LEFT: QUIZ SECTION (~65%) */}
        <main className="qb-scroll flex flex-col gap-3 lg:w-[65%] lg:overflow-y-auto lg:pr-1">
          {/* Progress Bar */}
          <div className="qb-card-royal flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <span>
                Question{' '}
                <span className="text-amber-300">
                  {question?.questionNumber ?? room.currentQuestionNumber}
                </span>{' '}
                of {room.totalQuestions}
              </span>
              {room.status === 'paused' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <PauseCircle className="h-3 w-3" /> PAUSED
                </span>
              )}
              {room.answerLocked && !room.answerRevealed && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <Lock className="h-3 w-3" /> LOCKED
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-48">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#040a1d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 via-amber-400 to-yellow-200 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-amber-200">{progressPct}%</span>
            </div>
          </div>

          {/* Lifelines Bar (Host-controlled) */}
          <LifelinesBar
            room={room}
            isHost={isHost}
            busy={busy}
            onActivateLifeline={(type) => void handleActivateLifeline(type)}
          />

          {/* Question & Options Panel */}
          <section className="qb-card rounded-3xl p-4 sm:p-6 animate-qb-enter">
            {room.status === 'paused' && !isHost ? (
              <div className="py-12 text-center">
                <PauseCircle className="mx-auto mb-3 h-12 w-12 text-amber-300" />
                <h2 className="text-xl font-bold text-white">Quiz Paused by Host</h2>
                <p className="mt-1 text-sm text-slate-300">
                  Take a breath! You can still chat while waiting to resume.
                </p>
              </div>
            ) : !room.questionVisible && !isHost ? (
              <div className="py-12 text-center">
                <h2 className="text-xl font-bold text-amber-200">Question Coming Up…</h2>
                <p className="mt-1 text-sm text-slate-300">
                  Waiting for <strong className="text-white">{room.hostName}</strong> to display the question.
                </p>
              </div>
            ) : question ? (
              <>
                {!room.questionVisible && isHost && (
                  <p className="mb-3 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200">
                    Hidden from Contestant — click &ldquo;Show Question&rdquo; when ready.
                  </p>
                )}

                <div className="rounded-2xl border-2 border-amber-400/50 bg-gradient-to-b from-[#0d2159] to-[#08153d] p-4 sm:p-6 shadow-[0_0_32px_rgba(37,99,235,0.22)]">
                  <FormattedQuestionText text={question.questionText} />
                </div>

                {/* Four Large Answer Options */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {OPTION_KEYS.map((key) => {
                    const state = getOptionState(key);
                    const isEliminated = eliminatedOptions.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        data-state={state}
                        disabled={!canContestantPick || isEliminated}
                        onClick={() => handleSelectOption(key)}
                        className="qb-option-btn focus:outline-none focus:ring-2 focus:ring-amber-300"
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
                            state === 'correct'
                              ? 'bg-emerald-400 text-[#050c22]'
                              : state === 'incorrect'
                              ? 'bg-red-400 text-[#050c22]'
                              : 'bg-amber-400/20 text-amber-300'
                          }`}
                        >
                          {key}
                        </span>
                        <span className="flex-1 text-sm font-semibold sm:text-base">
                          {question.options[key]}
                        </span>
                        {state === 'correct' && (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                        )}
                        {state === 'incorrect' && (
                          <XCircle className="h-5 w-5 shrink-0 text-red-300" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Contestant Submission Controls */}
                {!isHost && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    {submission ? (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-2.5 text-sm font-semibold text-amber-100">
                        <Lock className="h-4 w-4 text-amber-300" />
                        <span>
                          Submitted: <strong>Option {submission.selectedOption}</strong>.{' '}
                          {revealed ? 'Answer revealed above.' : 'Waiting for Host to reveal…'}
                        </span>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-slate-300">
                          {draftSelection
                            ? `Selected Option ${draftSelection}. You can change it before submitting.`
                            : 'Select one option (A, B, C, or D), then submit to lock it in.'}
                        </p>
                        <button
                          type="button"
                          disabled={!draftSelection || submitting || !canContestantPick}
                          onClick={handleSubmitAnswer}
                          className="qb-btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-extrabold"
                        >
                          <Send className="h-4 w-4" />
                          {submitting ? 'Submitting…' : 'Submit Answer'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Revealed Answer Banner */}
                {revealed && (
                  <div
                    role="status"
                    className={`mt-4 rounded-2xl border p-4 animate-qb-enter ${
                      revealed.selectedOption
                        ? revealed.isCorrect
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                          : 'border-red-400/50 bg-red-500/15 text-red-100'
                        : 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      {revealed.selectedOption ? (
                        revealed.isCorrect ? (
                          <>
                            <CheckCircle2 className="h-5 w-5 text-emerald-300" />
                            Correct Answer! Option {revealed.correctOption}
                          </>
                        ) : (
                          <>
                            <XCircle className="h-5 w-5 shrink-0 text-red-300" />
                            <span>
                              Incorrect — Correct Answer is Option {revealed.correctOption}
                              {mekState.droppedAmount > 0 && (
                                <span className="ml-2 inline-block rounded-md bg-red-500/30 px-2 py-0.5 text-xs font-bold text-red-100">
                                  −{formatVirtualPrize(mekState.droppedAmount)} (dropped to {formatVirtualPrize(mekState.safePrize)})
                                </span>
                              )}
                            </span>
                          </>
                        )
                      ) : (
                        <>Correct Answer is Option {revealed.correctOption} (No answer submitted)</>
                      )}
                    </div>

                    {revealed.showExplanation && revealed.explanation && (
                      <p className="mt-2 flex items-start gap-2 border-t border-white/10 pt-2 text-sm text-slate-100">
                        <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>{revealed.explanation}</span>
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="py-10 text-center text-sm text-slate-300">Loading question…</p>
            )}
          </section>

          {/* Host Controls */}
          {isHost && (
            <HostControlsBar
              room={room}
              submission={submission}
              answerKey={answerKey}
              busy={busy}
              onToggleQuestionVisible={() =>
                void runHostAction(() =>
                  setQuestionVisibility(room.roomId, !room.questionVisible)
                )
              }
              onTogglePause={() =>
                void runHostAction(() =>
                  pauseOrResumeRoom(
                    room.roomId,
                    room.roomCode,
                    room.status === 'paused' ? 'active' : 'paused'
                  )
                )
              }
              onToggleLock={() =>
                void runHostAction(() =>
                  setAnswerLock(room.roomId, room.currentQuestionId, !room.answerLocked)
                )
              }
              onResetSubmission={() =>
                room.currentQuestionId &&
                void runHostAction(() => resetSubmission(room.roomId, room.currentQuestionId!))
              }
              onRevealAnswer={() =>
                room.currentQuestionId &&
                void runHostAction(async () => {
                  await revealCorrectAnswer({
                    roomId: room.roomId,
                    questionId: room.currentQuestionId!,
                    questionNumber: question?.questionNumber ?? room.currentQuestionNumber,
                    selectedOption: submission?.selectedOption ?? null,
                    includeExplanation: false,
                  });
                  play('reveal');
                })
              }
              onShowExplanation={() =>
                room.currentQuestionId &&
                void runHostAction(() =>
                  showExplanationForQuestion(room.roomId, room.currentQuestionId!)
                )
              }
              onPrev={() =>
                void runHostAction(() =>
                  navigateToQuestionOrder(room, room.currentQuestionOrder - 1, false)
                )
              }
              onSkip={() =>
                void runHostAction(() =>
                  navigateToQuestionOrder(room, room.currentQuestionOrder + 1, true)
                )
              }
              onNext={() =>
                void runHostAction(() =>
                  navigateToQuestionOrder(room, room.currentQuestionOrder + 1, false)
                )
              }
              onEndQuizRequest={() => setConfirmEndOpen(true)}
            />
          )}

          {/* Virtual Prize Ladder (MEK wrong-answer drop to safe level) */}
          <PrizeLadderPanel
            ladder={room.prizeLadder}
            mekState={mekState}
            correctCount={correctRevealedCount}
            incorrectCount={incorrectRevealedCount}
          />
        </main>

        {/* RIGHT: PERMANENT INTEGRATED REAL-TIME CHAT (~35% desktop, directly below on mobile) */}
        <LiveChatPanel
          roomId={room.roomId}
          userId={user.uid}
          userName={profile.displayName}
          userRole={userRole}
          currentQuestionId={room.currentQuestionId}
          currentQuestionNumber={question?.questionNumber ?? room.currentQuestionNumber}
          className="h-[460px] lg:h-full lg:w-[35%]"
        />
      </div>

      {/* Confirm End Quiz Dialog */}
      <ConfirmDialog
        open={confirmEndOpen}
        title="End Live Quiz?"
        description="Ending the quiz finalizes scores, reveals all answers and explanations for review, and locks this room permanently. This action cannot be undone."
        confirmLabel="End Quiz & Show Results"
        danger
        loading={busy}
        onConfirm={() => {
          void runHostAction(async () => {
            await endQuizRoom(room);
            setConfirmEndOpen(false);
            showToast('Quiz completed! Results saved to history.', 'success');
            navigate(`/room/${room.roomId}/results`, { replace: true });
          });
        }}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
};
