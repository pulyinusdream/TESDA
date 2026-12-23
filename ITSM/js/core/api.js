/**
 * TESDA-ALBAY ITSM API
 * Progressive bootstrap and deduplicated, signed-in database requests.
 */
/* Core API */
const api = {
    _pendingGets: new Map(),
    _bootstrapMemory: new Map(),
    _getMemory: new Map(),
    _getMemoryTtlMs: 2500,
    _getArray(value) {
        if (!value) return [];
        if (Array.isArray(value)) return value;
        for (const item of Object.values(value)) {
            if (Array.isArray(item)) return item;
        }
        return [];
    },
    _getAssetCategory(asset) {
        const uacs = String(asset.uacs || '');
        const desc = String(asset.desc || '').toLowerCase();
        const ictCodes = ['1060503000', '5020321002'];
        const ictTerms = ['computer', 'laptop', 'printer', 'ups', 'switch', 'server', 'hard drive', 'signature pad', 'usb'];
        if (ictCodes.includes(uacs) || ictTerms.some((term) => desc.includes(term))) {
            return 'IT Equipment';
        }
        return 'General Equipment';
    },
    _normalizeAimsAsset(asset, source) {
        const status = asset.status || asset.remarks || 'Active';
        const assignedUser = asset.accountable || String(asset.remarks || '').replace(/^Issued to\s+/i, '') || 'Unassigned';
        return {
            id: asset.propNo || asset.id || '',
            source,
            property_no: asset.propNo || asset.id || '',
            article: asset.desc || 'Asset',
            name: asset.desc || 'Asset',
            brand: asset.fundCode || asset.uacs || source,
            category: this._getAssetCategory(asset),
            user: assignedUser,
            accountable: assignedUser,
            date: asset.dateAcquired || '',
            status,
            cost: asset.cost || 0,
            raw: asset
        };
    },
    _notifyRealtimeFromResponse(action, result) {
        try {
            const realtime = result?.realtime;
            if (!realtime) return;
            if (
                typeof window !== 'undefined' &&
                window.itsmRealtime &&
                typeof window.itsmRealtime.acceptMutationResponse === 'function'
            ) {
                window.itsmRealtime.acceptMutationResponse({
                    action,
                    realtime,
                    response: result
                });
            }
        } catch (error) {
            console.warn('Realtime mutation response hook failed:', error);
        }
    },
    async _fetchJson(url, options = {}, timeoutMs = 30000) {
        const controller = typeof AbortController !== 'undefined'
            ? new AbortController()
            : null;
        const timer = controller
            ? window.setTimeout(() => controller.abort(), timeoutMs)
            : null;
        try {
            const response = await fetch(url, {
                ...options,
                ...(controller ? { signal: controller.signal } : {})
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return await response.json();
        } finally {
            if (timer) window.clearTimeout(timer);
        }
    },
    _isFreshGetParams(params='') {
        const query=new URLSearchParams(String(params||'').replace(/^[?&]+/,''));
        const fresh=String(query.get('fresh')||query.get('force')||'').trim().toLowerCase();
        return fresh==='true'||fresh==='1'||fresh==='yes';
    },
    _getReadMemoryKey(action,params='') {
        return `${String(action||'').trim()}::${String(params||'').replace(/^[?&]+/,'')}`;
    },
    _getReadMemory(action,params='') {
        if(this._isFreshGetParams(params)) return null;
        const key=this._getReadMemoryKey(action,params);
        const cached=this._getMemory.get(key);
        if(!cached) return null;
        if(Date.now()-cached.savedAt>this._getMemoryTtlMs){
            this._getMemory.delete(key);
            return null;
        }
        return cached.data;
    },
    _setReadMemory(action,params,data) {
        if(this._isFreshGetParams(params)) return;
        const cacheableActions=new Set([
            'getDashboard',
            'getTickets',
            'getRepairHistory',
            'getAssets',
            'getRealtimeState',
            'getMaintenanceForms'
        ]);
        if(!cacheableActions.has(String(action||''))) return;
        this._getMemory.set(this._getReadMemoryKey(action,params),{
            savedAt:Date.now(),
            data
        });
        if(this._getMemory.size>80){
            const oldest=this._getMemory.keys().next().value;
            if(oldest) this._getMemory.delete(oldest);
        }
    },
    _invalidateReadMemory(domains=[]) {
        const normalized=(Array.isArray(domains)?domains:[domains])
            .map((domain)=>String(domain||'').trim().toLowerCase())
            .filter(Boolean);
        if(!normalized.length){
            this._getMemory.clear();
            return;
        }
        const actionByDomain={
            tickets:['getTickets','getDashboard'],
            repair_history:['getRepairHistory','getDashboard'],
            assets:['getAssets','getDashboard'],
            maintenance:['getMaintenanceForms','getDashboard'],
            dashboard:['getDashboard']
        };
        const actions=new Set();
        normalized.forEach((domain)=>(actionByDomain[domain]||[]).forEach((action)=>actions.add(action)));
        if(!actions.size) return;
        Array.from(this._getMemory.keys()).forEach((key)=>{
            const action=String(key).split('::')[0];
            if(actions.has(action)) this._getMemory.delete(key);
        });
    },
    _normalizeBootstrapResult(result) {
        if (!result || result.success !== true) {
            return {
                success: false,
                profile: '',
                loaded: {},
                dashboard: {},
                tickets: [],
                repairHistory: [],
                assets: [],
                maintenance: [],
                realtime: null,
                revisions: {},
                meta: {},
                error: result?.message || result?.error || 'ITSM Bootstrap is unavailable.'
            };
        }
        const revisions = result.revisions && typeof result.revisions === 'object'
            ? result.revisions
            : {};
        const normalizedRevisions = {
            tickets: Number(revisions.tickets) || 0,
            repair_history: Number(revisions.repair_history) || 0,
            assets: Number(revisions.assets) || 0,
            maintenance: Number(revisions.maintenance) || 0,
            dashboard: Number(revisions.dashboard) || 0
        };
        const realtime = result.realtime && typeof result.realtime === 'object'
            ? result.realtime
            : {
                revision: Number(result.globalRevision) || 0,
                domains: normalizedRevisions,
                updatedAt: '',
                lastEvent: null
            };
        const realtimeDomains = realtime.domains && typeof realtime.domains === 'object'
            ? realtime.domains
            : normalizedRevisions;
        return {
            success: true,
            generatedAt: result.generatedAt || '',
            profile: result.profile || 'full',
            requestedDatasets: Array.isArray(result.requestedDatasets)
                ? result.requestedDatasets
                : [],
            loaded: result.loaded && typeof result.loaded === 'object'
                ? result.loaded
                : {
                    tickets: true,
                    assets: true,
                    repairHistory: true,
                    maintenance: true
                },
            dashboard: result.dashboard && typeof result.dashboard === 'object'
                ? result.dashboard
                : {},
            tickets: Array.isArray(result.tickets) ? result.tickets : [],
            repairHistory: Array.isArray(result.repairHistory)
                ? result.repairHistory
                : [],
            assets: Array.isArray(result.assets) ? result.assets : [],
            maintenance: Array.isArray(result.maintenance)
                ? result.maintenance
                : [],
            revisions: normalizedRevisions,
            realtime: {
                revision: Number(realtime.revision) || 0,
                domains: {
                    tickets: Number(realtimeDomains.tickets) || 0,
                    repair_history: Number(realtimeDomains.repair_history) || 0,
                    assets: Number(realtimeDomains.assets) || 0,
                    maintenance: Number(realtimeDomains.maintenance) || 0,
                    dashboard: Number(realtimeDomains.dashboard) || 0
                },
                updatedAt: realtime.updatedAt || '',
                lastEvent: realtime.lastEvent && typeof realtime.lastEvent === 'object'
                    ? realtime.lastEvent
                    : null
            },
            meta: result.meta && typeof result.meta === 'object'
                ? result.meta
                : {}
        };
    },
    _bootstrapKey(options, role) {
        const include = Array.isArray(options?.include)
            ? options.include.join(',')
            : String(options?.include || '').trim();
        const exclude = Array.isArray(options?.exclude)
            ? options.exclude.join(',')
            : String(options?.exclude || '').trim();
        return [
            String(role || 'shared').toLowerCase(),
            String(options?.profile || 'full').toLowerCase(),
            include.toLowerCase(),
            exclude.toLowerCase()
        ].join('::');
    },
    /* Progressive bootstrap */
    async getBootstrap(options = {}) {
        const silent = options?.silent === true;
        if (!this._getAuthenticatedSession()) return this._normalizeBootstrapResult(this._sessionRequired());
        const role = String(
            options?.role ||
            window.currentUser?.role ||
            'shared'
        ).trim() || 'shared';
        const profile = String(options?.profile || 'full')
            .trim()
            .toLowerCase() || 'full';
        const params = new URLSearchParams();
        params.set('role', role);
        params.set('profile', profile);
        if (options?.include) {
            params.set(
                'include',
                Array.isArray(options.include)
                    ? options.include.join(',')
                    : String(options.include)
            );
        }
        if (options?.exclude) {
            params.set(
                'exclude',
                Array.isArray(options.exclude)
                    ? options.exclude.join(',')
                    : String(options.exclude)
            );
        }
        const memoryMs = Math.max(0, Number(options?.memoryMs) || 0);
        const memoryKey = this._bootstrapKey(options, role);
        if (memoryMs > 0) {
            const cached = this._bootstrapMemory.get(memoryKey);
            if (cached && Date.now() - cached.savedAt <= memoryMs) {
                return cached.data;
            }
        }
        const result = silent
            ? await this.getSilent('getITSMBootstrap', params.toString())
            : await this.get('getITSMBootstrap', params.toString());
        const normalized = this._normalizeBootstrapResult(result);
        if (normalized.success && memoryMs > 0) {
            this._bootstrapMemory.set(memoryKey, {
                savedAt: Date.now(),
                data: normalized
            });
        }
        return normalized;
    },
    getInitialBootstrap(options = {}) {
        return this.getBootstrap({ ...options, profile: 'initial' });
    },
    getBootstrapTickets(options = {}) {
        return this.getBootstrap({ ...options, profile: 'tickets' });
    },
    getBootstrapAssets(options = {}) {
        return this.getBootstrap({ ...options, profile: 'assets' });
    },
    getBootstrapRepairHistory(options = {}) {
        return this.getBootstrap({ ...options, profile: 'repair_history' });
    },
    getBootstrapMaintenance(options = {}) {
        return this.getBootstrap({ ...options, profile: 'maintenance' });
    },
    clearBootstrapMemory() {
        this._bootstrapMemory.clear();
        this._getMemory.clear();
    },
    async getAimsData(type) {
        const source = type === 'ta_ppe' ? 'PPE' : type === 'ta_semi_inv' ? 'SEMI' : '';
        if (!source) throw new Error('The requested AIMS dataset was not imported.');
        const result = await this.getAimsAssets({ silent: true });
        return {
            success: true,
            data: result.assets.filter(asset => String(asset.source || '').toUpperCase() === source)
                .map(asset => asset.raw || asset)
        };
    },
    async saveAimsData(type, data) {
        throw new Error('Use the Supabase asset register, edit, or delete actions for AIMS assets.');
    },
    async getAimsAssets(options = {}) {
        const silent = options?.silent === true;
        const params = options.force === true ? 'fresh=true' : '';
        const result = silent
            ? await this.getSilent('getAssets', params)
            : await this.get('getAssets', params);
        if (!result || result.success !== true) {
            throw new Error(
                result?.message ||
                result?.error ||
                'The ITSM backend could not load the Semi-Expendable assets.'
            );
        }
        return {
            success: true,
            assets: Array.isArray(result.assets) ? result.assets : [],
            total: Number(result.total) || 0,
            sheet: result.sheet || 'Semi-Expendable',
            warnings: Array.isArray(result.warnings) ? result.warnings : []
        };
    },
    rememberRepairSession(user, token) {
        this.clearBootstrapMemory();
        this._pendingGets.clear();
        this._sessionNoticeShown = false;
        const key = 'itsm_repair_session';
        sessionStorage.removeItem(key);
        if (!token || !user?.userId) return;
        sessionStorage.setItem(key, JSON.stringify({ userId: user.userId, token }));
    },
    _getRepairSession() {
        try {
            return JSON.parse(sessionStorage.getItem('itsm_repair_session') || 'null');
        } catch (error) {
            return null;
        }
    },
    _getAuthenticatedSession(user = window.currentUser) {
        const session = this._getRepairSession();
        return session?.token && session.userId === user?.userId ? session : null;
    },
    hasAuthenticatedSession(user) {
        return Boolean(this._getAuthenticatedSession(user));
    },
    _sessionRequired() {
        const message = 'Sign in again to access ITSM records.';
        const showNotice = window.dispatchEvent(new Event('itsm:session-required', { cancelable: true }));
        if (showNotice && !this._sessionNoticeShown && typeof ui !== 'undefined' && typeof ui.toast === 'function') {
            this._sessionNoticeShown = true;
            ui.toast(message, { type: 'error' });
        }
        return { success: false, code: 'repair_session_required', message, error: message };
    },
    async endRepairSession() {
        const session = this._getRepairSession();
        this.rememberRepairSession(null, null);
        if (!session?.token) return;
        await this._postInternal('endRepairSession', { repair_session_token: session.token }, {
            silent: true,
            timeoutMs: 8000
        });
    },
    async login(username, password) {
        const response = await this.post('login', { username, password });
        if (response && response.success) {
            this.rememberRepairSession(response.user, response.repairSessionToken);
            sessionStorage.setItem('itsm_current_user', JSON.stringify(response.user));
            localStorage.setItem('itsm_user', JSON.stringify(response.user));
            if (response.user.role === 'IT Focal') {
                localStorage.setItem('itsm_admin_user', JSON.stringify(response.user));
            } else if (response.user.role === 'IT Personnel') {
                localStorage.setItem('itsm_it_user', JSON.stringify(response.user));
            } else {
                localStorage.setItem('itsm_regular_user', JSON.stringify(response.user));
            }
            window.currentUser = response.user;
            return { success: true, role: response.user.role };
        }
        return {
            success: false,
            message: response ? response.message : 'Server unreachable'
        };
    },
    /* Mutations */
    _maintenanceWrites: [],
    _maintenanceWriteTimer: null,
    _activeMaintenanceWrite: null,
    _maintenanceWriteStatus: null,
    _maintenanceWriteBatchSize: 20,
    _maintenanceAutosaveTimers: new Map(),
    scheduleMaintenanceAutosave(formType, period, run, delay) {
        const key = JSON.stringify([formType, period]);
        const account = this._getAuthenticatedSession();
        this.cancelMaintenanceAutosave(formType, period);
        this._maintenanceAutosaveTimers.set(key, window.setTimeout(() => {
            this._maintenanceAutosaveTimers.delete(key);
            if (account && this._getAuthenticatedSession()?.token === account.token) void run();
            else this._showMaintenanceWriteStatus();
        }, delay));
        this._showMaintenanceWriteStatus();
    },
    cancelMaintenanceAutosave(formType, period) {
        const key = JSON.stringify([formType, period]);
        window.clearTimeout(this._maintenanceAutosaveTimers.get(key));
        this._maintenanceAutosaveTimers.delete(key);
    },
    hasLaterMaintenanceEditorSave(formType, period) {
        return this._maintenanceAutosaveTimers.has(JSON.stringify([formType, period])) ||
            Boolean(this._activeMaintenanceWrite &&
                (this._activeMaintenanceWrite.payload.form_type || this._activeMaintenanceWrite.payload.formType) === formType &&
                this._activeMaintenanceWrite.payload.period === period &&
                this._activeMaintenanceWrite.payload.maintenanceEditSource === 'editor') ||
            this._maintenanceWrites.some(item => (item.payload.form_type || item.payload.formType) === formType &&
                item.payload.period === period && item.payload.maintenanceEditSource === 'editor');
    },
    _queueMaintenanceWrite(action, payload, options) {
        const formType = String(payload?.form_type || payload?.formType || '').trim();
        const role = String(payload?.role || 'shared').trim().toLowerCase();
        const period = String(payload?.period || '').trim();
        const dateBatch = action === 'saveITMaintenanceFrequencyDatesBatch';
        if (!formType || !period || role !== 'shared') return null;
        if (dateBatch) {
            const account = this._getAuthenticatedSession();
            if (!account) return Promise.resolve(this._sessionRequired());
            const changes = Array.isArray(payload?.changes) ? payload.changes : [];
            if (formType !== 'it_daily_monitoring' || !changes.length || changes.length > 100) {
                return Promise.resolve({success:false,error:'Invalid daily maintenance date batch.'});
            }
            const snapshot = JSON.parse(JSON.stringify(payload));
            const changeMap = new Map(changes.map(change => [
                JSON.stringify([change.rowKey, change.frequency || change.freq, change.periodKey]),
                {...change, frequency:change.frequency || change.freq || 'd'}
            ]));
            return new Promise(resolve => {
                this._maintenanceWrites.push({
                    key:JSON.stringify([account.userId, formType, role, 'daily-dates']),
                    account, action, payload:snapshot, options,
                    id:this._newMaintenanceBatchId(), readyAt:Date.now() + 250,
                    changes:changeMap, batchCount:changeMap.size, waiters:[resolve]
                });
                this._showMaintenanceWriteStatus();
                this._scheduleMaintenanceWrite();
            });
        }
        const occurrence = action === 'saveITMaintenanceFrequencyPeriod' || action === 'saveWeeklyMaintenanceFrequencyBatch';
        if (!occurrence && action !== 'saveMaintenanceForm' && action !== 'patchMaintenanceForm') return null;

        const account = this._getAuthenticatedSession();
        if (!account) return Promise.resolve(this._sessionRequired());
        if (payload.maintenanceEditSource === 'editor') this.cancelMaintenanceAutosave(formType, period);
        const key = JSON.stringify([account.userId, formType, role, period]);
        const override = action === 'saveMaintenanceForm' && payload.maintenanceEditSource === 'override' && payload.editBasis;
        const readyAt = Date.now() + (occurrence || override ? 250 : 0);
        return new Promise(resolve => {
            if (occurrence) {
                const changes = action === 'saveWeeklyMaintenanceFrequencyBatch' ? payload.changes : [payload];
                if (!Array.isArray(changes) || !changes.length) {
                    resolve({success:false, error:'No maintenance frequency changes were supplied.'});
                    return;
                }
                const responses = changes.map(change => new Promise(resolveChange => {
                    const keyForChange = JSON.stringify([change.rowKey, change.frequency || change.freq, change.periodKey]);
                    let batch = this._maintenanceWrites.at(-1);
                    if (batch?.key !== key || batch?.action !== 'saveMaintenanceFrequencyBatch' ||
                        batch.started || (batch.changes.size >= this._maintenanceWriteBatchSize && !batch.changes.has(keyForChange))) {
                        batch = {
                            key, account, action:'saveMaintenanceFrequencyBatch', payload, options,
                            id:this._newMaintenanceBatchId(), readyAt, changes:new Map(), waiters:[]
                        };
                        this._maintenanceWrites.push(batch);
                    }
                    const {rowKey, rowId, componentIndex, taskIndex, periodKey, status, auditTask} = change;
                    batch.payload = {...batch.payload, ...payload};
                    batch.changes.set(keyForChange, {
                        rowKey, rowId, componentIndex, taskIndex, periodKey, status, auditTask,
                        frequency:change.frequency || change.freq
                    });
                    batch.waiters.push(resolveChange);
                }));
                Promise.all(responses).then(results => resolve(results.find(result => !result?.success) || results.at(-1)));
            } else {
                const snapshot = JSON.parse(JSON.stringify(payload));
                const last = this._maintenanceWrites.at(-1);
                if (override && last?.key === key && last.edits && !last.started &&
                    last.edits.length < this._maintenanceWriteBatchSize) {
                    last.edits.push({basis:snapshot.editBasis, data:snapshot.data});
                    last.payload = snapshot;
                    last.waiters.push(resolve);
                    this._showMaintenanceWriteStatus();
                    return;
                }
                const previousEditorSave = payload.maintenanceEditSource === 'editor'
                    ? this._maintenanceWrites.findLast(item =>
                        item.key === key && item.payload.maintenanceEditSource === 'editor')
                    : null;
                this._maintenanceWrites.push({
                    key, account, action, payload:snapshot, options, readyAt, previousEditorSave,
                    edits:override ? [{basis:snapshot.editBasis, data:snapshot.data}] : null,
                    id:this._newMaintenanceBatchId(), waiters:[resolve]
                });
            }
            this._showMaintenanceWriteStatus();
            this._scheduleMaintenanceWrite();
        });
    },
    _newMaintenanceBatchId() {
        return window.crypto?.randomUUID?.() ||
            'save-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2).padEnd(10,'0');
    },
    _scheduleMaintenanceWrite() {
        if (this._activeMaintenanceWrite || this._maintenanceWriteTimer !== null) return;
        const keys = new Set();
        let next;
        for (const item of this._maintenanceWrites) {
            if (keys.has(item.key)) continue;
            keys.add(item.key);
            if (!item.blocked && (!next || item.readyAt < next.readyAt)) next = item;
        }
        if (!next) return;
        this._maintenanceWriteTimer = window.setTimeout(() => {
            this._maintenanceWriteTimer = null;
            void this._runMaintenanceWrite(next);
        }, Math.max(0, next.readyAt - Date.now()));
    },
    async _runMaintenanceWrite(batch) {
        this._activeMaintenanceWrite = batch;
        batch.started = true;
        batch.attempts = (batch.attempts || 0) + 1;
        this._showMaintenanceWriteStatus();
        let result;
        try {
            if (this._getAuthenticatedSession()?.token !== batch.account.token) {
                result = this._sessionRequired();
            } else {
                const payload = {
                    ...batch.payload,
                    batchId:batch.id,
                    retry:batch.attempts > 1,
                    ...(batch.changes ? {changes:[...batch.changes.values()]} : {}),
                    ...(batch.edits?.length > 1 ? {maintenanceEdits:batch.edits} : {})
                };
                if (batch.previousEditorSave?.confirmed) {
                    payload.editBasis = batch.previousEditorSave.payload.data;
                }
                const action = payload.maintenanceEdits ? 'saveMaintenanceRecordEditsBatch' : batch.action;
                result = await this._postInternal(action, payload, {...batch.options, timeoutMs:45000, silent:true});
                if (batch.changes && /^Invalid Action:/i.test(result?.error || result?.message || '')) {
                    if ((payload.formType || payload.form_type) === 'weekly_monitoring') {
                        result = await this._postInternal('saveWeeklyMaintenanceFrequencyBatch', payload, {silent:true,timeoutMs:45000});
                    } else {
                        result = {success:false,error:'This ITSM server does not support maintenance batches.'};
                    }
                }
                if (payload.maintenanceEdits && /^Invalid Action:/i.test(result?.error || result?.message || '')) {
                    result = {success:false,error:'This ITSM server does not support maintenance batches.'};
                }
            }
        } catch (error) {
            result = {success:false,error:error?.message || 'Maintenance save failed.'};
        }
        this._activeMaintenanceWrite = null;
        const transient = !result?.success && (
            result?.retryable === true || result?.timedOut ||
            /timed out|timeout|busy|failed to fetch|network|temporar|connection|HTTP 5\d\d/i.test(result?.error || result?.message || '')
        );
        if (transient) {
            batch.blocked = batch.attempts >= (batch.retryLimit || 3);
            batch.readyAt = Date.now() + Math.min(1000 * 2 ** (batch.attempts - 1), 8000);
            batch.error = result.error || result.message || 'The database did not confirm the save.';
        } else {
            batch.confirmed = result?.success === true;
            batch.previousEditorSave = null;
            this._maintenanceWrites.splice(this._maintenanceWrites.indexOf(batch), 1);
            if (batch.changes && result?.success && result.data && !result.duplicate && !result.unchanged) {
                try {
                    window.maintenanceCloud?._broadcastSavedRecord?.(result, result);
                    const formType = batch.payload.form_type || batch.payload.formType;
                    if (['it_daily_monitoring', 'it_monthly_checklist', 'it_annual_monitoring'].includes(formType)) {
                        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
                            detail: { formType, period: batch.payload.period, source: 'it-occurrence-confirmed' }
                        }));
                    }
                } catch (error) {
                    console.warn('Maintenance record broadcast failed:', error);
                }
            }
            if (batch.action === 'saveITMaintenanceFrequencyDatesBatch' && result?.success) {
                window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
                    detail: {
                        formType: batch.payload.form_type || batch.payload.formType,
                        period: batch.payload.period,
                        source: 'it-daily-dates-batch-confirmed'
                    }
                }));
            }
            for (const resolve of batch.waiters) resolve(result);
        }
        this._showMaintenanceWriteStatus(result?.success);
        this._scheduleMaintenanceWrite();
    },
    _showMaintenanceWriteStatus(saved = false) {
        const blocked = this._maintenanceWrites.find(item => item.blocked);
        const head = blocked || this._activeMaintenanceWrite || this._maintenanceWrites[0];
        let node = this._maintenanceWriteStatus;
        if (!head && !node && !this._maintenanceAutosaveTimers.size) return;
        if (!node) {
            node = document.createElement('div');
            node.className = 'fixed bottom-4 right-4 z-[1000] max-w-sm rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-lg print:hidden';
            node.setAttribute('role','status');
            this._maintenanceWriteStatus = node;
            document.addEventListener('close', event => {
                if (node.parentElement === event.target) document.body.append(node);
            }, true);
            window.addEventListener('beforeunload', event => {
                if (!this._maintenanceWrites.length && !this._maintenanceAutosaveTimers.size) return;
                event.preventDefault();
                event.returnValue = '';
            });
        }
        const statusHost = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
        if (node.parentElement !== statusHost) statusHost.append(node);
        clearTimeout(this._maintenanceWriteStatusTimer);
        node.replaceChildren();
        node.hidden = !head && !saved && !this._maintenanceAutosaveTimers.size;
        if (!head) {
            if (this._maintenanceAutosaveTimers.size) {
                node.textContent = 'Maintenance changes pending…';
            } else if (saved) {
                node.textContent = 'Maintenance changes saved';
                this._maintenanceWriteStatusTimer = window.setTimeout(() => { node.hidden = true; }, 2500);
            }
            return;
        }

        const count = this._maintenanceWrites.reduce((sum, item) =>
            sum + (item.batchCount || item.changes?.size || item.edits?.length || item.payload.patches?.length || 1), 0);
        const label = count === 1 ? '1 maintenance change' : count + ' maintenance changes';
        node.textContent = head.blocked ? label + ' pending. ' + head.error :
            head.error ? 'Retrying ' + label + '…' : 'Saving ' + label + '…';
        if (head.blocked) {
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'ml-2 font-semibold text-blue-700 underline';
            retry.textContent = 'Retry';
            retry.onclick = () => {
                head.blocked = false;
                head.retryLimit = head.attempts + 3;
                head.readyAt = Date.now();
                this._showMaintenanceWriteStatus();
                this._scheduleMaintenanceWrite();
            };
            node.append(retry);
        }
    },
    pendingMaintenanceOccurrences(formType, period) {
        const changes = [];
        for (const batch of this._maintenanceWrites) {
            if (!batch.changes || (batch.payload.form_type || batch.payload.formType) !== formType) continue;
            if (batch.payload.period === period) changes.push(...batch.changes.values());
            else if (batch.action === 'saveITMaintenanceFrequencyDatesBatch') {
                changes.push(...[...batch.changes.values()].filter(change => change.periodKey === period));
            }
        }
        return changes;
    },
    applyPendingMaintenanceOccurrences(formType, period, store) {
        for (const change of this.pendingMaintenanceOccurrences(formType, period)) {
            const row = formType === 'housekeeping_maintenance_schedule'
                ? (store[change.componentIndex] ||= {})[change.taskIndex] ||= {}
                : store[change.rowKey] ||= {};
            const bucket = row[change.frequency] ||= {};
            if (change.status || formType !== 'housekeeping_maintenance_schedule') {
                bucket[change.periodKey] = change.status;
            }
            else delete bucket[change.periodKey];
        }
        return store;
    },
    async post(action, payload, options = {}) {
        const queued = this._queueMaintenanceWrite(action, payload, options);
        if (queued) return queued;
        return this._postInternal(action, payload, {
            ...options,
            silent: false
        });
    },
    async postSilent(action, payload) {
        const queued = this._queueMaintenanceWrite(action, payload, {});
        if (queued) return queued;
        return this._postInternal(action, payload, {
            silent: true
        });
    },
    async _postInternal(action, payload, options = {}) {
        if (!action) {
            return { success: false, error: 'API action is required' };
        }
        const requiresSession = action !== 'login' && action !== 'endRepairSession';
        const session = requiresSession ? this._getAuthenticatedSession() : null;
        if (requiresSession && !session) return this._sessionRequired();
        if (session) payload = { ...payload, repair_session_token: session.token };
        const silent = options?.silent === true;
        if (!silent && typeof ui !== 'undefined') {
            ui.loading(true);
        }
        try {
            const result = await this._fetchJson(
                CONFIG.API_URL,
                {
                    method: 'POST',
                    cache: 'no-store',
                    credentials: 'omit',
                    body: JSON.stringify({
                        action,
                        endpoint: action,
                        payload
                    })
                },
                options.timeoutMs ?? 30000
            );
            if (requiresSession && result?.code === 'repair_session_required') {
                if (this._getAuthenticatedSession()?.token === session.token) {
                    this.rememberRepairSession(null, null);
                }
                return this._sessionRequired();
            }
            if (!options.read) this._notifyRealtimeFromResponse(action, result);
            if (!options.read && result?.success === true && !['getTicketFollowups', 'endRepairSession'].includes(action)) {
                this._bootstrapMemory.clear();
                const domains=
                    result?.realtime?.lastEvent?.domains ||
                    result?.domains ||
                    Object.keys(result?.realtime?.domains || {});
                this._invalidateReadMemory(domains);
            }
            return result;
        } catch (error) {
            const timedOut = error?.name === 'AbortError';
            const maintenanceRead = options.read && (action === 'getMaintenanceForm' || action === 'getMaintenanceForms');
            if (!silent) {
                if (timedOut && maintenanceRead) console.warn(`Database request timed out [${action}].`);
                else console.error(`API request failed [${action}]:`, error);
            }
            return {
                success: false,
                timedOut,
                error: timedOut
                    ? 'Request timed out.'
                    : error.message
            };
        } finally {
            if (!silent && typeof ui !== 'undefined') {
                ui.loading(false);
            }
        }
    },
    /* Signed-in reads. Keep tokens in the POST body and preserve caller query filters. */
    async get(action, params = '', options = {}) {
        return this._getInternal(action, params, false, options);
    },
    async getSilent(action, params = '', options = {}) {
        return this._getInternal(action, params, true, options);
    },
    async _getInternal(action, params = '', silent = false, { timeoutMs = 30000 } = {}) {
        if (!action) return { success: false, error: 'API action is required' };
        const session = this._getAuthenticatedSession();
        if (!session) return this._sessionRequired();
        const memoryResult = this._getReadMemory(action, params);
        if (memoryResult !== null && memoryResult !== undefined) return memoryResult;
        // A refresh after a save must not join a read started before the commit.
        const freshMaintenance = this._isFreshGetParams(params) &&
            ['getMaintenanceForm', 'getMaintenanceForms', 'getITMaintenanceMonitoring', 'getWeeklyMonitoring'].includes(action);
        const pendingKey = freshMaintenance ? null : `${this._getReadMemoryKey(action, params)}::${timeoutMs}`;
        if (pendingKey && this._pendingGets.has(pendingKey)) return this._pendingGets.get(pendingKey);

        const query = new URLSearchParams(String(params || '').replace(/^[?&]+/, ''));
        if (!query.has('role') && window.currentUser?.role) query.set('role', window.currentUser.role);
        const payload = Object.fromEntries(query);
        const request = this._postInternal(action, payload, { silent, read: true, timeoutMs });
        if (pendingKey) this._pendingGets.set(pendingKey, request);
        try {
            const result = await request;
            if (result && result.success !== false && this._getAuthenticatedSession()?.token === session.token) {
                this._setReadMemory(action, params, result);
            }
            return result;
        } finally {
            if (pendingKey && this._pendingGets.get(pendingKey) === request) this._pendingGets.delete(pendingKey);
        }
    },
    async getPropertyRepairReportRecords() {
        const read = async (action, fieldNames) => {
            const response = await this.getSilent(action, '&fresh=true');
            if (!response || response.success === false) {
                return { error: response?.message || response?.error || 'The database did not return repair records.' };
            }

            const candidates = [response, ...fieldNames.map(key => response[key]), response.data,
                ...fieldNames.map(key => response.data?.[key])].filter(Array.isArray);
            const rows = candidates.find(items => items.length) || candidates[0];
            if (!rows) return { error: 'The database returned an unexpected repair records response.' };

            const seen = new Set();
            const records = rows.filter(record => {
                if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
                const id = String(record.ticket_id || record.ticketId || record.id || record.request_id || '').trim().toUpperCase();
                if (id && seen.has(id)) return false;
                if (id) seen.add(id);
                return true;
            });
            return { records };
        };

        const history = await read('getRepairHistory', ['repairHistory', 'repair_history', 'history', 'records', 'items']);
        if (history.records?.length) return history.records;

        const tickets = await read('getTickets', ['tickets', 'records', 'items']);
        if (tickets.records?.length) return tickets.records;
        if (history.records && tickets.records) return [];

        throw new Error(history.error || tickets.error || 'Repair records could not be loaded.');
    },
    /* Realtime */
    async getRealtimeState() {
        const result = await this.getSilent('getRealtimeState');
        if (!result || result.success !== true) {
            return {
                success: false,
                revision: 0,
                domains: {},
                updatedAt: '',
                lastEvent: null,
                error:
                    result?.message ||
                    result?.error ||
                    'Realtime state is unavailable.'
            };
        }
        const domains = result.domains && typeof result.domains === 'object'
            ? result.domains
            : {};
        return {
            success: true,
            revision: Number(result.revision) || 0,
            domains: {
                tickets: Number(domains.tickets) || 0,
                repair_history: Number(domains.repair_history) || 0,
                assets: Number(domains.assets) || 0,
                maintenance: Number(domains.maintenance) || 0,
                dashboard: Number(domains.dashboard) || 0
            },
            updatedAt: result.updatedAt || '',
            lastEvent:
                result.lastEvent && typeof result.lastEvent === 'object'
                    ? result.lastEvent
                    : null
        };
    }
};
