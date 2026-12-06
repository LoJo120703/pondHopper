// Everything for sale. Each slot does one job:
// rod = cast range, reel = timing window, line = snap resistance, lure = what bites,
// boat = where you can go, engine = how fast a motor boat goes.
// shop: 'gil' sells at Willow Pond, 'bea' sells at Lake Mirren, 'wren' at Bramble River, 'dot' at the coast.
// salt = saltwater gear (salt reels never corrode; salt lures bite at full speed in the salt).

export const GEAR = {
  rod: [
    { id: 'rod_willow', shop: 'gil', name: 'Willow Stick', price: 0, castRange: 14, color: '#8a6a44', desc: 'A bendy stick with big dreams. Short casts.' },
    { id: 'rod_fiberglass', shop: 'gil', name: 'Fiberglass Rod', price: 60, castRange: 20, color: '#e0b13a', desc: 'Sturdy and forgiving. Reaches past the lily pads.' },
    { id: 'rod_graphite', shop: 'gil', name: 'Graphite Rod', price: 180, castRange: 27, color: '#2b3a55', desc: 'Light and whippy. Gets you into the deep middle.' },
    { id: 'rod_carbon', shop: 'gil', name: 'Carbon Pro', price: 450, castRange: 34, color: '#c0392b', desc: 'Tournament grade. Old Whiskers territory.' },
    { id: 'rod_lakeglass', shop: 'bea', name: 'Lake Glass', price: 900, castRange: 40, color: '#3fa7d6', desc: 'Long and limber, built for big open water.' },
    { id: 'rod_titan', shop: 'bea', name: 'Titan Rod', price: 2200, castRange: 48, color: '#6c4bb4', desc: 'A hydraulic arm with a reel seat. Hurls a bait into next week.' },
    { id: 'rod_fly5', shop: 'wren', name: 'Five-Weight Fly Rod', price: 1400, castRange: 26, fly: true, color: '#7a5a3a', desc: 'A light fly rod. False cast on the beat and shoot a fly where trout rise. Flies only.' },
    { id: 'rod_bamboo', shop: 'wren', name: 'Split Bamboo', price: 3200, castRange: 34, fly: true, color: '#d9b26a', desc: "Hand-planed by Wren's grandad. Lays a fly down like a whisper." },
    { id: 'rod_spey', shop: 'wren', name: 'Spey Rod', price: 6800, castRange: 44, fly: true, color: '#2b4a3a', desc: 'A long two-hander that reaches across the whole river.' },
    { id: 'rod_inshore', shop: 'dot', name: 'Inshore Spinner', price: 3800, castRange: 46, salt: true, color: '#2f7a8a', desc: "Light, salt-proof and accurate. Puts a lure right on a tailing red's nose." },
    { id: 'rod_saltfly', shop: 'dot', name: 'Eight-Weight Salt Fly Rod', price: 5200, castRange: 38, fly: true, salt: true, color: '#e8e2d0', desc: 'Punches a crab fly into the sea breeze. Flies only.' },
    { id: 'rod_flatsstick', shop: 'dot', name: 'Flats Stick', price: 7800, castRange: 54, salt: true, color: '#f2b134', desc: 'Long, fast and deadly accurate. The whole flat is in range.' },
  ],
  reel: [
    { id: 'reel_rusty', shop: 'gil', name: 'Rusty Spincast', price: 0, window: 1.0, color: '#8f8a80', desc: 'Squeaks a bit. Still turns.' },
    { id: 'reel_spinning', shop: 'gil', name: 'Spinning Reel', price: 50, window: 1.12, color: '#4aa3ff', desc: 'Smooth action, a little more room on timing.' },
    { id: 'reel_baitcaster', shop: 'gil', name: 'Baitcaster', price: 160, window: 1.25, color: '#59cd90', desc: 'Precise drag. Wider sweet spot on every note.' },
    { id: 'reel_precision', shop: 'gil', name: 'Precision Reel', price: 400, window: 1.4, color: '#ffb627', desc: 'Buttery bearings. Timing has never felt so easy.' },
    { id: 'reel_tournament', shop: 'bea', name: 'Tournament Reel', price: 850, window: 1.55, color: '#e2574c', desc: 'Sealed bearings for big-water fights.' },
    { id: 'reel_prodrag', shop: 'bea', name: 'Pro Drag', price: 2000, window: 1.7, color: '#2b3a55', desc: 'Carbon drag washers. Feels like cheating.' },
    { id: 'reel_clickpawl', shop: 'wren', name: 'Click-Pawl Reel', price: 1300, window: 1.6, color: '#b08a4a', desc: 'Clicks like a clock when a trout runs. Works on any rod.' },
    { id: 'reel_arbor', shop: 'wren', name: 'Large-Arbor Reel', price: 3000, window: 1.85, color: '#3a5a4a', desc: 'Picks up line fast. The widest timing window in the game.' },
    { id: 'reel_sealed', shop: 'dot', name: 'Sealed Salt Spinner', price: 3600, window: 1.95, salt: true, color: '#3fa7d6', desc: 'Fully sealed, so salt never gets in. Rinse-free, worry-free.' },
    { id: 'reel_flatspro', shop: 'dot', name: 'Flats Pro', price: 8200, window: 2.1, salt: true, color: '#f4f1e8', desc: 'Anodised, sealed and silky. The best reel Dot has ever stocked.' },
  ],
  line: [
    { id: 'line_old', shop: 'gil', name: 'Old Mono', price: 0, strength: 1.0, color: '#e6e1d3', desc: 'Found in a drawer. Handle with care.' },
    { id: 'line_fresh', shop: 'gil', name: 'Fresh Mono', price: 40, strength: 1.15, color: '#bfe6ff', desc: 'New spool, less snapping.' },
    { id: 'line_braid', shop: 'gil', name: 'Braided Line', price: 140, strength: 1.3, color: '#7fd17a', desc: 'Tough woven line. Shrugs off mistakes.' },
    { id: 'line_fluoro', shop: 'gil', name: 'Fluoro Pro', price: 380, strength: 1.5, color: '#ff9fc4', desc: 'Nearly unbreakable. Fight anything.' },
    { id: 'line_superbraid', shop: 'bea', name: 'Superbraid', price: 800, strength: 1.7, color: '#ffd54a', desc: 'Eight-strand braid. Pike teeth hate it.' },
    { id: 'line_titan', shop: 'bea', name: 'Titan Line', price: 1900, strength: 1.95, color: '#b06bff', desc: 'Could tow the ferry. Probably has.' },
    { id: 'line_floating', shop: 'wren', name: 'Floating Fly Line', price: 1200, strength: 1.8, color: '#f2c94a', desc: 'Bright and supple. Rides on top of the current.' },
    { id: 'line_riverbraid', shop: 'wren', name: 'River Braid', price: 2600, strength: 2.1, color: '#e2574c', desc: 'Built to hold a fish that has the whole river helping it.' },
    { id: 'line_saltbraid', shop: 'dot', name: 'Salt Braid 20 lb', price: 3000, strength: 2.25, color: '#3fae6a', desc: 'Thin, strong braid that cuts through the sea breeze.' },
    { id: 'line_leader', shop: 'dot', name: 'Braid + Fluoro Leader', price: 6400, strength: 2.45, abrasion: true, color: '#bfe6ff', desc: 'A tough fluorocarbon leader on the end. Oyster bars barely scratch it.' },
  ],
  lure: [
    { id: 'lure_bread', shop: 'gil', name: 'Bread Ball', price: 0, waitMult: 1.0, rarityMult: { common: 1.4, uncommon: 0.8, rare: 0.6, epic: 0.5, legendary: 0.5 }, color: '#f2dca0', desc: 'Panfish love it. Nothing fancy bites.' },
    { id: 'lure_worm', shop: 'gil', name: 'Earthworm', price: 25, waitMult: 0.85, rarityMult: { common: 1.0, uncommon: 1.15, rare: 1.0, epic: 0.9, legendary: 0.9 }, color: '#d9826a', desc: 'The classic. Everything gives it a look.' },
    { id: 'lure_spinner', shop: 'gil', name: 'Spinner', price: 90, waitMult: 0.8, rarityMult: { common: 0.8, uncommon: 1.5, rare: 1.3, epic: 1.0, legendary: 1.0 }, color: '#c9d2dc', desc: 'Flashy blade. Bass and crappie go wild.' },
    { id: 'lure_crank', shop: 'gil', name: 'Crankbait', price: 220, waitMult: 0.8, rarityMult: { common: 0.6, uncommon: 1.1, rare: 1.8, epic: 1.5, legendary: 1.3 }, color: '#ff8a3d', desc: 'Dives deep, wiggles loud. Rare fish notice.' },
    { id: 'lure_golden', shop: 'gil', name: 'Golden Fly', price: 500, waitMult: 0.75, rarityMult: { common: 0.5, uncommon: 0.9, rare: 1.6, epic: 2.4, legendary: 3.0 }, color: '#ffd54a', desc: 'Legends say it glows at dusk. Big fish only.' },
    // single use: buy one per cast. Only the pond's epic and legendary fish will take it.
    { id: 'lure_shiner', shop: 'gil', name: 'Golden Shiner', price: 120, consumable: true, area: 'pond', onlyRarities: ['epic', 'legendary'], waitMult: 0.9, rarityMult: { epic: 1, legendary: 1 }, color: '#f5c542', desc: "A big, lively shiner on a circle hook. One cast and it's gone, but nothing small will touch it: only the pond's epic and legendary fish bite." },
    { id: 'lure_jerkbait', shop: 'bea', name: 'Jerkbait', price: 350, waitMult: 0.8, rarityMult: { common: 0.8, uncommon: 1.2, rare: 1.1, epic: 1.4, legendary: 1.3 }, speciesMult: { pickerel: 1.8, pike: 2.2, tigermuskie: 2.2, oldmirra: 1.6 }, color: '#7fd17a', desc: 'Twitchy minnow. Toothy weed-bed hunters can\'t resist.' },
    { id: 'lure_jig', shop: 'bea', name: 'Lead Jig', price: 300, waitMult: 0.8, rarityMult: { common: 0.9, uncommon: 1.2, rare: 1.3, epic: 1.0, legendary: 1.0 }, speciesMult: { walleye: 2.4, smallmouth: 2.0, rockbass: 1.3 }, color: '#e2574c', desc: 'Hops along the rocks. Walleye candy.' },
    { id: 'lure_spoon', shop: 'bea', name: 'Silver Spoon', price: 280, waitMult: 0.8, rarityMult: { common: 1.0, uncommon: 1.0, rare: 1.4, epic: 1.0, legendary: 1.0 }, speciesMult: { laketrout: 2.4, cisco: 1.8 }, color: '#dfe6ec', desc: 'Wobbles and flashes in open water. Trout chase it.' },
    { id: 'lure_topwater', shop: 'bea', name: 'Topwater Plug', price: 420, topwater: true, targets: 'Bass', waitMult: 0.8, rarityMult: { common: 0.7, uncommon: 1.4, rare: 1.2, epic: 1.3, legendary: 1.0 }, speciesMult: { smallmouth: 2.4, bass: 2.0, pickerel: 1.8, pike: 1.6, tigermuskie: 1.8 }, color: '#c6e04a', desc: 'Cupped-face popper. Scroll down to chug it across the surface. Let it sit and nothing looks.' },
    { id: 'lure_sinker', shop: 'bea', name: 'Deep Sinker Rig', price: 600, waitMult: 0.85, rarityMult: { common: 0.6, uncommon: 0.9, rare: 1.3, epic: 1.6, legendary: 1.6 }, speciesMult: { sturgeon: 2.4, oldmirra: 2.0, laketrout: 1.3 }, color: '#5c6266', desc: 'Straight to the bottom of the channel. For the old giants.' },
    { id: 'fly_bugger', shop: 'wren', name: 'Woolly Bugger', price: 180, fly: true, targets: 'Browns', waitMult: 0.8, rarityMult: { common: 1.0, uncommon: 1.3, rare: 1.4, epic: 0.8, legendary: 0.4 }, speciesMult: { browntrout: 1.8, redeye: 1.6, fallfish: 1.3 }, color: '#3a3f2a', desc: 'A fuzzy streamer that swims through the runs. Sinks, so no rises.' },
    { id: 'fly_caddis', shop: 'wren', name: 'Elk Hair Caddis', price: 220, fly: true, dry: true, targets: 'Brookies', waitMult: 0.8, rarityMult: { common: 1.0, uncommon: 1.4, rare: 1.0, epic: 1.0, legendary: 1.0 }, speciesMult: { rainbow: 1.8, brooktrout: 2.2 }, color: '#c9a86a', desc: 'A dry fly that bobs on the surface. Trout sip it from below.' },
    { id: 'fly_royal', shop: 'wren', name: 'Royal Wulff', price: 520, fly: true, dry: true, targets: 'Goldens', waitMult: 0.75, rarityMult: { common: 0.6, uncommon: 1.0, rare: 1.5, epic: 2.0, legendary: 1.4 }, speciesMult: { goldentrout: 2.4, brooktrout: 1.4 }, color: '#c0392b', desc: "Red, white and peacock. The canyon goldens can't resist it." },
    { id: 'fly_mouse', shop: 'wren', name: 'Mouse Pattern', price: 900, fly: true, dry: true, targets: 'Big browns', waitMult: 0.85, rarityMult: { common: 0.4, uncommon: 0.7, rare: 1.6, epic: 1.4, legendary: 2.6 }, speciesMult: { browntrout: 2.6, oldspeckle: 2.2 }, color: '#8a7a6a', desc: 'A deer-hair mouse you skitter across a pool at dusk. Big browns lose their minds.' },
    { id: 'lure_cork', shop: 'dot', name: 'Popping Cork + Shrimp', price: 480, salt: true, targets: 'Trout', waitMult: 0.75, rarityMult: { common: 1.2, uncommon: 1.1, rare: 1.1, epic: 0.8, legendary: 0.5 }, speciesMult: { speckledtrout: 2.4, ladyfish: 1.6, blackdrum: 1.4, redfish: 1.2 }, color: '#ff8a3d', desc: "A live shrimp under a cork that pops like a feeding fish. Specks can't help themselves." },
    { id: 'lure_saltjerk', shop: 'dot', name: 'Paddle-Tail Jig', price: 560, salt: true, targets: 'Flounder', waitMult: 0.8, rarityMult: { common: 0.9, uncommon: 1.3, rare: 1.3, epic: 1.0, legendary: 0.8 }, speciesMult: { flounder: 2.6, speckledtrout: 1.4, redfish: 1.3, spanishmack: 1.5 }, color: '#e6d79a', desc: 'A soft plastic that thumps along the bottom past the creek mouths.' },
    { id: 'lure_fiddler', shop: 'dot', name: 'Fiddler Crab', price: 380, salt: true, targets: 'Sheepshead', waitMult: 0.85, rarityMult: { common: 0.6, uncommon: 1.4, rare: 1.5, epic: 0.9, legendary: 0.6 }, speciesMult: { sheepshead: 3.0, blackdrum: 2.4, redfish: 1.2 }, color: '#c9784a', desc: 'Fresh from the mud. Drop it by the oysters and pilings for the convicts.' },
    { id: 'lure_goldspoon', shop: 'dot', name: 'Gold Spoon', price: 650, salt: true, targets: 'Redfish', waitMult: 0.75, rarityMult: { common: 0.6, uncommon: 1.6, rare: 1.3, epic: 1.4, legendary: 2.0 }, speciesMult: { redfish: 2.4, jack: 1.6, spanishmack: 1.4, copperback: 2.0 }, color: '#f2c94a', desc: 'A weedless wobbling spoon that flashes gold through the grass. Reds see red.' },
    { id: 'fly_crab', shop: 'dot', name: 'Crab Fly', price: 900, fly: true, salt: true, targets: 'Tailers', waitMult: 0.8, rarityMult: { common: 0.5, uncommon: 1.4, rare: 1.4, epic: 2.0, legendary: 2.4 }, speciesMult: { redfish: 1.8, bonnethead: 2.6, sheepshead: 1.4, copperback: 2.4 }, color: '#8a7a52', desc: 'A weighted little crab that drops in front of a tailing fish and scuttles. Fly rod only.' },
  ],
  boat: [
    { id: 'boat_rowboat', shop: 'gil', name: 'Rowboat', price: 300, color: '#4f9fa0', kind: 'row', desc: 'Paddle anywhere on the pond, reach the deep holes, and open the world map.' },
    { id: 'boat_jon', shop: 'gil', name: 'Jon Boat', price: 1200, color: '#6b8a6e', kind: 'motor', model: 'jon', maxHP: 15, desc: 'Flat-bottomed aluminium with a 5 HP outboard. Your ticket to Lake Mirren.' },
    { id: 'boat_bass', shop: 'bea', name: 'Bass Boat', price: 4500, color: '#e2574c', kind: 'motor', model: 'bass', maxHP: 60, desc: 'Metal-flake fibreglass with a casting deck and a proper console. Takes up to 60 HP. Your ride to the Saltmarsh Coast, one day.' },
    { id: 'boat_skiff', shop: 'dot', name: 'Flats Skiff', price: 7500, color: '#e8e2d0', kind: 'motor', model: 'skiff', maxHP: 60, home: 'coast', desc: 'Shallow-draft with a poling platform. Press R to pole silently across the flats. Stays at the coast.' },
    { id: 'boat_trawler', shop: 'bea', name: 'Trawler', price: 18000, color: '#f2b134', kind: 'motor', maxHP: 150, comingSoon: true, desc: 'A proper sea boat for the open ocean.' },
  ],
  engine: [
    { id: 'eng_5', shop: 'bea', name: '5 HP Outboard', price: 0, hp: 5, color: '#8f8a80', stock: true, desc: 'The little motor that came with your jon boat.' },
    { id: 'eng_9', shop: 'bea', name: '9.9 HP Outboard', price: 600, hp: 9.9, color: '#3fa7d6', desc: 'Twice the shove. Gets you across the lake before lunch.' },
    { id: 'eng_15', shop: 'bea', name: '15 HP Outboard', price: 1400, hp: 15, color: '#e2574c', desc: 'The most a jon boat can handle. Hold onto your hat.' },
    { id: 'eng_25', shop: 'bea', name: '25 HP Outboard', price: 3000, hp: 25, color: '#2b3a55', desc: 'Too much motor for a jon boat. Needs a bass boat.' },
    { id: 'eng_40', shop: 'bea', name: '40 HP Outboard', price: 5200, hp: 40, color: '#f2b134', desc: 'Puts the bass boat up on plane in a heartbeat.' },
    { id: 'eng_60', shop: 'bea', name: '60 HP Outboard', price: 9500, hp: 60, color: '#1d1d22', desc: 'Everything a bass boat can take. The lake gets small fast.' },
  ],
};

export const SLOTS = [
  { key: 'rod', label: 'Rods' },
  { key: 'reel', label: 'Reels' },
  { key: 'line', label: 'Line' },
  { key: 'lure', label: 'Lures' },
  { key: 'boat', label: 'Boats' },
  { key: 'engine', label: 'Engines' },
];

export const GEAR_BY_ID = Object.fromEntries(Object.values(GEAR).flat().map((g) => [g.id, g]));

// top speed (m/s) a motor boat reaches with a given engine
export const motorSpeed = (hp) => 6 * Math.pow(hp / 5, 0.45);

// the biggest engine you own that fits a boat
export function bestEngineFor(boat, owned, equippedId) {
  const fits = (e) => e && owned.includes(e.id) && e.hp <= boat.maxHP;
  const eq = GEAR_BY_ID[equippedId];
  if (fits(eq)) return eq;
  return GEAR.engine.filter(fits).sort((a, b) => b.hp - a.hp)[0] || GEAR.engine[0];
}

export function gearStat(slot, item) {
  switch (slot) {
    case 'rod': return { label: item.fly ? 'Fly cast range' : 'Cast range', value: `${item.castRange} m`, n: item.castRange / 54 };
    case 'reel': return { label: item.salt ? 'Timing window · sealed' : 'Timing window', value: `${Math.round(item.window * 100)}%`, n: item.window / 2.1 };
    case 'line': return { label: item.abrasion ? 'Strength · oyster-proof' : 'Line strength', value: `${Math.round(item.strength * 100)}%`, n: item.strength / 2.45 };
    case 'lure': {
      if (item.onlyRarities) return { label: 'Hooks', value: 'Epic & Legendary only', n: 1 };
      if (item.speciesMult) return { label: 'Targets', value: item.targets ? item.targets : item.name ==='Lead Jig' ? 'Walleye' : item.name === 'Silver Spoon' ? 'Trout' : item.name === 'Jerkbait' ? 'Pike' : 'Deep giants', n: 1 / item.waitMult - 0.4 };
      const best = Object.entries(item.rarityMult).sort((a, b) => b[1] - a[1])[0][0];
      return { label: 'Attracts', value: best[0].toUpperCase() + best.slice(1), n: 1 / item.waitMult - 0.4 };
    }
    case 'engine': return { label: 'Top speed', value: `${item.hp} HP · ${Math.round(motorSpeed(item.hp) * 2.237)} mph`, n: item.hp / 60 };
    case 'boat': return item.maxHP ? { label: 'Max engine', value: `${item.maxHP} HP`, n: item.maxHP / 150 } : null;
    default: return null;
  }
}
