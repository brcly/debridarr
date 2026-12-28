import type { OperatingMode } from '../settings.js';

export const LIBRARY_CATALOG_ID = 'debridarr-library';

// The manifest depends on the operating mode: `store`/`both` also advertise the
// `db:` id prefix, My Library catalogs (linked transfers as movie/series rows
// keyed by IMDb id, unlinked ones as `other`), and `meta` for the `db:` rows
// so hand-added torrents with no IMDb id are browsable and playable in
// Stremio. Movie/series meta stays with Cinemeta, keyed by the same IMDb id.
export function buildManifest(mode: OperatingMode) {
  const store = mode !== 'search';
  return {
    id: 'org.debridarr.addon',
    version: '0.2.0',
    name: 'Debridarr',
    description: 'Self-hosted streams powered by Prowlarr and your download client. Searches your indexers, downloads your pick, and streams it back — no separate debrid provider needed.',
    resources: [
      { name: 'stream', types: store ? ['movie', 'series', 'other'] : ['movie', 'series'], idPrefixes: store ? ['tt', 'db'] : ['tt'] },
      ...(store ? [{ name: 'meta', types: ['other'], idPrefixes: ['db'] }] : []),
    ],
    types: store ? ['movie', 'series', 'other'] : ['movie', 'series'],
    catalogs: store ? (['movie', 'series', 'other'] as const).map(type => ({
      type, id: LIBRARY_CATALOG_ID, name: 'Debridarr Library',
      extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
    })) : [],
    behaviorHints: { configurable: true, configurationRequired: false },
  };
}
