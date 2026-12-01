import {
    ACTIVITY_TYPES,
    BLOCKS,
    CLUSTERS,
    CLUSTERS_ORDER,
    CRITERIA,
    CURATORS,
    UNITS,
    getMonthLabel,
    getMonthOptions
} from './config.js';
import { getDemoActivities, getDemoCases } from './demo.js';
import {
    buildHierarchicalUnitOptionsHtml,
    calculateAllUnitsStats,
    compareUnitsByRank,
    getCriterionByCode,
    getMonthActivities,
    getMonthCases,
    getPreviousMonthKey,
    getUnitById,
    getZoneInfo
} from './engine.js';
import {
    canDelete,
    canEdit,
    canEditUnit,
    getEditableUnits,
    getForeignUnits,
    isAdmin,
    isMonthEditable,
    saveToStorage,
    state
} from './state.js';
import {
    apiChangePassword,
    apiCommentAudit,
    apiDeleteUser,
    apiListAudits,
    apiListUsers,
    apiLogin,
    apiLogout,
    apiResetPassword,
    apiReviewAudit,
    apiSaveUnits,
    apiSaveUser,
    apiSubmitAudit,
    apiUnlockUser,
    queueBatch,
    queueDelete,
    queueUpsert,
    syncNow
} from './sync.js';
import {
    escapeHtml,
    formatDateUA,
    formatNum,
    getDefaultDateForMonth,
    getLocalTodayISO,
    showToast
} from './utils.js';

// =========================================================================
// VIEW RENDERING
// =========================================================================

function toggleEl(id, show) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('hidden', !show);
}

export function updateAuthUI() {
    const u = state.currentUser;
    const monthOpen = isMonthEditable(state.selectedMonth);
    const editable = canEdit() && monthOpen;
    const deletable = canDelete();
    const admin = isAdmin();
    const loggedInWithSync = Boolean(state.syncUrl) && Boolean(u);
    const needsLogin = Boolean(state.syncUrl) && !u;

    const nameEl = document.getElementById('auth-user-name');
    const roleEl = document.getElementById('auth-user-role');
    if (nameEl && roleEl) {
        if (u) {
            nameEl.textContent = `${u.login} · ${u.name}`;
            roleEl.textContent = u.role === 'admin' ? 'Адміністратор' : 'Куратор';
        } else {
            nameEl.textContent = 'Гість';
            roleEl.textContent = state.syncUrl ? 'Лише перегляд' : 'Локальний режим';
        }
    }

    toggleEl('btn-sidebar-login', needsLogin);
    toggleEl('btn-header-login', needsLogin);
    toggleEl('auth-user-actions', Boolean(u));
    toggleEl('nav-admin-section', admin);
    toggleEl('nav-audits-btn', loggedInWithSync);
    toggleEl('btn-cross-audit', loggedInWithSync);

    toggleEl('btn-add-case', editable);
    toggleEl('btn-add-activity', editable);
    toggleEl('btn-demo', deletable);
    toggleEl('btn-import-json', deletable);
    toggleEl('btn-clear-month', deletable);
}

export function updateNavActiveState() {
    updateAuthUI();

    document.querySelectorAll('.nav-btn').forEach(btn => {
        const isActive = btn.dataset.nav === state.activeTab;
        const wasHidden = btn.classList.contains('hidden');
        const displayCls = wasHidden ? 'hidden' : 'flex';
        if (isActive) {
            btn.className = `nav-btn ${displayCls} w-full items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold bg-[#d97706] text-white shadow-md shadow-amber-900/20 transition-all cursor-pointer`;
        } else {
            btn.className = `nav-btn ${displayCls} w-full items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-all cursor-pointer`;
        }
    });

    const navCasesBadge = document.getElementById('nav-cases-count');
    if (navCasesBadge) navCasesBadge.textContent = getMonthCases().length;

    const navBadge = document.getElementById('nav-activities-count');
    if (navBadge) navBadge.textContent = getMonthActivities().length;

    const navAuditsBadge = document.getElementById('nav-audits-count');
    if (navAuditsBadge) {
        const pendingCnt = (state.audits || []).filter(a => a.status === 'pending').length;
        navAuditsBadge.textContent = pendingCnt;
        navAuditsBadge.className = pendingCnt > 0
            ? 'text-[11px] px-2 py-0.5 rounded-md bg-red-500 text-white font-bold'
            : 'text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300';
    }

    const hasDemo = state.cases.some(c => String(c.id).startsWith('demo_')) ||
        state.activities.some(a => String(a.id).startsWith('demo_'));
    const demoLabel = document.getElementById('btn-demo-label');
    if (demoLabel) demoLabel.textContent = hasDemo ? 'Прибрати демо' : 'Демо-дані';

    const titleMap = {
        overview: 'Загальний рейтинг області',
        cases: 'Реєстр оцінок (кейсів)',
        activities: 'Журнал проведених заходів',
        audits: 'Перехресний аудит',
        cluster_cherkasy: 'Черкаський кущ (1+7)',
        cluster_uman: 'Уманський кущ (1+5)',
        cluster_zvenyhorodka: 'Звенигородський кущ (1+4)',
        cluster_zolotonosha: 'Золотоніський кущ (1+2)',
        matrix: 'Матриця балів та правила оцінювання',
        admin: 'Адміністрування — користувачі та куратори'
    };
    document.getElementById('page-title').textContent = titleMap[state.activeTab] || 'Дашборд УГІ';
    document.getElementById('print-month-label').textContent = getMonthLabel(state.selectedMonth);
    document.getElementById('print-date-label').textContent = 'Сформовано: ' + new Date().toLocaleDateString('uk-UA');
}

export function renderCurrentView() {
    if (state.activeTab === 'admin' && !isAdmin()) {
        state.activeTab = 'overview';
    }
    if (state.activeTab === 'audits' && (!state.syncUrl || !state.currentUser)) {
        state.activeTab = 'overview';
    }
    populateMonthSelector();
    updateNavActiveState();
    const container = document.getElementById('main-content');

    if (state.chartInstance) {
        state.chartInstance.destroy();
        state.chartInstance = null;
    }

    if (state.activeTab === 'overview') {
        renderOverviewTab(container);
    } else if (state.activeTab === 'cases') {
        renderCasesTab(container);
    } else if (state.activeTab === 'activities') {
        renderActivitiesTab(container);
    } else if (state.activeTab === 'audits') {
        renderAuditsTab(container);
    } else if (state.activeTab.startsWith('cluster_')) {
        renderClusterTab(container, state.activeTab);
    } else if (state.activeTab === 'matrix') {
        renderMatrixTab(container);
    } else if (state.activeTab === 'admin') {
        renderAdminTab(container);
    }

    if (state.activeUnitModalId) {
        renderUnitModalContent(state.activeUnitModalId);
    }

    if (window.lucide) {
        window.lucide.createIcons();
    }
}

// -------------------- TAB 1: OVERVIEW (HIERARCHICAL DEFAULT) --------------------

function buildOverviewTableRowsHtml(allStats) {
    let baseFiltered = allStats;
    if (state.curatorFilter !== 'all') {
        baseFiltered = baseFiltered.filter(u => u.curator === state.curatorFilter);
    }
    if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase().trim();
        baseFiltered = baseFiltered.filter(u =>
            u.name.toLowerCase().includes(q) ||
            u.curator.toLowerCase().includes(q) ||
            CLUSTERS[u.cluster].name.toLowerCase().includes(q)
        );
    }

    let tableRowsHtml = '';
    if (state.viewMode === 'hierarchy') {
        let anyRows = false;
        CLUSTERS_ORDER.forEach(clusterId => {
            const cl = CLUSTERS[clusterId];
            const clUnits = baseFiltered.filter(u => u.cluster === clusterId);
            if (clUnits.length === 0) return;
            anyRows = true;

            const fullClUnits = allStats.filter(u => u.cluster === clusterId);
            const clAvg = fullClUnits.length ? fullClUnits.reduce((s, u) => s + u.score, 0) / fullClUnits.length : 100;
            const clZone = getZoneInfo(clAvg);

            tableRowsHtml += `
                <tr class="bg-slate-900 text-white">
                    <td colspan="9" class="py-2.5 px-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5">
                                <span class="w-2 h-2 rounded-full bg-amber-400"></span>
                                <span class="font-bold text-xs sm:text-sm tracking-wide uppercase">${escapeHtml(cl.name)}</span>
                                <span class="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">${escapeHtml(cl.badge)}</span>
                                <span class="text-xs text-slate-400 hidden md:inline">· ${escapeHtml(cl.curatorsDesc)}</span>
                            </div>
                            <div class="flex items-center gap-3 text-xs">
                                <span class="text-slate-400">Середній по кущу:</span>
                                <span class="font-extrabold text-sm ${clZone.key === 'green' ? 'text-emerald-400' : clZone.key === 'yellow' ? 'text-amber-400' : 'text-red-400'}">${clAvg.toFixed(1)}</span>
                                <button onclick="switchTab('${clusterId}')" class="no-print text-[11px] font-semibold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer">
                                    Відкрити кущ →
                                </button>
                            </div>
                        </div>
                    </td>
                </tr>
            `;

            clUnits.forEach(u => {
                tableRowsHtml += renderOverviewTableRow(u, true);
            });
        });

        if (!anyRows) {
            tableRowsHtml = `<tr><td colspan="9" class="py-10 text-center text-slate-400">Підрозділів за обраним фільтром не знайдено</td></tr>`;
        }
    } else {
        let list = [...baseFiltered];
        if (state.viewMode === 'hub') list = list.filter(u => u.isHub);
        if (state.viewMode === 'tvp') list = list.filter(u => !u.isHub);

        list.sort(compareUnitsByRank);

        if (list.length === 0) {
            tableRowsHtml = `<tr><td colspan="9" class="py-10 text-center text-slate-400">Підрозділів за обраним фільтром не знайдено</td></tr>`;
        } else {
            tableRowsHtml = list.map((u, idx) => renderOverviewTableRow(u, false, idx + 1)).join('');
        }
    }
    return tableRowsHtml;
}

function formatDeltaBadge(delta) {
    if (delta === null || delta === undefined || delta === 0) return '';
    if (delta > 0) {
        return `<span title="Зміна до минулого місяця" class="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">▲ +${formatNum(delta)}</span>`;
    }
    return `<span title="Зміна до минулого місяця" class="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-700">▼ ${formatNum(delta)}</span>`;
}

function isAuditGeneratedId(id) {
    const s = String(id || '');
    return s.startsWith('case_aud_') || s.startsWith('act_aud_');
}

function canEditRecord(rec) {
    if (!rec) return false;
    if (!isAdmin() && state.syncUrl && (isAuditGeneratedId(rec.id) || rec.type === 'crosscheck')) return false;
    return canEditUnit(rec.unitId, rec.month);
}

function parseCrossAuditComment(comment) {
    const str = String(comment || '');
    const m = str.match(/^\[Перехресний аудит\s*·\s*провів:\s*([^\]]+)\]\s*([\s\S]*)$/);
    if (!m) return { isCrossAudit: false, auditor: '', text: str };
    return { isCrossAudit: true, auditor: m[1].trim(), text: m[2].trim() };
}

function renderOverviewTab(container) {
    const allStats = calculateAllUnitsStats();
    const monthCases = getMonthCases();
    const monthActs = getMonthActivities();

    const totalUnits = allStats.length || 1;
    const hubCount = allStats.filter(u => u.isHub).length;
    const tvpCount = allStats.length - hubCount;
    const avgScore = allStats.reduce((sum, u) => sum + u.score, 0) / totalUnits;
    const prevAvg = allStats.some(u => u.prevScore !== null)
        ? allStats.reduce((sum, u) => sum + (u.prevScore ?? 100), 0) / totalUnits
        : null;
    const avgDelta = prevAvg !== null ? Number((avgScore - prevAvg).toFixed(1)) : null;

    const greenCount = allStats.filter(u => u.zone.key === 'green').length;
    const yellowCount = allStats.filter(u => u.zone.key === 'yellow').length;
    const redCount = allStats.filter(u => u.zone.key === 'red').length;

    const totalMotDone = allStats.reduce((s, u) => s + Math.min(10, u.motorolaCount), 0);
    const totalCovDone = allStats.reduce((s, u) => s + Math.min(2, u.covertCount), 0);
    const planTarget = totalUnits * 12;
    const planPct = Math.round(((totalMotDone + totalCovDone) / planTarget) * 100);

    const monthLabel = getMonthLabel(state.selectedMonth);
    const monthClosedNotice = (state.syncUrl && state.currentUser && !isAdmin() && !isMonthEditable(state.selectedMonth)) ? `
        <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5 no-print">
            <i data-lucide="lock" class="w-4 h-4 text-amber-600 shrink-0"></i>
            <span><b>${monthLabel}</b> вже закрито для редагування кураторами (минулий місяць відкритий лише перші 5 днів нового місяця). Зміни може вносити лише адміністратор.</span>
        </div>
    ` : '';

    const emptyBannerHtml = (monthCases.length === 0 && monthActs.length === 0) ? `
        <div class="bg-gradient-to-r from-[#0f172a] to-slate-800 rounded-2xl p-5 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md no-print">
            <div class="flex items-start gap-3.5">
                <div class="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                    <i data-lucide="sparkles" class="w-6 h-6"></i>
                </div>
                <div>
                    <h3 class="font-bold text-base">За ${monthLabel} дані ще не внесено</h3>
                    <p class="text-sm text-slate-300 mt-0.5">Усі 22 підрозділи мають стартові 100 балів.${canDelete() ? ' Додайте перший кейс або завантажте демо-набір, щоб побачити ієрархічний рейтинг та аналітику в дії.' : ''}</p>
                </div>
            </div>
            ${canDelete() ? `
            <button onclick="onEmptyBannerDemoClick()" class="px-4 py-2.5 rounded-xl bg-[#d97706] hover:bg-amber-600 text-white text-sm font-semibold shadow-sm shrink-0 transition-colors cursor-pointer">
                Завантажити демо-дані (Листопад 2026)
            </button>` : ''}
        </div>
    ` : '';

    const tableRowsHtml = buildOverviewTableRowsHtml(allStats);
    const blockCounts = {};
    BLOCKS.filter(b => !b.isBonus).forEach(b => { blockCounts[b.id] = 0; });
    const codeMap = {};

    monthCases.forEach(c => {
        const crit = getCriterionByCode(c.code);
        if (crit && !BLOCKS.find(b => b.id === crit.block)?.isBonus) {
            blockCounts[crit.block] = (blockCounts[crit.block] || 0) + 1;
            if (!codeMap[c.code]) {
                codeMap[c.code] = { code: c.code, name: crit.name, count: 0, totalPts: 0 };
            }
            codeMap[c.code].count++;
            codeMap[c.code].totalPts += (Number(c.points) || 0);
        }
    });

    const top5Codes = Object.values(codeMap)
        .sort((a, b) => b.count - a.count || a.totalPts - b.totalPts)
        .slice(0, 5);
    const maxTopCount = top5Codes.length ? top5Codes[0].count : 1;

    container.innerHTML = `
        ${monthClosedNotice}
        ${emptyBannerHtml}

        <!-- 5 KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm card-print">
                <div class="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>Середній бал</span>
                    <i data-lucide="award" class="w-4 h-4 text-[#d97706]"></i>
                </div>
                <div class="mt-2 flex items-baseline gap-2 flex-wrap">
                    <span class="text-3xl font-extrabold text-slate-900">${avgScore.toFixed(1)}</span>
                    <span class="text-xs text-slate-400 font-medium">/ 100</span>
                    ${formatDeltaBadge(avgDelta)}
                </div>
                <div class="mt-1 text-xs text-slate-500">${hubCount} кущі · ${tvpCount} ТВП області</div>
            </div>

            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm border-l-4 border-l-[#10b981] card-print">
                <div class="flex items-center justify-between text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                    <span>Зелена зона</span>
                    <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-[10px]">85+</span>
                </div>
                <div class="mt-2 flex items-baseline gap-2">
                    <span class="text-3xl font-extrabold text-emerald-600">${greenCount}</span>
                    <span class="text-xs text-slate-400">підрозділів</span>
                </div>
                <div class="mt-1 text-xs text-slate-500">${Math.round((greenCount / totalUnits) * 100)}% від області</div>
            </div>

            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm border-l-4 border-l-[#f59e0b] card-print">
                <div class="flex items-center justify-between text-xs font-semibold text-amber-700 uppercase tracking-wider">
                    <span>Жовта зона</span>
                    <span class="px-1.5 py-0.5 rounded bg-amber-50 text-[10px]">65–84</span>
                </div>
                <div class="mt-2 flex items-baseline gap-2">
                    <span class="text-3xl font-extrabold text-amber-600">${yellowCount}</span>
                    <span class="text-xs text-slate-400">підрозділів</span>
                </div>
                <div class="mt-1 text-xs text-slate-500">Потребують уваги куратора</div>
            </div>

            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm border-l-4 border-l-[#ef4444] card-print">
                <div class="flex items-center justify-between text-xs font-semibold text-red-700 uppercase tracking-wider">
                    <span>Червона зона</span>
                    <span class="px-1.5 py-0.5 rounded bg-red-50 text-[10px]">&lt; 65</span>
                </div>
                <div class="mt-2 flex items-baseline gap-2">
                    <span class="text-3xl font-extrabold text-red-600">${redCount}</span>
                    <span class="text-xs text-slate-400">підрозділів</span>
                </div>
                <div class="mt-1 text-xs text-slate-500">Посилений контроль УГІ</div>
            </div>

            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm card-print">
                <div class="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>План заходів</span>
                    <i data-lucide="activity" class="w-4 h-4 text-blue-600"></i>
                </div>
                <div class="mt-2 flex items-baseline gap-2">
                    <span class="text-3xl font-extrabold text-slate-900">${planPct}%</span>
                    <span class="text-xs text-slate-400">(${totalMotDone + totalCovDone}/${planTarget})</span>
                </div>
                <div class="mt-1.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-blue-600 rounded-full" style="width: ${planPct}%"></div>
                </div>
            </div>
        </div>

        <!-- Ranking Table Card -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden card-print">
            <!-- Mode Switcher Pills + Filters -->
            <div class="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 no-print">
                <div class="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 gap-0.5">
                    <button onclick="setViewMode('hierarchy')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${state.viewMode === 'hierarchy' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Кущ → ТВП (ієрархія)</button>
                    <button onclick="setViewMode('score')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${state.viewMode === 'score' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">За балами (усі ${allStats.length})</button>
                    <button onclick="setViewMode('hub')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${state.viewMode === 'hub' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Ліга 1: Кущові (${hubCount})</button>
                    <button onclick="setViewMode('tvp')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${state.viewMode === 'tvp' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Ліга 2: ТВП (${tvpCount})</button>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <select onchange="setCuratorFilter(this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50 focus:outline-none focus:border-[#d97706]">
                        <option value="all" ${state.curatorFilter === 'all' ? 'selected' : ''}>Усі куратори (${CURATORS.length})</option>
                        ${CURATORS.map(c => `<option value="${escapeHtml(c)}" ${state.curatorFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                    </select>

                    <div class="relative">
                        <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
                        <input type="text" id="search-input" value="${escapeHtml(state.searchQuery)}" oninput="setSearchQuery(this.value)" placeholder="Пошук ТВП чи куратора..." class="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#d97706] w-44 sm:w-52">
                    </div>
                </div>
            </div>

            <!-- Table -->
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th class="py-3 px-4 w-16 text-center">${state.viewMode === 'hierarchy' ? 'Ранг' : 'Місце'}</th>
                            <th class="py-3 px-4">Підрозділ (Кущ → ТВП)</th>
                            <th class="py-3 px-4">Кущ</th>
                            <th class="py-3 px-4">Куратор</th>
                            <th class="py-3 px-4 text-center">Штрафи</th>
                            <th class="py-3 px-4 text-center">Бонуси</th>
                            <th class="py-3 px-4 text-center">Заходи (Мот / Негл)</th>
                            <th class="py-3 px-4 text-right">Бал</th>
                            <th class="py-3 px-4 text-center">Світлофор</th>
                        </tr>
                    </thead>
                    <tbody id="overview-table-body" class="divide-y divide-slate-100 text-sm">
                        ${tableRowsHtml}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Analytics Row -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- Bar Chart: Penalties by 5 Blocks -->
            <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm card-print">
                <div class="flex items-center justify-between mb-4">
                    <div>
                        <h3 class="font-bold text-slate-900 text-sm">Порушення за 5 блоками матриці</h3>
                        <p class="text-xs text-slate-500">Кількість зафіксованих порушень за ${monthLabel}</p>
                    </div>
                    <i data-lucide="bar-chart-2" class="w-4 h-4 text-slate-400"></i>
                </div>
                <div class="h-64 relative">
                    <canvas id="blocks-chart"></canvas>
                </div>
            </div>

            <!-- Top-5 Violation Codes -->
            <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm card-print">
                <div class="flex items-center justify-between mb-4">
                    <div>
                        <h3 class="font-bold text-slate-900 text-sm">Топ-5 найчастіших кодів порушень</h3>
                        <p class="text-xs text-slate-500">Типові недоліки по області за обраний місяць</p>
                    </div>
                    <i data-lucide="alert-octagon" class="w-4 h-4 text-red-500"></i>
                </div>
                ${top5Codes.length === 0 ? `
                    <div class="h-56 flex flex-col items-center justify-center text-slate-400 text-sm">
                        <i data-lucide="check-circle-2" class="w-10 h-10 text-emerald-400 mb-2"></i>
                        <span>Порушень за цей місяць ще не зафіксовано</span>
                    </div>
                ` : `
                    <div class="space-y-3.5">
                        ${top5Codes.map(item => {
                            const pct = Math.round((item.count / maxTopCount) * 100);
                            return `
                                <div>
                                    <div class="flex items-center justify-between text-xs mb-1">
                                        <div class="flex items-center gap-2 min-w-0">
                                            <span class="font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 shrink-0">${item.code}</span>
                                            <span class="font-medium text-slate-800 truncate">${item.name}</span>
                                        </div>
                                        <div class="shrink-0 ml-2 text-right">
                                            <span class="font-bold text-slate-900">${item.count} раз.</span>
                                            <span class="text-red-600 font-semibold ml-1">(${formatNum(item.totalPts)} б.)</span>
                                        </div>
                                    </div>
                                    <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div class="h-full bg-gradient-to-r from-red-500 to-amber-500 rounded-full" style="width: ${pct}%"></div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>
        </div>
    `;

    const ctx = document.getElementById('blocks-chart');
    if (ctx && window.Chart) {
        const penaltyBlocks = BLOCKS.filter(b => !b.isBonus);
        state.chartInstance = new window.Chart(ctx, {
            type: 'bar',
            data: {
                labels: penaltyBlocks.map(b => b.short),
                datasets: [{
                    label: 'Виявлено порушень',
                    data: penaltyBlocks.map(b => blockCounts[b.id] || 0),
                    backgroundColor: penaltyBlocks.map(b => b.color + 'cc'),
                    borderColor: penaltyBlocks.map(b => b.color),
                    borderWidth: 1.5,
                    borderRadius: 8,
                    maxBarThickness: 44
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 10,
                        cornerRadius: 8
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { stepSize: 1, precision: 0, color: '#64748b', font: { size: 11 } },
                        grid: { color: '#f1f5f9' }
                    },
                    x: {
                        ticks: { color: '#334155', font: { size: 11, weight: '500' } },
                        grid: { display: false }
                    }
                }
            }
        });
    }
}

function renderOverviewTableRow(u, isHierarchyMode, flatIndex = null) {
    const isHubRow = isHierarchyMode && u.isHub;
    const rowBg = isHubRow
        ? 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] font-medium'
        : 'hover:bg-slate-50/90';

    const unitNameCell = isHierarchyMode
        ? (u.isHub
            ? `<div class="flex items-center gap-2">
                   <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-[#0f172a] text-amber-400 tracking-wider shrink-0">КУЩ</span>
                   <span class="font-bold text-slate-900 group-hover:text-[#d97706] transition-colors">${u.name}</span>
               </div>`
            : `<div class="flex items-center gap-2 pl-5 sm:pl-7">
                   <span class="text-slate-400 font-bold select-none">↳</span>
                   <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">ТВП</span>
                   <span class="font-medium text-slate-800 group-hover:text-[#d97706] transition-colors">${u.name}</span>
               </div>`)
        : `<div class="flex items-center gap-2">
               <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600 border border-slate-200'} shrink-0">${u.isHub ? 'КУЩ' : 'ТВП'}</span>
               <span class="font-semibold text-slate-900 group-hover:text-[#d97706] transition-colors">${u.name}</span>
           </div>`;

    return `
        <tr onclick="openUnitModal('${u.id}')" class="${rowBg} transition-colors cursor-pointer group">
            <td class="py-3 px-4 text-center font-bold text-slate-500 text-xs">#${flatIndex !== null ? flatIndex : u.rank}</td>
            <td class="py-3 px-4">${unitNameCell}</td>
            <td class="py-3 px-4 text-slate-600 text-xs">${escapeHtml(CLUSTERS[u.cluster].shortName)}</td>
            <td class="py-3 px-4 text-slate-700 text-xs font-medium">${escapeHtml(u.curator)}</td>
            <td class="py-3 px-4 text-center">
                ${u.penalties < 0
                    ? `<span class="font-semibold text-red-600">${formatNum(u.penalties)}</span> <span class="text-[11px] text-slate-400">(${u.penaltyCount})</span>`
                    : `<span class="text-slate-300">0</span>`}
            </td>
            <td class="py-3 px-4 text-center">
                ${u.effectiveBonuses > 0
                    ? `<span class="font-semibold text-emerald-600">+${formatNum(u.effectiveBonuses)}</span>${u.bonusCapped ? ` <span title="Досягнуто ліміт +20 (фактично +${u.rawBonuses})" class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">ліміт</span>` : ''}`
                    : `<span class="text-slate-300">0</span>`}
            </td>
            <td class="py-3 px-4 text-center text-xs whitespace-nowrap">
                <span class="inline-flex items-center px-2 py-0.5 rounded-md ${u.motorolaCount >= 10 ? 'bg-emerald-50 text-emerald-700 font-semibold' : 'bg-slate-100 text-slate-600'}">${u.motorolaCount}/10</span>
                <span class="text-slate-300 mx-0.5">/</span>
                <span class="inline-flex items-center px-2 py-0.5 rounded-md ${u.covertCount >= 2 ? 'bg-emerald-50 text-emerald-700 font-semibold' : 'bg-slate-100 text-slate-600'}">${u.covertCount}/2</span>
            </td>
            <td class="py-3 px-4 text-right whitespace-nowrap">
                <div class="inline-flex items-center justify-end gap-1.5">
                    ${formatDeltaBadge(u.scoreDelta)}
                    <span class="text-base font-extrabold ${u.zone.textClass}">${formatNum(u.score)}</span>
                </div>
            </td>
            <td class="py-3 px-4 text-center">
                <div class="inline-flex flex-col items-center gap-0.5">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${u.zone.badgeClass}">
                        <span class="w-2 h-2 rounded-full ${u.zone.dotClass}"></span>
                        ${u.zone.label}
                    </span>
                    ${!u.isInspected ? `<span class="text-[10px] font-medium text-slate-400">Не перевірявся</span>` : ''}
                </div>
            </td>
        </tr>
    `;
}

// -------------------- TAB 2: ACTIVITIES JOURNAL (HIERARCHICAL QUOTA TABLE) --------------------

function renderActivitiesTab(container) {
    const allStats = calculateAllUnitsStats();
    const monthActs = getMonthActivities();

    let filteredActs = monthActs;
    if (state.actFilterCurator !== 'all') filteredActs = filteredActs.filter(a => a.curator === state.actFilterCurator);
    if (state.actFilterType !== 'all') filteredActs = filteredActs.filter(a => a.type === state.actFilterType);
    if (state.actFilterUnit !== 'all') filteredActs = filteredActs.filter(a => a.unitId === state.actFilterUnit);

    const defaultDate = getDefaultDateForMonth(state.selectedMonth);

    let normRowsHtml = '';
    CLUSTERS_ORDER.forEach(clusterId => {
        const cl = CLUSTERS[clusterId];
        let clUnits = allStats.filter(u => u.cluster === clusterId);
        if (state.normFilterCurator !== 'all') {
            clUnits = clUnits.filter(u => u.curator === state.normFilterCurator);
        }
        if (clUnits.length === 0) return;

        normRowsHtml += `
            <tr class="bg-slate-900 text-white">
                <td colspan="6" class="py-2 px-4 text-xs font-bold uppercase tracking-wider">
                    ${cl.name} <span class="text-amber-400 ml-1">(${cl.badge})</span>
                </td>
            </tr>
        `;

        clUnits.forEach(u => {
            const motPct = Math.min(100, Math.round((u.motorolaCount / 10) * 100));
            const covPct = Math.min(100, Math.round((u.covertCount / 2) * 100));
            normRowsHtml += `
                <tr class="${u.isHub ? 'bg-slate-900/[0.03]' : ''} hover:bg-slate-50/80">
                    <td class="py-2.5 px-4">
                        ${u.isHub
                            ? `<div class="flex items-center gap-2"><span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#0f172a] text-amber-400">КУЩ</span><span class="font-bold text-slate-900">${u.name}</span></div>`
                            : `<div class="flex items-center gap-2 pl-5"><span class="text-slate-400 font-bold">↳</span><span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">ТВП</span><span class="font-medium text-slate-800">${u.name}</span></div>`}
                    </td>
                    <td class="py-2.5 px-4 text-slate-600 font-medium">${escapeHtml(u.curator)}</td>
                    <td class="py-2.5 px-4">
                        <div class="flex items-center gap-2">
                            <div class="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div class="h-full rounded-full ${u.motorolaCount >= 10 ? 'bg-emerald-500' : 'bg-blue-500'}" style="width: ${motPct}%"></div>
                            </div>
                            <span class="font-bold w-10 text-right ${u.motorolaCount >= 10 ? 'text-emerald-600' : 'text-slate-700'}">${u.motorolaCount}/10</span>
                        </div>
                    </td>
                    <td class="py-2.5 px-4">
                        <div class="flex items-center gap-2">
                            <div class="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div class="h-full rounded-full ${u.covertCount >= 2 ? 'bg-emerald-500' : 'bg-purple-500'}" style="width: ${covPct}%"></div>
                            </div>
                            <span class="font-bold w-8 text-right ${u.covertCount >= 2 ? 'text-emerald-600' : 'text-slate-700'}">${u.covertCount}/2</span>
                        </div>
                    </td>
                    <td class="py-2.5 px-4 text-center font-semibold text-slate-700">${u.briefingCount > 0 ? u.briefingCount : '<span class="text-slate-300">0</span>'}</td>
                    <td class="py-2.5 px-4 text-center font-semibold text-indigo-700">${u.crosscheckCount > 0 ? u.crosscheckCount : '<span class="text-slate-300">0</span>'}</td>
                </tr>
            `;
        });
    });

    const editable = canEdit() && isMonthEditable(state.selectedMonth);
    const deletable = canDelete();
    const canAddAny = editable && getEditableUnits().length > 0;
    const isLockedCurator = Boolean(state.syncUrl) && !isAdmin() && Boolean(state.currentUser?.name);
    const hasActionsCol = editable || deletable;

    container.innerHTML = `
        ${canAddAny ? `
        <!-- Inline Quick Form -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm no-print">
            <div class="flex items-center gap-2.5 mb-4">
                <div class="w-8 h-8 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center">
                    <i data-lucide="calendar-plus" class="w-4 h-4"></i>
                </div>
                <div>
                    <h2 class="font-bold text-slate-900 text-sm">Швидка фіксація проведеного заходу</h2>
                    <p class="text-xs text-slate-500">Моніторинг бодікамер Motorola, негласне спостереження, цільовий інструктаж або перехресний аудит</p>
                </div>
            </div>

            <form id="form-activity-inline" onsubmit="submitActivityForm(event, 'inline')" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Дата</label>
                    <input type="date" id="act-inline-date" value="${defaultDate}" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Підрозділ (Кущ → підпорядковані ТВП)</label>
                    <select id="act-inline-unit" onchange="onUnitSelectChange(this.value, 'act-inline-curator')" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                        ${buildHierarchicalUnitOptionsHtml(false, true)}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Куратор</label>
                    <select id="act-inline-curator" ${isLockedCurator ? 'disabled' : ''} required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900 disabled:bg-slate-100 disabled:text-slate-600">
                        ${CURATORS.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Тип заходу</label>
                    <select id="act-inline-type" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                        <option value="motorola">Моніторинг бодікамер Motorola</option>
                        <option value="covert">Негласне спостереження</option>
                        <option value="briefing">Цільовий інструктаж</option>
                        ${!isLockedCurator ? '<option value="crosscheck">Перехресний аудит</option>' : ''}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">К-сть епізодів / виїздів</label>
                    <input type="number" id="act-inline-count" min="1" max="50" value="2" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                </div>
                <div class="sm:col-span-2 lg:col-span-5">
                    <input type="text" id="act-inline-note" maxlength="2000" placeholder="Примітка / результат (наприклад: переглянуто 3 нічні зміни, зауваження щодо КУпАП)..." class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                </div>
                <div>
                    <button type="submit" class="w-full py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer">
                        + Додати захід
                    </button>
                </div>
            </form>
        </div>
        ` : ''}

        <!-- Hierarchical Monthly Quota Table -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden card-print">
            <div class="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 class="font-bold text-slate-900 text-sm">Виконання місячної норми моніторингу (Кущ → ТВП)</h3>
                    <p class="text-xs text-slate-500">Норма на кожен підрозділ: <b>10 епізодів Motorola</b> та <b>2 виїзди негласного спостереження</b></p>
                </div>
                <select onchange="setNormFilterCurator(this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50 no-print">
                    <option value="all" ${state.normFilterCurator === 'all' ? 'selected' : ''}>Усі куратори</option>
                    ${CURATORS.map(c => `<option value="${escapeHtml(c)}" ${state.normFilterCurator === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                </select>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th class="py-2.5 px-4">Підрозділ</th>
                            <th class="py-2.5 px-4">Куратор</th>
                            <th class="py-2.5 px-4 w-56">Бодікамери Motorola (ціль: 10)</th>
                            <th class="py-2.5 px-4 w-48">Негласне спост. (ціль: 2)</th>
                            <th class="py-2.5 px-4 text-center">Інструктажі</th>
                            <th class="py-2.5 px-4 text-center">Аудит</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-xs">
                        ${normRowsHtml}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Activity Log Table -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden card-print">
            <div class="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <h3 class="font-bold text-slate-900 text-sm">Журнал проведених заходів (${filteredActs.length})</h3>
                <div class="flex flex-wrap items-center gap-2 no-print">
                    <select onchange="setActFilter('curator', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="all" ${state.actFilterCurator === 'all' ? 'selected' : ''}>Усі куратори</option>
                        ${CURATORS.map(c => `<option value="${escapeHtml(c)}" ${state.actFilterCurator === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                    </select>
                    <select onchange="setActFilter('type', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="all" ${state.actFilterType === 'all' ? 'selected' : ''}>Усі типи заходів</option>
                        <option value="motorola" ${state.actFilterType === 'motorola' ? 'selected' : ''}>Моніторинг Motorola</option>
                        <option value="covert" ${state.actFilterType === 'covert' ? 'selected' : ''}>Негласне спостереження</option>
                        <option value="briefing" ${state.actFilterType === 'briefing' ? 'selected' : ''}>Цільовий інструктаж</option>
                        <option value="crosscheck" ${state.actFilterType === 'crosscheck' ? 'selected' : ''}>Перехресний аудит</option>
                    </select>
                    <select id="act-filter-unit-sel" onchange="setActFilter('unit', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 max-w-[220px]">
                        ${buildHierarchicalUnitOptionsHtml(true)}
                    </select>
                </div>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th class="py-3 px-4">Дата</th>
                            <th class="py-3 px-4">Підрозділ</th>
                            <th class="py-3 px-4">Куратор</th>
                            <th class="py-3 px-4">Тип заходу</th>
                            <th class="py-3 px-4 text-center">К-сть</th>
                            <th class="py-3 px-4">Примітка</th>
                            ${hasActionsCol ? `<th class="py-3 px-4 text-right no-print">Дія</th>` : ''}
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-xs">
                        ${filteredActs.length === 0 ? `
                            <tr><td colspan="${hasActionsCol ? 7 : 6}" class="py-10 text-center text-slate-400">Записів у журналі за обраними фільтрами немає</td></tr>
                        ` : filteredActs.map(a => {
                            const u = getUnitById(a.unitId);
                            const t = ACTIVITY_TYPES[a.type] || ACTIVITY_TYPES.motorola;
                            return `
                                <tr class="hover:bg-slate-50/80">
                                    <td class="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">${formatDateUA(a.date)}</td>
                                    <td class="py-3 px-4 font-semibold text-slate-900">
                                        ${u ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded mr-1.5 ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600'}">${u.isHub ? 'КУЩ' : 'ТВП'}</span>${u.name}` : escapeHtml(a.unitId)}
                                    </td>
                                    <td class="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">${escapeHtml(a.curator)}</td>
                                    <td class="py-3 px-4">
                                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${t.color}">${t.label}</span>
                                    </td>
                                    <td class="py-3 px-4 text-center font-bold text-slate-900">${Number(a.count) || 0}</td>
                                    <td class="py-3 px-4 text-slate-600 max-w-xs">${escapeHtml(a.note || '—')}</td>
                                    ${hasActionsCol ? `
                                    <td class="py-3 px-4 text-right no-print whitespace-nowrap">
                                        ${canEditRecord(a) ? `
                                        <button data-id="${escapeHtml(a.id)}" onclick="openEditActivityModal(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer" title="Редагувати запис">
                                            <i data-lucide="pencil" class="w-4 h-4"></i>
                                        </button>` : ''}
                                        ${deletable ? `
                                        <button data-id="${escapeHtml(a.id)}" onclick="requestDeleteActivity(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer" title="Видалити запис">
                                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                                        </button>` : ''}
                                    </td>` : ''}
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    const filterUnitSel = document.getElementById('act-filter-unit-sel');
    if (filterUnitSel) filterUnitSel.value = state.actFilterUnit;
    const inlineUnitSel = document.getElementById('act-inline-unit');
    if (inlineUnitSel) {
        const d = state.inlineDraft;
        if (d && canEditUnit(d.unitId)) {
            inlineUnitSel.value = d.unitId;
            document.getElementById('act-inline-type').value = d.type;
            document.getElementById('act-inline-count').value = d.count;
        }
        onUnitSelectChange(inlineUnitSel.value, 'act-inline-curator');
        if (isCuratorLocked()) {
            ensureSelectOption(document.getElementById('act-inline-curator'), state.currentUser.name);
        } else if (d && CURATORS.includes(d.curator)) {
            document.getElementById('act-inline-curator').value = d.curator;
        }
    }
}

// -------------------- TABS 3–6: DEDICATED CLUSTER TABS --------------------

function renderClusterTab(container, clusterId) {
    const cluster = CLUSTERS[clusterId];
    const allStats = calculateAllUnitsStats();
    const clusterUnits = allStats.filter(u => u.cluster === clusterId);
    const hubUnit = clusterUnits.find(u => u.isHub);
    const tvpUnits = clusterUnits.filter(u => !u.isHub);

    const avgScore = clusterUnits.reduce((s, u) => s + u.score, 0) / clusterUnits.length;
    // Sum of episodes (count), consistent with the progress bars below
    const totalActs = clusterUnits.reduce(
        (s, u) => s + u.motorolaCount + u.covertCount + u.briefingCount + u.crosscheckCount, 0);
    const greenCnt = clusterUnits.filter(u => u.zone.key === 'green').length;
    const yellowCnt = clusterUnits.filter(u => u.zone.key === 'yellow').length;
    const redCnt = clusterUnits.filter(u => u.zone.key === 'red').length;

    container.innerHTML = `
        <!-- Cluster Header -->
        <div class="bg-[#0f172a] rounded-2xl p-6 text-white shadow-md card-print">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div class="inline-flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider mb-1">
                        <i data-lucide="map-pin" class="w-3.5 h-3.5"></i>
                        Кущовий моніторинг (${cluster.badge}) · ${getMonthLabel(state.selectedMonth)}
                    </div>
                    <h2 class="text-2xl font-extrabold tracking-tight">${cluster.name}</h2>
                    <p class="text-sm text-slate-300 mt-1 flex items-center gap-2">
                        <i data-lucide="user-check" class="w-4 h-4 text-amber-400 shrink-0"></i>
                        <span><b class="text-white">${escapeHtml(cluster.curatorsDesc)}</b></span>
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-3">
                    <div class="bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-2.5 text-center">
                        <div class="text-[11px] text-slate-400 uppercase font-semibold">Середній бал</div>
                        <div class="text-2xl font-extrabold text-white mt-0.5">${avgScore.toFixed(1)}</div>
                    </div>
                    <div class="bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-2.5 text-center">
                        <div class="text-[11px] text-slate-400 uppercase font-semibold">Епізодів за місяць</div>
                        <div class="text-2xl font-extrabold text-amber-400 mt-0.5">${totalActs}</div>
                    </div>
                    <div class="bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-2.5 flex items-center gap-3">
                        <div class="text-center"><span class="block text-lg font-bold text-emerald-400">${greenCnt}</span><span class="text-[10px] text-slate-400">Зел.</span></div>
                        <div class="text-center"><span class="block text-lg font-bold text-amber-400">${yellowCnt}</span><span class="text-[10px] text-slate-400">Жовт.</span></div>
                        <div class="text-center"><span class="block text-lg font-bold text-red-400">${redCnt}</span><span class="text-[10px] text-slate-400">Черв.</span></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Hub Unit Highlighted Card -->
        ${hubUnit ? `
            <div>
                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-2">
                    <i data-lucide="star" class="w-3.5 h-3.5 text-[#d97706]"></i>
                    Головний кущовий підрозділ (Ліга 1)
                </div>
                ${renderUnitCard(hubUnit, true)}
            </div>
        ` : ''}

        <!-- Subordinate ТВП Cards Directly Below -->
        <div>
            <div class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-2">
                <i data-lucide="git-branch" class="w-3.5 h-3.5 text-slate-400"></i>
                Підпорядковані ТВП (${tvpUnits.length})
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                ${tvpUnits.map(u => renderUnitCard(u, false)).join('')}
            </div>
        </div>
    `;
}

function renderUnitCard(u, isFeatured) {
    const motPct = Math.min(100, Math.round((u.motorolaCount / 10) * 100));
    const covPct = Math.min(100, Math.round((u.covertCount / 2) * 100));
    const recentCases = u.cases.slice(0, 2);

    return `
        <div onclick="openUnitModal('${u.id}')" class="bg-white rounded-2xl p-5 border ${isFeatured ? 'border-amber-300 ring-1 ring-amber-200/70 shadow-sm' : 'border-slate-200/80 shadow-sm'} hover:shadow-md hover:border-[#d97706]/50 transition-all cursor-pointer flex flex-col justify-between card-print">
            <div>
                <!-- Header Row -->
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600 border border-slate-200'}">${u.isHub ? 'КУЩ' : 'ТВП'}</span>
                            <h3 class="font-bold text-slate-900 ${isFeatured ? 'text-lg' : 'text-base'} leading-snug">${u.name}</h3>
                        </div>
                        <div class="text-xs text-slate-500 mt-1.5 flex items-center gap-1.5">
                            <i data-lucide="user" class="w-3.5 h-3.5 text-slate-400"></i>
                            Куратор: <span class="font-semibold text-slate-700">${escapeHtml(u.curator)}</span>
                        </div>
                    </div>

                    <!-- Score + Traffic Light -->
                    <div class="text-right shrink-0">
                        <div class="text-3xl font-extrabold leading-none ${u.zone.textClass}">${formatNum(u.score)}</div>
                        <span class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${u.zone.badgeClass}">
                            <span class="w-1.5 h-1.5 rounded-full ${u.zone.dotClass}"></span>
                            ${u.zone.label}
                        </span>
                        ${!u.isInspected ? `<div class="text-[10px] font-medium text-slate-400 mt-0.5">Не перевірявся</div>` : ''}
                    </div>
                </div>

                <!-- Penalties & Bonuses Breakdown -->
                <div class="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span class="text-slate-500">Штрафи (${u.penaltyCount})</span>
                        <span class="font-bold ${u.penalties < 0 ? 'text-red-600' : 'text-slate-400'}">${formatNum(u.penalties)}</span>
                    </div>
                    <div class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span class="text-slate-500">Бонуси (${u.bonusCount})</span>
                        <span class="font-bold ${u.effectiveBonuses > 0 ? 'text-emerald-600' : 'text-slate-400'}">
                            +${formatNum(u.effectiveBonuses)}${u.bonusCapped ? ' <span class="text-[9px] text-emerald-700 bg-emerald-100 px-1 rounded">max</span>' : ''}
                        </span>
                    </div>
                </div>

                <!-- Monthly Activity Progress -->
                <div class="mt-3.5 space-y-2 text-[11px]">
                    <div>
                        <div class="flex justify-between text-slate-600 mb-0.5">
                            <span>Бодікамери Motorola</span>
                            <span class="font-semibold ${u.motorolaCount >= 10 ? 'text-emerald-600' : 'text-slate-800'}">${u.motorolaCount} / 10</span>
                        </div>
                        <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div class="h-full rounded-full ${u.motorolaCount >= 10 ? 'bg-emerald-500' : 'bg-blue-500'}" style="width: ${motPct}%"></div>
                        </div>
                    </div>
                    <div>
                        <div class="flex justify-between text-slate-600 mb-0.5">
                            <span>Негласне спостереження</span>
                            <span class="font-semibold ${u.covertCount >= 2 ? 'text-emerald-600' : 'text-slate-800'}">${u.covertCount} / 2</span>
                        </div>
                        <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div class="h-full rounded-full ${u.covertCount >= 2 ? 'bg-emerald-500' : 'bg-purple-500'}" style="width: ${covPct}%"></div>
                        </div>
                    </div>
                </div>

                <!-- Recent Cases Preview -->
                <div class="mt-3.5 pt-3 border-t border-slate-100">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Останні кейси (${u.cases.length})</div>
                    ${recentCases.length === 0 ? `
                        <div class="text-xs text-slate-400 italic">Порушень або бонусів ще не зафіксовано</div>
                    ` : `
                        <div class="space-y-1.5">
                            ${recentCases.map(c => {
                                const crit = getCriterionByCode(c.code);
                                const isB = c.points > 0;
                                return `
                                    <div class="flex items-center justify-between gap-2 text-xs bg-slate-50/80 px-2.5 py-1.5 rounded-lg">
                                        <div class="flex items-center gap-1.5 min-w-0">
                                            <span class="font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0 ${isB ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">${escapeHtml(c.code)}</span>
                                            <span class="text-slate-700 truncate">${crit ? crit.name : escapeHtml(c.code)}</span>
                                        </div>
                                        <span class="font-bold shrink-0 ${isB ? 'text-emerald-600' : 'text-red-600'}">${isB ? '+' + formatNum(c.points) : formatNum(c.points)}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `}
                </div>
            </div>

            <!-- Quick Action Buttons -->
            <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 no-print" onclick="event.stopPropagation()">
                <button onclick="openUnitModal('${u.id}')" class="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer">
                    Деталі
                </button>
                ${canEditUnit(u.id, state.selectedMonth) ? `
                <button onclick="openCaseModal('${u.id}')" class="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-[#d97706] border border-amber-200/80 text-xs font-semibold transition-colors cursor-pointer">
                    + Оцінка
                </button>
                <button onclick="openActivityModal('${u.id}')" class="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer">
                    + Захід
                </button>` : ''}
            </div>
        </div>
    `;
}

// -------------------- TAB 7: SCORING MATRIX --------------------

function renderMatrixTab(container) {
    container.innerHTML = `
        <div class="bg-[#0f172a] rounded-2xl p-6 text-white shadow-md card-print">
            <h2 class="text-lg font-bold flex items-center gap-2">
                <i data-lucide="scale" class="w-5 h-5 text-amber-400"></i>
                Правила розрахунку рейтингу дисципліни
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <div class="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                    <div class="text-amber-400 font-bold text-sm">100 стартових балів</div>
                    <p class="text-xs text-slate-300 mt-1">Нараховуються автоматично кожному з 22 підрозділів на початку місяця. Підсумковий бал завжди в межах 0–100.</p>
                </div>
                <div class="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                    <div class="text-emerald-400 font-bold text-sm">Ліміт бонусів: +20</div>
                    <p class="text-xs text-slate-300 mt-1">Позитивні практики заохочують особовий склад, але сумарно не можуть перевищити +20 балів за місяць. Бонуси лише компенсують штрафи — вище 100 бал не піднімається.</p>
                </div>
                <div class="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                    <div class="text-red-400 font-bold text-sm">Коефіцієнт ×1.5</div>
                    <p class="text-xs text-slate-300 mt-1">Застосовується до штрафу за повторне системне порушення того самого блоку два місяці поспіль.</p>
                </div>
                <div class="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                    <div class="text-blue-400 font-bold text-sm">Зони «Світлофора»</div>
                    <p class="text-xs text-slate-300 mt-1">Зелена: <b>85+</b> · Жовта: <b>65–84</b> · Червона: <b>менше 65</b>. Місячна норма: 10 Motorola + 2 негласних.</p>
                </div>
            </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
            ${BLOCKS.map(block => {
                const items = CRITERIA.filter(c => c.block === block.id);
                return `
                    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden card-print">
                        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                            <h3 class="font-bold text-slate-900 text-sm">${block.title}</h3>
                            <span class="w-3 h-3 rounded-full" style="background-color: ${block.color}"></span>
                        </div>
                        <div class="divide-y divide-slate-100">
                            ${items.map(item => `
                                <div class="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/60">
                                    <div class="flex items-start gap-2.5 min-w-0">
                                        <span class="font-bold px-2 py-0.5 rounded-md shrink-0 ${block.isBonus ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-800 border border-slate-200'}">${item.code}</span>
                                        <div>
                                            <div class="font-semibold text-slate-800">${item.name}</div>
                                            <div class="text-[11px] text-slate-400 mt-0.5">Джерело: ${item.source}</div>
                                        </div>
                                    </div>
                                    <span class="font-extrabold text-sm shrink-0 ${item.points > 0 ? 'text-emerald-600' : 'text-red-600'}">
                                        ${item.points > 0 ? '+' + item.points : item.points}
                                    </span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

// =========================================================================
// MODALS & FORMS
// =========================================================================

export function onUnitSelectChange(unitId, curatorSelectId) {
    const u = getUnitById(unitId);
    const curSel = document.getElementById(curatorSelectId);
    if (u && curSel) {
        curSel.value = u.curator;
    }
    if (curatorSelectId === 'case-curator') {
        updateCasePointsPreview(true);
    }
}

function isCuratorLocked() {
    return Boolean(state.syncUrl) && !isAdmin() && Boolean(state.currentUser?.name);
}

function ensureSelectOption(sel, value) {
    if (!sel || !value) return;
    const exists = Array.from(sel.options).some(opt => opt.value === value);
    if (!exists) {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value;
        sel.appendChild(opt);
    }
    sel.value = value;
}

function populateActivityTypeSelect(allowCrosscheck) {
    const typeSel = document.getElementById('act-modal-type');
    if (!typeSel) return;
    const opts = [
        ['motorola', 'Моніторинг бодікамер Motorola'],
        ['covert', 'Негласне спостереження'],
        ['briefing', 'Цільовий інструктаж']
    ];
    if (allowCrosscheck) opts.push(['crosscheck', 'Перехресний аудит']);
    typeSel.innerHTML = opts.map(([v, label]) => `<option value="${v}">${label}</option>`).join('');
}

function populateCaseFormSelects(unitFilterMode = 'editable') {
    const unitSel = document.getElementById('case-unit');
    unitSel.innerHTML = buildHierarchicalUnitOptionsHtml(false, unitFilterMode);

    const curSel = document.getElementById('case-curator');
    curSel.innerHTML = CURATORS.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    curSel.disabled = unitFilterMode === 'foreign' || isCuratorLocked();

    const critSel = document.getElementById('case-criterion');
    critSel.innerHTML = BLOCKS.map(b => {
        const items = CRITERIA.filter(c => c.block === b.id);
        return `<optgroup label="${b.title}">${items.map(i => `<option value="${i.code}">${i.code} — ${i.name} (${i.points > 0 ? '+' + i.points : i.points})</option>`).join('')}</optgroup>`;
    }).join('');
}

function resolveDefaultUnitId(explicitUnitId) {
    if (explicitUnitId && canEditUnit(explicitUnitId)) return explicitUnitId;
    if (state.activeUnitModalId && canEditUnit(state.activeUnitModalId)) return state.activeUnitModalId;
    if (state.activeTab.startsWith('cluster_')) {
        const hub = calculateAllUnitsStats().find(u => u.cluster === state.activeTab && u.isHub && canEditUnit(u.id));
        if (hub) return hub.id;
        const firstInCluster = calculateAllUnitsStats().find(u => u.cluster === state.activeTab && canEditUnit(u.id));
        if (firstInCluster) return firstInCluster.id;
    }
    if (state.activeTab === 'activities' && state.actFilterUnit !== 'all' && canEditUnit(state.actFilterUnit)) {
        return state.actFilterUnit;
    }
    const activeCurator = state.activeTab === 'activities' && state.actFilterCurator !== 'all'
        ? state.actFilterCurator
        : (state.curatorFilter !== 'all' ? state.curatorFilter : null);
    if (activeCurator) {
        const curUnit = calculateAllUnitsStats().find(u => u.curator === activeCurator && canEditUnit(u.id));
        if (curUnit) return curUnit.id;
    }
    return getEditableUnits()[0]?.id || null;
}

export function openCaseModal(unitId = null) {
    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для додавання оцінок', 'info');
        return;
    }
    if (!isMonthEditable(state.selectedMonth)) {
        showToast('Цей місяць закрито для редагування кураторами (доступно лише адміністратору)', 'error');
        return;
    }
    if (unitId && !canEditUnit(unitId, state.selectedMonth)) {
        showToast('Ви можете додавати оцінки лише по своїх закріплених підрозділах', 'error');
        return;
    }
    if (getEditableUnits().length === 0) {
        showToast('За вами не закріплено жодного підрозділу — зверніться до адміністратора', 'error');
        return;
    }
    state.caseModalMode = 'normal';
    state.editingCaseId = null;
    const titleEl = document.getElementById('case-modal-title');
    if (titleEl) titleEl.textContent = 'Додати оцінку (кейс)';
    const submitEl = document.getElementById('case-submit-btn');
    if (submitEl) submitEl.textContent = 'Зберегти оцінку';
    toggleEl('case-audit-banner', false);

    populateCaseFormSelects('editable');
    const unitSel = document.getElementById('case-unit');
    const targetUnitId = resolveDefaultUnitId(unitId);
    if (targetUnitId) unitSel.value = targetUnitId;
    const u = getUnitById(unitSel.value);
    ensureSelectOption(
        document.getElementById('case-curator'),
        isCuratorLocked() ? state.currentUser.name : (u?.curator || CURATORS[0] || '')
    );

    document.getElementById('case-date').value = getDefaultDateForMonth(state.selectedMonth);
    document.getElementById('case-source').value = 'Бодікамера Motorola';
    document.getElementById('case-repeat').checked = false;
    document.getElementById('case-comment').value = '';
    updateCasePointsPreview(true);

    const m = document.getElementById('modal-case');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function openAuditModal(unitId = null) {
    if (!state.syncUrl || !state.currentUser) {
        showToast('Увійдіть під обліковим записом для подачі перехресного аудиту', 'info');
        return;
    }
    const foreign = getForeignUnits();
    if (foreign.length === 0) {
        showToast('Немає доступних підрозділів для перехресного аудиту', 'error');
        return;
    }
    state.caseModalMode = 'audit';
    state.editingCaseId = null;
    const titleEl = document.getElementById('case-modal-title');
    if (titleEl) titleEl.textContent = 'Подати перехресний аудит';
    const submitEl = document.getElementById('case-submit-btn');
    if (submitEl) submitEl.textContent = 'Подати на погодження';
    toggleEl('case-audit-banner', true);

    populateCaseFormSelects('foreign');
    const unitSel = document.getElementById('case-unit');
    const targetId = (unitId && foreign.some(x => x.id === unitId)) ? unitId : foreign[0].id;
    unitSel.value = targetId;
    const u = getUnitById(unitSel.value);
    ensureSelectOption(document.getElementById('case-curator'), u?.curator || '');

    document.getElementById('case-date').value = isMonthEditable(state.selectedMonth)
        ? getDefaultDateForMonth(state.selectedMonth)
        : getLocalTodayISO();
    document.getElementById('case-source').value = 'Бодікамера Motorola';
    document.getElementById('case-repeat').checked = false;
    document.getElementById('case-comment').value = '';
    updateCasePointsPreview(true);

    const m = document.getElementById('modal-case');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function openEditCaseModal(caseId) {
    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для редагування', 'info');
        return;
    }
    const existing = state.cases.find(c => c.id === caseId);
    if (!existing) return;
    if (!canEditRecord(existing)) {
        showToast('Редагування заборонено (перехресний аудит, чужий підрозділ або закритий місяць)', 'error');
        return;
    }
    state.caseModalMode = 'normal';
    state.editingCaseId = caseId;
    const titleEl = document.getElementById('case-modal-title');
    if (titleEl) titleEl.textContent = 'Редагувати оцінку (кейс)';
    const submitEl = document.getElementById('case-submit-btn');
    if (submitEl) submitEl.textContent = 'Зберегти оцінку';
    toggleEl('case-audit-banner', false);

    populateCaseFormSelects('editable');
    document.getElementById('case-date').value = existing.date || getDefaultDateForMonth(state.selectedMonth);
    ensureSelectOption(document.getElementById('case-source'), existing.source || 'Бодікамера Motorola');
    document.getElementById('case-unit').value = existing.unitId;
    ensureSelectOption(document.getElementById('case-curator'), existing.curator);
    document.getElementById('case-criterion').value = existing.code;
    document.getElementById('case-repeat').checked = Boolean(existing.isRepeat);
    document.getElementById('case-comment').value = existing.comment || '';
    updateCasePointsPreview(false);

    const m = document.getElementById('modal-case');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function updateCasePointsPreview(autoDetectRepeat = false) {
    const code = document.getElementById('case-criterion').value;
    const crit = getCriterionByCode(code);
    const repeatWrapper = document.getElementById('case-repeat-wrapper');
    const repeatCheckbox = document.getElementById('case-repeat');
    const repeatHint = document.getElementById('case-repeat-hint');
    const preview = document.getElementById('case-points-preview');
    if (!crit) return;

    if (crit.points > 0) {
        repeatCheckbox.checked = false;
        repeatCheckbox.disabled = true;
        repeatWrapper.className = 'p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3';
        if (repeatHint) repeatHint.textContent = 'Для бонусних критеріїв коефіцієнт ×1.5 не застосовується';
        preview.textContent = '+' + crit.points;
        preview.className = 'text-base font-extrabold px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-600 shrink-0';
    } else {
        repeatCheckbox.disabled = false;
        repeatWrapper.className = 'p-3.5 rounded-xl bg-red-50/70 border border-red-100 flex items-center justify-between gap-3';

        const unitId = document.getElementById('case-unit')?.value;
        const dateVal = document.getElementById('case-date')?.value || '';
        const curMonth = dateVal.slice(0, 7) || state.selectedMonth;
        const prevMonth = getPreviousMonthKey(curMonth);

        const prevBlockCases = state.cases.filter(c =>
            c.id !== state.editingCaseId &&
            c.unitId === unitId &&
            c.month === prevMonth &&
            getCriterionByCode(c.code)?.block === crit.block &&
            Number(c.points) < 0
        );

        const curBlockCases = state.cases.filter(c =>
            c.id !== state.editingCaseId &&
            c.unitId === unitId &&
            c.month === curMonth &&
            getCriterionByCode(c.code)?.block === crit.block &&
            Number(c.points) < 0
        );

        if (autoDetectRepeat && !state.editingCaseId) {
            repeatCheckbox.checked = prevBlockCases.length > 0;
        }

        if (repeatHint) {
            if (prevBlockCases.length > 0) {
                repeatHint.textContent = `У ${getMonthLabel(prevMonth)} вже було порушення цього блоку (${prevBlockCases.length} шт.) — застосовується ×1.5`;
            } else if (curBlockCases.length > 0) {
                repeatHint.textContent = `У ${getMonthLabel(curMonth)} вже є порушення цього блоку (${curBlockCases.length} шт.) — за потреби увімкніть ×1.5`;
            } else {
                repeatHint.textContent = `У ${getMonthLabel(prevMonth)} порушень цього блоку по підрозділу не зафіксовано (можна увімкнути вручну)`;
            }
        }

        const val = repeatCheckbox.checked ? crit.points * 1.5 : crit.points;
        preview.textContent = formatNum(val);
        preview.className = 'text-base font-extrabold px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 shrink-0';
    }
}

export async function submitCaseForm(e) {
    e.preventDefault();
    const date = document.getElementById('case-date').value;
    const month = date.slice(0, 7);
    const unitId = document.getElementById('case-unit').value;
    const code = document.getElementById('case-criterion').value;
    const source = document.getElementById('case-source').value;
    const isRepeat = document.getElementById('case-repeat').checked;
    const comment = document.getElementById('case-comment').value.trim();

    const crit = getCriterionByCode(code);
    if (!crit) return;
    const finalPoints = (crit.points < 0 && isRepeat) ? crit.points * 1.5 : crit.points;

    if (state.caseModalMode === 'audit') {
        if (!isMonthEditable(month)) {
            showToast('Цей місяць вже закрито для внесення даних кураторами', 'error');
            return;
        }
        const btn = document.getElementById('case-submit-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Відправка...'; }
        try {
            await apiSubmitAudit({
                date,
                month,
                unitId,
                code,
                source,
                isRepeat: crit.points < 0 ? isRepeat : false,
                points: finalPoints,
                comment
            });
            closeModal('modal-case');
            renderCurrentView();
            showToast('Перехресний аудит подано на погодження адміністратору', 'success');
        } catch (err) {
            showToast('Помилка: ' + err.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                if (state.caseModalMode === 'audit') btn.textContent = 'Подати на погодження';
            }
        }
        return;
    }

    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для внесення змін', 'error');
        return;
    }
    if (!canEditUnit(unitId, month)) {
        showToast('Збереження заборонено (чужий підрозділ або закритий місяць)', 'error');
        return;
    }
    const curator = isCuratorLocked() ? state.currentUser.name : document.getElementById('case-curator').value;
    const now = new Date().toISOString();

    let record;
    if (state.editingCaseId) {
        const idx = state.cases.findIndex(c => c.id === state.editingCaseId);
        const prev = idx >= 0 ? state.cases[idx] : null;
        if (prev && !canEditRecord(prev)) {
            showToast('Редагування цього запису заборонено', 'error');
            return;
        }
        record = {
            id: state.editingCaseId,
            date,
            month: date.slice(0, 7),
            unitId,
            curator,
            code,
            source,
            isRepeat: crit.points < 0 ? isRepeat : false,
            points: finalPoints,
            comment,
            createdAt: prev?.createdAt || now,
            updatedAt: now
        };
        if (idx >= 0) state.cases[idx] = record;
        else state.cases.push(record);
        state.editingCaseId = null;
    } else {
        record = {
            id: 'case_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            date,
            month: date.slice(0, 7),
            unitId,
            curator,
            code,
            source,
            isRepeat: crit.points < 0 ? isRepeat : false,
            points: finalPoints,
            comment,
            createdAt: now,
            updatedAt: now
        };
        state.cases.push(record);
    }

    saveToStorage();
    closeModal('modal-case');
    followRecordMonth(record.month);
    renderCurrentView();
    showToast(`Оцінку ${code} (${finalPoints > 0 ? '+' + finalPoints : formatNum(finalPoints)} б.) збережено`, 'success');
    queueUpsert('case', record);
}

export function openActivityModal(unitId = null) {
    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для фіксації заходів', 'info');
        return;
    }
    if (!isMonthEditable(state.selectedMonth)) {
        showToast('Цей місяць закрито для редагування кураторами (доступно лише адміністратору)', 'error');
        return;
    }
    if (unitId && !canEditUnit(unitId, state.selectedMonth)) {
        showToast('Ви можете фіксувати заходи лише по своїх закріплених підрозділах', 'error');
        return;
    }
    if (getEditableUnits().length === 0) {
        showToast('За вами не закріплено жодного підрозділу — зверніться до адміністратора', 'error');
        return;
    }
    state.editingActivityId = null;
    const titleEl = document.getElementById('act-modal-title');
    if (titleEl) titleEl.textContent = 'Зафіксувати проведений захід';
    const submitEl = document.getElementById('act-modal-submit');
    if (submitEl) submitEl.textContent = 'Зафіксувати захід';

    const unitSel = document.getElementById('act-modal-unit');
    unitSel.innerHTML = buildHierarchicalUnitOptionsHtml(false, true);

    const curSel = document.getElementById('act-modal-curator');
    curSel.innerHTML = CURATORS.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    curSel.disabled = isCuratorLocked();

    const targetUnitId = resolveDefaultUnitId(unitId);
    if (targetUnitId) unitSel.value = targetUnitId;
    onUnitSelectChange(unitSel.value, 'act-modal-curator');
    if (isCuratorLocked()) ensureSelectOption(curSel, state.currentUser.name);

    document.getElementById('act-modal-date').value = getDefaultDateForMonth(state.selectedMonth);
    populateActivityTypeSelect(!isCuratorLocked());
    document.getElementById('act-modal-type').value = 'motorola';
    document.getElementById('act-modal-count').value = 1;
    document.getElementById('act-modal-note').value = '';

    const m = document.getElementById('modal-activity');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function openEditActivityModal(actId) {
    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для редагування', 'info');
        return;
    }
    const existing = state.activities.find(a => a.id === actId);
    if (!existing) return;
    if (!canEditRecord(existing)) {
        showToast('Редагування заборонено (перехресний аудит, чужий підрозділ або закритий місяць)', 'error');
        return;
    }
    state.editingActivityId = actId;
    const titleEl = document.getElementById('act-modal-title');
    if (titleEl) titleEl.textContent = 'Редагувати проведений захід';
    const submitEl = document.getElementById('act-modal-submit');
    if (submitEl) submitEl.textContent = 'Зберегти зміни';

    const unitSel = document.getElementById('act-modal-unit');
    unitSel.innerHTML = buildHierarchicalUnitOptionsHtml(false, true);

    const curSel = document.getElementById('act-modal-curator');
    curSel.innerHTML = CURATORS.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    curSel.disabled = isCuratorLocked();

    document.getElementById('act-modal-date').value = existing.date || getDefaultDateForMonth(state.selectedMonth);
    unitSel.value = existing.unitId;
    ensureSelectOption(curSel, isCuratorLocked() ? state.currentUser.name : existing.curator);
    populateActivityTypeSelect(!isCuratorLocked() || existing.type === 'crosscheck');
    document.getElementById('act-modal-type').value = existing.type || 'motorola';
    document.getElementById('act-modal-count').value = existing.count || 1;
    document.getElementById('act-modal-note').value = existing.note || '';

    const m = document.getElementById('modal-activity');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export async function submitActivityForm(e, prefix) {
    e.preventDefault();
    if (!canEdit()) {
        showToast('Увійдіть під обліковим записом для внесення змін', 'error');
        return;
    }
    const date = document.getElementById(`act-${prefix}-date`).value;
    const unitId = document.getElementById(`act-${prefix}-unit`).value;
    if (!canEditUnit(unitId, date.slice(0, 7))) {
        showToast('Збереження заборонено (чужий підрозділ або закритий місяць)', 'error');
        return;
    }
    const curator = isCuratorLocked() ? state.currentUser.name : document.getElementById(`act-${prefix}-curator`).value;
    const type = document.getElementById(`act-${prefix}-type`).value;
    if (isCuratorLocked() && type === 'crosscheck') {
        showToast('Перехресний аудит подається через окрему кнопку «Перехресний аудит»', 'error');
        return;
    }
    const count = Math.min(50, Math.max(1, parseInt(document.getElementById(`act-${prefix}-count`).value, 10) || 1));
    const note = document.getElementById(`act-${prefix}-note`).value.trim();
    const now = new Date().toISOString();

    let record;
    if (prefix === 'modal' && state.editingActivityId) {
        const idx = state.activities.findIndex(a => a.id === state.editingActivityId);
        const prev = idx >= 0 ? state.activities[idx] : null;
        if (prev && !canEditRecord(prev)) {
            showToast('Редагування цього запису заборонено', 'error');
            return;
        }
        record = {
            id: state.editingActivityId,
            date,
            month: date.slice(0, 7),
            unitId,
            curator,
            type,
            count,
            note,
            createdAt: prev?.createdAt || now,
            updatedAt: now
        };
        if (idx >= 0) state.activities[idx] = record;
        else state.activities.push(record);
        state.editingActivityId = null;
    } else {
        record = {
            id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            date,
            month: date.slice(0, 7),
            unitId,
            curator,
            type,
            count,
            note,
            createdAt: now,
            updatedAt: now
        };
        state.activities.push(record);
    }

    saveToStorage();
    if (prefix === 'modal') {
        closeModal('modal-activity');
    } else {
        state.inlineDraft = { unitId, curator, type, count };
        document.getElementById('act-inline-note').value = '';
    }
    followRecordMonth(record.month);
    renderCurrentView();
    showToast('Захід успішно збережено в журналі', 'success');
    queueUpsert('event', record);
}

export function openSyncModal() {
    if (state.syncUrl && !isAdmin()) {
        syncNow(false);
        return;
    }
    document.getElementById('sync-url-input').value = state.syncUrl || '';
    updateAuthUI();
    const m = document.getElementById('modal-sync');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function openUnitModal(unitId) {
    state.activeUnitModalId = unitId;
    state.activeUnitModalSubtab = 'cases';
    renderUnitModalContent(unitId);
    const m = document.getElementById('modal-unit');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function switchUnitModalSubtab(subtab) {
    state.activeUnitModalSubtab = subtab;
    if (state.activeUnitModalId) {
        renderUnitModalContent(state.activeUnitModalId);
        if (window.lucide) window.lucide.createIcons();
    }
}

function renderUnitModalContent(unitId) {
    const allStats = calculateAllUnitsStats();
    const u = allStats.find(s => s.id === unitId);
    if (!u) return;

    const header = document.getElementById('unit-modal-header');
    const body = document.getElementById('unit-modal-body');
    const monthLabel = getMonthLabel(state.selectedMonth);

    header.innerHTML = `
        <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600 border border-slate-200'}">${u.isHub ? 'КУЩ' : 'ТВП'}</span>
                <h3 class="font-bold text-slate-900 text-lg">${u.name}</h3>
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${u.zone.badgeClass}">
                    <span class="w-1.5 h-1.5 rounded-full ${u.zone.dotClass}"></span>
                    ${u.zone.label}
                </span>
                ${!u.isInspected ? `<span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">Не перевірявся</span>` : ''}
            </div>
            <div class="text-xs text-slate-500 mt-1">
                ${escapeHtml(CLUSTERS[u.cluster].name)} · Куратор: <b class="text-slate-700">${escapeHtml(u.curator)}</b> · Ранг в області: <b class="text-slate-900">#${u.rank}</b>
            </div>
        </div>
        <button onclick="closeUnitModal()" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 shrink-0 cursor-pointer">
            <i data-lucide="x" class="w-5 h-5"></i>
        </button>
    `;

    body.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="p-3.5 rounded-xl bg-slate-900 text-white">
                <div class="text-[11px] text-slate-400">Підсумковий бал</div>
                <div class="text-2xl font-extrabold mt-0.5">${formatNum(u.score)}</div>
            </div>
            <div class="p-3.5 rounded-xl bg-red-50 border border-red-100">
                <div class="text-[11px] text-red-700">Штрафи (${u.penaltyCount})</div>
                <div class="text-xl font-bold text-red-600 mt-0.5">${formatNum(u.penalties)}</div>
            </div>
            <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                <div class="text-[11px] text-emerald-700">Бонуси (${u.bonusCount})</div>
                <div class="text-xl font-bold text-emerald-600 mt-0.5">+${formatNum(u.effectiveBonuses)}</div>
                ${u.bonusCapped ? `<div class="text-[10px] text-emerald-700 mt-0.5">Ліміт +20 (факт +${u.rawBonuses})</div>` : ''}
            </div>
            <div class="p-3.5 rounded-xl bg-blue-50 border border-blue-100">
                <div class="text-[11px] text-blue-700">Норма заходів</div>
                <div class="text-xs font-bold text-blue-900 mt-1">Motorola: ${u.motorolaCount}/10</div>
                <div class="text-xs font-bold text-purple-900">Негласн.: ${u.covertCount}/2</div>
            </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div class="inline-flex p-1 rounded-xl bg-slate-100">
                <button onclick="switchUnitModalSubtab('cases')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.activeUnitModalSubtab === 'cases' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}">
                    Історія оцінок (${u.cases.length})
                </button>
                <button onclick="switchUnitModalSubtab('activities')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.activeUnitModalSubtab === 'activities' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}">
                    Журнал заходів (${u.activities.length})
                </button>
            </div>
            <div class="flex items-center gap-2">
                ${canEditUnit(u.id, state.selectedMonth) ? `
                <button onclick="openCaseModal('${u.id}')" class="px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer">+ Оцінка</button>
                <button onclick="openActivityModal('${u.id}')" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">+ Захід</button>
                ` : ''}
            </div>
        </div>

        ${state.activeUnitModalSubtab === 'cases' ? `
            <div class="space-y-2.5">
                ${u.cases.length === 0 ? `
                    <div class="py-8 text-center text-slate-400 text-sm">Оцінок за ${monthLabel} по цьому підрозділу ще немає</div>
                ` : u.cases.map(c => {
                    const crit = getCriterionByCode(c.code);
                    const isBonus = c.points > 0;
                    const ca = parseCrossAuditComment(c.comment);
                    return `
                        <div class="p-3.5 rounded-xl border ${ca.isCrossAudit ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200/80 bg-slate-50/50'} flex items-start justify-between gap-3">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-xs font-bold px-2 py-0.5 rounded-md ${isBonus ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">${escapeHtml(c.code)}</span>
                                    <span class="text-sm font-semibold text-slate-900">${crit ? crit.name : escapeHtml(c.code)}</span>
                                    ${c.isRepeat ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">×1.5 повторне</span>` : ''}
                                    ${ca.isCrossAudit ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">Перехресний аудит · ${escapeHtml(ca.auditor)}</span>` : ''}
                                </div>
                                <div class="text-xs text-slate-500 mt-1">${formatDateUA(c.date)} · ${escapeHtml(c.source)} · Куратор: <b>${escapeHtml(c.curator)}</b></div>
                                ${ca.text ? `<div class="text-xs text-slate-700 mt-1.5 bg-white p-2 rounded-lg border border-slate-100">${escapeHtml(ca.text)}</div>` : ''}
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <span class="text-base font-extrabold mr-1 ${isBonus ? 'text-emerald-600' : 'text-red-600'}">${isBonus ? '+' + formatNum(c.points) : formatNum(c.points)}</span>
                                ${canEditRecord(c) ? `
                                <button data-id="${escapeHtml(c.id)}" onclick="openEditCaseModal(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer" title="Редагувати оцінку">
                                    <i data-lucide="pencil" class="w-4 h-4"></i>
                                </button>` : ''}
                                ${canDelete() ? `
                                <button data-id="${escapeHtml(c.id)}" onclick="requestDeleteCase(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer" title="Видалити оцінку">
                                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                                </button>` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        ` : `
            <div class="space-y-2.5">
                ${u.activities.length === 0 ? `
                    <div class="py-8 text-center text-slate-400 text-sm">Проведених заходів за ${monthLabel} ще не зафіксовано</div>
                ` : u.activities.map(a => {
                    const t = ACTIVITY_TYPES[a.type] || ACTIVITY_TYPES.motorola;
                    return `
                        <div class="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-start justify-between gap-3">
                            <div>
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${t.color}">${t.label}</span>
                                    <span class="text-xs font-bold text-slate-800">Кількість: ${Number(a.count) || 0}</span>
                                </div>
                                <div class="text-xs text-slate-500 mt-1">${formatDateUA(a.date)} · Куратор: <b>${escapeHtml(a.curator)}</b></div>
                                ${a.note ? `<div class="text-xs text-slate-700 mt-1.5">${escapeHtml(a.note)}</div>` : ''}
                            </div>
                            <div class="flex items-center gap-1 shrink-0">
                                ${canEditRecord(a) ? `
                                <button data-id="${escapeHtml(a.id)}" onclick="openEditActivityModal(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer" title="Редагувати захід">
                                    <i data-lucide="pencil" class="w-4 h-4"></i>
                                </button>` : ''}
                                ${canDelete() ? `
                                <button data-id="${escapeHtml(a.id)}" onclick="requestDeleteActivity(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer" title="Видалити захід">
                                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                                </button>` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `}
    `;
}

export function closeUnitModal() {
    state.activeUnitModalId = null;
    closeModal('modal-unit');
}

export function closeModal(id) {
    if (id === 'modal-case') {
        state.editingCaseId = null;
        state.caseModalMode = 'normal';
    }
    if (id === 'modal-activity') state.editingActivityId = null;
    if (id === 'modal-user') state.editingUserLogin = null;
    const m = document.getElementById(id);
    if (m) {
        m.classList.add('hidden');
        m.classList.remove('flex');
    }
}

export function openConfirmModal(title, message, onConfirm) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    const okBtn = document.getElementById('confirm-ok-btn');
    const newBtn = okBtn.cloneNode(true);
    okBtn.parentNode.replaceChild(newBtn, okBtn);
    newBtn.addEventListener('click', () => {
        closeModal('modal-confirm');
        onConfirm();
    });
    const m = document.getElementById('modal-confirm');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export function requestDeleteCase(id) {
    if (!canDelete()) {
        showToast('Видалення записів доступне лише адміністратору', 'error');
        return;
    }
    openConfirmModal('Видалити оцінку?', 'Цей кейс буде видалено, а рейтинг підрозділу автоматично перерахується.', () => {
        state.cases = state.cases.filter(c => c.id !== id);
        queueDelete('case', id);
        saveToStorage();
        renderCurrentView();
        showToast('Оцінку видалено', 'info');
    });
}

export function requestDeleteActivity(id) {
    if (!canDelete()) {
        showToast('Видалення записів доступне лише адміністратору', 'error');
        return;
    }
    openConfirmModal('Видалити запис із журналу?', 'Запис про проведений захід буде видалено з обліку.', () => {
        state.activities = state.activities.filter(a => a.id !== id);
        queueDelete('event', id);
        saveToStorage();
        renderCurrentView();
        showToast('Запис заходу видалено', 'info');
    });
}

export function requestClearMonth() {
    if (!canDelete()) {
        showToast('Очищення місяця доступне лише адміністратору', 'error');
        return;
    }
    const mLabel = getMonthLabel(state.selectedMonth);
    const msg = state.syncUrl
        ? 'Усі оцінки та записи журналу заходів за обраний місяць будуть видалені з браузера ТА зі спільної Google Таблиці (для всіх кураторів).'
        : 'Усі оцінки та записи журналу заходів за обраний місяць будуть видалені з браузера.';
    openConfirmModal(`Очистити дані за ${mLabel}?`, msg, () => {
        const ops = [
            ...state.cases.filter(c => c.month === state.selectedMonth).map(c => ({ op: 'delete', type: 'case', id: c.id })),
            ...state.activities.filter(a => a.month === state.selectedMonth).map(a => ({ op: 'delete', type: 'event', id: a.id }))
        ];
        queueBatch(ops);
        state.cases = state.cases.filter(c => c.month !== state.selectedMonth);
        state.activities = state.activities.filter(a => a.month !== state.selectedMonth);
        saveToStorage();
        renderCurrentView();
        showToast(`Дані за ${mLabel} очищено`, 'info');
    });
}

export function loadDemoData() {
    state.selectedMonth = '2026-11';
    populateMonthSelector();

    const demoCases = getDemoCases();
    const demoActivities = getDemoActivities();

    const existingCaseIds = new Set(state.cases.map(c => c.id));
    const existingActIds = new Set(state.activities.map(a => a.id));
    demoCases.forEach(c => { if (!existingCaseIds.has(c.id)) state.cases.push(c); });
    demoActivities.forEach(a => { if (!existingActIds.has(a.id)) state.activities.push(a); });

    saveToStorage();
    renderCurrentView();
    showToast('Демо-дані за Листопад 2026 завантажено!', 'success');
}

// =========================================================================
// NAVIGATION & FILTERS
// =========================================================================

export function switchTab(tabId) {
    if (tabId === 'admin' && !isAdmin()) {
        showToast('Розділ доступний лише адміністратору', 'error');
        return;
    }
    if (tabId === 'audits' && (!state.syncUrl || !state.currentUser)) {
        showToast('Увійдіть під обліковим записом для перегляду перехресних аудитів', 'info');
        return;
    }
    state.activeTab = tabId;
    const sb = document.getElementById('sidebar');
    const ov = document.getElementById('sidebar-overlay');
    if (!sb.classList.contains('-translate-x-full') && window.innerWidth < 1024) {
        sb.classList.add('-translate-x-full');
        ov.classList.add('hidden');
    }
    renderCurrentView();
    if (tabId === 'admin') {
        refreshAdminUsers();
    } else if (tabId === 'audits') {
        refreshAudits();
    }
}

export function toggleMobileSidebar() {
    const sb = document.getElementById('sidebar');
    const ov = document.getElementById('sidebar-overlay');
    sb.classList.toggle('-translate-x-full');
    ov.classList.toggle('hidden');
}

export function populateMonthSelector() {
    const sel = document.getElementById('month-selector');
    if (!sel) return;
    const extra = [
        state.selectedMonth,
        ...state.cases.map(c => c.month),
        ...state.activities.map(a => a.month)
    ];
    sel.innerHTML = getMonthOptions(extra)
        .map(k => `<option value="${k}">${getMonthLabel(k)}</option>`)
        .join('');
    sel.value = state.selectedMonth;
}

export function onMonthChange(val) {
    state.selectedMonth = val;
    renderCurrentView();
}

// If a record belongs to another month, jump to that month so it does not "disappear"
function followRecordMonth(month) {
    if (month && month !== state.selectedMonth) {
        state.selectedMonth = month;
        populateMonthSelector();
        showToast(`Запис належить до місяця «${getMonthLabel(month)}» — переключено на нього`, 'info');
    }
}

export function clearDemoData() {
    state.cases = state.cases.filter(c => !String(c.id).startsWith('demo_'));
    state.activities = state.activities.filter(a => !String(a.id).startsWith('demo_'));
    saveToStorage();
    renderCurrentView();
    showToast('Демо-дані прибрано (реальні записи збережено)', 'info');
}

export function onEmptyBannerDemoClick() {
    if (!canDelete()) return;
    const hasDemo = state.cases.some(c => String(c.id).startsWith('demo_')) ||
        state.activities.some(a => String(a.id).startsWith('demo_'));
    if (hasDemo) {
        state.selectedMonth = '2026-11';
        renderCurrentView();
        showToast('Переключено на Листопад 2026 (демо-дані)', 'info');
        return;
    }
    requestLoadDemo();
}

export function requestLoadDemo() {
    if (!canDelete()) return;
    const hasDemo = state.cases.some(c => String(c.id).startsWith('demo_')) ||
        state.activities.some(a => String(a.id).startsWith('demo_'));
    if (hasDemo) {
        openConfirmModal(
            'Прибрати демо-дані?',
            'Демонстраційні оцінки та заходи буде видалено, а всі внесені вами реальні записи залишаться недоторканими.',
            clearDemoData
        );
        return;
    }
    openConfirmModal(
        'Завантажити демо-дані?',
        'До бази буде додано демонстраційні оцінки та заходи за Листопад 2026 (повторне натискання цієї кнопки дозволить прибрати лише демо-дані).',
        loadDemoData
    );
}

export function setViewMode(mode) {
    state.viewMode = mode;
    renderCurrentView();
}

export function setCuratorFilter(val) {
    state.curatorFilter = val;
    renderCurrentView();
}

export function setSearchQuery(val) {
    state.searchQuery = val;
    const tbody = document.getElementById('overview-table-body');
    if (tbody && state.activeTab === 'overview') {
        tbody.innerHTML = buildOverviewTableRowsHtml(calculateAllUnitsStats());
        return;
    }
    renderCurrentView();
}

export function setNormFilterCurator(val) {
    state.normFilterCurator = val;
    renderCurrentView();
}

export function setActFilter(field, val) {
    if (field === 'curator') state.actFilterCurator = val;
    if (field === 'type') state.actFilterType = val;
    if (field === 'unit') state.actFilterUnit = val;
    renderCurrentView();
}



// =========================================================================
// AUTH MODALS (LOGIN & CHANGE PASSWORD)
// =========================================================================

export function openLoginModal() {
    if (!state.syncUrl) {
        showToast('Спочатку підключіть Google Sync (URL таблиці)', 'info');
        openSyncModal();
        return;
    }
    const errEl = document.getElementById('login-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    document.getElementById('login-input').value = '';
    document.getElementById('login-password').value = '';
    const m = document.getElementById('modal-login');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
    setTimeout(() => document.getElementById('login-input')?.focus(), 50);
}

export async function submitLoginForm(e) {
    e.preventDefault();
    const login = document.getElementById('login-input').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-submit');

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Вхід...';

    try {
        const user = await apiLogin(login, password);
        closeModal('modal-login');
        renderCurrentView();
        showToast(`Вітаємо, ${user.name}!`, 'success');
        syncNow(true);
        if (user.mustChangePassword) {
            openPasswordModal(true);
        }
    } catch (err) {
        errEl.textContent = err.message || 'Не вдалося увійти';
        errEl.classList.remove('hidden');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Увійти';
    }
}

export async function logoutUser() {
    await apiLogout();
    showToast('Ви вийшли з облікового запису (режим перегляду)', 'info');
}

export function openPasswordModal(forced = false) {
    if (!state.currentUser) return;
    const errEl = document.getElementById('pwd-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    const banner = document.getElementById('pwd-forced-banner');
    if (banner) banner.classList.toggle('hidden', !forced);
    document.getElementById('pwd-old').value = '';
    document.getElementById('pwd-new').value = '';
    document.getElementById('pwd-confirm').value = '';
    const m = document.getElementById('modal-password');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
    setTimeout(() => document.getElementById('pwd-old')?.focus(), 50);
}

export async function submitPasswordForm(e) {
    e.preventDefault();
    const oldP = document.getElementById('pwd-old').value;
    const newP = document.getElementById('pwd-new').value;
    const confP = document.getElementById('pwd-confirm').value;
    const errEl = document.getElementById('pwd-error');
    const btn = document.getElementById('pwd-submit');

    errEl.classList.add('hidden');
    if (newP !== confP) {
        errEl.textContent = 'Новий пароль та підтвердження не збігаються';
        errEl.classList.remove('hidden');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Збереження...';
    try {
        await apiChangePassword(oldP, newP);
        closeModal('modal-password');
        showToast('Пароль успішно змінено', 'success');
    } catch (err) {
        errEl.textContent = err.message || 'Помилка зміни пароля';
        errEl.classList.remove('hidden');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Зберегти';
    }
}

// =========================================================================
// TAB 8: ADMINISTRATION (USERS & UNIT CURATORS — ADMIN ONLY)
// =========================================================================

export async function refreshAdminUsers() {
    if (!isAdmin()) return;
    const status = document.getElementById('admin-users-status');
    if (status) status.textContent = 'Оновлення списку з Google Таблиці...';
    try {
        await apiListUsers();
        if (state.activeTab === 'admin') {
            renderAdminTab(document.getElementById('main-content'));
            if (window.lucide) window.lucide.createIcons();
        }
    } catch (err) {
        if (status) status.textContent = 'Помилка завантаження: ' + err.message;
        showToast('Не вдалося завантажити користувачів: ' + err.message, 'error');
    }
}

function getAllCuratorCandidates() {
    const set = new Set(CURATORS);
    state.adminUsers.forEach(u => {
        if (u.role === 'curator' && u.name) set.add(u.name);
    });
    UNITS.forEach(u => {
        if (u.curator) set.add(u.curator);
    });
    return [...set];
}

function renderAdminTab(container) {
    const users = state.adminUsers || [];
    const meLogin = state.currentUser?.login || '';
    const curatorOptions = getAllCuratorCandidates();

    const userRowsHtml = users.length === 0 ? `
        <tr>
            <td colspan="5" class="py-8 text-center text-slate-400 text-xs">
                Завантаження списку користувачів... Якщо список не з’явився, натисніть «Оновити».
            </td>
        </tr>
    ` : users.map(u => {
        const isMe = u.login === meLogin;
        const roleBadge = u.role === 'admin'
            ? `<span class="px-2 py-0.5 rounded-md bg-slate-900 text-amber-400 text-[11px] font-bold">Адмін</span>`
            : `<span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">Куратор</span>`;
        let statusBadge = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">Активний</span>`;
        if (u.locked) {
            statusBadge = `<span class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold">Заблоковано (${u.failedAttempts}/5)</span>`;
        } else if (u.mustChangePassword) {
            statusBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">Стартовий пароль</span>`;
        } else if (u.failedAttempts > 0) {
            statusBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">Невдалих спроб: ${u.failedAttempts}</span>`;
        }

        return `
            <tr class="hover:bg-slate-50/80">
                <td class="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                    ${escapeHtml(u.login)}
                    ${isMe ? `<span class="ml-1 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">ви</span>` : ''}
                </td>
                <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(u.name)}</td>
                <td class="py-3 px-4">${roleBadge}</td>
                <td class="py-3 px-4">${statusBadge}</td>
                <td class="py-3 px-4 text-right whitespace-nowrap space-x-1">
                    ${u.locked ? `
                        <button data-login="${escapeHtml(u.login)}" onclick="requestUnlockUser(this.dataset.login)" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer" title="Розблокувати користувача">
                            <i data-lucide="unlock" class="w-3.5 h-3.5"></i>
                            Розблокувати
                        </button>
                    ` : ''}
                    <button data-login="${escapeHtml(u.login)}" onclick="openUserModal(this.dataset.login)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer" title="Редагувати користувача">
                        <i data-lucide="pencil" class="w-4 h-4"></i>
                    </button>
                    ${!isMe ? `
                        <button data-login="${escapeHtml(u.login)}" onclick="requestResetUserPassword(this.dataset.login)" class="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-50 cursor-pointer" title="Скинути пароль на стартовий">
                            <i data-lucide="key-round" class="w-4 h-4"></i>
                        </button>
                        <button data-login="${escapeHtml(u.login)}" onclick="requestDeleteUser(this.dataset.login)" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer" title="Видалити користувача">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    ` : ''}
                </td>
            </tr>
        `;
    }).join('');

    const unitsBlocksHtml = CLUSTERS_ORDER.map(clusterId => {
        const cl = CLUSTERS[clusterId];
        const clUnits = UNITS.filter(u => u.cluster === clusterId);
        return `
            <div class="rounded-xl border border-slate-200 overflow-hidden">
                <div class="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-xs uppercase tracking-wider">${cl.name}</span>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">${cl.badge}</span>
                    </div>
                    <div class="flex items-center gap-2 text-xs">
                        <span class="text-slate-400 text-[11px]">На весь кущ:</span>
                        <select onchange="if(this.value){ applyClusterCurator('${clusterId}', this.value); this.value=''; }" class="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none">
                            <option value="">Обрати куратора...</option>
                            ${curatorOptions.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="divide-y divide-slate-100 bg-white">
                    ${clUnits.map(u => `
                        <div class="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600 border border-slate-200'}">${u.isHub ? 'КУЩ' : 'ТВП'}</span>
                                <span class="font-semibold text-slate-800">${u.name}</span>
                            </div>
                            <select data-unit-id="${u.id}" data-cluster="${clusterId}" class="admin-unit-curator px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-slate-50 focus:outline-none focus:border-[#d97706] min-w-[200px]">
                                <option value="" ${!u.curator ? 'selected' : ''}>— Не призначено —</option>
                                ${curatorOptions.map(c => `<option value="${escapeHtml(c)}" ${u.curator === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                            </select>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <!-- Users Management -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div class="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-bold text-slate-900 text-base flex items-center gap-2">
                        <i data-lucide="users" class="w-4 h-4 text-[#d97706]"></i>
                        Користувачі та доступи (${users.length})
                    </h2>
                    <p id="admin-users-status" class="text-xs text-slate-500 mt-0.5">
                        Після 5 невірних спроб входу користувач блокується. Паролі також можна переглянути або змінити напряму на аркуші <code>Users</code> у Google Таблиці.
                    </p>
                </div>
                <div class="flex items-center gap-2">
                    <button onclick="refreshAdminUsers()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer">
                        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                        Оновити
                    </button>
                    <button onclick="openUserModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                        <i data-lucide="user-plus" class="w-3.5 h-3.5 text-amber-400"></i>
                        Додати користувача
                    </button>
                </div>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th class="py-2.5 px-4">Логін</th>
                            <th class="py-2.5 px-4">ПІБ</th>
                            <th class="py-2.5 px-4">Роль</th>
                            <th class="py-2.5 px-4">Статус</th>
                            <th class="py-2.5 px-4 text-right">Дії</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-xs">
                        ${userRowsHtml}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Units Curator Assignment -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div class="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-bold text-slate-900 text-base flex items-center gap-2">
                        <i data-lucide="building-2" class="w-4 h-4 text-[#d97706]"></i>
                        Закріплення кураторів за підрозділами (22)
                    </h2>
                    <p class="text-xs text-slate-500 mt-0.5">
                        Зміни зберігаються на аркуші <code>Units</code> у Google Таблиці та автоматично оновлюються в усіх користувачів.
                    </p>
                </div>
                <button id="btn-save-units" onclick="saveUnitsAssignments()" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d97706] hover:bg-amber-700 text-white text-xs font-semibold shadow-sm cursor-pointer">
                    <i data-lucide="save" class="w-3.5 h-3.5"></i>
                    Зберегти закріплення
                </button>
            </div>
            <div class="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
                ${unitsBlocksHtml}
            </div>
        </div>
    `;
}

export function openUserModal(login = null) {
    if (!isAdmin()) return;
    const errEl = document.getElementById('user-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

    const loginInput = document.getElementById('user-login');
    const nameInput = document.getElementById('user-name');
    const roleSelect = document.getElementById('user-role');
    const titleEl = document.getElementById('user-modal-title');
    const hintEl = document.getElementById('user-password-hint');

    if (login) {
        const existing = state.adminUsers.find(u => u.login === login);
        if (!existing) return;
        state.editingUserLogin = login;
        titleEl.textContent = `Редагувати користувача (${login})`;
        loginInput.value = existing.login;
        loginInput.disabled = true;
        nameInput.value = existing.name;
        roleSelect.value = existing.role;
        roleSelect.disabled = existing.login === state.currentUser?.login;
        hintEl.classList.add('hidden');
    } else {
        state.editingUserLogin = null;
        titleEl.textContent = 'Додати користувача';
        loginInput.value = '';
        loginInput.disabled = false;
        nameInput.value = '';
        roleSelect.value = 'curator';
        roleSelect.disabled = false;
        hintEl.classList.remove('hidden');
    }

    const m = document.getElementById('modal-user');
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
}

export async function submitUserForm(e) {
    e.preventDefault();
    if (!isAdmin()) return;
    const isNew = !state.editingUserLogin;
    const login = isNew ? document.getElementById('user-login').value.trim() : state.editingUserLogin;
    const name = document.getElementById('user-name').value.trim();
    const role = document.getElementById('user-role').value;
    const errEl = document.getElementById('user-error');
    const btn = document.getElementById('user-submit');

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Збереження...';
    try {
        await apiSaveUser({ isNew, login, name, role });
        closeModal('modal-user');
        renderCurrentView();
        showToast(isNew ? `Користувача ${login.toUpperCase()} створено` : 'Дані користувача оновлено', 'success');
    } catch (err) {
        errEl.textContent = err.message || 'Помилка збереження';
        errEl.classList.remove('hidden');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Зберегти';
    }
}

export async function requestUnlockUser(login) {
    if (!isAdmin()) return;
    try {
        await apiUnlockUser(login);
        renderCurrentView();
        showToast(`Користувача ${login} розблоковано`, 'success');
    } catch (err) {
        showToast('Помилка: ' + err.message, 'error');
    }
}

export function requestResetUserPassword(login) {
    if (!isAdmin()) return;
    openConfirmModal(
        `Скинути пароль для ${login}?`,
        'Користувачу буде встановлено стартовий пароль (з налаштувань сервера), знято блокування та завершено активні сесії.',
        async () => {
            try {
                await apiResetPassword(login);
                renderCurrentView();
                showToast(`Пароль для ${login} скинуто на стартовий`, 'info');
            } catch (err) {
                showToast('Помилка: ' + err.message, 'error');
            }
        }
    );
}

export function requestDeleteUser(login) {
    if (!isAdmin()) return;
    openConfirmModal(
        `Видалити користувача ${login}?`,
        'Обліковий запис буде видалено з аркуша Users, а його сесії завершено. Історія вже внесених ним оцінок збережеться.',
        async () => {
            try {
                await apiDeleteUser(login);
                renderCurrentView();
                showToast(`Користувача ${login} видалено`, 'info');
            } catch (err) {
                showToast('Помилка: ' + err.message, 'error');
            }
        }
    );
}

export function applyClusterCurator(clusterId, curatorName) {
    document.querySelectorAll(`.admin-unit-curator[data-cluster="${clusterId}"]`).forEach(sel => {
        sel.value = curatorName;
    });
}

export async function saveUnitsAssignments() {
    if (!isAdmin()) return;
    const btn = document.getElementById('btn-save-units');
    const selects = [...document.querySelectorAll('.admin-unit-curator')];
    const units = selects.map(sel => ({
        unitId: sel.dataset.unitId,
        curator: sel.value
    }));
    if (btn) { btn.disabled = true; btn.textContent = 'Збереження...'; }
    try {
        await apiSaveUnits(units);
        renderCurrentView();
        showToast('Закріплення кураторів збережено у Google Таблиці', 'success');
    } catch (err) {
        showToast('Помилка збереження: ' + err.message, 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Зберегти закріплення'; }
    }
}


// =========================================================================
// TAB: CASES REGISTRY (ALL CASES ACROSS OBLAST FOR SELECTED MONTH)
// =========================================================================

function filterMonthCases(monthCases) {
    let list = monthCases;
    if (state.caseFilterUnit !== 'all') list = list.filter(c => c.unitId === state.caseFilterUnit);
    if (state.caseFilterCurator !== 'all') list = list.filter(c => c.curator === state.caseFilterCurator);
    if (state.caseFilterBlock !== 'all') {
        list = list.filter(c => getCriterionByCode(c.code)?.block === state.caseFilterBlock);
    }
    if (state.caseFilterKind === 'penalty') list = list.filter(c => Number(c.points) < 0);
    else if (state.caseFilterKind === 'bonus') list = list.filter(c => Number(c.points) > 0);
    else if (state.caseFilterKind === 'audit') list = list.filter(c => parseCrossAuditComment(c.comment).isCrossAudit);

    if (state.caseSearchQuery.trim()) {
        const q = state.caseSearchQuery.toLowerCase().trim();
        list = list.filter(c => {
            const u = getUnitById(c.unitId);
            const crit = getCriterionByCode(c.code);
            return String(c.code || '').toLowerCase().includes(q) ||
                String(c.comment || '').toLowerCase().includes(q) ||
                String(c.curator || '').toLowerCase().includes(q) ||
                String(u?.name || '').toLowerCase().includes(q) ||
                String(crit?.name || '').toLowerCase().includes(q);
        });
    }
    return list;
}

function buildCasesTableRowsHtml(filteredCases, hasActionsCol, deletable) {
    if (filteredCases.length === 0) {
        return `<tr><td colspan="${hasActionsCol ? 7 : 6}" class="py-10 text-center text-slate-400">Оцінок за обраними фільтрами немає</td></tr>`;
    }
    return filteredCases.map(c => {
        const u = getUnitById(c.unitId);
        const crit = getCriterionByCode(c.code);
        const isBonus = Number(c.points) > 0;
        const ca = parseCrossAuditComment(c.comment);
        const rowEditable = canEditRecord(c);
        return `
            <tr class="${ca.isCrossAudit ? 'bg-indigo-50/30' : ''} hover:bg-slate-50/80">
                <td class="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">${formatDateUA(c.date)}</td>
                <td class="py-3 px-4 font-semibold text-slate-900">
                    <button data-unit="${escapeHtml(c.unitId)}" onclick="openUnitModal(this.dataset.unit)" class="print-keep text-left hover:text-[#d97706] transition-colors cursor-pointer">
                        ${u ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded mr-1.5 ${u.isHub ? 'bg-[#0f172a] text-amber-400' : 'bg-slate-100 text-slate-600'}">${u.isHub ? 'КУЩ' : 'ТВП'}</span>${escapeHtml(u.name)}` : escapeHtml(c.unitId)}
                    </button>
                </td>
                <td class="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">${escapeHtml(c.curator)}</td>
                <td class="py-3 px-4">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-bold px-1.5 py-0.5 rounded text-[11px] ${isBonus ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">${escapeHtml(c.code)}</span>
                        <span class="font-medium text-slate-800">${crit ? crit.name : escapeHtml(c.code)}</span>
                        ${c.isRepeat ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">×1.5</span>` : ''}
                        ${ca.isCrossAudit ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">Аудит: ${escapeHtml(ca.auditor)}</span>` : ''}
                    </div>
                    <div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(c.source || '')}</div>
                </td>
                <td class="py-3 px-4 text-center font-extrabold whitespace-nowrap ${isBonus ? 'text-emerald-600' : 'text-red-600'}">
                    ${isBonus ? '+' + formatNum(c.points) : formatNum(c.points)}
                </td>
                <td class="py-3 px-4 text-slate-600 max-w-xs">${escapeHtml(ca.text || '—')}</td>
                ${hasActionsCol ? `
                <td class="py-3 px-4 text-right no-print whitespace-nowrap">
                    ${rowEditable ? `
                    <button data-id="${escapeHtml(c.id)}" onclick="openEditCaseModal(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer" title="Редагувати оцінку">
                        <i data-lucide="pencil" class="w-4 h-4"></i>
                    </button>` : ''}
                    ${deletable ? `
                    <button data-id="${escapeHtml(c.id)}" onclick="requestDeleteCase(this.dataset.id)" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer" title="Видалити оцінку">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>` : ''}
                </td>` : ''}
            </tr>
        `;
    }).join('');
}

function renderCasesTab(container) {
    const monthCases = getMonthCases();
    const filtered = filterMonthCases(monthCases);
    const editable = canEdit() && isMonthEditable(state.selectedMonth);
    const deletable = canDelete();
    const hasActionsCol = editable || deletable;

    const penCount = filtered.filter(c => Number(c.points) < 0).length;
    const bonCount = filtered.filter(c => Number(c.points) > 0).length;
    const audCount = filtered.filter(c => parseCrossAuditComment(c.comment).isCrossAudit).length;

    container.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm card-print">
                <div class="text-xs font-semibold text-slate-500 uppercase">Усього кейсів (за фільтром)</div>
                <div id="cases-kpi-total" class="text-2xl font-extrabold text-slate-900 mt-1">${filtered.length}</div>
            </div>
            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm border-l-4 border-l-red-500 card-print">
                <div class="text-xs font-semibold text-red-700 uppercase">Порушень / Штрафів</div>
                <div id="cases-kpi-penalties" class="text-2xl font-extrabold text-red-600 mt-1">${penCount}</div>
            </div>
            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm border-l-4 border-l-emerald-500 card-print">
                <div class="text-xs font-semibold text-emerald-700 uppercase">Бонусів / Перехресних аудитів</div>
                <div class="text-2xl font-extrabold text-emerald-600 mt-1"><span id="cases-kpi-bonuses">${bonCount}</span> <span class="text-sm font-semibold text-indigo-600 ml-2">· аудитів: <span id="cases-kpi-audits">${audCount}</span></span></div>
            </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden card-print">
            <div class="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <h3 class="font-bold text-slate-900 text-sm">Реєстр оцінок за ${getMonthLabel(state.selectedMonth)} (<span id="cases-table-count">${filtered.length}</span>)</h3>
                <div class="flex flex-wrap items-center gap-2 no-print">
                    <select id="case-filter-unit-sel" onchange="setCaseFilter('unit', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 max-w-[200px]">
                        ${buildHierarchicalUnitOptionsHtml(true)}
                    </select>
                    <select onchange="setCaseFilter('curator', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="all" ${state.caseFilterCurator === 'all' ? 'selected' : ''}>Усі куратори</option>
                        ${CURATORS.map(c => `<option value="${escapeHtml(c)}" ${state.caseFilterCurator === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                    </select>
                    <select onchange="setCaseFilter('block', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="all" ${state.caseFilterBlock === 'all' ? 'selected' : ''}>Усі блоки</option>
                        ${BLOCKS.map(b => `<option value="${b.id}" ${state.caseFilterBlock === b.id ? 'selected' : ''}>${b.short}</option>`).join('')}
                    </select>
                    <select onchange="setCaseFilter('kind', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="all" ${state.caseFilterKind === 'all' ? 'selected' : ''}>Штрафи та бонуси</option>
                        <option value="penalty" ${state.caseFilterKind === 'penalty' ? 'selected' : ''}>Лише штрафи</option>
                        <option value="bonus" ${state.caseFilterKind === 'bonus' ? 'selected' : ''}>Лише бонуси</option>
                        <option value="audit" ${state.caseFilterKind === 'audit' ? 'selected' : ''}>Перехресний аудит</option>
                    </select>
                    <div class="relative">
                        <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
                        <input type="text" id="case-search-input" value="${escapeHtml(state.caseSearchQuery)}" oninput="setCaseSearchQuery(this.value)" placeholder="Пошук по суті чи коду..." class="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#d97706] w-44">
                    </div>
                </div>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th class="py-3 px-4">Дата</th>
                            <th class="py-3 px-4">Підрозділ</th>
                            <th class="py-3 px-4">Куратор</th>
                            <th class="py-3 px-4">Критерій</th>
                            <th class="py-3 px-4 text-center">Бал</th>
                            <th class="py-3 px-4">Суть кейсу</th>
                            ${hasActionsCol ? `<th class="py-3 px-4 text-right no-print">Дія</th>` : ''}
                        </tr>
                    </thead>
                    <tbody id="cases-table-body" class="divide-y divide-slate-100 text-xs">
                        ${buildCasesTableRowsHtml(filtered, hasActionsCol, deletable)}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    const unitSel = document.getElementById('case-filter-unit-sel');
    if (unitSel) unitSel.value = state.caseFilterUnit;
}

export function setCaseFilter(field, val) {
    if (field === 'unit') state.caseFilterUnit = val;
    if (field === 'curator') state.caseFilterCurator = val;
    if (field === 'block') state.caseFilterBlock = val;
    if (field === 'kind') state.caseFilterKind = val;
    renderCurrentView();
}

export function setCaseSearchQuery(val) {
    state.caseSearchQuery = val;
    const tbody = document.getElementById('cases-table-body');
    if (tbody && state.activeTab === 'cases') {
        const filtered = filterMonthCases(getMonthCases());
        const editable = canEdit() && isMonthEditable(state.selectedMonth);
        const deletable = canDelete();
        tbody.innerHTML = buildCasesTableRowsHtml(filtered, editable || deletable, deletable);
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt('cases-kpi-total', filtered.length);
        setTxt('cases-kpi-penalties', filtered.filter(c => Number(c.points) < 0).length);
        setTxt('cases-kpi-bonuses', filtered.filter(c => Number(c.points) > 0).length);
        setTxt('cases-kpi-audits', filtered.filter(c => parseCrossAuditComment(c.comment).isCrossAudit).length);
        setTxt('cases-table-count', filtered.length);
        if (window.lucide) window.lucide.createIcons();
        return;
    }
    renderCurrentView();
}

// =========================================================================
// TAB: CROSS-AUDITS (SUBMIT -> CURATOR REPLY -> ADMIN APPROVE / REJECT)
// =========================================================================

export async function refreshAudits() {
    if (!state.syncUrl || !state.currentUser) return;
    try {
        await apiListAudits();
        updateNavActiveState();
        if (state.activeTab === 'audits') {
            renderAuditsTab(document.getElementById('main-content'));
            if (window.lucide) window.lucide.createIcons();
        }
    } catch (err) {
        showToast('Не вдалося оновити перехресні аудити: ' + err.message, 'error');
    }
}

export function setAuditFilter(status) {
    state.auditFilterStatus = status;
    renderCurrentView();
}

function renderAuditsTab(container) {
    const all = state.audits || [];
    const pendingCnt = all.filter(a => a.status === 'pending').length;
    const approvedCnt = all.filter(a => a.status === 'approved').length;
    const rejectedCnt = all.filter(a => a.status === 'rejected').length;

    const list = state.auditFilterStatus === 'all'
        ? all
        : all.filter(a => a.status === state.auditFilterStatus);

    const admin = isAdmin();
    const myName = state.currentUser?.name || '';

    const cardsHtml = list.length === 0 ? `
        <div class="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-slate-400 text-sm">
            Заявок перехресного аудиту за обраним фільтром поки немає.
        </div>
    ` : list.map(a => {
        const u = getUnitById(a.unitId);
        const crit = getCriterionByCode(a.code);
        const isBonus = Number(a.points) > 0;
        const isTargetCurator = a.unitCurator === myName;
        const canReply = a.status === 'pending' && (isTargetCurator || admin);

        let statusBadge = `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold">На розгляді</span>`;
        if (a.status === 'approved') {
            statusBadge = `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">Погоджено · у рейтингу</span>`;
        } else if (a.status === 'rejected') {
            statusBadge = `<span class="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-bold">Відхилено (архів)</span>`;
        }

        return `
            <div class="bg-white rounded-2xl border ${a.status === 'pending' ? 'border-indigo-200 ring-1 ring-indigo-100' : 'border-slate-200/80'} shadow-sm p-5 space-y-3">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="space-y-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            ${statusBadge}
                            <span class="font-bold px-2 py-0.5 rounded text-xs ${isBonus ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">${escapeHtml(a.code)}</span>
                            <span class="font-bold text-slate-900 text-sm">${crit ? crit.name : escapeHtml(a.code)}</span>
                            ${a.isRepeat ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">×1.5</span>` : ''}
                        </div>
                        <div class="text-xs text-slate-500">
                            Підрозділ: <b class="text-slate-800">${u ? u.name : escapeHtml(a.unitId)}</b> (куратор: <b>${escapeHtml(a.unitCurator)}</b>)
                            · Дата: <b>${formatDateUA(a.date)}</b> · ${escapeHtml(a.source)}
                        </div>
                        <div class="text-xs text-indigo-700 font-medium">
                            Провів перехресний аудит: <b>${escapeHtml(a.authorName)}</b>
                        </div>
                    </div>
                    <div class="text-right shrink-0">
                        <span class="text-xl font-extrabold ${isBonus ? 'text-emerald-600' : 'text-red-600'}">${isBonus ? '+' + formatNum(a.points) : formatNum(a.points)}</span>
                        <div class="text-[10px] text-slate-400">балів</div>
                    </div>
                </div>

                ${a.comment ? `
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-800">
                        <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Суть аудиту</div>
                        ${escapeHtml(a.comment)}
                    </div>
                ` : ''}

                <!-- Curator Explanation -->
                ${a.curatorReply ? `
                    <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs text-blue-950">
                        <div class="text-[10px] font-bold uppercase text-blue-600 mb-1">Пояснення куратора підрозділу (${escapeHtml(a.unitCurator)})</div>
                        ${escapeHtml(a.curatorReply)}
                    </div>
                ` : ''}

                ${canReply ? `
                    <div class="flex flex-col sm:flex-row gap-2 pt-1">
                        <input type="text" id="audit-reply-${escapeHtml(a.id)}" maxlength="2000" value="${escapeHtml(a.curatorReply || '')}" placeholder="Додати пояснення або коментар куратора підрозділу..." class="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-500">
                        <button id="audit-reply-btn-${escapeHtml(a.id)}" data-id="${escapeHtml(a.id)}" onclick="submitAuditReply(this.dataset.id)" class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50">
                            Зберегти пояснення
                        </button>
                    </div>
                ` : ''}

                <!-- Admin Decision -->
                ${a.status !== 'pending' && (a.adminComment || a.reviewedBy) ? `
                    <div class="p-3 rounded-xl ${a.status === 'approved' ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-100 border-slate-200'} border text-xs">
                        <span class="font-bold">${a.status === 'approved' ? 'Погодив' : 'Відхилив'}:</span> ${escapeHtml(a.reviewedBy || 'Адміністратор')}
                        ${a.adminComment ? `<div class="mt-1 text-slate-700">Коментар: ${escapeHtml(a.adminComment)}</div>` : ''}
                    </div>
                ` : ''}

                ${admin && a.status === 'pending' ? `
                    <div class="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input type="text" id="audit-admin-note-${escapeHtml(a.id)}" maxlength="2000" placeholder="Коментар адміністратора (необов’язково)..." class="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-900">
                        <div class="flex items-center gap-2 shrink-0">
                            <button id="audit-approve-btn-${escapeHtml(a.id)}" data-id="${escapeHtml(a.id)}" onclick="submitAuditReview(this.dataset.id, 'approved')" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                                Погодити
                            </button>
                            <button id="audit-reject-btn-${escapeHtml(a.id)}" data-id="${escapeHtml(a.id)}" onclick="submitAuditReview(this.dataset.id, 'rejected')" class="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                                Відхилити
                            </button>
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="bg-[#0f172a] rounded-2xl p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <h2 class="text-lg font-bold flex items-center gap-2">
                    <i data-lucide="scale" class="w-5 h-5 text-indigo-400"></i>
                    Перехресний аудит підрозділів
                </h2>
                <p class="text-xs text-slate-300 mt-1">
                    Відображаються заявки за всі місяці. Заявки на розгляді не впливають на рейтинг до погодження адміністратором. Відхилені заявки зберігаються тут в історії.
                </p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button onclick="refreshAudits()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer">
                    <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                    Оновити
                </button>
                <button onclick="openAuditModal()" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm cursor-pointer">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Подати аудит
                </button>
            </div>
        </div>

        <div class="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/70 gap-1">
            <button onclick="setAuditFilter('all')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.auditFilterStatus === 'all' ? 'bg-slate-900 text-white' : 'text-slate-700'}">Усі (${all.length})</button>
            <button onclick="setAuditFilter('pending')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.auditFilterStatus === 'pending' ? 'bg-amber-600 text-white' : 'text-slate-700'}">На розгляді (${pendingCnt})</button>
            <button onclick="setAuditFilter('approved')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.auditFilterStatus === 'approved' ? 'bg-emerald-600 text-white' : 'text-slate-700'}">Погоджено (${approvedCnt})</button>
            <button onclick="setAuditFilter('rejected')" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${state.auditFilterStatus === 'rejected' ? 'bg-slate-700 text-white' : 'text-slate-700'}">Відхилено (${rejectedCnt})</button>
        </div>

        <div class="space-y-4">
            ${cardsHtml}
        </div>
    `;
}

export async function submitAuditReply(id) {
    const input = document.getElementById(`audit-reply-${id}`);
    const btn = document.getElementById(`audit-reply-btn-${id}`);
    const reply = input ? input.value.trim() : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Збереження...'; }
    try {
        await apiCommentAudit(id, reply);
        renderCurrentView();
        showToast('Пояснення куратора збережено', 'success');
    } catch (err) {
        showToast('Помилка: ' + err.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Зберегти пояснення'; }
    }
}

export async function submitAuditReview(id, decision) {
    if (!isAdmin()) return;
    const noteInput = document.getElementById(`audit-admin-note-${id}`);
    const adminComment = noteInput ? noteInput.value.trim() : '';
    const title = decision === 'approved' ? 'Погодити перехресний аудит?' : 'Відхилити перехресний аудит?';
    const msg = decision === 'approved'
        ? 'Кейс буде додано в рейтинг перевіреного підрозділу (та +1 захід «Перехресний аудит» у журнал).'
        : 'Заявку буде відхилено (на рейтинг не вплине, але збережеться в історії).';
    openConfirmModal(title, msg, async () => {
        const approveBtn = document.getElementById(`audit-approve-btn-${id}`);
        const rejectBtn = document.getElementById(`audit-reject-btn-${id}`);
        if (approveBtn) approveBtn.disabled = true;
        if (rejectBtn) rejectBtn.disabled = true;
        try {
            await apiReviewAudit(id, decision, adminComment);
            renderCurrentView();
            showToast(decision === 'approved' ? 'Перехресний аудит погоджено та додано в рейтинг' : 'Заявку відхилено (збережено в історії)', 'info');
        } catch (err) {
            showToast('Помилка: ' + err.message, 'error');
            if (approveBtn) approveBtn.disabled = false;
            if (rejectBtn) rejectBtn.disabled = false;
        }
    });
}
