import { loadFromStorage } from './state.js';
import {
    exportJSON,
    importJSON,
    saveSyncSettings,
    setSyncRerender,
    syncNow,
    updateSyncIndicator
} from './sync.js';
import {
    applyClusterCurator,
    closeModal,
    closeUnitModal,
    loadDemoData,
    logoutUser,
    onEmptyBannerDemoClick,
    onMonthChange,
    onUnitSelectChange,
    openActivityModal,
    openAuditModal,
    openCaseModal,
    openEditActivityModal,
    openEditCaseModal,
    openLoginModal,
    openPasswordModal,
    openSyncModal,
    openUnitModal,
    openUserModal,
    populateMonthSelector,
    refreshAdminUsers,
    refreshAudits,
    renderCurrentView,
    requestClearMonth,
    requestDeleteActivity,
    requestDeleteCase,
    requestDeleteUser,
    requestLoadDemo,
    requestResetUserPassword,
    requestUnlockUser,
    saveUnitsAssignments,
    setActFilter,
    setAuditFilter,
    setCaseFilter,
    setCaseSearchQuery,
    setCuratorFilter,
    setNormFilterCurator,
    setSearchQuery,
    setViewMode,
    submitActivityForm,
    submitAuditReply,
    submitAuditReview,
    submitCaseForm,
    submitLoginForm,
    submitPasswordForm,
    submitUserForm,
    switchTab,
    switchUnitModalSubtab,
    toggleMobileSidebar,
    updateCasePointsPreview
} from './ui.js';

// Expose handlers for HTML inline event attributes
Object.assign(window, {
    onEmptyBannerDemoClick,
    requestLoadDemo,
    switchTab,
    toggleMobileSidebar,
    onMonthChange,
    setViewMode,
    setCuratorFilter,
    setSearchQuery,
    setNormFilterCurator,
    setActFilter,
    onUnitSelectChange,
    openCaseModal,
    openEditCaseModal,
    updateCasePointsPreview,
    submitCaseForm,
    openActivityModal,
    openEditActivityModal,
    submitActivityForm,
    openSyncModal,
    saveSyncSettings,
    syncNow: () => syncNow(false),
    exportJSON,
    importJSON: (event) => importJSON(event, renderCurrentView),
    openUnitModal,
    switchUnitModalSubtab,
    closeUnitModal,
    closeModal,
    requestDeleteCase,
    requestDeleteActivity,
    requestClearMonth,
    loadDemoData,
    // Auth & Admin
    openLoginModal,
    submitLoginForm,
    logoutUser,
    openPasswordModal,
    submitPasswordForm,
    refreshAdminUsers,
    openUserModal,
    submitUserForm,
    requestUnlockUser,
    requestResetUserPassword,
    requestDeleteUser,
    applyClusterCurator,
    saveUnitsAssignments,
    // Cases registry & Cross-Audit
    openAuditModal,
    refreshAudits,
    setAuditFilter,
    submitAuditReply,
    submitAuditReview,
    setCaseFilter,
    setCaseSearchQuery
});

// Boot application
window.addEventListener('DOMContentLoaded', () => {
    loadFromStorage();
    populateMonthSelector();
    updateSyncIndicator();
    renderCurrentView();
    setSyncRerender(renderCurrentView);
    // Auto-sync on start and when the browser comes back online / tab becomes visible
    syncNow(true);
});

let lastVisibilitySyncAt = 0;
window.addEventListener('online', () => syncNow(true));
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastVisibilitySyncAt >= 30000) {
            lastVisibilitySyncAt = now;
            syncNow(true);
        }
    }
});

// Close modals with Esc or by clicking on the dimmed backdrop
const MODAL_IDS = [
    'modal-confirm',
    'modal-login',
    'modal-password',
    'modal-user',
    'modal-case',
    'modal-activity',
    'modal-sync',
    'modal-unit'
];

function closeTopModal() {
    for (const id of MODAL_IDS) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
            if (id === 'modal-unit') closeUnitModal();
            else closeModal(id);
            return;
        }
    }
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeTopModal();
});

window.addEventListener('mousedown', (e) => {
    if (MODAL_IDS.includes(e.target?.id)) {
        if (e.target.id === 'modal-unit') closeUnitModal();
        else closeModal(e.target.id);
    }
});
