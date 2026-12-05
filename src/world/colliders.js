// Thin solid things the heightfield and the deck rectangles don't know about:
// railings, posts, pilings, buoys, tree trunks. Structures and props register
// them as they're built; the player walks around them and boats bump off them.
//
//   addPost(x, z, r, { walk, boat })           a vertical post, trunk or buoy
//   addRail(ax, az, bx, bz, r, { walk, boat }) a railing from a to b

const CELL = 4; // metres; posts are bucketed so a query only looks nearby
const MAX_R = 1.5; // biggest post radius a query has to allow for (big bushes)
const grid = new Map(); // walk posts by cell
const boat = []; // posts a boat can hit
const rails = [];

const key = (i, j) => i * 100003 + j;

export function clearColliders() {
  grid.clear();
  boat.length = 0;
  rails.length = 0;
}

export function addPost(x, z, r, { walk = true, boat: forBoats = true } = {}) {
  const p = { x, z, r: Math.min(r, MAX_R) };
  if (walk) {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(p);
  }
  if (forBoats) boat.push(p);
}

export function addRail(ax, az, bx, bz, r = 0.06, { walk = true } = {}) {
  if (!walk) return;
  const dx = bx - ax, dz = bz - az;
  rails.push({ ax, az, dx, dz, ll: dx * dx + dz * dz || 1, r });
}

// How far a body of `radius` at (x, z) overlaps anything you can't walk through (0 = clear).
export function walkOverlap(x, z, radius) {
  let worst = 0;
  const reach = radius + MAX_R;
  const i0 = Math.floor((x - reach) / CELL), i1 = Math.floor((x + reach) / CELL);
  const j0 = Math.floor((z - reach) / CELL), j1 = Math.floor((z + reach) / CELL);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const list = grid.get(key(i, j));
      if (!list) continue;
      for (const p of list) {
        const o = p.r + radius - Math.hypot(x - p.x, z - p.z);
        if (o > worst) worst = o;
      }
    }
  }
  for (const s of rails) {
    let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.ll;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const o = s.r + radius - Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
    if (o > worst) worst = o;
  }
  return worst;
}

// Posts a boat can hit (railings are up on the docks, out of a hull's way).
export function boatPosts() {
  return boat;
}
