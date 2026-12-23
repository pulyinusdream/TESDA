
/**

 * TESDA-ALBAY ITSM Realtime

 * Revision polling, cross-tab sync and targeted UI refresh.

 */

/* State */

const realtime = {

    CHANNEL_NAME: 'tesda-itsm-realtime',

    STORAGE_EVENT_KEY: 'tesda_itsm_realtime_event_v1',

    REPAIR_NOTIFICATION_STORE_KEY: 'tesda_itsm_notified_repair_tickets_v1',

    REPAIR_NOTIFICATION_PERMISSION_KEY: 'tesda_itsm_repair_notification_permission_prompt_v1',

    MAX_REPAIR_NOTIFICATION_HISTORY: 120,

    TAB_ID_KEY: 'tesda_itsm_realtime_tab_id_v1',

    ACTIVE_POLL_MS: 3000,

    HIDDEN_POLL_MS: 15000,

    MIN_RECONNECT_MS: 5000,

    MAX_RECONNECT_MS: 60000,

    FOCUS_CHECK_DEBOUNCE_MS: 750,

    MIN_CHECK_GAP_MS: 900,

    _started: false,

    _stopped: false,

    _online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,

    _timer: null,

    _focusTimer: null,

    _immediateCheckTimer: null,

    _lastCheckAt: 0,

    _checking: false,

    _refreshing: false,

    _pendingDomains: new Set(),

    _currentBackoffMs: 5000,

    _lastState: null,

    _baselineSeeded: false,

    _lastProcessedRevision: 0,

    _lastProcessedEventId: '',

    _lastLocalMutationRevision: 0,

    _lastProcessedDomainRevisions: {},

    _recentBroadcastIds: new Set(),

    _serverCheckDeferredUntil: 0,

    _broadcastChannel: null,

    _isLeader: true,

    _leaderHeartbeatTimer: null,

    _leaderCheckTimer: null,

    _connectivityListenersInstalled: false,

    _visibilityListenersInstalled: false,

    _crossTabInstalled: false,

    _tabId: '',

    _lastLeaderHeartbeat: 0,

    _domainViewMap: Object.freeze({

        tickets: ['dashboard', 'tickets', 'repair_history'],

        repair_history: ['dashboard', 'tickets', 'repair_history'],

        assets: ['dashboard', 'assets', 'tickets', 'repair_history'],

        maintenance: ['dashboard', 'maintenance', 'gpmp_monitoring'],

        dashboard: ['dashboard']

    }),

    /* Lifecycle */

    seedState(state = {}) {

        const source =

            state && typeof state === 'object'

                ? state

                : {};

        const candidate = {

            success: true,

            revision: Number(source.revision) || 0,

            domains:

                source.domains && typeof source.domains === 'object'

                    ? source.domains

                    : {},

            updatedAt: source.updatedAt || '',

            lastEvent:

                source.lastEvent && typeof source.lastEvent === 'object'

                    ? source.lastEvent

                    : null

        };

        const normalized = this._cloneState(candidate);

        this._lastState = normalized;

        this._baselineSeeded = true;

        this._lastProcessedRevision = Math.max(

            this._lastProcessedRevision,

            Number(normalized.revision) || 0

        );

        const eventId = String(normalized.lastEvent?.id || '');

        if (eventId) {

            this._lastProcessedEventId = eventId;

        }

        Object.entries(normalized.domains || {}).forEach(([domain, domainRevision]) => {

            this._lastProcessedDomainRevisions[domain] = Math.max(

                Number(this._lastProcessedDomainRevisions[domain]) || 0,

                Number(domainRevision) || 0

            );

        });

        this._online =

            typeof navigator === 'undefined'

                ? true

                : navigator.onLine !== false;

        this._currentBackoffMs = this.MIN_RECONNECT_MS;

        this._updateConnectionIndicator(true);

        return this._cloneState(normalized);

    },

    async start() {

        if (this._started && !this._stopped) return;

        this._started = true;

        this._stopped = false;

        this._tabId = this._getOrCreateTabId();

        this._online = typeof navigator === 'undefined'

            ? true

            : navigator.onLine !== false;

        this._currentBackoffMs = this.MIN_RECONNECT_MS;

        this._installConnectivityListeners();

        this._installVisibilityListeners();

        this._installCrossTabSync();

        /*
         * Windows repair notification permission is no longer prompted by ITSM.
         * Realtime synchronization continues normally without the floating
         * repair-notification permission control.
         */

        if (!this._baselineSeeded || !this._lastState) {

            await this._establishBaseline();

        } else {

            this._updateConnectionIndicator(true);

        }

        if (!this._stopped) {

            this._scheduleNextCheck(this._getPollInterval());

        }

    },

    stop() {

        this._stopped = true;

        this._started = false;

        if (this._timer) {

            window.clearTimeout(this._timer);

            this._timer = null;

        }

        if (this._focusTimer) {

            window.clearTimeout(this._focusTimer);

            this._focusTimer = null;

        }

        if (this._immediateCheckTimer) {

            window.clearTimeout(this._immediateCheckTimer);

            this._immediateCheckTimer = null;

        }

        if (this._leaderHeartbeatTimer) {

            window.clearInterval(this._leaderHeartbeatTimer);

            this._leaderHeartbeatTimer = null;

        }

        if (this._leaderCheckTimer) {

            window.clearInterval(this._leaderCheckTimer);

            this._leaderCheckTimer = null;

        }

        if (this._broadcastChannel) {

            try {

                this._broadcastChannel.close();

            } catch (error) {

                console.warn('Realtime channel close failed:', error);

            }

            this._broadcastChannel = null;

        }

    },

    /* Mutation sync */

    acceptMutationResponse(payload = {}) {

        const rt = payload?.realtime;

        if (!rt || typeof rt !== 'object') return;

        const revision = Number(rt.revision) || 0;

        const domains = this._normalizeDomains(

            rt.lastEvent?.domains ||

            payload?.domains ||

            Object.keys(rt.domains || {})

        );

        const advancedDomains = domains.filter((domain) => {

            const nextRevision = Number(rt.domains?.[domain]) || revision || 0;

            const previousRevision =

                Number(this._lastProcessedDomainRevisions[domain]) || 0;

            if (!nextRevision) return true;

            return nextRevision > previousRevision;

        });

        if (revision) {

            this._lastLocalMutationRevision = Math.max(

                this._lastLocalMutationRevision,

                revision

            );

            this._lastProcessedRevision = Math.max(

                this._lastProcessedRevision,

                revision

            );

        }

        domains.forEach((domain) => {

            const domainRevision = Number(rt.domains?.[domain]) || revision || 0;

            if (!domainRevision) return;

            this._lastProcessedDomainRevisions[domain] = Math.max(

                Number(this._lastProcessedDomainRevisions[domain]) || 0,

                domainRevision

            );

        });

        if (rt.domains && typeof rt.domains === 'object') {

            this._baselineSeeded = true;

            this._mergeState({

                success: true,

                revision,

                domains: rt.domains,

                updatedAt: rt.updatedAt || '',

                lastEvent: rt.lastEvent || null

            });

        }

        const eventId = String(rt.lastEvent?.id || '');

        /*
         * Handle repair.created here as well. The role/self-submission checks
         * inside _maybeNotifyRepairCreated() prevent incorrect alerts.
         */
        if (
            rt.lastEvent &&
            String(rt.lastEvent.action || '').trim() === 'repair.created'
        ) {
            void this._maybeNotifyRepairCreated(rt, {
                source: 'local-mutation',
                reason: payload?.action || rt.lastEvent?.action || ''
            });
        }

        if (eventId) {

            this._lastProcessedEventId = eventId;

        }

        this._serverCheckDeferredUntil = Math.max(

            this._serverCheckDeferredUntil,

            Date.now() + this.ACTIVE_POLL_MS

        );

        this._broadcast({

            type: 'mutation',

            sourceTabId: this._tabId,

            revision,

            domains: advancedDomains,

            realtime: rt,

            action: payload?.action || rt.lastEvent?.action || '',

            eventId,

            timestamp: Date.now()

        });

        const localRefreshDomains=domains.includes('maintenance') && this._getCurrentView() !== 'dashboard'

            ? advancedDomains.filter(domain=>domain!=='maintenance'&&domain!=='dashboard')

            : advancedDomains;

        if(localRefreshDomains.length){

            this._queueRefresh(localRefreshDomains,{

                reason:payload?.action||'local-mutation',

                source:'local',

                realtime:rt

            });

        }

    },

    notifyLocalChange(domains, meta = {}) {

        const normalized = this._normalizeDomains(domains);

        if (!normalized.length) return;

        const revision = Number(meta.revision) || 0;

        const domainRevisions =

            meta.domainRevisions && typeof meta.domainRevisions === 'object'

                ? meta.domainRevisions

                : {};

        const advancedDomains = normalized.filter((domain) => {

            const nextRevision = Number(domainRevisions[domain]) || revision || 0;

            const previousRevision =

                Number(this._lastProcessedDomainRevisions[domain]) || 0;

            if (!nextRevision) return true;

            return nextRevision > previousRevision;

        });

        advancedDomains.forEach((domain) => {

            const nextRevision = Number(domainRevisions[domain]) || revision || 0;

            if (!nextRevision) return;

            this._lastProcessedDomainRevisions[domain] = Math.max(

                Number(this._lastProcessedDomainRevisions[domain]) || 0,

                nextRevision

            );

        });

        if (!advancedDomains.length) return;

        this._broadcast({

            type: 'domain-change',

            sourceTabId: this._tabId,

            revision,

            domains: advancedDomains,

            action: meta.action || '',

            eventId: meta.eventId || '',

            timestamp: Date.now()

        });

        this._queueRefresh(advancedDomains, {

            reason: meta.reason || 'local-domain-change',

            source: 'local'

        });

    },

    requestImmediateCheck(reason = 'manual') {

        if (this._stopped || !this._started || !this._online) return;

        if (this._timer) {

            window.clearTimeout(this._timer);

            this._timer = null;

        }

        if (this._immediateCheckTimer) {

            window.clearTimeout(this._immediateCheckTimer);

        }

        const elapsed = Date.now() - this._lastCheckAt;

        const delay = Math.max(0, this.MIN_CHECK_GAP_MS - elapsed);

        this._immediateCheckTimer = window.setTimeout(() => {

            this._immediateCheckTimer = null;

            if (!this._stopped) this.checkNow(reason);

        }, delay);

    },

    /* Polling */

    async checkNow(reason = 'poll') {

        if (this._stopped || !this._started) return;

        if (this._checking) return;

        if (
            reason === 'poll' &&
            this._serverCheckDeferredUntil > Date.now()
        ) {
            this._scheduleNextCheck(
                Math.max(1000, this._serverCheckDeferredUntil - Date.now())
            );
            return;
        }

        if (!this._isLeader) {
            this._scheduleNextCheck(this._getPollInterval());
            return;
        }

        if (!this._online) {

            this._scheduleReconnect();

            return;

        }

        // Admin and User tabs independently check server revisions so

        // status changes render without requiring a manual page refresh.

if (

            typeof api === 'undefined' ||

            typeof api.getRealtimeState !== 'function'

        ) {

            console.warn('Realtime is waiting for api.getRealtimeState().');

            this._scheduleNextCheck(this._getPollInterval());

            return;

        }

        this._checking = true;

        try {

            this._lastCheckAt = Date.now();

            const nextState = await api.getRealtimeState();

            if (!nextState?.success) {

                throw new Error(

                    nextState?.error ||

                    'Realtime state request was unsuccessful.'

                );

            }

            this._currentBackoffMs = this.MIN_RECONNECT_MS;

            this._online = true;

            this._serverCheckDeferredUntil = 0;

            const changedDomains = this._detectChangedDomains(

                this._lastState,

                nextState

            );

            const newRevision = Number(nextState.revision) || 0;

            const eventId = String(nextState.lastEvent?.id || '');

            /*
             * Notify IT Focal/Admin only for a genuinely new repair.created
             * event discovered from the server. Baseline state is intentionally
             * excluded so opening ITSM never replays an old repair alert.
             */
            if (
                eventId &&
                eventId !== this._lastProcessedEventId
            ) {
                void this._maybeNotifyRepairCreated(nextState, {
                    source: 'server',
                    reason
                });
            }

            this._mergeState(nextState);

            if (newRevision > this._lastProcessedRevision) {

                this._lastProcessedRevision = newRevision;

            }

            if (eventId) {

                this._lastProcessedEventId = eventId;

            }

            if (changedDomains.length) {

                changedDomains.forEach((domain) => {

                    this._lastProcessedDomainRevisions[domain] = Math.max(

                        Number(this._lastProcessedDomainRevisions[domain]) || 0,

                        Number(nextState?.domains?.[domain]) || 0

                    );

                });

                this._broadcast({

                    type: 'server-state',

                    sourceTabId: this._tabId,

                    revision: newRevision,

                    domains: changedDomains,

                    realtime: nextState,

                    eventId,

                    timestamp: Date.now()

                });

                void this._queueRefresh(changedDomains, {

                    reason,

                    source: 'server',

                    realtime: nextState

                }).catch(error => console.warn('Realtime page refresh failed:', error));

            }

            this._updateConnectionIndicator(true);

        } catch (error) {

            this._handleConnectionFailure(error);

        } finally {

            this._checking = false;

            if (!this._stopped && this._online) {

                this._scheduleNextCheck(this._getPollInterval());

            }

        }

    },

    async _establishBaseline() {

        if (

            typeof api === 'undefined' ||

            typeof api.getRealtimeState !== 'function'

        ) {

            return;

        }

        try {

            const state = await api.getRealtimeState();

            if (state?.success) {

                this._lastState = this._cloneState(state);

                this._baselineSeeded = true;

                this._lastProcessedRevision = Number(state.revision) || 0;

                this._lastProcessedEventId = String(state.lastEvent?.id || '');

                Object.entries(state.domains || {}).forEach(([domain, domainRevision]) => {

                    this._lastProcessedDomainRevisions[domain] =

                        Number(domainRevision) || 0;

                });

                this._online = true;

                this._currentBackoffMs = this.MIN_RECONNECT_MS;

                this._updateConnectionIndicator(true);

            }

        } catch (error) {

            this._handleConnectionFailure(error);

        }

    },

    _cloneState(state) {

        return {

            success: state?.success === true,

            revision: Number(state?.revision) || 0,

            domains: {

                tickets: Number(state?.domains?.tickets) || 0,

                repair_history: Number(state?.domains?.repair_history) || 0,

                assets: Number(state?.domains?.assets) || 0,

                maintenance: Number(state?.domains?.maintenance) || 0,

                dashboard: Number(state?.domains?.dashboard) || 0

            },

            updatedAt: state?.updatedAt || '',

            lastEvent:

                state?.lastEvent && typeof state.lastEvent === 'object'

                    ? { ...state.lastEvent }

                    : null

        };

    },

    _mergeState(state) {

        const normalized = this._cloneState(state);

        if (!this._lastState) {

            this._lastState = normalized;

            return;

        }

        this._lastState.revision = Math.max(

            Number(this._lastState.revision) || 0,

            Number(normalized.revision) || 0

        );

        Object.keys(normalized.domains).forEach((domain) => {

            this._lastState.domains[domain] = Math.max(

                Number(this._lastState.domains[domain]) || 0,

                Number(normalized.domains[domain]) || 0

            );

        });

        if (normalized.updatedAt) {

            this._lastState.updatedAt = normalized.updatedAt;

        }

        if (normalized.lastEvent) {

            this._lastState.lastEvent = normalized.lastEvent;

        }

    },

    _detectChangedDomains(previousState, nextState) {

        if (!previousState || !nextState) return [];

        const domains = [];

        Object.keys(this._domainViewMap).forEach((domain) => {

            const previous = Number(previousState?.domains?.[domain]) || 0;

            const next = Number(nextState?.domains?.[domain]) || 0;

            if (next > previous) {

                domains.push(domain);

            }

        });

        return domains;

    },

    _normalizeDomains(domains) {

        const list = Array.isArray(domains) ? domains : [domains];

        const allowed = Object.keys(this._domainViewMap);

        const unique = [];

        list.forEach((domain) => {

            const value = String(domain || '').trim().toLowerCase();

            if (!allowed.includes(value)) return;

            if (!unique.includes(value)) unique.push(value);

        });

        return unique;

    },

    /* Windows / browser repair notifications */

    _isRepairNotificationRole() {
        const role = String(window.currentUser?.role || '')
            .trim()
            .toLowerCase();

        return (
            role === 'admin' ||
            role === 'it focal' ||
            role.includes('administrator')
        );
    },

    _getRepairNotificationHistory() {
        try {
            const parsed = JSON.parse(
                localStorage.getItem(this.REPAIR_NOTIFICATION_STORE_KEY) || '[]'
            );

            return Array.isArray(parsed)
                ? parsed.map((value) => String(value || '')).filter(Boolean)
                : [];
        } catch (error) {
            return [];
        }
    },

    _hasRepairBeenNotified(ticketId) {
        const id = String(ticketId || '').trim();
        if (!id) return true;

        return this._getRepairNotificationHistory().includes(id);
    },

    _rememberRepairNotification(ticketId) {
        const id = String(ticketId || '').trim();
        if (!id) return;

        try {
            const history = this._getRepairNotificationHistory()
                .filter((value) => value !== id);

            history.push(id);

            while (history.length > this.MAX_REPAIR_NOTIFICATION_HISTORY) {
                history.shift();
            }

            localStorage.setItem(
                this.REPAIR_NOTIFICATION_STORE_KEY,
                JSON.stringify(history)
            );
        } catch (error) {
            console.warn('Repair notification history could not be saved:', error);
        }
    },

    _installRepairNotificationPermissionControl() {
        /*
         * Permission prompt intentionally disabled.
         *
         * Keep this method as a compatibility no-op because older code paths
         * may still call it. If an old prompt is already mounted in the DOM,
         * remove it immediately.
         */
        document.getElementById('itsm-enable-repair-notifications')?.remove();
        return false;
    },

    async _getRepairNotificationTicket(ticketId) {
        const id = String(ticketId || '').trim();
        if (!id || typeof api === 'undefined') return null;

        try {
            const result =
                typeof api.getSilent === 'function'
                    ? await api.getSilent(
                        'getTickets',
                        `fresh=true&_=${Date.now()}`
                    )
                    : await api.get(
                        'getTickets',
                        `fresh=true&_=${Date.now()}`
                    );

            const tickets = Array.isArray(result)
                ? result
                : Array.isArray(result?.tickets)
                    ? result.tickets
                    : [];

            return tickets.find(
                (ticket) => String(ticket?.id || '').trim() === id
            ) || null;
        } catch (error) {
            console.warn(
                'Repair notification could not load ticket details:',
                error
            );
            return null;
        }
    },

    _formatRepairNotificationBody(ticket, event) {
        const lines = [];

        const priority = String(ticket?.priority || '').trim();
        const asset = String(
            ticket?.asset_name ||
            ticket?.asset ||
            ''
        ).trim();

        const problem = String(
            ticket?.problem ||
            ticket?.description ||
            ticket?.desc ||
            ''
        ).trim();

        const requester = String(
            ticket?.requested_by ||
            event?.actor ||
            ''
        ).trim();

        if (priority) {
            lines.push(`${priority} Priority`);
        }

        if (asset) {
            lines.push(asset);
        }

        if (problem) {
            const compact = problem.replace(/\s+/g, ' ').trim();
            lines.push(
                compact.length > 110
                    ? `${compact.slice(0, 107)}...`
                    : compact
            );
        }

        if (requester) {
            lines.push(`Requested by: ${requester}`);
        }

        return lines.join('\n') || 'A new repair request has been submitted.';
    },

    _openRepairNotificationTarget(ticketId) {
        const id = String(ticketId || '').trim();

        try {
            window.focus();
        } catch (error) {}

        try {
            sessionStorage.setItem(
                'itsm_notification_ticket_id',
                id
            );
        } catch (error) {}

        if (
            typeof router !== 'undefined' &&
            typeof router.load === 'function'
        ) {
            Promise.resolve(router.load('tickets')).catch((error) => {
                console.warn(
                    'Repair notification could not open Incident Console:',
                    error
                );
            });
        }
    },

    async _maybeNotifyRepairCreated(state, context = {}) {
        if (!this._isRepairNotificationRole()) return false;
        if (typeof Notification === 'undefined') return false;
        if (Notification.permission !== 'granted') {
            /*
             * Do not show an in-app permission prompt.
             * Notifications remain inactive until permission is granted
             * externally through the browser/site settings.
             */
            return false;
        }

        const event = state?.lastEvent;
        if (!event || typeof event !== 'object') return false;

        const action = String(event.action || '').trim();
        const ticketId = String(event.recordId || '').trim();

        if (action !== 'repair.created' || !ticketId) return false;

        /*
         * Do not alert an Admin/IT Focal about a repair request that they
         * themselves just submitted.
         */
        const currentName = String(
            window.currentUser?.name ||
            window.currentUser?.username ||
            ''
        ).trim().toLowerCase();

        const actor = String(event.actor || '').trim().toLowerCase();

        if (currentName && actor && currentName === actor) {
            this._rememberRepairNotification(ticketId);
            return false;
        }

        if (this._hasRepairBeenNotified(ticketId)) {
            return false;
        }

        /*
         * Reserve this Ticket ID before the async detail lookup. localStorage
         * is shared by tabs in the same Chrome profile, which prevents the
         * realtime leader/follower tabs from producing duplicate notifications.
         */
        this._rememberRepairNotification(ticketId);

        const ticket = await this._getRepairNotificationTicket(ticketId);

        const notification = new Notification(
            `TESDA Albay ITSM — New Repair Request ${ticketId}`,
            {
                body: this._formatRepairNotificationBody(ticket, event),
                tag: `itsm-repair-${ticketId}`,
                renotify: false,
                requireInteraction:
                    String(ticket?.priority || '').trim().toLowerCase() === 'critical',
                data: {
                    ticketId,
                    source: context?.source || 'realtime'
                }
            }
        );

        notification.onclick = () => {
            try {
                notification.close();
            } catch (error) {}

            this._openRepairNotificationTarget(ticketId);
        };

        if (
            String(ticket?.priority || '').trim().toLowerCase() !== 'critical'
        ) {
            window.setTimeout(() => {
                try {
                    notification.close();
                } catch (error) {}
            }, 12000);
        }

        return true;
    },

    /* Targeted refresh */

    _getOpenMaintenanceForm(){

        const admin=document.getElementById('form-selector');

        if(admin?.value)return{side:'admin',formType:String(admin.value)};

        const user=document.getElementById('user-maintenance-selector');

        if(user?.value)return{side:'user',formType:String(user.value)};

        return{side:'',formType:''};

    },

    async _refreshOpenMaintenanceForm(){

        const active=this._getOpenMaintenanceForm();

        if(!active.formType||typeof views==='undefined')return false;

        if(typeof views.refreshOpenMaintenanceForm==='function'){

            const result=views.refreshOpenMaintenanceForm(active.formType);

            if(result&&typeof result.then==='function')await result;

            return result!==false;

        }

        if(active.side==='admin'&&typeof views.switchMaintenanceForm==='function'){

            views.switchMaintenanceForm(active.formType);

            return true;

        }

        if(active.side==='user'&&typeof views.loadMaintenanceForm==='function'){

            views.loadMaintenanceForm(active.formType);

            return true;

        }

        return false;

    },

    async _queueRefresh(domains, context = {}) {

        this._normalizeDomains(domains).forEach((domain) => {

            this._pendingDomains.add(domain);

        });

        if (this._refreshing || !this._pendingDomains.size) return;

        this._refreshing = true;

        try {

            await new Promise((resolve) => window.setTimeout(resolve, 120));

            const batch = Array.from(this._pendingDomains);

            this._pendingDomains.clear();

            await this._refreshAffectedUI(batch, context);

        } finally {

            this._refreshing = false;

            if (this._pendingDomains.size) {

                const nextBatch = Array.from(this._pendingDomains);

                this._pendingDomains.clear();

                await this._queueRefresh(nextBatch, {

                    reason: 'coalesced',

                    source: context?.source || 'realtime'

                });

            }

        }

    },

    async _refreshAffectedUI(domains, context = {}) {

        if (!domains.length) return;

        if (typeof window.itPortal?.refreshRealtimeDomains === 'function') {
            await window.itPortal.refreshRealtimeDomains(this._normalizeDomains(domains));
            return;
        }

        if (typeof router === 'undefined') return;

        const currentView = this._getCurrentView();

        if (!currentView) return;

        const relevantDomains = this._normalizeDomains(domains).filter(

            (domain) => (this._domainViewMap[domain] || []).includes(currentView)

        );

        if (!relevantDomains.length) return;

        if(currentView==='gpmp_monitoring'&&relevantDomains.includes('maintenance')){
            if(typeof views!=='undefined'&&typeof views.refreshGpmpMonitoringFromDatabase==='function'){
                const options={force:true,source:context?.source||'realtime'};
                const refreshes=[views.refreshGpmpMonitoringFromDatabase(options)];
                if(views._gpmpMonitoringState?.plan==='daily_it'&&views.refreshGpmpDailyMonthFromDatabase){
                    refreshes.push(views.refreshGpmpDailyMonthFromDatabase(options));
                }
                await Promise.all(refreshes);
            }
            return;
        }

        const activeElement = document.activeElement;

        const isEditing =

            activeElement &&

            activeElement.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable=true]') &&

            !activeElement.disabled &&

            !activeElement.readOnly;

        if (isEditing && currentView === 'maintenance') {

            this._showDeferredUpdateIndicator(relevantDomains, activeElement);

            return;

        }

        if(currentView==='maintenance'&&relevantDomains.includes('maintenance')){
            await this._refreshOpenMaintenanceForm();
            return;
        }

        if(typeof router.refreshRealtimeDomains==='function'){

            await router.refreshRealtimeDomains(relevantDomains,{

                silent:true,

                preserveUiState:true,

                source:context?.source||'realtime',

                reason:context?.reason||'change'

            });

            return;

        }

        if (typeof router.load === 'function') {

            await router.load(currentView);

        }

    },

    _getCurrentView() {

        if (typeof window.itPortal?.getCurrentPage === 'function') return window.itPortal.getCurrentPage();

        if (typeof router !== 'undefined' && typeof router.getSavedView === 'function') {
            return router.getSavedView();
        }

        const routerRef =

            typeof router !== 'undefined'

                ? router

                : null;

        const candidates = [

            routerRef?.currentView,

            routerRef?._currentView,

            routerRef?.activeView,

            routerRef?.view

        ];

        for (const value of candidates) {

            const normalized = String(value || '').trim();

            if (normalized) return normalized;

        }

        const activeNav = document.querySelector(

            '.nav-item.active, .nav-item.bg-blue-600'

        );

        if (activeNav?.id?.startsWith('nav-')) {

            return activeNav.id.slice(4);

        }

        return '';

    },

    _showDeferredUpdateIndicator(domains, field) {

        let indicator = document.getElementById('realtime-update-indicator');

        if (!indicator) {

            indicator = document.createElement('button');

            indicator.id = 'realtime-update-indicator';

            indicator.type = 'button';

            indicator.className =

                'fixed bottom-5 right-5 z-[260] rounded-xl border border-blue-200 ' +

                'bg-white px-4 py-3 text-left shadow-xl transition hover:bg-blue-50';

            document.body.appendChild(indicator);

        }

        indicator.innerHTML = `

            <div class="flex items-center gap-3">

                <div class="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-600">

                    <i class="fa-solid fa-rotate"></i>

                </div>

                <div>

                    <p class="text-xs font-bold text-slate-800">New updates available</p>

                    <p class="mt-0.5 text-[11px] text-slate-500">

                        Click to refresh this view without reloading the page.

                    </p>

                </div>

            </div>

        `;

        indicator.onclick = async () => {

            indicator.remove();

            const currentView = this._getCurrentView();

            if (!currentView) return;

            await this._refreshAffectedUI(domains,{

                source:'deferred-indicator',

                reason:'manual-deferred-refresh'
            });
        };
        if (field && this._deferredField !== field) {
            this._deferredField = field;
            field.addEventListener('blur', () => {
                if (this._deferredField !== field) return;
                this._deferredField = null;
                window.setTimeout(() => {
                    if (indicator.isConnected) indicator.click();
                }, 0);
            }, { once: true });
        }
    },
    _getPollInterval() {
        return document.visibilityState === 'hidden'
            ? this.HIDDEN_POLL_MS
            : this.ACTIVE_POLL_MS;
    },
    _scheduleNextCheck(delayMs) {

        if (this._stopped || !this._started) return;

        if (this._timer) {

            window.clearTimeout(this._timer);

        }

        this._timer = window.setTimeout(() => {

            this._timer = null;

            this.checkNow('poll');

        }, Math.max(1000, Number(delayMs) || this.ACTIVE_POLL_MS));
    },
    _scheduleReconnect() {
        if (this._stopped || !this._started) return;
        const delay = this._currentBackoffMs;
        this._currentBackoffMs = Math.min(
            Math.max(this._currentBackoffMs * 2, this.MIN_RECONNECT_MS),
            this.MAX_RECONNECT_MS
        );
        this._scheduleNextCheck(delay);
    },
    _handleConnectionFailure(error) {
        this._online =
            typeof navigator === 'undefined'
                ? false
                : navigator.onLine !== false;
        if (this._online) {
            console.warn(
                'Realtime connection interrupted. Retrying automatically.',
                error?.message || error
            );
        }
        this._scheduleReconnect();
        this._updateConnectionIndicator(false);
    },
    _installConnectivityListeners() {
        window.addEventListener('online', () => {
            this._online = true;
            this._currentBackoffMs = this.MIN_RECONNECT_MS;
            this._updateConnectionIndicator(true);
            this.requestImmediateCheck('browser-online');
        });
        window.addEventListener('offline', () => {
            this._online = false;
            if (this._timer) {
                window.clearTimeout(this._timer);
                this._timer = null;
            }
            this._updateConnectionIndicator(false);
        });
    },
    _installVisibilityListeners() {
        document.addEventListener('visibilitychange', () => {
            if (this._stopped) return;
            if (document.visibilityState === 'visible') {
                this.requestImmediateCheck('tab-visible');
            } else {
                this._scheduleNextCheck(this.HIDDEN_POLL_MS);
            }
        });
        window.addEventListener('focus', () => {
            if (this._focusTimer) {
                window.clearTimeout(this._focusTimer);
            }
            this._focusTimer = window.setTimeout(() => {
                this.requestImmediateCheck('window-focus');
            }, this.FOCUS_CHECK_DEBOUNCE_MS);
        });
    },
    _updateConnectionIndicator(isConnected) {
        const indicator = document.getElementById('realtime-connection');
        if (!indicator) return;
        indicator.dataset.connected = String(Boolean(isConnected));
        indicator.title = isConnected
            ? 'Realtime synchronization connected'
            : 'Realtime synchronization reconnecting';
        indicator.classList.toggle('text-emerald-600', Boolean(isConnected));
        indicator.classList.toggle('text-amber-600', !isConnected);
    },

    /* Cross-tab sync */

    _installCrossTabSync() {
        if ('BroadcastChannel' in window) {
            try {
                this._broadcastChannel = new BroadcastChannel(this.CHANNEL_NAME);
                this._broadcastChannel.addEventListener('message', (event) => {
                    this._handleBroadcast(event.data);
                });
            } catch (error) {
                this._broadcastChannel = null;
                console.warn('BroadcastChannel unavailable:', error);
            }
        }
        window.addEventListener('storage', (event) => {
            if (event.key !== this.STORAGE_EVENT_KEY || !event.newValue) return;
            try {
                this._handleBroadcast(JSON.parse(event.newValue));
            } catch (error) {
                console.warn('Realtime storage broadcast could not be parsed:', error);
            }
        });
        this._installLeaderElection();
    },
    _broadcast(message) {
        const payload = {
            ...message,
            broadcastId:
                message?.broadcastId ||
                `${this._tabId}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            sourceTabId: message?.sourceTabId || this._tabId,
            timestamp: Number(message?.timestamp) || Date.now()
        };
        if (this._broadcastChannel) {
            try {
                this._broadcastChannel.postMessage(payload);
            } catch (error) {
                console.warn('Realtime BroadcastChannel send failed:', error);
            }
        }
        try {
            localStorage.setItem(
                this.STORAGE_EVENT_KEY,
                JSON.stringify({
                    ...payload,
                    nonce: `${Date.now()}-${Math.random().toString(36).slice(2)}`
                })
            );
        } catch (error) {
        }
    },
    _handleBroadcast(message) {
        if (!message || typeof message !== 'object') return;
        if (message.sourceTabId && message.sourceTabId === this._tabId) return;
        const broadcastId = String(message.broadcastId || '');
        if (broadcastId) {
            if (this._recentBroadcastIds.has(broadcastId)) return;
            this._recentBroadcastIds.add(broadcastId);
            if (this._recentBroadcastIds.size > 120) {
                const oldest = this._recentBroadcastIds.values().next().value;
                if (oldest) this._recentBroadcastIds.delete(oldest);
            }
        }
        if (message.type === 'leader-heartbeat') {
            this._observeLeaderHeartbeat(message);
            return;
        }
        const eventId = String(message.eventId || message.realtime?.lastEvent?.id || '');
        const revision = Number(message.revision || message.realtime?.revision) || 0;

        /*
         * A repair request created in another ITSM tab normally reaches this
         * tab first through BroadcastChannel/localStorage, before the next
         * server poll. Notify BEFORE the duplicate-event guard below, because
         * the broadcast itself may advance _lastProcessedEventId and otherwise
         * prevent the Admin/IT Focal Windows notification from ever firing.
         */
        if (
            message.realtime?.lastEvent &&
            String(message.realtime.lastEvent.action || '').trim() === 'repair.created'
        ) {
            void this._maybeNotifyRepairCreated(message.realtime, {
                source: 'broadcast',
                reason: message.action || message.type || 'cross-tab'
            });
        }

        if (
            eventId &&
            eventId === this._lastProcessedEventId &&
            revision <= this._lastProcessedRevision
        ) {
            return;
        }

        if (message.realtime) {

            this._baselineSeeded = true;

            this._mergeState(message.realtime);

            this._serverCheckDeferredUntil = Math.max(

                this._serverCheckDeferredUntil,

                Date.now() + this.ACTIVE_POLL_MS

            );

        }

        if (revision > this._lastProcessedRevision) {

            this._lastProcessedRevision = revision;

        }

        if (eventId) {

            this._lastProcessedEventId = eventId;

        }

        const domains = this._normalizeDomains(message.domains);

        if (!domains.length) return;

        const forceRefreshFromMutation =

            message.type === 'mutation' ||

            message.type === 'domain-change';

        const freshDomains = forceRefreshFromMutation

            ? domains

            : domains.filter((domain) => {

                const nextRevision =

                    Number(message.realtime?.domains?.[domain]) ||

                    revision ||

                    0;

                const previousRevision =

                    Number(this._lastProcessedDomainRevisions[domain]) || 0;

                if (!nextRevision) return true;

                return nextRevision > previousRevision;

            });

        freshDomains.forEach((domain) => {

            const nextRevision =

                Number(message.realtime?.domains?.[domain]) ||

                revision ||

                0;

            if (!nextRevision) return;

            this._lastProcessedDomainRevisions[domain] = Math.max(

                Number(this._lastProcessedDomainRevisions[domain]) || 0,

                nextRevision

            );

        });

        if (!freshDomains.length) return;

        this._queueRefresh(freshDomains, {

            reason: message.action || message.type || 'cross-tab',

            source: 'broadcast',

            realtime: message.realtime || null

        });

    },

    _getOrCreateTabId() {

        try {

            const existing = sessionStorage.getItem(this.TAB_ID_KEY);

            if (existing) return existing;

            const id =

                `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

            sessionStorage.setItem(this.TAB_ID_KEY, id);

            return id;

        } catch (error) {

            return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

        }

    },

    _installLeaderElection() {

        this._isLeader = true;

        this._lastLeaderHeartbeat = Date.now();

        const heartbeat = () => {

            if (!this._isLeader || this._stopped) return;

            if (document.visibilityState === 'hidden') return;

            this._broadcast({

                type: 'leader-heartbeat',

                leaderTabId: this._tabId,

                sourceTabId: this._tabId,

                timestamp: Date.now()

            });

        };

        heartbeat();

        this._leaderHeartbeatTimer = window.setInterval(

            heartbeat,

            Math.max(2000, Math.floor(this.ACTIVE_POLL_MS / 2))

        );

        this._leaderCheckTimer = window.setInterval(() => {

            if (this._stopped) return;

            const heartbeatAge = Date.now() - this._lastLeaderHeartbeat;

            if (!this._isLeader && heartbeatAge > this.ACTIVE_POLL_MS * 2.5) {

                this._isLeader = true;

                this._lastLeaderHeartbeat = Date.now();

                heartbeat();

                this.requestImmediateCheck('leader-takeover');

            }

        }, this.ACTIVE_POLL_MS);

    },

    _observeLeaderHeartbeat(message) {

        const leaderTabId = String(message.leaderTabId || message.sourceTabId || '');

        if (!leaderTabId || leaderTabId === this._tabId) {

            this._lastLeaderHeartbeat = Date.now();

            return;

        }

        this._lastLeaderHeartbeat = Date.now();

        if (leaderTabId < this._tabId) {

            this._isLeader = false;

        } else if (this._isLeader) {

            this._isLeader = true;

        }

    }

};

if (typeof window !== 'undefined') {

    window.itsmRealtime = realtime;

}
