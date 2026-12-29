// תפריט השף — אפליקציה לבניית תפריטים והצעות מחיר לאירועים
import { loadState, saveState, saveNow, setSaveErrorHandler, TAGS, EVENT_TYPES, UNIT_LABELS, EXTRA_UNIT_LABELS, PACKAGE_IDEAS, PACKAGE_NAME_IDEAS, ideaToPackage, validateBackup, importState, freshState, sampleState } from './store.js';
import { calcQuote, newQuote, estimatePackageCost, suggestPrice } from './calc.js';
import { quoteDocHtml, makePdf, makeDocx, canShareFiles, shareFile, downloadFile, shareMessage, whatsappUrl, mailtoUrl, quoteTitle, openExternal, IN_ARTIFACT } from './docs.js';
import { uid, esc, money, num, pct, fmtShortDate, fmtDate, resizeImage, todayIso } from './utils.js';
import { icon } from './icons.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const app = {
  state: null,
  view: 'builder',
  adminTab: 'dishes',
  quote: null,
  step: 0,
  clientMode: false,
  menuFilter: [],
  search: { dishes: '', clients: '', quotes: '' },
  quoteStatus: 'all',
  lastFile: null,
  draft: {},
};

const STATUS = {
  draft: 'טיוטה',
  sent: 'נשלחה',
  approved: 'אושרה',
  lost: 'לא יצאה לפועל',
};
const STEPS = ['לקוח ואירוע', 'חבילה', 'תפריט', 'מעטפת ושירות', 'סיכום ושליחה'];

/* ============ העדפות תצוגה (נגישות) ============ */
const PREFS_KEY = 'chef-menu-prefs';
let prefs = { scale: 1, theme: 'auto', contrast: false, motion: true };
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
} catch {}
function applyPrefs() {
  const r = document.documentElement;
  r.style.setProperty('--scale', prefs.scale);
  if (prefs.theme === 'auto') r.removeAttribute('data-theme');
  else r.setAttribute('data-theme', prefs.theme);
  r.toggleAttribute('data-contrast', !!prefs.contrast);
  if (prefs.contrast) r.setAttribute('data-contrast', 'high');
  r.setAttribute('data-motion', prefs.motion ? 'on' : 'off');
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

/* ============ עזרים כלליים ============ */
const S = () => app.state;
function persist() {
  saveState(app.state);
}
function touch(q = app.quote) {
  if (q) q.updatedAt = new Date().toISOString();
  persist();
}
function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), isError ? 5000 : 2600);
}
function applyBrand() {
  const c = S().settings.brandColor || '#B08D57';
  document.documentElement.style.setProperty('--brand', c);
}
const findById = (arr, id) => arr.find((x) => x.id === id);
const catName = (id) => findById(S().categories, id)?.name || 'ללא קטגוריה';
const marginOf = (cost, price) => (price > 0 ? ((price - cost) / price) * 100 : 0);
const marginCls = (m) => (m >= (S().settings.targetMargin || 60) - 10 ? 'margin-good' : 'margin-low');
const moneyInput = (name, value, label, extra = '') => `
  <label class="field"><span>${label}</span>
    <div class="input-money"><input name="${name}" inputmode="decimal" value="${value ?? ''}" ${extra}></div>
  </label>`;
const thumb = (img, name, cls = 'row-thumb') =>
  img ? `<img class="${cls}" src="${img}" alt="">` : `<div class="${cls}" aria-hidden="true">${esc((name || '?').trim()[0] || '?')}</div>`;

/* ============ חלונות קופצים ============ */
const modal = () => $('#modal');
let modalSubmit = null;
let modalOnClose = null;
function openModal({ title, body, foot, onSubmit, onClose, wide }) {
  const m = modal();
  m.style.width = wide ? 'min(900px, calc(100vw - 24px))' : '';
  m.innerHTML = `
    <form class="modal-form" novalidate>
      <div class="modal-head">
        <h2 id="modal-title">${title}</h2>
        <button type="button" class="btn btn-ghost icon-btn" data-action="closeModal" aria-label="סגירה">${icon('x')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${foot !== null ? `<div class="modal-foot">${foot ?? `<button class="btn btn-primary btn-lg" type="submit">${icon('check')} שמירה</button><button type="button" class="btn btn-lg" data-action="closeModal">ביטול</button>`}</div>` : ''}
    </form>`;
  modalSubmit = onSubmit || null;
  modalOnClose = onClose || null;
  if (!m.open) m.showModal();
  const first = m.querySelector('.modal-body input:not([type=file]):not([type=checkbox]), .modal-body textarea, .modal-body select');
  if (first && !('ontouchstart' in window)) first.focus();
}
function closeModal() {
  const m = modal();
  if (m.open) m.close();
}
function confirmDialog(text, okLabel = 'מחיקה', danger = true) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title: 'אישור',
      body: `<p style="font-size:1.1rem">${text}</p>`,
      foot: `<button class="btn btn-lg ${danger ? 'btn-danger' : 'btn-primary'}" type="submit">${okLabel}</button><button type="button" class="btn btn-lg" data-action="closeModal">ביטול</button>`,
      onSubmit: () => {
        answered = true;
        resolve(true);
      },
      onClose: () => !answered && resolve(false),
    });
  });
}

/* ============ רינדור ראשי ============ */
function render() {
  const root = $('#app');
  const active = document.activeElement;
  const focusKey = active?.dataset?.key || (active?.id ? '#' + active.id : null);
  const selStart = active?.selectionStart;

  root.innerHTML = topbar() + `<main id="main" tabindex="-1">${app.view === 'admin' ? adminView() : builderView()}</main>` + (app.view === 'builder' && app.quote ? sumbar() : '');
  root.removeAttribute('aria-busy');
  document.body.classList.toggle('client-mode', app.clientMode);

  const tb = $('.topbar');
  if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px');

  if (focusKey) {
    const el = focusKey.startsWith('#') ? document.getElementById(focusKey.slice(1)) : $(`[data-key="${CSS.escape(focusKey)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      try {
        if (selStart != null && el.setSelectionRange) el.setSelectionRange(selStart, selStart);
      } catch {}
    }
  }
  afterRender();
}

function afterRender() {
  fitPreview();
}

function topbar() {
  const s = S().settings;
  const b = s.business;
  const nav = `
    <nav class="mainnav chef-only" aria-label="מסכים">
      <button data-action="go" data-view="admin" ${app.view === 'admin' ? 'aria-current="page"' : ''}>${icon('store')} ניהול</button>
      <button data-action="go" data-view="builder" ${app.view === 'builder' ? 'aria-current="page"' : ''}>${icon('book')} בניית תפריט</button>
    </nav>`;
  const modeBtn =
    app.view === 'builder' && app.quote
      ? app.clientMode
        ? `<button class="btn btn-sm" data-action="exitClientMode">${icon('unlock')} יציאה ממצב לקוח</button>`
        : `<button class="btn btn-sm btn-brand" data-action="enterClientMode" title="מסתיר עלויות ורווח — להצגה מול הלקוח">${icon('eye')} מצב לקוח</button>`
      : '';
  return `
  <header class="topbar">
    <div class="brand">
      ${s.logo ? `<img class="brand-logo" src="${s.logo}" alt="לוגו">` : `<div class="brand-mark" aria-hidden="true">${icon('chef')}</div>`}
      <div class="brand-text"><strong>${esc(b.name)}</strong><small>${esc(b.tagline || '')}</small></div>
    </div>
    ${nav}
    <div class="tools">
      ${modeBtn}
      <button class="btn btn-ghost icon-btn" data-action="accessibility" aria-label="הגדרות תצוגה ונגישות" title="תצוגה ונגישות">${icon('access')}</button>
    </div>
  </header>`;
}

/* ============ מסך ניהול ============ */
const ADMIN_TABS = [
  ['dishes', 'מנות וקטגוריות', 'book'],
  ['packages', 'חבילות', 'gift'],
  ['extras', 'מעטפת ושירות', 'bell'],
  ['clients', 'לקוחות', 'users'],
  ['quotes', 'הצעות מחיר', 'file'],
  ['business', 'עסק ומיתוג', 'store'],
  ['backup', 'גיבוי', 'db'],
];

function adminView() {
  const tabs = `<div class="tabs" role="tablist" aria-label="ניהול">${ADMIN_TABS.map(
    ([k, l, i]) => `<button role="tab" aria-selected="${app.adminTab === k}" data-action="adminTab" data-tab="${k}">${icon(i)} ${l}</button>`
  ).join('')}</div>`;
  const body = {
    dishes: adminDishes,
    packages: adminPackages,
    extras: adminExtras,
    clients: adminClients,
    quotes: adminQuotes,
    business: adminBusiness,
    backup: adminBackup,
  }[app.adminTab]();
  return tabs + `<div role="tabpanel">${body}</div>`;
}

function sampleNotice() {
  if (!S().settings.sampleData) return '';
  return `<div class="notice warn">${icon('star')}<div><strong>אלה נתוני דוגמה</strong> שנועדו להמחיש איך הכל עובד. אפשר לערוך אותם, או למחוק את כל המנות, החבילות והמעטפת ולהתחיל מאפס.
    <div class="btn-row" style="margin-top:8px"><button class="btn btn-sm" data-action="clearSample">ניקוי נתוני הדוגמה</button><button class="btn btn-sm btn-ghost" data-action="keepSample">להשאיר ולהסתיר הודעה</button></div></div></div>`;
}

function adminDishes() {
  const st = S();
  const q = app.search.dishes.trim();
  const match = (d) => !q || d.name.includes(q) || (d.desc || '').includes(q);
  const cats = st.categories
    .map((c, i) => {
      const ds = st.dishes.filter((d) => d.catId === c.id && match(d));
      if (q && !ds.length) return '';
      return `
      <section class="card" aria-labelledby="cat-${c.id}">
        <div class="card-head">
          <h2 id="cat-${c.id}">${esc(c.name)} <span class="muted small">(${ds.length})</span></h2>
          <div class="btn-row">
            <button class="btn btn-sm btn-brand" data-action="editDish" data-cat="${c.id}">${icon('plus')} מנה</button>
            <button class="btn btn-ghost icon-btn" data-action="moveCat" data-id="${c.id}" data-dir="-1" aria-label="הזזת ${esc(c.name)} למעלה" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
            <button class="btn btn-ghost icon-btn" data-action="moveCat" data-id="${c.id}" data-dir="1" aria-label="הזזת ${esc(c.name)} למטה" ${i === st.categories.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
            <button class="btn btn-ghost icon-btn" data-action="editCat" data-id="${c.id}" aria-label="שינוי שם ${esc(c.name)}">${icon('edit')}</button>
            <button class="btn btn-ghost icon-btn" data-action="deleteCat" data-id="${c.id}" aria-label="מחיקת ${esc(c.name)}">${icon('trash')}</button>
          </div>
        </div>
        <div class="list">${ds.length ? ds.map(dishRow).join('') : '<p class="muted">אין עדיין מנות בקטגוריה הזו.</p>'}</div>
      </section>`;
    })
    .join('');
  return `
    ${sampleNotice()}
    <div class="page-title">
      <h1>מנות וקטגוריות</h1>
      <div class="btn-row">
        <button class="btn btn-primary" data-action="editDish">${icon('plus')} מנה חדשה</button>
        <button class="btn" data-action="editCat">${icon('plus')} קטגוריה</button>
      </div>
    </div>
    <div class="search card" style="padding:10px"><label class="sr-only" for="dish-search">חיפוש מנה</label>${icon('search')}<input id="dish-search" data-key="dishSearch" data-input="searchDishes" placeholder="חיפוש מנה…" value="${esc(app.search.dishes)}"></div>
    ${st.categories.length ? cats : `<div class="card empty">${icon('book')}<p>התחל בהוספת קטגוריה (למשל "ראשונות"), ואז הוסף מנות.</p><button class="btn btn-primary" data-action="editCat">${icon('plus')} קטגוריה ראשונה</button></div>`}`;
}

function dishRow(d) {
  const m = marginOf(d.cost, d.price);
  return `
  <div class="row ${d.active === false ? 'inactive' : ''}">
    ${thumb(d.img, d.name)}
    <div class="row-main">
      <strong>${esc(d.name)} ${d.active === false ? '<span class="badge">מוסתרת</span>' : ''}</strong>
      <div class="muted">${esc(d.desc || '')}</div>
    </div>
    <div class="row-nums">
      <div><span>עלות</span><b class="num">${money(d.cost)}</b></div>
      <div><span>מחיר ${UNIT_LABELS[d.unit] || ''}</span><b class="num">${money(d.price)}</b></div>
      <div><span>רווח</span><b class="${marginCls(m)}">${pct(m)}</b></div>
    </div>
    <div class="row-actions">
      <button class="btn btn-ghost icon-btn" data-action="editDish" data-id="${d.id}" aria-label="עריכת ${esc(d.name)}">${icon('edit')}</button>
      <button class="btn btn-ghost icon-btn" data-action="dupDish" data-id="${d.id}" aria-label="שכפול ${esc(d.name)}">${icon('copy')}</button>
      <button class="btn btn-ghost icon-btn" data-action="deleteDish" data-id="${d.id}" aria-label="מחיקת ${esc(d.name)}">${icon('trash')}</button>
    </div>
  </div>`;
}

function adminPackages() {
  const st = S();
  const cards = st.packages
    .map((p) => {
      const est = estimatePackageCost(st, p);
      const m = marginOf(est, p.price);
      return `
      <button class="pkg-card ${p.active === false ? 'inactive' : ''}" style="--pc:${esc(p.color)}" data-action="editPackage" data-id="${p.id}" aria-label="עריכת חבילת ${esc(p.name)}">
        <h3>${esc(p.name)} ${p.active === false ? '<span class="badge">מוסתרת</span>' : ''}</h3>
        ${p.price ? `<div class="pkg-price num">${money(p.price)} <small>לסועד</small></div>` : p.alaCarte ? `<div class="badge">תמחור לפי מגש / יחידה</div>` : `<div class="badge badge-lost">חסר מחיר לסועד — לחץ לעריכה</div>`}
        <p class="muted small" style="margin:0">${esc(p.description || '')}</p>
        <div class="pkg-quotas">${quotaChips(p)}</div>
        <div class="small">עלות משוערת ${money(est)} · רווח <span class="${marginCls(m)}">${pct(m)}</span></div>
      </button>`;
    })
    .join('');
  const ideas = PACKAGE_IDEAS.filter((i) => !st.packages.some((p) => p.name === i.name))
    .map(
      (i, idx) => `
      <div class="pkg-card idea-card" style="--pc:${i.color};cursor:default">
        <h3>${esc(i.name)}</h3>
        <div class="pkg-price num">${money(i.price)} <small>לסועד (המלצה)</small></div>
        <p class="muted small" style="margin:0">${esc(i.description)}</p>
        <div class="pkg-quotas">${Object.entries(i.quotas).map(([k, v]) => `<span class="tag">${v} ${esc(k)}</span>`).join('')}</div>
        <button class="btn btn-sm" data-action="addIdea" data-idx="${PACKAGE_IDEAS.indexOf(i)}">${icon('plus')} הוספה לחבילות שלי</button>
      </div>`
    )
    .join('');
  return `
    ${sampleNotice()}
    <div class="page-title">
      <h1>חבילות</h1>
      <button class="btn btn-primary" data-action="editPackage">${icon('plus')} חבילה חדשה</button>
    </div>
    <p class="muted">לכל חבילה יש מחיר לסועד ומספר מנות לבחירה מכל קטגוריה. מנות מעבר למכסה יתווספו בתשלום לפי המחיר שלהן.</p>
    ${st.packages.length ? `<div class="pkg-grid">${cards}</div>` : `<div class="card empty">${icon('gift')}<p>עדיין אין חבילות. אפשר להוסיף אחת מההמלצות שלמטה.</p></div>`}
    ${ideas ? `<h2 style="margin-top:28px">${icon('wand')} רעיונות לחבילות — ההמלצות שלי</h2><p class="muted">לחיצה מוסיפה את החבילה. אחר כך אפשר לשנות שם, מחיר ומכסות.</p><div class="pkg-grid">${ideas}</div>` : ''}`;
}

function quotaChips(p) {
  return S()
    .categories.filter((c) => p.quotas?.[c.id])
    .map((c) => `<span class="tag">${p.quotas[c.id]} ${esc(c.name)}</span>`)
    .join('');
}

function adminExtras() {
  const st = S();
  return `
    ${sampleNotice()}
    <div class="page-title">
      <h1>מעטפת ושירות</h1>
      <button class="btn btn-primary" data-action="editExtra">${icon('plus')} פריט חדש</button>
    </div>
    <p class="muted">צוות, ציוד, הובלה, עיצוב — כל מה שמסביב לאוכל. אפשר לתמחר במחיר קבוע, לסועד, לשעה או ליחידה.</p>
    <div class="card"><div class="list">
    ${
      st.extras.length
        ? st.extras
            .map((e) => {
              const m = marginOf(e.cost, e.price);
              return `<div class="row">
          ${thumb('', e.name)}
          <div class="row-main"><strong>${esc(e.name)}</strong><div class="muted">${esc(e.desc || '')}</div></div>
          <div class="row-nums">
            <div><span>עלות</span><b class="num">${money(e.cost)}</b></div>
            <div><span>מחיר ${EXTRA_UNIT_LABELS[e.unit]}</span><b class="num">${money(e.price)}</b></div>
            <div><span>רווח</span><b class="${marginCls(m)}">${pct(m)}</b></div>
          </div>
          <div class="row-actions">
            <button class="btn btn-ghost icon-btn" data-action="editExtra" data-id="${e.id}" aria-label="עריכת ${esc(e.name)}">${icon('edit')}</button>
            <button class="btn btn-ghost icon-btn" data-action="deleteExtra" data-id="${e.id}" aria-label="מחיקת ${esc(e.name)}">${icon('trash')}</button>
          </div></div>`;
            })
            .join('')
        : `<div class="empty">${icon('bell')}<p>אין עדיין פריטי מעטפת.</p></div>`
    }</div></div>`;
}

function clientQuotes(clientId) {
  return S().quotes.filter((q) => q.clientId === clientId);
}

function adminClients() {
  const st = S();
  const q = app.search.clients.trim().toLowerCase();
  const list = st.clients
    .filter((c) => !q || [c.name, c.phone, c.email].some((v) => (v || '').toLowerCase().includes(q)))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
  return `
    <div class="page-title">
      <h1>מאגר לקוחות <span class="muted small">(${st.clients.length})</span></h1>
      <button class="btn btn-primary" data-action="editClient">${icon('plus')} לקוח חדש</button>
    </div>
    <div class="search card" style="padding:10px"><label class="sr-only" for="client-search">חיפוש לקוח</label>${icon('search')}<input id="client-search" data-key="clientSearch" data-input="searchClients" placeholder="חיפוש לפי שם, טלפון או מייל…" value="${esc(app.search.clients)}"></div>
    <div class="card"><div class="list">
    ${
      list.length
        ? list
            .map((c) => {
              const qs = clientQuotes(c.id);
              return `<div class="row">
          ${thumb('', c.name)}
          <div class="row-main"><strong>${esc(c.name)}</strong><div class="muted">${[c.phone, c.email].filter(Boolean).map(esc).join(' · ') || '—'}</div></div>
          <div class="row-nums"><div><span>הצעות</span><b>${qs.length}</b></div></div>
          <div class="row-actions">
            <button class="btn btn-sm btn-brand" data-action="newQuoteFor" data-id="${c.id}">${icon('plus')} הצעה</button>
            <button class="btn btn-ghost icon-btn" data-action="editClient" data-id="${c.id}" aria-label="פרטי ${esc(c.name)}">${icon('edit')}</button>
            <button class="btn btn-ghost icon-btn" data-action="deleteClient" data-id="${c.id}" aria-label="מחיקת ${esc(c.name)}">${icon('trash')}</button>
          </div></div>`;
            })
            .join('')
        : `<div class="empty">${icon('users')}<p>${q ? 'לא נמצאו לקוחות.' : 'לקוחות נשמרים כאן אוטומטית כשבונים להם הצעה. אפשר גם להוסיף ידנית.'}</p></div>`
    }</div></div>`;
}

function adminQuotes() {
  const st = S();
  const sq = app.search.quotes.trim();
  const all = [...st.quotes].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const list = all.filter(
    (q) =>
      (app.quoteStatus === 'all' || q.status === app.quoteStatus) &&
      (!sq || (q.client.name || '').includes(sq) || String(q.number).includes(sq))
  );
  const calcs = new Map(all.map((q) => [q.id, calcQuote(st, q)]));
  const approved = all.filter((q) => q.status === 'approved');
  const sumApproved = approved.reduce((a, q) => a + calcs.get(q.id).total, 0);
  const profitApproved = approved.reduce((a, q) => a + calcs.get(q.id).profit, 0);
  const open = all.filter((q) => q.status === 'draft' || q.status === 'sent').length;
  const upcoming = all
    .filter((q) => q.status === 'approved' && q.event.date && q.event.date >= todayIso())
    .sort((a, b) => a.event.date.localeCompare(b.event.date))[0];
  return `
    <div class="page-title"><h1>הצעות מחיר</h1><button class="btn btn-primary" data-action="newQuote">${icon('plus')} הצעה חדשה</button></div>
    <div class="stat-grid">
      <div class="stat"><span>הצעות פתוחות</span><strong>${open}</strong></div>
      <div class="stat"><span>אירועים שאושרו</span><strong>${approved.length}</strong></div>
      <div class="stat"><span>מחזור מאושר (כולל מע״מ)</span><strong class="num">${money(sumApproved)}</strong></div>
      <div class="stat"><span>רווח מאושר</span><strong class="num">${money(profitApproved)}</strong></div>
      ${upcoming ? `<div class="stat"><span>האירוע הבא</span><strong style="font-size:1.05rem">${fmtShortDate(upcoming.event.date)} · ${esc(upcoming.client.name)}</strong></div>` : ''}
    </div>
    <div class="card" style="padding:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="search" style="flex:1;min-width:200px"><label class="sr-only" for="q-search">חיפוש הצעה</label>${icon('search')}<input id="q-search" data-key="quoteSearch" data-input="searchQuotes" placeholder="שם לקוח או מספר הצעה…" value="${esc(sq)}"></div>
      <div class="seg" role="group" aria-label="סינון לפי סטטוס">
        ${[['all', 'הכל'], ...Object.entries(STATUS)].map(([k, l]) => `<button type="button" aria-pressed="${app.quoteStatus === k}" data-action="quoteFilter" data-status="${k}">${l}</button>`).join('')}
      </div>
    </div>
    <div class="card"><div class="list">
    ${
      list.length
        ? list
            .map((q) => {
              const c = calcs.get(q.id);
              return `<div class="row">
          <div class="row-thumb num" aria-hidden="true" style="font-size:.8rem">${esc(q.number)}</div>
          <div class="row-main">
            <strong>${esc(q.client.name || 'ללא שם')} <span class="badge badge-${q.status}">${STATUS[q.status]}</span></strong>
            <div class="muted">${[q.event.type, q.event.date ? fmtShortDate(q.event.date) : '', c.G ? c.G + ' סועדים' : '', c.pkg ? 'חבילת ' + c.pkg.name : ''].filter(Boolean).map(esc).join(' · ')}</div>
          </div>
          <div class="row-nums">
            <div><span>סה״כ</span><b class="num">${money(c.total)}</b></div>
            <div><span>רווח</span><b class="${marginCls(c.margin)}">${pct(c.margin)}</b></div>
          </div>
          <div class="row-actions">
            <button class="btn btn-sm btn-brand" data-action="openQuote" data-id="${q.id}">פתיחה</button>
            <button class="btn btn-ghost icon-btn" data-action="dupQuote" data-id="${q.id}" aria-label="שכפול הצעה ${esc(q.number)}">${icon('copy')}</button>
            <button class="btn btn-ghost icon-btn" data-action="deleteQuote" data-id="${q.id}" aria-label="מחיקת הצעה ${esc(q.number)}">${icon('trash')}</button>
          </div></div>`;
            })
            .join('')
        : `<div class="empty">${icon('file')}<p>אין הצעות להצגה.</p></div>`
    }</div></div>`;
}

const BRAND_SWATCHES = ['#B8902F', '#B08D57', '#7A3E3E', '#3F6B46', '#4E6A7A', '#C98B3A', '#5B4B8A', '#2B2520', '#A0522D'];

function adminBusiness() {
  const s = S().settings;
  const b = s.business;
  const f = (k, label, type = 'text', extra = '') =>
    `<label class="field"><span>${label}</span><input type="${type}" data-key="b-${k}" data-input="biz" data-field="${k}" value="${esc(b[k])}" ${extra}></label>`;
  const n = (k, label, suffix, extra = '') =>
    `<label class="field"><span>${label}</span><div style="display:flex;align-items:center;gap:8px"><input inputmode="decimal" data-key="s-${k}" data-input="setting" data-field="${k}" data-num="1" value="${esc(s[k] ?? '')}" ${extra} style="max-width:140px"><span class="muted">${suffix}</span></div></label>`;
  return `
    <div class="page-title"><h1>עסק ומיתוג</h1><span class="muted small">${icon('check')} נשמר אוטומטית</span></div>
    <div class="card">
      <h2>לוגו וצבע</h2>
      <div class="grid grid-2">
        <div class="field">
          <span class="field-label">לוגו העסק</span>
          <div class="img-drop">
            ${s.logo ? `<img class="img-prev logo" src="${s.logo}" alt="הלוגו הנוכחי">` : `<div class="img-prev" aria-hidden="true">${icon('image')}</div>`}
            <div class="btn-row">
              <label class="btn">${icon('upload')} ${s.logo ? 'החלפת לוגו' : 'העלאת לוגו'}<input type="file" accept="image/*" data-change="logo" class="sr-only"></label>
              ${s.logo ? `<button class="btn btn-danger" data-action="removeLogo">${icon('trash')} הסרה</button>` : ''}
            </div>
          </div>
          <small>מומלץ PNG עם רקע שקוף. הלוגו יופיע באפליקציה, בתפריט ובמסמכים.</small>
        </div>
        <div class="field">
          <span class="field-label">צבע המותג</span>
          <div class="chips" role="group" aria-label="צבעים מוצעים">
            ${BRAND_SWATCHES.map((c) => `<button type="button" class="chip" style="background:${c};width:40px;height:40px;padding:0;border:3px solid ${c === s.brandColor ? 'var(--ink)' : 'transparent'}" data-action="brandColor" data-color="${c}" aria-label="צבע ${c}" aria-pressed="${c === s.brandColor}"></button>`).join('')}
            <label class="chip" style="display:flex;align-items:center;gap:6px">צבע אחר <input type="color" data-change="brandColorPick" value="${esc(s.brandColor)}" style="width:40px;min-height:30px;padding:0;border:0"></label>
          </div>
          <small>הצבע משמש לכותרות, לכפתורים ולמסמך המסכם.</small>
        </div>
      </div>
    </div>
    <div class="card">
      <h2>פרטי העסק</h2>
      <div class="grid grid-2">
        ${f('name', 'שם העסק')}
        ${f('tagline', 'משפט מיתוג (כותרת משנה)')}
        ${f('chefName', 'שם השף / איש קשר')}
        ${f('taxId', 'ע.מ / ח.פ', 'text', 'inputmode="numeric"')}
        ${f('phone', 'טלפון', 'tel')}
        ${f('email', 'אימייל', 'email')}
        ${f('website', 'אתר / אינסטגרם')}
        ${f('address', 'כתובת')}
      </div>
    </div>
    <div class="card">
      <h2>תמחור ותנאים</h2>
      <div class="grid grid-3">
        ${n('vatRate', 'מע״מ', '%')}
        ${n('depositPercent', 'מקדמה לשריון', '%')}
        ${n('targetMargin', 'אחוז רווח רצוי', '%')}
      </div>
      <p class="small muted" style="margin-top:8px">המחירים שאתה מזין למנות ולחבילות הם <strong>לפני מע״מ</strong>. המע״מ מתווסף בסיכום. "אחוז רווח רצוי" משמש להמלצת מחיר ולסימון מנות ברווח נמוך.</p>
      <div class="grid" style="margin-top:12px">
        <label class="field"><span>תנאים שיופיעו במסמך</span><textarea data-key="s-terms" data-input="setting" data-field="terms" rows="6">${esc(s.terms)}</textarea></label>
        <label class="field"><span>משפט סיום במסמך</span><input data-key="s-thanks" data-input="setting" data-field="thanks" value="${esc(s.thanks)}"></label>
      </div>
    </div>
    <div class="card">
      <h2>${icon('lock')} מצב לקוח</h2>
      <p class="muted">במצב לקוח האפליקציה מסתירה עלויות, רווחים ואת מסך הניהול, כך שאפשר להעביר את האייפד ללקוח. אם תגדיר קוד, הוא יידרש ליציאה ממצב לקוח.</p>
      <label class="field" style="max-width:260px"><span>קוד יציאה (4 ספרות, אופציונלי)</span><input data-key="s-pin" data-input="setting" data-field="pin" inputmode="numeric" maxlength="6" pattern="[0-9]*" autocomplete="off" value="${esc(s.pin)}"></label>
    </div>`;
}

function adminBackup() {
  const s = S().settings;
  const st = S();
  return `
    <div class="page-title"><h1>גיבוי ושחזור</h1></div>
    <div class="notice">${icon('db')}<div>כל הנתונים נשמרים <strong>על המכשיר הזה בלבד</strong> ולא נשלחים לשום שרת. באייפד ובאייפון מומלץ להוסיף את האפליקציה <strong>למסך הבית</strong> (שיתוף ← "הוספה למסך הבית"), ולגבות פעם בשבוע ל-iCloud Drive או למייל.</div></div>
    <div class="stat-grid">
      <div class="stat"><span>מנות</span><strong>${st.dishes.length}</strong></div>
      <div class="stat"><span>לקוחות</span><strong>${st.clients.length}</strong></div>
      <div class="stat"><span>הצעות</span><strong>${st.quotes.length}</strong></div>
      <div class="stat"><span>גיבוי אחרון</span><strong style="font-size:1.05rem">${s.lastBackup ? fmtShortDate(s.lastBackup) : 'עדיין לא'}</strong></div>
    </div>
    <div class="card">
      <h2>גיבוי</h2>
      <p class="muted">יוצר קובץ אחד עם כל המנות, החבילות, הלקוחות, ההצעות והלוגו.</p>
      <button class="btn btn-primary btn-lg" data-action="backup">${icon('download')} יצירת קובץ גיבוי</button>
    </div>
    <div class="card">
      <h2>שחזור מגיבוי</h2>
      <p class="muted">טעינת קובץ גיבוי תחליף את כל הנתונים הנוכחיים במכשיר.</p>
      <label class="btn btn-lg">${icon('upload')} בחירת קובץ גיבוי<input type="file" accept=".json,application/json" data-change="restore" class="sr-only"></label>
    </div>
    <div class="card">
      <h2>איפוס</h2>
      <div class="btn-row">
        <button class="btn btn-danger" data-action="resetEmpty">מחיקת הכל והתחלה מאפס</button>
        <button class="btn" data-action="resetSample">טעינת נתוני דוגמה מחדש</button>
      </div>
    </div>`;
}

/* ============ מסך בניית התפריט ============ */
function builderView() {
  if (!app.quote) return builderStart();
  const q = app.quote;
  const steps = `<nav class="steps" aria-label="שלבי בניית ההצעה">${STEPS.map(
    (l, i) => `<button data-action="step" data-step="${i}" ${i === app.step ? 'aria-current="step"' : ''} class="${i < app.step ? 'done' : ''}"><span class="n">${i < app.step ? '✓' : i + 1}</span><span class="lbl">${l}</span></button>`
  ).join('')}</nav>`;
  const head = `
    <div class="page-title">
      <div>
        <div class="muted small chef-only">הצעה ${esc(q.number)} · <span class="badge badge-${q.status}">${STATUS[q.status]}</span></div>
        <h1>${q.client.name ? `התפריט של ${esc(q.client.name)}` : 'בניית תפריט לאירוע'}</h1>
      </div>
      <div class="btn-row">
        <label class="switch"><input type="checkbox" data-change="showPrices" ${q.showPrices ? 'checked' : ''}><span>הצגת מחירים</span></label>
        <button class="btn btn-sm chef-only" data-action="closeQuote">${icon('x')} סגירת ההצעה</button>
      </div>
    </div>`;
  const body = [stepClient, stepPackage, stepMenu, stepExtras, stepSummary][app.step]();
  return head + steps + body;
}

function builderStart() {
  const st = S();
  const recent = [...st.quotes]
    .filter((q) => q.status === 'draft' || q.status === 'sent')
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, 8);
  return `
    <div class="hero">
      ${st.settings.logo ? `<img class="hero-logo" src="${st.settings.logo}" alt="${esc(st.settings.business.name)}">` : ''}
      <h1>בונים תפריט לאירוע</h1>
      <p>בחרו לקוח, חבילה ומנות. בסוף מקבלים הצעת מחיר מעוצבת ב-PDF או Word, ושולחים בוואטסאפ או במייל.</p>
      <div class="btn-row" style="justify-content:center">
        <button class="btn btn-primary btn-lg" data-action="newQuote">${icon('plus')} הצעה חדשה</button>
        <button class="btn btn-lg" data-action="pickClientNew">${icon('users')} הצעה ללקוח קיים</button>
      </div>
    </div>
    ${
      recent.length
        ? `<div class="card"><h2>המשך עבודה</h2><div class="list">${recent
            .map((q) => {
              const c = calcQuote(st, q);
              return `<div class="row">
          <div class="row-thumb num" style="font-size:.8rem" aria-hidden="true">${esc(q.number)}</div>
          <div class="row-main"><strong>${esc(q.client.name || 'ללא שם')} <span class="badge badge-${q.status}">${STATUS[q.status]}</span></strong>
          <div class="muted">${[q.event.type, q.event.date ? fmtShortDate(q.event.date) : '', c.G ? c.G + ' סועדים' : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
          <div class="row-nums"><div><span>סה״כ</span><b class="num">${money(c.total)}</b></div></div>
          <button class="btn btn-brand" data-action="openQuote" data-id="${q.id}">המשך</button></div>`;
            })
            .join('')}</div></div>`
        : ''
    }`;
}

function stepClient() {
  const q = app.quote;
  const st = S();
  const cf = (k, label, type = 'text', extra = '') =>
    `<label class="field"><span>${label}</span><input type="${type}" data-key="c-${k}" data-input="client" data-field="${k}" value="${esc(q.client[k])}" ${extra}></label>`;
  return `
    <div class="card">
      <div class="card-head"><h2>${icon('users')} פרטי הלקוח</h2>
        ${st.clients.length ? `<button class="btn chef-only" data-action="pickClient">${icon('search')} בחירה ממאגר הלקוחות</button>` : ''}
      </div>
      ${q.clientId ? `<p class="small muted chef-only">${icon('check')} מקושר ללקוח במאגר. שינויים כאן יעודכנו גם במאגר.</p>` : ''}
      <div class="grid grid-2">
        ${cf('name', 'שם מלא', 'text', 'autocomplete="name"')}
        ${cf('phone', 'טלפון', 'tel', 'autocomplete="tel" inputmode="tel"')}
        ${cf('email', 'אימייל', 'email', 'autocomplete="email" inputmode="email"')}
        ${cf('address', 'כתובת', 'text')}
      </div>
    </div>
    <div class="card">
      <h2>${icon('cal')} פרטי האירוע</h2>
      <div class="field" style="margin-bottom:14px"><span class="field-label" id="evtype-l">סוג האירוע</span>
        <div class="chips" role="group" aria-labelledby="evtype-l">${EVENT_TYPES.map((t) => `<button type="button" class="chip" aria-pressed="${q.event.type === t}" data-action="eventType" data-type="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>
      <div class="grid grid-3">
        <label class="field"><span>תאריך</span><input type="date" data-key="e-date" data-input="event" data-field="date" value="${esc(q.event.date)}"></label>
        <label class="field"><span>שעה</span><input type="time" data-key="e-time" data-input="event" data-field="time" value="${esc(q.event.time)}"></label>
        <label class="field"><span>מיקום</span><input data-key="e-location" data-input="event" data-field="location" value="${esc(q.event.location)}"></label>
      </div>
      <div class="field" style="margin-top:14px"><span class="field-label" id="guests-l">מספר סועדים</span>
        ${stepper('guests', q.event.guests, 'guests-l', 10)}
      </div>
      <label class="field" style="margin-top:14px"><span>הערות לאירוע (אלרגיות, בקשות מיוחדות…)</span><textarea data-key="e-notes" data-input="event" data-field="notes" rows="3">${esc(q.event.notes)}</textarea></label>
    </div>`;
}

function stepper(name, value, labelId, step = 1, sm = false) {
  return `<div class="stepper ${sm ? 'sm' : ''}" role="group" aria-labelledby="${labelId}">
    <button type="button" data-action="stepper" data-name="${name}" data-delta="${step}" aria-label="הוספה">+</button>
    <input inputmode="numeric" pattern="[0-9]*" data-key="st-${name}" data-input="stepperInput" data-name="${name}" value="${esc(value)}" aria-labelledby="${labelId}">
    <button type="button" data-action="stepper" data-name="${name}" data-delta="-${step}" aria-label="הפחתה">−</button>
  </div>`;
}

function stepPackage() {
  const q = app.quote;
  const st = S();
  const pk = st.packages.filter((p) => p.active !== false);
  return `
    <p class="muted">בחרו חבילה כבסיס. אחר כך אפשר להוסיף מנות מעבר לחבילה.</p>
    <div class="pkg-grid">
      ${pk
        .map(
          (p) => `
        <button class="pkg-card" style="--pc:${esc(p.color)}" aria-pressed="${q.packageId === p.id}" data-action="choosePackage" data-id="${p.id}">
          <span class="pkg-check">${icon('check')}</span>
          <h3>${esc(p.name)}</h3>
          ${q.showPrices && p.price ? `<div class="pkg-price num">${money(p.price)} <small>לסועד + מע״מ</small></div>` : ''}
          <p class="muted small" style="margin:0">${esc(p.description || '')}</p>
          <div class="pkg-quotas">${quotaChips(p)}</div>
        </button>`
        )
        .join('')}
      <button class="pkg-card" aria-pressed="${!q.packageId}" data-action="choosePackage" data-id="">
        <span class="pkg-check">${icon('check')}</span>
        <h3>בחירה חופשית</h3>
        <p class="muted small" style="margin:0">בלי חבילה — כל מנה מתומחרת בנפרד (à la carte).</p>
      </button>
    </div>`;
}

function dishPriceLabel(d, c, selected) {
  const q = app.quote;
  if (!q.showPrices) return '';
  if (!Number(d.price) && (d.unit === 'unit' || !c.pkg || c.pkg.alaCarte)) return 'מחיר בהצעה';
  if (d.unit === 'unit') return `<span class="num">${money(d.price)}</span> ליחידה`;
  if (c.pkg && !c.pkg.alaCarte) {
    const qu = c.quotaUse[d.catId];
    if (qu) {
      if (selected) {
        const sec = c.sections.find((s) => s.cat.id === d.catId);
        const entry = sec?.dishes.find((x) => x.dish.id === d.id);
        if (entry?.included) return '<span class="incl">✓ כלול בחבילה</span>';
      } else if (qu.used < qu.quota) return '<span class="incl">כלול בחבילה</span>';
    }
    return d.price ? `תוספת <span class="num">${money(d.price)}</span> לסועד` : 'בתוספת תשלום';
  }
  return `<span class="num">${money(d.price)}</span> לסועד`;
}

function stepMenu() {
  const q = app.quote;
  const st = S();
  const c = calcQuote(st, q);
  const selected = new Set(q.items.map((i) => i.dishId));
  const filterTags = ['מומלץ השף', 'טבעוני', 'צמחוני', 'ללא גלוטן', 'דגים', 'בשרי', 'חלבי'];
  const only = c.pkg?.dishIds?.length ? new Set(c.pkg.dishIds) : null;
  const pass = (d) => app.menuFilter.every((t) => (d.tags || []).includes(t));
  const shown = (d) => d.active !== false && (!only || only.has(d.id) || selected.has(d.id));
  const cats = st.categories.filter((cat) => st.dishes.some((d) => d.catId === cat.id && shown(d)));
  const bar = cats
    .map((cat) => {
      const qu = c.quotaUse[cat.id];
      const n = q.items.filter((i) => findById(st.dishes, i.dishId)?.catId === cat.id).length;
      const label = qu ? `${n}/${qu.quota}` : n ? String(n) : '';
      return `<a href="#mc-${cat.id}" data-action="jumpCat" data-id="${cat.id}">${esc(cat.name)}${label ? ` <span class="q ${qu && n >= qu.quota ? 'full' : ''}">${label}</span>` : ''}</a>`;
    })
    .join('');
  const sections = cats
    .map((cat) => {
      const ds = st.dishes.filter((d) => d.catId === cat.id && shown(d) && (pass(d) || selected.has(d.id)));
      const qu = c.quotaUse[cat.id];
      const n = q.items.filter((i) => findById(st.dishes, i.dishId)?.catId === cat.id).length;
      let quotaTxt = '';
      if (qu) {
        const left = qu.quota - qu.used;
        quotaTxt =
          n > qu.quota
            ? `<span class="quota over">${n - qu.quota} מנות מעבר לחבילה (בתוספת תשלום)</span>`
            : left > 0
              ? `<span class="quota">נבחרו ${qu.used} מתוך ${qu.quota} — אפשר לבחור עוד ${left}</span>`
              : `<span class="quota full">✓ נבחרו כל ${qu.quota} המנות בחבילה</span>`;
      } else if (c.pkg && !c.pkg.alaCarte) quotaTxt = '<span class="quota">לא כלול בחבילה — בתוספת תשלום</span>';
      return `
      <section class="menu-cat" id="mc-${cat.id}" aria-labelledby="mch-${cat.id}">
        <div class="menu-cat-head"><h2 id="mch-${cat.id}">${esc(cat.name)}</h2>${quotaTxt}</div>
        ${ds.length ? `<div class="dish-grid">${ds.map((d) => dishCard(d, c, selected.has(d.id))).join('')}</div>` : '<p class="muted">אין מנות שמתאימות לסינון.</p>'}
      </section>`;
    })
    .join('');
  return `
    <div class="chips" role="group" aria-label="סינון מנות" style="margin-bottom:8px">
      ${filterTags.map((t) => `<button type="button" class="chip" aria-pressed="${app.menuFilter.includes(t)}" data-action="menuFilter" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}
    </div>
    <div class="cat-bar" aria-label="מעבר לקטגוריה">${bar}</div>
    ${sections || `<div class="card empty">${icon('book')}<p>עדיין אין מנות. הוסף מנות במסך הניהול.</p></div>`}
    ${c.pkg?.note ? `<div class="notice warn">${icon('bell')}<div>${esc(c.pkg.note)}</div></div>` : ''}`;
}

function dishCard(d, c, isSel) {
  const item = app.quote.items.find((i) => i.dishId === d.id);
  const tags = (d.tags || []).map((t) => `<span class="tag ${t === 'מומלץ השף' ? 'tag-star' : ''}">${t === 'מומלץ השף' ? '★ ' : ''}${esc(t)}</span>`).join('');
  return `
  <article class="dish-card ${isSel ? 'selected' : ''}">
    <button class="dish-toggle" data-action="toggleDish" data-id="${d.id}" aria-pressed="${isSel}" aria-label="${esc(d.name)}${isSel ? ' — נבחרה' : ''}">
      ${d.img ? `<img class="dish-img" src="${d.img}" alt="" loading="lazy">` : `<div class="dish-img" aria-hidden="true">${esc(d.name.trim()[0] || '')}</div>`}
      <div class="dish-body">
        <h3>${esc(d.name)}</h3>
        ${d.desc ? `<p>${esc(d.desc)}</p>` : ''}
        ${tags ? `<div>${tags}</div>` : ''}
        <div class="dish-price">${dishPriceLabel(d, c, isSel)}</div>
      </div>
      <span class="dish-mark" aria-hidden="true">${icon('check')}</span>
    </button>
    ${item?.note ? `<div class="dish-note">${icon('note')} ${esc(item.note)}</div>` : ''}
    ${
      isSel
        ? `<div class="dish-extra">
          ${d.unit === 'unit' ? `<span class="small" id="qty-${d.id}">כמות</span>${stepper('qty:' + d.id, item.qty || 1, 'qty-' + d.id, 1, true)}` : ''}
          <button class="btn btn-sm" data-action="dishNote" data-id="${d.id}">${icon('note')} ${item?.note ? 'עריכת הערה' : 'הערה'}</button>
        </div>`
        : ''
    }
  </article>`;
}

function stepExtras() {
  const q = app.quote;
  const st = S();
  const c = calcQuote(st, q);
  const rows = st.extras
    .map((e) => {
      const ex = q.extras.find((x) => x.extraId === e.id);
      const on = !!ex;
      const incl = c.pkg && (c.pkg.extraIds || []).includes(e.id);
      const priceTxt = q.showPrices ? (incl ? 'כלול בחבילה' : `${money(e.price)} ${EXTRA_UNIT_LABELS[e.unit]}`) : '';
      return `
      <div class="extra-row">
        <label class="switch"><input type="checkbox" data-change="toggleExtra" data-id="${e.id}" ${on ? 'checked' : ''}><span class="sr-only">${esc(e.name)}</span></label>
        <div class="row-main"><strong>${esc(e.name)}</strong><div class="muted small">${esc(e.desc || '')}${priceTxt ? ` · <span class="num">${priceTxt}</span>` : ''}</div></div>
        ${
          on && (e.unit === 'hour' || e.unit === 'unit' || e.unit === 'fixed')
            ? `<div class="extra-ctrl">
              <span id="exq-${e.id}">כמות</span>${stepper('exq:' + e.id, ex.qty || 1, 'exq-' + e.id, 1, true)}
              ${e.unit === 'hour' ? `<span id="exh-${e.id}">שעות</span>${stepper('exh:' + e.id, ex.hours ?? 5, 'exh-' + e.id, 1, true)}` : ''}
            </div>`
            : ''
        }
      </div>`;
    })
    .join('');
  const custom = (q.custom || [])
    .map(
      (it) => `
      <div class="extra-row">
        <div class="row-main" style="flex:2"><label class="field"><span>תיאור</span><input data-key="cu-n-${it.id}" data-input="custom" data-id="${it.id}" data-field="name" value="${esc(it.name)}"></label></div>
        ${moneyInput('', it.price, 'מחיר ללקוח', `data-key="cu-p-${it.id}" data-input="custom" data-id="${it.id}" data-field="price"`)}
        <div class="chef-only">${moneyInput('', it.cost, 'עלות לי', `data-key="cu-c-${it.id}" data-input="custom" data-id="${it.id}" data-field="cost"`)}</div>
        <button class="btn btn-ghost icon-btn" data-action="removeCustom" data-id="${it.id}" aria-label="הסרה">${icon('trash')}</button>
      </div>`
    )
    .join('');
  return `
    <div class="card">
      <h2>${icon('bell')} שירות ומעטפת</h2>
      <div class="list">${rows || '<p class="muted">אין פריטי מעטפת. אפשר להוסיף במסך הניהול.</p>'}</div>
    </div>
    <div class="card">
      <div class="card-head"><h2>פריטים נוספים להצעה הזו</h2><button class="btn btn-sm" data-action="addCustom">${icon('plus')} פריט</button></div>
      ${custom ? `<div class="list">${custom}</div>` : '<p class="muted">למשל: עוגה מיוחדת, ספק חיצוני, תוספת לילה.</p>'}
    </div>
    <div class="card chef-only">
      <h2>הנחה</h2>
      <div class="btn-row">
        <div class="seg" role="group" aria-label="סוג הנחה">
          <button type="button" aria-pressed="${q.discount.type === 'percent'}" data-action="discountType" data-type="percent">אחוזים %</button>
          <button type="button" aria-pressed="${q.discount.type === 'amount'}" data-action="discountType" data-type="amount">סכום ₪</button>
        </div>
        <label class="field" style="max-width:160px"><span class="sr-only">ערך ההנחה</span><input inputmode="decimal" data-key="disc" data-input="discount" value="${esc(q.discount.value || '')}" placeholder="0"></label>
      </div>
    </div>`;
}

function stepSummary() {
  const q = app.quote;
  const st = S();
  const c = calcQuote(st, q);
  const share = typeof navigator.share === 'function';
  return `
    <div class="summary-layout">
      <div>
        <div class="card chef-only chef-panel">
          <h2>${icon('chef')} נתוני שף <span class="small muted">(לא מוצג ללקוח)</span></h2>
          <div class="stat-grid" style="margin:0">
            <div class="stat"><span>עלות כוללת</span><strong class="num">${money(c.cost)}</strong></div>
            <div class="stat"><span>הכנסה לפני מע״מ</span><strong class="num">${money(c.net)}</strong></div>
            <div class="stat"><span>רווח</span><strong class="num ${marginCls(c.margin)}">${money(c.profit)}</strong></div>
            <div class="stat"><span>אחוז רווח</span><strong class="${marginCls(c.margin)}">${pct(c.margin)}</strong></div>
          </div>
        </div>
        <h2>תצוגה מקדימה של המסמך</h2>
        <div class="doc-preview" id="doc-preview"><div class="doc-preview-inner">${quoteDocHtml(st, q, c)}</div></div>
      </div>
      <aside class="summary-side">
        <div class="card">
          <h2>פירוט מחירים במסמך</h2>
          <div class="seg" role="group" aria-label="פירוט מחירים במסמך">
            <button type="button" aria-pressed="${q.docPrices === 'full'}" data-action="docPrices" data-mode="full">מלא</button>
            <button type="button" aria-pressed="${q.docPrices === 'total'}" data-action="docPrices" data-mode="total">סה״כ בלבד</button>
            <button type="button" aria-pressed="${q.docPrices === 'none'}" data-action="docPrices" data-mode="none">תפריט בלבד</button>
          </div>
        </div>
        <div class="card">
          <h2>יצירה ושליחה</h2>
          <div class="action-list">
            <button class="btn btn-primary btn-lg" data-action="makeDoc" data-kind="pdf">${icon('pdf')} מסמך PDF</button>
            <button class="btn btn-lg" data-action="makeDoc" data-kind="docx">${icon('word')} מסמך Word</button>
            <hr style="border:0;border-top:1px solid var(--line);width:100%">
            <button class="btn btn-wa" data-action="waText" ${q.client.phone ? '' : 'disabled'}>${icon('whatsapp')} הודעת וואטסאפ ללקוח</button>
            <button class="btn" data-action="mailText">${icon('mail')} מייל ללקוח</button>
            ${!q.client.phone ? '<p class="small muted">להודעת וואטסאפ צריך מספר טלפון בפרטי הלקוח.</p>' : ''}
            <p class="small muted">${share ? 'טיפ: אחרי יצירת המסמך לוחצים "שליחה", בוחרים וואטסאפ או דואר, והקובץ מצורף אוטומטית.' : 'אחרי יצירת המסמך אפשר להוריד אותו ולצרף להודעה.'}</p>
          </div>
        </div>
        <div class="card chef-only">
          <h2>סטטוס</h2>
          <div class="seg" role="group" aria-label="סטטוס ההצעה">
            ${Object.entries(STATUS).map(([k, l]) => `<button type="button" aria-pressed="${q.status === k}" data-action="setStatus" data-status="${k}">${l}</button>`).join('')}
          </div>
        </div>
      </aside>
    </div>`;
}

function sumbar() {
  const q = app.quote;
  const c = calcQuote(S(), q);
  const items = q.items.length;
  return `
  <div class="sumbar" role="region" aria-label="סיכום ההצעה" id="sumbar">
    <div class="s-items" aria-live="polite">
      <div class="s-item s-guests"><span>סועדים</span><strong>${c.G}</strong></div>
      <div class="s-item s-count"><span>מנות</span><strong>${items}</strong></div>
      ${
        q.showPrices
          ? `<div class="s-item"><span>לסועד <span class="vat">(כולל מע״מ)</span></span><strong class="num">${money(c.perPerson)}</strong></div>
             <div class="s-item"><span>סה״כ <span class="vat">כולל מע״מ</span></span><strong class="num">${money(c.total)}</strong></div>`
          : ''
      }
      <div class="s-item chef-only"><span>רווח</span><strong>${pct(c.margin)}</strong></div>
    </div>
    <div class="btn-row">
      ${app.step > 0 ? `<button class="btn" data-action="step" data-step="${app.step - 1}" aria-label="הקודם">${icon('arrowR')} <span class="lbl">הקודם</span></button>` : ''}
      ${app.step < STEPS.length - 1 ? `<button class="btn btn-brand" data-action="step" data-step="${app.step + 1}">הבא ${icon('arrowL')}</button>` : ''}
    </div>
  </div>`;
}

function refreshLive() {
  const bar = $('#sumbar');
  if (bar) bar.outerHTML = sumbar();
  if (app.view === 'builder' && app.step === 4) {
    const inner = $('.doc-preview-inner');
    if (inner) {
      inner.innerHTML = quoteDocHtml(S(), app.quote, calcQuote(S(), app.quote));
      fitPreview();
    }
  }
}

function fitPreview() {
  const box = $('#doc-preview');
  if (!box) return;
  const inner = $('.doc-preview-inner', box);
  const avail = box.clientWidth - 32;
  const scale = Math.min(1, avail / 794);
  inner.style.transform = `scale(${scale})`;
  inner.style.height = inner.firstElementChild.offsetHeight * scale + 'px';
  inner.style.marginInlineEnd = 0;
}

/* ============ פעולות על הצעות ============ */
function startQuote(client) {
  const st = S();
  const q = newQuote(st);
  q.id = uid();
  q.number = st.settings.nextQuoteNo++;
  q.createdAt = q.updatedAt = new Date().toISOString();
  if (client) {
    q.clientId = client.id;
    q.client = { name: client.name || '', phone: client.phone || '', email: client.email || '', address: client.address || '' };
  }
  st.quotes.push(q);
  app.quote = q;
  app.step = 0;
  app.view = 'builder';
  persist();
  render();
  window.scrollTo(0, 0);
}

/** שמירת הלקוח במאגר (חדש או עדכון) */
function syncClient(q = app.quote) {
  const st = S();
  const c = q.client;
  if (!c.name?.trim()) return;
  let rec = q.clientId && findById(st.clients, q.clientId);
  if (!rec) {
    rec = st.clients.find((x) => (c.phone && x.phone === c.phone) || (!c.phone && x.name === c.name));
  }
  if (!rec) {
    rec = { id: uid(), name: '', phone: '', email: '', address: '', notes: '', createdAt: new Date().toISOString() };
    st.clients.push(rec);
  }
  Object.assign(rec, { name: c.name, phone: c.phone, email: c.email, address: c.address });
  q.clientId = rec.id;
  persist();
}

function chooseClientModal(onPick) {
  const st = S();
  const list = [...st.clients].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
  openModal({
    title: 'בחירת לקוח',
    body: `
      <div class="search"><label class="sr-only" for="pick-search">חיפוש</label>${icon('search')}<input id="pick-search" placeholder="חיפוש לקוח…" data-input="pickFilter"></div>
      <div class="list" id="pick-list">${list
        .map(
          (c) => `<div class="row" data-name="${esc((c.name + ' ' + (c.phone || '')).toLowerCase())}">${thumb('', c.name)}<div class="row-main"><strong>${esc(c.name)}</strong><div class="muted">${esc(c.phone || '')}</div></div><button type="button" class="btn btn-brand btn-sm" data-action="pickClientDo" data-id="${c.id}">בחירה</button></div>`
        )
        .join('') || '<p class="muted">אין לקוחות במאגר.</p>'}</div>`,
    foot: `<button type="button" class="btn" data-action="closeModal">ביטול</button>`,
  });
  app.draft.pick = onPick;
}

/* ============ עריכת פריטים בניהול ============ */
function dishModal(id, catId) {
  const st = S();
  const d = id ? findById(st.dishes, id) : { name: '', desc: '', img: '', cost: '', price: '', unit: 'person', tags: [], active: true, catId: catId || st.categories[0]?.id };
  if (!st.categories.length) {
    toast('צריך קודם להוסיף קטגוריה', true);
    return catModal();
  }
  app.draft = { img: d.img || '', tags: [...(d.tags || [])] };
  const target = st.settings.targetMargin || 60;
  openModal({
    title: id ? 'עריכת מנה' : 'מנה חדשה',
    body: `
      <label class="field"><span>שם המנה *</span><input name="name" required value="${esc(d.name)}"></label>
      <label class="field"><span>קטגוריה</span><select name="catId">${st.categories.map((c) => `<option value="${c.id}" ${c.id === d.catId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>תיאור (יופיע ללקוח)</span><textarea name="desc" rows="2">${esc(d.desc)}</textarea></label>
      <div class="field"><span class="field-label">תמונה</span>
        <div class="img-drop">
          <span id="dish-img-prev">${app.draft.img ? `<img class="img-prev" src="${app.draft.img}" alt="תמונת המנה">` : `<div class="img-prev" aria-hidden="true">${icon('image')}</div>`}</span>
          <label class="btn">${icon('upload')} צילום / בחירה<input type="file" accept="image/*" data-change="dishImg" class="sr-only"></label>
          <button type="button" class="btn btn-ghost" data-action="clearDishImg">הסרה</button>
        </div>
      </div>
      <label class="field"><span>תמחור</span><select name="unit">${Object.entries(UNIT_LABELS).map(([k, l]) => `<option value="${k}" ${d.unit === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="grid grid-2">
        ${moneyInput('cost', d.cost, 'עלות לי (חומרי גלם + עבודה)', 'data-input="dishCalc"')}
        ${moneyInput('price', d.price, 'מחיר ללקוח (לפני מע״מ)', 'data-input="dishCalc"')}
      </div>
      <div class="notice" id="dish-margin" aria-live="polite"></div>
      <div class="field"><span class="field-label" id="tags-l">תגיות</span>
        <div class="chips" role="group" aria-labelledby="tags-l">${TAGS.map((t) => `<button type="button" class="chip" aria-pressed="${app.draft.tags.includes(t)}" data-action="toggleTag" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>
      <label class="switch"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}><span>מוצגת ללקוחות</span></label>`,
    onSubmit: (fd) => {
      const name = fd.get('name').trim();
      if (!name) {
        toast('נא להזין שם מנה', true);
        return false;
      }
      const data = {
        name,
        catId: fd.get('catId'),
        desc: fd.get('desc').trim(),
        unit: fd.get('unit'),
        cost: num(fd.get('cost')),
        price: num(fd.get('price')),
        active: fd.get('active') === 'on',
        img: app.draft.img,
        tags: app.draft.tags,
      };
      if (id) Object.assign(d, data);
      else st.dishes.push({ id: uid(), ...data });
      persist();
      render();
      toast('המנה נשמרה');
    },
  });
  updateDishMargin(target);
}

function updateDishMargin() {
  const box = $('#dish-margin');
  if (!box) return;
  const form = box.closest('form');
  const cost = num(form.cost.value);
  const price = num(form.price.value);
  const target = S().settings.targetMargin || 60;
  if (!cost && !price) {
    box.innerHTML = `${icon('wand')} הזן עלות ואקבל ממני המלצת מחיר לפי רווח של ${target}%.`;
    return;
  }
  const m = marginOf(cost, price);
  const sug = cost ? suggestPrice(cost, target) : 0;
  box.innerHTML = `${icon('wand')}<div>${price ? `רווח: <strong class="${marginCls(m)}">${pct(m)}</strong> (${money(price - cost)} למנה). ` : ''}${
    sug ? `מחיר מומלץ לרווח של ${target}%: <strong>${money(sug)}</strong> <button type="button" class="btn btn-sm" data-action="applySuggest" data-val="${sug}">החלה</button>` : ''
  }</div>`;
}

function catModal(id) {
  const st = S();
  const c = id ? findById(st.categories, id) : { name: '' };
  const ideas = ['קבלת פנים', 'ראשונות', 'סלטים', 'עיקריות', 'תוספות', 'קינוחים', 'שתייה ובר', 'עמדות שף', 'בר מתוקים', 'ילדים'].filter(
    (n) => !st.categories.some((x) => x.name === n)
  );
  openModal({
    title: id ? 'שינוי שם קטגוריה' : 'קטגוריה חדשה',
    body: `<label class="field"><span>שם הקטגוריה</span><input name="name" id="cat-name" value="${esc(c.name)}" required></label>
      ${!id && ideas.length ? `<div class="chips">${ideas.map((n) => `<button type="button" class="chip" data-action="fillInput" data-target="cat-name" data-val="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}`,
    onSubmit: (fd) => {
      const name = fd.get('name').trim();
      if (!name) return false;
      if (id) c.name = name;
      else st.categories.push({ id: uid(), name });
      persist();
      render();
    },
  });
}

function packageModal(id) {
  const st = S();
  const p = id
    ? findById(st.packages, id)
    : { name: '', description: '', price: '', quotas: {}, extraIds: [], color: st.settings.brandColor, active: true };
  openModal({
    title: id ? `עריכת חבילת ${esc(p.name)}` : 'חבילה חדשה',
    body: `
      <label class="field"><span>שם החבילה *</span><input name="name" id="pkg-name" value="${esc(p.name)}" required></label>
      <div class="chips" aria-label="רעיונות לשמות">${PACKAGE_NAME_IDEAS.map((n) => `<button type="button" class="chip" data-action="fillInput" data-target="pkg-name" data-val="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <label class="field"><span>תיאור קצר ללקוח</span><textarea name="description" rows="2">${esc(p.description)}</textarea></label>
      <label class="field"><span>הערה בתחתית התפריט (אופציונלי)</span><textarea name="note" rows="2" placeholder="למשל: חשוב לעדכן על סועדים עם רגישויות">${esc(p.note || '')}</textarea></label>
      <div class="grid grid-2">
        ${moneyInput('price', p.price, 'מחיר לסועד (לפני מע״מ)', 'data-input="pkgCalc"')}
        <label class="field"><span>צבע החבילה</span><input type="color" name="color" value="${esc(p.color || '#B08D57')}"></label>
      </div>
      <fieldset class="field" style="border:1px solid var(--line);border-radius:12px;padding:12px">
        <legend class="field-label">כמה מנות הלקוח בוחר מכל קטגוריה</legend>
        ${st.categories
          .map(
            (c) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:4px 0">
            <label for="pq-${c.id}">${esc(c.name)}</label>
            <input id="pq-${c.id}" name="q_${c.id}" type="number" min="0" max="30" inputmode="numeric" value="${p.quotas?.[c.id] || 0}" style="width:90px;text-align:center" data-input="pkgCalc">
          </div>`
          )
          .join('')}
      </fieldset>
      <details class="pkg-dishes" ${p.dishIds?.length ? 'open' : ''}>
        <summary class="field-label">מנות בחבילה ${p.dishIds?.length ? `(${p.dishIds.length} נבחרו)` : '(כל המנות)'}</summary>
        <p class="small muted">מסמנים אילו מנות יוצגו ללקוח כשהוא בוחר בחבילה הזו. אם לא מסמנים אף מנה, יוצגו כל המנות.</p>
        ${st.categories
          .map((c) => {
            const ds = st.dishes.filter((d) => d.catId === c.id);
            if (!ds.length) return '';
            return `<div class="pkg-dish-cat"><strong>${esc(c.name)}</strong>${ds
              .map((d) => `<label class="check"><input type="checkbox" name="d_${d.id}" data-input="pkgCalc" ${(p.dishIds || []).includes(d.id) ? 'checked' : ''}> ${esc(d.name)}</label>`)
              .join('')}</div>`;
          })
          .join('')}
      </details>
      ${
        st.extras.length
          ? `<fieldset class="field" style="border:1px solid var(--line);border-radius:12px;padding:12px"><legend class="field-label">שירותים שכלולים בחבילה</legend>
        ${st.extras.map((e) => `<label class="check"><input type="checkbox" name="ex_${e.id}" ${(p.extraIds || []).includes(e.id) ? 'checked' : ''}> ${esc(e.name)}</label>`).join('')}</fieldset>`
          : ''
      }
      <div class="notice" id="pkg-est" aria-live="polite"></div>
      <label class="switch"><input type="checkbox" name="active" ${p.active !== false ? 'checked' : ''}><span>מוצגת ללקוחות</span></label>`,
    foot: `<button class="btn btn-primary btn-lg" type="submit">${icon('check')} שמירה</button>
      ${id ? `<button type="button" class="btn btn-danger btn-lg" data-action="deletePackage" data-id="${id}">${icon('trash')} מחיקה</button>` : ''}
      <button type="button" class="btn btn-lg" data-action="closeModal">ביטול</button>`,
    onSubmit: (fd) => {
      const name = fd.get('name').trim();
      if (!name) {
        toast('נא להזין שם לחבילה', true);
        return false;
      }
      const quotas = {};
      for (const c of st.categories) {
        const v = Math.max(0, Math.round(num(fd.get('q_' + c.id))));
        if (v) quotas[c.id] = v;
      }
      const data = {
        name,
        description: fd.get('description').trim(),
        note: fd.get('note').trim(),
        price: num(fd.get('price')),
        color: fd.get('color'),
        quotas,
        extraIds: st.extras.filter((e) => fd.get('ex_' + e.id) === 'on').map((e) => e.id),
        dishIds: st.dishes.filter((d) => fd.get('d_' + d.id) === 'on').map((d) => d.id),
        active: fd.get('active') === 'on',
      };
      if (id) Object.assign(p, data);
      else st.packages.push({ id: uid(), ...data });
      persist();
      render();
      toast('החבילה נשמרה');
    },
  });
  updatePkgEstimate();
}

function updatePkgEstimate() {
  const box = $('#pkg-est');
  if (!box) return;
  const form = box.closest('form');
  const st = S();
  const quotas = {};
  for (const c of st.categories) quotas[c.id] = num(form['q_' + c.id]?.value);
  const dishIds = st.dishes.filter((d) => form['d_' + d.id]?.checked).map((d) => d.id);
  const est = estimatePackageCost(st, { quotas, dishIds });
  const price = num(form.price.value);
  const target = st.settings.targetMargin || 60;
  const sug = est ? suggestPrice(est, target) : 0;
  box.innerHTML = `${icon('wand')}<div>עלות מזון משוערת לסועד: <strong>${money(est)}</strong> (לפי ממוצע המנות בכל קטגוריה).
    ${price ? ` רווח משוער: <strong class="${marginCls(marginOf(est, price))}">${pct(marginOf(est, price))}</strong>.` : ''}
    ${sug ? `<br>מחיר מומלץ לרווח של ${target}%: <strong>${money(sug)}</strong> <button type="button" class="btn btn-sm" data-action="applySuggest" data-val="${sug}">החלה</button>` : ''}</div>`;
}

function extraModal(id) {
  const st = S();
  const e = id ? findById(st.extras, id) : { name: '', desc: '', cost: '', price: '', unit: 'fixed' };
  openModal({
    title: id ? 'עריכת פריט מעטפת' : 'פריט מעטפת חדש',
    body: `
      <label class="field"><span>שם *</span><input name="name" value="${esc(e.name)}" required></label>
      <label class="field"><span>תיאור</span><input name="desc" value="${esc(e.desc)}"></label>
      <label class="field"><span>אופן תמחור</span><select name="unit">${Object.entries(EXTRA_UNIT_LABELS).map(([k, l]) => `<option value="${k}" ${e.unit === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="grid grid-2">${moneyInput('cost', e.cost, 'עלות לי')}${moneyInput('price', e.price, 'מחיר ללקוח (לפני מע״מ)')}</div>`,
    onSubmit: (fd) => {
      const name = fd.get('name').trim();
      if (!name) return false;
      const data = { name, desc: fd.get('desc').trim(), unit: fd.get('unit'), cost: num(fd.get('cost')), price: num(fd.get('price')) };
      if (id) Object.assign(e, data);
      else st.extras.push({ id: uid(), ...data });
      persist();
      render();
    },
  });
}

function clientModal(id) {
  const st = S();
  const c = id ? findById(st.clients, id) : { name: '', phone: '', email: '', address: '', notes: '' };
  const qs = id ? clientQuotes(id) : [];
  openModal({
    title: id ? esc(c.name) : 'לקוח חדש',
    body: `
      <label class="field"><span>שם מלא *</span><input name="name" value="${esc(c.name)}" required autocomplete="name"></label>
      <div class="grid grid-2">
        <label class="field"><span>טלפון</span><input name="phone" type="tel" inputmode="tel" value="${esc(c.phone)}"></label>
        <label class="field"><span>אימייל</span><input name="email" type="email" inputmode="email" value="${esc(c.email)}"></label>
      </div>
      <label class="field"><span>כתובת</span><input name="address" value="${esc(c.address)}"></label>
      <label class="field"><span>הערות (העדפות, אלרגיות, היסטוריה)</span><textarea name="notes" rows="3">${esc(c.notes)}</textarea></label>
      ${
        qs.length
          ? `<div><h3>היסטוריית הצעות</h3><div class="list">${qs
              .map((q) => {
                const cc = calcQuote(st, q);
                return `<div class="row"><div class="row-main"><strong>הצעה ${esc(q.number)} <span class="badge badge-${q.status}">${STATUS[q.status]}</span></strong><div class="muted">${[q.event.type, fmtShortDate(q.event.date)].filter(Boolean).map(esc).join(' · ')} · ${money(cc.total)}</div></div><button type="button" class="btn btn-sm" data-action="openQuote" data-id="${q.id}">פתיחה</button></div>`;
              })
              .join('')}</div></div>`
          : ''
      }`,
    onSubmit: (fd) => {
      const name = fd.get('name').trim();
      if (!name) {
        toast('נא להזין שם', true);
        return false;
      }
      const data = { name, phone: fd.get('phone').trim(), email: fd.get('email').trim(), address: fd.get('address').trim(), notes: fd.get('notes').trim() };
      if (id) {
        Object.assign(c, data);
        for (const q of qs) Object.assign(q.client, { name: data.name, phone: data.phone, email: data.email, address: data.address });
      } else st.clients.push({ id: uid(), createdAt: new Date().toISOString(), ...data });
      persist();
      render();
      toast('הלקוח נשמר');
    },
  });
}

function accessibilityModal() {
  const scales = [
    [0.9, 'קטן'],
    [1, 'רגיל'],
    [1.15, 'גדול'],
    [1.3, 'גדול מאוד'],
  ];
  openModal({
    title: 'תצוגה ונגישות',
    body: `
      <div class="field"><span class="field-label" id="fs-l">גודל טקסט</span>
        <div class="seg" role="group" aria-labelledby="fs-l">${scales.map(([v, l]) => `<button type="button" aria-pressed="${prefs.scale === v}" data-action="pref" data-k="scale" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><span class="field-label" id="th-l">ערכת צבעים</span>
        <div class="seg" role="group" aria-labelledby="th-l">${[['auto', 'אוטומטי'], ['light', 'בהיר'], ['dark', 'כהה']].map(([v, l]) => `<button type="button" aria-pressed="${prefs.theme === v}" data-action="pref" data-k="theme" data-v="${v}">${l}</button>`).join('')}</div></div>
      <label class="switch"><input type="checkbox" data-change="prefContrast" ${prefs.contrast ? 'checked' : ''}><span>ניגודיות גבוהה</span></label>
      <label class="switch"><input type="checkbox" data-change="prefMotion" ${prefs.motion ? 'checked' : ''}><span>אנימציות</span></label>`,
    foot: `<button type="button" class="btn btn-primary btn-lg" data-action="closeModal">סיום</button>`,
  });
}

/* ============ מסמכים ושליחה ============ */
async function makeDocument(kind, btn) {
  const q = app.quote;
  const st = S();
  syncClient();
  const c = calcQuote(st, q);
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `${icon('file')} מכין את המסמך…`;
  try {
    q.updatedAt = new Date().toISOString();
    const file = kind === 'pdf' ? await makePdf(st, q, c) : await makeDocx(st, q, c);
    app.lastFile = file;
    persist();
    fileReadyModal(file);
  } catch (e) {
    console.error(e);
    toast('שגיאה ביצירת המסמך: ' + (e.message || e), true);
  } finally {
    btn.disabled = false;
    btn.innerHTML = orig;
  }
}

function fileReadyModal(file) {
  const q = app.quote;
  const canShare = canShareFiles(file);
  const kb = Math.round(file.size / 1024);
  openModal({
    title: 'המסמך מוכן',
    body: `
      <div class="notice">${icon(file.name.endsWith('.pdf') ? 'pdf' : 'word')}<div><strong>${esc(file.name)}</strong><div class="muted small">${kb} KB</div></div></div>
      ${canShare ? `<button type="button" class="btn btn-wa btn-lg" data-action="shareFile">${icon('share')} שליחה בוואטסאפ / מייל עם הקובץ</button><p class="small muted" style="margin:0">ייפתח חלון השיתוף של המכשיר. בוחרים וואטסאפ, דואר או כל אפליקציה אחרת, והקובץ מצורף.</p>` : ''}
      ${
        IN_ARTIFACT
          ? `<button type="button" class="btn btn-wa btn-lg" data-action="downloadFile">${icon('share')} שמירה ושליחה של הקובץ</button><p class="small muted" style="margin:0">באפליקציית Claude ייפתח חלון השיתוף, ושם בוחרים וואטסאפ, דואר או "שמירה בקבצים". בדפדפן הקובץ יורד, ואז מצרפים אותו להודעה.</p>`
          : `<button type="button" class="btn btn-lg" data-action="downloadFile">${icon('download')} ${canShare ? 'שמירה לקבצים / הורדה' : 'הורדת הקובץ'}</button>`
      }
      <div class="btn-row">
        <button type="button" class="btn" data-action="waText" ${q.client.phone ? '' : 'disabled'}>${icon('whatsapp')} הודעת וואטסאפ</button>
        <button type="button" class="btn" data-action="mailText">${icon('mail')} מייל</button>
      </div>
      ${!canShare && !IN_ARTIFACT ? '<p class="small muted">בדפדפן הזה אי אפשר לצרף את הקובץ אוטומטית. הורד אותו וצרף אותו להודעה.</p>' : ''}`,
    foot: `<button type="button" class="btn" data-action="closeModal">סגירה</button>`,
  });
}

async function saveFile(file) {
  try {
    const ok = await downloadFile(file);
    if (ok && IN_ARTIFACT) toast('הקובץ נשמר');
    return ok;
  } catch (e) {
    toast(e.message || 'השמירה נכשלה', true);
    return false;
  }
}

function markSent() {
  const q = app.quote;
  if (q && q.status === 'draft') {
    q.status = 'sent';
    touch(q);
  }
}

/* ============ טיפול באירועים ============ */
const actions = {
  closeModal: () => closeModal(),
  go: (el) => {
    app.view = el.dataset.view;
    render();
    window.scrollTo(0, 0);
  },
  adminTab: (el) => {
    app.adminTab = el.dataset.tab;
    render();
  },
  accessibility: () => accessibilityModal(),
  pref: (el) => {
    const k = el.dataset.k;
    prefs[k] = k === 'scale' ? Number(el.dataset.v) : el.dataset.v;
    applyPrefs();
    accessibilityModal();
    render();
  },
  enterClientMode: () => {
    app.clientMode = true;
    render();
    toast('מצב לקוח פעיל — עלויות ורווחים מוסתרים');
  },
  exitClientMode: () => {
    const pin = S().settings.pin;
    if (!pin) {
      app.clientMode = false;
      render();
      return;
    }
    openModal({
      title: 'יציאה ממצב לקוח',
      body: `<label class="field"><span>הקלד קוד</span><input name="pin" class="pin-input" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6" type="password"></label>`,
      foot: `<button class="btn btn-primary btn-lg" type="submit">כניסה</button><button type="button" class="btn btn-lg" data-action="closeModal">ביטול</button>`,
      onSubmit: (fd) => {
        if (fd.get('pin') === pin) {
          app.clientMode = false;
          render();
        } else {
          toast('קוד שגוי', true);
          return false;
        }
      },
    });
  },

  // ניהול
  clearSample: async () => {
    if (!(await confirmDialog('למחוק את המנות, החבילות ופריטי המעטפת לדוגמה? תפריט הפרימיום, הלקוחות וההצעות יישארו.'))) return;
    const st = S();
    st.dishes = st.dishes.filter((d) => d.premium);
    st.packages = st.packages.filter((p) => p.premium);
    st.categories = st.categories.filter((c) => st.dishes.some((d) => d.catId === c.id));
    st.extras = [];
    st.settings.sampleData = false;
    persist();
    render();
  },
  keepSample: () => {
    S().settings.sampleData = false;
    persist();
    render();
  },
  editDish: (el) => dishModal(el.dataset.id, el.dataset.cat),
  dupDish: (el) => {
    const st = S();
    const d = findById(st.dishes, el.dataset.id);
    const copy = { ...structuredClone(d), id: uid(), name: d.name + ' (עותק)' };
    st.dishes.splice(st.dishes.indexOf(d) + 1, 0, copy);
    persist();
    render();
  },
  deleteDish: async (el) => {
    const st = S();
    const d = findById(st.dishes, el.dataset.id);
    if (!(await confirmDialog(`למחוק את "${esc(d.name)}"?`))) return;
    st.dishes = st.dishes.filter((x) => x !== d);
    persist();
    render();
  },
  editCat: (el) => catModal(el.dataset.id),
  moveCat: (el) => {
    const arr = S().categories;
    const i = arr.findIndex((c) => c.id === el.dataset.id);
    const j = i + Number(el.dataset.dir);
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    persist();
    render();
  },
  deleteCat: async (el) => {
    const st = S();
    const c = findById(st.categories, el.dataset.id);
    const n = st.dishes.filter((d) => d.catId === c.id).length;
    if (!(await confirmDialog(`למחוק את הקטגוריה "${esc(c.name)}"${n ? ` ואת ${n} המנות שבה` : ''}?`))) return;
    st.categories = st.categories.filter((x) => x !== c);
    st.dishes = st.dishes.filter((d) => d.catId !== c.id);
    persist();
    render();
  },
  fillInput: (el) => {
    const inp = document.getElementById(el.dataset.target);
    inp.value = el.dataset.val;
    inp.focus();
  },
  toggleTag: (el) => {
    const t = el.dataset.tag;
    const tags = app.draft.tags;
    const i = tags.indexOf(t);
    if (i >= 0) tags.splice(i, 1);
    else tags.push(t);
    el.setAttribute('aria-pressed', i < 0);
  },
  clearDishImg: () => {
    app.draft.img = '';
    $('#dish-img-prev').innerHTML = `<div class="img-prev" aria-hidden="true">${icon('image')}</div>`;
  },
  applySuggest: (el) => {
    const form = el.closest('form');
    form.price.value = el.dataset.val;
    if ($('#dish-margin')) updateDishMargin();
    if ($('#pkg-est')) updatePkgEstimate();
  },
  editPackage: (el) => packageModal(el.dataset.id),
  deletePackage: async (el) => {
    const st = S();
    const p = findById(st.packages, el.dataset.id);
    if (!(await confirmDialog(`למחוק את חבילת "${esc(p.name)}"?`))) return;
    st.packages = st.packages.filter((x) => x !== p);
    for (const q of st.quotes) if (q.packageId === p.id) q.packageId = null;
    persist();
    render();
  },
  addIdea: (el) => {
    const st = S();
    const p = ideaToPackage(PACKAGE_IDEAS[+el.dataset.idx], st.categories);
    st.packages.push(p);
    persist();
    render();
    toast(`חבילת "${p.name}" נוספה — אפשר לערוך אותה`);
  },
  editExtra: (el) => extraModal(el.dataset.id),
  deleteExtra: async (el) => {
    const st = S();
    const e = findById(st.extras, el.dataset.id);
    if (!(await confirmDialog(`למחוק את "${esc(e.name)}"?`))) return;
    st.extras = st.extras.filter((x) => x !== e);
    persist();
    render();
  },
  editClient: (el) => clientModal(el.dataset.id),
  deleteClient: async (el) => {
    const st = S();
    const c = findById(st.clients, el.dataset.id);
    if (!(await confirmDialog(`למחוק את "${esc(c.name)}" מהמאגר? ההצעות שלו יישארו.`))) return;
    st.clients = st.clients.filter((x) => x !== c);
    for (const q of st.quotes) if (q.clientId === c.id) q.clientId = null;
    persist();
    render();
  },
  newQuoteFor: (el) => startQuote(findById(S().clients, el.dataset.id)),
  quoteFilter: (el) => {
    app.quoteStatus = el.dataset.status;
    render();
  },
  openQuote: (el) => {
    const q = findById(S().quotes, el.dataset.id);
    if (!q) return;
    closeModal();
    app.quote = q;
    app.step = 0;
    app.view = 'builder';
    render();
    window.scrollTo(0, 0);
  },
  dupQuote: (el) => {
    const st = S();
    const src = findById(st.quotes, el.dataset.id);
    const q = structuredClone(src);
    q.id = uid();
    q.number = st.settings.nextQuoteNo++;
    q.status = 'draft';
    q.createdAt = q.updatedAt = new Date().toISOString();
    st.quotes.push(q);
    persist();
    render();
    toast(`נוצרה הצעה ${q.number} — עותק של ${src.number}`);
  },
  deleteQuote: async (el) => {
    const st = S();
    const q = findById(st.quotes, el.dataset.id);
    if (!(await confirmDialog(`למחוק את הצעה ${esc(q.number)}?`))) return;
    st.quotes = st.quotes.filter((x) => x !== q);
    if (app.quote === q) app.quote = null;
    persist();
    render();
  },
  brandColor: (el) => {
    S().settings.brandColor = el.dataset.color;
    applyBrand();
    persist();
    render();
  },
  removeLogo: () => {
    S().settings.logo = '';
    persist();
    render();
  },
  backup: async () => {
    const st = S();
    st.settings.lastBackup = new Date().toISOString();
    await saveNow(st);
    const file = new File([JSON.stringify(st)], `גיבוי-תפריט-השף-${todayIso()}.json`, { type: 'application/json' });
    if (canShareFiles(file)) {
      try {
        await shareFile(file, 'גיבוי נתוני תפריט השף');
      } catch (e) {
        if (e.name !== 'AbortError') await saveFile(file);
      }
    } else await saveFile(file);
    render();
  },
  resetEmpty: async () => {
    if (!(await confirmDialog('למחוק את כל הנתונים במכשיר (כולל לקוחות והצעות)? מומלץ לגבות קודם.', 'מחיקת הכל'))) return;
    const keep = S().settings;
    app.state = freshState();
    app.state.settings.business = keep.business;
    app.state.settings.logo = keep.logo;
    app.quote = null;
    persist();
    render();
  },
  resetSample: async () => {
    if (!(await confirmDialog('להחליף את כל הנתונים בנתוני הדוגמה? לקוחות והצעות יימחקו.', 'טעינה'))) return;
    const keep = S().settings;
    app.state = sampleState();
    app.state.settings.business = keep.business;
    app.state.settings.logo = keep.logo;
    app.quote = null;
    persist();
    render();
  },

  // בונה
  newQuote: () => startQuote(),
  pickClientNew: () =>
    S().clients.length ? chooseClientModal((c) => startQuote(c)) : (toast('אין עדיין לקוחות במאגר'), startQuote()),
  pickClient: () =>
    chooseClientModal((c) => {
      const q = app.quote;
      q.clientId = c.id;
      q.client = { name: c.name || '', phone: c.phone || '', email: c.email || '', address: c.address || '' };
      touch();
      render();
    }),
  pickClientDo: (el) => {
    const c = findById(S().clients, el.dataset.id);
    const fn = app.draft.pick;
    closeModal();
    fn?.(c);
  },
  closeQuote: () => {
    syncClient();
    app.quote = null;
    render();
  },
  step: (el) => {
    if (app.step === 0) syncClient();
    app.step = Number(el.dataset.step);
    render();
    window.scrollTo({ top: 0, behavior: prefs.motion ? 'smooth' : 'auto' });
  },
  eventType: (el) => {
    const q = app.quote;
    q.event.type = q.event.type === el.dataset.type ? '' : el.dataset.type;
    touch();
    render();
  },
  stepper: (el) => {
    applyStepper(el.dataset.name, null, Number(el.dataset.delta));
    render();
  },
  choosePackage: (el) => {
    app.quote.packageId = el.dataset.id || null;
    touch();
    render();
  },
  jumpCat: (el, ev) => {
    ev.preventDefault();
    document.getElementById('mc-' + el.dataset.id)?.scrollIntoView({ behavior: prefs.motion ? 'smooth' : 'auto' });
  },
  menuFilter: (el) => {
    const t = el.dataset.tag;
    const i = app.menuFilter.indexOf(t);
    if (i >= 0) app.menuFilter.splice(i, 1);
    else app.menuFilter.push(t);
    render();
  },
  toggleDish: (el) => {
    const q = app.quote;
    const id = el.dataset.id;
    const i = q.items.findIndex((x) => x.dishId === id);
    if (i >= 0) q.items.splice(i, 1);
    else q.items.push({ dishId: id, qty: 1, note: '' });
    touch();
    render();
  },
  dishNote: (el) => {
    const it = app.quote.items.find((x) => x.dishId === el.dataset.id);
    const d = findById(S().dishes, el.dataset.id);
    openModal({
      title: `הערה — ${esc(d.name)}`,
      body: `<label class="field"><span>הערה (תופיע במסמך)</span><textarea name="note" rows="3" placeholder="למשל: בלי בצל, 5 מנות טבעוניות">${esc(it.note)}</textarea></label>`,
      onSubmit: (fd) => {
        it.note = fd.get('note').trim();
        touch();
        render();
      },
    });
  },
  addCustom: () => {
    const q = app.quote;
    q.custom = q.custom || [];
    q.custom.push({ id: uid(), name: '', price: 0, cost: 0 });
    touch();
    render();
  },
  removeCustom: (el) => {
    const q = app.quote;
    q.custom = q.custom.filter((x) => x.id !== el.dataset.id);
    touch();
    render();
  },
  discountType: (el) => {
    app.quote.discount.type = el.dataset.type;
    touch();
    render();
  },
  docPrices: (el) => {
    app.quote.docPrices = el.dataset.mode;
    touch();
    render();
  },
  setStatus: (el) => {
    app.quote.status = el.dataset.status;
    touch();
    render();
  },
  makeDoc: (el) => makeDocument(el.dataset.kind, el),
  shareFile: async () => {
    const f = app.lastFile;
    if (!f) return;
    try {
      await shareFile(f, shareMessage(S(), app.quote, calcQuote(S(), app.quote)));
      markSent();
      closeModal();
      render();
    } catch (e) {
      if (e.name !== 'AbortError') toast('השיתוף נכשל — נסה להוריד את הקובץ', true);
    }
  },
  downloadFile: async () => {
    if (!app.lastFile) return;
    if ((await saveFile(app.lastFile)) && IN_ARTIFACT) markSent();
  },
  waText: () => {
    const q = app.quote;
    if (!q.client.phone) return toast('חסר מספר טלפון ללקוח', true);
    const msg = shareMessage(S(), q, calcQuote(S(), q));
    openExternal(whatsappUrl(q.client.phone, msg));
    markSent();
  },
  mailText: () => {
    const q = app.quote;
    const msg = shareMessage(S(), q, calcQuote(S(), q));
    location.href = mailtoUrl(q.client.email, `${quoteTitle(q)} | ${S().settings.business.name}`, msg);
    markSent();
  },
};

function applyStepper(name, value, delta = 0) {
  const q = app.quote;
  const clamp = (v, min = 0, max = 100000) => Math.max(min, Math.min(max, Math.round(v)));
  const get = (cur) => (value != null ? num(value, cur) : cur + delta);
  if (name === 'guests') {
    q.event.guests = clamp(get(num(q.event.guests)), 0);
  } else if (name.startsWith('qty:')) {
    const it = q.items.find((x) => x.dishId === name.slice(4));
    if (it) it.qty = clamp(get(num(it.qty, 1)), 1);
  } else if (name.startsWith('exq:')) {
    const ex = q.extras.find((x) => x.extraId === name.slice(4));
    if (ex) ex.qty = clamp(get(num(ex.qty, 1)), 1);
  } else if (name.startsWith('exh:')) {
    const ex = q.extras.find((x) => x.extraId === name.slice(4));
    if (ex) ex.hours = clamp(get(num(ex.hours, 5)), 0, 48);
  }
  touch();
}

const inputs = {
  searchDishes: (el) => {
    app.search.dishes = el.value;
    render();
  },
  searchClients: (el) => {
    app.search.clients = el.value;
    render();
  },
  searchQuotes: (el) => {
    app.search.quotes = el.value;
    render();
  },
  pickFilter: (el) => {
    const v = el.value.trim().toLowerCase();
    for (const r of $$('#pick-list .row')) r.hidden = v && !r.dataset.name.includes(v);
  },
  biz: (el) => {
    S().settings.business[el.dataset.field] = el.value;
    persist();
    const b = S().settings.business;
    const tb = $('.brand-text');
    if (tb) tb.innerHTML = `<strong>${esc(b.name)}</strong><small>${esc(b.tagline || '')}</small>`;
  },
  setting: (el) => {
    S().settings[el.dataset.field] = el.dataset.num ? num(el.value) : el.value;
    persist();
  },
  client: (el) => {
    app.quote.client[el.dataset.field] = el.value;
    touch();
    const h = $('main h1');
    if (h && el.dataset.field === 'name') h.textContent = el.value ? `התפריט של ${el.value}` : 'בניית תפריט לאירוע';
  },
  event: (el) => {
    app.quote.event[el.dataset.field] = el.value;
    touch();
  },
  stepperInput: (el) => {
    applyStepper(el.dataset.name, el.value);
    refreshLive();
  },
  custom: (el) => {
    const it = app.quote.custom.find((x) => x.id === el.dataset.id);
    it[el.dataset.field] = el.dataset.field === 'name' ? el.value : num(el.value);
    touch();
    refreshLive();
  },
  discount: (el) => {
    app.quote.discount.value = num(el.value);
    touch();
    refreshLive();
  },
  dishCalc: () => updateDishMargin(),
  pkgCalc: () => updatePkgEstimate(),
};

const changes = {
  logo: async (el) => {
    const f = el.files[0];
    if (!f) return;
    try {
      S().settings.logo = await resizeImage(f, 600, 'image/png');
      persist();
      render();
      toast('הלוגו עודכן');
    } catch (e) {
      toast(e.message, true);
    }
  },
  dishImg: async (el) => {
    const f = el.files[0];
    if (!f) return;
    try {
      app.draft.img = await resizeImage(f, 900);
      $('#dish-img-prev').innerHTML = `<img class="img-prev" src="${app.draft.img}" alt="תמונת המנה">`;
    } catch (e) {
      toast(e.message, true);
    }
  },
  brandColorPick: (el) => {
    S().settings.brandColor = el.value;
    applyBrand();
    persist();
    render();
  },
  restore: async (el) => {
    const f = el.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!validateBackup(obj)) throw new Error('הקובץ אינו גיבוי תקין של האפליקציה');
      if (!(await confirmDialog('לשחזר מהגיבוי? כל הנתונים הנוכחיים יוחלפו.', 'שחזור', false))) return;
      app.state = importState(obj);
      app.quote = null;
      await saveNow(app.state);
      applyBrand();
      render();
      toast('השחזור הושלם');
    } catch (e) {
      toast(e.message || 'שגיאה בקריאת הקובץ', true);
    }
  },
  showPrices: (el) => {
    app.quote.showPrices = el.checked;
    touch();
    render();
  },
  toggleExtra: (el) => {
    const q = app.quote;
    const id = el.dataset.id;
    if (el.checked) {
      if (!q.extras.some((x) => x.extraId === id)) q.extras.push({ extraId: id, qty: 1, hours: 5 });
    } else q.extras = q.extras.filter((x) => x.extraId !== id);
    touch();
    render();
  },
  prefContrast: (el) => {
    prefs.contrast = el.checked;
    applyPrefs();
  },
  prefMotion: (el) => {
    prefs.motion = el.checked;
    applyPrefs();
  },
};

function bindEvents() {
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.action];
    if (fn) {
      if (el.tagName === 'A') ev.preventDefault();
      fn(el, ev);
    }
  });
  document.addEventListener('input', (ev) => {
    const el = ev.target.closest('[data-input]');
    if (el) inputs[el.dataset.input]?.(el, ev);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-change]');
    if (el) changes[el.dataset.change]?.(el, ev);
    // אחרי עריכת מספר סועדים בהקלדה — רענון מלא כשיוצאים מהשדה
    if (ev.target.dataset?.input === 'stepperInput' || ev.target.dataset?.input === 'discount') render();
  });
  const m = modal();
  m.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const res = modalSubmit ? modalSubmit(new FormData(form), form) : undefined;
    if (res !== false) closeModal();
  });
  m.addEventListener('close', () => {
    const fn = modalOnClose;
    modalOnClose = null;
    modalSubmit = null;
    fn?.();
  });
  m.addEventListener('click', (ev) => {
    if (ev.target === m) closeModal(); // לחיצה על הרקע
  });
  window.addEventListener('resize', () => {
    fitPreview();
    const tb = $('.topbar');
    if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && app.state) saveNow(app.state);
  });
}

/* ============ הפעלה ============ */
async function init() {
  applyPrefs();
  app.state = await loadState();
  saveNow(app.state); // שומר מיד עדכוני נתונים (למשל תפריט חדש שנוסף בגרסה)
  if (app.state.settings.targetMargin == null) app.state.settings.targetMargin = 65;
  setSaveErrorHandler(() => toast('השמירה נכשלה — ייתכן שהזיכרון במכשיר מלא. מומלץ לגבות.', true));
  applyBrand();
  bindEvents();
  // טעינת הלוגו של העסק בפעם הראשונה
  if (!app.state.settings.logo && !app.state.settings.logoInit) {
    try {
      const blob = await (await fetch('assets/logo.png')).blob();
      app.state.settings.logo = await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.readAsDataURL(blob);
      });
    } catch {}
    app.state.settings.logoInit = true;
    persist();
  }
  render();
  if (!IN_ARTIFACT && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
