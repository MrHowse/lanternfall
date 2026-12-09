// The Lore of Ruin: things you have found out about how the sunken city works,
// kept between descents in the Chronicle (chron.lore = { id: night }). Every
// entry is { id, name, text, hint }: `text` is one sentence, and `hint` nudges
// you towards another entry (the sheet shows the hint of your latest find).
// The engine side is src/lore.js; game.discover(id) finds one.
//
// Some entries belong to systems that are not built yet. Those carry
// `later: [words]` and the Lore tab shows them as "still to come": named, not
// counted, and impossible to find (discover() refuses them). The words are what
// player text must not mention until then (tools/test-hints.mjs, tools/test-lore.mjs).
// When a system arrives, its pack registers the entry with api.addLore({ id })
// (or a whole entry): that replaces the placeholder, drops `later`, and the
// entry goes live. A mod adds its own entries with api.addLore({ id, name, text,
// hint }) (see MODDING.md, "The Lore of Ruin").

// Milestones: this many entries found unlocks the Sapper calling (see
// src/data/callings.js, unlock.stat 'lore'), and this many earns a title. Both
// must stay reachable with the live entries alone (tools/test-lore.mjs checks).
export const LORE_SAPPER = 8;
export const LORE_TITLE = 16;
export const LORE_TITLE_TEXT = 'Student of Ruin';

export const LORE = [
  { id: 'ambush', name: 'Ambush', text: 'A blow out of the dark lands harder, because nothing saw it coming.',
    hint: 'A big swing wound up in plain sight can be knocked off its stride.' },
  { id: 'staggered', name: 'Staggered', text: 'Hit something hard while it winds up and the blow it was saving goes nowhere.',
    hint: 'The tiles a monster marks before it strikes are a promise. Keep it by not being there.' },
  { id: 'sidestep', name: 'Sidestep', text: 'A telegraphed blow lands where you were, not where you are.',
    hint: 'A heavy blow does not care whose back it lands on.' },
  { id: 'grudge', name: 'Grudge', text: 'Monsters remember who hurt them, and some will turn on each other for it.',
    hint: 'In the dark, a tap on the lantern tells you more than your eyes do.' },
  { id: 'knock', name: 'The knock', text: 'Rap on the lantern and the echo draws the walls for you, tells you how big the things out there are, and rings hollow on umbral ground.',
    hint: 'Some bridges are only there while nobody is looking at them.' },
  { id: 'echo', later: ['echoes'], name: 'Echoes', text: 'The city replays its last night in pale light, and the dead still point at what they hid.',
    hint: 'Some bridges are only there while nobody is looking at them.' },
  { id: 'unweave', name: 'Unweaving', text: 'Your light unmakes what the dark built: shine on an umbral stair and it simply stops.',
    hint: 'A chasm is a way down too, if you are not fussy about the landing.' },
  { id: 'fell', name: 'The short way down', text: 'You can jump into a chasm on purpose. It is quicker than the stairs, and it hurts more.',
    hint: 'Walk where the map shows nothing, with your shutter down.' },
  { id: 'umbral', name: 'Umbral ground', text: 'Some of the city only exists in the dark. Keep your shutter down and it will hold you up.',
    hint: 'There are stairs that only the dark remembers.' },
  { id: 'shadow-stair', name: 'Shadow stairs', text: 'A stair made of shadow goes down where the lit ones do not, and lets you out somewhere else.',
    hint: 'Some glass is cut from the dark itself.' },
  { id: 'gloam', name: 'Gloamglass', text: 'Gloamglass makes light slide off you, so umbral ground holds you even with the lantern lit.',
    hint: 'Moths are not the only things that cannot leave a light alone.' },
  { id: 'distracted', name: 'Distracted', text: 'A creature that loves light will go to a lantern left on the floor before it comes for you.',
    hint: 'Shy things will not step into your light. Some will wait at its edge all night.' },
  { id: 'shy-wait', name: 'At the edge of the light', text: 'Shy stalkers will not cross into your light. They wait just beyond it, and they are patient.',
    hint: 'A soot magpie likes anything that shines, and your lantern shines.' },
  { id: 'magpie-lantern', name: 'The magpie’s prize', text: 'Leave a lantern lying about and a soot magpie will have it, and will not give it back politely.',
    hint: 'The city’s lamps are dead, not gone. They still remember oil.' },
  { id: 'ignition', later: ['ignition'], name: 'Ignition', text: 'Fire meets oil, and oil remembers what it was for.',
    hint: 'What happens when lightning finds standing water?' },
  { id: 'conduction', later: ['conduction', 'lightning'], name: 'Conduction', text: 'Lightning loves standing water, and everyone standing in it.',
    hint: 'A creature shoved hard into a wall learns about walls.' },
  { id: 'slammed', later: ['slammed'], name: 'Slammed', text: 'Shove something into a wall and the wall wins.',
    hint: 'Two monsters shoved into each other get to know each other.' },
  { id: 'collided', later: ['collided'], name: 'Collided', text: 'Shove one monster into another and they both find out what the other weighs.',
    hint: 'A chasm takes whatever you push into it.' },
  { id: 'dropped', later: ['push it into a chasm', 'shove it into a chasm', 'pushed into a chasm'], name: 'Dropped', text: 'Push something into a chasm and it stops being your problem.',
    hint: 'A lamplighter’s pole has a hook on the end for a reason.' },
  { id: 'hooked', later: ['hooked'], name: 'Hooked', text: 'A lamphook reaches past the end of your arm, and what it catches comes with it.',
    hint: 'Oil does not have to stay in the lantern.' },
  { id: 'spill', later: ['spill', 'spilt'], name: 'Spilt oil', text: 'Oil on the floor is slippery and patient: it waits for a spark.',
    hint: 'Burning things make smoke, and smoke makes everyone a little blind.' },
  { id: 'tallow', later: ['tallow torch'], name: 'Tallow torch', text: 'The ward’s goblins carry tallow torches, and the ward’s floors are greased with tallow. Sooner or later one of them falls.',
    hint: 'Fight the ward’s goblins away from its grease, or make sure they fall into it when you are not standing there.' },
  { id: 'smoke', later: ['smoke'], name: 'Smoke', text: 'Smoke hides you from the light and the light from you. It hides the monsters too.',
    hint: 'The city’s lamps are dead, not gone. They still remember oil.' },
  { id: 'lamp-lit', name: 'Lamplit', text: 'A dead city lamp burns again if you give it some of your oil, and the dark keeps back from it.',
    hint: 'Whatever waits at the bottom is fed by the dark. Light enough lamps and it goes hungry.' },
  { id: 'warden-starved', name: 'A hungry Warden', text: 'Every lamp you relit on the way down left the Warden a little weaker.',
    hint: 'A blow out of the dark lands harder than one in the light.' },
  { id: 'ink-burnt', later: ['ink', 'inkdark', 'inkburn'], name: 'Inkburn', text: 'Creeping inkdark burns away under a bright enough light.',
    hint: 'Your lantern can give everything it has in one breath.' },
  { id: 'flash', later: ['flash'], name: 'Flash', text: 'Throw the shutter wide all at once and everything looking at you is dazzled.',
    hint: 'Narrow the flame enough and light goes in a straight line.' },
  { id: 'lance', later: ['lance'], name: 'Lance', text: 'Pinch the flame down to one beam and it cuts.',
    hint: 'The canals of Bellwater rise and fall, and so does what they carry.' },
  { id: 'swimming', name: 'Swimming', text: 'You can swim the canals, slowly, lantern held up and shuttered. Most things hunting you cannot follow.',
    hint: 'Something you hurt will remember it, and not only about you.' },
  { id: 'tide', later: ['tide'], name: 'The tide', text: 'Bellwater’s canals keep a clock of their own. Learn it and the bridges are yours.',
    hint: 'Not everyone left down there wants you dead. Try the dark, and talk.' },
  { id: 'parley', later: ['parley'], name: 'Parley', text: 'The people who never left will talk to you, but only with your shutter down.',
    hint: 'A blow from the dark lands harder than one in the light.' },
];

// Is this entry one you can find today? (Not one still to come.)
export const loreLive = (e) => !!e && !e.later;
