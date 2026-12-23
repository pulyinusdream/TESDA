
/**
 * Filter assets by category
 * @param {string} category - Category to filter
 */
function filterAssets(category) {
    const allAssets = router.currentData;

    if (!allAssets) {
        console.warn("No asset data available");
        return;
    }

    if (category === 'All') {
        views.assets(allAssets);
    } else {
        const filtered = allAssets.filter(a => a.category === category);
        views.assets(filtered);
    }
}

/**
 * Start realtime synchronization only after the core application objects
 * are available. This avoids race conditions caused by script load order.
 */
function initializeRealtimeSync() {
    const MAX_ATTEMPTS = 20;
    const RETRY_DELAY_MS = 250;
    let attempts = 0;

    const tryStart = () => {
        attempts += 1;

        const realtimeReady =
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.start === 'function';

        const apiReady =
            typeof api !== 'undefined' &&
            typeof api.getRealtimeState === 'function';

        const routerReady =
            typeof router !== 'undefined' &&
            typeof router.refreshRealtimeDomains === 'function';

        if (realtimeReady && apiReady && routerReady) {
            window.itsmRealtime.start()
                .then(() => {
                    console.log('ITSM realtime synchronization started.');
                })
                .catch((error) => {
                    console.warn(
                        'Realtime synchronization could not start immediately. It will retry when the page regains focus or connection.',
                        error
                    );
                });

            return;
        }

        if (attempts < MAX_ATTEMPTS) {
            window.setTimeout(tryStart, RETRY_DELAY_MS);
            return;
        }

        console.warn(
            'Realtime synchronization was not started because one or more required modules were unavailable.'
        );
    };

    tryStart();
}

/* ================================================================
 * PILOT MAINTENANCE SCHEDULER
 * ================================================================ */

const ITSM_MAINTENANCE_PILOT = Object.freeze({
    baselineKey: 'itsm_maintenance_pilot_baseline',
    completionKey: 'itsm_maintenance_pilot_completion',
    activeTaskKey: 'itsm_maintenance_pilot_active_task',
    startupQueryKey: 'startupMaintenance',
    formMap: Object.freeze({
        daily: 'itdaily',
        weekly: 'weekly',
        monthly: 'itmonthly',
        annual: 'itannual'
    }),
    labelMap: Object.freeze({
        daily: 'IT Daily Monitoring',
        weekly: 'Weekly IT Monitoring',
        monthly: 'IT Monthly Checklist',
        annual: 'IT Annual Monitoring'
    }),
    priorityMap: Object.freeze({
        annual: 1,
        monthly: 2,
        weekly: 3,
        daily: 4
    })
});

function maintenancePilotLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function maintenancePilotParseDateKey(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) {
        return null;
    }

    const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        12,
        0,
        0,
        0
    );

    return Number.isNaN(date.getTime()) ? null : date;
}

function maintenancePilotStartOfDay(date = new Date()) {
    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        12,
        0,
        0,
        0
    );
}

function maintenancePilotIsWorkingDay(date) {
    const day = date.getDay();
    return day >= 1 && day <= 5;
}

function maintenancePilotLastWorkingDayOfMonth(year, monthIndex) {
    const date = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0);

    while (!maintenancePilotIsWorkingDay(date)) {
        date.setDate(date.getDate() - 1);
    }

    return date;
}

function maintenancePilotLastWorkingDayOfYear(year) {
    const date = new Date(year, 11, 31, 12, 0, 0, 0);

    while (!maintenancePilotIsWorkingDay(date)) {
        date.setDate(date.getDate() - 1);
    }

    return date;
}

function maintenancePilotGetBaselineDate() {
    let value = null;

    try {
        value = localStorage.getItem(ITSM_MAINTENANCE_PILOT.baselineKey);
    } catch (error) {
        console.warn('Maintenance pilot baseline could not be read.', error);
    }

    let parsed = maintenancePilotParseDateKey(value);

    if (!parsed) {
        parsed = maintenancePilotStartOfDay(new Date());

        try {
            localStorage.setItem(
                ITSM_MAINTENANCE_PILOT.baselineKey,
                maintenancePilotLocalDateKey(parsed)
            );
        } catch (error) {
            console.warn('Maintenance pilot baseline could not be saved.', error);
        }
    }

    return parsed;
}

function maintenancePilotGetCompletions() {
    try {
        const parsed = JSON.parse(
            localStorage.getItem(ITSM_MAINTENANCE_PILOT.completionKey) || '{}'
        );

        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
        console.warn('Maintenance pilot completion state could not be read.', error);
        return {};
    }
}

function maintenancePilotSaveCompletions(completions) {
    try {
        localStorage.setItem(
            ITSM_MAINTENANCE_PILOT.completionKey,
            JSON.stringify(completions || {})
        );
    } catch (error) {
        console.warn('Maintenance pilot completion state could not be saved.', error);
    }
}

function maintenancePilotTaskId(type, scheduledDate) {
    return `${type}:${maintenancePilotLocalDateKey(scheduledDate)}`;
}

function maintenancePilotCreateTask(type, scheduledDate, today) {
    const scheduledKey = maintenancePilotLocalDateKey(scheduledDate);

    return {
        id: maintenancePilotTaskId(type, scheduledDate),
        type,
        form: ITSM_MAINTENANCE_PILOT.formMap[type],
        label: ITSM_MAINTENANCE_PILOT.labelMap[type],
        scheduledDate: scheduledKey,
        period: scheduledKey,
        overdue: scheduledDate.getTime() < today.getTime()
    };
}

function maintenancePilotBuildDueTasks(today = new Date()) {
    const currentDay = maintenancePilotStartOfDay(today);
    const baseline = maintenancePilotGetBaselineDate();
    const completions = maintenancePilotGetCompletions();
    const tasks = [];
    const seen = new Set();

    function addTask(type, date) {
        const normalized = maintenancePilotStartOfDay(date);

        if (
            normalized.getTime() < baseline.getTime() ||
            normalized.getTime() > currentDay.getTime()
        ) {
            return;
        }

        const task = maintenancePilotCreateTask(type, normalized, currentDay);

        if (seen.has(task.id) || completions[task.id]) {
            return;
        }

        seen.add(task.id);
        tasks.push(task);
    }

    /*
     * Daily and Weekly obligations.
     * We enumerate only from the pilot baseline forward, so installing the
     * scheduler does not suddenly create historical backlog from before pilot use.
     */
    const cursor = new Date(baseline);

    while (cursor.getTime() <= currentDay.getTime()) {
        if (maintenancePilotIsWorkingDay(cursor)) {
            addTask('daily', cursor);

            if (cursor.getDay() === 4) {
                addTask('weekly', cursor);
            }
        }

        cursor.setDate(cursor.getDate() + 1);
    }

    /*
     * Monthly obligations: last Monday-Friday of each month.
     */
    let monthlyCursor = new Date(
        baseline.getFullYear(),
        baseline.getMonth(),
        1,
        12,
        0,
        0,
        0
    );

    while (monthlyCursor.getTime() <= currentDay.getTime()) {
        const dueDate = maintenancePilotLastWorkingDayOfMonth(
            monthlyCursor.getFullYear(),
            monthlyCursor.getMonth()
        );

        addTask('monthly', dueDate);
        monthlyCursor.setMonth(monthlyCursor.getMonth() + 1);
    }

    /*
     * Annual obligation: last Monday-Friday of each year.
     */
    for (
        let year = baseline.getFullYear();
        year <= currentDay.getFullYear();
        year += 1
    ) {
        addTask('annual', maintenancePilotLastWorkingDayOfYear(year));
    }

    tasks.sort((a, b) => {
        const dateDifference =
            maintenancePilotParseDateKey(a.scheduledDate).getTime() -
            maintenancePilotParseDateKey(b.scheduledDate).getTime();

        if (dateDifference !== 0) {
            return dateDifference;
        }

        return (
            ITSM_MAINTENANCE_PILOT.priorityMap[a.type] -
            ITSM_MAINTENANCE_PILOT.priorityMap[b.type]
        );
    });

    return tasks;
}

function maintenancePilotGetNextDueTask() {
    const tasks = maintenancePilotBuildDueTasks(new Date());
    return tasks.length ? tasks[0] : null;
}

function maintenancePilotSaveActiveTask(task) {
    try {
        if (task) {
            sessionStorage.setItem(
                ITSM_MAINTENANCE_PILOT.activeTaskKey,
                JSON.stringify(task)
            );
        } else {
            sessionStorage.removeItem(ITSM_MAINTENANCE_PILOT.activeTaskKey);
        }
    } catch (error) {
        console.warn('Maintenance pilot active task could not be saved.', error);
    }
}

function maintenancePilotGetActiveTask() {
    try {
        const parsed = JSON.parse(
            sessionStorage.getItem(ITSM_MAINTENANCE_PILOT.activeTaskKey) || 'null'
        );

        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (error) {
        return null;
    }
}

function maintenancePilotMarkComplete(task) {
    if (!task?.id) {
        return;
    }

    const completions = maintenancePilotGetCompletions();

    completions[task.id] = {
        taskId: task.id,
        type: task.type,
        form: task.form,
        label: task.label,
        scheduledDate: task.scheduledDate,
        completedAt: new Date().toISOString(),
        completedBy:
            window.currentUser?.name ||
            window.currentUser?.username ||
            'User'
    };

    maintenancePilotSaveCompletions(completions);
    maintenancePilotSaveActiveTask(null);
}

async function maintenancePilotSelectTaskForm(task) {
    if (!task?.form) {
        return false;
    }

    const MAX_ATTEMPTS = 50;
    const RETRY_DELAY_MS = 100;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const selector =
            document.getElementById('user-maintenance-selector') ||
            document.getElementById('form-selector');

        const canLoad =
            typeof views !== 'undefined' &&
            typeof views.loadMaintenanceForm === 'function';

        if (selector && canLoad) {
            const optionExists = Array.from(selector.options).some(
                (option) => option.value === task.form
            );

            if (!optionExists) {
                console.warn(
                    `Scheduled maintenance form "${task.form}" is not available in the selector.`
                );
                return false;
            }

            selector.value = task.form;
            views.loadMaintenanceForm(task.form);

            maintenancePilotSaveActiveTask(task);
            maintenancePilotRenderStatus(task);

            return true;
        }

        await new Promise((resolve) =>
            window.setTimeout(resolve, RETRY_DELAY_MS)
        );
    }

    console.warn('Scheduled maintenance form could not be selected.');
    return false;
}

function maintenancePilotRenderStatus(task) {
    const status = document.getElementById('itsm-maintenance-fullscreen-status');
    const completeButton = document.getElementById(
        'itsm-maintenance-fullscreen-complete'
    );
    const toolbar = document.getElementById(
        'itsm-maintenance-fullscreen-toolbar'
    );

    if (!status) {
        return;
    }

    /* Hide the floating scheduler bar when nothing is due. */
    if (!task) {
        status.innerHTML = '';

        if (completeButton) {
            completeButton.classList.add('hidden');
        }

        if (toolbar) {
            toolbar.style.setProperty('display', 'none', 'important');
        }

        return;
    }

    if (toolbar) {
        toolbar.style.removeProperty('display');
    }

    const stateLabel = task.overdue ? 'Overdue' : 'Due today';

    status.innerHTML = `
        <span class="itsm-maintenance-status-badge ${task.overdue ? 'is-overdue' : 'is-due'}">
            <i class="fa-solid ${task.overdue ? 'fa-triangle-exclamation' : 'fa-clock'}"></i>
            ${stateLabel}: ${task.label} · ${task.scheduledDate}
        </span>
    `;

    if (completeButton) {
        completeButton.classList.remove('hidden');
    }
}

async function maintenancePilotOpenNextTask() {
    const task = maintenancePilotGetNextDueTask();

    if (!task) {
        maintenancePilotSaveActiveTask(null);
        maintenancePilotRenderStatus(null);
        return null;
    }

    await maintenancePilotSelectTaskForm(task);
    return task;
}

/* ================================================================
 * FULL-SCREEN MAINTENANCE CONTROLLER
 * ================================================================ */

/**
 * Full-screen Maintenance Plan controller.
 *
 * Browser security does not allow a page to enter true OS/browser fullscreen
 * automatically without a user gesture. Instead, this uses a responsive
 * viewport-sized application overlay that behaves like a full-screen window.
 */
function initializeMaintenanceFullscreen() {
    /*
     * Automatic Maintenance full-screen mode has been removed.
     *
     * Maintenance may still open automatically when a scheduled task is due,
     * but it now remains inside the normal ITSM layout with the standard
     * header and sidebar visible.
     *
     * Clean up anything left by an older cached build.
     */
    document.getElementById('itsm-maintenance-fullscreen-toolbar')?.remove();
    document.getElementById('itsm-maintenance-fullscreen-style')?.remove();
    document.body.classList.remove('itsm-maintenance-fullscreen-open');

    /* Compatibility no-ops for older calls. */
    window.openMaintenanceFullscreen = () => false;
    window.closeMaintenanceFullscreen = () => false;
}

/* ================================================================
 * WINDOWS STARTUP ENTRY
 * ================================================================ */

function userStartupMaintenanceForm(now = new Date()) {
    const today = maintenancePilotParseDateKey(getManilaDateInputValue(now));
    const forms = ITSM_MAINTENANCE_PILOT.formMap;
    const weekday = today.getDay();
    // IT Daily accepts checks Monday through Thursday. Look ahead to the
    // next eligible day so month/year endings on Friday–Sunday move to Thursday.
    if (weekday < 1 || weekday > 4) return forms.daily;
    const nextDay = new Date(today);
    nextDay.setDate(today.getDate() + (weekday === 4 ? 4 : 1));
    if (nextDay.getFullYear() !== today.getFullYear()) return forms.annual;
    if (nextDay.getMonth() !== today.getMonth()) return forms.monthly;
    return weekday === 4 ? forms.weekly : forms.daily;
}

function initializeStartupMaintenance() {
    const STARTUP_QUERY_KEY = 'startupMaintenance';
    const STARTUP_PENDING_KEY = 'itsm_startup_maintenance_pending';
    const MAX_ATTEMPTS = 120;
    const RETRY_DELAY_MS = 500;

    let attempts = 0;
    let opening = false;
    let startupNavigation = null;

    function isStartupMaintenanceRequested() {
        try {
            const params = new URLSearchParams(window.location.search);
            return params.get(STARTUP_QUERY_KEY) === '1';
        } catch (error) {
            return false;
        }
    }

    function setPendingStartup() {
        try {
            sessionStorage.setItem(STARTUP_PENDING_KEY, '1');
        } catch (error) {
            console.warn('Unable to save startup maintenance request.', error);
        }
    }

    function hasPendingStartup() {
        try {
            return sessionStorage.getItem(STARTUP_PENDING_KEY) === '1';
        } catch (error) {
            return false;
        }
    }

    function clearPendingStartup() {
        try {
            sessionStorage.removeItem(STARTUP_PENDING_KEY);
        } catch (error) {
            console.warn('Unable to clear startup maintenance request.', error);
        }
    }

    const navigationType = window.performance?.getEntriesByType?.('navigation')?.[0]?.type;
    if (navigationType === 'reload' || navigationType === 'back_forward') {
        clearPendingStartup();
        return;
    }

    if (isStartupMaintenanceRequested()) {
        setPendingStartup();
    }

    const tryOpenMaintenance = async () => {
        if (opening || !hasPendingStartup()) {
            return;
        }

        attempts += 1;

        const routerReady =
            typeof router !== 'undefined' &&
            typeof router.load === 'function';

        const userReady =
            typeof window !== 'undefined' &&
            window.currentUser &&
            (
                window.currentUser.userId ||
                window.currentUser.id ||
                window.currentUser.username ||
                window.currentUser.name ||
                window.currentUser.role
            );

        if (routerReady && userReady) {
            if (router.navigation && router.navigation !== startupNavigation) {
                clearPendingStartup();
                return;
            }
            opening = true;

            try {
                if (window.currentUser.role === 'User') {
                    const requestLogin = () => window.location.replace('index.html?startupMaintenance=1');
                    if (!api.hasAuthenticatedSession(window.currentUser)) {
                        clearPendingStartup();
                        requestLogin();
                        return;
                    }
                    window.addEventListener('itsm:session-required', requestLogin, { once: true });

                    // The User view loads the saved form itself on its first render.
                    router.savePageState('user_maintenance_form', userStartupMaintenanceForm());
                    const loading = router.load('maintenance');
                    startupNavigation = router.navigation;
                    await loading;
                    clearPendingStartup();
                    return;
                }
                const dueTask = maintenancePilotGetNextDueTask();
                const loading = router.load(dueTask ? 'maintenance' : 'dashboard');
                startupNavigation = router.navigation;
                const isCurrent = await loading;
                if (dueTask) {
                    if (isCurrent) await maintenancePilotSelectTaskForm(dueTask);
                } else {
                    maintenancePilotSaveActiveTask(null);
                    console.log(
                        'ITSM startup check complete. No maintenance is currently due.'
                    );
                }

                clearPendingStartup();
            } catch (error) {
                opening = false;

                console.warn(
                    'Startup maintenance route could not open yet. Retrying.',
                    error
                );

                if (attempts < MAX_ATTEMPTS) {
                    window.setTimeout(tryOpenMaintenance, RETRY_DELAY_MS);
                }
            }

            return;
        }

        if (attempts < MAX_ATTEMPTS) {
            window.setTimeout(tryOpenMaintenance, RETRY_DELAY_MS);
            return;
        }

        console.warn(
            'Startup maintenance could not open because the authenticated user or router was not ready.'
        );
    };

    tryOpenMaintenance();
}

/**
 * Initialize application on page load
 */
document.addEventListener('DOMContentLoaded', function() {
    console.log(`${CONFIG.APP_NAME} v${CONFIG.VERSION} - Initialized`);

    const loginUser = document.getElementById('login-user');
    const loginPass = document.getElementById('login-pass');

    if (loginUser && loginPass) {
        loginUser.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                auth.login();
            }
        });

        loginPass.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                auth.login();
            }
        });
    }

    initializeMaintenanceFullscreen();
    initializeRealtimeSync();
    initializeStartupMaintenance();
});

/**
 * Stop timers/channels cleanly when the browser unloads this page.
 */
window.addEventListener('beforeunload', function() {
    if (
        window.itsmRealtime &&
        typeof window.itsmRealtime.stop === 'function'
    ) {
        window.itsmRealtime.stop();
    }
});
