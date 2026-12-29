// The script: scenes, choices, clues and endings.
import { DOCK } from './world.js';
const PI = Math.PI,
  FRESH = () => ({
    ch: 0,
    song: null,
    key: null,
    ticket: null,
    bell: null,
    truth: null,
    last: null,
    a: 0,
    p: 0,
    promise: false,
    letter: false,
    hummed: false,
    scared: null,
    seen: {},
    met: {},
  });

export class Story {
  constructor(g) {
    this.g = g;
    this.f = FRESH();
  }
  reset() {
    this.f = FRESH();
  }
  see(k) {
    this.f.seen[k] = (this.f.seen[k] || 0) + 1;
    return this.f.seen[k];
  }

  /** what the ticket shows */
  punches() {
    const f = this.f;
    return [
      [
        'The song',
        {
          taken: f.hummed
            ? 'You took Marit’s song from Anselm, then hummed it back to him.'
            : 'You took Marit’s song. Anselm lost the tune.',
          left: 'You left Marit’s song in the mug. It is still his.',
        }[f.song],
      ],
      [
        'The key',
        {
          anselm: 'Anselm handed you the key to the car shed.',
          pell: 'Pell gave you her father’s key.',
          stolen: 'You took the shed key off its hook without asking.',
        }[f.key],
      ],
      [
        'The child’s ticket',
        {
          taken: 'You kept Jonah’s last words to his daughter. She lost them.',
          left: 'You gave the ticket back unheard. Pell can still hear him.',
        }[f.ticket],
      ],
      [
        'The bell on Car 2',
        {
          taken: 'You took the night of the accident out of Anselm’s head.',
          left: 'You heard three strokes and left the rest with its owner.',
        }[f.bell],
      ],
      [
        'The truth',
        {
          confessed: 'Anselm told Pell himself.',
          told: 'You told Pell what happened, and Anselm carried it unremembered.',
          letter: 'Pell read it in Anselm’s own hand.',
          hidden: 'You let the report stand.',
          silent: 'Anselm never said it.',
          late: 'You told Pell on the way down.',
        }[f.truth],
      ],
      [
        'The last car',
        {
          anselm: 'Anselm sent you and Pell down, and stayed with the winch.',
          edda: 'You stayed at the winch and sent the two of them home.',
        }[f.last],
      ],
    ];
  }

  // ---------------------------------------------------------------- staging
  stage(ch) {
    const g = this.g,
      W = g.world,
      C = g.cast,
      f = this.f,
      P = W.props,
      on = g.light.uOn.value;
    for (const n of ['Edda', 'Anselm', 'Pell']) {
      C[n].seat = 0.46;
      C[n].seatIn = null;
      C[n].setFace('neutral');
    }
    on[2] = on[3] = on[4] = on[5] = 1;
    g.carLamp = 1;
    g.ride = false;
    g.humTo = 0;
    g.spin = 0;
    g.setCar(DOCK.z);
    g.snd.setMelody(f.song === 'taken' && !f.hummed ? 0 : 1);
    g.shedOpen = !!f.key && ch >= 3;
    P.key.visible = f.key !== 'anselm' && f.key !== 'stolen';
    P.shoe.visible = !f.shoe && !(ch >= 4);
    P.rucksack.visible = ch < 5;
    P.rucksack.position.set(-1.72, 0.455, 1.33);
    P.mug.visible = true;
    const t = {
      title: [0.72, 22, 38],
      1: [0.62, 22, 40],
      2: [0.68, 22, 55],
      3: [0.76, 23, 10],
      4: [0.84, 23, 25],
      5: [0.92, 23, 35],
      6: [1, 23, 50],
    }[ch] || [0.62, 22, 40];
    W.time(t[0]);
    g.now = t;
    this.clock(t[1], t[2]);
    g.put(C.Anselm, 5.12, -0.35, -PI / 2, 'back');
    g.put(C.Pell, -0.75, 1.27, 0, 'sit');
    if (ch === 'title') {
      g.put(C.Edda, -10.4, 2.3, 2.4);
      C.Edda.visible = false;
      g.setCar(14);
      g.view.p.set(-33, 0.5, 40);
      g.view.l.set(-15.5, 2.6, 6);
      g.view.fov = 40;
      g.view.dof = 0;
      g.view.focus = 40;
    }
    if (ch >= 5) {
      g.put(C.Pell, 0.98, -3.28, PI, 'idle');
      g.put(C.Anselm, 2.25, -2.45, -PI / 2 - 0.5, 'back');
    }
    if (ch === 6) {
      g.put(C.Pell, -10.3, 2.95, -PI / 2 + 0.3, 'hands');
      g.put(C.Anselm, -9.55, 1.55, -0.4, 'back');
    }
    g.spots = this.spots();
  }
  clock(h, m) {
    this.g.world.clock(h, m);
    this.g.ui.clock(`${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`);
  }
  async play(ch) {
    const g = this.g;
    if (ch === 0) {
      document.getElementById('skip').hidden = g.fast;
      await this.prologue();
      document.getElementById('skip').hidden = true;
      ch = 1;
    }
    this.f.ch = ch;
    this.stage(ch);
    g.save('lcd.save', this.f);
    await this['ch' + ch]();
  }
  next(ch) {
    return this.play(ch);
  }
  start(x, z, ry) {
    const g = this.g;
    g.put(g.me, x, z, ry);
    g.explore(ry);
  }

  // ---------------------------------------------------------------- prologue
  async prologue() {
    const g = this.g,
      C = g.cast,
      me = C.Edda;
    g.mode = 'scene';
    g.busy = true;
    this.stage(1);
    g.ui.clear();
    C.Pell.visible = C.Anselm.visible = true;
    g.snd.setMood('title');
    g.ride = true;
    await g.fade(1, g.fast ? 0 : 0.8);
    g.setCar(64);
    me.seatIn = { x: 0.18, y: 0.13, z: 0.1, ry: PI };
    me.pose = 'rail';
    me.visible = true;
    me.snap = true;
    const run = g.carTo(8, 40, false);
    g.cut({ p: [-32, -7, 47], l: [-10, -2, 22], fov: 40, dof: 0, drift: [0.35, 0.28, -0.25] });
    g.fade(0, 1.6);
    await g.wait(1.6);
    await g.think('Every machine has a hum. Most people stop hearing it after a week.', { auto: true });
    await g.think('I’ve switched off forty-one of them. Pumps, lifts, a ferry once.', { auto: true });
    me.look = g.V(-12.7, 4, -20);
    g.cut({ car: true, p: [0.46, 1.62, -1.38], at: me, dy: -0.05, ox: -0.16, fov: 40, dof: 1 });
    me.setFace('soft');
    await g.think('Tonight is forty-two.', { auto: true });
    await g.say('Ruza', 'Top station line, this is Lowmere. You nearly in, Karr?');
    await g.say('Edda', 'I can see the lamps.', { cam: false, face: 'neutral' });
    g.cut({ car: true, p: [-0.62, 1.55, 1.42], l: [0.1, 1.32, -1.2], fov: 52, dof: 0.5 });
    await g.say('Ruza', 'I pull the power at midnight. I don’t get a say in that, so neither do you.');
    await g.say('Ruza', 'One keeper, one visitor, one switch. Bring them down in that order.');
    g.cut({ car: true, p: [0.46, 1.6, -1.3], at: me, dy: -0.05, ox: -0.14, fov: 34, dof: 1.1 });
    await g.say('Edda', 'That’s not an order.', { cam: false, face: 'wry' });
    await g.say('Ruza', 'It’s a list. Midnight, Edda.');
    me.setFace('soft');
    await g.fade(1, 0.9);
    if (!g.fast) g.tweens = g.tweens.filter((t) => t.d !== 40);
    void run;
    g.setCar(17);
    g.carTo(DOCK.z, 7.5);
    g.cut({ p: [-8.35, 1.72, -1.1], l: [-12.5, 1.9, 3.6], fov: 46, dof: 0.3, drift: [-0.05, 0, 0.03] });
    await g.fade(0, 0.9);
    await g.wait(5.6);
    g.snd.clunk(0.8);
    g.snd.bell(1, 0.16);
    await g.wait(1.4);
    me.seatIn = null;
    g.ride = false;
    g.put(me, -11.25, 3.15, PI / 2);
    await Promise.all([
      g.go(
        me,
        [
          [-10.1, 2.5],
          [-9.35, 1.35],
        ],
        1.3,
        2.2,
      ),
      g.wait(1),
    ]);
    g.snd.setMood('hall');
    await g.ui.card('22.40', 'Arrival', 2.2);
  }

  // ---------------------------------------------------------------- 1. arrival
  async ch1() {
    const g = this.g;
    this.start(-9.35, 1.35, 2.2);
    g.snd.setMood('hall');
    this.f.met.a
      ? g.ui.goal('Listen to the red mug', 'On the table by the stove')
      : g.ui.goal('Find the station keeper', 'Through the green doors');
    g.ui.hint(
      g.ui.touch
        ? 'Left thumb walks, right thumb looks. Tap a sign to use it.'
        : 'W A S D to walk. Click the view to look around with the mouse, or use the arrow keys. E and Q use the sign you’re facing.',
      12,
    );
  }
  meetAnselm() {
    const g = this.g,
      f = this.f,
      me = g.me,
      A = g.cast.Anselm;
    return g
      .scene(
        async () => {
          g.put(me, 3.78, -0.28, PI / 2);
          A.setFace('neutral');
          g.talk(A, me);
          f.met.a = 1;
          await g.say('Anselm', 'You’ll be the one with the big switch.', { cam: 'close', face: 'stern' });
          const c = await g.choose('', [
            { id: 'sorry', t: 'I’m sorry. I know this isn’t how you’d have ended it.' },
            { id: 'work', t: 'Regional Works. I need the winch room and about an hour.' },
          ]);
          if (c === 'sorry') {
            f.a++;
            await g.say('Edda', 'I’m sorry. I know this isn’t how you’d have ended it.', { face: 'soft' });
            await g.say('Anselm', 'No. I’d have gone on past the end and not noticed.', { face: 'wry' });
            await g.say('Anselm', 'But nobody’s said sorry. They sent cake.', { face: 'warm', gest: 'tilt' });
          } else {
            await g.say('Edda', 'Regional Works. I need the winch room and about an hour.', {
              face: 'neutral',
            });
            await g.say('Anselm', 'It’s waited sixty-one years. It can wait for tea.', {
              face: 'stern',
              gest: 'one',
            });
          }
          await g.say(
            'Anselm',
            'She’ll want her brake looking at before any car moves. She’s been grabbing. You’ll hear it.',
            { gest: 'open', face: 'neutral' },
          );
          await g.say('Edda', 'I hear most things.', { face: 'wry', gest: 'nod' });
          await g.say('Anselm', 'Kettle’s on. The red mug on the table’s clean. It was my wife’s.', {
            gest: 'left',
            face: 'soft',
          });
          await g.say('Anselm', 'It likes to be used.', { cam: 'close', face: 'warm' });
          A.look = null;
          g.turn(A, PI / 2 - 0.2, 0.9);
          A.setPose('idle');
          await g.wait(0.7);
          me.look = g.V(4.42, 0.76, 1.62);
          me.setFace('think');
          g.cut({ p: [3.1, 1.62, -1.35], at: me, dy: -0.04, fov: 32, dof: 1.1 });
          await g.think('There. Under the stove and the wind. Somebody left a sound in that mug.');
        },
        { ry: 0.65 },
      )
      .then(() => g.ui.goal('Listen to the red mug', 'On the table by the stove'));
  }
  mug() {
    const g = this.g,
      f = this.f,
      me = g.me,
      G = g.ghosts,
      at = [4.42, 0.77, 1.62];
    return g
      .scene(
        async () => {
          g.put(me, 3.72, 1.86, 1.9);
          await g.listen({
            id: 'mug',
            at,
            cam: [3.72, 1.2, 2.55],
            frag: 'third verse … you always skip the third verse …',
          });
          g.cut({ p: [4.78, 1.5, 0.92], at: me, dy: -0.05, fov: 36, dof: 1.1 });
          me.look = null;
          me.setFace('think');
          await g.think('This is the part I leave off the forms. Things keep what was said near them.');
          await g.think(
            'I can stop here, with a scrap of it. Or I can listen to the end, and then it’s mine.',
          );
          await g.think('Mine, and nobody else’s. Whoever left it forgets it was ever there.');
          const c = await g.choose(
            'A woman’s voice, humming. Anselm hums the same tune.',
            [
              { id: 'taken', t: 'Take it', s: 'Hear the whole memory. Anselm forgets it.' },
              { id: 'left', t: 'Leave it', s: 'It stays his.' },
            ],
            false,
          );
          f.song = c;
          if (c === 'taken') {
            g.haunt({ Marit: [3.25, 0.4, 1.75, 'idle'], Keeper: [4.55, 0.15, -1.75, 'back'] });
            G.Marit.look = G.Keeper;
            G.Keeper.look = G.Marit;
            g.cut({
              p: [2.55, 1.52, 2.45],
              l: [3.95, 1.25, 0.2],
              fov: 42,
              dof: 0.6,
              drift: [0.05, 0, -0.03],
            });
            await g.wait(1.6);
            await g.say('Marit', 'Third verse. You always skip the third verse.', { ghost: true });
            await g.say('Anselm', 'Because I can’t sing it and look at you.', { ghost: true, cam: false });
            G.Marit.gesture('one', 3);
            await g.say('Marit', 'Then look at the mural. It isn’t finished. It won’t mind.', {
              ghost: true,
            });
            g.cut({ p: [4.9, 1.5, 1.75], l: [3.35, 1.34, 0.35], fov: 34, dof: 0.8 });
            if (!g.fast) g.snd.phrase(11, 0, 0.16);
            await g.wait(6.2);
            g.unhaunt();
            g.snd.setMelody(0);
            await g.wait(1.2);
            const A = g.cast.Anselm;
            g.talk(A, me);
            A.look = null;
            g.cut({ p: [3.55, 1.6, 0.95], at: A, dy: -0.04, fov: 34, dof: 1.1 });
            await g.say('Anselm', 'How did it… There was a tune. I had it a minute ago.', {
              cam: false,
              face: 'worry',
              gest: 'neck',
            });
            await g.think('He feels for it the way you feel for a light switch in your own house.');
          } else {
            g.humTo = 0;
            await g.wait(0.6);
            await g.think('Some things aren’t mine to carry.');
            const A = g.cast.Anselm;
            g.cut({ p: [3.55, 1.6, 0.95], at: A, dy: -0.04, fov: 34, dof: 1.1 });
            A.setFace('warm');
            if (!g.fast) g.snd.phrase(7, 12, 0.15);
            await g.wait(3.6);
          }
          g.snd.punch();
        },
        { ry: -PI / 2 - 0.4 },
      )
      .then(() => this.play(2));
  }

  // ---------------------------------------------------------------- 2. the brake
  async ch2() {
    const g = this.g;
    this.start(3.2, 1.2, -PI / 2);
    g.snd.setMood('hall');
    g.ui.card('22.55', 'The brake', 1.8);
    const f = this.f;
    f.key
      ? this.keyed()
      : f.brake
        ? g.ui.goal(
            'Get into the car shed',
            'Anselm keeps the keys. Pell has been watching that door all evening.',
          )
        : g.ui.goal('Check the winch brake', 'Winch room, across the platform');
  }
  wheel() {
    const g = this.g,
      f = this.f,
      me = g.me;
    return g
      .scene(
        async () => {
          g.put(me, -12.55, -8.42, PI);
          await g.listen({
            id: 'wheel',
            at: [-12.1, 1.72, -9.45],
            cam: [-14.35, 1.62, -7.0],
            frag: '… turn … turn … catch … turn …',
            machine: true,
          });
          g.humTo = 0;
          g.put(me, -12.55, -8.42, -0.62);
          g.cut({ p: [-13.62, 1.6, -7.05], at: me, dy: -0.04, fov: 33, dof: 1 });
          me.setFace('think');
          await g.think('Machines are easier. Nobody forgets anything when you listen to a wheel.');
          me.setFace('worry');
          await g.think('There. Under the grease. The brake shoe’s worn down to its rivets.');
          await g.think('One good stop left in it. Maybe.');
          await g.say('Ruza', 'How’s she sounding?', { cam: false });
          await g.say(
            'Edda',
            'Like something that wants a new brake shoe. I’m not running people on this one.',
            { cam: false, face: 'stern' },
          );
          await g.say(
            'Ruza',
            'There’s a spare on the books for Car 2. It’s been in the shed since the accident.',
            { cam: false },
          );
          const c = await g.choose(
            '',
            [
              { id: 'ask', t: 'What accident?' },
              { id: 'go', t: 'Then I need the shed key.' },
            ],
            false,
          );
          if (c === 'ask') {
            f.seen.accident = 1;
            await g.say(
              'Ruza',
              'Twenty-one years back. Ice on the hanger. The attendant went up on the roof to clear it, and the car moved.',
              { cam: false },
            );
            await g.say('Ruza', 'Jonah Adair. Report says he never gave the signal.', { cam: false });
          } else
            await g.say('Ruza', 'Ask the keeper. Ask him nicely. He was on the winch that night.', {
              cam: false,
            });
          f.brake = 1;
        },
        { ry: 0.5 },
      )
      .then(() => {
        g.ui.goal(
          'Get into the car shed',
          'Anselm keeps the keys. Pell has been watching that door all evening.',
        );
        g.save('lcd.save', f);
      });
  }
  askAnselm() {
    const g = this.g,
      f = this.f,
      me = g.me,
      A = g.cast.Anselm;
    return g
      .scene(
        async () => {
          g.put(me, 3.78, -0.28, PI / 2);
          g.put(A, 5.12, -0.35, -PI / 2, 'back');
          g.talk(A, me);
          if (!f.brake) {
            await g.say(
              'Anselm',
              f.song === 'taken'
                ? 'Four notes. I’ve got the first four, and then it goes out like a match.'
                : 'Winch room’s across the platform. Mind the wet by the door.',
              { face: f.song === 'taken' ? 'worry' : 'neutral' },
            );
            return;
          }
          if (f.key) {
            await g.say(
              'Anselm',
              f.key === 'stolen'
                ? 'You might have asked. I’d have said no, but you might have asked.'
                : 'You’ve what you came for. Go on.',
              { face: 'stern' },
            );
            return;
          }
          await g.say('Edda', 'The brake shoe’s finished. The spare’s in the shed with Car 2.', {
            face: 'neutral',
          });
          await g.say('Anselm', 'Nobody goes in with Car 2.', { cam: 'close', face: 'stern', gest: 'shake' });
          let asked = false;
          while (!f.key) {
            const c = await g.choose('', [
              { id: 'brake', t: 'There’s one stop left in that brake. I won’t put people in that car.' },
              { id: 'log', t: 'Somebody inked out a line in your log.', if: !!f.seen.log },
              { id: 'what', t: 'What happened to Car 2?', if: !asked },
              { id: 'bye', t: 'Then I’ll find another way in.' },
            ]);
            if (c === 'what') {
              asked = true;
              await g.say('Anselm', 'A man fell. It’s written down.', { face: 'stern' });
              await g.say('Anselm', 'You write a thing down so you don’t have to keep saying it.', {
                gest: 'down',
                face: 'sad',
              });
              continue;
            }
            if (c === 'bye') {
              await g.say('Anselm', 'I dare say.', { face: 'tired' });
              return;
            }
            if (c === 'log') {
              f.a++;
              f.pressed = 1;
              await g.say('Anselm', 'It’s my log.', { face: 'angry', cam: 'close' });
              await g.wait(0.8);
              await g.say('Anselm', '…You’ve a good eye. I’d hoped whoever they sent would have a bad one.', {
                face: 'sad',
                gest: 'neck',
              });
            } else if (f.a > 0) {
              await g.say('Anselm', 'You said sorry when you came in. I’ve been turning that over.', {
                face: 'soft',
              });
            } else {
              await g.say('Anselm', 'Then nobody rides. I’ve a stove and a winter’s worth of tins.', {
                face: 'stern',
              });
              await g.say('Edda', 'And her?', { gest: 'tilt', face: 'soft' });
              A.look = g.cast.Pell;
              await g.wait(1);
              await g.say('Anselm', '…No. Not her.', { face: 'worry' });
            }
            A.look = me;
            await g.say('Anselm', 'Here. The shoe’s on the shelf. Take that and leave the rest be.', {
              gest: 'one',
              face: 'tired',
            });
            await g.say('Anselm', 'And don’t touch the bell.', { cam: 'close', face: 'worry' });
            f.key = 'anselm';
            g.world.props.key.visible = false;
            g.snd.punch();
          }
        },
        { ry: -PI / 2 },
      )
      .then(() => this.keyed());
  }
  board() {
    const g = this.g,
      f = this.f;
    if (!f.brake || f.key)
      return g.note(
        f.key
          ? 'Five hooks, four keys and a gap.'
          : 'Every key has a paper tag in the same square hand. The one tagged in red says “Car 2”.',
      );
    return g
      .scene(
        async () => {
          g.put(g.me, 6.35, -3.05, PI / 2);
          g.cut({ p: [5.75, 1.62, -2.35], l: [6.9, 1.62, -3.2], fov: 36, dof: 1 });
          await g.think('Tagged in red: Car 2. He hasn’t looked at this hook once since I came in.');
          const c = await g.choose(
            '',
            [
              { id: 'take', t: 'Take the key', s: 'Quietly. He’s ten steps away.' },
              { id: 'no', t: 'Leave it, and ask him' },
            ],
            false,
          );
          if (c === 'take') {
            f.key = 'stolen';
            f.a--;
            g.world.props.key.visible = false;
            g.snd.clunk(0.2);
            g.snd.punch();
            await g.think('It’s warm. Somebody’s been holding it.');
          }
        },
        { ry: -PI / 2 },
      )
      .then(() => this.keyed());
  }
  keyed() {
    if (this.f.key && this.f.ch === 2) {
      this.g.ui.goal('Open the car shed', 'Red doors, north side of the platform');
      this.g.save('lcd.save', this.f);
      this.g.spots = this.spots();
    }
  }
  talkPell() {
    const g = this.g,
      f = this.f,
      me = g.me,
      P = g.cast.Pell;
    return g
      .scene(
        async () => {
          g.put(me, 0.18, 1.27, 0, 'sit');
          g.put(P, -0.75, 1.27, 0, 'sit');
          g.talk(P, me);
          g.conv.bench = true;
          g.conv.side = 1;
          const say = (...a) => g.say('Pell', ...a);
          if (!f.brake) {
            if (!f.met.p) {
              f.met.p = 1;
              await say('You’re not a tourist.', { face: 'neutral' });
              await g.say('Edda', 'Engineer.', { face: 'neutral' });
              await say('Here to fix it?', { face: 'soft' });
              await g.say('Edda', 'Here to switch it off.', { face: 'tired' });
              await say('Oh.', { face: 'sad', gest: 'down' });
              await say('Well. Somebody has to be last.', { face: 'wry' });
            } else await say('Tell me before you do it, will you? I’d like to be looking.', { face: 'soft' });
            return;
          }
          if (f.met.p2) {
            await say(
              f.key === 'pell'
                ? 'Have you been in yet?'
                : f.ticket === 'taken'
                  ? 'Did I have something of yours? I keep feeling I’ve put something down.'
                  : 'Four cars. I’m not letting the fifth one go.',
              { face: 'soft' },
            );
            return;
          }
          if (f.met.lied) {
            await say('More checks?', { face: 'stern' });
            const c = await g.choose('', [
              { id: 'own', t: 'I wasn’t straight with you. The brake’s worn out.' },
              { id: 'go', t: 'Nearly done.' },
            ]);
            if (c === 'go') {
              await say('Right.', { face: 'tired' });
              return;
            }
            f.p = 0;
            await say('Then say that first, next time.', { face: 'soft' });
            await g.say('Edda', 'I will.', { face: 'soft' });
          } else {
            await say('Is it true? Midnight’s the last one?', { face: 'soft' });
            await g.say('Edda', 'If the winch agrees with me.', { face: 'wry' });
            await say('I’ve let four cars go. I keep telling myself, the next one.', { face: 'tired' });
            const c = await g.choose('', [
              { id: 'true', t: 'The brake’s worn out. I won’t run it until it’s safe.' },
              { id: 'lie', t: 'It’s just routine checks.' },
              { id: 'why', t: 'What are you waiting for?' },
            ]);
            if (c === 'lie') {
              f.p = -1;
              f.met.lied = 1;
              await say('That’s the word they used last time. Routine.', { face: 'stern', cam: 'front' });
              await g.say('Edda', 'What last time?', { face: 'think' });
              await say('Never mind. You’ve got checks.', { face: 'tired', gest: 'shake' });
              return;
            }
            if (c === 'true') {
              f.p++;
              await say('Thank you for saying it out loud. Last time nobody did.', { face: 'soft' });
              await g.say('Edda', 'Last time?', { face: 'think' });
            } else await say('My nerve, mostly.', { face: 'wry', gest: 'shrug' });
            await say('My dad was the attendant on Car 2. Jonah Adair. I was five.', {
              cam: 'front',
              face: 'sad',
            });
          }
          f.met.p2 = 1;
          await say(
            'He went up on the roof to clear the ice. The report says he never rang the bell. One line.',
            { face: 'sad' },
          );
          await say('I’ve read it so often it’s stopped being words.', { face: 'tired' });
          const d = await g.choose('', [
            { id: 'believe', t: 'Did you believe it?' },
            { id: 'sorry', t: 'I’m sorry.' },
          ]);
          if (d === 'believe') {
            f.p++;
            f.cat = 1;
            await say('He rang a bell to tell us dinner was ready. He rang it for the cat.', {
              face: 'warm',
              gest: 'one',
            });
            await say('No. I never believed it.', { face: 'stern', cam: 'front' });
          } else await say('Everyone’s sorry. You’re the first one who sat down.', { face: 'soft' });
          await say('Would you hold this a second? My hands have gone.', {
            gest: 'left',
            face: 'soft',
            cam: 'two',
          });
          g.world.props.ticket.visible = true;
          const T = g.world.props.ticket;
          T.position.set(0.06, 0.86, 1.66);
          T.rotation.set(-1.0, 0.25, 0);
          await g.think('An old child’s ticket. It’s humming before it reaches my palm.');
          await g.listen({
            id: 'ticket',
            at: [0.06, 0.86, 1.66],
            cam: [0.1, 1.18, 2.12],
            frag: 'one is stop … two is go … and three …',
          });
          me.pose = 'sit';
          g.cut({ p: [0.62, 1.2, 2.35], at: me, dy: -0.03, ox: -0.08, fov: 34, dof: 1.1 });
          await g.think('A father’s voice. This is the only place it still is.');
          const h = await g.choose(
            'Pell is looking for her gloves.',
            [
              { id: 'taken', t: 'Take it', s: 'Hear what he told her. She forgets it.' },
              { id: 'left', t: 'Leave it', s: 'It stays hers.' },
            ],
            false,
          );
          f.ticket = h;
          if (h === 'taken') {
            const G = g.ghosts;
            g.haunt({ Jonah: [-3.2, 2.55, 1.35, 'idle'], Child: [-2.05, 2.75, -1.5, 'idle'] });
            G.Jonah.look = G.Child;
            G.Child.look = G.Jonah;
            g.cut({
              p: [-1.15, 1.42, 0.55],
              l: [-2.72, 1.12, 2.62],
              fov: 46,
              dof: 0.6,
              drift: [-0.03, 0.02, 0.03],
            });
            await g.wait(1.6);
            await g.say('Jonah', 'Two tickets. One for you and one for the bear.', { ghost: true });
            await g.say('Child', 'Come back before it’s dark.', { ghost: true });
            await g.say(
              'Jonah',
              'It’s January, love. It’s always dark. You listen for the bell. One’s stop, two’s go.',
              { ghost: true },
            );
            g.cut({ p: [-3.55, 1.02, 3.5], l: [-2.1, 0.82, 2.72], fov: 38, dof: 0.8 });
            await g.say('Child', 'And three’s somebody on the line.', { ghost: true });
            G.Jonah.gesture('chest', 5);
            await g.say('Jonah', 'Three means somebody’s holding on for you.', { ghost: true });
            await g.wait(1);
            g.unhaunt();
            await g.wait(1.1);
            T.position.set(-0.52, 0.84, 1.62);
            g.talk(P, me);
            g.conv.bench = true;
            g.conv.side = 1;
            await say('…Huh.', { face: 'think', cam: 'front' });
            await say('I’ve carried this for twenty-one years, and I can’t think what for.', {
              face: 'worry',
            });
            me.setFace('sad');
            await g.think('It was the last thing he ever said to her. It’s very clear.');
          } else {
            g.humTo = 0;
            await g.wait(0.5);
            T.position.set(-0.52, 0.84, 1.62);
            g.talk(P, me);
            g.conv.bench = true;
            g.conv.side = 1;
            await say('It’s daft. When I hold it I can still hear him. Don’t laugh.', {
              face: 'warm',
              cam: 'front',
            });
            await g.say('Edda', 'I’m not laughing.', { face: 'soft' });
          }
          T.visible = false;
          g.snd.punch();
          if (!f.key) {
            await say(
              'They sent Mum his things in a bag. There was a key in it that never fitted anything we had.',
              { face: 'think' },
            );
            await say('Red tag. Is it one of yours?', { gest: 'left', face: 'soft' });
            await g.say('Edda', 'It’s the shed. Where they put Car 2.', { face: 'soft' });
            await say('Then you’ll see it. Tell me what’s in there. Whatever it is.', {
              cam: 'front',
              face: 'worry',
            });
            const e = await g.choose('', [
              { id: 'yes', t: 'I promise.' },
              { id: 'maybe', t: 'I’ll tell you what I can.' },
            ]);
            if (e === 'yes') {
              f.promise = true;
              f.p++;
              await say('Okay. …Okay.', { face: 'soft', gest: 'nod' });
            } else await say('That’s what people say when they won’t.', { face: 'wry' });
            f.key = 'pell';
            g.snd.punch();
          }
        },
        { ry: 2.6 },
      )
      .then(() => {
        if (g.me.pose !== 'idle' || g.me.pos.z < 1.6) {
          g.put(g.me, -0.1, 2.15, 1.2);
          g.explore(1.2);
        }
        this.keyed();
      });
  }
  shedDoor() {
    const g = this.g,
      f = this.f;
    if (!f.key)
      return g.note(
        f.brake
          ? 'Padlocked. The lock’s new. The chain isn’t.'
          : 'Car shed. No entry. The lock’s new. The chain isn’t.',
      );
    return g
      .scene(
        async () => {
          g.put(g.me, -9.15, -4.05, PI);
          g.cut({ p: [-7.65, 1.8, -2.2], l: [-9.2, 1.4, -5.2], fov: 44, dof: 0.5 });
          g.snd.clunk(0.4);
          await g.wait(0.7);
          g.shedOpen = true;
          g.snd.door();
          await g.wait(1.6);
          await g.go(g.me, [[-9.15, -5.9]], 1.1);
          await g.fade(1, 0.4);
        },
        { stay: true },
      )
      .then(() => this.play(3));
  }

  // ---------------------------------------------------------------- 3. car 2
  async ch3() {
    const g = this.g;
    g.shedOpen = true;
    this.start(-9.15, -6.05, PI - 0.5);
    g.snd.setMood('tense');
    g.fade(0, 1);
    g.ui.card('23.10', 'Car 2', 1.9);
    this.f.shoe
      ? g.ui.goal('Fit the new brake shoe', 'Back in the winch room')
      : g.ui.goal('Find the spare brake shoe', 'Somewhere on the shelves');
  }
  shoe() {
    const g = this.g,
      f = this.f;
    f.shoe = 1;
    g.world.props.shoe.visible = false;
    g.snd.clunk(0.5);
    g.note('Brake shoe, still in its grease. This’ll hold.');
    g.ui.goal('Fit the new brake shoe', 'Back in the winch room. The bell on Car 2 is humming.');
    g.spots = this.spots();
    g.save('lcd.save', f);
  }
  letter() {
    const g = this.g,
      f = this.f;
    return g
      .scene(
        async () => {
          g.put(g.me, -8.35, -9.75, PI);
          g.cut({ p: [-7.95, 1.25, -9.55], l: [-8.4, 0.62, -10.5], fov: 36, dof: 1.1 });
          await g.think('“For Jonah’s girl.” Sealed. Stamped. The stamp’s old enough to be worth something.');
          await g.think('He wrote it, and then he got as far as this stool.');
          const c = await g.choose(
            '',
            [
              { id: 'take', t: 'Take the letter', s: 'It isn’t addressed to you. But it is addressed.' },
              { id: 'no', t: 'Leave it by the candle' },
            ],
            false,
          );
          if (c === 'take') {
            f.letter = true;
            g.snd.punch();
            await g.think('I don’t open it. I’ve got some manners.');
          }
        },
        { ry: 0 },
      )
      .then(() => {
        g.spots = this.spots();
        g.save('lcd.save', f);
      });
  }
  bell() {
    const g = this.g,
      f = this.f,
      me = g.me,
      G = g.ghosts;
    return g
      .scene(
        async () => {
          g.put(me, -8.52, -7.42, 1.77);
          await g.listen({
            id: 'bell',
            at: [-7.59, 1.98, -7.62],
            cam: [-8.95, 1.74, -6.45],
            frag: 'three … I counted three … God forgive me, I counted …',
          });
          g.cut({ p: [-7.72, 1.56, -6.55], at: me, dy: -0.03, fov: 34, dof: 1.1 });
          me.setFace('worry');
          await g.think(
            'That’s Anselm. Younger. He came in here and said it to the bell, because he couldn’t say it to anyone else.',
          );
          await g.think('If I take this, I’ll know. And he won’t. Not any of it.');
          const c = await g.choose(
            'The night of 14 January is in this bell.',
            [
              { id: 'taken', t: 'Take it', s: 'Know exactly what happened. Anselm forgets that night.' },
              { id: 'left', t: 'Leave it', s: 'Three strokes. The rest stays with him.' },
            ],
            false,
          );
          f.bell = c;
          if (c === 'taken') {
            g.snd.setMood('none');
            g.haunt({
              Jonah: [-8.12, -7.95, 1.35, 'idle'],
              Keeper: [-14.98, -6.98, -1.2, 'idle'],
              Marit: [-13.9, -6.1, -2.0, 'idle'],
            });
            G.Jonah.look = null;
            G.Keeper.look = null;
            G.Marit.look = G.Keeper;
            g.lightAt = g.V(-8, 0, -8);
            g.cut({
              p: [-9.55, 1.34, -6.75],
              l: [-7.88, 1.66, -7.88],
              fov: 46,
              dof: 0.6,
              drift: [0.04, 0, -0.03],
            });
            await g.wait(1.7);
            await g.say('Jonah', 'Anselm! Hanger’s iced. I’m going up. Hold her till I ring you through!', {
              ghost: true,
            });
            G.Jonah.pose = 'ring';
            await g.wait(0.7);
            if (!g.fast) g.snd.bell(3, 0.34, 523, 1.05);
            await g.wait(3.5);
            g.cut({
              p: [-13.55, 1.58, -7.75],
              l: [-15.0, 1.36, -6.95],
              fov: 40,
              dof: 0.7,
              drift: [-0.03, 0, 0.02],
            });
            await g.say('Anselm', 'What was that? Was that two?', { ghost: true, cam: false });
            await g.say('Marit', 'I only heard the wind.', { ghost: true });
            G.Keeper.gesture('point', 6);
            await g.say('Anselm', 'Two. It was two. Two’s run.', { ghost: true, cam: false });
            if (!g.fast) {
              g.snd.loop('winch', true, 1);
              g.snd.winchRun(1);
            }
            g.spin = 2.4;
            await g.wait(1.6);
            G.Jonah.pose = 'idle';
            g.cut({ p: [-8.9, 1.25, -8.9], l: [-7.95, 1.62, -7.8], fov: 40, dof: 0.5 });
            await g.say('Jonah', 'No. No, hold. HOLD!', { ghost: true });
            if (!g.fast) g.snd.bell(3, 0.4, 523, 0.3);
            G.Jonah.formTo = 0;
            await g.wait(1.9);
            g.spin = 0;
            if (!g.fast) g.snd.winchRun(0);
            await g.say('Anselm', 'It was three. I wrote that he never rang.', { ghost: true, cam: false });
            g.unhaunt();
            await g.wait(1);
            g.cut({ p: [-7.72, 1.56, -6.55], at: me, dy: -0.03, fov: 32, dof: 1.1 });
            me.setFace('sad');
            await g.think(
              'Forty steps away, an old man has just stopped being sorry, and doesn’t know why he feels lighter.',
            );
            await g.think('I’ve got it now. All three strokes.');
          } else {
            g.humTo = 0;
            await g.wait(0.6);
            me.setFace('soft');
            await g.think('Three strokes. That’s all I’ll take.');
            await g.think('The rest has an owner, and he’s forty steps away.');
          }
          g.snd.punch();
          g.snd.setMood('tense');
        },
        { ry: -2.4 },
      )
      .then(() => {
        g.spots = this.spots();
        g.save('lcd.save', f);
        if (!f.shoe) g.ui.goal('Find the spare brake shoe', 'Somewhere on the shelves');
        else g.ui.goal('Fit the new brake shoe', 'Back in the winch room');
      });
  }

  // ---------------------------------------------------------------- 4. the shoe
  fit() {
    const g = this.g,
      f = this.f,
      me = g.me,
      W = g.world;
    return g
      .scene(
        async () => {
          this.clock(23, 25);
          W.time(0.84);
          f.ch = 4;
          g.put(me, -12.05, -8.42, PI - 0.2, 'work');
          g.cut({ p: [-13.7, 1.55, -7.3], l: [-12.0, 1.5, -9.2], fov: 42, dof: 0.7 });
          g.snd.clunk(0.7);
          await g.wait(1.1);
          g.snd.clunk(0.4);
          await g.wait(0.6);
          await g.listen({
            id: 'fit',
            at: [-11.85, 1.72, -9.4],
            cam: [-13.35, 1.6, -7.55],
            frag: '… turn … turn … hold …',
            machine: true,
            tip: 'Find the note where the new shoe sits true',
          });
          g.humTo = 0;
          me.pose = 'idle';
          g.cut({
            p: [-14.9, 1.35, -6.35],
            l: [-13.1, 1.75, -9.4],
            fov: 52,
            dof: 0.2,
            drift: [0.05, 0.02, 0],
          });
          if (!g.fast) g.snd.winchRun(1);
          await g.tween(2.2, (k) => (g.spin = 2.6 * k));
          await g.wait(1.4);
          g.snd.clunk(1);
          await g.tween(0.8, (k) => (g.spin = 2.6 * (1 - k)));
          if (!g.fast) g.snd.winchRun(0);
          await g.wait(0.6);
          g.put(me, -12.35, -8.2, -0.5);
          g.cut({ p: [-13.55, 1.62, -7.05], at: me, dy: -0.03, fov: 34, dof: 1 });
          me.setFace('warm');
          await g.think('There. One clean stop. She holds.');
          await g.say('Ruza', 'I felt that from down here. Line’s live. Thirty-five minutes.', {
            cam: false,
          });
          await g.say(
            'Ruza',
            'You know there’s no automatic at your end. Whoever sends the car stays with the winch.',
            { cam: false },
          );
          await g.say('Edda', 'So whoever sends the last car down isn’t on it.', {
            cam: false,
            face: 'think',
          });
          await g.say(
            'Ruza',
            'Mountain rescue’s got a helicopter up at half past seven. There’s a seat on it.',
            { cam: false },
          );
          await g.fade(1, 0.6);
        },
        { stay: true },
      )
      .then(() => this.play(5));
  }
  async ch4() {
    return this.play(5);
  }

  // ---------------------------------------------------------------- 5. the mural
  async ch5() {
    const g = this.g;
    this.start(-6.1, -0.2, PI / 2);
    g.snd.setMood(this.f.song === 'taken' && !this.f.hummed ? 'cold' : 'hall');
    g.fade(0, 1);
    g.ui.card('23.35', 'The mural', 1.9);
    g.ui.goal('Bring them to the car', 'They’re both standing at the mural');
  }
  mural() {
    const g = this.g,
      f = this.f,
      me = g.me,
      A = g.cast.Anselm,
      P = g.cast.Pell,
      a = (t, o) => g.say('Anselm', t, o),
      p = (t, o) => g.say('Pell', t, o),
      e = (t, o) => g.say('Edda', t, o);
    return g
      .scene(
        async () => {
          g.put(me, 0.25, -1.55, 2.6);
          g.put(P, 0.98, -3.18, PI, 'idle');
          g.put(A, 2.32, -2.3, -PI / 2 - 0.55, 'back');
          g.talk(P, A);
          g.conv.side = 1;
          P.look = g.V(1.2, 1.3, -4.4);
          A.look = P;
          me.look = P;
          g.cut({
            p: [2.05, 1.62, -1.65],
            l: [1.0, 1.42, -4.0],
            fov: 40,
            dof: 0.7,
            drift: [-0.04, 0, -0.05],
          });
          g.lightAt = P.pos.clone();
          await p('There’s a girl in the corner. Nobody coloured her in.', { cam: false, face: 'soft' });
          await a('My wife ran out of winters.', { cam: 'close', face: 'sad', look: P });
          g.cut({ p: [0.35, 1.4, -3.55], at: P, dy: -0.04, fov: 34, dof: 1 });
          await p('She’s holding up a ticket.', { cam: false, face: 'think' });
          await p('That’s my coat. That’s me.', { cam: false, face: 'shock' });
          if (f.bell === 'taken')
            await a('Is it? She never said who. She’d go quiet and sharpen the pencil.', {
              face: 'soft',
              cam: 'close',
            });
          else
            await a('Marit saw you that night, on the platform. She could never get the face right.', {
              face: 'sad',
              cam: 'close',
              gest: 'down',
            });
          g.turn(P, 1.0, 0.7);
          P.look = A;
          if (!f.met.p2) await p('I’m Pell Adair. Jonah was my father.', { cam: 'over', face: 'stern' });
          await p(
            'You were on the winch. I’ve had twenty-one years to think how to ask, and I haven’t come up with anything good.',
            { cam: 'over', face: 'worry' },
          );
          await p('What happened?', { cam: 'close', face: 'stern' });
          if (f.bell === 'taken') await this.forgotten(a, p, e);
          else await this.asked(a, p, e);
          if (f.truth !== 'silent' && f.truth !== 'hidden') {
            g.snd.setMood('still');
          }
          await g.wait(0.6);
          await g.say('Ruza', 'Fifteen minutes. Tell me somebody’s walking to a car.', { cam: false });
          g.snd.punch();
          await g.fade(1, 0.8);
        },
        { stay: true },
      )
      .then(() => this.play(6));
  }
  async forgotten(a, p, e) {
    const g = this.g,
      f = this.f,
      me = g.me;
    g.snd.setMood('tense');
    await a('I’d tell you if I had it. I wrote that he never rang. So he never rang.', { face: 'worry' });
    await a('It’s an odd thing. I go to that night, and there’s only snow.', {
      cam: 'close',
      face: 'worry',
      gest: 'neck',
    });
    g.frameTalk(me, g.cast.Pell, 'close');
    me.setFace('sad');
    await g.think('He isn’t lying. I made sure of that.');
    if (f.promise) await g.think('And I promised her.');
    const c = await g.choose(
      'You have the whole night in your head.',
      [
        {
          id: 'told',
          t: '“He rang three times.”',
          s: 'Tell them both. Anselm will have to hear it from a stranger.',
        },
        { id: 'letter', t: 'Give Pell the letter', s: 'It’s in his handwriting.', if: f.letter },
        { id: 'hidden', t: '“The report’s all there is.”', s: 'Keep it. Nobody will ever know.' },
      ],
      false,
    );
    f.truth = c;
    const A = g.cast.Anselm,
      P = g.cast.Pell;
    if (c === 'told') {
      await e('He rang three times. Hold, person on the line. You counted two, and you let the car run.', {
        to: A,
        cam: 'close',
        face: 'sad',
      });
      A.look = me;
      await a('Who told you that?', { to: me, cam: 'close', face: 'shock' });
      await e('You did. An hour ago you knew it better than your own name.', {
        to: A,
        cam: 'over',
        face: 'soft',
      });
      await a('I don’t remember it.', { cam: 'close', to: me, face: 'worry' });
      await p('Then how can…', { face: 'worry', cam: 'close' });
      A.look = me;
      await a('No. Look at her face. She’s not making it up.', { cam: 'over', face: 'soft', gest: 'one' });
      A.look = P;
      await a('If it’s mine, it’s mine. I’ll carry it whether I can find it or not.', {
        cam: 'close',
        face: 'stern',
        gest: 'chest',
      });
      await a(
        'He rang. I let her go. I’m sorry. I’d like to be sorrier, and I don’t know where I’ve put it.',
        { cam: 'close', face: 'sad', gest: 'down' },
      );
      await p('…He rang.', { cam: 'close', face: 'sad' });
      await p(f.cat ? 'Of course he did. He rang it for the cat.' : 'He did what he was supposed to do.', {
        face: 'warm',
        gest: 'chest',
      });
    } else if (c === 'letter') {
      await e('This was in the shed. It’s for you.', { to: P, cam: 'over', face: 'soft', gest: 'one' });
      await p('“For Jonah’s girl.”', { to: me, cam: 'close', face: 'think' });
      await g.wait(1.2);
      await p(
        '“He rang three. I told them none. I have written this every January, and every January I have found a reason not to walk it to the post.”',
        { cam: 'close', to: A, face: 'sad' },
      );
      await a('That’s my hand.', { cam: 'close', face: 'shock' });
      await a('I don’t know those words.', { cam: 'close', face: 'worry' });
      await p('There are twenty-one pages in here. It’s the same letter.', { cam: 'over', face: 'soft' });
      await a('Then read me one. Please. I’d better know who I am.', { cam: 'close', face: 'sad' });
    } else {
      await e('The report’s all there is. I’m sorry.', { to: P, cam: 'close', face: 'tired' });
      await p('So he just didn’t ring.', { to: me, cam: 'close', face: 'sad' });
      await g.think('She nods for a while, like someone signing for a parcel.');
      await p('Okay. …Okay.', { face: 'tired', cam: 'over' });
      await a('I’m sorry, love.', { face: 'soft', cam: 'close' });
      g.frameTalk(me, P, 'close');
      me.setFace('sad');
      await g.think('Three strokes, as loud as anything, and I stood there and let it be none.');
    }
  }
  async asked(a, p, e) {
    const g = this.g,
      f = this.f,
      me = g.me,
      A = g.cast.Anselm,
      P = g.cast.Pell,
      used = {};
    let n = f.a > 0 ? 1 : 0;
    g.snd.setMood('tense');
    await a('It’s written down.', { cam: 'close', face: 'stern' });
    await p('I’ve read what’s written down.', { cam: 'close', face: 'stern' });
    g.frameTalk(A, P, 'two');
    await g.wait(1.4);
    while (!f.truth) {
      const L = [
        { id: 'bell', t: '“Three strokes. I heard them too.”', if: f.bell === 'left' && !used.bell },
        { id: 'hum', t: 'Hum him the tune he lost', if: f.song === 'taken' && !used.hum },
        { id: 'verse', t: '“Sing her the third verse.”', if: f.song === 'left' && !used.verse },
        { id: 'paint', t: '“Marit painted three bells over Car 2.”', if: !!f.seen.bells && !used.paint },
        { id: 'letter', t: 'Hold out the letter', if: f.letter && !used.letter },
        {
          id: 'pell',
          t: '“Pell, what did he tell you about the bells?”',
          if: f.ticket === 'left' && !used.pell,
        },
        {
          id: 'line',
          t: '“There’s a line inked out in the log.”',
          if: !!f.seen.log && !used.line && !f.pressed,
        },
      ]
        .filter((o) => o.if !== false)
        .slice(0, 3);
      L.push({ id: 'stop', t: 'Leave him be. The car’s ready.' });
      const c = await g.choose(
        L.length > 1 ? 'He’s close to it. What might reach him?' : 'You have nothing else to give him.',
        L,
        false,
      );
      used[c] = 1;
      me.look = A;
      A.look = me;
      if (c === 'stop') {
        f.truth = 'silent';
        break;
      }
      if (c === 'bell') {
        n++;
        await e('Three strokes. I heard them too.', { to: A, cam: 'over', face: 'soft' });
        await a('Nobody could have heard them. The wind was…', { to: me, cam: 'close', face: 'shock' });
        await g.wait(0.9);
      }
      if (c === 'hum') {
        n += 2;
        f.hummed = true;
        me.setFace('soft');
        g.frameTalk(me, A, 'close');
        if (!g.fast) g.snd.phrase(11, 0, 0.2);
        await g.wait(4.4);
        g.frameTalk(A, me, 'close');
        A.setFace('shock');
        await g.wait(2.2);
        A.setFace('sad');
        await a('That’s Marit’s. That’s hers. I’ve been looking for it all night.', {
          to: me,
          cam: 'close',
          face: 'sad',
          gest: 'chest',
        });
        g.snd.setMelody(1);
      }
      if (c === 'verse') {
        n++;
        await e('Sing her the third verse.', { to: A, cam: 'close', face: 'soft' });
        await a('How do you…', { to: me, cam: 'close', face: 'shock' });
        await a('I can’t sing that one and look at anybody.', {
          to: me,
          cam: 'close',
          face: 'sad',
          gest: 'down',
        });
      }
      if (c === 'paint') {
        n++;
        await e('Marit painted three bells over Car 2.', {
          to: A,
          cam: 'over',
          face: 'neutral',
          gest: 'point',
        });
        await a('She never said a word to me about it. She painted them, and left me to walk past.', {
          to: P,
          cam: 'close',
          face: 'sad',
        });
      }
      if (c === 'letter') {
        n += 2;
        await e('You got as far as the stamp.', { to: A, cam: 'over', face: 'soft', gest: 'one' });
        P.look = me;
        await p('“For Jonah’s girl.” …That’s me again.', { cam: 'close', face: 'worry' });
      }
      if (c === 'pell') {
        n++;
        await e('Pell. What did he tell you about the bells?', { to: P, cam: 'over', face: 'soft' });
        P.look = A;
        A.look = P;
        await p('One’s stop. Two’s go. And three means somebody’s holding on for you.', {
          cam: 'close',
          face: 'warm',
        });
        A.setFace('sad');
        g.frameTalk(A, P, 'close');
        await g.wait(1.6);
      }
      if (c === 'line') {
        n++;
        await e('There’s a line inked out in the log. Right after he fell.', {
          to: A,
          cam: 'over',
          face: 'neutral',
        });
        await a('I pressed so hard it went through to February.', { to: me, cam: 'close', face: 'sad' });
      }
      if (n >= 2) {
        A.look = P;
        g.snd.setMood('still');
        await g.wait(0.7);
        await a('He rang three.', { cam: 'close', face: 'sad' });
        await g.wait(0.8);
        await a(
          'The wind was up, and I counted two, because two was what I wanted to hear. I answered him, and I let her run.',
          { cam: 'over', face: 'sad' },
        );
        await a(
          'Then I picked up my pen and wrote that he never rang at all. That’s the part I can’t put down.',
          { cam: 'close', face: 'sad', gest: 'down' },
        );
        await a('The first was a mistake.', { cam: 'close', face: 'tired' });
        await g.wait(0.8);
        await p('…He rang the bell.', { cam: 'close', face: 'sad' });
        await a('Loud and clear. I’m the one who wasn’t.', { cam: 'over', face: 'sad' });
        if (f.cat)
          await p('He rang it for the cat, you know. He’d never have forgotten.', {
            cam: 'close',
            face: 'warm',
          });
        f.truth = 'confessed';
      } else if (n < 2) await g.think('Something moved behind his face. Not enough.');
    }
    if (f.truth === 'silent') {
      A.look = null;
      await a('It’s written down.', { cam: 'over', face: 'tired' });
      await g.think('He says it again, more quietly, and goes to see to the stove.');
      await p('That’s all right. I only wanted to ask.', { to: me, cam: 'close', face: 'sad' });
      await p('It’s a nice mural.', { to: me, cam: 'close', face: 'tired' });
    }
  }

  // ---------------------------------------------------------------- 6. the last car
  async ch6() {
    const g = this.g,
      f = this.f,
      me = g.me,
      A = g.cast.Anselm,
      P = g.cast.Pell,
      open = ['confessed', 'told', 'letter'].includes(f.truth);
    g.mode = 'scene';
    g.busy = true;
    g.put(me, -8.85, 2.95, -PI / 2 - 0.1);
    g.snd.setMood('cold');
    g.talk(A, me);
    g.conv.side = 0;
    P.look = me;
    g.cut({ p: [-7.75, 1.95, -0.6], l: [-10.4, 1.3, 3.1], fov: 46, dof: 0.3, drift: [-0.05, 0, 0.03] });
    g.fade(0, 1);
    await g.ui.card('23.50', 'The last car', 1.9);
    await g.say('Edda', 'There’s no automatic at this end. Somebody has to stay and work the winch.', {
      cam: 'over',
      face: 'neutral',
      gest: 'open',
    });
    await g.say('Pell', 'Stay? Till when?', { to: me, cam: 'close', face: 'worry' });
    await g.say('Edda', 'Half past seven. There’s a helicopter.', { to: P, cam: 'close', face: 'wry' });
    await g.say(
      'Anselm',
      {
        confessed: 'I let one car go too soon. I’d like to see this one all the way down.',
        told: 'Let me. I’m told I owe this line a careful pair of hands.',
        letter: 'Let me. I’ve twenty-one pages to read, and nobody to bother me.',
        hidden: 'I know the winch, and she knows me. Go home, the pair of you.',
        silent: 'I know the winch, and she knows me. Go home, the pair of you.',
      }[f.truth],
      { cam: 'close', face: open ? 'soft' : 'tired', gest: 'chest' },
    );
    const c = await g.choose(
      'Whoever sends the last car down isn’t on it.',
      [
        { id: 'anselm', t: 'It’s your winch, Anselm.', s: 'You ride down with Pell. He stays the night.' },
        { id: 'edda', t: 'No. I’ll send you both down.', s: 'You stay the night. They ride down together.' },
      ],
      'two',
    );
    f.last = c;
    g.save('lcd.save', f);
    if (c === 'anselm') {
      await g.say('Edda', 'It’s your winch, Anselm.', { to: A, cam: 'over', face: 'soft' });
      await g.say('Anselm', open ? 'It’s the line’s. But I’ll mind it for you.' : 'It always was.', {
        cam: 'close',
        face: 'warm',
      });
      await g.say('Anselm', 'One to stop, two to run. Listen for me.', { cam: 'over', gest: 'one' });
    } else {
      await g.say('Edda', 'No. I’ll send you both down.', { to: A, cam: 'close', face: 'soft' });
      await g.say('Anselm', 'I’ve not been below the second tower in nine years.', {
        cam: 'close',
        face: 'worry',
      });
      await g.say('Pell', open ? 'I’ll show you where the bus goes from.' : 'It’s only down.', {
        to: A,
        cam: 'close',
        face: open ? 'warm' : 'wry',
      });
    }
    g.fade(1, 0.6).then(() => 0);
    await g.wait(0.7);
    this.after = c;
    g.spots = this.spots();
    const go = c === 'anselm';
    if (go) {
      g.put(A, -15.05, -6.95, -1.2, 'idle');
      g.put(P, 0.84, -1.05, 0);
      P.seatIn = { x: 0.84, y: 0.13, z: -1.05, ry: -PI / 2 };
      P.pose = 'sit';
      P.seat = 0.41;
      this.start(-9.2, 2.6, -PI / 2);
      g.ui.goal('Board the last car', 'Pell’s already inside');
    } else {
      for (const [q, x, z, ry] of [
        [A, -0.84, 0.55, PI / 2],
        [P, 0.84, -1.05, -PI / 2],
      ]) {
        g.put(q, 0, 0, 0);
        q.seatIn = { x, y: 0.13, z, ry };
        q.pose = 'sit';
        q.seat = 0.41;
      }
      this.start(-13.6, -5.9, PI);
      g.ui.goal('Send the last car down', 'The lever on the winch-room desk');
    }
    g.fade(0, 0.8);
  }
  shots() {
    const g = this.g;
    return {
      a: (q) => g.cut({ car: true, p: [0.46, 1.36, -0.98], at: q, dy: -0.06, ox: 0.05, fov: 35, dof: 1 }),
      b: (q) => g.cut({ car: true, p: [-0.46, 1.34, 0.52], at: q, dy: -0.06, ox: -0.05, fov: 35, dof: 1 }),
      both: () => g.cut({ car: true, p: [0.0, 1.62, 1.48], l: [0, 1.18, -1.4], fov: 62, dof: 0.15 }),
      out: (p, l, o) => g.cut({ p, l, fov: 40, dof: 0, ...o }),
    };
  }
  async lightsOut(gap = 1.0) {
    const g = this.g,
      on = g.light.uOn.value;
    for (const i of [5, 2, 3]) {
      g.snd.lampOff();
      await g.tween(0.5, (k) => (on[i] = 1 - k));
      await g.wait(gap);
    }
  }
  boardCar() {
    const g = this.g,
      f = this.f,
      me = g.me,
      P = g.cast.Pell,
      S = this.shots(),
      p = (t, o = {}) => {
        S.b(P);
        return g.say('Pell', t, { cam: false, ...o });
      },
      e = (t, o = {}) => {
        S.a(me);
        return g.say('Edda', t, { cam: false, ...o });
      };
    return g.scene(
      async () => {
        await g.fade(1, 0.5);
        g.ride = true;
        P.visible = true;
        P.seatIn = { x: 0.84, y: 0.13, z: -1.05, ry: -PI / 2 };
        P.pose = 'sit';
        P.seat = 0.41;
        me.seatIn = { x: -0.84, y: 0.13, z: 0.55, ry: PI / 2 };
        me.pose = 'sit';
        me.seat = 0.41;
        me.snap = P.snap = true;
        me.look = P;
        P.look = me;
        S.both();
        g.snd.setMood('ride');
        g.snd.bell(2, 0.3);
        await g.fade(0, 0.8);
        await g.wait(1.2);
        g.snd.clunk(0.7);
        if (!g.fast) g.snd.winchRun(1);
        g.carTo(250, 128, false);
        await g.wait(3.4);
        S.out([-28, 9, 16], [-12, -1, 14], { drift: [0.2, -0.35, 0.5], fov: 44 });
        await g.wait(4.2);
        if (f.truth === 'confessed') {
          await p('Will he be all right up there?', { face: 'soft' });
          await e('He’s got a stove, a mural and a marmot.', { face: 'wry' });
          await p('I thought I’d want to shout at him.', { face: 'think' });
          await p('I still might. I’ve got his number now.', { face: 'warm' });
        }
        if (f.truth === 'told' || f.truth === 'letter') {
          await p(
            f.truth === 'told'
              ? 'You knew before he did. How does that work?'
              : 'You knew what was in it. I saw your face.',
            { face: 'think' },
          );
          await e('I’ve got good hearing.', { face: 'wry', gest: 'neck' });
          await p('Did he sound frightened? My dad?', { face: 'worry' });
          S.a(me);
          const c = await g.choose(
            '',
            [
              { id: 'job', t: 'He sounded like a man doing his job.' },
              { id: 'yes', t: 'Yes. And he kept ringing.' },
            ],
            false,
          );
          f.scared = c;
          await p(c === 'job' ? 'That’s him. That’s exactly him.' : '…Thank you for not making it nicer.', {
            face: c === 'job' ? 'warm' : 'sad',
          });
        }
        if (f.truth === 'hidden') {
          await p('Thanks for getting us down.', { face: 'tired' });
          await p('At least it’s an answer.', { face: 'sad', gest: 'down' });
          S.a(me);
          me.setFace('sad');
          const c = await g.choose(
            'Eleven minutes to the valley.',
            [
              { id: 'late', t: '“He rang. Three times.”', s: 'You should have said it up there.' },
              { id: 'hidden', t: 'Let her have it', s: 'An answer is an answer.' },
            ],
            false,
          );
          if (c === 'late') {
            f.truth = 'late';
            await e('He rang. Three times. I should have said it up there, in front of him.', {
              face: 'sad',
            });
            S.b(P);
            P.setFace('shock');
            await g.wait(2.2);
            await g.think('She doesn’t speak until the second tower.');
            await p('Say it again.', { face: 'sad' });
            await e('He rang three times.', { face: 'soft' });
            await p('Again.', { face: 'sad' });
          } else {
            await g.think('It weighs nothing at all. That’s how I know I’ll have it for good.');
          }
        }
        if (f.truth === 'silent') {
          await p('He wanted to say it. Did you see? He nearly did.', { face: 'think' });
          await e('I saw.', { face: 'sad' });
          await p('That’s more than the report gave me.', { face: 'tired' });
        }
        S.both();
        me.look = P.look = g.V(-12.7, 6, -4);
        await g.wait(1.4);
        this.clock(0, 0);
        await g.think('Midnight.', { auto: true });
        S.out([-19, -20, 78], [-7, 1.5, 2], { fov: 24, drift: [0, 0.1, 0] });
        await g.wait(1.5);
        await this.lightsOut(1.1);
        await g.wait(1.2);
        const good = ['confessed', 'told', 'letter', 'late'].includes(f.truth);
        S.both();
        if (!g.fast) g.snd.bell(good ? 3 : 2, 0.16, 587, 1.3);
        await g.wait(good ? 4 : 2.8);
        if (good && f.ticket === 'left') {
          await p('Three.', { face: 'warm' });
          await p('That’s somebody holding on for you.', { face: 'warm' });
        } else if (good) {
          await p('Three. What’s three?', { face: 'think' });
          await e('It means somebody’s holding on for you.', { face: 'soft' });
          await p('…I like that.', { face: 'warm' });
        } else {
          await p('Two.', { face: 'tired' });
          await e('Two’s run.', { face: 'sad' });
        }
        await this.finish();
      },
      { stay: true },
    );
  }
  pullLever() {
    const g = this.g,
      f = this.f,
      me = g.me,
      W = g.world,
      A = g.cast.Anselm,
      P = g.cast.Pell,
      S = this.shots(),
      good = ['confessed', 'told', 'letter'].includes(f.truth);
    return g.scene(
      async () => {
        g.put(me, -15.02, -6.92, -1.15);
        g.cut({ p: [-13.75, 1.62, -7.9], l: [-15.3, 1.25, -6.85], fov: 42, dof: 0.7 });
        if (!g.fast) g.snd.bell(2, 0.2);
        await g.wait(2.4);
        await g.think('Two strokes from the platform. Two’s run.', { auto: true });
        g.snd.clunk(0.8);
        await g.tween(1, (k) => {
          W.props.lever.rotation.x = -0.62 * k;
        });
        if (!g.fast) g.snd.winchRun(1);
        g.tween(3, (k) => (g.spin = 2.2 * k));
        g.snd.setMood('ride');
        await g.wait(1.4);
        g.cut({ p: [-14.9, 1.35, -6.35], l: [-13.1, 1.75, -9.4], fov: 52, dof: 0.2 });
        await g.wait(2);
        g.carTo(250, 120, false);
        A.look = P;
        P.look = A;
        S.out([-7.9, 1.7, 1.2], [-12.7, 1.6, 6], { fov: 48, drift: [0, 0, 0.05] });
        await g.wait(5.4);
        g.lightAt = W.car.position;
        const real = g.ride;
        g.ride = true;
        me._v = true;
        if (good) {
          S.b(P);
          await g.say('Pell', 'What was she like? Your wife.', { cam: false, face: 'soft' });
          S.a(A);
          await g.say(
            'Anselm',
            f.song === 'taken' && !f.hummed
              ? 'She sang. I couldn’t tell you what.'
              : 'She sang. Badly, and all the time.',
            { cam: false, face: 'warm' },
          );
          S.both();
          await g.say('Anselm', 'What was he like?', { cam: false });
          S.b(P);
          await g.say('Pell', 'Loud.', { cam: false, face: 'smile' });
        } else {
          S.both();
          await g.wait(3);
          S.b(P);
          P.look = null;
          P.setFace('tired');
          await g.wait(2);
          S.a(A);
          A.look = null;
          A.setFace('sad');
          await g.think('Eighteen minutes. Neither of them says a word.', { auto: true });
        }
        g.ride = real;
        g.lightAt = null;
        g.spin = 0;
        g.put(me, 4.95, 0.35, 1.35, 'sit');
        me.pose = 'idle';
        me.pos.set(4.6, 0, -0.25);
        me.root.rotation.y = 1.45;
        g.cutLight = true;
        this.clock(0, 0);
        g.cut({ p: [2.3, 1.75, 2.9], l: [4.6, 1.35, -0.2], fov: 44, dof: 0.5, drift: [0.03, 0, -0.02] });
        await g.think('Midnight.', { auto: true });
        await this.lightsOut(0.9);
        await g.wait(0.8);
        await g.think('And then there’s only the stove.', { auto: true });
        if (!g.fast) g.snd.bell(good ? 3 : 1, 0.12, 587, 1.35);
        await g.wait(good ? 4.2 : 2.4);
        if (good) {
          me.setFace('warm');
          g.cut({ p: [3.55, 1.62, 0.75], at: me, dy: -0.04, fov: 34, dof: 1 });
          await g.think('Three strokes, from a long way down.');
          await g.think('Somebody’s holding on for me.');
        } else {
          me.setFace('sad');
          g.cut({ p: [3.55, 1.62, 0.75], at: me, dy: -0.04, fov: 34, dof: 1 });
          await g.think('One stroke. Stopped. They’re down.');
        }
        await g.say(
          'Ruza',
          good
            ? 'They’re in. He’s carrying her bag, and she’s letting him.'
            : 'They’re in. She said thank you, and got on the bus.',
          { cam: false },
        );
        await g.say('Ruza', 'You all right up there?', { cam: false });
        await g.say('Edda', good ? 'It’s very quiet. It’s nice.' : 'It’s very quiet.', {
          cam: false,
          face: good ? 'warm' : 'tired',
        });
        await this.finish();
      },
      { stay: true },
    );
  }
  async finish() {
    const g = this.g,
      f = this.f,
      S = this.shots(),
      L = [];
    await g.fade(1, 1.2);
    g.ride = false;
    g.lightAt = null;
    g.cast.Edda.visible = f.last !== 'edda' ? true : false;
    S.out([-46, 9, 66], [-4, -1, 6], { fov: 40, drift: [0.18, 0.25, 0.1] });
    g.snd.setMood('title');
    g.fade(0, 2.2);
    await g.wait(2.4);
    L.push(
      f.song === 'left'
        ? 'Anselm still hums it. He still skips the third verse.'
        : f.hummed
          ? 'Anselm learned the song a second time, at seventy-one, from a stranger. He still skips the third verse.'
          : 'Some mornings Anselm taps four notes on the table and waits for the fifth.',
    );
    if (f.ticket === 'taken')
      L.push('Pell found the ticket in a coat, years later, and used it as a bookmark.');
    else if (f.ticket === 'left')
      L.push('Pell keeps the ticket by the bed. Some nights he’s as clear as anything.');
    L.push(
      {
        confessed: 'In January they stood on the platform together. She rang the bell. He counted.',
        told: 'He asks Pell to tell him about that night, sometimes. She does. Each time, he says he’s sorry.',
        letter: 'Pell posted one page to the inquiry. She kept the other twenty.',
        hidden: 'I still have it. Three strokes. It doesn’t get any quieter.',
        silent: 'The report still says what it says.',
        late: 'Pell wrote to the inquiry. Under “witness”, she put my name.',
      }[f.truth],
    );
    L.push(
      f.last === 'edda'
        ? 'I turned the marmot to face the window. Then I listened to the whole station go quiet. Forty-two.'
        : 'Behind us the mountain went back to being a mountain. Forty-two.',
    );
    await g.ui.epilogue(L);
    f.done = 1;
    f.ch = 0;
    g.save('lcd.save', f);
    g.ended = true;
    if (g.fast) return;
    g.ui.sheet('end');
  }

  // ---------------------------------------------------------------- signs you can use
  spots() {
    const g = this.g,
      f = this.f,
      ch = f.ch || 1,
      n = (t) => () => g.note(t),
      L = (k, name, pos, a, b, o = {}) => ({
        id: k,
        name,
        pos,
        acts: [
          {
            k: 'Look',
            f: () => {
              const i = this.see(k);
              g.note(b && i % 2 === 0 ? b : a);
            },
          },
        ],
        ...o,
      });
    const late = ch >= 6,
      out = [];
    // hall
    out.push(
      L(
        'notice',
        'Notice',
        [-6.9, 1.75, 1.98],
        '“Reason: cost of repairs to the service brake.” So they knew about the brake.',
      ),
      L('board', 'Departures', [-6.9, 1.8, 2.72], 'Every car crossed out but one.'),
      L(
        'chart',
        'Bell signals',
        [-6.9, 1.8, 3.42],
        'One, stop. Two, run. Three: hold, person on the line. The winch doesn’t move until the hold’s been answered.',
      ),
      L(
        'map',
        'Line map',
        [-6.9, 1.85, -2.72],
        'Four towers. The long drop between two and three is called the Throat. Nobody named that for fun.',
      ),
      L('clock', 'Station clock', [-6.9, 2.75, 0], 'It’s right. Somebody still winds it.', null, { r: 2.4 }),
      L(
        'spring',
        'Mural',
        [-3.9, 1.75, -4.4],
        'The whole line in four seasons. She’s signed it on the sun: M. Rook.',
        'You can see where she changed her mind about the river.',
        { r: 1.6 },
      ),
      {
        id: 'bells',
        name: 'Mural, winter',
        pos: [0.24, 2.0, -4.4],
        r: 1.55,
        acts: [
          {
            k: 'Look',
            f: () => {
              this.see('bells');
              g.note(
                'Winter. Car 2, with three little bells painted over it. She left out everything else that didn’t matter.',
              );
            },
          },
        ],
      },
      {
        id: 'child',
        name: 'Unpainted corner',
        pos: [1.24, 1.3, -4.4],
        r: 1.5,
        when: () => ch < 5,
        acts: [
          {
            k: 'Look',
            f: () => {
              this.see('child');
              g.note('Bare plaster, and a child in pencil, holding up a ticket. She never got her colours.');
            },
          },
        ],
      },
      L(
        'marmot',
        'Director',
        [2.42, 1.35, -4.0],
        'A stuffed marmot in a keeper’s cap. The brass plate says “Director”.',
        'He outranks me.',
      ),
      L(
        'lost',
        'Lost property',
        [-6.35, 1.15, -4.0],
        'One umbrella. One bobble hat. Gloves that don’t match. Forty years of people going home lighter.',
      ),
      L(
        'book',
        'Guest book',
        [4.65, 1.14, -2.1],
        '“Honeymoon! Back in 50 years.” And underneath, in shakier ink: “We came back.”',
      ),
      L(
        'cake',
        'Cake',
        [4.13, 1.16, -2.1],
        'One slice left from the farewell party. Nobody wants to be the one.',
        'It’s watching me.',
      ),
      L(
        'radio',
        'Radio set',
        [5.23, 1.25, -2.1],
        'The line to Lowmere. Ruza’s on the other end with her feet on a heater.',
      ),
      L(
        'poster',
        'Poster',
        [6.9, 1.95, -1.05],
        '“By cable, since 1961.” They’ve got the shape of the mountain wrong. It’s better wrong.',
      ),
      L(
        'pair',
        'Painting',
        [6.9, 1.85, 3.1],
        'The two of them, young. She’s painted herself laughing, and him worried.',
      ),
      L('coat', 'Coat', [6.8, 1.5, 1.93], 'Long out of fashion, and too small to be his. He’s brushed it.'),
      L('case', 'Suitcase', [3.35, 0.5, 2.62], 'Packed for leaving: one tin of paintbrushes. That’s all.'),
      L(
        'window',
        'Window',
        [1.0, 1.7, 4.4],
        'The lights down there are Lowmere, deciding to stay up.',
        null,
        { r: 1.5 },
      ),
      {
        id: 'keys',
        name: 'Key board',
        pos: [6.9, 1.62, -3.35],
        r: 1.6,
        main: f.brake && !f.key,
        acts: () => [{ k: f.brake && !f.key ? 'Look closer' : 'Look', f: () => this.board() }],
      },
    );
    if (ch < 5) {
      out.push(
        {
          id: 'anselm',
          name: 'Anselm',
          pos: [5.05, 1.35, -0.35],
          r: 1.9,
          main: true,
          hum: false,
          acts: [{ k: 'Talk', f: () => (f.met.a ? this.askAnselm() : this.meetAnselm()) }],
        },
        {
          id: 'pell',
          name: () => 0,
          pos: [-0.75, 1.05, 1.4],
          r: 1.9,
          main: true,
          acts: [{ k: 'Talk', f: () => this.talkPell() }],
        },
      );
      out[out.length - 1].name = f.met.p || f.met.p2 ? 'Pell' : 'Visitor';
      out.push({
        id: 'mug',
        name: 'Red mug',
        pos: [4.42, 0.86, 1.62],
        r: 1.5,
        main: true,
        hum: !f.song && !!f.met.a,
        acts: () =>
          !f.song && f.met.a
            ? [
                { k: 'Listen', f: () => this.mug() },
                { k: 'Look', f: n('Red glaze, one chip. Someone’s mended the handle twice.') },
              ]
            : [
                {
                  k: 'Look',
                  f: n(
                    f.song === 'taken'
                      ? 'Just a mug now.'
                      : f.song
                        ? 'It’s still singing, a little.'
                        : 'Red glaze, one chip. Someone’s mended the handle twice.',
                  ),
                },
              ],
      });
    }
    if (ch === 5)
      out.push({
        id: 'pair5',
        name: 'Pell and Anselm',
        pos: [1.5, 1.45, -2.9],
        r: 2.3,
        main: true,
        acts: [{ k: 'Join them', f: () => this.mural() }],
      });
    // platform
    out.push(
      L(
        'car1',
        'Car 1',
        [-11.45, 1.4, 2.0],
        'Sixty-one winters, and the paint’s only gone where hands go.',
        null,
        { r: 1.7, when: () => !late },
      ),
      L('post', 'Station bell', [-10.35, 1.65, 0.85], 'One to stop. Two to run. Three to hold.', null, {
        r: 1.5,
      }),
      L('salt', 'Grit bin', [-7.75, 0.9, 3.75], 'Salt and grit. Someone’s written “Not soup” on the lid.'),
      L(
        'drop',
        'The edge',
        [-8.7, 1.05, 4.95],
        'Eighteen minutes down. Two thousand metres. It always looks nearer than that.',
        null,
        { r: 1.4 },
      ),
      L(
        'sign',
        'Station sign',
        [-12.1, 3.2, -4.9],
        'Ostrel, top station. Two thousand six hundred and eighty metres. They repaint it every year. They used to.',
        null,
        { r: 2.6 },
      ),
    );
    if (ch < 3)
      out.push({
        id: 'shed',
        name: 'Car shed',
        pos: [-9.15, 1.35, -5.0],
        r: 1.8,
        main: !!f.key,
        acts: () => [
          f.key ? { k: 'Unlock', f: () => this.shedDoor() } : { k: 'Try the door', f: () => this.shedDoor() },
        ],
      });
    // winch room
    out.push(
      L(
        'gauge',
        'Gauges',
        [-15.68, 1.25, -7.55],
        'The brake gauge says two thirds. The brake gauge is lying.',
      ),
      {
        id: 'log',
        name: 'Station log',
        pos: [-15.83, 1.05, -6.85],
        r: 1.5,
        acts: [
          {
            k: 'Read',
            f: () => {
              this.see('log');
              g.note(
                '“14 January. Car 2 held at Throat 21.10. Released 21.31.” Then a line inked right out. “Attendant J. Adair lost from roof. No signal given.”',
              );
            },
          },
        ],
        when: () => this.after !== 'edda',
      },
      L(
        'tools',
        'Tool cabinet',
        [-11.65, 1.3, -6.65],
        'Every spanner’s outline is painted on the doors, so you’d know if one was missing. None are.',
      ),
      L(
        'stool',
        'Stool',
        [-15.1, 0.75, -6.55],
        'Worn to one shape. Forty years of the same man sitting down.',
        null,
        { r: 1.2, when: () => this.after !== 'edda' },
      ),
    );
    out.push({
      id: 'wheel',
      name: 'Winch wheel',
      pos: [-12.2, 1.75, -9.2],
      r: 1.9,
      main: true,
      hum: ch === 2 && !f.brake,
      acts: () =>
        ch === 2 && !f.brake
          ? [{ k: 'Listen', f: () => this.wheel() }]
          : f.shoe && ch === 3
            ? [{ k: 'Fit the new shoe', f: () => this.fit() }]
            : [
                {
                  k: 'Look',
                  f: n(
                    ch < 2
                      ? 'Two and a half tonnes of wheel, and it idles like a cat. Tea first.'
                      : ch >= 5
                        ? 'She’ll hold now.'
                        : 'It won’t take another car. Not on that shoe.',
                  ),
                },
              ],
    });
    // shed
    if (ch === 3)
      out.push(
        {
          id: 'shoe',
          name: 'Brake shoe',
          pos: [-10.3, 1.02, -7.4],
          r: 1.6,
          main: true,
          when: () => !f.shoe,
          acts: [{ k: 'Take it', f: () => this.shoe() }],
        },
        {
          id: 'bell',
          name: 'Bell of Car 2',
          pos: [-7.62, 1.9, -7.62],
          r: 1.7,
          main: true,
          hum: !f.bell,
          acts: () =>
            f.bell
              ? [
                  {
                    k: 'Look',
                    f: n(
                      f.bell === 'taken'
                        ? 'Quiet. It’s only brass.'
                        : 'Three strokes, over and over, very small.',
                    ),
                  },
                ]
              : [{ k: 'Listen', f: () => this.bell() }],
        },
        {
          id: 'candle',
          name: f.letter ? 'Candle' : 'Candle and letter',
          pos: [-8.4, 0.78, -10.4],
          r: 1.6,
          acts: () => [
            {
              k: 'Look',
              f: () => {
                this.see('candle');
                g.note('Lit today. The wax underneath is years deep. He comes in here.');
              },
            },
            ...(f.letter ? [] : [{ k: 'Read the envelope', f: () => this.letter() }]),
          ],
        },
        L(
          'car2',
          'Car 2',
          [-7.0, 1.5, -9.25],
          'He’s kept the sheet on and the brass polished. Both at once.',
          null,
          { r: 1.9 },
        ),
        L(
          'skis',
          'Crate',
          [-3.3, 0.8, -10.3],
          'Spare insulators, packed in newspaper. The headline’s about him. “Attendant lost on Ostrel line.”',
        ),
      );
    // deck
    out.push(
      L(
        'scope',
        'Telescope',
        [0.9, 1.4, 7.6],
        'A bakery with its lights on. A bus going round with nobody on it.',
        'If you swing it right up, there’s the moon, and it’s enormous, and it’s free.',
      ),
      L('seat', 'Bench', [-3.4, 0.6, 7.7], 'Cold enough to hear your own teeth.'),
      L('rail', 'Rail', [4.6, 1.1, 8.3], 'There’s nothing under these boards for quite a long way.'),
    );
    if (this.after === 'anselm')
      out.push({
        id: 'board6',
        name: 'The last car',
        pos: [-11.35, 1.35, 3.22],
        r: 1.9,
        main: true,
        acts: [{ k: 'Get in', f: () => this.boardCar() }],
      });
    if (this.after === 'edda')
      out.push({
        id: 'lever',
        name: 'Winch lever',
        pos: [-15.72, 1.25, -6.72],
        r: 1.8,
        main: true,
        acts: [{ k: 'Send the car', f: () => this.pullLever() }],
      });
    return out;
  }
}
