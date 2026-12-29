// Last Car Down: loading, loop, player, camera, lamps, conversations and the listening mechanic.
import * as THREE from 'three';
import { shared } from './glsl.js';
import { World, light, DOCK, MOON } from './world.js';
import { Figure, Ghost } from './figure.js';
import { Post } from './post.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { Story } from './story.js';

const $ = (i) => document.getElementById(i),
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const TEST = !!self.__TEST__,
  CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
/*SIZES*/ const SIZES = {
  'data/anselm.json': 1303406,
  'data/child.json': 153416,
  'data/edda.json': 1255701,
  'data/jonah.json': 153413,
  'data/keeper.json': 153418,
  'data/marit.json': 153416,
  'data/pell.json': 1421420,
  'data/station.json': 4185054,
  'tex/brush.png': 526028,
  'tex/decals.jpg': 599174,
  'tex/light_a.jpg': 1742363,
  'tex/light_b.jpg': 1035412,
  'tex/surfaces.jpg': 519847,
}; /*END*/
const TYPES = { json: 'application/json', png: 'image/png', jpg: 'image/jpeg' };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v0 = V(0, 0, 0),
  v1 = V(0, 0, 0),
  v2 = V(0, 0, 0),
  v3 = V(0, 0, 0);

// ---- lamps that light the people (the building itself uses the baked light)
const C = (h) => new THREE.Color(h);
const LAMPS = [
  { p: V(-4.2, 2.88, 0.15), c: C('#ffcb90'), i: 2.35, r: 8.5, g: 2, z: 'hall' },
  { p: V(0, 2.88, 0.15), c: C('#ffcb90'), i: 2.35, r: 8.5, g: 2, z: 'hall' },
  { p: V(4.2, 2.88, 0.15), c: C('#ffcb90'), i: 2.35, r: 8.5, g: 2, z: 'hall' },
  { p: V(5.83, 1.45, -2.25), c: C('#ffb768'), i: 1.1, r: 3.4, g: 2, z: 'hall' },
  { p: V(5.66, 0.55, 0.05), c: C('#ff7a35'), i: 0.85, r: 3.0, g: 4, z: 'hall', fire: 1 },
  { p: V(-15.6, 4.4, -3.9), c: C('#ffe2b4'), i: 4.0, r: 13, g: 3, z: 'platform' },
  { p: V(-9.2, 4.4, -2.6), c: C('#ffe2b4'), i: 4.0, r: 13, g: 3, z: 'platform' },
  { p: V(-11.9, 2.3, 3.4), c: C('#ffc98a'), i: 0.9, r: 4, g: 3, z: 'platform' },
  { p: V(-14.9, 3.2, -7.3), c: C('#ffcf90'), i: 2.6, r: 7.5, g: 5, z: 'winch' },
  { p: V(-12.3, 3.2, -8.6), c: C('#ffcf90'), i: 2.6, r: 7.5, g: 5, z: 'winch' },
  { p: V(-15.69, 1.3, -6.66), c: C('#ffb768'), i: 0.8, r: 3, g: 5, z: 'winch' },
  { p: V(-5.9, 4.3, -8.0), c: C('#9cc6ea'), i: 3.4, r: 9, g: 1, z: 'shed' },
  { p: V(-8.43, 0.8, -10.3), c: C('#ff9a48'), i: 1.3, r: 3.6, g: 4, z: 'shed', fire: 1 },
  { p: V(-9.1, 2.6, -4.6), c: C('#ffd9a0'), i: 1.5, r: 5.5, g: 3, z: 'shed' },
  { p: V(-1, 2.4, 4.0), c: C('#ffb868'), i: 1.7, r: 6.5, g: 2, z: 'deck' },
  { p: V(4, 2.4, 4.0), c: C('#ffb868'), i: 1.7, r: 6.5, g: 2, z: 'deck' },
  { p: V(0, 0, 0), c: C('#ffc88a'), i: 0.66, r: 5, g: -1, z: 'car', car: [0.25, 1.95, 1.05] },
  { p: V(0, 0, 0), c: C('#ffc88a'), i: 0.5, r: 5, g: -1, z: 'car', car: [-0.25, 1.9, -1.35] },
];
LAMPS.forEach((l) => {
  l.on = 0;
});
const AMB = {
  // ambient from above, from below, moonlight strength, rim
  hall: ['#6f6258', '#4a2f1e', 0.2, '#5f8fc0'],
  platform: ['#66768e', '#3c3a42', 0.16, '#8fbadf'],
  winch: ['#5c5040', '#30281f', 0, '#6f8fa8'],
  shed: ['#3a4c66', '#1d2230', 0, '#8fc0e8'],
  deck: ['#5a7bab', '#46597c', 0.62, '#a8d0ee'],
  out: ['#5a7bab', '#46597c', 0.62, '#a8d0ee'],
  car: ['#4a5a78', '#3a2c26', 0.3, '#8fbadf'],
};

class Game {
  constructor() {
    this.set = Object.assign(
      { vol: 0.8, speed: 52, look: 1, inv: false, auto: false, easy: false, hq: false },
      this.load('lcd.set'),
    );
    this.mode = 'title';
    this.waits = [];
    this.tweens = [];
    this.keys = {};
    this.t = 0;
    this.scale = 1;
    this.paused = false;
    this.snd = new Sound();
    this.snd.vol = this.set.vol;
    this.ui = new UI(this);
    this.story = new Story(this);
    this.cy = 0;
    this.cp = 0.16;
    this.dist = 2.6;
    this.pv = V(0, 1.4, 0);
    this.view = { p: V(-34, 6, 40), l: V(-4, 2, 0), fov: 40, dof: 0, focus: 6 };
    this.shot = null;
    this.spots = [];
    this.stick = { x: 0, y: 0 };
    this.vel = 0;
    this.speaker = null;
    this.fast = false;
    this.log = [];
    this.doors = {};
    this.rideK = null;
  }
  load(k) {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch {
      return null;
    }
  }
  save(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* private window: play on without saving */
    }
  }
  saveSet() {
    this.save('lcd.set', this.set);
  }

  // ------------------------------------------------------------ loading
  async boot() {
    const total = Object.values(SIZES).reduce((a, b) => a + b, 0) || 1;
    let got = 0;
    const car = $('gondola'),
      msg = $('loadmsg');
    const prog = (n) => {
      got += n;
      const k = Math.min(1, got / total),
        x = 6 + 608 * k,
        y = (1 - k) ** 2 * 62 + 2 * (1 - k) * k * 54 + k * k * 12;
      car.setAttribute('transform', `translate(${x} ${y})`);
      msg.textContent =
        k < 1
          ? `Bringing the car up… ${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`
          : 'Lighting the lamps…';
    };
    const grab = async (path) => {
      const r = await fetch(path);
      if (!r.ok) throw new Error(`${path} (${r.status})`);
      const parts = [];
      if (r.body?.getReader) {
        const rd = r.body.getReader();
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          parts.push(value);
          prog(value.length);
        }
      } else {
        const b = await r.arrayBuffer();
        parts.push(b);
        prog(b.byteLength);
      }
      return new Blob(parts, { type: TYPES[path.split('.').pop()] });
    };
    const json = async (n) => JSON.parse(await (await grab(`data/${n}.json`)).text()),
      image = async (n) => {
        const u = URL.createObjectURL(await grab('tex/' + n)),
          i = new Image();
        i.src = u;
        await i.decode();
        return i;
      },
      tex = async (n) => {
        const t = new THREE.Texture(await image(n));
        t.needsUpdate = true;
        return t;
      };
    const [station, edda, anselm, pell, jonah, marit, child, keeper, brush, surfaces, decals, la, lb] =
      await Promise.all([
        json('station'),
        json('edda'),
        json('anselm'),
        json('pell'),
        json('jonah'),
        json('marit'),
        json('child'),
        json('keeper'),
        tex('brush.png'),
        image('surfaces.jpg'),
        tex('decals.jpg'),
        tex('light_a.jpg'),
        tex('light_b.jpg'),
      ]);
    await new Promise((r) => setTimeout(r, 30));
    const r = (this.r = new THREE.WebGLRenderer({
      canvas: $('view'),
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: TEST,
    }));
    r.setClearColor('#0c1424');
    r.info.autoReset = false;
    this.sc = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.08, 2400);
    this.post = new Post(r);
    this.world = new World(this.sc);
    this.world.build(station, { surfaces, decals, la, lb, brush });
    this.cast = {
      Edda: new Figure(edda, this.sc),
      Anselm: new Figure(anselm, this.sc),
      Pell: new Figure(pell, this.sc),
    };
    this.ghosts = {
      Jonah: new Ghost(jonah, this.sc),
      Marit: new Ghost(marit, this.sc),
      Child: new Ghost(child, this.sc),
      Keeper: new Ghost(keeper, this.sc),
    };
    this.me = this.cast.Edda;
    this.all = Object.values(this.cast);
    this.walls = [];
    this.solid = [];
    for (const c of this.world.colliders) {
      const o = { a: c.slice(0, 3), b: c.slice(3, 6), k: c[6] };
      if (o.k === 'wall' || o.b[1] > 1.55) this.walls.push(o);
      this.solid.push(o);
    }
    this.shedBlock = { a: [-10.4, 0, -5.4], b: [-7.9, 3, -4.95], k: 'wall' };
    this.solid.push(this.shedBlock);
    this.walls.push(this.shedBlock);
    this.carBlock = { a: [-13.85, -1, 1.45], b: [-11.55, 2.6, 5.0], k: 'wall' };
    this.walls.push(this.carBlock);
    this.fit();
    addEventListener('resize', () => this.fit());
    this.input();
    this.story.stage('title');
    this.step(1 / 60);
    this.render();
    await this.warm();
    this.ready();
  }
  async warm() {
    for (const g of Object.values(this.ghosts)) g.mesh.visible = true;
    if (this.r.compileAsync && !TEST)
      await Promise.race([this.r.compileAsync(this.sc, this.cam), new Promise((r) => setTimeout(r, 9000))]);
    for (const g of Object.values(this.ghosts)) g.mesh.visible = false;
  }
  ready() {
    $('poster').classList.add('off');
    $('wire').hidden = true;
    for (const i of ['go', 'opts']) $(i).hidden = false;
    const s = this.load('lcd.save');
    $('cont').hidden = !(s && s.ch > 0);
    $('go').onclick = () => {
      this.snd.start();
      this.story.reset();
      this.enter(0);
    };
    $('skip').onclick = () => {
      this.abort();
      this.enter(1);
    };
    $('cont').onclick = () => {
      this.snd.start();
      this.story.f = this.load('lcd.save') || this.story.f;
      this.enter(this.story.f.ch);
    };
    $('opts').onclick = () => {
      this.snd.start();
      this.ui.sheet('title');
    };
    if (!TEST) $('go').focus({ preventScroll: true });
    const hot = self.claude?.hot;
    hot?.snapshot?.(() => ({ f: this.story.f, on: this.mode !== 'title' }));
    const back = (d) => {
      if (d?.on && d.f?.ch) {
        this.story.f = d.f;
        $('cont').hidden = false;
      }
    };
    hot?.ready ? hot.ready(back) : back(hot?.data);
    this.last = performance.now();
    if (!TEST) requestAnimationFrame((n) => this.frame(n));
    self.ready = 1;
  }
  enter(ch) {
    this.mode = 'scene';
    $('title').classList.add('off');
    setTimeout(() => {
      if (this.mode !== 'title') $('title').hidden = true;
    }, 1200);
    this.story.play(ch);
  }
  /** drop whatever scene is running; its promises are simply never resumed */
  abort() {
    this.waits = [];
    this.tweens = [];
    this.ui.reset();
    this.snd.tuneOff();
    this.snd.winchRun(0);
    this.tuned = null;
    this.humTo = 0;
    shared.uHum.value = 0;
    for (const g of Object.values(this.ghosts)) {
      g.form = g.formTo = 0;
      g.mesh.visible = false;
    }
    for (const f of this.all) {
      f.path = null;
      f.seatIn = null;
      f.speed = 0;
      f.gest = null;
      f._v = undefined;
    }
    this.busy = false;
    this.conv = null;
    this.speaker = null;
    this.paused = false;
    this.shot = null;
    this.lightAt = null;
    this.ride = false;
    this.fadeV = 0;
    this.spin = 0;
    this.ended = false;
    this.story.after = null;
    $('skip').hidden = true;
    if (this.snd.on) this.snd.music.gain.setTargetAtTime(0.55, this.snd.c.currentTime, 0.4);
  }
  menu() {
    this.save('lcd.save', this.story.f);
    this.abort();
    this.mode = 'title';
    this.unlock();
    this.ui.hud(false);
    this.story.stage('title');
    this.snd.setMood('title');
    const s = this.story.f;
    $('cont').hidden = !(s.ch > 0);
    $('title').hidden = false;
    requestAnimationFrame(() => $('title').classList.remove('off'));
    $('go').focus({ preventScroll: true });
  }
  restart(chapter) {
    const ch = chapter ? this.story.f.ch : 0;
    this.abort();
    if (!ch) this.story.reset();
    this.enter(ch);
  }

  fit() {
    const w = innerWidth,
      h = innerHeight;
    let pr = Math.min(devicePixelRatio || 1, this.set.hq ? 2 : 1.5);
    const cap = this.set.hq ? 4.2e6 : 2.1e6;
    pr = Math.min(pr, Math.sqrt(cap / (w * h))) * this.scale;
    const W = Math.max(2, (w * pr) | 0),
      H = Math.max(2, (h * pr) | 0);
    this.r.setPixelRatio(1);
    this.r.setSize(W, H, false);
    this.post.size(W, H);
    this.cam.aspect = w / h;
    this.H = H;
    this.cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ loop
  frame(now) {
    requestAnimationFrame((n) => this.frame(n));
    const raw = (now - this.last) / 1000;
    this.last = now;
    if (raw > 0.5) return;
    const dt = Math.min(0.05, raw);
    this.step(dt);
    this.render();
    this.fa = (this.fa || 0) + raw;
    this.fn = (this.fn || 0) + 1;
    if (this.fa > 1.5) {
      const ms = (this.fa / this.fn) * 1000;
      this.fa = this.fn = 0;
      if (ms > 27 && this.scale > 0.45 && !document.hidden) {
        this.slow = (this.slow || 0) + 1;
        if (this.slow > 1) {
          this.scale *= 0.84;
          this.slow = 0;
          this.fit();
        }
      } else this.slow = 0;
    }
  }
  step(dt) {
    if (this.paused) {
      this.ui.tick(0);
      return;
    }
    this.t += dt;
    shared.uTime.value += dt;
    for (let i = this.waits.length - 1; i >= 0; i--) {
      const w = this.waits[i];
      w.t -= dt;
      if (w.t <= 0) {
        this.waits.splice(i, 1);
        w.r();
      }
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const w = this.tweens[i];
      w.t += dt;
      const k = Math.min(1, w.t / w.d);
      w.f(w.e ? k * k * (3 - 2 * k) : k);
      if (k >= 1) {
        this.tweens.splice(i, 1);
        w.r();
      }
    }
    this.ui.tick(dt);
    if (this.mode === 'explore') this.walk(dt);
    else if (this.me.speed && !this.me.path) this.me.speed = 0;
    if (this.mode === 'listen') this.tuning(dt);
    for (const f of this.all) {
      this.follow(f, dt);
      f.talk = damp(f.talk, f === this.speaker && this.ui.typing && !this.ui.typing.done ? 1 : 0, 12, dt);
      if (f.seatIn) {
        const c = this.world.car,
          s = f.seatIn;
        f.root.position.set(c.position.x + s.x, c.position.y + s.y, c.position.z + s.z);
        f.root.rotation.y = s.ry;
      }
      if (f.visible || f === this.me) f.update(dt);
    }
    for (const g of Object.values(this.ghosts)) if (g.formTo > 0 || g.form > 0.005) g.update(dt);
    this.moveDoors(dt);
    this.carRide(dt);
    this.lamps(dt);
    this.camera(dt);
    this.findSpot();
    const z = this.zone(this.me.pos);
    this.snd.setZone(this.ride ? 'car' : this.mode === 'title' ? 'out' : z);
    this.steps();
    const W = this.world;
    if (this.spin) W.props.wheel.rotation.z -= this.spin * dt;
    shared.uHum.value = damp(shared.uHum.value, this.humTo || 0, 3.2, dt);
    if (Math.abs(shared.uHum.value) < 0.002) shared.uHum.value = 0;
  }
  render() {
    const c = this.cam,
      v = this.view,
      U = this.post.u;
    c.position.copy(v.p);
    c.lookAt(v.l);
    if (v.roll) c.rotateZ(v.roll);
    if (Math.abs(c.fov - v.fov) > 0.01) {
      c.fov = v.fov;
    }
    const narrow = c.aspect < 1 ? lerp(1.45, 1, clamp((c.aspect - 0.45) / 0.55, 0, 1)) : 1;
    c.fov = v.fov * narrow;
    c.updateProjectionMatrix();
    this.world.resize(this.H, c.fov);
    Ghost.px = ((this.H * 0.0125) / Math.tan((c.fov * Math.PI) / 360)) * 0.47;
    c.fov = v.fov;
    U.dof.value = v.dof;
    U.focus.value = v.focus;
    U.fade.value = this.fadeV || 0;
    U.bars.value = damp(U.bars.value, this.mode === 'explore' || this.mode === 'title' ? 0 : 1, 6, 1 / 60);
    U.wob.value = 1;
    this.world.snowU.uIn.value.copy(this.world.car.matrixWorld).invert();
    this.world.snowU.uCarOn.value = 1;
    this.world.glassU.uHall.value = light.uOn.value[2];
    this.r.info.reset();
    this.post.render(this.sc, c);
  }
  wait(s) {
    return this.fast ? Promise.resolve() : new Promise((r) => this.waits.push({ t: s, r }));
  }
  tween(d, f, e = true) {
    if (this.fast) {
      f(1);
      return Promise.resolve();
    }
    return new Promise((r) => this.tweens.push({ d, f, e, r, t: 0 }));
  }
  fade(to, d = 0.7) {
    const a = this.fadeV || 0;
    return this.tween(d, (k) => (this.fadeV = lerp(a, to, k)));
  }

  // ------------------------------------------------------------ input
  input() {
    const cv = $('view');
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (e.repeat && !['arrowleft', 'arrowright'].includes(k)) return;
      if (k === 'escape') {
        if (!$('sheet').hidden) this.mode === 'title' ? this.ui.sheet(null) : this.pause(false);
        else if (this.mode !== 'title') this.pause(true);
        return;
      }
      if (!$('sheet').hidden || this.mode === 'title') return;
      if (this.ui.keys?.(k)) {
        e.preventDefault();
        return;
      }
      if ((k === ' ' || k === 'enter') && this.ui.adv) {
        e.preventDefault();
        this.ui.advance();
        return;
      }
      if (this.mode === 'explore' && k === 'e') this.act(0);
      if (this.mode === 'explore' && k === 'q') this.act(1);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      this.keys[k] = 1;
    });
    addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = 0;
    });
    addEventListener('blur', () => {
      this.keys = {};
    });
    const S = $('stick'),
      nub = S.firstElementChild;
    let sid = null,
      lid = null,
      lx = 0,
      ly = 0,
      moved = 0;
    const look = (dx, dy, s) => {
      this.cy -= dx * s * this.set.look;
      this.cp = clamp(this.cp + dy * s * 0.8 * this.set.look * (this.set.inv ? -1 : 1), -0.32, 0.95);
      this.eased = 0;
    };
    cv.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'explore') return;
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && sid === null) {
        sid = e.pointerId;
        S.style.left = e.clientX - 62 + 'px';
        S.style.bottom = innerHeight - e.clientY - 62 + 'px';
        this.sx = e.clientX;
        this.sy = e.clientY;
      } else if (lid === null) {
        lid = e.pointerId;
        lx = e.clientX;
        ly = e.clientY;
        moved = 0;
      }
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
    });
    cv.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === cv) return;
      if (e.pointerId === sid) {
        const dx = e.clientX - this.sx,
          dy = e.clientY - this.sy,
          m = Math.max(1, Math.hypot(dx, dy) / 48);
        this.stick.x = dx / 48 / m;
        this.stick.y = dy / 48 / m;
        nub.style.transform = `translate(${this.stick.x * 40}px,${this.stick.y * 40}px)`;
      } else if (e.pointerId === lid && this.mode === 'explore') {
        const dx = e.clientX - lx,
          dy = e.clientY - ly;
        moved += Math.abs(dx) + Math.abs(dy);
        lx = e.clientX;
        ly = e.clientY;
        look(dx, dy, e.pointerType === 'touch' ? 0.0062 : 0.005);
      }
    });
    const up = (e) => {
      if (e.pointerId === sid) {
        sid = null;
        this.stick.x = this.stick.y = 0;
        nub.style.transform = '';
      }
      if (e.pointerId === lid) {
        lid = null;
        if (moved < 6 && this.mode === 'explore' && e.type === 'pointerup' && e.pointerType === 'mouse') {
          if (document.pointerLockElement === cv) this.act(0);
          else this.lock();
        }
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === cv && this.mode === 'explore')
        look(clamp(e.movementX, -90, 90), clamp(e.movementY, -90, 90), 0.0023);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.snd.c?.suspend?.();
        this.keys = {};
      } else this.snd.c?.resume?.();
    });
  }
  lock() {
    try {
      const p = $('view').requestPointerLock?.();
      p?.catch?.(() => {});
    } catch {
      /* dragging still works */
    }
  }
  unlock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }
  pause(on) {
    if (on) {
      if (this.paused) return;
      this.unlock();
      this.paused = true;
      this.ui.sheet('pause');
      this.snd.music?.gain.setTargetAtTime(0.18, this.snd.c.currentTime, 0.3);
    } else {
      this.paused = false;
      this.ui.sheet(null);
      this.snd.music?.gain.setTargetAtTime(0.55, this.snd.c.currentTime, 0.4);
      $('view').focus({ preventScroll: true });
    }
  }

  // ------------------------------------------------------------ player
  zone(p) {
    if (this.ride && p === this.me.pos) return 'car';
    const { x, z } = p;
    if (x > -7.15 && x < 7.15 && z > -4.65 && z < 4.55) return 'hall';
    if (x <= -7.15 && x > -17.3 && z > -5.15 && z < 5.4) return 'platform';
    if (x < -10.85 && x > -17.3 && z <= -5.15 && z > -11) return 'winch';
    if (x >= -10.85 && x < -2.4 && z <= -5.15) return 'shed';
    if (z >= 4.55 && x > -7.2 && z < 9) return 'deck';
    return 'out';
  }
  hit(x, z, r = 0.27) {
    for (const c of this.solid) {
      if (c.off) continue;
      if (c.b[1] < 0.12) continue;
      const nx = clamp(x, c.a[0], c.b[0]),
        nz = clamp(z, c.a[2], c.b[2]);
      if ((x - nx) ** 2 + (z - nz) ** 2 < r * r) return true;
    }
    for (const f of this.all)
      if (f !== this.me && f.visible && !f.ghost && (x - f.pos.x) ** 2 + (z - f.pos.z) ** 2 < 0.17)
        return true;
    return false;
  }
  walk(dt) {
    const K = this.keys,
      me = this.me;
    let x = (K.d ? 1 : 0) - (K.a ? 1 : 0) + this.stick.x,
      y = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0) - this.stick.y;
    const m = Math.hypot(x, y),
      go = m > 0.12 && !this.busy;
    const run = K.shift || Math.hypot(this.stick.x, this.stick.y) > 0.93;
    this.vel = damp(this.vel, go ? (run ? 2.75 : 1.62) * Math.min(1, m) : 0, go ? 7 : 11, dt);
    if (go) {
      x /= m;
      y /= m;
      const s = Math.sin(this.cy),
        c = Math.cos(this.cy),
        dx = -s * y + c * x,
        dz = -c * y - s * x;
      const want = Math.atan2(dx, dz);
      me.root.rotation.y += wrapA(want - me.root.rotation.y) * (1 - Math.exp(-dt * 9));
      this.moved = (this.moved || 0) + dt;
    }
    if (this.vel > 0.02) {
      const a = me.root.rotation.y,
        d = this.vel * dt,
        nx = me.pos.x + Math.sin(a) * d,
        nz = me.pos.z + Math.cos(a) * d,
        was = this.hit(me.pos.x, me.pos.z);
      if (was || !this.hit(nx, nz)) {
        me.pos.x = nx;
        me.pos.z = nz;
      } else if (!this.hit(nx, me.pos.z)) {
        me.pos.x = nx;
        this.vel *= 0.96;
      } else if (!this.hit(me.pos.x, nz)) {
        me.pos.z = nz;
        this.vel *= 0.96;
      } else this.vel *= 0.5;
    }
    me.speed = this.vel;
    if (this.vel < 0.1) me.speed = 0;
    me.look = this.focus ? v3.set(...this.focus.pos) : null;
    if (this.moved > 1.2 && !this.told) {
      this.told = 1;
    }
  }
  steps() {
    const f = this.me;
    if (f.speed < 0.3 || this.ride) return;
    const h = Math.floor(f.stride * 2 + 0.1);
    if (h !== this.sh) {
      this.sh = h;
      const z = this.zone(f.pos),
        sn = z === 'deck' || (z === 'platform' && f.pos.z > 4.1);
      this.snd.step(sn ? 'snow' : z === 'hall' ? 'wood' : 'stone');
    }
  }
  follow(f, dt) {
    const P = f.path;
    if (!P) return;
    const [x, z] = P.pts[0],
      dx = x - f.pos.x,
      dz = z - f.pos.z,
      d = Math.hypot(dx, dz),
      last = P.pts.length === 1;
    if (d < 0.06 || (!last && d < 0.3)) {
      P.pts.shift();
      if (!P.pts.length) {
        f.path = null;
        f.speed = 0;
        if (P.ry !== undefined) f.turn = P.ry;
        P.r();
      }
      return;
    }
    const a = Math.atan2(dx, dz);
    f.root.rotation.y += wrapA(a - f.root.rotation.y) * (1 - Math.exp(-dt * 8));
    f.speed = damp(f.speed, P.v * (last ? clamp(d / 0.5, 0.35, 1) : 1), 6, dt);
    const s = Math.min(d, f.speed * dt);
    f.pos.x += (dx / d) * s;
    f.pos.z += (dz / d) * s;
  }
  go(f, pts, v = 1.35, ry) {
    if (this.fast) {
      const p = pts[pts.length - 1];
      f.pos.x = p[0];
      f.pos.z = p[1];
      if (ry !== undefined) f.root.rotation.y = ry;
      return Promise.resolve();
    }
    return new Promise((r) => {
      f.path = { pts: pts.map((p) => [...p]), v, r, ry };
    }).then(() => (ry === undefined ? 0 : this.turn(f, ry)));
  }
  turn(f, ry, d = 0.5) {
    const a = f.root.rotation.y,
      b = wrapA(ry - a);
    return this.tween(d, (k) => {
      f.root.rotation.y = a + b * k;
    });
  }
  put(f, x, z, ry, pose = 'idle', y = 0) {
    f.path = null;
    f.seatIn = null;
    f.speed = 0;
    f.pos.set(x, y, z);
    f.root.rotation.y = ry;
    f.pose = pose;
    f.snap = true;
    f.visible = true;
    f.gest = null;
    f.look = null;
  }
  faceTo(f, o) {
    const p = o.pos || o;
    f.root.rotation.y = Math.atan2(p.x - f.pos.x, p.z - f.pos.z);
  }

  // ------------------------------------------------------------ doors and car
  moveDoors(dt) {
    const P = this.world.props,
      me = this.me.pos,
      D = this.doors,
      act = this.mode !== 'title';
    const near = (x, z, r) =>
      act && this.all.some((f) => f.visible && Math.hypot(f.pos.x - x, f.pos.z - z) < r);
    const h = near(-7.15, 0, 1.75),
      side = me.x < -7.15 ? 1 : -1;
    D.h ??= 0;
    if (h && Math.abs(D.h) < 0.03) {
      D.s = side;
      this.snd.door();
    }
    D.h = damp(D.h, h ? 1.72 * (D.s || 1) : 0, h ? 4 : 2.4, dt);
    P.doorL.rotation.y = Math.PI / 2 + D.h;
    P.doorR.rotation.y = -Math.PI / 2 - D.h;
    const k = near(5.5, 4.5, 1.5);
    D.k ??= 0;
    if (k && D.k < 0.02) this.snd.door();
    D.k = damp(D.k, k ? 1 : 0, k ? 4 : 2.4, dt);
    P.deck.rotation.y = D.k * 1.75 * (D.ks ??= 1);
    if (D.k < 0.02) D.ks = me.z > 4.5 ? 1 : -1;
    P.winchdoor.rotation.y = 1.68;
    D.s2 = damp(D.s2 || 0, this.shedOpen ? 1 : 0, 1.7, dt);
    P.shedL.position.x = -9.75 - 1.16 * D.s2;
    P.shedR.position.x = -8.55 + 1.16 * D.s2;
    this.shedBlock.off = !!this.shedOpen;
  }
  /** move the car along the rope to distance z; people with seatIn ride along */
  carTo(z, d, e = true) {
    const c = this.world.car,
      a = c.position.z;
    return this.tween(d, (k) => this.setCar(lerp(a, z, k)), e);
  }
  setCar(z) {
    const c = this.world.car;
    c.position.set(DOCK.x, DOCK.y + World.rope(z) - 5.24, z);
  }
  carRide(dt) {
    const c = this.world.car,
      out = smoothstep(c.position.z, 5, 14);
    c.rotation.z = Math.sin(this.t * 0.83) * 0.012 * out;
    c.rotation.x = Math.sin(this.t * 0.57 + 1) * 0.009 * out;
    c.updateMatrixWorld(true);
    this.carBlock.off = c.position.z > 3.6 || this.ride;
    const D = this.world.props.cardoor;
    if (D) {
      this.cd = damp(this.cd ?? 1, c.position.z < 3.6 && !this.ride ? 1 : 0, 2.6, dt);
      D.position
        .set(0.045 * smoothstep(this.cd, 0, 0.15), 0, -0.99 * this.cd)
        .applyEuler(c.rotation)
        .add(c.position);
      D.rotation.copy(c.rotation);
    }
  }

  // ------------------------------------------------------------ lamps
  lamps(dt) {
    const at = this.lightAt || this.me.pos,
      z = this.ride ? 'car' : this.zone(at),
      k = this.cutLight ? 1 : 1 - Math.exp(-dt * 3.2),
      on = light.uOn.value;
    this.cutLight = false;
    const flick = 0.86 + 0.14 * Math.sin(this.t * 7.3) * Math.sin(this.t * 3.1 + 1);
    for (const l of LAMPS) {
      if (l.car) {
        const c = this.world.car.position;
        l.p.set(c.x + l.car[0], c.y + l.car[1], c.z + l.car[2]);
      }
      l.on = lerp(l.on, l.z === z ? 1 : 0, k);
      const d = l.p.distanceTo(at);
      l.w =
        ((l.on * l.i * (l.g < 0 ? (this.carLamp ?? 1) : on[l.g])) / (1 + d * d * 0.16)) *
        clamp(1.4 - d / l.r, 0, 1);
    }
    const S = LAMPS.slice().sort((a, b) => b.w - a.w);
    for (let i = 0; i < 4; i++) {
      const l = S[i];
      shared.uLPos.value[i].copy(l.p);
      shared.uLRad.value[i] = l.r;
      shared.uLCol.value[i]
        .copy(l.c)
        .multiplyScalar(l.on * l.i * (l.g < 0 ? (this.carLamp ?? 1) : on[l.g]) * (l.fire ? flick : 1));
    }
    const A = AMB[z] || AMB.out,
      n = this.world.night,
      dim =
        z === 'hall'
          ? 0.28 + 0.72 * on[2]
          : z === 'platform'
            ? 0.45 + 0.55 * on[3]
            : z === 'winch'
              ? 0.25 + 0.75 * on[5]
              : 1 - 0.35 * n;
    const mix = (u, h, m) => {
      v0.set(...C(h).multiplyScalar(m).toArray());
      u.r = lerp(u.r, v0.x, k);
      u.g = lerp(u.g, v0.y, k);
      u.b = lerp(u.b, v0.z, k);
    };
    mix(shared.uAmbTop.value, A[0], 1.35 * dim);
    mix(shared.uAmbBot.value, A[1], 1.2 * dim);
    mix(shared.uDirCol.value, n > 0.5 ? '#a9cdec' : '#cdb6c6', A[2] * 1.6);
    mix(shared.uRim.value, A[3], 0.62);
    shared.uDirDir.value.copy(z === 'hall' || z === 'platform' ? v1.set(-0.25, 0.38, 1).normalize() : MOON);
    const L = S[0],
      q = L.w > 0 ? clamp((L.w - (S[1].w || 0) * 0.55) / L.w, 0, 1) : 0;
    for (const f of this.all) {
      const u = f.shMat.uniforms,
        moon = z === 'deck' || z === 'out';
      if (moon) u.uSun.value.set(MOON.x, MOON.y, MOON.z, 0);
      else u.uSun.value.set(L.p.x, L.p.y, L.p.z, 1);
      u.uStr.value = lerp(u.uStr.value, moon ? 0.5 : 0.22 + 0.32 * q, k);
      u.uFloor.value =
        f.pos.y + (z === 'hall' && Math.hypot(f.pos.x - 4.55, (f.pos.z - 1.35) * 1.6) < 1.6 ? 0.012 : 0);
      f.shadow.visible = f.visible && !this.ride && shared.uHum.value < 0.6;
    }
  }

  // ------------------------------------------------------------ camera
  /** nearest wall along a ray: fraction 0..1 */
  ray(a, b, pad = 0.16) {
    let best = 1;
    const d = [b.x - a.x, b.y - a.y, b.z - a.z],
      o = [a.x, a.y, a.z];
    for (const c of this.walls) {
      if (c.off) continue;
      const m = o.every((q, i) => q > c.a[i] - pad && q < c.b[i] + pad) ? 0.012 : pad;
      let t0 = 0,
        t1 = best,
        ok = true;
      for (let i = 0; i < 3; i++) {
        const lo = c.a[i] - m,
          hi = c.b[i] + m;
        if (Math.abs(d[i]) < 1e-6) {
          if (o[i] < lo || o[i] > hi) {
            ok = false;
            break;
          }
        } else {
          let p = (lo - o[i]) / d[i],
            q = (hi - o[i]) / d[i];
          if (p > q) [p, q] = [q, p];
          t0 = Math.max(t0, p);
          t1 = Math.min(t1, q);
          if (t0 > t1) {
            ok = false;
            break;
          }
        }
      }
      if (ok && t0 < best && t0 > 0) best = t0;
    }
    return best;
  }
  roof(p) {
    const z = this.zone(p);
    return z === 'hall'
      ? 3.5 + ((p.z + 4.5) / 9) * 1.2 - 0.42
      : z === 'platform'
        ? 5.6
        : z === 'winch'
          ? 3.7
          : z === 'shed'
            ? 3.9
            : 30;
  }
  camera(dt) {
    const v = this.view,
      S = this.shot;
    if (this.mode === 'explore' || !S) {
      if (this.mode === 'title') return;
      const me = this.me,
        z = this.zone(me.pos),
        K = this.keys;
      if (this.keys.shift === undefined) K.shift = 0;
      const far = z === 'deck' || z === 'platform' ? 3.1 : 2.55;
      this.dist = damp(this.dist, far, 2, dt);
      const turn = (K.arrowright ? 1 : 0) - (K.arrowleft ? 1 : 0);
      this.turnV = damp(this.turnV || 0, turn, 8, dt);
      this.cy -= this.turnV * dt * 2.1;
      v1.set(me.pos.x, me.pos.y + 1.46, me.pos.z);
      if (this.jump) {
        this.pv.copy(v1);
        this.jump = false;
      } else {
        this.pv.x = damp(this.pv.x, v1.x, 14, dt);
        this.pv.y = damp(this.pv.y, v1.y, 8, dt);
        this.pv.z = damp(this.pv.z, v1.z, 14, dt);
      }
      const s = Math.sin(this.cy),
        c = Math.cos(this.cy),
        cp = Math.cos(this.cp),
        sp = Math.sin(this.cp);
      let sh = 0.36;
      v2.set(this.pv.x + c * sh, this.pv.y, this.pv.z - s * sh);
      const ks = this.ray(this.pv, v2, 0.14);
      if (ks < 1) {
        sh *= Math.max(0, ks - 0.1);
        v2.set(this.pv.x + c * sh, this.pv.y, this.pv.z - s * sh);
      }
      v3.set(v2.x + s * cp * this.dist, v2.y + sp * this.dist, v2.z + c * cp * this.dist);
      const kr = this.ray(v2, v3, 0.16);
      this.kr = kr < (this.kr ?? 1) ? kr : damp(this.kr ?? 1, kr, 5, dt);
      v3.lerpVectors(v2, v3, Math.max(0.05, this.kr));
      v3.y = Math.min(v3.y, this.roof(v3));
      v3.y = Math.max(v3.y, 0.25);
      if (
        this.walls.some(
          (q) =>
            !q.off &&
            v3.x > q.a[0] &&
            v3.x < q.b[0] &&
            v3.y > q.a[1] &&
            v3.y < q.b[1] &&
            v3.z > q.a[2] &&
            v3.z < q.b[2],
        )
      )
        v3.copy(this.pv);
      v.p.copy(v3);
      v.l.set(v2.x - s * cp * 2, v2.y - sp * 2 + 0.02, v2.z - c * cp * 2);
      v.fov = damp(v.fov, 52, 5, dt);
      v.dof = 0;
      v.focus = 3;
      v.roll = 0;
      const close = v.p.distanceTo(v2) < 0.62;
      me.mesh.visible = !close;
      return;
    }
    S.t = (S.t || 0) + dt;
    const t = S.t,
      h = CALM ? 0 : (S.hand ?? 1),
      nx = (Math.sin(t * 0.71 + 1.3) * 0.6 + Math.sin(t * 1.37) * 0.4) * 0.011 * h,
      ny = (Math.sin(t * 0.93 + 0.4) * 0.6 + Math.sin(t * 1.71 + 2) * 0.4) * 0.009 * h;
    const b = S.car ? this.world.car.position : v0.set(0, 0, 0);
    const D = CALM ? null : S.drift;
    v.p.set(
      b.x + S.p.x + nx + (D ? D[0] * t : 0),
      b.y + S.p.y + ny + (D ? D[1] * t : 0),
      b.z + S.p.z + (D ? D[2] * t : 0),
    );
    if (S.at) {
      S.at.headPos ? S.at.headPos(v.l) : v.l.copy(S.at);
      v.l.y += S.dy || 0;
      v.l.x += S.ox || 0;
      v.l.z += S.oz || 0;
    } else v.l.set(b.x + S.l.x + nx * 0.5, b.y + S.l.y + ny * 0.5, b.z + S.l.z);
    v.fov = S.fov || 40;
    v.dof = S.dof ?? 0.9;
    v.focus = S.focus || v.p.distanceTo(v.l);
    v.roll = 0;
    this.me.mesh.visible = this.me._v !== false;
  }
  cut(o) {
    this.shot = { ...o, p: V(...o.p), l: o.l ? V(...o.l) : null, t: 0 };
    this.cutLight = true;
  }
  /** over-the-shoulder and close shots, always from the same side of the two speakers */
  frameTalk(S, L, kind) {
    const cv = this.conv,
      a = S.headPos(V(0, 0, 0)),
      b = L.headPos(V(0, 0, 0)),
      d = V(b.x - a.x, 0, b.z - a.z),
      len = Math.max(0.6, d.length());
    d.divideScalar(len);
    const n = V(-d.z, 0, d.x).multiplyScalar(cv.b === S ? -1 : 1);
    if (cv.bench && kind === 'over') kind = 'front';
    const build = (side, k) => {
      const p = V(0, 0, 0);
      if (k === 'over')
        p.copy(b)
          .addScaledVector(d, 0.58)
          .addScaledVector(n, side * 0.47)
          .add(V(0, 0.07, 0));
      else if (k === 'front')
        p.copy(a)
          .addScaledVector(d, 0.3)
          .addScaledVector(n, side * 1.12)
          .add(V(0, 0.0, 0));
      else if (k === 'two')
        p.copy(a)
          .lerp(b, 0.5)
          .addScaledVector(n, side * (1.15 + len * 0.74))
          .add(V(0, 0.02, 0));
      else
        p.copy(a)
          .addScaledVector(d, Math.min(1.12, len * 0.82))
          .addScaledVector(n, side * 0.47)
          .add(V(0, 0.015, 0));
      return p;
    };
    const bad = (p, k) => {
      const m = k === 'two' ? a.clone().lerp(b, 0.5) : a;
      if (p.y > this.roof(p)) p.y = this.roof(p);
      return this.ray(m, p, 0.1) < 0.98;
    };
    let side = cv.side,
      k = kind;
    if (!side) side = cv.side = bad(build(1, 'over'), 'over') || bad(build(1, 'close'), 'close') ? -1 : 1;
    let p = build(side, k);
    if (bad(p, k)) {
      p = build(-side, k);
      if (bad(p, k)) {
        p = build(side, 'close');
        const f = this.ray(a, p, 0.1);
        p.lerpVectors(a, p, Math.max(0.45, f * 0.92));
        k = 'close';
      }
    }
    const sg = Math.sign(V(p.x - a.x, 0, p.z - a.z).dot(n)) || 1;
    if (k === 'two') {
      const c = a.clone().lerp(b, 0.5);
      this.cut({ p: p.toArray(), l: [c.x, c.y - 0.12, c.z], fov: 36, dof: 0.5 });
    } else
      this.cut({
        p: p.toArray(),
        at: S,
        dy: k === 'over' ? -0.05 : -0.035,
        ox: k === 'front' ? d.x * 0.1 : n.x * sg * (k === 'over' ? -0.16 : 0.07),
        oz: k === 'front' ? d.z * 0.1 : n.z * sg * (k === 'over' ? -0.16 : 0.07),
        fov: k === 'over' ? 33 : k === 'front' ? 32 : 29,
        dof: 1.15,
      });
    this.lightAt = S.pos.clone();
  }

  // ------------------------------------------------------------ conversations
  /** run a staged scene, then hand control back */
  async scene(fn, o = {}) {
    if (this.mode === 'scene' && !o.nest) return fn();
    this.mode = 'scene';
    this.busy = true;
    this.vel = 0;
    this.me.speed = 0;
    this.ui.hud(false);
    this.ui.tag(null);
    this.ui.marks([]);
    this.ui.clear();
    this.ui.hint('');
    this.unlock();
    try {
      await fn();
    } finally {
      this.conv = null;
      this.busy = false;
    }
    if (o.stay) return;
    this.explore(o.ry);
  }
  explore(ry) {
    this.busy = false;
    this.shot = null;
    this.lightAt = null;
    this.speaker = null;
    this.ui.clear();
    this.mode = 'explore';
    for (const f of this.all) {
      f.setFace('neutral');
      if (f === this.me) {
        f.pose = 'idle';
        f.look = null;
      }
    }
    this.cy = (ry ?? this.me.root.rotation.y) + Math.PI;
    this.cp = 0.16;
    this.jump = true;
    this.kr = 1;
    this.cutLight = true;
    this.ui.hud(true);
    this.view.fov = 48;
    if (!this.ui.touch && this.wasLocked) this.lock();
  }
  talk(a, b) {
    this.conv = { a, b, side: 0, last: null, n: 0 };
    a.look = b;
    b.look = a;
  }
  actor(n) {
    return this.cast[n] || this.ghosts[n];
  }
  other(f) {
    const c = this.conv;
    if (!c) return null;
    return f === c.a ? c.b : c.b === f ? c.a : c.a;
  }
  async say(who, text, o = {}) {
    const f = this.cast[who];
    this.log.push(`${who}: ${text}`);
    if (this.fast) return;
    if (f) {
      if (o.face) f.setFace(o.face);
      if (o.gest) f.gesture(o.gest, o.gd || 2.2);
      if (o.look) f.look = o.look;
    }
    const c = this.conv;
    if (f && c && o.cam !== false) {
      const L = o.to || this.other(f);
      c.n = c.last === f ? c.n + 1 : 0;
      const k =
        o.cam ||
        (c.last === f
          ? c.n % 3 === 0
            ? 'over'
            : null
          : (c.lines = (c.lines || 0) + 1) % 4 === 0
            ? 'two'
            : (this.rnd = ((this.rnd || 7) * 16807) % 2147483647) % 5 < 2
              ? 'close'
              : 'over');
      if (k && L) this.frameTalk(f, L, k);
      c.last = f;
    }
    this.speaker = f;
    this.speakerName = who;
    if (who === 'Ruza') this.snd.radio();
    this.ui.line(who, text, o.ghost ? 'ghost' : '');
    await this.ui.wait(o.auto);
    if (this.speaker === f) this.speaker = null;
    this.ui.clear();
  }
  async think(text, o = {}) {
    this.log.push(`(${text})`);
    if (this.fast) return;
    this.speaker = null;
    this.speakerName = '';
    this.ui.line('', text, 'think');
    await this.ui.wait(o.auto);
    this.ui.clear();
  }
  /** a passing thought: the player keeps walking */
  note(text) {
    this.log.push(`[${text}]`);
    if (!this.fast) {
      this.speaker = null;
      this.ui.note(text);
    }
  }
  async choose(q, list, cam) {
    const L = list.filter((o) => o.if === undefined || o.if);
    if (this.fast) {
      const o = this.plan(q, L);
      this.log.push(`>> ${o.t}`);
      return o.id;
    }
    if (this.conv && cam !== false)
      this.frameTalk(this.conv.b === this.me ? this.conv.a : this.conv.b, this.me, cam || 'over');
    this.unlock();
    const o = await this.ui.choose(q, L);
    return o.id;
  }

  // ------------------------------------------------------------ hotspots
  findSpot() {
    if (this.mode !== 'explore' || this.busy) {
      this.focus = null;
      return;
    }
    const c = this.cam,
      me = this.me.pos,
      M = [];
    let best = null,
      bs = 1e9;
    v0.copy(this.view.l).sub(this.view.p).normalize();
    const w = innerWidth,
      h = innerHeight;
    c.position.copy(this.view.p);
    c.lookAt(this.view.l);
    c.updateMatrixWorld(true);
    for (const s of this.spots) {
      if (s.when && !s.when()) continue;
      const [x, y, z] = s.pos,
        d = Math.hypot(x - me.x, z - me.z),
        r = s.r || 1.75;
      if (d > 6.5 || (s.zone || this.zone(v1.set(x, 0, z))) !== this.zone(me)) continue;
      v2.set(x, y, z).sub(this.view.p);
      const L = v2.length(),
        dot = v2.dot(v0) / L;
      if (dot < 0.2) continue;
      v2.set(x, y, z).project(c);
      const X = (v2.x * 0.5 + 0.5) * w,
        Y = (-v2.y * 0.5 + 0.5) * h;
      if (X < -20 || X > w + 20 || Y < -20 || Y > h + 20) continue;
      const inR = d < r;
      const sc = Math.hypot((X - w / 2) / h, (Y - h * 0.46) / h) + d * 0.16 + (s.main ? -0.18 : 0);
      if (inR && dot > 0.45 && sc < bs) {
        bs = sc;
        best = s;
        best.X = X;
        best.Y = Y;
      }
      M.push({ id: s.id, x: X, y: Y, s: clamp(1.25 - d * 0.11, 0.5, 1.1), hum: s.hum });
    }
    this.focus = best;
    this.ui.marks(M.filter((m) => m.id !== best?.id));
    if (best) {
      const a = typeof best.acts === 'function' ? best.acts() : best.acts;
      this.ui.tag({ id: best.id, name: best.name, acts: a }, best.X, best.Y);
      this.fa_ = a;
    } else this.ui.tag(null);
  }
  act(i) {
    if (!this.focus || this.busy || this.mode !== 'explore') return;
    const a = this.fa_?.[i];
    if (!a) return;
    this.snd.ui();
    this.wasLocked = !!document.pointerLockElement;
    a.f();
  }

  // ------------------------------------------------------------ listening
  async listen(o) {
    // o: at [x,y,z], frag, cam, machine
    this.log.push(`~listen ${o.id}: ${o.frag || ''}`);
    if (this.fast) return;
    const at = V(...o.at);
    this.mode = 'listen';
    this.ui.hud(false);
    this.ui.tag(null);
    this.ui.marks([]);
    this.ui.clear();
    this.unlock();
    this.me.pose = 'listen';
    this.me.look = at.clone();
    if (o.cam) this.cut({ p: o.cam, l: o.at, fov: 34, dof: 1.2, drift: [0, 0, 0] });
    this.humTo = 0.85;
    this.snd.start();
    this.snd.tuneOn();
    this.me.setFace('think');
    const s = Math.random() < 0.5 ? 0.12 : 0.88;
    this.ui.tuneOpen({
      v: s,
      goal: s < 0.5 ? 0.52 + Math.random() * 0.32 : 0.16 + Math.random() * 0.32,
      t: 0,
      held: 0,
      frag: o.frag,
      auto: this.set.easy,
      machine: o.machine,
      tip: o.tip,
    });
    await new Promise((r) => {
      this.tuned = r;
    });
    this.tuned = null;
    this.snd.tuneOff();
    this.snd.punch();
    this.ui.tuneClose();
    this.mode = 'scene';
    this.busy = true;
    if (this.me.pose === 'listen') this.me.pose = 'idle';
  }
  tuning(dt) {
    const o = this.ui.tn;
    if (!o) return;
    o.t += dt;
    const K = this.keys;
    o.v = clamp(o.v + ((K.arrowright || K.d ? 1 : 0) - (K.arrowleft || K.a ? 1 : 0)) * dt * 0.26, 0, 1);
    if (o.auto) o.v = damp(o.v, o.goal, 1.5, dt);
    const w = 0.062 + Math.max(0, o.t - 14) * 0.004,
      j = Math.sin(o.t * 1.7) * 0.006,
      c = Math.exp(-(((o.v + j - o.goal) / w) ** 2));
    o.c = damp(o.c || 0, c, 9, dt);
    o.held = clamp(o.held + (o.c > 0.74 ? dt / 1.35 : -dt * 0.8), 0, 1.01);
    this.snd.tune(o.c, o.machine);
    this.ui.tuneDraw(o.c, o.held, o.t);
    this.humTo = 0.72 + 0.28 * o.c;
    if (o.held >= 1) this.tuned?.();
  }
  /** show ghosts: {Name:[x,z,ry,pose]}; living people step out of the picture */
  haunt(list, y = 0) {
    this.humTo = 1;
    for (const f of this.all) {
      f._was = f.visible;
      f.visible = false;
    }
    for (const n in list) {
      const [x, z, ry, pose] = list[n],
        g = this.ghosts[n];
      g.path = null;
      g.root.position.set(x, y, z);
      g.root.rotation.y = ry;
      g.pose = pose || 'idle';
      g.snap = true;
      g.form = 0;
      g.formTo = 1;
      if (n === 'Child') g.floor = 0;
    }
  }
  unhaunt() {
    for (const g of Object.values(this.ghosts)) {
      g.formTo = 0;
      if (this.fast) {
        g.form = 0;
        g.mesh.visible = false;
      }
    }
    for (const f of this.all) f.visible = f._was !== false;
    this.humTo = 0;
  }
}

const g = new Game();
self.game = g;
g.V = V;
g.THREE = THREE;
g.light = light;
g.shared = shared;
g.boot().catch((e) => {
  console.error(e);
  $('errmsg').textContent = /webgl/i.test(e.message)
    ? 'This browser can’t draw 3D right now. Turn on hardware acceleration, or try another browser.'
    : `Something didn’t load: ${e.message}. Reload the page to try again.`;
  $('err').hidden = false;
});
