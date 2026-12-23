/**
 * TESDA-ALBAY ITSM
 * Excel-style Vehicle Maintenance Schedule.
 *
 * Database behavior:
 * - User: may check/uncheck items, edit signature fields, save, reload and print.
 * - Admin / IT Focal: strictly read-only; may only view saved records and print.
 * - Both views read the SAME shared database record for the selected month/year.
 */
window.vehicleMaintenanceScheduleForm = (() => {
    const FORM_TYPE = 'vehicle_maintenance_schedule';
    const FORM_NAME = 'Vehicle Maintenance Schedule';
    const SHARED_ROLE = 'shared';
    let forcedReadOnly = null;
    let loadingRecord = false;
    const DAILY = [
        'Battery & Brakes', 'Lights', 'Oil', 'Water & Wiper', 'Fuel & Fluids',
        'Accessories', 'Tires and Tools', 'Cleanliness', 'Horn'
    ];
    const WEEKLY = [
        'Steering Linkage', 'Pitman Arm', 'Drag Link', 'Tie Rod Ends',
        'Ball Joints', 'Front Suspension', 'Leaf/Coil Spring',
        'Fan Belt Tension', 'Engine Support', 'Battery Electrolyte'
    ];
    const MONTHLY = [
        'Engine Noise', 'Engine Oil Leakage', 'Air Filter Element',
        'Engine Idling Speed', 'Fuel Leakage', 'Fuel Filter', 'Exhaust System',
        'Clutch Function', 'Brake System', 'Gear Oil Leakage',
        'Brake Line & Hoses (Fluid Leakage)', 'Transmission Gear Oil Leakage',
        'Change Engine Oil', 'Rotate Tire/Wheel Alignment'
    ];
    const MONTHS = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];

    function isAdminRole() {
        const role = String(window.currentUser?.role || '').trim().toLowerCase();
        return role === 'it focal' || role === 'admin' || role.includes('administrator');
    }

    function isReadOnly() {
        if (forcedReadOnly !== null) return Boolean(forcedReadOnly);
        return isAdminRole();
    }

    function getPeriod() {
        const monthInput = document.getElementById('vms-month');
        const yearInput = document.getElementById('vms-year');
        const month = Number(monthInput?.value ?? new Date().getMonth());
        const year = Number(yearInput?.value) || new Date().getFullYear();
        return `${year}-${String(month + 1).padStart(2, '0')}`;
    }

    function getRecordId(period = getPeriod()) {
        return `${FORM_TYPE}:${SHARED_ROLE}:${period}`;
    }

    function setStatus(message, type = 'info') {
        const el = document.getElementById('vms-db-status');
        if (!el) return;

        const styles = {
            info: 'bg-blue-50 text-blue-700 border-blue-200',
            success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            warning: 'bg-amber-50 text-amber-700 border-amber-200',
            error: 'bg-red-50 text-red-700 border-red-200'
        };

        el.className = `vms-db-status no-print ${styles[type] || styles.info}`;
        el.textContent = message || '';
    }

    function setBusy(isBusy) {
        loadingRecord = Boolean(isBusy);

        const saveBtn = document.getElementById('vms-save-button');
        const reloadBtn = document.getElementById('vms-reload-button');

        if (saveBtn) {
            saveBtn.disabled = loadingRecord;
            saveBtn.innerHTML = loadingRecord
                ? '<i class="fa-solid fa-circle-notch fa-spin mr-1"></i> Saving...'
                : '<i class="fa-solid fa-floppy-disk mr-1"></i> Save Schedule';
        }

        if (reloadBtn) {
            reloadBtn.disabled = loadingRecord;
        }
    }

    function clearMarksWithoutConfirm() {
        const root = document.getElementById('vehicle-maintenance-schedule-form');
        if (!root) return;

        root.querySelectorAll('[data-vms-check]').forEach((cell) => {
            cell.classList.remove('is-checked');
            cell.setAttribute('aria-checked', 'false');
        });
    }

    function collectData() {
        const root = document.getElementById('vehicle-maintenance-schedule-form');
        const month = Number(document.getElementById('vms-month')?.value ?? new Date().getMonth());
        const year = Number(document.getElementById('vms-year')?.value) || new Date().getFullYear();
        const checks = {};

        root?.querySelectorAll('[data-vms-check]').forEach((cell) => {
            checks[cell.dataset.vmsCheck] = cell.classList.contains('is-checked');
        });

        return {
            title: FORM_NAME,
            schedule_date: `${year}-${String(month + 1).padStart(2, '0')}-01`,
            maintenance_date: `${year}-${String(month + 1).padStart(2, '0')}-01`,
            status: 'Scheduled',
            month,
            month_name: MONTHS[month] || '',
            year,
            period: `${year}-${String(month + 1).padStart(2, '0')}`,
            checks,
            prepared_by: {
                name: String(document.getElementById('vms-prepared-name')?.value || '').trim(),
                position: String(document.getElementById('vms-prepared-position')?.value || '').trim()
            },
            noted_by: {
                name: String(document.getElementById('vms-noted-name')?.value || '').trim(),
                position: String(document.getElementById('vms-noted-position')?.value || '').trim()
            }
        };
    }

    function applyData(data) {
        const root = document.getElementById('vehicle-maintenance-schedule-form');
        if (!root || !data || typeof data !== 'object') return;

        clearMarksWithoutConfirm();

        const checks = data.checks && typeof data.checks === 'object'
            ? data.checks
            : {};

        root.querySelectorAll('[data-vms-check]').forEach((cell) => {
            const checked = Boolean(checks[cell.dataset.vmsCheck]);
            cell.classList.toggle('is-checked', checked);
            cell.setAttribute('aria-checked', checked ? 'true' : 'false');
        });

        const prepared = data.prepared_by || data.preparedBy || {};
        const noted = data.noted_by || data.notedBy || {};

        const values = [
            ['vms-prepared-name', prepared.name],
            ['vms-prepared-position', prepared.position],
            ['vms-noted-name', noted.name],
            ['vms-noted-position', noted.position]
        ];

        values.forEach(([id, value]) => {
            const input = document.getElementById(id);
            if (input && value !== undefined && value !== null && String(value).trim()) {
                input.value = String(value);
            }
        });
    }

    function applyAccessMode() {
        const root = document.getElementById('vehicle-maintenance-schedule-form');
        if (!root) return;

        const readOnly = isReadOnly();
        root.classList.toggle('vms-readonly', readOnly);

        root.querySelectorAll('[data-vms-check]').forEach((cell) => {
            cell.setAttribute('aria-disabled', readOnly ? 'true' : (cell.classList.contains('vms-disabled-day') ? 'true' : 'false'));
            cell.tabIndex = readOnly ? -1 : 0;
        });

        root.querySelectorAll('.vms-signature-input').forEach((input) => {
            input.readOnly = readOnly;
            input.setAttribute('aria-readonly', readOnly ? 'true' : 'false');
        });
    }

    async function loadCurrentPeriod(showMessage = true) {
        const period = getPeriod();

        if (typeof api === 'undefined' || typeof api.get !== 'function') {
            setStatus('Database connection is unavailable.', 'error');
            return;
        }

        setBusy(true);
        if (showMessage) setStatus(`Loading ${period} from the maintenance database...`, 'info');

        try {
            const result = (typeof maintenanceCloud !== 'undefined' &&
                typeof maintenanceCloud.load === 'function')
                ? await maintenanceCloud.load(FORM_TYPE, {
                    role: SHARED_ROLE,
                    period,
                    recordId: getRecordId(period)
                })
                : await api.get(
                    'getMaintenanceForm',
                    `&formType=${encodeURIComponent(FORM_TYPE)}&role=${encodeURIComponent(SHARED_ROLE)}&period=${encodeURIComponent(period)}&recordId=${encodeURIComponent(getRecordId(period))}&_=${Date.now()}`
                );

            clearMarksWithoutConfirm();

            if (result?.success && result?.found && result?.data) {
                applyData(result.data);
                const updated = result.lastUpdated
                    ? new Date(result.lastUpdated).toLocaleString('en-PH')
                    : 'database';
                setStatus(`Loaded ${period}. Last updated: ${updated}`, 'success');
            } else if (result?.success) {
                setStatus(
                    isReadOnly()
                        ? `No saved Vehicle Maintenance Schedule found for ${period}.`
                        : `No saved schedule for ${period}. You may start a new record.`,
                    'warning'
                );
            } else {
                throw new Error(result?.message || result?.error || 'Vehicle Maintenance Schedule could not be loaded.');
            }
        } catch (error) {
            console.error('Vehicle Maintenance Schedule load failed:', error);
            setStatus(`Load failed: ${error.message}`, 'error');
        } finally {
            updateCalendar(false);
            applyAccessMode();
            setBusy(false);
        }
    }

    async function saveForm() {
        if (isReadOnly()) {
            setStatus('Admin / IT Focal access is view-only for Vehicle Maintenance.', 'warning');
            return;
        }

        if (loadingRecord) return;

        const data = collectData();
        const period = data.period;

        setBusy(true);
        setStatus(`Saving ${period} to the maintenance database...`, 'info');

        try {
            const result = (typeof maintenanceCloud !== 'undefined' &&
                typeof maintenanceCloud.save === 'function')
                ? await maintenanceCloud.save(FORM_TYPE, data, {
                    role: SHARED_ROLE,
                    period,
                    recordId: getRecordId(period),
                    formName: FORM_NAME
                })
                : await api.post('saveMaintenanceForm', {
                    recordId: getRecordId(period),
                    form_type: FORM_TYPE,
                    form_name: FORM_NAME,
                    role: SHARED_ROLE,
                    saved_by: window.currentUser?.name || window.currentUser?.username || 'User',
                    saved_by_role: window.currentUser?.role || 'User',
                    period,
                    data
                });

            if (!result?.success) {
                throw new Error(result?.message || result?.error || 'The database rejected the Vehicle Maintenance Schedule.');
            }

            const updated = result.lastUpdated
                ? new Date(result.lastUpdated).toLocaleString('en-PH')
                : new Date().toLocaleString('en-PH');

            setStatus(`Vehicle Maintenance Schedule saved successfully. Last updated: ${updated}`, 'success');
        } catch (error) {
            console.error('Vehicle Maintenance Schedule save failed:', error);
            setStatus(`Save failed: ${error.message}`, 'error');
        } finally {
            setBusy(false);
        }
    }

    async function handlePeriodChange() {
        updateCalendar(false);
        await loadCurrentPeriod(true);
        fitScreenForm();
    }

    function monthOptions(selected) {
        return MONTHS.map((month, index) =>
            `<option value="${index}" ${index === selected ? 'selected' : ''}>${month.toUpperCase()}</option>`
        ).join('');
    }

    function dailyRows() {
        return DAILY.map((item, row) => `
            <tr>
                <td class="vms-row-label">${item}</td>
                ${Array.from({ length: 31 }, (_, index) => {
                    const day = index + 1;
                    return `<td class="vms-day-cell vms-check-cell"
                        data-vms-day-cell="${day}"
                        data-vms-check="daily:${row}:${day}"
                        onclick="vehicleMaintenanceScheduleForm.toggleCell(this)"
                        role="checkbox" aria-label="Mark day ${day} for ${item}"
                        aria-checked="false"></td>`;
                }).join('')}
            </tr>
        `).join('');
    }

    function weeklyRows() {
        return WEEKLY.map((item, row) => `
            <tr>
                <td class="vms-row-label">${item}</td>
                ${Array.from({ length: 4 }, (_, index) =>
                    `<td class="vms-check-cell"
                        data-vms-check="weekly:${row}:${index + 1}"
                        onclick="vehicleMaintenanceScheduleForm.toggleCell(this)"
                        role="checkbox" aria-label="Mark week ${index + 1} for ${item}"
                        aria-checked="false"></td>`
                ).join('')}
            </tr>
        `).join('');
    }

    function monthlyRows() {
        return MONTHLY.map((item, row) => `
            <tr>
                <td class="vms-row-label">${item}</td>
                <td class="vms-month-mark vms-check-cell"
                    data-vms-check="monthly:${row}"
                    onclick="vehicleMaintenanceScheduleForm.toggleCell(this)"
                    role="checkbox" aria-label="Mark monthly check for ${item}"
                    aria-checked="false"></td>
            </tr>
        `).join('');
    }

    function renderForm(options = {}) {
        if (Object.prototype.hasOwnProperty.call(options, 'readOnly')) {
            forcedReadOnly = Boolean(options.readOnly);
        }

        const now = new Date();
        const month = now.getMonth();
        const year = now.getFullYear();
        const readOnly = isReadOnly();

        return `
            <div class="vehicle-maintenance-shell space-y-5">
                <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div class="min-w-0">
                            <div class="mb-1 flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                    <i class="fa-solid fa-car-side"></i>
                                    Vehicle Maintenance
                                </span>
                                <span class="inline-flex items-center gap-1.5 rounded-full border ${readOnly ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                                    <i class="fa-solid ${readOnly ? 'fa-eye' : 'fa-user-check'}"></i>
                                    ${readOnly ? 'Admin / IT Focal — View Only' : 'User Encoding Mode'}
                                </span>
                            </div>

                            <h3 class="text-lg font-bold text-slate-900">Vehicle Maintenance Schedule</h3>
                            <p class="mt-1 text-xs leading-5 text-slate-500">
                                ${readOnly
                                    ? 'Review saved vehicle maintenance records by month and year. Editing and checking are restricted to User access.'
                                    : 'Record daily, weekly and monthly vehicle maintenance checks, update signatories, save, reload and print the shared schedule.'}
                            </p>
                        </div>

                        <div class="flex flex-wrap items-center gap-2">
                            ${readOnly ? '' : `
                                <button type="button"
                                        onclick="vehicleMaintenanceScheduleForm.clearChecks()"
                                        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                                    <i class="fa-solid fa-rotate-left"></i>
                                    Clear Checks
                                </button>

                                <button id="vms-save-button"
                                        type="button"
                                        onclick="vehicleMaintenanceScheduleForm.saveForm()"
                                        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2">
                                    <i class="fa-solid fa-floppy-disk"></i>
                                    Save Schedule
                                </button>
                            `}

                            <button id="vms-reload-button"
                                    type="button"
                                    onclick="vehicleMaintenanceScheduleForm.loadCurrentPeriod()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                                <i class="fa-solid fa-rotate"></i>
                                Reload
                            </button>

                            <button type="button"
                                    onclick="vehicleMaintenanceScheduleForm.printForm()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
                                <i class="fa-solid fa-print"></i>
                                Print A4
                            </button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 gap-3 border-t border-slate-100 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,320px)_1fr] md:items-center">
                        <div>
                            <p class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Schedule Period</p>
                            <div class="grid grid-cols-[1fr_100px] gap-2">
                                <select id="vms-month"
                                        aria-label="Month"
                                        onchange="vehicleMaintenanceScheduleForm.handlePeriodChange()"
                                        class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                                    ${monthOptions(month)}
                                </select>

                                <input id="vms-year"
                                       type="number"
                                       min="2000"
                                       max="2100"
                                       value="${year}"
                                       aria-label="Year"
                                       onchange="vehicleMaintenanceScheduleForm.handlePeriodChange()"
                                       class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                            </div>
                        </div>

                        <div id="vms-db-status"
                             class="vms-db-status no-print bg-blue-50 text-blue-700 border-blue-200">
                            ${readOnly
                                ? 'Admin / IT Focal view only — records are entered and checked by the User.'
                                : 'Connected to the Maintenance_Forms database.'}
                        </div>
                    </div>
                </section>

                <section class="grid grid-cols-1 gap-3 lg:grid-cols-3 no-print">
                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-calendar-day"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Daily Checks</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Mark applicable maintenance items for each valid calendar day of the selected month.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                <i class="fa-solid fa-calendar-week"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">Weekly & Monthly</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    Record weekly inspections for Weeks 1–4 and complete the monthly maintenance items.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${readOnly ? 'bg-slate-100 text-slate-500' : 'bg-violet-50 text-violet-600'}">
                                <i class="fa-solid ${readOnly ? 'fa-lock' : 'fa-user-pen'}"></i>
                            </div>
                            <div>
                                <p class="text-xs font-bold text-slate-800">${readOnly ? 'Read-Only Access' : 'User-Controlled Record'}</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500">
                                    ${readOnly
                                        ? 'Admin / IT Focal may review and print but cannot change checks or signature fields.'
                                        : 'Only User access may check items and edit the signature fields before saving.'}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                <style>
                    #vehicle-maintenance-schedule-form {
                        --line: #0f172a;
                        color: #000;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    #vehicle-maintenance-schedule-form * {
                        box-sizing: border-box;
                    }

                    #vehicle-maintenance-schedule-form .vms-db-status {
                        min-height: 40px;
                        display: flex;
                        align-items: center;
                        border: 1px solid;
                        border-radius: 8px;
                        padding: 8px 12px;
                        font-size: 11px;
                        font-weight: 700;
                    }

                    #vehicle-maintenance-schedule-form.vms-readonly .vms-check-cell {
                        cursor: not-allowed;
                        pointer-events: none;
                        background-color: #f8fafc;
                    }

                    #vehicle-maintenance-schedule-form.vms-readonly .vms-check-cell.is-checked {
                        background-color: #ecfdf5;
                    }

                    #vehicle-maintenance-schedule-form.vms-readonly .vms-signature-input {
                        cursor: default;
                        background: transparent !important;
                    }

                    #vehicle-maintenance-schedule-form .vms-scroll {
                        overflow-x: auto;
                        overflow-y: hidden;
                    }

                    #vehicle-maintenance-schedule-form .vms-sheet {
                        width: 1080px;
                        min-width: 1080px;
                        margin: 0 auto;
                        padding: 18px 0 20px;
                        background: #fff;
                        transform-origin: top left;
                    }

                    #vehicle-maintenance-schedule-form .vms-heading {
                        text-align: center;
                        line-height: 1.15;
                    }

                    #vehicle-maintenance-schedule-form .vms-office {
                        margin: 0;
                        font-size: 15px;
                        font-weight: 700;
                        text-transform: uppercase;
                    }

                    #vehicle-maintenance-schedule-form .vms-address {
                        margin: 2px 0 7px;
                        font-size: 13px;
                    }

                    #vehicle-maintenance-schedule-form .vms-title {
                        border-top: 1px solid #94a3b8;
                        border-bottom: 1px solid #94a3b8;
                        background: #f1f5f9;
                        padding: 5px 8px;
                        font-size: 16px;
                        font-weight: 700;
                        text-transform: uppercase;
                    }

                    #vehicle-maintenance-schedule-form .vms-period {
                        display: none;
                    }

                    #vehicle-maintenance-schedule-form table {
                        width: 100%;
                        border-collapse: collapse;
                        table-layout: fixed;
                        background: #fff;
                    }

                    #vehicle-maintenance-schedule-form th,
                    #vehicle-maintenance-schedule-form td {
                        border: 1px solid var(--line);
                        height: 22px;
                        padding: 0;
                        font-size: 11px;
                        font-weight: 400;
                        vertical-align: middle;
                    }

                    #vehicle-maintenance-schedule-form th {
                        background: #f8fafc;
                        color: #334155;
                        font-weight: 700;
                        text-align: center;
                    }

                    #vehicle-maintenance-schedule-form .vms-daily-table {
                        border: 2px solid var(--line);
                    }

                    #vehicle-maintenance-schedule-form .vms-daily-label,
                    #vehicle-maintenance-schedule-form .vms-row-label {
                        width: 192px;
                        padding: 0 4px;
                        text-align: left;
                        white-space: nowrap;
                    }

                    #vehicle-maintenance-schedule-form .vms-day-heading,
                    #vehicle-maintenance-schedule-form .vms-day-cell {
                        width: 28px;
                        text-align: center;
                    }

                    #vehicle-maintenance-schedule-form .vms-blowfetch {
                        padding: 0 4px;
                        text-align: left;
                        font-weight: 700;
                        color: #475569;
                    }

                    #vehicle-maintenance-schedule-form .vms-check-cell {
                        color: #047857;
                        font: 800 15px/1 Arial, sans-serif;
                        text-align: center;
                        cursor: pointer;
                        user-select: none;
                        transition: background-color .15s ease, box-shadow .15s ease;
                    }

                    #vehicle-maintenance-schedule-form .vms-check-cell:hover {
                        background: #eff6ff;
                        box-shadow: inset 0 0 0 1px #bfdbfe;
                    }

                    #vehicle-maintenance-schedule-form .vms-check-cell.is-checked {
                        background: #ecfdf5;
                    }

                    #vehicle-maintenance-schedule-form .vms-check-cell.is-checked::after {
                        content: '✓';
                    }

                    #vehicle-maintenance-schedule-form .vms-disabled-day {
                        background: #e5e7eb !important;
                        pointer-events: none;
                        cursor: default;
                    }

                    #vehicle-maintenance-schedule-form .vms-bottom {
                        display: grid;
                        grid-template-columns: 60% 40%;
                        margin-top: -1px;
                        border: 2px solid var(--line);
                    }

                    #vehicle-maintenance-schedule-form .vms-weekly-wrap {
                        border-right: 1px solid var(--line);
                    }

                    #vehicle-maintenance-schedule-form .vms-weekly-table .vms-row-label {
                        width: 31%;
                    }

                    #vehicle-maintenance-schedule-form .vms-weekly-table th:not(:first-child) {
                        width: 17.25%;
                    }

                    #vehicle-maintenance-schedule-form .vms-monthly-table .vms-row-label {
                        width: calc(100% - 58px);
                    }

                    #vehicle-maintenance-schedule-form .vms-monthly-table th:last-child,
                    #vehicle-maintenance-schedule-form .vms-month-mark {
                        width: 58px;
                        text-align: center;
                    }

                    #vehicle-maintenance-schedule-form .vms-signatures {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 120px;
                        padding: 22px 42px 0;
                        font-size: 12px;
                    }

                    #vehicle-maintenance-schedule-form .vms-signature-label {
                        margin: 0 0 20px;
                        color: #475569;
                        font-size: 11px;
                        font-weight: 700;
                    }

                    #vehicle-maintenance-schedule-form .vms-signature-input {
                        display: block;
                        width: 100%;
                        border: 0;
                        border-bottom: 1px solid transparent;
                        background: transparent;
                        color: #000;
                        text-align: center;
                        outline: none;
                        padding: 2px 4px;
                    }

                    #vehicle-maintenance-schedule-form .vms-signature-name {
                        font-size: 14px;
                        font-weight: 700;
                        text-transform: uppercase;
                    }

                    #vehicle-maintenance-schedule-form .vms-signature-position {
                        font-size: 12px;
                    }

                    #vehicle-maintenance-schedule-form:not(.vms-readonly) .vms-signature-input:hover,
                    #vehicle-maintenance-schedule-form:not(.vms-readonly) .vms-signature-input:focus {
                        border-bottom-color: #2563eb;
                        background: #eff6ff;
                    }

                    @media (max-width: 899px) {
                        #vehicle-maintenance-schedule-form .vms-sheet {
                            width: 1080px !important;
                            min-width: 1080px !important;
                            zoom: 1 !important;
                        }
                    }

                    @media print {
                        html,
                        body {
                            width: 283mm !important;
                            height: 196mm !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            overflow: visible !important;
                            background: #fff !important;
                        }

                        body * {
                            visibility: hidden !important;
                        }

                        #app-container {
                            display: block !important;
                            width: 100% !important;
                            height: auto !important;
                            min-height: 0 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            overflow: visible !important;
                        }

                        #app-container > aside,
                        #app-container > main > header,
                        #history-modal {
                            display: none !important;
                        }

                        #app-container > main,
                        #app-content {
                            display: block !important;
                            position: static !important;
                            width: 100% !important;
                            height: auto !important;
                            min-height: 0 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            overflow: visible !important;
                            background: #fff !important;
                        }

                        #vehicle-maintenance-schedule-form,
                        #vehicle-maintenance-schedule-form * {
                            visibility: visible !important;
                        }

                        #vehicle-maintenance-schedule-form {
                            display: block !important;
                            position: static !important;
                            width: 283mm !important;
                            max-width: 283mm !important;
                            min-height: 0 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            overflow: visible !important;
                            break-inside: avoid-page;
                            page-break-inside: avoid;
                        }

                        #vehicle-maintenance-schedule-form .no-print {
                            display: none !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-scroll {
                            display: block !important;
                            width: 283mm !important;
                            overflow: visible !important;
                            border: 0 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            background: #fff !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-sheet {
                            width: 283mm !important;
                            max-width: 283mm !important;
                            min-width: 283mm !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            zoom: 1 !important;
                        }

                        #vehicle-maintenance-schedule-form th,
                        #vehicle-maintenance-schedule-form td {
                            height: 5mm !important;
                            font-size: 7.5pt !important;
                            line-height: 1.05 !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-daily-label,
                        #vehicle-maintenance-schedule-form .vms-row-label {
                            width: 45mm !important;
                            padding-left: 1.2mm !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-day-heading,
                        #vehicle-maintenance-schedule-form .vms-day-cell {
                            width: auto;
                        }

                        #vehicle-maintenance-schedule-form .vms-check-cell {
                            font-size: 10pt !important;
                            color: #000 !important;
                            background: #fff !important;
                            box-shadow: none !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-disabled-day {
                            background: #e5e7eb !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-office {
                            font-size: 10pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-address {
                            margin: 0.5mm 0 1.5mm !important;
                            font-size: 8pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-title {
                            padding: 1mm 2mm !important;
                            font-size: 10pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-period {
                            display: flex !important;
                            height: 6mm !important;
                            font-size: 9pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-signatures {
                            gap: 30mm !important;
                            padding: 6mm 15mm 0 !important;
                            font-size: 8pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-signature-label {
                            margin-bottom: 5mm !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-signature-name {
                            font-size: 9pt !important;
                        }

                        #vehicle-maintenance-schedule-form .vms-signature-position {
                            font-size: 8pt !important;
                        }

                        #vehicle-maintenance-schedule-form select,
                        #vehicle-maintenance-schedule-form input {
                            color: #000 !important;
                            opacity: 1 !important;
                        }

                        #vehicle-maintenance-schedule-form table,
                        #vehicle-maintenance-schedule-form .vms-bottom,
                        #vehicle-maintenance-schedule-form .vms-signatures {
                            break-inside: avoid !important;
                            page-break-inside: avoid !important;
                        }

                        @page {
                            size: A4 landscape;
                            margin: 7mm;
                        }
                    }
                </style>

                <section id="vehicle-maintenance-schedule-form">
                    <div class="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                        <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p class="text-xs font-bold text-slate-800">Vehicle Maintenance Worksheet</p>
                                <p class="mt-0.5 text-[11px] text-slate-500">
                                    The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
                                </p>
                            </div>
                            <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                <i class="fa-solid fa-table-columns"></i>
                                Shared official form
                            </div>
                        </div>

                        <div class="vms-scroll" data-vms-fit-host>
                            <div class="vms-sheet" data-vms-fit-sheet>
                                <header class="vms-heading">
                                    <p class="vms-office">Albay Provincial Office</p>
                                    <p class="vms-address">Rawis, Legazpi City</p>
                                    <div class="vms-title">Vehicle&nbsp;&nbsp;&nbsp;&nbsp;Maintenance Schedule</div>
                                    <div class="vms-period">
                                        <select aria-label="Month" disabled>
                                            ${monthOptions(month)}
                                        </select>
                                        <span>,</span>
                                        <input type="text" value="${year}" readonly>
                                    </div>
                                </header>

                                <table class="vms-daily-table">
                                    <thead>
                                        <tr>
                                            <th class="vms-daily-label">Check the ff. daily</th>
                                            ${Array.from({ length: 31 }, (_, index) =>
                                                `<th class="vms-day-heading">${index + 1}</th>`
                                            ).join('')}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td class="vms-blowfetch">BLOWFATCH:</td>
                                            <td colspan="31"></td>
                                        </tr>
                                        ${dailyRows()}
                                    </tbody>
                                </table>

                                <div class="vms-bottom">
                                    <div class="vms-weekly-wrap">
                                        <table class="vms-weekly-table">
                                            <thead>
                                                <tr>
                                                    <th>Check the ff. weekly</th>
                                                    <th>WEEK 1</th>
                                                    <th>WEEK 2</th>
                                                    <th>WEEK 3</th>
                                                    <th>WEEK 4</th>
                                                </tr>
                                            </thead>
                                            <tbody>${weeklyRows()}</tbody>
                                        </table>
                                    </div>

                                    <div>
                                        <table class="vms-monthly-table">
                                            <thead>
                                                <tr>
                                                    <th>Check the ff. Monthly</th>
                                                    <th></th>
                                                </tr>
                                            </thead>
                                            <tbody>${monthlyRows()}</tbody>
                                        </table>
                                    </div>
                                </div>

                                <div class="vms-signatures">
                                    <div>
                                        <p class="vms-signature-label">Prepared By:</p>
                                        <input id="vms-prepared-name"
                                               type="text"
                                               value="Glenn Edison Sto Tomas"
                                               class="vms-signature-input vms-signature-name"
                                               ${readOnly ? 'readonly aria-readonly="true"' : ''}>
                                        <input id="vms-prepared-position"
                                               type="text"
                                               value="Driver"
                                               class="vms-signature-input vms-signature-position"
                                               ${readOnly ? 'readonly aria-readonly="true"' : ''}>
                                    </div>

                                    <div>
                                        <p class="vms-signature-label">Approved by:</p>
                                        <input id="vms-noted-name"
                                               type="text"
                                               value="Maria Bella B. Atienza"
                                               class="vms-signature-input vms-signature-name"
                                               ${readOnly ? 'readonly aria-readonly="true"' : ''}>
                                        <input id="vms-noted-position"
                                               type="text"
                                               value="Supervising TESDS"
                                               class="vms-signature-input vms-signature-position"
                                               ${readOnly ? 'readonly aria-readonly="true"' : ''}>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <script>
                    setTimeout(function () {
                        if (window.vehicleMaintenanceScheduleForm) {
                            if (typeof window.vehicleMaintenanceScheduleForm.bindScreenFit === 'function') {
                                window.vehicleMaintenanceScheduleForm.bindScreenFit();
                            }
                            if (typeof window.vehicleMaintenanceScheduleForm.fitScreenForm === 'function') {
                                window.vehicleMaintenanceScheduleForm.fitScreenForm();
                            }
                        }
                    }, 0);
                <\/script>
            </div>
        `;
    }


    function fitScreenForm() {
        const host = document.querySelector('[data-vms-fit-host]');
        const sheet = document.querySelector('[data-vms-fit-sheet]');
        if (!host || !sheet) return;

        sheet.style.zoom = '1';
        sheet.style.width = '1080px';

        const availableWidth = Math.max(320, host.clientWidth - 2);
        const naturalWidth = 1080;

        let scale = Math.min(1, availableWidth / naturalWidth);

        if (window.innerWidth >= 900) {
            scale = Math.max(scale, 0.78);
        } else {
            scale = 1;
        }

        sheet.style.zoom = String(scale);
        sheet.style.width = scale < 1 ? `${naturalWidth}px` : '1080px';
    }

    function bindScreenFit() {
        if (window.__vmsFitHandler) {
            window.removeEventListener('resize', window.__vmsFitHandler);
        }

        window.__vmsFitHandler = () => {
            window.requestAnimationFrame(() => fitScreenForm());
        };

        window.addEventListener('resize', window.__vmsFitHandler);
    }


    async function initialize(options = {}) {
        if (Object.prototype.hasOwnProperty.call(options, 'readOnly')) {
            forcedReadOnly = Boolean(options.readOnly);
        }

        updateCalendar(false);
        applyAccessMode();
        await loadCurrentPeriod(true);
        bindScreenFit();
        fitScreenForm();
    }

    function toggleCell(cell) {
        if (isReadOnly()) return;
        if (!cell || cell.classList.contains('vms-disabled-day')) return;
        const checked = cell.classList.toggle('is-checked');
        cell.setAttribute('aria-checked', checked ? 'true' : 'false');
    }

    function updateCalendar(clearUnavailable = true) {
        const root = document.getElementById('vehicle-maintenance-schedule-form');
        const monthInput = document.getElementById('vms-month');
        const yearInput = document.getElementById('vms-year');
        if (!root || !monthInput || !yearInput) return;

        const month = Number(monthInput.value);
        const year = Number(yearInput.value) || new Date().getFullYear();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        root.querySelectorAll('[data-vms-day-cell]').forEach((cell) => {
            const unavailable = Number(cell.dataset.vmsDayCell) > daysInMonth;
            cell.classList.toggle('vms-disabled-day', unavailable);
            cell.setAttribute('aria-disabled', unavailable || isReadOnly() ? 'true' : 'false');
            if (unavailable && clearUnavailable) {
                cell.classList.remove('is-checked');
                cell.setAttribute('aria-checked', 'false');
            }
        });

        applyAccessMode();
    }

    function clearChecks() {
        if (isReadOnly()) {
            setStatus('Admin / IT Focal access is view-only for Vehicle Maintenance.', 'warning');
            return;
        }

        const root = document.getElementById('vehicle-maintenance-schedule-form');
        if (!root || !confirm('Clear all marks in the Vehicle Maintenance Schedule?')) return;
        clearMarksWithoutConfirm();
        setStatus('Checks cleared locally. Click Save Schedule to update the database.', 'warning');
    }

    function printForm() {
        window.print();
    }

    return {
        renderForm,
        initialize,
        toggleCell,
        updateCalendar,
        handlePeriodChange,
        clearChecks,
        saveForm,
        loadCurrentPeriod,
        printForm,
        fitScreenForm,
        bindScreenFit
    };
})();
