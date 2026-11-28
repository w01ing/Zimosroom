export const ALBUMS_ROOT_URL = '/assets/albums';
export const ALBUM_COVER_FALLBACK_URL = '/assets/album-cover-placeholder.svg';

export function normalizeAlbumCatalog(catalog) {
  return {
    showPlaceholders: catalog.showPlaceholders !== false,
    albums: catalog.albums.map((album) => {
      const root = `${ALBUMS_ROOT_URL}/${encodeURIComponent(album.id)}`;
      return {
        ...album,
        coverUrl: `${root}/${album.cover.split('/').map(encodeURIComponent).join('/')}`,
        tracks: album.tracks.map((track) => ({
          ...track,
          audio: `${root}/${track.file.split('/').map(encodeURIComponent).join('/')}`,
        })),
      };
    }),
  };
}

export function getAlbumShelfLayout(count) {
  if (!Number.isInteger(count) || count < 1 || count > 24) {
    throw new RangeError('Album shelf supports between 1 and 24 albums.');
  }

  const scale = count <= 4 ? 0.84 : 0.76;
  const spread = count === 1 ? 0 : 1.4;
  const spacing = count === 1 ? 0 : spread / (count - 1);
  const startX = -spread / 2;

  return Array.from({ length: count }, (_, column) => ({
    row: 0,
    column,
    x: startX + column * spacing,
    y: 1.71 + (0.94 * scale) / 2,
    z: 0.4 + column * 0.008,
    rotationY: count === 1 ? 0 : -0.045 + (column / (count - 1)) * 0.09,
    rotationZ: ((column % 5) - 2) * 0.009,
    scale,
  }));
}
