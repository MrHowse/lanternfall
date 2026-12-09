// The lantern arts pack: Flash and Lance (src/lanternarts.js, numbers and
// words in src/data/lanternarts.js), registered the way any mod would.
export default {
  name: 'lanternarts',
  setup(api) {
    // The tiles a Lance lit stay lit for a while: radius-0 lights of kind 'lance'.
    api.filter('lightSources', (g, list) => g.lanceLights(list));
    // ...and go dark again when their time is up.
    api.on('turn', (g) => g.lanceTurn());
    // The Lore of Ruin entries these make findable (they were "still to come"),
    // with their text brought in line with what the arts really do.
    api.addLore?.({ id: 'flash', text: 'Throw the shutter wide all at once and everything standing in your light is dazzled. Things of the dark burn in it.' });
    api.addLore?.({ id: 'lance', text: 'Pinch the flame down to one beam: what it touches is marked, and the line it draws stays lit.' });
  },
};
