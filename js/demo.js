// =========================================================================
// DEMO DATASET (NOVEMBER 2026)
// =========================================================================

export function getDemoCases() {
    return [
        // Черкаський кущ
        { id: 'demo_c1',  date: '2026-11-04', month: '2026-11', unitId: 'u1',  curator: 'Магера В.В.',   code: 'П-1', source: 'Бодікамера Motorola',   isRepeat: false, points: 8,   comment: 'Зразкова деескалація конфлікту на виклику 102' },
        { id: 'demo_c2',  date: '2026-11-09', month: '2026-11', unitId: 'u1',  curator: 'Магера В.В.',   code: 'В-2', source: 'Бодікамера Motorola',   isRepeat: false, points: -5,  comment: 'Ввімкнення бодікамери на 20-й секунді спілкування' },
        { id: 'demo_c3',  date: '2026-11-12', month: '2026-11', unitId: 'u1',  curator: 'Магера В.В.',   code: 'П-3', source: 'Бодікамера Motorola',   isRepeat: false, points: 7,   comment: 'Юридично бездоганне спілкування під тиском' },
        { id: 'demo_c4',  date: '2026-11-06', month: '2026-11', unitId: 'u2',  curator: 'Онищенко Р.В.', code: 'Б-2', source: 'Бодікамера Motorola',   isRepeat: false, points: -10, comment: 'Водій діставав документи без контролю рук' },
        { id: 'demo_c5',  date: '2026-11-14', month: '2026-11', unitId: 'u2',  curator: 'Онищенко Р.В.', code: 'К-1', source: 'Бодікамера Motorola',   isRepeat: false, points: -7,  comment: 'Формальне роз’яснення ст. 268 КУпАП' },
        { id: 'demo_c6',  date: '2026-11-07', month: '2026-11', unitId: 'u3',  curator: 'Онищенко Р.В.', code: 'Б-3', source: 'Негласне спостереження', isRepeat: true,  points: -18, comment: 'Повторне порушення: напарник залишався в службовому авто' },
        { id: 'demo_c7',  date: '2026-11-11', month: '2026-11', unitId: 'u3',  curator: 'Онищенко Р.В.', code: 'В-1', source: 'Бодікамера Motorola',   isRepeat: false, points: -10, comment: 'Безпідставне переривання запису в конфліктний момент' },
        { id: 'demo_c8',  date: '2026-11-16', month: '2026-11', unitId: 'u3',  curator: 'Онищенко Р.В.', code: 'К-3', source: 'Бодікамера Motorola',   isRepeat: false, points: -8,  comment: 'Недостатня доказова база на відео' },
        { id: 'demo_c9',  date: '2026-11-18', month: '2026-11', unitId: 'u3',  curator: 'Онищенко Р.В.', code: 'З-2', source: 'Негласне спостереження', isRepeat: false, points: -3,  comment: 'Жетон закритий верхнім одягом' },
        { id: 'demo_c10', date: '2026-11-10', month: '2026-11', unitId: 'u4',  curator: 'Онищенко Р.В.', code: 'П-5', source: 'Негласне спостереження', isRepeat: false, points: 5,   comment: 'Допомога водію похилого віку на автодорозі' },
        { id: 'demo_c11', date: '2026-11-13', month: '2026-11', unitId: 'u5',  curator: 'Онищенко Р.В.', code: 'Е-2', source: 'Бодікамера Motorola',   isRepeat: false, points: -5,  comment: 'Підвищений тон без потреби' },
        { id: 'demo_c12', date: '2026-11-15', month: '2026-11', unitId: 'u5',  curator: 'Онищенко Р.В.', code: 'В-3', source: 'Бодікамера Motorola',   isRepeat: false, points: -5,  comment: 'Неправильний ракурс кріплення камери' },
        { id: 'demo_c13', date: '2026-11-19', month: '2026-11', unitId: 'u7',  curator: 'Онищенко Р.В.', code: 'Б-5', source: 'Негласне спостереження', isRepeat: false, points: -8,  comment: 'Відсутність світловідбивного жилета в темну пору' },
        // Уманський кущ
        { id: 'demo_c14', date: '2026-11-05', month: '2026-11', unitId: 'u9',  curator: 'Цибко В.І.',    code: 'П-2', source: 'Бодікамера Motorola',   isRepeat: false, points: 10,  comment: 'Чітка командна робота при затриманні' },
        { id: 'demo_c15', date: '2026-11-08', month: '2026-11', unitId: 'u9',  curator: 'Цибко В.І.',    code: 'П-4', source: 'Бодікамера Motorola',   isRepeat: false, points: 10,  comment: 'Своєчасна домедична допомога при ДТП' },
        { id: 'demo_c16', date: '2026-11-17', month: '2026-11', unitId: 'u9',  curator: 'Цибко В.І.',    code: 'П-5', source: 'Негласне спостереження', isRepeat: false, points: 5,   comment: 'Проактивна допомога громадянам (ліміт +20)' },
        { id: 'demo_c17', date: '2026-11-10', month: '2026-11', unitId: 'u10', curator: 'Цибко В.І.',    code: 'Б-1', source: 'Бодікамера Motorola',   isRepeat: false, points: -10, comment: 'Порушення безпечної дистанції' },
        { id: 'demo_c18', date: '2026-11-14', month: '2026-11', unitId: 'u10', curator: 'Цибко В.І.',    code: 'К-2', source: 'Бодікамера Motorola',   isRepeat: false, points: -10, comment: 'Не названо законну підставу зупинки ТЗ' },
        { id: 'demo_c19', date: '2026-11-11', month: '2026-11', unitId: 'u12', curator: 'Цибко В.І.',    code: 'В-5', source: 'Сервер Motorola / Бази', isRepeat: false, points: -7, comment: 'Несвоєчасне вивантаження записів за 2 зміни' },
        { id: 'demo_c20', date: '2026-11-16', month: '2026-11', unitId: 'u14', curator: 'Цибко В.І.',    code: 'Е-3', source: 'Бодікамера Motorola',   isRepeat: false, points: -8,  comment: 'Піддався на провокацію під час конфлікту' },
        // Звенигородський кущ
        { id: 'demo_c21', date: '2026-11-06', month: '2026-11', unitId: 'u15', curator: 'Кулик Д.І.',    code: 'К-1', source: 'Бодікамера Motorola',   isRepeat: false, points: -7,  comment: 'Не роз’яснено ст. 63 Конституції' },
        { id: 'demo_c22', date: '2026-11-12', month: '2026-11', unitId: 'u15', curator: 'Кулик Д.І.',    code: 'П-1', source: 'Бодікамера Motorola',   isRepeat: false, points: 8,   comment: 'Професійна деескалація конфлікту' },
        { id: 'demo_c23', date: '2026-11-09', month: '2026-11', unitId: 'u17', curator: 'Кулик Д.І.',    code: 'Б-4', source: 'Негласне спостереження', isRepeat: false, points: -15, comment: 'Неналежна фіксація кобури під час служби' },
        { id: 'demo_c24', date: '2026-11-15', month: '2026-11', unitId: 'u17', curator: 'Кулик Д.І.',    code: 'Б-6', source: 'Бодікамера Motorola',   isRepeat: false, points: -10, comment: 'Ігнорування поверхневої перевірки' },
        { id: 'demo_c25', date: '2026-11-18', month: '2026-11', unitId: 'u17', curator: 'Кулик Д.І.',    code: 'В-1', source: 'Бодікамера Motorola',   isRepeat: true,  points: -15, comment: 'Повторне безпідставне вимкнення запису' },
        { id: 'demo_c26', date: '2026-11-13', month: '2026-11', unitId: 'u18', curator: 'Кулик Д.І.',    code: 'З-1', source: 'Негласне спостереження', isRepeat: false, points: -2,  comment: 'Порушення правил носіння однострою' },
        // Золотоніський кущ
        { id: 'demo_c27', date: '2026-11-08', month: '2026-11', unitId: 'u20', curator: 'Артеменко А.В.', code: 'В-4', source: 'Бодікамера Motorola',  isRepeat: false, points: -3,  comment: 'Відсутнє попередження про відеофіксацію' },
        { id: 'demo_c28', date: '2026-11-14', month: '2026-11', unitId: 'u20', curator: 'Артеменко А.В.', code: 'П-3', source: 'Бодікамера Motorola',  isRepeat: false, points: 7,   comment: 'Спокійна робота з конфліктним водієм' },
        { id: 'demo_c29', date: '2026-11-16', month: '2026-11', unitId: 'u21', curator: 'Артеменко А.В.', code: 'К-4', source: 'Бодікамера Motorola',  isRepeat: false, points: -6,  comment: 'Процесуальна неточність у постанові' },
        { id: 'demo_c30', date: '2026-11-19', month: '2026-11', unitId: 'u22', curator: 'Артеменко А.В.', code: 'Б-2', source: 'Бодікамера Motorola',  isRepeat: false, points: -10, comment: 'Втрата контролю за руками під час перевірки' }
    ];
}

export function getDemoActivities() {
    return [
        { id: 'demo_a1',  date: '2026-11-04', month: '2026-11', curator: 'Магера В.В.',   unitId: 'u1',  type: 'motorola',   count: 6, note: 'Перевірено 6 епізодів ГРПП та патрулів' },
        { id: 'demo_a2',  date: '2026-11-12', month: '2026-11', curator: 'Магера В.В.',   unitId: 'u1',  type: 'motorola',   count: 4, note: 'Закрито місячну вибірку Motorola (10/10)' },
        { id: 'demo_a3',  date: '2026-11-15', month: '2026-11', curator: 'Магера В.В.',   unitId: 'u1',  type: 'covert',     count: 2, note: '2 виїзди негласного спостереження у вечірній час' },
        { id: 'demo_a4',  date: '2026-11-06', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u2',  type: 'motorola',   count: 7, note: 'Моніторинг записів змін за тиждень' },
        { id: 'demo_a5',  date: '2026-11-07', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u3',  type: 'covert',     count: 2, note: 'Негласне спостереження за нарядами у м. Сміла' },
        { id: 'demo_a6',  date: '2026-11-11', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u3',  type: 'motorola',   count: 10, note: 'Повна перевірка 10 епізодів, виявлено системні недоліки' },
        { id: 'demo_a7',  date: '2026-11-18', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u3',  type: 'briefing',   count: 1, note: 'Позаплановий розбір відео з особовим складом ВП № 2' },
        { id: 'demo_a8',  date: '2026-11-10', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u4',  type: 'motorola',   count: 5, note: 'Плановий моніторинг' },
        { id: 'demo_a9',  date: '2026-11-13', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u5',  type: 'motorola',   count: 6, note: 'Перевірка викликів 102' },
        { id: 'demo_a10', date: '2026-11-19', month: '2026-11', curator: 'Онищенко Р.В.', unitId: 'u7',  type: 'covert',     count: 1, note: 'Нічний виїзд у м. Черкаси' },
        { id: 'demo_a11', date: '2026-11-05', month: '2026-11', curator: 'Цибко В.І.',    unitId: 'u9',  type: 'motorola',   count: 10, note: 'Вибірка 10 епізодів, відібрано 2 відео у золотий фонд' },
        { id: 'demo_a12', date: '2026-11-17', month: '2026-11', curator: 'Цибко В.І.',    unitId: 'u9',  type: 'covert',     count: 2, note: '2 виїзди по Уманському РУП — без зауважень' },
        { id: 'demo_a13', date: '2026-11-10', month: '2026-11', curator: 'Цибко В.І.',    unitId: 'u10', type: 'motorola',   count: 8, note: 'Моніторинг КУпАП та тактики' },
        { id: 'demo_a14', date: '2026-11-14', month: '2026-11', curator: 'Цибко В.І.',    unitId: 'u11', type: 'motorola',   count: 5, note: 'Планова перевірка' },
        { id: 'demo_a15', date: '2026-11-06', month: '2026-11', curator: 'Кулик Д.І.',    unitId: 'u15', type: 'motorola',   count: 9, note: 'Перевірка змін Звенигородського РВП' },
        { id: 'demo_a16', date: '2026-11-09', month: '2026-11', curator: 'Кулик Д.І.',    unitId: 'u17', type: 'covert',     count: 2, note: 'Виїзд у м. Шпола, виявлено порушення тактики' },
        { id: 'demo_a17', date: '2026-11-15', month: '2026-11', curator: 'Кулик Д.І.',    unitId: 'u17', type: 'motorola',   count: 10, note: 'Посилений моніторинг бодікамер' },
        { id: 'demo_a18', date: '2026-11-17', month: '2026-11', curator: 'Магера В.В.',   unitId: 'u17', type: 'crosscheck', count: 2, note: 'Перехресний аудит відеозаписів ВПД № 2 (м. Шпола)' },
        { id: 'demo_a19', date: '2026-11-08', month: '2026-11', curator: 'Артеменко А.В.', unitId: 'u20', type: 'motorola',  count: 10, note: 'Виконано місячну норму по Золотоніському РВП' },
        { id: 'demo_a20', date: '2026-11-14', month: '2026-11', curator: 'Артеменко А.В.', unitId: 'u20', type: 'covert',    count: 2, note: '2 виїзди негласного спостереження' },
        { id: 'demo_a21', date: '2026-11-16', month: '2026-11', curator: 'Артеменко А.В.', unitId: 'u21', type: 'motorola',  count: 6, note: 'Перевірка адмінпрактики' },
        { id: 'demo_a22', date: '2026-11-19', month: '2026-11', curator: 'Артеменко А.В.', unitId: 'u22', type: 'motorola',  count: 5, note: 'Плановий моніторинг смт Чорнобай' }
    ];
}

