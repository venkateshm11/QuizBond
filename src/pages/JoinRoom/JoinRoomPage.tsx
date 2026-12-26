import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DoorOpen, ArrowLeft, ShieldCheck, KeyRound } from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { joinPrivateRoom, lookupRoomIdByCode } from '../../services/roomService';
import { getFirebaseErrorMessage, normalizeRoomCode } from '../../utils/validation';

export const JoinRoomPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [code, setCode] = useState(() => normalizeRoomCode(searchParams.get('code') || ''));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const paramCode = searchParams.get('code');
    if (paramCode) {
      setCode(normalizeRoomCode(paramCode));
    }
  }, [searchParams]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setError('');

    const normalized = normalizeRoomCode(code);
    if (normalized.length < 4) {
      setError('Enter the 6-character private room code shared by your Host.');
      return;
    }

    setJoining(true);
    try {
      const roomId = await lookupRoomIdByCode(normalized);
      await joinPrivateRoom({
        roomId,
        userId: user.uid,
        userEmail: user.email || '',
        displayName: profile.displayName,
      });
      showToast('Joined private room!', 'success');
      navigate(`/room/${roomId}/waiting`, { replace: true });
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-lg py-6 animate-qb-enter">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </button>

        <div className="qb-card rounded-3xl p-6 sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
            <KeyRound className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-center text-2xl font-extrabold text-white">Join Private Quiz Room</h1>
          <p className="mt-2 text-center text-sm text-slate-300">
            Enter the room code shared by your Host. Rooms strictly admit only two authenticated accounts.
          </p>

          <form onSubmit={handleJoin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="room-code-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-200/90"
              >
                Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                placeholder="e.g. QZ7K2M"
                autoComplete="off"
                maxLength={10}
                className="w-full rounded-2xl border border-blue-400/35 bg-[#050b20] px-4 py-4 text-center font-mono text-2xl font-extrabold tracking-[0.28em] text-amber-200 placeholder-slate-600 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-sm text-red-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={joining || code.length < 4}
              className="qb-btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold"
            >
              <DoorOpen className="h-5 w-5" aria-hidden="true" />
              {joining ? 'Verifying & Joining…' : 'Enter Private Room'}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-blue-400/25 bg-blue-500/10 p-3.5 text-xs text-blue-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              Signed in as <strong>{profile?.displayName}</strong> ({profile?.email}). A third account cannot join an occupied room, even with the room code.
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
};
