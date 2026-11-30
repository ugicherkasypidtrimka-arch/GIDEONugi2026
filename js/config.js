// =========================================================================
// REFERENCE DATA: 4 CLUSTERS (КУЩІ), 22 UNITS (КУЩ -> ТВП), 5 CURATORS
// =========================================================================

export const STORAGE_KEYS = {
    CASES: 'ugi_cherkasy_cases_v2',
    ACTIVITIES: 'ugi_cherkasy_activities_v2',
    SYNC_URL: 'ugi_cherkasy_gsheet_url_v2',
    PENDING: 'ugi_cherkasy_pending_v2',
    SESSION: 'ugi_cherkasy_session_v1',
    DIRECTORY: 'ugi_cherkasy_directory_v1'
};

// URL веб-додатка Google Apps Script (закінчується на /exec).
// Якщо вписати його сюди — нікому не доведеться нічого налаштовувати: сайт одразу
// підключиться до спільної таблиці, а куратори просто входять під своїм логіном.
export const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbwPvZLljmDmT9Er-1qD8shiHujcBFrdx338WZEHbbxE7LNVyf8eoIsjzHw9B-n--hI-/exec';

export const CURATORS = [
    'Магера В.В.',
    'Онищенко Р.В.',
    'Цибко В.І.',
    'Кулик Д.І.',
    'Артеменко А.В.'
];

export const CLUSTERS_ORDER = [
    'cluster_cherkasy',
    'cluster_uman',
    'cluster_zvenyhorodka',
    'cluster_zolotonosha'
];

export const CLUSTERS = {
    cluster_cherkasy: {
        id: 'cluster_cherkasy',
        name: 'Черкаський кущ',
        shortName: 'Черкаський',
        badge: '1+7',
        curatorsDesc: 'Магера В.В. — Черкаське РУП; Онищенко Р.В. — 7 підпорядкованих ТВП'
    },
    cluster_uman: {
        id: 'cluster_uman',
        name: 'Уманський кущ',
        shortName: 'Уманський',
        badge: '1+5',
        curatorsDesc: 'Цибко В.І. — Уманське РУП та 5 підпорядкованих ТВП'
    },
    cluster_zvenyhorodka: {
        id: 'cluster_zvenyhorodka',
        name: 'Звенигородський кущ',
        shortName: 'Звенигородський',
        badge: '1+4',
        curatorsDesc: 'Кулик Д.І. — Звенигородський РВП та 4 підпорядкованих ТВП'
    },
    cluster_zolotonosha: {
        id: 'cluster_zolotonosha',
        name: 'Золотоніський кущ',
        shortName: 'Золотоніський',
        badge: '1+2',
        curatorsDesc: 'Артеменко А.В. — Золотоніський РВП та 2 підпорядкованих ТВП'
    }
};

// Strictly ordered: Cluster Hub first, followed immediately by its subordinate ТВП
export const UNITS = [
    // 1. Черкаський кущ (1 + 7)
    { id: 'u1',  name: 'Черкаське РУП',                       cluster: 'cluster_cherkasy',     isHub: true,  curator: 'Магера В.В.' },
    { id: 'u2',  name: 'ВП № 1 (м. Канів)',                   cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u3',  name: 'ВП № 2 (м. Сміла)',                   cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u4',  name: 'СПД № 1 (м. Кам’янка)',               cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u5',  name: 'ВнП № 1 (м. Корсунь-Шевченківський)', cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u6',  name: 'СПД № 1 (м. Городище)',               cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u7',  name: 'ВПД № 1 (м. Черкаси)',                cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },
    { id: 'u8',  name: 'ВПД № 2 (м. Чигирин)',                cluster: 'cluster_cherkasy',     isHub: false, curator: 'Онищенко Р.В.' },

    // 2. Уманський кущ (1 + 5)
    { id: 'u9',  name: 'Уманське РУП',                        cluster: 'cluster_uman',         isHub: true,  curator: 'Цибко В.І.' },
    { id: 'u10', name: 'ВП № 1 (м. Жашків)',                  cluster: 'cluster_uman',         isHub: false, curator: 'Цибко В.І.' },
    { id: 'u11', name: 'СПД № 1 (смт Маньківка)',             cluster: 'cluster_uman',         isHub: false, curator: 'Цибко В.І.' },
    { id: 'u12', name: 'ВПД № 1 (м. Христинівка)',            cluster: 'cluster_uman',         isHub: false, curator: 'Цибко В.І.' },
    { id: 'u13', name: 'ВПД № 2 (м. Умань)',                  cluster: 'cluster_uman',         isHub: false, curator: 'Цибко В.І.' },
    { id: 'u14', name: 'ВПД № 3 (м. Монастирище)',            cluster: 'cluster_uman',         isHub: false, curator: 'Цибко В.І.' },

    // 3. Звенигородський кущ (1 + 4)
    { id: 'u15', name: 'Звенигородський РВП',                 cluster: 'cluster_zvenyhorodka', isHub: true,  curator: 'Кулик Д.І.' },
    { id: 'u16', name: 'ВПД № 1 (м. Тальне)',                 cluster: 'cluster_zvenyhorodka', isHub: false, curator: 'Кулик Д.І.' },
    { id: 'u17', name: 'ВПД № 2 (м. Шпола)',                  cluster: 'cluster_zvenyhorodka', isHub: false, curator: 'Кулик Д.І.' },
    { id: 'u18', name: 'СПД № 1 (смт Калинопіль)',            cluster: 'cluster_zvenyhorodka', isHub: false, curator: 'Кулик Д.І.' },
    { id: 'u19', name: 'СПД № 2 (смт Лисянка)',               cluster: 'cluster_zvenyhorodka', isHub: false, curator: 'Кулик Д.І.' },

    // 4. Золотоніський кущ (1 + 2)
    { id: 'u20', name: 'Золотоніський РВП',                   cluster: 'cluster_zolotonosha',  isHub: true,  curator: 'Артеменко А.В.' },
    { id: 'u21', name: 'ВПД № 1 (смт Драбів)',                cluster: 'cluster_zolotonosha',  isHub: false, curator: 'Артеменко А.В.' },
    { id: 'u22', name: 'ВПД № 2 (смт Чорнобай)',              cluster: 'cluster_zolotonosha',  isHub: false, curator: 'Артеменко А.В.' }
];

// =========================================================================
// DYNAMIC DIRECTORY: curators & unit assignments are managed by the admin
// on the site (stored in the Google Sheet), the lists above are only defaults.
// =========================================================================

function cleanName(v) {
    return String(v ?? '').replace(/[<>"'`&]/g, '').trim().slice(0, 80);
}

export function refreshClusterDescriptions() {
    CLUSTERS_ORDER.forEach(clusterId => {
        const byCurator = new Map();
        UNITS.filter(u => u.cluster === clusterId).forEach(u => {
            const key = u.curator || '';
            if (!byCurator.has(key)) byCurator.set(key, { hub: null, tvp: 0 });
            const entry = byCurator.get(key);
            if (u.isHub) entry.hub = u.name;
            else entry.tvp++;
        });
        CLUSTERS[clusterId].curatorsDesc = [...byCurator.entries()].map(([curator, e]) => {
            const parts = [];
            if (e.hub) parts.push(e.hub);
            if (e.tvp) parts.push(`${e.tvp} ТВП`);
            return `${curator || 'Куратора не призначено'} — ${parts.join(' та ')}`;
        }).join('; ');
    });
}

/** Applies {curators, units:[{unitId, curator}]} from the server; mutates CURATORS and UNITS in place. */
export function applyDirectory(dir) {
    if (!dir || !Array.isArray(dir.units)) return false;
    const map = new Map();
    dir.units.forEach(x => {
        if (x && x.unitId) map.set(String(x.unitId), cleanName(x.curator));
    });
    UNITS.forEach(u => {
        if (map.has(u.id)) u.curator = map.get(u.id);
    });
    const list = [];
    (Array.isArray(dir.curators) ? dir.curators : []).forEach(name => {
        const n = cleanName(name);
        if (n && !list.includes(n)) list.push(n);
    });
    UNITS.forEach(u => {
        if (u.curator && !list.includes(u.curator)) list.push(u.curator);
    });
    if (list.length) CURATORS.splice(0, CURATORS.length, ...list);
    refreshClusterDescriptions();
    return true;
}

export function snapshotDirectory() {
    return JSON.stringify({ curators: CURATORS, units: UNITS.map(u => [u.id, u.curator]) });
}

export const BLOCKS = [
    { id: 'safety',  title: 'Блок 1. Особиста безпека та тактика',         short: 'Особиста безпека',   color: '#ef4444', isBonus: false },
    { id: 'kupap',   title: 'Блок 2. Законність та адмінпрактика (КУпАП)', short: 'Законність / КУпАП', color: '#f97316', isBonus: false },
    { id: 'bodycam', title: 'Блок 3. Бодікамери Motorola (Наказ № 1026)',  short: 'Бодікамери',         color: '#eab308', isBonus: false },
    { id: 'ethics',  title: 'Блок 4. Комунікація та службова етика',       short: 'Комунікація',        color: '#3b82f6', isBonus: false },
    { id: 'uniform', title: 'Блок 5. Зовнішній вигляд та екіпірування',    short: 'Зовнішній вигляд',   color: '#8b5cf6', isBonus: false },
    { id: 'bonus',   title: 'Блок 6. Бонуси (Позитивні практики)',         short: 'Бонуси',             color: '#10b981', isBonus: true }
];

export const CRITERIA = [
    // Блок 1: Особиста безпека та тактика
    { code: 'Б-1', block: 'safety',  points: -10, name: 'Втрата контролю за дистанцією', source: 'Motorola / Моніторинг' },
    { code: 'Б-2', block: 'safety',  points: -10, name: 'Відсутність контролю рук правопорушника', source: 'Motorola / Моніторинг' },
    { code: 'Б-3', block: 'safety',  points: -12, name: 'Порушення страхування напарником', source: 'Motorola / Моніторинг' },
    { code: 'Б-4', block: 'safety',  points: -15, name: 'Небезпечне поводження зі зброєю / спецзасобами', source: 'Motorola / Моніторинг' },
    { code: 'Б-5', block: 'safety',  points: -8,  name: 'Порушення правил зупинки ТЗ', source: 'Motorola / Моніторинг' },
    { code: 'Б-6', block: 'safety',  points: -10, name: 'Ігнорування поверхневої перевірки', source: 'Motorola' },
    // Блок 2: Законність та КУпАП
    { code: 'К-1', block: 'kupap',   points: -7,  name: 'Нероз’яснення прав особі (ст. 268 КУпАП / ст. 63 КУ)', source: 'Motorola' },
    { code: 'К-2', block: 'kupap',   points: -10, name: 'Відсутність законної підстави зупинки / перевірки', source: 'Motorola' },
    { code: 'К-3', block: 'kupap',   points: -8,  name: 'Слабка доказова база на відео', source: 'Motorola' },
    { code: 'К-4', block: 'kupap',   points: -6,  name: 'Процесуальні помилки при складанні матеріалів', source: 'Motorola / Бази' },
    { code: 'К-5', block: 'kupap',   points: -10, name: 'Бездіяльність', source: 'Моніторинг' },
    // Блок 3: Бодікамери Motorola (Наказ № 1026)
    { code: 'В-1', block: 'bodycam', points: -10, name: 'Безпідставне переривання запису', source: 'Motorola' },
    { code: 'В-2', block: 'bodycam', points: -5,  name: 'Несвоєчасне ввімкнення запису', source: 'Motorola' },
    { code: 'В-3', block: 'bodycam', points: -5,  name: 'Неправильне кріплення / ракурс камери', source: 'Motorola / Моніторинг' },
    { code: 'В-4', block: 'bodycam', points: -3,  name: 'Відсутність попередження про відеофіксацію', source: 'Motorola' },
    { code: 'В-5', block: 'bodycam', points: -7,  name: 'Несвоєчасне вивантаження / відсутність записів', source: 'Сервер Motorola' },
    // Блок 4: Комунікація та етика
    { code: 'Е-1', block: 'ethics',  points: -4,  name: 'Порушення порядку представлення', source: 'Motorola / Моніторинг' },
    { code: 'Е-2', block: 'ethics',  points: -5,  name: 'Некоректний тон спілкування', source: 'Motorola / Моніторинг' },
    { code: 'Е-3', block: 'ethics',  points: -8,  name: 'Ескалація конфлікту', source: 'Motorola' },
    { code: 'Е-4', block: 'ethics',  points: -10, name: 'Нецензурна лексика', source: 'Motorola / Моніторинг' },
    // Блок 5: Зовнішній вигляд та екіпірування
    { code: 'З-1', block: 'uniform', points: -2,  name: 'Порушення правил носіння однострою', source: 'Моніторинг / Motorola' },
    { code: 'З-2', block: 'uniform', points: -3,  name: 'Відсутність жетона або шевронів', source: 'Моніторинг' },
    { code: 'З-3', block: 'uniform', points: -4,  name: 'Неповне екіпірування', source: 'Моніторинг' },
    { code: 'З-4', block: 'uniform', points: -2,  name: 'Неналежний стан службового авто', source: 'Моніторинг' },
    // Блок 6: Бонуси (Позитивні практики, ліміт +20/міс)
    { code: 'П-1', block: 'bonus',   points: 8,   name: 'Зразкова деескалація конфлікту', source: 'Motorola' },
    { code: 'П-2', block: 'bonus',   points: 10,  name: 'Еталонне затримання', source: 'Motorola' },
    { code: 'П-3', block: 'bonus',   points: 7,   name: 'Професійна робота під тиском', source: 'Motorola' },
    { code: 'П-4', block: 'bonus',   points: 10,  name: 'Надання домедичної допомоги / порятунок', source: 'Motorola / Моніторинг' },
    { code: 'П-5', block: 'bonus',   points: 5,   name: 'Проактивна допомога громадянам', source: 'Motorola / Моніторинг' }
];

export const ACTIVITY_TYPES = {
    motorola:   { label: 'Моніторинг бодікамер Motorola', short: 'Бодікамери', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    covert:     { label: 'Негласне спостереження',        short: 'Негласне',   color: 'bg-purple-50 text-purple-700 border-purple-200' },
    briefing:   { label: 'Цільовий інструктаж',           short: 'Інструктаж', color: 'bg-amber-50 text-amber-800 border-amber-200' },
    crosscheck: { label: 'Перехресний аудит',             short: 'Аудит',      color: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
};

const MONTH_NAMES = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

export function getMonthLabel(key) {
    const [y, m] = String(key || '').split('-');
    const name = MONTH_NAMES[Number(m) - 1];
    return name ? `${name} ${y}` : String(key);
}

refreshClusterDescriptions();

// Month keys (YYYY-MM) from 2026-09 up to 12 months ahead of today, plus any extra keys
export function getMonthOptions(extraKeys = []) {
    const keys = new Set(extraKeys.filter(k => /^\d{4}-\d{2}$/.test(k)));
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth() + 12, 1);
    for (let d = new Date(2026, 8, 1); d <= end; d.setMonth(d.getMonth() + 1)) {
        keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return [...keys].sort();
}

