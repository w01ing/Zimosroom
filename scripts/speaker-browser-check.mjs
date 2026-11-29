import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

await page.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5174', { waitUntil: 'networkidle' });
await page.waitForSelector('.loading.is-hidden', { state: 'attached' });
await page.waitForTimeout(800);

const speakers = [
  { side: '左侧', center: { x: 707, y: 398 } },
  { side: '右侧', center: { x: 951, y: 442 } },
];

async function findSpeakerPoint({ side, center }) {
  for (let radius = 0; radius <= 50; radius += 5) {
    for (let y = center.y - radius; y <= center.y + radius; y += 5) {
      for (let x = center.x - radius; x <= center.x + radius; x += 5) {
        await page.mouse.move(x, y);
        const label = await page.locator('#object-label').textContent();
        if (label?.startsWith(`${side}音响暖光`)) return { x, y };
      }
    }
  }
  throw new Error(`无法命中${side}音响`);
}

const leftPoint = await findSpeakerPoint(speakers[0]);
const rightPoint = await findSpeakerPoint(speakers[1]);
await page.mouse.click(leftPoint.x, leftPoint.y);
assert.equal(await page.locator('#object-label').textContent(), '左侧音响暖光 · 已开启');
await page.mouse.move(rightPoint.x, rightPoint.y);
assert.equal(await page.locator('#object-label').textContent(), '右侧音响暖光 · 已关闭');
await page.mouse.click(rightPoint.x, rightPoint.y);
assert.equal(await page.locator('#object-label').textContent(), '右侧音响暖光 · 已开启');
await page.mouse.move(leftPoint.x, leftPoint.y);
assert.equal(await page.locator('#object-label').textContent(), '左侧音响暖光 · 已开启');
assert.deepEqual(errors, []);

console.log('音响检查通过：左右暖光可分别开启，状态互不影响。');
await browser.close();
