// Saved settings, and constants shared by the shell modules.
export const load = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
export const save = (k, v) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // Storage is blocked or full: the game still runs, it just won't remember.
  }
};
// Jobs whose live shift lasts as long as the half instead of a fixed time.
export const TIED = [
  'player',
  'team',
  'coach',
  'referee',
  'fan',
  'couch',
  'dj',
  'mascot',
  'cheer',
  'band',
  'broadcaster',
  'photographer',
  'clock',
  'stats',
  'jumbotron',
  'replay',
  'assistant',
  'hype',
];
