// Runs one demo on the local server in headless Chrome and saves the screens the video uses.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:4317';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars'],
});
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);

const shot = async (name) => { await sleep(700); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name); };
const waitText = (re, ms = 180000) => page.waitForFunction((src) => new RegExp(src, 'i').test(document.body.innerText), { timeout: ms, polling: 1000 }, re.source);

await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle0' });
await sleep(1200);
await shot('01-landing');

await page.click('#try-demo');
await page.waitForSelector('.demo-pick');
await shot('02-pick');

await page.click('[data-sample="0"]');
await page.waitForSelector('main textarea, .editor-wrap textarea');
const BRIEF = 'Kirana Express raised $120M at a $1.4B valuation to add 200 dark stores, mostly in tier-two cities like Indore and Lucknow. Why it matters: quick commerce is testing whether 15-minute delivery can make money outside the metros, where rents are cheaper but order density is unproven. How the money works: average order value rose from 410 to 520 rupees as it added electronics, beauty and pharmacy, and contribution margin is positive in its six oldest cities thanks to brand ads and a membership fee. New cities lose money per order for about nine months until a store reaches enough volume to cover rent and staff. Private label carries roughly double the gross margin. My take: the bet is on density, not geography. The risk is two bigger rivals pushing into the same cities with festive discounting, stretching the payback and burning the new money before stores mature.';
const ta = await page.$('main textarea');
await ta.click();
await page.keyboard.type(BRIEF, { delay: 0 });
await page.evaluate(() => document.querySelector('main textarea').scrollIntoView({ block: 'center' }));
await shot('03-write');

const submit = await page.waitForSelector('xpath/.//button[contains(., "Submit and lock")]');
await submit.click();
await waitText(/Start the interview/);
await page.waitForFunction(() => !/Writing your 10 interview/i.test(document.body.innerText), { timeout: 180000, polling: 1000 });
await page.waitForFunction(() => document.querySelectorAll('.query-link').length > 0, { timeout: 120000, polling: 1000 }).catch(() => {});
await page.evaluate(() => { const h = [...document.querySelectorAll('h2,h3,.stage-heading,.label')].find((e) => /Explore/i.test(e.textContent)); (h ?? document.body).scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); });
await shot('04-explore');

const start = await page.waitForSelector('xpath/.//button[contains(., "Start the interview")]');
await start.click();
await waitText(/QUESTION 1 OF 10/i, 30000);
await sleep(4200); // let the clock run down a little
await shot('05-interview');

const ANSWERS = [
  'Costs per store are mostly fixed: rent, staff, stock and riders on shift. More orders per store spread those costs thinner and let riders batch deliveries, so cost per order falls. Below break-even density every order loses money.',
  '1. Price and mix: private label at about twice the gross margin. 2. Cost of goods: direct farm sourcing to cut the 6% fresh wastage. 3. Other income: brand ads and membership fees.',
  'Contribution per order is about 10% of Rs 520, so roughly Rs 52. A store costing Rs 3 lakh a month needs about 5,800 orders, close to 190 a day, to break even.',
  'Rivals with deeper pockets entering the same cities, one already offering ten-minute delivery on a wider range, and festive discounting that trains customers to expect lower prices.',
];
for (let q = 1; q <= 10; q++) {
  await waitText(new RegExp(`QUESTION ${q} OF 10`, 'i'), 30000);
  await sleep(600);
  const isText = await page.$('main textarea');
  if (isText) {
    await isText.click();
    await page.keyboard.type(ANSWERS[q % ANSWERS.length], { delay: 0 });
  } else {
    await page.keyboard.press(String((q % 4) + 1));
  }
  await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control');
  await sleep(1500);
}
await page.waitForSelector('.verdict-hero', { timeout: 240000 });
await sleep(2500);
await page.evaluate(() => { document.querySelector('.verdict-hero').scrollIntoView({ block: 'start' }); window.scrollBy(0, -120); });
await shot('06-verdict');
await page.evaluate(() => { const q = document.querySelector('.qr-compare, .q-review, [class*="question-review"]'); (q ?? document.querySelector('.invite-cta')).scrollIntoView({ block: 'center' }); });
await shot('07-review');
await page.evaluate(() => document.querySelector('.invite-cta').scrollIntoView({ block: 'center' }));
await shot('08-invite');

await browser.close();
