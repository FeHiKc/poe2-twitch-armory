(function () {
  'use strict';

  const ROOT_ID = 'p2a-twitch-root';
  const BINDINGS_KEY = window.PoE2NinjaApi.KEYS.BINDINGS;
  const AUTO_REFRESH_TTL_MS = 2 * 60 * 60 * 1000;  // 2 hours for background check of newer characters
  const PINNED_TTL_MS = 8 * 60 * 60 * 1000;        // 8 hours for manually pinned character
  const TARGET_CATEGORY_SLUG = 'path-of-exile-2';
  const RESERVED_PATHS = new Set([
    'settings', 'directory', 'downloads', 'videos', 'collections', 'subs',
    'friends', 'inventory', 'wallet', 'drops', 'p', 'u', 'moderator',
    'team', 'turbo', 'prime', 'store', 'jobs', 'following', 'search', 'admin'
  ]);

  const ENABLED_KEY = 'p2a:overlay-enabled';

  const state = {
    enabled: true,
    login: null,
    open: false,
    root: null,
    host: null,
    toggle: null,
    observer: null,
    categoryTimer: null
  };

  function tr(key) {
    return window.PoE2I18n ? window.PoE2I18n.t(key) : key;
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getChannelFromUrl(pathname) {
    const parts = String(pathname || window.location.pathname || '').split('/').filter(Boolean);
    if (!parts.length) return null;
    const first = parts[0].toLowerCase();
    if (RESERVED_PATHS.has(first)) return null;
    if (!/^[a-z0-9_]{2,25}$/.test(first) || /^\d+$/.test(first)) return null;
    return first;
  }

  function detectGameState() {
    const infoContainer =
      document.querySelector('#live-channel-stream-information') ||
      document.querySelector('.channel-info-content') ||
      document.querySelector('[data-target="channel-header-right"]')?.parentElement;

    const scope = infoContainer || document.querySelector('main');
    if (!scope) return 'unknown';

    const links = scope.querySelectorAll(
      'a[data-a-target="stream-game-link"], a[href*="/directory/category/"]'
    );

    let foundAnyCategory = false;

    for (const link of links) {
      if (link.closest('#side-nav, .side-nav, [data-a-target="side-nav-bar"]')) continue;

      const href = (link.getAttribute('href') || '').toLowerCase();
      const text = (link.textContent || '').trim().toLowerCase();
      if (!href.includes('/directory/category/')) continue;

      const slugMatch = href.match(/\/directory\/category\/([^/?#]+)/);
      if (!slugMatch) continue;

      foundAnyCategory = true;
      const slug = slugMatch[1];

      if (slug === TARGET_CATEGORY_SLUG || text === 'path of exile 2') {
        return 'poe2';
      }

      if (infoContainer) {
        return 'other';
      }
    }

    return foundAnyCategory ? 'other' : 'unknown';
  }

  function findStreamAnchorRect() {
    const selectors = [
      '.channel-root__player',
      '[data-a-target="player-overlay-click-handler"]',
      '.video-player__container',
      '.video-player',
      '.persistent-player',
      'main video'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 240 && rect.height > 180) return rect;
      }
    }

    const sideNav = document.querySelector('#side-nav, .side-nav, [data-a-target="side-nav-bar"]');
    const topNav = document.querySelector('nav[data-a-target="top-nav-container"], .top-nav');
    const left = sideNav ? Math.max(0, sideNav.getBoundingClientRect().right) : 50;
    const top = topNav ? Math.max(0, topNav.getBoundingClientRect().bottom) : 50;
    return {
      left,
      top,
      height: Math.max(300, window.innerHeight - top - 120)
    };
  }

  function ensureOverlay() {
    if (state.root && state.root.isConnected) return;

    const root = document.createElement('div');
    root.id = ROOT_ID;

    const drawer = document.createElement('div');
    drawer.className = 'p2a-drawer';
    drawer.innerHTML = '<div class="p2a-host"></div>';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'p2a-toggle';
    toggle.title = 'PoE 2 Armory';
    toggle.innerHTML = '<span class="p2a-arrow"></span>';
    toggle.addEventListener('click', () => {
      syncOverlayVisibility();
      setOpen(!state.open);
    });

    root.appendChild(drawer);
    root.appendChild(toggle);
    document.body.appendChild(root);

    state.root = root;
    state.host = drawer.querySelector('.p2a-host');
    state.toggle = toggle;

    if (typeof ResizeObserver !== 'undefined') {
      state.observer = new ResizeObserver(() => updatePosition());
      const mainEl = document.querySelector('main') || document.body;
      state.observer.observe(mainEl);
      const sideNav = document.querySelector('#side-nav, .side-nav');
      if (sideNav) state.observer.observe(sideNav);
    }

    updatePosition();
    setTimeout(updatePosition, 400);
    setTimeout(updatePosition, 1200);
  }

  function updatePosition() {
    if (!state.root) return;

    const fsEl = document.fullscreenElement;
    const targetParent = fsEl || document.body;
    if (targetParent && state.root.parentElement !== targetParent) {
      targetParent.appendChild(state.root);
    }

    const controlsReserve = 56;

    if (fsEl) {
      state.root.style.left = '0px';
      state.root.style.top = '0px';
      state.root.style.height = `calc(100% - ${controlsReserve}px)`;
      return;
    }

    const rect = findStreamAnchorRect();
    const left = Math.max(0, rect.left);
    const top = rect.top;
    const height = Math.max(260, rect.height - controlsReserve);

    state.root.style.left = `${Math.round(left)}px`;
    state.root.style.top = `${Math.round(top + window.scrollY)}px`;
    state.root.style.height = `${Math.round(height)}px`;
  }

  function setOpen(next) {
    state.open = Boolean(next);
    if (!state.root) return;
    state.root.classList.toggle('is-open', state.open);
    updatePosition();
    if (state.open && state.login && state.host.dataset.loaded !== 'ready' && state.host.dataset.loaded !== 'loading') {
      loadChannelBuild(state.login, false);
    }
  }

  function removeOverlay() {
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    if (state.root) state.root.remove();
    state.root = null;
    state.host = null;
    state.toggle = null;
    state.open = false;
  }

  function isContextValid() {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local);
  }

  function sendMessage(msg) {
    if (!isContextValid()) {
      return Promise.resolve({ ok: false, error: tr('extUpdated') });
    }
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) {
            return resolve({ ok: false, error: chrome.runtime.lastError.message });
          }
          resolve(res || { ok: false });
        });
      } catch (e) {
        resolve({ ok: false, error: tr('extUpdated') });
      }
    });
  }

  async function getBinding(login) {
    if (!isContextValid()) return null;
    return new Promise((resolve) => {
      chrome.storage.local.get([BINDINGS_KEY], (res) => {
        const map = res?.[BINDINGS_KEY] || {};
        resolve(map[login] || null);
      });
    });
  }

  async function saveBinding(login, binding) {
    if (!isContextValid()) {
      throw new Error(tr('extUpdated'));
    }
    return new Promise((resolve) => {
      chrome.storage.local.get([BINDINGS_KEY], (res) => {
        const map = res?.[BINDINGS_KEY] || {};
        if (binding) map[login] = binding;
        else delete map[login];
        chrome.storage.local.set({ [BINDINGS_KEY]: map }, resolve);
      });
    });
  }

  function getFresherCharacter(binding) {
    if (!binding || !Array.isArray(binding.characters) || !binding.characters.length) return null;
    const latest = binding.characters[0];
    if (!latest?.account || !latest?.name) return null;

    const isSame =
      String(latest.account).toLowerCase() === String(binding.account || '').toLowerCase() &&
      String(latest.name).toLowerCase() === String(binding.name || '').toLowerCase();

    return isSame ? null : latest;
  }

  function renderBindForm(login, errorText = '', currentBinding = null) {
    if (!state.host || state.login !== login) return;
    state.host.dataset.loaded = 'form';

    const charList = Array.isArray(currentBinding?.characters) ? currentBinding.characters : [];
    const prefillUrl = currentBinding?.manual && currentBinding?.sourceUrl ? currentBinding.sourceUrl : '';

    const charsHtml = charList.length
      ? charList.map((c, idx) => {
          const isCur = currentBinding &&
            String(c.account).toLowerCase() === String(currentBinding.account).toLowerCase() &&
            String(c.name).toLowerCase() === String(currentBinding.name).toLowerCase();
          const isLatest = idx === 0;
          const badges = [
            c.level ? `<span class="p2a-chip p2a-chip--lvl">Lv ${esc(c.level)}</span>` : '',
            c.seen ? `<span class="p2a-chip">${esc(c.seen)}</span>` : '',
            c.leagueLabel ? `<span class="p2a-chip">${esc(c.leagueLabel)}</span>` : '',
            isLatest ? `<span class="p2a-chip p2a-chip--latest">${tr('charLatest')}</span>` : ''
          ].filter(Boolean).join('');

          return `
            <button type="button" class="p2a-char-item ${isCur ? 'is-active' : ''}" data-acc="${esc(c.account)}" data-name="${esc(c.name)}">
              <div class="p2a-char-item-top">
                <span class="p2a-char-item-name">${esc(c.name)}</span>
                ${isCur ? `<span class="p2a-char-item-active">${tr('charActive')}</span>` : ''}
              </div>
              ${badges ? `<div class="p2a-char-item-meta">${badges}</div>` : ''}
            </button>
          `;
        }).join('')
      : `<div class="p2a-char-empty">${tr('notFoundAuto')}</div>`;

    state.host.innerHTML = `
      <div class="p2a-card p2a-bind-box">
        <div class="p2a-bind-head">
          <div class="p2a-bind-title">${tr('charFor')} <b>${esc(login)}</b></div>
          ${currentBinding ? `<button type="button" class="p2a-btn p2a-btn--sm" id="p2a-cancel-btn" data-tip="${esc(tr('backBtnTip'))}">← ${tr('backBtn')}</button>` : ''}
        </div>

        <div class="p2a-bind-section">
          <div class="p2a-section-label">${tr('pasteLink')}</div>
          <div class="p2a-url-row">
            <input type="text" class="p2a-input" id="p2a-url-input" value="${esc(prefillUrl)}" placeholder="https://poe.ninja/poe2/builds/...">
            <button type="button" class="p2a-btn p2a-btn--icon" id="p2a-paste-btn" data-tip="${esc(tr('pasteBtnTip'))}">📋</button>
          </div>
          ${errorText ? `<div class="p2a-error">${esc(errorText)}</div>` : ''}
          <button type="button" class="p2a-btn p2a-btn--primary p2a-btn--full" id="p2a-save-btn">${tr('loadBtn')}</button>
        </div>

        <div class="p2a-bind-divider"></div>

        <div class="p2a-bind-section p2a-bind-section--grow">
          <div class="p2a-section-head">
            <span class="p2a-section-label">${tr('foundChars')} ${charList.length ? `(${charList.length})` : ''}</span>
            <button type="button" class="p2a-btn p2a-btn--sm" id="p2a-auto-btn" data-tip="${tr('autoBtnTip')}">↻ ${tr('autoBtn')}</button>
          </div>
          <div class="p2a-char-list" id="p2a-char-list">
            ${charsHtml}
          </div>
        </div>
      </div>
    `;

    if (window.PoE2Renderer?.bindActionTooltips) {
      window.PoE2Renderer.bindActionTooltips(state.host);
    }

    const input = state.host.querySelector('#p2a-url-input');

    const saveUrl = async () => {
      try {
        const parsed = window.PoE2Parser.parseCharacterUrl(input.value);
        await saveBinding(login, {
          ...parsed,
          characters: charList,
          manual: true,
          pinned: true,
          pinnedAt: Date.now(),
          discoveredAt: Date.now()
        });
        loadChannelBuild(login, true);
      } catch (err) {
        renderBindForm(login, err.message, currentBinding);
      }
    };

    state.host.querySelector('#p2a-save-btn').addEventListener('click', saveUrl);

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveUrl();
    });

    state.host.querySelector('#p2a-paste-btn').addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          input.value = text.trim();
          input.focus();
        }
      } catch (_err) {
        input.focus();
      }
    });

    state.host.querySelectorAll('.p2a-char-item').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const acc = btn.dataset.acc;
        const nm = btn.dataset.name;
        const picked = charList.find((c) => c.account === acc && c.name === nm);
        if (!picked) return;

        const isLatest = charList[0] &&
          String(picked.account).toLowerCase() === String(charList[0].account).toLowerCase() &&
          String(picked.name).toLowerCase() === String(charList[0].name).toLowerCase();

        await saveBinding(login, {
          ...currentBinding,
          account: picked.account,
          name: picked.name,
          league: picked.league,
          sourceUrl: picked.sourceUrl,
          manual: false,
          pinned: !isLatest,
          pinnedAt: isLatest ? 0 : Date.now(),
          discoveredAt: currentBinding?.discoveredAt || Date.now()
        });
        loadChannelBuild(login, true);
      });
    });

    state.host.querySelector('#p2a-auto-btn').addEventListener('click', async () => {
      state.host.innerHTML = `<div class="p2a-card"><div class="p2a-status">${tr('searchingNinja')}</div></div>`;
      const res = await sendMessage({ type: 'P2A_DISCOVER_STREAMER', twitchLogin: login });
      if (state.login !== login) return;
      if (res.ok && res.binding) {
        await saveBinding(login, res.binding);
        loadChannelBuild(login, true);
      } else {
        renderBindForm(login, res.error || tr('notFoundAuto'), currentBinding);
      }
    });

    const cancelBtn = state.host.querySelector('#p2a-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => loadChannelBuild(login, false));
    }
  }

  async function loadChannelBuild(login, force = false) {
    if (!state.host) return;
    state.host.dataset.loaded = 'loading';
    state.host.innerHTML = `<div class="p2a-card"><div class="p2a-status">${tr('loadingBuild')}</div></div>`;

    try {
      let binding = await getBinding(login);
      const now = Date.now();

      if (binding?.pinned && !binding.manual) {
        const pinnedAnchor = binding.pinnedAt || binding.discoveredAt || 0;
        if (now - pinnedAnchor > PINNED_TTL_MS) {
          binding = { ...binding, pinned: false, pinnedAt: 0 };
          await saveBinding(login, binding);
        }
      }

      const isStaleAuto = binding && !binding.pinned && !binding.manual && (now - (binding.discoveredAt || 0) > AUTO_REFRESH_TTL_MS);

      if (!binding || isStaleAuto) {
        const discovered = await sendMessage({ type: 'P2A_DISCOVER_STREAMER', twitchLogin: login });
        if (state.login !== login) return;
        if (discovered.ok && discovered.binding) {
          binding = discovered.binding;
          await saveBinding(login, binding);
        } else if (binding) {
          binding = { ...binding, discoveredAt: now - AUTO_REFRESH_TTL_MS + 15 * 60 * 1000 };
          await saveBinding(login, binding);
        }
      } else if (binding?.pinned && !binding.manual && !force && now - (binding.discoveredAt || 0) > AUTO_REFRESH_TTL_MS) {
        sendMessage({ type: 'P2A_DISCOVER_STREAMER', twitchLogin: login }).then(async (discovered) => {
          if (!discovered?.ok || !discovered.binding?.characters?.length) return;
          const latestBinding = await getBinding(login);
          if (!latestBinding) return;
          const updated = {
            ...latestBinding,
            characters: discovered.binding.characters,
            discoveredAt: Date.now()
          };
          await saveBinding(login, updated);
          if (state.login === login && state.host?.dataset.loaded === 'ready') {
            const fresher = getFresherCharacter(updated);
            const editBtn = state.host.querySelector('#p2a-edit-btn');
            if (editBtn && fresher && !editBtn.classList.contains('has-update')) {
              editBtn.classList.add('has-update');
              editBtn.dataset.tip = `${tr('changeChar')}\nNewer available: ${fresher.name}${fresher.level ? ` (Lv ${fresher.level})` : ''}`;
              editBtn.insertAdjacentHTML('beforeend', '<span class="p2a-update-dot"></span>');
            }
          }
        });
      }

      if (!binding) {
        renderBindForm(login);
        return;
      }

      const res = await sendMessage({
        type: 'P2A_GET_CHARACTER',
        account: binding.account,
        name: binding.name,
        league: binding.league,
        force
      });

      if (state.login !== login || !state.host) return;

      if (!res.ok || !res.payload) {
        renderBindForm(login, res.error || tr('loadCharErr'), binding);
        return;
      }

      const character = window.PoE2Parser.normalizeCharacter(res.payload, {
        ...binding,
        anointMap: res.anointMap || {}
      });

      if (Array.isArray(binding.characters) && character.level != null) {
        let changed = false;
        const nextChars = binding.characters.map((c) => {
          const sameChar =
            String(c.account).toLowerCase() === String(character.account).toLowerCase() &&
            String(c.name).toLowerCase() === String(character.name).toLowerCase();
          if (sameChar && String(c.level) !== String(character.level)) {
            changed = true;
            return { ...c, level: String(character.level) };
          }
          return c;
        });
        if (changed) {
          binding = { ...binding, characters: nextChars };
          await saveBinding(login, binding);
        }
      }

      state.host.dataset.loaded = 'ready';

      const fresherChar = binding.pinned ? getFresherCharacter(binding) : null;

      window.PoE2Renderer.renderCharacter(state.host, character, {
        fresherChar,
        onRefresh: () => {
          const currentLogin = getChannelFromUrl(window.location.pathname) || login;
          if (currentLogin !== state.login) {
            syncOverlayVisibility();
            return;
          }
          loadChannelBuild(currentLogin, true);
        },
        onEdit: () => renderBindForm(login, '', binding)
      });
    } catch (err) {
      if (state.login === login && state.host) {
        renderBindForm(login, `${tr('renderErr')} ${err.message || err}`);
      }
    }
  }

  function syncOverlayVisibility() {
    if (!state.enabled) {
      if (state.root) removeOverlay();
      return;
    }

    const login = getChannelFromUrl(window.location.pathname);

    if (login !== state.login) {
      removeOverlay();
      state.login = login;
    }

    if (!login) return;

    const game = detectGameState();
    if (game !== 'poe2') {
      if (state.root) removeOverlay();
      return;
    }

    ensureOverlay();
    updatePosition();
  }

  const domObserver = new MutationObserver(() => {
    clearTimeout(state.categoryTimer);
    state.categoryTimer = setTimeout(syncOverlayVisibility, 250);
  });
  domObserver.observe(document.body, { childList: true, subtree: true });

  if (window.navigation && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('navigatesuccess', syncOverlayVisibility);
  }

  const titleEl = document.querySelector('title');
  if (titleEl) {
    new MutationObserver(syncOverlayVisibility).observe(titleEl, { childList: true });
  }

  window.addEventListener('popstate', syncOverlayVisibility);
  window.addEventListener('resize', updatePosition);
  window.addEventListener('scroll', updatePosition, true);
  document.addEventListener('fullscreenchange', updatePosition);

  if (isContextValid()) {
    chrome.storage.local.get([ENABLED_KEY], (res) => {
      state.enabled = res?.[ENABLED_KEY] !== false;
      syncOverlayVisibility();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[ENABLED_KEY]) {
        state.enabled = changes[ENABLED_KEY].newValue !== false;
        syncOverlayVisibility();
      }
    });

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'P2A_GET_ACTIVE_LOGIN') {
        sendResponse({ login: state.login });
        return;
      }
      if (msg?.type === 'P2A_FORCE_REFRESH' && state.login && (!msg.login || msg.login === state.login)) {
        ensureOverlay();
        setOpen(true);
        loadChannelBuild(state.login, true);
      }
    });
  } else {
    syncOverlayVisibility();
  }
})();