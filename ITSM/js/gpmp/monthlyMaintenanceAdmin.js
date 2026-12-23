const monthlyMaintenanceAdmin = {
    confirmedRecords: Object.create(null),
    pendingPatches: new Map(),
    recordLoadState: 'loading',
    selectedDateKey: 'itsm_form_gpmp:admin:selected_date',
    legacySelectedDateKey: 'itsm_form_gpmp:selected_date',
    formType: 'gpmp_master_record',
    formName: 'GPMP Master Record',
    currentDate: '',
    currentLastUpdated: '',
    currentSavedBy: '',
    currentRecordFound: false,
    loadSequence: 0,
    initializationTimer: 0,
    renderingLoadedRecord: false,
    patchBaselineState: null,
    patchReady: false, 
    linkedRefreshSequence: 0,
    lastRenderedPeriod: '',
    dailyItDatabaseMonitor: {
        year: 0,
        month: -1,
        recordsByPeriod: {},
        loading: false,
        loadedAt: 0,
        error: ''
    },
    weeklyItDatabaseMonitor: {
        year: 0,
        records: [],
        loading: false,
        loadedAt: 0,
        error: ''
    },
    monthlyItDatabaseMonitor: {
        year: 0,
        records: [],
        loading: false,
        loadedAt: 0,
        error: ''
    },
    annualItDatabaseMonitor: {
        year: 0,
        records: [],
        loading: false,
        loadedAt: 0,
        error: ''
    },

    gpmpUserSyncLocked: false,

    isGpmpUserSyncLocked() {
        return this.gpmpUserSyncLocked === true;
    },

    async _logClientAuditEvent(eventCode, payload = {}) {
        if (typeof api === 'undefined' || typeof api.post !== 'function') return false;

        const request = {
            event_code: String(eventCode || '').trim(),
            module: String(payload.module || 'GPMP'),
            record_id: String(payload.recordId || payload.record_id || ''),
            field_path: String(payload.fieldPath || payload.field_path || ''),
            old_value: payload.oldValue ?? payload.old_value ?? '',
            new_value: payload.newValue ?? payload.new_value ?? '',
            details: String(payload.details || ''),
            metadata: payload.metadata && typeof payload.metadata === 'object'
                ? payload.metadata
                : {},
            user_id: window.currentUser?.userId || window.currentUser?.id || '',
            user: window.currentUser?.name || '',
            name: window.currentUser?.name || '',
            role: window.currentUser?.role || 'Admin',
            source: 'Admin',
            device: navigator?.userAgent || ''
        };

        try {
            const result = await api.post('logApprovedClientAuditEvent', request);
            if (!result?.success) {
                console.warn('[Audit Trail] Client event was not recorded:', eventCode, result);
                return false;
            }
            return true;
        } catch (error) {
            console.warn('[Audit Trail] Client event logging failed:', eventCode, error);
            return false;
        }
    },

    _updateGpmpUserSyncLockUi() {
        const locked = this.isGpmpUserSyncLocked();
        const button = document.getElementById('gpmp-user-sync-lock-button');
        const status = document.getElementById('gpmp-user-sync-lock-status');

        if (button) {
            button.setAttribute('aria-pressed', locked ? 'true' : 'false');
            button.className = locked
                ? 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2'
                : 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-800 shadow-sm transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2';
            button.innerHTML = locked
                ? '<i class="fa-solid fa-lock"></i><span>Unlock User Sync</span>'
                : '<i class="fa-solid fa-lock-open"></i><span>Lock User Sync</span>';
            button.title = locked
                ? 'User maintenance changes are frozen on this GPMP Admin view. Click to unlock and resync.'
                : 'Freeze User maintenance changes from rendering on this GPMP Admin view.';
        }

        if (status) {
            status.className = locked
                ? 'inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800'
                : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700';
            status.innerHTML = locked
                ? '<i class="fa-solid fa-lock"></i> User Sync Locked'
                : '<i class="fa-solid fa-arrows-rotate"></i> User Sync Live';
        }
    },

    async toggleGpmpUserSyncLock() {
        const nextLocked = !this.isGpmpUserSyncLocked();
        this.gpmpUserSyncLocked = nextLocked;
        this._updateGpmpUserSyncLockUi();

        const selectedYear = Number(this.getSelectedYear?.()) || new Date().getFullYear();
        void this._logClientAuditEvent(
            nextLocked ? 'system.lock.enabled' : 'system.lock.disabled',
            {
                module:'GPMP Monitoring',
                recordId:`gpmp_master_record:shared:${selectedYear}`,
                fieldPath:'gpmp.user_sync_lock',
                oldValue:nextLocked ? 'Unlocked' : 'Locked',
                newValue:nextLocked ? 'Locked' : 'Unlocked',
                details:nextLocked
                    ? `Locked GPMP User Sync for CY ${selectedYear}. User-originated maintenance changes will not render automatically on the Admin GPMP view while locked.`
                    : `Unlocked GPMP User Sync for CY ${selectedYear}. The Admin GPMP view will resume synchronization from the maintenance database.`,
                metadata:{
                    control:'gpmp_user_sync',
                    year:selectedYear,
                    locked:Boolean(nextLocked)
                }
            }
        );

        if (nextLocked) {
            console.info('[GPMP Admin] User sync locked. Automatic User-originated rendering is paused.');
            return true;
        }

        console.info('[GPMP Admin] User sync unlocked. Resynchronizing selected year from database.');

        if (this.dailyItDatabaseMonitor) this.dailyItDatabaseMonitor.loadedAt = 0;
        if (this.weeklyItDatabaseMonitor) this.weeklyItDatabaseMonitor.loadedAt = 0;
        if (this.monthlyItDatabaseMonitor) this.monthlyItDatabaseMonitor.loadedAt = 0;
        if (this.annualItDatabaseMonitor) this.annualItDatabaseMonitor.loadedAt = 0;

        try {
            await this.refreshCurrentYearFromDatabase({ force: true });
            return true;
        } catch (error) {
            console.error('[GPMP Admin] Unlock resync failed:', error);
            return false;
        }
    },

    renderForm(options = {}) {
        const isITPersonnel = window.currentUser?.role === 'IT Personnel';
        const preparedBy = isITPersonnel
            ? this.escapeHtml(this.loadState()?.preparedBy ?? '')
            : 'LAURENCE R. ARIMADO';
        const yearly = window.gpmpYearlySummary;
        const userSyncLocked = this.isGpmpUserSyncLocked();
        if(!yearly && !userSyncLocked && !options.skipAnnualDatabaseRefresh){
            this._scheduleAnnualItDatabaseMonitorRefresh(false);
        }
        if(!yearly && !userSyncLocked && !options.skipMonthlyDatabaseRefresh){
            this._scheduleMonthlyItDatabaseMonitorRefresh(false);
        }
        if(!yearly && !userSyncLocked && !options.skipWeeklyDatabaseRefresh){
            this._scheduleWeeklyItDatabaseMonitorRefresh(false);
        }
        if(!yearly && !userSyncLocked && !options.skipDailyDatabaseRefresh){
            this._scheduleDailyItDatabaseMonitorRefresh(false);
        }
        if (!options.skipInitialize && !this.renderingLoadedRecord) {
            window.clearTimeout(this.initializationTimer);
            this.initializationTimer = window.setTimeout(() => {
                try {
                    this.initializeDateRecord();
                } catch (error) {
                    console.error('GPMP database initialization failed:', error);
                }
            }, 0);
        }
        return `
            <div class="gpmp-maintenance-shell space-y-5">
                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div class="min-w-0">
                            <div class="mb-1 flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                    <i class="fa-solid fa-calendar-check"></i>
                                    Preventive Maintenance
                                </span>
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                    <i class="fa-solid fa-user-shield"></i>
                                    Admin / IT Focal
                                </span>
                                <span id="gpmp-user-sync-lock-status"
                                      class="${this.isGpmpUserSyncLocked()
                                        ? 'inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800'
                                        : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700'}">
                                    ${this.isGpmpUserSyncLocked()
                                        ? '<i class="fa-solid fa-lock"></i> User Sync Locked'
                                        : '<i class="fa-solid fa-arrows-rotate"></i> User Sync Live'}
                                </span>
                            </div>
                            <h3 class="text-lg font-bold text-slate-900">General Preventive Maintenance Plan</h3>
                            <p id="gpmp-record-status" role="status"
                               class="mt-1 text-xs font-semibold ${this.recordLoadState==='unavailable'?'text-red-600':'text-slate-600'}">
                                ${this.escapeHtml(this.getRecordStatusText())}
                            </p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                ${yearly ? 'Yearly completion percentages from the shared maintenance records.' : 'Consolidated master view of the maintenance plans. Admin may edit maintenance text, status cells, remarks and budget directly in the GPMP.'}
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button"
                                    id="gpmp-user-sync-lock-button"
                                    aria-pressed="${this.isGpmpUserSyncLocked() ? 'true' : 'false'}"
                                    onclick="monthlyMaintenanceAdmin.toggleGpmpUserSyncLock()"
                                    title="${this.isGpmpUserSyncLocked()
                                        ? 'User maintenance changes are frozen on this GPMP Admin view. Click to unlock and resync.'
                                        : 'Freeze User maintenance changes from rendering on this GPMP Admin view.'}"
                                    class="${this.isGpmpUserSyncLocked()
                                        ? 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2'
                                        : 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-800 shadow-sm transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2'}">
                                <i class="fa-solid ${this.isGpmpUserSyncLocked() ? 'fa-lock' : 'fa-lock-open'}"></i>
                                <span>${this.isGpmpUserSyncLocked() ? 'Unlock User Sync' : 'Lock User Sync'}</span>
                            </button>
                            <button type="button"
                                    onclick="monthlyMaintenanceAdmin.generateRepairHistoryExcel(this)"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2">
                                <i class="fa-solid fa-file-excel"></i>
                                Repair History Excel
                            </button>
                            <button type="button"
                                    onclick="monthlyMaintenanceAdmin.printForm()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2">
                                <i class="fa-solid fa-print"></i>
                                Print A4
                            </button>
                        </div>
                    </div>
                </section>
                <section class="grid grid-cols-1 gap-3 lg:grid-cols-3 no-print">
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                <i class="fa-solid fa-check-double"></i>
                            </div>
                            <div>
                                ${yearly ? `<p class="text-xs font-bold text-slate-800">Yearly Completion</p><p class="mt-1 text-xs leading-5 text-slate-500">Each percentage combines the checks due in the selected year. <button type="button" class="font-semibold text-blue-700 hover:underline" onclick="router.load('gpmp_monitoring')">Open GPMP Monitoring</button> for individual checks.</p>` : `<p class="text-xs font-bold text-slate-800">Status Cycle</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Admin may click any maintenance status cell:
                                    <strong class="text-slate-700">blank → ✓ → X → blank</strong>.
                                </p>`}
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <i class="fa-solid fa-note-sticky"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Status / Remarks</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Encode remarks directly in each maintenance item as needed.
                                </p>
                            </div>
                        </div>
                    </div>
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-coins"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Annual Budget</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Enter each budget amount; the Total Annual Budget is computed automatically.
                                </p>
                            </div>
                        </div>
                    </div>
                </section>
                <style>
                    .gpmp-status-cell {
                        min-height: 28px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        user-select: none;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }
                    .gpmp-status-cell:hover {
                        background: #eff6ff;
                        box-shadow: inset 0 0 0 1px #bfdbfe;
                    }
                    .gpmp-status-cell.is-checked {
                        background: #ecfdf5 !important;
                    }
                    .gpmp-status-cell.is-x {
                        background: #fef2f2 !important;
                    }
                    .gpmp-status-value {
                        display: none !important;
                    }
                    .gpmp-status-symbol {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        min-width: 20px;
                        min-height: 20px;
                        font-size: 18px;
                        line-height: 1;
                        font-weight: 800;
                        color: #047857;
                    }
                    .gpmp-status-symbol.is-x {
                        font-size: 16px;
                        color: #b91c1c;
                    }
                    [data-gpmp-fit-host] {
                        overflow-x: auto;
                        overflow-y: hidden;
                    }
                    [data-gpmp-fit-sheet] {
                        transform-origin: top left;
                    }
                    .gpmp-screen-table {
                        min-width: 1180px;
                        table-layout: fixed;
                        border-collapse: collapse;
                    }
                    .gpmp-screen-table th,
                    .gpmp-screen-table td {
                        border-color: #cbd5e1 !important;
                    }
                    .gpmp-screen-table thead th {
                        background: #f8fafc !important;
                        color: #475569;
                        font-weight: 800;
                        letter-spacing: .035em;
                    }
                    .gpmp-screen-table tbody tr:hover > td {
                        background-color: #f8fafc;
                    }
                    .gpmp-note,
                    .budget-input,
                    #total-annual-budget {
                        font-size: 10px;
                    }
                    .gpmp-admin-editable{outline:none;cursor:text;transition:background-color .15s ease,box-shadow .15s ease}
                    .gpmp-admin-editable:hover{background:#f8fafc!important}
                    .gpmp-admin-editable:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                    [data-gpmp-signature]{min-height:20px;cursor:text}
                    [data-gpmp-signature]:hover{background:#f8fafc!important}
                    [data-gpmp-signature]:focus{background:#fef9c3!important}
                    .gpmp-note:hover,
                    .budget-input:hover {
                        background: #f8fafc !important;
                    }
                    .gpmp-note:focus,
                    .budget-input:focus {
                        background: #fef9c3 !important;
                        box-shadow: inset 0 0 0 1px #fde68a;
                    }
                    @media (max-width: 899px) {
                        [data-gpmp-fit-sheet] {
                            width: max-content !important;
                            zoom: 1 !important;
                        }
                    }

                    .gpmp-daily-summary-card{
                        user-select:none!important;
                        -webkit-user-select:none!important;
                        -ms-user-select:none!important;
                        outline:none;
                    }
                    .gpmp-daily-summary-card:focus-visible{
                        box-shadow:0 0 0 2px rgba(59,130,246,.25);
                    }
                    .gpmp-daily-db-calendar-dialog{
                        width:min(1320px,calc(100vw - 36px));
                        max-width:1320px;
                        border:0;
                        border-radius:18px;
                        padding:0;
                        overflow:hidden;
                        box-shadow:0 28px 90px rgba(15,23,42,.35)
                    }
                    .gpmp-daily-db-calendar-dialog::backdrop{
                        background:rgba(15,23,42,.58);
                        backdrop-filter:blur(2px)
                    }
                    .gpmp-daily-calendar-panel{
                        background:#fff;
                        max-height:min(90vh,920px);
                        overflow:auto
                    }
                    .gpmp-daily-calendar-header{
                        position:sticky;
                        top:0;
                        z-index:4;
                        display:flex;
                        justify-content:space-between;
                        gap:18px;
                        padding:20px 22px;
                        background:#eff6ff;
                        border-bottom:1px solid #dbeafe
                    }
                    .gpmp-daily-calendar-eyebrow{
                        margin:0;
                        color:#2563eb;
                        font-size:9px;
                        font-weight:900;
                        letter-spacing:.08em
                    }
                    .gpmp-daily-calendar-header h3{
                        margin:5px 0 0;
                        font-size:18px;
                        font-weight:900;
                        color:#0f172a
                    }
                    .gpmp-daily-calendar-header p:last-child{
                        margin:5px 0 0;
                        color:#64748b;
                        font-size:11px
                    }
                    .gpmp-daily-calendar-close{
                        width:38px;
                        height:38px;
                        border:1px solid #cbd5e1;
                        border-radius:10px;
                        background:#fff;
                        color:#64748b;
                        font-size:24px;
                        cursor:pointer
                    }
                    .gpmp-daily-calendar-summary{
                        display:grid;
                        grid-template-columns:repeat(4,minmax(0,1fr));
                        gap:12px;
                        padding:16px 22px 0
                    }
                    .gpmp-daily-calendar-summary>div{
                        border:1px solid #e2e8f0;
                        border-radius:12px;
                        padding:12px 14px;
                        background:#fff
                    }
                    .gpmp-daily-calendar-summary span{
                        display:block;
                        color:#94a3b8;
                        font-size:8px;
                        font-weight:900;
                        text-transform:uppercase;
                        letter-spacing:.05em
                    }
                    .gpmp-daily-calendar-summary strong{
                        display:block;
                        margin-top:4px;
                        color:#0f172a;
                        font-size:18px;
                        font-weight:900
                    }
                    .gpmp-daily-calendar-grid{
                        display:grid;
                        grid-template-columns:repeat(7,minmax(120px,1fr));
                        gap:10px;
                        padding:16px 22px 20px
                    }
                    .gpmp-daily-calendar-day{
                        min-height:124px;
                        border:1px solid #e2e8f0;
                        border-radius:12px;
                        display:flex;
                        flex-direction:column;
                        align-items:center;
                        justify-content:flex-start;
                        padding:12px 8px
                    }
                    .gpmp-daily-calendar-date{
                        font-size:12px;
                        font-weight:900
                    }
                    .gpmp-daily-calendar-dow{
                        margin-top:2px;
                        font-size:8px;
                        opacity:.7
                    }
                    .gpmp-daily-calendar-symbol{
                        margin-top:18px;
                        font-size:26px;
                        line-height:1;
                        font-weight:900
                    }
                    .gpmp-daily-calendar-status{
                        margin-top:auto;
                        font-size:8px;
                        font-weight:900;
                        text-transform:uppercase;
                        text-align:center
                    }
                    .gpmp-daily-calendar-day.is-checked{
                        background:#ecfdf5;
                        border-color:#a7f3d0;
                        color:#047857
                    }
                    .gpmp-daily-calendar-day.is-x{
                        background:#fef2f2;
                        border-color:#fecaca;
                        color:#b91c1c
                    }
                    .gpmp-daily-calendar-day.is-pending{
                        background:#fffbeb;
                        border-color:#fde68a;
                        color:#b45309
                    }
                    .gpmp-daily-calendar-day.is-upcoming,
                    .gpmp-daily-calendar-day.is-locked{
                        background:#f1f5f9;
                        border-color:#e2e8f0;
                        color:#94a3b8
                    }
                    .gpmp-daily-calendar-blank{
                        min-height:124px
                    }
                    .gpmp-daily-frequency-grid{
                        display:grid;
                        grid-template-columns:repeat(6,minmax(130px,1fr));
                        gap:10px;
                        padding:16px 22px 20px
                    }
                    .gpmp-daily-frequency-period{
                        min-height:124px;
                        border:1px solid #e2e8f0;
                        border-radius:12px;
                        display:flex;
                        flex-direction:column;
                        align-items:center;
                        justify-content:flex-start;
                        padding:12px 8px
                    }
                    .gpmp-daily-frequency-period-code{
                        font-size:12px;
                        font-weight:900
                    }
                    .gpmp-daily-frequency-period-sub{
                        margin-top:2px;
                        font-size:8px;
                        opacity:.7
                    }
                    .gpmp-daily-frequency-period.is-checked{
                        background:#ecfdf5;
                        border-color:#a7f3d0;
                        color:#047857
                    }
                    .gpmp-daily-frequency-period.is-x{
                        background:#fef2f2;
                        border-color:#fecaca;
                        color:#b91c1c
                    }
                    .gpmp-daily-frequency-period.is-pending{
                        background:#fffbeb;
                        border-color:#fde68a;
                        color:#b45309
                    }
                    .gpmp-daily-frequency-period.is-upcoming{
                        background:#f1f5f9;
                        border-color:#e2e8f0;
                        color:#94a3b8
                    }
                    @media(max-width:900px){
                        .gpmp-daily-frequency-grid{
                            grid-template-columns:repeat(3,minmax(110px,1fr))
                        }
                    }
                    .gpmp-daily-calendar-legend{
                        display:flex;
                        flex-wrap:wrap;
                        gap:18px;
                        padding:0 22px 20px;
                        color:#64748b;
                        font-size:9px;
                        font-weight:700
                    }
                    @media(max-width:900px){
                        .gpmp-daily-calendar-grid{
                            grid-template-columns:repeat(4,minmax(100px,1fr))
                        }
                        .gpmp-daily-calendar-summary{
                            grid-template-columns:repeat(2,minmax(0,1fr))
                        }
                    }
                    @media print {
                        .gpmp-print-year {
                            display: block !important;
                        }
                        .gpmp-status-cell,
                        .gpmp-status-cell.is-checked,
                        .gpmp-status-cell.is-x {
                            background: transparent !important;
                            box-shadow: none !important;
                        }
                        .gpmp-status-symbol,
                        .gpmp-status-symbol.is-x {
                            color: #000 !important;
                        }
                    }
                </style>
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-gpmp-fit-host>
                    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p class="text-xs font-bold text-slate-800">GPMP Master Worksheet</p>
                            <p class="mt-0.5 text-[11px] text-slate-500">
                                The worksheet automatically fits the available desktop width. Horizontal scrolling remains available on smaller screens.
                            </p>
                        </div>
                        <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <i class="fa-solid fa-table-columns"></i>
                            Official form layout
                        </div>
                    </div>
                    <div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-gpmp-fit-sheet>
                        <div class="gpmp-print-header px-4 pb-4 pt-6 text-center">
                            <p class="text-xs uppercase text-slate-600">Republic of the Philippines</p>
                            <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY</p>
                            <p class="text-xs uppercase font-bold text-slate-900">ALBAY PROVINCIAL OFFICE</p>
                            <p class="text-[10px] italic text-slate-500">Rawis Legazpi City</p>
                            <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">GENERAL PREVENTIVE MAINTENANCE PLAN</h2>
                            <div class="mt-2 flex items-center justify-center gap-2 no-print">
                                <label for="gpmp-year-selector" class="text-[10px] font-bold uppercase tracking-wide text-slate-500">For the Year</label>
                                <div class="relative">
                                    <i class="fa-regular fa-calendar absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none"></i>
                                    <select id="gpmp-year-selector"
                                            onchange="monthlyMaintenanceAdmin.changeYear(this.value)"
                                            class="h-8 min-w-[110px] appearance-none rounded-md border border-slate-300 bg-white pl-7 pr-7 text-center text-[11px] font-black text-slate-800 outline-none transition hover:border-blue-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                                        ${this.renderYearOptions()}
                                    </select>
                                    <i class="fa-solid fa-chevron-down absolute right-2.5 top-1/2 -translate-y-1/2 text-[8px] text-slate-400 pointer-events-none"></i>
                                </div>
                            </div>
                            <p class="gpmp-print-year mt-1 hidden text-[10px] font-bold uppercase text-slate-600">For the Year ${this.getSelectedYear()}</p>
                        </div>
                        <div class="overflow-x-auto">
                            <table class="gpmp-screen-table w-full border-collapse border border-slate-300" ${isITPersonnel ? '' : 'data-gpmp-worksheet-layout'}>
                                <thead>
                                    <tr class="text-center text-[10px] font-bold uppercase">
                                        <th class="border p-2 w-32" rowspan="2">ARTICLES</th>
                                        <th class="border p-2 w-48" rowspan="2">COMPONENT</th>
                                        <th class="border p-2" rowspan="2">TASK</th>
                                        <th class="border p-1" colspan="6">FREQUENCY</th>
                                        <th class="border p-2 w-48" rowspan="2">STATUS / REMARKS</th>
                                        <th class="border p-2 w-28" rowspan="2">BUDGET</th>
                                    </tr>
                                    <tr class="text-center text-[10px] font-bold uppercase">
                                        <th class="border p-1 w-6 cursor-help" title="Daily">D</th>
                                        <th class="border p-1 w-6 cursor-help" title="Weekly">W</th>
                                        <th class="border p-1 w-6 cursor-help" title="Monthly">M</th>
                                        <th class="border p-1 w-6 cursor-help" title="Quarterly">Q</th>
                                        <th class="border p-1 w-6 cursor-help" title="Semi-Annual">S</th>
                                        <th class="border p-1 w-6 cursor-help" title="Annual">A</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr data-gpmp-print-category class="bg-slate-100 font-bold italic"><td colspan="11" class="border p-1 text-blue-900 uppercase">I. IT Monitoring & Biometrics</td></tr>
                                    ${this.renderDailyItGpmpRows(yearly)}
                                    ${this.renderWeeklyItGpmpRows(yearly)}
                                    ${this.renderMonthlyItGpmpRows(yearly)}
                                    ${this.renderAnnualItGpmpRows(yearly)}
                                    ${yearly ? yearly.renderNonIT(this, 'biometric_pm', { admin: true }) : this.renderBiometricGpmpRows(isITPersonnel)}

                                    <tr data-gpmp-print-category class="bg-slate-100 font-bold italic"><td colspan="11" class="border p-1 text-blue-900 uppercase">II. Housekeeping & Sanitation</td></tr>
                                    ${yearly ? yearly.renderNonIT(this, 'housekeeping_pm', { admin: true }) : this.renderHousekeepingGpmpRows()}
                                    ${yearly ? yearly.renderNonIT(this, 'waste_disposal_pm', { admin: true }) : this.renderWasteDisposalGpmpRows(isITPersonnel)}

                                    <tr data-gpmp-print-category class="bg-slate-100 font-bold italic"><td colspan="11" class="border p-1 text-blue-900 uppercase">III. Facilities, Building & Plumbing</td></tr>
                                    ${yearly ? yearly.renderNonIT(this, 'building_grounds_pm', { admin: true }) : this.renderBuildingGroundsGpmpRows(isITPersonnel)}
                                    ${yearly ? yearly.renderNonIT(this, 'plumbing_pm', { admin: true }) : this.renderPlumbingGpmpRows()}

                                    <tr data-gpmp-print-category class="bg-slate-100 font-bold italic"><td colspan="11" class="border p-1 text-blue-900 uppercase">IV. Electrical, Lighting & Air-Conditioning</td></tr>
                                    ${yearly ? yearly.renderNonIT(this, 'lighting_pm', { admin: true }) : this.renderLightingGpmpRows()}
                                    ${yearly ? yearly.renderNonIT(this, 'aircon_pm', { admin: true }) : this.renderAirconGpmpRows()}

                                    <tr data-gpmp-print-category class="bg-slate-100 font-bold italic"><td colspan="11" class="border p-1 text-blue-900 uppercase">V. Transport & Power (Vehicle & Generator)</td></tr>
                                    ${yearly ? yearly.renderNonIT(this, 'vehicle_pm', { admin: true }) : this.renderVehicleGpmpRows()}
                                    ${yearly ? yearly.renderNonIT(this, 'generator_pm', { admin: true }) : this.renderGeneratorGpmpRows()}
                                </tbody>
                                <tfoot>
                                    <tr class="bg-amber-50 font-bold text-sm">
                                        <td colspan="10" class="border p-3 text-right uppercase">TOTAL ANNUAL BUDGET:</td>
                                        <td class="border p-2">
                                            <input type="text"
                                                   id="total-annual-budget"
                                                   value="-"
                                                   class="w-full bg-transparent outline-none text-right font-bold text-red-600 p-1"
                                                   oninput="monthlyMaintenanceAdmin.scheduleAutoSave()">
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                        <div class="gpmp-print-legend mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 px-4 text-[10px] text-slate-500">
                            <span><strong class="text-slate-700">Frequency:</strong> D = Daily · W = Weekly · M = Monthly · Q = Quarterly · S = Semi-Annual · A = Annual</span>
                            <span>${yearly ? 'Percentage = completed checks ÷ checks due · — = no checks due or frequency not applicable' : `<strong class="text-slate-700">Status:</strong> ✓ = Accomplished / Inspected · X = Not Accomplished / Not Inspected`}</span>
                        </div>
                        <div class="gpmp-print-signatures grid grid-cols-1 gap-10 px-8 pb-8 pt-10 sm:grid-cols-2">
                            <div class="text-center">
                                <p class="mb-6 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>
                                <div contenteditable="true"
                                     spellcheck="false"
                                     data-gpmp-editable-text=""
                                     data-gpmp-signature="preparedBy"
                                     class="gpmp-admin-editable border-b border-slate-500 pb-1 text-xs font-bold uppercase text-slate-800"
                                     title="Click to edit Prepared By"
                                     style="min-height:1.25em"
                                     oninput="monthlyMaintenanceAdmin.scheduleSignatorySave()">${preparedBy}</div>
                                <p class="mt-1 text-[10px] italic text-slate-500">${isITPersonnel ? '' : 'IT Focal'}</p>
                            </div>
                            <div class="text-center">
                                <p class="mb-6 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>
                                <div contenteditable="true"
                                     spellcheck="false"
                                     data-gpmp-editable-text=""
                                     data-gpmp-signature="approvedBy"
                                     class="gpmp-admin-editable border-b border-slate-500 pb-1 text-xs font-bold uppercase text-slate-800"
                                     title="Click to edit Approved By"
                                     oninput="monthlyMaintenanceAdmin.scheduleSignatorySave()">MARIA BELLBA B. ATIENZA</div>
                                <p class="mt-1 text-[10px] italic text-slate-500">Supervising TESDS</p>
                            </div>
                        </div>
                    </div>
                </section>
                <script>
                    setTimeout(function () {
                        if (window.monthlyMaintenanceAdmin) {
                            if (typeof window.monthlyMaintenanceAdmin.enableAdminEditing === 'function') window.monthlyMaintenanceAdmin.enableAdminEditing();
                            if (typeof window.monthlyMaintenanceAdmin.calculateTotal === 'function') window.monthlyMaintenanceAdmin.calculateTotal();
                            if (typeof window.monthlyMaintenanceAdmin._updateGpmpUserSyncLockUi === 'function') window.monthlyMaintenanceAdmin._updateGpmpUserSyncLockUi();
                            const yearSelector=document.getElementById('gpmp-year-selector');
                            if(yearSelector)yearSelector.value=window.monthlyMaintenanceAdmin.getSelectedYear();
                            if (typeof window.monthlyMaintenanceAdmin.fitScreenForm === 'function') {
                                window.monthlyMaintenanceAdmin.bindScreenFit();
                                window.monthlyMaintenanceAdmin.fitScreenForm();
                            }
                        }
                    }, 0);
                <\/script>
            </div>
        `;
    },
    getHousekeepingArticle() {
        try {
            if (typeof window !== 'undefined' &&
                window.housekeepingScheduleShared &&
                typeof window.housekeepingScheduleShared.getGpmpArticleDefinition === 'function') {
                return window.housekeepingScheduleShared.getGpmpArticleDefinition();
            }
        } catch (error) {
            console.warn('GPMP could not read Housekeeping current state:', error);
        }
        try {
            if (typeof window !== 'undefined' &&
                window.housekeepingScheduleShared &&
                typeof window.housekeepingScheduleShared.getDefaultGpmpArticleDefinition === 'function') {
                return window.housekeepingScheduleShared.getDefaultGpmpArticleDefinition();
            }
        } catch (error) {
            console.warn('GPMP could not read Housekeeping structure:', error);
        }
        return { key:'housekeeping_pm', article:'HOUSEKEEPING', rows:[] };
    },
    openLinkedArticle(formType) {
        const target=String(formType||'').trim();
        if(!target)return;
        const checklistWeek = target === 'weekly_it' ? this._weeklyDbChecklistWeek() : '';
        if (checklistWeek && typeof window.openITMaintenancePlan === 'function') {
            return window.openITMaintenancePlan('weekly', { period: checklistWeek });
        }
        if(target==='building_grounds_pm'&&typeof window!=='undefined'&&window.BuildingGroundsSchedule&&typeof window.BuildingGroundsSchedule.open==='function'){
            const selector=document.getElementById('form-selector')||document.querySelector('#app-content select');
            window.BuildingGroundsSchedule.open(selector instanceof HTMLSelectElement?selector:undefined);
            return;
        }
        if(target==='plumbing_pm'&&typeof views!=='undefined'&&typeof views.switchMaintenanceForm==='function'){
            views.switchMaintenanceForm('plumbing_pm');
            window.requestAnimationFrame(()=>document.getElementById('maintenance-form-display')?.scrollIntoView({behavior:'smooth',block:'start'}));
            return;
        }
        if(target==='biometric_pm'&&typeof window!=='undefined'&&window.BiometricSchedule&&typeof window.BiometricSchedule.open==='function'){
            const selector=document.getElementById('form-selector')||document.querySelector('#app-content select');
            window.BiometricSchedule.open(selector instanceof HTMLSelectElement?selector:undefined);
            return;
        }
        if(target==='waste_disposal_pm'&&typeof window!=='undefined'&&window.WasteDisposalSchedule&&typeof window.WasteDisposalSchedule.open==='function'){
            const selector=document.getElementById('form-selector')||document.querySelector('#app-content select');
            window.WasteDisposalSchedule.open(selector instanceof HTMLSelectElement?selector:undefined);
            return;
        }
        if(typeof views!=='undefined'&&typeof views.switchMaintenanceForm==='function'){
            views.switchMaintenanceForm(target);
            window.requestAnimationFrame(()=>{
                document.getElementById('maintenance-form-display')?.scrollIntoView({behavior:'smooth',block:'start'});
            });
            return;
        }
        window.dispatchEvent(new CustomEvent('itsm:open-maintenance-form',{detail:{formType:target}}));
    },
    escapeHtml(value) {
        return String(value??'')
            .replace(/&/g,'&amp;')
            .replace(/</g,'&lt;')
            .replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;')
            .replace(/'/g,'&#039;');
    },
    renderPlanIndicatorRow(formType,label,category,theme='blue',icon='fa-screwdriver-wrench'){
        const tones={
            emerald:{row:'bg-emerald-50',border:'border-emerald-200',text:'text-emerald-800',link:'text-emerald-700 hover:text-emerald-900'},
            blue:{row:'bg-blue-50',border:'border-blue-200',text:'text-blue-800',link:'text-blue-700 hover:text-blue-900'},
            amber:{row:'bg-amber-50',border:'border-amber-200',text:'text-amber-800',link:'text-amber-700 hover:text-amber-900'},
            violet:{row:'bg-violet-50',border:'border-violet-200',text:'text-violet-800',link:'text-violet-700 hover:text-violet-900'},
            slate:{row:'bg-slate-50',border:'border-slate-300',text:'text-slate-800',link:'text-slate-700 hover:text-slate-900'}
        };
        const c=tones[theme]||tones.blue;
        return `<tr data-gpmp-print-plan="${this.escapeHtml(label)}" class="${c.row}"><td colspan="11" class="border ${c.border} px-3 py-2"><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2"><span class="inline-flex items-center gap-1.5 rounded-md border ${c.border} bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${c.text}"><i class="fa-solid ${icon}"></i>${this.escapeHtml(label)} Maintenance Plan</span><span class="text-[10px] font-semibold text-slate-500">${this.escapeHtml(category)}</span></div><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('${formType}')" class="inline-flex items-center gap-1.5 text-[10px] font-bold ${c.link}">Open ${this.escapeHtml(label)}<i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></button></div></td></tr>`;
    },
    generateLinkedStatusCell(value,componentIndex,taskIndex,freq) {
        const status=this.normalizeStatus(value);
        const frequency=String(freq||'').trim().toLowerCase();
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="housekeeping_pm" data-component-index="${Number(componentIndex)}" data-task-index="${Number(taskIndex)}" data-frequency="${this.escapeHtml(frequency)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    renderHousekeepingGpmpRows() {
        const article=this.getHousekeepingArticle();
        const rows=Array.isArray(article?.rows)?article.rows:[];
        const total=rows.length;
        if(!total){
            return `<tr><td class="border p-2 text-center font-bold"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('housekeeping_pm')" class="font-bold text-blue-700 underline underline-offset-2 hover:text-blue-900">HOUSEKEEPING</button></td><td colspan="10" class="border p-3 text-slate-500">Housekeeping maintenance structure is unavailable.</td></tr>`;
        }
        const groups=new Map();
        rows.forEach(row=>{
            if(!groups.has(row.componentIndex))groups.set(row.componentIndex,[]);
            groups.get(row.componentIndex).push(row);
        });
        const date=this.getSelectedDate();
        const frequencies=['d','w','m','q','s','a'];
        const periods=frequencies.map(freq=>window.housekeepingScheduleShared?.resolveGpmpPeriodKey?.(freq,date));
        let html=this.renderPlanIndicatorRow('housekeeping_pm','Housekeeping','Housekeeping & Sanitation','emerald','fa-broom');
        let articleRendered=false;
        groups.forEach(tasks=>{
            tasks.forEach((task,taskIndex)=>{
                html+='<tr>';
                const firstTask=!articleRendered;
                if(!articleRendered){
                    html+=`<td rowspan="${total}" class="border p-2 font-bold text-center align-middle"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('housekeeping_pm')" title="Open Housekeeping Maintenance Schedule" class="group inline-flex items-center justify-center gap-1.5 font-bold text-blue-700 underline decoration-blue-300 underline-offset-2 transition hover:text-blue-900"><span>HOUSEKEEPING</span><i class="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-70"></i></button></td>`;
                    articleRendered=true;
                }
                if(taskIndex===0){
                    html+=`<td rowspan="${tasks.length}" class="border p-2 align-middle">${this.escapeHtml(task.component||'')}</td>`;
                }
                html+=`<td class="border p-2">${this.escapeHtml(task.task||task.text||'')}</td>`;
                frequencies.forEach((freq,index)=>{
                    const bucket=task.checks?.[freq];
                    const status=bucket&&typeof bucket==='object'?bucket[periods[index]]:bucket;
                    html+=this.generateLinkedStatusCell(status,task.componentIndex,task.taskIndex,freq);
                });
                html+=`<td class="border p-1"><input type="text" data-gpmp-key="housekeeping_pm:note:${this.escapeHtml(String(task.id))}" class="gpmp-note w-full bg-transparent outline-none p-1" placeholder="Enter status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></td>`;
                if(firstTask){
                    html+=`<td rowspan="${total}" class="border p-2"><input type="text" data-gpmp-key="housekeeping_pm:budget" value="-" inputmode="decimal" autocomplete="off" title="Enter Housekeeping annual budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim() === '-') this.value = ''; this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
                }
                html+='</tr>';
            });
        });
        return html;
    },
    getWasteDisposalArticle(){
        try{
            if(typeof window!=='undefined'&&window.WasteDisposalSchedule&&typeof window.WasteDisposalSchedule.getGpmpArticleDefinition==='function')return window.WasteDisposalSchedule.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Waste Disposal current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.WasteDisposalSchedule&&typeof window.WasteDisposalSchedule.getDefaultGpmpArticleDefinition==='function')return window.WasteDisposalSchedule.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Waste Disposal structure:',error);}
        return{key:'waste_disposal_pm',article:'WASTE DISPOSAL',task:'',monthLabels:[],weeks:Array.from({length:12},()=>Array(5).fill('')),legacyMonthly:[]};
    },
    renderWasteDisposalWeeklyStatus(value,monthIndex,weekIndex,taskId=''){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Admin editable: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="waste_disposal_pm" data-task-id="${this.escapeHtml(taskId)}" data-month-index="${Number(monthIndex)}" data-week-index="${Number(weekIndex)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div>`;
    },
    summarizeWasteDisposalStatuses(values){
        const list=Array.isArray(values)?values:[];
        let checked=0,x=0,pending=0;
        list.forEach(value=>{const status=this.normalizeStatus(value);if(status==='checked')checked+=1;else if(status==='x')x+=1;else pending+=1;});
        return{total:list.length,checked,x,pending};
    },
    renderWasteDisposalGpmpRows(showComponentColumn = false){
        const article=this.getWasteDisposalArticle();
        const labels=Array.from({length:12},(_,i)=>article?.monthLabels?.[i]||['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'][i]);
        const year=Number(article?.year)||Number(this.getSelectedYear());
        const activeTasks=(Array.isArray(article?.tasks)?article.tasks:[{
            id:'waste_task_0001',text:article?.task||'Disposal of garbage/Waste baskets, clean and dry',
            component:article?.article||'Waste Disposal',weeks:article?.weeks||[]
        }]).filter(task=>task?.deleted!==true&&task?.__deleted!==true&&String(task?.text||'').trim());
        const components=(Array.isArray(article?.components)?article.components:[])
            .filter(group=>group?.deleted!==true&&group?.__deleted!==true);
        const taskMap=new Map(activeTasks.map(task=>[String(task.id),task]));
        const includedTaskIds=new Set();
        const groups=components.map(group=>{
            const tasks=(group.tasks||[]).filter(task=>task?.deleted!==true&&task?.__deleted!==true)
                .map(task=>taskMap.get(String(task.id))).filter(Boolean);
            tasks.forEach(task=>includedTaskIds.add(String(task.id)));
            return{component:group.component||'Waste Disposal',tasks};
        });
        activeTasks.filter(task=>!includedTaskIds.has(String(task.id))).forEach(task=>{
            groups.push({component:task.component||'Waste Disposal',tasks:[task]});
        });
        if(!groups.length)groups.push({component:article?.article||'Waste Disposal',tasks:[]});
        const totalRows=groups.reduce((sum,group)=>sum+Math.max(1,group.tasks.length*5),0);
        const weeklyValues=[];
        let articleRendered=false;
        const weeklyBody=groups.map(group=>{
            if(!group.tasks.length){
                const first=!articleRendered;
                articleRendered=true;
                const component = this.escapeHtml(group.component);
                return `<tr>${first?`<td rowspan="${totalRows}" class="border border-slate-300 p-2 text-center align-middle font-black uppercase">${this.escapeHtml(article?.article||'WASTE DISPOSAL')}</td>`:''}
                    ${showComponentColumn ? `<td class="border p-2 text-left">${component}</td>` : ''}
                    <td class="border p-2 italic text-slate-500">${showComponentColumn ? '' : `<strong>${component}</strong><br>`}No task yet</td>
                    <td colspan="13" class="border p-2 text-slate-400">Add a Task in the Waste Disposal plan to begin monitoring.</td></tr>`;
            }
            return group.tasks.map((task,taskIndex)=>Array.from({length:5},(_,weekIndex)=>{
                const first=!articleRendered;
                articleRendered=true;
                const cells=Array.from({length:12},(_,monthIndex)=>{
                    const days=new Date(year,monthIndex+1,0).getDate();
                    if(weekIndex*7+1>days)return `<td class="border border-slate-300 bg-slate-100 text-center text-slate-300" title="Week ${weekIndex+1} is unavailable for ${this.escapeHtml(labels[monthIndex])}">—</td>`;
                    const value=task?.weeks?.[monthIndex]?.[weekIndex]||'';
                    weeklyValues.push(value);
                    return `<td class="border border-slate-300 p-0 text-center" title="${this.escapeHtml(labels[monthIndex])} W${weekIndex+1}">${this.renderWasteDisposalWeeklyStatus(value,monthIndex,weekIndex,task.id)}</td>`;
                }).join('');
                return `<tr>${first?`<td rowspan="${totalRows}" class="border border-slate-300 p-2 text-center align-middle font-black uppercase">${this.escapeHtml(article?.article||'WASTE DISPOSAL')}</td>`:''}
                    ${showComponentColumn && taskIndex===0 && weekIndex===0 ? `<td rowspan="${group.tasks.length*5}" class="border border-slate-300 p-2 text-left align-middle">${this.escapeHtml(group.component)}</td>` : ''}
                    ${weekIndex===0 ? `<td rowspan="5" class="border border-slate-300 p-2 ${showComponentColumn ? 'text-left' : 'text-center'} align-middle">
                        ${!showComponentColumn && groups.length>1 && taskIndex===0 ? `<div class="font-bold">${this.escapeHtml(group.component)}</div>` : ''}${this.escapeHtml(task.text)}
                    </td>` : ''}
                    <th class="border border-slate-300 p-2 text-center font-bold">W${weekIndex+1}</th>${cells}</tr>`;
            }).join('')).join('');
        }).join('');
        const summary=this.summarizeWasteDisposalStatuses(weeklyValues);
        const hasLegacy=Array.isArray(article?.legacyMonthly)&&article.legacyMonthly.some(value=>this.normalizeStatus(value));
        let html=this.renderPlanIndicatorRow('waste_disposal_pm','Waste Disposal','Housekeeping & Sanitation','emerald','fa-trash-can');
        html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div><div class="text-[11px] font-black uppercase tracking-wide text-slate-800">${this.escapeHtml(article?.title||'Waste Disposal Maintenance Schedule')}</div><div class="mt-0.5 text-[10px] text-slate-500">Frequency – Weekly · W1–W5 per month · CY ${this.escapeHtml(article?.year||year)}</div></div>
                <button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('waste_disposal_pm')" class="text-[10px] font-bold text-blue-700 hover:text-blue-900">Open Waste Disposal Plan <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></button>
            </div>
            <div class="overflow-x-auto p-2"><table class="w-full min-w-[1080px] border-collapse text-[9px]" data-gpmp-waste-weekly>
                <thead>
                    <tr class="bg-slate-100 font-bold uppercase text-slate-700">
                        <th rowspan="2" class="border border-slate-300 p-2 ${showComponentColumn ? 'w-36' : 'w-40'}">Articles</th>
                        ${showComponentColumn ? '<th rowspan="2" class="border border-slate-300 p-2 w-40">Component</th>' : ''}
                        <th rowspan="2" class="border border-slate-300 p-2 ${showComponentColumn ? 'w-56' : 'w-64'}">Task</th>
                        <th colspan="13" class="border border-slate-300 p-2">Frequency – Weekly</th>
                    </tr>
                    <tr class="bg-slate-50 font-semibold text-slate-600"><th class="border border-slate-300 p-1 w-12">Week</th>${labels.map(label=>`<th class="border border-slate-300 p-1 min-w-[62px]">${this.escapeHtml(label)}</th>`).join('')}</tr>
                </thead>
                <tbody>${weeklyBody}</tbody>
            </table></div>
            ${hasLegacy?`<div class="mx-2 mb-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] text-amber-800">Historical month-only Waste Disposal statuses are preserved separately and are not counted as weekly completion.</div>`:''}
            <div class="grid grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_2fr_220px]">
                <div class="rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px]"><span class="font-bold text-slate-700">Weekly monitoring:</span> ${summary.checked}/${summary.total} accomplished · <span class="font-bold text-red-600">${summary.x} X</span> · ${summary.pending} pending</div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><input type="text" data-gpmp-key="waste_disposal_pm:note" class="gpmp-note w-full bg-transparent p-1 text-[10px] outline-none" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><div class="text-[9px] font-bold uppercase text-slate-400">Annual Budget</div><input type="text" data-gpmp-key="waste_disposal_pm:budget" value="-" inputmode="decimal" autocomplete="off" class="budget-input w-full bg-transparent p-1 text-right text-[11px] font-bold outline-none" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div>
            </div>
        </div></td></tr>`;
        return html;
    },
    getBuildingGroundsArticle(){
        try{
            if(typeof window!=='undefined'&&window.BuildingGroundsSchedule&&typeof window.BuildingGroundsSchedule.getGpmpArticleDefinition==='function')return window.BuildingGroundsSchedule.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Building & Grounds current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.BuildingGroundsSchedule&&typeof window.BuildingGroundsSchedule.getDefaultGpmpArticleDefinition==='function')return window.BuildingGroundsSchedule.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Building & Grounds structure:',error);}
        return{key:'building_grounds_pm',article:'BUILDING AND GROUNDS',groups:[],monthLabels:[]};
    },
    renderBuildingGroundsReadOnlyStatus(value,gi,m,ri,slot,rowId=''){
        const v=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${v==='checked'?'is-checked':''} ${v==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)"><input type="hidden" class="gpmp-status-value" value="${v}" data-linked-source="building_grounds_pm" data-row-id="${this.escapeHtml(rowId)}" data-group-index="${gi}" data-row-index="${ri}" data-month-index="${m}" data-slot-index="${slot}"><span class="gpmp-status-symbol ${v==='x'?'is-x':''}">${this.statusSymbol(v)}</span></div>`;
    },
    summarizeBuildingGroundsStatuses(values){
      let checked=0,x=0,pending=0;
      values.forEach(value=>{const s=this.normalizeStatus(value);if(s==='checked')checked++;else if(s==='x')x++;else pending++;});
      return {total:values.length,checked,x,pending};
    },
    switchBuildingDailyMonth(select){
      const host=select?.closest?.('.gpmp-plan-matrix');
      if(!host)return;
      const selected=Number(select.value);
      if(!Number.isInteger(selected)||selected<0||selected>11)return;
      host.querySelectorAll('[data-building-daily-month]').forEach(panel=>{
        panel.hidden=Number(panel.dataset.buildingDailyMonth)!==selected;
      });
    },
    renderBuildingGroundsGpmpRows(useMonthPicker = false){
      const article=this.getBuildingGroundsArticle();
      const groups=Array.isArray(article?.groups)?article.groups:[];
      const year=Number(article?.year||this.getSelectedDate?.().slice(0,4)||new Date().getFullYear());
      const monthLabels=Array.from({length:12},(_,m)=>article?.monthLabels?.[m]||['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'][m]);
      const isValidDay=(m,d)=>{const date=new Date(year,m,d);return date.getFullYear()===year&&date.getMonth()===m&&date.getDate()===d&&date.getDay()>=1&&date.getDay()<=4;};
      const weeklyCount=m=>new Date(year,m+1,0).getDate()>28?5:4;
      const values=[];
      let tables='';
      const selectedDate=this.getSelectedDate?.()||'';
      const monthFromSelectedDate=/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
        ?Number(selectedDate.slice(5,7))-1
        :new Date().getMonth();
      const activeDailyMonth=Number.isInteger(monthFromSelectedDate)&&monthFromSelectedDate>=0&&monthFromSelectedDate<12
        ?monthFromSelectedDate:0;
      if (useMonthPicker) {
        const monthOptions=monthLabels.map((label,m)=>`<option value="${m}" ${m===activeDailyMonth?'selected':''}>${this.escapeHtml(label)} ${year}</option>`).join('');
        tables+=`<div class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2"><div><strong class="text-[10px] uppercase">Daily Maintenance</strong><div class="text-[9px] text-slate-500">Choose a month to view its daily checklist · Monday–Thursday only</div></div><label class="flex items-center gap-2 text-[10px] font-semibold">Month <select class="rounded border border-slate-300 bg-white px-2 py-1 text-[10px]" aria-label="Building daily GPMP month" onchange="monthlyMaintenanceAdmin.switchBuildingDailyMonth(this)">${monthOptions}</select></label></div>`;
      }
      const dailyRows=groups[0]?.rows||[];
      for(let m=0;m<12;m++){
        dailyRows.forEach(task=>Array.from({length:31},(_,d)=>{if(isValidDay(m,d+1))values.push(task?.dailyDates?.[m]?.[d]||'');}));
        if (!useMonthPicker && m !== activeDailyMonth) continue;

        const monthText=this.escapeHtml(monthLabels[m]);
        const rows=Array.from({length:5},(_,w)=>dailyRows.map((task,ri)=>{
          const cells=Array.from({length:7},(_,offset)=>{
            const d=w*7+offset+1;
            if(!isValidDay(m,d))return `<td class="border bg-slate-100 text-center text-slate-400" title="Unavailable">—</td>`;
            const v=task?.dailyDates?.[m]?.[d-1]||'';
            return `<td class="border p-0 text-center"><div class="text-[8px] text-slate-500">${d}</div>${this.renderBuildingGroundsReadOnlyStatus(v,0,m,Number.isInteger(Number(task.rowIndex))?Number(task.rowIndex):ri,d-1,task.rowId||task.id||'')}</td>`;
          }).join('');
          return `<tr><th class="border p-1 text-[9px]">${ri===0?'W'+(w+1):''}</th><td class="border p-1 text-left text-[9px]"><strong>${this.escapeHtml(task.component)}</strong><div class="text-slate-500">${this.escapeHtml(task.task)}</div></td>${cells}</tr>`;
        }).join('')).join('');
        const caption = useMonthPicker ? '' : `<caption class="border border-slate-200 bg-slate-50 px-3 py-2 text-left font-bold text-slate-800">Daily · ${monthText} ${year}</caption>`;
        const table = `<table class="w-full min-w-[650px] border-collapse text-[9px]">${caption}<thead><tr><th class="border p-1 w-10">Week</th><th class="border p-1 w-48">Component / Task</th>${Array.from({length:7},(_,i)=>`<th class="border p-1">Day ${i+1}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
        tables += useMonthPicker
          ? `<details data-building-daily-month="${m}" class="my-2 rounded-lg border border-slate-200 bg-white" ${m===activeDailyMonth?'open':'hidden'}><summary class="cursor-pointer bg-slate-50 px-3 py-2 text-[10px] font-bold text-slate-800">DAILY · ${monthText} ${year} · ${dailyRows.length} tasks <span class="font-normal text-slate-500">(click to expand/collapse)</span></summary><div class="overflow-x-auto p-2">${table}</div></details>`
          : `<div data-building-daily-month="${m}" class="my-2 overflow-x-auto">${table}</div>`;
      }
      const weekly=groups[1];
      (weekly?.rows||[]).forEach((task,ri)=>{
        const body=Array.from({length:5},(_,w)=>`<tr><th class="border p-1">W${w+1}</th>${Array.from({length:12},(_,m)=>{
          if(w>=weeklyCount(m))return '<td class="border bg-slate-200 text-center text-slate-500">—</td>';
          const v=task?.weeklyDates?.[m]?.[w]||'';values.push(v);
          return `<td class="border p-0">${this.renderBuildingGroundsReadOnlyStatus(v,1,m,Number.isInteger(Number(task.rowIndex))?Number(task.rowIndex):ri,w,task.rowId||task.id||'')}</td>`;
        }).join('')}</tr>`).join('');
        tables+=`<div class="mt-3 text-[10px] font-bold">WEEKLY · ${this.escapeHtml(task.component)} — ${this.escapeHtml(task.task)}</div><div class="overflow-x-auto"><table class="w-full min-w-[860px] border-collapse text-[9px]"><thead><tr><th class="border p-1">Week</th>${monthLabels.map(label=>`<th class="border p-1">${this.escapeHtml(label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
      });
      const monthly=groups[2];
      const monthlyBody=(monthly?.rows||[]).map((task,ri)=>`<tr><td class="border p-2">${this.escapeHtml(task.component)}</td><td class="border p-2">${this.escapeHtml(task.task)}</td>${ri===0?Array.from({length:12},(_,m)=>{const v=monthly?.months?.[m]||'';values.push(v);return `<td rowspan="${monthly.rows.length}" class="border p-0">${this.renderBuildingGroundsReadOnlyStatus(v,2,m,ri,0)}</td>`;}).join(''):''}</tr>`).join('');
      tables+=`<div class="mt-3 text-[10px] font-bold">MONTHLY</div><div class="overflow-x-auto"><table class="w-full min-w-[980px] border-collapse text-[9px]"><thead><tr><th class="border p-1">Component</th><th class="border p-1">Task</th>${monthLabels.map(label=>`<th class="border p-1">${this.escapeHtml(label)}</th>`).join('')}</tr></thead><tbody>${monthlyBody}</tbody></table></div>`;
      const stats=this.summarizeBuildingGroundsStatuses(values);
      let html=this.renderPlanIndicatorRow('building_grounds_pm','Building & Grounds','Facilities Maintenance','blue','fa-building');
      html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix"><div class="flex items-center justify-between gap-2 bg-slate-50 border-b px-3 py-2"><div><div class="text-[11px] font-black uppercase">BUILDING AND GROUNDS PREVENTIVE MAINTENANCE · CY ${year}</div><div class="text-[10px] text-slate-500">Daily: Monday–Thursday only · Weekly: W1–W5 · Monthly: January–December</div></div><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('building_grounds_pm')" class="text-[10px] font-bold text-blue-700">Open Building Plan</button></div><div class="p-3">${tables}</div><div class="grid grid-cols-1 gap-2 border-t bg-slate-50 p-3 lg:grid-cols-[1fr_2fr_220px]"><div class="rounded border bg-white p-2 text-[10px]"><strong>Overall:</strong> ${stats.checked}/${stats.total} completed · ${stats.x} X · ${stats.pending} pending</div><div class="rounded-md border border-slate-200 bg-white px-2 py-1"><input type="text" data-gpmp-key="building_grounds_pm:note" class="gpmp-note w-full bg-transparent p-1 text-[10px] outline-none" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div><div class="rounded-md border border-slate-200 bg-white px-2 py-1"><div class="text-[9px] font-bold uppercase text-slate-400">Annual Budget</div><input type="text" data-gpmp-key="building_grounds_pm:budget" value="-" class="budget-input w-full bg-transparent p-1 text-right text-[11px] font-bold outline-none" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div></div></div></td></tr>`;
      return html;
    },
    getPlumbingArticle(){
        try{
            if(typeof window!=='undefined'&&window.plumbingScheduleShared&&typeof window.plumbingScheduleShared.getGpmpArticleDefinition==='function')return window.plumbingScheduleShared.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Plumbing current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.plumbingScheduleShared&&typeof window.plumbingScheduleShared.getDefaultGpmpArticleDefinition==='function')return window.plumbingScheduleShared.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Plumbing structure:',error);}
        return{key:'plumbing_pm',article:'PLUMBING',weeklyRows:[],monthlyRows:[],weeklyLabels:[],monthlyLabels:[]};
    },
    renderPlumbingReadOnlyStatus(value,group,rowIndex,monthIndex){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Admin editable: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="plumbing_pm" data-group="${this.escapeHtml(group)}" data-row-index="${Number(rowIndex)}" data-month-index="${Number(monthIndex)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div>`;
    },
    summarizePlumbingStatuses(rows){
        const values=(Array.isArray(rows)?rows:[]).flatMap(row=>Array.isArray(row?.statuses)?row.statuses:[]);
        let checked=0,x=0,pending=0;
        values.forEach(value=>{const status=this.normalizeStatus(value);if(status==='checked')checked+=1;else if(status==='x')x+=1;else pending+=1;});
        return{total:values.length,checked,x,pending};
    },
    renderPlumbingPlanRows(rows,labels,group){
        const list=Array.isArray(rows)?rows:[];
        return list.map((row,rowIndex)=>`<tr>${row?.first?`<td rowspan="${Number(row?.articleRowspan||1)}" class="border border-slate-300 p-2 align-top font-bold text-slate-700">${this.escapeHtml(row?.article||'')}</td>`:''}<td class="border border-slate-300 p-2">${this.escapeHtml(row?.task||'')}</td>${Array.from({length:12},(_,i)=>`<td class="border border-slate-300 p-0">${this.renderPlumbingReadOnlyStatus(row?.statuses?.[i],group,rowIndex,i)}</td>`).join('')}</tr>`).join('');
    },
    renderPlumbingGpmpRows(){
        const article=this.getPlumbingArticle();
        const weeklyRows=Array.isArray(article?.weeklyRows)?article.weeklyRows:[];
        const monthlyRows=Array.isArray(article?.monthlyRows)?article.monthlyRows:[];
        const weeklyLabels=Array.from({length:12},(_,i)=>article?.weeklyLabels?.[i]||'');
        const monthlyLabels=Array.from({length:12},(_,i)=>article?.monthlyLabels?.[i]||'');
        let html=this.renderPlanIndicatorRow('plumbing_pm','Plumbing','Facilities Maintenance','blue','fa-faucet-drip');
        if(!weeklyRows.length&&!monthlyRows.length)return html+`<tr><td colspan="11" class="border p-3 text-slate-500">Plumbing maintenance structure is unavailable.</td></tr>`;
        const weeklySummary=this.summarizePlumbingStatuses(weeklyRows);
        const monthlySummary=this.summarizePlumbingStatuses(monthlyRows);
        html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div><div class="text-[11px] font-black uppercase tracking-wide text-slate-800">${this.escapeHtml(article?.title||'Plumbing System Maintenance Schedule')}</div><div class="mt-0.5 text-[10px] text-slate-500">Source: Plumbing Maintenance Plan · CY ${this.escapeHtml(article?.year||'')}</div></div>
                <button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('plumbing_pm')" class="text-[10px] font-bold text-blue-700 hover:text-blue-900">Open Plumbing Plan <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></button>
            </div>
            <div class="overflow-x-auto"><table class="w-full min-w-[1600px] border-collapse text-[9px]">
                <thead>
                    <tr class="bg-slate-100 font-bold uppercase text-slate-700"><th class="border border-slate-300 p-2 w-40">Articles</th><th class="border border-slate-300 p-2 w-[360px]">Task</th><th colspan="12" class="border border-slate-300 p-2">Frequency (Weekly)</th></tr>
                    <tr class="bg-slate-50 font-semibold text-slate-600"><th class="border border-slate-300 p-1"></th><th class="border border-slate-300 p-1"></th>${weeklyLabels.map(label=>`<th class="border border-slate-300 p-2 min-w-[95px] leading-tight">${this.escapeHtml(label)}</th>`).join('')}</tr>
                </thead>
                <tbody>
                    ${this.renderPlumbingPlanRows(weeklyRows,weeklyLabels,'weekly')}
                    <tr class="bg-slate-100 font-bold uppercase text-slate-700"><td colspan="2" class="border border-slate-300 p-2"></td><td colspan="12" class="border border-slate-300 p-2 text-center">Frequency (Monthly)</td></tr>
                    <tr class="bg-slate-50 font-semibold text-slate-600"><td class="border border-slate-300 p-1"></td><td class="border border-slate-300 p-1"></td>${monthlyLabels.map(label=>`<td class="border border-slate-300 p-2 text-center min-w-[95px]">${this.escapeHtml(label)}</td>`).join('')}</tr>
                    ${this.renderPlumbingPlanRows(monthlyRows,monthlyLabels,'monthly')}
                </tbody>
            </table></div>
            <div class="grid grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_1fr_2fr_220px]">
                <div class="rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px]"><span class="font-bold text-slate-700">Weekly:</span> ${weeklySummary.checked}/${weeklySummary.total} accomplished · <span class="font-bold text-red-600">${weeklySummary.x} X</span> · ${weeklySummary.pending} pending</div>
                <div class="rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px]"><span class="font-bold text-slate-700">Monthly:</span> ${monthlySummary.checked}/${monthlySummary.total} accomplished · <span class="font-bold text-red-600">${monthlySummary.x} X</span> · ${monthlySummary.pending} pending</div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><input type="text" data-gpmp-key="plumbing_pm:note" class="gpmp-note w-full bg-transparent p-1 text-[10px] outline-none" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><div class="text-[9px] font-bold uppercase text-slate-400">Annual Budget</div><input type="text" data-gpmp-key="plumbing_pm:budget" value="-" inputmode="decimal" autocomplete="off" class="budget-input w-full bg-transparent p-1 text-right text-[11px] font-bold outline-none" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div>
            </div>
        </div></td></tr>`;
        return html;
    },
    getLightingArticle(){
        try{
            if(typeof window!=='undefined'&&window.lightingScheduleShared&&typeof window.lightingScheduleShared.getGpmpArticleDefinition==='function'){
                return window.lightingScheduleShared.getGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Lighting current state:',error);
        }
        try{
            if(typeof window!=='undefined'&&window.lightingScheduleShared&&typeof window.lightingScheduleShared.getDefaultGpmpArticleDefinition==='function'){
                return window.lightingScheduleShared.getDefaultGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Lighting structure:',error);
        }
        return{key:'lighting_pm',article:'LIGHTING SYSTEM',rows:[]};
    },
    renderLightingGpmpRows(){
        const article=this.getLightingArticle();
        const rows=Array.isArray(article?.rows)?article.rows:[];
        if(!rows.length){
            return `<tr><td class="border p-2 text-center font-bold"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('lighting_pm')" class="font-bold text-blue-700 underline underline-offset-2 hover:text-blue-900">LIGHTING SYSTEM</button></td><td colspan="10" class="border p-3 text-slate-500">Lighting maintenance structure is unavailable.</td></tr>`;
        }
        let html=this.renderPlanIndicatorRow('lighting_pm','Lighting System','Electrical, Lighting & Air-Conditioning','amber','fa-lightbulb');
        rows.forEach((row,index)=>{
            html+='<tr>';
            if(index===0){
                html+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center align-middle"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('lighting_pm')" title="Open Lighting System Maintenance Schedule" class="group inline-flex items-center justify-center gap-1.5 font-bold text-blue-700 underline decoration-blue-300 underline-offset-2 transition hover:text-blue-900"><span>LIGHTING SYSTEM</span><i class="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-70"></i></button></td>`;
            }
            html+=`<td class="border p-2 align-middle">${this.escapeHtml(row?.component||'')}</td>`;
            html+=`<td class="border p-2">${this.escapeHtml(row?.task||'')}</td>`;
            ['d','w','m','q','s','a'].forEach(freq=>{
                html+=this.generateLightingLinkedStatusCell(row?.checks?.[freq],index,freq);
            });
            html+=`<td class="border p-1"><input type="text" data-gpmp-key="lighting_pm:note:${this.escapeHtml(String(row?.id||row?.rowId||`${index}:${row?.component||''}:${row?.task||''}`))}" class="gpmp-note w-full bg-transparent outline-none p-1" placeholder="Enter status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></td>`;
            if(index===0){
                html+=`<td rowspan="${rows.length}" class="border p-2"><input type="text" data-gpmp-key="lighting_pm:budget" value="-" inputmode="decimal" autocomplete="off" title="Enter the annual budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim() === '-') this.value = ''; this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
            }
            html+='</tr>';
        });
        return html;
    },
    generateLightingLinkedStatusCell(value,rowIndex,freq) {
        const status=this.normalizeStatus(value);
        const frequency=String(freq||'').trim().toLowerCase();
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="lighting_pm" data-row-index="${Number(rowIndex)}" data-frequency="${this.escapeHtml(frequency)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    getAirconArticle(){
        try{
            if(typeof window!=='undefined'&&window.airconScheduleShared&&typeof window.airconScheduleShared.getGpmpArticleDefinition==='function')return window.airconScheduleShared.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Aircon current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.airconScheduleShared&&typeof window.airconScheduleShared.getDefaultGpmpArticleDefinition==='function')return window.airconScheduleShared.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Aircon structure:',error);}
        return{key:'aircon_pm',article:'AIR-CONDITIONING UNITS',weeklyRows:[],quarterlyRows:[]};
    },
    renderAirconReadOnlyStatus(value,section,rowIndex,slotIndex){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Admin editable: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="aircon_pm" data-section="${this.escapeHtml(section)}" data-row-index="${Number(rowIndex)}" data-slot-index="${Number(slotIndex)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div>`;
    },
    renderAirconWeeklyScheduleStatus(value,rowIndex,monthIndex,weekIndex){
        const status=this.normalizeStatus(value);
        return `<button type="button" onclick="monthlyMaintenanceAdmin.updateAirconWeeklyGpmpCell(this,${rowIndex},${monthIndex},${weekIndex})" style="width:100%;min-height:25px;font-weight:800;background:${status==='checked'?'#d1fae5':status==='x'?'#fee2e2':'#fff'};color:${status==='x'?'#b91c1c':'#047857'}">${this.statusSymbol(status)}</button>`;
    },
    summarizeAirconStatuses(values){
        const list=Array.isArray(values)?values:[];
        let checked=0,x=0,pending=0;
        list.forEach(value=>{
            const status=this.normalizeStatus(value);
            if(status==='checked')checked+=1;
            else if(status==='x')x+=1;
            else pending+=1;
        });
        return{total:list.length,checked,x,pending};
    },
    renderAirconWeeklyMonth(row,rowIndex,monthIndex,year){
        const values=Array.isArray(row?.weeks?.[monthIndex])?row.weeks[monthIndex]:[];
        const days=new Date(Number(year),monthIndex+1,0).getDate();
        const legacy=this.normalizeStatus(row?.months?.[monthIndex]);
        const cells=Array.from({length:5},(_,weekIndex)=>{
            const valid=weekIndex*7+1<=days;
            const status=this.normalizeStatus(values[weekIndex]);
            const caption=`W${weekIndex+1}`;
            const click=`onclick="monthlyMaintenanceAdmin.updateAirconWeeklyGpmpCell(this,${rowIndex},${monthIndex},${weekIndex})"`;
            const html=valid?`<button type="button" ${click} style="width:20px;height:20px;border:1px solid #cbd5e1;border-radius:3px;font-size:12px;font-weight:800;background:${status==='checked'?'#d1fae5':status==='x'?'#fee2e2':'#fff'};color:${status==='x'?'#b91c1c':'#047857'}">${this.statusSymbol(status)}</button>`:'<span>—</span>';
            return `<div title="Week ${weekIndex+1} (${weekIndex*7+1}–${Math.min(days,weekIndex*7+7)})" style="display:flex;flex-direction:column;align-items:center;padding:2px 0;${valid?'':'opacity:.3;background:#f1f5f9'}"><small style="font-size:8px;font-weight:800">${caption}</small>${html}</div>`;
        }).join('');
        return `<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));min-width:130px">${cells}</div>${legacy?`<div style="font-size:8px;text-align:center;background:#fffbeb;color:#92400e">Legacy monthly: ${this.statusSymbol(legacy)}</div>`:''}`;
    },
    async updateAirconWeeklyGpmpCell(button,rowIndex,monthIndex,weekIndex){
        if(!button||button.disabled)return;
        const module=window.airconScheduleShared;
        if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
            alert('Aircon maintenance module is unavailable.');return;
        }
        const before=button.textContent.trim();
        const next=before==='✓'?'x':before==='X'?'':'checked';
        button.disabled=true;
        button.textContent=next==='checked'?'✓':next==='x'?'X':'';
        button.style.background=next==='checked'?'#d1fae5':next==='x'?'#fee2e2':'#fff';
        try{
            const result=await module.applyGpmpStatusUpdate({section:'weekly',rowIndex,monthIndex,weekIndex,status:next,date:this.getSelectedDate()});
            if(!result?.success||result?.synced===false)throw new Error(result?.error||result?.message||'Save was not confirmed.');
        }catch(error){
            button.textContent=before;
            button.style.background=before==='✓'?'#d1fae5':before==='X'?'#fee2e2':'#fff';
            console.error('Aircon GPMP weekly sync failed:',error);
            alert('Weekly Aircon status was not saved: '+(error?.message||String(error)));
        }finally{button.disabled=false;}
    },
    renderAirconGpmpRows(){
        const article=this.getAirconArticle();
        const weeklyRows=Array.isArray(article?.weeklyRows)?article.weeklyRows:[];
        const quarterlyRows=Array.isArray(article?.quarterlyRows)?article.quarterlyRows:[];
        let html=this.renderPlanIndicatorRow('aircon_pm','Air Conditioning Units','Electrical, Lighting & Air-Conditioning','amber','fa-wind');
        if(!weeklyRows.length&&!quarterlyRows.length)return html+`<tr><td colspan="11" class="border p-3 text-slate-500">Aircon maintenance structure is unavailable.</td></tr>`;
        const months=['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'];
        const quarters=['1ST QUARTER','2ND QUARTER','3RD QUARTER','4TH QUARTER'];
        const year=Number(article?.year)||Number(this.getSelectedYear());
        const weeklyValues=weeklyRows.flatMap(row=>Array.from({length:12},(_,monthIndex)=>
            Array.from({length:new Date(year,monthIndex+1,0).getDate()>28?5:4},(_,weekIndex)=>row?.weeks?.[monthIndex]?.[weekIndex]||'')
        ).flat());
        const weeklySummary=this.summarizeAirconStatuses(weeklyValues);
        const quarterlySummary=this.summarizeAirconStatuses(quarterlyRows.flatMap(row=>Array.isArray(row?.quarters)?row.quarters:[]));
        html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div><div class="text-[11px] font-black uppercase text-slate-800">${this.escapeHtml(article?.title||'Air Conditioning Units Preventive Maintenance Schedule')}</div><div class="text-[10px] text-slate-500">Source: Aircon Maintenance Plan · CY ${this.escapeHtml(article?.year||'')}</div></div>
                <button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('aircon_pm')" class="text-[10px] font-bold text-blue-700">Open Aircon Plan</button>
            </div>
            <div class="overflow-x-auto p-2 space-y-4">
                <table class="w-full min-w-[1080px] border-collapse text-[10px]" data-gpmp-aircon-weekly data-aircon-layout="months-columns-weeks-rows-v5">
                    <thead>
                        <tr class="bg-slate-100 font-bold uppercase text-slate-700"><th class="border p-2" rowspan="2">Articles</th><th class="border p-2" rowspan="2">Component</th><th class="border p-2" rowspan="2">Task</th><th class="border p-2">Month</th><th colspan="12" class="border p-2">Frequency – Weekly</th></tr>
                        <tr class="bg-slate-50 font-bold text-slate-600"><th class="border p-1 text-center">Week</th>${months.map(month=>`<th class="border p-1 text-center">${month}</th>`).join('')}</tr>
                    </thead>
                    <tbody>${weeklyRows.map((row,index)=>Array.from({length:5},(_,weekIndex)=>`
                        <tr>
                            ${index===0&&weekIndex===0?`<td rowspan="${weeklyRows.length*5}" class="border p-2 text-center align-middle font-black uppercase">${this.escapeHtml(article?.article||'AIR-CONDITIONING UNITS')}</td>`:''}
                            ${weekIndex===0?`<td rowspan="5" class="border p-2 text-center align-middle">${this.escapeHtml(row?.component||'')}</td><td rowspan="5" class="border p-2 text-center align-middle">${this.escapeHtml(row?.task||'')}</td>`:''}
                            <td class="border p-2 text-center font-bold">W${weekIndex+1}</td>
                            ${months.map((month,monthIndex)=>{
                                const valid=weekIndex*7+1<=new Date(year,monthIndex+1,0).getDate();
                                const result=valid?this.renderAirconWeeklyScheduleStatus(row?.weeks?.[monthIndex]?.[weekIndex],index,monthIndex,weekIndex):'<span class="text-slate-300">—</span>';
                                return `<td class="border border-slate-300 p-0 text-center align-middle" title="${month} W${weekIndex+1}">${result}</td>`;
                            }).join('')}
                        </tr>`).join('')).join('')}</tbody>
                </table>
                <div class="text-[10px] text-amber-800 bg-amber-50 px-2 py-1">Historical month-only statuses remain stored separately and are not weekly completions.</div>
                <table class="w-full min-w-[780px] border-collapse text-[10px]" data-gpmp-aircon-quarterly>
                    <thead><tr class="bg-slate-100 font-bold uppercase"><th class="border p-2">Articles</th><th class="border p-2">Component</th><th class="border p-2">Task</th><th colspan="4" class="border p-2">Frequency – Quarterly</th></tr><tr class="bg-slate-50 font-bold"><th colspan="3" class="border p-1">Quarterly maintenance activities</th>${quarters.map(q=>`<th class="border p-1 text-center">${q}</th>`).join('')}</tr></thead>
                    <tbody>${quarterlyRows.map((row,rowIndex)=>`<tr>${rowIndex===0?`<td rowspan="${quarterlyRows.length}" class="border p-2 text-center font-black">AIR-CONDITIONING UNITS</td>`:''}<td class="border p-2 text-center">${this.escapeHtml(row?.component||'')}</td><td class="border p-2 text-center">${this.escapeHtml(row?.task||'')}</td>${Array.from({length:4},(_,i)=>`<td class="border p-0 text-center">${this.renderAirconReadOnlyStatus(row?.quarters?.[i],'quarterly',rowIndex,i)}</td>`).join('')}</tr>`).join('')}</tbody>
                </table>
            </div>
            <div class="grid grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_1fr_2fr_220px]">
                <div class="rounded-md border bg-white px-3 py-2 text-[10px]"><b>Weekly:</b> ${weeklySummary.checked}/${weeklySummary.total} completed · ${weeklySummary.x} X · ${weeklySummary.pending} pending</div>
                <div class="rounded-md border bg-white px-3 py-2 text-[10px]"><b>Quarterly:</b> ${quarterlySummary.checked}/${quarterlySummary.total} completed · ${quarterlySummary.x} X · ${quarterlySummary.pending} pending</div>
                <div class="rounded-md border bg-white px-2 py-1"><input type="text" data-gpmp-key="aircon_pm:note" class="gpmp-note w-full bg-transparent p-1" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div>
                <div class="rounded-md border bg-white px-2 py-1"><span class="text-[9px] font-bold">Annual Budget</span><input type="text" data-gpmp-key="aircon_pm:budget" value="-" class="budget-input w-full bg-transparent text-right p-1" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div>
            </div>
        </div></td></tr>`;
        return html;
    },
    _weeklyDbChecklistWeek() {
        if (window.currentUser?.role !== 'IT Personnel' || !window.weeklyMonitoringIT?.normalizeWeekPeriod) return '';
        const year = this.getSelectedYear();
        const monday = window.weeklyMonitoringIT.normalizeWeekPeriod(this.getSelectedDate());
        return monday.startsWith(year + '-')
            ? monday
            : window.weeklyMonitoringIT.normalizeWeekPeriod(year + '-01-07');
    },
    _scheduleWeeklyItDatabaseMonitorRefresh(force=false){
        if(this.isGpmpUserSyncLocked())return;
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const week=this._weeklyDbChecklistWeek();
        const month=week?this.getSelectedDate().slice(0,7):'';
        const cache=this.weeklyItDatabaseMonitor||{};

        const cacheReady=
            Number(cache.year)===year && (cache.week || '')===week && (cache.month || '')===month &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000;

        if(!force&&cacheReady)return;
        if(this.__weeklyGpmpRefreshPromise)return;

        this.__weeklyGpmpRefreshPromise=this.refreshWeeklyItDatabaseMonitor(force)
            .then(ok=>{
                if(!ok&&!week)return;
                if(this.isGpmpUserSyncLocked()||this._weeklyDbChecklistWeek()!==week||
                    (week&&this.getSelectedDate().slice(0,7)!==month))return;
                if(week&&!document.querySelector('#page-gpmp.active'))return;

                const mount=document.querySelector('.gpmp-maintenance-shell');
                const parent=mount?.parentElement;
                if(!parent)return;

                parent.innerHTML=this.renderForm({
                    skipInitialize:true,
                    skipDailyDatabaseRefresh:true,
                    skipWeeklyDatabaseRefresh:true
                });
                if(week)this.applyState();
            })
            .catch(error=>{
                console.error('[GPMP Weekly IT] Scheduled database refresh failed:',error);
            })
            .finally(()=>{
                this.__weeklyGpmpRefreshPromise=null;
                if (week && (this._weeklyDbChecklistWeek()!==week || this.getSelectedDate().slice(0,7)!==month) &&
                    document.querySelector('#page-gpmp.active')) {
                    this._scheduleWeeklyItDatabaseMonitorRefresh();
                }
            });
    },
    async refreshWeeklyItDatabaseMonitor(force=false){
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const week=this._weeklyDbChecklistWeek();
        const month=this.getSelectedDate().slice(0,7);
        const cache=this.weeklyItDatabaseMonitor||{};

        if(
            !force &&
            Number(cache.year)===year && (cache.week || '')===week && (cache.month || '')===month &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000
        ){
            return true;
        }

        const pending={
            year,
            week,
            month,
            records:[],
            loading:true,
            loadedAt:0,
            error:''
        };
        this.weeklyItDatabaseMonitor=pending;

        try{
            const cloud=window.maintenanceCloud;
            const result=await cloud.getWeeklyITCalendarRecords(String(year) + '-' + month.slice(5,7) + '-01');

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Unable to load Weekly IT records from Maintenance_Forms.'
                );
            }

            const records=(Array.isArray(result.records)?result.records:[])
                .filter(record=>{
                    const formType=String(record?.formType||record?.form_type||'').trim();
                    const role=String(record?.role||'shared').trim().toLowerCase();

                    return(
                        formType==='weekly_monitoring' &&
                        role==='shared'
                    );
                })
                .sort((a,b)=>{
                    const ap=String(a?.period||'');
                    const bp=String(b?.period||'');
                    if(ap!==bp)return ap.localeCompare(bp);
                    const at=String(a?.lastUpdated||a?.last_updated||a?.updatedAt||'');
                    const bt=String(b?.lastUpdated||b?.last_updated||b?.updatedAt||'');
                    return at.localeCompare(bt);
                });

            if (this.weeklyItDatabaseMonitor !== pending) return false;
            this.weeklyItDatabaseMonitor={
                year,
                week,
                month,
                records,
                loading:false,
                loadedAt:Date.now(),
                error:''
            };

            console.info('[GPMP Weekly IT] Maintenance_Forms synchronized',{
                year,
                periodPrefix:String(year)+'-',
                formType:'weekly_monitoring',
                role:'shared',
                recordCount:records.length,
                periods:records.map(record=>String(record?.period||'')).filter(Boolean),
                source:'Maintenance_Forms'
            });

            return true;
        }catch(error){
            console.error('[GPMP Weekly IT] Database load failed:',error);

            if (this.weeklyItDatabaseMonitor !== pending) return false;
            this.weeklyItDatabaseMonitor={
                year,
                week,
                month,
                records:[],
                loading:false,
                loadedAt:0,
                error:error?.message||String(error)
            };

            return false;
        }
    },
    _weeklyDbStatus(value){
        const raw=String(value??'').trim().toLowerCase();
        if(['checked','check','yes','done','complete','completed','1','true','✓','✔'].includes(raw))return'checked';
        if(['x','no','failed','not completed','not complete','not accomplished','0','false','✕','✖'].includes(raw))return'x';
        return'';
    },
    _weeklyDbMonthIndex(){
        const selected=String(this.getSelectedDate?.()||'');
        if(/^\d{4}-\d{2}-\d{2}$/.test(selected)){
            const month=Number(selected.slice(5,7))-1;
            if(Number.isInteger(month)&&month>=0&&month<=11)return month;
        }
        return new Date().getMonth();
    },
    _weeklyDbToday() {
        return window.maintenanceCloud.getITPlanToday();
    },
    _weeklyDbFrequencyItems(freq) {
        const month = String(this.getSelectedYear()) + '-' + String(this._weeklyDbMonthIndex() + 1).padStart(2, '0');
        return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), month, { periodEnd: true });
    },
    _weeklyDbLatestOccurrence(rowKey, freq, periodKey) {
        const month = String(this.getSelectedYear()) + '-' + String(this._weeklyDbMonthIndex() + 1).padStart(2, '0');
        const status = window.maintenanceCloud.getITPlanOccurrence(this.weeklyItDatabaseMonitor?.records,
            month, String(rowKey || '').trim(), String(freq || '').toLowerCase(), periodKey);
        return { found: status !== undefined, status: this._weeklyDbStatus(status) };
    },
    _weeklyDbFrequencySummary(itemId,freq){
        const cache=this.weeklyItDatabaseMonitor||{};
        const week=this._weeklyDbChecklistWeek();

        if(cache.loading||(week&&cache.week!==week)){
            return{loading:true,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        if(cache.error){
            return{error:cache.error,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        let required=0;
        let completed=0;
        let exceptions=0;
        let pending=0;
        let noRecord=0;
        let upcoming=0;

        this._weeklyDbFrequencyItems(freq).forEach(item=>{
            if(item.locked)return;

            if(!item.due){
                upcoming++;
                return;
            }

            required++;

            const saved=this._weeklyDbLatestOccurrence(
                itemId,
                freq,
                item.key
            );

            if(!saved.found){
                noRecord++;
                pending++;
            }else if(saved.status==='checked'){
                completed++;
            }else if(saved.status==='x'){
                exceptions++;
            }else{
                pending++;
            }
        });

        return{
            loading:false,
            required,
            completed,
            exceptions,
            pending,
            noRecord,
            upcoming,
            percent:required?Math.round((completed/required)*100):0
        };
    },
    _weeklyDbMonitoringNote(itemId){
        const summaries=['d','w','m','q','s','a'].map(freq=>
            this._weeklyDbFrequencySummary(itemId,freq)
        );

        if(summaries.some(item=>item.loading))return'Loading Weekly IT database…';

        const error=summaries.find(item=>item.error);
        if(error)return'Weekly IT database unavailable';

        const required=summaries.reduce((sum,item)=>sum+Number(item.required||0),0);
        const completed=summaries.reduce((sum,item)=>sum+Number(item.completed||0),0);
        const exceptions=summaries.reduce((sum,item)=>sum+Number(item.exceptions||0),0);
        const pending=summaries.reduce((sum,item)=>sum+Number(item.pending||0),0);
        const noRecord=summaries.reduce((sum,item)=>sum+Number(item.noRecord||0),0);

        if(!required)return'No due occurrence';

        const overall=Math.round((completed/required)*100);
        const notes=[];
        if(exceptions)notes.push(`${exceptions} exception(s)`);
        if(pending)notes.push(`${pending} pending`);
        if(noRecord)notes.push(`${noRecord} no record`);

        return`${overall}% overall${notes.length?' · '+notes.join(' · '):' · Completed'}`;
    },
    _ensureWeeklyDbFrequencyDialog(){
        let dialog=document.getElementById('gpmp-weekly-db-frequency-dialog');
        if(dialog)return dialog;

        dialog=document.createElement('dialog');
        dialog.id='gpmp-weekly-db-frequency-dialog';
        dialog.className='gpmp-daily-db-calendar-dialog';

        dialog.innerHTML=`
            <div class="gpmp-daily-calendar-panel">
                <div class="gpmp-daily-calendar-header">
                    <div>
                        <p class="gpmp-daily-calendar-eyebrow">WEEKLY IT MAINTENANCE DETAIL</p>
                        <h3 id="gpmp-weekly-frequency-title">Maintenance Periods</h3>
                        <p id="gpmp-weekly-frequency-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="gpmp-daily-calendar-close"
                        onclick="monthlyMaintenanceAdmin.closeWeeklyDbFrequencyDialog()"
                        aria-label="Close"
                    >×</button>
                </div>

                <div id="gpmp-weekly-frequency-summary" class="gpmp-daily-calendar-summary"></div>
                <div id="gpmp-weekly-frequency-grid" class="gpmp-daily-frequency-grid"></div>

                <div class="gpmp-daily-calendar-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>No Record</b> No saved database occurrence</span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('cancel',event=>{
            event.preventDefault();
            this.closeWeeklyDbFrequencyDialog();
        });

        return dialog;
    },
    _weeklyDbFrequencyName(freq){
        return{
            d:'Daily',
            w:'Weekly',
            m:'Monthly',
            q:'Quarterly',
            s:'Semi-Annual',
            a:'Annual'
        }[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
    },
    openWeeklyDbFrequencyDialog(itemId,freq){
        const code=String(freq||'').toLowerCase();
        const id=String(itemId||'').trim();

        const source=this.getWeeklyItArticle?.();
        const articles=Array.isArray(source?.articles)?source.articles:[];

        let row=null;
        for(const article of articles){
            const rows=Array.isArray(article?.rows)?article.rows:[];
            const found=rows.find(item=>String(item?.id||'').trim()===id);
            if(found){row=found;break;}
        }

        if(!row)return;

        const dialog=this._ensureWeeklyDbFrequencyDialog();
        const summary=this._weeklyDbFrequencySummary(id,code);
        const items=this._weeklyDbFrequencyItems(code);

        const title=dialog.querySelector('#gpmp-weekly-frequency-title');
        const subtitle=dialog.querySelector('#gpmp-weekly-frequency-subtitle');
        const summaryHost=dialog.querySelector('#gpmp-weekly-frequency-summary');
        const grid=dialog.querySelector('#gpmp-weekly-frequency-grid');

        if(title){
            title.textContent=`${this._weeklyDbFrequencyName(code)} · ${String(row?.specific||row?.component||'Weekly IT')}`;
        }

        if(subtitle){
            subtitle.textContent=[
                String(row?.specific||'').trim(),
                String(row?.task||'').trim()
            ].filter(Boolean).join(' — ');
        }

        if(summaryHost){
            summaryHost.innerHTML=`
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>
            `;
        }

        if(grid){
            grid.innerHTML=items.map(item=>{
                if(item.locked){
                    return`
                        <div class="gpmp-daily-frequency-period is-upcoming">
                            <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                            <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                            <div class="gpmp-daily-calendar-symbol">—</div>
                            <div class="gpmp-daily-calendar-status">Not applicable</div>
                        </div>
                    `;
                }

                const saved=this._weeklyDbLatestOccurrence(id,code,item.key);
                const due = item.due;

                let tone='is-upcoming';
                let symbol='—';
                let statusLabel='Upcoming';

                if(due){
                    if(!saved.found){
                        tone='is-pending';
                        statusLabel='No Record';
                    }else if(saved.status==='checked'){
                        tone='is-checked';
                        symbol='✓';
                        statusLabel='Completed';
                    }else if(saved.status==='x'){
                        tone='is-x';
                        symbol='X';
                        statusLabel='Not accomplished';
                    }else{
                        tone='is-pending';
                        statusLabel='Pending';
                    }
                }else if(saved.found&&saved.status==='checked'){
                    tone='is-checked';
                    symbol='✓';
                    statusLabel='Completed · Advance';
                }else if(saved.found&&saved.status==='x'){
                    tone='is-x';
                    symbol='X';
                    statusLabel='Not accomplished · Advance';
                }

                return`
                    <div class="gpmp-daily-frequency-period ${tone}">
                        <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                        <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                        <div class="gpmp-daily-calendar-symbol">${symbol}</div>
                        <div class="gpmp-daily-calendar-status">${statusLabel}</div>
                    </div>
                `;
            }).join('');
        }

        if(!dialog.open)dialog.showModal();
    },
    closeWeeklyDbFrequencyDialog(){
        const dialog=document.getElementById('gpmp-weekly-db-frequency-dialog');
        if(dialog?.open)dialog.close();
    },
    _renderWeeklyDbPercentageCell(row,freq){
        const itemId=String(row?.id||'').trim();
        const summary=this._weeklyDbFrequencySummary(itemId,freq);
        const code=String(freq||'').toLowerCase();

        if(summary.loading){
            return`<td data-gpmp-weekly-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-blue-500">Loading…</span>
            </td>`;
        }

        if(summary.error){
            return`<td data-gpmp-weekly-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-red-600" title="${this.escapeHtml(summary.error)}">DB Error</span>
            </td>`;
        }

        const tone=
            summary.required===0
                ?'border-slate-200 bg-slate-50 text-slate-400'
                :summary.percent===100
                    ?'border-emerald-200 bg-emerald-50 text-emerald-700'
                    :summary.percent>=80
                        ?'border-teal-200 bg-teal-50 text-teal-700'
                        :summary.percent>=50
                            ?'border-amber-200 bg-amber-50 text-amber-700'
                            :'border-red-200 bg-red-50 text-red-700';

        return`<td data-gpmp-weekly-readonly="true"
                    contenteditable="false"
                    class="border border-black p-1 text-center align-middle select-none">
            <button
                type="button"
                onclick="monthlyMaintenanceAdmin.openWeeklyDbFrequencyDialog('${this.escapeHtml(itemId)}','${code}')"
                data-gpmp-weekly-summary="true"
                class="gpmp-daily-summary-card mx-auto flex min-h-[40px] min-w-[58px] flex-col items-center justify-center rounded-md border ${tone} px-1 py-1 cursor-pointer hover:shadow-sm"
                title="${summary.completed}/${summary.required} completed · ${summary.exceptions} X · ${summary.pending} pending · Click to open ${code.toUpperCase()} periods"
            >
                <span class="text-[10px] font-black pointer-events-none">${summary.required?`${summary.completed}/${summary.required}`:'—'}</span>
                <span class="text-[9px] font-black pointer-events-none">${summary.required?`${summary.percent}%`:'No due'}</span>
            </button>
        </td>`;
    },
    getWeeklyItArticle(){
        /* The IT Personnel portal loads weeklyMonitoringIT, not the Admin
         * weekly module. Both now consume the same shared definition. */
        const weeklySource=typeof window!=='undefined'
            ? (window.weeklyMonitoringAdmin||window.weeklyMonitoringIT) : null;
        try{
            if(weeklySource&&typeof weeklySource.getGpmpArticleDefinition==='function'){
                return weeklySource.getGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Weekly IT current state:',error);
        }
        try{
            if(weeklySource&&typeof weeklySource.getDefaultGpmpArticleDefinition==='function'){
                return weeklySource.getDefaultGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Weekly IT structure:',error);
        }
        return{key:'weekly_it',title:'IT Equipment Maintenance Monitoring (Weekly)',articles:[]};
    },
    renderItHierarchyTable(body,plan){
        // An IT-only subtable provides true General/Specific/Task columns
        // without altering the surrounding 11-column GPMP/COA worksheet.
        const code=String(plan||'it').replace(/[^a-z_]/gi,'');
        const frequencies=['D','W','M','Q','S','A'];
        return `<tr data-gpmp-it-section="${code}"><td colspan="11" class="border border-slate-300 p-0 align-top">
            <div class="overflow-x-auto">
                <table class="w-full min-w-[1200px] border-collapse text-[10px]" data-gpmp-it-hierarchy="${code}">
                    <colgroup>
                        <col style="width:8%"><col style="width:13%"><col style="width:11%"><col style="width:22%">
                        <col span="6" style="width:5%"><col style="width:11%"><col style="width:5%">
                    </colgroup>
                    <thead>
                        <tr class="bg-slate-100 text-center font-black uppercase text-slate-700">
                            <th rowspan="2" class="w-36 border border-slate-300 p-2">Articles</th>
                            <th colspan="2" class="border border-slate-300 p-2">Component</th>
                            <th rowspan="2" class="w-72 border border-slate-300 p-2">Task</th>
                            <th colspan="6" class="border border-slate-300 p-2">Frequency</th>
                            <th rowspan="2" class="w-48 border border-slate-300 p-2">Status / Remarks</th>
                            <th rowspan="2" class="w-28 border border-slate-300 p-2">Budget</th>
                        </tr>
                        <tr class="bg-slate-50 text-center font-bold uppercase text-slate-700">
                            <th class="w-44 border border-slate-300 p-2">General</th>
                            <th class="w-44 border border-slate-300 p-2">Specific</th>
                            ${frequencies.map(f=>`<th class="border border-slate-300 p-1">${f}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>${body}</tbody>
                </table>
            </div>
        </td></tr>`;
    },
    renderWeeklyItGpmpRows(yearly){
        const checklistWeek=this._weeklyDbChecklistWeek();
        const source=this.getWeeklyItArticle();
        const articles=Array.isArray(source?.articles)?source.articles:[];
        if(!articles.length){
            return `<tr data-gpmp-print-unavailable="Weekly IT Maintenance"><td colspan="11" class="border p-3 text-slate-500">Weekly IT maintenance structure is unavailable.</td></tr>`;
        }
        let html=`
            <tr data-gpmp-print-plan="Weekly IT Maintenance" class="bg-blue-50">
                <td colspan="11" class="border border-blue-200 px-3 py-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-blue-800">
                                <i class="fa-solid fa-calendar-week"></i>
                                Weekly Maintenance Plan
                            </span>
                            <span class="text-[10px] font-semibold text-slate-500">${checklistWeek ? `Week of ${this.escapeHtml(checklistWeek)}` : 'IT Monitoring'}</span>
                        </div>
                        <button type="button"
                                onclick="monthlyMaintenanceAdmin.openLinkedArticle('weekly_it')"
                                class="inline-flex items-center gap-1.5 text-[10px] font-bold text-blue-700 hover:text-blue-900">
                            Open Weekly IT Monitoring
                            <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        const tables=[];
        articles.forEach(article=>{
            const rows=Array.isArray(article?.rows)?article.rows:[];
            if(!rows.length)return;
            let articleHtml='';
            const groups=[];
            rows.forEach(row=>{
                const component=String(row?.component||'').trim();
                const parts=component.split(' — ');
                const primary=parts[0]||'';
                const specific=parts.slice(1).join(' — ');
                let group=groups[groups.length-1];
                if(!group||group.primary!==primary){
                    group={primary,items:[]};
                    groups.push(group);
                }
                group.items.push({...row,specific});
            });
            let articleRendered=false;
            groups.forEach(group=>{
                const groupSpan=group.items.length;
                let specificRemaining=0;
                group.items.forEach((row,index)=>{
                    articleHtml+='<tr>';
                    if(!articleRendered){
                        articleHtml+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center ${checklistWeek ? 'align-top' : 'align-middle'} text-slate-800">${this.escapeHtml(article?.article||'IT / EQUIPMENT')}</td>`;
                        articleRendered=true;
                    }
                    if(index===0){
                        articleHtml+=`<td rowspan="${groupSpan}" class="border p-2 align-top font-bold">${this.escapeHtml(group.primary||'')}</td>`;
                    }
                    if(!specificRemaining){
                        const specific=String(row?.specific||'').trim();
                        let span=1;
                        while(index+span<group.items.length&&String(group.items[index+span]?.specific||'').trim()===specific)span+=1;
                        articleHtml+=`<td rowspan="${span}" class="border border-slate-300 p-2 align-top" data-gpmp-it-specific>${this.escapeHtml(specific||'—')}</td>`;
                        specificRemaining=span;
                    }
                    specificRemaining-=1;
                    articleHtml+=`<td class="border border-slate-300 p-2 align-top" data-gpmp-it-task>${this.escapeHtml(row?.task||'—')}</td>`;
                    ['d','w','m','q','s','a'].forEach(freq=>{articleHtml+=(yearly ? yearly.itCell(this, 'weekly', row, freq) : this._renderWeeklyDbPercentageCell(row,freq));});
                    articleHtml+=`<td data-gpmp-weekly-readonly="true" contenteditable="false" class="border p-2 text-[9px] leading-4 text-slate-600 select-none">${yearly ? '' : this.escapeHtml(this._weeklyDbMonitoringNote(row?.id))}</td>`;
                    if(index===0){
                        articleHtml+=`<td rowspan="${groupSpan}" class="border p-2 align-top"><input type="text" data-gpmp-key="weekly_it:budget:${this.escapeHtml(String(article?.key||article?.article||'IT'))}:${this.escapeHtml(group.primary)}" value="-" inputmode="decimal" autocomplete="off" title="Enter ${this.escapeHtml(article?.article||'IT')} annual budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
                    }
                    articleHtml+='</tr>';
                });
            });
            tables.push(articleHtml);
        });
        const body = tables.join('');
        return body ? html + this.renderItHierarchyTable(body, 'weekly_it') : html;
    },
    generateWeeklyItLinkedStatusCell(value,itemId,freq){
        const status=this.normalizeStatus(value);
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="weekly_it" data-item-id="${this.escapeHtml(itemId||'')}" data-frequency="${this.escapeHtml(freq||'')}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    getBiometricArticle(){
        try{
            if(window.BiometricSchedule?.getGpmpArticleDefinition)return window.BiometricSchedule.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Biometric current state:',error);}
        try{
            if(window.BiometricSchedule?.getDefaultGpmpArticleDefinition)return window.BiometricSchedule.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Biometric structure:',error);}
        return{key:'biometric_pm',article:'BIOMETRIC',daily:{task:'Cleaning and wiping of base',dates:[]},monthLabels:[],year:this.getSelectedDate?.().slice(0,4)};
    },
    renderBiometricReadOnlyStatus(value,monthIndex,dayIndex,taskId=''){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="biometric_pm" data-task-id="${this.escapeHtml(taskId)}" data-section="daily" data-month-index="${monthIndex}" data-day-index="${dayIndex}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}">${this.statusSymbol(status)}</span></div>`;
    },
    summarizeBiometricStatuses(values){
        const list=Array.isArray(values)?values:[];
        let checked=0,x=0,pending=0;
        list.forEach(value=>{const status=this.normalizeStatus(value);if(status==='checked')checked+=1;else if(status==='x')x+=1;else pending+=1;});
        return{total:list.length,checked,x,pending};
    },
    renderBiometricGpmpRows(showTaskBanner = false){
        const article=this.getBiometricArticle();
        const year=Number(article?.year||this.getSelectedDate?.().slice(0,4)||new Date().getFullYear());
        const labels=['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'];
        const tasks=(Array.isArray(article?.tasks)?article.tasks:[{
            id:'biometric_task_0001',text:article?.daily?.task||'Cleaning and wiping of base',
            component:article?.article||'Biometric Device',dates:article?.daily?.dates||[]
        }]).filter(task=>task?.deleted!==true&&task?.__deleted!==true&&String(task?.text||'').trim());
        const emptyComponents=(Array.isArray(article?.components)?article.components:[])
            .filter(group=>group?.deleted!==true&&group?.__deleted!==true)
            .filter(group=>!tasks.some(task=>String(task.componentId)===String(group.id)));
        const dateValid=(monthIndex,day)=>{
            const date=new Date(year,monthIndex,day);
            return date.getFullYear()===year&&date.getMonth()===monthIndex&&date.getDate()===day&&date.getDay()>=1&&date.getDay()<=4;
        };
        const workingStatuses=[];
        const taskTables=tasks.map(task=>{
            const monthRows=Array.from({length:12},(_,monthIndex)=>{
                const cells=Array.from({length:31},(_,dayIndex)=>{
                    const day=dayIndex+1;
                    if(!dateValid(monthIndex,day))return `<td class="border border-slate-300 bg-slate-200 text-slate-500 text-center" title="Friday–Sunday or invalid date; no status entry permitted">—</td>`;
                    const value=task?.dates?.[monthIndex]?.[dayIndex]||'';
                    workingStatuses.push(value);
                    return `<td class="border border-slate-300 p-0 text-center">${this.renderBiometricReadOnlyStatus(value,monthIndex,dayIndex,task.id)}</td>`;
                }).join('');
                return `<tr><td class="border border-slate-300 p-1 font-bold text-center">${this.escapeHtml(article?.monthLabels?.[monthIndex]||labels[monthIndex])}</td>${cells}</tr>`;
            }).join('');
            const taskLabel = tasks.length > 1 && task.component ? task.component + ' · ' + task.text : task.text;
            const table = `<div class="overflow-x-auto"><table class="w-full min-w-[1100px] border-collapse text-[9px]">
                <thead><tr class="bg-slate-100 font-bold uppercase text-slate-700">
                    <th rowspan="2" class="border border-slate-300 p-2">Month</th>
                    <th colspan="31" class="border border-slate-300 p-2">Frequency – Daily${showTaskBanner ? '' : ' · ' + this.escapeHtml(taskLabel)}</th>
                </tr><tr>${Array.from({length:31},(_,i)=>`<th class="border border-slate-300 p-1 text-center">${i+1}</th>`).join('')}</tr></thead>
                <tbody>${monthRows}</tbody>
            </table></div>`;
            return showTaskBanner
                ? `<div class="mb-3 rounded border border-slate-300"><div class="border-b bg-slate-50 px-3 py-2 text-[10px]"><strong>Component:</strong> ${this.escapeHtml(task.component||'Biometric Device')} &nbsp; <strong>Task:</strong> ${this.escapeHtml(task.text)}</div>${table}</div>`
                : table;
        }).join('');
        const inactiveGeneralRows=emptyComponents.map(group=>`<div class="mb-2 rounded border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800"><strong>Component:</strong> ${this.escapeHtml(group.component||'Biometric Device')} · No task yet. Add a Task in Biometrics before monitoring.</div>`).join('');
        const summary=this.summarizeBiometricStatuses(workingStatuses);
        let html=this.renderPlanIndicatorRow('biometric_pm','Biometric','IT Monitoring & Biometrics','violet','fa-fingerprint');
        html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <div><div class="text-[11px] font-black uppercase tracking-wide text-slate-800">${this.escapeHtml(article?.title||'Biometric Preventive Maintenance Schedule')}</div><div class="text-[10px] text-slate-500">Daily (Monday–Thursday only) · CY ${year}</div></div>
            <button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('biometric_pm')" class="text-[10px] font-bold text-blue-700">Open Biometric Plan</button>
          </div>
          <div class="${showTaskBanner ? 'p-2' : 'space-y-2'}">${taskTables}${inactiveGeneralRows}</div>
          <div class="grid grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_2fr_220px]">
            <div class="rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px]"><strong>Daily:</strong> ${summary.checked}/${summary.total} accomplished · ${summary.x} X · ${summary.pending} pending</div>
            <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><input type="text" data-gpmp-key="biometric_pm:note" class="gpmp-note w-full bg-transparent p-1 text-[10px] outline-none" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div>
            <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><div class="text-[9px] font-bold uppercase text-slate-400">Annual Budget</div><input type="text" data-gpmp-key="biometric_pm:budget" value="-" class="budget-input w-full bg-transparent p-1 text-right text-[11px] font-bold outline-none" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div>
          </div>
        </div></td></tr>`;
        return html;
    },
    getVehicleArticle(){
        try{
            if(typeof window!=='undefined'&&window.vehicleScheduleShared&&typeof window.vehicleScheduleShared.getGpmpArticleDefinition==='function'){
                return window.vehicleScheduleShared.getGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Vehicle current state:',error);
        }
        try{
            if(typeof window!=='undefined'&&window.vehicleScheduleShared&&typeof window.vehicleScheduleShared.getDefaultGpmpArticleDefinition==='function'){
                return window.vehicleScheduleShared.getDefaultGpmpArticleDefinition();
            }
        }catch(error){
            console.warn('GPMP could not read Vehicle structure:',error);
        }
        return{key:'vehicle_pm',article:'VEHICLE',rows:[]};
    },
    renderVehicleGpmpRows(){
        const article=this.getVehicleArticle();
        const rows=Array.isArray(article?.rows)?article.rows:[];
        if(!rows.length){
            return `<tr><td class="border p-2 text-center font-bold"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('vehicle_pm')" class="font-bold text-blue-700 underline underline-offset-2 hover:text-blue-900">VEHICLE</button></td><td colspan="10" class="border p-3 text-slate-500">Vehicle maintenance structure is unavailable.</td></tr>`;
        }
        let html=this.renderPlanIndicatorRow('vehicle_pm','Vehicle','Transport & Power','slate','fa-car');
        rows.forEach((row,index)=>{
            html+='<tr>';
            if(index===0){
                html+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center align-middle"><button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('vehicle_pm')" title="Open Vehicle Maintenance Plan" class="group inline-flex items-center justify-center gap-1.5 font-bold text-blue-700 underline decoration-blue-300 underline-offset-2 transition hover:text-blue-900"><span>VEHICLE</span><i class="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-70"></i></button></td>`;
            }
            html+=`<td class="border p-2 align-middle">${this.escapeHtml(row?.component||'')}</td>`;
            html+=`<td class="border p-2">${this.escapeHtml(row?.task||'')}</td>`;
            ['d','w','m','q','s','a'].forEach(freq=>{html+=this.generateVehicleLinkedStatusCell(row?.checks?.[freq],index,freq);});
            html+=`<td class="border p-1"><input type="text" data-gpmp-key="vehicle_pm:note:${this.escapeHtml(String(row?.id||row?.rowId||`${index}:${row?.component||''}:${row?.task||''}`))}" class="gpmp-note w-full bg-transparent outline-none p-1" placeholder="Enter status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></td>`;
            if(index===0){
                html+=`<td rowspan="${rows.length}" class="border p-2 align-top"><input type="text" data-gpmp-key="vehicle_pm:budget" value="-" inputmode="decimal" autocomplete="off" title="Enter Vehicle annual budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
            }
            html+='</tr>';
        });
        return html;
    },
    generateVehicleLinkedStatusCell(value,rowIndex,freq){
        const status=this.normalizeStatus(value);
        const frequency=String(freq||'').trim().toLowerCase();
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="vehicle_pm" data-row-index="${Number(rowIndex)}" data-frequency="${this.escapeHtml(frequency)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    getGeneratorArticle(){
        try{
            if(typeof window!=='undefined'&&window.generatorScheduleShared&&typeof window.generatorScheduleShared.getGpmpArticleDefinition==='function')return window.generatorScheduleShared.getGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Generator current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.generatorScheduleShared&&typeof window.generatorScheduleShared.getDefaultGpmpArticleDefinition==='function')return window.generatorScheduleShared.getDefaultGpmpArticleDefinition();
        }catch(error){console.warn('GPMP could not read Generator structure:',error);}
        return{key:'generator_pm',article:'GENERATOR',rows:[],quarters:[]};
    },
    renderGeneratorReadOnlyStatus(value,quarterIndex){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Admin editable: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="generator_pm" data-quarter-index="${Number(quarterIndex)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div>`;
    },
    summarizeGeneratorStatuses(values){
        const list=Array.isArray(values)?values:[];
        let checked=0,x=0,pending=0;
        list.forEach(value=>{const status=this.normalizeStatus(value);if(status==='checked')checked+=1;else if(status==='x')x+=1;else pending+=1;});
        return{total:list.length,checked,x,pending};
    },
    renderGeneratorGpmpRows(){
        const article=this.getGeneratorArticle();
        const rows=Array.isArray(article?.rows)?article.rows:[];
        const quarters=Array.from({length:4},(_,i)=>article?.quarters?.[i]||'');
        let html=this.renderPlanIndicatorRow('generator_pm','Generator','Transport & Power','slate','fa-bolt');
        if(!rows.length)return html+`<tr><td colspan="11" class="border p-3 text-slate-500">Generator maintenance structure is unavailable.</td></tr>`;
        const labels=['1ST QUARTER','2ND QUARTER','3RD QUARTER','4TH QUARTER'];
        const summary=this.summarizeGeneratorStatuses(quarters);
        html+=`<tr><td colspan="11" class="border border-slate-300 p-0 bg-white"><div class="gpmp-plan-matrix">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div><div class="text-[11px] font-black uppercase tracking-wide text-slate-800">${this.escapeHtml(article?.title||'Generator Preventive Maintenance Schedule')}</div><div class="mt-0.5 text-[10px] text-slate-500">Source: Generator Maintenance Plan · CY ${this.escapeHtml(article?.year||'')}</div></div>
                <button type="button" onclick="monthlyMaintenanceAdmin.openLinkedArticle('generator_pm')" class="text-[10px] font-bold text-blue-700 hover:text-blue-900">Open Generator Plan <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></button>
            </div>
            <div class="overflow-x-auto"><table class="w-full min-w-[980px] border-collapse text-[10px]">
                <thead><tr class="bg-slate-100 font-bold uppercase text-slate-700"><th rowspan="2" class="border border-slate-300 p-2 w-32">Articles</th><th rowspan="2" class="border border-slate-300 p-2 w-48">Component</th><th rowspan="2" class="border border-slate-300 p-2 w-44">Task</th><th colspan="4" class="border border-slate-300 p-2">Frequency - Quarterly</th></tr><tr class="bg-slate-50 font-bold text-slate-600">${labels.map(label=>`<th class="border border-slate-300 p-2 min-w-[120px]">${label}</th>`).join('')}</tr></thead>
                <tbody>${rows.map((row,index)=>`<tr>${index===0?`<td rowspan="${rows.length}" class="border border-slate-300 p-2 text-center align-middle font-black uppercase">${this.escapeHtml(article?.article||'GENERATOR')}</td>`:''}<td class="border border-slate-300 p-2 text-center">${this.escapeHtml(row?.component||'')}</td><td class="border border-slate-300 p-2 text-center">${this.escapeHtml(row?.task||'')}</td>${index===0?quarters.map((value,quarterIndex)=>`<td rowspan="${rows.length}" class="border border-slate-300 p-0">${this.renderGeneratorReadOnlyStatus(value,quarterIndex)}</td>`).join(''):''}</tr>`).join('')}</tbody>
            </table></div>
            <div class="grid grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_2fr_220px]">
                <div class="rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px]"><span class="font-bold text-slate-700">Quarterly:</span> ${summary.checked}/${summary.total} accomplished · <span class="font-bold text-red-600">${summary.x} X</span> · ${summary.pending} pending</div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><input type="text" data-gpmp-key="generator_pm:note" class="gpmp-note w-full bg-transparent p-1 text-[10px] outline-none" placeholder="Status / remarks" oninput="monthlyMaintenanceAdmin.scheduleAutoSave()"></div>
                <div class="rounded-md border border-slate-200 bg-white px-2 py-1"><div class="text-[9px] font-bold uppercase text-slate-400">Annual Budget</div><input type="text" data-gpmp-key="generator_pm:budget" value="-" inputmode="decimal" autocomplete="off" class="budget-input w-full bg-transparent p-1 text-right text-[11px] font-bold outline-none" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></div>
            </div>
        </div></td></tr>`;
        return html;
    },

    _dailyDbNormalizeStatus(value){
        const raw=String(value??'').trim().toLowerCase();
        if(['checked','check','yes','done','complete','completed','1','true','✓','✔'].includes(raw))return'checked';
        if(['x','no','failed','not completed','not complete','not accomplished','0','false','✕','✖'].includes(raw))return'x';
        return'';
    },
    _itDbRecordData(record){
        if(!record||typeof record!=='object')return{};
        const data=record.data??record.formData??record.form_data;
        if(data?.data&&typeof data.data==='object'&&!Array.isArray(data.data))return data.data;
        if(data&&typeof data==='object'&&!Array.isArray(data))return data;
        return record;
    },
    _dailyDbRowKey(row){
        return String(row?.rowKey||row?.id||'').trim();
    },
    _dailyDbMonthIndex(){
        const selectedDate=String(this.getSelectedDate?.()||'');
        if(/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)){
            const m=Number(selectedDate.slice(5,7))-1;
            if(Number.isInteger(m)&&m>=0&&m<=11)return m;
        }
        return new Date().getMonth();
    },
    _dailyDbMonthKey(year,month){
        return `${Number(year)}-${String(Number(month)+1).padStart(2,'0')}`;
    },
    _dailyDbToday() {
        return window.maintenanceCloud.getITPlanToday();
    },
    _dailyDbIsWorkday(year,month,day){
        const d=new Date(Number(year),Number(month),Number(day));
        if(d.getFullYear()!==Number(year)||d.getMonth()!==Number(month)||d.getDate()!==Number(day))return false;
        const dow=d.getDay();
        return dow>=1&&dow<=4;
    },
    _scheduleDailyItDatabaseMonitorRefresh(force=false){
        if(this.isGpmpUserSyncLocked())return;
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const month=this._dailyDbMonthIndex();
        const cache=this.dailyItDatabaseMonitor||{};

        const cacheReady=
            Number(cache.year)===year &&
            Number(cache.month)===month &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000;

        if(!force&&cacheReady)return;

        if(this.__dailyGpmpRefreshPromise)return;

        this.__dailyGpmpRefreshPromise=this.refreshDailyItDatabaseMonitor(force)
            .then((ok)=>{
                if(!ok)return;
                if(this.isGpmpUserSyncLocked())return;

                const mount=document.querySelector('.gpmp-maintenance-shell');
                if(!mount)return;

                const parent=mount.parentElement;
                if(!parent)return;

                parent.innerHTML=this.renderForm({
                    skipInitialize:true,
                    skipDailyDatabaseRefresh:true
                });
            })
            .catch(error=>{
                console.error('[GPMP Daily IT] Scheduled database refresh failed:',error);
            })
            .finally(()=>{
                this.__dailyGpmpRefreshPromise=null;
            });
    },
    async refreshDailyItDatabaseMonitor(force=false){
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const month=this._dailyDbMonthIndex();
        const cache=this.dailyItDatabaseMonitor||{};

        if(
            !force &&
            Number(cache.year)===year &&
            Number(cache.month)===month &&
            !cache.loading &&
            Date.now()-Number(cache.loadedAt||0)<10000
        ){
            return true;
        }

        const pending=this.dailyItDatabaseMonitor={
            year,
            month,
            recordsByPeriod:{},
            loading:true,
            loadedAt:0,
            error:''
        };

        try{
            const cloud=window.maintenanceCloud;
            const monthKey=this._dailyDbMonthKey(year,month);
            const result=await cloud.getITPlanFrequencyRecords('it_daily_monitoring',year);

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Unable to load Daily IT records from Maintenance_Forms.'
                );
            }

            if(this.dailyItDatabaseMonitor!==pending)return false;

            const recordsByPeriod={};
            const yearlyRecords=[];

            (Array.isArray(result.records)?result.records:[]).forEach(record=>{
                const formType=String(record?.formType||record?.form_type||'').trim();
                const role=String(record?.role||'shared').trim().toLowerCase();
                const period=String(record?.period||'').trim();

                if(formType!=='it_daily_monitoring')return;
                if(role!=='shared')return;
                if(!period.startsWith(year+'-'))return;
                yearlyRecords.push(record);
                if(!period.startsWith(monthKey+'-'))return;

                const previous=recordsByPeriod[period];
                const prevStamp=String(previous?.lastUpdated||previous?.last_updated||'');
                const nextStamp=String(record?.lastUpdated||record?.last_updated||'');

                if(!previous||nextStamp>=prevStamp){
                    recordsByPeriod[period]=record;
                }
            });

            const occurrences = cloud.getITPlanOccurrences(yearlyRecords, monthKey);

            this.dailyItDatabaseMonitor={
                year,
                month,
                recordsByPeriod,
                occurrences,
                loading:false,
                loadedAt:Date.now(),
                error:''
            };

            console.info('[GPMP Daily IT] Maintenance_Forms synchronized',{
                year,
                month:month+1,
                periodPrefix:year+'-',
                formType:'it_daily_monitoring',
                role:'shared',
                recordCount:Object.keys(recordsByPeriod).length,
                periods:Object.keys(recordsByPeriod).sort(),
                source:'Maintenance_Forms'
            });

            return true;
        }catch(error){
            if(this.dailyItDatabaseMonitor!==pending)return false;
            console.error('[GPMP Daily IT] Database load failed:',error);
            this.dailyItDatabaseMonitor={
                year,
                month,
                recordsByPeriod:{},
                loading:false,
                loadedAt:0,
                error:error?.message||String(error)
            };
            return false;
        }
    },
    _dailyDbStatusFromRecord(record,row,freq,periodKey=''){
        const data=this._itDbRecordData(record);
        const rowKey=this._dailyDbRowKey(row);
        const f=String(freq||'').toLowerCase();

        if(periodKey){
            const bucket=data?.__frequencyPeriods?.[rowKey]?.[f];
            if(
                bucket &&
                typeof bucket==='object' &&
                !Array.isArray(bucket) &&
                Object.prototype.hasOwnProperty.call(bucket,periodKey)
            ){
                return this._dailyDbNormalizeStatus(bucket[periodKey]);
            }
        }

        return this._dailyDbNormalizeStatus(
            data?.[rowKey]?.[f] ??
            data?.items?.[rowKey]?.[f] ??
            data?.[`${rowKey}:${f}`]
        );
    },

    _dailyDbFrequencyItems(freq) {
        const month = String(this.getSelectedYear()) + '-' + String(this._dailyDbMonthIndex() + 1).padStart(2, '0');
        return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), month);
    },
    _dailyDbFindFrequencyStatus(row, freq, periodKey) {
        const rowKey = this._dailyDbRowKey(row);
        const code = String(freq || '').toLowerCase();
        const key = code === 's' ? periodKey.replace(/-H([12])$/, '-S$1') : periodKey;
        const status = this.dailyItDatabaseMonitor?.occurrences?.[rowKey]?.[code]?.[key];
        return { found: status !== undefined, status: this._dailyDbNormalizeStatus(status) };
    },
    _dailyDbFrequencySummary(row,freq){
        const f=String(freq||'').toLowerCase();
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const month=this._dailyDbMonthIndex();
        const cache=this.dailyItDatabaseMonitor||{};
        const today=this._dailyDbToday();

        let required=0;
        let completed=0;
        let exceptions=0;
        let pending=0;
        let noRecord=0;
        let upcoming=0;

        if(cache.loading){
            return{loading:true,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        if(cache.error){
            return{error:cache.error,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        if(f==='d'){
            const days=new Date(year,month+1,0).getDate();

            for(let day=1;day<=days;day++){
                if(!this._dailyDbIsWorkday(year,month,day))continue;

                const period=`${this._dailyDbMonthKey(year,month)}-${String(day).padStart(2,'0')}`;

                if(period>today){
                    upcoming++;
                    continue;
                }

                required++;

                const saved = this._dailyDbFindFrequencyStatus(row, 'd', period);
                if (!saved.found && !cache.recordsByPeriod?.[period]) noRecord++;
                const status = saved.status;

                if(status==='checked')completed++;
                else if(status==='x')exceptions++;
                else pending++;
            }
        }else{
            /*
             * Required occurrences come from the actual Daily-plan frequency
             * schedule. Status values still come only from Maintenance_Forms.
             */
            const items=this._dailyDbFrequencyItems(f);

            items.forEach(item=>{
                if(!item.due){
                    upcoming++;
                    return;
                }

                required++;

                const saved=this._dailyDbFindFrequencyStatus(
                    row,
                    f,
                    item.key
                );

                if(!saved.found){
                    noRecord++;
                    pending++;
                    return;
                }

                if(saved.status==='checked')completed++;
                else if(saved.status==='x')exceptions++;
                else pending++;
            });
        }

        return{
            loading:false,
            required,
            completed,
            exceptions,
            pending,
            noRecord,
            upcoming,
            percent:required?Math.round((completed/required)*100):0
        };
    },
    _dailyDbPeriodDisplay(row,freq,periodKey){
        const f=String(freq||'').toLowerCase();
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const month=this._dailyDbMonthIndex();
        const cache=this.dailyItDatabaseMonitor||{};
        const record=cache.recordsByPeriod?.[periodKey];

        if(f==='d'){
            const date=new Date(periodKey+'T00:00:00');
            const saved = this._dailyDbFindFrequencyStatus(row, 'd', periodKey);

            return{
                key:periodKey,
                label:String(date.getDate()),
                sub:date.toLocaleDateString('en-PH',{weekday:'short'}),
                status: saved.status,
                hasRecord: saved.found || !!record,
                due:periodKey<=this._dailyDbToday(),
                locked:!this._dailyDbIsWorkday(
                    date.getFullYear(),
                    date.getMonth(),
                    date.getDate()
                )
            };
        }

        return{
            key:periodKey,
            label:periodKey,
            sub:'',
            status:'',
            hasRecord:false,
            due:false,
            locked:false
        };
    },
    _ensureDailyDbCalendarDialog(){
        let dialog=document.getElementById('gpmp-daily-db-calendar-dialog');
        if(dialog)return dialog;

        dialog=document.createElement('dialog');
        dialog.id='gpmp-daily-db-calendar-dialog';
        dialog.className='gpmp-daily-db-calendar-dialog';

        dialog.innerHTML=`
            <div class="gpmp-daily-calendar-panel">
                <div class="gpmp-daily-calendar-header">
                    <div>
                        <p class="gpmp-daily-calendar-eyebrow">DAILY MAINTENANCE CALENDAR</p>
                        <h3 id="gpmp-daily-calendar-title">Daily Maintenance</h3>
                        <p id="gpmp-daily-calendar-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="gpmp-daily-calendar-close"
                        onclick="monthlyMaintenanceAdmin.closeDailyDbCalendar()"
                        aria-label="Close"
                    >×</button>
                </div>

                <div id="gpmp-daily-calendar-summary" class="gpmp-daily-calendar-summary"></div>
                <div id="gpmp-daily-calendar-grid" class="gpmp-daily-calendar-grid"></div>

                <div class="gpmp-daily-calendar-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>—</b> Not applicable</span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('cancel',event=>{
            event.preventDefault();
            this.closeDailyDbCalendar();
        });

        return dialog;
    },
    openDailyDbCalendar(rowKey,freq='d'){
        const source=this.getDailyItArticle?.();
        const articles=Array.isArray(source?.articles)?source.articles:[];

        let row=null;
        for(const article of articles){
            const rows=Array.isArray(article?.rows)?article.rows:[];
            const found=rows.find(item=>this._dailyDbRowKey(item)===String(rowKey||''));
            if(found){row=found;break;}
        }

        if(!row)return;

        const f=String(freq||'d').toLowerCase();
        if(f!=='d')return;

        const dialog=this._ensureDailyDbCalendarDialog();
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const month=this._dailyDbMonthIndex();
        const monthName=new Date(year,month,1).toLocaleDateString(
            'en-PH',
            {month:'long',year:'numeric'}
        );
        const summary=this._dailyDbFrequencySummary(row,'d');

        const title=dialog.querySelector('#gpmp-daily-calendar-title');
        const subtitle=dialog.querySelector('#gpmp-daily-calendar-subtitle');
        const summaryHost=dialog.querySelector('#gpmp-daily-calendar-summary');
        const grid=dialog.querySelector('#gpmp-daily-calendar-grid');

        if(title){
            title.textContent=`${monthName} · ${String(row?.specific||row?.task||'Daily Maintenance')}`;
        }

        if(subtitle){
            const parts=[
                String(row?.specific||'').trim(),
                String(row?.task||'').trim()
            ].filter(Boolean);
            subtitle.textContent=parts.join(' — ');
        }

        if(summaryHost){
            summaryHost.innerHTML=`
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>
            `;
        }

        if(grid){
            const firstDay=new Date(year,month,1).getDay();
            const days=new Date(year,month+1,0).getDate();
            const cells=[];

            for(let i=0;i<firstDay;i++){
                cells.push('<div class="gpmp-daily-calendar-blank"></div>');
            }

            for(let day=1;day<=days;day++){
                const period=`${this._dailyDbMonthKey(year,month)}-${String(day).padStart(2,'0')}`;
                const info=this._dailyDbPeriodDisplay(row,'d',period);

                let tone='is-upcoming';
                let symbol='—';
                let label='Upcoming';

                if(info.locked){
                    tone='is-locked';
                    label='Not applicable';
                }else if(info.status==='checked'){
                    tone='is-checked';
                    symbol='✓';
                    label='Completed';
                }else if(info.status==='x'){
                    tone='is-x';
                    symbol='X';
                    label='Not accomplished';
                }else if(info.due){
                    tone='is-pending';
                    label=info.hasRecord?'Pending':'No record';
                }

                cells.push(`
                    <div class="gpmp-daily-calendar-day ${tone}">
                        <div class="gpmp-daily-calendar-date">${info.label}</div>
                        <div class="gpmp-daily-calendar-dow">${info.sub}</div>
                        <div class="gpmp-daily-calendar-symbol">${symbol}</div>
                        <div class="gpmp-daily-calendar-status">${label}</div>
                    </div>
                `);
            }

            grid.innerHTML=cells.join('');
        }

        if(!dialog.open)dialog.showModal();
    },
    closeDailyDbCalendar(){
        const dialog=document.getElementById('gpmp-daily-db-calendar-dialog');
        if(dialog?.open)dialog.close();
    },

    _ensureDailyDbFrequencyDialog(){
        let dialog=document.getElementById('gpmp-daily-db-frequency-dialog');
        if(dialog)return dialog;

        dialog=document.createElement('dialog');
        dialog.id='gpmp-daily-db-frequency-dialog';
        dialog.className='gpmp-daily-db-calendar-dialog';

        dialog.innerHTML=`
            <div class="gpmp-daily-calendar-panel">
                <div class="gpmp-daily-calendar-header">
                    <div>
                        <p class="gpmp-daily-calendar-eyebrow">MAINTENANCE FREQUENCY DETAIL</p>
                        <h3 id="gpmp-daily-frequency-title">Maintenance Periods</h3>
                        <p id="gpmp-daily-frequency-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="gpmp-daily-calendar-close"
                        onclick="monthlyMaintenanceAdmin.closeDailyDbFrequencyDialog()"
                        aria-label="Close"
                    >×</button>
                </div>

                <div id="gpmp-daily-frequency-summary" class="gpmp-daily-calendar-summary"></div>
                <div id="gpmp-daily-frequency-grid" class="gpmp-daily-frequency-grid"></div>

                <div class="gpmp-daily-calendar-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>No Record</b> No saved database occurrence</span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('cancel',event=>{
            event.preventDefault();
            this.closeDailyDbFrequencyDialog();
        });

        return dialog;
    },
    _dailyDbFrequencyName(freq){
        return{
            w:'Weekly',
            m:'Monthly',
            q:'Quarterly',
            s:'Semi-Annual',
            a:'Annual'
        }[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
    },
    openDailyDbFrequencyDialog(rowKey,freq){
        const code=String(freq||'').toLowerCase();
        if(code==='d'){
            this.openDailyDbCalendar(rowKey,'d');
            return;
        }

        const source=this.getDailyItArticle?.();
        const articles=Array.isArray(source?.articles)?source.articles:[];

        let row=null;
        for(const article of articles){
            const rows=Array.isArray(article?.rows)?article.rows:[];
            const found=rows.find(item=>this._dailyDbRowKey(item)===String(rowKey||''));
            if(found){row=found;break;}
        }

        if(!row)return;

        const dialog=this._ensureDailyDbFrequencyDialog();
        const summary=this._dailyDbFrequencySummary(row,code);
        const items=this._dailyDbFrequencyItems(code);

        const title=dialog.querySelector('#gpmp-daily-frequency-title');
        const subtitle=dialog.querySelector('#gpmp-daily-frequency-subtitle');
        const summaryHost=dialog.querySelector('#gpmp-daily-frequency-summary');
        const grid=dialog.querySelector('#gpmp-daily-frequency-grid');

        if(title){
            title.textContent=`${this._dailyDbFrequencyName(code)} · ${String(row?.specific||row?.component||'Maintenance')}`;
        }

        if(subtitle){
            subtitle.textContent=[
                String(row?.specific||'').trim(),
                String(row?.task||'').trim()
            ].filter(Boolean).join(' — ');
        }

        if(summaryHost){
            summaryHost.innerHTML=`
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>
            `;
        }

        if(grid){
            grid.innerHTML=items.map(item=>{
                const saved=this._dailyDbFindFrequencyStatus(row,code,item.key);

                let tone='is-upcoming';
                let symbol='—';
                let label='Upcoming';

                if(item.due){
                    if(!saved.found){
                        tone='is-pending';
                        label='No Record';
                    }else if(saved.status==='checked'){
                        tone='is-checked';
                        symbol='✓';
                        label='Completed';
                    }else if(saved.status==='x'){
                        tone='is-x';
                        symbol='X';
                        label='Not accomplished';
                    }else{
                        tone='is-pending';
                        label='Pending';
                    }
                }else if(saved.status==='checked'){
                    tone='is-checked';
                    symbol='✓';
                    label='Completed · Advance';
                }else if(saved.status==='x'){
                    tone='is-x';
                    symbol='X';
                    label='Not accomplished · Advance';
                }

                return `
                    <div class="gpmp-daily-frequency-period ${tone}">
                        <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                        <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                        <div class="gpmp-daily-calendar-symbol">${symbol}</div>
                        <div class="gpmp-daily-calendar-status">${label}</div>
                    </div>
                `;
            }).join('');
        }

        if(!dialog.open)dialog.showModal();
    },
    closeDailyDbFrequencyDialog(){
        const dialog=document.getElementById('gpmp-daily-db-frequency-dialog');
        if(dialog?.open)dialog.close();
    },
    _renderDailyDbPercentageCell(row,freq){
        const summary=this._dailyDbFrequencySummary(row,freq);
        const frequency=String(freq||'').toLowerCase();
        const rowKey=this.escapeHtml(this._dailyDbRowKey(row));
        const clickAction=frequency==='d'
            ?`monthlyMaintenanceAdmin.openDailyDbCalendar('${rowKey}','d')`
            :`monthlyMaintenanceAdmin.openDailyDbFrequencyDialog('${rowKey}','${frequency}')`;

        if(summary.loading){
            return `<td data-gpmp-daily-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-blue-500">Loading…</span>
            </td>`;
        }

        if(summary.error){
            return `<td data-gpmp-daily-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-red-600" title="${this.escapeHtml(summary.error)}">DB Error</span>
            </td>`;
        }

        const tone=
            summary.required===0
                ?'border-slate-200 bg-slate-50 text-slate-400'
                :summary.percent===100
                    ?'border-emerald-200 bg-emerald-50 text-emerald-700'
                    :summary.percent>=80
                        ?'border-teal-200 bg-teal-50 text-teal-700'
                        :summary.percent>=50
                            ?'border-amber-200 bg-amber-50 text-amber-700'
                            :'border-red-200 bg-red-50 text-red-700';

        const countText=summary.required
            ?`${summary.completed}/${summary.required}`
            :'—';

        const percentText=summary.required
            ?`${summary.percent}%`
            :'No due';

        return `<td data-gpmp-daily-readonly="true"
                    contenteditable="false"
                    class="border border-black p-1 text-center align-middle select-none">
            <button
                type="button"
                onclick="${clickAction}"
                data-gpmp-daily-summary="true"
                data-gpmp-daily-frequency="${frequency}"
                class="gpmp-daily-summary-card mx-auto flex min-h-[40px] min-w-[58px] flex-col items-center justify-center rounded-md border ${tone} px-1 py-1 cursor-pointer hover:shadow-sm"
                title="${summary.completed}/${summary.required} completed · ${summary.exceptions} X · ${summary.pending} pending · Click to open ${frequency.toUpperCase()} periods"
            >
                <span class="text-[10px] font-black pointer-events-none">${countText}</span>
                <span class="text-[9px] font-black pointer-events-none">${percentText}</span>
            </button>
        </td>`;
    },
    _renderDailyDbMonitoringNote(row){
        const summaries=['d','w','m','q','s','a'].map(freq=>this._dailyDbFrequencySummary(row,freq));

        if(summaries.some(item=>item.loading)){
            return 'Loading Daily IT database…';
        }

        const dbError=summaries.find(item=>item.error);
        if(dbError)return 'Daily IT database unavailable';

        const required=summaries.reduce((sum,item)=>sum+Number(item.required||0),0);
        const completed=summaries.reduce((sum,item)=>sum+Number(item.completed||0),0);
        const exceptions=summaries.reduce((sum,item)=>sum+Number(item.exceptions||0),0);
        const pending=summaries.reduce((sum,item)=>sum+Number(item.pending||0),0);
        const noRecord=summaries.reduce((sum,item)=>sum+Number(item.noRecord||0),0);

        if(!required){
            return noRecord>0
                ?`${noRecord} due occurrence(s) with no database record`
                :'No due database occurrence';
        }

        const overall=Math.round((completed/required)*100);
        const details=[];
        if(exceptions)details.push(`${exceptions} exception(s)`);
        if(pending)details.push(`${pending} pending`);
        if(noRecord)details.push(`${noRecord} no record`);

        return `${overall}% overall${details.length?' · '+details.join(' · '):' · Completed'}`;
    },
    getDailyItArticle(){
        try{
            if(typeof window!=='undefined'&&window.itEquipmentDailyShared&&typeof window.itEquipmentDailyShared.getGpmpArticleDefinition==='function'){
                return window.itEquipmentDailyShared.getGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Daily IT current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.itEquipmentDailyShared&&typeof window.itEquipmentDailyShared.getDefaultGpmpArticleDefinition==='function'){
                return window.itEquipmentDailyShared.getDefaultGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Daily IT structure:',error);}
        return{key:'daily_it',title:'IT Equipment Maintenance Monitoring (Daily)',articles:[]};
    },
    renderDailyItGpmpRows(yearly){
        const source=this.getDailyItArticle();
        const articles=Array.isArray(source?.articles)?source.articles:[];
        if(!articles.length){
            return `<tr data-gpmp-print-unavailable="Daily IT Maintenance"><td colspan="11" class="border p-3 text-slate-500">Daily IT maintenance structure is unavailable.</td></tr>`;
        }
        let html=`
            <tr data-gpmp-print-plan="Daily IT Maintenance" class="bg-emerald-50">
                <td colspan="11" class="border border-emerald-200 px-3 py-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-800">
                                <i class="fa-solid fa-calendar-day"></i>
                                Daily Maintenance Plan
                            </span>
                            <span class="text-[10px] font-semibold text-slate-500">IT Monitoring</span>
                        </div>
                        <button type="button"
                                onclick="monthlyMaintenanceAdmin.openLinkedArticle('daily_it')"
                                class="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 hover:text-emerald-900">
                            Open Daily IT Monitoring
                            <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        articles.forEach(article=>{
            const rows=Array.isArray(article?.rows)?article.rows:[];
            if(!rows.length)return;
            const precedingHtml=html;
            html='';
            const groups=[];
            rows.forEach(row=>{
                const primary=String(row?.component||'').trim();
                let group=groups[groups.length-1];
                if(!group||group.primary!==primary){
                    group={primary,items:[]};
                    groups.push(group);
                }
                group.items.push(row);
            });
            let articleRendered=false;
            groups.forEach(group=>{
                const groupSpan=group.items.length;
                let specificRemaining=0;
                group.items.forEach((row,index)=>{
                    html+='<tr>';
                    if(!articleRendered){
                        html+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center align-middle text-slate-800">${this.escapeHtml(article?.article||'IT / EQUIPMENT')}</td>`;
                        articleRendered=true;
                    }
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top font-bold">${this.escapeHtml(group.primary||'')}</td>`;
                    }
                    if(!specificRemaining){
                        const specific=String(row?.specific||'').trim();
                        let span=1;
                        while(index+span<group.items.length&&String(group.items[index+span]?.specific||'').trim()===specific)span+=1;
                        html+=`<td rowspan="${span}" class="border border-slate-300 p-2 align-top" data-gpmp-it-specific>${this.escapeHtml(specific||'—')}</td>`;
                        specificRemaining=span;
                    }
                    specificRemaining-=1;
                    html+=`<td class="border border-slate-300 p-2 align-top" data-gpmp-it-task>${this.escapeHtml(row?.task||'—')}</td>`;
                    ['d','w','m','q','s','a'].forEach(freq=>{html+=(yearly ? yearly.itCell(this, 'daily', row, freq) : this._renderDailyDbPercentageCell(row,freq));});
                    html+=`<td data-gpmp-daily-readonly="true" contenteditable="false" class="border p-2 text-[9px] leading-4 text-slate-600 select-none">${yearly ? '' : this.escapeHtml(this._renderDailyDbMonitoringNote(row))}</td>`;
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top"><input type="text" data-gpmp-key="daily_it:budget:${this.escapeHtml(String(article?.key||article?.article||'IT'))}:${this.escapeHtml(group.primary)}" value="-" inputmode="decimal" autocomplete="off" title="Enter ${this.escapeHtml(article?.article||'IT')} Daily plan budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
                    }
                    html+='</tr>';
                });
            });
            html=precedingHtml+this.renderItHierarchyTable(html,'daily_it');
        });
        return html;
    },
    generateDailyItLinkedStatusCell(value,rowKey,freq){
        const status=this.normalizeStatus(value);
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="daily_it" data-row-key="${this.escapeHtml(rowKey||'')}" data-frequency="${this.escapeHtml(freq||'')}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    _scheduleMonthlyItDatabaseMonitorRefresh(force=false){
        if(this.isGpmpUserSyncLocked())return;
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const cache=this.monthlyItDatabaseMonitor||{};

        const cacheReady=
            Number(cache.year)===year &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000;

        if(!force&&cacheReady)return;
        if(this.__monthlyGpmpRefreshPromise)return;

        this.__monthlyGpmpRefreshPromise=this.refreshMonthlyItDatabaseMonitor(force)
            .then(ok=>{
                if(!ok)return;
                if(this.isGpmpUserSyncLocked())return;

                const mount=document.querySelector('.gpmp-maintenance-shell');
                const parent=mount?.parentElement;
                if(!parent)return;

                parent.innerHTML=this.renderForm({
                    skipInitialize:true,
                    skipDailyDatabaseRefresh:true,
                    skipWeeklyDatabaseRefresh:true,
                    skipMonthlyDatabaseRefresh:true
                });
            })
            .catch(error=>{
                console.error('[GPMP Monthly IT] Scheduled database refresh failed:',error);
            })
            .finally(()=>{
                this.__monthlyGpmpRefreshPromise=null;
            });
    },
    async refreshMonthlyItDatabaseMonitor(force=false){
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const cache=this.monthlyItDatabaseMonitor||{};

        if(
            !force &&
            Number(cache.year)===year &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000
        ){
            return true;
        }

        this.monthlyItDatabaseMonitor={
            year,
            records:[],
            loading:true,
            loadedAt:0,
            error:''
        };

        try{
            if(typeof api==='undefined'||typeof api.get!=='function'){
                throw new Error('Maintenance database API is unavailable.');
            }

            const result=await api.get(
                'getMaintenanceForms',
                `&formType=${encodeURIComponent('it_monthly_checklist')}`+
                `&role=${encodeURIComponent('shared')}`+
                `&periodPrefix=${encodeURIComponent(String(year)+'-')}`+
                `&fresh=1&_=${Date.now()}`
            );

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Unable to load Monthly IT records from Maintenance_Forms.'
                );
            }

            const records=(Array.isArray(result.records)?result.records:[])
                .filter(record=>{
                    const formType=String(record?.formType||record?.form_type||'').trim();
                    const role=String(record?.role||'shared').trim().toLowerCase();
                    const period=String(record?.period||'').trim();

                    return(
                        formType==='it_monthly_checklist' &&
                        role==='shared' &&
                        period.startsWith(String(year)+'-')
                    );
                })
                .sort((a,b)=>{
                    const ap=String(a?.period||'');
                    const bp=String(b?.period||'');
                    if(ap!==bp)return ap.localeCompare(bp);
                    const at=String(a?.lastUpdated||a?.last_updated||a?.updatedAt||'');
                    const bt=String(b?.lastUpdated||b?.last_updated||b?.updatedAt||'');
                    return at.localeCompare(bt);
                });

            this.monthlyItDatabaseMonitor={
                year,
                records,
                loading:false,
                loadedAt:Date.now(),
                error:''
            };

            console.info('[GPMP Monthly IT] Maintenance_Forms synchronized',{
                year,
                periodPrefix:String(year)+'-',
                formType:'it_monthly_checklist',
                role:'shared',
                recordCount:records.length,
                periods:records.map(record=>String(record?.period||'')).filter(Boolean),
                source:'Maintenance_Forms'
            });

            return true;
        }catch(error){
            console.error('[GPMP Monthly IT] Database load failed:',error);

            this.monthlyItDatabaseMonitor={
                year,
                records:[],
                loading:false,
                loadedAt:0,
                error:error?.message||String(error)
            };

            return false;
        }
    },
    _monthlyDbStatus(value){
        const raw=String(value??'').trim().toLowerCase();
        if(['checked','check','yes','done','complete','completed','1','true','✓','✔'].includes(raw))return'checked';
        if(['x','no','failed','not completed','not complete','not accomplished','0','false','✕','✖'].includes(raw))return'x';
        return'';
    },
    _monthlyDbMonthIndex(){
        const selected=String(this.getSelectedDate?.()||'');
        if(/^\d{4}-\d{2}-\d{2}$/.test(selected)){
            const month=Number(selected.slice(5,7))-1;
            if(Number.isInteger(month)&&month>=0&&month<=11)return month;
        }
        return new Date().getMonth();
    },
    _monthlyDbToday() {
        return window.maintenanceCloud.getITPlanToday();
    },
    _monthlyDbFrequencyItems(freq) {
        const month = String(this.getSelectedYear()) + '-' + String(this._monthlyDbMonthIndex() + 1).padStart(2, '0');
        return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), month);
    },
    _monthlyDbLatestOccurrence(rowKey, freq, periodKey) {
        const month = String(this.getSelectedYear()) + '-' + String(this._monthlyDbMonthIndex() + 1).padStart(2, '0');
        const status = window.maintenanceCloud.getITPlanOccurrence(this.monthlyItDatabaseMonitor?.records,
            month, String(rowKey || '').trim(), String(freq || '').toLowerCase(), periodKey);
        return { found: status !== undefined, status: this._monthlyDbStatus(status) };
    },
    _monthlyDbFrequencySummary(row,freq){
        const cache=this.monthlyItDatabaseMonitor||{};

        if(cache.loading){
            return{loading:true,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        if(cache.error){
            return{error:cache.error,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        const rowKey=String(row?.rowKey||row?.id||'').trim();

        let required=0;
        let completed=0;
        let exceptions=0;
        let pending=0;
        let noRecord=0;
        let upcoming=0;

        this._monthlyDbFrequencyItems(freq).forEach(item=>{
            if(item.locked)return;

            if(!item.due){
                upcoming++;
                return;
            }

            required++;

            const saved=this._monthlyDbLatestOccurrence(
                rowKey,
                freq,
                item.key
            );

            if(!saved.found){
                noRecord++;
                pending++;
            }else if(saved.status==='checked'){
                completed++;
            }else if(saved.status==='x'){
                exceptions++;
            }else{
                pending++;
            }
        });

        return{
            loading:false,
            required,
            completed,
            exceptions,
            pending,
            noRecord,
            upcoming,
            percent:required?Math.round((completed/required)*100):0
        };
    },
    _monthlyDbMonitoringNote(row){
        const summaries=['d','w','m','q','s','a'].map(freq=>
            this._monthlyDbFrequencySummary(row,freq)
        );

        if(summaries.some(item=>item.loading))return'Loading Monthly IT database…';

        const error=summaries.find(item=>item.error);
        if(error)return'Monthly IT database unavailable';

        const required=summaries.reduce((sum,item)=>sum+Number(item.required||0),0);
        const completed=summaries.reduce((sum,item)=>sum+Number(item.completed||0),0);
        const exceptions=summaries.reduce((sum,item)=>sum+Number(item.exceptions||0),0);
        const pending=summaries.reduce((sum,item)=>sum+Number(item.pending||0),0);
        const noRecord=summaries.reduce((sum,item)=>sum+Number(item.noRecord||0),0);

        if(!required)return'No due occurrence';

        const overall=Math.round((completed/required)*100);
        const notes=[];
        if(exceptions)notes.push(`${exceptions} exception(s)`);
        if(pending)notes.push(`${pending} pending`);
        if(noRecord)notes.push(`${noRecord} no record`);

        return`${overall}% overall${notes.length?' · '+notes.join(' · '):' · Completed'}`;
    },
    _ensureMonthlyDbFrequencyDialog(){
        let dialog=document.getElementById('gpmp-monthly-db-frequency-dialog');
        if(dialog)return dialog;

        dialog=document.createElement('dialog');
        dialog.id='gpmp-monthly-db-frequency-dialog';
        dialog.className='gpmp-daily-db-calendar-dialog';

        dialog.innerHTML=`
            <div class="gpmp-daily-calendar-panel">
                <div class="gpmp-daily-calendar-header">
                    <div>
                        <p class="gpmp-daily-calendar-eyebrow">MONTHLY IT MAINTENANCE DETAIL</p>
                        <h3 id="gpmp-monthly-frequency-title">Maintenance Periods</h3>
                        <p id="gpmp-monthly-frequency-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="gpmp-daily-calendar-close"
                        onclick="monthlyMaintenanceAdmin.closeMonthlyDbFrequencyDialog()"
                        aria-label="Close"
                    >×</button>
                </div>

                <div id="gpmp-monthly-frequency-summary" class="gpmp-daily-calendar-summary"></div>
                <div id="gpmp-monthly-frequency-grid" class="gpmp-daily-frequency-grid"></div>

                <div class="gpmp-daily-calendar-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>No Record</b> No saved database occurrence</span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('cancel',event=>{
            event.preventDefault();
            this.closeMonthlyDbFrequencyDialog();
        });

        return dialog;
    },
    _monthlyDbFrequencyName(freq){
        return{
            d:'Daily',
            w:'Weekly',
            m:'Monthly',
            q:'Quarterly',
            s:'Semi-Annual',
            a:'Annual'
        }[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
    },
    openMonthlyDbFrequencyDialog(rowKey,freq){
        const code=String(freq||'').toLowerCase();
        const key=String(rowKey||'').trim();

        const source=this.getMonthlyItArticle?.();
        const articles=Array.isArray(source?.articles)?source.articles:[];

        let row=null;
        for(const article of articles){
            const rows=Array.isArray(article?.rows)?article.rows:[];
            const found=rows.find(item=>
                String(item?.rowKey||item?.id||'').trim()===key
            );
            if(found){row=found;break;}
        }

        if(!row)return;

        const dialog=this._ensureMonthlyDbFrequencyDialog();
        const summary=this._monthlyDbFrequencySummary(row,code);
        const items=this._monthlyDbFrequencyItems(code);

        const title=dialog.querySelector('#gpmp-monthly-frequency-title');
        const subtitle=dialog.querySelector('#gpmp-monthly-frequency-subtitle');
        const summaryHost=dialog.querySelector('#gpmp-monthly-frequency-summary');
        const grid=dialog.querySelector('#gpmp-monthly-frequency-grid');

        if(title){
            title.textContent=`${this._monthlyDbFrequencyName(code)} · ${String(row?.specific||row?.component||'Monthly IT')}`;
        }

        if(subtitle){
            subtitle.textContent=[
                String(row?.specific||'').trim(),
                String(row?.task||'').trim()
            ].filter(Boolean).join(' — ');
        }

        if(summaryHost){
            summaryHost.innerHTML=`
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>
            `;
        }

        if(grid){
            grid.innerHTML=items.map(item=>{
                if(item.locked){
                    return`
                        <div class="gpmp-daily-frequency-period is-upcoming">
                            <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                            <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                            <div class="gpmp-daily-calendar-symbol">—</div>
                            <div class="gpmp-daily-calendar-status">Not applicable</div>
                        </div>
                    `;
                }

                const saved=this._monthlyDbLatestOccurrence(
                    String(row?.rowKey||row?.id||'').trim(),
                    code,
                    item.key
                );

                const due = item.due;

                let tone='is-upcoming';
                let symbol='—';
                let statusLabel='Upcoming';

                if(due){
                    if(!saved.found){
                        tone='is-pending';
                        statusLabel='No Record';
                    }else if(saved.status==='checked'){
                        tone='is-checked';
                        symbol='✓';
                        statusLabel='Completed';
                    }else if(saved.status==='x'){
                        tone='is-x';
                        symbol='X';
                        statusLabel='Not accomplished';
                    }else{
                        tone='is-pending';
                        statusLabel='Pending';
                    }
                }else if(saved.found&&saved.status==='checked'){
                    tone='is-checked';
                    symbol='✓';
                    statusLabel='Completed · Advance';
                }else if(saved.found&&saved.status==='x'){
                    tone='is-x';
                    symbol='X';
                    statusLabel='Not accomplished · Advance';
                }

                return`
                    <div class="gpmp-daily-frequency-period ${tone}">
                        <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                        <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                        <div class="gpmp-daily-calendar-symbol">${symbol}</div>
                        <div class="gpmp-daily-calendar-status">${statusLabel}</div>
                    </div>
                `;
            }).join('');
        }

        if(!dialog.open)dialog.showModal();
    },
    closeMonthlyDbFrequencyDialog(){
        const dialog=document.getElementById('gpmp-monthly-db-frequency-dialog');
        if(dialog?.open)dialog.close();
    },
    _renderMonthlyDbPercentageCell(row,freq){
        const summary=this._monthlyDbFrequencySummary(row,freq);
        const code=String(freq||'').toLowerCase();
        const rowKey=this.escapeHtml(String(row?.rowKey||row?.id||'').trim());

        if(summary.loading){
            return`<td data-gpmp-monthly-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-blue-500">Loading…</span>
            </td>`;
        }

        if(summary.error){
            return`<td data-gpmp-monthly-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-red-600" title="${this.escapeHtml(summary.error)}">DB Error</span>
            </td>`;
        }

        const tone=
            summary.required===0
                ?'border-slate-200 bg-slate-50 text-slate-400'
                :summary.percent===100
                    ?'border-emerald-200 bg-emerald-50 text-emerald-700'
                    :summary.percent>=80
                        ?'border-teal-200 bg-teal-50 text-teal-700'
                        :summary.percent>=50
                            ?'border-amber-200 bg-amber-50 text-amber-700'
                            :'border-red-200 bg-red-50 text-red-700';

        return`<td data-gpmp-monthly-readonly="true"
                    contenteditable="false"
                    class="border border-black p-1 text-center align-middle select-none">
            <button
                type="button"
                onclick="monthlyMaintenanceAdmin.openMonthlyDbFrequencyDialog('${rowKey}','${code}')"
                data-gpmp-monthly-summary="true"
                class="gpmp-daily-summary-card mx-auto flex min-h-[40px] min-w-[58px] flex-col items-center justify-center rounded-md border ${tone} px-1 py-1 cursor-pointer hover:shadow-sm"
                title="${summary.completed}/${summary.required} completed · ${summary.exceptions} X · ${summary.pending} pending · Click to open ${code.toUpperCase()} periods"
            >
                <span class="text-[10px] font-black pointer-events-none">${summary.required?`${summary.completed}/${summary.required}`:'—'}</span>
                <span class="text-[9px] font-black pointer-events-none">${summary.required?`${summary.percent}%`:'No due'}</span>
            </button>
        </td>`;
    },
    getMonthlyItArticle(){
        try{
            if(typeof window!=='undefined'&&window.itEquipmentMonthlyShared&&typeof window.itEquipmentMonthlyShared.getGpmpArticleDefinition==='function'){
                return window.itEquipmentMonthlyShared.getGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Monthly IT current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.itEquipmentMonthlyShared&&typeof window.itEquipmentMonthlyShared.getDefaultGpmpArticleDefinition==='function'){
                return window.itEquipmentMonthlyShared.getDefaultGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Monthly IT structure:',error);}
        return{key:'monthly_it',title:'IT Equipment Maintenance Checklist (Monthly)',articles:[]};
    },
    renderMonthlyItGpmpRows(yearly){
        const source=this.getMonthlyItArticle();
        const articles=Array.isArray(source?.articles)?source.articles:[];
        if(!articles.length){
            return `<tr data-gpmp-print-unavailable="Monthly IT Maintenance"><td colspan="11" class="border p-3 text-slate-500">Monthly IT maintenance structure is unavailable.</td></tr>`;
        }
        let html=`
            <tr data-gpmp-print-plan="Monthly IT Maintenance" class="bg-amber-50">
                <td colspan="11" class="border border-amber-200 px-3 py-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-800">
                                <i class="fa-solid fa-calendar-days"></i>
                                Monthly Maintenance Plan
                            </span>
                            <span class="text-[10px] font-semibold text-slate-500">IT Monitoring</span>
                        </div>
                        <button type="button"
                                onclick="monthlyMaintenanceAdmin.openLinkedArticle('monthly_it')"
                                class="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-700 hover:text-amber-900">
                            Open Monthly IT Monitoring
                            <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        articles.forEach(article=>{
            const rows=Array.isArray(article?.rows)?article.rows:[];
            if(!rows.length)return;
            const precedingHtml=html;
            html='';
            const groups=[];
            rows.forEach(row=>{
                const primary=String(row?.component||'').trim();
                let group=groups[groups.length-1];
                if(!group||group.primary!==primary){
                    group={primary,items:[]};
                    groups.push(group);
                }
                group.items.push(row);
            });
            let articleRendered=false;
            groups.forEach(group=>{
                const groupSpan=group.items.length;
                let specificRemaining=0;
                group.items.forEach((row,index)=>{
                    html+='<tr>';
                    if(!articleRendered){
                        html+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center align-middle text-slate-800">${this.escapeHtml(article?.article||'IT / EQUIPMENT')}</td>`;
                        articleRendered=true;
                    }
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top font-bold">${this.escapeHtml(group.primary||'')}</td>`;
                    }
                    if(!specificRemaining){
                        const specific=String(row?.specific||'').trim();
                        let span=1;
                        while(index+span<group.items.length&&String(group.items[index+span]?.specific||'').trim()===specific)span+=1;
                        html+=`<td rowspan="${span}" class="border border-slate-300 p-2 align-top" data-gpmp-it-specific>${this.escapeHtml(specific||'—')}</td>`;
                        specificRemaining=span;
                    }
                    specificRemaining-=1;
                    html+=`<td class="border border-slate-300 p-2 align-top" data-gpmp-it-task>${this.escapeHtml(row?.task||'—')}</td>`;
                    ['d','w','m','q','s','a'].forEach(freq=>{html+=(yearly ? yearly.itCell(this, 'monthly', row, freq) : this._renderMonthlyDbPercentageCell(row,freq));});
                    html+=`<td data-gpmp-monthly-readonly="true" contenteditable="false" class="border p-2 text-[9px] leading-4 text-slate-600 select-none">${yearly ? '' : this.escapeHtml(this._monthlyDbMonitoringNote(row))}</td>`;
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top"><input type="text" data-gpmp-key="monthly_it:budget:${this.escapeHtml(String(article?.key||article?.article||'IT'))}:${this.escapeHtml(group.primary)}" value="-" inputmode="decimal" autocomplete="off" title="Enter ${this.escapeHtml(article?.article||'IT')} Monthly plan budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
                    }
                    html+='</tr>';
                });
            });
            html=precedingHtml+this.renderItHierarchyTable(html,'monthly_it');
        });
        return html;
    },
    generateMonthlyItLinkedStatusCell(value,rowKey,freq){
        const status=this.normalizeStatus(value);
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="monthly_it" data-row-key="${this.escapeHtml(rowKey||'')}" data-frequency="${this.escapeHtml(freq||'')}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    _scheduleAnnualItDatabaseMonitorRefresh(force=false){
        if(this.isGpmpUserSyncLocked())return;
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const cache=this.annualItDatabaseMonitor||{};

        const cacheReady=
            Number(cache.year)===year &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000;

        if(!force&&cacheReady)return;
        if(this.__annualGpmpRefreshPromise)return;

        this.__annualGpmpRefreshPromise=this.refreshAnnualItDatabaseMonitor(force)
            .then(ok=>{
                if(!ok)return;
                if(this.isGpmpUserSyncLocked())return;

                const mount=document.querySelector('.gpmp-maintenance-shell');
                const parent=mount?.parentElement;
                if(!parent)return;

                parent.innerHTML=this.renderForm({
                    skipInitialize:true,
                    skipDailyDatabaseRefresh:true,
                    skipWeeklyDatabaseRefresh:true,
                    skipMonthlyDatabaseRefresh:true,
                    skipAnnualDatabaseRefresh:true
                });
            })
            .catch(error=>{
                console.error('[GPMP Annual IT] Scheduled database refresh failed:',error);
            })
            .finally(()=>{
                this.__annualGpmpRefreshPromise=null;
            });
    },
    async refreshAnnualItDatabaseMonitor(force=false){
        const year=Number(this.getSelectedYear())||new Date().getFullYear();
        const cache=this.annualItDatabaseMonitor||{};

        if(
            !force &&
            Number(cache.year)===year &&
            !cache.loading &&
            !cache.error &&
            Date.now()-Number(cache.loadedAt||0)<10000
        ){
            return true;
        }

        this.annualItDatabaseMonitor={
            year,
            records:[],
            loading:true,
            loadedAt:0,
            error:''
        };

        try{
            if(typeof api==='undefined'||typeof api.get!=='function'){
                throw new Error('Maintenance database API is unavailable.');
            }

            const result=await api.get(
                'getMaintenanceForms',
                `&formType=${encodeURIComponent('it_annual_monitoring')}`+
                `&role=${encodeURIComponent('shared')}`+
                `&periodPrefix=${encodeURIComponent(String(year)+'-')}`+
                `&fresh=1&_=${Date.now()}`
            );

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Unable to load Annual IT records from Maintenance_Forms.'
                );
            }

            const records=(Array.isArray(result.records)?result.records:[])
                .filter(record=>{
                    const formType=String(record?.formType||record?.form_type||'').trim();
                    const role=String(record?.role||'shared').trim().toLowerCase();
                    const period=String(record?.period||'').trim();

                    return(
                        formType==='it_annual_monitoring' &&
                        role==='shared' &&
                        period.startsWith(String(year)+'-')
                    );
                })
                .sort((a,b)=>{
                    const ap=String(a?.period||'');
                    const bp=String(b?.period||'');
                    if(ap!==bp)return ap.localeCompare(bp);
                    const at=String(a?.lastUpdated||a?.last_updated||a?.updatedAt||'');
                    const bt=String(b?.lastUpdated||b?.last_updated||b?.updatedAt||'');
                    return at.localeCompare(bt);
                });

            this.annualItDatabaseMonitor={
                year,
                records,
                loading:false,
                loadedAt:Date.now(),
                error:''
            };

            console.info('[GPMP Annual IT] Maintenance_Forms synchronized',{
                year,
                periodPrefix:String(year)+'-',
                formType:'it_annual_monitoring',
                role:'shared',
                recordCount:records.length,
                periods:records.map(record=>String(record?.period||'')).filter(Boolean),
                source:'Maintenance_Forms'
            });

            return true;
        }catch(error){
            console.error('[GPMP Annual IT] Database load failed:',error);

            this.annualItDatabaseMonitor={
                year,
                records:[],
                loading:false,
                loadedAt:0,
                error:error?.message||String(error)
            };

            return false;
        }
    },
    _annualDbStatus(value){
        const raw=String(value??'').trim().toLowerCase();
        if(['checked','check','yes','done','complete','completed','1','true','✓','✔'].includes(raw))return'checked';
        if(['x','no','failed','not completed','not complete','not accomplished','0','false','✕','✖'].includes(raw))return'x';
        return'';
    },
    _annualDbMonthIndex(){
        const selected=String(this.getSelectedDate?.()||'');
        if(/^\d{4}-\d{2}-\d{2}$/.test(selected)){
            const month=Number(selected.slice(5,7))-1;
            if(Number.isInteger(month)&&month>=0&&month<=11)return month;
        }
        return new Date().getMonth();
    },
    _annualDbToday() {
        return window.maintenanceCloud.getITPlanToday();
    },
    _annualDbFrequencyItems(freq) {
        const month = String(this.getSelectedYear()) + '-' + String(this._annualDbMonthIndex() + 1).padStart(2, '0');
        return window.maintenanceCloud.getITPlanFrequencyItems(String(freq || '').toLowerCase(), month);
    },
    _annualDbLatestOccurrence(rowKey, freq, periodKey) {
        const month = String(this.getSelectedYear()) + '-' + String(this._annualDbMonthIndex() + 1).padStart(2, '0');
        const status = window.maintenanceCloud.getITPlanOccurrence(this.annualItDatabaseMonitor?.records,
            month, String(rowKey || '').trim(), String(freq || '').toLowerCase(), periodKey);
        return { found: status !== undefined, status: this._annualDbStatus(status) };
    },
    _annualDbFrequencySummary(row,freq){
        const cache=this.annualItDatabaseMonitor||{};

        if(cache.loading){
            return{loading:true,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        if(cache.error){
            return{error:cache.error,required:0,completed:0,exceptions:0,pending:0,noRecord:0,upcoming:0,percent:0};
        }

        const rowKey=String(row?.rowKey||row?.id||'').trim();

        let required=0;
        let completed=0;
        let exceptions=0;
        let pending=0;
        let noRecord=0;
        let upcoming=0;

        this._annualDbFrequencyItems(freq).forEach(item=>{
            if(item.locked)return;

            if(!item.due){
                upcoming++;
                return;
            }

            required++;

            const saved=this._annualDbLatestOccurrence(
                rowKey,
                freq,
                item.key
            );

            if(!saved.found){
                noRecord++;
                pending++;
            }else if(saved.status==='checked'){
                completed++;
            }else if(saved.status==='x'){
                exceptions++;
            }else{
                pending++;
            }
        });

        return{
            loading:false,
            required,
            completed,
            exceptions,
            pending,
            noRecord,
            upcoming,
            percent:required?Math.round((completed/required)*100):0
        };
    },
    _annualDbMonitoringNote(row){
        const summaries=['d','w','m','q','s','a'].map(freq=>
            this._annualDbFrequencySummary(row,freq)
        );

        if(summaries.some(item=>item.loading))return'Loading Annual IT database…';

        const error=summaries.find(item=>item.error);
        if(error)return'Annual IT database unavailable';

        const required=summaries.reduce((sum,item)=>sum+Number(item.required||0),0);
        const completed=summaries.reduce((sum,item)=>sum+Number(item.completed||0),0);
        const exceptions=summaries.reduce((sum,item)=>sum+Number(item.exceptions||0),0);
        const pending=summaries.reduce((sum,item)=>sum+Number(item.pending||0),0);
        const noRecord=summaries.reduce((sum,item)=>sum+Number(item.noRecord||0),0);

        if(!required)return'No due occurrence';

        const overall=Math.round((completed/required)*100);
        const notes=[];
        if(exceptions)notes.push(`${exceptions} exception(s)`);
        if(pending)notes.push(`${pending} pending`);
        if(noRecord)notes.push(`${noRecord} no record`);

        return`${overall}% overall${notes.length?' · '+notes.join(' · '):' · Completed'}`;
    },
    _ensureAnnualDbFrequencyDialog(){
        let dialog=document.getElementById('gpmp-annual-db-frequency-dialog');
        if(dialog)return dialog;

        dialog=document.createElement('dialog');
        dialog.id='gpmp-annual-db-frequency-dialog';
        dialog.className='gpmp-daily-db-calendar-dialog';

        dialog.innerHTML=`
            <div class="gpmp-daily-calendar-panel">
                <div class="gpmp-daily-calendar-header">
                    <div>
                        <p class="gpmp-daily-calendar-eyebrow">ANNUAL IT MAINTENANCE DETAIL</p>
                        <h3 id="gpmp-annual-frequency-title">Maintenance Periods</h3>
                        <p id="gpmp-annual-frequency-subtitle"></p>
                    </div>
                    <button
                        type="button"
                        class="gpmp-daily-calendar-close"
                        onclick="monthlyMaintenanceAdmin.closeAnnualDbFrequencyDialog()"
                        aria-label="Close"
                    >×</button>
                </div>

                <div id="gpmp-annual-frequency-summary" class="gpmp-daily-calendar-summary"></div>
                <div id="gpmp-annual-frequency-grid" class="gpmp-daily-frequency-grid"></div>

                <div class="gpmp-daily-calendar-legend">
                    <span><b>✓</b> Completed</span>
                    <span><b>X</b> Not accomplished</span>
                    <span><b>—</b> Pending / Upcoming</span>
                    <span><b>No Record</b> No saved database occurrence</span>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('cancel',event=>{
            event.preventDefault();
            this.closeAnnualDbFrequencyDialog();
        });

        return dialog;
    },
    _annualDbFrequencyName(freq){
        return{
            d:'Daily',
            w:'Weekly',
            m:'Monthly',
            q:'Quarterly',
            s:'Semi-Annual',
            a:'Annual'
        }[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();
    },
    openAnnualDbFrequencyDialog(rowKey,freq){
        const code=String(freq||'').toLowerCase();
        const key=String(rowKey||'').trim();

        const source=this.getAnnualItArticle?.();
        const articles=Array.isArray(source?.articles)?source.articles:[];

        let row=null;
        for(const article of articles){
            const rows=Array.isArray(article?.rows)?article.rows:[];
            const found=rows.find(item=>
                String(item?.rowKey||item?.id||'').trim()===key
            );
            if(found){row=found;break;}
        }

        if(!row)return;

        const dialog=this._ensureAnnualDbFrequencyDialog();
        const summary=this._annualDbFrequencySummary(row,code);
        const items=this._annualDbFrequencyItems(code);

        const title=dialog.querySelector('#gpmp-annual-frequency-title');
        const subtitle=dialog.querySelector('#gpmp-annual-frequency-subtitle');
        const summaryHost=dialog.querySelector('#gpmp-annual-frequency-summary');
        const grid=dialog.querySelector('#gpmp-annual-frequency-grid');

        if(title){
            title.textContent=`${this._annualDbFrequencyName(code)} · ${String(row?.specific||row?.component||'Annual IT')}`;
        }

        if(subtitle){
            subtitle.textContent=[
                String(row?.specific||'').trim(),
                String(row?.task||'').trim()
            ].filter(Boolean).join(' — ');
        }

        if(summaryHost){
            summaryHost.innerHTML=`
                <div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div>
                <div><span>Compliance</span><strong>${summary.percent}%</strong></div>
                <div><span>Pending</span><strong>${summary.pending}</strong></div>
                <div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>
            `;
        }

        if(grid){
            grid.innerHTML=items.map(item=>{
                if(item.locked){
                    return`
                        <div class="gpmp-daily-frequency-period is-upcoming">
                            <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                            <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                            <div class="gpmp-daily-calendar-symbol">—</div>
                            <div class="gpmp-daily-calendar-status">Not applicable</div>
                        </div>
                    `;
                }

                const saved=this._annualDbLatestOccurrence(
                    String(row?.rowKey||row?.id||'').trim(),
                    code,
                    item.key
                );

                const due = item.due;

                let tone='is-upcoming';
                let symbol='—';
                let statusLabel='Upcoming';

                if(due){
                    if(!saved.found){
                        tone='is-pending';
                        statusLabel='No Record';
                    }else if(saved.status==='checked'){
                        tone='is-checked';
                        symbol='✓';
                        statusLabel='Completed';
                    }else if(saved.status==='x'){
                        tone='is-x';
                        symbol='X';
                        statusLabel='Not accomplished';
                    }else{
                        tone='is-pending';
                        statusLabel='Pending';
                    }
                }else if(saved.found&&saved.status==='checked'){
                    tone='is-checked';
                    symbol='✓';
                    statusLabel='Completed · Advance';
                }else if(saved.found&&saved.status==='x'){
                    tone='is-x';
                    symbol='X';
                    statusLabel='Not accomplished · Advance';
                }

                return`
                    <div class="gpmp-daily-frequency-period ${tone}">
                        <div class="gpmp-daily-frequency-period-code">${this.escapeHtml(item.label)}</div>
                        <div class="gpmp-daily-frequency-period-sub">${this.escapeHtml(item.subLabel||'')}</div>
                        <div class="gpmp-daily-calendar-symbol">${symbol}</div>
                        <div class="gpmp-daily-calendar-status">${statusLabel}</div>
                    </div>
                `;
            }).join('');
        }

        if(!dialog.open)dialog.showModal();
    },
    closeAnnualDbFrequencyDialog(){
        const dialog=document.getElementById('gpmp-annual-db-frequency-dialog');
        if(dialog?.open)dialog.close();
    },
    _renderAnnualDbPercentageCell(row,freq){
        const summary=this._annualDbFrequencySummary(row,freq);
        const code=String(freq||'').toLowerCase();
        const rowKey=this.escapeHtml(String(row?.rowKey||row?.id||'').trim());

        if(summary.loading){
            return`<td data-gpmp-annual-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-blue-500">Loading…</span>
            </td>`;
        }

        if(summary.error){
            return`<td data-gpmp-annual-readonly="true" contenteditable="false" class="border border-black p-1 text-center select-none">
                <span class="text-[9px] font-bold text-red-600" title="${this.escapeHtml(summary.error)}">DB Error</span>
            </td>`;
        }

        const tone=
            summary.required===0
                ?'border-slate-200 bg-slate-50 text-slate-400'
                :summary.percent===100
                    ?'border-emerald-200 bg-emerald-50 text-emerald-700'
                    :summary.percent>=80
                        ?'border-teal-200 bg-teal-50 text-teal-700'
                        :summary.percent>=50
                            ?'border-amber-200 bg-amber-50 text-amber-700'
                            :'border-red-200 bg-red-50 text-red-700';

        return`<td data-gpmp-annual-readonly="true"
                    contenteditable="false"
                    class="border border-black p-1 text-center align-middle select-none">
            <button
                type="button"
                onclick="monthlyMaintenanceAdmin.openAnnualDbFrequencyDialog('${rowKey}','${code}')"
                data-gpmp-annual-summary="true"
                class="gpmp-daily-summary-card mx-auto flex min-h-[40px] min-w-[58px] flex-col items-center justify-center rounded-md border ${tone} px-1 py-1 cursor-pointer hover:shadow-sm"
                title="${summary.completed}/${summary.required} completed · ${summary.exceptions} X · ${summary.pending} pending · Click to open ${code.toUpperCase()} periods"
            >
                <span class="text-[10px] font-black pointer-events-none">${summary.required?`${summary.completed}/${summary.required}`:'—'}</span>
                <span class="text-[9px] font-black pointer-events-none">${summary.required?`${summary.percent}%`:'No due'}</span>
            </button>
        </td>`;
    },
    getAnnualItArticle(){
        try{
            if(typeof window!=='undefined'&&window.itEquipmentAnnualShared&&typeof window.itEquipmentAnnualShared.getGpmpArticleDefinition==='function'){
                return window.itEquipmentAnnualShared.getGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Annual IT current state:',error);}
        try{
            if(typeof window!=='undefined'&&window.itEquipmentAnnualShared&&typeof window.itEquipmentAnnualShared.getDefaultGpmpArticleDefinition==='function'){
                return window.itEquipmentAnnualShared.getDefaultGpmpArticleDefinition();
            }
        }catch(error){console.warn('GPMP could not read Annual IT structure:',error);}
        return{key:'annual_it',title:'IT Equipment Maintenance Monitoring (Annual)',articles:[]};
    },
    renderAnnualItGpmpRows(yearly){
        const source=this.getAnnualItArticle();
        const articles=Array.isArray(source?.articles)?source.articles:[];
        if(!articles.length){
            return `<tr data-gpmp-print-unavailable="Annual IT Maintenance"><td colspan="11" class="border p-3 text-slate-500">Annual IT maintenance structure is unavailable.</td></tr>`;
        }
        let html=`
            <tr data-gpmp-print-plan="Annual IT Maintenance" class="bg-violet-50">
                <td colspan="11" class="border border-violet-200 px-3 py-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-md border border-violet-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-violet-800">
                                <i class="fa-solid fa-calendar-check"></i>
                                Annual Maintenance Plan
                            </span>
                            <span class="text-[10px] font-semibold text-slate-500">IT Monitoring</span>
                        </div>
                        <button type="button"
                                onclick="monthlyMaintenanceAdmin.openLinkedArticle('annual_it')"
                                class="inline-flex items-center gap-1.5 text-[10px] font-bold text-violet-700 hover:text-violet-900">
                            Open Annual IT Monitoring
                            <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        articles.forEach(article=>{
            const rows=Array.isArray(article?.rows)?article.rows:[];
            if(!rows.length)return;
            const precedingHtml=html;
            html='';
            const groups=[];
            rows.forEach(row=>{
                const primary=String(row?.component||'').trim();
                let group=groups[groups.length-1];
                if(!group||group.primary!==primary){
                    group={primary,items:[]};
                    groups.push(group);
                }
                group.items.push(row);
            });
            let articleRendered=false;
            groups.forEach(group=>{
                const groupSpan=group.items.length;
                let specificRemaining=0;
                group.items.forEach((row,index)=>{
                    html+='<tr>';
                    if(!articleRendered){
                        html+=`<td rowspan="${rows.length}" class="border p-2 font-bold text-center align-middle text-slate-800">${this.escapeHtml(article?.article||'IT / EQUIPMENT')}</td>`;
                        articleRendered=true;
                    }
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top font-bold">${this.escapeHtml(group.primary||'')}</td>`;
                    }
                    if(!specificRemaining){
                        const specific=String(row?.specific||'').trim();
                        let span=1;
                        while(index+span<group.items.length&&String(group.items[index+span]?.specific||'').trim()===specific)span+=1;
                        html+=`<td rowspan="${span}" class="border border-slate-300 p-2 align-top" data-gpmp-it-specific>${this.escapeHtml(specific||'—')}</td>`;
                        specificRemaining=span;
                    }
                    specificRemaining-=1;
                    html+=`<td class="border border-slate-300 p-2 align-top" data-gpmp-it-task>${this.escapeHtml(row?.task||'—')}</td>`;
                    ['d','w','m','q','s','a'].forEach(freq=>{html+=(yearly ? yearly.itCell(this, 'annual', row, freq) : this._renderAnnualDbPercentageCell(row,freq));});
                    html+=`<td data-gpmp-annual-readonly="true" contenteditable="false" class="border p-2 text-[9px] leading-4 text-slate-600 select-none">${yearly ? '' : this.escapeHtml(this._annualDbMonitoringNote(row))}</td>`;
                    if(index===0){
                        html+=`<td rowspan="${groupSpan}" class="border p-2 align-top"><input type="text" data-gpmp-key="annual_it:budget:${this.escapeHtml(String(article?.key||article?.article||'IT'))}:${this.escapeHtml(group.primary)}" value="-" inputmode="decimal" autocomplete="off" title="Enter ${this.escapeHtml(article?.article||'IT')} Annual plan budget amount" class="budget-input w-full bg-transparent outline-none text-right font-bold p-1 cursor-text" onfocus="if(this.value.trim()==='-')this.value='';this.select();" oninput="monthlyMaintenanceAdmin.calculateTotal();monthlyMaintenanceAdmin.scheduleAutoSave()" onblur="monthlyMaintenanceAdmin.formatBudget(this)"></td>`;
                    }
                    html+='</tr>';
                });
            });
            html=precedingHtml+this.renderItHierarchyTable(html,'annual_it');
        });
        return html;
    },
    generateAnnualItLinkedStatusCell(value,rowKey,freq){
        const status=this.normalizeStatus(value);
        return `<td class="border border-black p-0 text-center"><div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Click to cycle: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="annual_it" data-row-key="${this.escapeHtml(rowKey||'')}" data-frequency="${this.escapeHtml(freq||'')}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div></td>`;
    },
    fitScreenForm() {
        const host = document.querySelector('[data-gpmp-fit-host]');
        const sheet = document.querySelector('[data-gpmp-fit-sheet]');
        const table = sheet?.querySelector('.gpmp-screen-table');
        if (!host || !sheet || !table) return;
        sheet.style.zoom = '1';
        sheet.style.width = '100%';
        const availableWidth = Math.max(320, host.clientWidth - 2);
        const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);
        let scale = Math.min(1, availableWidth / naturalWidth);
        if (window.innerWidth >= 900) {
            scale = Math.max(scale, 0.76);
        } else {
            scale = 1;
        }
        sheet.style.zoom = String(scale);
        sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';
    },
    bindScreenFit() {
        if (window.__gpmpFitHandler) {
            window.removeEventListener('resize', window.__gpmpFitHandler);
        }
        window.__gpmpFitHandler = () => {
            window.requestAnimationFrame(() => this.fitScreenForm());
        };
        window.addEventListener('resize', window.__gpmpFitHandler);
    },
    async _ensureXlsxLibrary() {
        if (typeof XLSX !== 'undefined' && XLSX?.utils) return XLSX;
        if (window.__itsmXlsxLibraryPromise) return window.__itsmXlsxLibraryPromise;
        window.__itsmXlsxLibraryPromise = new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-itsm-xlsx-library="true"]');
            if (existing) {
                existing.addEventListener('load', () => {
                    if (typeof XLSX !== 'undefined' && XLSX?.utils) resolve(XLSX);
                    else reject(new Error('Excel library loaded but XLSX is unavailable.'));
                }, {once:true});
                existing.addEventListener('error', () => reject(new Error('Excel library could not be loaded.')), {once:true});
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
            script.async = true;
            script.dataset.itsmXlsxLibrary = 'true';
            script.onload = () => {
                if (typeof XLSX !== 'undefined' && XLSX?.utils) resolve(XLSX);
                else reject(new Error('Excel library loaded but XLSX is unavailable.'));
            };
            script.onerror = () => reject(new Error('Excel library could not be loaded.'));
            document.head.appendChild(script);
        }).finally(() => {
            if (typeof XLSX === 'undefined' || !XLSX?.utils) window.__itsmXlsxLibraryPromise = null;
        });
        return window.__itsmXlsxLibraryPromise;
    },
    _repairHistorySummaryRows(records, coverageLabel = 'All Records') {
        const rows = Array.isArray(records) ? records : [];
        const amount = rows.reduce((sum, record) => sum + (Number(record?.amount) || 0), 0);
        const byStatus = new Map();
        const byCategory = new Map();
        rows.forEach((record) => {
            const status = String(record?.status || 'Unspecified').trim() || 'Unspecified';
            const category = String(record?.assetCategory || 'Unclassified').trim() || 'Unclassified';
            byStatus.set(status, (byStatus.get(status) || 0) + 1);
            byCategory.set(category, (byCategory.get(category) || 0) + 1);
        });
        const reportDate = new Date().toLocaleString('en-PH', {
            year:'numeric', month:'long', day:'numeric',
            hour:'numeric', minute:'2-digit', hour12:true
        });
        const data = [
            ['REPUBLIC OF THE PHILIPPINES'],
            ['TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY'],
            ['ALBAY PROVINCIAL OFFICE'],
            ['REPAIR HISTORY SUMMARY'],
            [`Coverage: ${coverageLabel}`],
            [],
            ['Generated', reportDate],
            ['Generated By', String(window.currentUser?.name || 'Admin')],
            [],
            ['SUMMARY', 'COUNT / AMOUNT'],
            ['Total Repair Records', rows.length],
            ['Total Repair Cost', amount],
            [],
            ['STATUS BREAKDOWN', 'COUNT']
        ];
        [...byStatus.entries()]
            .sort((a,b)=>a[0].localeCompare(b[0]))
            .forEach(([label,count])=>data.push([label,count]));
        data.push([], ['ASSET CATEGORY BREAKDOWN','COUNT']);
        [...byCategory.entries()]
            .sort((a,b)=>a[0].localeCompare(b[0]))
            .forEach(([label,count])=>data.push([label,count]));
        return data;
    },
    _repairHistoryDetailRows(records) {
        return (Array.isArray(records) ? records : []).map((record) => ({
            'No.': record.no,
            'Ticket No.': record.ticketNo || '',
            'Date Requested': record.dateRequested || '',
            'Date Completed / Closed': record.dateCompleted || '',
            'Property / Asset No.': record.propertyNo || '',
            'Property / Equipment': record.propertyEquipment || '',
            'Asset Category': record.assetCategory || '',
            'Accountable Person': record.accountablePerson || '',
            'Nature / Problem': record.natureProblem || '',
            'Requested By': record.requestedBy || '',
            'Status': record.status || '',
            'Amount': Number(record.amount) || 0,
            'Action Taken / Remarks': record.actionTaken || '',
            'Cancellation Note': record.cancellationNote || '',
            'PCT Status': record.slaStatus || ''
        }));
    },
    _setRepairHistoryWorkbookLayout(summarySheet, detailSheet, rowCount) {
        summarySheet['!cols'] = [
            {wch:34},
            {wch:24}
        ];
        detailSheet['!cols'] = [
            {wch:6},
            {wch:18},
            {wch:16},
            {wch:20},
            {wch:24},
            {wch:46},
            {wch:20},
            {wch:30},
            {wch:48},
            {wch:28},
            {wch:20},
            {wch:16},
            {wch:44},
            {wch:42},
            {wch:18}
        ];
        detailSheet['!autofilter'] = {
            ref:`A1:O${Math.max(1, Number(rowCount) + 1)}`
        };
    },
    async generateRepairHistoryExcel(button = null) {
        const originalHtml = button?.innerHTML || '';
        if (button) {
            button.disabled = true;
            button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating...';
        }
        try {
            if (typeof views === 'undefined' || typeof views.getRepairHistoryForExport !== 'function') {
                throw new Error('Repair History export service is unavailable. Update viewsAdmin.js first.');
            }
            const records = await views.getRepairHistoryForExport();
            if (!records.length) {
                alert('No Repair History records are currently available to export.');
                return;
            }
            const XLSXLib = await this._ensureXlsxLibrary();
            const workbook = XLSXLib.utils.book_new();
            const summarySheet = XLSXLib.utils.aoa_to_sheet(this._repairHistorySummaryRows(records, 'All Repair History Records'));
            const details = this._repairHistoryDetailRows(records);
            const detailSheet = XLSXLib.utils.json_to_sheet(details, {
                header:[
                    'No.',
                    'Ticket No.',
                    'Date Requested',
                    'Date Completed / Closed',
                    'Property / Asset No.',
                    'Property / Equipment',
                    'Asset Category',
                    'Accountable Person',
                    'Nature / Problem',
                    'Requested By',
                    'Status',
                    'Amount',
                    'Action Taken / Remarks',
                    'Cancellation Note',
                    'PCT Status'
                ]
            });
            this._setRepairHistoryWorkbookLayout(summarySheet, detailSheet, details.length);
            XLSXLib.utils.book_append_sheet(workbook, summarySheet, 'Summary');
            XLSXLib.utils.book_append_sheet(workbook, detailSheet, 'Repair History');
            workbook.Props = {
                Title:'TESDA Albay Repair History',
                Subject:'Repair History generated from TESDA Albay ITSM',
                Author:String(window.currentUser?.name || 'TESDA Albay'),
                Company:'Technical Education and Skills Development Authority - Albay Provincial Office',
                CreatedDate:new Date()
            };
            const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
            const exportFileName=`TESDA_Albay_Repair_History_${stamp}.xlsx`;
            XLSXLib.writeFile(workbook, exportFileName, {
                compression:true
            });
            void this._logClientAuditEvent('report.exported',{
                module:'Repair History',
                recordId:'REPAIR-HISTORY-EXPORT',
                fieldPath:'repair_history.export.xlsx',
                newValue:'Exported',
                details:`Exported ${records.length} Repair History record${records.length===1?'':'s'} to Excel.`,
                metadata:{
                    report_type:'Repair History',
                    format:'XLSX',
                    record_count:Number(records.length||0),
                    file_name:exportFileName,
                    generated_from:'GPMP Admin'
                }
            });
        } catch (error) {
            console.error('Repair History Excel generation failed:', error);
            alert(`Unable to generate the Repair History Excel file.\n${error?.message || error}`);
        } finally {
            if (button) {
                button.disabled = false;
                button.innerHTML = originalHtml || '<i class="fa-solid fa-file-excel"></i> Repair History Excel';
            }
        }
    },
    printForm() {
        const printArea = document.querySelector('.gpmp-maintenance-shell .printable-area');
        if (!printArea) {
            alert('General Preventive Maintenance Plan is not available for printing.');
            return;
        }
        const printWindow = window.open('', '_blank', 'width=1500,height=900');
        if (!printWindow) {
            alert('Please allow pop-ups so the A4 portrait print preview can open.');
            return;
        }

        const printYear = Number(this.getSelectedYear?.()) || new Date().getFullYear();
        void this._logClientAuditEvent('report.printed',{
            module:'GPMP Monitoring',
            recordId:`gpmp_master_record:shared:${printYear}`,
            fieldPath:'gpmp.print.a4',
            newValue:'Printed',
            details:`Opened the A4 portrait print preview for the General Preventive Maintenance Plan, CY ${printYear}.`,
            metadata:{
                report_type:'General Preventive Maintenance Plan',
                format:'A4 Portrait',
                year:printYear
            }
        });

        this.calculateTotal();
        window.gpmpPrint.write(printWindow, printArea, this);
    },
    getLocalISODate(date = new Date()) {
        const localDate = new Date(
            date.getTime() - (date.getTimezoneOffset() * 60000)
        );
        return localDate.toISOString().slice(0, 10);
    },
    getSelectedDate() {
        if (this.currentDate) return this.currentDate;
        try {
            let saved = String(
                localStorage.getItem(this.selectedDateKey) || ''
            ).trim();

            /*
             * One-time selected-year migration only.
             * Admin and User now keep independent year selections so changing
             * one dashboard can no longer move the other dashboard's GPMP year.
             */
            if (!/^\d{4}-\d{2}-\d{2}$/.test(saved)) {
                const legacy = String(
                    localStorage.getItem(this.legacySelectedDateKey) || ''
                ).trim();
                if (/^\d{4}-\d{2}-\d{2}$/.test(legacy)) {
                    saved = legacy;
                    localStorage.setItem(this.selectedDateKey, legacy);
                }
            }

            if (/^\d{4}-\d{2}-\d{2}$/.test(saved)) {
                this.currentDate = saved;
                return this.currentDate;
            }
        } catch (error) {
            console.warn('GPMP selected date could not be read:', error);
        }
        this.currentDate = this.getLocalISODate();
        return this.currentDate;
    },
    getSelectedYear() {
        return String(
            new Date(this.getSelectedDate() + 'T00:00:00').getFullYear()
        );
    },
    getRecordPeriod(value = this.getSelectedDate()) {
        const match = String(value || '').trim().match(/^(\d{4})/);
        return match ? match[1] : this.getSelectedYear();
    },
    getAvailableYears() {
        const currentYear = new Date().getFullYear();
        const years = new Set();
        for (let year = currentYear + 1; year >= currentYear - 10; year--) {
            years.add(String(year));
        }
        try {
            Object.entries(this.getRecordCache()).forEach(([period, record]) => {
                const periodYear = String(period || '').slice(0, 4);
                const stateYear = String(record?.data?.year || '').trim();
                if (/^\d{4}$/.test(periodYear)) years.add(periodYear);
                if (/^\d{4}$/.test(stateYear)) years.add(stateYear);
            });
        } catch (error) {
            console.warn('GPMP history years could not be read:', error);
        }
        years.add(this.getSelectedYear());
        return Array.from(years)
            .filter((year) => /^\d{4}$/.test(year))
            .sort((a, b) => Number(b) - Number(a));
    },
    renderYearOptions() {
        const selectedYear = this.getSelectedYear();
        return this.getAvailableYears()
            .map((year) => `<option value="${year}" ${year === selectedYear ? 'selected' : ''}>${year}</option>`)
            .join('');
    },
    getRecordDateForYear(year) {
        const targetYear = String(year || '').trim();
        if (!/^\d{4}$/.test(targetYear)) return '';
        const monthDay = /^\d{4}-(\d{2}-\d{2})$/.exec(this.getSelectedDate())?.[1] || '01-01';
        return `${targetYear}-${monthDay}`;
    },
    async changeYear(year) {
        const targetYear = String(year || '').trim();
        if (!/^\d{4}$/.test(targetYear)) return;
        const currentYear = this.getSelectedYear();
        if (targetYear === currentYear) return;
        const selector = document.getElementById('gpmp-year-selector');
        if (selector) selector.disabled = true;
        try {
            const targetDate = this.getRecordDateForYear(targetYear);
            await this.loadDate(targetDate);
        } finally {
            const refreshedSelector = document.getElementById('gpmp-year-selector');
            if (refreshedSelector) {
                refreshedSelector.disabled = false;
                refreshedSelector.value = this.getSelectedYear();
            }
        }
    },
    saveSelectedDate(date) {
        const value = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
        this.currentDate = value;
        try {
            localStorage.setItem(this.selectedDateKey, value);
        } catch (error) {
            console.warn('GPMP selected date could not be saved:', error);
        }
    },
    getRecordCache() {
        return this.confirmedRecords;
    },
    getCachedRecord(date) {
        return this.confirmedRecords[this.getRecordPeriod(date)] || null;
    },
    setCachedRecord(date, state, lastUpdated = '', savedBy = '') {
        const period = this.getRecordPeriod(date);
        const previous = this.confirmedRecords[period];
        if (previous && Date.parse(previous.lastUpdated) > Date.parse(lastUpdated)) return previous;
        const record = { data: { ...state, year: period }, lastUpdated, savedBy };
        this.confirmedRecords[period] = record;
        return record;
    },
    normalizeLoadedState(state) {
        if (!state || typeof state !== 'object' || Array.isArray(state)) {
            return null;
        }
        const next = {
            ...state,
            year: this.getSelectedYear(),
            statusValues: Array.isArray(state.statusValues)
                ? state.statusValues.map((value) => this.normalizeStatus(value))
                : (state.checkboxes || []).map((value) => value ? 'checked' : ''),
            notes: Array.isArray(state.notes) ? [...state.notes] : [],
            budgets: Array.isArray(state.budgets) ? [...state.budgets] : [],
            // Field keys survive additions, removals and reordering of plan tasks.
            notesByKey: state.notesByKey && typeof state.notesByKey === 'object' && !Array.isArray(state.notesByKey)
                ? { ...state.notesByKey } : {},
            budgetsByKey: state.budgetsByKey && typeof state.budgetsByKey === 'object' && !Array.isArray(state.budgetsByKey)
                ? { ...state.budgetsByKey } : {},
            totalBudget: state.totalBudget || '-'
        };
        next.checkboxes = next.statusValues.map((status) => status === 'checked');
        return next;
    },
    loadState() {
        const period = this.getRecordPeriod();
        const confirmed = this.getCachedRecord(period);
        const pending = this.pendingPatches.get(period);
        if (!confirmed && !pending?.length) return null;
        const state = this.clonePatchState(confirmed?.data || { year: period });
        for (const { field, index, value } of pending || []) {
            if (Number.isInteger(index)) {
                if (!Array.isArray(state[field])) state[field] = [];
                state[field][index] = value;
            } else {
                state[field] = value;
            }
        }
        return this.normalizeLoadedState(state);
    },
    patchTarget({field,index}) {
        return `${field}:${index??''}`;
    },
    capturePendingPatches(period, state, fields = null) {
        const patches = fields
            ? fields.filter(field => state[field] !== (this.patchBaselineState?.[field] || ''))
                .map(field => ({ field, value: state[field] }))
            : this.buildStatePatches(state);
        const changed = new Set(patches.map(patch => this.patchTarget(patch)));
        for (const patch of this.pendingPatches.get(period) || []) {
            if (changed.has(this.patchTarget(patch))) continue;
            const {field,index} = patch;
            if (fields && !fields.includes(field)) {
                patches.push(patch);
                continue;
            }
            const value = Number.isInteger(index) ? state[field]?.[index] : state[field];
            if (value !== undefined) patches.push({ ...patch, value });
        }
        this.rememberPendingPatches(period, patches);
        return patches;
    },
    rememberPendingPatches(period, patches) {
        if (patches.length) this.pendingPatches.set(period, patches);
        else this.pendingPatches.delete(period);
    },
    clonePatchState(value){
        try{return JSON.parse(JSON.stringify(value??{}));}catch(error){return{};}
    },
    setPatchBaseline(state){
        const normalized=this.normalizeLoadedState(state);
        this.patchBaselineState=normalized?this.clonePatchState(normalized):null;
        this.patchReady=!!normalized;
    },
    buildStatePatches(currentState=this.collectState()){
        const current=this.normalizeLoadedState(currentState)||{};
        const base=this.patchBaselineState||{};
        const patches=[];
        // Keep positional fields synchronized for older GPMP consumers when
        // their structure still matches. When task counts change, the guard
        // below skips positional notes/budgets and the stable maps take over.
        const arrayFields=['statusValues','notes','budgets','editableTexts'];
        const defaults={statusValues:'',notes:'',budgets:'-',editableTexts:''};
        arrayFields.forEach(field=>{
            const currentList=Array.isArray(current[field])?current[field]:[];
            const baseList=Array.isArray(base[field])?base[field]:[];
            if(baseList.length&&currentList.length!==baseList.length){
                if(field==='editableTexts'){
                    /*
                     * Editable table-cell count can legitimately change when
                     * linked maintenance sections are added or revised.
                     * Rebase only this presentation field to the current DOM
                     * instead of treating it as a save failure. Status/notes/
                     * budget arrays remain protected by strict structure checks.
                     */
                    if(this.patchBaselineState){
                        this.patchBaselineState.editableTexts=[...currentList];
                    }
                    return;
                }
                console.warn(`GPMP ${field} patch skipped because the loaded record structure does not match the current form.`);
                return;
            }
            const max=Math.max(currentList.length,baseList.length);
            for(let index=0;index<max;index+=1){
                let currentValue=index<currentList.length?currentList[index]:defaults[field];
                let baseValue=index<baseList.length?baseList[index]:defaults[field];
                if(field==='statusValues'){
                    currentValue=this.normalizeStatus(currentValue);
                    baseValue=this.normalizeStatus(baseValue);
                }
                if(String(currentValue??'')!==String(baseValue??'')){
                    patches.push({field,index,value:currentValue});
                }
            }
        });
        ['notesByKey','budgetsByKey'].forEach(field=>{
            const currentMap=current[field]&&typeof current[field]==='object'&&!Array.isArray(current[field])?current[field]:{};
            const baseMap=base[field]&&typeof base[field]==='object'&&!Array.isArray(base[field])?base[field]:{};
            if(JSON.stringify(currentMap)!==JSON.stringify(baseMap)){
                patches.push({field,value:currentMap});
            }
        });
        ['totalBudget','year','preparedBy','approvedBy'].forEach(field=>{
            const fallback=field==='totalBudget'?'-':'';
            const currentValue=String(current[field]??fallback);
            const baseValue=String(base[field]??fallback);
            if(currentValue!==baseValue)patches.push({field,value:currentValue});
        });
        return patches;
    },
    acceptPatchResult(result, period, submittedPatches = []){
        if(!result?.success||!result?.data||typeof result.data!=='object')return;
        const authoritative=this.normalizeLoadedState(result.data);
        if(!authoritative)return;

        const lastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||'';
        const savedBy=String(result.savedBy||result.saved_by||this.getCurrentSaverName()||'').trim();
        const confirmed=this.setCachedRecord(period,authoritative,lastUpdated,savedBy);

        const submitted = new Map(submittedPatches.map(patch => [this.patchTarget(patch), JSON.stringify(patch.value)]));
        const remaining=(this.pendingPatches.get(period)||[]).filter(patch=>{
            const {field,index,value}=patch;
            const saved=Number.isInteger(index)?confirmed.data[field]?.[index]:confirmed.data[field];
            const pendingValue=JSON.stringify(value);
            return pendingValue!==submitted.get(this.patchTarget(patch))&&pendingValue!==JSON.stringify(saved);
        });
        this.rememberPendingPatches(period,remaining);
        if(period!==this.getRecordPeriod())return;

        this.currentRecordFound=true;
        this.currentLastUpdated=confirmed.lastUpdated;
        this.currentSavedBy=confirmed.savedBy;
        this.recordLoadState='ready';
        this.setPatchBaseline(confirmed.data);
        this.applyState();
        const status=document.getElementById('gpmp-record-status');
        if(status){
            status.textContent=this.getRecordStatusText();
            status.classList.remove('text-slate-500','text-red-600');
            status.classList.add('text-slate-700');
        }
    },
    formatRecordStatusDate(value) {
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
    },
    getCurrentSaverName() {
        const user = typeof window !== 'undefined' ? window.currentUser : null;
        return String(
            user?.name ||
            user?.fullName ||
            user?.full_name ||
            user?.displayName ||
            user?.username ||
            ''
        ).trim();
    },
    getSavedByFromRecord(result, state = null, cached = null) {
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
    },
    formatRecordStatusLine(lastUpdated, savedBy = '') {
        if (!lastUpdated) return 'Not saved yet';
        const who = String(savedBy || '').trim();
        return `Last updated ${this.formatRecordStatusDate(lastUpdated)}${who ? ` by ${who}` : ''}`;
    },
    getRecordStatusText() {
        if (this.recordLoadState === 'loading') {
            return this.currentRecordFound
                ? 'Showing the last loaded spreadsheet record. Refreshing from Sheets…'
                : 'Loading GPMP from the spreadsheet…';
        }
        const hasPendingEdits = this.pendingPatches.has(this.getRecordPeriod());
        if (this.recordLoadState === 'unavailable') {
            const message = this.currentRecordFound
                ? 'Spreadsheet unavailable. Showing the last loaded record.'
                : 'Could not load a GPMP record from the spreadsheet.';
            return hasPendingEdits ? message + ' Unsaved edits are visible in this tab.' : message;
        }
        if (hasPendingEdits) return 'GPMP changes are awaiting spreadsheet confirmation.';
        return this.currentRecordFound
            ? this.formatRecordStatusLine(this.currentLastUpdated, this.currentSavedBy)
            : `No saved GPMP record for ${this.getRecordPeriod()}`;
    },
    withTimeout(promise, timeoutMs = 12000) {
        return Promise.race([
            promise,
            new Promise((_, reject) => {
                window.setTimeout(() => {
                    reject(new Error('GPMP database request timed out.'));
                }, timeoutMs);
            })
        ]);
    },
    async fetchDateRecord(period) {
        const role = 'shared';
        const recordPeriod = this.getRecordPeriod(period);
        const recordId = [this.formType, role, recordPeriod].join(':');
        const params = [
            `&formType=${encodeURIComponent(this.formType)}`,
            `&role=${encodeURIComponent(role)}`,
            `&period=${encodeURIComponent(recordPeriod)}`,
            `&recordId=${encodeURIComponent(recordId)}`,
            '&fresh=true',
            `&_=${Date.now()}`
        ].join('');
        let result = null;
        if (typeof api !== 'undefined' && typeof api.get === 'function') {
            result = await api.get('getMaintenanceForm', params, { timeoutMs: 12000 });
            if (result?.success && result?.found) return result;
            if (result?.success && !result?.found) {
                const listParams = [
                    `&formType=${encodeURIComponent(this.formType)}`,
                    `&role=${encodeURIComponent(role)}`,
                    '&fresh=true',
                    `&_=${Date.now()}`
                ].join('');
                const listResult = await api.get('getMaintenanceForms', listParams, { timeoutMs: 12000 });
                const legacyRecord = (Array.isArray(listResult?.records) ? listResult.records : [])
                    .filter((record) => String(record?.period || '').startsWith(recordPeriod))
                    .sort((a, b) => String(b?.lastUpdated || '').localeCompare(String(a?.lastUpdated || '')))[0];
                if (legacyRecord?.data && typeof legacyRecord.data === 'object') {
                    return {
                        success: true,
                        found: true,
                        data: legacyRecord.data,
                        lastUpdated: legacyRecord.lastUpdated || '',
                        savedBy: legacyRecord.savedBy || '',
                        legacyPeriod: legacyRecord.period || ''
                    };
                }
                return listResult?.success ? result : { success:false, error:listResult?.error||listResult?.message||'GPMP record history could not be verified.' };
            }
            return result;
        }
        const cloud = (
            typeof maintenanceCloud !== 'undefined'
                ? maintenanceCloud
                : (typeof window !== 'undefined' ? window.maintenanceCloud : null)
        );
        if (cloud && typeof cloud.load === 'function') {
            return await this.withTimeout(
                cloud.load(this.formType, {
                    role,
                    period: recordPeriod,
                    recordId,
                    force: true
                }),
                12000
            );
        }
        return result || {
            success: false,
            found: false,
            error: 'Maintenance database bridge is unavailable.'
        };
    },
    async refreshLinkedSourceRecords(period, options = {}) {
        const tasks=[];
        const timeoutMs=Math.max(2500,Number(options.timeoutMs)||8000);
        const concurrency=Math.max(1,Math.min(Number(options.concurrency)||4,4));
        const formTypes=Array.isArray(options.formTypes)?new Set(options.formTypes):null;

        const add=(formType,run)=>{
            if((!formTypes||formTypes.has(formType))&&typeof run==='function')tasks.push({formType,run});
        };
        const safeRun=async(task)=>{
            try{
                return await Promise.race([
                    Promise.resolve().then(()=>task.run()),
                    new Promise((resolve)=>window.setTimeout(
                        ()=>resolve({success:false,timeout:true,formType:task.formType}),
                        timeoutMs
                    ))
                ]);
            }catch(error){
                console.warn(`GPMP linked source refresh failed [${task.formType}]:`,error);
                return{success:false,error:error?.message||String(error),formType:task.formType};
            }
        };

        /*
         * IMPORTANT:
         * The GPMP master is assembled from these linked maintenance modules.
         * Admin must refresh ALL of them for the selected year, just like User.
         * Previously Admin refreshed only Monthly IT, Waste Disposal,
         * Building & Grounds and Biometric. That left the other modules on the
         * previously selected year until another dashboard happened to load
         * them, which caused the cross-dashboard dependency.
         */
        if(typeof window!=='undefined'){
            add('it_annual_monitoring',
                window.itEquipmentAnnualShared&&typeof window.itEquipmentAnnualShared.loadDate==='function'
                    ?()=>window.itEquipmentAnnualShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('it_monthly_checklist',
                window.itEquipmentMonthlyShared&&typeof window.itEquipmentMonthlyShared.loadDate==='function'
                    ?()=>window.itEquipmentMonthlyShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('it_daily_monitoring',
                window.itEquipmentDailyShared&&typeof window.itEquipmentDailyShared.loadDate==='function'
                    ?()=>window.itEquipmentDailyShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('weekly_monitoring',
                window.weeklyMonitoringAdmin&&typeof window.weeklyMonitoringAdmin.loadWeekData==='function'
                    ?()=>window.weeklyMonitoringAdmin.loadWeekData(period)
                    :(window.weeklyMonitoringUser&&typeof window.weeklyMonitoringUser.loadWeekData==='function'
                        ?()=>window.weeklyMonitoringUser.loadWeekData(period)
                        :null));
            add('plumbing_pm_schedule',
                window.plumbingScheduleShared&&typeof window.plumbingScheduleShared.loadDate==='function'
                    ?()=>window.plumbingScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('vehicle_pm_schedule',
                window.vehicleScheduleShared&&typeof window.vehicleScheduleShared.loadDate==='function'
                    ?()=>window.vehicleScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('generator_pm_schedule',
                window.generatorScheduleShared&&typeof window.generatorScheduleShared.loadDate==='function'
                    ?()=>window.generatorScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('lighting_pm_schedule',
                window.lightingScheduleShared&&typeof window.lightingScheduleShared.loadDate==='function'
                    ?()=>window.lightingScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('aircon_pm_schedule',
                window.airconScheduleShared&&typeof window.airconScheduleShared.loadDate==='function'
                    ?()=>window.airconScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
            add('waste_disposal_maintenance',
                window.WasteDisposalSchedule&&typeof window.WasteDisposalSchedule.load==='function'
                    ?()=>window.WasteDisposalSchedule.load(period)
                    :null);
            add('building_grounds_preventive_maintenance',
                window.BuildingGroundsSchedule&&typeof window.BuildingGroundsSchedule.load==='function'
                    ?()=>window.BuildingGroundsSchedule.load(period)
                    :null);
            add('biometric_preventive_maintenance',
                window.BiometricSchedule&&typeof window.BiometricSchedule.load==='function'
                    ?()=>window.BiometricSchedule.load(period)
                    :null);
            add('housekeeping_maintenance_schedule',
                window.housekeepingScheduleShared&&typeof window.housekeepingScheduleShared.loadDate==='function'
                    ?()=>window.housekeepingScheduleShared.loadDate(period,'admin',{force:true,rerender:false})
                    :null);
        }

        let cursor=0;
        const worker=async()=>{
            while(cursor<tasks.length){
                const task=tasks[cursor++];
                await safeRun(task);
            }
        };
        const workers=[];
        for(let i=0;i<Math.min(concurrency,tasks.length);i++)workers.push(worker());
        if(workers.length)await Promise.allSettled(workers);
        return{success:true,total:tasks.length,period};
    },
    rerenderForDate(options = {}) {
        const container = document.getElementById('maintenance-form-display');
        if (!container) return false;
        const selector = document.getElementById('form-selector');
        if(selector&&!['monthly_pm','gpmp','gpmp_master_record'].includes(selector.value))return false;
        // The IT portal reassigns this ID to the active maintenance plan.
        // Never repaint that plan with GPMP while the GPMP page is hidden.
        const itGpmpPanel = document.getElementById('page-gpmp');
        if (itGpmpPanel && (
            !itGpmpPanel.classList.contains('active') ||
            !itGpmpPanel.contains(container)
        )) return false;
        const period=this.getSelectedDate();
        const force=options.force===true;
        if(!force&&this.lastRenderedPeriod===period&&options.allowSamePeriod!==true)return false;
        this.lastRenderedPeriod=period;
        this.renderingLoadedRecord = true;
        container.innerHTML = this.renderForm({ skipInitialize: true });
        this.renderingLoadedRecord = false;
        window.requestAnimationFrame(() => {
            this.enableAdminEditing();
            if (this.recordLoadState === 'ready' && !this.patchReady) {
                this.setPatchBaseline(this.collectState());
            }
            this.applyState();
            this.bindScreenFit?.();
            this.fitScreenForm?.();
        });
        return true;
    },
    _showGpmpRecord(record) {
        this.currentRecordFound = !!record;
        this.currentLastUpdated = record?.lastUpdated || '';
        this.currentSavedBy = record?.savedBy || '';
        this.setPatchBaseline(this.recordLoadState === 'ready' ? record?.data : null);
        this.lastRenderedPeriod = '';
        this.rerenderForDate({ force:true });
    },
    async loadDate(date, options = {}) {
        const period = String(date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
        this.saveSelectedDate(period);
        const sequence = ++this.loadSequence;
        const linkedSequence=++this.linkedRefreshSequence;
        const yearlyRefresh = window.gpmpYearlySummary?.refresh(this, period);

        const previouslyConfirmed = this.getCachedRecord(period);
        this.recordLoadState = 'loading';
        this._showGpmpRecord(previouslyConfirmed);

        /* Start linked-plan refresh in parallel instead of blocking GPMP. */
        const linkedRefresh=options.skipLinked
            ? Promise.resolve({success:true,skipped:true,period})
            : this.refreshLinkedSourceRecords(period,{timeoutMs:8000,concurrency:4});

        let loadedState = null;
        let found = false;
        let lastUpdated = '';
        let savedBy = '';
        let loadError = '';
        try {
            const result = await this.fetchDateRecord(period);
            if (sequence !== this.loadSequence) return;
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
                lastUpdated = result.lastUpdated || result.updated_at || result.updatedAt || '';
                savedBy = this.getSavedByFromRecord(result,loadedState);
            } else if (!result?.success || result.found !== false) {
                loadError=result?.error||result?.message||'The spreadsheet did not return a valid GPMP record.';
            }
        } catch (error) {
            console.error('GPMP spreadsheet load failed:', error);
            loadError=error?.message||'Could not load GPMP from the spreadsheet.';
        }

        if(sequence!==this.loadSequence)return;
        this.recordLoadState=loadError?'unavailable':'ready';
        if (!loadError) {
            if (found) this.setCachedRecord(period,loadedState,lastUpdated,savedBy);
            else if (this.getCachedRecord(period) === previouslyConfirmed) delete this.confirmedRecords[this.getRecordPeriod(period)];
        }
        this._showGpmpRecord(this.getCachedRecord(period));

        /*
         * AUTO SECOND RENDER:
         * Linked modules complete in the background. When they finish, refresh
         * the GPMP automatically so the user never has to manually reload the
         * page just to see linked maintenance data.
         */
        void Promise.all([linkedRefresh, yearlyRefresh]).then(()=>{
            if(sequence!==this.loadSequence||linkedSequence!==this.linkedRefreshSequence)return;
            if(this.getSelectedDate()!==period)return;
            if(!yearlyRefresh && this.isGpmpUserSyncLocked())return;
            this.lastRenderedPeriod='';
            this.rerenderForDate({force:true});
        }).catch((error)=>console.warn('GPMP linked maintenance refresh failed:',error));
    },
    refreshCurrentYearFromDatabase(options={}) {
        const period=this.getSelectedDate();
        return this.loadDate(period,options);
    },
    initializeDateRecord() {
        this.loadDate(this.getSelectedDate());
    },
    renderAdminEditableStatus(value,source='gpmp'){
        const status=this.normalizeStatus(value);
        return `<div class="gpmp-status-cell ${status==='checked'?'is-checked':''} ${status==='x'?'is-x':''}" onclick="monthlyMaintenanceAdmin.cycleStatus(this)" title="Admin editable: blank → ✓ → X → blank"><input type="hidden" class="gpmp-status-value" value="${status}" data-linked-source="${this.escapeHtml(source)}"><span class="gpmp-status-symbol ${status==='x'?'is-x':''}" aria-hidden="true">${this.statusSymbol(status)}</span></div>`;
    },
    enableAdminEditing(){
        const area=document.querySelector('.printable-area');
        if(!area)return;
        area.querySelectorAll('th,td').forEach(cell=>{
            if(cell.closest('tfoot'))return;
            if(cell.hasAttribute('data-gpmp-yearly-percentage'))return;
            if(
                cell.matches('[data-gpmp-daily-readonly="true"],[data-gpmp-weekly-readonly="true"],[data-gpmp-monthly-readonly="true"],[data-gpmp-annual-readonly="true"]')||
                cell.closest('[data-gpmp-daily-readonly="true"],[data-gpmp-weekly-readonly="true"],[data-gpmp-monthly-readonly="true"],[data-gpmp-annual-readonly="true"]')
            )return;
            if(cell.querySelector('table,.gpmp-status-cell,input,textarea,select,button'))return;
            if(cell.classList.contains('gpmp-admin-editable'))return;
            cell.contentEditable='true';
            cell.spellcheck=false;
            cell.classList.add('gpmp-admin-editable');
            cell.setAttribute('data-gpmp-editable-text','');
        });
        area.querySelectorAll('.gpmp-admin-editable').forEach(cell=>{
            if(cell.dataset.gpmpEditBound==='1'||cell.hasAttribute('data-gpmp-signature'))return;
            cell.dataset.gpmpEditBound='1';
            cell.addEventListener('input',()=>this.scheduleAutoSave());
            cell.addEventListener('paste',event=>{
                event.preventDefault();
                const text=event.clipboardData?.getData('text/plain')||'';
                document.execCommand('insertText',false,text);
            });
        });
    },
    normalizeStatus(value) {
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
    },
    statusSymbol(value) {
        const status = this.normalizeStatus(value);
        if (status === 'checked') return '✓';
        if (status === 'x') return 'X';
        return '';
    },
    async syncLinkedStatusFromGpmp(input,status) {
        const source=String(input?.dataset?.linkedSource||'').trim();
        if(!source)return{success:true,skipped:true};
        if(source==='housekeeping_pm'){
            const module=typeof window!=='undefined'?window.housekeepingScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={
                    success:false,
                    synced:false,
                    error:'Housekeeping GPMP write-through is unavailable. Update housekeepingScheduleShared.js.'
                };
                console.error(result.error);
                return result;
            }
            const componentIndex=Number(input.dataset.componentIndex);
            const taskIndex=Number(input.dataset.taskIndex);
            const freq=String(input.dataset.frequency||'').trim().toLowerCase();
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({
                componentIndex,
                taskIndex,
                freq,
                status,
                date
            });
            if(!result?.success){
                console.error('Housekeeping GPMP write-through failed:',result);
            }
            return result;
        }
        if(source==='lighting_pm'){
            const module=typeof window!=='undefined'?window.lightingScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={
                    success:false,
                    synced:false,
                    error:'Lighting GPMP write-through is unavailable. Update lightingScheduleShared.js.'
                };
                console.error(result.error);
                return result;
            }
            const rowIndex=Number(input.dataset.rowIndex);
            const freq=String(input.dataset.frequency||'').trim().toLowerCase();
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({
                rowIndex,
                freq,
                status,
                date
            });
            if(!result?.success){
                console.error('Lighting GPMP write-through failed:',result);
            }
            return result;
        }
        if(source==='aircon_pm'){
            const module=typeof window!=='undefined'?window.airconScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={success:false,synced:false,error:'Aircon GPMP write-through is unavailable. Update airconScheduleShared.js.'};
                console.error(result.error);
                return result;
            }
            const section=String(input.dataset.section||'').trim().toLowerCase();
            const rowIndex=Number(input.dataset.rowIndex);
            const slotIndex=Number(input.dataset.slotIndex);
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({section,rowIndex,slotIndex,status,date});
            if(!result?.success)console.error('Aircon GPMP write-through failed:',result);
            return result;
        }
        if(source==='generator_pm'){
            const module=typeof window!=='undefined'?window.generatorScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={success:false,synced:false,error:'Generator GPMP write-through is unavailable. Update generatorScheduleShared.js.'};
                console.error(result.error);
                return result;
            }
            const quarterIndex=Number(input.dataset.quarterIndex);
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({quarterIndex,status,date});
            if(!result?.success)console.error('Generator GPMP write-through failed:',result);
            return result;
        }
        if(source==='vehicle_pm'){
            const module=typeof window!=='undefined'?window.vehicleScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={success:false,synced:false,error:'Vehicle GPMP write-through is unavailable. Update vehicleScheduleShared.js.'};
                console.error(result.error);
                return result;
            }
            const rowIndex=Number(input.dataset.rowIndex);
            const freq=String(input.dataset.frequency||'').trim().toLowerCase();
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({rowIndex,freq,status,date});
            if(!result?.success)console.error('Vehicle GPMP write-through failed:',result);
            return result;
        }
        if(source==='plumbing_pm'){
            const module=typeof window!=='undefined'?window.plumbingScheduleShared:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={success:false,synced:false,error:'Plumbing GPMP write-through is unavailable. Update plumbingScheduleShared.js.'};
                console.error(result.error);
                return result;
            }
            const group=String(input.dataset.group||'').trim().toLowerCase();
            const rowIndex=Number(input.dataset.rowIndex);
            const monthIndex=Number(input.dataset.monthIndex);
            const date=this.getSelectedDate();
            const result=await module.applyGpmpStatusUpdate({group,rowIndex,monthIndex,status,date});
            if(!result?.success)console.error('Plumbing GPMP write-through failed:',result);
            return result;
        }
        if(source==='building_grounds_pm'){
            const module=typeof window!=='undefined'?window.BuildingGroundsSchedule:null;
            if(!module||typeof module.applyGpmpStatusUpdate!=='function'){
                const result={success:false,synced:false,error:'Building & Grounds GPMP write-through is unavailable. Update the Building & Grounds maintenance module.'};
                console.error(result.error);
                return result;
            }
            const groupIndex=Number(input.dataset.groupIndex);
            const monthIndex=Number(input.dataset.monthIndex);
            const rowIndex=Number(input.dataset.rowIndex);
            const slotIndex=Number(input.dataset.slotIndex);
            const date=this.getSelectedDate();
            const rowId=String(input.dataset.rowId||'').trim();
            const result=await module.applyGpmpStatusUpdate({groupIndex,monthIndex,rowIndex,rowId,slotIndex,status,date});
            if(!result?.success)console.error('Building & Grounds GPMP write-through failed:',result);
            return result;
        }
        if(source==='biometric_pm'){
            const mod=window.BiometricSchedule;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Biometric source update not installed.'};
            const result=await mod.applyGpmpStatusUpdate({section:'daily',taskId:String(input.dataset.taskId||''),monthIndex:Number(input.dataset.monthIndex),dayIndex:Number(input.dataset.dayIndex),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Biometric GPMP update failed:',result);
            return result;
        }
        if(source==='waste_disposal_pm'){
            const mod=typeof window!=='undefined'?window.WasteDisposalSchedule:null;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Waste Disposal source update not installed.'};
            const result=await mod.applyGpmpStatusUpdate({taskId:String(input.dataset.taskId||''),monthIndex:Number(input.dataset.monthIndex),weekIndex:Number(input.dataset.weekIndex),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Waste Disposal GPMP update failed:',result);
            return result;
        }
        if(source==='weekly_it'){
            const mod=typeof window!=='undefined'?window.weeklyMonitoringAdmin:null;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Weekly IT source update is not installed.'};
            const result=await mod.applyGpmpStatusUpdate({itemId:String(input.dataset.itemId||''),freq:String(input.dataset.frequency||''),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Weekly IT GPMP update failed:',result);
            return result;
        }
        if(source==='daily_it'){
            const mod=typeof window!=='undefined'?window.itEquipmentDailyShared:null;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Daily IT source update is not installed.'};
            const result=await mod.applyGpmpStatusUpdate({rowKey:String(input.dataset.rowKey||''),freq:String(input.dataset.frequency||''),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Daily IT GPMP update failed:',result);
            return result;
        }
        if(source==='monthly_it'){
            const mod=typeof window!=='undefined'?window.itEquipmentMonthlyShared:null;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Monthly IT source update is not installed.'};
            const result=await mod.applyGpmpStatusUpdate({rowKey:String(input.dataset.rowKey||''),freq:String(input.dataset.frequency||''),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Monthly IT GPMP update failed:',result);
            return result;
        }
        if(source==='annual_it'){
            const mod=typeof window!=='undefined'?window.itEquipmentAnnualShared:null;
            if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')return{success:false,error:'Annual IT source update is not installed.'};
            const result=await mod.applyGpmpStatusUpdate({rowKey:String(input.dataset.rowKey||''),freq:String(input.dataset.frequency||''),status,date:this.getSelectedDate()});
            if(!result?.success)console.error('Annual IT GPMP update failed:',result);
            return result;
        }
        /*
         * Other linked maintenance plans keep their existing behavior until
         * their corresponding shared module exposes applyGpmpStatusUpdate().
         */
        return{success:true,skipped:true,source};
    },
    cycleStatus(cell) {
        if(cell?.closest?.('[data-gpmp-daily-readonly="true"],[data-gpmp-weekly-readonly="true"],[data-gpmp-monthly-readonly="true"],[data-gpmp-annual-readonly="true"]'))return;
        const input = cell?.querySelector('.gpmp-status-value');
        const symbol = cell?.querySelector('.gpmp-status-symbol');
        if (!input || !symbol) return;
        if(cell.dataset.linkedSync==='saving')return;
        const current = this.normalizeStatus(input.value);
        const next = current === ''
            ? 'checked'
            : (current === 'checked' ? 'x' : '');
        const applyVisual=value=>{
            const normalized=this.normalizeStatus(value);
            input.value=normalized;
            symbol.textContent=this.statusSymbol(normalized);
            symbol.classList.toggle('is-x',normalized==='x');
            cell.classList.toggle('is-checked',normalized==='checked');
            cell.classList.toggle('is-x',normalized==='x');
        };
        applyVisual(next);
        if(input.dataset.linkedSource){
            cell.dataset.linkedSync='saving';
            cell.setAttribute('aria-busy','true');
            void this.syncLinkedStatusFromGpmp(input,next)
                .then((result)=>{
                    if(!result?.success||result?.synced===false){
                        throw new Error(result?.error||result?.message||'The maintenance database did not confirm the update.');
                    }
                    cell.dataset.linkedSync='saved';
                })
                .catch((error)=>{
                    cell.dataset.linkedSync='error';
                    applyVisual(current);
                    console.error('GPMP linked maintenance update failed:',error);
                    if(typeof window.alert==='function'){
                        window.alert('The maintenance status was not saved and has been restored.\n'+String(error?.message||error));
                    }
                })
                .finally(()=>{
                    cell.removeAttribute('aria-busy');
                });
            // Linked status belongs to its source module, not the GPMP master snapshot.
            // Its confirmed source write is authoritative; do not save an optimistic
            // copy to GPMP while that write is pending or after it fails.
            return;
        }
        this.scheduleAutoSave();
    },
    generateStatusCell() {
        return `
            <td class="border border-black p-0 text-center">
                <div class="gpmp-status-cell"
                     onclick="monthlyMaintenanceAdmin.cycleStatus(this)"
                     title="Click to cycle: blank → ✓ → X → blank">
                    <input type="hidden"
                           class="gpmp-status-value"
                           value="">
                    <span class="gpmp-status-symbol" aria-hidden="true"></span>
                </div>
            </td>
        `;
    },
    collectState() {
        this.calculateTotal();
        const statusValues = Array.from(
            document.querySelectorAll('.printable-area .gpmp-status-value')
        ).map((input) => this.normalizeStatus(input.value));
        const notes = Array.from(
            document.querySelectorAll('.printable-area .gpmp-note')
        ).map((input) => input.value || '');
        const budgets = Array.from(
            document.querySelectorAll('.printable-area .budget-input')
        ).map((input) => input.value || '-');
        const notesByKey={...(this.patchBaselineState?.notesByKey||{})};
        document.querySelectorAll('.printable-area .gpmp-note[data-gpmp-key]').forEach(input=>{
            const key=String(input.dataset.gpmpKey||'').trim();
            if(key)notesByKey[key]=input.value||'';
        });
        const budgetsByKey={...(this.patchBaselineState?.budgetsByKey||{})};
        document.querySelectorAll('.printable-area .budget-input[data-gpmp-key]').forEach(input=>{
            const key=String(input.dataset.gpmpKey||'').trim();
            if(key)budgetsByKey[key]=input.value||'-';
        });
        const editableTexts=Array.from(
            document.querySelectorAll('.printable-area .gpmp-admin-editable')
        ).map((element)=>element.innerText||'');
        const preparedBy=String(
            document.querySelector('.printable-area [data-gpmp-signature="preparedBy"]')?.innerText||''
        ).trim();
        const approvedBy=String(
            document.querySelector('.printable-area [data-gpmp-signature="approvedBy"]')?.innerText||''
        ).trim();
        return {
            statusValues,
            // Backward compatibility for older GPMP records.
            checkboxes: statusValues.map((status) => status === 'checked'),
            notes,
            budgets,
            notesByKey,
            budgetsByKey,
            editableTexts,
            preparedBy,
            approvedBy,
            totalBudget: document.getElementById('total-annual-budget')?.value || '-',
            year: this.getSelectedYear(),
            savedAt: new Date().toISOString()
        };
    },
    applyState(state = this.loadState()) {
        if (!state) return;
        const statusInputs = document.querySelectorAll('.printable-area .gpmp-status-value');
        const statusSymbols = document.querySelectorAll('.printable-area .gpmp-status-symbol');
        const notes = document.querySelectorAll('.printable-area .gpmp-note');
        const budgets = document.querySelectorAll('.printable-area .budget-input');
        const editableTexts=document.querySelectorAll('.printable-area .gpmp-admin-editable');
        const savedStatuses = Array.isArray(state.statusValues)
            ? state.statusValues
            : (state.checkboxes || []).map((value) => value ? 'checked' : '');
        const statusCompatible=!savedStatuses.length||savedStatuses.length===statusInputs.length;
        if(!statusCompatible)console.warn('GPMP status state was not applied because the saved structure does not match the current Admin GPMP.');
        if(statusCompatible)savedStatuses.forEach((value, index) => {
            if (!statusInputs[index]) return;
            if (statusInputs[index].dataset.linkedSource) return;
            const status = this.normalizeStatus(value);
            statusInputs[index].value = status;
            const wrapper = statusInputs[index]?.closest('.gpmp-status-cell');
            const symbol = wrapper?.querySelector('.gpmp-status-symbol') || statusSymbols[index];
            if (symbol) {
                symbol.textContent = this.statusSymbol(status);
                symbol.classList.toggle('is-x', status === 'x');
                wrapper?.classList.toggle('is-checked', status === 'checked');
                wrapper?.classList.toggle('is-x', status === 'x');
            }
        });
        const keyedNotes=state.notesByKey&&typeof state.notesByKey==='object'&&!Array.isArray(state.notesByKey)?state.notesByKey:{};
        const keyedBudgets=state.budgetsByKey&&typeof state.budgetsByKey==='object'&&!Array.isArray(state.budgetsByKey)?state.budgetsByKey:{};
        if(!Object.keys(keyedNotes).length&&(!(state.notes||[]).length||(state.notes||[]).length===notes.length)){
            (state.notes||[]).forEach((value,index)=>{
                if(notes[index])notes[index].value=value||'';
            });
        }
        if(!Object.keys(keyedBudgets).length&&(!(state.budgets||[]).length||(state.budgets||[]).length===budgets.length)){
            (state.budgets||[]).forEach((value,index)=>{
                if(budgets[index])budgets[index].value=value||'-';
            });
        }
        notes.forEach(input=>{
            const key=String(input.dataset.gpmpKey||'').trim();
            if(key&&Object.prototype.hasOwnProperty.call(keyedNotes,key))input.value=String(keyedNotes[key]??'');
        });
        budgets.forEach(input=>{
            const key=String(input.dataset.gpmpKey||'').trim();
            if(key&&Object.prototype.hasOwnProperty.call(keyedBudgets,key))input.value=String(keyedBudgets[key]??'-');
        });
        if(!(state.editableTexts||[]).length||(state.editableTexts||[]).length===editableTexts.length){
            (state.editableTexts||[]).forEach((value,index)=>{
                if(editableTexts[index])editableTexts[index].innerText=value??'';
            });
        }
        const preparedByField=document.querySelector('.printable-area [data-gpmp-signature="preparedBy"]');
        const approvedByField=document.querySelector('.printable-area [data-gpmp-signature="approvedBy"]');
        if(preparedByField&&Object.prototype.hasOwnProperty.call(state,'preparedBy')){
            preparedByField.innerText=String(state.preparedBy??'');
        }
        if(approvedByField&&Object.prototype.hasOwnProperty.call(state,'approvedBy')){
            approvedByField.innerText=String(state.approvedBy??'');
        }
        this.calculateTotal();
        const totalElement = document.getElementById('total-annual-budget');
        if (totalElement && state.totalBudget) {
            totalElement.value = state.totalBudget;
        }
    },
    initialize() {
        this.initializeDateRecord();
    },
    calculateTotal() {
        const inputs = document.querySelectorAll('.budget-input');
        let total = 0;
        inputs.forEach(input => {
            let rawValue = input.value.replace(/[^0-9.-]+/g, "");
            let numericValue = parseFloat(rawValue);
            if (!isNaN(numericValue) && numericValue > 0) {
                total += numericValue;
            }
        });
        let formattedTotal = "P " + total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const totalElement = document.getElementById('total-annual-budget');
        if (totalElement) {
            totalElement.value = formattedTotal;
        }
    },
    /**
     * Nicely formats the individual budget box when the user clicks away
     */
    formatBudget(element) {
        let rawValue = element.value.replace(/[^0-9.-]+/g, "");
        let numericValue = parseFloat(rawValue);
        if (!isNaN(numericValue) && numericValue > 0) {
            element.value = "P " + numericValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        } else {
            element.value = "-";
        }
        this.calculateTotal();
        this.scheduleAutoSave();
    },
    scheduleSignatorySave(){
        return this.scheduleAutoSave(['preparedBy','approvedBy']);
    },
    async saveSignatoriesToDatabase(){
        if(!this.patchReady)return {success:false,synced:false,error:'Load the GPMP record from the spreadsheet before saving.'};
        const cloud=typeof maintenanceCloud!=='undefined'
            ?maintenanceCloud
            :(typeof window!=='undefined'?window.maintenanceCloud:null);
        if(!cloud||typeof cloud.patch!=='function'){
            console.warn('GPMP signatory database save is unavailable.');
            return{success:false,synced:false,error:'Maintenance database patch bridge is unavailable.'};
        }
        const preparedBy=String(
            document.querySelector('.printable-area [data-gpmp-signature="preparedBy"]')?.innerText||''
        ).trim();
        const approvedBy=String(
            document.querySelector('.printable-area [data-gpmp-signature="approvedBy"]')?.innerText||''
        ).trim();
        const period=this.getRecordPeriod(this.getSelectedDate());
        const patches=[
            {field:'preparedBy',value:preparedBy},
            {field:'approvedBy',value:approvedBy}
        ];
        let result=null;
        let lastError='';
        for(let attempt=0;attempt<3;attempt+=1){
            result=await cloud.patch(this.formType,patches,{
                role:'shared',
                period,
                recordId:[this.formType,'shared',period].join(':'),
                formName:this.formName
            });
            if(result?.success){
                this.acceptPatchResult(result,period,patches);
                return result;
            }
            lastError=result?.error||result?.message||'GPMP signatory save failed.';
            if(attempt<2){
                await new Promise(resolve=>window.setTimeout(resolve,1200*(attempt+1)));
            }
        }
        console.error('GPMP signatory database save failed:',lastError);
        return result||{success:false,synced:false,error:lastError};
    },
    scheduleAutoSave(fields = null){
        const cloud=typeof maintenanceCloud!=='undefined'?maintenanceCloud:(typeof window!=='undefined'?window.maintenanceCloud:null);
        if(!cloud||typeof cloud.schedulePatchAutoSave!=='function'){
            console.warn('GPMP patch autosave is unavailable.');
            return{success:false,scheduled:false};
        }
        if(!this.patchReady)return{success:false,scheduled:false,error:'Load the GPMP record from the spreadsheet before saving.'};
        const period=this.getRecordPeriod();
        const currentPatches=this.capturePendingPatches(period,this.collectState(),fields);
        if(!currentPatches.length){
            cloud.cancelPatchAutoSave?.(this.formType,{recordId:[this.formType,'shared',period].join(':')});
            return{success:true,scheduled:false,skipped:true};
        }
        return cloud.schedulePatchAutoSave(this.formType,()=>this.pendingPatches.get(period)||[],{
            role:'shared',
            period,
            recordId:[this.formType,'shared',period].join(':'),
            formName:this.formName,
            delayMs:700,
            pendingMessage:'Changes pending...',
            savingMessage:'Saving automatically...',
            savedMessage:'Saved automatically',
            errorMessage:'Autosave failed',
            onStatus:({status,message})=>{
                if(period!==this.getRecordPeriod())return;
                const display=document.getElementById('gpmp-record-status');
                if(!display)return;
                display.textContent=status==='saved'
                    ?this.getRecordStatusText()
                    :status==='error'?'GPMP changes were not confirmed by the spreadsheet.':message;
                display.classList.toggle('text-red-600',status==='error');
            },
            onSaved:(result,submitted)=>this.acceptPatchResult(result,period,submitted)
        });
    },
    async save(){
        const cloud=typeof maintenanceCloud!=='undefined'?maintenanceCloud:(typeof window!=='undefined'?window.maintenanceCloud:null);
        if(!cloud||typeof cloud.patch!=='function'){
            const unavailable={success:false,synced:false,error:'Maintenance database patch bridge is unavailable.'};
            cloud?.notifySave?.(unavailable,this.formName);
            return unavailable;
        }
        if(!this.patchReady){
            const unavailable={success:false,synced:false,error:'Load the GPMP record from the spreadsheet before saving.'};
            cloud.notifySave?.(unavailable,this.formName);
            return unavailable;
        }
        const period=this.getRecordPeriod();
        cloud.cancelPatchAutoSave?.(this.formType,{recordId:[this.formType,'shared',period].join(':')});
        const state=this.collectState();
        const patches=this.capturePendingPatches(period,state);
        if(!patches.length){
            const unchanged={success:true,synced:true,unchanged:true,data:this.clonePatchState(this.patchBaselineState||state),message:'GPMP is already synchronized.'};
            cloud.notifySave?.(unchanged,this.formName);
            return unchanged;
        }
        const result=await cloud.patch(this.formType,patches,{
            role:'shared',
            period,
            recordId:[this.formType,'shared',period].join(':'),
            formName:this.formName
        });
        if(result?.success)this.acceptPatchResult(result,period,patches);
        cloud.notifySave?.(result,this.formName);
        return result;
    }
};

/* Selected-year GPMP realtime refresh for Admin. */
if(typeof window!=='undefined'&&!window.__gpmpAdminRealtimeBound){
    window.__gpmpAdminRealtimeBound=true;
    let timer=null;
    let structureTimer=null;
    let running=false;
    let queued=false;

    const isGpmpOpen=()=>{
        const container=document.getElementById('maintenance-form-display');
        if(!container)return false;
        const itGpmpPanel=document.getElementById('page-gpmp');
        if(itGpmpPanel&&(
            !itGpmpPanel.classList.contains('active')||
            !itGpmpPanel.contains(container)
        ))return false;
        const selector=document.getElementById('form-selector');
        const selected=String(selector?.value||'').trim();
        return (
            selected==='gpmp' ||
            selected==='gpmp_master_record' ||
            !!document.querySelector('.gpmp-maintenance-shell')
        );
    };

    const eventMatchesCurrentYear=(event)=>{
        const detail=event?.detail||{};
        const record=detail?.record||detail?.data||detail||{};
        const formType=String(record?.formType||record?.form_type||'').trim();
        const recordId=String(record?.recordId||record?.record_id||'').trim();
        const period=String(record?.period||'').trim();
        const year=String(monthlyMaintenanceAdmin.getSelectedYear()||'').trim();
        const linkedFormTypes=new Set([
            'gpmp_master_record',
            'housekeeping_maintenance_schedule',
            'lighting_pm_schedule',
            'aircon_pm_schedule',
            'generator_pm_schedule',
            'vehicle_pm_schedule',
            'plumbing_pm_schedule',
            'building_grounds_preventive_maintenance',
            'biometric_preventive_maintenance',
            'waste_disposal_maintenance',
            'weekly_monitoring',
            'it_daily_monitoring',
            'it_monthly_checklist',
            'it_annual_monitoring'
        ]);
        if(formType&&!linkedFormTypes.has(formType))return false;
        if(recordId&&recordId.startsWith('gpmp_master_record:shared:')){
            return recordId===`gpmp_master_record:shared:${year}`;
        }
        if(period&&/^\d{4}/.test(period))return period.slice(0,4)===year;
        return true;
    };

    const refreshCurrent=async()=>{
        if(!isGpmpOpen())return;
        if(monthlyMaintenanceAdmin.isGpmpUserSyncLocked())return;
        if(running){queued=true;return;}
        running=true;
        try{
            await monthlyMaintenanceAdmin.refreshCurrentYearFromDatabase();
        }catch(error){
            console.error('Admin GPMP selected-year refresh failed:',error);
        }finally{
            running=false;
            if(queued){
                queued=false;
                window.setTimeout(refreshCurrent,250);
            }
        }
    };

    const scheduleRefresh=(event)=>{
        if(monthlyMaintenanceAdmin.isGpmpUserSyncLocked())return;
        if(!isGpmpOpen()||!eventMatchesCurrentYear(event))return;
        const week=monthlyMaintenanceAdmin._weeklyDbChecklistWeek();
        const detail=event?.detail||{};
        const formType=detail.formType||detail.record?.formType||'';
        if(week&&(!formType||formType==='weekly_monitoring')) {
            monthlyMaintenanceAdmin.weeklyItDatabaseMonitor.loadedAt=0;
        }
        if(timer)window.clearTimeout(timer);
        timer=window.setTimeout(()=>{
            timer=null;
            refreshCurrent();
        },350);
    };

    window.addEventListener('maintenancecloud:remote-record',scheduleRefresh);
    window.addEventListener('itsm:maintenance-refresh',scheduleRefresh);

    /* Structure revisions are independent of the User accomplishment sync
     * lock and must always repaint the applicable GPMP hierarchy. */
    window.addEventListener('itsm:maintenance-structure-changed',(event)=>{
        if(!isGpmpOpen())return;
        if(structureTimer)window.clearTimeout(structureTimer);
        const planId=String(event?.detail?.planId||'').trim();
        const formTypeByPlan={
            housekeeping_pm:'housekeeping_maintenance_schedule',
            lighting_pm:'lighting_pm_schedule',
            aircon_pm:'aircon_pm_schedule',
            generator_pm:'generator_pm_schedule',
            vehicle_pm:'vehicle_pm_schedule',
            plumbing_pm:'plumbing_pm_schedule',
            building_grounds_pm:'building_grounds_preventive_maintenance',
            biometric_pm:'biometric_preventive_maintenance',
            waste_disposal_pm:'waste_disposal_maintenance'
        };
        const formType=formTypeByPlan[planId];
        structureTimer=window.setTimeout(async()=>{
            structureTimer=null;
            const selectedDate=monthlyMaintenanceAdmin.getSelectedDate();
            if(formType){
                try{
                    await monthlyMaintenanceAdmin.refreshLinkedSourceRecords(selectedDate,{
                        formTypes:[formType],timeoutMs:8000,concurrency:1
                    });
                }catch(error){
                    console.warn('GPMP structure refresh could not fetch the revised maintenance plan:',error);
                }
            }
            if(!isGpmpOpen()||monthlyMaintenanceAdmin.getSelectedDate()!==selectedDate)return;
            monthlyMaintenanceAdmin.lastRenderedPeriod='';
            monthlyMaintenanceAdmin.rerenderForDate({force:true});
        },350);
    });
}

window.__ITSM_GPMP_ADMIN_VERSION__ = 'gpmp-admin-it-hierarchy-pass153';
