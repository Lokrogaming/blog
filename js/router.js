/* LOKRO Blog — router & rendering with i18n. */
import { getBlogs, byNewest, formatDate, slugify, readingTime, resolvePost, SUPPORTED_LANGS, DEFAULT_LANG, langPath, setLang, detectLang } from './blogs.js';
import { card, langLabel } from './ui.js';
import { filterPosts } from './search.js';
import { markdown } from './markdown.js';

const $ = s => document.querySelector(s);

const escapeHtml = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

function detectLangFromPath() {
  const m = window.location.pathname.match(/^\/(de|en|fr|it|es|tr|la)(\/|$)/);
  return m ? m[1] : DEFAULT_LANG;
}

const lang = detectLang();

// Persist an explicit ?lang= choice so it matches the main site's localStorage key.
try {
  const m = window.location.search.match(/[?&]lang=(de|en|fr|it|es|tr|la)(&|$|#)/);
  if (m) setLang(m[1]);
} catch (e) {}

document.querySelectorAll('#year').forEach(e => e.textContent = new Date().getFullYear());

let blogs = [];
try {
  blogs = byNewest(await getBlogs());
} catch (e) {
  const target = $('#posts') || $('#article');
  if (target) target.innerHTML = `<p class="empty">${escapeHtml(e.message)}</p>`;
}
blogs = blogs.map(p => resolvePost(p, lang));

const isArticle = location.pathname.endsWith('blog.html');
if (isArticle) renderArticle(blogs); else renderList(blogs);

/* ---------- shared ---------- */
function setSocialMeta(post) {
  const description = post.socialDescription || post.seoDescription || post.excerpt || '';
  const data = {
    'description': description,
    'og:title': post.socialTitle || post.title,
    'og:description': description,
    'og:image': post.socialImage || post.image || '',
    'twitter:title': post.socialTitle || post.title,
    'twitter:description': description,
    'twitter:image': post.socialImage || post.image || '',
  };
  Object.entries(data).forEach(([name, value]) => {
    const meta = document.querySelector(`meta[property="${name}"],meta[name="${name}"]`);
    if (meta) meta.content = value;
  });
}

function buildLangSwitcher(currentLang) {
  const items = SUPPORTED_LANGS.map(l => {
    const active = l === currentLang;
    return `<a href="${langPath(location.pathname, l)}" class="lang-btn ${active ? 'active' : ''}" aria-current="${active ? 'page' : 'false'}" tabindex="${active ? '0' : '-1'}" data-lang="${l}">${langLabel(l)} <span style="opacity:.6">${l.toUpperCase()}</span></a>`;
  }).join('');
  return `<div class="lang-switcher" aria-label="Sprache">${items}</div>`;
}

/* ---------- list page ---------- */
function renderList(blogs) {
  const posts = $('#posts');
  const search = $('#search');
  const category = $('#categoryFilter');
  const tagBox = $('#tagFilters');
  if (!posts) return;

  const cats = [...new Set(blogs.map(b => b.category).filter(Boolean))];
  if (category) category.insertAdjacentHTML('beforeend', cats.map(c => `<option>${escapeHtml(c)}</option>`).join(''));
  const tags = [...new Set(blogs.flatMap(b => b.tags || []))];
  if (tagBox) tagBox.innerHTML = tags.map(t => `<button class="tag tag-filter" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('');

  const controls = $('#controls');
  if (controls && !$('#langSwitcher')) {
    controls.insertAdjacentHTML('afterbegin', `<div id="langSwitcher" style="flex-shrink:0">${buildLangSwitcher(lang)}</div>`);
    document.body.addEventListener('click', e => {
      const a = e.target.closest('#langSwitcher a[data-lang]');
      if (a) { setLang(a.dataset.lang); }
    });
  }

  let active = '';
  const render = () => {
    const result = filterPosts(blogs, { query: search ? search.value : '', category: category ? category.value : '', tag: active, lang });
    posts.innerHTML = result.length ? result.map(card).join('') : '<p class="empty">Keine passenden Beiträge gefunden.</p>';
    const count = $('#postCount');
    if (count) count.textContent = `${result.length} Beitrag${result.length === 1 ? '' : 'e'}`;
  };
  if (search) search.addEventListener('input', render);
  if (category) category.addEventListener('change', render);
  if (tagBox) {
    tagBox.addEventListener('click', e => {
      if (!e.target.dataset.tag) return;
      active = active === e.target.dataset.tag ? '' : e.target.dataset.tag;
      tagBox.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tag === active));
      render();
    });
  }
  render();
}

/* ---------- article page ---------- */
function renderArticle(blogs) {
  const params = new URLSearchParams(location.search);
  const key = params.get('post') || params.get('id') || params.get('slug');
  const post = blogs.find(p => p.id === key || p.slug === key);
  const article = $('#article');
  if (!article) return;
  if (!post) {
    article.innerHTML = '<p class="empty">Dieser Beitrag wurde nicht gefunden.</p>';
    return;
  }

  document.title = `${post.title} · Lokro`;
  setSocialMeta(post);

  const toc = $('#toc');
  const contentHtml = markdown(post.content, { lang: post.lang || lang });

  article.innerHTML = `
    <p class="eyebrow">${escapeHtml(post.category || 'BLOG')}${post.important ? ' · WICHTIG' : ''}</p>
    <h1>${escapeHtml(post.title)}</h1>
    <div class="article-meta">
      <span>${formatDate(post.date, post.lang || lang)}</span>
      <span>·</span>
      <span>${escapeHtml(post.author || 'Lokro')}</span>
      <span>·</span>
      <span>${readingTime(post.content)} Min. Lesezeit</span>
    </div>
    ${post.image ? `<img class="article-hero" src="${escapeHtml(post.image)}" alt="">` : ''}
    <div class="article-content">${contentHtml}</div>
    <div class="article-tags">${(post.tags || []).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
  `;

  const headings = [...article.querySelectorAll('h2, h3')];
  if (headings.length && toc) {
    toc.hidden = false;
    toc.querySelector('nav').innerHTML = headings.map(h => {
      if (!h.id) h.id = h.textContent.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-');
      return `<a href="#${h.id}">${escapeHtml(h.textContent)}</a>`;
    }).join('');
  }

  const related = blogs.filter(x => x.slug !== post.slug && (
    (x.category && x.category === post.category) || x.tags?.some(t => post.tags?.includes(t))
  )).slice(0, 3);
  const relatedBox = $('#related');
  if (relatedBox) {
    relatedBox.innerHTML = (related.length ? related : blogs.filter(x => x.slug !== post.slug).slice(0, 3)).map(card).join('');
  }
}
