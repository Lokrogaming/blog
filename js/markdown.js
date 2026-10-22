/* LOKRO Blog — markdown renderer with tables, Wikipedia links, and i18n links. */

const escape = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const WIKI_BASES = {
  de: 'https://de.wikipedia.org/wiki/',
  en: 'https://en.wikipedia.org/wiki/',
  fr: 'https://fr.wikipedia.org/wiki/',
  it: 'https://it.wikipedia.org/wiki/',
  es: 'https://es.wikipedia.org/wiki/',
  tr: 'https://tr.wikipedia.org/wiki/',
  la: 'https://la.wikipedia.org/wiki/',
};

/* Inline: code, images, links (incl. [[Wiki]] style), bold, italic. */
const inline = (s, { lang = 'de', wikiBase = WIKI_BASES[lang] || WIKI_BASES.de } = {}) => {
  let out = escape(s)
    /* inline code */
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    /* images */
    .replace(/!\[([^\]]*)\]\((https?:\/\/[^ )]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    /* [[Wiki link]] -> Wikipedia */
    .replace(/\[\[([^\]]+)\]\]/g, (match, page) => {
      const target = page.includes('|') ? page.split('|')[1].trim() : page;
      const slug = page.includes('|') ? page.split('|')[0].trim() : page;
      const url = wikiBase + encodeURIComponent(slug.trim().replace(/ /g, '_'));
      return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="wiki-link">${escape(target)}</a>`;
    })
    /* normal links */
    .replace(/\[([^\]]+)\]\((https?:\/\/[^ )]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
};

export function markdown(md = '', { lang = 'de', wikiBase } = {}) {
  let code = false, list = false, inTable = false;
  const out = [];
  const lines = md.replace(/\r/g, '').split('\n');

  for (const raw of lines) {
    const line = raw.trim();

    /* code blocks */
    if (line.startsWith('```')) {
      if (list) { out.push('</ul>'); list = false; }
      out.push(code ? '</code></pre>' : '<pre><code>');
      code = !code;
      continue;
    }
    if (code) { out.push(escape(raw) + '\n'); continue; }

    /* blank lines */
    if (!line) {
      if (list) { out.push('</ul>'); list = false; }
      if (inTable) { out.push('</table>'); inTable = false; }
      continue;
    }

    /* tables: rows starting with | */
    if (line.startsWith('|')) {
      const cells = line.split('|').map(c => c.trim()).filter(Boolean);
      const inner = line.replace(/^\||\|$/g, '').trim();
      const isSeparator = /^:?-{3,}:?(\|:?-{3,}:?)*$/.test(inner);

      if (!inTable) {
        out.push('<table>');
        inTable = true;
      }

      if (isSeparator) {
        /* separator row: promote previous row to <thead> if it's a <tr> */
        const last = out[out.length - 1];
        if (last && last.startsWith('<tr>')) {
          out[out.length - 1] = '<thead>' + last;
          out.push('</thead><tbody>');
        }
        continue;
      }

      const html = cells.map(c => `<td>${inline(c, { lang, wikiBase })}</td>`).join('');
      const tr = `<tr>${html}</tr>`;

      if (inTable && out[out.length - 1] === '</thead><tbody>') {
        /* data row directly after tbody opened */
        out.push(tr);
      } else if (inTable && !out[out.length - 1]?.startsWith('<thead>') && !out[out.length - 1]?.startsWith('<table>')) {
        /* shouldn't normally happen; safety fallback */
        out.push(tr);
      } else {
        /* first row = header */
        out.push('<thead><tr>' + cells.map(c => `<th>${inline(c, { lang, wikiBase })}</th>`).join('') + '</tr></thead><tbody>');
      }
      continue;
    }

    /* headings */
    const heading = line.match(/^(#{1,3})\s+(.+)/);
    if (heading) {
      if (list) { out.push('</ul>'); list = false; }
      if (inTable) { out.push('</tbody></table>'); inTable = false; }
      const level = heading[1].length;
      const text = heading[2];
      const id = text.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-');
      out.push(`<h${level} id="${id}">${inline(text, { lang, wikiBase })}</h${level}>`);
      continue;
    }

    /* lists */
    if (/^[-*]\s+/.test(line)) {
      if (!list) { out.push('<ul>'); list = true; }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''), { lang, wikiBase })}</li>`);
      continue;
    }

    /* blockquotes */
    if (line.startsWith('> ')) {
      if (list) { out.push('</ul>'); list = false; }
      if (inTable) { out.push('</tbody></table>'); inTable = false; }
      out.push(`<blockquote>${inline(line.slice(2), { lang, wikiBase })}</blockquote>`);
      continue;
    }

    /* paragraphs */
    out.push(`<p>${inline(line, { lang, wikiBase })}</p>`);
  }

  if (list) out.push('</ul>');
  if (inTable) out.push('</tbody></table>');
  if (code) out.push('</code></pre>');
  return out.join('');
}

export function excerpt(markdown = '') {
  return markdown
    .replace(/[#*_`>-]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .trim()
    .slice(0, 170);
}
