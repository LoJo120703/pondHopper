import * as THREE from 'three';
import { textTexture } from '../util/geo.js';
import { toon } from './materials.js';
import { addPost } from './colliders.js';

// A freestanding sign: a plank board on two posts, painted on both faces so it
// reads the right way from either side, with the posts at the ends so nothing
// crosses the lettering.
//
//   text:   lines (or a string) for the front; back: the same unless given
//   tex:    textTexture options (size, font, colors)
//   w, h:   board face size in metres
//   y:      height of the board's centre above the ground
//   x, z, ground, rotY: placement; the front faces +z rotated by rotY
export function createSignboard({ text, back = text, tex, w, h, y, x, z, ground, rotY = 0, post = '#4d3a2a', board = '#e8e2d0', postR = 0.05 }) {
  const g = new THREE.Group();
  const t = 0.06;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, t), toon(board));
  slab.position.y = y;
  slab.castShadow = true;
  g.add(slab);
  const frontMat = toon(0xffffff, { map: textTexture(text, tex) });
  const backMat = back === text ? frontMat : toon(0xffffff, { map: textTexture(back, tex) });
  for (const [side, mat] of [[1, frontMat], [-1, backMat]]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    f.position.set(0, y, side * (t / 2 + 0.003));
    if (side < 0) f.rotation.y = Math.PI;
    g.add(f);
  }
  const px = w / 2 + 0.03 + postR + 0.01;
  const postH = y + h / 2 + 0.12;
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR * 1.15, postH + 0.3, 6), toon(post));
    p.position.set(s * px, postH / 2 - 0.15, 0);
    p.castShadow = true;
    g.add(p);
  }
  g.position.set(x, ground(x, z), z);
  g.rotation.y = rotY;
  // the posts are solid to walk into
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  for (const s of [-1, 1]) addPost(x + s * px * c, z - s * px * sn, postR + 0.07, { boat: false });
  return g;
}
