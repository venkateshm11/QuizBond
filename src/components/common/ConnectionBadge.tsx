import React from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import type { ConnectionState } from '../../types';

interface ConnectionBadgeProps {
  status: ConnectionState;
  compact?: boolean;
}

export const ConnectionBadge: React.FC<ConnectionBadgeProps> = ({ status, compact = false }) => {
  const config = {
    connected: {
      label: 'Connected',
      classes: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300',
      dot: 'bg-emerald-400',
      Icon: Wifi,
    },
    reconnecting: {
      label: 'Reconnecting',
      classes: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      dot: 'bg-amber-400 animate-pulse',
      Icon: RefreshCw,
    },
    offline: {
      label: 'Offline',
      classes: 'border-red-400/45 bg-red-500/15 text-red-200',
      dot: 'bg-red-400',
      Icon: WifiOff,
    },
  }[status];

  const Icon = config.Icon;

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${config.classes}`}
      title={config.label}
    >
      <span className={`h-2 w-2 rounded-full ${config.dot}`} aria-hidden="true" />
      <Icon className={`h-3.5 w-3.5 ${status === 'reconnecting' ? 'animate-spin' : ''}`} aria-hidden="true" />
      {!compact && <span>{config.label}</span>}
    </span>
  );
};
