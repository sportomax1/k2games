// Quiet moments. When nothing needs you, somebody asks for a hand: a question about tonight's real
// numbers, towels to fold, a tray to balance. When the building empties or erupts, each job has its
// own answer to that. Take it or leave it: it costs nothing to ignore.
import { abbr } from './data.js';
import { pickOne, shuffle } from './shift.js';

const last = p => p.name.split(' ').pop();
// Three different whole numbers around the right one, in order, and where the answer sits.
const near = (n, step = 1) => {
  const at = Math.min(Math.floor(Math.random() * 3), Math.floor(n / step)),
    L = [0, 1, 2].map(i => n + (i - at) * step);
  return { opts: L.map(String), ans: at };
};
// Questions with answers taken from the game as it stands.
const ASK = {
  leader: s => {
    const t = Math.random() < 0.5 ? 0 : 1,
      L = shuffle([0, 1, 2, 3, 4].map(i => t * 5 + i)).slice(0, 3),
      pts = L.map(i => s.sim.st(s.S.pl[i]).pts),
      top = Math.max(...pts);
    if (pts.filter(v => v === top).length > 1) return null;
    return {
      title: `The booth asks: who has the most points for ${abbr(s.m.clubs[t])}?`,
      card: [['On the floor', 'Of these three']],
      opts: L.map(i => `#${s.sim.info(s.S.pl[i]).number} ${last(s.sim.info(s.S.pl[i]))}`),
      ans: pts.indexOf(top),
      yes: `Right: ${top} points`,
    };
  },
  gap: s => {
    const [a, b] = s.S.score;
    if (a === b) return null;
    return {
      title: 'Radio wants the lead. How many points?',
      card: [
        [abbr(s.m.clubs[0]), String(a)],
        [abbr(s.m.clubs[1]), String(b)],
      ],
      ...near(Math.abs(a - b)),
      yes: 'On the air, word for word',
    };
  },
  fouls: s => {
    const t = Math.random() < 0.5 ? 0 : 1;
    return {
      title: `The referee asks: team fouls on ${abbr(s.m.clubs[t])}?`,
      card: [['This period', 'Check the scoreboard']],
      ...near(s.S.tf[t]),
      yes: 'The referee nods',
    };
  },
  boards: s => {
    const sum = t => [0, 1, 2, 3, 4].reduce((n, i) => n + (s.sim.st(s.S.pl[t * 5 + i]).reb || 0), 0),
      a = sum(0),
      b = sum(1);
    return {
      title: 'TV graphic: who has more rebounds on the floor?',
      card: [['Counting', 'The ten players out there now']],
      opts: [abbr(s.m.clubs[0]), abbr(s.m.clubs[1]), 'Level'],
      ans: a > b ? 0 : b > a ? 1 : 2,
      yes: `${a} to ${b}. Graphic is up`,
    };
  },
};
const quiz = k => ({ label: 'Answer the call', make: s => (q => q && { k: 'pick', t: 9, ...q })(ASK[k](s)) });
const tap = (label, title, verb, yes, x) => ({ label, make: () => ({ k: 'mash', title, label: verb, n: 11, yes, ...x }) });
const seq = (label, title, moves, yes, x) => ({ label, make: () => ({ k: 'seq', title, moves, n: 4, yes, ...x }) });
const beat = (label, title, verb, yes, x) => ({ label, make: () => ({ k: 'time', title, label: verb, n: 2, yes, ...x }) });
const hold = (label, title, yes, x) => ({ label, make: () => ({ k: 'steer', title, hold: 2.2, yes, ...x }) });
const fill = (label, title, verb, yes, x) => ({ label, make: () => ({ k: 'fill', title, label: verb, n: 3, yes, ...x }) });
const aim = (label, title, icon, yes, x) => ({ label, make: () => ({ k: 'aim', title, icon, yes, ...x }) });
const sort = (label, title, moves, items, yes, x) => ({ label, make: () => ({ k: 'sort', title, moves, items, n: 6, yes, ...x }) });
const ask = (label, title, card, opts, ans, yes, x) => ({ label, make: () => ({ k: 'pick', t: 9, title, card: [card], opts, ans, yes, ...x }) });
// Something for the hands in every job while it is quiet.
const POOL = {
  stats: [
    quiz('leader'),
    quiz('gap'),
    quiz('boards'),
    quiz('fouls'),
    tap('Print the sheet', 'Paper jam. Clear it', 'Pull', 'Printer is running again'),
  ],
  clock: [
    quiz('fouls'),
    quiz('gap'),
    beat('Check the horn', 'Sound check: press in the middle', 'Horn', 'Horn is ready'),
    seq('Test the backup', 'Run the backup console', ['Start', 'Stop', '24', '14'], 'Backup is good to go', { n: 3 }),
  ],
  jumbotron: [
    seq('Build a graphic', 'Lay out the next player card', ['Photo', 'Name', 'Stats', 'Logo'], 'Card saved for later', { cheer: 0.3 }),
    {
      label: 'Crowd trivia',
      make: s =>
        (q => q && { k: 'pick', t: 9, ...q, title: q.title.replace(/^[^:]*asks: |^TV graphic: /, 'Fan trivia: '), cheer: 0.6 })(
          ASK[pickOne(['leader', 'boards'])](s),
        ),
    },
    beat('Sponsor spin', 'Stop the prize wheel on the star', 'Stop', 'A whole section wins a drink', { cheer: 0.8 }),
    tap('Fix the screen', 'A panel is flickering. Reset it', 'Reset', 'Picture is clean', { cheer: 0.2 }),
  ],
  assistant: [
    tap('Fold towels', 'Fold a fresh stack of towels', 'Fold', 'Towels are stacked'),
    fill('Fill the bottles', 'Fill each bottle to the line', 'Hold the tap', 'Bottles are full'),
    seq('Stretch a hamstring', 'Talk them through the stretch', ['Reach', 'Hold', 'Switch', 'Shake'], 'Loose and ready'),
    hold('Carry the ice', 'Full bucket. Keep it level', 'Not a drop spilled'),
  ],
  broadcaster: [
    seq('Build the graphic', 'Lower third for the next break', ['Name', 'Photo', 'Stats', 'Logo'], 'Graphic is loaded'),
    beat('Sponsor read', 'Hit the sponsor on time', 'Cue', 'On time to the second'),
    quiz('leader'),
    hold('Level the sound', 'Crowd against commentary: keep it even', 'Sounds perfect at home'),
  ],
  replay: [
    sort(
      'File the clips',
      'Which folder does it go in?',
      ['Dunks', 'Threes', 'Defense', 'Bloopers'],
      [
        ['Two-hand slam', 0],
        ['Alley-oop', 0],
        ['Corner splash', 1],
        ['Bomb from the logo', 1],
        ['Chase-down block', 2],
        ['Clean steal', 2],
        ['Mascot falls over', 3],
        ['Pass to the referee', 3],
      ],
      'Filed. You will find it in a second',
    ),
    aim('Track the ball', 'Keep the sight on the ball', '🏀', 'Camera follows every bounce'),
    quiz('leader'),
    tap('Clear the drive', 'Disk is nearly full', 'Delete', 'Room for a whole half'),
  ],
  band: [
    fill('Tune up', 'Turn the peg until it is on the note', 'Hold to turn', 'In tune'),
    seq('Teach a riff', 'Pass the new riff down the line', ['Drums', 'Brass', 'Bass', 'Clap'], 'The whole row has it', { cheer: 0.4 }),
    tap('Drum roll', 'Drum roll for the front row', 'Roll', 'They want another', { cheer: 0.5 }),
  ],
  dj: [
    beat('Match the beat', 'Line up the next track', 'Drop', 'Seamless', { cheer: 0.4 }),
    seq('Load a set', 'Queue the next break', ['Drums', 'Horns', 'Bass', 'Voice'], 'Set is loaded'),
  ],
  mascot: [
    seq('Pose for a photo', 'Kids want a photo: do the poses', ['Flex', 'Wave', 'Point', 'Bow'], 'Best photo of the night', { cheer: 0.4 }),
    tap('Belly drum', 'Drum it on your belly', 'Drum', 'The kids are howling', { cheer: 0.5 }),
  ],
  cheer: [
    seq('Teach the crowd', 'Show section 104 the moves', ['Clap', 'Kick', 'Turn', 'Pose'], 'They have it', { cheer: 0.6 }),
    beat('Practice the toss', 'Catch the pom on the way down', 'Catch', 'Every time'),
  ],
  hype: [
    tap('Roll the shirts', 'Roll shirts for the cannon', 'Roll', 'Cannon is stocked'),
    seq('Clap game', 'Lead the clap', ['Left', 'Right', 'Both', 'Jump'], 'Three sections joined in', { cheer: 0.6 }),
  ],
  photographer: [
    aim('Practice a pan', 'Keep the running kid in the frame', '🏃', 'Smooth hands'),
    seq('Send to the desk', 'Send your best frame', ['Crop', 'Tone', 'Caption', 'Send'], 'The desk loves it'),
  ],
  concessions: [
    tap('Wipe the counter', 'Mustard everywhere', 'Wipe', 'Counter shines'),
    fill('Refill the sauce', 'Fill each bottle to the line', 'Hold to pour', 'Ketchup, mustard, relish: all full'),
    sort(
      'Prep the line',
      'Put each thing where it lives',
      ['Grill', 'Fryer', 'Fridge', 'Counter'],
      [
        ['🍔 Patty', 0],
        ['🌭 Sausage', 0],
        ['🍟 Fries', 1],
        ['🍗 Tenders', 1],
        ['🧀 Cheese', 2],
        ['🥛 Milk', 2],
        ['🧻 Napkins', 3],
        ['🥤 Straws', 3],
      ],
      'Ready for a rush',
    ),
  ],
  vendor: [
    aim('Toss some peanuts', 'Bag of peanuts, row twelve. Line it up', '🥜', 'Right in the hands'),
    hold('Balance the tray', 'Steep steps. Keep the tray level', 'Not a peanut dropped'),
  ],
  bartender: [
    tap('Polish glasses', 'Bring up the shine', 'Polish', 'Spotless'),
    seq('Prep the garnish', 'Set out the tray', ['Lime', 'Orange', 'Mint', 'Cherry'], 'Ready for the rush'),
    fill('Three-glass test', 'Pour to the line, three times running', 'Hold to pour', 'Not a drop wasted'),
    ask(
      'Read the room',
      'A guest has had two and wants the car keys',
      ['You offer', 'What helps most?'],
      ['Water and a ride', 'One more'],
      0,
      'Home safe',
    ),
  ],
  custodian: [
    hold('Push the cart', 'Wobbly wheel. Keep it straight', 'Smooth as a new one'),
    sort(
      'Sort the bins',
      'Right bin, every time',
      ['Cans', 'Paper', 'Food', 'Trash'],
      [
        ['🥫 Soup can', 0],
        ['🥤 Soda can', 0],
        ['📰 Program', 1],
        ['📦 Box', 1],
        ['🍌 Peel', 2],
        ['🍕 Crust', 2],
        ['🧤 Old glove', 3],
        ['🩹 Bandage', 3],
      ],
      'Nothing in the wrong bin',
    ),
  ],
  logistics: [
    sort(
      'Sort the pallets',
      'Which bay does it go to?',
      ['Food', 'Drinks', 'Store', 'Ice'],
      [
        ['🌭 Hot dogs', 0],
        ['🥨 Pretzels', 0],
        ['🥤 Syrup', 1],
        ['💧 Water', 1],
        ['👕 Jerseys', 2],
        ['🧢 Caps', 2],
        ['🧊 Ice bags', 3],
        ['🍦 Ice cream', 3],
      ],
      'Every pallet in its bay',
    ),
    fill('Set the freezers', 'Turn each dial to the blue', 'Hold to turn', 'Ice cold'),
  ],
  maintenance: [
    sort(
      'Pick the tool',
      'What does each job need?',
      ['Wrench', 'Driver', 'Tape', 'Tester'],
      [
        ['🔩 Loose bolt', 0],
        ['🚰 Dripping tap', 0],
        ['🪛 Loose screw', 1],
        ['🚪 Door hinge', 1],
        ['🧵 Frayed mat', 2],
        ['📦 Split box', 2],
        ['🔌 Dead socket', 3],
        ['💡 Dark lamp', 3],
      ],
      'You know your belt',
    ),
    beat('Read the meter', 'Catch the needle in the green', 'Read', 'Power is steady'),
  ],
  usher: [
    sort(
      'Point the way',
      'Tickets out! Which way?',
      ['Lower bowl', 'Upper bowl', 'Suites', 'Box office'],
      [
        ['🎟️ Section 104', 0],
        ['🎟️ Section 118', 0],
        ['🎟️ Section 305', 1],
        ['🎟️ Section 322', 1],
        ['🎟️ Suite 7', 2],
        ['🎟️ Suite 12', 2],
        ['🎟️ Last week’s game', 3],
        ['🎟️ Wrong arena', 3],
      ],
      'They wave a thank-you',
    ),
    hold('Help on the steps', 'Take an arm, nice and steady', 'Safe in the seat'),
  ],
  security: [
    seq('Radio check', 'Call the posts in order', ['North', 'East', 'South', 'West'], 'All posts answer'),
    ask('Check a pass', '“I left my pass inside.”', ['Staff door', 'No pass, no name on the list'], ['Call it in', 'Let them by'], 0, 'By the book'),
  ],
  scout: [
    beat('Time a sprint', 'Stop the watch at the line', 'Stop', 'Quick. Write it down'),
    ask(
      'Note a habit',
      'Always drives to the strong hand',
      ['What do you write?', 'It matters on defense'],
      ['Force to the weak hand', 'Great shooter'],
      0,
      'Sharp note',
    ),
  ],
  gm: [
    ask(
      'Take a trade call',
      'They want your young guard for a veteran',
      ['The veteran', 'Two good years left'],
      ['Ask for a pick too', 'Hang up'],
      0,
      'They will think about it',
    ),
    seq('Greet a sponsor', 'Make them feel at home', ['Shake', 'Smile', 'Laugh', 'Point'], 'Renewed for next year'),
    quiz('leader'),
  ],
  marketing: [
    seq('Post an update', 'Post it while it is hot', ['Photo', 'Caption', 'Tag', 'Send'], 'Shared all over town'),
    beat('Spin the wheel', 'Stop the wheel on the star', 'Stop', 'A family wins shirts', { cheer: 0.4 }),
  ],
  cfo: [
    quiz('gap'),
    ask('Sign the invoice', 'Popcorn oil: 40 drums. You ordered 4', ['Invoice', '40 × $60'], ['Send it back', 'Sign it'], 0, 'You caught it'),
  ],
  operations: [
    seq('Radio round', 'Call the crews', ['Doors', 'Lights', 'Air', 'Power'], 'All green'),
    fill('Trim the air', 'Open each vent just far enough', 'Hold to open', 'Just right'),
  ],
  couch: [beat('Toss a snack', 'Let go at the right moment', 'Toss', 'Straight in the mouth'), quiz('leader')],
};
// The building changes, and so does the job. out: people are heading home. hot: it is jumping.
const V = (label, title, moves, yes, x) => seq(label, title, moves, yes, { cheer: 0.7, lift: 0.1, ...x });
const NOW = {
  out: {
    hype: V('Win them back', 'Turn them around at the aisle', ['Wave', 'Clap', 'Shirt', 'Jump'], 'A whole row sat back down'),
    mascot: V('Block the aisle', 'Beg them to stay', ['Kneel', 'Cry', 'Hug', 'Dance'], 'They are laughing, and staying'),
    cheer: V('Rally the rail', 'One more cheer for the ones who stayed', ['Clap', 'Kick', 'Punch', 'Pose'], 'They are clapping again'),
    dj: V('Play their song', 'Bring them back with an old favorite', ['Drums', 'Bass', 'Keys', 'Voice'], 'Everybody knows this one'),
    band: V('Play them back', 'The one everybody sings', ['Drums', 'Brass', 'Bass', 'Clap'], 'They stopped on the steps to sing'),
    jumbotron: V('Show who stayed', 'Find the loyal fans', ['Family', 'Kids', 'Dancer', 'Sign'], 'Nobody leaves while they might be on screen'),
    marketing: beat('Stay-to-the-end prize', 'Draw a winner from who is still here', 'Draw', 'Now nobody wants to go', { cheer: 0.6, lift: 0.12 }),
    usher: V(
      'Move fans down',
      'Good seats are empty. Bring the top rows down',
      ['Wave', 'Point', 'Lead', 'Seat'],
      'Thirty people just got better seats',
    ),
    security: hold('Hold the doors', 'Two hundred people at one door. Keep it steady', 'Everybody out safely'),
    operations: V('Open the exits', 'More gates, more light, more escalators', ['Gates', 'Lights', 'Stairs', 'Signs'], 'No line at any door', {
      cheer: 0,
      lift: 0,
    }),
    maintenance: V('Turn the escalators', 'Run every escalator down', ['Key', 'Stop', 'Flip', 'Start'], 'All of them run down now', {
      cheer: 0,
      lift: 0,
    }),
    custodian: tap('Clear the doorway', 'Cups all over the way out', 'Sweep', 'Clear before anyone slipped'),
    logistics: seq('Send stock back', 'Less to sell now. Turn the truck around', ['Food', 'Drinks', 'Merch', 'Sign'], 'Nothing goes to waste'),
    concessions: tap('Last-call deal', 'Two for one on the way out', 'Shout', 'Sold what was left'),
    vendor: tap('Sell the walkers', 'Snacks for the road!', 'Shout', 'They bought for the drive'),
    bartender: ask(
      'Last orders',
      'Half the bar is leaving for the parking lot',
      ['Before they go', 'Who is driving?'],
      ['Water and coffee', 'One for the road'],
      0,
      'Everybody gets home',
    ),
    cfo: ask(
      'Late price cut',
      'Food will not keep until tomorrow',
      ['Still here', 'Fewer buyers each minute'],
      ['Half price now', 'Hold the price'],
      0,
      'Sold instead of thrown out',
    ),
    gm: ask(
      'Take the owner’s call',
      '“Why are my seats empty?”',
      ['Your answer', 'Be honest'],
      ['We have a plan', 'Bad luck'],
      0,
      '“Show me on Monday.”',
    ),
    broadcaster: ask(
      'Empty seats on air?',
      'Fans are leaving. What do you show?',
      ['On the air', 'Tell the story'],
      ['The ones who stayed', 'Nothing'],
      0,
      'A lovely shot',
    ),
    photographer: beat('Shoot the exit', 'One fan alone in an empty row', 'Snap', 'That one tells the whole story'),
    replay: seq('Cut the highlights', 'Give them something to stay for', ['Dunk', 'Block', 'Three', 'Pass'], 'They stopped to watch', {
      cheer: 0.4,
      lift: 0.06,
    }),
    assistant: tap('Lift the bench', 'Heads are down. Towels up!', 'Wave', 'The whole bench is standing', { lift: 0.05 }),
    scout: ask(
      'Who still competes?',
      'The game is gone. What do you look for?',
      ['Your note', 'It shows character'],
      ['Who still runs back', 'Who scores late'],
      0,
      'That is the note that matters',
    ),
    stats: quiz('gap'),
    couch: tap('Keep them on the couch', 'They are reaching for their coats', 'Snacks', 'They sat back down'),
  },
  hot: {
    hype: V('Pour it on', 'They are ready. Go!', ['Wave', 'Clap', 'Flag', 'Jump'], 'You can feel the floor shake', { cheer: 1.1 }),
    mascot: V('Crowd surf', 'Ride the front rows', ['Lean', 'Roll', 'Flex', 'Land'], 'Legendary', { cheer: 1.1 }),
    dj: beat('Drop the bass', 'Wait for it…', 'Drop', 'The roof nearly came off', { cheer: 1.1, lift: 0.08 }),
    band: V('Double time', 'Faster. They can take it', ['Drums', 'Brass', 'Bass', 'Clap'], 'Nobody is sitting', { cheer: 1.1 }),
    cheer: V('Big stunt', 'They are watching you now', ['Lift', 'Hold', 'Spin', 'Catch'], 'Stuck it', { cheer: 1.1 }),
    vendor: tap('Sell the wave', 'Everybody is up, everybody is thirsty', 'Shout', 'Sold out the tray'),
    concessions: tap('Shout it out', 'Loud crowd, long line', 'Shout', 'Line is moving'),
    security: seq('Clear the aisle', 'They are dancing on the steps', ['Smile', 'Point', 'Wait', 'Thank'], 'Steps are clear, nobody is upset'),
    photographer: beat('Shoot the crowd', 'Catch them at the top of the jump', 'Snap', 'Front page of the fan section'),
    broadcaster: beat('Let it breathe', 'Commentary quiet: let them hear the crowd', 'Cut', 'Goosebumps at home'),
  },
};

export class Quiet {
  constructor(s, own) {
    this.s = s;
    // own: the job says itself when it is quiet. Otherwise it is quiet while the arrow has nowhere to go.
    this.own = own;
    this.pool = POOL[s.role] || [];
    this.t = this.n = 0;
    this.did = {};
    this.cd = 6;
  }
  get label() {
    return this.offer && !this.s.qm ? this.offer.label : null;
  }
  drop() {
    if (this.mini && this.s.qm === this.mini) {
      this.mini.over = 1;
      this.mini.close();
      this.s.qm = null;
      this.s.frozen = this.s.sat ? 1 : 0;
      this.s.ui.toast('Back to it');
    }
    this.mini = this.offer = null;
    this.t = Math.min(this.t, 1.5);
  }
  tick(dt, calm) {
    const s = this.s,
      st = s.app.vibe?.state;
    // A desk drops everything for the whistle. On your feet the offer waits until you have a hand free.
    if (!calm && this.own) return this.drop();
    if (s.qm) return;
    this.mini = null;
    // What the building is doing comes before odd jobs, once each.
    if ((this.cd -= dt) < 0 && st && NOW[st][s.role] && !this.did[st] && !this.offer?.now) {
      const q = NOW[st][s.role];
      if (q.make(s)) {
        this.did[st] = 1;
        this.offer = { ...q, now: st };
        this.left = 14;
        this.cd = 10;
        s.au.tone(740, 0.08, { v: 0.06 });
        return;
      }
    }
    if (this.offer?.now) {
      if ((this.left -= dt) < 0) this.offer = null;
      return;
    }
    if (calm && (this.t += dt) > (this.own ? 3.5 : 6) && !this.offer && this.pool.length) {
      if (!this.L?.length) this.L = shuffle(this.pool);
      const q = this.L.pop();
      // Some questions have no single right answer yet (nobody has scored). Try another next time.
      if (!q.make(s)) return;
      this.offer = q;
      s.au.tone(660, 0.06, { v: 0.05 });
    }
  }
  take() {
    const s = this.s,
      g = this.offer?.make(s);
    this.offer = null;
    this.t = 0;
    if (!g) return s.ui.toast('Never mind, they worked it out');
    s.quiz(g, ok => {
      this.t = -1.5;
      if (!ok) return s.ui.toast(g.ans != null ? `Better: ${g.opts[g.ans]}` : 'Not this time');
      if (g.cheer) s.m.arena.cheer(g.cheer, 1.6);
      if (g.lift) s.app.vibe.boost(g.lift);
      // Help counts toward the grade, up to a point: the job itself still comes first.
      if (this.n++ < 5) return s.hit(g.yes, 6);
      s.pts += 6;
      s.ui.toast(g.yes, 'good');
    });
    this.mini = s.qm;
  }
}
