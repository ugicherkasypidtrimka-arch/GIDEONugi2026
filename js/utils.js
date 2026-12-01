export function formatNum(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '0';
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export function formatDateUA(isoDate) {
    if (!isoDate) return '—';
    const str = String(isoDate).trim();
    const datePart = str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : str;
    const parts = datePart.split('-');
    if (parts.length !== 3) return escapeHtml(str);
    return escapeHtml(`${parts[2]}.${parts[1]}.${parts[0]}`);
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function getLocalTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function getDefaultDateForMonth(monthStr) {
    const todayIso = getLocalTodayISO();
    if (todayIso.slice(0, 7) === monthStr) {
        return todayIso;
    }
    return `${monthStr}-15`;
}

export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const el = document.createElement('div');
    const styles = {
        success: 'bg-slate-900 text-white border-emerald-500',
        error:   'bg-red-600 text-white border-red-400',
        info:    'bg-slate-800 text-white border-amber-400'
    };
    el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg border-l-4 text-sm font-medium flex items-center gap-2.5 transition-all duration-300 ${styles[type] || styles.success}`;
    el.textContent = message;
    container.appendChild(el);

    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        setTimeout(() => el.remove(), 300);
    }, 3200);
}

