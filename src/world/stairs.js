// A flight of steps from a deck down to the ground. The same description builds
// the step meshes and answers "how high is the walking surface here", so the
// player's feet land on every tread instead of sliding the whole height at once.
//
//   along:  'x' or 'z', the direction the steps run
//   dir:    +1 if walking away from the deck increases that coordinate, else -1
//   start:  coordinate of the deck edge where the first tread begins
//   across: [min, max] extent of the treads on the other axis
//   deckY:  deck surface height
//   ground: (x, z) => terrain height, used to size the flight
//   depth:  tread depth (default 0.4)
//   rise:   target riser height (default 0.2)

export function makeStair({ along, dir, start, across, deckY, ground, depth = 0.4, rise = 0.2 }) {
  const at = (d) => (along === 'x' ? [start + dir * d, (across[0] + across[1]) / 2] : [(across[0] + across[1]) / 2, start + dir * d]);
  // size the flight to the ground about where it ends, then settle it once
  let n = 1;
  for (let k = 0; k < 3; k++) {
    const g = ground(...at(n * depth + 0.2));
    n = Math.max(1, Math.round((deckY - g) / rise) - 1);
  }
  const g = ground(...at(n * depth + 0.2));
  const step = (deckY - g) / (n + 1);
  const tops = [];
  for (let i = 0; i < n; i++) tops.push(deckY - step * (i + 1));
  return { along, dir, start, across, depth, tops, deckY, bottom: g };
}

// Height of the tread under (x, z), or null when not on these steps.
export function stairY(stairs, x, z) {
  for (const s of stairs) {
    const a = s.along === 'x' ? x : z;
    const c = s.along === 'x' ? z : x;
    if (c < s.across[0] || c > s.across[1]) continue;
    const d = (a - s.start) * s.dir;
    if (d < 0 || d >= s.depth * s.tops.length) continue;
    return s.tops[Math.floor(d / s.depth)];
  }
  return null;
}

// Solid block treads for the mesh: each block reaches down below the ground.
export function stairParts(s, part, box, colors) {
  const out = [];
  const w = s.across[1] - s.across[0];
  const mid = (s.across[0] + s.across[1]) / 2;
  s.tops.forEach((top, i) => {
    const bottom = s.bottom - 0.25;
    const a = s.start + s.dir * (i + 0.5) * s.depth;
    const color = colors[i % colors.length];
    const o = { y: (top + bottom) / 2, sy: top - bottom };
    if (s.along === 'x') Object.assign(o, { x: a, z: mid, sx: s.depth, sz: w });
    else Object.assign(o, { x: mid, z: a, sx: w, sz: s.depth });
    out.push(part(box, color, o));
    // a slightly darker nosing strip along the front edge reads as a step edge
    const nose = s.start + s.dir * (i + 1) * s.depth - s.dir * 0.03;
    const n = { y: top - 0.02, sy: 0.05 };
    if (s.along === 'x') Object.assign(n, { x: nose, z: mid, sx: 0.06, sz: w + 0.02 });
    else Object.assign(n, { x: mid, z: nose, sx: w + 0.02, sz: 0.06 });
    out.push(part(box, '#5d4330', n));
  });
  return out;
}
