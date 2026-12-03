// World map destinations. Areas without `playable` are
// placeholders that show their requirements so progression reads clearly.
// x/y are positions on the 1000x620 map illustration.

export const AREAS = [
  {
    id: 'pond', name: 'Willow Pond', x: 170, y: 455, fee: 0, boat: null, playable: true,
    desc: 'A sleepy pond with a creaky dock and a bait shack. Where every angler starts.',
    fish: 8,
  },
  {
    id: 'lake', name: 'Lake Mirren', x: 430, y: 300, fee: 1500, boat: 'boat_jon', playable: true,
    desc: "Big open water ringed with pines. Camp on the island, gas up at Bea's Marina, and chase pike, walleye and lake trout across five zones.",
    fish: 10,
  },
  {
    id: 'river', name: 'Bramble River', x: 560, y: 505, fee: 3000, boat: 'boat_jon', playable: true,
    // also need to have properly fished the lake
    needs: { area: 'lake', species: 6 },
    desc: "Fast water and cold pools. Motor upriver from Wren's mill against the current, then wade the gravel bars where trout rise at sunset.",
    fish: 9,
  },
  {
    id: 'coast', name: 'Saltmarsh Coast', x: 735, y: 335, fee: 6000, boat: 'boat_bass', playable: true,
    needs: { area: 'river', species: 6 },
    desc: "Spartina marsh, oyster bars and grass flats on the Gulf. Work the tides from Dot's stilt fish camp, pole a skiff across the flats, and sight-cast to tailing redfish.",
    fish: 10,
  },
  {
    id: 'ocean', name: 'The Open Blue', x: 885, y: 150, fee: 20000, boat: 'boat_trawler',
    desc: 'Nothing but horizon. Tuna, marlin and legends of the deep.',
    fish: 14,
  },
  {
    id: 'trench', name: '???', x: 905, y: 520, fee: null, boat: null, secret: true,
    desc: 'Fishermen whisper about lights under the water out here...',
    fish: '?',
  },
];

export const AREA_BY_ID = Object.fromEntries(AREAS.map((a) => [a.id, a]));
