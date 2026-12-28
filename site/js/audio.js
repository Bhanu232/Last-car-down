// All sound is synthesised here: an original waltz for zither, harmonium and a hummed voice, plus machines, weather and footsteps.
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Marit's song. [beat, midi, length] in 3/4; a raised fourth gives it its mountain colour.
const SONG = [
  [0, 69, 1.5],
  [1.5, 66, 0.5],
  [2, 69, 1],
  [3, 71, 2],
  [5, 68, 1],
  [6, 69, 3],
  [9, 64, 1],
  [10, 66, 1],
  [11, 68, 1],
  [12, 74, 1.5],
  [13.5, 73, 0.5],
  [14, 71, 1],
  [15, 68, 2],
  [17, 71, 1],
  [18, 69, 3],
  [21, 66, 2.6],
  [24, 78, 2],
  [26, 76, 1],
  [27, 73, 2],
  [29, 74, 1],
  [30, 71, 1.5],
  [31.5, 69, 0.5],
  [32, 68, 1],
  [33, 69, 3],
  [36, 62, 1],
  [37, 66, 1],
  [38, 69, 1],
  [39, 73, 2],
  [41, 71, 1],
  [42, 64, 1.5],
  [43.5, 66, 0.5],
  [44, 68, 1],
  [45, 62, 2.8],
];
const CHORDS = [
  [50, 57, 62, 66],
  [50, 56, 64, 68],
  [50, 57, 62, 69],
  [47, 54, 62, 66],
  [45, 57, 61, 64],
  [52, 56, 59, 64],
  [45, 57, 61, 69],
  [50, 57, 62, 66],
  [47, 54, 62, 66],
  [49, 57, 61, 64],
  [52, 56, 59, 68],
  [45, 57, 61, 64],
  [50, 57, 62, 66],
  [54, 57, 61, 66],
  [52, 56, 62, 64],
  [50, 57, 62, 66],
];

export class Sound {
  constructor() {
    this.on = false;
    this.vol = 0.8;
    this.melody = 1;
    this.mood = 'none';
    this.beat = 0;
    this.loops = {};
    this.zone = '';
  }
  start() {
    if (this.on) {
      this.c.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.c = new AC());
    this.on = true;
    c.resume?.();
    const m = (this.master = c.createGain());
    m.gain.value = this.vol;
    const cp = c.createDynamicsCompressor();
    cp.threshold.value = -14;
    cp.ratio.value = 3;
    const up = c.createGain();
    up.gain.value = 2.3;
    m.connect(cp);
    cp.connect(up);
    up.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
      d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    const ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < a.length; i++) {
        const t = i / c.sampleRate;
        lp += (Math.random() * 2 - 1 - lp) * (0.55 * Math.exp(-t * 1.1) + 0.06);
        a[i] = lp * Math.exp(-t * 2.1) * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    const bus = (g, wet) => {
      const b = c.createGain();
      b.gain.value = g;
      b.connect(m);
      const s = c.createGain();
      s.gain.value = wet;
      b.connect(s);
      s.connect(this.rev);
      return b;
    };
    this.rev = c.createConvolver();
    this.rev.buffer = ir;
    const rg = c.createGain();
    rg.gain.value = 0.9;
    this.rev.connect(rg);
    rg.connect(m);
    this.music = bus(0.55, 0.45);
    this.fx = bus(0.8, 0.16);
    this.amb = bus(0.55, 0.06);
    this.pluckBuf = {};
    this.mel = c.createGain();
    this.mel.connect(this.music);
    this.plk = c.createGain();
    this.plk.connect(this.music);
    this.pad = c.createGain();
    this.pad.connect(this.music);
    this.pad.gain.value = 0.0;
    this.wind();
    this.next = c.currentTime + 0.3;
    this.tick = setInterval(() => this.sched(), 90);
  }
  setVol(v) {
    this.vol = v;
    if (this.on) this.master.gain.setTargetAtTime(v, this.c.currentTime, 0.05);
  }
  pluck(m, t, g = 0.3, out = this.plk) {
    const c = this.c;
    let b = this.pluckBuf[m];
    if (!b) {
      const f = hz(m),
        N = Math.max(2, Math.round(c.sampleRate / f - 0.5)),
        L = (c.sampleRate * 2.6) | 0;
      b = this.pluckBuf[m] = c.createBuffer(1, L, c.sampleRate);
      const d = b.getChannelData(0),
        r = new Float32Array(N);
      for (let i = 0; i < N; i++) r[i] = (Math.random() * 2 - 1) * 0.5 + Math.sin((i / N) * 6.283 * 3) * 0.35;
      let p = 0,
        o = 0;
      const k = 0.4965 - Math.max(0, m - 60) * 0.00006;
      for (let i = 0; i < L; i++) {
        const j = (p + 1) % N;
        const v = (r[p] + r[j]) * k;
        o = o * 0.25 + r[p] * 0.75;
        d[i] = o * Math.min(1, i / 60);
        r[p] = v;
        p = j;
      }
      b.rate = (f * (N + 0.5)) / c.sampleRate;
    }
    const s = c.createBufferSource(),
      a = c.createGain(),
      l = c.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = 2600 + g * 4200;
    s.buffer = b;
    s.playbackRate.value = b.rate;
    s.detune.value = (Math.random() - 0.5) * 5;
    a.gain.setValueAtTime(g, t);
    a.gain.setTargetAtTime(0, t + 1.6, 0.35);
    s.connect(l);
    l.connect(a);
    a.connect(out);
    s.start(t);
    s.stop(t + 2.6);
  }
  reed(ms, t, dur, g = 0.05) {
    const c = this.c;
    ms.forEach((m, i) => {
      for (const dt of [-5, 6]) {
        const o = c.createOscillator(),
          a = c.createGain(),
          f = c.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = dt;
        f.type = 'lowpass';
        f.frequency.value = 620;
        a.gain.setValueAtTime(0, t);
        a.gain.linearRampToValueAtTime(g / (1 + i * 0.35), t + dur * 0.35);
        a.gain.linearRampToValueAtTime((g * 0.7) / (1 + i * 0.35), t + dur * 0.7);
        a.gain.linearRampToValueAtTime(0, t + dur * 1.25);
        o.connect(f);
        f.connect(a);
        a.connect(this.pad);
        o.start(t);
        o.stop(t + dur * 1.3);
      }
    });
  }
  hum(m, t, dur, g = 0.16, out = this.mel, low = 0) {
    // closed-mouth voice: soft source through two formants
    const c = this.c,
      o = c.createOscillator(),
      o2 = c.createOscillator(),
      a = c.createGain(),
      v = c.createOscillator(),
      vg = c.createGain(),
      f1 = c.createBiquadFilter(),
      f2 = c.createBiquadFilter(),
      mx = c.createGain();
    const f = hz(m - low);
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.985, t);
    o.frequency.setTargetAtTime(f, t, 0.06);
    o2.frequency.value = f;
    v.frequency.value = 5.1;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(0.5, dur * 0.6));
    v.connect(vg);
    vg.connect(o.frequency);
    vg.connect(o2.frequency);
    const g2 = c.createGain();
    g2.gain.value = 0.16;
    f1.type = 'bandpass';
    f1.frequency.value = low ? 270 : 340;
    f1.Q.value = 1.1;
    f2.type = 'bandpass';
    f2.frequency.value = low ? 780 : 980;
    f2.Q.value = 5;
    o.connect(mx);
    o2.connect(g2);
    g2.connect(f2);
    f2.connect(mx);
    o2.connect(f1);
    f1.connect(mx);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + 0.1);
    a.gain.setValueAtTime(g, t + dur * 0.75);
    a.gain.linearRampToValueAtTime(0, t + dur * 1.02);
    mx.connect(a);
    a.connect(out);
    for (const x of [o, o2, v]) {
      x.start(t);
      x.stop(t + dur * 1.1);
    }
  }
  // moods: none, hall, cold, tense, title, ride, still
  setMood(m) {
    if (this.mood === m) return;
    this.mood = m;
    if (!this.on) return;
    const t = this.c.currentTime,
      P = {
        none: [0, 0],
        hall: [0.9, 0.55],
        cold: [0.45, 0.7],
        tense: [0.0, 1.0],
        title: [1, 0.9],
        ride: [1, 1],
        still: [0.35, 0.35],
      }[m] || [0, 0];
    this.plk.gain.setTargetAtTime(P[0], t, 1.6);
    this.pad.gain.setTargetAtTime(P[1], t, 2);
  }
  setMelody(v) {
    this.melody = v;
    if (this.on) this.mel.gain.setTargetAtTime(v, this.c.currentTime, 0.8);
  }
  sched() {
    const c = this.c;
    if (c.state !== 'running') {
      this.next = c.currentTime + 0.3;
      return;
    }
    const q = { title: 0.66, hall: 0.7, cold: 0.86, tense: 1.05, ride: 0.68, still: 0.95 }[this.mood] || 0.7;
    while (this.next < c.currentTime + 0.35) {
      const b = this.beat % 48,
        bar = (b / 3) | 0,
        k = b % 3,
        ch = CHORDS[bar],
        t = this.next + Math.random() * 0.012;
      if (this.mood !== 'none') {
        if (k === 0) {
          if (this.mood !== 'tense') this.pluck(ch[0], t, 0.34);
          this.reed(
            this.mood === 'tense' ? [ch[0] - 12, ch[0] - 5, ch[2] - 12 + (bar % 2)] : [ch[0], ch[1], ch[2]],
            t,
            q * 3,
            this.mood === 'tense' ? 0.055 : 0.034,
          );
        } else if (
          this.mood !== 'tense' &&
          !(this.mood === 'cold' && Math.random() < 0.55) &&
          !(this.mood === 'still' && Math.random() < 0.7)
        ) {
          this.pluck(ch[k + 1], t, 0.17 + Math.random() * 0.06);
          if (this.mood !== 'cold' && Math.random() < 0.5)
            this.pluck(ch[1 + ((k + bar) % 3)] + 12, t + q * 0.5, 0.09);
        }
        const pass = ((this.beat / 48) | 0) % 2,
          sing = this.mood === 'title' || this.mood === 'ride' || (this.mood === 'hall' && pass === 0);
        if (sing && this.melody > 0.01)
          for (const [s, m, l] of SONG)
            if (s >= b && s < b + 1) {
              const at = t + (s - b) * q;
              this.pluck(m + 12, at, 0.15, this.mel);
              this.hum(
                m,
                at,
                l * q,
                this.mood === 'hall' ? 0.075 : 0.11,
                this.mel,
                this.mood === 'hall' ? 12 : 0,
              );
            }
      }
      this.beat++;
      this.next += q;
    }
  }
  phrase(n = 14, low = 12, g = 0.18) {
    if (!this.on) return 0;
    const t = this.c.currentTime + 0.1,
      q = 0.62;
    let e = 0;
    SONG.slice(0, n).forEach(([s, m, l]) => {
      this.hum(m, t + s * q, l * q, g, this.fx, low);
      e = (s + l) * q;
    });
    return e;
  }
  wind() {
    const c = this.c,
      s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = (this.wf = c.createBiquadFilter());
    f.type = 'bandpass';
    f.frequency.value = 420;
    f.Q.value = 0.8;
    const l = c.createOscillator(),
      lg = c.createGain();
    l.frequency.value = 0.11;
    lg.gain.value = 190;
    l.connect(lg);
    lg.connect(f.frequency);
    const l2 = c.createOscillator(),
      g2 = c.createGain();
    l2.frequency.value = 0.073;
    g2.gain.value = 0.35;
    const g = (this.wg = c.createGain());
    g.gain.value = 0.0;
    const t = c.createGain();
    t.gain.value = 0.7;
    l2.connect(g2);
    g2.connect(t.gain);
    s.connect(f);
    f.connect(t);
    t.connect(g);
    g.connect(this.amb);
    s.start();
    l.start();
    l2.start();
  }
  setZone(z) {
    if (!this.on || z === this.zone) return;
    this.zone = z;
    const t = this.c.currentTime,
      W = { hall: 0.1, platform: 0.62, winch: 0.12, shed: 0.22, deck: 0.9, car: 0.5, out: 0.85 }[z] ?? 0.4;
    this.wg.gain.setTargetAtTime(W, t, 0.5);
    this.wf.Q.setTargetAtTime(z === 'car' ? 2.2 : 0.8, t, 0.4);
    this.loop('stove', z === 'hall');
    this.loop('winch', z === 'winch' || z === 'platform', z === 'winch' ? 1 : 0.22);
  }
  loop(n, on, g = 1) {
    if (!this.on) return;
    const c = this.c;
    let L = this.loops[n];
    if (!L) {
      const o = c.createGain();
      o.gain.value = 0;
      o.connect(this.amb);
      L = this.loops[n] = { g: o };
      if (n === 'winch') {
        const a = c.createOscillator(),
          b = c.createOscillator(),
          f = c.createBiquadFilter(),
          x = c.createGain();
        a.type = 'sawtooth';
        a.frequency.value = 49;
        b.type = 'triangle';
        b.frequency.value = 98.6;
        f.type = 'lowpass';
        f.frequency.value = 210;
        x.gain.value = 0.16;
        a.connect(f);
        b.connect(f);
        f.connect(x);
        x.connect(o);
        a.start();
        b.start();
        L.a = a;
        L.b = b;
        L.f = f;
        const s = c.createBufferSource();
        s.buffer = this.noise;
        s.loop = true;
        const sf = c.createBiquadFilter();
        sf.type = 'bandpass';
        sf.frequency.value = 160;
        const sg = c.createGain();
        sg.gain.value = 0.22;
        s.connect(sf);
        sf.connect(sg);
        sg.connect(o);
        s.start();
      }
      if (n === 'static') {
        const s = c.createBufferSource();
        s.buffer = this.noise;
        s.loop = true;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 1500;
        f.Q.value = 0.6;
        s.connect(f);
        f.connect(o);
        s.start();
        L.f = f;
      }
      if (n === 'tone') {
        const a = c.createOscillator(),
          b = c.createOscillator();
        a.frequency.value = 220;
        b.frequency.value = 331;
        const x = c.createGain();
        x.gain.value = 0.12;
        a.connect(x);
        b.connect(x);
        x.connect(o);
        a.start();
        b.start();
        L.a = a;
        L.b = b;
      }
      if (n === 'stove')
        L.int = setInterval(() => {
          if (o.gain.value > 0.05 && c.state === 'running' && Math.random() < 0.35)
            this.burst(1200 + Math.random() * 3200, 0.012 + Math.random() * 0.02, 0.1 * Math.random(), o);
        }, 130);
    }
    L.g.gain.setTargetAtTime(on ? g : 0, c.currentTime, 0.35);
    return L;
  }
  burst(f, d, g, out = this.fx, type = 'bandpass', q = 1.2, at = 0) {
    if (!this.on) return;
    const c = this.c,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      a = c.createGain();
    s.buffer = this.noise;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    a.gain.setValueAtTime(g, t);
    a.gain.exponentialRampToValueAtTime(0.0004, t + d);
    s.connect(b);
    b.connect(a);
    a.connect(out);
    s.start(t, Math.random() * 3);
    s.stop(t + d + 0.05);
  }
  tone(f, d, g, type = 'sine', at = 0, to = null, out = this.fx) {
    if (!this.on) return;
    const c = this.c,
      t = c.currentTime + at,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    a.gain.setValueAtTime(g, t);
    a.gain.exponentialRampToValueAtTime(0.0004, t + d);
    o.connect(a);
    a.connect(out);
    o.start(t);
    o.stop(t + d + 0.05);
  }
  step(sf) {
    const r = 0.85 + Math.random() * 0.3;
    if (sf === 'snow') {
      this.burst(900 * r, 0.13, 0.16, this.fx, 'bandpass', 0.7);
      this.burst(2600 * r, 0.08, 0.06, this.fx, 'bandpass', 0.8, 0.03);
    } else if (sf === 'wood') {
      this.burst(210 * r, 0.08, 0.34, this.fx, 'lowpass', 1);
      this.tone(96 * r, 0.09, 0.16, 'sine', 0, 62);
      this.burst(1500 * r, 0.03, 0.05);
    } else {
      this.burst(420 * r, 0.06, 0.2, this.fx, 'lowpass', 1);
      this.burst(2300 * r, 0.035, 0.055);
    }
  }
  bell(n = 1, g = 0.3, f = 587, gap = 0.95) {
    for (let i = 0; i < n; i++)
      [
        [1, 2.6, 1],
        [2.0, 1.8, 0.55],
        [2.41, 1.4, 0.4],
        [3.01, 1.0, 0.28],
        [4.52, 0.6, 0.16],
        [5.36, 0.4, 0.1],
      ].forEach(([r, d, a]) =>
        this.tone(f * r * (1 + (Math.random() - 0.5) * 0.001), d, g * a * 0.5, 'sine', i * gap),
      );
  }
  punch() {
    this.burst(2800, 0.03, 0.5, this.fx, 'highpass', 0.7);
    this.tone(170, 0.07, 0.5, 'square', 0.012, 70);
    this.burst(900, 0.05, 0.3, this.fx, 'bandpass', 1, 0.06);
  }
  ui() {
    this.burst(3200, 0.018, 0.1);
  }
  hover() {
    this.burst(5200, 0.01, 0.035);
  }
  radio(on = true) {
    this.burst(1800, 0.16, 0.16, this.fx, 'bandpass', 0.5);
    this.tone(on ? 1180 : 840, 0.07, 0.05, 'square', 0.12);
  }
  door() {
    this.burst(320, 0.22, 0.2, this.fx, 'lowpass', 1);
    this.tone(210, 0.5, 0.018, 'sawtooth', 0.02, 330);
    this.burst(140, 0.12, 0.5, this.fx, 'lowpass', 1, 0.42);
  }
  clunk(g = 1) {
    this.burst(180, 0.25, 0.9 * g, this.fx, 'lowpass', 1);
    this.tone(74, 0.4, 0.5 * g, 'sine', 0, 38);
    this.burst(1400, 0.08, 0.16 * g, this.fx, 'bandpass', 2, 0.02);
  }
  lampOff() {
    this.clunk(0.55);
    this.tone(120, 0.5, 0.05, 'sawtooth', 0, 50);
  }
  clock() {
    this.burst(2400, 0.02, 0.09, this.fx, 'bandpass', 6);
  }
  tuneOn() {
    this.loop('static', true, 0.3);
    this.loop('tone', true, 0.0);
    this.music.gain.setTargetAtTime(0.1, this.c?.currentTime ?? 0, 0.4);
  }
  tune(c01, machine) {
    if (!this.on) return;
    const t = this.c.currentTime,
      S = this.loops.static,
      T = this.loops.tone;
    if (!S) return;
    S.g.gain.setTargetAtTime(0.34 * (1 - c01) + 0.015, t, 0.06);
    S.f.frequency.setTargetAtTime(700 + 2600 * (1 - c01), t, 0.08);
    T.g.gain.setTargetAtTime(0.1 + 0.5 * c01, t, 0.06);
    const w = (1 - c01) * 46;
    T.a.frequency.setTargetAtTime((machine ? 98 : 220) + w, t, 0.05);
    T.b.frequency.setTargetAtTime((machine ? 147 : 330) - w * 1.3, t, 0.05);
  }
  tuneOff() {
    this.loop('static', false);
    this.loop('tone', false);
    if (this.on) this.music.gain.setTargetAtTime(0.55, this.c.currentTime, 1.2);
  }
  winchRun(k) {
    const L = this.loops.winch;
    if (!L) return;
    const t = this.c.currentTime;
    L.a.frequency.setTargetAtTime(49 + 34 * k, t, 0.8);
    L.b.frequency.setTargetAtTime(98.6 + 68 * k, t, 0.8);
    L.f.frequency.setTargetAtTime(210 + 380 * k, t, 0.8);
  }
  murmur(who) {
    // a breath of voice under each line, pitched per speaker
    if (!this.on) return;
    const b = { Edda: 57, Anselm: 45, Pell: 60, Ruza: 55, Marit: 59, Jonah: 48, Child: 67 }[who];
    if (!b) return;
    const t = this.c.currentTime;
    this.hum(
      b + [0, 2, -1, 3][(Math.random() * 4) | 0],
      t + 0.02,
      0.16 + Math.random() * 0.14,
      0.035,
      this.fx,
      0,
    );
  }
}
