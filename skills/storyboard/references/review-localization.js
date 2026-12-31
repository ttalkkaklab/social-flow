'use strict';

// Exact source text is the revision key. Changed copy falls back to the new source;
// translations never replace scenes.js or feed a production compiler.
(function (root) {
  const labels = {
    vi: 'Tiếng Việt', ko: '한국어', en: 'English', zh: '中文', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文',
    ja: '日本語', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', it: 'Italiano',
    ru: 'Русский', ar: 'العربية', hi: 'हिन्दी', id: 'Bahasa Indonesia', th: 'ไทย', tr: 'Türkçe',
    pl: 'Polski', nl: 'Nederlands', uk: 'Українська', he: 'עברית', sv: 'Svenska',
  };
  function label(code) {
    if (labels[code]) return labels[code];
    try {
      if (typeof Intl === 'object' && Intl.DisplayNames) {
        const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
        if (name) return name;
      }
    } catch { /* fall back to code */ }
    return code;
  }
  const TAG_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/i;
  const NON_LINGUISTIC_PRIMARY = new Set(['und', 'mul', 'zxx', 'mis']);
  const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);

  function canonicalLanguageTag(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || !TAG_RE.test(trimmed)) return null;
    try {
      const canonical = Intl.getCanonicalLocales(trimmed)[0];
      if (!canonical || !TAG_RE.test(canonical)) return null;
      const locale = new Intl.Locale(canonical);
      if (NON_LINGUISTIC_PRIMARY.has(locale.language.toLowerCase())) return null;
      locale.maximize();
      return canonical;
    } catch {
      return null;
    }
  }

  function languageInfo(raw) {
    const canonical = canonicalLanguageTag(raw);
    if (!canonical) return null;
    const max = new Intl.Locale(canonical).maximize();
    return {
      canonical,
      language: max.language,
      script: max.script,
      region: max.region || null,
      key: max.language + '-' + max.script,
      rtl: RTL_LANGUAGES.has(max.language),
    };
  }

  function sameLanguage(a, b) {
    const left = languageInfo(a);
    const right = languageInfo(b);
    return Boolean(left && right && left.key === right.key);
  }

  function resolveBundleLanguage(languages, requested) {
    const target = languageInfo(requested);
    if (!target || !Array.isArray(languages) || !languages.length) {
      return { code: null, match: 'none' };
    }
    if (languages.includes(requested)) return { code: requested, match: 'exact' };
    const canonicalMatch = languages.find(code => canonicalLanguageTag(code) === target.canonical);
    if (canonicalMatch) return { code: canonicalMatch, match: 'canonical' };
    const compatible = languages.filter(code => sameLanguage(code, target.canonical));
    if (compatible.length === 1) return { code: compatible[0], match: 'script' };
    if (compatible.length > 1) {
      const bare = compatible.find(code => {
        const canon = canonicalLanguageTag(code);
        return canon === target.language || canon === target.key;
      });
      if (bare) return { code: bare, match: 'script' };
      return { code: null, match: 'ambiguous', candidates: compatible };
    }
    return { code: null, match: 'none' };
  }

  function validate(bundle) {
    if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.languages) || !Array.isArray(bundle.entries) ||
        typeof bundle.sourceLanguage !== 'string' || !bundle.languages.includes(bundle.sourceLanguage) ||
        new Set(bundle.languages).size !== bundle.languages.length ||
        bundle.languages.some(code => typeof code !== 'string' || !canonicalLanguageTag(code)))
      throw new Error('Invalid review-localization.json language manifest');
    const canonicalLanguages = new Set(bundle.languages.map(canonicalLanguageTag));
    if (canonicalLanguages.size !== bundle.languages.length)
      throw new Error('Duplicate canonical language tags in review-localization.json manifest');
    const sources = new Set();
    for (const entry of bundle.entries) {
      if (!entry || typeof entry.source !== 'string' || !entry.source.trim() || sources.has(entry.source) ||
          !entry.translations || typeof entry.translations !== 'object' || Array.isArray(entry.translations) ||
          Object.entries(entry.translations).some(([code, value]) => !bundle.languages.includes(code) || typeof value !== 'string' || !value.trim()))
        throw new Error('Invalid or duplicate review translation entry');
      sources.add(entry.source);
    }
    return bundle;
  }
  function reader(bundle, requested) {
    const data = bundle ? validate(bundle) : { languages: [], entries: [], sourceLanguage: '' };
    const resolved = requested ? resolveBundleLanguage(data.languages, requested).code : null;
    const language = resolved || data.sourceLanguage;
    const entries = new Map(data.entries.map(entry => [entry.source, entry.translations]));
    return { language, languages: data.languages, labels, label,
      translated: data.entries.filter(entry => entry.translations[language]).length,
      total: data.entries.length,
      text(value) {
        const source = String(value == null ? '' : value);
        return entries.get(source)?.[language] || source;
      },
    };
  }
  const api = {
    validate,
    reader,
    labels,
    label,
    canonicalLanguageTag,
    languageInfo,
    sameLanguage,
    resolveBundleLanguage,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReviewLocalization = api;
})(typeof window === 'object' ? window : globalThis);
