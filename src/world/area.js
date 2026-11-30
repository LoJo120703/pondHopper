// The playable area that's currently loaded (pond, lake, ...). Systems read
// geometry, layout and fish rules through this live binding so they work in
// any area. It's set once at boot; travelling reloads into the new area.
export let AREA = null;

export function setArea(area) {
  AREA = area;
}
