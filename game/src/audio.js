// Pure Web Audio API sound synthesizer for Lantern Maze.
// Generates every sound procedurally with zero external audio files.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let stepToggle = 0;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(value) {
    muted = Boolean(value);
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) {
      ensureContext();
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function playTone({
    type = 'sine',
    freqStart = 440,
    freqEnd = 440,
    delay = 0,
    duration = 0.12,
    gainPeak = 0.12,
  }) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playStep() {
    const audio = ensureContext();
    if (!audio) return;

    stepToggle = 1 - stepToggle;
    const baseFreq = stepToggle === 0 ? 155 : 178;

    // Soft stone footstep thump
    playTone({
      type: 'triangle',
      freqStart: baseFreq,
      freqEnd: 78,
      duration: 0.055,
      gainPeak: 0.055,
    });

    // Subtle grit tick using short filtered noise burst
    const sampleCount = Math.floor(audio.sampleRate * 0.03);
    const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = stepToggle === 0 ? 950 : 1150;
    filter.Q.value = 1.4;

    const gain = audio.createGain();
    const now = audio.currentTime;
    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    src.start(now);
  }

  function playGem() {
    // Sparkling teal chime
    playTone({ type: 'sine', freqStart: 784, freqEnd: 800, delay: 0, duration: 0.16, gainPeak: 0.1 });
    playTone({ type: 'triangle', freqStart: 1174.7, freqEnd: 1185, delay: 0.055, duration: 0.22, gainPeak: 0.095 });
    playTone({ type: 'sine', freqStart: 1568, freqEnd: 1568, delay: 0.105, duration: 0.24, gainPeak: 0.05 });
  }

  function playKey() {
    // Bright brass key jingle
    playTone({ type: 'triangle', freqStart: 1046.5, freqEnd: 1046.5, delay: 0, duration: 0.09, gainPeak: 0.09 });
    playTone({ type: 'triangle', freqStart: 1318.5, freqEnd: 1318.5, delay: 0.05, duration: 0.11, gainPeak: 0.09 });
    playTone({ type: 'sine', freqStart: 1568, freqEnd: 1580, delay: 0.1, duration: 0.18, gainPeak: 0.08 });
  }

  function playUnlock() {
    // Heavy iron latch + warm resolving fifth
    playTone({ type: 'square', freqStart: 190, freqEnd: 110, delay: 0, duration: 0.07, gainPeak: 0.06 });
    playTone({ type: 'triangle', freqStart: 392, freqEnd: 392, delay: 0.05, duration: 0.18, gainPeak: 0.09 });
    playTone({ type: 'triangle', freqStart: 587.3, freqEnd: 587.3, delay: 0.11, duration: 0.24, gainPeak: 0.09 });
  }

  function playLockedClunk() {
    // Dull heavy clunk on locked door
    playTone({ type: 'square', freqStart: 135, freqEnd: 62, delay: 0, duration: 0.11, gainPeak: 0.085 });
    playTone({ type: 'triangle', freqStart: 98, freqEnd: 54, delay: 0.04, duration: 0.13, gainPeak: 0.08 });
  }

  function playTrap() {
    // Tense warning buzz/alarm when stepping on a floor trap
    playTone({ type: 'sawtooth', freqStart: 277.2, freqEnd: 196, delay: 0, duration: 0.22, gainPeak: 0.085 });
    playTone({ type: 'triangle', freqStart: 207.6, freqEnd: 138.6, delay: 0.06, duration: 0.26, gainPeak: 0.095 });
  }

  function playExitFanfare() {
    // Warm rising victory fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      playTone({
        type: idx === notes.length - 1 ? 'sine' : 'triangle',
        freqStart: freq,
        freqEnd: freq,
        delay: idx * 0.085,
        duration: idx === notes.length - 1 ? 0.55 : 0.24,
        gainPeak: idx === notes.length - 1 ? 0.11 : 0.085,
      });
    });
    // Warm bass root under the final chord
    playTone({
      type: 'sine',
      freqStart: 261.63,
      freqEnd: 261.63,
      delay: 0.255,
      duration: 0.6,
      gainPeak: 0.08,
    });
  }

  function playUiTick() {
    playTone({ type: 'sine', freqStart: 520, freqEnd: 600, delay: 0, duration: 0.06, gainPeak: 0.05 });
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    playStep,
    playGem,
    playKey,
    playUnlock,
    playLockedClunk,
    playTrap,
    playExitFanfare,
    playUiTick,
  };
}
