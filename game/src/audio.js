// All sound is synthesised with the Web Audio API: no audio files, no
// network. A look-ahead sequencer plays the background music (a gentle
// plucked line by day, a low drone with sparse notes by night) and one-shot
// oscillators and filtered noise cover every action. Everything routes
// through one master gain, so M or the mute button silences the whole game.
import { makeRng } from './random.js';

const DAY_NOTES = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
const NIGHT_NOTES = [110.0, 130.81, 146.83, 164.81, 196.0, 220.0];

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let muted = false;
  try { muted = localStorage.getItem('emberfall-muted') === '1'; } catch { /* private mode */ }
  let seqTimer = null;
  let seqStep = 0;
  let seqNextTime = 0;
  let mode = 'day';
  let crackle = null;
  const rng = makeRng(20261201);

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    } catch { return false; }
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null, dest = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(dest || sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, type = 'bandpass', when = 0, q = 1) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0); src.stop(t0 + dur);
  }

  // One sequencer step: an 8th note at 96 bpm. Day plucks a wandering
  // pentatonic line; night holds a low drone and drops a sparse minor note.
  function scheduleStep(step, time) {
    if (!ctx) return;
    const ahead = time - ctx.currentTime;
    if (mode === 'day') {
      if (step % 2 === 0) {
        const n = DAY_NOTES[Math.floor(rng.next() * DAY_NOTES.length)];
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = 'triangle'; osc.frequency.value = n;
        g.gain.setValueAtTime(0, time);
        g.gain.linearRampToValueAtTime(0.5, time + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.55);
        osc.connect(g); g.connect(musicGain); osc.start(time); osc.stop(time + 0.6);
        if (step % 8 === 4) tone(n / 2, 0.9, 'sine', 0.25, ahead, null, musicGain);
      }
    } else {
      if (step === 0) tone(55, 2.4, 'sine', 0.4, ahead, null, musicGain);
      if (step % 8 === 0) tone(82.41, 2.2, 'sine', 0.22, ahead, null, musicGain);
      if (step % 4 === 2 && rng.chance(0.4)) {
        const n = NIGHT_NOTES[Math.floor(rng.next() * NIGHT_NOTES.length)];
        tone(n, 1.1, 'sine', 0.16, ahead, null, musicGain);
      }
    }
  }

  function tick() {
    if (!ctx) return;
    const stepDur = 60 / 96 / 2;
    while (seqNextTime < ctx.currentTime + 0.12) {
      scheduleStep(seqStep, seqNextTime);
      seqStep = (seqStep + 1) % 16;
      seqNextTime += stepDur;
    }
  }

  function startCrackle() {
    if (!ctx || crackle) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0.05;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start();
    crackle = { src, gain: g };
  }

  return {
    get muted() { return muted; },
    unlock() { if (ensure()) { startCrackle(); if (!seqTimer) { seqNextTime = ctx.currentTime + 0.05; seqTimer = setInterval(tick, 25); } } },
    setMode(m) { mode = m; },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem('emberfall-muted', m ? '1' : '0'); } catch { /* ignore */ }
      if (master) master.gain.value = m ? 0 : 0.9;
    },
    // Fire loudness follows how close the player stands to the campfire.
    setFireLevel(v) { if (crackle) crackle.gain.gain.value = 0.015 + 0.06 * v; },
    sfx: {
      chop() { noise(0.09, 0.5, 900, 'bandpass', 0, 0.8); tone(140, 0.09, 'square', 0.16, 0, 70); },
      pickup() { tone(660, 0.09, 'sine', 0.22, 0, 990); },
      craft() { tone(523.25, 0.14, 'triangle', 0.25); tone(783.99, 0.22, 'triangle', 0.25, 0.09); },
      hit() { noise(0.08, 0.45, 1400, 'bandpass', 0, 0.7); tone(220, 0.08, 'square', 0.14, 0, 110); },
      hurt() { tone(320, 0.22, 'sawtooth', 0.2, 0, 130); },
      enemyDie() { tone(420, 0.3, 'square', 0.14, 0, 60); noise(0.18, 0.2, 700, 'lowpass'); },
      gather() { tone(880, 0.07, 'sine', 0.18, 0, 1320); },
      eat() { tone(440, 0.08, 'sine', 0.2); tone(550, 0.1, 'sine', 0.2, 0.08); },
      place() { noise(0.12, 0.4, 500, 'lowpass'); tone(180, 0.12, 'triangle', 0.22, 0, 90); },
      denied() { tone(160, 0.16, 'square', 0.16, 0, 110); },
      dawn() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.5, 'triangle', 0.2, i * 0.12)); },
      win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.6, 'triangle', 0.22, i * 0.14)); },
      lose() { [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, 0.7, 'sawtooth', 0.14, i * 0.18)); },
      click() { tone(700, 0.05, 'sine', 0.15); },
    },
  };
}
