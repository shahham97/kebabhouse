'use client';

/**
 * Static client-side Web Audio API sound engine for Star Kebab House.
 * Synthesizes warm, theme-aligned acoustic sounds with zero external audio downloads:
 *  1. playAddToCartSound()         -> Crisp warm marimba pop (D5 -> A5)
 *  2. playOrderPlacedSound()       -> Warm celebratory chord arpeggio (F4 -> A4 -> C5 -> F5)
 *  3. playIncomingOrderAlertSound() -> Distinct kitchen/service bell double-chime (B5 -> E6)
 *  4. playOrderReadyAlertSound()   -> Distinct pass-counter ready alarm (C6 -> E6 -> G6 -> C7 pulse)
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

/**
 * Attach one-time user gesture listeners so the AudioContext is unlocked
 * and ready when background SSE incoming-order alerts fire.
 */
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

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    startTime: number;
    duration: number;
    gainPeak: number;
    type?: OscillatorType;
    attack?: number;
    endFreq?: number;
  }
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.startTime + opts.duration);
  }

  const attack = opts.attack ?? 0.012;
  gain.gain.setValueAtTime(0.0001, opts.startTime);
  gain.gain.linearRampToValueAtTime(opts.gainPeak, opts.startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

/**
 * Catchy, warm two-note marimba pop when a customer adds an item to their cart.
 */
export function playAddToCartSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // Soft warm base pop (D5 -> subtle glide)
    playTone(ctx, {
      freq: 587.33,
      endFreq: 622.25,
      startTime: now,
      duration: 0.11,
      gainPeak: 0.13,
      type: 'triangle',
      attack: 0.008,
    });
    // Bright appetizing chime (A5)
    playTone(ctx, {
      freq: 880.0,
      startTime: now + 0.055,
      duration: 0.16,
      gainPeak: 0.11,
      type: 'sine',
      attack: 0.008,
    });
    // Subtle warm harmonic shimmer
    playTone(ctx, {
      freq: 1760.0,
      startTime: now + 0.06,
      duration: 0.11,
      gainPeak: 0.03,
      type: 'sine',
      attack: 0.006,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Warm celebratory chord arpeggio when a customer submits / places an order.
 */
export function playOrderPlacedSound(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 349.23, offset: 0.0, dur: 0.24, gain: 0.11, type: 'triangle' as OscillatorType }, // F4
      { freq: 440.0, offset: 0.07, dur: 0.26, gain: 0.12, type: 'triangle' as OscillatorType }, // A4
      { freq: 523.25, offset: 0.14, dur: 0.3, gain: 0.12, type: 'sine' as OscillatorType }, // C5
      { freq: 698.46, offset: 0.22, dur: 0.42, gain: 0.14, type: 'sine' as OscillatorType }, // F5
      { freq: 1046.5, offset: 0.24, dur: 0.34, gain: 0.045, type: 'sine' as OscillatorType }, // C6 shimmer
    ];

    for (const n of notes) {
      playTone(ctx, {
        freq: n.freq,
        startTime: now + n.offset,
        duration: n.dur,
        gainPeak: n.gain,
        type: n.type,
        attack: 0.012,
      });
    }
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
 * Distinct restaurant service-bell double chime when a new order arrives for logged-in staff.
 * Unmistakably different from cart pop and customer checkout chord.
 */
export function playIncomingOrderAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // First crisp service-bell ping (B5 + metallic overtone)
    playTone(ctx, {
      freq: 987.77,
      startTime: now,
      duration: 0.28,
      gainPeak: 0.16,
      type: 'sine',
      attack: 0.004,
    });
    playTone(ctx, {
      freq: 1975.53,
      startTime: now,
      duration: 0.18,
      gainPeak: 0.05,
      type: 'triangle',
      attack: 0.004,
    });

    // Second higher confirmation chime (E6 + harmonic overtone)
    playTone(ctx, {
      freq: 1318.51,
      startTime: now + 0.18,
      duration: 0.42,
      gainPeak: 0.18,
      type: 'sine',
      attack: 0.004,
    });
    playTone(ctx, {
      freq: 2637.02,
      startTime: now + 0.18,
      duration: 0.25,
      gainPeak: 0.055,
      type: 'triangle',
      attack: 0.004,
    });

    // Subtle warm tail resonance (B5)
    playTone(ctx, {
      freq: 987.77,
      startTime: now + 0.38,
      duration: 0.34,
      gainPeak: 0.11,
      type: 'sine',
      attack: 0.006,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Distinct pass-counter "Order Ready" alarm for on-duty handoff/service staff.
 * Unmistakably different in rhythm, timbre, and pitch from the incoming-order bell:
 * bright ascending 4-note triad fanfare (C6 -> E6 -> G6 -> C7) followed by a crisp
 * two-pulse confirmation chime (G6 -> C7) to alert the staff member on duty.
 */
export function playOrderReadyAlertSound(force = false): boolean {
  if (!force && isStaffAlertMuted()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const sequence = [
      // First bright ascending pass-counter alert
      { freq: 1046.5, offset: 0.0, dur: 0.16, gain: 0.17, type: 'triangle' as OscillatorType }, // C6
      { freq: 1318.51, offset: 0.11, dur: 0.16, gain: 0.17, type: 'triangle' as OscillatorType }, // E6
      { freq: 1567.98, offset: 0.22, dur: 0.18, gain: 0.18, type: 'sine' as OscillatorType }, // G6
      { freq: 2093.0, offset: 0.34, dur: 0.28, gain: 0.16, type: 'sine' as OscillatorType }, // C7
      // Crisp second confirmation pulse so it stands out in a busy shop
      { freq: 1567.98, offset: 0.56, dur: 0.16, gain: 0.17, type: 'triangle' as OscillatorType }, // G6
      { freq: 2093.0, offset: 0.68, dur: 0.38, gain: 0.19, type: 'sine' as OscillatorType }, // C7
      { freq: 1046.5, offset: 0.68, dur: 0.34, gain: 0.08, type: 'sine' as OscillatorType }, // C6 harmonic body
    ];

    for (const note of sequence) {
      playTone(ctx, {
        freq: note.freq,
        startTime: now + note.offset,
        duration: note.dur,
        gainPeak: note.gain,
        type: note.type,
        attack: 0.004,
      });
    }
    return true;
  } catch {
    return false;
  }
}
