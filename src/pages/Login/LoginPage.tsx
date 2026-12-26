import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, LogIn, KeyRound, ArrowRight } from 'lucide-react';
import { QuizBondLogo } from '../../components/common/QuizBondLogo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { resetUserPassword } from '../../services/authService';
import { getFirebaseErrorMessage, isValidEmail } from '../../utils/validation';

export const LoginPage: React.FC = () => {
  const { signIn } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (resetMode) {
      setSubmitting(true);
      try {
        await resetUserPassword(email);
        showToast('Password reset email sent. Check your inbox.', 'success');
        setResetMode(false);
      } catch (err) {
        setError(getFirebaseErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      showToast('Welcome back to QuizBond!', 'success');
      navigate(redirectTo.startsWith('/') ? redirectTo : '/', { replace: true });
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="qb-stage-bg flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="qb-card w-full max-w-md rounded-3xl p-6 sm:p-8 animate-qb-enter">
        <div className="mb-7 flex flex-col items-center text-center">
          <QuizBondLogo size="lg" showTagline />
          <p className="mt-4 text-sm text-slate-300">
            {resetMode
              ? 'Enter your email to receive a password reset link.'
              : 'Sign in to your private two-person quiz arena.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-200/90">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b]/90 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
              />
            </div>
          </div>

          {!resetMode && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-amber-200/90">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setError('');
                  }}
                  className="text-xs font-medium text-amber-300 hover:text-amber-200"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b]/90 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="qb-btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
          >
            {resetMode ? (
              <>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Sending Reset Link…' : 'Send Reset Link'}
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Signing In…' : 'Sign In'}
              </>
            )}
          </button>

          {resetMode && (
            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setError('');
              }}
              className="w-full rounded-xl border border-slate-500/30 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5"
            >
              Back to Sign In
            </button>
          )}
        </form>

        <div className="mt-6 border-t border-white/10 pt-5 text-center text-sm text-slate-300">
          New to QuizBond?{' '}
          <Link
            to={redirectTo !== '/' ? `/register?redirect=${encodeURIComponent(redirectTo)}` : '/register'}
            className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
          >
            Create an account <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};
