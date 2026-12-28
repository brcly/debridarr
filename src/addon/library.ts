import { parseReleaseTitle } from '../search/parse.js';
import type { Transfer, TransferService } from '../application/transfers.js';
import { LIBRARY_CATALOG_ID } from './manifest.js';
import { streamLabel } from './presentation.js';
import type { StremioStream } from './streams.js';
import { libraryId, parseDbId } from '../domain/ids.js';

export { libraryId, parseDbId };

export function catalogExtras(raw: string | undefined): { skip: number; search: string } {
  if (!raw) return { skip: 0, search: '' };
  const params = new URLSearchParams(raw.replaceAll('/', '&'));
  const skipRaw = params.get('skip');
  const skip = skipRaw && /^\d{1,6}$/.test(skipRaw) ? Number(skipRaw) : 0;
  return { skip, search: (params.get('search') ?? '').trim() };
}

export type LibraryCatalogType = 'movie' | 'series' | 'other';

// Keyless poster service from the Stremio ecosystem (the addon SDK example
// builds catalog previews with this URL shape). No provider call or API key
// is needed to render a poster for an IMDb id.
export function posterUrl(imdbId: string): string {
  return `https://images.metahub.space/poster/medium/${imdbId}/img`;
}

// Best-effort clean title from a release name: everything before the year or
// episode marker, separators flattened. Falls back to the stored name when
// nothing usable remains; the detail page title comes from Cinemeta anyway.
export function cleanTitle(name: string): string {
  const cut = name.split(/\b(?:19|20)\d{2}\b|\bs\d{1,4}e\d{1,4}\b/i)[0] ?? '';
  const title = cut.replace(/[._]+/g, ' ').replace(/[\s([{-]+$/, '').trim();
  return title || name;
}

// Stremio catalog rows for the library. Transfers linked to a media id are
// browsable as that movie/series (bare IMDb id, poster, one row per title
// however many copies are stored); unlinked hand-added torrents stay in the
// `other` catalog under their `db:` id.
export function libraryMetas(
  items: Transfer[],
  type: LibraryCatalogType = 'other',
  extras: { skip?: number; search?: string } = {},
) {
  const needle = extras.search?.trim().toLowerCase();
  let metas: { id: string; type: string; name: string; posterShape: string; poster?: string; description?: string }[];
  if (type === 'other') {
    metas = items.filter(item => !item.media).map(item => ({
      id: libraryId(item.id),
      type: 'other',
      name: item.name,
      posterShape: 'square',
    }));
  } else {
    const seen = new Set<string>();
    metas = [];
    for (const item of items) {
      if (item.media?.type !== type || seen.has(item.media.imdbId)) continue;
      seen.add(item.media.imdbId);
      metas.push({
        id: item.media.imdbId,
        type,
        name: cleanTitle(item.name),
        poster: posterUrl(item.media.imdbId),
        posterShape: 'poster',
        description: 'In your Debridarr library.',
      });
    }
  }
  if (needle) metas = metas.filter(meta => meta.name.toLowerCase().includes(needle) || meta.id.toLowerCase().includes(needle));
  const skip = extras.skip ?? 0;
  if (skip > 0) metas = metas.slice(skip);
  return { metas };
}

export function libraryMeta(items: Transfer[], id: string): { meta: unknown } | undefined {
  const hash = parseDbId(id);
  const item = hash && items.find(i => i.id === hash);
  if (!item) return undefined;
  const metaId = libraryId(item.id);
  return { meta: {
    id: metaId,
    type: 'other',
    name: item.name,
    description: item.media ? `Linked to ${item.media.imdbId}.` : 'Added to your Debridarr library by hand.',
    behaviorHints: { defaultVideoId: metaId },
    videos: [{ id: metaId, title: item.name, released: new Date(item.addedAt).toISOString() }],
  } };
}

// Every playable file in a store torrent can be selected without starting a
// download while browsing. Never throws.
export async function getStoreStreams(id: string, service: TransferService): Promise<{ streams: StremioStream[] }> {
  const hash = parseDbId(id);
  if (!hash) return { streams: [] };
  try {
    const links = await service.links(hash);
    return { streams: links.map(({ url, file }) => ({
      ...streamLabel(file.path.split('/').at(-1)!, parseReleaseTitle(file.path), file.bytes,
        file.selected ? { cache: { progress: file.progress } } : {}),
      url,
      behaviorHints: { notWebReady: true, bingeGroup: `debridarr-store-${hash.slice(0, 8)}` },
    })) };
  } catch {
    return { streams: [] };
  }
}

export { LIBRARY_CATALOG_ID };
