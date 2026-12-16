'use client';

/**
 * Refined Web Audio API sound engine for Star Kebab House.
 * Synthesizes subtle, studio-grade, low-pass-filtered acoustic UI tones:
 *  1. playAddToCartSound()          -> Subtle tactile soft glass tap (non-intrusive, pro UI)
 *  2. playOrderPlacedSound()        -> Clean two-note confirmation chime (Apple-Pay-like)
 *  3. playIncomingOrderAlertSound() -> Warm hospitality service-bell double chime (staff)
 *  4. playOrderReadyAlertSound()    -> Clear dual-tone kitchen pass chime (staff)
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

function playSoftTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    startTime: number;
    duration: number;
    gainPeak: number;
    attack?: number;
    cutoffHz?: number;
  }
): void {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(opts.cutoffHz ?? 2200, opts.startTime);
  filter.Q.setValueAtTime(0.7, opts.startTime);

  const attack = opts.attack ?? 0.01;
  gain.gain.setValueAtTime(0.0001, opts.startTime);
  gain.gain.linearRampToValueAtTime(opts.gainPeak, opts.startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

/**
 * Subtle, refined tactile UI tap when adding an item to the basket.
 */
export function playAddToCartSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    playSoftTone(ctx, {
      freq: 528,
      startTime: now,
      duration: 0.085,
      gainPeak: 0.065,
      attack: 0.006,
      cutoffHz: 1600,
    });
    playSoftTone(ctx, {
      freq: 792,
      startTime: now + 0.022,
      duration: 0.095,
      gainPeak: 0.032,
      attack: 0.006,
      cutoffHz: 1800,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Clean, understated two-tone payment/order confirmation chime.
 */
export function playOrderPlacedSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // Warm C5 -> E5 soft acoustic confirmation
    playSoftTone(ctx, {
      freq: 523.25,
      startTime: now,
      duration: 0.18,
      gainPeak: 0.085,
      attack: 0.01,
      cutoffHz: 1800,
    });
    playSoftTone(ctx, {
      freq: 659.25,
      startTime: now + 0.11,
      duration: 0.28,
      gainPeak: 0.09,
      attack: 0.012,
      cutoffHz: 2000,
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

/**
 * Clean hospitality service-bell double chime when a new order arrives for staff.
 */
export function playIncomingOrderAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    playSoftTone(ctx, {
      freq: 880,
      startTime: now,
      duration: 0.26,
      gainPeak: 0.13,
      attack: 0.006,
      cutoffHz: 2400,
    });
    playSoftTone(ctx, {
      freq: 1174.66,
      startTime: now + 0.17,
      duration: 0.36,
      gainPeak: 0.14,
      attack: 0.006,
      cutoffHz: 2600,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Clear, professional dual-tone kitchen pass chime when an order is ready for handoff.
 */
export function playOrderReadyAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 783.99, offset: 0.0, dur: 0.18, gain: 0.13 },
      { freq: 1046.5, offset: 0.14, dur: 0.24, gain: 0.14 },
      { freq: 783.99, offset: 0.44, dur: 0.18, gain: 0.12 },
      { freq: 1046.5, offset: 0.58, dur: 0.32, gain: 0.14 },
    ];

    for (const n of notes) {
      playSoftTone(ctx, {
        freq: n.freq,
        startTime: now + n.offset,
        duration: n.dur,
        gainPeak: n.gain,
        attack: 0.006,
        cutoffHz: 2600,
      });
    }
    return true;
  } catch {
    return false;
  }
}
