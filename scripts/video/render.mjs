// Renders journey.html frame by frame. Usage:
//   node render.mjs stills 2 5 7.5 ...   -> stills/t-<s>.png
//   node render.mjs frames               -> frames/f00000.jpg ... (30 fps, 30 s)
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [mode, ...times] = process.argv.slice(2);
const FPS = 30, DURATION = 30;

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars', '--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });
await page.goto(pathToFileURL(join(here, 'journey.html')).href, { waitUntil: 'networkidle0' });
await page.evaluate(() => window.ready);

async function at(t) {
  await page.evaluate(async (t) => {
    window.render(t);
    await document.getElementById('stimg').decode().catch(() => {});
    window.render(t);
  }, t);
}

if (mode === 'stills') {
  mkdirSync(join(here, 'stills'), { recursive: true });
  for (const t of times.map(Number)) {
    await at(t);
    await page.screenshot({ path: join(here, 'stills', `t-${t}.png`) });
  }
} else {
  const out = join(here, 'frames');
  mkdirSync(out, { recursive: true });
  for (let f = 0; f < FPS * DURATION; f++) {
    await at(f / FPS);
    await page.screenshot({ path: join(out, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
    if (f % 150 === 0) console.log('frame', f);
  }
}
await browser.close();
