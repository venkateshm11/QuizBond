import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Copy,
  Check,
  Crown,
  UserCheck,
  Clock,
  Play,
  Shield,
  ArrowLeft,
  Link as LinkIcon,
} from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { ConnectionBadge } from '../../components/common/ConnectionBadge';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConnectionStatus, useSound } from '../../hooks/useAppHooks';
import {
  setContestantReady,
  startQuizRoom,
  subscribeToParticipants,
  subscribeToRoom,
  updateParticipantPresence,
} from '../../services/roomService';
import type { Room, RoomParticipant } from '../../types';
import { getFirebaseErrorMessage } from '../../utils/validation';

export const WaitingRoomPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const { play } = useSound();
  const connection = useConnectionStatus();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [starting, setStarting] = useState(false);
  const [togglingReady, setTogglingReady] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    const unsubRoom = subscribeToRoom(
      roomId,
      (data) => {
        setRoom(data);
        setLoading(false);
        if (!data) {
          setError('Room not found or you do not have permission to access it.');
        } else if (data.status === 'active' || data.status === 'paused') {
          play('start');
          navigate(`/room/${roomId}/live`, { replace: true });
        } else if (data.status === 'ended') {
          navigate(`/room/${roomId}/results`, { replace: true });
        }
      },
      (err) => {
        setError(getFirebaseErrorMessage(err));
        setLoading(false);
      }
    );

    const unsubParticipants = subscribeToParticipants(roomId, setParticipants);
    return () => {
      unsubRoom();
      unsubParticipants();
    };
  }, [roomId, navigate, play]);

  useEffect(() => {
    if (!roomId || !user || !profile || !room) return;
    const role = user.uid === room.hostId ? 'host' : user.uid === room.contestantId ? 'contestant' : null;
    if (!role) return;
    void updateParticipantPresence(roomId, user.uid, role, profile.displayName, true);
    return () => {
      void updateParticipantPresence(roomId, user.uid, role, profile.displayName, false).catch(() => undefined);
    };
  }, [roomId, user, profile, room?.hostId, room?.contestantId]);

  if (loading) return <LoadingScreen message="Opening private waiting room…" />;

  if (error || !room) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md py-12 text-center">
          <div className="qb-card rounded-3xl p-8">
            <h1 className="text-xl font-bold text-red-200">Unable to Open Room</h1>
            <p className="mt-2 text-sm text-slate-300">{error || 'Room unavailable.'}</p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="qb-btn-gold mt-5 rounded-xl px-5 py-2.5 text-sm font-bold"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const isHost = user?.uid === room.hostId;
  const inviteLink = `${window.location.origin}/join?code=${room.roomCode}`;
  const contestantPresence = participants.find((p) => p.role === 'contestant');
  const hostPresence = participants.find((p) => p.role === 'host');

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      showToast(which === 'code' ? 'Room code copied!' : 'Invitation link copied!', 'success');
    } catch {
      showToast('Could not copy automatically. Please copy manually.', 'warning');
    }
  };

  const handleToggleReady = async () => {
    if (!roomId || !user || isHost) return;
    setTogglingReady(true);
    try {
      await setContestantReady(roomId, user.uid, !room.contestantReady);
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setTogglingReady(false);
    }
  };

  const handleStartQuiz = async () => {
    if (!isHost || !room.contestantId) return;
    setStarting(true);
    try {
      await startQuizRoom(room);
      play('start');
      navigate(`/room/${room.roomId}/live`, { replace: true });
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setStarting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl py-2 animate-qb-enter">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </button>

        <div className="qb-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
              <Clock className="h-3.5 w-3.5" /> Waiting Room
            </span>
            <ConnectionBadge status={connection} />
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-white sm:text-3xl">
            {room.quizTitle}
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            {room.totalQuestions} question(s) &bull;{' '}
            {room.strictMode
              ? 'Strict Exam Mode (No Lifelines)'
              : room.lifelinesEnabled
              ? 'Lifelines Enabled (50:50, Audience Poll, Expert Hint)'
              : 'Lifelines Disabled'}
          </p>

          {/* Invitation Box (Host focus) */}
          <div className="mt-6 rounded-2xl border border-amber-400/35 bg-[#050d26]/90 p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-200/80">
                  Private Room Code
                </p>
                <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.26em] text-amber-300">
                  {room.roomCode}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(room.roomCode, 'code')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(inviteLink, 'link')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/45 bg-blue-500/20 px-4 py-2.5 text-xs font-bold text-blue-100 hover:bg-blue-500/30"
                >
                  {copiedLink ? <Check className="h-4 w-4" /> : <LinkIcon className="h-4 w-4" />}
                  {copiedLink ? 'Link Copied' : 'Copy Invite Link'}
                </button>
              </div>
            </div>
            {room.designatedContestantEmail && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-300">
                <Shield className="h-3.5 w-3.5 text-emerald-300" />
                Locked to invited email: <strong className="text-white">{room.designatedContestantEmail}</strong>
              </p>
            )}
          </div>

          {/* Two Players Grid */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {/* Host Card */}
            <div className="qb-card-royal rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Crown className="h-4 w-4" /> Host
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                  <span className={`h-2 w-2 rounded-full ${hostPresence?.online !== false ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                  {hostPresence?.online !== false ? 'Ready' : 'Reconnecting'}
                </span>
              </div>
              <p className="mt-3 text-lg font-bold text-white">{room.hostName}</p>
              <p className="text-xs text-slate-400">Controls progression, answer reveal &amp; quiz flow</p>
            </div>

            {/* Contestant Card */}
            <div className="qb-card-royal rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-300">
                  <UserCheck className="h-4 w-4" /> Contestant
                </span>
                {room.contestantId ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <span className={`h-2 w-2 rounded-full ${contestantPresence?.online !== false ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    {room.contestantReady ? 'Ready' : 'Not Ready'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    Waiting…
                  </span>
                )}
              </div>
              {room.contestantId ? (
                <>
                  <p className="mt-3 text-lg font-bold text-white">{room.contestantName}</p>
                  <p className="text-xs text-slate-400">Private seat claimed &bull; 3rd accounts blocked</p>
                </>
              ) : (
                <>
                  <p className="mt-3 text-base font-semibold text-slate-300">Waiting to join…</p>
                  <p className="text-xs text-slate-400">Share the room code or invite link above</p>
                </>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {isHost ? (
              <>
                <p className="text-xs text-slate-300">
                  {room.contestantId
                    ? room.contestantReady
                      ? 'Both minds are connected! You can launch the quiz now.'
                      : 'Contestant joined. You can start whenever both are ready.'
                    : 'Start Quiz unlocks once the designated Contestant joins.'}
                </p>
                <button
                  type="button"
                  onClick={handleStartQuiz}
                  disabled={!room.contestantId || starting}
                  className="qb-btn-gold inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-extrabold"
                >
                  <Play className="h-5 w-5" />
                  {starting ? 'Starting Quiz…' : 'Start Quiz'}
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-300">
                  Waiting for <strong className="text-amber-200">{room.hostName}</strong> to start the live quiz…
                </p>
                <button
                  type="button"
                  onClick={handleToggleReady}
                  disabled={togglingReady}
                  className={`rounded-xl px-6 py-3 text-sm font-bold transition ${
                    room.contestantReady
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'qb-btn-gold'
                  }`}
                >
                  {room.contestantReady ? '✓ Ready (Click to Pause)' : "I'm Ready"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
};
