(() => {
  'use strict';
  const STORAGE_KEY = 'itsm.biometricSchedule.editable.v1';
  const DATE_KEY = 'itsm.biometricSchedule.editable.v1:selected_date';
  const RECORDS_KEY = 'itsm.biometricSchedule.editable.v1:records';
  const FORM_TYPE = 'biometric_preventive_maintenance';
  const FORM_NAME = 'Biometric Preventive Maintenance';
  const PLAN_ID = 'biometric_pm';
  const PRIMARY_TASK_ID = 'biometric_task_0001';
  const DEFAULT_COMPONENT_ID = 'biometric_component_001';
  const DEFAULT_COMPONENT_LABEL = 'Biometric Device';
  const OPTION_VALUE = 'biometric-preventive-maintenance';
  const OPTION_LABEL = 'Biometric Preventive Maintenance';
  const MONTHS = ['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[character]));
  const defaults = () => ({
    text: {
      country: 'Republic of the Philippines',
      agency: 'TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY',
      office: 'ALBAY PROVINCIAL OFFICE',
      address: 'Rawis, Legazpi City',
      title: 'BIOMETRIC PREVENTIVE MAINTENANCE SCHEDULE',
      yearLabel: 'FOR THE YEAR:',
      year: String(new Date().getFullYear()),
      articlesLabel: 'ARTICLES',
      taskLabel: 'TASK',
      article: 'BIOMETRIC',
      dailyHeading: 'FREQUENCY - DAILY',
      dailyTask: 'Cleaning and wiping of base',
      preparedLabel: 'Prepared By:',
      approvedLabel: 'Approved By:',
      preparedName: 'LAURENCE R. ARIMADO',
      preparedRole: '',
      approvedName: 'MARIA BELLBA B. ATIENZA',
      approvedRole: '',
      ...Object.fromEntries(MONTHS.map((month, index) => [`month${index}`, month]))
    },
    daily: Array(12).fill(''), // legacy monthly marks retained only for historical reference
    dailyDates: Array.from({length:12},()=>Array(31).fill('')),
    primaryTaskDeleted: false,
    extraTasks: [],
    quarters: [
      {label:'1ST QUARTER', date:''},
      {label:'2ND QUARTER', date:''},
      {label:'3RD QUARTER', date:''},
      {label:'4TH QUARTER', date:''}
    ]
  });
  const DAYS = Array.from({length:31},(_,i)=>i+1);
  const validDailyDate=(year,monthIndex,day)=>{
    const y=Number(year),m=Number(monthIndex),d=Number(day);
    if(!Number.isInteger(y)||!Number.isInteger(m)||!Number.isInteger(d)||m<0||m>11||d<1||d>31)return false;
    const date=new Date(y,m,d);
    return date.getFullYear()===y&&date.getMonth()===m&&date.getDate()===d&&date.getDay()>=1&&date.getDay()<=4;
  };
  const sanitizedDailyDates=(grid,year)=>Array.from({length:12},(_,m)=>
    Array.from({length:31},(_,i)=>validDailyDate(year,m,i+1)?normalizeStatus(grid?.[m]?.[i]):'')
  );
  let state = defaults();
  let editor = null;
  let paper = null;
  let status = null;
  let savedState = '';
  let observer = null;
  let currentDate = '';
  let currentLastUpdated = '';
  let currentSavedBy = '';
  let currentRecordFound = false;
  let loadSequence = 0;
  const recordMemoryCache = new Map();
  const MODULE_VERSION = 'biometric-year-effective-structure-pass143';
  let structureSnapshots = new Map();
  let structureSignature = '';
  let structureLocalWriteCount = 0;
  let structureReady = false;
  let structurePending = null;
  let structureLastChecked = 0;
  let structureDraft = null;
  let structureDraftYear = '';
  let structurePollingStarted = false;
  const styles = `
    #biometric-schedule-view{width:100%;color:#172b45;font:14px Arial,sans-serif}
    #biometric-schedule-view *{box-sizing:border-box}
    #biometric-schedule-view .bio-plan-selector{
      display:flex;align-items:center;justify-content:space-between;gap:18px;
      margin-bottom:16px;padding:16px;background:#fff;border:1px solid #e2e8f0;
      border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.05)
    }
    #biometric-schedule-view .bio-plan-copy{min-width:0}
    #biometric-schedule-view .bio-plan-eyebrow{
      display:inline-flex;align-items:center;gap:6px;margin-bottom:4px;padding:4px 9px;
      border:1px solid #dbeafe;border-radius:999px;background:#eff6ff;color:#1d4ed8;
      font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
    }
    #biometric-schedule-view .bio-plan-selector h2{margin:0;font-size:18px;color:#0f172a}
    #biometric-schedule-view .bio-plan-selector p{margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5}
    #biometric-schedule-view .bio-plan-selector select{
      width:min(420px,100%);min-height:42px;padding:8px 12px;border:1px solid #cbd5e1;
      border-radius:9px;background:#fff;color:#172b45;font:inherit
    }
    #biometric-schedule-view .bio-record-bar{
      display:grid;grid-template-columns:minmax(220px,400px) 1fr;gap:12px;align-items:end;
      margin-bottom:16px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;
      border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.04)
    }
    #biometric-schedule-view .bio-record-label{
      display:block;margin-bottom:6px;color:#64748b;font-size:10px;font-weight:800;
      text-transform:uppercase;letter-spacing:.05em
    }
    #biometric-schedule-view .bio-record-date-wrap{position:relative}
    #biometric-schedule-view .bio-record-date-wrap i{
      position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:12px
    }
    #biometric-schedule-view .bio-record-date{
      width:100%;height:40px;padding:0 12px 0 36px;border:1px solid #cbd5e1;border-radius:8px;
      background:#fff;color:#334155;font:600 13px Arial,sans-serif;outline:none
    }
    #biometric-schedule-view .bio-record-status{
      min-height:64px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#fff
    }
    #biometric-schedule-view .bio-record-status-title{
      color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
    }
    #biometric-schedule-view .bio-record-status-text{margin-top:5px;color:#64748b;font-size:12px;font-weight:700}
    #biometric-schedule-view .bio-record-status-text.is-error{color:#dc2626}
    #biometric-schedule-view .bio-guide-grid{
      display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px
    }
    #biometric-schedule-view .bio-guide-card{
      padding:14px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;
      box-shadow:0 1px 3px rgba(15,23,42,.04)
    }
    #biometric-schedule-view .bio-guide-card strong{display:block;margin-bottom:4px;color:#1e293b;font-size:12px}
    #biometric-schedule-view .bio-guide-card span{color:#64748b;font-size:11px;line-height:1.5}
    #biometric-schedule-view .bio-guide-icon{
      display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;
      margin-bottom:8px;border-radius:8px;background:#f1f5f9;color:#475569
    }
    #biometric-editor{
      width:100%;padding:0;border:1px solid #e2e8f0;border-radius:12px;color:#172b45;
      background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);overflow:hidden
    }
    #biometric-editor .bio-editor-toolbar{
      display:flex;align-items:center;justify-content:space-between;gap:12px;
      padding:12px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0
    }
    #biometric-editor .bio-editor-toolbar strong{display:block;color:#1e293b;font-size:12px}
    #biometric-editor .bio-editor-toolbar span{display:block;margin-top:2px;color:#64748b;font-size:11px}
    #biometric-editor .bio-toolbar-label{
      color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em
    }
    #biometric-editor button{
      padding:9px 13px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;
      color:#174875;font:inherit;cursor:pointer
    }
    #biometric-editor button:hover{background:#eff6ff}
    #biometric-editor .bio-help{color:#476078;font-size:12px}
    #biometric-editor .bio-scroll{overflow-x:auto;overflow-y:hidden;padding:18px}
    #biometric-editor .bio-paper{
      min-width:1050px;max-width:1400px;margin:auto;padding:20px;background:#fff;color:#111827;
      border:1px solid #cbd5e1;border-radius:8px
    }
    #biometric-editor [data-bio-fit-sheet]{transform-origin:top left}
    #biometric-editor [contenteditable]{
      display:block;min-height:24px;padding:4px;white-space:pre-wrap;overflow-wrap:anywhere;
      outline:none;border-radius:4px
    }
    #biometric-editor [contenteditable]:hover{background:#f8fafc}
    #biometric-editor [contenteditable]:focus{
      background:#fef9c3;box-shadow:inset 0 0 0 1px #fde68a
    }
    #biometric-editor .bio-heading{text-align:center;line-height:1.25}
    #biometric-editor .bio-office,#biometric-editor .bio-title{font-weight:700}
    #biometric-editor .bio-title{margin-top:18px;font-size:16px;font-weight:800;text-transform:uppercase}
    #biometric-editor .bio-year{display:flex;justify-content:center;gap:10px;margin:6px 0 10px}
    #biometric-editor table{
      width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;line-height:1.35
    }
    #biometric-editor th,#biometric-editor td{
      padding:0;border:1px solid #94a3b8;text-align:center;vertical-align:middle
    }
    #biometric-editor th{background:#f8fafc;color:#475569;font-weight:800}
    #biometric-editor tr:hover td{background:#fafafa}
    #biometric-editor col.bio-article{width:10%}
    #biometric-editor col.bio-task{width:14%}
    #biometric-editor .bio-heading-row{height:60px}
    #biometric-editor .bio-month-row{height:48px}
    #biometric-editor .bio-daily-row{height:50px}
    #biometric-editor .bio-disabled-day{background:#e2e8f0!important;color:#64748b!important;cursor:not-allowed!important}
    #biometric-editor .bio-disabled-day:hover{box-shadow:none!important}
    #biometric-editor .bio-day-header{font-size:10px;min-width:27px}
    #biometric-editor .bio-month-label{font-weight:800;background:#f8fafc}
    #biometric-editor .bio-structure-wrap{position:relative;text-align:left;padding:5px}
    #biometric-editor .bio-structure-toggle{float:right;min-width:30px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#1d4ed8;cursor:pointer}
    #biometric-editor .bio-structure-menu{display:none;clear:both;gap:4px;flex-wrap:wrap;margin-top:6px;padding:5px;border:1px solid #cbd5e1;border-radius:8px;background:#fff}
    #biometric-editor .bio-structure-wrap.is-open .bio-structure-menu{display:flex}
    #biometric-editor .bio-structure-menu button{padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#334155;cursor:pointer;font:700 11px Arial}
    #biometric-editor .bio-structure-menu button[data-bio-struct-action="delete"]{color:#b91c1c}
    #biometric-editor .bio-master-groups{display:grid;gap:8px;padding:12px 14px;border-bottom:1px solid #e2e8f0;background:#f0fdf4}
    #biometric-editor .bio-master-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
    #biometric-editor .bio-master-head strong{font-size:12px;color:#166534}
    #biometric-editor .bio-general-inline{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:0 0 8px;padding:5px 3px;border-bottom:1px solid #bbf7d0;color:#166534;font:700 11px Arial}
    #biometric-editor .bio-general-inline>span{overflow-wrap:anywhere}
    #biometric-editor .bio-task-name{font-weight:600;overflow-wrap:anywhere}
    #biometric-editor .bio-print-component-label{display:none}
    #biometric-editor .bio-empty-general-row td{background:#f0fdf4;color:#166534}
    #biometric-editor .bio-empty-general-hint{display:block;margin:5px 0;color:#64748b;font:italic 11px Arial}
    #biometric-editor .nmsm-inline-collapse-toggle,
    #biometric-editor .nmsm-inline-icon-button{width:26px;height:26px;min-width:26px;padding:0;font-size:11px}
    #biometric-editor .nmsm-inline-task-button{min-height:26px;padding:0 8px;font-size:9px}
    #biometric-editor .nmsm-inline-task-button.is-compact{width:26px;padding:0}
    #biometric-editor .bio-daily-row{height:30px}
    #biometric-editor .bio-status-cell{min-height:28px;height:30px}
    #biometric-editor .bio-paper{min-width:1200px;max-width:none}
    #biometric-editor .bio-legacy-note{font-size:11px;color:#92400e;margin:10px 0}
    #biometric-editor .bio-status-cell{width:100%;height:100%;min-height:50px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none}
    #biometric-editor .bio-status-cell:hover{background:#eff6ff;box-shadow:inset 0 0 0 1px #bfdbfe}
    #biometric-editor .bio-status-cell.is-checked{background:#ecfdf5}
    #biometric-editor .bio-status-cell.is-x{background:#fef2f2}
    #biometric-editor .bio-status-value{display:none!important}
    #biometric-editor .bio-status-symbol{font:800 20px/1 Arial;color:#047857}
    #biometric-editor .bio-status-symbol.is-x{font-size:18px;color:#b91c1c}
    #biometric-editor .bio-signatures{
      display:grid;grid-template-columns:1fr 1fr;gap:90px;margin-top:34px;padding:0 24px 24px;text-align:center
    }
    #biometric-editor .bio-sign-label{text-align:left;color:#64748b;font-size:10px;font-weight:700}
    #biometric-editor .bio-sign-name{margin-top:30px;font-weight:800}
    #biometric-editor .bio-sign-role{margin-top:4px;color:#64748b;font-size:11px;font-style:italic}
    #biometric-editor .bio-sign-role [contenteditable]{min-height:20px;padding:3px 4px}
    #biometric-editor .bio-actions{
      display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:14px;
      background:#f8fafc;border-top:1px solid #e2e8f0
    }
    #biometric-editor .bio-actions button{
      min-width:0;padding:10px 15px;border:0;border-radius:9px;color:#fff;
      font-size:12px;font-weight:800;box-shadow:none
    }
    #biometric-editor .bio-actions .bio-print-button{background:#0f172a}
    #biometric-editor .bio-actions .bio-print-button:hover{background:#1e293b}
    #biometric-editor .bio-actions .bio-save-button{background:#2563eb}
    #biometric-editor .bio-actions .bio-save-button:hover{background:#1d4ed8}
    #biometric-editor .bio-actions i{margin-right:7px}
    #biometric-editor .bio-status{
      position:static;width:auto;height:auto;padding:0;margin-right:auto;overflow:visible;
      clip:auto;white-space:normal;border:0;color:#64748b;font-size:11px
    }
    @media(max-width:1000px){
      #biometric-schedule-view .bio-record-bar{grid-template-columns:1fr}
      #biometric-schedule-view .bio-guide-grid{grid-template-columns:1fr}
    }
    @media(max-width:800px){
      #biometric-schedule-view .bio-plan-selector{align-items:stretch;flex-direction:column;gap:12px}
      #biometric-schedule-view .bio-plan-selector select{width:100%}
      #biometric-editor .bio-scroll{padding:10px}
      #biometric-editor .bio-paper{width:max-content!important;zoom:1!important}
      #biometric-editor .bio-actions{flex-direction:column;align-items:stretch}
      #biometric-editor .bio-actions .bio-status{order:3}
      #biometric-editor .bio-actions button{width:100%}
    }
    @media print{
      @page{size:A4 landscape;margin:10mm}
      body *{visibility:hidden!important}
      html,body{height:auto!important;overflow:visible!important;background:#fff!important}
      #biometric-editor,#biometric-editor *{visibility:visible!important}
      #biometric-editor{
        position:absolute!important;left:0!important;top:0!important;width:100%!important;
        overflow:visible!important;border:0!important;border-radius:0!important;box-shadow:none!important
      }
      #biometric-editor .bio-editor-toolbar,#biometric-editor .bio-actions,#biometric-editor .bio-structure-controls{display:none!important}
      #biometric-editor .bio-scroll{padding:0;overflow:visible}
      #biometric-editor .bio-paper{
        min-width:0!important;width:100%!important;max-width:none!important;margin:0!important;
        padding:0!important;border:0!important;border-radius:0!important;zoom:1!important
      }
      #biometric-editor .bio-general-inline{display:none!important}
      #biometric-editor .bio-print-component-label{display:block!important}
      #biometric-editor table{font-size:10px}
      #biometric-editor [contenteditable]{
        min-height:14px;padding:2px;background:transparent!important;box-shadow:none!important
      }
      #biometric-editor .bio-signatures{break-inside:avoid;margin-top:24px}
      #biometric-editor .bio-master-groups{display:none!important}
    }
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
  const activeStructureItem = item=>item&&item.deleted!==true&&item.__deleted!==true;
  function canManageStructure(){
    const role=String(window.currentUser?.role||'').trim().toLowerCase();
    return structureReady&&Number(getSelectedYear())>=2026&&
      ['admin','administrator','super admin','superadmin','it focal'].includes(role)&&
      !!window.nonITMaintenanceStructureManager;
  }
  function nextComponentId(rows){
    const ids=(rows||[]).map(row=>Number(String(row?.id||'').match(/^biometric_component_(\d+)$/)?.[1]||0));
    return 'biometric_component_'+String(Math.max(0,...ids)+1).padStart(3,'0');
  }
  function nextTaskId(rows){
    const ids=(rows||[]).flatMap(row=>(row?.tasks||[])
      .map(task=>Number(String(task?.id||'').match(/^biometric_task_(\d+)$/)?.[1]||0)));
    return 'biometric_task_'+String(Math.max(1,...ids)+1).padStart(4,'0');
  }
  function cleanStructureRows(rows){
    const seenComponents=new Set(),seenTasks=new Set();
    const copied=JSON.parse(JSON.stringify(Array.isArray(rows)?rows:[]));
    copied.forEach(row=>{
      let id=String(row?.id||'').trim();
      if(!id||seenComponents.has(id))id=nextComponentId(copied);
      row.id=id;
      seenComponents.add(id);
      row.component=String(row.component||'').trim();
      row.deleted=row.deleted===true||row.__deleted===true;
      row.__deleted=row.deleted;
      row.tasks=Array.isArray(row.tasks)?row.tasks:[];
      row.tasks.forEach(task=>{
        let taskId=String(task?.id||'').trim();
        if(!taskId||seenTasks.has(taskId))taskId=nextTaskId(copied);
        task.id=taskId;
        seenTasks.add(taskId);
        task.text=String(task.text||'').trim();
        task.deleted=task.deleted===true||task.__deleted===true;
        task.__deleted=task.deleted;
      });
    });
    return copied.map(row=>({
      id:row.id,component:row.component,deleted:row.deleted,__deleted:row.deleted,
      tasks:row.tasks.map(task=>({id:task.id,text:task.text,deleted:task.deleted,__deleted:task.deleted}))
    }));
  }
  function fallbackStructureRows(source=state){
    if(Array.isArray(source.generalComponents)&&source.generalComponents.length){
      return cleanStructureRows(source.generalComponents);
    }
    return [{
      id:DEFAULT_COMPONENT_ID,component:DEFAULT_COMPONENT_LABEL,deleted:false,
      tasks:[
        {id:PRIMARY_TASK_ID,text:String(source.text?.dailyTask||'Cleaning and wiping of base'),
          deleted:source.primaryTaskDeleted===true},
        ...(source.extraTasks||[]).map((task,index)=>({
          id:String(task.id||'biometric_task_'+String(index+2).padStart(4,'0')),
          text:String(task.text||''),deleted:task.__deleted===true
        }))
      ]
    }];
  }
  function effectiveStructure(year=getSelectedYear()){
    let chosen=null;
    structureSnapshots.forEach(snapshot=>{
      if(snapshot.year<=Number(year)&&(!chosen||snapshot.year>chosen.year))chosen=snapshot;
    });
    return chosen;
  }
  function applyEffectiveStructure(source,year=getSelectedYear()){
    const snapshot=Number(year)>=2026?effectiveStructure(year):null;
    if(!snapshot||!source)return source;
    const primaryDates=source.dailyDates;
    const previous=new Map((source.extraTasks||[]).map(task=>[String(task.id||''),task]));
    const rows=cleanStructureRows(snapshot.rows);
    const nextExtra=[];
    let primaryDefinition=null;
    rows.forEach(group=>{
      (group.tasks||[]).forEach(task=>{
        if(task.id===PRIMARY_TASK_ID){primaryDefinition=task;return;}
        const prior=previous.get(task.id);
        nextExtra.push({
          id:task.id,text:task.text,__deleted:task.deleted===true||group.deleted===true,
          dailyDates:prior?.dailyDates||Array.from({length:12},()=>Array(31).fill(''))
        });
        previous.delete(task.id);
      });
    });
    // Keep orphaned legacy status grids in dated records; do not publish them
    // as active structure entries after the authoritative master was saved.
    previous.forEach(task=>nextExtra.push({...task,__deleted:true}));
    source.text.dailyTask=primaryDefinition?.text||source.text.dailyTask;
    source.primaryTaskDeleted=!primaryDefinition||primaryDefinition.deleted===true;
    source.dailyDates=primaryDates;
    source.extraTasks=nextExtra;
    source.generalComponents=rows;
    return source;
  }
  function getStructurePlan(){
    const year=getSelectedYear();
    if(structureDraft&&structureDraftYear===year)return structureDraft;
    structureDraft=[{article:String(state.text.article||'BIOMETRIC'),rows:fallbackStructureRows(state)}];
    structureDraftYear=year;
    return structureDraft;
  }
  async function refreshStructureRecords({force=false,rerender=false}={}){
    if(structurePending)return structurePending;
    if(!force&&structureReady&&Date.now()-structureLastChecked<5000)return{success:true,changed:false};
    const getter=typeof api!=='undefined'?(api.getSilent||api.get):null;
    if(typeof getter!=='function')throw new Error('Biometric structure database API is unavailable.');
    const writeCountAtRequest=structureLocalWriteCount;
    structurePending=(async()=>{
      const result=await getter.call(api,'getMaintenanceForms',[
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        '&role=structure','&periodPrefix=STRUCTURE-','&fresh=1',
        `&_=${Date.now()}`
      ].join(''));
      if(!result?.success||!Array.isArray(result.records)){
        throw new Error(result?.message||result?.error||'Unable to load Biometric structure.');
      }
      // A request started before a successful local save must not restore an
      // older master and hide the newly added Task or General component.
      if(writeCountAtRequest!==structureLocalWriteCount){
        return{success:true,changed:false,stale:true};
      }
      const next=new Map();
      result.records.forEach(record=>{
        const match=/^STRUCTURE-(\d{4})$/.exec(String(record?.period||''));
        const raw=record?.data?.data&&typeof record.data.data==='object'?record.data.data:record?.data;
        if(!match||Number(match[1])<2026||!Array.isArray(raw?.plan?.[0]?.rows))return;
        const year=Number(match[1]);
        next.set(year,{year,revision:Number(raw?.__structure_meta?.revision)||0,
          rows:cleanStructureRows(raw.plan[0].rows)});
      });
      structureSnapshots.forEach((local,year)=>{
        const remote=next.get(year);
        if(!remote||local.revision>remote.revision)next.set(year,local);
      });
      const signature=JSON.stringify([...next].sort((a,b)=>a[0]-b[0]));
      const changed=signature!==structureSignature;
      structureSnapshots=next;
      structureSignature=signature;
      structureReady=true;
      structureLastChecked=Date.now();
      if(changed){
        structureDraft=null;
        applyEffectiveStructure(state);
        if(rerender&&paper){render();fitScreenForm();}
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
          detail:{planId:PLAN_ID,formType:FORM_TYPE,source:'biometric-structure-remote'}
        }));
      }
      return{success:true,changed};
    })();
    try{return await structurePending;}
    finally{structurePending=null;}
  }
  function startStructurePolling(){
    if(structurePollingStarted)return;
    structurePollingStarted=true;
    const check=()=>{
      if(document.visibilityState==='hidden')return;
      refreshStructureRecords({force:true,rerender:true}).catch(error=>
        console.warn('[Biometric] Structure polling deferred:',error));
    };
    window.addEventListener('focus',check);
    window.setInterval(check,30000);
  }
  function structureAdapter(){
    return {
      getArticles:plan=>Array.isArray(plan)?plan:[],
      getArticleLabel:article=>String(article?.article||'BIOMETRIC'),
      getComponents:article=>(article?.rows||[]).filter(activeStructureItem),
      getComponentLabel:component=>String(component?.component||''),
      setComponentLabel(component,value){
        if(!activeStructureItem(component)||!String(value||'').trim())return false;
        component.component=String(value).trim();return true;
      },
      getSpecifics:component=>[{componentGroup:component,name:'Maintenance Tasks'}],
      getSpecificLabel:item=>String(item?.name||'Maintenance Tasks'),
      getTasks:item=>(item?.componentGroup||item)?.tasks?.filter(activeStructureItem)||[],
      getTaskLabel:task=>String(task?.text||''),
      setTaskLabel(task,value){
        if(!activeStructureItem(task)||!String(value||'').trim())return false;
        task.text=String(value).trim();return true;
      },
      addArticle:()=>null,addSpecific:()=>null,
      addComponent(article,label){
        if(!Array.isArray(article?.rows)||!String(label||'').trim())return null;
        const component={id:nextComponentId(article.rows),component:String(label).trim(),
          deleted:false,__deleted:false,tasks:[]};
        article.rows.push(component);return component;
      },
      addTask(item,label){
        const component=item?.componentGroup||item;
        if(!activeStructureItem(component)||!String(label||'').trim())return null;
        const task={id:nextTaskId(getStructurePlan()[0].rows),
          text:String(label).trim(),deleted:false,__deleted:false};
        component.tasks.push(task);return task;
      },
      deleteArticle:()=>false,deleteSpecific:()=>false,
      deleteComponent(component){
        if(!activeStructureItem(component))return false;
        const remaining=(getStructurePlan()[0].rows||[])
          .filter(row=>row!==component&&activeStructureItem(row))
          .flatMap(row=>(row.tasks||[]).filter(activeStructureItem)).length;
        if(!remaining)return false;
        component.deleted=component.__deleted=true;
        component.tasks.forEach(task=>{task.deleted=task.__deleted=true;});
        return true;
      },
      deleteTask(task){
        if(!activeStructureItem(task))return false;
        const count=(getStructurePlan()[0].rows||[]).filter(activeStructureItem)
          .flatMap(row=>(row.tasks||[]).filter(activeStructureItem)).length;
        if(count<=1)return false;
        task.deleted=task.__deleted=true;return true;
      }
    };
  }
  async function persistStructure({plan,action,detail}={}){
    if(!canManageStructure())throw new Error('Only Admin / IT Focal may manage Biometric structure.');
    const rows=plan?.[0]?.rows;
    if(!Array.isArray(rows))throw new Error('Biometric structure has no rows.');
    const year=Number(getSelectedYear());
    const period=`STRUCTURE-${year}`;
    const expectedRevision=Number(structureSnapshots.get(year)?.revision)||0;
    const savedBy=getCurrentSaverName()||'Admin / IT Focal';
    const cleaned=cleanStructureRows(rows);
    const response=await api.post('saveMaintenanceForm',{
      form_type:FORM_TYPE,formType:FORM_TYPE,form_name:FORM_NAME,formName:FORM_NAME,
      role:'structure',period,recordId:[FORM_TYPE,'structure',period].join(':'),
      saved_by:savedBy,savedBy,saved_by_role:window.currentUser?.role||'Admin',
      expectedStructureRevision:expectedRevision,
      data:{effectiveYear:year,plan:[{article:'BIOMETRIC',rows:cleaned}],
        __structure_meta:{revision:expectedRevision,effectiveYear:year,savedBy,savedAt:new Date().toISOString()}}
    });
    if(!response?.success){
      structureDraft=null;
      await refreshStructureRecords({force:true}).catch(()=>{});
      throw new Error(response?.message||response?.error||'Biometric structure could not be saved.');
    }
    structureLocalWriteCount++;
    const revision=Number(response.structureRevision)||expectedRevision+1;
    structureSnapshots.set(year,{year,revision,rows:cleaned});
    structureSignature=JSON.stringify([...structureSnapshots].sort((a,b)=>a[0]-b[0]));
    structureDraft=null;
    structureReady=true;
    structureLastChecked=Date.now();
    applyEffectiveStructure(state);
    if(paper){render();fitScreenForm();}
    if(action==='add'&&['general','task'].includes(detail?.type)){
      const itemId=String(detail.id||'');
      if(/^[\w-]+$/.test(itemId)){
        window.setTimeout(()=>{
          const attribute=detail.type==='general'?'data-bio-component-id':'data-bio-task-id';
          paper?.querySelector(`[${attribute}="${itemId}"]`)?.scrollIntoView?.({block:'center',behavior:'smooth'});
        },100);
      }
    }
    window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
      detail:{planId:PLAN_ID,formType:FORM_TYPE,effectiveYear:year,revision,source:'biometric-structure-save'}
    }));
    return response;
  }
  function registerStructureManager(){
    const manager=window.nonITMaintenanceStructureManager;
    if(!manager)return false;
    if(manager.hasPlan?.(PLAN_ID))return true;
    manager.registerPlan({
      id:PLAN_ID,label:FORM_NAME,getPlan:getStructurePlan,
      getMode:()=>canManageStructure()?'admin':'user',
      canManage:canManageStructure,
      supportedTypes:['general','task'],hierarchyLevels:['article','general','task'],
      taskParentType:'general',adapter:structureAdapter(),
      persistStructure,rerender:()=>{if(paper){render();fitScreenForm();}}
    });
    return true;
  }
  function getStructurePosition(taskId){
    let position=null;
    (getStructurePlan()[0]?.rows||[]).filter(activeStructureItem)
      .some((group,componentIndex)=>{
        const taskIndex=(group.tasks||[]).filter(activeStructureItem)
          .findIndex(task=>String(task.id)===String(taskId));
        if(taskIndex<0)return false;
        position={articleIndex:0,componentIndex,specificIndex:-1,taskIndex};
        return true;
      });
    return position;
  }
  function renderStructureManager(){
    if(!canManageStructure())return'';
    const manager=window.nonITMaintenanceStructureManager;
    return `<div class="bio-master-groups no-print" data-bio-structure-manager>
      <div class="bio-master-head"><strong>Biometric General / Task Management</strong>
        ${manager.renderButtons(PLAN_ID,{addLabel:'Add Biometric Item',deleteLabel:'Delete Item'})}</div>
    </div>`;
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

  function publishBiometricAuthoritativeRecord(
    period,
    value,
    lastUpdated='',
    savedBy='',
    result=null,
    source='biometric-authoritative-save'
  ){
    const cleanPeriod=String(period||getSelectedDate()).trim();
    const authoritativeRecord={
      formType:FORM_TYPE,
      formName:FORM_NAME,
      role:'shared',
      period:cleanPeriod,
      recordId:[FORM_TYPE,'shared',cleanPeriod].join(':'),
      savedBy:String(savedBy||'').trim(),
      lastUpdated:lastUpdated||new Date().toISOString(),
      data:JSON.parse(JSON.stringify(value||state||defaults()))
    };

    const cloud=
      typeof window!=='undefined'&&window.maintenanceCloud
        ?window.maintenanceCloud
        :(typeof maintenanceCloud!=='undefined'?maintenanceCloud:null);

    if(cloud&&typeof cloud._broadcastSavedRecord==='function'){
      try{
        cloud._broadcastSavedRecord(authoritativeRecord,result||{success:true});
      }catch(error){
        console.warn('Biometric realtime broadcast failed:',error);
      }
    }

    try{
      window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{
        detail:{
          formType:FORM_TYPE,
          period:cleanPeriod,
          record:authoritativeRecord,
          source
        }
      }));
    }catch(error){}

    return authoritativeRecord;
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
    if(value===true)return'checked';
    if(value===false||value===null||value===undefined)return'';
    const v=String(value).trim().toLowerCase();
    if(!v)return'';
    if(['checked','check','✓','yes','done','true','daily'].includes(v))return'checked';
    if(['x','no','not inspected','not monitored','not accomplished','false'].includes(v))return'x';
    return'checked';
  }
  function statusSymbol(value){const v=normalizeStatus(value);return v==='checked'?'✓':v==='x'?'X':'';}
  function renderStatusCell(monthIndex,dayIndex,value,year,taskIndex=-1){
    const day=dayIndex+1;
    if(!validDailyDate(year,monthIndex,day))return `<td class="bio-disabled-day" title="Friday, Saturday, Sunday or invalid calendar date — editing disabled">—</td>`;
    const v=normalizeStatus(value);
    return `<td><div class="bio-status-cell ${v==='checked'?'is-checked':''} ${v==='x'?'is-x':''}" data-bio-status-cell data-bio-month-index="${monthIndex}" data-bio-day-index="${dayIndex}" data-bio-task-index="${taskIndex}" title="${escapeHtml(MONTHS[monthIndex])} ${day}: click to cycle blank → ✓ → X → blank"><input type="hidden" class="bio-status-value" value="${v}"><span class="bio-status-symbol ${v==='x'?'is-x':''}">${statusSymbol(v)}</span></div></td>`;
  }
  function cycleStatus(cell){
    if(!cell||cell.closest('.bio-disabled-day'))return;
    const month=Number(cell.dataset.bioMonthIndex),dayIndex=Number(cell.dataset.bioDayIndex);
    if(!validDailyDate(getSelectedYear(),month,dayIndex+1))return;
    const input=cell.querySelector('.bio-status-value'),symbol=cell.querySelector('.bio-status-symbol');
    if(!input||!symbol)return;
    const current=normalizeStatus(input.value),next=current===''?'checked':current==='checked'?'x':'';
    const taskIndex=Number(cell.dataset.bioTaskIndex||-1);
    const grid=taskIndex===-1?state.dailyDates:state.extraTasks[taskIndex]?.dailyDates;
    if(!grid?.[month])return;
    grid[month][dayIndex]=next;
    input.value=next;symbol.textContent=statusSymbol(next);
    symbol.classList.toggle('is-x',next==='x');
    cell.classList.toggle('is-checked',next==='checked');cell.classList.toggle('is-x',next==='x');
    if(status)status.textContent='Unsaved changes';
    scheduleAutoSave();
  }
  function normalizeLoadedState(value){
    if(!isValidState(value))return null;
    const next=JSON.parse(JSON.stringify(value));
    next.text.year=getSelectedYear();
    next.daily=Array.from({length:12},(_,i)=>normalizeStatus(next.daily?.[i]));
    next.dailyDates=sanitizedDailyDates(next.dailyDates,getSelectedYear());
    next.primaryTaskDeleted=value.primaryTaskDeleted===true;
    next.extraTasks=Array.isArray(value.extraTasks)?value.extraTasks
      .filter(task=>task&&typeof task==='object')
      .map((task,index)=>({
        id:String(task.id||`biometric_task_${String(index+2).padStart(4,'0')}`),
        text:String(task.text||''),
        __deleted:task.__deleted===true,
        dailyDates:sanitizedDailyDates(task.dailyDates,getSelectedYear())
      })):[];
    next.generalComponents=Array.isArray(value.generalComponents)
      ?cleanStructureRows(value.generalComponents):[];
    next.quarters=Array.from({length:4},(_,i)=>({label:String(next.quarters?.[i]?.label||`${i+1}${i===0?'ST':i===1?'ND':i===2?'RD':'TH'} QUARTER`),date:normalizeStatus(next.quarters?.[i]?.date)}));
    return next;
  }
  function renderRecordBar(){
    const selectedDate=getSelectedDate();
    const recordText=currentRecordFound
      ? formatRecordStatusLine(currentLastUpdated,currentSavedBy)
      : 'No saved record for this date';
    return `
      <section class="bio-record-bar">
        <label>
          <span class="bio-record-label">Viewing Date</span>
          <div class="bio-record-date-wrap">
            <i class="fa-regular fa-calendar"></i>
            <input type="date" class="bio-record-date" data-bio-record-date value="${escapeHtml(selectedDate)}">
          </div>
        </label>
        <div class="bio-record-status">
          <div class="bio-record-status-title">Record Status</div>
          <div class="bio-record-status-text" data-bio-record-status>${escapeHtml(recordText)}</div>
        </div>
      </section>`;
  }
  function withTimeout(promise,timeoutMs=12000){
    return Promise.race([
      promise,
      new Promise((_,reject)=>window.setTimeout(
        ()=>reject(new Error('Biometric database request timed out.')),
        timeoutMs
      ))
    ]);
  }
  function getBiometricRecordPayload(record){
    const raw=record?.data;
    if(raw?.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))return raw.data;
    return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:null;
  }

  function getBiometricActivityCount(value){
    const candidate=isValidState(value)?value:null;
    if(!candidate)return 0;
    const year=String(candidate.text?.year||getSelectedYear());
    const grid=sanitizedDailyDates(candidate.dailyDates,year);
    let count=0;
    grid.forEach(month=>month.forEach(statusValue=>{
      if(normalizeStatus(statusValue))count+=1;
    }));
    (candidate.extraTasks||[]).filter(task=>!task.__deleted).forEach(task=>{
      sanitizedDailyDates(task.dailyDates,year).forEach(month=>month.forEach(value=>{
        if(normalizeStatus(value))count+=1;
      }));
    });
    return count;
  }

  function getBiometricRecordUpdatedAt(record){
    return String(
      record?.lastUpdated||
      record?.last_updated||
      record?.updatedAt||
      record?.updated_at||
      ''
    );
  }

  async function fetchDateRecord(period){
    const role='shared';
    const selectedPeriod=String(period||'').trim();
    const selectedYear=/^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod)
      ?selectedPeriod.slice(0,4)
      :(/^\d{4}$/.test(selectedPeriod)?selectedPeriod:getSelectedYear());

    const getter=
      typeof api!=='undefined'&&typeof api.getSilent==='function'
        ?api.getSilent.bind(api)
        :(typeof api!=='undefined'&&typeof api.get==='function'
          ?api.get.bind(api)
          :null);

    if(!getter){
      return {success:false,found:false,error:'Biometric database API is unavailable.'};
    }

    try{
      const list=await withTimeout(
        getter(
          'getMaintenanceForms',
          [
            `&formType=${encodeURIComponent(FORM_TYPE)}`,
            `&role=${encodeURIComponent(role)}`,
            `&periodPrefix=${encodeURIComponent(selectedYear)}`,
            '&fresh=1',
            `&_=${Date.now()}`
          ].join('')
        ),
        15000
      );

      if(!list?.success||!Array.isArray(list.records)){
        return{
          success:false,
          found:false,
          error:list?.error||list?.message||'Biometric database request failed.'
        };
      }

      const candidates=list.records
        .filter(record=>{
          const formType=String(record?.formType||record?.form_type||'').trim();
          const recordRole=String(record?.role||'shared').trim().toLowerCase();
          const recordPeriod=String(record?.period||'').trim();
          return formType===FORM_TYPE&&recordRole==='shared'&&(
            recordPeriod===selectedYear||
            recordPeriod.startsWith(selectedYear+'-')
          );
        })
        .map(record=>{
          const data=getBiometricRecordPayload(record);
          return{
            record,
            data,
            period:String(record?.period||'').trim(),
            updatedAt:getBiometricRecordUpdatedAt(record),
            activityCount:data&&typeof data==='object'?getBiometricActivityCount(data):0
          };
        })
        .filter(item=>item.data&&typeof item.data==='object'&&!Array.isArray(item.data))
        .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));

      if(!candidates.length){
        return{
          success:true,
          found:false,
          data:null,
          period:selectedPeriod,
          sourceSheet:'Biometric_Monitoring'
        };
      }

      const meaningfulCandidates=candidates.filter(item=>item.activityCount>0);
      const selected=meaningfulCandidates[0]||candidates[0];
      const sourceRecord=selected.record;

      console.info('[Biometric] Dedicated database snapshot selected',{
        year:selectedYear,
        requestedPeriod:selectedPeriod,
        sourceSheet:String(sourceRecord?.sourceSheet||'Biometric_Monitoring'),
        candidateCount:candidates.length,
        selectedPeriod:selected.period,
        selectedRecordId:String(sourceRecord?.recordId||sourceRecord?.record_id||''),
        selectedUpdatedAt:selected.updatedAt,
        activityCount:selected.activityCount,
        selectionReason:meaningfulCandidates.length?'newest-meaningful-record':'newest-valid-record'
      });

      return{
        success:true,
        found:true,
        recordId:String(
          sourceRecord?.recordId||
          sourceRecord?.record_id||
          [FORM_TYPE,role,selected.period].join(':')
        ),
        logicalRecordId:[FORM_TYPE,role,selected.period].join(':'),
        formType:FORM_TYPE,
        formName:String(sourceRecord?.formName||sourceRecord?.form_name||FORM_NAME),
        role,
        period:selectedPeriod,
        sourcePeriod:selected.period,
        savedBy:String(sourceRecord?.savedBy||sourceRecord?.saved_by||''),
        savedByRole:String(sourceRecord?.savedByRole||sourceRecord?.saved_by_role||''),
        lastUpdated:selected.updatedAt,
        sourceSheet:String(sourceRecord?.sourceSheet||'Biometric_Monitoring'),
        data:selected.data,
        source:selected.period===selectedYear?'biometric-year-record':'biometric-dated-history'
      };
    }catch(error){
      return{
        success:false,
        found:false,
        error:error?.message||'Biometric database request failed.'
      };
    }
  }

  function field(path, value, label){
    return `<span contenteditable="true" role="textbox" aria-multiline="true" aria-label="${escapeHtml(label || path)}" data-bio-path="${escapeHtml(path)}">${escapeHtml(value)}</span>`;
  }
  function textField(key){
    return field(`text.${key}`, state.text[key], key);
  }
  function update(path, value){
    const parts = path.split('.');
    let target = state;
    parts.slice(0, -1).forEach(part => { target = target[part]; });
    target[parts.at(-1)] = value;
  }

  function visibleBiometricTasks(){
    const tasks=[];
    if(!state.primaryTaskDeleted)tasks.push({id:PRIMARY_TASK_ID,index:-1,text:state.text.dailyTask,dailyDates:state.dailyDates});
    state.extraTasks.forEach((task,index)=>{
      if(!task.__deleted)tasks.push({id:task.id,index,text:task.text,dailyDates:task.dailyDates});
    });
    if(Number(getSelectedYear())<2026||!structureReady)return tasks;
    const tasksById=new Map(tasks.map(task=>[String(task.id),task]));
    const ordered=[];
    (getStructurePlan()[0]?.rows||[]).filter(activeStructureItem).forEach((group,componentIndex)=>{
      let firstInComponent=true;
      (group.tasks||[]).filter(activeStructureItem).forEach(task=>{
        const live=tasksById.get(String(task.id));
        if(live){
          ordered.push({...live,component:group.component,componentId:group.id,
            componentIndex,firstInComponent});
          firstInComponent=false;
          tasksById.delete(String(task.id));
        }
      });
    });
    return ordered;
  }

  function biometricTaskControls(index,taskId){
    if(Number(getSelectedYear())>=2026){
      if(!canManageStructure())return'';
      const location=getStructurePosition(taskId);
      return location?window.nonITMaintenanceStructureManager.renderInlineTaskActions(PLAN_ID,location):'';
    }
    return `<div class="bio-structure-controls bio-structure-wrap" data-bio-task-index="${index}">
      <button type="button" class="bio-structure-toggle" data-bio-struct-action="toggle" aria-label="Task actions" aria-expanded="false">•••</button>
      <div class="bio-structure-menu">
        <button type="button" data-bio-struct-action="edit" title="Edit task">✎</button>
        <button type="button" data-bio-struct-action="add">+ Task</button>
        <button type="button" data-bio-struct-action="delete" title="Delete task">✕</button>
      </div>
    </div>`;
  }

  function modifyBiometricTask(action,index){
    if(action==='add'){
      const label=String(window.prompt('New Biometric maintenance task:')||'').trim();
      if(!label)return;
      const max=state.extraTasks.reduce((highest,task)=>Math.max(highest,Number(String(task.id||'').match(/biometric_task_(\d+)/)?.[1]||0)),1);
      state.extraTasks.push({id:`biometric_task_${String(max+1).padStart(4,'0')}`,text:label,__deleted:false,dailyDates:Array.from({length:12},()=>Array(31).fill(''))});
    }else if(action==='edit'){
      const task=index===-1?{text:state.text.dailyTask}:state.extraTasks[index];
      if(!task)return;
      const label=String(window.prompt('Edit Biometric maintenance task:',task.text)||'').trim();
      if(!label)return;
      if(index===-1)state.text.dailyTask=label;
      else state.extraTasks[index].text=label;
    }else if(action==='delete'){
      if(visibleBiometricTasks().length<=1){window.alert('At least one active maintenance task is required.');return;}
      if(!window.confirm('Remove this task from the current maintenance structure?'))return;
      if(index===-1)state.primaryTaskDeleted=true;
      else if(state.extraTasks[index])state.extraTasks[index].__deleted=true;
      else return;
    }else return;
    render();
    fitScreenForm();
    if(status)status.textContent='Saving structure changes...';
    scheduleAutoSave();
  }

  function renderGeneralHeading(group,componentIndex){
    const manager=window.nonITMaintenanceStructureManager;
    return `<div class="bio-general-inline" data-bio-component-id="${escapeHtml(group.id)}">
      <span>General: ${escapeHtml(group.component)}</span>
      ${canManageStructure()?manager.renderInlineComponentActions(PLAN_ID,
        {articleIndex:0,componentIndex},
        {compact:true,showAddGeneral:true,showAddTask:true}):''}
    </div>`;
  }

  function render(){
    const year=getSelectedYear();
    const dayHeaders=DAYS.map(day=>`<th class="bio-day-header">${day}</th>`).join('');
    const tasks=visibleBiometricTasks();
    const usesMaster=Number(year)>=2026&&structureReady;
    const groups=usesMaster
      ?(getStructurePlan()[0]?.rows||[]).filter(activeStructureItem)
      :[];
    const emptyGroups=usesMaster?groups.filter(group=>
      !tasks.some(task=>task.componentId===group.id)):[];
    const totalRows=tasks.length*12+emptyGroups.length;
    let articleRendered=false;
    const articleCell=()=>{
      if(articleRendered)return'';
      articleRendered=true;
      return `<td rowspan="${Math.max(1,totalRows)}">${textField('article')}</td>`;
    };
    const taskRows=task=>MONTHS.map((month,monthIndex)=>`<tr class="bio-daily-row">
      ${articleCell()}
      ${monthIndex===0?`<td rowspan="12">${Number(year)>=2026
        ?`${task.firstInComponent?renderGeneralHeading(
          {id:task.componentId,component:task.component},task.componentIndex):''}
           <div class="bio-task-name" data-bio-task-id="${escapeHtml(task.id)}">${escapeHtml(task.text)}</div>`
        :(task.index===-1?textField('dailyTask'):field(`extraTasks.${task.index}.text`,task.text,'Task'))}
        ${task.component?`<small class="bio-print-component-label">${escapeHtml(task.component)}</small>`:''}
        ${biometricTaskControls(task.index,task.id)}</td>`:''}
      <td class="bio-month-label">${textField(`month${monthIndex}`)}</td>
      ${DAYS.map((day,dayIndex)=>renderStatusCell(monthIndex,dayIndex,task.dailyDates?.[monthIndex]?.[dayIndex],year,task.index)).join('')}
    </tr>`).join('');
    const emptyGroupRow=(group,componentIndex)=>`<tr class="bio-empty-general-row" data-bio-general-placeholder="${escapeHtml(group.id)}">
      ${articleCell()}
      <td>${renderGeneralHeading(group,componentIndex)}
        <small class="bio-print-component-label">${escapeHtml(group.component)}</small>
        <em class="bio-empty-general-hint">No task yet — use + Task to add one.</em>
      </td>
      <td class="bio-month-label">—</td><td colspan="31">—</td>
    </tr>`;
    const dailyRows=usesMaster
      ?groups.map((group,componentIndex)=>{
        const groupTasks=tasks.filter(task=>task.componentId===group.id);
        return groupTasks.length
          ?groupTasks.map(taskRows).join('')
          :emptyGroupRow(group,componentIndex);
      }).join('')
      :tasks.map(taskRows).join('');
    paper.innerHTML=`
      <div class="bio-heading">
        ${textField('country')}${textField('agency')}
        <div class="bio-office">${textField('office')}</div>
        ${textField('address')}
        <div class="bio-title">${textField('title')}</div>
        <div class="bio-year">${textField('yearLabel')}${textField('year')}</div>
      </div>
      ${renderStructureManager()}
      <table class="bio-daily-table" aria-label="Biometric daily preventive maintenance schedule">
        <colgroup><col class="bio-article"><col class="bio-task"><col style="width:7%"><col span="31"></colgroup>
        <thead>
          <tr class="bio-heading-row"><th rowspan="2">${textField('articlesLabel')}</th><th rowspan="2">${textField('taskLabel')}</th><th rowspan="2">MONTH</th><th colspan="31">${textField('dailyHeading')}</th></tr>
          <tr class="bio-month-row">${dayHeaders}</tr>
        </thead>
        <tbody>${dailyRows}</tbody>
      </table>
      <div class="bio-legacy-note no-print">Only Monday–Thursday dates can be marked. Fridays, Saturdays, Sundays, and non-existent dates are disabled. Historical monthly and quarterly marks are retained in saved records but excluded from this daily checklist.</div>
      <div class="bio-signatures">
        <div>
          <div class="bio-sign-label">${textField('preparedLabel')}</div>
          <div class="bio-sign-name">${field('text.preparedName',state.text.preparedName,'Prepared By name')}</div>
          <div class="bio-sign-role">${field('text.preparedRole',state.text.preparedRole,'Prepared By designation')}</div>
        </div>
        <div>
          <div class="bio-sign-label">${textField('approvedLabel')}</div>
          <div class="bio-sign-name">${field('text.approvedName',state.text.approvedName,'Approved By name')}</div>
          <div class="bio-sign-role">${field('text.approvedRole',state.text.approvedRole,'Approved By designation')}</div>
        </div>
      </div>`;
  }
  function fitScreenForm(){
    const host=document.querySelector('[data-bio-fit-host]');
    const sheet=document.querySelector('[data-bio-fit-sheet]');
    const table=sheet?.querySelector('table');
    if(!host||!sheet||!table)return;
    sheet.style.zoom='1';
    sheet.style.width='100%';
    const availableWidth=Math.max(320,host.clientWidth-2);
    const naturalWidth=Math.max(table.scrollWidth,sheet.scrollWidth,1);
    let scale=Math.min(1,availableWidth/naturalWidth);
    if(window.innerWidth>=900){
      scale=Math.max(scale,0.78);
    }else{
      scale=1;
    }
    sheet.style.zoom=String(scale);
    sheet.style.width=scale<1?`${100/scale}%`:'100%';
  }
  function bindScreenFit(){
    if(window.__biometricFitHandler){
      window.removeEventListener('resize',window.__biometricFitHandler);
    }
    window.__biometricFitHandler=()=>{
      window.requestAnimationFrame(()=>fitScreenForm());
    };
    window.addEventListener('resize',window.__biometricFitHandler);
  }
  function isValidState(value){
    return Boolean(value?.text && typeof value.text==='object' && (Array.isArray(value.dailyDates)||Array.isArray(value.daily)));
  }
  async function load(date=getSelectedDate()){
    const period=String(date||'').trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(period))return 'Invalid record date.';
    saveSelectedDate(period);
    const sequence=++loadSequence;
    try{
      await refreshStructureRecords();
    }catch(error){
      console.warn('[Biometric] Master structure refresh deferred:',error);
    }
    if(sequence!==loadSequence)return 'Superseded by a newer request.';
    state=defaults();
    state.text.year=getSelectedYear();
    let message='No saved record for this date.';
    let loadedState=null;
    let found=false;
    let lastUpdated='';
    let savedBy='';
    let loadError='';
    try{
      const result=await fetchDateRecord(period);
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
        loadError=result?.error||result?.message||'The database did not return a valid Biometric response.';
      }
    }catch(error){
      console.error('Biometric database load failed:',error);
      loadError=error?.message||'Unable to load Biometric from the database.';
    }
    if(!loadedState&&loadError){
      state=defaults();
      state.text.year=getSelectedYear();
    }
    if(loadedState){
      state=normalizeLoadedState(loadedState)||defaults();
      state.text.year=getSelectedYear();
      setCachedRecord(period,state,lastUpdated,savedBy);
    }else{
      state=defaults();
      state.text.year=getSelectedYear();
    }
    structureDraft=null;
    applyEffectiveStructure(state);
    currentRecordFound=found;
    currentLastUpdated=lastUpdated;
    currentSavedBy=savedBy;
    if(found){
      message=formatRecordStatusLine(lastUpdated,savedBy);
    }else if(loadError){
      message='Database unavailable. No record was loaded.';
    }
    savedState=JSON.stringify(state);
    return message;
  }
  function printForm(){
    if(!paper){
      alert('Biometric Preventive Maintenance Schedule is not available for printing.');
      return;
    }
    const printWindow=window.open('','_blank','width=1500,height=900');
    if(!printWindow){
      alert('Please allow pop-ups so the A4 portrait print preview can open.');
      return;
    }
    const clone=paper.cloneNode(true);
    window.maintenanceProgress?.restorePrintLayout(clone);
    clone.style.zoom='1';
    clone.style.width='100%';
    clone.removeAttribute('data-bio-fit-sheet');
    clone.querySelectorAll('.bio-structure-controls').forEach(element=>element.remove());
    clone.querySelectorAll('[data-bio-structure-manager],.nmsm-inline-structure-actions')
      .forEach(element=>element.remove());
    // Convert editable spans to ordinary text in the print copy.
    clone.querySelectorAll('[contenteditable]').forEach(el=>{
      el.removeAttribute('contenteditable');
      el.removeAttribute('role');
      el.removeAttribute('aria-multiline');
      el.removeAttribute('data-bio-path');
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
      body{
        display:flex;
        justify-content:center;
        align-items:flex-start;
      }
      .bio-print-sheet{
        width:220mm;
        max-width:220mm;
        margin:0 auto;
        padding-top:5mm;
      }
      .bio-paper{
        width:100%!important;
        min-width:0!important;
        max-width:none!important;
        margin:0 auto!important;
        padding:0!important;
        border:0!important;
        background:#fff!important;
        color:#000!important;
      }
      .bio-heading{
        width:100%!important;
        margin:0 auto 5mm!important;
        text-align:center!important;
        line-height:1.2!important;
      }
      .bio-heading>span,
      .bio-office{
        display:block!important;
        margin:.3px 0!important;
        font-size:8px!important;
      }
      .bio-office{
        font-weight:700!important;
      }
      .bio-title{
        margin-top:3mm!important;
        font-size:12px!important;
        font-weight:700!important;
      }
      .bio-year{
        display:flex!important;
        justify-content:center!important;
        align-items:center!important;
        gap:2mm!important;
        margin:1.5mm 0 0!important;
        font-size:8px!important;
      }
      table{
        width:100%!important;
        margin:0 auto!important;
        table-layout:fixed!important;
        border-collapse:collapse!important;
        font-size:7.5px!important;
        line-height:1.15!important;
      }
      th,td{
        border:.7px solid #000!important;
        padding:1.5px 2px!important;
        text-align:center!important;
        vertical-align:middle!important;
        color:#000!important;
        background:#fff!important;
        overflow-wrap:break-word!important;
      }
      th{
        font-size:7px!important;
        font-weight:700!important;
        background:#f2f2f2!important;
      }
      col.bio-article{width:18mm!important}
      col.bio-task{width:29mm!important}
      .bio-heading-row{height:16mm!important}
      .bio-month-row{height:12mm!important}
      .bio-daily-row{height:14mm!important}
      .bio-day-header{font-size:5px!important}
      .bio-general-inline{display:none!important}
      .bio-print-component-label{display:block!important;margin:3px 0 5px;color:#047857;font-size:10px;font-weight:700}
      .bio-daily-row{height:7mm!important}
      .bio-disabled-day{background:#e5e7eb!important;color:#666!important}
      .bio-month-label{font-weight:800!important} 
      [contenteditable],[data-bio-path]{
        display:block!important;
        min-height:0!important;
        padding:0!important;
        outline:0!important;
        box-shadow:none!important;
        background:transparent!important;
        white-space:normal!important;
        overflow-wrap:break-word!important;
      }
      .bio-status-cell{min-height:12mm!important;height:12mm!important;display:flex!important;align-items:center!important;justify-content:center!important;background:transparent!important;box-shadow:none!important}
      .bio-status-value{display:none!important}
      .bio-status-symbol,.bio-status-symbol.is-x{color:#000!important;font-size:11px!important;line-height:1!important;font-weight:700!important}
      .bio-signatures{
        width:100%!important;
        display:grid!important;
        grid-template-columns:1fr 1fr!important;
        gap:30mm!important;
        margin:10mm auto 0!important;
        padding:0 8mm!important;
        text-align:center!important;
        font-size:8px!important;
        break-inside:avoid!important;
        page-break-inside:avoid!important;
      }
      .bio-sign-label{
        text-align:left!important;
        margin-bottom:7mm!important;
      }
      .bio-sign-name{
        margin-top:0!important;
        font-size:9px!important;
        font-weight:700!important;
      }
      .bio-sign-role{
        margin-top:2mm!important;
        font-size:8px!important;
        font-style:italic!important;
        font-weight:400!important;
        text-align:center!important;
      }
    `;
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'bio-print-sheet');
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
          throw new Error('Biometric database API is unavailable.');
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
          throw new Error(result?.error||result?.message||'Biometric autosave failed.');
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
        savedState=JSON.stringify(state);

        const recordStatus=document.querySelector('[data-bio-record-status]');
        if(recordStatus){
          recordStatus.classList.remove('is-error');
          recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
        }
        if(status)status.textContent='Saved automatically to Biometric database.';

        publishBiometricAuthoritativeRecord(
          period,
          state,
          currentLastUpdated,
          currentSavedBy,
          result,
          'biometric-authoritative-autosave'
        );
      }catch(error){
        console.error('Biometric dedicated-sheet autosave failed:',error);
        if(status)status.textContent=error?.message||'Autosave failed';
      }
    },500);

    return{success:true,scheduled:true,mode:'direct-api-dedicated-sheet',delayMs:500};
  }
  async function save(){
    const saveButton=editor?.querySelector('[data-bio-save]');
    if(saveButton){
      saveButton.disabled=true;
      saveButton.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i>Saving...';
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

    let result={success:false,synced:false,error:'Biometric database API is unavailable.'};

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
        throw new Error(result?.error||result?.message||'Biometric database save failed.');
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
      savedState=JSON.stringify(state);

      const recordStatus=document.querySelector('[data-bio-record-status]');
      if(recordStatus){
        recordStatus.classList.remove('is-error');
        recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
      }

      if(status)status.textContent='Saved to Biometric database.';
      if(saveButton)saveButton.innerHTML='<i class="fa-solid fa-check"></i>Saved to Database';

      publishBiometricAuthoritativeRecord(
        period,
        state,
        currentLastUpdated,
        currentSavedBy,
        result,
        'biometric-authoritative-save'
      );
    }catch(error){
      result={success:false,synced:false,error:error?.message||'Biometric database save failed.'};
      if(status)status.textContent=result.error;
      if(saveButton)saveButton.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i>Save Failed';
    }

    window.setTimeout(()=>{
      if(saveButton?.isConnected){
        saveButton.disabled=false;
        saveButton.innerHTML='<i class="fa-solid fa-cloud-arrow-up"></i>Save Biometric';
      }
    },1800);

    return result;
  }
  function isMaintenanceDropdown(select){
    if(!(select instanceof HTMLSelectElement)) return false;
    const labels = [...select.options].map(option => option.textContent.trim()).join(' | ');
    return /Weekly IT Monitoring|Building & Grounds Preventive Maintenance|Biometric Preventive Maintenance/i.test(labels);
  }
  function addOption(select){
    if(!isMaintenanceDropdown(select)) return;
    if(![...select.options].some(option => option.value === OPTION_VALUE)){
      const option = document.createElement('option');
      option.value = OPTION_VALUE;
      option.textContent = OPTION_LABEL;
      select.appendChild(option);
    }
    select.dataset.biometricScheduleEnabled = 'true';
  }
  function refreshDropdown(){
    document.querySelectorAll('#app-content select').forEach(addOption);
  }
  function fallbackSelect(){
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Maintenance plan');
    select.innerHTML = '<option value="weekly-it-monitoring">Weekly IT Monitoring</option>';
    return select;
  }
  async function open(sourceSelect){
    const existing = document.getElementById('biometric-schedule-view');
    if(existing){ existing.scrollIntoView({behavior:'smooth', block:'start'}); return; }
    if(!document.getElementById('biometric-schedule-styles')){
      const style = document.createElement('style');
      style.id = 'biometric-schedule-styles';
      style.textContent = styles;
      document.head.appendChild(style);
    }
    registerStructureManager();
    const navigation = window.router?.navigation;
    const liveSelect = sourceSelect instanceof HTMLSelectElement
      ? sourceSelect
      : [...document.querySelectorAll('#app-content select')].find(isMaintenanceDropdown);
    const select = liveSelect || fallbackSelect();
    addOption(select);
    select.value = OPTION_VALUE;
    const stateKey = { 'form-selector': 'admin_maintenance_form',
      'user-maintenance-selector': 'user_maintenance_form' }[select.id];
    if (stateKey && navigation?.view === 'maintenance') {
      window.router.savePageState(stateKey, OPTION_VALUE);
    }
    const message = await load();
    if (navigation && !window.router.isCurrentNavigation(navigation)) return;
    if (liveSelect && (!liveSelect.isConnected || liveSelect.value !== OPTION_VALUE)) return;
    let content = document.getElementById('app-content');
    if(!content){ content = document.createElement('main'); content.id = 'app-content'; document.body.appendChild(content); }
    content.replaceChildren();
    const view = document.createElement('div');
    view.id = 'biometric-schedule-view';
    view.innerHTML = `
      <section class="bio-plan-selector">
        <div class="bio-plan-copy">
          <div class="bio-plan-eyebrow"><i class="fa-solid fa-fingerprint"></i> Biometric Maintenance</div>
          <h2>Biometric Preventive Maintenance</h2>
          <p>Maintain biometric cleaning and wiping by date, Monday through Thursday only.</p>
        </div>
        <div data-bio-plan-select></div>
      </section>
      ${renderRecordBar()}
      <section class="bio-guide-grid">
        <div class="bio-guide-card">
          <div class="bio-guide-icon"><i class="fa-solid fa-calendar-day"></i></div>
          <strong>Daily Maintenance</strong>
          <span>Daily cleaning is monitored by actual calendar date (1–31) using blank, ✓ or X; Friday–Sunday are locked.</span>
        </div>
        <div class="bio-guide-card">
          <div class="bio-guide-icon"><i class="fa-solid fa-calendar-check"></i></div>
          <strong>Working Days</strong>
          <span>Only Monday, Tuesday, Wednesday and Thursday allow checks; other days are disabled.</span>
        </div>
        <div class="bio-guide-card">
          <div class="bio-guide-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
          <strong>Dedicated Database Record</strong>
          <span>Each status change autosaves directly to the dedicated Biometric maintenance database.</span>
        </div>
      </section>
      <section id="biometric-editor">
        <div class="bio-editor-toolbar no-print">
          <div>
            <strong>Biometric Maintenance Worksheet</strong>
            <span>Automatically fits the desktop workspace. Smaller screens may scroll horizontally.</span>
          </div>
          <div class="bio-toolbar-label"><i class="fa-solid fa-table-columns"></i> Dedicated maintenance form</div>
        </div>
        <div class="bio-scroll" data-bio-fit-host><div class="bio-paper" data-bio-fit-sheet></div></div>
        <div class="bio-actions">
          <span class="bio-status" role="status" aria-live="polite"></span>
          <button type="button" class="bio-print-button" data-bio-print><i class="fa-solid fa-print"></i>Print A4</button>
        </div>
      </section>`;
    content.appendChild(view);
    view.querySelector('[data-bio-plan-select]').appendChild(select);
    editor = view.querySelector('#biometric-editor');
    paper = editor.querySelector('.bio-paper');
    status = editor.querySelector('[role="status"]');
    const recordDateInput=view.querySelector('[data-bio-record-date]');
    if(recordDateInput){
      recordDateInput.addEventListener('change',async event=>{
        const recordStatus=view.querySelector('[data-bio-record-status]');
        if(recordStatus){
          recordStatus.classList.remove('is-error');
          recordStatus.textContent='Loading record from database...';
        }
        const loadMessage=await load(event.target.value);
        render();
        bindScreenFit();
        fitScreenForm();
        const refreshedStatus=view.querySelector('[data-bio-record-status]');
        if(refreshedStatus){
          refreshedStatus.textContent=loadMessage;
          refreshedStatus.classList.toggle('is-error',/^Database unavailable/i.test(loadMessage));
        }
        if(status){
          status.textContent=currentRecordFound
            ? 'Loaded saved Biometric record.'
            : 'No saved record for this date.';
        }
      });
    }
    render();
    status.textContent=currentRecordFound
      ? 'Loaded saved Biometric record.'
      : (message.startsWith('Database unavailable') ? message : 'No saved record for this date.');
    const recordStatus=view.querySelector('[data-bio-record-status]');
    if(recordStatus){
      recordStatus.textContent=message;
      recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
    }
    bindScreenFit();
    fitScreenForm();
    paper.addEventListener('click',event=>{
      const cell=event.target.closest('[data-bio-status-cell]');
      if(cell)cycleStatus(cell);
    });
    paper.addEventListener('input', event => {
      const target = event.target.closest('[data-bio-path]');
      if(!target) return;
      update(target.dataset.bioPath, target.innerText);
      paper.querySelectorAll('[data-bio-path]').forEach(element => {
        if(element !== target && element.dataset.bioPath === target.dataset.bioPath) element.textContent = target.innerText;
      });
      status.textContent = 'Unsaved changes';
      scheduleAutoSave();
    });
    paper.addEventListener('paste', event => {
      const target = event.target.closest('[data-bio-path]');
      if(!target) return;
      event.preventDefault();
      const selection = window.getSelection();
      if(!selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const text = document.createTextNode(event.clipboardData.getData('text/plain'));
      range.insertNode(text);
      range.setStartAfter(text);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      target.dispatchEvent(new Event('input', {bubbles:true}));
    });
    editor.addEventListener('click', event => {
      const button = event.target.closest('button');
      if(!button) return;
      const action=button.dataset.bioStructAction;
      if(action){
        const wrap=button.closest('[data-bio-task-index]');
        if(!wrap)return;
        if(action==='toggle'){
          const opened=wrap.classList.toggle('is-open');
          button.setAttribute('aria-expanded',String(opened));
        }else modifyBiometricTask(action,Number(wrap.dataset.bioTaskIndex));
        return;
      }
      if(button.hasAttribute('data-bio-save')) void save();
      if(button.hasAttribute('data-bio-print')) printForm();
    });
    window.scrollTo({top:0, behavior:'smooth'});
  }
  function handleSelection(event){
    const select = event.target;
    if(!(select instanceof HTMLSelectElement) || select.value !== OPTION_VALUE) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(select);
  }
  function install(){
    registerStructureManager();
    startStructurePolling();
    refreshStructureRecords({force:true}).then(()=>{
      if(paper){applyEffectiveStructure(state);render();fitScreenForm();}
    }).catch(error=>console.warn('[Biometric] Initial structure refresh deferred:',error));
    window.setTimeout(registerStructureManager,250);
    document.addEventListener('change', handleSelection, true);
    document.querySelectorAll('[data-open-biometric-schedule]').forEach(button => button.addEventListener('click', () => open()));
    const content = document.getElementById('app-content');
    if(content && typeof MutationObserver === 'function'){
      observer = new MutationObserver(refreshDropdown);
      observer.observe(content, {childList:true, subtree:true});
    }
    refreshDropdown();
    document.getElementById('nav-maintenance')?.addEventListener('click', () => {
      window.setTimeout(refreshDropdown, 0);
      window.setTimeout(refreshDropdown, 250);
    });
  }
  async function applyGpmpStatusUpdate(update={}){
    const section=String(update.section||'').toLowerCase();
    const monthIndex=Number(update.monthIndex),dayIndex=Number(update.dayIndex);
    const date=String(update.date||update.period||'').trim();
    const period=/^\d{4}-\d{2}-\d{2}$/.test(date)?date:getSelectedDate();
    const year=Number(period.slice(0,4));

    if(section!=='daily'||!Number.isInteger(monthIndex)||!Number.isInteger(dayIndex)||
       !validDailyDate(year,monthIndex,dayIndex+1)){
      return {success:false,error:'Only Monday–Thursday dates within the selected year can be checked.'};
    }

    if(typeof api==='undefined'||typeof api.post!=='function'){
      return {success:false,error:'Biometric database API is unavailable.'};
    }
    await refreshStructureRecords().catch(()=>{});

    let sourceState=null;
    try{
      const loaded=await fetchDateRecord(period);
      if(!loaded?.success)return {success:false,error:loaded?.error||'Biometric database load failed.'};
      const candidate=loaded.found?(loaded.data?.data&&typeof loaded.data.data==='object'?loaded.data.data:loaded.data):null;
      sourceState=isValidState(candidate)?candidate:null;
    }catch(error){
      return {success:false,error:'Biometric record could not be loaded: '+String(error?.message||error)};
    }

    const normalized=normalizeLoadedState(sourceState||defaults())||defaults();
    normalized.text.year=String(year);
    applyEffectiveStructure(normalized,year);
    normalized.dailyDates=sanitizedDailyDates(normalized.dailyDates,year);

    const editBasis = JSON.parse(JSON.stringify(normalized));
    const statusValue=normalizeStatus(update.status);
    const taskId=String(update.taskId||update.itemId||PRIMARY_TASK_ID);
    if(taskId===PRIMARY_TASK_ID){
      normalized.dailyDates[monthIndex][dayIndex]=statusValue;
    }else{
      const target=(normalized.extraTasks||[]).find(task=>String(task.id)===taskId&&!task.__deleted);
      if(!target)return{success:false,error:'Selected Biometric task is unavailable.'};
      target.dailyDates[monthIndex][dayIndex]=statusValue;
    }

    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
    const savedAt=new Date().toISOString();
    normalized.savedBy=savedBy;
    normalized.savedAt=savedAt;
    normalized.__record_meta={
      ...(normalized.__record_meta&&typeof normalized.__record_meta==='object'?normalized.__record_meta:{}),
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
      data:normalized
    });

    if (result?.success && result.data) Object.assign(normalized, result.data);
    if(result?.success&&period===getSelectedDate()){
      state=normalized;
      currentRecordFound=true;
      currentLastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||new Date().toISOString();
      currentSavedBy=getSavedByFromRecord(result,state)||savedBy;
      setCachedRecord(period,state,currentLastUpdated,currentSavedBy);
      savedState=JSON.stringify(state);
      if(paper)render();
    }

    if(result?.success){
      const authoritativeRecord=publishBiometricAuthoritativeRecord(
        period,
        normalized,
        currentLastUpdated,
        currentSavedBy,
        result,
        'biometric-admin-override'
      );

      try{
        window.dispatchEvent(new CustomEvent('itsm:biometric-occurrence-saved',{
          detail:{
            formType:FORM_TYPE,
            period,
            monthIndex,
            dayIndex,
            record:authoritativeRecord
          }
        }));
      }catch(error){}
    }

    return result;
  }
  function getGpmpArticleDefinition(){
    const source=state&&isValidState(state)?state:defaults();
    const year=getSelectedYear();
    const activeRows=Number(year)>=2026&&structureReady
      ?getStructurePlan()[0]?.rows||fallbackStructureRows(source)
      :fallbackStructureRows(source);
    const groupByTask=new Map();
    activeRows.forEach(group=>(group.tasks||[]).forEach(task=>groupByTask.set(String(task.id),{
      component:String(group.component||''),componentId:String(group.id||''),
      deleted:group.deleted===true||task.deleted===true
    })));
    return {
      key:'biometric_pm',article:String(source.text?.article||'BIOMETRIC').trim(),
      title:String(source.text?.title||'BIOMETRIC PREVENTIVE MAINTENANCE SCHEDULE').trim(),
      formType:FORM_TYPE,year,
      monthLabels:MONTHS.map((m,i)=>String(source.text?.[`month${i}`]||m).trim()),
      daily:{task:String(source.text?.dailyTask||'Cleaning and wiping of base').trim(),
        dates:sanitizedDailyDates(source.dailyDates,year),legacyMonthly:Array.from({length:12},(_,i)=>normalizeStatus(source.daily?.[i]))},
      tasks:[
        {id:'biometric_task_0001',text:String(source.text?.dailyTask||'').trim(),deleted:source.primaryTaskDeleted===true,
          component:groupByTask.get(PRIMARY_TASK_ID)?.component||DEFAULT_COMPONENT_LABEL,
          componentId:groupByTask.get(PRIMARY_TASK_ID)?.componentId||DEFAULT_COMPONENT_ID,
          dates:sanitizedDailyDates(source.dailyDates,year)},
        ...(source.extraTasks||[]).map(task=>({id:task.id,text:task.text,deleted:task.__deleted===true,
          component:groupByTask.get(String(task.id))?.component||DEFAULT_COMPONENT_LABEL,
          componentId:groupByTask.get(String(task.id))?.componentId||DEFAULT_COMPONENT_ID,
          dates:sanitizedDailyDates(task.dailyDates,year)}))
      ],
      components:cleanStructureRows(activeRows),
      weeklyAllowed:'Monday–Thursday'
    };
  }
  function getDefaultGpmpArticleDefinition(){
    const source=defaults();
    const year=getSelectedYear();
    return {key:'biometric_pm',article:source.text.article,title:source.text.title,formType:FORM_TYPE,year,
      monthLabels:MONTHS,daily:{task:source.text.dailyTask,dates:sanitizedDailyDates(source.dailyDates,year),legacyMonthly:source.daily},
      tasks:[{id:PRIMARY_TASK_ID,text:source.text.dailyTask,deleted:false,
        component:DEFAULT_COMPONENT_LABEL,componentId:DEFAULT_COMPONENT_ID,
        dates:sanitizedDailyDates(source.dailyDates,year)}],
      components:fallbackStructureRows(source),weeklyAllowed:'Monday–Thursday'};
  }
  if(typeof window!=='undefined'&&!window.__itsmBiometricRemoteRecordBound){
    window.__itsmBiometricRemoteRecordBound=true;
    let biometricRemoteRefreshTimer=0;

    window.addEventListener('maintenancecloud:remote-record',event=>{
      const record=event?.detail?.record||event?.detail?.data||null;
      if(!record||typeof record!=='object')return;

      const formType=String(record?.formType||record?.form_type||'').trim();
      if(formType!==FORM_TYPE)return;

      const recordPeriod=String(record?.period||'').trim();
      const selectedYear=getSelectedYear();
      const sameCalendarYear=
        recordPeriod===selectedYear||
        recordPeriod.startsWith(selectedYear+'-');

      if(!sameCalendarYear)return;

      if(biometricRemoteRefreshTimer){
        window.clearTimeout(biometricRemoteRefreshTimer);
      }

      biometricRemoteRefreshTimer=window.setTimeout(async()=>{
        biometricRemoteRefreshTimer=0;
        try{
          const message=await load(getSelectedDate());
          if(paper)render();

          const recordStatus=document.querySelector('[data-bio-record-status]');
          if(recordStatus){
            recordStatus.textContent=message;
            recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
          }

          if(status){
            status.textContent=currentRecordFound
              ?'Loaded updated Biometric record.'
              :'No saved record for this date.';
          }

          console.info('[Biometric] Remote database update applied',{
            selectedDate:getSelectedDate(),
            triggeringPeriod:recordPeriod,
            recordId:String(record?.recordId||record?.record_id||'')
          });
        }catch(error){
          console.error('Biometric remote database refresh failed:',error);
        }
      },180);
    });
  }

  if(typeof window!=='undefined'&&!window.__itsmBiometricDedicatedRefreshBound){
    window.__itsmBiometricDedicatedRefreshBound=true;
    window.addEventListener('itsm:maintenance-refresh',event=>{
      const detail=event?.detail||{};
      if(detail.formType&&String(detail.formType)!==FORM_TYPE)return;

      const source=String(detail.source||'');
      if(source.startsWith('biometric-'))return;

      const period=getSelectedDate();
      load(period).then(message=>{
        if(paper)render();
        const recordStatus=document.querySelector('[data-bio-record-status]');
        if(recordStatus){
          recordStatus.textContent=message;
          recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
        }
      }).catch(error=>{
        console.warn('Biometric refresh after database update failed:',error);
      });
    });
  }

  window.BiometricSchedule = Object.freeze({
    version:MODULE_VERSION,
    scheduleAutoSave,
    cycleStatus,
    open,
    load,
    save,
    getSelectedDate,
    fitScreenForm,
    bindScreenFit,
    applyGpmpStatusUpdate,
    getGpmpArticleDefinition,
    getDefaultGpmpArticleDefinition,
    refreshStructureRecords
  });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();
})();

