
(function installAuditTrailAdmin(global) {
    'use strict';

    const MODULE_VERSION = 'audit-readable-events';
    const PAGE_SIZE = 7;
    const SEARCH_DEBOUNCE_MS = 280;

    const state = {
        search: '',
        module: 'All',
        action: 'All',
        role: 'All',
        severity: 'All',
        page: 1,
        pageSize: PAGE_SIZE,
        total: 0,
        totalPages: 1,
        selectedId: '',
        records: [],
        loading: false,
        error: '',
        initialized: false,
        searchTimer: null,
        requestToken: 0,
        filterOptions: {
            modules: [],
            actions: [],
            roles: [],
            severities: []
        }
    };

    function esc(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatTimestamp(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value || '—');
        return date.toLocaleString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
        });
    }

    function mapBackendRecord(raw) {
        const row = raw && typeof raw === 'object' ? raw : {};
        return {
            id: String(row.event_id ?? row.Event_ID ?? row.id ?? ''),
            timestamp: row.timestamp ?? row.Timestamp ?? '',
            userId: String(row.user_id ?? row.User_ID ?? ''),
            user: String(row.user ?? row.User ?? ''),
            role: String(row.role ?? row.Role ?? ''),
            module: String(row.module ?? row.Module ?? ''),
            action: String(row.action ?? row.Action ?? ''),
            category: String(row.category ?? row.Category ?? ''),
            severity: String(row.severity ?? row.Severity ?? 'Info') || 'Info',
            recordId: String(row.record_id ?? row.Record_ID ?? ''),
            source: String(row.source ?? row.Source ?? ''),
            event: String(row.event_code ?? row.Event_Code ?? row.event ?? ''),
            fieldPath: String(row.field_path ?? row.Field_Path ?? ''),
            oldValue: row.old_value ?? row.Old_Value ?? '',
            newValue: row.new_value ?? row.New_Value ?? '',
            details: String(row.details ?? row.Details ?? ''),
            sessionId: String(row.session_id ?? row.Session_ID ?? ''),
            ipAddress: String(row.ip_context ?? row.IP_Context ?? row.ipAddress ?? ''),
            device: String(row.device ?? row.Device ?? ''),
            metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
        };
    }

    // Summarize technical maintenance structure diffs for the screen only.
    // The append-only record, original description, field path, and values
    // remain untouched and available in the View Details audit evidence.
    function readableAuditDescription(row) {
        const original = String(row?.details || '').trim();
        if (!original) return 'No readable description was recorded.';

        const isMaintenance =
            /maintenance/i.test(String(row?.category || row?.module || '')) ||
            /^maintenance\./i.test(String(row?.event || ''));
        if (!isMaintenance || !/^(Changed|Updated)\b/i.test(original)) return original;
        // Status, remarks, signatory and other already-readable events must
        // retain their existing human-friendly wording without alteration.
        if (!/\(plan\.\d+\.[^)]+\)/i.test(original) &&
            !/\{"(?:id|component|task|text)"/i.test(original)) return original;

        const path = String(row?.fieldPath || '').trim() ||
            (original.match(/\((plan\.\d+\.[^)]+)\)/i) || [])[1] || '';
        if (!/(?:^|\.)plan\.\d+\.|(?:^|\.)rows\.\d+/.test(path)) {
            return original;
        }

        const parseObject = value => {
            if (value && typeof value === 'object' && !Array.isArray(value)) return value;
            const text = String(value ?? '').trim();
            if (!text.startsWith('{')) return null;
            try {
                const parsed = JSON.parse(text);
                return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                    ? parsed : null;
            } catch (_) {
                return null; // Some stored audit values are intentionally truncated.
            }
        };
        const oldObject = parseObject(row?.oldValue);
        const newObject = parseObject(row?.newValue);
        const plainValue = value => {
            const text = String(value ?? '').trim();
            return !text || /^(blank|null|undefined)$/i.test(text) ||
                text.startsWith('{') || text.startsWith('[') ? '' : text;
        };

        const type = /(?:^|\.)tasks?(?:\.|$)/i.test(path) || /(?:^|\.)rows?\.\d+/i.test(path)
            ? 'task'
            : /(?:^|\.)specifics?(?:\.|$)/i.test(path) ? 'specific component'
            : /(?:^|\.)components?(?:\.|$)/i.test(path) ? 'general component'
            : /(?:^|\.)articles?(?:\.|$)/i.test(path) ? 'article'
            : 'maintenance item';
        const nameFrom = value => {
            if (!value) return '';
            const keys = type === 'task'
                ? ['task', 'taskName', 'text', 'name', 'title', 'description', 'component']
                : ['component', 'specific', 'article', 'text', 'name', 'title', 'label'];
            for (const key of keys) {
                if (typeof value[key] === 'string' && value[key].trim()) return value[key].trim();
            }
            return '';
        };
        const label = (original.match(/^Changed\s+[“"]([^”"]+)[”"]\s*\(/i) || [])[1] || '';
        // Scalar IDs, deletion flags, and status values are not item names.
        const nameField = /(?:^|\.)(text|task|taskName|name|title|component|specific|article|description|label)$/i.test(path);
        const oldName = nameFrom(oldObject) || (nameField ? plainValue(row?.oldValue) : '');
        const newName = nameFrom(newObject) || (nameField ? plainValue(row?.newValue) : '');
        const name = newName || oldName;
        const parent = label && label !== name ? ` under "${label}"` : '';
        const isBlank = value => /^(blank|null|undefined)?$/i.test(String(value ?? '').trim());
        const oldMissing = isBlank(row?.oldValue);
        const newMissing = isBlank(row?.newValue);
        const removed = newMissing || newObject?._deleted === true ||
            /(?:^|\.)_deleted$/i.test(path) && /^(true|1)$/i.test(String(row?.newValue));
        const restored = oldObject?._deleted === true && newObject?._deleted === false;

        if (removed) return `Removed ${type}${name ? ` "${name}"` : ''}${parent}.`;
        if (restored) return `Restored ${type}${name ? ` "${name}"` : ''}${parent}.`;
        if (oldMissing && !newMissing) return `Added ${type}${name ? ` "${name}"` : ''}${parent}.`;
        if (oldName && newName && oldName !== newName) {
            return `Changed ${type}${parent} from "${oldName}" to "${newName}".`;
        }
        return `Updated ${type}${name ? ` "${name}"` : ''}${parent}.`;
    }


    const FREQUENCIES = { d: 'Daily', w: 'Weekly', m: 'Monthly', q: 'Quarterly', s: 'Semiannual', a: 'Annual' };

    function valueText(value) {
        if (value === undefined || value === null || typeof value === 'object') return '';
        const text = String(value).trim();
        return /^(?:blank|null|undefined)$/i.test(text) ? '' : text;
    }

    function maintenanceStatus(value) {
        const text = valueText(value);
        if (!text) return 'Pending';
        if (/^(?:✓|✔|checked|complete|completed|true|yes)$/i.test(text)) return 'Completed';
        if (/^(?:[x✗✘]|false|not completed|not accomplished)$/i.test(text)) return 'Not completed';
        return text;
    }

    function money(value) {
        const text = valueText(value);
        if (!text) return '';
        const number = Number(text.replace(/^(?:PHP|₱)\s*/i, '').replace(/,/g, ''));
        return Number.isFinite(number) ? new Intl.NumberFormat('en-PH', {
            style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2
        }).format(number) : text;
    }

    function periodText(period) {
        const key = valueText(period);
        if (!key) return '';
        if (/^\d{4}$/.test(key)) return key;
        const month = /^(\d{4})-M(0[1-9]|1[0-2])$/i.exec(key);
        if (month) {
            return new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'long', timeZone: 'UTC' })
                .format(new Date(Date.UTC(Number(month[1]), Number(month[2]) - 1, 1)));
        }
        const week = /^(\d{4})-(0[1-9]|1[0-2])-W([1-5])$/i.exec(key);
        if (week) return `Week ${week[3]} of ${periodText(`${week[1]}-M${week[2]}`)}`;
        const half = /^(\d{4})-[HS]([12])$/i.exec(key);
        if (half) return `${half[2] === '1' ? 'January to June' : 'July to December'} ${half[1]}`;
        const quarter = /^(\d{4})-Q([1-4])$/i.exec(key);
        if (quarter) return `Quarter ${quarter[2]} of ${quarter[1]}`;
        const year = /^(\d{4})-CY$/i.exec(key);
        if (year) return year[1];
        if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
            const date = new Date(key + 'T00:00:00Z');
            if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key) {
                return new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
                    .format(date);
            }
        }
        return '';
    }

    function transition(before, after) {
        return before || after ? `${before || 'Not set'} → ${after || 'Not set'}` : '';
    }

    function fieldLabel(field) {
        const key = String(field || '').trim();
        if (/^(?:prepared[_. ]?by)$/i.test(key)) return 'Prepared By';
        if (/^(?:approved[_. ]?by)$/i.test(key)) return 'Approved By';
        return ({
            status: 'Status',
            priority: 'Priority',
            estimated_amount: 'Estimated repair cost',
            description: 'Description',
            propNo: 'Property number',
            accountable: 'Custodian',
            cost: 'Acquisition cost',
            salvage: 'Salvage value',
            qty: 'Quantity'
        })[key] || '';
    }

    function auditPresentation(row) {
        const meta = row.metadata || {};
        const event = String(row.event || '').toLowerCase();
        const details = valueText(row.details);
        const before = valueText(row.oldValue);
        const after = valueText(row.newValue);
        const highlights = [];
        const add = (label, value) => {
            const text = valueText(value);
            if (text) highlights.push({label, value: text});
        };
        const show = (title, subtitle = '') => ({title, subtitle, highlights});
        const update = (label, from = before, to = after) => {
            if (!from && !to) return '';
            add(label, transition(from, to));
            return transition(from, to);
        };

        const occurrence = /^(.+):([dwmqsa]):(\d{4}-(?:\d{2}-W[1-5]|\d{2}-\d{2}|M\d{2}|Q[1-4]|[HS][12]|CY))$/i.exec(row.fieldPath);
        const legacy = /^(?:Changed|Cleared)\s+(.+?)\s+([DWMQSA])\s+occurrence for\s+([\dA-Z-]+)/i.exec(details);
        const frequency = FREQUENCIES[String(meta.frequency || occurrence?.[2] || legacy?.[2] || '').toLowerCase()];
        const maintenancePeriod = periodText(meta.periodKey || occurrence?.[3] || legacy?.[3]);
        const isMaintenance = event.startsWith('maintenance.') || (!event && /maintenance|monitoring/i.test(`${row.category} ${row.module}`));
        if (isMaintenance && frequency && maintenancePeriod) {
            const legacyTask = valueText(legacy?.[1]);
            // A positional key cannot establish the historical task name.
            const namedLegacyTask = legacyTask !== occurrence?.[1] && legacyTask !== meta.rowKey &&
                !/^(?:[a-z][\w-]*:\d|[a-z]+[_-]\d|\d+$|maintenance check$)/i.test(legacyTask) ? legacyTask : '';
            const task = valueText(meta.taskName) || valueText(meta.task) || namedLegacyTask;
            const previous = maintenanceStatus(row.oldValue);
            const next = maintenanceStatus(row.newValue);
            const subject = valueText(meta.specific) || task || `${frequency} check`;
            const verb = next === 'Completed' ? 'marked complete'
                : next === 'Not completed' ? 'marked not completed'
                : next === 'Pending' ? 'reset to pending' : 'updated';
            add('Equipment or component', meta.component);
            add('Task', task);
            add('Frequency', frequency);
            add('Maintenance period', maintenancePeriod);
            const change = update('Status change', previous, next);
            return show(`${subject} ${verb}`, [task !== subject ? task : '', maintenancePeriod, change].filter(Boolean).join(' · '));
        }

        if (event.startsWith('repair.')) {
            const ticket = valueText(row.recordId);
            const ticketName = ticket ? `Ticket ${ticket}` : 'Repair ticket';
            add('Ticket', ticket);
            add('Equipment', meta.assetName || meta.assetId);
            if (event === 'repair.created') {
                add('Reported issue', meta.issue);
                add('Priority', meta.priority);
                return show('Repair request submitted', valueText(meta.issue) || valueText(meta.assetName) || ticketName);
            }
            if (event === 'repair.amount.updated') {
                return show(`Repair cost updated for ${ticket || 'ticket'}`, update('Estimated repair cost', money(row.oldValue), money(row.newValue)));
            }
            if (event === 'repair.priority.updated') {
                return show(`Priority updated for ${ticket || 'ticket'}`, update('Priority change'));
            }
            if (event === 'repair.cancelled' || (row.fieldPath === 'status' && /^(cancelled|canceled)$/i.test(after))) {
                const reason = valueText(meta.cancellationNote) || (details.match(/\.\s*Reason:\s*(.+)$/is)?.[1] || '');
                add('Reason', reason);
                update('Status change');
                return show(`${ticketName} cancelled`, reason || transition(before, after));
            }
            if (row.fieldPath === 'status' || /^repair\.(?:status|resolved|closed|reopened)(?:\.|$)/.test(event)) {
                const verb = /^(resolved|closed)$/i.test(after) ? after.toLowerCase()
                    : event === 'repair.reopened' ? 'reopened' : 'status updated';
                return show(`${ticketName} ${verb}`, update('Status change'));
            }
            if (event === 'repair.cancellation_note.updated') {
                add('Previous note', meta.previousCancellationNote);
                add('Updated note', meta.cancellationNote);
                return show('Cancellation note updated for ' + ticketName, valueText(meta.cancellationNote) || 'Cancellation note cleared.');
            }
            if (event === 'repair.permanently_deleted') return show(`${ticketName} permanently deleted`);
            if (event.startsWith('repair.followup.')) return show(ticket ? `Follow-up added to ticket ${ticket}` : 'Repair follow-up added', details);
        }

        if (event.startsWith('asset.')) {
            const asset = meta.asset || meta.deletedAsset || {};
            const name = valueText(asset.desc || asset.description || asset.name || meta.assetName);
            const property = valueText(row.recordId);
            add('Property number', property);
            add('Asset', name);
            if (event === 'asset.updated' && Array.isArray(meta.changes) && meta.changes.length) {
                const assetChanges = meta.changes.filter(change => change && typeof change === 'object');
                const labels = assetChanges.map(change => fieldLabel(change.field) || valueText(change.label) || 'Asset field');
                assetChanges.forEach((change, index) => {
                    const format = ['cost', 'salvage'].includes(change.field) ? money : valueText;
                    add(labels[index], transition(format(change.oldValue), format(change.newValue)));
                });
                if (assetChanges.length === 1) {
                    const title = labels[0] === 'Custodian'
                        ? `${name || 'Asset'} reassigned`
                        : `${labels[0]} updated`;
                    return show(title, highlights.at(-1)?.value || property);
                }
                return show('Asset details updated', labels.slice(0, 3).join(', ') || property);
            }
            if (event === 'asset.created' || event === 'asset.deleted') {
                return show(event === 'asset.created' ? 'Asset registered' : 'Asset removed', name || property);
            }
        }

        if (event.startsWith('auth.')) {
            const title = ({
                'auth.login.success': 'Signed in',
                'auth.login.failed': 'Sign-in failed',
                'auth.logout': 'Signed out'
            })[event];
            if (title) {
                const portal = /it personnel/i.test(row.role) ? 'IT Personnel' : row.source;
                add('Portal', portal);
                return show(title, valueText(portal));
            }
        }

        if (event.startsWith('maintenance.')) {
            const field = fieldLabel(row.fieldPath);
            add('Maintenance period', periodText(meta.period));
            if (field === 'Prepared By' || field === 'Approved By') {
                const year = periodText(meta.period);
                const record = meta.formType === 'gpmp_master_record' ? (year ? `${year} GPMP Master Record` : 'GPMP Master Record') : row.module;
                return show(`${field} updated${record ? ' on ' + record : ''}`, update('Signatory change'));
            }
            const label = valueText(meta.taskName) ||
                (details.match(/^(?:Changed|Cleared|Updated remarks for)\s+[“"]([^”"]+)[”"]/i)?.[1] || '');
            if (event === 'maintenance.check_all') {
                const count = Number(meta.changeCount) || Number(details.match(/(\d+) maintenance item/)?.[1]);
                const status = maintenanceStatus(row.newValue);
                add('New status', status);
                return show('Maintenance checks updated together',
                    count ? `${count} ${count === 1 ? 'check' : 'checks'} · ${status}` : status);
            }
            if (event === 'maintenance.remarks.updated') {
                return show(label ? `Remarks updated for ${label}` : 'Maintenance remarks updated', update('Remarks change'));
            }
            if (/^maintenance\.(?:status|frequency)\./.test(event)) {
                const next = maintenanceStatus(row.newValue);
                const change = update('Status change', maintenanceStatus(row.oldValue), next);
                if (label) {
                    add('Task or item', label);
                    const verb = next === 'Completed' ? 'marked complete'
                        : next === 'Not completed' ? 'marked not completed'
                        : next === 'Pending' ? 'reset to pending' : 'updated';
                    return show(`${label} ${verb}`, change);
                }
                return show('Maintenance status updated', change);
            }
            const summary = readableAuditDescription(row);
            if (summary !== details && details) return show(summary);
            if (event === 'maintenance.record.updated' && /^Changed .+\([^)]+\) from /i.test(details)) {
                return show(label ? `Updated ${label}` : 'Maintenance record updated',
                    update('Value change', !/^[{[]/.test(before) ? before : '', !/^[{[]/.test(after) ? after : ''));
            }
        }

        return show(valueText(row.action) || 'Audit event', details);
    }

    function normalizeApiResult(result) {
        if (Array.isArray(result)) {
            return {
                success: true,
                records: result,
                total: result.length,
                page: 1,
                pageSize: result.length || PAGE_SIZE,
                totalPages: 1
            };
        }

        const source = result && typeof result === 'object' ? result : {};
        const nested = source.data && typeof source.data === 'object' ? source.data : null;
        const candidate = nested && (
            Array.isArray(nested.records) ||
            nested.success !== undefined
        ) ? nested : source;

        return {
            success: candidate.success !== false,
            records: Array.isArray(candidate.records) ? candidate.records : [],
            total: Number(candidate.total || 0),
            page: Number(candidate.page || 1),
            pageSize: Number(candidate.pageSize || candidate.page_size || PAGE_SIZE),
            totalPages: Number(candidate.totalPages || candidate.total_pages || 1),
            message: String(candidate.message || candidate.error || '')
        };
    }

    function rememberFilterValues(records) {
        const addUnique = (bucket, value) => {
            const text = String(value || '').trim();
            if (!text || bucket.includes(text)) return;
            bucket.push(text);
            bucket.sort((a, b) => a.localeCompare(b));
        };

        records.forEach(row => {
            addUnique(state.filterOptions.modules, row.module);
            addUnique(state.filterOptions.actions, row.action);
            addUnique(state.filterOptions.roles, row.role);
            addUnique(state.filterOptions.severities, row.severity);
        });

        if (state.module !== 'All') addUnique(state.filterOptions.modules, state.module);
        if (state.action !== 'All') addUnique(state.filterOptions.actions, state.action);
        if (state.role !== 'All') addUnique(state.filterOptions.roles, state.role);
        if (state.severity !== 'All') addUnique(state.filterOptions.severities, state.severity);
    }

    function getBackendParameters() {
        const params = {
            page: Number(state.page) || 1,
            pageSize: Number(state.pageSize) || PAGE_SIZE
        };

        const search = String(state.search || '').trim();
        if (search) params.search = search;
        if (state.module !== 'All') params.module = state.module;
        if (state.action !== 'All') params.auditAction = state.action;
        if (state.role !== 'All') params.auditRole = state.role;
        if (state.severity !== 'All') params.severity = state.severity;

        return params;
    }

    async function requestAuditTrail() {
        if (
            typeof api === 'undefined' ||
            !api ||
            (
                typeof api.getSilent !== 'function' &&
                typeof api.get !== 'function'
            )
        ) {
            throw new Error(
                'ITSM API is not available. Confirm js/core/api.js is loaded before auditTrailAdmin.js.'
            );
        }

        const params = getBackendParameters();

        /*
         * PASS 206
         * --------
         * Audit Trail is a read-only operation, so use the GET transport.
         *
         * The backend getAuditTrail() deliberately ignores the generic
         * session "role" parameter injected by api.get(). It filters by role
         * only when auditRole/roleFilter is explicitly sent by this module.
         *
         * This avoids the shared POST AbortController timeout observed on the
         * IT Personnel portal and also allows api.js to use its normal GET /
         * JSONP read fallback for Google Apps Script.
         */
        const query = Object.entries(params)
            .filter(([, value]) =>
                value !== undefined &&
                value !== null &&
                String(value) !== ''
            )
            .map(([key, value]) =>
                `&${encodeURIComponent(key)}=${encodeURIComponent(value)}`
            )
            .join('');

        const getter =
            typeof api.getSilent === 'function'
                ? api.getSilent.bind(api)
                : api.get.bind(api);

        const result =
            await getter(
                'getAuditTrail',
                `${query}&fresh=1&_=${Date.now()}`
            );

        const normalized =
            normalizeApiResult(result);

        if (!normalized.success) {
            throw new Error(
                normalized.message ||
                'Audit Trail could not be loaded from the backend.'
            );
        }

        return normalized;
    }

    async function loadRecords(options = {}) {
        const config = options && typeof options === 'object' ? options : {};
        const token = ++state.requestToken;

        if (config.resetPage === true) state.page = 1;

        state.loading = true;
        state.error = '';
        refresh();

        try {
            const result = await requestAuditTrail();
            if (token !== state.requestToken) return false;

            state.records = result.records.map(mapBackendRecord);
            state.total = Math.max(0, Number(result.total || state.records.length));
            state.page = Math.max(1, Number(result.page || state.page || 1));
            state.pageSize = Math.max(1, Number(result.pageSize || PAGE_SIZE));
            state.totalPages = Math.max(1, Number(result.totalPages || Math.ceil(state.total / state.pageSize) || 1));
            rememberFilterValues(state.records);
            state.initialized = true;
            state.error = '';
            return true;
        } catch (error) {
            if (token !== state.requestToken) return false;
            console.error('Audit Trail backend load failed:', error);
            state.records = [];
            state.total = 0;
            state.totalPages = 1;
            state.error = error?.message || 'Unable to load the Audit Trail.';
            return false;
        } finally {
            if (token === state.requestToken) {
                state.loading = false;
                refresh();
            }
        }
    }

    function severityBadge(severity) {
        const map = {
            Success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
            Info: 'border-blue-200 bg-blue-50 text-blue-700',
            Warning: 'border-amber-200 bg-amber-50 text-amber-700',
            Critical: 'border-red-200 bg-red-50 text-red-700'
        };
        return `<span class="inline-flex rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${map[severity] || 'border-slate-200 bg-slate-50 text-slate-600'}">${esc(severity || 'Info')}</span>`;
    }

    function renderSummary() {
        const current = state.records;
        const maintenance = current.filter(r => r.category === 'Maintenance').length;
        const repairs = current.filter(r => r.category === 'Repair Request').length;
        const admin = current.filter(r => /admin|it focal/i.test(r.role)).length;
        const user = current.filter(r => !/admin|it focal/i.test(r.role)).length;

        return `
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                ${summaryCard('Total Matching Events', state.total, 'All records matching the active filters', 'fa-list-check', 'blue')}
                ${summaryCard('Maintenance on Page', maintenance, 'Maintenance actions on this page', 'fa-calendar-check', 'violet')}
                ${summaryCard('Repair Activity on Page', repairs, 'Repair lifecycle events on this page', 'fa-screwdriver-wrench', 'amber')}
                ${summaryCard('Actors on Page', `${admin} / ${user}`, 'Admin/IT Focal · User/Staff', 'fa-users', 'slate')}
            </div>
        `;
    }

    function summaryCard(label, value, hint, icon, tone) {
        const tones = {
            blue: 'bg-blue-50 text-blue-600 border-blue-100',
            violet: 'bg-violet-50 text-violet-600 border-violet-100',
            amber: 'bg-amber-50 text-amber-600 border-amber-100',
            slate: 'bg-slate-50 text-slate-600 border-slate-200'
        };
        return `
            <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div class="flex items-start justify-between gap-3">
                    <div>
                        <p class="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">${esc(label)}</p>
                        <p class="mt-2 text-2xl font-extrabold text-slate-900">${esc(value)}</p>
                        <p class="mt-1 text-[11px] text-slate-500">${esc(hint)}</p>
                    </div>
                    <div class="flex h-10 w-10 items-center justify-center rounded-xl border ${tones[tone] || tones.slate}">
                        <i class="fa-solid ${icon}"></i>
                    </div>
                </div>
            </section>
        `;
    }

    function optionList(values, current, fallbackLabel) {
        const normalized = Array.from(new Set(
            (Array.isArray(values) ? values : [])
                .map(value => String(value || '').trim())
                .filter(Boolean)
        )).sort((a, b) => a.localeCompare(b));

        return [
            `<option value="All" ${current === 'All' ? 'selected' : ''}>${esc(fallbackLabel)}</option>`,
            ...normalized.map(value => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(value)}</option>`)
        ].join('');
    }

    function renderFilters() {
        return `
            <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(240px,1fr)_repeat(4,minmax(150px,auto))_auto]">
                    <div class="relative">
                        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                        <input id="audit-trail-search"
                               type="search"
                               value="${esc(state.search)}"
                               oninput="auditTrailAdmin.setSearch(this.value)"
                               placeholder="Search names, actions, or record IDs..."
                               class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                    </div>
                    <select onchange="auditTrailAdmin.setFilter('module',this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                        ${optionList(state.filterOptions.modules, state.module, 'All Modules')}
                    </select>
                    <select onchange="auditTrailAdmin.setFilter('action',this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                        ${optionList(state.filterOptions.actions, state.action, 'All Actions')}
                    </select>
                    <select onchange="auditTrailAdmin.setFilter('role',this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                        ${optionList(state.filterOptions.roles, state.role, 'All Roles')}
                    </select>
                    <select onchange="auditTrailAdmin.setFilter('severity',this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                        ${optionList(state.filterOptions.severities, state.severity, 'All Severity')}
                    </select>
                    <button type="button" onclick="auditTrailAdmin.clearFilters()" class="h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                        <i class="fa-solid fa-rotate-left mr-1.5"></i>Reset
                    </button>
                </div>
            </section>
        `;
    }

    function renderRows() {
        if (state.loading && !state.records.length) {
            return `
                <div class="py-16 text-center text-slate-400">
                    <i class="fa-solid fa-circle-notch fa-spin mb-3 text-2xl text-blue-500"></i>
                    <p class="text-sm font-bold text-slate-600">Loading Audit Trail...</p>
                </div>
            `;
        }

        if (state.error) {
            return `
                <div class="px-5 py-14 text-center">
                    <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                    </div>
                    <p class="mt-3 text-sm font-bold text-red-800">Audit Trail could not be loaded</p>
                    <p class="mx-auto mt-1 max-w-2xl text-xs leading-5 text-red-600">${esc(state.error)}</p>
                    <button type="button" onclick="auditTrailAdmin.reload()" class="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700">
                        <i class="fa-solid fa-rotate mr-1.5"></i>Try Again
                    </button>
                </div>
            `;
        }

        if (!state.records.length) {
            return `
                <div class="py-14 text-center text-slate-400">
                    <i class="fa-solid fa-shield-halved mb-3 text-2xl"></i>
                    <p class="text-sm font-bold text-slate-600">No audit records found</p>
                    <p class="mt-1 text-xs">There are no events matching the current filters yet.</p>
                </div>
            `;
        }

        return state.records.map(row => {
            const entry = auditPresentation(row);
            return `
                <button type="button" data-audit-id="${esc(row.id)}"
                        onclick="auditTrailAdmin.openDetails(this.dataset.auditId)"
                        class="audit-record-grid w-full border-b border-slate-100 px-4 py-4 text-left transition last:border-b-0 hover:bg-slate-50/80">
                    <div>
                        <p class="audit-row-label text-[10px] font-bold uppercase tracking-wide text-slate-400">Date &amp; time</p>
                        <p class="text-xs font-semibold leading-5 text-slate-700">${esc(formatTimestamp(row.timestamp))}</p>
                    </div>
                    <div>
                        <p class="audit-row-label text-[10px] font-bold uppercase tracking-wide text-slate-400">Changed by</p>
                        <p class="break-words text-xs font-bold leading-5 text-slate-800">${esc(row.user || 'System')}</p>
                        ${row.role && row.role !== row.user ? `<p class="text-[10px] text-slate-500">${esc(row.role)}</p>` : ''}
                    </div>
                    <div>
                        <p class="audit-row-label text-[10px] font-bold uppercase tracking-wide text-slate-400">Module</p>
                        <p class="break-words text-xs font-semibold leading-5 text-slate-700">${esc(row.module || row.category || 'System')}</p>
                    </div>
                    <div class="audit-record-summary min-w-0">
                        <p class="break-words text-sm font-bold leading-5 text-slate-900">${esc(entry.title)}</p>
                        ${entry.subtitle ? `<p class="mt-1 break-words text-xs leading-5 text-slate-600">${esc(entry.subtitle)}</p>` : ''}
                    </div>
                    <div class="self-center text-left md:text-right">
                        ${row.severity === 'Warning' || row.severity === 'Critical' ? `<div class="mb-1">${severityBadge(row.severity)}</div>` : ''}
                        <span class="text-[10px] font-bold text-blue-600">View details <i class="fa-solid fa-chevron-right ml-1"></i></span>
                    </div>
                </button>`;
        }).join('');
    }

    function renderPagination() {
        const start = state.total ? ((state.page - 1) * state.pageSize) + 1 : 0;
        const end = Math.min(state.page * state.pageSize, state.total);

        return `
            <div class="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-[11px] font-semibold text-slate-500">
                    Showing ${start}-${end} of ${state.total} audit events
                    ${state.loading ? '<span class="ml-2 text-blue-600"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Refreshing</span>' : ''}
                </p>
                <div class="flex items-center gap-2">
                    <button type="button" onclick="auditTrailAdmin.changePage(-1)" ${state.loading || state.page <= 1 ? 'disabled' : ''} class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">
                        <i class="fa-solid fa-chevron-left mr-1"></i>Previous
                    </button>
                    <span class="min-w-[88px] text-center text-xs font-bold text-slate-600">Page ${state.page} of ${state.totalPages}</span>
                    <button type="button" onclick="auditTrailAdmin.changePage(1)" ${state.loading || state.page >= state.totalPages ? 'disabled' : ''} class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">
                        Next<i class="fa-solid fa-chevron-right ml-1"></i>
                    </button>
                </div>
            </div>
        `;
    }

    function renderView() {
        return `
            <style>
                #audit-trail-root .audit-record-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr);
                    gap: 0.75rem;
                }

                #audit-trail-root .audit-desktop-header {
                    display: none;
                }

                #audit-trail-root .audit-record-summary {
                    order: -1;
                }

                @media (min-width: 900px) {
                    #audit-trail-root .audit-record-grid,
                    #audit-trail-root .audit-desktop-header {
                        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2.35fr) minmax(75px, 0.65fr);
                        column-gap: 1rem;
                        align-items: start;
                    }

                    #audit-trail-root .audit-record-summary { order: 0; }
                    #audit-trail-root .audit-row-label { display: none; }
                    #audit-trail-root .audit-desktop-header { display: grid; }
                }
            </style>
            <div id="audit-trail-root" class="space-y-5 pb-8">
                <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div class="flex items-start gap-3">
                            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                                <i class="fa-solid fa-shield-halved"></i>
                            </div>
                            <div>
                                <div class="flex flex-wrap items-center gap-2">
                                    <h2 class="text-lg font-extrabold text-slate-900">Audit Trail</h2>
                                </div>
                                <p class="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
                                    Review changes to maintenance plans, repair requests, assets, and user activity.
                                </p>
                            </div>
                        </div>
                        <button type="button" onclick="auditTrailAdmin.reload()" class="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50" ${state.loading ? 'disabled' : ''}>
                            <i class="fa-solid fa-rotate mr-1.5 ${state.loading ? 'fa-spin' : ''}"></i>
                            Refresh
                        </button>
                    </div>
                </section>

                <div id="audit-trail-summary">${renderSummary()}</div>
                <div id="audit-trail-filters">${renderFilters()}</div>

                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div class="audit-desktop-header border-b border-slate-200 bg-slate-50 px-4 py-3 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
                        <span>Date &amp; time</span><span>Changed by</span><span>Module</span><span>What changed</span><span></span>
                    </div>
                    <div id="audit-trail-rows">${renderRows()}</div>
                    <div id="audit-trail-pagination">${renderPagination()}</div>
                </section>

            </div>
        `;
    }

    function refresh() {
        const root = document.getElementById('audit-trail-root');
        if (!root) return;

        const summary = document.getElementById('audit-trail-summary');
        const filters = document.getElementById('audit-trail-filters');
        const rows = document.getElementById('audit-trail-rows');
        const pagination = document.getElementById('audit-trail-pagination');

        if (summary) summary.innerHTML = renderSummary();
        if (filters) filters.innerHTML = renderFilters();
        if (rows) rows.innerHTML = renderRows();
        if (pagination) pagination.innerHTML = renderPagination();
    }

    async function initialize() {
        state.page = 1;
        state.records = [];
        state.total = 0;
        state.totalPages = 1;
        state.error = '';
        return await loadRecords({resetPage: true});
    }

    function setSearch(value) {
        state.search = String(value || '');
        state.page = 1;

        clearTimeout(state.searchTimer);
        state.searchTimer = setTimeout(() => {
            void loadRecords({resetPage: true});
        }, SEARCH_DEBOUNCE_MS);
    }

    function setFilter(key, value) {
        if (!['module', 'action', 'role', 'severity'].includes(key)) return;
        state[key] = String(value || 'All');
        state.page = 1;
        void loadRecords({resetPage: true});
    }

    function clearFilters() {
        clearTimeout(state.searchTimer);
        state.search = '';
        state.module = 'All';
        state.action = 'All';
        state.role = 'All';
        state.severity = 'All';
        state.page = 1;
        void loadRecords({resetPage: true});
    }

    function changePage(delta) {
        if (state.loading) return;
        const next = Math.min(
            state.totalPages,
            Math.max(1, state.page + Number(delta || 0))
        );
        if (next === state.page) return;
        state.page = next;
        void loadRecords();
    }

    function reload() {
        if (state.loading) return;
        void loadRecords();
    }

    function openDetails(id) {
        const record = state.records.find(row => row.id === id);
        if (!record) return;

        state.selectedId = id;
        document.getElementById('audit-trail-detail-modal')?.remove();

        const entry = auditPresentation(record);

        const modal = document.createElement('div');
        modal.id = 'audit-trail-detail-modal';
        modal.className = 'fixed inset-0 z-[320] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm';
        modal.innerHTML = `
            <div role="dialog" aria-modal="true" aria-labelledby="audit-detail-title"
                 class="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 id="audit-detail-title" class="break-words text-base font-extrabold text-slate-900">${esc(entry.title)}</h3>
                            ${severityBadge(record.severity)}
                        </div>
                        ${entry.subtitle ? `<p class="mt-1 break-words text-xs leading-5 text-slate-600">${esc(entry.subtitle)}</p>` : ''}
                    </div>
                    <button type="button" aria-label="Close audit details" onclick="auditTrailAdmin.closeDetails()" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="max-h-[74vh] overflow-auto p-5">
                    <dl class="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                        ${detailItem('Changed by', record.user || 'System')}
                        ${detailItem('Recorded at', formatTimestamp(record.timestamp))}
                        ${detailItem('Role', record.role || 'System')}
                        ${detailItem('Module', record.module || record.category || 'System')}
                        ${entry.highlights.map(item => detailItem(item.label, item.value)).join('')}
                    </dl>
                    <details class="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <summary class="cursor-pointer text-xs font-bold text-slate-700">Technical details</summary>
                        <dl class="mt-2 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                            ${detailItem('Original description', record.details)}
                            ${detailItem('Action', record.action)}
                            ${detailItem('Audit event ID', record.id, true)}
                            ${detailItem('Record ID', record.recordId, true)}
                            ${detailItem('Event code', record.event, true)}
                            ${detailItem('Field path', record.fieldPath, true)}
                            ${detailItem('Old value', record.oldValue === '' ? '(blank)' : record.oldValue)}
                            ${detailItem('New value', record.newValue === '' ? '(blank)' : record.newValue)}
                            ${detailItem('Category', record.category)}
                            ${detailItem('Source', record.source)}
                            ${detailItem('User ID', record.userId, true)}
                            ${detailItem('Device', record.device)}
                            ${detailItem('Session ID', record.sessionId, true)}
                            ${detailItem('Network context', record.ipAddress)}
                        </dl>
                    </details>
                </div>
                <div class="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-4">
                    <button type="button" onclick="auditTrailAdmin.closeDetails()" class="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-black">Close</button>
                </div>
            </div>
        `;

        modal.addEventListener('click', event => {
            if (event.target === modal) closeDetails();
        });
        document.body.appendChild(modal);
    }

    function detailItem(label, value, mono = false) {
        const display = value && typeof value === 'object' ? JSON.stringify(value) : value;
        return `
            <div class="border-b border-slate-100 py-3">
                <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${esc(label)}</dt>
                <dd class="mt-1 break-words text-xs leading-5 text-slate-700 ${mono ? 'font-mono' : 'font-semibold'}">${esc(display === 0 ? display : display || '—')}</dd>
            </div>
        `;
    }

    function closeDetails() {
        state.selectedId = '';
        document.getElementById('audit-trail-detail-modal')?.remove();
    }

    const apiModule = {
        version: MODULE_VERSION,
        renderView,
        initialize,
        loadRecords,
        reload,
        setSearch,
        setFilter,
        clearFilters,
        changePage,
        openDetails,
        closeDetails,
        getRecords() {
            return state.records.map(row => ({...row}));
        },
        getState() {
            return {
                search: state.search,
                module: state.module,
                action: state.action,
                role: state.role,
                severity: state.severity,
                page: state.page,
                pageSize: state.pageSize,
                total: state.total,
                totalPages: state.totalPages,
                loading: state.loading,
                error: state.error,
                initialized: state.initialized
            };
        }
    };

    global.auditTrailAdmin = apiModule;

})(typeof window !== 'undefined' ? window : globalThis);
