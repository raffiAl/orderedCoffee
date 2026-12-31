"use client";

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  return ctx;
}

export function unlockAudio(): void {
  const audio = getCtx();
  if (audio && audio.state === "suspended") {
    void audio.resume().catch(() => {});
  }
}

export function audioUnlocked(): boolean {
  return !!ctx && ctx.state === "running";
}

type Tone = { freq: number; start: number; duration: number };

const PATTERNS: Record<"newOrder" | "ready" | "ding", Tone[]> = {
  newOrder: [
    { freq: 880, start: 0, duration: 0.16 },
    { freq: 1174.66, start: 0.18, duration: 0.16 },
    { freq: 880, start: 0.36, duration: 0.16 },
    { freq: 1174.66, start: 0.54, duration: 0.28 },
  ],
  ready: [
    { freq: 659.25, start: 0, duration: 0.18 },
    { freq: 880, start: 0.2, duration: 0.18 },
    { freq: 1318.51, start: 0.4, duration: 0.42 },
  ],
  ding: [
    { freq: 987.77, start: 0, duration: 0.16 },
    { freq: 1318.51, start: 0.17, duration: 0.35 },
  ],
};

export function playChime(kind: keyof typeof PATTERNS = "ding"): void {
  const audio = getCtx();
  if (!audio) return;
  if (audio.state === "suspended") {
    void audio.resume().catch(() => {});
  }
  const now = audio.currentTime + 0.02;
  for (const tone of PATTERNS[kind]) {
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = tone.freq;
      const t0 = now + tone.start;
      const t1 = t0 + tone.duration;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain).connect(audio.destination);
      osc.start(t0);
      osc.stop(t1 + 0.03);
    } catch {
      // ignore audio errors
    }
  }
}
