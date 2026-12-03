// All sound is synthesised: an engine hum that tracks speed, a skid hiss,
// a scrape thud and the countdown beeps. WebAudio only, nothing loaded from
// a file, and it stays silent until the player first interacts (browsers
// demand a gesture before audio may start).

export function createAudio() {
  let ac = null;
  let humOsc = null;
  let humGain = null;
  let hissSrc = null;
  let hissGain = null;
  let silent = false;

  function open() {
    if (ac) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      humOsc = ac.createOscillator();
      humOsc.type = 'sawtooth';
      humGain = ac.createGain();
      humGain.gain.value = 0;
      const lowpass = ac.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 900;
      humOsc.connect(lowpass);
      lowpass.connect(humGain);
      humGain.connect(ac.destination);
      humOsc.start();
      const noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const samples = noiseBuf.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
      hissSrc = ac.createBufferSource();
      hissSrc.buffer = noiseBuf;
      hissSrc.loop = true;
      const bandpass = ac.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1100;
      hissGain = ac.createGain();
      hissGain.gain.value = 0;
      hissSrc.connect(bandpass);
      bandpass.connect(hissGain);
      hissGain.connect(ac.destination);
      hissSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, delay, length = 0.14, volume = 0.22) {
    if (!ac || silent) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const startAt = ac.currentTime + delay;
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + length);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(startAt);
    osc.stop(startAt + length + 0.05);
  }

  const api = {
    /** Call from a user gesture (click / key) to unlock audio. */
    unlock() {
      if (open() && ac.state === 'suspended') void ac.resume();
    },
    /** Engine note follows speed; the skid hiss follows drifting. */
    update(speed, drifting, racing) {
      if (!ac || silent) return;
      const level = racing ? 0.045 + Math.min(0.05, Math.abs(speed) / 7000) : 0;
      humGain.gain.setTargetAtTime(level, ac.currentTime, 0.08);
      humOsc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.55, ac.currentTime, 0.08);
      hissGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ac.currentTime, 0.06);
    },
    countdownBeep(step) {
      tone(step >= 3 ? 880 : 440, 0, step >= 3 ? 0.4 : 0.14);
    },
    thud() {
      tone(90, 0, 0.12, 0.25);
    },
    toggleMute() {
      silent = !silent;
      if (ac) {
        humGain.gain.value = 0;
        hissGain.gain.value = 0;
      }
      return silent;
    },
    get muted() {
      return silent;
    },
  };
  return api;
}
