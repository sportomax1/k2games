// Famous faces for a town that has none of its own. Everybody here is made up.
import { Actor, npcSpec } from './people.js';

// name, what they are known for, looks
export const STARS = [
  [
    'Vera Valentine',
    'Movie star',
    { seed: 4, sex: 'f', skin: 'fc', hair: 'bob', hairColor: 0x7a3a1c, outfit: 'sport', top: 0xb3122e, bottom: 0x17191e },
    '“Get my good side. They are both my good side”',
  ],
  [
    'DJ Moonrise',
    'Platinum producer',
    { seed: 2, sex: 'm', skin: 'mb', hair: 'afro', top: 0xd8a01f, bottom: 0x17191e, headset: true },
    '“Turn the bass up in here”',
  ],
  [
    'Rex Calloway',
    'Action hero',
    { seed: 8, sex: 'm', skin: 'mc', hair: 'short', beard: 0.8, outfit: 'suit', suit: 0x17191e },
    '“I do my own stunts. Not tonight, though”',
  ],
  [
    'Luna Park',
    'Pop sensation',
    { seed: 6, sex: 'f', skin: 'fs', hair: 'pony', hairColor: 0xd6336c, outfit: 'sport', top: 0x7a2f8a, bottom: 0xf2f3f5 },
    '“Loudest crowd on my whole tour”',
  ],
  [
    'Chef Bruno Basil',
    'TV cook',
    { seed: 1, sex: 'm', skin: 'mc', hair: 'crop', beard: 0.9, top: 0xf2f3f5, bottom: 0x23262c, morphs: { heavy: 0.9 } },
    '“The nachos? Eight out of ten”',
  ],
  [
    'Ace Montgomery',
    'Retired legend',
    { seed: 0, sex: 'm', skin: 'ma', hair: null, outfit: 'suit', suit: 0x2b4f86 },
    '“In my day we shot with our feet on the floor”',
  ],
];
export const star = i => {
  const o = STARS[i][2];
  return new Actor({ ...npcSpec(o.seed), cache: 'star' + i, beard: 0, headset: false, ...o });
};
