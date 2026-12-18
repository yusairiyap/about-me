// Fails if index.html or 404.html points at a local file that does not exist.
import { readFileSync, existsSync } from 'node:fs';

let bad = 0;
for (const page of ['index.html', '404.html']) {
  const html = readFileSync(page, 'utf8');
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(ref)) continue;
    const path = ref.replace(/^\/about-me\//, '').replace(/^\.\//, '').split('?')[0];
    if (!path || path.endsWith('/')) continue;
    if (!existsSync(path)) { console.error(`${page}: missing ${ref}`); bad++; }
  }
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
    if (!html.includes(`id="${id}"`)) { console.error(`${page}: no element with id="${id}"`); bad++; }
  }
}
const css = readFileSync('styles/site.css', 'utf8');
for (const [, ref] of css.matchAll(/@import url\("\.\/([^"]+)"\)/g)) {
  if (!existsSync(`styles/${ref}`)) { console.error(`site.css: missing ${ref}`); bad++; }
}
if (bad) process.exit(1);
console.log('All local links and assets found.');
