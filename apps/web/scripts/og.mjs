// Draws the link-preview images for shared car pages (public/og/car-history-{en,uk,ru}.png).
//   node scripts/og.mjs            (from apps/web; needs Google Chrome: CHROME=/path/to/chrome)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = join(WEB, 'public/og');
mkdirSync(OUT, { recursive: true });

const data = (path, type) => `data:${type};base64,${readFileSync(join(WEB, path)).toString('base64')}`;
const font = (subset) => `@font-face{font-family:Nunito;font-weight:900;src:url(${data(`node_modules/@fontsource/nunito/files/nunito-${subset}-900-normal.woff2`, 'font/woff2')});unicode-range:${subset === 'latin' ? 'U+0000-00FF' : 'U+0400-04FF'}}`;
const icon = data('public/icons/icon-512.png', 'image/png');

const TITLES = { en: 'Car service history', uk: 'Історія обслуговування авто', ru: 'История обслуживания авто' };

for (const [lang, title] of Object.entries(TITLES)) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    ${font('latin')}${font('cyrillic')}
    body{margin:0;width:1200px;height:630px;background:#FFF8F1;color:#2A2140;font-family:Nunito;font-weight:900;overflow:hidden}
    main{box-sizing:border-box;height:630px;padding:80px;display:flex;align-items:center;gap:72px}
    img{width:320px;height:320px;border-radius:72px;flex:none}
    h1{font-size:84px;line-height:1.05;letter-spacing:-.02em;margin:0}
    p{font-size:44px;color:#C2410C;margin:28px 0 0}
  </style><main><img src="${icon}"><div><h1>${title}</h1><p>CarLog</p></div></main>`;
  const page = join(mkdtempSync(join(tmpdir(), 'og-')), 'og.html');
  writeFileSync(page, html);
  execFileSync(CHROME, ['--headless', '--no-sandbox', '--hide-scrollbars', '--window-size=1200,630',
    '--virtual-time-budget=2000', `--screenshot=${join(OUT, `car-history-${lang}.png`)}`, `file://${page}`], { stdio: 'ignore' });
}
