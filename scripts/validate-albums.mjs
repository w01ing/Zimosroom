import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const projectRoot = process.cwd();
const albumsRoot = path.join(projectRoot, 'public', 'assets', 'albums');
const catalogPath = path.join(albumsRoot, 'catalog.json');
const errors = [];

const fail = (message) => errors.push(message);
const exists = async (filePath) => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

let catalog;
try {
  catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
} catch (error) {
  console.error(`专辑清单无法读取：${catalogPath}\n${error.message}`);
  process.exit(1);
}

if (typeof catalog.showPlaceholders !== 'boolean') {
  fail('showPlaceholders 必须是 true 或 false。');
}
if (!Array.isArray(catalog.albums) || catalog.albums.length === 0) {
  fail('albums 必须是非空数组。');
} else if (catalog.albums.length > 24) {
  fail('当前柜子最多陈列 24 张专辑。');
}

const albumIds = new Set();
const mappedFiles = new Set();
for (const [albumIndex, album] of (catalog.albums ?? []).entries()) {
  const label = album?.id || `第 ${albumIndex + 1} 张专辑`;
  const expectedId = `album-${String(albumIndex + 1).padStart(3, '0')}`;
  if (!/^album-\d{3}$/.test(album?.id ?? '')) {
    fail(`${label}：id 必须使用 album-NNN 格式。`);
  } else if (album.id !== expectedId) {
    fail(`${label}：按清单顺序应命名为 ${expectedId}。`);
  } else if (albumIds.has(album.id)) {
    fail(`${label}：专辑 id 重复。`);
  } else {
    albumIds.add(album.id);
  }
  if (typeof album?.title !== 'string' || !album.title.trim()) {
    fail(`${label}：title 不能为空。`);
  }

  const albumDir = path.join(albumsRoot, album?.id ?? 'invalid-album');
  if (typeof album?.cover !== 'string' || !album.cover.trim()) {
    fail(`${label}：cover 不能为空。`);
  } else if (path.posix.normalize(album.cover.replaceAll('\\', '/')).includes('../') || path.isAbsolute(album.cover)) {
    fail(`${label}：cover 必须位于该专辑目录内。`);
  } else if (!['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(album.cover).toLowerCase())) {
    fail(`${label}：封面必须是 jpg、png 或 webp。`);
  } else if (!(await exists(path.join(albumDir, album.cover)))) {
    fail(`${label}：找不到封面 ${album.cover}。`);
  }

  if (!Array.isArray(album?.tracks) || album.tracks.length === 0) {
    fail(`${label}：至少需要一首歌曲。`);
    continue;
  }

  const numbers = new Set();
  const titles = new Set();
  for (const [trackIndex, track] of album.tracks.entries()) {
    const trackLabel = `${label} / 第 ${trackIndex + 1} 项`;
    const expectedNumber = trackIndex + 1;
    if (!Number.isInteger(track?.number) || track.number !== expectedNumber) {
      fail(`${trackLabel}：number 应为 ${expectedNumber}。`);
    } else if (numbers.has(track.number)) {
      fail(`${trackLabel}：歌曲序号 ${track.number} 重复。`);
    } else {
      numbers.add(track.number);
    }
    if (typeof track?.title !== 'string' || !track.title.trim()) {
      fail(`${trackLabel}：title 不能为空。`);
    } else if (titles.has(track.title.trim())) {
      fail(`${trackLabel}：歌曲名称重复 ${track.title}。`);
    } else {
      titles.add(track.title.trim());
    }
    if (typeof track?.file !== 'string' || !track.file.trim()) {
      fail(`${trackLabel}：file 不能为空。`);
      continue;
    }
    if (path.extname(track.file).toLowerCase() !== '.mp3') {
      fail(`${trackLabel}：音频必须是 MP3。`);
    }
    const normalizedFile = path.posix.normalize(track.file.replaceAll('\\', '/'));
    if (!normalizedFile.startsWith('tracks/') || normalizedFile.includes('../')) {
      fail(`${trackLabel}：file 必须位于该专辑的 tracks 目录内。`);
      continue;
    }
    const expectedPrefix = `${String(expectedNumber).padStart(2, '0')} - `;
    if (!path.posix.basename(normalizedFile).startsWith(expectedPrefix)) {
      fail(`${trackLabel}：音频文件名必须以“${expectedPrefix}”开头。`);
    }
    const mappingKey = `${album.id}/${normalizedFile}`.toLowerCase();
    if (mappedFiles.has(mappingKey)) {
      fail(`${trackLabel}：音频映射重复 ${track.file}。`);
    } else {
      mappedFiles.add(mappingKey);
    }
    if (!(await exists(path.join(albumDir, ...normalizedFile.split('/'))))) {
      fail(`${trackLabel}：找不到音频 ${track.file}。`);
    }
  }
}

if (errors.length) {
  console.error(`专辑素材校验失败（${errors.length} 项）：`);
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}

const trackCount = catalog.albums.reduce((total, album) => total + album.tracks.length, 0);
console.log(`专辑素材校验通过：${catalog.albums.length} 张专辑，${trackCount} 首歌曲。`);
