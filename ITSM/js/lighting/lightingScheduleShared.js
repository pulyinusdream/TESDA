
window.lightingScheduleShared = (() => {
    const STORAGE_KEY = 'itsm_form_lighting_schedule';
    const DATE_KEY = 'itsm_form_lighting_schedule:selected_date';
    const RECORDS_KEY = 'itsm_form_lighting_schedule:records';
    const FORM_TYPE = 'lighting_pm_schedule';
    const FORM_NAME = 'Lighting PM Schedule';
    const MODULE_VERSION = 'lighting-nonit-year-effective-structure-pass139';
    const recordMemoryCache = new Map();
    const FREQUENCIES = ['d', 'w', 'm', 'q', 's', 'a'];
    let currentDate = '';
    let currentLastUpdated = '';
    let currentSavedBy = '';
    let currentRecordFound = false;
    let currentMode = 'admin';
    let loadSequence = 0;
    let lightingStructureState = null;
    let lightingStructurePeriod = '';
    let lightingStructureSnapshots = new Map();
    let lightingStructureReady = false;
    let lightingStructurePending = null;
    let lightingStructureSignature = '';
    let lightingStructureLastChecked = 0;
    let lightingStructurePollingStarted = false;
    const DEFAULT_STATE={header:{year:String(new Date().getFullYear()),preparedBy:'LAURENCE R. ARIMADO',preparedDesignation:'IT Focal',approvedBy:'MARIA BELLBA B. ATIENZA',approvedDesignation:'Supervising TESDS'},
        rows: [
            {
                id: 'lighting_001',
                component: 'Luminaries and Lamps',
                task: 'Wiping and Cleaning',
                checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
                __deleted: false
            },
            {
                id: 'lighting_002',
                component: 'Line Voltage',
                task: 'Check and test using Multi-tester',
                checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
                __deleted: false
            },
            {
                id: 'lighting_003',
                component: 'Convenient Outlet/Switches',
                task: 'Check and test using Multi-tester',
                checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
                __deleted: false
            },
            {
                id: 'lighting_004',
                component: 'Starter and Ballast',
                task: 'Check and test using Multi-tester',
                checks: { d: '', w: '', m: '', q: '', s: '', a: '' },
                __deleted: false
            }
        ]
    };
    function groupLightingRowEntries(entries) {
        const groups = new Map();
        (entries || []).forEach(entry => {
            const key = String(entry?.row?.component || '').trim().toUpperCase();
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(entry);
        });
        return Array.from(groups.values()).flat();
    }

    function groupLightingStructureRows(rows) {
        return groupLightingRowEntries((rows || []).map(row => ({ row })))
            .map(entry => entry.row);
    }

    function getEffectiveLightingStructure(year) {
        const target = Number(year) || 0;
        let result = null;
        lightingStructureSnapshots.forEach(snapshot => {
            if (snapshot.year <= target && (!result || snapshot.year > result.year)) {
                result = snapshot;
            }
        });
        return result;
    }

    function applyEffectiveLightingStructure(state, period = getSelectedDate()) {
        const year = Number(String(period || '').slice(0, 4));
        const snapshot = getEffectiveLightingStructure(year);
        if (!snapshot || !state) return state;
        const previousById = new Map((state.rows || [])
            .map(row => [String(row?.id || ''), row]));
        state.rows = snapshot.rows.map(row => {
            const previous = previousById.get(String(row?.id || ''));
            return {
                ...row,
                // Statuses belong to the dated record, not the master structure.
                checks: FREQUENCIES.reduce((checks, freq) => {
                    checks[freq] = normalizeStatus(previous?.checks?.[freq]);
                    return checks;
                }, {})
            };
        });
        return state;
    }

    async function refreshLightingStructureRecords(options = {}) {
        if (lightingStructurePending) return lightingStructurePending;
        if (!options.force && lightingStructureReady &&
            Date.now() - lightingStructureLastChecked < 5000) {
            return { success: true, changed: false };
        }
        const getter = typeof api !== 'undefined' ? (api.getSilent || api.get) : null;
        if (typeof getter !== 'function') {
            lightingStructureReady = false;
            throw new Error('Lighting structure database API is unavailable.');
        }
        lightingStructurePending = (async () => {
            const result = await getter.call(api, 'getMaintenanceForms', [
                `&formType=${encodeURIComponent(FORM_TYPE)}`,
                '&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
                `&_=${Date.now()}`
            ].join(''));
            if (!result?.success || !Array.isArray(result.records)) {
                throw new Error(result?.message || result?.error ||
                    'Unable to load Lighting master structure.');
            }
            const next = new Map();
            result.records.forEach(record => {
                const match = /^STRUCTURE-(\d{4})$/.exec(String(record?.period || ''));
                const raw = record?.data?.data && typeof record.data.data === 'object'
                    ? record.data.data : record?.data;
                const rows = raw?.plan?.[0]?.rows;
                if (!match || !Array.isArray(rows)) return;
                const year = Number(match[1]);
                next.set(year, {
                    year,
                    revision: Number(raw?.__structure_meta?.revision) || 0,
                    rows: groupLightingStructureRows(rows.map(row => ({
                        id: String(row?.id || ''),
                        component: String(row?.component || ''),
                        task: String(row?.task || ''),
                        __deleted: row?.__deleted === true,
                        __deletedAt: String(row?.__deletedAt || '')
                    })))
                });
            });
            const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
            const changed = signature !== lightingStructureSignature;
            lightingStructureSnapshots = next;
            lightingStructureSignature = signature;
            lightingStructureReady = true;
            lightingStructureLastChecked = Date.now();
            if (changed && options.rerender !== false &&
                document.querySelector('.lighting-maintenance-shell')) {
                const current = collectStateFromDom();
                applyEffectiveLightingStructure(current, getSelectedDate());
                saveState(current);
                rerenderCurrentForm(currentMode);
            }
            if (changed && options.rerender !== false) {
                window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
                    detail: { planId: 'lighting_pm', formType: FORM_TYPE,
                        source: 'lighting-structure-remote' }
                }));
            }
            return { success: true, changed };
        })();
        try {
            return await lightingStructurePending;
        } catch (error) {
            lightingStructureReady = false;
            throw error;
        } finally {
            lightingStructurePending = null;
        }
    }

    function ensureLightingStructurePolling() {
        if (lightingStructurePollingStarted) return;
        lightingStructurePollingStarted = true;
        const refreshIfVisible = () => {
            if (document.visibilityState === 'hidden') return;
            refreshLightingStructureRecords({ force: true }).catch(error =>
                console.warn('[Lighting] Structure refresh deferred:', error));
        };
        window.addEventListener('focus', refreshIfVisible);
        window.setInterval(refreshIfVisible, 30000);
    }

    function isLightingStructureDeleted(row) {
        return !!(
            row &&
            typeof row === 'object' &&
            row.__deleted === true
        );
    }

    function getLightingStructureState() {
        const period = getSelectedDate();

        if (
            lightingStructureState &&
            lightingStructurePeriod === period
        ) {
            return lightingStructureState;
        }

        const cached = getCachedRecord(period);

        if (
            cached?.data &&
            typeof cached.data === 'object'
        ) {
            lightingStructureState =
                applyEffectiveLightingStructure(normalizeLoadedState(cached.data), period);
        } else {
            lightingStructureState =
                cloneDefaultState();

            lightingStructureState.header.year =
                String(
                    new Date(
                        period + 'T00:00:00'
                    ).getFullYear()
                );
            applyEffectiveLightingStructure(lightingStructureState, period);
        }

        lightingStructurePeriod = period;

        return lightingStructureState;
    }

    function syncLightingStructureState(state) {
        lightingStructureState =
            normalizeLoadedState(state);

        lightingStructurePeriod =
            getSelectedDate();

        return lightingStructureState;
    }

    function getNextLightingRowId() {
        let max = 0;

        const inspectRows = rows => {
            (rows || []).forEach(row => {
                const match =
                    String(row?.id || '')
                        .match(/^lighting_(\d+)$/i);

                if (!match) return;

                max = Math.max(
                    max,
                    Number(match[1]) || 0
                );
            });
        };

        inspectRows(DEFAULT_STATE.rows);
        inspectRows(
            getLightingStructureState()?.rows
        );

        return `lighting_${String(max + 1).padStart(3, '0')}`;
    }

    function createLightingRow(
        component,
        task = ''
    ) {
        return {
            id:
                getNextLightingRowId(),
            component:
                String(component || '').trim(),
            task:
                String(task || '').trim(),
            checks: {
                d: '',
                w: '',
                m: '',
                q: '',
                s: '',
                a: ''
            },
            __deleted:
                false
        };
    }

    function getLightingStructurePlan() {
        const state =
            getLightingStructureState();

        return [{
            article:
                'LIGHTING SYSTEM',
            rows:
                Array.isArray(state?.rows)
                    ? state.rows
                    : []
        }];
    }

    function getLightingStructureAdapter() {
        return {
            getArticles(plan) {
                return Array.isArray(plan)
                    ? plan
                    : [];
            },

            getArticleLabel(article) {
                return String(
                    article?.article ||
                    'LIGHTING SYSTEM'
                ).trim();
            },

            getComponents(article) {
                const rows =
                    Array.isArray(article?.rows)
                        ? article.rows
                        : [];

                const groups = [];
                const byName = new Map();

                rows.forEach(
                    (row, rowIndex) => {
                        if (
                            isLightingStructureDeleted(
                                row
                            )
                        ) {
                            return;
                        }

                        const label =
                            String(
                                row?.component || ''
                            ).trim();

                        if (!label) return;

                        const key =
                            label.toUpperCase();

                        let group =
                            byName.get(key);

                        if (!group) {
                            group = {
                                __lightingComponentGroup:
                                    true,
                                name:
                                    label,
                                rows: [],
                                allRows:
                                    rows
                            };

                            byName.set(
                                key,
                                group
                            );

                            groups.push(group);
                        }

                        group.rows.push({
                            row,
                            rowIndex
                        });
                    }
                );

                return groups;
            },

            getComponentLabel(component) {
                return String(
                    component?.name || ''
                ).trim();
            },

            setComponentLabel(component, value) {
                const label = String(value || '').trim();
                if (!label || !Array.isArray(component?.rows)) return false;
                component.rows.forEach(({ row }) => {
                    if (row && !isLightingStructureDeleted(row)) {
                        row.component = label;
                    }
                });
                component.name = label;
                return true;
            },

            getSpecifics(component) {
                return [{
                    __lightingSpecificPlaceholder:
                        true,
                    componentGroup:
                        component,
                    name:
                        'Maintenance Tasks'
                }];
            },

            getSpecificLabel(specific) {
                return String(
                    specific?.name ||
                    'Maintenance Tasks'
                );
            },

            getTasks(specific) {
                const group =
                    specific?.componentGroup ||
                    (specific?.__lightingComponentGroup ? specific : null);

                if (
                    !group ||
                    !Array.isArray(group.rows)
                ) {
                    return [];
                }

                return group.rows
                    .filter(
                        ({ row }) =>
                            !isLightingStructureDeleted(
                                row
                            ) &&
                            String(
                                row?.task || ''
                            ).trim()
                    )
                    .map(
                        ({
                            row,
                            rowIndex
                        }) => ({
                            __lightingTaskRow:
                                row,
                            __lightingTaskRowIndex:
                                rowIndex,
                            text:
                                String(
                                    row?.task || ''
                                ).trim()
                        })
                    );
            },

            getTaskLabel(task) {
                return String(
                    task?.text || ''
                ).trim();
            },

            setTaskLabel(task, value) {
                const row = task?.__lightingTaskRow;
                const label = String(value || '').trim();
                if (!row || isLightingStructureDeleted(row) || !label) return false;
                row.task = label;
                task.text = label;
                return true;
            },

            addArticle() {
                return null;
            },

            addComponent(
                article,
                label
            ) {
                if (
                    !article ||
                    !Array.isArray(
                        article.rows
                    )
                ) {
                    return null;
                }

                const normalizedLabel =
                    String(label || '').trim();

                if (!normalizedLabel) {
                    return null;
                }

                const duplicate =
                    article.rows.some(
                        row =>
                            !isLightingStructureDeleted(
                                row
                            ) &&
                            String(
                                row?.component || ''
                            )
                                .trim()
                                .toUpperCase() ===
                            normalizedLabel
                                .toUpperCase()
                    );

                if (duplicate) {
                    return null;
                }

                const row =
                    createLightingRow(
                        normalizedLabel,
                        ''
                    );

                article.rows.push(row);

                return {
                    __lightingComponentGroup:
                        true,
                    name:
                        normalizedLabel,
                    rows: [{
                        row,
                        rowIndex:
                            article.rows.length - 1
                    }],
                    allRows:
                        article.rows
                };
            },

            addSpecific() {
                return null;
            },

            addTask(
                specific,
                label
            ) {
                const group =
                    specific?.componentGroup ||
                    (specific?.__lightingComponentGroup ? specific : null);

                if (
                    !group ||
                    !Array.isArray(
                        group.allRows
                    )
                ) {
                    return null;
                }

                const normalizedLabel =
                    String(label || '').trim();

                if (!normalizedLabel) {
                    return null;
                }

                const blankRow =
                    group.rows
                        ?.map(
                            entry =>
                                entry?.row
                        )
                        .find(
                            row =>
                                row &&
                                !isLightingStructureDeleted(
                                    row
                                ) &&
                                !String(
                                    row.task || ''
                                ).trim()
                        );

                if (blankRow) {
                    blankRow.task =
                        normalizedLabel;

                    return {
                        __lightingTaskRow:
                            blankRow,
                        text:
                            normalizedLabel
                    };
                }

                const row =
                    createLightingRow(
                        group.name,
                        normalizedLabel
                    );

                const lastIndex = group.allRows.reduce((index, item, position) =>
                    String(item?.component || '').trim().toUpperCase() ===
                    group.name.trim().toUpperCase() ? position : index, -1);
                group.allRows.splice(lastIndex + 1, 0, row);

                return {
                    __lightingTaskRow:
                        row,
                    text:
                        normalizedLabel
                };
            },

            deleteArticle() {
                return false;
            },

            deleteComponent(
                component
            ) {
                if (
                    !component ||
                    !Array.isArray(
                        component.rows
                    )
                ) {
                    return false;
                }

                let changed = false;

                component.rows.forEach(
                    ({ row }) => {
                        if (
                            !row ||
                            isLightingStructureDeleted(
                                row
                            )
                        ) {
                            return;
                        }

                        row.__deleted = true;
                        row.__deletedAt =
                            new Date()
                                .toISOString();

                        changed = true;
                    }
                );

                return changed;
            },

            deleteSpecific() {
                return false;
            },

            deleteTask(task) {
                const row =
                    task?.__lightingTaskRow;

                if (
                    !row ||
                    isLightingStructureDeleted(
                        row
                    )
                ) {
                    return false;
                }

                row.__deleted = true;
                row.__deletedAt =
                    new Date()
                        .toISOString();

                return true;
            }
        };
    }

    async function persistLightingStructureLegacy({
        plan
    } = {}) {
        const article =
            Array.isArray(plan)
                ? plan[0]
                : null;

        if (
            !article ||
            !Array.isArray(article.rows)
        ) {
            throw new Error(
                'Lighting maintenance structure is unavailable.'
            );
        }

        const period =
            getSelectedDate();

        const state =
            normalizeLoadedState(
                getLightingStructureState()
            );

        state.rows =
            article.rows.map(
                row => ({
                    id:
                        String(
                            row?.id || ''
                        ).trim() ||
                        getNextLightingRowId(),
                    component:
                        String(
                            row?.component || ''
                        ),
                    task:
                        String(
                            row?.task || ''
                        ),
                    checks:
                        FREQUENCIES.reduce(
                            (out, freq) => {
                                out[freq] =
                                    normalizeStatus(
                                        row?.checks?.[
                                            freq
                                        ]
                                    );

                                return out;
                            },
                            {}
                        ),
                    __deleted:
                        row?.__deleted ===
                        true,
                    __deletedAt:
                        String(
                            row?.__deletedAt ||
                            ''
                        )
                })
            );

        state.header.year =
            String(
                new Date(
                    period + 'T00:00:00'
                ).getFullYear()
            );

        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';

        const savedAt =
            new Date().toISOString();

        state.__record_meta = {
            ...(
                state.__record_meta &&
                typeof state.__record_meta ===
                    'object'
                    ? state.__record_meta
                    : {}
            ),
            savedBy,
            savedAt
        };

        syncLightingStructureState(
            state
        );

        saveState(state);

        if (
            typeof api === 'undefined' ||
            typeof api.post !== 'function'
        ) {
            console.warn(
                'Lighting structure was updated locally, but the database API is unavailable.'
            );

            return {
                success: false,
                synced: false,
                localOnly: true
            };
        }

        const result =
            await api.post(
                'saveMaintenanceForm',
                {
                    form_type:
                        FORM_TYPE,
                    formType:
                        FORM_TYPE,
                    form_name:
                        FORM_NAME,
                    formName:
                        FORM_NAME,
                    role:
                        'shared',
                    period,
                    recordId: [
                        FORM_TYPE,
                        'shared',
                        period
                    ].join(':'),
                    saved_by:
                        savedBy,
                    savedBy,
                    data:
                        state
                }
            );

        if (!result?.success) {
            throw new Error(
                result?.error ||
                result?.message ||
                'Unable to save the Lighting maintenance structure.'
            );
        }

        currentRecordFound =
            true;

        currentLastUpdated =
            result.lastUpdated ||
            result.updated_at ||
            result.updatedAt ||
            savedAt;

        currentSavedBy =
            getSavedByFromRecord(
                result,
                state
            ) || savedBy;

        state.__record_meta = {
            ...(state.__record_meta || {}),
            savedBy:
                currentSavedBy,
            savedAt:
                currentLastUpdated
        };

        syncLightingStructureState(
            state
        );

        saveState(state);

        setCachedRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy
        );

        publishLightingAuthoritativeRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy,
            result,
            'lighting-structure-save'
        );

        return result;
    }

    async function persistLightingStructure({ plan } = {}) {
        const article = Array.isArray(plan) ? plan[0] : null;
        if (!Array.isArray(article?.rows)) {
            throw new Error('Lighting master structure is unavailable.');
        }
        if (!lightingStructureReady) {
            throw new Error('Lighting master structure is still loading. Please try again.');
        }
        if (typeof api === 'undefined' || typeof api.post !== 'function') {
            throw new Error('Lighting structure database API is unavailable.');
        }
        const period = getSelectedDate();
        const effectiveYear = Number(period.slice(0, 4));
        if (!Number.isInteger(effectiveYear) || effectiveYear < 2026) {
            throw new Error('Lighting structures before 2026 cannot be edited.');
        }
        const rows = groupLightingStructureRows(article.rows.map(row => ({
            id: String(row?.id || '').trim(),
            component: String(row?.component || ''),
            task: String(row?.task || ''),
            __deleted: row?.__deleted === true,
            __deletedAt: String(row?.__deletedAt || '')
        })));
        const existing = lightingStructureSnapshots.get(effectiveYear);
        const expectedRevision = Number(existing?.revision) || 0;
        const savedBy = getCurrentSaverName() || 'Admin / IT Focal';
        const structurePeriod = `STRUCTURE-${effectiveYear}`;
        let result;
        try {
            result = await api.post('saveMaintenanceForm', {
                form_type: FORM_TYPE,
                formType: FORM_TYPE,
                form_name: FORM_NAME,
                formName: FORM_NAME,
                role: 'structure',
                period: structurePeriod,
                recordId: [FORM_TYPE, 'structure', structurePeriod].join(':'),
                saved_by: savedBy,
                savedBy,
                saved_by_role: window.currentUser?.role || 'IT Focal',
                expectedStructureRevision: expectedRevision,
                data: {
                    effectiveYear,
                    plan: [{ article: 'LIGHTING SYSTEM', rows }],
                    __structure_meta: {
                        revision: expectedRevision,
                        effectiveYear,
                        savedBy,
                        savedAt: new Date().toISOString()
                    }
                }
            });
        } catch (error) {
            await refreshLightingStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw error;
        }
        if (!result?.success) {
            await refreshLightingStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw new Error(result?.message || result?.error ||
                'The Lighting master structure was not saved.');
        }
        const revision = Number(result.structureRevision) || expectedRevision + 1;
        lightingStructureSnapshots.set(effectiveYear, {
            year: effectiveYear,
            revision,
            rows: JSON.parse(JSON.stringify(rows))
        });
        lightingStructureSignature =
            JSON.stringify([...lightingStructureSnapshots].sort((a, b) => a[0] - b[0]));
        lightingStructureReady = true;
        lightingStructureLastChecked = Date.now();
        const state = normalizeLoadedState(getLightingStructureState());
        applyEffectiveLightingStructure(state, period);
        saveState(state);
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
            detail: {
                planId: 'lighting_pm', formType: FORM_TYPE,
                effectiveYear, revision, source: 'lighting-structure-save'
            }
        }));
        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
            detail: { formType: FORM_TYPE, period, source: 'lighting-structure-save' }
        }));
        return result;
    }

    function registerLightingStructureManager() {
        if (
            typeof window === 'undefined' ||
            !window.nonITMaintenanceStructureManager
        ) {
            return false;
        }

        if (
            window
                .nonITMaintenanceStructureManager
                .hasPlan?.('lighting_pm')
        ) {
            return true;
        }

        window
            .nonITMaintenanceStructureManager
            .registerPlan({
                id:
                    'lighting_pm',
                label:
                    'Lighting System Maintenance Schedule',

                getPlan: () =>
                    getLightingStructurePlan(),

                getMode: () =>
                    currentMode,

                canManage: () =>
                    currentMode === 'admin' &&
                    lightingStructureReady &&
                    Number(getSelectedDate().slice(0, 4)) >= 2026,

                supportedTypes: [
                    'general',
                    'task'
                ],

                hierarchyLevels: ['article', 'general', 'task'],
                taskParentType: 'general',

                adapter:
                    getLightingStructureAdapter(),

                persistStructure:
                    persistLightingStructure,

                rerender: () => {
                    const rendered =
                        rerenderCurrentForm(
                            currentMode
                        );

                    window
                        .requestAnimationFrame(
                            () => {
                                bindScreenFit();
                                fitScreenForm();
                            }
                        );

                    return rendered;
                }
            });

        return true;
    }

    function getLocalISODate(date = new Date()) {
        const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
        return localDate.toISOString().slice(0, 10);
    }
    function getSelectedDate() {
        if (currentDate) return currentDate;
        currentDate = getLocalISODate();
        return currentDate;
    }

    function saveSelectedDate(date) {
        const value = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
        currentDate = value;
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
        if (!period || !state || typeof state !== 'object' || Array.isArray(state)) {
            return;
        }

        recordMemoryCache.set(period, {
            data: JSON.parse(JSON.stringify(state)),
            lastUpdated: lastUpdated || new Date().toISOString(),
            savedBy: String(
                savedBy ||
                state?.__record_meta?.savedBy ||
                ''
            ).trim()
        });
    }

    function removeCachedRecord(date) {
        recordMemoryCache.delete(String(date || '').trim());
    }

    function clearCurrentState() {
        removeCachedRecord(
            getSelectedDate()
        );

        lightingStructureState =
            null;

        lightingStructurePeriod =
            '';
    }

    function formatRecordStatusDate(value) {
        if (!value) return 'Not saved yet';
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) {
            return String(value);
        }
        return parsed.toLocaleString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        }).replace(',', ' ·');
    }
    function getCurrentSaverName() {
        const user = typeof window !== 'undefined' ? window.currentUser : null;
        return String(
            user?.name ||
            user?.fullName ||
            user?.full_name ||
            user?.displayName ||
            user?.username ||
            ''
        ).trim();
    }

    function publishLightingAuthoritativeRecord(
        period,
        value,
        lastUpdated = '',
        savedBy = '',
        result = null,
        source = 'lighting-authoritative-save'
    ) {
        const cleanPeriod =
            String(period || getSelectedDate()).trim();

        const authoritativeRecord = {
            formType: FORM_TYPE,
            formName: FORM_NAME,
            role: 'shared',
            period: cleanPeriod,
            recordId: [
                FORM_TYPE,
                'shared',
                cleanPeriod
            ].join(':'),
            savedBy: String(savedBy || '').trim(),
            lastUpdated:
                lastUpdated ||
                new Date().toISOString(),
            data: JSON.parse(
                JSON.stringify(
                    value || loadState()
                )
            )
        };

        const cloud =
            typeof window !== 'undefined' &&
            window.maintenanceCloud
                ? window.maintenanceCloud
                : (
                    typeof maintenanceCloud !== 'undefined'
                        ? maintenanceCloud
                        : null
                );

        if (
            cloud &&
            typeof cloud._broadcastSavedRecord === 'function'
        ) {
            try {
                cloud._broadcastSavedRecord(
                    authoritativeRecord,
                    result || { success: true }
                );
            } catch (error) {
                console.warn(
                    'Lighting realtime broadcast failed:',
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
                            period: cleanPeriod,
                            record: authoritativeRecord,
                            source
                        }
                    }
                )
            );
        } catch (error) {}

        return authoritativeRecord;
    }

    function getSavedByFromRecord(result, state = null, cached = null) {
        return String(
            result?.savedBy ||
            result?.saved_by ||
            result?.savedByName ||
            result?.saved_by_name ||
            result?.updatedBy ||
            result?.updated_by ||
            state?.__record_meta?.savedBy ||
            cached?.savedBy ||
            cached?.data?.__record_meta?.savedBy ||
            ''
        ).trim();
    }
    function formatRecordStatusLine(lastUpdated, savedBy = '') {
        if (!lastUpdated) return 'Not saved yet';
        const who = String(savedBy || '').trim();
        return `Last updated ${formatRecordStatusDate(lastUpdated)}${who ? ` by ${who}` : ''}`;
    }
    function normalizeLoadedState(state) {
        const next = cloneDefaultState();
        const selectedYear = String(
            new Date(getSelectedDate() + 'T00:00:00').getFullYear()
        );
        if (!state || typeof state !== 'object' || Array.isArray(state)) {
            next.header.year = selectedYear;
            return next;
        }
        next.header.year=String(state.header?.year??selectedYear);
        next.header.preparedBy=String(state.header?.preparedBy||'LAURENCE R. ARIMADO');
        next.header.preparedDesignation=String(
            state.header?.preparedDesignation ??
            state.header?.preparedRole ??
            state.header?.preparedPosition ??
            state.header?.preparedTitle ??
            'IT Focal'
        );
        next.header.approvedBy=String(state.header?.approvedBy||'MARIA BELLBA B. ATIENZA');
        next.header.approvedDesignation=String(
            state.header?.approvedDesignation ??
            state.header?.approvedRole ??
            state.header?.approvedPosition ??
            state.header?.approvedTitle ??
            'Supervising TESDS'
        );
        if (Array.isArray(state.rows)) {
            next.rows =
                state.rows.map(
                    (source, rowIndex) => {
                        const fallback =
                            DEFAULT_STATE
                                .rows?.[
                                    rowIndex
                                ] || {};

                        return {
                            id:
                                String(
                                    source?.id ||
                                    fallback?.id ||
                                    `lighting_${String(
                                        rowIndex + 1
                                    ).padStart(
                                        3,
                                        '0'
                                    )}`
                                ).trim(),
                            component:
                                String(
                                    source
                                        ?.component ??
                                    fallback
                                        ?.component ??
                                    ''
                                ),
                            task:
                                String(
                                    source?.task ??
                                    fallback?.task ??
                                    ''
                                ),
                            checks:
                                FREQUENCIES.reduce(
                                    (
                                        out,
                                        freq
                                    ) => {
                                        out[freq] =
                                            normalizeStatus(
                                                source
                                                    ?.checks?.[
                                                    freq
                                                ]
                                            );

                                        return out;
                                    },
                                    {}
                                ),
                            __deleted:
                                source
                                    ?.__deleted ===
                                true,
                            __deletedAt:
                                String(
                                    source
                                        ?.__deletedAt ||
                                    ''
                                )
                        };
                    }
                );
        }
        return next;
    }
    function renderDateRecordBar() {
        const selectedDate = getSelectedDate();
        const statusText = currentRecordFound
            ? formatRecordStatusLine(currentLastUpdated, currentSavedBy)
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
                            <input type="date"
                                   id="lighting-pm-record-date"
                                   value="${selectedDate}"
                                   onchange="lightingScheduleShared.loadDate(this.value, '${currentMode}')"
                                   class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                        </div>
                    </label>
                    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            Record Status
                        </p>
                        <p id="lighting-pm-record-status"
                           class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">
                            ${statusText}
                        </p>
                    </div>
                </div>
            </section>
        `;
    }
    function rerenderCurrentForm(mode = currentMode) {
        const normalizedMode = mode === 'user' ? 'user' : 'admin';
        const container = normalizedMode === 'user'
            ? document.getElementById('user-maintenance-mount-point')
            : document.getElementById('maintenance-form-display');
        if (!container) return false;

        const selector = normalizedMode === 'user'
            ? document.getElementById('user-maintenance-selector')
            : document.getElementById('form-selector');

        const expectedValue = normalizedMode === 'user'
            ? 'lighting'
            : 'lighting';

        if (selector && selector.value !== expectedValue) {
            return false;
        }

        container.innerHTML = render(normalizedMode, { skipInitialize: true });
        window.requestAnimationFrame(() => {
            bindScreenFit();
            fitScreenForm();
        });
        return true;
    }
    function withTimeout(promise, timeoutMs = 12000) {
        return Promise.race([
            promise,
            new Promise((_, reject) => {
                window.setTimeout(() => {
                    reject(new Error('Lighting PM database request timed out.'));
                }, timeoutMs);
            })
        ]);
    }
    function getLightingRecordPayload(record) {
        const raw = record?.data;
        if (
            raw?.data &&
            typeof raw.data === 'object' &&
            !Array.isArray(raw.data)
        ) {
            return raw.data;
        }
        return (
            raw &&
            typeof raw === 'object' &&
            !Array.isArray(raw)
        ) ? raw : null;
    }

    function getLightingActivityCount(value) {
        const state = normalizeLoadedState(
            value?.data &&
            typeof value.data === 'object' &&
            !Array.isArray(value.data)
                ? value.data
                : value
        );

        let count = 0;

        state.rows.forEach((row) => {
            FREQUENCIES.forEach((freq) => {
                if (normalizeStatus(row?.checks?.[freq])) {
                    count += 1;
                }
            });
        });

        return count;
    }

    function getLightingRecordUpdatedAt(record) {
        return String(
            record?.lastUpdated ||
            record?.last_updated ||
            record?.updatedAt ||
            record?.updated_at ||
            ''
        );
    }

    async function fetchLightingRecordFromDatabase(period) {
        const role = 'shared';
        const selectedPeriod = String(period || '').trim();
        const selectedYear =
            /^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod)
                ? selectedPeriod.slice(0, 4)
                : (
                    /^\d{4}$/.test(selectedPeriod)
                        ? selectedPeriod
                        : String(
                            new Date(
                                getSelectedDate() + 'T00:00:00'
                            ).getFullYear()
                        )
                );

        const getter =
            typeof api !== 'undefined' &&
            typeof api.getSilent === 'function'
                ? api.getSilent.bind(api)
                : (
                    typeof api !== 'undefined' &&
                    typeof api.get === 'function'
                        ? api.get.bind(api)
                        : null
                );

        if (!getter) {
            return {
                success: false,
                found: false,
                error: 'Lighting PM database API is unavailable.'
            };
        }

        try {
            const list = await withTimeout(
                getter(
                    'getMaintenanceForms',
                    [
                        `&formType=${encodeURIComponent(FORM_TYPE)}`,
                        `&role=${encodeURIComponent(role)}`,
                        `&periodPrefix=${encodeURIComponent(selectedYear)}`,
                        '&fresh=1',
                        `&_=${Date.now()}`
                    ].join('')
                ),
                15000
            );

            if (
                !list?.success ||
                !Array.isArray(list.records)
            ) {
                return {
                    success: false,
                    found: false,
                    error:
                        list?.error ||
                        list?.message ||
                        'Lighting PM database request failed.'
                };
            }

            const candidates = list.records
                .filter((record) => {
                    const formType = String(
                        record?.formType ||
                        record?.form_type ||
                        ''
                    ).trim();

                    const recordRole = String(
                        record?.role ||
                        'shared'
                    ).trim().toLowerCase();

                    const recordPeriod = String(
                        record?.period ||
                        ''
                    ).trim();

                    return (
                        formType === FORM_TYPE &&
                        recordRole === 'shared' &&
                        (
                            recordPeriod === selectedYear ||
                            recordPeriod.startsWith(
                                selectedYear + '-'
                            )
                        )
                    );
                })
                .map((record) => {
                    const data =
                        getLightingRecordPayload(record);

                    return {
                        record,
                        data,
                        period: String(
                            record?.period || ''
                        ).trim(),
                        updatedAt:
                            getLightingRecordUpdatedAt(record),
                        activityCount:
                            data &&
                            typeof data === 'object'
                                ? getLightingActivityCount(data)
                                : 0
                    };
                })
                .filter((item) => (
                    item.data &&
                    typeof item.data === 'object' &&
                    !Array.isArray(item.data)
                ))
                .sort((a, b) =>
                    b.updatedAt.localeCompare(a.updatedAt)
                );

            if (!candidates.length) {
                return {
                    success: true,
                    found: false,
                    data: null,
                    period: selectedPeriod,
                    sourceSheet: 'Lighting_Monitoring'
                };
            }

            /*
             * Lighting is saved as a full authoritative snapshot.
             *
             * IMPORTANT:
             * Signatory-only edits (Prepared By / Approved By / designations)
             * are valid changes even when no maintenance ✓ / X status changed.
             * Therefore record selection MUST NOT prefer an older record merely
             * because it has more maintenance activity.
             *
             * Prefer the newest snapshot for the exact requested date when one
             * exists. Otherwise use the newest valid snapshot in the same year.
             */
            const exactPeriodCandidates =
                candidates.filter(
                    (item) => item.period === selectedPeriod
                );

            const selected =
                exactPeriodCandidates[0] ||
                candidates[0];

            const sourceRecord = selected.record;

            console.info(
                '[Lighting] Dedicated database snapshot selected',
                {
                    year: selectedYear,
                    requestedPeriod: selectedPeriod,
                    sourceSheet: String(
                        sourceRecord?.sourceSheet ||
                        'Lighting_Monitoring'
                    ),
                    candidateCount: candidates.length,
                    exactPeriodCandidateCount:
                        exactPeriodCandidates.length,
                    selectedPeriod: selected.period,
                    selectedRecordId: String(
                        sourceRecord?.recordId ||
                        sourceRecord?.record_id ||
                        ''
                    ),
                    selectedUpdatedAt:
                        selected.updatedAt,
                    activityCount:
                        selected.activityCount,
                    selectionReason:
                        exactPeriodCandidates.length
                            ? 'newest-exact-period-record'
                            : 'newest-valid-year-record'
                }
            );

            return {
                success: true,
                found: true,
                recordId: String(
                    sourceRecord?.recordId ||
                    sourceRecord?.record_id ||
                    [
                        FORM_TYPE,
                        role,
                        selected.period
                    ].join(':')
                ),
                logicalRecordId: [
                    FORM_TYPE,
                    role,
                    selected.period
                ].join(':'),
                formType: FORM_TYPE,
                formName: String(
                    sourceRecord?.formName ||
                    sourceRecord?.form_name ||
                    FORM_NAME
                ),
                role,
                period: selectedPeriod,
                sourcePeriod: selected.period,
                savedBy: String(
                    sourceRecord?.savedBy ||
                    sourceRecord?.saved_by ||
                    ''
                ),
                savedByRole: String(
                    sourceRecord?.savedByRole ||
                    sourceRecord?.saved_by_role ||
                    ''
                ),
                lastUpdated: selected.updatedAt,
                sourceSheet: String(
                    sourceRecord?.sourceSheet ||
                    'Lighting_Monitoring'
                ),
                data: selected.data,
                source:
                    selected.period === selectedYear
                        ? 'lighting-year-record'
                        : 'lighting-dated-history'
            };
        } catch (error) {
            return {
                success: false,
                found: false,
                error:
                    error?.message ||
                    'Lighting PM database request failed.'
            };
        }
    }

    async function loadDate(date, mode = currentMode, options = {}) {
        const period = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) {
            return;
        }
        currentMode = mode === 'user' ? 'user' : 'admin';
        saveSelectedDate(period);
        const sequence = ++loadSequence;
        const status = document.getElementById('lighting-pm-record-status');
        if (status) {
            status.textContent = 'Loading record from database...';
            status.classList.remove('text-red-600');
            status.classList.add('text-slate-500');
        }
        let loadedState = null;
        let found = false;
        let lastUpdated = '';
        let savedBy = '';
        let loadError = '';
        try {
            const [result] = await Promise.all([
                fetchLightingRecordFromDatabase(period),
                refreshLightingStructureRecords({ force: true, rerender: false })
                    .catch(error => {
                        console.warn('[Lighting] Master structure load deferred:', error);
                        return { success: false };
                    })
            ]);
            if (sequence !== loadSequence) {
                return;
            }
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
                )
                    ? result.data.data
                    : result.data;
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
                    'The database did not return a valid Lighting PM response.';
            }
        } catch (error) {
            console.error('Lighting PM database load failed:', error);
            loadError =
                error?.message ||
                'Unable to load Lighting PM from the database.';
        }
        if (!loadedState && loadError) {
            clearCurrentState();
        }
        if (loadedState) {
            loadedState = normalizeLoadedState(loadedState);
            loadedState.header.year = String(
                new Date(period + 'T00:00:00').getFullYear()
            );
            applyEffectiveLightingStructure(loadedState, period);
            saveState(loadedState);
            setCachedRecord(period, loadedState, lastUpdated, savedBy);
        } else {
            clearCurrentState();
        }
        currentRecordFound = found;
        currentLastUpdated = lastUpdated;
        currentSavedBy = savedBy;
        if (sequence !== loadSequence) {
            return;
        }
        if (options.rerender !== false) {
            rerenderCurrentForm(currentMode);
        }
        window.requestAnimationFrame(() => {
            const refreshedStatus =
                document.getElementById('lighting-pm-record-status');
            if (!refreshedStatus) return;
            refreshedStatus.classList.remove(
                'text-red-600',
                'text-slate-500'
            );
            if (found) {
                refreshedStatus.textContent =
                    formatRecordStatusLine(lastUpdated, savedBy);
                refreshedStatus.classList.add('text-slate-700');
                return;
            }
            if (loadError) {
                refreshedStatus.textContent =
                    'Database unavailable. No record was loaded.';
                refreshedStatus.classList.add('text-red-600');
                return;
            }
            refreshedStatus.textContent =
                'No saved record for this date';
            refreshedStatus.classList.add('text-slate-500');
        });
    }
    function initialize(mode = currentMode) {
        currentMode = mode === 'user' ? 'user' : 'admin';
        ensureLightingStructurePolling();
        const period = getSelectedDate();
        window.setTimeout(() => {
            loadDate(
                period,
                currentMode,
                {
                    force: true,
                    rerender: true
                }
            );
        }, 0);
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
        const period =
            getSelectedDate();

        if (
            lightingStructureState &&
            lightingStructurePeriod ===
                period
        ) {
            const live =
                normalizeLoadedState(
                    lightingStructureState
                );

            live.header.year =
                String(
                    new Date(
                        period +
                        'T00:00:00'
                    ).getFullYear()
                );

            return applyEffectiveLightingStructure(live, period);
        }

        const cached =
            getCachedRecord(period);

        if (
            cached?.data &&
            typeof cached.data ===
                'object'
        ) {
            const normalized =
                normalizeLoadedState(
                    cached.data
                );

            normalized.header.year =
                String(
                    new Date(
                        period +
                        'T00:00:00'
                    ).getFullYear()
                );

            return applyEffectiveLightingStructure(normalized, period);
        }

        const state =
            cloneDefaultState();

        state.header.year =
            String(
                new Date(
                    period +
                    'T00:00:00'
                ).getFullYear()
            );

        return applyEffectiveLightingStructure(state, period);
    }

    function saveState(state) {
        const normalized =
            normalizeLoadedState(state);

        normalized.header.year =
            String(
                new Date(
                    getSelectedDate() +
                    'T00:00:00'
                ).getFullYear()
            );

        lightingStructureState =
            normalized;

        lightingStructurePeriod =
            getSelectedDate();

        setCachedRecord(
            getSelectedDate(),
            normalized,
            currentLastUpdated,
            currentSavedBy ||
                normalized
                    ?.__record_meta
                    ?.savedBy ||
                ''
        );

        return normalized;
    }

    function collectStateFromDom() {
        const existing =
            loadState();

        const state =
            normalizeLoadedState(
                existing
            );

        state.header.year=
            document.querySelector(
                '[data-lighting-key="header:year"]'
            )?.value||
            existing.header?.year||
            DEFAULT_STATE.header.year;

        state.header.preparedBy=
            document.querySelector(
                '[data-lighting-key="header:preparedBy"]'
            )?.value||
            existing.header?.preparedBy||
            DEFAULT_STATE.header.preparedBy;

        state.header.preparedDesignation=
            document.querySelector(
                '[data-lighting-key="header:preparedDesignation"]'
            )?.value||
            existing.header?.preparedDesignation||
            DEFAULT_STATE.header.preparedDesignation;

        state.header.approvedBy=
            document.querySelector(
                '[data-lighting-key="header:approvedBy"]'
            )?.value||
            existing.header?.approvedBy||
            DEFAULT_STATE.header.approvedBy;

        state.header.approvedDesignation=
            document.querySelector(
                '[data-lighting-key="header:approvedDesignation"]'
            )?.value||
            existing.header?.approvedDesignation||
            DEFAULT_STATE.header.approvedDesignation;
        document.querySelectorAll('[data-lighting-key^="row:"]').forEach((element) => {
            const [, rowIndex, freq] = element.dataset.lightingKey.split(':');
            if (!state.rows[Number(rowIndex)]) return;
            state.rows[Number(rowIndex)].checks[freq] = normalizeStatus(element.value);
        });
        return state;
    }
    function renderYearField(value, readOnly) {
        const classes = readOnly
            ? 'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed'
            : 'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';
        return `
            <input type="text"
                   value="${value}"
                   ${readOnly ? 'readonly' : ''}
                   class="${classes}"
                   data-lighting-key="header:year" onchange="lightingScheduleShared.scheduleAutoSave()">
        `;
    }
    function renderStatusCell(value, editable, key) {
        const status = normalizeStatus(value);
        const modeClass = editable ? 'lighting-status-editable' : 'lighting-status-locked';
        const clickHandler = editable
            ? `onclick="lightingScheduleShared.cycleStatus(this)"`
            : '';
        return `
            <div class="lighting-status-cell ${modeClass}"
                 ${clickHandler}
                 title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">
                <input type="hidden"
                       class="lighting-status-value"
                       value="${status}"
                       data-lighting-key="${key}" onchange="lightingScheduleShared.scheduleAutoSave()">
                <span class="lighting-status-symbol ${status === 'x' ? 'is-x' : ''}"
                      aria-hidden="true">${getStatusSymbol(status)}</span>
            </div>
        `;
    }
    function cycleStatus(cell) {
        if (!cell || cell.classList.contains('lighting-status-locked')) return;
        const input = cell.querySelector('.lighting-status-value');
        const symbol = cell.querySelector('.lighting-status-symbol');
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
    function renderRows(state, editable) {
        const visibleRows =
            groupLightingRowEntries((state.rows || [])
                .map(
                    (row, rowIndex) => ({
                        row,
                        rowIndex
                    })
                )
                .filter(
                    ({ row }) =>
                        !isLightingStructureDeleted(
                            row
                        )
                ));

        const componentKey = row => String(row?.component || '').trim().toUpperCase();
        const counts = new Map();
        visibleRows.forEach(({ row }) => {
            const key = componentKey(row);
            counts.set(key, (counts.get(key) || 0) + 1);
        });

        return visibleRows.map(
            (
                {
                    row,
                    rowIndex
                },
                visibleIndex
            ) => {
                const key = componentKey(row);
                const firstInComponent = visibleIndex === 0 ||
                    componentKey(visibleRows[visibleIndex - 1].row) !== key;
                return `
            <tr>
                ${visibleIndex === 0
                    ? `<td rowspan="${visibleRows.length}" class="border border-black p-2 text-center align-middle font-bold">Lighting System</td>`
                    : ''
                }
                ${firstInComponent ? `<td rowspan="${counts.get(key)}" class="border border-black p-2 text-center align-middle">${row.component}</td>` : ''}
                <td class="border border-black p-2 text-center align-middle">${row.task}</td>
                ${FREQUENCIES.map((freq) => `
                    <td class="border border-black p-0 text-center align-middle">
                        ${renderStatusCell(
                            row.checks[freq],
                            editable,
                            `row:${rowIndex}:${freq}`
                        )}
                    </td>
                `).join('')}
            </tr>
        `;
            }
        ).join('');
    }
    function renderActions(mode) {
        if (mode === 'admin') {
            return `
                <div class="max-w-[1200px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                    <button onclick="lightingScheduleShared.printForm()"
                            class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">
                        <i class="fa-solid fa-print text-lg"></i> Print Form
                    </button>
                    <button onclick="lightingScheduleAdmin.save()"
                            class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">
                        Save Lighting Form
                    </button>
                </div>
            `;
        }
        return `
            <div class="max-w-[1200px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                <button type="button" data-maintenance-print onclick="lightingScheduleShared.printForm()"
                        class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
            </div>
        `;
    }
    function fitScreenForm() {
        const host = document.querySelector('[data-lighting-fit-host]');
        const sheet = document.querySelector('[data-lighting-fit-sheet]');
        const table = sheet?.querySelector('.lighting-maintenance-table');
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
        if (window.__lightingFitHandler) {
            window.removeEventListener('resize', window.__lightingFitHandler);
        }
        window.__lightingFitHandler = () => {
            window.requestAnimationFrame(() => fitScreenForm());
        };
        window.addEventListener('resize', window.__lightingFitHandler);
    }
    function render(mode = 'admin', options = {}) {
        currentMode = mode === 'user' ? 'user' : 'admin';
        const state = loadState();
        // Both Admin and User can update D / W / M / Q / S / A status cells.
        const canEditStatus =
            currentMode === 'admin' ||
            currentMode === 'user';
        // Keep Year read-only on the User side.
        const readOnlyYear = currentMode === 'user';
        const isAdmin = currentMode === 'admin';
        if (!options.skipInitialize) {
            initialize(currentMode);
        }
        return `
            <div class="lighting-maintenance-shell space-y-5">
                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div class="min-w-0">
                            <div class="mb-1 flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-yellow-200 bg-yellow-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-yellow-700">
                                    <i class="fa-solid fa-lightbulb"></i>
                                    Lighting Maintenance
                                </span>
                                <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                    <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                    ${isAdmin ? 'Admin / IT Focal' : 'User'}
                                </span>
                            </div>
                            <h3 class="text-lg font-bold text-slate-900">Lighting System Maintenance Schedule</h3>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                Maintain lighting-system inspection and preventive maintenance status across the D/W/M/Q/S/A cycle.
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            ${
                                isAdmin &&
                                window.nonITMaintenanceStructureManager
                                    ? window.nonITMaintenanceStructureManager.renderButtons('lighting_pm')
                                    : ''
                            }
                            <button type="button"
                                    data-maintenance-print
                                    onclick="lightingScheduleShared.printForm()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
                                <i class="fa-solid fa-print"></i>
                                Print A4
                            </button>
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
                                    Click a frequency cell to cycle
                                    <strong class="text-slate-700">blank → ✓ → X → blank</strong>.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-yellow-50 text-yellow-600">
                                <i class="fa-solid fa-bolt"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Lighting Components</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Covers luminaries and lamps, line voltage, convenient outlets/switches, starter and ballast.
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
                    .lighting-status-cell {
                        width: 100%;
                        min-height: 34px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        user-select: none;
                        cursor: default;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .lighting-status-cell.lighting-status-editable {
                        cursor: pointer;
                    }
                    .lighting-status-cell.lighting-status-editable:hover {
                        background: #eff6ff;
                        box-shadow: inset 0 0 0 1px #bfdbfe;
                    }
                    .lighting-status-cell.is-checked {
                        background: #ecfdf5 !important;
                    }
                    .lighting-status-cell.is-x {
                        background: #fef2f2 !important;
                    }
                    .lighting-status-value {
                        display: none !important;
                    }
                    .lighting-status-symbol {
                        display: inline-flex;
                        min-width: 20px;
                        min-height: 20px;
                        align-items: center;
                        justify-content: center;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 18px;
                        line-height: 1;
                        font-weight: 800;
                        color: #047857;
                    }
                    .lighting-status-symbol.is-x {
                        font-size: 16px;
                        color: #b91c1c;
                    }
                    .lighting-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}
                    .lighting-signatory-input:hover{background:#f8fafc!important}
                    .lighting-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                    .lighting-signature-designation{cursor:text!important;pointer-events:auto!important;font-size:10px;font-style:italic;color:#64748b}
                    [data-lighting-fit-host] {
                        overflow-x: auto;
                        overflow-y: hidden;
                    }
                    [data-lighting-fit-sheet] {
                        transform-origin: top left;
                    }
                    .lighting-maintenance-table {
                        min-width: 900px;
                        table-layout: fixed;
                        border-collapse: collapse;
                    }
                    .lighting-maintenance-table th,
                    .lighting-maintenance-table td {
                        border-color: #cbd5e1 !important;
                    }
                    .lighting-maintenance-table thead th {
                        background: #f8fafc !important;
                        color: #475569;
                        font-weight: 800;
                        letter-spacing: .035em;
                    }
                    .lighting-maintenance-table tbody tr:hover > td {
                        background-color: #f8fafc;
                    }
                    .lighting-year-input {
                        min-width: 86px;
                    }
                    @media (max-width: 899px) {
                        [data-lighting-fit-sheet] {
                            width: max-content !important;
                            zoom: 1 !important;
                        }
                    }
                    @media print {
                        @page {
                            size: A4 landscape;
                            margin: 10mm;
                        }
                        .lighting-status-cell,
                        .lighting-status-cell.is-checked,
                        .lighting-status-cell.is-x {
                            background: transparent !important;
                            box-shadow: none !important;
                        }
                        .lighting-status-symbol,
                        .lighting-status-symbol.is-x {
                            color: #000 !important;
                            font-size: 16px !important;
                        }
                    }
                </style>
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-lighting-fit-host>
                    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p class="text-xs font-bold text-slate-800">Lighting Maintenance Worksheet</p>
                            <p class="mt-0.5 text-[11px] text-slate-500">
                                The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                            </p>
                        </div>
                        <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <i class="fa-solid fa-table-columns"></i>
                            Dedicated maintenance form
                        </div>
                    </div>
                    <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-lighting-fit-sheet>
                        <div class="lighting-print-header px-4 pb-4 pt-6 text-center">
                            <p class="text-xs text-slate-600">Republic of the Philippines</p>
                            <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY</p>
                            <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                            <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                            <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">Lighting System Maintenance Schedule</h2>
                            <div class="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                                <span class="font-semibold uppercase text-slate-500">For the Year:</span>
                                <div class="lighting-year-input">
                                    ${renderYearField(state.header.year, readOnlyYear)}
                                </div>
                            </div>
                        </div>
                        <div class="lighting-print-table overflow-x-auto">
                            <table class="lighting-maintenance-table w-full border-collapse border border-slate-300 bg-white">
                                <thead>
                                    <tr class="text-center font-bold uppercase text-[10px]">
                                        <th rowspan="2" class="border p-2 w-28">Articles</th>
                                        <th rowspan="2" class="border p-2 w-44">Component</th>
                                        <th rowspan="2" class="border p-2 w-48">Task</th>
                                        <th colspan="6" class="border p-2">Frequency</th>
                                    </tr>
                                    <tr class="text-center font-bold uppercase text-[10px]">
                                        <th class="border p-2 w-12">D</th>
                                        <th class="border p-2 w-12">W</th>
                                        <th class="border p-2 w-12">M</th>
                                        <th class="border p-2 w-12">Q</th>
                                        <th class="border p-2 w-12">S</th>
                                        <th class="border p-2 w-12">A</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${renderRows(state, canEditStatus)}
                                </tbody>
                            </table>
                        </div>
                        <div class="lighting-print-signatures mt-12 grid grid-cols-1 gap-12 px-8 pb-8 md:grid-cols-2 text-xs">
                            <div class="text-center">
                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>
                                <input type="text"
                                       value="${String(state.header.preparedBy||'LAURENCE R. ARIMADO').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-lighting-key="header:preparedBy"
                                       oninput="lightingScheduleShared.scheduleAutoSave()"
                                       onchange="lightingScheduleShared.scheduleAutoSave()"
                                       class="lighting-signatory-input lighting-signature-name w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter prepared by name">
                                <input type="text"
                                       value="${String(state.header.preparedDesignation||'IT Focal').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-lighting-key="header:preparedDesignation"
                                       oninput="lightingScheduleShared.scheduleAutoSave()"
                                       onchange="lightingScheduleShared.scheduleAutoSave()"
                                       class="lighting-signatory-input lighting-signature-designation mt-1 w-full border-0 border-b border-dashed border-slate-300 bg-transparent pb-1 text-center text-[10px] italic text-slate-500 outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       title="Click to edit Prepared By designation"
                                       placeholder="Enter designation">
                            </div>
                            <div class="text-center">
                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>
                                <input type="text"
                                       value="${String(state.header.approvedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-lighting-key="header:approvedBy"
                                       oninput="lightingScheduleShared.scheduleAutoSave()"
                                       onchange="lightingScheduleShared.scheduleAutoSave()"
                                       class="lighting-signatory-input lighting-signature-name w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       placeholder="Enter approved by name">
                                <input type="text"
                                       value="${String(state.header.approvedDesignation||'Supervising TESDS').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
                                       data-lighting-key="header:approvedDesignation"
                                       oninput="lightingScheduleShared.scheduleAutoSave()"
                                       onchange="lightingScheduleShared.scheduleAutoSave()"
                                       class="lighting-signatory-input lighting-signature-designation mt-1 w-full border-0 border-b border-dashed border-slate-300 bg-transparent pb-1 text-center text-[10px] italic text-slate-500 outline-none hover:bg-slate-50 focus:bg-yellow-100"
                                       title="Click to edit Approved By designation"
                                       placeholder="Enter designation">
                            </div>
                        </div>
                    </div>
                </section>
                <script>
                    setTimeout(function () {
                        if (window.lightingScheduleShared) {
                            if (typeof window.lightingScheduleShared.bindScreenFit === 'function') {
                                window.lightingScheduleShared.bindScreenFit();
                            }
                            if (typeof window.lightingScheduleShared.fitScreenForm === 'function') {
                                window.lightingScheduleShared.fitScreenForm();
                            }
                        }
                    }, 0);
                <\\/script>
            </div>
        `;
    }
    function printForm() {
        const printArea = document.querySelector('.printable-area');
        if (!printArea) {
            alert('Lighting System Maintenance Schedule is not available for printing.');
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
        clone.removeAttribute('data-lighting-fit-sheet');
        // Convert the year field to plain print text.
        const sourceYear = printArea.querySelector('[data-lighting-key="header:year"]');
        const clonedYear = clone.querySelector('[data-lighting-key="header:year"]');
        if (sourceYear && clonedYear) {
            const yearText = clone.ownerDocument.createElement('span');
            yearText.className = 'lighting-print-year';
            yearText.textContent = String(sourceYear.value || '').trim();
            clonedYear.replaceWith(yearText);
        }
        // Convert editable signatory fields to clean printable text.
        const sourceSignatories=printArea.querySelectorAll('.lighting-signatory-input');
        const clonedSignatories=clone.querySelectorAll('.lighting-signatory-input');
        sourceSignatories.forEach((sourceField,index)=>{
            const targetField=clonedSignatories[index];
            if(!targetField)return;
            const value=clone.ownerDocument.createElement('div');
            const key=String(sourceField.dataset.lightingKey||'');
            const isDesignation=key.endsWith('Designation');
            value.className=isDesignation
                ?'lighting-print-signatory-designation lighting-signature-designation'
                :'lighting-print-signatory-name lighting-signature-name';
            value.textContent=String(sourceField.value||'').trim();
            targetField.replaceWith(value);
        });
        // Synchronize current ✓ / X marks in the cloned print copy.
        const sourceStatusInputs = printArea.querySelectorAll('.lighting-status-value');
        const clonedStatusInputs = clone.querySelectorAll('.lighting-status-value');
        sourceStatusInputs.forEach((sourceInput, index) => {
            const targetInput = clonedStatusInputs[index];
            if (!targetInput) return;
            const status = normalizeStatus(sourceInput.value);
            const wrapper = targetInput.closest('.lighting-status-cell');
            const symbol = wrapper?.querySelector('.lighting-status-symbol');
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
            .lighting-print-sheet {
                width: 245mm;
                max-width: 245mm;
                margin: 0 auto;
                padding-top: 4mm;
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
                font-size: 9px !important;
                line-height: 1.15 !important;
            }
            .lighting-print-header {
                width: 100% !important;
                margin: 0 auto 7mm !important;
                text-align: center !important;
                padding: 0 !important;
            }
            .lighting-print-header p {
                margin: 0.5px 0 !important;
                font-size: 8px !important;
                line-height: 1.1 !important;
            }
            .lighting-print-header p:nth-child(2) {
                font-size: 10px !important;
                font-weight: 700 !important;
            }
            .lighting-print-header h2 {
                margin: 3mm 0 0 !important;
                font-size: 15px !important;
                line-height: 1.15 !important;
            }
            .lighting-print-header .mt-2 {
                margin-top: 2.5mm !important;
                font-size: 10px !important;
            }
            .lighting-print-year {
                display: inline-block;
                min-width: 30mm;
                text-align: center;
                font-size: 10px;
                font-weight: 700;
                border-bottom: 0.7px solid #000000;
                padding: 0 2mm 1mm;
            }
            .lighting-print-table {
                width: 100% !important;
                margin: 0 auto !important;
                overflow: visible !important;
            }
            .lighting-print-table table {
                width: 100% !important;
                margin: 0 auto !important;
                table-layout: fixed !important;
                border-collapse: collapse !important;
                border: 1.3px solid #000000 !important;
                font-size: 8.5px !important;
            }
            .lighting-print-table th,
            .lighting-print-table td {
                border: 0.7px solid #000000 !important;
                padding: 2.4px 3px !important;
                vertical-align: middle !important;
                line-height: 1.12 !important;
                color: #000000 !important;
                background: #ffffff !important;
                overflow-wrap: break-word !important;
            }
            .lighting-print-table th {
                text-align: center !important;
                font-size: 7.5px !important;
                font-weight: 700 !important;
                background: #f1f5f9 !important;
            }
            .lighting-status-value {
                display: none !important;
            }
            .lighting-status-cell {
                min-height: 0 !important;
                height: auto !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
            }
            .lighting-status-symbol {
                display: inline-block !important;
                min-width: 0 !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: Arial, Helvetica, sans-serif !important;
                font-size: 11px !important;
                line-height: 1 !important;
                font-weight: 700 !important;
                color: #000000 !important;
            }
            .lighting-print-signatures {
                width: 100% !important;
                margin: 17mm auto 0 !important;
                padding: 0 !important;
                display: grid !important;
                grid-template-columns: 1fr 1fr !important;
                column-gap: 38mm !important;
                font-size: 8px !important;
            }
            .lighting-print-signatures > div {
                text-align: center !important;
            }
            .lighting-print-signatures > div > p:first-child {
                margin: 0 0 11mm 0 !important;
                text-align: left !important;
                font-size: 8px !important;
                font-style: normal !important;
            }
            .lighting-signature-name {
                margin: 0 !important;
                padding: 0 !important;
                border: 0 !important;
                border-bottom: 0 !important;
                font-size: 10px !important;
                line-height: 1.1 !important;
                font-weight: 700 !important;
                text-transform: uppercase !important;
            }
            .lighting-print-signatory-name{width:100%!important;text-align:center!important}
            .lighting-print-signatory-designation{
                width:100%!important;
                margin-top:2mm!important;
                text-align:center!important;
                font-size:8px!important;
                font-style:italic!important;
                font-weight:400!important;
                text-transform:none!important;
            }
            .no-print {
                display: none !important;
            }
        `;
        window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'lighting-print-sheet');
    }
    function scheduleAutoSave() {
        const period = getSelectedDate();
        const state = collectStateFromDom();


        api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {

            const savedBy =
                getCurrentSaverName() ||
                currentSavedBy ||
                'System User';
            const savedAt = new Date().toISOString();

            state.header.year = String(
                new Date(period + 'T00:00:00').getFullYear()
            );

            state.__record_meta = {
                ...(state.__record_meta && typeof state.__record_meta === 'object'
                    ? state.__record_meta
                    : {}),
                savedBy,
                savedAt
            };

            try {
                if (
                    typeof api === 'undefined' ||
                    typeof api.post !== 'function'
                ) {
                    throw new Error(
                        'Lighting PM database API is unavailable.'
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
                        'Lighting PM autosave failed.'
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
                    getSavedByFromRecord(
                        result,
                        state
                    ) || savedBy;

                state.__record_meta = {
                    ...(state.__record_meta || {}),
                    savedBy: currentSavedBy,
                    savedAt: currentLastUpdated
                };

                saveState(state);
                setCachedRecord(
                    period,
                    state,
                    currentLastUpdated,
                    currentSavedBy
                );

                const status =
                    document.getElementById(
                        'lighting-pm-record-status'
                    );

                if (status) {
                    status.textContent =
                        formatRecordStatusLine(
                            currentLastUpdated,
                            currentSavedBy
                        );

                    status.classList.remove(
                        'text-slate-500',
                        'text-red-600'
                    );

                    status.classList.add(
                        'text-slate-700'
                    );
                }

                publishLightingAuthoritativeRecord(
                    period,
                    state,
                    currentLastUpdated,
                    currentSavedBy,
                    result,
                    'lighting-authoritative-autosave'
                );
            } catch (error) {
                console.error(
                    'Lighting PM dedicated-sheet autosave failed:',
                    error
                );
            }
        }, 500);

        return {
            success: true,
            scheduled: true,
            mode: 'direct-api-dedicated-sheet',
            delayMs: 500
        };
    }

    async function save() {
        const state = collectStateFromDom();
        const period = getSelectedDate();
        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';
        const saveStartedAt =
            new Date().toISOString();

        state.header.year = String(
            new Date(period + 'T00:00:00').getFullYear()
        );

        state.__record_meta = {
            ...(state.__record_meta && typeof state.__record_meta === 'object'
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
                error: 'Lighting PM database API is unavailable.'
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
                getSavedByFromRecord(
                    result,
                    state
                ) || savedBy;

            state.__record_meta = {
                ...(state.__record_meta || {}),
                savedBy: currentSavedBy,
                savedAt: currentLastUpdated
            };

            saveState(state);
            setCachedRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy
            );

            const status =
                document.getElementById(
                    'lighting-pm-record-status'
                );

            if (status) {
                status.textContent =
                    formatRecordStatusLine(
                        currentLastUpdated,
                        currentSavedBy
                    );

                status.classList.remove(
                    'text-slate-500',
                    'text-red-600'
                );

                status.classList.add(
                    'text-slate-700'
                );
            }

            publishLightingAuthoritativeRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy,
                result,
                'lighting-authoritative-save'
            );
        }

        return result;
    }

    /**
     * Apply one GPMP status change directly to the authoritative
     * Lighting PM Schedule record without overwriting unrelated fields.
     */
    async function applyGpmpStatusUpdate(update = {}) {
        const requestedRowId =
            String(update.rowId || '').trim();

        let rowIndex =
            Number(update.rowIndex);

        const freq =
            String(update.freq || '')
                .trim()
                .toLowerCase();
        const status = normalizeStatus(update.status);
        const requestedDate =
            String(update.date || update.period || '').trim();
        const period =
            /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
                ? requestedDate
                : getSelectedDate();

        if (
            (
                !requestedRowId &&
                (
                    !Number.isInteger(rowIndex) ||
                    rowIndex < 0
                )
            ) ||
            !FREQUENCIES.includes(freq)
        ) {
            return {
                success: false,
                synced: false,
                error: 'Invalid Lighting GPMP status target.'
            };
        }

        if (
            typeof api === 'undefined' ||
            typeof api.post !== 'function'
        ) {
            return {
                success: false,
                synced: false,
                error: 'Lighting PM database API is unavailable.'
            };
        }

        let sourceState = null;

        try {
            const current =
                await fetchLightingRecordFromDatabase(period);

            if (
                current?.success &&
                current?.found &&
                current?.data &&
                typeof current.data === 'object'
            ) {
                sourceState =
                    current.data.data &&
                    typeof current.data.data === 'object' &&
                    !Array.isArray(current.data.data)
                        ? current.data.data
                        : current.data;
            }
        } catch (error) {
            console.warn(
                'Lighting GPMP source refresh failed before update:',
                error
            );
        }

        const normalized =
            normalizeLoadedState(
                sourceState ||
                cloneDefaultState()
            );

        if (requestedRowId) {
            const foundIndex =
                (normalized.rows || [])
                    .findIndex(
                        row =>
                            String(
                                row?.id || ''
                            ).trim() ===
                            requestedRowId
                    );

            if (foundIndex >= 0) {
                rowIndex =
                    foundIndex;
            }
        }

        if (
            !normalized.rows?.[rowIndex] ||
            isLightingStructureDeleted(
                normalized.rows[rowIndex]
            )
        ) {
            return {
                success: false,
                synced: false,
                error: 'Lighting GPMP target row no longer matches the maintenance form structure.'
            };
        }

        const editBasis = JSON.parse(JSON.stringify(normalized));
        normalized.rows[rowIndex].checks[freq] =
            status;

        normalized.header.year =
            period.slice(0, 4);

        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';
        const savedAt =
            new Date().toISOString();

        normalized.__record_meta = {
            ...(normalized.__record_meta &&
            typeof normalized.__record_meta === 'object'
                ? normalized.__record_meta
                : {}),
            savedBy,
            savedAt
        };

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
                editBasis,
                maintenanceEditSource: 'override',
                data: normalized
            }
        );

        if (result?.success && result.data) Object.assign(normalized, result.data);
        if (result?.success) {
            const finalUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                savedAt;

            const finalSavedBy =
                getSavedByFromRecord(
                    result,
                    normalized
                ) || savedBy;

            if (period === getSelectedDate()) {
                currentRecordFound = true;
                currentLastUpdated = finalUpdated;
                currentSavedBy = finalSavedBy;

                saveState(normalized);
                setCachedRecord(
                    period,
                    normalized,
                    currentLastUpdated,
                    currentSavedBy
                );

                rerenderCurrentForm(currentMode);
            }

            const authoritativeRecord =
                publishLightingAuthoritativeRecord(
                    period,
                    normalized,
                    finalUpdated,
                    finalSavedBy,
                    result,
                    'lighting-admin-override'
                );

            try {
                window.dispatchEvent(
                    new CustomEvent(
                        'itsm:lighting-occurrence-saved',
                        {
                            detail: {
                                formType: FORM_TYPE,
                                period,
                                rowIndex,
                                frequency: freq,
                                record: authoritativeRecord
                            }
                        }
                    )
                );
            } catch (error) {}
        }

        return result;
    }

function getGpmpArticleDefinition(){
        let source=null;
        const live=document.querySelectorAll('[data-lighting-key^="row:"]');
        if(live.length)source=collectStateFromDom();
        if(!source)source=loadState();
        return{
            key:'lighting_pm',
            article:'LIGHTING SYSTEM',
            title:'Lighting System Maintenance Schedule',
            formType:FORM_TYPE,
            year:String(source?.header?.year||new Date(getSelectedDate()+'T00:00:00').getFullYear()),
            rows:Array.isArray(source?.rows)?source.rows
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isLightingStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||'').trim(),
                    checks:FREQUENCIES.reduce((out,freq)=>{
                        out[freq]=normalizeStatus(row?.checks?.[freq]);
                        return out;
                    },{})
                })):[]
        };
    }
    function getDefaultGpmpArticleDefinition(){
        const source=applyEffectiveLightingStructure(cloneDefaultState(),getSelectedDate());
        source.header.year=String(new Date(getSelectedDate()+'T00:00:00').getFullYear());
        return{
            key:'lighting_pm',
            article:'LIGHTING SYSTEM',
            title:'Lighting System Maintenance Schedule',
            formType:FORM_TYPE,
            year:source.header.year,
            rows:source.rows
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isLightingStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:row.component,
                    task:row.task,
                    checks:{...row.checks}
                }))
        };
    }
    async function refreshCurrentDateFromDatabase() {
        return loadDate(getSelectedDate(), currentMode, { force:true, rerender:true });
    }
    if (
        typeof window !== 'undefined' &&
        !window.__itsmLightingRemoteRecordBound
    ) {
        window.__itsmLightingRemoteRecordBound = true;

        let lightingRemoteRefreshTimer = 0;

        window.addEventListener(
            'maintenancecloud:remote-record',
            (event) => {
                const record =
                    event?.detail?.record ||
                    event?.detail?.data ||
                    null;

                if (
                    !record ||
                    typeof record !== 'object'
                ) {
                    return;
                }

                const formType = String(
                    record?.formType ||
                    record?.form_type ||
                    ''
                ).trim();

                if (formType !== FORM_TYPE) {
                    return;
                }

                const recordPeriod = String(
                    record?.period ||
                    ''
                ).trim();

                const selectedYear = String(
                    new Date(
                        getSelectedDate() + 'T00:00:00'
                    ).getFullYear()
                );

                const sameCalendarYear =
                    recordPeriod === selectedYear ||
                    recordPeriod.startsWith(
                        selectedYear + '-'
                    );

                if (!sameCalendarYear) {
                    return;
                }

                if (lightingRemoteRefreshTimer) {
                    window.clearTimeout(
                        lightingRemoteRefreshTimer
                    );
                }

                lightingRemoteRefreshTimer =
                    window.setTimeout(
                        async () => {
                            lightingRemoteRefreshTimer = 0;

                            try {
                                const remoteData =
                                    record?.data?.data &&
                                    typeof record.data.data === 'object' &&
                                    !Array.isArray(record.data.data)
                                        ? record.data.data
                                        : (
                                            record?.data &&
                                            typeof record.data === 'object' &&
                                            !Array.isArray(record.data)
                                                ? record.data
                                                : null
                                        );

                                /*
                                 * Apply the received authoritative snapshot first
                                 * so name/designation changes are visible immediately
                                 * on the User side, then verify against the database.
                                 */
                                if (remoteData) {
                                    const normalizedRemote =
                                        normalizeLoadedState(remoteData);

                                    normalizedRemote.header.year =
                                        selectedYear;

                                    saveState(normalizedRemote);

                                    currentRecordFound = true;
                                    currentLastUpdated =
                                        record?.lastUpdated ||
                                        record?.last_updated ||
                                        record?.updatedAt ||
                                        record?.updated_at ||
                                        currentLastUpdated ||
                                        new Date().toISOString();

                                    currentSavedBy =
                                        record?.savedBy ||
                                        record?.saved_by ||
                                        currentSavedBy ||
                                        '';

                                    rerenderCurrentForm(currentMode);
                                }

                                await loadDate(
                                    getSelectedDate(),
                                    currentMode,
                                    {
                                        force: true,
                                        rerender: true
                                    }
                                );

                                console.info(
                                    '[Lighting] Remote database update applied',
                                    {
                                        mode: currentMode,
                                        selectedDate:
                                            getSelectedDate(),
                                        triggeringPeriod:
                                            recordPeriod,
                                        recordId: String(
                                            record?.recordId ||
                                            record?.record_id ||
                                            ''
                                        )
                                    }
                                );
                            } catch (error) {
                                console.error(
                                    'Lighting remote database refresh failed:',
                                    error
                                );
                            }
                        },
                        180
                    );
            }
        );
    }

    if (typeof window !== 'undefined' && !window.__itsmLightingDatabaseRefreshBound) {
        window.__itsmLightingDatabaseRefreshBound = true;

        window.addEventListener(
            'itsm:maintenance-refresh',
            (event) => {
                const detail = event?.detail || {};

                if (
                    detail.formType &&
                    String(detail.formType) !== FORM_TYPE
                ) {
                    return;
                }

                const source = String(
                    detail.source || ''
                );

                const eventRecord =
                    detail.record &&
                    typeof detail.record === 'object'
                        ? detail.record
                        : null;

                /*
                 * Lighting save events may contain the complete authoritative
                 * record. Apply that snapshot directly instead of ignoring the
                 * event. This keeps signatory name/title changes synchronized
                 * even when no maintenance status changed.
                 */
                if (
                    source.startsWith('lighting-') &&
                    eventRecord
                ) {
                    const raw =
                        eventRecord?.data?.data &&
                        typeof eventRecord.data.data === 'object' &&
                        !Array.isArray(eventRecord.data.data)
                            ? eventRecord.data.data
                            : (
                                eventRecord?.data &&
                                typeof eventRecord.data === 'object' &&
                                !Array.isArray(eventRecord.data)
                                    ? eventRecord.data
                                    : null
                            );

                    if (raw) {
                        const normalized =
                            normalizeLoadedState(raw);

                        normalized.header.year =
                            String(
                                new Date(
                                    getSelectedDate() + 'T00:00:00'
                                ).getFullYear()
                            );

                        saveState(normalized);

                        currentRecordFound = true;
                        currentLastUpdated =
                            eventRecord?.lastUpdated ||
                            eventRecord?.last_updated ||
                            eventRecord?.updatedAt ||
                            eventRecord?.updated_at ||
                            currentLastUpdated ||
                            new Date().toISOString();

                        currentSavedBy =
                            eventRecord?.savedBy ||
                            eventRecord?.saved_by ||
                            currentSavedBy ||
                            '';

                        rerenderCurrentForm(currentMode);
                    }

                    return;
                }

                refreshCurrentDateFromDatabase()
                    .catch((error) => {
                        console.error(
                            'Lighting PM database refresh failed:',
                            error
                        );
                    });
            }
        );
    }

    registerLightingStructureManager();

    // Populate the GPMP definition even when Lighting has not been opened yet.
    window.setTimeout(() => {
        refreshLightingStructureRecords({ force: true, rerender: false })
            .catch(error => console.warn('[Lighting] Initial structure sync deferred:', error));
    }, 0);

    return {
        version: MODULE_VERSION,
        registerStructureManager:
            registerLightingStructureManager,
        scheduleAutoSave,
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
        applyGpmpStatusUpdate,
        getGpmpArticleDefinition,
        getDefaultGpmpArticleDefinition
    };
})();




