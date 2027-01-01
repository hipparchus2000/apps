/* LenaOS i18n loader — shared language packs, English embedded fallback.
 *
 * One pack per language, loaded on demand from packs/<lang>.js next to this
 * file (script tag, not fetch, so it also works from file://). English is
 * the source text already in the page: no pack is fetched for it, and if a
 * pack fails to load the page stays in English with a labelled console
 * warning instead of breaking.
 *
 * Page contract (written by i18n/migrate.py):
 *   <script>window.LenaosI18nEn=[...English strings this app uses...];</script>
 *   <script src="<relative>/i18n/loader.js" onerror="...console warning..."></script>
 * Optional: data-base="<url of i18n dir>" on the loader script tag when the
 * loader is served from somewhere its own URL does not reveal.
 * Mark user content that must never be translated with data-i18n-skip.
 *
 * 30 languages: en plus 29 packs. Strings a pack does not cover fall back
 * to the embedded English exactly as written — there is deliberately no
 * phrase-substitution fallback (it garbled untranslated sentences).
 * Translation is exact-match, numeric-template ({n}) or string-template
 * ({s}/{t}/{u} captures, themselves translated only on an exact/template
 * hit, so user content is never mangled).
 *
 * Adding a language: generate packs/<lang>.js, add the code to LANGS and a
 * label to FLAGS below. RTL languages (ar, he, ur) get dir="rtl"
 * automatically via the RTL set.
 */
(function () {
  'use strict';
  if (window.lenaosI18n) return; // one loader per page

  var LANGS = ['en', 'es', 'de', 'fr', 'pt', 'it', 'nl', 'pl', 'ru', 'zh', 'ja',
    'ar', 'bn', 'cs', 'da', 'el', 'fi', 'he', 'hi', 'hu', 'id', 'ko', 'no',
    'ro', 'sv', 'th', 'tr', 'uk', 'ur', 'vi'];
  var FLAGS = {
    en: '🇬🇧 English', es: '🇪🇸 Español', de: '🇩🇪 Deutsch', fr: '🇫🇷 Français',
    pt: '🇵🇹 Português', it: '🇮🇹 Italiano', nl: '🇳🇱 Nederlands', pl: '🇵🇱 Polski',
    ru: '🇷🇺 Русский', zh: '🇨🇳 中文', ja: '🇯🇵 日本語',
    ar: '🇸🇦 العربية', bn: '🇧🇩 বাংলা', cs: '🇨🇿 Čeština', da: '🇩🇰 Dansk',
    el: '🇬🇷 Ελληνικά', fi: '🇫🇮 Suomi', he: '🇮🇱 עברית', hi: '🇮🇳 हिन्दी',
    hu: '🇭🇺 Magyar', id: '🇮🇩 Bahasa Indonesia', ko: '🇰🇷 한국어',
    no: '🇳🇴 Norsk', ro: '🇷🇴 Română', sv: '🇸🇪 Svenska', th: '🇹🇭 ไทย',
    tr: '🇹🇷 Türkçe', uk: '🇺🇦 Українська', ur: '🇵🇰 اردو',
    vi: '🇻🇳 Tiếng Việt'
  };
  var RTL = { ar: 1, he: 1, fa: 1, ur: 1 };
  var STORE_KEY = 'lenaos-lang'; // same key the embedded engine used
  var PACK_TIMEOUT_MS = 4000;

  var script = document.currentScript;
  var base = (script && script.getAttribute('data-base')) ||
    (script && script.src ? script.src.replace(/[^/]*$/, '') : 'i18n/');
  if (base.slice(-1) !== '/') base += '/';

  function norm(v) {
    if (!v) return null;
    var c = String(v).toLowerCase().replace('_', '-').split('-')[0];
    return LANGS.indexOf(c) >= 0 ? c : null;
  }
  function stored() {
    try { return norm(localStorage.getItem(STORE_KEY)); } catch (e) { return null; }
  }
  function desktop() {
    try {
      if (window.lenaos && window.lenaos.language) {
        var a = norm(window.lenaos.language); if (a) return a;
      }
      if (window.__lenaosLanguage) {
        var b = norm(window.__lenaosLanguage); if (b) return b;
      }
    } catch (e) { /* fall through to navigator */ }
    var list = (navigator.languages && navigator.languages.length)
      ? navigator.languages : [navigator.language];
    for (var i = 0; i < list.length; i++) {
      var c = norm(list[i]); if (c) return c;
    }
    return 'en';
  }

  var override = stored();
  var urlLang = null;
  try { urlLang = norm(new URLSearchParams(location.search).get('lang')); } catch (e) { /* no URL */ }
  // ?lang= wins over the stored preference for this view (shareable links),
  // but does not overwrite it; only picking from the dock persists.
  var lang = urlLang || override || desktop();
  var pack = null;          // {strings:{en:xx}} for `lang`
  var packLang = 'en';      // language `pack` actually provides ('en' = identity)
  var cache = {};           // lang -> pack, loaded this page view
  var waiters = {};         // lang -> [resolve]
  var requestToken = 0;
  var CACHE = {};

  window.__lenaosPacks = window.__lenaosPacks || {};
  window.__lenaosPack = function (code) {
    var data = window.__lenaosPacks[code];
    if (data) cache[code] = data;
    (waiters[code] || []).forEach(function (fn) { fn(data || null); });
    delete waiters[code];
  };

  function loadPack(code) {
    if (code === 'en') return Promise.resolve(null);
    if (cache[code]) return Promise.resolve(cache[code]);
    if (window.__lenaosPacks[code]) {
      cache[code] = window.__lenaosPacks[code];
      return Promise.resolve(cache[code]);
    }
    return new Promise(function (resolve) {
      var done = false;
      function finish(data) { if (!done) { done = true; resolve(data); } }
      (waiters[code] = waiters[code] || []).push(finish);
      var el = document.createElement('script');
      el.src = base + 'packs/' + code + '.js';
      el.async = true;
      el.onerror = function () {
        console.warn('[lenaos-i18n] language pack "' + code + '" failed to load from ' +
          el.src + '; falling back to English. Pick the language again to retry.');
        finish(null);
      };
      setTimeout(function () {
        if (!done) {
          console.warn('[lenaos-i18n] language pack "' + code + '" timed out from ' +
            el.src + '; falling back to English.');
          finish(null);
        }
      }, PACK_TIMEOUT_MS);
      (document.head || document.documentElement).appendChild(el);
    });
  }

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // String templates: keys carrying {s}/{t}/{u} (or another named) capture
  // alongside any {n} numeric captures, e.g. 'Saved "{s}" on {n}.'
  // Precompiled per pack, longest key first so specific templates win.
  var templates = [];
  function buildTemplates() {
    templates = [];
    if (!pack || !pack.strings) return;
    Object.keys(pack.strings).forEach(function (key) {
      if (!/\{(s|t|u|name|page|pages|arg|date|ext|print)\}/.test(key)) return;
      var names = [];
      var pat = esc(key).replace(/\\\{(n|s|t|u|name|page|pages|arg|date|ext|print)\\\}/g,
        function (m, name) {
          names.push(name);
          return name === 'n' ? '(-?\\d+(?:[.,]\\d+)?)' : '(.+?)';
        });
      templates.push({ key: key, names: names, re: new RegExp('^' + pat + '$') });
    });
    templates.sort(function (a, b) { return b.key.length - a.key.length; });
  }

  function translate(orig, exactOnly, depth) {
    if (typeof orig !== 'string' || packLang === 'en' || !pack || !/[A-Za-z]/.test(orig)) {
      return orig;
    }
    depth = depth || 0;
    var ck = packLang + '\u0000' + (exactOnly ? '1' : '0') + orig;
    if (CACHE[ck] !== undefined) return CACHE[ck];
    var lead = (orig.match(/^\s*/) || [''])[0];
    var trail = (orig.match(/\s*$/) || [''])[0];
    var core = orig.trim().replace(/\s+/g, ' ');
    var out = null;
    if (pack.strings[core]) out = lead + pack.strings[core] + trail;
    if (out === null) {
      // numeric template: "Score: 12" / "3 lives left" via {n} keys
      var nums = [];
      var tmpl = core.replace(/-?\d+(?:[.,]\d+)?/g, function (n) {
        nums.push(n); return '{n}';
      });
      if (nums.length && pack.strings[tmpl]) {
        var k = 0;
        out = lead + pack.strings[tmpl].replace(/\{n\}/g, function () {
          return nums[k++];
        }) + trail;
      }
    }
    if (out === null && !exactOnly && depth < 2) {
      for (var i = 0; i < templates.length && out === null; i++) {
        var tp = templates[i];
        var mm = core.match(tp.re);
        if (!mm) continue;
        var queues = {};
        tp.names.forEach(function (name, ci) {
          (queues[name] = queues[name] || []).push(mm[ci + 1]);
        });
        out = lead + pack.strings[tp.key].replace(
          /\{(n|s|t|u|name|page|pages|arg|date|ext|print)\}/g,
          function (m, name) {
            var v = queues[name] && queues[name].length ? queues[name].shift() : m;
            // Captured text is translated only on an exact/template hit;
            // filenames and user content pass through untouched.
            return name === 'n' ? v : translate(v, false, depth + 1);
          }) + trail;
      }
    }
    if (out === null) out = orig; // English fallback, never phrase garble
    CACHE[ck] = out;
    return out;
  }

  // Canvas text: translate at draw time (games redraw continuously;
  // the lenaos-languagechange event lets static canvases redraw).
  try {
    var proto = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (proto && !proto.__lenaosI18n) {
      proto.__lenaosI18n = true;
      ['fillText', 'strokeText', 'measureText'].forEach(function (name) {
        var origFn = proto[name];
        proto[name] = function (text) {
          var args = [].slice.call(arguments);
          args[0] = translate(String(text));
          return origFn.apply(this, args);
        };
      });
    }
  } catch (e) { /* no canvas: DOM translation still applies */ }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1 };
  var applying = false, sel = null, titleOrig = null;

  function trText(node) {
    var cur = node.nodeValue;
    if (node._lenaosApplied === undefined || cur !== node._lenaosApplied) {
      node._lenaosOrig = cur;
    }
    // Inside <pre> only exact/numeric matches translate (help text yes,
    // code examples no string-template rewriting).
    var inPre = node.parentElement && node.parentElement.closest &&
      node.parentElement.closest('pre');
    var next = translate(node._lenaosOrig, !!inPre);
    node._lenaosApplied = next;
    if (next !== cur) node.nodeValue = next;
  }
  function trAttrs(el) {
    ['title', 'placeholder', 'aria-label', 'alt'].forEach(function (a) {
      if (!el.getAttribute) return;
      var cur = el.getAttribute(a);
      if (cur === null) return;
      el._lenaosAttrs = el._lenaosAttrs || {};
      var rec = el._lenaosAttrs[a];
      if (!rec || cur !== rec.applied) rec = el._lenaosAttrs[a] = { orig: cur, applied: cur };
      var next = translate(rec.orig);
      if (next !== cur) el.setAttribute(a, next);
      rec.applied = next;
    });
  }
  function tr(node) {
    if (!node) return;
    if (node.nodeType === 3) { trText(node); return; }
    if (node.nodeType !== 1) return;
    if ((node.id === 'lenaosLang' || node.id === 'lenaosLangDock') || node.isContentEditable) return;
    if (SKIP[node.tagName]) return;
    if (node.tagName === 'TEXTAREA') { trAttrs(node); return; }
    // Skip user-content subtrees, including nodes added inside one later.
    if (node.closest && node.closest('[data-i18n-skip]')) return;
    trAttrs(node);
    for (var i = 0; i < node.childNodes.length; i++) tr(node.childNodes[i]);
  }

  function apply() {
    applying = true;
    document.documentElement.lang = packLang;
    document.documentElement.dir = RTL[packLang] ? 'rtl' : 'ltr';
    if (titleOrig === null) titleOrig = document.title;
    document.title = translate(titleOrig);
    if (document.body) tr(document.body);
    var langLabel = (pack && pack.strings && pack.strings.Language) || 'Language';
    if (dockBtn) { dockBtn.setAttribute('aria-label', langLabel); dockBtn.title = langLabel; }
    if (dockRibbon) {
      dockRibbon.setAttribute('aria-label', langLabel);
      var autoChip = dockRibbon.querySelector('.lenaos-lang-chip[data-lang=""]');
      if (autoChip) autoChip.textContent =
        (pack && pack.strings && pack.strings.Auto) || 'Auto';
    }
    applying = false;
    try {
      window.dispatchEvent(new CustomEvent('lenaos-languagechange', {
        detail: { language: packLang, requested: lang, fallback: packLang !== lang }
      }));
    } catch (e) { /* very old browser: translation already applied */ }
  }

  var readyResolve;
  var ready = new Promise(function (r) { readyResolve = r; });

  function setLang(next, manual) {
    lang = norm(next) || 'en';
    if (manual) {
      override = lang;
      try { localStorage.setItem(STORE_KEY, lang); } catch (e) { /* private mode */ }
    }
    syncSelector();
    var token = ++requestToken;
    return loadPack(lang).then(function (data) {
      if (token !== requestToken) return; // superseded by a newer switch
      if (lang === 'en' || data) {
        pack = data; packLang = lang;
      } else {
        pack = null; packLang = 'en'; // labelled English fallback (see loadPack)
      }
      CACHE = {};
      buildTemplates();
      apply();
      readyResolve(packLang);
    });
  }

  // Blue-globe dock: markup, CSS and behaviour copied from the live
  // embedded engine so migrated apps look and behave identically.
  var dockBtn = null, dockRibbon = null;
  function syncSelector() {
    if (!sel) return;
    var v = (override || urlLang) ? lang : '';
    sel.querySelectorAll('.lenaos-lang-chip').forEach(function (chip) {
      var on = chip.getAttribute('data-lang') === v;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function buildSelector() {
    if (sel || !document.body) return;
    if (!document.getElementById('lenaosLangStyle')) {
      var st = document.createElement('style');
      st.id = 'lenaosLangStyle';
      st.textContent = '.lenaos-lang-dock{position:fixed;top:0;left:0;right:0;z-index:99999;flex:0 0 auto;order:-999;grid-column:1/-1;width:100%;box-sizing:border-box;background:rgba(255,255,255,.96);border-bottom:1px solid rgba(0,0,0,.14);font-family:system-ui,-apple-system,sans-serif}.lenaos-lang-row{display:flex;justify-content:flex-end;align-items:center;min-height:38px;padding:2px 6px;box-sizing:border-box}.lenaos-lang{width:42px;height:34px;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #c2c8d0;border-radius:8px;background:#fff;color:#111;cursor:pointer}.lenaos-lang-ribbon{display:flex;flex-wrap:wrap;gap:6px;overflow:visible;white-space:normal;justify-content:flex-end;padding:6px;box-sizing:border-box;-webkit-overflow-scrolling:touch;scrollbar-width:thin}.lenaos-lang-ribbon[hidden]{display:none!important}.lenaos-lang-chip{flex:0 0 auto;padding:7px 12px;font-size:14px;line-height:1.2;border:1px solid #c2c8d0;border-radius:999px;background:#fff;color:#111;cursor:pointer}.lenaos-lang-chip.is-active{background:#111;color:#fff;border-color:#111}.lenaos-lang:focus-visible,.lenaos-lang-chip:focus-visible{outline:2px solid #0a64d8;outline-offset:2px}' +
        '.lenaos-ver{position:fixed;top:7px;left:8px;z-index:100000;pointer-events:none;font:600 11px/1.4 system-ui,-apple-system,sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:2px 7px;border-radius:999px;letter-spacing:.02em}';
      (document.head || document.documentElement).appendChild(st);
    }
    sel = document.createElement('div');
    sel.id = 'lenaosLangDock'; sel.className = 'lenaos-lang-dock';
    sel.dir = 'ltr'; // dock chrome stays put in RTL pages (stamp is top-left)
    var row = document.createElement('div'); row.className = 'lenaos-lang-row';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'lenaos-lang';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="#cfe8ff" stroke="#1a73e8" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="4.5" ry="10" fill="none" stroke="#1a73e8" stroke-width="1.3"/><path d="M2.6 8.5h18.8M2.6 15.5h18.8M12 2v20" fill="none" stroke="#1a73e8" stroke-width="1.3"/></svg>';
    btn.setAttribute('aria-label', 'Language'); btn.title = 'Language';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'lenaosLangRibbon');
    row.appendChild(btn);
    var ribbon = document.createElement('div');
    ribbon.id = 'lenaosLangRibbon'; ribbon.className = 'lenaos-lang-ribbon';
    ribbon.hidden = true;
    ribbon.setAttribute('role', 'group');
    ribbon.setAttribute('aria-label', 'Language');
    dockBtn = btn; dockRibbon = ribbon;
    function closeRibbon() {
      ribbon.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
    function chip(value, label) {
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'lenaos-lang-chip'; c.textContent = label;
      c.setAttribute('data-lang', value); c.setAttribute('aria-pressed', 'false');
      c.onclick = function () {
        if (value === '') {
          override = null; urlLang = null;
          try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
          setLang(desktop(), false);
        } else {
          setLang(value, true);
        }
        closeRibbon();
      };
      return c;
    }
    ribbon.appendChild(chip('', (pack && pack.strings && pack.strings.Auto) || 'Auto'));
    LANGS.forEach(function (k) { ribbon.appendChild(chip(k, FLAGS[k])); });
    btn.onclick = function () {
      var open = ribbon.hidden;
      ribbon.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        syncSelector();
        var active = ribbon.querySelector('.is-active');
        if (active) active.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    };
    sel.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { closeRibbon(); btn.focus(); }
    });
    document.addEventListener('click', function (ev) {
      if (!ribbon.hidden && sel && !sel.contains(ev.target)) closeRibbon();
    });
    sel.appendChild(row); sel.appendChild(ribbon);
    document.body.insertBefore(sel, document.body.firstChild);
    var pt = parseFloat(window.getComputedStyle(document.body).paddingTop) || 0;
    document.body.style.paddingTop = (pt + 39) + 'px';
    syncSelector();
  }

  window.addEventListener('languagechange', function () {
    if (!override && !urlLang) setLang(desktop(), false);
  });
  window.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (d && d.type === 'lenaos-language' && !override && !urlLang) {
      var c = norm(d.language);
      if (c) setLang(c, false);
    }
  });

  window.lenaosI18n = {
    get language() { return packLang; },
    get requestedLanguage() { return lang; },
    languages: LANGS.slice(),
    setLanguage: function (l) { return setLang(l, true); },
    translate: translate,
    ready: ready
  };

  function init() {
    buildSelector();
    setLang(lang, false);
    if (window.MutationObserver && document.body) {
      new MutationObserver(function (m) {
        if (applying) return;
        applying = true;
        m.forEach(function (x) {
          if (x.type === 'characterData') {
            if (!(x.target.parentElement &&
                  x.target.parentElement.closest('[data-i18n-skip]'))) trText(x.target);
          } else {
            x.addedNodes.forEach(tr);
          }
        });
        applying = false;
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
