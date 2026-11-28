import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5173', { waitUntil: 'networkidle' });
await page.waitForSelector('.loading.is-hidden', { state: 'attached' });

const albumPoint = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const label = document.querySelector('#object-label');
  for (let y = 260; y < 520; y += 2) {
    for (let x = 470; x < 660; x += 2) {
      canvas.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: 'mouse',
      }));
      if (label.textContent === '如何形容我们的以后') return { x, y };
    }
  }
  return null;
});

if (!albumPoint) throw new Error('没有在画面中找到可点击的专辑');
await page.locator('canvas').dispatchEvent('pointerdown', {
  bubbles: true,
  button: 0,
  buttons: 1,
  clientX: albumPoint.x,
  clientY: albumPoint.y,
  pointerId: 1,
  pointerType: 'mouse',
});
await page.locator('canvas').dispatchEvent('pointerup', {
  bubbles: true,
  button: 0,
  buttons: 0,
  clientX: albumPoint.x,
  clientY: albumPoint.y,
  pointerId: 1,
  pointerType: 'mouse',
});
await page.waitForTimeout(1250);
await page.screenshot({ path: 'artifacts/album-cover-showcase.png', fullPage: true });
const openDuringShowcase = await page.locator('#album-player').evaluate((player) => player.classList.contains('is-open'));

await page.waitForTimeout(2300);
await page.screenshot({ path: 'artifacts/album-on-player.png', fullPage: true });
const openAfterPlacement = await page.locator('#album-player').evaluate((player) => player.classList.contains('is-open'));

console.log(JSON.stringify({ albumPoint, openDuringShowcase, openAfterPlacement, errors }, null, 2));
await browser.close();
