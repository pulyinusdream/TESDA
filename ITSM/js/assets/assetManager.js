const assetManager = {
    currentAssets: [],
    currentPersonGroups: [],
    _assetIndex: new Map(),
    _assetMeta: new Map(),
    _filterFrame: null,
    _initializePromise: null,
    _healthLoadPromise: null,
    _repairHistoryRecords: [],
    _incidentRecords: [],
    _repairCountByAssetId: new Map(),
    _healthCache: new Map(),
    assetFilters: {
        category: 'All',
        source: 'All',
        status: 'All',
        health: 'All',
        repairHistory: 'All'
    },

    /* Realtime */
    _publishRealtimeFallback(result, domains, meta = {}) {
        if (result?.realtime) return;

        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.notifyLocalChange === 'function'
        ) {
            window.itsmRealtime.notifyLocalChange(domains, {
                action: meta.action || '',
                reason: meta.reason || 'asset-manager-fallback',
                revision: Number(meta.revision) || 0,
                eventId: meta.eventId || ''
            });
        }
    },

    async _refreshAssetRealtime(domains = ['assets', 'dashboard']) {
        if (
            typeof router !== 'undefined' &&
            typeof router.refreshRealtimeDomains === 'function'
        ) {
            await router.refreshRealtimeDomains(domains, {
                silent: true,
                preserveUiState: true,
                source: 'asset-manager',
                reason: 'asset-mutation'
            });
            return;
        }

        await this.initialize({ silent: true });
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
            user_id: window.currentUser?.userId || window.currentUser?.id || '',
            user: window.currentUser?.name || '',
            name: window.currentUser?.name || '',
            role: window.currentUser?.role || 'User',
            source: window.currentUser?.role === 'IT Personnel' ? 'IT Portal' : (window.currentUser?.role || 'User'),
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

    isViewOnlyPortal() {
        return window.__ITSM_ASSET_VIEW_ONLY__ === true;
    },

    canManageAssets() {
        if (this.isViewOnlyPortal()) return false;
        const role = String(window.currentUser?.role || '').trim();
        const isAdminPage = String(window.location?.pathname || '').toLowerCase().endsWith('admin.html');
        return isAdminPage || role === 'Admin' || role === 'IT Focal';
    },

    canUseGroupedAssetView() {
        const role = String(window.currentUser?.role || '').trim();
        return this.canManageAssets() ||
            role === 'IT Personnel' ||
            this.isViewOnlyPortal() ||
            window.__ITSM_ASSET_GROUPED_READONLY__ === true;
    },

    isAssetReadOnly() {
        return !this.canManageAssets();
    },

    _denyAssetMutationForReadOnly() {
        if (this.canManageAssets()) return false;

        console.warn(
            '[AIMS Assets] Write action blocked for read-only role:',
            window.currentUser?.role || 'Unknown'
        );

        if (typeof alert === 'function') {
            alert('Asset Registry is read-only for this account.');
        }

        return true;
    },

    escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    escapeJsArg(value) {
        return String(value ?? '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r?\n/g, ' ');
    },

    _assetKey(asset) {
        return this.getAssetId(asset);
    },

    /* Asset cache */
    _buildAssetIndexes(assets) {
        const index = new Map();
        const meta = new Map();

        (assets || []).forEach((asset) => {
            const id = this.getAssetId(asset);
            if (!id) return;

            const status = String(
                asset?.status ||
                asset?.raw?.status ||
                asset?.raw?.remarks ||
                ''
            ).toLowerCase();

            index.set(id, asset);
            meta.set(id, {
                searchText: this.getAssetSearchText(asset),
                category: String(
                    asset?.category ||
                    asset?.asset_category ||
                    ''
                ).trim(),
                source: this.getAssetSource(asset),
                status,
                assignedUser: this.getAssignedUser(asset)
            });
        });

        this._assetIndex = index;
        this._assetMeta = meta;
    },
    _adoptAssets(assets, options = {}) {
        const records = Array.isArray(assets) ? assets : [];

        this.currentAssets = records;
        window.allAssetsData = records;
        window.aimsAssets = records;

        this._buildAssetIndexes(records);

        if (options.render !== false) {
            this.renderTableData(records);
            this.updateStats(records);
        }

        return records;
    },

    _getAssetById(assetId) {
        const key = String(assetId || '').trim();
        if (!key) return null;
        return this._assetIndex.get(key) || null;
    },

    _getAssetMeta(asset) {
        const id = this.getAssetId(asset);
        if (!id) {
            return {
                searchText: this.getAssetSearchText(asset),
                category: String(asset?.category || '').trim(),
                source: this.getAssetSource(asset),
                status: String(
                    asset?.status ||
                    asset?.raw?.status ||
                    asset?.raw?.remarks ||
                    ''
                ).toLowerCase(),
                assignedUser: this.getAssignedUser(asset)
            };
        }

        let meta = this._assetMeta.get(id);
        if (!meta) {
            meta = {
                searchText: this.getAssetSearchText(asset),
                category: String(
                    asset?.category ||
                    asset?.asset_category ||
                    ''
                ).trim(),
                source: this.getAssetSource(asset),
                status: String(
                    asset?.status ||
                    asset?.raw?.status ||
                    asset?.raw?.remarks ||
                    ''
                ).toLowerCase(),
                assignedUser: this.getAssignedUser(asset)
            };
            this._assetMeta.set(id, meta);
        }

        return meta;
    },

    scheduleFilterTable() {
        if (this._filterFrame) {
            cancelAnimationFrame(this._filterFrame);
        }

        this._filterFrame = requestAnimationFrame(() => {
            this._filterFrame = null;
            this.filterTable();
        });
    },

    getAssignedUser(asset) {
        const raw = asset?.raw || {};
        const candidate = asset?.user || asset?.accountable || raw.accountable ||
            raw.accountablePerson || raw.assignedUser || raw.issuedTo || raw.remarks || '';
        const cleaned = String(candidate || '')
            .replace(/^Issued\s+to\s+/i, '')
            .replace(/^Accountable\s+to\s+/i, '')
            .trim();
        if (!cleaned || /^(active\/?on hand|on hand|available|active)$/i.test(cleaned)) {
            return 'Unassigned / On Hand';
        }
        return cleaned;
    },

    getAssetId(asset) {
        return String(asset?.id || asset?.property_no || asset?.propertyNo || asset?.raw?.propNo || asset?.raw?.id || '').trim();
    },

    getAssetSourceLabel(asset) {
        const source = String(this.getAssetSource(asset) || '').toUpperCase();
        return source === 'PPE' ? 'PPE / PAR' : 'Semi-Expendable / ICS';
    },

    getAssetSearchText(asset) {
        const raw = asset?.raw || {};
        return [
            this.getAssignedUser(asset),
            this.getAssetId(asset),
            asset?.article,
            asset?.name,
            asset?.brand,
            asset?.category,
            asset?.status,
            asset?.date,
            asset?.source,
            ...Object.values(raw)
        ].map((value) => String(value ?? '')).join(' ').toLowerCase();
    },

    /* Asset Health */
    _healthRecordAssetId(record) {
        return String(
            record?.asset_id ||
            record?.assetId ||
            record?.asset ||
            record?.asset_code ||
            record?.property_no ||
            record?.propertyNo ||
            ''
        ).trim();
    },

    _normalizeRepairAssetId(value) {
        return String(value ?? '')
            .trim()
            .replace(/\s+/g, ' ')
            .toUpperCase();
    },

    _getAssetRepairKeys(asset) {
        const raw = asset?.raw || {};
        const values = [
            asset?.id,
            asset?.asset_id,
            asset?.assetId,
            asset?.property_no,
            asset?.propertyNo,
            asset?.propNo,
            raw?.id,
            raw?.asset_id,
            raw?.assetId,
            raw?.property_no,
            raw?.propertyNo,
            raw?.propNo
        ];

        const keys = new Set();

        values.forEach((value) => {
            const normalized =
                this._normalizeRepairAssetId(value);

            if (normalized) {
                keys.add(normalized);
            }
        });

        return keys;
    },

    _extractRepairHistoryRecords(response) {
        if (!response || response.success === false) return null;
        const lists = [response, response.repairHistory, response.repair_history, response.history,
            response.records, response.data, response.data?.history, response.data?.records]
            .filter(Array.isArray);
        return lists.find(records => records.length) || lists[0] || null;
    },

    _repairRecordStatus(record) {
        return String(record?.status || record?.final_status || record?.finalStatus || '').trim().toLowerCase();
    },

    _healthRecordDate(record) {
        const raw = record?.resolved_at || record?.resolvedAt || record?.closed_at || record?.closedAt || record?.completed_at || record?.completedAt || record?.updated_at || record?.updatedAt || record?.created || record?.created_at || record?.date || record?.request_date || '';
        if (!raw) return null;
        const parsed = raw instanceof Date ? raw : new Date(raw);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    },

    _healthRepairAmount(record) {
        const candidates = [record?.amount, record?.Amount, record?.estimated_amount, record?.Estimated_Amount, record?.estimatedAmount, record?.repair_cost, record?.repairCost, record?.cost];
        for (const raw of candidates) {
            if (raw === undefined || raw === null || raw === '') continue;
            const value = Number(String(raw).replace(/₱|PHP|,/gi, '').trim());
            if (Number.isFinite(value) && value >= 0) return value;
        }
        return 0;
    },

    _healthAssetCost(asset) {
        const raw = asset?.raw || {};
        for (const value of [asset?.cost, raw.cost, raw.unitCost, raw.unit_cost, raw.acquisitionCost, raw.acquisition_cost]) {
            const number = Number(String(value ?? '').replace(/₱|PHP|,/gi, '').trim());
            if (Number.isFinite(number) && number > 0) return number;
        }
        return 0;
    },

    _healthUsefulLife(asset) {
        const raw = asset?.raw || {};
        for (const value of [asset?.life, raw.life, raw.usefulLife, raw.useful_life, raw.usefulLifeYears]) {
            const number = Number(value);
            if (Number.isFinite(number) && number > 0) return number;
        }
        return 0;
    },

    _healthAcquiredDate(asset) {
        const raw = asset?.raw || {};
        const value = asset?.date || asset?.dateAcquired || raw.dateAcquired || raw.date_acquired || raw.acquisitionDate || raw.acquisition_date || '';
        if (!value) return null;
        const parsed = value instanceof Date ? value : new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    },

    _refreshRepairCountBadgesInDom() {
        const cards =
            Array.from(
                document.querySelectorAll(
                    '[data-person-property-card][data-property-no]'
                )
            );

        cards.forEach((card) => {
            const propertyNo =
                String(
                    card.dataset.propertyNo || ''
                ).trim();

            if (!propertyNo) return;

            const target =
                this._normalizeRepairAssetId(propertyNo);

            const asset =
                (this.currentAssets || []).find(
                    (candidate) =>
                        this._getAssetRepairKeys(candidate)
                            .has(target)
                );

            if (!asset) return;

            const count =
                Number(
                    this._getIndexedCompletedRepairCount(
                        asset
                    )
                ) || 0;

            const badge =
                card.querySelector(
                    '[data-repair-count-badge]'
                );

            const textNode =
                card.querySelector(
                    '[data-repair-count-text]'
                );

            if (textNode) {
                textNode.textContent =
                    `${count} ${count === 1 ? 'Repair' : 'Repairs'}`;
            }

            if (badge) {
                badge.classList.remove(
                    'border-amber-200',
                    'bg-amber-50',
                    'text-amber-700',
                    'border-slate-200',
                    'bg-slate-50',
                    'text-slate-500'
                );

                badge.classList.add(
                    ...(count > 0
                        ? [
                            'border-amber-200',
                            'bg-amber-50',
                            'text-amber-700'
                        ]
                        : [
                            'border-slate-200',
                            'bg-slate-50',
                            'text-slate-500'
                        ])
                );
            }
        });

        return cards.length;
    },

    _refreshVisibleAssetRepairUi() {
        if (!this.canUseGroupedAssetView()) return;

        this._refreshRepairCountBadgesInDom();

        const modal =
            document.getElementById('person-assets-modal');

        let modalState = null;

        if (modal) {
            modalState = {
                groupName:
                    String(
                        modal.dataset.groupName ||
                        modal.querySelector('h3')?.textContent ||
                        ''
                    ).trim(),
                search:
                    document.getElementById('person-assets-search')?.value ||
                    '',
                category:
                    document.getElementById('person-assets-filter')?.value ||
                    'All',
                page:
                    Number(modal.dataset.currentPage || '1') || 1
            };
        }

        if (
            Array.isArray(this.currentAssets) &&
            this.currentAssets.length
        ) {
            this.renderTableData(this.currentAssets);
            this.updateStats(this.currentAssets);
        }

        if (!modalState?.groupName) return;

        const groupIndex =
            (this.currentPersonGroups || [])
                .findIndex(
                    (group) =>
                        String(group?.name || '').trim() ===
                        modalState.groupName
                );

        if (groupIndex < 0) {
            this.closePersonAssetsModal();
            return;
        }

        this.openPersonAssets(groupIndex, { refreshHealth: false });

        const nextModal =
            document.getElementById('person-assets-modal');

        const search =
            document.getElementById('person-assets-search');

        const category =
            document.getElementById('person-assets-filter');

        if (search) {
            search.value = modalState.search;
        }

        if (category) {
            category.value = modalState.category;
        }

        if (nextModal) {
            nextModal.dataset.currentPage =
                String(modalState.page);
        }

        this.filterPersonAssetsModal(false);
    },

    async _ensureHealthDatasets(options = {}) {
        if (this._healthLoadPromise && options.force !== true) return this._healthLoadPromise;

        const request = (async () => {
            try {
                const response = await api.getSilent('getRepairHistory', '&fresh=true');
                const records = this._extractRepairHistoryRecords(response);
                if (records === null) {
                    throw new Error(response?.message || response?.error || 'The spreadsheet did not return repair history.');
                }
                if (this._healthLoadPromise !== request) return { success: false, superseded: true };

                this._repairHistoryRecords = records;
                this._incidentRecords = records.filter(record =>
                    ['pending inspection', 'in progress'].includes(this._repairRecordStatus(record))
                );
                this._repairCountByAssetId.clear();
                for (const record of records) {
                    if (!['resolved', 'closed'].includes(this._repairRecordStatus(record))) continue;
                    const id = this._normalizeRepairAssetId(this._healthRecordAssetId(record));
                    if (id) this._repairCountByAssetId.set(id, (this._repairCountByAssetId.get(id) || 0) + 1);
                }

                this._healthCache.clear();
                if (this.canUseGroupedAssetView()) {
                    window.requestAnimationFrame(() => this._refreshVisibleAssetRepairUi());
                }

                return { success: true, repairHistoryCount: records.length };
            } catch (error) {
                console.warn('[AIMS Assets] Repair History could not be refreshed:', error);
                return { success: false, error: error?.message || String(error) };
            }
        })();

        this._healthLoadPromise = request;
        try {
            return await request;
        } finally {
            if (this._healthLoadPromise === request) this._healthLoadPromise = null;
        }
    },

    _getAssetHealth(asset) {
        const assetId = this.getAssetId(asset);
        if (!assetId) return {score:100,classification:'Healthy',repairCount:0,recentRepairCount:0,totalRepairCost:0,repairCostRatio:null,activeIncidentCount:0,lastRepairDate:null,ageYears:null,usefulLifeYears:null,repeatedIssue:false,recommendation:'No repair-related risk indicators are currently available for this asset.'};
        const cached = this._healthCache.get(assetId);
        if (cached) return cached;
        const assetRepairKeys =
            this._getAssetRepairKeys(asset);

        const currentPropertyNo =
            this._normalizeRepairAssetId(assetId);

        /*
         * Primary rule mirrors the User AIMS Repair History:
         * Repair_History.asset_id must match the displayed AIMS property ID.
         *
         * Alias matching remains only as backward compatibility for older
         * records that may carry a legacy/internal AIMS identifier.
         */
        const matchesAsset = (record) => {
            const recordAssetId =
                this._normalizeRepairAssetId(
                    this._healthRecordAssetId(record)
                );

            if (!recordAssetId) return false;

            if (
                currentPropertyNo &&
                recordAssetId === currentPropertyNo
            ) {
                return true;
            }

            return assetRepairKeys.has(recordAssetId);
        };

        const history = this._repairHistoryRecords.filter(record =>
            matchesAsset(record) && ['resolved', 'closed'].includes(this._repairRecordStatus(record))
        );
        const activeIncidents = this._incidentRecords.filter(matchesAsset);
        const now = new Date();
        const twelveMonthsAgo = new Date(now); twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear()-1);
        const datedRepairs = history.map((record)=>({record,date:this._healthRecordDate(record)})).filter((item)=>item.date).sort((a,b)=>b.date.getTime()-a.date.getTime());
        const recentRepairCount = datedRepairs.filter((item)=>item.date>=twelveMonthsAgo).length;
        const totalRepairCost = history.reduce((sum,record)=>sum+this._healthRepairAmount(record),0);
        const acquisitionCost = this._healthAssetCost(asset);
        const repairCostRatio = acquisitionCost>0 ? totalRepairCost/acquisitionCost : null;
        const acquiredDate = this._healthAcquiredDate(asset);
        const usefulLifeYears = this._healthUsefulLife(asset) || null;
        const ageYears = acquiredDate ? Math.max(0,(now.getTime()-acquiredDate.getTime())/(365.25*24*60*60*1000)) : null;
        const issueCounts = new Map();
        history.forEach((record)=>{
            const issue=String(record?.problem||record?.repair_problem||record?.nature||record?.title||record?.description||record?.desc||'').trim().toLowerCase().replace(/\s+/g,' ');
            if(issue)issueCounts.set(issue,(issueCounts.get(issue)||0)+1);
        });
        const repeatedIssue=Array.from(issueCounts.values()).some((count)=>count>=2);
        let score=100;
        score-=Math.min(20,history.length*4);
        score-=Math.min(20,recentRepairCount*7);
        if(repeatedIssue)score-=10;
        if(repairCostRatio!==null){
            if(repairCostRatio>=0.50)score-=25;
            else if(repairCostRatio>=0.30)score-=18;
            else if(repairCostRatio>=0.15)score-=10;
            else if(repairCostRatio>0)score-=4;
        }
        if (history.length || activeIncidents.length) {
            if(ageYears!==null&&usefulLifeYears){
                const lifeRatio=ageYears/usefulLifeYears;
                if(lifeRatio>=1.20)score-=20; else if(lifeRatio>=1.00)score-=15; else if(lifeRatio>=0.80)score-=8;
            }
            const status=String(asset?.status||asset?.raw?.status||asset?.raw?.remarks||'').toLowerCase();
            if(status.includes('unserviceable')||status.includes('broken'))score-=25; else if(status.includes('repair'))score-=10;
        }
        score-=Math.min(15,activeIncidents.length*8);
        score=Math.max(0,Math.min(100,Math.round(score)));
        const classification=score>=85?'Healthy':score>=70?'Watch':score>=50?'High Risk':'Replacement Review';
        let recommendation=history.length||activeIncidents.length
            ? 'Continue normal preventive maintenance and routine monitoring.'
            : 'No active or completed repairs are recorded for this property.';
        if(classification==='Watch')recommendation='Monitor the asset closely and review recurring issues during the next preventive maintenance activity.';
        else if(classification==='High Risk')recommendation='Prioritize technical assessment and review whether repeated repairs or downtime are becoming uneconomical.';
        else if(classification==='Replacement Review')recommendation='For management review: assess continued repair versus replacement, subject to inspection, accounting, property and disposal rules.';
        const result={score,classification,repairCount:history.length,recentRepairCount,totalRepairCost,acquisitionCost,repairCostRatio,activeIncidentCount:activeIncidents.length,lastRepairDate:datedRepairs[0]?.date||null,ageYears,usefulLifeYears,repeatedIssue,recommendation};
        this._healthCache.set(assetId,result);
        return result;
    },

    _getIndexedCompletedRepairCount(asset) {
        const keys =
            this._getAssetRepairKeys(asset);

        let total = 0;
        const seenKeys = new Set();

        keys.forEach((key) => {
            const normalized =
                this._normalizeRepairAssetId(key);

            if (
                !normalized ||
                seenKeys.has(normalized)
            ) {
                return;
            }

            seenKeys.add(normalized);

            total += Number(
                this._repairCountByAssetId?.get(
                    normalized
                ) || 0
            );
        });

        return total;
    },

    getCompletedRepairCount(assetId) {
        const target =
            this._normalizeRepairAssetId(assetId);

        if (!target) return 0;

        return (
            Array.isArray(this._repairHistoryRecords)
                ? this._repairHistoryRecords
                : []
        ).filter((record) => {
            const recordAssetId =
                this._normalizeRepairAssetId(
                    this._healthRecordAssetId(record)
                );

            const status =
                String(record?.status || '')
                    .trim()
                    .toLowerCase();

            return (
                recordAssetId === target &&
                ['resolved', 'closed'].includes(status)
            );
        }).length;
    },

    debugRepairLink(assetId) {
        const asset =
            this._getAssetById(assetId);

        if (!asset) {
            console.warn(
                '[AIMS Repair Link] Asset not found:',
                assetId
            );
            return null;
        }

        const keys =
            Array.from(
                this._getAssetRepairKeys(asset)
            );

        const history =
            (
                Array.isArray(this._repairHistoryRecords)
                    ? this._repairHistoryRecords
                    : []
            ).filter((record) =>
                keys.includes(
                    this._normalizeRepairAssetId(
                        this._healthRecordAssetId(record)
                    )
                )
            );

        const tickets =
            (
                Array.isArray(this._incidentRecords)
                    ? this._incidentRecords
                    : []
            ).filter((record) =>
                keys.includes(
                    this._normalizeRepairAssetId(
                        this._healthRecordAssetId(record)
                    )
                )
            );

        const result = {
            assetId,
            keys,
            historyCount: history.length,
            history: history.map((record) => ({
                ticket_id:
                    record?.ticket_id ||
                    record?.ticketId ||
                    record?.id ||
                    '',
                asset_id:
                    this._healthRecordAssetId(record),
                status: record?.status || ''
            })),
            ticketCount: tickets.length,
            tickets: tickets.map((record) => ({
                ticket_id:
                    record?.ticket_id ||
                    record?.ticketId ||
                    record?.id ||
                    '',
                asset_id:
                    this._healthRecordAssetId(record),
                status: record?.status || ''
            }))
        };

        console.table(result.history);
        console.table(result.tickets);
        console.log(
            '[AIMS Repair Link]',
            result
        );

        return result;
    },

    _healthBadgeHtml(health, compact=false) {
        const map={Healthy:['border-emerald-200 bg-emerald-50 text-emerald-700','fa-heart-circle-check'],Watch:['border-amber-200 bg-amber-50 text-amber-700','fa-eye'],'High Risk':['border-orange-200 bg-orange-50 text-orange-700','fa-triangle-exclamation'],'Replacement Review':['border-red-200 bg-red-50 text-red-700','fa-arrow-rotate-left']};
        const config=map[health?.classification]||map.Healthy;
        return `<span class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${config[0]}"><i class="fa-solid ${config[1]}"></i>${this.escapeHtml(health?.classification||'Healthy')}${compact?'':` · ${Number(health?.score??100)}/100`}</span>`;
    },

    _formatHealthDate(value) {
        if(!value)return 'No completed repair recorded';
        const date=value instanceof Date?value:new Date(value);
        if(Number.isNaN(date.getTime()))return String(value);
        return date.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'});
    },

    groupAssetsByPerson(data) {
        const groups = new Map();
        (data || []).forEach((asset) => {
            const person = this.getAssignedUser(asset);
            const key = person.toLowerCase().replace(/\s+/g, ' ').trim();
            if (!groups.has(key)) groups.set(key, { key, name: person, assets: [] });
            groups.get(key).assets.push(asset);
        });

        return Array.from(groups.values())
            .map((group) => {
                group.assets.sort((a, b) =>
                    this.getAssetId(a).localeCompare(this.getAssetId(b))
                );
                group.searchText = group.assets
                    .map((asset) => this._getAssetMeta(asset).searchText)
                    .join(' ');
                group.itCount = group.assets.filter(
                    (asset) =>
                        this._getAssetMeta(asset).category.toLowerCase() ===
                        'it equipment'
                ).length;
                group.generalCount = group.assets.length - group.itCount;
                group.ppeCount = group.assets.filter(
                    (asset) => this._getAssetMeta(asset).source === 'PPE'
                ).length;
                group.semiCount = group.assets.length - group.ppeCount;
                group.healthCounts = group.assets.reduce((counts, asset) => {
                    const classification = this._getAssetHealth(asset).classification;
                    counts[classification] = (counts[classification] || 0) + 1;
                    return counts;
                }, {});
                return group;
            })
            .sort((a, b) => {
                if (a.name === 'Unassigned / On Hand') return 1;
                if (b.name === 'Unassigned / On Hand') return -1;
                return a.name.localeCompare(b.name);
            });
    },

    /* Main view */
    renderView() {
        const isAdmin = this.canManageAssets();
        const groupedView = this.canUseGroupedAssetView();

        const headerActions = '';

        const pageHeader = typeof ui !== 'undefined' && typeof ui.pageHeader === 'function'
            ? ui.pageHeader({
                eyebrow: isAdmin ? 'AIMS ADMINISTRATION' : 'AIMS REGISTRY',
                title: 'Asset Inventory Management',
                description: isAdmin
                    ? 'Review assets by accountable person, monitor asset condition, and manage the live AIMS registry.'
                    : 'Review assets by accountable person, inspect property details, and check equipment condition.',
                icon: 'fa-cubes-stacked',
                actions: headerActions
            })
            : `
                <div class="mb-6 flex items-center justify-between gap-4">
                    <div>
                        <h2 class="text-2xl font-bold text-slate-800">Asset Inventory Management</h2>
                    </div>

                </div>
            `;

        return `
            <div class="space-y-5 pb-8">
                ${pageHeader}

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div class="flex items-start justify-between gap-4">
                            <div>
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total Assets</p>
                                <h3 class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900" id="stat-total">0</h3>
                                <p class="mt-2 text-xs text-slate-500">Complete live AIMS registry</p>
                            </div>
                            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                                <i class="fa-solid fa-cubes-stacked"></i>
                            </div>
                        </div>
                    </section>

                    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div class="flex items-start justify-between gap-4">
                            <div>
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Active & Assigned</p>
                                <h3 class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900" id="stat-active">0</h3>
                                <p class="mt-2 text-xs text-slate-500">Serviceable or active records</p>
                            </div>
                            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                <i class="fa-solid fa-circle-check"></i>
                            </div>
                        </div>
                    </section>

                    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div class="flex items-start justify-between gap-4">
                            <div>
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Under Repair</p>
                                <h3 class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900" id="stat-repair">0</h3>
                                <p class="mt-2 text-xs text-slate-500">Assets currently for repair</p>
                            </div>
                            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                                <i class="fa-solid fa-screwdriver-wrench"></i>
                            </div>
                        </div>
                    </section>

                    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div class="flex items-start justify-between gap-4">
                            <div>
                                <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Unserviceable</p>
                                <h3 class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900" id="stat-broken">0</h3>
                                <p class="mt-2 text-xs text-slate-500">For review or disposition</p>
                            </div>
                            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
                                <i class="fa-solid fa-ban"></i>
                            </div>
                        </div>
                    </section>
                </div>

                <section class="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                        <div class="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center">
                            <label class="relative block min-w-0 flex-1 xl:max-w-xl">
                                <span class="sr-only">Search assets</span>
                                <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                                <input type="search"
                                       id="asset-search"
                                       oninput="assetManager.scheduleFilterTable()"
                                       placeholder="Search person, property number, article, serial, brand or details..."
                                       class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                            </label>

                            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4 md:flex md:flex-wrap">
                                <select id="asset-category-filter"
                                        onchange="assetManager.setAssetFilter('category', this.value)"
                                        class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                    <option value="All">All Categories</option>
                                    <option value="IT Equipment">IT Equipment</option>
                                    <option value="General Equipment">General Equipment</option>
                                </select>

                                <select id="asset-source-filter"
                                        onchange="assetManager.setAssetFilter('source', this.value)"
                                        class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                    <option value="All">All Asset Stores</option>
                                    <option value="PPE">PPE / PAR</option>
                                    <option value="SEMI">Semi / ICS</option>
                                </select>

                                <select id="asset-status-filter"
                                        onchange="assetManager.setAssetFilter('status', this.value)"
                                        class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                    <option value="All">All Statuses</option>
                                    <option value="Active">Active / Serviceable</option>
                                    <option value="Repair">Under Repair</option>
                                    <option value="Unserviceable">Unserviceable</option>
                                </select>

                                ${groupedView ? `
                                <select id="asset-health-filter"
                                        onchange="assetManager.setAssetFilter('health', this.value)"
                                        class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500">
                                    <option value="All">All Health</option>
                                    <option value="Healthy">Healthy</option>
                                    <option value="Watch">Watch</option>
                                    <option value="High Risk">High Risk</option>
                                    <option value="Replacement Review">Replacement Review</option>
                                </select>
                                ` : ''}
                            </div>
                        </div>

                        <div class="flex shrink-0 items-center gap-2">
                            <button type="button"
                                    onclick="assetManager.clearFilters()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                                <i class="fa-solid fa-filter-circle-xmark"></i>
                                Clear
                            </button>

                            ${this.isViewOnlyPortal() ? '' : `
                            <button type="button"
                                    onclick="assetManager.exportCsv()"
                                    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 text-xs font-bold text-white transition hover:bg-black">
                                <i class="fa-solid fa-download"></i>
                                Export
                            </button>
                            `}
                        </div>
                    </div>

                    <div class="mt-3 flex flex-col gap-1 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                        <p id="asset-result-summary">Loading asset records…</p>
                        <div class="flex flex-wrap items-center gap-3">
                            ${this.isViewOnlyPortal() ? `
                                <label class="inline-flex items-center gap-1.5">
                                    <input id="asset-repaired-only" type="checkbox"
                                           onchange="assetManager.setAssetFilter('repairHistory', this.checked ? 'Repaired' : 'All')">
                                    Previously Repaired
                                </label>
                            ` : ''}
                            <p>${isAdmin ? 'Grouped by accountable person' : 'Read-only asset registry'}</p>
                        </div>
                    </div>
                </section>

                <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div class="w-full overflow-visible">
                        <table class="w-full table-fixed border-collapse text-left" id="assets-table">
                            <thead class="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                <tr>
                                    ${groupedView ? `
                                        <th class="w-[38%] px-4 py-3.5">Accountable Person</th>
                                        <th class="w-[12%] px-3 py-3.5 text-center">Total</th>
                                        <th class="hidden w-[10%] px-3 py-3.5 text-center lg:table-cell">IT</th>
                                        <th class="hidden w-[10%] px-3 py-3.5 text-center lg:table-cell">General</th>
                                        <th class="hidden w-[10%] px-3 py-3.5 text-center xl:table-cell">PPE / PAR</th>
                                        <th class="hidden w-[10%] px-3 py-3.5 text-center xl:table-cell">Semi / ICS</th>
                                        <th class="w-[20%] px-4 py-3.5">Action</th>
                                    ` : `
                                        <th class="w-[24%] px-4 py-3.5">Property No.</th>
                                        <th class="w-[42%] px-4 py-3.5">Article & Details</th>
                                        <th class="hidden w-[18%] px-4 py-3.5 lg:table-cell">Assigned User</th>
                                        <th class="hidden w-[14%] px-4 py-3.5 xl:table-cell">Date Acquired</th>
                                        <th class="w-[20%] px-4 py-3.5">Status</th>
                                    `}
                                </tr>
                            </thead>

                            <tbody id="assets-table-body" class="divide-y divide-slate-100">
                                <tr>
                                    <td colspan="${groupedView ? 7 : 5}" class="p-12 text-center text-slate-500">
                                        <i class="fa-solid fa-circle-notch fa-spin mb-3 text-2xl text-blue-500"></i>
                                        <p class="font-medium">Connecting to AIMS database…</p>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        `;
    },

    /* Loading */
    async initialize(options = {}) {
        const force = options?.force === true;

        if (this._initializePromise && !force) {
            return this._initializePromise;
        }

        const request = (async () => {
            try {
                const root = document.getElementById('asset-root');

                if (
                    root &&
                    !document.getElementById('assets-table-body')
                ) {
                    root.innerHTML = this.renderView();
                }

                if (
                    !force &&
                    typeof router !== 'undefined' &&
                    router._datasetLoaded?.assets &&
                    Array.isArray(router.currentData)
                ) {
                    if (this.canUseGroupedAssetView()) await this._ensureHealthDatasets({ force: false });
                    this._adoptAssets(router.currentData);
                    return {
                        success: true,
                        assets: router.currentData,
                        source: 'router-memory'
                    };
                }

                if (
                    !force &&
                    typeof router !== 'undefined' &&
                    typeof router._ensureDataset === 'function'
                ) {
                    const loaded = await router._ensureDataset(
                        'assets',
                        {
                            silent: options?.silent === true
                        }
                    );

                    if (
                        loaded?.success &&
                        Array.isArray(router.currentData)
                    ) {
                        if (this.canUseGroupedAssetView()) await this._ensureHealthDatasets({ force: false });
                        this._adoptAssets(router.currentData);
                        return {
                            success: true,
                            assets: router.currentData,
                            source: 'router-progressive'
                        };
                    }
                }

                let response = null;

                if (typeof api.getAimsAssets === 'function') {
                    try {
                        response = await api.getAimsAssets({
                            silent: options?.silent === true,
                            force
                        });
                    } catch (error) {
                        console.warn(
                            'AIMS registry fetch failed.',
                            error
                        );
                    }
                }

                if (!response?.success) {
                    response =
                        options?.silent &&
                        typeof api.getSilent === 'function'
                            ? await api.getSilent('getAssets', force ? 'fresh=true' : '')
                            : await api.get('getAssets', force ? 'fresh=true' : '');
                }

                if (!response?.success) {
                    this.showError(
                        response?.message ||
                        response?.error ||
                        'Failed to load assets from database.'
                    );
                    return response || { success: false };
                }

                const assets =
                    response.assets ||
                    response.data ||
                    [];

                if (this.canUseGroupedAssetView()) await this._ensureHealthDatasets({ force });
                this._adoptAssets(assets);

                if (typeof router !== 'undefined') {
                    router.currentData = assets;

                    if (router._datasetLoaded) {
                        router._datasetLoaded.assets = true;
                    }
                }

                return {
                    ...response,
                    assets
                };
            } catch (error) {
                console.error('AIMS Fetch Error:', error);
                this.showError(
                    'Connection error while fetching assets.'
                );

                return {
                    success: false,
                    error: error.message
                };
            }
        })();

        this._initializePromise = request;

        try {
            return await request;
        } finally {
            if (this._initializePromise === request) {
                this._initializePromise = null;
            }
        }
    },

    showError(message) {
        const tbody = document.getElementById('assets-table-body');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="${this.canUseGroupedAssetView() ? 7 : 5}" class="p-10 text-center">
                <div class="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-red-700">
                    <i class="fa-solid fa-triangle-exclamation mr-2"></i>
                    <span class="text-sm font-bold">${this.escapeHtml(message)}</span>
                </div>
            </td></tr>`;
        }
        this._updateResultSummary(0, this.currentAssets?.length || 0, this.canUseGroupedAssetView());
    },

    setAssetFilter(key, value) {
        if (!Object.hasOwn(this.assetFilters, key)) return;
        this.assetFilters[key] = value || 'All';
        this.filterTable();
    },

    clearFilters() {
        this.assetFilters = {
            category: 'All',
            source: 'All',
            status: 'All',
            health: 'All',
            repairHistory: 'All'
        };

        const search = document.getElementById('asset-search');
        if (search) search.value = '';

        const category = document.getElementById('asset-category-filter');
        const source = document.getElementById('asset-source-filter');
        const status = document.getElementById('asset-status-filter');
        const health = document.getElementById('asset-health-filter');

        if (category) category.value = 'All';
        if (source) source.value = 'All';
        if (status) status.value = 'All';
        if (health) health.value = 'All';
        const repairedOnly = document.getElementById('asset-repaired-only');
        if (repairedOnly) repairedOnly.checked = false;

        this.filterTable();
    },

    _assetMatchesActiveFilters(asset, query = '') {
        const categoryFilter =
            this.assetFilters?.category || 'All';
        const sourceFilter =
            this.assetFilters?.source || 'All';
        const statusFilter =
            this.assetFilters?.status || 'All';
        const healthFilter =
            this.assetFilters?.health || 'All';

        const meta = this._getAssetMeta(asset);

        if (
            query &&
            !meta.searchText.includes(query)
        ) {
            return false;
        }

        if (
            categoryFilter !== 'All' &&
            meta.category !== categoryFilter
        ) {
            return false;
        }

        if (
            sourceFilter !== 'All' &&
            meta.source !== sourceFilter
        ) {
            return false;
        }

        if (['Active', 'Repair', 'Unserviceable'].includes(statusFilter) &&
            this._classifyAssetStatus(meta.status) !== statusFilter) return false;

        if (this.assetFilters.repairHistory === 'Repaired' && this._getIndexedCompletedRepairCount(asset) === 0) return false;

        if (healthFilter !== 'All' && this.canUseGroupedAssetView()) {
            const health = this._getAssetHealth(asset);
            if (health.classification !== healthFilter) return false;
        }

        return true;
    },

    _updateResultSummary(visibleCount, totalCount, isGrouped = false) {
        const summary = document.getElementById('asset-result-summary');
        if (!summary) return;

        summary.innerHTML = `
            Showing <strong class="text-slate-800">${visibleCount}</strong>
            of <strong class="text-slate-800">${totalCount}</strong>
            ${isGrouped ? 'accountable persons' : 'assets'}
        `;
    },

    /* Rendering */
    renderTableData(data) {
        const tbody = document.getElementById('assets-table-body');
        if (!tbody) return;

        if (!data || data.length === 0) {
            this.currentPersonGroups = [];
            tbody.innerHTML = `<tr><td colspan="${this.canUseGroupedAssetView() ? 7 : 5}" class="p-10 text-center text-slate-500">
                <div class="mx-auto max-w-md">
                    <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                        <i class="fa-solid fa-box-open"></i>
                    </div>
                    <p class="text-sm font-bold text-slate-700">No assets found</p>
                    <p class="mt-1 text-xs text-slate-500">No records are currently available in the AIMS registry.</p>
                </div>
            </td></tr>`;
            this._updateResultSummary(0, 0, this.canUseGroupedAssetView());
            return;
        }

        if (this.canUseGroupedAssetView()) {
            this.renderPersonGroups(data);
            return;
        }

        this.renderIndividualAssetRows(data);
    },

    renderPersonGroups(data) {
        const tbody = document.getElementById('assets-table-body');
        if (!tbody) return;

        this.currentPersonGroups = this.groupAssetsByPerson(data);
        tbody.innerHTML = this.currentPersonGroups.map((group, index) => `
            <tr class="asset-row person-row cursor-pointer border-b border-slate-100 align-middle transition hover:bg-blue-50/60"
                data-group-index="${index}"
                data-search="${this.escapeHtml(group.searchText)}"
                onclick="assetManager.openPersonAssets(${index})"
                tabindex="0"
                onkeydown="if(event.key === 'Enter' || event.key === ' '){event.preventDefault();assetManager.openPersonAssets(${index});}">
                <td class="px-4 py-4">
                    <button type="button"
                            onclick="event.stopPropagation();assetManager.openPersonAssets(${index})"
                            class="group/name flex min-w-0 items-center gap-3 text-left">
                        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                            <i class="fa-solid ${group.name === 'Unassigned / On Hand' ? 'fa-warehouse' : 'fa-user'}"></i>
                        </span>
                        <span class="min-w-0">
                            <span class="block break-words text-sm font-bold leading-5 text-slate-800 group-hover/name:text-blue-700">${this.escapeHtml(group.name)}</span>
                            <span class="mt-0.5 block text-[11px] leading-4 text-slate-500">Open complete property records</span>
                            ${this.canUseGroupedAssetView() ? `<span class="mt-1 block text-[10px] leading-4 text-slate-400">${group.healthCounts?.['High Risk'] || 0} high risk · ${group.healthCounts?.['Replacement Review'] || 0} replacement review</span>` : ''}
                        </span>
                    </button>
                </td>

                <td class="px-3 py-4 text-center">
                    <span class="inline-flex min-w-9 justify-center rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">${group.assets.length}</span>
                </td>

                <td class="hidden px-3 py-4 text-center text-sm font-semibold text-blue-700 lg:table-cell">${group.itCount}</td>
                <td class="hidden px-3 py-4 text-center text-sm font-semibold text-slate-700 lg:table-cell">${group.generalCount}</td>
                <td class="hidden px-3 py-4 text-center text-sm font-semibold text-violet-700 xl:table-cell">${group.ppeCount}</td>
                <td class="hidden px-3 py-4 text-center text-sm font-semibold text-emerald-700 xl:table-cell">${group.semiCount}</td>

                <td class="px-4 py-4">
                    <button type="button"
                            onclick="event.stopPropagation();assetManager.openPersonAssets(${index})"
                            class="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100">
                        <i class="fa-solid fa-folder-open"></i>
                        <span class="hidden sm:inline">View Properties</span>
                        <span class="sm:hidden">View</span>
                    </button>
                </td>
            </tr>
        `).join('');

        this.filterTable();
    },

    _classifyAssetStatus(value) {
        const status = String(value || '').toLowerCase();
        if (/\b(?:unserviceable|broken|non[-\s]+serviceable)\b/.test(status)) return 'Unserviceable';
        if (status.includes('repair')) return 'Repair';
        if (/\b(?:active|serviceable|issued)\b/.test(status)) return 'Active';
        return '';
    },

    getStatusBadge(asset) {
        const displayStatus = asset?.status || asset?.raw?.status || asset?.raw?.remarks || 'Active';
        const status = this._classifyAssetStatus(displayStatus);

        if (status === 'Unserviceable') {
            return '<span class="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700"><i class="fa-solid fa-ban mr-1"></i>Unserviceable</span>';
        }

        if (status === 'Repair') {
            return '<span class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700"><i class="fa-solid fa-wrench mr-1"></i>Under Repair</span>';
        }

        if (status === 'Active') {
            return '<span class="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700"><i class="fa-solid fa-circle-check mr-1"></i>Active</span>';
        }

        return `<span class="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700">${this.escapeHtml(displayStatus)}</span>`;
    },

    renderIndividualAssetRows(data) {
        const tbody = document.getElementById('assets-table-body');
        if (!tbody) return;

        tbody.innerHTML = (data || []).map((asset) => {
            const assetId = this.getAssetId(asset);

            return `
                <tr class="asset-row group border-b border-slate-100 align-top transition hover:bg-slate-50/80"
                    data-asset-id="${this.escapeHtml(assetId)}"
                    data-search="${this.escapeHtml(this.getAssetSearchText(asset))}">
                    <td class="px-4 py-4">
                        <button type="button"
                                onclick="assetManager.openAssetDetails('${this.escapeJsArg(assetId)}')"
                                class="break-words text-left font-mono text-xs font-bold leading-5 text-blue-600 hover:underline">
                            ${this.escapeHtml(assetId || 'No Property No.')}
                        </button>
                    </td>

                    <td class="px-4 py-4">
                        <p class="break-words text-sm font-bold leading-5 text-slate-800">${this.escapeHtml(asset.article || asset.name || 'Asset')}</p>
                        <p class="mt-1 break-words text-xs leading-4 text-slate-500">${this.escapeHtml(asset.brand || asset.category || '')}</p>
                        <button type="button"
                                onclick="assetManager.openAssetDetails('${this.escapeJsArg(assetId)}')"
                                class="mt-2 text-[11px] font-bold text-blue-600 hover:text-blue-700">
                            View details <i class="fa-solid fa-arrow-right ml-1"></i>
                        </button>
                    </td>

                    <td class="hidden px-4 py-4 lg:table-cell">
                        <div class="flex items-start gap-2">
                            <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-500">
                                <i class="fa-solid fa-user"></i>
                            </div>
                            <span class="break-words text-sm leading-5 text-slate-700">${this.escapeHtml(this.getAssignedUser(asset))}</span>
                        </div>
                    </td>

                    <td class="hidden px-4 py-4 text-sm text-slate-600 xl:table-cell">${this.escapeHtml(asset.date || asset?.raw?.dateAcquired || '')}</td>
                    <td class="px-4 py-4">${this.getStatusBadge(asset)}</td>
                </tr>
            `;
        }).join('');

        this.filterTable();
    },

    openAssetDetails(assetId) {
        const asset = this._getAssetById(assetId);

        if (!asset) return;

        const details = this.getCompleteAssetDetails(asset);
        const health = this._getAssetHealth(asset);
        const currency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
        const body = `
            <div class="space-y-4">
                <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-sm font-black text-blue-700">${this.escapeHtml(this.getAssetId(asset) || 'No Property Number')}</span>
                        ${this.getStatusBadge(asset)}
                        <span class="inline-flex rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                            ${this.escapeHtml(this.getAssetSourceLabel(asset))}
                        </span>
                    </div>
                    <h4 class="mt-2 break-words text-base font-bold leading-6 text-slate-900">${this.escapeHtml(asset.article || asset.name || 'Asset')}</h4>
                    <p class="mt-1 text-xs text-slate-500">${this.escapeHtml(this.getAssignedUser(asset))}</p>
                </div>

                ${this.canUseGroupedAssetView() ? `
                <section class="rounded-xl border border-slate-200 bg-white p-4">
                    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div><p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Asset Health</p><div class="mt-2">${this._healthBadgeHtml(health)}</div></div>
                        <div class="text-left sm:text-right"><p class="text-3xl font-black text-slate-900">${health.score}<span class="text-sm font-bold text-slate-400">/100</span></p><p class="mt-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Calculated Health Score</p></div>
                    </div>
                    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div class="rounded-lg bg-slate-50 p-3"><p class="text-[9px] font-bold uppercase text-slate-400">Repairs</p><p class="mt-1 text-lg font-black text-slate-800">${health.repairCount}</p></div>
                        <div class="rounded-lg bg-slate-50 p-3"><p class="text-[9px] font-bold uppercase text-slate-400">Last 12 Months</p><p class="mt-1 text-lg font-black text-slate-800">${health.recentRepairCount}</p></div>
                        <div class="rounded-lg bg-slate-50 p-3"><p class="text-[9px] font-bold uppercase text-slate-400">Repair Cost</p><p class="mt-1 text-sm font-black text-slate-800">${currency(health.totalRepairCost)}</p></div>
                        <div class="rounded-lg bg-slate-50 p-3"><p class="text-[9px] font-bold uppercase text-slate-400">Active Incidents</p><p class="mt-1 text-lg font-black text-slate-800">${health.activeIncidentCount}</p></div>
                    </div>
                    <div class="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
                        <p><strong>Last repair:</strong> ${this.escapeHtml(this._formatHealthDate(health.lastRepairDate))}</p>
                        <p><strong>Repair / acquisition cost:</strong> ${health.repairCostRatio === null ? 'Not available' : `${(health.repairCostRatio * 100).toFixed(1)}%`}</p>
                        <p><strong>Age:</strong> ${health.ageYears === null ? 'Not available' : `${health.ageYears.toFixed(1)} years`}</p>
                        <p><strong>Useful life:</strong> ${health.usefulLifeYears ? `${health.usefulLifeYears} years` : 'Not available'}</p>
                        <p><strong>Repeated issue:</strong> ${health.repeatedIssue ? 'Yes' : 'No'}</p>
                    </div>
                    <div class="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-3 py-3"><p class="text-[10px] font-bold uppercase tracking-wide text-blue-600">Management Recommendation</p><p class="mt-1 text-xs leading-5 text-slate-700">${this.escapeHtml(health.recommendation)}</p></div>
                    <p class="mt-3 text-[10px] leading-4 text-slate-400">The score starts at 100 when Repair History has no active or completed repairs for this property. For properties with repair activity, age, condition and repair costs inform the score.</p>
                </section>
                ` : ''}

                <dl class="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
                    ${Object.entries(details).map(([key, value]) => `
                        <div class="border-b border-slate-100 py-3">
                            <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${this.escapeHtml(this.humanizeFieldName(key))}</dt>
                            <dd class="mt-1 break-words text-sm leading-5 text-slate-800">${this.escapeHtml(this.formatDetailValue(value, key))}</dd>
                        </div>
                    `).join('')}
                </dl>
            </div>
        `;

        if (typeof ui !== 'undefined' && typeof ui.openDrawer === 'function') {
            ui.openDrawer({
                id: 'aims-asset-details-drawer',
                title: 'Asset Details',
                subtitle: this.getAssetId(asset),
                icon: 'fa-cube',
                body
            });
            return;
        }

        const fallback = document.createElement('div');
        fallback.className = 'fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-4';
        fallback.innerHTML = `<div class="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl bg-white p-5">${body}</div>`;
        fallback.addEventListener('click', (event) => {
            if (event.target === fallback) fallback.remove();
        });
        document.body.appendChild(fallback);
    },

    humanizeFieldName(key) {
        return String(key || '')
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/[_-]+/g, ' ')
            .replace(/\b\w/g, (letter) => letter.toUpperCase());
    },

    formatDetailValue(value, key = '') {
        if (value === null || value === undefined || value === '') return '—';
        if (typeof value === 'object') return JSON.stringify(value);
        const number = Number(value);
        if (/(cost|amount|salvage|value)/i.test(key) && Number.isFinite(number)) {
            return `₱${number.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }
        return String(value);
    },

    getCompleteAssetDetails(asset) {
        const raw = asset?.raw && typeof asset.raw === 'object' ? asset.raw : {};
        const normalized = {
            propertyNo: this.getAssetId(asset),
            accountablePerson: this.getAssignedUser(asset),
            assetStore: this.getAssetSourceLabel(asset),
            category: asset?.category || '',
            articleDescription: asset?.article || asset?.name || '',
            brandOrFundCode: asset?.brand || '',
            dateAcquired: asset?.date || raw.dateAcquired || '',
            status: asset?.status || raw.status || raw.remarks || '',
            cost: asset?.cost ?? raw.cost ?? ''
        };
        return Object.assign({}, normalized, raw);
    },

    renderPropertyCard(asset, assetIndex) {
        const assetId = this.getAssetId(asset);
        const details = this.getCompleteAssetDetails(asset);
        const health = this._getAssetHealth(asset);
        const repairCount = Number(
            this._getIndexedCompletedRepairCount(asset)
        );
        const isExpanded = Number(assetIndex) === 0;
        const detailRows = Object.entries(details).map(([key, value]) => `
            <div class="border-b border-slate-100 py-2 min-w-0">
                <dt class="text-[10px] uppercase tracking-wider font-bold text-slate-400">${this.escapeHtml(this.humanizeFieldName(key))}</dt>
                <dd class="mt-0.5 text-sm text-slate-800 break-words">${this.escapeHtml(this.formatDetailValue(value, key))}</dd>
            </div>
        `).join('');
        const activeRepairCount =
            Number(health?.activeIncidentCount || 0);

        const repairBadge =
            `<span data-repair-count-badge class="inline-flex items-center rounded-full border ${repairCount > 0 ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-slate-500'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">` +
            `<i class="fa-solid fa-screwdriver-wrench mr-1"></i>` +
            `<span data-repair-count-text>${repairCount} ${repairCount === 1 ? 'Repair' : 'Repairs'}</span>` +
            `</span>`;

        const activeRepairBadge =
            activeRepairCount > 0
                ? `<span class="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700"><i class="fa-solid fa-circle-exclamation mr-1"></i>${activeRepairCount} Active ${activeRepairCount === 1 ? 'Repair' : 'Repairs'}</span>`
                : '';

        return `
            <section class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm"
                     data-person-property-card="${assetIndex}"
                     data-property-no="${this.escapeHtml(assetId)}"
                     data-item="${this.escapeHtml(asset.article || asset.name || '')}"
                     data-category="${this.escapeHtml(this._getAssetMeta(asset).category || '')}"
                     data-expanded="${isExpanded ? 'true' : 'false'}">
                <button type="button"
                        onclick="assetManager.togglePersonPropertyCard(this.closest('[data-person-property-card]'))"
                        class="w-full p-4 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-left transition hover:bg-slate-100"
                        aria-expanded="${isExpanded ? 'true' : 'false'}">
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2 mb-1">
                            <span class="font-mono text-sm font-black text-blue-700">${this.escapeHtml(assetId || 'No Property Number')}</span>
                            ${this.getStatusBadge(asset)}
                            ${this.canUseGroupedAssetView() ? repairBadge : ''}
                            ${this.canUseGroupedAssetView() ? activeRepairBadge : ''}
                            <span class="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-bold">${this.escapeHtml(this.getAssetSourceLabel(asset))}</span>
                        </div>
                        <h4 class="font-bold text-slate-900">${this.escapeHtml(asset.article || asset.name || 'Property')}</h4>
                    </div>
                    <span class="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
                        <i class="fa-solid fa-chevron-down transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}" data-person-property-chevron></i>
                    </span>
                </button>
                <div data-person-property-details class="${isExpanded ? '' : 'hidden'} border-t border-slate-200">
                    <dl class="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6">${detailRows}</dl>
                    ${this.isViewOnlyPortal() ? `
                        <div class="flex flex-wrap gap-2 px-4 pb-4">
                            <button type="button" class="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                                    onclick="assetManager.openAssetDetails(this.closest('[data-property-no]').dataset.propertyNo)">
                                <i class="fa-solid fa-heart-pulse mr-1" aria-hidden="true"></i>View Health
                            </button>
                            <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                    onclick="views.viewAssetHistory(this.closest('[data-property-no]').dataset.propertyNo)">
                                <i class="fa-solid fa-clock-rotate-left mr-1" aria-hidden="true"></i>View Repair History
                            </button>
                        </div>
                    ` : ''}
                </div>
            </section>
        `;
    },

    togglePersonPropertyCard(card) {
        if (!card) return;
        const details = card.querySelector('[data-person-property-details]');
        const button = card.querySelector('button[aria-expanded]');
        const chevron = card.querySelector('[data-person-property-chevron]');
        if (!details || !button) return;

        const expanded = card.dataset.expanded === 'true';
        const nextExpanded = !expanded;

        card.dataset.expanded = nextExpanded ? 'true' : 'false';
        button.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
        details.classList.toggle('hidden', !nextExpanded);
        if (chevron) chevron.classList.toggle('rotate-180', nextExpanded);
    },

    filterPersonAssetsModal(resetPage = true) {
        const modal = document.getElementById('person-assets-modal');
        if (!modal) return;

        const query = String(
            document.getElementById('person-assets-search')?.value || ''
        ).trim().toLowerCase();

        const category = String(
            document.getElementById('person-assets-filter')?.value || 'All'
        ).trim();

        const cards = Array.from(
            modal.querySelectorAll('[data-person-property-card]')
        );

        const pageSize = 7;

        if (resetPage) {
            modal.dataset.currentPage = '1';
        }

        const matchingCards = cards.filter((card) => {
            const propertyNo = String(
                card.dataset.propertyNo || ''
            ).toLowerCase();

            const item = String(
                card.dataset.item || ''
            ).toLowerCase();

            const cardCategory = String(
                card.dataset.category || ''
            ).trim();

            const matchesSearch =
                !query ||
                propertyNo.includes(query) ||
                item.includes(query);

            const matchesCategory =
                category === 'All' ||
                cardCategory === category;

            return matchesSearch && matchesCategory;
        });

        const totalMatches = matchingCards.length;
        const totalPages = Math.max(
            1,
            Math.ceil(totalMatches / pageSize)
        );

        let currentPage = Number(
            modal.dataset.currentPage || '1'
        );

        if (!Number.isFinite(currentPage) || currentPage < 1) {
            currentPage = 1;
        }

        if (currentPage > totalPages) {
            currentPage = totalPages;
        }

        modal.dataset.currentPage = String(currentPage);

        const startIndex =
            (currentPage - 1) * pageSize;

        const endIndex = Math.min(
            startIndex + pageSize,
            totalMatches
        );

        const pageCards = new Set(
            matchingCards.slice(startIndex, endIndex)
        );

        cards.forEach((card) => {
            card.classList.toggle(
                'hidden',
                !pageCards.has(card)
            );
        });

        if (
            (query || category !== 'All') &&
            totalMatches === 1
        ) {
            const card = matchingCards[0];

            if (card?.dataset.expanded !== 'true') {
                this.togglePersonPropertyCard(card);
            }
        }

        const summary =
            document.getElementById(
                'person-assets-search-summary'
            );

        if (summary) {
            if (totalMatches === 0) {
                summary.textContent =
                    `Showing 0 of ${cards.length} ` +
                    `${cards.length === 1 ? 'property' : 'properties'}`;
            } else {
                const firstShown = startIndex + 1;
                const lastShown = endIndex;
                const filteredText =
                    (query || category !== 'All')
                        ? ' matching'
                        : '';

                summary.textContent =
                    `Showing ${firstShown}–${lastShown} ` +
                    `of ${totalMatches}${filteredText} ` +
                    `${totalMatches === 1 ? 'property' : 'properties'}`;
            }
        }

        const empty =
            document.getElementById(
                'person-assets-search-empty'
            );

        if (empty) {
            empty.classList.toggle(
                'hidden',
                totalMatches !== 0
            );
        }

        const pagination =
            document.getElementById(
                'person-assets-pagination'
            );

        if (pagination) {
            pagination.classList.toggle(
                'hidden',
                totalMatches <= pageSize
            );
        }

        const pageLabel =
            document.getElementById(
                'person-assets-page-label'
            );

        if (pageLabel) {
            pageLabel.textContent =
                `Page ${currentPage} of ${totalPages}`;
        }

        const previousButton =
            document.getElementById(
                'person-assets-prev'
            );

        const nextButton =
            document.getElementById(
                'person-assets-next'
            );

        if (previousButton) {
            previousButton.disabled =
                currentPage <= 1;

            previousButton.classList.toggle(
                'opacity-40',
                currentPage <= 1
            );

            previousButton.classList.toggle(
                'cursor-not-allowed',
                currentPage <= 1
            );
        }

        if (nextButton) {
            nextButton.disabled =
                currentPage >= totalPages;

            nextButton.classList.toggle(
                'opacity-40',
                currentPage >= totalPages
            );

            nextButton.classList.toggle(
                'cursor-not-allowed',
                currentPage >= totalPages
            );
        }
    },

    goToPersonAssetsPage(page) {
        const modal =
            document.getElementById(
                'person-assets-modal'
            );

        if (!modal) return;

        modal.dataset.currentPage =
            String(Number(page) || 1);

        this.filterPersonAssetsModal(false);

        const scrollArea =
            modal.querySelector(
                '[data-person-assets-scroll]'
            );

        if (scrollArea) {
            scrollArea.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        }
    },

    changePersonAssetsPage(direction) {
        const modal =
            document.getElementById(
                'person-assets-modal'
            );

        if (!modal) return;

        const currentPage =
            Number(
                modal.dataset.currentPage ||
                '1'
            ) || 1;

        this.goToPersonAssetsPage(
            currentPage + Number(direction || 0)
        );
    },

    clearPersonAssetsSearch() {
        const search = document.getElementById('person-assets-search');
        const filter = document.getElementById('person-assets-filter');
        if (search) search.value = '';
        if (filter) filter.value = 'All';
        this.filterPersonAssetsModal(true);
        search?.focus();
    },

    openPersonAssets(groupIndex, { refreshHealth = true } = {}) {
        const group = this.currentPersonGroups?.[Number(groupIndex)];
        if (!group) return;
        this.closePersonAssetsModal();

        const modal = document.createElement('div');
        modal.id = 'person-assets-modal';
        modal.dataset.groupName = String(group.name || '').trim();
        modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[120] flex items-center justify-center p-3 md:p-6';
        modal.innerHTML = `
            <div class="bg-slate-100 w-full max-w-7xl max-h-[94vh] rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
                <div class="px-5 py-4 bg-white border-b flex items-center justify-between gap-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="w-11 h-11 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0"><i class="fa-solid fa-user"></i></span>
                        <div class="min-w-0">
                            <h3 class="text-lg font-black text-slate-900 truncate">${this.escapeHtml(group.name)}</h3>
                            <p class="text-xs text-slate-500">${group.assets.length} ${group.assets.length === 1 ? 'property' : 'properties'} assigned</p>
                        </div>
                    </div>
                    <button onclick="assetManager.closePersonAssetsModal()" class="w-10 h-10 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition" aria-label="Close property details">
                        <i class="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <div class="border-b border-slate-200 bg-white px-4 py-3 md:px-5">
                    <div class="flex flex-col gap-2 md:flex-row md:items-center">
                        <label class="relative min-w-0 flex-1">
                            <span class="sr-only">Search assigned properties</span>
                            <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                            <input type="search" id="person-assets-search" oninput="assetManager.filterPersonAssetsModal(true)" placeholder="Search item or property number..." class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                        </label>
                        <select id="person-assets-filter" onchange="assetManager.filterPersonAssetsModal(true)" class="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                            <option value="All">All Categories</option>
                            <option value="IT Equipment">IT Equipment</option>
                            <option value="General Equipment">General Equipment</option>
                        </select>
                        <button type="button" onclick="assetManager.clearPersonAssetsSearch()" class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"><i class="fa-solid fa-xmark"></i>Clear</button>
                    </div>
                    <p id="person-assets-search-summary" class="mt-2 text-[11px] text-slate-500">Showing ${group.assets.length ? 1 : 0}–${Math.min(7, group.assets.length)} of ${group.assets.length} ${group.assets.length === 1 ? 'property' : 'properties'}</p>
                </div>

                <div data-person-assets-scroll class="p-4 md:p-5 overflow-y-auto space-y-4">
                    <div id="person-assets-search-empty" class="hidden rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">No matching property found.</div>
                    ${group.assets.map((asset, index) => this.renderPropertyCard(asset, index)).join('')}
                </div>

                <div id="person-assets-pagination"
                     class="${group.assets.length <= 7 ? 'hidden ' : ''}border-t border-slate-200 bg-white px-4 py-3 md:px-5">
                    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p id="person-assets-page-label"
                           class="text-xs font-semibold text-slate-500">
                            Page 1 of ${Math.max(1, Math.ceil(group.assets.length / 7))}
                        </p>

                        <div class="flex items-center justify-end gap-2">
                            <button type="button"
                                    id="person-assets-prev"
                                    onclick="assetManager.changePersonAssetsPage(-1)"
                                    disabled
                                    class="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                                <i class="fa-solid fa-chevron-left"></i>
                                Previous
                            </button>

                            <button type="button"
                                    id="person-assets-next"
                                    onclick="assetManager.changePersonAssetsPage(1)"
                                    class="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed">
                                Next
                                <i class="fa-solid fa-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        modal.addEventListener('click', (event) => {
            if (event.target === modal) this.closePersonAssetsModal();
        });
        document.body.appendChild(modal);
        this.filterPersonAssetsModal(true);

        this._refreshRepairCountBadgesInDom();
        if (refreshHealth) void this._ensureHealthDatasets();
    },

    closePersonAssetsModal() {
        const modal = document.getElementById('person-assets-modal');
        if (modal) modal.remove();
    },

    getAimsStoreKey(source) {
        return source === 'PPE' ? 'ta_ppe' : 'ta_semi_inv';
    },

    getAssetSource(item) {
        if (item?.source) return String(item.source).toUpperCase();
        const propertyNo = String(item?.raw?.propNo || item?.raw?.id || item?.id || item?.property_no || '');
        if (propertyNo.includes('-PAR-')) return 'PPE';
        return 'SEMI';
    },

    async findAimsRecord(item) {
        const matchKey = String(item?.raw?.propNo || item?.raw?.id || item?.id || item?.property_no || '').toLowerCase();
        const preferredStores = item?.source
            ? [{ source: item.source, storeKey: this.getAimsStoreKey(item.source) }]
            : [
                { source: 'PPE', storeKey: 'ta_ppe' },
                { source: 'SEMI', storeKey: 'ta_semi_inv' }
            ];

        for (const store of preferredStores) {
            const records = api._getArray(await api.getAimsData(store.storeKey));
            const idx = records.findIndex((record) =>
                String(record.propNo || record.id || '').toLowerCase() === matchKey
            );
            if (idx !== -1) {
                return { ...store, records, idx };
            }
        }

        return null;
    },

    buildPropertyNo(source, date, fundCode, existingRecords) {
        const year = (date || new Date().toISOString().slice(0, 10)).split('-')[0];
        const fund = fundCode || '101Reg';
        const suffix = source === 'PPE' ? 'PAR' : 'ICS';
        const count = (existingRecords || []).filter((item) =>
            String(item.propNo || '').includes(`${year}-ALB-${fund}-${suffix}`)
        ).length + 1;
        return `${year}-ALB-${fund}-${suffix}-${String(count).padStart(source === 'PPE' ? 4 : 5, '0')}`;
    },

    /* Asset mutations */
    openRegisterModal() {
        if (this._denyAssetMutationForReadOnly()) return;
        this.closeRegisterModal();
        const modal = document.createElement('div');
        modal.id = 'asset-register-modal';
        modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[130] flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-white w-full max-w-2xl rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
                <div class="px-5 py-4 border-b bg-slate-50 flex items-center justify-between">
                    <div>
                        <h3 class="font-bold text-slate-800">Register New AIMS Asset</h3>
                        <p class="text-xs text-slate-500">This will be saved to the live AIMS registry.</p>
                    </div>
                    <button onclick="assetManager.closeRegisterModal()" class="text-slate-400 hover:text-slate-700 p-2">
                        <i class="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <form onsubmit="assetManager.submitRegisterAsset(event)" class="p-5 space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Asset Store</label>
                            <select id="new-asset-source" class="w-full border rounded-lg px-3 py-2 text-sm">
                                <option value="SEMI">Semi-Expendable (ICS)</option>
                                <option value="PPE">PPE / Capital (PAR)</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Date Acquired</label>
                            <input id="new-asset-date" type="date" value="${new Date().toISOString().slice(0, 10)}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Fund Code</label>
                            <select id="new-asset-fund" class="w-full border rounded-lg px-3 py-2 text-sm">
                                <option value="101Reg">101 Regular</option>
                                <option value="101Adm">101 Admin Cost</option>
                                <option value="SSP">SSP</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Property No. (optional)</label>
                            <input id="new-asset-prop" type="text" placeholder="Auto-generated if blank" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-600 mb-1">Description / Article</label>
                        <textarea id="new-asset-desc" rows="3" required class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Asset name, brand, model, serial number"></textarea>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">UACS</label>
                            <input id="new-asset-uacs" type="text" placeholder="e.g. 5020321002" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Unit</label>
                            <input id="new-asset-unit" type="text" value="unit" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Cost</label>
                            <input id="new-asset-cost" type="number" min="0" step="0.01" value="0" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Assigned User</label>
                            <input id="new-asset-user" type="text" placeholder="Leave blank if active/on hand" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Useful Life (years)</label>
                            <input id="new-asset-life" type="number" min="1" value="5" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-2 border-t">
                        <button type="button" onclick="assetManager.closeRegisterModal()" class="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold">Cancel</button>
                        <button type="submit" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold">
                            <i class="fa-solid fa-floppy-disk mr-1"></i> Save Asset
                        </button>
                    </div>
                </form>
            </div>
        `;
        modal.addEventListener('click', (event) => {
            if (event.target === modal) this.closeRegisterModal();
        });
        document.body.appendChild(modal);
    },

    closeRegisterModal() {
        const modal = document.getElementById('asset-register-modal');
        if (modal) modal.remove();
    },

    async _syncAfterAssetMutation(result) {
        if (result?.realtime) {
            return {
                success: true,
                deferredToRealtime: true
            };
        }

        await this._refreshAssetRealtime(
            ['assets', 'dashboard']
        );

        if (
            typeof router !== 'undefined' &&
            Array.isArray(router.currentData)
        ) {
            this._adoptAssets(router.currentData);
        }

        return {
            success: true
        };
    },

    async submitRegisterAsset(event) {
        if (this._denyAssetMutationForReadOnly()) return;
        event.preventDefault();

        const source = document.getElementById('new-asset-source').value;
        const dateAcquired =
            document.getElementById('new-asset-date').value ||
            new Date().toISOString().slice(0, 10);
        const fundCode = document.getElementById('new-asset-fund').value;
        const desc = document.getElementById('new-asset-desc').value.trim();
        const cost = parseFloat(document.getElementById('new-asset-cost').value || '0');
        const assignedUser = document.getElementById('new-asset-user').value.trim();

        if (!desc) {
            alert('Please enter the asset description.');
            return;
        }

        if (!Number.isFinite(cost) || cost < 0) {
            alert('Please enter a valid acquisition cost.');
            return;
        }

        const existingRecords = (this.currentAssets || []).map((item) => item?.raw || item);
        const propNo =
            document.getElementById('new-asset-prop').value.trim() ||
            this.buildPropertyNo(source, dateAcquired, fundCode, existingRecords);

        const duplicate = (this.currentAssets || []).some((item) =>
            this.getAssetId(item).toLowerCase() === propNo.toLowerCase()
        );

        if (duplicate) {
            alert('A record with this Property No. already exists.');
            return;
        }

        const newRecord = {
            id: Date.now().toString(),
            propNo,
            source,
            fundCode,
            uacs: document.getElementById('new-asset-uacs').value.trim(),
            desc,
            unit: document.getElementById('new-asset-unit').value.trim() || 'unit',
            cost,
            life: document.getElementById('new-asset-life').value || '5',
            dateAcquired,
            salvage: source === 'PPE' ? cost * 0.10 : cost * 0.05,
            qty: 1,
            remarks: assignedUser ? `Issued to ${assignedUser}` : 'Active/On Hand',
            status: assignedUser ? 'Issued' : 'Active',
            accountable: assignedUser || ''
        };

        const submitButton =
            event.submitter ||
            document.querySelector('#asset-register-modal button[type="submit"]');

        try {
            if (typeof ui !== 'undefined') ui.loading(true);

            if (submitButton) {
                submitButton.disabled = true;
                submitButton.innerHTML =
                    '<i class="fa-solid fa-circle-notch fa-spin mr-1"></i> Saving to Database...';
            }

            const result = await api.post('registerAsset', {
                asset: newRecord,
                source,
                saved_by: window.currentUser?.name || '',
                saved_by_role: window.currentUser?.role || ''
            });

            if (!result?.success) {
                throw new Error(
                    result?.message ||
                    result?.error ||
                    'The database rejected the new asset.'
                );
            }

            this.closeRegisterModal();

            this._publishRealtimeFallback(
                result,
                ['assets', 'dashboard'],
                {
                    action: 'asset.created',
                    reason: 'asset-registered'
                }
            );

            await this._syncAfterAssetMutation(result);

            alert(
                `Asset registered successfully.\n\nProperty No.: ${propNo}`
            );
        } catch (error) {
            console.error('Register asset error:', error);
            alert(
                'Failed to register asset in the database.\n\n' +
                (error?.message || 'Please check the ITSM database connection.')
            );
        } finally {
            if (submitButton?.isConnected) {
                submitButton.disabled = false;
                submitButton.innerHTML =
                    '<i class="fa-solid fa-floppy-disk mr-1"></i> Save Asset';
            }

            if (typeof ui !== 'undefined') ui.loading(false);
        }
    },

    /* Export and stats */
    exportCsv() {
        if (this.isViewOnlyPortal()) return;

        const query = String(document.getElementById('asset-search')?.value || '').trim().toLowerCase();
        const assets = (this.currentAssets || []).filter((asset) => !query || this.getAssetSearchText(asset).includes(query));
        const rawKeys = Array.from(new Set(assets.flatMap((asset) => Object.keys(asset.raw || {}))));
        const headers = [
            'Accountable Person',
            'Property No.',
            'Article / Description',
            'Category',
            'Asset Store',
            'Date Acquired',
            'Status',
            'Cost',
            ...(this.canUseGroupedAssetView() ? ['Health Score','Health Classification','Repair Count','Repairs Last 12 Months','Total Repair Cost','Repair Cost % of Acquisition','Active Incidents','Repeated Issue','Asset Health Recommendation'] : []),
            ...rawKeys.map((key) => this.humanizeFieldName(key))
        ];
        const csvRows = [headers, ...assets.map((asset) => {
            const raw = asset.raw || {};
            const health = this._getAssetHealth(asset);
            return [
                this.getAssignedUser(asset),
                this.getAssetId(asset),
                asset.article || asset.name || '',
                asset.category || '',
                this.getAssetSourceLabel(asset),
                asset.date || raw.dateAcquired || '',
                asset.status || raw.status || raw.remarks || '',
                asset.cost ?? raw.cost ?? '',
                ...(this.canUseGroupedAssetView() ? [health.score,health.classification,health.repairCount,health.recentRepairCount,health.totalRepairCost,health.repairCostRatio === null ? '' : (health.repairCostRatio * 100).toFixed(1),health.activeIncidentCount,health.repeatedIssue ? 'Yes' : 'No',health.recommendation] : []),
                ...rawKeys.map((key) => this.formatDetailValue(raw[key], key))
            ];
        })];
        const csv = csvRows.map((row) =>
            row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')
        ).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `aims-assets-by-accountable-person-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        void this._logClientAuditEvent('report.exported',{
            module:'AIMS Assets',
            recordId:'AIMS-ASSET-EXPORT',
            fieldPath:'assets.export.csv',
            newValue:'Exported',
            details:`Exported ${assets.length} AIMS asset record${assets.length===1?'':'s'} to CSV using the current filters.`,
            metadata:{
                report_type:'AIMS Asset Registry Export',
                format:'CSV',
                record_count:Number(assets.length || 0),
                search:String(document.getElementById('asset-search')?.value || ''),
                category_filter:String(this.assetFilters?.category || 'All'),
                source_filter:String(this.assetFilters?.source || 'All'),
                status_filter:String(this.assetFilters?.status || 'All'),
                health_filter:String(this.assetFilters?.health || 'All'),
                admin_view:Boolean(this.canManageAssets())
            }
        });
    },

    updateStats(data) {
        if (!Array.isArray(data)) return;

        let activeCount = 0;
        let repairCount = 0;
        let brokenCount = 0;
        const healthCounts = {Healthy:0,Watch:0,'High Risk':0,'Replacement Review':0};

        data.forEach((asset) => {
            const status = this._classifyAssetStatus(this._getAssetMeta(asset).status);
            if (status === 'Active') activeCount += 1;
            if (status === 'Repair') repairCount += 1;
            if (status === 'Unserviceable') brokenCount += 1;
            if (this.canUseGroupedAssetView()) {
                const health = this._getAssetHealth(asset);
                healthCounts[health.classification] = (healthCounts[health.classification] || 0) + 1;
            }
        });

        const setStat = (id, value) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        };

        setStat('stat-total', data.length);
        setStat('stat-active', activeCount);
        setStat('stat-repair', repairCount);
        setStat('stat-broken', brokenCount);
        setStat('stat-health-healthy', healthCounts.Healthy);
        setStat('stat-health-watch', healthCounts.Watch);
        setStat('stat-health-risk', healthCounts['High Risk']);
        setStat('stat-health-replace', healthCounts['Replacement Review']);
    },

    openEditModal(assetId) {
        if (this._denyAssetMutationForReadOnly()) return;
        const item = this._getAssetById(assetId);
        if (!item) { alert('Asset not found'); return; }
        this.closeEditModal();

        const raw = item.raw || {};
        const itemSource = this.getAssetSource(item);
        const modal = document.createElement('div');
        modal.id = 'asset-edit-modal';
        modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[130] flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-white w-full max-w-2xl rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
                <div class="px-5 py-4 border-b bg-slate-50 flex items-center justify-between">
                    <div>
                        <h3 class="font-bold text-slate-800">Edit AIMS Asset</h3>
                        <p class="text-xs text-slate-500">Modify details and save to the live AIMS registry.</p>
                    </div>
                    <button onclick="assetManager.closeEditModal()" class="text-slate-400 hover:text-slate-700 p-2">
                        <i class="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <form onsubmit="assetManager.submitEditAsset(event, '${this.escapeJsArg(assetId)}')" class="p-5 space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Asset Store</label>
                            <select id="edit-asset-source" class="w-full border rounded-lg px-3 py-2 text-sm" disabled>
                                <option value="SEMI" ${itemSource === 'SEMI' ? 'selected' : ''}>Semi-Expendable (ICS)</option>
                                <option value="PPE" ${itemSource === 'PPE' ? 'selected' : ''}>PPE / Capital (PAR)</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Date Acquired</label>
                            <input id="edit-asset-date" type="date" value="${raw.dateAcquired || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Fund Code</label>
                            <select id="edit-asset-fund" class="w-full border rounded-lg px-3 py-2 text-sm">
                                <option value="101Reg" ${raw.fundCode === '101Reg' ? 'selected' : ''}>101 Regular</option>
                                <option value="101Adm" ${raw.fundCode === '101Adm' ? 'selected' : ''}>101 Admin Cost</option>
                                <option value="SSP" ${raw.fundCode === 'SSP' ? 'selected' : ''}>SSP</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Property No.</label>
                            <input id="edit-asset-prop" type="text" value="${raw.propNo || raw.id || item.id || item.property_no || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-600 mb-1">Description / Article</label>
                        <textarea id="edit-asset-desc" rows="3" required class="w-full border rounded-lg px-3 py-2 text-sm">${raw.desc || raw.description || item.article || item.name || ''}</textarea>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">UACS</label>
                            <input id="edit-asset-uacs" type="text" value="${raw.uacs || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Unit</label>
                            <input id="edit-asset-unit" type="text" value="${raw.unit || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Cost</label>
                            <input id="edit-asset-cost" type="number" min="0" step="0.01" value="${raw.cost || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Assigned User</label>
                            <input id="edit-asset-user" type="text" value="${this.escapeHtml(this.getAssignedUser(item) === 'Unassigned / On Hand' ? '' : this.getAssignedUser(item))}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1">Useful Life (years)</label>
                            <input id="edit-asset-life" type="number" min="1" value="${raw.life || ''}" class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-600 mb-1">Status</label>
                        <input id="edit-asset-status" type="text" value="${raw.status || raw.remarks || item.status || 'Active'}" class="w-full border rounded-lg px-3 py-2 text-sm">
                    </div>
                    <div class="flex justify-end gap-2 pt-2 border-t">
                        <button type="button" onclick="assetManager.closeEditModal()" class="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold">Cancel</button>
                        <button type="submit" class="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold">
                            <i class="fa-solid fa-floppy-disk mr-1"></i> Save Changes
                        </button>
                    </div>
                </form>
            </div>
        `;

        modal.addEventListener('click', (event) => {
            if (event.target === modal) this.closeEditModal();
        });
        document.body.appendChild(modal);
    },

    closeEditModal() {
        const modal = document.getElementById('asset-edit-modal');
        if (modal) modal.remove();
    },

    async submitEditAsset(event, assetId) {
        if (this._denyAssetMutationForReadOnly()) return;
        event.preventDefault();

        const item = this._getAssetById(assetId);

        if (!item) {
            alert('Asset not found');
            return;
        }

        const raw = item.raw || {};
        const source = this.getAssetSource(item);
        const propNo = document.getElementById('edit-asset-prop').value.trim();
        const dateAcquired = document.getElementById('edit-asset-date').value || raw.dateAcquired || '';
        const fundCode = document.getElementById('edit-asset-fund').value;
        const desc = document.getElementById('edit-asset-desc').value.trim();
        const uacs = document.getElementById('edit-asset-uacs').value.trim();
        const unit = document.getElementById('edit-asset-unit').value.trim();
        const cost = parseFloat(document.getElementById('edit-asset-cost').value || '0');
        const user = document.getElementById('edit-asset-user').value.trim();
        const life = document.getElementById('edit-asset-life').value || raw.life || '5';
        const status =
            document.getElementById('edit-asset-status').value.trim() ||
            raw.status ||
            raw.remarks ||
            'Active';

        if (!desc) {
            alert('Please enter the asset description.');
            return;
        }

        if (!propNo) {
            alert('Property No. is required.');
            return;
        }

        if (!Number.isFinite(cost) || cost < 0) {
            alert('Please enter a valid acquisition cost.');
            return;
        }

        const updated = Object.assign({}, raw, {
            id: raw.id || item.id || Date.now().toString(),
            propNo,
            source,
            fundCode,
            uacs,
            desc,
            unit: unit || 'unit',
            cost,
            life,
            dateAcquired,
            salvage:
                raw.salvage !== undefined && raw.salvage !== null
                    ? raw.salvage
                    : (source === 'PPE' ? cost * 0.10 : cost * 0.05),
            qty: raw.qty || 1,
            remarks: user ? `Issued to ${user}` : 'Active/On Hand',
            status,
            accountable: user || ''
        });

        const submitButton =
            event.submitter ||
            document.querySelector('#asset-edit-modal button[type="submit"]');

        try {
            if (typeof ui !== 'undefined') ui.loading(true);

            if (submitButton) {
                submitButton.disabled = true;
                submitButton.innerHTML =
                    '<i class="fa-solid fa-circle-notch fa-spin mr-1"></i> Saving Changes...';
            }

            const result = await api.post('updateAsset', {
                original_asset_id: assetId,
                asset: updated,
                saved_by: window.currentUser?.name || '',
                saved_by_role: window.currentUser?.role || ''
            });

            if (!result?.success) {
                throw new Error(
                    result?.message ||
                    result?.error ||
                    'The database rejected the asset update.'
                );
            }

            this.closeEditModal();
            this.closePersonAssetsModal();

            this._publishRealtimeFallback(
                result,
                ['assets', 'dashboard'],
                {
                    action: 'asset.updated',
                    reason: 'asset-updated'
                }
            );

            await this._syncAfterAssetMutation(result);

            alert('Asset updated successfully.');
        } catch (error) {
            console.error('Edit asset error:', error);
            alert(
                'Failed to update asset in the database.\n\n' +
                (error?.message || 'Please check the ITSM database connection.')
            );
        } finally {
            if (submitButton?.isConnected) {
                submitButton.disabled = false;
                submitButton.innerHTML =
                    '<i class="fa-solid fa-floppy-disk mr-1"></i> Save Changes';
            }

            if (typeof ui !== 'undefined') ui.loading(false);
        }
    },

    async confirmDelete(assetId) {
        if (this._denyAssetMutationForReadOnly()) return;
        if (!confirm('Delete this asset? This action cannot be undone.')) return;
        await this.deleteAsset(assetId);
    },

    async deleteAsset(assetId) {
        if (this._denyAssetMutationForReadOnly()) return;
        const item = this._getAssetById(assetId);

        if (!item) {
            alert('Asset not found');
            return;
        }

        try {
            if (typeof ui !== 'undefined') ui.loading(true);

            const result = await api.post('deleteAsset', {
                asset_id: assetId,
                deleted_by: window.currentUser?.name || '',
                deleted_by_role: window.currentUser?.role || ''
            });

            if (!result?.success) {
                throw new Error(
                    result?.message ||
                    result?.error ||
                    'The database rejected the asset deletion.'
                );
            }

            this.closePersonAssetsModal();

            this._publishRealtimeFallback(
                result,
                ['assets', 'dashboard'],
                {
                    action: 'asset.deleted',
                    reason: 'asset-deleted'
                }
            );

            await this._syncAfterAssetMutation(result);

            alert('Asset deleted successfully.');
        } catch (error) {
            console.error('Delete asset error:', error);
            alert(
                'Failed to delete asset from the database.\n\n' +
                (error?.message || 'Please check the ITSM database connection.')
            );
        } finally {
            if (typeof ui !== 'undefined') ui.loading(false);
        }
    },

    async refreshFromRealtime(options = {}) {
        const searchValue =
            document.getElementById('asset-search')?.value || '';

        const personModal =
            document.getElementById('person-assets-modal');

        const activeGroupName = personModal
            ? personModal.querySelector('h3')?.textContent?.trim() || ''
            : '';

        if (this.canUseGroupedAssetView()) {
            await this._ensureHealthDatasets({ force: true });
        }

        if (
            typeof router !== 'undefined' &&
            typeof router._ensureDataset === 'function'
        ) {
            await router._ensureDataset(
                'assets',
                {
                    silent: options?.silent !== false,
                    force: true
                }
            );

            if (Array.isArray(router.currentData)) {
                this._adoptAssets(router.currentData);
            }
        } else {
            await this.initialize({
                silent: options?.silent !== false,
                force: true
            });
        }

        const searchInput =
            document.getElementById('asset-search');

        if (searchInput) {
            searchInput.value = searchValue;
        }

        const categoryFilter =
            document.getElementById('asset-category-filter');
        const sourceFilter =
            document.getElementById('asset-source-filter');
        const statusFilter =
            document.getElementById('asset-status-filter');
        const healthFilter =
            document.getElementById('asset-health-filter');

        if (categoryFilter) {
            categoryFilter.value =
                this.assetFilters?.category || 'All';
        }

        if (sourceFilter) {
            sourceFilter.value =
                this.assetFilters?.source || 'All';
        }

        if (statusFilter) {
            statusFilter.value =
                this.assetFilters?.status || 'All';
        }
        if (healthFilter) {
            healthFilter.value =
                this.assetFilters?.health || 'All';
        }

        this.filterTable();

        if (activeGroupName) {
            const groupIndex =
                (this.currentPersonGroups || []).findIndex(
                    (group) =>
                        group?.name === activeGroupName
                );

            if (groupIndex >= 0) {
                this.openPersonAssets(groupIndex, { refreshHealth: false });
            } else {
                this.closePersonAssetsModal();
            }
        }

        return {
            success: true,
            total: this.currentAssets.length
        };
    },

    filterTable() {
        const input = document.getElementById('asset-search');
        const tbody = document.getElementById('assets-table-body');
        if (!tbody) return;

        const query = String(input?.value || '').toLowerCase().trim();
        const rows = Array.from(tbody.getElementsByClassName('asset-row'));
        let visibleCount = 0;

        if (this.canUseGroupedAssetView()) {
            rows.forEach((row) => {
                const groupIndex = Number(row.dataset.groupIndex);
                const group = this.currentPersonGroups?.[groupIndex];

                if (!group) {
                    row.style.display = 'none';
                    return;
                }

                const groupNameMatches = !query || String(group.name || '').toLowerCase().includes(query);
                const matchingAssets = (group.assets || []).filter((asset) => this._assetMatchesActiveFilters(asset, query));
                const passes = matchingAssets.length > 0 || (
                    groupNameMatches &&
                    (group.assets || []).some((asset) => this._assetMatchesActiveFilters(asset, ''))
                );

                row.style.display = passes ? '' : 'none';
                if (passes) visibleCount += 1;
            });

            this._updateResultSummary(visibleCount, this.currentPersonGroups?.length || 0, true);
        } else {
            rows.forEach((row) => {
                const assetId = String(row.dataset.assetId || '');
                const asset = this._getAssetById(assetId);
                const passes = asset
                    ? this._assetMatchesActiveFilters(asset, query)
                    : false;

                row.style.display = passes ? '' : 'none';
                if (passes) visibleCount += 1;
            });

            this._updateResultSummary(visibleCount, this.currentAssets?.length || 0, false);
        }

        let emptyRow = document.getElementById('asset-filter-empty-row');

        if (visibleCount === 0 && rows.length > 0) {
            if (!emptyRow) {
                emptyRow = document.createElement('tr');
                emptyRow.id = 'asset-filter-empty-row';
                emptyRow.innerHTML = `<td colspan="${this.canUseGroupedAssetView() ? 7 : 5}" class="p-10 text-center">
                    <div class="mx-auto max-w-md">
                        <div class="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <i class="fa-solid fa-magnifying-glass"></i>
                        </div>
                        <p class="text-sm font-bold text-slate-700">No matching assets</p>
                        <p class="mt-1 text-xs text-slate-500">Try changing the search term or clearing one of the filters.</p>
                        <button type="button"
                                onclick="assetManager.clearFilters()"
                                class="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                            Clear Filters
                        </button>
                    </div>
                </td>`;
                tbody.appendChild(emptyRow);
            }
        } else if (emptyRow) {
            emptyRow.remove();
        }
    }
};

window.assetManager = assetManager;

window.__ITSM_ASSET_MANAGER_VERSION__ = 'aims-health-repair-history';
