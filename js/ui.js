/* LOKRO Blog — UI helpers (cards, post URL, language label). */
import { formatDate, slugify, readingTime } from './blogs.js';

export function postUrl(post) {
  return `blog.html?post=${encodeURIComponent(post.id || post.slug)}`;
}

export function langLabel(code) {
  const labels = {
    de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano',
    es: 'Español', tr: 'Türkçe', la: 'Latina',
  };
  return labels[code] || code;
}

export function tagsHtml(post) {
  return (post.tags || []).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('');
}
function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function card(post) {
  const image = post.image
    ? `<img class="post-image" src="${escapeHtml(post.image)}" alt="" loading="lazy">`
    : '';
  const important = post.important ? '<span class="tag important">Wichtig</span>' : '';
  const meta = `${important}<span>${escapeHtml(post.category || 'Blog')}</span><span>·</span><span>${formatDate(post.date, post.lang || 'de')}</span>`;
  return `<a class="post-card glass" href="${postUrl(post)}">${image}
    <div class="post-body">
      <div class="post-meta">${meta}</div>
      <h3>${escapeHtml(post.title)}</h3>
      <p class="excerpt">${escapeHtml(post.excerpt || '')}</p>
      <div class="post-footer">
        <div>${tagsHtml(post)}</div>
        <span class="muted">${readingTime(post.content || '')} Min.</span>
      </div>
    </div>
  </a>`;
}
