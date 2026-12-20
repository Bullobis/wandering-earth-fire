/* WebAudio 合成音效（无外部音频文件） —— 运载车引擎 / 风噪 / 提示音 */
export const Sound = {
  ctx: null, master: null, engine: null, engineGain: null, windGain: null, boostGain: null, noiseBuf: null, muted: false, ready: false,
  init() {
    if (this.ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = this.ctx = new AC();
      const master = this.master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 42;
      const osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = 84;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.8;
      const eg = ctx.createGain(); eg.gain.value = 0.0;
      osc.connect(lp); osc2.connect(lp); lp.connect(eg); eg.connect(master); osc.start(); osc2.start();
      const base = ctx.createOscillator(); base.type = 'square'; base.frequency.value = 26;
      const bg = ctx.createGain(); bg.gain.value = 0.022; base.connect(bg); bg.connect(master); base.start();
      this.engine = { osc, osc2, lp }; this.engineGain = eg;
      const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.55;
      const wg = ctx.createGain(); wg.gain.value = 0.0;
      ns.connect(bp); bp.connect(wg); wg.connect(master); ns.start();
      this.windGain = wg; this.windFilter = bp;
      const bo = ctx.createOscillator(); bo.type = 'sawtooth'; bo.frequency.value = 120;
      const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 900; bf.Q.value = 0.9;
      const bog = ctx.createGain(); bog.gain.value = 0.0;
      bo.connect(bf); bf.connect(bog); bog.connect(master); bo.start();
      this.boostGain = bog; this.boostOsc = bo;
      this.ready = true;
    } catch (e) { /* 静默失败 */ }
  },
  resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} },
  setMuted(m) { this.muted = m; try { if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05); } catch (e) {} },
  silence() {
    if (!this.ready) return;
    try {
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, t, 0.12);
      this.windGain.gain.setTargetAtTime(0, t, 0.12);
      this.boostGain.gain.setTargetAtTime(0, t, 0.08);
    } catch (e) {}
  },
  /** 运载车引擎（speed01: 0..1.2, throttle: -1..1, boostOn: bool） */
  update(speed01, throttle, boostOn, dt) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    try {
      const f = 42 + speed01 * 150;
      this.engine.osc.frequency.setTargetAtTime(f, t, 0.08);
      this.engine.osc2.frequency.setTargetAtTime(f * 2.01, t, 0.08);
      this.engine.lp.frequency.setTargetAtTime(300 + speed01 * 900 + (boostOn ? 500 : 0), t, 0.1);
      this.engineGain.gain.setTargetAtTime(0.045 + 0.075 * Math.abs(throttle) + speed01 * 0.03, t, 0.12);
      this.windGain.gain.setTargetAtTime(0.012 + speed01 * speed01 * 0.11, t, 0.2);
      this.windFilter.frequency.setTargetAtTime(420 + speed01 * 520, t, 0.2);
      this.boostGain.gain.setTargetAtTime(boostOn ? 0.055 : 0.0, t, 0.1);
      this.boostOsc.frequency.setTargetAtTime(110 + speed01 * 140, t, 0.1);
    } catch (e) {}
  },
  /** 太空电梯轿厢：低沉的牵引电机嗡鸣 + 风啸（intensity 0..1.5） */
  updateElevator(intensity) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    try {
      const i = Math.max(0, Math.min(1.5, intensity));
      this.engine.osc.frequency.setTargetAtTime(34 + i * 70, t, 0.15);
      this.engine.osc2.frequency.setTargetAtTime((34 + i * 70) * 2.02, t, 0.15);
      this.engine.lp.frequency.setTargetAtTime(160 + i * 620, t, 0.15);
      this.engineGain.gain.setTargetAtTime(0.03 + i * 0.07, t, 0.15);
      this.windGain.gain.setTargetAtTime(0.01 + i * i * 0.13, t, 0.2);
      this.windFilter.frequency.setTargetAtTime(300 + i * 780, t, 0.2);
      this.boostGain.gain.setTargetAtTime(0, t, 0.1);
    } catch (e) {}
  },
  blip(freq = 880, dur = 0.12, type = 'sine', vol = 0.14) {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g); g.connect(this.master); o.start(); o.stop(ctx.currentTime + dur + 0.02);
    } catch (e) {}
  },
  thud() {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.35);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.5, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(); s.stop(ctx.currentTime + 0.42);
    } catch (e) {}
  },
  /** 长吼：点火 / 加速（f0→f1 扫频噪声） */
  roar(dur = 2.5, vol = 0.35, freq = 180) {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(freq * 6, ctx.currentTime + dur * 0.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(); s.stop(ctx.currentTime + dur + 0.05);
    } catch (e) {}
  },
};