(function (root) {
  'use strict';

  const SLOT_DEFS = [
    { id: 'Helm', label: 'Helmet', area: '1 / 2' },
    { id: 'Amulet', label: 'Amulet', area: '1 / 3' },
    { id: 'Weapon', label: 'Main Hand', area: '2 / 1' },
    { id: 'BodyArmour', label: 'Body Armour', area: '2 / 2' },
    { id: 'Offhand', label: 'Offhand', area: '2 / 3' },
    { id: 'Ring', label: 'Ring', area: '3 / 1' },
    { id: 'Belt', label: 'Belt', area: '3 / 2' },
    { id: 'Ring2', label: 'Ring', area: '3 / 3' },
    { id: 'Gloves', label: 'Gloves', area: '4 / 1' },
    { id: 'Boots', label: 'Boots', area: '4 / 3' },
    { id: 'Weapon2', label: 'Main Hand II', hiddenInGrid: true },
    { id: 'Offhand2', label: 'Offhand II', hiddenInGrid: true }
  ];

  const SLOT_LABELS = Object.fromEntries(SLOT_DEFS.map((s) => [s.id, s.label]));

  const MOD_SECTIONS = [
    ['enchantMods', 'enchant'],
    ['implicitMods', 'implicit'],
    ['fracturedMods', 'fractured'],
    ['desecratedMods', 'desecrated'],
    ['explicitMods', 'explicit'],
    ['bondedMods', 'bonded'],
    ['craftedMods', 'crafted'],
    ['mutatedMods', 'mutated']
  ];

  function stripMarkup(text) {
    if (typeof text !== 'string') return '';
    return text
      .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
      .replace(/\[([^\]]+)\]/g, '$1');
  }

  function cleanModLines(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const entry of list) {
      if (typeof entry !== 'string') continue;
      for (const part of entry.split('\n')) {
        const line = stripMarkup(part).trim();
        if (line && !/^[a-z\s]+:$/i.test(line)) out.push(line);
      }
    }
    return out;
  }

  function formatProperty(prop) {
    if (!prop || typeof prop !== 'object' || prop.type === 109) return null;
    const label = stripMarkup(prop.name || '').trim();
    if (!label) return null;

    const rawValues = Array.isArray(prop.values)
      ? prop.values.map((v) => (Array.isArray(v) ? String(v[0]) : String(v)))
      : [];

    if (/\{\d+\}/.test(label)) {
      return label.replace(/\{(\d+)\}/g, (match, idxStr) => {
        const val = rawValues[Number(idxStr)];
        return val !== undefined ? val : match;
      });
    }

    const filteredValues = rawValues.filter((v) => v && v !== '0').join(', ');
    return filteredValues ? `${label}: ${filteredValues}` : label;
  }

  function formatRequirement(req) {
    if (!req || typeof req !== 'object') return null;
    const label = stripMarkup(req.name || '').trim();
    const value = Array.isArray(req.values) && req.values.length ? String(req.values[0][0]) : '';
    if (!label) return null;
    if (/\{\d+\}/.test(label)) {
      return label.replace(/\{0\}/g, value);
    }
    return value ? `${label} ${value}` : label;
  }

  function resolveIconUrl(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('//')) return 'https:' + url;
    if (url.startsWith('/')) return 'https://web.poecdn.com' + url;
    return url;
  }

  function rarityOf(frameTypeId) {
    const val = String(frameTypeId || '').toLowerCase();
    if (val.includes('unique')) return 'unique';
    if (val.includes('rare')) return 'rare';
    if (val.includes('magic')) return 'magic';
    if (val === 'gem') return 'gem';
    if (val === 'currency') return 'currency';
    return 'normal';
  }

  function getAllowedRunePrefixes(slot, baseType, rawProps) {
    const propsText = (Array.isArray(rawProps) ? rawProps : [])
      .map((p) => stripMarkup(p?.name || ''))
      .join(' ')
      .toLowerCase();
    const baseLower = String(baseType || '').toLowerCase();
    const combined = `${baseLower} ${propsText}`;

    if (slot === 'BodyArmour') {
      return ['body armour', 'body armours', 'armour'];
    }
    if (slot === 'Helm') {
      return ['helmet', 'helmets', 'armour'];
    }
    if (slot === 'Gloves') {
      return ['glove', 'gloves', 'armour'];
    }
    if (slot === 'Boots') {
      return ['boot', 'boots', 'armour'];
    }
    if (slot === 'Offhand' || slot === 'Offhand2') {
      if (/buckler/.test(combined)) {
        return ['buckler', 'bucklers', 'shields and bucklers', 'shield', 'shields', 'armour'];
      }
      if (/shield/.test(combined)) {
        return ['shield', 'shields', 'shields and bucklers', 'armour'];
      }
      if (/sceptre/.test(combined)) {
        return ['sceptre', 'sceptres', 'weapon', 'weapons'];
      }
      if (/focus|foci/.test(combined)) {
        return ['focus', 'foci', 'armour'];
      }
      if (/quiver/.test(combined)) {
        return ['quiver', 'quivers'];
      }
      return ['shield', 'shields', 'shields and bucklers', 'sceptre', 'sceptres', 'focus', 'foci', 'armour'];
    }
    if (slot === 'Weapon' || slot === 'Weapon2') {
      if (/\bwand\b/.test(combined)) {
        return ['wand', 'wands', 'wand or staff', 'caster weapon', 'weapon', 'weapons'];
      }
      if (/\bstaff\b/.test(combined) && !/quarterstaff/.test(combined)) {
        return ['staff', 'staves', 'wand or staff', 'caster weapon', 'weapon', 'weapons'];
      }
      if (/\bsceptre\b/.test(combined)) {
        return ['sceptre', 'sceptres', 'weapon', 'weapons'];
      }
      if (/\bcrossbow\b/.test(combined)) {
        return ['crossbow', 'crossbows', 'martial weapon', 'ranged weapon', 'weapon', 'weapons'];
      }
      if (/\bbow\b/.test(combined)) {
        return ['bow', 'bows', 'martial weapon', 'ranged weapon', 'weapon', 'weapons'];
      }
      return [
        'martial weapon',
        'melee weapon',
        'weapon',
        'weapons',
        'quarterstaff',
        'quarterstaves',
        'mace',
        'maces',
        'axe',
        'axes',
        'sword',
        'swords',
        'spear',
        'spears',
        'flail',
        'flails'
      ];
    }
    return null;
  }

  const RUNE_CATEGORY_PREFIX_RE = /^(martial weapon|wand or staff|wands?|staves|staff|sceptres?|bows?|crossbows?|quarterstaves|quarterstaff|maces?|axes?|swords?|spears?|flails?|shields and bucklers|shields?|bucklers?|foci|focus|quivers?|body armours?|helmets?|gloves?|boots?|armour|weapons?|melee weapon|ranged weapon|caster weapon)\s*:\s*([\s\S]+)$/i;

  function filterRuneEntriesForItem(rawEntries, allowedPrefixes) {
    if (!Array.isArray(rawEntries) || !rawEntries.length) return [];

    const blocks = [];
    for (const entry of rawEntries) {
      if (typeof entry !== 'string') continue;
      const cleaned = stripMarkup(entry).trim();
      if (cleaned) blocks.push(cleaned);
    }
    if (!blocks.length) return [];

    const hasAnyPrefix = blocks.some((b) => RUNE_CATEGORY_PREFIX_RE.test(b.split('\n')[0].trim()));
    if (!allowedPrefixes || !hasAnyPrefix) {
      return cleanModLines(blocks);
    }

    const matchedBlocks = [];
    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;

      const headerOnlyMatch = lines[0].match(/^([a-z\s]+):$/i);
      if (headerOnlyMatch) {
        const prefix = headerOnlyMatch[1].trim().toLowerCase();
        if (allowedPrefixes.includes(prefix)) {
          matchedBlocks.push(lines.slice(1).join('\n'));
        }
        continue;
      }

      const firstMatch = lines[0].match(RUNE_CATEGORY_PREFIX_RE);
      if (!firstMatch) {
        matchedBlocks.push(lines.join('\n'));
        continue;
      }

      const prefix = firstMatch[1].trim().toLowerCase();
      if (allowedPrefixes.includes(prefix)) {
        const restLines = lines.slice(1);
        matchedBlocks.push([firstMatch[2].trim(), ...restLines].filter(Boolean).join('\n'));
      }
    }

    return cleanModLines(matchedBlocks);
  }

  function extractGrantedSkill(sk) {
    if (!sk) return null;
    if (typeof sk === 'string') {
      const clean = stripMarkup(sk).trim();
      return clean ? { text: clean, iconUrl: '' } : null;
    }

    const valFromValues = Array.isArray(sk.values) && sk.values.length
      ? (Array.isArray(sk.values[0]) ? String(sk.values[0][0]) : String(sk.values[0]))
      : '';

    const rawName = stripMarkup(
      sk.skillName || sk.typeLine || sk.baseType || valFromValues || sk.name || ''
    ).trim();

    if (!rawName) return null;
    const lvl = sk.level ? `Level ${sk.level} ` : '';
    const text = /^grants skill:/i.test(rawName) ? rawName : `Grants Skill: ${lvl}${rawName}`;

    return {
      text,
      iconUrl: resolveIconUrl(sk.icon)
    };
  }

  function getSocketedEffectBonus(sections) {
    let totalBonus = 0;
    for (const sec of sections) {
      for (const line of sec.lines || []) {
        const m = String(line).match(
          /([+-]?\d+(?:\.\d+)?)%\s+increased\s+effect\s+of\s+socketed\s+(?:augment\s+items|runes|soul\s+cores|items)/i
        );
        if (m) {
          totalBonus += Number(m[1]) || 0;
        }
      }
    }
    return totalBonus;
  }

  function applySocketedEffectToLines(lines, bonusPct) {
    if (!bonusPct || !Array.isArray(lines) || !lines.length) return lines;
    const mult = 1 + bonusPct / 100;

    return lines.map((line) => {
      let changed = false;
      const scaled = String(line).replace(/([+-]?\d+(?:\.\d+)?)/g, (rawNum) => {
        const num = Number(rawNum);
        if (!Number.isFinite(num) || num === 0) return rawNum;
        changed = true;
        const val = Number((num * mult).toFixed(2));
        const sign = rawNum.startsWith('+') && val > 0 ? '+' : '';
        return `${sign}${val}`;
      });

      if (!changed) return line;
      const baseNums = String(line).match(/[+-]?\d+(?:\.\d+)?%?/g) || [];
      const baseLabel = baseNums.length === 1 ? baseNums[0] : 'base';
      const signPct = bonusPct > 0 ? `+${bonusPct}%` : `${bonusPct}%`;
      return `${scaled} (${baseLabel} ${signPct} effect)`;
    });
  }

  function normalizeItem(itemData, fallbackSlot, anointMap = {}) {
    if (!itemData) return null;
    const slot = itemData.inventoryId || fallbackSlot || '';
    const frameTypeId = itemData.frameTypeId || 'Normal';
    const baseTypeClean = stripMarkup(itemData.typeLine || itemData.baseType || '').trim();
    const isFlaskOrCharm = slot === 'Flask' || /\b(flask|charm)\b/i.test(baseTypeClean);
    const allowedRunePrefixes = getAllowedRunePrefixes(slot, baseTypeClean, itemData.properties);

    const sections = [];
    for (const [key, type] of MOD_SECTIONS) {
      const lines = cleanModLines(itemData[key]);
      if (lines.length) sections.push({ type, lines });
    }
    const socketedEffectPct = getSocketedEffectBonus(sections);

    const rawSocketed = Array.isArray(itemData.socketedItems) ? itemData.socketedItems : [];
    const socketedCount = rawSocketed.filter((s) => {
      const frame = String(s?.frameTypeId || '').toLowerCase();
      return frame !== 'gem';
    }).length;

    const isJewelItem = (s) => {
      const frame = String(s?.frameTypeId || '').toLowerCase();
      const type = String(s?.typeLine || s?.baseType || '').toLowerCase();
      const descr = String(s?.descrText || '').toLowerCase();
      return frame.includes('jewel') || descr.includes('jewel socket') || /sapphire|ruby|emerald|diamond|time-lost/.test(type);
    };

    const socketedJewels = rawSocketed
      .filter(isJewelItem)
      .map((s) => ({
        name: stripMarkup(s.name || '').trim(),
        baseType: stripMarkup(s.typeLine || s.baseType || '').trim(),
        rarity: rarityOf(s.frameTypeId),
        iconUrl: resolveIconUrl(s.icon),
        lines: cleanModLines([
          ...(s.implicitMods || []),
          ...(s.fracturedMods || []),
          ...(s.desecratedMods || []),
          ...(s.explicitMods || [])
        ])
      }));

    const jewelSet = new Set(rawSocketed.filter(isJewelItem));

    const runeMap = new Map();
    for (const s of rawSocketed) {
      if (jewelSet.has(s)) continue;
      const frame = String(s?.frameTypeId || '').toLowerCase();
      if (frame === 'gem') continue;
      const rName = stripMarkup(s?.typeLine || s?.baseType || s?.name || '').trim();
      if (!rName) continue;
      const rawREntries = [
        ...(s?.runeMods || []),
        ...(s?.implicitMods || []),
        ...(s?.explicitMods || [])
      ].filter((entry) => typeof entry === 'string' && !/^socket-bound$/i.test(stripMarkup(entry).trim()));

      const rawMods = filterRuneEntriesForItem(rawREntries, allowedRunePrefixes);
      const rMods = applySocketedEffectToLines(rawMods, socketedEffectPct);
      const key = `${rName}|${rMods.join('|')}`;
      if (!runeMap.has(key)) {
        runeMap.set(key, { name: rName, iconUrl: resolveIconUrl(s?.icon), mods: rMods, count: 0 });
      }
      runeMap.get(key).count += 1;
    }
    const socketedRunes = Array.from(runeMap.values());

    const rawItemRuneEntries = Array.isArray(itemData.runeMods) ? itemData.runeMods : [];
    const runeMods = [];
    const bondedRuneMods = [];
    for (const entry of rawItemRuneEntries) {
      if (typeof entry !== 'string') continue;
      const lines = entry.split('\n').map((l) => stripMarkup(l).trim()).filter(Boolean);
      if (!lines.length) continue;
      if (/^bonded:/i.test(lines[0])) {
        bondedRuneMods.push(...lines);
      } else if (!socketedRunes.length) {
        const filtered = filterRuneEntriesForItem([entry], allowedRunePrefixes);
        runeMods.push(...applySocketedEffectToLines(filtered, socketedEffectPct));
      }
    }

    const grantedSkills = Array.isArray(itemData.grantedSkills)
      ? itemData.grantedSkills.map(extractGrantedSkill).filter(Boolean)
      : [];

    const properties = Array.isArray(itemData.properties)
      ? itemData.properties.map(formatProperty).filter(Boolean)
      : [];
    const utilityMods = cleanModLines(itemData.utilityMods);
    const requirements = Array.isArray(itemData.requirements)
      ? itemData.requirements.map(formatRequirement).filter(Boolean)
      : [];

    const allocatedNotables = [];
    const seenNotables = new Set();
    for (const sec of sections) {
      if (sec.type !== 'enchant' && sec.type !== 'implicit') continue;
      for (const line of sec.lines) {
        const m = line.match(/^allocates\s+(.+)$/i);
        if (!m) continue;
        const nName = m[1].trim();
        const key = nName.toLowerCase();
        if (seenNotables.has(key)) continue;
        seenNotables.add(key);
        const info = anointMap?.[key];
        if (info?.lines?.length) {
          allocatedNotables.push({
            name: info.name || nName,
            iconUrl: info.iconUrl || '',
            lines: info.lines
          });
        }
      }
    }

    const rawDescr = stripMarkup(itemData.descrText || '').trim();
    const isJewel = slot === 'PassiveJewels'
      || String(frameTypeId).toLowerCase().includes('jewel')
      || /\b(jewel|emerald|sapphire|ruby|diamond)\b/i.test(baseTypeClean)
      || /place into an allocated jewel socket/i.test(rawDescr);
    const descrText = (isFlaskOrCharm || isJewel) ? '' : rawDescr;

    let corruptedLabel = '';
    if (itemData.doubleCorrupted) corruptedLabel = 'Twice Corrupted';
    else if (itemData.sanctified) corruptedLabel = 'Sanctified';
    else if (itemData.corrupted) corruptedLabel = 'Corrupted';
    else if (itemData.mirrored) corruptedLabel = 'Mirrored';

    return {
      slot,
      slotX: Number.isFinite(Number(itemData.x)) ? Number(itemData.x) : 99,
      label: SLOT_LABELS[slot] || slot,
      name: stripMarkup(itemData.name || '').trim(),
      baseType: baseTypeClean,
      isFlaskOrCharm,
      rarity: rarityOf(frameTypeId),
      runic: String(frameTypeId).toLowerCase().startsWith('runic'),
      ilvl: itemData.ilvl ?? null,
      corruptedLabel,
      iconUrl: resolveIconUrl(itemData.icon),
      socketedCount,
      socketedJewels,
      socketedRunes,
      runeMods,
      bondedRuneMods,
      grantedSkills,
      sections,
      allocatedNotables,
      properties,
      utilityMods,
      requirements,
      descrText
    };
  }

  function normalizeSkills(raw) {
    const groups = Array.isArray(raw?.skills) ? raw.skills : [];
    if (!groups.length) return [];

    const granted = new Set();
    for (const entry of [...(raw.items || []), ...(raw.flasks || []), ...(raw.jewels || [])]) {
      const item = entry?.itemData || entry;
      for (const skill of item?.grantedSkills || []) {
        const parsed = extractGrantedSkill(skill);
        if (parsed?.text) granted.add(parsed.text.toLowerCase());
      }
    }

    const out = [];
    for (const group of groups) {
      const gems = Array.isArray(group?.allGems) ? group.allGems : [];
      let active = null;
      const supports = [];

      for (const gem of gems) {
        const item = gem?.itemData || gem;
        const name = stripMarkup(item?.typeLine || item?.baseType || gem?.name || '').trim();
        if (!name) continue;

        const props = Array.isArray(item?.properties) ? item.properties : [];
        const calc = gem?.calculatedLevels || item?.calculatedLevels || null;

        const qualRaw = props.find((p) => /quality/i.test(p?.name || ''))?.values?.[0]?.[0];
        const propQual = qualRaw ? Number(String(qualRaw).replace(/[^0-9]/g, '')) : 0;
        const baseQual = Number.isFinite(Number(gem?.quality)) && Number(gem.quality) > 0 ? Number(gem.quality) : propQual;
        const calcQual = Number.isFinite(Number(calc?.quality)) && Number(calc.quality) > 0 ? Number(calc.quality) : baseQual;
        const quality = calcQual > 0 ? String(calcQual) : '';

        const propLvlRaw = props.find((p) => /\blevel\b/i.test(stripMarkup(p?.name || '')))?.values?.[0]?.[0];
        const propLvl = propLvlRaw ? Number(String(propLvlRaw).replace(/[^0-9]/g, '')) : null;
        const baseLvl = Number.isFinite(Number(gem?.level)) && Number(gem.level) > 0 ? Number(gem.level) : propLvl;

        const calcLvl = Number(calc?.level);
        const totalLvl = Number.isFinite(calcLvl) && calcLvl > 0 ? calcLvl : baseLvl;

        const entry = {
          name,
          iconUrl: resolveIconUrl(item?.icon),
          level: totalLvl || baseLvl,
          baseLevel: baseLvl,
          quality
        };

        if (item?.support === true || active) {
          supports.push(entry);
        } else {
          active = entry;
        }
      }

      if (!active) continue;
      const dps = Array.isArray(group.dps) && Number(group.dps[0]?.dps) > 0 ? Number(group.dps[0].dps) : 0;
      out.push({
        name: active.name,
        iconUrl: active.iconUrl,
        level: active.level,
        baseLevel: active.baseLevel,
        quality: active.quality,
        granted: granted.has(active.name.toLowerCase()),
        dps,
        supports: supports.slice(0, 6)
      });
    }

    return out
      .sort((a, b) => b.dps - a.dps)
      .slice(0, 14)
      .map(({ dps, ...rest }) => rest);
  }

  function normalizeCharacter(raw, meta = {}) {
    const items = Array.isArray(raw.items) ? raw.items.map((e) => e?.itemData || e) : [];
    const bySlot = new Map();
    const groups = { charms: [], jewels: [], runes: [] };
    const seen = { charms: new Set(), jewels: new Set(), runes: new Set() };
    const anointMap = meta.anointMap || {};

    const pushUnique = (group, itemData, fallbackSlot) => {
      if (!itemData) return;
      const key = itemData.id || `${itemData.typeLine}|${itemData.x}|${itemData.y}|${itemData.inventoryId}`;
      if (!key || seen[group].has(key)) return;
      seen[group].add(key);
      const norm = normalizeItem(itemData, fallbackSlot, anointMap);
      if (norm) groups[group].push(norm);
    };

    for (const itemData of items) {
      const slot = itemData?.inventoryId;
      if (!slot) continue;
      if (slot === 'Flask') pushUnique('charms', itemData, 'Flask');
      else if (slot === 'PassiveJewels') pushUnique('jewels', itemData, 'PassiveJewels');
      else if (slot === 'Chakra') pushUnique('runes', itemData, 'Chakra');
      else if (!bySlot.has(slot)) bySlot.set(slot, normalizeItem(itemData, slot, anointMap));
    }

    (raw.flasks || []).forEach((e) => pushUnique('charms', e?.itemData || e, 'Flask'));
    (raw.jewels || []).forEach((e) => pushUnique('jewels', e?.itemData || e, 'PassiveJewels'));

    groups.charms.sort((a, b) => {
      const aIsCharm = /charm/i.test(a.baseType || '') ? 0 : 1;
      const bIsCharm = /charm/i.test(b.baseType || '') ? 0 : 1;
      if (aIsCharm !== bIsCharm) return aIsCharm - bIsCharm;
      return (a.slotX ?? 99) - (b.slotX ?? 99);
    });

    groups.jewels.sort((a, b) => {
      const aTitle = a.name || a.baseType || '';
      const bTitle = b.name || b.baseType || '';
      return aTitle.localeCompare(bTitle);
    });

    const charmLabel = groups.charms.some((i) => /charm/i.test(i.baseType || '')) ? 'Charms' : 'Flasks';
    const equipment = {};
    for (const def of SLOT_DEFS) {
      const item = bySlot.get(def.id);
      if (item) equipment[def.id] = item;
    }

    const hasSecondSet = Boolean(equipment.Weapon2 || equipment.Offhand2);
    const className = stripMarkup(raw.class || '').trim();
    const classSlug = className.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const account = raw.account || meta.account || '';
    const name = raw.name || meta.name || '';
    const league = raw.league || meta.league || '';

    return {
      account,
      name,
      league,
      level: raw.level ?? null,
      class: className,
      classIconUrl: classSlug ? `https://assets.poe.ninja/poe2/classes/${classSlug}.webp` : '',
      pobCode: raw.pathOfBuildingExport || '',
      hasSecondSet,
      equipment,
      charmLabel,
      charms: groups.charms,
      jewels: groups.jewels,
      runes: groups.runes,
      skills: normalizeSkills(raw),
      sourceUrl: meta.sourceUrl || `https://poe.ninja/poe2/builds/streamers/character/${encodeURIComponent(account)}/${encodeURIComponent(name)}`
    };
  }

  function parseCharacterUrl(input) {
    const raw = String(input || '').trim();
    if (!raw) throw new Error('Paste a character link from poe.ninja');

    let url;
    try {
      url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    } catch {
      throw new Error('Invalid URL');
    }

    if (!/(^|\.)poe\.ninja$/i.test(url.hostname)) {
      throw new Error('Link must be from poe.ninja');
    }

    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if ((segments[0] || '').toLowerCase() !== 'poe2') {
      throw new Error('This is a PoE 1 link, expected /poe2/...');
    }

    const rest = segments.slice(1);
    const kind = (rest[0] || '').toLowerCase();
    const charIdx = rest.findIndex((s, i) => i > 0 && ['character', 'char'].includes(s.toLowerCase()));
    if (charIdx === -1) throw new Error('Missing /character/ segment in link');

    const before = rest.slice(1, charIdx);
    const after = rest.slice(charIdx + 1).filter(Boolean);

    let league = null;
    let account = null;
    let name = null;

    if (kind === 'profile') {
      account = before[0] || null;
      league = before[1] || null;
      name = after.pop() || null;
    } else {
      league = before[0] || null;
      name = after.pop() || null;
      account = after.pop() || null;
    }

    if (!account || !name) throw new Error('Could not extract account and character name from link');
    return { league, account, name, sourceUrl: url.toString() };
  }

  root.PoE2Parser = {
    SLOT_DEFS,
    normalizeCharacter,
    parseCharacterUrl
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);