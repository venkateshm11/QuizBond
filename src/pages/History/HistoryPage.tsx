import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, ArrowLeft, Trophy, Search, ExternalLink } from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { useAuth } from '../../context/AuthContext';
import { subscribeToUserHistory } from '../../services/roomService';
import type { HistoryEntry } from '../../types';
import { formatVirtualPrize } from '../../utils/scoring';
import { formatShortDate } from '../../utils/validation';

export const HistoryPage: React.FC = () => {
  const { user } = useAuth();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'all' | 'host' | 'contestant'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToUserHistory(
      user.uid,
      (list) => {
        setEntries(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (roleFilter !== 'all' && e.role !== roleFilter) return false;
      if (
        q &&
        !e.quizTitle.toLowerCase().includes(q) &&
        !e.hostName.toLowerCase().includes(q) &&
        !(e.contestantName || '').toLowerCase().includes(q) &&
        !e.roomCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [entries, roleFilter, search]);

  return (
    <AppShell>
      <div className="space-y-6 animate-qb-enter">
        <div>
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-white sm:text-3xl">
            <History className="h-7 w-7 text-amber-300" aria-hidden="true" />
            Quiz History
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Revisit your completed quizzes, final scores, accuracy, and archived chat transcripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, player, or room code…"
              className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b] py-2.5 pl-9 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
            />
          </div>
          <div className="flex gap-1.5">
            {(['all', 'host', 'contestant'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold capitalize ${
                  roleFilter === role
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="qb-card rounded-2xl p-10 text-center text-sm text-slate-300">
            Loading quiz history…
          </div>
        ) : filtered.length === 0 ? (
          <div className="qb-card rounded-2xl p-10 text-center">
            <Trophy className="mx-auto mb-3 h-10 w-10 text-amber-300/50" />
            <p className="text-base font-bold text-white">No quizzes match your filter</p>
            <p className="mt-1 text-sm text-slate-300">
              Complete a private quiz to save results and chat history here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((entry) => {
              const href =
                entry.status === 'ended'
                  ? `/room/${entry.roomId}/results`
                  : entry.status === 'waiting'
                  ? `/room/${entry.roomId}/waiting`
                  : `/room/${entry.roomId}/live`;

              return (
                <div
                  key={entry.roomId}
                  className="qb-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          entry.status === 'ended'
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        {entry.status}
                      </span>
                      <span className="rounded-full border border-blue-400/30 bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-blue-200">
                        {entry.role}
                      </span>
                      <span className="font-mono text-xs text-slate-400">#{entry.roomCode}</span>
                      <span className="text-xs text-slate-400">
                        {formatShortDate(entry.endedAt?.toDate() ?? entry.createdAt?.toDate() ?? null)}
                      </span>
                    </div>

                    <h2 className="mt-2 truncate text-lg font-bold text-white">{entry.quizTitle}</h2>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Host: <strong className="text-white">{entry.hostName}</strong> &bull; Contestant:{' '}
                      <strong className="text-white">{entry.contestantName || 'Not joined'}</strong> &bull;{' '}
                      {entry.totalQuestions} questions
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-4">
                    {entry.status === 'ended' && (
                      <div className="text-left sm:text-right">
                        <p className="font-mono text-base font-extrabold text-amber-300">
                          {formatVirtualPrize(entry.virtualPrize)}
                        </p>
                        <p className="text-xs text-emerald-300">
                          {entry.correctAnswers}/{entry.totalQuestions} ({entry.accuracy}%)
                        </p>
                      </div>
                    )}
                    <Link
                      to={href}
                      className="qb-btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      {entry.status === 'ended' ? 'View Results' : 'Open Room'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
