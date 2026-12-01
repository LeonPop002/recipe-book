// Renders public/favicon.svg into the PNG icons the PWA manifest needs.
// Usage: node scripts/gen-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
// Full-bleed version (no rounded corners, smaller flame) for maskable / Apple icons.
const fullBleed = svg.replace('rx="112"', 'rx="0"').replace('<path', '<g transform="translate(256 256) scale(0.78) translate(-256 -256)"><path').replace('</svg>', '</g></svg>');

const targets = [
  { file: 'icon-192.png', size: 192, src: svg },
  { file: 'icon-512.png', size: 512, src: svg },
  { file: 'maskable-512.png', size: 512, src: fullBleed },
  { file: 'apple-touch-icon.png', size: 180, src: fullBleed },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${t.size}px;height:${t.size}px}</style>${t.src}`,
  );
  await page.screenshot({ path: `public/icons/${t.file}`, omitBackground: true });
  console.log('wrote', t.file);
}
await browser.close();
