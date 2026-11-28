import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});

async function inspectAlbumCount(count) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const albums = Array.from({ length: count }, (_, index) => ({
    id: `album-${String(index + 1).padStart(3, '0')}`,
    title: `测试专辑 ${index + 1}`,
    cover: 'cover.jpg',
    tracks: Array.from({ length: index === 1 ? 2 : 1 }, (__, trackIndex) => ({
      number: trackIndex + 1,
      title: `测试歌曲 ${index + 1}-${trackIndex + 1}`,
      file: `tracks/${String(trackIndex + 1).padStart(2, '0')} - 测试歌曲.mp3`,
    })),
  }));
  await page.route('**/assets/albums/catalog.json', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ showPlaceholders: false, albums }),
  }));
  await page.route('**/assets/albums/album-*/cover.jpg', (route) => route.fulfill({
    path: 'public/assets/albums/album-001/cover.jpg',
    contentType: 'image/jpeg',
  }));
  await page.route('**/assets/albums/album-*/tracks/*.mp3', (route) => route.fulfill({
    path: 'public/assets/albums/album-001/tracks/01 - 如何形容我们的以后（intro）.mp3',
    contentType: 'audio/mpeg',
  }));

  await page.goto(`${process.env.VISUAL_URL ?? 'http://127.0.0.1:5173'}?album-test`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__ROOM_ALBUM_TEST__));
  const initial = await page.evaluate(() => window.__ROOM_ALBUM_TEST__.snapshot());
  assert.equal(initial.albumCount, count);
  assert.equal(initial.sleeves.length, count);
  assert.ok(initial.sleeves.every((sleeve) => sleeve.clickableMeshCount >= 2), '每张专辑都应有独立点击网格');
  assert.ok(new Set(initial.sleeves.map(({ x, y }) => `${x}:${y}`)).size === count, '每张专辑应有独立陈列位置');
  assert.equal(new Set(initial.sleeves.map(({ y }) => y)).size, 1, '所有专辑应竖立在同一层板上');

  await page.evaluate(() => {
    window.__ROOM_ALBUM_TEST__.selectAlbum(0);
    window.__ROOM_ALBUM_TEST__.selectTrack(0);
    window.__ROOM_ALBUM_TEST__.selectAlbum(1);
  });
  const switched = await page.evaluate(() => window.__ROOM_ALBUM_TEST__.snapshot());
  assert.equal(switched.activeAlbumTitle, '测试专辑 2');
  assert.equal(switched.trackCount, 2);
  assert.equal(switched.cardCount, 2);
  assert.equal(switched.selectedTrackIndex, 0);
  assert.equal(switched.audioSource, '', '切换专辑时应清空上一张专辑的音频');

  await page.evaluate(() => window.__ROOM_ALBUM_TEST__.simulateTrackEnded());
  const advanced = await page.evaluate(() => window.__ROOM_ALBUM_TEST__.snapshot());
  assert.equal(advanced.selectedTrackIndex, 1, '多曲专辑应在一首结束后进入下一首');
  await page.evaluate(() => window.__ROOM_ALBUM_TEST__.simulateTrackEnded());
  const lastEnded = await page.evaluate(() => window.__ROOM_ALBUM_TEST__.snapshot());
  assert.equal(lastEnded.selectedTrackIndex, 1);
  assert.equal(lastEnded.playbackActive, false, '多曲专辑最后一首结束后应停止');

  await page.evaluate(() => {
    window.__ROOM_ALBUM_TEST__.selectAlbum(0);
    window.__ROOM_ALBUM_TEST__.simulateTrackEnded();
  });
  const ended = await page.evaluate(() => window.__ROOM_ALBUM_TEST__.snapshot());
  assert.equal(ended.trackCount, 1);
  assert.equal(ended.playbackActive, false, '单曲专辑播放结束后应停止');
  assert.deepEqual(errors, []);
  await page.close();
}

await inspectAlbumCount(13);
await inspectAlbumCount(24);
console.log('多专辑浏览器检查通过：13/24 张布局、动态卡片、切换重置、自动下一首和末曲停止均正常。');
await browser.close();
