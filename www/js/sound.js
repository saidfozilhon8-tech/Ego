// Звук без файлов: всё синтезируется в браузере (Web Audio). Бодрая спокойная музыка и звуки действий.
(function (root) {
  'use strict';
  const EG = root.EG = root.EG || {};
  let ctx = null, master = null, sfxGain = null, musGain = null, noiseBuf = null, musicTimer = null, step = 0;
  const state = { sound: 1, music: 1 };
  const PENT = [0, 2, 4, 7, 9];
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  function init() {
    if (ctx || typeof AudioContext === 'undefined') { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new AudioContext();
      master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
      sfxGain = ctx.createGain(); sfxGain.gain.value = state.sound; sfxGain.connect(master);
      musGain = ctx.createGain(); musGain.gain.value = state.music * 0.22; musGain.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startMusic();
    } catch (e) { ctx = null; }
  }
  function tone(freq, t0, dur, type, vol, dest, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxGain); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, vol, f0, f1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t0); s.stop(t0 + dur + 0.05);
  }
  const SFX = {
    click(t) { tone(660, t, 0.07, 'triangle', 0.25); },
    place(t) { tone(220, t, 0.09, 'square', 0.2); tone(330, t + 0.07, 0.09, 'square', 0.18); },
    done(t) { [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.08, 0.25, 'triangle', 0.28)); },
    coin(t) { tone(988, t, 0.08, 'square', 0.18); tone(1319, t + 0.07, 0.2, 'square', 0.18); },
    bad(t) { tone(220, t, 0.25, 'sawtooth', 0.2, null, 140); },
    alert(t) { for (let i = 0; i < 3; i++) { tone(880, t + i * 0.22, 0.1, 'square', 0.22); tone(660, t + i * 0.22 + 0.1, 0.1, 'square', 0.22); } },
    launch(t) { noise(t, 1.2, 0.5, 1800, 200); tone(120, t, 1.0, 'sawtooth', 0.15, null, 400); },
    boom(t) { noise(t, 1.1, 0.9, 900, 60); tone(70, t, 0.6, 'sine', 0.6, null, 30); },
    intercept(t) { noise(t, 0.35, 0.4, 5000, 600); tone(1200, t, 0.18, 'triangle', 0.2, null, 300); },
    offer(t) { tone(587, t, 0.15, 'triangle', 0.25); tone(880, t + 0.14, 0.25, 'triangle', 0.25); }
  };
  let last = {};
  function play(name) {
    if (!ctx || !state.sound || !SFX[name]) return;
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.06) return; // не спамим одним звуком
    last[name] = now; SFX[name](now);
  }
  // Музыка: мягкий светлый арпеджио в пентатонике, смена тональности каждые 8 тактов.
  function startMusic() {
    const roots = [60, 57, 62, 55];
    const beat = () => {
      if (!ctx || !state.music || document.hidden) return;
      const t = ctx.currentTime + 0.05, bar = Math.floor(step / 8), root = roots[bar % roots.length];
      const n = root + PENT[(step * 3 + (step >> 2)) % 5] + (step % 8 < 4 ? 12 : 0);
      tone(midi(n), t, 0.9, 'sine', 0.5, musGain);
      if (step % 8 === 0) { tone(midi(root - 12), t, 3.2, 'triangle', 0.5, musGain); tone(midi(root + 4), t, 3.2, 'sine', 0.25, musGain); }
      step++;
    };
    musicTimer = setInterval(beat, 420);
  }
  EG.sound = {
    init, play,
    set(opts) {
      if (opts.sound !== undefined) state.sound = opts.sound ? 1 : 0;
      if (opts.music !== undefined) state.music = opts.music ? 1 : 0;
      if (sfxGain) { sfxGain.gain.value = state.sound; musGain.gain.value = state.music * 0.22; }
    },
    state
  };
  if (typeof document !== 'undefined') {
    const unlock = () => init();
    document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);
    document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button'); if (b) play('click'); }, true);
  }
})(typeof window !== 'undefined' ? window : globalThis);
