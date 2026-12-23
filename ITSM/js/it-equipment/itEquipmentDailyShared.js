


window.itEquipmentDailyShared = (() => {
const FORM_TYPE = 'it_daily_monitoring';
const STRUCTURE_ROLE = 'structure';
const STRUCTURE_PERIOD = 'STRUCTURE';
const STRUCTURE_RECORD_ID = [FORM_TYPE, STRUCTURE_ROLE, STRUCTURE_PERIOD].join(':');
let currentDate = '';
let dailyFrequencyHistory = {};
let dailyFrequencyLoadedFor = '';
let dailyRecordLoadError = '';
let selectedDailyMonthKey = (() => {
const now = new Date();
return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
})();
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

function getMaintenanceStructureManager() {
    return window.maintenanceStructureManager || null;
}

function canManageDailyStructure() {
    const manager = getMaintenanceStructureManager();
    return currentMode === 'admin' &&
        typeof manager?.canManage === 'function' &&
        manager.canManage('it_daily');
}
const dailyPlan = [
    {
        article: 'IT / EQUIPMENT',
        components: [
            {
                name: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS',
                specifics: [
                    {
                        name: 'System Boot',
                        tasks: [
                            {
                                text: 'Boot system from a cold start. Monitor for errors and speed of entire boot process.'
                            }
                        ]
                    },
                    {
                        name: 'System Log-in',
                        tasks: [
                            {
                                text: 'Monitor for Errors. Monitor login script.'
                            }
                        ]
                    },
                    {
                        name: 'Computer Hardware Settings',
                        tasks: [
                            {
                                text: 'Verify Device Manager settings'
                            },
                            {
                                text: 'Check if BIOS up-to-date'
                            },
                            {
                                text: 'Check Health of Hard Disk (Check Disk, Scandisk and Defrag)'
                            },
                            {
                                text: 'Check DVD or CD/RW-drive firmware up-to-date'
                            },
                            {
                                text: 'Check Memory if it is O.K'
                            },
                            {
                                text: 'For Laptop: battery run-time is normal'
                            }
                        ]
                    },
                    {
                        name: 'Viruses, and malware',
                        tasks: [
                            {
                                text: 'Anti-virus installed'
                            },
                            {
                                text: 'Virus scan done (Clients, Local Area Connection)'
                            }
                        ]
                    },
                    {
                        name: 'Proper Software loads',
                        tasks: [
                            {
                                text: 'Required software is installed and operating'
                            }
                        ]
                    },
                    {
                        name: 'Clearance',
                        tasks: [
                            {
                                text: 'Unused software removed'
                            },
                            {
                                text: 'Temporary files removed'
                            },
                            {
                                text: 'Recycle Bin and caches emptied'
                            }
                        ]
                    },
                    {
                        name: 'Interiors, and cleaning',
                        tasks: [
                            {
                                text: 'Periphery devices clean'
                            },
                            {
                                text: 'Dust removed'
                            },
                            {
                                text: 'No loose parts'
                            },
                            {
                                text: 'Airflow is O.K.'
                            },
                            {
                                text: 'Cables unplugged and re-plugged'
                            },
                            {
                                text: 'Fans are operating'
                            }
                        ]
                    },
                    {
                        name: 'Security',
                        tasks: [
                            {
                                text: 'Change Password'
                            }
                        ]
                    }
                ]
            },
            {
                name: 'PERIPHERAL DEVICES',
                specifics: [
                    {
                        name: 'Mouse',
                        tasks: [
                            {
                                text: 'Check Functionality'
                            }
                        ]
                    },
                    {
                        name: 'Keyboard',
                        tasks: [
                            {
                                text: 'Check Functionality'
                            }
                        ]
                    },
                    {
                        name: 'Monitor',
                        tasks: [
                            {
                                text: 'Check Functionality'
                            }
                        ]
                    },
                    {
                        name: 'UPS',
                        tasks: [
                            {
                                text: 'Check Condition'
                            }
                        ]
                    },
                    {
                        name: 'Cleaning',
                        tasks: [
                            {
                                text: ''
                            },
                            { text: '• Dust removed' },
                            { text: '• Cables plugged properly' },
                            { text: '• No Loose Parts' }
                        ]
                    },
                    {
                        name: 'Printer',
                        tasks: [
                            { text: '' }
                        ]
                    },
                    {
                        name: 'Printing Output',
                        tasks: [
                            {
                                text: 'Check Print Output / Clean Nozzle and Alignment if needed'
                            }
                        ]
                    },
                    {
                        name: 'Cartridge / Toner / Ink',
                        tasks: [
                            {
                                text: 'Check Ink Level and Toner'
                            }
                        ]
                    }
                ]
            },
            {
                name: 'DATA BACK UP',
                specifics: [
                    {
                        name: '',
                        tasks: [
                            {
                                text: 'Do a Data Back Up (Flash Drive, NAS, External HDD)'
                            }
                        ]
                    }
                ]
            },
            {
                name: 'NETWORK CONNECTION',
                specifics: [
                    {
                        name: 'Network Settings',
                        tasks: [
                            { text: 'Verify the Following:' },
                            {
                                text: 'TCP/IP and/or IPX Settings are Correct'
                            },
                            {
                                text: 'Domain Name / Workgroup (If connected in a Domain)'
                            },
                            {
                                text: 'Security Settings'
                            },
                            {
                                text: 'Client Configurations'
                            },
                            {
                                text: 'Computer Name'
                            },
                            {
                                text: 'Check Internet Connection Speed (Do a Speed Test)'
                            }
                        ]
                    },
                    {
                        name: 'Browser / Proxy Settings',
                        tasks: [
                            {
                                text: 'Verify proper settings and operation'
                            }
                        ]
                    },
                    {
                        name: 'Network Components',
                        tasks: [
                            {
                                text: 'Check Router (Settings and Connections)'
                            },
                            {
                                text: 'Check Switch (Connection)'
                            },
                            {
                                text: 'Modem (Settings and Connections)'
                            },
                            {
                                text: 'Network Components Clean'
                            },
                            { text: '• Dust removed' },
                            { text: '• Cables plugged properly' }
                        ]
                    }
                ]
            }
        ]
    }
];
function escapeHtml(value='') {
    return String(value??'')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#039;');
}
function isStructureDeleted(item) {
    return !!(
        item &&
        typeof item === 'object' &&
        item.__deleted === true
    );
}

function getVisibleTasks(specific) {
    return (Array.isArray(specific?.tasks) ? specific.tasks : [])
        .map((task, taskIndex) => ({ task, taskIndex }))
        .filter(({ task }) => !isStructureDeleted(task));
}

function getVisibleSpecifics(component) {
    return (Array.isArray(component?.specifics) ? component.specifics : [])
        .map((specific, specificIndex) => ({ specific, specificIndex }))
        .filter(({ specific }) =>
            !isStructureDeleted(specific) &&
            getSpecificRowSpan(specific) > 0
        );
}

function getVisibleComponents(article) {
    return (Array.isArray(article?.components) ? article.components : [])
        .map((component, componentIndex) => ({ component, componentIndex }))
        .filter(({ component }) =>
            !isStructureDeleted(component) &&
            getComponentRowSpan(component) > 0
        );
}

function getSpecificRowSpan(specific) {
    return getVisibleTasks(specific).length;
}

function getComponentRowSpan(component) {
    return getVisibleSpecifics(component)
        .reduce((sum, { specific }) => sum + getSpecificRowSpan(specific), 0);
}

function getArticleRowSpan(article) {
    return getVisibleComponents(article)
        .reduce((sum, { component }) => sum + getComponentRowSpan(component), 0);
}

function cloneDailyPlanStructure(plan = dailyPlan) {
    try {
        return JSON.parse(JSON.stringify(Array.isArray(plan) ? plan : []));
    } catch (error) {
        console.warn('[IT Daily] Unable to clone maintenance structure:', error);
        return [];
    }
}

function replaceDailyPlanStructure(plan) {
    if (!Array.isArray(plan)) return false;
    dailyPlan.splice(0, dailyPlan.length, ...cloneDailyPlanStructure(plan));
    return true;
}

async function fetchStructureFromDatabase() {
    if (typeof api === 'undefined' || typeof api.get !== 'function') {
        return {
            success: false,
            found: false,
            error: 'Maintenance database API is unavailable.'
        };
    }

    const params = [
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        `&role=${encodeURIComponent(STRUCTURE_ROLE)}`,
        `&period=${encodeURIComponent(STRUCTURE_PERIOD)}`,
        `&recordId=${encodeURIComponent(STRUCTURE_RECORD_ID)}`,
        '&fresh=1',
        `&_=${Date.now()}`
    ].join('');

    return api.get('getMaintenanceForm', params, { timeoutMs: 10000 });
}

async function hydrateStructureFromDatabase() {
    try {
        const result = await fetchStructureFromDatabase();

        if (
            !result?.success ||
            !result?.found ||
            !result?.data ||
            typeof result.data !== 'object'
        ) {
            return false;
        }

        const raw =
            result.data?.data &&
            typeof result.data.data === 'object' &&
            !Array.isArray(result.data.data)
                ? result.data.data
                : result.data;

        const plan =
            Array.isArray(raw?.plan)
                ? raw.plan
                : (
                    Array.isArray(raw?.structure)
                        ? raw.structure
                        : (
                            Array.isArray(raw)
                                ? raw
                                : null
                        )
                );

        if (!Array.isArray(plan)) return false;

        replaceDailyPlanStructure(plan);

        console.info('[IT Daily] Maintenance structure hydrated from database', {
            recordId: STRUCTURE_RECORD_ID,
            articles: dailyPlan.length
        });

        return true;
    } catch (error) {
        console.warn(
            '[IT Daily] Maintenance structure load failed; using bundled structure:',
            error
        );
        return false;
    }
}

async function persistStructureToDatabase(context = {}) {
    if (typeof api === 'undefined' || typeof api.post !== 'function') {
        throw new Error('Maintenance database API is unavailable.');
    }

    const plan =
        cloneDailyPlanStructure(
            Array.isArray(context?.plan)
                ? context.plan
                : dailyPlan
        );

    const savedBy =
        getCurrentSaverName() ||
        currentSavedBy ||
        'System User';

    const savedAt = new Date().toISOString();

    const result = await api.post(
        'saveMaintenanceForm',
        {
            form_type: FORM_TYPE,
            formType: FORM_TYPE,
            form_name: 'IT Daily Maintenance Structure',
            formName: 'IT Daily Maintenance Structure',
            role: STRUCTURE_ROLE,
            period: STRUCTURE_PERIOD,
            recordId: STRUCTURE_RECORD_ID,
            saved_by: savedBy,
            savedBy,
            data: {
                plan,
                __structure_meta: {
                    savedBy,
                    savedAt,
                    action: String(context?.action || ''),
                    planId: String(context?.planId || 'it_daily')
                }
            }
        }
    );

    if (!result?.success) {
        throw new Error(
            result?.error ||
            result?.message ||
            'Unable to save the IT Daily maintenance structure.'
        );
    }

    replaceDailyPlanStructure(plan);
    return result;
}

function renderGeneralStructureActions(articleIndex, componentIndex) {
    const manager = getMaintenanceStructureManager();
    if (!canManageDailyStructure() ||
        typeof manager?.renderInlineComponentActions !== 'function') {
        return '';
    }

    return manager.renderInlineComponentActions(
        'it_daily',
        { articleIndex, componentIndex },
        { showAddSpecific: true, showAddTask: false }
    );
}

function renderSpecificStructureActions(
    articleIndex,
    componentIndex,
    specificIndex
) {
    const manager =
        getMaintenanceStructureManager();

    if (
        !canManageDailyStructure() ||
        !manager
    ) {
        return '';
    }

    const canEdit =
        typeof manager.openEditDialog === 'function';

    const canAddTask =
        typeof manager.openQuickTaskDialog === 'function';

    const canDelete =
        typeof manager.deleteInlineItem === 'function';

    if (
        !canEdit &&
        !canAddTask &&
        !canDelete
    ) {
        return '';
    }

    return `
        <span class="msm-inline-structure-actions no-print"
              style="display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;white-space:nowrap;">
            ${canEdit ? `
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit specific component"
                        onclick="maintenanceStructureManager.openEditDialog('it_daily',{type:'specific',articleIndex:${Number(articleIndex)},componentIndex:${Number(componentIndex)},specificIndex:${Number(specificIndex)}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
            ` : ''}
            ${canAddTask ? `
                <button type="button"
                        class="msm-inline-task-button"
                        title="Add task to this specific component"
                        onclick="maintenanceStructureManager.openQuickTaskDialog('it_daily',{articleIndex:${Number(articleIndex)},componentIndex:${Number(componentIndex)},specificIndex:${Number(specificIndex)}})">
                    <i class="fa-solid fa-plus"></i>
                    Task
                </button>
            ` : ''}
            ${canDelete ? `
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete specific component"
                        onclick="maintenanceStructureManager.deleteInlineItem('it_daily',{type:'specific',articleIndex:${Number(articleIndex)},componentIndex:${Number(componentIndex)},specificIndex:${Number(specificIndex)}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            ` : ''}
        </span>
    `;
}

function renderTaskStructureActions(
    articleIndex,
    componentIndex,
    specificIndex,
    taskIndex
) {
    const manager =
        getMaintenanceStructureManager();

    if (
        !canManageDailyStructure() ||
        !manager ||
        typeof manager.renderInlineTaskActions !== 'function'
    ) {
        return '';
    }

    return manager.renderInlineTaskActions(
        'it_daily',
        {
            articleIndex,
            componentIndex,
            specificIndex,
            taskIndex
        }
    );
}

function renderArticleStructureActions(
    articleIndex
) {
    const manager =
        getMaintenanceStructureManager();

    if (
        !canManageDailyStructure() ||
        !manager
    ) {
        return '';
    }

    if (
        typeof manager.renderInlineArticleActions === 'function'
    ) {
        return manager.renderInlineArticleActions(
            'it_daily',
            {
                articleIndex
            }
        );
    }

    // Compatibility fallback for an older cached global manager.
    const canEdit =
        typeof manager.openEditDialog === 'function';

    const canAddGeneral =
        typeof manager.openQuickAddDialog === 'function';

    const canDelete =
        typeof manager.deleteInlineItem === 'function';

    if (
        !canEdit &&
        !canAddGeneral &&
        !canDelete
    ) {
        return '';
    }

    return `
        <span class="msm-inline-structure-actions no-print"
              style="display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;">
            ${canEdit ? `
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit article"
                        onclick="maintenanceStructureManager.openEditDialog('it_daily',{type:'article',articleIndex:${Number(articleIndex)}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
            ` : ''}
            ${canAddGeneral ? `
                <button type="button"
                        class="msm-inline-task-button"
                        title="Add general component"
                        onclick="maintenanceStructureManager.openQuickAddDialog('it_daily','general',{articleIndex:${Number(articleIndex)}})">
                    <i class="fa-solid fa-plus"></i>
                    General
                </button>
            ` : ''}
            ${canDelete ? `
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete article"
                        onclick="maintenanceStructureManager.deleteInlineItem('it_daily',{type:'article',articleIndex:${Number(articleIndex)}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            ` : ''}
        </span>
    `;
}

function getLocalISODate(date = new Date()) {
    const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return localDate.toISOString().split('T')[0];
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
    recordMemoryCache.forEach((value, key) => { records[key] = value; });
    return records;
}
function getCachedRecord(date) {
    return recordMemoryCache.get(String(date || '').trim()) || null;
}
function removeCachedRecord(date) {
    recordMemoryCache.delete(String(date || '').trim());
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
function getDailyCalendarYearMonth(){
    const match=String(selectedDailyMonthKey||'').match(/^(\d{4})-(\d{2})$/);
    if(match)return{year:Number(match[1]),month:Number(match[2])-1};
    const now=new Date();
    return{year:now.getFullYear(),month:now.getMonth()};
}
function setDailyCalendarPeriod(yearValue,monthValue,mode=currentMode){
    const year=Number(yearValue);
    const month=Number(monthValue);
    if(!Number.isInteger(year)||year<2020||year>2100)return false;
    if(!Number.isInteger(month)||month<0||month>11)return false;
    selectedDailyMonthKey=`${year}-${String(month+1).padStart(2,'0')}`;
    currentMode=mode==='user'?'user':'admin';
    dailyFrequencyHistory = {};
    dailyFrequencyLoadedFor = '';
    dailyRecordLoadError = '';
    rerenderCurrentForm(currentMode);
    window.requestAnimationFrame(()=>{
        hydrateDailyProgressButtons({force:true});
        void loadDate(getSelectedDate(), currentMode);
        const dialog=document.getElementById('daily-month-drilldown-dialog');
        if(dialog?.open){
            const rowKey=String(dialog.dataset.dailyMonthRowKey||'').trim();
            const editable=dialog.dataset.dailyMonthEditable==='1';
            if(rowKey)openDailyMonthDrilldown(rowKey,editable);
        }
    });
    return true;
}
function renderDateRecordBar() {
    const {year,month}=getDailyCalendarYearMonth();
    const now=new Date();
    const startYear=Math.min(now.getFullYear()-3,year-1);
    const years=Array.from({length:8},(_,i)=>startYear+i)
        .map(value=>`<option value="${value}" ${value===year?'selected':''}>${value}</option>`).join('');
    const monthLabels=['January','February','March','April','May','June','July','August','September','October','November','December'];
    const months=monthLabels.map((label,index)=>`<option value="${index}" ${index===month?'selected':''}>${label}</option>`).join('');
    return `
        <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
            <div class="flex flex-col gap-3 bg-slate-50/70 p-4 md:flex-row md:items-end md:justify-between">
                <div>
                    <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Daily Calendar Period</p>
                    <p class="mt-1 text-xs text-slate-500">Select only the month and year. The day comes directly from the real calendar cell you click.</p>
                    <p id="daily-monitoring-record-status" role="status" class="mt-1 text-xs ${dailyRecordLoadError ? 'text-red-600' : 'text-slate-500'}">${escapeHtml(dailyRecordLoadError)}</p>
                </div>
                <div class="grid grid-cols-2 gap-2 sm:min-w-[330px]">
                    <label class="block">
                        <span class="mb-1 block text-[9px] font-black uppercase tracking-wide text-slate-400">Year</span>
                        <select id="daily-calendar-year"
                                onchange="itEquipmentDailyShared.setDailyCalendarPeriod(this.value, document.getElementById('daily-calendar-month').value, '${currentMode}')"
                                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">${years}</select>
                    </label>
                    <label class="block">
                        <span class="mb-1 block text-[9px] font-black uppercase tracking-wide text-slate-400">Month</span>
                        <select id="daily-calendar-month"
                                onchange="itEquipmentDailyShared.setDailyCalendarPeriod(document.getElementById('daily-calendar-year').value, this.value, '${currentMode}')"
                                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">${months}</select>
                    </label>
                </div>
            </div>
        </section>
    `;
}
function rerenderCurrentForm(mode=currentMode){
    if (window.currentUser?.role === 'IT Personnel' &&
        (window.itPortal?.getCurrentPage() !== 'maintenance' ||
            window.itPortal?.getCurrentMaintenanceView() !== 'daily')) return false;
    const normalizedMode=mode==='user'?'user':'admin';
    const container=normalizedMode==='user'
        ? document.getElementById('user-maintenance-mount-point')
        : document.getElementById('maintenance-form-display');
    if(!container)return false;
    const selector=normalizedMode==='user'
        ? document.getElementById('user-maintenance-selector')
        : document.getElementById('form-selector');
    const expected=normalizedMode==='user'?'itdaily':'it_daily';
    if(selector&&selector.value!==expected)return false;
    container.innerHTML=render(normalizedMode,{skipInitialize:true});
    window.requestAnimationFrame(()=>{
        syncAllStatuses();
        bindScreenFit();
        fitScreenForm();
        updateDailyProgressButtons();
        updateFrequencyProgressButtons();
    });
    return true;
}
function withTimeout(promise, timeoutMs = 12000) {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            window.setTimeout(() => {
                reject(new Error('Daily Monitoring database request timed out.'));
            }, timeoutMs);
        })
    ]);
}
async function fetchDailyRecordFromDatabase(period){
    const role='shared';
    const recordId=[FORM_TYPE,role,period].join(':');
    if(typeof api==='undefined'||typeof api.get!=='function'){
        return{success:false,found:false,error:'Maintenance database API is unavailable.'};
    }
    const params=[
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        `&role=${encodeURIComponent(role)}`,
        `&period=${encodeURIComponent(period)}`,
        `&recordId=${encodeURIComponent(recordId)}`,
        '&fresh=1',
        `&_=${Date.now()}`
    ].join('');
    return api.get('getMaintenanceForm', params, { timeoutMs: 10000 });
}
async function loadDate(date, mode = currentMode, options = {}) {
    const period = String(date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
    currentMode = mode === 'user' ? 'user' : 'admin';
    saveSelectedDate(period);
    const sequence = ++loadSequence;
    const month = getDailyMonthKey();
    dailyRecordLoadError = '';
    const status = document.getElementById('daily-monitoring-record-status');
    if (status) {
        status.textContent = 'Loading record from database...';
        status.classList.remove('text-red-600', 'text-emerald-700');
        status.classList.add('text-slate-500');
    }
    let loadedState = null;
    let found = false;
    let lastUpdated = '';
    let savedBy = '';
    let loadError = '';
    try {
        const [result, history] = await Promise.all([
            fetchDailyRecordFromDatabase(period),
            window.maintenanceCloud.getITPlanFrequencyRecords(FORM_TYPE, month)
        ]);
        if (sequence !== loadSequence) return;
        dailyFrequencyHistory = window.maintenanceCloud.getITPlanOccurrences([...(history.records || []), result], month);
        if (!history.success) loadError = history.error || history.message || 'Unable to load earlier maintenance marks.';
        if (
            result?.success &&
            result?.found &&
            result?.data &&
            typeof result.data === 'object'
        ) {
            const rawData=result.data;
            loadedState=rawData?.data&&typeof rawData.data==='object'&&!Array.isArray(rawData.data)?rawData.data:rawData;
            found = true;
            lastUpdated =
                result.lastUpdated ||
                result.updated_at ||
                result.updatedAt ||
                '';
            savedBy=getSavedByFromRecord(result,loadedState);
            try{
                window.dispatchEvent(new CustomEvent('itsm:daily-record-loaded',{
                    detail:{mode:currentMode,period,recordId:result.recordId||'',source:result.source||result.matchStrategy||'database'}
                }));
            }catch(error){}
        } else if(result?.success&&!result?.found){
            removeCachedRecord(period);
            loadedState=null;
            found=false;
            lastUpdated='';
            savedBy='';
        }else{
            loadError =
                result?.error ||
                result?.message ||
                'The database did not return a valid Daily Monitoring response.';
        }
    } catch (error) {
        if (sequence !== loadSequence) return;
        console.error('Daily Monitoring database load failed:', error);
        loadError = error?.message || 'Unable to load Daily Monitoring from the database.';
    }
    /*
     * DATABASE-ONLY POLICY:
     * Never hydrate a Daily Monitoring record from an in-memory fallback
     * when the database request fails. A failed or missing database read
     * must not resurrect an old ✓ / X from a previous browser state.
     */
    if (loadedState) {
        saveState(loadedState);
        setCachedRecord(period, loadedState, lastUpdated, savedBy);
    } else {
        clearCurrentState();
    }
    currentRecordFound = found;
    currentLastUpdated = lastUpdated;
    currentSavedBy = savedBy;
    dailyRecordLoadError = loadError;
    dailyFrequencyLoadedFor = loadError ? '' : month + ':' + period;
    if (sequence !== loadSequence) return;
    if (options.rerender !== false) rerenderCurrentForm(currentMode);
    // The IT portal renders its own table, but the open dialog still needs the loaded marks.
    const dialog = document.getElementById('daily-frequency-period-dialog');
    if (dialog?.open && dialog.dataset.frequencyRow) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, dialog.dataset.frequencyCode,
            dialog.dataset.frequencyEditable === '1');
    }
    /*
     * renderCurrentForm recreates the status node, so update the newly
     * rendered node after hydration. This also guarantees the UI never
     * remains permanently on "Loading record from database...".
     */
    window.requestAnimationFrame(() => {
        if (sequence !== loadSequence) return;
        const refreshedStatus = document.getElementById('daily-monitoring-record-status');
        if (!refreshedStatus) return;
        refreshedStatus.classList.remove(
            'text-red-600',
            'text-emerald-700',
            'text-slate-500'
        );
        if (found && !loadError) {
            refreshedStatus.textContent =
                formatRecordStatusLine(lastUpdated, savedBy);
            refreshedStatus.classList.add('text-slate-700');
            return;
        }
        if (loadError) {
            refreshedStatus.textContent = loadError === 'Request timed out.'
                ? 'The database did not respond in time. Refresh the plan to try again.'
                : loadError;
            refreshedStatus.classList.add('text-red-600');
            return;
        }
        refreshedStatus.textContent = 'No saved record for this date';
        refreshedStatus.classList.add('text-slate-500');
    });
}
function initialize(mode = currentMode) {
    currentMode = mode === 'user' ? 'user' : 'admin';
    // No manual day selection. The legacy form state follows today's date,
    // while the Daily calendar uses selectedDailyMonthKey and each clicked
    // calendar cell supplies its own exact YYYY-MM-DD database period.
    if(!currentDate)currentDate=getLocalISODate();

    window.setTimeout(async () => {
        await hydrateStructureFromDatabase();
        void hydrateDailyProgressButtons({force:true});
        await loadDate(
            currentDate,
            currentMode,
            { force: true, rerender: true }
        );
    }, 0);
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
        // CP is a separate field and must be U (User) or I (IT Focal).
        if (/(dCp|wCp|mCp|aCp)$/.test(key)) {
            if (typeof value === 'string') {
                const normalized = value.trim().toUpperCase();
                normalizedState[key] = normalized === 'I'
                    ? 'I'
                    : (normalized === 'U' ? 'U' : '');
            } else if (value === true) {
                normalizedState[key] = 'U';
            } else {
                normalizedState[key] = '';
            }
            return;
        }
        // Monitoring/status cells are separate from CP.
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
    document.querySelectorAll('[data-itsm-daily-key]').forEach((element) => {
        if (editableOnly && element.dataset.itsmDailyEditable !== '1') return;
        const key = element.dataset.itsmDailyKey;
        if (!key) return;
        if(element.isContentEditable){
            state[key]=String(element.innerText||'').trim();
        }else{
            state[key]=element.type==='checkbox'?element.checked:element.value;
        }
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

function isDailyOccurrenceFlatKey(key) {
    return /(^|:)(d|w|m|q|s|a)$/i.test(String(key || ''));
}

function preserveFreshOccurrenceState(localState, freshState) {
    const local = normalizeLoadedState(localState);
    const fresh = normalizeLoadedState(freshState);

    /*
     * A whole-form save is used for CP/signatories/admin text edits.
     * It must NEVER be allowed to replace the latest occurrence state.
     * Start from the latest DB state, apply local non-occurrence edits,
     * then restore DB-owned occurrence fields.
     */
    const merged = normalizeLoadedState({
        ...fresh,
        ...local
    });

    Object.keys(fresh).forEach((key) => {
        if (isDailyOccurrenceFlatKey(key)) {
            merged[key] = fresh[key];
        }
    });

    if (
        fresh.__frequencyPeriods &&
        typeof fresh.__frequencyPeriods === 'object' &&
        !Array.isArray(fresh.__frequencyPeriods)
    ) {
        merged.__frequencyPeriods =
            JSON.parse(JSON.stringify(fresh.__frequencyPeriods));
    } else {
        delete merged.__frequencyPeriods;
    }

    return merged;
}

async function prepareSafeWholeSaveState(localState, period) {
    /*
     * Fetch immediately before every whole-record save. This prevents an
     * already-open User/Admin tab from submitting an older occurrence
     * snapshot after the other side changed ✓ / X.
     */
    try {
        const result = await fetchDailyRecordFromDatabase(period);

        if (
            result?.success &&
            result?.found &&
            result?.data &&
            typeof result.data === 'object'
        ) {
            const raw = result.data;
            const fresh =
                raw?.data &&
                typeof raw.data === 'object' &&
                !Array.isArray(raw.data)
                    ? raw.data
                    : raw;

            return preserveFreshOccurrenceState(
                localState,
                fresh
            );
        }

        if (result?.success && !result?.found) {
            return normalizeLoadedState(localState);
        }

        throw new Error(
            result?.error ||
            result?.message ||
            'Unable to read the latest Daily record before save.'
        );
    } catch (error) {
        console.error(
            'Daily safe-save preflight failed:',
            error
        );

        /*
         * Fail closed. Sending a whole stale record is more dangerous than
         * postponing a CP/signatory/text autosave.
         */
        throw new Error(
            'Latest Daily record could not be verified. Save was cancelled to prevent overwriting newer User/Admin maintenance statuses.'
        );
    }
}

async function rehydrateExactDailyRecord(period) {
    const result = await fetchDailyRecordFromDatabase(period);

    if (
        !result?.success ||
        !result?.found ||
        !result?.data ||
        typeof result.data !== 'object'
    ) {
        return null;
    }

    const raw = result.data;
    const fresh =
        raw?.data &&
        typeof raw.data === 'object' &&
        !Array.isArray(raw.data)
            ? raw.data
            : raw;

    const normalized = normalizeLoadedState(fresh);
    const savedAt =
        result.lastUpdated ||
        result.updated_at ||
        result.updatedAt ||
        new Date().toISOString();
    const savedBy =
        getSavedByFromRecord(result, normalized) ||
        currentSavedBy ||
        '';

    setCachedRecord(
        period,
        normalized,
        savedAt,
        savedBy
    );

    if (period === getSelectedDate()) {
        saveState(normalized);
        currentRecordFound = true;
        currentLastUpdated = savedAt;
        currentSavedBy = savedBy;
    }

    return {
        state: normalized,
        lastUpdated: savedAt,
        savedBy
    };
}

function renderTextCell(text, editable, minHeight = 34) {
    const safeText = text || '';
    const resizeJs = "this.style.height='auto';this.style.height=this.scrollHeight+'px';";
    const baseClass = editable
        ? 'w-full bg-transparent outline-none resize-none text-[10px] leading-tight focus:bg-yellow-100 overflow-hidden'
        : 'w-full bg-transparent outline-none resize-none text-[10px] leading-tight text-slate-600 cursor-not-allowed overflow-hidden';
    return `<textarea ${editable ? '' : 'readonly'} class="${baseClass}" style="min-height:${minHeight}px;" oninput="${resizeJs}" onfocus="${resizeJs}">${safeText}</textarea>`;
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
    const normalized = normalizeStatusValue(value);
    if (normalized === 'checked') return '✓';
    if (normalized === 'x') return 'X';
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

        if (specific === 'CARTRIDGE / TONER / INK') {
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
    let dialog = document.getElementById('daily-check-all-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'daily-check-all-dialog';
    dialog.className = 'daily-check-all-dialog';
    dialog.innerHTML = `
        <form method="dialog" class="daily-check-all-panel">
            <div class="daily-check-all-icon" aria-hidden="true">
                <i class="fa-solid fa-check-double"></i>
            </div>
            <div class="daily-check-all-content">
                <h3>Check this maintenance section?</h3>
                <p id="daily-check-all-message">
                    Do you want to check all applicable columns in this maintenance section?
                </p>
                <div class="daily-check-all-actions">
                    <button type="button"
                            class="daily-check-all-no"
                            data-daily-check-all="no">
                        No, Check Only This
                    </button>
                    <button type="button"
                            class="daily-check-all-yes"
                            data-daily-check-all="yes">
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
    const message = dialog.querySelector('#daily-check-all-message');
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
            const button = event.target.closest('[data-daily-check-all]');
            if (!button) return;
            finish(button.dataset.dailyCheckAll === 'yes');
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
            `.daily-status-cell.daily-status-editable[data-daily-bulk-group="${groupKey}"]`
        )
    );
}

function checkAllStatusCellsInGroup(groupKey) {
    if (!groupKey) return 0;

    const cells = getEditableStatusCellsInGroup(groupKey);
    let changed = 0;

    bulkStatusChangeInProgress = true;
    try {
        cells.forEach((cell) => {
            const input = cell.querySelector('.daily-status-value');
            if (!input) return;

            // Preserve existing X values. Check All only fills blank cells.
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
    const editableClass = editable ? 'daily-status-editable' : 'daily-status-locked';
    const clickHandler = editable
        ? `onclick="itEquipmentDailyShared.cycleStatus(this)"`
        : '';
    const bulkGroupAttr = bulkGroup?.key
        ? `data-daily-bulk-group="${escapeHtml(bulkGroup.key)}" data-daily-bulk-label="${escapeHtml(bulkGroup.label)}"`
        : '';
    return `
        <div class="daily-status-cell ${editableClass}" ${clickHandler} ${bulkGroupAttr}
             title="${editable ? 'Click to cycle: blank → ✓ → X → blank' : ''}">
            <input type="hidden"
                   class="daily-status-value"
                   value="${status}"
                   data-itsm-daily-key="${stateKey}"
                   ${editable ? 'data-itsm-daily-editable="1"' : ''}
                   onchange="itEquipmentDailyShared.scheduleAutoSave()">
            <span class="daily-status-symbol ${status === 'x' ? 'is-x' : ''}"
                  aria-hidden="true">${getStatusSymbol(status)}</span>
        </div>
    `;
}
async function cycleStatus(wrapper) {
    if (!wrapper || wrapper.classList.contains('daily-status-locked')) return;
    const input = wrapper.querySelector('.daily-status-value');
    if (!input) return;

    const current = normalizeStatusValue(input.value);

    /*
     * Check All is offered only for the first blank → ✓ action in an
     * applicable maintenance group. Existing ✓ → X → blank behavior remains
     * exactly the same and bulk changes never recursively reopen the dialog.
     */
    if (current === '' && !bulkStatusChangeInProgress) {
        const groupKey = String(wrapper.dataset.dailyBulkGroup || '').trim();
        const groupLabel = String(wrapper.dataset.dailyBulkLabel || '').trim();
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

    const next = current === '' ? 'checked' : (current === 'checked' ? 'x' : '');
    input.value = next;
    syncStatus(wrapper);
    scheduleAutoSave();
}
function syncStatus(wrapper) {
    if (!wrapper) return;
    const input = wrapper.querySelector('.daily-status-value');
    const symbol = wrapper.querySelector('.daily-status-symbol');
    const status = normalizeStatusValue(input?.value || '');
    if (input) input.value = status;
    if (symbol) {
        symbol.textContent = getStatusSymbol(status);
        symbol.classList.toggle('is-x', status === 'x');
    }
    wrapper.classList.toggle('is-checked', status === 'checked');
    wrapper.classList.toggle('is-x', status === 'x');
}
function syncAllStatuses() {
    document.querySelectorAll('.daily-status-cell').forEach(syncStatus);
}
function normalizeCpValue(value) {
    const normalized = String(value || '').trim().toUpperCase();
    if (normalized === 'U') return 'U';
    if (normalized === 'I') return 'I';
    return '';
}
function renderCpCell(value, editable, stateKey, userMode=false) {
    const cpValue = normalizeCpValue(value);
    if (editable && userMode) {
        if (cpValue === 'I') {
            return `
                <div class="daily-cp-readonly">
                    I
                    <input type="hidden"
                           value="I"
                           data-itsm-daily-key="${stateKey}">
                </div>
            `;
        }
        return `
            <div class="daily-cp-user-toggle"
                 style="width:100%;min-height:34px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;font-size:11px;font-weight:800;color:#1d4ed8;"
                 onclick="itEquipmentDailyShared.cycleCp(this)"
                 title="Click to mark U; click again to clear">
                <input type="hidden"
                       class="daily-cp-value"
                       value="${cpValue === 'U' ? 'U' : ''}"
                       data-itsm-daily-key="${stateKey}"
                       data-itsm-daily-editable="1">
                <span class="daily-cp-symbol" aria-hidden="true">${cpValue === 'U' ? 'U' : ''}</span>
            </div>
        `;
    }
    if (editable) {
        return `
            <select class="daily-cp-select"
                    data-itsm-daily-key="${stateKey}"
                    data-itsm-daily-editable="1"
                    aria-label="Concerned Person" onchange="itEquipmentDailyShared.scheduleAutoSave()">
                <option value="" ${cpValue === '' ? 'selected' : ''}>—</option>
                <option value="U" ${cpValue === 'U' ? 'selected' : ''}>U</option>
                <option value="I" ${cpValue === 'I' ? 'selected' : ''}>I</option>
            </select>
        `;
    }
    return `
        <div class="daily-cp-readonly">
            ${cpValue || ''}
            <input type="hidden"
                   value="${cpValue}"
                   data-itsm-daily-key="${stateKey}" onchange="itEquipmentDailyShared.scheduleAutoSave()">
        </div>
    `;
}

function cycleCp(cell) {
    if (!cell) return;
    const input = cell.querySelector('.daily-cp-value');
    const symbol = cell.querySelector('.daily-cp-symbol');
    if (!input) return;
    const current = normalizeCpValue(input.value);
    input.value = current === 'U' ? '' : 'U';
    if (symbol) symbol.textContent = input.value;
    scheduleAutoSave();
}
const dailyMonthMonitorCache = new Map();
let dailyMonthMonitorLoadToken = 0;
let loadedDailyMonth = '';

/*
 * DATABASE-AUTHORITATIVE MONTH RESET
 * Clears every session-only Daily cache entry for a selected month before
 * a fresh dedicated IT Daily database query. This prevents deleted/obsolete dated
 * records from remaining visible after the database has shrunk.
 */
function clearDailyMonthMemory(monthKey) {
    const month = String(monthKey || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    dailyMonthMonitorCache.delete(month);
    if (loadedDailyMonth === month) loadedDailyMonth = '';

    Array.from(recordMemoryCache.keys()).forEach(period => {
        if (String(period || '').startsWith(`${month}-`)) {
            recordMemoryCache.delete(period);
        }
    });
}

function getDailyMonthKey() {
    const value=String(selectedDailyMonthKey||'').trim();
    if(/^\d{4}-\d{2}$/.test(value))return value;
    const now = new Date();
    selectedDailyMonthKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    return selectedDailyMonthKey;
}

function getDailyMonthDates(monthKey = getDailyMonthKey()) {
    const match = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return [];
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const days = new Date(year, monthIndex + 1, 0).getDate();
    return Array.from({length: days}, (_, index) => {
        const day = index + 1;
        const date = new Date(year, monthIndex, day);
        const dow = date.getDay();
        const iso = `${year}-${String(monthIndex+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        return {
            date: iso,
            day,
            dow,
            weekday: date.toLocaleDateString('en-PH',{weekday:'short'}),
            // Existing Daily monitoring convention: Friday-Sunday are not applicable.
            locked: dow === 0 || dow === 5 || dow === 6
        };
    });
}

function getStateFromDailyRecordResult(result) {
    if (!result || !result.success || !result.found || !result.data || typeof result.data !== 'object') return null;
    const raw = result.data;
    const state = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;
    return normalizeLoadedState(state);
}

async function loadDailyMonthRecords(monthKey = getDailyMonthKey(), options = {}) {
    const force = options.force === true;
    if (!/^\d{4}-\d{2}$/.test(String(monthKey || ''))) return {};

    if (!force && loadedDailyMonth === monthKey && dailyMonthMonitorCache.has(monthKey)) {
        return dailyMonthMonitorCache.get(monthKey);
    }

    const token = ++dailyMonthMonitorLoadToken;

    try {
        const getter =
            typeof api !== 'undefined' && typeof api.getSilent === 'function'
                ? api.getSilent.bind(api)
                : (
                    typeof api !== 'undefined' && typeof api.get === 'function'
                        ? api.get.bind(api)
                        : null
                );

        if (!getter) {
            throw new Error('IT Daily database API is unavailable.');
        }

        // All portals read the same period slice of the IT_Daily_Monitoring collection.
        const result = await withTimeout(
            getter(
                'getMaintenanceForms',
                `&formType=${encodeURIComponent(FORM_TYPE)}` +
                `&role=${encodeURIComponent('shared')}` +
                `&periodPrefix=${encodeURIComponent(monthKey + '-')}` +
                `&fresh=1&_=${Date.now()}`
            ),
            15000
        );

        if (token !== dailyMonthMonitorLoadToken) return null;

        if (!result?.success || !Array.isArray(result.records)) {
            throw new Error(
                result?.error ||
                result?.message ||
                'Daily month records could not be loaded.'
            );
        }

        const records = {};

        result.records.forEach(record => {
            const formType = String(record?.formType || record?.form_type || '').trim();
            const role = String(record?.role || 'shared').trim().toLowerCase();
            const period = String(record?.period || '').trim();

            if (formType !== FORM_TYPE) return;
            if (role !== 'shared') return;
            if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
            if (!period.startsWith(`${monthKey}-`)) return;

            const raw = record?.data ?? record?.formData ?? record?.form_data ?? {};
            const state =
                raw?.data &&
                typeof raw.data === 'object' &&
                !Array.isArray(raw.data)
                    ? raw.data
                    : raw;

            if (!state || typeof state !== 'object' || Array.isArray(state)) return;

            const normalized = normalizeDailyDatedStatus(state, period);

            records[period] = normalized;

        });

        // Opening another task while a save is in flight must keep its sibling marks.
        for (const { date } of getDailyMonthDates(monthKey)) {
            for (const edit of api.pendingMaintenanceOccurrences(FORM_TYPE, date)) {
                if (edit.frequency !== 'd') continue;
                records[date] = { ...records[date], [edit.rowKey + ':d']: edit.status };
            }
        }
        // Swap only after a successful read. An empty result really does clear this month.
        clearDailyMonthMemory(monthKey);
        for (const record of result.records) {
            const period = record.period;
            if (records[period]) setCachedRecord(period, records[period],
                record.lastUpdated || record.last_updated || '', getSavedByFromRecord(record, records[period]));
        }
        dailyMonthMonitorCache.set(monthKey, records);
        loadedDailyMonth = monthKey;

        console.info('[IT Daily] Daily records synchronized', {
            month: monthKey,
            formType: FORM_TYPE,
            sheetRoute: 'IT_Daily_Monitoring',
            databaseRecords: Object.keys(records).length,
            periods: Object.keys(records).sort()
        });

        return records;
    } catch (error) {
        if (token !== dailyMonthMonitorLoadToken) return null;
        console.error('Daily maintenance month load failed:', error);
        throw error;
    }
}

function normalizeDailyDatedStatus(data, period) {
    const state = normalizeLoadedState(data);
    for (const [row, frequencies] of Object.entries(state.__frequencyPeriods || {})) {
        if (Object.hasOwn(frequencies?.d || {}, period)) state[row + ':d'] = frequencies.d[period];
    }
    return state;
}

function calculateDailyTaskMonthSummary(rowKey, monthKey = getDailyMonthKey(), records = null) {
    const dates = getDailyMonthDates(monthKey);
    const source = records || dailyMonthMonitorCache.get(monthKey) || {};
    const today = window.maintenanceCloud.getITPlanToday();
    let required = 0;
    let completed = 0;
    let failed = 0;
    let pending = 0;
    let upcoming = 0;

    dates.forEach(item => {
        if (item.locked) return;
        if (item.date > today) {
            upcoming += 1;
            return;
        }
        required += 1;
        const state = source[item.date];
        const status = normalizeStatusValue(state?.[`${rowKey}:d`]);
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

function dailySummaryTone(summary) {
    if (!summary || !summary.required) return 'daily-progress-neutral';
    if (summary.failed > 0) return 'daily-progress-danger';
    if (summary.pending > 0) return 'daily-progress-warning';
    return 'daily-progress-success';
}

const DAILY_COMPACT_HIDDEN = 'data-daily-compact-hidden hidden';

function renderDailyProgressLabels(code, periodLabel, summary, compact) {
    const hide = compact ? DAILY_COMPACT_HIDDEN : '';
    const count = summary ? (summary.required ? summary.completed + '/' + summary.required : '0/0') : 'Open';
    const printPercent = summary?.required ? summary.percent + '%' : periodLabel;
    const visiblePercent = compact && !summary?.required ? (summary ? '\u2014' : '\u2026') : printPercent;
    return `
        <span class="daily-progress-code" ${hide}>${code}</span>
        <span class="daily-progress-count" ${hide}>${count}</span>
        <span class="daily-progress-percent" data-daily-print-percent="${escapeHtml(printPercent)}">${visiblePercent}</span>
    `;
}

function updateDailyProgressLabel(button, summary, noDueLabel) {
    const compact = button.hasAttribute('data-daily-progress-compact');
    const count = button.querySelector('.daily-progress-count');
    const percent = button.querySelector('.daily-progress-percent');
    if (count) count.textContent = summary.required ? summary.completed + '/' + summary.required : '0/0';
    if (percent) {
        const printPercent = summary.required ? summary.percent + '%' : noDueLabel;
        percent.dataset.dailyPrintPercent = printPercent;
        percent.textContent = compact && !summary.required ? '\u2014' : printPercent;
    }
    if (compact) {
        button.setAttribute('aria-label', button.title + '. ' + (summary.required
            ? summary.percent + '% complete, ' + summary.completed + ' of ' + summary.required + ' due checks'
            : noDueLabel));
    }
}

function renderDailyProgressCell(rowKey, editable, taskLabel = '', compact = false) {
    const month = getDailyMonthKey();
    const cachedRecords = loadedDailyMonth === month ? dailyMonthMonitorCache.get(month) : null;
    const summary = cachedRecords ? calculateDailyTaskMonthSummary(rowKey, month, cachedRecords) : null;
    return `
        <button type="button"
                class="daily-progress-button ${dailySummaryTone(summary)}"
                ${compact ? 'data-daily-progress-compact' : ''}
                data-daily-progress-row-key="${escapeHtml(rowKey)}"
                data-daily-progress-editable="${editable ? '1' : '0'}"
                onclick="itEquipmentDailyShared.openDailyMonthDrilldown('${escapeHtml(rowKey)}', ${editable ? 'true' : 'false'}, this)"
                title="Open Daily monitoring calendar${taskLabel ? `: ${escapeHtml(taskLabel)}` : ''}">
            ${renderDailyProgressLabels('D', summary ? 'No due dates' : 'Calendar', summary, compact)}
        </button>
    `;
}

function updateDailyProgressButtons(monthKey = getDailyMonthKey(), records = null) {
    if (monthKey !== getDailyMonthKey() || loadedDailyMonth !== monthKey) return;
    const source = records || dailyMonthMonitorCache.get(monthKey);
    if (!source) return;
    document.querySelectorAll('[data-daily-progress-row-key]').forEach(button => {
        const rowKey = String(button.dataset.dailyProgressRowKey || '').trim();
        if (!rowKey) return;
        const summary = calculateDailyTaskMonthSummary(rowKey, monthKey, source);
        button.classList.remove('daily-progress-neutral','daily-progress-success','daily-progress-warning','daily-progress-danger');
        button.classList.add(dailySummaryTone(summary));
        updateDailyProgressLabel(button, summary, 'No due dates');
    });
}

async function hydrateDailyProgressButtons(options = {}) {
    const monthKey = getDailyMonthKey();
    const buttons = document.querySelectorAll('[data-daily-progress-row-key]');
    if (!buttons.length) return;

    updateDailyProgressButtons(monthKey);

    // Refresh asynchronously from the dedicated IT Daily database.
    try {
        const records = await loadDailyMonthRecords(monthKey, {force: options.force === true});
        if (!records || monthKey !== getDailyMonthKey()) return;
        updateDailyProgressButtons(monthKey, records);
        const dialog = document.getElementById('daily-month-drilldown-dialog');
        if (dialog?.open && loadedDailyMonth === monthKey) {
            renderDailyMonthDialog(dialog.dataset.dailyMonthRowKey, dialog.dataset.dailyMonthEditable === '1', records);
        }
    } catch (error) {
        console.warn('Daily progress background refresh failed:', error);
    }
}

function ensureDailyMonthDialog() {
    let dialog = document.getElementById('daily-month-drilldown-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'daily-month-drilldown-dialog';
    dialog.className = 'daily-month-drilldown-dialog';
    dialog.innerHTML = `
        <div class="daily-month-drilldown-panel">
            <div class="daily-month-drilldown-header">
                <div>
                    <p class="daily-month-drilldown-eyebrow">DAILY MAINTENANCE CALENDAR</p>
                    <h3 id="daily-month-drilldown-title">Daily Monitoring</h3>
                    <p id="daily-month-drilldown-subtitle"></p>
                </div>
                <button type="button" class="daily-month-drilldown-close" onclick="itEquipmentDailyShared.closeDailyMonthDrilldown()" aria-label="Close">×</button>
            </div>
            <div id="daily-month-drilldown-summary" class="daily-month-drilldown-summary"></div>
            <div id="daily-month-drilldown-grid" class="daily-month-drilldown-grid"></div>
            <div class="daily-month-drilldown-legend">
                <span><b>✓</b> Completed</span><span><b>X</b> Not accomplished</span><span><b>—</b> Pending</span><span><b>—</b> Not applicable</span>
                <span class="daily-month-drilldown-note">Future applicable dates may be encoded in advance, but are excluded from compliance until they are due.</span>
            </div>
        </div>
    `;
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        closeDailyMonthDrilldown();
    });
    return dialog;
}

function formatDailyMonthTitle(monthKey) {
    const match = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return monthKey;
    return new Date(Number(match[1]), Number(match[2])-1, 1).toLocaleDateString('en-PH',{month:'long',year:'numeric'});
}

function findDailyTaskMeta(rowKey) {
    const parts = String(rowKey || '').split(':');
    if (parts.length !== 5 || parts[0] !== 'daily') return null;
    const articleIndex = Number(parts[1]);
    const componentIndex = Number(parts[2]);
    const specificIndex = Number(parts[3]);
    const taskIndex = Number(parts[4]);
    if (![articleIndex,componentIndex,specificIndex,taskIndex].every(Number.isInteger)) return null;
    const article = dailyPlan?.[articleIndex];
    const component = article?.components?.[componentIndex];
    const specific = component?.specifics?.[specificIndex];
    const task = specific?.tasks?.[taskIndex];
    if (!task) return null;
    return {
        article: article?.article || '',
        component: component?.name || '',
        specific: specific?.name || '',
        task: task?.text || ''
    };
}

function chooseDailyCheckTargets(button, rowKey, frequency, periodKey, statusFor) {
    // All six columns share the same row permissions in renderFrequencyCells.
    const editableRows = Array.from(
        document.querySelectorAll('[data-daily-fit-sheet] [data-daily-progress-editable="1"]'),
        control => control.dataset.dailyProgressRowKey
    );
    return window.maintenanceCloud.chooseITCheckTargets({
        button, rowKey, editableRows, frequency, periodKey, statusFor,
        task: findDailyTaskMeta(rowKey),
        calendarItems: getFrequencyPeriodItems(frequency),
        ensureDialog: ensureCheckAllDialog,
        groupFor(key) {
            const meta = findDailyTaskMeta(key);
            return meta && getBulkStatusGroup(meta.component, meta.specific);
        }
    });
}

function renderDailyMonthDialog(rowKey, editable, records) {
    const dialog = ensureDailyMonthDialog();
    const monthKey = getDailyMonthKey();
    const loaded = loadedDailyMonth === monthKey;
    const dates = getDailyMonthDates(monthKey);
    const today = window.maintenanceCloud.getITPlanToday();
    const meta = findDailyTaskMeta(rowKey) || {};
    const title = dialog.querySelector('#daily-month-drilldown-title');
    const subtitle = dialog.querySelector('#daily-month-drilldown-subtitle');
    const summaryHost = dialog.querySelector('#daily-month-drilldown-summary');
    const grid = dialog.querySelector('#daily-month-drilldown-grid');
    if (title) title.textContent = `${formatDailyMonthTitle(monthKey)} · ${meta.specific || meta.component || 'Daily Monitoring'}`;
    if (subtitle) subtitle.textContent = loaded ? meta.task || '' : 'Loading daily checks…';

    const summary = calculateDailyTaskMonthSummary(rowKey, monthKey, records);
    if (summaryHost) {
        summaryHost.innerHTML = `
            <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
            <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
            <div><span>Pending</span><strong>${summary.pending}</strong></div>
            <div><span>Exceptions</span><strong>${summary.failed}</strong></div>
        `;
    }

    if (grid) {
        grid.innerHTML = dates.map(item => {
            const isFuture = item.date > today;
            const locked = item.locked;
            const state = records?.[item.date];
            const status = normalizeStatusValue(state?.[`${rowKey}:d`]);
            let tone = 'is-pending';
            let symbol = '—';
            let label = isFuture ? 'Upcoming' : 'Pending';
            if (item.locked) {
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
            // All applicable dates in the selected month may be encoded.
            // Future dates remain excluded from the compliance denominator until due.
            const canEdit = editable && loaded && !locked;
            return `
                <button type="button"
                        class="daily-month-day ${tone}"
                        data-daily-month-date="${item.date}"
                        data-daily-month-row-key="${escapeHtml(rowKey)}"
                        data-daily-month-editable="${canEdit ? '1' : '0'}"
                        ${canEdit ? `onclick="itEquipmentDailyShared.cycleDailyMonthStatus(this)"` : 'disabled'}>
                    <span class="daily-month-day-number">${item.day}</span>
                    <span class="daily-month-day-weekday">${item.weekday}</span>
                    <span class="daily-month-day-symbol">${symbol}</span>
                    <span class="daily-month-day-label">${label}</span>
                </button>
            `;
        }).join('');
    }
}

async function openDailyMonthDrilldown(rowKey, editable = false) {
    const dialog = ensureDailyMonthDialog();
    const monthKey = getDailyMonthKey();
    dialog.dataset.dailyMonthRowKey=String(rowKey||'');
    dialog.dataset.dailyMonthEditable=editable?'1':'0';

    // Keep the same month's confirmed marks visible but read-only during refresh.
    const previous = loadedDailyMonth === monthKey ? dailyMonthMonitorCache.get(monthKey) : null;
    renderDailyMonthDialog(rowKey, false, previous || {});
    dialog.querySelector('#daily-month-drilldown-subtitle').textContent = 'Loading daily checks…';
    if (!dialog.open) dialog.showModal();

    // Load and repaint only from the authoritative database response.
    try {
        const refreshed = await loadDailyMonthRecords(monthKey, {force:true});
        if (!refreshed || monthKey !== getDailyMonthKey() || dialog.dataset.dailyMonthRowKey !== rowKey) return;
        renderDailyMonthDialog(rowKey, !!editable, refreshed);
        updateDailyProgressButtons(monthKey, refreshed);
    } catch (error) {
        if (monthKey === getDailyMonthKey() && dialog.dataset.dailyMonthRowKey === rowKey) {
            dialog.querySelector('#daily-month-drilldown-subtitle').textContent =
                'Daily checks could not be loaded. Reopen the calendar to try again.';
        }
        console.warn('Daily month background refresh failed:', error);
    }
}

function closeDailyMonthDrilldown() {
    const dialog = document.getElementById('daily-month-drilldown-dialog');
    if (dialog?.open) dialog.close();
}

async function cycleDailyMonthStatus(button) {
    if (button?.dataset.dailyMonthEditable !== '1') return;
    const rowKey = String(button.dataset.dailyMonthRowKey || '').trim();
    const date = String(button.dataset.dailyMonthDate || '').trim();
    if (!rowKey || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;

    const monthKey = date.slice(0, 7);
    const statusFor = (key, day) => normalizeStatusValue(dailyMonthMonitorCache.get(monthKey)?.[day]?.[key + ':d']);
    let targets = chooseDailyCheckTargets(button, rowKey, 'd', date, statusFor);
    if (!Array.isArray(targets)) targets = await targets;
    if (!targets.length || monthKey !== getDailyMonthKey() || loadedDailyMonth !== monthKey) return;

    const records = dailyMonthMonitorCache.get(monthKey) || {};
    const changes = targets.map(({ periodKey: day }) => {
        const previous = statusFor(rowKey, day);
        const next = previous === '' ? 'checked' : previous === 'checked' ? 'x' : '';
        records[day] = { ...records[day], [rowKey + ':d']: next };
        return { day, previous, next };
    });
    dailyMonthMonitorCache.set(monthKey, records);
    renderDailyMonthDialog(rowKey, true, records);
    updateDailyProgressButtons(monthKey, records);

    // Daily records are keyed by date. A Check All operation uses one request
    // for the selected dates, while a normal single-date click keeps the
    // existing occurrence endpoint and queue behavior.
    let results;
    if (changes.length > 1) {
        const result = await api.post('saveITMaintenanceFrequencyDatesBatch', {
            form_type: FORM_TYPE,
            formType: FORM_TYPE,
            role: 'shared',
            period: monthKey,
            changes: changes.map(({ day, next }) => ({
                rowKey,
                frequency: 'd',
                periodKey: day,
                status: next,
                auditTask: findDailyTaskMeta(rowKey)
            })),
            saved_by: getCurrentSaverName() || currentSavedBy || 'System User',
            saved_by_role: String(window.currentUser?.role || '')
        });
        const responseByDay = new Map((result?.records || []).map(record => [record.period, record]));
        const latest = dailyMonthMonitorCache.get(monthKey) || records;
        for (const { day, previous, next } of changes) {
            const record = responseByDay.get(day);
            const pending = api.pendingMaintenanceOccurrences(FORM_TYPE, day);
            if (result?.success && record?.data) {
                const saved = normalizeDailyDatedStatus(record.data, day);
                for (const edit of pending) if (edit.frequency === 'd') saved[edit.rowKey + ':d'] = edit.status;
                latest[day] = saved;
                if (day === getSelectedDate()) saveState(normalizeLoadedState({ ...loadState(), ...saved }));
            } else if (!result?.success && normalizeStatusValue(latest[day]?.[rowKey + ':d']) === next &&
                !pending.some(edit => edit.rowKey === rowKey && edit.frequency === 'd')) {
                latest[day] = { ...latest[day], [rowKey + ':d']: previous };
            }
        }
        dailyMonthMonitorCache.set(monthKey, latest);
        results = changes.map(() => result);
    } else {
        results = await Promise.all(changes.map(async ({ day, previous, next }) => {
            const result = await applyGpmpStatusUpdate({
                rowKey, freq: 'd', status: next, date: day, deferRefresh: true
            });
            const latest = dailyMonthMonitorCache.get(monthKey) || records;
            const pending = api.pendingMaintenanceOccurrences(FORM_TYPE, day);
            if (result?.success && result.data) {
                const saved = normalizeDailyDatedStatus(result.data, day);
                for (const edit of pending) if (edit.frequency === 'd') saved[edit.rowKey + ':d'] = edit.status;
                latest[day] = saved;
                if (day === getSelectedDate()) saveState(normalizeLoadedState({ ...loadState(), ...saved }));
            } else if (!result?.success && normalizeStatusValue(latest[day]?.[rowKey + ':d']) === next &&
                !pending.some(edit => edit.rowKey === rowKey && edit.frequency === 'd')) {
                latest[day] = { ...latest[day], [rowKey + ':d']: previous };
            }
            return result;
        }));
    }
    const latest = dailyMonthMonitorCache.get(monthKey) || records;
    const failure = results.find(response => !response?.success);
    if (failure) {
        const status = document.getElementById('daily-monitoring-record-status');
        if (status) status.textContent = failure.error || failure.message || 'Maintenance change was rejected.';
    }
    dailyMonthMonitorCache.set(monthKey, latest);
    if (monthKey !== getDailyMonthKey()) return;
    const dialog = document.getElementById('daily-month-drilldown-dialog');
    if (dialog?.open && dialog.dataset.dailyMonthRowKey === rowKey) {
        renderDailyMonthDialog(dialog.dataset.dailyMonthRowKey, dialog.dataset.dailyMonthEditable === '1', latest);
    }
    updateDailyProgressButtons(monthKey, latest);
}

function getFrequencyPeriodStore(){
    const state = loadState();
    const store = state?.__frequencyPeriods;
    const periods = store && typeof store === 'object' && !Array.isArray(store)
        ? JSON.parse(JSON.stringify(store))
        : {};
    return api.applyPendingMaintenanceOccurrences(FORM_TYPE, getSelectedDate(), periods);
}

function getDisplayedFrequencyPeriods() {
    return window.maintenanceCloud.getITPlanDisplayedFrequencies(dailyFrequencyHistory, getFrequencyPeriodStore(), FORM_TYPE, getSelectedDate(), getDailyMonthKey());
}

function setFrequencyPeriodStore(store){
    const next = normalizeLoadedState(loadState());
    next.__frequencyPeriods = store && typeof store === 'object' && !Array.isArray(store)
        ? JSON.parse(JSON.stringify(store))
        : {};
    saveState(next);
    return true;
}

function getFrequencyPeriodItems(freq, selectedDate = getDailyMonthKey() + '-01') {
    return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), selectedDate);
}

function getFrequencyPeriodStatus(rowKey,freq,periodKey,store=null){
    const source=store||getDisplayedFrequencyPeriods();
    const bucket=source?.[rowKey]?.[freq];
    const legacyKey=freq==='s'?periodKey.replace(/-S([12])$/,'-H$1'):periodKey;
    return normalizeStatusValue(bucket?.[periodKey]??bucket?.[legacyKey]);
}

function calculateFrequencyPeriodSummary(rowKey, freq, store = null, items = getFrequencyPeriodItems(freq)) {
    const source = store || getDisplayedFrequencyPeriods();
    let required=0,completed=0,failed=0,pending=0,upcoming=0;
    items.forEach(item=>{
        if (item.locked) return;
        const status=getFrequencyPeriodStatus(rowKey,freq,item.key,source);
        if(!item.due){upcoming+=1;return;}
        required+=1;
        if(status==='checked')completed+=1;
        else if(status==='x')failed+=1;
        else pending+=1;
    });
    return {required,completed,failed,pending,upcoming,percent:required?Math.round((completed/required)*100):0};
}

function renderFrequencyProgressCell(rowKey, freq, editable, taskLabel, store, periods) {
    const code = String(freq || '').toUpperCase();
    const summary = periods ? calculateFrequencyPeriodSummary(rowKey, freq, store, periods) : null;
    const compact = Boolean(periods);
    return `
        <button type="button"
                class="daily-progress-button ${dailySummaryTone(summary)}"
                ${compact ? 'data-daily-progress-compact' : ''}
                data-frequency-progress-row-key="${escapeHtml(rowKey)}"
                data-frequency-progress-code="${code.toLowerCase()}"
                data-frequency-progress-editable="${editable?'1':'0'}"
                onclick="itEquipmentDailyShared.openFrequencyPeriodDrilldown('${escapeHtml(rowKey)}','${code.toLowerCase()}',${editable?'true':'false'})"
                title="Open ${code} monitoring periods${taskLabel?`: ${escapeHtml(taskLabel)}`:''}">
            ${renderDailyProgressLabels(code, summary ? 'No due periods' : 'Periods', summary, compact)}
        </button>
    `;
}

function renderDisabledFrequencyCell(code='S'){
    const label=String(code||'S').toUpperCase();
    return `
        <button type="button"
                class="daily-progress-button daily-progress-disabled"
                disabled
                aria-disabled="true"
                title="${label} frequency is disabled">
            <span class="daily-progress-code">${label}</span>
            <span class="daily-progress-count">Locked</span>
            <span class="daily-progress-percent">Disabled</span>
        </button>
    `;
}

function updateFrequencyProgressButtons(){
    const store=getDisplayedFrequencyPeriods();
    const periodsByCode = new Map();
    document.querySelectorAll('[data-frequency-progress-row-key]').forEach(button=>{
        const rowKey=String(button.dataset.frequencyProgressRowKey||'').trim();
        const freq=String(button.dataset.frequencyProgressCode||'').trim();
        if(!rowKey||!freq)return;
        if (!periodsByCode.has(freq)) periodsByCode.set(freq, getFrequencyPeriodItems(freq));
        const summary=calculateFrequencyPeriodSummary(rowKey, freq, store, periodsByCode.get(freq));
        button.classList.remove('daily-progress-neutral','daily-progress-success','daily-progress-warning','daily-progress-danger');
        button.classList.add(dailySummaryTone(summary));
        updateDailyProgressLabel(button, summary, 'No due periods');
    });
}

function ensureFrequencyPeriodDialog(){
    let dialog=document.getElementById('daily-frequency-period-dialog');
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.id='daily-frequency-period-dialog';
    dialog.className='daily-month-drilldown-dialog';
    dialog.innerHTML=`
        <div class="daily-month-drilldown-panel">
            <div class="daily-month-drilldown-header">
                <div>
                    <p class="daily-month-drilldown-eyebrow">MAINTENANCE FREQUENCY DETAIL</p>
                    <h3 id="daily-frequency-period-title">Maintenance Periods</h3>
                    <p id="daily-frequency-period-subtitle"></p>
                </div>
                <button type="button" class="daily-month-drilldown-close" onclick="itEquipmentDailyShared.closeFrequencyPeriodDrilldown()" aria-label="Close">×</button>
            </div>
            <div id="daily-frequency-period-summary" class="daily-month-drilldown-summary"></div>
            <div id="daily-frequency-period-grid" class="daily-month-drilldown-grid"></div>
            <div class="daily-month-drilldown-legend">
                <span><b>✓</b> Completed</span><span><b>X</b> Not accomplished</span><span><b>—</b> Pending</span>
                <span class="daily-month-drilldown-note">Future periods may be encoded in advance but are excluded from compliance until due.</span>
            </div>
        </div>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeFrequencyPeriodDrilldown();});
    return dialog;
}

function frequencyPeriodTitle(freq){
    const map={w:'Weekly',m:'Monthly',q:'Quarterly',s:'Semi-Annual',a:'Annual'};
    return map[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
}

function renderFrequencyPeriodDialog(rowKey,freq,editable){
    const dialog=ensureFrequencyPeriodDialog();
    dialog.dataset.frequencyRow = rowKey;
    dialog.dataset.frequencyCode = freq;
    dialog.dataset.frequencyEditable = editable ? '1' : '0';
    // A same-period refresh can keep the previous verified snapshot on screen.
    const loaded = dailyFrequencyLoadedFor === getDailyMonthKey() + ':' + getSelectedDate();
    const canEdit = editable && loaded;
    const meta=findDailyTaskMeta(rowKey)||{};
    const store=getDisplayedFrequencyPeriods();
    const summary=calculateFrequencyPeriodSummary(rowKey,freq,store);
    const items=getFrequencyPeriodItems(freq);
    const title=dialog.querySelector('#daily-frequency-period-title');
    const subtitle=dialog.querySelector('#daily-frequency-period-subtitle');
    const summaryHost=dialog.querySelector('#daily-frequency-period-summary');
    const grid=dialog.querySelector('#daily-frequency-period-grid');
    if(title)title.textContent=`${frequencyPeriodTitle(freq)} · ${meta.specific||meta.component||'Maintenance'}`;
    if (subtitle) {
        subtitle.textContent = loaded ? meta.task || '' : dailyRecordLoadError
            ? 'Saved checks could not be loaded. Refresh the plan to try again.'
            : 'Loading saved checks…';
    }
    if(summaryHost)summaryHost.innerHTML=`
        <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
        <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
        <div><span>Pending</span><strong>${summary.pending}</strong></div>
        <div><span>Exceptions</span><strong>${summary.failed}</strong></div>`;
    if(grid)grid.innerHTML=items.map(item=>{
        const status=getFrequencyPeriodStatus(rowKey,freq,item.key,store);
        let tone=item.due?'is-pending':'is-upcoming';
        let symbol='—';
        let label=item.due?'Pending':'Upcoming';
        if(status==='checked'){tone='is-checked';symbol='✓';label=item.due?'Completed':'Completed · Advance';}
        else if(status==='x'){tone='is-x';symbol='X';label=item.due?'Not accomplished':'Not accomplished · Advance';}
        return `<button type="button" class="daily-month-day ${tone}" data-frequency-period-row-key="${escapeHtml(rowKey)}" data-frequency-period-code="${escapeHtml(freq)}" data-frequency-period-key="${escapeHtml(item.key)}" data-frequency-period-editable="${canEdit?'1':'0'}" ${canEdit?`onclick="itEquipmentDailyShared.cycleFrequencyPeriodStatus(this)"`:'disabled'}>
            <span class="daily-month-day-number">${escapeHtml(item.label)}</span>
            <span class="daily-month-day-weekday">${escapeHtml(item.subLabel||'')}</span>
            <span class="daily-month-day-symbol">${symbol}</span>
            <span class="daily-month-day-label">${label}</span>
        </button>`;
    }).join('');
}

function openFrequencyPeriodDrilldown(rowKey,freq,editable=false){
    const code=String(freq||'').toLowerCase();
    const dialog=ensureFrequencyPeriodDialog();
    renderFrequencyPeriodDialog(rowKey,code,!!editable);
    if(!dialog.open)dialog.showModal();
}

function closeFrequencyPeriodDrilldown(){
    const dialog=document.getElementById('daily-frequency-period-dialog');
    if(dialog?.open)dialog.close();
}


async function saveFrequencyPeriodsToBackend(changes) {
    const period = getSelectedDate();

    if (typeof api === 'undefined' || typeof api.post !== 'function') {
        return {
            success: false,
            error: 'IT Daily database API is unavailable.'
        };
    }

    if (!Array.isArray(changes) || !changes.length || changes.length > 100) {
        return {
            success: false,
            error: 'Too many IT Daily frequency changes were selected for one batch.'
        };
    }

    const batchId = window.crypto?.randomUUID?.() ||
        ('daily-frequency-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
    const payload = {
        form_type: FORM_TYPE,
        formType: FORM_TYPE,
        role: 'shared',
        period,
        recordId: [FORM_TYPE, 'shared', period].join(':'),
        batchId,
        changes: changes.map(change => ({
            rowKey: String(change.rowKey || '').trim(),
            frequency: String(change.frequency || change.freq || '').trim().toLowerCase(),
            periodKey: String(change.periodKey || '').trim(),
            status: normalizeStatusValue(change.status),
            auditTask: change.auditTask || findDailyTaskMeta(change.rowKey)
        })),
        saved_by: getCurrentSaverName() || currentSavedBy || 'System User',
        saved_by_role: String(window.currentUser?.role || '')
    };

    return await api.post('saveMaintenanceFrequencyBatch', payload);
}

async function cycleFrequencyPeriodStatus(button) {
    if (button?.dataset.frequencyPeriodEditable !== '1') return;
    const rowKey = String(button.dataset.frequencyPeriodRowKey || '').trim();
    const freq = String(button.dataset.frequencyPeriodCode || '').trim().toLowerCase();
    const periodKey = String(button.dataset.frequencyPeriodKey || '').trim();
    if (!rowKey || !freq || !periodKey) return;

    const period = getSelectedDate();
    const month = getDailyMonthKey();
    const statusFor = (key, occurrence) => getFrequencyPeriodStatus(key, freq, occurrence);
    let targets = chooseDailyCheckTargets(button, rowKey, freq, periodKey, statusFor);
    if (!Array.isArray(targets)) targets = await targets;
    if (!targets.length || period !== getSelectedDate() || month !== getDailyMonthKey() ||
        dailyFrequencyLoadedFor !== month + ':' + period) return;

    const rows = targets.map(target => target.rowKey);
    const store = getFrequencyPeriodStore();
    const changes = targets.map(({ rowKey: key, periodKey: occurrence }) => {
        const previous = statusFor(key, occurrence);
        const next = previous === '' ? 'checked' : previous === 'checked' ? 'x' : '';
        const legacyKey = freq === 's' ? occurrence.replace(/-S([12])$/, '-H$1') : occurrence;
        const bucket = (store[key] ||= {})[freq] ||= {};
        const previousLocal = bucket[occurrence] ?? bucket[legacyKey];
        if (legacyKey !== occurrence) delete bucket[legacyKey];
        bucket[occurrence] = next;
        return { key, occurrence, previousLocal, next };
    });
    setFrequencyPeriodStore(store);
    // Send all selected occurrences as one atomic backend batch. This avoids
    // opening a separate Supabase session-pool request for every checked item.
    const saving = saveFrequencyPeriodsToBackend(changes.map(({ key, occurrence, next }) => ({
        rowKey: key,
        frequency: freq,
        periodKey: occurrence,
        status: next,
        auditTask: findDailyTaskMeta(key)
    })));
    renderFrequencyPeriodDialog(rowKey, freq, true);
    updateFrequencyProgressButtons();

    const batchResult = await saving;
    const results = changes.map(() => batchResult);
    if (period !== getSelectedDate()) return;
    const result = results.findLast(response => response?.success);
    const node = document.getElementById("daily-monitoring-record-status");
    if (result) {
        const savedPeriods = result.data?.__frequencyPeriods;
        if (savedPeriods) {
            setFrequencyPeriodStore(savedPeriods);
            window.maintenanceCloud.getITPlanOccurrences([result], getDailyMonthKey(), dailyFrequencyHistory);
        }
        currentRecordFound = true;
        currentLastUpdated = result.lastUpdated || currentLastUpdated;
        currentSavedBy = result.savedBy || getCurrentSaverName() || currentSavedBy;
        if (node) node.textContent = formatRecordStatusLine(currentLastUpdated, currentSavedBy);
    }
    const failure = results.find(response => !response?.success);
    if (failure) {
        const currentStore = getFrequencyPeriodStore();
        const pending = api.pendingMaintenanceOccurrences(FORM_TYPE, period);
        changes.forEach(({ key, occurrence, previousLocal, next }, index) => {
            if (results[index]?.success) return;
            const bucket = currentStore[key]?.[freq];
            if (!bucket || normalizeStatusValue(bucket[occurrence]) !== next) return;
            if (pending.some(edit => edit.rowKey === key && edit.frequency === freq && edit.periodKey === occurrence)) return;
            if (previousLocal !== undefined) bucket[occurrence] = previousLocal;
            else delete bucket[occurrence];
        });
        setFrequencyPeriodStore(currentStore);
        if (node) node.textContent = failure.error || failure.message || 'Maintenance change was rejected.';
    }
    const dialog = document.getElementById("daily-frequency-period-dialog");
    if (dialog?.open && rows.includes(dialog.dataset.frequencyRow) && dialog.dataset.frequencyCode === freq) {
        renderFrequencyPeriodDialog(dialog.dataset.frequencyRow, freq, dialog.dataset.frequencyEditable === '1');
    }
    updateFrequencyProgressButtons();
}

function renderFrequencyCells(mode,task,rowKey,state,isPeripheralDevice,periodsByCode){
    const isAdmin=mode==='admin';
    const isUserMode=mode==='user';
    const isUserPeripheral=isUserMode&&isPeripheralDevice;
    const canEditStatus=isAdmin||isUserPeripheral;
    const getCp = (suffix) =>
        Object.prototype.hasOwnProperty.call(state, `${rowKey}:${suffix}`)
            ? normalizeCpValue(state[`${rowKey}:${suffix}`])
            : '';
    const renderCpColumn = suffix => isAdmin
        ? `<td class="border border-black p-0 text-center align-middle bg-blue-50/40" ${DAILY_COMPACT_HIDDEN}>${renderCpCell(getCp(suffix), true, `${rowKey}:${suffix}`)}</td>`
        : '';
    const frequencyStore = state.__frequencyPeriods || {};
    return `
        <td class="border border-black p-1 text-center align-middle bg-white">${renderDailyProgressCell(rowKey, canEditStatus, task?.text || '', isAdmin)}</td>
        ${renderCpColumn('dCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'w', canEditStatus, task?.text || '', frequencyStore, periodsByCode?.['w'])}</td>
        ${renderCpColumn('wCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'm', canEditStatus, task?.text || '', frequencyStore, periodsByCode?.['m'])}</td>
        ${renderCpColumn('mCp')}
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'q', canEditStatus, task?.text || '', frequencyStore, periodsByCode?.['q'])}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 's', canEditStatus, task?.text || '', frequencyStore, periodsByCode?.['s'])}</td>
        <td class="border border-black p-1 text-center align-middle bg-white">${renderFrequencyProgressCell(rowKey, 'a', canEditStatus, task?.text || '', frequencyStore, periodsByCode?.['a'])}</td>
        ${renderCpColumn('aCp')}
    `;
}
function renderRows(mode, state) {
    state = { ...state, __frequencyPeriods: getDisplayedFrequencyPeriods() };
    const periodsByCode = mode === 'admin'
        ? Object.fromEntries(['w', 'm', 'q', 's', 'a'].map(code => [code, getFrequencyPeriodItems(code)]))
        : null;
    const canManageStructure =
        mode === 'admin' &&
        canManageDailyStructure();

    let html = '';

    dailyPlan.forEach((article, articleIndex) => {
        if (isStructureDeleted(article)) return;

        let articleRendered = false;
        const articleRowSpan = getArticleRowSpan(article);
        if (articleRowSpan <= 0) return;

        getVisibleComponents(article).forEach(({ component, componentIndex }) => {
            let componentRendered = false;
            const componentRowSpan = getComponentRowSpan(component);

            getVisibleSpecifics(component).forEach(({ specific, specificIndex }) => {
                let specificRendered = false;
                const specificRowSpan = getSpecificRowSpan(specific);

                getVisibleTasks(specific).forEach(({ task, taskIndex }) => {
                    const rowKey =
                        `daily:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`;

                    const isPeripheralDevice =
                        String(component.name || '')
                            .trim()
                            .toUpperCase() === 'PERIPHERAL DEVICES';

                    const userActionRow =
                        mode === 'user' &&
                        isPeripheralDevice;

                    html += `
                        <tr class="transition ${userActionRow ? 'daily-user-action-row' : 'hover:bg-slate-50'}"
                            data-maintenance-row-id="${escapeHtml(task?.id || rowKey)}">
                    `;

                    if (!articleRendered) {
                        html += `
                            <td rowspan="${articleRowSpan}"
                                class="border border-black bg-white p-2 text-center font-bold uppercase align-top">
                                <div class="flex flex-col items-center gap-2">
                                    <div class="whitespace-pre-line">${escapeHtml(article.article)}</div>
                                    ${canManageStructure
                                        ? renderArticleStructureActions(articleIndex)
                                        : ''
                                    }
                                </div>
                            </td>
                        `;
                        articleRendered = true;
                    }

                    if (!componentRendered) {
                        const componentActions =
                            canManageStructure
                                ? renderGeneralStructureActions(
                                    articleIndex,
                                    componentIndex
                                )
                                : '';

                        html += `
                            <td rowspan="${componentRowSpan}"
                                class="border border-black bg-white p-2 align-top"
                                ${userActionRow ? 'data-user-peripheral-heading tabindex="-1"' : ''}>
                                <div class="flex items-start justify-between gap-3">
                                    <span class="min-w-0 flex-1 text-[10px] leading-tight text-slate-700 font-bold">
                                        ${escapeHtml(component.name)}
                                    </span>
                                    ${componentActions}
                                </div>
                            </td>
                        `;

                        componentRendered = true;
                    }

                    if (!specificRendered) {
                        html += `
                            <td rowspan="${specificRowSpan}"
                                class="border border-black bg-white p-1 align-top">
                                <div class="flex items-start justify-between gap-3">
                                    <span class="min-w-0 flex-1 text-[10px] leading-tight text-slate-700">
                                        ${escapeHtml(specific.name)}
                                    </span>
                                    ${canManageStructure
                                        ? renderSpecificStructureActions(
                                            articleIndex,
                                            componentIndex,
                                            specificIndex
                                        )
                                        : ''
                                    }
                                </div>
                            </td>
                        `;

                        specificRendered = true;
                    }

                    html += `
                        <td class="border border-black bg-white p-1 align-top">
                            <div class="flex items-start justify-between gap-3">
                                <span class="min-w-0 flex-1 text-[10px] leading-tight text-slate-700">
                                    ${escapeHtml(task.text)}
                                </span>
                                ${canManageStructure
                                    ? renderTaskStructureActions(
                                        articleIndex,
                                        componentIndex,
                                        specificIndex,
                                        taskIndex
                                    )
                                    : ''
                                }
                            </div>
                        </td>
                    `;

                    html += renderFrequencyCells(
                        mode,
                        task,
                        rowKey,
                        state,
                        isPeripheralDevice,
                        periodsByCode
                    );

                    html += '</tr>';
                });
            });
        });
    });

    if (!html) {
        html = `
            <tr>
                <td colspan="10" ${mode === 'admin' ? 'data-daily-print-colspan="14"' : ''}
                    class="border border-black p-6 text-center text-slate-500">
                    No active IT Daily maintenance items are configured.
                </td>
            </tr>
        `;
    }

    return html;
}

function renderLegend(showCp) {
    return `
        <div class="daily-print-legend mt-5 grid grid-cols-1 ${showCp ? 'md:grid-cols-2' : ''} gap-4 text-[11px] text-slate-700">
            <div class="border border-slate-300 rounded-lg p-3">
                <p class="font-bold mb-2">Inspection / Monitoring Status</p>
                <div class="flex items-center gap-3 mb-1">
                    <span class="font-bold text-base w-5 text-center">✓</span>
                    <span>Accomplished / inspected / monitored</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="font-bold text-base w-5 text-center">X</span>
                    <span>Not accomplished / not inspected / not monitored</span>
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
    const preparedBy=escapeHtml(state?.signatoryPreparedBy||defaultPreparedBy());
    const preparedDesignation=escapeHtml(state?.signatoryPreparedDesignation||defaultPreparedDesignation());
    const approvedBy=escapeHtml(state?.signatoryApprovedBy||'MARIA BELLBA B. ATIENZA');
    const approvedDesignation=escapeHtml(state?.signatoryApprovedDesignation||'Supervising TESDS');
    const editableAttrs=mode === 'user' ? '' : 'contenteditable="true" spellcheck="false" data-itsm-daily-editable="1"';
    const editableClass=mode === 'user' ? '' : 'cursor-text hover:bg-slate-50 focus:bg-yellow-100 focus:outline-none';
    const inputHandler=mode === 'user' ? '' : 'oninput="itEquipmentDailyShared.scheduleAutoSave()"';
    return `
        <div class="daily-print-signatories mt-14 grid grid-cols-1 md:grid-cols-2 gap-16 text-xs px-10">
            <div class="text-center">
                <p class="mb-8 text-left">Prepared By:</p>
                <div ${editableAttrs}
                     data-itsm-daily-key="signatoryPreparedBy"
                     ${inputHandler}
                     class="daily-signatory-name border-b border-black pb-1 font-bold uppercase text-sm ${editableClass}"
                     style="min-height:1.25em" title="Click to edit Prepared By name">${preparedBy}</div>
                <div ${editableAttrs}
                     data-itsm-daily-key="signatoryPreparedDesignation"
                     ${inputHandler}
                     class="daily-signatory-designation mt-1 text-[11px] italic ${editableClass}"
                     style="min-height:1.25em" title="Click to edit Prepared By designation">${preparedDesignation}</div>
            </div>
            <div class="text-center">
                <p class="mb-8 text-left">Approved By:</p>
                <div ${editableAttrs}
                     data-itsm-daily-key="signatoryApprovedBy"
                     ${inputHandler}
                     class="daily-signatory-name border-b border-black pb-1 font-bold uppercase text-sm ${editableClass}"
                     title="Click to edit Approved By name">${approvedBy}</div>
                <div ${editableAttrs}
                     data-itsm-daily-key="signatoryApprovedDesignation"
                     ${inputHandler}
                     class="daily-signatory-designation mt-1 text-[11px] italic ${editableClass}"
                     title="Click to edit Approved By designation">${approvedDesignation}</div>
            </div>
        </div>
    `;
}
function renderActions(mode) {
    if (mode === 'admin') {
        return `
            <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
                <button onclick="itEquipmentDailyShared.printForm('admin')" class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">
                    <i class="fa-solid fa-print text-lg"></i> Print Form
                </button>
                <button onclick="itEquipmentDailyAdmin.save()" class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">
                    Save Daily Form
                </button>
            </div>
        `;
    }
    return `
        <div class="max-w-[1500px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">
            <button onclick="itEquipmentDailyShared.printForm('user')" class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">
                <i class="fa-solid fa-print text-lg"></i> Print Form
            </button>
        </div>
    `;
}
function fitScreenForm() {
    const host = document.querySelector('[data-daily-fit-host]');
    const sheet = document.querySelector('[data-daily-fit-sheet]');
    const table = sheet?.querySelector('.daily-monitoring-table');
    if (!host || !sheet || !table) return;
    // Reset first so the natural worksheet width can be measured accurately.
    sheet.style.zoom = '1';
    const availableWidth = Math.max(320, host.clientWidth - 2);
    const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);
    // Keep the worksheet readable while automatically fitting it to the
    // available ITSM content area. On narrow screens horizontal scrolling
    // remains available instead of shrinking text into illegibility.
    let scale = Math.min(1, availableWidth / naturalWidth);
    if (window.innerWidth >= 900) {
        scale = Math.max(scale, 0.72);
    } else {
        scale = 1;
    }
    sheet.style.zoom = String(scale);
    // When zooming down, widen the logical layout so the scaled worksheet
    // still occupies the full card width rather than leaving a blank gap.
    sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';
}
function bindScreenFit() {
    if (window.__itsmDailyFitHandler) {
        window.removeEventListener('resize', window.__itsmDailyFitHandler);
    }
    window.__itsmDailyFitHandler = () => {
        window.requestAnimationFrame(() => fitScreenForm());
    };
    window.addEventListener('resize', window.__itsmDailyFitHandler);
    window.requestAnimationFrame(() => fitScreenForm());
}
function render(mode = 'admin', options = {}) {
    currentMode = mode === 'user' ? 'user' : 'admin';
    const state = loadState();
    const isAdmin = currentMode === 'admin';
    if (!options.skipInitialize) {
        initialize(currentMode);
    }
    return `
        <div class="daily-maintenance-shell space-y-5">
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div class="min-w-0">
                        <div class="mb-1 flex flex-wrap items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                <i class="fa-solid fa-calendar-day"></i>
                                Daily Monitoring
                            </span>
                            <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
                                ${isAdmin ? 'Admin / IT Focal' : 'User Monitoring'}
                            </span>
                        </div>
                        <h3 class="text-lg font-bold text-slate-900">IT Equipment Maintenance Monitoring</h3>
                        <p class="mt-1 text-xs leading-5 text-slate-500">
                            ${isAdmin
                                ? 'Maintain task details, monitoring status and CP assignments for the daily IT equipment checklist.'
                                : 'User/Staff may update applicable IT Daily maintenance statuses under PERIPHERAL DEVICES only. Changes are saved directly to the dedicated IT Daily database sheet.'}
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${
                            isAdmin &&
                            window.maintenanceStructureManager
                                ? window.maintenanceStructureManager.renderButtons('it_daily')
                                : ''
                        }
                        <button type="button"
                                onclick="itEquipmentDailyShared.printForm('${mode}')"
                                class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2">
                            <i class="fa-solid fa-print"></i>
                            Print A4
                        </button>
                    </div>
                </div>
            </section>
            ${renderDateRecordBar()}
            ${!isAdmin ? `
            <section class="daily-user-action-banner no-print">
                <div class="daily-user-action-icon"><i class="fa-solid fa-computer-mouse"></i></div>
                <div>
                    <p class="daily-user-action-eyebrow">YOUR ACTION AREA</p>
                    <h4>Peripheral Devices</h4>
                    <p>Use the highlighted rows to record your maintenance checks.</p>
                </div>
                <button type="button" class="user-peripheral-jump" onclick="views.jumpToPeripheralDevices()">
                    <i class="fa-solid fa-arrow-down" aria-hidden="true"></i> Jump to peripherals
                </button>
            </section>` : ''}
            <section class="grid grid-cols-1 gap-3 ${isAdmin ? 'lg:grid-cols-2' : ''} no-print">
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
                                ✓ = accomplished / inspected / monitored; X = not accomplished / not inspected / not monitored. ${isAdmin?'':' Only PERIPHERAL DEVICES may be marked in User mode.'}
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
            </section>
            <style>
                .daily-user-action-banner{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;border:1px solid #86efac;border-left:5px solid #16a34a;border-radius:14px;background:linear-gradient(90deg,#f0fdf4 0%,#ecfdf5 55%,#f8fafc 100%);padding:14px 16px;box-shadow:0 4px 14px rgba(22,163,74,.08)}
                .daily-user-action-icon{display:flex;width:42px;height:42px;align-items:center;justify-content:center;border-radius:12px;background:#dcfce7;color:#15803d;font-size:17px}
                .daily-user-action-eyebrow{margin:0;color:#15803d;font-size:9px;font-weight:900;letter-spacing:.09em;text-transform:uppercase}
                .daily-user-action-banner h4{margin:2px 0 0;color:#14532d;font-size:14px;font-weight:900}
                .daily-user-action-banner p:last-child{margin:3px 0 0;color:#4b5563;font-size:11px;line-height:1.45}
                .daily-user-action-row>td{background:#dcfce7 !important;border-top-color:#86efac !important;border-bottom-color:#86efac !important}
                .daily-user-action-row:hover>td{background:#bbf7d0 !important}
                .daily-user-action-row>td:first-child{box-shadow:inset 4px 0 0 #22c55e}
                .daily-user-action-row textarea[readonly]{color:#14532d !important;font-weight:700}
                .daily-user-action-row .daily-progress-button{box-shadow:0 0 0 1px rgba(34,197,94,.16)}
                .daily-user-action-row .daily-cp-user-toggle{background:#ecfdf5}
                @media(max-width:640px){.daily-user-action-banner{grid-template-columns:auto 1fr}}
                @media print{.daily-user-action-row>td{background:#fff !important;border-color:#000 !important;box-shadow:none !important}.daily-user-action-row textarea[readonly]{color:#000 !important;font-weight:400}}
                .daily-check-all-dialog {
                    width: min(520px, calc(100vw - 32px));
                    max-width: 520px;
                    border: 0;
                    border-radius: 18px;
                    padding: 0;
                    overflow: hidden;
                    box-shadow: 0 24px 70px rgba(15,23,42,.28);
                }
                .daily-check-all-dialog::backdrop {
                    background: rgba(15,23,42,.55);
                    backdrop-filter: blur(2px);
                }
                .daily-check-all-panel {
                    display: flex;
                    gap: 16px;
                    margin: 0;
                    padding: 22px;
                    background: #fff;
                }
                .daily-check-all-icon {
                    width: 44px;
                    height: 44px;
                    flex: 0 0 44px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 12px;
                    background: #ecfdf5;
                    color: #047857;
                    font-size: 18px;
                }
                .daily-check-all-content {
                    min-width: 0;
                    flex: 1;
                }
                .daily-check-all-content h3 {
                    margin: 0;
                    font-size: 16px;
                    font-weight: 800;
                    color: #0f172a;
                }
                .daily-check-all-content p {
                    margin: 7px 0 0;
                    font-size: 12px;
                    line-height: 1.55;
                    color: #64748b;
                }
                .daily-check-all-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 8px;
                    margin-top: 18px;
                }
                .daily-check-all-actions button {
                    min-height: 38px;
                    border-radius: 9px;
                    padding: 0 14px;
                    font-size: 11px;
                    font-weight: 800;
                    cursor: pointer;
                    transition: background .15s ease, border-color .15s ease;
                }
                .daily-check-all-no {
                    border: 1px solid #cbd5e1;
                    background: #fff;
                    color: #475569;
                }
                .daily-check-all-no:hover {
                    background: #f8fafc;
                }
                .daily-check-all-yes {
                    border: 1px solid #047857;
                    background: #047857;
                    color: #fff;
                }
                .daily-check-all-yes:hover {
                    background: #065f46;
                }
                @media (max-width: 560px) {
                    .daily-check-all-panel {
                        padding: 18px;
                    }
                    .daily-check-all-actions {
                        flex-direction: column-reverse;
                    }
                    .daily-check-all-actions button {
                        width: 100%;
                    }
                }

                .daily-progress-button {
                    width:100%;
                    min-height:42px;
                    display:flex;
                    flex-direction:column;
                    align-items:center;
                    justify-content:center;
                    gap:1px;
                    border:1px solid #cbd5e1;
                    border-radius:7px;
                    padding:3px 2px;
                    background:#f8fafc;
                    cursor:pointer;
                    transition:background .15s ease,border-color .15s ease,box-shadow .15s ease;
                }
                .daily-monitoring-table [data-daily-compact-hidden][hidden]{display:none!important}
                .daily-progress-button[data-daily-progress-compact]{min-height:38px;min-width:52px}
                .daily-progress-button[data-daily-progress-compact] .daily-progress-percent{font-size:12px;font-weight:900}
                .daily-progress-button:hover{box-shadow:inset 0 0 0 1px #93c5fd}
                .daily-progress-code{font-size:8px;font-weight:900;line-height:1;text-transform:uppercase}
                .daily-progress-count{font-size:10px;font-weight:900;line-height:1.15}
                .daily-progress-percent{font-size:7px;font-weight:800;line-height:1.1;text-transform:uppercase}
                .daily-progress-neutral{background:#f8fafc;color:#64748b;border-color:#cbd5e1}
                .daily-progress-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
                .daily-progress-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}
                .daily-progress-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}

.daily-progress-disabled{background:#f1f5f9;color:#94a3b8;border-color:#cbd5e1;cursor:not-allowed;opacity:.82;box-shadow:none!important}
.daily-progress-disabled:hover{box-shadow:none!important}
.daily-month-drilldown-dialog{width:min(1180px,calc(100vw - 28px));max-width:1180px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.32)}
.daily-month-drilldown-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
.daily-month-drilldown-panel{background:#fff;max-height:min(88vh,900px);overflow:auto}
.daily-month-drilldown-header{position:sticky;top:0;z-index:3;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid #dbeafe;background:#eff6ff}
.daily-month-drilldown-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}
.daily-month-drilldown-header h3{margin:4px 0 0;color:#0f172a;font-size:16px;font-weight:900}
.daily-month-drilldown-header p:last-child{margin:4px 0 0;color:#64748b;font-size:11px;line-height:1.4}
.daily-month-drilldown-close{width:34px;height:34px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#64748b;font-size:22px;line-height:1;cursor:pointer}
.daily-month-drilldown-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 20px 0}
.daily-month-drilldown-summary>div{border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 12px}
.daily-month-drilldown-summary span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase;letter-spacing:.05em}
.daily-month-drilldown-summary strong{display:block;margin-top:3px;color:#0f172a;font-size:17px;font-weight:900}
.daily-month-drilldown-grid{display:grid;grid-template-columns:repeat(7,minmax(92px,1fr));gap:8px;padding:14px 20px 18px}
.daily-month-day{min-height:112px;border:1px solid #e2e8f0;border-radius:11px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;background:#fff;cursor:default}
.daily-month-day[data-daily-month-editable="1"]{cursor:pointer}
.daily-month-day[data-daily-month-editable="1"]:hover{box-shadow:0 0 0 2px rgba(59,130,246,.18)}
.daily-month-day-number{font-size:11px;font-weight:900}
.daily-month-day-weekday{margin-top:1px;font-size:8px;opacity:.7}
.daily-month-day-symbol{margin-top:12px;font-size:23px;font-weight:900;line-height:1}
.daily-month-day-label{margin-top:auto;font-size:7px;font-weight:900;text-transform:uppercase;text-align:center}
.daily-month-day.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}
.daily-month-day.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}
.daily-month-day.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}
.daily-month-day.is-locked,.daily-month-day.is-upcoming{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}
.daily-month-drilldown-note{display:block;width:100%;margin-top:4px;color:#64748b;font-size:10px;line-height:1.4}
.daily-month-day.is-saving{opacity:.65}
.daily-month-drilldown-legend{display:flex;flex-wrap:wrap;gap:14px;padding:0 20px 18px;color:#64748b;font-size:9px;font-weight:700}
.daily-month-loading{grid-column:1/-1;padding:36px;text-align:center;color:#64748b;font-size:12px}
@media(max-width:900px){.daily-month-drilldown-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.daily-month-drilldown-grid{grid-template-columns:repeat(4,minmax(84px,1fr))}}
@media(max-width:560px){.daily-month-drilldown-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.daily-month-drilldown-summary{grid-template-columns:1fr 1fr}}

                .daily-status-cell {
                    position: relative;
                    width: 100%;
                    min-height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    user-select: none;
                    cursor: default;
                    transition: background-color .15s ease, box-shadow .15s ease;
                }
                .daily-status-cell.daily-status-editable {
                    cursor: pointer;
                }
                .daily-status-cell.daily-status-editable:hover {
                    background: #eff6ff;
                    box-shadow: inset 0 0 0 1px #bfdbfe;
                }
                .daily-status-cell.daily-status-locked{cursor:not-allowed;opacity:.72;background:#f8fafc}
                .daily-cp-readonly{background:#f8fafc}
                .daily-status-cell.is-checked {
                    background: #ecfdf5 !important;
                }
                .daily-status-cell.is-x {
                    background: #fef2f2 !important;
                }
                .daily-status-symbol {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    min-width: 20px;
                    min-height: 20px;
                    font-family: Arial, Helvetica, sans-serif;
                    font-size: 18px;
                    line-height: 1;
                    font-weight: 800;
                    color: #047857;
                }
                .daily-status-symbol.is-x {
                    font-size: 16px;
                    color: #b91c1c;
                }
                .daily-cp-select {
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
                .daily-cp-select:hover {
                    background: #dbeafe;
                }
                .daily-cp-select:focus {
                    background: #dbeafe;
                    box-shadow: inset 0 0 0 2px #93c5fd;
                }
                .daily-cp-readonly {
                    width: 100%;
                    min-height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 11px;
                    font-weight: 800;
                    color: #1d4ed8;
                }
                .daily-monitoring-table {
                    min-width: 1220px;
                    table-layout: fixed;
                }
                [data-daily-fit-host] {
                    overflow-x: auto;
                    overflow-y: hidden;
                }
                [data-daily-fit-sheet] {
                    transform-origin: top left;
                }
                @media (max-width: 899px) {
                    [data-daily-fit-sheet] {
                        width: max-content !important;
                        zoom: 1 !important;
                    }
                }
                .daily-monitoring-table th,
                .daily-monitoring-table td {
                    border-color: #cbd5e1 !important;
                }
                .daily-monitoring-table thead th {
                    background: #f8fafc !important;
                    color: #475569;
                    font-weight: 800;
                    letter-spacing: .035em;
                }
                .daily-monitoring-table tbody tr:hover > td {
                    background-color: #f8fafc;
                }
                .daily-monitoring-table textarea {
                    color: #334155;
                }
                .daily-monitoring-table textarea:focus {
                    background: #fef9c3 !important;
                    box-shadow: inset 0 0 0 1px #fde68a;
                }
                .daily-signatory-name[contenteditable="true"] {
                    min-height:22px;
                }
                .daily-signatory-name[contenteditable="true"]:hover {
                    background:#f8fafc;
                }
                .daily-signatory-name[contenteditable="true"]:focus {
                    background:#fef9c3;
                    box-shadow:inset 0 0 0 1px #fde68a;
                }
                .daily-signatory-designation[contenteditable="true"] {
                    min-height:20px;
                    color:#64748b;
                }
                .daily-signatory-designation[contenteditable="true"]:hover {
                    background:#f8fafc;
                }
                .daily-signatory-designation[contenteditable="true"]:focus {
                    background:#fef9c3;
                    box-shadow:inset 0 0 0 1px #fde68a;
                }
                @page {
                    size: A4 landscape;
                    margin: 10mm;
                }
                @media print {
                    html,
                    body {
                        width: 297mm !important;
                        min-height: 210mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                    .printable-area {
                        width: 100% !important;
                        max-width: none !important;
                        margin: 0 auto !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        border: 0 !important;
                        border-radius: 0 !important;
                    }
                    .printable-area .overflow-x-auto {
                        overflow: visible !important;
                    }
                    .printable-area table {
                        width: 100% !important;
                        table-layout: fixed !important;
                    }
                    .daily-status-cell.is-checked,
                    .daily-status-cell.is-x {
                        background: transparent !important;
                        box-shadow: none !important;
                    }
                    .daily-status-symbol {
                        color: #000 !important;
                        font-size: 15px !important;
                    }
                    .daily-cp-select {
                        appearance: none !important;
                        -webkit-appearance: none !important;
                        color: #000 !important;
                        background: transparent !important;
                    }
                    .daily-cp-readonly {
                        color: #000 !important;
                    }
                    .printable-area > .text-center {
                        margin-bottom: 4mm !important;
                    }
                    .printable-area h2 {
                        font-size: 14px !important;
                        margin-top: 3mm !important;
                    }
                    .printable-area table th,
                    .printable-area table td {
                        font-size: 7px !important;
                        line-height: 1.1 !important;
                    }
                    .printable-area textarea {
                        font-size: 7px !important;
                        line-height: 1.1 !important;
                        min-height: 0 !important;
                        height: auto !important;
                        overflow: visible !important;
                    }
                }
            </style>
            <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-daily-fit-host>
                <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p class="text-xs font-bold text-slate-800">Daily Monitoring Worksheet</p>
                        <p class="mt-0.5 text-[11px] text-slate-500">
                            ${isAdmin ? 'Select a percentage to open its maintenance details.' : 'Scroll horizontally to review all task and frequency columns.'}
                        </p>
                    </div>
                    <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        <i class="fa-solid fa-table-columns"></i>
                        Shared official form
                    </div>
                </div>
                <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-daily-fit-sheet>
                    <div class="daily-print-header px-4 pb-4 pt-6 text-center">
                        <p class="text-xs text-slate-600">Republic of the Philippines</p>
                        <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION SKILLS DEVELOPMENT AUTHORITY</p>
                        <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                        <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                        <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">IT EQUIPMENT MAINTENANCE MONITORING (DAILY)</h2>
                        <div class="mt-2 text-[10px] font-bold uppercase tracking-wide ${isAdmin ? 'text-emerald-600' : 'text-violet-600'} no-print">
                            <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'} mr-1"></i>
                            ${isAdmin ? 'ADMIN / IT FOCAL MODE' : 'USER MONITORING MODE'}
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="daily-monitoring-table w-full border-collapse border border-slate-300 bg-white">
                            <thead>
                                <tr class="text-center text-[10px] font-bold uppercase">
                                    <th rowspan="3" class="border p-2 w-28">Articles</th>
                                    <th colspan="2" rowspan="2" class="border p-2 w-72">Component</th>
                                    <th rowspan="3" class="border p-2 w-[360px]">Task</th>
                                    <th colspan="6" ${isAdmin ? 'data-daily-print-colspan="10" data-daily-print-heading="Frequency / Concerned Person (CP)"' : ''} class="border p-2">${isAdmin ? 'Maintenance Progress' : 'Frequency'}</th>
                                </tr>
                                <tr class="text-center text-[10px] font-bold uppercase">
                                    <th colspan="6" ${isAdmin ? 'data-daily-print-colspan="10"' : ''} class="border p-1">Maintenance Cycle</th>
                                </tr>
                                <tr class="text-center text-[10px] font-bold uppercase">
                                    <th class="border p-1 w-40">General</th>
                                    <th class="border p-1 w-40">Specific</th>
                                    <th class="border p-1 w-8">D</th>
                                    ${isAdmin ? `<th class="border p-1 w-10 text-blue-700" ${DAILY_COMPACT_HIDDEN}>CP</th>` : ''}
                                    <th class="border p-1 w-8">W</th>
                                    ${isAdmin ? `<th class="border p-1 w-10 text-blue-700" ${DAILY_COMPACT_HIDDEN}>CP</th>` : ''}
                                    <th class="border p-1 w-8">M</th>
                                    ${isAdmin ? `<th class="border p-1 w-10 text-blue-700" ${DAILY_COMPACT_HIDDEN}>CP</th>` : ''}
                                    <th class="border p-1 w-8">Q</th>
                                    <th class="border p-1 w-8">S</th>
                                    <th class="border p-1 w-8">A</th>
                                    ${isAdmin ? `<th class="border p-1 w-10 text-blue-700" ${DAILY_COMPACT_HIDDEN}>CP</th>` : ''}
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
                    if (window.itEquipmentDailyShared && typeof window.itEquipmentDailyShared.syncAllStatuses === 'function') {
                        window.itEquipmentDailyShared.syncAllStatuses();
                    }
                    if (window.itEquipmentDailyShared && typeof window.itEquipmentDailyShared.bindScreenFit === 'function') {
                        window.itEquipmentDailyShared.bindScreenFit();
                    }
                    if (window.itEquipmentDailyShared && typeof window.itEquipmentDailyShared.updateFrequencyProgressButtons === 'function') {
                        window.itEquipmentDailyShared.updateFrequencyProgressButtons();
                    }
                    if (window.itEquipmentDailyShared && typeof window.itEquipmentDailyShared.hydrateDailyProgressButtons === 'function') {
                        window.itEquipmentDailyShared.hydrateDailyProgressButtons();
                    }
                }, 0);
            <\/script>
        </div>
    `;
}
function printForm(mode = 'admin') {
    const printArea = document.querySelector('.printable-area');
    if (!printArea) {
        alert('Daily Monitoring form is not available for printing.');
        return;
    }
    const printWindow = window.open('', '_blank', 'width=1400,height=900');
    if (!printWindow) {
        alert('Please allow pop-ups so the A4 portrait print preview can open.');
        return;
    }
    const clone = printArea.cloneNode(true);
    clone.style.zoom = '1';
    clone.style.width = '100%';
    clone.removeAttribute('data-daily-fit-sheet');
    clone.querySelectorAll('[data-daily-compact-hidden]').forEach(element => element.removeAttribute('hidden'));
    clone.querySelectorAll('[data-daily-print-colspan]').forEach(cell => {
        cell.colSpan = Number(cell.dataset.dailyPrintColspan);
        if (cell.dataset.dailyPrintHeading) cell.textContent = cell.dataset.dailyPrintHeading;
    });
    clone.querySelectorAll('[data-daily-print-percent]').forEach(label => {
        label.textContent = label.dataset.dailyPrintPercent;
    });
    // The large on-screen legend is useful while encoding but wastes print space.
    clone.querySelector('.daily-print-legend')?.remove();
    clone.querySelectorAll('.daily-signatory-name, .daily-signatory-designation').forEach(element=>{
        element.removeAttribute('contenteditable');
        element.removeAttribute('data-itsm-daily-editable');
        element.removeAttribute('oninput');
        element.removeAttribute('title');
    });
    // Convert textareas to plain printable text so browser textarea sizing
    // cannot stretch rows or create large blank areas across page breaks.
    const sourceTextareas = printArea.querySelectorAll('textarea');
    const clonedTextareas = clone.querySelectorAll('textarea');
    sourceTextareas.forEach((sourceField, index) => {
        const targetField = clonedTextareas[index];
        if (!targetField) return;
        const text = clone.ownerDocument.createElement('div');
        text.className = 'daily-print-text';
        text.textContent = String(sourceField.value || sourceField.textContent || '').trim();
        targetField.replaceWith(text);
    });
    // Convert CP dropdowns to U / I / blank only. Blank cells must print blank.
    const sourceSelects = printArea.querySelectorAll('select.daily-cp-select');
    const clonedSelects = clone.querySelectorAll('select.daily-cp-select');
    sourceSelects.forEach((sourceSelect, index) => {
        const targetSelect = clonedSelects[index];
        if (!targetSelect) return;
        const cp = normalizeCpValue(sourceSelect.value);
        const text = clone.ownerDocument.createElement('div');
        text.className = 'daily-print-cp';
        text.textContent = cp || '';
        targetSelect.replaceWith(text);
    });
    // Synchronize visible ✓ / X status symbols in the cloned copy.
    const sourceStatusInputs = printArea.querySelectorAll('.daily-status-value');
    const clonedStatusInputs = clone.querySelectorAll('.daily-status-value');
    sourceStatusInputs.forEach((sourceInput, index) => {
        const targetInput = clonedStatusInputs[index];
        if (!targetInput) return;
        const wrapper = targetInput.closest('.daily-status-cell');
        const symbol = wrapper?.querySelector('.daily-status-symbol');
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
        .daily-print-sheet {
            width: 100%;
            max-width: 281mm;
            margin: 0 auto;
            padding-top: 1.5mm;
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
        .daily-print-header {
            text-align: center !important;
            margin: 0 0 4mm 0 !important;
            padding: 0 !important;
        }
        .daily-print-header p {
            margin: 0.5px 0 !important;
            font-size: 7px !important;
            line-height: 1.1 !important;
        }
        .daily-print-header p:nth-child(2) {
            font-size: 8px !important;
            font-weight: 700 !important;
        }
        .daily-print-header h2 {
            margin: 2mm 0 0 !important;
            font-size: 10.5px !important;
            line-height: 1.1 !important;
        }
        .overflow-x-auto {
            overflow: visible !important;
        }
        table {
            width: 100% !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            border: 1.2px solid #000000 !important;
            font-size: 6.15px !important;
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
            padding: 0.95px 1.2px !important;
            vertical-align: middle !important;
            line-height: 1.08 !important;
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            overflow: hidden !important;
            word-break: normal !important;
            overflow-wrap: break-word !important;
        }
        th {
            text-align: center !important;
            font-size: 5.7px !important;
            font-weight: 700 !important;
            background: #f2f2f2 !important;
        }
        .daily-print-text {
            width: 100%;
            margin: 0;
            padding: 0;
            min-height: 0;
            font-size: 6.15px;
            line-height: 1.03;
            white-space: normal;
            overflow-wrap: break-word;
            color: #000000;
        }
        .daily-status-cell,
        .daily-cp-readonly,
        .daily-print-cp {
            width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            margin: 0 !important;
            padding: 0 !important;
            color: #000000 !important;
            background: transparent !important;
        }
        .daily-status-value {
            display: none !important;
        }
        .daily-status-symbol {
            display: inline-block !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 8px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
            color: #000000 !important;
        }
        .daily-print-cp,
        .daily-cp-readonly {
            font-size: 6.3px !important;
            line-height: 1 !important;
            font-weight: 700 !important;
        }
        /* Rebalance the table for landscape paper. */
        table th:nth-child(1),
        table td:nth-child(1) {
            width: 14mm !important;
        }
        table th:nth-child(2),
        table td:nth-child(2) {
            width: 25mm !important;
        }
        table th:nth-child(3),
        table td:nth-child(3) {
            width: 23mm !important;
        }
        table th:nth-child(4),
        table td:nth-child(4) {
            width: 78mm !important;
        }
        .daily-print-signatories {
            margin-top: 4mm !important;
            padding: 0 16mm !important;
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 28mm !important;
            font-size: 7px !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
        }
        .daily-print-signatories p {
            margin-top: 1mm !important;
            margin-bottom: 3mm !important;
        }
        .daily-print-signatories .border-b {
            border-bottom: 0.7px solid #000000 !important;
            padding-bottom: 1mm !important;
            font-size: 7.5px !important;
        }
        .daily-signatory-name {
            text-align:center !important;
            font-weight:700 !important;
            text-transform:uppercase !important;
            background:transparent !important;
            box-shadow:none !important;
            outline:none !important;
        }
        .daily-signatory-designation {
            margin-top:1mm !important;
            text-align:center !important;
            font-size:6.5px !important;
            font-style:italic !important;
            font-weight:400 !important;
            text-transform:none !important;
            background:transparent !important;
            box-shadow:none !important;
            outline:none !important;
        }
        .no-print {
            display: none !important;
        }
        @media print {
            body {
                margin: 0 !important;
                padding: 0 !important;
            }
            .daily-print-sheet {
                width: 100% !important;
            }
        }
    `;
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'daily-print-sheet', `Checklist date ${getSelectedDate()}`);
}
function scheduleAutoSave(snapshot = null) {
    const period = getSelectedDate();

    const localState = JSON.parse(JSON.stringify(snapshot || collectSaveState()));
    api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {
        let state;

        try {
            state = await prepareSafeWholeSaveState(
                localState,
                period
            );
        } catch (preflightError) {
            console.error(
                'IT Daily whole-record autosave cancelled:',
                preflightError
            );
            return;
        }

        const savedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';
        const savedAt = new Date().toISOString();

        state.__record_meta = {
            ...(state.__record_meta &&
            typeof state.__record_meta === 'object'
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
                    'IT Daily database API is unavailable.'
                );
            }

            const result = await api.post(
                'saveMaintenanceForm',
                {
                    form_type: FORM_TYPE,
                    formType: FORM_TYPE,
                    form_name: 'IT Daily Monitoring',
                    formName: 'IT Daily Monitoring',
                    role: 'shared',
                    period,
                    recordId: [
                        FORM_TYPE,
                        'shared',
                        period
                    ].join(':'),
                    saved_by: savedBy,
                    savedBy,
                    maintenanceEditSource: "editor",
                    data: state
                }
            );

            if (!result?.success) {
                throw new Error(
                    result?.error ||
                    result?.message ||
                    'IT Daily database save failed.'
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
                    'daily-monitoring-record-status'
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

            window.dispatchEvent(
                new CustomEvent(
                    'itsm:maintenance-refresh',
                    {
                        detail: {
                            formType: FORM_TYPE,
                            period,
                            source: 'it-daily-dedicated-sheet-autosave'
                        }
                    }
                )
            );
        } catch (error) {
            console.error(
                'IT Daily dedicated-sheet autosave failed:',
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
    const localState = collectSaveState();
    const period = getSelectedDate();

    let state;
    try {
        state = await prepareSafeWholeSaveState(
            localState,
            period
        );
    } catch (preflightError) {
        return {
            success: false,
            synced: false,
            error: preflightError?.message ||
                'Daily save was cancelled to protect newer maintenance statuses.'
        };
    }

    const savedBy =
        getCurrentSaverName() ||
        currentSavedBy ||
        'System User';
    const saveStartedAt = new Date().toISOString();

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
            error: 'IT Daily database API is unavailable.'
        };
    }

    const result = await api.post(
        'saveMaintenanceForm',
        {
            form_type: FORM_TYPE,
            formType: FORM_TYPE,
            form_name: 'IT Daily Monitoring',
            formName: 'IT Daily Monitoring',
            role: 'shared',
            period,
            recordId: [
                FORM_TYPE,
                'shared',
                period
            ].join(':'),
            saved_by: savedBy,
            savedBy,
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
                'daily-monitoring-record-status'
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

        window.dispatchEvent(
            new CustomEvent(
                'itsm:maintenance-refresh',
                {
                    detail: {
                        formType: FORM_TYPE,
                        period,
                        source: 'it-daily-dedicated-sheet-save'
                    }
                }
            )
        );
    }

    return result;
}

async function applyGpmpStatusUpdate(update = {}) {
    const rowKey =
        String(update.rowKey || '').trim();
    const freq =
        String(update.freq || '')
            .trim()
            .toLowerCase();
    const statusValue =
        normalizeStatusValue(update.status);
    const requestedDate =
        String(update.date || '').trim();
    const period =
        /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ? requestedDate
            : getSelectedDate();

    if (
        !rowKey ||
        !['d','w','m','q','s','a'].includes(freq)
    ) {
        return {
            success: false,
            synced: false,
            error: 'Invalid Daily IT GPMP target.'
        };
    }

    if (
        typeof api === 'undefined' ||
        typeof api.post !== 'function'
    ) {
        return {
            success: false,
            synced: false,
            error: 'IT Daily database API is unavailable.'
        };
    }

    /*
     * Frequency overrides must use the same dedicated-sheet endpoint
     * consumed by User Daily frequency drill-downs. This keeps Admin
     * override and User reload synchronized on the same occurrence key.
     */
    const periodKey =
        String(
            update.periodKey ||
            (
                freq === 'd'
                    ? period
                    : ''
            )
        ).trim();

    if (!periodKey) {
        return {
            success: false,
            synced: false,
            error: 'Daily IT frequency period key is required.'
        };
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
            auditTask:findDailyTaskMeta(rowKey),
            frequency: freq,
            freq,
            periodKey,
            status: statusValue,
            saved_by:
                getCurrentSaverName() ||
                currentSavedBy ||
                'System User',
            saved_by_role:
                String(window.currentUser?.role || '')
        }
    );

    if (result?.success && !update.deferRefresh) {
        currentRecordFound = true;
        currentLastUpdated =
            result.lastUpdated ||
            result.updated_at ||
            result.updatedAt ||
            new Date().toISOString();
        currentSavedBy =
            getCurrentSaverName() ||
            currentSavedBy ||
            'System User';

        if (freq === 'd') {
            clearDailyMonthMemory(
                period.slice(0, 7)
            );
        }

        window.dispatchEvent(
            new CustomEvent(
                'itsm:maintenance-refresh',
                {
                    detail: {
                        formType: FORM_TYPE,
                        period,
                        rowKey,
                        frequency: freq,
                        periodKey,
                        source: 'it-daily-admin-override'
                    }
                }
            )
        );
    }

    return result;
}

function getGpmpArticleDefinition(){
    const state=loadState();

    const articles=dailyPlan
        .map((article,articleIndex)=>{
            if(isStructureDeleted(article))return null;

            const rows=[];

            (Array.isArray(article.components)?article.components:[])
                .forEach((component,componentIndex)=>{
                    if(isStructureDeleted(component))return;

                    (Array.isArray(component.specifics)?component.specifics:[])
                        .forEach((specific,specificIndex)=>{
                            if(isStructureDeleted(specific))return;

                            (Array.isArray(specific.tasks)?specific.tasks:[])
                                .forEach((task,taskIndex)=>{
                                    if(isStructureDeleted(task))return;

                                    const rowKey=
                                        `daily:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`;

                                    rows.push({
                                        id:String(task?.id||rowKey),
                                        rowId:String(task?.id||rowKey),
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

            return{
                id:String(article?.id||`daily_article_${articleIndex}`),
                article:String(article.article||'').trim(),
                rows
            };
        })
        .filter(Boolean);

    return{
        key:'daily_it',
        title:'IT Equipment Maintenance Monitoring (Daily)',
        formType:FORM_TYPE,
        period:getDailyMonthKey(),
        articles
    };
}

function getDefaultGpmpArticleDefinition(){
    const articles=dailyPlan
        .map((article,articleIndex)=>{
            if(isStructureDeleted(article))return null;

            const rows=[];

            (Array.isArray(article.components)?article.components:[])
                .forEach((component,componentIndex)=>{
                    if(isStructureDeleted(component))return;

                    (Array.isArray(component.specifics)?component.specifics:[])
                        .forEach((specific,specificIndex)=>{
                            if(isStructureDeleted(specific))return;

                            (Array.isArray(specific.tasks)?specific.tasks:[])
                                .forEach((task,taskIndex)=>{
                                    if(isStructureDeleted(task))return;

                                    const rowKey=
                                        `daily:${articleIndex}:${componentIndex}:${specificIndex}:${taskIndex}`;

                                    rows.push({
                                        id:String(task?.id||rowKey),
                                        rowId:String(task?.id||rowKey),
                                        rowKey,
                                        component:String(component.name||'').trim(),
                                        specific:String(specific.name||'').trim(),
                                        task:String(task.text||'').trim(),
                                        checks:{d:'',w:'',m:'',q:'',s:'',a:''}
                                    });
                                });
                        });
                });

            return{
                id:String(article?.id||`daily_article_${articleIndex}`),
                article:String(article.article||'').trim(),
                rows
            };
        })
        .filter(Boolean);

    return{
        key:'daily_it',
        title:'IT Equipment Maintenance Monitoring (Daily)',
        formType:FORM_TYPE,
        period:getDailyMonthKey(),
        articles
    };
}

async function refreshCurrentDateFromDatabase(){
    if (!document.querySelector('[data-daily-fit-sheet]')) return false;
    if (window.itPortal && (window.itPortal.getCurrentPage() !== 'maintenance' ||
        window.itPortal.getCurrentMaintenanceView() !== 'daily')) return false;
    const monthKey = getDailyMonthKey();
    await Promise.all([
        loadDate(getSelectedDate(), currentMode, {force:true, rerender:true}),
        loadDailyMonthRecords(monthKey, {force:true}).then(records => {
            if (!records || monthKey !== getDailyMonthKey() || !document.querySelector('[data-daily-fit-sheet]')) return;
            updateDailyProgressButtons(monthKey, records);
            const dialog = document.getElementById('daily-month-drilldown-dialog');
            if (dialog?.open && dialog.dataset.dailyMonthRowKey) {
                renderDailyMonthDialog(dialog.dataset.dailyMonthRowKey, dialog.dataset.dailyMonthEditable === '1', records);
            }
        })
    ]);
    return true;
}

if (typeof window !== 'undefined' && !window.__itsmDailyDatabaseRefreshBound) {
    window.__itsmDailyDatabaseRefreshBound = true;
    const refreshDaily = event => {
        if (event.detail?.source === 'it-occurrence-confirmed') return;
        const formType = event.detail?.formType || event.detail?.record?.formType;
        if (formType && formType !== FORM_TYPE) return;
        void refreshCurrentDateFromDatabase().catch(error => console.warn('IT Daily refresh failed:', error));
    };
    window.addEventListener('itsm:maintenance-refresh', refreshDaily);
    window.addEventListener('maintenancecloud:remote-record', refreshDaily);
}

function registerDailyWithStructureManager() {
    if (
        typeof window === 'undefined' ||
        window.__itsmDailyStructureManagerRegistered
    ) {
        return !!window?.__itsmDailyStructureManagerRegistered;
    }

    const manager =
        getMaintenanceStructureManager();

    if (
        !manager ||
        typeof manager.registerPlan !== 'function'
    ) {
        return false;
    }

    try {
        manager.registerPlan({
            id: 'it_daily',
            label: 'IT Equipment Maintenance Monitoring (Daily)',

            supportedTypes: [
                'article',
                'general',
                'specific',
                'task'
            ],

            hierarchyLevels: [
                'article',
                'general',
                'specific',
                'task'
            ],

            taskParentType: 'specific',

            getPlan: () => dailyPlan,

            getMode: () => currentMode,

            canManage: () => currentMode === 'admin',

            persistStructure:
                persistStructureToDatabase,

            rerender: () => {
                rerenderCurrentForm(currentMode);

                window.requestAnimationFrame(() => {
                    syncAllStatuses();
                    bindScreenFit();
                    fitScreenForm();
                    hydrateDailyProgressButtons({ force: true });
                    updateFrequencyProgressButtons();
                });

                return true;
            }
        });

        window.__itsmDailyStructureManagerRegistered = true;

        console.info(
            '[IT Daily] Registered with MaintenanceStructureManager',
            manager.version || 'unknown-version'
        );

        return true;
    } catch (error) {
        console.error(
            '[IT Daily] Structure manager registration failed:',
            error
        );
        return false;
    }
}

/* All portals consume the same shared plan structure. */
window.maintenanceCloud?.registerStructureConsumer?.(
    'it_daily',
    () => dailyPlan,
    reason => {
        if (reason === 'saved') return;
        window.setTimeout(() => {
            if (window.currentUser?.role === 'IT Personnel' &&
                (window.itPortal?.getCurrentPage() !== 'maintenance' ||
                    window.itPortal?.getCurrentMaintenanceView() !== 'daily')) return;
            loadDate(getSelectedDate(), currentMode, {
                force: true, rerender: true
            }).catch(error => console.warn(
                '[IT Daily] Structure refresh deferred:', error
            ));
        }, 1100);
    }
);

registerDailyWithStructureManager();

if (
    typeof window !== 'undefined' &&
    !window.__itsmDailyStructureManagerRetryStarted
) {
    window.__itsmDailyStructureManagerRetryStarted = true;

    let attempts = 0;

    const retryRegistration =
        window.setInterval(() => {
            attempts += 1;

            if (
                registerDailyWithStructureManager() ||
                attempts >= 20
            ) {
                window.clearInterval(
                    retryRegistration
                );

                if (
                    window.__itsmDailyStructureManagerRegistered
                ) {
                    rerenderCurrentForm(currentMode);
                }
            }
        }, 250);
}

return {
    version: 'it-daily-compact-admin-progress',
    scheduleAutoSave,
    render,
    save,
    printForm,
    cycleStatus,
    cycleCp,
    syncStatus,
    syncAllStatuses,
    fitScreenForm,
    bindScreenFit,
    initialize,
    loadDate,
    refreshCurrentDateFromDatabase,
    getSelectedDate,
    getDailyMonthKey,
    setDailyCalendarPeriod,
    renderDateRecordBar,
    applyGpmpStatusUpdate,
    openDailyMonthDrilldown,
    closeDailyMonthDrilldown,
    cycleDailyMonthStatus,
    hydrateDailyProgressButtons,
    loadDailyMonthRecords,
    clearDailyMonthMemory,
    calculateDailyTaskMonthSummary,
    openFrequencyPeriodDrilldown,
    closeFrequencyPeriodDrilldown,
    cycleFrequencyPeriodStatus,
    updateFrequencyProgressButtons,
    calculateFrequencyPeriodSummary,
    getGpmpArticleDefinition,
    getFrequencyPeriodItems,
    getDefaultGpmpArticleDefinition,
    hydrateStructureFromDatabase,
    persistStructureToDatabase,
    registerDailyWithStructureManager
};

})();










