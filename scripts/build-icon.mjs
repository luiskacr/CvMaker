// Renders the app icon from the SVG sources in desktop/build/icon-src/:
//   desktop/build/CvMaker.icon   Icon Composer bundle (macOS 26+): layers on a solid fill. macOS derives the
//                                dark, tinted and clear appearances from it. Also used to generate the .icns.
//   desktop/build/icon.png       flat 1024 px icon for Windows and Linux.
//   src/app/icon.png             256 px favicon for the web version.
// Usage: node scripts/build-icon.mjs   (needs Chrome or Edge, like PDF export)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve(import.meta.dirname, '..');
const src = (name) => readFileSync(path.join(root, 'desktop/build/icon-src', `${name}.svg`), 'utf8');
const bundle = path.join(root, 'desktop/build/CvMaker.icon');
mkdirSync(path.join(bundle, 'Assets'), { recursive: true });

const browser = await chromium
  .launch({ channel: 'chrome' })
  .catch(() => chromium.launch({ channel: 'msedge' }));
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
const render = async (svgs, file) => {
  const layers = svgs.map((s) => `<div style="position:absolute;inset:0">${s}</div>`).join('');
  await page.setContent(`<html><body style="margin:0;background:transparent">${layers}</body></html>`);
  writeFileSync(
    file,
    await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024 } }),
  );
};
await render([src('sheet')], path.join(bundle, 'Assets/sheet.png'));
await render([src('check')], path.join(bundle, 'Assets/check.png'));
await render([src('background'), src('sheet'), src('check')], path.join(root, 'desktop/build/icon.png'));
// Favicon for the web version (Next.js serves src/app/icon.png), 256 px.
await page.setViewportSize({ width: 256, height: 256 });
await page.setContent(
  `<html><body style="margin:0;background:transparent"><div style="width:1024px;height:1024px;transform:scale(0.25);transform-origin:0 0;position:relative">${[src('background'), src('sheet'), src('check')].map((s) => `<div style="position:absolute;inset:0">${s}</div>`).join('')}</div></body></html>`,
);
writeFileSync(path.join(root, 'src/app/icon.png'), await page.screenshot({ omitBackground: true }));
await browser.close();

const group = (image, name) => ({
  'blur-material': null,
  layers: [
    {
      glass: true,
      hidden: false,
      'image-name': image,
      name,
      position: { scale: 1.2, 'translation-in-points': [0, 0] },
    },
  ],
  lighting: 'individual',
  shadow: { kind: 'neutral', opacity: 0.5 },
  specular: true,
  translucency: { enabled: true, value: 0.5 },
});
const icon = {
  // The app's green (#17634d).
  fill: { solid: 'srgb:0.09020,0.38824,0.30196,1.00000' },
  // Icon Composer draws the first group on top.
  groups: [group('check.png', 'check'), group('sheet.png', 'sheet')],
  'supported-platforms': { circles: ['watchOS'], squares: 'shared' },
};
writeFileSync(path.join(bundle, 'icon.json'), JSON.stringify(icon, null, 2) + '\n');
console.log('Icon written to desktop/build/CvMaker.icon and desktop/build/icon.png');
