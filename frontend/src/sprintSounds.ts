export type ChimePreset = 'harp' | 'bell' | 'fanfare';

export const CHIME_PRESETS: { id: ChimePreset; label: string }[] = [
  { id: 'harp', label: 'چنگ فانتزی' },
  { id: 'bell', label: 'زنگ گرم' },
  { id: 'fanfare', label: 'پیروزی ملایم' },
];

const MASTER = 0.35;

let sharedCtx: AudioContext | null = null;

function getCtx() {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioContext();
  }
  return sharedCtx;
}

function softEnv(gain: AudioParam, now: number, peak: number, attack: number, decay: number) {
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(0.0001, now);
  gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + attack);
  gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
}

function createWarmBus(ctx: AudioContext, duration: number) {
  const master = ctx.createGain();
  master.gain.value = MASTER;

  const dry = ctx.createGain();
  dry.gain.value = 0.78;
  const wet = ctx.createGain();
  wet.gain.value = 0.28;

  const delay = ctx.createDelay(1.2);
  delay.delayTime.value = 0.18;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 3200;
  filter.Q.value = 0.7;

  dry.connect(master);
  wet.connect(master);
  delay.connect(filter);
  filter.connect(wet);
  filter.connect(feedback);
  feedback.connect(delay);

  master.connect(ctx.destination);
  // Soft master fade-out near the end so nothing clips or cuts abruptly.
  master.gain.setValueAtTime(MASTER, ctx.currentTime);
  master.gain.setValueAtTime(MASTER, ctx.currentTime + Math.max(0.2, duration - 0.45));
  master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

  return {
    now: ctx.currentTime,
    input: (node: AudioNode) => {
      node.connect(dry);
      node.connect(delay);
    },
    closeAfter: duration,
  };
}

function tone(
  ctx: AudioContext,
  bus: ReturnType<typeof createWarmBus>,
  opts: {
    freq: number;
    start: number;
    duration: number;
    type?: OscillatorType;
    peak?: number;
    attack?: number;
    decay?: number;
    detune?: number;
    pan?: number;
  },
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, bus.now + opts.start);
  if (opts.detune) osc.detune.setValueAtTime(opts.detune, bus.now + opts.start);
  pan.pan.setValueAtTime(opts.pan ?? 0, bus.now + opts.start);
  softEnv(gain.gain, bus.now + opts.start, opts.peak ?? 0.18, opts.attack ?? 0.02, opts.decay ?? opts.duration);
  osc.connect(gain);
  gain.connect(pan);
  bus.input(pan);
  osc.start(bus.now + opts.start);
  osc.stop(bus.now + opts.start + opts.duration + 0.05);
}

function partials(
  ctx: AudioContext,
  bus: ReturnType<typeof createWarmBus>,
  freq: number,
  start: number,
  duration: number,
  harmonics: { ratio: number; peak: number; type?: OscillatorType }[],
  pan = 0,
) {
  for (const [index, partial] of harmonics.entries()) {
    tone(ctx, bus, {
      freq: freq * partial.ratio,
      start: start + index * 0.004,
      duration,
      type: partial.type ?? 'sine',
      peak: partial.peak,
      attack: 0.015 + index * 0.004,
      decay: duration * (0.85 - index * 0.05),
      detune: (index % 2 === 0 ? -1 : 1) * (4 + index * 2),
      pan: pan + (index % 2 === 0 ? -0.08 : 0.08),
    });
  }
}

function playHarp(ctx: AudioContext) {
  const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]; // C5 E5 G5 B5 D6 G6
  const bus = createWarmBus(ctx, 2.2);
  notes.forEach((freq, index) => {
    const start = index * 0.16;
    const duration = 1.35 - index * 0.08;
    // Plucked triangle body + soft sine harmonic shimmer.
    tone(ctx, bus, {
      freq, start, duration, type: 'triangle', peak: 0.16, attack: 0.008, decay: duration, pan: -0.25 + index * 0.08,
    });
    tone(ctx, bus, {
      freq: freq * 2, start: start + 0.01, duration: duration * 0.7, type: 'sine', peak: 0.05, attack: 0.02, decay: duration * 0.7,
      detune: 6, pan: 0.2 - index * 0.04,
    });
    tone(ctx, bus, {
      freq: freq * 3, start: start + 0.02, duration: duration * 0.45, type: 'sine', peak: 0.02, attack: 0.03, decay: duration * 0.45,
      detune: -5, pan: -0.1 + index * 0.03,
    });
  });
  // Soft shimmering tail on the final tonic.
  const tail = notes[notes.length - 1];
  tone(ctx, bus, {
    freq: tail, start: 1.05, duration: 1.05, type: 'sine', peak: 0.07, attack: 0.08, decay: 1.05, pan: 0,
  });
  return bus.closeAfter;
}

function playBell(ctx: AudioContext) {
  const fundamental = 392; // G4 singing-bowl center
  const bus = createWarmBus(ctx, 2.5);
  partials(ctx, bus, fundamental, 0, 2.2, [
    { ratio: 1, peak: 0.2, type: 'sine' },
    { ratio: 2.01, peak: 0.09, type: 'sine' },
    { ratio: 2.99, peak: 0.055, type: 'sine' },
    { ratio: 4.05, peak: 0.03, type: 'triangle' },
  ], -0.12);
  // Soft sympathetic bowl on a fifth above.
  partials(ctx, bus, fundamental * 1.5, 0.08, 2.0, [
    { ratio: 1, peak: 0.08, type: 'sine' },
    { ratio: 2.02, peak: 0.035, type: 'sine' },
  ], 0.18);
  // Gentle shimmer sparkle.
  tone(ctx, bus, {
    freq: fundamental * 5.04, start: 0.12, duration: 1.4, type: 'sine', peak: 0.018, attack: 0.05, decay: 1.4, pan: 0.3,
  });
  return bus.closeAfter;
}

function playFanfare(ctx: AudioContext) {
  // G4 → C5 → E5 then warm G5 chord cadence.
  const cadence = [
    { freq: 392.0, start: 0 },
    { freq: 523.25, start: 0.28 },
    { freq: 659.25, start: 0.56 },
  ];
  const bus = createWarmBus(ctx, 2.3);
  for (const note of cadence) {
    // Warm brass-ish: saw body + sine core, softly capped.
    tone(ctx, bus, {
      freq: note.freq, start: note.start, duration: 0.55, type: 'sawtooth', peak: 0.07, attack: 0.03, decay: 0.5, pan: -0.15,
    });
    tone(ctx, bus, {
      freq: note.freq, start: note.start, duration: 0.7, type: 'sine', peak: 0.14, attack: 0.02, decay: 0.65, pan: 0.1,
    });
    tone(ctx, bus, {
      freq: note.freq * 2, start: note.start + 0.02, duration: 0.45, type: 'triangle', peak: 0.04, attack: 0.03, decay: 0.42,
    });
  }
  // Resolving G5 chord with soft overtones.
  const chord = [783.99, 987.77, 1174.66];
  chord.forEach((freq, index) => {
    tone(ctx, bus, {
      freq, start: 0.92 + index * 0.03, duration: 1.15, type: 'sine', peak: 0.11 - index * 0.02,
      attack: 0.04, decay: 1.1, pan: -0.2 + index * 0.2,
    });
    tone(ctx, bus, {
      freq: freq * 2, start: 0.95 + index * 0.03, duration: 0.85, type: 'triangle', peak: 0.03,
      attack: 0.05, decay: 0.8, pan: 0.15 - index * 0.1,
    });
  });
  return bus.closeAfter;
}

export function playSprintChime(preset: ChimePreset = 'harp'): number {
  try {
    const ctx = getCtx();
    void ctx.resume();
    const duration =
      preset === 'bell' ? playBell(ctx) :
      preset === 'fanfare' ? playFanfare(ctx) :
      playHarp(ctx);
    return duration;
  } catch {
    return 0;
  }
}

export function isChimePreset(value: unknown): value is ChimePreset {
  return value === 'harp' || value === 'bell' || value === 'fanfare';
}
