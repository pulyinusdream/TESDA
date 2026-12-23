








window.__ITSM_VIEWS_ADMIN_VERSION__ = 'admin-pct-terminology-pass246';
(function installITSMAdminViews(global){
const nextViews = {
    _followupLiveSyncBusy: false,
    _followupLiveSyncLastAt: 0,
    _assetCategoryIndex: new Map(),
    _assetCategoryIndexStamp: '',
    _publishRealtimeFallback(result, domains, meta = {}) {
        if (result?.realtime) return;
        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.notifyLocalChange === 'function'
        ) {
            window.itsmRealtime.notifyLocalChange(domains, {
                action: meta.action || '',
                reason: meta.reason || 'admin-view-fallback',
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
                source: 'views-admin',
                reason: 'local-admin-action'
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
    _getAssetRegistries() {
        const registries = [];
        const add = (value) => {
            if (Array.isArray(value) && value.length) registries.push(value);
        };
        if (typeof router !== 'undefined') {
            add(router.currentData);
            add(router.currentAssets);
            add(router.allAssets);
        }
        if (typeof assetManager !== 'undefined') {
            add(assetManager.currentAssets);
            add(assetManager.assets);
            add(assetManager.allAssets);
            add(assetManager.currentData);
            add(assetManager.filteredAssets);
        }
        if (typeof window !== 'undefined') {
            add(window.allAssetsData);
            add(window.userAssetRegistry);
            add(window.aimsAssets);
            add(window.assetsData);
        }
        return registries;
    },
    _getAssetRegistryStamp(registries) {
        return (registries || [])
            .map((items) => {
                const first = items?.[0];
                const last = items?.[items.length - 1];
                const firstId =
                    first?.propNo || first?.id || first?.property_no || '';
                const lastId =
                    last?.propNo || last?.id || last?.property_no || '';
                return `${items.length}:${firstId}:${lastId}`;
            })
            .join('|');
    },
    _refreshAssetCategoryIndex(force = false) {
        const registries = this._getAssetRegistries();
        const stamp = this._getAssetRegistryStamp(registries);
        if (!force && stamp && stamp === this._assetCategoryIndexStamp) {
            return this._assetCategoryIndex;
        }
        const index = new Map();
        registries.forEach((registry) => {
            registry.forEach((asset) => {
                if (!asset || typeof asset !== 'object') return;
                const category = this._normalizeAssetCategory(
                    asset.category ||
                    asset.asset_category ||
                    asset.assetCategory ||
                    asset.equipment_category ||
                    asset.equipmentCategory ||
                    asset.raw?.category ||
                    asset.raw?.asset_category ||
                    asset.raw?.assetCategory ||
                    asset.raw?.equipment_category ||
                    asset.raw?.equipmentCategory
                );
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
                    if (!key || index.has(key)) return;
                    index.set(key, {
                        asset,
                        category
                    });
                });
            });
        });
        this._assetCategoryIndex = index;
        this._assetCategoryIndexStamp = stamp;
        return index;
    },
    /* Asset categories */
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
        const target = String(assetId || '').trim();
        if (!target) return null;
        const index = this._refreshAssetCategoryIndex();
        return index.get(target)?.asset || null;
    },
    _getRecordAssetCategory(record, assetId) {
        const directCategory = record && (
            record.category ||
            record.asset_category ||
            record.assetCategory ||
            record.equipment_category ||
            record.equipmentCategory ||
            record.raw?.category ||
            record.raw?.asset_category ||
            record.raw?.assetCategory ||
            record.raw?.equipment_category ||
            record.raw?.equipmentCategory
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
            asset.raw?.asset_category ||
            asset.raw?.equipmentCategory ||
            asset.raw?.equipment_category
        );
    },
    async _hydrateRepairHistoryAssetRegistry(history, filterAssetId = null) {
        if (this._repairHistoryAssetHydrationInFlight) {
            return this._repairHistoryAssetHydrationInFlight;
        }
        const records = Array.isArray(history) ? history : [];
        const unresolved = records.some((record) => {
            const assetId =
                record?.asset_id ||
                record?.assetId ||
                record?.asset ||
                '';
            return assetId && !this._getRecordAssetCategory(record, assetId);
        });
        if (!unresolved || this._repairHistoryAssetRegistryHydrated) {
            return false;
        }
        const navigation = typeof router !== 'undefined' ? router.navigation : null;
        this._repairHistoryAssetHydrationInFlight = (async () => {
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
                if (assets.length) {
                    if (typeof assetManager !== 'undefined') {
                        assetManager.currentAssets = assets;
                    }
                    window.allAssetsData = assets;
                    window.aimsAssets = assets;
                    this._refreshAssetCategoryIndex(true);
                    this._repairHistoryAssetRegistryHydrated = true;
                    if (
                        typeof router === 'undefined' ||
                        router.isCurrentNavigation?.(navigation, 'repair_history')
                    ) {
                        this.repairHistory(records, filterAssetId);
                    }
                    return true;
                }
                this._repairHistoryAssetRegistryHydrated = true;
                return false;
            } finally {
                this._repairHistoryAssetHydrationInFlight = null;
            }
        })();
        return this._repairHistoryAssetHydrationInFlight;
    },
    async _hydrateIncidentAssetRegistry(tickets) {
        if (this._incidentAssetHydrationInFlight) {
            return this._incidentAssetHydrationInFlight;
        }
        const records = Array.isArray(tickets) ? tickets : [];
        const unresolved = records.some((record) => {
            const assetId =
                record?.asset_id ||
                record?.assetId ||
                record?.asset ||
                '';
            return assetId && !this._getRecordAssetCategory(record, assetId);
        });
        if (!unresolved || this._incidentAssetRegistryHydrated) {
            return false;
        }
        this._incidentAssetHydrationInFlight = (async () => {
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
                if (assets.length) {
                    if (typeof assetManager !== 'undefined') {
                        assetManager.currentAssets = assets;
                    }
                    window.allAssetsData = assets;
                    window.aimsAssets = assets;
                    this._refreshAssetCategoryIndex(true);
                    this._incidentAssetRegistryHydrated = true;
                    if (
                        typeof router === 'undefined' ||
                        router.getSavedView?.() === 'tickets'
                    ) {
                        this.tickets(records);
                    }
                    return true;
                }
                this._incidentAssetRegistryHydrated = true;
                return false;
            } finally {
                this._incidentAssetHydrationInFlight = null;
            }
        })();
        return this._incidentAssetHydrationInFlight;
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
        return window.incidentPct.normalizeStatus(value);
    },

    _getIncidentSla(ticket, nowMs = Date.now()) {
        return window.incidentPct.getStatus(ticket, nowMs);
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
    async reviewHistoryFollowup() {
        const ids = this._dashboardHistoryFollowupIds || [];
        if (!ids.length) return;
        const loading = router.load('repair_history', ids.length > 1 ? { followupIds: ids } : null);
        const navigation = router.navigation;
        await loading;
        if (ids.length === 1 && router.isCurrentNavigation(navigation, 'repair_history')) {
            await this.openRepairFollowup(ids[0]);
        }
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
        document.getElementById('incident-print-setup')?.remove();
        const ticketId=String(record.id||record.ticket_id||record.ticketId||'—');
        const esc=(value)=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
        const overlay=document.createElement('div');
        overlay.id='incident-print-setup';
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
                <button type="button" id="incident-print-setup-close" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="space-y-5 px-6 py-5">
                <div class="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                    <p class="text-xs leading-5 text-blue-800"><i class="fa-solid fa-circle-info mr-1.5"></i>Enter both names below. The <strong>Open Print Preview</strong> button will be enabled automatically when both fields are completed.</p>
                </div>
                <div>
                    <label for="incident-print-prepared-by" class="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Prepared By <span class="text-red-500">*</span></label>
                    <input type="text" id="incident-print-prepared-by" autocomplete="off" class="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter prepared by name">
                </div>
                <div>
                    <label for="incident-print-approved-by" class="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Approved By <span class="text-red-500">*</span></label>
                    <input type="text" id="incident-print-approved-by" autocomplete="off" class="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter approved by name">
                </div>
            </div>
            <div class="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button type="button" id="incident-print-setup-cancel" class="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">Cancel</button>
                <button type="button" id="incident-print-setup-confirm" disabled class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500">
                    <i class="fa-solid fa-print"></i> Open Print Preview
                </button>
            </div>
        </div>`;
        document.body.appendChild(overlay);
        const prepared=overlay.querySelector('#incident-print-prepared-by');
        const approved=overlay.querySelector('#incident-print-approved-by');
        const confirm=overlay.querySelector('#incident-print-setup-confirm');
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
        overlay.querySelector('#incident-print-setup-cancel')?.addEventListener('click',close);
        overlay.querySelector('#incident-print-setup-close')?.addEventListener('click',close);
        overlay.addEventListener('click',(event)=>{if(event.target===overlay)close();});
        document.addEventListener('keydown',onKeydown);
        requestAnimationFrame(()=>prepared?.focus());
    },
    _openIncidentPrintPreview(index,preparedBy,approvedBy) {
        const record=this._incidentRecords?.[Number(index)];
        if(!record)return;
        const esc=(value)=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
        const ticketId=String(record.id||record.ticket_id||record.ticketId||'—');
        const assetId=String(record.asset_id||record.assetId||record.asset||record.property_no||'N/A');
        const assetCategory=this._getRecordAssetCategory(record,assetId)||'Unclassified';
        const priority=String(record.priority||'Normal');
        const title=String(record.title||record.nature||record.description||record.desc||'Repair Request');
        const requester=String(record.requested_by||record.requestedBy||record.requester||record.name||'—');
        const created=record.created||record.created_at||record.date||record.request_date||'';
        const rawDescription=String(record.description||record.desc||record.nature||'').trim()||'—';
        const sla=this._getIncidentSla(record);
        const formatDate=(value)=>{
            if(!value)return '—';
            const parsed=new Date(value);
            return Number.isNaN(parsed.getTime())?String(value):parsed.toLocaleString('en-PH',{month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
        };
        const asset=this._findAssetForCategory(assetId)||{};
        const propertyName=String(record.asset_name||record.assetName||asset.article||asset.name||asset.description||asset.desc||asset.raw?.article||asset.raw?.name||asset.raw?.description||asset.raw?.desc||title.replace(/^Repair:\s*/i,'')||'—');
        const accountable=String(asset.accountable||asset.accountable_person||asset.accountablePerson||asset.user||asset.raw?.accountable||asset.raw?.accountable_person||asset.raw?.accountablePerson||record.accountable||record.accountable_person||record.accountablePerson||'—');
        const assetType=String(asset.source||asset.type||asset.asset_type||asset.assetType||asset.raw?.source||asset.raw?.type||asset.raw?.asset_type||'—');
        const preferredDate=record.preferred_date||record.preferredDate||record.estimated_date||record.estimatedDate||'—';
        const preferredTime=record.preferred_time||record.preferredTime||record.estimated_time||record.estimatedTime||'—';
        const rows=[
            ['Ticket No.',ticketId,'Requested By',requester],
            ['Date Requested',formatDate(created),'Priority',priority],
            ['Property / Asset No.',assetId,'Asset Category',assetCategory],
            ['Property / Equipment',propertyName,'Asset Type',assetType],
            ['Accountable Person',accountable,'PCT Target',sla.tracked&&sla.target?this._formatSlaDuration(sla.target):'—'],
            ['PCT Due',sla.tracked?this._formatSlaDue(sla.dueRaw):'—','PCT Time',this._slaTimeText(sla)],
            ['Preferred Date',preferredDate,'Preferred Time',preferredTime]
        ];
        const rowHtml=rows.map(row=>`<tr><th>${esc(row[0])}</th><td>${esc(row[1])}</td><th>${esc(row[2])}</th><td>${esc(row[3])}</td></tr>`).join('');
        const printWindow=window.open('','_blank','width=1200,height=850');
        if(!printWindow){alert('Please allow pop-ups temporarily so the Repair Request print preview can open.');return;}
        printWindow.document.open();
        printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Repair Request - ${esc(ticketId)}</title><style>@page{size:A4 landscape;margin:6.4mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;font-family:Arial,sans-serif;color:#0f172a}.sheet{width:100%;max-width:284.2mm;margin:0 auto}.header{text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:5px;margin-bottom:7px}.header .republic{font-size:7px}.header .agency{font-size:8px;font-weight:700}.header h1{font-size:13px;margin:4px 0 1px}.header p{font-size:8px;margin:0;color:#475569}.ticket{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border:1px solid #94a3b8;background:#f8fafc;padding:6px 8px;margin-bottom:7px}.ticket .id{font-family:monospace;font-size:11px;font-weight:700;color:#1d4ed8}.ticket .title{font-size:10px;font-weight:700;text-align:right;max-width:68%}.section-title{margin:7px 0 4px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.05em}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8px}th,td{border:1px solid #94a3b8;padding:4px 5px;vertical-align:top;text-align:left;word-break:break-word}th{width:16%;background:#f8fafc;font-size:7.5px;text-transform:uppercase;color:#475569}td{width:34%}.issue{border:1px solid #94a3b8;min-height:25mm;padding:6px;font-size:8.5px;line-height:1.35;white-space:pre-wrap;word-break:break-word}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:22mm;margin-top:10mm}.sig-label{font-size:8px;margin-bottom:9mm}.sig-name{border-bottom:1px solid #64748b;padding:0 4px 2px;text-align:center;font-size:10px;font-weight:700;text-transform:uppercase;min-height:15px}.sig-caption{text-align:center;margin-top:3px;font-size:7px;color:#64748b}@media print{html,body{width:100%;height:auto}.sheet{max-width:none;width:100%;margin:0}table,tr,th,td,.ticket,.issue,.signatures{break-inside:avoid;page-break-inside:avoid}}</style></head><body><main class="sheet"><div class="header"><div class="republic">Republic of the Philippines</div><div class="agency">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY<br>TESDA-ALBAY PROVINCIAL OFFICE</div><h1>REPAIR REQUEST DETAILS</h1><p>IT Service Management System</p></div><div class="ticket"><div><div style="font-size:7px;text-transform:uppercase;color:#64748b">Ticket No.</div><div class="id">${esc(ticketId)}</div></div><div class="title">${esc(title)}</div></div><div class="section-title">Request and Property Details</div><table><tbody>${rowHtml}</tbody></table><div class="section-title">Reported Issue / Description</div><div class="issue">${esc(rawDescription)}</div><div class="signatures"><div><div class="sig-label">Prepared By:</div><div class="sig-name">${esc(preparedBy)}</div><div class="sig-caption">Name / Signature</div></div><div><div class="sig-label">Approved By:</div><div class="sig-name">${esc(approvedBy)}</div><div class="sig-caption">Name / Signature</div></div></div></main><script>window.addEventListener('load',function(){window.focus();setTimeout(function(){window.print();},180);});<\/script></body></html>`);
        printWindow.document.close();
    },
    openIncidentDetails(index) {
        const record = this._incidentRecords?.[Number(index)];
        if (!record) return;
        const escapeHtml = (value) => this._escapeHtml
            ? this._escapeHtml(value)
            : String(value ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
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
        const rawDescription = String(
            record.description ||
            record.desc ||
            record.nature ||
            ''
        ).trim();
        const isOtherAsset = Boolean(
            record.is_other_asset === true ||
            String(record.is_other_asset || '').toLowerCase() === 'true' ||
            String(record.unlisted_asset || '').toLowerCase() === 'true' ||
            /^OTH-/i.test(assetId) ||
            record.other_asset_id ||
            record.other_id
        );
        let problem = String(
            record.problem ||
            record.repair_problem ||
            ''
        ).trim();
        let problemContext = String(
            record.problem_context ||
            record.context_of_problem ||
            record.context ||
            ''
        ).trim();
        if (isOtherAsset && rawDescription && (!problem || !problemContext)) {
            const problemMatch = rawDescription.match(
                /(?:^|\n)\s*Problem:\s*([\s\S]*?)(?=\n\s*(?:Context of the Problem|Context of Problem|Repair Requested):|$)/i
            );
            const contextMatch = rawDescription.match(
                /(?:^|\n)\s*(?:Context of the Problem|Context of Problem):\s*([\s\S]*?)(?=\n\s*Repair Requested:|$)/i
            );
            if (!problem && problemMatch) {
                problem = String(problemMatch[1] || '').trim();
            }
            if (!problemContext && contextMatch) {
                problemContext = String(contextMatch[1] || '').trim();
            }
        }
        const preferredDateRaw =
            record.preferred_date ||
            record.preferredDate ||
            record.estimated_date ||
            record.estimatedDate ||
            '';
        const preferredTimeRaw =
            record.preferred_time ||
            record.preferredTime ||
            record.estimated_time ||
            record.estimatedTime ||
            '';
        const formatPreferredDate = (value) => {
            if (!value) return '—';
            const raw = String(value).trim();
            if (!raw) return '—';
            const simpleDate = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (simpleDate) {
                const localDate = new Date(
                    Number(simpleDate[1]),
                    Number(simpleDate[2]) - 1,
                    Number(simpleDate[3])
                );
                if (!Number.isNaN(localDate.getTime())) {
                    return localDate.toLocaleDateString('en-PH', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric'
                    });
                }
            }
            const parsed = new Date(raw);
            if (Number.isNaN(parsed.getTime())) return raw;
            return parsed.toLocaleDateString('en-PH', {
                month: 'long',
                day: 'numeric',
                year: 'numeric'
            });
        };
        const formatPreferredTime = (value) => {
            if (!value) return '—';
            const formatHoursMinutes = (hours, minutes) => {
                const h = Number(hours);
                const m = Number(minutes);
                if (
                    !Number.isFinite(h) ||
                    !Number.isFinite(m) ||
                    h < 0 ||
                    h > 23 ||
                    m < 0 ||
                    m > 59
                ) {
                    return '—';
                }
                const sample = new Date(2000, 0, 1, h, m, 0, 0);
                return sample.toLocaleTimeString('en-PH', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                });
            };
            if (value instanceof Date && !Number.isNaN(value.getTime())) {
                return formatHoursMinutes(value.getHours(), value.getMinutes());
            }
            const raw = String(value).trim();
            if (!raw) return '—';
            const timeMatch = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
            if (timeMatch) {
                return formatHoursMinutes(timeMatch[1], timeMatch[2]);
            }
            const parsed = new Date(raw);
            if (!Number.isNaN(parsed.getTime())) {
                return formatHoursMinutes(parsed.getHours(), parsed.getMinutes());
            }
            return raw;
        };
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
            ['Preferred Date', formatPreferredDate(preferredDateRaw)],
            ['Preferred Time', formatPreferredTime(preferredTimeRaw)]
        ];
        const otherIssueDetails = isOtherAsset
            ? `
                <div class="grid grid-cols-1 gap-4">
                    <div class="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-amber-700">Problem</p>
                        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">${escapeHtml(problem || '—')}</p>
                    </div>
                    <div class="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-blue-700">Context of Problem</p>
                        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">${escapeHtml(problemContext || '—')}</p>
                    </div>
                </div>
            `
            : '';
        const body = `
            <div class="space-y-4">
                <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div class="mb-2 flex flex-wrap items-center gap-2">
                        <span class="font-mono text-xs font-bold text-blue-600">${escapeHtml(ticketId)}</span>
                        ${typeof ui?.badge === 'function' ? ui.badge(status) : ''}
                        ${this._slaBadgeHtml(sla)}
                    </div>
                    <p class="break-words text-base font-bold leading-6 text-slate-900">${escapeHtml(title)}</p>
                    <div class="mt-4 flex justify-end">
                        <button type="button" onclick="views.printIncidentDetails(${Number(index)})" class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700">
                            <i class="fa-solid fa-print"></i> Print Request
                        </button>
                    </div>
                </div>
                <dl class="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
                    ${fields.map(([label, value]) => `
                        <div class="border-b border-slate-100 py-3">
                            <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${label}</dt>
                            <dd class="mt-1 break-words text-sm leading-5 text-slate-800">${escapeHtml(value)}</dd>
                        </div>
                    `).join('')}
                </dl>
                ${otherIssueDetails}
                ${!isOtherAsset && rawDescription ? `
                    <div class="rounded-xl border border-slate-200 p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Reported Issue / Description</p>
                        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">${escapeHtml(rawDescription)}</p>
                    </div>
                ` : ''}
                ${isOtherAsset && rawDescription && !problem && !problemContext ? `
                    <div class="rounded-xl border border-slate-200 p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Reported Issue / Description</p>
                        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">${escapeHtml(rawDescription)}</p>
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
    _findAdminFollowupTicket(ticketId) {
        const id = String(ticketId || '').trim();
        const sources = [
            this._incidentRecords,
            this._repairHistoryRecords,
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
    _renderAdminFollowupMessage(message) {
        const escapeHtml = (value) => String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const senderSide = String(message?.sender_side || '').trim().toLowerCase();
        const isAdmin = senderSide === 'admin';
        const alignment = isAdmin ? 'justify-end' : 'justify-start';
        const bubbleClass = isAdmin ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white';
        const sender = escapeHtml(ui.followupSenderName(message));
        const body = escapeHtml(message?.message || '');
        const timestamp = message?.timestamp ? this._formatSlaDue(message.timestamp) : '';
        return `
            <div class="flex ${alignment}" data-followup-id="${escapeHtml(message?.followup_id || '')}">
                <div class="max-w-[88%] rounded-xl border ${bubbleClass} px-3 py-2.5">
                    <div class="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        <span>${sender}</span>
                        ${timestamp ? `<span class="font-normal normal-case text-slate-400">${escapeHtml(timestamp)}</span>` : ''}
                    </div>
                    <p class="whitespace-pre-wrap break-words text-sm leading-5 text-slate-700">${body}</p>
                </div>
            </div>
        `;
    },
    async openRepairFollowup(ticketId) {
        const id = String(ticketId || '').trim();
        if (!id) return;
        const escapeHtml = (value) => String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const localTicket = this._findAdminFollowupTicket(id);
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
            localTicket?.user ||
            localTicket?.name ||
            result?.requested_by ||
            result?.requester ||
            ''
        ).trim();
        const originalTitle = String(
            localTicket?.title ||
            localTicket?.nature ||
            localTicket?.description ||
            localTicket?.desc ||
            'Repair Request'
        );
        const currentTicketStatus = String(result.status || localTicket?.status || 'Open').trim() || 'Open';
        const cancellationNote = String(
            result.cancellation_note ||
            localTicket?.cancellation_note ||
            ''
        ).trim() || 'No cancellation notice was recorded.';
        const cancellationAt = result.cancellation_at || localTicket?.cancellation_at || '';
        const cancelledBy = result.cancelled_by || localTicket?.cancelled_by || '';
        const body = `
            <div class="space-y-4">
                <section class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-xs font-bold text-blue-600">${escapeHtml(id)}</span>
                        <span class="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">Repair Request · ${escapeHtml(currentTicketStatus)}</span>
                    </div>
                    <p class="mt-2 text-sm font-semibold leading-6 text-slate-900">${escapeHtml(originalTitle)}</p>
                    ${requesterName ? `<p class="mt-1 text-xs text-slate-500"><i class="fa-regular fa-user mr-1 text-slate-400"></i>Requested by ${escapeHtml(requesterName)}</p>` : ''}
                </section>
                ${currentTicketStatus === 'Cancelled' ? `
                <section class="rounded-xl border border-red-200 bg-red-50/60 p-4">
                    <p class="text-[10px] font-bold uppercase tracking-wide text-red-700">Admin Cancellation Notice</p>
                    <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">${escapeHtml(cancellationNote)}</p>
                    <p class="mt-2 text-[11px] text-slate-500">${cancellationAt ? escapeHtml(this._formatSlaDue(cancellationAt)) : 'Date not recorded'}${cancelledBy ? ` · Cancelled by ${escapeHtml(cancelledBy)}` : ''}</p>
                </section>` : ''}
                <section>
                    <div class="mb-2 flex items-center justify-between gap-3">
                        <h4 class="text-sm font-bold text-slate-800">Follow-Up Conversation</h4>
                        <span class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${messages.length} message${messages.length === 1 ? '' : 's'}</span>
                    </div>
                    <div class="max-h-72 space-y-2 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                        ${messages.length ? messages.map((message) => this._renderAdminFollowupMessage(message)).join('') : '<p class="py-6 text-center text-xs text-slate-400">No follow-up messages yet.</p>'}
                    </div>
                </section>
                <section>
                    <label for="admin-repair-followup-message" class="mb-2 block text-xs font-bold text-slate-700">Respond to User</label>
                    <textarea id="admin-repair-followup-message" rows="4" maxlength="2000" class="w-full resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Write a response or update for this repair request..."></textarea>
                    <p id="admin-repair-followup-error" class="mt-1 hidden text-xs font-semibold text-red-600">Enter a response before sending.</p>
                </section>
            </div>
        `;
        const footer = `
            <button type="button" onclick="ui.hideModal('repair-followup-modal')" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50">Close</button>
            <button type="button" id="admin-repair-followup-send" onclick="views.sendRepairFollowup('${escapeHtml(id)}', this)" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700"><i class="fa-solid fa-paper-plane mr-2"></i>Send Response</button>
        `;
        if (typeof ui !== 'undefined' && typeof ui.showModal === 'function') {
            const modal = ui.showModal({id:'repair-followup-modal',title:'Repair Request Follow-Up',icon:'fa-comments',body,footer,size:'lg'});
            if (modal) modal.dataset.followupTicketId = id;
        }
    },
    async _syncOpenRepairFollowup(force = false) {
        const modal = document.getElementById('repair-followup-modal');
        const ticketId = String(modal?.dataset?.followupTicketId || '').trim();
        if (!modal || !ticketId || this._followupLiveSyncBusy) return false;
        const version = modal.followupVersion;
        const now = Date.now();
        if (!force && now - Number(this._followupLiveSyncLastAt || 0) < 900) return false;
        this._followupLiveSyncBusy = true;
        this._followupLiveSyncLastAt = now;
        try {
            const result = await api.postSilent('getTicketFollowups', {ticket_id: ticketId});
            if (!result?.success || !modal.isConnected || version !== modal.followupVersion) return false;
            const messages = Array.isArray(result.messages) ? result.messages : [];
            const conversation = modal.querySelector('.max-h-72.space-y-2');
            if (conversation) {
                const currentScrollTop = conversation.scrollTop;
                const wasNearBottom = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 80;
                conversation.innerHTML = messages.length
                    ? messages.map((message) => this._renderAdminFollowupMessage(message)).join('')
                    : '<p class="py-6 text-center text-xs text-slate-400">No follow-up messages yet.</p>';
                conversation.scrollTop = wasNearBottom ? conversation.scrollHeight : currentScrollTop;
            }
            const counter = modal.querySelector('h4 + span');
            if (counter) counter.textContent = `${messages.length} message${messages.length === 1 ? '' : 's'}`;
            return true;
        } catch (error) {
            console.warn('Live follow-up thread refresh failed:',error);
            return false;
        } finally {
            this._followupLiveSyncBusy = false;
        }
    },
    async sendRepairFollowup(ticketId, button) {
        const modal = document.getElementById('repair-followup-modal');
        if (!modal || modal.dataset.followupTicketId !== ticketId || button?.disabled) return;
        const field = modal.querySelector('#admin-repair-followup-message');
        const message = String(field?.value || '').trim();
        if (!message) {
            document.getElementById('admin-repair-followup-error')?.classList.remove('hidden');
            field?.focus();
            return;
        }
        const originalButtonHtml = button?.innerHTML || '';
        if (button) {
            button.disabled = true;
            button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-2"></i>Sending...';
        }
        try {
            const result = await api.post('submitTicketFollowup', { ticket_id: ticketId, message });
            if (!result?.success) throw new Error(result?.message || result?.error || 'Follow-up response could not be sent.');
            modal.followupVersion = (modal.followupVersion || 0) + 1;
            const followup = result.followup || {
                followup_id: result.followup_id || '',
                ticket_id: ticketId,
                timestamp: result.timestamp || new Date().toISOString(),
                sender_name: window.currentUser?.name || 'Admin',
                sender_role: window.currentUser?.role || 'Admin',
                sender_side: 'admin',
                message
            };
            const conversation = modal.isConnected ? modal.querySelector('.max-h-72') : null;
            if (conversation) {
                const rows = [...conversation.querySelectorAll('[data-followup-id]')];
                const alreadyShown = followup.followup_id && rows.some(row => row.dataset.followupId === followup.followup_id);
                if (!alreadyShown) {
                    conversation.querySelector('p.py-6')?.remove();
                    conversation.insertAdjacentHTML('beforeend', this._renderAdminFollowupMessage(followup));
                }
                conversation.scrollTop = conversation.scrollHeight;
                const counter = modal.querySelector('h4 + span');
                const count = rows.length + (alreadyShown ? 0 : 1);
                if (counter) counter.textContent = `${count} message${count === 1 ? '' : 's'}`;
            }
            if (field?.value.trim() === message) field.value = '';
            this._publishRealtimeFallback(result,['tickets','repair_history','dashboard'],{action:'ticket.followup.admin_response',reason:'admin-followup-response'});
            if (button) {
                button.disabled = false;
                button.innerHTML = '<i class="fa-solid fa-check mr-2"></i>Sent';
                setTimeout(() => {
                    if (!button.isConnected) return;
                    button.innerHTML = originalButtonHtml || '<i class="fa-solid fa-paper-plane mr-2"></i>Send Response';
                }, 1200);
            }
        } catch (error) {
            console.error('Repair request response failed:', error);
            alert(`Unable to send response.\n${error.message || error}`);
            if (button) {
                button.disabled = false;
                button.innerHTML = originalButtonHtml || '<i class="fa-solid fa-paper-plane mr-2"></i>Send Response';
            }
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
    promptIncidentCancellationNote(ticketId) {
        return new Promise((resolve) => {
            const existing = document.getElementById('incident-cancellation-popup');
            if (existing) existing.remove();
            const escapeHtml = (value) => String(value ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
            const overlay = document.createElement('div');
            overlay.id = 'incident-cancellation-popup';
            overlay.className = 'fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4';
            overlay.innerHTML = `
                <div class="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
                    <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
                        <div class="flex items-center gap-3">
                            <div class="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
                                <i class="fa-solid fa-ban text-lg"></i>
                            </div>
                            <div>
                                <h3 class="text-lg font-bold text-slate-800">Cancel Repair Request</h3>
                                <p class="text-sm text-slate-500">
                                    You may add a cancellation note for
                                    <span class="font-semibold text-slate-700">${escapeHtml(ticketId)}</span>.
                                </p>
                            </div>
                        </div>
                        <button type="button"
                                id="incident-cancellation-close"
                                class="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                aria-label="Close">
                            <i class="fa-solid fa-xmark text-xl"></i>
                        </button>
                    </div>
                    <div class="px-6 py-5">
                        <label for="incident-cancellation-note"
                               class="mb-2 block text-sm font-semibold text-slate-700">
                            Cancellation Note
                            <span class="font-normal text-slate-400">(optional)</span>
                        </label>
                        <textarea id="incident-cancellation-note"
                                  rows="5"
                                  maxlength="1000"
                                  class="w-full resize-none rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-700 shadow-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-200"
                                  placeholder="Enter the reason for cancellation (optional)..."></textarea>
                        <div class="mt-2 flex items-center justify-between gap-3 text-xs text-slate-500">
                            <span>This note will be saved in Tickets and Repair History.</span>
                            <span id="incident-cancellation-counter">0 / 1000</span>
                        </div>
                    </div>
                    <div class="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                        <button type="button"
                                id="incident-cancellation-keep"
                                class="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">
                            Keep Ticket
                        </button>
                        <button type="button"
                                id="incident-cancellation-confirm"
                                class="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2">
                            <i class="fa-solid fa-ban mr-2"></i> Confirm Cancellation
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            const noteField = overlay.querySelector('#incident-cancellation-note');
            const counter = overlay.querySelector('#incident-cancellation-counter');
            const confirmButton = overlay.querySelector('#incident-cancellation-confirm');
            const keepButton = overlay.querySelector('#incident-cancellation-keep');
            const closeButton = overlay.querySelector('#incident-cancellation-close');
            let finished = false;
            const finish = (value) => {
                if (finished) return;
                finished = true;
                document.removeEventListener('keydown', onKeydown);
                overlay.remove();
                resolve(value);
            };
            const cancelAction = () => finish(null);
            const confirmAction = () => {
                const value = String(noteField?.value || '').trim();
                finish(value);
            };
            const onKeydown = (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelAction();
                } else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    confirmAction();
                }
            };
            noteField?.addEventListener('input', () => {
                if (counter) {
                    counter.textContent = `${noteField.value.length} / 1000`;
                }
            });
            confirmButton?.addEventListener('click', confirmAction);
            keepButton?.addEventListener('click', cancelAction);
            closeButton?.addEventListener('click', cancelAction);
            overlay.addEventListener('click', (event) => {
                if (event.target === overlay) cancelAction();
            });
            document.addEventListener('keydown', onKeydown);
            requestAnimationFrame(() => {
                noteField?.focus();
            });
        });
    },
    async updateIncidentAmount(inputElement, ticketId, previousAmount) {
        if (!inputElement || !ticketId) return;
        const raw = String(inputElement.value || '').replace(/,/g, '').trim();
        const amount = Number(raw);
        const oldAmount = Number(previousAmount) || 0;

        if (!Number.isFinite(amount) || amount < 0 || amount >= 100000000000) {
            alert('Enter a valid repair amount.');
            inputElement.value = oldAmount ? oldAmount.toFixed(2) : '0.00';
            inputElement.focus();
            return;
        }

        inputElement.disabled = true;
        const row = inputElement.closest('[data-incident-row="true"]');
        const statusNode = row?.querySelector('[data-amount-save-status]');
        if (statusNode) {
            statusNode.textContent = 'Saving...';
            statusNode.className = 'mt-1 text-[10px] font-semibold text-blue-600';
        }

        try {
            const result = await api.post('updateTicketAmount', {
                id: ticketId,
                amount,
                updated_by: window.currentUser?.name || '',
                role: window.currentUser?.role || ''
            });

            if (!result?.success) {
                throw new Error(result?.message || result?.error || 'The amount update was rejected.');
            }

            const authoritativeAmount = Number(result.amount);
            const savedAmount = Number.isFinite(authoritativeAmount) ? authoritativeAmount : amount;
            inputElement.value = savedAmount.toFixed(2);
            inputElement.dataset.previousAmount = String(savedAmount);

            const record = this._incidentRecords?.find((ticket) =>
                String(ticket?.id || ticket?.ticket_id || ticket?.ticketId || '') === String(ticketId)
            );
            if (record) {
                record.amount = savedAmount;
                record.estimated_amount = savedAmount;
                record.estimatedAmount = savedAmount;
            }

            if (statusNode) {
                statusNode.textContent = 'Saved';
                statusNode.className = 'mt-1 text-[10px] font-semibold text-emerald-600';
            }

            this._publishRealtimeFallback(
                result,
                ['tickets', 'repair_history', 'dashboard'],
                {
                    action: 'ticket.amount.updated',
                    reason: 'admin-ticket-amount-updated'
                }
            );

            if (!result?.realtime) {
                await this._refreshRealtimeDomains(
                    ['tickets', 'repair_history', 'dashboard'],
                    'tickets'
                );
            }
        } catch (error) {
            console.error('Incident amount update failed:', error);
            inputElement.value = oldAmount ? oldAmount.toFixed(2) : '0.00';
            if (statusNode) {
                statusNode.textContent = 'Save failed';
                statusNode.className = 'mt-1 text-[10px] font-semibold text-red-600';
            }
            alert(`Amount update failed.\n${error.message}`);
        } finally {
            if (inputElement.isConnected) inputElement.disabled = false;
        }
    },
    async updateIncidentPriority(selectElement, ticketId, previousPriority) {
        if (!selectElement || !ticketId) return;
        const newPriority = String(selectElement.value || '').trim();
        const allowed = ['Critical', 'High', 'Medium', 'Low'];
        if (!allowed.includes(newPriority)) {
            selectElement.value = previousPriority || 'Medium';
            return;
        }
        selectElement.disabled = true;
        const row = selectElement.closest('[data-incident-row="true"]');
        const statusNode = row?.querySelector('[data-priority-save-status]');
        if (statusNode) {
            statusNode.textContent = 'Saving...';
            statusNode.className = 'mt-1 text-[10px] font-semibold text-blue-600';
        }
        try {
            const result = await api.post('updateTicketPriority', {
                id: ticketId,
                priority: newPriority,
                updated_by: window.currentUser?.name || '',
                role: window.currentUser?.role || ''
            });
            if (!result?.success) {
                throw new Error(result?.message || result?.error || 'The priority update was rejected.');
            }
            const savedPriority = String(result.priority || newPriority);
            selectElement.value = savedPriority;
            selectElement.dataset.previousPriority = savedPriority;
            if (row) {
                row.dataset.priority = savedPriority;
                const search = String(row.dataset.search || '');
                row.dataset.search = search.replace(
                    new RegExp(`\\b${String(previousPriority || '').replace(/[.*+?^${}()|[\\]\\]/g,'\\$&')}\\b`, 'i'),
                    savedPriority
                );
            }
            const record = this._incidentRecords?.find((ticket) =>
                String(ticket?.id || ticket?.ticket_id || ticket?.ticketId || '') === String(ticketId)
            );
            if (record) record.priority = savedPriority;
            if (statusNode) {
                statusNode.textContent = 'Saved';
                statusNode.className = 'mt-1 text-[10px] font-semibold text-emerald-600';
            }
            this._publishRealtimeFallback(
                result,
                ['tickets', 'repair_history', 'dashboard'],
                {
                    action: 'ticket.priority.updated',
                    reason: 'admin-ticket-priority-updated'
                }
            );
            this.filterIncidentConsoleRows();
            if (!result?.realtime) {
                await this._refreshRealtimeDomains(
                    ['tickets', 'repair_history', 'dashboard'],
                    'tickets'
                );
            }
        } catch (error) {
            console.error('Incident priority update failed:', error);
            selectElement.value = previousPriority || 'Medium';
            if (statusNode) {
                statusNode.textContent = 'Save failed';
                statusNode.className = 'mt-1 text-[10px] font-semibold text-red-600';
            }
            alert(`Priority update failed.\n${error.message}`);
        } finally {
            if (selectElement.isConnected) selectElement.disabled = false;
        }
    },
    async updateIncidentStatus(selectElement, ticketId, previousStatus) {
        if (!selectElement || !ticketId) return;
        const navigation = router.navigation;
        const newStatus = String(selectElement.value || '').trim();
        let cancellationNote = '';
        if (newStatus === 'Cancelled') {
            const enteredNote = await this.promptIncidentCancellationNote(ticketId);
            if (enteredNote === null) {
                selectElement.value = previousStatus;
                return;
            }
            cancellationNote = enteredNote;
        }
        selectElement.disabled = true;
        try {
            const result = await api.post('updateTicketStatus', {
                id: ticketId,
                status: newStatus,
                cancellation_note: cancellationNote,
                updated_by: window.currentUser?.name || '',
                role: window.currentUser?.role || ''
            });
            if (!result?.success) {
                throw new Error(result?.message || result?.error || 'The status update was rejected.');
            }
            selectElement.dataset.previousStatus = newStatus;
            this._publishRealtimeFallback(
                result,
                ['tickets', 'repair_history', 'dashboard'],
                {
                    action: newStatus === 'Cancelled' ? 'ticket.cancelled' : 'ticket.status.updated',
                    reason: 'admin-ticket-status-updated'
                }
            );
            if (!result?.realtime) {
                await this._refreshRealtimeDomains(
                    ['tickets', 'repair_history', 'dashboard'],
                    'tickets'
                );
            }
            if (newStatus === 'Cancelled' && router.isCurrentNavigation(navigation)) {
                await router.load('repair_history', null, { force: true });
            }
        } catch (error) {
            console.error('Incident status update failed:', error);
            selectElement.value = previousStatus;
            selectElement.disabled = false;
            alert(`Status update failed.\n${error.message}`);
        }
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
    _renderMaintenanceUpdateHistoryRows(records,limit=8){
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
    async _loadMaintenanceUpdateHistory(containerId='maintenance-update-history-list',limit=8){
        const container=document.getElementById(containerId);
        if(!container)return false;
        let result=null;
        let getError=null;
        try{
            const params=`&limit=${encodeURIComponent(limit)}&_=${Date.now()}`;
            if(typeof api!=='undefined'&&typeof api.get==='function'){
                try{
                    result=await api.get('getMaintenanceFormHistory',params);
                }catch(error){
                    getError=error;
                    console.warn('Maintenance history GET failed; trying POST fallback.',error);
                }
            }
            if((!result||!result.success)&&typeof api!=='undefined'&&typeof api.post==='function'){
                try{
                    result=await api.post('getMaintenanceFormHistory',{limit});
                }catch(error){
                    if(!getError)getError=error;
                    console.warn('Maintenance history POST fallback failed.',error);
                }
            }
            if(!result?.success){
                const detail=String(
                    result?.message||
                    result?.error||
                    getError?.message||
                    'Maintenance history endpoint did not return a successful response.'
                ).trim();
                throw new Error(detail);
            }
            if(!document.getElementById(containerId))return false;
            container.innerHTML=this._renderMaintenanceUpdateHistoryRows(
                Array.isArray(result.records)?result.records:[],
                limit
            );
            return true;
        }catch(error){
            console.error('Maintenance update history load failed:',error);
            const detail=this._escapeHtml?.(error?.message||'Unknown request error')||
                String(error?.message||'Unknown request error');
            if(document.getElementById(containerId)){
                container.innerHTML=`<div class="p-6 text-center text-red-500">
                    <i class="fa-solid fa-triangle-exclamation mb-2"></i>
                    <p class="text-xs font-bold">Unable to load maintenance update history.</p>
                    <p class="mt-2 text-[10px] leading-4 text-slate-500 [overflow-wrap:anywhere]">${detail}</p>
                    <button type="button"
                            class="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                            onclick="views._loadMaintenanceUpdateHistory('${containerId}',${Number(limit)||8})">
                        <i class="fa-solid fa-rotate-right mr-1"></i>Retry
                    </button>
                </div>`;
            }
            return false;
        }
    },
    /* Property Repair Report */
    _propertyRepairReportEscape(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    _propertyRepairReportMoney(value) {
        const amount = Number(value || 0);
        return Number.isFinite(amount)
            ? amount.toLocaleString('en-PH', {minimumFractionDigits:2, maximumFractionDigits:2})
            : '0.00';
    },

    _propertyRepairReportDateValue(value) {
        if (!value) return 0;
        const parsed = value instanceof Date ? value : new Date(value);
        return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
    },

    _propertyRepairReportScopeLabel(scope) {
        const labels = {
            all: 'All Repaired Properties',
            repeat: 'Repeat Repairs Only',
            active: 'Properties with Active Repairs',
            resolved: 'Resolved / Closed Properties'
        };
        return labels[String(scope || '')] || 'All Repaired Properties';
    },

    _buildPropertyRepairReportModel(records = null, options = {}) {
        const source = Array.isArray(records)
            ? records
            : (Array.isArray(this._propertyRepairReportRecords) ? this._propertyRepairReportRecords : []);
        const year = String(options.year ?? this._propertyRepairReportYear ?? 'All');
        const month = String(options.month ?? this._propertyRepairReportMonth ?? 'All');
        const category = String(options.category ?? this._propertyRepairReportCategory ?? 'All');
        const scope = String(options.scope ?? this._propertyRepairReportScope ?? 'all');
        const includeDetails = options.includeDetails !== undefined
            ? Boolean(options.includeDetails)
            : Boolean(this._propertyRepairReportIncludeDetails);

        const dateMatches = (formatted, raw) => {
            if (year !== 'All' && this._repairHistoryYear(formatted || raw) !== year) return false;
            if (month === 'All') return true;
            const date = new Date(raw || formatted || '');
            return String(date.getMonth() + 1) === month;
        };
        const periodMatches = (row) => (year === 'All' && month === 'All') ||
            dateMatches(row?.dateCompleted, row?.dateCompletedRaw) ||
            dateMatches(row?.dateRequested, row?.dateRequestedRaw);
        const categoryMatches = (row) =>
            category === 'All' || String(row?.assetCategory || 'Unclassified') === category;

        const filteredRecords = source.filter((row) => periodMatches(row) && categoryMatches(row));
        const grouped = new Map();

        filteredRecords.forEach((row, index) => {
            const propertyNoRaw = String(row?.propertyNo || '').trim();
            const ticketNo = String(row?.ticketNo || '').trim();
            const propertyNo = propertyNoRaw || `Unlisted / Other Asset${ticketNo ? ` (${ticketNo})` : ''}`;
            const key = propertyNo.toLowerCase();
            if (!grouped.has(key)) {
                grouped.set(key, {
                    propertyNo,
                    description: String(row?.propertyEquipment || '—').trim() || '—',
                    accountable: String(row?.accountablePerson || '—').trim() || '—',
                    category: String(row?.assetCategory || 'Unclassified').trim() || 'Unclassified',
                    records: [],
                    repairCount: 0,
                    totalRepairCost: 0,
                    activeCount: 0,
                    resolvedCount: 0,
                    cancelledCount: 0,
                    latestSort: 0
                });
            }
            const group = grouped.get(key);
            group.records.push({...row, _sourceIndex:index});
            group.repairCount += 1;
            group.totalRepairCost += Number(row?.amount || 0) || 0;
            const status = String(row?.status || '').trim();
            if (['Pending Inspection', 'In Progress'].includes(status)) group.activeCount += 1;
            if (['Resolved', 'Closed'].includes(status)) group.resolvedCount += 1;
            if (status === 'Cancelled') group.cancelledCount += 1;
            const latestSort = Math.max(
                this._propertyRepairReportDateValue(row?.dateCompleted),
                this._propertyRepairReportDateValue(row?.dateRequested)
            );
            if (latestSort >= group.latestSort) {
                group.latestSort = latestSort;

            }
        });

        let properties = Array.from(grouped.values());
        if (scope === 'repeat') properties = properties.filter((item) => item.repairCount > 1);
        else if (scope === 'active') properties = properties.filter((item) => item.activeCount > 0);
        else if (scope === 'resolved') properties = properties.filter((item) => item.resolvedCount > 0 && item.activeCount === 0);

        properties.sort((a, b) =>
            b.activeCount - a.activeCount ||
            b.repairCount - a.repairCount ||
            b.latestSort - a.latestSort ||
            a.propertyNo.localeCompare(b.propertyNo)
        );

        const propertyKeys = new Set(properties.map((item) => item.propertyNo.toLowerCase()));
        const detailRows = includeDetails
            ? filteredRecords
                .filter((row) => {
                    const raw = String(row?.propertyNo || '').trim();
                    const propertyNo = raw || `Unlisted / Other Asset${row?.ticketNo ? ` (${row.ticketNo})` : ''}`;
                    return propertyKeys.has(propertyNo.toLowerCase());
                })
                .sort((a, b) => {
                    const aDate = Math.max(this._propertyRepairReportDateValue(a?.dateCompleted), this._propertyRepairReportDateValue(a?.dateRequested));
                    const bDate = Math.max(this._propertyRepairReportDateValue(b?.dateCompleted), this._propertyRepairReportDateValue(b?.dateRequested));
                    return bDate - aDate;
                })
            : [];

        const allGroups = Array.from(grouped.values());
        const summary = {
            totalRepairRecords: filteredRecords.length,
            propertiesWithRepairs: allGroups.length,
            repeatRepairProperties: allGroups.filter((item) => item.repairCount > 1).length,
            activeRepairProperties: allGroups.filter((item) => item.activeCount > 0).length,
            resolvedRecords: filteredRecords.filter((row) => ['Resolved', 'Closed'].includes(String(row?.status || ''))).length,
            totalRepairCost: filteredRecords.reduce((sum, row) => sum + (Number(row?.amount || 0) || 0), 0)
        };

        return {
            generatedAt: new Date(),
            year,
            category,
            scope,
            includeDetails,
            summary,
            properties: properties.map((item, index) => ({...item, no:index + 1})),
            detailRows: detailRows.map((item, index) => ({...item, no:index + 1})),
            displayedProperties: properties.length
        };
    },

    _propertyRepairReportContent(model, options = {}) {
        const esc = (value) => this._propertyRepairReportEscape(value);
        const money = (value) => this._propertyRepairReportMoney(value);
        const forPrint = Boolean(options?.forPrint);
        const preparedBy = String(this._propertyRepairReportPreparedBy || 'LAURENCE R. ARIMADO').trim();
        const preparedTitle = String(this._propertyRepairReportPreparedTitle || 'IT Focal').trim();
        const approvedBy = String(this._propertyRepairReportApprovedBy || 'MARIA BELLBA B. ATIENZA').trim();
        const approvedTitle = String(this._propertyRepairReportApprovedTitle || 'Supervising TESDS').trim();
        const generated = model?.generatedAt instanceof Date
            ? model.generatedAt.toLocaleString('en-PH', {
                month:'long', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit', hour12:true
            })
            : '—';
        const scopeLabel = this._propertyRepairReportScopeLabel(model?.scope);
        const logoUrl = (() => {
            try { return new URL('assets/Logo.png', window.location.href).href; }
            catch (_) { return 'assets/Logo.png'; }
        })();
        const propertyRows = (model?.properties || []).map((row) => `
            <tr>
                <td>${row.no}</td>
                <td class="left property-no">${esc(row.propertyNo)}</td>
                <td class="left">${esc(row.description)}</td>
                <td class="left">${esc(row.accountable)}</td>
                <td>${esc(row.category)}</td>
                <td>${row.repairCount}</td>
                <td>${row.activeCount}</td>
                <td>${row.resolvedCount}</td>
                <td class="money">${money(row.totalRepairCost)}</td>
            </tr>
        `).join('');
        const detailRows = (model?.detailRows || []).map((row) => `
            <tr>
                <td>${row.no}</td>
                <td class="left property-no">${esc(row.ticketNo || '—')}</td>
                <td class="left">${esc(row.propertyNo || '—')}</td>
                <td>${esc(row.dateRequested || '—')}</td>
                <td>${esc(row.dateCompleted || '—')}</td>
                <td class="left">${esc(row.natureProblem || '—')}</td>
                <td>${esc(row.status || '—')}</td>
                <td class="money">${money(row.amount)}</td>
                <td class="left">${esc(row.actionTaken || row.cancellationNote || '—')}</td>
            </tr>
        `).join('');
        return `
            <div class="property-repair-report-sheet">
                <header class="property-repair-report-header">
                    <img src="${esc(logoUrl)}" alt="TESDA Logo" class="property-repair-report-logo" onerror="this.style.display='none'">
                    <div class="property-repair-report-heading">
                        <div class="agency">Technical Education and Skills Development Authority</div>
                        <div class="office">Albay Provincial Office</div>
                        <h1>PROPERTY REPAIR REPORT</h1>
                    </div>
                </header>

                <section class="property-repair-section property-repair-section-first">
                    <table class="property-repair-summary-table">
                        <thead>
                            <tr><th>No.</th><th>Property No.</th><th>Description</th><th>Accountable Person</th><th>Category</th><th>Repairs</th><th>Active</th><th>Resolved</th><th>Repair Cost (₱)</th></tr>
                        </thead>
                        <tbody>
                            ${propertyRows || '<tr><td colspan="9">No property repair records match the selected report filters.</td></tr>'}
                            ${propertyRows ? `<tr class="property-repair-overall-total"><td colspan="8" class="overall-total-label">OVERALL TOTAL</td><td class="money overall-total-value">₱ ${money(model?.summary?.totalRepairCost || 0)}</td></tr>` : ''}
                        </tbody>
                    </table>
                </section>

                ${model?.includeDetails ? `
                <section class="property-repair-section detail-section">
                    <div class="section-heading"><strong>Detailed Repair Records</strong><span>${model?.detailRows?.length || 0} record${Number(model?.detailRows?.length || 0) === 1 ? '' : 's'}</span></div>
                    <table class="property-repair-detail-table">
                        <thead><tr><th>No.</th><th>Ticket</th><th>Property No.</th><th>Requested</th><th>Completed</th><th>Problem / Nature of Repair</th><th>Status</th><th>Cost (₱)</th><th>Action Taken / Remarks</th></tr></thead>
                        <tbody>${detailRows || '<tr><td colspan="9">No detailed repair records are available for the selected properties.</td></tr>'}</tbody>
                    </table>
                </section>` : ''}

                <section class="property-repair-signatures">
                    <div class="property-repair-signatory">
                        <span>Prepared by:</span>
                        ${forPrint ? `
                            <div class="property-repair-signatory-name">${esc(preparedBy)}</div>
                            <div class="property-repair-signatory-title">${esc(preparedTitle)}</div>
                        ` : `
                            <input type="text"
                                   class="property-repair-signatory-input property-repair-signatory-name-input"
                                   value="${esc(preparedBy)}"
                                   aria-label="Prepared by name"
                                   oninput="views.setPropertyRepairReportSignatoryField('preparedBy', this.value)">
                            <input type="text"
                                   class="property-repair-signatory-input property-repair-signatory-title-input"
                                   value="${esc(preparedTitle)}"
                                   aria-label="Prepared by title or designation"
                                   oninput="views.setPropertyRepairReportSignatoryField('preparedTitle', this.value)">
                        `}
                    </div>
                    <div class="property-repair-signatory">
                        <span>Approved by:</span>
                        ${forPrint ? `
                            <div class="property-repair-signatory-name">${esc(approvedBy)}</div>
                            <div class="property-repair-signatory-title">${esc(approvedTitle)}</div>
                        ` : `
                            <input type="text"
                                   class="property-repair-signatory-input property-repair-signatory-name-input"
                                   value="${esc(approvedBy)}"
                                   aria-label="Approved by name"
                                   oninput="views.setPropertyRepairReportSignatoryField('approvedBy', this.value)">
                            <input type="text"
                                   class="property-repair-signatory-input property-repair-signatory-title-input"
                                   value="${esc(approvedTitle)}"
                                   aria-label="Approved by title or designation"
                                   oninput="views.setPropertyRepairReportSignatoryField('approvedTitle', this.value)">
                        `}
                    </div>
                </section>
            </div>
        `;
    },

    _propertyRepairReportStyles(forPrint = false) {
        return `
            .property-repair-report-sheet{background:#fff;color:#111827;font-family:Arial,sans-serif;width:100%;max-width:1380px;margin:0 auto;padding:${forPrint?'0':'24px'};font-size:12px}
            .property-repair-report-header{position:relative;display:flex;align-items:center;justify-content:center;min-height:78px;border-bottom:2px solid #111827;padding:0 96px 12px;margin-bottom:14px;text-align:center}
            .property-repair-report-logo{position:absolute;left:12px;top:50%;width:72px;height:72px;object-fit:contain;transform:translateY(-58%)}
            .property-repair-report-heading{width:100%;text-align:center;margin:0 auto}.property-repair-report-heading .agency{font-size:15px;font-weight:700}.property-repair-report-heading .office{font-size:14px;font-weight:700;margin-top:2px}.property-repair-report-heading h1{font-size:21px;margin:8px 0 4px;letter-spacing:.02em}.property-repair-report-heading .report-meta{font-size:9px;color:#475569}
            .property-repair-section{margin-top:10px}.property-repair-section-first{margin-top:0}.section-heading{display:flex;justify-content:space-between;gap:12px;align-items:end;margin:0 0 5px;font-size:10px;text-transform:uppercase}.section-heading span{font-weight:400;text-transform:none;color:#4b5563}
            .property-repair-report-sheet table{width:100%;border-collapse:collapse;table-layout:fixed}.property-repair-report-sheet th,.property-repair-report-sheet td{border:1px solid #9ca3af;padding:4px 5px;text-align:center;vertical-align:top;word-break:break-word;font-size:7.5px;color:#111827;background:#fff}.property-repair-report-sheet th{background:#f3f4f6;font-size:7px;text-transform:uppercase}.property-repair-report-sheet td.left{text-align:left}.property-repair-report-sheet td.money{text-align:right;font-variant-numeric:tabular-nums}.property-repair-report-sheet td.property-no{font-family:monospace;font-weight:700}
            .property-repair-summary-table th:nth-child(1){width:4%}.property-repair-summary-table th:nth-child(2){width:13%}.property-repair-summary-table th:nth-child(3){width:23%}.property-repair-summary-table th:nth-child(4){width:15%}.property-repair-summary-table th:nth-child(5){width:10%}.property-repair-summary-table th:nth-child(6){width:6%}.property-repair-summary-table th:nth-child(7){width:6%}.property-repair-summary-table th:nth-child(8){width:7%}.property-repair-summary-table th:nth-child(9){width:16%}.property-repair-overall-total td{font-weight:700;background:#f8fafc;border-top:1.5px solid #111827}.property-repair-overall-total .overall-total-label{text-align:right;padding-right:10px;font-size:8px;letter-spacing:.04em}.property-repair-overall-total .overall-total-value{font-size:8.5px;font-weight:800}
            .property-repair-detail-table th:nth-child(1){width:3.5%}.property-repair-detail-table th:nth-child(2){width:9%}.property-repair-detail-table th:nth-child(3){width:12%}.property-repair-detail-table th:nth-child(4){width:9%}.property-repair-detail-table th:nth-child(5){width:9%}.property-repair-detail-table th:nth-child(6){width:20%}.property-repair-detail-table th:nth-child(7){width:9%}.property-repair-detail-table th:nth-child(8){width:9%}.property-repair-detail-table th:nth-child(9){width:19.5%}
            .property-repair-signatures{display:grid;grid-template-columns:1fr 1fr;gap:80px;margin:30px 40px 12px}.property-repair-signatures span{display:block;font-size:10px;margin-bottom:8px}.property-repair-signatory{text-align:left}.property-repair-signatory-input{display:block;width:100%;border:0;background:transparent;outline:none;text-align:center;color:#111827;font-family:Arial,sans-serif}.property-repair-signatory-input:focus{background:#f8fafc}.property-repair-signatory-name-input{border-bottom:1px solid #111827;padding:4px 6px 3px;font-size:10px;font-weight:700;text-transform:uppercase}.property-repair-signatory-title-input{padding:4px 6px 0;font-size:8px;color:#4b5563}.property-repair-signatory-name{border-bottom:1px solid #111827;min-height:17px;padding:4px 6px 3px;text-align:center;font-size:10px;font-weight:700;text-transform:uppercase}.property-repair-signatory-title{padding-top:4px;text-align:center;font-size:8px;color:#4b5563}
            .property-repair-report-sheet footer{border-top:1px solid #9ca3af;margin-top:18px;padding-top:6px;font-size:8px;color:#4b5563}
            ${forPrint?'@page{size:A4 landscape;margin:8mm}body{margin:0;background:#fff}.property-repair-report-sheet{max-width:none}.property-repair-report-header,.property-repair-signatures{break-inside:avoid;page-break-inside:avoid}.property-repair-report-sheet thead{display:table-header-group}.property-repair-report-sheet tr{break-inside:avoid;page-break-inside:avoid}':''}
        `;
    },

    _propertyRepairReportYears(records) {
        const years = new Set();
        (records || []).forEach((row) => {
            const completed = this._repairHistoryYear(row?.dateCompleted);
            const requested = this._repairHistoryYear(row?.dateRequested);
            if (completed) years.add(completed);
            if (requested) years.add(requested);
        });
        return Array.from(years).sort((a, b) => Number(b) - Number(a));
    },

    _refreshPropertyRepairReportPreview() {
        const host = document.getElementById('property-repair-report-preview');
        if (!host) return;
        const model = this._buildPropertyRepairReportModel();
        this._propertyRepairReportModel = model;
        host.innerHTML = this._propertyRepairReportContent(model);
        const count = document.getElementById('property-repair-report-count');
        if (count) {
            count.textContent = `${model.displayedProperties} repaired propert${model.displayedProperties === 1 ? 'y' : 'ies'} in the summary${model.includeDetails ? ` · ${model.detailRows.length} detailed repair record${model.detailRows.length === 1 ? '' : 's'}` : ''}`;
        }
    },

    setPropertyRepairReportYear(value) {
        this._propertyRepairReportYear = String(value || 'All');
        this._refreshPropertyRepairReportPreview();
    },

    setPropertyRepairReportMonth(value) {
        this._propertyRepairReportMonth = String(value || 'All');
        this._refreshPropertyRepairReportPreview();
    },

    setPropertyRepairReportCategory(value) {
        this._propertyRepairReportCategory = String(value || 'All');
        this._refreshPropertyRepairReportPreview();
    },

    setPropertyRepairReportScope(value) {
        this._propertyRepairReportScope = String(value || 'all');
        this._refreshPropertyRepairReportPreview();
    },

    setPropertyRepairReportDetails(checked) {
        this._propertyRepairReportIncludeDetails = Boolean(checked);
        this._refreshPropertyRepairReportPreview();
    },

    setPropertyRepairReportSignatoryField(field, value) {
        const key = String(field || '').trim();
        const normalizedValue = String(value ?? '');
        const map = {
            preparedBy: '_propertyRepairReportPreparedBy',
            preparedTitle: '_propertyRepairReportPreparedTitle',
            approvedBy: '_propertyRepairReportApprovedBy',
            approvedTitle: '_propertyRepairReportApprovedTitle'
        };
        const target = map[key];
        if (!target) return;
        this[target] = normalizedValue;
    },

    closePropertyRepairReport() {
        document.getElementById('property-repair-report-modal')?.remove();
    },

    async openPropertyRepairReport() {
        let records;
        try {
            records = await api.getPropertyRepairReportRecords();
        } catch (error) {
            console.error('Property Repair Report could not load repair history:', error);
            alert(`Unable to load the Property Repair Report.\n${error?.message || error}`);
            return;
        }
        try {
            await this._hydrateRepairHistoryAssetRegistry(records);
        } catch (error) {
            console.warn('AIMS asset details could not be loaded for the Property Repair Report:', error);
        }
        this._propertyRepairReportRecords = records.map((record, index) =>
            this._normalizeRepairHistoryForExport(record, index)
        );
        this._propertyRepairReportYear = this._propertyRepairReportYear || 'All';
        this._propertyRepairReportMonth = this._propertyRepairReportMonth || 'All';
        this._propertyRepairReportCategory = this._propertyRepairReportCategory || 'All';
        this._propertyRepairReportScope = this._propertyRepairReportScope || 'all';
        this._propertyRepairReportIncludeDetails = Boolean(this._propertyRepairReportIncludeDetails);
        this._propertyRepairReportPreparedBy = this._propertyRepairReportPreparedBy || 'LAURENCE R. ARIMADO';
        this._propertyRepairReportPreparedTitle = this._propertyRepairReportPreparedTitle || 'IT Focal';
        this._propertyRepairReportApprovedBy = this._propertyRepairReportApprovedBy || 'MARIA BELLBA B. ATIENZA';
        this._propertyRepairReportApprovedTitle = this._propertyRepairReportApprovedTitle || 'Supervising TESDS';
        const model = this._buildPropertyRepairReportModel(this._propertyRepairReportRecords);
        this._propertyRepairReportModel = model;
        const years = this._propertyRepairReportYears(this._propertyRepairReportRecords);
        this.closePropertyRepairReport();
        const modal = document.createElement('div');
        modal.id = 'property-repair-report-modal';
        modal.className = 'fixed inset-0 z-[280] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm md:p-6';
        modal.innerHTML = `
            <style>${this._propertyRepairReportStyles(false)}</style>
            <div class="flex max-h-[96vh] w-full max-w-[1550px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-2xl">
                <div class="border-b border-slate-200 bg-white px-5 py-4">
                    <div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                        <div>
                            <h3 class="text-base font-bold text-slate-900">Property Repair Report</h3>
                            <p class="mt-0.5 text-xs text-slate-500">One concise row per repaired property. Detailed repair records are optional to save paper.</p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <select id="property-repair-report-year" onchange="views.setPropertyRepairReportYear(this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700" title="Reporting year">
                                <option value="All">All Years</option>
                                ${years.map((year) => `<option value="${this._propertyRepairReportEscape(year)}" ${this._propertyRepairReportYear === year ? 'selected' : ''}>${this._propertyRepairReportEscape(year)}</option>`).join('')}
                            </select>
                            <select id="property-repair-report-month" onchange="views.setPropertyRepairReportMonth(this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700" aria-label="Requested or completed month">
                                <option value="All">All Months</option>
                                ${Array.from({ length: 12 }, (_, index) => {
                                    const month = String(index + 1);
                                    const label = new Date(2000, index, 1).toLocaleDateString('en-PH', { month: 'long' });
                                    return `<option value="${month}" ${this._propertyRepairReportMonth === month ? 'selected' : ''}>${label}</option>`;
                                }).join('')}
                            </select>
                            <select id="property-repair-report-category" onchange="views.setPropertyRepairReportCategory(this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700" title="Asset category">
                                <option value="All" ${this._propertyRepairReportCategory === 'All' ? 'selected' : ''}>All Categories</option>
                                <option value="IT Equipment" ${this._propertyRepairReportCategory === 'IT Equipment' ? 'selected' : ''}>IT Equipment</option>
                                <option value="General Equipment" ${this._propertyRepairReportCategory === 'General Equipment' ? 'selected' : ''}>General Equipment</option>
                                <option value="Unclassified" ${this._propertyRepairReportCategory === 'Unclassified' ? 'selected' : ''}>Unclassified</option>
                            </select>
                            <select id="property-repair-report-scope" onchange="views.setPropertyRepairReportScope(this.value)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700" title="Report scope">
                                <option value="all" ${this._propertyRepairReportScope === 'all' ? 'selected' : ''}>All Repaired Properties</option>
                                <option value="repeat" ${this._propertyRepairReportScope === 'repeat' ? 'selected' : ''}>Repeat Repairs Only</option>
                                <option value="active" ${this._propertyRepairReportScope === 'active' ? 'selected' : ''}>Active Repairs Only</option>
                                <option value="resolved" ${this._propertyRepairReportScope === 'resolved' ? 'selected' : ''}>Resolved / Closed Properties</option>
                            </select>
                            <label class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                                <input type="checkbox" ${this._propertyRepairReportIncludeDetails ? 'checked' : ''} onchange="views.setPropertyRepairReportDetails(this.checked)">
                                Include Detailed Repairs
                            </label>
                            <button type="button" onclick="views.printPropertyRepairReport()" class="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-black"><i class="fa-solid fa-print"></i>Print Report</button>
                            <button type="button" onclick="views.closePropertyRepairReport()" class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50"><i class="fa-solid fa-xmark"></i>Close</button>
                        </div>
                    </div>
                    <p id="property-repair-report-count" class="mt-3 text-[11px] font-semibold text-slate-500">${model.displayedProperties} repaired propert${model.displayedProperties === 1 ? 'y' : 'ies'} in the summary${model.includeDetails ? ` · ${model.detailRows.length} detailed repair record${model.detailRows.length === 1 ? '' : 's'}` : ''}</p>
                </div>
                <div id="property-repair-report-preview" class="overflow-auto p-3 md:p-5">
                    ${this._propertyRepairReportContent(model)}
                </div>
            </div>
        `;
        modal.addEventListener('click', (event) => {
            if (event.target === modal) this.closePropertyRepairReport();
        });
        document.body.appendChild(modal);
    },

    printPropertyRepairReport() {
        const model = this._buildPropertyRepairReportModel();
        this._propertyRepairReportModel = model;
        const printWindow = window.open('', '_blank', 'width=1450,height=900');
        if (!printWindow) {
            alert('Please allow pop-ups temporarily so the Property Repair Report print preview can open.');
            return;
        }
        printWindow.document.open();
        printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Property Repair Report</title><style>${this._propertyRepairReportStyles(true)}</style></head><body>${this._propertyRepairReportContent(model, {forPrint:true})}<script>window.addEventListener('load',function(){window.focus();setTimeout(function(){window.print();},220);});<\/script></body></html>`);
        printWindow.document.close();
    },

    _adminRepairCostAmount(record) {
        const raw =
            record?.amount ??
            record?.Amount ??
            record?.estimated_amount ??
            record?.estimatedAmount ??
            record?.repair_amount ??
            record?.repairAmount ??
            0;

        const amount =
            Number(
                String(raw ?? 0)
                    .replace(/₱/g, '')
                    .replace(/PHP/gi, '')
                    .replace(/,/g, '')
                    .trim()
            );

        return (
            Number.isFinite(amount) &&
            amount >= 0
        )
            ? amount
            : 0;
    },

    _adminRepairCostDate(record) {
        const fields =
            this._getRepairHistoryDateFields(
                record
            );

        const candidates = [
            fields.effective,
            fields.completed,
            fields.requested,

            record?.repairCostDateRaw,
            record?.dateCompletedRaw,
            record?.dateRequestedRaw,

            record?.Date,
            record?.date,

            record?.raw?.Date,
            record?.raw?.date
        ];

        for (const value of candidates) {
            if (
                value === undefined ||
                value === null ||
                value === ''
            ) {
                continue;
            }

            if (
                value instanceof Date &&
                !Number.isNaN(value.getTime())
            ) {
                return new Date(
                    value.getTime()
                );
            }

            const raw =
                String(value).trim();

            if (!raw) continue;

            const direct =
                new Date(raw);

            if (
                !Number.isNaN(
                    direct.getTime()
                )
            ) {
                return direct;
            }

            const numericDate =
                raw.match(
                    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})$/
                );

            if (numericDate) {
                const parsed =
                    new Date(
                        Number(
                            numericDate[3]
                        ),
                        Number(
                            numericDate[1]
                        ) - 1,
                        Number(
                            numericDate[2]
                        )
                    );

                if (
                    !Number.isNaN(
                        parsed.getTime()
                    )
                ) {
                    return parsed;
                }
            }

            const namedDate =
                raw.match(
                    /\b([A-Za-z]+)\s+(\d{1,2}),?\s+(20\d{2})\b/
                );

            if (namedDate) {
                const monthNames = {
                    jan: 0,
                    january: 0,
                    feb: 1,
                    february: 1,
                    mar: 2,
                    march: 2,
                    apr: 3,
                    april: 3,
                    may: 4,
                    jun: 5,
                    june: 5,
                    jul: 6,
                    july: 6,
                    aug: 7,
                    august: 7,
                    sep: 8,
                    sept: 8,
                    september: 8,
                    oct: 9,
                    october: 9,
                    nov: 10,
                    november: 10,
                    dec: 11,
                    december: 11
                };

                const monthKey =
                    namedDate[1]
                        .toLowerCase();

                if (
                    monthKey in
                    monthNames
                ) {
                    return new Date(
                        Number(
                            namedDate[3]
                        ),
                        monthNames[
                            monthKey
                        ],
                        Number(
                            namedDate[2]
                        )
                    );
                }
            }
        }

        return null;
    },

    _adminRepairCostMoney(value) {
        const amount =
            Number(value || 0);

        return new Intl.NumberFormat(
            'en-PH',
            {
                style: 'currency',
                currency: 'PHP',
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        ).format(
            Number.isFinite(amount)
                ? amount
                : 0
        );
    },

    _buildAdminRepairCostSummary(records = null) {
        const rows =
            Array.isArray(records)
                ? records
                : (
                    Array.isArray(
                        this._adminRepairCostRecords
                    )
                        ? this._adminRepairCostRecords
                        : []
                );

        const monthlyMap =
            new Map();

        let overallTotal = 0;

        rows.forEach((record) => {
            const amount =
                this._adminRepairCostAmount(
                    record
                );

            overallTotal += amount;

            const date =
                this._adminRepairCostDate(
                    record
                );

            if (!date) return;

            const key =
                `${date.getFullYear()}-${String(
                    date.getMonth() + 1
                ).padStart(2, '0')}`;

            if (!monthlyMap.has(key)) {
                monthlyMap.set(
                    key,
                    {
                        key,
                        year: date.getFullYear(),
                        month: date.getMonth(),
                        count: 0,
                        total: 0,
                        activeCount: 0,
                        completedCount: 0,
                        cancelledCount: 0
                    }
                );
            }

            const row =
                monthlyMap.get(key);

            row.count += 1;
            row.total += amount;

            const status =
                String(
                    record?.status || ''
                )
                    .trim()
                    .toLowerCase();

            if (
                ['resolved', 'closed']
                    .includes(status)
            ) {
                row.completedCount += 1;
            } else if (status === 'cancelled') {
                row.cancelledCount += 1;
            } else {
                row.activeCount += 1;
            }
        });

        const months =
            Array.from(
                monthlyMap.values()
            )
                .sort(
                    (a, b) =>
                        b.key.localeCompare(
                            a.key
                        )
                );

        const datedRecordCount =
            Array.from(
                monthlyMap.values()
            ).reduce(
                (sum, row) =>
                    sum + row.count,
                0
            );

        const result = {
            recordCount:
                rows.length,
            datedRecordCount,
            overallTotal,
            months
        };

        console.info(
            '[Admin Repair Cost] summary',
            {
                records: result.recordCount,
                datedRecords:
                    result.datedRecordCount,
                months:
                    result.months.map(
                        (row) => ({
                            month: row.key,
                            repairs: row.count,
                            total: row.total
                        })
                    ),
                overallTotal:
                    result.overallTotal,
                firstRawRecord:
                    rows[0] || null,
                firstRecordKeys:
                    rows[0] && typeof rows[0] === 'object'
                        ? Object.keys(rows[0])
                        : []
            }
        );

        return result;
    },

    async _loadAdminRepairCostRecords(force = false) {
        if (
            !force &&
            Array.isArray(
                this._adminRepairCostRecords
            ) &&
            this._adminRepairCostRecords.length
        ) {
            return this._adminRepairCostRecords;
        }

        let records = [];

        /*
         * PRIMARY SOURCE:
         * Use the live Repair History API directly.
         *
         * The router's current Repair History payload is a legacy reduced
         * shape that may contain only:
         * ticket_id, asset_id, nature, amount, status, requested_by.
         *
         * The direct API returns the authoritative full record, including
         * date, asset metadata, priority and PCT fields (legacy SLA storage remains supported).
         */
        if (
            typeof api !== 'undefined' &&
            typeof api.get === 'function'
        ) {
            try {
                const response =
                    await api.get(
                        'getRepairHistory',
                        `&fresh=true&_=${Date.now()}`
                    );

                if (Array.isArray(response)) {
                    records = response;
                } else if (
                    Array.isArray(response?.history)
                ) {
                    records = response.history;
                } else if (
                    Array.isArray(response?.records)
                ) {
                    records = response.records;
                } else if (
                    Array.isArray(response?.data)
                ) {
                    records = response.data;
                } else if (
                    Array.isArray(
                        response?.data?.records
                    )
                ) {
                    records =
                        response.data.records;
                } else if (
                    Array.isArray(
                        response?.data?.history
                    )
                ) {
                    records =
                        response.data.history;
                }
            } catch (error) {
                console.warn(
                    '[Admin Repair Cost] direct getRepairHistory failed:',
                    error
                );
            }
        }

        /*
         * SECONDARY SOURCE:
         * Fall back to the router only when the live API is unavailable.
         */
        if (
            !records.length &&
            typeof router !== 'undefined' &&
            typeof router.getRepairHistoryRecords === 'function'
        ) {
            try {
                const fallback =
                    await router.getRepairHistoryRecords({
                        force: true,
                        silent: true
                    });

                if (Array.isArray(fallback)) {
                    records = fallback;
                }
            } catch (error) {
                console.warn(
                    '[Admin Repair Cost] router fallback failed:',
                    error
                );
            }
        }

        /*
         * Final local fallback.
         */
        if (!records.length) {
            if (
                Array.isArray(
                    this._repairHistoryRecords
                )
            ) {
                records =
                    this._repairHistoryRecords;
            } else if (
                typeof router !== 'undefined' &&
                Array.isArray(
                    router.currentRepairHistory
                )
            ) {
                records =
                    router.currentRepairHistory;
            }
        }

        this._adminRepairCostRecords =
            Array.isArray(records)
                ? records
                : [];

        /*
         * Keep the Admin Repair History consumers synchronized with the
         * authoritative full payload whenever a fresh direct API response
         * succeeds. This also replaces stale 6-field router records.
         */
        if (
            this._adminRepairCostRecords.length
        ) {
            this._repairHistoryRecords =
                this._adminRepairCostRecords;

            if (
                typeof router !== 'undefined'
            ) {
                router.currentRepairHistory =
                    this._adminRepairCostRecords;
            }
        }

        console.info(
            '[Admin Repair Cost] authoritative source',
            {
                count:
                    this._adminRepairCostRecords.length,
                firstRecordKeys:
                    this._adminRepairCostRecords[0]
                        ? Object.keys(
                            this._adminRepairCostRecords[0]
                        )
                        : [],
                firstDate:
                    this._adminRepairCostRecords[0]?.date ||
                    ''
            }
        );

        return this._adminRepairCostRecords;
    },

    async _hydrateAdminRepairCostCard() {
        const valueNode =
            document.getElementById(
                'admin-total-repair-cost'
            );

        const hintNode =
            document.getElementById(
                'admin-total-repair-cost-hint'
            );

        if (!valueNode) return;

        try {
            const records =
                await this._loadAdminRepairCostRecords(
                    true
                );

            const summary =
                this._buildAdminRepairCostSummary(
                    records
                );

            if (!valueNode.isConnected) return;

            valueNode.textContent =
                this._adminRepairCostMoney(
                    summary.overallTotal
                );

            if (hintNode) {
                hintNode.textContent =
                    `${summary.recordCount} Repair History record${summary.recordCount === 1 ? '' : 's'} · All statuses`;
            }
        } catch (error) {
            console.error(
                '[Admin Dashboard] Repair cost load failed:',
                error
            );

            if (valueNode?.isConnected) {
                valueNode.textContent = '—';
            }

            if (hintNode) {
                hintNode.textContent =
                    'Unable to load Repair History';
            }
        }
    },

    closeAdminRepairCostModal() {
        document
            .getElementById(
                'admin-repair-cost-modal'
            )
            ?.remove();
    },

    async openAdminRepairCostModal() {
        let records = [];

        try {
            records =
                await this._loadAdminRepairCostRecords(
                    true
                );
        } catch (error) {
            console.error(
                '[Admin Dashboard] Repair Cost Summary could not load:',
                error
            );

            alert(
                `Unable to load Repair Cost Summary.\n${error?.message || error}`
            );

            return;
        }

        const summary =
            this._buildAdminRepairCostSummary(
                records
            );

        const now =
            new Date();

        const currentYear =
            now.getFullYear();

        const currentMonth =
            now.getMonth();

        const currentYearRows =
            summary.months.filter(
                (row) =>
                    Number(row.year) ===
                    Number(currentYear)
            );

        const currentYearTotal =
            currentYearRows.reduce(
                (sum, row) =>
                    sum + row.total,
                0
            );

        const currentMonthRow =
            summary.months.find(
                (row) =>
                    Number(row.year) ===
                        Number(currentYear) &&
                    Number(row.month) ===
                        Number(currentMonth)
            ) || {
                count: 0,
                total: 0,
                activeCount: 0,
                completedCount: 0,
                cancelledCount: 0
            };

        const escapeHtml =
            (value) =>
                String(value ?? '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#039;');

        const monthlyRows =
            summary.months.length
                ? summary.months
                    .map((row) => {
                        const label =
                            new Date(
                                row.year,
                                row.month,
                                1
                            ).toLocaleDateString(
                                'en-PH',
                                {
                                    month: 'long',
                                    year: 'numeric'
                                }
                            );

                        return `
                            <tr class="border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                                <td class="px-5 py-4 font-semibold text-slate-700">
                                    ${escapeHtml(label)}
                                </td>
                                <td class="px-5 py-4 text-right">
                                    <div class="font-semibold text-slate-700">
                                        ${row.count}
                                    </div>
                                    <div class="mt-0.5 text-[10px] text-slate-400">
                                        ${row.completedCount} completed · ${row.activeCount} active${row.cancelledCount ? ` · ${row.cancelledCount} cancelled` : ''}
                                    </div>
                                </td>
                                <td class="px-5 py-4 text-right font-bold text-slate-800">
                                    ${escapeHtml(
                                        this._adminRepairCostMoney(
                                            row.total
                                        )
                                    )}
                                </td>
                            </tr>
                        `;
                    })
                    .join('')
                : `
                    <tr>
                        <td
                            colspan="3"
                            class="px-5 py-10 text-center text-sm text-slate-400"
                        >
                            No Repair History records are available.
                        </td>
                    </tr>
                `;

        const rangeText =
            summary.months.length
                ? `${summary.months.at(-1).key} → ${summary.months[0].key}`
                : 'No repair records';

        this.closeAdminRepairCostModal();

        const modal =
            document.createElement('div');

        modal.id =
            'admin-repair-cost-modal';

        modal.className =
            'fixed inset-0 z-[290] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]';

        modal.innerHTML = `
            <div class="w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                <div class="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-5">
                    <div>
                        <p class="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-600">
                            Repair Cost Analytics
                        </p>
                        <h3 class="mt-1 text-xl font-bold text-slate-900">
                            Repair Cost Summary
                        </h3>
                        <p class="mt-1 text-xs text-slate-500">
                            Overall repair cost and monthly breakdown from the live raw Repair History database.
                        </p>
                    </div>

                    <button
                        type="button"
                        onclick="views.closeAdminRepairCostModal()"
                        class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 transition hover:bg-slate-100"
                        aria-label="Close Repair Cost Summary"
                    >
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <div class="max-h-[78vh] overflow-y-auto p-6">
                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                Overall Repair Cost
                            </p>
                            <p class="mt-2 text-2xl font-black text-slate-900">
                                ${escapeHtml(
                                    this._adminRepairCostMoney(
                                        summary.overallTotal
                                    )
                                )}
                            </p>
                            <p class="mt-1 text-xs text-slate-500">
                                ${summary.recordCount} Repair History record${summary.recordCount === 1 ? '' : 's'}${summary.datedRecordCount !== summary.recordCount ? ` · ${summary.recordCount - summary.datedRecordCount} without usable date` : ''}
                            </p>
                        </div>

                        <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                Current Year Cost
                            </p>
                            <p class="mt-2 text-2xl font-black text-slate-900">
                                ${escapeHtml(
                                    this._adminRepairCostMoney(
                                        currentYearTotal
                                    )
                                )}
                            </p>
                            <p class="mt-1 text-xs text-slate-500">
                                Calendar Year ${currentYear}
                            </p>
                        </div>

                        <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                This Month
                            </p>
                            <p class="mt-2 text-2xl font-black text-slate-900">
                                ${escapeHtml(
                                    this._adminRepairCostMoney(
                                        currentMonthRow.total
                                    )
                                )}
                            </p>
                            <p class="mt-1 text-xs text-slate-500">
                                ${currentMonthRow.count} repair${currentMonthRow.count === 1 ? '' : 's'} · ${currentMonthRow.activeCount} active
                            </p>
                        </div>
                    </div>

                    <div class="mt-5 overflow-hidden rounded-xl border border-slate-200">
                        <div class="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
                            <div>
                                <p class="text-sm font-bold text-slate-800">
                                    Monthly Repair Cost
                                </p>
                                <p class="mt-0.5 text-[11px] text-slate-500">
                                    All Repair History statuses included
                                </p>
                            </div>

                            <span class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                ${escapeHtml(rangeText)}
                            </span>
                        </div>

                        <div class="overflow-x-auto">
                            <table class="min-w-full">
                                <thead class="bg-white">
                                    <tr class="border-b border-slate-200 text-left text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                        <th class="px-5 py-3">Month</th>
                                        <th class="px-5 py-3 text-right">Repairs</th>
                                        <th class="px-5 py-3 text-right">Repair Cost</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${monthlyRows}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;

        modal.addEventListener(
            'click',
            (event) => {
                if (event.target === modal) {
                    this.closeAdminRepairCostModal();
                }
            }
        );

        document.body.appendChild(modal);
    },

    /* Dashboard */
    dashboard(data) {
        this._refreshAssetCategoryIndex();
        const tickets = Array.isArray(data?.tickets) ? data.tickets : [];
        window.updateAdminRepairNotification?.(tickets);
        const assets = Array.isArray(data?.assets) ? data.assets : [];
        const maintenance = Array.isArray(data?.maintenance) ? data.maintenance : [];
        const escapeHtml = (value) => String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const getTicketId = (ticket) =>
            ticket?.id || ticket?.ticket_id || ticket?.ticketId || ticket?.request_id || '—';
        const getTicketAsset = (ticket) =>
            ticket?.asset_id || ticket?.assetId || ticket?.asset || ticket?.property_no || 'N/A';
        const getTicketTitle = (ticket) =>
            ticket?.title || ticket?.nature || ticket?.desc || ticket?.description || 'Repair Request';
        const getTicketDate = (ticket) =>
            ticket?.created || ticket?.created_at || ticket?.date || ticket?.request_date || ticket?.requested_at || '';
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
        const openTickets = tickets.filter(ticket => router._isOpenTicketStatus(ticket?.status));
        const pendingInspection = tickets.filter((ticket) => ticket?.status === 'Pending Inspection').length;
        const inProgress = tickets.filter((ticket) => ticket?.status === 'In Progress').length;
        const criticalTickets = openTickets.filter((ticket) => String(ticket?.priority || '').toLowerCase() === 'critical').length;
        const totalAssets = assets.length || Number(data?.total_assets) || 0;
        const itAssets = assets.filter((asset) => this._normalizeAssetCategory(asset?.category || asset?.asset_category) === 'IT Equipment').length;
        const generalAssets = assets.filter((asset) => this._normalizeAssetCategory(asset?.category || asset?.asset_category) === 'General Equipment').length;
        const unclassifiedAssets = Math.max(totalAssets - itAssets - generalAssets, 0);
        const recentTickets = [...tickets]
            .sort((a, b) => {
                const aDate = new Date(getTicketDate(a)).getTime();
                const bDate = new Date(getTicketDate(b)).getTime();
                return (Number.isFinite(bDate) ? bDate : 0) - (Number.isFinite(aDate) ? aDate : 0);
            })
            .slice(0, 5);
        const recentRows = recentTickets.map((ticket) => `
            <tr class="border-b border-slate-100 last:border-b-0 transition hover:bg-slate-50/80">
                <td class="px-4 py-3.5 align-top">
                    <div class="font-mono text-xs font-bold text-blue-600">${escapeHtml(getTicketId(ticket))}</div>
                    <div class="mt-1 text-[11px] text-slate-400">${formatDate(getTicketDate(ticket))}</div>
                </td>
                <td class="px-4 py-3.5 align-top">
                    <div class="text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:anywhere]">${escapeHtml(getTicketTitle(ticket))}</div>
                    <div class="mt-1 text-[11px] text-slate-500 [overflow-wrap:anywhere]">
                        <i class="fa-solid fa-cube mr-1 text-slate-400"></i>${escapeHtml(getTicketAsset(ticket))}
                    </div>
                </td>
                <td class="px-4 py-3.5 align-top">${typeof ui?.badge === 'function' ? ui.badge(ticket?.status || 'Pending Inspection') : escapeHtml(ticket?.status || 'Pending Inspection')}</td>
            </tr>
        `).join('');
        const pctSummary = window.incidentPct.summarize(tickets);
        const { breached: slaBreached, atRisk: slaAtRisk } = pctSummary;
        const userFollowups=tickets.filter(ticket=>String(ticket?.last_followup_sender_side||'').toLowerCase()==='user');
        const historyFollowups = userFollowups
            .filter(ticket => !router._isOpenTicketStatus(ticket?.status) &&
                (ticket?.id || ticket?.ticket_id || ticket?.ticketId || ticket?.request_id))
            .sort((a, b) => String(b.last_followup_at || getTicketDate(b)).localeCompare(String(a.last_followup_at || getTicketDate(a))));
        const historyFollowupIds = [...new Set(historyFollowups.map(getTicketId))];
        this._dashboardHistoryFollowupIds = historyFollowupIds;
        const attentionCount=openTickets.length+userFollowups.length;
        const html = `
            <div class="operations-dashboard">
                <div class="dashboard-header">
                    <div class="dashboard-heading">
                        <div class="dashboard-heading-icon" aria-hidden="true"><i class="fa-solid fa-gauge-high"></i></div>
                        <div>
                            <h3>Operations Overview</h3>
                            <p>Incidents, repair costs, and the AIMS asset registry.</p>
                            <div class="dashboard-sync">${typeof ui?.realtimeIndicator === 'function' ? ui.realtimeIndicator('live', {id: 'dashboard-realtime-status'}) : ''}</div>
                        </div>
                    </div>
                    <div class="dashboard-header-actions">
                        <button type="button" class="dashboard-action dashboard-action-primary" onclick="views.openPropertyRepairReport()"><i class="fa-solid fa-file-medical" aria-hidden="true"></i>Property Repair Report</button>
                        <button type="button" class="dashboard-action" onclick="router.loadDashboard({ force: true })"><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>Refresh</button>
                    </div>
                </div>
                <div class="dashboard-grid dashboard-grid-primary">
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'Open Incidents',
                            value: data?.open_tickets ?? openTickets.length,
                            hint: `${pendingInspection} awaiting inspection`,
                            icon: 'fa-list-check',
                            tone: 'blue',
                            onclick: "router.load('tickets')",
                            className: 'dashboard-metric'
                        })
                        : ''}
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'Resolved / Closed',
                            value: data?.resolved_tickets ?? '—',
                            hint: data?.repairHistoryStatus === 'unavailable'
                                ? 'Repair History unavailable'
                                : data?.repairHistoryStatus === 'loading'
                                    ? 'Checking Repair History…'
                                    : 'Completed repairs in Repair History',
                            icon: 'fa-circle-check',
                            tone: 'emerald',
                            onclick: "router.load('repair_history')",
                            className: 'dashboard-metric'
                        })
                        : ''}
                    <button
                        type="button"
                        onclick="views.openAdminRepairCostModal()"
                        class="dashboard-metric"
                        title="View overall and monthly repair cost"
                    >
                        <div class="flex items-start justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                    Total Repair Cost
                                </p>
                                <p
                                    id="admin-total-repair-cost"
                                    class="mt-2 text-2xl font-extrabold text-slate-800"
                                >
                                    —
                                </p>
                                <p
                                    id="admin-total-repair-cost-hint"
                                    class="mt-1 text-xs text-slate-500"
                                >
                                    Loading Repair History...
                                </p>
                            </div>

                            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                                <i class="fa-solid fa-peso-sign"></i>
                            </div>
                        </div>
                    </button>
                    ${typeof ui?.kpiCard === 'function'
                        ? ui.kpiCard({
                            label: 'Pending Repairs',
                            value: data?.pending_repairs ?? (pendingInspection + inProgress),
                            hint: `${inProgress} currently in progress`,
                            icon: 'fa-screwdriver-wrench',
                            tone: 'red',
                            onclick: "router.load('tickets')",
                            className: 'dashboard-metric'
                        })
                        : ''}
                </div>
                ${attentionCount > 0 ? `
                    <section class="dashboard-panel dashboard-attention">
                        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div class="flex items-start gap-3">
                                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                                    <i class="fa-solid fa-triangle-exclamation"></i>
                                </div>
                                <div>
                                    <h3 class="font-bold text-amber-900">Needs Your Attention</h3>
                                    <p class="mt-0.5 text-sm text-amber-800">${[
                                        pendingInspection?`${pendingInspection} pending inspection`:'',
                                        inProgress?`${inProgress} in progress`:'',
                                        criticalTickets?`${criticalTickets} critical priority`:'',
                                        slaAtRisk?`${slaAtRisk} PCT at risk`:'',
                                        slaBreached?`${slaBreached} PCT breached`:'',
                                        userFollowups.length?`${userFollowups.length} user follow-up${userFollowups.length===1?'':'s'}`:''
                                    ].filter(Boolean).join(' · ')}</p>
                                    ${(slaAtRisk||slaBreached)?`<div class="mt-2 flex flex-wrap gap-2">${slaBreached?`<button onclick="views.openIncidentSlaFilter('Breached')" class="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700 hover:bg-red-50">${slaBreached} Breached</button>`:''}${slaAtRisk?`<button onclick="views.openIncidentSlaFilter('At Risk')" class="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 hover:bg-amber-50">${slaAtRisk} At Risk</button>`:''}</div>`:''}
                                </div>
                            </div>
                            ${typeof ui?.button === 'function' ? `
                                <div class="flex flex-wrap gap-2">
                                ${openTickets.length ? ui.button({
                                    label: 'Review Incidents',
                                    icon: 'fa-arrow-right',
                                    variant: 'warning',
                                    size: 'sm',
                                    onclick: "router.load('tickets')"
                                }) : ''}
                                ${historyFollowupIds.length ? ui.button({
                                    label: historyFollowupIds.length === 1 ? 'Review History Follow-Up' : 'Review History Follow-Ups',
                                    icon: 'fa-comments',
                                    variant: 'warning',
                                    size: 'sm',
                                    onclick: "views.reviewHistoryFollowup()"
                                }) : ''}
                                </div>` : ''}
                        </div>
                    </section>
                ` : ''}
                <div class="dashboard-split">
                    <section class="dashboard-panel">
                    <div class="dashboard-panel-header">
                        <div>
                            <h4>Recent Activity</h4>
                            <p class="mt-0.5 text-xs text-slate-500">Latest repair and incident requests</p>
                        </div>
                        <button onclick="router.load('tickets')" class="text-xs font-bold text-blue-600 transition hover:text-blue-700">
                            View All <i class="fa-solid fa-arrow-right ml-1"></i>
                        </button>
                    </div>
                    ${recentTickets.length ? `
                        <div class="dashboard-table" tabindex="0" role="region" aria-label="Recent incidents">
                            <table class="w-full table-fixed text-left">
                                <thead class="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                    <tr>
                                        <th class="w-[22%] px-4 py-3">Ticket</th>
                                        <th class="w-[58%] px-4 py-3">Incident / Asset</th>
                                        <th class="w-[20%] px-4 py-3">Status</th>
                                    </tr>
                                </thead>
                                <tbody>${recentRows}</tbody>
                            </table>
                        </div>
                    ` : `
                        ${typeof ui?.emptyState === 'function'
                            ? ui.emptyState({
                                title: 'No incident records',
                                message: 'New repair and incident requests will appear here.',
                                icon: 'fa-inbox',
                                className: 'm-5'
                            })
                            : ''}
                    `}
                </section>
                <section class="dashboard-panel">
                    <div class="dashboard-panel-header"><h4>Quick Actions</h4></div>
                    <div class="dashboard-panel-body">
                        <div class="dashboard-shortcuts">
                            <button type="button" onclick="router.load('tickets')">
                                <i class="fa-solid fa-list-check text-blue-600" aria-hidden="true"></i>
                                <p>Incident Console</p>
                            </button>
                            <button type="button" onclick="router.load('assets')">
                                <i class="fa-solid fa-cubes-stacked text-violet-600" aria-hidden="true"></i>
                                <p>AIMS Assets</p>
                            </button>
                            <button type="button" onclick="router.load('maintenance')">
                                <i class="fa-solid fa-calendar-check text-indigo-600" aria-hidden="true"></i>
                                <p>Maintenance</p>
                            </button>
                            <button type="button" onclick="router.load('repair_history')">
                                <i class="fa-solid fa-clock-rotate-left text-emerald-600" aria-hidden="true"></i>
                                <p>Repair History</p>
                            </button>
                            <button type="button" onclick="views.openDashboardMaintenancePlan('it_daily')">
                                <i class="fa-solid fa-calendar-day text-blue-600" aria-hidden="true"></i>
                                <p>Daily</p>
                            </button>
                            <button type="button" onclick="views.openDashboardMaintenancePlan('weekly_it')">
                                <i class="fa-solid fa-calendar-week text-indigo-600" aria-hidden="true"></i>
                                <p>Weekly</p>
                            </button>
                            <button type="button" onclick="views.openDashboardMaintenancePlan('it_monthly')">
                                <i class="fa-solid fa-calendar-days text-violet-600" aria-hidden="true"></i>
                                <p>Monthly</p>
                            </button>
                            <button type="button" onclick="views.openDashboardMaintenancePlan('it_annual')">
                                <i class="fa-solid fa-calendar-check text-amber-600" aria-hidden="true"></i>
                                <p>Annual</p>
                            </button>
                            <button type="button" class="col-span-2" onclick="router.load('gpmp_monitoring')">
                                <i class="fa-solid fa-table-list text-cyan-600" aria-hidden="true"></i>
                                <p>GPMP</p>
                            </button>
                        </div>
                        <div class="mt-5 border-t border-slate-100 pt-5">
                            <div class="mb-3 flex items-center justify-between">
                                <span class="text-xs font-semibold text-slate-500">System Status</span>
                                <span id="realtime-connection" data-connected="true" title="Realtime synchronization connected" class="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600"><span class="h-2 w-2 rounded-full bg-emerald-500"></span>Operational</span>
                            </div>
                            ${window.incidentPct.renderDashboardCard(pctSummary, {
                                breached: "views.openIncidentSlaFilter('Breached')",
                                atRisk: "views.openIncidentSlaFilter('At Risk')"
                            })}
                    </div>
                    </div>
                </section>
            </div>
            <section class="dashboard-panel">
                    <div class="dashboard-panel-header">
                        <div>
                            <h4>AIMS Asset Overview</h4>
                        </div>
                        <button onclick="router.load('assets')" class="text-xs font-bold text-blue-600 transition hover:text-blue-700">
                            Open AIMS Assets <i class="fa-solid fa-arrow-right ml-1"></i>
                        </button>
                    </div>
                    <div class="dashboard-grid dashboard-panel-body">
                        ${typeof ui?.kpiCard === 'function'
                            ? ui.kpiCard({
                                label: 'Total Registered',
                                value: totalAssets,
                                hint: 'All assets currently available in the AIMS registry',
                                icon: 'fa-cubes-stacked',
                                tone: 'blue',
                                onclick: "router.load('assets')",
                                className: 'dashboard-metric'
                            })
                            : ''}
                        ${typeof ui?.kpiCard === 'function'
                            ? ui.kpiCard({
                                label: 'IT Equipment',
                                value: itAssets,
                                hint: 'Computers, peripherals and other ICT-related assets',
                                icon: 'fa-desktop',
                                tone: 'blue',
                                onclick: "router.load('assets')",
                                className: 'dashboard-metric'
                            })
                            : ''}
                        ${typeof ui?.kpiCard === 'function'
                            ? ui.kpiCard({
                                label: 'General Equipment',
                                value: generalAssets,
                                hint: 'Non-IT equipment available in the AIMS registry',
                                icon: 'fa-boxes-stacked',
                                tone: 'slate',
                                onclick: "router.load('assets')",
                                className: 'dashboard-metric'
                            })
                            : ''}
                        ${unclassifiedAssets && typeof ui?.kpiCard === 'function'
                            ? ui.kpiCard({
                                label: 'Unclassified',
                                value: unclassifiedAssets,
                                hint: 'Records that need category review',
                                icon: 'fa-circle-question',
                                tone: 'amber',
                                onclick: "router.load('assets')",
                                className: 'dashboard-metric'
                            })
                            : ''}
                    </div>
                </section>
            </div>
        `;
        ui.render(html);

        void this._hydrateAdminRepairCostCard();

    },
    openDashboardMaintenancePlan(formType) {
        router.savePageState('admin_maintenance_form', formType);
        return router.load('maintenance');
    },
    /* Incidents */
    tickets(tickets) {
        this._refreshAssetCategoryIndex();
        const records = Array.isArray(tickets) ? tickets : [];
        this._incidentRecords = records;
        window.updateAdminRepairNotification?.(records);
        const selectedCategory = this._incidentAssetFilter || 'All';
        const selectedStatus = this._incidentStatusFilter || 'All';
        const selectedPriorityRaw = this._incidentPriorityFilter || 'All';
        const selectedPriority = selectedPriorityRaw === 'Normal' ? 'Medium' : selectedPriorityRaw;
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
            const rawPriority = String(t.priority || 'Medium').trim();
            const priority = rawPriority.toLowerCase() === 'normal' ? 'Medium' : (['Critical','High','Medium','Low'].includes(rawPriority) ? rawPriority : 'Medium');
            const requester = String(t.requested_by || t.requestedBy || t.requester || t.name || '');
            const created = t.created || t.created_at || t.date || t.request_date || '';
            const amount = new Intl.NumberFormat('en-PH', {
                style: 'currency',
                currency: 'PHP'
            }).format(this._getTicketAmount(t));
            const sla=this._getIncidentSla(t);
            const searchText = [
                ticketId,title,assetId,assetCategory,priority,currentStatus,requester,amount,created,sla.status
            ].join(' ').toLowerCase();
            const priorityClass =
                priority.toLowerCase() === 'critical'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : priority.toLowerCase() === 'high'
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : priority.toLowerCase() === 'medium'
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600';
            return `
                <article data-incident-row="true"
                         data-asset-category="${escapeHtml(assetCategory)}"
                         data-status="${escapeHtml(currentStatus)}"
                         data-priority="${escapeHtml(priority)}"
                         data-sla-status="${escapeHtml(sla.status)}"
                         data-search="${escapeHtml(searchText)}"
                         class="border-b border-slate-100 p-4 transition last:border-b-0 hover:bg-slate-50/70 md:p-5">
                    <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_170px_175px_180px_110px] xl:items-start">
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
                                        <div class="inline-flex flex-col">
                                            <select data-ticket-id="${escapeHtml(ticketId)}"
                                                    data-previous-priority="${escapeHtml(priority)}"
                                                    onchange="views.updateIncidentPriority(this, this.dataset.ticketId, this.dataset.previousPriority)"
                                                    class="h-7 rounded-full border px-2 text-[10px] font-bold uppercase tracking-wide outline-none transition focus:ring-2 focus:ring-blue-100 ${priorityClass}"
                                                    title="Admin editable priority">
                                                <option value="Critical" ${priority === 'Critical' ? 'selected' : ''}>Critical</option>
                                                <option value="High" ${priority === 'High' ? 'selected' : ''}>High</option>
                                                <option value="Medium" ${priority === 'Medium' ? 'selected' : ''}>Medium</option>
                                                <option value="Low" ${priority === 'Low' ? 'selected' : ''}>Low</option>
                                            </select>
                                            <span data-priority-save-status class="mt-1 text-center text-[9px] font-semibold text-slate-400">Editable by Admin</span>
                                        </div>
                                        <span class="inline-flex rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                            ${escapeHtml(assetCategory)}
                                        </span>
                                    </div>
                                    <p class="break-words text-sm font-semibold leading-6 text-slate-900">${escapeHtml(title)}</p>
                                    <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                        <span class="break-all"><i class="fa-solid fa-cube mr-1 text-slate-400"></i>${escapeHtml(assetId)}</span>
                                        ${requester ? `<span><i class="fa-regular fa-user mr-1 text-slate-400"></i>${escapeHtml(requester)}</span>` : ''}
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
                            <div class="mt-1 flex items-center gap-1.5">
                                <span class="text-sm font-extrabold text-slate-700">₱</span>
                                <input type="number"
                                       min="0"
                                       step="0.01"
                                       inputmode="decimal"
                                       value="${this._getTicketAmount(t).toFixed(2)}"
                                       data-previous-amount="${this._getTicketAmount(t)}"
                                       onchange="views.updateIncidentAmount(this, '${escapeHtml(ticketId)}', this.dataset.previousAmount)"
                                       onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}"
                                       class="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-extrabold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                       aria-label="Estimated amount for ${escapeHtml(ticketId)}">
                            </div>
                            <p data-amount-save-status class="mt-1 text-[10px] font-semibold text-slate-400">Editable by Admin</p>
                        </div>
                        <div data-sla-ticket-index="${index}" class="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-3 xl:border-0 xl:bg-transparent xl:px-0 xl:py-0">
                            <p class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">PCT</p>
                            <div class="flex flex-col items-start gap-1.5">
                                <span data-sla-badge>${this._slaBadgeHtml(sla)}</span>
                                <span data-sla-time class="text-[10px] ${sla.status==='Breached'?'font-bold text-red-600':sla.status==='At Risk'?'font-semibold text-amber-600':sla.status==='Met PCT'?'font-semibold text-emerald-600':'text-slate-500'}">${escapeHtml(this._slaTimeText(sla))}</span>
                                ${sla.tracked && sla.dueRaw ? `<span class="text-[9px] leading-4 text-slate-400">Due ${escapeHtml(this._formatSlaDue(sla.dueRaw))}</span>` : ''}
                            </div>
                        </div>
                        <div>
                            <p class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</p>
                            <select data-ticket-id="${escapeHtml(ticketId)}"
                                data-previous-status="${escapeHtml(currentStatus)}"
                                onchange="views.updateIncidentStatus(this, this.dataset.ticketId, this.dataset.previousStatus)"
                                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[10px] font-bold uppercase tracking-wide outline-none transition focus:border-blue-500">
                            <option value="Pending Inspection" ${currentStatus === 'Pending Inspection' ? 'selected' : ''}>Pending Inspection</option>
                            <option value="In Progress" ${currentStatus === 'In Progress' ? 'selected' : ''}>In Progress</option>
                            <option value="Resolved" ${currentStatus === 'Resolved' ? 'selected' : ''}>Resolved</option>
                            <option value="Closed" ${currentStatus === 'Closed' ? 'selected' : ''}>Closed</option>
                            <option value="Cancelled" ${currentStatus === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                        </select>
                        ${currentStatus === 'Cancelled' && t.cancellation_note
                            ? `<div class="mt-2 rounded-lg border border-red-100 bg-red-50 px-2.5 py-2 text-[11px] leading-4 text-red-700 [overflow-wrap:anywhere]">
                                    <i class="fa-regular fa-note-sticky mr-1"></i>${escapeHtml(t.cancellation_note)}
                               </div>`
                            : ''}
                        <button type="button"
                                   onclick="views.openRepairFollowup('${escapeHtml(ticketId)}')"
                                   class="mt-2 inline-flex items-center gap-1.5 rounded-lg border ${String(t.last_followup_sender_side || '').toLowerCase() === 'user' ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'} px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide transition">
                                <i class="fa-solid fa-comments"></i>
                                ${String(t.last_followup_sender_side || '').toLowerCase() === 'user' ? 'User Follow-Up' : 'Follow-Up Thread'}${Number(t.followup_count || 0) ? ` (${Number(t.followup_count || 0)})` : ''}
                           </button>
                           ${String(t.last_followup_sender_side || '').toLowerCase() === 'user' ? `<p class="mt-1 text-[10px] font-semibold text-amber-700">New follow-up from ${escapeHtml(requester || 'User')}</p>` : ''}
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
                        eyebrow: 'ADMIN WORKSPACE',
                        title: 'Incident Console',
                        description: 'Review repair requests, control workflow status, and monitor asset-related incidents.',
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
                                    <option value="Medium" ${selectedPriority === 'Medium' ? 'selected' : ''}>Medium</option>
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
                    <div class="hidden border-b border-slate-200 bg-slate-50 px-5 py-3 text-[10px] font-bold uppercase tracking-wide text-slate-400 xl:grid xl:grid-cols-[minmax(0,1fr)_170px_175px_180px_110px]">
                        <span>Request</span>
                        <span>Amount</span>
                        <span>PCT</span>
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
        void this._hydrateIncidentAssetRegistry(records);
        if (document.getElementById('repair-followup-modal')) void this._syncOpenRepairFollowup(true);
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
    /* Assets */
    assets(data = null, options = {}) {
        const html = `<div id="asset-root" class="h-full w-full">${typeof assetManager !== 'undefined' ? assetManager.renderView() : ''}</div>`;
        ui.render(html);
        requestAnimationFrame(async () => {
            if (typeof assetManager !== 'undefined') {
                console.log("View: Handing over control to AssetManager...");
                const liveAssets = Array.isArray(router?.currentData)
                    ? router.currentData
                    : (Array.isArray(data) ? data : null);
                if (Array.isArray(liveAssets)) {
                    assetManager._adoptAssets(liveAssets);
                    this._refreshAssetCategoryIndex(true);
                    void assetManager._ensureHealthDatasets();
                    return;
                }
                await assetManager.initialize({
                    silent: options?.silent === true
                });
            } else {
                const root = document.getElementById('asset-root');
                if (root) {
                    root.innerHTML =
                        '<div class="p-6 text-red-600 font-bold">Error: Asset Manager module is missing.</div>';
                }
            }
        });
    },
    /* Repair history export */
    _getRepairHistoryDateFields(record) {
        const source =
            record && typeof record === 'object'
                ? record
                : {};

        const raw =
            source.raw &&
            typeof source.raw === 'object'
                ? source.raw
                : {};

        const pick = (...values) => {
            for (const value of values) {
                if (
                    value !== undefined &&
                    value !== null &&
                    value !== ''
                ) {
                    return value;
                }
            }
            return '';
        };

        const requested =
            pick(
                source.created,
                source.Created,
                source.created_at,
                source.Created_At,
                source.createdAt,
                source.request_date,
                source.Request_Date,
                source.requestDate,
                source.requested_at,
                source.Requested_At,
                source.requestedAt,
                source.date_requested,
                source.Date_Requested,
                source.dateRequested,
                source.date,
                source.Date,

                raw.created,
                raw.Created,
                raw.created_at,
                raw.Created_At,
                raw.createdAt,
                raw.request_date,
                raw.Request_Date,
                raw.requestDate,
                raw.requested_at,
                raw.Requested_At,
                raw.requestedAt,
                raw.date_requested,
                raw.Date_Requested,
                raw.dateRequested,
                raw.date,
                raw.Date
            );

        const completed =
            pick(
                source.resolved_at,
                source.Resolved_At,
                source.resolvedAt,
                source.date_resolved,
                source.Date_Resolved,
                source.dateResolved,
                source.closed_at,
                source.Closed_At,
                source.closedAt,
                source.completed_at,
                source.Completed_At,
                source.completedAt,
                source.date_completed,
                source.Date_Completed,
                source.dateCompleted,
                source.updated_at,
                source.Updated_At,
                source.updatedAt,

                raw.resolved_at,
                raw.Resolved_At,
                raw.resolvedAt,
                raw.date_resolved,
                raw.Date_Resolved,
                raw.dateResolved,
                raw.closed_at,
                raw.Closed_At,
                raw.closedAt,
                raw.completed_at,
                raw.Completed_At,
                raw.completedAt,
                raw.date_completed,
                raw.Date_Completed,
                raw.dateCompleted,
                raw.updated_at,
                raw.Updated_At,
                raw.updatedAt
            );

        const effective =
            pick(
                completed,
                requested,
                source.date,
                source.Date,
                raw.date,
                raw.Date
            );

        return {
            requested,
            completed,
            effective
        };
    },

    _repairHistoryExportDate(record) {
        return this._getRepairHistoryDateFields(record).effective;
    },

    _repairHistoryRequestedDate(record) {
        return this._getRepairHistoryDateFields(record).requested;
    },

    _repairHistoryCompletedDate(record) {
        return this._getRepairHistoryDateFields(record).completed;
    },
    _repairHistoryYear(value) {
        if (!value) return '';
        if (value instanceof Date && !Number.isNaN(value.getTime())) return String(value.getFullYear());
        const raw = String(value).trim();
        const match = raw.match(/\b(20\d{2})\b/);
        if (match) return match[1];
        const parsed = new Date(raw);
        return Number.isNaN(parsed.getTime()) ? '' : String(parsed.getFullYear());
    },
    _repairHistoryExportDateText(value) {
        if (!value) return '';
        const parsed = value instanceof Date ? value : new Date(value);
        if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
            return parsed.toLocaleDateString('en-PH', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            });
        }
        return String(value);
    },
    _repairHistoryAssetDetails(record) {
        const propertyNo = String(
            record?.property_no ||
            record?.propertyNo ||
            record?.asset_id ||
            record?.assetId ||
            record?.asset ||
            ''
        ).trim();
        const asset = this._findAssetForCategory(propertyNo) || {};
        const description = String(
            record?.asset_name ||
            record?.assetName ||
            asset?.article ||
            asset?.name ||
            asset?.description ||
            asset?.desc ||
            asset?.raw?.article ||
            asset?.raw?.name ||
            asset?.raw?.description ||
            asset?.raw?.desc ||
            ''
        ).trim();
        const accountable = String(
            record?.accountable ||
            record?.accountable_person ||
            record?.accountablePerson ||
            asset?.accountable ||
            asset?.accountable_person ||
            asset?.accountablePerson ||
            asset?.user ||
            asset?.raw?.accountable ||
            asset?.raw?.accountable_person ||
            asset?.raw?.accountablePerson ||
            ''
        ).trim();
        const category = this._getRecordAssetCategory(record, propertyNo) || 'Unclassified';
        return {propertyNo, description, accountable, category};
    },
    _normalizeRepairHistoryForExport(record, index = 0) {
        const asset = this._repairHistoryAssetDetails(record);
        const requestedDate = this._repairHistoryRequestedDate(record);
        const completedDate = this._repairHistoryCompletedDate(record);
        const ticketNo = String(record?.ticket_id || record?.id || record?.ticketId || '').trim();
        const status = String(record?.status || '').trim();
        const nature = String(
            record?.nature ||
            record?.title ||
            record?.problem ||
            record?.repair_problem ||
            record?.description ||
            record?.desc ||
            ''
        ).trim();
        const requester = String(
            record?.requested_by ||
            record?.requestedBy ||
            record?.requested_by_name ||
            record?.requester ||
            record?.requestor ||
            record?.name ||
            ''
        ).trim();
        const actionTaken = String(
            record?.action_taken ||
            record?.actionTaken ||
            record?.resolution ||
            record?.resolution_note ||
            record?.resolutionNote ||
            record?.repair_action ||
            record?.repairAction ||
            record?.remarks ||
            ''
        ).trim();
        const cancellationNote = String(
            record?.cancellation_note ||
            record?.cancellationNote ||
            ''
        ).trim();
        const sla = typeof this._getIncidentSla === 'function'
            ? this._getIncidentSla(record)
            : null;
        return {
            no: Number(index) + 1,
            ticketNo,
            dateRequested: this._repairHistoryExportDateText(requestedDate),
            dateCompleted: this._repairHistoryExportDateText(completedDate),

            /*
             * Preserve authoritative raw database dates for analytics.
             * The formatted dates above remain unchanged for reports/UI.
             */
            dateRequestedRaw: requestedDate || '',
            dateCompletedRaw: completedDate || '',
            repairCostDateRaw:
                this._repairHistoryExportDate(record) || '',

            propertyNo: asset.propertyNo,
            propertyEquipment: asset.description,
            assetCategory: asset.category,
            accountablePerson: asset.accountable,
            natureProblem: nature,
            requestedBy: requester,
            status,
            amount: this._getTicketAmount(record),
            actionTaken,
            cancellationNote,
            slaStatus: sla?.status || this._normalizePctStatus(record?.pct_status || record?.sla_status || ''),
            sourceRecord: record
        };
    },
    async getRepairHistoryForExport(year = '') {
        const targetYear = String(year || '').trim();
        let records = Array.isArray(this._repairHistoryRecords) && this._repairHistoryRecords.length
            ? this._repairHistoryRecords
            : (Array.isArray(router?.currentRepairHistory) ? router.currentRepairHistory : []);
        if (typeof router !== 'undefined' && typeof router.getRepairHistoryRecords === 'function') {
            try {
                const fresh = await router.getRepairHistoryRecords({force:true, silent:true});
                if (Array.isArray(fresh)) records = fresh;
            } catch (error) {
                console.warn('Repair history export is using the currently loaded records:', error);
            }
        }
        this._repairHistoryRecords = Array.isArray(records) ? records : [];
        try {
            await this._hydrateRepairHistoryAssetRegistry(this._repairHistoryRecords, null);
        } catch (error) {
            console.warn('AIMS asset registry enrichment was unavailable during repair history export:', error);
        }
        const normalized = this._repairHistoryRecords.map((record, index) =>
            this._normalizeRepairHistoryForExport(record, index)
        );
        const filtered = targetYear
            ? normalized.filter((item) => {
                const record = item.sourceRecord || {};
                const yearValue = this._repairHistoryYear(this._repairHistoryExportDate(record));
                return yearValue === targetYear;
            })
            : normalized;
        return filtered.map((item, index) => ({
            ...item,
            no:index + 1,
            sourceRecord:undefined
        }));
    },
    _openPermanentDeleteModal(ticketId) {
        const id=String(ticketId||'').trim();
        return new Promise((resolve)=>{
            const existing=document.getElementById('admin-permanent-delete-modal');
            if(existing)existing.remove();

            const modal=document.createElement('div');
            modal.id='admin-permanent-delete-modal';
            modal.className='fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]';
            modal.innerHTML=`
                <div class="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                     role="dialog" aria-modal="true" aria-labelledby="permanent-delete-title">
                    <div class="border-b border-slate-100 px-6 py-5">
                        <div class="flex items-start gap-4">
                            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                                <i class="fa-solid fa-trash-can text-lg"></i>
                            </div>
                            <div class="min-w-0">
                                <h3 id="permanent-delete-title" class="text-base font-bold text-slate-900">Permanently delete repair record?</h3>
                                <p class="mt-1 text-xs leading-5 text-slate-500">This action cannot be undone and the record cannot be restored.</p>
                            </div>
                        </div>
                    </div>
                    <div class="space-y-4 px-6 py-5">
                        <div class="rounded-xl border border-red-100 bg-red-50 px-4 py-3">
                            <p class="text-[10px] font-bold uppercase tracking-wider text-red-500">Record to be deleted</p>
                            <p class="mt-1 font-mono text-sm font-bold text-red-700" data-delete-ticket-label></p>
                            <p class="mt-2 text-xs leading-5 text-red-700">This removes the related entry from Repair History, Tickets, and its follow-up thread.</p>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-700">Type the Ticket ID to confirm</label>
                            <input type="text" autocomplete="off" spellcheck="false"
                                   data-delete-confirm-input
                                   class="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-mono text-sm font-semibold text-slate-800 outline-none transition focus:border-red-400 focus:ring-4 focus:ring-red-100"
                                   placeholder="Enter ${id}">
                            <p class="mt-2 hidden text-[11px] font-semibold text-red-600" data-delete-match-note>
                                Ticket ID must exactly match ${id}.
                            </p>
                        </div>
                        <label class="block text-xs font-bold text-slate-700">Admin password
                            <input type="password" autocomplete="current-password" data-delete-admin-password
                                   class="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-800">
                        </label>
                    </div>
                    <div class="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
                        <button type="button" data-delete-cancel
                                class="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                            Cancel
                        </button>
                        <button type="button" data-delete-confirm disabled
                                class="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-200">
                            <i class="fa-solid fa-trash-can"></i>
                            Permanently Delete
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            const label=modal.querySelector('[data-delete-ticket-label]');
            const input=modal.querySelector('[data-delete-confirm-input]');
            const password=modal.querySelector('[data-delete-admin-password]');
            const confirmButton=modal.querySelector('[data-delete-confirm]');
            const cancelButton=modal.querySelector('[data-delete-cancel]');
            const note=modal.querySelector('[data-delete-match-note]');
            if(label)label.textContent=id;

            let closed=false;
            const cleanup=(result)=>{
                if(closed)return;
                closed=true;
                document.removeEventListener('keydown',onKeydown);
                modal.remove();
                resolve(result);
            };
            const updateState=()=>{
                const matched=String(input?.value||'').trim()===id;
                if(confirmButton)confirmButton.disabled=!matched||!password.value;
                if(note){
                    const hasValue=String(input?.value||'').trim().length>0;
                    note.classList.toggle('hidden',!hasValue||matched);
                }
            };
            const onKeydown=(event)=>{
                if(event.key==='Escape'){
                    event.preventDefault();
                    cleanup(false);
                }
                if(event.key==='Enter'&&confirmButton&&!confirmButton.disabled){
                    event.preventDefault();
                    cleanup(password.value);
                }
            };

            input?.addEventListener('input',updateState);
            password.addEventListener('input',updateState);
            cancelButton?.addEventListener('click',()=>cleanup(false));
            confirmButton?.addEventListener('click',()=>cleanup(password.value));
            modal.addEventListener('click',(event)=>{
                if(event.target===modal)cleanup(false);
            });
            document.addEventListener('keydown',onKeydown);
            requestAnimationFrame(()=>input?.focus());
        });
    },
    _showPermanentDeleteResult(ticketId,success,message='') {
        const existing=document.getElementById('admin-delete-result-modal');
        if(existing)existing.remove();

        const modal=document.createElement('div');
        modal.id='admin-delete-result-modal';
        modal.className='fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]';
        modal.innerHTML=`
            <div class="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl" role="dialog" aria-modal="true">
                <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full ${success?'bg-emerald-50 text-emerald-600':'bg-red-50 text-red-600'}">
                    <i class="fa-solid ${success?'fa-check':'fa-triangle-exclamation'} text-lg"></i>
                </div>
                <h3 class="mt-4 text-base font-bold text-slate-900">${success?'Record permanently deleted':'Delete failed'}</h3>
                <p class="mt-2 text-xs leading-5 text-slate-500" data-delete-result-message></p>
                <button type="button" data-delete-result-close
                        class="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800">
                    Close
                </button>
            </div>
        `;
        document.body.appendChild(modal);
        const messageNode=modal.querySelector('[data-delete-result-message]');
        if(messageNode){
            messageNode.textContent=success
                ? `${ticketId} has been permanently removed from the system.`
                : (message||`Unable to permanently delete ${ticketId}.`);
        }
        const close=()=>{
            document.removeEventListener('keydown',onKeydown);
            modal.remove();
        };
        const onKeydown=(event)=>{
            if(event.key==='Escape'||event.key==='Enter'){
                event.preventDefault();
                close();
            }
        };
        modal.querySelector('[data-delete-result-close]')?.addEventListener('click',close);
        modal.addEventListener('click',(event)=>{if(event.target===modal)close();});
        document.addEventListener('keydown',onKeydown);
        requestAnimationFrame(()=>modal.querySelector('[data-delete-result-close]')?.focus());
    },
    async permanentlyDeleteRepairRecord(ticketId, button=null) {
        const id=String(ticketId||'').trim();
        if(!id||id==='—'){
            this._showPermanentDeleteResult(id||'Unknown record',false,'A valid ticket ID is required.');
            return;
        }

        const password=await this._openPermanentDeleteModal(id);
        if(!password)return;

        const originalHtml=button?.innerHTML||'';
        if(button){
            button.disabled=true;
            button.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i>';
        }

        try{
            const result=await api.post('permanentlyDeleteRepairRecord',{
                ticket_id:id,
                username:window.currentUser?.username||'',
                password
            });

            if(!result?.success){
                throw new Error(result?.message||result?.error||'Permanent delete was rejected.');
            }

            this._repairHistoryRecords=(Array.isArray(this._repairHistoryRecords)?this._repairHistoryRecords:[])
                .filter(record=>String(record?.ticket_id||record?.ticketId||record?.id||'').trim()!==id);

            if(typeof router!=='undefined'){
                if(Array.isArray(router.currentRepairHistory)){
                    router.currentRepairHistory=router.currentRepairHistory.filter(record=>
                        String(record?.ticket_id||record?.ticketId||record?.id||'').trim()!==id
                    );
                }
                if(Array.isArray(router.currentTickets)){
                    router.currentTickets=router.currentTickets.filter(record=>
                        String(record?.id||record?.ticket_id||record?.ticketId||'').trim()!==id
                    );
                }
            }

            if(typeof router!=='undefined'&&typeof router.loadRepairHistory==='function'){
                await router.loadRepairHistory(null,{force:true});
            }else if(typeof router!=='undefined'&&typeof router.load==='function'){
                await router.load('repair_history');
            }

            this._showPermanentDeleteResult(id,true);
        }catch(error){
            console.error('Permanent repair record delete failed:',error);
            this._showPermanentDeleteResult(id,false,error?.message||String(error));
            if(button&&button.isConnected){
                button.disabled=false;
                button.innerHTML=originalHtml||'<i class="fa-solid fa-trash"></i>';
            }
        }
    },
    /* Repair history */
    repairHistory(history, filter = null) {
        this._refreshAssetCategoryIndex();
        const followupIds = Array.isArray(filter?.followupIds) ? new Set(filter.followupIds.map(String)) : null;
        const filterAssetId = followupIds ? null : filter;
        if (followupIds) {
            this._repairHistoryAssetFilter = 'All';
            this._repairHistoryStatusFilter = 'All';
        }
        const selectedFilter = filterAssetId ? 'All' : (this._repairHistoryAssetFilter || 'All');
        const selectedStatus = this._repairHistoryStatusFilter || 'All';
        const allHistory = Array.isArray(history) ? history : [];
        this._repairHistoryRecords = allHistory;
        const filteredData = allHistory.filter(record => {
            if (followupIds) return followupIds.has(String(record.ticket_id || record.id || record.ticketId || ''));
            return !filterAssetId || String(record.asset_id || record.assetId || record.asset || '') === String(filterAssetId);
        });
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
        const activeCount = filteredData.filter((record) =>
            ['Pending Inspection', 'In Progress'].includes(String(record?.status || ''))
        ).length;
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
            const liveTicket = this._findAdminFollowupTicket(ticketId);
            const followupCount = Number(liveTicket?.followup_count ?? h?.followup_count ?? 0);
            const userFollowupCount = Number(liveTicket?.user_followup_count ?? h?.user_followup_count ?? 0);
            const lastFollowupSenderSide = String(liveTicket?.last_followup_sender_side ?? h?.last_followup_sender_side ?? '').toLowerCase();
            const hasUserFollowup = userFollowupCount > 0;
            const awaitingAdminResponse = hasUserFollowup && lastFollowupSenderSide === 'user';
            const searchText = [
                ticketId,
                assetId,
                nature,
                requester,
                status,
                assetCategory,
                amount,
                getDate(h)
            ].join(' ').toLowerCase();
            return `
                <tr data-repair-history-row="true"
                    data-asset-category="${escapeHtml(assetCategory)}"
                    data-status="${escapeHtml(status)}"
                    data-search="${escapeHtml(searchText)}"
                    class="border-b border-slate-100 align-top transition hover:bg-slate-50/80">
                    <td class="w-[46%] px-5 py-4">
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
                    <td class="w-[16%] px-4 py-4">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Amount</p>
                        <p class="mt-1 text-sm font-extrabold text-slate-800">${escapeHtml(amount)}</p>
                    </td>
                    <td class="w-[17%] px-4 py-4">
                        <p class="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</p>
                        <select data-ticket-id="${escapeHtml(ticketId)}"
                                data-previous-status="${escapeHtml(status)}"
                                onchange="views.updateIncidentStatus(this, this.dataset.ticketId, this.dataset.previousStatus)"
                                class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[10px] font-bold uppercase tracking-wide outline-none transition focus:border-blue-500">
                            <option value="Pending Inspection" ${status === 'Pending Inspection' ? 'selected' : ''}>Pending Inspection</option>
                            <option value="In Progress" ${status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                            <option value="Resolved" ${status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                            <option value="Closed" ${status === 'Closed' ? 'selected' : ''}>Closed</option>
                            <option value="Cancelled" ${status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                        </select>
                        <button type="button"
                                onclick="views.openRepairFollowup('${escapeHtml(ticketId)}')"
                                class="mt-2 inline-flex items-center gap-1.5 rounded-lg border ${awaitingAdminResponse ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'} px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide transition">
                            <i class="fa-solid fa-comments"></i>
                            Conversation${followupCount ? ` (${followupCount})` : ''}
                        </button>
                        ${awaitingAdminResponse ? `<p class="mt-1 text-[10px] font-semibold text-amber-700">New follow-up from ${escapeHtml(requester || 'User')}</p>` : ''}
                    </td>
                    <td class="hidden w-[11%] px-4 py-4 lg:table-cell">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Requester</p>
                        <p class="mt-1 break-words text-xs leading-5 text-slate-600">${escapeHtml(requester)}</p>
                    </td>
                    <td class="w-[10%] px-3 py-4 text-center">
                        <button type="button"
                                title="Permanently delete ${escapeHtml(ticketId)}"
                                onclick="views.permanentlyDeleteRepairRecord('${escapeHtml(ticketId)}',this)"
                                class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:border-red-300 hover:bg-red-100 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-200">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                        <p class="mt-1 text-[9px] font-bold uppercase tracking-wide text-red-500">Delete</p>
                    </td>
                </tr>
            `;
        }).join('');
        const pageTitle = followupIds ? 'Repair History Follow-Ups' : filterAssetId
            ? `Repair History: ${escapeHtml(filterAssetId)}`
            : 'Consolidated Repair History';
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
                        eyebrow: 'ADMIN WORKSPACE',
                        title: pageTitle,
                        description: filterAssetId
                            ? 'Showing lifecycle records for this asset.'
                            : 'Review the full repair lifecycle, amounts, requesters and workflow status across registered assets.',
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
                        <p class="text-[10px] font-bold uppercase tracking-wide text-amber-600">Active</p>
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
                                        onclick="router.load('repair_history')"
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
                                    <th class="w-[46%] px-5 py-3.5">Repair Record</th>
                                    <th class="w-[16%] px-4 py-3.5">Amount</th>
                                    <th class="w-[17%] px-4 py-3.5">Status</th>
                                    <th class="hidden w-[11%] px-4 py-3.5 lg:table-cell">Requester</th>
                                    <th class="w-[10%] px-3 py-3.5 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody id="repair-history-table-body">
                                ${rows || `
                                    <tr>
                                        <td colspan="5" class="p-8">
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
                                    <td colspan="5" class="p-8">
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
        void this._hydrateRepairHistoryAssetRegistry(allHistory, filter);
        if (document.getElementById('repair-followup-modal')) void this._syncOpenRepairFollowup(true);
    },
    _removeGpmpEditorUser(container){
        if(!container)return false;
        let removed=false;
        container.querySelectorAll('[data-maintenance-editor-wrap="true"],[data-maintenance-editor-input="true"]').forEach(node=>{
            const target=node.matches('[data-maintenance-editor-wrap="true"]')?node:node.closest('[data-maintenance-editor-wrap="true"]')||node;
            if(target?.isConnected){target.remove();removed=true;}
        });
        return removed;
    },
    _maintenanceEditorName(formType){
        const key='itsm.maintenance.editor.'+String(formType||'general');
        let saved='';
        try{saved=String(localStorage.getItem(key)||'').trim();}catch(error){}
        return saved||String(window.currentUser?.name||window.currentUser?.fullName||window.currentUser?.displayName||'').trim();
    },
    _setMaintenanceEditorName(input,formType){
        const name=String(input?.value||'').trim(),key='itsm.maintenance.editor.'+String(formType||'general');
        try{name?localStorage.setItem(key,name):localStorage.removeItem(key);}catch(error){}
        window.__maintenanceEditorName=name;
        window.__maintenanceEditorForm=String(formType||'');
    },
    _ensureMaintenanceEditorInput(container,formType){
        if(!container)return false;
        const normalized=String(formType||'').trim();
        if(normalized==='monthly_pm'||normalized==='gpmp_master_record'){
            this._removeGpmpEditorUser(container);
            return false;
        }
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
            const selected=String(document.getElementById(selectorId)?.value||'').trim();
            if(selected==='monthly_pm'){
                this._removeGpmpEditorUser(container);
                return;
            }
            this._ensureMaintenanceEditorInput(container,selected);
        };
        this._maintenanceEditorObserver=new MutationObserver(()=>requestAnimationFrame(apply));
        this._maintenanceEditorObserver.observe(container,{childList:true,subtree:true});
        requestAnimationFrame(apply);
    },
    /* Maintenance */

    _gpmpMonitoringState: {
        year: new Date().getFullYear(),
        month: new Date().getMonth(),
        plan: 'daily_it',
        detail: null
    },
    _gpmpMonitoringMonthLabels: ['JAN.','FEB.','MAR.','APR.','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'],
    _gpmpMonitoringEscape(value){
        return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
    },
    _gpmpMonitoringNormalizeFrequency(value){
        const raw=String(value||'').trim().toUpperCase();
        const aliases={DAILY:'D',WEEKLY:'W',MONTHLY:'M',QUARTERLY:'Q','SEMI-ANNUAL':'S',SEMIANNUAL:'S',ANNUAL:'A'};
        return aliases[raw]||raw;
    },
    _gpmpMonitoringFrequencyLabel(value){
        return ({D:'Daily',W:'Weekly',M:'Monthly',Q:'Quarterly',S:'Semi-Annual',A:'Annual'})[String(value||'').toUpperCase()]||String(value||'');
    },
    _gpmpMonitoringCheckFrequencies(checks){
        const source=checks&&typeof checks==='object'?checks:{};
        return ['D','W','M','Q','S','A'].filter(freq=>{
            const key=freq.toLowerCase();
            return Object.prototype.hasOwnProperty.call(source,key) ||
                Object.prototype.hasOwnProperty.call(source,freq);
        });
    },
    _gpmpMonitoringFlattenArticles(source,defaultArticle,defaultFrequencies=[]){
        const articles=Array.isArray(source?.articles)?source.articles:[];
        const rows=[];
        articles.forEach((article,articleIndex)=>{
            const articleRows=Array.isArray(article?.rows)?article.rows:[];
            articleRows.forEach((row,rowIndex)=>{
                const checks=row?.checks||{};
                const inferred=this._gpmpMonitoringCheckFrequencies(checks);
                rows.push({
                    id:String(row?.id||`${articleIndex}-${rowIndex}`).trim(),
                    rowKey:String(row?.rowKey||row?.id||'').trim(),
                    article:String(article?.article||defaultArticle||source?.article||'').trim(),
                    component:String(row?.component||'').trim(),
                    specific:String(row?.specific||'').trim(),
                    task:String(row?.task??row?.text??'').trim(),
                    frequencies:inferred.length?inferred:[...defaultFrequencies],
                    checks
                });
            });
        });
        return rows;
    },
    _gpmpMonitoringPlanCatalog(){
        const plans=[];
        const add=(plan)=>plans.push(plan);
        const safe=(fn,fallback=null)=>{try{return fn()||fallback;}catch(error){console.warn('GPMP monitoring source unavailable:',error);return fallback;}};
        const taskRows=(source,frequency,periods,legacyTask)=>
            (Array.isArray(source.tasks)?source.tasks:[legacyTask])
                .filter(task=>!task?.deleted&&!task?.__deleted&&String(task?.text||'').trim())
                .map(task=>({
                    id:task.id,article:source.article,component:task.component,task:task.text,
                    frequencies:[frequency],checks:{[frequency]:task[periods]}
                }));

        const housekeeping=safe(()=>window.housekeepingScheduleShared?.getGpmpArticleDefinition?.(),{rows:[]});
        const hkRows=housekeeping.rows.map(row=>({
            ...row,article:housekeeping.article,
            frequencies:this._gpmpMonitoringCheckFrequencies(row.checks)
        }));
        add({
            key:'housekeeping_pm',name:'Housekeeping',title:'HOUSEKEEPING GPMP MONITORING',
            category:'Housekeeping & Sanitation',icon:'fa-broom',tone:'emerald',templateType:'mixed',
            formType:housekeeping.formType,sourceYear:housekeeping.year,rows:hkRows
        });

        const waste=safe(()=>window.WasteDisposalSchedule?.getGpmpArticleDefinition?.(),{});
        add({
            key:'waste_disposal_pm',name:'Waste Disposal',title:'WASTE DISPOSAL GPMP MONITORING',
            category:'Housekeeping & Sanitation',icon:'fa-trash-can',tone:'emerald',templateType:'weekly_only',
            formType:waste.formType,sourceYear:waste.year,
            yearGrid:'W',rows:taskRows(waste,'W','weeks',{id:'waste_task_0001',text:waste.task,weeks:waste.weeks})
        });

        const building=safe(()=>window.BuildingGroundsSchedule?.getGpmpArticleDefinition?.(),{groups:[]});
        const buildingRows=[];
        (Array.isArray(building?.groups)?building.groups:[]).forEach((group,groupIndex)=>{
            const freq=['D','W','M'][groupIndex]||'';
            (Array.isArray(group?.rows)?group.rows:[]).forEach((row,rowIndex)=>{
                buildingRows.push({
                    id:`building-${groupIndex}-${row.rowIndex??rowIndex}`,
                    rowId:row.rowId||row.id,
                    article:building?.article||'BUILDING AND GROUNDS',
                    component:String(row?.component||'').trim(),
                    task:String(row?.task||row?.text||'').trim(),
                    frequencies:freq?[freq]:[]
                });
            });
        });
        add({
            key:'building_grounds_pm',name:'Building & Grounds',title:'BUILDING & GROUNDS GPMP MONITORING',
            category:'Facilities, Building & Plumbing',icon:'fa-building',tone:'blue',templateType:'daily_weekly_monthly',
            formType:building.formType,sourceYear:building.year,yearGrid:'W',sharedFrequency:'M',rows:buildingRows
        });

        const plumbing=safe(()=>window.plumbingScheduleShared?.getGpmpArticleDefinition?.(),{weeklyRows:[],monthlyRows:[]});
        const plumbingRows=[];
        (Array.isArray(plumbing?.weeklyRows)?plumbing.weeklyRows:[]).forEach((row,index)=>plumbingRows.push({
            id:`plumbing-w-${row.rowIndex??index}`,rowKey:row.rowIndex,article:row.article||plumbing.article,
            task:row.task,frequencies:['W'],checks:{w:row.statuses}
        }));
        (Array.isArray(plumbing?.monthlyRows)?plumbing.monthlyRows:[]).forEach((row,index)=>plumbingRows.push({
            id:`plumbing-m-${row.rowIndex??index}`,rowKey:row.rowIndex,article:row.article||plumbing.article,
            task:row.task,frequencies:['M'],checks:{m:row.statuses}
        }));
        add({
            key:'plumbing_pm',name:'Plumbing',title:'PLUMBING GPMP MONITORING',
            category:'Facilities, Building & Plumbing',icon:'fa-faucet-drip',tone:'blue',templateType:'weekly_monthly',
            formType:plumbing.formType,sourceYear:plumbing.year,
            weeklyLabels:plumbing.weeklyLabels,monthlyLabels:plumbing.monthlyLabels,rows:plumbingRows
        });

        const lighting=safe(()=>window.lightingScheduleShared?.getGpmpArticleDefinition?.(),{rows:[]});
        const lightingRows=(Array.isArray(lighting?.rows)?lighting.rows:[]).map((row,index)=>{
            const inferred=this._gpmpMonitoringCheckFrequencies(row?.checks);
            return {
                id:`lighting-${row.rowIndex??index}`,rowId:row.rowId,article:lighting.article,
                component:String(row?.component||'').trim(),task:String(row?.task||'').trim(),
                frequencies:inferred.length?inferred:['M'],checks:row?.checks||{}
            };
        });
        add({
            key:'lighting_pm',name:'Lighting',title:'LIGHTING SYSTEM GPMP MONITORING',
            category:'Electrical, Lighting & Air-Conditioning',icon:'fa-lightbulb',tone:'amber',templateType:'mixed',
            formType:lighting.formType,sourceYear:lighting.year,oneCheckPerFrequency:true,rows:lightingRows
        });

        const aircon=safe(()=>window.airconScheduleShared?.getGpmpArticleDefinition?.(),{weeklyRows:[],quarterlyRows:[]});
        const airconRows=[];
        (Array.isArray(aircon?.weeklyRows)?aircon.weeklyRows:[]).forEach((row,index)=>airconRows.push({
            id:`aircon-w-${row.rowIndex??index}`,rowId:row.rowId,article:aircon.article,
            component:row.component,task:row.task,frequencies:['W'],checks:{w:row.weeks}
        }));
        (Array.isArray(aircon?.quarterlyRows)?aircon.quarterlyRows:[]).forEach((row,index)=>airconRows.push({
            id:`aircon-q-${row.rowIndex??index}`,rowId:row.rowId,article:aircon.article,
            component:row.component,task:row.task,frequencies:['Q'],checks:{q:row.quarters}
        }));
        add({
            key:'aircon_pm',name:'Air Conditioning',title:'AIR-CONDITIONING GPMP MONITORING',
            category:'Electrical, Lighting & Air-Conditioning',icon:'fa-wind',tone:'amber',templateType:'weekly_quarterly',
            formType:aircon.formType,sourceYear:aircon.year,yearGrid:'W',rows:airconRows
        });

        const biometric=safe(()=>window.BiometricSchedule?.getGpmpArticleDefinition?.(),{});
        add({
            key:'biometric_pm',name:'Biometric',title:'BIOMETRIC GPMP MONITORING',
            category:'IT Monitoring & Biometrics',icon:'fa-fingerprint',tone:'violet',templateType:'daily_only',
            formType:biometric.formType,sourceYear:biometric.year,
            yearGrid:'D',rows:taskRows(biometric,'D','dates',{id:'biometric_task_0001',text:biometric.daily?.task,dates:biometric.daily?.dates})
        });

        const weeklyIt=safe(()=>window.weeklyMonitoringAdmin?.getGpmpArticleDefinition?.({separateComponents:true}),{articles:[]});
        add({
            key:'weekly_it',name:'Weekly IT',title:'IT EQUIPMENT MAINTENANCE MONITORING (WEEKLY)',
            category:'IT Monitoring & Biometrics',icon:'fa-calendar-week',tone:'violet',templateType:'mixed',
            rows:this._gpmpMonitoringFlattenArticles(weeklyIt,'IT / EQUIPMENT',['D','W','M','Q','S','A'])
        });

        const dailyIt=safe(()=>window.itEquipmentDailyShared?.getGpmpArticleDefinition?.(),{articles:[]});
        add({
            key:'daily_it',name:'IT Daily',title:'IT EQUIPMENT MAINTENANCE MONITORING (DAILY)',
            category:'IT Monitoring & Biometrics',icon:'fa-calendar-day',tone:'violet',templateType:'daily_only',
            rows:this._gpmpMonitoringFlattenArticles(dailyIt,'IT / EQUIPMENT',['D','W','M','Q','S','A'])
        });

        const monthlyIt=safe(()=>window.itEquipmentMonthlyShared?.getGpmpArticleDefinition?.(),{articles:[]});
        add({
            key:'monthly_it',name:'IT Monthly',title:'IT EQUIPMENT MAINTENANCE MONITORING (MONTHLY)',
            category:'IT Monitoring & Biometrics',icon:'fa-calendar-days',tone:'violet',templateType:'monthly_only',
            rows:this._gpmpMonitoringFlattenArticles(monthlyIt,'IT / EQUIPMENT',['D','W','M','Q','S','A'])
        });

        const annualIt=safe(()=>window.itEquipmentAnnualShared?.getGpmpArticleDefinition?.(),{articles:[]});
        add({
            key:'annual_it',name:'IT Annual',title:'IT EQUIPMENT MAINTENANCE MONITORING (ANNUAL)',
            category:'IT Monitoring & Biometrics',icon:'fa-calendar-check',tone:'violet',templateType:'annual_only',
            rows:this._gpmpMonitoringFlattenArticles(annualIt,'IT / EQUIPMENT',['D','W','M','Q','S','A'])
        });

        const vehicle=safe(()=>window.vehicleScheduleShared?.getGpmpArticleDefinition?.(),{rows:[]});
        const vehicleRows=(Array.isArray(vehicle?.rows)?vehicle.rows:[]).map((row,index)=>{
            const inferred=this._gpmpMonitoringCheckFrequencies(row?.checks);
            return {
                id:`vehicle-${row.rowIndex??index}`,rowId:row.rowId,article:vehicle.article,
                component:String(row?.component||'').trim(),task:String(row?.task||'').trim(),
                frequencies:inferred.length?inferred:['M'],checks:row?.checks||{}
            };
        });
        add({
            key:'vehicle_pm',name:'Vehicle',title:'VEHICLE GPMP MONITORING',
            category:'Transport & Power',icon:'fa-car',tone:'slate',templateType:'mixed',
            formType:vehicle.formType,sourceYear:vehicle.year,oneCheckPerFrequency:true,rows:vehicleRows
        });

        const generator=safe(()=>window.generatorScheduleShared?.getGpmpArticleDefinition?.(),{rows:[]});
        const generatorRows=(Array.isArray(generator?.rows)?generator.rows:[]).map((row,index)=>({
            id:`generator-${row.rowIndex??index}`,article:generator.article,
            component:row.component,task:row.task,frequencies:['Q'],checks:{q:generator.quarters}
        }));
        add({
            key:'generator_pm',name:'Generator',title:'GENERATOR GPMP MONITORING',
            category:'Transport & Power',icon:'fa-bolt',tone:'slate',templateType:'quarterly_only',
            formType:generator.formType,sourceYear:generator.year,sharedFrequency:'Q',rows:generatorRows
        });

        return plans;
    },
    _gpmpMonitoringCurrentPlan(){
        const plans=this._gpmpMonitoringPlanCatalog();
        return plans.find(plan=>plan.key===this._gpmpMonitoringState.plan)||plans[0];
    },
    _gpmpMonitoringToday(){
        const now=new Date();
        return this._gpmpDailyDateIso(now.getFullYear(),now.getMonth(),now.getDate());
    },
    _gpmpMonitorFrequencySchedule(frequency,year,month,plan=null){
        const f=String(frequency||'').toUpperCase();
        if(plan?.oneCheckPerFrequency)return [{key:String(year),label:`CY ${year}`,sub:this._gpmpMonitoringFrequencyLabel(f)}];
        if(plan?.key==='plumbing_pm'){
            const labels=f==='W'?plan.weeklyLabels:plan.monthlyLabels;
            return this._gpmpMonitoringMonthLabels.map((label,i)=>({key:String(i+1),label,sub:labels?.[i]||''}));
        }
        if(plan?.key==='housekeeping_pm'){
            const today=this._gpmpMonitoringToday();
            const date=this._gpmpDailyDateIso(year,month,1);
            const scope=`${today}:${date}`;
            if(this._gpmpHousekeepingCalendar?.scope!==scope){
                this._gpmpHousekeepingCalendar={scope,periods:new Map()};
            }
            const periods=this._gpmpHousekeepingCalendar.periods;
            if(!periods.has(f)){
                periods.set(f,(window.housekeepingScheduleShared?.getFrequencyPeriods?.(f.toLowerCase(),date)||[])
                    .map(({key,short,sub,locked,dueKey})=>({key,label:short,sub,locked,due:dueKey<=today})));
            }
            return periods.get(f);
        }
        if(f==='D'){
            const days=new Date(year,month+1,0).getDate();
            return Array.from({length:days},(_,i)=>{
                const day=i+1,date=new Date(year,month,day),dow=date.getDay();
                return {key:String(day),label:`${day}`,sub:date.toLocaleDateString('en-PH',{weekday:'short'}),locked:dow===0||dow===5||dow===6};
            });
        }
        if(f==='W'){
            const days=new Date(year,month+1,0).getDate();
            return ['W1','W2','W3','W4','W5'].map((x,i)=>({
                key:String(i+1),label:x,sub:`${i*7+1}–${Math.min(days,i*7+7)}`,locked:(i*7+1)>days
            }));
        }
        if(f==='M')return this._gpmpMonitoringMonthLabels.map((x,i)=>({key:String(i+1),label:x,sub:''}));
        if(f==='Q')return ['Q1','Q2','Q3','Q4'].map((x,i)=>({key:String(i+1),label:x,sub:['JAN–MAR','APR–JUN','JUL–SEP','OCT–DEC'][i]}));
        if(f==='S')return [{key:'1',label:'H1',sub:'JAN–JUN'},{key:'2',label:'H2',sub:'JUL–DEC'}];
        return [{key:String(year),label:`CY ${year}`,sub:'Annual'}];
    },
    _gpmpMonitoringDatabase:{year:0,records:[],loadedAt:0,loading:false,error:'',source:''},
    /*
     * Daily IT records are intentionally kept in a separate cache.
     * The broader yearly GPMP refresh must never overwrite or erase the
     * exact dated Daily records loaded from Maintenance_Forms.
     */
    _gpmpDailyDatabase:{
        year:0,
        month:-1,
        recordsByPeriod:{},
        loadedAt:0,
        loading:false,
        error:''
    },
    _gpmpMonitoringItPlanMap:Object.freeze({
        daily_it:'it_daily_monitoring',
        weekly_it:'weekly_monitoring',
        monthly_it:'it_monthly_checklist',
        annual_it:'it_annual_monitoring'
    }),
    _gpmpMonitoringNormalizeStatus(value){
        if(value===true)return 'checked';
        if(value===false||value===null||value===undefined)return '';
        const normalized=String(value).trim().toLowerCase();
        if(['checked','check','✓','yes','done','true'].includes(normalized))return 'checked';
        if(['x','no','not inspected','not monitored','not accomplished'].includes(normalized))return 'x';
        return '';
    },
    _gpmpMonitoringItFormType(plan){
        return this._gpmpMonitoringItPlanMap[String(plan?.key||'').trim()]||'';
    },
    _gpmpMonitoringIsItPlan(plan){
        return Boolean(this._gpmpMonitoringItFormType(plan));
    },
    _gpmpDailyDateIso(year,month,day){
        return `${String(year).padStart(4,'0')}-${String(Number(month)+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    },
    _gpmpMonitoringCalendar:null,
    _gpmpMonitoringItCalendar(plan,frequency,year,month){
        const code=frequency.toLowerCase();
        const today=this._gpmpMonitoringToday();
        const scope=[plan.key,year,month,today].join(':');
        if(this._gpmpMonitoringCalendar?.scope!==scope){
            this._gpmpMonitoringCalendar={scope,periods:new Map()};
        }
        const periods=this._gpmpMonitoringCalendar.periods;
        if(!periods.has(code)){
            const date = this._gpmpDailyDateIso(year, month, 1);
            const items = window.maintenanceCloud.getITPlanFrequencyItems(code, date, {
                periodEnd: plan.key === 'weekly_it'
            }).map(item => ({ ...item, short: item.label, sub: item.subLabel }));
            periods.set(code,items);
        }
        return periods.get(code);
    },
    _gpmpMonitoringWeeklyPeriods(year,month){
        const firstMonday=1+(8-new Date(year,month,1).getDay())%7;
        const days=new Date(year,month+1,0).getDate();
        const periods=[];
        for(let day=firstMonday;day<=days;day+=7){
            periods.push(this._gpmpDailyDateIso(year,month,day));
        }
        return periods;
    },
    _gpmpMonitoringChecklistDate(plan,year,month){
        const start=this._gpmpDailyDateIso(year,month,1);
        if(plan.key==='monthly_it')return start;
        if(plan.key==='annual_it')return this._gpmpDailyDateIso(year,0,1);

        const now=new Date();
        const today=this._gpmpDailyDateIso(now.getFullYear(),now.getMonth(),now.getDate());
        if(plan.key==='weekly_it'){
            const selected=this._gpmpMonitoringState.checklistDate;
            const weeks=this._gpmpMonitoringWeeklyPeriods(year,month);
            return weeks.includes(selected)?selected:weeks.filter(date=>date<=today).at(-1)||weeks[0];
        }
        const end=this._gpmpDailyDateIso(year,month,new Date(year,month+1,0).getDate());
        return today<start?start:today>end?end:today;
    },
    _gpmpMonitoringPeriodKey(frequency,year,month,slotIndex){
        const f=String(frequency||'').toUpperCase();
        if(f==='D')return this._gpmpDailyDateIso(year,month,Number(slotIndex)+1);
        if(f==='W')return `${year}-${String(Number(month)+1).padStart(2,'0')}-W${Number(slotIndex)+1}`;
        if(f==='M')return `${year}-M${String(Number(slotIndex)+1).padStart(2,'0')}`;
        if(f==='Q')return `${year}-Q${Number(slotIndex)+1}`;
        if(f==='S')return `${year}-S${Number(slotIndex)+1}`;
        if(f==='A')return `${year}-CY`;
        return '';
    },
    _gpmpMonitoringRecordData(record){
        const raw=record?.data??record?.formData??record?.form_data??{};
        if(raw?.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))return raw.data;
        return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    },
    _gpmpDailyDatabaseRecord(period){
        const value=String(period||'').trim();
        if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
        const cache=this._gpmpDailyDatabase||{};
        const record=cache.recordsByPeriod?.[value];
        return record&&typeof record==='object'?record:null;
    },
    _gpmpMonitoringResolveDailyRowKey(row){
        const direct=String(row?.rowKey||'').trim();
        if(direct)return direct;

        const id=String(row?.id||'').trim();
        if(/^daily:\d+:\d+:\d+:\d+$/.test(id))return id;

        /*
         * Compatibility resolver:
         * Rebuild the Daily task definition and match by stable task metadata.
         * This covers deployments where an older GPMP flattening pass omitted
         * rowKey even though the User Daily form saved using rowKey.
         */
        try{
            const source=window.itEquipmentDailyShared?.getDefaultGpmpArticleDefinition?.()
                ||window.itEquipmentDailyShared?.getGpmpArticleDefinition?.();
            const articles=Array.isArray(source?.articles)?source.articles:[];
            const targetComponent=String(row?.component||'').trim();
            const targetSpecific=String(row?.specific||'').trim();
            const targetTask=String(row?.task||row?.text||'').trim();

            for(const article of articles){
                for(const candidate of (Array.isArray(article?.rows)?article.rows:[])){
                    if(
                        String(candidate?.component||'').trim()===targetComponent &&
                        String(candidate?.specific||'').trim()===targetSpecific &&
                        String(candidate?.task||candidate?.text||'').trim()===targetTask
                    ){
                        const key=String(candidate?.rowKey||candidate?.id||'').trim();
                        if(key)return key;
                    }
                }
            }
        }catch(error){
            console.warn('GPMP Daily rowKey compatibility lookup failed:',error);
        }
        return '';
    },
    _gpmpMonitoringItHistory(plan, year, month) {
        const cache=this._gpmpMonitoringDatabase;
        const formType=this._gpmpMonitoringItFormType(plan);
        const dailyRecords = plan.key === 'daily_it' && this._gpmpDailyDatabase.year === year &&
            this._gpmpDailyDatabase.month === month ? this._gpmpDailyDatabase.recordsByPeriod : null;
        const key=[formType,year,month].join(':');
        const previous=cache.longFrequencyHistory;
        if(previous?.key===key && previous.dailyRecords===dailyRecords && previous.records===cache.records){
            return previous.frequencies;
        }

        const cloud=window.maintenanceCloud;
        const records=cache.records.filter(record=>(record.formType||record.form_type)===formType)
            .concat(Object.values(dailyRecords || {}));
        const frequencies=cloud.getITPlanOccurrences(records,this._gpmpDailyDateIso(year,month,1).slice(0,7));
        cache.longFrequencyHistory={key,dailyRecords,records:cache.records,frequencies};
        return frequencies;
    },
    _gpmpMonitoringStatusForOccurrence(taskIndex,frequency,slotIndex,plan=null,locked=false,month=this._gpmpMonitoringState.month){
        if(locked)return 'locked';
        const currentPlan=plan||this._gpmpMonitoringCurrentPlan();
        const row=currentPlan?.rows?.[taskIndex];
        if(!row)return '';
        const f=String(frequency||'').toUpperCase();
        if(this._gpmpMonitoringLinkedPlanLoading(currentPlan))return 'loading';
        if(this._gpmpMonitoringIsItPlan(currentPlan)){
            const {year,month}=this._gpmpMonitoringState;
            const daily=currentPlan.key==='daily_it';
            const shortCycle=f==='D'||f==='W';
            const dailyMonth=daily&&shortCycle;
            const cache=dailyMonth?this._gpmpDailyDatabase:this._gpmpMonitoringDatabase;
            if(cache.year!==year||(dailyMonth&&cache.month!==month)||cache.loading||cache.error)return 'loading';

            const item=this._gpmpMonitoringItCalendar(currentPlan,f,year,month)[slotIndex];
            if(!item||item.locked)return 'locked';
            const rowKey=this._gpmpMonitoringOverrideRowKey(currentPlan,row);
            const period=daily&&f==='D'?item.key:this._gpmpMonitoringChecklistDate(currentPlan,year,month);
            const pending = api.pendingMaintenanceOccurrences(this._gpmpMonitoringItFormType(currentPlan), period).findLast(change =>
                change.rowKey === rowKey && change.frequency === f.toLowerCase() && change.periodKey === item.key);
            if (pending) return pending.status;
            const history = this._gpmpMonitoringItHistory(currentPlan, year, month);
            const status = history?.[rowKey]?.[f.toLowerCase()]?.[item.key];
            if (status !== undefined) return this._gpmpMonitoringNormalizeStatus(status) || 'blank';
            if (daily && f === 'D') return this._gpmpMonitoringFindItRecord(currentPlan, period) ? 'blank' : 'no_record';
            return '';
        }
        if(currentPlan?.key==='building_grounds_pm'){
            return this._gpmpBuildingGroundsStatusForOccurrence(
                row,
                f,
                slotIndex,
                month
            );
        }

        const checks=row?.checks&&typeof row.checks==='object'?row.checks:{};
        const raw=checks[f.toLowerCase()]??checks[f];
        const {year}=this._gpmpMonitoringState;
        if(currentPlan.yearGrid===f)return this._gpmpMonitoringNormalizeStatus(raw?.[month]?.[slotIndex]);
        if(Array.isArray(raw))return this._gpmpMonitoringNormalizeStatus(raw[slotIndex]);
        if(currentPlan.oneCheckPerFrequency)return this._gpmpMonitoringNormalizeStatus(raw);
        if(raw&&typeof raw==='object'){
            const key=this._gpmpMonitoringPeriodKey(f,year,month,slotIndex);
            return this._gpmpMonitoringNormalizeStatus(raw[key]);
        }
        if(f==='A')return this._gpmpMonitoringNormalizeStatus(raw);
        return '';
    },
    async refreshGpmpDailyMonthFromDatabase(options={}){
        const year=Number(options.year||this._gpmpMonitoringState.year)||new Date().getFullYear();
        const month=Number(options.month===undefined?this._gpmpMonitoringState.month:options.month);
        if(!Number.isInteger(month)||month<0||month>11)return false;
        const monthKey=`${year}-${String(month+1).padStart(2,'0')}`;
        const requestToken=Symbol(monthKey);

        const current=this._gpmpDailyDatabase;
        const pendingRecords=current.loading&&current.year===year&&current.month===month
            ?current.recordsByPeriod:{};
        this._gpmpDailyDatabase={
            year,
            month,
            recordsByPeriod:pendingRecords,
            loadedAt:0,
            loading:true,
            error:'',
            requestToken
        };
        this._refreshGpmpMonitoringPage();

        try{
            const cloud=typeof maintenanceCloud!=='undefined'?maintenanceCloud:(typeof window!=='undefined'?window.maintenanceCloud:null);
            let result=null;
            if(cloud&&typeof cloud.getMonthRecords==='function'){
                result=await cloud.getMonthRecords('it_daily_monitoring',monthKey,{role:'shared',force:true,silent:true});
            }else{
                const getter=typeof api!=='undefined'&&typeof api.getSilent==='function'
                    ?api.getSilent.bind(api)
                    :(typeof api!=='undefined'&&typeof api.get==='function'?api.get.bind(api):null);
                if(!getter)throw new Error('ITSM API bridge is unavailable.');
                result=await getter('getMaintenanceForms',
                    `&formType=${encodeURIComponent('it_daily_monitoring')}`+
                    `&role=${encodeURIComponent('shared')}`+
                    `&periodPrefix=${encodeURIComponent(monthKey+'-')}`+
                    `&fresh=1&_=${Date.now()}`);
            }
            if(!result?.success)throw new Error(result?.error||result?.message||'Daily Maintenance_Forms records could not be loaded.');
            if(this._gpmpDailyDatabase?.requestToken!==requestToken)return false;

            const recordsByPeriod={};
            const records=Array.isArray(result.records)?result.records:[];
            for(const record of [...records,...Object.values(pendingRecords)]){
                const formType=String(record?.formType||record?.form_type||'').trim();
                const role=String(record?.role||'shared').trim().toLowerCase();
                const period=String(record?.period||'').trim();
                if(formType!=='it_daily_monitoring'||role!=='shared'||!period.startsWith(monthKey+'-'))continue;
                const previous=recordsByPeriod[period];
                const oldStamp=String(previous?.lastUpdated||previous?.last_updated||'');
                const newStamp=String(record?.lastUpdated||record?.last_updated||'');
                if(!previous||newStamp>=oldStamp)recordsByPeriod[period]=record;
            }

            this._gpmpDailyDatabase={year,month,recordsByPeriod,loadedAt:Date.now(),loading:false,error:'',requestToken:''};
            console.info('[GPMP Daily] Authoritative month synchronized',{month:monthKey,total:Object.keys(recordsByPeriod).length,periods:Object.keys(recordsByPeriod).sort(),source:'Maintenance_Forms'});
            this._refreshGpmpMonitoringPage();
            return true;
        }catch(error){
            if(this._gpmpDailyDatabase?.requestToken!==requestToken)return false;
            console.error('GPMP Daily month database refresh failed:',error);
            this._gpmpDailyDatabase={year,month,recordsByPeriod:{},loadedAt:0,loading:false,error:error?.message||String(error),requestToken:''};
            this._refreshGpmpMonitoringPage();
            return false;
        }
    },
    _gpmpBuildingGroundsExtractState(record){
        const raw=record?.data;
        if(
            raw?.data &&
            typeof raw.data==='object' &&
            !Array.isArray(raw.data)
        ){
            return raw.data;
        }
        return (
            raw &&
            typeof raw==='object' &&
            !Array.isArray(raw)
        ) ? raw : null;
    },

    _gpmpBuildingGroundsIsUsableState(value){
        if(!value||typeof value!=='object'||Array.isArray(value))return false;
        if(!Array.isArray(value.groups)||value.groups.length<3)return false;

        const daily=value.groups?.[0];
        const weekly=value.groups?.[1];
        const monthly=value.groups?.[2];

        return Boolean(
            Array.isArray(daily?.rows) &&
            Array.isArray(weekly?.rows) &&
            Array.isArray(monthly?.rows)
        );
    },

    _gpmpBuildingGroundsClone(value){
        if(value===undefined)return undefined;
        return JSON.parse(JSON.stringify(value));
    },

    _gpmpBuildingGroundsMergeState(base,incoming){
        if(incoming===undefined)return this._gpmpBuildingGroundsClone(base);

        if(
            incoming===null ||
            typeof incoming!=='object'
        ){
            return incoming;
        }

        if(Array.isArray(incoming)){
            const baseArray=Array.isArray(base)?base:[];
            const length=Math.max(baseArray.length,incoming.length);
            const output=new Array(length);

            for(let index=0;index<length;index+=1){
                if(Object.prototype.hasOwnProperty.call(incoming,index)){
                    output[index]=this._gpmpBuildingGroundsMergeState(
                        baseArray[index],
                        incoming[index]
                    );
                }else{
                    output[index]=this._gpmpBuildingGroundsClone(
                        baseArray[index]
                    );
                }
            }

            return output;
        }

        const output=
            base &&
            typeof base==='object' &&
            !Array.isArray(base)
                ? this._gpmpBuildingGroundsClone(base)
                : {};

        Object.keys(incoming).forEach(key=>{
            output[key]=this._gpmpBuildingGroundsMergeState(
                output[key],
                incoming[key]
            );
        });

        return output;
    },

    async refreshBuildingGroundsMonitoringFromDatabase(options={}){
        const year=Number(
            options.year||
            this._gpmpMonitoringState?.year
        )||new Date().getFullYear();

        const yearText=String(year);
        const formType='building_grounds_preventive_maintenance';
        const canonicalId=[formType,'shared',yearText].join(':');

        if(!this._gpmpBuildingGroundsDatabase){
            this._gpmpBuildingGroundsDatabase={
                year:0,
                records:[],
                latestRecord:null,
                loadedAt:0,
                loading:false,
                error:'',
                source:''
            };
        }

        if(
            !options.force &&
            Number(this._gpmpBuildingGroundsDatabase.year)===year &&
            this._gpmpBuildingGroundsDatabase.loadedAt &&
            Date.now()-Number(
                this._gpmpBuildingGroundsDatabase.loadedAt
            )<5000
        ){
            return true;
        }

        const requestToken=Symbol(year);
        this._gpmpBuildingGroundsRequestToken=requestToken;
        this._gpmpBuildingGroundsDatabase.loading=true;
        this._gpmpBuildingGroundsDatabase.error='';

        try{
            const getter=
                typeof api!=='undefined' &&
                typeof api.getSilent==='function'
                    ? api.getSilent.bind(api)
                    : (
                        typeof api!=='undefined' &&
                        typeof api.get==='function'
                            ? api.get.bind(api)
                            : null
                    );

            if(!getter){
                throw new Error(
                    'Building & Grounds spreadsheet API is unavailable.'
                );
            }

            /*
             * PASS 117 — BUILDING ONLY
             *
             * Building_Grounds_Monitoring contains:
             *   1) a canonical CY base row, e.g.
             *      building_grounds_preventive_maintenance:shared:2026
             *   2) newer dated / :evt: rows written by later User/Admin saves.
             *
             * Admin must therefore fetch the complete Building record set and
             * reconstruct the newest effective state. Reading only the canonical
             * row misses newer Staff updates; reading only the latest event can
             * be unsafe when the event contains a partial state.
             */
            const result=await getter(
                'getMaintenanceForms',
                [
                    `&formType=${encodeURIComponent(formType)}`,
                    '&role=shared',
                    '&fresh=1',
                    `&_=${Date.now()}`
                ].join('')
            );
            if(this._gpmpBuildingGroundsRequestToken!==requestToken)return false;

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Building & Grounds spreadsheet records could not be loaded.'
                );
            }

            const allRecords=(Array.isArray(result.records)?result.records:[])
                .filter(record=>{
                    const recordForm=String(
                        record?.formType||
                        record?.form_type||
                        ''
                    ).trim();

                    const role=String(
                        record?.role||
                        'shared'
                    ).trim().toLowerCase();

                    const period=String(
                        record?.period||
                        ''
                    ).trim();

                    const recordId=String(
                        record?.recordId||
                        record?.record_id||
                        ''
                    ).trim();

                    return (
                        recordForm===formType &&
                        role==='shared' &&
                        (
                            period===yearText ||
                            period.startsWith(yearText+'-') ||
                            recordId.includes(':shared:'+yearText)
                        )
                    );
                })
                .sort((a,b)=>String(
                    a?.lastUpdated||
                    a?.last_updated||
                    ''
                ).localeCompare(String(
                    b?.lastUpdated||
                    b?.last_updated||
                    ''
                )));

            const canonical=allRecords
                .filter(record=>{
                    const id=String(
                        record?.recordId||
                        record?.record_id||
                        ''
                    ).trim();
                    const period=String(record?.period||'').trim();

                    return (
                        id===canonicalId ||
                        (
                            period===yearText &&
                            !id.includes(':evt:')
                        )
                    );
                })
                .sort((a,b)=>String(
                    b?.lastUpdated||
                    b?.last_updated||
                    ''
                ).localeCompare(String(
                    a?.lastUpdated||
                    a?.last_updated||
                    ''
                )))[0]||null;

            let effectiveState=null;
            let baseUpdated='';
            let sourceRecord=null;
            const applied=[];

            if(canonical){
                const canonicalState=
                    this._gpmpBuildingGroundsExtractState(canonical);

                if(
                    this._gpmpBuildingGroundsIsUsableState(
                        canonicalState
                    )
                ){
                    effectiveState=
                        this._gpmpBuildingGroundsClone(canonicalState);
                    baseUpdated=String(
                        canonical?.lastUpdated||
                        canonical?.last_updated||
                        ''
                    );
                    sourceRecord=canonical;
                    applied.push({
                        type:'canonical',
                        recordId:String(
                            canonical?.recordId||
                            canonical?.record_id||
                            ''
                        ),
                        period:String(canonical?.period||''),
                        lastUpdated:baseUpdated
                    });
                }
            }

            /*
             * Apply only records newer than the selected canonical base.
             * If no canonical row is usable, start with the first usable
             * historical snapshot for the selected CY.
             */
            for(const record of allRecords){
                const stamp=String(
                    record?.lastUpdated||
                    record?.last_updated||
                    ''
                );

                if(baseUpdated && stamp && stamp<baseUpdated){
                    continue;
                }

                if(record===canonical){
                    continue;
                }

                const state=
                    this._gpmpBuildingGroundsExtractState(record);

                if(!state){
                    continue;
                }

                if(
                    this._gpmpBuildingGroundsIsUsableState(state)
                ){
                    /*
                     * Full snapshot: it is already authoritative for every
                     * Building cell at this timestamp, so replace the effective
                     * state instead of preserving stale values.
                     */
                    effectiveState=
                        this._gpmpBuildingGroundsClone(state);
                }else if(effectiveState){
                    /*
                     * Partial event/delta: merge it over the current full state.
                     * Arrays are merged index-by-index so one changed status does
                     * not erase the rest of the yearly worksheet.
                     */
                    effectiveState=
                        this._gpmpBuildingGroundsMergeState(
                            effectiveState,
                            state
                        );
                }else{
                    continue;
                }

                sourceRecord=record;
                applied.push({
                    type:String(
                        record?.recordId||
                        record?.record_id||
                        ''
                    ).includes(':evt:')
                        ?'event'
                        :'dated',
                    recordId:String(
                        record?.recordId||
                        record?.record_id||
                        ''
                    ),
                    period:String(record?.period||''),
                    lastUpdated:stamp
                });
            }

            if(!effectiveState){
                throw new Error(
                    `No usable Building & Grounds Form_Data was found for CY ${yearText}.`
                );
            }

            const effectiveRecord={
                recordId:String(
                    sourceRecord?.recordId||
                    sourceRecord?.record_id||
                    canonicalId
                ),
                formType,
                formName:String(
                    sourceRecord?.formName||
                    sourceRecord?.form_name||
                    canonical?.formName||
                    canonical?.form_name||
                    'Building & Grounds Preventive Maintenance Schedule'
                ),
                role:'shared',
                period:yearText,
                sourcePeriod:String(
                    sourceRecord?.period||
                    canonical?.period||
                    yearText
                ),
                savedBy:String(
                    sourceRecord?.savedBy||
                    sourceRecord?.saved_by||
                    canonical?.savedBy||
                    canonical?.saved_by||
                    ''
                ),
                savedByRole:String(
                    sourceRecord?.savedByRole||
                    sourceRecord?.saved_by_role||
                    canonical?.savedByRole||
                    canonical?.saved_by_role||
                    ''
                ),
                lastUpdated:String(
                    sourceRecord?.lastUpdated||
                    sourceRecord?.last_updated||
                    canonical?.lastUpdated||
                    canonical?.last_updated||
                    ''
                ),
                data:effectiveState
            };

            this._gpmpBuildingGroundsDatabase={
                year,
                records:allRecords,
                latestRecord:effectiveRecord,
                loadedAt:Date.now(),
                loading:false,
                error:'',
                source:'Building_Grounds_Monitoring via getMaintenanceForms',
                appliedRecords:applied
            };

            console.info(
                '[GPMP Monitoring] Building spreadsheet state reconstructed',
                {
                    year,
                    totalRecords:allRecords.length,
                    canonicalRecordId:String(
                        canonical?.recordId||
                        canonical?.record_id||
                        ''
                    ),
                    effectiveSourceRecordId:
                        effectiveRecord.recordId,
                    effectiveSourcePeriod:
                        effectiveRecord.sourcePeriod,
                    lastUpdated:
                        effectiveRecord.lastUpdated,
                    appliedRecordCount:
                        applied.length,
                    appliedRecords:
                        applied
                }
            );

            /*
             * If Building GPMP is currently visible, redraw from the freshly
             * reconstructed spreadsheet state immediately.
             */
            if(
                String(
                    this._gpmpMonitoringState?.plan||
                    ''
                )==='building_grounds_pm' &&
                typeof this._refreshGpmpMonitoringPage==='function'
            ){
                this._refreshGpmpMonitoringPage();
            }

            return true;
        }catch(error){
            if(this._gpmpBuildingGroundsRequestToken!==requestToken)return false;
            console.error(
                'Building & Grounds spreadsheet reconstruction failed:',
                error
            );

            this._gpmpBuildingGroundsDatabase={
                year,
                records:[],
                latestRecord:null,
                loadedAt:0,
                loading:false,
                error:error?.message||String(error),
                source:''
            };

            if(
                String(
                    this._gpmpMonitoringState?.plan||
                    ''
                )==='building_grounds_pm' &&
                typeof this._refreshGpmpMonitoringPage==='function'
            ){
                this._refreshGpmpMonitoringPage();
            }

            return false;
        }
    },

    _gpmpBuildingGroundsRecordForOccurrence(frequency,slotIndex){
        /*
         * PASS 117 — BUILDING ONLY
         * latestRecord is a synthetic effective snapshot reconstructed directly
         * from Building_Grounds_Monitoring API rows. The existing GPMP renderer
         * continues to read Daily / Weekly / Monthly paths from that state.
         */
        const cache=this._gpmpBuildingGroundsDatabase||{};
        return cache.latestRecord||null;
    },

    _gpmpBuildingGroundsStatusForOccurrence(row,frequency,slotIndex,month=this._gpmpMonitoringState.month){
        const cache=this._gpmpBuildingGroundsDatabase||{};
        const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();

        if(Number(cache.year)!==year||cache.loading)return 'loading';
        if(cache.error)return 'no_record';

        const frequencyKey=String(frequency||'').toUpperCase();
        const record=this._gpmpBuildingGroundsRecordForOccurrence(
            frequencyKey,
            slotIndex
        );
        if(!record)return 'no_record';

        const match=String(row?.id||'').match(/^building-(\d+)-(\d+)$/);
        if(!match)return '';

        const groupIndex=Number(match[1]);
        const rowIndex=Number(match[2]);
        const data=this._gpmpMonitoringRecordData(record);
        const groups=Array.isArray(data?.groups)?data.groups:[];
        const group=groups[groupIndex];
        const rows=Array.isArray(group?.rows)?group.rows:[];
        const legacyTask=rows[rowIndex];
        const task=row.rowId
            ?rows.find(item=>String(item?.id||'')===String(row.rowId))||(!legacyTask?.id?legacyTask:null)
            :legacyTask;
        if(groupIndex===0&&frequencyKey==='D'){
            const value=task?.dailyDates?.[month]?.[Number(slotIndex)];
            return this._gpmpMonitoringNormalizeStatus(value)||'blank';
        }

        if(groupIndex===1&&frequencyKey==='W'){
            const value=task?.weeklyDates?.[month]?.[Number(slotIndex)];
            return this._gpmpMonitoringNormalizeStatus(value)||'blank';
        }

        if(groupIndex===2&&frequencyKey==='M'){
            const monthIndex=Number(slotIndex);
            const value=group?.dates?.[monthIndex];
            return this._gpmpMonitoringNormalizeStatus(value)||'blank';
        }

        return '';
    },

    debugBuildingGroundsGpmpOccurrence(frequency,slotIndex,rowId='building-0-0'){
        const record=this._gpmpBuildingGroundsRecordForOccurrence(
            frequency,
            slotIndex
        );
        const row={id:String(rowId||'building-0-0')};
        const status=this._gpmpBuildingGroundsStatusForOccurrence(
            row,
            frequency,
            slotIndex
        );
        const result={
            frequency:String(frequency||'').toUpperCase(),
            slotIndex:Number(slotIndex),
            rowId:row.id,
            selectedYear:this._gpmpMonitoringState.year,
            selectedMonth:this._gpmpMonitoringState.month,
            recordId:String(record?.recordId||record?.record_id||''),
            period:String(record?.period||''),
            lastUpdated:String(record?.lastUpdated||record?.last_updated||''),
            status
        };
        console.info(
            '[GPMP Monitoring] Building reconstructed occurrence resolution',
            result
        );
        return result;
    },

    async refreshOpenBuildingGroundsGpmpFromDatabase(options={}){
        const selectedPlan=String(this._gpmpMonitoringState?.plan||'').trim();
        if(selectedPlan!=='building_grounds_pm')return false;

        const year=Number(
            options.year||
            this._gpmpMonitoringState?.year
        )||new Date().getFullYear();

        const ok=await this.refreshBuildingGroundsMonitoringFromDatabase({
            year,
            force:true
        });

        if (!ok || router.getSavedView() !== 'gpmp_monitoring') return false;

        // Redraw only GPMP Monitoring using the freshly hydrated Building cache.
        if(typeof this.renderGpmpMonitoringPage==='function'){
            this.renderGpmpMonitoringPage();
        }else if(typeof this._renderGpmpMonitoringPage==='function'){
            this._renderGpmpMonitoringPage();
        }else{
            const container=document.getElementById('gpmp-monitoring-content');
            if(container&&typeof this.gpmpMonitoring==='function'){
                this.gpmpMonitoring();
            }
        }

        return true;
    },

    _gpmpMonitoringLinkedLoads:new Map(),
    _gpmpMonitoringLinkedPlanLoading(plan){
        return this._gpmpMonitoringLinkedLoads.has(plan.formType)||
            (plan.sourceYear&&Number(plan.sourceYear)!==this._gpmpMonitoringState.year);
    },
    _refreshGpmpMonitoringLinkedPlan(plan=this._gpmpMonitoringCurrentPlan(),year=this._gpmpMonitoringState.year){
        if(!plan?.formType||typeof monthlyMaintenanceAdmin==='undefined')return;
        const current=this._gpmpMonitoringLinkedLoads.get(plan.formType);
        if(current?.year===year)return current.promise;
        const today=this._gpmpMonitoringToday();
        const period=today.startsWith(`${year}-`)?today:`${year}-01-01`;
        const request={year,promise:null};
        request.promise=monthlyMaintenanceAdmin.refreshLinkedSourceRecords(period,{formTypes:[plan.formType],timeoutMs:16000})
            .finally(()=>{
                if(this._gpmpMonitoringLinkedLoads.get(plan.formType)!==request)return;
                this._gpmpMonitoringLinkedLoads.delete(plan.formType);
                if(this._gpmpMonitoringState.plan===plan.key&&this._gpmpMonitoringState.year===year){
                    this._refreshGpmpMonitoringPage();
                }
            });
        this._gpmpMonitoringLinkedLoads.set(plan.formType,request);
        return request.promise;
    },
    async refreshGpmpMonitoringFromDatabase(options={}){
        const year=Number(options.year||this._gpmpMonitoringState.year)||new Date().getFullYear();
        const host=document.getElementById('gpmp-monitoring-main-table');
        if(!host&&!options.allowClosed)return false;
        void this._refreshGpmpMonitoringLinkedPlan(this._gpmpMonitoringCurrentPlan(),year);

        const requestToken=Symbol(year);
        this._gpmpMonitoringDatabase.requestToken=requestToken;
        this._gpmpMonitoringDatabase.loading=true;
        this._gpmpMonitoringDatabase.error='';
        // Daily exact-date records live in _gpmpDailyDatabase and are not
        // cleared or replaced by this broader yearly refresh.

        const status=document.getElementById('gpmp-monitoring-source-status');
        if(status){
            const selected=this._gpmpMonitoringCurrentPlan();
            status.textContent=selected.formType?`Loading ${selected.name} maintenance records…`:'Loading IT and Building & Grounds maintenance records from database...';
        }

        const normalizeRecords=(records)=>{
            const allowed=new Set([
                'it_daily_monitoring',
                'weekly_monitoring',
                'it_monthly_checklist',
                'it_annual_monitoring'
            ]);
            return (Array.isArray(records)?records:[]).filter(record=>{
                const formType=String(record?.formType||record?.form_type||'').trim();
                const role=String(record?.role||'shared').trim().toLowerCase();
                const period=String(record?.period||'').trim();
                return allowed.has(formType) &&
                    role==='shared' &&
                    (period===String(year)||period.startsWith(`${year}-`));
            });
        };

        try{
            const cloud=typeof maintenanceCloud!=='undefined'
                ?maintenanceCloud
                :(typeof window!=='undefined'?window.maintenanceCloud:null);

            let result=null;
            let source='';

            /*
             * Preferred endpoint. Newer Code.gs deployments expose the focused
             * IT-maintenance monitoring read.
             */
            if(cloud&&typeof cloud.getITMaintenanceMonitoring==='function'){
                try{
                    const focused=await cloud.getITMaintenanceMonitoring(
                        year,
                        {force:options.force!==false,silent:true}
                    );
                    if(focused?.success){
                        result={
                            success:true,
                            records:normalizeRecords(focused.records),
                            total:Array.isArray(focused.records)?focused.records.length:0
                        };
                        source='getITMaintenanceMonitoring';
                    }
                }catch(error){
                    console.warn(
                        'Focused IT monitoring endpoint unavailable; falling back to Maintenance_Forms.',
                        error
                    );
                }
            }

            /*
             * Compatibility path:
             * getMaintenanceForms already exists in the stabilized backend and
             * returns authoritative Maintenance_Forms rows. This fallback makes
             * GPMP Monitoring work even when the Apps Script deployment has not
             * yet published getITMaintenanceMonitoring.
             */
            if(!result?.success){
                let all=null;

                if(
                    cloud &&
                    typeof cloud.getLatestDatabaseRecords==='function'
                ){
                    all=await cloud.getLatestDatabaseRecords({
                        role:'shared',
                        force:true,
                        silent:true
                    });
                    if(all?.success)source='getMaintenanceForms via maintenanceCloud';
                }

                if(
                    !all?.success &&
                    typeof api!=='undefined' &&
                    typeof api.get==='function'
                ){
                    const getter=typeof api.getSilent==='function'
                        ?api.getSilent.bind(api)
                        :api.get.bind(api);
                    all=await getter(
                        'getMaintenanceForms',
                        `&role=shared&fresh=1&_=${Date.now()}`
                    );
                    if(all?.success)source='getMaintenanceForms direct';
                }

                if(all?.success){
                    result={
                        success:true,
                        records:normalizeRecords(all.records),
                        total:Array.isArray(all.records)?all.records.length:0
                    };
                }
            }

            if(!result?.success){
                throw new Error(
                    result?.error||
                    result?.message||
                    'Maintenance_Forms records could not be loaded.'
                );
            }

            if(this._gpmpMonitoringDatabase.requestToken!==requestToken||
                (Number(this._gpmpMonitoringState.year)!==year&&!options.allowStaleYear)){
                return false;
            }

            const records=normalizeRecords(result.records);

            this._gpmpMonitoringDatabase={
                year,
                records,
                loadedAt:Date.now(),
                loading:false,
                error:'',
                source,
                requestToken
            };

            // PASS 110: Building & Grounds is stored in its own maintenance
            // form type and is intentionally not part of getITMaintenanceMonitoring.
            // Hydrate it separately before redrawing GPMP Monitoring.
            await this.refreshBuildingGroundsMonitoringFromDatabase({
                year,
                force:options.force!==false
            });

            if(this._gpmpMonitoringDatabase.requestToken!==requestToken)return false;

            /*
             * Lightweight diagnostics for the browser console. This deliberately
             * logs only record identity/period metadata, never the full form payload.
             */
            const dailyRecords=records.filter(record=>
                String(record?.formType||record?.form_type||'').trim()==='it_daily_monitoring'
            );
            console.info(
                '[GPMP Monitoring] Database synchronized',
                {
                    year,
                    source,
                    totalITRecords:records.length,
                    totalBuildingRecords:
                        this._gpmpBuildingGroundsDatabase?.records?.length||0,
                    buildingSource:
                        this._gpmpBuildingGroundsDatabase?.source||'',
                    dailyRecords:dailyRecords.map(record=>({
                        recordId:String(record?.recordId||record?.record_id||''),
                        period:String(record?.period||''),
                        lastUpdated:String(record?.lastUpdated||record?.last_updated||'')
                    }))
                }
            );

            this._refreshGpmpMonitoringPage();

            const updated=document.getElementById('gpmp-monitoring-source-status');
            if(updated&&!this._gpmpMonitoringCurrentPlan()?.formType){
                const buildingCount=
                    this._gpmpBuildingGroundsDatabase?.records?.length||0;
                updated.textContent=
                    `Database synchronized · ${records.length} IT record${records.length===1?'':'s'} · `+
                    `${buildingCount} Building & Grounds record${buildingCount===1?'':'s'} · CY ${year}`+
                    (source?` · ${source}`:'');
            }
            return true;
        }catch(error){
            if(this._gpmpMonitoringDatabase.requestToken!==requestToken)return false;
            console.error('GPMP Monitoring database refresh failed:',error);
            this._gpmpMonitoringDatabase={
                year:0,
                records:[],
                loadedAt:0,
                loading:false,
                error:error?.message||String(error),
                source:''
            };
            this._refreshGpmpMonitoringPage();

            const failed=document.getElementById('gpmp-monitoring-source-status');
            if(failed&&!this._gpmpMonitoringCurrentPlan()?.formType){
                failed.textContent=
                    `Database unavailable · ${error?.message||'Unable to load monitoring records'}`;
            }
            return false;
        }
    },
    _gpmpMonitorSummaryForTask(taskIndex,frequency,plan=null){
        const currentPlan=plan||this._gpmpMonitoringCurrentPlan();
        const row=currentPlan?.rows?.[taskIndex];
        const f=String(frequency||'').toUpperCase();
        const supported=Array.isArray(row?.frequencies)&&row.frequencies.includes(f);
        if(!supported)return {supported:false,required:0,completed:0,x:0,pending:0,noRecord:0,percent:0};

        const s=this._gpmpMonitoringState;
        const year=Number(s.year)||new Date().getFullYear();
        const month=Number(s.month)||0;

        const isItPlan=this._gpmpMonitoringIsItPlan(currentPlan);
        if(isItPlan){
            const dailyMonth=currentPlan.key==='daily_it'&&(f==='D'||f==='W');
            const cache=dailyMonth?this._gpmpDailyDatabase:this._gpmpMonitoringDatabase;
            if(cache.year!==year||(dailyMonth&&cache.month!==month)||cache.loading||cache.error){
                return {supported:true,required:0,completed:0,x:0,pending:0,noRecord:0,percent:0,loading:true};
            }
        }
        if(this._gpmpMonitoringLinkedPlanLoading(currentPlan)){
            return {supported:true,required:0,completed:0,x:0,pending:0,noRecord:0,percent:0,loading:true};
        }
        const months=currentPlan.yearGrid===f?this._gpmpMonitoringMonthLabels.map((_,index)=>index):[month];
        let required=0,completed=0,x=0,pending=0,noRecord=0;

        for(const periodMonth of months){
            const schedule=isItPlan?this._gpmpMonitoringItCalendar(currentPlan,f,year,periodMonth)
                :this._gpmpMonitorFrequencySchedule(f,year,periodMonth,currentPlan);
            schedule.forEach((slot,slotIndex)=>{
                if(slot.locked||slot.due===false)return;
                const status=this._gpmpMonitoringStatusForOccurrence(taskIndex,f,slotIndex,currentPlan,false,periodMonth);
                required++;
                if(status==='no_record')noRecord++;
                if(status==='checked')completed++;
                else if(status==='x')x++;
                else pending++;
            });
        }
        const percent=required?Math.round((completed/required)*100):0;
        return {supported:true,required,completed,x,pending,noRecord,percent};
    },
    _gpmpMonitorSummaryButton(taskIndex,frequency,plan=null){
        const currentPlan=plan||this._gpmpMonitoringCurrentPlan();
        const summary=this._gpmpMonitorSummaryForTask(taskIndex,frequency,currentPlan);
        if(!summary.supported)return `<div class="mx-auto flex min-h-[44px] min-w-[74px] items-center justify-center rounded-md border border-slate-100 bg-slate-50 text-sm font-bold text-slate-300" title="${this._gpmpMonitoringFrequencyLabel(frequency)} is not prescribed for this task">—</div>`;
        if(currentPlan.formType&&summary.loading)return '<div class="p-2 text-center text-slate-500">Loading…</div>';
        const tone=summary.x>0?'border-red-200 bg-red-50 text-red-700':summary.pending>0?'border-amber-200 bg-amber-50 text-amber-700':'border-emerald-200 bg-emerald-50 text-emerald-700';
        return `<button type="button" data-gpmp-monitor-progress="true" onclick="views.openGpmpMonitoringDetail(${taskIndex},'${frequency}')" class="mx-auto flex min-h-[44px] w-full min-w-[74px] flex-col items-center justify-center rounded-md border ${tone} px-2 py-1 transition hover:shadow-sm" title="Open ${this._gpmpMonitoringFrequencyLabel(frequency)} monitoring detail">
            <span class="text-[11px] font-black">${summary.completed}/${summary.required}</span>
            <span class="mt-0.5 text-[8px] font-bold uppercase tracking-wide">${summary.percent}%</span>
        </button>`;
    },
    _gpmpMonitoringOverallForRow(taskIndex,plan){
        const frequencies=Array.isArray(plan?.rows?.[taskIndex]?.frequencies)?plan.rows[taskIndex].frequencies:[];
        let required=0,completed=0,x=0,pending=0;
        frequencies.forEach(freq=>{
            const s=this._gpmpMonitorSummaryForTask(taskIndex,freq,plan);
            required+=s.required;completed+=s.completed;x+=s.x;pending+=s.pending;
        });
        return {required,completed,x,pending,percent:required?Math.round(completed/required*100):0};
    },
    _gpmpMonitoringToneClasses(tone){
        return {
            emerald:{badge:'border-emerald-200 text-emerald-700',bg:'bg-emerald-50/70'},
            blue:{badge:'border-blue-200 text-blue-700',bg:'bg-blue-50/70'},
            amber:{badge:'border-amber-200 text-amber-700',bg:'bg-amber-50/70'},
            violet:{badge:'border-violet-200 text-violet-700',bg:'bg-violet-50/70'},
            slate:{badge:'border-slate-300 text-slate-700',bg:'bg-slate-50'}
        }[tone]||{badge:'border-blue-200 text-blue-700',bg:'bg-blue-50/70'};
    },
    _renderGpmpWorksheetCheck(plan,taskIndex,frequency,slot,month=this._gpmpMonitoringState.month){
        if(!Number.isInteger(taskIndex)||!plan.rows[taskIndex])return '—';
        const status=this._gpmpMonitoringStatusForOccurrence(taskIndex,frequency,slot,plan,false,month);
        const cfg=status==='checked'
            ?['✓','bg-emerald-50 text-emerald-700','Completed']
            :status==='x'
                ?['X','bg-red-50 text-red-700','Not accomplished']
                :status==='locked'
                    ?['—','bg-slate-100 text-slate-400','Not applicable']
                    :status==='no_record'
                        ?['—','bg-slate-50 text-slate-400','No database record']
                        :status==='loading'
                            ?['…','bg-blue-50 text-blue-500','Loading database record']
                            :['—','bg-amber-50 text-amber-700','Pending'];
        const monthLabel=this._gpmpMonitoringMonthLabels[month];
        const period={D:`${monthLabel} ${slot+1}`,W:`${monthLabel} W${slot+1}`,M:this._gpmpMonitoringMonthLabels[slot],Q:`Q${slot+1}`}[frequency];
        const label=this._gpmpMonitoringEscape(`${plan.rows[taskIndex].task} · ${period} · ${cfg[2]}`);
        const action=status==='loading'||status==='locked'?'disabled':
            `onclick="views.overrideGpmpMonitoringOccurrence(${taskIndex},'${frequency}',${slot},this,${month})"`;
        const hint=action==='disabled'?label:`${label} · Click to cycle Pending → ✓ → X`;
        return `<button type="button" data-gpmp-worksheet-check="${taskIndex}-${frequency}-${slot}-${month}" ${action} class="min-h-[25px] w-full ${cfg[1]} text-[11px] font-black enabled:hover:ring-2 enabled:hover:ring-inset enabled:hover:ring-blue-300" aria-label="${label}" title="${hint}">${cfg[0]}</button>`;
    },
    _gpmpMonitoringWorksheets:Object.freeze({
        aircon_pm:'Aircon',
        generator_pm:'Generator',
        lighting_pm:'Lighting',
        building_grounds_pm:'BuildingGrounds',
        housekeeping_pm:'Housekeeping',
        biometric_pm:'Biometric',
        waste_disposal_pm:'WasteDisposal'
    }),
    _renderGpmpWorksheetMonitoring(plan){
        const name=this._gpmpMonitoringWorksheets[plan.key];
        const master=monthlyMaintenanceAdmin;
        const {year,month}=this._gpmpMonitoringState;
        const fieldSource=`get${name}Article`;
        const render=`render${name}GpmpRows`;
        const date=this._gpmpDailyDateIso(year,month,1);
        const indexed=new Map(plan.rows.map((row,index)=>[row.id,index]));
        const housekeepingRows=new Map(plan.rows.map((row,index)=>[`${row.componentIndex}:${row.taskIndex}`,index]));
        const buildingMonthlyRow=plan.rows.findIndex(row=>row.frequencies.includes('M'));
        const airconRows={
            weekly:plan.rows.map((row,index)=>row.frequencies.includes('W')?index:null).filter(index=>index!==null),
            quarterly:plan.rows.map((row,index)=>row.frequencies.includes('Q')?index:null).filter(index=>index!==null)
        };
        const cell=(index,frequency,slot,periodMonth)=>this._renderGpmpWorksheetCheck(plan,index,frequency,slot,periodMonth);
        const summary=(index,frequency)=>`<td class="border p-1">${this._gpmpMonitorSummaryButton(index,frequency.toUpperCase(),plan)}</td>`;
        const layout=Object.assign(Object.create(master),{
            getSelectedDate:()=>date,
            getSelectedYear:()=>String(year),
            [fieldSource]:()=>({...master[fieldSource](),year}),
            renderPlanIndicatorRow:()=> '',
            renderAirconWeeklyScheduleStatus:(_,index,m,w)=>cell(airconRows.weekly[index],'W',w,m),
            renderAirconReadOnlyStatus:(_,section,index,slot)=>cell(airconRows[section][index],'Q',slot),
            renderGeneratorReadOnlyStatus:(_,quarter)=>cell(plan.rows.length?0:undefined,'Q',quarter),
            renderWasteDisposalWeeklyStatus:(_,m,w,id)=>cell(indexed.get(id),'W',w,m),
            renderBiometricReadOnlyStatus:(_,m,day,id)=>cell(indexed.get(id),'D',day,m),
            renderBuildingGroundsReadOnlyStatus:(_,group,m,index,slot)=>cell(
                group===2?buildingMonthlyRow:indexed.get(`building-${group}-${index}`),
                ['D','W','M'][group],group===2?m:slot,m
            ),
            summarizeBuildingGroundsStatuses:()=>{
                const totals=this._gpmpMonitoringPlanTotals(plan);
                return {checked:totals.completed,total:totals.required,x:totals.x,pending:totals.pending};
            },
            generateLinkedStatusCell:(_,component,task,f)=>summary(housekeepingRows.get(`${component}:${task}`),f),
            generateLightingLinkedStatusCell:(_,index,f)=>summary(index,f)
        });
        const template=document.createElement('template');
        template.innerHTML=`<table class="w-full min-w-[960px] border-collapse text-[10px]"><thead class="bg-slate-100 text-center text-[9px] font-bold uppercase">
            <tr><th rowspan="2" class="border p-2">Articles</th><th rowspan="2" class="border p-2">Component</th><th rowspan="2" class="border p-2">Task</th><th colspan="6" class="border p-2">Frequency</th></tr>
            <tr>${['D','W','M','Q','S','A'].map(f=>`<th class="border p-2">${f}</th>`).join('')}</tr></thead><tbody>${layout[render]()}</tbody></table>`;
        template.content.querySelectorAll('[onclick^="monthlyMaintenanceAdmin.openLinkedArticle"]').forEach(button=>{
            button.setAttribute('onclick',`views.openGpmpMonitoringWorksheet('${plan.key}')`);
        });
        const matrix=template.content.querySelector('.gpmp-plan-matrix');
        const footers=new Set();
        for(const input of template.content.querySelectorAll('input.gpmp-note, input.budget-input')){
            if(matrix?.contains(input)){
                const card=input.parentElement;
                footers.add(card.parentElement);
                card.remove();
            }else{
                input.closest('td')?.remove();
            }
        }
        for(const footer of footers){
            const columns=[...footer.classList].filter(value=>value.startsWith('lg:grid-cols-'));
            footer.classList.remove(...columns);
            if(footer.children.length>1)footer.classList.add('sm:grid-cols-2');
        }
        if(!matrix){
            template.content.querySelectorAll('tbody td[colspan="10"], tbody td[colspan="11"]').forEach(cell=>{
                cell.colSpan-=2;
            });
        }
        const content=matrix?matrix.outerHTML:
            `${this._gpmpMonitoringPlanHeader(plan,'Select a frequency to review its saved checks.')}<div class="overflow-x-auto">${template.innerHTML}</div>`;
        return `<section data-gpmp-worksheet="${plan.key}" class="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">${content}</section>`;
    },
    async openGpmpMonitoringWorksheet(key){
        if(!this._gpmpMonitoringWorksheets[key])return;
        const standalone=key==='biometric_pm'||key==='waste_disposal_pm';
        router.savePageState('admin_maintenance_form',standalone?'monthly_pm':key);
        if(await router.load('maintenance')&&standalone){
            monthlyMaintenanceAdmin.openLinkedArticle(key);
        }
    },
    _gpmpMonitoringPlanHeader(plan,subtitle){
        const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
        const tone=this._gpmpMonitoringToneClasses(plan?.tone);
        return `<div class="flex flex-col gap-3 border-b border-slate-200 ${tone.bg} px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div><div class="flex flex-wrap items-center gap-2"><span class="inline-flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-[9px] font-black uppercase tracking-wide ${tone.badge}"><i class="fa-solid ${plan?.icon||'fa-clipboard-check'}"></i> ${this._gpmpMonitoringEscape(plan?.name||'Maintenance')}</span><span class="text-[10px] font-semibold text-slate-500">${this._gpmpMonitoringEscape(plan?.category||'')}</span></div><h3 class="mt-2 text-base font-black text-slate-900">${this._gpmpMonitoringEscape(plan?.title||'GPMP MONITORING')} · CY ${year}</h3><p class="mt-1 text-[11px] text-slate-500">${this._gpmpMonitoringEscape(subtitle||'Monitoring copy only. Frequency layout follows the actual maintenance plan.')}</p></div>
            <div class="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[10px] text-blue-700"><b>Monitoring only</b><br>Official GPMP Master Record remains unchanged.</div>
        </div>`;
    },
    _renderGpmpMixedMonitoring(plan){
        const rows=Array.isArray(plan?.rows)?plan.rows:[];
        let lastComponent='';
        const body=rows.map((row,index)=>{
            const component=row.component||row.specific||row.article||'';
            const componentChanged=component!==lastComponent; lastComponent=component;
            const overall=this._gpmpMonitoringOverallForRow(index,plan);
            const overallTone=overall.x>0?'border-red-200 bg-red-50 text-red-700':overall.pending>0?'border-amber-200 bg-amber-50 text-amber-700':'border-emerald-200 bg-emerald-50 text-emerald-700';
            return `<tr class="hover:bg-slate-50/60"><td class="border border-slate-200 px-3 py-2 align-top text-[10px] font-bold text-slate-700">${componentChanged?this._gpmpMonitoringEscape(component):''}</td><td class="border border-slate-200 px-3 py-2 text-[10px] leading-4 text-slate-700">${this._gpmpMonitoringEscape(row.task||row.specific||'—')}</td>${['D','W','M','Q','S','A'].map(f=>`<td class="border border-slate-200 p-1 text-center">${this._gpmpMonitorSummaryButton(index,f,plan)}</td>`).join('')}<td class="border border-slate-200 px-3 py-2 text-center"><span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">${overall.required?`${overall.percent}%`:'—'}</span></td><td class="border border-slate-200 px-3 py-2 text-[9px] text-slate-500">${overall.x>0?'Contains X / exception':overall.pending>0?'Pending occurrence(s)':'On track'}</td></tr>`;
        }).join('');
        return `<section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">${this._gpmpMonitoringPlanHeader(plan,'Mixed-frequency monitoring. Only prescribed D/W/M/Q/S/A frequencies are active for each task.')}<div class="overflow-x-auto"><table class="w-full min-w-[1180px] border-collapse text-[10px]"><thead><tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600"><th rowspan="2" class="w-52 border border-slate-200 px-3 py-2 text-left">Component</th><th rowspan="2" class="min-w-[360px] border border-slate-200 px-3 py-2 text-left">Task</th><th colspan="6" class="border border-slate-200 px-2 py-1.5 text-center">Monitoring Frequency</th><th rowspan="2" class="w-24 border border-slate-200 px-3 py-2">Overall</th><th rowspan="2" class="w-48 border border-slate-200 px-3 py-2 text-left">Monitoring Note</th></tr><tr class="bg-slate-50 font-black text-slate-600">${['D','W','M','Q','S','A'].map(f=>`<th class="border border-slate-200 px-2 py-2">${f}</th>`).join('')}</tr></thead><tbody>${body||'<tr><td colspan="10" class="border p-8 text-center text-slate-400">No monitoring rows available.</td></tr>'}</tbody></table></div></section>`;
    },
    _gpmpMonitoringOverallForRowByFrequencies(taskIndex,plan,frequencies=[]){
        const row=plan?.rows?.[taskIndex];
        const active=(Array.isArray(row?.frequencies)?row.frequencies:[])
            .map(value=>String(value||'').toUpperCase())
            .filter(freq=>!frequencies.length || frequencies.includes(freq));
        let required=0,completed=0,x=0,pending=0;
        active.forEach(freq=>{
            const s=this._gpmpMonitorSummaryForTask(taskIndex,freq,plan);
            required+=s.required;completed+=s.completed;x+=s.x;pending+=s.pending;
        });
        return {required,completed,x,pending,percent:required?Math.round(completed/required*100):0};
    },

    _gpmpMonitoringCompactSummaryButton(taskIndex,frequency,plan=null,withCode=true,compact=false){
        const currentPlan=plan||this._gpmpMonitoringCurrentPlan();
        const freq=String(frequency||'').toUpperCase();
        const summary=this._gpmpMonitorSummaryForTask(taskIndex,freq,currentPlan);
        const sizeClass=compact?'min-h-[44px] min-w-[54px]':'min-h-[52px] min-w-[86px]';
        const padClass=compact?'px-1 py-0.5':'px-2 py-1';
        if(!summary.supported){
            return `<div class="mx-auto flex ${sizeClass} items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-sm font-bold text-slate-300">—</div>`;
        }
        if(currentPlan.formType&&summary.loading)return '<div class="p-2 text-center text-slate-500">Loading…</div>';
        const tone=summary.x>0
            ?'border-red-200 bg-red-50 text-red-700 hover:border-red-300'
            :summary.pending>0
                ?'border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-300'
                :'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300';
        return `<button type="button" data-gpmp-monitor-progress="true" onclick="views.openGpmpMonitoringDetail(${taskIndex},'${freq}')" class="mx-auto flex ${sizeClass} flex-col items-center justify-center rounded-lg border ${tone} ${padClass} transition hover:shadow-sm" title="Open ${this._gpmpMonitoringFrequencyLabel(freq)} monitoring detail">
            ${withCode?`<span class="text-[8px] font-black uppercase tracking-wide opacity-80">${this._gpmpMonitoringEscape(freq)}</span>`:''}
            <span class="mt-0.5 ${compact?'text-[10px]':'text-[11px]'} font-black">${summary.completed}/${summary.required}</span>
            <span class="text-[8px] font-bold uppercase tracking-wide">${summary.percent}%</span>
        </button>`;
    },

    _renderGpmpCompactFrequencyTable(plan,rows,freqList,options={}){
        const list=Array.isArray(rows)?rows:[];
        const frequencies=(Array.isArray(freqList)?freqList:[])
            .map(value=>String(value||'').toUpperCase())
            .filter(Boolean);
        const showNote=options.showNote!==false;
        const showOverall=options.showOverall!==false;
        const noteLabel=options.noteLabel||'Monitoring Note';
        const grouped=!!options.groupByComponent;
        const title=options.sectionTitle||'';

        const renderRow=(row,taskIndex,hideComponent=false,rowspan=1)=>{
            const rowFreqs=(Array.isArray(row?.frequencies)?row.frequencies:[])
                .map(value=>String(value||'').toUpperCase());
            const relevantFreqs=frequencies.filter(freq=>rowFreqs.includes(freq));
            const overall=this._gpmpMonitoringOverallForRowByFrequencies(taskIndex,plan,relevantFreqs);
            const overallTone=overall.x>0
                ?'border-red-200 bg-red-50 text-red-700'
                :overall.pending>0
                    ?'border-amber-200 bg-amber-50 text-amber-700'
                    :'border-emerald-200 bg-emerald-50 text-emerald-700';
            const note=overall.x>0?'Contains X / exception':overall.pending>0?'Pending occurrence(s)':'On track';
            return `<tr class="hover:bg-slate-50/60">
                ${hideComponent?'':`<td ${rowspan>1?`rowspan="${rowspan}"`:''} class="border border-slate-200 px-3 py-2 align-top text-[10px] font-bold text-slate-700">${this._gpmpMonitoringEscape(row.component||row.article||plan?.name||'—')}</td>`}
                <td class="border border-slate-200 px-3 py-2 text-[10px] leading-4 text-slate-700">${this._gpmpMonitoringEscape(row.task||row.specific||'—')}</td>
                ${frequencies.map(freq=>`<td class="border border-slate-200 p-1 text-center">${rowFreqs.includes(freq)?this._gpmpMonitoringCompactSummaryButton(taskIndex,freq,plan,true):'<div class="mx-auto flex min-h-[52px] min-w-[86px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-sm font-bold text-slate-300">—</div>'}</td>`).join('')}
                ${showOverall?`<td class="border border-slate-200 px-3 py-2 text-center"><span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">${overall.required?`${overall.percent}%`:'—'}</span></td>`:''}
                ${showNote?`<td class="border border-slate-200 px-3 py-2 text-[9px] text-slate-500">${note}</td>`:''}
            </tr>`;
        };

        let body='';
        if(grouped){
            const groups=[];
            list.forEach((row)=>{
                const component=String(row?.component||row?.article||plan?.name||'—').trim();
                let group=groups[groups.length-1];
                if(!group || group.component!==component){
                    group={component,items:[]};
                    groups.push(group);
                }
                group.items.push(row);
            });
            body=groups.map(group=>group.items.map((row,itemIndex)=>{
                const taskIndex=(plan.rows||[]).indexOf(row);
                return renderRow({...row,component:group.component},taskIndex,itemIndex!==0,group.items.length);
            }).join('')).join('');
        }else{
            body=list.map((row,rowOffset)=>{
                const sourceIndex=(plan.rows||[]).indexOf(row);
                const taskIndex=sourceIndex>=0?sourceIndex:rowOffset;
                return renderRow(row,taskIndex,false,1);
            }).join('');
        }

        const totalColumns=1+frequencies.length+(showOverall?1:0)+(showNote?1:0)+(grouped||true?1:1);
        return `${title?`<div class="mb-2"><p class="text-[9px] font-black uppercase tracking-wide text-slate-500">${this._gpmpMonitoringEscape(title)}</p></div>`:''}<div class="overflow-x-auto">
            <table class="w-full min-w-[900px] border-collapse text-[10px]">
                <thead>
                    <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                        <th class="w-64 border border-slate-200 px-3 py-2 text-left">Component</th>
                        <th class="min-w-[380px] border border-slate-200 px-3 py-2 text-left">Task</th>
                        ${frequencies.map(freq=>`<th class="w-28 border border-slate-200 px-3 py-2 text-center">${this._gpmpMonitoringEscape(this._gpmpMonitoringFrequencyLabel(freq))}</th>`).join('')}
                        ${showOverall?'<th class="w-24 border border-slate-200 px-3 py-2 text-center">Overall</th>':''}
                        ${showNote?`<th class="w-48 border border-slate-200 px-3 py-2 text-left">${this._gpmpMonitoringEscape(noteLabel)}</th>`:''}
                    </tr>
                </thead>
                <tbody>${body||`<tr><td colspan="${2+frequencies.length+(showOverall?1:0)+(showNote?1:0)}" class="border p-8 text-center text-slate-400">No monitoring rows available.</td></tr>`}</tbody>
            </table>
        </div>`;
    },

    _renderGpmpDailyGroupedMonitoring(plan){
        const rows=Array.isArray(plan?.rows)?plan.rows:[];
        const frequencies=['D','W','M','Q','S','A'];
        const hasHierarchy=rows.some(row=>String(row?.specific||'').trim());
        if(!hasHierarchy){
            return `<section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                ${this._gpmpMonitoringPlanHeader(plan,'Monitoring summary using the same D / W / M / Q / S / A frequencies prescribed in the Daily IT maintenance worksheet. Click any percentage to open its detailed monitoring periods.')}
                <div class="p-4">${this._renderGpmpCompactFrequencyTable(plan,rows,frequencies,{sectionTitle:'FREQUENCY MONITORING'})}</div>
            </section>`;
        }

        const articleRuns=[];
        rows.forEach((row,index)=>{
            const article=String(row?.article||plan?.name||'').trim();
            const component=String(row?.component||'').trim();
            const specific=String(row?.specific||'').trim();
            let articleRun=articleRuns[articleRuns.length-1];
            if(!articleRun||articleRun.article!==article){
                articleRun={article,components:[],rowCount:0};
                articleRuns.push(articleRun);
            }
            let componentRun=articleRun.components[articleRun.components.length-1];
            if(!componentRun||componentRun.component!==component){
                componentRun={component,specifics:[],rowCount:0};
                articleRun.components.push(componentRun);
            }
            let specificRun=componentRun.specifics[componentRun.specifics.length-1];
            if(!specificRun||specificRun.specific!==specific){
                specificRun={specific,items:[],rowCount:0};
                componentRun.specifics.push(specificRun);
            }
            specificRun.items.push({row,index});
            specificRun.rowCount+=1;
            componentRun.rowCount+=1;
            articleRun.rowCount+=1;
        });

        let body='';
        articleRuns.forEach(articleRun=>{
            let articlePrinted=false;
            articleRun.components.forEach(componentRun=>{
                let componentPrinted=false;
                componentRun.specifics.forEach(specificRun=>{
                    let specificPrinted=false;
                    specificRun.items.forEach(({row,index})=>{
                        const prescribed=(Array.isArray(row?.frequencies)?row.frequencies:frequencies)
                            .map(value=>String(value||'').toUpperCase());
                        const overall=this._gpmpMonitoringOverallForRowByFrequencies(index,plan,frequencies.filter(freq=>prescribed.includes(freq)));
                        const overallTone=overall.x>0
                            ?'border-red-200 bg-red-50 text-red-700'
                            :overall.pending>0
                                ?'border-amber-200 bg-amber-50 text-amber-700'
                                :'border-emerald-200 bg-emerald-50 text-emerald-700';
                        const note=overall.x>0?'Contains X / exception':overall.pending>0?'Pending occurrence(s)':'On track';
                        body+=`<tr class="hover:bg-slate-50/60">
                            ${articlePrinted?'':`<td rowspan="${articleRun.rowCount}" class="w-20 border border-slate-200 px-2 py-1.5 align-top text-center text-[9px] font-black uppercase leading-4 text-slate-800">${this._gpmpMonitoringEscape(articleRun.article)}</td>`}
                            ${componentPrinted?'':`<td rowspan="${componentRun.rowCount}" class="w-40 border border-slate-200 px-2 py-1.5 align-top text-[9px] font-bold leading-4 text-slate-700 [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(componentRun.component||'—')}</td>`}
                            ${specificPrinted?'':`<td rowspan="${specificRun.rowCount}" class="w-36 border border-slate-200 px-2 py-1.5 align-top text-[9px] font-semibold leading-4 text-slate-600 [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(specificRun.specific||'—')}</td>`}
                            <td class="w-56 max-w-[230px] border border-slate-200 px-2 py-1.5 text-[9px] leading-4 text-slate-700 whitespace-normal [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(row.task||'—')}</td>
                            ${frequencies.map(freq=>`<td class="w-16 border border-slate-200 p-0.5 text-center">${prescribed.includes(freq)?this._gpmpMonitoringCompactSummaryButton(index,freq,plan,false,true):'<div class="mx-auto flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-xs font-bold text-slate-300">—</div>'}</td>`).join('')}
                            <td class="w-16 border border-slate-200 px-1.5 py-1.5 text-center"><span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">${overall.required?`${overall.percent}%`:'—'}</span></td>
                            <td class="w-28 border border-slate-200 px-2 py-1.5 text-[8px] leading-4 text-slate-500">${note}</td>
                        </tr>`;
                        articlePrinted=true;
                        componentPrinted=true;
                        specificPrinted=true;
                    });
                });
            });
        });

        const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
        const month=Number(this._gpmpMonitoringState.month)||0;
        return `<section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            ${this._gpmpMonitoringPlanHeader(plan,`Frequency monitoring for ${this._gpmpMonitoringMonthLabels[month]} ${year}. Layout follows the official Daily IT worksheet hierarchy and retains D / W / M / Q / S / A. Click any percentage to open the corresponding detailed monitoring view.`)}
            <div class="overflow-x-auto p-3">
                <table class="w-full min-w-[1120px] table-fixed border-collapse text-[9px]">
                    <thead>
                        <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                            <th rowspan="2" class="w-20 border border-slate-200 px-2 py-1.5">Articles</th>
                            <th colspan="2" class="border border-slate-200 px-2 py-1.5">Component</th>
                            <th rowspan="2" class="w-56 border border-slate-200 px-2 py-1.5 text-left">Task</th>
                            <th colspan="6" class="border border-slate-200 px-3 py-2 text-center">Monitoring Frequency</th>
                            <th rowspan="2" class="w-16 border border-slate-200 px-2 py-1.5">Overall</th>
                            <th rowspan="2" class="w-28 border border-slate-200 px-2 py-1.5 text-left">Monitoring Note</th>
                        </tr>
                        <tr class="bg-slate-50 text-[9px] font-black uppercase tracking-wide text-slate-600">
                            <th class="w-40 border border-slate-200 px-2 py-1.5">General</th>
                            <th class="w-36 border border-slate-200 px-2 py-1.5">Specific</th>
                            ${frequencies.map(freq=>`<th class="w-16 border border-slate-200 px-1 py-1.5 text-center">${freq}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>${body||'<tr><td colspan="13" class="border p-8 text-center text-slate-400">No monitoring rows available.</td></tr>'}</tbody>
                </table>
            </div>
        </section>`;
    },

    _gpmpMonitoringOverrideFixVersion:'admin-override-helper-fix-pass74',
    _gpmpMonitoringOverrideVersion:'admin-override-restored-pass73',
    _gpmpMonitoringSelectorVersion:'grouped-single-dropdown-pass72',
    _gpmpMonitoringAnnualSyncVersion:'annual-cross-tab-sync-pass87',
    _gpmpMonitoringAnnualFrequencyVersion:'annual-full-frequency-pass85',
    _gpmpMonitoringMonthlyFrequencyVersion:'monthly-full-frequency-pass83',
    _gpmpMonitoringWeeklyGroupingVersion:'weekly-it-daily-style-grouping-pass80',
    _renderGpmpWeeklyItGroupedMonitoring(plan){
        const rows =
            Array.isArray(plan?.rows)
                ? plan.rows
                : [];

        const frequencies =
            ['D','W','M','Q','S','A'];

        /*
         * DAILY-STYLE WEEKLY GROUPING
         * ---------------------------
         * Article → General Component → Specific Component → Task
         *
         * Group only contiguous matching rows, matching the official Daily
         * maintenance worksheet's rowspan behavior.
         */
        const articleRuns = [];

        rows.forEach((row,index)=>{
            const article =
                String(
                    row?.article ||
                    'IT / EQUIPMENT'
                ).trim();

            const component =
                String(
                    row?.component || ''
                ).trim();

            const specific =
                String(
                    row?.specific || ''
                ).trim();

            let articleRun =
                articleRuns[
                    articleRuns.length - 1
                ];

            if (
                !articleRun ||
                articleRun.article !== article
            ) {
                articleRun = {
                    article,
                    components: [],
                    rowCount: 0
                };
                articleRuns.push(articleRun);
            }

            let componentRun =
                articleRun.components[
                    articleRun.components.length - 1
                ];

            if (
                !componentRun ||
                componentRun.component !== component
            ) {
                componentRun = {
                    component,
                    specifics: [],
                    rowCount: 0
                };
                articleRun.components.push(
                    componentRun
                );
            }

            let specificRun =
                componentRun.specifics[
                    componentRun.specifics.length - 1
                ];

            if (
                !specificRun ||
                specificRun.specific !== specific
            ) {
                specificRun = {
                    specific,
                    items: [],
                    rowCount: 0
                };
                componentRun.specifics.push(
                    specificRun
                );
            }

            specificRun.items.push({
                row,
                index
            });

            specificRun.rowCount += 1;
            componentRun.rowCount += 1;
            articleRun.rowCount += 1;
        });

        let body = '';

        articleRuns.forEach(articleRun=>{
            let articlePrinted = false;

            articleRun.components.forEach(
                componentRun=>{
                    let componentPrinted = false;

                    componentRun.specifics.forEach(
                        specificRun=>{
                            let specificPrinted = false;

                            specificRun.items.forEach(
                                ({row,index})=>{
                                    const prescribed =
                                        (
                                            Array.isArray(
                                                row?.frequencies
                                            ) &&
                                            row.frequencies.length
                                                ? row.frequencies
                                                : frequencies
                                        ).map(
                                            value =>
                                                String(
                                                    value || ''
                                                ).toUpperCase()
                                        );

                                    const activeFrequencies =
                                        frequencies.filter(
                                            freq =>
                                                prescribed.includes(
                                                    freq
                                                )
                                        );

                                    const overall =
                                        this._gpmpMonitoringOverallForRowByFrequencies(
                                            index,
                                            plan,
                                            activeFrequencies
                                        );

                                    const overallTone =
                                        overall.x > 0
                                            ? 'border-red-200 bg-red-50 text-red-700'
                                            : overall.pending > 0
                                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                                : 'border-emerald-200 bg-emerald-50 text-emerald-700';

                                    const note =
                                        overall.x > 0
                                            ? 'Contains X / exception'
                                            : overall.pending > 0
                                                ? 'Pending occurrence(s)'
                                                : 'On track';

                                    body += `
                                    <tr class="hover:bg-slate-50/60">
                                        ${
                                            articlePrinted
                                                ? ''
                                                : `
                                        <td rowspan="${articleRun.rowCount}"
                                            class="w-24 border border-slate-200 bg-slate-50/70 px-2 py-2 align-top text-center text-[9px] font-black uppercase leading-4 text-slate-800">
                                            ${this._gpmpMonitoringEscape(
                                                articleRun.article ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            componentPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${componentRun.rowCount}"
                                            class="w-56 border border-slate-200 bg-white px-3 py-2 align-top text-[9px] font-black uppercase leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                componentRun.component ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            specificPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${specificRun.rowCount}"
                                            class="w-48 border border-slate-200 bg-slate-50/40 px-3 py-2 align-top text-[9px] font-bold leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                specificRun.specific ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        <td class="min-w-[300px] border border-slate-200 px-3 py-2 text-[9px] leading-4 text-slate-700 whitespace-normal [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                row.task ||
                                                '—'
                                            )}
                                        </td>

                                        ${frequencies.map(
                                            freq=>`
                                        <td class="w-20 border border-slate-200 p-1 text-center">
                                            ${
                                                prescribed.includes(
                                                    freq
                                                )
                                                    ? this._gpmpMonitoringCompactSummaryButton(
                                                        index,
                                                        freq,
                                                        plan,
                                                        false,
                                                        true
                                                    )
                                                    : '<div class="mx-auto flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-xs font-bold text-slate-300">—</div>'
                                            }
                                        </td>`
                                        ).join('')}

                                        <td class="w-20 border border-slate-200 px-2 py-2 text-center">
                                            <span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">
                                                ${
                                                    overall.required
                                                        ? `${overall.percent}%`
                                                        : '—'
                                                }
                                            </span>
                                        </td>

                                        <td class="w-36 border border-slate-200 px-2 py-2 text-[8px] leading-4 text-slate-500">
                                            ${note}
                                        </td>
                                    </tr>`;

                                    articlePrinted = true;
                                    componentPrinted = true;
                                    specificPrinted = true;
                                }
                            );
                        }
                    );
                }
            );
        });

        const year =
            Number(
                this._gpmpMonitoringState.year
            ) ||
            new Date().getFullYear();

        const month =
            Number(
                this._gpmpMonitoringState.month
            ) || 0;

        return `
        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            ${this._gpmpMonitoringPlanHeader(
                plan,
                `Weekly IT monitoring for ${this._gpmpMonitoringMonthLabels[month]} ${year}, grouped like the Daily maintenance form: Article → General Component → Specific Component → Task.`
            )}

            <div class="overflow-x-auto p-3">
                <table class="w-full min-w-[1280px] table-fixed border-collapse text-[9px]">
                    <thead>
                        <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                            <th class="w-24 border border-slate-200 px-2 py-2">
                                Article
                            </th>
                            <th class="w-56 border border-slate-200 px-3 py-2 text-left">
                                General
                            </th>
                            <th class="w-48 border border-slate-200 px-3 py-2 text-left">
                                Specific
                            </th>
                            <th class="border border-slate-200 px-3 py-2 text-left">
                                Task
                            </th>
                            ${frequencies.map(
                                freq=>`
                            <th class="w-20 border border-slate-200 px-1 py-2 text-center">
                                ${freq}
                            </th>`
                            ).join('')}
                            <th class="w-20 border border-slate-200 px-2 py-2 text-center">
                                Overall
                            </th>
                            <th class="w-36 border border-slate-200 px-2 py-2 text-left">
                                Monitoring Note
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            body ||
                            '<tr><td colspan="12" class="border p-8 text-center text-slate-400">No Weekly IT monitoring rows available.</td></tr>'
                        }
                    </tbody>
                </table>
            </div>
        </section>`;
    },

    _renderGpmpMonthlyItFullFrequencyMonitoring(plan){
        const rows =
            Array.isArray(plan?.rows)
                ? plan.rows
                : [];

        const frequencies =
            ['D','W','M','Q','S','A'];

        /*
         * IT MONTHLY FULL-FREQUENCY MONITORING
         * ------------------------------------
         * Preserve the actual Monthly maintenance-plan structure:
         * Article → Component → Specific → Task
         *
         * Unlike the previous monthly_only renderer, do not hide D/W/Q/S/A.
         * Each frequency keeps its own percentage button and occurrence
         * drill-down/override behavior.
         */
        const articleRuns = [];

        rows.forEach((row,index)=>{
            const article =
                String(
                    row?.article ||
                    'IT / EQUIPMENT'
                ).trim();

            const component =
                String(
                    row?.component || ''
                ).trim();

            const specific =
                String(
                    row?.specific || ''
                ).trim();

            let articleRun =
                articleRuns[
                    articleRuns.length - 1
                ];

            if (
                !articleRun ||
                articleRun.article !== article
            ) {
                articleRun = {
                    article,
                    components: [],
                    rowCount: 0
                };
                articleRuns.push(articleRun);
            }

            let componentRun =
                articleRun.components[
                    articleRun.components.length - 1
                ];

            if (
                !componentRun ||
                componentRun.component !== component
            ) {
                componentRun = {
                    component,
                    specifics: [],
                    rowCount: 0
                };
                articleRun.components.push(
                    componentRun
                );
            }

            let specificRun =
                componentRun.specifics[
                    componentRun.specifics.length - 1
                ];

            if (
                !specificRun ||
                specificRun.specific !== specific
            ) {
                specificRun = {
                    specific,
                    items: [],
                    rowCount: 0
                };
                componentRun.specifics.push(
                    specificRun
                );
            }

            specificRun.items.push({
                row,
                index
            });

            specificRun.rowCount += 1;
            componentRun.rowCount += 1;
            articleRun.rowCount += 1;
        });

        let body = '';

        articleRuns.forEach(articleRun=>{
            let articlePrinted = false;

            articleRun.components.forEach(
                componentRun=>{
                    let componentPrinted = false;

                    componentRun.specifics.forEach(
                        specificRun=>{
                            let specificPrinted = false;

                            specificRun.items.forEach(
                                ({row,index})=>{
                                    const prescribed =
                                        (
                                            Array.isArray(
                                                row?.frequencies
                                            ) &&
                                            row.frequencies.length
                                                ? row.frequencies
                                                : frequencies
                                        ).map(
                                            value =>
                                                String(
                                                    value || ''
                                                ).toUpperCase()
                                        );

                                    const activeFrequencies =
                                        frequencies.filter(
                                            freq =>
                                                prescribed.includes(
                                                    freq
                                                )
                                        );

                                    const overall =
                                        this._gpmpMonitoringOverallForRowByFrequencies(
                                            index,
                                            plan,
                                            activeFrequencies
                                        );

                                    const overallTone =
                                        overall.x > 0
                                            ? 'border-red-200 bg-red-50 text-red-700'
                                            : overall.pending > 0
                                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                                : 'border-emerald-200 bg-emerald-50 text-emerald-700';

                                    const note =
                                        overall.x > 0
                                            ? 'Contains X / exception'
                                            : overall.pending > 0
                                                ? 'Pending occurrence(s)'
                                                : 'On track';

                                    body += `
                                    <tr class="hover:bg-slate-50/60">
                                        ${
                                            articlePrinted
                                                ? ''
                                                : `
                                        <td rowspan="${articleRun.rowCount}"
                                            class="w-24 border border-slate-200 bg-slate-50/70 px-2 py-2 align-top text-center text-[9px] font-black uppercase leading-4 text-slate-800">
                                            ${this._gpmpMonitoringEscape(
                                                articleRun.article ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            componentPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${componentRun.rowCount}"
                                            class="w-56 border border-slate-200 bg-white px-3 py-2 align-top text-[9px] font-black uppercase leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                componentRun.component ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            specificPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${specificRun.rowCount}"
                                            class="w-48 border border-slate-200 bg-slate-50/40 px-3 py-2 align-top text-[9px] font-bold leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                specificRun.specific ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        <td class="min-w-[300px] border border-slate-200 px-3 py-2 text-[9px] leading-4 text-slate-700 whitespace-normal [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                row.task ||
                                                '—'
                                            )}
                                        </td>

                                        ${frequencies.map(
                                            freq=>`
                                        <td class="w-20 border border-slate-200 p-1 text-center">
                                            ${
                                                prescribed.includes(
                                                    freq
                                                )
                                                    ? this._gpmpMonitoringCompactSummaryButton(
                                                        index,
                                                        freq,
                                                        plan,
                                                        false,
                                                        true
                                                    )
                                                    : '<div class="mx-auto flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-xs font-bold text-slate-300">—</div>'
                                            }
                                        </td>`
                                        ).join('')}

                                        <td class="w-20 border border-slate-200 px-2 py-2 text-center">
                                            <span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">
                                                ${
                                                    overall.required
                                                        ? `${overall.percent}%`
                                                        : '—'
                                                }
                                            </span>
                                        </td>

                                        <td class="w-36 border border-slate-200 px-2 py-2 text-[8px] leading-4 text-slate-500">
                                            ${note}
                                        </td>
                                    </tr>`;

                                    articlePrinted = true;
                                    componentPrinted = true;
                                    specificPrinted = true;
                                }
                            );
                        }
                    );
                }
            );
        });

        const year =
            Number(
                this._gpmpMonitoringState.year
            ) ||
            new Date().getFullYear();

        const month =
            Number(
                this._gpmpMonitoringState.month
            ) || 0;

        return `
        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            ${this._gpmpMonitoringPlanHeader(
                plan,
                `IT Monthly monitoring · ${this._gpmpMonitoringMonthLabels[month]} ${year}. Full D / W / M / Q / S / A frequencies restored from the maintenance plan. Click any percentage to open its detailed occurrences and Admin override.`
            )}

            <div class="overflow-x-auto p-3">
                <table class="w-full min-w-[1280px] table-fixed border-collapse text-[9px]">
                    <thead>
                        <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                            <th class="w-24 border border-slate-200 px-2 py-2">
                                Articles
                            </th>
                            <th class="w-56 border border-slate-200 px-3 py-2 text-left">
                                Component
                            </th>
                            <th class="w-48 border border-slate-200 px-3 py-2 text-left">
                                Specific
                            </th>
                            <th class="border border-slate-200 px-3 py-2 text-left">
                                Task
                            </th>
                            ${frequencies.map(
                                freq=>`
                            <th class="w-20 border border-slate-200 px-1 py-2 text-center">
                                ${freq}
                            </th>`
                            ).join('')}
                            <th class="w-20 border border-slate-200 px-2 py-2 text-center">
                                Overall
                            </th>
                            <th class="w-36 border border-slate-200 px-2 py-2 text-left">
                                Monitoring Note
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            body ||
                            '<tr><td colspan="12" class="border p-8 text-center text-slate-400">No IT Monthly monitoring rows available.</td></tr>'
                        }
                    </tbody>
                </table>
            </div>
        </section>`;
    },

    _renderGpmpAnnualItFullFrequencyMonitoring(plan){
        const rows =
            Array.isArray(plan?.rows)
                ? plan.rows
                : [];

        const frequencies =
            ['D','W','M','Q','S','A'];

        /*
         * IT ANNUAL FULL-FREQUENCY MONITORING
         * -----------------------------------
         * Preserve the Annual maintenance plan's full frequency matrix:
         * Article → Component → Specific → Task
         * with D / W / M / Q / S / A drill-downs.
         */
        const articleRuns = [];

        rows.forEach((row,index)=>{
            const article =
                String(
                    row?.article ||
                    'IT / EQUIPMENT'
                ).trim();

            const component =
                String(
                    row?.component || ''
                ).trim();

            const specific =
                String(
                    row?.specific || ''
                ).trim();

            let articleRun =
                articleRuns[
                    articleRuns.length - 1
                ];

            if (
                !articleRun ||
                articleRun.article !== article
            ) {
                articleRun = {
                    article,
                    components: [],
                    rowCount: 0
                };
                articleRuns.push(articleRun);
            }

            let componentRun =
                articleRun.components[
                    articleRun.components.length - 1
                ];

            if (
                !componentRun ||
                componentRun.component !== component
            ) {
                componentRun = {
                    component,
                    specifics: [],
                    rowCount: 0
                };
                articleRun.components.push(
                    componentRun
                );
            }

            let specificRun =
                componentRun.specifics[
                    componentRun.specifics.length - 1
                ];

            if (
                !specificRun ||
                specificRun.specific !== specific
            ) {
                specificRun = {
                    specific,
                    items: [],
                    rowCount: 0
                };
                componentRun.specifics.push(
                    specificRun
                );
            }

            specificRun.items.push({
                row,
                index
            });

            specificRun.rowCount += 1;
            componentRun.rowCount += 1;
            articleRun.rowCount += 1;
        });

        let body = '';

        articleRuns.forEach(articleRun=>{
            let articlePrinted = false;

            articleRun.components.forEach(
                componentRun=>{
                    let componentPrinted = false;

                    componentRun.specifics.forEach(
                        specificRun=>{
                            let specificPrinted = false;

                            specificRun.items.forEach(
                                ({row,index})=>{
                                    const prescribed =
                                        (
                                            Array.isArray(
                                                row?.frequencies
                                            ) &&
                                            row.frequencies.length
                                                ? row.frequencies
                                                : frequencies
                                        ).map(
                                            value =>
                                                String(
                                                    value || ''
                                                ).toUpperCase()
                                        );

                                    const activeFrequencies =
                                        frequencies.filter(
                                            freq =>
                                                prescribed.includes(
                                                    freq
                                                )
                                        );

                                    const overall =
                                        this._gpmpMonitoringOverallForRowByFrequencies(
                                            index,
                                            plan,
                                            activeFrequencies
                                        );

                                    const overallTone =
                                        overall.x > 0
                                            ? 'border-red-200 bg-red-50 text-red-700'
                                            : overall.pending > 0
                                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                                : 'border-emerald-200 bg-emerald-50 text-emerald-700';

                                    const note =
                                        overall.x > 0
                                            ? 'Contains X / exception'
                                            : overall.pending > 0
                                                ? 'Pending occurrence(s)'
                                                : 'On track';

                                    body += `
                                    <tr class="hover:bg-slate-50/60">
                                        ${
                                            articlePrinted
                                                ? ''
                                                : `
                                        <td rowspan="${articleRun.rowCount}"
                                            class="w-24 border border-slate-200 bg-slate-50/70 px-2 py-2 align-top text-center text-[9px] font-black uppercase leading-4 text-slate-800">
                                            ${this._gpmpMonitoringEscape(
                                                articleRun.article ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            componentPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${componentRun.rowCount}"
                                            class="w-56 border border-slate-200 bg-white px-3 py-2 align-top text-[9px] font-black uppercase leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                componentRun.component ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        ${
                                            specificPrinted
                                                ? ''
                                                : `
                                        <td rowspan="${specificRun.rowCount}"
                                            class="w-48 border border-slate-200 bg-slate-50/40 px-3 py-2 align-top text-[9px] font-bold leading-4 text-slate-700 [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                specificRun.specific ||
                                                '—'
                                            )}
                                        </td>`
                                        }

                                        <td class="min-w-[300px] border border-slate-200 px-3 py-2 text-[9px] leading-4 text-slate-700 whitespace-normal [overflow-wrap:anywhere]">
                                            ${this._gpmpMonitoringEscape(
                                                row.task ||
                                                '—'
                                            )}
                                        </td>

                                        ${frequencies.map(
                                            freq=>`
                                        <td class="w-20 border border-slate-200 p-1 text-center">
                                            ${
                                                prescribed.includes(
                                                    freq
                                                )
                                                    ? this._gpmpMonitoringCompactSummaryButton(
                                                        index,
                                                        freq,
                                                        plan,
                                                        false,
                                                        true
                                                    )
                                                    : '<div class="mx-auto flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-xs font-bold text-slate-300">—</div>'
                                            }
                                        </td>`
                                        ).join('')}

                                        <td class="w-20 border border-slate-200 px-2 py-2 text-center">
                                            <span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">
                                                ${
                                                    overall.required
                                                        ? `${overall.percent}%`
                                                        : '—'
                                                }
                                            </span>
                                        </td>

                                        <td class="w-36 border border-slate-200 px-2 py-2 text-[8px] leading-4 text-slate-500">
                                            ${note}
                                        </td>
                                    </tr>`;

                                    articlePrinted = true;
                                    componentPrinted = true;
                                    specificPrinted = true;
                                }
                            );
                        }
                    );
                }
            );
        });

        const year =
            Number(
                this._gpmpMonitoringState.year
            ) ||
            new Date().getFullYear();

        const month =
            Number(
                this._gpmpMonitoringState.month
            ) || 0;

        return `
        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            ${this._gpmpMonitoringPlanHeader(
                plan,
                `IT Annual monitoring · ${this._gpmpMonitoringMonthLabels[month]} ${year}. Full D / W / M / Q / S / A frequencies restored from the Annual maintenance plan. Click any percentage to open detailed occurrences and Admin override.`
            )}

            <div class="overflow-x-auto p-3">
                <table class="w-full min-w-[1280px] table-fixed border-collapse text-[9px]">
                    <thead>
                        <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                            <th class="w-24 border border-slate-200 px-2 py-2">
                                Articles
                            </th>
                            <th class="w-56 border border-slate-200 px-3 py-2 text-left">
                                Component
                            </th>
                            <th class="w-48 border border-slate-200 px-3 py-2 text-left">
                                Specific
                            </th>
                            <th class="border border-slate-200 px-3 py-2 text-left">
                                Task
                            </th>
                            ${frequencies.map(
                                freq=>`
                            <th class="w-20 border border-slate-200 px-1 py-2 text-center">
                                ${freq}
                            </th>`
                            ).join('')}
                            <th class="w-20 border border-slate-200 px-2 py-2 text-center">
                                Overall
                            </th>
                            <th class="w-36 border border-slate-200 px-2 py-2 text-left">
                                Monitoring Note
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            body ||
                            '<tr><td colspan="12" class="border p-8 text-center text-slate-400">No IT Annual monitoring rows available.</td></tr>'
                        }
                    </tbody>
                </table>
            </div>
        </section>`;
    },

    _renderGpmpArticleComponentGroupedMonitoring(plan,frequency='M',sectionTitle='FREQUENCY – MONTHLY'){
        const rows=Array.isArray(plan?.rows)?plan.rows:[];
        const freq=String(frequency||'M').toUpperCase();
        const articleRuns=[];
        rows.forEach((row,index)=>{
            const article=String(row?.article||plan?.name||'').trim();
            const component=String(row?.component||'').trim();
            let articleRun=articleRuns[articleRuns.length-1];
            if(!articleRun||articleRun.article!==article){
                articleRun={article,components:[],rowCount:0};
                articleRuns.push(articleRun);
            }
            let componentRun=articleRun.components[articleRun.components.length-1];
            if(!componentRun||componentRun.component!==component){
                componentRun={component,items:[],rowCount:0};
                articleRun.components.push(componentRun);
            }
            componentRun.items.push({row,index});
            componentRun.rowCount+=1;
            articleRun.rowCount+=1;
        });

        let body='';
        articleRuns.forEach(articleRun=>{
            let articlePrinted=false;
            articleRun.components.forEach(componentRun=>{
                let componentPrinted=false;
                componentRun.items.forEach(({row,index})=>{
                    const summary=this._gpmpMonitorSummaryForTask(index,freq,plan);
                    const overallTone=summary.x>0
                        ?'border-red-200 bg-red-50 text-red-700'
                        :summary.pending>0
                            ?'border-amber-200 bg-amber-50 text-amber-700'
                            :'border-emerald-200 bg-emerald-50 text-emerald-700';
                    const note=summary.x>0?'Contains X / exception':summary.pending>0?'Pending occurrence(s)':'On track';
                    body+=`<tr class="hover:bg-slate-50/60">
                        ${articlePrinted?'':`<td rowspan="${articleRun.rowCount}" class="w-24 border border-slate-200 px-2 py-2 align-top text-center text-[9px] font-black uppercase leading-4 text-slate-800">${this._gpmpMonitoringEscape(articleRun.article||'—')}</td>`}
                        ${componentPrinted?'':`<td rowspan="${componentRun.rowCount}" class="w-52 border border-slate-200 px-3 py-2 align-top text-[9px] font-bold leading-4 text-slate-700 [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(componentRun.component||'—')}</td>`}
                        <td class="w-36 border border-slate-200 px-2 py-2 text-[9px] font-semibold leading-4 text-slate-600 [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(row.specific||'—')}</td>
                        <td class="min-w-[280px] border border-slate-200 px-3 py-2 text-[9px] leading-4 text-slate-700 whitespace-normal [overflow-wrap:anywhere]">${this._gpmpMonitoringEscape(row.task||row.specific||'—')}</td>
                        <td class="w-28 border border-slate-200 p-1 text-center">${this._gpmpMonitoringCompactSummaryButton(index,freq,plan,true,true)}</td>
                        <td class="w-20 border border-slate-200 px-2 py-2 text-center"><span class="inline-flex rounded-full border ${overallTone} px-2 py-1 text-[9px] font-black">${summary.required?`${summary.percent}%`:'—'}</span></td>
                        <td class="w-36 border border-slate-200 px-2 py-2 text-[8px] leading-4 text-slate-500">${note}</td>
                    </tr>`;
                    articlePrinted=true;
                    componentPrinted=true;
                });
            });
        });

        return `<div class="overflow-x-auto">
            <table class="w-full min-w-[1040px] table-fixed border-collapse text-[9px]">
                <thead>
                    <tr class="bg-slate-100 text-[9px] font-black uppercase tracking-wide text-slate-600">
                        <th class="w-24 border border-slate-200 px-2 py-2">Articles</th>
                        <th class="w-52 border border-slate-200 px-3 py-2 text-left">Component</th>
                        <th class="w-36 border border-slate-200 px-2 py-2 text-left">Specific</th>
                        <th class="border border-slate-200 px-3 py-2 text-left">Task</th>
                        <th class="w-28 border border-slate-200 px-2 py-2 text-center">${this._gpmpMonitoringEscape(sectionTitle)}</th>
                        <th class="w-20 border border-slate-200 px-2 py-2 text-center">Overall</th>
                        <th class="w-36 border border-slate-200 px-2 py-2 text-left">Monitoring Note</th>
                    </tr>
                </thead>
                <tbody>${body||'<tr><td colspan="7" class="border p-8 text-center text-slate-400">No monitoring rows available.</td></tr>'}</tbody>
            </table>
        </div>`;
    },

    _renderGpmpPlumbingGroupedMatrix(plan,rows,frequency='W',sectionTitle='FREQUENCY – WEEKLY'){
        return this._renderGpmpCompactFrequencyTable(plan,rows,[frequency],{
            groupByComponent:true,
            sectionTitle,
            noteLabel:'Monitoring Note'
        });
    },

    _renderCurrentGpmpMonitoringPlan(){
        const plan=this._gpmpMonitoringCurrentPlan();
        if(this._gpmpMonitoringWorksheets[plan?.key])return this._renderGpmpWorksheetMonitoring(plan);
        const rows=Array.isArray(plan?.rows)?plan.rows:[];
        const type=plan?.templateType||'mixed';
        if(type==='mixed'){
            if(plan?.key==='weekly_it')return this._renderGpmpWeeklyItGroupedMonitoring(plan);
            return this._renderGpmpMixedMonitoring(plan);
        }
        const wrap=(content,subtitle)=>`<section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">${this._gpmpMonitoringPlanHeader(plan,subtitle)}<div class="space-y-5 p-4">${content}</div></section>`;
        if(type==='daily_only')return this._renderGpmpDailyGroupedMonitoring(plan);
        if(type==='monthly_only'){
            if(plan?.key==='monthly_it'){
                return this._renderGpmpMonthlyItFullFrequencyMonitoring(plan);
            }
            return wrap(this._renderGpmpCompactFrequencyTable(plan,rows,['M'],{sectionTitle:'FREQUENCY – MONTHLY'}),'Monthly-only monitoring. Percentages summarize monthly completion across January–December. Click Monthly to open detailed occurrences.');
        }
        if(type==='annual_only'){
            if(plan?.key==='annual_it'){
                return this._renderGpmpAnnualItFullFrequencyMonitoring(plan);
            }
            return wrap(this._renderGpmpCompactFrequencyTable(plan,rows,['A'],{sectionTitle:'FREQUENCY – ANNUAL'}),'Annual-only monitoring. Click Annual to open the yearly detail.');
        }
        if(type==='weekly_monthly'){
            if(plan?.key==='plumbing_pm'){
                const weeklyRows=rows.filter(r=>r.frequencies?.includes('W'));
                const monthlyRows=rows.filter(r=>r.frequencies?.includes('M'));
                return wrap(`
                    <div>
                        <div class="mb-2"><p class="text-[9px] font-black uppercase tracking-wide text-slate-500">FREQUENCY – WEEKLY</p><h4 class="mt-1 text-sm font-black text-slate-900">Plumbing Weekly Monitoring</h4></div>
                        ${this._renderGpmpPlumbingGroupedMatrix(plan,weeklyRows,'W','FREQUENCY – WEEKLY')}
                    </div>
                    <div>
                        <div class="mb-2"><p class="text-[9px] font-black uppercase tracking-wide text-slate-500">FREQUENCY – MONTHLY</p><h4 class="mt-1 text-sm font-black text-slate-900">Plumbing Monthly Monitoring</h4></div>
                        ${this._renderGpmpPlumbingGroupedMatrix(plan,monthlyRows,'M','FREQUENCY – MONTHLY')}
                    </div>`,'Click a percentage to see the checks recorded for each month.');
            }
            return wrap(`
                <div>
                    <div class="mb-2"><p class="text-[9px] font-black uppercase tracking-wide text-slate-500">FREQUENCY – WEEKLY</p></div>
                    ${this._renderGpmpCompactFrequencyTable(plan,rows.filter(r=>r.frequencies?.includes('W')),['W'])}
                </div>
                <div>
                    <div class="mb-2"><p class="text-[9px] font-black uppercase tracking-wide text-slate-500">FREQUENCY – MONTHLY</p></div>
                    ${this._renderGpmpCompactFrequencyTable(plan,rows.filter(r=>r.frequencies?.includes('M')),['M'])}
                </div>`,'This plan has separate Weekly and Monthly monitoring sections using percentage summaries based on the plan’s actual frequencies.');
        }
        return this._renderGpmpMixedMonitoring(plan);
    },

    _gpmpMonitoringOverrideDate(frequency,slotIndex,month=this._gpmpMonitoringState.month){
        const f=String(frequency||'').toUpperCase();
        const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
        const pad=n=>String(n).padStart(2,'0');
        const iso=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`;

        if(f==='D')return iso(year,month,Number(slotIndex)+1);
        if(f==='W'){
            const days=new Date(year,month+1,0).getDate();
            const day=Math.min(days,Number(slotIndex)*7+1);
            return iso(year,month,day);
        }
        if(f==='M')return iso(year,Number(slotIndex),1);
        if(f==='Q')return iso(year,Number(slotIndex)*3,1);
        if(f==='S')return iso(year,Number(slotIndex)*6,1);
        return iso(year,0,1);
    },
    _gpmpMonitoringNextOverrideStatus(current){
        const value=this._gpmpMonitoringNormalizeStatus(current);
        return value===''?'checked':(value==='checked'?'x':'');
    },
    _gpmpMonitoringOverrideRowKey(plan,row){
        if(!plan||!row)return'';
        if(plan.key==='daily_it')return this._gpmpMonitoringResolveDailyRowKey(row);
        if(plan.key==='weekly_it')return String(row?.id||row?.rowKey||'').trim();
        if(plan.key==='monthly_it'||plan.key==='annual_it')return String(row?.rowKey||row?.id||'').trim();
        return String(row?.rowKey||row?.id||'').trim();
    },
    _gpmpMonitoringFindItRecord(plan,period){
        if(plan.key==='daily_it')return this._gpmpDailyDatabaseRecord(period);
        const formType=this._gpmpMonitoringItFormType(plan);
        const cache=this._gpmpMonitoringDatabase;
        if(cache.indexedRecords!==cache.records){
            cache.indexedRecords=cache.records;
            cache.recordsByPeriod=new Map();
            for(const record of cache.records){
                const key=[record.formType||record.form_type,record.period].join(':');
                const existing=cache.recordsByPeriod.get(key);
                if(!existing||String(record.lastUpdated||record.last_updated||'')>=
                    String(existing.lastUpdated||existing.last_updated||'')){
                    cache.recordsByPeriod.set(key,record);
                }
            }
        }
        return cache.recordsByPeriod.get([formType,period].join(':'))||null;
    },
    async _gpmpMonitoringSaveItOverride(plan,row,frequency,slotIndex,status){
        const formType=this._gpmpMonitoringItFormType(plan);
        const freq=String(frequency||'').toUpperCase();
        const lower=freq.toLowerCase();
        const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
        const month=Number(this._gpmpMonitoringState.month)||0;
        const rowKey=this._gpmpMonitoringOverrideRowKey(plan,row);
        const periodKey=this._gpmpMonitoringItCalendar(plan,freq,year,month)[slotIndex]?.key;
        const period=plan.key==='daily_it'&&freq==='D'?periodKey:this._gpmpMonitoringChecklistDate(plan,year,month);
        const existing=this._gpmpMonitoringFindItRecord(plan,period);
        const recordId=String(
            existing?.recordId||
            existing?.record_id||
            [formType,'shared',period].join(':')
        ).trim();

        if(!formType||!rowKey||!periodKey||!period){
            return{success:false,error:'Unable to resolve the IT maintenance occurrence.'};
        }
        if(typeof api==='undefined'||typeof api.post!=='function'){
            return{success:false,error:'Maintenance database API is unavailable.'};
        }

        const savedBy=String(
            window.currentUser?.name||
            window.currentUser?.fullName||
            window.currentUser?.displayName||
            'Admin'
        ).trim();
        const savedByRole=String(window.currentUser?.role||'admin');

        const logicalRecordId=[formType,'shared',period].join(':');
        const auditTask={task:row.task,specific:row.specific,component:row.component};
        const payload={
            form_type:formType,formType,role:'shared',period,recordId,rowKey,
            frequency:lower,freq:lower,periodKey,status,auditTask,
            saved_by:savedBy,savedBy,saved_by_role:savedByRole
        };
        const result = await api.post('saveITMaintenanceFrequencyPeriod', payload);
        if(!result?.success)return result;

        const savedRecord={
            ...result,
            recordId:result.recordId||recordId,
            logicalRecordId:result.logicalRecordId||logicalRecordId,
            formType,formName:result.formName||plan.title,role:'shared',period,
            savedBy:result.savedBy||savedBy,savedByRole:result.savedByRole||savedByRole,
            lastUpdated:result.lastUpdated||new Date().toISOString(),
            data:this._gpmpMonitoringRecordData(result)
        };
        this._gpmpMonitoringApplyItRecord(savedRecord,year);

        const cloud=typeof maintenanceCloud!=='undefined'?maintenanceCloud:window.maintenanceCloud;
        try{
            cloud?._broadcastSavedRecord?.(savedRecord,result);
        }catch(error){
            console.warn('[GPMP Admin Override] Cross-tab broadcast failed:',error);
        }
        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
            detail:{formType,period,periodKey,rowKey,frequency:lower,record:savedRecord,source:'gpmp-admin-override'}
        }));
        return result;
    },
    _gpmpMonitoringApplyItRecord(record,year){
        const cache=this._gpmpMonitoringDatabase;
        if(Number(cache.year)===year){
            const index=cache.records.findIndex(item=>
                (item.formType||item.form_type)===record.formType&&item.period===record.period
            );
            const existing=cache.records[index];
            cache.indexedRecords=null;
            cache.longFrequencyHistory=null;
            if(!existing)cache.records.push(record);
            else if(Date.parse(record.lastUpdated)>=(Date.parse(existing.lastUpdated||existing.last_updated)||0)){
                cache.records[index]=record;
            }
        }

        const daily=this._gpmpDailyDatabase;
        const dailyMonth=year+'-'+String(daily.month+1).padStart(2,'0');
        if(record.formType==='it_daily_monitoring'&&daily.year===year&&record.period.startsWith(dailyMonth+'-')){
            const existing=daily.recordsByPeriod[record.period];
            if(!existing||Date.parse(record.lastUpdated)>=(Date.parse(existing.lastUpdated||existing.last_updated)||0)){
                daily.recordsByPeriod[record.period]=record;
            }
        }
    },
    async overrideGpmpMonitoringOccurrence(taskIndex,frequency,slotIndex,button=null,month=this._gpmpMonitoringState.month){
        const plan=this._gpmpMonitoringCurrentPlan();
        const row=plan?.rows?.[Number(taskIndex)];
        const freq=String(frequency||'').toUpperCase();
        const slot=Number(slotIndex);
        if(!plan||!row||!row.frequencies.includes(freq)||!Number.isInteger(slot)||button?.dataset.gpmpOverridePending==='1')return;
        const isItPlan=this._gpmpMonitoringIsItPlan(plan);

        const schedule=this._gpmpMonitorFrequencySchedule(
            freq,
            Number(this._gpmpMonitoringState.year)||new Date().getFullYear(),
            month,
            plan
        );
        if(!schedule[slot]||(!isItPlan&&schedule[slot].locked))return;

        const current=this._gpmpMonitoringStatusForOccurrence(
            Number(taskIndex),freq,slot,plan,false,month
        );
        if(current==='loading'||current==='locked')return;

        const next=this._gpmpMonitoringNextOverrideStatus(current);
        const date=this._gpmpMonitoringOverrideDate(plan.key==='plumbing_pm'?'M':freq,slot,month);
        const lower=freq.toLowerCase();
        let result=null;
        const buttonLabel=button?.querySelector('[data-gpmp-override-label]');

        try{
            if (!isItPlan && button) {
                button.dataset.gpmpOverridePending = '1';
                button.disabled = true;
                button.setAttribute('aria-busy','true');
                if (buttonLabel) buttonLabel.textContent = 'Saving?';
            }
            if(isItPlan){
                const saving = this._gpmpMonitoringSaveItOverride(plan,row,freq,slot,next);
                this._refreshGpmpMonitoringPage();
                result = await saving;
            }else if(plan.key==='housekeeping_pm'){
                const mod=window.housekeepingScheduleShared;
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')throw new Error('Housekeeping override bridge is unavailable.');

                result=await mod.applyGpmpStatusUpdate({
                    rowId:row.id,
                    componentIndex:row.componentIndex,
                    taskIndex:row.taskIndex,
                    freq:lower,
                    status:next,
                    date,
                    periodKey:schedule[slot].key
                });
            }else if(plan.key==='waste_disposal_pm'){
                const mod=window.WasteDisposalSchedule;
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')throw new Error('Waste Disposal override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({taskId:row.id,monthIndex:month,weekIndex:slot,status:next,date});
            }else if(plan.key==='building_grounds_pm'){
                const mod=window.BuildingGroundsSchedule;
                const match=String(row?.id||'').match(/^building-(\d+)-(\d+)$/);
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function'||!match)throw new Error('Building & Grounds override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({groupIndex:Number(match[1]),monthIndex:freq==='M'?slot:month,rowId:row.rowId,rowIndex:Number(match[2]),slotIndex:slot,status:next,date});
            }else if(plan.key==='plumbing_pm'){
                const mod=window.plumbingScheduleShared;
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')throw new Error('Plumbing override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({group:freq==='W'?'weekly':'monthly',rowIndex:row.rowKey,monthIndex:slot,status:next,date});
            }else if(plan.key==='lighting_pm'){
                const mod=window.lightingScheduleShared;
                const match=String(row?.id||'').match(/^lighting-(\d+)$/);
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function'||!match)throw new Error('Lighting override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({rowId:row.rowId,rowIndex:Number(match[1]),freq:lower,status:next,date});
            }else if(plan.key==='aircon_pm'){
                const mod=window.airconScheduleShared;
                const match=String(row?.id||'').match(/^aircon-(w|q)-(\d+)$/);
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function'||!match)throw new Error('Air Conditioning override bridge is unavailable.');
                const weeklyTarget=freq==='W'?{monthIndex:month,weekIndex:slot}:{};
                result=await mod.applyGpmpStatusUpdate({section:match[1]==='w'?'weekly':'quarterly',rowId:row.rowId,rowIndex:Number(match[2]),slotIndex:slot,...weeklyTarget,status:next,date});
            }else if(plan.key==='biometric_pm'){
                const mod=window.BiometricSchedule;
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')throw new Error('Biometric override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({taskId:row.id,section:'daily',monthIndex:month,dayIndex:slot,status:next,date});
            }else if(plan.key==='vehicle_pm'){
                const mod=window.vehicleScheduleShared;
                const match=String(row?.id||'').match(/^vehicle-(\d+)$/);
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function'||!match)throw new Error('Vehicle override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({rowId:row.rowId,rowIndex:Number(match[1]),freq:lower,status:next,date});
            }else if(plan.key==='generator_pm'){
                const mod=window.generatorScheduleShared;
                if(!mod||typeof mod.applyGpmpStatusUpdate!=='function')throw new Error('Generator override bridge is unavailable.');
                result=await mod.applyGpmpStatusUpdate({quarterIndex:slot,status:next,date});
            }else{
                throw new Error('This maintenance plan does not expose an Admin override bridge yet.');
            }

            if(!result?.success){
                throw new Error(result?.error||result?.message||'Admin override could not be saved.');
            }

            const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
            if(plan.key==='building_grounds_pm'){
                await this.refreshBuildingGroundsMonitoringFromDatabase({
                    year,
                    force:true
                });
            }

            /*
             * HOUSEKEEPING PASS 98:
             * Do not perform a second immediate database GET here.
             * applyGpmpStatusUpdate() already saved the authoritative occurrence
             * and updated/broadcast the shared Housekeeping state. Rebuilding the
             * GPMP page from that shared state avoids duplicate GET timeouts.
             */
            this._refreshGpmpMonitoringPage();
            console.info('[GPMP Admin Override] Database occurrence saved',{plan:plan.key,frequency:freq,slot,next});
        }catch(error){
            console.error('[GPMP Admin Override] Save failed:',error);
            alert(error?.message||'Unable to save the Admin monitoring override.');
        }finally{
            if (!isItPlan && button) {
                delete button.dataset.gpmpOverridePending;
                button.disabled = false;
                button.removeAttribute('aria-busy');
                if (buttonLabel) buttonLabel.textContent = 'Admin Override';
            }
        }
    },
    _renderGpmpMonitoringDetail(){
        const detail=this._gpmpMonitoringState.detail;
        if(!detail)return '';
        const plan=this._gpmpMonitoringCurrentPlan();
        const task=plan?.rows?.[detail.taskIndex];
        if(!task)return '';
        const frequency=detail.frequency;
        if(!Array.isArray(task.frequencies)||!task.frequencies.includes(frequency))return '';


        const s=this._gpmpMonitoringState,year=Number(s.year)||new Date().getFullYear(),month=Number(s.month)||0;
        const itCalendar=this._gpmpMonitoringIsItPlan(plan)?this._gpmpMonitoringItCalendar(plan,frequency,year,month):null;
        const schedule=this._gpmpMonitorFrequencySchedule(frequency,year,month,plan);
        const showMonth=!plan.oneCheckPerFrequency&&plan.key!=='plumbing_pm'&&(frequency==='D'||frequency==='W');
        const periodTitle=showMonth?`${this._gpmpMonitoringMonthLabels[month]} ${year}`:`CY ${year}`;
        const cells=schedule.map((slot,slotIndex)=>{
            const status=this._gpmpMonitoringStatusForOccurrence(detail.taskIndex,frequency,slotIndex,plan,itCalendar?false:slot.locked);
            const config=status==='checked'
                ?['✓','border-emerald-200 bg-emerald-50 text-emerald-700','Completed']
                :status==='x'
                    ?['X','border-red-200 bg-red-50 text-red-700','Not accomplished']
                    :status==='locked'
                        ?['—','border-slate-200 bg-slate-100 text-slate-400','Not applicable']
                        :status==='no_record'
                            ?['—','border-slate-200 bg-slate-50 text-slate-400','No record']
                            :status==='loading'
                                ?['…','border-blue-200 bg-blue-50 text-blue-600','Loading']
                                :['—','border-amber-200 bg-amber-50 text-amber-700','Blank / pending'];
            const canOverride=status!=='locked'&&status!=='loading';
            if((itCalendar?.[slotIndex]??slot).due===false)config[2]='Upcoming · '+config[2];
            return `<button type="button" ${canOverride?`onclick="views.overrideGpmpMonitoringOccurrence(${detail.taskIndex},'${frequency}',${slotIndex},this)"`:'disabled'} class="rounded-lg border ${config[1]} p-2 text-center transition ${canOverride?'cursor-pointer hover:ring-2 hover:ring-blue-300':'cursor-not-allowed'}" title="${canOverride?'Admin override: click to cycle Pending → ✓ → X → Pending':this._gpmpMonitoringEscape(config[2])}"><div class="text-[9px] font-black uppercase">${this._gpmpMonitoringEscape(slot.label)}</div>${slot.sub?`<div class="mt-0.5 text-[8px] opacity-70">${this._gpmpMonitoringEscape(slot.sub)}</div>`:''}<div class="my-2 text-lg font-black">${config[0]}</div><div class="text-[8px] font-bold uppercase">${config[2]}</div>${canOverride?'<div data-gpmp-override-label class="mt-1 text-[7px] font-black uppercase tracking-wide opacity-70">Admin Override</div>':''}</button>`;
        }).join('');
        return `<section class="overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm">
            <div class="flex items-start justify-between gap-4 border-b border-blue-100 bg-blue-50 px-4 py-3">
                <div><p class="text-[9px] font-black uppercase tracking-wide text-blue-600">${this._gpmpMonitoringEscape(plan?.name||'Maintenance')} · ${this._gpmpMonitoringFrequencyLabel(frequency)} Monitoring Detail · ${periodTitle}</p><h4 class="mt-1 text-sm font-black text-slate-900">${this._gpmpMonitoringEscape(task.component||task.article||'')}</h4><p class="mt-1 text-[11px] text-slate-600">${this._gpmpMonitoringEscape(task.task||'')}</p></div>
                <button type="button" onclick="views.closeGpmpMonitoringDetail()" class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="border-b border-blue-100 bg-blue-50/40 px-4 py-2 text-[9px] font-semibold text-blue-700"><i class="fa-solid fa-user-shield mr-1"></i> Admin override enabled. Click an applicable occurrence to cycle <strong>Pending → ✓ → X → Pending</strong>. Changes are saved to the maintenance record.</div>
            <div class="grid gap-2 p-4 sm:grid-cols-4 lg:grid-cols-8 xl:grid-cols-12">${cells}</div>
        </section>`;
    },
    _gpmpMonitoringPlanTotals(plan=null){
        const currentPlan=plan||this._gpmpMonitoringCurrentPlan();
        let required=0,completed=0,x=0,pending=0,noRecord=0;
        let sharedCounted=false;
        (currentPlan?.rows||[]).forEach((row,index)=>{
            (row?.frequencies||[]).forEach(freq=>{
                if(freq===currentPlan.sharedFrequency){
                    if(sharedCounted)return;
                    sharedCounted=true;
                }
                const s=this._gpmpMonitorSummaryForTask(index,freq,currentPlan);
                required+=s.required;
                completed+=s.completed;
                x+=s.x;
                pending+=s.pending;
                noRecord+=Number(s.noRecord)||0;
            });
        });
        return {
            required,
            completed,
            x,
            pending,
            noRecord,
            percent:required?Math.round(completed/required*100):0
        };
    },
    _refreshGpmpMonitoringPage(){
        if (router.getSavedView() !== 'gpmp_monitoring') return;
        const table=document.getElementById('gpmp-monitoring-main-table');
        if(table){
            const worksheet=table.querySelector('[data-gpmp-worksheet]');
            const positions=worksheet?.dataset.gpmpWorksheet===this._gpmpMonitoringState.plan
                ?[...worksheet.querySelectorAll('.overflow-x-auto')].map(node=>node.scrollLeft):[];
            table.innerHTML=this._renderCurrentGpmpMonitoringPlan();
            table.querySelectorAll('[data-gpmp-worksheet] .overflow-x-auto').forEach((node,index)=>{
                if(positions[index])node.scrollLeft=positions[index];
            });
        }
        const detail=document.getElementById('gpmp-monitoring-detail-host');
        if(detail)detail.innerHTML=this._renderGpmpMonitoringDetail();
        const plan=this._gpmpMonitoringCurrentPlan();
        const totals=this._gpmpMonitoringPlanTotals(plan);
        const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=String(value);};
        set('gpmp-monitoring-task-count',(plan?.rows||[]).length);
        set('gpmp-monitoring-completed',totals.completed);
        set('gpmp-monitoring-pending',totals.pending);
        set('gpmp-monitoring-exceptions',totals.x);
        set('gpmp-monitoring-compliance',totals.required?totals.percent+'%':'—');

        const isItPlan=this._gpmpMonitoringIsItPlan(plan);
        set('gpmp-monitoring-pending-note',isItPlan?'Due checks without a recorded result':'Selected monitoring scope');
        set('gpmp-monitoring-compliance-note',isItPlan?'Completed checks out of due checks':'Calculated from saved records');
        const checklistHost=document.getElementById('gpmp-monitoring-checklist-period');
        if(checklistHost){
            const checklistPeriod=this._renderGpmpChecklistPeriod(plan);
            checklistHost.innerHTML=checklistPeriod;
            checklistHost.hidden=!checklistPeriod;
        }
        const sourceStatus=document.getElementById('gpmp-monitoring-source-status');
        if(sourceStatus&&plan.formType){
            const loading=this._gpmpMonitoringLinkedPlanLoading(plan);
            sourceStatus.textContent=loading?`Loading ${plan.name} maintenance records…`:`Maintenance worksheet · ${plan.name}`;
        }else if(sourceStatus&&!this._gpmpMonitoringDatabase.loading){
            const year=Number(this._gpmpMonitoringState.year)||new Date().getFullYear();
            if(this._gpmpMonitoringState.plan==='daily_it'){
                const daily=this._gpmpDailyDatabase||{};
                if(daily.loading){
                    sourceStatus.textContent='Loading Daily IT records directly from Maintenance_Forms...';
                }else if(
                    Number(daily.year)===year &&
                    Number(daily.month)===Number(this._gpmpMonitoringState.month) &&
                    !daily.error
                ){
                    const count=Object.keys(daily.recordsByPeriod||{}).length;
                    sourceStatus.textContent=`Daily database synchronized · ${count} actual Maintenance_Forms dated record${count===1?'':'s'} for ${this._gpmpMonitoringMonthLabels[Number(this._gpmpMonitoringState.month)]} ${year}`;
                }else if(daily.error){
                    sourceStatus.textContent=`Daily database unavailable · ${daily.error}`;
                }
            }else if(Number(this._gpmpMonitoringDatabase.year)===year){
                sourceStatus.textContent=`Database synchronized · ${(this._gpmpMonitoringDatabase.records||[]).length} IT maintenance record${(this._gpmpMonitoringDatabase.records||[]).length===1?'':'s'} for CY ${year}`;
            }else if(this._gpmpMonitoringDatabase.error){
                sourceStatus.textContent=`Database unavailable · ${this._gpmpMonitoringDatabase.error}`;
            }
        }
        document.querySelectorAll('[data-gpmp-monitoring-plan]').forEach(button=>{
            const active=button.dataset.gpmpMonitoringPlan===this._gpmpMonitoringState.plan;
            button.classList.toggle('ring-2',active);
            button.classList.toggle('ring-blue-400',active);
            button.classList.toggle('bg-blue-50',active);
        });
    },
    _renderGpmpChecklistPeriod(plan){
        if(!this._gpmpMonitoringIsItPlan(plan)||plan.key==='daily_it')return '';
        const {year,month}=this._gpmpMonitoringState;
        const selected=this._gpmpMonitoringChecklistDate(plan,year,month);
        if(plan.key!=='weekly_it'){
            return `<p class="text-xs text-slate-600">Checklist record · ${selected}</p>`;
        }
        const dates=this._gpmpMonitoringWeeklyPeriods(year,month);
        const options=dates.map(date=>`<option value="${date}" ${selected===date?'selected':''}>${date}</option>`).join('');
        return `<label class="flex items-center gap-2 text-xs font-semibold">Weekly checklist date
            <select class="rounded border border-slate-300 px-2 py-1" onchange="views.setGpmpChecklistDate(this.value)">${options}</select></label>`;
    },
    _saveGpmpMonitoringScope() {
        const { year, month, plan, checklistDate } = this._gpmpMonitoringState;
        router.savePageState('admin_gpmp_monitoring', JSON.stringify({ year, month, plan, checklistDate }));
    },
    _restoreGpmpMonitoringScope(plans) {
        const saved = router.getPageState('admin_gpmp_monitoring');
        if (!saved) return;
        try {
            const { year, month, plan, checklistDate } = JSON.parse(saved);
            if (!Number.isInteger(year) || year < 2020 || year > 2100 ||
                !Number.isInteger(month) || month < 0 || month > 11 ||
                !plans.some(item => item.key === plan)) return;
            Object.assign(this._gpmpMonitoringState, {
                year, month, plan,
                checklistDate: /^\d{4}-\d{2}-\d{2}$/.test(checklistDate) ? checklistDate : null
            });
        } catch (error) {
            console.warn('Unable to restore the GPMP monitoring selection.', error);
        }
    },
    setGpmpChecklistDate(value){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return;
        this._gpmpMonitoringState.checklistDate=value;
        this._gpmpMonitoringState.detail=null;
        this._saveGpmpMonitoringScope();
        this._refreshGpmpMonitoringPage();
    },
    setGpmpMonitoringPlan(value){
        const key=String(value||'').trim();
        const plans=this._gpmpMonitoringPlanCatalog();
        const plan=plans.find(plan=>plan.key===key);
        if(!plan)return;
        if(this._gpmpMonitoringState.plan!==key)this._gpmpMonitoringState.checklistDate=null;
        this._gpmpMonitoringState.plan=key;
        this._gpmpMonitoringState.detail=null;
        this._saveGpmpMonitoringScope();
        void this._refreshGpmpMonitoringLinkedPlan(plan);
        this._refreshGpmpMonitoringPage();
        if(key==='daily_it'){
            void this.refreshGpmpDailyMonthFromDatabase({
                year:Number(this._gpmpMonitoringState.year),
                month:Number(this._gpmpMonitoringState.month)
            });
        }
    },
    openGpmpMonitoringDetail(taskIndex,frequency){
        const freq=String(frequency||'D').toUpperCase();
        this._gpmpMonitoringState.detail={taskIndex:Number(taskIndex)||0,frequency:freq};
        this._refreshGpmpMonitoringPage();

        const plan=this._gpmpMonitoringCurrentPlan();
        if(plan?.key==='daily_it'&&freq==='D'){
            void this.refreshGpmpDailyMonthFromDatabase({
                year:Number(this._gpmpMonitoringState.year),
                month:Number(this._gpmpMonitoringState.month)
            });
        }

        requestAnimationFrame(()=>document.getElementById('gpmp-monitoring-detail-host')?.scrollIntoView({behavior:'smooth',block:'start'}));
    },
    closeGpmpMonitoringDetail(){this._gpmpMonitoringState.detail=null;this._refreshGpmpMonitoringPage();},
    setGpmpMonitoringMonth(value){
        const m=Number(value);
        if(Number.isInteger(m)&&m>=0&&m<=11){
            this._gpmpMonitoringState.month=m;
            this._gpmpMonitoringState.checklistDate=null;
            this._gpmpMonitoringState.detail=null;
            this._saveGpmpMonitoringScope();
            this._refreshGpmpMonitoringPage();
            if(this._gpmpMonitoringState.plan==='daily_it'){
                void this.refreshGpmpDailyMonthFromDatabase({
                    year:Number(this._gpmpMonitoringState.year),
                    month:m
                });
            }
        }
    },
    setGpmpMonitoringYear(value){
        const y=Number(value);
        if(!Number.isInteger(y)||y<2020||y>2100)return;
        this._gpmpMonitoringState.year=y;
        this._gpmpMonitoringState.checklistDate=null;
        this._gpmpMonitoringState.detail=null;
        this._saveGpmpMonitoringScope();
        this._gpmpMonitoringDatabase={year:0,records:[],loadedAt:0,loading:false,error:'',source:''};
        this._gpmpDailyDatabase={year:0,month:-1,recordsByPeriod:{},loadedAt:0,loading:false,error:''};
        this._refreshGpmpMonitoringPage();
        void this.refreshGpmpMonitoringFromDatabase({year:y,force:true});
        if(this._gpmpMonitoringState.plan==='daily_it'){
            void this.refreshGpmpDailyMonthFromDatabase({
                year:y,
                month:Number(this._gpmpMonitoringState.month)
            });
        }
    },
    gpmpMonitoring(){
        document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));
        document.getElementById('nav-gpmp_monitoring')?.classList.add('active');
        const title=document.getElementById('page-title');if(title)title.textContent='GPMP Monitoring';
        const plans=this._gpmpMonitoringPlanCatalog();
        this._restoreGpmpMonitoringScope(plans);
        const s=this._gpmpMonitoringState,currentYear=new Date().getFullYear();
        const years=Array.from({length:7},(_,i)=>currentYear-3+i).map(y=>`<option value="${y}" ${Number(s.year)===y?'selected':''}>${y}</option>`).join('');
        const months=this._gpmpMonitoringMonthLabels.map((m,i)=>`<option value="${i}" ${Number(s.month)===i?'selected':''}>${m}</option>`).join('');
        const currentPlan=this._gpmpMonitoringCurrentPlan();
        const grouped=[
            ['IT EQUIPMENT MONITORING',['daily_it','weekly_it','monthly_it','annual_it']],
            ['EQUIPMENT / MECHANICAL MAINTENANCE',['vehicle_pm','aircon_pm','generator_pm','lighting_pm','plumbing_pm']],
            ['GENERAL / FACILITY MAINTENANCE',['building_grounds_pm','housekeeping_pm','biometric_pm','waste_disposal_pm']]
        ];

        const groupedPlanOptions=grouped.map(([label,keys])=>{
            const options=keys
                .map(key=>plans.find(plan=>plan.key===key))
                .filter(Boolean)
                .map(plan=>`<option value="${plan.key}" ${plan.key===currentPlan?.key?'selected':''}>${this._gpmpMonitoringEscape(plan.name)}</option>`)
                .join('');
            return options?`<optgroup label="${this._gpmpMonitoringEscape(label)}">${options}</optgroup>`:'';
        }).join('');

        const selectedGroup=(grouped.find(([,keys])=>keys.includes(currentPlan?.key))||[])[0]||'IT EQUIPMENT MONITORING';
        const selectedGroupCount=((grouped.find(([label])=>label===selectedGroup)||[])[1]||[])
            .filter(key=>plans.some(plan=>plan.key===key)).length;
        const totals=this._gpmpMonitoringPlanTotals(currentPlan);
        const checklistPeriod=this._renderGpmpChecklistPeriod(currentPlan);

        ui.render(`<div class="space-y-5">
            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div class="flex flex-col gap-4 border-b border-slate-200 bg-gradient-to-r from-blue-50 via-white to-white px-5 py-5 xl:flex-row xl:items-center xl:justify-between">
                    <div class="flex items-start gap-4"><div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"><i class="fa-solid fa-clipboard-check text-lg"></i></div><div><div class="flex flex-wrap items-center gap-2"><h2 class="text-xl font-black text-slate-900">GPMP Monitoring Center</h2><span class="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-blue-700">Admin Monitoring</span></div><p class="mt-1 max-w-3xl text-sm text-slate-500">Select a percentage to see details or a worksheet cell to update a check.</p><p id="gpmp-monitoring-source-status" class="mt-2 text-[10px] font-semibold text-blue-600">Loading IT maintenance records from database...</p></div></div>
                    <div class="grid grid-cols-2 gap-2"><label><span class="mb-1 block text-[9px] font-black uppercase text-slate-400">Year</span><select onchange="views.setGpmpMonitoringYear(this.value)" class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold">${years}</select></label><label><span class="mb-1 block text-[9px] font-black uppercase text-slate-400">Month</span><select onchange="views.setGpmpMonitoringMonth(this.value)" class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold">${months}</select></label></div>
                </div>
                <div class="px-5 py-4">
                    <div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(360px,1fr)_auto] lg:items-end">
                        <label class="block">
                            <span class="mb-1.5 flex items-center gap-2 text-[9px] font-black uppercase tracking-wide text-slate-400">
                                <i class="fa-solid ${currentPlan?.icon||'fa-list-check'} text-slate-400"></i>
                                Monitoring Plan
                            </span>
                            <select
                                id="gpmp-monitoring-plan-selector"
                                onchange="views.setGpmpMonitoringPlan(this.value)"
                                class="h-12 w-full rounded-2xl border-2 border-blue-300 bg-white px-4 text-sm font-black text-slate-800 outline-none transition hover:border-blue-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                                ${groupedPlanOptions}
                            </select>
                        </label>

                        <div class="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[10px] font-bold text-slate-500">
                            <span class="rounded-full bg-white px-2.5 py-1 text-[9px] font-black text-slate-700 shadow-sm">${this._gpmpMonitoringEscape(selectedGroup)}</span>
                            <span class="mx-1 h-4 w-px bg-slate-200"></span>
                            <span>${selectedGroupCount} in group</span>
                            <span class="mx-1 h-4 w-px bg-slate-200"></span>
                            <span>${plans.length} total</span>
                        </div>
                    </div>
                </div>
            </section>
            <div id="gpmp-monitoring-checklist-period" ${checklistPeriod?'':'hidden'}>${checklistPeriod}</div>
            <section class="grid grid-cols-2 gap-3 md:grid-cols-5">
                <div class="rounded-xl border border-slate-200 bg-white p-4"><p class="text-[9px] font-black uppercase text-slate-400">Tasks in Plan</p><p id="gpmp-monitoring-task-count" class="mt-1 text-2xl font-black text-slate-900">${currentPlan?.rows?.length||0}</p><p class="text-[9px] text-slate-400">${this._gpmpMonitoringEscape(currentPlan?.name||'')}</p></div>
                <div class="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"><p class="text-[9px] font-black uppercase text-emerald-600">Completed</p><p id="gpmp-monitoring-completed" class="mt-1 text-2xl font-black text-emerald-700">${totals.completed}</p><p id="gpmp-monitoring-completed-note" class="text-[9px] text-emerald-600">${currentPlan?.key==='daily_it'?'Saved ✓ statuses only':'Database-confirmed occurrences'}</p></div>
                <div class="rounded-xl border border-amber-200 bg-amber-50/50 p-4"><p id="gpmp-monitoring-pending-label" class="text-[9px] font-black uppercase text-amber-600">Pending</p><p id="gpmp-monitoring-pending" class="mt-1 text-2xl font-black text-amber-700">${totals.pending}</p><p id="gpmp-monitoring-pending-note" class="text-[9px] text-amber-600">Selected monitoring scope</p></div>
                <div class="rounded-xl border border-red-200 bg-red-50/50 p-4"><p class="text-[9px] font-black uppercase text-red-600">Exceptions</p><p id="gpmp-monitoring-exceptions" class="mt-1 text-2xl font-black text-red-700">${totals.x}</p><p class="text-[9px] text-red-600">X / not accomplished</p></div>
                <div class="col-span-2 rounded-xl border border-blue-200 bg-blue-50/50 p-4 md:col-span-1"><p class="text-[9px] font-black uppercase text-blue-600">Compliance</p><p id="gpmp-monitoring-compliance" class="mt-1 text-2xl font-black text-blue-700">${totals.required?totals.percent+'%':'—'}</p><p id="gpmp-monitoring-compliance-note" class="text-[9px] text-blue-600">Calculated from saved records</p></div>
            </section>
            <div id="gpmp-monitoring-main-table">${this._renderCurrentGpmpMonitoringPlan()}</div>
            <div id="gpmp-monitoring-detail-host">${this._renderGpmpMonitoringDetail()}</div>
            <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[10px] leading-5 text-slate-500"><b class="text-slate-700">Database rule:</b> IT progress counts due checks for the selected checklist. A due Daily date without a saved record counts as pending.</p></section>
        </div>`);
        const navigation = router.navigation;
        requestAnimationFrame(()=>{
            if (!router.isCurrentNavigation(navigation, 'gpmp_monitoring')) return;
            this._refreshGpmpMonitoringPage();
            void this.refreshGpmpMonitoringFromDatabase({
                year:Number(this._gpmpMonitoringState.year),
                force:true
            });
            if(this._gpmpMonitoringState.plan==='daily_it'){
                void this.refreshGpmpDailyMonthFromDatabase({
                    year:Number(this._gpmpMonitoringState.year),
                    month:Number(this._gpmpMonitoringState.month)
                });
            }
        });
    },

    /* Audit Trail - Mock UI bridge */
    auditTrail() {
        const moduleReady =
            typeof auditTrailAdmin !== 'undefined' &&
            auditTrailAdmin &&
            typeof auditTrailAdmin.renderView === 'function';

        if (!moduleReady) {
            const html = `
                <div class="space-y-5 pb-8">
                    <section class="rounded-xl border border-red-200 bg-red-50 p-5 shadow-sm">
                        <div class="flex items-start gap-3">
                            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                                <i class="fa-solid fa-triangle-exclamation"></i>
                            </div>
                            <div>
                                <h2 class="text-base font-bold text-red-900">Audit Trail module is not loaded</h2>
                                <p class="mt-1 text-sm leading-6 text-red-700">
                                    Add <code class="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">js/audit/auditTrailAdmin.js</code>
                                    before <code class="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">viewsAdmin.js</code>
                                    in the Admin page.
                                </p>
                            </div>
                        </div>
                    </section>
                </div>
            `;
            ui.render(html);
            return;
        }

        document.querySelectorAll('.nav-item').forEach(item=>item.classList.remove('active'));
        document.getElementById('nav-audit_trail')?.classList.add('active');
        ui.setPageTitle('Audit Trail');
        ui.render(auditTrailAdmin.renderView());
        const navigation = router.navigation;
        window.requestAnimationFrame(() => {
            if (!router.isCurrentNavigation(navigation, 'audit_trail')) return;
            try {
                auditTrailAdmin.initialize?.();
            } catch (error) {
                console.error('Audit Trail initialization failed:', error);
            }
        });
    },

    maintenance() {
        const maintenanceForms = ['weekly_it', 'it_daily', 'it_monthly', 'it_annual', 'plumbing_pm', 'vehicle_pm', 'aircon_pm', 'generator_pm', 'lighting_pm', 'monthly_pm', 'housekeeping_pm', 'building_grounds_pm', 'biometric-preventive-maintenance', 'waste-disposal-maintenance'];
        const savedForm = typeof router !== 'undefined' && router.getPageState
            ? router.getPageState('admin_maintenance_form', 'monthly_pm', maintenanceForms)
            : 'monthly_pm';
        const html = `
            <div class="mb-6 p-4 bg-white rounded-xl shadow-sm border border-slate-200">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 class="text-lg font-bold text-slate-800">Maintenance & Monitoring</h2>
                    </div>
                    <div class="flex flex-wrap items-center gap-3">
                        <select id="form-selector" onchange="views.switchMaintenanceForm(this.value)"
                                class="bg-slate-50 border border-slate-300 text-sm rounded-lg p-2">
                            <option value="weekly_it" ${savedForm === 'weekly_it' ? 'selected' : ''}>Weekly IT Monitoring</option>
                            <option value="it_daily" ${savedForm === 'it_daily' ? 'selected' : ''}>IT Daily Monitoring</option>
                            <option value="it_monthly" ${savedForm === 'it_monthly' ? 'selected' : ''}>IT Monthly Checklist</option>
                            <option value="it_annual" ${savedForm === 'it_annual' ? 'selected' : ''}>IT Annual Monitoring</option>
                            <option value="plumbing_pm" ${savedForm === 'plumbing_pm' ? 'selected' : ''}>Plumbing PM Schedule</option>
                            <option value="vehicle_pm" ${savedForm === 'vehicle_pm' ? 'selected' : ''}>Vehicle Maintenance Plan</option>
                            <option value="aircon_pm" ${savedForm === 'aircon_pm' ? 'selected' : ''}>Aircon PM Schedule</option>
                            <option value="generator_pm" ${savedForm === 'generator_pm' ? 'selected' : ''}>Generator PM Schedule</option>
                            <option value="lighting_pm" ${savedForm === 'lighting_pm' ? 'selected' : ''}>Lighting PM Schedule</option>
                            <option value="monthly_pm" ${savedForm === 'monthly_pm' ? 'selected' : ''}>GPMP Master Record</option>
                            <option value="housekeeping_pm" ${savedForm === 'housekeeping_pm' ? 'selected' : ''}>Housekeeping Maintenance Schedule</option>
                            <option value="building_grounds_pm" ${savedForm === 'building_grounds_pm' ? 'selected' : ''}>Building & Grounds Preventive Maintenance</option>
                            <option value="biometric-preventive-maintenance" ${savedForm === 'biometric-preventive-maintenance' ? 'selected' : ''}>Biometric Preventive Maintenance</option>
                            <option value="waste-disposal-maintenance" ${savedForm === 'waste-disposal-maintenance' ? 'selected' : ''}>Waste Disposal Maintenance</option>
                        </select>
                        <button onclick="views.toggleFormVisibility()" id="btn-toggle-form"
                                class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition">
                            <i class="fa-solid fa-eye-slash" id="toggle-icon"></i> <span id="toggle-text">Hide Form</span>
                        </button>
                    </div>
                </div>
            </div>
            <div id="form-wrapper">
                <div id="maintenance-form-display" class="fade-in">
                    <div class="flex items-center justify-center p-12">
                        <i class="fa-solid fa-circle-notch fa-spin text-blue-600 mr-3"></i>
                        <span class="text-slate-500 font-medium">Loading Maintenance Module...</span>
                    </div>
                </div>
            </div>
        `;
        ui.render(html);
        this._bindMaintenanceEditorObserver('maintenance-form-display','form-selector');
        const navigation = router.navigation;
        requestAnimationFrame(() => {
            if (router.isCurrentNavigation(navigation, 'maintenance') &&
                document.getElementById('form-selector')?.value === savedForm) {
                this.switchMaintenanceForm(savedForm);
            }
        });
    },
    refreshOpenMaintenanceForm(formType=''){
        const selector=document.getElementById('form-selector');
        const selected=String(formType||selector?.value||'').trim();
        if(!selected)return false;

        // BIOMETRIC PASS 130:
        // Biometric uses its own standalone view and its own authoritative
        // maintenanceCloud remote-record listener. When that view is open,
        // the normal Admin maintenance shell (#form-wrapper /
        // #maintenance-form-display) is intentionally not mounted.
        // Do not fall through to switchMaintenanceForm(), which expects it.
        if(
            selected==='biometric_preventive_maintenance' ||
            selected==='biometric-preventive-maintenance' ||
            document.getElementById('biometric-schedule-view')
        ){
            return true;
        }
        if (selected === 'it_daily' && window.itEquipmentDailyShared?.refreshCurrentDateFromDatabase) {
            return window.itEquipmentDailyShared.refreshCurrentDateFromDatabase();
        }
        if (selected === 'weekly_it' && window.weeklyMonitoringAdmin?.loadWeekData) {
            const period = window.weeklyMonitoringAdmin.normalizeWeekPeriod(document.getElementById('admin-week-date')?.value);
            if (!period) return false;
            if (window.maintenanceCloud?.deferWeeklyFrequencyRefresh(period)) return true;
            return window.weeklyMonitoringAdmin.loadWeekData(period, undefined, { background: true });
        }
        if (selected === 'it_annual' && window.itEquipmentAnnualShared?.refreshCurrentDateFromDatabase) {
            return window.itEquipmentAnnualShared.refreshCurrentDateFromDatabase();
        }
        if(selected==='monthly_pm'&&window.monthlyMaintenanceAdmin?.loadDate){
            const period=window.monthlyMaintenanceAdmin.getSelectedDate?.()||'';
            if(!period)return false;
            return window.monthlyMaintenanceAdmin.loadDate(period)
                .then(()=>true)
                .catch((error)=>{
                    console.error('GPMP realtime refresh failed:',error);
                    return false;
                });
        }
        if(selected==='it_monthly'&&window.itEquipmentMonthlyShared?.loadDate){
            const period=window.itEquipmentMonthlyShared.getSelectedDate?.()
                ||document.getElementById('monthly-monitoring-date')?.value
                ||'';
            if(period){
                return window.itEquipmentMonthlyShared.loadDate(period,'admin',{
                    force:true,
                    rerender:true
                }).then(()=>true).catch((error)=>{
                    console.error('IT Monthly realtime refresh failed:',error);
                    return false;
                });
            }
        }

        // HOUSEKEEPING PASS 91:
        // Keep the open Admin Housekeeping form on the authoritative shared
        // module instead of falling back to the legacy Admin wrapper.
        if(selected==='housekeeping_pm'&&window.housekeepingScheduleShared?.loadDate){
            const period=window.housekeepingScheduleShared.getSelectedDate?.()
                ||document.getElementById('housekeeping-monitoring-date')?.value
                ||'';
            if(period){
                return window.housekeepingScheduleShared.loadDate(period,'admin',{
                    force:true,
                    rerender:true
                }).then(()=>true).catch((error)=>{
                    console.error('Housekeeping realtime refresh failed:',error);
                    return false;
                });
            }
        }

        // BUILDING & GROUNDS PASS 108
        if(
            selected==='building_grounds_pm' &&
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
                return window.BuildingGroundsSchedule.loadDate(
                    period,
                    'admin',
                    {force:true,rerender:true}
                ).then(()=>true).catch((error)=>{
                    console.error('Building & Grounds realtime refresh failed:',error);
                    return false;
                });
            }

            return Promise.resolve(
                window.BuildingGroundsSchedule.refreshCurrentDateFromDatabase?.()
            ).then(()=>true).catch((error)=>{
                console.error('Building & Grounds realtime refresh failed:',error);
                return false;
            });
        }

        this.switchMaintenanceForm(selected);
        return true;
    },
    toggleFormVisibility() {
        const wrapper = document.getElementById('form-wrapper');
        const isHidden = wrapper.classList.toggle('hidden');
        document.getElementById('toggle-text').textContent = isHidden ? 'Show Form' : 'Hide Form';
        document.getElementById('toggle-icon').className = isHidden ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash';
    },
    switchMaintenanceForm(formType) {
        const selector = document.getElementById('form-selector');
        const standalone = {
            "biometric-preventive-maintenance": window.BiometricSchedule,
            "waste-disposal-maintenance": window.WasteDisposalSchedule
        }[formType];
        if (standalone?.open) return standalone.open(selector);
        const container = document.getElementById('maintenance-form-display');
        const wrapper = document.getElementById('form-wrapper');

        // PASS 130 NULL-SAFE MAINTENANCE SHELL:
        // Standalone maintenance modules such as Biometric can temporarily
        // replace the normal Admin maintenance shell. In that state there is
        // nothing for this legacy switcher to render into.
        if (!container || !wrapper) {
            if (selector && router.getSavedView() === 'maintenance') {
                router.savePageState('admin_maintenance_form', formType);
                return router.load('maintenance');
            }
            return false;
        }

        wrapper.classList.remove('hidden');
        if (selector && selector.value !== formType) {
            selector.value = formType;
        }
        if (typeof router !== 'undefined' && router.savePageState) {
            router.savePageState('admin_maintenance_form', formType);
        }
        if (formType === 'plumbing_pm' && typeof plumbingScheduleAdmin !== 'undefined') {
            container.innerHTML = plumbingScheduleAdmin.renderForm();
        }
        else if (formType === 'vehicle_pm' && typeof vehicleScheduleAdmin !== 'undefined') {
            container.innerHTML = vehicleScheduleAdmin.renderForm();
        }
        else if (formType === 'aircon_pm' && typeof airconScheduleAdmin !== 'undefined') {
            container.innerHTML = airconScheduleAdmin.renderForm();
        }
        else if (formType === 'generator_pm' && typeof generatorScheduleAdmin !== 'undefined') {
            container.innerHTML = generatorScheduleAdmin.renderForm();
        }
        else if (formType === 'lighting_pm' && typeof lightingScheduleAdmin !== 'undefined') {
            container.innerHTML = lightingScheduleAdmin.renderForm();
        }
        else if (formType === 'it_daily' && typeof itEquipmentDailyAdmin !== 'undefined') {
            container.innerHTML = itEquipmentDailyAdmin.renderForm();
        }
        else if (formType === 'monthly_pm' && typeof monthlyMaintenanceAdmin !== 'undefined') {
            container.innerHTML = monthlyMaintenanceAdmin.renderForm({ skipInitialize: true });
            window.requestAnimationFrame(() => {
                monthlyMaintenanceAdmin.calculateTotal?.();
                monthlyMaintenanceAdmin.bindScreenFit?.();
                monthlyMaintenanceAdmin.fitScreenForm?.();
                monthlyMaintenanceAdmin.initialize?.();
                this._removeGpmpEditorUser(container);
            });
        }
        else if (formType === 'housekeeping_pm' && window.housekeepingScheduleShared?.render) {
            // HOUSEKEEPING PASS 94:
            // Render immediately, then force-hydrate from the spreadsheet DB.
            container.innerHTML = window.housekeepingScheduleShared.render(
                'admin',
                { skipInitialize: true }
            );

            window.requestAnimationFrame(async () => {
                window.housekeepingScheduleShared.bindScreenFit?.();
                window.housekeepingScheduleShared.fitScreenForm?.();

                const period =
                    window.housekeepingScheduleShared.getSelectedDate?.()
                    || document.getElementById('housekeeping-record-date')?.value
                    || '';

                if(period && window.housekeepingScheduleShared.loadDate){
                    try{
                        await window.housekeepingScheduleShared.loadDate(
                            period,
                            'admin',
                            { force:true, rerender:true }
                        );
                    }catch(error){
                        console.error(
                            'Admin Housekeeping database hydration failed:',
                            error
                        );
                    }
                }
            });
        }

        else if (formType === 'building_grounds_pm' && window.BuildingGroundsSchedule?.renderForm) {
            container.innerHTML=window.BuildingGroundsSchedule.renderForm();

            window.requestAnimationFrame(()=>{
                Promise.resolve(
                    window.BuildingGroundsSchedule.initialize?.('admin')
                ).catch((error)=>{
                    console.error('Admin Building & Grounds initialization failed:',error);
                });
            });
        }

        else if (formType === 'it_monthly' && window.itEquipmentMonthlyShared?.render) {
            container.innerHTML = window.itEquipmentMonthlyShared.render(
                'admin',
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
                        'admin',
                        {
                            force: true,
                            rerender: true
                        }
                    );
                } catch (error) {
                    console.error(
                        'Admin IT Monthly database hydration failed:',
                        error
                    );
                }
            });
        }
        else if (formType === 'it_annual' && window.itEquipmentAnnualShared?.render) {
            container.innerHTML = window.itEquipmentAnnualShared.render(
                'admin',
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
                        'admin',
                        {
                            force: true,
                            rerender: true
                        }
                    );
                } catch (error) {
                    console.error(
                        'Admin IT Annual database hydration failed:',
                        error
                    );
                }
            });
        }
        else if (formType === 'weekly_it' && typeof weeklyMonitoringAdmin !== 'undefined') {
            container.innerHTML = weeklyMonitoringAdmin.renderForm();
            weeklyMonitoringAdmin.initialize();
        }
    },
    viewAssetDetails(assetId) {
        alert(`Detailed View for Asset: ${assetId}\n(Technical Specifications, Procurement Date, and Warranty status would be displayed here)`);
    }
};

/*
 * If an older Admin Views object already exists, upgrade it in place.
 * This preserves references already held by router/main while replacing
 * methods/state with this release. Otherwise expose the new object.
 */
let existingViews = null;
try {
    existingViews = (typeof views !== 'undefined' && views && typeof views === 'object')
        ? views
        : (global.views && typeof global.views === 'object' ? global.views : null);
} catch (error) {
    existingViews = global.views && typeof global.views === 'object' ? global.views : null;
}


if(typeof window!=='undefined'&&!window.__itsmBuildingGpmpLiveRefreshBound){
    window.__itsmBuildingGpmpLiveRefreshBound=true;
    let buildingGpmpRefreshTimer=null;

    const refreshBuildingGpmpFromEvent=(event)=>{
        const detail=event?.detail||{};
        const formType=String(
            detail.formType||
            detail.record?.formType||
            detail.record?.form_type||
            ''
        ).trim();

        if(
            formType &&
            formType!=='building_grounds_preventive_maintenance'
        )return;

        const currentPlan=String(
            nextViews?._gpmpMonitoringState?.plan||
            ''
        ).trim();

        // Only spend a DB request when Building & Grounds GPMP is actually open.
        if(currentPlan!=='building_grounds_pm')return;

        if(buildingGpmpRefreshTimer){
            window.clearTimeout(buildingGpmpRefreshTimer);
        }

        buildingGpmpRefreshTimer=window.setTimeout(()=>{
            buildingGpmpRefreshTimer=null;

            Promise.resolve(
                nextViews.refreshOpenBuildingGroundsGpmpFromDatabase({
                    year:nextViews?._gpmpMonitoringState?.year
                })
            ).catch((error)=>{
                console.error(
                    'Building & Grounds live GPMP refresh failed:',
                    error
                );
            });
        },150);
    };

    window.addEventListener(
        'itsm:maintenance-refresh',
        refreshBuildingGpmpFromEvent
    );
    window.addEventListener(
        'maintenancecloud:remote-record',
        refreshBuildingGpmpFromEvent
    );
    window.addEventListener(
        'itsm:building-grounds-occurrence-saved',
        refreshBuildingGpmpFromEvent
    );
}

if(typeof window!=='undefined'&&!window.__itsmAdminMaintenanceRealtimeRefreshBound){
    window.__itsmAdminMaintenanceRealtimeRefreshBound=true;
    let adminMaintenanceRefreshTimer=null;

    const refreshAdminMaintenance=(event)=>{
        const detail=event?.detail||{};
        const selector=document.getElementById('form-selector');
        const selected=String(selector?.value||'').trim();

        if(!selected||typeof nextViews?.refreshOpenMaintenanceForm!=='function')return;
        if (['it_daily', 'weekly_it', 'it_monthly', 'it_annual', 'monthly_pm'].includes(selected)) return;

        if(
            selected==='building_grounds_pm' &&
            detail.formType &&
            String(detail.formType)!=='building_grounds_preventive_maintenance'
        )return;

        if(adminMaintenanceRefreshTimer){
            window.clearTimeout(adminMaintenanceRefreshTimer);
        }

        adminMaintenanceRefreshTimer=window.setTimeout(()=>{
            adminMaintenanceRefreshTimer=null;
            if (document.getElementById('form-selector')?.value !== selected) return;
            Promise.resolve(
                nextViews.refreshOpenMaintenanceForm(selected)
            ).catch((error)=>{
                console.error('Admin maintenance authoritative refresh failed:',error);
            });
        },180);
    };

    window.addEventListener('itsm:maintenance-refresh',refreshAdminMaintenance);
    window.addEventListener('maintenancecloud:remote-record',refreshAdminMaintenance);
}

if (existingViews) {
    Object.assign(existingViews, nextViews);
    global.views = existingViews;
    console.info('[ITSM Admin Views] pass242 merged into existing views object.');
} else {
    global.views = nextViews;
    console.info('[ITSM Admin Views] pass242 installed new views object.');
}

global.__ITSM_ADMIN_VIEWS_READY__ = true;
global.__ITSM_ADMIN_VIEWS_VERSION__ = 'admin-pct-terminology-pass246';
})(window);




