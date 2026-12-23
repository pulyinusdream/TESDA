const weeklyMonitoringAdmin = {
version: 'weekly-frequency-batch-save',
FORM_TYPE: 'weekly_monitoring',
storageKey: 'itsm_form_weekly_monitoring', // compatibility label only; not used as persistence
hasLoadedRecord: false,
bulkStatusChangeInProgress: false,
frequencyPeriodState: {},
frequencyHistory: {},
recordMemoryCache: new Map(),
checkboxColumns: [
{ key: 'freq_d', label: 'D', cssClass: 'admin-freq-d', type: 'status', editable: true },
{ key: 'cp_d', label: 'CP', cssClass: 'admin-cp-d', type: 'cp', editable: true },
{ key: 'freq_w', label: 'W', cssClass: 'admin-freq-w', type: 'status', editable: true },
{ key: 'cp_w', label: 'CP', cssClass: 'admin-cp-w', type: 'cp', editable: true },
{ key: 'freq_m', label: 'M', cssClass: 'admin-freq-m', type: 'status', editable: true },
{ key: 'cp_m', label: 'CP', cssClass: 'admin-cp-m', type: 'cp', editable: true },
{ key: 'freq_q', label: 'Q', cssClass: 'admin-freq-q', type: 'status', editable: true },
{ key: 'freq_s', label: 'S', cssClass: 'admin-freq-s', type: 'status', editable: true },
{ key: 'freq_a', label: 'A', cssClass: 'admin-freq-a', type: 'status', editable: true },
{ key: 'cp_a', label: 'CP', cssClass: 'admin-cp-a', type: 'cp', editable: true }
],
monitoringData: [
{
article: 'IT / EQUIPMENT',
items: [
{ id: 'weekly_001', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'System Boot', task: 'Boot system from a cold start. Monitor for errors and speed of entire boot process.' },
{ id: 'weekly_002', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'System Log-in', task: 'Monitor for Errors. Monitor login script.' },
{ id: 'weekly_003', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'Verify Device Manager settings' },
{ id: 'weekly_004', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'Check if BIOS up-to-date' },
{ id: 'weekly_005', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'Check Health of Hard Disk (Check Disk, Scandisk and Defrag)' },
{ id: 'weekly_006', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'Check DVD or CD/RW-drive firmware up-to-date' },
{ id: 'weekly_007', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'Check Memory if it is O.K' },
{ id: 'weekly_008', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Computer Hardware Settings', task: 'For Laptop: battery run-time is normal' },
{ id: 'weekly_009', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Viruses, and malware', task: 'Anti-virus installed' },
{ id: 'weekly_010', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Viruses, and malware', task: 'Virus scan done (Clients, Local Area Connection)' },
{ id: 'weekly_011', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Proper Software loads', task: 'Required software is installed and operating' },
{ id: 'weekly_012', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Clearance', task: 'Unused software removed' },
{ id: 'weekly_013', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Clearance', task: 'Temporary files removed' },
{ id: 'weekly_014', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Clearance', task: 'Recycle Bin and caches emptied' },
{ id: 'weekly_015', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'Periphery devices clean' },
{ id: 'weekly_016', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'Dust removed' },
{ id: 'weekly_017', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'No loose parts' },
{ id: 'weekly_018', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'Airflow is O.K.' },
{ id: 'weekly_019', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'Cables unplugged and re-plugged' },
{ id: 'weekly_020', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Interiors, and cleaning', task: 'Fans are operating' },
{ id: 'weekly_021', component: 'DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS', specific: 'Security', task: 'Change Password' }
]
},
{
article: 'IT / EQUIPMENT',
items: [
{ id: 'weekly_022', component: 'PERIPHERAL DEVICES', specific: 'Mouse', task: 'Check Functionality' },
{ id: 'weekly_023', component: 'PERIPHERAL DEVICES', specific: 'Keyboard', task: 'Check Functionality' },
{ id: 'weekly_024', component: 'PERIPHERAL DEVICES', specific: 'Monitor', task: 'Check Functionality' },
{ id: 'weekly_025', component: 'PERIPHERAL DEVICES', specific: 'UPS', task: 'Check Condition' },
{ id: 'weekly_026', component: 'PERIPHERAL DEVICES', specific: 'Cleaning', task: '' },
{ id: 'weekly_027', component: 'PERIPHERAL DEVICES', specific: 'Cleaning', task: '• Dust removed' },
{ id: 'weekly_028', component: 'PERIPHERAL DEVICES', specific: 'Cleaning', task: '• Cables plugged properly' },
{ id: 'weekly_029', component: 'PERIPHERAL DEVICES', specific: 'Cleaning', task: '• No Loose Parts' },
{ id: 'weekly_030', component: 'PERIPHERAL DEVICES', specific: 'Printer', task: '' },
{ id: 'weekly_031', component: 'PERIPHERAL DEVICES', specific: 'Printing Output', task: 'Check Print Output / Clean Nozzle and Alignment if needed' },
{ id: 'weekly_032', component: 'PERIPHERAL DEVICES', specific: 'Cartridge / Toner / Ink', task: 'Check Ink Level and Toner' }
]
},
{
article: 'DATA BACK UP',
items: [
{ id: 'weekly_033', component: '', specific: '', task: 'Do a Data Back Up (Flash Drive, NAS, External HDD)' }
]
},
{
article: 'NETWORK CONNECTION',
items: [
{ id: 'weekly_034', component: '', specific: 'Network Settings', task: 'Verify the Following:' },
{ id: 'weekly_035', component: '', specific: 'Network Settings', task: 'TCP/IP and/or IPX Settings are Correct' },
{ id: 'weekly_036', component: '', specific: 'Network Settings', task: 'Domain Name / Workgroup (If connected in a Domain)' },
{ id: 'weekly_037', component: '', specific: 'Network Settings', task: 'Security Settings' },
{ id: 'weekly_038', component: '', specific: 'Network Settings', task: 'Client Configurations' },
{ id: 'weekly_039', component: '', specific: 'Network Settings', task: 'Computer Name' },
{ id: 'weekly_040', component: '', specific: 'Network Settings', task: 'Check Internet Connection Speed (Do a Speed Test)' },
{ id: 'weekly_041', component: '', specific: 'Browser / Proxy Settings', task: 'Verify proper settings and operation' },
{ id: 'weekly_042', component: '', specific: 'Network Components', task: 'Check Router (Settings and Connections)' },
{ id: 'weekly_043', component: '', specific: 'Network Components', task: 'Check Switch (Connection)' },
{ id: 'weekly_044', component: '', specific: 'Network Components', task: 'Modem (Settings and Connections)' },
{ id: 'weekly_045', component: '', specific: 'Network Components', task: 'Network Components Clean' },
{ id: 'weekly_046', component: '', specific: 'Network Components', task: '• Dust removed' },
{ id: 'weekly_047', component: '', specific: 'Network Components', task: '• Cables plugged properly' }
]
}
],
getNextStructureItemId() {
let max = 0;

    this.monitoringData.forEach(section => {
        (section.items || []).forEach(item => {
            const match = String(item?.id || '').match(/weekly_(\d+)/i);
            if (!match) return;
            max = Math.max(max, Number(match[1]) || 0);
        });
    });

    return `weekly_${String(max + 1).padStart(3, '0')}`;
},

getStructureAdapter() {
    const owner = this;

    const visibleItems = section =>
        Array.isArray(section?.items)
            ? section.items.filter(item => item?.__deleted !== true)
            : [];

    const uniqueNames = values => {
        const seen = new Set();
        return values.filter(value => {
            const key = String(value || '').trim();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    };

    return {
        getArticles(plan) {
            return Array.isArray(plan)
                ? plan.filter(section => section?.__deleted !== true)
                : [];
        },

        getArticleLabel(article) {
            return String(article?.article || '').trim();
        },

        getComponents(article) {
            const names = uniqueNames(
                visibleItems(article).map(item =>
                    String(item?.component || '').trim()
                )
            );

            return names.map(name => ({
                __weeklyVirtualType: 'component',
                article,
                name
            }));
        },

        getComponentLabel(component) {
            return String(component?.name || '').trim();
        },

        getSpecifics(component) {
            const article = component?.article;
            const componentName = String(component?.name || '').trim();

            const names = uniqueNames(
                visibleItems(article)
                    .filter(item =>
                        String(item?.component || '').trim() === componentName
                    )
                    .map(item => String(item?.specific || '').trim())
            );

            return names.map(name => ({
                __weeklyVirtualType: 'specific',
                article,
                componentName,
                name
            }));
        },

        getSpecificLabel(specific) {
            return String(specific?.name || '').trim();
        },

        getTasks(specific) {
            const article = specific?.article;
            const componentName = String(specific?.componentName || '').trim();
            const specificName = String(specific?.name || '').trim();

            return visibleItems(article).filter(item =>
                String(item?.component || '').trim() === componentName &&
                String(item?.specific || '').trim() === specificName
            );
        },

        getTaskLabel(task) {
            return String(task?.task || '').trim();
        },

        addArticle(plan, label) {
            if (!Array.isArray(plan)) return null;

            const section = {
                article: label,
                items: []
            };

            plan.push(section);
            return section;
        },

        addComponent(article, label) {
            if (!article || !Array.isArray(article.items)) return null;

            const row = {
                id: owner.getNextStructureItemId(),
                component: label,
                specific: '',
                task: '',
                __structurePlaceholder: true
            };

            article.items.push(row);

            return {
                __weeklyVirtualType: 'component',
                article,
                name: label
            };
        },

        addSpecific(component, label) {
            const article = component?.article;
            const componentName = String(component?.name || '').trim();

            if (!article || !Array.isArray(article.items)) return null;

            const row = {
                id: owner.getNextStructureItemId(),
                component: componentName,
                specific: label,
                task: '',
                __structurePlaceholder: true
            };

            article.items.push(row);

            return {
                __weeklyVirtualType: 'specific',
                article,
                componentName,
                name: label
            };
        },

        addTask(specific, label) {
            const article = specific?.article;
            const componentName = String(specific?.componentName || '').trim();
            const specificName = String(specific?.name || '').trim();

            if (!article || !Array.isArray(article.items)) return null;

            const placeholder = article.items.find(item =>
                item?.__deleted !== true &&
                item?.__structurePlaceholder === true &&
                String(item?.component || '').trim() === componentName &&
                String(item?.specific || '').trim() === specificName &&
                !String(item?.task || '').trim()
            );

            if (placeholder) {
                placeholder.task = label;
                delete placeholder.__structurePlaceholder;
                return placeholder;
            }

            const row = {
                id: owner.getNextStructureItemId(),
                component: componentName,
                specific: specificName,
                task: label
            };

            article.items.push(row);
            return row;
        },

        deleteArticle(article) {
            if (!article) return false;
            article.__deleted = true;
            article.__deletedAt = new Date().toISOString();
            return true;
        },

        deleteComponent(component) {
            const article = component?.article;
            const componentName = String(component?.name || '').trim();

            if (!article || !Array.isArray(article.items)) return false;

            let changed = false;

            article.items.forEach(item => {
                if (
                    item?.__deleted !== true &&
                    String(item?.component || '').trim() === componentName
                ) {
                    item.__deleted = true;
                    item.__deletedAt = new Date().toISOString();
                    changed = true;
                }
            });

            return changed;
        },

        deleteSpecific(specific) {
            const article = specific?.article;
            const componentName = String(specific?.componentName || '').trim();
            const specificName = String(specific?.name || '').trim();

            if (!article || !Array.isArray(article.items)) return false;

            let changed = false;

            article.items.forEach(item => {
                if (
                    item?.__deleted !== true &&
                    String(item?.component || '').trim() === componentName &&
                    String(item?.specific || '').trim() === specificName
                ) {
                    item.__deleted = true;
                    item.__deletedAt = new Date().toISOString();
                    changed = true;
                }
            });

            return changed;
        },

        deleteTask(task) {
            if (!task) return false;
            task.__deleted = true;
            task.__deletedAt = new Date().toISOString();
            return true;
        }
    };
},

registerStructureManager() {
    if (
        typeof window === 'undefined' ||
        !window.maintenanceStructureManager
    ) {
        return false;
    }

    if (
        window.maintenanceStructureManager.hasPlan?.('weekly_it')
    ) {
        return true;
    }

    window.maintenanceStructureManager.registerPlan({
        id: 'weekly_it',
        label: 'IT Equipment Maintenance Monitoring (Weekly)',

        getPlan: () => this.monitoringData,

        canManage: () => true,

        adapter: this.getStructureAdapter(),

        rerender: async () => {
            const host =
                document.getElementById('maintenance-form-display');

            if (!host) return false;

            host.innerHTML = this.renderForm();

            await new Promise(resolve =>
                window.requestAnimationFrame(resolve)
            );

            this.initialize();
            return true;
        }
    });

    return true;
},

getStorage() {
    const records = {};
    this.recordMemoryCache.forEach((value, key) => { records[key] = value; });
    return { lastWeekDate: '', records };
},
saveStorage() {
    return true;
},
getStoredRecord(weekDate) {
    return this.recordMemoryCache.get(String(weekDate || '').trim()) || null;
},
setStoredRecord(weekDate, formData, lastUpdated = new Date().toISOString()) {
    const period = String(weekDate || '').trim();
    if (!period) return;
    this.recordMemoryCache.set(period, {
        formData: JSON.parse(JSON.stringify(formData || {})),
        lastUpdated
    });
},
buildCloudPayload(weekDate, formData) {
    return {
        form_type: 'weekly_monitoring',
        role: 'shared',
        saved_by: window.currentUser?.name || 'User',
        period: weekDate,
        data: formData
    };
},
parseCloudRecord(record) {
    if (!record) return null;
    try {
        const formData = typeof record.data_json === 'string'
            ? JSON.parse(record.data_json)
            : (record.data || record.formData || null);
        if (!formData) return null;
        return {
            formData,
            lastUpdated: record.updated_at || record.updatedAt || new Date().toISOString()
        };
    } catch (error) {
        console.error('Failed to parse weekly monitoring cloud record:', error);
        return null;
    }
},
_extractWeeklyRecordData(record){
    if(!record||typeof record!=='object')return null;
    const raw=record.data;
    if(raw?.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))return raw.data;
    if(raw&&typeof raw==='object'&&!Array.isArray(raw))return raw;
    if(typeof record.data_json==='string'){
        try{
            const parsed=JSON.parse(record.data_json);
            if(parsed?.data&&typeof parsed.data==='object'&&!Array.isArray(parsed.data))return parsed.data;
            if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))return parsed;
        }catch(error){}
    }
    return null;
},

_weeklyRecordUpdatedAt(record){
    return String(
        record?.lastUpdated||
        record?.last_updated||
        record?.updatedAt||
        record?.updated_at||
        ''
    ).trim();
},

_weeklyRecordSavedBy(record,data=null){
    return String(
        record?.savedBy||
        record?.saved_by||
        record?.savedByName||
        record?.saved_by_name||
        data?.savedBy||
        data?.__record_meta?.savedBy||
        ''
    ).trim();
},

async getCloudRecord(weekDate) {
    const period=this.normalizeWeekPeriod(weekDate);
    if(!period)return null;

    const getter =
        typeof api !== 'undefined' && typeof api.getSilent === 'function'
            ? api.getSilent.bind(api)
            : (
                typeof api !== 'undefined' && typeof api.get === 'function'
                    ? api.get.bind(api)
                    : null
            );

    if(!getter){
        throw new Error('Weekly IT database API is unavailable.');
    }

    const recordId=['weekly_monitoring','shared',period].join(':');

    /*
     * PASS 132:
     * 1. Keep the original exact-record request.
     * 2. If the maintenance history does not resolve that logical ID,
     *    query the authoritative Weekly history for the same period.
     * 3. Select the newest effective exact-period record.
     */
    const exactParams=[
        `&formType=${encodeURIComponent('weekly_monitoring')}`,
        `&role=${encodeURIComponent('shared')}`,
        `&period=${encodeURIComponent(period)}`,
        `&recordId=${encodeURIComponent(recordId)}`,
        '&fresh=1',
        `&_=${Date.now()}`
    ].join('');

    const exact=await getter('getMaintenanceForm',exactParams);

    if(exact?.success&&exact?.found&&exact?.data){
        const data=this._extractWeeklyRecordData(exact)||(
            exact.data&&typeof exact.data==='object'&&!Array.isArray(exact.data)
                ?exact.data
                :null
        );

        if(data){
            return{
                formData:data,
                lastUpdated:this._weeklyRecordUpdatedAt(exact)||new Date().toISOString(),
                savedBy:this._weeklyRecordSavedBy(exact,data),
                source:'exact'
            };
        }
    }

    const listParams=[
        `&formType=${encodeURIComponent('weekly_monitoring')}`,
        `&role=${encodeURIComponent('shared')}`,
        `&periodPrefix=${encodeURIComponent(period)}`,
        '&fresh=1',
        `&_=${Date.now()}`
    ].join('');

    const history=await getter('getMaintenanceForms',listParams);

    if(history?.success&&Array.isArray(history.records)){
        const candidates=history.records
            .filter(record=>{
                const formType=String(record?.formType||record?.form_type||'').trim();
                const role=String(record?.role||'shared').trim().toLowerCase();
                const recordPeriod=String(record?.period||'').trim();
                return formType==='weekly_monitoring'&&role==='shared'&&recordPeriod===period;
            })
            .map(record=>({
                record,
                data:this._extractWeeklyRecordData(record),
                updatedAt:this._weeklyRecordUpdatedAt(record)
            }))
            .filter(item=>item.data)
            .sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));

        if(candidates.length){
            const selected=candidates[0];
            return{
                formData:selected.data,
                lastUpdated:selected.updatedAt||new Date().toISOString(),
                savedBy:this._weeklyRecordSavedBy(selected.record,selected.data),
                source:'authoritative-history'
            };
        }
    }

    if(exact?.success&&!exact?.found){
        return null;
    }

    if(history?.success){
        return null;
    }

    throw new Error(
        exact?.error||
        exact?.message||
        history?.error||
        history?.message||
        'Unable to load Weekly IT record.'
    );
},

getLocalISODate(date = new Date()) {
    const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return localDate.toISOString().split('T')[0];
},
normalizeWeekPeriod(value) {
    const raw = String(value || '').trim();
    let date = null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const [year, month, day] = raw.split('-').map(Number);
        date = new Date(year, month - 1, day);
    } else if (value instanceof Date && !Number.isNaN(value.getTime())) {
        date = new Date(value.getFullYear(), value.getMonth(), value.getDate());
    } else {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
            date = new Date(
                parsed.getFullYear(),
                parsed.getMonth(),
                parsed.getDate()
            );
        }
    }

    if (!date || Number.isNaN(date.getTime())) {
        date = new Date();
        date = new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
        );
    }

    const day = date.getDay();
    const offsetToMonday = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + offsetToMonday);

    return this.getLocalISODate(date);
},
getDefaultWeekDate() {
    return this.normalizeWeekPeriod(
        this.getStorage().lastWeekDate ||
        this.getLocalISODate()
    );
},
renderHeaderCells() {
    return this.checkboxColumns.map(column => `<th class="border p-1" style="width: 48px;">${column.label}</th>`).join('');
},
normalizeStatusValue(value) {
    if (value === true) return 'checked';
    if (value === false || value === null || value === undefined) return '';
    const normalized = String(value).trim().toLowerCase();
    if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) return 'checked';
    if (['x', 'no', 'not inspected', 'not monitored'].includes(normalized)) return 'x';
    return '';
},
statusSymbol(value) {
    const normalized = this.normalizeStatusValue(value);
    if (normalized === 'checked') return '✓';
    if (normalized === 'x') return 'X';
    return '';
},
normalizeCpValue(value) {
    if (value === true) return 'U';
    const normalized = String(value || '').trim().toUpperCase();
    return normalized === 'U' || normalized === 'I' ? normalized : '';
},
getBulkStatusGroup(item) {
    const component = String(item?.component || '').trim().toUpperCase();
    const specific = String(item?.specific || '').trim().toUpperCase();
    const article = String(
        this.monitoringData.find(section =>
            Array.isArray(section.items) &&
            section.items.some(candidate => candidate.id === item?.id)
        )?.article || ''
    ).trim().toUpperCase();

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

    if (article === 'DATA BACK UP') {
        return {
            key: 'data_backup',
            label: 'Data Backup'
        };
    }

    return null;
},

ensureCheckAllDialog() {
    let dialog = document.getElementById('weekly-check-all-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'weekly-check-all-dialog';
    dialog.className = 'weekly-check-all-dialog';
    dialog.innerHTML = `
        <form method="dialog" class="weekly-check-all-panel">
            <div class="weekly-check-all-icon" aria-hidden="true">
                <i class="fa-solid fa-check-double"></i>
            </div>
            <div class="weekly-check-all-content">
                <h3>Check this maintenance section?</h3>
                <p id="weekly-check-all-message">
                    Do you want to check all applicable columns in this maintenance section?
                </p>
                <div class="weekly-check-all-actions">
                    <button type="button"
                            class="weekly-check-all-no"
                            data-weekly-check-all="no">
                        No, Check Only This
                    </button>
                    <button type="button"
                            class="weekly-check-all-yes"
                            data-weekly-check-all="yes">
                        Yes, Check All
                    </button>
                </div>
            </div>
        </form>
    `;

    document.body.appendChild(dialog);
    return dialog;
},

askCheckAllConfirmation(sectionLabel) {
    const dialog = this.ensureCheckAllDialog();
    const message = dialog.querySelector('#weekly-check-all-message');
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
            const button = event.target.closest('[data-weekly-check-all]');
            if (!button) return;
            finish(button.dataset.weeklyCheckAll === 'yes');
        };

        const handleCancel = (event) => {
            event.preventDefault();
            finish(false);
        };

        dialog.addEventListener('click', handleClick);
        dialog.addEventListener('cancel', handleCancel);
        dialog.showModal();
    });
},

getEditableStatusCellsInGroup(groupKey) {
    if (!groupKey) return [];
    return Array.from(
        document.querySelectorAll(
            `#admin-monitoring-table .weekly-status-cell.weekly-status-editable[data-weekly-bulk-group="${groupKey}"]`
        )
    );
},

checkAllStatusCellsInGroup(groupKey) {
    if (!groupKey) return 0;

    const cells = this.getEditableStatusCellsInGroup(groupKey);
    let changed = 0;

    this.bulkStatusChangeInProgress = true;
    try {
        cells.forEach((cell) => {
            const input = cell.querySelector('.weekly-status-value');
            if (!input) return;

            // Preserve existing X values. Bulk selection fills blank cells only.
            const current = this.normalizeStatusValue(input.value);
            if (current !== '') return;

            input.value = 'checked';
            this.syncStatusCell(cell);
            changed += 1;
        });
    } finally {
        this.bulkStatusChangeInProgress = false;
    }

    return changed;
},

renderStatusCell(itemId, column, editable, bulkGroup = null) {
    const modeClass = editable ? 'weekly-status-editable' : 'weekly-status-locked';
    const click = editable ? `onclick="weeklyMonitoringAdmin.cycleStatus(this)"` : '';
    const title = editable ? 'Click to cycle: blank → ✓ → X → blank' : '';
    const bulkGroupAttr = bulkGroup?.key
        ? `data-weekly-bulk-group="${bulkGroup.key}" data-weekly-bulk-label="${bulkGroup.label}"`
        : '';
    return `
        <td class="checkbox-cell weekly-status-cell ${modeClass}" ${click} ${bulkGroupAttr} title="${title}">
            <input type="hidden"
                   class="${column.cssClass} weekly-status-value"
                   data-item="${itemId}"
                   value="">
            <span class="cell-checkmark weekly-status-symbol" aria-hidden="true"></span>
        </td>
    `;
},
renderCpCell(itemId, column) {
    return `
        <td class="checkbox-cell weekly-cp-cell"
            style="background:#eff6ff;cursor:pointer;user-select:none;"
            onclick="weeklyMonitoringAdmin.cycleCp(this)"
            title="Click to mark CP as U (User); click again to clear">
            <input type="hidden"
                   class="${column.cssClass} weekly-cp-value"
                   data-item="${itemId}"
                   value="">
            <span class="weekly-cp-symbol"
                  style="display:inline-flex;min-width:18px;min-height:18px;align-items:center;justify-content:center;font-weight:700;color:#1d4ed8;"
                  aria-hidden="true"></span>
        </td>
    `;
},
renderCpReadonlyCell(itemId,column){return `<td class="checkbox-cell weekly-cp-cell weekly-cp-locked" style="background:#f8fafc;cursor:not-allowed;user-select:none;" title="User cannot edit this item"><input type="hidden" class="${column.cssClass} weekly-cp-value" data-item="${itemId}" value=""><span class="weekly-cp-symbol" style="display:inline-flex;min-width:18px;min-height:18px;align-items:center;justify-content:center;font-weight:700;color:#64748b;" aria-hidden="true"></span></td>`;},
cycleCp(cell) {
    if (!cell || cell.classList.contains('weekly-cp-locked')) return;
    const input = cell.querySelector('.weekly-cp-value');
    if (!input) return;

    const current = this.normalizeCpValue(input.value);
    const next =
        current === ''
            ? 'U'
            : (
                current === 'U'
                    ? 'I'
                    : ''
            );

    input.value = next;
    this.syncCpCell(cell);
    this.scheduleAutoSave(this.collectFormData());
},
syncCpCell(cell) {
    if (!cell) return;
    const input = cell.querySelector('.weekly-cp-value');
    const symbol = cell.querySelector('.weekly-cp-symbol');
    const value = this.normalizeCpValue(input?.value || '');
    if (input) input.value = value;
    if (symbol) symbol.textContent = value;
    cell.classList.toggle('is-filled', Boolean(value));
},
syncAllCpCells() {
    document.querySelectorAll('#admin-monitoring-table .weekly-cp-cell')
        .forEach(cell => this.syncCpCell(cell));
},
isUserEditableItem(item){return !!item;},
getFrequencyCodeFromColumn(column){
    const map={freq_d:'d',freq_w:'w',freq_m:'m',freq_q:'q',freq_s:'s',freq_a:'a'};
    return map[column?.key]||'';
},
getAnchorDate(){
    const raw=String(document.getElementById('admin-week-date')?.value||this.getDefaultWeekDate()||'').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:this.getLocalISODate();
},
getFrequencyAnchorDate(){
    const anchor = this.getAnchorDate();
    const selectedDay = document.getElementById('admin-week-date')?.dataset.frequencyDate;
    if (selectedDay && this.normalizeWeekPeriod(selectedDay) === anchor) return selectedDay;
    const today = this.getLocalISODate();
    return this.normalizeWeekPeriod(today) === anchor ? today : anchor;
},
getFrequencyPeriods(freq, anchorDate = this.getFrequencyAnchorDate()) {
    const periodEnd = freq !== 'w' && freq !== 'a';
    return window.maintenanceCloud.getITPlanFrequencyItems(freq, anchorDate, { periodEnd })
        .map(item => ({ ...item, short: item.label, sub: item.subLabel }));
},
getFrequencyPeriodStatus(itemId,freq,periodKey){
    const period = this.normalizeWeekPeriod(this.getAnchorDate());
    const pending = window.maintenanceCloud.getPendingWeeklyFrequencyStatus(period, itemId, freq, periodKey);
    const current = this.frequencyPeriodState?.[itemId]?.[freq];
    const legacyKey = freq === 's' ? periodKey.replace(/-S([12])$/, '-H$1') : periodKey;
    return this.normalizeStatusValue(pending ?? this.frequencyHistory?.[itemId]?.[freq]?.[periodKey] ??
        current?.[periodKey] ?? current?.[legacyKey]);
},
setFrequencyPeriodStatus(itemId,freq,periodKey,status){
    this.frequencyPeriodState=this.frequencyPeriodState&&typeof this.frequencyPeriodState==='object'?this.frequencyPeriodState:{};
    this.frequencyPeriodState[itemId]=this.frequencyPeriodState[itemId]||{};
    this.frequencyPeriodState[itemId][freq]=this.frequencyPeriodState[itemId][freq]||{};
    const normalized=this.normalizeStatusValue(status);
    if (freq === 's') delete this.frequencyPeriodState[itemId][freq][periodKey.replace(/-S([12])$/, '-H$1')];
    this.frequencyPeriodState[itemId][freq][periodKey] = normalized;
},
getFrequencySummary(itemId,freq){
    const periods=this.getFrequencyPeriods(freq);
    let required=0,completed=0,failed=0,pending=0,upcoming=0;
    periods.forEach(period=>{
        if(period.locked)return;
        if(!period.due){upcoming+=1;return;}
        required+=1;
        const status=this.getFrequencyPeriodStatus(itemId,freq,period.key);
        if(status==='checked')completed+=1;
        else if(status==='x')failed+=1;
        else pending+=1;
    });
    return {required,completed,failed,pending,upcoming,percent:required?Math.round(completed/required*100):0};
},
frequencySummaryTone(summary){
    if(!summary?.required)return 'weekly-progress-neutral';
    if(summary.failed>0)return 'weekly-progress-danger';
    if(summary.pending>0)return 'weekly-progress-warning';
    return 'weekly-progress-success';
},
renderFrequencySummaryCell(item,column,editable){
    const freq=this.getFrequencyCodeFromColumn(column);
    const summary=this.getFrequencySummary(item.id,freq);
    return `<td class="checkbox-cell weekly-frequency-summary-cell"><button type="button" class="weekly-progress-button ${this.frequencySummaryTone(summary)}" data-weekly-progress-item="${item.id}" data-weekly-progress-freq="${freq}" data-weekly-progress-editable="${editable?'1':'0'}" onclick="weeklyMonitoringAdmin.openFrequencyDrilldown('${item.id}','${freq}',${editable?'true':'false'})"><span class="weekly-progress-code">${column.label}</span><span class="weekly-progress-count">${summary.required?`${summary.completed}/${summary.required}`:'0/0'}</span><span class="weekly-progress-percent">${summary.required?`${summary.percent}%`:'No due'}</span></button></td>`;
},
renderColumnCell(item,column,editable){
    if(column.type==='cp')return editable?this.renderCpCell(item.id,column):this.renderCpReadonlyCell(item.id,column);
    return this.renderFrequencySummaryCell(item,column,editable&&column.editable);
},
updateFrequencySummaryButtons(){
    document.querySelectorAll('[data-weekly-progress-item][data-weekly-progress-freq]').forEach(button=>{
        const summary=this.getFrequencySummary(String(button.dataset.weeklyProgressItem||''),String(button.dataset.weeklyProgressFreq||''));
        button.classList.remove('weekly-progress-neutral','weekly-progress-success','weekly-progress-warning','weekly-progress-danger');
        button.classList.add(this.frequencySummaryTone(summary));
        const count=button.querySelector('.weekly-progress-count'),percent=button.querySelector('.weekly-progress-percent');
        if(count)count.textContent=summary.required?`${summary.completed}/${summary.required}`:'0/0';
        if(percent)percent.textContent=summary.required?`${summary.percent}%`:'No due';
    });
},
ensureFrequencyDialog(){
    let dialog=document.getElementById('weekly-frequency-drilldown-dialog');
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.id='weekly-frequency-drilldown-dialog';
    dialog.className='weekly-frequency-drilldown-dialog';
    dialog.innerHTML=`<div class="weekly-frequency-panel"><div class="weekly-frequency-header"><div><p class="weekly-frequency-eyebrow">MAINTENANCE PERIOD DETAIL</p><h3 id="weekly-frequency-title">Frequency Monitoring</h3><p id="weekly-frequency-subtitle"></p></div><button type="button" class="weekly-frequency-close" onclick="weeklyMonitoringAdmin.closeFrequencyDrilldown()" aria-label="Close">×</button></div><div id="weekly-frequency-summary" class="weekly-frequency-summary"></div><div id="weekly-frequency-grid" class="weekly-frequency-grid"></div><div class="weekly-frequency-legend"><span><b>✓</b> Completed</span><span><b>X</b> Not accomplished</span><span><b>—</b> Pending / Upcoming</span><span><b>—</b> Not applicable</span><span class="weekly-frequency-note">Future periods may be encoded in advance but are excluded from compliance until due.</span></div></div>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel',event=>{event.preventDefault();this.closeFrequencyDrilldown();});
    return dialog;
},
findItem(itemId){
    for(const section of this.monitoringData){const item=section.items.find(candidate=>candidate.id===itemId);if(item)return {...item,article:section.article};}
    return null;
},
renderFrequencyDialog(itemId,freq,editable){
    const dialog=this.ensureFrequencyDialog(),item=this.findItem(itemId)||{},periods=this.getFrequencyPeriods(freq),summary=this.getFrequencySummary(itemId,freq);
    const historyState = document.getElementById('admin-week-date')?.dataset.weeklyHistory;
    const loading = !historyState || historyState === 'loading';
    dialog.dataset.frequencyRow = itemId;
    dialog.dataset.frequencyCode = freq;
    dialog.dataset.frequencyEditable = editable ? '1' : '0';
    const labels={d:'Daily',w:'Weekly',m:'Monthly',q:'Quarterly',s:'Semi-Annual',a:'Annual'};
    const title=dialog.querySelector('#weekly-frequency-title'),subtitle=dialog.querySelector('#weekly-frequency-subtitle'),summaryHost=dialog.querySelector('#weekly-frequency-summary'),grid=dialog.querySelector('#weekly-frequency-grid');
    if(title)title.textContent=`${labels[freq]||freq.toUpperCase()} · ${item.specific||item.component||item.article||'Monitoring'}`;
    if(subtitle)subtitle.textContent=item.task||'';
    if(summaryHost)summaryHost.innerHTML=`<div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div><div><span>Compliance</span><strong>${summary.percent}%</strong></div><div><span>Pending</span><strong>${summary.pending}</strong></div><div><span>Exceptions</span><strong>${summary.failed}</strong></div>`;
    if(grid)grid.innerHTML=periods.map(period=>{
        const status=this.getFrequencyPeriodStatus(itemId,freq,period.key),isFuture=!period.due;
        let tone='is-pending',symbol='—',label=isFuture?'Upcoming':'Pending';
        if(period.locked){tone='is-locked';label='Not applicable';}
        else if(status==='checked'){tone='is-checked';symbol='✓';label=isFuture?'Completed · Advance':'Completed';}
        else if(status==='x'){tone='is-x';symbol='X';label=isFuture?'Not accomplished · Advance':'Not accomplished';}
        else if(isFuture)tone='is-upcoming';
        if (loading && !period.locked) label = 'Loading…';
        const canEdit = editable && !period.locked && !loading;
        return `<button type="button" class="weekly-frequency-period ${tone}" data-weekly-period-item="${itemId}" data-weekly-period-freq="${freq}" data-weekly-period-key="${period.key}" data-weekly-period-editable="${canEdit?'1':'0'}" ${canEdit?`onclick="weeklyMonitoringAdmin.cycleFrequencyPeriod(this)"`:'disabled'}><span class="weekly-frequency-period-code">${period.short}</span><span class="weekly-frequency-period-sub">${period.sub||''}</span><span class="weekly-frequency-period-symbol">${symbol}</span><span class="weekly-frequency-period-label">${label}</span></button>`;
    }).join('');
},
openFrequencyDrilldown(itemId,freq,editable=false){
    const dialog=this.ensureFrequencyDialog();
    this.renderFrequencyDialog(itemId,freq,!!editable);
    if(!dialog.open)dialog.showModal();
},
closeFrequencyDrilldown(){
    const dialog=document.getElementById('weekly-frequency-drilldown-dialog');
    if(dialog?.open)dialog.close();
},
cycleFrequencyPeriod(button){
    return window.maintenanceCloud.cycleWeeklyFrequencyPeriod(this, button, 'admin-week-date', 'admin-last-updated');
},

async cycleStatus(cell) {
    if (!cell || cell.classList.contains('weekly-status-locked')) return;
    const input = cell.querySelector('.weekly-status-value');
    if (!input) return;

    const current = this.normalizeStatusValue(input.value);

    /*
     * Offer Check All only on blank → ✓ for applicable groups.
     * Existing ✓ → X → blank behavior stays unchanged.
     */
    if (current === '' && !this.bulkStatusChangeInProgress) {
        const groupKey = String(cell.dataset.weeklyBulkGroup || '').trim();
        const groupLabel = String(cell.dataset.weeklyBulkLabel || '').trim();
        const groupCells = this.getEditableStatusCellsInGroup(groupKey);

        if (groupKey && groupCells.length > 1) {
            const checkAll = await this.askCheckAllConfirmation(
                groupLabel || 'this maintenance section'
            );

            if (checkAll) {
                const changed = this.checkAllStatusCellsInGroup(groupKey);
                if (changed > 0) this.scheduleAutoSave();
                return;
            }
        }
    }

    input.value = current === '' ? 'checked' : (current === 'checked' ? 'x' : '');
    this.syncStatusCell(cell);
    this.scheduleAutoSave();
},
syncStatusCell(cell) {
    if (!cell) return;
    const input = cell.querySelector('.weekly-status-value');
    const mark = cell.querySelector('.weekly-status-symbol');
    const status = this.normalizeStatusValue(input?.value || '');
    if (input) input.value = status;
    if (mark) {
        mark.textContent = this.statusSymbol(status);
        mark.classList.toggle('is-x', status === 'x');
    }
    cell.classList.toggle('is-checked', status === 'checked');
    cell.classList.toggle('is-x', status === 'x');
},
syncAllStatusCells() {
    document.querySelectorAll('#admin-monitoring-table .weekly-status-cell').forEach(cell => this.syncStatusCell(cell));
},
renderForm(){
    const weekDate=this.getDefaultWeekDate();
    return `
        <div class="weekly-maintenance-shell space-y-5">
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div class="min-w-0">
                        <div class="mb-1 flex flex-wrap items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                <i class="fa-solid fa-calendar-week"></i> Weekly Monitoring
                            </span>
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                                <i class="fa-solid fa-user-shield"></i> Admin / IT Focal
                            </span>
                            <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                                <i class="fa-solid fa-database"></i> Database Authoritative
                            </span>
                        </div>
                        <h3 class="text-lg font-bold text-slate-900">IT Equipment Maintenance Monitoring</h3>
                        <p class="mt-1 text-xs leading-5 text-slate-500">Weekly IT equipment maintenance monitoring. Admin / IT Focal may update status, record inspection results and remarks, and review frequency-period progress from the shared database.</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${
                            window.maintenanceStructureManager
                                ? window.maintenanceStructureManager.renderButtons('weekly_it')
                                : ''
                        }
                        <button type="button" onclick="weeklyMonitoringAdmin.printForm()" class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2">
                            <i class="fa-solid fa-print"></i> Print A4
                        </button>
                    </div>
                </div>
            </section>
            <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
                <div class="grid grid-cols-1 gap-3 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,400px)_1fr] md:items-center">
                    <label class="block">
                        <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Viewing Week Of</span>
                        <div class="relative">
                            <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                            <input type="date" id="admin-week-date" value="${weekDate}" onchange="this.dataset.frequencyDate=this.value; weeklyMonitoringAdmin.loadWeekData(this.value)" class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                        </div>
                    </label>
                    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>
                        <p id="admin-last-updated" class="mt-1 text-xs font-semibold text-slate-500">Select a week to view record</p>
                    </div>
                </div>
            </section>
            <section class="grid grid-cols-1 gap-3 lg:grid-cols-2 no-print">
                <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div class="flex items-start gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><i class="fa-solid fa-check-double"></i></div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Status Cycle</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500">Click an editable status cell to cycle <strong class="text-slate-700">blank → ✓ → X → blank</strong>. In D, Check All fills blank working days for this task in the displayed month through today. Other frequencies can check a section for one period.</p>
                        </div>
                    </div>
                </div>
                <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div class="flex items-start gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><i class="fa-solid fa-users-gear"></i></div>
                        <div>
                            <p class="text-xs font-bold text-slate-800">Concerned Person (CP)</p>
                            <p class="mt-1 text-xs leading-5 text-slate-500"><strong class="text-blue-700">U</strong> = User. All applicable Weekly IT maintenance rows remain editable.</p>
                        </div>
                    </div>
                </div>
            </section>
            <style>
                .weekly-check-all-dialog{
                    width:min(520px,calc(100vw - 32px));
                    max-width:520px;
                    border:0;
                    border-radius:18px;
                    padding:0;
                    overflow:hidden;
                    box-shadow:0 24px 70px rgba(15,23,42,.28)
                }
                .weekly-check-all-dialog::backdrop{
                    background:rgba(15,23,42,.55);
                    backdrop-filter:blur(2px)
                }
                .weekly-check-all-panel{
                    display:flex;
                    gap:16px;
                    margin:0;
                    padding:22px;
                    background:#fff
                }
                .weekly-check-all-icon{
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
                .weekly-check-all-content{min-width:0;flex:1}
                .weekly-check-all-content h3{
                    margin:0;
                    font-size:16px;
                    font-weight:800;
                    color:#0f172a
                }
                .weekly-check-all-content p{
                    margin:7px 0 0;
                    font-size:12px;
                    line-height:1.55;
                    color:#64748b
                }
                .weekly-check-all-actions{
                    display:flex;
                    justify-content:flex-end;
                    gap:8px;
                    margin-top:18px
                }
                .weekly-check-all-actions button{
                    min-height:38px;
                    border-radius:9px;
                    padding:0 14px;
                    font-size:11px;
                    font-weight:800;
                    cursor:pointer;
                    transition:background .15s ease,border-color .15s ease
                }
                .weekly-check-all-no{
                    border:1px solid #cbd5e1;
                    background:#fff;
                    color:#475569
                }
                .weekly-check-all-no:hover{background:#f8fafc}
                .weekly-check-all-yes{
                    border:1px solid #047857;
                    background:#047857;
                    color:#fff
                }
                .weekly-check-all-yes:hover{background:#065f46}
                @media(max-width:560px){
                    .weekly-check-all-panel{padding:18px}
                    .weekly-check-all-actions{flex-direction:column-reverse}
                    .weekly-check-all-actions button{width:100%}
                }
                .weekly-user-action-banner{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;border:1px solid #86efac;border-left:5px solid #16a34a;border-radius:14px;background:linear-gradient(90deg,#f0fdf4 0%,#ecfdf5 55%,#f8fafc 100%);padding:14px 16px;box-shadow:0 4px 14px rgba(22,163,74,.08)}
                .weekly-user-action-icon{display:flex;width:42px;height:42px;align-items:center;justify-content:center;border-radius:12px;background:#dcfce7;color:#15803d;font-size:17px}
                .weekly-user-action-eyebrow{margin:0;color:#15803d;font-size:9px;font-weight:900;letter-spacing:.09em;text-transform:uppercase}
                .weekly-user-action-banner h4{margin:2px 0 0;color:#14532d;font-size:14px;font-weight:900}
                .weekly-user-action-banner p:last-child{margin:3px 0 0;color:#4b5563;font-size:11px;line-height:1.45}
                .weekly-user-action-arrow{display:flex;width:34px;height:34px;align-items:center;justify-content:center;border-radius:999px;background:#16a34a;color:#fff;animation:weeklyUserActionBounce 1.7s ease-in-out infinite}
                @keyframes weeklyUserActionBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
                #admin-monitoring-table tr.weekly-user-action-row>td{background:#f0fdf4!important;border-top-color:#86efac!important;border-bottom-color:#86efac!important}
                #admin-monitoring-table tr.weekly-user-action-row:hover>td{background:#dcfce7!important}
                #admin-monitoring-table tr.weekly-user-action-row>td:first-child{box-shadow:inset 4px 0 0 #22c55e}
                #admin-monitoring-table tr.weekly-user-action-row .weekly-frequency-button{box-shadow:0 0 0 1px rgba(34,197,94,.16)}
                #admin-monitoring-table tr.weekly-user-action-row .weekly-cp-cell:not(.weekly-cp-locked){background:#ecfdf5!important}
                #admin-monitoring-table tr.weekly-user-action-row .admin-remarks{color:#14532d!important;font-weight:600}
                @media(max-width:640px){.weekly-user-action-banner{grid-template-columns:auto 1fr}.weekly-user-action-arrow{display:none}}
                @media print{#admin-monitoring-table tr.weekly-user-action-row>td{background:#fff!important;border-color:#000!important;box-shadow:none!important}#admin-monitoring-table tr.weekly-user-action-row .admin-remarks{color:#000!important;font-weight:400}}
                .weekly-progress-button{width:100%;min-height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border:1px solid #cbd5e1;border-radius:7px;padding:3px 2px;background:#f8fafc;cursor:pointer}.weekly-progress-button.weekly-progress-disabled{cursor:not-allowed;background:#f1f5f9!important;border-color:#cbd5e1!important;color:#94a3b8!important;box-shadow:none!important;opacity:.82}
                .weekly-progress-code{font-size:8px;font-weight:900;line-height:1}.weekly-progress-count{font-size:10px;font-weight:900;line-height:1.15}.weekly-progress-percent{font-size:7px;font-weight:800;line-height:1.1;text-transform:uppercase}
                .weekly-progress-neutral{background:#f8fafc;color:#64748b;border-color:#cbd5e1}.weekly-progress-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}.weekly-progress-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}.weekly-progress-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}
                .weekly-frequency-drilldown-dialog{width:min(1120px,calc(100vw - 28px));max-width:1120px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.32)}
                .weekly-frequency-drilldown-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
                .weekly-frequency-panel{background:#fff;max-height:min(88vh,900px);overflow:auto}
                .weekly-frequency-header{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid #dbeafe;background:#eff6ff}
                .weekly-frequency-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}.weekly-frequency-header h3{margin:4px 0 0;color:#0f172a;font-size:16px;font-weight:900}.weekly-frequency-header p:last-child{margin:4px 0 0;color:#64748b;font-size:11px}
                .weekly-frequency-close{width:34px;height:34px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#64748b;font-size:22px;cursor:pointer}
                .weekly-frequency-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 20px 0}.weekly-frequency-summary>div{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px}.weekly-frequency-summary span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase}.weekly-frequency-summary strong{display:block;margin-top:3px;color:#0f172a;font-size:17px;font-weight:900}
                .weekly-frequency-grid{display:grid;grid-template-columns:repeat(7,minmax(92px,1fr));gap:8px;padding:14px 20px 18px}.weekly-frequency-period{min-height:108px;border:1px solid #e2e8f0;border-radius:11px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;background:#fff}.weekly-frequency-period[data-weekly-period-editable="1"]{cursor:pointer}
                .weekly-frequency-period-code{font-size:11px;font-weight:900}.weekly-frequency-period-sub{margin-top:1px;font-size:8px;opacity:.7}.weekly-frequency-period-symbol{margin-top:12px;font-size:23px;font-weight:900}.weekly-frequency-period-label{margin-top:auto;font-size:7px;font-weight:900;text-transform:uppercase;text-align:center}
                .weekly-frequency-period.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}.weekly-frequency-period.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}.weekly-frequency-period.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}.weekly-frequency-period.is-locked,.weekly-frequency-period.is-upcoming{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}
                .weekly-frequency-legend{display:flex;flex-wrap:wrap;gap:14px;padding:0 20px 18px;color:#64748b;font-size:9px;font-weight:700}.weekly-frequency-note{display:block;width:100%;margin-top:4px;color:#64748b;font-size:10px}
                @media(max-width:900px){.weekly-frequency-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.weekly-frequency-grid{grid-template-columns:repeat(4,minmax(84px,1fr))}}@media(max-width:560px){.weekly-frequency-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.weekly-frequency-summary{grid-template-columns:1fr 1fr}}
                .weekly-maintenance-shell [data-weekly-fit-host]{overflow-x:auto;overflow-y:hidden}
                .weekly-monitoring-table{min-width:1280px;table-layout:fixed;border-collapse:collapse}
                .weekly-monitoring-table th,.weekly-monitoring-table td{border-color:#cbd5e1!important}
                .weekly-monitoring-table thead th{background:#f8fafc!important;color:#475569;font-weight:800;letter-spacing:.035em}
                .weekly-monitoring-table tbody tr:hover>td{background-color:#f8fafc}
                #admin-monitoring-table td[rowspan]{vertical-align:top;padding-top:10px}
                #admin-monitoring-table .checkbox-cell{position:relative;text-align:center;vertical-align:middle;user-select:none}
                #admin-monitoring-table .weekly-status-cell.weekly-status-editable{cursor:pointer}
                #admin-monitoring-table .weekly-status-cell.weekly-status-editable:hover{background:#eff6ff;box-shadow:inset 0 0 0 1px #bfdbfe}
                #admin-monitoring-table .weekly-status-cell.weekly-status-locked{cursor:not-allowed;background:#f8fafc;opacity:.72}
                #admin-monitoring-table .weekly-cp-locked{cursor:not-allowed!important;background:#f8fafc!important;opacity:.72}
                #admin-monitoring-table .weekly-status-value{display:none!important}
                #admin-monitoring-table .weekly-status-symbol{display:inline-flex;min-width:20px;min-height:20px;align-items:center;justify-content:center;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1;font-weight:800;color:#047857}
                #admin-monitoring-table .weekly-status-symbol.is-x{font-size:16px;color:#b91c1c}
                #admin-monitoring-table .weekly-status-cell.is-checked{background:#ecfdf5!important}
                #admin-monitoring-table .weekly-status-cell.is-x{background:#fef2f2!important}
                #admin-monitoring-table .weekly-cp-cell{padding:0!important}
                #admin-monitoring-table .weekly-cp-cell:not(.weekly-cp-locked):hover{background:#dbeafe!important}
                #admin-monitoring-table .remarks-cell{padding:0!important;vertical-align:top}
                #admin-monitoring-table .remarks-cell .admin-remarks{width:100%;min-height:100%;height:100%;display:block;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:10px 8px;font:inherit;color:inherit;cursor:text;white-space:pre-wrap;overflow-wrap:anywhere}
                #admin-monitoring-table .remarks-cell .admin-remarks:empty::before{content:attr(data-placeholder);color:#94a3b8;pointer-events:none}
                #admin-monitoring-table .remarks-cell .admin-remarks:focus{box-shadow:inset 0 0 0 2px #bfdbfe!important;background:#eff6ff!important}
                .weekly-signature-input{transition:background-color .15s ease,box-shadow .15s ease}
                .weekly-signature-input:hover{background:#f8fafc!important}
                .weekly-signature-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
                @media(max-width:899px){.weekly-monitoring-table{min-width:1280px}}
                @media print{
                    .monitoring-table thead{display:table-header-group}
                    .monitoring-header{padding-top:2mm!important}
                    #admin-monitoring-table .checkbox-cell{background:#fff!important}
                    #admin-monitoring-table .weekly-status-symbol{font-size:17px!important;color:#000!important}
                }
            </style>
            <section class="weekly-user-action-banner no-print">
                <div class="weekly-user-action-icon"><i class="fa-solid fa-computer-mouse"></i></div>
                <div>
                    <p class="weekly-user-action-eyebrow">YOUR ACTION AREA</p>
                    <h4>Peripheral Devices</h4>
                    <p>Peripheral Devices are highlighted below for quick reference. All applicable IT maintenance task rows remain editable and save to the shared database.</p>
                </div>
                <div class="weekly-user-action-arrow"><i class="fa-solid fa-arrow-down"></i></div>
            </section>
            <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-weekly-fit-host>
                <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p class="text-xs font-bold text-slate-800">Weekly Monitoring Worksheet</p>
                        <p class="mt-0.5 text-[11px] text-slate-500">Select a percentage for monitoring details and CP assignments.</p>
                    </div>
                    <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400"><i class="fa-solid fa-table-columns"></i> Shared official form</div>
                </div>
                <div id="weekly-monitoring-user-print-area" class="printable-area bg-white text-black font-sans text-[11px] leading-tight">
                    <div class="monitoring-header px-4 pb-4 pt-6 text-center">
                        <p class="text-xs text-slate-600">Republic of the Philippines</p>
                        <p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION SKILLS DEVELOPMENT AUTHORITY</p>
                        <p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>
                        <p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>
                        <h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">IT EQUIPMENT MAINTENANCE MONITORING (WEEKLY)</h2>
                        <div class="mt-2 text-[10px] font-bold uppercase tracking-wide text-violet-600 no-print"><i class="fa-solid fa-user-check mr-1"></i> USER MONITORING MODE</div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="weekly-monitoring-table monitoring-table w-full border-collapse border border-slate-300 bg-white" id="admin-monitoring-table">
                            <thead>
                                <tr class="text-center text-[10px] font-bold uppercase">
                                    <th class="border p-2 w-24" rowspan="2">Articles</th>
                                    <th class="border p-2" colspan="2">Component</th>
                                    <th class="border p-2 w-[320px]" rowspan="2">Task</th>
                                    <th class="border p-2" colspan="10">Frequency / Concerned Person (CP)</th>
                                    <th class="border p-2 w-20" rowspan="2">Inspected</th>
                                    <th class="border p-2 w-44" rowspan="2">Remarks</th>
                                </tr>
                                <tr class="text-center text-[10px] font-bold uppercase">
                                    <th class="border p-1 w-36">General</th>
                                    <th class="border p-1 w-36">Specific</th>
                                    ${this.renderHeaderCells()}
                                </tr>
                            </thead>
                            <tbody>${this.generateTableRows()}</tbody>
                        </table>
                    </div>
                    <div class="signature-section grid grid-cols-1 gap-10 px-8 pb-8 pt-10 sm:grid-cols-2">
                        <div class="signature-block text-center">
                            <p class="mb-6 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>
                            <input type="text" id="admin-prepared-by" value="Laurence R. Arimado" oninput="weeklyMonitoringAdmin.scheduleAutoSave()" class="weekly-signature-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase text-slate-800 outline-none">
                            <p class="mt-1 text-[10px] italic text-slate-500">IT Focal</p>
                        </div>
                        <div class="signature-block text-center">
                            <p class="mb-6 text-left text-[10px] font-semibold text-slate-600">Approved By:</p>
                            <input type="text" id="admin-approved-by" value="MARIA BELLBA B. ATIENZA" oninput="weeklyMonitoringAdmin.scheduleAutoSave()" class="weekly-signature-input w-full border-0 border-b border-slate-500 bg-transparent pb-1 text-center text-xs font-bold uppercase text-slate-800 outline-none">
                            <p class="mt-1 text-[10px] italic text-slate-500">Supervising TESDS</p>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    `;
},
generateTableRows() {
    let html = '';
    this.monitoringData
        .filter(section => section?.__deleted !== true)
        .forEach(section => {
        const visibleItems = (section.items || []).filter(item => item?.__deleted !== true);
        if (!visibleItems.length) return;
        const articleRowspan = visibleItems.length;
        // Group consecutive rows by Component, then by Specific.
        // This creates the same merged-cell layout as the Excel sheet:
        // one component name spans all of its specific/task rows.
        const componentGroups = [];
        let currentComponent = null;
        visibleItems.forEach(item => {
            const componentKey = item.component || '';
            if (!currentComponent || currentComponent.component !== componentKey) {
                currentComponent = {
                    component: componentKey,
                    items: []
                };
                componentGroups.push(currentComponent);
            }
            currentComponent.items.push(item);
        });
        let articleRendered = false;
        componentGroups.forEach(componentGroup => {
            const specificGroups = [];
            let currentSpecific = null;
            componentGroup.items.forEach(item => {
                const specificKey = item.specific || '';
                if (!currentSpecific || currentSpecific.specific !== specificKey) {
                    currentSpecific = {
                        specific: specificKey,
                        items: []
                    };
                    specificGroups.push(currentSpecific);
                }
                currentSpecific.items.push(item);
            });
            let componentRendered = false;
            specificGroups.forEach(specificGroup => {
                let specificRendered = false;
                specificGroup.items.forEach(item => {
                    const userEditable=this.isUserEditableItem(item);
                    const isPeripheralDevice=String(item?.component||'').trim().toUpperCase()==='PERIPHERAL DEVICES';
                    html += `<tr class="${isPeripheralDevice?'weekly-user-action-row':''}">`;
                    if (!articleRendered) {
                        html += `<td class="border p-2 font-bold align-top" rowspan="${articleRowspan}">${section.article}</td>`;
                        articleRendered = true;
                    }
                    if (!componentRendered) {
                        html += `<td class="border p-2 text-xs align-top font-bold" rowspan="${componentGroup.items.length}">${componentGroup.component}</td>`;
                        componentRendered = true;
                    }
                    if (!specificRendered) {
                        html += `<td class="border p-2 text-xs align-top" rowspan="${specificGroup.items.length}">${specificGroup.specific}</td>`;
                        specificRendered = true;
                    }
                    html += `
                        <td class="border p-2 text-xs align-top">${item.task}</td>
                        ${this.checkboxColumns.map(column=>this.renderColumnCell(item,column,userEditable)).join('')}
                        <td class="border text-center checkbox-cell weekly-status-cell weekly-status-locked">
                            <input type="hidden" class="admin-inspected weekly-status-value" data-item="${item.id}" value="">
                            <span class="cell-checkmark weekly-status-symbol" aria-hidden="true"></span>
                        </td>
                        <td class="border remarks-cell ${userEditable?'':'bg-slate-50'}"><div class="admin-remarks" data-item="${item.id}" contenteditable="${userEditable?'true':'false'}" role="textbox" aria-label="Remarks for ${item.task}" data-placeholder="${userEditable?'Enter remarks...':''}" style="${userEditable?'':'cursor:not-allowed;color:#94a3b8;'}"></div></td>
                    </tr>`;
                });
            });
        });
    });
    return html;
},
scheduleAutoSave(snapshot = null) {
    const weekDate=this.normalizeWeekPeriod(
        document.getElementById('admin-week-date')?.value ||
        this.getDefaultWeekDate?.() ||
        ''
    );
    if(!weekDate)return{success:false,scheduled:false,error:'Weekly period is unavailable.'};

    const latest=JSON.parse(JSON.stringify(snapshot||this.collectFormData()));
    api.scheduleMaintenanceAutosave("weekly_monitoring", weekDate, async()=>{
        latest.weekDate=weekDate;
        latest.period=weekDate;

        const savedBy=String(
            window.currentUser?.name||
            window.currentUser?.fullName||
            window.currentUser?.displayName||
            'User'
        ).trim();
        const savedAt=new Date().toISOString();
        latest.savedBy=savedBy;
        latest.__record_meta={
            ...(latest.__record_meta&&typeof latest.__record_meta==='object'?latest.__record_meta:{}),
            savedBy,
            savedAt
        };

        const status=document.getElementById('admin-last-updated');
        if(status){
            status.textContent='Saving to Weekly IT database...';
            status.style.color='#64748b';
        }

        try{
            if(typeof api==='undefined'||typeof api.post!=='function'){
                throw new Error('Weekly IT database API is unavailable.');
            }
            const result=await api.post('saveMaintenanceForm',{
                form_type:'weekly_monitoring',
                formType:'weekly_monitoring',
                form_name:'Weekly IT Monitoring',
                formName:'Weekly IT Monitoring',
                role:'shared',
                period:weekDate,
                recordId:['weekly_monitoring','shared',weekDate].join(':'),
                saved_by:savedBy,
                savedBy,
                maintenanceEditSource: "editor",
                data:latest
            });
            if(!result?.success)throw new Error(result?.error||result?.message||'Database save failed.');
            const finalSavedAt=result.lastUpdated||result.updated_at||result.updatedAt||savedAt;
            this.setStoredRecord(weekDate,latest,finalSavedAt);
            if (this.normalizeWeekPeriod(this.getAnchorDate()) !== weekDate ||
                api.hasLaterMaintenanceEditorSave("weekly_monitoring", weekDate)) return;
            this.hasLoadedRecord=true;
            if(status){
                status.textContent=`Saved to database · ${new Date(finalSavedAt).toLocaleString()}`;
                status.style.color='#10b981';
            }
            window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
                detail:{formType:'weekly_monitoring',period:weekDate,source:'weekly-user-save'}
            }));
        }catch(error){
            console.error('Weekly IT Monitoring database save failed:',error);
            if(status){
                status.textContent=error?.message||'Database save failed';
                status.style.color='#ef4444';
            }
        }
    },300);

    return{success:true,scheduled:true,mode:'spreadsheet-auto-save',delayMs:300};
},
collectFormData() {
    const items = [];
    const activePeriod=document.getElementById('admin-week-date')?.value||this.getDefaultWeekDate();
    const priorItems=new Map((this.getStoredRecord(activePeriod)?.formData?.items||[])
        .map(item=>[item.id,item]));
    this.monitoringData.forEach(section => {
        section.items.forEach(item=>{
            if(item?.__deleted===true||section?.__deleted===true||item?.__structurePlaceholder===true){
                if(priorItems.has(item.id))items.push(priorItems.get(item.id));
                return;
            }
            const editable=this.isUserEditableItem(item);const rowData={id:item.id};
            this.checkboxColumns.forEach(column=>{const field=document.querySelector(`.${column.cssClass}[data-item="${item.id}"]`);rowData[column.key]=editable?(column.type==='cp'?this.normalizeCpValue(field?.value||''):this.normalizeStatusValue(field?.value||'')):'';});
            rowData.inspected=this.normalizeStatusValue(document.querySelector(`.admin-inspected[data-item="${CSS.escape(item.id)}"]`)?.value??priorItems.get(item.id)?.inspected);
            rowData.remarks=editable?String(document.querySelector(`.admin-remarks[data-item="${item.id}"]`)?.textContent||'').trim():'';items.push(rowData);
        });
    });
    const weekDate = this.normalizeWeekPeriod(
        document.getElementById('admin-week-date')?.value ||
        this.getDefaultWeekDate?.() ||
        ''
    );

    return {
        weekDate,
        period: weekDate,
        prepared_by: document.getElementById('admin-prepared-by')?.value || '',
        approved_by: document.getElementById('admin-approved-by')?.value || '',
        items,
        __frequencyPeriods: JSON.parse(JSON.stringify(this.frequencyPeriodState || {})),
        savedBy: window.currentUser?.name || 'Admin / IT Focal'
    };
},
async mountForPortal(options = {}) {
    const host = (
        options.host instanceof HTMLElement
            ? options.host
            : (
                typeof options.host === 'string' && options.host.trim()
                    ? document.querySelector(options.host.trim())
                    : document.getElementById('maintenance-form-display')
            )
    );

    if (!host) {
        return {
            success: false,
            error: 'Admin Weekly IT maintenance host was not found.'
        };
    }

    host.innerHTML = this.renderForm();

    await new Promise(resolve =>
        window.requestAnimationFrame(resolve)
    );

    this.syncAllStatusCells();
    this.syncAllCpCells();
    this.updateFrequencySummaryButtons();

    const period = this.normalizeWeekPeriod(
        options.period ||
        document.getElementById('admin-week-date')?.value ||
        this.getDefaultWeekDate()
    );

    if (period) {
        await this.loadWeekData(period);
    }

    return {
        success: true,
        formType: this.FORM_TYPE,
        period,
        mode: 'admin',
        version: this.version
    };
},

initialize(){
    const dateInput=document.getElementById('admin-week-date');
    this.syncAllStatusCells();
    this.syncAllCpCells();
    this.updateFrequencySummaryButtons();
    ['admin-prepared-by','admin-approved-by'].forEach(id=>{
        const field=document.getElementById(id);
        if(!field||field.dataset.weeklySignatoryBound==='1')return;
        field.dataset.weeklySignatoryBound='1';
        field.addEventListener('input',()=>this.scheduleAutoSave());
        field.addEventListener('change',()=>this.scheduleAutoSave());
    });
    if(dateInput&&dateInput.value){
        const canonicalWeek=this.normalizeWeekPeriod(dateInput.value);
        if(canonicalWeek&&dateInput.value!==canonicalWeek){
            dateInput.value=canonicalWeek;
        }
        this.loadWeekData(canonicalWeek||dateInput.value);
    }
},
applyFormData(data, statusText) {
    this.clearForm();
    this.frequencyPeriodState = data?.__frequencyPeriods && typeof data.__frequencyPeriods === 'object'
        ? JSON.parse(JSON.stringify(data.__frequencyPeriods))
        : (data?.frequency_periods && typeof data.frequency_periods === 'object'
            ? JSON.parse(JSON.stringify(data.frequency_periods))
            : {});
    const itemMap = new Map((data.items || []).map(item => [item.id, item]));
    this.monitoringData.forEach(section => {
        section.items.forEach(item => {
            const rowData = itemMap.get(item.id) || {};
            this.checkboxColumns.forEach(column => {
                const field = document.querySelector(`.${column.cssClass}[data-item="${item.id}"]`);
                if (!field) return;
                field.value = column.type === 'cp'
                    ? this.normalizeCpValue(rowData[column.key])
                    : this.normalizeStatusValue(rowData[column.key]);
            });
            const inspected = document.querySelector(`.admin-inspected[data-item="${item.id}"]`);
            if (inspected) inspected.value = this.normalizeStatusValue(rowData.inspected);
            const remarks = document.querySelector(`.admin-remarks[data-item="${item.id}"]`);
            if (remarks) remarks.textContent = rowData.remarks || '';
        });
    });
    const preparedByEl = document.getElementById('admin-prepared-by');
    const approvedByEl = document.getElementById('admin-approved-by');
    const lastUpdatedEl = document.getElementById('admin-last-updated');
    if(preparedByEl)preparedByEl.value=data?.prepared_by||'Laurence R. Arimado';
    if(approvedByEl)approvedByEl.value=data?.approved_by||'MARIA BELLBA B. ATIENZA';
    if (lastUpdatedEl) {
        lastUpdatedEl.textContent = statusText;
        lastUpdatedEl.style.color = '#10b981';
    }
    this.syncAllStatusCells();
    this.syncAllCpCells();
    this.updateFrequencySummaryButtons();
},
async loadWeekData(weekDate, isMounted = () => true, { background = false } = {}) {
    weekDate = this.normalizeWeekPeriod(weekDate);
    if (!weekDate || !isMounted()) return;
    const dateInput = document.getElementById('admin-week-date');
    if (!dateInput) {
        const record = await this.getCloudRecord(weekDate);
        if (record?.formData) this.setStoredRecord(weekDate, record.formData, record.lastUpdated);
        return;
    }
    dateInput.value = weekDate;
    const month = this.getFrequencyAnchorDate().slice(0, 7);
    const load = this.weekLoad = {};
    const isCurrent = () => this.weekLoad === load && isMounted() && dateInput?.isConnected &&
        this.normalizeWeekPeriod(dateInput.value) === weekDate;
    const lastUpdatedEl = document.getElementById('admin-last-updated');
    if (!background) {
        dateInput.dataset.weeklyHistory = 'loading';
        this.frequencyHistory = {};
        this.hasLoadedRecord = false;
        this.clearForm();
        if (lastUpdatedEl) {
            lastUpdatedEl.textContent = 'Loading Weekly IT record...';
            lastUpdatedEl.style.color = '#64748b';
        }
        ui.loading(true);
    }
    try {
        const cloud = window.maintenanceCloud;
        const [weekRecords, history] = await Promise.all([
            cloud.getITPlanFrequencyRecords(this.FORM_TYPE, weekDate),
            weekDate.slice(0, 4) === month.slice(0, 4)
                ? null
                : cloud.getITPlanFrequencyRecords(this.FORM_TYPE, month)
        ]);
        if (!isCurrent()) return;
        const selected = weekRecords.records?.find(record => record.period === weekDate);
        const data = this._extractWeeklyRecordData(selected);
        const response = data ? {
            formData: data,
            lastUpdated: this._weeklyRecordUpdatedAt(selected),
            savedBy: this._weeklyRecordSavedBy(selected, data),
            source: 'authoritative-history'
        } : (!weekRecords.success ? await this.getCloudRecord(weekDate) : null);
        if (!isCurrent()) return;
        if (background && cloud.deferWeeklyFrequencyRefresh(weekDate)) return;
        const historyResult = history || weekRecords;
        if (historyResult.success) {
            this.frequencyHistory = cloud.getITPlanOccurrences([...(weekRecords.records || []), ...(history?.records || [])], month);
            if (weekRecords.success && Array.isArray(weekRecords.records) && Array.isArray(historyResult.records)) {
                dateInput.dataset.weeklyHistory = 'ready';
            }
        } else if (!response) {
            throw new Error(historyResult.error || historyResult.message || 'Unable to load saved maintenance marks.');
        }
        if (response && response.formData) {
            this.hasLoadedRecord = true;
            this.setStoredRecord(weekDate, response.formData, response.lastUpdated || new Date().toISOString());
            this.applyFormData(
                response.formData,
                `Update Found: ${new Date(response.lastUpdated || new Date()).toLocaleString()}`
            );
            console.info('[Weekly IT Admin] Database record loaded',{
                period:weekDate,
                source:response.source||'exact',
                lastUpdated:response.lastUpdated||'',
                savedBy:response.savedBy||''
            });
        } else {
            this.hasLoadedRecord = false;
            this.clearForm();
            if (lastUpdatedEl) {
                lastUpdatedEl.textContent = Object.keys(this.frequencyHistory).length
                    ? 'Earlier maintenance marks loaded.'
                    : 'No weekly monitoring record found for this week.';
                lastUpdatedEl.style.color = '#ef4444';
            }
        }
    } catch (error) {
        if (!isCurrent()) return;
        console.error('Weekly monitoring database load error:', error);
        if (background) return;
        this.hasLoadedRecord = false;
        this.clearForm();
        if (lastUpdatedEl) {
            lastUpdatedEl.textContent = 'Unable to load weekly monitoring record from the database.';
            lastUpdatedEl.style.color = '#ef4444';
        }
    } finally {
        const dialog = document.getElementById('weekly-frequency-drilldown-dialog');
        if (isCurrent() && dateInput.dataset.weeklyHistory === 'loading') {
            // The exact week can still be edited without a complete year of marks.
            dateInput.dataset.weeklyHistory = 'partial';
        }
        if (isCurrent() && dialog?.open && dialog.dataset.frequencyRow) {
            this.renderFrequencyDialog(dialog.dataset.frequencyRow, dialog.dataset.frequencyCode,
                dialog.dataset.frequencyEditable === '1');
        }
        if (!background) ui.loading(false);
    }
},
async saveCpUpdates() {
    const weekDate = document.getElementById('admin-week-date')?.value;
    if (!weekDate) {
        alert('Please select a week.');
        return;
    }

    const formData = this.collectFormData();
    const savedBy=String(
        window.currentUser?.name||
        window.currentUser?.fullName||
        window.currentUser?.displayName||
        'User'
    ).trim();
    const savedAt=new Date().toISOString();

    formData.savedBy=savedBy;
    formData.__record_meta={
        ...(formData.__record_meta&&typeof formData.__record_meta==='object'?formData.__record_meta:{}),
        savedBy,
        savedAt
    };

    ui.loading(true);
    try {
        if(typeof api==='undefined'||typeof api.post!=='function'){
            throw new Error('Weekly IT database API is unavailable.');
        }

        const result=await api.post('saveMaintenanceForm',{
            form_type:'weekly_monitoring',
            formType:'weekly_monitoring',
            form_name:'Weekly IT Monitoring',
            formName:'Weekly IT Monitoring',
            role:'shared',
            period:weekDate,
            recordId:['weekly_monitoring','shared',weekDate].join(':'),
            saved_by:savedBy,
            savedBy,
            data:formData
        });

        if (!result?.success) {
            throw new Error(result?.error || result?.message || 'Database save failed.');
        }

        const finalSavedAt=result.lastUpdated||result.updated_at||result.updatedAt||savedAt;
        this.setStoredRecord(weekDate,formData,finalSavedAt);
        this.hasLoadedRecord=true;

        const status=document.getElementById('admin-last-updated');
        if(status){
            status.textContent=`Update Found: ${new Date(finalSavedAt).toLocaleString()}`;
            status.style.color='#10b981';
        }

        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
            detail:{formType:'weekly_monitoring',period:weekDate,source:'weekly-admin-cp-save'}
        }));

        alert('Weekly monitoring saved to the database.');
    } catch (error) {
        console.error('Weekly monitoring database save failed:', error);
        alert(error?.message || 'Unable to save weekly monitoring to the database.');
    } finally {
        ui.loading(false);
    }
},

printForm() {
    const printArea = document.getElementById('weekly-monitoring-user-print-area');
    if (!printArea) {
        alert('Weekly Monitoring form is not available for printing.');
        return;
    }
    const printWindow = window.open('', '_blank', 'width=1200,height=850');
    if (!printWindow) {
        alert('Please allow pop-ups so the A4 print preview can open.');
        return;
    }
    const styles = `
        * {
            box-sizing: border-box;
        }
        html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            background: #ffffff;
            color: #000000;
            font-family: Arial, Helvetica, sans-serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        .print-page {
            width: 100%;
            max-width: 281mm;
            margin: 0 auto;
            padding-top: 2mm;
        }
        .monitoring-header {
            text-align: center;
            margin: 0 0 1.5mm 0 !important;
            padding-top: 2mm;
        }
        .monitoring-header h4,
        .monitoring-header h3 {
            margin: 2px 0;
            line-height: 1.2;
        }
        .monitoring-header h4 {
            font-size: 10px;
            font-weight: 400;
        }
        .monitoring-header h3 {
            margin-top: 8px !important;
            font-size: 12px;
            font-weight: 700;
        }
        .monitoring-table {
            width: 100%;
            table-layout: fixed;
            border-collapse: collapse;
            font-size: 7.5px;
        }
        .monitoring-table th,
        .monitoring-table td {
            border: 1px solid #000000 !important;
            padding: 1.35px 3px !important;
            vertical-align: middle;
            line-height: 1.08;
            word-break: break-word;
            overflow-wrap: anywhere;
        }
        .monitoring-table th {
            text-align: center;
            font-size: 7px;
            font-weight: 700;
            background: #f3f4f6 !important;
        }
        .monitoring-table thead .print-page-top-spacer th {
            height: 5mm !important;
            padding: 0 !important;
            border: 0 !important;
            background: #ffffff !important;
        }
        .monitoring-table .weekly-status-value {
            display: none !important;
        }
        .monitoring-table .weekly-status-symbol {
            display: inline-flex !important;
            min-width: 14px;
            min-height: 14px;
            align-items: center;
            justify-content: center;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 15px;
            line-height: 1;
            font-weight: 700;
            color: #000000;
        }
        .monitoring-table .weekly-cp-select {
            width: 100%;
            border: 0 !important;
            outline: 0 !important;
            background: transparent !important;
            appearance: none !important;
            -webkit-appearance: none !important;
            text-align: center;
            text-align-last: center;
            font-size: 8px;
            font-weight: 700;
            color: #000000 !important;
        }
        .monitoring-table .weekly-cp-print-value {
            display: block !important;
            width: 100%;
            min-height: 12px;
            text-align: center !important;
            font-size: 8px !important;
            line-height: 1.15 !important;
            font-weight: 700 !important;
            color: #000000 !important;
        }
        .monitoring-table .remarks-cell {
            padding: 0 !important;
        }
        .monitoring-table .admin-remarks {
            width: 100%;
            min-height: 18px;
            border: 0 !important;
            outline: 0 !important;
            box-shadow: none !important;
            background: transparent !important;
            padding: 1px 3px !important;
            margin: 0;
            color: #000000;
            font-size: 7.5px;
            font-family: Arial, Helvetica, sans-serif;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        .monitoring-table .admin-remarks:empty::before {
            content: '' !important;
        }
        .signature-section {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 35mm;
            margin-top: 10mm;
            padding: 0 12mm;
            break-inside: avoid;
        }
        .signature-block {
            text-align: center;
        }
        .signature-block label {
            display: block;
            text-align: center;
            font-size: 8px;
            font-weight: 700;
            margin-bottom: 5mm;
        }
        .signature-block input {
            width: 100%;
            border: 0;
            border-bottom: 1px solid #000000;
            outline: 0;
            text-align: center;
            font-weight: 700;
            font-size: 9px;
            padding: 2px 0;
            background: transparent;
            color: #000000;
        }
        .signature-block > div {
            margin-top: 2px !important;
            text-align: center !important;
            font-size: 8px !important;
            font-style: italic !important;
            color: #000000 !important;
        }
        @media print {
            tr, td, th {
                page-break-inside: avoid;
            }
        }
    `;
    const clone = printArea.cloneNode(true);
    window.maintenanceProgress?.restorePrintLayout(clone);
    clone.querySelectorAll('[contenteditable="true"]').forEach((element) => {
        element.removeAttribute('contenteditable');
        element.removeAttribute('role');
    });
    const sourceInputs = printArea.querySelectorAll('input');
    const clonedInputs = clone.querySelectorAll('input');
    sourceInputs.forEach((sourceInput, index) => {
        const targetInput = clonedInputs[index];
        if (!targetInput) return;
        targetInput.value = sourceInput.value;
        targetInput.setAttribute('value', sourceInput.value);
        if (sourceInput.classList.contains('weekly-status-value')) {
            const targetCell = targetInput.closest('.weekly-status-cell');
            const targetMark = targetCell?.querySelector('.weekly-status-symbol');
            const status = this.normalizeStatusValue(sourceInput.value);
            if (targetMark) {
                targetMark.textContent = this.statusSymbol(status);
                targetMark.classList.toggle('is-x', status === 'x');
            }
        }
    });
    const sourceSelects = printArea.querySelectorAll('select.weekly-cp-select');
    const clonedSelects = clone.querySelectorAll('select.weekly-cp-select');
    sourceSelects.forEach((sourceSelect, index) => {
        const targetSelect = clonedSelects[index];
        if (!targetSelect) return;
        const cpValue = this.normalizeCpValue(sourceSelect.value);
        const printValue = clone.ownerDocument.createElement('span');
        printValue.className = 'weekly-cp-print-value';
        printValue.textContent = cpValue || '';
        targetSelect.replaceWith(printValue);
    });
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'print-page', `Week of ${this.normalizeWeekPeriod(document.getElementById("admin-week-date")?.value || this.getDefaultWeekDate())}`);
},
getGpmpArticleDefinition({ separateComponents = false } = {}) {
    const weekDate=document.getElementById('admin-week-date')?.value||this.getDefaultWeekDate();
    let sourceRecord=this.getStoredRecord(weekDate)?.formData||null;
    const liveTable=document.getElementById('admin-monitoring-table');
    if(liveTable){
        try{sourceRecord=this.collectFormData();}catch(error){console.warn('Weekly IT Admin GPMP live capture failed:',error);}
    }
    const itemMap=new Map((sourceRecord?.items||[]).map(item=>[item.id,item]));
    return{
        key:'weekly_it',
        title:'IT Equipment Maintenance Monitoring (Weekly)',
        formType:'weekly_monitoring',
        period:weekDate,
        articles:this.monitoringData
            .filter(section=>section?.__deleted!==true)
            .map(section=>({
            article:String(section.article||'').trim(),
            rows:(section.items||[])
                .filter(item=>item?.__deleted!==true&&item?.__structurePlaceholder!==true)
                .map(item=>{
                const saved=itemMap.get(item.id)||{};
                const component=String(item.component||'').trim();
                const specific=String(item.specific||'').trim();
                return{
                    id:item.id,
                    component:separateComponents ? component : [component,specific].filter(Boolean).join(' — '),
                    ...(separateComponents ? {specific} : {}),
                    task:String(item.task||'').trim(),
                    checks:{
                        d:this.normalizeStatusValue(saved.freq_d),
                        w:this.normalizeStatusValue(saved.freq_w),
                        m:this.normalizeStatusValue(saved.freq_m),
                        q:this.normalizeStatusValue(saved.freq_q),
                        s:this.normalizeStatusValue(saved.freq_s),
                        a:this.normalizeStatusValue(saved.freq_a)
                    },
                    remarks:String(saved.remarks||'').trim()
                };
            })
        }))
    };
},
getDefaultGpmpArticleDefinition() {
    return{
        key:'weekly_it',
        title:'IT Equipment Maintenance Monitoring (Weekly)',
        formType:'weekly_monitoring',
        period:this.getDefaultWeekDate(),
        articles:this.monitoringData
            .filter(section=>section?.__deleted!==true)
            .map(section=>({
            article:String(section.article||'').trim(),
            rows:(section.items||[])
                .filter(item=>item?.__deleted!==true&&item?.__structurePlaceholder!==true)
                .map(item=>({
                id:item.id,
                component:[String(item.component||'').trim(),String(item.specific||'').trim()].filter(Boolean).join(' — '),
                task:String(item.task||'').trim(),
                checks:{d:'',w:'',m:'',q:'',s:'',a:''},
                remarks:''
            }))
        }))
    };
},
clearForm() {
    this.frequencyPeriodState = {};
    document.querySelectorAll('#admin-monitoring-table .weekly-status-value').forEach(input => input.value = '');
    document.querySelectorAll('#admin-monitoring-table .weekly-cp-value').forEach(input => input.value = '');
    document.querySelectorAll('#admin-monitoring-table .admin-remarks').forEach(cell => cell.textContent = '');
    const preparedByEl = document.getElementById('admin-prepared-by');
    if (preparedByEl) preparedByEl.value = 'Laurence R. Arimado';
    const approvedByEl = document.getElementById('admin-approved-by');
    if (approvedByEl) approvedByEl.value = 'MARIA BELLBA B. ATIENZA';
    this.syncAllStatusCells();
    this.syncAllCpCells();
    this.updateFrequencySummaryButtons();
}

};

if(typeof window!=='undefined'&&!window.__itsmWeeklyAdminDedicatedRefreshBound){
window.__itsmWeeklyAdminDedicatedRefreshBound=true;
let weeklyAdminRefreshTimer=0;

const refreshWeeklyAdmin=(event)=>{
    const detail=event?.detail||{};
    if(event.type==='itsm:maintenance-refresh' && detail.source==='weekly-frequency-batch-save'
        && detail.confirmedInEditor===true)return;
    const record=detail?.record||detail?.data||null;
    const formType=String(
        detail?.formType||
        record?.formType||
        record?.form_type||
        ''
    ).trim();

    if(formType&&formType!=='weekly_monitoring')return;

    const date=String(
        document.getElementById('admin-week-date')?.value||
        ''
    ).trim();

    if(!date)return;

    const eventPeriod=String(
        detail?.period||
        record?.period||
        ''
    ).trim();

    const selectedWeek=weeklyMonitoringAdmin.normalizeWeekPeriod(date);
    if(eventPeriod && eventPeriod.slice(0,4) !== selectedWeek.slice(0,4) &&
        eventPeriod.slice(0,4) !== weeklyMonitoringAdmin.getFrequencyAnchorDate().slice(0,4)) return;
    if(window.maintenanceCloud?.deferWeeklyFrequencyRefresh(selectedWeek))return;

    if(weeklyAdminRefreshTimer){
        window.clearTimeout(weeklyAdminRefreshTimer);
    }

    weeklyAdminRefreshTimer=window.setTimeout(()=>{
        weeklyAdminRefreshTimer=0;
        const currentDate=document.getElementById('admin-week-date')?.value;
        if(currentDate&&weeklyMonitoringAdmin.normalizeWeekPeriod(currentDate)===selectedWeek
            && !window.maintenanceCloud?.deferWeeklyFrequencyRefresh(selectedWeek)){
            weeklyMonitoringAdmin.loadWeekData(selectedWeek, undefined, { background: true });
        }
    },180);
};

window.addEventListener('itsm:maintenance-refresh',refreshWeeklyAdmin);
window.addEventListener('maintenancecloud:remote-record',refreshWeeklyAdmin);

}

window.maintenanceCloud?.registerStructureConsumer?.(
'weekly_it',
() => weeklyMonitoringAdmin.monitoringData,
reason => {
if(reason==='saved')return;
window.setTimeout(()=>{
const table=document.getElementById('admin-monitoring-table');
const host=document.getElementById('maintenance-form-display');
if(!table||!host)return;
host.innerHTML=weeklyMonitoringAdmin.renderForm();
weeklyMonitoringAdmin.initialize();
},1100);
}
);

weeklyMonitoringAdmin.registerStructureManager();

window.weeklyMonitoringAdmin = weeklyMonitoringAdmin;
