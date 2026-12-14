// Pack letters (Playability P3): an item keeps the letter it got when it came
// into the pack until it leaves, so drinking the last potion of one kind does
// not renumber the rest. Stacks share the one item, so one letter. Stored as
// it.letter; a save from before has none, and the first call gives them out in
// pack order (the letters it always had). No DOM here: game.js calls it on
// pickup and the UI before it shows a letter.
export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

// Give every item in `inv` a letter: each keeps its own unless an item earlier
// in the pack already has it; the rest take the lowest free letters in order.
export function packLetters(inv) {
  const used = new Set(), need = [];
  for (const it of inv) {
    const l = it.letter;
    if (typeof l === 'string' && l.length === 1 && LETTERS.includes(l) && !used.has(l)) used.add(l);
    else need.push(it);
  }
  let k = 0;
  for (const it of need) {
    while (used.has(LETTERS[k])) k++;
    it.letter = LETTERS[k] || '';
    used.add(it.letter);
  }
  return inv;
}

// The item in `inv` with letter `key`, or undefined.
export function byLetter(inv, key) {
  packLetters(inv);
  return inv.find((it) => it.letter === key);
}
