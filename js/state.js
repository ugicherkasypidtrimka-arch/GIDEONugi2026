import { applyDirectory, DEFAULT_API_URL, STORAGE_KEYS, UNITS } from './config.js';
import { getLocalTodayISO, showToast } from './utils.js';

// =========================================================================
// APPLICATION STATE & LOCALSTORAGE PERSISTENCE
// =========================================================================

export const state = {
    activeTab: 'overview',
    selectedMonth: getLocalTodayISO().slice(0, 7),
    viewMode: 'hierarchy', // hierarchy | score | hub | tvp
    curatorFilter: 'all',
    searchQuery: '',
    actFilterCurator: 'all',
    actFilterType: 'all',
    actFilterUnit: 'all',
    normFilterCurator: 'all',
    caseFilterCurator: 'all',
    caseFilterUnit: 'all',
    caseFilterBlock: 'all',
    caseFilterKind: 'all', // all | penalty | bonus | audit
    caseSearchQuery: '',
    auditFilterStatus: 'all', // all | pending | approved | rejected
    caseModalMode: 'normal', // normal | audit
    cases: [],
    activities: [],
    audits: [],
    syncUrl: '',
    sessionToken: '',
    currentUser: null, // { login, name, role: 'admin'|'curator', mustChangePassword }
    adminUsers: [],
    editingUserLogin: null,
    pending: [], // queue of not-yet-synced changes: {op, type, data|id}
    activeUnitModalId: null,
    activeUnitModalSubtab: 'cases',
    editingCaseId: null,
    editingActivityId: null,
    inlineDraft: null,
    chartInstance: null
};

// Role helpers:
// - When connected to Google Sheets (syncUrl is set):
//     guest   -> read-only
//     curator -> add & edit cases/activities
//     admin   -> add, edit, delete, clear month, import, manage users & units
// - When running purely locally (no syncUrl configured yet):
//     local editing/deleting is allowed so the dashboard can be tried offline.
export function isAdmin() {
    return state.currentUser?.role === 'admin';
}

export function canEdit() {
    if (!state.syncUrl) return true;
    return state.currentUser?.role === 'admin' || state.currentUser?.role === 'curator';
}

export function canDelete() {
    if (!state.syncUrl) return true;
    return state.currentUser?.role === 'admin';
}

export function isMonthEditable(monthStr) {
    if (!state.syncUrl || isAdmin()) return true;
    const m = String(monthStr || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return false;
    const todayIso = getLocalTodayISO();
    const curMonth = todayIso.slice(0, 7);
    const day = Number(todayIso.slice(8, 10)) || 1;
    if (m === curMonth) return true;
    if (m > curMonth) return false;
    if (day <= 5) {
        const [y, mo] = curMonth.split('-').map(Number);
        const prev = new Date(y, mo - 2, 1);
        const prevKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
        if (m === prevKey) return true;
    }
    return false;
}

export function canEditUnit(unitId, monthStr = null) {
    if (!canEdit()) return false;
    if (monthStr && !isMonthEditable(monthStr)) return false;
    if (!state.syncUrl || isAdmin()) return true;
    const u = UNITS.find(x => x.id === unitId);
    return Boolean(u && state.currentUser?.name && u.curator === state.currentUser.name);
}

export function getEditableUnits() {
    if (!canEdit()) return [];
    if (!state.syncUrl || isAdmin()) return UNITS;
    const myName = state.currentUser?.name || '';
    return UNITS.filter(u => u.curator === myName);
}

export function getForeignUnits() {
    if (!state.syncUrl || isAdmin()) return UNITS;
    const myName = state.currentUser?.name || '';
    return UNITS.filter(u => u.curator !== myName);
}

function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
        return parsed ?? fallback;
    } catch (err) {
        console.error('Error reading localStorage key', key, err);
        return fallback;
    }
}

export function loadFromStorage() {
    state.cases = readJSON(STORAGE_KEYS.CASES, []);
    state.activities = readJSON(STORAGE_KEYS.ACTIVITIES, []);
    state.pending = readJSON(STORAGE_KEYS.PENDING, []);
    const storedSyncUrl = localStorage.getItem(STORAGE_KEYS.SYNC_URL);
    state.syncUrl = storedSyncUrl !== null ? storedSyncUrl : (DEFAULT_API_URL || '');

    const savedSession = readJSON(STORAGE_KEYS.SESSION, null);
    if (savedSession && savedSession.token && savedSession.user?.login) {
        state.sessionToken = String(savedSession.token);
        state.currentUser = savedSession.user;
    } else {
        state.sessionToken = '';
        state.currentUser = null;
    }

    const savedDir = readJSON(STORAGE_KEYS.DIRECTORY, null);
    if (savedDir) applyDirectory(savedDir);
}

export function saveToStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.CASES, JSON.stringify(state.cases));
        localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(state.activities));
    } catch (err) {
        console.error('Error saving to localStorage:', err);
        showToast('Помилка збереження у локальне сховище браузера', 'error');
    }
}

export function savePending() {
    try {
        localStorage.setItem(STORAGE_KEYS.PENDING, JSON.stringify(state.pending));
    } catch (err) {
        console.error('Error saving pending queue:', err);
    }
}

export function saveSyncConfig(url) {
    state.syncUrl = url;
    try {
        localStorage.setItem(STORAGE_KEYS.SYNC_URL, url);
    } catch (err) {
        console.error('Error saving sync config:', err);
    }
}

export function saveSession(token, user) {
    state.sessionToken = token || '';
    state.currentUser = user || null;
    try {
        if (state.sessionToken && state.currentUser) {
            localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify({
                token: state.sessionToken,
                user: state.currentUser
            }));
        } else {
            localStorage.removeItem(STORAGE_KEYS.SESSION);
        }
    } catch (err) {
        console.error('Error saving session:', err);
    }
}

export function clearSession() {
    state.adminUsers = [];
    state.audits = [];
    saveSession('', null);
}

export function saveDirectory(dir) {
    if (!dir) return;
    try {
        localStorage.setItem(STORAGE_KEYS.DIRECTORY, JSON.stringify(dir));
    } catch (err) {
        console.error('Error saving directory:', err);
    }
}
