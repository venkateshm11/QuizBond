import React from 'react';
import { QuizBondLogo } from './QuizBondLogo';

export const LoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Preparing the stage…',
}) => {
  return (
    <div className="qb-stage-bg flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <QuizBondLogo size="lg" />
      <div className="flex items-center gap-3 text-amber-200/90">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-amber-300/30 border-t-amber-300" />
        <span className="text-sm font-medium tracking-wide">{message}</span>
      </div>
    </div>
  );
};
