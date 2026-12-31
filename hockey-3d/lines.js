// Everything the broadcast booth and the PA announcer can say. tools/hockey-voice renders these to audio,
// one pack per surname, one per team and one shared, so change a line here and rebuild the packs.
// Voices: pbp (play-by-play), color (analyst), pa (building announcer). Heat sets pace and energy, 0 to 1.
export const NAME = { // {p} is a surname; recorded whole for each name so the sentence flows
  carry: [.15, 'Here is {p}.', '{p}, across the line.', 'Now it\'s {p}, looking for help.'],
  pass: [.2, 'Over to {p}.', '{p} takes the feed.'],
  poke: [.4, 'Knocked away by {p}.', 'Good stick from {p}!'],
  shot: [.8, '{p} shoots!', '{p}, from the slot!'], slap: [.9, '{p} winds up. Big shot!'],
  glove: [1, 'Oh, what a glove save by {p}!', 'Robbed! {p} takes it right out of the air!'], pad: [.7, 'Kicked out by {p}!', 'Pad save, {p}!'], blocker: [.7, 'Turned aside by {p}!'],
  hit: [.5, 'Good body from {p}.'], big: [1, 'Oh! What a hit by {p}!', 'Huge check from {p}! You could feel that one!'], block: [.6, 'Blocked by {p}!'], tip: [.9, 'Tipped in front by {p}!'],
  brk: [.95, 'Here comes {p}, all alone!', '{p} is in behind them! It\'s a breakaway!'],
  goal: [1, 'Shoots, and scores! {p}!', 'Scores! {p}! What a finish!', 'It\'s in! {p} finds the back of the net!'], ot: [1, 'It\'s over! {p} wins it in overtime! Unbelievable!'],
};
export const COMMON = {
  drop: ['pbp', .5, 'The puck is down, and here we go!', 'And we are under way!'], p2: ['pbp', .4, 'Back at it for the second period.'], p3: ['pbp', .5, 'The third period is on.'], p4: ['pbp', .8, 'Overtime! Next goal wins!'],
  post: ['pbp', 1, 'Off the iron! Oh, so close!', 'It hits the post! Inches away!', 'Rings it off the pipe!'], tie: ['pbp', .9, 'And just like that, it\'s a tie game!', 'We are all tied up!'],
  change: ['pbp', .1, 'Fresh legs coming on.', 'They make the change.'], pull: ['pbp', .7, 'The goalie is heading to the bench. Here comes the extra attacker!'], late: ['pbp', .7, 'Under a minute to go, and there is only one goal in it!'],
  hat: ['pbp', 1, 'That is a hat trick! And here come the hats!', 'Three goals tonight! Hats are raining down!'], cHat: ['color', .3, 'A lot of people are going home with cold heads.', 'I threw mine too. I regret it already.'], crew: ['pa', .4, 'Please give a hand to our ice crew, as they collect your hats.'],
  cHit: ['color', .3, 'That\'s the kind of hit that wakes up a bench.', 'You could hear that one in the cheap seats.', 'That will hurt tomorrow. Actually, it hurts right now.'],
  cSave: ['color', .3, 'Read it the whole way.', 'That glove deserves its own contract.', 'You can\'t teach that. Well, you can, but nobody listens.'],
  cGoal: ['color', .3, 'Look at that release. The goalie never had a chance.', 'That\'s what happens when you give a shooter that much ice.', 'Great patience, waiting until the lane opened up.', 'You put pucks on net, good things happen.', 'That is just a beautiful play. You draw that up on the whiteboard.'],
  cPost: ['color', .3, 'A coat of paint. That\'s all it was.', 'The goalie should buy that post dinner.'], cPen: ['color', .3, 'You want that one back.', 'Lazy stick. You sit for that every time.'],
  scored: ['pa', .2, 'Scored by'], assist: ['pa', .2, 'Assisted by'], and: ['pa', .2, 'and'], unassisted: ['pa', .2, 'Unassisted.'],
  tonight: ['pa', .4, 'Tonight\'s visitors:'], play: ['pa', .8, 'Let\'s play hockey!'], star3: ['pa', .4, 'The third star of the game.'], star2: ['pa', .4, 'The second star of the game.'], star1: ['pa', .6, 'And the first star of the game!'],
  min1: ['pa', .2, 'One minute remaining in the first period.'], min2: ['pa', .2, 'One minute remaining in the second period.'], min3: ['pa', .2, 'One minute remaining in the third period.'],
  Tripping: ['pa', .2, 'Two minutes, for tripping.'], Hooking: ['pa', .2, 'Two minutes, for hooking.'], Charging: ['pa', .2, 'Two minutes, for charging.'], Roughing: ['pa', .2, 'Two minutes, for roughing.'], Boarding: ['pa', .2, 'Two minutes, for boarding.'], Slashing: ['pa', .2, 'Two minutes, for slashing.'], Interference: ['pa', .2, 'Two minutes, for interference.'], Fighting: ['pa', .2, 'Five minutes, for fighting.'], minor: ['pa', .2, 'Two minutes in the box.'],
};
export const TEAM = (T) => ({
  welcome: [.5, `Good evening, and welcome to ${T.city}!`], full: [.4, `The ${T.city} ${T.nick}.`], visit: [.3, `For the visiting ${T.nick}.`], yours: [.9, `And now, your ${T.city} ${T.nick}!`],
  room: [.3, `Inside the ${T.nick} locker room.`], here: [.9, `Here come your ${T.nick}!`], champs: [1, `Your States Cup champions, the ${T.city} ${T.nick}!`],
  goal: [.8, `${T.city} goal!`], pp: [.8, `${T.city} power play goal!`], pen: [.2, `${T.city} penalty.`],
});
export const PLAYER = (p) => [.4, `Number ${p.num}, ${p.first} ${p.last}.`]; // packs m-XX and w-XX, keyed by roster spot
