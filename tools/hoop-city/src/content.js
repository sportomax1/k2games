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
const grade = (n, l) => ({ t: `Earn a ${l} or better`, test: r => r.grade >= n });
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
      return [
        grade(84, 'B+'),
        { t: 'Finish under budget', test: r => parseFloat(((r.lines || []).find(l => /budget/i.test(l[0]))?.[1] || '0').replace(/[^\d.]/g, '')) > 0 },
      ];
  }
  if (['interview', 'coach', 'player', 'fan', 'referee'].includes(role) || (role === 'broadcaster' && !live)) return [grade(76, 'B'), grade(90, 'A')];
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
  },
  coach: {
    live: [
      ['move', 'Walk the sideline'],
      ['shoot', 'Encourage'],
      ['pass', 'Clipboard'],
      ['timeout', 'Timeout'],
      ['num', 'Change scheme'],
    ],
  },
  referee: {
    live: [
      ['num', 'Make the call'],
      ['move', 'Move with the play'],
    ],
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
      ['num', 'Picks'],
    ],
  },
  mascot: {
    live: [
      ['move', 'Run to a section'],
      ['num', 'Give them the move'],
    ],
  },
  concessions: {
    all: [
      ['num', 'Add to the tray'],
      ['shoot', 'Serve'],
    ],
  },
  store: {
    all: [
      ['num', 'Choose'],
      ['tap', 'Tap a shelf'],
    ],
  },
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
    half: 'Reporters caught you on the way to the locker room.',
    post: 'The room is full. Answer for the result.',
  },
  coach: {
    pre: 'Read the scouting report and set the plan. Your choices are active from tip-off.',
    live: 'Change the scheme, manage tired legs, and spend timeouts at the right moment.',
    half: 'Fix what is not working before the third quarter.',
    post: 'Face the press.',
  },
  referee: {
    live: 'Move with the play. When you see a foul, a travel or three seconds in the key, call it before the moment passes. Wrong calls count against you.',
    post: 'File your crew report with the league.',
  },
  practice: { all: 'Shooting rack, passing, one-on-one defence, then free throws.' },
  fan: {
    pre: 'Choose where to sit and make your picks. Your seat is your camera tonight.',
    live: 'Chant on defence, cheer the makes, catch a T-shirt, start the wave.',
    half: 'You are on the big screen. Dance on the beat.',
    post: 'Stay for the party on the concourse.',
  },
  dj: {
    pre: 'Warm up the building. Hit the pads as the notes land.',
    live: 'Read the game and fire the cue that fits: defence, celebration, lift, or break beat.',
    half: 'The floor is yours. Longer set, bigger crowd.',
  },
  mascot: {
    pre: 'Open the show at centre court.',
    live: 'Run to the glowing section and give them the move they asked for.',
    half: 'Lead the halftime dance crew.',
  },
  broadcaster: {
    pre: 'Decide how the show opens.',
    live: 'Watch four live feeds and cut to the one that tells the story. Roll replays on big plays, only when play has stopped.',
    half: 'Produce the studio segment.',
    post: 'Wrap it up and roll credits.',
  },
  concessions: {
    all: 'Build each tray to match the order. Pull hot dogs when browned, stop the soda in the green, then serve.',
    half: 'The whole concourse is hungry at once.',
  },
  parking: {
    pre: 'Read each driver’s tag and send them to the right zone.',
    post: 'Everyone leaves at once. Rotate the lanes and let people cross.',
  },
  store: { all: 'Pick the item the customer wants, price it under their budget, and restock before a shelf runs dry.' },
  tickets: { all: 'Match each group to a section on the bowl. Check the view from the seat before you sell.' },
  security: {
    pre: 'Compare the ticket screen, the bag scan and what the guest says, then choose one response.',
    live: 'Incidents pop up around the bowl. Send the right team to each.',
    post: 'Keep the aisles moving while the bowl empties.',
  },
  gm: { all: 'One budget covers the whole night. Decisions change energy, crowd and attendance.' },
  operations: { all: 'Four departments build up a backlog. Dispatch crews before any of them overflows.' },
};
