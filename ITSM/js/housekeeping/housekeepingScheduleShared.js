window.housekeepingScheduleShared = (() => {
    const recordMemoryCache = new Map();
    const FORM_TYPE = 'housekeeping_maintenance_schedule';
    const FORM_NAME = 'Housekeeping Maintenance Schedule';
    const FREQUENCIES = ['d', 'w', 'm', 'q', 's', 'a'];
    const FREQUENCY_LABELS = ['D', 'W', 'M', 'Q', 'S', 'A'];
    let currentDate = '';
    let currentLastUpdated = '';
    let currentSavedBy = '';
    let currentRecordFound = false;
    let currentMode = 'admin';
    let loadSequence = 0;
    let frequencyPeriodState = {};
    const MODULE_VERSION = 'housekeeping-nonit-year-effective-structure-pass140';
    const HOUSEKEEPING_PLAN_ID = 'housekeeping_pm';
    let housekeepingStructureSnapshots = new Map();
    let housekeepingStructureSignature = '';
    let housekeepingStructureReady = false;
    let housekeepingStructurePending = null;
    let housekeepingStructureLastChecked = 0;
    let housekeepingStructurePollingStarted = false;
    let housekeepingStructureDraft = null;
    let housekeepingStructureDraftPeriod = '';
    const DEFAULT_STATE = {
        header: {
            year: String(new Date().getFullYear()),
            preparedBy: 'LAURENCE R. ARIMADO',
            preparedDesignation: '',
            approvedBy: 'MARIA BELLBA B. ATIENZA',
            approvedDesignation: ''
        },
        rows: [
            {
                component: 'Floors',
                tasks: [
                    {
                        id: 'housekeeping_001',
                        text: '1. Sweeping, mopping, spots scrubbing of all floors.',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_002',
                        text: '2. Washing, Scrubbing of all floors',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Partition, Partition glass, desk and desk glass',
                tasks: [
                    {
                        id: 'housekeeping_003',
                        text: '1. Dusting and cleaning of all partition glass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_004',
                        text: '2. Wash/wipe desk and desk glasses',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_005',
                        text: '3. Washing of Interior glass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_006',
                        text: '4. Washing of Exterior glass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Door and walls',
                tasks: [
                    {
                        id: 'housekeeping_007',
                        text: '1. Spot clean by scrubbing, polishing or sweeping',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_008',
                        text: '2. Washing of Doors',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_009',
                        text: '3. Washing of External doors',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Ceiling and roofing',
                tasks: [
                    {
                        id: 'housekeeping_010',
                        text: '1. Spot clean by scrubbing, polishing or sweeping',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Comfort Rooms',
                tasks: [
                    {
                        id: 'housekeeping_011',
                        text: '1. Cleaning and sanitizing, using special sanitizing and disinfecting agents on wash basins, urinals and toilet bowls',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_012',
                        text: '2. Wet-mop or sweep toilets bowls and urinals',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Waste Paper basket and other containers',
                tasks: [
                    {
                        id: 'housekeeping_013',
                        text: 'Emptying, clean or wipe',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Surroundings and plants',
                tasks: [
                    {
                        id: 'housekeeping_014',
                        text: '1. Sweeping, and cleaning of grounds',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_015',
                        text: '2. Watering of Plants and grass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_016',
                        text: '3. Uprooting of all wild grasses and plants',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Windows grills and glass',
                tasks: [
                    {
                        id: 'housekeeping_017',
                        text: '1. Cleaning, wiping of window glass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    },
                    {
                        id: 'housekeeping_018',
                        text: '2. Washing, Scrubbing of all Grills and glass',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            },
            {
                component: 'Telephone Unit',
                tasks: [
                    {
                        id: 'housekeeping_019',
                        text: '1. Cleaning, wiping of base and wireless telephone',
                        checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                    }
                ]
            }
        ]
    };
    function getLocalISODate(date = new Date()) {
        const localDate = new Date(
            date.getTime() -
            (date.getTimezoneOffset() * 60000)
        );
        return localDate
            .toISOString()
            .slice(0, 10);
    }
    function getSelectedDate() {
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(currentDate || '').trim())) {
            return currentDate;
        }
        currentDate = getLocalISODate();
        return currentDate;
    }

    function saveSelectedDate(date) {
        const value = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
        currentDate = value;
    }

    function getSelectedYear() {
        return String(
            new Date(
                getSelectedDate() +
                'T00:00:00'
            ).getFullYear()
        );
    }
    function getRecordCache() {
        const records = {};
        recordMemoryCache.forEach((value, key) => {
            records[key] = value;
        });
        return records;
    }

    function getCachedRecord(date) {
        return recordMemoryCache.get(String(date || '').trim()) || null;
    }

    function setCachedRecord(date, state, lastUpdated = '', savedBy = '') {
        const period = String(date || '').trim();
        if (
            !period ||
            !state ||
            typeof state !== 'object' ||
            Array.isArray(state)
        ) return;

        recordMemoryCache.set(period, {
            data: JSON.parse(JSON.stringify(state)),
            lastUpdated: lastUpdated || new Date().toISOString(),
            savedBy: String(
                savedBy ||
                state?.savedBy ||
                state?.__record_meta?.savedBy ||
                ''
            ).trim()
        });
    }

    function removeCachedRecord(date) {
        recordMemoryCache.delete(String(date || '').trim());
    }

    function clearCurrentState() {
        const period = getSelectedDate();
        if (period) recordMemoryCache.delete(period);
    }

    function formatRecordStatusDate(value) {
        if (!value) {
            return 'Not saved yet';
        }
        const parsed =
            new Date(value);
        if (
            Number.isNaN(
                parsed.getTime()
            )
        ) {
            return String(value);
        }
        const dateText =
            parsed.toLocaleDateString(
                'en-PH',
                {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                }
            );
        const timeText =
            parsed.toLocaleTimeString(
                'en-PH',
                {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                }
            );
        return `${dateText} · ${timeText}`;
    }
    function getCurrentSaverName() {
        const user =
            typeof window !== 'undefined'
                ? window.currentUser
                : null;
        return String(
            user?.name ||
            user?.fullName ||
            user?.full_name ||
            user?.displayName ||
            user?.username ||
            ''
        ).trim();
    }
    function getSavedByFromRecord(
        result,
        state = null,
        cached = null
    ) {
        return String(
            result?.savedBy ||
            result?.saved_by ||
            result?.savedByName ||
            result?.saved_by_name ||
            result?.updatedBy ||
            result?.updated_by ||
            state?.savedBy ||
            state?.__record_meta?.savedBy ||
            cached?.savedBy ||
            cached?.data?.savedBy ||
            cached?.data?.__record_meta?.savedBy ||
            ''
        ).trim();
    }
    function formatRecordStatusLine(
        lastUpdated,
        savedBy = ''
    ) {
        if (!lastUpdated) {
            return 'Not saved yet';
        }
        const who =
            String(savedBy || '').trim();
        return `Last updated ${formatRecordStatusDate(lastUpdated)}${who ? ` by ${who}` : ''}`;
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function sanitizeStableId(value, fallback = '') {
        const normalized = String(value || '')
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '');
        return normalized || fallback;
    }

    function nextStableTaskId(rows = []) {
        let max = 0;
        (Array.isArray(rows) ? rows : []).forEach((row) => {
            (Array.isArray(row?.tasks) ? row.tasks : []).forEach((task) => {
                const match = String(task?.id || '').match(/^housekeeping_(\d+)$/);
                if (match) max = Math.max(max, Number(match[1]) || 0);
            });
        });
        return `housekeeping_${String(max + 1).padStart(3, '0')}`;
    }

    function nextStableComponentId(rows = []) {
        let max = 0;
        (Array.isArray(rows) ? rows : []).forEach((row) => {
            const match = String(row?.id || '').match(/^housekeeping_component_(\d+)$/);
            if (match) max = Math.max(max, Number(match[1]) || 0);
        });
        return `housekeeping_component_${String(max + 1).padStart(2, '0')}`;
    }

    function canManageHousekeepingStructure() {
        const role = String(
            window.currentUser?.role ||
            window.currentUser?.userRole ||
            window.currentUser?.accessRole ||
            ''
        ).trim().toLowerCase();

        return currentMode === 'admin' &&
            !['it personnel', 'it'].includes(role) &&
            housekeepingStructureReady &&
            Number(getSelectedYear()) >= 2026 &&
            !!window.nonITMaintenanceStructureManager;
    }

    function ensureStableStructure(state) {
        const source = state && typeof state === 'object' ? state : {};
        const rows = Array.isArray(source.rows) ? source.rows : [];
        const seenComponents = new Set();
        const seenTasks = new Set();
        let generatedComponent = 1;
        let generatedTask = 1;

        rows.forEach((row) => {
            let componentId = sanitizeStableId(row?.id || row?.componentId || row?.component_id, '');
            if (!componentId || seenComponents.has(componentId)) {
                do {
                    componentId = `housekeeping_component_${String(generatedComponent).padStart(2, '0')}`;
                    generatedComponent += 1;
                } while (seenComponents.has(componentId));
            }
            row.id = componentId;
            row.deleted = row?.deleted === true || row?.__deleted === true;
            row.__deleted = row.deleted;
            seenComponents.add(componentId);

            const tasks = Array.isArray(row?.tasks) ? row.tasks : [];
            tasks.forEach((task) => {
                let taskId = sanitizeStableId(task?.id || task?.rowId || task?.row_id, '');
                if (!taskId || seenTasks.has(taskId)) {
                    do {
                        taskId = `housekeeping_${String(generatedTask).padStart(3, '0')}`;
                        generatedTask += 1;
                    } while (seenTasks.has(taskId));
                }
                task.id = taskId;
                task.deleted = task?.deleted === true || task?.__deleted === true;
                task.__deleted = task.deleted;
                seenTasks.add(taskId);
            });
        });
        return source;
    }

    // Structure snapshots deliberately omit accomplishments and occurrence maps.
    // Those remain in the existing dated shared record and follow stable task IDs.
    function cleanHousekeepingStructureRows(rows) {
        const normalized = ensureStableStructure({
            rows: JSON.parse(JSON.stringify(Array.isArray(rows) ? rows : []))
        }).rows;
        return normalized.map(row => ({
            id: String(row.id || ''),
            component: String(row.component || '').trim(),
            deleted: row.deleted === true,
            __deleted: row.deleted === true,
            deletedAt: String(row.deletedAt || ''),
            tasks: (Array.isArray(row.tasks) ? row.tasks : []).map(task => ({
                id: String(task.id || ''),
                text: String(task.text || '').trim(),
                deleted: task.deleted === true,
                __deleted: task.deleted === true,
                deletedAt: String(task.deletedAt || '')
            }))
        }));
    }

    function getEffectiveHousekeepingStructure(year) {
        const selected = Number(year) || 0;
        let effective = null;
        housekeepingStructureSnapshots.forEach(snapshot => {
            if (snapshot.year <= selected && (!effective || snapshot.year > effective.year)) {
                effective = snapshot;
            }
        });
        return effective;
    }

    function applyEffectiveHousekeepingStructure(state, period = getSelectedDate()) {
        const snapshot = getEffectiveHousekeepingStructure(String(period).slice(0, 4));
        if (!snapshot || !state) return state;

        const oldPeriods = state.__frequencyPeriods || {};
        const previousTasks = new Map();
        (state.rows || []).forEach((component, componentIndex) => {
            (component.tasks || []).forEach((task, taskIndex) => {
                const id = String(task?.id || '').trim();
                if (id) previousTasks.set(id, {
                    checks: task.checks || {},
                    periods: oldPeriods?.[componentIndex]?.[taskIndex] || {}
                });
            });
        });

        const remappedPeriods = {};
        state.rows = snapshot.rows.map((component, componentIndex) => ({
            ...component,
            tasks: (component.tasks || []).map((task, taskIndex) => {
                const prior = previousTasks.get(String(task.id || ''));
                if (prior && Object.keys(prior.periods || {}).length) {
                    (remappedPeriods[componentIndex] ||= {})[taskIndex] =
                        JSON.parse(JSON.stringify(prior.periods));
                }
                return {
                    ...task,
                    checks: FREQUENCIES.reduce((checks, frequency) => {
                        checks[frequency] = normalizeStatus(prior?.checks?.[frequency]);
                        return checks;
                    }, {})
                };
            })
        }));
        state.__frequencyPeriods = remappedPeriods;
        return state;
    }

    async function refreshHousekeepingStructureRecords(options = {}) {
        if (housekeepingStructurePending) return housekeepingStructurePending;
        if (!options.force && housekeepingStructureReady &&
            Date.now() - housekeepingStructureLastChecked < 5000) {
            return { success: true, changed: false };
        }
        const getter = typeof api !== 'undefined' ? (api.getSilent || api.get) : null;
        if (typeof getter !== 'function') {
            housekeepingStructureReady = false;
            throw new Error('Housekeeping structure database API is unavailable.');
        }
        housekeepingStructurePending = (async () => {
            const result = await getter.call(api, 'getMaintenanceForms', [
                `&formType=${encodeURIComponent(FORM_TYPE)}`,
                '&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
                `&_=${Date.now()}`
            ].join(''));
            if (!result?.success || !Array.isArray(result.records)) {
                throw new Error(result?.message || result?.error ||
                    'Unable to load Housekeeping master structure.');
            }
            const next = new Map();
            result.records.forEach(record => {
                const match = /^STRUCTURE-(\d{4})$/.exec(String(record?.period || ''));
                const raw = record?.data?.data && typeof record.data.data === 'object'
                    ? record.data.data : record?.data;
                const rows = raw?.plan?.[0]?.rows;
                if (!match || !Array.isArray(rows)) return;
                const year = Number(match[1]);
                if (year < 2026) return;
                next.set(year, {
                    year,
                    revision: Number(raw?.__structure_meta?.revision) || 0,
                    rows: cleanHousekeepingStructureRows(rows)
                });
            });
            const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
            const changed = signature !== housekeepingStructureSignature;
            // Capture unsaved visible checks before replacing their positional layout.
            const visibleState = changed && options.rerender !== false &&
                isHousekeepingFormOpen() ? collectStateFromDom() : null;
            housekeepingStructureSnapshots = next;
            housekeepingStructureSignature = signature;
            if (changed) housekeepingStructureDraft = null;
            housekeepingStructureReady = true;
            housekeepingStructureLastChecked = Date.now();
            if (visibleState) {
                const merged = applyEffectiveHousekeepingStructure(visibleState);
                frequencyPeriodState = JSON.parse(JSON.stringify(merged.__frequencyPeriods || {}));
                saveState(merged);
                rerenderCurrentForm(currentMode);
            }
            if (changed && options.rerender !== false) {
                window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
                    detail: { planId: HOUSEKEEPING_PLAN_ID, formType: FORM_TYPE,
                        source: 'housekeeping-structure-remote' }
                }));
            }
            return { success: true, changed };
        })();
        try {
            return await housekeepingStructurePending;
        } catch (error) {
            housekeepingStructureReady = false;
            throw error;
        } finally {
            housekeepingStructurePending = null;
        }
    }

    function ensureHousekeepingStructurePolling() {
        if (housekeepingStructurePollingStarted) return;
        housekeepingStructurePollingStarted = true;
        const refreshIfVisible = () => {
            if (document.visibilityState === 'hidden' || !isHousekeepingFormOpen()) return;
            refreshHousekeepingStructureRecords({ force: true }).catch(error =>
                console.warn('[Housekeeping] Structure refresh deferred:', error));
        };
        window.addEventListener('focus', refreshIfVisible);
        window.setInterval(refreshIfVisible, 30000);
    }

    function getTaskLocationById(state, rowId) {
        const target = String(rowId || '').trim();
        if (!target || !Array.isArray(state?.rows)) return null;
        for (let componentIndex = 0; componentIndex < state.rows.length; componentIndex += 1) {
            const row = state.rows[componentIndex];
            const tasks = Array.isArray(row?.tasks) ? row.tasks : [];
            for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
                if (String(tasks[taskIndex]?.id || '').trim() === target) {
                    return { componentIndex, taskIndex, row, task: tasks[taskIndex] };
                }
            }
        }
        return null;
    }

    function getHousekeepingStructurePlan() {
        const period = getSelectedDate();
        if (housekeepingStructureDraft && housekeepingStructureDraftPeriod === period) {
            return housekeepingStructureDraft;
        }
        housekeepingStructureDraft = [{ article: 'HOUSEKEEPING', rows: loadState().rows }];
        housekeepingStructureDraftPeriod = period;
        return housekeepingStructureDraft;
    }

    function getHousekeepingStructureAdapter() {
        const active = item => item && item.deleted !== true && item.__deleted !== true;
        return {
            getArticles: plan => Array.isArray(plan) ? plan : [],
            getArticleLabel: article => String(article?.article || 'HOUSEKEEPING'),
            getComponents: article => (article?.rows || []).filter(active),
            getComponentLabel: component => String(component?.component || ''),
            setComponentLabel(component, value) {
                const label = String(value || '').trim();
                if (!active(component) || !label) return false;
                component.component = label;
                return true;
            },
            getSpecifics: component => [{ componentGroup: component, name: 'Maintenance Tasks' }],
            getSpecificLabel: specific => String(specific?.name || 'Maintenance Tasks'),
            getTasks: item => {
                const component = item?.componentGroup || item;
                return (component?.tasks || []).filter(active);
            },
            getTaskLabel: task => String(task?.text || ''),
            setTaskLabel(task, value) {
                const label = String(value || '').trim();
                if (!active(task) || !label) return false;
                task.text = label;
                return true;
            },
            addArticle: () => null,
            addComponent(article, label) {
                if (!Array.isArray(article?.rows) || !String(label || '').trim()) return null;
                const row = {
                    id: nextStableComponentId(article.rows),
                    component: String(label).trim(),
                    deleted: false, __deleted: false, tasks: []
                };
                article.rows.push(row);
                return row;
            },
            addSpecific: () => null,
            addTask(item, label) {
                const component = item?.componentGroup || item;
                if (!active(component) || !String(label || '').trim()) return null;
                component.tasks = Array.isArray(component.tasks) ? component.tasks : [];
                const task = {
                    id: nextStableTaskId(getHousekeepingStructurePlan()[0].rows),
                    text: String(label).trim(), deleted: false, __deleted: false,
                    checks: { d: '', w: '', m: '', q: '', s: '', a: '' }
                };
                component.tasks.push(task);
                return task;
            },
            deleteArticle: () => false,
            deleteComponent(component) {
                if (!active(component)) return false;
                component.deleted = component.__deleted = true;
                component.deletedAt = new Date().toISOString();
                (component.tasks || []).forEach(task => {
                    task.deleted = task.__deleted = true;
                    task.deletedAt = component.deletedAt;
                });
                return true;
            },
            deleteSpecific: () => false,
            deleteTask(task) {
                if (!active(task)) return false;
                task.deleted = task.__deleted = true;
                task.deletedAt = new Date().toISOString();
                return true;
            }
        };
    }

    async function persistHousekeepingStructure({ plan } = {}) {
        if (!canManageHousekeepingStructure()) {
            throw new Error('Only Admin / IT Focal may change Housekeeping structure.');
        }
        if (typeof api === 'undefined' || typeof api.post !== 'function') {
            throw new Error('Housekeeping structure database API is unavailable.');
        }
        const rows = plan?.[0]?.rows;
        if (!Array.isArray(rows)) throw new Error('Housekeeping master structure is unavailable.');
        const effectiveYear = Number(getSelectedYear());
        const structurePeriod = `STRUCTURE-${effectiveYear}`;
        const expectedRevision = Number(housekeepingStructureSnapshots.get(effectiveYear)?.revision) || 0;
        const savedBy = getCurrentSaverName() || 'Admin / IT Focal';
        const cleaned = cleanHousekeepingStructureRows(rows);
        // Capture the dated checklist before any new component/task indices are applied.
        const previousState = isHousekeepingFormOpen() ? collectStateFromDom() : loadState();
        let result;
        try {
            result = await api.post('saveMaintenanceForm', {
                form_type: FORM_TYPE, formType: FORM_TYPE,
                form_name: FORM_NAME, formName: FORM_NAME,
                role: 'structure', period: structurePeriod,
                recordId: [FORM_TYPE, 'structure', structurePeriod].join(':'),
                saved_by: savedBy, savedBy,
                saved_by_role: window.currentUser?.role || 'Admin',
                expectedStructureRevision: expectedRevision,
                data: {
                    effectiveYear,
                    plan: [{ article: 'HOUSEKEEPING', rows: cleaned }],
                    __structure_meta: {
                        revision: expectedRevision, effectiveYear, savedBy,
                        savedAt: new Date().toISOString()
                    }
                }
            });
        } catch (error) {
            housekeepingStructureDraft = null;
            await refreshHousekeepingStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw error;
        }
        if (!result?.success) {
            housekeepingStructureDraft = null;
            await refreshHousekeepingStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw new Error(result?.message || result?.error ||
                'The Housekeeping master structure was not saved.');
        }
        const revision = Number(result.structureRevision) || expectedRevision + 1;
        housekeepingStructureSnapshots.set(effectiveYear, {
            year: effectiveYear, revision, rows: cleaned
        });
        housekeepingStructureSignature = JSON.stringify(
            [...housekeepingStructureSnapshots].sort((a, b) => a[0] - b[0]));
        housekeepingStructureDraft = null;
        housekeepingStructureReady = true;
        housekeepingStructureLastChecked = Date.now();
        const merged = applyEffectiveHousekeepingStructure(previousState);
        frequencyPeriodState = JSON.parse(JSON.stringify(merged.__frequencyPeriods || {}));
        saveState(merged);
        rerenderCurrentForm(currentMode);
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
            detail: { planId: HOUSEKEEPING_PLAN_ID, formType: FORM_TYPE,
                effectiveYear, revision, source: 'housekeeping-structure-save' }
        }));
        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
            detail: { formType: FORM_TYPE, period: getSelectedDate(),
                source: 'housekeeping-structure-save' }
        }));
        return result;
    }

    function registerHousekeepingStructureManager() {
        const manager = window.nonITMaintenanceStructureManager;
        if (!manager) return false;
        if (manager.hasPlan?.(HOUSEKEEPING_PLAN_ID)) return true;
        manager.registerPlan({
            id: HOUSEKEEPING_PLAN_ID,
            label: FORM_NAME,
            getPlan: getHousekeepingStructurePlan,
            getMode: () => currentMode,
            canManage: canManageHousekeepingStructure,
            supportedTypes: ['general', 'task'],
            hierarchyLevels: ['article', 'general', 'task'],
            taskParentType: 'general',
            adapter: getHousekeepingStructureAdapter(),
            persistStructure: persistHousekeepingStructure,
            rerender: () => rerenderCurrentForm(currentMode)
        });
        return true;
    }

    async function persistStructureMutation(state) {
        try {
            const result = await persistHousekeepingStructure({
                plan: [{ article: 'HOUSEKEEPING', rows: state.rows }]
            });
            return !!result?.success;
        } catch (error) {
            console.error('[Housekeeping] Structure mutation failed:', error);
            window.alert(error?.message || 'Unable to save Housekeeping structure.');
            return false;
        }
    }

    function addTask(componentIndex) {
        if (!canManageHousekeepingStructure()) return false;
        const state = loadState();
        const row = state.rows?.[Number(componentIndex)];
        if (!row || row.deleted === true) return false;
        const taskText = window.prompt('Enter the new Housekeeping task:');
        if (!String(taskText || '').trim()) return false;
        row.tasks = Array.isArray(row.tasks) ? row.tasks : [];
        row.tasks.push({
            id: nextStableTaskId(state.rows),
            text: String(taskText).trim(),
            checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
            deleted: false
        });
        persistStructureMutation(state);
        return true;
    }

    function editTask(componentIndex, taskId) {
        if (!canManageHousekeepingStructure()) return false;
        const state = loadState();
        const row = state.rows?.[Number(componentIndex)];
        const task = (Array.isArray(row?.tasks) ? row.tasks : [])
            .find((item) => String(item?.id || '') === String(taskId || ''));
        if (!task || task.deleted === true) return false;
        const value = window.prompt('Edit the Housekeeping task:', String(task.text || ''));
        if (value === null || !String(value).trim()) return false;
        task.text = String(value).trim();
        persistStructureMutation(state);
        return true;
    }

    function editComponent(componentIndex) {
        if (!canManageHousekeepingStructure()) return false;
        const state = loadState();
        const row = state.rows?.[Number(componentIndex)];
        if (!row || row.deleted === true) return false;
        const value = window.prompt('Edit the Housekeeping component:', String(row.component || ''));
        if (value === null || !String(value).trim()) return false;
        row.component = String(value).trim();
        persistStructureMutation(state);
        return true;
    }

    function addComponent() {
        if (!canManageHousekeepingStructure()) return false;
        const component = window.prompt('Enter the new Housekeeping component:');
        if (!String(component || '').trim()) return false;
        const taskText = window.prompt('Enter the first task for this component:');
        if (!String(taskText || '').trim()) return false;
        const state = loadState();
        state.rows = Array.isArray(state.rows) ? state.rows : [];
        const taskId = nextStableTaskId(state.rows);
        state.rows.push({
            id: nextStableComponentId(state.rows),
            component: String(component).trim(),
            deleted: false,
            tasks: [{
                id: taskId,
                text: String(taskText).trim(),
                checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
                deleted: false
            }]
        });
        persistStructureMutation(state);
        return true;
    }

    function deleteTask(componentIndex, taskId) {
        if (!canManageHousekeepingStructure()) return false;
        const state = loadState();
        const row = state.rows?.[Number(componentIndex)];
        const task = (Array.isArray(row?.tasks) ? row.tasks : [])
            .find((item) => String(item?.id || '') === String(taskId || ''));
        if (!task) return false;
        if (!window.confirm(`Remove this Housekeeping task?\n\n${task.text || ''}\n\nThe task will be soft-deleted so historical data remains recoverable.`)) return false;
        task.deleted = true;
        task.deletedAt = new Date().toISOString();
        task.deletedBy = getCurrentSaverName() || 'System User';
        persistStructureMutation(state);
        return true;
    }

    function deleteComponent(componentIndex) {
        if (!canManageHousekeepingStructure()) return false;
        const state = loadState();
        const row = state.rows?.[Number(componentIndex)];
        if (!row) return false;
        if (!window.confirm(`Remove the Housekeeping component "${row.component || ''}"?\n\nAll tasks under it will be hidden using soft-delete; historical data remains recoverable.`)) return false;
        row.deleted = true;
        row.deletedAt = new Date().toISOString();
        row.deletedBy = getCurrentSaverName() || 'System User';
        (Array.isArray(row.tasks) ? row.tasks : []).forEach((task) => {
            task.deleted = true;
            task.deletedAt = row.deletedAt;
            task.deletedBy = row.deletedBy;
        });
        persistStructureMutation(state);
        return true;
    }

    function normalizeLoadedState(state) {
        const fallback = cloneDefaultState();
        fallback.header.year = getSelectedYear();
        ensureStableStructure(fallback);

        if (!state || typeof state !== 'object' || Array.isArray(state)) {
            return fallback;
        }

        const next = {
            ...JSON.parse(JSON.stringify(state)),
            header: {
                ...(fallback.header || {}),
                ...(state.header && typeof state.header === 'object' ? state.header : {})
            },
            rows: Array.isArray(state.rows)
                ? JSON.parse(JSON.stringify(state.rows))
                : JSON.parse(JSON.stringify(fallback.rows))
        };

        next.header.year = getSelectedYear();
        next.header.preparedBy = String(next.header.preparedBy || DEFAULT_STATE.header.preparedBy);
        next.header.preparedDesignation = String(
            next.header.preparedDesignation ??
            next.header.preparedRole ??
            next.header.preparedPosition ??
            next.header.preparedTitle ??
            DEFAULT_STATE.header.preparedDesignation
        );
        next.header.approvedBy = String(next.header.approvedBy || DEFAULT_STATE.header.approvedBy);
        next.header.approvedDesignation = String(
            next.header.approvedDesignation ??
            next.header.approvedRole ??
            next.header.approvedPosition ??
            next.header.approvedTitle ??
            DEFAULT_STATE.header.approvedDesignation
        );

        ensureStableStructure(next);
        next.rows.forEach((row) => {
            row.component = String(row?.component || '').trim();
            row.tasks = Array.isArray(row?.tasks) ? row.tasks : [];
            row.tasks.forEach((task) => {
                task.text = String(task?.text || '').trim();
                task.checks = task?.checks && typeof task.checks === 'object' && !Array.isArray(task.checks)
                    ? task.checks
                    : {};
                FREQUENCIES.forEach((freq) => {
                    task.checks[freq] = normalizeStatus(task.checks?.[freq]);
                });
            });
        });

        next.__frequencyPeriods =
            state?.__frequencyPeriods &&
            typeof state.__frequencyPeriods === 'object' &&
            !Array.isArray(state.__frequencyPeriods)
                ? JSON.parse(JSON.stringify(state.__frequencyPeriods))
                : {};

        return next;
    }

    function renderDateRecordBar() {
        const selectedDate =
            getSelectedDate();
        const statusText =
            currentRecordFound
                ? formatRecordStatusLine(
                    currentLastUpdated,
                    currentSavedBy
                )
                : 'No saved record for this date';
        return `
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="grid grid-cols-1 gap-3 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,400px)_1fr] md:items-center">
                    <label class="block">
                        <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Viewing Date
                        </span>
                        <div class="relative">
                            <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                            <input
                                type="date"
                                id="housekeeping-record-date"
                                value="${selectedDate}"
                                onchange="housekeepingScheduleShared.loadDate(this.value, '${currentMode}')"
                                class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                        </div>
                    </label>
                    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            Record Status
                        </p>
                        <p
                            id="housekeeping-record-status"
                            class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}"
                        >
                            ${statusText}
                        </p>
                    </div>
                </div>
            </section>
        `;
    }
    function getActiveHousekeepingMount(mode = currentMode) {
        const normalizedMode =
            mode === 'user'
                ? 'user'
                : 'admin';

        const preferred =
            normalizedMode === 'user'
                ? document.getElementById('user-maintenance-mount-point')
                : document.getElementById('maintenance-form-display');

        if (preferred) return preferred;

        const shell =
            document.querySelector('.housekeeping-maintenance-shell');

        return shell?.parentElement || null;
    }

    function rerenderCurrentForm(
        mode = currentMode
    ) {
        const container =
            getActiveHousekeepingMount(mode);

        if (!container) {
            return false;
        }

        container.innerHTML =
            render(
                mode,
                {
                    skipInitialize: true
                }
            );

        window.requestAnimationFrame(
            () => {
                bindScreenFit();
                fitScreenForm();
            }
        );

        return true;
    }
    function withTimeout(
        promise,
        timeoutMs = 12000
    ) {
        return Promise.race([
            promise,
            new Promise(
                (_, reject) => {
                    window.setTimeout(
                        () => {
                            reject(
                                new Error(
                                    'Housekeeping database request timed out.'
                                )
                            );
                        },
                        timeoutMs
                    );
                }
            )
        ]);
    }
    async function fetchHousekeepingRecordFromDatabase(period) {
        const role = 'shared';
        const recordId = [FORM_TYPE, role, period].join(':');

        const getter =
            typeof api !== 'undefined' && typeof api.getSilent === 'function'
                ? api.getSilent.bind(api)
                : (
                    typeof api !== 'undefined' && typeof api.get === 'function'
                        ? api.get.bind(api)
                        : null
                );

        if (!getter) {
            return {
                success: false,
                found: false,
                error: 'Housekeeping database API is unavailable.'
            };
        }

        const params = [
            `&formType=${encodeURIComponent(FORM_TYPE)}`,
            `&role=${encodeURIComponent(role)}`,
            `&period=${encodeURIComponent(period)}`,
            `&recordId=${encodeURIComponent(recordId)}`,
            '&fresh=1',
            `&_=${Date.now()}`
        ].join('');

        return await withTimeout(
            getter('getMaintenanceForm', params),
            10000
        );
    }

    async function loadDate(date, mode = currentMode, options = {}) {
        const period = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;

        currentMode = mode === 'user' ? 'user' : 'admin';
        saveSelectedDate(period);
        housekeepingStructureDraft = null;

        const sequence = ++loadSequence;
        const structureRefresh = refreshHousekeepingStructureRecords({
            force: true, rerender: false
        }).catch(error => {
            console.warn('[Housekeeping] Structure load deferred:', error);
        });
        const status = document.getElementById('housekeeping-record-status');

        if (status) {
            status.textContent = 'Loading record from spreadsheet database...';
            status.classList.remove(
                'text-red-600',
                'text-emerald-700',
                'text-slate-700'
            );
            status.classList.add('text-slate-500');
        }

        let loadedState = null;
        let found = false;
        let lastUpdated = '';
        let savedBy = '';
        let loadError = '';

        try {
            const result = await fetchHousekeepingRecordFromDatabase(period);
            if (sequence !== loadSequence) return;

            if (
                result?.success &&
                result?.found &&
                result?.data &&
                typeof result.data === 'object'
            ) {
                loadedState = (
                    result.data.data &&
                    typeof result.data.data === 'object' &&
                    !Array.isArray(result.data.data)
                ) ? result.data.data : result.data;

                found = true;
                lastUpdated =
                    result.lastUpdated ||
                    result.updated_at ||
                    result.updatedAt ||
                    '';
                savedBy = getSavedByFromRecord(result, loadedState);
            } else if (result?.success && !result?.found) {
                found = false;
                removeCachedRecord(period);
            } else {
                loadError =
                    result?.error ||
                    result?.message ||
                    'The database did not return a valid Housekeeping response.';
            }
        } catch (error) {
            console.error('Housekeeping database load failed:', error);
            loadError =
                error?.message ||
                'Unable to load Housekeeping from the spreadsheet database.';
        }

        await structureRefresh;
        if (sequence !== loadSequence) return;

        if (loadedState) {
            loadedState = applyEffectiveHousekeepingStructure(
                normalizeLoadedState(loadedState), period);
            loadedState.header.year = getSelectedYear();
            frequencyPeriodState =
                loadedState?.__frequencyPeriods &&
                typeof loadedState.__frequencyPeriods === 'object'
                    ? JSON.parse(JSON.stringify(loadedState.__frequencyPeriods))
                    : {};
            setCachedRecord(period, loadedState, lastUpdated, savedBy);
        } else {
            frequencyPeriodState = {};
            removeCachedRecord(period);
        }

        currentRecordFound = found;
        currentLastUpdated = lastUpdated;
        currentSavedBy = savedBy;

        if (sequence !== loadSequence) return;

        if (options.rerender !== false) {
            rerenderCurrentForm(currentMode);
        }

        window.requestAnimationFrame(() => {
            const refreshedStatus =
                document.getElementById('housekeeping-record-status');
            if (!refreshedStatus) return;

            refreshedStatus.classList.remove(
                'text-red-600',
                'text-slate-500',
                'text-slate-700',
                'text-emerald-700'
            );

            if (found) {
                refreshedStatus.textContent =
                    formatRecordStatusLine(lastUpdated, savedBy);
                refreshedStatus.classList.add('text-slate-700');
                return;
            }

            if (loadError) {
                refreshedStatus.textContent =
                    'Housekeeping database unavailable. No record was loaded.';
                refreshedStatus.classList.add('text-red-600');
                return;
            }

            refreshedStatus.textContent =
                'No saved Housekeeping record for this date';
            refreshedStatus.classList.add('text-slate-500');
        });
    }

    function initialize(
        mode = currentMode
    ) {
        currentMode =
            mode === 'user'
                ? 'user'
                : 'admin';
        registerHousekeepingStructureManager();
        ensureHousekeepingStructurePolling();
        const period =
            getSelectedDate();
        window.setTimeout(
            () => {
                loadDate(
                    period,
                    currentMode,
                    {
                        force: true,
                        rerender: true
                    }
                );
            },
            0
        );
    }
    function cloneDefaultState() {
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
    function normalizeStatus(value) {
        if (value === true) return 'checked';
        if (value === false || value === null || value === undefined) return '';
        const normalized = String(value).trim().toLowerCase();
        if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) {
            return 'checked';
        }
        if (['x', 'no', 'not inspected', 'not monitored', 'not accomplished'].includes(normalized)) {
            return 'x';
        }
        return '';
    }
    function getStatusSymbol(value) {
        const status = normalizeStatus(value);
        if (status === 'checked') return '✓';
        if (status === 'x') return 'X';
        return '';
    }
    function loadState() {
        const period = getSelectedDate();
        const cached = getCachedRecord(period);

        if (
            cached?.data &&
            typeof cached.data === 'object' &&
            !Array.isArray(cached.data)
        ) {
            return applyEffectiveHousekeepingStructure(normalizeLoadedState(cached.data), period);
        }

        const state = cloneDefaultState();
        state.header.year = getSelectedYear();
        return applyEffectiveHousekeepingStructure(ensureStableStructure(state), period);
    }

    function saveState(state) {
        const normalized = applyEffectiveHousekeepingStructure(
            normalizeLoadedState(state), getSelectedDate());
        normalized.header.year = getSelectedYear();

        setCachedRecord(
            getSelectedDate(),
            normalized,
            currentLastUpdated,
            currentSavedBy ||
                normalized?.savedBy ||
                normalized?.__record_meta?.savedBy ||
                ''
        );

        return normalized;
    }

    function collectStateFromDom() {
        const state = normalizeLoadedState(loadState());
        state.header.year = document.querySelector('[data-housekeeping-key="header:year"]')?.value || getSelectedYear();
        state.header.preparedBy = document.querySelector('[data-housekeeping-key="header:preparedBy"]')?.value || DEFAULT_STATE.header.preparedBy;
        state.header.preparedDesignation = document.querySelector('[data-housekeeping-key="header:preparedDesignation"]')?.value || '';
        state.header.approvedBy = document.querySelector('[data-housekeeping-key="header:approvedBy"]')?.value || DEFAULT_STATE.header.approvedBy;
        state.header.approvedDesignation = document.querySelector('[data-housekeeping-key="header:approvedDesignation"]')?.value || '';

        document.querySelectorAll('[data-housekeeping-key^="row:"]').forEach((element) => {
            const [, componentIndex, taskIndex, freq] = element.dataset.housekeepingKey.split(':');
            const task = state.rows?.[Number(componentIndex)]?.tasks?.[Number(taskIndex)];
            if (!task || !FREQUENCIES.includes(freq)) return;
            task.checks[freq] = normalizeStatus(element.value);
        });

        state.__frequencyPeriods = JSON.parse(JSON.stringify(frequencyPeriodState || {}));
        return ensureStableStructure(state);
    }

    function updateAutoSaveStatus(status, message = '') {
        const recordStatus =
            document.getElementById('housekeeping-record-status');
        if (recordStatus) {
            recordStatus.classList.remove(
                'text-slate-500',
                'text-slate-700',
                'text-red-600',
                'text-amber-600',
                'text-blue-600',
                'text-emerald-700'
            );
            if (status === 'pending') {
                recordStatus.textContent = message || 'Changes pending...';
                recordStatus.classList.add('text-amber-600');
            } else if (status === 'saving') {
                recordStatus.textContent = message || 'Saving to Housekeeping database...';
                recordStatus.classList.add('text-blue-600');
            } else if (status === 'saved') {
                recordStatus.textContent = message || 'Saved to Housekeeping database';
                recordStatus.classList.add('text-emerald-700');
                currentRecordFound = true;
                currentLastUpdated = new Date().toISOString();
                currentSavedBy =
                    getCurrentSaverName() ||
                    currentSavedBy ||
                    'System User';
            } else if (status === 'error') {
                recordStatus.textContent =
                    message ||
                    'Autosave failed. Changes were not saved to the spreadsheet database.';
                recordStatus.classList.add('text-red-600');
            }
        }
        document
            .querySelectorAll('[data-housekeeping-autosave-status]')
            .forEach((node) => {
                const labels = {
                    pending: 'Changes pending…',
                    saving: 'Saving…',
                    saved: 'Saved to Housekeeping database',
                    error: 'Autosave failed'
                };
                node.textContent =
                    message ||
                    labels[status] ||
                    'Dedicated-sheet autosave enabled';
                node.dataset.autosaveStatus =
                    status || 'idle';
            });
    }
    function broadcastHousekeepingAuthoritativeRecord(result, period, fallbackSavedBy = '') {
        if (!result?.success) return false;

        const cloud =
            typeof maintenanceCloud !== 'undefined'
                ? maintenanceCloud
                : window?.maintenanceCloud;

        const raw =
            result?.data &&
            typeof result.data === 'object' &&
            !Array.isArray(result.data)
                ? result.data
                : loadState();

        const authoritative =
            raw?.data &&
            typeof raw.data === 'object' &&
            !Array.isArray(raw.data)
                ? raw.data
                : raw;

        const record = {
            recordId:
                result.recordId ||
                [FORM_TYPE, 'shared', period].join(':'),
            logicalRecordId:
                result.logicalRecordId ||
                [FORM_TYPE, 'shared', period].join(':'),
            formType: FORM_TYPE,
            formName: FORM_NAME,
            role: 'shared',
            period,
            savedBy:
                result.savedBy ||
                result.saved_by ||
                fallbackSavedBy ||
                '',
            savedByRole:
                result.savedByRole ||
                result.saved_by_role ||
                String(window.currentUser?.role || ''),
            lastUpdated:
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                new Date().toISOString(),
            data: authoritative
        };

        if (
            cloud &&
            typeof cloud._broadcastSavedRecord === 'function'
        ) {
            try {
                cloud._broadcastSavedRecord(record, result);
            } catch (error) {
                console.warn(
                    'Housekeeping cross-tab broadcast failed:',
                    error
                );
            }
        }

        try {
            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            record,
                            source: 'housekeeping-authoritative-save'
                        }
                    }
                )
            );
        } catch (error) {}

        return true;
    }

    async function reconcileHousekeepingFromDatabase(
        period = getSelectedDate(),
        options = {}
    ) {
        const result =
            await fetchHousekeepingRecordFromDatabase(period);

        if (
            !result?.success ||
            !result?.found ||
            !result?.data ||
            typeof result.data !== 'object'
        ) {
            return result;
        }

        const source =
            result.data.data &&
            typeof result.data.data === 'object' &&
            !Array.isArray(result.data.data)
                ? result.data.data
                : result.data;

        const normalized =
            applyEffectiveHousekeepingStructure(normalizeLoadedState(source), period);

        frequencyPeriodState =
            normalized?.__frequencyPeriods &&
            typeof normalized.__frequencyPeriods === 'object'
                ? JSON.parse(
                    JSON.stringify(
                        normalized.__frequencyPeriods
                    )
                )
                : {};

        currentRecordFound = true;
        currentLastUpdated =
            result.lastUpdated ||
            result.updated_at ||
            result.updatedAt ||
            new Date().toISOString();
        currentSavedBy =
            getSavedByFromRecord(result, normalized) ||
            currentSavedBy;

        setCachedRecord(
            period,
            normalized,
            currentLastUpdated,
            currentSavedBy
        );

        if (
            options.rerender !== false &&
            period === getSelectedDate() &&
            isHousekeepingFormOpen()
        ) {
            rerenderCurrentForm(currentMode);
        }

        return result;
    }

    function scheduleAutoSave() {
        const period = getSelectedDate();
        const state = collectStateFromDom();


        updateAutoSaveStatus(
            'pending',
            'Changes pending...'
        );

        api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {

            const savedBy =
                getCurrentSaverName() ||
                currentSavedBy ||
                'System User';
            const savedAt = new Date().toISOString();

            state.header.year = period.slice(0, 4);
            state.savedBy = savedBy;
            state.savedAt = savedAt;
            state.__record_meta = {
                ...(state.__record_meta &&
                typeof state.__record_meta === 'object'
                    ? state.__record_meta
                    : {}),
                savedBy,
                savedAt
            };

            updateAutoSaveStatus(
                'saving',
                'Saving to Housekeeping database...'
            );

            try {
                if (
                    typeof api === 'undefined' ||
                    typeof api.post !== 'function'
                ) {
                    throw new Error(
                        'Housekeeping database API is unavailable.'
                    );
                }

                const result = await api.post(
                    'saveMaintenanceForm',
                    {
                        form_type: FORM_TYPE,
                        formType: FORM_TYPE,
                        form_name: FORM_NAME,
                        formName: FORM_NAME,
                        role: 'shared',
                        period,
                        recordId: [
                            FORM_TYPE,
                            'shared',
                            period
                        ].join(':'),
                        saved_by: savedBy,
                        savedBy,
                        editBasis: getCachedRecord(period)?.data,
                        maintenanceEditSource: 'editor',
                        data: state
                    }
                );

                if (!result?.success) {
                    throw new Error(
                        result?.error ||
                        result?.message ||
                        'Database save failed.'
                    );
                }

                if (period !== getSelectedDate() || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
                    setCachedRecord(period, state, result.lastUpdated, savedBy);
                    return;
                }
                currentRecordFound = true;
                currentLastUpdated =
                    result.lastUpdated ||
                    result.updated_at ||
                    result.updatedAt ||
                    savedAt;
                currentSavedBy =
                    getSavedByFromRecord(result, state) ||
                    savedBy;

                state.savedBy = currentSavedBy;
                state.savedAt = currentLastUpdated;
                state.__record_meta = {
                    ...(state.__record_meta || {}),
                    savedBy: currentSavedBy,
                    savedAt: currentLastUpdated
                };

                setCachedRecord(
                    period,
                    state,
                    currentLastUpdated,
                    currentSavedBy
                );

                broadcastHousekeepingAuthoritativeRecord(
                    result,
                    period,
                    currentSavedBy
                );

                try {
                    await reconcileHousekeepingFromDatabase(
                        period,
                        { rerender: false }
                    );
                } catch (error) {
                    console.warn(
                        'Housekeeping autosave reconciliation failed:',
                        error
                    );
                }

                updateAutoSaveStatus(
                    'saved',
                    formatRecordStatusLine(
                        currentLastUpdated,
                        currentSavedBy
                    )
                );

                window.dispatchEvent(
                    new CustomEvent(
                        'itsm:maintenance-refresh',
                        {
                            detail: {
                                formType: FORM_TYPE,
                                period,
                                source: 'housekeeping-auto-save'
                            }
                        }
                    )
                );
            } catch (error) {
                console.error(
                    'Housekeeping autosave failed:',
                    error
                );
                updateAutoSaveStatus(
                    'error',
                    error?.message ||
                    'Unable to save Housekeeping to the dedicated database sheet.'
                );
            }
        }, 300);

        return {
            success: true,
            scheduled: true,
            mode: 'spreadsheet-auto-save',
            delayMs: 300
        };
    }


    function getFrequencyPeriods(freq, anchorDate = getSelectedDate()) {
        const match = String(anchorDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const now = new Date();
        const year = match ? Number(match[1]) : now.getFullYear();
        const monthIndex = match ? Number(match[2]) - 1 : now.getMonth();
        const pad = (n) => String(n).padStart(2, '0');
        const monthKey = `${year}-${pad(monthIndex + 1)}`;

        if (freq === 'd') {
            const days = new Date(year, monthIndex + 1, 0).getDate();
            return Array.from({ length: days }, (_, i) => {
                const day = i + 1;
                const date = new Date(year, monthIndex, day);
                const dow = date.getDay();
                return {
                    key: `${monthKey}-${pad(day)}`,
                    short: String(day),
                    sub: date.toLocaleDateString('en-PH', { weekday: 'short' }),
                    locked: dow === 0 || dow === 5 || dow === 6,
                    dueKey: `${monthKey}-${pad(day)}`
                };
            });
        }

        if (freq === 'w') {
            const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
            return Array.from({ length: 5 }, (_, i) => ({
                key: `${monthKey}-W${i + 1}`,
                short: `W${i + 1}`,
                sub: monthKey,
                locked: false,
                dueKey: `${monthKey}-${pad(Math.min((i + 1) * 7, daysInMonth))}`
            }));
        }

        if (freq === 'm') {
            return Array.from({ length: 12 }, (_, i) => ({
                key: `${year}-M${pad(i + 1)}`,
                short: new Date(year, i, 1)
                    .toLocaleDateString('en-PH', { month: 'short' })
                    .toUpperCase(),
                sub: String(year),
                locked: false,
                dueKey: `${year}-${pad(i + 1)}-${pad(new Date(year, i + 1, 0).getDate())}`
            }));
        }

        if (freq === 'q') {
            return [1, 2, 3, 4].map((q) => ({
                key: `${year}-Q${q}`,
                short: `Q${q}`,
                sub: String(year),
                locked: false,
                dueKey: `${year}-${pad(q * 3)}-${pad(new Date(year, q * 3, 0).getDate())}`
            }));
        }

        if (freq === 's') {
            return [1, 2].map((h) => ({
                key: `${year}-S${h}`,
                short: `S${h}`,
                sub: String(year),
                locked: false,
                dueKey: `${year}-${h === 1 ? '06-30' : '12-31'}`
            }));
        }

        return [{
            key: `${year}-CY`,
            short: 'CY',
            sub: String(year),
            locked: false,
            dueKey: `${year}-12-31`
        }];
    }

    function getFrequencyPeriodStatus(rowIndex, taskIndex, freq, periodKey) {
        return normalizeStatus(
            frequencyPeriodState?.[rowIndex]?.[taskIndex]?.[freq]?.[periodKey]
        );
    }

    function setFrequencyPeriodStatus(rowIndex, taskIndex, freq, periodKey, status) {
        frequencyPeriodState =
            frequencyPeriodState && typeof frequencyPeriodState === 'object'
                ? frequencyPeriodState
                : {};

        frequencyPeriodState[rowIndex] =
            frequencyPeriodState[rowIndex] || {};
        frequencyPeriodState[rowIndex][taskIndex] =
            frequencyPeriodState[rowIndex][taskIndex] || {};
        frequencyPeriodState[rowIndex][taskIndex][freq] =
            frequencyPeriodState[rowIndex][taskIndex][freq] || {};

        const normalized = normalizeStatus(status);
        if (normalized) {
            frequencyPeriodState[rowIndex][taskIndex][freq][periodKey] = normalized;
        } else {
            delete frequencyPeriodState[rowIndex][taskIndex][freq][periodKey];
        }
    }

    function getFrequencySummary(rowIndex, taskIndex, freq) {
        const periods = getFrequencyPeriods(freq);
        const today = getLocalISODate();
        let required = 0;
        let completed = 0;
        let failed = 0;
        let pending = 0;
        let upcoming = 0;

        periods.forEach((period) => {
            if (period.locked) return;
            if (String(period.dueKey || '') > today) {
                upcoming += 1;
                return;
            }

            required += 1;
            const status = getFrequencyPeriodStatus(
                rowIndex,
                taskIndex,
                freq,
                period.key
            );

            if (status === 'checked') completed += 1;
            else if (status === 'x') failed += 1;
            else pending += 1;
        });

        return {
            required,
            completed,
            failed,
            pending,
            upcoming,
            percent: required ? Math.round((completed / required) * 100) : 0
        };
    }

    function getOverallSummary(rowIndex, taskIndex) {
        const totals = {
            required: 0,
            completed: 0,
            failed: 0,
            pending: 0
        };

        FREQUENCIES.forEach((freq) => {
            const summary = getFrequencySummary(rowIndex, taskIndex, freq);
            totals.required += summary.required;
            totals.completed += summary.completed;
            totals.failed += summary.failed;
            totals.pending += summary.pending;
        });

        totals.percent = totals.required
            ? Math.round((totals.completed / totals.required) * 100)
            : 0;

        return totals;
    }

    function frequencySummaryTone(summary) {
        if (!summary?.required) return 'housekeeping-progress-neutral';
        if (summary.failed > 0) return 'housekeeping-progress-danger';
        if (summary.pending > 0) return 'housekeeping-progress-warning';
        return 'housekeeping-progress-success';
    }

    function renderFrequencySummaryButton(rowIndex, taskIndex, freq) {
        const summary = getFrequencySummary(rowIndex, taskIndex, freq);
        return `
            <button
                type="button"
                class="housekeeping-progress-button ${frequencySummaryTone(summary)}"
                data-housekeeping-progress-row="${rowIndex}"
                data-housekeeping-progress-task="${taskIndex}"
                data-housekeeping-progress-freq="${freq}"
                onclick="housekeepingScheduleShared.openFrequencyDrilldown(${rowIndex},${taskIndex},'${freq}')"
            >
                <span class="housekeeping-progress-count">${summary.completed}/${summary.required}</span>
                <span class="housekeeping-progress-percent">${summary.percent}%</span>
            </button>
        `;
    }

    function updateFrequencySummaryButtons() {
        document
            .querySelectorAll(
                '[data-housekeeping-progress-row][data-housekeeping-progress-task][data-housekeeping-progress-freq]'
            )
            .forEach((button) => {
                const rowIndex = Number(button.dataset.housekeepingProgressRow);
                const taskIndex = Number(button.dataset.housekeepingProgressTask);
                const freq = String(button.dataset.housekeepingProgressFreq || '');
                const summary = getFrequencySummary(rowIndex, taskIndex, freq);

                button.classList.remove(
                    'housekeeping-progress-neutral',
                    'housekeeping-progress-success',
                    'housekeeping-progress-warning',
                    'housekeeping-progress-danger'
                );
                button.classList.add(frequencySummaryTone(summary));

                const count = button.querySelector('.housekeeping-progress-count');
                const percent = button.querySelector('.housekeeping-progress-percent');
                if (count) count.textContent = `${summary.completed}/${summary.required}`;
                if (percent) percent.textContent = `${summary.percent}%`;
            });
    }

    function ensureFrequencyDialog() {
        let dialog = document.getElementById('housekeeping-frequency-drilldown-dialog');
        if (dialog) return dialog;

        dialog = document.createElement('dialog');
        dialog.id = 'housekeeping-frequency-drilldown-dialog';
        dialog.className = 'housekeeping-frequency-drilldown-dialog';
        dialog.innerHTML = `
            <div class="housekeeping-frequency-panel">
                <div class="housekeeping-frequency-header">
                    <div>
                        <p class="housekeeping-frequency-eyebrow">MAINTENANCE PERIOD DETAIL</p>
                        <h3 id="housekeeping-frequency-title">Frequency Monitoring</h3>
                        <p id="housekeeping-frequency-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="housekeeping-frequency-close"
                        onclick="housekeepingScheduleShared.closeFrequencyDrilldown()"
                        aria-label="Close"
                    >×</button>
                </div>
                <div id="housekeeping-frequency-summary" class="housekeeping-frequency-summary"></div>
                <div id="housekeeping-frequency-grid" class="housekeeping-frequency-grid"></div>
                <div class="housekeeping-frequency-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>—</b> Not applicable</span>
                    <span class="housekeeping-frequency-note">
                        Future periods may be encoded in advance but are excluded from compliance until due.
                    </span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);
        dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            closeFrequencyDrilldown();
        });
        return dialog;
    }

    function renderFrequencyDialog(rowIndex, taskIndex, freq) {
        const dialog = ensureFrequencyDialog();
        const liveState = loadState();
        const row = liveState.rows?.[rowIndex] || {};
        const task = row?.tasks?.[taskIndex] || {};
        const periods = getFrequencyPeriods(freq);
        const today = getLocalISODate();
        const summary = getFrequencySummary(rowIndex, taskIndex, freq);
        const labels = {
            d: 'Daily',
            w: 'Weekly',
            m: 'Monthly',
            q: 'Quarterly',
            s: 'Semi-Annual',
            a: 'Annual'
        };

        const title = dialog.querySelector('#housekeeping-frequency-title');
        const subtitle = dialog.querySelector('#housekeeping-frequency-subtitle');
        const summaryHost = dialog.querySelector('#housekeeping-frequency-summary');
        const grid = dialog.querySelector('#housekeeping-frequency-grid');

        if (title) title.textContent = `${labels[freq] || freq.toUpperCase()} · ${row.component || 'Housekeeping'}`;
        if (subtitle) subtitle.textContent = task.text || '';

        if (summaryHost) {
            summaryHost.innerHTML = `
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.failed}</strong></div>
            `;
        }

        if (grid) {
            grid.innerHTML = periods.map((period) => {
                const status = getFrequencyPeriodStatus(
                    rowIndex,
                    taskIndex,
                    freq,
                    period.key
                );
                const isFuture = String(period.dueKey || '') > today;

                let tone = 'is-pending';
                let symbol = '—';
                let label = isFuture ? 'Upcoming' : 'Pending';

                if (period.locked) {
                    tone = 'is-locked';
                    label = 'Not applicable';
                } else if (status === 'checked') {
                    tone = 'is-checked';
                    symbol = '✓';
                    label = isFuture ? 'Completed · Advance' : 'Completed';
                } else if (status === 'x') {
                    tone = 'is-x';
                    symbol = 'X';
                    label = isFuture ? 'Not accomplished · Advance' : 'Not accomplished';
                } else if (isFuture) {
                    tone = 'is-upcoming';
                }

                const canEdit = !period.locked;

                return `
                    <button
                        type="button"
                        class="housekeeping-frequency-period ${tone}"
                        data-housekeeping-period-row="${rowIndex}"
                        data-housekeeping-period-task="${taskIndex}"
                        data-housekeeping-period-freq="${freq}"
                        data-housekeeping-period-key="${period.key}"
                        data-housekeeping-period-editable="${canEdit ? '1' : '0'}"
                        ${canEdit ? `onclick="housekeepingScheduleShared.cycleFrequencyPeriod(this)"` : 'disabled'}
                    >
                        <span class="housekeeping-frequency-period-code">${period.short}</span>
                        <span class="housekeeping-frequency-period-sub">${period.sub || ''}</span>
                        <span class="housekeeping-frequency-period-symbol">${symbol}</span>
                        <span class="housekeeping-frequency-period-label">${label}</span>
                    </button>
                `;
            }).join('');
        }
    }

    function openFrequencyDrilldown(rowIndex, taskIndex, freq) {
        const dialog = ensureFrequencyDialog();
        renderFrequencyDialog(
            Number(rowIndex),
            Number(taskIndex),
            String(freq || '').toLowerCase()
        );
        if (!dialog.open) dialog.showModal();
    }

    function closeFrequencyDrilldown() {
        const dialog = document.getElementById('housekeeping-frequency-drilldown-dialog');
        if (dialog?.open) dialog.close();
    }

    async function cycleFrequencyPeriod(button) {
        if (!button || button.dataset.housekeepingPeriodEditable !== '1') return;

        const rowIndex = Number(button.dataset.housekeepingPeriodRow);
        const taskIndex = Number(button.dataset.housekeepingPeriodTask);
        const freq = String(button.dataset.housekeepingPeriodFreq || '').trim().toLowerCase();
        const periodKey = String(button.dataset.housekeepingPeriodKey || '').trim();

        if (
            !Number.isInteger(rowIndex) ||
            !Number.isInteger(taskIndex) ||
            !FREQUENCIES.includes(freq) ||
            !periodKey
        ) return;

        const current = getFrequencyPeriodStatus(
            rowIndex,
            taskIndex,
            freq,
            periodKey
        );
        const next = current === ''
            ? 'checked'
            : (current === 'checked' ? 'x' : '');

        setFrequencyPeriodStatus(
            rowIndex,
            taskIndex,
            freq,
            periodKey,
            next
        );

        renderFrequencyDialog(rowIndex, taskIndex, freq);
        updateFrequencySummaryButtons();

        const period = getSelectedDate();
        const baseData = collectStateFromDom();
        const rowKey = String(baseData.rows?.[rowIndex]?.tasks?.[taskIndex]?.id ||
            `hk-${rowIndex}-${taskIndex}`);
        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';

        try {
            if (
                typeof api === 'undefined' ||
                typeof api.post !== 'function'
            ) {
                throw new Error(
                    'Housekeeping database API is unavailable.'
                );
            }

            const result = await api.post(
                'saveITMaintenanceFrequencyPeriod',
                {
                    form_type: FORM_TYPE,
                    formType: FORM_TYPE,
                    role: 'shared',
                    period,
                    recordId: [
                        FORM_TYPE,
                        'shared',
                        period
                    ].join(':'),
                    rowKey,
                    rowId: rowKey,
                    componentIndex: rowIndex,
                    taskIndex,
                    baseData,
                    frequency: freq,
                    freq,
                    periodKey,
                    status: next,
                    saved_by: savedBy,
                    savedBy,
                    saved_by_role: String(
                        window.currentUser?.role || ''
                    )
                }
            );

            if (!result?.success) {
                throw new Error(
                    result?.error ||
                    result?.message ||
                    'Housekeeping frequency save failed.'
                );
            }

            currentRecordFound = true;
            currentLastUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                new Date().toISOString();
            currentSavedBy =
                result.savedBy ||
                result.saved_by ||
                savedBy;

            if (period !== getSelectedDate()) return;
            if (result.data?.__frequencyPeriods) {
                frequencyPeriodState = api.applyPendingMaintenanceOccurrences(FORM_TYPE, period,
                    JSON.parse(JSON.stringify(result.data.__frequencyPeriods)));
            }
            updateFrequencySummaryButtons();

            updateAutoSaveStatus(
                'saved',
                formatRecordStatusLine(
                    currentLastUpdated,
                    currentSavedBy
                )
            );

            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            rowKey,
                            componentIndex: rowIndex,
                            taskIndex,
                            frequency: freq,
                            periodKey,
                            source: 'housekeeping-frequency-save'
                        }
                    }
                )
            );
        } catch (error) {
            if (period !== getSelectedDate()) return;
            const pending = api.pendingMaintenanceOccurrences(FORM_TYPE, period).some(change =>
                change.rowKey === rowKey && change.frequency === freq && change.periodKey === periodKey);
            if (!pending && getFrequencyPeriodStatus(rowIndex, taskIndex, freq, periodKey) === next) {
                setFrequencyPeriodStatus(rowIndex, taskIndex, freq, periodKey, current);
            }
            renderFrequencyDialog(rowIndex, taskIndex, freq);
            updateFrequencySummaryButtons();

            console.error(
                'Housekeeping frequency save failed:',
                error
            );

            updateAutoSaveStatus(
                'error',
                error?.message ||
                'Unable to save Housekeeping frequency update.'
            );
        }
    }

    function renderYearField(value, readOnly) {
        const classes = readOnly
            ? 'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed'
            : 'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';
        return `
            <input type="text"
                   value="${value}"
                   ${readOnly ? 'readonly' : ''}
                   ${readOnly ? '' : 'onchange="housekeepingScheduleShared.scheduleAutoSave()"'}
                   class="${classes}"
                   data-housekeeping-key="header:year">
        `;
    }
    function renderStatusCell(value, editable, key) {
        const status = normalizeStatus(value);
        const modeClass = editable
            ? 'housekeeping-status-editable'
            : 'housekeeping-status-locked';
        const clickHandler = editable
            ? `onclick="housekeepingScheduleShared.cycleStatus(this)"`
            : '';
        return `
            <div class="housekeeping-status-cell ${modeClass}"
                 ${clickHandler}
                 title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">
                <input type="hidden"
                       class="housekeeping-status-value"
                       value="${status}"
                       data-housekeeping-key="${key}">
                <span class="housekeeping-status-symbol ${status === 'x' ? 'is-x' : ''}"
                      aria-hidden="true">${getStatusSymbol(status)}</span>
            </div>
        `;
    }
    function cycleStatus(cell) {
        if (!cell || cell.classList.contains('housekeeping-status-locked')) return;
        const input = cell.querySelector('.housekeeping-status-value');
        const symbol = cell.querySelector('.housekeeping-status-symbol');
        if (!input || !symbol) return;
        const current = normalizeStatus(input.value);
        const next = current === ''
            ? 'checked'
            : (current === 'checked' ? 'x' : '');
        input.value = next;
        symbol.textContent = getStatusSymbol(next);
        symbol.classList.toggle('is-x', next === 'x');
        cell.classList.toggle('is-checked', next === 'checked');
        cell.classList.toggle('is-x', next === 'x');
        scheduleAutoSave();
    }
    function getTotalTaskCount(rows) {
        return (Array.isArray(rows) ? rows : []).reduce((sum, row) => {
            if (row?.deleted === true) return sum;
            const visible = (Array.isArray(row?.tasks) ? row.tasks : [])
                .filter((task) => task?.deleted !== true).length;
            return sum + Math.max(1, visible);
        }, 0);
    }

    function renderRows(state, editable) {
        const totalTasks = getTotalTaskCount(state.rows);
        let articleRendered = false;
        let html = '';
        const structureEditable = canManageHousekeepingStructure();
        const structureManager = window.nonITMaintenanceStructureManager;
        let visibleComponentIndex = -1;

        state.rows.forEach((row, componentIndex) => {
            if (row?.deleted === true) return;
            visibleComponentIndex += 1;
            const visibleTasks = (Array.isArray(row?.tasks) ? row.tasks : [])
                .map((task, taskIndex) => ({ task, taskIndex }))
                .filter(({ task }) => task?.deleted !== true);
            if (!visibleTasks.length) {
                visibleTasks.push({ task: { id: '', text: '', checks: {} }, taskIndex: -1 });
            }

            visibleTasks.forEach(({ task, taskIndex }, visibleTaskIndex) => {
                html += `<tr data-housekeeping-row-id="${escapeHtml(task.id || '')}">`;

                if (!articleRendered) {
                    html += `
                        <td rowspan="${Math.max(totalTasks, 1)}" class="border border-black p-2 text-center align-middle font-bold uppercase">
                            HOUSEKEEPING
                        </td>`;
                    articleRendered = true;
                }

                if (visibleTaskIndex === 0) {
                    html += `
                        <td rowspan="${visibleTasks.length}" class="border border-black p-2 text-left align-middle">
                            <div class="flex items-start justify-between gap-2">
                                <span>${escapeHtml(row.component)}</span>
                                ${structureEditable ? structureManager.renderInlineComponentActions(
                                    HOUSEKEEPING_PLAN_ID,
                                    { articleIndex: 0, componentIndex: visibleComponentIndex },
                                    { compact: true, showAddGeneral: true, showAddTask: true }
                                ) : ''}
                            </div>
                        </td>`;
                }

                html += `
                    <td class="border border-black p-2 text-left align-middle">
                        <div class="flex items-start justify-between gap-2">
                            <span>${taskIndex < 0
                                ? '<em class="text-slate-400">No task yet — use + Task on the component.</em>'
                                : escapeHtml(task.text)}</span>
                            ${structureEditable && taskIndex >= 0 ? structureManager.renderInlineTaskActions(
                                HOUSEKEEPING_PLAN_ID,
                                { articleIndex: 0, componentIndex: visibleComponentIndex,
                                    specificIndex: -1, taskIndex: visibleTaskIndex }
                            ) : ''}
                        </div>
                    </td>`;

                if (currentMode === 'user') {
                    if (taskIndex < 0) {
                        html += FREQUENCIES.map(() => '<td class="border border-black p-1 text-center text-slate-400">—</td>').join('');
                        html += '<td colspan="2" class="border border-black p-2 text-center text-slate-400">No task configured</td>';
                    } else {
                        FREQUENCIES.forEach((freq) => {
                            html += `<td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencySummaryButton(componentIndex, taskIndex, freq)}</td>`;
                        });
                        const overall = getOverallSummary(componentIndex, taskIndex);
                        html += `
                        <td class="border border-black p-2 text-center align-middle">
                            <span class="housekeeping-overall-badge ${overall.failed > 0 ? 'housekeeping-overall-danger' : (overall.pending > 0 ? 'housekeeping-overall-warning' : (overall.required > 0 ? 'housekeeping-overall-success' : ''))}">${overall.percent}%</span>
                        </td>
                        <td class="border border-black p-2 text-left align-middle text-[10px] text-slate-500">${overall.failed > 0 ? `${overall.failed} exception(s)` : (overall.pending > 0 ? 'Pending occurrence(s)' : (overall.required > 0 ? 'Completed' : 'No due occurrence'))}</td>`;
                    }
                } else {
                    FREQUENCIES.forEach((freq) => {
                        html += taskIndex < 0
                            ? '<td class="border border-black p-1 text-center text-slate-400">—</td>'
                            : `<td class="border border-black p-0 text-center align-middle">${renderStatusCell(task.checks[freq], editable, `row:${componentIndex}:${taskIndex}:${freq}`)}</td>`;
                    });
                }
                html += '</tr>';
            });
        });

        if (!articleRendered) {
            const colspan = currentMode === 'user' ? 11 : 9;
            html = `<tr><td colspan="${colspan}" class="border border-black p-6 text-center text-slate-500">No active Housekeeping tasks are configured.</td></tr>`;
        }
        return html;
    }

    function renderActions(mode) {
        const printClass =
            mode === 'admin'
                ? 'bg-slate-800 text-white hover:bg-black'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300';
        return `
            <div class="max-w-[1200px] mx-auto flex flex-wrap items-center justify-end gap-3 mt-6 no-print p-4">
                <div class="mr-auto inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                    <i class="fa-solid fa-cloud-arrow-up"></i>
                    <span data-housekeeping-autosave-status>Dedicated-sheet autosave enabled</span>
                </div>
                <button onclick="housekeepingScheduleShared.printForm()"
                        class="${printClass} px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
            </div>
        `;
    }
    function fitScreenForm() {
        const host = document.querySelector('[data-housekeeping-fit-host]');
        const sheet = document.querySelector('[data-housekeeping-fit-sheet]');
        const table = sheet?.querySelector('.housekeeping-print-table');
        if (!host || !sheet || !table) return;
        sheet.style.zoom = '1';
        sheet.style.width = '100%';
        const availableWidth = Math.max(320, host.clientWidth - 2);
        const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);
        let scale = Math.min(1, availableWidth / naturalWidth);
        if (window.innerWidth >= 900) {
            scale = Math.max(scale, 0.82);
        } else {
            scale = 1;
        }
        sheet.style.zoom = String(scale);
        sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';
    }
    function bindScreenFit() {
        if (window.__housekeepingFitHandler) {
            window.removeEventListener('resize', window.__housekeepingFitHandler);
        }
        window.__housekeepingFitHandler = () => {
            window.requestAnimationFrame(() => fitScreenForm());
        };
        window.addEventListener('resize', window.__housekeepingFitHandler);
    }
    function render(mode = 'admin', options = {}) {
        currentMode =
            mode === 'user'
                ? 'user'
                : 'admin';
        registerHousekeepingStructureManager();
        const state =
            loadState();
        // Same behavior as the other maintenance plans:
        // both Admin and User can update the status cells.
        const canEditStatus =
            currentMode === 'admin' ||
            currentMode === 'user';
        // Keep the year read-only on User mode.
        const readOnlyYear =
            currentMode === 'user';
        const isAdmin =
            currentMode === 'admin';
        if (!options.skipInitialize) {
            initialize(
                currentMode
            );
        }
        return `
            <div class="housekeeping-maintenance-shell space-y-5">
                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div class="min-w-0">
                            <div class="mb-1 flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                    <i class="fa-solid fa-broom"></i>
                                    Housekeeping Maintenance
                                </span>
                                <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                    <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                    ${isAdmin ? 'Admin / IT Focal' : 'User'}
                                </span>
                            </div>
                            <h3 class="text-lg font-bold text-slate-900">Housekeeping Maintenance Schedule</h3>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                Monitor housekeeping activities across Daily, Weekly, Monthly, Quarterly, Semi-Annual and Annual frequencies.
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button"
                                    onclick="housekeepingScheduleShared.printForm()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
                                <i class="fa-solid fa-print"></i>
                                Print A4
                            </button>
                            <div class="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-emerald-700">
                                <i class="fa-solid fa-cloud-arrow-up"></i>
                                <span data-housekeeping-autosave-status>Dedicated-sheet autosave enabled</span>
                            </div>
                        </div>
                    </div>
                </section>
                ${renderDateRecordBar()}
                <section class="grid grid-cols-1 gap-3 lg:grid-cols-3 no-print">
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                <i class="fa-solid fa-check-double"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Status Cycle</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Click a D / W / M / Q / S / A summary button to open detailed periods, then mark
                                    <strong class="text-slate-700">blank → ✓ → X → blank</strong>.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <i class="fa-solid fa-list-check"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Housekeeping Scope</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Floors, partitions, doors, ceilings, comfort rooms, waste containers, surroundings, windows and telephone units.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-calendar"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Schedule Year</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    ${isAdmin ? 'Admin may update the schedule year.' : 'The schedule year remains read-only on the User side.'}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>
                <style>
                    [data-housekeeping-autosave-status][data-autosave-status="pending"] { color: #d97706; }
                    [data-housekeeping-autosave-status][data-autosave-status="saving"] { color: #2563eb; }
                    [data-housekeeping-autosave-status][data-autosave-status="saved"] { color: #047857; }
                    [data-housekeeping-autosave-status][data-autosave-status="error"] { color: #dc2626; }
                    .housekeeping-status-cell {
                        width: 100%;
                        min-height: 28px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        user-select: none;
                        cursor: default;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .housekeeping-status-cell.housekeeping-status-editable {
                        cursor: pointer;
                    }
                    .housekeeping-status-cell.housekeeping-status-editable:hover {
                        background: #eff6ff;
                        box-shadow: inset 0 0 0 1px #bfdbfe;
                    }
                    .housekeeping-status-cell.is-checked {
                        background: #ecfdf5 !important;
                    }
                    .housekeeping-status-cell.is-x {
                        background: #fef2f2 !important;
                    }
                    .housekeeping-status-value {
                        display: none !important;
                    }
                    .housekeeping-status-symbol {
                        display: inline-flex;
                        min-width: 18px;
                        min-height: 18px;
                        align-items: center;
                        justify-content: center;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 18px;
                        line-height: 1;
                        font-weight: 800;
                        color: #047857;
                    }
                    .housekeeping-status-symbol.is-x {
                        font-size: 16px;
                        color: #b91c1c;
                    }
                    .housekeeping-progress-button{width:100%;min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px solid #cbd5e1;border-radius:8px;padding:5px 3px;background:#f8fafc;cursor:pointer}
                    .housekeeping-progress-count{font-size:13px;font-weight:900;line-height:1.1}.housekeeping-progress-percent{font-size:8px;font-weight:800;line-height:1.1}
                    .housekeeping-progress-neutral{background:#f8fafc;color:#64748b;border-color:#cbd5e1}.housekeeping-progress-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}.housekeeping-progress-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}.housekeeping-progress-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}
                    .housekeeping-overall-badge{display:inline-flex;min-width:42px;min-height:30px;align-items:center;justify-content:center;border:1px solid #cbd5e1;border-radius:999px;padding:4px 8px;background:#f8fafc;color:#64748b;font-size:10px;font-weight:900}.housekeeping-overall-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}.housekeeping-overall-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}.housekeeping-overall-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}
                    .housekeeping-frequency-drilldown-dialog{width:min(1120px,calc(100vw - 28px));max-width:1120px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.32)}.housekeeping-frequency-drilldown-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
                    .housekeeping-frequency-panel{background:#fff;max-height:min(88vh,900px);overflow:auto}.housekeeping-frequency-header{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid #dbeafe;background:#eff6ff}.housekeeping-frequency-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}.housekeeping-frequency-header h3{margin:4px 0 0;color:#0f172a;font-size:16px;font-weight:900}.housekeeping-frequency-header p:last-child{margin:4px 0 0;color:#64748b;font-size:11px}.housekeeping-frequency-close{width:34px;height:34px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#64748b;font-size:22px;cursor:pointer}
                    .housekeeping-frequency-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 20px 0}.housekeeping-frequency-summary>div{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px}.housekeeping-frequency-summary span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase}.housekeeping-frequency-summary strong{display:block;margin-top:3px;color:#0f172a;font-size:17px;font-weight:900}
                    .housekeeping-frequency-grid{display:grid;grid-template-columns:repeat(7,minmax(92px,1fr));gap:8px;padding:14px 20px 18px}.housekeeping-frequency-period{min-height:108px;border:1px solid #e2e8f0;border-radius:11px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;background:#fff}.housekeeping-frequency-period[data-housekeeping-period-editable="1"]{cursor:pointer}.housekeeping-frequency-period-code{font-size:11px;font-weight:900}.housekeeping-frequency-period-sub{margin-top:1px;font-size:8px;opacity:.7}.housekeeping-frequency-period-symbol{margin-top:12px;font-size:23px;font-weight:900}.housekeeping-frequency-period-label{margin-top:auto;font-size:7px;font-weight:900;text-transform:uppercase;text-align:center}
                    .housekeeping-frequency-period.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}.housekeeping-frequency-period.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}.housekeeping-frequency-period.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}.housekeeping-frequency-period.is-locked,.housekeeping-frequency-period.is-upcoming{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}
                    .housekeeping-frequency-legend{display:flex;flex-wrap:wrap;gap:14px;padding:0 20px 18px;color:#64748b;font-size:9px;font-weight:700}.housekeeping-frequency-note{display:block;width:100%;margin-top:4px;color:#64748b;font-size:10px}
                    @media(max-width:900px){.housekeeping-frequency-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.housekeeping-frequency-grid{grid-template-columns:repeat(4,minmax(84px,1fr))}}@media(max-width:560px){.housekeeping-frequency-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.housekeeping-frequency-summary{grid-template-columns:1fr 1fr}}

                    .housekeeping-signatory-input {
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .housekeeping-signatory-input:hover {
                        background: #f8fafc !important;
                    }
                    .housekeeping-signatory-input:focus {
                        background: #fef9c3 !important;
                        box-shadow: inset 0 0 0 1px #fde68a;
                    }
                    .housekeeping-signatory-designation {
                        margin-top: 4px;
                        font-size: 10px;
                        font-style: italic;
                        color: #64748b;
                    }
                    [data-housekeeping-fit-host] {
                        overflow-x: auto;
                        overflow-y: hidden;
                    }
                    [data-housekeeping-fit-sheet] {
                        transform-origin: top left;
                    }
                    .housekeeping-print-table {
                        min-width: 1180px;
                        table-layout: fixed;
                        border-collapse: collapse;
                    }
                    .housekeeping-print-table th,
                    .housekeeping-print-table td {
                        border-color: #cbd5e1 !important;
                    }
                    .housekeeping-print-table thead th {
                        background: #f8fafc !important;
                        color: #475569;
                        font-weight: 800;
                        letter-spacing: .035em;
                    }
                    .housekeeping-print-table tbody tr:hover > td {
                        background-color: #f8fafc;
                    }
                    @media (max-width: 899px) {
                        [data-housekeeping-fit-sheet] {
                            width: max-content !important;
                            zoom: 1 !important;
                        }
                    }
                    @media print {
                        @page {
                            size: A4 portrait;
                            margin: 8mm;
                        }
                        .housekeeping-status-cell,
                        .housekeeping-status-cell.is-checked,
                        .housekeeping-status-cell.is-x {
                            background: transparent !important;
                            box-shadow: none !important;
                        }
                        .housekeeping-status-symbol,
                        .housekeeping-status-symbol.is-x {
                            color: #000 !important;
                            font-size: 14px !important;
                        }
                        .housekeeping-print-table {
                            font-size: 8px !important;
                        }
                    }
                </style>
                ${canManageHousekeepingStructure() ? `
                    <section class="no-print rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
                        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p class="text-xs font-bold text-emerald-900">Housekeeping Structure Manager</p>
                                <p class="mt-1 text-[11px] leading-5 text-emerald-800/80">Admin may add, edit or retire components and tasks. Changes are saved separately from dated maintenance accomplishments and carry forward to later years.</p>
                            </div>
                            ${window.nonITMaintenanceStructureManager.renderButtons(
                                HOUSEKEEPING_PLAN_ID,
                                { addLabel: 'Add Housekeeping Item', deleteLabel: 'Delete Item' }
                            )}
                        </div>
                    </section>` : ''}
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-housekeeping-fit-host>
                    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p class="text-xs font-bold text-slate-800">Housekeeping Maintenance Worksheet</p>
                            <p class="mt-0.5 text-[11px] text-slate-500">
                                The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                            </p>
                        </div>
                        <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <i class="fa-solid fa-table-columns"></i>
                            Dedicated maintenance form
                        </div>
                    </div>
                    <div class="printable-area bg-white text-black font-sans text-[10px] leading-tight" data-housekeeping-fit-sheet>
                        <div class="housekeeping-print-header px-4 pb-4 pt-6 text-center">
                            <p class="text-xs text-slate-600">Republic of the Philippines</p>
                            <p class="text-xs font-bold uppercase text-slate-900">
                                TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY
                            </p>
                            <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                            <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                            <h2 class="mt-3 text-sm font-black uppercase tracking-wide text-slate-900">
                                HOUSEKEEPING MAINTENANCE SCHEDULE (FOR THE YEAR ${state.header.year})
                            </h2>
                        </div>
                        <div class="housekeeping-print-table-wrap overflow-x-auto">
                            <table class="housekeeping-print-table w-full border-collapse border border-slate-300 bg-white">
                                <thead>
                                    <tr class="text-center font-bold uppercase text-[9px]">
                                        <th class="border p-2 w-24">Articles</th>
                                        <th class="border p-2 w-44">Component</th>
                                        <th class="border p-2">Task</th>
                                        <th colspan="6" class="border p-2">Monitoring Frequency</th>
                                        ${currentMode === 'user'
                                            ? '<th class="border p-2 w-20" rowspan="2">Overall</th><th class="border p-2 w-40" rowspan="2">Monitoring Note</th>'
                                            : ''
                                        }
                                    </tr>
                                    <tr class="text-center font-bold uppercase text-[9px]">
                                        <th class="border p-1"></th>
                                        <th class="border p-1"></th>
                                        <th class="border p-1"></th>
                                        ${FREQUENCY_LABELS.map((label) => `
                                            <th class="border p-1 w-20">${label}</th>
                                        `).join('')}
                                    </tr>
                                </thead>
                                <tbody>
                                    ${renderRows(state, canEditStatus)}
                                </tbody>
                            </table>
                        </div>
                        <div class="housekeeping-print-legend mt-4 flex flex-wrap gap-6 px-4 text-[10px] text-slate-600 no-print">
                            <span><strong class="text-emerald-700">✓</strong> = Accomplished / Inspected / Monitored</span>
                            <span><strong class="text-red-700">X</strong> = Not Accomplished / Not Inspected / Not Monitored</span>
                            <span>Click a D / W / M / Q / S / A cell to cycle: blank → ✓ → X → blank</span>
                        </div>
                        <div class="housekeeping-print-signatures mt-10 grid grid-cols-1 gap-12 px-8 pb-8 md:grid-cols-2 text-xs">
                            <div class="text-center">
                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>
                                <input type="text"
                                       value="${String(state.header.preparedBy || DEFAULT_STATE.header.preparedBy).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-housekeeping-key="header:preparedBy"
                                       oninput="housekeepingScheduleShared.scheduleAutoSave()"
                                       class="housekeeping-signatory-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter prepared by name">
                                <input type="text"
                                       value="${String(state.header.preparedDesignation || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-housekeeping-key="header:preparedDesignation"
                                       oninput="housekeepingScheduleShared.scheduleAutoSave()"
                                       class="housekeeping-signatory-input housekeeping-signatory-designation w-full border-0 bg-transparent text-center outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter designation">
                            </div>
                            <div class="text-center">
                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>
                                <input type="text"
                                       value="${String(state.header.approvedBy || DEFAULT_STATE.header.approvedBy).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-housekeeping-key="header:approvedBy"
                                       oninput="housekeepingScheduleShared.scheduleAutoSave()"
                                       class="housekeeping-signatory-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter approved by name">
                                <input type="text"
                                       value="${String(state.header.approvedDesignation || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-housekeeping-key="header:approvedDesignation"
                                       oninput="housekeepingScheduleShared.scheduleAutoSave()"
                                       class="housekeeping-signatory-input housekeeping-signatory-designation w-full border-0 bg-transparent text-center outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter designation">
                            </div>
                        </div>
                    </div>
                </section>
                <script>
                    setTimeout(function () {
                        if (window.housekeepingScheduleShared) {
                            if (typeof window.housekeepingScheduleShared.bindScreenFit === 'function') {
                                window.housekeepingScheduleShared.bindScreenFit();
                            }
                            if (typeof window.housekeepingScheduleShared.fitScreenForm === 'function') {
                                window.housekeepingScheduleShared.fitScreenForm();
                            }
                        }
                    }, 0);
                <\/script>
            </div>
        `;
    }
    function printForm() {
        const printArea = document.querySelector('.printable-area');
        if (!printArea) {
            alert('Housekeeping Maintenance Schedule is not available for printing.');
            return;
        }
        const printWindow = window.open('', '_blank', 'width=1500,height=900');
        if (!printWindow) {
            alert('Please allow pop-ups so the A4 portrait print preview can open.');
            return;
        }
        const clone = printArea.cloneNode(true);
        window.maintenanceProgress?.restorePrintLayout(clone);
        clone.style.zoom = '1';
        clone.style.width = '100%';
        clone.removeAttribute('data-housekeeping-fit-sheet');
        // Keep the on-screen legend for encoding, but exclude it from the official print copy.
        clone.querySelector('.housekeeping-print-legend')?.remove();
        // Convert the year field into plain print text.
        const sourceYear = printArea.querySelector('[data-housekeeping-key="header:year"]');
        const clonedYear = clone.querySelector('[data-housekeeping-key="header:year"]');
        if (sourceYear && clonedYear) {
            const yearText = clone.ownerDocument.createElement('span');
            yearText.className = 'housekeeping-print-year';
            yearText.textContent = String(sourceYear.value || '').trim();
            clonedYear.replaceWith(yearText);
        }
        // Convert editable signatory inputs to clean printable text.
        const sourceSignatories =
            printArea.querySelectorAll('.housekeeping-signatory-input');
        const clonedSignatories =
            clone.querySelectorAll('.housekeeping-signatory-input');
        sourceSignatories.forEach((sourceField, index) => {
            const targetField = clonedSignatories[index];
            if (!targetField) return;
            const value =
                clone.ownerDocument.createElement('div');
            const key =
                String(sourceField.dataset.housekeepingKey || '');
            const isDesignation =
                key.endsWith('Designation');
            value.className =
                isDesignation
                    ? 'housekeeping-print-signatory-designation'
                    : 'housekeeping-print-signatory-name';
            value.textContent =
                String(sourceField.value || '').trim();
            targetField.replaceWith(value);
        });
        // Synchronize current ✓ / X values in the cloned print copy.
        const sourceStatusInputs = printArea.querySelectorAll('.housekeeping-status-value');
        const clonedStatusInputs = clone.querySelectorAll('.housekeeping-status-value');
        sourceStatusInputs.forEach((sourceInput, index) => {
            const targetInput = clonedStatusInputs[index];
            if (!targetInput) return;
            const status = normalizeStatus(sourceInput.value);
            const wrapper = targetInput.closest('.housekeeping-status-cell');
            const symbol = wrapper?.querySelector('.housekeeping-status-symbol');
            targetInput.value = status;
            if (symbol) {
                symbol.textContent = getStatusSymbol(status);
                symbol.classList.toggle('is-x', status === 'x');
            }
        });
        const styles = `
            * {
                box-sizing: border-box;
            }
            html,
            body {
                margin: 0;
                padding: 0;
                width: 100%;
                background: #ffffff;
                color: #000000;
                font-family: Arial, Helvetica, sans-serif;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            .housekeeping-print-sheet {
                width: 250mm;
                max-width: 250mm;
                margin: 0 auto;
                padding-top: 3mm;
            }
            .printable-area {
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: 0 !important;
                border: 0 !important;
                border-radius: 0 !important;
                box-shadow: none !important;
                background: #ffffff !important;
                color: #000000 !important;
                font-size: 8px !important;
                line-height: 1.12 !important;
            }
            .housekeeping-print-header {
                width: 100% !important;
                margin: 0 auto 5mm !important;
                padding: 0 !important;
                text-align: center !important;
            }
            .housekeeping-print-header p {
                margin: 0.4px 0 !important;
                font-size: 7px !important;
                line-height: 1.08 !important;
            }
            .housekeeping-print-header p:nth-child(2) {
                font-size: 8.5px !important;
                font-weight: 700 !important;
            }
            .housekeeping-print-header h2 {
                margin: 2.5mm 0 0 !important;
                font-size: 12px !important;
                line-height: 1.15 !important;
            }
            .housekeeping-print-year {
                display: inline-block;
                min-width: 24mm;
                text-align: center;
                font-size: 8px;
                font-weight: 700;
                border-bottom: 0.7px solid #000000;
                padding-bottom: 0.6mm;
            }
            .housekeeping-print-table-wrap {
                width: 100% !important;
                margin: 0 auto !important;
                overflow: visible !important;
            }
            .housekeeping-print-table {
                width: 100% !important;
                margin: 0 auto !important;
                table-layout: fixed !important;
                border-collapse: collapse !important;
                border: 1.2px solid #000000 !important;
                font-size: 7.6px !important;
            }
            .housekeeping-print-table thead {
                display: table-header-group;
            }
            .housekeeping-print-table tr {
                break-inside: avoid;
                page-break-inside: avoid;
            }
            .housekeeping-print-table th,
            .housekeeping-print-table td {
                border: 0.65px solid #000000 !important;
                padding: 1.6px 2px !important;
                vertical-align: middle !important;
                line-height: 1.12 !important;
                color: #000000 !important;
                background: #ffffff !important;
                overflow-wrap: break-word !important;
                word-break: normal !important;
            }
            .housekeeping-print-table th {
                text-align: center !important;
                font-size: 6.8px !important;
                font-weight: 700 !important;
                background: #f2f2f2 !important;
            }
            /* Balanced landscape widths */
            .housekeeping-print-table th:nth-child(1),
            .housekeeping-print-table td:nth-child(1) {
                width: 24mm !important;
            }
            .housekeeping-print-table th:nth-child(2),
            .housekeeping-print-table td:nth-child(2) {
                width: 52mm !important;
            }
            .housekeeping-print-table th:nth-child(3),
            .housekeeping-print-table td:nth-child(3) {
                width: 82mm !important;
            }
            .housekeeping-status-value {
                display: none !important;
            }
            .housekeeping-status-cell {
                width: 100% !important;
                min-height: 0 !important;
                height: auto !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
            }
            .housekeeping-status-symbol {
                display: inline-block !important;
                min-width: 0 !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: Arial, Helvetica, sans-serif !important;
                font-size: 10px !important;
                line-height: 1 !important;
                font-weight: 700 !important;
                color: #000000 !important;
            }
            .housekeeping-print-signatures {
                width: 100% !important;
                margin: 8mm auto 0 !important;
                padding: 0 16mm !important;
                display: grid !important;
                grid-template-columns: 1fr 1fr !important;
                column-gap: 30mm !important;
                font-size: 7px !important;
                break-inside: avoid !important;
                page-break-inside: avoid !important;
            }
            .housekeeping-print-signatures > div {
                text-align: center !important;
            }
            .housekeeping-print-signatures > div > p:first-child {
                margin: 0 0 6mm 0 !important;
                text-align: left !important;
                font-size: 7px !important;
                font-style: normal !important;
            }
            .housekeeping-print-signatures .border-b {
                border-bottom: 0 !important;
                padding-bottom: 0 !important;
                font-size: 8.5px !important;
            }
            .housekeeping-print-signatory-name {
                width: 100% !important;
                text-align: center !important;
                font-size: 8.5px !important;
                font-weight: 700 !important;
                text-transform: uppercase !important;
            }
            .housekeeping-print-signatory-designation {
                width: 100% !important;
                margin-top: 1mm !important;
                text-align: center !important;
                font-size: 7px !important;
                font-style: italic !important;
                font-weight: 400 !important;
                text-transform: none !important;
            }
            .housekeeping-print-signatures .italic {
                margin-top: 1mm !important;
                font-size: 7px !important;
            }
            .no-print {
                display: none !important;
            }
        `;
        window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'housekeeping-print-sheet');
    }
    async function save() {
        const state = collectStateFromDom();
        const period = getSelectedDate();
        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';
        const saveStartedAt = new Date().toISOString();

        state.header.year = getSelectedYear();
        state.savedBy = savedBy;
        state.savedAt = saveStartedAt;
        state.__record_meta = {
            ...(state.__record_meta &&
            typeof state.__record_meta === 'object'
                ? state.__record_meta
                : {}),
            savedBy,
            savedAt: saveStartedAt
        };

        if (
            typeof api === 'undefined' ||
            typeof api.post !== 'function'
        ) {
            return {
                success: false,
                synced: false,
                error: 'Housekeeping database API is unavailable.'
            };
        }

        const result = await api.post(
            'saveMaintenanceForm',
            {
                form_type: FORM_TYPE,
                formType: FORM_TYPE,
                form_name: FORM_NAME,
                formName: FORM_NAME,
                role: 'shared',
                period,
                recordId: [
                    FORM_TYPE,
                    'shared',
                    period
                ].join(':'),
                saved_by: savedBy,
                savedBy,
                editBasis: getCachedRecord(period)?.data,
                maintenanceEditSource: 'editor',
                data: state
            }
        );

        if (result?.success) {
            currentRecordFound = true;
            currentLastUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                saveStartedAt;
            currentSavedBy =
                getSavedByFromRecord(result, state) ||
                savedBy;

            state.savedBy = currentSavedBy;
            state.savedAt = currentLastUpdated;
            state.__record_meta = {
                ...(state.__record_meta || {}),
                savedBy: currentSavedBy,
                savedAt: currentLastUpdated
            };

            setCachedRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy
            );

            broadcastHousekeepingAuthoritativeRecord(
                result,
                period,
                currentSavedBy
            );

            try {
                await reconcileHousekeepingFromDatabase(
                    period,
                    { rerender: false }
                );
            } catch (error) {
                console.warn(
                    'Housekeeping manual-save reconciliation failed:',
                    error
                );
            }

            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            source: 'housekeeping-manual-save'
                        }
                    }
                )
            );
        }

        return result;
    }

    /**
     * Apply one GPMP status change    /**
     * Apply one GPMP status change directly to the authoritative
     * Housekeeping Maintenance Schedule record.
     *
     * This is intentionally database-first and uses a nested patch so
     * Admin GPMP does not overwrite unrelated User changes.
     */
    function resolveGpmpPeriodKey(freq, requestedDate, explicitPeriodKey = '') {
        const direct = String(explicitPeriodKey || '').trim();
        if (direct) return direct;

        const date = /^\d{4}-\d{2}-\d{2}$/.test(String(requestedDate || '').trim())
            ? String(requestedDate).trim()
            : getSelectedDate();

        const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return '';

        const year = Number(match[1]);
        const monthIndex = Number(match[2]) - 1;
        const day = Number(match[3]);
        const pad = (n) => String(n).padStart(2, '0');
        const lower = String(freq || '').trim().toLowerCase();

        if (lower === 'd') {
            return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
        }
        if (lower === 'w') {
            const week = Math.min(5, Math.floor((day - 1) / 7) + 1);
            return `${year}-${pad(monthIndex + 1)}-W${week}`;
        }
        if (lower === 'm') {
            return `${year}-M${pad(monthIndex + 1)}`;
        }
        if (lower === 'q') {
            return `${year}-Q${Math.floor(monthIndex / 3) + 1}`;
        }
        if (lower === 's') {
            return `${year}-S${monthIndex < 6 ? 1 : 2}`;
        }
        if (lower === 'a') {
            return `${year}-CY`;
        }

        return '';
    }

    async function applyGpmpStatusUpdate(update = {}) {
        let componentIndex = Number(update.componentIndex);
        let taskIndex = Number(update.taskIndex);
        const requestedRowId = String(update.rowId || update.row_id || update.taskId || update.task_id || '').trim();

        if (requestedRowId) {
            const currentState = loadState();
            const located = getTaskLocationById(currentState, requestedRowId);
            if (located) {
                componentIndex = located.componentIndex;
                taskIndex = located.taskIndex;
            }
        }
        const freq = String(update.freq || '').trim().toLowerCase();
        const status = normalizeStatus(update.status);
        const requestedDate = String(update.date || update.period || '').trim();
        const period = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ? requestedDate
            : getSelectedDate();
        const periodKey = resolveGpmpPeriodKey(
            freq,
            period,
            update.periodKey || update.period_key || ''
        );

        if (
            !Number.isInteger(componentIndex) ||
            componentIndex < 0 ||
            !Number.isInteger(taskIndex) ||
            taskIndex < 0 ||
            !FREQUENCIES.includes(freq)
        ) {
            return {
                success: false,
                synced: false,
                error: 'Invalid Housekeeping GPMP status target.'
            };
        }

        if (!periodKey) {
            return {
                success: false,
                synced: false,
                error: 'Housekeeping GPMP period key is required.'
            };
        }

        if (
            typeof api === 'undefined' ||
            typeof api.post !== 'function'
        ) {
            return {
                success: false,
                synced: false,
                error: 'Housekeeping database API is unavailable.'
            };
        }

        const currentStateForRow = loadState();
        const targetTask = currentStateForRow.rows?.[componentIndex]?.tasks?.[taskIndex];
        const stableRowId = String(targetTask?.id || requestedRowId || '').trim() || `hk-${componentIndex}-${taskIndex}`;
        const rowKey = stableRowId;
        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';

        /*
         * PASS 96:
         * Always send a normalized full Housekeeping state with an occurrence
         * save. This lets the append-only backend repair an older partial
         * occurrence event that has __frequencyPeriods but no rows[].
         */
        let baseState = null;
        try {
            const current = await fetchHousekeepingRecordFromDatabase(period);
            const source = (
                current?.success &&
                current?.found &&
                current?.data &&
                typeof current.data === 'object'
            )
                ? (
                    current.data.data &&
                    typeof current.data.data === 'object' &&
                    !Array.isArray(current.data.data)
                        ? current.data.data
                        : current.data
                )
                : null;

            baseState = applyEffectiveHousekeepingStructure(
                normalizeLoadedState(source || loadState()), period);
        } catch (error) {
            console.warn(
                'Housekeeping occurrence base-state refresh failed:',
                error
            );
            baseState = applyEffectiveHousekeepingStructure(
                normalizeLoadedState(loadState()), period);
        }

        baseState.__frequencyPeriods =
            JSON.parse(JSON.stringify(
                frequencyPeriodState ||
                baseState.__frequencyPeriods ||
                {}
            ));

        const result = await api.post(
            'saveITMaintenanceFrequencyPeriod',
            {
                form_type: FORM_TYPE,
                formType: FORM_TYPE,
                role: 'shared',
                period,
                recordId: [
                    FORM_TYPE,
                    'shared',
                    period
                ].join(':'),
                rowKey,
                rowId: stableRowId,
                componentIndex,
                taskIndex,
                baseData: baseState,
                frequency: freq,
                freq,
                periodKey,
                status,
                saved_by: savedBy,
                savedBy,
                saved_by_role: String(
                    window.currentUser?.role || ''
                )
            }
        );

        if (result?.success) {
            currentRecordFound = true;
            currentLastUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                new Date().toISOString();
            currentSavedBy =
                result.savedBy ||
                result.saved_by ||
                savedBy;

            broadcastHousekeepingAuthoritativeRecord(
                result,
                period,
                currentSavedBy
            );

            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            rowKey,
                            rowId: stableRowId,
                            componentIndex,
                            taskIndex,
                            frequency: freq,
                            periodKey,
                            source: 'housekeeping-admin-override'
                        }
                    }
                )
            );
        }

        if (result?.success) {
            /*
             * PASS 99:
             * The POST response is authoritative. Update the in-memory
             * Housekeeping state directly from that response and do not issue
             * another GET immediately after the save.
             */
            currentRecordFound = true;
            currentLastUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                new Date().toISOString();

            currentSavedBy =
                result.savedBy ||
                result.saved_by ||
                savedBy;

            const rawResultData =
                result?.data &&
                typeof result.data === 'object' &&
                !Array.isArray(result.data)
                    ? result.data
                    : null;

            const resultState =
                rawResultData?.data &&
                typeof rawResultData.data === 'object' &&
                !Array.isArray(rawResultData.data)
                    ? rawResultData.data
                    : rawResultData;

            const authoritative =
                applyEffectiveHousekeepingStructure(
                    normalizeLoadedState(resultState || baseState || loadState()), period
                );

            if (
                authoritative?.rows?.[componentIndex]
                    ?.tasks?.[taskIndex]
            ) {
                authoritative.rows[componentIndex]
                    .tasks[taskIndex]
                    .checks[freq] = status;
            }

            setFrequencyPeriodStatus(
                componentIndex,
                taskIndex,
                freq,
                periodKey,
                status
            );

            authoritative.__frequencyPeriods =
                JSON.parse(JSON.stringify(
                    frequencyPeriodState || {}
                ));

            saveState(authoritative);

            setCachedRecord(
                period,
                authoritative,
                currentLastUpdated,
                currentSavedBy
            );

            broadcastHousekeepingAuthoritativeRecord(
                {
                    ...result,
                    success: true,
                    data: authoritative,
                    savedBy: currentSavedBy,
                    lastUpdated: currentLastUpdated
                },
                period,
                currentSavedBy
            );

            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            rowKey,
                            rowId: stableRowId,
                            componentIndex,
                            taskIndex,
                            frequency: freq,
                            periodKey,
                            status,
                            record: {
                                formType: FORM_TYPE,
                                role: 'shared',
                                period,
                                savedBy: currentSavedBy,
                                lastUpdated: currentLastUpdated,
                                data: authoritative
                            },
                            source: 'housekeeping-admin-override'
                        }
                    }
                )
            );
        }

        return result;
    }

    function getGpmpArticleDefinition() {
        const source = normalizeLoadedState(loadState());
        const occurrenceSource = (
            source?.__frequencyPeriods &&
            typeof source.__frequencyPeriods === 'object' &&
            !Array.isArray(source.__frequencyPeriods)
        ) ? source.__frequencyPeriods : (frequencyPeriodState && typeof frequencyPeriodState === 'object' ? frequencyPeriodState : {});

        const rows = [];
        (Array.isArray(source?.rows) ? source.rows : []).forEach((row, componentIndex) => {
            if (row?.deleted === true) return;
            (Array.isArray(row?.tasks) ? row.tasks : []).forEach((task, taskIndex) => {
                if (task?.deleted === true) return;
                const checks = FREQUENCIES.reduce((bucket, freq) => {
                    const values = occurrenceSource?.[componentIndex]?.[taskIndex]?.[freq];
                    bucket[freq] = values && typeof values === 'object' && !Array.isArray(values)
                        ? JSON.parse(JSON.stringify(values))
                        : {};
                    return bucket;
                }, {});
                rows.push({
                    id: String(task?.id || `housekeeping_${componentIndex}_${taskIndex}`),
                    rowId: String(task?.id || `housekeeping_${componentIndex}_${taskIndex}`),
                    article: 'HOUSEKEEPING',
                    component: String(row?.component || '').trim(),
                    task: String(task?.text || '').trim(),
                    text: String(task?.text || '').trim(),
                    componentIndex,
                    taskIndex,
                    checks
                });
            });
        });

        return {
            key: 'housekeeping_pm',
            article: 'HOUSEKEEPING',
            title: 'Housekeeping Maintenance Schedule',
            formType: FORM_TYPE,
            year: source?.header?.year || getSelectedYear(),
            rows
        };
    }

    function getDefaultGpmpArticleDefinition() {
        const source = applyEffectiveHousekeepingStructure(cloneDefaultState());
        source.header.year = getSelectedYear();
        ensureStableStructure(source);
        const rows = [];
        source.rows.forEach((row, componentIndex) => {
            if (row?.deleted === true) return;
            row.tasks.forEach((task, taskIndex) => {
                if (task?.deleted === true) return;
                rows.push({
                    id: String(task?.id || `housekeeping_${componentIndex}_${taskIndex}`),
                    rowId: String(task?.id || `housekeeping_${componentIndex}_${taskIndex}`),
                    article: 'HOUSEKEEPING',
                    component: row.component,
                    task: task.text,
                    text: task.text,
                    componentIndex,
                    taskIndex,
                    checks: { ...task.checks }
                });
            });
        });
        return {
            key: 'housekeeping_pm',
            article: 'HOUSEKEEPING',
            title: 'Housekeeping Maintenance Schedule',
            formType: FORM_TYPE,
            year: source.header.year,
            rows
        };
    }

    async function refreshCurrentDateFromDatabase() {
        return loadDate(
            getSelectedDate(),
            currentMode,
            { force: true, rerender: true }
        );
    }

    function isHousekeepingFormOpen() {
        const adminSelector =
            document.getElementById('maintenance-form-selector');
        const userSelector =
            document.getElementById('user-maintenance-selector');
        const legacySelector =
            document.getElementById('form-selector');

        const selected = String(
            adminSelector?.value ||
            userSelector?.value ||
            legacySelector?.value ||
            ''
        ).trim();

        return (
            selected === 'housekeeping_pm' ||
            selected === 'housekeeping' ||
            !!document.querySelector('.housekeeping-maintenance-shell')
        );
    }

    if (
        typeof window !== 'undefined' &&
        !window.__itsmHousekeepingDatabaseRefreshBound
    ) {
        window.__itsmHousekeepingDatabaseRefreshBound = true;

        let housekeepingRemoteRefreshTimer = 0;
        let housekeepingRemoteRefreshRunning = false;
        let housekeepingRemoteRefreshQueued = false;

        const eventMatchesHousekeeping = (event) => {
            const detail = event?.detail || {};
            if (String(detail.source || '').startsWith('housekeeping-structure-')) return false;
            const record =
                detail?.record ||
                detail?.data ||
                {};

            const formType = String(
                record?.formType ||
                record?.form_type ||
                detail?.formType ||
                detail?.form_type ||
                ''
            ).trim();

            if (
                formType &&
                formType !== FORM_TYPE
            ) return false;

            const period = String(
                record?.period ||
                detail?.period ||
                ''
            ).trim();

            if (
                period &&
                period !== getSelectedDate()
            ) return false;

            return true;
        };

        const runAuthoritativeHousekeepingRefresh =
            async () => {
                if (housekeepingRemoteRefreshRunning) {
                    housekeepingRemoteRefreshQueued = true;
                    return;
                }

                housekeepingRemoteRefreshRunning = true;

                try {
                    await reconcileHousekeepingFromDatabase(
                        getSelectedDate(),
                        { rerender: true }
                    );
                } catch (error) {
                    console.error(
                        'Housekeeping Admin/User synchronization failed:',
                        error
                    );
                } finally {
                    housekeepingRemoteRefreshRunning = false;

                    if (housekeepingRemoteRefreshQueued) {
                        housekeepingRemoteRefreshQueued = false;
                        window.setTimeout(
                            runAuthoritativeHousekeepingRefresh,
                            120
                        );
                    }
                }
            };

        const scheduleAuthoritativeHousekeepingRefresh =
            (event) => {
                if (!eventMatchesHousekeeping(event)) return;

                if (housekeepingRemoteRefreshTimer) {
                    window.clearTimeout(
                        housekeepingRemoteRefreshTimer
                    );
                }

                housekeepingRemoteRefreshTimer =
                    window.setTimeout(() => {
                        housekeepingRemoteRefreshTimer = 0;
                        runAuthoritativeHousekeepingRefresh();
                    }, 180);
            };

        window.addEventListener(
            'maintenancecloud:remote-record',
            scheduleAuthoritativeHousekeepingRefresh
        );

        window.addEventListener(
            'itsm:maintenance-refresh',
            scheduleAuthoritativeHousekeepingRefresh
        );

        window.addEventListener('focus', () => {
            if (isHousekeepingFormOpen()) {
                runAuthoritativeHousekeepingRefresh();
            }
        });

        document.addEventListener(
            'visibilitychange',
            () => {
                if (
                    !document.hidden &&
                    isHousekeepingFormOpen()
                ) {
                    runAuthoritativeHousekeepingRefresh();
                }
            }
        );
    }

    registerHousekeepingStructureManager();
    ensureHousekeepingStructurePolling();
    window.setTimeout(() => {
        refreshHousekeepingStructureRecords({ force: true, rerender: false }).catch(error =>
            console.warn('[Housekeeping] Initial master structure load deferred:', error));
    }, 0);

    return {
        version: MODULE_VERSION,
        render,
        save,
        printForm,
        cycleStatus,
        fitScreenForm,
        bindScreenFit,
        initialize,
        loadDate,
        refreshCurrentDateFromDatabase,
        getSelectedDate,
        renderDateRecordBar,
        scheduleAutoSave,
        openFrequencyDrilldown,
        closeFrequencyDrilldown,
        cycleFrequencyPeriod,
        updateFrequencySummaryButtons,
        applyGpmpStatusUpdate,
        getFrequencyPeriods,
        resolveGpmpPeriodKey,
        getGpmpArticleDefinition,
        getDefaultGpmpArticleDefinition,
        canManageHousekeepingStructure,
        addTask,
        editTask,
        addComponent,
        editComponent,
        deleteTask,
        deleteComponent,
        registerStructureManager: registerHousekeepingStructureManager,
        refreshStructureRecords: refreshHousekeepingStructureRecords
    };
})();
