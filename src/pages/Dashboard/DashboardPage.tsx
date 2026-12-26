import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  DoorOpen,
  History,
  Trophy,
  Target,
  CheckCircle2,
  BookOpen,
  Users,
  Trash2,
  Edit3,
  Play,
  LogOut,
  Check,
  X,
  Sparkles,
  Download,
} from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { LifelineLimitsEditor } from '../../components/quiz/LifelineLimitsEditor';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usePwaInstall } from '../../hooks/useAppHooks';
import { deleteQuiz, getHostQuizzes } from '../../services/quizService';
import { createPrivateRoom, subscribeToUserHistory } from '../../services/roomService';
import {
  DEFAULT_LIFELINE_LIMITS,
  type HistoryEntry,
  type LifelineLimits,
  type Quiz,
} from '../../types';
import { calculateAccuracy, formatVirtualPrize } from '../../utils/scoring';
import { formatShortDate, getFirebaseErrorMessage, isValidEmail } from '../../utils/validation';

export const DashboardPage: React.FC = () => {
  const { user, profile, updateName, signOut } = useAuth();
  const { showToast } = useToast();
  const { canInstall, promptInstall } = usePwaInstall();
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.displayName ?? '');

  // Create room modal state
  const [roomModalQuiz, setRoomModalQuiz] = useState<Quiz | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [roomLifelineLimits, setRoomLifelineLimits] = useState<LifelineLimits>({
    ...DEFAULT_LIFELINE_LIMITS,
  });
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Delete quiz confirm state
  const [deleteTarget, setDeleteTarget] = useState<Quiz | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setNameInput(profile?.displayName ?? '');
  }, [profile?.displayName]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    setLoadingQuizzes(true);
    getHostQuizzes(user.uid)
      .then((list) => {
        if (mounted) setQuizzes(list);
      })
      .catch((err) => {
        console.error(err);
        if (mounted) showToast(getFirebaseErrorMessage(err), 'error');
      })
      .finally(() => {
        if (mounted) setLoadingQuizzes(false);
      });

    const unsubHistory = subscribeToUserHistory(
      user.uid,
      (items) => {
        setHistory(items);
        setLoadingHistory(false);
      },
      (err) => {
        console.error(err);
        setLoadingHistory(false);
      }
    );

    return () => {
      mounted = false;
      unsubHistory();
    };
  }, [user, showToast]);

  const stats = useMemo(() => {
    const hosted = history.filter((h) => h.role === 'host').length;
    const participatedEntries = history.filter((h) => h.role === 'contestant');
    const endedParticipated = participatedEntries.filter((h) => h.status === 'ended');
    const totalAnswered = endedParticipated.reduce(
      (sum, h) => sum + h.correctAnswers + h.incorrectAnswers,
      0
    );
    const totalCorrect = endedParticipated.reduce((sum, h) => sum + h.correctAnswers, 0);
    return {
      hosted,
      participated: participatedEntries.length,
      totalAnswered,
      totalCorrect,
      accuracy: calculateAccuracy(totalCorrect, totalAnswered),
    };
  }, [history]);

  const handleSaveName = async () => {
    if (!nameInput.trim()) return;
    try {
      await updateName(nameInput);
      setEditingName(false);
      showToast('Display name updated.', 'success');
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalQuiz || !user || !profile) return;
    if (inviteEmail.trim() && !isValidEmail(inviteEmail)) {
      showToast('Enter a valid Contestant email, or leave blank to invite by code.', 'warning');
      return;
    }

    setCreatingRoom(true);
    try {
      const { roomId } = await createPrivateRoom({
        quizId: roomModalQuiz.id,
        hostId: user.uid,
        hostName: profile.displayName,
        designatedContestantEmail: inviteEmail.trim() || undefined,
        lifelinesEnabled: roomModalQuiz.lifelinesEnabled,
        strictMode: roomModalQuiz.strictMode,
        lifelineLimits: roomLifelineLimits,
        prizeLadder: roomModalQuiz.prizeLadder,
      });
      setRoomModalQuiz(null);
      setInviteEmail('');
      showToast('Private room created! Share the invite code or link.', 'success');
      navigate(`/room/${roomId}/waiting`);
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteQuiz(deleteTarget.id);
      setQuizzes((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      showToast('Quiz deleted.', 'success');
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const activeRooms = history.filter((h) => h.status === 'waiting' || h.status === 'active' || h.status === 'paused');

  return (
    <AppShell>
      {/* Hero / Welcome Banner */}
      <section className="qb-card relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-qb-enter">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-amber-400/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-blue-500/15 blur-3xl" aria-hidden="true" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Two minds. One quiz. Endless challenges.
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Welcome, <span className="qb-gold-text">{profile?.displayName || 'Player'}</span>
            </h1>

            {/* Inline profile editor */}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-300">
              {editingName ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={48}
                    aria-label="Edit display name"
                    className="rounded-lg border border-amber-400/50 bg-[#060f2b] px-2.5 py-1 text-sm text-white outline-none focus:ring-2 focus:ring-amber-400/30"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    aria-label="Save name"
                    className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setNameInput(profile?.displayName ?? '');
                    }}
                    aria-label="Cancel editing name"
                    className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span>{profile?.email}</span>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-amber-300 hover:bg-white/10"
                  >
                    <Edit3 className="h-3 w-3" /> Edit name
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/create-quiz"
              className="qb-btn-gold inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
            >
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
              Create Quiz
            </Link>
            <Link
              to="/join"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/45 bg-blue-600/25 px-5 py-3 text-sm font-bold text-blue-100 hover:bg-blue-600/40"
            >
              <DoorOpen className="h-5 w-5" aria-hidden="true" />
              Join Quiz
            </Link>
            {canInstall && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 sm:hidden"
              >
                <Download className="h-4 w-4" /> Install App
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Statistics Row */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5" aria-label="Your quiz statistics">
        {[
          { label: 'Quizzes Hosted', value: stats.hosted, Icon: BookOpen, tone: 'text-amber-300' },
          { label: 'Participated', value: stats.participated, Icon: Users, tone: 'text-blue-300' },
          { label: 'Questions Answered', value: stats.totalAnswered, Icon: Target, tone: 'text-sky-300' },
          { label: 'Correct Answers', value: stats.totalCorrect, Icon: CheckCircle2, tone: 'text-emerald-300' },
          { label: 'Accuracy', value: `${stats.accuracy}%`, Icon: Trophy, tone: 'text-yellow-300' },
        ].map((item) => (
          <div key={item.label} className="qb-card-royal rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">{item.label}</span>
              <item.Icon className={`h-4 w-4 ${item.tone}`} aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">{item.value}</p>
          </div>
        ))}
      </section>

      {/* Active / Resumable Rooms */}
      {activeRooms.length > 0 && (
        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-amber-200">Active Rooms</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {activeRooms.map((room) => (
              <div
                key={room.roomId}
                className="qb-card flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-300">
                      {room.status}
                    </span>
                    <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-amber-200">
                      {room.role}
                    </span>
                    <span className="font-mono text-xs text-slate-400">Code: {room.roomCode}</span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-white">{room.quizTitle}</h3>
                  <p className="text-xs text-slate-300">
                    {room.totalQuestions} questions &bull; Host: {room.hostName}
                    {room.contestantName ? ` vs ${room.contestantName}` : ' (waiting for Contestant)'}
                  </p>
                </div>
                <Link
                  to={room.status === 'waiting' ? `/room/${room.roomId}/waiting` : `/room/${room.roomId}/live`}
                  className="qb-btn-gold inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                >
                  <Play className="h-3.5 w-3.5" />
                  {room.status === 'waiting' ? 'Open Lobby' : 'Resume Live'}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main 2-column grid: Previous Quizzes & Recent History */}
      <div className="mt-7 grid gap-6 lg:grid-cols-12">
        {/* Previous Quizzes (Host Library) */}
        <section className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Your Quizzes</h2>
            <Link to="/create-quiz" className="text-xs font-semibold text-amber-300 hover:text-amber-200">
              + Import Booklet
            </Link>
          </div>

          {loadingQuizzes ? (
            <div className="qb-card rounded-2xl p-8 text-center text-sm text-slate-300">
              Loading your quizzes…
            </div>
          ) : quizzes.length === 0 ? (
            <div className="qb-card rounded-2xl p-8 text-center">
              <BookOpen className="mx-auto mb-3 h-10 w-10 text-amber-300/60" aria-hidden="true" />
              <h3 className="text-base font-bold text-white">No quizzes created yet</h3>
              <p className="mt-1 text-sm text-slate-300">
                Paste an entire question booklet to parse, edit, and launch a private game-show room.
              </p>
              <Link
                to="/create-quiz"
                className="qb-btn-gold mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
              >
                <PlusCircle className="h-4 w-4" /> Create Your First Quiz
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {quizzes.map((quiz) => (
                <div
                  key={quiz.id}
                  className="qb-card rounded-2xl p-4 transition hover:border-amber-400/45"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            quiz.status === 'published'
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {quiz.status}
                        </span>
                        <span className="text-xs text-slate-400">{quiz.totalQuestions} questions</span>
                        {quiz.strictMode && (
                          <span className="rounded-full border border-rose-400/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                            Strict Mode
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 truncate text-base font-bold text-white">{quiz.title}</h3>
                      {quiz.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-300">{quiz.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {quiz.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoomModalQuiz(quiz);
                            setInviteEmail('');
                            setRoomLifelineLimits(
                              quiz.lifelineLimits ?? { ...DEFAULT_LIFELINE_LIMITS }
                            );
                          }}
                          className="qb-btn-gold inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold"
                        >
                          <Play className="h-3.5 w-3.5" /> Create Room
                        </button>
                      )}
                      <Link
                        to={`/create-quiz?edit=${quiz.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-400/35 bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(quiz)}
                        aria-label={`Delete ${quiz.title}`}
                        className="inline-flex items-center rounded-lg border border-red-400/30 bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Quiz History */}
        <section className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <History className="h-5 w-5 text-amber-300" aria-hidden="true" />
              Quiz History
            </h2>
            <Link to="/history" className="text-xs font-semibold text-amber-300 hover:text-amber-200">
              View All
            </Link>
          </div>

          {loadingHistory ? (
            <div className="qb-card rounded-2xl p-6 text-center text-sm text-slate-300">
              Loading history…
            </div>
          ) : history.length === 0 ? (
            <div className="qb-card rounded-2xl p-6 text-center text-sm text-slate-300">
              Completed and active quizzes will appear here.
            </div>
          ) : (
            <div className="space-y-3">
              {history.slice(0, 5).map((entry) => (
                <Link
                  key={entry.roomId}
                  to={
                    entry.status === 'ended'
                      ? `/room/${entry.roomId}/results`
                      : entry.status === 'waiting'
                      ? `/room/${entry.roomId}/waiting`
                      : `/room/${entry.roomId}/live`
                  }
                  className="qb-card block rounded-2xl p-4 transition hover:border-amber-400/45"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-white">{entry.quizTitle}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {formatShortDate(entry.endedAt?.toDate() ?? entry.createdAt?.toDate() ?? null)} &bull;{' '}
                        <span className="capitalize">{entry.role}</span>
                      </p>
                    </div>
                    <span className="shrink-0 text-right text-xs font-bold text-amber-300">
                      {entry.status === 'ended' ? formatVirtualPrize(entry.virtualPrize) : entry.status.toUpperCase()}
                    </span>
                  </div>
                  {entry.status === 'ended' && (
                    <div className="mt-2 flex items-center gap-3 text-xs text-slate-300">
                      <span className="text-emerald-300">
                        {entry.correctAnswers}/{entry.totalQuestions} correct
                      </span>
                      <span>Accuracy: {entry.accuracy}%</span>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}

          {/* Mobile logout shortcut */}
          <button
            type="button"
            onClick={() => void signOut().then(() => navigate('/login'))}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-500/30 bg-white/5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/10 sm:hidden"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </section>
      </div>

      {/* Create Private Room Modal */}
      {roomModalQuiz && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-room-title"
        >
          <div className="qb-card w-full max-w-md rounded-2xl p-6 animate-qb-enter">
            <h2 id="create-room-title" className="text-lg font-bold text-white">
              Create Private Room
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              For <strong className="text-amber-200">{roomModalQuiz.title}</strong> ({roomModalQuiz.totalQuestions} questions)
            </p>

            <form onSubmit={handleCreateRoom} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="invite-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-200/90"
                >
                  Designated Contestant Email (Recommended)
                </label>
                <input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="partner@example.com"
                  className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
                />
                <p className="mt-1.5 text-xs text-slate-400">
                  Lock this room so only this account can join. Even if left blank, a third account can never join once one Contestant claims the room.
                </p>
              </div>

              {!roomModalQuiz.strictMode && roomModalQuiz.lifelinesEnabled && (
                <div className="pt-1">
                  <LifelineLimitsEditor
                    limits={roomLifelineLimits}
                    onChange={setRoomLifelineLimits}
                    compact
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoomModalQuiz(null)}
                  disabled={creatingRoom}
                  className="rounded-xl border border-slate-500/40 bg-slate-800/70 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingRoom}
                  className="qb-btn-gold rounded-xl px-5 py-2 text-sm font-bold"
                >
                  {creatingRoom ? 'Creating Room…' : 'Launch Waiting Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Quiz?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}" and all ${deleteTarget?.totalQuestions ?? 0} of its questions?`}
        confirmLabel="Delete Quiz"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
};
