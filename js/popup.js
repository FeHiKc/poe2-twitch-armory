(function () {
  'use strict';

  const BINDINGS_KEY = window.PoE2NinjaApi.KEYS.BINDINGS;
  const ENABLED_KEY = 'p2a:overlay-enabled';
  const OVERVIEW_PREFIX = 'p2a:overview:';
  const ANOINT_CACHE_KEY = 'p2a:anoint-dict-v3';
  const RESERVED_PATHS = new Set([
    'settings', 'directory', 'downloads', 'videos', 'collections', 'subs',
    'friends', 'inventory', 'wallet', 'drops', 'p', 'u', 'moderator',
    'team', 'turbo', 'prime', 'store', 'jobs', 'following', 'search', 'admin'
  ]);

  const listEl = document.getElementById('bindings-list');
  const msgEl = document.getElementById('msg');
  const activeEl = document.getElementById('active-channel');
  const savedTitleEl = document.getElementById('saved-title');
  const savedCountEl = document.getElementById('saved-count');
  const clearBtn = document.getElementById('clear-cache');
  const enabledInput = document.getElementById('overlay-enabled');
  const verBadgeEl = document.getElementById('ext-version');

  function t(key) {
    return window.PoE2I18n ? window.PoE2I18n.t(key) : key;
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatAge(ts) {
    if (!ts || typeof ts !== 'number') return 'Not cached yet';
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return 'Updated just now';
    if (diffMin < 60) return `Updated ${diffMin}m ago`;
    const hours = Math.floor(diffMin / 60);
    return `Updated ${hours}h ago`;
  }

  function extractTwitchLogin(urlStr) {
    try {
      const u = new URL(urlStr);
      if (!/(^|\.)twitch\.tv$/i.test(u.hostname)) return null;
      const first = (u.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
      if (!first || RESERVED_PATHS.has(first)) return null;
      if (!/^[a-z0-9_]{2,25}$/.test(first) || /^\d+$/.test(first)) return null;
      return first;
    } catch {
      return null;
    }
  }

  function getCacheKeys(allStorage) {
    return Object.keys(allStorage).filter(
      (k) =>
        k.startsWith(window.PoE2NinjaApi.KEYS.CHAR_PREFIX) ||
        k.startsWith(OVERVIEW_PREFIX) ||
        k === window.PoE2NinjaApi.KEYS.INDEX ||
        k === ANOINT_CACHE_KEY
    );
  }

  function updateCacheButtonLabel() {
    chrome.storage.local.get(null, (all) => {
      const count = getCacheKeys(all).length;
      clearBtn.textContent = count > 0
        ? `${t('popupClearCache')} (${count})`
        : t('popupClearCache');
    });
  }

  function applyTexts() {
    savedTitleEl.textContent = t('popupSaved');
    if (verBadgeEl && chrome.runtime?.getManifest) {
      verBadgeEl.textContent = `v${chrome.runtime.getManifest().version}`;
    }
    updateCacheButtonLabel();
  }

  function initToggle() {
    chrome.storage.local.get([ENABLED_KEY], (res) => {
      enabledInput.checked = res[ENABLED_KEY] !== false;
    });

    enabledInput.addEventListener('change', () => {
      chrome.storage.local.set({ [ENABLED_KEY]: enabledInput.checked });
    });
  }

  function renderActiveStream() {
    if (!chrome.tabs || !chrome.tabs.query) {
      activeEl.textContent = t('popupOpenTwitch');
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab?.id) {
        activeEl.textContent = t('popupOpenTwitch');
        return;
      }

      chrome.tabs.sendMessage(tab.id, { type: 'P2A_GET_ACTIVE_LOGIN' }, (resp) => {
        void chrome.runtime.lastError;
        const login = resp?.login || (tab.url ? extractTwitchLogin(tab.url) : null);

        if (!login) {
          activeEl.textContent = t('popupOpenTwitch');
          return;
        }

        chrome.storage.local.get(null, (all) => {
          const map = all[BINDINGS_KEY] || {};
          const binding = map[login];

          if (!binding) {
            activeEl.innerHTML = `<div>Active channel: <b>${esc(login)}</b></div><div class="stream-meta">No character linked yet</div>`;
            return;
          }

          const charPrefix = `${window.PoE2NinjaApi.KEYS.CHAR_PREFIX}${String(binding.account || '').toLowerCase()}/${String(binding.name || '').toLowerCase()}@`;
          let latestAt = 0;
          for (const [k, v] of Object.entries(all)) {
            if (k.startsWith(charPrefix) && typeof v?.at === 'number' && v.at > latestAt) {
              latestAt = v.at;
            }
          }

          activeEl.innerHTML = `
            <div class="stream-card">
              <div class="stream-info">
                <div class="stream-title"><b>${esc(login)}</b> &rarr; <span style="color:#dfb974;">${esc(binding.name)}</span></div>
                <div class="stream-meta">${formatAge(latestAt)}${binding.manual ? ' • Pinned' : ''}</div>
              </div>
              <button type="button" class="mini-refresh" id="refresh-current-btn">Refresh</button>
            </div>
          `;

          const refBtn = document.getElementById('refresh-current-btn');
          if (refBtn) {
            refBtn.addEventListener('click', () => {
              const keysToDrop = Object.keys(all).filter((k) => k.startsWith(charPrefix));
              chrome.storage.local.remove(keysToDrop, () => {
                chrome.tabs.sendMessage(tab.id, { type: 'P2A_FORCE_REFRESH', login }, () => {
                  void chrome.runtime.lastError;
                });
                msgEl.textContent = `Refreshed ${binding.name}`;
                renderActiveStream();
                updateCacheButtonLabel();
              });
            });
          }
        });
      });
    });
  }

  function renderList() {
    chrome.storage.local.get([BINDINGS_KEY], (res) => {
      const map = res[BINDINGS_KEY] || {};
      const entries = Object.entries(map);
      listEl.innerHTML = '';
      if (savedCountEl) {
        savedCountEl.textContent = entries.length ? `(${entries.length})` : '';
      }

      if (!entries.length) {
        listEl.innerHTML = `<li style="color:#7c6f5e;">${t('popupEmpty')}</li>`;
        return;
      }

      for (const [login, info] of entries) {
        const twitchUrl = `https://www.twitch.tv/${encodeURIComponent(login)}`;
        const ninjaUrl = info.sourceUrl || `https://poe.ninja/poe2/builds/streamers/character/${encodeURIComponent(info.account || '')}/${encodeURIComponent(info.name || '')}`;
        const pinBadge = info.manual ? `<span class="pin-icon" title="Manually pinned">📌</span>` : '';
        const li = document.createElement('li');
        li.innerHTML = `
          <span class="item-links">
            ${pinBadge}<a class="stream-link" href="${esc(twitchUrl)}" target="_blank" rel="noopener noreferrer">${esc(login)}</a>
            &rarr;
            <a class="char-link" href="${esc(ninjaUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(info.name)}">${esc(info.name)}</a>
          </span>
          <button class="del-btn" data-login="${esc(login)}" title="${t('popupDelete')}">✕</button>
        `;
        listEl.appendChild(li);
      }

      listEl.querySelectorAll('.del-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          delete map[btn.dataset.login];
          chrome.storage.local.set({ [BINDINGS_KEY]: map }, () => {
            renderList();
            renderActiveStream();
          });
        });
      });
    });
  }

  clearBtn.addEventListener('click', () => {
    chrome.storage.local.get(null, (all) => {
      const toRemove = getCacheKeys(all);
      chrome.storage.local.remove(toRemove, () => {
        msgEl.textContent = `${t('popupCleared')} ${toRemove.length}`;
        renderActiveStream();
        updateCacheButtonLabel();
      });
    });
  });

  applyTexts();
  initToggle();
  renderActiveStream();
  renderList();
})();