/* LOKRO Blog — data layer with i18n support.
   Each post can define `translations` { lang: { title, excerpt, content, ... } }.
   Falls back to the default language (de) when a translation is missing. */

const DATA_URL = new URL('../data/blogs.json', import.meta.url);
const DEFAULT_LANG = 'de';
const SUPPORTED_LANGS = ['de', 'en', 'fr', 'it', 'es', 'tr', 'la'];
const DRAFT_KEY = 'lokro-blog-drafts-v1';

export { DEFAULT_LANG, SUPPORTED_LANGS };

export function detectLang() {
  // Explicit ?lang= override first, then stored preference (synced with lokro.dev),
  // then browser language, else default.
  try {
    const m = window.location.search.match(/[?&]lang=(de|en|fr|it|es|tr|la)(&|$|#)/);
    if (m) return m[1];
  } catch (e) {}
  try {
    const stored = localStorage.getItem('lokro-language');
    if (SUPPORTED_LANGS.includes(stored)) return stored;
  } catch (e) {}
  const nav = (navigator.language || navigator.userLanguage || DEFAULT_LANG).toLowerCase();
  const short = nav.split('-')[0];
  return SUPPORTED_LANGS.includes(short) ? short : DEFAULT_LANG;
}

export function setLang(lang) {
  try { localStorage.setItem('lokro-language', lang); } catch (e) {}
}

export function langPath(path, lang) {
  // Same page, swap/add ?lang= param. Keeps the blog working on any host.
  const url = new URL(path, window.location.origin);
  url.searchParams.set('lang', lang);
  return url.pathname + url.search + url.hash;
}

export async function getBlogs() {
  const local = localStorage.getItem(DRAFT_KEY);
  if (local) {
    try { return JSON.parse(local); } catch {}
  }
  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error('Blogdaten konnten nicht geladen werden.');
  return response.json();
}
export function saveLocal(blogs) { localStorage.setItem(DRAFT_KEY, JSON.stringify(blogs)); }
export function clearLocal() { localStorage.removeItem(DRAFT_KEY); }

export function byNewest(blogs) {
  return [...blogs].sort((a, b) => new Date(b.date) - new Date(a.date));
}
export function dateDe(date) {
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'long', year: 'numeric' })
    .format(new Date(`${date}T12:00:00`));
}
export function dateEn(date) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(`${date}T12:00:00`));
}
export function formatDate(date, lang) {
  if (lang === 'en') return dateEn(date);
  return dateDe(date);
}
export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
export function readingTime(markdown = '') {
  return Math.max(1, Math.ceil(markdown.replace(/[#*_`\[\]()!-]/g, '').trim().split(/\s+/).filter(Boolean).length / 220));
}

/* Resolve the post fields for a given language. */
export function resolvePost(post, lang = DEFAULT_LANG) {
  const t = (post.translations && post.translations[lang]) || {};
  return {
    ...post,
    title: t.title || post.title,
    excerpt: t.excerpt || post.excerpt,
    content: t.content || post.content,
    socialTitle: t.socialTitle || post.socialTitle,
    socialDescription: t.socialDescription || post.socialDescription,
    lang,
    _baseLang: post.lang || DEFAULT_LANG,
  };
}

/* Returns posts filtered to those that have (at least) a default translation,
   with each post resolved to the requested language. */
export function resolveBlogs(blogs, lang = DEFAULT_LANG) {
  return blogs.map(p => resolvePost(p, lang));
}

/* Field list used by the admin editor. */
export const FIELDS = [
  'id', 'slug', 'date', 'author', 'category', 'tags',
  'excerpt', 'image', 'seoDescription', 'socialImage', 'socialTitle', 'socialDescription',
  'important', 'content',
];
