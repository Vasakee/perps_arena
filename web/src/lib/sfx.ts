let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function tone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08,
  delaySec = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const sfx = {
  matchStart(muted: boolean) {
    if (muted) return;
    tone(523.25, 0.1, "triangle", 0.07, 0);
    tone(659.25, 0.1, "triangle", 0.07, 0.08);
    tone(783.99, 0.18, "triangle", 0.08, 0.16);
  },
  openLong(muted: boolean) {
    if (muted) return;
    tone(440, 0.09, "triangle", 0.07, 0);
    tone(659.25, 0.14, "triangle", 0.08, 0.06);
  },
  openShort(muted: boolean) {
    if (muted) return;
    tone(523.25, 0.09, "triangle", 0.07, 0);
    tone(349.23, 0.14, "triangle", 0.08, 0.06);
  },
  closeWin(muted: boolean) {
    if (muted) return;
    tone(587.33, 0.09, "sine", 0.08, 0);
    tone(783.99, 0.1, "sine", 0.08, 0.07);
    tone(1046.5, 0.2, "sine", 0.09, 0.14);
  },
  closeLoss(muted: boolean) {
    if (muted) return;
    tone(260, 0.12, "sine", 0.06, 0);
    tone(196, 0.18, "sine", 0.05, 0.08);
  },
  liquidation(muted: boolean) {
    if (muted) return;
    tone(180, 0.18, "sawtooth", 0.07, 0);
    tone(135, 0.28, "sawtooth", 0.07, 0.15);
  },
  countdownTick(muted: boolean) {
    if (muted) return;
    tone(880, 0.05, "square", 0.035, 0);
  },
};
