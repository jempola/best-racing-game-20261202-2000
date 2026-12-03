// Synthesised sound: an engine hum that follows speed, a skid hiss, a
// scrape thud and the countdown beeps. WebAudio only, nothing loaded from a
// file, and it stays silent until the player first interacts (browsers
// require a gesture before audio may start).

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = noise;
      skidSource.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, length = 0.14, volume = 0.22) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + length + 0.05);
  }

  return {
    /** Call from a user gesture (click / key) to unlock audio. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') void ctx.resume();
    },
    /** Engine note follows speed; skid hiss follows drifting. */
    update(speed, drifting, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.045 + Math.min(0.05, Math.abs(speed) / 7000) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.55, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ctx.currentTime, 0.06);
    },
    countdownBeep(step) {
      beep(step >= 3 ? 880 : 440, 0, step >= 3 ? 0.4 : 0.14);
    },
    thud() {
      beep(90, 0, 0.12, 0.25);
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
