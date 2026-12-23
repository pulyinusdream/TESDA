





window.airconScheduleShared = (() => {

    const STORAGE_KEY = 'itsm_form_aircon_schedule';

    const DATE_KEY = 'itsm_form_aircon_schedule:selected_date';

    const RECORDS_KEY = 'itsm_form_aircon_schedule:records';

    const FORM_TYPE = 'aircon_pm_schedule';

    const FORM_NAME = 'Aircon PM Schedule';
    const MODULE_VERSION = 'aircon-nonit-year-effective-structure-pass139';
    const recordMemoryCache = new Map();

    const MONTHS = ['JAN.', 'FEB.', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUG.', 'SEPT.', 'OCT.', 'NOV.', 'DEC.'];

    const QUARTERS = ['1ST QUARTER', '2ND QUARTER', '3RD QUARTER', '4TH QUARTER'];
    // Calendar ranges: W1=1–7, W2=8–14, W3=15–21, W4=22–28, W5=29–end.
    // W5 is unavailable in February of a non-leap year.
    const WEEKS_PER_MONTH = 5;
    const createWeeklyGrid = () => Array.from({length:12},()=>Array(WEEKS_PER_MONTH).fill(''));
    const weeksInMonth = (year,monthIndex) => new Date(Number(year),Number(monthIndex)+1,0).getDate()>28?5:4;
    const normalizeWeeklyGrid = (value,year) => Array.from({length:12},(_,monthIndex)=>
        Array.from({length:WEEKS_PER_MONTH},(_,weekIndex)=>
            weekIndex < weeksInMonth(year,monthIndex) ? normalizeStatus(value?.[monthIndex]?.[weekIndex]) : ''
        )
    );

    let currentDate = '';

    let currentLastUpdated = '';

    let currentSavedBy = '';

    let currentRecordFound = false;

    let currentMode = 'admin';

    let loadSequence = 0;
    let airconStructureState = null;
    let airconStructurePeriod = '';
    let airconStructureSnapshots = new Map();
    let airconStructureReady = false;
    let airconStructurePending = null;
    let airconStructureSignature = '';
    let airconStructureLastChecked = 0;
    let airconStructurePollingStarted = false;

    const DEFAULT_STATE={header:{year:String(new Date().getFullYear()),preparedBy:'LAURENCE R. ARIMADO',approvedBy:'MARIA BELLBA B. ATIENZA'},

        weeklyRows: [

            {

                component: 'Air filters and front grill covers',

                task: 'Washing and cleaning of air filters and front grill cover',

                months: Array(12).fill(''), // Archived monthly marks, never counted as weekly completions.
                weeks: createWeeklyGrid()}

        ],

        quarterlyRows: [

            {

                component: 'Condenser Coil/Fan Motor and Housing',

                task: 'Check and re-tighten',

                quarters: ['', '', '', '']

            },

            {

                component: 'Evaporator coil/fan motor, indoor/refrigerant unit outdoor',

                task: 'Check and re-tighten',

                quarters: ['', '', '', '']

            }

        ]

    };

    function groupAirconRowEntries(entries) {
        const groups = new Map();
        (entries || []).forEach(entry => {
            const key = String(entry?.row?.component || '').trim().toUpperCase();
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(entry);
        });
        return Array.from(groups.values()).flat();
    }

    function groupAirconStructureRows(rows) {
        return groupAirconRowEntries((rows || []).map(row => ({ row })))
            .map(entry => entry.row);
    }

    function getEffectiveAirconStructure(year) {
        const target = Number(year) || 0;
        let result = null;
        airconStructureSnapshots.forEach(snapshot => {
            if (snapshot.year <= target && (!result || snapshot.year > result.year)) {
                result = snapshot;
            }
        });
        return result;
    }

    function applyEffectiveAirconStructure(state, period = getSelectedDate()) {
        const year = Number(String(period || '').slice(0, 4));
        const snapshot = getEffectiveAirconStructure(year);
        if (!snapshot || !state) return state;
        // Structure is inherited; each historical record keeps its own weekly
        // and quarterly accomplishments, matched by stable row ID.
        const oldWeekly = new Map((state.weeklyRows || [])
            .map(row => [String(row?.id || ''), row]));
        const oldQuarterly = new Map((state.quarterlyRows || [])
            .map(row => [String(row?.id || ''), row]));
        state.weeklyRows = snapshot.weeklyRows.map(row => {
            const previous = oldWeekly.get(String(row?.id || ''));
            return {
                ...row,
                months: Array.from({ length: 12 }, (_, i) =>
                    normalizeStatus(previous?.months?.[i])),
                weeks: normalizeWeeklyGrid(previous?.weeks, year)
            };
        });
        state.quarterlyRows = snapshot.quarterlyRows.map(row => {
            const previous = oldQuarterly.get(String(row?.id || ''));
            return {
                ...row,
                quarters: Array.from({ length: 4 }, (_, i) =>
                    normalizeStatus(previous?.quarters?.[i]))
            };
        });
        return state;
    }

    async function refreshAirconStructureRecords(options = {}) {
        if (airconStructurePending) return airconStructurePending;
        if (!options.force && airconStructureReady &&
            Date.now() - airconStructureLastChecked < 5000) {
            return { success: true, changed: false };
        }
        const getter = typeof api !== 'undefined' ? (api.getSilent || api.get) : null;
        if (typeof getter !== 'function') {
            airconStructureReady = false;
            throw new Error('Aircon structure database API is unavailable.');
        }
        airconStructurePending = (async () => {
            const response = await getter.call(api, 'getMaintenanceForms', [
                `&formType=${encodeURIComponent(FORM_TYPE)}`,
                '&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
                `&_=${Date.now()}`
            ].join(''));
            if (!response?.success || !Array.isArray(response.records)) {
                throw new Error(response?.message || response?.error ||
                    'Unable to load Aircon master structure.');
            }
            const next = new Map();
            response.records.forEach(record => {
                const match = /^STRUCTURE-(\d{4})$/.exec(String(record?.period || ''));
                const raw = record?.data?.data && typeof record.data.data === 'object'
                    ? record.data.data : record?.data;
                const plan = raw?.plan;
                const weekly = plan?.find(item => item?.section === 'weekly');
                const quarterly = plan?.find(item => item?.section === 'quarterly');
                if (!match || !Array.isArray(weekly?.rows) ||
                    !Array.isArray(quarterly?.rows)) return;
                const structureRow = row => ({
                    id: String(row?.id || ''),
                    component: String(row?.component || ''),
                    task: String(row?.task || ''),
                    __deleted: row?.__deleted === true,
                    __deletedAt: String(row?.__deletedAt || '')
                });
                const year = Number(match[1]);
                next.set(year, {
                    year,
                    revision: Number(raw?.__structure_meta?.revision) || 0,
                    weeklyRows: groupAirconStructureRows(weekly.rows.map(structureRow)),
                    quarterlyRows: groupAirconStructureRows(quarterly.rows.map(structureRow))
                });
            });
            const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
            const changed = signature !== airconStructureSignature;
            airconStructureSnapshots = next;
            airconStructureSignature = signature;
            airconStructureReady = true;
            airconStructureLastChecked = Date.now();
            if (changed && options.rerender !== false &&
                document.querySelector('.aircon-maintenance-shell')) {
                const current = collectStateFromDom();
                applyEffectiveAirconStructure(current, getSelectedDate());
                saveState(current);
                rerenderCurrentForm(currentMode);
            }
            if (changed && options.rerender !== false) {
                window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
                    detail: { planId: 'aircon_pm', formType: FORM_TYPE,
                        source: 'aircon-structure-remote' }
                }));
            }
            return { success: true, changed };
        })();
        try {
            return await airconStructurePending;
        } catch (error) {
            airconStructureReady = false;
            throw error;
        } finally {
            airconStructurePending = null;
        }
    }

    function ensureAirconStructurePolling() {
        if (airconStructurePollingStarted) return;
        airconStructurePollingStarted = true;
        const refreshIfVisible = () => {
            if (document.visibilityState === 'hidden') return;
            refreshAirconStructureRecords({ force: true }).catch(error =>
                console.warn('[Aircon] Structure refresh deferred:', error));
        };
        window.addEventListener('focus', refreshIfVisible);
        window.setInterval(refreshIfVisible, 30000);
    }

    function isAirconStructureDeleted(row) {
        return !!(
            row &&
            typeof row === 'object' &&
            row.__deleted === true
        );
    }

    function getNextAirconRowId(section) {
        const prefix =
            String(section || '')
                .trim()
                .toLowerCase() === 'quarterly'
                ? 'aircon_q'
                : 'aircon_w';

        let max = 0;

        const inspectRows = (rows) => {
            (rows || []).forEach(row => {
                const match =
                    String(row?.id || '')
                        .match(
                            new RegExp(
                                `^${prefix}_(\\d+)$`,
                                'i'
                            )
                        );

                if (!match) return;

                max = Math.max(
                    max,
                    Number(match[1]) || 0
                );
            });
        };

        inspectRows(
            section === 'quarterly'
                ? DEFAULT_STATE.quarterlyRows
                : DEFAULT_STATE.weeklyRows
        );

        const state =
            getAirconStructureState();

        inspectRows(
            section === 'quarterly'
                ? state?.quarterlyRows
                : state?.weeklyRows
        );

        return `${prefix}_${String(max + 1).padStart(3, '0')}`;
    }

    function createAirconWeeklyRow(
        component,
        task = ''
    ) {
        return {
            id:
                getNextAirconRowId('weekly'),
            component:
                String(component || '').trim(),
            task:
                String(task || '').trim(),
            months:
                Array(12).fill(''),
            weeks:
                createWeeklyGrid(),
            __deleted:
                false
        };
    }

    function createAirconQuarterlyRow(
        component,
        task = ''
    ) {
        return {
            id:
                getNextAirconRowId('quarterly'),
            component:
                String(component || '').trim(),
            task:
                String(task || '').trim(),
            quarters:
                ['', '', '', ''],
            __deleted:
                false
        };
    }

    function getAirconStructureState() {
        const period =
            getSelectedDate();

        if (
            airconStructureState &&
            airconStructurePeriod === period
        ) {
            return airconStructureState;
        }

        const cached =
            getCachedRecord(period);

        if (
            cached?.data &&
            typeof cached.data === 'object'
        ) {
            airconStructureState =
                applyEffectiveAirconStructure(
                    normalizeLoadedState(cached.data), period
                );
        } else {
            airconStructureState =
                cloneDefaultState();

            airconStructureState.header.year =
                String(
                    new Date(
                        period + 'T00:00:00'
                    ).getFullYear()
                );
            applyEffectiveAirconStructure(airconStructureState, period);
        }

        airconStructurePeriod =
            period;

        return airconStructureState;
    }

    function syncAirconStructureState(state) {
        airconStructureState =
            normalizeLoadedState(state);

        airconStructurePeriod =
            getSelectedDate();

        return airconStructureState;
    }

    function getAirconStructurePlan() {
        const state =
            getAirconStructureState();

        return [
            {
                article:
                    'WEEKLY MAINTENANCE',
                section:
                    'weekly',
                rows:
                    Array.isArray(
                        state?.weeklyRows
                    )
                        ? state.weeklyRows
                        : []
            },
            {
                article:
                    'QUARTERLY MAINTENANCE',
                section:
                    'quarterly',
                rows:
                    Array.isArray(
                        state?.quarterlyRows
                    )
                        ? state.quarterlyRows
                        : []
            }
        ];
    }

    function getAirconStructureAdapter() {
        return {
            getArticles(plan) {
                return Array.isArray(plan)
                    ? plan
                    : [];
            },

            getArticleLabel(article) {
                return String(
                    article?.article || ''
                ).trim();
            },

            getComponents(article) {
                const rows =
                    Array.isArray(article?.rows)
                        ? article.rows
                        : [];

                const groups = [];
                const byName =
                    new Map();

                rows.forEach(
                    (row, rowIndex) => {
                        if (
                            isAirconStructureDeleted(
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
                                __airconComponentGroup:
                                    true,
                                article,
                                section:
                                    article.section,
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
                    component?.name || ''
                ).trim();
            },

            setComponentLabel(component, value) {
                const label = String(value || '').trim();
                if (!label || !Array.isArray(component?.rows)) return false;
                component.rows.forEach(({ row }) => {
                    if (row && !isAirconStructureDeleted(row)) {
                        row.component = label;
                    }
                });
                component.name = label;
                return true;
            },

            getSpecifics(component) {
                return [{
                    __airconSpecificPlaceholder:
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
                    (specific?.__airconComponentGroup ? specific : null);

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
                            !isAirconStructureDeleted(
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
                            __airconTaskRow:
                                row,
                            __airconTaskRowIndex:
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
                const row = task?.__airconTaskRow;
                const label = String(value || '').trim();
                if (!row || isAirconStructureDeleted(row) || !label) return false;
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
                            !isAirconStructureDeleted(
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
                    article.section ===
                    'quarterly'
                        ? createAirconQuarterlyRow(
                            normalizedLabel,
                            ''
                        )
                        : createAirconWeeklyRow(
                            normalizedLabel,
                            ''
                        );

                article.rows.push(row);

                return {
                    __airconComponentGroup:
                        true,
                    article,
                    section:
                        article.section,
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
                    (specific?.__airconComponentGroup ? specific : null);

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
                                !isAirconStructureDeleted(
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
                        __airconTaskRow:
                            blankRow,
                        text:
                            normalizedLabel
                    };
                }

                const row =
                    group.section ===
                    'quarterly'
                        ? createAirconQuarterlyRow(
                            group.name,
                            normalizedLabel
                        )
                        : createAirconWeeklyRow(
                            group.name,
                            normalizedLabel
                        );

                const lastIndex = group.allRows.reduce((index, item, position) =>
                    String(item?.component || '').trim().toUpperCase() ===
                    group.name.trim().toUpperCase() ? position : index, -1);
                group.allRows.splice(lastIndex + 1, 0, row);

                return {
                    __airconTaskRow:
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
                            isAirconStructureDeleted(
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
                    task?.__airconTaskRow;

                if (
                    !row ||
                    isAirconStructureDeleted(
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

    async function persistAirconStructureLegacy({
        plan
    } = {}) {
        if (
            !Array.isArray(plan) ||
            plan.length < 2
        ) {
            throw new Error(
                'Aircon maintenance structure is unavailable.'
            );
        }

        const weeklyArticle =
            plan.find(
                item =>
                    item?.section ===
                    'weekly'
            );

        const quarterlyArticle =
            plan.find(
                item =>
                    item?.section ===
                    'quarterly'
            );

        if (
            !weeklyArticle ||
            !quarterlyArticle
        ) {
            throw new Error(
                'Aircon maintenance schedule sections are incomplete.'
            );
        }

        const period =
            getSelectedDate();

        const state =
            normalizeLoadedState(
                getAirconStructureState()
            );

        state.weeklyRows =
            (weeklyArticle.rows || [])
                .map(row => ({
                    id:
                        String(
                            row?.id || ''
                        ).trim() ||
                        getNextAirconRowId(
                            'weekly'
                        ),
                    component:
                        String(
                            row?.component ||
                            ''
                        ),
                    task:
                        String(
                            row?.task || ''
                        ),
                    months:
                        Array.from(
                            { length: 12 },
                            (_, index) =>
                                normalizeStatus(
                                    row?.months?.[
                                        index
                                    ]
                                )
                        ),
                    weeks:
                        normalizeWeeklyGrid(
                            row?.weeks,
                            state.header.year
                        ),
                    __deleted:
                        row?.__deleted ===
                        true,
                    __deletedAt:
                        String(
                            row?.__deletedAt ||
                            ''
                        )
                }));

        state.quarterlyRows =
            (quarterlyArticle.rows || [])
                .map(row => ({
                    id:
                        String(
                            row?.id || ''
                        ).trim() ||
                        getNextAirconRowId(
                            'quarterly'
                        ),
                    component:
                        String(
                            row?.component ||
                            ''
                        ),
                    task:
                        String(
                            row?.task || ''
                        ),
                    quarters:
                        Array.from(
                            { length: 4 },
                            (_, index) =>
                                normalizeStatus(
                                    row?.quarters?.[
                                        index
                                    ]
                                )
                        ),
                    __deleted:
                        row?.__deleted ===
                        true,
                    __deletedAt:
                        String(
                            row?.__deletedAt ||
                            ''
                        )
                }));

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

        syncAirconStructureState(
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
                'Aircon structure was updated locally, but the database API is unavailable.'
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
                'Unable to save the Aircon maintenance structure.'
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

        syncAirconStructureState(
            state
        );

        saveState(state);

        setCachedRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy
        );

        publishAirconAuthoritativeRecord(
            period,
            state,
            currentLastUpdated,
            currentSavedBy,
            result,
            'aircon-structure-save'
        );

        return result;
    }

    async function persistAirconStructure({ plan } = {}) {
        const weekly = Array.isArray(plan)
            ? plan.find(item => item?.section === 'weekly') : null;
        const quarterly = Array.isArray(plan)
            ? plan.find(item => item?.section === 'quarterly') : null;
        if (!Array.isArray(weekly?.rows) || !Array.isArray(quarterly?.rows)) {
            throw new Error('Aircon weekly and quarterly structures are required.');
        }
        if (!airconStructureReady) {
            throw new Error('Aircon master structure is still loading. Please try again.');
        }
        if (typeof api === 'undefined' || typeof api.post !== 'function') {
            throw new Error('Aircon master structure database API is unavailable.');
        }
        const period = getSelectedDate();
        const effectiveYear = Number(period.slice(0, 4));
        if (!Number.isInteger(effectiveYear) || effectiveYear < 2026) {
            throw new Error('Aircon structures before 2026 cannot be edited.');
        }
        const serializeRow = row => ({
            id: String(row?.id || '').trim(),
            component: String(row?.component || ''),
            task: String(row?.task || ''),
            __deleted: row?.__deleted === true,
            __deletedAt: String(row?.__deletedAt || '')
        });
        const weeklyRows = groupAirconStructureRows(weekly.rows.map(serializeRow));
        const quarterlyRows = groupAirconStructureRows(quarterly.rows.map(serializeRow));
        const existing = airconStructureSnapshots.get(effectiveYear);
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
                    plan: [
                        { article: 'WEEKLY MAINTENANCE', section: 'weekly', rows: weeklyRows },
                        { article: 'QUARTERLY MAINTENANCE', section: 'quarterly', rows: quarterlyRows }
                    ],
                    __structure_meta: {
                        revision: expectedRevision,
                        effectiveYear,
                        savedBy,
                        savedAt: new Date().toISOString()
                    }
                }
            });
        } catch (error) {
            await refreshAirconStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw error;
        }
        if (!result?.success) {
            await refreshAirconStructureRecords({ force: true, rerender: false }).catch(() => {});
            throw new Error(result?.message || result?.error ||
                'The Aircon master structure was not saved.');
        }
        const revision = Number(result.structureRevision) || expectedRevision + 1;
        airconStructureSnapshots.set(effectiveYear, {
            year: effectiveYear,
            revision,
            weeklyRows: JSON.parse(JSON.stringify(weeklyRows)),
            quarterlyRows: JSON.parse(JSON.stringify(quarterlyRows))
        });
        airconStructureSignature =
            JSON.stringify([...airconStructureSnapshots].sort((a, b) => a[0] - b[0]));
        airconStructureReady = true;
        airconStructureLastChecked = Date.now();
        const state = normalizeLoadedState(getAirconStructureState());
        applyEffectiveAirconStructure(state, period);
        saveState(state);
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
            detail: {
                planId: 'aircon_pm', formType: FORM_TYPE,
                effectiveYear, revision, source: 'aircon-structure-save'
            }
        }));
        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
            detail: { formType: FORM_TYPE, period, source: 'aircon-structure-save' }
        }));
        return result;
    }

    function registerAirconStructureManager() {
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
                    'aircon_pm'
                )
        ) {
            return true;
        }

        window
            .nonITMaintenanceStructureManager
            .registerPlan({
                id:
                    'aircon_pm',
                label:
                    'Aircon PM Schedule',

                getPlan: () =>
                    getAirconStructurePlan(),

                getMode: () =>
                    currentMode,

                canManage: () =>
                    currentMode === 'admin' &&
                    airconStructureReady &&
                    Number(getSelectedDate().slice(0, 4)) >= 2026,

                supportedTypes: [
                    'general',
                    'task'
                ],

                hierarchyLevels: ['article', 'general', 'task'],
                taskParentType: 'general',

                adapter:
                    getAirconStructureAdapter(),

                persistStructure:
                    persistAirconStructure,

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

        airconStructureState =
            null;

        airconStructurePeriod =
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

    function publishAirconAuthoritativeRecord(
        period,
        value,
        lastUpdated = '',
        savedBy = '',
        result = null,
        source = 'aircon-authoritative-save'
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
                    'Aircon realtime broadcast failed:',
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

        next.schemaVersion = 3;

        if (Array.isArray(state.weeklyRows)) {
            next.weeklyRows =
                state.weeklyRows.map(
                    (source, rowIndex) => {
                        const fallback =
                            DEFAULT_STATE
                                .weeklyRows?.[
                                    rowIndex
                                ] || {};

                        return {
                            id:
                                String(
                                    source?.id ||
                                    fallback?.id ||
                                    `aircon_w_${String(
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
                            months:
                                Array.from(
                                    {
                                        length: 12
                                    },
                                    (
                                        _,
                                        index
                                    ) =>
                                        normalizeStatus(
                                            source
                                                ?.months?.[
                                                index
                                            ]
                                        )
                                ),
                            weeks:
                                normalizeWeeklyGrid(
                                    source?.weeks,
                                    next.header
                                        .year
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

        if (Array.isArray(state.quarterlyRows)) {
            next.quarterlyRows =
                state.quarterlyRows.map(
                    (source, rowIndex) => {
                        const fallback =
                            DEFAULT_STATE
                                .quarterlyRows?.[
                                    rowIndex
                                ] || {};

                        return {
                            id:
                                String(
                                    source?.id ||
                                    fallback?.id ||
                                    `aircon_q_${String(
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
                            quarters:
                                Array.from(
                                    {
                                        length: 4
                                    },
                                    (
                                        _,
                                        index
                                    ) =>
                                        normalizeStatus(
                                            source
                                                ?.quarters?.[
                                                index
                                            ]
                                        )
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

                        <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Viewing Date</span>

                        <div class="relative">

                            <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>

                            <input type="date"

                                   id="aircon-pm-record-date"

                                   value="${selectedDate}"

                                   onchange="airconScheduleShared.loadDate(this.value, '${currentMode}')"

                                   class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">

                        </div>

                    </label>

                    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">

                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>

                        <p id="aircon-pm-record-status" class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">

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

                    reject(new Error('Aircon PM database request timed out.'));

                }, timeoutMs);

            })

        ]);

    }

    function getAirconRecordPayload(record) {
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

    function getAirconActivityCount(value) {
        const state = normalizeLoadedState(
            value?.data &&
            typeof value.data === 'object' &&
            !Array.isArray(value.data)
                ? value.data
                : value
        );

        let count = 0;

        state.weeklyRows.forEach((row) => {
            row.weeks.forEach((month) => {
                month.forEach((status) => {
                    if (normalizeStatus(status)) {
                        count += 1;
                    }
                });
            });
        });

        state.quarterlyRows.forEach((row) => {
            row.quarters.forEach((status) => {
                if (normalizeStatus(status)) {
                    count += 1;
                }
            });
        });

        return count;
    }

    function getAirconRecordUpdatedAt(record) {
        return String(
            record?.lastUpdated ||
            record?.last_updated ||
            record?.updatedAt ||
            record?.updated_at ||
            ''
        );
    }

    async function fetchAirconRecordFromDatabase(period) {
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
                error: 'Aircon PM database API is unavailable.'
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
                        'Aircon PM database request failed.'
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
                        getAirconRecordPayload(record);

                    return {
                        record,
                        data,
                        period: String(
                            record?.period || ''
                        ).trim(),
                        updatedAt:
                            getAirconRecordUpdatedAt(record),
                        activityCount:
                            data &&
                            typeof data === 'object'
                                ? getAirconActivityCount(data)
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
                    sourceSheet: 'Aircon_Monitoring'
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
                '[Aircon] Dedicated database snapshot selected',
                {
                    year: selectedYear,
                    requestedPeriod: selectedPeriod,
                    sourceSheet: String(
                        sourceRecord?.sourceSheet ||
                        'Aircon_Monitoring'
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
                    'Aircon_Monitoring'
                ),
                data: selected.data,
                source:
                    selected.period === selectedYear
                        ? 'aircon-year-record'
                        : 'aircon-dated-history'
            };
        } catch (error) {
            return {
                success: false,
                found: false,
                error:
                    error?.message ||
                    'Aircon PM database request failed.'
            };
        }
    }

    async function loadDate(date, mode = currentMode, options = {}) {

        const period = String(date || '').trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;

        currentMode = mode === 'user' ? 'user' : 'admin';

        saveSelectedDate(period);

        const sequence = ++loadSequence;

        const status = document.getElementById('aircon-pm-record-status');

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
                fetchAirconRecordFromDatabase(period),
                refreshAirconStructureRecords({ force: true, rerender: false })
                    .catch(error => {
                        console.warn('[Aircon] Master structure load deferred:', error);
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

                    'The database did not return a valid Aircon PM response.';

            }

        } catch (error) {

            console.error('Aircon PM database load failed:', error);

            loadError = error?.message || 'Unable to load Aircon PM from the database.';

        }

        if (!loadedState && loadError) {

            const cached = getCachedRecord(period);

            if (cached?.data && typeof cached.data === 'object') {

                loadedState = cached.data;

                found = true;

                lastUpdated = cached.lastUpdated || '';

                savedBy = getSavedByFromRecord(null, loadedState, cached);

            }

        }

        if (loadedState) {

            loadedState = normalizeLoadedState(loadedState);

            loadedState.header.year = String(new Date(period + 'T00:00:00').getFullYear());

            applyEffectiveAirconStructure(loadedState, period);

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

            const refreshedStatus = document.getElementById('aircon-pm-record-status');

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

        ensureAirconStructurePolling();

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

        if (['checked','check','✓','yes','done','true'].includes(normalized)) return 'checked';

        if (['x','no','not inspected','not monitored','not accomplished','false'].includes(normalized)) return 'x';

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
            airconStructureState &&
            airconStructurePeriod ===
                period
        ) {
            const live =
                normalizeLoadedState(
                    airconStructureState
                );

            live.header.year =
                String(
                    new Date(
                        period +
                        'T00:00:00'
                    ).getFullYear()
                );

            return applyEffectiveAirconStructure(live, period);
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

            return applyEffectiveAirconStructure(normalized, period);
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

        return applyEffectiveAirconStructure(state, period);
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

        airconStructureState =
            normalized;

        airconStructurePeriod =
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

        // Start from the stored record so dynamic structure,
        // historical monthly marks and soft-deleted rows survive autosave.
        const existing =
            loadState();

        const state =
            normalizeLoadedState(
                existing
            );

        state.header.year=
            document.querySelector(
                '[data-aircon-key="header:year"]'
            )?.value||
            existing.header?.year||
            DEFAULT_STATE.header.year;

        state.header.preparedBy=
            document.querySelector(
                '[data-aircon-key="header:preparedBy"]'
            )?.value||
            existing.header?.preparedBy||
            DEFAULT_STATE.header.preparedBy;

        state.header.approvedBy=
            document.querySelector(
                '[data-aircon-key="header:approvedBy"]'
            )?.value||
            existing.header?.approvedBy||
            DEFAULT_STATE.header.approvedBy;

        state.weeklyRows.forEach((row, index) => {
            row.months =
                Array.from(
                    {length:12},
                    (_,i)=>
                        normalizeStatus(
                            existing
                                .weeklyRows?.[
                                    index
                                ]?.months?.[
                                    i
                                ]
                        )
                );

            row.weeks =
                normalizeWeeklyGrid(
                    existing
                        .weeklyRows?.[
                            index
                        ]?.weeks,
                    state.header.year
                );
        });
        document.querySelectorAll('[data-aircon-key^="weekly:"]').forEach((element) => {
            const [, rowIndex, monthIndex, weekIndex] = element.dataset.airconKey.split(':');
            const row = state.weeklyRows[Number(rowIndex)];
            if (!row || weekIndex === undefined) return;
            if (Number(weekIndex) >= weeksInMonth(state.header.year,Number(monthIndex))) return;
            row.weeks[Number(monthIndex)][Number(weekIndex)] = normalizeStatus(element.value);
        });

        document.querySelectorAll('[data-aircon-key^="quarterly:"]').forEach((element) => {

            const [, rowIndex, quarterIndex] = element.dataset.airconKey.split(':');

            state.quarterlyRows[Number(rowIndex)].quarters[Number(quarterIndex)] = normalizeStatus(element.value);

        });

        return state;

    }

    function renderYearField(value, readOnly) {

        const classes = readOnly

            ? 'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed'

            : 'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';

        return `<input type="text" value="${value}" ${readOnly ? 'readonly' : ''} class="${classes}" data-aircon-key="header:year" onchange="airconScheduleShared.scheduleAutoSave()">`;

    }

    function renderStatusCell(value, readOnly, key, minHeight = 42) {

        const status = normalizeStatus(value);

        const editable = !readOnly;

        return `

            <div class="aircon-status-cell ${editable ? 'aircon-status-editable' : 'aircon-status-locked'} ${status === 'checked' ? 'is-checked' : ''} ${status === 'x' ? 'is-x' : ''}"

                 style="min-height:${minHeight}px;"

                 ${editable ? 'onclick="airconScheduleShared.cycleStatus(this)"' : ''}

                 title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">

                <input type="hidden" class="aircon-status-value" value="${status}" data-aircon-key="${key}">

                <span class="aircon-status-symbol ${status === 'x' ? 'is-x' : ''}" aria-hidden="true">${getStatusSymbol(status)}</span>

            </div>

        `;

    }

    function cycleStatus(cell) {

        if (!cell || cell.classList.contains('aircon-status-locked')) return;

        const input = cell.querySelector('.aircon-status-value');

        const symbol = cell.querySelector('.aircon-status-symbol');

        if (!input || !symbol) return;

        const current = normalizeStatus(input.value);

        const next = current === '' ? 'checked' : (current === 'checked' ? 'x' : '');

        input.value = next;

        symbol.textContent = getStatusSymbol(next);

        symbol.classList.toggle('is-x', next === 'x');

        cell.classList.toggle('is-checked', next === 'checked');

        cell.classList.toggle('is-x', next === 'x');

        scheduleAutoSave();

    }

    function renderMonthHeader() {

        return MONTHS.map((month) => `<th class="border border-black p-1 min-w-[50px]">${month}</th>`).join('');

    }

    function renderQuarterHeader() {

        return QUARTERS.map((quarter) => `<th colspan="3" class="border border-black p-2 min-w-[104px]">${quarter}</th>`).join('');

    }

    function getSelectedYearForAircon(){return Number(new Date(getSelectedDate()+'T00:00:00').getFullYear());}

    // Compact layout: months down the page, only five weekly status columns.
    function renderWeeklyRows(rows, readOnly) {
        const year =
            getSelectedYearForAircon();

        const visibleRows =
            groupAirconRowEntries((rows || [])
                .map(
                    (row, rowIndex) => ({
                        row,
                        rowIndex
                    })
                )
                .filter(
                    ({ row }) =>
                        !isAirconStructureDeleted(
                            row
                        )
                ));

        const componentKey = row => String(row?.component || '').trim().toUpperCase();
        const counts = new Map();
        visibleRows.forEach(({ row }) => {
            const key = componentKey(row);
            counts.set(key, (counts.get(key) || 0) + 1);
        });

        return visibleRows
            .map(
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
                return Array.from(
                    {
                        length:
                            WEEKS_PER_MONTH
                    },
                    (_, weekIndex) => `
                <tr class="${weekIndex % 2 ? 'bg-slate-50/50' : ''}">
                    ${visibleIndex === 0 && weekIndex === 0 ? `<td rowspan="${visibleRows.length * WEEKS_PER_MONTH}" class="border border-black p-2 text-center align-middle font-bold uppercase">Air-Conditioning Units</td>` : ''}
                    ${weekIndex === 0 && firstInComponent ? `<td rowspan="${counts.get(key) * WEEKS_PER_MONTH}" class="border border-black p-2 text-center align-middle">${row.component}</td>` : ''}
                    ${weekIndex === 0 ? `<td rowspan="${WEEKS_PER_MONTH}" class="border border-black p-2 text-center align-middle">${row.task}</td>` : ''}
                    <td class="border border-black p-2 text-center align-middle font-bold">W${weekIndex + 1}</td>
                    ${MONTHS.map((month, monthIndex) => {
                        const days = new Date(year, monthIndex + 1, 0).getDate();
                        const valid = weekIndex < weeksInMonth(year, monthIndex);
                        const status = row.weeks?.[monthIndex]?.[weekIndex] || '';
                        const title = `${month} W${weekIndex + 1}, days ${weekIndex * 7 + 1}–${Math.min(days, weekIndex * 7 + 7)}`;
                        return `<td class="border border-black p-0 text-center align-middle" title="${title}">${valid ? renderStatusCell(status, readOnly, `weekly:${rowIndex}:${monthIndex}:${weekIndex}`, 26) : '<span class="text-slate-300">—</span>'}</td>`;
                    }).join('')}
                </tr>
            `
                ).join('');
                }
            )
            .join('');
    }

    function renderQuarterlyRows(rows, readOnly) {
        const visibleRows =
            groupAirconRowEntries((rows || [])
                .map(
                    (row, rowIndex) => ({
                        row,
                        rowIndex
                    })
                )
                .filter(
                    ({ row }) =>
                        !isAirconStructureDeleted(
                            row
                        )
                ));

        const componentKey = row => String(row?.component || '').trim().toUpperCase();
        const counts = new Map();
        visibleRows.forEach(({ row }) => {
            const key = componentKey(row);
            counts.set(key, (counts.get(key) || 0) + 1);
        });

        return visibleRows
            .map(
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
                ${visibleIndex === 0 ? `<td rowspan="${visibleRows.length}" class="border border-black p-2 text-center align-middle font-bold uppercase">Air-Conditioning Units</td>` : ''}
                ${firstInComponent ? `<td rowspan="${counts.get(key)}" class="border border-black p-2 text-center align-middle">${row.component}</td>` : ''}
                <td class="border border-black p-2 text-center align-middle">${row.task}</td>
                ${(row.quarters || []).map((value, quarterIndex) => `<td class="border border-black p-0 align-middle">${renderStatusCell(value, readOnly, `quarterly:${rowIndex}:${quarterIndex}`, 35)}</td>`).join('')}
            </tr>
        `;
            }
            )
            .join('');
    }

    function renderActions(mode) {

        if (mode === 'admin') {

            return `

                <div class="max-w-[1600px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">

                    <button onclick="airconScheduleShared.printForm()" class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">

                        <i class="fa-solid fa-print text-lg"></i> Print Form

                    </button>

                    <button onclick="airconScheduleAdmin.save()" class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">

                        Save Aircon Form

                    </button>

                </div>

            `;

        }

        return `

            <div class="max-w-[1600px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">

                <button type="button" data-maintenance-print onclick="airconScheduleShared.printForm()" class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">

                    <i class="fa-solid fa-print text-lg"></i> Print Form

                </button>

            </div>

        `;

    }

    function fitScreenForm() {

        const host = document.querySelector('[data-aircon-fit-host]');

        const sheet = document.querySelector('[data-aircon-fit-sheet]');

        const table = sheet?.querySelector('.aircon-maintenance-table');

        if (!host || !sheet || !table) return;

        sheet.style.zoom = '1';

        sheet.style.width = '100%';

        const availableWidth = Math.max(320, host.clientWidth - 2);

        const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);

        let scale = Math.min(1, availableWidth / naturalWidth);

        if (window.innerWidth >= 900) {

            scale = Math.max(scale, 0.74);

        } else {

            scale = 1;

        }

        sheet.style.zoom = String(scale);

        sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';

    }

    function bindScreenFit() {

        if (window.__airconFitHandler) {

            window.removeEventListener('resize', window.__airconFitHandler);

        }

        window.__airconFitHandler = () => {

            window.requestAnimationFrame(() => fitScreenForm());

        };

        window.addEventListener('resize', window.__airconFitHandler);

    }

    function render(mode = 'admin', options = {}) {

        currentMode = mode === 'user' ? 'user' : 'admin';

        const state = loadState();

        // Both Admin and User can edit the Aircon maintenance schedule entries.

        const canEditSchedule = currentMode === 'admin' || currentMode === 'user';

        // Keep the year field read-only for User while allowing schedule/date cells to be edited.

        const readOnlyYear = currentMode === 'user';

        const articleRowspan = state.weeklyRows.length * 12;

        const isAdmin = currentMode === 'admin';

        if (!options.skipInitialize) {

            initialize(currentMode);

        }

        return `

            <div class="aircon-maintenance-shell space-y-5">

                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">

                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">

                        <div class="min-w-0">

                            <div class="mb-1 flex flex-wrap items-center gap-2">

                                <span class="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-cyan-700">

                                    <i class="fa-solid fa-snowflake"></i>

                                    Aircon PM Schedule

                                </span>

                                <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">

                                    <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>

                                    ${isAdmin ? 'Admin / IT Focal' : 'User'}

                                </span>

                            </div>

                            <h3 class="text-lg font-bold text-slate-900">Air Conditioning Units Preventive Maintenance Schedule</h3>

                            <p class="mt-1 text-xs leading-5 text-slate-500">

                                Track each of the five possible weekly slots within every month, together with quarterly air-conditioning preventive maintenance.

                            </p>

                        </div>

                        <div class="flex flex-wrap items-center gap-2">

                            ${
                                isAdmin &&
                                window.nonITMaintenanceStructureManager
                                    ? window.nonITMaintenanceStructureManager.renderButtons('aircon_pm')
                                    : ''
                            }

                            <button type="button"

                                    data-maintenance-print
                                    onclick="airconScheduleShared.printForm()"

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

                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600">

                                <i class="fa-solid fa-calendar-week"></i>

                            </div>

                            <div>

                                <p class="text-xs font-bold text-slate-800">Weekly Schedule · W1–W5</p>

                                <p class="mt-1 text-xs leading-5 text-slate-500">

                                    Mark W1–W5 separately within each month; weeks cover days 1–7, 8–14, 15–21, 22–28, and 29–month end.

                                </p>

                            </div>

                        </div>

                    </div>

                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

                        <div class="flex items-start gap-3">

                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">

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

                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">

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

                    [data-aircon-fit-host] {

                        overflow-x: auto;

                        overflow-y: hidden;

                    }

                    [data-aircon-fit-sheet] {

                        transform-origin: top left;

                    }
                    .aircon-legacy-mark{font-size:8px;color:#92400e;text-align:center;background:#fffbeb;border-top:1px solid #fcd34d}
                    .aircon-maintenance-table {

                        min-width: 1080px;

                        table-layout: fixed;

                        border-collapse: collapse;

                    }

                    .aircon-maintenance-table th,

                    .aircon-maintenance-table td {

                        border-color: #cbd5e1 !important;

                    }

                    .aircon-maintenance-table thead th,

                    .aircon-maintenance-table .aircon-quarter-header td {

                        background: #f8fafc !important;

                        color: #475569;

                        font-weight: 800;

                        letter-spacing: .03em;

                    }

                    .aircon-maintenance-table tbody tr:hover > td {

                        background-color: #f8fafc;

                    }

                    .aircon-maintenance-table textarea {

                        color: #334155;

                        transition: background-color .15s ease, box-shadow .15s ease;

                    }

                    .aircon-maintenance-table textarea:hover:not([readonly]) {

                        background: #f8fafc;

                    }

                    .aircon-maintenance-table textarea:focus {

                        background: #fef9c3 !important;

                        box-shadow: inset 0 0 0 1px #fde68a;

                    }

                    .aircon-year-input {

                        min-width: 86px;

                    }

                    .aircon-status-cell {

                        width: 100%;

                        display: flex;

                        align-items: center;

                        justify-content: center;

                        user-select: none;

                        transition: background-color .15s ease, box-shadow .15s ease;

                    }

                    .aircon-status-editable { cursor: pointer; }

                    .aircon-status-editable:hover {

                        background: #eff6ff;

                        box-shadow: inset 0 0 0 1px #bfdbfe;

                    }

                    .aircon-status-cell.is-checked { background: #ecfdf5; }

                    .aircon-status-cell.is-x { background: #fef2f2; }

                    .aircon-status-value { display: none !important; }

                    .aircon-status-symbol {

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

                    .aircon-status-symbol.is-x {

                        font-size: 16px;

                        color: #b91c1c;

                    }

                    .aircon-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}

                    .aircon-signatory-input:hover{background:#f8fafc!important}

                    .aircon-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}

                    @media (max-width: 899px) {

                        [data-aircon-fit-sheet] {

                            width: max-content !important;

                            zoom: 1 !important;

                        }

                    }

                    @media print {

                        @page {

                            size: A4 landscape;

                            margin: 10mm 8mm 8mm 8mm;

                        }

                    }

                </style>

                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-aircon-fit-host>

                    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">

                        <div>

                            <p class="text-xs font-bold text-slate-800">Aircon Preventive Maintenance Worksheet <span class="text-emerald-700">· COMPACT V4</span></p>

                            <p class="mt-0.5 text-[11px] text-slate-500">

                                The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.

                            </p>

                        </div>

                        <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">

                            <i class="fa-solid fa-table-columns"></i>

                            Dedicated maintenance form

                        </div>

                    </div>

                    <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-aircon-fit-sheet>

                        <div class="aircon-print-header px-4 pb-4 pt-6 text-center">

                            <p class="text-xs text-slate-600">Republic of the Philippines</p>

                            <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY</p>

                            <p class="text-xs uppercase font-bold text-slate-900">ALBAY PROVINCIAL OFFICE</p>

                            <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>

                            <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">Air Conditioning Units Preventive Maintenance Schedule</h2>

                            <div class="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">

                                <span class="font-semibold uppercase text-slate-500">For the Year:</span>

                                <div class="aircon-year-input">

                                    ${renderYearField(state.header.year, readOnlyYear)}

                                </div>

                            </div>

                        </div>

                        <div class="overflow-x-auto space-y-5">
                            <table class="aircon-maintenance-table w-full border-collapse border border-slate-300 bg-white" data-aircon-weekly-table data-aircon-layout="months-columns-weeks-rows-v5">
                                <thead>
                                    <tr class="text-center font-bold uppercase text-[10px]">
                                        <th class="border p-2" rowspan="2">Articles</th>
                                        <th class="border p-2" rowspan="2">Component</th>
                                        <th class="border p-2" rowspan="2">Task</th>
                                        <th class="border p-2">Month</th>
                                        <th colspan="12" class="border p-2">Frequency – Weekly</th>
                                    </tr>
                                    <tr class="text-center font-bold text-[10px]">
                                        <th class="border p-1">Week</th>
                                        ${MONTHS.map(month=>`<th class="border p-1">${month}</th>`).join('')}
                                    </tr>
                                </thead>
                                <tbody>${renderWeeklyRows(state.weeklyRows, !canEditSchedule)}</tbody>
                            </table>
                            <div class="aircon-legacy-note no-print text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                                Historical monthly marks remain saved in the database and are not treated as weekly completion.
                            </div>
                            <table class="aircon-maintenance-table w-full border-collapse border border-slate-300 bg-white" data-aircon-quarterly-table>
                                <thead>
                                    <tr class="text-center font-bold uppercase text-[10px]">
                                        <th class="border p-2">Articles</th>
                                        <th class="border p-2">Component</th>
                                        <th class="border p-2">Task</th>
                                        <th colspan="4" class="border p-2">Frequency – Quarterly</th>
                                    </tr>
                                    <tr class="text-center font-bold text-[10px]">
                                        <th class="border p-1" colspan="3">Quarterly maintenance activities</th>
                                        ${QUARTERS.map(q=>`<th class="border p-1">${q}</th>`).join('')}
                                    </tr>
                                </thead>
                                <tbody>${renderQuarterlyRows(state.quarterlyRows, !canEditSchedule)}</tbody>
                            </table>
                        </div>
                        <div class="aircon-print-note mt-4 px-4 text-[11px] text-slate-500 no-print">

                            <i class="fa-solid fa-pen-to-square mr-1"></i>

                            W1–W5 appear vertically under Month/Week, while January–December are column headings; unavailable fifth weeks are disabled. Historical monthly marks remain saved but do not count as weekly completion.

                        </div>

                        <div class="aircon-print-signatories mt-12 grid grid-cols-1 gap-12 px-8 pb-8 md:grid-cols-2 text-xs">

                            <div class="text-center">

                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>

                                <input type="text" value="${String(state.header.preparedBy||'LAURENCE R. ARIMADO').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" data-aircon-key="header:preparedBy" oninput="airconScheduleShared.scheduleAutoSave()" class="aircon-signatory-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100">

                                <p class="mt-1 text-[10px] italic text-slate-500">IT Focal</p>

                            </div>

                            <div class="text-center">

                                <p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>

                                <input type="text" value="${String(state.header.approvedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" data-aircon-key="header:approvedBy" oninput="airconScheduleShared.scheduleAutoSave()" class="aircon-signatory-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100">

                                <p class="mt-1 text-[10px] italic text-slate-500">Supervising TESDS</p>

                            </div>

                        </div>

                    </div>

                </section>

                <script>

                    setTimeout(function () {

                        if (window.airconScheduleShared) {

                            if (typeof window.airconScheduleShared.bindScreenFit === 'function') {

                                window.airconScheduleShared.bindScreenFit();

                            }

                            if (typeof window.airconScheduleShared.fitScreenForm === 'function') {

                                window.airconScheduleShared.fitScreenForm();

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

            alert('Air Conditioning Preventive Maintenance Schedule is not available for printing.');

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

        clone.removeAttribute('data-aircon-fit-sheet');

        // The editability note is useful on screen but should not appear in the official printout.

        clone.querySelector('.aircon-print-note')?.remove();

        // Convert the year field to plain text.

        const sourceYear = printArea.querySelector('[data-aircon-key="header:year"]');

        const clonedYear = clone.querySelector('[data-aircon-key="header:year"]');

        if (sourceYear && clonedYear) {

            const yearText = clone.ownerDocument.createElement('span');

            yearText.className = 'aircon-print-year';

            yearText.textContent = String(sourceYear.value || '').trim();

            clonedYear.replaceWith(yearText);

        }

        // Convert editable signatory fields to clean printable text.

        const sourceSignatories=printArea.querySelectorAll('.aircon-signatory-input');

        const clonedSignatories=clone.querySelectorAll('.aircon-signatory-input');

        sourceSignatories.forEach((sourceField,index)=>{

            const targetField=clonedSignatories[index];

            if(!targetField)return;

            const value=clone.ownerDocument.createElement('div');

            value.className='aircon-print-signatory-name';

            value.textContent=String(sourceField.value||'').trim();

            targetField.replaceWith(value);

        });

        // Synchronize current ✓ / X values in the cloned print copy.

        const sourceStatusInputs = printArea.querySelectorAll('.aircon-status-value');

        const clonedStatusInputs = clone.querySelectorAll('.aircon-status-value');

        sourceStatusInputs.forEach((sourceInput, index) => {

            const targetInput = clonedStatusInputs[index];

            if (!targetInput) return;

            const status = normalizeStatus(sourceInput.value);

            const wrapper = targetInput.closest('.aircon-status-cell');

            const symbol = wrapper?.querySelector('.aircon-status-symbol');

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

            .aircon-weekly-mini { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); }
            .aircon-mini-week { display:flex; flex-direction:column; align-items:center; border-right:.35px solid #888; padding:1px 0; }
            .aircon-mini-week small { font-size:5px; }
            .aircon-mini-week .aircon-status-symbol { font-size:6px!important; }
            .aircon-legacy-mark { font-size:5px; text-align:center; }
            .aircon-print-sheet {

                width: 100%;

                max-width: 281mm;

                margin: 0 auto;

                padding-top: 1mm;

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

                font-size: 9px !important;

                line-height: 1.15 !important;

            }

            .aircon-print-header {

                text-align: center !important;

                margin: 0 0 5mm 0 !important;

                padding: 0 !important;

            }

            .aircon-print-header p {

                margin: 0.35px 0 !important;

                font-size: 8px !important;

                line-height: 1.15 !important;

            }

            .aircon-print-header p:nth-child(2) {

                font-size: 9px !important;

                font-weight: 700 !important;

            }

            .aircon-print-header h2 {

                margin: 1.5mm 0 0 !important;

                font-size: 13px !important;

                line-height: 1.1 !important;

            }

            .aircon-print-header .mt-2 {

                margin-top: 1.4mm !important;

                font-size: 9px !important;

            }

            .aircon-print-year {

                display: inline-block;

                min-width: 24mm;

                padding-bottom: 0.8mm;

                border-bottom: 0.7px solid #000000;

                text-align: center;

                font-size: 9px;

                font-weight: 700;

            }

            .overflow-x-auto {

                overflow: visible !important;

            }

            table {

                width: 100% !important;

                max-width: 100% !important;

                table-layout: fixed !important;

                border-collapse: collapse !important;

                border: 1.1px solid #000000 !important;

                font-size: 7.6px !important;

            }

            thead {

                display: table-header-group;

            }

            tr {

                break-inside: avoid;

                page-break-inside: avoid;

            }

            th,

            td {

                border: 0.6px solid #000000 !important;

                padding: 2.2px 2px !important;

                vertical-align: middle !important;

                line-height: 1.15 !important;

                height: auto !important;

                min-height: 0 !important;

                color: #000000 !important;

                background: #ffffff !important;

                overflow: hidden !important;

                overflow-wrap: break-word !important;

                word-break: normal !important;

            }

            th {

                text-align: center !important;

                font-size: 8px !important;

                font-weight: 700 !important;

                background: #f2f2f2 !important;

            }

            .aircon-print-cell-text {

                width: 100%;

                margin: 0;

                padding: 0;

                min-height: 0;

                font-size: 7.4px;

                line-height: 1.18;

                text-align: center;

                white-space: normal;

                overflow-wrap: break-word;

                color: #000000;

            }

            /* Give the actual schedule entries enough vertical room to be readable. */

            tbody tr:first-child td {

                min-height: 6mm !important;

                height: auto !important;

            }

            tbody tr:nth-last-child(2) td,

            tbody tr:last-child td {

                min-height: 13mm !important;

                height: 13mm !important;

            }

            /* Keep the quarterly divider/header rows compact. */

            tbody tr.bg-slate-100 td,

            tbody tr.bg-slate-50 td {

                height: auto !important;

                min-height: 0 !important;

                padding-top: 2px !important;

                padding-bottom: 2px !important;

            }

            /* Landscape column balance: first three columns compact,

               twelve monthly columns share the remaining space evenly. */

            table th:nth-child(1),

            table td:nth-child(1) {

                width: 20mm !important;

            }

            table th:nth-child(2),

            table td:nth-child(2) {

                width: 34mm !important;

            }

            table th:nth-child(3),

            table td:nth-child(3) {

                width: 31mm !important;

            }

            .aircon-print-signatories {

                margin-top: 5mm !important;

                padding: 0 16mm !important;

                display: grid !important;

                grid-template-columns: 1fr 1fr !important;

                column-gap: 30mm !important;

                font-size: 7px !important;

                break-inside: avoid !important;

                page-break-inside: avoid !important;

            }

            .aircon-print-signatories p {

                margin-top: 0.8mm !important;

                margin-bottom: 2.5mm !important;

            }

            .aircon-print-signatories .border-b {

                border-bottom: 0.7px solid #000000 !important;

                padding-bottom: 0.8mm !important;

                font-size: 9px !important;

            }

            .aircon-print-signatory-name{border-bottom:.7px solid #000!important;padding-bottom:.8mm!important;font-size:9px!important;font-weight:700!important;text-transform:uppercase!important;text-align:center!important}

            .aircon-status-cell {

                min-height: 0 !important;

                height: auto !important;

                background: transparent !important;

                box-shadow: none !important;

            }

            .aircon-status-symbol,

            .aircon-status-symbol.is-x {

                color: #000000 !important;

                font-size: 10px !important;

                line-height: 1 !important;

            }

            .no-print {

                display: none !important;

            }

        `;

        window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'aircon-print-sheet');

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
                    'Aircon PM database API is unavailable.'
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
                    'Aircon PM autosave failed.'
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
                    'aircon-pm-record-status'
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

            publishAirconAuthoritativeRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy,
                result,
                'aircon-authoritative-autosave'
            );
        } catch (error) {
            console.error(
                'Aircon PM autosave failed:',
                error
            );

            const status =
                document.getElementById(
                    'aircon-pm-record-status'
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
                error: 'Aircon PM database API is unavailable.'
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
                    'aircon-pm-record-status'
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

            publishAirconAuthoritativeRecord(
                period,
                state,
                currentLastUpdated,
                currentSavedBy,
                result,
                'aircon-authoritative-save'
            );
        }

        return result;
    }

    async function applyGpmpStatusUpdate(update = {},rowIndexArg,slotIndexArg,statusArg,dateArg) {
        if(!update||typeof update!=='object'||Array.isArray(update)){
            update={
                section:update,
                rowIndex:rowIndexArg,
                slotIndex:slotIndexArg,
                status:statusArg,
                date:dateArg
            };
        }

        const section=String(update.section||'').trim().toLowerCase();
        const requestedRowId=String(update.rowId||'').trim();
        let rowIndex=Number(update.rowIndex);
        const slotIndex=Number(update.slotIndex);
        const monthIndex=Number(update.monthIndex);
        const weekIndex=Number(update.weekIndex);
        const isNewWeeklyTarget=
            Object.prototype.hasOwnProperty.call(update,'monthIndex') &&
            Object.prototype.hasOwnProperty.call(update,'weekIndex');
        const status=normalizeStatus(update.status);
        const requestedDate=String(update.date||update.period||'').trim();
        const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ?requestedDate
            :getSelectedDate();

        if(
            !['weekly','quarterly'].includes(section)||
            (
                !requestedRowId&&
                (
                    !Number.isInteger(rowIndex)||
                    rowIndex<0
                )
            )||
            (
                section==='quarterly'&&
                (!Number.isInteger(slotIndex)||slotIndex<0)
            )
        ){
            return{
                success:false,
                synced:false,
                error:'Invalid Aircon GPMP status target.'
            };
        }

        if(
            typeof api==='undefined'||
            typeof api.post!=='function'
        ){
            return{
                success:false,
                synced:false,
                error:'Aircon PM database API is unavailable.'
            };
        }

        let sourceState=null;

        try{
            const current=
                await fetchAirconRecordFromDatabase(period);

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
                'Aircon GPMP source refresh failed before save:',
                error
            );
        }

        const normalized=
            normalizeLoadedState(
                sourceState||
                cloneDefaultState()
            );

        const editBasis = JSON.parse(JSON.stringify(normalized));
        if(requestedRowId){
            const targetRows=
                section==='weekly'
                    ?normalized.weeklyRows
                    :normalized.quarterlyRows;

            const foundIndex=
                (targetRows||[])
                    .findIndex(
                        row=>
                            String(
                                row?.id||''
                            ).trim()===
                            requestedRowId
                    );

            if(foundIndex>=0){
                rowIndex=
                    foundIndex;
            }
        }

        if(section==='weekly'){
            if(
                !normalized.weeklyRows?.[rowIndex] ||
                isAirconStructureDeleted(normalized.weeklyRows[rowIndex]) ||
                !isNewWeeklyTarget ||
                !Number.isInteger(monthIndex) ||
                monthIndex<0 ||
                monthIndex>11 ||
                !Number.isInteger(weekIndex) ||
                weekIndex<0 ||
                weekIndex>=weeksInMonth(
                    new Date(period+'T00:00:00').getFullYear(),
                    monthIndex
                )
            ){
                return{
                    success:false,
                    synced:false,
                    error:'Weekly GPMP changes require an explicit month and week (W1–W5); legacy month-only updates are blocked to prevent misattribution.'
                };
            }

            normalized.weeklyRows[rowIndex].weeks=
                normalizeWeeklyGrid(
                    normalized.weeklyRows[rowIndex].weeks,
                    new Date(period+'T00:00:00').getFullYear()
                );

            normalized.weeklyRows[rowIndex]
                .weeks[monthIndex][weekIndex]=status;
        }else{
            if(
                !normalized.quarterlyRows?.[rowIndex]||
                isAirconStructureDeleted(normalized.quarterlyRows[rowIndex])||
                slotIndex>3
            ){
                return{
                    success:false,
                    synced:false,
                    error:'Aircon quarterly GPMP target no longer matches the maintenance form structure.'
                };
            }

            normalized.quarterlyRows[rowIndex]
                .quarters[slotIndex]=status;
        }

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

                if(
                    document.querySelector(
                        '.aircon-maintenance-shell'
                    )
                ){
                    rerenderCurrentForm(
                        currentMode
                    );
                }
            }

            const authoritativeRecord =
                publishAirconAuthoritativeRecord(
                    period,
                    normalized,
                    currentLastUpdated,
                    currentSavedBy,
                    result,
                    'aircon-admin-override'
                );

            try {
                window.dispatchEvent(
                    new CustomEvent(
                        'itsm:aircon-occurrence-saved',
                        {
                            detail: {
                                formType: FORM_TYPE,
                                period,
                                section,
                                rowIndex,
                                slotIndex,
                                monthIndex,
                                weekIndex,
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

        const live=document.querySelectorAll('[data-aircon-key^="weekly:"],[data-aircon-key^="quarterly:"]');

        if(live.length)source=collectStateFromDom();

        if(!source)source=loadState();

        return{

            key:'aircon_pm',

            article:'AIR-CONDITIONING UNITS',

            title:'Air Conditioning Units Preventive Maintenance Schedule',

            formType:FORM_TYPE,

            year:String(source?.header?.year||new Date(getSelectedDate()+'T00:00:00').getFullYear()),

            weeklyRows:(Array.isArray(source?.weeklyRows)?source.weeklyRows:[])
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isAirconStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||'').trim(),
                    months:Array.from({length:12},(_,i)=>normalizeStatus(row?.months?.[i])),
                    weeks:normalizeWeeklyGrid(row?.weeks,source?.header?.year||getSelectedYearForAircon()),
                    frequency:'weekly'
                })),

            quarterlyRows:(Array.isArray(source?.quarterlyRows)?source.quarterlyRows:[])
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isAirconStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||'').trim(),
                    quarters:Array.from({length:4},(_,i)=>normalizeStatus(row?.quarters?.[i])),
                    frequency:'quarterly'
                }))

        };

    }

    function getDefaultGpmpArticleDefinition(){

        const source=applyEffectiveAirconStructure(cloneDefaultState(),getSelectedDate());
        source.header.year=String(getSelectedYearForAircon());

        return{

            key:'aircon_pm',

            article:'AIR-CONDITIONING UNITS',

            title:'Air Conditioning Units Preventive Maintenance Schedule',

            formType:FORM_TYPE,

            year:source.header.year,

            weeklyRows:source.weeklyRows
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isAirconStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:row.component,
                    task:row.task,
                    months:Array.from({length:12},(_,i)=>normalizeStatus(row.months?.[i])),
                    weeks:normalizeWeeklyGrid(row.weeks,source.header.year),
                    frequency:'weekly'
                })),

            quarterlyRows:source.quarterlyRows
                .map((row,rowIndex)=>({row,rowIndex}))
                .filter(({row})=>!isAirconStructureDeleted(row))
                .map(({row,rowIndex})=>({
                    rowId:String(row?.id||'').trim(),
                    rowIndex,
                    component:row.component,
                    task:row.task,
                    quarters:Array.from({length:4},(_,i)=>normalizeStatus(row.quarters?.[i])),
                    frequency:'quarterly'
                }))

        };

    }

    async function refreshCurrentDateFromDatabase() {
        return loadDate(getSelectedDate(), currentMode, { force:true, rerender:true });
    }

    if (
        typeof window !== 'undefined' &&
        !window.__itsmAirconRemoteRecordBound
    ) {
        window.__itsmAirconRemoteRecordBound = true;

        let airconRemoteRefreshTimer = 0;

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

                if (airconRemoteRefreshTimer) {
                    window.clearTimeout(
                        airconRemoteRefreshTimer
                    );
                }

                airconRemoteRefreshTimer =
                    window.setTimeout(
                        async () => {
                            airconRemoteRefreshTimer = 0;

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
                                    '[Aircon] Remote database update applied',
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
                                    'Aircon remote database refresh failed:',
                                    error
                                );
                            }
                        },
                        180
                    );
            }
        );
    }

    if (typeof window !== 'undefined' && !window.__itsmAirconDatabaseRefreshBound) {
        window.__itsmAirconDatabaseRefreshBound = true;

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
                        'aircon-'
                    )
                ) {
                    return;
                }

                refreshCurrentDateFromDatabase()
                    .catch((error) => {
                        console.error(
                            'Aircon PM database refresh failed:',
                            error
                        );
                    });
            }
        );
    }
    registerAirconStructureManager();

    // GPMP may open before the Aircon worksheet is viewed in this session.
    window.setTimeout(() => {
        refreshAirconStructureRecords({ force: true, rerender: false })
            .catch(error => console.warn('[Aircon] Initial structure sync deferred:', error));
    }, 0);

    return {
        version: MODULE_VERSION,
        registerStructureManager:
            registerAirconStructureManager,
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








