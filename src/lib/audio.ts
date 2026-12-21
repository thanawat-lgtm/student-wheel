// Web Audio API + Web Speech API (Thai th-TH) sound engine

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextCtor();
  }
  return audioCtx;
}

/**
 * Call inside a user click gesture to unlock browser autoplay policy
 * for both Web Audio API and Web Speech API.
 */
export async function unlockAudio(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore resume errors if browser blocks it
    }
  }

  // Play a tiny silent buffer so Safari/Chrome fully unlocks audio
  if (ctx) {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore
    }
  }

  // Warm up speechSynthesis voices list
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
  }
}

/**
 * Crisp mechanical tick sound for wheel slices
 */
export function playTickSound(volume = 0.16): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(920, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.032);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.04);
}

/**
 * Subtle alert chime when a station starts spinning
 */
export function playSpinStartSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const notes = [523.25, 659.25]; // C5 -> E5
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.07;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.18);
  });
}

/**
 * Celebratory fanfare played when a winner modal pops up on the main display
 */
export function playWinnerFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  // Bright major arpeggio: C5, E5, G5, C6 + chord shimmer
  const sequence = [
    { freq: 523.25, time: 0.0, duration: 0.18, gain: 0.18 },
    { freq: 659.25, time: 0.09, duration: 0.18, gain: 0.18 },
    { freq: 783.99, time: 0.18, duration: 0.2, gain: 0.2 },
    { freq: 1046.5, time: 0.28, duration: 0.55, gain: 0.22 },
    { freq: 783.99, time: 0.28, duration: 0.5, gain: 0.12 },
    { freq: 659.25, time: 0.28, duration: 0.5, gain: 0.12 },
  ];

  sequence.forEach((note) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + note.time;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(note.freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(note.gain, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + note.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + note.duration + 0.03);
  });
}

/**
 * Speak winner name in Thai using Web Speech API (th-TH)
 */
export function speakThaiWinner(studentName: string, stationName: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  try {
    window.speechSynthesis.cancel();
    const text = `ขอแสดงความยินดีกับ ${studentName} ระดับชั้น ${stationName}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'th-TH';
    utterance.rate = 0.96;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const thaiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('th'));
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported devices
  }
}

export function stopThaiSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}
