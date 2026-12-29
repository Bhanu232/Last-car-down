// Everything drawn as HTML over the 3D view.
const $ = (i) => document.getElementById(i);
const COL = {
  Edda: '#ff9b78',
  Anselm: '#a6d6b8',
  Pell: '#ffcb5c',
  Ruza: '#a5d2ea',
  Marit: '#ffb48f',
  Jonah: '#ffb48f',
  Child: '#ffb48f',
};
export class UI {
  constructor(g) {
    this.g = g;
    this.typing = null;
    this.adv = null;
    this.hideT = 0;
    this.dots = new Map();
    this.touch = matchMedia('(pointer:coarse)').matches;
    if (this.touch) document.body.classList.add('touch');
    const next = (e) => {
      e?.preventDefault?.();
      this.advance();
    };
    $('wait').addEventListener('click', next);
    $('pause').addEventListener('click', () => g.pause(true));
    this.dial = $('dial').getContext('2d');
    $('settle').addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.tn) this.tn.auto = true;
    });
    const T = $('tune');
    let px = null;
    T.addEventListener('pointerdown', (e) => {
      px = e.clientX;
      T.setPointerCapture(e.pointerId);
    });
    T.addEventListener('pointermove', (e) => {
      if (px === null || !this.tn) return;
      this.tn.v = Math.min(1, Math.max(0, this.tn.v + (e.clientX - px) / 620));
      px = e.clientX;
      this.tn.moved = true;
    });
    for (const n of ['pointerup', 'pointercancel']) T.addEventListener(n, () => (px = null));
  }
  reset() {
    this.epoch = (this.epoch || 0) + 1;
    this.adv = null;
    this.typing = null;
    this.keys = null;
    this.picking = false;
    $('wait').hidden = true;
    $('picks').hidden = true;
    $('picks').replaceChildren();
    this.clear();
    this.tuneClose();
    this.sheet(null);
    this.tag(null);
    this.marks([]);
    this.hint('');
    $('card').classList.remove('on');
    $('end').firstElementChild.classList.remove('on');
  }
  hud(on) {
    $('hud').classList.toggle('off', !on);
  }
  goal(t, sub = '') {
    const e = $('goal');
    e.textContent = t;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      e.append(s);
    }
    $('aim').hidden = !t;
  }
  clock(s) {
    $('clock').textContent = s;
  }
  hint(t, secs = 7) {
    $('hint').textContent = t;
    $('hint').classList.toggle('off', !t);
    clearTimeout(this.ht);
    if (t) this.ht = setTimeout(() => $('hint').classList.add('off'), secs * 1000);
  }
  // --- speech
  line(who, text, kind = '') {
    const L = $('line');
    L.className = 'on ' + kind;
    $('who').textContent = kind === 'think' ? '' : who === 'Child' ? 'Pell, aged five' : who;
    $('who').style.color = COL[who] || '#f6ecd0';
    $('more').classList.remove('on');
    this.typing = { text, n: 0, done: false };
    $('txt').textContent = '';
    this.hideT = 0;
  }
  clear() {
    $('line').className = '';
    this.typing = null;
    $('more').classList.remove('on');
  }
  note(text) {
    this.line('', text, 'think');
    this.typing.note = true;
  }
  tick(dt) {
    const T = this.typing;
    if (T && !T.done) {
      T.n += dt * (this.g.set.speed || 44);
      if (T.n >= T.text.length) {
        T.done = true;
        T.n = T.text.length;
        if (this.adv) $('more').classList.add('on');
        this.g.onTyped?.();
      }
      $('txt').textContent = T.text.slice(0, T.n | 0);
      const k = T.n | 0;
      if (k !== T.k && k % 5 === 0 && !T.done && this.g.speaker) this.g.snd.murmur(this.g.speakerName);
      T.k = k;
    }
    if (T && T.done) {
      T.t = (T.t || 0) + dt;
      const hold = 1.1 + T.text.length * 0.052;
      if (T.note && T.t > hold) this.clear();
      else if (this.adv && (this.g.set.auto || this.adv.auto) && T.t > hold) this.advance(true);
    }
  }
  wait(auto) {
    return new Promise((r) => {
      this.adv = { r, auto };
      $('wait').hidden = false;
    });
  }
  advance(force) {
    if (!this.adv) return;
    const T = this.typing;
    if (T && !T.done && !force) {
      T.n = 1e9;
      return;
    }
    const a = this.adv;
    this.adv = null;
    $('wait').hidden = true;
    $('more').classList.remove('on');
    this.g.snd.ui();
    a.r();
  }
  // --- choices as ticket stubs
  choose(q, list) {
    return new Promise((r) => {
      const ep = this.epoch,
        P = $('picks');
      P.hidden = false;
      P.replaceChildren();
      if (q) {
        const p = document.createElement('p');
        p.textContent = q;
        P.append(p);
      }
      const pick = (i) => {
        if (this.picking) return;
        this.picking = true;
        const b = P.querySelectorAll('.pick');
        b.forEach((x, j) => x.classList.add(j === i ? 'cut' : 'gone'));
        this.g.snd.punch();
        this.keys = null;
        setTimeout(() => {
          if (ep !== this.epoch) return;
          P.hidden = true;
          P.replaceChildren();
          this.picking = false;
          r(list[i]);
        }, 430);
      };
      list.forEach((o, i) => {
        const b = document.createElement('button');
        b.className = 'pick stub';
        b.id = 'pick' + (i + 1);
        b.style.animationDelay = i * 0.07 + 's';
        b.append(o.t);
        if (o.s) {
          const s = document.createElement('small');
          s.textContent = o.s;
          b.append(s);
        }
        const n = document.createElement('em');
        n.textContent = i + 1;
        b.append(n);
        b.addEventListener('click', () => pick(i));
        b.addEventListener('mouseenter', () => this.g.snd.hover());
        P.append(b);
      });
      this.keys = (k) => {
        const i = +k - 1;
        if (i >= 0 && i < list.length) {
          pick(i);
          return true;
        }
      };
      if (!this.touch) P.querySelector('.pick')?.focus({ preventScroll: true });
    });
  }
  // --- hotspots
  marks(list) {
    const D = $('dots'),
      seen = new Set();
    for (const m of list) {
      seen.add(m.id);
      let e = this.dots.get(m.id);
      if (!e) {
        e = document.createElement('div');
        e.className = 'dot';
        D.append(e);
        this.dots.set(m.id, e);
        requestAnimationFrame(() => e.classList.add('on'));
      }
      e.classList.toggle('hum', !!m.hum);
      e.style.transform = `translate(${m.x}px,${m.y}px) scale(${m.s})`;
    }
    for (const [k, e] of this.dots)
      if (!seen.has(k)) {
        e.remove();
        this.dots.delete(k);
      }
  }
  tag(h, x, y) {
    const e = $('tag');
    if (!h) {
      e.classList.remove('on');
      this.tagId = null;
      return;
    }
    const key = h.id + h.acts.map((a) => a.k).join();
    if (this.tagId !== key) {
      this.tagId = key;
      e.replaceChildren();
      const t = document.createElement('h2');
      t.textContent = h.name;
      e.append(t);
      h.acts.forEach((a, i) => {
        const b = document.createElement('button'),
          k = document.createElement('kbd');
        k.textContent = i ? 'Q' : 'E';
        b.append(k, a.k);
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.g.act(i);
        });
        e.append(b);
      });
    }
    const w = e.offsetWidth / 2 + 10,
      H = e.offsetHeight;
    e.style.left = Math.min(innerWidth - w, Math.max(w, x)) + 'px';
    e.style.top = Math.min(innerHeight - 20, Math.max(H + 84, y - 18)) + 'px';
    e.classList.add('on');
  }
  // --- listening dial
  tuneOpen(o) {
    this.tn = o;
    $('tune').hidden = false;
    $('settle').hidden = true;
    $('frag').textContent = '';
    $('tip').textContent =
      o.tip ||
      (this.touch ? 'Slide left or right to find the sound' : 'Drag, or press ← and →, to find the sound');
  }
  tuneClose() {
    this.tn = null;
    $('tune').hidden = true;
  }
  tuneDraw(c, held, t) {
    const o = this.tn,
      x = this.dial,
      W = 1120,
      H = 400;
    if (!o) return;
    if (o.t > 11) $('settle').hidden = false;
    x.clearRect(0, 0, W, H);
    x.lineJoin = 'round';
    // the trace: noise that resolves into one clear wave
    for (let p = 0; p < 2; p++) {
      x.beginPath();
      for (let i = 0; i <= 220; i++) {
        const u = i / 220,
          e = Math.sin(u * Math.PI) ** 1.4,
          s = Math.sin(u * 34 - t * 6) * 42 * (0.25 + 0.75 * c),
          n = (Math.sin(i * 12.9 + t * 41) + Math.sin(i * 7.7 - t * 29)) * 34 * (1 - c);
        const y = 96 + (s + n) * e;
        i ? x.lineTo(60 + u * 1000, y) : x.moveTo(60, y);
      }
      x.strokeStyle = p ? '#ffe3b4' : '#ff6a3c66';
      x.lineWidth = p ? 4 : 13;
      x.stroke();
    }
    // brass scale and needle
    const cx = W / 2,
      cy = 640,
      R = 400;
    x.beginPath();
    x.arc(cx, cy, R, -Math.PI * 0.5 - 0.92, -Math.PI * 0.5 + 0.92);
    x.strokeStyle = '#d8a748';
    x.lineWidth = 10;
    x.stroke();
    for (let i = 0; i <= 40; i++) {
      const a = -Math.PI / 2 - 0.9 + i * 0.045,
        l = i % 5 ? 16 : 32;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10));
      x.lineTo(cx + Math.cos(a) * (R - 10 - l), cy + Math.sin(a) * (R - 10 - l));
      x.strokeStyle = '#f6ecd0';
      x.lineWidth = i % 5 ? 3 : 5;
      x.stroke();
    }
    const a = -Math.PI / 2 - 0.9 + o.v * 1.8;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * (R - 78), cy + Math.sin(a) * (R - 78));
    x.lineTo(cx + Math.cos(a) * (R + 26), cy + Math.sin(a) * (R + 26));
    x.strokeStyle = '#ff6a3c';
    x.lineWidth = 9;
    x.lineCap = 'round';
    x.stroke();
    if (held > 0) {
      x.beginPath();
      x.arc(
        cx + Math.cos(a) * (R + 40),
        cy + Math.sin(a) * (R + 40),
        17,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, held),
      );
      x.strokeStyle = '#ffe3b4';
      x.lineWidth = 8;
      x.stroke();
    }
    x.lineCap = 'butt';
    if (o.frag) {
      const G = '·~–:¨˙·~ ',
        s = [...o.frag]
          .map((ch, i) => {
            const r = (Math.sin(i * 91.7 + Math.floor(t * 9) * 13.1) + 1) / 2;
            return ch === ' ' || r < c * 1.12 - 0.04 ? ch : G[((r * 997) | 0) % G.length];
          })
          .join('');
      if ($('frag').textContent !== s) $('frag').textContent = s;
    }
  }
  // --- cards and sheets
  card(a, b, secs = 2.6) {
    const c = $('card');
    c.children[0].textContent = a;
    c.children[1].textContent = b;
    c.classList.add('on');
    return this.g.wait(secs).then(() => {
      c.classList.remove('on');
      return this.g.wait(0.4);
    });
  }
  async epilogue(lines) {
    const p = $('end').firstElementChild;
    for (const l of lines) {
      p.textContent = l;
      p.classList.add('on');
      await this.g.wait(2.6 + l.length * 0.052);
      p.classList.remove('on');
      await this.g.wait(1.3);
    }
  }
  holes(final) {
    const S = this.g.story,
      li = S.punches()
        .map(
          ([n, t]) =>
            `<li class="${t ? 'in' : ''}"><i></i><b>${n}</b><span>${t || (final ? 'Never punched.' : 'Not punched yet.')}</span></li>`,
        )
        .join('');
    return `<ul id="holes">${li}</ul>`;
  }
  sheet(mode) {
    const g = this.g,
      s = g.set,
      T = $('tk');
    if (!mode) {
      $('sheet').hidden = true;
      return;
    }
    const ctl = this.touch
      ? '<dt>Left thumb</dt><dd>walk</dd><dt>Right thumb</dt><dd>look around</dd><dt>Tap a sign</dt><dd>look, talk or listen</dd>'
      : '<dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>walk</dd><dt><kbd>Shift</kbd></dt><dd>walk faster</dd><dt>Arrow keys</dt><dd>walk and turn, no mouse needed</dd><dt>Mouse</dt><dd>look (click the view first, or drag)</dd><dt><kbd>E</kbd><kbd>Q</kbd></dt><dd>actions on the sign in view</dd><dt><kbd>Space</kbd></dt><dd>next line</dd><dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>choose</dd><dt><kbd>Esc</kbd></dt><dd>this ticket</dd>';
    const set = `<h3>Settings</h3><label for="s-vol">Volume<input type="range" id="s-vol" min="0" max="1" step=".05" value="${s.vol}"></label><label for="s-spd">Text speed<input type="range" id="s-spd" min="20" max="120" step="5" value="${s.speed}"></label><label for="s-look">Look speed<input type="range" id="s-look" min=".3" max="2.4" step=".1" value="${s.look}"></label><label for="s-inv">Invert up and down<input type="checkbox" id="s-inv" ${s.inv ? 'checked' : ''}></label><label for="s-auto">Advance lines by themselves<input type="checkbox" id="s-auto" ${s.auto ? 'checked' : ''}></label><label for="s-easy">Tune sounds for me<input type="checkbox" id="s-easy" ${s.easy ? 'checked' : ''}></label><label for="s-hq">Best picture (slower)<input type="checkbox" id="s-hq" ${s.hq ? 'checked' : ''}></label>`;
    const end = mode === 'end',
      title = mode === 'title';
    T.innerHTML = `<h2>${end ? 'Your ticket' : 'Ostrel to Lowmere'}</h2><div class="cols"><div>${title ? `<h3>Controls</h3><dl>${ctl}</dl>` : `<h3>${end ? 'What you punched' : 'Your choices so far'}</h3>${this.holes(end)}`}</div><div>${end ? '<h3>Another night</h3><p>The song, the ticket and the bell can each be left where they are. The keeper can speak for himself, if you give him enough reasons. And somebody always has to stay with the winch.</p>' : (title ? '' : `<h3>Controls</h3><dl>${ctl}</dl>`) + set}</div></div><div id="acts"></div>`;
    const A = T.querySelector('#acts'),
      btn = (t, f) => {
        const b = document.createElement('button');
        b.textContent = t;
        b.addEventListener('click', f);
        A.append(b);
        return b;
      };
    if (end) {
      btn('Play again', () => g.restart());
      btn('Main menu', () => g.menu());
    } else if (title) btn('Back', () => this.sheet(null));
    else {
      btn('Back to the station', () => g.pause(false));
      btn('Restart chapter', () => g.restart(true));
      btn('Main menu', () => g.menu());
    }
    const on = (i, f) =>
      T.querySelector('#' + i)?.addEventListener('input', (e) => {
        f(e.target);
        g.saveSet();
      });
    on('s-vol', (e) => {
      s.vol = +e.value;
      g.snd.setVol(s.vol);
    });
    on('s-spd', (e) => (s.speed = +e.value));
    on('s-look', (e) => (s.look = +e.value));
    on('s-inv', (e) => (s.inv = e.checked));
    on('s-auto', (e) => (s.auto = e.checked));
    on('s-easy', (e) => (s.easy = e.checked));
    on('s-hq', (e) => {
      s.hq = e.checked;
      g.fit();
    });
    $('sheet').hidden = false;
    A.firstChild?.focus({ preventScroll: true });
  }
}
