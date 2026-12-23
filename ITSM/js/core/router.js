/**
 * TESDA-ALBAY ITSM Router
 * Progressive route loading with in-memory dataset reuse.
 */
/* Router state */
const router = {
    currentData: null,
    currentTickets: [],
    currentRepairHistory: [],
    currentMaintenancePlan: [],
    _maintenanceDatabaseRecords: [],
    _backendRepairHistory: [],
    _dashboardData: {},
    _bootstrapLoaded: false,
    _bootstrapPromise: null,
    _datasetLoaded: {
        tickets: false,
        assets: false,
        repair_history: false,
        maintenance: false
    },
    _datasetPromises: new Map(),
    _bootstrapRevisions: {
        tickets: 0,
        repair_history: 0,
        assets: 0,
        maintenance: 0,
        dashboard: 0
    },
    _routeStorageKey: 'itsm_current_view',
    _pageStateStorageKey: 'itsm_page_state',
    _validViews: ['dashboard', 'tickets', 'assets', 'maintenance', 'repair_history'],
    _adminViews: { gpmp_monitoring: 'gpmpMonitoring', audit_trail: 'auditTrail' },
    navigation: null,
    _isValidView(view) {
        return this._validViews.includes(view) ||
            (view === 'request-repair' && window.currentUser?.role === 'User' && typeof window.renderRepairRequestForm === 'function') ||
            (window.currentUser?.role === 'IT Focal' &&
            Object.hasOwn(this._adminViews, view) && typeof views[this._adminViews[view]] === 'function');
    },
    isCurrentNavigation(navigation, view = navigation?.view) {
        return navigation === this.navigation && this.getSavedView() === view;
    },
    _repairHistoryLoadError: '',
    _repairHistoryRefreshRequest: null,
    _completedTicketStatuses: ['Resolved', 'Closed'],
    _dashboardMaintenanceRefreshTimer: null,
    _dashboardMaintenanceRefreshBusy: false,
    _dashboardMaintenanceSignature: '',
    _realtimeRefreshBusy: false,
    _realtimeQueuedDomains: new Set(),
    _realtimeLastRefreshAt: 0,
    _realtimeRefreshDebounceMs: 150,
    _canRenderViewFromMemory(view) {
        const target=String(view||'').trim().toLowerCase();
        if(target==='dashboard') return this._bootstrapLoaded===true;
        if(target==='tickets') return this._datasetLoaded.tickets===true;
        if(target==='assets') return this._datasetLoaded.assets===true;
        if(target==='maintenance') return this._datasetLoaded.maintenance===true;
        if(target==='repair_history') return this._datasetLoaded.repair_history===true;
        return false;
    },
    _hydrateMaintenanceLocalCache(records) {
        if (
            typeof maintenanceCloud === 'undefined' ||
            typeof maintenanceCloud._applyRecordToLocalCache !== 'function'
        ) {
            return;
        }
        (records || []).forEach((record) => {
            try {
                maintenanceCloud._applyRecordToLocalCache(record);
            } catch (error) {
                console.warn('Maintenance Bootstrap cache hydration skipped:', error);
            }
        });
    },
    _normalizeSheetRepairHistory(records) {
        const byTicket = new Map();
        this._normalizeRepairHistory(records).forEach((record, index) => {
            byTicket.set(record.ticket_id || `row-${index}`, record);
        });
        return Array.from(byTicket.values()).filter(record =>
            !this._isOpenTicketStatus(record.status)
        );
    },
    _applyBootstrapData(result) {
        if (!result || result.success !== true) return false;
        const loaded =
            result.loaded && typeof result.loaded === 'object'
                ? result.loaded
                : {
                    tickets: true,
                    assets: true,
                    repairHistory: true,
                    maintenance: true
                };
        if (result.dashboard && typeof result.dashboard === 'object') {
            this._dashboardData = {
                ...this._dashboardData,
                ...result.dashboard
            };
        }
        if (loaded.tickets !== false && Array.isArray(result.tickets)) {
            this.currentTickets = result.tickets;
            this._datasetLoaded.tickets = true;
        }
        if (loaded.assets !== false && Array.isArray(result.assets)) {
            this.currentData = result.assets;
            this._datasetLoaded.assets = true;
            if (typeof ui !== 'undefined' && ui.populateAssetsDropdown) {
                ui.populateAssetsDropdown(this.currentData);
            }
        }
        if (
            loaded.repairHistory !== false &&
            loaded.repair_history !== false &&
            Array.isArray(result.repairHistory)
        ) {
            this._repairHistoryLoadError = '';
            this._backendRepairHistory = result.repairHistory;
            this.currentRepairHistory = this._normalizeSheetRepairHistory(
                this._backendRepairHistory
            );
            this._datasetLoaded.repair_history = true;
        }
        if (loaded.maintenance !== false && Array.isArray(result.maintenance)) {
            this._maintenanceDatabaseRecords = result.maintenance;
            this.currentMaintenancePlan = this._extractMaintenanceDashboardRecords(
                this._maintenanceDatabaseRecords
            );
            this._dashboardMaintenanceSignature =
                this._getMaintenanceDatabaseSignature(
                    this._maintenanceDatabaseRecords
                );
            this._hydrateMaintenanceLocalCache(this._maintenanceDatabaseRecords);
            this._datasetLoaded.maintenance = true;
        }
        const revisions =
            result.revisions && typeof result.revisions === 'object'
                ? result.revisions
                : result.realtime?.domains || {};
        const mergeRevision = (domain) => {
            if (
                Object.prototype.hasOwnProperty.call(revisions, domain) &&
                Number.isFinite(Number(revisions[domain]))
            ) {
                return Number(revisions[domain]);
            }
            return Number(this._bootstrapRevisions[domain]) || 0;
        };
        this._bootstrapRevisions = {
            tickets: mergeRevision('tickets'),
            repair_history: mergeRevision('repair_history'),
            assets: mergeRevision('assets'),
            maintenance: mergeRevision('maintenance'),
            dashboard: mergeRevision('dashboard')
        };
        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.seedState === 'function'
        ) {
            window.itsmRealtime.seedState(
                result.realtime || {
                    revision: Number(result.globalRevision) || 0,
                    domains: this._bootstrapRevisions
                }
            );
        }
        this._bootstrapLoaded = true;
        return true;
    },
    /* Progressive loading */
    async _ensureBootstrap(options = {}) {
        const force = options?.force === true;
        if (this._bootstrapLoaded && !force) {
            return { success: true, cachedInMemory: true };
        }
        if (this._bootstrapPromise && !force) {
            return this._bootstrapPromise;
        }
        if (
            typeof api === 'undefined' ||
            typeof api.getInitialBootstrap !== 'function'
        ) {
            return {
                success: false,
                error: 'api.getInitialBootstrap() is unavailable.'
            };
        }
        const bootstrapPromise = (async () => {
            const result = await api.getInitialBootstrap({
                silent: options?.silent === true,
                role: window.currentUser?.role || 'shared',
                memoryMs: 1500
            });
            if (result?.success) {
                this._applyBootstrapData(result);
            }
            return result;
        })();
        this._bootstrapPromise = bootstrapPromise;
        try {
            return await bootstrapPromise;
        } finally {
            if (this._bootstrapPromise === bootstrapPromise) {
                this._bootstrapPromise = null;
            }
        }
    },
    async _ensureDataset(name, options = {}) {
        const dataset = String(name || '').trim().toLowerCase();
        const force = options?.force === true;
        if (!dataset) {
            return { success: false, error: 'Dataset name is required.' };
        }
        if (this._datasetLoaded[dataset] && !force) {
            return { success: true, cachedInMemory: true, dataset };
        }
        if (this._datasetPromises.has(dataset) && !force) {
            return this._datasetPromises.get(dataset);
        }
        const getters = {
            tickets: 'getBootstrapTickets',
            assets: 'getBootstrapAssets',
            repair_history: 'getBootstrapRepairHistory',
            maintenance: 'getBootstrapMaintenance'
        };
        const method = getters[dataset];
        if (
            typeof api === 'undefined' ||
            !method ||
            typeof api[method] !== 'function'
        ) {
            return {
                success: false,
                error: `Progressive loader unavailable for ${dataset}.`
            };
        }
        const request = (async () => {
            const result = await api[method]({
                silent: options?.silent === true,
                role: window.currentUser?.role || 'shared',
                memoryMs: force ? 0 : 1500
            });
            if (result?.success) {
                this._applyBootstrapData(result);
            }
            return result;
        })();
        this._datasetPromises.set(dataset, request);
        try {
            return await request;
        } finally {
            if (this._datasetPromises.get(dataset) === request) {
                this._datasetPromises.delete(dataset);
            }
        }
    },
    /* Realtime refresh */
    async _refreshDatasetsForDomains(domains, options = {}) {
        const changed = new Set(
            (Array.isArray(domains) ? domains : [domains])
                .map((domain) => String(domain || '').trim().toLowerCase())
                .filter(Boolean)
        );
        const silent = options?.silent !== false;
        const jobs = [];
        if (changed.has('tickets')) {
            jobs.push((async () => {
                const getter = silent && typeof api.getSilent === 'function'
                    ? api.getSilent.bind(api)
                    : api.get.bind(api);
                const result = await getter('getTickets', `&fresh=true&_rt=${Date.now()}`);
                if (result && result.success !== false) {
                    this.currentTickets = this._getSafeArray(result);
                    this._datasetLoaded.tickets = true;
                }
            })());
        }
        if (changed.has('assets')) {
            jobs.push((async () => {
                const result = typeof api.getAimsAssets === 'function'
                    ? await api.getAimsAssets({ silent, force: true })
                    : null;
                if (result?.success) {
                    this.currentData = Array.isArray(result.assets) ? result.assets : [];
                    this._datasetLoaded.assets = true;
                    if (typeof ui !== 'undefined' && ui.populateAssetsDropdown) {
                        ui.populateAssetsDropdown(this.currentData);
                    }
                }
            })());
        }
        if (changed.has('repair_history')) {
            const request = {};
            this._repairHistoryRefreshRequest = request;
            request.promise = (async () => {
                try {
                    const getter = silent && typeof api.getSilent === 'function'
                        ? api.getSilent.bind(api)
                        : api.get.bind(api);
                    const response = await getter('getRepairHistory', `&fresh=true&_rt=${Date.now()}`);
                    if (this._repairHistoryRefreshRequest !== request) {
                        return this._repairHistoryRefreshRequest?.promise;
                    }
                    const result = typeof response === 'string' ? JSON.parse(response) : response;
                    if (!result || result.success === false) {
                        throw new Error(result?.error || result?.message || 'The spreadsheet did not return repair history.');
                    }
                    const lists = [result, result.repairHistory, result.repair_history, result.history,
                        result.records, result.items, result.repairs, result.data, result.data?.history,
                        result.data?.records].filter(Array.isArray);
                    const records = lists.find(rows => rows.length) || lists[0];
                    if (!records) throw new Error('The spreadsheet did not return a repair history list.');
                    this.currentRepairHistory = this._normalizeSheetRepairHistory(records);
                    this._backendRepairHistory = records;
                    this._datasetLoaded.repair_history = true;
                    this._repairHistoryLoadError = '';
                } catch (error) {
                    if (this._repairHistoryRefreshRequest !== request) {
                        return this._repairHistoryRefreshRequest?.promise;
                    }
                    this._repairHistoryLoadError = error.message || 'Repair history could not be loaded.';
                } finally {
                    if (this._repairHistoryRefreshRequest === request) this._repairHistoryRefreshRequest = null;
                }
            })();
            jobs.push(request.promise);
        }
        if (changed.has('maintenance')) {
            jobs.push((async () => {
                const result = await this._fetchLatestMaintenanceDatabaseRecords({
                    silent,
                    force: true
                });
                if (result?.success) {
                    this._maintenanceDatabaseRecords = Array.isArray(result.records)
                        ? result.records
                        : [];
                    this._hydrateMaintenanceLocalCache(this._maintenanceDatabaseRecords);
                    this.currentMaintenancePlan = this._extractMaintenanceDashboardRecords(
                        this._maintenanceDatabaseRecords
                    );
                    this._dashboardMaintenanceSignature =
                        this._getMaintenanceDatabaseSignature(
                            this._maintenanceDatabaseRecords
                        );
                    this._datasetLoaded.maintenance = true;
                }
            })());
        }
        const dashboardNeedsOwnFetch=
            changed.has('dashboard')&&
            !changed.has('tickets')&&
            !changed.has('assets')&&
            !changed.has('repair_history')&&
            !changed.has('maintenance');
        if (dashboardNeedsOwnFetch) {
            jobs.push((async () => {
                const getter=silent&&typeof api.getSilent==='function'?api.getSilent.bind(api):api.get.bind(api);
                const result=await getter('getDashboard','&fresh=true');
                if(result&&typeof result==='object') this._dashboardData={...this._dashboardData,...result};
            })());
        }
        if (jobs.length) {
            await Promise.allSettled(jobs);
        }
    },
    _renderAssetsFromMemory() {
        const assets = Array.isArray(this.currentData) ? this.currentData : [];
        if (typeof views.assets === 'function') {
            views.assets(assets);
        }
        if (typeof ui !== 'undefined' && ui.populateAssetsDropdown) {
            ui.populateAssetsDropdown(assets);
        }
    },
    _renderMaintenanceFromMemory() {
        const result = {
            success: true,
            records: Array.isArray(this._maintenanceDatabaseRecords)
                ? this._maintenanceDatabaseRecords
                : [],
            total: Array.isArray(this._maintenanceDatabaseRecords)
                ? this._maintenanceDatabaseRecords.length
                : 0,
            source: 'router-memory'
        };
        views.maintenance(result);
    },
    _getRouteStorageKey() {
        const path = String(window.location?.pathname || 'itsm');
        const role = String(window.currentUser?.role || 'guest').replace(/\s+/g, '_').toLowerCase();
        return `${this._routeStorageKey}:${role}:${path}`;
    },
    _getPageStateStorageKey(name) {
        const path = String(window.location?.pathname || 'itsm');
        const role = String(window.currentUser?.role || 'guest').replace(/\s+/g, '_').toLowerCase();
        return `${this._pageStateStorageKey}:${role}:${path}:${name}`;
    },
    _getSavedRoute() {
        const fallback = { view: 'dashboard', params: null };
        const key = this._getRouteStorageKey();
        const saved = window.history.state?.[key];
        if (this._isValidView(saved?.view)) return saved;
        try {
            const stored = sessionStorage.getItem(key);
            if (!stored) return fallback;
            // Earlier versions stored just the view name.
            if (this._isValidView(stored)) return { view: stored, params: null };
            const route = JSON.parse(stored);
            return this._isValidView(route?.view) ? route : fallback;
        } catch (error) {
            console.error('Failed to restore saved route:', error);
            return fallback;
        }
    },
    getSavedView() {
        return this.navigation?.view ?? this._getSavedRoute().view;
    },
    _saveCurrentView(view, params) {
        const key = this._getRouteStorageKey();
        const route = { view, params };
        try {
            window.history.replaceState({ ...window.history.state, [key]: route }, '');
        } catch (error) {
            // Session storage can still restore this route.
        }
        try {
            sessionStorage.setItem(key, JSON.stringify(route));
        } catch (error) {
            console.error('Failed to save current route:', error);
        }
    },
    async restoreRoute() {
        if (this.navigation) return true;
        const { view, params } = this._getSavedRoute();
        const loading = this.load(view, params);
        const navigation = this.navigation;
        try {
            return await loading;
        } catch (error) {
            console.error(`Failed to load the saved route "${view}".`, error);
            if (this.isCurrentNavigation(navigation, view)) {
                window.ui?.toast?.('This page could not load. Refresh to try again.', { type: 'error' });
            }
            return false;
        }
    },
    savePageState(name, value) {
        if (!name) return;
        try {
            sessionStorage.setItem(this._getPageStateStorageKey(name), String(value ?? ''));
        } catch (error) {
            console.error('Failed to save page state:', error);
        }
    },
    getPageState(name, fallback = '', allowedValues = null) {
        try {
            const value = sessionStorage.getItem(this._getPageStateStorageKey(name));
            if (!value) return fallback;
            if (Array.isArray(allowedValues) && !allowedValues.includes(value)) return fallback;
            return value;
        } catch (error) {
            console.error('Failed to restore page state:', error);
            return fallback;
        }
    },
    _getSafeArray(apiResponse) {
        if (!apiResponse) return [];
        if (Array.isArray(apiResponse)) return apiResponse;
        if (apiResponse.data && Array.isArray(apiResponse.data)) return apiResponse.data;
        if (apiResponse.items && Array.isArray(apiResponse.items)) return apiResponse.items;
        if (apiResponse.history && Array.isArray(apiResponse.history)) return apiResponse.history;
        if (apiResponse.records && Array.isArray(apiResponse.records)) return apiResponse.records;
        if (apiResponse.repairs && Array.isArray(apiResponse.repairs)) return apiResponse.repairs;
        if (apiResponse.repair_history && Array.isArray(apiResponse.repair_history)) return apiResponse.repair_history;
        if (typeof apiResponse === 'string') {
            try {
                const parsed = JSON.parse(apiResponse);
                if (Array.isArray(parsed)) return parsed;
                return parsed.data || parsed.items || parsed.history || parsed.records || parsed.repairs || parsed.repair_history || [];
            } catch(e) { return []; }
        }
        for (const value of Object.values(apiResponse)) {
            if (Array.isArray(value)) return value;
        }
        return [];
    },
    _normalizeRepairHistoryRecord(record) {
        const getValue = (...keys) => {
            for (const key of keys) {
                if (record && record[key] !== undefined && record[key] !== null) {
                    return record[key];
                }
            }
            return '';
        };
        return {
            ticket_id: getValue('ticket_id', 'ticketId', 'id', 'request_id'),
            asset_id: getValue('asset_id', 'assetId', 'asset', 'asset_code', 'property_no'),
            nature: getValue('nature', 'desc', 'description', 'repair', 'nature_of_repair'),
            amount: getValue('amount', 'cost', 'repair_cost', 'total', 'budget'),
            date: getValue('date', 'date_requested', 'requested_at', 'request_date', 'created'),
            completed_at: getValue('completed_at', 'completedAt', 'date_completed', 'resolved_at', 'closed_at'),
            status: getValue('status', 'repair_status', 'state'),
            requested_by: getValue('requested_by', 'requestedBy', 'requested_by_name', 'requester', 'requestor', 'user', 'from', 'requested_from', 'employee_name', 'name')
        };
    },
    _normalizeRepairHistory(records) {
        return (records || []).map((record) => this._normalizeRepairHistoryRecord(record));
    },
    _isCompletedTicketStatus(status) {
        return this._completedTicketStatuses.includes(status);
    },
    _isOpenTicketStatus(status) {
        return !['Resolved', 'Closed', 'Cancelled'].includes(status);
    },
    _isPendingRepairStatus(status) {
        return ['Pending Inspection', 'In Progress'].includes(status);
    },
    _extractMaintenanceDashboardRecords(source) {
        const records = [];
        const seen = new Set();
        const titleKeys = [
            'title', 'task', 'activity', 'maintenance', 'description', 'item',
            'equipment', 'name', 'checklist', 'particulars', 'work', 'service'
        ];
        const dateKeys = [
            'date', 'schedule_date', 'scheduled_date', 'due_date', 'next_date',
            'nextDue', 'scheduledDate', 'maintenance_date', 'target_date',
            'targetDate', 'inspection_date', 'inspectionDate', 'pm_date',
            'pmDate', 'date_scheduled', 'scheduleDate', 'next_schedule',
            'nextSchedule'
        ];
        const getFirstValue = (object, keys) => {
            for (const key of keys) {
                const value = object?.[key];
                if (value !== undefined && value !== null && String(value).trim() !== '') return value;
            }
            return '';
        };
        const findDateLikeValue = (object) => {
            const direct = getFirstValue(object, dateKeys);
            if (direct) return direct;
            for (const [key, value] of Object.entries(object || {})) {
                if (!/(date|schedule|scheduled|due)/i.test(key)) continue;
                if (value === undefined || value === null || typeof value === 'object') continue;
                if (String(value).trim()) return value;
            }
            return '';
        };
        const parseDate = (value) => {
            if (!value) return null;
            const parsed = value instanceof Date ? value : new Date(value);
            return Number.isNaN(parsed.getTime()) ? null : parsed;
        };
        const visit = (value, context = {}) => {
            if (value === undefined || value === null) return;
            if (Array.isArray(value)) {
                value.forEach((item) => visit(item, context));
                return;
            }
            if (typeof value !== 'object') return;
            if (seen.has(value)) return;
            seen.add(value);
            const title = getFirstValue(value, titleKeys);
            const date = findDateLikeValue(value);
            const status = value.status || value.state || value.remarks || value.result || '';
            const asset = value.asset || value.asset_name || value.assetName || value.asset_id ||
                value.property_no || value.equipment || value.location || value.area || '';
            if (title && date) {
                records.push({
                    ...value,
                    title,
                    date,
                    status,
                    asset,
                    module: value.module || value.form || value.type || context.module || '',
                    formType: context.formType || '',
                    formName: context.formName || context.module || '',
                    savedBy: context.savedBy || '',
                    period: context.period || '',
                    lastUpdated: context.lastUpdated || ''
                });
            }
            for (const [key, nested] of Object.entries(value)) {
                if (nested && typeof nested === 'object') {
                    visit(nested, { ...context, module: context.module || key });
                }
            }
        };
        const databaseRecords = Array.isArray(source)
            ? source
            : (Array.isArray(source?.records) ? source.records : []);
        databaseRecords.forEach((databaseRecord, index) => {
            if (!databaseRecord || typeof databaseRecord !== 'object') return;
            const formType = String(databaseRecord.formType || databaseRecord.form_type || '').trim();
            const formName = String(
                databaseRecord.formName ||
                databaseRecord.form_name ||
                formType.replace(/_/g, ' ') ||
                `Maintenance Form ${index + 1}`
            ).trim();
            const savedBy = String(databaseRecord.savedBy || databaseRecord.saved_by || '').trim();
            const savedByRole = String(databaseRecord.savedByRole || databaseRecord.saved_by_role || '').trim();
            const period = String(databaseRecord.period || '').trim();
            const lastUpdatedRaw = databaseRecord.lastUpdated || databaseRecord.last_updated ||
                databaseRecord.updatedAt || databaseRecord.updated_at || databaseRecord.createdAt || '';
            const lastUpdated = parseDate(lastUpdatedRaw);
            if (lastUpdated) {
                const updateDetails = [
                    savedBy ? `Updated by ${savedBy}` : 'Maintenance plan updated',
                    savedByRole,
                    period ? `Period: ${period}` : ''
                ].filter(Boolean).join(' • ');
                records.push({
                    id: databaseRecord.recordId || databaseRecord.record_id || `${formType || 'maintenance'}-${index}`,
                    title: formName,
                    date: lastUpdated.toISOString(),
                    status: 'Updated',
                    asset: updateDetails,
                    module: formType,
                    formType,
                    formName,
                    savedBy,
                    savedByRole,
                    period,
                    lastUpdated: lastUpdated.toISOString(),
                    isUpdateNotice: true
                });
            }
            const formData = databaseRecord.data || databaseRecord.formData || databaseRecord.form_data || {};
            visit(formData, {
                module: formName,
                formType,
                formName,
                savedBy,
                period,
                lastUpdated: lastUpdated ? lastUpdated.toISOString() : ''
            });
        });
        if (databaseRecords.length === 0) visit(source);
        const unique = new Map();
        records.forEach((record, index) => {
            const key = [
                record.id || record.record_id || record.maintenance_id || '',
                record.title || '',
                record.date || '',
                record.asset || '',
                record.module || ''
            ].join('|') || `maintenance-${index}`;
            if (!unique.has(key)) unique.set(key, record);
        });
        return Array.from(unique.values());
    },
    async _fetchLatestMaintenanceDatabaseRecords(options = {}) {
        const result = (typeof maintenanceCloud !== 'undefined' &&
            typeof maintenanceCloud.getLatestDatabaseRecords === 'function')
            ? await maintenanceCloud.getLatestDatabaseRecords({
                role: 'shared',
                force: options?.force === true,
                silent: options?.silent === true
            })
            : (
                options?.silent && typeof api.getSilent === 'function'
                    ? await api.getSilent(
                        'getMaintenanceForms',
                        options?.force === true
                            ? '&role=shared&fresh=1'
                            : '&role=shared'
                    )
                    : await api.get(
                        'getMaintenanceForms',
                        options?.force === true
                            ? '&role=shared&fresh=1'
                            : '&role=shared'
                    )
            );
        return result?.success
            ? { ...result, records: Array.isArray(result.records) ? result.records : [] }
            : { success: false, records: [], error: result?.message || result?.error || 'Maintenance database unavailable.' };
    },
    _getMaintenanceDatabaseSignature(records) {
        return (records || []).map((record) => [
            record?.recordId || record?.record_id || '',
            record?.lastUpdated || record?.last_updated || record?.updatedAt || '',
            record?.savedBy || record?.saved_by || ''
        ].join('|')).sort().join('||');
    },
    _stopDashboardMaintenanceWatcher() {
        if (this._dashboardMaintenanceRefreshTimer) {
            clearInterval(this._dashboardMaintenanceRefreshTimer);
            this._dashboardMaintenanceRefreshTimer = null;
        }
    },
    _startDashboardMaintenanceWatcher() {
        this._stopDashboardMaintenanceWatcher();
        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.checkNow === 'function'
        ) {
            return;
        }
        this._dashboardMaintenanceRefreshTimer = setInterval(async () => {
            if (this._dashboardMaintenanceRefreshBusy || this.getSavedView() !== 'dashboard') return;
            const navigation = this.navigation;
            this._dashboardMaintenanceRefreshBusy = true;
            try {
                const result = await this._fetchLatestMaintenanceDatabaseRecords();
                if (!result.success) return;
                const signature = this._getMaintenanceDatabaseSignature(result.records);
                if (signature !== this._dashboardMaintenanceSignature && this.isCurrentNavigation(navigation, 'dashboard')) {
                    await this.loadDashboard({ navigation });
                }
            } catch (error) {
                console.warn('Dashboard maintenance refresh failed:', error);
            } finally {
                this._dashboardMaintenanceRefreshBusy = false;
            }
        }, 30000);
    },
    _buildLiveDashboardData(baseData, tickets, assets, maintenance = []) {
        const safeTickets = tickets || [];
        const safeAssets = assets || [];
        const safeMaintenance = maintenance || [];
        const repairHistoryStatus = this._repairHistoryRefreshRequest
            ? 'loading'
            : this._repairHistoryLoadError
                ? 'unavailable'
                : this._datasetLoaded.repair_history ? 'ready' : 'loading';
        const resolvedRepairs = repairHistoryStatus === 'ready'
            ? this._normalizeSheetRepairHistory(this._backendRepairHistory)
                .filter(record => this._isCompletedTicketStatus(record.status))
            : [];
        return {
            ...(baseData || {}),
            open_tickets: safeTickets.filter((ticket) => this._isOpenTicketStatus(ticket?.status)).length,
            pending_repairs: safeTickets.filter((ticket) => this._isPendingRepairStatus(ticket?.status)).length,
            resolved_tickets: repairHistoryStatus === 'ready' ? resolvedRepairs.length : null,
            repairHistoryStatus,
            resolvedRepairs,
            total_assets: safeAssets.length || (baseData?.total_assets || 0),
            tickets: safeTickets,
            assets: safeAssets,
            maintenance: safeMaintenance
        };
    },
    _isEditingField() {
        const active = document.activeElement;
        if (!active) return false;
        return (
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) &&
            !active.disabled &&
            !active.readOnly
        );
    },
    _captureViewUiState(view) {
        const state = {
            scrollTop: document.getElementById('app-content')?.scrollTop || 0
        };
        if (view === 'tickets') {
            state.incidentCategory =
                document.getElementById('incident-asset-category-filter')?.value || '';
        }
        if (view === 'repair_history') {
            state.repairHistoryCategory =
                document.getElementById('repair-history-asset-category-filter')?.value || '';
        }
        if (view === 'assets') {
            state.assetSearch =
                document.getElementById('asset-search')?.value || '';
            state.assetCategory =
                document.getElementById('asset-category-filter')?.value || '';
        }
        if (view === 'maintenance') {
            state.maintenanceSelector =
                document.getElementById('form-selector')?.value ||
                document.getElementById('user-maintenance-selector')?.value ||
                '';
        }
        return state;
    },
    _restoreViewUiState(view, state, navigation) {
        window.requestAnimationFrame(() => {
            if (!this.isCurrentNavigation(navigation, view)) return;
            if (view === 'tickets' && state.incidentCategory) {
                const selector = document.getElementById('incident-asset-category-filter');
                if (selector) {
                    selector.value = state.incidentCategory;
                    if (typeof views.filterIncidentConsoleByAssetType === 'function') {
                        views.filterIncidentConsoleByAssetType(state.incidentCategory);
                    }
                }
            }
            if (view === 'repair_history' && state.repairHistoryCategory) {
                const selector = document.getElementById('repair-history-asset-category-filter');
                if (selector) {
                    selector.value = state.repairHistoryCategory;
                    if (typeof views.filterRepairHistoryByAssetType === 'function') {
                        views.filterRepairHistoryByAssetType(state.repairHistoryCategory);
                    }
                }
            }
            if (view === 'assets') {
                const search = document.getElementById('asset-search');
                const category = document.getElementById('asset-category-filter');
                if (search && state.assetSearch !== undefined) {
                    search.value = state.assetSearch;
                }
                if (category && state.assetCategory) {
                    category.value = state.assetCategory;
                }
                window.assetManager?.filterTable();
            }
            if (view === 'maintenance' && state.maintenanceSelector) {
                const selector =
                    document.getElementById('form-selector') ||
                    document.getElementById('user-maintenance-selector');
                if (selector) {
                    selector.value = state.maintenanceSelector;
                }
            }
            const content = document.getElementById('app-content');
            if (content && Number.isFinite(Number(state.scrollTop))) {
                content.scrollTop = Number(state.scrollTop) || 0;
            }
        });
    },
    async refreshRealtimeDomains(domains, options = {}) {
        const normalizedDomains = Array.from(
            new Set(
                (Array.isArray(domains) ? domains : [domains])
                    .map((domain) => String(domain || '').trim().toLowerCase())
                    .filter(Boolean)
            )
        );
        if (!normalizedDomains.length) return;
        normalizedDomains.forEach((domain) => {
            this._realtimeQueuedDomains.add(domain);
        });
        if (this._realtimeRefreshBusy) return;
        this._realtimeRefreshBusy = true;
        try {
            await new Promise((resolve) =>
                window.setTimeout(resolve, this._realtimeRefreshDebounceMs)
            );
            const batch = Array.from(this._realtimeQueuedDomains);
            this._realtimeQueuedDomains.clear();
            const navigation = this.navigation;
            const view = this.getSavedView();
            const relevantByView = {
                dashboard: ['dashboard', 'tickets', 'repair_history', 'assets', 'maintenance'],
                tickets: ['tickets', 'repair_history', 'assets'],
                assets: ['assets', 'repair_history'],
                maintenance: ['maintenance'],
                repair_history: ['repair_history', 'tickets', 'assets']
            };
            const relevant = batch.some((domain) =>
                (relevantByView[view] || []).includes(domain)
            );
            if (!relevant) return;
            if (
                options.preserveUiState !== false &&
                view === 'maintenance' &&
                this._isEditingField()
            ) {
                if (
                    typeof window !== 'undefined' &&
                    window.itsmRealtime &&
                    typeof window.itsmRealtime._showDeferredUpdateIndicator === 'function'
                ) {
                    window.itsmRealtime._showDeferredUpdateIndicator(batch);
                }
                return;
            }
            const uiState = options.preserveUiState === false
                ? {}
                : this._captureViewUiState(view);
            const refreshed = await this._refreshViewRealtime(view, batch, navigation, uiState);
            if (!refreshed) return;
            if (!this.isCurrentNavigation(navigation, view)) return;
            if (options.preserveUiState !== false) {
                this._restoreViewUiState(view, uiState, navigation);
            }
            this._realtimeLastRefreshAt = Date.now();
        } catch (error) {
            console.error('Realtime router refresh failed:', error);
        } finally {
            this._realtimeRefreshBusy = false;
            if (this._realtimeQueuedDomains.size) {
                const queued = Array.from(this._realtimeQueuedDomains);
                this._realtimeQueuedDomains.clear();
                await this.refreshRealtimeDomains(queued, options);
            }
        }
    },
    async _refreshViewRealtime(view, domains, navigation, uiState) {
        await this._refreshDatasetsForDomains(domains, { silent: true });
        if (!this.isCurrentNavigation(navigation, view)) return;
        if (view === 'maintenance' && uiState.maintenanceSelector &&
            this._captureViewUiState(view).maintenanceSelector !== uiState.maintenanceSelector) return;
        switch (view) {
            case 'dashboard':
                views.dashboard(this._buildLiveDashboardData(
                    this._dashboardData,
                    this.currentTickets,
                    this.currentData,
                    this.currentMaintenancePlan
                ));
                this._startDashboardMaintenanceWatcher();
                break;
            case 'tickets':
                views.tickets(
                    (this.currentTickets || []).filter(
                        (ticket) => this._isOpenTicketStatus(ticket?.status)
                    )
                );
                break;
            case 'assets':
                this._renderAssetsFromMemory();
                break;
            case 'maintenance':
                this._renderMaintenanceFromMemory();
                break;
            case 'repair_history':
                this.currentRepairHistory = this._normalizeSheetRepairHistory(
                    this._backendRepairHistory
                );
                views.repairHistory(this.currentRepairHistory, navigation?.params ?? null);
                if (this._repairHistoryLoadError) this._notifyRepairHistoryLoadFailure();
                break;
            default:
                break;
        }
        return true;
    },
    /* Route entry */
    async load(view, params = null, options = {}) {
        if (!this._isValidView(view)) {
            console.warn('Router: Unknown view:', view);
            view = 'dashboard';
        }
        const navigation = { view, params };
        this.navigation = navigation;
        this._saveCurrentView(view, params);
        if (view !== 'dashboard') this._stopDashboardMaintenanceWatcher();
        if (typeof ui !== 'undefined') ui.setActiveNav?.(view);

        const adminView = this._adminViews[view];
        const showLoader = !this._canRenderViewFromMemory(view) && view !== 'assets' && view !== 'request-repair' && !adminView;
        if (showLoader && typeof ui !== 'undefined') ui.showLoader?.();
        const loadOptions = { ...options, navigation };
        try {
            switch (view) {
                case 'dashboard': await this.loadDashboard(loadOptions); break;
                case 'tickets': await this.loadTickets(loadOptions); break;
                case 'assets': await this.loadAssets(loadOptions); break;
                case 'maintenance': await this.loadMaintenance(loadOptions); break;
                case 'repair_history': await this.loadRepairHistory(params, loadOptions); break;
                case 'request-repair': await window.renderRepairRequestForm(navigation); break;
                default: if (adminView) await views[adminView]();
            }
        } finally {
            if (this.isCurrentNavigation(navigation) && typeof ui !== 'undefined') ui.hideLoader?.();
        }
        return this.isCurrentNavigation(navigation);
    },
    /* View loaders */
    async loadDashboard(options = {}) {
        const navigation = options.navigation ?? this.navigation;
        const isCurrent = () => this.isCurrentNavigation(navigation, 'dashboard');
        if (!isCurrent()) return;
        if (typeof ui !== 'undefined' && ui.setPageTitle) {
            ui.setPageTitle('Executive Dashboard');
        }
        const renderDashboard = () => {
            if (!isCurrent()) return;
            views.dashboard(this._buildLiveDashboardData(
                this._dashboardData,
                this.currentTickets,
                this.currentData,
                this.currentMaintenancePlan
            ));
        };
        try {
            const bootstrap = await this._ensureBootstrap({
                silent: options?.silent === true,
                force: options?.force === true
            });
            if (!bootstrap?.success && !this._bootstrapLoaded) {
                throw new Error(
                    bootstrap?.error || 'ITSM Bootstrap could not be loaded.'
                );
            }
            if (!isCurrent()) return;
            const repairHistoryRefresh = this._refreshDatasetsForDomains(['repair_history'], { silent: true });
            renderDashboard();
            void repairHistoryRefresh.then(renderDashboard)
                .catch(error => console.warn('Dashboard repair history refresh failed:', error));
            this._startDashboardMaintenanceWatcher();
            if (options?.deferSecondary !== false) {
                const loadSecondaryDashboardData = async () => {
                    const jobs = [];
                    if (!this._datasetLoaded.assets) {
                        jobs.push(this._ensureDataset('assets', { silent: true }));
                    }
                    if (!this._datasetLoaded.maintenance) {
                        jobs.push(this._ensureDataset('maintenance', { silent: true }));
                    }
                    if (!jobs.length) return;
                    await Promise.allSettled(jobs);
                    renderDashboard();
                };
                if ('requestIdleCallback' in window) {
                    window.requestIdleCallback(
                        () => loadSecondaryDashboardData(),
                        { timeout: 1800 }
                    );
                } else {
                    window.setTimeout(loadSecondaryDashboardData, 0);
                }
            }
        } catch (error) {
            if (!isCurrent()) return;
            console.error('API Error (Dashboard):', error);
            views.dashboard({
                open_tickets: 0,
                pending_repairs: 0,
                resolved_tickets: null,
                repairHistoryStatus: 'unavailable',
                total_assets: 0,
                tickets: [],
                assets: [],
                maintenance: []
            });
        }
    },
    async loadTickets(options = {}) {
        const navigation = options.navigation ?? this.navigation;
        const isCurrent = () => this.isCurrentNavigation(navigation, 'tickets');
        if (!isCurrent()) return;
        if (typeof ui !== 'undefined' && ui.setPageTitle) {
            ui.setPageTitle('Incident Console');
        }
        try {
            if (options?.force === true || options?.realtime === true) {
                await this._refreshDatasetsForDomains(['tickets'], {
                    silent: options?.silent === true
                });
            } else {
                const result = await this._ensureDataset('tickets', {
                    silent: options?.silent === true
                });
                if (!result?.success && !this._datasetLoaded.tickets) {
                    throw new Error(result?.error || 'Tickets could not be loaded.');
                }
            }
            if (!isCurrent()) return;
            views.tickets(
                (this.currentTickets || []).filter(
                    (ticket) => this._isOpenTicketStatus(ticket?.status)
                )
            );
        } catch (error) {
            if (!isCurrent()) return;
            console.error('API Error (Tickets):', error);
            views.tickets([]);
        }
    },
    async loadAssets(options = {}) {
        const navigation = options.navigation ?? this.navigation;
        const isCurrent = () => this.isCurrentNavigation(navigation, 'assets');
        if (!isCurrent()) return;
        if (typeof ui !== 'undefined' && ui.setPageTitle) {
            ui.setPageTitle('AIMS Asset Registry');
        }
        try {
            if (options?.force === true || options?.realtime === true) {
                await this._refreshDatasetsForDomains(['assets'], {
                    silent: options?.silent === true
                });
            } else {
                const result = await this._ensureDataset('assets', {
                    silent: options?.silent === true
                });
                if (!result?.success && !this._datasetLoaded.assets) {
                    throw new Error(result?.error || 'Assets could not be loaded.');
                }
            }
            if (!isCurrent()) return;
            this._renderAssetsFromMemory();
        } catch (error) {
            if (!isCurrent()) return;
            console.error('API Error (Assets):', error);
            if (typeof views.assets === 'function') {
                views.assets([]);
            }
        }
    },
    async loadMaintenance(options = {}) {
        const navigation = options.navigation ?? this.navigation;
        const isCurrent = () => this.isCurrentNavigation(navigation, 'maintenance');
        if (!isCurrent()) return;
        if (typeof ui !== 'undefined' && ui.setPageTitle) {
            ui.setPageTitle('TESDA Maintenance Schedule CY 2026');
        }
        try {
            if (options?.force === true || options?.realtime === true) {
                await this._refreshDatasetsForDomains(['maintenance'], {
                    silent: options?.silent === true
                });
            } else {
                const result = await this._ensureDataset('maintenance', {
                    silent: options?.silent === true
                });
                if (!result?.success && !this._datasetLoaded.maintenance) {
                    throw new Error(
                        result?.error || 'Maintenance records could not be loaded.'
                    );
                }
            }
            if (!isCurrent()) return;
            this._renderMaintenanceFromMemory();
        } catch (error) {
            if (!isCurrent()) return;
            console.error('API Error (Maintenance):', error);
            views.maintenance();
        }
    },
    async getRepairHistoryRecords(options = {}) {
        if (options?.force === true || options?.realtime === true || this._repairHistoryLoadError) {
            await this._refreshDatasetsForDomains(['repair_history'], {
                silent: options?.silent === true
            });
            if (this._repairHistoryLoadError) throw new Error(this._repairHistoryLoadError);
        } else {
            const result = await this._ensureDataset('repair_history', {
                silent: options?.silent === true
            });
            if (!result?.success || !this._datasetLoaded.repair_history || this._repairHistoryLoadError) {
                throw new Error(
                    this._repairHistoryLoadError || result?.error || 'Repair history could not be loaded.'
                );
            }
        }
        this.currentRepairHistory = this._normalizeSheetRepairHistory(
            this._backendRepairHistory
        );
        return this.currentRepairHistory;
    },
    _notifyRepairHistoryLoadFailure() {
        if (typeof ui === 'undefined' || typeof ui.toast !== 'function') return;
        ui.toast(this._datasetLoaded.repair_history
            ? 'Could not refresh repair history. Showing the last loaded spreadsheet records.'
            : 'Could not load repair history from the spreadsheet.', { type: 'error' });
    },
    async loadRepairHistory(assetId = null, options = {}) {
        const navigation = options.navigation ?? this.navigation;
        const isCurrent = () => this.isCurrentNavigation(navigation, 'repair_history');
        if (!isCurrent()) return;
        if(typeof ui !== 'undefined' && ui.setPageTitle) {
            ui.setPageTitle(Array.isArray(assetId?.followupIds) ? 'Repair History Follow-Ups' :
                assetId ? `History for ${assetId}` : 'Consolidated Repair History');
        }
        try {
            const completedHistory = await this.getRepairHistoryRecords(options);
            if (!isCurrent()) return;
            views.repairHistory(completedHistory, assetId);
        } catch (error) {
            if (!isCurrent()) return;
            console.error("API Error (Repair History):", error);
            views.repairHistory(this.currentRepairHistory, assetId);
            this._notifyRepairHistoryLoadFailure();
        }
    }
};
window.router = router;
