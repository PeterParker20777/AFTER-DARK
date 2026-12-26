// AFTER DARK — central audio system.
// Sounds are synthesized with the Web Audio API, so no audio files are needed.
// Audio only starts after a user gesture (browser autoplay rules), is quiet by
// default, and every call respects the global sound toggle.

const SOUND_KEY = "ad_sound";
let ctx = null;

export function isSoundOn() {
  try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; }
}

export function setSoundOn(on) {
  try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* storage blocked: keep runtime state only */ }
}

function getContext() {
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// Call from a real user gesture (click/keydown) so later sounds are allowed.
export function unlockAudio() {
  if (isSoundOn()) getContext();
}

// Each note: [frequency Hz, duration s, peak volume, waveform]
const SOUNDS = {
  click:  [[700, 0.05, 0.05, "triangle"]],
  select: [[520, 0.06, 0.05, "triangle"], [780, 0.08, 0.04, "triangle"]],
  open:   [[220, 0.22, 0.05, "sine"], [330, 0.28, 0.05, "sine"]],
  reveal: [[196, 0.35, 0.06, "sine"], [147, 0.6, 0.05, "sine"]],
  win:    [[523, 0.14, 0.06, "triangle"], [659, 0.14, 0.06, "triangle"], [784, 0.35, 0.07, "triangle"]],
  fail:   [[330, 0.2, 0.06, "sawtooth"], [247, 0.2, 0.06, "sawtooth"], [196, 0.55, 0.05, "sawtooth"]],
  // Game-specific cues for THE TRAITOR
  tick:   [[1200, 0.04, 0.05, "square"]],
  task:   [[660, 0.08, 0.06, "triangle"], [880, 0.08, 0.06, "triangle"], [1320, 0.2, 0.07, "triangle"]],
  wrong:  [[180, 0.12, 0.07, "sawtooth"], [140, 0.18, 0.07, "sawtooth"]],
  alarm:  [[440, 0.18, 0.08, "square"], [330, 0.18, 0.08, "square"], [440, 0.18, 0.08, "square"], [330, 0.3, 0.08, "square"]],
  kill:   [[110, 0.35, 0.09, "sawtooth"], [82, 0.5, 0.09, "sawtooth"]]
};

export function playSound(name) {
  if (!isSoundOn()) return;
  const notes = SOUNDS[name];
  const audio = getContext();
  if (!notes || !audio) return;
  let t = audio.currentTime;
  notes.forEach(([freq, dur, peak, wave]) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
    t += dur * 0.85;
  });
}
