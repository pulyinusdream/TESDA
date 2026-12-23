
/**
 * Authentication Module - ADMIN/IT FOCAL VERSION
 * Keeps Admin/IT Focal session isolated from regular-user sessions.
 */
(function initializeAdminSession() {
    function tryParse(value) {
        if (!value) return null;

        try {
            return JSON.parse(value);
        } catch (error) {
            return null;
        }
    }

    function redirectToSignIn() {
        window.currentUser = null;
        window.location.replace('index.html');
    }

    window.addEventListener('itsm:session-required', (event) => {
        event.preventDefault();
        if (window.currentUser && !api.hasAuthenticatedSession()) {
            redirectToSignIn();
        }
    });

    const tabSession = tryParse(sessionStorage.getItem('itsm_current_user'));
    const adminSession = tryParse(localStorage.getItem('itsm_admin_user'));
    const legacySession = tryParse(localStorage.getItem('itsm_user'));
    const user = [tabSession, adminSession, legacySession].find((candidate) =>
        candidate?.role === 'IT Focal' && api.hasAuthenticatedSession(candidate)
    );

    if (!user) {
        redirectToSignIn();
        return;
    }

    if (user !== tabSession) {
        sessionStorage.setItem('itsm_current_user', JSON.stringify(user));
    }
    if (user === legacySession) {
        localStorage.setItem('itsm_admin_user', JSON.stringify(user));
    }
    window.currentUser = user;
})();

/**
 * Populate lightweight Admin identity UI.
 * This function does not fetch assets, repairs, maintenance, or dashboard data.
 */
function initializeAdminInterface() {
    const user = window.currentUser;

    if (!user) {
        return;
    }

    console.log('Admin authenticated:', user.name || user.username || 'IT Focal');

    const displayName = document.getElementById('user-display-name');
    const displayRole = document.getElementById('user-display-role');
    const avatar = document.getElementById('user-avatar');

    if (displayName) {
        displayName.textContent = user.name || user.username || 'Admin';
    }

    if (displayRole) {
        displayRole.textContent = user.role || 'IT Focal';
    }

    if (avatar) {
        const avatarSource = String(user.name || user.username || 'A').trim();
        avatar.textContent = avatarSource.charAt(0).toUpperCase();
    }
}

/**
 * Load only the requested initial Admin view after the shell has rendered.
 * The router remains responsible for progressive data loading.
 */
function initializeAdminRoute() {
    if (window.__itsmAdminInitialRouteLoaded) {
        return;
    }

    if (
        typeof router === 'undefined' ||
        typeof router.load !== 'function'
    ) {
        console.warn('Admin route was not initialized because router is unavailable.');
        return;
    }

    window.__itsmAdminInitialRouteLoaded = true;
    if (router.navigation) return;

    void router.restoreRoute();
}

/**
 * Initialize authenticated Admin page.
 */
function initializeAuthenticatedAdminPage() {
    if (!window.currentUser || window.__itsmAdminPageInitialized) {
        return;
    }

    window.__itsmAdminPageInitialized = true;

    initializeAdminInterface();

    if ('requestAnimationFrame' in window) {
        window.requestAnimationFrame(() => {
            initializeAdminRoute();
        });
    } else {
        window.setTimeout(initializeAdminRoute, 0);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        initializeAuthenticatedAdminPage,
        { once: true }
    );
} else {
    initializeAuthenticatedAdminPage();
}

async function logAdminLogoutAudit(user) {
    if (!user) return false;

    const payload = {
        event_code: 'auth.logout',
        module: 'Authentication',
        record_id: String(user.userId || user.id || user.username || ''),
        field_path: 'session.logout',
        old_value: 'Authenticated',
        new_value: 'Logged Out',
        details: `Admin/IT Focal ${String(user.name || user.username || 'Admin')} logged out of TESDA-Albay ITSM.`,
        user_id: String(user.userId || user.id || ''),
        user: String(user.name || user.username || ''),
        name: String(user.name || user.username || ''),
        role: String(user.role || 'IT Focal'),
        source: 'Admin',
        device: navigator?.userAgent || '',
        metadata: {
            username: String(user.username || ''),
            role: String(user.role || 'IT Focal')
        }
    };

    try {
        if (
            typeof api !== 'undefined' &&
            typeof api.post === 'function'
        ) {
            const result = await api.post('logApprovedClientAuditEvent', payload);
            return Boolean(result?.success);
        }

    } catch (error) {
        console.warn('[Audit Trail] Admin logout audit failed:', error);
    }

    return false;
}

/**
 * End only the Admin/IT Focal session.
 * This preserves a regular-user session that may be open in another tab.
 */
window.logout = async function logoutAdmin() {
    const user = window.currentUser;

    await logAdminLogoutAudit(user);
    window.currentUser = null;
    if (typeof api !== 'undefined') await api.endRepairSession();

    sessionStorage.removeItem('itsm_current_user');
    localStorage.removeItem('itsm_admin_user');

    const sharedUser = localStorage.getItem('itsm_user');

    if (sharedUser) {
        try {
            const parsedUser = JSON.parse(sharedUser);

            if (parsedUser?.role === 'IT Focal') {
                localStorage.removeItem('itsm_user');
            }
        } catch (error) {
            localStorage.removeItem('itsm_user');
        }
    }

    window.location.replace('index.html');
};

window.__ITSM_ADMIN_AUTH_VERSION__ = 'audit-logout-pass151';
