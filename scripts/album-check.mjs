import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

await mkdir('artifacts', { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const baseUrl = process.env.VISUAL_URL ?? 'http://127.0.0.1:5173';

async function inspect(name, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.loading.is-hidden', { state: 'attached' });
  const roomNotBlocked = await page.evaluate(() => (
    !document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('#album-player')
  ));
  await page.locator('#album-player').evaluate((player) => {
    player.classList.add('is-open');
    player.setAttribute('aria-hidden', 'false');
  });

  if (viewport.width <= 640) {
    await page.locator('.track-card').nth(1).evaluate((card) => card.click());
  } else {
    await page.locator('.track-card.is-selected').dispatchEvent('wheel', { deltaX: 0, deltaY: 100 });
  }
  await page.waitForTimeout(500);
  await page.locator('#toggle-playback').click();
  await page.locator('#track-progress').fill('55');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const player = document.querySelector('#album-player');
    const selectedCard = document.querySelector('.track-card.is-selected');
    const controls = document.querySelector('.card-playback');
    const playerStyle = getComputedStyle(player);
    const cardBox = selectedCard.getBoundingClientRect();
    const controlsBox = controls.getBoundingClientRect();
    return {
      track: document.querySelector('#current-track-number').textContent,
      title: document.querySelector('#current-track-title').textContent,
      cardCount: document.querySelectorAll('.track-card').length,
      currentTime: document.querySelector('#current-time').textContent,
      duration: document.querySelector('#track-duration').textContent,
      audioResource: performance.getEntriesByType('resource')
        .map((entry) => entry.name)
        .find((name) => name.includes('/assets/albums/') && name.includes('/tracks/')) ?? null,
      playing: player.classList.contains('is-playing'),
      progress: Number(document.querySelector('#track-progress').value),
      transparentOverlay: playerStyle.backgroundColor === 'rgba(0, 0, 0, 0)',
      controlsInsideCard: controlsBox.left >= cardBox.left - 2
        && controlsBox.right <= cardBox.right + 2
        && controlsBox.bottom <= cardBox.bottom + 2,
    };
  });

  await page.screenshot({ path: `artifacts/${name}.png`, fullPage: true });
  await page.close();
  return { name, viewport, roomNotBlocked, ...result, errors };
}

const results = [
  await inspect('album-floating-desktop', { width: 1440, height: 900 }),
  await inspect('album-floating-mobile', { width: 390, height: 844 }),
];

console.log(JSON.stringify(results, null, 2));
await browser.close();
