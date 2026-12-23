
(function initializeUserSession() {
    const PILOT_QUERY_KEY = 'pilotAutoLogin';

    function tryParse(value) {
        if (!value) return null;

        try {
            return JSON.parse(value);
        } catch (error) {
            return null;
        }
    }

    function isRegularUser(session) {
        return String(session?.role || '').trim() === 'User';
    }

    function isLocalPilotHost() {
        const hostname = String(window.location.hostname || '').trim().toLowerCase();

        return (
            hostname === '127.0.0.1' ||
            hostname === 'localhost' ||
            hostname === '::1'
        );
    }

    function isPilotAutoLoginRequested() {
        try {
            const params = new URLSearchParams(window.location.search);
            return params.get(PILOT_QUERY_KEY) === '1';
        } catch (error) {
            return false;
        }
    }

    function createLocalPilotUser() {
        return {
            userId: 'USER-001',
            id: 'USER-001',
            username: 'user',
            role: 'User',
            name: 'Staff',
            title: 'Staff',
            pilotSession: true
        };
    }

    function persistRegularUserSession(user) {
        if (!user) return;

        sessionStorage.setItem('itsm_current_user', JSON.stringify(user));
        localStorage.setItem('itsm_regular_user', JSON.stringify(user));
    }

    const tabSession = tryParse(sessionStorage.getItem('itsm_current_user'));
    const regularSession = tryParse(localStorage.getItem('itsm_regular_user'));
    const legacySession = tryParse(localStorage.getItem('itsm_user'));

    let user = null;

    if (isRegularUser(tabSession)) {
        user = tabSession;
    } else if (isRegularUser(regularSession)) {
        user = regularSession;
        sessionStorage.setItem('itsm_current_user', JSON.stringify(user));
    } else if (isRegularUser(legacySession)) {
        user = legacySession;
        sessionStorage.setItem('itsm_current_user', JSON.stringify(user));
        localStorage.setItem('itsm_regular_user', JSON.stringify(user));
    }

    if (
        !user &&
        isLocalPilotHost() &&
        isPilotAutoLoginRequested()
    ) {
        user = createLocalPilotUser();
        persistRegularUserSession(user);

        console.info(
            'ITSM local pilot auto-login activated for regular user.',
            user.username
        );
    }

    if (!user) {
        console.warn('No valid user session found. Redirecting to login.');

        let loginTarget = 'index.html';

        try {
            const params = new URLSearchParams(window.location.search);
            const startupMaintenance = params.get('startupMaintenance');

            if (startupMaintenance === '1') {
                loginTarget += '?startupMaintenance=1';
            }
        } catch (error) {
            // Keep normal login target.
        }

        window.location.replace(loginTarget);
        return;
    }

    window.currentUser = user;
})();

/**
 * Return the Manila date in YYYY-MM-DD format for input[type="date"].
 */
function getManilaDateInputValue(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const value = type => parts.find(part => part.type === type).value;
    return `${value('year')}-${value('month')}-${value('day')}`;
}

/**
 * Populate lightweight user/session UI only.
 * No application dataset is fetched here.
 */
function initializeUserInterface() {
    const user = window.currentUser;

    if (!user) {
        return;
    }

    console.log('User logged in:', user);

    const displayName = document.getElementById('user-display-name');
    const displayRole = document.getElementById('user-display-role');
    const avatar = document.getElementById('user-avatar');

    if (displayName) {
        displayName.textContent = user.name || user.username || 'User';
    }

    if (displayRole) {
        displayRole.textContent = 'Staff';
    }

    if (avatar) {
        const avatarSource = String(user.name || user.username || 'U').trim();
        avatar.textContent = avatarSource.charAt(0).toUpperCase();
    }

    const reqDate = document.getElementById('req-date');
    if (reqDate && !reqDate.value) {
        reqDate.value = getManilaDateInputValue();
    }

    const reqIdElement = document.getElementById('req-id');
    const reqFromElement = document.getElementById('req-from');

    if (reqIdElement && !reqIdElement.value) {
        reqIdElement.value = user.username || user.id || '';
    }

    if (reqFromElement && !reqFromElement.value) {
        reqFromElement.value = user.name || '';
    }
}

/**
 * Load the requested initial view after the UI is ready.
 */
function initializeUserRoute() {
    if (window.__itsmUserInitialRouteLoaded) {
        return;
    }

    if (
        typeof router === 'undefined' ||
        typeof router.load !== 'function'
    ) {
        console.warn('User route was not initialized because router is unavailable.');
        return;
    }

    window.__itsmUserInitialRouteLoaded = true;
    if (router.navigation) return;

    void router.restoreRoute();
}

/**
 * Initialize authenticated user page.
 */
function initializeAuthenticatedUserPage() {
    if (!window.currentUser || window.__itsmUserPageInitialized) {
        return;
    }

    window.__itsmUserPageInitialized = true;

    initializeUserInterface();

    if ('requestAnimationFrame' in window) {
        window.requestAnimationFrame(() => {
            initializeUserRoute();
        });
    } else {
        window.setTimeout(initializeUserRoute, 0);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        initializeAuthenticatedUserPage,
        { once: true }
    );
} else {
    initializeAuthenticatedUserPage();
}

async function logUserLogoutAudit(user) {
    if (!user) return false;

    const payload = {
        event_code: 'auth.logout',
        module: 'Authentication',
        record_id: String(user.userId || user.id || user.username || ''),
        field_path: 'session.logout',
        old_value: 'Authenticated',
        new_value: 'Logged Out',
        details: `User ${String(user.name || user.username || 'User')} logged out of TESDA-Albay ITSM.`,
        user_id: String(user.userId || user.id || ''),
        user: String(user.name || user.username || ''),
        name: String(user.name || user.username || ''),
        role: String(user.role || 'User'),
        source: 'User',
        device: navigator?.userAgent || '',
        metadata: {
            username: String(user.username || ''),
            role: String(user.role || 'User'),
            pilot_session: Boolean(user.pilotSession)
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
        console.warn('[Audit Trail] User logout audit failed:', error);
    }

    return false;
}

/**
 * End only the regular-user session.
 * This preserves a separate IT Focal/Admin session that may be open
 * in another browser tab.
 */
window.logout = async function logoutUser() {
    const user = window.currentUser;

    await logUserLogoutAudit(user);
    if (typeof api !== 'undefined') await api.endRepairSession();

    sessionStorage.removeItem('itsm_current_user');
    localStorage.removeItem('itsm_regular_user');

    const sharedUser = localStorage.getItem('itsm_user');

    if (sharedUser) {
        try {
            const parsedUser = JSON.parse(sharedUser);

            if (String(parsedUser?.role || '').trim() === 'User') {
                localStorage.removeItem('itsm_user');
            }
        } catch (error) {
            localStorage.removeItem('itsm_user');
        }
    }

    window.currentUser = null;
    window.location.replace('index.html');
};

window.__ITSM_USER_AUTH_VERSION__ = 'user-session-role-check';
