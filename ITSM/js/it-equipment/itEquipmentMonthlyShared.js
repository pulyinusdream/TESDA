window.itEquipmentMonthlyShared = (() => {
const STORAGE_KEY = 'itsm_form_it_equipment_monthly';
const DATE_KEY = 'itsm_form_it_equipment_monthly:selected_date';
const RECORDS_KEY = 'itsm_form_it_equipment_monthly:records';
const FORM_TYPE = 'it_monthly_checklist';
let currentDate = '';
let monthlyFrequencyHistory = {};
let loadedFrequencyPeriod = '';
let frequencyLoadFailed = false;
let currentLastUpdated = '';
let currentSavedBy = '';
let currentRecordFound = false;
let currentMode = 'admin';
let loadSequence = 0;
let currentState = {};
const defaultPreparedBy = () => window.currentUser?.role === 'IT Personnel' ? '' : 'LAURENCE R. ARIMADO';
const defaultPreparedDesignation = () => window.currentUser?.role === 'IT Personnel' ? '' : 'IT Focal';
const recordMemoryCache = new Map();
let bulkStatusChangeInProgress = false;
const MODULE_VERSION = 'it-monthly-structure-manager-pass199';
const monthlyPlan=window.itEquipmentMonthlyPlan=[
{article:"IT / EQUIPMENT",components:[
{name:"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS",specifics:[
{name:"System Boot",tasks:[{stateKey:"monthly:desktop:system_boot",text:"Boot system from a cold start. Monitor for errors and speed of entire boot process."}]},
{name:"System Log-in",tasks:[{stateKey:"monthly:desktop:system_login",text:"Monitor for Errors. Monitor login script."}]},
{name:"Computer Hardware Settings",tasks:[
{stateKey:"monthly:0:0:0:0",text:"Verify Device Manager settings"},
{stateKey:"monthly:desktop:bios",text:"Check if BIOS up-to-date"},
{stateKey:"monthly:desktop:hard_disk",text:"Check Health of Hard Disk (Check Disk, Scandisk and Defrag)"},
{stateKey:"monthly:0:0:0:1",text:"Check DVD or CD/RW-drive firmware up-to-date"},
{stateKey:"monthly:desktop:memory",text:"Check Memory if it is O.K"},
{stateKey:"monthly:0:0:0:2",text:"For Laptop: battery run-time is normal"}
]},
{name:"Viruses, and malware",tasks:[
{stateKey:"monthly:desktop:antivirus",text:"Anti-virus installed"},
{stateKey:"monthly:desktop:virus_scan",text:"Virus scan done (Clients, Local Area Connection)"}
]},
{name:"Proper Software loads",tasks:[{stateKey:"monthly:0:0:1:0",text:"Required software is installed and operating"}]},
{name:"Clearance",tasks:[
{stateKey:"monthly:0:0:2:0",text:"Unused software removed"},
{stateKey:"monthly:desktop:temporary_files",text:"Temporary files removed"},
{stateKey:"monthly:desktop:recycle_cache",text:"Recycle Bin and caches emptied"}
]},
{name:"Interiors, and cleaning",tasks:[
{stateKey:"monthly:desktop:periphery_clean",text:"Periphery devices clean"},
{stateKey:"monthly:desktop:dust_removed",text:"Dust removed"},
{stateKey:"monthly:desktop:no_loose_parts",text:"No loose parts"},
{stateKey:"monthly:desktop:airflow",text:"Airflow is O.K."},
{stateKey:"monthly:desktop:cables_replugged",text:"Cables unplugged and re-plugged"},
{stateKey:"monthly:desktop:fans",text:"Fans are operating"}
]},
{name:"Security",tasks:[{stateKey:"monthly:0:0:3:0",text:"Change Password"}]}
]},
{name:"PERIPHERAL DEVICES",specifics:[
{name:"Mouse",tasks:[{stateKey:"monthly:peripheral:mouse",text:"Check Functionality"}]},
{name:"Keyboard",tasks:[{stateKey:"monthly:peripheral:keyboard",text:"Check Functionality"}]},
{name:"Monitor",tasks:[{stateKey:"monthly:peripheral:monitor",text:"Check Functionality"}]},
{name:"UPS",tasks:[{stateKey:"monthly:peripheral:ups",text:"Check Condition"}]},
{name:"Cleaning",tasks:[
{stateKey:"monthly:peripheral:cleaning_header",text:""},
{stateKey:"monthly:peripheral:dust_removed",text:"• Dust removed"},
{stateKey:"monthly:peripheral:cables",text:"• Cables plugged properly"},
{stateKey:"monthly:peripheral:no_loose_parts",text:"• No Loose Parts"}
]},
{name:"Printer",tasks:[{stateKey:"monthly:peripheral:printer_header",text:""}]},
{name:"Printing Output",tasks:[{stateKey:"monthly:peripheral:printing_output",text:"Check Print Output/ Clean Nozzle and Alignment if needed"}]},
{name:"Cartridge/Toner/Ink",tasks:[{stateKey:"monthly:peripheral:ink",text:"Check Ink Level and Toner"}]}
]},
{name:"DATA BACK UP",specifics:[
{name:"",tasks:[{stateKey:"monthly:1:0:0:0",text:"Do a Data Back Up (Flash Drive, NAS, External HDD)"}]}
]},
{name:"NETWORK CONNECTION",specifics:[
{name:"Network Settings",tasks:[
{stateKey:"monthly:network:verify_following",text:"Verify the Following:"},
{stateKey:"monthly:1:1:0:0",text:"TCP/IP and/or IPX Settings are Correct"},
{stateKey:"monthly:1:1:0:1",text:"Domain Name / Workgroup (If connected in a Domain)"},
{stateKey:"monthly:1:1:0:2",text:"Security Settings"},
{stateKey:"monthly:1:1:0:3",text:"Client Configurations"},
{stateKey:"monthly:1:1:0:4",text:"Computer Name"},
{stateKey:"monthly:1:1:0:5",text:"Check Internet Connection Speed (Do a Speed Test)"}
]},
{name:"Browser / Proxy Settings",tasks:[{stateKey:"monthly:1:1:1:0",text:"Verify proper settings and operation"}]},
{name:"Network Components",tasks:[
{stateKey:"monthly:1:1:2:0",text:"Check Router (Settings and Connections)"},
{stateKey:"monthly:1:1:2:1",text:"Check Switch (Connection)"},
{stateKey:"monthly:1:1:2:2",text:"Modem (Settings and Connections)"},
{stateKey:"monthly:network:components_clean",text:"Network Components Clean"},
{stateKey:"monthly:network:dust_removed",text:"• Dust removed"},
{stateKey:"monthly:1:1:2:3",text:"• Cables plugged properly"}
]}
]}
]}
];
function isMonthlyStructureDeleted(item) {
return !!(item && item.__deleted === true);
}

function getVisibleMonthlyArticles() {
    return monthlyPlan.filter(article => !isMonthlyStructureDeleted(article));
}

function getVisibleMonthlyComponents(article) {
    return Array.isArray(article?.components)
        ? article.components.filter(component => !isMonthlyStructureDeleted(component))
        : [];
}

function getVisibleMonthlySpecifics(component) {
    return Array.isArray(component?.specifics)
        ? component.specifics.filter(specific => !isMonthlyStructureDeleted(specific))
        : [];
}

function getVisibleMonthlyTasks(specific) {
    return Array.isArray(specific?.tasks)
        ? specific.tasks.filter(task => !isMonthlyStructureDeleted(task))
        : [];
}

function getNextMonthlyStructureStateKey() {
    let max = 0;

    monthlyPlan.forEach(article => {
        (article.components || []).forEach(component => {
            (component.specifics || []).forEach(specific => {
                (specific.tasks || []).forEach(task => {
                    const match = String(task?.stateKey || '')
                        .match(/^monthly:custom:(\d+)$/i);

                    if (!match) return;

                    max = Math.max(
                        max,
                        Number(match[1]) || 0
                    );
                });
            });
        });
    });

    return `monthly:custom:${String(max + 1).padStart(4, '0')}`;
}

function getMonthlyStructureAdapter() {
    return {
        createTask(label) {
            return {
                stateKey: getNextMonthlyStructureStateKey(),
                text: label,
                __deleted: false
            };
        }
    };
}

function registerMonthlyStructureManager() {
    if (
        typeof window === 'undefined' ||
        !window.maintenanceStructureManager
    ) {
        return false;
    }

    if (
        window.maintenanceStructureManager.hasPlan?.('monthly_it')
    ) {
        return true;
    }

    window.maintenanceStructureManager.registerPlan({
        id: 'monthly_it',
        label: 'IT Equipment Maintenance Checklist (Monthly)',

        getPlan: () => monthlyPlan,

        getMode: () => currentMode,

        canManage: () => currentMode === 'admin',

        adapter: getMonthlyStructureAdapter(),

        rerender: () => {
            const rendered = rerenderCurrentForm(currentMode);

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

function escapeHtml(value='') {
    return String(value ?? '')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#039;');
}

function getSpecificRowSpan(specific) {
    return getVisibleMonthlyTasks(specific).length;
}
function getComponentRowSpan(component) {
    return getVisibleMonthlySpecifics(component)
        .reduce((sum, specific) => sum + getSpecificRowSpan(specific), 0);
}
function getArticleRowSpan(article) {
    return getVisibleMonthlyComponents(article)
        .reduce((sum, component) => sum + getComponentRowSpan(component), 0);
}
function getLocalISODate(date = new Date()) {
    const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return localDate.toISOString().slice(0, 10);
}
function normalizeMonthPeriod(value) {
    const raw = String(value || '').trim();
    let year = 0;
    let month = 0;

    const match = raw.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if (match) {
        year = Number(match[1]);
        month = Number(match[2]);
    } else {
        const parsed = value instanceof Date ? value : new Date(raw);
        if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
            year = parsed.getFullYear();
            month = parsed.getMonth() + 1;
        }
    }

    if (!year || !month || month < 1 || month > 12) {
        const now = new Date();
        year = now.getFullYear();
        month = now.getMonth() + 1;
    }

    return `${year}-${String(month).padStart(2, '0')}-01`;
}

function getMonthPrefix(value) {
    return normalizeMonthPeriod(value).slice(0, 7);
}
function getSelectedDate() {
    if (currentDate) {
        currentDate = normalizeMonthPeriod(currentDate);
        return currentDate;
    }
    currentDate = normalizeMonthPeriod(getLocalISODate());
    return currentDate;
}
function saveSelectedDate(date) {
    const value = normalizeMonthPeriod(date);
    if (!/^\d{4}-\d{2}-01$/.test(value)) return;
    currentDate = value;
}
function formatDateLabel(dateValue) {
    const match = String(dateValue || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return String(dateValue || '');
    const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
    );
    return date.toLocaleDateString('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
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
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryPreparedDesignation'))normalizedState.signatoryPreparedDesignation=defaultPreparedDesignation();
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryApprovedBy'))normalizedState.signatoryApprovedBy='MARIA BELLBA B. ATIENZA';
    if(!Object.prototype.hasOwnProperty.call(normalizedState,'signatoryApprovedDesignation'))normalizedState.signatoryApprovedDesignation='Supervising TESDS';
    Object.keys(normalizedState).forEach((key) => {
        const value = normalizedState[key];
        if (/(dCp|wCp|mCp|aCp)$/.test(key)) {
            if (typeof value === 'string') {
                const normalized = value.trim().toUpperCase();
                normalizedState[key] = normalized === 'U' || normalized === 'I'
                    ? normalized
                    : '';
            } else if (value === true) {
                normalizedState[key] = 'U';
            } else {
                normalizedState[key] = '';
            }
            return;
        }
        if (/(^|:)(d|w|m|q|s|a)$/.test(key)) {
            if (value === true) {
                normalizedState[key] = 'checked';
            } else if (value === false || value === null || value === undefined) {
                normalizedState[key] = '';
            } else {
                const normalized = String(value).trim().toLowerCase();
                if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) {
                    normalizedState[key] = 'checked';
                } else if (['x', 'no', 'not inspected', 'not monitored'].includes(normalized)) {
                    normalizedState[key] = 'x';
                } else {
                    normalizedState[key] = '';
                }
            }
        }
    });
    return normalizedState;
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
                               id="monthly-monitoring-date"
                               value="${selectedDate}"
                               onchange="itEquipmentMonthlyShared.loadDate(this.value, '${currentMode}')"
                               class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                    </div>
                </label>
                <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                    <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>
                    <p id="monthly-monitoring-record-status" class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">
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
            window.itPortal?.getCurrentMaintenanceView() !== 'monthly')) return false;
    const normalizedMode = mode === 'user' ? 'user' : 'admin';

    const userContainer =
        document.getElementById('user-maintenance-mount-point');

    const adminContainer =
        document.getElementById('maintenance-form-display');

    const itContainer =
        document.getElementById('it-maintenance-host');

    let container = null;
    let selector = null;
    let expectedValue = '';

    if (normalizedMode === 'user') {
        container = userContainer;
        selector = document.getElementById('user-maintenance-selector');
        expectedValue = 'itmonthly';
    } else if (
        itContainer &&
        (!adminContainer || document.body?.dataset?.portal === 'it')
    ) {
        container = itContainer;
        selector = null;
        expectedValue = '';
    } else {
        container = adminContainer;
        selector = document.getElementById('form-selector');
        expectedValue = 'it_monthly';
    }

    if (!container) return false;

    if (
        selector &&
        expectedValue &&
        String(selector.value || '').trim() !== expectedValue
    ) {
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
async function fetchMonthlyRecordFromDatabase(period) {
    const canonicalPeriod = normalizeMonthPeriod(period);
    const month = getMonthPrefix(canonicalPeriod);
    const history = await window.maintenanceCloud.getITPlanFrequencyRecords(FORM_TYPE, month);
    if (!history?.success) {
        return { success: false, error: history?.error || history?.message || 'Unable to load Monthly Monitoring.' };
    }

    const records = history.records || [];
    const selected = records.find(record => record.period === canonicalPeriod) ||
        records.find(record => record.period === month || record.period?.startsWith(month + '-'));
    const frequencyHistory = window.maintenanceCloud.getITPlanOccurrences(records, month);
    return {
        ...selected,
        success: true,
        found: Boolean(selected),
        requestedPeriod: canonicalPeriod,
        resolvedPeriod: selected?.period || canonicalPeriod,
        resolution: selected?.period === canonicalPeriod ? 'exact-canonical' : selected ? 'legacy-month-prefix' : 'month-prefix-none',
        frequencyHistory
    };
}
async function loadDate(date, mode = currentMode, options = {}) {
    const period = normalizeMonthPeriod(date);
    if (!/^\d{4}-\d{2}-01$/.test(period)) return;
    currentMode = mode === 'user' ? 'user' : 'admin';
    if (period !== getSelectedDate()) monthlyFrequencyHistory = {};
    saveSelectedDate(period);
    if (loadedFrequencyPeriod !== period) loadedFrequencyPeriod = '';
    frequencyLoadFailed = false;
    const sequence = ++loadSequence;
    const status = document.getElementById('monthly-monitoring-record-status');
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
        const result = await fetchMonthlyRecordFromDatabase(period);
        if (sequence !== loadSequence) return;
        if (result?.success) monthlyFrequencyHistory = result.frequencyHistory;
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
            removeCachedRecord(period);
            found = false;
        } else {
            loadError =
                result?.error ||
                result?.message ||
                'The database did not return a valid Monthly Monitoring response.';
        }
    } catch (error) {
        if (sequence !== loadSequence) return;
        console.error('Monthly Monitoring database load failed:', error);
        loadError = error?.message || 'Unable to load Monthly Monitoring from the database.';
    }
    if (!loadedState && loadError) {
        clearCurrentState();
    }
    if (loadedState) {
        loadedState = normalizeLoadedState(loadedState);
        loadedState['header:period'] = formatDateLabel(period);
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
    loadedFrequencyPeriod = loadError ? '' : period;
    if (options.rerender !== false) rerenderCurrentForm(currentMode);
    // The IT portal redraws the form itself. Its open dialog lives outside that form.
    const dialog = document.getElementById('monthly-frequency-period-dialog');
    if (dialog?.open && dialog.dataset.frequencyRow) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, dialog.dataset.frequencyCode,
            dialog.dataset.frequencyEditable === '1');
    }
    window.requestAnimationFrame(() => {
        const refreshedStatus = document.getElementById('monthly-monitoring-record-status');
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
    const period = normalizeMonthPeriod(getSelectedDate());
    window.setTimeout(() => {
        loadDate(period, currentMode, { force: true, rerender: true });
    }, 0);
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
    document.querySelectorAll('[data-itsm-state-key]').forEach((element) => {
        if (editableOnly && element.dataset.itsmMonthlyEditable !== '1') return;
        const key = element.dataset.itsmStateKey;
        if (!key) return;
        state[key] = element.type === 'checkbox' ? element.checked : element.value;
    });
    return state;
}
function collectSaveState() {
    const frequencyPeriods = getFrequencyPeriodStore();

    if (currentMode !== 'user') {
        const state = normalizeLoadedState(collectStateFromDom());
        state.__frequencyPeriods = frequencyPeriods;
        return state;
    }

    const base = normalizeLoadedState(loadState());
    const editable = collectStateFromDom({ editableOnly: true });
    return normalizeLoadedState({
        ...base,
        ...editable,
        __frequencyPeriods: frequencyPeriods
    });
}
function renderTextCell(text,editable,minHeight=34) {
    const safeText=text||"";
    const resizeJs = "this.style.height='auto';this.style.height=this.scrollHeight+'px';";
    const baseClass = editable
        ? "w-full bg-transparent outline-none resize-none text-[10px] leading-tight focus:bg-yellow-100 overflow-hidden"
        : "w-full bg-transparent outline-none resize-none text-[10px] leading-tight text-slate-600 cursor-not-allowed overflow-hidden";
    return `<textarea ${editable ? "" : "readonly"} class="${baseClass}" style="min-height:${minHeight}px;" oninput="${resizeJs}" onfocus="${resizeJs}">${safeText}</textarea>`;
}
function renderHeaderField(id, value, editable, placeholder = "", stateKey) {
    const classes = editable
        ? "w-full border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100"
        : "w-full border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed";
    return `<input id="${id}" type="text" value="${value}" placeholder="${placeholder}" ${editable ? "" : "readonly"} class="${classes}" data-itsm-state-key="${stateKey}" onchange="itEquipmentMonthlyShared.scheduleAutoSave()">`;
}
function normalizeStatusValue(value) {
    if (value === true) return 'checked';
    if (value === false || value === null || value === undefined) return '';
    const normalized = String(value).trim().toLowerCase();
    if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) return 'checked';
    if (['x', 'no', 'not inspected', 'not monitored'].includes(normalized)) return 'x';
    return '';
}
function getStatusSymbol(value) {
    const status = normalizeStatusValue(value);
    if (status === 'checked') return '✓';
    if (status === 'x') return 'X';
    return '';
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

        if (specific === 'CARTRIDGE/TONER/INK' || specific === 'CARTRIDGE / TONER / INK') {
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
    let dialog = document.getElementById('monthly-check-all-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'monthly-check-all-dialog';
    dialog.className = 'monthly-check-all-dialog';
    dialog.innerHTML = `
        <form method="dialog" class="monthly-check-all-panel">
            <div class="monthly-check-all-icon" aria-hidden="true">
                <i class="fa-solid fa-check-double"></i>
            </div>
            <div class="monthly-check-all-content">
                <h3>Check this maintenance section?</h3>
                <p id="monthly-check-all-message">
                    Do you want to check all applicable columns in this maintenance section?
                </p>
                <div class="monthly-check-all-actions">
                    <button type="button"
                            class="monthly-check-all-no"
                            data-monthly-check-all="no">
                        No, Check Only This
                    </button>
                    <button type="button"
                            class="monthly-check-all-yes"
                            data-monthly-check-all="yes">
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
    const message = dialog.querySelector('#monthly-check-all-message');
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
            const button = event.target.closest('[data-monthly-check-all]');
            if (!button) return;
            finish(button.dataset.monthlyCheckAll === 'yes');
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
            `.monthly-status-cell.monthly-status-editable[data-monthly-bulk-group="${groupKey}"]`
        )
    );
}

function syncStatus(wrapper) {
    if (!wrapper) return;
    const input = wrapper.querySelector('.monthly-status-value');
    const symbol = wrapper.querySelector('.monthly-status-symbol');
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
            const input = cell.querySelector('.monthly-status-value');
            if (!input) return;

            // Preserve existing ✓ and X values; bulk selection fills blanks only.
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

function renderFlagCell(value, editable, stateKey, bulkGroup = null) {
    const status = normalizeStatusValue(value);
    const editableClass = editable ? 'monthly-status-editable' : 'monthly-status-locked';
    const clickHandler = editable
        ? `onclick="itEquipmentMonthlyShared.cycleStatus(this)"`
        : '';
    const bulkGroupAttr = bulkGroup?.key
        ? `data-monthly-bulk-group="${bulkGroup.key}" data-monthly-bulk-label="${bulkGroup.label}"`
        : '';
    return `
        <div class="monthly-status-cell ${editableClass}"
             ${clickHandler}
             ${bulkGroupAttr}
             title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">
            <input type="hidden"
                   class="monthly-status-value"
                   value="${status}"
                   data-itsm-state-key="${stateKey}"
                   ${editable ? 'data-itsm-monthly-editable="1"' : ''}
                   onchange="itEquipmentMonthlyShared.scheduleAutoSave()">
            <span class="monthly-status-symbol ${status === 'x' ? 'is-x' : ''}"
                  aria-hidden="true">${getStatusSymbol(status)}</span>
        </div>
    `;
}
async function cycleStatus(wrapper) {
    if (!wrapper || wrapper.classList.contains('monthly-status-locked')) return;
    const input = wrapper.querySelector('.monthly-status-value');
    if (!input) return;

    const current = normalizeStatusValue(input.value);

    /*
     * Offer Check All only on blank → ✓ in supported maintenance groups.
     * Existing ✓ → X → blank behavior remains unchanged.
     */
    if (current === '' && !bulkStatusChangeInProgress) {
        const groupKey = String(wrapper.dataset.monthlyBulkGroup || '').trim();
        const groupLabel = String(wrapper.dataset.monthlyBulkLabel || '').trim();
        const groupCells = getEditableStatusCellsInGroup(groupKey);

        if (groupKey && groupCells.length > 1) {
            const checkAll = await askCheckAllConfirmation(
                groupLabel || 'this maintenance section'
            );

            if (checkAll) {
                const changed = checkAllStatusCellsInGroup(groupKey);
                if (changed > 0) scheduleAutoSave();
                return;
            }
        }
    }

    input.value = current === '' ? 'checked' : (current === 'checked' ? 'x' : '');
    syncStatus(wrapper);
    scheduleAutoSave();
}
function normalizeCpValue(value) {
    const normalized = String(value || '').trim().toUpperCase();
    return normalized === 'U' || normalized === 'I' ? normalized : '';
}
function renderCpCell(value, editable, stateKey, userMode=false) {
    const cpValue = normalizeCpValue(value);
    if (editable && userMode) {
        if (cpValue === 'I') {
            return `
                <div class="monthly-cp-readonly">
                    I
                    <input type="hidden"
                           value="I"
                           data-itsm-state-key="${stateKey}">
                </div>
            `;
        }
        return `
            <div class="monthly-cp-user-toggle"
                 style="width:100%;min-height:34px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;font-size:11px;font-weight:800;color:#1d4ed8;"
                 onclick="itEquipmentMonthlyShared.cycleCp(this)"
                 title="Click to mark U; click again to clear">
                <input type="hidden"
                       class="monthly-cp-value"
                       value="${cpValue === 'U' ? 'U' : ''}"
                       data-itsm-state-key="${stateKey}"
                       data-itsm-monthly-editable="1">
                <span class="monthly-cp-symbol" aria-hidden="true">${cpValue === 'U' ? 'U' : ''}</span>
            </div>
        `;
    }
    if (editable) {
        return `
            <select class="monthly-cp-select"
                    data-itsm-state-key="${stateKey}"
                    data-itsm-monthly-editable="1"
                    aria-label="Concerned Person" onchange="itEquipmentMonthlyShared.scheduleAutoSave()">
                <option value="" ${cpValue === '' ? 'selected' : ''}>—</option>
                <option value="U" ${cpValue === 'U' ? 'selected' : ''}>U</option>
                <option value="I" ${cpValue === 'I' ? 'selected' : ''}>I</option>
            </select>
        `;
    }
    return `
        <div class="monthly-cp-readonly">
            ${cpValue || ''}
            <input type="hidden"
                   value="${cpValue}"
                   data-itsm-state-key="${stateKey}" onchange="itEquipmentMonthlyShared.scheduleAutoSave()">
        </div>
    `;
}

function cycleCp(cell) {
    if (!cell) return;
    const input = cell.querySelector('.monthly-cp-value');
    const symbol = cell.querySelector('.monthly-cp-symbol');
    if (!input) return;
    const current = normalizeCpValue(input.value);
    input.value = current === 'U' ? '' : 'U';
    if (symbol) symbol.textContent = input.value;
    scheduleAutoSave();
}
function getFrequencyPeriodStore(){
    const state = loadState();
    const store = state?.__frequencyPeriods;
    const periods = store && typeof store === 'object' && !Array.isArray(store)
        ? JSON.parse(JSON.stringify(store))
        : {};
    return api.applyPendingMaintenanceOccurrences(FORM_TYPE, normalizeMonthPeriod(getSelectedDate()), periods);
}

function getDisplayedFrequencyPeriods() {
    return window.maintenanceCloud.getITPlanDisplayedFrequencies(monthlyFrequencyHistory, getFrequencyPeriodStore(), FORM_TYPE, normalizeMonthPeriod(getSelectedDate()), getSelectedDate().slice(0, 7));
}

function setFrequencyPeriodStore(store){
    const next = normalizeLoadedState(loadState());
    next.__frequencyPeriods =
        store && typeof store === 'object' && !Array.isArray(store)
            ? JSON.parse(JSON.stringify(store))
            : {};
    saveState(next);
    return true;
}

function getFrequencyPeriodItems(freq, selectedDate = getSelectedDate()) {
    return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), selectedDate);
}

function findMonthlyTaskMeta(rowKey){
    for(const article of getVisibleMonthlyArticles()){
        for(const component of getVisibleMonthlyComponents(article)){
            for(const specific of getVisibleMonthlySpecifics(component)){
                for(const task of getVisibleMonthlyTasks(specific)){
                    if(String(task.stateKey||'')===String(rowKey||''))return{article:article.article||'',component:component.name||'',specific:specific.name||'',task:task.text||''};
                }
            }
        }
    }
    return{};
}

function getFrequencyPeriodStatus(rowKey,freq,periodKey,store=null){
    const source=store||getDisplayedFrequencyPeriods();
    return normalizeStatusValue(source?.[rowKey]?.[freq]?.[periodKey]);
}

function calculateFrequencyPeriodSummary(rowKey,freq,store=null){
    const source=store||getDisplayedFrequencyPeriods();
    const items=getFrequencyPeriodItems(freq);
    let required=0,completed=0,failed=0,pending=0,upcoming=0;
    items.forEach(item=>{
        if(item.locked)return;
        const status=getFrequencyPeriodStatus(rowKey,freq,item.key,source);
        if(!item.due){upcoming+=1;return;}
        required+=1;
        if(status==='checked')completed+=1;
        else if(status==='x')failed+=1;
        else pending+=1;
    });
    return{required,completed,failed,pending,upcoming,percent:required?Math.round((completed/required)*100):0};
}

function frequencySummaryTone(summary){
    if(!summary||!summary.required)return'monthly-progress-neutral';
    if(summary.failed>0)return'monthly-progress-danger';
    if(summary.pending>0)return'monthly-progress-warning';
    return'monthly-progress-success';
}

function renderFrequencyProgressCell(rowKey,freq,editable,taskLabel=''){
    const code=String(freq||'').toUpperCase();

    return `<button type="button" class="monthly-progress-button monthly-progress-neutral"
        data-monthly-frequency-row-key="${escapeHtml(rowKey)}"
        data-monthly-frequency-code="${code.toLowerCase()}"
        data-monthly-frequency-editable="${editable ? '1' : '0'}"
        onclick="itEquipmentMonthlyShared.openFrequencyPeriodDrilldown('${escapeHtml(rowKey)}','${code.toLowerCase()}',${editable?'true':'false'})"
        title="Open ${code} monitoring periods${taskLabel?`: ${escapeHtml(taskLabel)}`:''}">
        <span class="monthly-progress-code">${code}</span><span class="monthly-progress-count">Open</span><span class="monthly-progress-percent">Periods</span>
    </button>`;
}

function updateFrequencyProgressButtons(){
    const store=getDisplayedFrequencyPeriods();
    document.querySelectorAll('[data-monthly-frequency-row-key]').forEach(button=>{
        const rowKey=String(button.dataset.monthlyFrequencyRowKey||'').trim();
        const freq=String(button.dataset.monthlyFrequencyCode||'').trim();
        if(!rowKey||!freq)return;
        const summary=calculateFrequencyPeriodSummary(rowKey,freq,store);
        button.classList.remove('monthly-progress-neutral','monthly-progress-success','monthly-progress-warning','monthly-progress-danger');
        button.classList.add(frequencySummaryTone(summary));
        const count=button.querySelector('.monthly-progress-count');
        const percent=button.querySelector('.monthly-progress-percent');
        if(count)count.textContent=summary.required?`${summary.completed}/${summary.required}`:'0/0';
        if(percent)percent.textContent=summary.required?`${summary.percent}%`:'No due periods';
    });
}

function ensureFrequencyPeriodDialog(){
    let dialog=document.getElementById('monthly-frequency-period-dialog');
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.id='monthly-frequency-period-dialog';
    dialog.className='monthly-frequency-period-dialog';
    dialog.innerHTML=`<div class="monthly-frequency-period-panel"><div class="monthly-frequency-period-header"><div><p class="monthly-frequency-period-eyebrow">MAINTENANCE FREQUENCY DETAIL</p><h3 id="monthly-frequency-period-title">Maintenance Periods</h3><p id="monthly-frequency-period-subtitle"></p></div><button type="button" class="monthly-frequency-period-close" onclick="itEquipmentMonthlyShared.closeFrequencyPeriodDrilldown()" aria-label="Close">×</button></div><div id="monthly-frequency-period-summary" class="monthly-frequency-period-summary"></div><div id="monthly-frequency-period-grid" class="monthly-frequency-period-grid"></div><div class="monthly-frequency-period-legend"><span><b>✓</b> Completed</span><span><b>X</b> Not accomplished</span><span><b>—</b> Pending</span><span><b>N/A</b> Not applicable</span><span class="monthly-frequency-period-note">Future applicable periods may be encoded in advance but are excluded from compliance until due.</span></div></div>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeFrequencyPeriodDrilldown();});
    return dialog;
}

function frequencyPeriodTitle(freq){
    return({d:'Daily',w:'Weekly',m:'Monthly',q:'Quarterly',s:'Semi-Annual',a:'Annual'})[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
}

function renderFrequencyPeriodDialog(rowKey,freq,editable){
    const dialog=ensureFrequencyPeriodDialog();
    const loaded = loadedFrequencyPeriod === getSelectedDate();
    dialog.dataset.frequencyRow = rowKey;
    dialog.dataset.frequencyCode = freq;
    dialog.dataset.frequencyEditable = editable ? '1' : '0';
    const meta=findMonthlyTaskMeta(rowKey);
    const store=getDisplayedFrequencyPeriods();
    const summary=calculateFrequencyPeriodSummary(rowKey,freq,store);
    const items=getFrequencyPeriodItems(freq);
    const title=dialog.querySelector('#monthly-frequency-period-title');
    const subtitle=dialog.querySelector('#monthly-frequency-period-subtitle');
    const summaryHost=dialog.querySelector('#monthly-frequency-period-summary');
    const grid=dialog.querySelector('#monthly-frequency-period-grid');
    if(title)title.textContent=`${frequencyPeriodTitle(freq)} · ${meta.specific||meta.component||'Maintenance'}`;
    if (subtitle) {
        subtitle.textContent = loaded ? meta.task || '' : frequencyLoadFailed
            ? 'Saved checks could not be loaded. Refresh the plan to try again.'
            : 'Loading saved checks…';
    }
    if(summaryHost)summaryHost.innerHTML=`<div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div><div><span>Compliance</span><strong>${summary.percent}%</strong></div><div><span>Pending</span><strong>${summary.pending}</strong></div><div><span>Exceptions</span><strong>${summary.failed}</strong></div>`;
    if(grid)grid.innerHTML=items.map(item=>{
        const status=getFrequencyPeriodStatus(rowKey,freq,item.key,store);
        let tone=item.locked?'is-locked':(item.due?'is-pending':'is-upcoming');
        let symbol='—';
        let label=item.locked?'Not applicable':(item.due?'Pending':'Upcoming');
        if(!item.locked&&status==='checked'){tone='is-checked';symbol='✓';label=item.due?'Completed':'Completed · Advance';}
        else if(!item.locked&&status==='x'){tone='is-x';symbol='X';label=item.due?'Not accomplished':'Not accomplished · Advance';}
        const canEdit = loaded && editable && !item.locked;
        return`<button type="button" class="monthly-frequency-period-item ${tone}" data-monthly-period-row-key="${escapeHtml(rowKey)}" data-monthly-period-code="${escapeHtml(freq)}" data-monthly-period-key="${escapeHtml(item.key)}" data-monthly-period-editable="${canEdit?'1':'0'}" ${canEdit?'onclick="itEquipmentMonthlyShared.cycleFrequencyPeriodStatus(this)"':'disabled'}><span class="monthly-frequency-period-label">${escapeHtml(item.label)}</span><span class="monthly-frequency-period-sub">${escapeHtml(item.subLabel||'')}</span><span class="monthly-frequency-period-symbol">${symbol}</span><span class="monthly-frequency-period-status">${label}</span></button>`;
    }).join('');
}

function openFrequencyPeriodDrilldown(rowKey,freq,editable=false){
    const dialog=ensureFrequencyPeriodDialog();
    renderFrequencyPeriodDialog(rowKey,String(freq||'').toLowerCase(),!!editable);
    if(!dialog.open)dialog.showModal();
}

function closeFrequencyPeriodDrilldown(){
    const dialog=document.getElementById('monthly-frequency-period-dialog');
    if(dialog?.open)dialog.close();
}


async function saveFrequencyPeriodToBackend(rowKey,freq,periodKey,status) {
    const code=String(freq||'').trim().toLowerCase();
    const period=normalizeMonthPeriod(getSelectedDate());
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
        auditTask:findMonthlyTaskMeta(rowKey),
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
    if (button?.dataset.monthlyPeriodEditable !== '1') return;
    const rowKey = String(button.dataset.monthlyPeriodRowKey || '').trim();
    const freq = String(button.dataset.monthlyPeriodCode || '').trim().toLowerCase();
    const periodKey = String(button.dataset.monthlyPeriodKey || '').trim();
    if (!rowKey || !freq || !periodKey) return;

    const period = normalizeMonthPeriod(getSelectedDate());
    if (loadedFrequencyPeriod !== period) return;
    const editable = document.querySelectorAll(`[data-monthly-frequency-code="${freq}"][data-monthly-frequency-editable="1"]`);
    let targets = window.maintenanceCloud.chooseITCheckTargets({
        button, rowKey, periodKey, frequency: freq, ensureDialog: ensureCheckAllDialog,
        task: findMonthlyTaskMeta(rowKey),
        calendarItems: getFrequencyPeriodItems(freq),
        editableRows: Array.from(editable, cell => cell.dataset.monthlyFrequencyRowKey),
        groupFor(key) {
            const { component, specific } = findMonthlyTaskMeta(key);
            return getBulkStatusGroup(component, specific);
        },
        statusFor: (key, occurrence) => getFrequencyPeriodStatus(key, freq, occurrence)
    });
    if (!Array.isArray(targets)) targets = await targets;
    if (!targets.length || loadedFrequencyPeriod !== period || period !== getSelectedDate()) return;

    const saving = targets.map(target => applyFrequencyPeriodChange(target.rowKey, freq, target.periodKey, period));
    renderFrequencyPeriodDialog(rowKey, freq, true);
    updateFrequencyProgressButtons();
    await Promise.all(saving);
    if (period !== normalizeMonthPeriod(getSelectedDate())) return;
    const dialog = document.getElementById('monthly-frequency-period-dialog');
    if (dialog?.open && dialog.dataset.frequencyCode === freq && targets.some(target => target.rowKey === dialog.dataset.frequencyRow)) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, freq, dialog.dataset.frequencyEditable === '1');
    }
    updateFrequencyProgressButtons();
}

async function applyFrequencyPeriodChange(rowKey, freq, periodKey, period) {
    const store = getFrequencyPeriodStore();
    const bucket = (store[rowKey] ||= {})[freq] ||= {};
    const previous = getFrequencyPeriodStatus(rowKey, freq, periodKey);
    const previousLocal = bucket[periodKey];
    const next = previous === '' ? 'checked' : previous === 'checked' ? 'x' : '';
    bucket[periodKey] = next;
    setFrequencyPeriodStore(store);
    const result = await saveFrequencyPeriodToBackend(rowKey, freq, periodKey, next);
    if (period !== normalizeMonthPeriod(getSelectedDate())) return;
    if (!result?.success) {
        const currentStore = getFrequencyPeriodStore();
        const currentBucket = (currentStore[rowKey] ||= {})[freq] ||= {};
        const stillPending = api.pendingMaintenanceOccurrences(FORM_TYPE, period).some(change =>
            change.rowKey === rowKey && change.frequency === freq && change.periodKey === periodKey);
        if (!stillPending && normalizeStatusValue(currentBucket[periodKey]) === next) {
            if (previousLocal !== undefined) currentBucket[periodKey] = previousLocal;
            else delete currentBucket[periodKey];
            setFrequencyPeriodStore(currentStore);
        }
        const node = document.getElementById("monthly-monitoring-record-status");
        if (node) node.textContent = result?.error || result?.message || 'Maintenance change was rejected.';
    } else {
        const savedPeriods = result.data?.__frequencyPeriods;
        if (savedPeriods) {
            setFrequencyPeriodStore(savedPeriods);
            window.maintenanceCloud.getITPlanOccurrences([result], getSelectedDate().slice(0, 7), monthlyFrequencyHistory);
        }
        currentRecordFound = true;
        currentLastUpdated = result.lastUpdated || currentLastUpdated;
        currentSavedBy = result.savedBy || getCurrentSaverName() || currentSavedBy;
        const node = document.getElementById("monthly-monitoring-record-status");
        if (node) node.textContent = formatRecordStatusLine(currentLastUpdated, currentSavedBy);
    }
}

function renderFrequencyCells(mode,task,rowKey,state,isPeripheralDevice=false,bulkGroup=null){
    const isAdmin=mode==="admin";
    const isUserMode=mode==="user";
    const isUserPeripheral=isUserMode&&isPeripheralDevice;
    const canEditFrequency=isAdmin||isUserPeripheral;
    const getCp=(suffix)=>Object.prototype.hasOwnProperty.call(state,`${rowKey}:${suffix}`)?normalizeCpValue(state[`${rowKey}:${suffix}`]):'';
    const renderCpColumn = suffix => isAdmin
        ? `<td class="border border-black p-0 text-center align-middle bg-blue-50/40">${renderCpCell(getCp(suffix), true, `${rowKey}:${suffix}`)}</td>`
        : '';
    return `
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'d',canEditFrequency,task?.text||'')}</td>
        ${renderCpColumn('dCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'w',canEditFrequency,task?.text||'')}</td>
        ${renderCpColumn('wCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'m',canEditFrequency,task?.text||'')}</td>
        ${renderCpColumn('mCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'q',canEditFrequency,task?.text||'')}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'s',canEditFrequency,task?.text||'')}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey,'a',canEditFrequency,task?.text||'')}</td>
        ${renderCpColumn('aCp')}
    `;
}
function renderRows(mode, state) {
    const canEditDetails = mode === "admin";
    let html = "";
    monthlyPlan.forEach((article, articleIndex) => {
        if (isMonthlyStructureDeleted(article)) return;

        let articleRendered = false;
        const articleRowSpan = getArticleRowSpan(article);
        if (!articleRowSpan) return;

        article.components.forEach((component, componentIndex) => {
            if (isMonthlyStructureDeleted(component)) return;

            let componentRendered = false;
            const componentRowSpan = getComponentRowSpan(component);
            if (!componentRowSpan) return;

            component.specifics.forEach((specific, specificIndex) => {
                if (isMonthlyStructureDeleted(specific)) return;

                let specificRendered = false;
                const specificRowSpan = getSpecificRowSpan(specific);
                if (!specificRowSpan) return;

                specific.tasks.forEach((task, taskIndex) => {
                    if (isMonthlyStructureDeleted(task)) return;
                    const rowKey=String(task.stateKey||`monthly:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`);
                    const userActionRow=mode==='user'&&String(component.name||'').trim().toUpperCase()==='PERIPHERAL DEVICES';
                    html += `<tr class="transition ${userActionRow?'monthly-user-action-row':'hover:bg-slate-50'}">`;
                    if (!articleRendered) {
                        html += `<td rowspan="${articleRowSpan}" class="border border-black bg-white p-2 text-center font-bold uppercase align-top">
                            <div class="whitespace-pre-line">${article.article}</div>
                        </td>`;
                        articleRendered = true;
                    }
                    if (!componentRendered) {
                        html += `<td rowspan="${componentRowSpan}" class="border border-black bg-white p-2 align-top font-bold" ${userActionRow ? 'data-user-peripheral-heading tabindex="-1"' : ''}>
                            ${renderTextCell(component.name, canEditDetails, 46)}
                        </td>`;
                        componentRendered = true;
                    }
                    if (!specificRendered) {
                        html += `<td rowspan="${specificRowSpan}" class="border border-black bg-white p-1 align-top">
                            ${renderTextCell(specific.name, canEditDetails)}
                        </td>`;
                        specificRendered = true;
                    }
                    html+=`<td class="border border-black bg-white p-1 align-top">${renderTextCell(task.text,canEditDetails)}</td>`;
                    const isPeripheralDevice=String(component.name||'').trim().toUpperCase()==='PERIPHERAL DEVICES';
                    const bulkGroup=getBulkStatusGroup(component.name,specific.name);
                    html+=renderFrequencyCells(mode,task,rowKey,state,isPeripheralDevice,bulkGroup);
                    html += `</tr>`;
                });
            });
        });
    });
    return html;
}
function renderLegend(showCp) {
    return `
        <div class="monthly-print-legend mt-5 grid grid-cols-1 ${showCp ? 'md:grid-cols-2' : ''} gap-4 text-[11px] text-slate-700">
            <div class="border border-slate-300 rounded-lg p-3">
                <p class="font-bold mb-2">Inspection / Monitoring Status</p>
                <div class="flex items-center gap-3 mb-1">
                    <span class="font-bold text-base w-5 text-center">✓</span>
                    <span>Inspected / monitored</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="font-bold text-base w-5 text-center">X</span>
                    <span>Not inspected / not monitored</span>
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
        'data-itsm-monthly-editable="1" oninput="itEquipmentMonthlyShared.scheduleAutoSave()"';
    const designationChange = mode === "user" ? "" : 'onchange="itEquipmentMonthlyShared.scheduleAutoSave()"';
    const preparedBy=String(state?.signatoryPreparedBy||defaultPreparedBy()).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const preparedDesignation=String(state?.signatoryPreparedDesignation||defaultPreparedDesignation()).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const approvedBy=String(state?.signatoryApprovedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const approvedDesignation=String(state?.signatoryApprovedDesignation||'Supervising TESDS').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    return `
        <div class="mt-14 grid grid-cols-1 md:grid-cols-2 gap-16 text-xs px-10 monthly-signatories">
            <div class="text-center">
                <p class="mb-8 text-left">Prepared By:</p>
                <input type="text" value="${preparedBy}" data-itsm-state-key="signatoryPreparedBy" ${editableAttrs} class="monthly-signatory-input w-full border-0 border-b border-black bg-transparent pb-1 text-center text-sm font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter prepared by name">
                <input type="text"
                       value="${preparedDesignation}"
                       data-itsm-state-key="signatoryPreparedDesignation"
                       ${editableAttrs}
                       ${designationChange}
                       class="monthly-signatory-input monthly-signatory-designation mt-1 w-full border-0 border-b border-dashed border-slate-300 bg-transparent pb-1 text-center text-[11px] italic outline-none hover:bg-slate-50 focus:bg-yellow-100"
                       title="Click to edit Prepared By designation"
                       placeholder="Enter designation">
            </div>
            <div class="text-center">
                <p class="mb-8 text-left">Approved By:</p>
                <input type="text" value="${approvedBy}" data-itsm-state-key="signatoryApprovedBy" ${editableAttrs} class="monthly-signatory-input w-full border-0 border-b border-black bg-transparent pb-1 text-center text-sm font-bold uppercase outline-none hover:bg-slate-50 focus:bg-yellow-100" placeholder="Enter approved by name">
                <input type="text"
                       value="${approvedDesignation}"
                       data-itsm-state-key="signatoryApprovedDesignation"
                       ${editableAttrs}
                       ${designationChange}
                       class="monthly-signatory-input monthly-signatory-designation mt-1 w-full border-0 border-b border-dashed border-slate-300 bg-transparent pb-1 text-center text-[11px] italic outline-none hover:bg-slate-50 focus:bg-yellow-100"
                       title="Click to edit Approved By designation"
                       placeholder="Enter designation">
            </div>
        </div>
    `;
}
function renderActions(mode) {
    if (mode === "admin") {
        return `
            <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                <button onclick="itEquipmentMonthlyShared.printForm('admin')" class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
                <button onclick="itEquipmentMonthlyAdmin.save()" class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">
                    Save Monthly Form
                </button>
            </div>
        `;
    }
    return `
        <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
            <button onclick="itEquipmentMonthlyShared.printForm('user')" class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                <i class="fa-solid fa-print text-lg"></i> Print Form
            </button>
        </div>
    `;
}
function fitScreenForm() {
    const host = document.querySelector('[data-monthly-fit-host]');
    const sheet = document.querySelector('[data-monthly-fit-sheet]');
    const table = sheet?.querySelector('.monthly-maintenance-table');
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
    if (window.__itMonthlyFitHandler) {
        window.removeEventListener('resize', window.__itMonthlyFitHandler);
    }
    window.__itMonthlyFitHandler = () => {
        window.requestAnimationFrame(() => fitScreenForm());
    };
    window.addEventListener('resize', window.__itMonthlyFitHandler);
}
function render(mode = "admin", options = {}) {
    currentMode = mode === 'user' ? 'user' : 'admin';
    const state = loadState();
    const readOnly = currentMode === "user";
    const canEditDetails = currentMode === "admin";
    const isAdmin = currentMode === "admin";
    if (!options.skipInitialize) {
        initialize(currentMode);
    }
    return `
        <div class="monthly-maintenance-shell space-y-5">
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div class="min-w-0">
                        <div class="mb-1 flex flex-wrap items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                <i class="fa-solid fa-calendar-days"></i>
                                Monthly IT Checklist
                            </span>
                            <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                ${isAdmin ? 'Admin / IT Focal' : 'User Monitoring'}
                            </span>
                        </div>
                        <h3 class="text-lg font-bold text-slate-900">IT Equipment Maintenance Checklist</h3>
                        <p class="mt-1 text-xs leading-5 text-slate-500">
                            ${isAdmin
                                ? 'Maintain monthly checklist details, frequency status and CP assignments for IT equipment maintenance.'
                                : 'User/Staff may update applicable IT Monthly maintenance statuses under PERIPHERAL DEVICES only. Changes are saved directly to the dedicated IT Monthly database sheet.'}
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${
                            isAdmin &&
                            window.maintenanceStructureManager
                                ? window.maintenanceStructureManager.renderButtons('monthly_it')
                                : ''
                        }
                        <button type="button"
                                onclick="itEquipmentMonthlyShared.printForm('${mode}')"
                                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
                            <i class="fa-solid fa-print"></i>
                            Print A4
                        </button>
                    </div>
                </div>
            </section>
            ${renderDateRecordBar()}
            ${!isAdmin ? `
            <section class="monthly-user-action-banner no-print">
                <div class="monthly-user-action-icon"><i class="fa-solid fa-computer-mouse"></i></div>
                <div>
                    <p class="monthly-user-action-eyebrow">YOUR ACTION AREA</p>
                    <h4>Peripheral Devices</h4>
                    <p>Use the highlighted rows to record your maintenance checks.</p>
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
                                ${isAdmin?'':' Only PERIPHERAL DEVICES may be marked in User mode.'}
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
                            <i class="fa-solid fa-calendar"></i>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Reporting Period</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                ${isAdmin ? 'Admin may edit the reporting month and year.' : 'The reporting period is read-only on the User side.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>
            <style>
                .monthly-check-all-dialog{
                    width:min(520px,calc(100vw - 32px));
                    max-width:520px;
                    border:0;
                    border-radius:18px;
                    padding:0;
                    overflow:hidden;
                    box-shadow:0 24px 70px rgba(15,23,42,.28)
                }
                .monthly-check-all-dialog::backdrop{
                    background:rgba(15,23,42,.55);
                    backdrop-filter:blur(2px)
                }
                .monthly-check-all-panel{
                    display:flex;
                    gap:16px;
                    margin:0;
                    padding:22px;
                    background:#fff
                }
                .monthly-check-all-icon{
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
                .monthly-check-all-content{min-width:0;flex:1}
                .monthly-check-all-content h3{
                    margin:0;
                    font-size:16px;
                    font-weight:800;
                    color:#0f172a
                }
                .monthly-check-all-content p{
                    margin:7px 0 0;
                    font-size:12px;
                    line-height:1.55;
                    color:#64748b
                }
                .monthly-check-all-actions{
                    display:flex;
                    justify-content:flex-end;
                    gap:8px;
                    margin-top:18px
                }
                .monthly-check-all-actions button{
                    min-height:38px;
                    border-radius:9px;
                    padding:0 14px;
                    font-size:11px;
                    font-weight:800;
                    cursor:pointer;
                    transition:background .15s ease,border-color .15s ease
                }
                .monthly-check-all-no{
                    border:1px solid #cbd5e1;
                    background:#fff;
                    color:#475569
                }
                .monthly-check-all-no:hover{background:#f8fafc}
                .monthly-check-all-yes{
                    border:1px solid #047857;
                    background:#047857;
                    color:#fff
                }
                .monthly-check-all-yes:hover{background:#065f46}
                @media(max-width:560px){
                    .monthly-check-all-panel{padding:18px}
                    .monthly-check-all-actions{flex-direction:column-reverse}
                    .monthly-check-all-actions button{width:100%}
                }

                .monthly-user-action-banner{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;border:1px solid #86efac;border-left:5px solid #16a34a;border-radius:14px;background:linear-gradient(90deg,#f0fdf4 0%,#ecfdf5 55%,#f8fafc 100%);padding:14px 16px;box-shadow:0 4px 14px rgba(22,163,74,.08)}
                .monthly-user-action-icon{display:flex;width:42px;height:42px;align-items:center;justify-content:center;border-radius:12px;background:#dcfce7;color:#15803d;font-size:17px}
                .monthly-user-action-eyebrow{margin:0;color:#15803d;font-size:9px;font-weight:900;letter-spacing:.09em;text-transform:uppercase}
                .monthly-user-action-banner h4{margin:2px 0 0;color:#14532d;font-size:14px;font-weight:900}
                .monthly-user-action-banner p:last-child{margin:3px 0 0;color:#4b5563;font-size:11px;line-height:1.45}
                .monthly-user-action-row>td{background:#dcfce7 !important;border-top-color:#86efac !important;border-bottom-color:#86efac !important}
                .monthly-user-action-row:hover>td{background:#bbf7d0 !important}
                .monthly-user-action-row>td:first-child{box-shadow:inset 4px 0 0 #22c55e}
                .monthly-user-action-row textarea[readonly]{color:#14532d !important;font-weight:700}
                .monthly-user-action-row .monthly-progress-button{box-shadow:0 0 0 1px rgba(34,197,94,.16)}
                .monthly-user-action-row .monthly-cp-user-toggle{background:#ecfdf5}
                @media(max-width:640px){.monthly-user-action-banner{grid-template-columns:auto 1fr}}

                .monthly-progress-button{width:100%;min-height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border:1px solid #cbd5e1;border-radius:7px;padding:3px 2px;background:#f8fafc;cursor:pointer;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease}.monthly-progress-button.monthly-progress-disabled{cursor:not-allowed;background:#f1f5f9!important;border-color:#cbd5e1!important;color:#94a3b8!important;box-shadow:none!important;opacity:.82}
                .monthly-progress-button:hover{box-shadow:inset 0 0 0 1px #93c5fd}
                .monthly-progress-code{font-size:8px;font-weight:900;line-height:1;text-transform:uppercase}
                .monthly-progress-count{font-size:10px;font-weight:900;line-height:1.15}
                .monthly-progress-percent{font-size:7px;font-weight:800;line-height:1.1;text-transform:uppercase}
                .monthly-progress-neutral{background:#f8fafc;color:#64748b;border-color:#cbd5e1}
                .monthly-progress-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
                .monthly-progress-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}
                .monthly-progress-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}
                .monthly-frequency-period-dialog{width:min(1180px,calc(100vw - 28px));max-width:1180px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.32)}
                .monthly-frequency-period-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
                .monthly-frequency-period-panel{background:#fff;max-height:min(88vh,900px);overflow:auto}
                .monthly-frequency-period-header{position:sticky;top:0;z-index:3;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid #dbeafe;background:#eff6ff}
                .monthly-frequency-period-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}
                .monthly-frequency-period-header h3{margin:4px 0 0;color:#0f172a;font-size:16px;font-weight:900}
                .monthly-frequency-period-header p:last-child{margin:4px 0 0;color:#64748b;font-size:11px;line-height:1.4}
                .monthly-frequency-period-close{width:34px;height:34px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#64748b;font-size:22px;line-height:1;cursor:pointer}
                .monthly-frequency-period-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 20px 0}
                .monthly-frequency-period-summary>div{border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 12px}
                .monthly-frequency-period-summary span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase;letter-spacing:.05em}
                .monthly-frequency-period-summary strong{display:block;margin-top:3px;color:#0f172a;font-size:17px;font-weight:900}
                .monthly-frequency-period-grid{display:grid;grid-template-columns:repeat(7,minmax(92px,1fr));gap:8px;padding:14px 20px 18px}
                .monthly-frequency-period-item{min-height:112px;border:1px solid #e2e8f0;border-radius:11px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;background:#fff;cursor:default}
                .monthly-frequency-period-item[data-monthly-period-editable="1"]{cursor:pointer}
                .monthly-frequency-period-item[data-monthly-period-editable="1"]:hover{box-shadow:0 0 0 2px rgba(59,130,246,.18)}
                .monthly-frequency-period-label{font-size:11px;font-weight:900}.monthly-frequency-period-sub{margin-top:1px;font-size:8px;opacity:.7}.monthly-frequency-period-symbol{margin-top:12px;font-size:23px;font-weight:900;line-height:1}.monthly-frequency-period-status{margin-top:auto;font-size:7px;font-weight:900;text-transform:uppercase;text-align:center}
                .monthly-frequency-period-item.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}.monthly-frequency-period-item.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}.monthly-frequency-period-item.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}.monthly-frequency-period-item.is-locked,.monthly-frequency-period-item.is-upcoming{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}
                .monthly-frequency-period-legend{display:flex;flex-wrap:wrap;gap:14px;padding:0 20px 18px;color:#64748b;font-size:9px;font-weight:700}.monthly-frequency-period-note{display:block;width:100%;margin-top:4px;color:#64748b;font-size:10px;line-height:1.4}
                @media(max-width:900px){.monthly-frequency-period-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.monthly-frequency-period-grid{grid-template-columns:repeat(4,minmax(84px,1fr))}}@media(max-width:560px){.monthly-frequency-period-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.monthly-frequency-period-summary{grid-template-columns:1fr 1fr}}

                .monthly-status-cell {
                    min-height: 28px;
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    user-select: none;
                    cursor: default;
                    transition: background-color .15s ease, box-shadow .15s ease;
                }
                .monthly-status-cell.monthly-status-editable {
                    cursor: pointer;
                }
                .monthly-status-cell.monthly-status-editable:hover {
                    background: #eff6ff;
                    box-shadow: inset 0 0 0 1px #bfdbfe;
                }
                .monthly-status-cell.monthly-status-locked{cursor:not-allowed;background:#f8fafc;opacity:.72}
                .monthly-cp-readonly{background:#f8fafc;cursor:not-allowed;opacity:.72}
                .monthly-status-cell.is-checked {
                    background: #ecfdf5 !important;
                }
                .monthly-status-cell.is-x {
                    background: #fef2f2 !important;
                }
                .monthly-status-value {
                    display: none !important;
                }
                .monthly-status-symbol {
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
                .monthly-status-symbol.is-x {
                    font-size: 16px;
                    color: #b91c1c;
                }
                .monthly-cp-select {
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
                .monthly-cp-select:hover {
                    background: #dbeafe;
                }
                .monthly-cp-select:focus {
                    background: #dbeafe;
                    box-shadow: inset 0 0 0 2px #93c5fd;
                }
                .monthly-cp-readonly {
                    width: 100%;
                    min-height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 11px;
                    font-weight: 800;
                    color: #1d4ed8;
                }
                [data-monthly-fit-host] {
                    overflow-x: auto;
                    overflow-y: hidden;
                }
                [data-monthly-fit-sheet] {
                    transform-origin: top left;
                }
                .monthly-maintenance-table {
                    min-width: 1220px;
                    table-layout: fixed;
                    border-collapse: collapse;
                }
                .monthly-maintenance-table th,
                .monthly-maintenance-table td {
                    border-color: #cbd5e1 !important;
                }
                .monthly-maintenance-table thead th {
                    background: #f8fafc !important;
                    color: #475569;
                    font-weight: 800;
                    letter-spacing: .035em;
                }
                .monthly-maintenance-table tbody tr:hover > td {
                    background-color: #f8fafc;
                }
                .monthly-maintenance-table textarea {
                    color: #334155;
                }
                .monthly-maintenance-table textarea:focus {
                    background: #fef9c3 !important;
                    box-shadow: inset 0 0 0 1px #fde68a;
                }
                .monthly-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}
                .monthly-signatory-input:hover{background:#f8fafc!important}
                .monthly-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                .monthly-signatory-designation{font-size:11px;font-style:italic;color:#64748b;cursor:text!important;pointer-events:auto!important}
                @media (max-width: 899px) {
                    [data-monthly-fit-sheet] {
                        width: max-content !important;
                        zoom: 1 !important;
                    }
                }
                @media print {
                    .monthly-user-action-row>td{background:#fff !important;border-color:#000 !important;box-shadow:none !important}
                    .monthly-user-action-row textarea[readonly]{color:#000 !important;font-weight:400}
                    .monthly-status-cell,
                    .monthly-status-cell.is-checked,
                    .monthly-status-cell.is-x {
                        background: transparent !important;
                        box-shadow: none !important;
                    }
                    .monthly-status-symbol,
                    .monthly-status-symbol.is-x,
                    .monthly-cp-select,
                    .monthly-cp-readonly {
                        color: #000 !important;
                    }
                    .monthly-cp-select {
                        appearance: none !important;
                        -webkit-appearance: none !important;
                        background: transparent !important;
                    }
                    .monthly-signatories {
                        grid-template-columns: 1fr 1fr !important;
                        gap: 16mm !important;
                        padding-left: 12mm !important;
                        padding-right: 12mm !important;
                    }
                }
            </style>
            <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-monthly-fit-host>
                <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p class="text-xs font-bold text-slate-800">Monthly Monitoring Worksheet</p>
                        <p class="mt-0.5 text-[11px] text-slate-500">
                            The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                        </p>
                    </div>
                    <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        <i class="fa-solid fa-table-columns"></i>
                        Shared monthly form
                    </div>
                </div>
                <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-monthly-fit-sheet>
                    <div class="monthly-print-header px-4 pb-4 pt-6 text-center">
                        <p class="text-xs text-slate-600">Republic of the Philippines</p>
                        <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION SKILLS DEVELOPMENT AUTHORITY</p>
                        <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                        <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                        <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">IT EQUIPMENT MAINTENANCE CHECKLIST (MONTHLY)</h2>
                    </div>
                    <div class="monthly-print-period mx-auto mb-5 max-w-md px-4 text-sm">
                        <div>
                            ${renderHeaderField(
                                "it-monthly-period",
                                state['header:period'] || formatDateLabel(getSelectedDate()),
                                canEditDetails,
                                "Enter month and year",
                                "header:period"
                            )}
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="monthly-maintenance-table w-full border-collapse border border-slate-300 bg-white">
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
                    if (window.itEquipmentMonthlyShared) {
                        if (typeof window.itEquipmentMonthlyShared.bindScreenFit === 'function') {
                            window.itEquipmentMonthlyShared.bindScreenFit();
                        }
                        if (typeof window.itEquipmentMonthlyShared.fitScreenForm === 'function') {
                            window.itEquipmentMonthlyShared.fitScreenForm();
                        }
                        if (typeof window.itEquipmentMonthlyShared.updateFrequencyProgressButtons === 'function') {
                            window.itEquipmentMonthlyShared.updateFrequencyProgressButtons();
                        }
                    }
                }, 0);
            <\/script>
        </div>
    `;
}
function printForm(mode = "admin") {
    const printArea = document.querySelector('.printable-area');
    if (!printArea) {
        alert('Monthly Checklist form is not available for printing.');
        return;
    }
    const printWindow = window.open('', '_blank', 'width=1400,height=900');
    if (!printWindow) {
        alert('Please allow pop-ups so the A4 portrait print preview can open.');
        return;
    }
    const clone = printArea.cloneNode(true);
    window.maintenanceProgress?.restorePrintLayout(clone);
    clone.style.zoom = '1';
    clone.style.width = '100%';
    clone.removeAttribute('data-monthly-fit-sheet');
    // Keep the screen legend for encoding, but exclude it from the printed form.
    clone.querySelector('.monthly-print-legend')?.remove();
    // Convert editable textareas into plain print text so row heights remain compact.
    const sourceTextareas = printArea.querySelectorAll('textarea');
    const clonedTextareas = clone.querySelectorAll('textarea');
    sourceTextareas.forEach((sourceField, index) => {
        const targetField = clonedTextareas[index];
        if (!targetField) return;
        const text = clone.ownerDocument.createElement('div');
        text.className = 'monthly-print-text';
        text.textContent = String(sourceField.value || sourceField.textContent || '').trim();
        targetField.replaceWith(text);
    });
    // Convert CP dropdowns to U / I / blank. Blank selections must print blank.
    const sourceSelects = printArea.querySelectorAll('select.monthly-cp-select');
    const clonedSelects = clone.querySelectorAll('select.monthly-cp-select');
    sourceSelects.forEach((sourceSelect, index) => {
        const targetSelect = clonedSelects[index];
        if (!targetSelect) return;
        const cp = normalizeCpValue(sourceSelect.value);
        const text = clone.ownerDocument.createElement('div');
        text.className = 'monthly-print-cp';
        text.textContent = cp || '';
        targetSelect.replaceWith(text);
    });
    // Convert editable signatory inputs to clean printable text.
    const sourceSignatories=printArea.querySelectorAll('.monthly-signatory-input');
    const clonedSignatories=clone.querySelectorAll('.monthly-signatory-input');
    sourceSignatories.forEach((sourceField,index)=>{
        const targetField=clonedSignatories[index];
        if(!targetField)return;
        const value=clone.ownerDocument.createElement('div');
        const key=String(sourceField.dataset.itsmStateKey||'');
        const isDesignation=key.endsWith('Designation');
        value.className=isDesignation
            ?'monthly-print-signatory-designation'
            :'monthly-print-signatory-name';
        value.textContent=String(sourceField.value||'').trim();
        targetField.replaceWith(value);
    });
    // Preserve the selected reporting period as plain text in the print copy.
    const sourcePeriod = printArea.querySelector('#it-monthly-period');
    const clonedPeriod = clone.querySelector('#it-monthly-period');
    if (sourcePeriod && clonedPeriod) {
        const periodText = clone.ownerDocument.createElement('div');
        periodText.className = 'monthly-print-period-value';
        periodText.textContent = String(sourcePeriod.value || '').trim();
        clonedPeriod.replaceWith(periodText);
    }
    // Synchronize status symbols in the cloned copy.
    const sourceStatusInputs = printArea.querySelectorAll('.monthly-status-value');
    const clonedStatusInputs = clone.querySelectorAll('.monthly-status-value');
    sourceStatusInputs.forEach((sourceInput, index) => {
        const targetInput = clonedStatusInputs[index];
        if (!targetInput) return;
        const wrapper = targetInput.closest('.monthly-status-cell');
        const symbol = wrapper?.querySelector('.monthly-status-symbol');
        const status = normalizeStatusValue(sourceInput.value);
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
        .monthly-print-sheet {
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
            font-size: 7px !important;
            line-height: 1.05 !important;
        }
        .monthly-print-header {
            text-align: center !important;
            margin: 0 0 3mm 0 !important;
            padding: 0 !important;
        }
        .monthly-print-header p {
            margin: 0.5px 0 !important;
            font-size: 7px !important;
            line-height: 1.1 !important;
        }
        .monthly-print-header p:nth-child(2) {
            font-size: 8px !important;
            font-weight: 700 !important;
        }
        .monthly-print-header h2 {
            margin: 2mm 0 0 !important;
            font-size: 12px !important;
            line-height: 1.15 !important;
        }
        .monthly-print-period {
            display: block !important;
            margin: 0 0 3mm 0 !important;
            text-align: center !important;
        }
        .monthly-print-period > div:first-child {
            display: none !important;
        }
        .monthly-print-period-value {
            display: inline-block !important;
            min-width: 70mm;
            padding: 0 0 1mm 0;
            border-bottom: 0.7px solid #000000;
            text-align: center;
            font-size: 8px;
            font-weight: 700;
        }
        .overflow-x-auto {
            overflow: visible !important;
        }
        table {
            width: 100% !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            border: 1.2px solid #000000 !important;
            font-size: 7px !important;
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
            border: 0.65px solid #000000 !important;
            padding: 1.2px 1.5px !important;
            vertical-align: middle !important;
            line-height: 1.08 !important;
            min-height: 0 !important;
            height: auto !important;
            color: #000000 !important;
            background: #ffffff !important;
            overflow: hidden !important;
            overflow-wrap: break-word !important;
            word-break: normal !important;
        }
        th {
            text-align: center !important;
            font-size: 6.2px !important;
            font-weight: 700 !important;
            background: #f2f2f2 !important;
        }
        .monthly-print-text {
            width: 100%;
            margin: 0;
            padding: 0;
            min-height: 0;
            font-size: 7px;
            line-height: 1.08;
            white-space: normal;
            overflow-wrap: break-word;
            color: #000000;
        }
        .monthly-status-cell,
        .monthly-cp-readonly,
        .monthly-print-cp {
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
        .monthly-status-value {
            display: none !important;
        }
        .monthly-status-symbol {
            display: inline-block !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 9px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
            color: #000000 !important;
        }
        .monthly-print-cp,
        .monthly-cp-readonly {
            font-size: 7px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
        }
        /* Landscape column balance. */
        table th:nth-child(1),
        table td:nth-child(1) {
            width: 17mm !important;
        }
        table th:nth-child(2),
        table td:nth-child(2) {
            width: 31mm !important;
        }
        table th:nth-child(3),
        table td:nth-child(3) {
            width: 29mm !important;
        }
        table th:nth-child(4),
        table td:nth-child(4) {
            width: 83mm !important;
        }
        .monthly-signatories {
            margin-top: 6mm !important;
            padding: 0 16mm !important;
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 28mm !important;
            font-size: 7.5px !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
        }
        .monthly-signatories p {
            margin-top: 1mm !important;
            margin-bottom: 3mm !important;
        }
        .monthly-signatories .border-b {
            border-bottom: 0.7px solid #000000 !important;
            padding-bottom: 1mm !important;
            font-size: 8px !important;
        }
        .monthly-print-signatory-name {
            border-bottom:0.7px solid #000!important;
            padding-bottom:1mm!important;
            font-size:8px!important;
            font-weight:700!important;
            text-transform:uppercase!important;
            text-align:center!important;
        }
        .monthly-print-signatory-designation {
            margin-top:1mm!important;
            font-size:7px!important;
            font-style:italic!important;
            font-weight:400!important;
            text-transform:none!important;
            text-align:center!important;
        }
        .no-print {
            display: none !important;
        }
    `;
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'monthly-print-sheet', new Date(getSelectedDate() + "T00:00:00").toLocaleDateString("en-PH", { month: "long", year: "numeric" }));
}
function scheduleAutoSave(snapshot = null) {
    const period=normalizeMonthPeriod(getSelectedDate());

    const state = JSON.parse(JSON.stringify(snapshot || collectSaveState()));
    api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {
        const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
        const savedAt=new Date().toISOString();

        state['header:period']=formatDateLabel(period);
        state.__record_meta={
            ...(state.__record_meta&&typeof state.__record_meta==='object'?state.__record_meta:{}),
            savedBy,
            savedAt
        };

        if (period === normalizeMonthPeriod(getSelectedDate())) saveState(state);

        try{
            if(typeof api==='undefined'||typeof api.post!=='function'){
                throw new Error('IT Monthly database API is unavailable.');
            }

            const result=await api.post('saveMaintenanceForm',{
                form_type:FORM_TYPE,
                formType:FORM_TYPE,
                form_name:'IT Monthly Checklist',
                formName:'IT Monthly Checklist',
                role:'shared',
                period,
                recordId:[FORM_TYPE,'shared',period].join(':'),
                saved_by:savedBy,
                savedBy,
                maintenanceEditSource: "editor",
                data: state
            });

            if(!result?.success){
                throw new Error(result?.error||result?.message||'IT Monthly autosave failed.');
            }

            if (period !== normalizeMonthPeriod(getSelectedDate()) || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
                setCachedRecord(period, state, result.lastUpdated, savedBy);
                return;
            }
            currentRecordFound=true;
            currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||savedAt;
            currentSavedBy=getSavedByFromRecord(result,state)||savedBy;

            state.__record_meta={
                ...(state.__record_meta||{}),
                savedBy:currentSavedBy,
                savedAt:currentLastUpdated
            };

            saveState(state);
            setCachedRecord(period,state,currentLastUpdated,currentSavedBy);

            const status=document.getElementById('monthly-monitoring-record-status');
            if(status){
                status.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
                status.classList.remove('text-red-600','text-slate-500');
                status.classList.add('text-slate-700');
            }

            window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
                detail:{
                    formType:FORM_TYPE,
                    period,
                    source:'monthly-dedicated-sheet-autosave'
                }
            }));
        }catch(error){
            console.error('IT Monthly dedicated-sheet autosave failed:',error);
        }
    },500);

    return{
        success:true,
        scheduled:true,
        mode:'direct-api-dedicated-sheet',
        delayMs:500
    };
}

async function save() {
    const state=collectSaveState();
    const period=normalizeMonthPeriod(getSelectedDate());
    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
    const saveStartedAt=new Date().toISOString();

    state['header:period']=formatDateLabel(period);
    state.__record_meta={
        ...(state.__record_meta&&typeof state.__record_meta==='object'?state.__record_meta:{}),
        savedBy,
        savedAt:saveStartedAt
    };

    if(typeof api==='undefined'||typeof api.post!=='function'){
        return{
            success:false,
            synced:false,
            error:'IT Monthly database API is unavailable.'
        };
    }

    const result=await api.post('saveMaintenanceForm',{
        form_type:FORM_TYPE,
        formType:FORM_TYPE,
        form_name:'IT Monthly Checklist',
        formName:'IT Monthly Checklist',
        role:'shared',
        period,
        recordId:[FORM_TYPE,'shared',period].join(':'),
        saved_by:savedBy,
        savedBy,
        data:state
    });

    if(result?.success){
        currentRecordFound=true;
        currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||saveStartedAt;
        currentSavedBy=getSavedByFromRecord(result,state)||savedBy;

        state.__record_meta={
            ...(state.__record_meta||{}),
            savedBy:currentSavedBy,
            savedAt:currentLastUpdated
        };

        saveState(state);
        setCachedRecord(period,state,currentLastUpdated,currentSavedBy);

        const status=document.getElementById('monthly-monitoring-record-status');
        if(status){
            status.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
            status.classList.remove('text-slate-500','text-red-600');
            status.classList.add('text-slate-700');
        }

        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
            detail:{
                formType:FORM_TYPE,
                period,
                source:'monthly-dedicated-sheet-save'
            }
        }));
    }

    return result;
}

function buildGpmpArticles(state={}){
    const map=new Map();
    monthlyPlan.forEach((article,articleIndex)=>{
        if(isMonthlyStructureDeleted(article))return;

        const articleName=String(article.article||'IT / EQUIPMENT').trim();
        if(!map.has(articleName))map.set(articleName,{article:articleName,rows:[]});
        const target=map.get(articleName);

        article.components.forEach((component,componentIndex)=>{
            if(isMonthlyStructureDeleted(component))return;

            component.specifics.forEach((specific,specificIndex)=>{
                if(isMonthlyStructureDeleted(specific))return;

                specific.tasks.forEach((task,taskIndex)=>{
                    if(isMonthlyStructureDeleted(task))return;
                    const rowKey=String(task.stateKey||`monthly:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`);
                    target.rows.push({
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
                    });
                });
            });
        });
    });
    return[...map.values()];
}
async function applyGpmpStatusUpdate(update={}){
    const rowKey=String(update.rowKey||'').trim();
    const freq=String(update.freq||'').trim().toLowerCase();
    const statusValue=normalizeStatusValue(update.status);
    const requestedDate=String(update.date||update.period||'').trim();
    const period=normalizeMonthPeriod(
        /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ? requestedDate
            : getSelectedDate()
    );
    const periodKey=String(
        update.periodKey||
        (freq==='d'?period:'')
    ).trim();

    if(!rowKey||!['d','w','m','q','s','a'].includes(freq)){
        return{success:false,synced:false,error:'Invalid Monthly IT GPMP target.'};
    }

    if(!periodKey){
        return{success:false,synced:false,error:'Monthly IT frequency period key is required.'};
    }

    if(typeof api==='undefined'||typeof api.post!=='function'){
        return{success:false,synced:false,error:'IT Monthly database API is unavailable.'};
    }

    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';

    const result=await api.post('saveITMaintenanceFrequencyPeriod',{
        form_type:FORM_TYPE,
        formType:FORM_TYPE,
        role:'shared',
        period,
        recordId:[FORM_TYPE,'shared',period].join(':'),
        rowKey,
        auditTask:findMonthlyTaskMeta(rowKey),
        frequency:freq,
        freq,
        periodKey,
        status:statusValue,
        saved_by:savedBy,
        savedBy,
        saved_by_role:String(window.currentUser?.role||'')
    });

    if(result?.success){
        currentRecordFound=true;
        currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||new Date().toISOString();
        currentSavedBy=result.savedBy||result.saved_by||savedBy;

        try{
            const refreshed=await fetchMonthlyRecordFromDatabase(period);
            if(refreshed?.success&&refreshed?.found&&refreshed?.data&&typeof refreshed.data==='object'){
                const authoritative=(
                    refreshed.data.data&&
                    typeof refreshed.data.data==='object'&&
                    !Array.isArray(refreshed.data.data)
                )?refreshed.data.data:refreshed.data;

                if(period===getSelectedDate()){
                    saveState(authoritative);
                    setCachedRecord(period,authoritative,currentLastUpdated,currentSavedBy);
                }
            }
        }catch(error){
            console.warn('Monthly IT refresh after GPMP override failed:',error);
        }

        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
            detail:{
                formType:FORM_TYPE,
                period,
                rowKey,
                frequency:freq,
                periodKey,
                source:'monthly-admin-override'
            }
        }));
    }

    return result;
}

function getGpmpArticleDefinition(){
    const state=loadState();
    return{
        key:'monthly_it',
        title:'IT Equipment Maintenance Checklist (Monthly)',
        formType:FORM_TYPE,
        period:getSelectedDate(),
        articles:buildGpmpArticles(state)
    };
}
function getDefaultGpmpArticleDefinition(){
    return{
        key:'monthly_it',
        title:'IT Equipment Maintenance Checklist (Monthly)',
        formType:FORM_TYPE,
        period:getSelectedDate(),
        articles:buildGpmpArticles({})
    };
}
if (typeof window !== 'undefined' && !window.__itsmMonthlyDedicatedRefreshBound) {
    window.__itsmMonthlyDedicatedRefreshBound = true;
    const refreshMonthly = event => {
        if (event.detail?.source === 'it-occurrence-confirmed') return;
        const formType = event.detail?.formType || event.detail?.record?.formType;
        if (formType && formType !== FORM_TYPE) return;
        if (!document.querySelector('[data-monthly-fit-sheet]')) return;
        if (window.itPortal && (window.itPortal.getCurrentPage() !== 'maintenance' ||
            window.itPortal.getCurrentMaintenanceView() !== 'monthly')) return;
        const period = normalizeMonthPeriod(getSelectedDate());
        const changedPeriod = event.detail?.period || event.detail?.record?.period;
        if (changedPeriod && String(changedPeriod).slice(0, 4) !== period.slice(0, 4)) return;
        loadDate(period, currentMode, {force:true, rerender:true}).catch(error =>
            console.warn('IT Monthly refresh failed:', error));
    };
    window.addEventListener('itsm:maintenance-refresh', refreshMonthly);
    window.addEventListener('maintenancecloud:remote-record', refreshMonthly);
}

window.maintenanceCloud?.registerStructureConsumer?.(
    'monthly_it',
    () => monthlyPlan,
    reason => {
        if (reason === 'saved') return;
        window.setTimeout(() => {
            if (window.currentUser?.role === 'IT Personnel' &&
                (window.itPortal?.getCurrentPage() !== 'maintenance' ||
                    window.itPortal?.getCurrentMaintenanceView() !== 'monthly')) return;
            loadDate(getSelectedDate(), currentMode, {
                force: true, rerender: true
            }).catch(error => console.warn(
                '[IT Monthly] Structure refresh deferred:', error
            ));
        }, 1100);
    }
);

registerMonthlyStructureManager();

return {
    version:MODULE_VERSION,
    registerStructureManager:registerMonthlyStructureManager,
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
    getSelectedDate,
    normalizeMonthPeriod,
    fetchMonthlyRecordFromDatabase,
    renderDateRecordBar,
    applyGpmpStatusUpdate,
    getGpmpArticleDefinition,
    getFrequencyPeriodItems,
    getDefaultGpmpArticleDefinition,
    openFrequencyPeriodDrilldown,
    closeFrequencyPeriodDrilldown,
    cycleFrequencyPeriodStatus,
    updateFrequencyProgressButtons
};

})();






