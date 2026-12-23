








  (() => {
    'use strict';
    const KEY = 'itsm.buildingGrounds.editable.v1';
    const DATE_KEY = 'itsm.buildingGrounds.editable.v1:selected_date';
    const RECORDS_KEY = 'itsm.buildingGrounds.editable.v1:records';
    const FORM_TYPE = 'building_grounds_preventive_maintenance';
    const FORM_NAME = 'Building & Grounds Preventive Maintenance Schedule';
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const months = ['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'];
    const defaults = () => ({
      text: {
        country: 'Republic of the Philippines',
        agency: 'TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY',
        office: 'ALBAY PROVINCIAL OFFICE',
        address: 'Rawis, Legazpi City',
        title: 'BUILDING AND GROUNDS PREVENTIVE MAINTENANCE SCHEDULE',
        yearLabel: 'FOR THE YEAR:',
        year: String(new Date().getFullYear()),
        article: 'BUILDING AND GROUNDS',
        articlesLabel: 'ARTICLES',
        componentLabel: 'COMPONENT',
        taskLabel: 'TASK',
        preparedLabel: 'Prepared By:',
        approvedLabel: 'Approved By:',
        preparedName: 'LAURENCE R. ARIMADO',
        preparedRole: '',
        approvedName: 'MARIA BELLBA B. ATIENZA',
        approvedRole: '',
        ...Object.fromEntries(months.map((m, i) => ['month' + i, m]))
      },
      groups: [
        {
          label: 'FREQUENCY - DAILY',
          dates:Array(12).fill(''),
          rows: [
            {
              component: 'Inside and outside walls and facade',
              task: 'Washing of walls'
            },
            {
              component: 'Perimeter',
              task: 'Maintain cleanliness'
            }
          ]
        },
        {
          label: 'FREQUENCY - WEEKLY',
          dates: Array(12).fill(''),
          rows: [
            {
              component: 'Grounds and improvements',
              task: 'Sweeping and cleaning of grounds & watering of plants'
            }
          ]
        },
        {
          label: 'FREQUENCY - MONTHLY',
          dates: Array(12).fill(''),
          rows: [
            {
              component: 'Partition, Glass, Window glass and grills',
              task: 'Washing and scrubbing of glass and grills'
            },
            {
              component: 'Doors',
              task: 'Washing of doors'
            },
            {
              component: 'Ceilings and roofings',
              task: 'Spot clean by scrubbing, polishing or sweeping'
            },
            {
              component: 'Floors',
              task: 'Washing and scrubbing of all floors'
            }
          ]
        }
      ]
    });
    // V2: true per-task daily and weekly status grids, with legacy month-only marks retained.
    const createDailyGrid=()=>Array.from({length:12},()=>Array(31).fill(''));
    const createWeeklyGrid=()=>Array.from({length:12},()=>Array(5).fill(''));
    const selectedYear=()=>Number(getSelectedYear());
    const isWorkingDay=(month,day,year=selectedYear())=>{
      const d=new Date(year,month,day);
      return d.getFullYear()===year && d.getMonth()===month && d.getDate()===day && d.getDay()>=1 && d.getDay()<=4;
    };
    const weeksInMonth=(month,year=selectedYear())=>new Date(year,month+1,0).getDate()>28?5:4;
    const addDetailedGrids=(value,year=selectedYear())=>{
      const result=value;
      const y=Number(year);
      for(let groupIndex=0;groupIndex<2;groupIndex++){
        const g=result.groups[groupIndex];
        g.rows.forEach(row=>{
          if(groupIndex===0){
            row.dailyDates=Array.from({length:12},(_,m)=>Array.from({length:31},(_,d)=>isWorkingDay(m,d+1,y)?normalizeStatus(row.dailyDates?.[m]?.[d]):''));
          }else{
            row.weeklyDates=Array.from({length:12},(_,m)=>Array.from({length:5},(_,w)=>w<weeksInMonth(m,y)?normalizeStatus(row.weeklyDates?.[m]?.[w]):''));
          }
        });
      }
      return result;
    };
    const BUILDING_SECTIONS=['daily','weekly','monthly'];
    const withBuildingRowIds=value=>{
      value.groups.forEach((group,gi)=>{
        (group.rows||[]).forEach((row,ri)=>{
          if(!row.id)row.id=`building_${BUILDING_SECTIONS[gi]}_${String(ri+1).padStart(3,'0')}`;
        });
      });
      return value;
    };
    const newDefaults=()=>withBuildingRowIds(addDetailedGrids(defaults()));
    let state = defaults(), editor, root, status;
    let saved = '';
    let currentDate = '';
    let currentLastUpdated = '';
    let currentSavedBy = '';
    let currentRecordFound = false;
    let loadSequence = 0;
    let structureMode = 'admin';
    const recordMemoryCache = new Map();
    const MODULE_VERSION = 'building-grounds-weekly-component-task-cells-pass147';
    let buildingStructureSnapshots=new Map();
    let buildingStructureSignature='';
    let buildingStructureReady=false;
    let buildingStructurePending=null;
    let buildingStructureLastChecked=0;
    let buildingStructureLocalWrites=0;
    let buildingStructureSaveInProgress=false;
    let buildingStructureDraft=null;
    let buildingStructureDraftYear='';
    let buildingStructurePollingStarted=false;
    let buildingTaskDisclosuresBound=false;
    let activeDailyMonth = Math.max(0, Math.min(11, new Date().getMonth()));
    state = newDefaults();
    const css = `
      #building-grounds-view{width:100%;color:#172b45;font:14px Arial,sans-serif}
      #building-grounds-view *{box-sizing:border-box}
      #building-grounds-view .bg-plan-selector{
        display:flex;align-items:center;justify-content:space-between;gap:18px;
        margin-bottom:16px;padding:16px;background:#fff;border:1px solid #e2e8f0;
        border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.05)
      }
      #building-grounds-view .bg-plan-selector-copy{min-width:0}
      #building-grounds-view .bg-plan-selector-eyebrow{
        display:inline-flex;align-items:center;gap:6px;margin-bottom:4px;padding:4px 9px;
        border:1px solid #dbeafe;border-radius:999px;background:#eff6ff;color:#1d4ed8;
        font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
      }
      #building-grounds-view .bg-plan-selector h2{margin:0;font-size:18px;color:#0f172a}
      #building-grounds-view .bg-plan-selector p{margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5}
      #building-grounds-view .bg-plan-selector select{
        width:min(420px,100%);min-height:42px;padding:8px 12px;border:1px solid #cbd5e1;
        border-radius:9px;background:#fff;color:#172b45;font:inherit
      }
      #building-grounds-view .bg-record-bar{
        display:grid;grid-template-columns:minmax(220px,400px) 1fr;gap:12px;align-items:end;
        margin-bottom:16px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;
        border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.04)
      }
      #building-grounds-view .bg-record-label{
        display:block;margin-bottom:6px;color:#64748b;font-size:10px;font-weight:800;
        text-transform:uppercase;letter-spacing:.05em
      }
      #building-grounds-view .bg-record-date-wrap{position:relative}
      #building-grounds-view .bg-record-date-wrap i{
        position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:12px
      }
      #building-grounds-view .bg-record-date{
        width:100%;height:40px;padding:0 12px 0 36px;border:1px solid #cbd5e1;border-radius:8px;
        background:#fff;color:#334155;font:600 13px Arial,sans-serif;outline:none
      }
      #building-grounds-view .bg-record-status{
        min-height:64px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#fff
      }
      #building-grounds-view .bg-record-status-title{
        color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
      }
      #building-grounds-view .bg-record-status-text{margin-top:5px;color:#64748b;font-size:12px;font-weight:700}
      #building-grounds-view .bg-record-status-text.is-error{color:#dc2626}
      #building-grounds-view .bg-guide-grid{
        display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px
      }
      #building-grounds-view .bg-guide-card{
        padding:14px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;
        box-shadow:0 1px 3px rgba(15,23,42,.04)
      }
      #building-grounds-view .bg-guide-card strong{display:block;margin-bottom:4px;color:#1e293b;font-size:12px}
      #building-grounds-view .bg-guide-card span{color:#64748b;font-size:11px;line-height:1.5}
      #building-grounds-view .bg-guide-icon{
        display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;
        margin-bottom:8px;border-radius:8px;background:#f1f5f9;color:#475569
      }
      #bg-editor{
        width:100%;padding:0;border:1px solid #e2e8f0;border-radius:12px;color:#172b45;
        background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);overflow:hidden
      }
      #bg-editor .bg-editor-toolbar{
        display:flex;align-items:center;justify-content:space-between;gap:12px;
        padding:12px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0
      }
      #bg-editor .bg-editor-toolbar strong{display:block;color:#1e293b;font-size:12px}
      #bg-editor .bg-editor-toolbar span{display:block;margin-top:2px;color:#64748b;font-size:11px}
      #bg-editor .bg-editor-toolbar .bg-toolbar-label{
        color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em
      }
      #bg-editor button{
        border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#174875;
        padding:9px 12px;font:inherit;cursor:pointer
      }
      #bg-editor button:hover{background:#eff6ff}
      #bg-editor .bg-scroll{overflow-x:auto;overflow-y:hidden;padding:18px}
      #bg-editor .bg-paper{
        min-width:1100px;max-width:1400px;background:#fff;color:#111827;margin:auto;
        padding:18px;border:1px solid #cbd5e1;border-radius:8px
      }
      #bg-editor [data-bg-fit-sheet]{transform-origin:top left}
      #bg-editor [contenteditable]{
        display:block;min-height:22px;white-space:pre-wrap;overflow-wrap:anywhere;padding:4px;
        outline:none;border-radius:4px
      }
      #bg-editor [contenteditable]:hover{background:#f8fafc}
      #bg-editor [contenteditable]:focus{background:#fef9c3;box-shadow:inset 0 0 0 1px #fde68a}
      #bg-editor .bg-heading{text-align:center}
      #bg-editor .bg-heading>span{display:block}
      #bg-editor .bg-title{font-size:16px;font-weight:800;margin-top:14px;text-transform:uppercase}
      #bg-editor .bg-year{display:flex;justify-content:center;gap:8px;margin:8px 0 4px}
      #bg-editor table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:12px;line-height:1.35}
      #bg-editor th,#bg-editor td{border:1px solid #94a3b8;text-align:center;vertical-align:middle;padding:0}
      #bg-editor th{background:#f8fafc;color:#475569;font-weight:800}
      #bg-editor col.article{width:10%}
      #bg-editor col.component{width:12%}
      #bg-editor col.task{width:17%}
      #bg-editor td.bg-date{height:84px}
      #bg-editor tr:hover td{background:#fafafa}
      #bg-editor .bg-structure-wrap{display:inline-flex;position:relative;align-items:center;gap:5px;margin:3px;vertical-align:middle}
      #bg-editor .bg-structure-toggle{min-width:28px;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#1d4ed8;cursor:pointer}
      #bg-editor .bg-structure-menu{display:none;align-items:center;gap:4px;flex-wrap:wrap;padding:3px;border:1px solid #cbd5e1;border-radius:6px;background:#fff}
      #bg-editor .bg-structure-wrap.is-open .bg-structure-menu{display:inline-flex}
      #bg-editor .bg-structure-menu[hidden]{display:none!important}
      #bg-editor .bg-structure-menu button{padding:4px 7px;border:1px solid #cbd5e1;border-radius:5px;background:#f8fafc;color:#334155;cursor:pointer;font:700 11px Arial}
      #bg-editor .bg-structure-menu button[data-bg-struct-action="delete"]{color:#b91c1c}
      #bg-editor .bg-component-actions{display:inline-flex;align-items:flex-start;flex:0 0 auto}
      #bg-editor .bg-structure-cell-content{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;min-width:0}
      #bg-editor .bg-structure-cell-content .bg-component-text,#bg-editor .bg-structure-cell-content .bg-task-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
      #bg-editor .bg-detailed-table col.bg-weekly-component-col{width:190px}
      #bg-editor .bg-detailed-table col.bg-weekly-task-col{width:230px}
      #bg-editor .bg-detailed-table col.bg-weekly-week-col{width:100px}
      #bg-editor .bg-detailed-table td.bg-weekly-component-cell,#bg-editor .bg-detailed-table td.bg-weekly-task-cell{text-align:left;vertical-align:middle;padding:8px}
      #bg-editor .bg-empty-task-hint{display:block;margin:4px 0;color:#64748b;font:italic 11px Arial}
      #bg-editor .nmsm-inline-collapse-toggle,#bg-editor .nmsm-inline-icon-button{min-width:26px;width:26px;height:26px;padding:0;font-size:11px}
      #bg-editor .nmsm-inline-task-button{min-height:26px;padding:0 8px;font-size:9px}
      #bg-editor .nmsm-inline-task-button.is-compact{width:26px;padding:0}
      #bg-editor .bg-status-cell{
        width:100%;height:100%;min-height:84px;display:flex;align-items:center;justify-content:center;
        user-select:none;cursor:pointer;transition:background-color .15s ease,box-shadow .15s ease
      }
      #bg-editor .bg-status-cell:hover{
        background:#eff6ff;box-shadow:inset 0 0 0 1px #bfdbfe
      }
      #bg-editor .bg-status-cell.is-checked{background:#ecfdf5}
      #bg-editor .bg-status-cell.is-x{background:#fef2f2}
      #bg-editor .bg-status-value{display:none!important}
      #bg-editor .bg-status-symbol{
        display:inline-flex;min-width:22px;min-height:22px;align-items:center;justify-content:center;
        font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1;font-weight:800;color:#047857
      }
      #bg-editor .bg-status-symbol.is-x{font-size:18px;color:#b91c1c}
      #bg-editor .bg-signatures{
        display:grid;grid-template-columns:1fr 1fr;gap:80px;margin-top:30px;padding:0 24px;
        text-align:center
      }
      #bg-editor .bg-sign-name{font-weight:800;margin-top:28px}
      #bg-editor .bg-sign-role{margin-top:4px;color:#64748b;font-size:11px;font-style:italic}
      #bg-editor .bg-sign-role [contenteditable]{min-height:20px;padding:3px 4px}
      #bg-editor .bg-help{color:#476078;font-size:12px}
      #bg-editor .bg-actions{
        display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:14px;
        background:#f8fafc;border-top:1px solid #e2e8f0
      }
      #bg-editor .bg-actions button{
        min-width:0;padding:10px 15px;border:0;border-radius:9px;color:#fff;
        font-size:12px;font-weight:800;box-shadow:none
      }
      #bg-editor .bg-actions .bg-print-button{background:#0f172a}
      #bg-editor .bg-actions .bg-print-button:hover{background:#1e293b}
      #bg-editor .bg-actions .bg-save-button{background:#2563eb}
      #bg-editor .bg-actions .bg-save-button:hover{background:#1d4ed8}
      #bg-editor .bg-actions i{margin-right:7px}
      #bg-editor .bg-status{
        position:static;width:auto;height:auto;padding:0;margin-right:auto;overflow:visible;
        clip:auto;white-space:normal;border:0;color:#64748b;font-size:11px
      }
      @media(max-width:1000px){
        #building-grounds-view .bg-record-bar{grid-template-columns:1fr}
        #building-grounds-view .bg-guide-grid{grid-template-columns:1fr}
      }
      @media(max-width:800px){
        #building-grounds-view .bg-plan-selector{align-items:stretch;flex-direction:column;gap:12px}
        #building-grounds-view .bg-plan-selector select{width:100%}
        #bg-editor .bg-scroll{padding:10px}
        #bg-editor .bg-paper{width:max-content!important;zoom:1!important}
        #bg-editor .bg-actions{flex-direction:column;align-items:stretch}
        #bg-editor .bg-actions .bg-status{order:3}
        #bg-editor .bg-actions button{width:100%}
      }
      @media print{
        @page{size:A4 landscape;margin:10mm}
        body *{visibility:hidden!important}
        html,body{height:auto!important;overflow:visible!important;background:white!important}
        #bg-editor,#bg-editor *{visibility:visible!important}
        #bg-editor{
          position:absolute!important;left:0!important;top:0!important;display:block!important;
          width:100%!important;overflow:visible!important;border:0!important;margin:0!important;
          border-radius:0!important;box-shadow:none!important
        }
        #bg-editor .bg-editor-toolbar,#bg-editor .bg-actions,#bg-editor .bg-structure-controls{display:none!important}
        #bg-editor .bg-scroll{padding:0;overflow:visible}
        #bg-editor .bg-paper{
          min-width:0!important;width:100%!important;max-width:none!important;padding:0!important;
          margin:0!important;border:0!important;border-radius:0!important;zoom:1!important
        }
        #bg-editor table{font-size:9px}
        #bg-editor [contenteditable]{
          padding:2px;min-height:14px;box-shadow:none!important;background:transparent!important
        }
        #bg-editor tr{break-inside:avoid}
        #bg-editor td.bg-date{height:70px}
        #bg-editor .bg-signatures{break-inside:avoid;margin-top:20px}
        #bg-editor .bg-title{font-size:12px}
      }
      /* V2: responsive daily/weekly grids, short rows and disabled non-working dates. */
      #bg-editor .bg-paper{max-width:none;min-width:0;width:100%}
      #bg-editor table.bg-detailed-table{table-layout:fixed;width:100%;margin:10px 0 18px;font-size:10px}
      #bg-editor .bg-detailed-table th,#bg-editor .bg-detailed-table td{padding:3px 2px;min-height:0;height:26px}
      #bg-editor .bg-detailed-table .bg-task-cell{width:230px;min-width:165px;text-align:left;padding:6px}
      #bg-editor .bg-detailed-table .bg-component-cell{width:180px;min-width:135px;text-align:left;padding:6px}
      #bg-editor .bg-detailed-table .bg-month-label{width:80px;font-weight:700}
      #bg-editor .bg-detailed-table .bg-date-head{font-size:9px;min-width:20px}
      #bg-editor .bg-detailed-table .bg-status-cell{min-height:24px;height:24px}
      #bg-editor .bg-detailed-table .bg-status-symbol{font-size:14px}
      #bg-editor .bg-detailed-table td.bg-disabled{background:#e2e8f0;color:#64748b;cursor:not-allowed}
      #bg-editor .bg-detailed-table td.bg-disabled:hover{background:#e2e8f0}
      #bg-editor .bg-form-legend{font-size:11px;color:#64748b;margin:6px 0 15px}
      #bg-editor .bg-daily-section{border:1px solid #d6e0eb;border-radius:10px;overflow:hidden;margin:18px 0 22px}
      #bg-editor .bg-daily-toolbar{display:flex;justify-content:space-between;align-items:center;gap:15px;background:#edf4fb;padding:11px 14px}
      #bg-editor .bg-daily-toolbar strong{font-size:12px;color:#173f65}
      #bg-editor .bg-daily-toolbar p{margin:3px 0 0;color:#64748b;font-size:10px}
      #bg-editor .bg-daily-toolbar label{font-size:11px;font-weight:700;white-space:nowrap}
      #bg-editor .bg-daily-toolbar select{margin-left:8px;padding:7px 10px;border:1px solid #aebfd2;border-radius:7px;background:white;color:#1e293b;font-weight:700}
      #bg-editor table.bg-compact-daily-table{width:100%;max-width:100%;margin:0;table-layout:fixed;font-size:11px}
      #bg-editor .bg-compact-daily-table th{padding:8px 4px}
      #bg-editor .bg-compact-daily-table td{height:49px;padding:2px 4px}
      #bg-editor .bg-compact-daily-table .bg-daily-component,#bg-editor .bg-compact-daily-table .bg-daily-task{text-align:left;padding:6px 8px;line-height:1.3;vertical-align:middle}
      #bg-editor .bg-compact-daily-table .bg-daily-component{font-weight:700;color:#172b45}
      #bg-editor .bg-compact-daily-table .bg-daily-task .bg-task-text{font-size:11px;font-weight:400;color:#334155}
      #bg-editor .bg-compact-daily-table .bg-week-label{font-size:12px;background:#f1f5f9}
      #bg-editor .bg-compact-daily-table .bg-day-caption{display:block;font-size:9px;line-height:1.2;color:#64748b;margin-bottom:2px;white-space:nowrap}
      #bg-editor .bg-compact-daily-table td.bg-disabled{background:#e8edf2;color:#94a3b8}
      #bg-editor .bg-compact-daily-table .bg-status-cell{min-height:23px;height:23px}
      #bg-editor .bg-daily-hint{padding:9px 12px;margin:0;font-size:10px;color:#64748b;background:#f8fafc}
      @media(max-width:800px){#bg-editor .bg-daily-toolbar{flex-wrap:wrap}#bg-editor table.bg-compact-daily-table{min-width:900px}}
      @media print{#bg-editor .bg-daily-toolbar select{border:0}#bg-editor .bg-daily-section{break-inside:avoid}#bg-editor .bg-compact-daily-table td{height:10mm!important}}
      @media print{#bg-editor table.bg-detailed-table{font-size:7px!important;page-break-inside:auto}#bg-editor .bg-detailed-table th,#bg-editor .bg-detailed-table td{padding:1px!important;height:17px!important}#bg-editor .bg-detailed-table .bg-status-cell{height:16px!important;min-height:16px!important}#bg-editor .bg-disabled{background:#e2e8f0!important}#bg-editor .bg-detailed-table tr{break-inside:avoid}}
    `;
    function getLocalISODate(date=new Date()){
      const localDate=new Date(date.getTime()-(date.getTimezoneOffset()*60000));
      return localDate.toISOString().slice(0,10);
    }
    function getSelectedDate(){
      if(currentDate)return currentDate;
      currentDate=getLocalISODate();
      return currentDate;
    }
    function saveSelectedDate(date){
      const value=String(date||'').trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return;
      currentDate=value;
    }
    function getSelectedYear(){
      return String(new Date(getSelectedDate()+'T00:00:00').getFullYear());
    }
    function canManageBuildingStructure(){
      const role=String(window.currentUser?.role||'').trim().toLowerCase();
      return structureMode==='admin'&&buildingStructureReady&&Number(getSelectedYear())>=2026&&
        ['admin','administrator','super admin','superadmin','it focal','it personnel'].includes(role)&&
        !!window.nonITMaintenanceStructureManager;
    }
    function getRecordCache(){
      const records={};
      recordMemoryCache.forEach((value,key)=>{records[key]=value;});
      return records;
    }
    function getCachedRecord(date){
      return recordMemoryCache.get(String(date||'').trim())||null;
    }
    function setCachedRecord(date,value,lastUpdated='',savedBy=''){
      const period=String(date||'').trim();
      if(!period||!value||typeof value!=='object'||Array.isArray(value))return;
      recordMemoryCache.set(period,{
        data:JSON.parse(JSON.stringify(value)),
        lastUpdated:lastUpdated||new Date().toISOString(),
        savedBy:String(savedBy||value?.savedBy||value?.__record_meta?.savedBy||'').trim()
      });
    }
    function removeCachedRecord(date){
      recordMemoryCache.delete(String(date||'').trim());
    }
    function formatRecordStatusDate(value){
      if(!value)return 'Not saved yet';
      const parsed=new Date(value);
      if(Number.isNaN(parsed.getTime()))return String(value);
      const dateText=parsed.toLocaleDateString('en-PH',{
        month:'short',day:'numeric',year:'numeric'
      });
      const timeText=parsed.toLocaleTimeString('en-PH',{
        hour:'numeric',minute:'2-digit',hour12:true
      });
      return `${dateText} · ${timeText}`;
    }
    function getCurrentSaverName(){
      const user=typeof window!=='undefined'?window.currentUser:null;
      return String(
        user?.name||
        user?.fullName||
        user?.full_name||
        user?.displayName||
        user?.username||
        ''
      ).trim();
    }
    function getSavedByFromRecord(result,value=null,cached=null){
      return String(
        result?.savedBy||
        result?.saved_by||
        result?.savedByName||
        result?.saved_by_name||
        result?.updatedBy||
        result?.updated_by||
        value?.savedBy||
        value?.__record_meta?.savedBy||
        cached?.savedBy||
        cached?.data?.savedBy||
        cached?.data?.__record_meta?.savedBy||
        ''
      ).trim();
    }
    function formatRecordStatusLine(lastUpdated,savedBy=''){
      if(!lastUpdated)return 'Not saved yet';
      const who=String(savedBy||'').trim();
      return `Last updated ${formatRecordStatusDate(lastUpdated)}${who?` by ${who}`:''}`;
    }
    function normalizeStatus(value){
      if(value===true)return 'checked';
      if(value===false||value===null||value===undefined)return '';
      const normalized=String(value).trim().toLowerCase();
      if(!normalized)return '';
      if(['checked','check','✓','yes','done','true'].includes(normalized))return 'checked';
      if(['x','no','not inspected','not monitored','not accomplished','false'].includes(normalized))return 'x';
      return 'checked';
    }
    function getStatusSymbol(value){
      const statusValue=normalizeStatus(value);
      if(statusValue==='checked')return '✓';
      if(statusValue==='x')return 'X';
      return '';
    }
    function renderStatusCell(groupIndex,monthIndex,value,rowIndex=null,slotIndex=null){
      const v=normalizeStatus(value);
      const attrs=rowIndex===null?'':` data-bg-row-index="${rowIndex}" data-bg-slot-index="${slotIndex}"`;
      return `<div class="bg-status-cell ${v==='checked'?'is-checked':''} ${v==='x'?'is-x':''}" data-bg-status-cell data-bg-group-index="${groupIndex}" data-bg-month-index="${monthIndex}"${attrs} title="Click: blank → ✓ → X → blank"><input type="hidden" class="bg-status-value" value="${v}" data-bg-status-value><span class="bg-status-symbol ${v==='x'?'is-x':''}">${getStatusSymbol(v)}</span></div>`;
    }
    function cycleStatus(cell){
      if(!cell||cell.closest('.bg-disabled'))return;
      const input=cell.querySelector('[data-bg-status-value]');
      const symbol=cell.querySelector('.bg-status-symbol');
      if(!input||!symbol)return;
      const gi=Number(cell.dataset.bgGroupIndex),m=Number(cell.dataset.bgMonthIndex);
      const ri=cell.dataset.bgRowIndex===undefined?null:Number(cell.dataset.bgRowIndex);
      const slot=cell.dataset.bgSlotIndex===undefined?null:Number(cell.dataset.bgSlotIndex);
      let holder=null,index=m;
      if(gi===0&&ri!==null&&slot!==null){
        if(!isWorkingDay(m,slot+1))return;
        holder=state.groups?.[gi]?.rows?.[ri]?.dailyDates?.[m];index=slot;
      }else if(gi===1&&ri!==null&&slot!==null){
        if(slot>=weeksInMonth(m))return;
        holder=state.groups?.[gi]?.rows?.[ri]?.weeklyDates?.[m];index=slot;
      }else if(gi===2){holder=state.groups?.[gi]?.dates;}
      if(!holder)return;
      const cur=normalizeStatus(input.value);
      const next=cur===''?'checked':cur==='checked'?'x':'';
      input.value=next;holder[index]=next;
      symbol.textContent=getStatusSymbol(next);
      symbol.classList.toggle('is-x',next==='x');
      cell.classList.toggle('is-checked',next==='checked');
      cell.classList.toggle('is-x',next==='x');
      if(status)status.textContent='Unsaved changes';
      scheduleAutoSave();
    }
    function normalizeLoadedState(value,year=selectedYear()){
      if(!isValidState(value))return null;
      const next=JSON.parse(JSON.stringify(value));
      next.text.year=getSelectedYear();
      next.groups.forEach(group=>{
        group.dates=Array.from({length:12},(_,i)=>normalizeStatus(group.dates?.[i]));
      });
      return withBuildingRowIds(addDetailedGrids(next,year));
    }
    function getEffectiveBuildingStructure(year){
      const target=Number(year)||0;
      let chosen=null;
      buildingStructureSnapshots.forEach(snapshot=>{
        if(snapshot.year<=target&&(!chosen||snapshot.year>chosen.year))chosen=snapshot;
      });
      return chosen;
    }
    function applyEffectiveBuildingStructure(value,period=getSelectedDate()){
      if(!value)return value;
      const snapshot=getEffectiveBuildingStructure(String(period).slice(0,4));
      if(!snapshot)return value;
      value.groups.forEach((group,gi)=>{
        const previous=new Map((group.rows||[]).map(row=>[String(row.id||''),row]));
        const effectiveRows=snapshot.groups[gi].rows.map(definition=>{
          const row={...definition};
          const prior=previous.get(String(row.id||''));
          previous.delete(String(row.id||''));
          if(gi===0)row.dailyDates=prior?.dailyDates
            ?JSON.parse(JSON.stringify(prior.dailyDates)):createDailyGrid();
          if(gi===1)row.weeklyDates=prior?.weeklyDates
            ?JSON.parse(JSON.stringify(prior.weeklyDates)):createWeeklyGrid();
          return row;
        });
        // Retain dated accomplishments for tasks removed from the active master.
        // Hidden historical rows must not reappear in the monitoring form.
        previous.forEach(row=>effectiveRows.push({...row,__deleted:true}));
        group.rows=effectiveRows;
      });
      return value;
    }
    async function refreshBuildingStructureRecords(options={}){
      if(buildingStructureSaveInProgress)return{success:true,changed:false,busy:true};
      if(buildingStructurePending)return buildingStructurePending;
      if(!options.force&&buildingStructureReady&&Date.now()-buildingStructureLastChecked<5000)
        return{success:true,changed:false};
      const getter=typeof api!=='undefined'?(api.getSilent||api.get):null;
      if(typeof getter!=='function'){
        throw new Error('Building & Grounds structure database API is unavailable.');
      }
      const writesAtRequest=buildingStructureLocalWrites;
      buildingStructurePending=(async()=>{
        const result=await getter.call(api,'getMaintenanceForms',[
          `&formType=${encodeURIComponent(FORM_TYPE)}`,
          '&role=structure','&periodPrefix=STRUCTURE-','&fresh=1',
          `&_=${Date.now()}`
        ].join(''));
        if(!result?.success||!Array.isArray(result.records))
          throw new Error(result?.message||result?.error||'Building master structure load failed.');
        if(writesAtRequest!==buildingStructureLocalWrites)
          return{success:true,changed:false,stale:true};
        const next=new Map();
        result.records.forEach(record=>{
          const match=/^STRUCTURE-(\d{4})$/.exec(String(record?.period||''));
          const raw=record?.data?.data&&typeof record.data.data==='object'
            ?record.data.data:record?.data;
          const plan=raw?.plan;
          if(!match||!Array.isArray(plan)||plan.length!==3)return;
          const groups=BUILDING_SECTIONS.map(section=>{
            const group=plan.find(item=>item?.section===section);
            return group&&Array.isArray(group.rows)?{
              label:String(group.label||''),
              rows:group.rows.map(row=>({
                id:String(row?.id||''),component:String(row?.component||''),
                task:String(row?.task||''),__deleted:row?.__deleted===true,
                __deletedAt:String(row?.__deletedAt||'')
              }))
            }:null;
          });
          if(groups.some(group=>!group))return;
          const year=Number(match[1]);
          next.set(year,{year,revision:Number(raw?.__structure_meta?.revision)||0,groups});
        });
        buildingStructureSnapshots.forEach((local,year)=>{
          const remote=next.get(year);
          if(!remote||local.revision>remote.revision)next.set(year,local);
        });
        const signature=JSON.stringify([...next].sort((a,b)=>a[0]-b[0]));
        const changed=signature!==buildingStructureSignature;
        buildingStructureSnapshots=next;
        buildingStructureSignature=signature;
        buildingStructureReady=true;
        buildingStructureLastChecked=Date.now();
        if(changed)buildingStructureDraft=null;
        if(changed&&options.rerender!==false&&root){
          applyEffectiveBuildingStructure(state,getSelectedDate());
          render();fitScreenForm();
        }
        if(changed&&options.rerender!==false){
          window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
            detail:{planId:'building_grounds_pm',formType:FORM_TYPE,source:'building-structure-remote'}
          }));
        }
        return{success:true,changed};
      })();
      try{return await buildingStructurePending;}
      catch(error){throw error;}
      finally{buildingStructurePending=null;}
    }
    function ensureBuildingStructurePolling(){
      if(buildingStructurePollingStarted)return;
      buildingStructurePollingStarted=true;
      const poll=()=>{
        if(document.visibilityState==='hidden')return;
        refreshBuildingStructureRecords({force:true}).catch(error=>
          console.warn('[Building & Grounds] Structure refresh deferred:',error));
      };
      window.addEventListener('focus',poll);
      window.setInterval(poll,30000);
    }
    function renderRecordBar(){
      const selectedDate=getSelectedDate();
      const recordText=currentRecordFound
        ? formatRecordStatusLine(currentLastUpdated,currentSavedBy)
        : 'No saved record for this date';
      return `
        <section class="bg-record-bar">
          <label>
            <span class="bg-record-label">Viewing Date</span>
            <div class="bg-record-date-wrap">
              <i class="fa-regular fa-calendar"></i>
              <input type="date" class="bg-record-date" data-bg-record-date value="${esc(selectedDate)}">
            </div>
          </label>
          <div class="bg-record-status">
            <div class="bg-record-status-title">Record Status</div>
            <div class="bg-record-status-text" data-bg-record-status>${esc(recordText)}</div>
          </div>
        </section>`;
    }
    function withTimeout(promise,timeoutMs=12000){
      return Promise.race([
        promise,
        new Promise((_,reject)=>window.setTimeout(
          ()=>reject(new Error('Building & Grounds database request timed out.')),
          timeoutMs
        ))
      ]);
    }
    async function fetchDateRecord(period){
      const role='shared';
      const recordId=[FORM_TYPE,role,period].join(':');
      const params=[
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        `&role=${encodeURIComponent(role)}`,
        `&period=${encodeURIComponent(period)}`,
        `&recordId=${encodeURIComponent(recordId)}`,
        '&fresh=1',
        `&_=${Date.now()}`
      ].join('');

      const getter=
        typeof api!=='undefined'&&typeof api.getSilent==='function'
          ? api.getSilent.bind(api)
          : (
              typeof api!=='undefined'&&typeof api.get==='function'
                ? api.get.bind(api)
                : null
            );

      if(!getter){
        return{
          success:false,
          found:false,
          error:'Building & Grounds database API is unavailable.'
        };
      }

      try{
        return await withTimeout(
          getter('getMaintenanceForm',params),
          12000
        );
      }catch(error){
        return{
          success:false,
          found:false,
          error:error?.message||'Building & Grounds database request failed.'
        };
      }
    }
    function field(path,value,label){return `<span contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label || path)}" data-bg-path="${esc(path)}">${esc(value)}</span>`;}
    const f = key => field('text.'+key,state.text[key],key);
    function update(path,value){
      const parts=path.split('.');let node=state;
      for(const part of parts.slice(0,-1)) node=node[part];
      node[parts.at(-1)]=value;
    }
    function activeBuildingRows(groupIndex){
      return (state.groups?.[groupIndex]?.rows||[])
        .map((row,index)=>({row,index}))
        .filter(({row})=>row && row.__deleted!==true);
    }
    function getNextBuildingRowId(groupIndex){
      const prefix=`building_${BUILDING_SECTIONS[groupIndex]}_`;
      let max=0;
      [newDefaults(),state].forEach(value=>{
        (value.groups?.[groupIndex]?.rows||[]).forEach(row=>{
          const id=String(row?.id||'');
          if(id.startsWith(prefix)){
            const number=Number(id.slice(prefix.length));
            if(Number.isInteger(number))max=Math.max(max,number);
          }
        });
      });
      return `${prefix}${String(max+1).padStart(3,'0')}`;
    }
    function createBuildingRow(groupIndex,component,task=''){
      const row={id:getNextBuildingRowId(groupIndex),component:String(component||''),
        task:String(task||''),__deleted:false};
      if(groupIndex===0)row.dailyDates=createDailyGrid();
      if(groupIndex===1)row.weeklyDates=createWeeklyGrid();
      return row;
    }
    function getBuildingStructurePlan(){
      const year=getSelectedYear();
      if(buildingStructureDraft&&buildingStructureDraftYear===year)return buildingStructureDraft;
      buildingStructureDraft=state.groups.map((group,groupIndex)=>({
        article:group.label,groupIndex,rows:group.rows.map(row=>({
          id:String(row.id||''),component:String(row.component||''),task:String(row.task||''),
          __deleted:row.__deleted===true,__deletedAt:String(row.__deletedAt||'')
        }))
      }));
      buildingStructureDraftYear=year;
      return buildingStructureDraft;
    }
    function getBuildingStructureAdapter(){
      return{
        getArticles(plan){return Array.isArray(plan)?plan:[];},
        getArticleLabel(article){return String(article?.article||'').trim();},
        getComponents(article){
          const groups=[],seen=new Map();
          (article?.rows||[]).forEach((row,rowIndex)=>{
            if(!row||row.__deleted===true)return;
            const label=String(row.component||'').trim();
            if(!label)return;
            const key=label.toUpperCase();
            let group=seen.get(key);
            if(!group){
              group={id:String(row.id||''),__buildingComponentGroup:true,name:label,rows:[],
                allRows:article.rows,groupIndex:article.groupIndex};
              seen.set(key,group);groups.push(group);
            }
            group.rows.push({row,rowIndex});
          });
          return groups;
        },
        getComponentLabel(group){return String(group?.name||'').trim();},
        setComponentLabel(group,label){
          const name=String(label||'').trim();
          if(!name||!Array.isArray(group?.rows))return false;
          group.rows.forEach(({row})=>{if(row?.__deleted!==true)row.component=name;});
          group.name=name;return true;
        },
        getSpecifics(group){return[{componentGroup:group,name:'Maintenance Tasks'}];},
        getSpecificLabel(item){return String(item?.name||'Maintenance Tasks');},
        getTasks(item){
          const group=item?.componentGroup||(item?.__buildingComponentGroup?item:null);
          return(group?.rows||[]).filter(({row})=>row&&row.__deleted!==true&&
            String(row.task||'').trim()).map(({row,rowIndex})=>({
              id:String(row.id||''),
              __buildingTaskRow:row,rowIndex,groupIndex:group.groupIndex,
              text:String(row.task||'').trim()
            }));
        },
        getTaskLabel(item){return String(item?.text||'').trim();},
        setTaskLabel(item,label){
          const text=String(label||'').trim();
          if(!text||!item?.__buildingTaskRow)return false;
          item.__buildingTaskRow.task=text;item.text=text;return true;
        },
        addArticle(){return null;},
        addComponent(article,label){
          if(!Array.isArray(article?.rows)||!String(label||'').trim())return null;
          if(article.rows.some(row=>row?.__deleted!==true&&
            String(row.component||'').trim().toUpperCase()===String(label).trim().toUpperCase()))return null;
          const row=createBuildingRow(article.groupIndex,String(label).trim(),'');
          article.rows.push(row);
          return{id:row.id,__buildingComponentGroup:true,name:row.component,
            rows:[{row,rowIndex:article.rows.length-1}],allRows:article.rows,
            groupIndex:article.groupIndex};
        },
        addSpecific(){return null;},
        addTask(item,label){
          const group=item?.componentGroup||(item?.__buildingComponentGroup?item:null);
          if(!Array.isArray(group?.allRows)||!String(label||'').trim())return null;
          const blank=group.rows?.map(entry=>entry.row).find(row=>row?.__deleted!==true&&!String(row.task||'').trim());
          if(blank){blank.task=String(label).trim();return{id:blank.id,__buildingTaskRow:blank,text:blank.task};}
          const row=createBuildingRow(group.groupIndex,group.name,String(label).trim());
          const last=Math.max(-1,...(group.rows||[]).map(entry=>entry.rowIndex));
          group.allRows.splice(last+1,0,row);
          return{id:row.id,__buildingTaskRow:row,text:row.task};
        },
        deleteArticle(){return false;},
        deleteComponent(group){
          if(!Array.isArray(group?.rows))return false;
          if(activeBuildingRows(group.groupIndex).length<=group.rows.length)return false;
          group.rows.forEach(({row})=>{row.__deleted=true;row.__deletedAt=new Date().toISOString();});
          return true;
        },
        deleteSpecific(){return false;},
        deleteTask(item){
          const row=item?.__buildingTaskRow;
          if(!row||activeBuildingRows(item.groupIndex).length<=1)return false;
          row.__deleted=true;row.__deletedAt=new Date().toISOString();return true;
        }
      };
    }
    async function persistBuildingStructure({plan}={}){
      if(!canManageBuildingStructure())throw new Error('Only Admin / IT Personnel may manage Building & Grounds structure.');
      if(buildingStructureSaveInProgress)throw new Error('Another Building & Grounds structure change is still saving.');
      if(typeof api==='undefined'||typeof api.post!=='function')
        throw new Error('Building structure database API is unavailable.');
      const period=getSelectedDate();
      const effectiveYear=Number(period.slice(0,4));
      if(!Number.isInteger(effectiveYear)||effectiveYear<2026)
        throw new Error('Building structures before 2026 cannot be edited.');
      const proposed=Array.isArray(plan)?plan:getBuildingStructurePlan();
      const groups=state.groups.map((group,gi)=>({
        section:BUILDING_SECTIONS[gi],label:String(group.label||''),
        rows:(proposed[gi]?.rows||[]).map(row=>({
          id:String(row.id||''),component:String(row.component||''),task:String(row.task||''),
          __deleted:row.__deleted===true,__deletedAt:String(row.__deletedAt||'')
        }))
      }));
      const expectedRevision=Number(buildingStructureSnapshots.get(effectiveYear)?.revision)||0;
      const savedBy=getCurrentSaverName()||'Admin / IT Focal';
      const structurePeriod=`STRUCTURE-${effectiveYear}`;
      let result;
      buildingStructureSaveInProgress=true;
      buildingStructureLocalWrites++;
      try{
        result=await api.post('saveMaintenanceForm',{
          form_type:FORM_TYPE,formType:FORM_TYPE,form_name:FORM_NAME,formName:FORM_NAME,
          role:'structure',period:structurePeriod,
          recordId:[FORM_TYPE,'structure',structurePeriod].join(':'),
          saved_by:savedBy,savedBy,saved_by_role:window.currentUser?.role||'IT Focal',
          expectedStructureRevision:expectedRevision,
          data:{effectiveYear,plan:groups,__structure_meta:{revision:expectedRevision,
            effectiveYear,savedBy,savedAt:new Date().toISOString()}}
        });
      }catch(error){
        buildingStructureSaveInProgress=false;
        buildingStructureDraft=null;
        await refreshBuildingStructureRecords({force:true,rerender:false}).catch(()=>{});
        throw error;
      }
      buildingStructureSaveInProgress=false;
      if(!result?.success){
        buildingStructureDraft=null;
        await refreshBuildingStructureRecords({force:true,rerender:false}).catch(()=>{});
        throw new Error(result?.message||result?.error||'Building structure save failed.');
      }
      const revision=Number(result.structureRevision)||expectedRevision+1;
      buildingStructureLocalWrites++;
      // An earlier dated-record GET must not commit an old structure after this save.
      loadSequence++;
      buildingStructureSnapshots.set(effectiveYear,{year:effectiveYear,revision,groups});
      buildingStructureSignature=JSON.stringify([...buildingStructureSnapshots].sort((a,b)=>a[0]-b[0]));
      buildingStructureReady=true;buildingStructureLastChecked=Date.now();
      buildingStructureDraft=null;
      applyEffectiveBuildingStructure(state,period);
      window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
        detail:{planId:'building_grounds_pm',formType:FORM_TYPE,
          effectiveYear,revision,source:'building-structure-save'}
      }));
      window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
        detail:{formType:FORM_TYPE,period,source:'building-grounds-structure-save'}
      }));
      return result;
    }
    function registerBuildingStructureManager(){
      const manager=window.nonITMaintenanceStructureManager;
      if(!manager)return false;
      if(manager.hasPlan?.('building_grounds_pm'))return true;
      manager.registerPlan({
        id:'building_grounds_pm',label:'Building & Grounds Preventive Maintenance',
        getPlan:getBuildingStructurePlan,getMode:()=>canManageBuildingStructure()?'admin':'user',
        canManage:canManageBuildingStructure,
        supportedTypes:['general','task'],
        hierarchyLevels:['article','general','task'],taskParentType:'general',
        adapter:getBuildingStructureAdapter(),persistStructure:persistBuildingStructure,
        rerender:()=>{if(root){render();fitScreenForm();}return true;}
      });
      return true;
    }
    function getBuildingPosition(groupIndex,rowIndex){
      const article=getBuildingStructurePlan()[groupIndex];
      const adapter=getBuildingStructureAdapter();
      const components=adapter.getComponents(article);
      const componentIndex=components.findIndex(group=>
        group.rows.some(item=>item.rowIndex===rowIndex));
      if(componentIndex<0)return null;
      const taskIndex=adapter.getTasks(components[componentIndex])
        .findIndex(item=>item.rowIndex===rowIndex);
      return{articleIndex:groupIndex,componentIndex,specificIndex:-1,taskIndex};
    }
    function renderBuildingComponentActions(groupIndex,rowIndex){
      if(Number(getSelectedYear())<2026||!buildingStructureReady)return'';
      const rows=activeBuildingRows(groupIndex);
      const current=rows.find(item=>item.index===rowIndex)?.row;
      if(!current)return'';
      const first=rows.find(item=>String(item.row.component||'').trim().toUpperCase()===
        String(current.component||'').trim().toUpperCase());
      if(first?.index!==rowIndex)return'';
      const position=getBuildingPosition(groupIndex,rowIndex);
      const manager=window.nonITMaintenanceStructureManager;
      return `<span class="bg-component-actions" data-bg-general-id="${esc(current.id)}">
        ${canManageBuildingStructure()&&position?manager.renderInlineComponentActions('building_grounds_pm',
          {articleIndex:groupIndex,componentIndex:position.componentIndex},
          {compact:true,showAddGeneral:true,showAddTask:true}):''}
      </span>`;
    }
    function renderBuildingTaskLabel(row){
      return String(row.task||'').trim()
        ?esc(row.task)
        :'<em class="bg-empty-task-hint">No task yet — use + Task to add one.</em>';
    }
    function buildingTaskControls(groupIndex,rowIndex){
      if(Number(getSelectedYear())<2026)return'';
      if(Number(getSelectedYear())>=2026){
        if(!canManageBuildingStructure())return'';
        const position=getBuildingPosition(groupIndex,rowIndex);
        return position&&position.taskIndex>=0
          ?window.nonITMaintenanceStructureManager.renderInlineTaskActions('building_grounds_pm',position)
          :'';
      }
      if(structureMode!=='admin'||!buildingStructureReady)return '';
      return `<span class="bg-structure-controls bg-structure-wrap" data-bg-struct-group="${groupIndex}" data-bg-struct-row="${rowIndex}">
        <button type="button" class="bg-structure-toggle" data-bg-struct-action="toggle" aria-label="Show task actions" aria-expanded="false" aria-controls="bg-structure-menu-${groupIndex}-${rowIndex}">•••</button>
        <span class="bg-structure-menu" id="bg-structure-menu-${groupIndex}-${rowIndex}" hidden>
          <button type="button" data-bg-struct-action="edit" title="Edit task">✎</button>
          <button type="button" data-bg-struct-action="add">+ Task</button>
          <button type="button" data-bg-struct-action="delete" title="Delete task">✕</button>
        </span>
      </span>`;
    }
    function closeBuildingTaskMenus(){
      document.querySelectorAll('#bg-editor .bg-structure-wrap.is-open').forEach(wrap=>{
        wrap.classList.remove('is-open');
        const menu=wrap.querySelector('.bg-structure-menu');
        if(menu)menu.hidden=true;
        const toggle=wrap.querySelector('.bg-structure-toggle');
        if(toggle){
          toggle.setAttribute('aria-expanded','false');
          toggle.setAttribute('aria-label','Show task actions');
        }
      });
    }
    function bindBuildingTaskDisclosures(){
      if(buildingTaskDisclosuresBound)return;
      document.addEventListener('click',event=>{
        if(!event.target.closest?.('#bg-editor .bg-structure-wrap'))closeBuildingTaskMenus();
      });
      document.addEventListener('keydown',event=>{
        if(event.key!=='Escape')return;
        const opened=document.querySelector('#bg-editor .bg-structure-wrap.is-open');
        if(!opened)return;
        const toggle=opened.querySelector('.bg-structure-toggle');
        closeBuildingTaskMenus();
        toggle?.focus();
      });
      buildingTaskDisclosuresBound=true;
    }
    async function modifyBuildingTask(action,groupIndex,rowIndex){
      if(structureMode!=='admin'||!buildingStructureReady)return;
      const group=state.groups?.[groupIndex];
      const row=group?.rows?.[rowIndex];
      if(!group||!row)return;
      const before=JSON.parse(JSON.stringify(state));
      if(action==='delete'){
        if(activeBuildingRows(groupIndex).length<=1){window.alert('At least one active task per frequency is required.');return;}
        if(!window.confirm('Remove this maintenance task from the current structure?'))return;
        row.__deleted=true;
      }else if(action==='add'||action==='edit'){
        const component=String(window.prompt('Component:',action==='edit'?row.component:'')||'').trim();
        if(!component)return;
        const task=String(window.prompt('Maintenance task:',action==='edit'?row.task:'')||'').trim();
        if(!task)return;
        if(action==='edit'){
          row.component=component;
          row.task=task;
        }else{
          const next=createBuildingRow(groupIndex,component,task);
          const sameComponent=activeBuildingRows(groupIndex)
            .filter(entry=>String(entry.row.component||'').trim().toUpperCase()===component.toUpperCase())
            .map(entry=>entry.index);
          const insertAfter=sameComponent.length?Math.max(...sameComponent):rowIndex;
          group.rows.splice(insertAfter+1,0,next);
        }
      }else return;
      render();
      fitScreenForm();
      if(status)status.textContent='Saving structure changes...';
      try{
        await persistBuildingStructure();
        if(status)status.textContent='Structure saved to Building & Grounds database.';
      }catch(error){
        state=before;
        render();fitScreenForm();
        if(status)status.textContent=error?.message||'Structure save failed.';
      }
    }
    function handleBuildingStructureClick(button){
      const action=button.dataset.bgStructAction;
      if(!action)return false;
      if(structureMode!=='admin')return true;
      const wrap=button.closest('[data-bg-struct-group][data-bg-struct-row]');
      if(!wrap)return true;
      if(action==='toggle'){
        const wasOpen=wrap.classList.contains('is-open');
        closeBuildingTaskMenus();
        if(!wasOpen){
          wrap.classList.add('is-open');
          const menu=wrap.querySelector('.bg-structure-menu');
          if(menu)menu.hidden=false;
          button.setAttribute('aria-expanded','true');
          button.setAttribute('aria-label','Hide task actions');
        }
      }else{
        closeBuildingTaskMenus();
        modifyBuildingTask(action,Number(wrap.dataset.bgStructGroup),Number(wrap.dataset.bgStructRow));
      }
      return true;
    }
    function render(){
      const managerButtons=document.querySelector('#building-grounds-view [data-bg-structure-manager-buttons]');
      if(managerButtons){
        const manager=window.nonITMaintenanceStructureManager;
        managerButtons.innerHTML=canManageBuildingStructure()&&manager
          ?manager.renderButtons('building_grounds_pm'):'';
      }
      const labelRows=activeBuildingRows;
      const monthName=m=>esc(state.text['month'+m]||months[m]);
      const header=(name,cols)=>`<thead><tr><th colspan="${cols}" style="padding:9px;text-align:left;background:#edf2f7">${name}</th></tr></thead>`;
      // Compact daily view: one selected month, 5 week bands x 7 days.
      // Keep Component and Task in distinct cells; status data paths are unchanged.
      const dailyMonth=Math.min(11,Math.max(0,Number(activeDailyMonth)||0));
      const dailyRows=labelRows(0);
      const dailyComponentGroups=[];
      const dailyGroupByName=new Map();
      dailyRows.forEach(entry=>{
        const key=String(entry.row.component||'').trim().toUpperCase();
        let group=dailyGroupByName.get(key);
        if(!group){
          group=[];
          dailyGroupByName.set(key,group);
          dailyComponentGroups.push(group);
        }
        group.push(entry);
      });
      const calendarYear=Number(getSelectedYear());
      const dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
      const dailyBody=Array.from({length:5},(_,w)=>dailyComponentGroups.map((group,componentIndex)=>group.map(({row,index:ri},taskIndex)=>{
        const cells=Array.from({length:7},(_,offset)=>{
          const day=w*7+offset+1;
          const dt=new Date(calendarYear,dailyMonth,day);
          const exists=dt.getFullYear()===calendarYear&&dt.getMonth()===dailyMonth&&dt.getDate()===day;
          const weekday=exists?dayNames[dt.getDay()]:'';
          if(!exists)return `<td class="bg-disabled" title="Outside this month">—</td>`;
          if(!String(row.task||'').trim())return `<td class="bg-disabled" title="Add a Task before monitoring this General component">—</td>`;
          if(!isWorkingDay(dailyMonth,day))return `<td class="bg-disabled" title="${weekday}, ${day}: non-working day"><span class="bg-day-caption">${day} · ${weekday}</span>—</td>`;
          return `<td class="bg-daily-day-cell" title="${monthName(dailyMonth)} ${day}, ${calendarYear} · ${weekday}"><span class="bg-day-caption">${day} · ${weekday}</span>${renderStatusCell(0,dailyMonth,row.dailyDates?.[dailyMonth]?.[day-1]||'',ri,day-1)}</td>`;
        }).join('');
        const weekCell=componentIndex===0&&taskIndex===0
          ?`<th class="bg-week-label" rowspan="${dailyRows.length}">W${w+1}</th>`:'';
        const componentCell=taskIndex===0?`<td class="bg-daily-component" rowspan="${group.length}"><div class="bg-structure-cell-content"><span class="bg-component-text">${esc(row.component)}</span>${w===0?renderBuildingComponentActions(0,ri):''}</div></td>`:'';
        const taskCell=`<td class="bg-daily-task"><div class="bg-structure-cell-content"><span class="bg-task-text">${renderBuildingTaskLabel(row)}</span>${w===0?buildingTaskControls(0,ri):''}</div></td>`;
        return `<tr>${weekCell}${componentCell}${taskCell}${cells}</tr>`;
      }).join('')).join('')).join('');
      const dailyTable=`<section class="bg-daily-section" data-bg-daily-section>
        <div class="bg-daily-toolbar"><div><strong>FREQUENCY – DAILY</strong><p>One month at a time · Monday–Thursday only · Friday–Sunday locked</p></div>
          <label>Month <select data-bg-daily-month aria-label="Select daily checklist month">${months.map((_,m)=>`<option value="${m}" ${m===dailyMonth?'selected':''}>${monthName(m)} ${calendarYear}</option>`).join('')}</select></label></div>
        <table class="bg-detailed-table bg-compact-daily-table" data-bg-daily-table>
          <colgroup><col style="width:42px"><col style="width:190px"><col style="width:220px">${Array.from({length:7},()=>'<col>').join('')}</colgroup>
          <thead><tr><th>Week</th><th>Component</th><th>Task</th><th>Day 1</th><th>Day 2</th><th>Day 3</th><th>Day 4</th><th>Day 5</th><th>Day 6</th><th>Day 7</th></tr></thead>
          <tbody>${dailyBody}</tbody></table>
        <p class="bg-daily-hint">Day 1–7 = W1, 8–14 = W2, 15–21 = W3, 22–28 = W4, 29–end = W5. Each date shows its calendar day and weekday.</p>
      </section>`;
      const weeklyTable=labelRows(1).map(({row,index:ri})=>{
        const hasTask=!!String(row.task||'').trim();
        const weeklyComponentCell=`<td class="bg-weekly-component-cell" rowspan="${hasTask?5:1}"><div class="bg-structure-cell-content"><span class="bg-component-text">${esc(row.component)}</span>${renderBuildingComponentActions(1,ri)}</div></td>`;
        const weeklyTaskCell=`<td class="bg-weekly-task-cell" rowspan="${hasTask?5:1}"><div class="bg-structure-cell-content"><span class="bg-task-text">${renderBuildingTaskLabel(row)}</span>${buildingTaskControls(1,ri)}</div></td>`;
        const body=hasTask?Array.from({length:5},(_,w)=>`<tr>${w===0?weeklyComponentCell+weeklyTaskCell:''}<th>W${w+1}</th>${Array.from({length:12},(_,m)=>w>=weeksInMonth(m)?'<td class="bg-disabled">—</td>':`<td>${renderStatusCell(1,m,row.weeklyDates?.[m]?.[w]||'',ri,w)}</td>`).join('')}</tr>`).join('')
          :`<tr class="bg-empty-general-row">${weeklyComponentCell}${weeklyTaskCell}<td colspan="13">No task yet — use + Task to add one.</td></tr>`;
        const weeklyColumns=`<colgroup><col class="bg-weekly-component-col"><col class="bg-weekly-task-col"><col class="bg-weekly-week-col">${months.map(()=>'<col>').join('')}</colgroup>`;
        return `<table class="bg-detailed-table" data-bg-weekly-table data-row-index="${ri}">${weeklyColumns}<thead><tr><th colspan="15" style="padding:9px;text-align:left;background:#edf2f7">FREQUENCY – WEEKLY</th></tr><tr><th>Component</th><th>Task</th><th>Week / Month</th>${months.map((_,m)=>`<th>${monthName(m)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
      }).join('');
      const monthlyRows=labelRows(2).map(({row,index:ri},visibleIndex)=>`<tr><td>${Number(getSelectedYear())>=2026
        ?`<div class="bg-structure-cell-content"><span class="bg-component-text">${esc(row.component)}</span>${renderBuildingComponentActions(2,ri)}</div>`
        :field(`groups.2.rows.${ri}.component`,row.component,'Component')}</td><td>${Number(getSelectedYear())>=2026
        ?`<div class="bg-structure-cell-content"><span class="bg-task-text">${renderBuildingTaskLabel(row)}</span>${buildingTaskControls(2,ri)}</div>`
        :field(`groups.2.rows.${ri}.task`,row.task,'Task')}</td>${visibleIndex===0?state.groups[2].dates.map((v,m)=>`<td rowspan="${labelRows(2).length}">${renderStatusCell(2,m,v)}</td>`).join(''):''}</tr>`).join('');
      const monthlyTable=`<table class="bg-detailed-table" data-bg-monthly-table>${header('FREQUENCY – MONTHLY',14)}<thead><tr><th>Component</th><th>Task</th>${months.map((_,m)=>`<th>${monthName(m)}</th>`).join('')}</tr></thead><tbody>${monthlyRows}</tbody></table>`;
      root.innerHTML=`<div class="bg-heading">${f('country')}${f('agency')}${f('office')}${f('address')}<div class="bg-title">${f('title')}</div><div class="bg-year">${f('yearLabel')}${f('year')}</div></div><div class="bg-form-legend">Daily: Monday–Thursday only; Friday–Sunday and invalid calendar dates are disabled. Weekly: W1 (1–7), W2 (8–14), W3 (15–21), W4 (22–28), W5 (29–end). Existing month-only history is preserved separately.</div>${dailyTable}${weeklyTable}${monthlyTable}<div class="bg-signatures">
        <div>
          ${f('preparedLabel')}
          <div class="bg-sign-name">${field('text.preparedName',state.text.preparedName,'Prepared By name')}</div>
          <div class="bg-sign-role">${field('text.preparedRole',state.text.preparedRole,'Prepared By designation')}</div>
        </div>
        <div>
          ${f('approvedLabel')}
          <div class="bg-sign-name">${field('text.approvedName',state.text.approvedName,'Approved By name')}</div>
          <div class="bg-sign-role">${field('text.approvedRole',state.text.approvedRole,'Approved By designation')}</div>
        </div>
      </div>`;
    }
    function fitScreenForm(){
      const host=document.querySelector('[data-bg-fit-host]');
      const sheet=document.querySelector('[data-bg-fit-sheet]');
      const table=sheet?.querySelector('table');
      if(!host||!sheet||!table)return;
      sheet.style.zoom='1';
      sheet.style.width='100%';
      const availableWidth=Math.max(320,host.clientWidth-2);
      const naturalWidth=Math.max(table.scrollWidth,sheet.scrollWidth,1);
      let scale=Math.min(1,availableWidth/naturalWidth);
      if(window.innerWidth>=900){
        scale=Math.max(scale,0.72);
      }else{
        scale=1;
      }
      sheet.style.zoom=String(scale);
      sheet.style.width=scale<1?`${100/scale}%`:'100%';
    }
    function bindScreenFit(){
      if(window.__buildingGroundsFitHandler){
        window.removeEventListener('resize',window.__buildingGroundsFitHandler);
      }
      window.__buildingGroundsFitHandler=()=>{
        window.requestAnimationFrame(()=>fitScreenForm());
      };
      window.addEventListener('resize',window.__buildingGroundsFitHandler);
    }
    function isValidState(value){
      return Boolean(value?.text && Array.isArray(value.groups) && value.groups.length===3 && value.groups.every(group=>
        Array.isArray(group.dates) && group.dates.length===12 && Array.isArray(group.rows) && group.rows.length &&
        group.rows.every(row=>row && typeof row.component==='string' && typeof row.task==='string')
      ));
    }
    async function load(date=getSelectedDate()){
      const period=String(date||'').trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(period))return 'Invalid record date.';
      saveSelectedDate(period);
      const sequence=++loadSequence;
      let message='No saved record for this date.';
      let loadedState=null;
      let found=false;
      let lastUpdated='';
      let savedBy='';
      let loadError='';
      try{
        const [result]=await Promise.all([
          fetchDateRecord(period),
          refreshBuildingStructureRecords({force:true,rerender:false}).catch(error=>{
            console.warn('[Building & Grounds] Master structure refresh deferred:',error);
          })
        ]);
        if(sequence!==loadSequence)return 'Superseded by a newer request.';
        if(result?.success&&result?.found&&result?.data&&typeof result.data==='object'){
          const candidate=result.data.data&&typeof result.data.data==='object'&&!Array.isArray(result.data.data)
            ? result.data.data
            : result.data;
          if(isValidState(candidate)){
            loadedState=candidate;
            found=true;
            lastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||'';
            savedBy=getSavedByFromRecord(result,loadedState);
          }
        }else if(result?.success&&!result?.found){
          removeCachedRecord(period);
        }else{
          loadError=result?.error||result?.message||'The database did not return a valid Building & Grounds response.';
        }
      }catch(error){
        console.error('Building & Grounds database load failed:',error);
        loadError=error?.message||'Unable to load Building & Grounds from the database.';
      }
      if(!loadedState&&loadError){
        state=newDefaults();
        state.text.year=getSelectedYear();
      }
      if(loadedState){
        state=applyEffectiveBuildingStructure(normalizeLoadedState(loadedState)||newDefaults(),period);
        state.text.year=getSelectedYear();
        setCachedRecord(period,state,lastUpdated,savedBy);
      }else{
        state=newDefaults();
        state.text.year=getSelectedYear();
        applyEffectiveBuildingStructure(state,period);
      }
      currentRecordFound=found;
      currentLastUpdated=lastUpdated;
      currentSavedBy=savedBy;
      if(found){
        message=formatRecordStatusLine(lastUpdated,savedBy);
      }else if(loadError){
        message='Database unavailable. No record was loaded.';
      }
      buildingStructureDraft=null;
      saved=JSON.stringify(state);
      return message;
    }
    function printForm(){
      if(!root){
        alert('Building & Grounds Preventive Maintenance Schedule is not available for printing.');
        return;
      }
      const printWindow=window.open('','_blank','width=1500,height=900');
      if(!printWindow){
        alert('Please allow pop-ups so the A4 portrait print preview can open.');
        return;
      }
      const clone=root.cloneNode(true);
      window.maintenanceProgress?.restorePrintLayout(clone);
      clone.style.zoom='1';
      clone.style.width='100%';
      clone.removeAttribute('data-bg-fit-sheet');
      clone.querySelectorAll('.bg-structure-controls,.nmsm-inline-structure-actions,.bg-component-actions').forEach(element=>element.remove());
      // Convert all editable fields to ordinary text in the print copy.
      clone.querySelectorAll('[contenteditable]').forEach(el=>{
        el.removeAttribute('contenteditable');
        el.removeAttribute('role');
        el.removeAttribute('aria-multiline');
        el.removeAttribute('data-bg-path');
      });
      const styles=`
        *{box-sizing:border-box}
        html,body{
          margin:0;
          padding:0;
          width:100%;
          background:#fff;
          color:#000;
          font-family:Arial,Helvetica,sans-serif;
          -webkit-print-color-adjust:exact;
          print-color-adjust:exact;
        }
        .bg-print-sheet{
          width:245mm;
          max-width:245mm;
          margin:0 auto;
          padding-top:3mm;
        }
        .bg-paper{
          width:100%!important;
          min-width:0!important;
          max-width:none!important;
          margin:0!important;
          padding:0!important;
          border:0!important;
          background:#fff!important;
          color:#000!important;
        }
        .bg-heading{
          text-align:center!important;
          line-height:1.18!important;
          margin-bottom:4mm!important;
        }
        .bg-heading>span{
          display:block!important;
          margin:0.3px 0!important;
          font-size:7.5px!important;
        }
        .bg-title{
          margin-top:2.5mm!important;
          font-size:11px!important;
          font-weight:700!important;
        }
        .bg-year{
          display:flex!important;
          justify-content:center!important;
          align-items:center!important;
          gap:2mm!important;
          margin:1.5mm 0 3mm!important;
          font-size:8px!important;
          font-weight:700!important;
        }
        table{
          width:100%!important;
          table-layout:fixed!important;
          border-collapse:collapse!important;
          font-size:7.2px!important;
          line-height:1.12!important;
        }
        th,td{
          border:0.7px solid #000!important;
          padding:1.4px 1.8px!important;
          text-align:center!important;
          vertical-align:middle!important;
          color:#000!important;
          background:#fff!important;
          overflow-wrap:break-word!important;
          word-break:normal!important;
        }
        th{
          font-size:6.6px!important;
          font-weight:700!important;
          background:#f2f2f2!important;
        }
        col.article{width:18mm!important}
        col.component{width:30mm!important}
        col.task{width:38mm!important}
        col.bg-weekly-component-col{width:30mm!important}
        col.bg-weekly-task-col{width:38mm!important}
        col.bg-weekly-week-col{width:16mm!important}
        td.bg-date{
          height:18mm!important;
          font-size:6.5px!important;
          line-height:1.15!important;
        }
        [contenteditable], [data-bg-path]{
          display:block!important;
          min-height:0!important;
          padding:0!important;
          outline:0!important;
          box-shadow:none!important;
          background:transparent!important;
          white-space:normal!important;
          overflow-wrap:break-word!important;
        }
        .bg-status-cell{
          width:100%!important;height:18mm!important;min-height:18mm!important;
          display:flex!important;align-items:center!important;justify-content:center!important;
          background:transparent!important;box-shadow:none!important
        }
        .bg-status-value{display:none!important}
        .bg-status-symbol,.bg-status-symbol.is-x{
          color:#000!important;font-size:11px!important;line-height:1!important;font-weight:700!important
        }
        .bg-signatures{
          width:100%!important;
          display:grid!important;
          grid-template-columns:1fr 1fr!important;
          gap:32mm!important;
          margin:8mm auto 0!important;
          padding:0 10mm!important;
          text-align:center!important;
          font-size:7.5px!important;
          break-inside:avoid!important;
          page-break-inside:avoid!important;
        }
        .bg-signatures>div{
          text-align:center!important;
        }
        .bg-sign-name{
          margin-top:6mm!important;
          font-size:8.5px!important;
          font-weight:700!important;
        }
        .bg-sign-role{
          margin-top:2mm!important;
          font-size:7.5px!important;
          font-style:italic!important;
          font-weight:400!important;
          text-align:center!important;
        }
      `;
      window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'bg-print-sheet');
    }
    function scheduleAutoSave(){
      const period=getSelectedDate();
      const queuedState = JSON.parse(JSON.stringify(state));


      api.scheduleMaintenanceAutosave(FORM_TYPE, period, async()=>{
          const state = queuedState;

        const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
        const savedAt=new Date().toISOString();

        state.text.year=period.slice(0, 4);
        state.savedBy=savedBy;
        state.savedAt=savedAt;
        state.__record_meta={
          ...(state.__record_meta&&typeof state.__record_meta==='object'?state.__record_meta:{}),
          savedBy,
          savedAt
        };

        try{
          if(typeof api==='undefined'||typeof api.post!=='function'){
            throw new Error('Building & Grounds database API is unavailable.');
          }

          const result=await api.post('saveMaintenanceForm',{
            form_type:FORM_TYPE,
            formType:FORM_TYPE,
            form_name:FORM_NAME,
            formName:FORM_NAME,
            role:'shared',
            period,
            recordId:[FORM_TYPE,'shared',period].join(':'),
            saved_by:savedBy,
            savedBy,
            editBasis: getCachedRecord(period)?.data,
            maintenanceEditSource: 'editor',
            data:state
          });

          if(!result?.success){
            throw new Error(result?.error||result?.message||'Building & Grounds autosave failed.');
          }

          if (period !== getSelectedDate() || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
              setCachedRecord(period, state, result.lastUpdated, savedBy);
              return;
          }
          currentRecordFound=true;
          currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||savedAt;
          currentSavedBy=getSavedByFromRecord(result,state)||savedBy;

          state.savedBy=currentSavedBy;
          state.savedAt=currentLastUpdated;
          state.__record_meta={
            ...(state.__record_meta||{}),
            savedBy:currentSavedBy,
            savedAt:currentLastUpdated
          };

          setCachedRecord(period,state,currentLastUpdated,currentSavedBy);
          saved=JSON.stringify(state);

          const recordStatus=document.querySelector('[data-bg-record-status]');
          if(recordStatus){
            recordStatus.classList.remove('is-error');
            recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
          }
          if(status)status.textContent='Saved automatically to Building & Grounds database.';

          window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
            detail:{
              formType:FORM_TYPE,
              period,
              source:'building-grounds-dedicated-sheet-autosave'
            }
          }));
        }catch(error){
          console.error('Building & Grounds dedicated-sheet autosave failed:',error);
          if(status)status.textContent=error?.message||'Autosave failed';
        }
      },500);

      return{
        success:true,
        scheduled:true,
        mode:'direct-api-dedicated-sheet',
        delayMs:500
      };
    }
    async function save(){
      const button=editor?.querySelector('[data-save]');
      if(button){
        button.disabled=true;
        button.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i>Saving...';
      }

      const period=getSelectedDate();
      const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
      const saveStartedAt=new Date().toISOString();

      state.text.year=getSelectedYear();
      state.savedBy=savedBy;
      state.savedAt=saveStartedAt;
      state.__record_meta={
        ...(state.__record_meta&&typeof state.__record_meta==='object'?state.__record_meta:{}),
        savedBy,
        savedAt:saveStartedAt
      };

      let result={
        success:false,
        synced:false,
        error:'Building & Grounds database API is unavailable.'
      };

      try{
        if(typeof api==='undefined'||typeof api.post!=='function'){
          throw new Error(result.error);
        }

        result=await api.post('saveMaintenanceForm',{
          form_type:FORM_TYPE,
          formType:FORM_TYPE,
          form_name:FORM_NAME,
          formName:FORM_NAME,
          role:'shared',
          period,
          recordId:[FORM_TYPE,'shared',period].join(':'),
          saved_by:savedBy,
          savedBy,
          editBasis: getCachedRecord(period)?.data,
          maintenanceEditSource: 'editor',
          data:state
        });

        if(!result?.success){
          throw new Error(result?.error||result?.message||'Building & Grounds database save failed.');
        }

        currentRecordFound=true;
        currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||saveStartedAt;
        currentSavedBy=getSavedByFromRecord(result,state)||savedBy;

        state.savedBy=currentSavedBy;
        state.savedAt=currentLastUpdated;
        state.__record_meta={
          ...(state.__record_meta||{}),
          savedBy:currentSavedBy,
          savedAt:currentLastUpdated
        };

        setCachedRecord(period,state,currentLastUpdated,currentSavedBy);
        saved=JSON.stringify(state);

        const recordStatus=document.querySelector('[data-bg-record-status]');
        if(recordStatus){
          recordStatus.classList.remove('is-error');
          recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
        }

        if(status)status.textContent='Saved to Building & Grounds database.';
        if(button)button.innerHTML='<i class="fa-solid fa-check"></i>Saved to Database';
window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
          detail:{
            formType:FORM_TYPE,
            period,
            source:'building-grounds-dedicated-sheet-save'
          }
        }));
      }catch(error){
        result={
          success:false,
          synced:false,
          error:error?.message||'Building & Grounds database save failed.'
        };
        if(status)status.textContent=result.error;
        if(button)button.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i>Save Failed';
      }

      window.setTimeout(()=>{
        if(button?.isConnected){
          button.disabled=false;
          button.innerHTML='Save Building & Grounds Form';
        }
      },1800);

      return result;
    }
    function createFallbackSelect(){
      const select=document.createElement('select');
      select.setAttribute('aria-label','Maintenance plan');
      select.innerHTML='<option value="weekly-it-monitoring">Weekly IT Monitoring</option>';
      return select;
    }

    function ensureStyles(){
      if(!document.getElementById('building-grounds-schedule-styles')){
        const style=document.createElement('style');
        style.id='building-grounds-schedule-styles';
        style.textContent=css;
        document.head.appendChild(style);
      }
      bindBuildingTaskDisclosures();
    }

    function renderForm(){
      ensureStyles();
      return `<div id="building-grounds-view" data-building-grounds-native="true">
        ${renderRecordBar()}
        <section class="bg-guide-grid">
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-pen-to-square"></i></div>
            <strong>Editable Schedule</strong>
            <span>Headings, tasks and signatory fields remain editable. Maintenance cells use blank → ✓ → X → blank.</span>
          </div>
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-calendar-days"></i></div>
            <strong>Daily · Weekly · Monthly</strong>
            <span>Daily, Weekly and Monthly monitoring groups remain available across all twelve month columns.</span>
          </div>
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
            <strong>Dedicated Database Record</strong>
            <span>Each maintenance status change autosaves directly to the Building_Grounds_Monitoring worksheet.</span>
          </div>
        </section>
        <section id="bg-editor">
          <div class="bg-editor-toolbar no-print">
            <div>
              <strong>Building & Grounds Worksheet</strong>
              <span>Automatically fits the desktop workspace. Smaller screens may scroll horizontally.</span>
            </div>
            <div class="bg-toolbar-label"><i class="fa-solid fa-table-columns"></i> Dedicated maintenance form</div>
            <div data-bg-structure-manager-buttons class="no-print"></div>
          </div>
          <div class="bg-scroll" data-bg-fit-host>
            <div class="bg-paper" data-bg-fit-sheet></div>
          </div>
          <div class="bg-actions">
            <span class="bg-status" role="status" aria-live="polite"></span>
            <button type="button" class="bg-print-button" data-print><i class="fa-solid fa-print"></i>Print A4</button>
          </div>
        </section>
      </div>`;
    }

    function bindNativeView(view){
      if(!view||view.dataset.bgBound==='true')return;
      view.dataset.bgBound='true';

      editor=view.querySelector('#bg-editor');
      root=editor?.querySelector('.bg-paper')||null;
      status=editor?.querySelector('[role=status]')||null;
      if(!editor||!root)return;

      const recordDateInput=view.querySelector('[data-bg-record-date]');
      if(recordDateInput){
        recordDateInput.addEventListener('change',async event=>{
          const recordStatus=view.querySelector('[data-bg-record-status]');
          if(recordStatus){
            recordStatus.classList.remove('is-error');
            recordStatus.textContent='Loading record from database...';
          }
          activeDailyMonth=Number(String(event.target.value).slice(5,7))-1;
          const loadMessage=await load(event.target.value);
          render();
          bindScreenFit();
          fitScreenForm();
          const refreshedStatus=view.querySelector('[data-bg-record-status]');
          if(refreshedStatus){
            refreshedStatus.textContent=loadMessage;
            refreshedStatus.classList.toggle('is-error',/^Database unavailable/i.test(loadMessage));
          }
          if(status){
            status.textContent=currentRecordFound
              ? 'Loaded saved Building & Grounds record.'
              : 'No saved record for this date.';
          }
        });
      }

      root.addEventListener('input',event=>{
        const target=event.target.closest('[data-bg-path]');
        if(!target)return;
        update(target.dataset.bgPath,target.innerText);
        root.querySelectorAll('[data-bg-path]').forEach(el=>{
          if(el!==target&&el.dataset.bgPath===target.dataset.bgPath)el.textContent=target.innerText;
        });
        if(status)status.textContent='Unsaved changes';
        scheduleAutoSave();
      });

      root.addEventListener('change',event=>{
        const picker=event.target.closest('[data-bg-daily-month]');
        if(!picker)return;
        activeDailyMonth=Math.min(11,Math.max(0,Number(picker.value)));
        render();
        fitScreenForm();
      });

      root.addEventListener('click',event=>{
        const cell=event.target.closest('[data-bg-status-cell]');
        if(!cell)return;
        cycleStatus(cell);
      });

      root.addEventListener('paste',event=>{
        const target=event.target.closest('[data-bg-path]');
        if(!target)return;
        event.preventDefault();
        const selection=window.getSelection();
        if(!selection.rangeCount)return;
        const range=selection.getRangeAt(0);
        range.deleteContents();
        const text=document.createTextNode(event.clipboardData.getData('text/plain'));
        range.insertNode(text);
        range.setStartAfter(text);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        target.dispatchEvent(new Event('input',{bubbles:true}));
      });

      editor.addEventListener('click',event=>{
        const button=event.target.closest('button');
        if(!button)return;
        if(handleBuildingStructureClick(button))return;
        if(button.hasAttribute('data-save'))void save();
        if(button.hasAttribute('data-print'))printForm();
      });
    }

    async function initialize(mode='admin'){
      structureMode=mode==='user'?'user':'admin';
      ensureStyles();
      const host=
        mode==='user'
          ? document.getElementById('user-maintenance-mount-point')
          : document.getElementById('maintenance-form-display');

      if(!host)return false;

      let view=host.querySelector('#building-grounds-view');
      if(!view){
        host.innerHTML=renderForm();
        view=host.querySelector('#building-grounds-view');
      }

      bindNativeView(view);

      const message=await load(getSelectedDate());
      registerBuildingStructureManager();

      if(root){
        render();
        bindScreenFit();
        fitScreenForm();
      }

      const recordStatus=view?.querySelector('[data-bg-record-status]');
      if(recordStatus){
        recordStatus.textContent=message;
        recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
      }

      if(status){
        status.textContent=currentRecordFound
          ? 'Loaded saved Building & Grounds record.'
          : (message.startsWith('Database unavailable')?message:'No saved record for this date.');
      }

      return true;
    }

    async function refreshCurrentDateFromDatabase(){
      const period=getSelectedDate();
      const message=await load(period);
      if(root){
        render();
        fitScreenForm();
      }
      const recordStatus=document.querySelector('#building-grounds-view [data-bg-record-status]');
      if(recordStatus){
        recordStatus.textContent=message;
        recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
      }
      return message;
    }

    async function open(sourceSelect){
      structureMode=['admin','administrator','super admin','superadmin','it focal','it personnel']
        .includes(String(window.currentUser?.role||'').trim().toLowerCase())?'admin':'user';
      const existing=document.getElementById('building-grounds-view');
      if(existing){existing.scrollIntoView({behavior:'smooth',block:'start'});return;}
      ensureStyles();
      const message=await load();
      registerBuildingStructureManager();
      const liveSelect=sourceSelect instanceof HTMLSelectElement
        ? sourceSelect
        : [...document.querySelectorAll('#app-content select')].find(isMaintenancePlanDropdown);
      // Move the live dropdown into the inline view so its existing application
      // event handlers continue to work for every other maintenance module.
      const select=liveSelect||createFallbackSelect();
      installDropdownOption(select);
      select.value=PLAN_OPTION_VALUE;
      let content=document.getElementById('app-content');
      if(!content){content=document.createElement('main');content.id='app-content';document.body.appendChild(content);}
      content.replaceChildren();
      const view=document.createElement('div');view.id='building-grounds-view';
      view.innerHTML=`
        <section class="bg-plan-selector">
          <div class="bg-plan-selector-copy">
            <div class="bg-plan-selector-eyebrow"><i class="fa-solid fa-building"></i> Facilities Maintenance</div>
            <h2>Building & Grounds Preventive Maintenance</h2>
            <p>Manage the daily, weekly and monthly preventive maintenance schedule for building facilities and grounds.</p>
          </div>
          <div data-plan-select></div>
        </section>
        ${renderRecordBar()}
        <section class="bg-guide-grid">
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-pen-to-square"></i></div>
            <strong>Editable Schedule</strong>
            <span>Headings, tasks and signatory fields remain editable. Maintenance cells use blank → ✓ → X → blank.</span>
          </div>
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-calendar-days"></i></div>
            <strong>Daily · Weekly · Monthly</strong>
            <span>Daily, Weekly and Monthly monitoring groups remain available across all twelve month columns.</span>
          </div>
          <div class="bg-guide-card">
            <div class="bg-guide-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
            <strong>Dedicated Database Record</strong>
            <span>Each maintenance status change autosaves directly to the Building_Grounds_Monitoring worksheet.</span>
          </div>
        </section>
        <section id="bg-editor">
          <div class="bg-editor-toolbar no-print">
            <div>
              <strong>Building & Grounds Worksheet</strong>
              <span>Automatically fits the desktop workspace. Smaller screens may scroll horizontally.</span>
            </div>
            <div class="bg-toolbar-label"><i class="fa-solid fa-table-columns"></i> Dedicated maintenance form</div>
            <div data-bg-structure-manager-buttons class="no-print"></div>
          </div>
          <div class="bg-scroll" data-bg-fit-host>
            <div class="bg-paper" data-bg-fit-sheet></div>
          </div>
          <div class="bg-actions">
            <span class="bg-status" role="status" aria-live="polite"></span>
            <button type="button" class="bg-print-button" data-print><i class="fa-solid fa-print"></i>Print A4</button>
          </div>
        </section>`;
      content.appendChild(view);
      view.querySelector('[data-plan-select]').appendChild(select);
      editor=view.querySelector('#bg-editor');root=editor.querySelector('.bg-paper');status=editor.querySelector('[role=status]');
        const recordDateInput=view.querySelector('[data-bg-record-date]');
        if(recordDateInput){
          recordDateInput.addEventListener('change',async event=>{
            const recordStatus=view.querySelector('[data-bg-record-status]');
            if(recordStatus){
              recordStatus.classList.remove('is-error');
              recordStatus.textContent='Loading record from database...';
            }
            activeDailyMonth=Number(String(event.target.value).slice(5,7))-1;
           const loadMessage=await load(event.target.value);
            render();
            bindScreenFit();
            fitScreenForm();
            const refreshedStatus=view.querySelector('[data-bg-record-status]');
            if(refreshedStatus){
              refreshedStatus.textContent=loadMessage;
              refreshedStatus.classList.toggle('is-error',/^Database unavailable/i.test(loadMessage));
            }
            if(status){
              status.textContent=currentRecordFound
                ? 'Loaded saved Building & Grounds record.'
                : 'No saved record for this date.';
            }
          });
        }
        root.addEventListener('input',event=>{
          const target=event.target.closest('[data-bg-path]');if(!target)return;
          update(target.dataset.bgPath,target.innerText);
          root.querySelectorAll('[data-bg-path]').forEach(el=>{if(el!==target&&el.dataset.bgPath===target.dataset.bgPath)el.textContent=target.innerText;});
          status.textContent='Unsaved changes';
          scheduleAutoSave();
        });
       root.addEventListener('change',event=>{
         const picker=event.target.closest('[data-bg-daily-month]');
         if(!picker)return;
         activeDailyMonth=Math.min(11,Math.max(0,Number(picker.value)));
         render();
         fitScreenForm();
       });
      root.addEventListener('click',event=>{
        const cell=event.target.closest('[data-bg-status-cell]');
        if(!cell)return;
        cycleStatus(cell);
      });
        root.addEventListener('paste',event=>{
          const target=event.target.closest('[data-bg-path]');if(!target)return;
          event.preventDefault();const selection=window.getSelection();if(!selection.rangeCount)return;
          const range=selection.getRangeAt(0);range.deleteContents();const text=document.createTextNode(event.clipboardData.getData('text/plain'));range.insertNode(text);range.setStartAfter(text);range.collapse(true);selection.removeAllRanges();selection.addRange(range);target.dispatchEvent(new Event('input',{bubbles:true}));
        });
        editor.addEventListener('click',event=>{
          const b=event.target.closest('button');if(!b)return;
          if(handleBuildingStructureClick(b))return;
          if(b.hasAttribute('data-save'))void save();
          if(b.hasAttribute('data-print'))printForm();
        });
      saved=JSON.stringify(state);render();
      status.textContent=currentRecordFound
        ? 'Loaded saved Building & Grounds record.'
        : (message.startsWith('Database unavailable') ? message : 'No saved record for this date.');
      const recordStatus=view.querySelector('[data-bg-record-status]');
      if(recordStatus){
        recordStatus.textContent=message;
        recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
      }
      bindScreenFit();
      fitScreenForm();
      window.scrollTo({top:0,behavior:'smooth'});
    }
    async function applyGpmpStatusUpdate(update={}){
      const gi=Number(update.groupIndex);
      const m=Number(update.monthIndex);
      let ri=Number(update.rowIndex);
      const slot=Number(update.slotIndex);
      const v=normalizeStatus(update.status);
      const requestedDate=String(update.date||update.period||'').trim();
      const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:getSelectedDate();

      if(![0,1,2].includes(gi)||!Number.isInteger(m)||m<0||m>11){
        return{success:false,error:'Invalid Building & Grounds status target.'};
      }
      if(gi!==2&&(!Number.isInteger(ri)||ri<0||!Number.isInteger(slot)||slot<0)){
        return{success:false,error:'Daily and weekly updates require a task and day/week slot.'};
      }

      const year=Number(period.slice(0,4));
      if(gi===0&&!isWorkingDay(m,slot+1,year)){
        return{success:false,error:'Daily status cannot be entered on Friday–Sunday or an invalid date.'};
      }
      if(gi===1&&slot>=weeksInMonth(m,year)){
        return{success:false,error:'Weekly slot is outside the selected month.'};
      }

      if(typeof api==='undefined'||typeof api.post!=='function'){
        return{success:false,error:'Building & Grounds database API is unavailable.'};
      }

      // Native-sync Pass 100:
      // Reuse the already loaded/cached authoritative record when possible.
      // Only issue a GET when this period has not been loaded in this session.
      const cached=getCachedRecord(period);
      let raw=
        cached?.data&&typeof cached.data==='object'
          ? cached.data
          : (
              period===getSelectedDate()&&currentRecordFound&&isValidState(state)
                ? state
                : null
            );

      if(!raw){
        let response;
        try{
          response=await fetchDateRecord(period);
        }catch(error){
          return{
            success:false,
            error:'Building source read failed: '+String(error?.message||error)
          };
        }

        if(!response?.success){
          return{
            success:false,
            error:response?.error||'Building record unavailable.'
          };
        }

        raw=response.found
          ? (
              response.data?.data&&typeof response.data.data==='object'
                ? response.data.data
                : response.data
            )
          : null;
      }

      await refreshBuildingStructureRecords({force:true,rerender:false})
        .catch(error=>console.warn('[Building & Grounds] GPMP structure refresh deferred:',error));
      let complete=normalizeLoadedState(raw,year);
      if(!complete){
        complete=newDefaults();

        if(raw?.text&&typeof raw.text==='object'){
          complete.text={...complete.text,...raw.text};
        }

        if(Array.isArray(raw?.groups)){
          raw.groups.forEach((group,i)=>{
            if(!complete.groups[i])return;
            if(Array.isArray(group?.dates)){
              complete.groups[i].dates=Array.from(
                {length:12},
                (_,j)=>normalizeStatus(group.dates[j])
              );
            }
          });
        }
      }

      complete.text.year=period.slice(0,4);
      applyEffectiveBuildingStructure(complete,period);
      complete=addDetailedGrids(complete,year);

      const rowId=String(update.rowId||'').trim();
      if(gi!==2&&rowId){
        const matched=complete.groups[gi].rows.findIndex(row=>String(row.id||'')===rowId);
        if(matched>=0)ri=matched;
      }

      const row=complete.groups?.[gi]?.rows?.[ri];
      if(gi!==2&&!row){
        return{success:false,error:'Task index is invalid.'};
      }

      const editBasis = JSON.parse(JSON.stringify(complete));
      if(gi===0)row.dailyDates[m][slot]=v;
      else if(gi===1)row.weeklyDates[m][slot]=v;
      else complete.groups[2].dates[m]=v;

      const savedBy=
        getCurrentSaverName()||
        currentSavedBy||
        'System User';
      const savedAt=new Date().toISOString();

      complete.savedBy=savedBy;
      complete.savedAt=savedAt;
      complete.__record_meta={
        ...(complete.__record_meta&&typeof complete.__record_meta==='object'?complete.__record_meta:{}),
        savedBy,
        savedAt
      };

      const result=await api.post('saveMaintenanceForm',{
        form_type:FORM_TYPE,
        formType:FORM_TYPE,
        form_name:FORM_NAME,
        formName:FORM_NAME,
        role:'shared',
        period,
        recordId:[FORM_TYPE,'shared',period].join(':'),
        saved_by:savedBy,
        savedBy,
        editBasis,
        maintenanceEditSource: 'override',
        data:complete
      });

      if (result?.success && result.data) Object.assign(complete, result.data);
      if(result?.success){
        const finalUpdated=
          result.lastUpdated||
          result.updated_at||
          result.updatedAt||
          savedAt;
        const finalSavedBy=
          getSavedByFromRecord(result,complete)||
          savedBy;

        if(period===getSelectedDate()){
          state=complete;
          currentRecordFound=true;
          currentLastUpdated=finalUpdated;
          currentSavedBy=finalSavedBy;
          setCachedRecord(period,state,currentLastUpdated,currentSavedBy);
          saved=JSON.stringify(state);

          if(root){
            render();
            fitScreenForm();
          }
        }

        window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
          detail:{
            formType:FORM_TYPE,
            period,
            groupIndex:gi,
            monthIndex:m,
            rowIndex:ri,
            slotIndex:slot,
            source:'building-grounds-admin-override'
          }
        }));
      }

      return result;
    }
    function getGpmpArticleDefinition(){
      const source=state&&isValidState(state)?state:newDefaults();
      const y=Number(source.text?.year||getSelectedYear());
      return{
        key:'building_grounds_pm',article:String(source.text?.article||'BUILDING AND GROUNDS').trim(),
        title:String(source.text?.title||'BUILDING AND GROUNDS PREVENTIVE MAINTENANCE SCHEDULE').trim(),
        formType:FORM_TYPE,year:String(y),
        monthLabels:months.map((m,i)=>String(source.text?.['month'+i]||m).trim()),
        groups:source.groups.map((group,gi)=>({
          label:String(group?.label||'').trim(),
          rows:group.rows.map((row,ri)=>({row,ri})).filter(({row})=>row?.__deleted!==true)
            .filter(({row})=>String(row.task||'').trim())
            .map(({row,ri})=>({id:row.id,rowId:row.id,rowIndex:ri,
              component:row.component,task:row.task,
              dailyDates:gi===0?row.dailyDates:undefined,weeklyDates:gi===1?row.weeklyDates:undefined})),
          components:getBuildingStructureAdapter().getComponents(getBuildingStructurePlan()[gi])
            .map(component=>({name:component.name,
              taskIds:component.rows.filter(({row})=>row.__deleted!==true&&String(row.task||'').trim())
                .map(({row})=>String(row.id))})),
          months:Array.from({length:12},(_,i)=>normalizeStatus(group?.dates?.[i]))
        }))
      };
    }
    function getDefaultGpmpArticleDefinition(){
      const d=newDefaults();
      applyEffectiveBuildingStructure(d,getSelectedDate());
      return{key:'building_grounds_pm',article:d.text.article,title:d.text.title,formType:FORM_TYPE,year:String(getSelectedYear()),
        monthLabels:months.map((m,i)=>String(d.text['month'+i]||m)),
        groups:d.groups.map((g,gi)=>({label:g.label,rows:g.rows
          .map((row,ri)=>({row,ri})).filter(({row})=>row?.__deleted!==true&&String(row.task||'').trim())
          .map(({row,ri})=>({id:row.id,rowId:row.id,rowIndex:ri,
            component:row.component,task:row.task,
            dailyDates:gi===0?row.dailyDates:undefined,weeklyDates:gi===1?row.weeklyDates:undefined})),
          components:[...new Map(g.rows.filter(row=>row.__deleted!==true)
            .map(row=>[String(row.component||'').trim().toUpperCase(),String(row.component||'')])).values()]
            .map(name=>({name,taskIds:g.rows.filter(row=>row.__deleted!==true&&
              String(row.component||'').trim().toUpperCase()===name.trim().toUpperCase()&&String(row.task||'').trim())
              .map(row=>String(row.id))})),months:g.dates}))};
    }
    if(typeof window!=='undefined'&&!window.__itsmBuildingGroundsDedicatedRefreshBound){
      window.__itsmBuildingGroundsDedicatedRefreshBound=true;
      window.addEventListener('itsm:maintenance-refresh',event=>{
        const detail=event?.detail||{};
        if(detail.formType&&String(detail.formType)!==FORM_TYPE)return;

        // Native-sync Pass 100: do not reload immediately after our own save.
        // The current state is already authoritative from the successful POST.
        const source=String(detail.source||'');
        if(source.startsWith('building-grounds-'))return;

        const period=getSelectedDate();
        load(period).then(message=>{
          if(root){
            render();
            fitScreenForm();
          }

          const recordStatus=document.querySelector('[data-bg-record-status]');
          if(recordStatus){
            recordStatus.textContent=message;
            recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
          }
        }).catch(error=>{
          console.warn('Building & Grounds refresh after database update failed:',error);
        });
      });
    }

    registerBuildingStructureManager();
    ensureBuildingStructurePolling();
    window.setTimeout(()=>{
      refreshBuildingStructureRecords({force:true,rerender:false}).catch(error=>
        console.warn('[Building & Grounds] Initial master structure load deferred:',error));
    },0);

    window.BuildingGroundsSchedule=Object.freeze({
      version:MODULE_VERSION,
      scheduleAutoSave,
      cycleStatus,
      renderForm,
      initialize,
      refreshCurrentDateFromDatabase,
      open,
      load,
      save,
      getSelectedDate,
      fitScreenForm,
      bindScreenFit,
      applyGpmpStatusUpdate,
      getGpmpArticleDefinition,
      getDefaultGpmpArticleDefinition
    });
    const PLAN_OPTION_VALUE='building-grounds-preventive-maintenance';
    const PLAN_OPTION_LABEL='Building & Grounds Preventive Maintenance';
    const CUSTOM_PLAN_VALUES=new Set([
      'building-grounds-preventive-maintenance',
      'biometric-preventive-maintenance',
      'waste-disposal-maintenance'
    ]);
    let maintenanceObserver=null;
    let nativeNavigationToken=0;
    function isMaintenancePlanDropdown(select){
      if(!(select instanceof HTMLSelectElement))return false;

      // Prefer the known Admin/User maintenance selectors when present.
      if(select.id==='user-maintenance-selector' ||
         select.id==='admin-maintenance-selector' ||
         select.id==='maintenance-selector'){
        return true;
      }

      // Fallback for pages where the selector ID changes but the native
      // maintenance options are still recognizable.
      const optionText=[...select.options]
        .map(option=>String(option.textContent||'').trim())
        .join(' | ');
      return /General Preventive Plan \(GPMP\)/i.test(optionText) ||
        /Weekly IT Monitoring/i.test(optionText) ||
        /Vehicle Maintenance Plan/i.test(optionText) ||
        /Housekeeping Maintenance Schedule/i.test(optionText) ||
        /Building & Grounds Preventive Maintenance/i.test(optionText);
    }
    function installDropdownOption(select){
      if(!isMaintenancePlanDropdown(select))return;
      let option=[...select.options].find(item=>item.value===PLAN_OPTION_VALUE);
      if(!option){
        option=document.createElement('option');
        option.value=PLAN_OPTION_VALUE;
        option.textContent=PLAN_OPTION_LABEL;

        // Keep Building & Grounds with the GENERAL / FACILITY MAINTENANCE
        // options when that optgroup exists; otherwise append normally.
        const facilityGroup=[...select.querySelectorAll('optgroup')].find(group=>
          /GENERAL\s*\/\s*FACILITY\s*MAINTENANCE/i.test(String(group.label||''))
        );
        (facilityGroup||select).appendChild(option);
      }else if(option.textContent!==PLAN_OPTION_LABEL){
        option.textContent=PLAN_OPTION_LABEL;
      }
      select.dataset.buildingGroundsEnabled='true';
    }
    function getMaintenanceDropdowns(){
      const direct=[
        document.getElementById('user-maintenance-selector'),
        document.getElementById('admin-maintenance-selector'),
        document.getElementById('maintenance-selector')
      ].filter(Boolean);

      const discovered=[...document.querySelectorAll('select')]
        .filter(isMaintenancePlanDropdown);

      return [...new Set([...direct,...discovered])];
    }
    function refreshMaintenanceDropdown(){
      getMaintenanceDropdowns().forEach(installDropdownOption);
    }
    function hasCustomMaintenanceView(){
      return Boolean(document.querySelector(
        '#building-grounds-view, #biometric-schedule-view, #waste-disposal-view'
      ));
    }
    function restoreNativeMaintenanceSelection(select,event){
      if(!hasCustomMaintenanceView() || CUSTOM_PLAN_VALUES.has(select.value))return false;
      const selectedValue=select.value;
      const selectedLabel=select.selectedOptions[0]?.textContent.trim() || '';
      const token=++nativeNavigationToken;
      let applied=false;
      event.preventDefault();
      event.stopImmediatePropagation();
      const applySelection=()=>{
        if(applied || token!==nativeNavigationToken)return;
        const freshSelect=getMaintenanceDropdowns()
          .find(candidate=>candidate!==select && isMaintenancePlanDropdown(candidate));
        if(!freshSelect)return;
        const targetOption=[...freshSelect.options].find(option=>
          option.value===selectedValue || option.textContent.trim()===selectedLabel
        );
        if(!targetOption)return;
        applied=true;
        freshSelect.value=targetOption.value;
        freshSelect.dispatchEvent(new Event('change',{bubbles:true}));
      };
      try{
        if(typeof router!=='undefined' && router && typeof router.load==='function'){
          const result=router.load('maintenance');
          if(result && typeof result.finally==='function')result.finally(()=>window.setTimeout(applySelection,0));
        }else{
          document.getElementById('nav-maintenance')?.click();
        }
      }catch(error){
        document.getElementById('nav-maintenance')?.click();
      }
      [50,150,300,600,1000].forEach(delay=>window.setTimeout(applySelection,delay));
      return true;
    }
    function handleMaintenanceSelection(event){
      const select=event.target;
      if(!(select instanceof HTMLSelectElement))return;

      // IMPORTANT: Ignore all non-maintenance selects (for example the
      // Building Daily month picker). The previous version called the native
      // maintenance navigation bridge before this check, so choosing a month
      // could redirect the User to another maintenance plan.
      if(!isMaintenancePlanDropdown(select))return;

      if(restoreNativeMaintenanceSelection(select,event))return;
      if(select.value!==PLAN_OPTION_VALUE)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      open(select);
    }
    function install(){
      // Native-sync Pass 100:
      // Admin/User maintenance selectors are now owned by viewsAdmin/viewsUser.
      // Keep only explicit legacy launch buttons for backward compatibility.
      document.querySelectorAll('[data-open-building-grounds]')
        .forEach(button=>button.addEventListener('click',()=>open()));
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
  })();
 