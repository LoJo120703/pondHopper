// Prints Lake Mirren terrain numbers at key spots (layout sanity check).
import { heightAt, shoreDistance, waterDepthAt, CAMP, DEEPEST, channelDist } from '../src/areas/lake/terrain.js';

const show = (label, x, z) => console.log(label.padEnd(18), `(${x}, ${z})`, 'h', heightAt(x, z).toFixed(2), 'shore', shoreDistance(x, z).toFixed(1));
show('camp center', CAMP.x, CAMP.z);
for (const z of [22, 15, 13, 11, 8, 2, -2, -6]) show('dock line', 2, z);
show('shack', 9, 29);
show('shop spot', 5.4, 29);
show('campfire', -5, 33);
show('tent', -9, 40);
show('boat moor', 5.5, -4);
show('deepest', DEEPEST.x, DEEPEST.z);
show('channel mid', 6, -78);
show('bay center', -165, 10);
show('point tip', 80, -20);
show('south shore', 0, 105);
let t0 = Date.now();
let n = 0;
for (let i = 0; i < 200000; i++) { heightAt(Math.random() * 400 - 230, Math.random() * 400 - 240); n++; }
console.log('heightAt cost', ((Date.now() - t0) / n * 1000).toFixed(2), 'us/call');
let maxDepth = 0, at = null;
for (let x = -230; x < 170; x += 2) for (let z = -240; z < 160; z += 2) { const d = waterDepthAt(x, z); if (d > maxDepth) { maxDepth = d; at = [x, z]; } }
console.log('max depth', maxDepth.toFixed(2), 'at', at, 'channelDist', channelDist(...at).toFixed(1));
