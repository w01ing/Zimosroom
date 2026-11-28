import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

await mkdir('artifacts', { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const previewUrl = process.env.VISUAL_URL ?? 'http://127.0.0.1:4173';

async function inspect(name, viewport, checkInteraction = false) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(previewUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.loading.is-hidden', { state: 'attached' });
  await page.waitForTimeout(800);

  const canvasStats = await page.locator('canvas').evaluate((canvas) => {
    const sample = document.createElement('canvas');
    sample.width = 64;
    sample.height = 64;
    const context = sample.getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0, sample.width, sample.height);
    const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
    let min = 255;
    let max = 0;
    let sum = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const luminance = pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722;
      min = Math.min(min, luminance);
      max = Math.max(max, luminance);
      sum += luminance;
    }
    return { min: Math.round(min), max: Math.round(max), average: Math.round(sum / (pixels.length / 4)) };
  });

  await page.screenshot({ path: `artifacts/${name}.png`, fullPage: true });
  let interaction = null;
  if (checkInteraction) {
    await page.mouse.click(viewport.width * 0.56, viewport.height * 0.39);
    await page.waitForTimeout(1100);
    interaction = {
      panelOpen: await page.locator('#detail-panel').evaluate((panel) => panel.classList.contains('is-open')),
      title: await page.locator('#detail-title').textContent(),
    };
    await page.screenshot({ path: 'artifacts/room-detail.png', fullPage: true });
  }
  await page.close();
  return { name, viewport, canvasStats, interaction, errors };
}

const desktop = await inspect('room-desktop', { width: 1440, height: 900 }, true);
const mobile = await inspect('room-mobile', { width: 390, height: 844 });
console.log(JSON.stringify([desktop, mobile], null, 2));
await browser.close();
