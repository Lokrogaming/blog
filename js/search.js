/* LOKRO Blog — post filtering with i18n-aware search. */
import { formatDate } from './blogs.js';

export function filterPosts(posts, { query = '', category = '', tag = '', lang = 'de' } = {}) {
  const needle = query.trim().toLowerCase();
  return posts.filter(p => {
    const matchCategory = !category || p.category === category;
    const matchTag = !tag || (p.tags || []).includes(tag);
    const haystack = [
      p.title || '',
      p.excerpt || '',
      p.content || '',
      p.category || '',
      ...(p.tags || []),
      formatDate(p.date, lang),
    ].join(' ').toLowerCase();
    const matchQuery = !needle || haystack.includes(needle);
    return matchCategory && matchTag && matchQuery;
  });
}
