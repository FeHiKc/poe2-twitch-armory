(function () {
  'use strict';

  importScripts('ninja-api.js');
  const Api = globalThis.PoE2NinjaApi;
  const inflight = new Map();

  const ANOINT_CACHE_KEY = 'p2a:anoint-dict-v3';
  const ANOINT_TTL_MS = 24 * 60 * 60 * 1000;
  const ASSET_TREE_URL = 'https://assets.poe.ninja/d/b4b99e0aa87852e9.json';
  const ASSET_STAT_URLS = [
    'https://assets.poe.ninja/d/0090c208a82d5c6b.json',
    'https://assets.poe.ninja/d/d5e4fb335ec8c4a2.json',
    'https://assets.poe.ninja/d/1a5326eebb8621d0.json'
  ];

  async function setupHeaderRules() {
    if (!chrome.declarativeNetRequest) return;
    try {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [1, 2],
        addRules: [
          {
            id: 1,
            priority: 1,
            action: {
              type: 'modifyHeaders',
              requestHeaders: [
                { header: 'Referer', operation: 'set', value: 'https://poe.ninja/poe2/builds/streamers' },
                { header: 'Sec-Fetch-Site', operation: 'set', value: 'same-origin' }
              ]
            },
            condition: {
              urlFilter: '||poe.ninja/api/protected/*',
              resourceTypes: ['xmlhttprequest']
            }
          },
          {
            id: 2,
            priority: 1,
            action: {
              type: 'modifyHeaders',
              requestHeaders: [
                { header: 'Referer', operation: 'set', value: 'https://poe.ninja/poe2/builds/streamers' },
                { header: 'Sec-Fetch-Site', operation: 'set', value: 'same-origin' }
              ]
            },
            condition: {
              urlFilter: '||poe.ninja/poe2/*',
              resourceTypes: ['xmlhttprequest']
            }
          }
        ]
      });
    } catch (e) {
      console.warn('[PoE2 Armory] declarativeNetRequest warning:', e);
    }
  }

  setupHeaderRules();

  function storageGet(keys) {
    return new Promise((resolve) => chrome.storage.local.get(keys, (res) => resolve(res || {})));
  }

  function storageSet(obj) {
    return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
  }

  function storageRemove(keys) {
    if (!keys || !keys.length) return Promise.resolve();
    return new Promise((resolve) => chrome.storage.local.remove(keys, resolve));
  }

  async function pruneCache() {
    const all = await storageGet(null);
    const toDrop = Api.getPruneKeys(all);
    if (toDrop.length) await storageRemove(toDrop);
  }

  function stripMarkup(text) {
    if (typeof text !== 'string') return '';
    return text
      .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
      .replace(/\[([^\]]+)\]/g, '$1');
  }

  function matchRangeRule(ruleStr, val) {
    if (!ruleStr || ruleStr === '#') return true;
    const parts = String(ruleStr).split('|');
    const minStr = parts[0];
    const maxStr = parts[1];
    if (minStr && minStr !== '#' && val < Number(minStr)) return false;
    if (maxStr && maxStr !== '#' && val > Number(maxStr)) return false;
    return true;
  }

  function formatStatFromDict(statId, rawVal, statDict) {
    if (!statId) return null;
    const entries = statDict?.[statId];
    if (!Array.isArray(entries) || !entries.length) return null;

    const val = Number(rawVal);
    const chosen = entries.find((e) => matchRangeRule(e.r, val)) || entries[0];
    if (!chosen?.t) return null;

    let displayVal = val;
    if (chosen.e && String(chosen.e).includes('negate')) {
      displayVal = -displayVal;
    }
    if (chosen.e && String(chosen.e).includes('divide_by_one_hundred')) {
      displayVal = Number((displayVal / 100).toFixed(2));
    }

    const formatted = String(chosen.t).replace(/\{0(?::([^}]+))?\}/g, (_m, fmt) => {
      if (!Number.isFinite(displayVal)) return '';
      if (fmt && fmt.includes('+')) {
        return displayVal > 0 ? `+${displayVal}` : `${displayVal}`;
      }
      return `${displayVal}`;
    });

    return stripMarkup(formatted).replace(/\s*\n\s*/g, ' ').trim();
  }

  function extractNodesList(treeData) {
    if (!treeData || typeof treeData !== 'object') return [];
    const candidate = treeData.nodes || treeData.tree?.nodes || treeData;
    const values = Array.isArray(candidate) ? candidate : Object.values(candidate);
    return values.filter((n) => n && typeof n === 'object' && typeof n.name === 'string' && Array.isArray(n.stats));
  }

  let anointPromise = null;

  async function getAnointMap(force = false) {
    const box = await storageGet([ANOINT_CACHE_KEY]);
    const cached = box[ANOINT_CACHE_KEY];
    if (!force && cached?.map && Object.keys(cached.map).length > 50 && Date.now() - (cached.at || 0) < ANOINT_TTL_MS) {
      return cached.map;
    }

    if (anointPromise) return anointPromise;

    anointPromise = (async () => {
      try {
        const [treeRes, ...statResponses] = await Promise.all([
          fetch(ASSET_TREE_URL),
          ...ASSET_STAT_URLS.map((u) => fetch(u))
        ]);

        if (!treeRes.ok) return cached?.map || {};
        const treeData = await treeRes.json();
        const nodesList = extractNodesList(treeData);

        const mergedStatDict = {};
        for (const res of statResponses) {
          if (!res.ok) continue;
          const part = await res.json();
          if (part && typeof part === 'object') {
            const inner = part.stats && typeof part.stats === 'object' && !Array.isArray(part.stats)
              ? part.stats
              : part;
            Object.assign(mergedStatDict, inner);
          }
        }

        if (!nodesList.length || !Object.keys(mergedStatDict).length) {
          return cached?.map || {};
        }

        const map = {};
        for (const node of nodesList) {
          if (!node.name || !node.stats.length) continue;

          const lines = [];
          for (const st of node.stats) {
            const id = typeof st === 'string' ? st : st?.id;
            const v = typeof st === 'object' ? st?.v : undefined;
            const line = formatStatFromDict(id, v, mergedStatDict);
            if (line) lines.push(line);
          }

          if (lines.length) {
            const key = String(node.name).trim().toLowerCase();
            const isPriority = Boolean(node.isNotable || node.isKeystone);
            if (!map[key] || isPriority) {
              map[key] = {
                name: String(node.name).trim(),
                iconUrl: node.icon ? `https://assets.poe.ninja/poe2/${String(node.icon).replace(/^\/+/, '')}` : '',
                lines
              };
            }
          }
        }

        if (Object.keys(map).length > 50) {
          await storageSet({ [ANOINT_CACHE_KEY]: { at: Date.now(), map } });
        }
        return map;
      } catch (err) {
        console.error('[PoE2 Armory] Failed to load anoint dictionary:', err);
        return cached?.map || {};
      } finally {
        anointPromise = null;
      }
    })();

    return anointPromise;
  }

  async function discoverBuildHash() {
    try {
      const pageRes = await fetch(`${Api.POE_NINJA}/poe2/builds/streamers`, { credentials: 'include' });
      if (!pageRes.ok) return Api.FALLBACK_BUILD_HASH;
      const html = await pageRes.text();

      const inlineHash = html.match(/\b([a-f0-9]{64})\b/i);
      if (inlineHash) return inlineHash[1].toLowerCase();

      const scriptUrls = [...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)]
        .map((m) => (m[1].startsWith('http') ? m[1] : `${Api.POE_NINJA}${m[1].startsWith('/') ? '' : '/'}${m[1]}`))
        .slice(0, 10);

      for (const jsUrl of scriptUrls) {
        try {
          const jsRes = await fetch(jsUrl, { credentials: 'include' });
          if (!jsRes.ok) continue;
          const code = await jsRes.text();
          const match =
            code.match(/builds\/([a-f0-9]{64})/i) ||
            code.match(/["']([a-f0-9]{64})["']/i);
          if (match) return match[1].toLowerCase();
        } catch (_) {}
      }
    } catch (_) {}

    return Api.FALLBACK_BUILD_HASH;
  }

  // Convert league display name (e.g. "Forbidden Rites") to kebab-case overview slug ("forbidden-rites")
  function toOverviewSlug(leagueName, fallbackUrl) {
    const raw = String(leagueName || fallbackUrl || '').trim().toLowerCase();
    return raw
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  async function getIndexState(force = false) {
    const box = await storageGet([Api.KEYS.INDEX]);
    const cached = box[Api.KEYS.INDEX];

    if (!force && cached && Date.now() - cached.at < Api.INDEX_TTL_MS && Array.isArray(cached.state?.snapshotVersions)) {
      return cached.state;
    }

    const [leaguesRes, buildHash] = await Promise.all([
      fetch(Api.BUILD_INDEX_URL, { credentials: 'include', headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      discoverBuildHash()
    ]);

    const hash = buildHash || Api.FALLBACK_BUILD_HASH;
    const snapshots = [
      { version: hash, snapshotName: 'streamers', url: 'streamers', name: 'Streamers', type: 'exp' }
    ];

    const rawLeagues = Array.isArray(leaguesRes?.leagueBuilds) ? leaguesRes.leagueBuilds : [];
    for (const item of rawLeagues) {
      const urlSlug = String(item.leagueUrl || '').trim();
      const overviewSlug = toOverviewSlug(item.leagueName, urlSlug);
      if (overviewSlug && overviewSlug !== 'streamers') {
        snapshots.push({
          version: hash,
          snapshotName: overviewSlug,
          url: urlSlug || overviewSlug,
          name: item.leagueName || overviewSlug,
          type: 'exp'
        });
      }
    }

    const normalized = { snapshotVersions: snapshots };
    await storageSet({ [Api.KEYS.INDEX]: { at: Date.now(), state: normalized } });
    return normalized;
  }

  async function fetchJson(url) {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { Accept: 'application/json' }
    });
    if (res.status === 404) return { ok: false, status: 404 };
    if (res.status === 403) {
      throw new Error('Cloudflare blocked the request (403). Open poe.ninja briefly in another tab.');
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const text = await res.text();
    try {
      return { ok: true, status: 200, payload: JSON.parse(text) };
    } catch {
      return { ok: false, status: 415 };
    }
  }

  async function loadCharacter({ account, name, league, force }) {
    const [state, anointMap] = await Promise.all([
      getIndexState(force),
      getAnointMap(force).catch(() => ({}))
    ]);

    const oKey = Api.overviewCacheKey(account, name);
    const oBox = await storageGet([oKey]);
    const remembered = oBox[oKey]?.overview || null;

    const order = Api.getSnapshotOrder(state, league, remembered).slice(0, 4);
    if (!order.length) throw new Error('No PoE 2 snapshots available');

    const primaryKey = Api.charCacheKey(account, name, order[0].version);
    const cBox = await storageGet([primaryKey]);
    const cached = cBox[primaryKey];

    if (!force && cached && Api.isFresh(cached)) {
      return cached.ok
        ? { ok: true, payload: cached.payload, anointMap, fetchedAt: cached.at, cached: true }
        : { ok: false, status: cached.status, error: 'Character not found on poe.ninja' };
    }

    let lastStatus = 404;
    for (const snap of order) {
      const overview = snap.snapshotName || snap.url;
      const url = Api.characterUrl({
        version: snap.version,
        account,
        name,
        overview
      });

      const result = await fetchJson(url);
      if (result.ok) {
        const at = Date.now();
        await storageSet({
          [Api.charCacheKey(account, name, snap.version)]: { at, ok: true, payload: result.payload },
          [oKey]: { at, overview }
        });
        await pruneCache();
        return { ok: true, payload: result.payload, anointMap, fetchedAt: at, cached: false, league: overview };
      }
      lastStatus = result.status;
    }

    await storageSet({ [primaryKey]: { at: Date.now(), ok: false, status: lastStatus } });
    return { ok: false, status: lastStatus, error: 'Character not found on poe.ninja' };
  }

  function parseCharacterHref(href) {
    const match = String(href || '').match(/\/poe2\/builds\/([^/"'?\s#]+)\/character\/([^/"'?\s#]+)\/([^/"'?\s#]+)/i);
    if (!match) return null;
    const league = decodeURIComponent(match[1]);
    const account = decodeURIComponent(match[2]);
    const name = decodeURIComponent(match[3]);
    return {
      account,
      name,
      league,
      sourceUrl: `https://poe.ninja/poe2/builds/${encodeURIComponent(league)}/character/${encodeURIComponent(account)}/${encodeURIComponent(name)}`
    };
  }

  function seenRank(seen) {
    const s = String(seen || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return 999999;
    const m = s.match(/^([<>]?)(\d+)([mhd])$/);
    if (!m) return 999999;
    const op = m[1];
    const num = Number(m[2]);
    const unit = m[3];
    const mult = unit === 'm' ? 1 : unit === 'h' ? 60 : 1440;
    const base = num * mult;
    return op === '>' ? base + 100000 : base;
  }

  async function discoverViaNinjaPage(filterUrl) {
    if (!chrome.tabs || !chrome.scripting) return [];
    let tab = null;
    try {
      tab = await chrome.tabs.create({ url: filterUrl, active: false });
      const deadline = Date.now() + 14000;

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 600));
        try {
          const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
              const rows = Array.from(document.querySelectorAll('table tbody tr'));
              if (rows.length) {
                const items = [];
                for (const row of rows) {
                  const link = row.querySelector('a[href*="/poe2/builds/"][href*="/character/"]');
                  if (!link) continue;
                  const cells = Array.from(row.querySelectorAll('td')).map((td) => td.innerText.trim());
                  const seen = cells.find((c) => /^[<>]?\s*\d+\s*[dhm]$/i.test(c)) || '';
                  const level = cells.find((c) => /^\d{1,3}$/.test(c)) || '';
                  const league = cells.slice().reverse().find((c) => c && c.length > 3 && !/^\d/.test(c) && !/^[<>]/.test(c)) || '';
                  items.push({
                    href: link.getAttribute('href'),
                    seen,
                    level,
                    leagueLabel: league
                  });
                }
                if (items.length) return { items, empty: false };
              }

              const links = Array.from(document.querySelectorAll('a[href*="/poe2/builds/"][href*="/character/"]'));
              if (links.length) {
                return {
                  items: links.map((l) => ({ href: l.getAttribute('href'), seen: '', level: '', leagueLabel: '' })),
                  empty: false
                };
              }

              // Exit early once poe.ninja finishes rendering an empty result
              const bodyText = document.body?.innerText || '';
              if (/Found\s+0\s+characters/i.test(bodyText)) {
                return { items: [], empty: true };
              }

              return { items: [], empty: false };
            }
          });

          const resObj = results?.[0]?.result;
          if (resObj?.empty) {
            return [];
          }

          const rawItems = resObj?.items;
          if (Array.isArray(rawItems) && rawItems.length) {
            const seenKeys = new Set();
            const parsedList = [];
            rawItems.forEach((item, idx) => {
              const base = parseCharacterHref(item.href);
              if (!base) return;
              const uniq = `${base.account.toLowerCase()}/${base.name.toLowerCase()}`;
              if (seenKeys.has(uniq)) return;
              seenKeys.add(uniq);
              parsedList.push({
                ...base,
                seen: item.seen || '',
                level: item.level || '',
                leagueLabel: item.leagueLabel || '',
                _idx: idx
              });
            });
            if (parsedList.length) {
              parsedList.sort((a, b) => {
                const diff = seenRank(a.seen) - seenRank(b.seen);
                return diff !== 0 ? diff : a._idx - b._idx;
              });
              return parsedList.map(({ _idx, ...rest }) => rest);
            }
          }
        } catch (err) {
          if (/No tab with id/i.test(String(err?.message || err))) break;
        }
      }
    } catch (_) {
    } finally {
      if (tab?.id) {
        try { await chrome.tabs.remove(tab.id); } catch (_) {}
      }
    }
    return [];
  }

  async function autoDiscoverStreamer(twitchLogin) {
    const loginLower = String(twitchLogin || '').trim().toLowerCase();
    if (!loginLower) return null;

    const cleanLogin = loginLower.replace(/^_+|_+$/g, '');
    const queries = [...new Set([cleanLogin, loginLower].filter((q) => q.length >= 2))];

    for (const q of queries) {
      const filterUrl = `${Api.POE_NINJA}/poe2/builds/streamers?streamername=${encodeURIComponent(q)}`;
      const characters = await discoverViaNinjaPage(filterUrl);
      if (characters.length) {
        const primary = characters[0];
        return {
          ...primary,
          characters,
          autoDiscovered: true,
          pinned: false,
          discoveredAt: Date.now()
        };
      }
    }

    return null;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return false;

    if (msg.type === 'P2A_GET_CHARACTER') {
      const { account, name, league, force } = msg;
      if (!account || !name) {
        sendResponse({ ok: false, error: 'Account or character name is missing' });
        return false;
      }

      const key = `${account.toLowerCase()}/${name.toLowerCase()}`;
      if (inflight.has(key)) {
        inflight.get(key).then(sendResponse);
        return true;
      }

      const task = loadCharacter({ account, name, league, force: Boolean(force) })
        .catch((err) => ({ ok: false, error: err.message || String(err) }))
        .finally(() => inflight.delete(key));

      inflight.set(key, task);
      task.then(sendResponse);
      return true;
    }

    if (msg.type === 'P2A_DISCOVER_STREAMER') {
      autoDiscoverStreamer(msg.twitchLogin)
        .then((found) => sendResponse({ ok: Boolean(found), binding: found }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }

    return false;
  });
})();