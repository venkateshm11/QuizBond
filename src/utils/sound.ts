/**
 * Subtle, original Web Audio game-show sound effects.
 * Zero copyrighted assets, zero external audio downloads.
 */

type SoundName = 'select' | 'lock' | 'correct' | 'incorrect' | 'reveal' | 'message' | 'lifeline' | 'question' | 'start';

const MUTE_KEY = 'quizbond_sound_muted';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // ignore storage errors
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public play(sound: SoundName): void {
    if (this.muted) return;
    switch (sound) {
      case 'select':
        this.tone(440, 0.09, 'triangle', 0.06, 0, 520);
        break;
      case 'lock':
        this.tone(293.66, 0.14, 'triangle', 0.08, 0);
        this.tone(440, 0.22, 'sine', 0.07, 0.08);
        break;
      case 'correct':
        this.tone(523.25, 0.16, 'triangle', 0.08, 0);
        this.tone(659.25, 0.18, 'triangle', 0.08, 0.1);
        this.tone(783.99, 0.24, 'triangle', 0.09, 0.2);
        this.tone(1046.5, 0.42, 'sine', 0.07, 0.3);
        break;
      case 'incorrect':
        this.tone(260, 0.22, 'sawtooth', 0.05, 0, 210);
        this.tone(195, 0.38, 'triangle', 0.08, 0.16, 150);
        break;
      case 'reveal':
        this.tone(392, 0.18, 'sine', 0.06, 0);
        this.tone(587.33, 0.26, 'triangle', 0.06, 0.09);
        break;
      case 'question':
        this.tone(220, 0.18, 'sine', 0.06, 0);
        this.tone(329.63, 0.28, 'triangle', 0.07, 0.1);
        break;
      case 'start':
        this.tone(261.63, 0.22, 'triangle', 0.07, 0);
        this.tone(329.63, 0.22, 'triangle', 0.07, 0.12);
        this.tone(392.0, 0.22, 'triangle', 0.07, 0.24);
        this.tone(523.25, 0.45, 'sine', 0.08, 0.36);
        break;
      case 'lifeline':
        this.tone(587.33, 0.14, 'sine', 0.07, 0, 880);
        this.tone(880, 0.24, 'triangle', 0.06, 0.11, 1174.66);
        break;
      case 'message':
        this.tone(660, 0.07, 'sine', 0.04, 0, 780);
        break;
    }
  }
}

export const soundManager = new SoundManager();
