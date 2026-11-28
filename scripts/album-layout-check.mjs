import assert from 'node:assert/strict';
import { getAlbumShelfLayout, normalizeAlbumCatalog } from '../src/albums.js';

for (const count of [1, 13, 24]) {
  const layout = getAlbumShelfLayout(count);
  assert.equal(layout.length, count, `${count} 张专辑应生成 ${count} 个位置`);
  assert.ok(layout.every(({ row }) => row === 0), '专辑应在同一层板上单排竖立');
  assert.equal(new Set(layout.map(({ x }) => x)).size, count, '每张专辑应有独立横向位置');
  assert.ok(layout.every(({ y }) => y > 2 && y < 2.2), '专辑底边应落在第二层层板上');
  assert.ok(layout.every((item, index) => index === 0 || item.z > layout[index - 1].z), '封套应逐张向前叠放');
}

const mockCatalog = normalizeAlbumCatalog({
  showPlaceholders: false,
  albums: [{
    id: 'album-002',
    title: '测试专辑',
    cover: 'cover.webp',
    tracks: [{ number: 1, title: '测试歌曲', file: 'tracks/01 - 测试歌曲.mp3' }],
  }],
});
assert.equal(mockCatalog.showPlaceholders, false);
assert.equal(mockCatalog.albums[0].coverUrl, '/assets/albums/album-002/cover.webp');
assert.equal(
  mockCatalog.albums[0].tracks[0].audio,
  '/assets/albums/album-002/tracks/01%20-%20%E6%B5%8B%E8%AF%95%E6%AD%8C%E6%9B%B2.mp3',
);

console.log('专辑布局检查通过：1、13、24 张专辑均为层板上的单排竖立叠放。');
