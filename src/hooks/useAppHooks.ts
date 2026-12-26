import { useEffect, useState, useCallback } from 'react';
import { soundManager } from '../utils/sound';
import type { ConnectionState } from '../types';

export function useSound() {
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());

  const toggleMute = useCallback(() => {
    const next = soundManager.toggleMute();
    setMuted(next);
  }, []);

  const play = useCallback(
    (name: Parameters<typeof soundManager.play>[0]) => {
      soundManager.play(name);
    },
    []
  );

  return { muted, toggleMute, play };
}

export function useConnectionStatus(firestoreFromCache = false): ConnectionState {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [reconnecting, setReconnecting] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      setReconnecting(true);
      const timer = window.setTimeout(() => setReconnecting(false), 1800);
      return () => window.clearTimeout(timer);
    };
    const handleOffline = () => {
      setOnline(false);
      setReconnecting(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!online) return 'offline';
  if (reconnecting || firestoreFromCache) return 'reconnecting';
  return 'connected';
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(display-mode: standalone)').matches;
  });

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return outcome === 'accepted';
  }, [deferredPrompt]);

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    promptInstall,
  };
}
