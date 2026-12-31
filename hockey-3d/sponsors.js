// Every sponsor here is invented for the game.
export const SPONSORS = [
  { name: 'Moose Juice', line: 'Now with thirty percent less moose.', bg: '#5b2a12', fg: '#ffd9a0' },
  { name: 'Frostline Skates', line: 'So sharp we made the box out of steel.', bg: '#ffffff', fg: '#123a7a' },
  { name: 'Uncle Gary\'s Used Boats', line: 'Most of them float.', bg: '#0f5c7a', fg: '#ffffff' },
  { name: 'Polar Pop', line: 'The brain freeze is a feature.', bg: '#d3222f', fg: '#ffffff' },
  { name: 'Hat Trick Hats', line: 'You threw it. We will sell it back to you.', bg: '#111418', fg: '#ffcf4a' },
  { name: 'Toothless Dental', line: 'Proud partner of every hockey player.', bg: '#ffffff', fg: '#0a8f83' },
  { name: 'Puck & Crust Pizza', line: 'Black on the bottom, just how you like it.', bg: '#f2b21d', fg: '#7a1016' },
  { name: 'Blue Line Tools', line: 'Measured twice, still offside.', bg: '#174a9c', fg: '#ffffff' },
  { name: 'Snowbird Airlines', line: 'Your luggage deserves a vacation too.', bg: '#ffffff', fg: '#c2410c' },
  { name: 'Penalty Box Storage', line: 'Two minutes from anywhere.', bg: '#26303c', fg: '#ff8a3d' },
  { name: 'Grandma Ice Cream', line: 'You look thin. Have another.', bg: '#f7d6e0', fg: '#8a1a4a' },
  { name: 'Lefty\'s Mattress Barn', line: 'Go ahead, take a dive.', bg: '#2f6b3a', fg: '#fff3c4' },
];
export function sponsorCanvas(s, w, h, clear) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!clear) { x.fillStyle = s.bg; x.fillRect(0, 0, w, h); } x.fillStyle = clear ? (s.bg === '#ffffff' || s.bg === '#f7d6e0' ? s.fg : s.bg) : s.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `italic 900 ${h * (clear ? .5 : .6)}px "Arial Narrow",Arial,sans-serif`; x.fillText(s.name.toUpperCase(), w / 2, h * .53, w * .92); return c;
}
let n = Math.floor(Math.random() * SPONSORS.length); export const nextSponsor = () => SPONSORS[n++ % SPONSORS.length];
