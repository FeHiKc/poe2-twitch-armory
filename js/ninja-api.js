(function (root) {
  'use strict';

  const POE_NINJA = 'https://poe.ninja';
  const BUILD_INDEX_URL = `${POE_NINJA}/poe2/api/data/build-index-state`;

  // Fallback 64-char SHA-256 hash of the current poe.ninja snapshot
  const FALLBACK_BUILD_HASH = '8b85088b05865c7eca359a99b8fecd568794c6b9f59f7ebdfaea5852b0cffbb5';

  const INDEX_TTL_MS = 10 * 60 * 1000;      // 10 minutes for league list and search index
  const CHARACTER_TTL_MS = 15 * 60 * 1000;  // 15 minutes for character cache
  const FAILED_TTL_MS = 2 * 60 * 1000;      // 2 minutes for 404 errors
  const MAX_CACHED_CHARS = 30;
  const MAX_CACHED_OVERVIEWS = 40;

  const KEYS = {
    INDEX: 'p2a:build-index-state-v3',
    BINDINGS: 'p2a:twitch-bindings',
    CHAR_PREFIX: 'p2a:char:',
    OVERVIEW_PREFIX: 'p2a:overview:'
  };

// Builds the protected character profile request URL
  function characterUrl({ version, account, name, overview }) {
    const hash = version || FALLBACK_BUILD_HASH;
    const url = new URL(`${POE_NINJA}/api/protected/characters/poe2/builds/${encodeURIComponent(hash)}/character`);
    url.searchParams.set('account', account || '');
    url.searchParams.set('name', name || '');
    url.searchParams.set('overview', overview || 'streamers');
    url.searchParams.set('timeMachine', '');
    return url.toString();
  }

  // Builds the protected search request URL for a league or streamers tab
  function searchUrl({ version, overview, query }) {
    const hash = version || FALLBACK_BUILD_HASH;
    const url = new URL(`${POE_NINJA}/api/protected/poe2/builds/${encodeURIComponent(hash)}/search`);
    url.searchParams.set('overview', overview || 'streamers');
    if (query) url.searchParams.set('q', query);
    return url.toString();
  }

  function findSnapshot(state, wanted) {
    const list = Array.isArray(state?.snapshotVersions) ? state.snapshotVersions : [];
    const key = String(wanted || '').trim().toLowerCase();
    if (!key) return null;
    return (
      list.find((s) => String(s?.url || '').toLowerCase() === key) ||
      list.find((s) => String(s?.snapshotName || '').toLowerCase() === key) ||
      list.find((s) => String(s?.name || '').toLowerCase() === key) ||
      null
    );
  }

  // Determines snapshot check priority (streamers first, then remembered league, then active leagues)
  function getSnapshotOrder(state, league, rememberedOverview) {
    const list = Array.isArray(state?.snapshotVersions) ? state.snapshotVersions : [];
    const out = [];
    const push = (snap) => {
      if (!snap?.version || !snap?.snapshotName) return;
      if (out.some((x) => x.snapshotName === snap.snapshotName)) return;
      out.push(snap);
    };

    push(findSnapshot(state, 'streamers'));
    if (rememberedOverview) push(findSnapshot(state, rememberedOverview));
    if (league) push(findSnapshot(state, league));

    for (const snap of list) {
      if (snap.type === 'exp' || !snap.type) push(snap);
    }
    return out;
  }

  function charCacheKey(account, name, version) {
    return `${KEYS.CHAR_PREFIX}${account.toLowerCase()}/${name.toLowerCase()}@${version}`;
  }

  function overviewCacheKey(account, name) {
    return `${KEYS.OVERVIEW_PREFIX}${account.toLowerCase()}/${name.toLowerCase()}`;
  }

  function isFresh(entry, now = Date.now()) {
    if (!entry || typeof entry.at !== 'number') return false;
    const ttl = entry.ok ? CHARACTER_TTL_MS : FAILED_TTL_MS;
    return now - entry.at < ttl;
  }

  function pruneByPrefix(allStorageItems, prefix, max) {
    const entries = Object.keys(allStorageItems || {})
      .filter((k) => k.startsWith(prefix))
      .map((k) => ({ key: k, at: Number(allStorageItems[k]?.at) || 0 }))
      .sort((a, b) => a.at - b.at);

    return entries.slice(0, Math.max(0, entries.length - max)).map((x) => x.key);
  }

  function getPruneKeys(allStorageItems, max = MAX_CACHED_CHARS) {
    return [
      ...pruneByPrefix(allStorageItems, KEYS.CHAR_PREFIX, max),
      ...pruneByPrefix(allStorageItems, KEYS.OVERVIEW_PREFIX, MAX_CACHED_OVERVIEWS)
    ];
  }

  root.PoE2NinjaApi = {
    POE_NINJA,
    BUILD_INDEX_URL,
    FALLBACK_BUILD_HASH,
    INDEX_TTL_MS,
    CHARACTER_TTL_MS,
    KEYS,
    characterUrl,
    searchUrl,
    findSnapshot,
    getSnapshotOrder,
    charCacheKey,
    overviewCacheKey,
    isFresh,
    getPruneKeys
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);