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
await page.addInitScript(() => {
  const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  if (!NativeAudioContext) return;
  window.__PIANO_OSCILLATOR_STARTS__ = 0;
  class TrackedAudioContext extends NativeAudioContext {
    createOscillator() {
      const oscillator = super.createOscillator();
      const nativeStart = oscillator.start.bind(oscillator);
      oscillator.start = (...args) => {
        window.__PIANO_OSCILLATOR_STARTS__ += 1;
        return nativeStart(...args);
      };
      return oscillator;
    }
  }
  window.AudioContext = TrackedAudioContext;
  window.webkitAudioContext = TrackedAudioContext;
});

await page.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5174', { waitUntil: 'networkidle' });
await page.waitForSelector('.loading.is-hidden', { state: 'attached' });
await page.waitForTimeout(800);

const wantedLabels = ['Do · C4', 'Re · D4', 'Mi · E4'];
const matchingPoints = new Map(wantedLabels.map((label) => [label, []]));
for (let y = 485; y <= 540; y += 3) {
  for (let x = 825; x <= 900; x += 2) {
    await page.mouse.move(x, y);
    const label = await page.locator('#object-label').textContent();
    if (matchingPoints.has(label)) matchingPoints.get(label).push({ x, y });
  }
}

for (const label of wantedLabels) {
  const points = matchingPoints.get(label);
  assert.ok(points.length >= 3, `应能稳定命中 ${label} 琴键`);
  const point = points[Math.floor(points.length / 2)];
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(180);
  assert.equal(await page.locator('#object-label').textContent(), label);
}

assert.equal(await page.locator('#detail-panel').evaluate((panel) => panel.classList.contains('is-open')), false);
assert.equal(await page.evaluate(() => window.__PIANO_OSCILLATOR_STARTS__), 6, '每个琴键应启动基音和二次谐波');
assert.deepEqual(errors, []);
console.log('电子琴检查通过：Do、Re、Mi 均可独立点击发声，且不会打开物件详情。');
await browser.close();
