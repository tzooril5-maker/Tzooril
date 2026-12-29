// חישוב הצעת מחיר: חבילה + מנות + מעטפת + הנחה + מע"מ
import { money } from './utils.js';

export function newQuote(state) {
  return {
    id: null,
    number: null,
    status: 'draft',
    clientId: null,
    client: { name: '', phone: '', email: '', address: '' },
    event: { type: '', date: '', time: '', location: '', guests: 50, notes: '' },
    packageId: null,
    items: [], // {dishId, qty, note}
    extras: [], // {extraId, qty, hours}
    custom: [], // {id, name, price, cost}
    discount: { type: 'percent', value: 0 },
    showPrices: true,
    docPrices: 'full', // full | total | none
    createdAt: null,
    updatedAt: null,
  };
}

/**
 * מחזיר את כל הנתונים הדרושים לתצוגה ולמסמך.
 * מנה "לסועד" שבמסגרת המכסה של החבילה — כלולה במחיר החבילה.
 */
export function calcQuote(state, q) {
  const G = Math.max(0, Math.round(Number(q.event.guests) || 0));
  const pkg = q.packageId ? state.packages.find((p) => p.id === q.packageId) : null;
  const vatRate = Number(state.settings.vatRate) || 0;

  let price = 0;
  let cost = 0;
  const lines = [];
  const sections = []; // לתפריט: {cat, dishes:[{dish,item,included,total}]}

  if (pkg && !(pkg.alaCarte && !Number(pkg.price))) {
    const t = (Number(pkg.price) || 0) * G;
    price += t;
    lines.push({
      kind: 'package',
      name: `חבילת ${pkg.name}`,
      detail: `${G} סועדים × ${money(pkg.price)}`,
      total: t,
    });
  }

  const used = {};
  const quotaUse = {};
  for (const cat of state.categories) {
    const items = q.items.filter((it) => {
      const dish = state.dishes.find((d) => d.id === it.dishId);
      return dish && dish.catId === cat.id;
    });
    if (!items.length) continue;
    const sec = { cat, dishes: [] };
    for (const it of items) {
      const dish = state.dishes.find((d) => d.id === it.dishId);
      const qty = Math.max(1, Number(it.qty) || 1);
      const isPerson = dish.unit !== 'unit';
      let included = false;
      if (pkg && isPerson) {
        const quota = Number(pkg.quotas?.[cat.id]) || 0;
        used[cat.id] = used[cat.id] || 0;
        if (used[cat.id] < quota) {
          included = true;
          used[cat.id]++;
        }
      }
      const mult = isPerson ? G : qty;
      const total = included ? 0 : (Number(dish.price) || 0) * mult;
      cost += (Number(dish.cost) || 0) * mult;
      price += total;
      sec.dishes.push({ dish, item: it, included, total, qty });
      if (!included) {
        lines.push({
          kind: 'dish',
          name: dish.name,
          detail: isPerson ? `${G} סועדים × ${money(dish.price)}` : `${qty} × ${money(dish.price)}`,
          total,
        });
      }
    }
    sections.push(sec);
  }
  if (pkg) {
    for (const cat of state.categories) {
      const quota = Number(pkg.quotas?.[cat.id]) || 0;
      if (quota) quotaUse[cat.id] = { quota, used: used[cat.id] || 0 };
    }
  }

  const extraLines = [];
  for (const ex of q.extras) {
    const e = state.extras.find((x) => x.id === ex.extraId);
    if (!e) continue;
    const included = !!pkg && (pkg.extraIds || []).includes(e.id);
    const qty = Math.max(1, Number(ex.qty) || 1);
    const hours = Math.max(0, Number(ex.hours) || 0);
    let mult = 1;
    let detail = '';
    if (e.unit === 'person') {
      mult = G;
      detail = `${G} סועדים × ${money(e.price)}`;
    } else if (e.unit === 'hour') {
      mult = qty * hours;
      detail = `${qty} × ${hours} שעות × ${money(e.price)}`;
    } else if (e.unit === 'unit') {
      mult = qty;
      detail = `${qty} × ${money(e.price)}`;
    } else {
      mult = qty;
      detail = qty > 1 ? `${qty} × ${money(e.price)}` : '';
    }
    const total = included ? 0 : (Number(e.price) || 0) * mult;
    cost += (Number(e.cost) || 0) * mult;
    price += total;
    const line = { kind: 'extra', name: e.name, detail: included ? 'כלול בחבילה' : detail, total, included };
    extraLines.push(line);
    lines.push(line);
  }

  for (const c of q.custom || []) {
    const t = Number(c.price) || 0;
    price += t;
    cost += Number(c.cost) || 0;
    const line = { kind: 'custom', name: c.name || 'פריט נוסף', detail: '', total: t };
    extraLines.push(line);
    lines.push(line);
  }

  const subtotal = price;
  let discount = 0;
  const dv = Number(q.discount?.value) || 0;
  if (dv > 0) discount = q.discount.type === 'amount' ? Math.min(dv, subtotal) : (subtotal * Math.min(dv, 100)) / 100;
  const net = subtotal - discount;
  const vat = (net * vatRate) / 100;
  const total = net + vat;
  const profit = net - cost;

  return {
    G,
    pkg,
    sections,
    lines,
    extraLines,
    quotaUse,
    subtotal,
    discount,
    net,
    vat,
    vatRate,
    total,
    perPerson: G ? total / G : 0,
    perPersonNet: G ? net / G : 0,
    cost,
    profit,
    margin: net ? (profit / net) * 100 : 0,
  };
}

/** עלות משוערת לסועד בחבילה — ממוצע עלות המנות בכל קטגוריה × מכסה */
export function estimatePackageCost(state, pkg) {
  let c = 0;
  for (const cat of state.categories) {
    const quota = Number(pkg.quotas?.[cat.id]) || 0;
    if (!quota) continue;
    const only = pkg.dishIds?.length ? new Set(pkg.dishIds) : null;
    const ds = state.dishes.filter(
      (d) => d.catId === cat.id && d.active !== false && d.unit !== 'unit' && (!only || only.has(d.id))
    );
    if (!ds.length) continue;
    const avg = ds.reduce((a, d) => a + (Number(d.cost) || 0), 0) / ds.length;
    c += avg * quota;
  }
  return c;
}

/** מחיר מומלץ לפי עלות ואחוז רווח */
export const suggestPrice = (cost, marginPct = 60) => {
  const m = Math.min(95, Math.max(0, marginPct)) / 100;
  return Math.ceil(cost / (1 - m) / 5) * 5;
};
