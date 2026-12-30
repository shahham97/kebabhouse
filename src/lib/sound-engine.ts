'use client';

/**
 * Studio-grade minimalist Web Audio API sound engine for Star Kebab House.
 * Uses percussive acoustic envelopes & filtered harmonics — zero arcade/game beeps:
 *  1. playAddToCartSound()          -> Tactile muted wood/glass micro-tap (~35ms)
 *  2. playOrderPlacedSound()        -> Warm minimalist POS confirmation chord (Apple-Pay style)
 *  3. playIncomingOrderAlertSound() -> Authentic damped brass service bell (staff)
 *  4. playOrderReadyAlertSound()    -> Crisp dual-chime kitchen pass bell (staff)
 */

const STAFF_MUTE_STORAGE_KEY = 'sk_staff_alert_muted_v1';

let sharedAudioCtx: AudioContext | null = null;
let unlockListenersAttached = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {
        // Autoplay policy may block until next user interaction
      });
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function primeAudioContext(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };

  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

/**
 * Plays a softly filtered acoustic partial with natural exponential decay.
 */
function playAcousticNote(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gainPeak: number;
    attack?: number;
    cutoffStart?: number;
    cutoffEnd?: number;
  }
): void {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.startTime + opts.duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(opts.cutoffStart ?? 1600, opts.startTime);
  if (opts.cutoffEnd) {
    filter.frequency.exponentialRampToValueAtTime(opts.cutoffEnd, opts.startTime + opts.duration);
  }
  filter.Q.setValueAtTime(0.6, opts.startTime);

  const attack = opts.attack ?? 0.004;
  gain.gain.setValueAtTime(0.0001, opts.startTime);
  gain.gain.linearRampToValueAtTime(opts.gainPeak, opts.startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.015);
}

/**
 * Ultra-subtle, crisp tactile micro-tap when adding an item to the cart.
 * Sounds like a refined modern iOS/POS physical tap — never a game sound.
 */
export function playAddToCartSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // Short percussive warm body drop (320Hz -> 145Hz in 38ms)
    playAcousticNote(ctx, {
      freq: 320,
      endFreq: 145,
      startTime: now,
      duration: 0.042,
      gainPeak: 0.085,
      attack: 0.002,
      cutoffStart: 1200,
      cutoffEnd: 400,
    });
    // Tiny crisp glass harmonic transient (1180Hz -> 920Hz in 26ms)
    playAcousticNote(ctx, {
      freq: 1180,
      endFreq: 920,
      startTime: now,
      duration: 0.028,
      gainPeak: 0.025,
      attack: 0.0015,
      cutoffStart: 1800,
      cutoffEnd: 700,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Refined, understated POS/Apple-Pay-inspired confirmation chime on order placement.
 */
export function playOrderPlacedSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // Soft warm G4 -> D5 fifth interval with gentle low-pass rolloff
    playAcousticNote(ctx, {
      freq: 392.0,
      startTime: now,
      duration: 0.22,
      gainPeak: 0.07,
      attack: 0.008,
      cutoffStart: 1500,
      cutoffEnd: 650,
    });
    playAcousticNote(ctx, {
      freq: 587.33,
      startTime: now + 0.095,
      duration: 0.34,
      gainPeak: 0.075,
      attack: 0.008,
      cutoffStart: 1800,
      cutoffEnd: 700,
    });
    // Subtle warm harmonic bloom
    playAcousticNote(ctx, {
      freq: 880.0,
      startTime: now + 0.1,
      duration: 0.24,
      gainPeak: 0.022,
      attack: 0.01,
      cutoffStart: 1600,
      cutoffEnd: 600,
    });
    return true;
  } catch {
    return false;
  }
}

export function isStaffAlertMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STAFF_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStaffAlertMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STAFF_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function playBellStrike(ctx: AudioContext, fundamental: number, startTime: number, gain: number): void {
  // True metallic bell partials: fundamental + octave + 2.76x inharmonic bell overtone
  playAcousticNote(ctx, {
    freq: fundamental,
    startTime,
    duration: 0.42,
    gainPeak: gain,
    attack: 0.003,
    cutoffStart: 2800,
    cutoffEnd: 1000,
  });
  playAcousticNote(ctx, {
    freq: fundamental * 2,
    startTime,
    duration: 0.22,
    gainPeak: gain * 0.28,
    attack: 0.002,
    cutoffStart: 3200,
    cutoffEnd: 1200,
  });
  playAcousticNote(ctx, {
    freq: fundamental * 2.76,
    startTime,
    duration: 0.11,
    gainPeak: gain * 0.12,
    attack: 0.002,
    cutoffStart: 3600,
    cutoffEnd: 1400,
  });
}

function playCalmPingTone(
  ctx: AudioContext,
  fundamental: number,
  startTime: number,
  duration: number,
  gain: number
): void {
  // Warm, clear, calm resonant chime (fundamental + soft octave harmonic + delicate shimmer)
  playAcousticNote(ctx, {
    freq: fundamental,
    startTime,
    duration,
    gainPeak: gain,
    attack: 0.008,
    cutoffStart: 2200,
    cutoffEnd: 950,
  });
  playAcousticNote(ctx, {
    freq: fundamental * 2,
    startTime,
    duration: duration * 0.58,
    gainPeak: gain * 0.26,
    attack: 0.006,
    cutoffStart: 2800,
    cutoffEnd: 1100,
  });
  playAcousticNote(ctx, {
    freq: fundamental * 3,
    startTime,
    duration: duration * 0.28,
    gainPeak: gain * 0.08,
    attack: 0.005,
    cutoffStart: 3200,
    cutoffEnd: 1200,
  });
}

/**
 * Unique, calm, simple, subtle yet loud-enough-to-notice dual-tone ping
 * for incoming orders on the TV screen and all logged-in admin/staff screens.
 */
export function playIncomingOrderAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // Warm ascending E5 -> B5 open fifth chime with gentle sustain (calm & unmistakable)
    playCalmPingTone(ctx, 659.25, now, 0.55, 0.24);
    playCalmPingTone(ctx, 987.77, now + 0.16, 0.72, 0.28);
    // Subtle closing harmonic whisper so it feels refined and distinct
    playCalmPingTone(ctx, 1318.51, now + 0.34, 0.55, 0.11);
    return true;
  } catch {
    return false;
  }
}

/**
 * Crisp kitchen pass bell for orders ready for handoff.
 */
export function playOrderReadyAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    playBellStrike(ctx, 783.99, now, 0.12);
    playBellStrike(ctx, 1046.5, now + 0.16, 0.13);
    playBellStrike(ctx, 1046.5, now + 0.44, 0.13);
    return true;
  } catch {
    return false;
  }
}
