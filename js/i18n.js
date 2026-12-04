(function (root) {
  'use strict';

  const DICT = {
    refreshBuild: 'Refresh current character gear & skills',
    changeChar: 'Switch character or paste custom link',
    copyPob: 'Copy Path of Building import code',
    copied: 'Copied!',
    copyErr: 'Copy failed',
    openNinja: 'Open on poe.ninja ↗',
    charFor: 'Character for',
    foundChars: 'Found streamer characters:',
    pasteLink: 'Or paste a character link from <code>poe.ninja/poe2/...</code>:',
    loadBtn: 'Load',
    autoBtn: 'Auto-find',
    autoBtnTip: 'Rescan poe.ninja for all streamer characters',
    backBtn: 'Back',
    backBtnTip: 'Return to active character',
    pasteBtnTip: 'Paste link from clipboard',
    charActive: 'Active',
    charLatest: '★ Latest',
    searchingNinja: 'Searching streamer on poe.ninja...',
    notFoundAuto: 'Not found automatically. Paste link manually.',
    loadingBuild: 'Loading build from poe.ninja...',
    loadCharErr: 'Failed to load character data',
    renderErr: 'Render error:',
    extUpdated: 'Extension updated - reload Twitch page (F5)',
    popupOpenTwitch: 'Open a stream on Twitch.tv',
    popupSaved: 'Saved streamers',
    popupEmpty: 'No saved channels yet',
    popupDelete: 'Remove',
    popupClearCache: 'Clear build cache',
    popupCleared: 'Cleared cache entries:'
  };

  function t(key) {
    return DICT[key] || key;
  }

  root.PoE2I18n = { t };
})(typeof globalThis !== 'undefined' ? globalThis : self);