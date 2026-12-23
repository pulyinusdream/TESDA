window.itEquipmentAnnualShared = (() => {
const STORAGE_KEY = 'itsm_form_it_equipment_annual';
const DATE_KEY = 'itsm_form_it_equipment_annual:selected_date';
const RECORDS_KEY = 'itsm_form_it_equipment_annual:records';
const FORM_TYPE = 'it_annual_monitoring';
const SYNC_VERSION = 'annual-structure-manager-pass209';
let currentDate = '';
let currentViewingDate = '';
let currentLastUpdated = '';
let currentSavedBy = '';
let currentRecordFound = false;
let currentMode = 'admin';
let loadSequence = 0;
let currentState = {};
let annualFrequencyHistory = {};
let loadedFrequencyMonth = '';
let frequencyLoadFailed = false;
const defaultPreparedBy = () => window.currentUser?.role === 'IT Personnel' ? '' : 'LAURENCE R. ARIMADO';
const recordMemoryCache = new Map();
let bulkStatusChangeInProgress = false;
// Content transcribed from the "IT Equipment Annual" worksheet.
const annualPlan = [
{
article: "IT / EQUIPMENT",
components: [
{
name: "DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS",
specifics: [
{
name: "System Boot",
tasks: [
{ text: "Boot system from a cold start. Monitor for errors and speed of entire boot process." }
]
},
{
name: "System Log-in",
tasks: [
{ text: "Monitor for Errors. Monitor login script." }
]
},
{
name: "Computer Hardware Settings",
tasks: [
{ text: "Verify Device Manager settings" },
{ text: "Check if BIOS up-to-date" },
{ text: "Check Health of Hard Disk (Check Disk, Scandisk and Defrag)" },
{ text: "Check DVD or CD/RW-drive firmware up-to-date" },
{ text: "Check Memory if it is O.K" },
{ text: "For Laptop: battery run-time is normal" }
]
},
{
name: "Viruses, and malware",
tasks: [
{ text: "Anti-virus installed" },
{ text: "Virus scan done (Clients, Local Area Connection)" }
]
},
{
name: "Proper Software loads",
tasks: [
{ text: "Required software is installed and operating" }
]
},
{
name: "Clearance",
tasks: [
{ text: "Unused software removed" },
{ text: "Temporary files removed" },
{ text: "Recycle Bin and caches emptied" }
]
},
{
name: "Interiors, and cleaning",
tasks: [
{ text: "Periphery devices clean" },
{ text: "Dust removed" },
{ text: "No loose parts" },
{ text: "Airflow is O.K." },
{ text: "Cables unplugged and re-plugged" },
{ text: "Fans are operating" }
]
},
{
name: "Security",
tasks: [
{ text: "Change Password" }
]
}
]
},
{
name: "PERIPHERAL DEVICES",
specifics: [
{ name: "Mouse", tasks: [{ text: "Check Functionality" }] },
{ name: "Keyboard", tasks: [{ text: "Check Functionality" }] },
{ name: "Monitor", tasks: [{ text: "Check Functionality" }] },
{ name: "UPS", tasks: [{ text: "Check Condition" }] },
{
name: "Cleaning",
tasks: [
{ text: "" },
{ text: "* Dust removed" },
{ text: "* Cables plugged properly" },
{ text: "* No Loose Parts" }
]
},
{ name: "Printer", tasks: [{ text: "" }] },
{ name: "Printing Output", tasks: [{ text: "Check Print Output / Clean Nozzle and Alignment if needed" }] },
{ name: "Cartridge / Toner / Ink", tasks: [{ text: "Check Ink Level and Toner" }] }
]
},
{
name: "DATA BACK UP",
specifics: [
{
name: "",
tasks: [
{ text: "Do a Data Back Up (Flash Drive, NAS, External HDD)" }
]
}
]
},
{
name: "NETWORK CONNECTION",
specifics: [
{
name: "Network Settings",
tasks: [
{ text: "Verify the Following:" },
{ text: "TCP/IP and/or IPX Settings are Correct" },
{ text: "Domain Name / Workgroup (If connected in a Domain)" },
{ text: "Security Settings" },
{ text: "Client Configurations" },
{ text: "Computer Name" },
{ text: "Check Internet Connection Speed (Do a Speed Test)" }
]
},
{
name: "Browser / Proxy Settings",
tasks: [
{ text: "Verify proper settings and operation" }
]
},
{
name: "Network Components",
tasks: [
{ text: "Check Router (Settings and Connections)" },
{ text: "Check Switch (Connection)" },
{ text: "Modem (Settings and Connections)" },
{ text: "Network Components Clean" },
{ text: "* Dust removed" },
{ text: "* Cables plugged properly" }
]
}
]
}
]
}
];
function isAnnualStructureDeleted(item) {
return !!(item && item.__deleted === true);
}

function getVisibleAnnualArticles() {
    return annualPlan.filter(article => !isAnnualStructureDeleted(article));
}

function getVisibleAnnualComponents(article) {
    return Array.isArray(article?.components)
        ? article.components.filter(component => !isAnnualStructureDeleted(component))
        : [];
}

function getVisibleAnnualSpecifics(component) {
    return Array.isArray(component?.specifics)
        ? component.specifics.filter(specific => !isAnnualStructureDeleted(specific))
        : [];
}

function getVisibleAnnualTasks(specific) {
    return Array.isArray(specific?.tasks)
        ? specific.tasks.filter(task => !isAnnualStructureDeleted(task))
        : [];
}

function getAnnualTaskRowKey(
    task,
    articleIndex,
    componentIndex,
    specificIndex,
    taskIndex
) {
    const stableKey =
        String(task?.stateKey || '').trim();

    return stableKey ||
        `annual:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`;
}

function getNextAnnualStructureStateKey() {
    let max = 0;

    annualPlan.forEach(article => {
        (article.components || []).forEach(component => {
            (component.specifics || []).forEach(specific => {
                (specific.tasks || []).forEach(task => {
                    const match =
                        String(task?.stateKey || '')
                            .match(/^annual:custom:(\d+)$/i);

                    if (!match) return;

                    max = Math.max(
                        max,
                        Number(match[1]) || 0
                    );
                });
            });
        });
    });

    return `annual:custom:${String(max + 1).padStart(4, '0')}`;
}

function getAnnualStructureAdapter() {
    return {
        createTask(label) {
            return {
                stateKey:
                    getNextAnnualStructureStateKey(),
                text: label,
                __deleted: false
            };
        }
    };
}

function registerAnnualStructureManager() {
    if (
        typeof window === 'undefined' ||
        !window.maintenanceStructureManager
    ) {
        return false;
    }

    if (
        window.maintenanceStructureManager.hasPlan?.('annual_it')
    ) {
        return true;
    }

    window.maintenanceStructureManager.registerPlan({
        id: 'annual_it',
        label:
            'IT Equipment Maintenance Monitoring (Annual)',

        getPlan: () => annualPlan,

        getMode: () =>
            getAnnualEffectiveMode(),

        canManage: () =>
            getAnnualEffectiveMode() === 'admin',

        adapter:
            getAnnualStructureAdapter(),

        rerender: () => {
            const mode =
                getAnnualEffectiveMode();

            const rendered =
                rerenderCurrentForm(mode);

            window.requestAnimationFrame(() => {
                bindScreenFit();
                fitScreenForm();
                updateFrequencyProgressButtons();
            });

            return rendered;
        }
    });

    return true;
}

function getSpecificRowSpan(specific) {
    return specific.tasks.length;
}
function getComponentRowSpan(component) {
    return component.specifics.reduce((sum, specific) => sum + getSpecificRowSpan(specific), 0);
}
function getArticleRowSpan(article) {
    return article.components.reduce((sum, component) => sum + getComponentRowSpan(component), 0);
}
function getLocalISODate(date = new Date()) {
    const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return localDate.toISOString().slice(0, 10);
}
function normalizeAnnualPeriod(value) {
    const raw = String(value || '').trim();
    let year = 0;

    const match = raw.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?$/);
    if (match) {
        year = Number(match[1]);
    } else {
        const parsed = value instanceof Date ? value : new Date(raw);
        if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
            year = parsed.getFullYear();
        }
    }

    if (!year) {
        year = new Date().getFullYear();
    }

    return `${year}-01-01`;
}

function getAnnualPeriodPrefix(value) {
    return normalizeAnnualPeriod(value).slice(0, 4) + '-';
}

function escapeHtml(value = '') {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
function normalizeViewingDate(value) {
    const raw = String(value || '').trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return raw;
    }

    const parsed = value instanceof Date ? value : new Date(raw);
    if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
        return getLocalISODate(parsed);
    }

    return getLocalISODate();
}

function getSelectedDate() {
    if (currentViewingDate) {
        currentViewingDate = normalizeViewingDate(currentViewingDate);
        return currentViewingDate;
    }

    currentViewingDate = normalizeViewingDate(getLocalISODate());
    return currentViewingDate;
}

function getSelectedAnnualPeriod() {
    if (currentDate) {
        currentDate = normalizeAnnualPeriod(currentDate);
        return currentDate;
    }

    currentDate = normalizeAnnualPeriod(getSelectedDate());
    return currentDate;
}

function saveSelectedDate(date) {
    const viewingDate = normalizeViewingDate(date);
    currentViewingDate = viewingDate;
    currentDate = normalizeAnnualPeriod(viewingDate);
}
async function selectViewingDate(date, mode = currentMode) {
    const viewingDate = normalizeViewingDate(date);
    saveSelectedDate(viewingDate);

    return loadDate(
        viewingDate,
        mode,
        {
            force: true,
            rerender: true,
            adoptMode: true,
            adoptViewingDate: true
        }
    );
}

function getRecordCache() {
    const records = {};
    recordMemoryCache.forEach((value, key) => { records[key] = value; });
    return records;
}
function getCachedRecord(date) {
    return recordMemoryCache.get(String(date || '').trim()) || null;
}
function setCachedRecord(date, state, lastUpdated = '', savedBy = '') {
    const period = String(date || '').trim();
    if (!period || !state || typeof state !== 'object' || Array.isArray(state)) return;
    recordMemoryCache.set(period, {
        data: normalizeLoadedState(state),
        lastUpdated: lastUpdated || new Date().toISOString(),
        savedBy: String(savedBy || state?.__record_meta?.savedBy || '').trim()
    });
}
function removeCachedRecord(date) {
    recordMemoryCache.delete(String(date || '').trim());
}
function clearCurrentState() {
    currentState = {};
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
    const normalizedState = (
        state &&
        typeof state === 'object' &&
        !Array.isArray(state)
    )
        ? { ...state }
        : {};
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryPreparedBy'))normalizedState.signatoryPreparedBy=defaultPreparedBy();
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryPreparedDesignation'))normalizedState.signatoryPreparedDesignation='';
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryApprovedBy'))normalizedState.signatoryApprovedBy='MARIA BELLBA B. ATIENZA';
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryApprovedDesignation'))normalizedState.signatoryApprovedDesignation='';
    Object.keys(normalizedState).forEach((key) => {
        const value = normalizedState[key];
        if (/(dCp|wCp|mCp|aCp)$/.test(key)) {
            normalizedState[key] = normalizeCpValue(value);
            return;
        }
        if (/(^|:)(d|w|m|q|s|a)$/.test(key)) {
            normalizedState[key] = normalizeStatusValue(value);
        }
    });
    return normalizedState;
}
function renderDateRecordBar() {
    const selectedDate = getSelectedDate();
    const statusText = currentRecordFound
        ? formatRecordStatusLine(currentLastUpdated, currentSavedBy)
        : 'No saved Annual record for this year';
    return `
        <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
            <div class="grid grid-cols-1 gap-3 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,400px)_1fr] md:items-center">
                <label class="block">
                    <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Viewing Date</span>
                    <div class="relative">
                        <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                        <input type="date"
                               id="annual-monitoring-date"
                               value="${selectedDate}"
                               onchange="itEquipmentAnnualShared.selectViewingDate(this.value, '${currentMode}')"
                               class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                    </div>
                </label>
                <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                    <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>
                    <p id="annual-monitoring-record-status" class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">
                        ${statusText}
                    </p>
                </div>
            </div>
        </section>
    `;
}
function rerenderCurrentForm(mode = currentMode) {
    if (window.currentUser?.role === 'IT Personnel' &&
        (window.itPortal?.getCurrentPage() !== 'maintenance' ||
            window.itPortal?.getCurrentMaintenanceView() !== 'annual')) return false;
    const normalizedMode = mode === 'user' ? 'user' : 'admin';

    const userContainer =
        document.getElementById('user-maintenance-mount-point');

    const adminContainer =
        document.getElementById('maintenance-form-display');

    const itContainer =
        document.getElementById('it-maintenance-host');

    let container = null;
    let selector = null;
    let expected = '';

    if (normalizedMode === 'user') {
        container = userContainer;
        selector = document.getElementById('user-maintenance-selector');
        expected = 'itannual';
    } else if (
        itContainer &&
        (!adminContainer || document.body?.dataset?.portal === 'it')
    ) {
        container = itContainer;
        selector = null;
        expected = '';
    } else {
        container = adminContainer;
        selector = document.getElementById('form-selector');
        expected = 'it_annual';
    }

    if (!container) return false;
    if (selector && expected && String(selector.value || '').trim() !== expected) {
        return false;
    }

    container.innerHTML = render(normalizedMode, { skipInitialize: true });

    window.requestAnimationFrame(() => {
        bindScreenFit();
        fitScreenForm();
        updateFrequencyProgressButtons();
    });

    return true;
}
function mergeAnnualDatabaseState(base, incoming) {
    const left =
        base &&
        typeof base === 'object' &&
        !Array.isArray(base)
            ? base
            : {};

    const right =
        incoming &&
        typeof incoming === 'object' &&
        !Array.isArray(incoming)
            ? incoming
            : {};

    const merged = { ...left };

    Object.keys(right).forEach(key => {
        const nextValue = right[key];
        const currentValue = merged[key];

        if (
            nextValue &&
            typeof nextValue === 'object' &&
            !Array.isArray(nextValue) &&
            currentValue &&
            typeof currentValue === 'object' &&
            !Array.isArray(currentValue)
        ) {
            merged[key] =
                mergeAnnualDatabaseState(
                    currentValue,
                    nextValue
                );
            return;
        }

        if (Array.isArray(nextValue)) {
            merged[key] = nextValue.slice();
            return;
        }

        merged[key] = nextValue;
    });

    return merged;
}

async function fetchAnnualRecordFromDatabase(period) {
    const canonicalPeriod =
        normalizeAnnualPeriod(period);

    const yearPrefix =
        getAnnualPeriodPrefix(
            canonicalPeriod
        );

    const role = 'shared';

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
            error:
                'Maintenance database API is unavailable.'
        };
    }

    /*
     * ANNUAL PASS 201
     * ----------------
     * Annual is append-only and older releases stored the selected
     * literal date as Period. One calendar year can therefore contain
     * many effective records such as:
     *
     *   2026-09-24
     *   2026-10-15
     *   2026-11-05
     *   2026-11-09
     *
     * Those records are NOT alternatives. Together they represent the
     * accumulated Annual state. GPMP already reads the year as a group.
     * The individual Annual plan must do the same.
     */
    let listResult = null;

    try {
        listResult = await window.maintenanceCloud.getITPlanFrequencyRecords(FORM_TYPE, canonicalPeriod);
    } catch (error) {
        console.warn(
            'Annual year-wide database list failed; exact canonical fallback will be attempted.',
            error
        );
    }

    if (
        listResult?.success &&
        Array.isArray(listResult.records)
    ) {
        const records =
            listResult.records
                .filter(record => {
                    const formType =
                        String(
                            record?.formType ||
                            record?.form_type ||
                            ''
                        ).trim();

                    const recordRole =
                        String(
                            record?.role ||
                            'shared'
                        )
                            .trim()
                            .toLowerCase();

                    const recordPeriod =
                        String(
                            record?.period ||
                            ''
                        ).trim();

                    return (
                        formType === FORM_TYPE &&
                        recordRole === 'shared' &&
                        recordPeriod.startsWith(
                            yearPrefix
                        )
                    );
                })
                /*
                 * Merge from oldest to newest so a newer value for the
                 * same Annual key wins, while untouched keys from older
                 * dates remain available.
                 */
                .sort((a, b) => {
                    const at =
                        String(
                            a?.lastUpdated ||
                            a?.last_updated ||
                            a?.updatedAt ||
                            ''
                        );

                    const bt =
                        String(
                            b?.lastUpdated ||
                            b?.last_updated ||
                            b?.updatedAt ||
                            ''
                        );

                    if (at !== bt) {
                        return at.localeCompare(bt);
                    }

                    return String(
                        a?.period || ''
                    ).localeCompare(
                        String(
                            b?.period || ''
                        )
                    );
                });

        if (records.length) {
            let mergedState = {};
            let newestRecord = null;

            records.forEach(record => {
                const payload =
                    record?.data &&
                    typeof record.data ===
                        'object' &&
                    !Array.isArray(
                        record.data
                    )
                        ? (
                            record.data.data &&
                            typeof record.data.data ===
                                'object' &&
                            !Array.isArray(
                                record.data.data
                            )
                                ? record.data.data
                                : record.data
                        )
                        : {};

                mergedState =
                    mergeAnnualDatabaseState(
                        mergedState,
                        payload
                    );

                newestRecord = record;
            });

            return {
                success: true,
                found: true,

                recordId:
                    newestRecord?.recordId ||
                    newestRecord?.record_id ||
                    '',

                logicalRecordId:
                    [
                        FORM_TYPE,
                        role,
                        canonicalPeriod
                    ].join(':'),

                formType: FORM_TYPE,
                role,

                /*
                 * The UI works against one canonical annual period even
                 * though its source was assembled from legacy date rows.
                 */
                period:
                    canonicalPeriod,

                requestedPeriod:
                    canonicalPeriod,

                resolvedPeriod:
                    canonicalPeriod,

                sourcePeriods:
                    records
                        .map(record =>
                            String(
                                record?.period ||
                                ''
                            ).trim()
                        )
                        .filter(Boolean),

                sourceRecordCount:
                    records.length,

                lastUpdated:
                    newestRecord?.lastUpdated ||
                    newestRecord?.last_updated ||
                    newestRecord?.updatedAt ||
                    '',

                savedBy:
                    newestRecord?.savedBy ||
                    newestRecord?.saved_by ||
                    '',

                sourceSheet:
                    newestRecord?.sourceSheet ||
                    newestRecord?.source_sheet ||
                    '',

                frequencyHistory: window.maintenanceCloud.getITPlanOccurrences(records, getSelectedDate().slice(0, 7)),
                data:
                    mergedState,

                resolution:
                    'annual-year-merged'
            };
        }
    }

    /*
     * Safety fallback for a clean/new database that already has only the
     * canonical annual period.
     */
    const recordId =
        [
            FORM_TYPE,
            role,
            canonicalPeriod
        ].join(':');

    const exactParams = [
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        `&role=${encodeURIComponent(role)}`,
        `&period=${encodeURIComponent(canonicalPeriod)}`,
        `&recordId=${encodeURIComponent(recordId)}`,
        '&fresh=1',
        `&_=${Date.now()}`
    ].join('');

    const exact = listResult?.success
        ? { success: true, found: false }
        : await getter('getMaintenanceForm', exactParams);

    if (
        exact?.success &&
        exact?.found
    ) {
        return {
            ...exact,
            requestedPeriod:
                canonicalPeriod,
            resolvedPeriod:
                canonicalPeriod,
            resolution:
                'exact-canonical-fallback'
        };
    }

    return {
        success:
            listResult?.success === true && exact?.success === true,
        found: false,
        data: null,
        requestedPeriod:
            canonicalPeriod,
        resolvedPeriod:
            canonicalPeriod,
        sourcePeriods: [],
        sourceRecordCount: 0,
        resolution:
            'annual-year-none',
        error:
            exact?.error ||
            exact?.message ||
            listResult?.error ||
            listResult?.message ||
            ''
    };
}
async function loadDate(date, mode = currentMode, options = {}) {
    const requestedDate = normalizeViewingDate(date);
    const period = normalizeAnnualPeriod(requestedDate);
    if (!/^\d{4}-01-01$/.test(period)) return;

    const requestedMode = mode === 'user' ? 'user' : 'admin';
    const shouldAdoptMode =
        options?.adoptMode !== false &&
        options?.rerender !== false;

    const shouldAdoptViewingDate =
        options?.adoptViewingDate === true ||
        !currentViewingDate;

    if (shouldAdoptMode) {
        currentMode = requestedMode;
    }

    /*
     * Annual has TWO dates:
     * 1) currentViewingDate = the exact day/month shown in the UI and used
     *    by Daily/Weekly popup calendars.
     * 2) currentDate = canonical annual DB period (YYYY-01-01).
     *
     * Background/GPMP/User hydration may call loadDate() with YYYY-01-01.
     * That must NEVER replace an already selected viewing date.
     */
    currentDate = period;

    if (shouldAdoptViewingDate) {
        currentViewingDate = requestedDate;
    } else if (
        !currentViewingDate ||
        normalizeAnnualPeriod(currentViewingDate) !== period
    ) {
        currentViewingDate = requestedDate;
    }

    const viewingDate = getSelectedDate();
    // Daily and weekly marks on this annual plan depend on the viewing month.
    if (loadedFrequencyMonth !== viewingDate.slice(0, 7)) loadedFrequencyMonth = '';
    frequencyLoadFailed = false;
    const sequence = ++loadSequence;
    const status = document.getElementById('annual-monitoring-record-status');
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
        const result = await fetchAnnualRecordFromDatabase(period);
        if (sequence !== loadSequence) return;
        annualFrequencyHistory = result.frequencyHistory || window.maintenanceCloud.getITPlanOccurrences([result], viewingDate.slice(0, 7));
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
                'The database did not return a valid Annual Monitoring response.';
        }
    } catch (error) {
        if (sequence !== loadSequence) return;
        console.error('Annual Monitoring database load failed:', error);
        loadError = error?.message || 'Unable to load Annual Monitoring from the database.';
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
        saveState(loadedState);
        setCachedRecord(period, loadedState, lastUpdated, savedBy);
    } else {
        clearCurrentState();
    }
    currentRecordFound = found;
    currentLastUpdated = lastUpdated;
    currentSavedBy = savedBy;
    if (sequence !== loadSequence) return;
    frequencyLoadFailed = Boolean(loadError);
    loadedFrequencyMonth = loadError ? '' : viewingDate.slice(0, 7);
    if (options.rerender !== false) {
        const renderMode =
            requestedMode === 'user'
                ? 'user'
                : getAnnualEffectiveMode();

        currentMode = renderMode;
        rerenderCurrentForm(renderMode);
    }
    // The IT portal redraws the form itself. Its open dialog lives outside that form.
    const dialog = document.getElementById('annual-frequency-period-dialog');
    if (dialog?.open && dialog.dataset.frequencyRow) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, dialog.dataset.frequencyCode,
            dialog.dataset.frequencyEditable === '1');
    }
    window.requestAnimationFrame(() => {
        const refreshedStatus = document.getElementById('annual-monitoring-record-status');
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
        refreshedStatus.textContent = 'No saved Annual record for this year';
        refreshedStatus.classList.add('text-slate-500');
    });
}
function initialize(mode = currentMode) {
    currentMode = mode === 'user' ? 'user' : 'admin';
    const viewingDate = getSelectedDate();
    window.setTimeout(() => {
        loadDate(viewingDate, currentMode, {
            force: true,
            rerender: true,
            adoptMode: true,
            adoptViewingDate: true
        });
    }, 0);
}
function normalizeStatusValue(value) {
    if (value === true) return "checked";
    if (value === false || value === null || value === undefined) return "";
    const normalized = String(value).trim().toLowerCase();
    if (["checked", "check", "✓", "yes", "done", "true"].includes(normalized)) return "checked";
    if (["x", "no", "not inspected", "not monitored", "not accomplished"].includes(normalized)) return "x";
    return "";
}
function getStatusSymbol(value) {
    const status = normalizeStatusValue(value);
    if (status === "checked") return "✓";
    if (status === "x") return "X";
    return "";
}
function normalizeCpValue(value) {
    if (value === true) return "U";
    const normalized = String(value || "").trim().toUpperCase();
    return normalized === "U" || normalized === "I" ? normalized : "";
}
function loadState() {
    return normalizeLoadedState(currentState);
}
function saveState(state) {
    currentState = normalizeLoadedState(state);
    return currentState;
}
function collectStateFromDom(options = {}) {
    const state = {};
    const editableOnly = options.editableOnly === true;

    document.querySelectorAll('[data-itsm-annual-key]').forEach((element) => {
        if (editableOnly && element.dataset.itsmAnnualEditable !== '1') return;
        const key = element.dataset.itsmAnnualKey;
        if (!key) return;
        state[key] = element.value;
    });

    if (!editableOnly) {
        state.__frequencyPeriods = getFrequencyPeriodStore();
    }

    return state;
}

function collectAnnualUserEditableState() {
    return collectStateFromDom({ editableOnly: true });
}

function mergeAnnualUserFrequencyPeriods(authoritativeStore = {}, localStore = {}) {
    const merged =
        authoritativeStore &&
        typeof authoritativeStore === 'object' &&
        !Array.isArray(authoritativeStore)
            ? JSON.parse(JSON.stringify(authoritativeStore))
            : {};

    const local =
        localStore &&
        typeof localStore === 'object' &&
        !Array.isArray(localStore)
            ? localStore
            : {};

    Object.keys(local).forEach((rowKey) => {
        if (!isAnnualPeripheralRow(rowKey)) return;
        merged[rowKey] = JSON.parse(JSON.stringify(local[rowKey] || {}));
    });

    return merged;
}

async function prepareAnnualSaveState(period, snapshot = null) {
    if (getAnnualEffectiveMode() !== 'user') {
        return normalizeLoadedState(snapshot || collectStateFromDom());
    }

    let base = normalizeLoadedState(loadState());

    try {
        const latest = await fetchAnnualRecordFromDatabase(period);
        if (
            latest?.success &&
            latest?.found &&
            latest?.data &&
            typeof latest.data === 'object'
        ) {
            const payload =
                latest.data.data &&
                typeof latest.data.data === 'object' &&
                !Array.isArray(latest.data.data)
                    ? latest.data.data
                    : latest.data;

            base = normalizeLoadedState(payload);
        }
    } catch (error) {
        console.warn(
            'Annual User save preflight could not refresh the latest database record; preserving currently loaded state.',
            error
        );
    }

    const editable = collectAnnualUserEditableState();
    const localFrequencyPeriods = getFrequencyPeriodStore();
    const authoritativeFrequencyPeriods =
        base?.__frequencyPeriods &&
        typeof base.__frequencyPeriods === 'object' &&
        !Array.isArray(base.__frequencyPeriods)
            ? base.__frequencyPeriods
            : {};

    return normalizeLoadedState({
        ...base,
        ...editable,
        __frequencyPeriods: mergeAnnualUserFrequencyPeriods(
            authoritativeFrequencyPeriods,
            localFrequencyPeriods
        )
    });
}
function renderTextCell(text, editable, minHeight = 34) {
    const safeText = text || "";
    const resizeJs = "this.style.height='auto';this.style.height=this.scrollHeight+'px';";
    const baseClass = editable
        ? "w-full bg-transparent outline-none resize-none text-[10px] leading-tight focus:bg-yellow-100 overflow-hidden"
        : "w-full bg-transparent outline-none resize-none text-[10px] leading-tight text-slate-700 cursor-not-allowed overflow-hidden";
    return `<textarea ${editable ? "" : "readonly"}
                class="${baseClass}"
                style="min-height:${minHeight}px;"
                oninput="${resizeJs}"
                onfocus="${resizeJs}">${safeText}</textarea>`;
}
function getBulkStatusGroup(componentName = '', specificName = '') {
    const component = String(componentName || '').trim().toUpperCase();
    const specific = String(specificName || '').trim().toUpperCase();

    if (component === 'PERIPHERAL DEVICES') {
        if (['MOUSE', 'KEYBOARD', 'MONITOR', 'UPS'].includes(specific)) {
            return {
                key: 'peripheral_devices',
                label: 'Peripheral Devices'
            };
        }

        if (specific === 'CLEANING') {
            return {
                key: 'cleaning',
                label: 'Cleaning'
            };
        }

        if (specific === 'PRINTER') {
            return {
                key: 'printer',
                label: 'Printer'
            };
        }

        if (specific === 'PRINTING OUTPUT') {
            return {
                key: 'printing_output',
                label: 'Printing Output'
            };
        }

        if (specific === 'CARTRIDGE / TONER / INK' || specific === 'CARTRIDGE/TONER/INK') {
            return {
                key: 'cartridge_toner_ink',
                label: 'Cartridge / Toner / Ink'
            };
        }
    }

    if (component === 'DATA BACK UP') {
        return {
            key: 'data_backup',
            label: 'Data Backup'
        };
    }

    return null;
}

function ensureCheckAllDialog() {
    let dialog = document.getElementById('annual-check-all-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'annual-check-all-dialog';
    dialog.className = 'annual-check-all-dialog';
    dialog.innerHTML = `
        <form method="dialog" class="annual-check-all-panel">
            <div class="annual-check-all-icon" aria-hidden="true">
                <i class="fa-solid fa-check-double"></i>
            </div>
            <div class="annual-check-all-content">
                <h3>Check this maintenance section?</h3>
                <p id="annual-check-all-message">
                    Do you want to check all applicable columns in this maintenance section?
                </p>
                <div class="annual-check-all-actions">
                    <button type="button"
                            class="annual-check-all-no"
                            data-annual-check-all="no">
                        No, Check Only This
                    </button>
                    <button type="button"
                            class="annual-check-all-yes"
                            data-annual-check-all="yes">
                        Yes, Check All
                    </button>
                </div>
            </div>
        </form>
    `;

    document.body.appendChild(dialog);
    return dialog;
}

function askCheckAllConfirmation(sectionLabel) {
    const dialog = ensureCheckAllDialog();
    const message = dialog.querySelector('#annual-check-all-message');
    if (message) {
        message.textContent =
            `Do you want to check all applicable columns in ${sectionLabel}?`;
    }

    return new Promise((resolve) => {
        let settled = false;

        const finish = (answer) => {
            if (settled) return;
            settled = true;
            dialog.removeEventListener('click', handleClick);
            dialog.removeEventListener('cancel', handleCancel);
            if (dialog.open) dialog.close();
            resolve(answer);
        };

        const handleClick = (event) => {
            const button = event.target.closest('[data-annual-check-all]');
            if (!button) return;
            finish(button.dataset.annualCheckAll === 'yes');
        };

        const handleCancel = (event) => {
            event.preventDefault();
            finish(false);
        };

        dialog.addEventListener('click', handleClick);
        dialog.addEventListener('cancel', handleCancel);
        dialog.showModal();
    });
}

function getEditableStatusCellsInGroup(groupKey) {
    if (!groupKey) return [];
    return Array.from(
        document.querySelectorAll(
            `.annual-status-cell.annual-status-editable[data-annual-bulk-group="${groupKey}"]`
        )
    );
}

function syncStatus(wrapper) {
    if (!wrapper) return;
    const input = wrapper.querySelector('.annual-status-value');
    const symbol = wrapper.querySelector('.annual-status-symbol');
    const status = normalizeStatusValue(input?.value || '');

    if (input) input.value = status;
    if (symbol) {
        symbol.textContent = getStatusSymbol(status);
        symbol.classList.toggle('is-x', status === 'x');
    }

    wrapper.classList.toggle('is-checked', status === 'checked');
    wrapper.classList.toggle('is-x', status === 'x');
}

function checkAllStatusCellsInGroup(groupKey) {
    if (!groupKey) return 0;

    const cells = getEditableStatusCellsInGroup(groupKey);
    let changed = 0;

    bulkStatusChangeInProgress = true;
    try {
        cells.forEach((cell) => {
            const input = cell.querySelector('.annual-status-value');
            if (!input) return;

            // Preserve any existing ✓ or X. Bulk selection fills blank cells only.
            const current = normalizeStatusValue(input.value);
            if (current !== '') return;

            input.value = 'checked';
            syncStatus(cell);
            changed += 1;
        });
    } finally {
        bulkStatusChangeInProgress = false;
    }

    return changed;
}

function renderStatusCell(value, editable, stateKey, bulkGroup = null) {
    const status = normalizeStatusValue(value);
    const editableClass = editable ? "annual-status-editable" : "annual-status-locked";
    const clickHandler = editable ? `onclick="itEquipmentAnnualShared.cycleStatus(this)"` : "";
    const bulkGroupAttr = bulkGroup?.key
        ? `data-annual-bulk-group="${bulkGroup.key}" data-annual-bulk-label="${bulkGroup.label}"`
        : "";
    return `
        <div class="annual-status-cell ${editableClass}"
             ${clickHandler}
             ${bulkGroupAttr}
             title="${editable ? "Click to cycle: blank → ✓ → X → blank" : ""}">
            <input type="hidden"
                   class="annual-status-value"
                   value="${status}"
                   data-itsm-annual-key="${stateKey}"
                   ${editable ? 'data-itsm-annual-editable="1"' : ''}
                   onchange="itEquipmentAnnualShared.scheduleAutoSave()">
            <span class="annual-status-symbol ${status === "x" ? "is-x" : ""}"
                  aria-hidden="true">${getStatusSymbol(status)}</span>
        </div>
    `;
}
async function cycleStatus(wrapper) {
    if (!wrapper || wrapper.classList.contains("annual-status-locked")) return;
    const input = wrapper.querySelector(".annual-status-value");
    if (!input) return;

    const current = normalizeStatusValue(input.value);

    /*
     * Offer Check All only for blank → ✓ in applicable groups.
     * Existing ✓ → X → blank behavior remains unchanged.
     */
    if (current === "" && !bulkStatusChangeInProgress) {
        const groupKey = String(wrapper.dataset.annualBulkGroup || "").trim();
        const groupLabel = String(wrapper.dataset.annualBulkLabel || "").trim();
        const groupCells = getEditableStatusCellsInGroup(groupKey);

        if (groupKey && groupCells.length > 1) {
            const checkAll = await askCheckAllConfirmation(
                groupLabel || "this maintenance section"
            );

            if (checkAll) {
                const changed = checkAllStatusCellsInGroup(groupKey);
                if (changed > 0) scheduleAutoSave();
                return;
            }
        }
    }

    input.value = current === "" ? "checked" : (current === "checked" ? "x" : "");
    syncStatus(wrapper);
    scheduleAutoSave();
}
function renderCpCell(value, editable, stateKey, userMode=false) {
    const cpValue = normalizeCpValue(value);
    if (editable && userMode) {
        if (cpValue === "I") {
            return `
                <div class="annual-cp-readonly">
                    I
                    <input type="hidden"
                           value="I"
                           data-itsm-annual-key="${stateKey}">
                </div>
            `;
        }
        return `
            <div class="annual-cp-user-toggle"
                 style="width:100%;min-height:34px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;font-size:11px;font-weight:800;color:#1d4ed8;"
                 onclick="itEquipmentAnnualShared.cycleCp(this)"
                 title="Click to mark U; click again to clear">
                <input type="hidden"
                       class="annual-cp-value"
                       value="${cpValue === "U" ? "U" : ""}"
                       data-itsm-annual-key="${stateKey}"
                       data-itsm-annual-editable="1">
                <span class="annual-cp-symbol" aria-hidden="true">${cpValue === "U" ? "U" : ""}</span>
            </div>
        `;
    }
    if (editable) {
        return `
            <select class="annual-cp-select"
                    data-itsm-annual-key="${stateKey}"
                    data-itsm-annual-editable="1"
                    aria-label="Concerned Person" onchange="itEquipmentAnnualShared.scheduleAutoSave()">
                <option value="" ${cpValue === "" ? "selected" : ""}>—</option>
                <option value="U" ${cpValue === "U" ? "selected" : ""}>U</option>
                <option value="I" ${cpValue === "I" ? "selected" : ""}>I</option>
            </select>
        `;
    }
    return `
        <div class="annual-cp-readonly">
            ${cpValue || ""}
            <input type="hidden"
                   value="${cpValue}"
                   data-itsm-annual-key="${stateKey}" onchange="itEquipmentAnnualShared.scheduleAutoSave()">
        </div>
    `;
}

function cycleCp(cell) {
    if (!cell) return;
    const input = cell.querySelector(".annual-cp-value");
    const symbol = cell.querySelector(".annual-cp-symbol");
    if (!input) return;

    const stateKey = String(input.dataset.itsmAnnualKey || '').trim();
    const rowKey = stateKey.replace(/:(?:dCp|wCp|mCp|aCp)$/, '');

    if (getAnnualEffectiveMode() === 'user' && !isAnnualPeripheralRow(rowKey)) {
        return;
    }

    const current = normalizeCpValue(input.value);
    input.value = current === "U" ? "" : "U";
    if (symbol) symbol.textContent = input.value;
    scheduleAutoSave();
}
function getFrequencyPeriodStore(){
    const state = loadState();
    const store = state?.__frequencyPeriods;
    const periods = store && typeof store === 'object' && !Array.isArray(store)
        ? JSON.parse(JSON.stringify(store))
        : {};
    return api.applyPendingMaintenanceOccurrences(FORM_TYPE, getSelectedAnnualPeriod(), periods);
}

function getDisplayedFrequencyPeriods() {
    return window.maintenanceCloud.getITPlanDisplayedFrequencies(annualFrequencyHistory, getFrequencyPeriodStore(), FORM_TYPE, getSelectedAnnualPeriod(), getSelectedDate().slice(0, 7));
}

function setFrequencyPeriodStore(store){
    const next = normalizeLoadedState(loadState());
    next.__frequencyPeriods = store && typeof store === 'object' && !Array.isArray(store)
        ? JSON.parse(JSON.stringify(store))
        : {};
    saveState(next);
    return true;
}

function getFrequencyPeriodItems(freq, selectedDate = getSelectedDate()) {
    return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), selectedDate);
}

function findAnnualTaskMeta(rowKey) {
    const target = String(rowKey || '').trim();

    for (
        let articleIndex = 0;
        articleIndex < annualPlan.length;
        articleIndex += 1
    ) {
        const article = annualPlan[articleIndex];
        if (isAnnualStructureDeleted(article)) continue;

        for (
            let componentIndex = 0;
            componentIndex < (article.components || []).length;
            componentIndex += 1
        ) {
            const component = article.components[componentIndex];
            if (isAnnualStructureDeleted(component)) continue;

            for (
                let specificIndex = 0;
                specificIndex < (component.specifics || []).length;
                specificIndex += 1
            ) {
                const specific = component.specifics[specificIndex];
                if (isAnnualStructureDeleted(specific)) continue;

                for (
                    let taskIndex = 0;
                    taskIndex < (specific.tasks || []).length;
                    taskIndex += 1
                ) {
                    const task = specific.tasks[taskIndex];
                    if (isAnnualStructureDeleted(task)) continue;

                    const key =
                        getAnnualTaskRowKey(
                            task,
                            articleIndex,
                            componentIndex,
                            specificIndex,
                            taskIndex
                        );

                    if (key === target) {
                        return {
                            article:
                                article.article || '',
                            component:
                                component.name || '',
                            specific:
                                specific.name || '',
                            task:
                                task.text || ''
                        };
                    }
                }
            }
        }
    }

    return {};
}

function isAnnualPeripheralRow(rowKey) {
    const meta = findAnnualTaskMeta(rowKey);
    return String(meta?.component || '')
        .trim()
        .toUpperCase() === 'PERIPHERAL DEVICES';
}

function getAnnualEffectiveMode() {
    const userContainer =
        document.getElementById('user-maintenance-mount-point');
    const adminContainer =
        document.getElementById('maintenance-form-display');
    const itContainer =
        document.getElementById('it-maintenance-host');

    const annualNode =
        document.getElementById('annual-monitoring-date') ||
        document.querySelector('.annual-maintenance-shell');

    if (
        annualNode &&
        userContainer &&
        userContainer.contains(annualNode)
    ) {
        return 'user';
    }

    if (
        annualNode &&
        (
            (adminContainer && adminContainer.contains(annualNode)) ||
            (itContainer && itContainer.contains(annualNode))
        )
    ) {
        return 'admin';
    }

    return currentMode === 'user' ? 'user' : 'admin';
}

function getFrequencyPeriodStatus(rowKey, freq, periodKey, store = null) {
    const source = store || getDisplayedFrequencyPeriods();
    const bucket = source?.[rowKey]?.[freq];
    const legacyKey = freq === 's' ? periodKey.replace(/-S([12])$/, '-H$1') : periodKey;
    return normalizeStatusValue(bucket?.[periodKey] ?? bucket?.[legacyKey]);
}

function calculateFrequencyPeriodSummary(rowKey, freq, store = null) {
    const source = store || getDisplayedFrequencyPeriods();
    const items = getFrequencyPeriodItems(freq);
    let required = 0;
    let completed = 0;
    let failed = 0;
    let pending = 0;
    let upcoming = 0;
    items.forEach((item) => {
        if (item.locked) return;
        const status = getFrequencyPeriodStatus(rowKey, freq, item.key, source);
        if (!item.due) {
            upcoming += 1;
            return;
        }
        required += 1;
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

function frequencySummaryTone(summary) {
    if (!summary || !summary.required) return 'annual-progress-neutral';
    if (summary.failed > 0) return 'annual-progress-danger';
    if (summary.pending > 0) return 'annual-progress-warning';
    return 'annual-progress-success';
}

function renderFrequencyProgressCell(rowKey, freq, editable, taskLabel = '') {
    const code = String(freq || '').toUpperCase();
    const title = editable
        ? `Open ${code} monitoring periods${taskLabel ? `: ${escapeHtml(taskLabel)}` : ''}`
        : `View only · Open ${code} monitoring periods${taskLabel ? `: ${escapeHtml(taskLabel)}` : ''}`;

    return `<button
        type="button"
        class="annual-progress-button annual-progress-neutral${editable ? '' : ' annual-progress-view-only'}"
        data-annual-frequency-row-key="${escapeHtml(rowKey)}"
        data-annual-frequency-code="${code.toLowerCase()}"
        data-annual-frequency-editable="${editable ? '1' : '0'}"
        onclick="itEquipmentAnnualShared.openFrequencyPeriodDrilldown(
            '${escapeHtml(rowKey)}',
            '${code.toLowerCase()}',
            ${editable ? 'true' : 'false'}
        )"
        title="${title}">
        <span class="annual-progress-code">${code}</span>
        <span class="annual-progress-count">Open</span>
        <span class="annual-progress-percent">${editable ? 'Periods' : 'View only'}</span>
    </button>`;
}

function updateFrequencyProgressButtons() {
    const store = getDisplayedFrequencyPeriods();
    document.querySelectorAll('[data-annual-frequency-row-key]').forEach((button) => {
        const rowKey = String(button.dataset.annualFrequencyRowKey || '').trim();
        const freq = String(button.dataset.annualFrequencyCode || '').trim();
        if (!rowKey || !freq) return;
        const summary = calculateFrequencyPeriodSummary(rowKey, freq, store);
        button.classList.remove('annual-progress-neutral', 'annual-progress-success', 'annual-progress-warning', 'annual-progress-danger');
        button.classList.add(frequencySummaryTone(summary));
        const count = button.querySelector('.annual-progress-count');
        const percent = button.querySelector('.annual-progress-percent');
        if (count) count.textContent = summary.required ? `${summary.completed}/${summary.required}` : '0/0';
        if (percent) percent.textContent = summary.required ? `${summary.percent}%` : 'No due periods';
    });
}

function ensureFrequencyPeriodDialog() {
    let dialog = document.getElementById('annual-frequency-period-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'annual-frequency-period-dialog';
    dialog.className = 'annual-frequency-period-dialog';
    dialog.innerHTML = `<div class="annual-frequency-period-panel"><div class="annual-frequency-period-header"><div><p class="annual-frequency-period-eyebrow">MAINTENANCE FREQUENCY DETAIL</p><h3 id="annual-frequency-period-title">Maintenance Periods</h3><p id="annual-frequency-period-subtitle"></p></div><button type="button" class="annual-frequency-period-close" onclick="itEquipmentAnnualShared.closeFrequencyPeriodDrilldown()" aria-label="Close">×</button></div><div id="annual-frequency-period-summary" class="annual-frequency-period-summary"></div><div id="annual-frequency-period-grid" class="annual-frequency-period-grid"></div><div class="annual-frequency-period-legend"><span><b>✓</b> Completed</span><span><b>X</b> Not accomplished</span><span><b>—</b> Pending</span><span><b>N/A</b> Not applicable</span><span class="annual-frequency-period-note">Future applicable periods may be encoded in advance but are excluded from compliance until due.</span></div></div>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeFrequencyPeriodDrilldown();
    });
    return dialog;
}

function frequencyPeriodTitle(freq) {
    return ({ d: 'Daily', w: 'Weekly', m: 'Monthly', q: 'Quarterly', s: 'Semi-Annual', a: 'Annual' })[String(freq || '').toLowerCase()] || String(freq || '').toUpperCase();
}

function renderFrequencyPeriodDialog(rowKey, freq, editable) {
    const dialog = ensureFrequencyPeriodDialog();
    const loaded = loadedFrequencyMonth === getSelectedDate().slice(0, 7);
    const canEditRow = editable && (getAnnualEffectiveMode() !== 'user' || isAnnualPeripheralRow(rowKey));
    dialog.dataset.frequencyRow = rowKey;
    dialog.dataset.frequencyCode = freq;
    dialog.dataset.frequencyEditable = canEditRow ? '1' : '0';
    const meta = findAnnualTaskMeta(rowKey);
    const store = getDisplayedFrequencyPeriods();
    const summary = calculateFrequencyPeriodSummary(rowKey, freq, store);
    const items = getFrequencyPeriodItems(freq);
    const title = dialog.querySelector('#annual-frequency-period-title');
    const subtitle = dialog.querySelector('#annual-frequency-period-subtitle');
    const summaryHost = dialog.querySelector('#annual-frequency-period-summary');
    const grid = dialog.querySelector('#annual-frequency-period-grid');

    if (title) title.textContent = `${frequencyPeriodTitle(freq)} · ${meta.specific || meta.component || 'Maintenance'}`;
    if (subtitle) {
        subtitle.textContent = loaded
            ? `${meta.task || ''}${canEditRow ? '' : ' · View only'}`
            : frequencyLoadFailed
                ? 'Saved checks could not be loaded. Refresh the plan to try again.'
                : 'Loading saved checks…';
    }
    if (summaryHost) {
        summaryHost.innerHTML = `<div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div><div><span>Compliance</span><strong>${summary.percent}%</strong></div><div><span>Pending</span><strong>${summary.pending}</strong></div><div><span>Exceptions</span><strong>${summary.failed}</strong></div>`;
    }
    if (grid) {
        grid.innerHTML = items.map((item) => {
            const status = getFrequencyPeriodStatus(rowKey, freq, item.key, store);
            let tone = item.locked ? 'is-locked' : (item.due ? 'is-pending' : 'is-upcoming');
            let symbol = '—';
            let label = item.locked ? 'Not applicable' : (item.due ? 'Pending' : 'Upcoming');
            if (!item.locked && status === 'checked') {
                tone = 'is-checked';
                symbol = '✓';
                label = item.due ? 'Completed' : 'Completed · Advance';
            } else if (!item.locked && status === 'x') {
                tone = 'is-x';
                symbol = 'X';
                label = item.due ? 'Not accomplished' : 'Not accomplished · Advance';
            }
            const canEdit = loaded && canEditRow && !item.locked;
            return `<button type="button" class="annual-frequency-period-item ${tone}" data-annual-period-row-key="${escapeHtml(rowKey)}" data-annual-period-code="${escapeHtml(freq)}" data-annual-period-key="${escapeHtml(item.key)}" data-annual-period-editable="${canEdit ? '1' : '0'}" ${canEdit ? 'onclick="itEquipmentAnnualShared.cycleFrequencyPeriodStatus(this)"' : 'disabled'}><span class="annual-frequency-period-label">${escapeHtml(item.label)}</span><span class="annual-frequency-period-sub">${escapeHtml(item.subLabel || '')}</span><span class="annual-frequency-period-symbol">${symbol}</span><span class="annual-frequency-period-status">${label}</span></button>`;
        }).join('');
    }
}

function openFrequencyPeriodDrilldown(rowKey, freq, editable = false) {
    const dialog = ensureFrequencyPeriodDialog();

    renderFrequencyPeriodDialog(
        rowKey,
        String(freq || '').toLowerCase(),
        Boolean(editable)
    );

    if (!dialog.open) dialog.showModal();
}

function closeFrequencyPeriodDrilldown() {
    const dialog = document.getElementById('annual-frequency-period-dialog');
    if (dialog?.open) dialog.close();
}



function broadcastAnnualAuthoritativeRecord(result, period, fallbackSavedBy = '') {
    if (!result?.success) return false;

    const cloud = (
        typeof maintenanceCloud !== 'undefined'
            ? maintenanceCloud
            : (typeof window !== 'undefined' ? window.maintenanceCloud : null)
    );

    const raw =
        result?.data &&
        typeof result.data === 'object' &&
        !Array.isArray(result.data)
            ? result.data
            : null;

    const authoritative =
        raw?.data &&
        typeof raw.data === 'object' &&
        !Array.isArray(raw.data)
            ? raw.data
            : raw;

    const record = {
        recordId:
            result.recordId ||
            result.record_id ||
            [FORM_TYPE, 'shared', period].join(':'),
        logicalRecordId:
            result.logicalRecordId ||
            result.logical_record_id ||
            [FORM_TYPE, 'shared', period].join(':'),
        formType: FORM_TYPE,
        formName: 'IT Annual Monitoring',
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
        data:
            authoritative && typeof authoritative === 'object'
                ? authoritative
                : loadState()
    };

    /*
     * maintenanceCloud already owns the cross-tab BroadcastChannel/storage
     * bridge. Reuse that bridge without performing another database save.
     */
    if (cloud && typeof cloud._broadcastSavedRecord === 'function') {
        try {
            cloud._broadcastSavedRecord(record, result);
        } catch (error) {
            console.warn(
                'Annual cross-tab broadcast failed:',
                error
            );
        }
    }

    try {
        window.dispatchEvent(
            new CustomEvent('itsm:maintenance-refresh', {
                detail: {
                    formType: FORM_TYPE,
                    period,
                    record,
                    source: 'annual-authoritative-save'
                }
            })
        );
    } catch (error) {}

    return true;
}

async function saveFrequencyPeriodToBackend(rowKey,freq,periodKey,status) {
    const code=String(freq||'').trim().toLowerCase();
    const period=getSelectedAnnualPeriod();
    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';

    if(typeof api==='undefined'||typeof api.post!=='function'){
        return{success:false,error:'Maintenance database API is unavailable.'};
    }

    const result=await api.post('saveITMaintenanceFrequencyPeriod',{
        form_type:FORM_TYPE,
        formType:FORM_TYPE,
        role:'shared',
        period,
        recordId:[FORM_TYPE,'shared',period].join(':'),
        rowKey:String(rowKey||'').trim(),
        auditTask:findAnnualTaskMeta(rowKey),
        frequency:code,
        freq:code,
        periodKey:String(periodKey||'').trim(),
        status:normalizeStatusValue(status),
        saved_by:savedBy,
        savedBy,
        saved_by_role:String(window.currentUser?.role||'')
    });

    return result;
}

async function cycleFrequencyPeriodStatus(button) {
    if (button?.dataset.annualPeriodEditable !== '1') return;
    const rowKey = String(button.dataset.annualPeriodRowKey || '').trim();
    const freq = String(button.dataset.annualPeriodCode || '').trim().toLowerCase();
    const periodKey = String(button.dataset.annualPeriodKey || '').trim();
    if (!rowKey || !freq || !periodKey) return;
    if (getAnnualEffectiveMode() === 'user' && !isAnnualPeripheralRow(rowKey)) return;

    const period = getSelectedAnnualPeriod();
    const month = getSelectedDate().slice(0, 7);
    if (loadedFrequencyMonth !== month) return;
    const editable = document.querySelectorAll(`[data-annual-frequency-code="${freq}"][data-annual-frequency-editable="1"]`);
    let targets = window.maintenanceCloud.chooseITCheckTargets({
        button, rowKey, periodKey, frequency: freq, ensureDialog: ensureCheckAllDialog,
        task: findAnnualTaskMeta(rowKey),
        calendarItems: getFrequencyPeriodItems(freq),
        editableRows: Array.from(editable, cell => cell.dataset.annualFrequencyRowKey),
        groupFor(key) {
            const { component, specific } = findAnnualTaskMeta(key);
            return getBulkStatusGroup(component, specific);
        },
        statusFor: (key, occurrence) => getFrequencyPeriodStatus(key, freq, occurrence)
    });
    if (!Array.isArray(targets)) targets = await targets;
    if (!targets.length || loadedFrequencyMonth !== month || month !== getSelectedDate().slice(0, 7)) return;

    const saving = targets.map(target => applyFrequencyPeriodChange(target.rowKey, freq, target.periodKey, period));
    renderFrequencyPeriodDialog(rowKey, freq, true);
    updateFrequencyProgressButtons();
    await Promise.all(saving);
    if (period !== getSelectedAnnualPeriod()) return;
    const dialog = document.getElementById('annual-frequency-period-dialog');
    if (dialog?.open && dialog.dataset.frequencyCode === freq && targets.some(target => target.rowKey === dialog.dataset.frequencyRow)) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, freq, dialog.dataset.frequencyEditable === '1');
    }
    updateFrequencyProgressButtons();
}

async function applyFrequencyPeriodChange(rowKey, freq, periodKey, period) {
    const store = getFrequencyPeriodStore();
    const bucket = (store[rowKey] ||= {})[freq] ||= {};
    const previousEntry = bucket[periodKey];
    const previous = getFrequencyPeriodStatus(rowKey, freq, periodKey);
    const next = previous === '' ? 'checked' : previous === 'checked' ? 'x' : '';
    bucket[periodKey] = next;
    setFrequencyPeriodStore(store);
    const result = await saveFrequencyPeriodToBackend(rowKey, freq, periodKey, next);
    if (period !== getSelectedAnnualPeriod()) return;
    if (!result?.success) {
        const currentStore = getFrequencyPeriodStore();
        const currentBucket = (currentStore[rowKey] ||= {})[freq] ||= {};
        const stillPending = api.pendingMaintenanceOccurrences(FORM_TYPE, period).some(change =>
            change.rowKey === rowKey && change.frequency === freq && change.periodKey === periodKey);
        if (!stillPending && normalizeStatusValue(currentBucket[periodKey]) === next) {
            if (previousEntry !== undefined) currentBucket[periodKey] = previousEntry;
            else delete currentBucket[periodKey];
            setFrequencyPeriodStore(currentStore);
        }
        const node = document.getElementById("annual-monitoring-record-status");
        if (node) node.textContent = result?.error || result?.message || 'Maintenance change was rejected.';
    } else {
        const savedPeriods = result.data?.__frequencyPeriods;
        if (savedPeriods) {
            setFrequencyPeriodStore(savedPeriods);
            window.maintenanceCloud.getITPlanOccurrences([result], getSelectedDate().slice(0, 7), annualFrequencyHistory);
        }
        currentRecordFound = true;
        currentLastUpdated = result.lastUpdated || currentLastUpdated;
        currentSavedBy = result.savedBy || getCurrentSaverName() || currentSavedBy;
        const node = document.getElementById("annual-monitoring-record-status");
        if (node) node.textContent = formatRecordStatusLine(currentLastUpdated, currentSavedBy);
    }
}

function renderFrequencyCells(mode, task, rowKey, state, isPeripheralDevice = false, bulkGroup = null) {
    const requestedMode = mode === 'user' ? 'user' : 'admin';
    const effectiveMode =
        requestedMode === 'user'
            ? 'user'
            : getAnnualEffectiveMode();
    const isAdmin = effectiveMode === 'admin';
    const isUserMode = effectiveMode === 'user';
    const isUserPeripheral = isUserMode && isPeripheralDevice;
    const canEditFrequency = isAdmin || isUserPeripheral;
    const getCp = (suffix) => Object.prototype.hasOwnProperty.call(state, `${rowKey}:${suffix}`)
        ? normalizeCpValue(state[`${rowKey}:${suffix}`])
        : '';

    const renderCpColumn = suffix => isAdmin
        ? `<td class="border border-black p-0 text-center align-middle bg-blue-50/40">${renderCpCell(getCp(suffix), true, `${rowKey}:${suffix}`)}</td>`
        : '';
    return `
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'd', canEditFrequency, task?.text || '')}</td>
        ${renderCpColumn('dCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'w', canEditFrequency, task?.text || '')}</td>
        ${renderCpColumn('wCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'm', canEditFrequency, task?.text || '')}</td>
        ${renderCpColumn('mCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'q', canEditFrequency, task?.text || '')}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 's', canEditFrequency, task?.text || '')}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'a', canEditFrequency, task?.text || '')}</td>
        ${renderCpColumn('aCp')}
    `;
}
function renderRows(mode, state) {
    const canEditDetails = mode === "admin";
    let html = "";
    annualPlan.forEach((article, articleIndex) => {
        if (isAnnualStructureDeleted(article)) return;

        let articleRendered = false;
        const articleRowSpan = getArticleRowSpan(article);
        if (!articleRowSpan) return;

        article.components.forEach((component, componentIndex) => {
            if (isAnnualStructureDeleted(component)) return;

            let componentRendered = false;
            const componentRowSpan = getComponentRowSpan(component);
            if (!componentRowSpan) return;

            component.specifics.forEach((specific, specificIndex) => {
                if (isAnnualStructureDeleted(specific)) return;

                let specificRendered = false;
                const specificRowSpan = getSpecificRowSpan(specific);
                if (!specificRowSpan) return;

                specific.tasks.forEach((task, taskIndex) => {
                    if (isAnnualStructureDeleted(task)) return;

                    const rowKey =
                        getAnnualTaskRowKey(
                            task,
                            articleIndex,
                            componentIndex,
                            specificIndex,
                            taskIndex
                        );
                    const userActionRow = mode === 'user' && String(component.name || '').trim().toUpperCase() === 'PERIPHERAL DEVICES';
                    html += `<tr class="transition ${userActionRow ? 'annual-user-action-row' : 'hover:bg-slate-50'}">`;
                    if (!articleRendered) {
                        html += `
                            <td rowspan="${articleRowSpan}"
                                class="border border-black bg-white p-2 text-center font-bold uppercase align-top">
                                <div class="whitespace-pre-line">${article.article}</div>
                            </td>`;
                        articleRendered = true;
                    }
                    if (!componentRendered) {
                        html += `
                            <td rowspan="${componentRowSpan}"
                                class="border border-black bg-white p-2 align-top font-bold"
                                ${userActionRow ? 'data-user-peripheral-heading tabindex="-1"' : ''}>
                                ${renderTextCell(component.name, canEditDetails, 46)}
                            </td>`;
                        componentRendered = true;
                    }
                    if (!specificRendered) {
                        html += `
                            <td rowspan="${specificRowSpan}"
                                class="border border-black bg-white p-1 align-top">
                                ${renderTextCell(specific.name, canEditDetails)}
                            </td>`;
                        specificRendered = true;
                    }
                    html += `<td class="border border-black bg-white p-1 align-top">${renderTextCell(task.text, canEditDetails)}</td>`;
                    const isPeripheralDevice=String(component.name||"").trim().toUpperCase()==="PERIPHERAL DEVICES";
                    const bulkGroup=getBulkStatusGroup(component.name,specific.name);
                    html += renderFrequencyCells(mode, task, rowKey, state, isPeripheralDevice, bulkGroup);
                    html += `</tr>`;
                });
            });
        });
    });
    return html;
}
function renderLegend(showCp) {
    return `
        <div class="mt-5 grid grid-cols-1 ${showCp ? 'md:grid-cols-2' : ''} gap-4 text-[11px] text-slate-700 annual-legend">
            <div class="border border-slate-300 rounded-lg p-3">
                <p class="font-bold mb-2">Inspection / Monitoring Status</p>
                <div class="flex items-center gap-3 mb-1">
                    <span class="font-bold text-base w-5 text-center">✓</span>
                    <span>Inspected / monitored / accomplished</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="font-bold text-base w-5 text-center">X</span>
                    <span>Not inspected / not monitored / not accomplished</span>
                </div>
            </div>
            ${showCp ? `<div class="border border-slate-300 rounded-lg p-3">
                <p class="font-bold mb-2">Concerned Person (CP)</p>
                <div class="flex items-center gap-3 mb-1">
                    <span class="font-bold w-5 text-center">U</span>
                    <span>User</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="font-bold w-5 text-center">I</span>
                    <span>IT Focal</span>
                </div>
            </div>` : ''}
        </div>
    `;
}
function renderSignatories(mode='admin',state={}) {
    const editableAttrs = mode === "user" ? "readonly" :
        'data-itsm-annual-editable="1" oninput="itEquipmentAnnualShared.scheduleAutoSave()"';
    const preparedBy=String(state?.signatoryPreparedBy||defaultPreparedBy()).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const preparedDesignation=String(state?.signatoryPreparedDesignation||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const approvedBy=String(state?.signatoryApprovedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const approvedDesignation=String(state?.signatoryApprovedDesignation||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    return `
        <div class="mt-14 grid grid-cols-1 md:grid-cols-2 gap-16 text-xs px-10 annual-signatories">
            <div class="text-center">
                <p class="mb-8 text-left">Prepared By:</p>
                <input type="text" value="${preparedBy}" data-itsm-annual-key="signatoryPreparedBy" ${editableAttrs} class="annual-signatory-input w-full border-0 border-b border-black bg-transparent pb-1 text-center text-sm font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter prepared by name">
                <input type="text" value="${preparedDesignation}" data-itsm-annual-key="signatoryPreparedDesignation" ${editableAttrs} class="annual-signatory-input annual-signatory-designation w-full border-0 bg-transparent pt-1 text-center text-[11px] italic outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter designation">
            </div>
            <div class="text-center">
                <p class="mb-8 text-left">Approved By:</p>
                <input type="text" value="${approvedBy}" data-itsm-annual-key="signatoryApprovedBy" ${editableAttrs} class="annual-signatory-input w-full border-0 border-b border-black bg-transparent pb-1 text-center text-sm font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter approved by name">
                <input type="text" value="${approvedDesignation}" data-itsm-annual-key="signatoryApprovedDesignation" ${editableAttrs} class="annual-signatory-input annual-signatory-designation w-full border-0 bg-transparent pt-1 text-center text-[11px] italic outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter designation">
            </div>
        </div>
    `;
}
function renderActions(mode) {
    if (mode === "admin") {
        return `
            <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                <button onclick="itEquipmentAnnualShared.printForm('admin')"
                        class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
                <button onclick="itEquipmentAnnualAdmin.save()"
                        class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">
                    Save Annual Form
                </button>
            </div>
        `;
    }
    return `
        <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
            <button onclick="itEquipmentAnnualShared.printForm('user')"
                    class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                <i class="fa-solid fa-print text-lg"></i> Print Form
            </button>
        </div>
    `;
}
function fitScreenForm() {
    const host = document.querySelector('[data-annual-fit-host]');
    const sheet = document.querySelector('[data-annual-fit-sheet]');
    const table = sheet?.querySelector('.annual-maintenance-table');
    if (!host || !sheet || !table) return;
    sheet.style.zoom = '1';
    sheet.style.width = '100%';
    const availableWidth = Math.max(320, host.clientWidth - 2);
    const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);
    let scale = Math.min(1, availableWidth / naturalWidth);
    if (window.innerWidth >= 900) {
        scale = Math.max(scale, 0.72);
    } else {
        scale = 1;
    }
    sheet.style.zoom = String(scale);
    sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';
}
function bindScreenFit() {
    if (window.__itAnnualFitHandler) {
        window.removeEventListener('resize', window.__itAnnualFitHandler);
    }
    window.__itAnnualFitHandler = () => {
        window.requestAnimationFrame(() => fitScreenForm());
    };
    window.addEventListener('resize', window.__itAnnualFitHandler);
}
function render(mode = "admin", options = {}) {
    currentMode = mode === "user" ? "user" : "admin";
    const state = loadState();
    const readOnly = currentMode === "user";
    const canEditDetails = currentMode === "admin";
    const isAdmin = currentMode === "admin";
    if (!options.skipInitialize) {
        initialize(currentMode);
    }
    window.setTimeout(() => updateFrequencyProgressButtons(), 0);
    return `
        <div class="annual-maintenance-shell space-y-5">
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div class="min-w-0">
                        <div class="mb-1 flex flex-wrap items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                                <i class="fa-solid fa-calendar-check"></i>
                                Annual IT Monitoring
                            </span>
                            <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                ${isAdmin ? 'Admin / IT Focal' : 'User Monitoring'}
                            </span>
                        </div>
                        <h3 class="text-lg font-bold text-slate-900">IT Equipment Maintenance Monitoring — Annual</h3>
                        <p class="mt-1 text-xs leading-5 text-slate-500">
                            ${isAdmin
                                ? 'Maintain the annual IT maintenance matrix, including component/task details, monitoring status and CP assignments.'
                                : 'Record maintenance checks for peripheral devices and review the other maintenance tasks.'}
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${
                            isAdmin &&
                            window.maintenanceStructureManager
                                ? window.maintenanceStructureManager.renderButtons('annual_it')
                                : ''
                        }
                        <button type="button"
                                onclick="itEquipmentAnnualShared.printForm('${mode}')"
                                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
                            <i class="fa-solid fa-print"></i>
                            Print A4
                        </button>
                    </div>
                </div>
            </section>
            ${renderDateRecordBar()}
            ${!isAdmin ? `
            <section class="annual-user-action-banner no-print">
                <div class="annual-user-action-icon"><i class="fa-solid fa-computer-mouse"></i></div>
                <div>
                    <p class="annual-user-action-eyebrow">YOUR ACTION AREA</p>
                    <h4>Peripheral Devices</h4>
                    <p>Review maintenance checks in the highlighted rows.</p>
                </div>
                <button type="button" class="user-peripheral-jump" onclick="views.jumpToPeripheralDevices()">
                    <i class="fa-solid fa-arrow-down" aria-hidden="true"></i> Jump to peripherals
                </button>
            </section>` : ''}
            <section class="grid grid-cols-1 gap-3 ${isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} no-print">
                <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div class="flex items-start gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                            <i class="fa-solid fa-check-double"></i>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Status Cycle</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                Click a status cell to cycle
                                <strong class="text-slate-700">blank → ✓ → X → blank</strong>.
                                In D, Check All fills blank working days for this task in the displayed month through today. Other frequencies can check a section for one period.
                            </p>
                        </div>
                    </div>
                </div>
                ${isAdmin ? `<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div class="flex items-start gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            <i class="fa-solid fa-users-gear"></i>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Concerned Person (CP)</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                <strong class="text-blue-700">U</strong> = User &nbsp;·&nbsp;
                                <strong class="text-blue-700">I</strong> = IT Focal.
                            </p>
                        </div>
                    </div>
                </div>` : ''}
                <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div class="flex items-start gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                            <i class="fa-solid fa-table-list"></i>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Annual Maintenance Matrix</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                The annual record keeps the D/W/M/Q/S/A maintenance-frequency matrix for the year.
                            </p>
                        </div>
                    </div>
                </div>
            </section>
            <style>
                .annual-check-all-dialog{
                    width:min(520px,calc(100vw - 32px));
                    max-width:520px;
                    border:0;
                    border-radius:18px;
                    padding:0;
                    overflow:hidden;
                    box-shadow:0 24px 70px rgba(15,23,42,.28)
                }
                .annual-check-all-dialog::backdrop{
                    background:rgba(15,23,42,.55);
                    backdrop-filter:blur(2px)
                }
                .annual-check-all-panel{
                    display:flex;
                    gap:16px;
                    margin:0;
                    padding:22px;
                    background:#fff
                }
                .annual-check-all-icon{
                    width:44px;
                    height:44px;
                    flex:0 0 44px;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    border-radius:12px;
                    background:#ecfdf5;
                    color:#047857;
                    font-size:18px
                }
                .annual-check-all-content{min-width:0;flex:1}
                .annual-check-all-content h3{
                    margin:0;
                    font-size:16px;
                    font-weight:800;
                    color:#0f172a
                }
                .annual-check-all-content p{
                    margin:7px 0 0;
                    font-size:12px;
                    line-height:1.55;
                    color:#64748b
                }
                .annual-check-all-actions{
                    display:flex;
                    justify-content:flex-end;
                    gap:8px;
                    margin-top:18px
                }
                .annual-check-all-actions button{
                    min-height:38px;
                    border-radius:9px;
                    padding:0 14px;
                    font-size:11px;
                    font-weight:800;
                    cursor:pointer;
                    transition:background .15s ease,border-color .15s ease
                }
                .annual-check-all-no{
                    border:1px solid #cbd5e1;
                    background:#fff;
                    color:#475569
                }
                .annual-check-all-no:hover{background:#f8fafc}
                .annual-check-all-yes{
                    border:1px solid #047857;
                    background:#047857;
                    color:#fff
                }
                .annual-check-all-yes:hover{background:#065f46}
                @media(max-width:560px){
                    .annual-check-all-panel{padding:18px}
                    .annual-check-all-actions{flex-direction:column-reverse}
                    .annual-check-all-actions button{width:100%}
                }

                .annual-user-action-banner{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;border:1px solid #86efac;border-left:5px solid #16a34a;border-radius:14px;background:linear-gradient(90deg,#f0fdf4 0%,#ecfdf5 55%,#f8fafc 100%);padding:14px 16px;box-shadow:0 4px 14px rgba(22,163,74,.08)}
                .annual-user-action-icon{display:flex;width:42px;height:42px;align-items:center;justify-content:center;border-radius:12px;background:#dcfce7;color:#15803d;font-size:17px}
                .annual-user-action-eyebrow{margin:0;color:#15803d;font-size:9px;font-weight:900;letter-spacing:.09em;text-transform:uppercase}
                .annual-user-action-banner h4{margin:2px 0 0;color:#14532d;font-size:14px;font-weight:900}
                .annual-user-action-banner p:last-child{margin:3px 0 0;color:#4b5563;font-size:11px;line-height:1.45}
                .annual-user-action-row>td{background:#dcfce7 !important;border-top-color:#86efac !important;border-bottom-color:#86efac !important}
                .annual-user-action-row:hover>td{background:#bbf7d0 !important}
                .annual-user-action-row>td:first-child{box-shadow:inset 4px 0 0 #22c55e}
                .annual-user-action-row textarea[readonly]{color:#14532d !important;font-weight:700}
                .annual-user-action-row .annual-progress-button{box-shadow:0 0 0 1px rgba(34,197,94,.16)}
                .annual-user-action-row .annual-cp-user-toggle{background:#ecfdf5}
                @media(max-width:640px){.annual-user-action-banner{grid-template-columns:auto 1fr}}

                .annual-progress-button{width:100%;min-height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border:1px solid #cbd5e1;border-radius:7px;padding:3px 2px;background:#f8fafc;cursor:pointer;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease}
                .annual-progress-button.annual-progress-view-only{cursor:pointer;background:#f8fafc!important;border-color:#cbd5e1!important;color:#64748b!important;box-shadow:none!important;opacity:.9}
                .annual-progress-button.annual-progress-view-only:hover{background:#eef2f7!important;border-color:#94a3b8!important;box-shadow:inset 0 0 0 1px #cbd5e1!important}
                .annual-progress-button:hover{box-shadow:inset 0 0 0 1px #93c5fd}
                .annual-progress-code{font-size:8px;font-weight:900;line-height:1;text-transform:uppercase}
                .annual-progress-count{font-size:10px;font-weight:900;line-height:1.15}
                .annual-progress-percent{font-size:7px;font-weight:800;line-height:1.1;text-transform:uppercase}
                .annual-progress-neutral{background:#f8fafc;color:#64748b;border-color:#cbd5e1}
                .annual-progress-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
                .annual-progress-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}
                .annual-progress-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}
                .annual-frequency-period-dialog{width:min(1180px,calc(100vw - 28px));max-width:1180px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.32)}
                .annual-frequency-period-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
                .annual-frequency-period-panel{background:#fff;max-height:min(88vh,900px);overflow:auto}
                .annual-frequency-period-header{position:sticky;top:0;z-index:3;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid #dbeafe;background:#eff6ff}
                .annual-frequency-period-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}
                .annual-frequency-period-header h3{margin:4px 0 0;color:#0f172a;font-size:16px;font-weight:900}
                .annual-frequency-period-header p:last-child{margin:4px 0 0;color:#64748b;font-size:11px;line-height:1.4}
                .annual-frequency-period-close{width:34px;height:34px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#64748b;font-size:22px;line-height:1;cursor:pointer}
                .annual-frequency-period-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 20px 0}
                .annual-frequency-period-summary>div{border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 12px}
                .annual-frequency-period-summary span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase;letter-spacing:.05em}
                .annual-frequency-period-summary strong{display:block;margin-top:3px;color:#0f172a;font-size:17px;font-weight:900}
                .annual-frequency-period-grid{display:grid;grid-template-columns:repeat(7,minmax(92px,1fr));gap:8px;padding:14px 20px 18px}
                .annual-frequency-period-item{min-height:112px;border:1px solid #e2e8f0;border-radius:11px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;background:#fff;cursor:default}
                .annual-frequency-period-item[data-annual-period-editable="1"]{cursor:pointer}
                .annual-frequency-period-item[data-annual-period-editable="1"]:hover{box-shadow:0 0 0 2px rgba(59,130,246,.18)}
                .annual-frequency-period-label{font-size:11px;font-weight:900}
                .annual-frequency-period-sub{margin-top:1px;font-size:8px;opacity:.7}
                .annual-frequency-period-symbol{margin-top:12px;font-size:23px;font-weight:900;line-height:1}
                .annual-frequency-period-status{margin-top:auto;font-size:7px;font-weight:900;text-transform:uppercase;text-align:center}
                .annual-frequency-period-item.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}
                .annual-frequency-period-item.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}
                .annual-frequency-period-item.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}
                .annual-frequency-period-item.is-locked,.annual-frequency-period-item.is-upcoming{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}
                .annual-frequency-period-legend{display:flex;flex-wrap:wrap;gap:14px;padding:0 20px 18px;color:#64748b;font-size:9px;font-weight:700}
                .annual-frequency-period-note{display:block;width:100%;margin-top:4px;color:#64748b;font-size:10px;line-height:1.4}
                @media(max-width:900px){.annual-frequency-period-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.annual-frequency-period-grid{grid-template-columns:repeat(4,minmax(84px,1fr))}}
                @media(max-width:560px){.annual-frequency-period-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.annual-frequency-period-summary{grid-template-columns:1fr 1fr}}

                .annual-status-cell {
                    width: 100%;
                    min-height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    user-select: none;
                    cursor: default;
                    transition: background-color .15s ease, box-shadow .15s ease;
                }
                .annual-status-cell.annual-status-editable {
                    cursor: pointer;
                }
                .annual-status-cell.annual-status-editable:hover {
                    background: #eff6ff;
                    box-shadow: inset 0 0 0 1px #bfdbfe;
                }
                .annual-status-cell.is-checked {
                    background: #ecfdf5 !important;
                }
                .annual-status-cell.is-x {
                    background: #fef2f2 !important;
                }
                .annual-status-value {
                    display: none !important;
                }
                .annual-status-symbol {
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
                .annual-status-symbol.is-x {
                    font-size: 16px;
                    color: #b91c1c;
                }
                .annual-cp-select {
                    width: 100%;
                    min-height: 34px;
                    border: none;
                    outline: none;
                    background: transparent;
                    text-align: center;
                    text-align-last: center;
                    font-size: 11px;
                    font-weight: 800;
                    color: #1d4ed8;
                    cursor: pointer;
                    appearance: none;
                    -webkit-appearance: none;
                    padding: 0 2px;
                }
                .annual-cp-select:hover {
                    background: #dbeafe;
                }
                .annual-cp-select:focus {
                    background: #dbeafe;
                    box-shadow: inset 0 0 0 2px #93c5fd;
                }
                .annual-cp-readonly {
                    width: 100%;
                    min-height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 11px;
                    font-weight: 800;
                    color: #1d4ed8;
                }
                [data-annual-fit-host] {
                    overflow-x: auto;
                    overflow-y: hidden;
                }
                [data-annual-fit-sheet] {
                    transform-origin: top left;
                }
                .annual-maintenance-table {
                    min-width: 1220px;
                    table-layout: fixed;
                    border-collapse: collapse;
                }
                .annual-maintenance-table th,
                .annual-maintenance-table td {
                    border-color: #cbd5e1 !important;
                }
                .annual-maintenance-table thead th {
                    background: #f8fafc !important;
                    color: #475569;
                    font-weight: 800;
                    letter-spacing: .035em;
                }
                .annual-maintenance-table tbody tr:hover > td {
                    background-color: #f8fafc;
                }
                .annual-maintenance-table textarea {
                    color: #334155;
                }
                .annual-maintenance-table textarea:focus {
                    background: #fef9c3 !important;
                    box-shadow: inset 0 0 0 1px #fde68a;
                }
                .annual-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}
                .annual-signatory-input:hover{background:#f8fafc!important}
                .annual-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                .annual-signatory-designation{font-size:11px;font-style:italic;color:#64748b}
                @media (max-width: 899px) {
                    [data-annual-fit-sheet] {
                        width: max-content !important;
                        zoom: 1 !important;
                    }
                }
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 10mm 8mm 8mm 8mm;
                    }
                    .annual-status-cell,
                    .annual-status-cell.is-checked,
                    .annual-status-cell.is-x {
                        background: transparent !important;
                        box-shadow: none !important;
                    }
                    .annual-status-symbol,
                    .annual-status-symbol.is-x,
                    .annual-cp-select,
                    .annual-cp-readonly {
                        color: #000 !important;
                    }
                    .annual-cp-select {
                        appearance: none !important;
                        -webkit-appearance: none !important;
                        background: transparent !important;
                    }
                    .annual-signatories {
                        grid-template-columns: 1fr 1fr !important;
                        gap: 16mm !important;
                        padding-left: 12mm !important;
                        padding-right: 12mm !important;
                    }
                    .annual-legend {
                        grid-template-columns: 1fr 1fr !important;
                        gap: 6mm !important;
                    }
                }
            </style>
            <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-annual-fit-host>
                <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p class="text-xs font-bold text-slate-800">Annual Monitoring Worksheet</p>
                        <p class="mt-0.5 text-[11px] text-slate-500">
                            The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                        </p>
                    </div>
                    <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        <i class="fa-solid fa-table-columns"></i>
                        Shared annual form
                    </div>
                </div>
                <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-annual-fit-sheet>
                    <div class="annual-print-header px-4 pb-4 pt-6 text-center">
                        <p class="text-xs text-slate-600">Republic of the Philippines</p>
                        <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION SKILLS DEVELOPMENT AUTHORITY</p>
                        <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                        <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                        <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">IT EQUIPMENT MAINTENANCE MONITORING (ANNUAL)</h2>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="annual-maintenance-table w-full border-collapse border border-slate-300 bg-white">
                            <thead>
                                <tr class="text-center font-bold uppercase text-[10px]">
                                    <th rowspan="3" class="border p-2 w-28">Articles</th>
                                    <th colspan="2" rowspan="2" class="border p-2 w-72">Component</th>
                                    <th rowspan="3" class="border p-2 w-[360px]">Task</th>
                                    <th colspan="${isAdmin ? 10 : 6}" class="border p-2">${isAdmin ? 'Frequency / Concerned Person (CP)' : 'Frequency'}</th>
                                </tr>
                                <tr class="text-center font-bold uppercase text-[10px]">
                                    <th colspan="${isAdmin ? 10 : 6}" class="border p-1">Maintenance Cycle</th>
                                </tr>
                                <tr class="text-center font-bold uppercase text-[10px]">
                                    <th class="border p-1 w-40">General</th>
                                    <th class="border p-1 w-40">Specific</th>
                                    <th class="border p-1 w-8">D</th>
                                    ${isAdmin ? '<th class="border p-1 w-10 text-blue-700">CP</th>' : ''}
                                    <th class="border p-1 w-8">W</th>
                                    ${isAdmin ? '<th class="border p-1 w-10 text-blue-700">CP</th>' : ''}
                                    <th class="border p-1 w-8">M</th>
                                    ${isAdmin ? '<th class="border p-1 w-10 text-blue-700">CP</th>' : ''}
                                    <th class="border p-1 w-8">Q</th>
                                    <th class="border p-1 w-8">S</th>
                                    <th class="border p-1 w-8">A</th>
                                    ${isAdmin ? '<th class="border p-1 w-10 text-blue-700">CP</th>' : ''}
                                </tr>
                            </thead>
                            <tbody>
                                ${renderRows(mode, state)}
                            </tbody>
                        </table>
                    </div>
                    ${renderLegend(isAdmin)}
                    ${renderSignatories(currentMode,state)}
                </div>
            </section>
            <script>
                setTimeout(function () {
                    if (window.itEquipmentAnnualShared) {
                        if (typeof window.itEquipmentAnnualShared.bindScreenFit === 'function') {
                            window.itEquipmentAnnualShared.bindScreenFit();
                        }
                        if (typeof window.itEquipmentAnnualShared.fitScreenForm === 'function') {
                            window.itEquipmentAnnualShared.fitScreenForm();
                        }
                    }
                }, 0);
            <\/script>
        </div>
    `;
}
function printForm(mode = "admin") {
    const printArea = document.querySelector(".printable-area");
    if (!printArea) {
        alert("Annual Monitoring form is not available for printing.");
        return;
    }
    const printWindow = window.open("", "_blank", "width=1400,height=900");
    if (!printWindow) {
        alert("Please allow pop-ups so the A4 portrait print preview can open.");
        return;
    }
    const clone = printArea.cloneNode(true);
    window.maintenanceProgress?.restorePrintLayout(clone);
    clone.style.zoom = "1";
    clone.style.width = "100%";
    clone.removeAttribute("data-annual-fit-sheet");
    // Keep the on-screen legend for encoding, but remove it from the print copy.
    clone.querySelector(".annual-legend")?.remove();
    // Convert textareas to plain text so browser form controls do not stretch rows.
    const sourceTextareas = printArea.querySelectorAll("textarea");
    const clonedTextareas = clone.querySelectorAll("textarea");
    sourceTextareas.forEach((sourceField, index) => {
        const targetField = clonedTextareas[index];
        if (!targetField) return;
        const text = clone.ownerDocument.createElement("div");
        text.className = "annual-print-text";
        text.textContent = String(sourceField.value || sourceField.textContent || "").trim();
        targetField.replaceWith(text);
    });
    // Convert CP selects to plain U / I / blank. Blank must remain visually blank.
    const sourceSelects = printArea.querySelectorAll("select.annual-cp-select");
    const clonedSelects = clone.querySelectorAll("select.annual-cp-select");
    sourceSelects.forEach((sourceSelect, index) => {
        const targetSelect = clonedSelects[index];
        if (!targetSelect) return;
        const cp = normalizeCpValue(sourceSelect.value);
        const text = clone.ownerDocument.createElement("div");
        text.className = "annual-print-cp";
        text.textContent = cp || "";
        targetSelect.replaceWith(text);
    });
    // Convert editable signatory inputs to clean printable text.
    const sourceSignatories=printArea.querySelectorAll('.annual-signatory-input');
    const clonedSignatories=clone.querySelectorAll('.annual-signatory-input');
    sourceSignatories.forEach((sourceField,index)=>{
        const targetField=clonedSignatories[index];
        if(!targetField)return;
        const value=clone.ownerDocument.createElement('div');
        const key=String(sourceField.dataset.itsmAnnualKey||'');
        const isDesignation=key.endsWith('Designation');
        value.className=isDesignation
            ?'annual-print-signatory-designation'
            :'annual-print-signatory-name';
        value.textContent=String(sourceField.value||'').trim();
        targetField.replaceWith(value);
    });
    // Synchronize ✓ / X symbols with the current hidden status values.
    const sourceStatusInputs = printArea.querySelectorAll(".annual-status-value");
    const clonedStatusInputs = clone.querySelectorAll(".annual-status-value");
    sourceStatusInputs.forEach((sourceInput, index) => {
        const targetInput = clonedStatusInputs[index];
        if (!targetInput) return;
        const wrapper = targetInput.closest(".annual-status-cell");
        const symbol = wrapper?.querySelector(".annual-status-symbol");
        const status = normalizeStatusValue(sourceInput.value);
        targetInput.value = status;
        if (symbol) {
            symbol.textContent = getStatusSymbol(status);
            symbol.classList.toggle("is-x", status === "x");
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
        .annual-print-sheet {
            width: 100%;
            max-width: 194mm;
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
            font-size: 6.8px !important;
            line-height: 1.04 !important;
        }
        .annual-print-header {
            text-align: center !important;
            margin: 0 0 3mm 0 !important;
            padding: 0 !important;
        }
        .annual-print-header p {
            margin: 0.4px 0 !important;
            font-size: 6.8px !important;
            line-height: 1.08 !important;
        }
        .annual-print-header p:nth-child(2) {
            font-size: 7.8px !important;
            font-weight: 700 !important;
        }
        .annual-print-header h2 {
            margin: 2mm 0 0 !important;
            font-size: 11px !important;
            line-height: 1.12 !important;
        }
        .overflow-x-auto {
            overflow: visible !important;
        }
        table {
            width: 100% !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            border: 1.2px solid #000000 !important;
            font-size: 5.55px !important;
        }
        thead {
            display: table-header-group;
        }
        .annual-print-page-spacer th {
            height: 4mm !important;
            padding: 0 !important;
            border: 0 !important;
            background: #ffffff !important;
        }
        tr {
            break-inside: auto;
            page-break-inside: auto;
        }
        th,
        td {
            border: 0.65px solid #000000 !important;
            padding: 0.55px 0.8px !important;
            vertical-align: middle !important;
            line-height: 1.02 !important;
            min-height: 0 !important;
            height: auto !important;
            background: #ffffff !important;
            color: #000000 !important;
            overflow: hidden !important;
            overflow-wrap: break-word !important;
            word-break: normal !important;
        }
        th {
            text-align: center !important;
            font-size: 5.15px !important;
            font-weight: 700 !important;
            background: #f2f2f2 !important;
        }
        .annual-print-text {
            width: 100%;
            margin: 0;
            padding: 0;
            min-height: 0;
            font-size: 5.55px;
            line-height: 1.02;
            white-space: normal;
            overflow-wrap: break-word;
            color: #000000;
        }
        .annual-status-cell,
        .annual-cp-readonly,
        .annual-print-cp {
            width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            margin: 0 !important;
            padding: 0 !important;
            background: transparent !important;
            color: #000000 !important;
        }
        .annual-status-value {
            display: none !important;
        }
        .annual-status-symbol {
            display: inline-block !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 7px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
            color: #000000 !important;
        }
        .annual-print-cp,
        .annual-cp-readonly {
            font-size: 5.6px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
        }
        /* Landscape column balance. */
        table th:nth-child(1),
        table td:nth-child(1) {
            width: 13mm !important;
        }
        table th:nth-child(2),
        table td:nth-child(2) {
            width: 22mm !important;
        }
        table th:nth-child(3),
        table td:nth-child(3) {
            width: 21mm !important;
        }
        table th:nth-child(4),
        table td:nth-child(4) {
            width: 60mm !important;
        }
        .annual-signatories {
            margin-top: 4mm !important;
            padding: 0 8mm !important;
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 14mm !important;
            font-size: 6.5px !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
        }
        .annual-signatories p {
            margin-top: 1mm !important;
            margin-bottom: 3mm !important;
        }
        .annual-signatories .border-b {
            border-bottom: 0.7px solid #000000 !important;
            padding-bottom: 1mm !important;
            font-size: 7.5px !important;
        }
        .annual-print-signatory-name {
            border-bottom:0.7px solid #000!important;
            padding-bottom:1mm!important;
            font-size:7.5px!important;
            font-weight:700!important;
            text-transform:uppercase!important;
            text-align:center!important;
        }
        .annual-print-signatory-designation {
            margin-top:1mm!important;
            font-size:6.5px!important;
            font-style:italic!important;
            font-weight:400!important;
            text-transform:none!important;
            text-align:center!important;
        }
        .no-print {
            display: none !important;
        }
        @media print {
            body {
                margin: 0 !important;
                padding: 0 !important;
            }
            .annual-print-sheet {
                width: 100% !important;
            }
        }
    `;
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'annual-print-sheet', `For the Year ${getSelectedAnnualPeriod().slice(0, 4)}`);
}
function scheduleAutoSave(snapshot = null) {
    const period = getSelectedAnnualPeriod();
    let queuedState = snapshot;

    try {
        if (getAnnualEffectiveMode() === 'user') {
            const base = normalizeLoadedState(loadState());
            const editable = collectAnnualUserEditableState();
            const localState = normalizeLoadedState({
                ...base,
                ...editable,
                __frequencyPeriods: mergeAnnualUserFrequencyPeriods(
                    base?.__frequencyPeriods || {},
                    getFrequencyPeriodStore()
                )
            });

            saveState(localState);
            setCachedRecord(period, localState, currentLastUpdated, currentSavedBy);
            queuedState ||= localState;
        } else {
            const localState = normalizeLoadedState(collectStateFromDom());
            saveState(localState);
            setCachedRecord(period, localState, currentLastUpdated, currentSavedBy);
            queuedState ||= localState;
        }
    } catch (error) {
        console.warn('IT Annual Monitoring local autosave cache update failed:', error);
    }

    if (!queuedState) return {success:false,scheduled:false,error:'Annual maintenance changes could not be captured.'};
    const draft = JSON.parse(JSON.stringify(queuedState));
    api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {
        try {
            const result = await save({ silent: true, source: 'autosave', snapshot:draft, period });
            if (!result?.success) {
                console.error(
                    'IT Annual Monitoring autosave database save failed:',
                    result?.error || result?.message || result
                );
            }
        } catch (error) {
            console.error('IT Annual Monitoring autosave threw an error:', error);
        }
    }, 700);

    return {
        success: true,
        scheduled: true,
        mode: 'annual-full-save',
        period
    };
}
async function save(options = {}) {
    const period = options.period || getSelectedAnnualPeriod();
    const state = await prepareAnnualSaveState(period, options.snapshot);
    const savedBy = getCurrentSaverName() || currentSavedBy || 'System User';
    const saveStartedAt = new Date().toISOString();
    state.__record_meta = {
        ...(state.__record_meta && typeof state.__record_meta === 'object' ? state.__record_meta : {}),
        savedBy,
        savedAt: saveStartedAt
    };
    if (period === getSelectedAnnualPeriod()) saveState(state);
    setCachedRecord(period, state, currentLastUpdated || saveStartedAt, savedBy);
    const cloud = (
        typeof maintenanceCloud !== 'undefined'
            ? maintenanceCloud
            : (typeof window !== 'undefined' ? window.maintenanceCloud : null)
    );
    const result = cloud && typeof cloud.save === 'function'
        ? await cloud.save(
            FORM_TYPE,
            state,
            {
                role: 'shared',
                period,
                recordId: [FORM_TYPE, 'shared', period].join(':'),
                formName: 'IT Annual Monitoring',
                savedBy,
                maintenanceEditSource: 'editor'
            }
        )
        : { success: false, synced: false, error: 'Maintenance database bridge is unavailable.' };
    if (result?.success) {
        if (period !== getSelectedAnnualPeriod() || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
            setCachedRecord(period, state, result.lastUpdated, savedBy);
            return result;
        }
        currentRecordFound = true;
        currentLastUpdated = result.lastUpdated || result.updated_at || result.updatedAt || saveStartedAt;
        currentSavedBy = getSavedByFromRecord(result, state) || savedBy;
        state.__record_meta = {
            ...(state.__record_meta || {}),
            savedBy: currentSavedBy,
            savedAt: currentLastUpdated
        };
        saveState(state);
        setCachedRecord(period, state, currentLastUpdated, currentSavedBy);
        const status = document.getElementById('annual-monitoring-record-status');
        if (status) {
            status.textContent = formatRecordStatusLine(currentLastUpdated, currentSavedBy);
            status.classList.remove('text-slate-500', 'text-red-600');
            status.classList.add('text-slate-700');
        }
    }
    if (!options?.silent) {
        cloud?.notifySave?.(result, 'IT Annual Monitoring');
    }
    return result;
}
async function applyGpmpStatusUpdate(update={}){
    const rowKey=String(update.rowKey||'').trim();
    const freq=String(update.freq||'').trim().toLowerCase();
    const statusValue=normalizeStatusValue(update.status);
    const requestedDate=String(update.date||'').trim();
    const period=normalizeAnnualPeriod(
        /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ? requestedDate
            : getSelectedDate()
    );
    if(!rowKey||!['d','w','m','q','s','a'].includes(freq))return{success:false,synced:false,error:'Invalid Annual IT GPMP target.'};

const cloud=typeof maintenanceCloud!=='undefined'?maintenanceCloud:(typeof window!=='undefined'?window.maintenanceCloud:null);
if(!cloud)return{success:false,synced:false,error:'Maintenance database bridge is unavailable.'};
let existing=null;
try{
const current=await fetchAnnualRecordFromDatabase(period);
if(current?.success&&current?.found&&current?.data&&typeof current.data==='object'){
existing=current.data.data&&typeof current.data.data==='object'&&!Array.isArray(current.data.data)?current.data.data:current.data;
}
}catch(error){console.warn('Annual IT GPMP source refresh failed before update:',error);}
const buildDefaultState=()=>{
const state={};

        annualPlan.forEach((article,articleIndex)=>{
            if(isAnnualStructureDeleted(article))return;

            (article.components||[]).forEach((component,componentIndex)=>{
                if(isAnnualStructureDeleted(component))return;

                (component.specifics||[]).forEach((specific,specificIndex)=>{
                    if(isAnnualStructureDeleted(specific))return;

                    (specific.tasks||[]).forEach((task,taskIndex)=>{
                        if(isAnnualStructureDeleted(task))return;

                        const key=getAnnualTaskRowKey(
                            task,
                            articleIndex,
                            componentIndex,
                            specificIndex,
                            taskIndex
                        );

                        ['d','w','m','q','s','a'].forEach(code=>{
                            state[`${key}:${code}`]='';
                        });
                    });
                });
            });
        });

        return state;
    };
    const next={...buildDefaultState(),...(existing&&typeof existing==='object'?normalizeLoadedState(existing):{})};
    const targetKey=`${rowKey}:${freq}`;
    if(!Object.prototype.hasOwnProperty.call(next,targetKey))return{success:false,synced:false,error:'Annual IT GPMP target no longer matches the maintenance structure.'};
    next[targetKey]=statusValue;
    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
    const savedAt=new Date().toISOString();
    next.savedBy=savedBy;
    next.__record_meta={...(next.__record_meta&&typeof next.__record_meta==='object'?next.__record_meta:{}),savedBy,savedAt};
    let result;
    if(existing&&typeof cloud.patch==='function'){
        result=await cloud.patch(FORM_TYPE,[{op:'set',path:[targetKey],value:statusValue}],{role:'shared',period,recordId:[FORM_TYPE,'shared',period].join(':'),formName:'IT Annual Monitoring'});
    }else if(typeof cloud.save==='function'){
        result=await cloud.save(FORM_TYPE,next,{role:'shared',period,recordId:[FORM_TYPE,'shared',period].join(':'),formName:'IT Annual Monitoring',savedBy});
    }else{
        return{success:false,synced:false,error:'Annual IT database save/patch bridge is unavailable.'};
    }
    if(result?.success){
        let authoritative=next;
        if(result.data&&typeof result.data==='object'&&!Array.isArray(result.data)){
            const candidate=result.data.data&&typeof result.data.data==='object'&&!Array.isArray(result.data.data)?result.data.data:result.data;
            authoritative={...next,...normalizeLoadedState(candidate)};
        }
        if(period===getSelectedAnnualPeriod()){
            currentRecordFound=true;
            currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||savedAt;
            currentSavedBy=getSavedByFromRecord(result,authoritative)||savedBy;
            saveState(authoritative);
            setCachedRecord(period,authoritative,currentLastUpdated,currentSavedBy);
        }
    }
    return result;
}
function getGpmpArticleDefinition(){
    const state=loadState();
    return{
        key:'annual_it',
        title:'IT Equipment Maintenance Monitoring (Annual)',
        formType:FORM_TYPE,
        period:getSelectedAnnualPeriod(),
        articles:annualPlan
            .filter(article=>!isAnnualStructureDeleted(article))
            .map((article,articleIndex)=>({
            article:String(article.article||'IT / EQUIPMENT').trim(),
            rows:(article.components||[])
                .filter(component=>!isAnnualStructureDeleted(component))
                .flatMap((component,componentIndex)=>
                (component.specifics||[])
                    .filter(specific=>!isAnnualStructureDeleted(specific))
                    .flatMap((specific,specificIndex)=>
                    (specific.tasks||[])
                        .filter(task=>!isAnnualStructureDeleted(task))
                        .map((task,taskIndex)=>{
                        const rowKey=getAnnualTaskRowKey(
                            task,
                            annualPlan.indexOf(article),
                            (article.components||[]).indexOf(component),
                            (component.specifics||[]).indexOf(specific),
                            (specific.tasks||[]).indexOf(task)
                        );
                        return{
                            rowKey,
                            component:String(component.name||'').trim(),
                            specific:String(specific.name||'').trim(),
                            task:String(task.text||'').trim(),
                            checks:{
                                d:normalizeStatusValue(state[`${rowKey}:d`]),
                                w:normalizeStatusValue(state[`${rowKey}:w`]),
                                m:normalizeStatusValue(state[`${rowKey}:m`]),
                                q:normalizeStatusValue(state[`${rowKey}:q`]),
                                s:normalizeStatusValue(state[`${rowKey}:s`]),
                                a:normalizeStatusValue(state[`${rowKey}:a`])
                            }
                        };
                    })
                )
            )
        }))
    };
}
function getDefaultGpmpArticleDefinition(){
    return{
        key:'annual_it',
        title:'IT Equipment Maintenance Monitoring (Annual)',
        formType:FORM_TYPE,
        period:getSelectedAnnualPeriod(),
        articles:annualPlan
            .filter(article=>!isAnnualStructureDeleted(article))
            .map(article=>({
            article:String(article.article||'IT / EQUIPMENT').trim(),
            rows:(article.components||[])
                .filter(component=>!isAnnualStructureDeleted(component))
                .flatMap(component=>
                (component.specifics||[])
                    .filter(specific=>!isAnnualStructureDeleted(specific))
                    .flatMap(specific=>
                    (specific.tasks||[])
                        .filter(task=>!isAnnualStructureDeleted(task))
                        .map(task=>({
                        component:String(component.name||'').trim(),
                        specific:String(specific.name||'').trim(),
                        task:String(task.text||'').trim(),
                        checks:{d:'',w:'',m:'',q:'',s:'',a:''}
                    }))
                )
            )
        }))
    };
}
async function refreshCurrentDateFromDatabase(){
    return loadDate(getSelectedDate(), getAnnualEffectiveMode(), { force:true, rerender:true, adoptMode:true, adoptViewingDate:false });
}

if(typeof window!=='undefined'&&!window.__itsmAnnualDatabaseRefreshBound){
    window.__itsmAnnualDatabaseRefreshBound=true;

    let annualRemoteRefreshTimer = 0;
    let annualRemoteRefreshRunning = false;
    let annualRemoteRefreshQueued = false;

    const eventMatchesAnnual = event => {
        const detail = event?.detail || {};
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

        if (formType && formType !== FORM_TYPE) {
            return false;
        }

        const period = String(
            record?.period ||
            detail?.period ||
            ''
        ).trim();

        if (
            period &&
            normalizeAnnualPeriod(period) !== getSelectedAnnualPeriod()
        ) {
            return false;
        }

        return true;
    };

    const runAuthoritativeAnnualRefresh = async () => {
        if (!document.querySelector('[data-annual-fit-sheet]')) return;
        if (window.itPortal && (window.itPortal.getCurrentPage() !== 'maintenance' ||
            window.itPortal.getCurrentMaintenanceView() !== 'annual')) return;
        if (annualRemoteRefreshRunning) {
            annualRemoteRefreshQueued = true;
            return;
        }

        annualRemoteRefreshRunning = true;

        try {
            await refreshCurrentDateFromDatabase();
        } catch (error) {
            console.error(
                'Annual Admin/User authoritative synchronization failed:',
                error
            );
        } finally {
            annualRemoteRefreshRunning = false;

            if (annualRemoteRefreshQueued) {
                annualRemoteRefreshQueued = false;
                window.setTimeout(
                    runAuthoritativeAnnualRefresh,
                    120
                );
            }
        }
    };

    const scheduleAuthoritativeAnnualRefresh = event => {
        if (event.detail?.source === 'it-occurrence-confirmed') return;
        if (!eventMatchesAnnual(event)) {
            return;
        }

        if (annualRemoteRefreshTimer) {
            window.clearTimeout(
                annualRemoteRefreshTimer
            );
        }

        annualRemoteRefreshTimer =
            window.setTimeout(() => {
                annualRemoteRefreshTimer = 0;
                runAuthoritativeAnnualRefresh();
            }, 180);
    };

    /*
     * Cross-tab maintenanceCloud messages and generic realtime refresh
     * notifications converge through ONE database-first reload path.
     */
    window.addEventListener(
        'maintenancecloud:remote-record',
        scheduleAuthoritativeAnnualRefresh
    );

    window.addEventListener(
        'itsm:maintenance-refresh',
        scheduleAuthoritativeAnnualRefresh
    );

    /*
     * Returning to an Annual tab should also reconcile with the latest
     * append-only event, covering suspended/background browser tabs.
     */
    window.addEventListener('focus', () => {
        runAuthoritativeAnnualRefresh();
    });

    document.addEventListener(
        'visibilitychange',
        () => {
            if (!document.hidden) {
                runAuthoritativeAnnualRefresh();
            }
        }
    );
}

window.maintenanceCloud?.registerStructureConsumer?.(
    'annual_it',
    () => annualPlan,
    reason => {
        if (reason === 'saved') return;
        window.setTimeout(() => {
            if (window.currentUser?.role === 'IT Personnel' &&
                (window.itPortal?.getCurrentPage() !== 'maintenance' ||
                    window.itPortal?.getCurrentMaintenanceView() !== 'annual')) return;
            loadDate(getSelectedDate(), currentMode, {
                force: true, rerender: true
            }).catch(error => console.warn(
                '[IT Annual] Structure refresh deferred:', error
            ));
        }, 1100);
    }
);

registerAnnualStructureManager();

return {
    version:SYNC_VERSION,
    registerStructureManager:registerAnnualStructureManager,
    scheduleAutoSave,
    render,
    save,
    printForm,
    cycleStatus,
    cycleCp,
    syncStatus,
    fitScreenForm,
    bindScreenFit,
    initialize,
    loadDate,
    selectViewingDate,
    refreshCurrentDateFromDatabase,
    getSelectedDate,
    getSelectedAnnualPeriod,
    getAnnualEffectiveMode,
    normalizeAnnualPeriod,
    mergeAnnualDatabaseState,
    fetchAnnualRecordFromDatabase,
    renderDateRecordBar,
    openFrequencyPeriodDrilldown,
    closeFrequencyPeriodDrilldown,
    cycleFrequencyPeriodStatus,
    updateFrequencyProgressButtons,
    applyGpmpStatusUpdate,
    getGpmpArticleDefinition,
    getFrequencyPeriodItems,
    getDefaultGpmpArticleDefinition
};

})();
