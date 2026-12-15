// The stairs (the sweep, batch "Balance", B4): taking them costs a turn, and
// what is beside you and hunting you may follow, a turn behind. Plain data; the
// rules are in src/stairs.js. On --tune as STAIRS.<name> (src/data/tuning.js),
// e.g. --tune STAIRS.follow=0 plays with nothing following.
export const STAIRS = {
  // 1: the stairs are an action (a turn, and followers). 0: as before the sweep
  // (free, nothing follows); for A/B measuring (--tune STAIRS.turn=0).
  turn: 1,
  // At most this many monsters follow you (beside you, awake and hunting you).
  follow: 2,
  // They come out of the stairs after this many of your turns on the new level.
  delay: 1,
  // They step out within this many tiles of the stairs you arrived by.
  near: 2,
};

export const STAIRS_TEXT = {
  one: (name, down) => `${name} follows you ${down ? 'down' : 'up'} the stairs.`,
  unseen: (down) => `Something follows you ${down ? 'down' : 'up'} the stairs.`, // one you cannot see where it steps out
  many: (n, down) => `${n === 2 ? 'Two' : n} things follow you ${down ? 'down' : 'up'} the stairs.`,
};
