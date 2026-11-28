import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const page = await browser.newPage();
await page.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5173', { waitUntil: 'networkidle' });

const files = Array.from({ length: 13 }, (_, index) => `${String(index + 1).padStart(2, '0')}.mp3`);
const metadata = await page.evaluate(async (audioFiles) => Promise.all(audioFiles.map((file) => new Promise((resolve, reject) => {
  const audio = new Audio(`/assets/audio/${file}`);
  audio.preload = 'metadata';
  audio.addEventListener('loadedmetadata', () => resolve({ file, duration: audio.duration }), { once: true });
  audio.addEventListener('error', () => reject(new Error(`无法读取 ${file}`)), { once: true });
  audio.load();
}))), files);

console.log(JSON.stringify(metadata, null, 2));
await browser.close();
