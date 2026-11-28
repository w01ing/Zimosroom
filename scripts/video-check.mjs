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

const screenPoint = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const label = document.querySelector('#object-label');
  for (let y = 240; y < 520; y += 2) {
    for (let x = 520; x < 900; x += 2) {
      canvas.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: 'mouse',
      }));
      if (label.textContent === '打开视频') return { x, y };
    }
  }
  return null;
});

if (!screenPoint) throw new Error('没有在画面中找到可点击的电脑屏幕');
for (const type of ['pointerdown', 'pointerup']) {
  await page.locator('canvas').dispatchEvent(type, {
    bubbles: true,
    button: 0,
    buttons: type === 'pointerdown' ? 1 : 0,
    clientX: screenPoint.x,
    clientY: screenPoint.y,
    pointerId: 1,
    pointerType: 'mouse',
  });
}

await page.waitForSelector('#video-player.is-open');
await page.waitForFunction(() => [...document.querySelectorAll('.video-card video')]
  .every((video) => Number.isFinite(video.duration)));
await page.locator('#toggle-video-playback').click();
await page.waitForTimeout(1200);
await page.locator('#video-progress').fill('50');
await page.waitForTimeout(150);

const firstVideo = await page.evaluate(() => {
  const video = document.querySelector('.video-card.is-selected video');
  return {
    title: document.querySelector('#current-video-title').textContent,
    cardCount: document.querySelectorAll('.video-card').length,
    duration: video.duration,
    currentTime: video.currentTime,
    paused: video.paused,
    muted: video.muted,
    volume: video.volume,
    audioPipelineConnected: Boolean(video._roomAudioSource),
    audioDecodedBytes: video.webkitAudioDecodedByteCount ?? null,
    progress: Number(document.querySelector('#video-progress').value),
  };
});

await page.locator('.video-card.is-selected').dispatchEvent('wheel', { deltaY: 100 });
await page.waitForTimeout(450);
const secondVideo = await page.evaluate(() => ({
  title: document.querySelector('#current-video-title').textContent,
  selectedSource: document.querySelector('.video-card.is-selected video').currentSrc,
  firstPaused: document.querySelectorAll('.video-card video')[0].paused,
  resources: performance.getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => name.includes('/assets/videos/')),
}));

await page.screenshot({ path: 'artifacts/video-player-desktop.png', fullPage: true });
const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
const mobileErrors = [];
mobilePage.on('console', (message) => {
  if (message.type() === 'error') mobileErrors.push(message.text());
});
mobilePage.on('pageerror', (error) => mobileErrors.push(error.message));
await mobilePage.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5173', { waitUntil: 'networkidle' });
await mobilePage.waitForSelector('.loading.is-hidden', { state: 'attached' });
await mobilePage.bringToFront();
await mobilePage.locator('#video-player').evaluate((player) => {
  player.classList.add('is-open');
  player.setAttribute('aria-hidden', 'false');
});
await mobilePage.waitForFunction(() => Number.parseFloat(getComputedStyle(document.querySelector('#video-player')).opacity) > 0.99);
const mobileLayout = await mobilePage.evaluate(() => {
  const player = document.querySelector('#video-player');
  const cardBox = document.querySelector('.video-card.is-selected').getBoundingClientRect();
  const controlsBox = document.querySelector('.video-playback').getBoundingClientRect();
  const closeButton = document.querySelector('#close-video-player');
  const closeBox = closeButton.getBoundingClientRect();
  return {
    card: { left: cardBox.left, right: cardBox.right, top: cardBox.top, bottom: cardBox.bottom },
    cardAspectRatio: cardBox.width / cardBox.height,
    playerOpacity: getComputedStyle(player).opacity,
    cardOpacity: getComputedStyle(document.querySelector('.video-card.is-selected')).opacity,
    close: {
      left: closeBox.left,
      top: closeBox.top,
      opacity: getComputedStyle(closeButton).opacity,
      visibility: getComputedStyle(closeButton).visibility,
    },
    controlsInsideCard: controlsBox.left >= cardBox.left
      && controlsBox.right <= cardBox.right
      && controlsBox.bottom <= cardBox.bottom,
    closeVisible: closeBox.right <= innerWidth,
  };
});
await mobilePage.screenshot({ path: 'artifacts/video-player-mobile.png', fullPage: true });

console.log(JSON.stringify({ screenPoint, firstVideo, secondVideo, mobileLayout, errors, mobileErrors }, null, 2));
await browser.close();
