import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Trophy,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  Target,
  ArrowLeft,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { LiveChatPanel } from '../../components/chat/LiveChatPanel';
import { FormattedQuestionText } from '../../components/quiz/FormattedQuestionText';
import { useAuth } from '../../context/AuthContext';
import {
  getAllRevealedAnswers,
  getAllRoomQuestions,
  subscribeToRoomResults,
} from '../../services/roomService';
import {
  OPTION_KEYS,
  type QuizResult,
  type RevealedAnswer,
  type RoomQuestion,
} from '../../types';
import { formatVirtualPrize } from '../../utils/scoring';
import { formatDuration, formatShortDate, getFirebaseErrorMessage } from '../../utils/validation';

export const ResultsPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [result, setResult] = useState<QuizResult | null>(null);
  const [questions, setQuestions] = useState<RoomQuestion[]>([]);
  const [revealedMap, setRevealedMap] = useState<Record<string, RevealedAnswer>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showChat, setShowChat] = useState(false);

  useEffect(() => {
    if (!roomId || !user) return;
    let active = true;
    setLoading(true);
    setError('');

    // Load questions & revealed answers for the review list
    Promise.all([getAllRoomQuestions(roomId), getAllRevealedAnswers(roomId)])
      .then(([qs, rev]) => {
        if (!active) return;
        setQuestions(qs);
        setRevealedMap(rev);
      })
      .catch((err) => {
        if (active) setError(getFirebaseErrorMessage(err));
      });

    // Live-subscribe to results so even an instant redirect never flashes "Unavailable"
    const unsub = subscribeToRoomResults(
      roomId,
      user.uid,
      (res) => {
        if (!active) return;
        if (res) {
          setResult(res);
          setLoading(false);
          setError('');
          // Refresh revealed answers once results arrive so every explanation shows up
          getAllRevealedAnswers(roomId)
            .then((rev) => {
              if (active) setRevealedMap(rev);
            })
            .catch(() => undefined);
        }
      },
      (err) => {
        if (active) {
          setError(getFirebaseErrorMessage(err));
          setLoading(false);
        }
      }
    );

    // Fallback timeout only if results genuinely never appear (e.g. room wasn't ended properly)
    const timeoutId = window.setTimeout(() => {
      if (active) {
        setLoading(false);
        setError((prev) => prev || 'Results are not available yet for this room.');
      }
    }, 8000);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      unsub();
    };
  }, [roomId, user]);

  if (loading) return <LoadingScreen message="Finalizing your results…" />;

  if (error || !result || !user || !profile || !roomId) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md py-12 text-center">
          <div className="qb-card rounded-3xl p-8">
            <h1 className="text-xl font-bold text-amber-200">Results Unavailable</h1>
            <p className="mt-2 text-sm text-slate-300">{error || 'Unable to load quiz results.'}</p>
            <Link to="/" className="qb-btn-gold mt-5 inline-block rounded-xl px-5 py-2.5 text-sm font-bold">
              Back to Dashboard
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6 animate-qb-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </button>
          <button
            type="button"
            onClick={() => setShowChat((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-400/40 bg-blue-500/15 px-4 py-2 text-xs font-bold text-blue-100 hover:bg-blue-500/25"
          >
            <MessageSquare className="h-4 w-4 text-amber-300" />
            {showChat ? 'Hide Chat History' : 'View Chat History'}
            {showChat ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* Hero Trophy Summary */}
        <section className="qb-card relative overflow-hidden rounded-3xl p-6 sm:p-8 text-center">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-amber-400/15 to-transparent" />
          <div className="relative">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/60 bg-gradient-to-br from-amber-400/25 to-amber-700/25 text-amber-300 shadow-lg shadow-amber-900/30">
              <Trophy className="h-9 w-9" aria-hidden="true" />
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-200/80">
              Quiz Completed &bull; {formatShortDate(result.endedAt?.toDate() ?? null)}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-4xl">
              {result.quizTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Host: <strong className="text-white">{result.hostName}</strong> &bull; Contestant:{' '}
              <strong className="text-white">{result.contestantName || '—'}</strong>
            </p>

            <div className="mt-5 inline-flex flex-col items-center rounded-2xl border border-amber-400/50 bg-[#050d26]/90 px-8 py-4">
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-200/80">
                Virtual Prize Achieved
              </span>
              <span className="mt-1 font-mono text-3xl font-extrabold qb-gold-text sm:text-4xl">
                {formatVirtualPrize(result.virtualPrize)}
              </span>
              <span className="mt-0.5 text-[10px] text-slate-400">Virtual points only</span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Total Questions', val: result.totalQuestions, color: 'text-white', Icon: BookOpen },
                { label: 'Correct', val: result.correctAnswers, color: 'text-emerald-300', Icon: CheckCircle2 },
                { label: 'Incorrect', val: result.incorrectAnswers, color: 'text-red-300', Icon: XCircle },
                { label: 'Unanswered', val: result.unansweredQuestions, color: 'text-amber-300', Icon: MinusCircle },
                { label: 'Accuracy', val: `${result.accuracy}%`, color: 'text-yellow-200', Icon: Target },
                { label: 'Time Taken', val: formatDuration(result.durationSeconds), color: 'text-blue-200', Icon: Clock },
              ].map((stat) => (
                <div key={stat.label} className="qb-card-royal rounded-2xl p-3">
                  <stat.Icon className={`mx-auto mb-1 h-4 w-4 ${stat.color}`} aria-hidden="true" />
                  <p className={`text-lg font-extrabold ${stat.color}`}>{stat.val}</p>
                  <p className="text-[11px] text-slate-400">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Optional Archived Chat Panel */}
        {showChat && (
          <section className="animate-qb-enter">
            <LiveChatPanel
              roomId={roomId}
              userId={user.uid}
              userName={profile.displayName}
              userRole={result.role}
              currentQuestionId={null}
              currentQuestionNumber={null}
              className="h-[440px]"
            />
          </section>
        )}

        {/* Question-by-Question Review */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white">Question-by-Question Review</h2>

          {questions.map((q) => {
            const rev = revealedMap[q.id];
            const selected = rev?.selectedOption ?? null;
            const correct = rev?.correctOption ?? null;
            const isCorrect = selected !== null && correct !== null && selected === correct;
            const unanswered = selected === null;

            return (
              <article
                key={q.id}
                className={`qb-card rounded-2xl p-5 ${
                  unanswered
                    ? 'border-amber-400/35'
                    : isCorrect
                    ? 'border-emerald-400/45'
                    : 'border-red-400/45'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-amber-200">
                    Question {q.questionNumber}
                  </span>
                  {unanswered ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
                      <MinusCircle className="h-3.5 w-3.5" /> Unanswered
                    </span>
                  ) : isCorrect ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold text-red-200">
                      <XCircle className="h-3.5 w-3.5" /> Incorrect
                    </span>
                  )}
                </div>

                <FormattedQuestionText text={q.questionText} compact />

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {OPTION_KEYS.map((key) => {
                    const isCorrectOpt = key === correct;
                    const isSelectedWrong = key === selected && key !== correct;
                    return (
                      <div
                        key={key}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm ${
                          isCorrectOpt
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100 font-semibold'
                            : isSelectedWrong
                            ? 'border-red-400/60 bg-red-500/15 text-red-100 font-semibold'
                            : 'border-white/10 bg-[#050b20]/70 text-slate-300'
                        }`}
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-xs font-bold">
                          {key}
                        </span>
                        <span className="flex-1">{q.options[key]}</span>
                        {isCorrectOpt && <span className="text-[10px] font-bold uppercase text-emerald-300">Answer</span>}
                        {isSelectedWrong && <span className="text-[10px] font-bold uppercase text-red-300">Chosen</span>}
                      </div>
                    );
                  })}
                </div>

                {rev?.explanation && (
                  <p className="mt-3 rounded-xl border border-blue-400/25 bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100">
                    <strong className="text-amber-200">Explanation:</strong> {rev.explanation}
                  </p>
                )}
              </article>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
};
