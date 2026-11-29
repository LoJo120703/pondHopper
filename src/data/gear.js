// Everything sold at Gil's Bait & Tackle. Each slot does one job:
// rod = cast range, reel = timing window, line = snap resistance, lure = what bites.

export const GEAR = {
  rod: [
    { id: 'rod_willow', name: 'Willow Stick', price: 0, castRange: 14, color: '#8a6a44', desc: 'A bendy stick with big dreams. Short casts.' },
    { id: 'rod_fiberglass', name: 'Fiberglass Rod', price: 60, castRange: 20, color: '#e0b13a', desc: 'Sturdy and forgiving. Reaches past the lily pads.' },
    { id: 'rod_graphite', name: 'Graphite Rod', price: 180, castRange: 27, color: '#2b3a55', desc: 'Light and whippy. Gets you into the deep middle.' },
    { id: 'rod_carbon', name: 'Carbon Pro', price: 450, castRange: 34, color: '#c0392b', desc: 'Tournament grade. Old Whiskers territory.' },
  ],
  reel: [
    { id: 'reel_rusty', name: 'Rusty Spincast', price: 0, window: 1.0, color: '#8f8a80', desc: 'Squeaks a bit. Still turns.' },
    { id: 'reel_spinning', name: 'Spinning Reel', price: 50, window: 1.15, color: '#4aa3ff', desc: 'Smooth action, a little more room on timing.' },
    { id: 'reel_baitcaster', name: 'Baitcaster', price: 160, window: 1.3, color: '#59cd90', desc: 'Precise drag. Wider sweet spot on every note.' },
    { id: 'reel_precision', name: 'Precision Reel', price: 400, window: 1.5, color: '#ffb627', desc: 'Buttery bearings. Timing has never felt so easy.' },
  ],
  line: [
    { id: 'line_old', name: 'Old Mono', price: 0, strength: 1.0, color: '#e6e1d3', desc: 'Found in a drawer. Handle with care.' },
    { id: 'line_fresh', name: 'Fresh Mono', price: 40, strength: 1.2, color: '#bfe6ff', desc: 'New spool, less snapping.' },
    { id: 'line_braid', name: 'Braided Line', price: 140, strength: 1.45, color: '#7fd17a', desc: 'Tough woven line. Shrugs off mistakes.' },
    { id: 'line_fluoro', name: 'Fluoro Pro', price: 380, strength: 1.75, color: '#ff9fc4', desc: 'Nearly unbreakable. Fight anything.' },
  ],
  lure: [
    { id: 'lure_bread', name: 'Bread Ball', price: 0, waitMult: 1.0, rarityMult: { common: 1.4, uncommon: 0.8, rare: 0.6, epic: 0.5, legendary: 0.5 }, color: '#f2dca0', desc: 'Panfish love it. Nothing fancy bites.' },
    { id: 'lure_worm', name: 'Earthworm', price: 25, waitMult: 0.85, rarityMult: { common: 1.0, uncommon: 1.15, rare: 1.0, epic: 0.9, legendary: 0.9 }, color: '#d9826a', desc: 'The classic. Everything gives it a look.' },
    { id: 'lure_spinner', name: 'Spinner', price: 90, waitMult: 0.8, rarityMult: { common: 0.8, uncommon: 1.5, rare: 1.3, epic: 1.0, legendary: 1.0 }, color: '#c9d2dc', desc: 'Flashy blade. Bass and crappie go wild.' },
    { id: 'lure_crank', name: 'Crankbait', price: 220, waitMult: 0.8, rarityMult: { common: 0.6, uncommon: 1.1, rare: 1.8, epic: 1.5, legendary: 1.3 }, color: '#ff8a3d', desc: 'Dives deep, wiggles loud. Rare fish notice.' },
    { id: 'lure_golden', name: 'Golden Fly', price: 500, waitMult: 0.75, rarityMult: { common: 0.5, uncommon: 0.9, rare: 1.6, epic: 2.4, legendary: 3.0 }, color: '#ffd54a', desc: 'Legends say it glows at dusk. Big fish only.' },
  ],
  boat: [
    { id: 'boat_rowboat', name: 'Rowboat', price: 300, color: '#4f9fa0', desc: 'Paddle anywhere on the pond, reach the deep holes, and open the world map.' },
    { id: 'boat_jon', name: 'Jon Boat', price: 1200, color: '#8a9aa0', comingSoon: true, desc: 'Flat-bottomed and steady. Needed for Lake Mirren.' },
    { id: 'boat_bass', name: 'Bass Boat', price: 4500, color: '#e2574c', comingSoon: true, desc: 'Fast and sparkly. Opens the Saltmarsh Coast.' },
    { id: 'boat_trawler', name: 'Trawler', price: 18000, color: '#f2b134', comingSoon: true, desc: 'A proper sea boat for the open ocean.' },
  ],
};

export const SLOTS = [
  { key: 'rod', label: 'Rods' },
  { key: 'reel', label: 'Reels' },
  { key: 'line', label: 'Line' },
  { key: 'lure', label: 'Lures' },
  { key: 'boat', label: 'Boats' },
];

export const GEAR_BY_ID = Object.fromEntries(Object.values(GEAR).flat().map((g) => [g.id, g]));

export function gearStat(slot, item) {
  switch (slot) {
    case 'rod': return { label: 'Cast range', value: `${item.castRange} m`, n: item.castRange / 34 };
    case 'reel': return { label: 'Timing window', value: `${Math.round(item.window * 100)}%`, n: item.window / 1.5 };
    case 'line': return { label: 'Line strength', value: `${Math.round(item.strength * 100)}%`, n: item.strength / 1.75 };
    case 'lure': {
      const best = Object.entries(item.rarityMult).sort((a, b) => b[1] - a[1])[0][0];
      return { label: 'Attracts', value: best[0].toUpperCase() + best.slice(1), n: 1 / item.waitMult - 0.4 };
    }
    default: return null;
  }
}
