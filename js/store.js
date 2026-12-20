// שמירת נתונים על המכשיר (IndexedDB) — ללא שרת, הכל נשאר אצלך
import { uid, debounce } from './utils.js';

const DB_NAME = 'chef-menu';
const STORE = 'kv';
const KEY = 'state';
export const DATA_VERSION = 1;

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function idbGet(key) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbPut(key, value) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const TAGS = [
  'מומלץ השף',
  'טבעוני',
  'צמחוני',
  'ללא גלוטן',
  'בשרי',
  'חלבי',
  'פרווה',
  'דגים',
  'חריף',
  'מכיל אגוזים',
];

export const EVENT_TYPES = [
  'חתונה',
  'בר / בת מצווה',
  'ברית / בריתה',
  'יום הולדת',
  'אירוע חברה',
  'ערב פרטי / ארוחת שף',
  'חינה',
  'אירוסין',
  'אחר',
];

export const UNIT_LABELS = {
  person: 'לסועד',
  unit: 'ליחידה / מגש',
};
export const EXTRA_UNIT_LABELS = {
  fixed: 'מחיר קבוע',
  person: 'לסועד',
  hour: 'לשעה (× כמות)',
  unit: 'ליחידה',
};

/** רעיונות לחבילות — המלצות שאפשר להוסיף בלחיצה */
export const PACKAGE_IDEAS = [
  {
    name: 'קלאסיק',
    description: 'כל מה שאירוע טוב צריך: קבלת פנים, ראשונות, עיקריות, תוספות וקינוח.',
    price: 185,
    quotas: { 'קבלת פנים': 2, ראשונות: 2, עיקריות: 2, תוספות: 2, קינוחים: 1 },
    color: '#6B7F5E',
  },
  {
    name: 'זהב',
    description: 'מבחר רחב יותר, מנות שף נבחרות ושולחן קינוחים.',
    price: 245,
    quotas: { 'קבלת פנים': 3, ראשונות: 3, עיקריות: 2, תוספות: 3, קינוחים: 2 },
    color: '#B08D57',
  },
  {
    name: 'שולחן השף — פרימיום',
    description: 'חוויה מלאה: מבחר מקסימלי, מנות דגל ובר שתייה.',
    price: 330,
    quotas: { 'קבלת פנים': 4, ראשונות: 3, עיקריות: 3, תוספות: 3, קינוחים: 3, 'שתייה ובר': 2 },
    color: '#7A3E3E',
  },
  {
    name: 'קוקטייל וקבלת פנים',
    description: 'אירוע עמידה: מגשי אירוח, ביסים חמים ובר — בלי ישיבה.',
    price: 140,
    quotas: { 'קבלת פנים': 6, 'שתייה ובר': 2 },
    color: '#4E6A7A',
  },
  {
    name: 'ברנץ׳ חגיגי',
    description: 'בוקר מפנק: מאפים, סלטים, מנות ביצים ודגים, קינוח ושתייה חמה.',
    price: 135,
    quotas: { 'קבלת פנים': 2, ראשונות: 3, עיקריות: 1, קינוחים: 1, 'שתייה ובר': 1 },
    color: '#C98B3A',
  },
  {
    name: 'ארוחת שף אינטימית',
    description: 'עד 30 סועדים, מנות מוגשות לשולחן בסגנון טעימות.',
    price: 390,
    quotas: { ראשונות: 3, עיקריות: 2, קינוחים: 2 },
    color: '#3A2E25',
  },
];

export const PACKAGE_NAME_IDEAS = [
  'קלאסיק',
  'זהב',
  'פלטינה',
  'שולחן השף',
  'טעמי שוק',
  'בוטיק',
  'גראנד',
  'ים תיכוני',
  'מזרח חם',
  'ברנץ׳ חגיגי',
  'קוקטייל',
  'טעימות שף',
];

function seed() {
  const cat = (name) => ({ id: uid(), name });
  const cats = [
    cat('קבלת פנים'),
    cat('ראשונות'),
    cat('עיקריות'),
    cat('תוספות'),
    cat('קינוחים'),
    cat('שתייה ובר'),
  ];
  const [rec, first, main, side, dessert, bar] = cats.map((c) => c.id);
  const d = (catId, name, desc, cost, price, tags = [], unit = 'person') => ({
    id: uid(),
    catId,
    name,
    desc,
    img: '',
    cost,
    price,
    unit,
    tags,
    active: true,
  });
  const dishes = [
    d(rec, 'ברוסקטת עגבניות שרי ובזיליקום', 'לחם מחמצת קלוי, שמן זית, שום קונפי', 4, 12, ['טבעוני']),
    d(rec, 'טרטר סלמון על קרקר אורז', 'אבוקדו, שומשום, צ׳ילי ירוק', 9, 22, ['דגים', 'ללא גלוטן']),
    d(rec, 'סיגרים במילוי בשר', 'טחינה ירוקה ועמבה', 6, 16, ['בשרי']),
    d(rec, 'מיני טאקו פטריות', 'פטריות צלויות, סלסה ירוקה, קרם קשיו', 5, 14, ['טבעוני', 'מכיל אגוזים']),
    d(first, 'קרפצ׳יו בקר', 'שמן זית כמהין, רוקט, פרמזן', 18, 42, ['בשרי', 'ללא גלוטן', 'מומלץ השף']),
    d(first, 'סלט ירוק עם סלק ואגסים', 'ויניגרט הדרים, אגוזי מלך מסוכרים', 7, 24, ['טבעוני', 'מכיל אגוזים']),
    d(first, 'סביצ׳ה דג לבן', 'לימון, כוסברה, בצל סגול', 15, 38, ['דגים', 'ללא גלוטן']),
    d(main, 'אסאדו בבישול ארוך', '12 שעות בתנור, ציר יין אדום', 38, 85, ['בשרי', 'מומלץ השף']),
    d(main, 'פילה לברק בחמאת לימון', 'עשבי תיבול ושקדים קלויים', 30, 72, ['דגים', 'מכיל אגוזים']),
    d(main, 'פרגיות על הגריל', 'מרינדת סומק ושום', 22, 58, ['בשרי', 'ללא גלוטן']),
    d(main, 'ריזוטו פטריות יער', 'קרם קשיו ושמן כמהין', 12, 46, ['טבעוני', 'ללא גלוטן']),
    d(side, 'תפוחי אדמה צלויים', 'רוזמרין ומלח גס', 3, 12, ['טבעוני', 'ללא גלוטן']),
    d(side, 'אורז פרסי עם עשבים', 'שמיר, פטרוזיליה וחמוציות', 3, 12, ['טבעוני', 'ללא גלוטן']),
    d(side, 'ירקות שורש בתנור', 'דבש תמרים וטימין', 4, 14, ['טבעוני']),
    d(dessert, 'מוס שוקולד מריר', 'פרלין לוז ומלח ים', 6, 22, ['פרווה', 'מכיל אגוזים']),
    d(dessert, 'פבלובה פירות יער', 'קרם וניל וקוליס', 7, 24, ['פרווה', 'ללא גלוטן']),
    d(bar, 'בר שתייה קלה', 'מים, מוגזים, לימונדה נענע', 6, 15, ['טבעוני']),
    d(bar, 'בר קוקטיילים', 'ברמן, 4 קוקטיילים לבחירה', 25, 55, []),
    d(dessert, 'מגש מאפים מתוקים', 'כ-30 יחידות במגש', 60, 180, ['חלבי'], 'unit'),
  ];
  const extra = (name, desc, cost, price, unit) => ({ id: uid(), name, desc, cost, price, unit });
  const extras = [
    extra('מלצר/ית', 'צוות הגשה מקצועי', 55, 85, 'hour'),
    extra('שף בשטח', 'שף שמבשל ומגיש באירוע', 120, 220, 'hour'),
    extra('ברמן/ית', 'הפעלת בר', 60, 95, 'hour'),
    extra('כלי הגשה ומפות', 'כלים, סכו״ם, מפות ומפיות', 9, 18, 'person'),
    extra('הובלה ולוגיסטיקה', 'הגעה, הקמה ופירוק', 300, 600, 'fixed'),
    extra('עיצוב שולחנות', 'פרחים, נרות ועיצוב בסיסי', 500, 1200, 'fixed'),
  ];

  const packages = PACKAGE_IDEAS.slice(0, 3).map((p) => ideaToPackage(p, cats));

  return addPremiumMenu({
    version: DATA_VERSION,
    settings: {
      business: {
        name: 'T.H אירועי שף',
        tagline: 'קייטרינג ואירועי שף',
        phone: '055-55-211-25',
        email: '',
        address: '',
        taxId: '',
        website: '',
        chefName: '',
      },
      logo: '',
      logoInit: false,
      brandColor: '#B8902F',
      vatRate: 18,
      depositPercent: 30,
      validityDays: 14,
      pin: '',
      nextQuoteNo: 1001,
      terms:
        'ההצעה תקפה ל-14 יום ממועד הוצאתה.\nלשריון התאריך נדרשת מקדמה של 30% מסכום ההזמנה.\nמספר סועדים סופי יימסר עד 7 ימים לפני האירוע.\nביטול עד 30 יום לפני האירוע — החזר מלא של המקדמה.\nהמחירים אינם כוללים מע״מ אלא אם צוין אחרת.',
      thanks: 'תודה שבחרתם בנו — נשמח לבשל לכם אירוע בלתי נשכח!',
      sampleData: true,
    },
    categories: cats,
    dishes,
    extras,
    packages,
    clients: [],
    quotes: [],
  });
}

export function ideaToPackage(idea, categories) {
  const quotas = {};
  for (const c of categories) {
    if (idea.quotas[c.name]) quotas[c.id] = idea.quotas[c.name];
  }
  return {
    id: uid(),
    name: idea.name,
    description: idea.description,
    price: idea.price,
    quotas,
    extraIds: [],
    color: idea.color || '#B08D57',
    active: true,
  };
}

/** תפריט פרימיום — חלוקה ומנות קבועות */
export const PREMIUM_MENU = {
  flag: 'premiumMenuV1',
  name: 'תפריט פרימיום',
  price: 370,
  prices: {},
  description: '3 מנות לנשנוש, 3 מנות ביניים, 3 עיקריות, 2 תוספות וקינוחים לסיום.',
  color: '#B8902F',
  sections: [
    {
      name: 'מתחילים לנשנש',
      pick: 3,
      dishes: [
        'טרטר סינטה על קרוסטיני עם איולי כמהין',
        "פני פורי עם סביצ'ה של דגי ים טריים וירקות גינה",
        "קרפצ'יו סינטה טרייה לצד קונפי שום ובלסמי מצומצם",
        'שיפודוני עוף בגלייז טריאקי ושומשום קלוי',
        'חציל בלאדי בגריל עם טחינה הר ברכה לצד ברוסקטה',
        "לבבות ארטישוק עם שמן עשבי תיבול וצ'ילי גס",
      ],
    },
    {
      name: 'מנות ביניים',
      pick: 3,
      dishes: [
        "קרפצ'יו סלק עם רוקט, צנוברים ושמן כמהין",
        'כבד אווז צרוב על בריוש עם ריבת תאנים',
        'סלט קיסר עם חזה אווז מעושן',
        'נשנושי פילה עוף בנוסח מרוקאי',
        'סיגר אסאדו עם טחינת סלק וסילאן',
      ],
    },
    {
      name: 'עיקריות',
      pick: 3,
      dishes: [
        'אנטריקוט מיושן 21 יום ברוטב יין אדום',
        'פילה בקר בקרום עשבי תיבול ורוטב פלפלים',
        'צלעות טלה בייבי עם מלח גס אטלנטי',
        'פרגית בגריל בדבש, הדרים ורוזמרין',
        "פיקניה לצד רוטב צ'ימיצ'ורי",
      ],
    },
    {
      name: 'תוספות',
      pick: 2,
      dishes: [
        "סט מטוגנים: צ'יפס, כדורי פירה וסיגרים",
        'ירקות שורש צלויים בגריל',
        'אורז פרסי עם צימוקים, שקדים וזעפרן',
        'תפוחי אדמה מעשה פריז בפפריקה מעושנת',
      ],
    },
    {
      name: 'ולסיום, המתוק',
      pick: 4,
      dishes: [
        'קינוחים אישיים בטעמי הפתעה',
        'מלבי פרווה',
        "פאדג' שוקולד לצד גלידת וניל",
        'פלטות פירות העונה',
      ],
    },
  ],
};

export const GOLD_MENU = {
  flag: 'goldMenuV1',
  name: 'תפריט gold',
  price: 250,
  // מנות בתוספת תשלום — מחיר לסועד, לפני מע״מ
  prices: {
    'קרואסון ממולא בסלמון מוקפץ': 30,
    'שווארמה דג עם בצל מוחמץ': 30,
    "קרפצ'ו סינטה": 30,
    'פלטת פיש פיש מטוגן בשמן עמוק ורוטב קרמלה': 30,
    'סושי בשר עם פיסטוק': 45,
    'מדליוני שקד עגל עם מוח עצם': 45,
    'ברוסקטה כבד אווז': 45,
    'נתח קצבים': 45,
    'פילה בקר': 55,
    'בייבי צלעות טלה': 60,
  },
  description: '3 מנות פתיחה, 6 סלטים במרכז השולחן, 5 בשרים, לחמים ופינה מתוקה. מנות משודרגות ובשר פרימיום בתוספת תשלום.',
  note: 'חשוב לעדכן את השף בסגירת האירוע אם קיימים סועדים עם רגישות (טבעוני, צמחוני, צליאקי).',
  color: '#D4AF37',
  sections: [
    {
      name: 'מנות פתיחה',
      pick: 3,
      dishes: [
        'פיתה עראיס וטחינה סלק',
        'דואט ירקות מדורה',
        'סיגר בשר אסאדו לצד לימון כבוש ועריסה',
        "קרפצ'ו חציל עם סילאן, פיסטוק וערמונים",
        "מיני כרוביות מטוגנות עם צ'ילי מתוק",
        "סט מטוגנים (צ'יפס, טבעות בצל, כדורי פירה)",
        "קרפצ'ו סלקים עם זרעי נבטים ובלסמי מצומצם",
        'סטייק בטטה בלווי טחינה גולמית ודבש',
        'פוטטו ממולא בשר טחון וצנוברים',
      ],
    },
    {
      name: 'מנות פתיחה משודרגות (בתוספת תשלום)',
      pick: 0,
      dishes: [
        'קרואסון ממולא בסלמון מוקפץ',
        'שווארמה דג עם בצל מוחמץ',
        "קרפצ'ו סינטה",
        'פלטת פיש פיש מטוגן בשמן עמוק ורוטב קרמלה',
      ],
    },
    {
      name: 'סלטים במרכז שולחן',
      pick: 6,
      dishes: [
        'ירקות ישראלי קצוץ',
        'טחינה הר ברכה ושמן זית',
        'חומוס עם פטריות ועלי מנגולד מוקפץ',
        'מטבוחה של מרסלה',
        'עגבניות שרי עם פלפל חריף ובזיל',
        'חמוצי הבית',
        'כרוב לבן ופיצוחים',
        'ירוקים עם פקאן מסוכר וחמוציות',
        'חציל מטוגן/חריף',
        'שערות גזר חמוץ מתוק וכוסברה',
        'פלפל חריף מטוגן',
        'סלט סלק זיג זג',
        "קוביות בטטה צ'ילי ושומשום קלוי",
      ],
    },
    {
      name: 'בשרים',
      pick: 5,
      dishes: [
        'חרבות פרגית במרינדה',
        'נקניקיות מרגז',
        'קבב טורקי',
        'קציצות הבית',
        'שיפודי לבבות',
        'כנפונים ברוטב פיקנטי',
        'כבדי עוף',
        'טחול מרוקאי ממולא',
        'סטייק דבזה',
      ],
    },
    {
      name: 'בשר פרימיום (בתוספת תשלום)',
      pick: 0,
      dishes: [
        'סושי בשר עם פיסטוק',
        'מדליוני שקד עגל עם מוח עצם',
        'ברוסקטה כבד אווז',
        'בייבי צלעות טלה',
        'פילה בקר',
        'נתח קצבים',
      ],
    },
    {
      name: 'לחמים לבחירה',
      pick: 1,
      dishes: ['מיני פרנה', 'פיתה ביס', 'לחמי מחמצת במגוון טעמים', 'לחמניות מתוקות (מזונות)'],
    },
    {
      name: 'הפינה המתוקה של השף',
      pick: 2,
      dishes: ['פלטת פירות העונה', 'מגוון קינוחים אישיים ומיוחדים (פרווה)'],
    },
  ],
};

export const FIXED_MENUS = [PREMIUM_MENU, GOLD_MENU];

/** מוסיף תפריט קבוע (קטגוריות, מנות וחבילה) בלי לגעת בשאר הנתונים */
export function addMenuPackage(s, M) {
  const catOf = [];
  M.sections.forEach((sec, i) => {
    let cat = s.categories.find((c) => c.name === sec.name);
    if (!cat) {
      cat = { id: uid(), name: sec.name, premium: true };
      // ממקמים את הקטגוריה החדשה לפי סדר התפריט
      let pos = -1;
      for (let j = i + 1; j < M.sections.length && pos < 0; j++) {
        const nxt = s.categories.find((c) => c.name === M.sections[j].name);
        if (nxt) pos = s.categories.indexOf(nxt);
      }
      if (pos < 0 && i > 0 && catOf[i - 1]) pos = s.categories.indexOf(catOf[i - 1]) + 1;
      if (pos < 0) s.categories.push(cat);
      else s.categories.splice(pos, 0, cat);
    }
    catOf[i] = cat;
  });
  const dishIds = [];
  const quotas = {};
  M.sections.forEach((sec, i) => {
    const cat = catOf[i];
    for (const name of sec.dishes) {
      let d = s.dishes.find((x) => x.catId === cat.id && x.name === name);
      if (!d) {
        d = { id: uid(), catId: cat.id, name, desc: '', img: '', cost: 0, price: M.prices?.[name] || 0, unit: 'person', tags: [], active: true, premium: true };
        s.dishes.push(d);
      }
      dishIds.push(d.id);
    }
    if (sec.pick) quotas[cat.id] = sec.pick;
  });
  if (!s.packages.some((p) => p.name === M.name)) {
    s.packages.splice(s.packages.filter((p) => p.premium).length, 0, {
      id: uid(),
      name: M.name,
      description: M.description,
      note: M.note || '',
      price: M.price || 0,
      quotas,
      extraIds: [],
      dishIds,
      color: M.color,
      active: true,
      premium: true,
    });
  }
  s.settings[M.flag] = true;
  return s;
}

/**
 * ממלא מחירים של התפריטים הקבועים במכשיר שכבר יש בו נתונים.
 * ממלא רק מחיר שעדיין 0 — מחיר שהוזן ידנית לא משתנה.
 */
export function fillMenuPrices(s) {
  for (const M of FIXED_MENUS) {
    const pkg = s.packages.find((p) => p.name === M.name);
    if (pkg && !Number(pkg.price) && M.price) pkg.price = M.price;
    for (const sec of M.sections) {
      const cat = s.categories.find((c) => c.name === sec.name);
      if (!cat) continue;
      for (const name of sec.dishes) {
        const price = M.prices?.[name];
        if (!price) continue;
        const d = s.dishes.find((x) => x.catId === cat.id && x.name === name);
        if (d && !Number(d.price)) d.price = price;
      }
    }
  }
  s.settings.menuPricesV1 = true;
  return s;
}

export function addPremiumMenu(s) {
  for (const M of FIXED_MENUS) if (!s.settings?.[M.flag]) addMenuPackage(s, M);
  return s;
}

function migrate(s) {
  const had = FIXED_MENUS.filter((M) => s.settings?.[M.flag]).map((M) => M.flag);
  const base = seed();
  s.settings = { ...base.settings, ...s.settings, business: { ...base.settings.business, ...(s.settings?.business || {}) } };
  for (const k of ['categories', 'dishes', 'extras', 'packages', 'clients', 'quotes']) {
    if (!Array.isArray(s[k])) s[k] = [];
  }
  const hadPrices = !!s.settings?.menuPricesV1 && had.length > 0;
  for (const M of FIXED_MENUS) {
    s.settings[M.flag] = had.includes(M.flag);
    if (!s.settings[M.flag]) addMenuPackage(s, M);
  }
  if (!hadPrices) fillMenuPrices(s);
  s.version = DATA_VERSION;
  return s;
}

export function validateBackup(obj) {
  return (
    obj &&
    typeof obj === 'object' &&
    obj.settings &&
    Array.isArray(obj.categories) &&
    Array.isArray(obj.dishes)
  );
}

let fallbackMode = false;

export async function loadState() {
  try {
    const v = await idbGet(KEY);
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    return v ? migrate(v) : seed();
  } catch (e) {
    console.warn('IndexedDB unavailable, using localStorage', e);
    fallbackMode = true;
    try {
      const raw = localStorage.getItem('chef-menu-state');
      return raw ? migrate(JSON.parse(raw)) : seed();
    } catch {
      return seed();
    }
  }
}

export function importState(obj) {
  return migrate(obj);
}

export function freshState() {
  const s = seed();
  s.categories = [];
  s.dishes = [];
  s.extras = [];
  s.packages = [];
  s.settings.sampleData = false;
  return s;
}

export function sampleState() {
  return seed();
}

let onSaveError = () => {};
export function setSaveErrorHandler(fn) {
  onSaveError = fn;
}

async function writeNow(state) {
  try {
    if (fallbackMode) localStorage.setItem('chef-menu-state', JSON.stringify(state));
    else await idbPut(KEY, state);
  } catch (e) {
    console.error(e);
    onSaveError(e);
  }
}

export const saveState = debounce(writeNow, 300);
export const saveNow = writeNow;
