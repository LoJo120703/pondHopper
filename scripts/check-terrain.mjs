// Prints terrain numbers at key spots so layout tweaks can be checked without a browser.
import { heightAt, shoreDistance, SHORE_Z, waterDepthAt } from '../src/world/terrain.js';
import { PLATFORM, SHACK, SPAWN, walkable } from '../src/world/layout.js';

console.log('SHORE_Z', SHORE_Z.toFixed(2));
for (const z of [SHORE_Z + 6, SHORE_Z + 3.4, SHORE_Z, SHORE_Z - 3, SHORE_Z - 8, PLATFORM.zMin]) {
  console.log('x=0 z', z.toFixed(1), 'h', heightAt(0, z).toFixed(2), 'd', shoreDistance(0, z).toFixed(1));
}
for (const r of [8, 14, 20, 27, 34, 45, 58]) {
  console.log('cast', r, 'depth', waterDepthAt(0, PLATFORM.zMin - r).toFixed(2));
}
console.log('spawn walkable', walkable(SPAWN.x, SPAWN.z), 'shack ground', heightAt(SHACK.x, SHACK.z).toFixed(2));
let row = '';
for (let x = -8; x <= 14; x += 2) row += heightAt(x, SHORE_Z + 1).toFixed(2) + ' ';
console.log('land row z+1', row);
let max = -9, min = 9;
for (let i = 0; i < 20000; i++) {
  const h = heightAt((Math.random() - 0.5) * 600, (Math.random() - 0.5) * 600);
  max = Math.max(max, h);
  min = Math.min(min, h);
}
console.log('range', min.toFixed(2), max.toFixed(2));
