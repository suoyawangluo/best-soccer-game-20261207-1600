// All sound is synthesised with WebAudio — no audio files, no network.
// A kick is a filtered thump, a whistle is two piercing tones, a goal is a
// swell of filtered noise (the crowd) over a rising chord.
export function createSoundBank() {
  let ctx = null;
  let master = null;
  let crowdGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Resume the context from a user gesture; silent until then. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function thump(power) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
    gain.gain.setValueAtTime(0.35 + 0.45 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  function whistle(times) {
    if (!ensure()) return;
    let t = ctx.currentTime + 0.02;
    for (let i = 0; i < times; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.03);
      gain.gain.setValueAtTime(0.12, t + 0.22);
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.3);
      t += 0.34;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** The crowd roar: noise through a band-pass, swelling then fading. */
  function cheer(big) {
    if (!ensure()) return;
    const seconds = big ? 3.2 : 1.4;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(seconds);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(big ? 0.5 : 0.22, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
    source.stop(t + seconds);
  }

  /** A low crowd bed that loops quietly under play; its level follows excitement. */
  function startCrowdBed() {
    if (!ensure() || crowdGain) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 500;
    filter.Q.value = 0.4;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.03;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function setExcitement(level) {
    if (crowdGain) crowdGain.gain.value = 0.02 + 0.16 * level;
  }

  return { unlock, thump, whistle, cheer, startCrowdBed, setExcitement };
}
