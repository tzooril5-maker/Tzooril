// יצירת המסמך המסכם: תצוגה, PDF, Word, ושליחה בוואטסאפ / מייל
import { esc, money, fmtDate, fmtShortDate, dataUrlToBytes, imageSize, toPng, intlPhone, safeFileName } from './utils.js';

const nl2br = (s) => esc(s).replace(/\n/g, '<br>');

export function quoteTitle(q) {
  const who = q.client?.name ? ` — ${q.client.name}` : '';
  return `הצעה ${q.number || ''}${who}`.trim();
}

export function fileBase(q) {
  return safeFileName(`הצעת-מחיר-${q.number || ''}-${q.client?.name || ''}`);
}

/** HTML של המסמך (משמש לתצוגה מקדימה וליצירת PDF) */
export function quoteDocHtml(state, q, c) {
  const s = state.settings;
  const b = s.business;
  const brand = s.brandColor || '#B08D57';
  const showFull = q.docPrices === 'full';
  const showAny = q.docPrices !== 'none';
  const contact = [b.phone, b.email, b.website, b.address].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ');
  const ev = q.event;

  const evRows = [
    ['סוג האירוע', ev.type],
    ['תאריך', fmtDate(ev.date)],
    ['שעה', ev.time],
    ['מיקום', ev.location],
    ['מספר סועדים', c.G ? String(c.G) : ''],
  ].filter(([, v]) => v);
  const clRows = [
    ['שם', q.client.name],
    ['טלפון', q.client.phone],
    ['אימייל', q.client.email],
    ['כתובת', q.client.address],
  ].filter(([, v]) => v);
  const rows = (arr) =>
    arr.map(([k, v]) => `<div class="qd-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');

  const menu = c.sections
    .map(
      (sec) => `
      <section class="qd-cat qd-avoid">
        <h3 style="color:${brand}">${esc(sec.cat.name)}</h3>
        ${sec.dishes
          .map(
            ({ dish, item, included, total, qty }) => `
          <div class="qd-dish">
            <div class="qd-dish-main">
              <div class="qd-dish-name">${esc(dish.name)}${dish.unit === 'unit' && qty > 1 ? ` <span class="qd-qty">× ${qty}</span>` : ''}</div>
              ${dish.desc ? `<div class="qd-dish-desc">${esc(dish.desc)}</div>` : ''}
              ${item.note ? `<div class="qd-dish-note">הערה: ${esc(item.note)}</div>` : ''}
            </div>
            ${
              showFull && !included && total
                ? `<div class="qd-dish-price">${c.pkg && !c.pkg.alaCarte ? 'תוספת ' : ''}${money(total)}</div>`
                : ''
            }
          </div>`
          )
          .join('')}
      </section>`
    )
    .join('');

  const priceRows = showFull
    ? c.lines
        .map(
          (l) => `<tr><td>${esc(l.name)}${l.detail ? `<div class="qd-sub">${esc(l.detail)}</div>` : ''}</td><td class="qd-num">${l.included ? 'כלול' : money(l.total)}</td></tr>`
        )
        .join('')
    : '';
  const deposit = (c.total * (Number(s.depositPercent) || 0)) / 100;

  const totals = showAny
    ? `
    <section class="qd-prices qd-avoid">
      <h2 class="qd-h2" style="border-color:${brand}">סיכום הצעת מחיר</h2>
      ${showFull ? `<table class="qd-table"><tbody>${priceRows}</tbody></table>` : ''}
      <table class="qd-table qd-totals"><tbody>
        ${showFull || c.discount ? `<tr><td>סכום ביניים</td><td class="qd-num">${money(c.subtotal)}</td></tr>` : ''}
        ${c.discount ? `<tr><td>הנחה${q.discount.type === 'percent' ? ` (${q.discount.value}%)` : ''}</td><td class="qd-num">− ${money(c.discount)}</td></tr>` : ''}
        <tr><td>סה״כ לפני מע״מ</td><td class="qd-num">${money(c.net)}</td></tr>
        <tr><td>מע״מ ${c.vatRate}%</td><td class="qd-num">${money(c.vat)}</td></tr>
        <tr class="qd-grand" style="background:${brand}"><td>סה״כ לתשלום</td><td class="qd-num">${money(c.total)}</td></tr>
        ${c.G ? `<tr><td>מחיר לסועד (כולל מע״מ)</td><td class="qd-num">${money(c.perPerson)}</td></tr>` : ''}
        ${s.depositPercent ? `<tr><td>מקדמה לשריון התאריך (${s.depositPercent}%)</td><td class="qd-num">${money(deposit)}</td></tr>` : ''}
      </tbody></table>
    </section>`
    : '';

  return `
  <article class="qdoc" dir="rtl" lang="he" style="--qd-brand:${brand}">
    <header class="qd-head" style="border-color:${brand}">
      ${s.logo ? `<img class="qd-logo" src="${s.logo}" alt="לוגו ${esc(b.name)}">` : ''}
      <div class="qd-biz">
        <div class="qd-biz-name">${esc(b.name)}</div>
        ${b.tagline ? `<div class="qd-tagline" style="color:${brand}">${esc(b.tagline)}</div>` : ''}
        ${contact ? `<div class="qd-contact">${contact}</div>` : ''}
        ${b.taxId ? `<div class="qd-contact">ע.מ / ח.פ ${esc(b.taxId)}</div>` : ''}
      </div>
    </header>

    <div class="qd-title">
      <h1>הצעת מחיר ותפריט לאירוע</h1>
      <div class="qd-meta">מס׳ הצעה ${esc(q.number || '')} &nbsp;·&nbsp; ${fmtShortDate(q.updatedAt || new Date().toISOString())}</div>
    </div>

    <div class="qd-boxes qd-avoid">
      ${clRows.length ? `<div class="qd-box"><h4 style="color:${brand}">פרטי הלקוח</h4>${rows(clRows)}</div>` : ''}
      ${evRows.length ? `<div class="qd-box"><h4 style="color:${brand}">פרטי האירוע</h4>${rows(evRows)}</div>` : ''}
    </div>
    ${ev.notes ? `<div class="qd-notes qd-avoid"><strong>הערות:</strong> ${nl2br(ev.notes)}</div>` : ''}

    <h2 class="qd-h2" style="border-color:${brand}">התפריט${c.pkg ? ` — חבילת ${esc(c.pkg.name)}` : ''}</h2>
    ${c.pkg?.description ? `<p class="qd-pkg-desc">${esc(c.pkg.description)}</p>` : ''}
    ${menu || '<p class="qd-empty">טרם נבחרו מנות.</p>'}
    ${c.pkg?.note ? `<p class="qd-pkg-note qd-avoid" style="border-color:${brand}">${esc(c.pkg.note)}</p>` : ''}

    ${
      c.extraLines.length
        ? `<section class="qd-cat qd-avoid"><h3 style="color:${brand}">שירות ומעטפת</h3>${c.extraLines
            .map(
              (l) => `<div class="qd-dish"><div class="qd-dish-main"><div class="qd-dish-name">${esc(l.name)}</div>${
                l.detail && showFull ? `<div class="qd-dish-desc">${esc(l.detail)}</div>` : ''
              }</div>${showFull ? `<div class="qd-dish-price">${l.included ? 'כלול' : money(l.total)}</div>` : ''}</div>`
            )
            .join('')}</section>`
        : ''
    }

    ${totals}

    ${s.terms ? `<section class="qd-terms qd-avoid"><h4 style="color:${brand}">תנאים</h4><p>${nl2br(s.terms)}</p></section>` : ''}

    <section class="qd-sign qd-avoid">
      <div><span></span>חתימת הלקוח</div>
      <div><span></span>תאריך</div>
      <div><span></span>${esc(b.chefName || b.name)}</div>
    </section>
    ${s.thanks ? `<p class="qd-thanks" style="color:${brand}">${esc(s.thanks)}</p>` : ''}
  </article>`;
}

/* ---------------- PDF ---------------- */
/**
 * ספריית הציור מאבדת רווחים בין מילים בעברית.
 * עוטפים כל מילה ב-span כך שכל מילה ממוקמת לפי הפריסה של הדפדפן.
 */
function splitWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (/\S\s+\S/.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const frag = document.createDocumentFragment();
    for (const part of n.nodeValue.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
      else {
        const sp = document.createElement('span');
        // סימן כיוון מימין-לשמאל — כדי שפסיקים ונקודות יופיעו בצד הנכון
        sp.textContent = /[\u0590-\u05FF]/.test(part) ? `\u200F${part}\u200F` : part;
        frag.appendChild(sp);
      }
    }
    n.replaceWith(frag);
  }
}

export async function makePdf(state, q, c) {
  if (!window.html2pdf) throw new Error('ספריית PDF לא נטענה');
  const holder = document.createElement('div');
  holder.className = 'qdoc-render';
  holder.innerHTML = quoteDocHtml(state, q, c);
  document.body.appendChild(holder);
  const scrollY = window.scrollY;
  window.scrollTo(0, 0);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all(
      [...holder.querySelectorAll('img')].map((img) => (img.complete ? null : img.decode().catch(() => {})))
    );
    const el = holder.firstElementChild;
    splitWords(el);
    const blob = await window
      .html2pdf()
      .set({
        margin: [8, 0, 10, 0],
        filename: fileBase(q) + '.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0, windowWidth: 794 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: '.qd-avoid, .qd-dish' },
      })
      .from(el)
      .outputPdf('blob');
    return new File([blob], fileBase(q) + '.pdf', { type: 'application/pdf' });
  } finally {
    holder.remove();
    window.scrollTo(0, scrollY);
  }
}

/* ---------------- Word ---------------- */
export async function makeDocx(state, q, c) {
  const D = window.docx;
  if (!D) throw new Error('ספריית Word לא נטענה');
  const {
    Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType,
    AlignmentType, BorderStyle, ShadingType, HeadingLevel, Footer, PageNumber,
  } = D;
  const s = state.settings;
  const b = s.business;
  const brand = (s.brandColor || '#B08D57').replace('#', '').toUpperCase();
  const FONT = 'Arial';
  const showFull = q.docPrices === 'full';
  const showAny = q.docPrices !== 'none';

  const run = (text, o = {}) =>
    new TextRun({
      text: String(text ?? ''),
      rightToLeft: true,
      font: FONT,
      size: o.size || 22,
      sizeComplexScript: o.size || 22,
      bold: !!o.bold,
      boldComplexScript: !!o.bold,
      color: o.color,
      italics: !!o.italic,
      italicsComplexScript: !!o.italic,
    });
  const para = (children, o = {}) =>
    new Paragraph({
      bidirectional: true,
      alignment: o.align,
      spacing: { before: o.before ?? 0, after: o.after ?? 80, line: o.line },
      border: o.border,
      heading: o.heading,
      keepNext: o.keepNext,
      children: Array.isArray(children) ? children : [run(children, o)],
    });
  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };
  const thinBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'DDD5C8' },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'DDD5C8' },
  };
  const cell = (children, o = {}) =>
    new TableCell({
      children: Array.isArray(children) ? children : [para(children, o)],
      width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
      shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
    });
  const kvTable = (rowsArr) =>
    new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: thinBorders,
      rows: rowsArr.map(
        ([k, v, o = {}]) =>
          new TableRow({
            children: [
              cell(k, { width: 65, bold: o.bold, color: o.color, fill: o.fill }),
              cell(v, { width: 35, bold: o.bold, color: o.color, fill: o.fill, align: AlignmentType.CENTER }),
            ],
          })
      ),
    });
  const h2 = (text) =>
    para(text, {
      size: 32,
      bold: true,
      before: 280,
      after: 120,
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: brand, space: 4 } },
    });
  const h3 = (text) => para(text, { size: 26, bold: true, color: brand, before: 200, after: 60, keepNext: true });

  const body = [];

  // כותרת עם לוגו
  const headChildren = [];
  if (s.logo) {
    try {
      const png = await toPng(s.logo);
      const { bytes } = dataUrlToBytes(png);
      const { w, h } = await imageSize(png);
      const H = 80;
      const W = Math.min(220, Math.round((w / h) * H));
      headChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new ImageRun({ type: 'png', data: bytes, transformation: { width: W, height: Math.round((W * h) / w) } })],
        })
      );
    } catch (e) {
      console.warn('logo', e);
    }
  }
  body.push(...headChildren);
  body.push(para(b.name, { size: 40, bold: true, align: AlignmentType.CENTER, after: 40 }));
  if (b.tagline) body.push(para(b.tagline, { size: 24, color: brand, align: AlignmentType.CENTER, after: 40 }));
  const contact = [b.phone, b.email, b.website, b.address].filter(Boolean).join('  ·  ');
  if (contact) body.push(para(contact, { size: 18, color: '6B625A', align: AlignmentType.CENTER, after: 40 }));
  if (b.taxId) body.push(para(`ע.מ / ח.פ ${b.taxId}`, { size: 18, color: '6B625A', align: AlignmentType.CENTER, after: 40 }));
  body.push(
    para('', { border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: brand, space: 2 } }, after: 200 })
  );

  body.push(para('הצעת מחיר ותפריט לאירוע', { size: 36, bold: true, align: AlignmentType.CENTER, after: 40 }));
  body.push(
    para(`מס׳ הצעה ${q.number || ''}  ·  ${fmtShortDate(q.updatedAt || new Date().toISOString())}`, {
      size: 20,
      color: '6B625A',
      align: AlignmentType.CENTER,
      after: 200,
    })
  );

  const ev = q.event;
  const clRows = [
    ['שם', q.client.name],
    ['טלפון', q.client.phone],
    ['אימייל', q.client.email],
    ['כתובת', q.client.address],
  ].filter(([, v]) => v);
  const evRows = [
    ['סוג האירוע', ev.type],
    ['תאריך', fmtDate(ev.date)],
    ['שעה', ev.time],
    ['מיקום', ev.location],
    ['מספר סועדים', c.G ? String(c.G) : ''],
  ].filter(([, v]) => v);
  if (clRows.length) {
    body.push(h3('פרטי הלקוח'));
    body.push(kvTable(clRows));
  }
  if (evRows.length) {
    body.push(h3('פרטי האירוע'));
    body.push(kvTable(evRows));
  }
  if (ev.notes) body.push(para([run('הערות: ', { bold: true }), run(ev.notes)], { before: 120 }));

  body.push(h2(`התפריט${c.pkg ? ` — חבילת ${c.pkg.name}` : ''}`));
  if (c.pkg?.description) body.push(para(c.pkg.description, { italic: true, color: '6B625A' }));
  for (const sec of c.sections) {
    body.push(h3(sec.cat.name));
    for (const { dish, item, included, total, qty } of sec.dishes) {
      const nameRuns = [run(dish.name, { bold: true, size: 24 })];
      if (dish.unit === 'unit' && qty > 1) nameRuns.push(run(`  × ${qty}`, { size: 22, color: '6B625A' }));
      if (showFull && !included && total) nameRuns.push(run(`   —   ${c.pkg && !c.pkg.alaCarte ? 'תוספת ' : ''}${money(total)}`, { size: 22, color: brand }));
      body.push(para(nameRuns, { after: dish.desc || item.note ? 0 : 100, keepNext: !!(dish.desc || item.note) }));
      if (dish.desc) body.push(para(dish.desc, { size: 20, color: '6B625A', after: item.note ? 0 : 100 }));
      if (item.note) body.push(para(`הערה: ${item.note}`, { size: 20, italic: true, color: '7A3E3E', after: 100 }));
    }
  }
  if (!c.sections.length) body.push(para('טרם נבחרו מנות.', { color: '6B625A' }));
  if (c.pkg?.note) body.push(para(c.pkg.note, { bold: true, color: '7A3E3E', before: 160, after: 120 }));

  if (c.extraLines.length) {
    body.push(h3('שירות ומעטפת'));
    for (const l of c.extraLines) {
      const r = [run(l.name, { bold: true, size: 24 })];
      if (showFull) r.push(run(`   —   ${l.included ? 'כלול' : money(l.total)}`, { size: 22, color: brand }));
      body.push(para(r, { after: 20 }));
      if (showFull && l.detail) body.push(para(l.detail, { size: 20, color: '6B625A', after: 100 }));
    }
  }

  if (showAny) {
    body.push(h2('סיכום הצעת מחיר'));
    const rowsArr = [];
    if (showFull) for (const l of c.lines) rowsArr.push([l.detail && l.kind !== 'extra' ? `${l.name} (${l.detail})` : l.name, l.included ? 'כלול' : money(l.total)]);
    if (showFull || c.discount) rowsArr.push(['סכום ביניים', money(c.subtotal), { bold: true }]);
    if (c.discount)
      rowsArr.push([`הנחה${q.discount.type === 'percent' ? ` (${q.discount.value}%)` : ''}`, `− ${money(c.discount)}`]);
    rowsArr.push(['סה״כ לפני מע״מ', money(c.net)]);
    rowsArr.push([`מע״מ ${c.vatRate}%`, money(c.vat)]);
    rowsArr.push(['סה״כ לתשלום', money(c.total), { bold: true, color: 'FFFFFF', fill: brand }]);
    if (c.G) rowsArr.push(['מחיר לסועד (כולל מע״מ)', money(c.perPerson)]);
    if (s.depositPercent)
      rowsArr.push([`מקדמה לשריון התאריך (${s.depositPercent}%)`, money((c.total * s.depositPercent) / 100)]);
    body.push(kvTable(rowsArr));
  }

  if (s.terms) {
    body.push(h3('תנאים'));
    for (const line of s.terms.split('\n').filter(Boolean)) body.push(para(line, { size: 20, after: 40 }));
  }

  body.push(para('', { after: 400 }));
  body.push(
    new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: noBorders,
      rows: [
        new TableRow({
          children: ['חתימת הלקוח', 'תאריך', b.chefName || b.name].map(
            (t) =>
              new TableCell({
                width: { size: 33, type: WidthType.PERCENTAGE },
                margins: { left: 200, right: 200 },
                children: [
                  para('', { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, after: 60 }),
                  para(t, { size: 20, color: '6B625A', align: AlignmentType.CENTER }),
                ],
              })
          ),
        }),
      ],
    })
  );
  if (s.thanks) body.push(para(s.thanks, { size: 24, color: brand, bold: true, align: AlignmentType.CENTER, before: 300 }));

  const doc = new Document({
    creator: b.name,
    title: quoteTitle(q),
    styles: { default: { document: { run: { font: FONT, size: 22, sizeComplexScript: 22, rightToLeft: true } } } },
    sections: [
      {
        properties: {
          page: { margin: { top: 900, bottom: 900, left: 1000, right: 1000 } },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                bidirectional: true,
                children: [
                  run(`${b.name}  ·  עמוד `, { size: 16, color: '999999' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '999999', font: FONT }),
                ],
              }),
            ],
          }),
        },
        children: body,
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  return new File([blob], fileBase(q) + '.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/* ---------------- שליחה ---------------- */
/** בגרסה שמתארחת ב-claude.ai אין שיתוף ישיר — הקבצים נשמרים דרך חלון השמירה */
export const IN_ARTIFACT = !!window.__CHEF_ARTIFACT__;

export function canShareFiles(file) {
  if (IN_ARTIFACT) return false;
  try {
    return !!(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch {
    return false;
  }
}

export async function shareFile(file, text) {
  await navigator.share({ files: [file], title: file.name, text });
}

/** מחזיר true אם הקובץ נשמר / הועבר להורדה */
export async function downloadFile(file) {
  if (IN_ARTIFACT) {
    const dl = window.claude?.use ? await window.claude.use('downloads') : null;
    if (!dl) throw new Error('שמירת קבצים אינה זמינה בתצוגה הזו');
    try {
      await dl.save({ filename: file.name, data: file });
      return true;
    } catch (e) {
      if (e?.code === 'declined') return false;
      throw new Error(e?.message || 'השמירה נכשלה');
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

/** פתיחת קישור חיצוני (וואטסאפ) בלשונית חדשה */
export function openExternal(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function shareMessage(state, q, c) {
  const b = state.settings.business;
  const first = (q.client.name || '').split(' ')[0];
  const lines = [
    `שלום${first ? ' ' + first : ''},`,
    `מצורפת הצעת המחיר והתפריט${q.event.type ? ` ל${q.event.type}` : ' לאירוע'}${q.event.date ? ` בתאריך ${fmtShortDate(q.event.date)}` : ''}.`,
  ];
  if (c.pkg) lines.push(`חבילה: ${c.pkg.name}`);
  if (c.G) lines.push(`מספר סועדים: ${c.G}`);
  if (q.docPrices !== 'none') {
    lines.push(`סה״כ כולל מע״מ: ${money(c.total)}${c.G ? ` (${money(c.perPerson)} לסועד)` : ''}`);
  }
  lines.push('', 'אשמח לעמוד לרשותך בכל שאלה,', b.chefName || b.name);
  if (b.phone) lines.push(b.phone);
  return lines.join('\n');
}

export function whatsappUrl(phone, text) {
  const p = intlPhone(phone);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export function mailtoUrl(email, subject, body) {
  return `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
