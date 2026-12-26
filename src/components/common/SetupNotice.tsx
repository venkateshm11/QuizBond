import React from 'react';
import { ShieldAlert, ExternalLink } from 'lucide-react';
import { QuizBondLogo } from './QuizBondLogo';

export const SetupNotice: React.FC = () => {
  return (
    <div className="qb-stage-bg flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="qb-card w-full max-w-2xl rounded-3xl p-6 sm:p-9">
        <div className="mb-6 flex justify-center">
          <QuizBondLogo size="lg" showTagline />
        </div>

        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-amber-100">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
          <div className="text-sm leading-relaxed">
            <strong className="font-bold text-amber-200">Firebase Configuration Required.</strong>{' '}
            QuizBond uses live Firebase Authentication and Cloud Firestore — no fake hardcoded data is used.
          </div>
        </div>

        <h2 className="text-lg font-bold text-white">Connect Your Firebase Project</h2>
        <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-slate-300">
          <li>
            Create a free Firebase Spark project in the{' '}
            <a
              href="https://console.firebase.google.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-amber-300 underline decoration-amber-300/40 hover:text-amber-200"
            >
              Firebase Console <ExternalLink className="h-3.5 w-3.5" />
            </a>
            .
          </li>
          <li>Enable <strong>Email/Password</strong> under Authentication &rarr; Sign-in method.</li>
          <li>Create a <strong>Cloud Firestore</strong> database and deploy <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">firestore.rules</code> &amp; <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">firestore.indexes.json</code>.</li>
          <li>Copy <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">.env.example</code> to <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">.env</code> and fill in your <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">VITE_FIREBASE_*</code> values.</li>
          <li>Restart the Vite dev server (or redeploy on Vercel with those environment variables).</li>
        </ol>

        <div className="mt-6 rounded-xl border border-blue-400/25 bg-[#050b20]/80 p-4 font-mono text-xs text-blue-100 overflow-x-auto">
          <pre>{`VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...`}</pre>
        </div>
      </div>
    </div>
  );
};
