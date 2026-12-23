
window.generatorScheduleShared = (() => {
    const STORAGE_KEY = 'itsm_form_generator_schedule';
    const DATE_KEY = 'itsm_form_generator_schedule:selected_date';
    const RECORDS_KEY = 'itsm_form_generator_schedule:records';
    const FORM_TYPE = 'generator_pm_schedule';
    const FORM_NAME = 'Generator PM Schedule';
    const MODULE_VERSION = 'generator-nonit-component-rowspan-pass140';
    const recordMemoryCache = new Map();
    const QUARTERS = ['1ST QUARTER', '2ND QUARTER', '3RD QUARTER', '4TH QUARTER'];
    let currentDate = '';
    let currentLastUpdated = '';
    let currentSavedBy = '';
    let currentRecordFound = false;
    let currentMode = 'admin';
    let loadSequence = 0;
    let generatorStructureState = null;
    let generatorStructurePeriod = '';
    let generatorStructureSnapshots = new Map();
    let generatorStructureReady = false;
    let generatorStructurePending = null;
    let generatorStructureSignature = '';
    let generatorStructureLastChecked = 0;
    let generatorStructurePollingStarted = false;
    const DEFAULT_STATE={header:{year:String(new Date().getFullYear()),preparedBy:'LAURENCE R. ARIMADO',approvedBy:'MARIA BELLBA B. ATIENZA'},
        rows: [
            { id: 'generator_001', component: 'Generator Engine', task: 'Change Oil', __deleted: false },
            { id: 'generator_002', component: 'Spindle Bearings', task: 'Check and Inspect', __deleted: false },
            { id: 'generator_003', component: 'Axle Bearings', task: 'Check and Inspect', __deleted: false },
            { id: 'generator_004', component: 'Painting /Rust out Parts', task: 'Check and Inspect', __deleted: false }
        ],
        quarters: ['', '', '', '']
    };
    function groupGeneratorStructureRows(rows) {
        const groups = new Map();
        (rows || []).forEach(row => {
            const key = String(row?.component || '').trim().toUpperCase();
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(row);
        });
        return Array.from(groups.values()).flat();
    }

    function getEffectiveGeneratorStructure(year) {
        const target = Number(year) || 0;
        let result = null;
        generatorStructureSnapshots.forEach(snapshot => {
            if (snapshot.year <= target && (!result || snapshot.year > result.year)) {
                result = snapshot;
            }
        });
        return result;
    }

    function applyEffectiveGeneratorStructure(state, period = getSelectedDate()) {
        const year = Number(String(period || '').slice(0, 4));
        const snapshot = getEffectiveGeneratorStructure(year);
        if (snapshot && Array.isArray(state?.rows)) {
            // Only the plan structure is inherited; quarterly accomplishments,
            // dates and signatures remain tied to each original year/record.
            state.rows = JSON.parse(JSON.stringify(snapshot.rows));
        }
        return state;
    }

    async function refreshGeneratorStructureRecords(options = {}) {
        if (generatorStructurePending) return generatorStructurePending;
        if (!options.force && generatorStructureReady &&
            Date.now() - generatorStructureLastChecked < 5000) {
            return { success: true, changed: false };
        }
        const getter = typeof api !== 'undefined'
            ? (api.getSilent || api.get) : null;
        if (typeof getter !== 'function') {
            generatorStructureReady = false;
            throw new Error('Generator structure database API is unavailable.');
        }
        generatorStructurePending = (async () => {
            const result = await getter.call(api, 'getMaintenanceForms', [
                `&formType=${encodeURIComponent(FORM_TYPE)}`,
                '&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
                `&_=${Date.now()}`
            ].join(''));
            if (!result?.success || !Array.isArray(result.records)) {
                throw new Error(result?.message || result?.error ||
                    'Unable to read Generator master structure.');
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
                    rows: groupGeneratorStructureRows(JSON.parse(JSON.stringify(rows)))
                });
            });
            const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
            const changed = signature !== generatorStructureSignature;
            generatorStructureSnapshots = next;
            generatorStructureSignature = signature;
            generatorStructureReady = true;
            generatorStructureLastChecked = Date.now();
            if (changed && options.rerender !== false &&
                document.querySelector('.generator-maintenance-shell')) {
                const current = collectStateFromDom();
                applyEffectiveGeneratorStructure(current, getSelectedDate());
                syncGeneratorStructureState(current);
                saveState(current);
                rerenderCurrentForm(currentMode);
            }
            if (changed && options.rerender !== false) {
                window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
                    detail: { planId: 'generator_pm', formType: FORM_TYPE,
                        source: 'generator-structure-remote' }
                }));
            }
            return { success: true, changed };
        })();
        try {
            return await generatorStructurePending;
        } catch (error) {
            generatorStructureReady = false;
            throw error;
        } finally {
            generatorStructurePending = null;
        }
    }

    function ensureGeneratorStructurePolling() {
        if (generatorStructurePollingStarted) return;
        generatorStructurePollingStarted = true;
        const refreshIfVisible = () => {
            if (document.visibilityState === 'hidden') return;
            refreshGeneratorStructureRecords({ force: true }).catch(error =>
                console.warn('[Generator] Structure refresh deferred:', error));
        };
        window.addEventListener('focus', refreshIfVisible);
        window.setInterval(refreshIfVisible, 30000);
    }
    function isGeneratorStructureDeleted(row) {
        return !!(
            row &&
            typeof row === 'object' &&
            row.__deleted === true
        );
    }

    function getGeneratorStructureState() {
        const period =
            getSelectedDate();

        if (
            generatorStructureState &&
            generatorStructurePeriod === period
        ) {
            return generatorStructureState;
        }

        const cached =
            getCachedRecord(period);

        if (
            cached?.data &&
            typeof cached.data === 'object'
        ) {
            generatorStructureState =
                applyEffectiveGeneratorStructure(
                    normalizeLoadedState(cached.data), period
                );
        } else {
            generatorStructureState =
                cloneDefaultState();

            generatorStructureState.header.year =
                String(
                    new Date(
                        period + 'T00:00:00'
                    ).getFullYear()
                );
            applyEffectiveGeneratorStructure(generatorStructureState, period);
        }

        generatorStructurePeriod =
            period;

        return generatorStructureState;
    }

    function syncGeneratorStructureState(state) {
        generatorStructureState =
            normalizeLoadedState(state);

        generatorStructurePeriod =
            getSelectedDate();

        return generatorStructureState;
    }

    function getNextGeneratorRowId() {
        let max = 0;

        const inspectRows = rows => {
            (rows || []).forEach(row => {
                const match =
                    String(row?.id || '')
                        .match(
                            /^generator_(\d+)$/i
                        );

                if (!match) return;

                max = Math.max(
                    max,
                    Number(match[1]) || 0
                );
            });
        };

        inspectRows(
            DEFAULT_STATE.rows
        );

        inspectRows(
            getGeneratorStructureState()
                ?.rows
        );

        return `generator_${String(
            max + 1
        ).padStart(3, '0')}`;
    }

    function createGeneratorRow(
        component,
        task = ''
    ) {
        return {
            id:
                getNextGeneratorRowId(),
            component:
                String(
                    component || ''
                ).trim(),
            task:
                String(
                    task || ''
                ).trim(),
            __deleted:
                false
        };
    }

    function getGeneratorStructurePlan() {
        const state =
            getGeneratorStructureState();

        return [{
            article:
                'GENERATOR',
            rows:
                Array.isArray(
                    state?.rows
                )
                    ? state.rows
                    : []
        }];
    }

    function getGeneratorStructureAdapter() {
        return {
            getArticles(plan) {
                return Array.isArray(plan)
                    ? plan
                    : [];
            },

            getArticleLabel(article) {
                return String(
                    article?.article ||
                    'GENERATOR'
                ).trim();
            },

            getComponents(article) {
                const rows =
                    Array.isArray(
                        article?.rows
                    )
                        ? article.rows
                        : [];

                const groups = [];
                const byName =
                    new Map();

                rows.forEach(
                    (row, rowIndex) => {
                        if (
                            isGeneratorStructureDeleted(
                                row
                            )
                        ) {
                            return;
                        }

                        const label =
                            String(
                                row?.component ||
                                ''
                            ).trim();

                        if (!label) return;

                        const key =
                            label.toUpperCase();

                        let group =
                            byName.get(key);

                        if (!group) {
                            group = {
                                __generatorComponentGroup:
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

                            groups.push(
                                group
                            );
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
                    component?.name ||
                    ''
                ).trim();
            },

            setComponentLabel(component, value) {
                const label = String(value || '').trim();
                if (!label || !Array.isArray(component?.rows)) return false;
                component.rows.forEach(({ row }) => {
                    if (row && !isGeneratorStructureDeleted(row)) {
                        row.component = label;
                    }
                });
                component.name = label;
                return true;
            },

            getSpecifics(component) {
                return [{
                    __generatorSpecificPlaceholder:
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
                    (specific?.__generatorComponentGroup ? specific : null);

                if (
                    !group ||
                    !Array.isArray(
                        group.rows
                    )
                ) {
                    return [];
                }

                return group.rows
                    .filter(
                        ({ row }) =>
                            !isGeneratorStructureDeleted(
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
                            __generatorTaskRow:
                                row,
                            __generatorTaskRowIndex:
                                rowIndex,
                            text:
                                String(
                                    row?.task ||
                                    ''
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
                const row = task?.__generatorTaskRow;
                const label = String(value || '').trim();
                if (!row || isGeneratorStructureDeleted(row) || !label) return false;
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
                    String(
                        label || ''
                    ).trim();

                if (!normalizedLabel) {
                    return null;
                }

                const duplicate =
                    article.rows.some(
                        row =>
                            !isGeneratorStructureDeleted(
                                row
                            ) &&
                            String(
                                row?.component ||
                                ''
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
                    createGeneratorRow(
                        normalizedLabel,
                        ''
                    );

                article.rows.push(row);

                return {
                    __generatorComponentGroup:
                        true,
                    name:
                        normalizedLabel,
                    rows: [{
                        row,
                        rowIndex:
                            article.rows.length -
                            1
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
                    (specific?.__generatorComponentGroup ? specific : null);

                if (
                    !group ||
                    !Array.isArray(
                        group.allRows
                    )
                ) {
                    return null;
                }

                const normalizedLabel =
                    String(
                        label || ''
                    ).trim();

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
                                !isGeneratorStructureDeleted(
                                    row
                                ) &&
                                !String(
                                    row.task ||
                                    ''
                                ).trim()
                        );

                if (blankRow) {
                    blankRow.task =
                        normalizedLabel;

                    return {
                        __generatorTaskRow:
                            blankRow,
                        text:
                            normalizedLabel
                    };
                }

                const row =
                    createGeneratorRow(
                        group.name,
                        normalizedLabel
                    );

                const lastIndex = group.allRows.reduce((index, item, position) =>
                    String(item?.component || '').trim().toUpperCase() ===
                    group.name.trim().toUpperCase() ? position : index, -1);
                group.allRows.splice(lastIndex + 1, 0, row);

                return {
                    __generatorTaskRow:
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
                            isGeneratorStructureDeleted(
                                row
                            )
                        ) {
                            return;
                        }

                        row.__deleted =
                            true;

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
                    task?.__generatorTaskRow;

                if (
                    !row ||
                    isGeneratorStructureDeleted(
                        row
                    )
                ) {
                    return false;
                }

                row.__deleted =
                    true;

                row.__deletedAt =
                    new Date()
                        .toISOString();

                return true;
            }
        };
    }

    async function persistGeneratorStructureLegacy({
        plan
    } = {}) {
        const article =
            Array.isArray(plan)
                ? plan[0]
                : null;

        if (
            !article ||
            !Array.isArray(
                article.rows
            )
        ) {
            throw new Error(
                'Generator maintenance structure is unavailable.'
            );
        }

        const period =
            getSelectedDate();

        const state =
            normalizeLoadedState(
                getGeneratorStructureState()
            );

        state.rows =
            article.rows.map(
                row => ({
                    id:
                        String(
                            row?.id || ''
                        ).trim() ||
                        getNextGeneratorRowId(),
                    component:
                        String(
                            row?.component ||
                            ''
                        ),
                    task:
                        String(
                            row?.task || ''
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

        syncGeneratorStructureState(
            state
        );

        saveState(state);

        if (
            typeof api ===
                'undefined' ||
            typeof api.post !==
                'function'
        ) {
            console.warn(
                'Generator structure was updated locally, but the database API is unavailable.'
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
                'Unable to save the Generator maintenance structure.'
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
            ...(
                state.__record_meta ||
                {}
            ),
            savedBy:
                currentSavedBy,
            savedAt:
                currentLastUpdated
        };

        syncGeneratorStructureState(
            state
        );

        saveState(state);

        setCachedRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy
        );

        publishGeneratorAuthoritativeRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy,
            result,
            'generator-structure-save'
        );

        return result;
    }

    async function persistGeneratorStructure({ plan } = {}) {
        const article = Array.isArray(plan) ? plan[0] : null;
        if (!article || !Array.isArray(article.rows)) {
            throw new Error('Generator maintenance structure is unavailable.');
        }
        if (!generatorStructureReady) {
            throw new Error('Generator master structure is still loading. Try again.');
        }
        if (typeof api === 'undefined' || typeof api.post !== 'function') {
            throw new Error('Generator master structure database API is unavailable.');
        }
        const period = getSelectedDate();
        const effectiveYear = Number(period.slice(0, 4));
        if (!Number.isInteger(effectiveYear) || effectiveYear < 2026) {
            throw new Error('Historical Generator structures before 2026 cannot be edited.');
        }
        const rows = groupGeneratorStructureRows(article.rows.map(row => ({
            id: String(row?.id || '').trim() || getNextGeneratorRowId(),
            component: String(row?.component || ''),
            task: String(row?.task || ''),
            __deleted: row?.__deleted === true,
            __deletedAt: String(row?.__deletedAt || '')
        })));
        const current = generatorStructureSnapshots.get(effectiveYear);
        const expectedRevision = Number(current?.revision) || 0;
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
                    plan: [{ article: 'GENERATOR', rows }],
                    effectiveYear,
                    __structure_meta: {
                        revision: expectedRevision,
                        effectiveYear,
                        savedBy,
                        savedAt: new Date().toISOString()
                    }
                }
            });
        } catch (error) {
            await refreshGeneratorStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw error;
        }
        if (!result?.success) {
            await refreshGeneratorStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw new Error(result?.message || result?.error ||
                'The Generator master structure was not saved.');
        }
        const revision = Number(result.structureRevision) || expectedRevision + 1;
        generatorStructureSnapshots.set(effectiveYear, {
            year: effectiveYear,
            revision,
            rows: JSON.parse(JSON.stringify(rows))
        });
        generatorStructureSignature =
            JSON.stringify([...generatorStructureSnapshots].sort((a, b) => a[0] - b[0]));
        generatorStructureReady = true;
        generatorStructureLastChecked = Date.now();
        const state = normalizeLoadedState(getGeneratorStructureState());
        state.rows = JSON.parse(JSON.stringify(rows));
        syncGeneratorStructureState(state);
        saveState(state);
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
            detail: {
                planId: 'generator_pm',
                formType: FORM_TYPE,
                effectiveYear,
                revision,
                source: 'generator-structure-save'
            }
        }));
        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
            detail: { formType: FORM_TYPE, period, source: 'generator-structure-save' }
        }));
        return result;
    }

    function registerGeneratorStructureManager() {
        if (
            typeof window ===
                'undefined' ||
            !window
                .nonITMaintenanceStructureManager
        ) {
            return false;
        }

        if (
            window
                .nonITMaintenanceStructureManager
                .hasPlan?.(
                    'generator_pm'
                )
        ) {
            return true;
        }

        window
            .nonITMaintenanceStructureManager
            .registerPlan({
                id:
                    'generator_pm',
                label:
                    'Generator Preventive Maintenance Schedule',

                getPlan: () =>
                    getGeneratorStructurePlan(),

                getMode: () =>
                    currentMode,

                canManage: () =>
                    currentMode === 'admin' &&
                    generatorStructureReady &&
                    Number(getSelectedDate().slice(0, 4)) >= 2026,

                supportedTypes: [
                    'general',
                    'task'
                ],

                hierarchyLevels: [
                    'article',
                    'general',
                    'task'
                ],

                taskParentType: 'general',

                adapter:
                    getGeneratorStructureAdapter(),

                persistStructure:
                    persistGeneratorStructure,

                rerender: () => {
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

                    return true;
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
        if (!period || !state || typeof state !== 'object' || Array.isArray(state)) return;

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

        generatorStructureState =
            null;

        generatorStructurePeriod =
            '';
    }

    function formatRecordStatusDate(value) {
        if (!value) return 'Not saved yet';
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) return String(value);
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

    function publishGeneratorAuthoritativeRecord(
        period,
        value,
        lastUpdated = '',
        savedBy = '',
        result = null,
        source = 'generator-authoritative-save'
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
                    'Generator realtime broadcast failed:',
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
        if (!state || typeof state !== 'object' || Array.isArray(state)) {
            next.header.year = String(new Date(getSelectedDate() + 'T00:00:00').getFullYear());
            return next;
        }
        next.header.year=String(state.header?.year??new Date(getSelectedDate()+'T00:00:00').getFullYear());
        next.header.preparedBy=String(state.header?.preparedBy||'LAURENCE R. ARIMADO');
        next.header.approvedBy=String(state.header?.approvedBy||'MARIA BELLBA B. ATIENZA');
        if (Array.isArray(state.rows)) {
            next.rows = state.rows.map(
                (row, index) => {
                    const fallback =
                        DEFAULT_STATE.rows?.[
                            index
                        ] || {};

                    return {
                        id:
                            String(
                                row?.id ||
                                fallback?.id ||
                                `generator_${String(
                                    index + 1
                                ).padStart(
                                    3,
                                    '0'
                                )}`
                            ).trim(),
                        component:
                            String(
                                row?.component ??
                                fallback?.component ??
                                ''
                            ),
                        task:
                            String(
                                row?.task ??
                                fallback?.task ??
                                ''
                            ),
                        __deleted:
                            row?.__deleted ===
                            true,
                        __deletedAt:
                            String(
                                row?.__deletedAt ||
                                ''
                            )
                    };
                }
            );
        }
        if (Array.isArray(state.quarters)) {
            next.quarters = Array.from({ length: 4 }, (_, index) =>
                normalizeStatus(state.quarters[index])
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
                        <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Viewing Date</span>
                        <div class="relative">
                            <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                            <input type="date"
                                   id="generator-pm-record-date"
                                   value="${selectedDate}"
                                   onchange="generatorScheduleShared.loadDate(this.value, '${currentMode}')"
                                   class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                        </div>
                    </label>
                    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>
                        <p id="generator-pm-record-status" class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">
                            ${statusText}
                        </p>
                    </div>
                </div>
            </section>
        `;
    }
    function rerenderCurrentForm(mode = currentMode) {
        const container = mode === 'user'
            ? document.getElementById('user-maintenance-mount-point')
            : document.getElementById('maintenance-form-display');
        if (!container) return;
        container.innerHTML = render(mode, { skipInitialize: true });
        window.requestAnimationFrame(() => {
            bindScreenFit();
            fitScreenForm();
        });
    }
    function withTimeout(promise, timeoutMs = 12000) {
        return Promise.race([
            promise,
            new Promise((_, reject) => {
                window.setTimeout(() => {
                    reject(new Error('Generator PM database request timed out.'));
                }, timeoutMs);
            })
        ]);
    }
    function getGeneratorRecordPayload(record) {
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

    function getGeneratorActivityCount(value) {
        const state = normalizeLoadedState(
            value?.data &&
            typeof value.data === 'object' &&
            !Array.isArray(value.data)
                ? value.data
                : value
        );

        let count = 0;
        state.quarters.forEach((status) => {
            if (normalizeStatus(status)) {
                count += 1;
            }
        });
        return count;
    }

    function getGeneratorRecordUpdatedAt(record) {
        return String(
            record?.lastUpdated ||
            record?.last_updated ||
            record?.updatedAt ||
            record?.updated_at ||
            ''
        );
    }

    async function fetchGeneratorRecordFromDatabase(period) {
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
                error: 'Generator PM database API is unavailable.'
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
                        'Generator PM database request failed.'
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
                        getGeneratorRecordPayload(record);

                    return {
                        record,
                        data,
                        period: String(
                            record?.period || ''
                        ).trim(),
                        updatedAt:
                            getGeneratorRecordUpdatedAt(record),
                        activityCount:
                            data &&
                            typeof data === 'object'
                                ? getGeneratorActivityCount(data)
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
                    sourceSheet: 'Generator_Monitoring'
                };
            }

            const meaningfulCandidates =
                candidates.filter(
                    (item) => item.activityCount > 0
                );

            const selected =
                meaningfulCandidates[0] ||
                candidates[0];

            const sourceRecord = selected.record;

            console.info(
                '[Generator] Dedicated database snapshot selected',
                {
                    year: selectedYear,
                    requestedPeriod: selectedPeriod,
                    sourceSheet: String(
                        sourceRecord?.sourceSheet ||
                        'Generator_Monitoring'
                    ),
                    candidateCount: candidates.length,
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
                        meaningfulCandidates.length
                            ? 'newest-meaningful-record'
                            : 'newest-valid-record'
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
                    'Generator_Monitoring'
                ),
                data: selected.data,
                source:
                    selected.period === selectedYear
                        ? 'generator-year-record'
                        : 'generator-dated-history'
            };
        } catch (error) {
            return {
                success: false,
                found: false,
                error:
                    error?.message ||
                    'Generator PM database request failed.'
            };
        }
    }

    async function loadDate(date, mode = currentMode, options = {}) {
        const period = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
        currentMode = mode === 'user' ? 'user' : 'admin';
        saveSelectedDate(period);
        const sequence = ++loadSequence;
        const status = document.getElementById('generator-pm-record-status');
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
                fetchGeneratorRecordFromDatabase(period),
                refreshGeneratorStructureRecords({ force: true, rerender: false })
                    .catch(error => {
                        console.warn('[Generator] Master structure load failed:', error);
                        return { success: false };
                    })
            ]);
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
                    'The database did not return a valid Generator PM response.';
            }
        } catch (error) {
            console.error('Generator PM database load failed:', error);
            loadError = error?.message || 'Unable to load Generator PM from the database.';
        }
        if (!loadedState && loadError) {
            clearCurrentState();
        }
        if (loadedState) {
            loadedState = normalizeLoadedState(loadedState);
            loadedState.header.year = String(new Date(period + 'T00:00:00').getFullYear());
            applyEffectiveGeneratorStructure(loadedState, period);
            saveState(loadedState);
            setCachedRecord(period, loadedState, lastUpdated, savedBy);
        } else {
            clearCurrentState();
        }
        currentRecordFound = found;
        currentLastUpdated = lastUpdated;
        currentSavedBy = savedBy;
        if (sequence !== loadSequence) return;
        if (options.rerender !== false) {
            rerenderCurrentForm(currentMode);
        }
        window.requestAnimationFrame(() => {
            const refreshedStatus = document.getElementById('generator-pm-record-status');
            if (!refreshedStatus) return;
            refreshedStatus.classList.remove('text-red-600', 'text-slate-500');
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
            refreshedStatus.textContent = 'No saved record for this date';
            refreshedStatus.classList.add('text-slate-500');
        });
    }
    function initialize(mode = currentMode) {
        currentMode = mode === 'user' ? 'user' : 'admin';
        ensureGeneratorStructurePolling();
        const period = getSelectedDate();
        window.setTimeout(() => {
            loadDate(period, currentMode, { force: true, rerender: true });
        }, 0);
    }
    function cloneDefaultState() {
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
    function normalizeStatus(value) {
        if (value === true) return 'checked';
        if (value === false || value === null || value === undefined) return '';
        const normalized = String(value).trim().toLowerCase();
        if (!normalized) return '';
        if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) {
            return 'checked';
        }
        if (['x', 'no', 'not inspected', 'not monitored', 'not accomplished', 'false'].includes(normalized)) {
            return 'x';
        }
        // Compatibility with old free-text quarter entries:
        // any non-empty legacy value is treated as previously marked/accomplished.
        return 'checked';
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
            generatorStructureState &&
            generatorStructurePeriod ===
                period
        ) {
            const live =
                normalizeLoadedState(
                    generatorStructureState
                );

            live.header.year =
                String(
                    new Date(
                        period +
                        'T00:00:00'
                    ).getFullYear()
                );

            return applyEffectiveGeneratorStructure(live, period);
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

            return applyEffectiveGeneratorStructure(normalized, period);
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

        return applyEffectiveGeneratorStructure(state, period);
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

        generatorStructureState =
            normalized;

        generatorStructurePeriod =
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
                '[data-generator-key="header:year"]'
            )?.value||
            existing.header?.year||
            DEFAULT_STATE.header.year;

        state.header.preparedBy=
            document.querySelector(
                '[data-generator-key="header:preparedBy"]'
            )?.value||
            existing.header?.preparedBy||
            DEFAULT_STATE.header.preparedBy;

        state.header.approvedBy=
            document.querySelector(
                '[data-generator-key="header:approvedBy"]'
            )?.value||
            existing.header?.approvedBy||
            DEFAULT_STATE.header.approvedBy;
        document.querySelectorAll('[data-generator-key^="quarter:"]').forEach((element) => {
            const [, quarterIndex] = element.dataset.generatorKey.split(':');
            state.quarters[Number(quarterIndex)] = normalizeStatus(element.value);
        });
        return state;
    }
    function renderYearField(value, readOnly) {
        const classes = readOnly
            ? 'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed'
            : 'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';
        return `<input type="text" value="${value}" ${readOnly ? 'readonly' : ''} class="${classes}" data-generator-key="header:year" onchange="generatorScheduleShared.scheduleAutoSave()">`;
    }
    function renderQuarterCell(value, readOnly, key) {
        const status = normalizeStatus(value);
        const editable = !readOnly;
        return `
            <div class="generator-status-cell ${editable ? 'generator-status-editable' : 'generator-status-locked'} ${status === 'checked' ? 'is-checked' : ''} ${status === 'x' ? 'is-x' : ''}"
                 ${editable ? 'onclick="generatorScheduleShared.cycleStatus(this)"' : ''}
                 title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">
                <input type="hidden"
                       class="generator-status-value"
                       value="${status}"
                       data-generator-key="${key}">
                <span class="generator-status-symbol ${status === 'x' ? 'is-x' : ''}"
                      aria-hidden="true">${getStatusSymbol(status)}</span>
            </div>
        `;
    }
    function cycleStatus(cell) {
        if (!cell || cell.classList.contains('generator-status-locked')) return;
        const input = cell.querySelector('.generator-status-value');
        const symbol = cell.querySelector('.generator-status-symbol');
        if (!input || !symbol) return;
        const current = normalizeStatus(input.value);
        const next =
            current === ''
                ? 'checked'
                : (current === 'checked' ? 'x' : '');
        input.value = next;
        symbol.textContent = getStatusSymbol(next);
        symbol.classList.toggle('is-x', next === 'x');
        cell.classList.toggle('is-checked', next === 'checked');
        cell.classList.toggle('is-x', next === 'x');
        scheduleAutoSave();
    }
    function renderRows(state, readOnly) {
        const visibleRows =
            groupGeneratorStructureRows(
                (state.rows || []).filter(
                    row => !isGeneratorStructureDeleted(row)
                )
            );

        const componentCounts = new Map();
        const componentKey = row => String(row?.component || '').trim().toUpperCase();
        visibleRows.forEach(row => {
            const key = componentKey(row);
            componentCounts.set(key, (componentCounts.get(key) || 0) + 1);
        });

        return visibleRows.map(
            (row, visibleIndex) => {
                const key = componentKey(row);
                const isFirstComponentRow = visibleIndex === 0 ||
                    componentKey(visibleRows[visibleIndex - 1]) !== key;
                return `
            <tr>
                ${visibleIndex === 0 ? `<td rowspan="${visibleRows.length}" class="border border-black p-2 text-center align-middle font-bold uppercase">Generator</td>` : ''}
                ${isFirstComponentRow ? `<td rowspan="${componentCounts.get(key)}" class="border border-black p-2 text-center align-middle">${row.component}</td>` : ''}
                <td class="border border-black p-2 text-center align-middle">${row.task}</td>
                ${visibleIndex === 0 ? state.quarters.map((value, quarterIndex) => `<td rowspan="${visibleRows.length}" class="border border-black p-0 align-middle">${renderQuarterCell(value, readOnly, `quarter:${quarterIndex}`)}</td>`).join('') : ''}
            </tr>
        `;
            }
        ).join('');
    }
    function renderActions(mode) {
        if (mode === 'admin') {
            return `
                <div class="max-w-[1400px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                    <button onclick="generatorScheduleShared.printForm()" class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">
                        <i class="fa-solid fa-print text-lg"></i> Print Form
                    </button>
                    <button onclick="generatorScheduleAdmin.save()" class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">
                        Save Generator Form
                    </button>
                </div>
            `;
        }
        return `
            <div class="max-w-[1400px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                <button type="button" data-maintenance-print onclick="generatorScheduleShared.printForm()" class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
            </div>
        `;
    }
    function fitScreenForm() {
        const host = document.querySelector('[data-generator-fit-host]');
        const sheet = document.querySelector('[data-generator-fit-sheet]');
        const table = sheet?.querySelector('.generator-maintenance-table');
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
        if (window.__generatorFitHandler) {
            window.removeEventListener('resize', window.__generatorFitHandler);
        }
        window.__generatorFitHandler = () => {
            window.requestAnimationFrame(() => fitScreenForm());
        };
        window.addEventListener('resize', window.__generatorFitHandler);
    }
    function render(mode = 'admin', options = {}) {
        currentMode = mode === 'user' ? 'user' : 'admin';
        const state = loadState();
        const canEditSchedule = currentMode === 'admin' || currentMode === 'user';
        const readOnlyYear = currentMode === 'user';
        const isAdmin = currentMode === 'admin';
        if (!options.skipInitialize) {
            initialize(currentMode);
        }
        return `
            <div class="generator-maintenance-shell space-y-5">
                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div class="min-w-0">
                            <div class="mb-1 flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                                    <i class="fa-solid fa-bolt"></i>
                                    Generator PM Schedule
                                </span>
                                <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                    <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                    ${isAdmin ? 'Admin / IT Focal' : 'User'}
                                </span>
                            </div>
                            <h3 class="text-lg font-bold text-slate-900">Generator Preventive Maintenance Schedule</h3>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                Monitor quarterly preventive maintenance status for the generator engine, bearings and exterior condition.
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            ${
                                isAdmin &&
                                window.nonITMaintenanceStructureManager
                                    ? window.nonITMaintenanceStructureManager.renderButtons('generator_pm')
                                    : ''
                            }
                            <button type="button"
                                    data-maintenance-print
                                    onclick="generatorScheduleShared.printForm()"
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
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <i class="fa-solid fa-calendar-check"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Quarterly Schedule</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Mark each quarter as ✓ accomplished/inspected, X not accomplished/not inspected, or leave blank.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-screwdriver-wrench"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Preventive Maintenance</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Covers engine oil, spindle bearings, axle bearings and painting/rust-out inspection.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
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
                    [data-generator-fit-host] {
                        overflow-x: auto;
                        overflow-y: hidden;
                    }
                    [data-generator-fit-sheet] {
                        transform-origin: top left;
                    }
                    .generator-maintenance-table {
                        min-width: 980px;
                        table-layout: fixed;
                        border-collapse: collapse;
                    }
                    .generator-maintenance-table th,
                    .generator-maintenance-table td {
                        border-color: #cbd5e1 !important;
                    }
                    .generator-maintenance-table thead th {
                        background: #f8fafc !important;
                        color: #475569;
                        font-weight: 800;
                        letter-spacing: .035em;
                    }
                    .generator-maintenance-table tbody tr:hover > td {
                        background-color: #f8fafc;
                    }
                    .generator-maintenance-table textarea {
                        color: #334155;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .generator-maintenance-table textarea:hover:not([readonly]) {
                        background: #f8fafc;
                    }
                    .generator-maintenance-table textarea:focus {
                        background: #fef9c3 !important;
                        box-shadow: inset 0 0 0 1px #fde68a;
                    }
                    .generator-year-input {
                        min-width: 86px;
                    }
                    .generator-status-cell {
                        width: 100%;
                        min-height: 120px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        user-select: none;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .generator-status-editable {
                        cursor: pointer;
                    }
                    .generator-status-editable:hover {
                        background: #eff6ff;
                        box-shadow: inset 0 0 0 1px #bfdbfe;
                    }
                    .generator-status-cell.is-checked {
                        background: #ecfdf5;
                    }
                    .generator-status-cell.is-x {
                        background: #fef2f2;
                    }
                    .generator-status-value {
                        display: none !important;
                    }
                    .generator-status-symbol {
                        display: inline-flex;
                        min-width: 24px;
                        min-height: 24px;
                        align-items: center;
                        justify-content: center;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 22px;
                        line-height: 1;
                        font-weight: 800;
                        color: #047857;
                    }
                    .generator-status-symbol.is-x {
                        font-size: 20px;
                        color: #b91c1c;
                    }
                    .generator-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}
                    .generator-signatory-input:hover{background:#f8fafc!important}
                    .generator-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                    @media (max-width: 899px) {
                        [data-generator-fit-sheet] {
                            width: max-content !important;
                            zoom: 1 !important;
                        }
                    }
                    @media print {
                        @page {
                            size: A4 landscape;
                            margin: 8mm;
                        }
                    }
                </style>
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-generator-fit-host>
                    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p class="text-xs font-bold text-slate-800">Generator Preventive Maintenance Worksheet</p>
                            <p class="mt-0.5 text-[11px] text-slate-500">
                                The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                            </p>
                        </div>
                        <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <i class="fa-solid fa-table-columns"></i>
                            Dedicated maintenance form
                        </div>
                    </div>
                    <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-generator-fit-sheet>
                        <div class="generator-print-content">
                            <div class="generator-print-header px-4 pb-4 pt-6 text-center">
                                <p class="text-xs text-slate-600">Republic of the Philippines</p>
                                <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY</p>
                                <p class="text-xs uppercase font-bold text-slate-900">ALBAY PROVINCIAL OFFICE</p>
                                <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                                <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">Generator Preventive Maintenance Schedule</h2>
                                <div class="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                                    <span class="font-semibold uppercase text-slate-500">For the Year:</span>
                                    <div class="generator-year-input">
                                        ${renderYearField(state.header.year, readOnlyYear)}
                                    </div>
                                </div>
                            </div>
                            <div class="generator-print-table overflow-x-auto">
                                <table class="generator-maintenance-table w-full border-collapse border border-slate-300 bg-white">
                                    <thead>
                                        <tr class="text-center font-bold uppercase text-[10px]">
                                            <th rowspan="2" class="border p-2 w-28">Articles</th>
                                            <th rowspan="2" class="border p-2 w-44">Component</th>
                                            <th rowspan="2" class="border p-2 w-40">Task</th>
                                            <th colspan="4" class="border p-2">Frequency - Quarterly</th>
                                        </tr>
                                        <tr class="text-center font-bold text-[10px]">
                                            ${QUARTERS.map((quarter) => `<th class="border p-2 min-w-[120px]">${quarter}</th>`).join('')}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${renderRows(state, !canEditSchedule)}
                                    </tbody>
                                </table>
                            </div>
                            <div class="generator-print-note mt-4 px-4 text-[11px] text-slate-500 no-print">
                                <i class="fa-solid fa-pen-to-square mr-1"></i>
                                Quarterly maintenance status cells are editable by both Admin and User. Click to cycle blank → ✓ → X → blank.
                            </div>
                            <div class="generator-print-signatures mt-12 grid grid-cols-1 gap-12 px-8 pb-8 md:grid-cols-2 text-xs">
                                <div class="text-center">
                                    <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>
                                    <input type="text" value="${String(state.header.preparedBy||'LAURENCE R. ARIMADO').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" data-generator-key="header:preparedBy" oninput="generatorScheduleShared.scheduleAutoSave()" class="generator-signatory-input signature-name w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100">
                                    <p class="mt-1 text-[10px] italic text-slate-500">IT Focal</p>
                                </div>
                                <div class="text-center">
                                    <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>
                                    <input type="text" value="${String(state.header.approvedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" data-generator-key="header:approvedBy" oninput="generatorScheduleShared.scheduleAutoSave()" class="generator-signatory-input signature-name w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100">
                                    <p class="mt-1 text-[10px] italic text-slate-500">Supervising TESDS</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
                <script>
                    setTimeout(function () {
                        if (window.generatorScheduleShared) {
                            if (typeof window.generatorScheduleShared.bindScreenFit === 'function') {
                                window.generatorScheduleShared.bindScreenFit();
                            }
                            if (typeof window.generatorScheduleShared.fitScreenForm === 'function') {
                                window.generatorScheduleShared.fitScreenForm();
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
            alert('Generator Preventive Maintenance Schedule is not available for printing.');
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
        clone.removeAttribute('data-generator-fit-sheet');
        // Convert year field to plain print text.
        const sourceYear = printArea.querySelector('[data-generator-key="header:year"]');
        const clonedYear = clone.querySelector('[data-generator-key="header:year"]');
        if (sourceYear && clonedYear) {
            const yearText = clone.ownerDocument.createElement('span');
            yearText.className = 'generator-print-year';
            yearText.textContent = String(sourceYear.value || '').trim();
            clonedYear.replaceWith(yearText);
        }
        // Convert editable signatory fields to clean printable text.
        const sourceSignatories=printArea.querySelectorAll('.generator-signatory-input');
        const clonedSignatories=clone.querySelectorAll('.generator-signatory-input');
        sourceSignatories.forEach((sourceField,index)=>{
            const targetField=clonedSignatories[index];
            if(!targetField)return;
            const value=clone.ownerDocument.createElement('div');
            value.className='generator-print-signatory-name signature-name';
            value.textContent=String(sourceField.value||'').trim();
            targetField.replaceWith(value);
        });
        // Synchronize current ✓ / X values in the cloned print copy.
        const sourceStatusInputs =
            printArea.querySelectorAll('.generator-status-value');
        const clonedStatusInputs =
            clone.querySelectorAll('.generator-status-value');
        sourceStatusInputs.forEach((sourceInput, index) => {
            const targetInput = clonedStatusInputs[index];
            if (!targetInput) return;
            const status = normalizeStatus(sourceInput.value);
            const wrapper =
                targetInput.closest('.generator-status-cell');
            const symbol =
                wrapper?.querySelector('.generator-status-symbol');
            targetInput.value = status;
            if (symbol) {
                symbol.textContent =
                    getStatusSymbol(status);
                symbol.classList.toggle(
                    'is-x',
                    status === 'x'
                );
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
            .generator-print-sheet {
                width: 265mm;
                max-width: 265mm;
                margin: 0 auto;
                padding-top: 5mm;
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
            .generator-print-content {
                width: 100% !important;
                display: block !important;
            }
            .generator-print-header {
                width: 100% !important;
                text-align: center !important;
                margin: 0 0 7mm 0 !important;
                padding: 0 !important;
            }
            .generator-print-header p {
                margin: 0.5px 0 !important;
                font-size: 8px !important;
                line-height: 1.1 !important;
            }
            .generator-print-header p:nth-child(2) {
                font-size: 10px !important;
                font-weight: 700 !important;
            }
            .generator-print-header h2 {
                margin: 3mm 0 0 !important;
                font-size: 15px !important;
                line-height: 1.15 !important;
            }
            .generator-print-header .mt-2 {
                margin-top: 2.5mm !important;
                font-size: 10px !important;
            }
            .generator-print-year {
                display: inline-block;
                min-width: 30mm;
                text-align: center;
                font-size: 10px;
                font-weight: 700;
                border-bottom: 0.7px solid #000000;
                padding: 0 2mm 1mm;
            }
            .generator-print-table {
                width: 100% !important;
                margin: 0 auto !important;
                overflow: visible !important;
            }
            .generator-print-table table {
                width: 100% !important;
                margin: 0 auto !important;
                table-layout: fixed !important;
                border-collapse: collapse !important;
                border: 1.3px solid #000000 !important;
                font-size: 8.5px !important;
            }
            .generator-print-table th,
            .generator-print-table td {
                border: 0.7px solid #000000 !important;
                padding: 2.2px 3px !important;
                vertical-align: middle !important;
                line-height: 1.12 !important;
                color: #000000 !important;
                background: #ffffff !important;
                overflow-wrap: break-word !important;
            }
            .generator-print-table th:nth-child(n+4),
            .generator-print-table td:nth-child(n+4) {
                text-align: center !important;
                overflow: hidden !important;
            }
            .generator-print-table thead tr:nth-child(2) th {
                width: 25% !important;
            }
            .generator-print-table th {
                text-align: center !important;
                font-size: 7.5px !important;
                font-weight: 700 !important;
                background: #f1f5f9 !important;
            }
            .generator-status-cell {
                min-height: 27mm !important;
                height: 27mm !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                background: transparent !important;
                box-shadow: none !important;
            }
            .generator-status-symbol,
            .generator-status-symbol.is-x {
                color: #000000 !important;
                font-size: 13px !important;
                line-height: 1 !important;
            }
            .generator-print-note {
                width: 100% !important;
                margin: 5mm auto 0 !important;
                font-size: 8px !important;
                color: #334155 !important;
                text-align: left !important;
            }
            .generator-print-signatures {
                width: 100% !important;
                margin: 17mm auto 0 !important;
                padding: 0 !important;
                display: grid !important;
                grid-template-columns: 1fr 1fr !important;
                column-gap: 38mm !important;
                font-size: 8px !important;
            }
            .generator-print-signatures > div {
                text-align: center !important;
            }
            .generator-print-signatures > div > p:first-child {
                margin: 0 0 11mm 0 !important;
                text-align: left !important;
                font-size: 8px !important;
                font-style: normal !important;
            }
            .generator-print-signatures .signature-name {
                margin: 0 !important;
                padding: 0 !important;
                border: 0 !important;
                border-bottom: 0 !important;
                font-size: 10px !important;
                line-height: 1.1 !important;
                font-weight: 700 !important;
                text-transform: uppercase !important;
            }
            .generator-print-signatory-name{width:100%!important;text-align:center!important}
            .generator-print-signatures .signature-name + p {
                margin: 2mm 0 0 !important;
                font-size: 8px !important;
                font-style: italic !important;
            }
            .no-print {
                display: none !important;
            }
        `;
        window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'generator-print-sheet');
    }
    async function runDirectAutoSave(period, state) {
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

        try {
            if (
                typeof api === 'undefined' ||
                typeof api.post !== 'function'
            ) {
                throw new Error(
                    'Generator PM database API is unavailable.'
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
                    'Generator PM autosave failed.'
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
                    'generator-pm-record-status'
                );

            if (status) {
                status.textContent =
                    formatRecordStatusLine(
                        currentLastUpdated,
                        currentSavedBy
                    );
                status.classList.remove(
                    'text-red-600',
                    'text-slate-500'
                );
                status.classList.add(
                    'text-slate-700'
                );
            }

            publishGeneratorAuthoritativeRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy,
                result,
                'generator-authoritative-autosave'
            );
        } catch (error) {
            console.error(
                'Generator PM autosave failed:',
                error
            );

            const status =
                document.getElementById(
                    'generator-pm-record-status'
                );

            if (status) {
                status.textContent =
                    'Save failed · ' +
                    (error?.message || 'Unable to save.');
                status.classList.remove(
                    'text-slate-500',
                    'text-slate-700'
                );
                status.classList.add(
                    'text-red-600'
                );
            }
        }
    }

    function scheduleAutoSave() {
        const period = getSelectedDate();
        const state = collectStateFromDom();
        api.scheduleMaintenanceAutosave(FORM_TYPE, period, () => runDirectAutoSave(period, state), 700);
        return {success:true,scheduled:true,mode:'direct-api-dedicated-sheet',period,delayMs:700};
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
                error: 'Generator PM database API is unavailable.'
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
                    'generator-pm-record-status'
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

            publishGeneratorAuthoritativeRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy,
                result,
                'generator-authoritative-save'
            );
        }

        return result;
    }

    async function applyGpmpStatusUpdate(update = {},statusArg,dateArg) {
        if(!update||typeof update!=='object'||Array.isArray(update)){
            update={
                quarterIndex:update,
                status:statusArg,
                date:dateArg
            };
        }

        const quarterIndex=Number(update.quarterIndex);
        const status=normalizeStatus(update.status);
        const requestedDate=String(update.date||update.period||'').trim();
        const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ?requestedDate
            :getSelectedDate();

        if(
            !Number.isInteger(quarterIndex)||
            quarterIndex<0||
            quarterIndex>3
        ){
            return{
                success:false,
                synced:false,
                error:'Invalid Generator GPMP quarter target.'
            };
        }

        if(
            typeof api==='undefined'||
            typeof api.post!=='function'
        ){
            return{
                success:false,
                synced:false,
                error:'Generator PM database API is unavailable.'
            };
        }

        let sourceState=null;

        try{
            const current=
                await fetchGeneratorRecordFromDatabase(period);

            if(
                current?.success&&
                current?.found&&
                current?.data&&
                typeof current.data==='object'
            ){
                sourceState=
                    current.data.data&&
                    typeof current.data.data==='object'&&
                    !Array.isArray(current.data.data)
                        ?current.data.data
                        :current.data;
            }
        }catch(error){
            console.warn(
                'Generator GPMP source refresh failed before save:',
                error
            );
        }

        const normalized=
            normalizeLoadedState(
                sourceState||
                cloneDefaultState()
            );

        if(
            !Array.isArray(normalized.quarters)||
            quarterIndex>=normalized.quarters.length
        ){
            return{
                success:false,
                synced:false,
                error:'Generator GPMP target no longer matches the maintenance form structure.'
            };
        }

        const editBasis = JSON.parse(JSON.stringify(normalized));
        normalized.quarters[quarterIndex]=status;

        const savedBy=
            getCurrentSaverName()||
            currentSavedBy||
            'System User';
        const saveStartedAt=
            new Date().toISOString();

        normalized.header={
            ...(normalized.header||{}),
            year:String(
                new Date(period+'T00:00:00').getFullYear()
            )
        };

        normalized.__record_meta={
            ...(normalized.__record_meta&&typeof normalized.__record_meta==='object'
                ?normalized.__record_meta
                :{}),
            savedBy,
            savedAt:saveStartedAt
        };

        const result=
            await api.post(
                'saveMaintenanceForm',
                {
                    form_type:FORM_TYPE,
                    formType:FORM_TYPE,
                    form_name:FORM_NAME,
                    formName:FORM_NAME,
                    role:'shared',
                    period,
                    recordId:[
                        FORM_TYPE,
                        'shared',
                        period
                    ].join(':'),
                    saved_by:savedBy,
                    savedBy,
                    editBasis,
                    maintenanceEditSource: 'override',
                    data:normalized
                }
            );

        if (result?.success && result.data) Object.assign(normalized, result.data);
        if(result?.success){
            currentRecordFound=true;
            currentLastUpdated=
                result.lastUpdated||
                result.updated_at||
                result.updatedAt||
                saveStartedAt;

            currentSavedBy=
                getSavedByFromRecord(
                    result,
                    normalized
                )||savedBy;

            normalized.__record_meta={
                ...(normalized.__record_meta||{}),
                savedBy:currentSavedBy,
                savedAt:currentLastUpdated
            };

            if(period===getSelectedDate()){
                saveState(normalized);
                setCachedRecord(
                    period,
                    normalized,
                    currentLastUpdated,
                    currentSavedBy
                );

                rerenderCurrentForm(
                    currentMode
                );
            }

            const authoritativeRecord =
                publishGeneratorAuthoritativeRecord(
                    period,
                    normalized,
                    currentLastUpdated,
                    currentSavedBy,
                    result,
                    'generator-admin-override'
                );

            try {
                window.dispatchEvent(
                    new CustomEvent(
                        'itsm:generator-occurrence-saved',
                        {
                            detail: {
                                formType: FORM_TYPE,
                                period,
                                quarterIndex,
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
        const live=document.querySelectorAll('[data-generator-key^="quarter:"]');
        if(live.length)source=collectStateFromDom();
        if(!source)source=loadState();
        return{
            key:'generator_pm',
            article:'GENERATOR',
            title:'Generator Preventive Maintenance Schedule',
            formType:FORM_TYPE,
            year:String(source?.header?.year||new Date(getSelectedDate()+'T00:00:00').getFullYear()),
            rows:(Array.isArray(source?.rows)?source.rows:[])
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isGeneratorStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||'').trim()
                })),
            quarters:Array.from({length:4},(_,i)=>normalizeStatus(source?.quarters?.[i])),
            frequency:'quarterly'
        };
    }
    function getDefaultGpmpArticleDefinition(){
        const source=applyEffectiveGeneratorStructure(cloneDefaultState(),getSelectedDate());
        return{
            key:'generator_pm',
            article:'GENERATOR',
            title:'Generator Preventive Maintenance Schedule',
            formType:FORM_TYPE,
            year:String(source?.header?.year||new Date().getFullYear()),
            rows:source.rows
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isGeneratorStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||'').trim()
                })),
            quarters:Array.from({length:4},(_,i)=>normalizeStatus(source?.quarters?.[i])),
            frequency:'quarterly'
        };
    }
    async function refreshCurrentDateFromDatabase() {
        return loadDate(getSelectedDate(), currentMode, { force:true, rerender:true });
    }
    if (
        typeof window !== 'undefined' &&
        !window.__itsmGeneratorRemoteRecordBound
    ) {
        window.__itsmGeneratorRemoteRecordBound = true;

        let generatorRemoteRefreshTimer = 0;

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

                if (generatorRemoteRefreshTimer) {
                    window.clearTimeout(
                        generatorRemoteRefreshTimer
                    );
                }

                generatorRemoteRefreshTimer =
                    window.setTimeout(
                        async () => {
                            generatorRemoteRefreshTimer = 0;

                            try {
                                await loadDate(
                                    getSelectedDate(),
                                    currentMode,
                                    {
                                        force: true,
                                        rerender: true
                                    }
                                );

                                console.info(
                                    '[Generator] Remote database update applied',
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
                                    'Generator remote database refresh failed:',
                                    error
                                );
                            }
                        },
                        180
                    );
            }
        );
    }

    if (typeof window !== 'undefined' && !window.__itsmGeneratorDatabaseRefreshBound) {
        window.__itsmGeneratorDatabaseRefreshBound = true;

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

                if (
                    source.startsWith(
                        'generator-'
                    )
                ) {
                    return;
                }

                refreshCurrentDateFromDatabase()
                    .catch((error) => {
                        console.error(
                            'Generator PM database refresh failed:',
                            error
                        );
                    });
            }
        );
    }

    registerGeneratorStructureManager();

    // Make the shared Generator definition available to GPMP even when the
    // Generator worksheet has not yet been opened in this portal session.
    window.setTimeout(() => {
        refreshGeneratorStructureRecords({ force: true, rerender: false })
            .catch(error => console.warn('[Generator] Initial structure sync deferred:',error));
    }, 0);

    return {
        version: MODULE_VERSION,
        registerStructureManager:
            registerGeneratorStructureManager,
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




