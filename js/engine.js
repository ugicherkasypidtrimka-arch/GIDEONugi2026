import { CLUSTERS, CLUSTERS_ORDER, CRITERIA, UNITS } from './config.js';
import { canEditUnit, getForeignUnits, state } from './state.js';
import { escapeHtml } from './utils.js';

// =========================================================================
// CALCULATION ENGINE (100 START, +20 BONUS CAP, x1.5 REPEAT, >= 0)
// =========================================================================

export function getUnitById(id) {
    return UNITS.find(u => u.id === id);
}

export function getCriterionByCode(code) {
    return CRITERIA.find(c => c.code === code);
}

export function getZoneInfo(score) {
    if (score >= 85) {
        return {
            key: 'green',
            label: 'Зелена зона',
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            dotClass: 'bg-[#10b981]',
            textClass: 'text-emerald-600'
        };
    }
    if (score >= 65) {
        return {
            key: 'yellow',
            label: 'Жовта зона',
            badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
            dotClass: 'bg-[#f59e0b]',
            textClass: 'text-amber-600'
        };
    }
    return {
        key: 'red',
        label: 'Червона зона',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
        dotClass: 'bg-[#ef4444]',
        textClass: 'text-red-600'
    };
}

export function getPreviousMonthKey(monthStr) {
    const [y, m] = String(monthStr || '').split('-').map(Number);
    if (!y || !m) return '';
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthCases(monthStr = state.selectedMonth) {
    return state.cases
        .filter(c => c.month === monthStr)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || '')));
}

export function getMonthActivities(monthStr = state.selectedMonth) {
    return state.activities
        .filter(a => a.month === monthStr)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || '')));
}

export function compareUnitsByRank(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (b.isInspected !== a.isInspected) return (b.isInspected ? 1 : 0) - (a.isInspected ? 1 : 0);
    if (b.penalties !== a.penalties) return b.penalties - a.penalties;
    if (b.effectiveBonuses !== a.effectiveBonuses) return b.effectiveBonuses - a.effectiveBonuses;
    const bChecks = b.motorolaCount + b.covertCount;
    const aChecks = a.motorolaCount + a.covertCount;
    if (bChecks !== aChecks) return bChecks - aChecks;
    return a.name.localeCompare(b.name, 'uk');
}

export function calculateUnitsStatsForMonth(monthStr) {
    const monthCases = getMonthCases(monthStr);
    const monthActs = getMonthActivities(monthStr);

    const stats = UNITS.map(unit => {
        const uCases = monthCases.filter(c => c.unitId === unit.id);
        const uActs = monthActs.filter(a => a.unitId === unit.id);

        let penalties = 0;
        let penaltyCount = 0;
        let rawBonuses = 0;
        let bonusCount = 0;

        uCases.forEach(c => {
            const pts = Number(c.points) || 0;
            if (pts < 0) {
                penalties += pts;
                penaltyCount++;
            } else if (pts > 0) {
                rawBonuses += pts;
                bonusCount++;
            }
        });

        const effectiveBonuses = Math.min(20, rawBonuses);
        const bonusCapped = rawBonuses > 20;
        // Score is always within 0..100: bonuses only compensate penalties
        const finalScore = Math.min(100, Math.max(0, 100 + penalties + effectiveBonuses));

        let motorolaCount = 0;
        let covertCount = 0;
        let briefingCount = 0;
        let crosscheckCount = 0;

        uActs.forEach(a => {
            const cnt = Math.max(1, Number(a.count) || 1);
            if (a.type === 'motorola') motorolaCount += cnt;
            else if (a.type === 'covert') covertCount += cnt;
            else if (a.type === 'briefing') briefingCount += cnt;
            else if (a.type === 'crosscheck') crosscheckCount += cnt;
        });

        return {
            ...unit,
            penalties,
            penaltyCount,
            rawBonuses,
            effectiveBonuses,
            bonusCapped,
            bonusCount,
            score: finalScore,
            zone: getZoneInfo(finalScore),
            motorolaCount,
            covertCount,
            briefingCount,
            crosscheckCount,
            totalActivities: uActs.length,
            isInspected: uActs.length > 0 || uCases.length > 0,
            cases: uCases,
            activities: uActs
        };
    });

    const byScore = [...stats].sort(compareUnitsByRank);
    byScore.forEach((item, idx) => { item.rank = idx + 1; });

    return stats; // Returned in canonical Кущ -> ТВП order
}

export function calculateAllUnitsStats() {
    const current = calculateUnitsStatsForMonth(state.selectedMonth);
    const prevKey = getPreviousMonthKey(state.selectedMonth);
    const hasPrevData = prevKey && (
        state.cases.some(c => c.month === prevKey) ||
        state.activities.some(a => a.month === prevKey)
    );
    if (hasPrevData) {
        const prevMap = new Map(calculateUnitsStatsForMonth(prevKey).map(u => [u.id, u]));
        current.forEach(u => {
            const p = prevMap.get(u.id);
            u.prevScore = p ? p.score : null;
            u.scoreDelta = (p && u.isInspected && p.isInspected) ? Number((u.score - p.score).toFixed(1)) : null;
        });
    } else {
        current.forEach(u => { u.prevScore = null; u.scoreDelta = null; });
    }
    return current;
}

export function buildHierarchicalUnitOptionsHtml(includeAllOption = false, filterMode = false) {
    // filterMode: false (all), true/'editable' (own editable units), 'foreign' (other curators' units for cross-audit)
    let html = includeAllOption ? `<option value="all">Усі підрозділи (${UNITS.length})</option>` : '';
    const foreignSet = filterMode === 'foreign' ? new Set(getForeignUnits().map(u => u.id)) : null;
    let count = 0;
    CLUSTERS_ORDER.forEach(clusterId => {
        const cl = CLUSTERS[clusterId];
        const clUnits = UNITS.filter(u => {
            if (u.cluster !== clusterId) return false;
            if (filterMode === true || filterMode === 'editable') return canEditUnit(u.id);
            if (filterMode === 'foreign') return foreignSet.has(u.id);
            return true;
        });
        if (clUnits.length === 0) return;
        html += `<optgroup label="${escapeHtml(cl.name)} (${escapeHtml(cl.badge)})">`;
        clUnits.forEach(u => {
            count++;
            const prefix = u.isHub ? '★ [КУЩ] ' : '   ↳ [ТВП] ';
            html += `<option value="${escapeHtml(u.id)}">${prefix}${escapeHtml(u.name)} — ${escapeHtml(u.curator)}</option>`;
        });
        html += `</optgroup>`;
    });
    if ((filterMode === true || filterMode === 'editable' || filterMode === 'foreign') && count === 0) {
        return `<option value="">Немає доступних підрозділів</option>`;
    }
    return html;
}

