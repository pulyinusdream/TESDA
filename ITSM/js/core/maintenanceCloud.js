
const maintenanceCloud = {FORM_CONFIG: Object.freeze({weekly_monitoring: Object.freeze({name: 'Weekly IT Monitoring'
        }),
        it_daily_monitoring: Object.freeze({name: 'IT Daily Monitoring'
        }),
        it_monthly_checklist: Object.freeze({name: 'IT Monthly Checklist'
        }),
        it_annual_monitoring: Object.freeze({name: 'IT Annual Monitoring'
        }),
        plumbing_pm_schedule: Object.freeze({name: 'Plumbing PM Schedule'
        }),
        vehicle_pm_schedule: Object.freeze({name: 'Vehicle Maintenance Plan'
        }),
        aircon_pm_schedule: Object.freeze({name: 'Aircon PM Schedule'
        }),
        generator_pm_schedule: Object.freeze({name: 'Generator PM Schedule'
        }),
        lighting_pm_schedule: Object.freeze({name: 'Lighting PM Schedule'
        }),
        housekeeping_maintenance_schedule: Object.freeze({name: 'Housekeeping Maintenance Schedule'
        }),
        gpmp_master_record: Object.freeze({name: 'GPMP Master Record'
        }),
        building_grounds_preventive_maintenance: Object.freeze({name: 'Building & Grounds Preventive Maintenance'
        }),
        biometric_preventive_maintenance: Object.freeze({name: 'Biometric Preventive Maintenance'
        }),
        waste_disposal_maintenance: Object.freeze({name: 'Waste Disposal Maintenance'
        })
    }),
    USER_NAME_FORMS:Object.freeze({
        it_daily_monitoring:true,
        weekly_monitoring:true,
        it_monthly_checklist:true,
        it_annual_monitoring:true,
        vehicle_pm_schedule:false,
        aircon_pm_schedule:false,
        generator_pm_schedule:false,
        lighting_pm_schedule:false,
        plumbing_pm_schedule:false,
        building_grounds_preventive_maintenance:false,
        housekeeping_maintenance_schedule:false,
        biometric_preventive_maintenance:false,
        waste_disposal_maintenance:false,
        gpmp_master_record:false
    }),
    EDITOR_FORM_DOM:Object.freeze({
        it_daily_monitoring:Object.freeze({sheet:'[data-daily-fit-sheet],.printable-area',title:'h2'}),
        weekly_monitoring:Object.freeze({sheet:'[data-weekly-fit-sheet],.printable-area',title:'h2'}),
        it_monthly_checklist:Object.freeze({sheet:'[data-monthly-fit-sheet],.printable-area',title:'h2'}),
        it_annual_monitoring:Object.freeze({sheet:'[data-annual-fit-sheet],.printable-area',title:'h2'}),
        vehicle_pm_schedule:Object.freeze({sheet:'[data-vehicle-pm-fit-sheet],.printable-area',title:'h2'}),
        aircon_pm_schedule:Object.freeze({sheet:'[data-aircon-fit-sheet],.printable-area',title:'h2'}),
        generator_pm_schedule:Object.freeze({sheet:'[data-generator-fit-sheet],.printable-area',title:'h2'}),
        lighting_pm_schedule:Object.freeze({sheet:'[data-lighting-fit-sheet],.printable-area',title:'h2'}),
        plumbing_pm_schedule:Object.freeze({sheet:'[data-plumbing-fit-sheet],.plumbing-sheet',title:'.plumbing-title'}),
        building_grounds_preventive_maintenance:Object.freeze({sheet:'.bg-paper,[data-bg-fit-sheet]',title:'.bg-title'}),
        housekeeping_maintenance_schedule:Object.freeze({sheet:'[data-housekeeping-fit-sheet],.printable-area',title:'h2'}),
        biometric_preventive_maintenance:Object.freeze({sheet:'.bio-paper,[data-bio-fit-sheet]',title:'.bio-title'}),
        waste_disposal_maintenance:Object.freeze({sheet:'.waste-paper,[data-waste-fit-sheet]',title:'.waste-title'})
    }),
    MAINTENANCE_ASSET_RULES:Object.freeze({
        it_daily_monitoring:Object.freeze({category:'IT Equipment'}),
        weekly_monitoring:Object.freeze({category:'IT Equipment'}),
        it_monthly_checklist:Object.freeze({category:'IT Equipment'}),
        it_annual_monitoring:Object.freeze({category:'IT Equipment'}),
        vehicle_pm_schedule:Object.freeze({terms:['vehicle','motor vehicle','car','van','pickup','motorcycle']}),
        aircon_pm_schedule:Object.freeze({terms:['aircon','air conditioner','air conditioning','split type','window type']}),
        generator_pm_schedule:Object.freeze({terms:['generator','genset']}),
        lighting_pm_schedule:Object.freeze({terms:['lighting','light fixture','lamp','bulb']}),
        plumbing_pm_schedule:Object.freeze({terms:['plumbing','water','faucet','lavatory','toilet','sink','pipe']}),
        biometric_preventive_maintenance:Object.freeze({terms:['biometric','fingerprint','time attendance']})
    }),
    _assetRegistry:[],
    _assetRegistryPromise:null,
    _assetRegistryLoadedAt:0,
    _assetRegistryTtlMs:60000,
    _maintenanceIdentity:new Map(),
    _preloadPromise: null,
    _preloadedAt: 0,
    _preloadTtlMs: 30000,
    DATABASE_ONLY:true,
    _latestRecords: [],
    _latestRecordsRole: 'shared',
    _loadPromises: new Map(),
    _autoSaveEntries: new Map(),
    _patchSaveEntries: new Map(),
    _autoSaveDefaultDelayMs: 700,
    _autoSaveRetryDelayMs:1500,
    _autoSaveMaxRetries:3,
    _syncChannel:null,
    _syncTabId:'maintenance-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),
    _remoteRefreshTimer:null,
    _editorNames:new Map(),
    _editorContexts:new Map(),
    _editorObserver:null,
    _editorMountTimer:null,
    _editorTitleRules:Object.freeze([
        ['it_daily_monitoring',/it\s+equipment.*daily|daily.*it\s+(?:equipment|monitoring)/i],
        ['weekly_monitoring',/weekly.*(?:it|equipment).*monitoring|(?:it|equipment).*maintenance.*weekly|weekly\s+it\s+monitoring/i],
        ['it_monthly_checklist',/it\s+equipment.*monthly|it\s+monthly\s+checklist/i],
        ['it_annual_monitoring',/it\s+equipment.*annual|it\s+annual\s+monitoring/i],
        ['vehicle_pm_schedule',/vehicle.*(?:maintenance|pm\s+schedule)/i],
        ['aircon_pm_schedule',/(?:aircon|air\s*conditioning).*(?:maintenance|pm\s+schedule)/i],
        ['generator_pm_schedule',/generator.*(?:maintenance|pm\s+schedule)/i],
        ['lighting_pm_schedule',/lighting.*(?:maintenance|pm\s+schedule)/i],
        ['plumbing_pm_schedule',/plumbing.*(?:maintenance|pm\s+schedule)/i],
        ['housekeeping_maintenance_schedule',/housekeeping.*maintenance/i],
        ['building_grounds_preventive_maintenance',/building\s*(?:&|and)\s*grounds.*maintenance/i],
        ['biometric_preventive_maintenance',/biometric.*maintenance/i],
        ['waste_disposal_maintenance',/waste\s+disposal.*maintenance/i]
    ]),
    /* Realtime */
    _cloneState(value){
        try{if(typeof structuredClone==='function')return structuredClone(value);}catch(error){}
        try{return JSON.parse(JSON.stringify(value));}catch(error){return value;}
    },
    _editorEnabled(formType=''){
        const key=String(formType||'').trim();
        return this.USER_NAME_FORMS[key]===true;
    },
    _editorExcluded(formType=''){
        return !this._editorEnabled(formType);
    },
    _editorKey(formType,period=''){
        return `${String(formType||'').trim()}::${String(period||'').trim()}`;
    },
    _normalizeStaffName(value=''){
        return String(value||'').replace(/^Issued\s+to\s+/i,'').replace(/^Accountable\s+to\s+/i,'').replace(/\s+/g,' ').trim();
    },
    _validStaffName(value=''){
        const name=this._normalizeStaffName(value);
        if(!name)return false;
        return !/^(unassigned|unassigned\s*\/\s*on hand|on hand|available|active|active\s*\/?\s*on hand|n\/a|none)$/i.test(name);
    },
    _assetPropertyNo(asset){
        return String(asset?.property_no||asset?.propertyNo||asset?.propNo||asset?.id||asset?.raw?.propNo||asset?.raw?.property_no||'').trim();
    },
    _assetId(asset){
        return String(asset?.asset_id||asset?.assetId||asset?.raw?.assetId||asset?.raw?.asset_id||asset?.id||'').trim();
    },
    _assetDescription(asset){
        return String(asset?.article||asset?.name||asset?.description||asset?.desc||asset?.raw?.desc||asset?.raw?.description||'Asset').trim();
    },
    _assetOptionLabel(asset,maxLength=54){
        const description=this._assetDescription(asset);
        const propertyNo=this._assetPropertyNo(asset);
        const clean=description.replace(/\s+/g,' ').trim();
        const short=clean.length>maxLength?clean.slice(0,Math.max(20,maxLength-1)).trimEnd()+'…':clean;
        return propertyNo?`${short} — ${propertyNo}`:short;
    },
    _assetAccountable(asset){
        return this._normalizeStaffName(asset?.accountable||asset?.user||asset?.raw?.accountable||asset?.raw?.accountablePerson||asset?.raw?.assignedUser||asset?.raw?.issuedTo||asset?.raw?.remarks||'');
    },
    _assetCategory(asset){
        return String(asset?.category||asset?.raw?.category||'').trim();
    },
    _normalizeAsset(asset){
        if(!asset||typeof asset!=='object')return null;
        const propertyNo=this._assetPropertyNo(asset);
        const accountable=this._assetAccountable(asset);
        return{...asset,property_no:propertyNo,asset_id:this._assetId(asset),description:this._assetDescription(asset),accountable,category:this._assetCategory(asset)};
    },
    async _loadAssetRegistry(force=false){
        const now=Date.now();
        if(!force&&this._assetRegistry.length&&this._assetRegistryLoadedAt&&now-this._assetRegistryLoadedAt<this._assetRegistryTtlMs)return this._assetRegistry;
        if(!force&&this._assetRegistryPromise)return this._assetRegistryPromise;
        this._assetRegistryPromise=(async()=>{
            try{
                let result=null;
                if(typeof api!=='undefined'&&typeof api.getAimsAssets==='function'){
                    try{result=await api.getAimsAssets({silent:true});}catch(error){}
                }
                if((!result||result.success!==true)&&typeof api!=='undefined'){
                    if(typeof api.getSilent==='function')result=await api.getSilent('getAssets',`&_=${Date.now()}`);
                    else if(typeof api.get==='function')result=await api.get('getAssets',`&_=${Date.now()}`);
                }
                const assets=Array.isArray(result?.assets)?result.assets:[];
                this._assetRegistry=assets.map(asset=>this._normalizeAsset(asset)).filter(Boolean);
                this._assetRegistryLoadedAt=Date.now();
                return this._assetRegistry;
            }catch(error){
                console.error('Maintenance asset registry load failed:',error);
                return this._assetRegistry;
            }finally{this._assetRegistryPromise=null;}
        })();
        return this._assetRegistryPromise;
    },
    _staffOptions(){
        return Array.from(new Set(this._assetRegistry.map(asset=>this._assetAccountable(asset)).filter(name=>this._validStaffName(name)))).sort((a,b)=>a.localeCompare(b));
    },
    _assetMatchesForm(asset,formType){
        const rule=this.MAINTENANCE_ASSET_RULES[formType];
        if(!rule)return true;
        if(rule.category&&String(this._assetCategory(asset)).toLowerCase()!==String(rule.category).toLowerCase())return false;
        if(Array.isArray(rule.terms)&&rule.terms.length){
            const haystack=[this._assetDescription(asset),this._assetCategory(asset),asset?.brand,asset?.raw?.uacs].map(v=>String(v||'').toLowerCase()).join(' ');
            return rule.terms.some(term=>haystack.includes(String(term).toLowerCase()));
        }
        return true;
    },
    _assetsForStaff(staffName,formType){
        const target=this._normalizeStaffName(staffName).toLowerCase();
        if(!target)return[];
        const assigned=this._assetRegistry.filter(asset=>this._assetAccountable(asset).toLowerCase()===target);
        const filtered=assigned.filter(asset=>this._assetMatchesForm(asset,formType));
        return filtered.length?filtered:assigned;
    },
    _identityKey(formType,period=''){
        return this._editorKey(formType,period);
    },
    _identityFromData(data,formType=''){
        if(this._editorExcluded(formType)||!data||typeof data!=='object')return{staffName:'',assetId:'',propertyNo:'',description:'',category:''};
        const meta=data.__record_meta&&typeof data.__record_meta==='object'?data.__record_meta:{};
        const identity=meta.maintenanceIdentity&&typeof meta.maintenanceIdentity==='object'?meta.maintenanceIdentity:{};
        return{
            staffName:this._normalizeStaffName(identity.accountable||identity.staffName||meta.editorName||data.editorName||data.header?.editorName||''),
            assetId:String(identity.assetId||'').trim(),
            propertyNo:String(identity.propertyNo||identity.property_no||'').trim(),
            description:String(identity.description||'').trim(),
            category:String(identity.category||'').trim()
        };
    },
    _editorFromData(data,formType=''){
        return this._identityFromData(data,formType).staffName;
    },
    _editorInput(formType=''){
        if(typeof document==='undefined')return null;
        if(!formType)return document.querySelector('[data-maintenance-editor-input="true"]');
        return[...document.querySelectorAll('[data-maintenance-editor-input="true"]')].find(input=>input.dataset.maintenanceForm===formType)||null;
    },
    _editorValue(formType,data,period=''){
        if(this._editorExcluded(formType))return'';
        const fromInput=this._normalizeStaffName(this._editorInput(formType)?.value||'');
        const fromData=this._editorFromData(data,formType);
        const fromPeriod=this._normalizeStaffName(this._editorNames.get(this._editorKey(formType,period))||'');
        const context=this._editorContexts.get(formType)||{};
        const fromContext=(!period||!context.period||String(context.period)===String(period))?this._normalizeStaffName(context.editorName||''):'';
        const loginName=this._normalizeStaffName(typeof window!=='undefined'?(window.currentUser?.name||''):'');
        return fromInput||fromData||fromPeriod||fromContext||(this._staffOptions().includes(loginName)?loginName:'');
    },
    _rememberEditor(formType,data,period=''){
        if(this._editorExcluded(formType))return'';
        const identity=this._identityFromData(data,formType);
        const normalizedPeriod=String(period||this.getPeriod(formType,data||{})).trim();
        const value=identity.staffName||this._normalizeStaffName(this._editorNames.get(this._editorKey(formType,normalizedPeriod))||'');
        this._editorContexts.set(formType,{period:normalizedPeriod,editorName:value});
        if(value)this._editorNames.set(this._editorKey(formType,normalizedPeriod),value);
        this._maintenanceIdentity.set(this._identityKey(formType,normalizedPeriod),identity.staffName?identity:{staffName:value,assetId:'',propertyNo:'',description:'',category:''});
        this._queueEditorMount();
        return value;
    },
    _currentIdentity(formType,period=''){
        const key=this._identityKey(formType,period);
        const remembered=this._maintenanceIdentity.get(key)||{};
        const staffName=this._editorValue(formType,null,period)||remembered.staffName||'';
        const assetSelect=typeof document!=='undefined'?[...document.querySelectorAll('[data-maintenance-asset-select="true"]')].find(node=>node.dataset.maintenanceForm===formType):null;
        const selectedProperty=String(assetSelect?.value||remembered.propertyNo||'').trim();
        const asset=this._assetRegistry.find(item=>this._assetPropertyNo(item)===selectedProperty)||null;
        return{
            staffName:this._normalizeStaffName(staffName),
            assetId:asset?this._assetId(asset):String(remembered.assetId||'').trim(),
            propertyNo:asset?this._assetPropertyNo(asset):selectedProperty,
            description:asset?this._assetDescription(asset):String(remembered.description||'').trim(),
            category:asset?this._assetCategory(asset):String(remembered.category||'').trim()
        };
    },
    _stateWithEditor(formType,state,period=''){
        const snapshot=this._cloneState(state);
        if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))return snapshot;
        if(this._editorExcluded(formType)){
            if(snapshot.__record_meta&&typeof snapshot.__record_meta==='object'){
                const meta={...snapshot.__record_meta};
                delete meta.editorName;
                delete meta.maintenanceIdentity;
                if(Object.keys(meta).length)snapshot.__record_meta=meta;else delete snapshot.__record_meta;
            }
            delete snapshot.editorName;
            if(snapshot.header&&typeof snapshot.header==='object'){snapshot.header={...snapshot.header};delete snapshot.header.editorName;}
            return snapshot;
        }
        const identity=this._currentIdentity(formType,period);
        const editorName=identity.staffName;
        if(editorName){
            snapshot.__record_meta={...(snapshot.__record_meta&&typeof snapshot.__record_meta==='object'?snapshot.__record_meta:{}),editorName,maintenanceIdentity:{
                accountable:editorName,
                staffName:editorName,
                assetId:identity.assetId,
                propertyNo:identity.propertyNo,
                description:identity.description,
                category:identity.category
            }};
            this._editorNames.set(this._editorKey(formType,period),editorName);
            this._editorContexts.set(formType,{period:String(period||'').trim(),editorName});
            this._maintenanceIdentity.set(this._identityKey(formType,period),identity);
        }
        return snapshot;
    },
    _formTypeFromTitle(text){
        const normalized=String(text||'').replace(/\s+/g,' ').trim();
        if(!normalized)return'';
        const match=this._editorTitleRules.find(([,rule])=>rule.test(normalized));
        return match?.[0]||'';
    },
    _editorField(formType){
        if(this._editorExcluded(formType))return null;
        const context=this._editorContexts.get(formType)||{};
        const period=String(context.period||'');
        const remembered=this._currentIdentity(formType,period);
        const wrap=document.createElement('div');
        wrap.dataset.maintenanceEditor='true';
        wrap.dataset.maintenanceForm=formType;
        wrap.style.cssText='display:flex;flex-direction:column;align-items:center;gap:6px;margin:8px auto 10px;font-size:12px;line-height:1.25;width:100%;';
        const makeRow=()=>{
            const row=document.createElement('div');
            row.style.cssText='display:grid;grid-template-columns:90px minmax(0,520px);align-items:center;justify-content:center;column-gap:10px;width:100%;max-width:640px;margin:0 auto;';
            return row;
        };
        const nameRow=makeRow();
        const label=document.createElement('label');
        label.textContent='Name:';
        label.style.cssText='font-weight:700;white-space:nowrap;text-align:right;';
        const select=document.createElement('select');
        select.dataset.maintenanceEditorInput='true';
        select.dataset.maintenanceForm=formType;
        select.dataset.maintenancePeriod=period;
        select.id=`maintenance-editor-${formType}`;
        label.htmlFor=select.id;
        select.style.cssText='width:100%;min-width:0;max-width:100%;border:0;border-bottom:1px solid #111;background:#fff;padding:4px 28px 4px 8px;text-align:left;font:inherit;outline:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        const placeholder=document.createElement('option');
        placeholder.value='';
        placeholder.textContent=this._assetRegistry.length?'Select accountable staff':'Loading staff...';
        select.append(placeholder);
        const staffOptions=this._staffOptions();
        staffOptions.forEach(name=>{
            const option=document.createElement('option');
            option.value=name;
            option.textContent=name;
            select.append(option);
        });
        const preferred=this._normalizeStaffName(remembered.staffName||window.currentUser?.name||'');
        if(preferred&&staffOptions.includes(preferred))select.value=preferred;
        nameRow.append(label,select);
        const assetRow=makeRow();
        const assetLabel=document.createElement('label');
        assetLabel.textContent='Asset:';
        assetLabel.style.cssText='font-weight:700;white-space:nowrap;text-align:right;';
        const assetSelect=document.createElement('select');
        assetSelect.dataset.maintenanceAssetSelect='true';
        assetSelect.dataset.maintenanceForm=formType;
        assetSelect.dataset.maintenancePeriod=period;
        assetSelect.style.cssText='width:100%;min-width:0;max-width:100%;border:0;border-bottom:1px solid #111;background:#fff;padding:4px 28px 4px 8px;text-align:left;font:inherit;outline:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        assetRow.append(assetLabel,assetSelect);
        const propertyRow=makeRow();
        const propertyLabel=document.createElement('span');
        propertyLabel.textContent='Property No.:';
        propertyLabel.style.cssText='font-weight:700;white-space:nowrap;text-align:right;';
        const propertyValue=document.createElement('span');
        propertyValue.dataset.maintenancePropertyDisplay='true';
        propertyValue.dataset.maintenanceForm=formType;
        propertyValue.style.cssText='width:100%;min-width:0;max-width:100%;border-bottom:1px solid #111;padding:4px 8px;text-align:left;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        propertyRow.append(propertyLabel,propertyValue);
        const refreshAssets=()=>{
            const staffName=this._normalizeStaffName(select.value);
            const previous=String(assetSelect.value||remembered.propertyNo||'').trim();
            assetSelect.innerHTML='';
            const assets=this._assetsForStaff(staffName,formType);
            const first=document.createElement('option');
            first.value='';
            first.textContent=staffName?(assets.length?'Select assigned asset':'No assigned assets found'):'Select staff first';
            assetSelect.append(first);
            assets.forEach(asset=>{
                const propertyNo=this._assetPropertyNo(asset);
                const option=document.createElement('option');
                option.value=propertyNo;
                option.textContent=this._assetOptionLabel(asset,54);
                option.title=`${this._assetDescription(asset)}${propertyNo?` — ${propertyNo}`:''}`;
                assetSelect.append(option);
            });
            if(previous&&assets.some(asset=>this._assetPropertyNo(asset)===previous))assetSelect.value=previous;
            else if(assets.length===1)assetSelect.value=this._assetPropertyNo(assets[0]);
            propertyValue.textContent=assetSelect.value||'—';
            const selectedAsset=assets.find(asset=>this._assetPropertyNo(asset)===assetSelect.value);
            assetSelect.title=selectedAsset?`${this._assetDescription(selectedAsset)}${this._assetPropertyNo(selectedAsset)?` — ${this._assetPropertyNo(selectedAsset)}`:''}`:'';
            const identity=this._currentIdentity(formType,period);
            this._maintenanceIdentity.set(this._identityKey(formType,period),identity);
        };
        const rememberStaff=()=>{
            const value=this._normalizeStaffName(select.value);
            const active=this._editorContexts.get(formType)||{};
            const activePeriod=String(select.dataset.maintenancePeriod||active.period||'').trim();
            this._editorNames.set(this._editorKey(formType,activePeriod),value);
            this._editorContexts.set(formType,{period:activePeriod,editorName:value});
            refreshAssets();
            this._saveEditorThroughActiveAutosave(formType);
        };
        select.addEventListener('change',rememberStaff);
        assetSelect.addEventListener('change',()=>{
            propertyValue.textContent=assetSelect.value||'—';
            const selected=this._assetRegistry.find(asset=>this._assetPropertyNo(asset)===assetSelect.value);
            assetSelect.title=selected?`${this._assetDescription(selected)}${this._assetPropertyNo(selected)?` — ${this._assetPropertyNo(selected)}`:''}`:'';
            const activePeriod=String(assetSelect.dataset.maintenancePeriod||period||'').trim();
            this._maintenanceIdentity.set(this._identityKey(formType,activePeriod),this._currentIdentity(formType,activePeriod));
            this._saveEditorThroughActiveAutosave(formType);
        });
        wrap.append(nameRow,assetRow,propertyRow);
        refreshAssets();
        return wrap;
    },
    _saveEditorThroughActiveAutosave(formType){
        const context=this._editorContexts.get(formType)||{};
        const candidates=[...this._autoSaveEntries.values()].filter(entry=>entry.formType===formType&&(!context.period||String(entry.period)===String(context.period)));
        const entry=candidates[candidates.length-1];
        if(!entry)return false;
        this.scheduleAutoSave(formType,entry.stateSource,{...entry.options,role:entry.role,period:entry.period,recordId:entry.recordId,delayMs:150});
        return true;
    },
    _editorDomConfig(formType=''){
        return this.EDITOR_FORM_DOM[String(formType||'').trim()]||null;
    },
    _editorTitleMatches(formType,text=''){
        const raw=String(text||'').replace(/\s+/g,' ').trim().toUpperCase();
        if(!raw)return false;
        const aliases={
            it_daily_monitoring:['IT EQUIPMENT MAINTENANCE MONITORING (DAILY)','IT EQUIPMENT DAILY MAINTENANCE','IT DAILY MONITORING'],
            weekly_monitoring:['WEEKLY IT MONITORING','IT EQUIPMENT WEEKLY MONITORING','IT EQUIPMENT MAINTENANCE MONITORING (WEEKLY)'],
            it_monthly_checklist:['IT EQUIPMENT MAINTENANCE CHECKLIST (MONTHLY)','IT EQUIPMENT MONTHLY MAINTENANCE','IT MONTHLY CHECKLIST'],
            it_annual_monitoring:['IT EQUIPMENT MAINTENANCE MONITORING (ANNUAL)','IT EQUIPMENT ANNUAL MAINTENANCE','IT ANNUAL MONITORING'],
            vehicle_pm_schedule:['VEHICLE MAINTENANCE SCHEDULE','VEHICLE MAINTENANCE PLAN','VEHICLE PM SCHEDULE'],
            aircon_pm_schedule:['AIR CONDITIONING UNITS PREVENTIVE MAINTENANCE SCHEDULE','AIRCON PM SCHEDULE','AIR CONDITIONING PREVENTIVE MAINTENANCE'],
            generator_pm_schedule:['GENERATOR PREVENTIVE MAINTENANCE SCHEDULE','GENERATOR PM SCHEDULE','GENERATOR PREVENTIVE MAINTENANCE'],
            lighting_pm_schedule:['LIGHTING SYSTEM MAINTENANCE SCHEDULE','LIGHTING PM SCHEDULE','LIGHTING PREVENTIVE MAINTENANCE'],
            plumbing_pm_schedule:['PLUMBING SYSTEM MAINTENANCE SCHEDULE','PLUMBING PM SCHEDULE','PLUMBING PREVENTIVE MAINTENANCE'],
            building_grounds_preventive_maintenance:['BUILDING AND GROUNDS PREVENTIVE MAINTENANCE SCHEDULE','BUILDING & GROUNDS PREVENTIVE MAINTENANCE','BUILDING AND GROUNDS PREVENTIVE MAINTENANCE'],
            housekeeping_maintenance_schedule:['HOUSEKEEPING MAINTENANCE SCHEDULE','HOUSEKEEPING MAINTENANCE SCHEDULE (FOR THE YEAR'],
            biometric_preventive_maintenance:['BIOMETRIC PREVENTIVE MAINTENANCE SCHEDULE','BIOMETRIC PREVENTIVE MAINTENANCE'],
            waste_disposal_maintenance:['WASTE DISPOSAL MAINTENANCE SCHEDULE','WASTE DISPOSAL MAINTENANCE']
        };
        return(aliases[formType]||[]).some(alias=>raw===alias||raw.startsWith(alias));
    },
    _removeExistingEditorField(existing){
        if(!existing)return;
        const row=existing.matches?.('tr')?existing:existing.closest?.('tr[data-maintenance-editor="true"]');
        if(row){row.remove();return;}
        existing.remove();
    },
    _removeLegacyEditorUserRows(root=document){
        if(typeof document==='undefined'||!root?.querySelectorAll)return 0;
        let removed=0;
        [...root.querySelectorAll('label,span,p,div,td,th')].forEach(node=>{
            if(!node.isConnected||node.closest('[data-maintenance-editor="true"]'))return;
            const txt=String(node.textContent||'').replace(/\s+/g,' ').trim().toUpperCase();
            if(txt!=='EDITOR / USER'&&!txt.startsWith('EDITOR / USER '))return;
            if(node.closest('.printable-area,.plumbing-sheet,.bg-paper,.bio-paper,.waste-paper'))return;
            let target=node;
            let cursor=node.parentElement;
            while(cursor&&cursor!==document.body){
                const ctext=String(cursor.textContent||'').replace(/\s+/g,' ').trim().toUpperCase();
                if(ctext.includes('VIEWING DATE')||ctext.includes('RECORD STATUS')||ctext.includes('PRINT')||ctext.includes('SUBMIT'))break;
                target=cursor;
                if(cursor.querySelector?.('input,select,textarea'))break;
                if(cursor.children.length>5)break;
                cursor=cursor.parentElement;
            }
            try{target.remove();removed++;}catch(error){}
        });
        return removed;
    },
    _stripGpmpEditorFields(root=document){
        if(typeof document==='undefined')return 0;
        let removed=0;
        document.querySelectorAll('[data-maintenance-editor="true"][data-maintenance-form="gpmp_master_record"]').forEach(node=>{
            this._removeExistingEditorField(node);removed++;
        });
        return removed;
    },
    _removeMisplacedEditorFields(){
        if(typeof document==='undefined')return;
        document.querySelectorAll('[data-maintenance-editor="true"]').forEach(node=>{
            const formType=String(node.dataset.maintenanceForm||'').trim();
            if(this._editorExcluded(formType)){this._removeExistingEditorField(node);return;}
            const config=this._editorDomConfig(formType);
            if(!config)return;
            const sheet=node.closest(config.sheet);
            if(!sheet)this._removeExistingEditorField(node);
        });
    },
    _findEditorTarget(formType,root=document){
        if(!this._editorEnabled(formType)||!root?.querySelectorAll)return null;
        const config=this._editorDomConfig(formType);
        if(!config)return null;
        const sheets=[...root.querySelectorAll(config.sheet)];
        for(const sheet of sheets){
            const titleCandidates=[...sheet.querySelectorAll(config.title||'h1,h2,h3,h4,h5,h6')];
            const exact=titleCandidates.find(node=>this._editorTitleMatches(formType,node.textContent));
            if(exact)return{sheet,title:exact};
        }
        return null;
    },
    _insertEditorField(title,formType){
        if(this._editorExcluded(formType)||!title)return null;
        const config=this._editorDomConfig(formType);
        const sheet=config?title.closest(config.sheet):null;
        if(!sheet)return null;
        const context=this._editorContexts.get(formType)||{};
        let existing=[...document.querySelectorAll('[data-maintenance-editor="true"]')]
            .find(node=>node.dataset.maintenanceForm===formType&&node.closest(config.sheet)===sheet);
        if(existing){
            const input=existing.querySelector('[data-maintenance-editor-input="true"]');
            if(input&&document.activeElement!==input){
                const value=this._editorValue(formType,null,context.period);
                if(value&&[...input.options].some(option=>option.value===value))input.value=value;
                input.dataset.maintenancePeriod=String(context.period||'');
            }
            const assetSelect=existing.querySelector('[data-maintenance-asset-select="true"]');
            if(assetSelect)assetSelect.dataset.maintenancePeriod=String(context.period||'');
            return existing;
        }
        const field=this._editorField(formType);
        if(!field)return null;
        field.style.cssText='display:flex;align-items:center;justify-content:center;gap:10px;margin:8px auto 10px;font-size:12px;line-height:1.2;text-align:center;width:100%;';
        const input=field.querySelector('[data-maintenance-editor-input="true"]');
        if(input)input.style.cssText='min-width:260px;max-width:420px;width:38%;border:0;border-bottom:1px solid #111;background:transparent;padding:2px 6px;text-align:center;font:inherit;outline:none;';
        title.insertAdjacentElement('afterend',field);
        return field;
    },
    mountEditorFields(root=document){
        if(typeof document==='undefined'||!root?.querySelectorAll)return 0;
        if(!this._assetRegistry.length&&!this._assetRegistryPromise){
            this._loadAssetRegistry(false).then(()=>this._queueEditorMount()).catch(()=>{});
        }
        this._stripGpmpEditorFields(root);
        this._removeLegacyEditorUserRows(root);
        this._removeMisplacedEditorFields();
        let mounted=0;
        Object.keys(this.USER_NAME_FORMS).forEach(formType=>{
            if(!this._editorEnabled(formType))return;
            const target=this._findEditorTarget(formType,root);
            if(!target)return;
            if(this._insertEditorField(target.title,formType))mounted++;
        });
        this._ensureEditorPrintStyle();
        return mounted;
    },
    refreshEditorFields(root=null){
        if(typeof document==='undefined')return 0;
        return this.mountEditorFields(root||document.getElementById('app-content')||document);
    },
    _queueEditorMount(){
        if(typeof window==='undefined'||typeof document==='undefined')return;
        if(this._editorMountTimer)window.clearTimeout(this._editorMountTimer);
        this._editorMountTimer=window.setTimeout(()=>{this._editorMountTimer=null;this.mountEditorFields(document.getElementById('app-content')||document);},0);
    },
    _ensureEditorPrintStyle(){
        if(typeof document==='undefined'||document.getElementById('maintenance-editor-print-style'))return;
        const style=document.createElement('style');
        style.id='maintenance-editor-print-style';
        style.textContent='@media print{[data-maintenance-editor="true"]{display:flex!important;break-inside:avoid;margin:2px 0 5px!important}[data-maintenance-editor-input="true"],[data-maintenance-asset-select="true"]{border:0!important;border-bottom:1px solid #000!important;background:transparent!important;color:#000!important;box-shadow:none!important;appearance:none!important}[data-maintenance-property-display="true"]{border-bottom:1px solid #000!important;color:#000!important}}';
        document.head.append(style);
    },
    _ensureEditorBridge(){
        if(typeof window==='undefined'||typeof document==='undefined')return;
        this._ensureEditorPrintStyle();
        this._queueEditorMount();
        if(this._editorObserver)return;
        const start=()=>{
            const root=document.getElementById('app-content')||document.body;
            if(!root)return;
            this._editorObserver=new MutationObserver(()=>this._queueEditorMount());
            this._editorObserver.observe(root,{childList:true,subtree:true});
            this._queueEditorMount();
        };
        if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
    },
    _normalizeMaintenanceRole(role){
        const value=String(role||'shared').trim();
        if(!value)return'shared';
        const key=value.toLowerCase();
        return['shared','admin','user','staff','it focal','it_focal','it-focal'].includes(key)?'shared':value;
    },
    _recordTimestamp(record){
        const value=record?.lastUpdated||record?.last_updated||record?.updatedAt||record?.updated_at||'';
        const parsed=new Date(value).getTime();
        return Number.isFinite(parsed)?parsed:0;
    },
    _semanticRecordKey(record){
        const normalized=this._normalizeRecord(record);
        if(!normalized)return'';
        return[normalized.formType,this._normalizeMaintenanceRole(normalized.role),normalized.period].join('::');
    },
    _normalizeRecord(record){
        if(!record||typeof record!=='object')return null;
        const formType=String(record.formType||record.form_type||'').trim();
        const role=this._normalizeMaintenanceRole(record.role||'shared');
        const period=String(record.period||'').trim();
        const recordId=String(record.recordId||record.record_id||'').trim();
        const data=record.data&&typeof record.data==='object'?this._cloneState(record.data):null;
        if(!formType||!period||!recordId||!data)return null;
        return{...record,recordId,formType,formName:String(record.formName||record.form_name||this._config(formType)?.name||''),role,period,data,lastUpdated:String(record.lastUpdated||record.last_updated||record.updatedAt||record.updated_at||'')};
    },
    _syncRouterRecord(record){
        const normalized=this._normalizeRecord(record);
        if(!normalized||typeof router==='undefined')return false;
        const records=Array.isArray(router._maintenanceDatabaseRecords)?[...router._maintenanceDatabaseRecords]:[];
        const index=records.findIndex(item=>String(item?.recordId||item?.record_id||'').trim()===normalized.recordId);
        if(index>=0)records[index]={...records[index],...normalized};
        else records.push(normalized);
        router._maintenanceDatabaseRecords=records;
        if(router._datasetLoaded&&typeof router._datasetLoaded==='object')router._datasetLoaded.maintenance=true;
        if(typeof router._extractMaintenanceDashboardRecords==='function'){
            try{router.currentMaintenancePlan=router._extractMaintenanceDashboardRecords(records);}catch(error){}
        }
        return true;
    },
    _weeklyFrequencyQueues: new Map(),
    deferWeeklyFrequencyRefresh(period) {
        const queue = this._weeklyFrequencyQueues.get(period);
        if (!queue) return false;
        queue.refreshAfterSave = true;
        return true;
    },
    async cycleWeeklyFrequencyPeriod(view, button, dateId, statusId) {
        if (button?.dataset.weeklyPeriodEditable !== '1') return;
        const rowKey = String(button.dataset.weeklyPeriodItem || '').trim();
        const frequency = String(button.dataset.weeklyPeriodFreq || '').trim().toLowerCase();
        const periodKey = String(button.dataset.weeklyPeriodKey || '').trim();
        if (!rowKey || !frequency || !periodKey) return;

        const period = view.normalizeWeekPeriod(view.getAnchorDate());
        const dateInput = document.getElementById(dateId);
        const historyState = dateInput?.dataset.weeklyHistory;
        if (!historyState || historyState === 'loading') return;
        const editableRows = Array.from(document.querySelectorAll(
            '.weekly-monitoring-table [data-weekly-progress-editable="1"]'
        )).filter(cell => cell.dataset.weeklyProgressFreq === frequency)
            .map(cell => cell.dataset.weeklyProgressItem);
        if (!editableRows.includes(rowKey)) return;

        const statusFor = (key, date) => view.getFrequencyPeriodStatus(key, frequency, date);
        let targets = historyState === 'partial' ? [{ rowKey, periodKey }] : this.chooseITCheckTargets({
            button, rowKey, editableRows, periodKey, statusFor, frequency,
            task: view.findItem(rowKey),
            calendarItems: view.getFrequencyPeriods(frequency),
            groupFor: key => view.getBulkStatusGroup(view.findItem(key)),
            ensureDialog: () => view.ensureCheckAllDialog()
        });
        if (!Array.isArray(targets)) {
            targets = await targets;
            if (!dateInput.isConnected || dateInput.dataset.weeklyHistory !== 'ready' ||
                view.normalizeWeekPeriod(view.getAnchorDate()) !== period) return;
        }
        if (!targets.length) return;

        let queue = this._weeklyFrequencyQueues.get(period);
        if (!queue) {
            queue = { view, period, dateId, statusId, pending: new Map(), busy: false, timer: 0, refreshAfterSave: false };
            this._weeklyFrequencyQueues.set(period, queue);
        }

        for (const { rowKey: target, periodKey: occurrence } of targets) {
            const key = [target, frequency, occurrence].join(':');
            const current = statusFor(target, occurrence);
            const status = current === '' ? 'checked' : current === 'checked' ? 'x' : '';
            const before = queue.pending.get(key)?.before ?? current;
            const item = view.findItem(target);
            const auditTask = item ? { task: item.task, specific: item.specific, component: item.component } : null;
            queue.pending.set(key, { rowKey: target, frequency, periodKey: occurrence, status, before, auditTask });
            view.setFrequencyPeriodStatus(target, frequency, occurrence, status);
        }
        queue.editingState = view.frequencyPeriodState;
        view.renderFrequencyDialog(rowKey, frequency, true);
        view.updateFrequencySummaryButtons();

        const message = document.getElementById(statusId);
        if (message) {
            message.textContent = 'Saving to Weekly IT database...';
            message.style.color = '#64748b';
        }
        if (!queue.busy && !queue.timer) {
            queue.timer = window.setTimeout(() => this._flushWeeklyFrequencyQueue(queue), 200);
        }
    },
    getPendingWeeklyFrequencyStatus(period, row, frequency, periodKey) {
        const queue = this._weeklyFrequencyQueues.get(period);
        const key = [row, frequency, periodKey].join(':');
        return queue?.pending.get(key)?.status ?? queue?.inFlight?.get(key)?.status;
    },
    async _flushWeeklyFrequencyQueue(queue) {
        queue.timer = 0;
        queue.busy = true;
        const { view, period, dateId, statusId } = queue;
        const entries = [...queue.pending.entries()].slice(0, 100);
        queue.inFlight = new Map(entries);
        const changes = entries.map(([, { rowKey, frequency, periodKey, status, auditTask }]) => (
            { rowKey, frequency, periodKey, status, auditTask }
        ));
        entries.forEach(([key]) => queue.pending.delete(key));
        const batchId = window.crypto?.randomUUID?.() ||
            ('weekly-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
        const recordId = ['weekly_monitoring', 'shared', period].join(':');
        const payload = {
            formType: 'weekly_monitoring', role: 'shared', period, recordId, batchId, changes,
            saved_by: window.currentUser?.name || window.currentUser?.fullName || window.currentUser?.displayName || 'User',
            saved_by_role: window.currentUser?.role || ''
        };
        const active = () => {
            const date = document.getElementById(dateId)?.value;
            return date && view.normalizeWeekPeriod(date) === period && queue.editingState === view.frequencyPeriodState;
        };
        const redrawProgress = () => {
            const dialog = document.querySelector('#weekly-frequency-drilldown-dialog[open]');
            if (dialog) {
                const { frequencyRow, frequencyCode, frequencyEditable } = dialog.dataset;
                view.renderFrequencyDialog(frequencyRow, frequencyCode, frequencyEditable === '1');
            }
            view.updateFrequencySummaryButtons();
        };
        let confirmed = false;
        let failure = '';
        try {
            const result = await api.postSilent('saveWeeklyMaintenanceFrequencyBatch', payload);
            if (!result?.success) throw new Error(result?.message || result?.error || 'Unable to save Weekly IT changes.');

            const data = result.data;
            const savedPeriods = data?.__frequencyPeriods;
            const finalSavedAt = result.lastUpdated || new Date().toISOString();
            const hasSnapshot = result.period === period && savedPeriods &&
                typeof savedPeriods === 'object' && !Array.isArray(savedPeriods);
            queue.inFlight = null;
            if (hasSnapshot) {
                const cached = view.getStoredRecord(period);
                if (!(Date.parse(cached?.lastUpdated) > Date.parse(finalSavedAt))) {
                    view.setStoredRecord(period, data, finalSavedAt);
                    if (active()) {
                        this.getITPlanOccurrences([{ formType: payload.formType, period, lastUpdated: finalSavedAt, data }],
                            view.getFrequencyAnchorDate().slice(0, 7), view.frequencyHistory);
                        view.frequencyPeriodState = this._cloneState(savedPeriods);
                        for (const change of queue.pending.values()) {
                            change.before = view.getFrequencyPeriodStatus(change.rowKey, change.frequency, change.periodKey);
                            view.setFrequencyPeriodStatus(change.rowKey, change.frequency, change.periodKey, change.status);
                        }
                        queue.editingState = view.frequencyPeriodState;
                        redrawProgress();
                        confirmed = true;
                    }
                    if (!result.duplicate && !result.unchanged) {
                        this._broadcastSavedRecord({
                            recordId: result.recordId || recordId,
                            formType: payload.formType, role: payload.role, period,
                            lastUpdated: finalSavedAt, data
                        }, result);
                    }
                }
            }
            if (active()) {
                view.hasLoadedRecord = true;
                const message = document.getElementById(statusId);
                if (message && !queue.pending.size) {
                    message.textContent = 'Saved to Weekly IT database · ' + new Date(finalSavedAt).toLocaleString();
                    message.style.color = '#10b981';
                }
            }
        } catch (error) {
            queue.inFlight = null;
            failure = error?.message || 'Unable to save Weekly IT changes.';
            for (const [key, change] of entries) {
                const later = queue.pending.get(key);
                if (later) {
                    later.before = change.before;
                } else if (active()) {
                    view.setFrequencyPeriodStatus(change.rowKey, change.frequency, change.periodKey, change.before);
                }
            }
            if (active()) {
                redrawProgress();
                const message = document.getElementById(statusId);
                if (message) {
                    message.textContent = failure;
                    message.style.color = '#ef4444';
                }
            }
        } finally {
            queue.busy = false;
            if (queue.pending.size) {
                queue.refreshAfterSave ||= !confirmed;
                queue.timer = window.setTimeout(() => this._flushWeeklyFrequencyQueue(queue), 0);
            } else {
                this._weeklyFrequencyQueues.delete(period);
                if (!failure || queue.refreshAfterSave) {
                    window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
                        detail: {
                            formType: 'weekly_monitoring', period,
                            source: 'weekly-frequency-batch-save',
                            confirmedInEditor: confirmed && !queue.refreshAfterSave
                        }
                    }));
                }
            }
        }
    },
    _ensureSyncBridge(){
        if(typeof window==='undefined'||this._syncBridgeReady)return;
        this._syncBridgeReady=true;
        const receive=payload=>{
            if(!payload||payload.type!=='maintenance-record-saved'||payload.sourceTabId===this._syncTabId)return;
            const record=this._normalizeRecord(payload.record);
            if(!record)return;
            this._upsertLatestRecord(record,record.role||'shared');
            this._adoptRemoteAutosaveBaseline(record);
            try{window.dispatchEvent(new CustomEvent('maintenancecloud:remote-record',{detail:{record,realtime:payload.realtime||null}}));}catch(error){}
        };
        if(typeof BroadcastChannel==='function'){
            try{
                this._syncChannel=new BroadcastChannel('itsm-maintenance-sync-v1');
                this._syncChannel.onmessage=event=>receive(event.data);
            }catch(error){this._syncChannel=null;}
        }
    },
    _broadcastSavedRecord(record,result){
        if(typeof window==='undefined')return;
        this._ensureSyncBridge();
        const normalized=this._normalizeRecord(record);
        if(!normalized)return;
        const payload={type:'maintenance-record-saved',sourceTabId:this._syncTabId,at:Date.now(),record:normalized,realtime:result?.realtime||null};
        if(this._syncChannel){
            try{this._syncChannel.postMessage(payload);}catch(error){}
        }
    },
    _acknowledgeRealtimeSave(result,domains,meta={}){
        const rt=result?.realtime;
        const client=typeof window!=='undefined'?window.itsmRealtime:null;
        if(!rt||!client)return false;
        const revision=Number(rt.revision)||0;
        const domainList=Array.from(new Set((Array.isArray(domains)?domains:[domains]).map(v=>String(v||'').trim()).filter(Boolean)));
        if(revision){
            client._lastLocalMutationRevision=Math.max(Number(client._lastLocalMutationRevision)||0,revision);
            client._lastProcessedRevision=Math.max(Number(client._lastProcessedRevision)||0,revision);
        }
        domainList.forEach(domain=>{
            const domainRevision=Number(rt.domains?.[domain])||revision||0;
            if(!domainRevision)return;
            if(!client._lastProcessedDomainRevisions||typeof client._lastProcessedDomainRevisions!=='object')client._lastProcessedDomainRevisions={};
            client._lastProcessedDomainRevisions[domain]=Math.max(Number(client._lastProcessedDomainRevisions[domain])||0,domainRevision);
        });
        const eventId=String(rt.lastEvent?.id||'');
        if(eventId)client._lastProcessedEventId=eventId;
        if(typeof client._mergeState==='function'&&rt.domains&&typeof rt.domains==='object'){
            client._baselineSeeded=true;
            client._mergeState({success:true,revision,domains:rt.domains,updatedAt:rt.updatedAt||'',lastEvent:rt.lastEvent||null});
        }
        if(typeof client._broadcast==='function'){
            client._broadcast({type:'mutation',
                sourceTabId:client._tabId||'',
                revision,
                domains:domainList,
                realtime:rt,
                action:meta.action||rt.lastEvent?.action||'maintenance.form.updated',
                eventId,
                timestamp:Date.now()
            });
        }
        return true;
    },
    _publishRealtimeFallback(result,domains,meta={}){
        if(result?.realtime)return true;
        if(typeof window!=='undefined'&&window.itsmRealtime&&typeof window.itsmRealtime.notifyLocalChange==='function'){
            window.itsmRealtime.notifyLocalChange(domains,{action:meta.action||'',
                reason:meta.reason||'maintenance-cloud-fallback',
                revision:Number(meta.revision)||0,
                eventId:meta.eventId||''
            });
            return true;
        }
        return false;
    },
    async _refreshMaintenanceRealtime(domains=['maintenance','dashboard'],options={}){
        if(typeof router!=='undefined'&&typeof router.refreshRealtimeDomains==='function'){
            await router.refreshRealtimeDomains(domains,{silent:true,
                preserveUiState:true,
                source:options.source||'maintenance-cloud',
                reason:options.reason||'maintenance-sync'
            });
        }
    },
    /* Record identity */
    getPeriod(formType, state = {}) {
        const candidates = [
            state?.header?.year,
            state?.text?.year,
            state?.['header:period'],
            state?.period,
            state?.weekDate,
            state?.date,
            state?.year
        ];
        for(const candidate of candidates) {
            if(candidate !== undefined && candidate !== null && String(candidate).trim()) {
                return String(candidate).trim();
            }
        }
        if(formType === 'weekly_monitoring') {
            return new Date().toISOString().slice(0, 10);
        }
        return String(new Date().getFullYear());
    },
    getRecordId(formType, role, period, options = {}) {
        if(options.recordId) return String(options.recordId);
        return [formType, role, period]
            .map((value) => String(value || '').trim().replace(/\s+/g, '_'))
            .join(':');
    },
    _config(formType) {
        return this.FORM_CONFIG[formType] || null;
    },
    _recordKey(formType, role, period, recordId = '') {
        return [
            String(formType || '').trim(),
            String(role || 'shared').trim(),
            String(period || '').trim(),
            String(recordId || '').trim()
        ].join('::');
    },
    _getRouterMaintenanceRecords() {
        if(
            typeof router === 'undefined' ||
            !router._datasetLoaded?.maintenance
        ) {
            return null;
        }
        return Array.isArray(router._maintenanceDatabaseRecords)
            ? router._maintenanceDatabaseRecords
            : [];
    },
    _adoptRouterMaintenanceRecords(role = 'shared') {
        const records = this._getRouterMaintenanceRecords();
        if(!Array.isArray(records)) return null;
        return this._adoptDatabaseRecords(records, role);
    },
    /* Session memory only - no persistent browser storage */
    _applyRecordToLocalCache(record) {
        const normalized=this._normalizeRecord(record);
        if(!normalized)return false;
        this._syncRouterRecord(normalized);
        return true;
    },
    _adoptDatabaseRecords(records, role = 'shared') {
        const requestedRole=this._normalizeMaintenanceRole(role);
        const sorted=[...(Array.isArray(records)?records:[])].map(record=>this._normalizeRecord(record)).filter(Boolean).sort((a,b)=>this._recordTimestamp(b)-this._recordTimestamp(a));
        this._latestRecords=sorted;
        this._latestRecordsRole=requestedRole;
        const applied=new Set();
        sorted.forEach(record=>{
            const config=this._config(record.formType);
            if(!config)return;
            const semanticKey=[record.formType,this._normalizeMaintenanceRole(record.role),record.period].join('::');
            if(applied.has(semanticKey))return;
            if(this._applyRecordToLocalCache(record))applied.add(semanticKey);
        });
        this._preloadedAt=Date.now();
        return sorted;
    },
    _upsertLatestRecord(record,role='shared'){
        const normalized=this._normalizeRecord(record);
        if(!normalized)return;
        const next=Array.isArray(this._latestRecords)?[...this._latestRecords]:[];
        const recordIdIndex=next.findIndex(item=>String(item?.recordId||item?.record_id||'').trim()===normalized.recordId);
        const semanticKey=this._semanticRecordKey(normalized);
        const semanticIndex=next.findIndex(item=>this._semanticRecordKey(item)===semanticKey);
        if(recordIdIndex>=0)next[recordIdIndex]={...next[recordIdIndex],...normalized};
        else if(semanticIndex>=0){
            const current=this._normalizeRecord(next[semanticIndex]);
            if(!current||this._recordTimestamp(normalized)>=this._recordTimestamp(current))next[semanticIndex]=normalized;
        }else next.push(normalized);
        this._adoptDatabaseRecords(next,this._normalizeMaintenanceRole(role));
        this._syncRouterRecord(normalized);
    },
    _latestRecordFor(formType,role,period,recordId=''){
        const normalizedRole=this._normalizeMaintenanceRole(role||'shared');
        const candidates=[];
        if(Array.isArray(this._latestRecords))candidates.push(...this._latestRecords);
        const routerRecords=this._getRouterMaintenanceRecords?.();
        if(Array.isArray(routerRecords))candidates.push(...routerRecords);
        const matches=candidates
            .map(record=>this._normalizeRecord(record))
            .filter(Boolean)
            .filter(record=>{
                if(recordId&&String(record.recordId||'')===String(recordId))return true;
                return record.formType===formType&&
                    this._normalizeMaintenanceRole(record.role||'shared')===normalizedRole&&
                    String(record.period||'')===String(period||'');
            })
            .sort((a,b)=>this._recordTimestamp(b)-this._recordTimestamp(a));
        return matches[0]||null;
    },
    _maintenancePatchValueEqual(left,right){
        if(left===right)return true;
        if((left===undefined||left===null||left==='')&&(right===undefined||right===null||right===''))return true;
        try{return JSON.stringify(left)===JSON.stringify(right);}catch(error){return false;}
    },
    _isVolatileMaintenanceKey(key){
        return ['savedAt','lastUpdated','updatedAt','last_updated'].includes(String(key||''));
    },
    _buildMaintenancePatches(before,after,path=[],patches=[]){
        if(this._maintenancePatchValueEqual(before,after))return patches;
        const beforeArray=Array.isArray(before);
        const afterArray=Array.isArray(after);
        if(beforeArray||afterArray){
            if(beforeArray&&afterArray&&before.length===after.length){
                for(let index=0;index<after.length;index+=1){
                    this._buildMaintenancePatches(before[index],after[index],[...path,index],patches);
                }
            }else{
                patches.push({op:'set',path:[...path],value:this._cloneState(after)});
            }
            return patches;
        }
        const beforeObject=before&&typeof before==='object';
        const afterObject=after&&typeof after==='object';
        if(beforeObject&&afterObject){
            const keys=new Set([...Object.keys(before),...Object.keys(after)]);
            keys.forEach(key=>{
                if(this._isVolatileMaintenanceKey(key))return;
                const nextPath=[...path,key];
                if(!Object.prototype.hasOwnProperty.call(after,key)){
                    patches.push({op:'delete',path:nextPath});
                    return;
                }
                if(!Object.prototype.hasOwnProperty.call(before,key)){
                    patches.push({op:'set',path:nextPath,value:this._cloneState(after[key])});
                    return;
                }
                this._buildMaintenancePatches(before[key],after[key],nextPath,patches);
            });
            return patches;
        }
        patches.push({op:'set',path:[...path],value:this._cloneState(after)});
        return patches;
    },
    _adoptRemoteAutosaveBaseline(record){
        const normalized=this._normalizeRecord(record);
        if(!normalized)return false;
        let adopted=false;
        this._autoSaveEntries.forEach(entry=>{
            if(entry.formType!==normalized.formType)return;
            if(this._normalizeMaintenanceRole(entry.role)!==this._normalizeMaintenanceRole(normalized.role))return;
            if(String(entry.period||'')!==String(normalized.period||''))return;
            if(entry.recordId&&normalized.recordId&&String(entry.recordId)!==String(normalized.recordId))return;
            if(entry.saving||entry.pending)return;
            entry.baselineState=this._cloneState(normalized.data);
            entry.baselineReady=true;
            entry.lastSavedSignature=this._autoSaveSignature(normalized.data);
            adopted=true;
        });
        return adopted;
    },
    _isRetryableAutoSaveFailure(result) {
        if (!result || result.success === true) return false;
        if (result.retryable === true) return true;
        if (result.retryable === false) return false;
        const message=String(result.error||result.message||'').toLowerCase();
        if (!message) return true;
        const permanentPatterns=[
            'unsupported maintenance form',
            'invalid',
            'required',
            'not found',
            'rejected',
            'malformed',
            'permission',
            'unauthorized',
            'forbidden',
            'schema',
            'record id',
            'form type',
            'period is required'
        ];
        if(permanentPatterns.some(pattern=>message.includes(pattern)))return false;
        const transientPatterns=[
            'network',
            'timeout',
            'timed out',
            'temporar',
            'unavailable',
            'failed to fetch',
            'connection',
            'service unavailable',
            'gateway'
        ];
        return transientPatterns.some(pattern=>message.includes(pattern));
    },
    /* Autosave */
    _autoSaveSignature(state){
        try{
            const normalize=value=>{
                if(Array.isArray(value))return value.map(normalize);
                if(value&&typeof value==='object'){
                    const next={};
                    Object.keys(value).sort().forEach(key=>{
                        if(key==='savedAt'||key==='lastUpdated'||key==='updatedAt'||key==='last_updated')return;
                        if(key==='__record_meta'){
                            const meta=value[key]&&typeof value[key]==='object'?value[key]:{};
                            const clean={};
                            Object.keys(meta).sort().forEach(metaKey=>{
                                if(['savedAt','lastUpdated','updatedAt','last_updated'].includes(metaKey))return;
                                clean[metaKey]=normalize(meta[metaKey]);
                            });
                            if(Object.keys(clean).length)next[key]=clean;
                            return;
                        }
                        next[key]=normalize(value[key]);
                    });
                    return next;
                }
                return value;
            };
            return JSON.stringify(normalize(state??{}));
        }catch(error){
            console.warn('Maintenance autosave could not serialize state:',error);
            return'';
        }
    },
    _autoSaveStateFrom(source) {
        try {
            const state = typeof source === 'function' ? source() : source;
            return state && typeof state === 'object' && !Array.isArray(state) ? state : null;
        } catch(error) {
            console.error('Maintenance autosave state collection failed:', error);
            return null;
        }
    },
    _emitAutoSaveStatus(formType, status, detail = {}, entry = null) {
        const payload = {
            formType,
            status,
            recordId: detail.recordId || entry?.recordId || '',
            period: detail.period || entry?.period || '',
            message: detail.message || '',
            error: detail.error || '',
            at: new Date().toISOString()
        };
        try {
            if(typeof entry?.onStatus === 'function') entry.onStatus(payload);
        } catch(error) {
            console.warn('Maintenance autosave status callback failed:', error);
        }
        if(typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            try {
                window.dispatchEvent(new CustomEvent('maintenancecloud:autosave', {detail: payload }));
            } catch(error) {
                console.warn('Maintenance autosave event dispatch failed:', error);
            }
        }
        if(typeof document !== 'undefined') {
            document.querySelectorAll('[data-maintenance-autosave-status]').forEach((node) => {
                const targetForm = String(node.dataset.maintenanceAutosaveForm || '').trim();
                if(targetForm && targetForm !== formType) return;
                const labels = {pending: 'Unsaved changes',
                    saving: 'Saving…',
                    saved: 'Saved',
                    error: 'Save failed'
                };
                node.textContent = payload.message || labels[status] || status;
                node.dataset.autosaveStatus = status;
            });
        }
        return payload;
    },
    scheduleAutoSave(formType, stateSource, options = {}) {
        const config = this._config(formType);
        if(!config) {
            return {success: false, scheduled: false, error: `Unsupported maintenance form: ${formType}` };
        }
        const rawState=this._autoSaveStateFrom(stateSource);
        const initialPeriod=String(options.period||this.getPeriod(formType,rawState||{}));
        const state=rawState?this._stateWithEditor(formType,rawState,initialPeriod):null;
        if(!state) {
            return {success: false, scheduled: false, error: 'Maintenance autosave state is unavailable.' };
        }
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const period=initialPeriod;
        const recordId = this.getRecordId(formType, role, period, options);
        const key = this._recordKey(formType, role, period, recordId);
        const signature = this._autoSaveSignature(state);
        const delay = Number.isFinite(Number(options.delayMs))
            ? Math.max(150, Number(options.delayMs))
            : this._autoSaveDefaultDelayMs;
        let entry = this._autoSaveEntries.get(key);
        if(!entry) {
            entry = {
                key,
                formType,
                role,
                period,
                recordId,
                stateSource,
                options: {},
                timer: null,
                saving: false,
                pending: false,
                baselineState:null,
                baselineReady:false,
                lastSavedSignature:'',
                retryCount:0,
                maxRetries:this._autoSaveMaxRetries,
                onStatus:null
            };
            const latest=this._latestRecordFor(formType,role,period,recordId);
            if(latest?.data&&typeof latest.data==='object'){
                entry.baselineState=this._cloneState(latest.data);
                entry.baselineReady=true;
                entry.lastSavedSignature=this._autoSaveSignature(latest.data);
            }
            this._autoSaveEntries.set(key, entry);
        }
        entry.stateSource = stateSource;
        entry.options = {
            ...entry.options,
            ...options,
            role,
            period,
            recordId,
            formName: options.formName || config.name
        };
        entry.role = role;
        entry.period = period;
        entry.recordId = recordId;
        entry.onStatus = typeof options.onStatus === 'function' ? options.onStatus : entry.onStatus;
        entry.maxRetries=Number.isFinite(Number(options.maxRetries))?Math.max(0,Number(options.maxRetries)):this._autoSaveMaxRetries;
        if(signature&&signature!==entry.lastAttemptSignature)entry.retryCount=0;
        entry.lastAttemptSignature=signature;
        if(signature && signature === entry.lastSavedSignature && !entry.saving) {
            this._emitAutoSaveStatus(formType, 'saved', { recordId, period, message: 'Saved' }, entry);
            return {success: true, scheduled: false, skipped: true, recordId, period };
        }
        entry.pending = true;
        if(entry.timer) {
            window.clearTimeout(entry.timer);
            entry.timer = null;
        }
        this._emitAutoSaveStatus(formType, 'pending', {
            recordId,
            period,
            message: options.pendingMessage || 'Unsaved changes'
        }, entry);
        entry.timer = window.setTimeout(() => {
            entry.timer = null;
            this._runAutoSave(key);
        }, delay);
        return {success: true, scheduled: true, recordId, period, delayMs: delay };
    },
    async _runAutoSave(key) {
        const entry=this._autoSaveEntries.get(key);
        if(!entry)return{success:false,synced:false,error:'Autosave entry not found.'};
        if(entry.saving){
            entry.pending=true;
            return{success:true,queued:true,synced:false};
        }
        const rawState=this._autoSaveStateFrom(entry.stateSource);
        const state=rawState?this._stateWithEditor(entry.formType,rawState,entry.period):null;
        if(!state){
            const result={success:false,synced:false,error:'Maintenance autosave state is unavailable.'};
            this._emitAutoSaveStatus(entry.formType,'error',result,entry);
            return result;
        }
        // Establish the last authoritative state once. Existing loaded records
        // normally come from _latestRecords/router cache. If unavailable, force
        // one database read before the first patch so autosave never blindly
        // replaces a complete record.
        if(!entry.baselineReady){
            let baselineRecord=this._latestRecordFor(entry.formType,entry.role,entry.period,entry.recordId);
            if(!baselineRecord){
                try{
                    const loaded=await this.load(entry.formType,{
                        role:entry.role,
                        period:entry.period,
                        recordId:entry.recordId,
                        force:true,
                        silent:true
                    });
                    if(loaded?.found&&loaded.data)baselineRecord=loaded;
                }catch(error){}
            }
            entry.baselineState=this._cloneState(baselineRecord?.data||{});
            entry.baselineReady=true;
            if(baselineRecord?.data)entry.lastSavedSignature=this._autoSaveSignature(baselineRecord.data);
        }
        const signature=this._autoSaveSignature(state);
        const patches=this._buildMaintenancePatches(entry.baselineState||{},state,[],[]);
        if(!patches.length){
            entry.pending=false;
            entry.lastSavedSignature=signature;
            this._emitAutoSaveStatus(entry.formType,'saved',{
                recordId:entry.recordId,
                period:entry.period,
                message:'Saved'
            },entry);
            return{success:true,synced:true,skipped:true,recordId:entry.recordId,period:entry.period};
        }
        entry.saving=true;
        entry.pending=false;
        this._emitAutoSaveStatus(entry.formType,'saving',{
            recordId:entry.recordId,
            period:entry.period,
            message:entry.options.savingMessage||'Saving…'
        },entry);
        let result;
        try{
            result=await this.patch(entry.formType,patches,{
                ...entry.options,
                role:entry.role,
                period:entry.period,
                recordId:entry.recordId,
                autosave:true
            });
            if(result?.success&&result?.synced){
                // Dirty detection must advance to what THIS tab just saved,
                // not to the server's merged snapshot. This prevents unrelated
                // remote values that have not rendered locally yet from being
                // mistaken for new local edits on the next click.
                entry.baselineState=this._cloneState(state);
                entry.baselineReady=true;
                entry.lastSavedSignature=signature;
                entry.retryCount=0;
                this._emitAutoSaveStatus(entry.formType,'saved',{
                    recordId:result.recordId||entry.recordId,
                    period:result.period||entry.period,
                    message:entry.options.savedMessage||'Saved'
                },entry);
            }else{
                entry.retryCount+=1;
                entry.pending=true;
                this._emitAutoSaveStatus(entry.formType,'error',{
                    recordId:entry.recordId,
                    period:entry.period,
                    error:result?.error||result?.message||'Autosave failed.',
                    message:entry.options.errorMessage||'Save failed'
                },entry);
            }
        }catch(error){
            result={success:false,synced:false,error:error?.message||'Autosave failed.'};
            entry.retryCount+=1;
            entry.pending=true;
            this._emitAutoSaveStatus(entry.formType,'error',{
                recordId:entry.recordId,
                period:entry.period,
                error:result.error,
                message:entry.options.errorMessage||'Save failed'
            },entry);
        }finally{
            entry.saving=false;
        }
        const latestState=this._autoSaveStateFrom(entry.stateSource);
        const latestSignature=latestState?this._autoSaveSignature(latestState):'';
        const changedWhileSaving=!!(latestSignature&&latestSignature!==signature);
        const retryAllowed=!result?.success&&entry.retryCount<=entry.maxRetries&&this._isRetryableAutoSaveFailure(result);
        const shouldRunAgain=changedWhileSaving||(entry.pending&&(result?.success||retryAllowed));
        if(!retryAllowed&&!result?.success&&!changedWhileSaving)entry.pending=false;
        if(shouldRunAgain){
            if(entry.timer)window.clearTimeout(entry.timer);
            const nextDelay=result?.success?150:Math.max(this._autoSaveRetryDelayMs,Number(entry.options.retryDelayMs)||0);
            entry.timer=window.setTimeout(()=>{
                entry.timer=null;
                this._runAutoSave(key);
            },nextDelay);
        }
        return result;
    },
    async flushAutoSave(formType, stateSource = null, options = {}) {
        if(formType && stateSource) {
            const scheduled = this.scheduleAutoSave(formType, stateSource, {
                ...options,
                delayMs: 150
            });
            if(!scheduled?.success) return scheduled;
        }
        const entries = Array.from(this._autoSaveEntries.values())
            .filter((entry) => !formType || entry.formType === formType);
        if(!entries.length) return {success: true, flushed: 0 };
        for(const entry of entries) {
            if(entry.timer) {
                window.clearTimeout(entry.timer);
                entry.timer = null;
            }
        }
        const results = [];
        for(const entry of entries) {
            results.push(await this._runAutoSave(entry.key));
        }
        return {success: results.every((result) => result?.success),
            flushed: results.length,
            results
        };
    },
    cancelAutoSave(formType, options = {}) {
        let cancelled = 0;
        Array.from(this._autoSaveEntries.entries()).forEach(([key, entry]) => {
            if(formType && entry.formType !== formType) return;
            if(options.recordId && String(options.recordId) !== String(entry.recordId)) return;
            if(entry.timer) window.clearTimeout(entry.timer);
            this._autoSaveEntries.delete(key);
            cancelled += 1;
        });
        return {success: true, cancelled };
    },
    getAutoSaveStatus(formType, options = {}) {
        const matches = Array.from(this._autoSaveEntries.values())
            .filter((entry) => {
                if(formType && entry.formType !== formType) return false;
                if(options.recordId && String(options.recordId) !== String(entry.recordId)) return false;
                return true;
            })
            .map((entry) => ({formType: entry.formType,
                role: entry.role,
                period: entry.period,
                recordId: entry.recordId,
                saving: entry.saving,
                pending:entry.pending,
                retryCount:entry.retryCount,
                maxRetries:entry.maxRetries,
                lastSavedSignature:entry.lastSavedSignature
            }));
        return matches.length === 1 ? matches[0] : matches;
    },
    /* GPMP field-level patch autosave */
    _patchListFrom(source){
        try{
            const patches=typeof source==='function'?source():source;
            return Array.isArray(patches)?patches.filter(item=>item&&typeof item==='object'&&String(item.field||'').trim()):[];
        }catch(error){
            console.error('Maintenance patch collection failed:',error);
            return[];
        }
    },
    _patchSaveSignature(patches){
        try{
            return JSON.stringify(Array.isArray(patches)?patches:[]);
        }catch(error){
            return '';
        }
    },
    schedulePatchAutoSave(formType,patchSource,options={}){
        const config=this._config(formType);
        if(!config)return{success:false,scheduled:false,error:`Unsupported maintenance form: ${formType}`};
        const patches=this._patchListFrom(patchSource);
        if(!patches.length)return{success:true,scheduled:false,skipped:true};
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const period=String(options.period||this.getPeriod(formType,{}));
        const recordId=this.getRecordId(formType,role,period,options);
        const key='patch::'+this._recordKey(formType,role,period,recordId);
        const delay=Number.isFinite(Number(options.delayMs))?Math.max(150,Number(options.delayMs)):this._autoSaveDefaultDelayMs;
        const patchSignature=this._patchSaveSignature(patches);
        let entry=this._patchSaveEntries.get(key);
        if(!entry){
            entry={key,formType,role,period,recordId,patchSource,options:{},timer:null,saving:false,pending:false,retryCount:0,maxRetries:this._autoSaveMaxRetries,pendingPatches:[],pendingPatchSignature:''};
            this._patchSaveEntries.set(key,entry);
        }
        entry.patchSource=patchSource;
        entry.options={...entry.options,...options,role,period,recordId,formName:options.formName||config.name};
        entry.onStatus=entry.options.onStatus;
        entry.maxRetries=Number.isFinite(Number(options.maxRetries))?Math.max(0,Number(options.maxRetries)):this._autoSaveMaxRetries;
        if(patchSignature&&patchSignature!==entry.pendingPatchSignature)entry.retryCount=0;
        entry.pendingPatches=this._cloneState(patches);
        entry.pendingPatchSignature=patchSignature;
        entry.pending=true;
        if(entry.timer)window.clearTimeout(entry.timer);
        this._emitAutoSaveStatus(formType,'pending',{recordId,period,message:options.pendingMessage||'Unsaved changes'},entry);
        entry.timer=window.setTimeout(()=>{entry.timer=null;this._runPatchAutoSave(key);},delay);
        return{success:true,scheduled:true,recordId,period,delayMs:delay};
    },
    async _runPatchAutoSave(key){
        const entry=this._patchSaveEntries.get(key);
        if(!entry)return{success:false,synced:false,error:'Patch autosave entry not found.'};
        if(entry.saving){entry.pending=true;return{success:true,queued:true,synced:false};}
        const sourcePatches=this._patchListFrom(entry.patchSource);
        const patches=Array.isArray(entry.pendingPatches)&&entry.pendingPatches.length
            ? this._cloneState(entry.pendingPatches)
            : sourcePatches;
        if(!patches.length){
            entry.pending=false;
            entry.pendingPatches=[];
            entry.pendingPatchSignature='';
            this._emitAutoSaveStatus(entry.formType,'saved',{recordId:entry.recordId,period:entry.period,message:'Saved'},entry);
            return{success:true,synced:true,skipped:true};
        }
        const attemptedSignature=this._patchSaveSignature(patches);
        entry.saving=true;
        entry.pending=false;
        this._emitAutoSaveStatus(entry.formType,'saving',{recordId:entry.recordId,period:entry.period,message:entry.options.savingMessage||'Saving…'},entry);
        let result;
        try{
            result=await this.patch(entry.formType,patches,{...entry.options,role:entry.role,period:entry.period,recordId:entry.recordId,autosave:true});
            if(result?.success&&result?.synced!==false){
                entry.retryCount=0;
                try{if(typeof entry.options.onSaved==='function')entry.options.onSaved(result,patches);}catch(error){console.warn('Maintenance patch onSaved callback failed:',error);}
                /*
                 * onSaved may advance the GPMP baseline. Re-read the patch source
                 * only after authoritative backend success so any newer local edit
                 * is queued without losing the patch that just succeeded.
                 */
                const remaining=this._patchListFrom(entry.patchSource);
                entry.pendingPatches=this._cloneState(remaining);
                entry.pendingPatchSignature=this._patchSaveSignature(remaining);
                entry.pending=remaining.length>0;
                this._emitAutoSaveStatus(entry.formType,'saved',{recordId:result.recordId||entry.recordId,period:result.period||entry.period,message:entry.options.savedMessage||'Saved'},entry);
            }else{
                entry.retryCount+=1;
                if(!entry.pending){
                    entry.pendingPatches=this._cloneState(patches);
                    entry.pendingPatchSignature=attemptedSignature;
                }
                entry.pending=true;
                this._emitAutoSaveStatus(entry.formType,'error',{recordId:entry.recordId,period:entry.period,error:result?.error||result?.message||'Patch autosave failed.',message:entry.options.errorMessage||'Save failed'},entry);
            }
        }catch(error){
            result={success:false,synced:false,retryable:true,error:error?.message||'Patch autosave failed.'};
            entry.retryCount+=1;
            if(!entry.pending){
                entry.pendingPatches=this._cloneState(patches);
                entry.pendingPatchSignature=attemptedSignature;
            }
            entry.pending=true;
            this._emitAutoSaveStatus(entry.formType,'error',{recordId:entry.recordId,period:entry.period,error:result.error,message:entry.options.errorMessage||'Save failed'},entry);
        }finally{
            entry.saving=false;
        }
        const retryAllowed=!result?.success&&entry.retryCount<=entry.maxRetries&&this._isRetryableAutoSaveFailure(result);
        const hasRemaining=Array.isArray(entry.pendingPatches)&&entry.pendingPatches.length>0;
        const shouldRunAgain=hasRemaining&&((result?.success&&entry.pending)||(!result?.success&&retryAllowed));
        if(!result?.success&&!retryAllowed)entry.pending=false;
        if(shouldRunAgain){
            if(entry.timer)window.clearTimeout(entry.timer);
            const nextDelay=result?.success?150:Math.max(this._autoSaveRetryDelayMs,Number(entry.options.retryDelayMs)||0);
            entry.timer=window.setTimeout(()=>{entry.timer=null;this._runPatchAutoSave(key);},nextDelay);
        }
        return result;
    },
    cancelPatchAutoSave(formType,options={}){
        let cancelled=0;
        Array.from(this._patchSaveEntries.entries()).forEach(([key,entry])=>{
            if(formType&&entry.formType!==formType)return;
            if(options.recordId&&String(options.recordId)!==String(entry.recordId))return;
            if(entry.timer)window.clearTimeout(entry.timer);
            this._patchSaveEntries.delete(key);
            cancelled+=1;
        });
        return{success:true,cancelled};
    },
    async patch(formType,patches,options={}){
        const config=this._config(formType);
        if(!config)return{success:false,synced:false,error:`Unsupported maintenance form: ${formType}`};
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const period=String(options.period||this.getPeriod(formType,{}));
        const payload={recordId:this.getRecordId(formType,role,period,options),
            form_type:formType,
            form_name:options.formName||config.name,
            role,
            saved_by:window.currentUser?.name||'',
            saved_by_role:window.currentUser?.role||'',
            period,
            patches:Array.isArray(patches)?this._cloneState(patches):[]
        };
        if(!payload.patches.length)return{success:true,synced:true,unchanged:true,recordId:payload.recordId,period};
        try{
            const result=await api.post('patchMaintenanceForm',payload);
            if(!result?.success)return{success:false,synced:false,error:result?.message||result?.error||'The backend rejected the maintenance patch.'};
            const savedRecord={recordId:result.recordId||payload.recordId,
                formType,
                formName:payload.form_name,
                role,
                savedBy:payload.saved_by,
                savedByRole:payload.saved_by_role,
                period,
                lastUpdated:result.lastUpdated||new Date().toISOString(),
                data:this._cloneState(result.data||{})
            };
            this._upsertLatestRecord(savedRecord,role);
            this._acknowledgeRealtimeSave(
                result,
                ['maintenance','dashboard'],
                {action:'maintenance.form.patched',reason:'maintenance-form-patched'}
            );
            this._broadcastSavedRecord(savedRecord,result);
            this._publishRealtimeFallback(result,['maintenance','dashboard'],{action:'maintenance.form.patched',reason:'maintenance-form-patched'});
            return{...result,success:true,synced:true,recordId:savedRecord.recordId,period,data:this._cloneState(result.data||{})};
        }catch(error){
            const message=error?.message||'Maintenance patch failed.';
            console.error(`Maintenance patch failed [${formType}]:`,error);
            return{
                success:false,
                synced:false,
                retryable:/failed to fetch|network|timeout|timed out|temporar|unavailable|connection|gateway/i.test(message),
                error:message
            };
        }
    },
    /* Persistence */
    async save(formType, state, options = {}) {
        const config = this._config(formType);
        if(!config) {
            return {success: false, synced: false, error: `Unsupported maintenance form: ${formType}` };
        }
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const period=String(options.period||this.getPeriod(formType,state||{}));
        const stateSnapshot=this._stateWithEditor(formType,state,period);
        const editorName=this._editorExcluded(formType)?'':this._editorValue(formType,stateSnapshot,period);
        const payload={recordId: this.getRecordId(formType, role, period, options),
            form_type: formType,
            form_name: options.formName || config.name,
            role,
            saved_by: window.currentUser?.name||'',
            saved_by_role: window.currentUser?.role || '',
            period,
            maintenanceEditSource: options.maintenanceEditSource,
            data:stateSnapshot
        };
        try {
            const result = await api.post('saveMaintenanceForm', payload);
            if(result?.success) {
                const savedRecord = {recordId: result.recordId || payload.recordId,
                    formType,
                    formName: payload.form_name,
                    role,
                    savedBy: payload.saved_by,
                    savedByRole: payload.saved_by_role,
                    period,
                    lastUpdated: result.lastUpdated || new Date().toISOString(),
                    data:this._cloneState(stateSnapshot)
                };
                this._upsertLatestRecord(savedRecord,role);
                this._rememberEditor(formType,stateSnapshot,period);
                this._acknowledgeRealtimeSave(
                    result,
                    ['maintenance','dashboard'],
                    {action:result.saveAction==='Updated'?'maintenance.form.updated':'maintenance.form.created',
                        reason:'maintenance-form-saved'}
                );
                this._broadcastSavedRecord(savedRecord,result);
                this._publishRealtimeFallback(
                    result,
                    ['maintenance', 'dashboard'],
                    {action: result.saveAction === 'Updated'
                            ? 'maintenance.form.updated'
                            : 'maintenance.form.created',
                        reason: 'maintenance-form-saved'
                    }
                );
                return {success: true,
                    synced: true,
                    recordId: result.recordId || payload.recordId,
                    period,
                    lastUpdated: result.lastUpdated || '',
                    saveAction: result.saveAction || '',
                    realtime: result.realtime || null,
                                        autosave: options.autosave === true,
                    message: result.message || `${config.name} saved.`
                };
            }
            /*
             * Legacy Weekly Monitoring fallback is valid only for the Weekly IT
             * form. Sending every other maintenance form to saveWeeklyMonitoring
             * corrupts the save path and causes checkbox autosave failures.
             */
            if(formType==='weekly_monitoring'){
                const legacy = await api.post('saveWeeklyMonitoring', {
                    recordId: payload.recordId,
                    formData: payload
                });
                if(legacy?.success) {
                    const savedRecord = {
                        recordId: payload.recordId,
                        formType,
                        formName: payload.form_name,
                        role,
                        savedBy: payload.saved_by,
                        savedByRole: payload.saved_by_role,
                        period,
                        lastUpdated: legacy.lastUpdated || new Date().toISOString(),
                        data:this._cloneState(stateSnapshot)
                    };
                    this._upsertLatestRecord(savedRecord,role);
                    this._broadcastSavedRecord(savedRecord,legacy);
                    this._publishRealtimeFallback(
                        legacy,
                        ['maintenance','dashboard'],
                        {
                            action:'maintenance.form.updated',
                            reason:'legacy-weekly-maintenance-save'
                        }
                    );
                    return {
                        success:true,
                        synced:true,
                        legacy:true,
                        recordId:payload.recordId,
                        period,
                        realtime:legacy.realtime||null,
                        autosave:options.autosave===true,
                        message:legacy.message||`${config.name} saved.`
                    };
                }
                return {
                    success:false,
                    synced:false,
                    retryable:false,
                    error:result?.message||result?.error||legacy?.message||legacy?.error||'The Weekly Monitoring backend rejected the maintenance record.'
                };
            }
            return {
                success:false,
                synced:false,
                retryable:false,
                error:result?.message||result?.error||'The backend rejected the maintenance record.'
            };
        } catch(error) {
            console.error(`Maintenance save failed [${formType}]:`, error);
            return {
                success:false,
                synced:false,
                retryable:true,
                error:error?.message||'Maintenance save failed.'
            };
        }
    },
    /* Loading */
    async load(formType, options = {}) {
        const config = this._config(formType);
        if(!config) {
            return {success: false,
                found: false,
                error: `Unsupported maintenance form: ${formType}`
            };
        }
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const period = options.period ? String(options.period) : '';
        const recordId =
            options.recordId ||
            (
                period
                    ? this.getRecordId(
                        formType,
                        role,
                        period,
                        options
                    )
                    : ''
            );
        if(!options?.force&&Array.isArray(this._latestRecords)&&this._latestRecords.length){
            const latestMatch=this._latestRecords.find(record=>{
                const id=String(record?.recordId||record?.record_id||'').trim();
                const type=String(record?.formType||record?.form_type||'').trim();
                const itemPeriod=String(record?.period||'').trim();
                const itemRole=this._normalizeMaintenanceRole(record?.role||'shared');
                const requestedRole=this._normalizeMaintenanceRole(role);
                if(recordId&&id===recordId)return true;
                return type===formType&&itemRole===requestedRole&&(!period||itemPeriod===period);
            });
            if(latestMatch?.data&&typeof latestMatch.data==='object'){
                this._applyRecordToLocalCache(latestMatch);
                this._rememberEditor(formType,latestMatch.data,latestMatch.period||period);
                return{success:true,found:true,cached:true,source:'maintenance-memory',...latestMatch};
            }
        }
        if(!options?.force) {
            const routerRecords = this._getRouterMaintenanceRecords();
            if(Array.isArray(routerRecords) && routerRecords.length) {
                const match = routerRecords.find((record) => {
                    const itemRecordId = String(
                        record?.recordId ||
                        record?.record_id ||
                        ''
                    ).trim();
                    const itemFormType = String(
                        record?.formType ||
                        record?.form_type ||
                        ''
                    ).trim();
                    const itemPeriod = String(
                        record?.period || ''
                    ).trim();
                    const itemRole=this._normalizeMaintenanceRole(record?.role||'shared');
                    const requestedRole=this._normalizeMaintenanceRole(role);
                    if(
                        recordId &&
                        itemRecordId === recordId
                    ) {
                        return true;
                    }
                    return (
                        itemFormType === formType &&
                        itemRole === requestedRole &&
                        (!period || itemPeriod === period)
                    );
                });
                if(
                    match?.data &&
                    typeof match.data === 'object'
                ) {
                    this._applyRecordToLocalCache(match);
                    this._rememberEditor(formType,match.data,match.period||period);
                    return {success: true,
                        found: true,
                        cached: true,
                        source: 'router-memory',
                        ...match
                    };
                }
            }
        }
        const key = this._recordKey(
            formType,
            role,
            period,
            recordId
        );
        if(
            !options?.force &&
            this._loadPromises.has(key)
        ) {
            return this._loadPromises.get(key);
        }
        const request = (async () => {
            const params = [
                `&formType=${encodeURIComponent(formType)}`,
                `&role=${encodeURIComponent(role)}`,
                period
                    ? `&period=${encodeURIComponent(period)}`
                    : '',
                recordId
                    ? `&recordId=${encodeURIComponent(recordId)}`
                    : '',
                options?.force === true
                    ? `&_=${Date.now()}`
                    : ''
            ].join('');
            try {
                const getter =
                    options?.silent &&
                    typeof api.getSilent === 'function'
                        ? api.getSilent.bind(api)
                        : api.get.bind(api);
                const result = await getter(
                    'getMaintenanceForm',
                    params
                );
                if(
                    result?.success &&
                    result?.found &&
                    result.data
                ) {
                    this._applyRecordToLocalCache(result);
                    this._upsertLatestRecord(result, role);
                    return result;
                }
                if(recordId) {
                    const legacy = await getter(
                        'getWeeklyMonitoring',
                        `&recordId=${encodeURIComponent(recordId)}${
                            options?.force === true
                                ? `&_=${Date.now()}`
                                : ''
                        }`
                    );
                    const nested =
                        legacy?.formData?.formData ||
                        legacy?.formData;
                    const data =
                        nested?.data ||
                        (
                            formType === 'weekly_monitoring'
                                ? nested
                                : null
                        );
                    if(
                        legacy?.success &&
                        data &&
                        typeof data === 'object'
                    ) {
                        const normalized = {success: true,
                            found: true,
                            legacy: true,
                            recordId,
                            formType,
                            role,
                            period,
                            lastUpdated:
                                legacy.lastUpdated || '',
                            data
                        };
                        this._applyRecordToLocalCache(normalized);
                        this._upsertLatestRecord(normalized, role);
                        return normalized;
                    }
                }
                return result?.success
                    ? {success: true,
                        found: false,
                        data: null
                    }
                    : {success: false,
                        found: false,
                        error:
                            result?.message ||
                            result?.error ||
                            'Maintenance form could not be loaded.'
                    };
            } catch(error) {
                console.error(
                    `Maintenance load failed [${formType}]:`,
                    error
                );
                return {success: false,
                    found: false,
                    error: error.message
                };
            }
        })();
        this._loadPromises.set(key, request);
        try {
            const loaded=await request;
            if(loaded?.found&&loaded?.data&&typeof loaded.data==='object')this._rememberEditor(formType,loaded.data,loaded.period||period);
            return loaded;
        } finally {
            if(this._loadPromises.get(key) === request) {
                this._loadPromises.delete(key);
            }
        }
    },
    _replaceMonthRecordSlice(formType, role, monthKey, records = []) {
        const normalizedRole = this._normalizeMaintenanceRole(role || 'shared');
        const prefix = `${String(monthKey || '').trim()}-`;

        const incoming = (Array.isArray(records) ? records : [])
            .map(record => this._normalizeRecord(record))
            .filter(Boolean)
            .filter(record =>
                record.formType === formType &&
                this._normalizeMaintenanceRole(record.role || 'shared') === normalizedRole &&
                String(record.period || '').startsWith(prefix)
            );

        const keepLatest = (Array.isArray(this._latestRecords) ? this._latestRecords : [])
            .map(record => this._normalizeRecord(record))
            .filter(Boolean)
            .filter(record => !(
                record.formType === formType &&
                this._normalizeMaintenanceRole(record.role || 'shared') === normalizedRole &&
                String(record.period || '').startsWith(prefix)
            ));

        this._latestRecords = [...keepLatest, ...incoming]
            .sort((a, b) => this._recordTimestamp(b) - this._recordTimestamp(a));
        this._latestRecordsRole = normalizedRole;
        this._preloadedAt = Date.now();

        if (typeof router !== 'undefined') {
            const routerRecords = Array.isArray(router._maintenanceDatabaseRecords)
                ? router._maintenanceDatabaseRecords
                    .map(record => this._normalizeRecord(record))
                    .filter(Boolean)
                : [];

            const keepRouter = routerRecords.filter(record => !(
                record.formType === formType &&
                this._normalizeMaintenanceRole(record.role || 'shared') === normalizedRole &&
                String(record.period || '').startsWith(prefix)
            ));

            router._maintenanceDatabaseRecords = [...keepRouter, ...incoming];

            if (typeof router._extractMaintenanceDashboardRecords === 'function') {
                router.currentMaintenancePlan =
                    router._extractMaintenanceDashboardRecords(router._maintenanceDatabaseRecords);
            }

            if (router._datasetLoaded) {
                router._datasetLoaded.maintenance = true;
            }
        }

        return incoming;
    },

    async getMonthRecords(formType, monthKey, options = {}) {
        const config=this._config(formType);
        if(!config)return{success:false,records:[],total:0,error:`Unsupported maintenance form: ${formType}`};
        const month=String(monthKey||'').trim();
        if(!/^\d{4}-\d{2}$/.test(month))return{success:false,records:[],total:0,error:'A valid YYYY-MM month is required.'};
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const params=[
            `&formType=${encodeURIComponent(formType)}`,
            `&role=${encodeURIComponent(role)}`,
            `&periodPrefix=${encodeURIComponent(month+'-')}`,
            options?.force===false?'':'&fresh=true',
            `&_=${Date.now()}`
        ].join('');
        try{
            const getter=options?.silent&&typeof api.getSilent==='function'
                ?api.getSilent.bind(api)
                :api.get.bind(api);
            const result=await getter('getMaintenanceForms',params);
            if(!result?.success)return{success:false,records:[],total:0,error:result?.error||result?.message||'Maintenance month records could not be loaded.'};
            const records=(Array.isArray(result.records)?result.records:[]).filter(record=>
                String(record?.formType||record?.form_type||'').trim()===formType &&
                this._normalizeMaintenanceRole(record?.role||'shared')===role &&
                String(record?.period||'').trim().startsWith(month+'-')
            );
            const authoritativeRecords = this._replaceMonthRecordSlice(
                formType,
                role,
                month,
                records
            );
            return{
                ...result,
                records: authoritativeRecords,
                total: authoritativeRecords.length,
                month,
                source:'Maintenance_Forms',
                authoritative:true
            };
        }catch(error){
            console.error('Maintenance month database load failed:',error);
            return{success:false,records:[],total:0,month,error:error?.message||'Maintenance month database load failed.'};
        }
    },
    async getITPlanFrequencyRecords(formType, period) {
        const year = String(period || '').slice(0, 4);
        if (!/^\d{4}$/.test(year)) return { success: false, records: [], error: 'Invalid maintenance year.' };
        const params = new URLSearchParams({ formType, role: 'shared', periodPrefix: year + '-', fresh: '1' });
        return api.getSilent('getMaintenanceForms', params.toString());
    },
    async getWeeklyITCalendarRecords(selectedDate) {
        const year = selectedDate.slice(0, 4);
        const firstDay = new Date(year + '-01-01T00:00:00Z');
        const daysSinceMonday = (firstDay.getUTCDay() + 6) % 7;
        const current = this.getITPlanFrequencyRecords('weekly_monitoring', year);
        if (selectedDate.slice(5, 7) !== '01' || !daysSinceMonday) return current;
        firstDay.setUTCDate(1 - daysSinceMonday);
        const period = firstDay.toISOString().slice(0, 10);
        const params = new URLSearchParams({ formType: 'weekly_monitoring', role: 'shared', period, fresh: 'true' });
        const [result, previous] = await Promise.all([current, api.getSilent('getMaintenanceForm', params.toString())]);
        if (!result?.success || !previous?.success) return !result?.success ? result : previous;
        return { ...result, records: [...(result.records || []), ...(previous.found ? [previous] : [])] };
    },
    getITPlanToday(date = new Date()) {
        this._itPlanDateFormatter ||= new Intl.DateTimeFormat('en-PH', {
            timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
        });
        const parts = this._itPlanDateFormatter.formatToParts(date);
        const part = type => parts.find(item => item.type === type).value;
        return [part('year'), part('month'), part('day')].join('-');
    },
    _itCheckPeriodLabel(periodKey) {
        const [year, part, day] = periodKey.split('-');
        if (day) {
            const date = new Date(Number(year), Number(part) - 1, day.startsWith('W') ? 1 : Number(day));
            const options = { month: 'long', year: 'numeric' };
            if (!day.startsWith('W')) options.day = 'numeric';
            const label = date.toLocaleDateString('en-PH', options);
            return day.startsWith('W') ? `Week ${day.slice(1)} of ${label}` : label;
        }
        if (part.startsWith('M')) {
            return new Date(Number(year), Number(part.slice(1)) - 1, 1)
                .toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
        }
        const label = { S1: 'January–June', S2: 'July–December', CY: '' }[part] ?? part;
        return `${label} ${year}`.trim();
    },
    // Keep single clicks synchronous so rapid clicks cycle the latest local mark.
    chooseITCheckTargets({ button, rowKey, editableRows, groupFor, statusFor, periodKey, ensureDialog, frequency, task, calendarItems }) {
        const rows = new Set(editableRows);
        if (!rows.has(rowKey) || button.disabled) return [];
        const selected = { rowKey, periodKey };
        const isBlank = target => statusFor(target.rowKey, target.periodKey) === '';
        if (!isBlank(selected)) return [selected];

        // Use the displayed calendar's due/locked rules, including the weekly
        // monitoring view's period-end cutoff for longer frequencies.
        const names = { d: 'days', w: 'weeks', m: 'months', q: 'quarters', s: 'half-years', a: 'annual periods' };
        if (!Object.hasOwn(names, frequency)) return [selected];
        const anchor = /^[0-9]{4}-[0-9]{2}-/.test(periodKey)
            ? periodKey : periodKey.slice(0, 4) + '-12';
        const items = calendarItems || this.getITPlanFrequencyItems(frequency, anchor, {
            today: this.getITPlanToday()
        });
        const clicked = items.find(item => item.key === periodKey);
        if (!clicked || clicked.locked) return [];
        if (!clicked.due) return [selected];
        const blanks = items.filter(item => item.due && !item.locked)
            .map(item => ({ rowKey, periodKey: item.key })).filter(isBlank);
        const label = task?.task || task?.specific || task?.component || 'this task';
        const title = `Check all ${blanks.length} active blank ${names[frequency]} for ${label}?`;
        const scope = `Only this task in the displayed calendar. Upcoming periods will remain unchanged.`;
        if (blanks.length < 2) return [selected];

        const source = button.closest('dialog');
        const dialog = ensureDialog();
        if (!source?.open || dialog.open) return [];
        const sourceFrequency = source.dataset.frequencyCode;
        const heading = dialog.querySelector('h3');
        heading.id = dialog.id + '-title';
        heading.textContent = title;
        const message = dialog.querySelector('p');
        message.textContent = `${scope} Existing ✓ and X marks will be kept.`;
        dialog.setAttribute('aria-labelledby', heading.id);
        dialog.setAttribute('aria-describedby', message.id);

        // Resolve on the choice itself, before the underlying calendar can be closed.
        const single = dialog.querySelector('button[class$="-check-all-no"]');
        const all = dialog.querySelector('button[class$="-check-all-yes"]');
        return new Promise(resolve => {
            const events = new AbortController();
            const options = { signal: events.signal };
            const finish = targets => {
                events.abort();
                dialog.close();
                // A realtime update may have filled some blanks while the prompt was open.
                const activeRow = source.dataset.dailyMonthRowKey || source.dataset.frequencyRow;
                const editable = source.dataset.dailyMonthEditable || source.dataset.frequencyEditable;
                const active = source.isConnected && source.open && activeRow === rowKey &&
                    source.dataset.frequencyCode === sourceFrequency && editable === '1';
                resolve(active ? targets.filter(isBlank) : []);
            };
            single.addEventListener('click', () => finish([selected]), options);
            all.addEventListener('click', () => finish(blanks), options);
            dialog.addEventListener('cancel', event => {
                event.preventDefault();
                finish([]);
            }, options);
            dialog.addEventListener('close', () => {
                if (!dialog.open) finish([]);
            }, options);
            dialog.showModal();
        });
    },
    _itPlanCalendars: new Map(),
    getITPlanFrequencyItems(frequency, selectedMonth, { periodEnd = false, today = this.getITPlanToday() } = {}) {
        const selected = String(selectedMonth || '').slice(0, 7);
        const month = /^\d{4}-(?:0[1-9]|1[0-2])$/.test(selected) ? selected : today.slice(0, 7);
        const key = [month, today, frequency, periodEnd].join(':');
        if (!this._itPlanCalendars.has(key)) {
            if (this._itPlanCalendars.size >= 90) this._itPlanCalendars.delete(this._itPlanCalendars.keys().next().value);
            this._itPlanCalendars.set(key, this._buildITPlanFrequencyItems(frequency, month, today, periodEnd));
        }
        return this._itPlanCalendars.get(key);
    },
    _buildITPlanFrequencyItems(frequency, month, today, periodEnd) {
        const year = Number(month.slice(0, 4));
        const monthIndex = Number(month.slice(5, 7)) - 1;
        const pad = value => String(value).padStart(2, '0');
        const dateKey = (index, day) => year + '-' + pad(index + 1) + '-' + pad(day);
        const daysIn = index => new Date(year, index + 1, 0).getDate();
        const monthLabel = index => new Date(year, index, 1).toLocaleDateString('en-PH', { month: 'short' });
        const monthEnd = dateKey(monthIndex, daysIn(monthIndex));
        const asOf = monthEnd < today ? monthEnd : today;
        const item = (key, label, subLabel, dueKey, locked = false) =>
            ({ key, label, subLabel, dueKey, due: dueKey <= asOf, locked });
        const cycle = (key, label, sub, start, end) =>
            item(year + '-' + key, label, sub, periodEnd ? dateKey(end, daysIn(end)) : dateKey(start, 1));
        if (frequency === 'd') {
            return Array.from({ length: daysIn(monthIndex) }, (_, i) => {
                const day = i + 1;
                const date = new Date(year, monthIndex, day);
                const key = dateKey(monthIndex, day);
                return item(key, String(day), date.toLocaleDateString('en-PH', { weekday: 'short' }),
                    key, ![1, 2, 3, 4].includes(date.getDay()));
            });
        }
        if (frequency === 'w') {
            return Array.from({ length: Math.ceil(daysIn(monthIndex) / 7) }, (_, i) => {
                const start = i * 7 + 1;
                const end = Math.min(start + 6, daysIn(monthIndex));
                return item(month + '-W' + (i + 1), 'W' + (i + 1), start + '-' + end,
                    dateKey(monthIndex, periodEnd ? end : start));
            });
        }
        if (frequency === 'm') return Array.from({ length: 12 }, (_, i) =>
            cycle('M' + pad(i + 1), monthLabel(i).toUpperCase(), String(year), i, i));
        if (frequency === 'q') return Array.from({ length: 4 }, (_, i) =>
            cycle('Q' + (i + 1), 'Q' + (i + 1), monthLabel(i * 3) + '-' + monthLabel(i * 3 + 2), i * 3, i * 3 + 2));
        if (frequency === 's') return [
            cycle('S1', 'H1', 'Jan-Jun', 0, 5), cycle('S2', 'H2', 'Jul-Dec', 6, 11)
        ];
        return frequency === 'a' ? [cycle('CY', 'CY ' + year, 'Annual', 0, 11)] : [];
    },
    _itOccurrenceStamps: new WeakMap(),
    _itOccurrenceIndexes: new WeakMap(),
    getITPlanOccurrences(records, month, result = Object.create(null), { allMonths = false } = {}) {
        const year = month.slice(0, 4);
        const stamps = this._itOccurrenceStamps.get(result) || new Map();
        this._itOccurrenceStamps.set(result, stamps);
        for (const record of records || []) {
            if (!record) continue;
            const data = record.data?.data || record.data || {};
            const periods = data.__frequencyPeriods || data.frequency_periods || {};
            const updatedAt = Date.parse(record.lastUpdated || record.last_updated || record.updatedAt ||
                data.__record_meta?.savedAt || record.period) || 0;
            const store = (row, frequency, key, status) => {
                if (['__proto__', 'constructor', 'prototype'].includes(row)) return;
                const scope = !allMonths && (frequency === 'd' || frequency === 'w') ? month : year;
                if (!key.startsWith(scope + '-')) return;
                const id = [row, frequency, key].join(':');
                const stamp = Number(data.__frequencyUpdatedAt?.[id] ?? updatedAt);
                const previous = stamps.get(id);
                if (previous && (stamp < previous.time ||
                    (stamp === previous.time && updatedAt < previous.updated))) return;
                stamps.set(id, { time: stamp, updated: updatedAt });
                const frequencies = result[row] ||= Object.create(null);
                const raw = String(status ?? '').trim().toLowerCase();
                (frequencies[frequency] ||= Object.create(null))[key] =
                    ['checked', 'check', 'yes', 'done', 'complete', 'completed', '1', 'true', '✓', '✔'].includes(raw) ? 'checked' :
                    ['x', 'no', 'failed', 'not accomplished', 'not completed', 'not complete', 'not inspected', 'not monitored', '✕', '✖'].includes(raw) ? 'x' : '';
            };
            for (const [row, frequencies] of Object.entries(periods)) {
                for (const frequency of ['d', 'w', 'm', 'q', 's', 'a']) {
                    const values = frequencies?.[frequency];
                    if (!values || typeof values !== 'object' || Array.isArray(values)) continue;
                    for (const [key, status] of Object.entries(values)) {
                        const canonical = frequency === 's' ? key.replace(/-H([12])$/, '-S$1') : key;
                        if (canonical !== key && Object.hasOwn(values, canonical)) continue;
                        store(row, frequency, canonical, status ?? '');
                    }
                }
            }
            // Legacy Daily records store an exact D mark on the dated row itself.
            if ((record.formType || record.form_type) === 'it_daily_monitoring' && /^\d{4}-\d{2}-\d{2}$/.test(record.period)) {
                for (const [key, status] of Object.entries(data)) {
                    if (!key.endsWith(':d')) continue;
                    const row = key.slice(0, -2);
                    if (!Object.hasOwn(periods[row]?.d || {}, record.period)) store(row, 'd', record.period, status ?? '');
                }
            }
        }
        return result;
    },
    getITPlanDisplayedFrequencies(history, current, formType, period, month) {
        const displayed = this.getITPlanOccurrences([{ period, data: { __frequencyPeriods: current } }], month);
        for (const [row, frequencies] of Object.entries(history)) {
            const rowPeriods = displayed[row] ||= Object.create(null);
            for (const [frequency, statuses] of Object.entries(frequencies)) {
                const bucket = rowPeriods[frequency] ||= Object.create(null);
                for (const [key, status] of Object.entries(statuses)) {
                    if (key.startsWith((frequency === 'd' || frequency === 'w' ? month : month.slice(0, 4)) + '-')) {
                        bucket[key] = status;
                    }
                }
            }
        }
        return api.applyPendingMaintenanceOccurrences(formType, period, displayed);
    },
    getITPlanOccurrence(records, month, row, frequency, key) {
        if (!Array.isArray(records)) return undefined;
        let byMonth = this._itOccurrenceIndexes.get(records);
        if (!byMonth) {
            byMonth = new Map();
            this._itOccurrenceIndexes.set(records, byMonth);
        }
        if (!byMonth.has(month)) byMonth.set(month, this.getITPlanOccurrences(records, month));
        return byMonth.get(month)?.[row]?.[frequency]?.[key];
    },
    async getITMaintenanceMonitoring(year, options = {}) {
        const selectedYear=String(year||'').trim();
        if(!/^\d{4}$/.test(selectedYear)){
            return {success:false,year:selectedYear,records:[],total:0,error:'A valid four-digit monitoring year is required.'};
        }
        const params=[
            `&year=${encodeURIComponent(selectedYear)}`,
            options?.force===false?'':'&fresh=1',
            `&_=${Date.now()}`
        ].join('');
        try{
            const getter=options?.silent&&typeof api.getSilent==='function'
                ?api.getSilent.bind(api)
                :api.get.bind(api);
            const result=await getter('getITMaintenanceMonitoring',params);
            if(!result?.success){
                return {success:false,year:selectedYear,records:[],total:0,error:result?.error||result?.message||'IT maintenance monitoring records could not be loaded.'};
            }
            const records=Array.isArray(result.records)?result.records:[];
            records.forEach(record=>this._upsertLatestRecord(record,'shared'));
            return {...result,year:selectedYear,records,total:records.length,source:'Maintenance_Forms'};
        }catch(error){
            console.error('IT maintenance monitoring database load failed:',error);
            return {success:false,year:selectedYear,records:[],total:0,error:error?.message||'IT maintenance monitoring database load failed.'};
        }
    },
    async getLatestDatabaseRecords(options = {}) {
        const role=this._normalizeMaintenanceRole(options.role||'shared');
        const force = options.force === true;
        const now = Date.now();
        if(!force) {
            const routerRecords =
                this._adoptRouterMaintenanceRecords(role);
            if(Array.isArray(routerRecords)) {
                return {success: true,
                    records: [...routerRecords],
                    total: routerRecords.length,
                    cached: true,
                    source: 'router-memory'
                };
            }
            if(
                Array.isArray(this._latestRecords) &&
                this._latestRecords.length &&
                this._latestRecordsRole === role &&
                this._preloadedAt &&
                now - this._preloadedAt < this._preloadTtlMs
            ) {
                return {success: true,
                    records: [...this._latestRecords],
                    total: this._latestRecords.length,
                    cached: true,
                    source: 'maintenance-memory'
                };
            }
            if(
                typeof router !== 'undefined' &&
                typeof router._ensureDataset === 'function'
            ) {
                const loaded = await router._ensureDataset(
                    'maintenance',
                    {silent:
                            options?.silent === true
                    }
                );
                if(loaded?.success) {
                    const records =
                        this._adoptRouterMaintenanceRecords(role);
                    if(Array.isArray(records)) {
                        return {success: true,
                            records: [...records],
                            total: records.length,
                            cached: true,
                            source: 'router-progressive'
                        };
                    }
                }
            }
        }
        const params = [
            `&role=${encodeURIComponent(role)}`,
            force ? '&fresh=1' : '',
            force ? `&_=${Date.now()}` : ''
        ].join('');
        try {
            const getter =
                options?.silent &&
                typeof api.getSilent === 'function'
                    ? api.getSilent.bind(api)
                    : api.get.bind(api);
            const result = await getter(
                'getMaintenanceForms',
                params
            );
            if(
                !result?.success ||
                !Array.isArray(result.records)
            ) {
                return {success: false,
                    records: [],
                    total: 0,
                    error:
                        result?.message ||
                        result?.error ||
                        'Maintenance records could not be loaded from the database.'
                };
            }
            const records = this._adoptDatabaseRecords(
                result.records,
                role
            );
            if(typeof router !== 'undefined') {
                router._maintenanceDatabaseRecords =
                    [...records];
                if(
                    typeof router._extractMaintenanceDashboardRecords ===
                    'function'
                ) {
                    router.currentMaintenancePlan =
                        router._extractMaintenanceDashboardRecords(records);
                }
                if(router._datasetLoaded) {
                    router._datasetLoaded.maintenance = true;
                }
            }
            return {success: true,
                records,
                total: result.total || records.length,
                migrated: result.migrated || 0,
                warnings: result.warnings || [],
                realtime: result.realtime || null,
                cached: false,
                source: 'database'
            };
        } catch(error) {
            console.error(
                'Latest maintenance database fetch failed:',
                error
            );
            return {success: false,
                records: [],
                total: 0,
                error: error.message
            };
        }
    },
    async preloadAll(options = {}) {
        const force = options.force === true;
        const now = Date.now();
        if(!force && this._preloadPromise) {
            return this._preloadPromise;
        }
        if(
            !force &&
            this._preloadedAt &&
            now - this._preloadedAt < this._preloadTtlMs &&
            Array.isArray(this._latestRecords) &&
            this._latestRecords.length
        ) {
            return {success: true,
                cached: true,
                loaded: this._latestRecords.length,
                total: this._latestRecords.length
            };
        }
        this._preloadPromise = (async () => {
            try {
                const result =
                    await this.getLatestDatabaseRecords({role:
                            options.role || 'shared',
                        force,
                        silent:
                            options?.silent === true
                    });
                if(!result?.success) {
                    return {success: false,
                        loaded: 0,
                        error:
                            result?.error ||
                            'Maintenance records could not be loaded.'
                    };
                }
                return {success: true,
                    cached: result.cached === true,
                    loaded: result.records.length,
                    total:
                        result.total ||
                        result.records.length,
                    migrated: result.migrated || 0,
                    warnings: result.warnings || [],
                    realtime: result.realtime || null,
                    source: result.source || ''
                };
            } catch(error) {
                console.error(
                    'Maintenance preload failed:',
                    error
                );
                return {success: false,
                    loaded: 0,
                    error: error.message
                };
            } finally {
                this._preloadPromise = null;
            }
        })();
        return this._preloadPromise;
    },
    notifySave(result, label) {
        if(result?.autosave === true) return;
        if(result?.success && result?.synced) {
            alert(`${label} saved to the ITSM database.`);
            return;
        }
        const detail = result?.error ? `\n${result.error}` : '';
        alert(`${label} was not saved to the ITSM database.${detail}`);
    }
};
/* Shared IT maintenance structure transport. Accomplishment records continue to
 * use the existing maintenanceCloud save/load methods without modification. */
maintenanceCloud.STRUCTURE_FORMS = Object.freeze({
    it_daily:'it_daily_monitoring',
    weekly_it:'weekly_monitoring',
    monthly_it:'it_monthly_checklist',
    annual_it:'it_annual_monitoring'
});
maintenanceCloud._structureEntries = new Map();
maintenanceCloud._structureRevisionSeen = null;
maintenanceCloud._structurePollTimer = null;
maintenanceCloud._structurePollPromise = null;
maintenanceCloud._structureReadTail = Promise.resolve();
maintenanceCloud._structureStartupScheduled = false;
maintenanceCloud._structureClone = function(value){
    return JSON.parse(JSON.stringify(value));
};
/* Weekly rows are stored as a flat list. Keep tasks under the first occurrence
 * of their General / Specific group so existing merged cells expand correctly,
 * including when a newly added task was previously appended at the bottom. */
maintenanceCloud._groupWeeklyStructureTasks = function(plan){
    if(!Array.isArray(plan))return plan;
    plan.forEach(article=>{
        if(!Array.isArray(article?.items)||article.items.length<2)return;
        const components=new Map();
        article.items.forEach(item=>{
            const component=String(item?.component??'');
            const specific=String(item?.specific??'');
            if(!components.has(component))components.set(component,new Map());
            const specifics=components.get(component);
            if(!specifics.has(specific))specifics.set(specific,[]);
            specifics.get(specific).push(item);
        });
        const ordered=[];
        components.forEach(specifics=>specifics.forEach(items=>ordered.push(...items)));
        article.items.splice(0,article.items.length,...ordered);
    });
    return plan;
};
maintenanceCloud.isStructureReady = function(planId){
    return this._structureEntries.get(planId)?.ready === true;
};
maintenanceCloud._applyStructureSnapshot = function(planId, snapshot, revision, reason){
    const entry=this._structureEntries.get(planId);
    if(!entry||!Array.isArray(snapshot))return false;
    entry.snapshot=this._structureClone(snapshot);
    if(planId==='weekly_it')this._groupWeeklyStructureTasks(entry.snapshot);
    entry.revision=Number(revision)||0;
    entry.ready=true;
    const replaced=new Set();
    entry.consumers.forEach(consumer=>{
        try{
            const target=consumer.getPlan();
            if(!Array.isArray(target))return;
            if(!replaced.has(target)){
                target.splice(0,target.length,...this._structureClone(entry.snapshot));
                replaced.add(target);
            }
            if(typeof consumer.onUpdate==='function'){
                Promise.resolve().then(()=>consumer.onUpdate(reason)).catch(error=>
                    console.warn('[ITSM Structure] Consumer refresh failed:',error));
            }
        }catch(error){console.warn('[ITSM Structure] Consumer hydration failed:',error);}
    });
    try{
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
            detail:{planId,revision:entry.revision,source:reason||'database'}
        }));
    }catch(error){}
    return true;
};
maintenanceCloud.registerStructureConsumer = function(planId,getPlan,onUpdate){
    if(!this.STRUCTURE_FORMS[planId]||typeof getPlan!=='function')return false;
    let entry=this._structureEntries.get(planId);
    if(!entry){
        entry={consumers:[],snapshot:null,revision:0,ready:false,pending:null};
        this._structureEntries.set(planId,entry);
    }
    if(!entry.consumers.some(consumer=>consumer.getPlan===getPlan)){
        entry.consumers.push({getPlan,onUpdate});
    }
    if(entry.ready&&Array.isArray(entry.snapshot)){
        const target=getPlan();
        if(Array.isArray(target))target.splice(0,target.length,...this._structureClone(entry.snapshot));
        if(typeof onUpdate==='function')Promise.resolve().then(()=>onUpdate('registered'));
    } else if (this._structurePollTimer) {
        void this.refreshStructure(planId).catch(error=>
            console.warn('[ITSM Structure] Load deferred:', planId, error.message));
    }
    this._ensureStructurePoll();
    return true;
};
maintenanceCloud.refreshStructure = async function(planId,force=false){
    const formType=this.STRUCTURE_FORMS[planId];
    const entry=this._structureEntries.get(planId);
    if(!formType||!entry)return {success:false,error:'Unknown structure plan.'};
    if(entry.pending)return entry.pending;
    entry.pending=this._structureReadTail.then(async()=>{
        const params=[
            `&formType=${encodeURIComponent(formType)}`,
            '&role=structure','&period=STRUCTURE',
            `&recordId=${encodeURIComponent(formType+':structure:STRUCTURE')}`,
            '&fresh=1',`&_=${Date.now()}`
        ].join('');
        const getter=typeof api!=='undefined'&&(api.getSilent||api.get);
        if(typeof getter!=='function')throw new Error('ITSM database API is unavailable.');
        let result=await getter.call(api,'getMaintenanceForm',params);
        if (!result?.success && result?.code !== 'repair_session_required' &&
            /failed to fetch|network|timed out|timeout|connection|HTTP 5\d\d/i.test(result?.error || result?.message || '')) {
            await new Promise(resolve => window.setTimeout(resolve, 750));
            if (api.hasAuthenticatedSession()) result=await getter.call(api,'getMaintenanceForm',params);
        }
        if (!result?.success) throw new Error(result?.message||result?.error||'Unable to fetch maintenance structure.');
        const raw=result?.data?.data&&typeof result.data.data==='object'
            ?result.data.data:result.data;
        if (result.found) {
            if (!Array.isArray(raw?.plan)) throw new Error('The saved maintenance structure is invalid.');
            const revision=Number(raw.__structure_meta?.revision)||0;
            if(!entry.ready||revision!==entry.revision||force){
                this._applyStructureSnapshot(planId,raw.plan,revision,'database');
            }
        }else if(!entry.ready){
            /* First deployment: preserve the existing bundled definition until
             * an authorized editor creates the first shared structure record. */
            this._applyStructureSnapshot(
                planId,entry.consumers[0]?.getPlan()||[],0,'initialized'
            );
        }
        entry.needsRefresh = false;
        return {success:true,found:!!result.found,revision:entry.revision};
    });
    this._structureReadTail = entry.pending.catch(() => {});
    try{return await entry.pending;}finally{entry.pending=null;}
};
maintenanceCloud.persistStructure = async function(planId,context={}){
    const formType=this.STRUCTURE_FORMS[planId];
    const entry=this._structureEntries.get(planId);
    if(!formType||!entry||!entry.ready){
        throw new Error('Maintenance structure is still loading. Please try again.');
    }
    const plan=this._structureClone(context.plan||entry.consumers[0]?.getPlan()||[]);
    if(planId==='weekly_it')this._groupWeeklyStructureTasks(plan);
    const savedBy=window.currentUser?.name||'ITSM Editor';
    const rollback=async()=>{
        try{
            const latest=await this.refreshStructure(planId,true);
            if(latest.found)return;
        }catch(error){}
        if(Array.isArray(entry.snapshot)){
            this._applyStructureSnapshot(planId,entry.snapshot,entry.revision,'rollback');
        }
    };
    let result;
    try{result=await api.post('saveMaintenanceForm',{
        form_type:formType,form_name:this.FORM_CONFIG[formType]?.name||formType,
        role:'structure',period:'STRUCTURE',
        recordId:formType+':structure:STRUCTURE',
        saved_by:savedBy,saved_by_role:window.currentUser?.role||'',
        expectedStructureRevision:entry.revision,
        data:{plan,__structure_meta:{
            savedBy,action:String(context.action||''),planId,
            revision:entry.revision
        }}
    });}catch(error){
        await rollback();
        throw error;
    }
    if(!result?.success){
        await rollback();
        throw new Error(result?.message||result?.error||'Structure was not saved.');
    }
    const revision=Number(result.structureRevision)||entry.revision+1;
    this._applyStructureSnapshot(planId,plan,revision,'saved');
    this._acknowledgeRealtimeSave?.(result,['maintenance','dashboard'],{
        action:'maintenance.structure.updated',reason:'structure-saved'
    });
    this._broadcastSavedRecord?.({
        formType,role:'structure',period:'STRUCTURE',
        recordId:result.recordId||formType+':structure:STRUCTURE',
        savedBy,lastUpdated:result.lastUpdated,data:{plan}
    },result);
    return result;
};
maintenanceCloud._ensureStructurePoll = function(){
    if (this._structureStartupScheduled) return;
    this._structureStartupScheduled = true;
    const poll = (startupState) => {
        if (this._structurePollPromise || !this._structureEntries.size || document.visibilityState === 'hidden' ||
            typeof api === 'undefined' || !api.hasAuthenticatedSession()) return;
        this._structurePollPromise = (async () => {
            const status = startupState || await api.getSilent('getRealtimeState', '&fresh=1');
            if (status?.success) {
                const revision = Number(status.structureRevision) || 0;
                if (this._structureRevisionSeen !== null && this._structureRevisionSeen !== revision) {
                    for (const entry of this._structureEntries.values()) entry.needsRefresh = true;
                }
                this._structureRevisionSeen = revision;
            }
            for (const [planId, entry] of this._structureEntries) {
                if (!api.hasAuthenticatedSession()) break;
                if (entry.ready && !entry.needsRefresh) continue;
                try {
                    await this.refreshStructure(planId);
                } catch (error) {
                    console.warn('[ITSM Structure] Load deferred:', planId, error.message);
                }
            }
        })().catch(error => {
            console.warn('[ITSM Structure] Revision check failed:', error.message);
        }).finally(() => { this._structurePollPromise = null; });
    };
    const start = (startupState) => {
        this._structurePollTimer = window.setInterval(poll, 20000);
        window.addEventListener('focus', () => poll());
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') poll();
        });
        poll(startupState);
    };
    if (window.currentUser?.role === 'IT Personnel' && !window.itPortal) {
        window.addEventListener('itsm:it-portal-ready', event => start(event.detail?.structureState), {once:true});
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => start(), {once:true});
    } else {
        start();
    }
};
/* Weekly monitoring uses a flat article/items table, unlike the nested Daily,
 * Monthly and Annual plans. This adapter preserves that original data shape. */
maintenanceCloud.createWeeklyStructureAdapter = function(owner){
    const visible=article=>(article?.items||[]).filter(item=>item?.__deleted!==true);
    const names=values=>[...new Set(values.map(value=>String(value||'').trim()).filter(Boolean))];
    const nextId=()=>{
        let max=0;
        owner.monitoringData.forEach(article=>(article.items||[]).forEach(item=>{
            const match=String(item.id||'').match(/^weekly_(\d+)$/);
            if(match)max=Math.max(max,Number(match[1])||0);
        }));
        return 'weekly_'+String(max+1).padStart(3,'0');
    };
    return {
        getArticles:plan=>plan.filter(item=>item?.__deleted!==true),
        getArticleLabel:article=>String(article?.article||''),
        getComponents:article=>names(visible(article).map(item=>item.component)).map(name=>({
            __weeklyVirtualType:'component',article,name
        })),
        getComponentLabel:component=>String(component?.name||''),
        getSpecifics:component=>names(visible(component.article)
            .filter(item=>String(item.component||'').trim()===component.name)
            .map(item=>item.specific)).map(name=>({
                __weeklyVirtualType:'specific',article:component.article,
                componentName:component.name,name
            })),
        getSpecificLabel:specific=>String(specific?.name||''),
        getTasks:specific=>visible(specific.article).filter(item=>
            String(item.component||'').trim()===specific.componentName &&
            String(item.specific||'').trim()===specific.name),
        getTaskLabel:task=>String(task?.task||''),
        addArticle:(plan,label)=>{
            const article={article:label,items:[]};plan.push(article);return article;
        },
        addComponent:(article,label)=>{
            if(!article||!Array.isArray(article.items))return null;
            article.items.push({id:nextId(),component:label,specific:'',task:'',__structurePlaceholder:true});
            return {__weeklyVirtualType:'component',article,name:label};
        },
        addSpecific:(component,label)=>{
            const article=component?.article;
            if(!article||!Array.isArray(article.items))return null;
            article.items.push({id:nextId(),component:component.name,specific:label,task:'',__structurePlaceholder:true});
            return {__weeklyVirtualType:'specific',article,componentName:component.name,name:label};
        },
        addTask:(specific,label)=>{
            const article=specific?.article;
            if(!article||!Array.isArray(article.items))return null;
            let task=visible(article).find(item=>
                item.__structurePlaceholder===true &&
                String(item.component||'').trim()===specific.componentName &&
                String(item.specific||'').trim()===specific.name && !String(item.task||'').trim());
            if(task){task.task=label;delete task.__structurePlaceholder;return task;}
            task={id:nextId(),component:specific.componentName,specific:specific.name,task:label};
            article.items.push(task);return task;
        },
        deleteArticle:article=>{
            if(!article)return false;article.__deleted=true;
            article.__deletedAt=new Date().toISOString();return true;
        },
        deleteComponent:component=>{
            let changed=false;
            visible(component?.article).forEach(item=>{
                if(String(item.component||'').trim()===component.name){
                    item.__deleted=true;item.__deletedAt=new Date().toISOString();changed=true;
                }
            });return changed;
        },
        deleteSpecific:specific=>{
            let changed=false;
            visible(specific?.article).forEach(item=>{
                if(String(item.component||'').trim()===specific.componentName&&
                    String(item.specific||'').trim()===specific.name){
                    item.__deleted=true;item.__deletedAt=new Date().toISOString();changed=true;
                }
            });return changed;
        },
        deleteTask:task=>{
            if(!task)return false;task.__deleted=true;
            task.__deletedAt=new Date().toISOString();return true;
        }
    };
};
window.maintenanceCloud=maintenanceCloud;
maintenanceCloud._ensureSyncBridge();
maintenanceCloud._ensureEditorBridge();
