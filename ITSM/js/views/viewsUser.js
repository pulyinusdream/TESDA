window.__ITSM_VIEWS_USER_VERSION__ = 'user-pct-terminology-pass247';
const views = {
    _followupLiveSyncBusy: false,
    _followupLiveSyncLastAt: 0,
    _assetIndex: new Map(),
    _assetIndexStamp: '',
    _incidentAssetHydrationInFlight: null,
    _incidentAssetRegistryHydrated: false,
    _repairHistoryAssetHydrationInFlight: null,
    _repairHistoryAssetRegistryHydrated: false,
    _publishRealtimeFallback(result, domains, meta = {}) {
        if (result?.realtime) return;
        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.notifyLocalChange === 'function'
        ) {
            window.itsmRealtime.notifyLocalChange(domains, {
                action: meta.action || '',
                reason: meta.reason || 'user-view-fallback',
                revision: Number(meta.revision) || 0,
                eventId: meta.eventId || ''
            });
        }
    },
    
    async _refreshRealtimeDomains(domains, fallbackView = '') {
        if (
            typeof router !== 'undefined' &&
            typeof router.refreshRealtimeDomains === 'function'
        ) {
            await router.refreshRealtimeDomains(domains, {
                silent: true,
                preserveUiState: true,
                source: 'views-user',
                reason: 'local-user-action'
            });
            return;
        }
        if (
            fallbackView &&
            typeof router !== 'undefined' &&
            typeof router.load === 'function'
        ) {
            await router.load(fallbackView);
        }
    },
    async _logClientAuditEvent(eventCode, payload = {}) {
        if (typeof api === 'undefined' || typeof api.post !== 'function') return false;

        const request = {
            event_code: String(eventCode || '').trim(),
            module: String(payload.module || 'System'),
            record_id: String(payload.recordId || payload.record_id || ''),
            field_path: String(payload.fieldPath || payload.field_path || ''),
            old_value: payload.oldValue ?? payload.old_value ?? '',
            new_value: payload.newValue ?? payload.new_value ?? '',
            details: String(payload.details || ''),
            metadata: payload.metadata && typeof payload.metadata === 'object'
                ? payload.metadata
                : {},
            user_id: window.currentUser?.userId || window.currentUser?.id || window.currentUser?.username || '',
            user: window.currentUser?.name || window.currentUser?.username || '',
            name: window.currentUser?.name || window.currentUser?.username || '',
            role: window.currentUser?.role || 'User',
            source: 'User',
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

    _getTicketAmount(ticket) {
        const source = ticket || {};
        const candidates = [
            source.amount,
            source.Amount,
            source.estimated_amount,
            source.Estimated_Amount,
            source.estimatedAmount
        ];
        for (const raw of candidates) {
            if (raw === undefined || raw === null || raw === '' || raw instanceof Date) continue;
            const text = String(raw).replace(/₱/g, '').replace(/PHP/gi, '').replace(/,/g, '').trim();
            if (!text || /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(text)) continue;
            const value = Number(text);
            if (Number.isFinite(value) && value > 0 && value < 100000000000) return value;
        }
        return 0;
    },
    _escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },
    /* Asset lookup */
    _getAssetRegistries() {
        const registries = [];
        const add = (value) => {
            if (Array.isArray(value) && value.length) registries.push(value);
        };
        if (typeof window !== 'undefined') {
            add(window.userAssetRegistry);
            add(window.allAssetsData);
            add(window.aimsAssets);
            add(window.assetsData);
        }
        if (typeof assetManager !== 'undefined') {
            add(assetManager.currentAssets);
            add(assetManager.assets);
            add(assetManager.allAssets);
            add(assetManager.currentData);
            add(assetManager.filteredAssets);
        }
        if (typeof router !== 'undefined') {
            add(router.currentData);
            add(router.currentAssets);
            add(router.allAssets);
        }
        return registries;
    },
    _getAssetRegistryStamp(registries) {
        let hash = 2166136261;
        let count = 0;
        const addToken = (value) => {
            const token = String(value ?? '');
            for (let index = 0; index < token.length; index += 1) {
                hash ^= token.charCodeAt(index);
                hash = Math.imul(hash, 16777619);
            }
        };
        (registries || []).forEach((items) => {
            addToken(items.length);
            items.forEach((asset) => {
                count += 1;
                addToken([
                    asset?.propNo || asset?.id || asset?.property_no || '',
                    asset?.category || asset?.asset_category || asset?.raw?.category || '',
                    asset?.status || asset?.raw?.status || '',
                    asset?.accountable || asset?.user || asset?.raw?.accountable || '',
                    asset?.desc || asset?.name || asset?.article || asset?.raw?.desc || '',
                    asset?.cost || asset?.raw?.cost || ''
                ].join('\u001f'));
            });
        });
        return `${count}:${hash >>> 0}`;
    },
    _refreshAssetIndex(force = false) {
        const registries = this._getAssetRegistries();
        const stamp = this._getAssetRegistryStamp(registries);
        if (!force && stamp && stamp === this._assetIndexStamp) {
            return this._assetIndex;
        }
        const index = new Map();
        registries.forEach((registry) => {
            registry.forEach((asset) => {
                if (!asset || typeof asset !== 'object') return;
                const ids = [
                    asset.id,
                    asset.asset_id,
                    asset.assetId,
                    asset.property_no,
                    asset.propertyNo,
                    asset.propNo,
                    asset.raw?.propNo,
                    asset.raw?.id,
                    asset.raw?.propertyNo,
                    asset.raw?.property_no
                ];
                ids.forEach((value) => {
                    const key = String(value ?? '').trim();
                    if (key && !index.has(key)) {
                        index.set(key, asset);
                    }
                });
            });
        });
        this._assetIndex = index;
        this._assetIndexStamp = stamp;
        return index;
    },
    _getAssetById(assetId) {
        const target = String(assetId || '').trim();
        if (!target) return null;
        return this._refreshAssetIndex().get(target) || null;
    },
    _getAssetTitle(asset) {
        return asset?.name || asset?.article || asset?.raw?.desc || 'Asset';
    },
    _normalizeAssetCategory(category) {
        const value = String(category || '').trim().toLowerCase();
        if (!value) return '';
        if (value.includes('it equipment') || value.includes('ict equipment') || value === 'it' || value === 'ict') {
            return 'IT Equipment';
        }
        if (value.includes('general equipment') || value === 'general') {
            return 'General Equipment';
        }
        return '';
    },
    _findAssetForCategory(assetId) {
        return this._getAssetById(assetId);
    },
    _getRecordAssetCategory(record, assetId) {
        const directCategory = record && (
            record.asset_category ||
            record.assetCategory ||
            record.equipment_category ||
            record.equipmentCategory
        );
        const normalizedDirect = this._normalizeAssetCategory(directCategory);
        if (normalizedDirect) return normalizedDirect;
        const asset = this._findAssetForCategory(assetId);
        if (!asset) return '';
        return this._normalizeAssetCategory(
            asset.category ||
            asset.asset_category ||
            asset.assetCategory ||
            asset.equipment_category ||
            asset.equipmentCategory ||
            asset.raw?.category ||
            asset.raw?.assetCategory ||
            asset.raw?.asset_category
        );
    },
    async _ensureAssetRegistryForRecords(records, mode, filterAssetId = null) {
        const list = Array.isArray(records) ? records : [];
        const unresolved = list.some((record) => {
            const assetId =
                record?.asset_id ||
                record?.assetId ||
                record?.asset ||
                '';
            return assetId && !this._getRecordAssetCategory(record, assetId);
        });
        if (!unresolved) return false;
        const isRepairHistory = mode === 'repair_history';
        const inFlightKey = isRepairHistory
            ? '_repairHistoryAssetHydrationInFlight'
            : '_incidentAssetHydrationInFlight';
        const hydratedKey = isRepairHistory
            ? '_repairHistoryAssetRegistryHydrated'
            : '_incidentAssetRegistryHydrated';
        if (this[inFlightKey]) return this[inFlightKey];
        if (this[hydratedKey]) return false;
        this[inFlightKey] = (async () => {
            try {
                if (
                    typeof router !== 'undefined' &&
                    typeof router._ensureDataset === 'function'
                ) {
                    await router._ensureDataset('assets', { silent: true });
                }
                const assets = Array.isArray(router?.currentData)
                    ? router.currentData
                    : [];
                if (!assets.length) {
                    this[hydratedKey] = true;
                    return false;
                }
                window.userAssetRegistry = assets;
                window.allAssetsData = assets;
                window.aimsAssets = assets;
                this._refreshAssetIndex(true);
                this[hydratedKey] = true;
                const currentView =
                    typeof router !== 'undefined' &&
                    typeof router.getSavedView === 'function'
                        ? router.getSavedView()
                        : '';
                if (isRepairHistory) {
                    if (!currentView || currentView === 'repair_history') {
                        this.repairHistory(list, filterAssetId);
                    }
                } else if (!currentView || currentView === 'tickets') {
                    this.tickets(list);
                }
                return true;
            } finally {
                this[inFlightKey] = null;
            }
        })();
        return this[inFlightKey];
    },
    _applyAssetCategoryFilter(scope, selectedValue) {
        const filterValue = selectedValue || 'IT Equipment';
        const tbody = document.getElementById(`${scope}-table-body`);
        const emptyRow = document.getElementById(`${scope}-filter-empty`);
        const selector = document.getElementById(`${scope}-asset-category-filter`);
        if (selector && selector.value !== filterValue) {
            selector.value = filterValue;
        }
        if (!tbody) return;
        const rows = Array.from(tbody.querySelectorAll('tr[data-asset-category]'));
        let visibleCount = 0;
        rows.forEach((row) => {
            const rowCategory = row.dataset.assetCategory || '';
            const shouldShow = filterValue === 'All' || rowCategory === filterValue;
            row.classList.toggle('hidden', !shouldShow);
            if (shouldShow) visibleCount += 1;
        });
        if (emptyRow) {
            emptyRow.classList.toggle('hidden', visibleCount !== 0 || rows.length === 0);
        }
    },
    _normalizePctStatus(value) {
        const status = String(value || '').trim();
        if (status === 'Within SLA') return 'Within PCT';
        if (status === 'Met SLA') return 'Met PCT';
        return status;
    },

    _getIncidentSla(ticket, nowMs=Date.now()) {
        const source=ticket||{},status=String(source.status||'').trim(),dueRaw=source.pct_due_at||source.sla_due_at||source.SLA_Due_At||'',target=Number(source.pct_target_minutes||source.sla_target_minutes||source.SLA_Target_Minutes)||0;
        const dueMs=dueRaw?new Date(dueRaw).getTime():NaN,tracked=source.pct_tracked===true||source.sla_tracked===true||String(source.pct_tracked??source.sla_tracked).toLowerCase()==='true'||Number.isFinite(dueMs);
        if(status==='Cancelled') return {tracked:false,status:'Cancelled',remaining:null,target,dueRaw,dueMs};
        if(!tracked||!Number.isFinite(dueMs)) return {tracked:false,status:'Not Tracked',remaining:null,target,dueRaw,dueMs};
        const completed=['Resolved','Closed'].includes(status);
        if(completed) {
            const backend=this._normalizePctStatus(source.pct_status||source.sla_status||'');
            const remaining=Number(source.pct_remaining_minutes??source.sla_remaining_minutes);
            const compliant=source.pct_compliant===true||source.sla_compliant===true||String(source.pct_compliant??source.sla_compliant).toLowerCase()==='true';
            return {tracked:true,status:backend||((compliant)?'Met PCT':'Breached'),remaining:Number.isFinite(remaining)?remaining:null,target,dueRaw,dueMs,completed:true};
        }
        const remaining=Math.ceil((dueMs-nowMs)/60000),atRisk=remaining>0&&target>0&&remaining<=Math.ceil(target*.25);
        return {tracked:true,status:remaining<=0?'Breached':(atRisk?'At Risk':'Within PCT'),remaining,target,dueRaw,dueMs,completed:false};
    },
    _formatSlaDuration(minutes) {
        if(minutes===null||minutes===undefined||!Number.isFinite(Number(minutes))) return '—';
        const value=Math.abs(Math.round(Number(minutes))),days=Math.floor(value/1440),hours=Math.floor((value%1440)/60),mins=value%60;
        const parts=[]; if(days) parts.push(`${days}d`); if(hours||days) parts.push(`${hours}h`); parts.push(`${mins}m`);
        return parts.join(' ');
    },
    _formatSlaDue(value) {
        if(!value) return '—';
        const date=new Date(value); if(Number.isNaN(date.getTime())) return String(value);
        return date.toLocaleString('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
    },
    _slaBadgeHtml(sla) {
        const map={
            'Within PCT':['border-emerald-200 bg-emerald-50 text-emerald-700','fa-circle-check'],
            'At Risk':['border-amber-200 bg-amber-50 text-amber-700','fa-clock'],
            'Breached':['border-red-200 bg-red-50 text-red-700','fa-triangle-exclamation'],
            'Met PCT':['border-emerald-200 bg-emerald-50 text-emerald-700','fa-circle-check'],
            'Not Tracked':['border-slate-200 bg-slate-50 text-slate-500','fa-minus'],
            'Cancelled':['border-slate-200 bg-slate-50 text-slate-500','fa-ban']
        };
        const config=map[sla?.status]||map['Not Tracked'];
        return `<span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${config[0]}"><i class="fa-solid ${config[1]}"></i>${sla?.status||'Not Tracked'}</span>`;
    },
    _slaTimeText(sla) {
        if(!sla?.tracked) return 'Not tracked';
        if(sla.completed) return sla.status==='Met PCT'?'Completed within PCT':'Completed after PCT';
        if(!Number.isFinite(Number(sla.remaining))) return '—';
        return Number(sla.remaining)<0?`${this._formatSlaDuration(sla.remaining)} overdue`:`${this._formatSlaDuration(sla.remaining)} remaining`;
    },
    _refreshIncidentSlaClocks() {
        const nodes=document.querySelectorAll('[data-sla-ticket-index]');
        if(!nodes.length) return false;
        nodes.forEach((node)=>{
            const index=Number(node.dataset.slaTicketIndex),ticket=this._incidentRecords?.[index];
            if(!ticket) return;
            const sla=this._getIncidentSla(ticket);
            const badge=node.querySelector('[data-sla-badge]'),time=node.querySelector('[data-sla-time]');
            if(badge) badge.innerHTML=this._slaBadgeHtml(sla);
            if(time) time.textContent=this._slaTimeText(sla);
        });
        return true;
    },
    _startIncidentSlaTicker() {
        if(this._incidentSlaTimer) clearInterval(this._incidentSlaTimer);
        this._incidentSlaTimer=setInterval(()=>{
            if(!document.getElementById('incident-list')) { clearInterval(this._incidentSlaTimer); this._incidentSlaTimer=null; return; }
            this._refreshIncidentSlaClocks();
        },60000);
    },
    openIncidentSlaFilter(value) {
        this._incidentSlaFilter=value||'All';
        if(typeof router!=='undefined'&&typeof router.load==='function') router.load('tickets');
    },
    setIncidentSlaFilter(value) {
        this._incidentSlaFilter=value||'All';
        this.filterIncidentConsoleRows();
    },
    filterIncidentConsoleByAssetType(value) {
        this._incidentAssetFilter = value || 'All';
        this.filterIncidentConsoleRows();
    },
    setIncidentStatusFilter(value) {
        this._incidentStatusFilter = value || 'All';
        this.filterIncidentConsoleRows();
    },
    setIncidentPriorityFilter(value) {
        this._incidentPriorityFilter = value || 'All';
        this.filterIncidentConsoleRows();
    },
    setIncidentSearch(value) {
        this._incidentSearchTerm = String(value || '');
        this.filterIncidentConsoleRows();
    },
    clearIncidentFilters() {
        this._incidentAssetFilter = 'All';
        this._incidentStatusFilter = 'All';
        this._incidentPriorityFilter = 'All';
        this._incidentSlaFilter = 'All';
        this._incidentSearchTerm = '';
        const search = document.getElementById('incident-search');
        const category = document.getElementById('incident-asset-category-filter');
        const status = document.getElementById('incident-status-filter');
        const priority = document.getElementById('incident-priority-filter');
        const sla = document.getElementById('incident-sla-filter');
        if (search) search.value = '';
        if (category) category.value = 'All';
        if (status) status.value = 'All';
        if (priority) priority.value = 'All';
        if (sla) sla.value = 'All';
        this.filterIncidentConsoleRows();
    },
    filterIncidentConsoleRows() {
        const container = document.getElementById('incident-list');
        if (!container) return;
        const category = this._incidentAssetFilter || 'All';
        const status = this._incidentStatusFilter || 'All';
        const priority = this._incidentPriorityFilter || 'All';
        const sla = this._incidentSlaFilter || 'All';
        const search = String(
            document.getElementById('incident-search')?.value ??
            this._incidentSearchTerm ??
            ''
        ).trim().toLowerCase();
        this._incidentSearchTerm = search;
        const rows = Array.from(container.querySelectorAll('[data-incident-row="true"]'));
        let visibleCount = 0;
        rows.forEach((row) => {
            const rowCategory = String(row.dataset.assetCategory || '');
            const rowStatus = String(row.dataset.status || '');
            const rowPriority = String(row.dataset.priority || '');
            const rowSla = String(row.dataset.slaStatus || '');
            const rowSearch = String(row.dataset.search || '').toLowerCase();
            const visible =
                (category === 'All' || rowCategory === category) &&
                (status === 'All' || rowStatus === status) &&
                (priority === 'All' || rowPriority === priority) &&
                (sla === 'All' || rowSla === sla) &&
                (!search || rowSearch.includes(search));
            row.classList.toggle('hidden', !visible);
            if (visible) visibleCount += 1;
        });
        const summary = document.getElementById('incident-result-summary');
        if (summary) {
            summary.innerHTML = `Showing <strong class="text-slate-800">${visibleCount}</strong> of <strong class="text-slate-800">${rows.length}</strong> incidents`;
        }
        const empty = document.getElementById('incident-filter-empty');
        if (empty) {
            empty.classList.toggle('hidden', visibleCount !== 0 || rows.length === 0);
        }
    },
    printIncidentDetails(index) {
        const record=this._incidentRecords?.[Number(index)];
        if(!record)return;
        document.getElementById('user-incident-print-setup')?.remove();
        const ticketId=String(record.id||record.ticket_id||record.ticketId||'—');
        const esc=(value)=>this._escapeHtml?this._escapeHtml(value??''):String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
        const overlay=document.createElement('div');
        overlay.id='user-incident-print-setup';
        overlay.className='fixed inset-0 z-[260] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4';
        overlay.innerHTML=`<div class="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
                <div class="flex items-center gap-3">
                    <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-600"><i class="fa-solid fa-print"></i></div>
                    <div>
                        <h3 class="text-lg font-bold text-slate-900">Print Setup</h3>
                        <p class="mt-0.5 text-xs text-slate-500">Repair Request · <span class="font-mono font-bold text-blue-600">${esc(ticketId)}</span></p>
                    </div>
                </div>
                <button type="button" id="user-incident-print-setup-close" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="space-y-5 px-6 py-5">
                <div class="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                    <p class="text-xs leading-5 text-blue-800"><i class="fa-solid fa-circle-info mr-1.5"></i>Enter both names below. The <strong>Open Print Preview</strong> button will be enabled automatically when both fields are completed.</p>
                </div>
                <div>
                    <label for="user-incident-print-prepared-by" class="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Prepared By <span class="text-red-500">*</span></label>
                    <input type="text" id="user-incident-print-prepared-by" autocomplete="off" class="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter prepared by name">
                </div>
                <div>
                    <label for="user-incident-print-approved-by" class="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Approved By <span class="text-red-500">*</span></label>
                    <input type="text" id="user-incident-print-approved-by" autocomplete="off" class="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter approved by name">
                </div>
            </div>
            <div class="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button type="button" id="user-incident-print-setup-cancel" class="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">Cancel</button>
                <button type="button" id="user-incident-print-setup-confirm" disabled class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500">
                    <i class="fa-solid fa-print"></i> Open Print Preview
                </button>
            </div>
        </div>`;
        document.body.appendChild(overlay);
        const prepared=overlay.querySelector('#user-incident-print-prepared-by');
        const approved=overlay.querySelector('#user-incident-print-approved-by');
        const confirm=overlay.querySelector('#user-incident-print-setup-confirm');
        const close=()=>{
            document.removeEventListener('keydown',onKeydown);
            overlay.remove();
        };
        const validate=()=>{
            const ready=Boolean(String(prepared?.value||'').trim()&&String(approved?.value||'').trim());
            if(confirm)confirm.disabled=!ready;
            return ready;
        };
        const proceed=()=>{
            if(!validate())return;
            const preparedBy=String(prepared.value||'').trim();
            const approvedBy=String(approved.value||'').trim();
            close();
            this._openIncidentPrintPreview(index,preparedBy,approvedBy);
        };
        const onKeydown=(event)=>{
            if(event.key==='Escape')close();
            if((event.ctrlKey||event.metaKey)&&event.key==='Enter'&&!confirm?.disabled)proceed();
        };
        prepared?.addEventListener('input',validate);
        approved?.addEventListener('input',validate);
        confirm?.addEventListener('click',proceed);
        overlay.querySelector('#user-incident-print-setup-cancel')?.addEventListener('click',close);
        overlay.querySelector('#user-incident-print-setup-close')?.addEventListener('click',close);
        overlay.addEventListener('click',(event)=>{if(event.target===overlay)close();});
        document.addEventListener('keydown',onKeydown);
        requestAnimationFrame(()=>prepared?.focus());
    },
    _openIncidentPrintPreview(index,preparedBy,approvedBy) {
        const record=this._incidentRecords?.[Number(index)];
        if(!record)return;
        const esc=(value)=>this._escapeHtml?this._escapeHtml(value??'—'):String(value??'—');
        const ticketId=String(record.id||record.ticket_id||record.ticketId||'—');
        const assetId=String(record.asset_id||record.assetId||record.asset||'N/A');
        const assetCategory=this._getRecordAssetCategory(record,assetId)||'Unclassified';
        const priority=String(record.priority||'Normal');
        const title=String(record.title||record.nature||record.description||record.desc||'Repair Request');
        const sla=this._getIncidentSla(record);
        const formatDate=(value)=>{
            if(!value)return '—';
            const parsed=new Date(value);
            return Number.isNaN(parsed.getTime())?String(value):parsed.toLocaleString('en-PH',{month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
        };
        const asset=this._findAssetForCategory(assetId)||{};
        const propertyName=String(
            record.asset_name||record.assetName||
            asset.article||asset.name||asset.description||asset.desc||
            asset.raw?.article||asset.raw?.name||asset.raw?.description||asset.raw?.desc||
            title.replace(/^Repair:\s*/i,'')||'—'
        );
        const accountable=String(
            asset.accountable||asset.accountable_person||asset.accountablePerson||asset.user||
            asset.raw?.accountable||asset.raw?.accountable_person||asset.raw?.accountablePerson||
            record.accountable||record.accountable_person||record.accountablePerson||'—'
        );
        const assetType=String(
            asset.source||asset.type||asset.asset_type||asset.assetType||
            asset.raw?.source||asset.raw?.type||asset.raw?.asset_type||'—'
        );
        const requester=record.requested_by||record.requestedBy||record.requester||record.name||'—';
        const preferredDate=record.preferred_date||record.preferredDate||record.estimated_date||record.estimatedDate||'—';
        const preferredTime=record.preferred_time||record.preferredTime||record.estimated_time||record.estimatedTime||'—';
        const rows=[
            ['Ticket No.',ticketId,'Requested By',requester],
            ['Date Requested',formatDate(record.created||record.created_at||record.date||record.request_date||''),'Priority',priority],
            ['Property / Asset No.',assetId,'Asset Category',assetCategory],
            ['Property / Equipment',propertyName,'Asset Type',assetType],
            ['Accountable Person',accountable,'PCT Target',sla.tracked&&sla.target?this._formatSlaDuration(sla.target):'—'],
            ['PCT Due',sla.tracked?this._formatSlaDue(sla.dueRaw):'—','PCT Time',this._slaTimeText(sla)],
            ['Preferred Date',preferredDate,'Preferred Time',preferredTime]
        ];
        const rowHtml=rows.map(row=>`<tr><th>${esc(row[0])}</th><td>${esc(row[1])}</td><th>${esc(row[2])}</th><td>${esc(row[3])}</td></tr>`).join('');
        const issue=record.description||record.desc||record.nature||'—';
        const printWindow=window.open('','_blank','width=1200,height=850');
        if(!printWindow){alert('Please allow pop-ups temporarily so the Repair Request print preview can open.');return;}
        void this._logClientAuditEvent('report.printed',{
            module:'Incident Console',
            recordId:ticketId,
            fieldPath:'repair_request.print',
            newValue:'Printed',
            details:`User printed Repair Request Details for ${ticketId}.`,
            metadata:{
                report_type:'Repair Request Details',
                ticket_id:ticketId,
                asset_id:assetId,
                asset_category:assetCategory,
                priority:priority,
                prepared_by:preparedBy,
                approved_by:approvedBy
            }
        });
        printWindow.document.open();
        printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Repair Request - ${esc(ticketId)}</title><style>@page{size:A4 landscape;margin:6.4mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;font-family:Arial,sans-serif;color:#0f172a}.sheet{width:100%;max-width:284.2mm;margin:0 auto}.header{text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:5px;margin-bottom:7px}.header .republic{font-size:7px}.header .agency{font-size:8px;font-weight:700}.header h1{font-size:13px;margin:4px 0 1px}.header p{font-size:8px;margin:0;color:#475569}.ticket{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border:1px solid #94a3b8;background:#f8fafc;padding:6px 8px;margin-bottom:7px}.ticket .id{font-family:monospace;font-size:11px;font-weight:700;color:#1d4ed8}.ticket .title{font-size:10px;font-weight:700;text-align:right;max-width:68%}.section-title{margin:7px 0 4px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.05em}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8px}th,td{border:1px solid #94a3b8;padding:4px 5px;vertical-align:top;text-align:left;word-break:break-word}th{width:16%;background:#f8fafc;font-size:7.5px;text-transform:uppercase;color:#475569}td{width:34%}.issue{border:1px solid #94a3b8;min-height:25mm;padding:6px;font-size:8.5px;line-height:1.35;white-space:pre-wrap;word-break:break-word}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:22mm;margin-top:10mm}.sig-label{font-size:8px;margin-bottom:9mm}.sig-name{border-bottom:1px solid #64748b;padding:0 4px 2px;text-align:center;font-size:10px;font-weight:700;text-transform:uppercase;min-height:15px}.sig-caption{text-align:center;margin-top:3px;font-size:7px;color:#64748b}@media print{html,body{width:100%;height:auto}.sheet{max-width:none;width:100%;margin:0}table,tr,th,td,.ticket,.issue,.signatures{break-inside:avoid;page-break-inside:avoid}}</style></head><body><main class="sheet"><div class="header"><div class="republic">Republic of the Philippines</div><div class="agency">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY<br>TESDA-ALBAY PROVINCIAL OFFICE</div><h1>REPAIR REQUEST DETAILS</h1><p>IT Service Management System</p></div><div class="ticket"><div><div style="font-size:7px;text-transform:uppercase;color:#64748b">Ticket No.</div><div class="id">${esc(ticketId)}</div></div><div class="title">${esc(title)}</div></div><div class="section-title">Request and Property Details</div><table><tbody>${rowHtml}</tbody></table><div class="section-title">Reported Issue / Description</div><div class="issue">${esc(issue)}</div><div class="signatures"><div><div class="sig-label">Prepared By:</div><div class="sig-name">${esc(preparedBy)}</div><div class="sig-caption">Name / Signature</div></div><div><div class="sig-label">Approved By:</div><div class="sig-name">${esc(approvedBy)}</div><div class="sig-caption">Name / Signature</div></div></div></main><script>window.addEventListener('load',function(){window.focus();setTimeout(function(){window.print();},180);});<\/script></body></html>`);
        printWindow.document.close();
    },
    openIncidentDetails(index) {
        const record = this._incidentRecords?.[Number(index)];
        if (!record) return;
        const ticketId = String(record.id || record.ticket_id || record.ticketId || '—');
        const assetId = String(record.asset_id || record.assetId || record.asset || 'N/A');
        const assetCategory = this._getRecordAssetCategory(record, assetId) || 'Unclassified';
        const status = String(record.status || 'Pending Inspection');
        const priority = String(record.priority || 'Normal');
        const title = String(record.title || record.nature || record.description || record.desc || 'Repair Request');
        const amount = new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP'
        }).format(this._getTicketAmount(record));
        const sla=this._getIncidentSla(record);
        const fields = [
            ['Ticket No.', ticketId],
            ['Asset / Property No.', assetId],
            ['Asset Category', assetCategory],
            ['Priority', priority],
            ['Status', status],
            ['Estimated Amount', amount],
            ['PCT Target', sla.tracked && sla.target ? this._formatSlaDuration(sla.target) : '—'],
            ['PCT Due', sla.tracked ? this._formatSlaDue(sla.dueRaw) : '—'],
            ['PCT Status', sla.status],
            ['PCT Time', this._slaTimeText(sla)],
            ['Requested By', record.requested_by || record.requestedBy || record.requester || record.name || '—'],
            ['Date Requested', record.created || record.created_at || record.date || record.request_date || '—'],
            ['Preferred Date', record.preferred_date || record.preferredDate || '—'],
            ['Preferred Time', record.preferred_time || record.preferredTime || '—']
        ];
        const body = `
            <div class="space-y-4">
                <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div class="mb-2 flex flex-wrap items-center gap-2">
                        <span class="font-mono text-xs font-bold text-blue-600">${this._escapeHtml ? this._escapeHtml(ticketId) : ticketId}</span>
                        ${typeof ui?.badge === 'function' ? ui.badge(status) : ''}
                        ${this._slaBadgeHtml(sla)}
                    </div>
                    <p class="break-words text-base font-bold leading-6 text-slate-900">${this._escapeHtml ? this._escapeHtml(title) : title}</p>
                    <div class="mt-4 flex justify-end">
                        <button type="button" onclick="views.printIncidentDetails(${Number(index)})" class="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100">
                            <i class="fa-solid fa-print"></i> Print Details
                        </button>
                    </div>
                </div>
                <dl class="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
                    ${fields.map(([label, value]) => `
                        <div class="border-b border-slate-100 py-3">
                            <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${label}</dt>
                            <dd class="mt-1 break-words text-sm leading-5 text-slate-800">${this._escapeHtml ? this._escapeHtml(value) : value}</dd>
                        </div>
                    `).join('')}
                </dl>
                ${(record.description || record.desc || record.nature) ? `
                    <div class="rounded-xl border border-slate-200 p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Reported Issue / Description</p>
                        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">${this._escapeHtml ? this._escapeHtml(record.description || record.desc || record.nature) : ''}</p>
                    </div>
                ` : ''}
            </div>
        `;
        if (typeof ui !== 'undefined' && typeof ui.openDrawer === 'function') {
            ui.openDrawer({
                id: 'incident-details-drawer',
                title: 'Incident Details',
                subtitle: ticketId,
                icon: 'fa-screwdriver-wrench',
                body
            });
        }
    },
    filterRepairHistoryByAssetType(value) {
        this._repairHistoryAssetFilter = value || 'IT Equipment';
        this.filterRepairHistoryRows();
    },
    setRepairHistoryStatusFilter(value) {
        this._repairHistoryStatusFilter = value || 'All';
        this.filterRepairHistoryRows();
    },
    filterRepairHistoryRows() {
        const tbody = document.getElementById('repair-history-table-body');
        if (!tbody) return;
        const category = this._repairHistoryAssetFilter || 'IT Equipment';
        const status = this._repairHistoryStatusFilter || 'All';
        const search = String(document.getElementById('repair-history-search')?.value || '')
            .trim()
            .toLowerCase();
        const categorySelector = document.getElementById('repair-history-asset-category-filter');
        const statusSelector = document.getElementById('repair-history-status-filter');
        if (categorySelector && categorySelector.value !== category) {
            categorySelector.value = category;
        }
        if (statusSelector && statusSelector.value !== status) {
            statusSelector.value = status;
        }
        const rows = Array.from(tbody.querySelectorAll('tr[data-repair-history-row="true"]'));
        let visibleCount = 0;
        rows.forEach((row) => {
            const matchesCategory =
                category === 'All' ||
                String(row.dataset.assetCategory || '') === category;
            const matchesStatus =
                status === 'All' ||
                String(row.dataset.status || '') === status;
            const searchText = String(row.dataset.search || '').toLowerCase();
            const matchesSearch = !search || searchText.includes(search);
            const visible = matchesCategory && matchesStatus && matchesSearch;
            row.classList.toggle('hidden', !visible);
            if (visible) visibleCount += 1;
        });
        const summary = document.getElementById('repair-history-result-summary');
        if (summary) {
            summary.innerHTML = `Showing <strong class="text-slate-800">${visibleCount}</strong> of <strong class="text-slate-800">${rows.length}</strong> repair records`;
        }
        const emptyRow = document.getElementById('repair-history-filter-empty');
        if (emptyRow) {
            emptyRow.classList.toggle('hidden', visibleCount !== 0 || rows.length === 0);
        }
    },
    clearRepairHistoryFilters() {
        this._repairHistoryAssetFilter = 'All';
        this._repairHistoryStatusFilter = 'All';
        const search = document.getElementById('repair-history-search');
        if (search) search.value = '';
        this.filterRepairHistoryRows();
    },
    initializeAssetRegistry(assets) {
        const records = Array.isArray(assets) ? assets : [];
        window.userAssetRegistry = records;
        window.allAssetsData = records;
        window.aimsAssets = records;
        this._assetIndexStamp = '';
        this._refreshAssetIndex(true);
    },
    _showAssetModal(title, bodyHtml, iconClass = 'fa-circle-info') {
        this.closeAssetModal();
        const modal = document.createElement('div');
        modal.id = 'asset-info-modal';
        modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-white w-full max-w-3xl max-h-[88vh] rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center shrink-0">
                            <i class="fa-solid ${iconClass}"></i>
                        </div>
                        <h3 class="font-bold text-slate-800 truncate">${this._escapeHtml(title)}</h3>
                    </div>
                    <button onclick="views.closeAssetModal()" class="text-slate-400 hover:text-slate-700 p-2">
                        <i class="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <div class="p-5 overflow-auto max-h-[calc(88vh-74px)]">
                    ${bodyHtml}
                </div>
            </div>
        `;
        modal.addEventListener('click', (event) => {
            if (event.target === modal) this.closeAssetModal();
        });
        document.body.appendChild(modal);
    },
    closeAssetModal() {
        const modal = document.getElementById('asset-info-modal');
        if (modal) modal.remove();
    },
    _dashboardCurrentUserTokens() {
        const user = window.currentUser || {};
        return [
            user.name,
            user.fullName,
            user.username,
            user.userId,
            user.id,
            user.email
        ]
            .filter(Boolean)
            .map((value) => String(value).trim().toLowerCase())
            .filter(Boolean);
    },
    _dashboardAssignedAssets(assets) {
        const tokens = this._dashboardCurrentUserTokens();
        if (!tokens.length) return [];
        return (assets || []).filter((asset) => {
            const assigned = [
                asset?.user,
                asset?.accountable,
                asset?.assigned_user,
                asset?.assignedUser,
                asset?.raw?.accountable,
                asset?.raw?.remarks
            ]
                .filter(Boolean)
                .map((value) => String(value).replace(/^Issued to\s+/i, '').trim().toLowerCase());
            return assigned.some((value) => tokens.some((token) => value === token || value.includes(token) || token.includes(value)));
        });
    },
    _dashboardTicketDate(ticket) {
        const raw = ticket?.created || ticket?.date || ticket?.created_at || ticket?.createdAt || ticket?.request_date || ticket?.requested_date;
        if (!raw) return null;
        const date = new Date(raw);
        return Number.isNaN(date.getTime()) ? null : date;
    },
    _formatDashboardDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
        if (!value) return 'No date';
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        return new Intl.DateTimeFormat('en-PH', options).format(date);
    },
    _dashboardTicketAsset(ticket) {
        return ticket?.asset_name || ticket?.assetName || ticket?.asset || ticket?.asset_id || ticket?.assetId || 'Unspecified Asset';
    },
    _dashboardTicketTitle(ticket) {
        const title = String(ticket?.title || '').trim();
        if (title && !/^repair:\s*(manual entry|n\/a)$/i.test(title)) return title;
        const desc = String(ticket?.desc || ticket?.description || ticket?.nature || '').trim();
        if (desc) return desc;
        return `Repair: ${this._dashboardTicketAsset(ticket)}`;
    },
    _dashboardStatusBadge(status) {
        const normalized = String(status || 'Pending Inspection');
        const classes = {
            'Pending Inspection': 'bg-amber-50 text-amber-700 border-amber-200',
            'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
            'Resolved': 'bg-emerald-50 text-emerald-700 border-emerald-200',
            'Closed': 'bg-slate-100 text-slate-600 border-slate-200',
            'Cancelled': 'bg-red-50 text-red-700 border-red-200'
        };
        return `<span class="inline-flex items-center px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wide ${classes[normalized] || 'bg-slate-100 text-slate-600 border-slate-200'}">${this._escapeHtml(normalized)}</span>`;
    },
    _normalizeDashboardMaintenance(records) {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        return (records || []).map((record, index) => {
            const title = record?.title || record?.task || record?.activity || record?.maintenance || record?.description || record?.item || record?.equipment || `Maintenance Item ${index + 1}`;
            const rawDate = record?.date || record?.schedule_date || record?.scheduled_date || record?.due_date || record?.next_date || record?.nextDue || record?.scheduledDate;
            const date = rawDate ? new Date(rawDate) : null;
            const validDate = date && !Number.isNaN(date.getTime()) ? date : null;
            const status = record?.status || record?.state || (validDate && validDate < now ? 'Due' : 'Upcoming');
            const asset = record?.asset || record?.asset_name || record?.equipment || record?.location || '';
            return { title, date: validDate, rawDate, status, asset };
        }).filter((item) => item.date || item.rawDate);
    },

    _formatMaintenanceHistoryDate(value){
        if(!value)return 'No timestamp';
        const date=value instanceof Date?value:new Date(value);
        if(Number.isNaN(date.getTime()))return String(value);
        return new Intl.DateTimeFormat('en-PH',{
            month:'short',day:'numeric',year:'numeric',
            hour:'numeric',minute:'2-digit',hour12:true
        }).format(date);
    },
    _maintenanceHistoryActionLabel(action){
        const value=String(action||'Updated').trim().toLowerCase();
        if(value==='created')return 'Created';
        if(value==='patched')return 'Updated';
        if(value==='saved')return 'Saved';
        return value?value.charAt(0).toUpperCase()+value.slice(1):'Updated';
    },
    _friendlyMaintenanceFieldLabel(path){
        const key=String(path||'').trim().toLowerCase();
        const labels=[
            ['editorname','editor'],
            ['accountable','accountable person'],
            ['staffname','assigned staff'],
            ['assetid','asset ID'],
            ['propertyno','property number'],
            ['category','asset category'],
            ['description','asset description'],
            ['location','location'],
            ['status','status'],
            ['remarks','remarks'],
            ['preparedby','prepared by'],
            ['approvedby','approved by']
        ];
        const found=labels.find(([token])=>key.endsWith(token)||key.includes(`.${token}`));
        if(found)return found[1];
        const last=String(path||'').split('.').pop()||'field';
        return last.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').trim().toLowerCase();
    },
    _friendlyMaintenanceValue(value){
        const raw=String(value??'').trim();
        if(!raw||raw==='(blank)'||raw==='null'||raw==='undefined')return 'not previously set';
        return raw;
    },
    _friendlyMaintenanceChangeSummary(record){
        const raw=String(record?.changeSummary||'').trim();
        const formName=String(record?.formName||record?.formType||'Maintenance Plan').trim();
        const roleRaw=String(record?.savedByRole||'').trim().toLowerCase();
        const actor=roleRaw.includes('admin')||roleRaw.includes('it focal')?'Admin':'User';
        if(!raw||/^saved with no detected/i.test(raw))return `${actor} saved the ${formName}.`;
        if(/^initial save$/i.test(raw))return `${actor} created the first record for the ${formName}.`;

        const taskMap={"daily:0:0:0:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Boot","task":"Boot system from a cold start. Monitor for errors and speed of entire boot process."},"daily:0:0:1:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Log-in","task":"Monitor for Errors. Monitor login script."},"daily:0:0:2:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Verify Device Manager settings"},"daily:0:0:2:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check if BIOS up-to-date"},"daily:0:0:2:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Health of Hard Disk (Check Disk, Scandisk and Defrag)"},"daily:0:0:2:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check DVD or CD/RW-drive firmware up-to-date"},"daily:0:0:2:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Memory if it is O.K"},"daily:0:0:2:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"For Laptop: battery run-time is normal"},"daily:0:0:3:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Anti-virus installed"},"daily:0:0:3:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Virus scan done (Clients, Local Area Connection)"},"daily:0:0:4:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Proper Software loads","task":"Required software is installed and operating"},"daily:0:0:5:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Unused software removed"},"daily:0:0:5:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Temporary files removed"},"daily:0:0:5:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Recycle Bin and caches emptied"},"daily:0:0:6:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Periphery devices clean"},"daily:0:0:6:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Dust removed"},"daily:0:0:6:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"No loose parts"},"daily:0:0:6:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Airflow is O.K."},"daily:0:0:6:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Cables unplugged and re-plugged"},"daily:0:0:6:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Fans are operating"},"daily:0:0:7:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Security","task":"Change Password"},"daily:0:1:0:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Mouse","task":"Check Functionality"},"daily:0:1:1:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Keyboard","task":"Check Functionality"},"daily:0:1:2:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Monitor","task":"Check Functionality"},"daily:0:1:3:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"UPS","task":"Check Condition"},"daily:0:1:4:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":""},"daily:0:1:4:1":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Dust removed"},"daily:0:1:4:2":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Cables plugged properly"},"daily:0:1:4:3":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• No Loose Parts"},"daily:0:1:5:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printer","task":""},"daily:0:1:6:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printing Output","task":"Check Print Output / Clean Nozzle and Alignment if needed"},"daily:0:1:7:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cartridge / Toner / Ink","task":"Check Ink Level and Toner"},"daily:0:2:0:0":{"article":"IT / EQUIPMENT","component":"DATA BACK UP","specific":"","task":"Do a Data Back Up (Flash Drive, NAS, External HDD)"},"daily:0:3:0:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Verify the Following:"},"daily:0:3:0:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"TCP/IP and/or IPX Settings are Correct"},"daily:0:3:0:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Domain Name / Workgroup (If connected in a Domain)"},"daily:0:3:0:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Security Settings"},"daily:0:3:0:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Client Configurations"},"daily:0:3:0:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Computer Name"},"daily:0:3:0:6":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Check Internet Connection Speed (Do a Speed Test)"},"daily:0:3:1:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Browser / Proxy Settings","task":"Verify proper settings and operation"},"daily:0:3:2:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Router (Settings and Connections)"},"daily:0:3:2:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Switch (Connection)"},"daily:0:3:2:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Modem (Settings and Connections)"},"daily:0:3:2:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Network Components Clean"},"daily:0:3:2:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Dust removed"},"daily:0:3:2:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Cables plugged properly"},"annual:0:0:0:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Boot","task":"Boot system from a cold start. Monitor for errors and speed of entire boot process."},"annual:0:0:1:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Log-in","task":"Monitor for Errors. Monitor login script."},"annual:0:0:2:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Verify Device Manager settings"},"annual:0:0:2:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check if BIOS up-to-date"},"annual:0:0:2:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Health of Hard Disk (Check Disk, Scandisk and Defrag)"},"annual:0:0:2:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check DVD or CD/RW-drive firmware up-to-date"},"annual:0:0:2:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Memory if it is O.K"},"annual:0:0:2:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"For Laptop: battery run-time is normal"},"annual:0:0:3:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Anti-virus installed"},"annual:0:0:3:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Virus scan done (Clients, Local Area Connection)"},"annual:0:0:4:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Proper Software loads","task":"Required software is installed and operating"},"annual:0:0:5:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Unused software removed"},"annual:0:0:5:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Temporary files removed"},"annual:0:0:5:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Recycle Bin and caches emptied"},"annual:0:0:6:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Periphery devices clean"},"annual:0:0:6:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Dust removed"},"annual:0:0:6:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"No loose parts"},"annual:0:0:6:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Airflow is O.K."},"annual:0:0:6:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Cables unplugged and re-plugged"},"annual:0:0:6:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Fans are operating"},"annual:0:0:7:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Security","task":"Change Password"},"annual:0:1:0:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Mouse","task":"Check Functionality"},"annual:0:1:1:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Keyboard","task":"Check Functionality"},"annual:0:1:2:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Monitor","task":"Check Functionality"},"annual:0:1:3:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"UPS","task":"Check Condition"},"annual:0:1:4:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":""},"annual:0:1:4:1":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"* Dust removed"},"annual:0:1:4:2":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"* Cables plugged properly"},"annual:0:1:4:3":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"* No Loose Parts"},"annual:0:1:5:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printer","task":""},"annual:0:1:6:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printing Output","task":"Check Print Output / Clean Nozzle and Alignment if needed"},"annual:0:1:7:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cartridge / Toner / Ink","task":"Check Ink Level and Toner"},"annual:0:2:0:0":{"article":"IT / EQUIPMENT","component":"DATA BACK UP","specific":"","task":"Do a Data Back Up (Flash Drive, NAS, External HDD)"},"annual:0:3:0:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Verify the Following:"},"annual:0:3:0:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"TCP/IP and/or IPX Settings are Correct"},"annual:0:3:0:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Domain Name / Workgroup (If connected in a Domain)"},"annual:0:3:0:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Security Settings"},"annual:0:3:0:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Client Configurations"},"annual:0:3:0:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Computer Name"},"annual:0:3:0:6":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Check Internet Connection Speed (Do a Speed Test)"},"annual:0:3:1:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Browser / Proxy Settings","task":"Verify proper settings and operation"},"annual:0:3:2:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Router (Settings and Connections)"},"annual:0:3:2:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Switch (Connection)"},"annual:0:3:2:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Modem (Settings and Connections)"},"annual:0:3:2:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Network Components Clean"},"annual:0:3:2:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"* Dust removed"},"annual:0:3:2:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"* Cables plugged properly"},"monthly:desktop:system_boot":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Boot","task":"Boot system from a cold start. Monitor for errors and speed of entire boot process."},"monthly:desktop:system_login":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Log-in","task":"Monitor for Errors. Monitor login script."},"monthly:0:0:0:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Boot","task":"Boot system from a cold start. Monitor for errors and speed of entire boot process."},"monthly:desktop:bios":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check if BIOS up-to-date"},"monthly:desktop:hard_disk":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Health of Hard Disk (Check Disk, Scandisk and Defrag)"},"monthly:0:0:0:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check DVD or CD/RW-drive firmware up-to-date"},"monthly:desktop:memory":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Memory if it is O.K"},"monthly:0:0:0:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"For Laptop: battery run-time is normal"},"monthly:desktop:antivirus":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Anti-virus installed"},"monthly:desktop:virus_scan":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Virus scan done (Clients, Local Area Connection)"},"monthly:0:0:1:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"System Log-in","task":"Monitor for Errors. Monitor login script."},"monthly:0:0:2:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Verify Device Manager settings"},"monthly:desktop:temporary_files":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Temporary files removed"},"monthly:desktop:recycle_cache":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Recycle Bin and caches emptied"},"monthly:desktop:periphery_clean":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Periphery devices clean"},"monthly:desktop:dust_removed":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Dust removed"},"monthly:desktop:no_loose_parts":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"No loose parts"},"monthly:desktop:airflow":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Airflow is O.K."},"monthly:desktop:cables_replugged":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Cables unplugged and re-plugged"},"monthly:desktop:fans":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Fans are operating"},"monthly:0:0:3:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Anti-virus installed"},"monthly:peripheral:mouse":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Mouse","task":"Check Functionality"},"monthly:peripheral:keyboard":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Keyboard","task":"Check Functionality"},"monthly:peripheral:monitor":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Monitor","task":"Check Functionality"},"monthly:peripheral:ups":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"UPS","task":"Check Condition"},"monthly:peripheral:cleaning_header":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":""},"monthly:peripheral:dust_removed":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Dust removed"},"monthly:peripheral:cables":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Cables plugged properly"},"monthly:peripheral:no_loose_parts":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• No Loose Parts"},"monthly:peripheral:printer_header":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printer","task":""},"monthly:peripheral:printing_output":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printing Output","task":"Check Print Output/ Clean Nozzle and Alignment if needed"},"monthly:peripheral:ink":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cartridge/Toner/Ink","task":"Check Ink Level and Toner"},"monthly:1:0:0:0":{"article":"IT / EQUIPMENT","component":"DATA BACK UP","specific":"","task":"Do a Data Back Up (Flash Drive, NAS, External HDD)"},"monthly:network:verify_following":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Verify the Following:"},"monthly:1:1:0:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"TCP/IP and/or IPX Settings are Correct"},"monthly:1:1:0:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Domain Name / Workgroup (If connected in a Domain)"},"monthly:1:1:0:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Security Settings"},"monthly:1:1:0:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Client Configurations"},"monthly:1:1:0:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Computer Name"},"monthly:1:1:0:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Check Internet Connection Speed (Do a Speed Test)"},"monthly:1:1:1:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Browser / Proxy Settings","task":"Verify proper settings and operation"},"monthly:1:1:2:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Router (Settings and Connections)"},"monthly:1:1:2:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Switch (Connection)"},"monthly:1:1:2:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Modem (Settings and Connections)"},"monthly:network:components_clean":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Network Components Clean"},"monthly:network:dust_removed":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Dust removed"},"monthly:1:1:2:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Cables plugged properly"},"monthly:0:0:2:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check if BIOS up-to-date"},"monthly:0:0:2:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Health of Hard Disk (Check Disk, Scandisk and Defrag)"},"monthly:0:0:2:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check DVD or CD/RW-drive firmware up-to-date"},"monthly:0:0:2:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"Check Memory if it is O.K"},"monthly:0:0:2:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Computer Hardware Settings","task":"For Laptop: battery run-time is normal"},"monthly:0:0:3:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Viruses, and malware","task":"Virus scan done (Clients, Local Area Connection)"},"monthly:0:0:4:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Proper Software loads","task":"Required software is installed and operating"},"monthly:0:0:5:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Unused software removed"},"monthly:0:0:5:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Temporary files removed"},"monthly:0:0:5:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Clearance","task":"Recycle Bin and caches emptied"},"monthly:0:0:6:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Periphery devices clean"},"monthly:0:0:6:1":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Dust removed"},"monthly:0:0:6:2":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"No loose parts"},"monthly:0:0:6:3":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Airflow is O.K."},"monthly:0:0:6:4":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Cables unplugged and re-plugged"},"monthly:0:0:6:5":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Interiors, and cleaning","task":"Fans are operating"},"monthly:0:0:7:0":{"article":"IT / EQUIPMENT","component":"DESKTOP COMPUTERS (SYSTEM UNIT) / LAPTOPS","specific":"Security","task":"Change Password"},"monthly:0:1:0:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Mouse","task":"Check Functionality"},"monthly:0:1:1:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Keyboard","task":"Check Functionality"},"monthly:0:1:2:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Monitor","task":"Check Functionality"},"monthly:0:1:3:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"UPS","task":"Check Condition"},"monthly:0:1:4:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":""},"monthly:0:1:4:1":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Dust removed"},"monthly:0:1:4:2":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• Cables plugged properly"},"monthly:0:1:4:3":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cleaning","task":"• No Loose Parts"},"monthly:0:1:5:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printer","task":""},"monthly:0:1:6:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Printing Output","task":"Check Print Output/ Clean Nozzle and Alignment if needed"},"monthly:0:1:7:0":{"article":"IT / EQUIPMENT","component":"PERIPHERAL DEVICES","specific":"Cartridge/Toner/Ink","task":"Check Ink Level and Toner"},"monthly:0:2:0:0":{"article":"IT / EQUIPMENT","component":"DATA BACK UP","specific":"","task":"Do a Data Back Up (Flash Drive, NAS, External HDD)"},"monthly:0:3:0:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Verify the Following:"},"monthly:0:3:0:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"TCP/IP and/or IPX Settings are Correct"},"monthly:0:3:0:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Domain Name / Workgroup (If connected in a Domain)"},"monthly:0:3:0:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Security Settings"},"monthly:0:3:0:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Client Configurations"},"monthly:0:3:0:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Computer Name"},"monthly:0:3:0:6":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Settings","task":"Check Internet Connection Speed (Do a Speed Test)"},"monthly:0:3:1:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Browser / Proxy Settings","task":"Verify proper settings and operation"},"monthly:0:3:2:0":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Router (Settings and Connections)"},"monthly:0:3:2:1":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Check Switch (Connection)"},"monthly:0:3:2:2":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Modem (Settings and Connections)"},"monthly:0:3:2:3":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"Network Components Clean"},"monthly:0:3:2:4":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Dust removed"},"monthly:0:3:2:5":{"article":"IT / EQUIPMENT","component":"NETWORK CONNECTION","specific":"Network Components","task":"• Cables plugged properly"}};
        const body=raw.replace(/^\s*\d+\s+changes?\s*:\s*/i,'').trim();
        const changes=body.split(/;\s*/).map(v=>v.trim()).filter(Boolean).map((part)=>{
            let match=part.match(/^(.+):\s+(.+?)\s*→\s*(.*?)$/);
            if(!match){
                const arrowIndex=part.indexOf('→');
                if(arrowIndex>0){
                    const left=part.slice(0,arrowIndex).trim();
                    const right=part.slice(arrowIndex+1).trim();
                    const delimiterIndex=left.lastIndexOf(': ');
                    if(delimiterIndex>0){
                        match=[part,left.slice(0,delimiterIndex),left.slice(delimiterIndex+2),right];
                    }
                }
            }
            return match?{path:match[1].trim(),oldValue:String(match[2]||'').trim(),newValue:String(match[3]||'').trim()}:null;
        }).filter(Boolean);

        const cleanValue=(value)=>{
            const v=String(value??'').trim();
            return !v||v==='(blank)'||v==='(missing)'||v==='null'||v==='undefined'?'':v;
        };
        const checkedValues=['checked','check','✓','yes','done','true','1'];
        const xValues=['x','no','not inspected','not monitored','not accomplished'];
        const statusAction=(oldValue,newValue)=>{
            const oldV=cleanValue(oldValue).toLowerCase();
            const newV=cleanValue(newValue).toLowerCase();
            if(checkedValues.includes(newV)&&!checkedValues.includes(oldV))return 'checked';
            if(xValues.includes(newV)&&!xValues.includes(oldV))return 'marked X';
            if(!newV&&oldV)return 'cleared';
            return '';
        };
        const frequencyLabel=(token)=>({d:'D',w:'W',m:'M',q:'Q',s:'S',a:'A'}[String(token||'').toLowerCase()]||String(token||'').toUpperCase());

        const parseOperational=(change)=>{
            const path=String(change?.path||'').replace(/^data\./,'').replace(/^Form_Data\./,'');
            const match=path.match(/((?:daily|annual|monthly):[^.]+):(d|w|m|q|s|a)$/i);
            if(!match)return null;
            const action=statusAction(change.oldValue,change.newValue);
            if(!action)return null;
            const baseKey=match[1];
            const info=taskMap[baseKey]||null;
            return{action,frequency:frequencyLabel(match[2]),info,baseKey};
        };

        const operationals=changes.map(parseOperational).filter(Boolean);
        if(operationals.length){
            const first=operationals[0];
            const task=String(first.info?.task||first.info?.specific||'maintenance item').trim();
            const specific=String(first.info?.specific||'').trim();
            const detail=task&&task!==specific?`"${task}"`:(specific?`"${specific}"`:'the maintenance item');
            let sentence=`${actor} ${first.action} the ${first.frequency} of ${detail} on the ${formName}`;
            if(operationals.length>1)sentence+=` and updated ${operationals.length-1} other maintenance item${operationals.length-1===1?'':'s'}`;
            return sentence+'.';
        }

        const nonMeta=changes.find(change=>!String(change.path||'').startsWith('__record_meta.'));
        if(nonMeta){
            const label=this._friendlyMaintenanceFieldLabel(nonMeta.path);
            const newValue=cleanValue(nonMeta.newValue);
            return newValue
                ?`${actor} updated ${label} to ${newValue} on the ${formName}.`
                :`${actor} updated ${label} on the ${formName}.`;
        }
        return `${actor} updated the ${formName}.`;
    },
    _friendlyMaintenancePeriod(value){
        if(!value)return '';
        const raw=String(value).trim();
        if(/^\d{4}$/.test(raw))return raw;
        const date=new Date(raw);
        if(Number.isNaN(date.getTime()))return raw;
        return new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric'}).format(date);
    },
    _renderMaintenanceUpdateHistoryRows(records,limit){
        const rows=(Array.isArray(records)?records:[])
            .slice()
            .sort((a,b)=>new Date(b?.savedAt||0)-new Date(a?.savedAt||0))
            .slice(0,limit);
        if(!rows.length){
            return `<div class="p-7 text-center text-slate-400">
                <i class="fa-solid fa-clock-rotate-left mb-2 text-xl"></i>
                <p class="text-sm font-semibold text-slate-600">No maintenance updates yet</p>
                <p class="mt-1 text-xs">Updates from all Maintenance Plans will appear here.</p>
            </div>`;
        }
        return rows.map((record)=>`
            <div class="border-b border-slate-100 px-4 py-3.5 last:border-b-0">
                <div class="flex items-start gap-3">
                    <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                        <i class="fa-solid fa-clock-rotate-left text-xs"></i>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                            <div class="min-w-0">
                                <p class="text-sm font-bold leading-5 text-slate-800 [overflow-wrap:anywhere]">${this._escapeHtml(record?.formName||record?.formType||'Maintenance Plan')}</p>
                                <p class="mt-1 text-sm leading-5 text-slate-600 [overflow-wrap:anywhere]">${this._escapeHtml(this._friendlyMaintenanceChangeSummary(record))}</p>
                            </div>
                            <span class="shrink-0 rounded-full border border-violet-100 bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">${this._escapeHtml(this._maintenanceHistoryActionLabel(record?.saveAction))}</span>
                        </div>
                        <div class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400">
                            <span><i class="fa-regular fa-clock mr-1"></i>${this._escapeHtml(this._formatMaintenanceHistoryDate(record?.savedAt))}</span>
                            ${record?.savedBy?`<span><i class="fa-regular fa-user mr-1"></i>${this._escapeHtml(record.savedBy)}</span>`:''}
                            ${record?.period?`<span><i class="fa-regular fa-calendar mr-1"></i>${this._escapeHtml(this._friendlyMaintenancePeriod(record.period))}</span>`:''}
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
    },
    async _loadMaintenanceUpdateHistory(containerId='maintenance-update-history-list',limit=4){
        const container=document.getElementById(containerId);
        if(!container)return false;
        try{
            const params=`&limit=${encodeURIComponent(limit)}&_=${Date.now()}`;
            const result=await api.get('getMaintenanceFormHistory',params);
            if(!result?.success)throw new Error(result?.message||result?.error||'Unable to load maintenance update history.');
            if(!document.getElementById(containerId))return false;
            container.innerHTML=this._renderMaintenanceUpdateHistoryRows(result.records,limit);
            return true;
        }catch(error){
            console.error('Maintenance update history load failed:',error);
            if(document.getElementById(containerId)){
                container.innerHTML=`<div class="p-6 text-center text-red-500">
                    <i class="fa-solid fa-triangle-exclamation mb-2"></i>
                    <p class="text-xs font-bold">Unable to load maintenance update history.</p>
                </div>`;
            }
            return false;
        }
    },
    /* Dashboard */
    dashboard(data) {
        this._refreshAssetIndex();
        const tickets = Array.isArray(data?.tickets) ? data.tickets : [];
        const assets = Array.isArray(data?.assets) ? data.assets : [];
        const maintenance = [];
        const assignedAssets = this._dashboardAssignedAssets(assets);
        const openTickets = tickets.filter((ticket) => !['Resolved', 'Closed', 'Cancelled'].includes(ticket?.status));
        const resolvedRepairs = Array.isArray(data?.resolvedRepairs) ? data.resolvedRepairs : [];
        const pendingInspection = tickets.filter((ticket) => ticket?.status === 'Pending Inspection').length;
        const inProgress = tickets.filter((ticket) => ticket?.status === 'In Progress').length;
        const registryAssetCount = assets.length;
        const registryItCount = assets.filter(
            (asset) => this._normalizeAssetCategory(asset?.category) === 'IT Equipment'
        ).length;
        const registryGeneralCount = assets.filter(
            (asset) => this._normalizeAssetCategory(asset?.category) === 'General Equipment'
        ).length;
        const registryUnclassifiedCount = Math.max(
            registryAssetCount - registryItCount - registryGeneralCount,
            0
        );
        const recentTickets = [...tickets]
            .sort((a, b) => (this._dashboardTicketDate(b)?.getTime() || 0) - (this._dashboardTicketDate(a)?.getTime() || 0))
            .slice(0, 5);
        const upcomingMaintenance = [];
        const lastResolvedDate = resolvedRepairs.reduce((latest, record) => {
            const date = this._dashboardTicketDate({ date: record.completed_at || record.date });
            return date && (!latest || date > latest) ? date : latest;
        }, null);
        const pctSummary = window.incidentPct.summarize(tickets, Date.now(), this._getIncidentSla.bind(this));
        const { atRisk: slaAtRisk, breached: slaBreached } = pctSummary;
        const recentCancelledTicket=[...tickets]
            .filter((ticket)=>String(ticket?.status||'')==='Cancelled'&&String(ticket?.cancellation_note||this._getTicketCancellationNote(ticket)||'').trim())
            .sort((a,b)=>(new Date(b?.cancellation_at||this._dashboardTicketDate(b)||0).getTime()||0)-(new Date(a?.cancellation_at||this._dashboardTicketDate(a)||0).getTime()||0))[0]||null;
        const attentionCount=pendingInspection+inProgress+slaAtRisk+slaBreached;
        const incidentRows = recentTickets.length
            ? recentTickets.map((ticket) => {
                const ticketId = ticket?.id || ticket?.ticket_id || ticket?.ticketId || ticket?.request_id || '—';
                const date = this._dashboardTicketDate(ticket);
                const sla=this._getIncidentSla(ticket);
                return `
                    <button type="button"
                            onclick="router.load('tickets')"
                            class="w-full border-b border-slate-100 px-5 py-4 text-left transition last:border-b-0 hover:bg-slate-50/80">
                        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div class="min-w-0 flex-1">
                                <div class="mb-1.5 flex flex-wrap items-center gap-2">
                                    <span class="font-mono text-xs font-bold text-blue-600">${this._escapeHtml(ticketId)}</span>
                                    ${typeof ui?.badge === 'function'
                                        ? ui.badge(ticket?.status || 'Pending Inspection')
                                        : this._dashboardStatusBadge(ticket?.status)}
                                    ${this._slaBadgeHtml(sla)}
                                </div>
                                <p class="text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:anywhere]">${this._escapeHtml(this._dashboardTicketTitle(ticket))}</p>
                                <p class="mt-1 text-xs leading-5 text-slate-500 [overflow-wrap:anywhere]">
                                    <i class="fa-solid fa-cube mr-1 text-slate-400"></i>${this._escapeHtml(this._dashboardTicketAsset(ticket))}
                                </p>
                            </div>
                            <div class="shrink-0 sm:text-right">
                                <p class="text-xs font-medium text-slate-500">${this._escapeHtml(this._formatDashboardDate(date))}</p>
                                <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">${this._escapeHtml(ticket?.priority || '')}</p>
                            </div>
                        </div>
                    </button>
                `;
            }).join('')
            : (typeof ui?.emptyState === 'function'
                ? ui.emptyState({
                    title: 'No incident records',
                    message: 'Your recent repair and incident activity will appear here.',
                    icon: 'fa-circle-check',
                    className: 'm-5'
                })
                : `<div class="p-8 text-center text-slate-400">No incident records to display.</div>`);
        const maintenanceRows = `<div id="maintenance-update-history-list" class="min-h-[120px]">
            <div class="flex items-center justify-center gap-2 p-6 text-xs text-slate-400">
                <i class="fa-solid fa-circle-notch fa-spin text-violet-500"></i> Loading maintenance updates...
            </div>
        </div>`;
        const headerActions = `
            ${typeof ui?.realtimeIndicator === 'function' ? ui.realtimeIndicator('live', {id: 'dashboard-realtime-status'}) : ''}
        `;
        const registryCards = `
            ${typeof ui?.kpiCard === 'function'
                ? ui.kpiCard({
                    label: 'Total Registered',
                    value: registryAssetCount,
                    hint: 'All assets currently available in the AIMS registry',
                    icon: 'fa-cubes-stacked',
                    tone: 'blue',
                    onclick: "router.load('assets')",
                    className: 'shadow-none'
                })
                : ''}
            ${typeof ui?.kpiCard === 'function'
                ? ui.kpiCard({
                    label: 'IT Equipment',
                    value: registryItCount,
                    hint: 'Computers, peripherals and other ICT-related assets',
                    icon: 'fa-desktop',
                    tone: 'blue',
                    onclick: "router.load('assets')",
                    className: 'shadow-none'
                })
                : ''}
            ${typeof ui?.kpiCard === 'function'
                ? ui.kpiCard({
                    label: 'General Equipment',
                    value: registryGeneralCount,
                    hint: 'Non-IT equipment available for viewing in AIMS',
                    icon: 'fa-boxes-stacked',
                    tone: 'slate',
                    onclick: "router.load('assets')",
                    className: 'shadow-none'
                })
                : ''}
            ${registryUnclassifiedCount && typeof ui?.kpiCard === 'function'
                ? ui.kpiCard({
                    label: 'Unclassified',
                    value: registryUnclassifiedCount,
                    hint: 'Records needing category review',
                    icon: 'fa-circle-question',
                    tone: 'amber',
                    onclick: "router.load('assets')",
                    className: 'shadow-none'
                })
                : ''}`;
        const html = `
            <div class="space-y-6 pb-8">
                ${typeof ui?.pageHeader === 'function'
                    ? ui.pageHeader({
                        eyebrow: 'STAFF WORKSPACE',
                        title: 'Executive Dashboard',
                        description: 'Track your incidents, repair activity, AIMS assets and recent Maintenance Plan updates from one place.',
                        icon: 'fa-gauge-high',
                        actions: headerActions
                    })
                    : ''}
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'Open Incidents',
                            value: openTickets.length,
                            hint: `${pendingInspection} awaiting inspection · ${inProgress} in progress`,
                            icon: 'fa-list-check',
                            tone: 'blue',
                            onclick: "router.load('tickets')"
                        })
                        : ''}
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'Resolved Tasks',
                            value: data?.resolved_tickets ?? '—',
                            hint: data?.repairHistoryStatus === 'unavailable'
                                ? 'Repair History unavailable'
                                : data?.repairHistoryStatus === 'loading'
                                    ? 'Checking Repair History…'
                                    : lastResolvedDate
                                        ? `Last resolved ${this._escapeHtml(this._formatDashboardDate(lastResolvedDate))}`
                                        : resolvedRepairs.length ? 'No resolution date recorded' : 'No resolved repairs',
                            icon: 'fa-circle-check',
                            tone: 'emerald',
                            onclick: "router.load('repair_history')"
                        })
                        : ''}
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'AIMS Asset Registry',
                            value: registryAssetCount,
                            hint: `${registryItCount} IT · ${registryGeneralCount} General${registryUnclassifiedCount ? ` · ${registryUnclassifiedCount} Unclassified` : ''}`,
                            icon: 'fa-cubes-stacked',
                            tone: 'violet',
                            onclick: "router.load('assets')"
                        })
                        : ''}
                    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div class="flex items-start justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">System Status</p>
                                <p id="realtime-connection"
                                   data-connected="true"
                                   title="Realtime synchronization connected"
                                   class="mt-2 text-lg font-extrabold text-emerald-600">
                                    Operational
                                </p>
                                <p class="mt-2 text-xs leading-4 text-slate-500">Live data synchronized from ITSM/AIMS</p>
                            </div>
                            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                <i class="fa-solid fa-signal"></i>
                            </div>
                        </div>
                    </section>
                </div>
                ${attentionCount > 0 ? `
                    <section class="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 shadow-sm">
                        <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                            <div class="flex items-start gap-3">
                                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                                    <i class="fa-solid fa-triangle-exclamation"></i>
                                </div>
                                <div>
                                    <p class="text-sm font-bold text-amber-900">Need to Repair</p>
                                    <p class="mt-1 text-xs leading-5 text-amber-800">${pendingInspection?`${pendingInspection} request${pendingInspection===1?'':'s'} awaiting inspection`:''}${pendingInspection&&inProgress?' · ':''}${inProgress?`${inProgress} repair${inProgress===1?'':'s'} currently in progress`:''}${slaAtRisk?` · ${slaAtRisk} PCT at risk`:''}${slaBreached?` · ${slaBreached} PCT breached`:''}</p>
                                    ${(slaAtRisk||slaBreached)?`<div class="mt-2 flex flex-wrap gap-2">${slaBreached?`<button onclick="views.openIncidentSlaFilter('Breached')" class="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700 hover:bg-red-50">${slaBreached} Breached</button>`:''}${slaAtRisk?`<button onclick="views.openIncidentSlaFilter('At Risk')" class="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 hover:bg-amber-50">${slaAtRisk} At Risk</button>`:''}</div>`:''}
                                </div>
                            </div>
                            ${typeof ui?.button === 'function'
                                ? ui.button({
                                    label: 'Open Incident Console',
                                    icon: 'fa-arrow-right',
                                    variant: 'warning',
                                    size: 'sm',
                                    onclick: "router.load('tickets')"
                                })
                                : ''}
                        </div>
                    </section>
                ` : ''}
                ${recentCancelledTicket ? `
                    <section class="rounded-xl border border-red-200 bg-white px-5 py-4 shadow-sm">
                        <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                            <div class="flex min-w-0 items-start gap-3">
                                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                                    <i class="fa-solid fa-ban"></i>
                                </div>
                                <div class="min-w-0">
                                    <p class="text-sm font-bold text-slate-900">Repair Request Cancelled</p>
                                    <p class="mt-1 text-xs leading-5 text-slate-600">
                                        <span class="font-mono font-bold text-blue-600">${this._escapeHtml(recentCancelledTicket?.id || recentCancelledTicket?.ticket_id || recentCancelledTicket?.ticketId || '')}</span>
                                        · ${this._escapeHtml(recentCancelledTicket?.cancellation_note || this._getTicketCancellationNote(recentCancelledTicket))}
                                    </p>
                                </div>
                            </div>
                            <button type="button"
                                    onclick="views.openRepairFollowup('${this._escapeHtml(recentCancelledTicket?.id || recentCancelledTicket?.ticket_id || recentCancelledTicket?.ticketId || '')}')"
                                    class="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700">
                                <i class="fa-solid fa-comments mr-2"></i>View / Follow Up
                            </button>
                        </div>
                    </section>
                ` : ''}
                <div class="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
                    <div class="min-w-0 space-y-6 xl:col-span-2">
                        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div class="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                                <div>
                                    <h2 class="font-bold text-slate-800">Recent Incidents</h2>
                                    <p class="mt-0.5 text-xs text-slate-500">Latest repair and incident activity</p>
                                </div>
                                <button onclick="router.load('tickets')" class="text-xs font-bold text-blue-600 transition hover:text-blue-700">
                                    View All <i class="fa-solid fa-arrow-right ml-1"></i>
                                </button>
                            </div>
                            <div>${incidentRows}</div>
                        </section>
                        <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 class="font-bold text-slate-800">AIMS Registry Overview</h2>
                                    <p class="mt-0.5 text-xs text-slate-500">Current asset inventory available for viewing and repair requests.</p>
                                </div>
                                <button onclick="router.load('assets')" class="text-xs font-bold text-blue-600 transition hover:text-blue-700">
                                    Browse AIMS Assets <i class="fa-solid fa-arrow-right ml-1"></i>
                                </button>
                            </div>
                            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 ${registryUnclassifiedCount ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}">
                                ${registryCards}
                            </div>
                            <div class="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div class="flex items-start gap-3">
                                    <div class="mt-0.5 text-blue-600"><i class="fa-solid fa-circle-info"></i></div>
                                    <div>
                                        <p class="text-xs font-bold text-slate-700">Need to locate equipment?</p>
                                        <p class="mt-0.5 text-xs leading-5 text-slate-500">Open AIMS Assets to search by property number, equipment name, category, or other asset details.</p>
                                    </div>
                                </div>
                                ${typeof ui?.button === 'function'
                                    ? ui.button({
                                        label: 'Open Registry',
                                        icon: 'fa-arrow-right',
                                        variant: 'primary',
                                        size: 'sm',
                                        onclick: "router.load('assets')"
                                    })
                                    : ''}
                            </div>
                        </section>
                    </div>
                    <div class="min-w-0 space-y-6">
                        <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div class="mb-4">
                                <h2 class="font-bold text-slate-800">Quick Actions</h2>
                                <p class="mt-0.5 text-xs text-slate-500">Common ITSM tasks</p>
                            </div>
                            <div class="grid grid-cols-2 gap-3">
                                <button onclick="router.load('request-repair')"
                                        class="col-span-2 rounded-xl bg-red-600 p-4 text-left text-white shadow-sm transition hover:bg-red-700">
                                    <i class="fa-solid fa-screwdriver-wrench mr-2"></i>
                                    <span class="text-sm font-bold">Request Repair</span>
                                    <p class="mt-1 text-[11px] text-red-100">Report an equipment issue</p>
                                </button>
                                <button onclick="router.load('assets')" class="rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50">
                                    <i class="fa-solid fa-cubes-stacked text-blue-600"></i>
                                    <p class="mt-2 text-xs font-bold text-slate-800">My Assets</p>
                                </button>
                                <button onclick="router.load('tickets')" class="rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50">
                                    <i class="fa-solid fa-list-check text-blue-600"></i>
                                    <p class="mt-2 text-xs font-bold text-slate-800">Incidents</p>
                                </button>
                                <button onclick="router.load('maintenance')" class="rounded-xl border border-slate-200 p-4 text-left transition hover:border-violet-300 hover:bg-violet-50">
                                    <i class="fa-solid fa-calendar-check text-violet-600"></i>
                                    <p class="mt-2 text-xs font-bold text-slate-800">Maintenance</p>
                                </button>
                                <button onclick="router.load('repair_history', null, { force: true })" class="rounded-xl border border-slate-200 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50">
                                    <i class="fa-solid fa-clock-rotate-left text-emerald-600"></i>
                                    <p class="mt-2 text-xs font-bold text-slate-800">Repair History</p>
                                </button>
                            </div>
                            <div class="mt-5 border-t border-slate-100 pt-5">
                                ${window.incidentPct.renderDashboardCard(pctSummary, {
                                    breached: "views.openIncidentSlaFilter('Breached')",
                                    atRisk: "views.openIncidentSlaFilter('At Risk')"
                                })}
                            </div>
                        </section>
                        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div class="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                                <div>
                                    <h2 class="font-bold text-slate-800">Maintenance Update History</h2>
                                    <p class="mt-0.5 text-xs text-slate-500">Latest updates from all Maintenance Plans</p>
                                </div>
                                <button onclick="router.load('maintenance')" class="text-xs font-bold text-blue-600 hover:text-blue-700">Plan</button>
                            </div>
                            <div>${maintenanceRows}</div>
                        </section>
                    </div>
                </div>
            </div>
        `;
        ui.render(html);
        void this._loadMaintenanceUpdateHistory();
    },
    setRealtimeConnectionState(isConnected) {
        const indicator = document.getElementById('realtime-connection');
        if (!indicator) return;
        indicator.dataset.connected = String(Boolean(isConnected));
        indicator.textContent = isConnected ? 'Operational' : 'Reconnecting…';
        indicator.title = isConnected
            ? 'Realtime synchronization connected'
            : 'Realtime synchronization reconnecting';
        indicator.classList.toggle('text-emerald-600', Boolean(isConnected));
        indicator.classList.toggle('text-amber-600', !isConnected);
    },
    _maintenanceEditorName(formType){
        const sameForm=String(window.__maintenanceEditorForm||'')===String(formType||'');
        const inMemory=sameForm?String(window.__maintenanceEditorName||'').trim():'';
        return inMemory||String(
            window.currentUser?.name||
            window.currentUser?.fullName||
            window.currentUser?.displayName||
            ''
        ).trim();
    },
    _setMaintenanceEditorName(input,formType){
        const name=String(input?.value||'').trim();
        window.__maintenanceEditorName=name;
        window.__maintenanceEditorForm=String(formType||'');
    },
    _ensureMaintenanceEditorInput(container,formType){
        if(!container)return false;
        const current=container.querySelector('[data-maintenance-editor-input="true"]');
        if(current){
            current.dataset.formType=String(formType||'');
            window.__maintenanceEditorName=String(current.value||'').trim();
            window.__maintenanceEditorForm=String(formType||'');
            return true;
        }
        const titles=Array.from(container.querySelectorAll('h1,h2,h3'));
        const title=titles.find(node=>/maintenance|monitoring|gpmp|preventive/i.test(String(node.textContent||'')))||titles[0];
        if(!title)return false;
        const name=this._maintenanceEditorName(formType);
        const wrap=document.createElement('div');
        wrap.dataset.maintenanceEditorWrap='true';
        wrap.className='mt-2 flex items-center justify-center gap-2 no-print';
        wrap.innerHTML=`<span class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Editor / User</span><input type="text" value="${this._escapeHtml?this._escapeHtml(name):name}" data-maintenance-editor-input="true" data-form-type="${String(formType||'')}" class="h-8 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 text-center text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter editor name">`;
        title.insertAdjacentElement('afterend',wrap);
        const input=wrap.querySelector('[data-maintenance-editor-input="true"]');
        input?.addEventListener('input',()=>this._setMaintenanceEditorName(input,formType));
        input?.addEventListener('change',()=>this._setMaintenanceEditorName(input,formType));
        this._setMaintenanceEditorName(input,formType);
        return true;
    },
    _bindMaintenanceEditorObserver(containerId,selectorId){
        this._maintenanceEditorObserver?.disconnect?.();
        const container=document.getElementById(containerId);
        if(!container)return;
        const apply=()=>{
            const formType=document.getElementById(selectorId)?.value||'';
            if(this._isNonItMaintenanceForm(formType)||String(formType).trim().toLowerCase()==='gpmp'){
                container.querySelectorAll('[data-maintenance-editor-wrap="true"],[data-maintenance-editor="true"]').forEach(node=>node.remove());
                if(String(formType).trim().toLowerCase()==='gpmp'){
                    window.__maintenanceEditorName='';
                    window.__maintenanceEditorForm='gpmp';
                }
                return;
            }
            this._ensureMaintenanceEditorInput(container,formType);
        };
        this._maintenanceEditorObserver=new MutationObserver(()=>requestAnimationFrame(apply));
        this._maintenanceEditorObserver.observe(container,{childList:true,subtree:true});
        requestAnimationFrame(apply);
    },
    _nonItMaintenanceForms() {
        return new Set([
            'plumbing','vehicle','aircon','generator','lighting','housekeeping',
            'buildinggrounds','building_grounds','biometric','waste','waste_disposal',
            'plumbing_pm','vehicle_pm','aircon_pm','generator_pm','lighting_pm',
            'monthly_pm','housekeeping_pm',
            'plumbing_pm_schedule','vehicle_pm_schedule','vehicle_maintenance_schedule',
            'aircon_pm_schedule','generator_pm_schedule','lighting_pm_schedule',
            'gpmp_master_record','housekeeping_maintenance_schedule',
            'building_grounds_preventive_maintenance','biometric_preventive_maintenance',
            'waste_disposal_maintenance'
        ]);
    },
    _isNonItMaintenanceForm(formType) {
        const key=String(formType||'').trim().toLowerCase();

        // Audited/synchronized Non-IT plans are allowed to remain editable.
        // Keep this list intentionally narrow until each remaining plan is audited.
        const editableSyncPlans=new Set([
            'housekeeping',
            'housekeeping_pm',
            'housekeeping_maintenance_schedule',
            'building',
            'buildinggrounds',
            'building_grounds',
            'building_grounds_pm',
            'building_grounds_preventive_maintenance'
        ]);

        if(editableSyncPlans.has(key))return false;

        return this._nonItMaintenanceForms().has(key);
    },

    _isItMaintenanceForm(formType) {
        const key=String(formType||'').trim().toLowerCase();
        return new Set([
            'weekly','weekly_monitoring',
            'itdaily','it_daily_monitoring',
            'itmonthly','it_monthly_checklist',
            'itannual','it_annual_monitoring'
        ]).has(key);
    },

    _isMaintenanceViewNavigationControl(element) {
        if(!element)return false;
        const id=String(element.id||'').toLowerCase();
        const dataNames=Array.from(element.attributes||[]).map(attribute=>String(attribute.name||'').toLowerCase()).join(' ');
        const labelText=String(element.closest('label')?.textContent||'').toLowerCase();
        if(element.matches?.('input[type="date"],input[type="month"],input[type="week"]')){
            return id.includes('date')||id.includes('month')||id.includes('week')||id.includes('period')||dataNames.includes('record-date')||labelText.includes('viewing date')||labelText.includes('viewing week')||labelText.includes('viewing month');
        }
        if(element.matches?.('select')){
            return id.includes('year')||id.includes('date')||id.includes('month')||id.includes('week')||id.includes('period');
        }
        return false;
    },

    _isMaintenanceIdentityControl(element) {
        if(!element)return false;
        return element.matches?.('[data-maintenance-editor-input="true"],[data-maintenance-asset-select="true"]')||
            !!element.closest?.('[data-maintenance-editor="true"],[data-maintenance-editor-wrap="true"]');
    },

    _isPeripheralMaintenanceControl(element) {
        if(!element)return false;
        const tokens=[
            element.id,element.name,element.value,element.dataset?.key,element.dataset?.field,element.dataset?.task,element.dataset?.component,element.dataset?.maintenanceKey
        ].filter(Boolean).join(' ').toLowerCase();
        if(tokens.includes('peripheral'))return true;
        let node=element;
        for(let depth=0;node&&depth<8;depth+=1,node=node.parentElement){
            const text=String(node.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
            if(text.includes('peripheral devices'))return true;
            if(node.matches?.('tr,section,fieldset,article,[data-component],[data-section],[data-maintenance-component]')){
                const meta=[node.dataset?.component,node.dataset?.section,node.dataset?.maintenanceComponent].filter(Boolean).join(' ').toLowerCase();
                if(meta.includes('peripheral'))return true;
            }
        }
        return false;
    },

    _applyItPeripheralOnly(container,formType) {
        if(!container||!this._isItMaintenanceForm(formType))return false;
        this._itPeripheralOnlyObserver?.disconnect?.();
        this._itPeripheralOnlyObserver=null;
        container.dataset.itPeripheralOnly='false';
        container.querySelector('[data-it-peripheral-only-banner="true"]')?.remove();
        return false;
    },
    _applyNonItMaintenanceReadOnly(container,formType) {
        if(!container)return false;
        const selector=document.getElementById('user-maintenance-selector');
        const isCurrentForm=()=>container.isConnected&&(!selector||selector.value===formType);
        if(!isCurrentForm())return false;

        // If a plan has been promoted to audited/editable, remove any stale
        // read-only artifacts left by an earlier render before returning.
        if(!this._isNonItMaintenanceForm(formType)){
            this._nonItReadOnlyObserver?.disconnect?.();
            this._nonItReadOnlyObserver=null;

            container.querySelector('[data-non-it-view-only-banner="true"]')?.remove();
            delete container.dataset.nonItViewOnly;
            delete container.dataset.nonItApplying;

            container.querySelectorAll('[aria-disabled="true"]').forEach((element)=>{
                element.removeAttribute('aria-disabled');
            });
            container.querySelectorAll('.cursor-not-allowed,.opacity-70').forEach((element)=>{
                element.classList.remove('cursor-not-allowed','opacity-70');
            });
            container.querySelectorAll('[data-non-it-original-pointer-events]').forEach((element)=>{
                element.style.pointerEvents=element.dataset.nonItOriginalPointerEvents||'';
                delete element.dataset.nonItOriginalPointerEvents;
            });

            return false;
        }

        container.dataset.nonItViewOnly='true';

        // Allow changing the viewed period and printing it from a view-only form.
        const isReadOnlyControl=(element)=>element.matches('button[data-maintenance-print]')||this._isMaintenanceViewNavigationControl(element);

        // Remove any old access banner before adding the current one.
        container.querySelector('[data-non-it-view-only-banner="true"]')?.remove();
        const banner=document.createElement('div');
        banner.dataset.nonItViewOnlyBanner='true';
        banner.className='no-print mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800';
        banner.innerHTML='<div class="flex items-start gap-3"><i class="fa-solid fa-eye mt-0.5 text-blue-600"></i><div><p class="font-bold">View Only</p><p class="mt-0.5 text-xs leading-5 text-blue-700">You can view and print this maintenance plan. Editing requires Admin access.</p></div></div>';
        container.prepend(banner);

        // Disable every possible interactive control inside the rendered module.
        container.querySelectorAll('input,select,textarea,button').forEach((element)=>{
            if(isReadOnlyControl(element)){
                element.disabled=false;
                element.readOnly=false;
                element.removeAttribute('aria-disabled');
                element.classList.remove('cursor-not-allowed','opacity-70');
                element.style.pointerEvents='';
                return;
            }
            element.disabled=true;
            element.setAttribute('aria-disabled','true');
            element.classList.add('cursor-not-allowed','opacity-70');
            if(element.matches('input[type="text"],input[type="number"],input[type="date"],input[type="time"],textarea')){
                element.readOnly=true;
            }
        });
        container.querySelectorAll('[contenteditable]').forEach((element)=>{
            element.setAttribute('contenteditable','false');
            element.setAttribute('aria-readonly','true');
        });
        container.querySelectorAll('a[href], [onclick], [ondblclick], [onchange], [oninput], [onkeyup], [onkeydown]').forEach((element)=>{
            if(element===container||isReadOnlyControl(element))return;
            element.dataset.nonItOriginalPointerEvents=element.style.pointerEvents||'';
            element.style.pointerEvents='none';
            element.setAttribute('aria-disabled','true');
            element.classList.add('cursor-not-allowed');
        });

        // Some maintenance modules dynamically redraw their body after loading.
        // Keep re-applying read-only state without touching the selector outside this mount point.
        this._nonItReadOnlyObserver?.disconnect?.();
        this._itPeripheralOnlyObserver?.disconnect?.();
        delete container.dataset.nonItApplying;
        const observer=new MutationObserver(()=>{
            if(this._nonItReadOnlyObserver!==observer||!isCurrentForm())return;
            if(container.dataset.nonItApplying==='true')return;
            container.dataset.nonItApplying='true';
            requestAnimationFrame(()=>{
                if(this._nonItReadOnlyObserver!==observer||!isCurrentForm())return;
                try{
                    container.querySelectorAll('input,select,textarea,button').forEach((element)=>{
                        if(isReadOnlyControl(element)){
                            element.disabled=false;
                            element.readOnly=false;
                            element.removeAttribute('aria-disabled');
                            element.classList.remove('cursor-not-allowed','opacity-70');
                            element.style.pointerEvents='';
                            return;
                        }
                        element.disabled=true;
                        element.setAttribute('aria-disabled','true');
                        element.classList.add('cursor-not-allowed','opacity-70');
                        if(element.matches('input[type="text"],input[type="number"],input[type="date"],input[type="time"],textarea')){
                            element.readOnly=true;
                        }
                    });
                    container.querySelectorAll('[contenteditable]').forEach((element)=>{
                        element.setAttribute('contenteditable','false');
                        element.setAttribute('aria-readonly','true');
                    });
                    container.querySelectorAll('a[href], [onclick], [ondblclick], [onchange], [oninput], [onkeyup], [onkeydown]').forEach((element)=>{
                        if(element===container||isReadOnlyControl(element))return;
                        element.style.pointerEvents='none';
                        element.setAttribute('aria-disabled','true');
                        element.classList.add('cursor-not-allowed');
                    });
                }finally{
                    container.dataset.nonItApplying='false';
                }
            });
        });
        this._nonItReadOnlyObserver=observer;
        observer.observe(container,{childList:true,subtree:true});
        return true;
    },
    /* Maintenance */
    jumpToPeripheralDevices() {
        const heading = document.querySelector('#user-maintenance-mount-point [data-user-peripheral-heading]');
        if (!heading) return;

        heading.focus({ preventScroll: true });
        heading.closest('tr').scrollIntoView({
            block: 'start',
            inline: 'nearest',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
        });
    },

    maintenance() {
        const maintenanceForms = ['weekly', 'itdaily', 'gpmp', 'plumbing', 'vehicle', 'aircon', 'generator', 'lighting', 'itmonthly', 'itannual', 'housekeeping', 'building', 'biometric-preventive-maintenance', 'waste-disposal-maintenance'];
        const savedForm = typeof router !== 'undefined' && router.getPageState
            ? router.getPageState('user_maintenance_form', 'weekly', maintenanceForms)
            : 'weekly';
        const html = `
            <div class="mb-4 p-4 bg-white rounded-xl shadow-sm border border-slate-200">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 class="text-lg font-bold text-slate-800">Maintenance Plan</h2>
                    </div>
                    <div class="flex items-center gap-3">
                        <select id="user-maintenance-selector" onchange="views.loadMaintenanceForm(this.value)" class="bg-slate-50 border border-slate-300 text-sm rounded-lg p-2 min-w-[280px]">
                            <option value="weekly" ${savedForm === 'weekly' ? 'selected' : ''}>Weekly IT Monitoring</option>
                            <option value="itdaily" ${savedForm === 'itdaily' ? 'selected' : ''}>IT Daily Monitoring</option>
                            <option value="gpmp" ${savedForm === 'gpmp' ? 'selected' : ''}>General Preventive Plan (GPMP)</option>
                            <option value="plumbing" ${savedForm === 'plumbing' ? 'selected' : ''}>Plumbing PM Schedule</option>
                            <option value="vehicle" ${savedForm === 'vehicle' ? 'selected' : ''}>Vehicle Maintenance Plan</option>
                            <option value="aircon" ${savedForm === 'aircon' ? 'selected' : ''}>Aircon PM Schedule</option>
                            <option value="generator" ${savedForm === 'generator' ? 'selected' : ''}>Generator PM Schedule</option>
                            <option value="lighting" ${savedForm === 'lighting' ? 'selected' : ''}>Lighting PM Schedule</option>
                            <option value="itmonthly" ${savedForm === 'itmonthly' ? 'selected' : ''}>IT Equipment Monthly</option>
                            <option value="itannual" ${savedForm === 'itannual' ? 'selected' : ''}>IT Equipment Annual</option>
                            <option value="housekeeping" ${savedForm === 'housekeeping' ? 'selected' : ''}>Housekeeping Maintenance Schedule</option>
                            <option value="building" ${savedForm === 'building' ? 'selected' : ''}>Building & Grounds Preventive Maintenance</option>
                            <option value="biometric-preventive-maintenance" ${savedForm === 'biometric-preventive-maintenance' ? 'selected' : ''}>Biometric Preventive Maintenance</option>
                            <option value="waste-disposal-maintenance" ${savedForm === 'waste-disposal-maintenance' ? 'selected' : ''}>Waste Disposal Maintenance</option>
                        </select>
                    </div>
                </div>
            </div>
            <div id="user-maintenance-mount-point" class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm min-h-[400px]">
                <div class="flex items-center justify-center p-12">
                    <i class="fa-solid fa-circle-notch fa-spin text-blue-600 mr-3"></i>
                    <span class="text-slate-500 font-medium">Loading Monitoring Module...</span>
                </div>
            </div>
        `;
        ui.render(html);
        this._bindMaintenanceEditorObserver('user-maintenance-mount-point','user-maintenance-selector');
        const navigation = router.navigation;
        requestAnimationFrame(() => {
            if (router.isCurrentNavigation(navigation, 'maintenance') &&
                document.getElementById('user-maintenance-selector')?.value === savedForm) {
                this.loadMaintenanceForm(savedForm);
            }
        });
    },
    async refreshOpenMaintenanceForm(formType=''){
        const selector=document.getElementById('user-maintenance-selector');
        const selected=String(formType||selector?.value||'').trim();
        if(!selected)return false;

        /*
         * REALTIME DATABASE REFRESH:
         * Do not simply re-render the User form from localStorage here.
         * Admin changes already exist in Maintenance_Forms, so the User side
         * must force-load the authoritative record before rendering.
         */
        const sharedModules={
            weekly:window.weeklyMonitoringUser,
            itdaly:window.itEquipmentDailyShared,
            itdaily:window.itEquipmentDailyShared,
            gpmp:window.monthlyMaintenanceUser,
            plumbing:window.plumbingScheduleShared,
            vehicle:window.vehicleScheduleShared||window.vehicleMaintenanceScheduleShared,
            aircon:window.airconScheduleShared,
            generator:window.generatorScheduleShared,
            lighting:window.lightingScheduleShared,
            housekeeping:window.housekeepingScheduleShared,
            itmonthly:window.itEquipmentMonthlyShared,
            itannual:window.itEquipmentAnnualShared,
            building:window.BuildingGroundsSchedule,
            biometric:window.biometricSchedule,
            waste:window.wasteDisposalSchedule
        };
        const module=sharedModules[selected];

        try{
            if (selected === 'weekly' && module?.loadWeekData) {
                const period = module.normalizeWeekPeriod(document.getElementById('user-week-date')?.value);
                if (!period) return false;
                if (!window.maintenanceCloud?.deferWeeklyFrequencyRefresh(period)) {
                    await module.loadWeekData(period, undefined, { background: true });
                }
                return true;
            }
            if(
                selected==='housekeeping' &&
                window.housekeepingScheduleShared?.loadDate
            ){
                const period=
                    window.housekeepingScheduleShared.getSelectedDate?.()
                    ||document.getElementById('housekeeping-monitoring-date')?.value
                    ||'';

                if(period){
                    await window.housekeepingScheduleShared.loadDate(
                        period,
                        'user',
                        { force:true, rerender:true }
                    );

                    const mountPoint=document.getElementById('user-maintenance-mount-point');
                    if(mountPoint){
                        requestAnimationFrame(()=>{
                            this._applyNonItMaintenanceReadOnly(
                                mountPoint,
                                'housekeeping'
                            );
                        });
                    }

                    return true;
                }
            }

            if(
                selected==='building' &&
                (
                    window.BuildingGroundsSchedule?.loadDate ||
                    window.BuildingGroundsSchedule?.refreshCurrentDateFromDatabase
                )
            ){
                const period=
                    window.BuildingGroundsSchedule.getSelectedDate?.()
                    ||document.querySelector('#building-grounds-view [data-bg-record-date]')?.value
                    ||'';

                if(period&&window.BuildingGroundsSchedule.loadDate){
                    await window.BuildingGroundsSchedule.loadDate(
                        period,
                        'user',
                        {force:true,rerender:true}
                    );
                }else{
                    await window.BuildingGroundsSchedule.refreshCurrentDateFromDatabase();
                }

                const mountPoint=document.getElementById('user-maintenance-mount-point');
                if(mountPoint){
                    requestAnimationFrame(()=>{
                        this._applyNonItMaintenanceReadOnly(mountPoint,'building');
                    });
                }

                return true;
            }

            if(
                selected==='itmonthly' &&
                window.itEquipmentMonthlyShared?.loadDate
            ){
                const rawPeriod =
                    window.itEquipmentMonthlyShared.getSelectedDate?.()
                    ||document.getElementById('monthly-monitoring-date')?.value
                    ||new Date().toISOString().slice(0,10);

                const period =
                    window.itEquipmentMonthlyShared.normalizeMonthPeriod?.(rawPeriod)
                    ||rawPeriod;

                await window.itEquipmentMonthlyShared.loadDate(
                    period,
                    'user',
                    {force:true,rerender:true}
                );

                return true;
            }

            if(
                selected==='itannual' &&
                window.itEquipmentAnnualShared?.loadDate
            ){
                const rawPeriod =
                    window.itEquipmentAnnualShared.getSelectedDate?.()
                    ||document.getElementById('annual-monitoring-date')?.value
                    ||new Date().toISOString().slice(0,10);

                const period =
                    window.itEquipmentAnnualShared.normalizeAnnualPeriod?.(rawPeriod)
                    ||rawPeriod;

                await window.itEquipmentAnnualShared.loadDate(
                    period,
                    'user',
                    {force:true,rerender:true}
                );

                return true;
            }

            if(selected==='gpmp'&&module?.refreshCurrentYearFromDatabase){
                await module.refreshCurrentYearFromDatabase({force:true});
                const mountPoint=document.getElementById('user-maintenance-mount-point');
                if(mountPoint)requestAnimationFrame(()=>this._bindMaintenanceEditorObserver('user-maintenance-mount-point','user-maintenance-selector'));
                return true;
            }
            if(module?.refreshCurrentDateFromDatabase){
                await module.refreshCurrentDateFromDatabase();
                const mountPoint=document.getElementById('user-maintenance-mount-point');
                if(mountPoint){
                    if(this._isNonItMaintenanceForm(selected))requestAnimationFrame(()=>this._applyNonItMaintenanceReadOnly(mountPoint,selected));
                    else if(this._isItMaintenanceForm(selected))requestAnimationFrame(()=>this._applyItPeripheralOnly(mountPoint,selected));
                }
                return true;
            }

            if(module?.loadDate){
                const period=module.getSelectedDate?.()
                    ||document.querySelector(
                        '#weekly-monitoring-date,#daily-monitoring-date,#monthly-monitoring-date,#annual-monitoring-date,'+
                        '#plumbing-monitoring-date,#vehicle-monitoring-date,#aircon-monitoring-date,'+
                        '#generator-monitoring-date,#lighting-monitoring-date,#housekeeping-monitoring-date,'+
                        '#building-grounds-monitoring-date,#biometric-monitoring-date,#waste-disposal-monitoring-date'
                    )?.value
                    ||'';
                if(period){
                    await module.loadDate(period,'user',{force:true,rerender:true});
                    const mountPoint=document.getElementById('user-maintenance-mount-point');
                    if(mountPoint){
                        if(this._isNonItMaintenanceForm(selected))requestAnimationFrame(()=>this._applyNonItMaintenanceReadOnly(mountPoint,selected));
                        else if(this._isItMaintenanceForm(selected))requestAnimationFrame(()=>this._applyItPeripheralOnly(mountPoint,selected));
                    }
                    return true;
                }
            }

            /*
             * Last-resort shared database refresh. This refreshes the router's
             * Maintenance_Forms dataset first, then rebuilds the open User form.
             */
            if(typeof router!=='undefined'&&typeof router._refreshDatasetsForDomains==='function'){
                await router._refreshDatasetsForDomains(['maintenance'],{silent:true});
            }
            this.loadMaintenanceForm(selected);
            return true;
        }catch(error){
            console.error('User maintenance realtime refresh failed:',selected,error);
            this.loadMaintenanceForm(selected);
            return false;
        }
    },
    loadMaintenanceForm(formType) {
        const selector = document.getElementById('user-maintenance-selector');
        const standalone = {
            'biometric-preventive-maintenance': window.BiometricSchedule,
            'waste-disposal-maintenance': window.WasteDisposalSchedule
        }[formType];
        if (standalone?.open) return standalone.open(selector);
        const mountPoint = document.getElementById('user-maintenance-mount-point');
        if (!mountPoint) {
            if (selector && router.getSavedView() === 'maintenance') {
                router.savePageState('user_maintenance_form', formType);
                return router.load('maintenance');
            }
            return;
        }
        if (selector && selector.value !== formType) {
            selector.value = formType;
        }
        this._nonItReadOnlyObserver?.disconnect?.();
        this._nonItReadOnlyObserver=null;
        delete mountPoint.dataset.nonItApplying;
        if (typeof router !== 'undefined' && router.savePageState) {
            router.savePageState('user_maintenance_form', formType);
        }
        if (formType === 'weekly') {
            if (typeof window.weeklyMonitoringUser !== 'undefined') {
                mountPoint.innerHTML = weeklyMonitoringUser.renderForm();
                if (typeof weeklyMonitoringUser.initialize === 'function') {
                    weeklyMonitoringUser.initialize();
                }
            } else {
                mountPoint.innerHTML = this.getModuleError('weeklyMonitoringUser.js');
            }
        } else if (formType === 'itdaily') {
            if (typeof window.itEquipmentDailyUser !== 'undefined') {
                mountPoint.innerHTML = itEquipmentDailyUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('itEquipmentDailyUser.js');
            }
        } else if (formType === 'gpmp') {
            if (typeof window.monthlyMaintenanceUser !== 'undefined') {
                mountPoint.innerHTML = monthlyMaintenanceUser.renderForm();
                if (typeof monthlyMaintenanceUser.initialize === 'function') {
                    monthlyMaintenanceUser.initialize();
                } else if (typeof monthlyMaintenanceUser.calculateTotal === 'function') {
                    monthlyMaintenanceUser.calculateTotal();
                }
            } else {
                mountPoint.innerHTML = this.getModuleError('monthlyMaintenanceUser.js');
            }
        } else if (formType === 'plumbing') {
            if (typeof window.plumbingScheduleUser !== 'undefined') {
                mountPoint.innerHTML = plumbingScheduleUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('plumbingScheduleUser.js');
            }
        } else if (formType === 'vehicle') {
            if (typeof window.vehicleScheduleUser !== 'undefined') {
                mountPoint.innerHTML = vehicleScheduleUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('vehicleScheduleUser.js');
            }
        } else if (formType === 'aircon') {
            if (typeof window.airconScheduleUser !== 'undefined') {
                mountPoint.innerHTML = airconScheduleUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('airconScheduleUser.js');
            }
        } else if (formType === 'generator') {
            if (typeof window.generatorScheduleUser !== 'undefined') {
                mountPoint.innerHTML = generatorScheduleUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('generatorScheduleUser.js');
            }
        } else if (formType === 'lighting') {
            if (typeof window.lightingScheduleUser !== 'undefined') {
                mountPoint.innerHTML = lightingScheduleUser.renderForm();
            } else {
                mountPoint.innerHTML = this.getModuleError('lightingScheduleUser.js');
            }
        } else if (formType === 'housekeeping') {
            if (window.housekeepingScheduleShared?.render) {
                mountPoint.innerHTML = window.housekeepingScheduleShared.render(
                    'user',
                    { skipInitialize: true }
                );

                window.requestAnimationFrame(() => {
                    window.housekeepingScheduleShared.bindScreenFit?.();
                    window.housekeepingScheduleShared.fitScreenForm?.();
                    window.housekeepingScheduleShared.initialize?.('user');

                    // Housekeeping is now an audited editable synchronized plan.
                    this._applyNonItMaintenanceReadOnly(
                        mountPoint,
                        'housekeeping'
                    );
                });
            } else {
                mountPoint.innerHTML = this.getModuleError('housekeepingScheduleShared.js');
            }
        } else if (formType === 'building') {
            if (window.BuildingGroundsSchedule?.renderForm) {
                mountPoint.innerHTML =
                    window.BuildingGroundsSchedule.renderForm();

                window.requestAnimationFrame(() => {
                    void window.BuildingGroundsSchedule
                        .initialize?.('user')
                        ?.finally?.(() => {
                            this._applyNonItMaintenanceReadOnly(
                                mountPoint,
                                'building'
                            );
                        });
                });
            } else {
                mountPoint.innerHTML =
                    this.getModuleError('BuildingGroundsSchedule.js');
            }
        } else if (formType === 'itmonthly') {
            if (window.itEquipmentMonthlyShared?.render) {
                mountPoint.innerHTML = window.itEquipmentMonthlyShared.render(
                    'user',
                    { skipInitialize: true }
                );

                window.requestAnimationFrame(async () => {
                    try {
                        window.itEquipmentMonthlyShared.bindScreenFit?.();
                        window.itEquipmentMonthlyShared.fitScreenForm?.();
                        window.itEquipmentMonthlyShared.updateFrequencyProgressButtons?.();

                        const rawPeriod =
                            window.itEquipmentMonthlyShared.getSelectedDate?.() ||
                            document.getElementById('monthly-monitoring-date')?.value ||
                            new Date().toISOString().slice(0, 10);

                        const period =
                            window.itEquipmentMonthlyShared.normalizeMonthPeriod?.(rawPeriod) ||
                            rawPeriod;

                        await window.itEquipmentMonthlyShared.loadDate(
                            period,
                            'user',
                            {
                                force: true,
                                rerender: true
                            }
                        );

                        this._applyItPeripheralOnly?.(
                            document.getElementById('user-maintenance-mount-point'),
                            'itmonthly'
                        );
                    } catch (error) {
                        console.error(
                            'User IT Monthly database hydration failed:',
                            error
                        );
                    }
                });
            } else {
                mountPoint.innerHTML =
                    this.getModuleError('itEquipmentMonthlyShared.js');
            }
        } else if (formType === 'itannual') {
            if (window.itEquipmentAnnualShared?.render) {
                mountPoint.innerHTML = window.itEquipmentAnnualShared.render(
                    'user',
                    { skipInitialize: true }
                );

                window.requestAnimationFrame(async () => {
                    try {
                        window.itEquipmentAnnualShared.bindScreenFit?.();
                        window.itEquipmentAnnualShared.fitScreenForm?.();
                        window.itEquipmentAnnualShared.updateFrequencyProgressButtons?.();

                        const rawPeriod =
                            window.itEquipmentAnnualShared.getSelectedDate?.() ||
                            document.getElementById('annual-monitoring-date')?.value ||
                            new Date().toISOString().slice(0, 10);

                        const period =
                            window.itEquipmentAnnualShared.normalizeAnnualPeriod?.(rawPeriod) ||
                            rawPeriod;

                        await window.itEquipmentAnnualShared.loadDate(
                            period,
                            'user',
                            {
                                force: true,
                                rerender: true
                            }
                        );

                        this._applyItPeripheralOnly?.(
                            document.getElementById('user-maintenance-mount-point'),
                            'itannual'
                        );
                    } catch (error) {
                        console.error(
                            'User IT Annual database hydration failed:',
                            error
                        );
                    }
                });
            } else {
                mountPoint.innerHTML =
                    this.getModuleError('itEquipmentAnnualShared.js');
            }
        }
        if(this._isNonItMaintenanceForm(formType)){
            requestAnimationFrame(()=>this._applyNonItMaintenanceReadOnly(mountPoint,formType));
        }else{
            // Also call the Non-IT guard for audited editable plans so any stale
            // View Only banner/attributes from a previous render are removed.
            requestAnimationFrame(()=>this._applyNonItMaintenanceReadOnly(mountPoint,formType));

            if(this._isItMaintenanceForm(formType)){
                requestAnimationFrame(()=>this._applyItPeripheralOnly(mountPoint,formType));
            }
        }
    },
    getModuleError(moduleName) {
        return `
            <div class="p-6 bg-red-50 border border-red-200 rounded-lg text-red-700">
                <p class="font-bold flex items-center gap-2">
                    <i class="fa-solid fa-triangle-exclamation"></i> Module Load Error
                </p>
                <p class="text-sm mt-1">The file <b>${moduleName}</b> could not be found. Did you link it in user.html?</p>
            </div>
        `;
    },
    _getTicketCancellationNote(ticket) {
        return String(
            ticket?.cancellation_note ||
            ticket?.cancellationNote ||
            ticket?.cancel_note ||
            ticket?.cancelNote ||
            ''
        ).trim();
    },
    openCancellationNoteFromButton(button) {
        if (!button) return;
        const ticketId = String(button.dataset.ticketId || '').trim();
        const encodedNote = String(button.dataset.cancellationNote || '');
        let note = '';
        try {
            note = decodeURIComponent(encodedNote);
        } catch (error) {
            note = encodedNote;
        }
        this.showCancellationNotePopup(ticketId, note);
    },
    showCancellationNotePopup(ticketId, note) {
        const existing = document.getElementById('user-cancellation-note-popup');
        if (existing) existing.remove();
        const overlay = document.createElement('div');
        overlay.id = 'user-cancellation-note-popup';
        overlay.className = 'fixed inset-0 z-[240] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4';
        const safeTicketId = this._escapeHtml(ticketId || 'Cancelled Ticket');
        const safeNote = this._escapeHtml(
            String(note || '').trim() || 'No cancellation note was provided.'
        );
        overlay.innerHTML = `
            <div class="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
                <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
                    <div class="flex items-center gap-3">
                        <div class="relative flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
                            <span class="absolute inset-0 rounded-full bg-red-300 opacity-60 animate-ping"></span>
                            <i class="fa-solid fa-exclamation relative z-10 text-xl font-black" aria-hidden="true"></i>
                        </div>
                        <div>
                            <h3 class="text-lg font-bold text-slate-800">Cancellation Note</h3>
                            <p class="text-sm text-slate-500">
                                Ticket <span class="font-semibold text-slate-700">${safeTicketId}</span>
                            </p>
                        </div>
                    </div>
                    <button type="button"
                            id="user-cancellation-note-close"
                            class="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                            aria-label="Close">
                        <i class="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <div class="px-6 py-5">
                    <div class="rounded-xl border border-red-100 bg-red-50 px-4 py-4">
                        <p class="text-sm leading-6 text-slate-700 whitespace-pre-wrap">${safeNote}</p>
                    </div>
                </div>
                <div class="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
                    <button type="button"
                            id="user-cancellation-followup"
                            class="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700">
                        <i class="fa-solid fa-comments mr-2"></i>Follow Up
                    </button>
                    <button type="button"
                            id="user-cancellation-note-ok"
                            class="rounded-lg bg-slate-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-black">
                        Close
                    </button>
                </div>
            </div>
        `;
        const closePopup = () => overlay.remove();
        overlay.querySelector('#user-cancellation-note-close')?.addEventListener('click', closePopup);
        overlay.querySelector('#user-cancellation-note-ok')?.addEventListener('click', closePopup);
        overlay.querySelector('#user-cancellation-followup')?.addEventListener('click', () => {
            closePopup();
            this.openRepairFollowup(ticketId);
        });
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) closePopup();
        });
        const onKeydown = (event) => {
            if (event.key === 'Escape') {
                document.removeEventListener('keydown', onKeydown);
                closePopup();
            }
        };
        document.addEventListener('keydown', onKeydown);
        document.body.appendChild(overlay);
    },
    _findUserFollowupTicket(ticketId) {
        const id = String(ticketId || '').trim();
        const sources = [
            this._incidentRecords,
            Array.isArray(router?.currentTickets) ? router.currentTickets : null,
            Array.isArray(router?.currentRepairHistory) ? router.currentRepairHistory : null
        ];
        for (const source of sources) {
            if (!Array.isArray(source)) continue;
            const match = source.find((item) =>
                String(item?.id || item?.ticket_id || item?.ticketId || '').trim() === id
            );
            if (match) return match;
        }
        return null;
    },
    _renderUserFollowupMessage(message) {
        const senderSide = String(message?.sender_side || '').trim().toLowerCase();
        const isUser = senderSide === 'user';
        const alignment = isUser ? 'justify-end' : 'justify-start';
        const bubbleClass = isUser
            ? 'border-blue-200 bg-blue-50'
            : 'border-slate-200 bg-white';
        const sender = this._escapeHtml(ui.followupSenderName(message));
        const body = this._escapeHtml(message?.message || '');
        const timestamp = message?.timestamp
            ? this._formatSlaDue(message.timestamp)
            : '';
        return `
            <div class="flex ${alignment}" data-followup-id="${this._escapeHtml(message?.followup_id || '')}">
                <div class="max-w-[88%] rounded-xl border ${bubbleClass} px-3 py-2.5">
                    <div class="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        <span>${sender}</span>
                        ${timestamp ? `<span class="font-normal normal-case text-slate-400">${this._escapeHtml(timestamp)}</span>` : ''}
                    </div>
                    <p class="whitespace-pre-wrap break-words text-sm leading-5 text-slate-700">${body}</p>
                </div>
            </div>
        `;
    },
    async openRepairFollowup(ticketId) {
        const id = String(ticketId || '').trim();
        if (!id) return;
        const localTicket = this._findUserFollowupTicket(id);
        let loadingModal;
        if (typeof ui !== 'undefined' && typeof ui.showModal === 'function') {
            loadingModal = ui.showModal({
                id: 'repair-followup-modal',
                title: 'Repair Request Follow-Up',
                icon: 'fa-comments',
                body: `<div class="flex items-center justify-center gap-3 py-12 text-sm text-slate-500"><i class="fa-solid fa-circle-notch fa-spin text-blue-600"></i><span>Loading follow-up conversation...</span></div>`,
                footer: `<button type="button" onclick="ui.hideModal('repair-followup-modal')" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50">Close</button>`,
                size: 'lg'
            });
            if (loadingModal) loadingModal.dataset.followupTicketId = id;
        }
        let result = null;
        try {
            result = await api.post('getTicketFollowups', { ticket_id: id });
        } catch (error) {
            if (loadingModal && !loadingModal.isConnected) return;
            console.error('Repair request follow-up load failed:', error);
            ui?.hideModal?.('repair-followup-modal');
            alert(`Unable to load follow-up conversation.\n${error.message || error}`);
            return;
        }
        if (loadingModal && !loadingModal.isConnected) return;
        if (!result?.success) {
            ui?.hideModal?.('repair-followup-modal');
            alert(result?.message || result?.error || 'Unable to load follow-up conversation.');
            return;
        }
        const messages = Array.isArray(result.messages) ? result.messages : [];
        const requesterName = String(
            localTicket?.requested_by ||
            localTicket?.requestedBy ||
            localTicket?.requested_by_name ||
            localTicket?.requester ||
            localTicket?.requestor ||
            localTicket?.name ||
            result?.requested_by ||
            result?.requester ||
            window.currentUser?.name ||
            window.currentUser?.fullName ||
            ''
        ).trim();
        const originalTitle = String(localTicket?.title||localTicket?.nature||localTicket?.description||localTicket?.desc||'Repair Request');
        const originalAsset = String(localTicket?.asset_name||localTicket?.assetName||localTicket?.asset||localTicket?.asset_id||localTicket?.assetId||'N/A');
        const currentTicketStatus = String(result.status || localTicket?.status || 'Open').trim() || 'Open';
        const cancellationNote = String(result.cancellation_note||localTicket?.cancellation_note||this._getTicketCancellationNote(localTicket)||'').trim() || 'No cancellation notice was recorded.';
        const cancellationAt = result.cancellation_at || localTicket?.cancellation_at || '';
        const cancelledBy = result.cancelled_by || localTicket?.cancelled_by || '';
        const body = `
            <div class="space-y-4">
                <section class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-xs font-bold text-blue-600">${this._escapeHtml(id)}</span>
                        <span class="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">Repair Request · ${this._escapeHtml(currentTicketStatus)}</span>
                    </div>
                    <p class="mt-2 text-sm font-semibold leading-6 text-slate-900">${this._escapeHtml(originalTitle)}</p>
                    ${requesterName ? `<p class="mt-1 text-xs text-slate-500"><i class="fa-regular fa-user mr-1 text-slate-400"></i>Requested by ${this._escapeHtml(requesterName)}</p>` : ''}
                    <p class="mt-1 text-xs text-slate-500"><i class="fa-solid fa-cube mr-1 text-slate-400"></i>${this._escapeHtml(originalAsset)}</p>
                </section>
                ${currentTicketStatus === 'Cancelled' ? `
                <section class="rounded-xl border border-red-200 bg-red-50/60 p-4">
                    <p class="text-[10px] font-bold uppercase tracking-wide text-red-700">Admin Cancellation Notice</p>
                    <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">${this._escapeHtml(cancellationNote)}</p>
                    <p class="mt-2 text-[11px] text-slate-500">${cancellationAt ? this._escapeHtml(this._formatSlaDue(cancellationAt)) : 'Date not recorded'}${cancelledBy ? ` · Cancelled by ${this._escapeHtml(cancelledBy)}` : ''}</p>
                </section>` : ''}
                <section>
                    <div class="mb-2 flex items-center justify-between gap-3">
                        <h4 class="text-sm font-bold text-slate-800">Follow-Up Conversation</h4>
                        <span class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${messages.length} message${messages.length===1?'':'s'}</span>
                    </div>
                    <div class="max-h-72 space-y-2 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                        ${messages.length ? messages.map((message)=>this._renderUserFollowupMessage(message)).join('') : '<p class="py-6 text-center text-xs text-slate-400">No follow-up messages yet.</p>'}
                    </div>
                </section>
                <section>
                    <label for="user-repair-followup-message" class="mb-2 block text-xs font-bold text-slate-700">Follow-Up Message</label>
                    <textarea id="user-repair-followup-message" rows="4" maxlength="2000" class="w-full resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Write your follow-up about this repair request…"></textarea>
                    <p class="mt-1 text-[10px] leading-4 text-slate-400">Your message will stay linked to ${this._escapeHtml(id)}. It will not create a new repair request.</p>
                    <p id="user-repair-followup-error" class="mt-1 hidden text-xs font-semibold text-red-600">Enter a follow-up message before sending.</p>
                </section>
            </div>
        `;
        const footer = `
            <button type="button" onclick="ui.hideModal('repair-followup-modal')" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50">Close</button>
            <button type="button" id="user-repair-followup-send" onclick="views.sendRepairFollowup('${this._escapeHtml(id)}', this)" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700"><i class="fa-solid fa-paper-plane mr-2"></i>Send Follow-Up</button>
        `;
        if (typeof ui !== 'undefined' && typeof ui.showModal === 'function') {
            const modal=ui.showModal({id:'repair-followup-modal',title:'Repair Request Follow-Up',icon:'fa-comments',body,footer,size:'lg'});
            if(modal) modal.dataset.followupTicketId=id;
        }
    },
    async _syncOpenRepairFollowup(force = false) {
        const modal=document.getElementById('repair-followup-modal');
        const ticketId=String(modal?.dataset?.followupTicketId||'').trim();
        if(!modal||!ticketId||this._followupLiveSyncBusy) return false;
        const version = modal.followupVersion;
        const now=Date.now();
        if(!force&&now-Number(this._followupLiveSyncLastAt||0)<900) return false;
        this._followupLiveSyncBusy=true;
        this._followupLiveSyncLastAt=now;
        try{
            const result=await api.postSilent('getTicketFollowups',{ticket_id:ticketId});
            if (!result?.success || !modal.isConnected || version !== modal.followupVersion) return false;
            const messages=Array.isArray(result.messages)?result.messages:[];
            const conversation=modal.querySelector('.max-h-72.space-y-2');
            if(conversation){
                const currentScrollTop=conversation.scrollTop;
                const wasNearBottom=conversation.scrollHeight-conversation.scrollTop-conversation.clientHeight<80;
                conversation.innerHTML=messages.length?messages.map((message)=>this._renderUserFollowupMessage(message)).join(''):'<p class="py-6 text-center text-xs text-slate-400">No follow-up messages yet.</p>';
                conversation.scrollTop=wasNearBottom?conversation.scrollHeight:currentScrollTop;
            }
            const counter=modal.querySelector('h4 + span');
            if(counter) counter.textContent=`${messages.length} message${messages.length===1?'':'s'}`;
            return true;
        }catch(error){
            console.warn('Live follow-up thread refresh failed:',error);
            return false;
        }finally{
            this._followupLiveSyncBusy=false;
        }
    },
    async sendRepairFollowup(ticketId, button) {
        const modal = document.getElementById('repair-followup-modal');
        if (!modal || modal.dataset.followupTicketId !== ticketId || button?.disabled) return;
        const field = modal.querySelector('#user-repair-followup-message');
        const message = String(field?.value || '').trim();
        if (!message) {
            document.getElementById('user-repair-followup-error')?.classList.remove('hidden');
            field?.focus();
            return;
        }
        const user = window.currentUser;
        if (String(user?.role || '').trim() !== 'User') {
            alert('Sign in to the User portal before sending a follow-up.');
            return;
        }
        const senderName = String(user.name || user.fullName || user.username || 'User').trim() || 'User';
        const originalButtonHtml = button?.innerHTML || '';
        if (button) {
            button.disabled = true;
            button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-2"></i>Sending...';
        }
        try {
            const result = await api.post('submitTicketFollowup', { ticket_id: ticketId, message });
            if (!result?.success) throw new Error(result?.message || result?.error || 'Follow-up could not be sent.');
            modal.followupVersion = (modal.followupVersion || 0) + 1;
            const followup = result.followup || {
                followup_id: result.followup_id || '',
                ticket_id: ticketId,
                timestamp: result.timestamp || new Date().toISOString(),
                sender_name: senderName,
                sender_role: 'User',
                sender_side: 'user',
                message
            };
            const conversation=modal.isConnected?modal.querySelector('.max-h-72'):null;
            if (conversation) {
                const rows = [...conversation.querySelectorAll('[data-followup-id]')];
                const alreadyShown = followup.followup_id && rows.some(row => row.dataset.followupId === followup.followup_id);
                if (!alreadyShown) {
                    conversation.querySelector('p.py-6')?.remove();
                    conversation.insertAdjacentHTML('beforeend', this._renderUserFollowupMessage(followup));
                }
                conversation.scrollTop = conversation.scrollHeight;
                const counter = modal.querySelector('h4 + span');
                const count = rows.length + (alreadyShown ? 0 : 1);
                if (counter) counter.textContent = `${count} message${count === 1 ? '' : 's'}`;
            }
            if(field?.value.trim()===message) field.value='';
            this._publishRealtimeFallback(result,['tickets','repair_history','dashboard'],{action:'ticket.followup.user_message',reason:'user-repair-followup'});
            if(button){
                button.disabled=false;
                button.innerHTML='<i class="fa-solid fa-check mr-2"></i>Sent';
                setTimeout(()=>{
                    if(!button.isConnected) return;
                    button.innerHTML=originalButtonHtml||'<i class="fa-solid fa-paper-plane mr-2"></i>Send Follow-Up';
                },1200);
            }
        } catch(error){
            console.error('Repair request follow-up failed:',error);
            alert(`Unable to send follow-up.\n${error.message || error}`);
            if(button){
                button.disabled=false;
                button.innerHTML=originalButtonHtml||'<i class="fa-solid fa-paper-plane mr-2"></i>Send Follow-Up';
            }
        }
    },
    renderRealtimeTickets(tickets) {
        this.tickets(Array.isArray(tickets) ? tickets : []);
    },
    renderRealtimeRepairHistory(history, filterAssetId = null) {
        this.repairHistory(
            Array.isArray(history) ? history : [],
            filterAssetId
        );
    },
    /* Incidents */
    tickets(tickets) {
        this._refreshAssetIndex();
        const records = Array.isArray(tickets) ? tickets : [];
        this._incidentRecords = records;
        const selectedCategory = this._incidentAssetFilter || 'All';
        const selectedStatus = this._incidentStatusFilter || 'All';
        const selectedPriority = this._incidentPriorityFilter || 'All';
        const selectedSla = this._incidentSlaFilter || 'All';
        const selectedSearch = this._incidentSearchTerm || '';
        const escapeHtml = (value) => String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const formatDate = (value) => {
            if (!value) return 'No date';
            const parsed = new Date(value);
            if (Number.isNaN(parsed.getTime())) return escapeHtml(value);
            return parsed.toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
            });
        };
        const openCount = records.filter((t) => !['Resolved', 'Closed', 'Cancelled'].includes(String(t?.status || ''))).length;
        const pendingCount = records.filter((t) => String(t?.status || '') === 'Pending Inspection').length;
        const inProgressCount = records.filter((t) => String(t?.status || '') === 'In Progress').length;
        const criticalCount = records.filter((t) => String(t?.priority || '').toLowerCase() === 'critical').length;
        const rows = records.map((t, index) => {
            const currentStatus = String(t.status || 'Pending Inspection');
            const ticketId = String(t.id || t.ticket_id || t.ticketId || '—');
            const title = String(t.title || t.nature || t.description || t.desc || 'Repair Request');
            const assetId = String(t.asset_id || t.assetId || t.asset || 'N/A');
            const assetCategory = this._getRecordAssetCategory(t, assetId) || 'Unclassified';
            const priority = String(t.priority || 'Normal');
            const requester = String(t.requested_by || t.requestedBy || t.requester || t.name || '');
            const created = t.created || t.created_at || t.date || t.request_date || '';
            const amount = new Intl.NumberFormat('en-PH', {
                style: 'currency',
                currency: 'PHP'
            }).format(this._getTicketAmount(t));
            const cancellationNote = this._getTicketCancellationNote(t);
            const encodedCancellationNote = encodeURIComponent(cancellationNote);
            const sla=this._getIncidentSla(t);
            const searchText = [
                ticketId,title,assetId,assetCategory,priority,currentStatus,requester,amount,created,sla.status
            ].join(' ').toLowerCase();
            const priorityClass =
                priority.toLowerCase() === 'critical'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : priority.toLowerCase() === 'high'
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600';
            return `
                <article data-incident-row="true"
                         data-asset-category="${escapeHtml(assetCategory)}"
                         data-status="${escapeHtml(currentStatus)}"
                         data-priority="${escapeHtml(priority)}"
                         data-sla-status="${escapeHtml(sla.status)}"
                         data-search="${escapeHtml(searchText)}"
                         class="border-b border-slate-100 p-4 transition last:border-b-0 hover:bg-slate-50/70 md:p-5">
                    <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_190px_190px_120px] xl:items-start">
                        <div class="min-w-0">
                            <div class="flex items-start gap-3">
                                <button type="button"
                                        onclick="views.openIncidentDetails(${index})"
                                        class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition hover:bg-blue-100"
                                        title="View incident details">
                                    <i class="fa-solid fa-screwdriver-wrench"></i>
                                </button>
                                <div class="min-w-0 flex-1">
                                    <div class="mb-1.5 flex flex-wrap items-center gap-2">
                                        <button type="button"
                                                onclick="views.openIncidentDetails(${index})"
                                                class="font-mono text-xs font-bold text-blue-600 hover:underline">
                                            ${escapeHtml(ticketId)}
                                        </button>
                                        <span class="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${priorityClass}">
                                            ${escapeHtml(priority)}
                                        </span>
                                        <span class="inline-flex rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                            ${escapeHtml(assetCategory)}
                                        </span>
                                    </div>
                                    <p class="break-words text-sm font-semibold leading-6 text-slate-900">${escapeHtml(title)}</p>
                                    <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                        <span class="break-all"><i class="fa-solid fa-cube mr-1 text-slate-400"></i>${escapeHtml(assetId)}</span>
                                        ${requester ? `<span><i class="fa-regular fa-user mr-1 text-slate-400"></i>${escapeHtml(requester)}</span>` : ''}
                                    </div>
                                    <div data-sla-ticket-index="${index}" class="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                                        <span data-sla-badge>${this._slaBadgeHtml(sla)}</span>
                                        <span data-sla-time class="${sla.status==='Breached'?'font-bold text-red-600':sla.status==='At Risk'?'font-semibold text-amber-600':'text-slate-500'}">${escapeHtml(this._slaTimeText(sla))}</span>
                                    </div>
                                    <button type="button"
                                            onclick="views.openIncidentDetails(${index})"
                                            class="mt-2 text-[11px] font-bold text-blue-600 hover:text-blue-700">
                                        View complete details <i class="fa-solid fa-arrow-right ml-1"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div class="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-3 xl:border-0 xl:bg-transparent xl:px-0 xl:py-0">
                            <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Estimated Amount</p>
                            <p class="mt-1 text-sm font-extrabold text-slate-900">${escapeHtml(amount)}</p>
                        </div>
                        <div>
                            <p class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</p>
                            <div class="flex flex-wrap items-center gap-2">
                            ${typeof ui?.badge === 'function'
                                ? ui.badge(currentStatus)
                                : `<span class="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700">${this._escapeHtml(currentStatus)}</span>`}
                            ${currentStatus === 'Cancelled' ? `
                                <button type="button"
                                        data-ticket-id="${this._escapeHtml(ticketId)}"
                                        data-cancellation-note="${this._escapeHtml(encodedCancellationNote)}"
                                        onclick="views.openCancellationNoteFromButton(this)"
                                        class="relative inline-flex h-8 w-8 shrink-0 items-center justify-center text-red-600 focus:outline-none"
                                        title="${cancellationNote ? 'View cancellation note' : 'Cancellation note'}"
                                        aria-label="View cancellation note">
                                    <span class="absolute inset-1 rounded-full bg-red-400 opacity-50 animate-ping"></span>
                                    <span class="absolute inset-1 rounded-full bg-red-100"></span>
                                    <i class="fa-solid fa-exclamation relative z-10 text-sm font-black" aria-hidden="true"></i>
                                </button>
                            ` : ''}
                            ${ticketId && ticketId !== '—' ? `
                                <button type="button"
                                        onclick="views.openRepairFollowup('${this._escapeHtml(ticketId)}')"
                                        class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[10px] font-bold uppercase tracking-wide text-blue-700 transition hover:bg-blue-100">
                                    <i class="fa-solid fa-comments"></i>
                                    Follow Up${Number(t.followup_count || 0) ? ` (${Number(t.followup_count || 0)})` : ''}
                                </button>
                            ` : ''}
                        </div>
                        </div>
                        <div class="xl:text-right">
                            <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Date</p>
                            <p class="mt-1 text-xs font-semibold text-slate-600">${formatDate(created)}</p>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
        const headerActions = `
            ${typeof ui?.realtimeIndicator === 'function'
                ? ui.realtimeIndicator('live', { id: 'incident-realtime-status' })
                : ''}
            ${typeof ui?.button === 'function'
                ? ui.button({
                    label: 'Refresh',
                    icon: 'fa-rotate',
                    variant: 'secondary',
                    size: 'sm',
                    onclick: "router.loadTickets({ force: true })"
                })
                : ''}
        `;
        const html = `
            <div class="space-y-5 pb-8">
                ${typeof ui?.pageHeader === 'function'
                    ? ui.pageHeader({
                        eyebrow: 'STAFF WORKSPACE',
                        title: 'My Incident Reports',
                        description: 'Track reported equipment issues, repair status, amounts and request details.',
                        icon: 'fa-list-check',
                        actions: headerActions
                    })
                    : ''}
                <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div class="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total Incidents</p>
                        <p class="mt-1 text-2xl font-extrabold text-slate-900">${records.length}</p>
                    </div>
                    <div class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-amber-600">Pending Inspection</p>
                        <p class="mt-1 text-2xl font-extrabold text-amber-800">${pendingCount}</p>
                    </div>
                    <div class="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-blue-600">In Progress</p>
                        <p class="mt-1 text-2xl font-extrabold text-blue-800">${inProgressCount}</p>
                    </div>
                    <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-red-600">Critical Priority</p>
                        <p class="mt-1 text-2xl font-extrabold text-red-800">${criticalCount}</p>
                    </div>
                </div>
                <section class="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div class="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
                        <div class="flex min-w-0 flex-1 flex-col gap-2 lg:flex-row">
                            <label class="relative min-w-0 flex-1 2xl:max-w-xl">
                                <span class="sr-only">Search incidents</span>
                                <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                                <input id="incident-search"
                                       type="search"
                                       value="${escapeHtml(selectedSearch)}"
                                       oninput="views.setIncidentSearch(this.value)"
                                       placeholder="Search ticket, asset, requester, issue or amount..."
                                       class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                            </label>
                            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                                <select id="incident-asset-category-filter"
                                        onchange="views.filterIncidentConsoleByAssetType(this.value)"
                                        class="h-10 min-w-[165px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                                    <option value="All" ${selectedCategory === 'All' ? 'selected' : ''}>All Assets</option>
                                    <option value="IT Equipment" ${selectedCategory === 'IT Equipment' ? 'selected' : ''}>IT Equipment</option>
                                    <option value="General Equipment" ${selectedCategory === 'General Equipment' ? 'selected' : ''}>General Equipment</option>
                                </select>
                                <select id="incident-status-filter"
                                        onchange="views.setIncidentStatusFilter(this.value)"
                                        class="h-10 min-w-[165px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                                    <option value="All" ${selectedStatus === 'All' ? 'selected' : ''}>All Statuses</option>
                                    <option value="Pending Inspection" ${selectedStatus === 'Pending Inspection' ? 'selected' : ''}>Pending Inspection</option>
                                    <option value="In Progress" ${selectedStatus === 'In Progress' ? 'selected' : ''}>In Progress</option>
                                </select>
                                <select id="incident-priority-filter"
                                        onchange="views.setIncidentPriorityFilter(this.value)"
                                        class="h-10 min-w-[150px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                                    <option value="All" ${selectedPriority === 'All' ? 'selected' : ''}>All Priorities</option>
                                    <option value="Critical" ${selectedPriority === 'Critical' ? 'selected' : ''}>Critical</option>
                                    <option value="High" ${selectedPriority === 'High' ? 'selected' : ''}>High</option>
                                    <option value="Normal" ${selectedPriority === 'Normal' ? 'selected' : ''}>Normal</option>
                                    <option value="Low" ${selectedPriority === 'Low' ? 'selected' : ''}>Low</option>
                                </select>
                                <select id="incident-sla-filter" onchange="views.setIncidentSlaFilter(this.value)" class="h-10 min-w-[150px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                                    <option value="All" ${selectedSla==='All'?'selected':''}>All PCT</option>
                                    <option value="Within PCT" ${selectedSla==='Within PCT'?'selected':''}>Within PCT</option>
                                    <option value="At Risk" ${selectedSla==='At Risk'?'selected':''}>At Risk</option>
                                    <option value="Breached" ${selectedSla==='Breached'?'selected':''}>Breached</option>
                                    <option value="Met PCT" ${selectedSla==='Met PCT'?'selected':''}>Met PCT</option>
                                    <option value="Not Tracked" ${selectedSla==='Not Tracked'?'selected':''}>Not Tracked</option>
                                </select>
                            </div>
                        </div>
                        <button type="button"
                                onclick="views.clearIncidentFilters()"
                                class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                            <i class="fa-solid fa-filter-circle-xmark"></i>
                            Clear Filters
                        </button>
                    </div>
                    <div id="incident-result-summary" class="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        Showing ${records.length} of ${records.length} incidents
                    </div>
                </section>
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div class="hidden border-b border-slate-200 bg-slate-50 px-5 py-3 text-[10px] font-bold uppercase tracking-wide text-slate-400 xl:grid xl:grid-cols-[minmax(0,1fr)_190px_190px_120px]">
                        <span>Request</span>
                        <span>Amount</span>
                        <span>Status</span>
                        <span class="text-right">Date</span>
                    </div>
                    <div id="incident-list">
                        ${rows || `
                            <div class="p-6">
                                ${typeof ui?.emptyState === 'function'
                                    ? ui.emptyState({
                                        title: 'No incident records',
                                        message: 'Incident and repair requests will appear here when available.',
                                        icon: 'fa-inbox'
                                    })
                                    : '<div class="py-10 text-center text-slate-400">No incident records found.</div>'}
                            </div>
                        `}
                    </div>
                    <div id="incident-filter-empty" class="hidden p-6">
                        ${typeof ui?.emptyState === 'function'
                            ? ui.emptyState({
                                title: 'No matching incidents',
                                message: 'Try changing the search text or clearing one of the filters.',
                                icon: 'fa-magnifying-glass',
                                action: typeof ui?.button === 'function'
                                    ? ui.button({
                                        label: 'Clear Filters',
                                        icon: 'fa-filter-circle-xmark',
                                        variant: 'secondary',
                                        size: 'sm',
                                        onclick: 'views.clearIncidentFilters()'
                                    })
                                    : ''
                            })
                            : '<div class="py-10 text-center text-slate-400">No matching incidents.</div>'}
                    </div>
                </section>
            </div>
        `;
        ui.render(html);
        this.filterIncidentConsoleRows();
        this._startIncidentSlaTicker();
        void this._ensureAssetRegistryForRecords(records, 'tickets');
        if(document.getElementById('repair-followup-modal')) void this._syncOpenRepairFollowup(true);
    },
    /* Assets */
    assets(assets) {
        const manager = window.assetManager;
        if (!manager) {
            ui.render('<p class="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">The AIMS Asset Registry could not be loaded.</p>');
            return;
        }

        if (!document.getElementById('asset-root')) {
            ui.render(`<div id="asset-root" class="h-full w-full">${manager.renderView()}</div>`);
            manager.clearFilters();
        }

        const liveAssets = Array.isArray(assets) ? assets : [];
        this.initializeAssetRegistry(liveAssets);
        manager._adoptAssets(liveAssets);
        void manager._ensureHealthDatasets();
    },
    async viewAssetHistory(assetId) {
        const asset = this._getAssetById(assetId);
        const title = asset ? this._getAssetTitle(asset) : assetId;
        this._showAssetModal(`Repair History: ${assetId}`, `
            <div class="flex items-center justify-center p-10 text-slate-500">
                <i class="fa-solid fa-circle-notch fa-spin text-blue-600 mr-3"></i>
                Loading repair history...
            </div>
        `, 'fa-clock-rotate-left');
        try {
            const history = router.currentRepairHistory.length
                ? router.currentRepairHistory
                : await router.getRepairHistoryRecords();
            const assetHistory = (history || []).filter((record) => String(record.asset_id) === String(assetId));
            const rows = assetHistory.map((record) => `
                <tr class="border-b border-slate-100">
                    <td class="p-3 font-mono text-xs text-blue-600">${this._escapeHtml(record.ticket_id || '')}</td>
                    <td class="p-3 text-sm">${this._escapeHtml(record.nature || 'Repair')}</td>
                    <td class="p-3 text-sm text-right">PHP ${parseFloat(record.amount || 0).toLocaleString()}</td>
                    <td class="p-3 text-sm"><span class="px-2 py-1 rounded bg-emerald-100 text-emerald-700 text-xs font-bold">${this._escapeHtml(record.status || 'Repaired')}</span></td>
                    <td class="p-3 text-sm text-slate-500">${this._escapeHtml(record.requested_by || '')}</td>
                </tr>
            `).join('');
            this._showAssetModal(`Repair History: ${assetId}`, `
                <div class="mb-4 rounded-lg border border-blue-100 bg-blue-50 p-4">
                    <p class="text-sm font-bold text-slate-800">${this._escapeHtml(title)}</p>
                    <p class="text-xs text-slate-500 mt-1">${this._escapeHtml(assetId)}</p>
                    <p class="text-xs font-bold text-blue-700 mt-3">This asset has been repaired ${assetHistory.length} time(s).</p>
                </div>
                <div class="rounded-lg border border-slate-200 overflow-auto">
                    <table class="w-full min-w-[720px] text-left">
                        <thead class="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th class="p-3">Ticket ID</th>
                                <th class="p-3">Repair Details</th>
                                <th class="p-3 text-right">Amount</th>
                                <th class="p-3">Status</th>
                                <th class="p-3">Requester</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows || `<tr><td colspan="5" class="p-8 text-center text-slate-400">No completed repair records found for this item.</td></tr>`}
                        </tbody>
                    </table>
                </div>
            `, 'fa-clock-rotate-left');
        } catch (error) {
            console.error('Asset history popup error:', error);
            this._showAssetModal(`Repair History: ${assetId}`, '<p class="text-sm text-red-600 font-bold">Unable to load repair history for this item.</p>', 'fa-clock-rotate-left');
        }
    },
    /* Repair history */
    repairHistory(history, filterAssetId = null) {
        this._refreshAssetIndex();
        const selectedFilter = filterAssetId ? 'All' : (this._repairHistoryAssetFilter || 'All');
        const selectedStatus = this._repairHistoryStatusFilter || 'All';
        const allHistory = Array.isArray(history) ? history : [];
        const filteredData = filterAssetId
            ? allHistory.filter((h) => String(h.asset_id || h.assetId || h.asset || '') === String(filterAssetId))
            : allHistory;
        const escapeHtml = (value) => String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const getDate = (record) =>
            record?.date ||
            record?.created ||
            record?.created_at ||
            record?.request_date ||
            record?.requested_at ||
            record?.date_requested ||
            '';
        const formatDate = (value) => {
            if (!value) return 'No date';
            const parsed = new Date(value);
            if (Number.isNaN(parsed.getTime())) return escapeHtml(value);
            return parsed.toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
            });
        };
        const totalCount = filteredData.length;
        const liveTickets=Array.isArray(router?.currentTickets)?router.currentTickets:[];
        const activeTickets=liveTickets.filter((record)=>['Pending Inspection','In Progress'].includes(String(record?.status||'')));
        const activeCount=filterAssetId
            ? activeTickets.filter((record)=>String(record?.asset_id||record?.assetId||record?.asset||'')===String(filterAssetId)).length
            : activeTickets.length;
        const resolvedCount = filteredData.filter((record) =>
            ['Resolved', 'Closed'].includes(String(record?.status || ''))
        ).length;
        const cancelledCount = filteredData.filter((record) =>
            String(record?.status || '') === 'Cancelled'
        ).length;
        const rows = filteredData.map((h) => {
            const ticketId = String(h.ticket_id || h.id || h.ticketId || '—');
            const assetId = String(h.asset_id || h.assetId || h.asset || 'N/A');
            const assetCategory = this._getRecordAssetCategory(h, assetId) || 'Unclassified';
            const nature = String(h.nature || h.title || h.description || h.desc || 'Repair Request');
            const requester = String(h.requested_by || h.requestedBy || h.requester || h.name || '—');
            const status = String(h.status || 'Pending Inspection');
            const amount = new Intl.NumberFormat('en-PH', {
                style: 'currency',
                currency: 'PHP'
            }).format(this._getTicketAmount(h));
            const cancellationNote = this._getTicketCancellationNote(h);
            const encodedCancellationNote = encodeURIComponent(cancellationNote);
            const sla = this._getIncidentSla(h);
            const searchText = [
                ticketId,
                assetId,
                nature,
                requester,
                status,
                assetCategory,
                amount,
                getDate(h),
                sla.status,
                this._slaTimeText(sla)
            ].join(' ').toLowerCase();
            return `
                <tr data-repair-history-row="true"
                    data-asset-category="${escapeHtml(assetCategory)}"
                    data-status="${escapeHtml(status)}"
                    data-search="${escapeHtml(searchText)}"
                    class="border-b border-slate-100 align-top transition hover:bg-slate-50/80">
                    <td class="w-[52%] px-5 py-4">
                        <div class="flex items-start gap-3">
                            <div class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-clock-rotate-left text-sm"></i>
                            </div>
                            <div class="min-w-0 flex-1">
                                <div class="mb-1.5 flex flex-wrap items-center gap-2">
                                    <span class="font-mono text-xs font-bold text-blue-600">${escapeHtml(ticketId)}</span>
                                    <span class="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                        ${escapeHtml(assetCategory)}
                                    </span>
                                </div>
                                <p class="text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:anywhere]">${escapeHtml(nature)}</p>
                                <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                    <span class="[overflow-wrap:anywhere]"><i class="fa-solid fa-cube mr-1 text-slate-400"></i>${escapeHtml(assetId)}</span>
                                    <span><i class="fa-regular fa-calendar mr-1 text-slate-400"></i>${formatDate(getDate(h))}</span>
                                    <span class="lg:hidden"><i class="fa-regular fa-user mr-1 text-slate-400"></i>${escapeHtml(requester)}</span>
                                </div>
                            </div>
                        </div>
                    </td>
                    <td class="w-[18%] px-4 py-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Amount</p>
                        <p class="mt-1 text-sm font-extrabold text-slate-800">${escapeHtml(amount)}</p>
                    </td>
                    <td class="w-[18%] px-4 py-4">
                        <p class="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</p>
                        <div class="flex flex-wrap items-center gap-2">
                            ${typeof ui?.badge === 'function'
                                ? ui.badge(status)
                                : `<span class="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700">${this._escapeHtml(status)}</span>`}
                            ${this._slaBadgeHtml(sla)}
                            ${status === 'Cancelled' ? `
                                <button type="button"
                                        data-ticket-id="${this._escapeHtml(ticketId)}"
                                        data-cancellation-note="${this._escapeHtml(encodedCancellationNote)}"
                                        onclick="views.openCancellationNoteFromButton(this)"
                                        class="relative inline-flex h-8 w-8 shrink-0 items-center justify-center text-red-600 focus:outline-none"
                                        title="${cancellationNote ? 'View cancellation note' : 'Cancellation note'}"
                                        aria-label="View cancellation note">
                                    <span class="absolute inset-1 rounded-full bg-red-400 opacity-50 animate-ping"></span>
                                    <span class="absolute inset-1 rounded-full bg-red-100"></span>
                                    <i class="fa-solid fa-exclamation relative z-10 text-sm font-black" aria-hidden="true"></i>
                                </button>
                            ` : ''}
                            ${ticketId && ticketId !== '—' ? `
                                <button type="button"
                                        onclick="views.openRepairFollowup('${this._escapeHtml(ticketId)}')"
                                        class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[10px] font-bold uppercase tracking-wide text-blue-700 transition hover:bg-blue-100">
                                    <i class="fa-solid fa-comments"></i>
                                    Follow Up${Number(h.followup_count || 0) ? ` (${Number(h.followup_count || 0)})` : ''}
                                </button>
                            ` : ''}
                        </div>
                        <p class="mt-2 text-[11px] ${sla.status==='Breached'?'font-bold text-red-600':sla.status==='At Risk'?'font-semibold text-amber-600':sla.status==='Met PCT'?'font-semibold text-emerald-600':'text-slate-500'}">
                            <i class="fa-regular fa-clock mr-1"></i>${escapeHtml(this._slaTimeText(sla))}
                        </p>
                    </td>
                    <td class="hidden w-[12%] px-4 py-4 lg:table-cell">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Requester</p>
                        <p class="mt-1 break-words text-xs leading-5 text-slate-600">${escapeHtml(requester)}</p>
                    </td>
                </tr>
            `;
        }).join('');
        const pageTitle = filterAssetId
            ? `Repair History: ${escapeHtml(filterAssetId)}`
            : 'Asset Repair History';
        const headerActions = filterAssetId
            ? (typeof ui?.button === 'function'
                ? ui.button({
                    label: 'Show All Assets',
                    icon: 'fa-list',
                    variant: 'secondary',
                    size: 'sm',
                    onclick: "router.load('repair_history')"
                })
                : '')
            : '';
        const html = `
            <div class="space-y-5 pb-8">
                ${typeof ui?.pageHeader === 'function'
                    ? ui.pageHeader({
                        eyebrow: 'STAFF WORKSPACE',
                        title: pageTitle,
                        description: filterAssetId
                            ? 'Showing lifecycle records for this asset.'
                            : 'Review repair lifecycle records, reported issues, amounts and current status.',
                        icon: 'fa-clock-rotate-left',
                        actions: headerActions
                    })
                    : ''}
                <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div class="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total Records</p>
                        <p class="mt-1 text-2xl font-extrabold text-slate-900">${totalCount}</p>
                    </div>
                    <div class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-amber-600">Active Incidents</p>
                        <p class="mt-1 text-2xl font-extrabold text-amber-800">${activeCount}</p>
                    </div>
                    <div class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Resolved / Closed</p>
                        <p class="mt-1 text-2xl font-extrabold text-emerald-800">${resolvedCount}</p>
                    </div>
                    <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-red-600">Cancelled</p>
                        <p class="mt-1 text-2xl font-extrabold text-red-800">${cancelledCount}</p>
                    </div>
                </div>
                ${!filterAssetId ? `
                    <section class="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                        <div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                            <div class="flex min-w-0 flex-1 flex-col gap-2 md:flex-row">
                                <label class="relative min-w-0 flex-1 xl:max-w-xl">
                                    <span class="sr-only">Search repair history</span>
                                    <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                                    <input id="repair-history-search"
                                           type="search"
                                           oninput="views.filterRepairHistoryRows()"
                                           placeholder="Search ticket, asset, repair, requester or status..."
                                           class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                                </label>
                                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <select id="repair-history-asset-category-filter"
                                            onchange="views.filterRepairHistoryByAssetType(this.value)"
                                            class="h-10 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                        <option value="All" ${selectedFilter === 'All' ? 'selected' : ''}>All Assets</option>
                                        <option value="IT Equipment" ${selectedFilter === 'IT Equipment' ? 'selected' : ''}>IT Equipment</option>
                                        <option value="General Equipment" ${selectedFilter === 'General Equipment' ? 'selected' : ''}>General Equipment</option>
                                    </select>
                                    <select id="repair-history-status-filter"
                                            onchange="views.setRepairHistoryStatusFilter(this.value)"
                                            class="h-10 min-w-[170px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                        <option value="All" ${selectedStatus === 'All' ? 'selected' : ''}>All Statuses</option>
                                        <option value="Pending Inspection" ${selectedStatus === 'Pending Inspection' ? 'selected' : ''}>Pending Inspection</option>
                                        <option value="In Progress" ${selectedStatus === 'In Progress' ? 'selected' : ''}>In Progress</option>
                                        <option value="Resolved" ${selectedStatus === 'Resolved' ? 'selected' : ''}>Resolved</option>
                                        <option value="Closed" ${selectedStatus === 'Closed' ? 'selected' : ''}>Closed</option>
                                        <option value="Cancelled" ${selectedStatus === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                                    </select>
                                </div>
                            </div>
                            <div class="flex shrink-0 items-center gap-2">
                                <button type="button"
                                        onclick="views.clearRepairHistoryFilters()"
                                        class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                                    <i class="fa-solid fa-filter-circle-xmark"></i> Clear
                                </button>
                                <button type="button"
                                        onclick="router.loadRepairHistory(null, { force: true })"
                                        class="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-800 px-3 text-xs font-bold text-white transition hover:bg-black">
                                    <i class="fa-solid fa-rotate"></i> Refresh
                                </button>
                            </div>
                        </div>
                        <div class="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500" id="repair-history-result-summary">
                            Showing ${filteredData.length} of ${filteredData.length} repair records
                        </div>
                    </section>
                ` : ''}
                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div class="w-full overflow-visible">
                        <table class="w-full table-fixed border-collapse text-left">
                            <thead class="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                <tr>
                                    <th class="w-[52%] px-5 py-3.5">Repair Record</th>
                                    <th class="w-[18%] px-4 py-3.5">Amount</th>
                                    <th class="w-[18%] px-4 py-3.5">Status</th>
                                    <th class="hidden w-[12%] px-4 py-3.5 lg:table-cell">Requester</th>
                                </tr>
                            </thead>
                            <tbody id="repair-history-table-body">
                                ${rows || `
                                    <tr>
                                        <td colspan="4" class="p-8">
                                            ${typeof ui?.emptyState === 'function'
                                                ? ui.emptyState({
                                                    title: 'No repair history records',
                                                    message: 'Repair lifecycle records will appear here when available.',
                                                    icon: 'fa-folder-open'
                                            })
                                                : '<div class="text-center text-slate-400">No repair records found.</div>'}
                                        </td>
                                    </tr>
                                `}
                                <tr id="repair-history-filter-empty" class="hidden">
                                    <td colspan="4" class="p-8">
                                        ${typeof ui?.emptyState === 'function'
                                            ? ui.emptyState({
                                                title: 'No matching repair records',
                                                message: 'Try changing the search text or filters.',
                                                icon: 'fa-magnifying-glass',
                                                action: typeof ui?.button === 'function'
                                                    ? ui.button({
                                                        label: 'Clear Filters',
                                                        icon: 'fa-filter-circle-xmark',
                                                        variant: 'secondary',
                                                        size: 'sm',
                                                        onclick: 'views.clearRepairHistoryFilters()'
                                                    })
                                                    : ''
                                            })
                                            : '<div class="text-center text-slate-400">No matching records.</div>'}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        `;
        ui.render(html);
        if (!filterAssetId) {
            this.filterRepairHistoryRows();
        }
        void this._ensureAssetRegistryForRecords(
            allHistory,
            'repair_history',
            filterAssetId
        );
        if(document.getElementById('repair-followup-modal')) void this._syncOpenRepairFollowup(true);
    },
}

if(typeof window!=='undefined'&&!window.__itsmUserMaintenanceRealtimeRefreshBound){
    window.__itsmUserMaintenanceRealtimeRefreshBound=true;
    let refreshTimer=null;
    const refreshUserMaintenance=()=>{
        const selected = document.getElementById('user-maintenance-selector')?.value;
        if (!selected || typeof views?.refreshOpenMaintenanceForm !== 'function') return;
        if (['itdaily', 'weekly', 'itmonthly', 'itannual', 'gpmp'].includes(selected)) return;
        if(refreshTimer)window.clearTimeout(refreshTimer);
        refreshTimer=window.setTimeout(()=>{
            refreshTimer=null;
            if (document.getElementById('user-maintenance-selector')?.value !== selected) return;
            Promise.resolve(views.refreshOpenMaintenanceForm(selected))
                .catch(error=>console.error('User maintenance refresh event failed:',error));
        },180);
    };
    window.addEventListener('itsm:maintenance-refresh',refreshUserMaintenance);
    window.addEventListener('maintenancecloud:remote-record',refreshUserMaintenance);
}

window.__ITSM_USER_VIEWS_VERSION__ = 'audit-client-events-pass152';
