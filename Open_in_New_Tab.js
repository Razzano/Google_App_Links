// ==UserScript==
// @name         Google Apps Links - Open in New Tab
// @namespace    srazzano
// @version      1.6.6
// @description  Forces Google Home Page links to open in new tabs
// @license      MIT
// @author       Sonny Razzano a.k.a. srazzano
// @icon         https://raw.githubusercontent.com/Razzano/Images/master/googleicon64.png
// @include      /^https:\/\/([\w-]+\.)*google\.(com?\.[a-z]{2}|[a-z]{2,3})\/.*$/
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_openInTab
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_addValueChangeListener
// @downloadURL  https://update.greasyfork.org/scripts/593134/Google%20Apps%20Links%20-%20Open%20in%20New%20Tab.user.js
// @updateURL    https://update.greasyfork.org/scripts/593134/Google%20Apps%20Links%20-%20Open%20in%20New%20Tab.meta.js
// @run-at       document-start
// ==/UserScript==

(() => {

  'use strict';

  // ==========================================================================
  // SETTINGS (stored values, toggled from the Tampermonkey menu, applied live)
  // ==========================================================================

  const settingsCache = new Map();

  const Settings = {
    get(key, fallback) {
      if (!settingsCache.has(key)) settingsCache.set(key, GM_getValue(key));
      const value = settingsCache.get(key);
      return value === undefined ? fallback : value;
    },
    set(key, value) {
      settingsCache.set(key, value);
      GM_setValue(key, value);
      return value;
    }
  };

  const DEFAULTS = {
    ALL_LINKS_IN_NEW_TAB: true,
    ORGANIZE_MENU_APPS: true,
    REMOVE_GOOGLE_SEARCH_SUFFIX: true,
    VOICE_SEARCH_NEW_TAB: true,
    LENS_RESULTS_NEW_TAB: true
  };

  // =============================================================================================================
  // LANGUAGE / STRING TRANSLATIONS
  // =============================================================================================================

  const LANG_LONG = (document.documentElement.lang || navigator.language || 'en').trim();
  const LANG_SHORT = LANG_LONG.split('-')[0].toLowerCase();

  const strings = STRING_TRANSLATIONS();
  const localizedString = { ...(strings.en ?? {}), ...(strings[LANG_SHORT] ?? {}), ...(strings[LANG_LONG] ?? {}) };

  const LABELS = {
    ALL_LINKS_IN_NEW_TAB: localizedString.ALL_LINKS_IN_NEW_TAB,
    ORGANIZE_MENU_APPS: localizedString.ORGANIZE_MENU_APPS,
    REMOVE_GOOGLE_SEARCH_SUFFIX: localizedString.REMOVE_GOOGLE_SEARCH_SUFFIX,
    VOICE_SEARCH_NEW_TAB: localizedString.VOICE_SEARCH_NEW_TAB,
    LENS_RESULTS_NEW_TAB: localizedString.LENS_RESULTS_NEW_TAB
  };

  const cfg = {};
  for (const key of Object.keys(DEFAULTS)) cfg[key] = Settings.get(key, DEFAULTS[key]);

  const APP_ORDER_1 = ['Earth', 'Calendar', 'Contacts', 'Maps', 'News', 'Photos', 'Play', 'Translate', 'YouTube'];
  const APP_ORDER_2 = ['Account', 'Arts and Culture', 'Books', 'Blogger', 'Chat', 'Chrome Web Store', 'Drive'];

  let appsSnapshot = null;

  const organizeGoogleApps = () => {
    if (!cfg.ORGANIZE_MENU_APPS) return;
    const items = document.querySelectorAll('li[data-is-draggable="true"]');
    if (items.length < APP_ORDER_1.length + APP_ORDER_2.length) return;
    const byName = new Map();
    for (const li of items) {
      const name = (
        li.querySelector('[data-text]')?.dataset.text ||
        li.getAttribute('aria-label') ||
        li.querySelector('a')?.getAttribute('aria-label') ||
        li.innerText
      )?.trim().split('\n')[0];
      if (name && !byName.has(name)) byName.set(name, li);
    }
    const apps1 = APP_ORDER_1.map((n) => byName.get(n));
    const apps2 = APP_ORDER_2.map((n) => byName.get(n));
    if (apps1.includes(undefined) || apps2.includes(undefined)) return;
    const lists = [...new Set([...apps1, ...apps2].map((li) => li.parentElement))];
    if (lists.length < 2 || lists.includes(null)) return;
    lists.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const [top, bottom] = lists;
    const isOrdered = (apps, list) => apps.every((app, i) => list.children[i] === app);
    if (isOrdered(apps1, top) && isOrdered(apps2, bottom)) return;
    if (!appsSnapshot || !appsSnapshot.menu1.isConnected || !appsSnapshot.menu2.isConnected) {
      appsSnapshot = {
        menu1: top, menu2: bottom,
        kids1: Array.from(top.children),
        kids2: Array.from(bottom.children),
      };
    }
    top.prepend(...apps1);
    bottom.prepend(...apps2);
  };

  const restoreGoogleApps = () => {
    const s = appsSnapshot;
    appsSnapshot = null;
    if (!s || !s.menu1.isConnected || !s.menu2.isConnected) return;
    const all = [...s.kids1, ...s.kids2];
    if (s.menu1.children.length + s.menu2.children.length !== all.length) return;
    if (!all.every((n) => n.parentElement === s.menu1 || n.parentElement === s.menu2)) return;
    s.menu1.replaceChildren(...s.kids1);
    s.menu2.replaceChildren(...s.kids2);
  };

  if (window.top !== window) {
    const FRAME_NONE = '__none__';

    const fixFrameLink = (a) => {
      if (!cfg.ALL_LINKS_IN_NEW_TAB || a.dataset.newTabFixed) return;
      a.dataset.newTabFixed = '1';
      a.dataset.origTarget = a.getAttribute('target') ?? FRAME_NONE;
      a.dataset.origRel = a.getAttribute('rel') ?? FRAME_NONE;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    };

    const fixFrameLinks = () => {
      if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
      document.querySelectorAll('a[href]').forEach(fixFrameLink);
    };

    const restoreFrameLinks = () => {
      document.querySelectorAll('a[data-new-tab-fixed]').forEach((a) => {
        const t = a.dataset.origTarget, r = a.dataset.origRel;
        if (t === FRAME_NONE || t === undefined) a.removeAttribute('target'); else a.setAttribute('target', t);
        if (r === FRAME_NONE || r === undefined) a.removeAttribute('rel'); else a.setAttribute('rel', r);
        delete a.dataset.newTabFixed;
        delete a.dataset.origTarget;
        delete a.dataset.origRel;
      });
    };

    const run = () => {
      if (cfg.ORGANIZE_MENU_APPS) organizeGoogleApps();
      fixFrameLinks();
    };

    GM_addValueChangeListener('ORGANIZE_MENU_APPS', (name, oldValue, newValue) => {
      cfg.ORGANIZE_MENU_APPS = newValue === undefined ? DEFAULTS.ORGANIZE_MENU_APPS : newValue;
      if (cfg.ORGANIZE_MENU_APPS) run(); else restoreGoogleApps();
    });

    GM_addValueChangeListener('ALL_LINKS_IN_NEW_TAB', (name, oldValue, newValue) => {
      cfg.ALL_LINKS_IN_NEW_TAB = newValue === undefined ? DEFAULTS.ALL_LINKS_IN_NEW_TAB : newValue;
      if (cfg.ALL_LINKS_IN_NEW_TAB) fixFrameLinks(); else restoreFrameLinks();
    });

    document.addEventListener('click', (e) => {
      if (!cfg.ALL_LINKS_IN_NEW_TAB || e.defaultPrevented) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank') return;
      if (!/^https?:/i.test(a.href)) return;
      e.preventDefault();
      window.open(a.href, '_blank', 'noopener,noreferrer');
    }, true);

    const startFrame = () => {
      run();
      new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
    };
    document.body ? startFrame() : document.addEventListener('DOMContentLoaded', startFrame, { once: true });
    return;
  }

  const registerMenu = () => {
    for (const key of Object.keys(DEFAULTS)) {
      // ✅ ❌ 🟢 🔴
      GM_registerMenuCommand(`${cfg[key] ? '🟢' : '🔴'} ${LABELS[key]}`,
        () => {
          cfg[key] = Settings.set(key, !cfg[key]);
          applySetting(key);
          registerMenu();
        },
        { id: key, autoClose: false }
      );
    }
  };

  registerMenu();

  if (typeof GM_addValueChangeListener === 'function') {
    for (const key of Object.keys(DEFAULTS)) {
      GM_addValueChangeListener(key, (name, oldValue, newValue, remote) => {
        if (!remote) return;
        settingsCache.set(name, newValue);
        cfg[name] = newValue === undefined ? DEFAULTS[name] : newValue;
        applySetting(name);
        registerMenu();
      });
  } }

  const REL = 'noopener noreferrer';
  const LENS_MARKER = 'lens_newtab=1';
  const NONE = '__none__';

  const SEARCH_ORIGIN = 'https://www.google.' + (location.hostname.match(/(?:^|\.)google\.(.+)$/)?.[1] ?? 'com');

  const isLensResultUrl = (url) => {
    try {
      const u = new URL(url, location.href);
      if (!u.search.includes('vsrid=')) return false;
      if (u.hostname.includes('lens.google.')) return true;
      if (u.hostname.includes('google.') && u.pathname.startsWith('/search')) return true;
      return false;
    } catch (_) { return false; }
  };

  const handleLensResultImmediate = () => {
    if (!cfg.LENS_RESULTS_NEW_TAB) return false;
    if (!isLensResultUrl(location.href)) return false;
    if (location.search.includes(LENS_MARKER)) return false;
    const sep = location.search.includes('?') ? '&' : '?';
    const newUrl = location.href + sep + LENS_MARKER;
    let opened = false;
    try {
      if (typeof GM_openInTab === 'function') { GM_openInTab(newUrl, { active: true, insert: true }); opened = true; }
    } catch (_) {}
    if (!opened) {
      const w = window.open(newUrl, '_blank', 'noopener,noreferrer');
      opened = !!w;
    }
    if (opened) {
      try { location.replace(SEARCH_ORIGIN + '/'); }
      catch (_) { history.back(); }
      return true;
    }
    return false;
  };

  if (handleLensResultImmediate()) return;
  let lastLensUrl = location.href;
  const watchLensUrl = () => {
    if (location.href === lastLensUrl) return;
    lastLensUrl = location.href;
    handleLensResultImmediate();
  };

  const patchHistoryForLens = () => {
    try {
      const nativePush = history.pushState;
      const nativeReplace = history.replaceState;
      history.pushState = function (...args) {
        const ret = nativePush.apply(this, args);
        watchLensUrl();
        return ret;
      };
      history.replaceState = function (...args) {
        const ret = nativeReplace.apply(this, args);
        watchLensUrl();
        return ret;
      };
      window.addEventListener('popstate', watchLensUrl);
      setInterval(watchLensUrl, 500);
    } catch (_) {}
  };

  patchHistoryForLens();

  GM_addStyle(`
    #yDmH0d div.LVal7b.nq7pOb { box-shadow: inset 0px 0px 6px rgba(255 255 255 / 0.5) !important; }
    #yDmH0d div.LVal7b.nq7pOb button { display: none !important; }
    #yDmH0d div.LVal7b.nq7pOb a:hover { background: rgba(120 120 120 / 0.2) !important; }
    body#gsr #gb > div.gb_z > div:nth-child(2) { max-height: calc(-98px + 100vh); }
    #gb div[style*="width: 370"][style*="z-index: 991"][style*="max-width: calc("][style*="max-height: calc("] {
      height: calc(-70px + 100dvh) !important;
    }
  `);

  const openSearch = (text) => {
    const query = (text ?? '').trim();
    if (!query) return;
    window.open(`${SEARCH_ORIGIN}/search?q=${encodeURIComponent(query)}`, '_blank', 'noopener,noreferrer');
  };

  const openSearchPrivileged = (text) => {
    const query = (text ?? '').trim();
    if (!query) return false;
    const url = `${SEARCH_ORIGIN}/search?q=${encodeURIComponent(query)}`;
    try {
      if (typeof GM_openInTab === 'function') { GM_openInTab(url, { active: true, insert: true }); return true; }
    } catch (_) { }
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    return !!w;
  };

  const setFormVoiceTarget = (form) => {
    if (!form) return form;
    try {
      if (cfg.ALL_LINKS_IN_NEW_TAB && cfg.VOICE_SEARCH_NEW_TAB) form.target = '_blank';
      else form.removeAttribute('target');
    } catch (_) {}
    return form;
  };

  const forceNewTab = (link) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
    if (!link || link.dataset.newTabFixed) return;
    link.dataset.newTabFixed = '1';
    link.dataset.origTarget = link.getAttribute('target') ?? NONE;
    link.dataset.origRel = link.getAttribute('rel') ?? NONE;
    if (link.target !== '_blank') link.target = '_blank';
    link.rel = REL;
  };

  const restoreLinks = () => {
    for (const link of document.querySelectorAll('a[data-new-tab-fixed]')) {
      const t = link.dataset.origTarget;
      const r = link.dataset.origRel;
      if (t === NONE || t === undefined) link.removeAttribute('target');
      else link.setAttribute('target', t);
      if (r === NONE || r === undefined) link.removeAttribute('rel');
      else link.setAttribute('rel', r);
      delete link.dataset.newTabFixed;
      delete link.dataset.origTarget;
      delete link.dataset.origRel;
    }
  };

  const fixLinksIn = (root) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB || !root) return;
    if (root.nodeType !== 1) return;
    if (root.matches?.('a[href]')) forceNewTab(root);
    for (const link of root.querySelectorAll('a[href]')) forceNewTab(link);
  };

  const initSearchBox = () => {
    const searchBox = document.querySelector('textarea[name="q"]');
    if (!searchBox || searchBox.dataset.searchFixed) return;
    searchBox.dataset.searchFixed = '1';
    searchBox.addEventListener('keydown', (e) => {
      if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
      if (e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      openSearch(searchBox.value);
    }, true);
  };

  let suggestionHandled = false;

  const isAIMode = (el) => {
    if (!el) return false;
    const hit = el.closest?.('[aria-label*="AI Mode" i], [aria-label*="AI mode" i], [data-ved*="ai-mode" i]');
    if (hit) return true;
    const btn = el.closest?.('button, [role="button"], a[href]');
    if (!btn) return false;
    const label = ((btn.textContent || '') + ' ' + (btn.getAttribute?.('aria-label') || '')).trim();
    return /^AI Mode$/i.test(label);
  };

  const MEDIA_GUARD = 'audio, video, button, a[href], [role="button"], ' +
    '[aria-label*="listen" i], [aria-label*="pronounc" i], [aria-label*="play" i], ' +
    '[aria-label*="speaker" i], [aria-label*="voice" i], [aria-label*="mic" i], ' +
    '[aria-label*="speak" i], [data-ved*="voice"]';

  document.addEventListener('mousedown', (e) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB || e.button !== 0) return;
    suggestionHandled = false;
    if (e.target.closest(MEDIA_GUARD)) return;
    const listbox = e.target.closest('ul[role="listbox"], [role="listbox"]');
    if (!listbox) return;
    const item = e.target.closest('li');
    if (!item || !listbox.contains(item)) return;
    const span = e.target.closest('span');
    if (!span || !item.contains(span)) return;
    const text = span.textContent.trim();
    if (!text || text === 'See more' || text === 'Delete') return;
    e.preventDefault();
    e.stopPropagation();
    suggestionHandled = true;
    openSearch(text);
  }, true);

  document.addEventListener('click', (e) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
    if (isAIMode(e.target)) return;
    if (suggestionHandled) {
      suggestionHandled = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const button = e.target.closest('input[type="submit"], button');
    if (button) {
      if (button.closest('[aria-label*="listen" i], [aria-label*="pronounc" i], [aria-label*="play" i], [aria-label*="speaker" i], [aria-label*="voice" i], [aria-label*="mic" i], [aria-label*="speak" i], [data-ved*="voice"]')) return;
      const form = button.closest('form');
      const searchBox = document.querySelector('textarea[name="q"]');
      if (form && searchBox && form.contains(searchBox)) {
        if (!searchBox.value.trim()) return;
        e.preventDefault();
        e.stopPropagation();
        openSearch(searchBox.value);
        return;
    } }
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (
      link.closest('.gb_A, .apps-menu, [role="menu"]') ||
      (link.href.includes('google.') &&
        (link.href.includes('/?authuser=') || link.href.includes('accounts.google')))
    ) {
      forceNewTab(link);
    }
  }, true);

  let voicePatched = false;
  let voiceActive = false;

  const isSearchForm = (form) => {
    if (!form) return false;
    return !!form.querySelector('textarea[name="q"], input[name="q"]');
  };

  const openFromForm = (form) => {
    const box = form?.querySelector('textarea[name="q"], input[name="q"]');
    if (!box) return false;
    const query = box.value.trim();
    if (!query) return false;
    openSearch(query);
    return true;
  };

  const applyVoiceTargets = () => {
    for (const f of document.querySelectorAll('form')) if (isSearchForm(f)) setFormVoiceTarget(f);
  };

  const patchFormMethods = () => {
    if (voicePatched) return;
    voicePatched = true;
    const nativeSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function (...args) {
      if (cfg.ALL_LINKS_IN_NEW_TAB && isSearchForm(this)) {
        if (voiceActive) { setFormVoiceTarget(this); voiceActive = false; }
        else if (openFromForm(this)) return;
      }
      return nativeSubmit.apply(this, args);
    };
    if (HTMLFormElement.prototype.requestSubmit) {
      const nativeRequestSubmit = HTMLFormElement.prototype.requestSubmit;
      HTMLFormElement.prototype.requestSubmit = function (...args) {
        if (cfg.ALL_LINKS_IN_NEW_TAB && isSearchForm(this)) {
          if (voiceActive) { setFormVoiceTarget(this); voiceActive = false; }
          else if (openFromForm(this)) return;
        }
        return nativeRequestSubmit.apply(this, args);
      };
    }
  };

  patchFormMethods();

  document.addEventListener('submit', (e) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
    if (voiceActive) {
      setFormVoiceTarget(e.target);
      voiceActive = false;
      return;
    }
    if (!isSearchForm(e.target)) return;
    const box = e.target.querySelector('textarea[name="q"], input[name="q"]');
    if (box && !box.value.trim()) return;
    e.preventDefault();
    e.stopPropagation();
    openFromForm(e.target);
  }, true);

  document.addEventListener('click', (e) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
    const mic = e.target.closest(
      '[aria-label*="voice" i], [aria-label*="mic" i], [aria-label*="Speak" i], ' +
      '[data-ved*="voice"], button[aria-label*="Search by voice" i], div[role="button"][aria-label*="voice" i]'
    );
    if (mic) {
      voiceActive = true;
      setFormVoiceTarget(mic.closest('form') || document.querySelector('form:has(textarea[name="q"], input[name="q"])'));
    }
  }, true);

  let voiceWatchTimer = null;
  const watchVoiceResult = () => {
    if (voiceWatchTimer) return;
    const start = Date.now();
    let lastValue = '';
    voiceWatchTimer = setInterval(() => {
      const box = document.querySelector('textarea[name="q"], input[name="q"]');
      const val = box?.value.trim() ?? '';
      if (voiceActive && val && val !== lastValue && !location.pathname.startsWith('/search')) lastValue = val;
      if (Date.now() - start > 15000) {
        clearInterval(voiceWatchTimer);
        voiceWatchTimer = null;
        voiceActive = false;
      }
      if (location.pathname.startsWith('/search')) voiceActive = false;
    }, 300);
  };

  document.addEventListener('click', (e) => {
    if (!cfg.ALL_LINKS_IN_NEW_TAB) return;
    const mic = e.target.closest('[aria-label*="voice" i], [aria-label*="mic" i]');
    if (mic) watchVoiceResult();
  }, true);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        fixLinksIn(node);
        if (node.matches?.('textarea[name="q"]') || node.querySelector?.('textarea[name="q"]')) initSearchBox();
      }
      if (m.type === 'attributes' && cfg.ALL_LINKS_IN_NEW_TAB && m.target.matches?.('a[href]')) forceNewTab(m.target);
    }
    if (cfg.ORGANIZE_MENU_APPS) organizeGoogleApps();
  });

  const TITLE_SUFFIX_RE = /\s+[-–—]\s+[^-–—]*Google[^-–—]*$/i;
  let removedTitleSuffix = '';
  let lastCleanedTitle = '';

  function cleanGoogleTitle() {
    if (!cfg.REMOVE_GOOGLE_SEARCH_SUFFIX) return;
    if (!location.pathname.startsWith('/search')) return;
    const title = document.title;
    if (!title || title === lastCleanedTitle) return;
    const m = title.match(TITLE_SUFFIX_RE);
    if (!m) return;
    removedTitleSuffix = m[0];
    lastCleanedTitle = title.slice(0, m.index);
    document.title = lastCleanedTitle;
  }

  function restoreGoogleTitle() {
    if (!location.pathname.startsWith('/search') || !removedTitleSuffix) return;
    if (document.title === lastCleanedTitle) document.title += removedTitleSuffix;
    lastCleanedTitle = '';
  }

  let titleWatched = false;

  const watchTitle = () => {
    if (titleWatched) return;
    const titleElement = document.querySelector('title');
    if (!titleElement) return;
    titleWatched = true;
    new MutationObserver(cleanGoogleTitle).observe(titleElement, { childList: true });
  };

  cleanGoogleTitle();
  watchTitle();

  function applySetting(key) {
    switch (key) {
      case 'ALL_LINKS_IN_NEW_TAB':
        if (cfg[key]) fixLinksIn(document.body);
        else restoreLinks();
        applyVoiceTargets();
        break;
      case 'VOICE_SEARCH_NEW_TAB':
        applyVoiceTargets();
        break;
      case 'ORGANIZE_MENU_APPS':
        if (cfg[key]) organizeGoogleApps();
        else restoreGoogleApps();
        break;
      case 'REMOVE_GOOGLE_SEARCH_SUFFIX':
        if (cfg[key]) cleanGoogleTitle();
        else restoreGoogleTitle();
        break;
      case 'LENS_RESULTS_NEW_TAB':
        break;
  } }

  const start = () => {
    watchTitle();
    fixLinksIn(document.body);
    initSearchBox();
    applyVoiceTargets();
    if (cfg.ORGANIZE_MENU_APPS) organizeGoogleApps();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'target'],
    });
  };

  document.body ? start() : document.addEventListener('DOMContentLoaded', start, { once: true });

  function STRING_TRANSLATIONS() {
    return {
      ar: {
        ALL_LINKS_IN_NEW_TAB: 'جميع الروابط في علامة تبويب جديدة',
        ORGANIZE_MENU_APPS: 'تنظيم تطبيقات القائمة',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'إزالة لاحقة بحث Google',
        VOICE_SEARCH_NEW_TAB: 'البحث الصوتي في علامة تبويب جديدة',
        LENS_RESULTS_NEW_TAB: 'نتائج Lens في علامة تبويب جديدة'
      },
      bn: {
        ALL_LINKS_IN_NEW_TAB: 'সব লিঙ্ক নতুন ট্যাবে',
        ORGANIZE_MENU_APPS: 'মেনুর অ্যাপ সাজান',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google সার্চের সাফিক্স সরান',
        VOICE_SEARCH_NEW_TAB: 'নতুন ট্যাবে ভয়েস সার্চ',
        LENS_RESULTS_NEW_TAB: 'নতুন ট্যাবে Lens ফলাফল'
      },
      cs: {
        ALL_LINKS_IN_NEW_TAB: 'Všechny odkazy na nové kartě',
        ORGANIZE_MENU_APPS: 'Uspořádat aplikace v nabídce',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Odebrat příponu vyhledávání Google',
        VOICE_SEARCH_NEW_TAB: 'Hlasové vyhledávání na nové kartě',
        LENS_RESULTS_NEW_TAB: 'Výsledky Lens na nové kartě'
      },
      da: {
        ALL_LINKS_IN_NEW_TAB: 'Alle links i nyt faneblad',
        ORGANIZE_MENU_APPS: 'Organiser menuapps',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Fjern Google-søgesuffiks',
        VOICE_SEARCH_NEW_TAB: 'Stemmesøgning i nyt faneblad',
        LENS_RESULTS_NEW_TAB: 'Lens-resultater i nyt faneblad'
      },
      de: {
        ALL_LINKS_IN_NEW_TAB: 'Alle Links in neuem Tab',
        ORGANIZE_MENU_APPS: 'Menü-Apps organisieren',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google-Suchsuffix entfernen',
        VOICE_SEARCH_NEW_TAB: 'Sprachsuche in neuem Tab',
        LENS_RESULTS_NEW_TAB: 'Lens-Ergebnisse in neuem Tab'
      },
      el: {
        ALL_LINKS_IN_NEW_TAB: 'Όλοι οι σύνδεσμοι σε νέα καρτέλα',
        ORGANIZE_MENU_APPS: 'Οργάνωση εφαρμογών μενού',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Αφαίρεση επιθέματος αναζήτησης Google',
        VOICE_SEARCH_NEW_TAB: 'Φωνητική αναζήτηση σε νέα καρτέλα',
        LENS_RESULTS_NEW_TAB: 'Αποτελέσματα Lens σε νέα καρτέλα'
      },
      en: {
        ALL_LINKS_IN_NEW_TAB: 'All links in new tab',
        ORGANIZE_MENU_APPS: 'Organize menu apps',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Remove Google search suffix',
        VOICE_SEARCH_NEW_TAB: 'Voice search in new tab',
        LENS_RESULTS_NEW_TAB: 'Lens results in new tab'
      },
      es: {
        ALL_LINKS_IN_NEW_TAB: 'Todos los enlaces en una pestaña nueva',
        ORGANIZE_MENU_APPS: 'Organizar aplicaciones del menú',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Quitar el sufijo de la búsqueda de Google',
        VOICE_SEARCH_NEW_TAB: 'Búsqueda por voz en una pestaña nueva',
        LENS_RESULTS_NEW_TAB: 'Resultados de Lens en una pestaña nueva'
      },
      'es-MX': {
        // Inherits from es
      },
      fi: {
        ALL_LINKS_IN_NEW_TAB: 'Kaikki linkit uudelle välilehdelle',
        ORGANIZE_MENU_APPS: 'Järjestä valikon sovellukset',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Poista Google-haun pääte',
        VOICE_SEARCH_NEW_TAB: 'Puhehaku uudella välilehdellä',
        LENS_RESULTS_NEW_TAB: 'Lens-tulokset uudella välilehdellä'
      },
      fr: {
        ALL_LINKS_IN_NEW_TAB: 'Tous les liens dans un nouvel onglet',
        ORGANIZE_MENU_APPS: 'Organiser les applications du menu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Supprimer le suffixe de recherche Google',
        VOICE_SEARCH_NEW_TAB: 'Recherche vocale dans un nouvel onglet',
        LENS_RESULTS_NEW_TAB: 'Résultats Lens dans un nouvel onglet'
      },
      'fr-CA': {
        // Inherits from fr
      },
      he: {
        ALL_LINKS_IN_NEW_TAB: 'כל הקישורים בכרטיסייה חדשה',
        ORGANIZE_MENU_APPS: 'ארגון אפליקציות התפריט',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'הסרת סיומת החיפוש של Google',
        VOICE_SEARCH_NEW_TAB: 'חיפוש קולי בכרטיסייה חדשה',
        LENS_RESULTS_NEW_TAB: 'תוצאות Lens בכרטיסייה חדשה'
      },
      hi: {
        ALL_LINKS_IN_NEW_TAB: 'सभी लिंक नए टैब में',
        ORGANIZE_MENU_APPS: 'मेन्यू ऐप व्यवस्थित करें',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google खोज प्रत्यय हटाएं',
        VOICE_SEARCH_NEW_TAB: 'नए टैब में वॉइस सर्च',
        LENS_RESULTS_NEW_TAB: 'नए टैब में Lens परिणाम'
      },
      hu: {
        ALL_LINKS_IN_NEW_TAB: 'Minden hivatkozás új lapon',
        ORGANIZE_MENU_APPS: 'Menüalkalmazások rendezése',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google-keresés utótagjának eltávolítása',
        VOICE_SEARCH_NEW_TAB: 'Hangalapú keresés új lapon',
        LENS_RESULTS_NEW_TAB: 'Lens-találatok új lapon'
      },
      it: {
        ALL_LINKS_IN_NEW_TAB: 'Tutti i link in una nuova scheda',
        ORGANIZE_MENU_APPS: 'Organizza le app del menu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Rimuovi il suffisso della ricerca Google',
        VOICE_SEARCH_NEW_TAB: 'Ricerca vocale in una nuova scheda',
        LENS_RESULTS_NEW_TAB: 'Risultati di Lens in una nuova scheda'
      },
      ja: {
        ALL_LINKS_IN_NEW_TAB: 'すべてのリンクを新しいタブで開く',
        ORGANIZE_MENU_APPS: 'メニューのアプリを整理',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google 検索のサフィックスを削除',
        VOICE_SEARCH_NEW_TAB: '音声検索を新しいタブで開く',
        LENS_RESULTS_NEW_TAB: 'Lens の結果を新しいタブで開く'
      },
      ko: {
        ALL_LINKS_IN_NEW_TAB: '모든 링크를 새 탭에서 열기',
        ORGANIZE_MENU_APPS: '메뉴 앱 정리',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google 검색 접미사 제거',
        VOICE_SEARCH_NEW_TAB: '음성 검색을 새 탭에서 열기',
        LENS_RESULTS_NEW_TAB: 'Lens 결과를 새 탭에서 열기'
      },
      nl: {
        ALL_LINKS_IN_NEW_TAB: 'Alle links in nieuw tabblad',
        ORGANIZE_MENU_APPS: 'Menu-apps ordenen',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google-zoeksuffix verwijderen',
        VOICE_SEARCH_NEW_TAB: 'Spraakzoekopdracht in nieuw tabblad',
        LENS_RESULTS_NEW_TAB: 'Lens-resultaten in nieuw tabblad'
      },
      no: {
        ALL_LINKS_IN_NEW_TAB: 'Alle lenker i ny fane',
        ORGANIZE_MENU_APPS: 'Organiser menyapper',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Fjern Google-søkesuffiks',
        VOICE_SEARCH_NEW_TAB: 'Talesøk i ny fane',
        LENS_RESULTS_NEW_TAB: 'Lens-resultater i ny fane'
      },
      pl: {
        ALL_LINKS_IN_NEW_TAB: 'Wszystkie linki w nowej karcie',
        ORGANIZE_MENU_APPS: 'Uporządkuj aplikacje w menu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Usuń sufiks wyszukiwania Google',
        VOICE_SEARCH_NEW_TAB: 'Wyszukiwanie głosowe w nowej karcie',
        LENS_RESULTS_NEW_TAB: 'Wyniki Lens w nowej karcie'
      },
      pt: {
        ALL_LINKS_IN_NEW_TAB: 'Todos os links em uma nova guia',
        ORGANIZE_MENU_APPS: 'Organizar apps do menu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Remover sufixo da pesquisa do Google',
        VOICE_SEARCH_NEW_TAB: 'Pesquisa por voz em uma nova guia',
        LENS_RESULTS_NEW_TAB: 'Resultados do Lens em uma nova guia'
      },
      'pt-PT': {
        ALL_LINKS_IN_NEW_TAB: 'Todas as ligações num novo separador',
        ORGANIZE_MENU_APPS: 'Organizar aplicações do menu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Remover sufixo da pesquisa Google',
        VOICE_SEARCH_NEW_TAB: 'Pesquisa por voz num novo separador',
        LENS_RESULTS_NEW_TAB: 'Resultados do Lens num novo separador'
      },
      ro: {
        ALL_LINKS_IN_NEW_TAB: 'Toate linkurile în filă nouă',
        ORGANIZE_MENU_APPS: 'Organizează aplicațiile din meniu',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Elimină sufixul căutării Google',
        VOICE_SEARCH_NEW_TAB: 'Căutare vocală în filă nouă',
        LENS_RESULTS_NEW_TAB: 'Rezultate Lens în filă nouă'
      },
      ru: {
        ALL_LINKS_IN_NEW_TAB: 'Все ссылки в новой вкладке',
        ORGANIZE_MENU_APPS: 'Упорядочить приложения в меню',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Удалить суффикс поиска Google',
        VOICE_SEARCH_NEW_TAB: 'Голосовой поиск в новой вкладке',
        LENS_RESULTS_NEW_TAB: 'Результаты Lens в новой вкладке'
      },
      sk: {
        ALL_LINKS_IN_NEW_TAB: 'Všetky odkazy na novej karte',
        ORGANIZE_MENU_APPS: 'Usporiadať aplikácie v ponuke',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Odstrániť príponu vyhľadávania Google',
        VOICE_SEARCH_NEW_TAB: 'Hlasové vyhľadávanie na novej karte',
        LENS_RESULTS_NEW_TAB: 'Výsledky Lens na novej karte'
      },
      sv: {
        ALL_LINKS_IN_NEW_TAB: 'Alla länkar i ny flik',
        ORGANIZE_MENU_APPS: 'Organisera menyappar',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Ta bort Google-söksuffix',
        VOICE_SEARCH_NEW_TAB: 'Röstsökning i ny flik',
        LENS_RESULTS_NEW_TAB: 'Lens-resultat i ny flik'
      },
      tr: {
        ALL_LINKS_IN_NEW_TAB: 'Tüm bağlantılar yeni sekmede',
        ORGANIZE_MENU_APPS: 'Menü uygulamalarını düzenle',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Google arama son ekini kaldır',
        VOICE_SEARCH_NEW_TAB: 'Yeni sekmede sesli arama',
        LENS_RESULTS_NEW_TAB: 'Yeni sekmede Lens sonuçları'
      },
      uk: {
        ALL_LINKS_IN_NEW_TAB: 'Усі посилання в новій вкладці',
        ORGANIZE_MENU_APPS: 'Упорядкувати програми в меню',
        REMOVE_GOOGLE_SEARCH_SUFFIX: 'Видалити суфікс пошуку Google',
        VOICE_SEARCH_NEW_TAB: 'Голосовий пошук у новій вкладці',
        LENS_RESULTS_NEW_TAB: 'Результати Lens у новій вкладці'
      },
      zh: {
        ALL_LINKS_IN_NEW_TAB: '所有链接在新标签页中打开',
        ORGANIZE_MENU_APPS: '整理菜单应用',
        REMOVE_GOOGLE_SEARCH_SUFFIX: '移除 Google 搜索后缀',
        VOICE_SEARCH_NEW_TAB: '语音搜索在新标签页中打开',
        LENS_RESULTS_NEW_TAB: 'Lens 结果在新标签页中打开'
      },
      'zh-TW': {
        ALL_LINKS_IN_NEW_TAB: '所有連結在新分頁中開啟',
        ORGANIZE_MENU_APPS: '整理選單應用程式',
        REMOVE_GOOGLE_SEARCH_SUFFIX: '移除 Google 搜尋後綴',
        VOICE_SEARCH_NEW_TAB: '語音搜尋在新分頁中開啟',
        LENS_RESULTS_NEW_TAB: 'Lens 結果在新分頁中開啟'
      }
    };
  }

})();
