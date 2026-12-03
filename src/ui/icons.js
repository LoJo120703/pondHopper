// Inline SVG art for the HUD, shop and fish log so the UI matches the 3D look.

let uid = 0;

const BODY = {
  panfish: { rx: 44, ry: 30 },
  perch: { rx: 48, ry: 21 },
  bass: { rx: 50, ry: 23 },
  catfish: { rx: 52, ry: 17 },
  koi: { rx: 48, ry: 20 },
  trout: { rx: 50, ry: 18 },
  pike: { rx: 56, ry: 14 },
  sturgeon: { rx: 56, ry: 14 },
  drum: { rx: 50, ry: 22 },
  flounder: { rx: 44, ry: 28 },
  jack: { rx: 46, ry: 27 },
  mackerel: { rx: 56, ry: 15 },
  shark: { rx: 56, ry: 15 },
};

// little deterministic dot scatter used by several patterns
function dots(sp, b, cx, cy, n, r, color, { yMin = -0.7, ySpan = 1.1, seed = 0 } = {}) {
  let out = '';
  let s = sp.id.length * 7 + seed;
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    const x = cx - b.rx * 0.75 + (s / 233280) * b.rx * 1.35;
    s = (s * 9301 + 49297) % 233280;
    const y = cy + b.ry * yMin + (s / 233280) * b.ry * ySpan;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${color}" opacity="0.8"/>`;
  }
  return out;
}

export function fishSVG(sp, { silhouette = false, size = 120 } = {}) {
  const id = `f${uid++}`;
  const b = BODY[sp.shape] || BODY.perch;
  const c = sp.colors;
  const cx = 64, cy = 40;
  const tail = `M ${cx - b.rx + 6} ${cy} L ${cx - b.rx - 22} ${cy - b.ry * 0.85} Q ${cx - b.rx - 14} ${cy} ${cx - b.rx - 22} ${cy + b.ry * 0.85} Z`;
  const dorsal = `M ${cx - 18} ${cy - b.ry + 3} Q ${cx - 2} ${cy - b.ry - 16} ${cx + 16} ${cy - b.ry + 4} Z`;
  const belly = `M ${cx - 16} ${cy + b.ry - 3} Q ${cx - 6} ${cy + b.ry + 10} ${cx + 6} ${cy + b.ry - 2} Z`;
  if (silhouette) {
    return `<svg viewBox="0 0 128 80" width="${size}" height="${size * 0.625}" aria-hidden="true">
      <g fill="#5d4a38" opacity="0.28"><path d="${tail}"/><path d="${dorsal}"/><path d="${belly}"/><ellipse cx="${cx}" cy="${cy}" rx="${b.rx}" ry="${b.ry}"/></g>
      <text x="${cx}" y="${cy + 7}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="22" fill="#fff8ea">?</text>
    </svg>`;
  }
  let pattern = '';
  switch (sp.pattern) {
    case 'bars':
    case 'bars-faint': {
      const op = sp.pattern === 'bars' ? 0.7 : 0.3;
      for (let i = 0; i < 6; i++) pattern += `<rect x="${cx - 30 + i * 12}" y="${cy - b.ry}" width="5" height="${b.ry * 1.3}" fill="${c.accent}" opacity="${op}"/>`;
      break;
    }
    case 'stripe':
      pattern = `<path d="M ${cx - b.rx + 8} ${cy} Q ${cx} ${cy - 4} ${cx + b.rx - 18} ${cy - 2}" stroke="${c.accent}" stroke-width="6" fill="none" opacity="0.75" stroke-linecap="round"/>`;
      break;
    case 'spots':
    case 'spots-small':
    case 'speckle': {
      const n = sp.pattern === 'spots' ? 9 : 16;
      const r = sp.pattern === 'spots' ? 4 : 2;
      let s = sp.id.length * 7;
      for (let i = 0; i < n; i++) {
        s = (s * 9301 + 49297) % 233280;
        const x = cx - b.rx * 0.7 + (s / 233280) * b.rx * 1.3;
        s = (s * 9301 + 49297) % 233280;
        const y = cy - b.ry * 0.7 + (s / 233280) * b.ry * 1.1;
        pattern += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c.accent}" opacity="0.7"/>`;
      }
      break;
    }
    case 'trout-spots':
    case 'pale-spots':
    case 'pike-spots':
      pattern = dots(sp, b, cx, cy, 18, sp.pattern === 'pike-spots' ? 2.6 : 2, c.accent, { ySpan: 1.0 });
      break;
    case 'rainbow':
      pattern = `<path d="M ${cx - b.rx} ${cy + 1} Q ${cx} ${cy - 3} ${cx + b.rx - 10} ${cy}" stroke="${c.spot2 || '#e86a8a'}" stroke-width="${b.ry * 0.55}" fill="none" opacity="0.75" stroke-linecap="round"/>` + dots(sp, b, cx, cy, 20, 1.6, c.accent, { yMin: -0.8, ySpan: 1.0 });
      break;
    case 'brown':
      pattern = dots(sp, b, cx, cy, 14, 2.6, c.accent) + dots(sp, b, cx, cy, 7, 2.2, c.spot2 || '#d9442e', { yMin: -0.3, ySpan: 0.6, seed: 31 });
      break;
    case 'brook':
      pattern = `<path d="M ${cx - 36} ${cy - b.ry * 0.6} q 6 -5 12 0 t 12 0 t 12 0 t 12 0 t 12 0" stroke="${c.accent}" stroke-width="3" fill="none" opacity="0.7"/>` + dots(sp, b, cx, cy, 8, 2.2, c.spot2 || '#e2503a', { yMin: -0.2, ySpan: 0.6, seed: 13 });
      break;
    case 'golden':
      pattern = `<path d="M ${cx - b.rx} ${cy + 1} Q ${cx} ${cy - 3} ${cx + b.rx - 10} ${cy}" stroke="${c.spot2 || '#e2503a'}" stroke-width="${b.ry * 0.45}" fill="none" opacity="0.8" stroke-linecap="round"/>`;
      for (let i = 0; i < 6; i++) pattern += `<ellipse cx="${cx - 30 + i * 12}" cy="${cy}" rx="3.5" ry="${b.ry * 0.5}" fill="${c.accent}" opacity="0.35"/>`;
      break;
    case 'chain':
    case 'tiger':
      for (let i = 0; i < 8; i++) pattern += `<path d="M ${cx - 40 + i * 11} ${cy - b.ry} q 5 ${b.ry * 0.6} 0 ${b.ry * 1.3}" stroke="${c.accent}" stroke-width="${sp.pattern === 'tiger' ? 4 : 2.5}" fill="none" opacity="0.65"/>`;
      break;
    case 'scutes':
      for (let i = 0; i < 9; i++) pattern += `<path d="M ${cx - 40 + i * 10} ${cy - b.ry * 0.55} l 3 -3 l 3 3 l -3 3 Z" fill="${c.accent}" opacity="0.85"/>`;
      break;
    case 'tailspot':
    case 'tailspots':
      pattern = `<circle cx="${cx - b.rx + 12}" cy="${cy - 3}" r="5" fill="${c.accent}"/>` + (sp.pattern === 'tailspots' ? `<circle cx="${cx - b.rx + 22}" cy="${cy - 9}" r="4" fill="${c.accent}"/><circle cx="${cx - b.rx + 20}" cy="${cy + 5}" r="3.5" fill="${c.accent}"/>` : '');
      break;
    case 'mottled':
      pattern = dots(sp, b, cx, cy, 10, 5, c.accent, { ySpan: 1.2 }) + dots(sp, b, cx, cy, 8, 2, '#f2eee0', { seed: 17 });
      break;
    case 'koi':
      pattern =`<ellipse cx="${cx - 14}" cy="${cy - 6}" rx="16" ry="11" fill="${c.back}"/><ellipse cx="${cx + 18}" cy="${cy - 2}" rx="11" ry="9" fill="${c.back}"/><circle cx="${cx + 4}" cy="${cy - 10}" r="5" fill="${c.accent}"/>`;
      break;
    default:
  }
  const whiskers = sp.shape === 'catfish'
    ? `<g stroke="${c.accent}" stroke-width="2" fill="none" stroke-linecap="round"><path d="M ${cx + b.rx - 4} ${cy + 3} q 10 4 16 14"/><path d="M ${cx + b.rx - 6} ${cy + 5} q 6 8 6 18"/><path d="M ${cx + b.rx - 4} ${cy} q 12 -2 18 6"/></g>`
    : '';
  const ear = sp.ear ? `<ellipse cx="${cx + b.rx * 0.45}" cy="${cy - 2}" rx="4" ry="5" fill="${sp.ear}"/>` : '';
  return `<svg viewBox="0 0 128 80" width="${size}" height="${size * 0.625}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${c.back}"/><stop offset="0.5" stop-color="${c.side}"/><stop offset="1" stop-color="${c.belly}"/>
      </linearGradient>
      <clipPath id="${id}c"><ellipse cx="${cx}" cy="${cy}" rx="${b.rx}" ry="${b.ry}"/></clipPath>
    </defs>
    <g stroke="#4a3626" stroke-width="2.5" stroke-linejoin="round">
      <path d="${tail}" fill="${c.fin}"/><path d="${dorsal}" fill="${c.fin}"/><path d="${belly}" fill="${c.fin}"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${b.rx}" ry="${b.ry}" fill="url(#${id})"/>
    </g>
    <g clip-path="url(#${id}c)">${pattern}</g>
    ${ear}
    <path d="M ${cx + b.rx * 0.35} ${cy - b.ry * 0.7} Q ${cx + b.rx * 0.25} ${cy} ${cx + b.rx * 0.35} ${cy + b.ry * 0.7}" stroke="#4a3626" stroke-width="1.5" fill="none" opacity="0.4"/>
    <circle cx="${cx + b.rx * 0.62}" cy="${cy - b.ry * 0.25}" r="5.5" fill="#fff"/><circle cx="${cx + b.rx * 0.65}" cy="${cy - b.ry * 0.25}" r="3" fill="#1d1a18"/>
    <ellipse cx="${cx - 6}" cy="${cy - b.ry * 0.55}" rx="${b.rx * 0.45}" ry="3" fill="#fff" opacity="0.25"/>
    ${whiskers}
  </svg>`;
}

export function gearSVG(slot, color, size = 56) {
  const s = `width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"`;
  const st = 'stroke="#4a3626" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  switch (slot) {
    case 'rod':
      return `<svg ${s}><path d="M10 54 L54 10" ${st} fill="none"/><path d="M10 54 L54 10" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/><rect x="8" y="44" width="10" height="14" rx="3" transform="rotate(45 13 51)" fill="#c9a06a" ${st}/><circle cx="24" cy="42" r="6" fill="#d8dde2" ${st}/><path d="M54 10 Q 58 30 50 44" stroke="#e6e1d3" stroke-width="1.5" fill="none"/><circle cx="50" cy="46" r="3.5" fill="#e8433a" ${st}/></svg>`;
    case 'reel':
      return `<svg ${s}><circle cx="30" cy="34" r="18" fill="${color}" ${st}/><circle cx="30" cy="34" r="8" fill="#fff8ea" ${st}/><path d="M30 34 L50 22" ${st}/><circle cx="52" cy="21" r="5" fill="#4a3626"/><rect x="24" y="10" width="12" height="8" rx="2" fill="#8f8a80" ${st}/></svg>`;
    case 'line':
      return `<svg ${s}><rect x="14" y="14" width="36" height="36" rx="6" fill="#fff8ea" ${st}/><rect x="20" y="20" width="24" height="24" rx="12" fill="${color}" ${st}/><circle cx="32" cy="32" r="4" fill="#fff8ea" ${st}/><path d="M44 30 Q 58 36 52 54" stroke="${color}" stroke-width="2.5" fill="none"/></svg>`;
    case 'lure':
      return `<svg ${s}><path d="M32 8 L32 18" ${st}/><ellipse cx="32" cy="36" rx="13" ry="18" fill="${color}" ${st}/><circle cx="32" cy="28" r="3.5" fill="#1d1a18"/><path d="M22 44 Q32 50 42 44" stroke="#4a3626" stroke-width="2" fill="none"/><path d="M32 54 q 0 6 -5 6" ${st} fill="none"/></svg>`;
    case 'boat':
      return `<svg ${s}><path d="M6 34 L58 34 L50 50 L14 50 Z" fill="${color}" ${st}/><path d="M8 38 L56 38" stroke="#fff6e6" stroke-width="3"/><path d="M20 34 L14 18 M44 34 L52 20" ${st}/><path d="M4 56 q 6 -4 12 0 t 12 0 t 12 0 t 12 0 t 12 0" stroke="#3f9aa0" stroke-width="2.5" fill="none"/></svg>`;
    case 'engine':
      return `<svg ${s}><rect x="18" y="8" width="26" height="22" rx="10" fill="${color}" ${st}/><path d="M22 18 L40 18" stroke="#fff6e6" stroke-width="3"/><rect x="27" y="30" width="8" height="18" fill="#3a4044" ${st}/><rect x="22" y="46" width="18" height="7" rx="3" fill="#2f3437" ${st}/><path d="M42 50 l8 -5 M42 50 l8 5" ${st}/></svg>`;
    default:
      return '';
  }
}

export const coinSVG = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#ffd54a" stroke="#a8742a" stroke-width="2.5"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#e0a83a" stroke-width="2"/><text x="16" y="21" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="13" fill="#a8742a">$</text></svg>`;

export function stars(n, max = 5, color = '#ffb627') {
  let s = '';
  for (let i = 0; i < max; i++) s += `<span class="star" style="color:${i < n ? color : 'rgba(90,70,50,0.2)'}">★</span>`;
  return s;
}
