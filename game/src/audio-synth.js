// Procedural WebAudio: paper-fold whoosh, pickup chime, delivery fanfare,
// soft engine hum. No audio files, no network. N toggles mute.
export function createAudio() {
  let ctx = null, muted = false, engine = null, engineGain = null;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slideTo = 0) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noiseBurst(dur, vol, filterFreq) {
    if (muted || !ensure()) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }
  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (muted) this.engine(0); return muted; },
    fold() { noiseBurst(0.7, 0.22, 900); tone(180, 0.7, 'triangle', 0.06, 0, 520); },
    unfold() { noiseBurst(0.6, 0.18, 600); tone(520, 0.6, 'triangle', 0.05, 0, 180); },
    pickup() { tone(660, 0.14, 'triangle', 0.14); tone(990, 0.2, 'triangle', 0.12, 0.1); },
    deliver() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.13, i * 0.09)); },
    denied() { tone(160, 0.18, 'square', 0.05); },
    step() { noiseBurst(0.05, 0.03, 400); },
    engine(speed01) {
      if (muted || speed01 <= 0) {
        if (engineGain) engineGain.gain.value = 0;
        return;
      }
      if (!ensure()) return;
      if (!engine) {
        engine = ctx.createOscillator(); engine.type = 'sawtooth';
        engineGain = ctx.createGain(); engineGain.gain.value = 0;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        engine.connect(f).connect(engineGain).connect(ctx.destination);
        engine.start();
      }
      engine.frequency.value = 55 + speed01 * 95;
      engineGain.gain.value = 0.015 + speed01 * 0.035;
    },
  };
}
