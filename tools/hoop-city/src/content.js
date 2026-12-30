// Written content: press questions, shift objectives, control hints, trophies,
// clutch scenarios. Kept apart from the code that uses it.

export const PRESS = {
  player: [
    ['What will you focus on tonight?', 'What made the difference out there?'],
    ['“Good shots and good passes.”', '“My own highlights.”', '“No plan. We’ll see.”'],
  ],
  coach: [
    ['What is your plan for this matchup?', 'How did the game plan hold up?'],
    ['“Adjust as we go and keep legs fresh.”', '“One tactic, whatever the score.”', '“The players will figure it out.”'],
  ],
  referee: [
    ['How will you keep this one fair?', 'How did you handle the close calls?'],
    ['“Consistent calls, clearly explained.”', '“I call every bit of contact.”', '“I go with the crowd.”'],
  ],
  practice: [
    ['Which skill are you working on?', 'What did the drills teach you?'],
    ['“Timing, passing and defence.”', '“Only long shots.”', '“I skipped the drills.”'],
  ],
  fan: [
    ['What are you expecting tonight?', 'How was the arena?'],
    ['“A good game, and noise for all of it.”', '“I’m here for my picks.”', '“I leave if we fall behind.”'],
  ],
  dj: [
    ['How will you read the crowd?', 'How did you keep them with you?'],
    ['“Watch the game, match the moment.”', '“Same track all night.”', '“I don’t look at the court.”'],
  ],
  mascot: [
    ['How will you get them going?', 'Favourite crowd moment?'],
    ['“Give each section what it asks for.”', '“One routine, all game.”', '“I only do the front row.”'],
  ],
  cheer: [
    ['What is the squad working on?', 'How did the squad hold up?'],
    ['“Safe stunts, loud chants, all together.”', '“Me at the front, mostly.”', '“We skip the hard ones.”'],
  ],
  band: [
    ['What will we hear tonight?', 'Favourite moment for the band?'],
    ['“The right tune for the moment.”', '“Everything, as loud as we can.”', '“One song. All game.”'],
  ],
  broadcaster: [
    ['What is the focus of your coverage?', 'How did the crew tell the story?'],
    ['“Show the key action, then explain it.”', '“One angle, all night.”', '“We cut to the crowd a lot.”'],
  ],
  concessions: [
    ['How will you handle the rush?', 'How did the kitchen hold up?'],
    ['“Right order first, then speed.”', '“Fast. Accuracy is optional.”', '“I serve the snacks I like.”'],
  ],
  parking: [
    ['What is the plan for arrivals?', 'How did traffic flow?'],
    ['“Right zone for each car, lanes moving.”', '“Fill whatever is closest.”', '“Drivers pick their own lane.”'],
  ],
  store: [
    ['How will you meet demand?', 'How were sales tonight?'],
    ['“Fair prices and full shelves.”', '“Raise every price.”', '“Only stock the expensive things.”'],
  ],
  tickets: [
    ['How do you match fans to seats?', 'How did the box office do?'],
    ['“Find the view that fits their budget.”', '“Sell everyone the top price.”', '“I don’t ask how many they are.”'],
  ],
  security: [
    ['What is your approach to guest safety?', 'How were incidents handled?'],
    ['“Help first, and keep it proportionate.”', '“Everything is an incident.”', '“I ignore the small stuff.”'],
  ],
  gm: [
    ['What are your priorities tonight?', 'Did the money go to the right place?'],
    ['“Fund what the night actually needs.”', '“Spend all of it.”', '“I didn’t check on the players.”'],
  ],
  operations: [
    ['How will you coordinate the building?', 'How did the building cope?'],
    ['“Crews go where the queue is longest.”', '“Everyone stays where they are.”', '“One department matters.”'],
  ],
};

// Objectives for a shift. test(result, shift, app) runs when the shift ends.
const clean = n => ({ t: `No more than ${n} mistakes`, test: (r, s) => s.bad <= n && s.good > 0 });
const handled = (n, what = 'Get %n right') => ({ t: what.replace('%n', n), test: (r, s) => s.good >= n });
const streak = n => ({ t: `${n} in a row`, test: (r, s) => s.best >= n });
const grade = (n, l) => ({ t: `Earn ${/^[AF]/.test(l) ? 'an' : 'a'} ${l} or better`, test: r => r.grade >= n });
const line = (name, n, t) => ({ t, test: r => parseFloat((r.lines || []).find(l => l[0] === name)?.[1]) >= n });
export function objectives(role, key) {
  const live = key.startsWith('live');
  switch (role) {
    case 'player':
      if (live)
        return [
          line('Points', 12, 'Your team scores 12 in the half'),
          line('Assists', 3, '3 assists'),
          line('Release quality', 75, '75% release quality'),
        ];
      if (key === 'pre') return [handled(8, 'Make %n warm-up shots'), grade(84, 'B+')];
      break;
    case 'coach':
      if (live)
        return [
          line('Margin on your watch', 0, 'Do not lose the half'),
          line('Adjustments', 3, '3 adjustments'),
          handled(4, 'Talk to %n players'),
          line('Lowest legs', 50, 'Nobody below 50% legs'),
        ];
      break;
    case 'referee':
      if (live) return [handled(3, '%n correct calls'), clean(1), grade(76, 'B')];
      break;
    case 'practice':
      return [grade(68, 'C+'), grade(84, 'B+')];
    case 'fan':
      if (live) return [handled(6, '%n well-timed cheers'), streak(4), clean(2)];
      break;
    case 'gm':
      if (live || key === 'post') break;
      return [
        grade(84, 'B+'),
        { t: 'Finish under budget', test: r => parseFloat(((r.lines || []).find(l => /budget/i.test(l[0]))?.[1] || '0').replace(/[^\d.]/g, '')) > 0 },
      ];
  }
  if (
    ['interview', 'coach', 'player', 'fan', 'referee'].includes(role) ||
    (role === 'mascot' && key === 'half') ||
    (role === 'gm' && !live) ||
    (role === 'broadcaster' && !live)
  )
    return [grade(76, 'B'), grade(90, 'A')];
  if (role === 'gm') return [handled(3, 'File %n reports'), handled(5, 'File %n reports')];
  if ((['dj', 'mascot', 'band'].includes(role) && !live) || (role === 'cheer' && key === 'half')) return [grade(70, 'C+'), grade(88, 'A-')];
  return [handled(6), streak(5), clean(1)];
}

export const TROPHIES = [
  ['tip', '🏀', 'First tip', 'Finish a game day'],
  ['win', '🏆', 'Winning feeling', 'Win a game with your club'],
  ['blowout', '💥', 'Statement', 'Win by 15 or more'],
  ['ot', '⏱️', 'Free basketball', 'Play in overtime'],
  ['perfect5', '🎯', 'Locked in', 'Five perfect releases in one half'],
  ['poster', '🔨', 'Poster', 'Throw down three dunks in one game'],
  ['stopper', '🛡️', 'Stopper', 'Five steals or blocks in one game'],
  ['ace', '⭐', 'Straight A', 'Earn an A on any shift'],
  ['roles5', '🎟️', 'All-access', 'Work five different jobs'],
  ['roles14', '🪪', 'Runs the building', 'Work every job'],
  ['clutch', '🧊', 'Ice cold', 'Beat a clutch scenario'],
  ['clutchall', '❄️', 'Closer', 'Beat every clutch scenario'],
  ['three', '👌', 'Rack master', 'Win the three-point contest'],
  ['dunk', '🚀', 'Above the rim', 'Win the dunk contest'],
  ['playoffs', '📈', 'Playoff bound', 'Reach the playoffs'],
  ['champ', '👑', 'Champions', 'Win the title'],
  ['picks3', '🔮', 'Called it', 'Get three picks right in one night'],
  ['duel', '🎮', 'House rules', 'Finish a two-player game'],
];

export const CLUTCH = [
  { id: 'last', name: 'Last shot', text: 'Down one. Eight seconds. Your ball.', clock: 8, score: [96, 97], poss: 0, goal: 'Win it' },
  {
    id: 'three',
    name: 'Need a three',
    text: 'Down three with 15 seconds left. Tie it or win it.',
    clock: 15,
    score: [101, 104],
    poss: 0,
    goal: 'Force overtime or win',
    tie: true,
  },
  { id: 'stop', name: 'One stop', text: 'Up one. They have the ball with 14 seconds left.', clock: 14, score: [88, 87], poss: 1, goal: 'Hold on' },
  { id: 'run', name: 'The comeback', text: 'Down eight with a minute and a half to go.', clock: 90, score: [82, 90], poss: 0, goal: 'Win it' },
  {
    id: 'tired',
    name: 'Empty tank',
    text: 'Tied, one minute left, and your starters have nothing left.',
    clock: 60,
    score: [93, 93],
    poss: 1,
    energy: 0.22,
    goal: 'Win it',
  },
  {
    id: 'half',
    name: 'Buzzer beater',
    text: 'Tied with three seconds left. Catch and shoot.',
    clock: 3,
    score: [110, 110],
    poss: 0,
    goal: 'Win it at the horn',
  },
];

// What the controls do for each job, shown before a shift. Slots resolve to the
// key, button or touch label the player is actually using.
const WALK = act => [
  ['move', 'Walk (or tap where to go)'],
  ['sprint', 'Run'],
  ['shoot', act],
];
const DRAG = act => [['drag', act]];
const BEAT = [['num', 'Hit each pad on the beat']];
export const CONTROLS = {
  player: {
    live: [
      ['move', 'Move'],
      ['sprint', 'Sprint'],
      ['shoot', 'Hold and release to shoot, tap to block'],
      ['pass', 'Pass, or switch on defence'],
      ['steal', 'Pump fake, or reach in'],
      ['skill', 'Crossover, or contest'],
      ['timeout', 'Tactics'],
    ],
    pre: [['shoot', 'Hold, release in the green']],
    half: DRAG('Move ice, water and tape to where it hurts'),
    post: DRAG('Trace the signature'),
  },
  coach: {
    live: [
      ['move', 'Walk the sideline'],
      ['shoot', 'Talk to the nearest player'],
      ['pass', 'Clipboard'],
      ['timeout', 'Timeout'],
      ['num', 'Change scheme'],
    ],
    pre: DRAG('Move magnets and draw plays'),
    half: DRAG('Move magnets and draw plays'),
    post: [
      ['shoot', 'Handshake'],
      ['pass', 'Fist bump'],
      ['skill', 'High five'],
    ],
  },
  referee: {
    live: [
      ['num', 'Make the call'],
      ['move', 'Move with the play'],
    ],
    pre: [...DRAG('Level the rim'), ['tap', 'Pump, approve, stop the clock']],
    post: [...DRAG('Scrub the replay'), ['shoot', 'First ruling'], ['pass', 'Second ruling']],
  },
  practice: {
    all: [
      ['shoot', 'Hold, release in the green'],
      ['move', 'Slide on defence'],
      ['num', 'Pass left, middle, right'],
    ],
  },
  fan: {
    live: [
      ['shoot', 'Cheer'],
      ['pass', 'De-fense chant'],
      ['steal', 'Boo'],
      ['skill', 'Start the wave'],
      ['move', 'Shuffle along the row'],
      ['num', 'Picks'],
    ],
    pre: WALK('Use what is in front of you'),
    half: [
      ['move', 'Walk to the spot'],
      ['shoot', 'Hold, release in the green'],
    ],
    post: BEAT,
  },
  dj: { live: [...WALK('Pull a record, drop it, scratch'), ['pass', 'Air horn']], all: BEAT },
  mascot: {
    live: WALK('Dance, or hold to charge the cannon'),
    half: [
      ['shoot', 'Tap to sprint, then jump and slam'],
      ['pass', 'Flip'],
      ['skill', 'Spin'],
    ],
    all: BEAT,
  },
  cheer: {
    live: [...WALK('Chant on the beat, hold to throw a stunt'), ['pass', 'Defence chant']],
    pre: [...WALK('Chant on the beat, hold to throw a stunt'), ['pass', 'Answer']],
    all: BEAT,
  },
  band: { live: [...WALK('Bring in or quiet a section'), ['pass', 'Fanfare']], all: BEAT },
  broadcaster: {
    live: [
      ['tap', 'Cut to a feed'],
      ['skill', 'Next feed'],
      ['shoot', 'Replay'],
      ['pass', 'Stats graphic'],
    ],
    pre: [...WALK('Hold to record'), ['pass', 'Zoom']],
    all: DRAG('Draw on the screen, move clips'),
  },
  concessions: { all: [...WALK('Take food, hold to pour, serve'), ['camera', 'Game picture size']] },
  parking: { all: [...WALK('Lead, park, wave cars out'), ['camera', 'Game picture size']] },
  store: { all: [...WALK('Take, hand over, ring it up'), ['camera', 'Game picture size']] },
  tickets: { live: WALK('Lead a group, then seat them'), all: DRAG('Take the party to its seats') },
  security: { all: WALK('Check, carry, lead, calm') },
  gm: { live: [...WALK('Hold to observe'), ['pass', 'Zoom']], post: DRAG('Rank the performers'), all: WALK('Say hello, then hold to sign') },
  operations: { all: WALK('Fix it, fetch tools, pick up') },
  any: [
    ['num', 'Pick an option'],
    ['look', 'Look around'],
  ],
};

// What each job is about, shown in the briefing before a shift.
export const BRIEF = {
  player: {
    pre: 'Get shots up from the marked spots. A hot hand carries momentum into tip-off, then the starting five is introduced.',
    live: 'You control the highlighted player. Hold and release to shoot, pass to the open teammate, and defend.',
    half: 'Your star is sore. Put ice, water, tape and towels where they are needed. The whole team starts the third fresher.',
    post: 'Fans are waiting along the tunnel. Sign everything they hand you before they have to go.',
  },
  coach: {
    pre: 'Work the board: match up defenders, draw two plays and clip up a defence. It all carries into tip-off.',
    live: 'Walk the sideline and talk to whoever is struggling. Change the scheme, manage tired legs, spend timeouts well.',
    half: 'Swap in fresh legs, draw up something new and settle on a defence for the third quarter.',
    post: 'Win or lose, you shake hands. Match each greeting as it reaches you.',
  },
  referee: {
    pre: 'Pump the ball to regulation, level the rim and test the clock before you let anyone play.',
    live: 'Move with the play. When you see a foul, a travel or three seconds in the key, call it before the moment passes. Wrong calls count against you.',
    post: 'Five close calls went to review. Scrub to the deciding frame, then rule.',
  },
  practice: { all: 'Shooting rack, passing, one-on-one defence, then free throws.' },
  fan: {
    pre: 'Get a foam finger, two autographs and a selfie with Hoopy, then choose your seat. Your seat is your camera tonight.',
    live: 'Chant on defence, cheer the makes and start the wave. When a T-shirt flies, get under it.',
    half: 'You are the lucky fan: lay-up, free throw, three, then one from half court.',
    post: 'Stay for the party. Dance on the beat.',
  },
  dj: {
    pre: 'Warm up the building. Hit the pads as the notes land.',
    live: 'Watch the game, pull the record that fits the moment and drop it on the deck. Scratch on the beat to keep them going.',
    half: 'The floor is yours. Longer set, bigger crowd.',
  },
  mascot: {
    pre: 'Open the show at centre court.',
    live: 'Slap a line of hands, dance on the beat, fire shirts into the seats. Get to each section before it cools off.',
    half: 'Sprint, hit the trampoline, flip and slam. Four attempts, scored out of ten.',
  },
  cheer: {
    pre: 'Take the squad round the floor. Call and answer on the beat, then load, throw and catch the basket toss.',
    live: 'Your squad follows you along the sideline. Go, fight, win when we have the ball, de-fense when they do. Timeouts belong to you.',
    half: 'Eight of you at centre court. Hit the pads on the beat and the squad hits its marks.',
  },
  band: {
    pre: 'Sound check on the snare. Stay on the beat and the rest of the band fills in around you.',
    live: 'You lead the band. Walk between the sections and bring in the ones the moment needs, before they tire.',
    half: 'Lead the band across the floor. The better you drum, the bigger it sounds.',
    post: 'Play everyone out. One last march.',
  },
  broadcaster: {
    pre: 'Shoulder a camera and get the shots the director calls for. The viewfinder shows what you are pointing at.',
    live: 'Watch four live feeds and cut to the one that tells the story. Roll replays on big plays, only when play has stopped.',
    half: 'Draw on the replay: circle the player, trace the play.',
    post: 'Put the night’s clips in order, then draw up the big play.',
  },
  concessions: {
    all: 'Run the kitchen: grab food, pour sodas, scoop popcorn and carry it to the right customer. The game is on the screens above.',
    half: 'The whole concourse is hungry at once.',
  },
  parking: {
    pre: 'Meet cars at the gate and lead them on foot to a bay in the right zone, up to three at a time.',
    post: 'Everyone leaves at once. Run between the lanes, wave them out, let people cross and push any breakdown.',
  },
  store: {
    all: 'Fetch what each customer wants, hand it over and ring them up. Carry stock boxes to empty shelves when it is quiet.',
    post: 'Everyone wants a souvenir. Fetch, ring up, and print game-day tees on the heat press.',
  },
  tickets: {
    pre: 'Drag each party to seats that fit what they asked for and what they can spend.',
    live: 'Meet late arrivals at the entrance and walk them round to their section.',
  },
  security: {
    pre: 'Check guests at three gates. Take away what is not allowed, and walk people to the desk that can help.',
    live: 'Spills, lost kids, arguments, dizzy fans. Fetch what you need from the cart and get there.',
    post: 'Walk people to the exit and deal with whatever is in the way.',
  },
  gm: {
    all: 'Walk the building, hear what each department needs and write the cheque. One budget covers the whole night.',
    live: 'Work the sideline with binoculars. Keep each target in view to file a report.',
    post: 'Pick the three stars of the night, then match up your roster for next time.',
  },
  operations: {
    all: 'Alarms go off around the control room. Run to each one, fetch the right tool and fix it by hand.',
    half: 'Mop the floor dry and rack the balls before the second half.',
    post: 'The building is empty and the floor is a mess. Fill the bag, empty it, repeat.',
  },
};
