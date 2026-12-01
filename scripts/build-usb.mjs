// Bundles the built game into ONE self-contained HTML file that runs by
// double-clicking it (file://), e.g. from a USB stick. Browsers block separate
// module scripts on file:// pages, but inline scripts are fine.
//   npm run build:usb   ->   usb/Pond Hopper.html
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
let html = readFileSync(join(dist, 'index.html'), 'utf8');

// inline the stylesheet(s)
html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?(assets\/[^"]+\.css)"[^>]*>/g, (_, file) => {
  const css = readFileSync(join(dist, file), 'utf8');
  return `<style>\n${css}\n</style>`;
});

// pull the module script(s) out of the head and inline them at the end of <body>,
// so the page's elements exist before the game boots
const scripts = [];
html = html.replace(/<script type="module" crossorigin src="\.?\/?(assets\/[^"]+\.js)"><\/script>\s*/g, (_, file) => {
  // a literal "</script" inside the code would end the tag early
  scripts.push(readFileSync(join(dist, file), 'utf8').replace(/<\/script/gi, '<\\/script'));
  return '';
});
if (!scripts.length) throw new Error('No module script found in dist/index.html. Did the build change shape?');
html = html.replace('</body>', () => scripts.map((js) => `<script type="module">\n${js}\n</script>`).join('\n') + '\n</body>');

const leftover = html.match(/(src|href)="\.?\/?assets\/[^"]+"/g);
if (leftover) throw new Error('Some assets were not inlined: ' + leftover.join(', '));

mkdirSync('usb', { recursive: true });
const out = join('usb', 'Pond Hopper.html');
writeFileSync(out, html);
const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`Wrote ${out} (${kb} KB), ${readdirSync(join(dist, 'assets')).length} assets inlined.`);
