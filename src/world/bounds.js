// Map edges for boats. An area can export `bounds`:
//   { minX, maxX, minZ, maxZ, soft, hard, warning }
// Inside the box the boat is free. Past an edge, a current builds up over the
// next `soft` metres that pushes the boat back in (strong enough to beat full
// throttle), and `hard` metres out it can't go any further at all.

const _out = { s: 0, nx: 0, nz: 0 };

// How far (x, z) is outside the box, and the inward direction.
export function outsideBounds(b, x, z, out = _out) {
  const dx = x < b.minX ? b.minX - x : x > b.maxX ? b.maxX - x : 0;
  const dz = z < b.minZ ? b.minZ - z : z > b.maxZ ? b.maxZ - z : 0;
  out.s = Math.hypot(dx, dz);
  out.nx = out.s > 0 ? dx / out.s : 0;
  out.nz = out.s > 0 ? dz / out.s : 0;
  return out;
}

// Pull (x, z) back to no more than `hard` metres outside the box.
export function clampToBounds(b, pos) {
  const h = b.hard ?? 30;
  pos.x = Math.min(b.maxX + h, Math.max(b.minX - h, pos.x));
  pos.z = Math.min(b.maxZ + h, Math.max(b.minZ - h, pos.z));
}
