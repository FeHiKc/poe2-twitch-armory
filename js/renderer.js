(function (root) {
  'use strict';

  const SLOT_DEFS = root.PoE2Parser?.SLOT_DEFS || [
    { id: 'Helm', label: 'Helmet', area: '1 / 2' },
    { id: 'Amulet', label: 'Amulet', area: '1 / 3' },
    { id: 'Weapon', label: 'Main Hand', area: '2 / 1' },
    { id: 'BodyArmour', label: 'Body Armour', area: '2 / 2' },
    { id: 'Offhand', label: 'Offhand', area: '2 / 3' },
    { id: 'Gloves', label: 'Gloves', area: '3 / 1' },
    { id: 'Belt', label: 'Belt', area: '3 / 2' },
    { id: 'Boots', label: 'Boots', area: '3 / 3' },
    { id: 'Ring', label: 'Ring', area: '4 / 1' },
    { id: 'Ring2', label: 'Ring', area: '4 / 3' }
  ];

  const brokenIcons = new Set();

  function t(key) {
    return root.PoE2I18n ? root.PoE2I18n.t(key) : key;
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  
  function formatStatLine(str) {
    return esc(str).replace(/([+-]?\d+(?:\.\d+)?%?(?:-\d+(?:\.\d+)?%?)?)/g, '<span class="p2a-num">$1</span>');
  }

  
  function formatTopModLine(str) {
    const m = String(str || '').match(/^(Allocates\s+)(.+)$/i);
    if (m) {
      return `${esc(m[1])}<span class="p2a-anoint-ref">${esc(m[2])}</span>`;
    }
    return esc(str);
  }

  function renderDots(count) {
    const n = Number(count) || 0;
    if (!n) return '';
    return `<div class="p2a-dots">${Array.from({ length: n }, () => '<span class="p2a-dot"></span>').join('')}</div>`;
  }

  function renderDollSlot(def, item, itemIdx) {
    if (!item) {
      return `
        <div class="p2a-slot p2a-slot--empty" style="grid-area:${def.area}">
          <span class="p2a-slot-label">${esc(def.label)}</span>
        </div>
      `;
    }

    return `
      <div class="p2a-slot p2a-rar-${esc(item.rarity)}" style="grid-area:${def.area}" data-item-idx="${itemIdx}">
        ${item.iconUrl ? `<img class="p2a-icon" src="${esc(item.iconUrl)}" alt="">` : ''}
        ${renderDots(item.socketedCount)}
      </div>
    `;
  }

  function renderStripRow(title, items, allItems) {
    if (!Array.isArray(items) || !items.length) return '';
    const cells = items
      .map((item) => {
        const idx = allItems.indexOf(item);
        return `
          <div class="p2a-mini p2a-rar-${esc(item.rarity)}" data-item-idx="${idx}">
            ${item.iconUrl ? `<img class="p2a-icon" src="${esc(item.iconUrl)}" alt="">` : ''}
          </div>
        `;
      })
      .join('');

    return `
      <div class="p2a-row">
        <span class="p2a-row-title">${esc(title)}</span>
        <div class="p2a-row-items">${cells}</div>
      </div>
    `;
  }

  function renderSkillsList(skills, allItems) {
    if (!Array.isArray(skills) || !skills.length) return '';

    return skills
      .map((skill) => {
        const activeIdx = allItems.indexOf(skill);
        const supports = Array.isArray(skill.supports) ? skill.supports : [];
        const supportsHtml = supports
          .map((sup) => {
            const supIdx = allItems.indexOf(sup);
            return `
              <span class="p2a-gem" data-item-idx="${supIdx}" title="${esc(sup.name)}">
                ${sup.iconUrl ? `<img src="${esc(sup.iconUrl)}" alt="">` : ''}
              </span>
            `;
          })
          .join('');

        return `
          <div class="p2a-skill-row">
            <div class="p2a-skill-lead" data-item-idx="${activeIdx}">
              <span class="p2a-gem p2a-gem--active">
                ${skill.iconUrl ? `<img src="${esc(skill.iconUrl)}" alt="">` : ''}
              </span>
              <span class="p2a-skill-name">${esc(skill.name)}</span>
            </div>
            ${supports.length ? `<span class="p2a-skill-sep">›</span><div class="p2a-supports">${supportsHtml}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function buildTooltipHtml(item) {
    if (!item) return '';

    if (item._isSkillGem) {
      const bonusLvl = item.level && item.baseLevel ? item.level - item.baseLevel : 0;
      const lvlStr = item.level
        ? (bonusLvl > 0
            ? `Level ${item.level} (Gem ${item.baseLevel}, +${bonusLvl})`
            : bonusLvl < 0
              ? `Level ${item.level} (Gem ${item.baseLevel}, ${bonusLvl})`
              : `Level ${item.level}`)
        : '';
      const meta = [
        lvlStr,
        item.quality ? `Quality +${item.quality}%` : ''
      ].filter(Boolean).join(' • ');

      return `
        <div class="p2a-tip p2a-tip--gem">
          <div class="p2a-tip-head">
            ${item.iconUrl ? `<img class="p2a-tip-icon" src="${esc(item.iconUrl)}" alt="">` : ''}
            <div>
              <div class="p2a-tip-name p2a-rar-gem">${esc(item.name)}</div>
              ${meta ? `<div class="p2a-tip-base">${esc(meta)}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    }

    const title = item.name || item.baseType || item.label || '';
    const subBase = item.name && item.baseType && item.name !== item.baseType ? item.baseType : '';

    
    const propsHtml = Array.isArray(item.properties) && item.properties.length
      ? `<div class="p2a-tip-props">${item.properties.map(formatStatLine).join('<br>')}</div>`
      : '';

    // 2. Utility mods (e.g. "Grants Immunity to Bleeding" on charms)
    const utilityHtml = Array.isArray(item.utilityMods) && item.utilityMods.length
      ? `<ul class="p2a-mods p2a-mods--implicit" style="margin-top:4px">${item.utilityMods.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`
      : '';

    // 3. Item Level and requirements
    const reqsParts = [];
    if (item.ilvl) reqsParts.push(`Item Level: ${item.ilvl}`);
    if (Array.isArray(item.requirements) && item.requirements.length) {
      reqsParts.push(`Requires ${item.requirements.join(', ')}`);
    }
    const reqsHtml = reqsParts.length
      ? `<div class="p2a-tip-reqs">${reqsParts.map(formatStatLine).join(' • ')}</div>`
      : '';

    // Split mod sections into top (enchant / implicit) and main (explicit / fractured / crafted, etc.)
    const allSections = Array.isArray(item.sections) ? item.sections : [];
    const topSections = allSections.filter((s) => s.type === 'enchant' || s.type === 'implicit');
    const bottomSections = allSections.filter((s) => s.type !== 'enchant' && s.type !== 'implicit');

    // 4. Unified block for implicits and base granted skills (not split by runes)
    const grantedHtml = Array.isArray(item.grantedSkills) && item.grantedSkills.length
      ? `<div class="p2a-tip-granted">${item.grantedSkills
          .map(
            (gs) =>
              `<div class="p2a-granted-line">${gs.iconUrl ? `<img src="${esc(gs.iconUrl)}" alt="" onerror="this.remove()">` : ''}<span>${esc(gs.text)}</span></div>`
          )
          .join('')}</div>`
      : '';

    const topModsHtml = topSections
      .map(
        (sec) => `
          <ul class="p2a-mods p2a-mods--${esc(sec.type)}">
            ${(sec.lines || []).map((line) => `<li>${formatTopModLine(line)}</li>`).join('')}
          </ul>
        `
      )
      .join('');

    const hasImplicitBlock = Boolean(grantedHtml || topModsHtml);

    // 5. Socketed runes / jewels block
    const runeModsHtml = Array.isArray(item.runeMods) && item.runeMods.length
      ? `<ul class="p2a-mods p2a-mods--rune">${item.runeMods.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`
      : '';

    const socketedRunesHtml = Array.isArray(item.socketedRunes) && item.socketedRunes.length
      ? `<div class="p2a-tip-runes">${item.socketedRunes
          .map((r) => {
            const prefix = r.count > 1 ? `${r.count}x ` : '';
            const modsList = Array.isArray(r.mods) && r.mods.length
              ? `<div class="p2a-tip-rune-mods">${r.mods.map((m) => `<div>${esc(m)}</div>`).join('')}</div>`
              : '';
            return `
              <div class="p2a-tip-rune-item">
                <div class="p2a-tip-rune-head">
                  ${r.iconUrl ? `<img src="${esc(r.iconUrl)}" alt="" onerror="this.remove()">` : ''}
                  <span>${esc(prefix + r.name)}</span>
                </div>
                ${modsList}
              </div>
            `;
          })
          .join('')}</div>`
      : '';

    const socketedJewelsHtml = Array.isArray(item.socketedJewels) && item.socketedJewels.length
      ? item.socketedJewels
          .map((jw) => {
            const jwTitle = [jw.name, jw.baseType].filter(Boolean).join(' - ');
            return `
              <div class="p2a-tip-jewel">
                ${jwTitle ? `<div class="p2a-tip-jewel-name p2a-rar-${esc(jw.rarity)}">Socketed: ${esc(jwTitle)}</div>` : ''}
                ${jw.lines?.length ? `<ul class="p2a-mods p2a-mods--jewel">${jw.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
              </div>
            `;
          })
          .join('')
      : '';

    const hasSocketsBlock = Boolean(runeModsHtml || socketedRunesHtml || socketedJewelsHtml);

   
    const bottomModsHtml = bottomSections
      .map(
        (sec) => `
          <ul class="p2a-mods p2a-mods--${esc(sec.type)}">
            ${(sec.lines || []).map((line) => `<li>${esc(line)}</li>`).join('')}
          </ul>
        `
      )
      .join('');

    const descrHtml = item.descrText
      ? `<div class="p2a-tip-reqs" style="margin-top:6px; font-style:italic">${esc(item.descrText)}</div>`
      : '';

    const corruptedHtml = item.corruptedLabel
      ? `<div class="p2a-tip-corrupted">${esc(item.corruptedLabel)}</div>`
      : '';

    const hasHeaderMeta = Boolean(propsHtml || utilityHtml || reqsHtml);
    const anointHtml = Array.isArray(item.allocatedNotables) && item.allocatedNotables.length
      ? item.allocatedNotables
          .map(
            (an) => `
              <div class="p2a-tip-anoint">
                <div class="p2a-tip-anoint-title">
                  ${an.iconUrl && !brokenIcons.has(an.iconUrl) ? `<img src="${esc(an.iconUrl)}" alt="" data-icon-url="${esc(an.iconUrl)}">` : ''}
                  <span>${esc(an.name)}</span>
                </div>
                <ul class="p2a-mods p2a-mods--anoint">
                  ${an.lines.map((l) => `<li>${esc(l)}</li>`).join('')}
                </ul>
              </div>
            `
          )
          .join('')
      : '';

    const hasBottomBlock = Boolean(bottomModsHtml || anointHtml || descrHtml || corruptedHtml);

    return `
      <div class="p2a-tip p2a-rar-${esc(item.rarity)}">
        <div class="p2a-tip-head">
          <div>
            <div class="p2a-tip-name p2a-rar-${esc(item.rarity)}">${esc(title)}</div>
            ${subBase ? `<div class="p2a-tip-base">${esc(subBase)}</div>` : ''}
          </div>
        </div>
        ${propsHtml}
        ${utilityHtml}
        ${reqsHtml}
        ${hasHeaderMeta && hasImplicitBlock ? '<div class="p2a-tip-divider"></div>' : ''}
        ${grantedHtml}
        ${topModsHtml}
        ${hasSocketsBlock ? `<div class="p2a-tip-socket-box">${socketedRunesHtml}${runeModsHtml}${socketedJewelsHtml}</div>` : ''}
        ${(hasHeaderMeta || hasImplicitBlock || hasSocketsBlock) && hasBottomBlock ? '<div class="p2a-tip-divider"></div>' : ''}
        ${bottomModsHtml}
        ${anointHtml}
        ${descrHtml}
        ${corruptedHtml}
      </div>
    `;
  }

  function renderCharacter(container, character, options = {}) {
    const activeSet = Number(container.dataset.weaponSet || 1);
    const hasSecondSet = Boolean(character.hasSecondSet);
    const equip = character.equipment || {};

    const allItems = [];
    const register = (item) => {
      if (!item) return -1;
      allItems.push(item);
      return allItems.length - 1;
    };

    const gridDefs = SLOT_DEFS.filter((d) => !d.hiddenInGrid);
    const dollHtml = gridDefs
      .map((def) => {
        let item = equip[def.id] || null;
        if (activeSet === 2 && def.id === 'Weapon' && equip.Weapon2) {
          item = equip.Weapon2;
        } else if (activeSet === 2 && def.id === 'Offhand' && equip.Offhand2) {
          item = equip.Offhand2;
        }
        const idx = register(item);
        return renderDollSlot(def, item, idx);
      })
      .join('');

    const charms = Array.isArray(character.charms) ? character.charms : [];
    const runes = Array.isArray(character.runes) ? character.runes : [];
    const jewels = Array.isArray(character.jewels) ? character.jewels : [];
    const skills = Array.isArray(character.skills) ? character.skills : [];

    charms.forEach(register);
    runes.forEach(register);
    jewels.forEach(register);
    skills.forEach((sk) => {
      sk._isSkillGem = true;
      register(sk);
      if (Array.isArray(sk.supports)) {
        sk.supports.forEach((sup) => {
          sup._isSkillGem = true;
          register(sup);
        });
      }
    });

    const fresherChar = options.fresherChar || null;
    const editTitle = fresherChar
      ? `${t('changeChar')}\nNewer available: ${fresherChar.name}${fresherChar.level ? ` (Lv ${fresherChar.level})` : ''}`
      : t('changeChar');

    container.innerHTML = `
      <div class="p2a-card">
        <div class="p2a-head">
          ${character.classIconUrl ? `<img class="p2a-class-icon" src="${esc(character.classIconUrl)}" alt="">` : ''}
          <div class="p2a-head-info">
            <div class="p2a-char-name" title="${esc(character.name)}">${esc(character.name)}</div>
            <div class="p2a-chips">
              ${character.level != null ? `<span class="p2a-chip p2a-chip--lvl">Lv ${esc(character.level)}</span>` : ''}
              ${character.class ? `<span class="p2a-chip">${esc(character.class)}</span>` : ''}
              ${character.league ? `<span class="p2a-chip">${esc(character.league)}</span>` : ''}
            </div>
          </div>
          <div class="p2a-head-actions">
            ${options.onRefresh ? `<button type="button" class="p2a-icon-btn" id="p2a-refresh-btn" data-tip="${esc(t('refreshBuild'))}">↻</button>` : ''}
            ${options.onEdit ? `<button type="button" class="p2a-icon-btn ${fresherChar ? 'has-update' : ''}" id="p2a-edit-btn" data-tip="${esc(editTitle)}">✎${fresherChar ? '<span class="p2a-update-dot"></span>' : ''}</button>` : ''}
          </div>
        </div>

        <div class="p2a-set-tabs">
          <button type="button" class="p2a-set-btn ${activeSet === 1 ? 'is-active' : ''}" data-set="1">Set I</button>
          <button type="button" class="p2a-set-btn ${activeSet === 2 ? 'is-active' : ''}" data-set="2" ${hasSecondSet ? '' : 'disabled'}>Set II</button>
        </div>

        <div class="p2a-doll">
          ${dollHtml}
        </div>

        <div class="p2a-rows">
          ${renderStripRow(character.charmLabel || 'Charms', charms, allItems)}
          ${renderStripRow('Jewels', jewels, allItems)}
        </div>

        <div class="p2a-skills">
          ${renderSkillsList(skills, allItems)}
        </div>

        <div class="p2a-foot">
          ${character.pobCode ? `<button type="button" class="p2a-pob-btn" id="p2a-pob-btn" data-tip="${esc(t('copyPob'))}">Copy PoB</button>` : '<span></span>'}
          <a href="${esc(character.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('openNinja'))}</a>
        </div>
      </div>
    `;

    let tooltip = document.getElementById('p2a-global-tooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'p2a-global-tooltip';
      tooltip.className = 'p2a-tooltip';
      document.body.appendChild(tooltip);
    }
    tooltip.style.display = 'none';

    const skillsListEl = container.querySelector('.p2a-skills');
    if (skillsListEl) {
      skillsListEl.addEventListener('scroll', () => {
        tooltip.style.display = 'none';
      }, { passive: true });
    }

    container.querySelectorAll('.p2a-set-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        container.dataset.weaponSet = btn.dataset.set;
        renderCharacter(container, character, options);
      });
    });

    const refreshBtn = container.querySelector('#p2a-refresh-btn');
    if (refreshBtn) refreshBtn.addEventListener('click', options.onRefresh);

    const editBtn = container.querySelector('#p2a-edit-btn');
    if (editBtn) editBtn.addEventListener('click', options.onEdit);

    const pobBtn = container.querySelector('#p2a-pob-btn');
    if (pobBtn && character.pobCode) {
      pobBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(character.pobCode);
          pobBtn.textContent = t('copied');
          setTimeout(() => { pobBtn.textContent = t('copyPob'); }, 1600);
        } catch {
          pobBtn.textContent = t('copyErr');
        }
      });
    }

    function showTooltip(item, targetEl) {
      if (!item) return;
      const targetParent = document.fullscreenElement || document.body;
      if (targetParent && tooltip.parentElement !== targetParent) {
        targetParent.appendChild(tooltip);
      }
      tooltip.innerHTML = buildTooltipHtml(item);
      tooltip.querySelectorAll('img').forEach((img) => {
        img.addEventListener('error', () => {
          if (img.dataset.iconUrl) brokenIcons.add(img.dataset.iconUrl);
          img.remove();
        }, { once: true });
      });
      tooltip.style.display = 'block';

      const rect = targetEl.getBoundingClientRect();
      const ttRect = tooltip.getBoundingClientRect();
      const drawerEl = container.closest('.p2a-drawer');
      const drawerRect = drawerEl ? drawerEl.getBoundingClientRect() : null;

      let left = drawerRect ? drawerRect.right + 10 : rect.right + 10;
      if (left + ttRect.width > window.innerWidth - 12) {
        left = Math.max(12, rect.left - ttRect.width - 10);
      }
      const top = Math.min(window.innerHeight - ttRect.height - 12, Math.max(12, rect.top));

      tooltip.style.left = `${Math.round(left)}px`;
      tooltip.style.top = `${Math.round(top)}px`;
    }

    function hideTooltip() {
      tooltip.style.display = 'none';
    }

    container.querySelectorAll('[data-item-idx]').forEach((el) => {
      const idx = Number(el.dataset.itemIdx);
      const item = allItems[idx];
      if (!item) return;

      el.addEventListener('mouseenter', () => showTooltip(item, el));
      el.addEventListener('mouseleave', hideTooltip);
    });

    bindActionTooltips(container);
  }

  function getOrCreateTooltip() {
    let tooltip = document.getElementById('p2a-global-tooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'p2a-global-tooltip';
      tooltip.className = 'p2a-tooltip';
      document.body.appendChild(tooltip);
    }
    return tooltip;
  }

  function showActionTooltip(text, targetEl) {
    if (!text) return;
    const tooltip = getOrCreateTooltip();
    const targetParent = document.fullscreenElement || document.body;
    if (targetParent && tooltip.parentElement !== targetParent) {
      targetParent.appendChild(tooltip);
    }
    const [mainLine, subLine] = String(text).split('\n');
    const formattedSub = subLine
      ? esc(subLine).replace(/^(Newer available:\s*)(.+)$/, '$1<b>$2</b>')
      : '';
    tooltip.innerHTML = `
      <div class="p2a-tip p2a-tip--action">
        <div>${esc(mainLine)}</div>
        ${formattedSub ? `<div class="p2a-tip-sub">${formattedSub}</div>` : ''}
      </div>
    `;
    tooltip.style.display = 'block';

    const rect = targetEl.getBoundingClientRect();
    const ttRect = tooltip.getBoundingClientRect();

    let left = rect.left + rect.width / 2 - ttRect.width / 2;
    left = Math.min(window.innerWidth - ttRect.width - 12, Math.max(12, left));
    let top = rect.top - ttRect.height - 6;
    if (top < 12) top = rect.bottom + 6;

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }

  function bindActionTooltips(container) {
    const tooltip = getOrCreateTooltip();
    container.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => showActionTooltip(el.dataset.tip, el));
      el.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
      el.addEventListener('click', () => { tooltip.style.display = 'none'; });
    });
  }

  root.PoE2Renderer = { renderCharacter, bindActionTooltips };
})(typeof globalThis !== 'undefined' ? globalThis : self);