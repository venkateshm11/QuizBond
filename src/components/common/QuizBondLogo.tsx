import React from 'react';

interface QuizBondLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export const QuizBondLogo: React.FC<QuizBondLogoProps> = ({
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const iconSize = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';
  const titleSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-2xl';

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div className={`${iconSize} relative shrink-0`}>
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-[0_4px_12px_rgba(245,158,11,0.35)]" aria-hidden="true">
          <defs>
            <linearGradient id="qbGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="qbHex" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#091538" />
            </linearGradient>
          </defs>
          <polygon
            points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
            fill="url(#qbHex)"
            stroke="url(#qbGold)"
            strokeWidth="3"
          />
          <circle cx="24" cy="32" r="9" fill="#060d24" stroke="url(#qbGold)" strokeWidth="2.8" />
          <circle cx="40" cy="32" r="9" fill="#060d24" stroke="url(#qbGold)" strokeWidth="2.8" />
          <path d="M29 32 L32 26.5 L35 32 L32 37.5 Z" fill="url(#qbGold)" />
          <path d="M32 12 L33.8 16.2 L38 18 L33.8 19.8 L32 24 L30.2 19.8 L26 18 L30.2 16.2 Z" fill="#fef3c7" />
        </svg>
      </div>
      <div className="leading-none">
        <span
          className={`block font-bold tracking-wider ${titleSize}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <span className="text-white">Quiz</span>
          <span className="qb-gold-text">Bond</span>
        </span>
        {showTagline && (
          <span className="mt-1 block text-xs font-medium tracking-wide text-amber-200/80">
            Two minds. One quiz. Endless challenges.
          </span>
        )}
      </div>
    </div>
  );
};
