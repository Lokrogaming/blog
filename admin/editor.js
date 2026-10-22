/* LOKRO Blog Admin — multilingual editor with tables and Wikipedia links. */
import {
  getBlogs, saveLocal, clearLocal, slugify, readingTime,
  DEFAULT_LANG, SUPPORTED_LANGS, resolvePost, FIELDS
} from '../js/blogs.js';
import { markdown, excerpt as createExcerpt } from '../js/markdown.js';
import { langLabel } from '../js/ui.js';

const $ = id => document.getElementById(id);

const TRANSLATABLE_FIELDS = ['title', 'excerpt', 'content', 'socialTitle', 'socialDescription'];
const COMMON_FIELDS = ['id', 'slug', 'date', 'author', 'category', 'tags', 'image', 'seoDescription', 'important'];

let posts = [];
let current = null;
let editingLang = null; // null = common fields, else a lang code
let slugTouched = false;
const today = () => new Date().toISOString().slice(0, 10);

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function newId() {
  return `L${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/* ---------- data helpers ---------- */
function ensureTranslations(post) {
  if (!post.translations) post.translations = {};
  if (!post.translations[DEFAULT_LANG]) post.translations[DEFAULT_LANG] = {};
  return post.translations;
}

function getField(post, field, lang) {
  if (lang === null || lang === DEFAULT_LANG) {
    return COMMON_FIELDS.includes(field) ? post[field] : (post.translations && post.translations[DEFAULT_LANG] && post.translations[DEFAULT_LANG][field]) || post[field];
  }
  return (post.translations && post.translations[lang] && post.translations[lang][field]) || '';
}

function setField(post, field, value, lang) {
  if (lang === null || lang === DEFAULT_LANG) {
    if (COMMON_FIELDS.includes(field)) { post[field] = value; return; }
    ensureTranslations(post);
    post.translations[DEFAULT_LANG][field] = value;
    // keep top-level fallback in sync
    if (field === 'title' || field === 'excerpt' || field === 'content') post[field] = value;
    return;
  }
  ensureTranslations(post);
  if (!post.translations[lang]) post.translations[lang] = {};
  post.translations[lang][field] = value;
}

function dataFromForm() {
  const post = current ? JSON.parse(JSON.stringify(posts.find(p => p.id === current))) : { id: newId(), translations: {} };
  const lang = editingLang;

  COMMON_FIELDS.forEach(f => {
    const el = $(f);
    if (!el) return;
    let value = el.type === 'checkbox' ? el.checked : el.value.trim();
    if (f === 'tags') value = value ? value.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (f === 'important') value = el.checked;
    setField(post, f, value, lang);
  });

  TRANSLATABLE_FIELDS.forEach(f => {
    const el = $(f);
    if (!el) return;
    let value = el.value.trim();
    if (f === 'tags') value = value ? value.split(',').map(x => x.trim()).filter(Boolean) : [];
    setField(post, f, value, lang);
  });

  // excerpt fallback
  if (!dataFromFormExcerpt(post, lang)) {
    setField(post, 'excerpt', createExcerpt(getField(post, 'content', lang) || ''), lang);
  }
  post.id = post.id || newId();
  if (lang === null || lang === DEFAULT_LANG) post.slug = post.slug || slugify(getField(post, 'title', DEFAULT_LANG) || '');
  return post;
}

function dataFromFormExcerpt(post, lang) {
  const v = getField(post, 'excerpt', lang);
  return v && v.length > 0;
}

/* ---------- rendering ---------- */
function renderList() {
  const box = $('postList');
  box.innerHTML = posts.map(p => {
    const title = getField(p, 'title', DEFAULT_LANG) || '(ohne Titel)';
    const active = p.id === current ? 'active' : '';
    const langs = p.translations ? Object.keys(p.translations).filter(l => l !== DEFAULT_LANG).length : 0;
    const langBadge = langs > 0 ? `<span style="font-size:10px;color:var(--accent);font-family:JetBrains Mono,monospace;border:1px solid color-mix(in srgb,var(--accent)40%,transparent);padding:1px 6px;border-radius:8px;background:color-mix(in srgb,var(--accent)10%,transparent);margin-left:6px">${langs}×</span>` : '';
    return `<button class="post-item ${active}" data-id="${p.id}" style="${active?'border-color:var(--border-strong);background:color-mix(in srgb,var(--accent)12%,transparent);':''}"><b>${escapeHtml(title)}</b><small>${p.date} · ${p.category || 'Ohne Kategorie'} ${langBadge}</small></button>`;
  }).join('') || '<p class="muted">Noch keine Beiträge.</p>';
  box.querySelectorAll('button').forEach(b => b.onclick = () => load(b.dataset.id));
}

function renderTranslationsList() {
  const box = $('translationsList');
  const sel = $('transLangSelect');
  const p = current ? posts.find(x => x.id === current) : null;
  if (!p) { box.innerHTML = ''; sel.innerHTML = ''; return; }

  const existing = p.translations ? Object.keys(p.translations) : [];
  sel.innerHTML = SUPPORTED_LANGS.filter(l => l !== DEFAULT_LANG && !existing.includes(l))
    .map(l => `<option value="${l}">${langLabel(l)}</option>`).join('') || '<option disabled>Alle Sprachen vorhanden</option>';

  const rows = [...new Set([DEFAULT_LANG, ...existing])].map(lang => {
    const active = editingLang === lang ? 'active' : '';
    const isDefault = lang === DEFAULT_LANG;
    return `<button class="post-item ${active}" data-lang="${lang}" style="text-align:left;justify-content:space-between;border:1px solid ${active?`color-mix(in srgb,var(--accent)60%,var(--border-strong))`:'var(--border)'};${active?'background:color-mix(in srgb,var(--accent)12%,transparent);':''}">
      <div><b>${langLabel(lang)}</b>${isDefault?' <span style="font-size:10px;color:var(--fg-muted)">(Standard/Fallback)</span>':''}</div>
      <div style="font-size:10px;color:var(--fg-muted);font-family:JetBrains Mono,monospace">${getField(p,'title',lang)||'(leer)'}</div>
    </button>`;
  }).join('');
  box.innerHTML = rows;
  box.querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      editingLang = b.dataset.lang === DEFAULT_LANG ? null : b.dataset.lang;
      load(current);
    };
  });
}

function load(id) {
  const p = posts.find(x => x.id === id);
  if (!p) return;
  current = id;
  editingLang = null;
  renderList(); renderTranslationsList();
  populateForm(p, null);
  $('formTitle').textContent = 'Beitrag bearbeiten';
  $('delete').hidden = false;
  preview();
}

function loadLang(id, lang) {
  const p = posts.find(x => x.id === id);
  if (!p) return;
  current = id;
  editingLang = lang === DEFAULT_LANG ? null : lang;
  renderList(); renderTranslationsList();
  populateForm(p, editingLang);
  $('formTitle').textContent = `Beitrag bearbeiten · ${langLabel(lang)}`;
  $('delete').hidden = false;
  preview();
}

function populateForm(p, lang) {
  const fill = (f, value) => { const el = $(f); if (el) { if (el.type === 'checkbox') el.checked = !!value; else el.value = value ?? ''; } };
  COMMON_FIELDS.forEach(f => fill(f, getField(p, f, lang)));
  TRANSLATABLE_FIELDS.forEach(f => fill(f, getField(p, f, lang)));
  slugTouched = true;
  $('readingTime').textContent = `${readingTime(getField(p, 'content', lang) || '')} Min.`;
  $('openPreview').href = `../blog.html?post=${encodeURIComponent(p.id || p.slug)}&lang=${lang || DEFAULT_LANG}`;
  $('openPreview').style.display = 'inline-block';
}

function fresh() {
  current = null; editingLang = null; slugTouched = false;
  $('editor').reset();
  $('id').value = newId();
  $('date').value = today();
  $('author').value = 'Lokrogamer';
  $('formTitle').textContent = 'Neuer Beitrag';
  $('delete').hidden = true;
  renderList(); renderTranslationsList();
  const c = { id: $('id').value, translations: {} };
  populateForm(c, null);
  preview();
}

/* ---------- preview ---------- */
function preview() {
  const p = dataFromForm();
  const lang = editingLang;
  const title = getField(p, 'title', lang) || 'Dein Beitragstitel';
  const content = getField(p, 'content', lang) || '';
  $('readingTime').textContent = `${readingTime(content)} Min.`;
  $('previewContent').innerHTML = `
    <p class="eyebrow">${escapeHtml(getField(p, 'category', lang) || 'BLOG')}${getField(p, 'important', lang) ? ' · WICHTIG' : ''}</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="muted">${p.date || today()} · ${p.author || 'Lokro'}</p>
    ${p.image ? `<img src="${escapeHtml(p.image)}" alt="" style="max-width:100%;border-radius:12px;margin:12px 0">` : ''}
    <div style="max-width:700px">${markdown(content || 'Hier erscheint deine Live-Vorschau.')}</div>
  `;
  $('openPreview').href = `../blog.html?post=${encodeURIComponent(p.id || 'vorschau')}&lang=${lang || DEFAULT_LANG}`;
}

/* ---------- CRUD ---------- */
function save() {
  const p = dataFromForm();
  if (posts.some(x => x.id !== current && (x.slug === p.slug || x.id === p.id))) {
    toast('Diese ID oder URL wird bereits verwendet.');
    return;
  }
  const lang = editingLang;
  if (current) {
    posts = posts.map(x => x.id === current ? p : x);
  } else {
    posts = [...posts, p];
  }
  current = p.id;
  saveLocal(posts);
  renderList(); renderTranslationsList();
  $('formTitle').textContent = 'Beitrag bearbeiten';
  $('delete').hidden = false;
  toast('Lokal gespeichert.');
  preview();
}

function removePost() {
  if (!current || !confirm('Diesen Beitrag wirklich löschen?')) return;
  posts = posts.filter(x => x.id !== current);
  saveLocal(posts);
  fresh();
  toast('Beitrag gelöscht.');
}

function download() {
  const blob = new Blob([JSON.stringify(posts, null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'blogs.json'; a.click();
  URL.revokeObjectURL(a.href);
  toast('blogs.json wurde exportiert.');
}

function addTranslation() {
  const sel = $('transLangSelect');
  const lang = sel.value;
  if (!lang || lang === DEFAULT_LANG) return;
  if (!current) { toast('Zuerst Beitrag speichern.'); return; }
  const p = posts.find(x => x.id === current);
  ensureTranslations(p);
  if (!p.translations[lang]) p.translations[lang] = {};
  saveLocal(posts);
  editingLang = lang;
  load(current);
  toast(`Übersetzung ${langLabel(lang)} hinzugefügt.`);
}

function removeTranslation(lang) {
  if (!current) return;
  if (!confirm(`Übersetzung ${langLabel(lang)} wirklich entfernen?`)) return;
  const p = posts.find(x => x.id === current);
  if (p.translations) delete p.translations[lang];
  saveLocal(posts);
  if (editingLang === lang) editingLang = null;
  load(current);
  toast(`Übersetzung entfernt.`);
}

/* ---------- content helpers ---------- */
function insertAtCursor(text) {
  const input = $('content');
  const start = input.selectionStart, end = input.selectionEnd;
  input.setRangeText(text, start, end, 'end');
  input.focus();
  preview();
}

function insertTable() {
  const md = `\n| Spalte 1 | Spalte 2 | Spalte 3 |\n|----------|----------|----------|\n| Wert A   | Wert B   | Wert C   |\n`;
  insertAtCursor(md);
}

function insertWiki() {
  const page = prompt('Wikipedia-Seitenname (z. B. Künstliche_Intelligenz):');
  if (!page) return;
  const label = prompt('Anzeigetext (optional, leer = Seitenname):');
  const link = label ? `[[${page}|${label}]]` : `[[${page}]]`;
  insertAtCursor(link);
}

/* ---------- init ---------- */
try {
  posts = await getBlogs();
  fresh();
} catch (e) {
  toast(e.message);
  fresh();
}

$('title').addEventListener('input', () => {
  if (!slugTouched) {
    const slugEl = $('slug');
    if (!slugEl.dataset.touched) slugEl.value = slugify($('title').value);
  }
  preview();
});
$('slug').addEventListener('input', () => { slugTouched = true; $('slug').dataset.touched = '1'; preview(); });
COMMON_FIELDS.concat(TRANSLATABLE_FIELDS).filter(x => !['title', 'slug'].includes(x)).forEach(id => {
  const el = $(id);
  if (el) el.addEventListener('input', preview);
});
$('editor').addEventListener('submit', e => { e.preventDefault(); save(); });
$('newPost').onclick = fresh;
$('delete').onclick = removePost;
$('download').onclick = download;
$('reset').onclick = () => {
  if (confirm('Lokale Änderungen verwerfen und blogs.json neu laden?')) {
    clearLocal(); location.reload();
  }
};
$('import').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const json = JSON.parse(await file.text());
    if (!Array.isArray(json)) throw Error();
    posts = json; saveLocal(posts); fresh(); toast('Beiträge importiert.');
  } catch { toast('Die Datei ist keine gültige Blog-JSON-Datei.'); }
  e.target.value = '';
});

// translation UI events
$('addTranslation').onclick = addTranslation;
document.body.addEventListener('click', e => {
  const btn = e.target.closest('[data-lang]');
  if (btn && btn.closest('#translationsList')) {
    const lang = btn.dataset.lang;
    if (lang === DEFAULT_LANG) load(current); else loadLang(current, lang);
  }
  const rm = e.target.closest('[data-remove-lang]');
  if (rm) { e.preventDefault(); removeTranslation(rm.dataset.removeLang); }
});

// toolbar
document.querySelectorAll('[data-wrap],[data-prefix]').forEach(button => {
  button.onclick = () => {
    const input = $('content');
    const start = input.selectionStart, end = input.selectionEnd;
    const text = input.value.slice(start, end) || 'Text';
    let insert;
    if (button.dataset.wrap) {
      const [before, after] = button.dataset.wrap.split('|');
      insert = before + text + after;
    } else insert = button.dataset.prefix + text;
    input.setRangeText(insert, start, end, 'end');
    input.focus();
    preview();
  };
});
$('insertTable').onclick = insertTable;
$('insertWiki').onclick = insertWiki;
$('togglePreview').onclick = () => {
  const prev = $('preview');
  if (prev.style.display === 'none') { prev.style.display = 'block'; $('togglePreview').textContent = 'Ausblenden'; }
  else { prev.style.display = 'none'; $('togglePreview').textContent = 'Vorschau anzeigen'; }
};

// language switcher mini (admin)
function renderAdminLangSwitcher() {
  const box = $('#langSwitcherAdmin');
  if (!box) return;
  box.style.display = 'flex';
  box.innerHTML = SUPPORTED_LANGS.map(l => {
    const cur = detectAdminLang();
    const active = l === cur;
    return `<a href="../index.html?lang=${l}" class="lang-btn ${active ? 'active' : ''}" data-lang="${l}">${langLabel(l)} <span style="opacity:.6">${l.toUpperCase()}</span></a>`;
  }).join('');
}
function detectAdminLang() {
  try {
    const m = window.location.search.match(/[?&]lang=(de|en|fr|it|es|tr|la)(&|$|#)/);
    if (m) return m[1];
    const s = localStorage.getItem('lokro-language');
    if (SUPPORTED_LANGS.includes(s)) return s;
  } catch (e) {}
  return DEFAULT_LANG;
}
renderAdminLangSwitcher();

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
