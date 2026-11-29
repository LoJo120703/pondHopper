// UI is authored for ~1600x900; scale it up on big screens and down on small ones.
export function uiScale() {
  return Math.min(1.6, Math.max(0.75, Math.min(innerWidth / 1600, innerHeight / 900)));
}

export function applyUiScale() {
  document.documentElement.style.setProperty('--ui', uiScale().toFixed(3));
}
