import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const page = await browser.newPage();
await page.goto(process.env.VISUAL_URL ?? 'http://127.0.0.1:5173', { waitUntil: 'networkidle' });

const catalog = JSON.parse(await page.locator('body').evaluate(async () => (
  fetch('/assets/albums/catalog.json').then((response) => response.text())
)));
const files = catalog.albums.flatMap((album) => album.tracks.map((track) => ({
  album: album.id,
  title: track.title,
  url: `/assets/albums/${album.id}/${track.file.split('/').map(encodeURIComponent).join('/')}`,
})));
const metadata = await page.evaluate(async (audioFiles) => Promise.all(audioFiles.map((file) => new Promise((resolve, reject) => {
  const audio = new Audio(file.url);
  audio.preload = 'metadata';
  audio.addEventListener('loadedmetadata', () => resolve({ ...file, duration: audio.duration }), { once: true });
  audio.addEventListener('error', () => reject(new Error(`无法读取 ${file.url}`)), { once: true });
  audio.load();
}))), files);

console.log(JSON.stringify(metadata, null, 2));
await browser.close();
