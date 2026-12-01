import { applyDirectory, snapshotDirectory } from './config.js';
import {
    canDelete,
    clearSession,
    saveDirectory,
    savePending,
    saveSession,
    saveSyncConfig,
    saveToStorage,
    state
} from './state.js';
import { showToast } from './utils.js';

// =========================================================================
// GOOGLE SHEETS SYNC (Apps Script web app, see gas/Code.gs), AUTH & BACKUP
//
// Model: local-first with role-based auth.
// - Guests (no login) can pull & view all data read-only.
// - Curators can add/edit cases and activities (queued locally, pushed via session).
// - Admins can also delete records, clear month, import JSON, and manage users/units.
// =========================================================================

let rerender = () => {};
let flushTimer = null;
let flushing = null;
let syncing = null;
let localMutationSeq = 0;
let lastSyncAt = null;
let needsAuthoritativePull = false;

export function setSyncRerender(fn) {
    rerender = fn;
}

function setStatus(msg) {
    const box = document.getElementById('sync-status-box');
    if (box) box.textContent = msg;
}

export function updateSyncIndicator() {
    const dot = document.getElementById('sync-dot');
    const label = document.getElementById('sync-label');
    const sublabel = document.getElementById('sync-sublabel');
    if (!dot || !label || !sublabel) return;

    if (!state.syncUrl) {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
        label.textContent = 'Локальне збереження';
        sublabel.textContent = 'Натисніть для Google Sync';
    } else if (syncing) {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse';
        label.textContent = 'Синхронізація...';
        sublabel.textContent = 'Оновлення з Google Таблиці';
    } else if (state.pending.length > 0 && state.sessionToken) {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse';
        label.textContent = `Очікує відправки: ${state.pending.length}`;
        sublabel.textContent = 'Натисніть для синхронізації';
    } else if (state.pending.length > 0 && !state.sessionToken) {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
        label.textContent = `Невідправлені зміни: ${state.pending.length}`;
        sublabel.textContent = 'Увійдіть для відправки в таблицю';
    } else {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';
        label.textContent = 'Google Sync підключено';
        sublabel.textContent = lastSyncAt
            ? 'Синхронізовано ' + lastSyncAt.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
            : 'Натисніть для синхронізації';
    }
}

// ----------------------------------------------------------------- transport

const API_TIMEOUT_MS = 25000;

async function callApi(payload, urlOverride = null) {
    const url = urlOverride !== null ? urlOverride : state.syncUrl;
    if (!url) throw new Error('URL Google Sync не вказано');
    const isDifferentUrl = urlOverride !== null && urlOverride !== state.syncUrl;
    const body = { ...payload };
    if (!isDifferentUrl && state.sessionToken && !Object.prototype.hasOwnProperty.call(body, 'session')) {
        body.session = state.sessionToken;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    let res;
    try {
        // text/plain keeps this a "simple" request (no CORS preflight), which Apps Script requires
        res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(body),
            signal: controller.signal
        });
    } catch (err) {
        if (err?.name === 'AbortError') {
            throw new Error('Перевищено час очікування відповіді сервера (25 с)');
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    let data;
    try {
        data = await res.json();
    } catch {
        throw new Error('Сервер повернув не JSON — перевірте URL (має закінчуватись на /exec) та доступ «Усі»');
    }
    if (!data.ok) {
        const err = new Error(data.error || 'Помилка сервера');
        err.code = data.code || '';
        if (err.code === 'AUTH' && state.sessionToken) {
            clearSession();
            if (state.activeTab === 'admin' || state.activeTab === 'audits') state.activeTab = 'overview';
            updateSyncIndicator();
            rerender();
        }
        throw err;
    }
    return data;
}

// -------------------------------------------------------------- pending queue

function recordId(p) {
    return p.op === 'delete' ? p.id : p.data?.id;
}

function isDemoId(id) {
    return String(id || '').startsWith('demo_');
}

function addOpToPending(op) {
    const id = recordId(op);
    if (!id || isDemoId(id)) return false;
    localMutationSeq++;
    const prev = state.pending.find(p => p.type === op.type && recordId(p) === id);
    state.pending = state.pending.filter(p => !(p.type === op.type && recordId(p) === id));
    if (op.op === 'delete' && prev?.op === 'upsert' && !state.syncUrl) {
        return true;
    }
    const owner = state.currentUser?.login || '';
    state.pending.push(owner ? { ...op, owner } : op);
    return true;
}

function enqueue(op) {
    if (!addOpToPending(op)) return;
    savePending();
    updateSyncIndicator();
    if (state.syncUrl && state.sessionToken) {
        scheduleFlush();
    }
}

export function queueBatch(ops) {
    let changed = false;
    for (const op of ops) {
        if (addOpToPending(op)) changed = true;
    }
    if (!changed) return;
    savePending();
    updateSyncIndicator();
    if (state.syncUrl && state.sessionToken) {
        scheduleFlush();
    }
}

export function queueUpsert(type, record) {
    enqueue({ op: 'upsert', type, data: record });
}

export function queueDelete(type, id) {
    enqueue({ op: 'delete', type, id });
}

function scheduleFlush() {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
        flushPending().catch(err => {
            console.warn('Auto-sync failed, will retry later:', err);
            updateSyncIndicator();
        });
    }, 400);
}

export function flushPending(urlOverride = null) {
    clearTimeout(flushTimer);
    const activeUrl = urlOverride !== null ? urlOverride : state.syncUrl;
    if (!activeUrl || !state.sessionToken || state.pending.length === 0) return Promise.resolve(0);
    if (flushing) return flushing;

    flushing = (async () => {
        let sent = 0;
        let hadRejected = false;
        try {
            const myLogin = state.currentUser?.login || '';
            // Відкидаємо чужі невідправлені операції іншого користувача, якщо такі лишились
            const foreignOps = state.pending.filter(p => p.owner && myLogin && p.owner !== myLogin);
            if (foreignOps.length > 0) {
                state.pending = state.pending.filter(p => !foreignOps.includes(p));
                savePending();
                needsAuthoritativePull = true;
            }
            while (state.pending.length > 0 && state.sessionToken) {
                const batch = state.pending.slice(0, 200);
                const cleanOps = batch.map(({ owner, ...rest }) => rest);
                const res = await callApi({ action: 'push', ops: cleanOps }, urlOverride);
                state.pending = state.pending.filter(p => !batch.includes(p));
                savePending();
                sent += Number(res.applied) || 0;
                if (res.rejected > 0) {
                    hadRejected = true;
                    needsAuthoritativePull = true;
                    showToast(`Частину операцій (${res.rejected}) відхилено сервером через обмеження прав`, 'error');
                }
            }
            lastSyncAt = new Date();
        } finally {
            flushing = null;
            updateSyncIndicator();
        }
        if (hadRejected && !syncing) {
            pullFromSheet(urlOverride, true).then(pulled => {
                if (pulled.cases > 0 || pulled.events > 0 || pulled.metaChanged) rerender();
            }).catch(err => console.warn('Authoritative pull after reject failed:', err));
        }
        return sent;
    })();
    return flushing;
}

// ----------------------------------------------------------------------- pull

function hasPending(type, id) {
    return state.pending.some(p => p.type === type && recordId(p) === id);
}

function recordsEqual(a, b) {
    if (!a || !b) return false;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
        if (k === 'deleted') continue;
        if ((a[k] ?? '') !== (b[k] ?? '')) return false;
    }
    return true;
}

function mergeRecords(type, local, incoming, fullReplace = false) {
    const map = new Map(local.map(r => [r.id, r]));
    const incomingIds = new Set();
    let changed = 0;
    for (const r of incoming) {
        if (!r || !r.id) continue;
        incomingIds.add(r.id);
        if (hasPending(type, r.id)) continue;
        const cur = map.get(r.id);
        if (r.deleted) {
            if (cur) { map.delete(r.id); changed++; }
        } else if (fullReplace || !cur || !r.updatedAt || !cur.updatedAt || r.updatedAt >= cur.updatedAt) {
            const { deleted, ...clean } = r;
            if (!cur || !recordsEqual(clean, cur)) {
                map.set(r.id, clean);
                changed++;
            }
        }
    }
    if (fullReplace) {
        for (const [id] of map) {
            if (!isDemoId(id) && !hasPending(type, id) && !incomingIds.has(id)) {
                map.delete(id);
                changed++;
            }
        }
    }
    return { list: Array.from(map.values()), changed };
}

function applyServerDirectory(dir) {
    if (!dir) return false;
    const before = snapshotDirectory();
    if (!applyDirectory(dir)) return false;
    saveDirectory(dir);
    return snapshotDirectory() !== before;
}

async function pullFromSheet(urlOverride = null, forceAuthoritative = false) {
    const seqBefore = localMutationSeq;
    const data = await callApi({ action: 'pull' }, urlOverride);
    if (localMutationSeq !== seqBefore) {
        return { cases: 0, events: 0, metaChanged: false, stale: true };
    }

    let metaChanged = false;
    if (data.directory && applyServerDirectory(data.directory)) {
        metaChanged = true;
    }

    if (state.sessionToken && data.sessionValid === false) {
        clearSession();
        if (state.activeTab === 'admin' || state.activeTab === 'audits') state.activeTab = 'overview';
        metaChanged = true;
    } else if (data.me && state.sessionToken) {
        if (JSON.stringify(state.currentUser) !== JSON.stringify(data.me)) {
            saveSession(state.sessionToken, data.me);
            if (state.activeTab === 'admin' && data.me.role !== 'admin') state.activeTab = 'overview';
            metaChanged = true;
        }
        if (Array.isArray(data.audits)) {
            if (JSON.stringify(state.audits) !== JSON.stringify(data.audits)) {
                state.audits = data.audits;
                metaChanged = true;
            }
        }
    }

    // Сервер завжди віддає повний знімок Cases/Activities: усе, що не є demo_ і не лежить
    // у state.pending, має точно відповідати Google Таблиці (включно з ручним видаленням рядків у таблиці).
    const fullReplace = true;
    needsAuthoritativePull = false;
    const c = mergeRecords('case', state.cases, Array.isArray(data.cases) ? data.cases : [], fullReplace);
    const e = mergeRecords('event', state.activities, Array.isArray(data.events) ? data.events : [], fullReplace);
    if (c.changed > 0 || e.changed > 0) {
        state.cases = c.list;
        state.activities = e.list;
        saveToStorage();
    }
    return { cases: c.changed, events: e.changed, metaChanged, stale: false };
}

// ----------------------------------------------------------------- auth API

export async function apiLogin(login, password) {
    if (!state.syncUrl) throw new Error('Спочатку підключіть Google Sync (URL таблиці)');
    const data = await callApi({ action: 'login', login, password, session: '' });
    saveSession(data.session, data.user);
    updateSyncIndicator();
    if (state.pending.length > 0) {
        scheduleFlush();
    }
    return data.user;
}

export async function apiLogout() {
    if (state.syncUrl && state.sessionToken) {
        if (state.pending.length > 0) {
            try {
                await flushPending();
            } catch (err) {
                console.warn('Flush before logout failed:', err);
            }
        }
        try {
            await callApi({ action: 'logout' });
        } catch (err) {
            console.warn('Logout request failed:', err);
        }
    }
    if (state.pending.length > 0) {
        const dropped = state.pending.length;
        state.pending = [];
        savePending();
        needsAuthoritativePull = true;
        showToast(`Увага: ${dropped} невідправлених офлайн-змін не вдалося передати на сервер`, 'error');
    }
    clearSession();
    if (state.activeTab === 'admin' || state.activeTab === 'audits') state.activeTab = 'overview';
    updateSyncIndicator();
    rerender();
}

export async function apiChangePassword(oldPassword, newPassword) {
    const data = await callApi({ action: 'changePassword', oldPassword, newPassword });
    if (data.user) saveSession(state.sessionToken, data.user);
    return data.user;
}

// ----------------------------------------------------------------- admin API

export async function apiListUsers() {
    const data = await callApi({ action: 'listUsers' });
    state.adminUsers = Array.isArray(data.users) ? data.users : [];
    if (data.directory) applyServerDirectory(data.directory);
    return state.adminUsers;
}

export async function apiSaveUser(payload) {
    const data = await callApi({ action: 'saveUser', ...payload });
    state.adminUsers = Array.isArray(data.users) ? data.users : [];
    if (data.directory) applyServerDirectory(data.directory);
    if (data.me && state.sessionToken) saveSession(state.sessionToken, data.me);
    return state.adminUsers;
}

export async function apiDeleteUser(login) {
    const data = await callApi({ action: 'deleteUser', login });
    state.adminUsers = Array.isArray(data.users) ? data.users : [];
    if (data.directory) applyServerDirectory(data.directory);
    return state.adminUsers;
}

export async function apiResetPassword(login) {
    const data = await callApi({ action: 'resetPassword', login });
    state.adminUsers = Array.isArray(data.users) ? data.users : [];
    return state.adminUsers;
}

export async function apiUnlockUser(login) {
    const data = await callApi({ action: 'unlockUser', login });
    state.adminUsers = Array.isArray(data.users) ? data.users : [];
    return state.adminUsers;
}

export async function apiSaveUnits(units) {
    const data = await callApi({ action: 'saveUnits', units });
    if (data.directory) applyServerDirectory(data.directory);
    return data;
}

// ----------------------------------------------------------------- cross-audit API

export async function apiListAudits() {
    const data = await callApi({ action: 'listAudits' });
    state.audits = Array.isArray(data.audits) ? data.audits : [];
    return state.audits;
}

export async function apiSubmitAudit(payload) {
    const data = await callApi({ action: 'submitAudit', ...payload });
    if (Array.isArray(data.audits)) state.audits = data.audits;
    return data.audit;
}

export async function apiCommentAudit(id, curatorReply) {
    const data = await callApi({ action: 'commentAudit', id, curatorReply });
    if (Array.isArray(data.audits)) state.audits = data.audits;
    return data.audit;
}

export async function apiReviewAudit(id, decision, adminComment = '') {
    const data = await callApi({ action: 'reviewAudit', id, decision, adminComment });
    if (Array.isArray(data.audits)) state.audits = data.audits;
    if (Array.isArray(data.cases)) {
        const c = mergeRecords('case', state.cases, data.cases);
        state.cases = c.list;
    }
    if (Array.isArray(data.events)) {
        const e = mergeRecords('event', state.activities, data.events);
        state.activities = e.list;
    }
    saveToStorage();
    return data.audit;
}

// ----------------------------------------------------------------- public sync API

function getModalUrlCandidate() {
    const modal = document.getElementById('modal-sync');
    if (!modal || modal.classList.contains('hidden')) return null;
    const urlEl = document.getElementById('sync-url-input');
    const urlVal = urlEl?.value?.trim();
    if (urlVal && urlVal !== state.syncUrl) return urlVal;
    return null;
}

function isUserEditingMainContent() {
    const active = document.activeElement;
    const main = document.getElementById('main-content');
    if (!active || !main || !main.contains(active)) return false;
    const tag = active.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export async function syncNow(silent = false) {
    const urlCandidate = !silent ? getModalUrlCandidate() : null;
    const activeUrl = urlCandidate || state.syncUrl;
    if (!activeUrl) {
        if (!silent) showToast('Спочатку вкажіть URL Google Sync', 'error');
        return;
    }
    if (syncing) {
        if (!silent) showToast('Синхронізація вже триває...', 'info');
        return syncing;
    }

    if (!silent) showToast('Відбувається синхронізація...', 'info');
    syncing = (async () => {
        setStatus('Синхронізація...');
        try {
            if (urlCandidate) {
                await callApi({ action: 'ping', session: '' }, urlCandidate);
                clearSession();
                saveSyncConfig(urlCandidate);
            }
            let sent = 0;
            let pulled = { cases: 0, events: 0, metaChanged: false, stale: false };
            for (let attempt = 0; attempt < 2; attempt++) {
                sent += await flushPending(urlCandidate);
                pulled = await pullFromSheet(urlCandidate);
                if (!pulled.stale) break;
            }
            if (!pulled.stale) {
                lastSyncAt = new Date();
            }
            if (pulled.cases > 0 || pulled.events > 0 || pulled.metaChanged) {
                if (!silent || !isUserEditingMainContent()) {
                    rerender();
                }
            }
            if (pulled.stale) {
                setStatus('Синхронізацію відкладено через одночасні локальні зміни — повторіть за секунду.');
                if (!silent) showToast('Виконувалися локальні зміни — натисніть «Синхронізувати» ще раз', 'info');
            } else {
                setStatus(`Готово. Відправлено змін: ${sent}. Оновлено з таблиці: оцінок ${pulled.cases}, заходів ${pulled.events}.`);
                if (!silent) showToast('Синхронізовано з Google Таблицею', 'success');
            }
        } catch (err) {
            console.error(err);
            setStatus('Помилка синхронізації: ' + err.message + '. Зміни збережені локально й будуть відправлені пізніше.');
            if (!silent) showToast('Помилка синхронізації', 'error');
        } finally {
            syncing = null;
            updateSyncIndicator();
        }
    })();
    updateSyncIndicator();
    return syncing;
}

export async function saveSyncSettings() {
    const url = document.getElementById('sync-url-input').value.trim();

    if (!url) {
        saveSyncConfig('');
        clearSession();
        updateSyncIndicator();
        rerender();
        setStatus('URL очищено. Дашборд працює в локальному режимі.');
        showToast('Google Sync вимкнено', 'info');
        return;
    }
    if (!/^https:\/\//i.test(url)) {
        setStatus('URL має починатися з https:// (веб-додаток Google Apps Script).');
        showToast('Некоректний URL (потрібен https://)', 'error');
        return;
    }
    setStatus('Перевірка підключення...');
    try {
        await callApi({ action: 'ping', session: '' }, url);
        if (url !== state.syncUrl) clearSession();
        saveSyncConfig(url);
        updateSyncIndicator();
        rerender();
        showToast('Підключення до Google Таблиці працює', 'success');
        await syncNow(true);
    } catch (err) {
        updateSyncIndicator();
        setStatus('Не вдалося підключитись: ' + err.message + '. Налаштування не змінено.');
        showToast('Помилка підключення', 'error');
    }
}

// ------------------------------------------------------------ JSON backup

export function exportJSON() {
    const payload = {
        exportedAt: new Date().toISOString(),
        platform: 'GIDEON',
        organization: 'УГІ ГУНП в Черкаській області',
        cases: state.cases,
        activities: state.activities
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ugi_cherkasy_backup_${state.selectedMonth}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Резервну копію JSON експортовано', 'success');
}

export function importJSON(event, onUpdated) {
    if (!canDelete()) {
        showToast('Імпорт резервної копії доступний лише адміністратору', 'error');
        event.target.value = '';
        return;
    }
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (!Array.isArray(data.cases) || !Array.isArray(data.activities)) {
                throw new Error('Невірний формат файлу');
            }
            const now = new Date().toISOString();
            const importedMonths = new Set();
            const ops = [];
            let importedCases = 0;
            let importedActivities = 0;

            const caseMap = new Map(state.cases.map(c => [String(c.id), c]));
            data.cases.forEach(c => {
                if (c && c.id && c.unitId && c.date) {
                    const id = String(c.id);
                    const dateStr = String(c.date);
                    const rawMonth = /^\d{4}-\d{2}$/.test(c.month) ? c.month : dateStr.slice(0, 7);
                    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : state.selectedMonth;
                    const normalized = {
                        ...c,
                        id,
                        date: dateStr,
                        month,
                        isRepeat: c.isRepeat === true || String(c.isRepeat).trim().toLowerCase() === 'true',
                        points: Number(c.points) || 0,
                        updatedAt: c.updatedAt || c.createdAt || now
                    };
                    importedMonths.add(month);
                    caseMap.set(id, normalized);
                    ops.push({ op: 'upsert', type: 'case', data: normalized });
                    importedCases++;
                }
            });
            state.cases = Array.from(caseMap.values());

            const actMap = new Map(state.activities.map(a => [String(a.id), a]));
            data.activities.forEach(a => {
                if (a && a.id && a.unitId && a.date) {
                    const id = String(a.id);
                    const dateStr = String(a.date);
                    const rawMonth = /^\d{4}-\d{2}$/.test(a.month) ? a.month : dateStr.slice(0, 7);
                    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : state.selectedMonth;
                    const normalized = {
                        ...a,
                        id,
                        date: dateStr,
                        month,
                        count: Math.max(1, Number(a.count) || 1),
                        updatedAt: a.updatedAt || a.createdAt || now
                    };
                    importedMonths.add(month);
                    actMap.set(id, normalized);
                    ops.push({ op: 'upsert', type: 'event', data: normalized });
                    importedActivities++;
                }
            });
            state.activities = Array.from(actMap.values());
            queueBatch(ops);

            const hasInCurrentMonth = state.cases.some(c => c.month === state.selectedMonth) ||
                state.activities.some(a => a.month === state.selectedMonth);
            if (!hasInCurrentMonth && importedMonths.size > 0) {
                state.selectedMonth = [...importedMonths].sort().at(-1);
            }

            saveToStorage();
            if (onUpdated) onUpdated();
            showToast(`Імпортовано: ${importedCases} оцінок та ${importedActivities} заходів`, 'success');
        } catch (err) {
            console.error(err);
            showToast('Помилка імпорту: перевірте формат JSON-файлу', 'error');
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}
