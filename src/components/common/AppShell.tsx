import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, LogOut, Volume2, VolumeX, LayoutDashboard, History } from 'lucide-react';
import { QuizBondLogo } from './QuizBondLogo';
import { ConnectionBadge } from './ConnectionBadge';
import { useAuth } from '../../context/AuthContext';
import { useConnectionStatus, usePwaInstall, useSound } from '../../hooks/useAppHooks';
import { useToast } from '../../context/ToastContext';

interface AppShellProps {
  children: React.ReactNode;
  fullBleed?: boolean;
  hideFooterNav?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  fullBleed = false,
}) => {
  const { profile, signOut } = useAuth();
  const { muted, toggleMute } = useSound();
  const connection = useConnectionStatus();
  const { canInstall, promptInstall } = usePwaInstall();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch {
      showToast('Failed to log out. Please try again.', 'error');
    }
  };

  const handleInstall = async () => {
    const accepted = await promptInstall();
    if (accepted) {
      showToast('QuizBond installed successfully!', 'success');
    }
  };

  return (
    <div className="qb-stage-bg flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-amber-400/20 bg-[#050c22]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="shrink-0 focus:outline-none focus:ring-2 focus:ring-amber-300 rounded-lg">
            <QuizBondLogo size="sm" />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-amber-200"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Dashboard
            </Link>
            <Link
              to="/history"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-amber-200"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              History
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ConnectionBadge status={connection} compact={false} />

            {canInstall && (
              <button
                type="button"
                onClick={handleInstall}
                className="hidden items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 sm:inline-flex"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Install
              </button>
            )}

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-500/30 bg-white/5 text-slate-200 hover:border-amber-400/40 hover:text-amber-200"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {profile && (
              <button
                type="button"
                onClick={handleLogout}
                title={`Log out (${profile.displayName})`}
                aria-label="Log out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/30 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-red-400/45 hover:bg-red-500/10 hover:text-red-200"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={fullBleed ? 'flex-1' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8'}>
        {children}
      </main>
    </div>
  );
};
