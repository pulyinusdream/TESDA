(() => {
  'use strict';
  const STORAGE_KEY = 'itsm.wasteDisposalSchedule.editable.v1';
  const DATE_KEY = 'itsm.wasteDisposalSchedule.editable.v1:selected_date';
  const RECORDS_KEY = 'itsm.wasteDisposalSchedule.editable.v1:records';
  const FORM_TYPE = 'waste_disposal_maintenance';
  const FORM_NAME = 'Waste Disposal Maintenance';
  const PLAN_ID = 'waste_disposal_pm';
  const PRIMARY_TASK_ID = 'waste_task_0001';
  const DEFAULT_COMPONENT_ID = 'waste_component_001';
  const DEFAULT_COMPONENT_LABEL = 'Waste Disposal';
  const OPTION_VALUE = 'waste-disposal-maintenance';
  const OPTION_LABEL = 'Waste Disposal Maintenance';
  const MONTHS = ['JAN.','FEB.','MARCH','APRIL','MAY','JUNE','JULY','AUG.','SEPT.','OCT.','NOV.','DEC.'];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const defaults = () => ({
    text: {
      country: 'Republic of the Philippines',
      agency: 'TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY',
      office: 'ALBAY PROVINCIAL OFFICE',
      address: 'Rawis, Legazpi City',
      title: 'WASTE DISPOSAL MAINTENANCE SCHEDULE',
      yearLabel: 'FOR THE YEAR:',
      year: String(new Date().getFullYear()),
      articlesLabel: 'ARTICLES',
      taskLabel: 'TASK',
      frequencyLabel: 'FREQUENCY',
      article: 'WASTE DISPOSAL',
      task: 'Disposal of garbage/Waste baskets, clean and dry',
      preparedLabel: 'Prepared By:',
      approvedLabel: 'Approved By:',
      preparedName: 'LAURENCE R. ARIMADO',
      preparedRole: '',
      approvedName: 'MARIA BELLBA B. ATIENZA',
      approvedRole: '',
      ...Object.fromEntries(MONTHS.map((month, index) => [`month${index}`, month]))
    },
    weekly: Array.from({length:12},()=>Array(5).fill('')),
    // The original task keeps its historical `weekly` cells and key.
    // Additional tasks have their own independent weekly grids.
    primaryTaskDeleted: false,
    extraTasks: [],
    legacyMonthly: Array(12).fill('')
  });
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
  const MODULE_VERSION = 'waste-disposal-year-effective-structure-pass144';
  let structureSnapshots=new Map();
  let structureSignature='';
  let structureLocalWriteCount=0;
  let structureReady=false;
  let structurePending=null;
  let structureLastChecked=0;
  let structureDraft=null;
  let structureDraftYear='';
  let structurePollingStarted=false;
  const styles = `
    #waste-disposal-view{width:100%;color:#172b45;font:14px Arial,sans-serif}
    #waste-disposal-view *{box-sizing:border-box}
    #waste-disposal-view .waste-plan-selector{
      display:flex;align-items:center;justify-content:space-between;gap:18px;
      margin-bottom:16px;padding:16px;background:#fff;border:1px solid #e2e8f0;
      border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.05)
    }
    #waste-disposal-view .waste-plan-copy{min-width:0}
    #waste-disposal-view .waste-plan-eyebrow{
      display:inline-flex;align-items:center;gap:6px;margin-bottom:4px;padding:4px 9px;
      border:1px solid #dcfce7;border-radius:999px;background:#f0fdf4;color:#15803d;
      font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
    }
    #waste-disposal-view .waste-plan-selector h2{margin:0;font-size:18px;color:#0f172a}
    #waste-disposal-view .waste-plan-selector p{margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5}
    #waste-disposal-view .waste-plan-selector select{
      width:min(420px,100%);min-height:42px;padding:8px 12px;border:1px solid #cbd5e1;
      border-radius:9px;background:#fff;color:#172b45;font:inherit
    }
    #waste-disposal-view .waste-record-bar{
      display:grid;grid-template-columns:minmax(220px,400px) 1fr;gap:12px;align-items:end;
      margin-bottom:16px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;
      border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.04)
    }
    #waste-disposal-view .waste-record-label{
      display:block;margin-bottom:6px;color:#64748b;font-size:10px;font-weight:800;
      text-transform:uppercase;letter-spacing:.05em
    }
    #waste-disposal-view .waste-record-date-wrap{position:relative}
    #waste-disposal-view .waste-record-date-wrap i{
      position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:12px
    }
    #waste-disposal-view .waste-record-date{
      width:100%;height:40px;padding:0 12px 0 36px;border:1px solid #cbd5e1;border-radius:8px;
      background:#fff;color:#334155;font:600 13px Arial,sans-serif;outline:none
    }
    #waste-disposal-view .waste-record-status{
      min-height:64px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#fff
    }
    #waste-disposal-view .waste-record-status-title{
      color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em
    }
    #waste-disposal-view .waste-record-status-text{margin-top:5px;color:#64748b;font-size:12px;font-weight:700}
    #waste-disposal-view .waste-record-status-text.is-error{color:#dc2626}
    #waste-disposal-view .waste-guide-grid{
      display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px
    }
    #waste-disposal-view .waste-guide-card{
      padding:14px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;
      box-shadow:0 1px 3px rgba(15,23,42,.04)
    }
    #waste-disposal-view .waste-guide-card strong{display:block;margin-bottom:4px;color:#1e293b;font-size:12px}
    #waste-disposal-view .waste-guide-card span{color:#64748b;font-size:11px;line-height:1.5}
    #waste-disposal-view .waste-guide-icon{
      display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;
      margin-bottom:8px;border-radius:8px;background:#f1f5f9;color:#475569
    }
    #waste-disposal-editor{
      width:100%;padding:0;border:1px solid #e2e8f0;border-radius:12px;color:#172b45;
      background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);overflow:hidden
    }
    #waste-disposal-editor .waste-editor-toolbar{
      display:flex;align-items:center;justify-content:space-between;gap:12px;
      padding:12px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0
    }
    #waste-disposal-editor .waste-editor-toolbar strong{display:block;color:#1e293b;font-size:12px}
    #waste-disposal-editor .waste-editor-toolbar span{display:block;margin-top:2px;color:#64748b;font-size:11px}
    #waste-disposal-editor .waste-toolbar-label{
      color:#94a3b8;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em
    }
    #waste-disposal-editor button{
      padding:9px 13px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;
      color:#174875;font:inherit;cursor:pointer
    }
    #waste-disposal-editor button:hover{background:#eff6ff}
    #waste-disposal-editor .waste-scroll{overflow-x:auto;overflow-y:hidden;padding:18px}
    #waste-disposal-editor .waste-paper{
      min-width:1050px;max-width:1400px;margin:auto;padding:20px;background:#fff;color:#111827;
      border:1px solid #cbd5e1;border-radius:8px
    }
    #waste-disposal-editor [data-waste-fit-sheet]{transform-origin:top left}
    #waste-disposal-editor [contenteditable]{
      display:block;min-height:24px;padding:4px;white-space:pre-wrap;overflow-wrap:anywhere;
      outline:none;border-radius:4px
    }
    #waste-disposal-editor [contenteditable]:hover{background:#f8fafc}
    #waste-disposal-editor .waste-status-td{padding:6px 4px}
    #waste-disposal-editor .waste-status-cell{display:flex;align-items:center;justify-content:center;width:100%;min-height:32px;padding:0;border:0;border-radius:6px;background:transparent;color:#0f172a;font:800 18px/1 Arial,sans-serif;cursor:pointer}
    #waste-disposal-editor .waste-status-cell:hover{background:#eff6ff}
    #waste-disposal-editor .waste-status-cell.is-checked{background:#ecfdf5;color:#047857}
    #waste-disposal-editor .waste-status-cell.is-x{background:#fef2f2;color:#dc2626}
    #waste-disposal-editor .waste-status-cell:focus{outline:none;box-shadow:inset 0 0 0 1px #93c5fd;background:#eff6ff}
    #waste-disposal-editor .waste-heading{text-align:center;line-height:1.25}
    #waste-disposal-editor .waste-office,#waste-disposal-editor .waste-title{font-weight:700}
    #waste-disposal-editor .waste-title{
      margin-top:18px;font-size:16px;font-weight:800;text-transform:uppercase
    }
    #waste-disposal-editor .waste-year{
      display:flex;justify-content:center;gap:10px;margin:6px 0 22px
    }
    #waste-disposal-editor table{
      width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;line-height:1.35
    }
    #waste-disposal-editor th,#waste-disposal-editor td{
      padding:0;border:1px solid #94a3b8;text-align:center;vertical-align:middle
    }
    #waste-disposal-editor th{background:#f8fafc;color:#475569;font-weight:800}
    #waste-disposal-editor tr:hover td{background:#fafafa}
    #waste-disposal-editor col.waste-article{width:13.5%}
    #waste-disposal-editor col.waste-task{width:18%}
    #waste-disposal-editor col.waste-week{width:5%}
    #waste-disposal-editor .waste-heading-row{height:48px}
    #waste-disposal-editor .waste-month-row{height:54px}
    #waste-disposal-editor .waste-week-row{height:48px}
    #waste-disposal-editor .waste-week-label{font-weight:800;background:#f8fafc}
    #waste-disposal-editor .waste-structure-wrap{position:relative;padding:5px;text-align:left}
    #waste-disposal-editor .waste-structure-toggle{float:right;min-width:30px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#1d4ed8;cursor:pointer}
    #waste-disposal-editor .waste-structure-menu{display:none;clear:both;gap:4px;flex-wrap:wrap;margin-top:6px;padding:5px;border:1px solid #cbd5e1;border-radius:8px;background:#fff}
    #waste-disposal-editor .waste-structure-wrap.is-open .waste-structure-menu{display:flex}
    #waste-disposal-editor .waste-structure-menu button{padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#334155;cursor:pointer;font:700 11px Arial}
    #waste-disposal-editor .waste-structure-menu button[data-waste-struct-action="delete"]{color:#b91c1c}
    #waste-disposal-editor .waste-master-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:#f0fdf4;border-bottom:1px solid #bbf7d0}
    #waste-disposal-editor .waste-master-bar strong{font:700 12px Arial;color:#166534}
    #waste-disposal-editor .waste-general-inline{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;margin:0 0 8px;padding:5px 3px;border-bottom:1px solid #bbf7d0;color:#166534;font:700 11px Arial}
    #waste-disposal-editor .waste-task-name{font-weight:600;overflow-wrap:anywhere}
    #waste-disposal-editor .waste-print-component-label{display:none}
    #waste-disposal-editor .waste-empty-general-row td{background:#f0fdf4;color:#166534}
    #waste-disposal-editor .waste-empty-general-hint{display:block;margin:5px 0;color:#64748b;font:italic 11px Arial}
    #waste-disposal-editor .nmsm-inline-collapse-toggle,#waste-disposal-editor .nmsm-inline-icon-button{width:26px;height:26px;min-width:26px;padding:0;font-size:11px}
    #waste-disposal-editor .nmsm-inline-task-button{min-height:26px;padding:0 8px;font-size:9px}
    #waste-disposal-editor .nmsm-inline-task-button.is-compact{width:26px;padding:0}
    #waste-disposal-editor .waste-legacy-note{margin-top:8px;padding:8px 10px;border:1px solid #fde68a;border-radius:6px;background:#fffbeb;color:#92400e;font-size:10px}
    #waste-disposal-editor .waste-signatures{
      display:grid;grid-template-columns:1fr 1fr;gap:90px;margin-top:36px;padding:0 24px 24px;text-align:center
    }
    #waste-disposal-editor .waste-sign-label{
      text-align:left;color:#64748b;font-size:10px;font-weight:700
    }
    #waste-disposal-editor .waste-sign-name{margin-top:32px;font-weight:800}
    #waste-disposal-editor .waste-sign-role{margin-top:4px;color:#64748b;font-size:11px;font-style:italic}
    #waste-disposal-editor .waste-sign-role [contenteditable]{min-height:20px;padding:3px 4px}
    #waste-disposal-editor .waste-actions{
      display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:14px;
      background:#f8fafc;border-top:1px solid #e2e8f0
    }
    #waste-disposal-editor .waste-actions button{
      min-width:0;padding:10px 15px;border:0;border-radius:9px;color:#fff;
      font-size:12px;font-weight:800;box-shadow:none
    }
    #waste-disposal-editor .waste-actions .waste-print-button{background:#0f172a}
    #waste-disposal-editor .waste-actions .waste-print-button:hover{background:#1e293b}
    #waste-disposal-editor .waste-actions .waste-save-button{background:#2563eb}
    #waste-disposal-editor .waste-actions .waste-save-button:hover{background:#1d4ed8}
    #waste-disposal-editor .waste-actions i{margin-right:7px}
    #waste-disposal-editor .waste-status{
      position:static;width:auto;height:auto;padding:0;margin-right:auto;overflow:visible;
      clip:auto;white-space:normal;border:0;color:#64748b;font-size:11px
    }
    @media(max-width:1000px){
      #waste-disposal-view .waste-record-bar{grid-template-columns:1fr}
      #waste-disposal-view .waste-guide-grid{grid-template-columns:1fr}
    }
    @media(max-width:800px){
      #waste-disposal-view .waste-plan-selector{align-items:stretch;flex-direction:column;gap:12px}
      #waste-disposal-view .waste-plan-selector select{width:100%}
      #waste-disposal-editor .waste-scroll{padding:10px}
      #waste-disposal-editor .waste-paper{width:max-content!important;zoom:1!important}
      #waste-disposal-editor .waste-actions{flex-direction:column;align-items:stretch}
      #waste-disposal-editor .waste-actions .waste-status{order:3}
      #waste-disposal-editor .waste-actions button{width:100%}
    }
    @media print{
      @page{size:A4 landscape;margin:10mm}
      body *{visibility:hidden!important}
      html,body{height:auto!important;overflow:visible!important;background:#fff!important}
      #waste-disposal-editor,#waste-disposal-editor *{visibility:visible!important}
      #waste-disposal-editor{
        position:absolute!important;left:0!important;top:0!important;width:100%!important;
        overflow:visible!important;border:0!important;border-radius:0!important;box-shadow:none!important
      }
      #waste-disposal-editor .waste-editor-toolbar,#waste-disposal-editor .waste-actions,#waste-disposal-editor .waste-structure-controls{display:none!important}
      #waste-disposal-editor .waste-scroll{padding:0;overflow:visible}
      #waste-disposal-editor .waste-paper{
        min-width:0!important;width:100%!important;max-width:none!important;margin:0!important;
        padding:0!important;border:0!important;border-radius:0!important;zoom:1!important
      }
      #waste-disposal-editor .waste-master-bar,#waste-disposal-editor .waste-general-inline{display:none!important}
      #waste-disposal-editor .waste-print-component-label{display:block!important}
      #waste-disposal-editor table{font-size:10px}
      #waste-disposal-editor [contenteditable]{
        min-height:14px;padding:2px;background:transparent!important;box-shadow:none!important
      }
      #waste-disposal-editor .waste-signatures{break-inside:avoid;margin-top:28px}
    }
  `;
  const activeStructureItem=item=>item&&item.deleted!==true&&item.__deleted!==true;
  function canManageStructure(){
    const role=String(window.currentUser?.role||'').trim().toLowerCase();
    return structureReady&&Number(getSelectedYear())>=2026&&
      ['admin','administrator','super admin','superadmin','it focal','it personnel'].includes(role)&&
      !!window.nonITMaintenanceStructureManager;
  }
  function nextComponentId(rows){
    const ids=(rows||[]).map(row=>Number(String(row?.id||'').match(/^waste_component_(\d+)$/)?.[1]||0));
    return 'waste_component_'+String(Math.max(0,...ids)+1).padStart(3,'0');
  }
  function nextTaskId(rows){
    const ids=(rows||[]).flatMap(row=>(row?.tasks||[])
      .map(task=>Number(String(task?.id||'').match(/^waste_task_(\d+)$/)?.[1]||0)));
    return 'waste_task_'+String(Math.max(1,...ids)+1).padStart(4,'0');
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
        {id:PRIMARY_TASK_ID,text:String(source.text?.task||'Disposal of garbage/Waste baskets, clean and dry'),
          deleted:source.primaryTaskDeleted===true},
        ...(source.extraTasks||[]).map((task,index)=>({
          id:String(task.id||'waste_task_'+String(index+2).padStart(4,'0')),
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
    const primaryWeekly=source.weekly;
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
          weekly:prior?.weekly||Array.from({length:12},()=>Array(5).fill(''))
        });
        previous.delete(task.id);
      });
    });
    // Keep orphaned historical status grids without showing them in the active plan.
    previous.forEach(task=>nextExtra.push({...task,__deleted:true}));
    source.text.task=primaryDefinition?.text||source.text.task;
    source.primaryTaskDeleted=!primaryDefinition||primaryDefinition.deleted===true;
    source.weekly=primaryWeekly;
    source.extraTasks=nextExtra;
    source.generalComponents=rows;
    return source;
  }
  function getStructurePlan(){
    const year=getSelectedYear();
    if(structureDraft&&structureDraftYear===year)return structureDraft;
    const master=Number(year)>=2026?effectiveStructure(year):null;
    structureDraft=[{article:String(state.text.article||'WASTE DISPOSAL'),
      rows:master?cleanStructureRows(master.rows):fallbackStructureRows(state)}];
    structureDraftYear=year;
    return structureDraft;
  }
  async function refreshStructureRecords({force=false,rerender=false}={}){
    if(structurePending)return structurePending;
    if(!force&&structureReady&&Date.now()-structureLastChecked<5000)return{success:true,changed:false};
    const getter=typeof api!=='undefined'?(api.getSilent||api.get):null;
    if(typeof getter!=='function')throw new Error('Waste Disposal structure database API is unavailable.');
    const writeCountAtRequest=structureLocalWriteCount;
    structurePending=(async()=>{
      const result=await getter.call(api,'getMaintenanceForms',[
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        '&role=structure','&periodPrefix=STRUCTURE-','&fresh=1',
        `&_=${Date.now()}`
      ].join(''));
      if(!result?.success||!Array.isArray(result.records)){
        throw new Error(result?.message||result?.error||'Unable to load Waste Disposal structure.');
      }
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
          detail:{planId:PLAN_ID,formType:FORM_TYPE,source:'waste-structure-remote'}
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
        console.warn('[Waste Disposal] Structure polling deferred:',error));
    };
    window.addEventListener('focus',check);
    window.setInterval(check,30000);
  }
  function structureAdapter(){
    return {
      getArticles:plan=>Array.isArray(plan)?plan:[],
      getArticleLabel:article=>String(article?.article||'WASTE DISPOSAL'),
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
    if(!canManageStructure())throw new Error('Only Admin / IT Focal may manage Waste Disposal structure.');
    const rows=plan?.[0]?.rows;
    if(!Array.isArray(rows))throw new Error('Waste Disposal structure has no rows.');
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
      data:{effectiveYear:year,plan:[{article:'WASTE DISPOSAL',rows:cleaned}],
        __structure_meta:{revision:expectedRevision,effectiveYear:year,savedBy,savedAt:new Date().toISOString()}}
    });
    if(!response?.success){
      structureDraft=null;
      await refreshStructureRecords({force:true}).catch(()=>{});
      throw new Error(response?.message||response?.error||'Waste Disposal structure could not be saved.');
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
          const attribute=detail.type==='general'?'data-waste-component-id':'data-waste-task-id';
          paper?.querySelector(`[${attribute}="${itemId}"]`)?.scrollIntoView?.({block:'center',behavior:'smooth'});
        },100);
      }
    }
    window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed',{
      detail:{planId:PLAN_ID,formType:FORM_TYPE,effectiveYear:year,revision,source:'waste-structure-save'}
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
    return `<div class="waste-master-bar no-print" data-waste-structure-manager>
      <strong>Waste Disposal General / Task Management</strong>
      ${manager.renderButtons(PLAN_ID,{addLabel:'Add Waste Disposal Item',deleteLabel:'Delete Item'})}
    </div>`;
  }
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

  function publishWasteAuthoritativeRecord(
    period,
    value,
    lastUpdated='',
    savedBy='',
    result=null,
    source='waste-disposal-authoritative-save'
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
        console.warn('Waste Disposal realtime broadcast failed:',error);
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
  function normalizeLoadedState(value){
    if(!value?.text)return null;
    const next=JSON.parse(JSON.stringify(value));
    next.text.year=getSelectedYear();
    next.primaryTaskDeleted=value.primaryTaskDeleted===true;
    next.extraTasks=Array.isArray(value.extraTasks)?value.extraTasks
      .filter(task=>task&&typeof task==='object')
      .map((task,index)=>({
        id:String(task.id||`waste_task_${String(index+2).padStart(4,'0')}`),
        text:String(task.text||''),
        __deleted:task.__deleted===true,
        weekly:Array.from({length:12},(_,m)=>Array.from({length:5},(_,w)=>normalizeStatus(task.weekly?.[m]?.[w])))
      })):[];
    next.generalComponents=Array.isArray(value.generalComponents)
      ?cleanStructureRows(value.generalComponents):[];

    // Current model: 12 months x W1-W5.
    if(Array.isArray(value.weekly) && value.weekly.length===12){
      next.weekly=Array.from({length:12},(_,m)=>
        Array.from({length:5},(_,w)=>normalizeStatus(value.weekly?.[m]?.[w]))
      );
      next.legacyMonthly=Array.from({length:12},(_,m)=>
        normalizeStatus(value.legacyMonthly?.[m])
      );
      return next;
    }

    // Backward compatibility: older records stored one status per month in `frequency`.
    if(Array.isArray(value.frequency) && value.frequency.length===12){
      next.weekly=Array.from({length:12},()=>Array(5).fill(''));
      next.legacyMonthly=Array.from({length:12},(_,m)=>normalizeStatus(value.frequency?.[m]));
      delete next.frequency;
      return next;
    }

    return null;
  }
  function renderRecordBar(){
    const selectedDate=getSelectedDate();
    const recordText=currentRecordFound
      ? formatRecordStatusLine(currentLastUpdated,currentSavedBy)
      : 'No saved record for this date';
    return `
      <section class="waste-record-bar">
        <label>
          <span class="waste-record-label">Viewing Date</span>
          <div class="waste-record-date-wrap">
            <i class="fa-regular fa-calendar"></i>
            <input type="date" class="waste-record-date" data-waste-record-date value="${escapeHtml(selectedDate)}">
          </div>
        </label>
        <div class="waste-record-status">
          <div class="waste-record-status-title">Record Status</div>
          <div class="waste-record-status-text" data-waste-record-status>${escapeHtml(recordText)}</div>
        </div>
      </section>`;
  }
  function withTimeout(promise,timeoutMs=12000){
    return Promise.race([
      promise,
      new Promise((_,reject)=>window.setTimeout(
        ()=>reject(new Error('Waste Disposal database request timed out.')),
        timeoutMs
      ))
    ]);
  }
  function getWasteRecordPayload(record){
    const raw=record?.data;
    if(raw?.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))return raw.data;
    return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:null;
  }

  function getWasteActivityCount(value){
    const candidate=normalizeLoadedState(value);
    if(!candidate)return 0;
    let count=0;
    candidate.weekly.forEach(month=>month.forEach(statusValue=>{
      if(normalizeStatus(statusValue))count+=1;
    }));
    candidate.extraTasks.filter(task=>!task.__deleted).forEach(task=>task.weekly.forEach(month=>month.forEach(value=>{
      if(normalizeStatus(value))count+=1;
    })));
    return count;
  }

  function getWasteRecordUpdatedAt(record){
    return String(
      record?.lastUpdated||
      record?.last_updated||
      record?.updatedAt||
      record?.updated_at||
      ''
    );
  }

  async function fetchDateRecord(period,options={}){
    const role='shared';
    const selectedPeriod=String(period||'').trim();
    const selectedYear=/^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod)
      ?selectedPeriod.slice(0,4)
      :(/^\d{4}$/.test(selectedPeriod)?selectedPeriod:getSelectedYear());

    const background=options?.background===true;
    const timeoutMs=background?10000:15000;

    const getter=
      typeof api!=='undefined'&&typeof api.getSilent==='function'
        ?api.getSilent.bind(api)
        :(typeof api!=='undefined'&&typeof api.get==='function'
          ?api.get.bind(api)
          :null);

    if(!getter){
      return{
        success:false,
        found:false,
        error:'Waste Disposal database API is unavailable.'
      };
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
        timeoutMs
      );

      if(!list?.success||!Array.isArray(list.records)){
        return{
          success:false,
          found:false,
          error:list?.error||list?.message||'Waste Disposal database request failed.'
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
          const data=getWasteRecordPayload(record);
          return{
            record,
            data,
            period:String(record?.period||'').trim(),
            updatedAt:getWasteRecordUpdatedAt(record),
            activityCount:data&&typeof data==='object'?getWasteActivityCount(data):0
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
          sourceSheet:'Waste_Disposal_Monitoring'
        };
      }

      const meaningfulCandidates=candidates.filter(item=>item.activityCount>0);
      const selected=meaningfulCandidates[0]||candidates[0];
      const sourceRecord=selected.record;

      console.info('[Waste Disposal] Dedicated database snapshot selected',{
        year:selectedYear,
        requestedPeriod:selectedPeriod,
        sourceSheet:String(sourceRecord?.sourceSheet||'Waste_Disposal_Monitoring'),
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
        sourceSheet:String(sourceRecord?.sourceSheet||'Waste_Disposal_Monitoring'),
        data:selected.data,
        source:selected.period===selectedYear?'waste-disposal-year-record':'waste-disposal-dated-history'
      };
    }catch(error){
      if(!background)console.warn('Waste Disposal dedicated-sheet load failed.',error);
      return{
        success:false,
        found:false,
        error:error?.message||'Waste Disposal database request failed.'
      };
    }
  }

  function field(path,value,label){
    return `<span contenteditable="true" role="textbox" aria-multiline="true" aria-label="${escapeHtml(label||path)}" data-waste-path="${escapeHtml(path)}">${escapeHtml(value)}</span>`;
  }
  function normalizeStatus(value){
    const v=String(value??'').trim().toLowerCase();
    if(!v)return'';
    if(['✓','✔','check','checked','yes','true','1','ok'].includes(v))return'checked';
    if(['x','✕','✖','no','false','0'].includes(v))return'x';
    return'';
  }
  function getStatusMark(value){
    const v=normalizeStatus(value);
    return v==='checked'?'✓':v==='x'?'X':'';
  }
  function nextStatus(value){
    const v=normalizeStatus(value);
    if(!v)return'checked';
    if(v==='checked')return'x';
    return'';
  }
  function statusField(path,value,label){
    const normalized=normalizeStatus(value);
    const stateClass=normalized?` is-${normalized}`:'';
    return `<button type="button" class="waste-status-cell${stateClass}" aria-label="${escapeHtml(label||path)}" data-waste-status-path="${escapeHtml(path)}" data-waste-state="${normalized}">${getStatusMark(normalized)}</button>`;
  }
  function textField(key){return field(`text.${key}`,state.text[key],key);}
  function update(path, value){
    const parts = path.split('.');
    let target = state;
    parts.slice(0, -1).forEach(part => { target = target[part]; });
    target[parts.at(-1)] = value;
  }
  function getWeekCount(monthIndex,year=Number(getSelectedYear())){
    const days=new Date(Number(year),monthIndex+1,0).getDate();
    return days>=29?5:4;
  }

  function visibleWasteTasks(){
    const rows=[];
    if(!state.primaryTaskDeleted)rows.push({id:PRIMARY_TASK_ID,index:-1,text:state.text.task,weekly:state.weekly});
    state.extraTasks.forEach((task,index)=>{
      if(!task.__deleted)rows.push({id:task.id,index,text:task.text,weekly:task.weekly});
    });
    if(Number(getSelectedYear())<2026||!structureReady)return rows;
    const byId=new Map(rows.map(task=>[String(task.id),task]));
    const ordered=[];
    (getStructurePlan()[0]?.rows||[]).filter(activeStructureItem).forEach((group,componentIndex)=>{
      let firstInComponent=true;
      (group.tasks||[]).filter(activeStructureItem).forEach(task=>{
        const live=byId.get(String(task.id));
        if(!live)return;
        ordered.push({...live,component:group.component,componentId:group.id,
          componentIndex,firstInComponent});
        firstInComponent=false;
        byId.delete(String(task.id));
      });
    });
    return ordered;
  }

  function wasteTaskControls(index,taskId){
    if(Number(getSelectedYear())>=2026){
      if(!canManageStructure())return'';
      const location=getStructurePosition(taskId);
      return location?window.nonITMaintenanceStructureManager.renderInlineTaskActions(PLAN_ID,location):'';
    }
    return `<div class="waste-structure-controls waste-structure-wrap" data-waste-task-index="${index}">
      <button type="button" class="waste-structure-toggle" data-waste-struct-action="toggle" aria-label="Task actions" aria-expanded="false">•••</button>
      <div class="waste-structure-menu">
        <button type="button" data-waste-struct-action="edit" title="Edit task">✎</button>
        <button type="button" data-waste-struct-action="add">+ Task</button>
        <button type="button" data-waste-struct-action="delete" title="Delete task">✕</button>
      </div>
    </div>`;
  }

  function modifyWasteTask(action,index){
    if(Number(getSelectedYear())>=2026){
      window.alert('Use the General / Task Management controls for this year.');
      return;
    }
    if(action==='add'){
      const label=String(window.prompt('New Waste Disposal maintenance task:')||'').trim();
      if(!label)return;
      const max=state.extraTasks.reduce((highest,task)=>Math.max(highest,Number(String(task.id||'').match(/waste_task_(\d+)/)?.[1]||0)),1);
      state.extraTasks.push({id:`waste_task_${String(max+1).padStart(4,'0')}`,text:label,__deleted:false,weekly:Array.from({length:12},()=>Array(5).fill(''))});
    }else if(action==='edit'){
      const task=index===-1?{text:state.text.task}:state.extraTasks[index];
      if(!task)return;
      const label=String(window.prompt('Edit Waste Disposal maintenance task:',task.text)||'').trim();
      if(!label)return;
      if(index===-1)state.text.task=label;
      else state.extraTasks[index].text=label;
    }else if(action==='delete'){
      if(visibleWasteTasks().length<=1){window.alert('At least one active maintenance task is required.');return;}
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
    return `<div class="waste-general-inline" data-waste-component-id="${escapeHtml(group.id)}">
      <span>General: ${escapeHtml(group.component)}</span>
      ${canManageStructure()?manager.renderInlineComponentActions(PLAN_ID,
        {articleIndex:0,componentIndex},
        {compact:true,showAddGeneral:true,showAddTask:true}):''}
    </div>`;
  }

  function render(){
    const monthHeaders = MONTHS.map((unused, index) => `<th>${textField(`month${index}`)}</th>`).join('');
    const tasks=visibleWasteTasks();
    const usesMaster=Number(getSelectedYear())>=2026&&structureReady;
    const groups=usesMaster?(getStructurePlan()[0]?.rows||[]).filter(activeStructureItem):[];
    const emptyGroups=usesMaster?groups.filter(group=>
      !tasks.some(task=>task.componentId===group.id)):[];
    const totalRows=tasks.length*5+emptyGroups.length;
    let articleRendered=false;
    const articleCell=()=>{
      if(articleRendered)return'';
      articleRendered=true;
      return `<td rowspan="${Math.max(1,totalRows)}">${textField('article')}</td>`;
    };
    const taskRows=task=>Array.from({length:5},(_,weekIndex)=>{
      const cells=Array.from({length:12},(_,monthIndex)=>{
        const valid=weekIndex<getWeekCount(monthIndex);
        if(!valid)return `<td class="waste-status-td" style="background:#f1f5f9;color:#94a3b8" title="${MONTHS[monthIndex]} has no W${weekIndex+1}">—</td>`;
        const value=task.weekly?.[monthIndex]?.[weekIndex]||'';
        const path=task.index===-1?`weekly.${monthIndex}.${weekIndex}`:`extraTasks.${task.index}.weekly.${monthIndex}.${weekIndex}`;
        return `<td class="waste-status-td">${statusField(path,value,`${task.text} · ${MONTHS[monthIndex]} W${weekIndex+1}`)}</td>`;
      }).join('');
      const taskLabel=usesMaster
        ?`${task.firstInComponent?renderGeneralHeading(
          {id:task.componentId,component:task.component},task.componentIndex):''}
          <div class="waste-task-name" data-waste-task-id="${escapeHtml(task.id)}">${escapeHtml(task.text)}</div>`
        :(task.index===-1?textField('task'):field(`extraTasks.${task.index}.text`,task.text,'Task'));
      return `<tr class="waste-week-row">
        ${articleCell()}
        ${weekIndex===0?`<td rowspan="5">${taskLabel}
          ${task.component?`<small class="waste-print-component-label">${escapeHtml(task.component)}</small>`:''}
          ${wasteTaskControls(task.index,task.id)}</td>`:''}
        <th class="waste-week-label">W${weekIndex+1}</th>${cells}
      </tr>`;
    }).join('');
    const emptyGroupRow=(group,componentIndex)=>`<tr class="waste-empty-general-row" data-waste-general-placeholder="${escapeHtml(group.id)}">
      ${articleCell()}
      <td>${renderGeneralHeading(group,componentIndex)}
        <small class="waste-print-component-label">${escapeHtml(group.component)}</small>
        <em class="waste-empty-general-hint">No task yet — use + Task to add one.</em>
      </td>
      <th class="waste-week-label">—</th><td colspan="12">—</td>
    </tr>`;
    const weeklyRows=usesMaster
      ?groups.map((group,componentIndex)=>{
        const groupTasks=tasks.filter(task=>task.componentId===group.id);
        return groupTasks.length?groupTasks.map(taskRows).join(''):emptyGroupRow(group,componentIndex);
      }).join('')
      :tasks.map(taskRows).join('');

    const legacyValues=Array.isArray(state.legacyMonthly)?state.legacyMonthly:[];
    const hasLegacy=legacyValues.some(value=>normalizeStatus(value));
    const legacyNote=hasLegacy
      ? `<div class="waste-legacy-note">Historical month-only statuses from the previous version are preserved separately and do not count as weekly completion.</div>`
      : '';

    paper.innerHTML = `
      <div class="waste-heading">
        ${textField('country')}${textField('agency')}
        <div class="waste-office">${textField('office')}</div>
        ${textField('address')}
        <div class="waste-title">${textField('title')}</div>
        <div class="waste-year">${textField('yearLabel')}${textField('year')}</div>
      </div>
      ${renderStructureManager()}
      <table aria-label="Waste disposal maintenance schedule">
        <colgroup><col class="waste-article"><col class="waste-task"><col class="waste-week"><col span="12"></colgroup>
        <tbody>
          <tr class="waste-heading-row"><th rowspan="2">${textField('articlesLabel')}</th><th rowspan="2">${textField('taskLabel')}</th><th rowspan="2">WEEK</th><th colspan="12">FREQUENCY - WEEKLY</th></tr>
          <tr class="waste-month-row">${monthHeaders}</tr>
          ${weeklyRows}
        </tbody>
      </table>
      ${legacyNote}
      <div class="waste-signatures">
        <div>
          <div class="waste-sign-label">${textField('preparedLabel')}</div>
          <div class="waste-sign-name">${field('text.preparedName',state.text.preparedName,'Prepared By name')}</div>
          <div class="waste-sign-role">${field('text.preparedRole',state.text.preparedRole,'Prepared By designation')}</div>
        </div>
        <div>
          <div class="waste-sign-label">${textField('approvedLabel')}</div>
          <div class="waste-sign-name">${field('text.approvedName',state.text.approvedName,'Approved By name')}</div>
          <div class="waste-sign-role">${field('text.approvedRole',state.text.approvedRole,'Approved By designation')}</div>
        </div>
      </div>`;
  }
  function fitScreenForm(){
    const host=document.querySelector('[data-waste-fit-host]');
    const sheet=document.querySelector('[data-waste-fit-sheet]');
    const table=sheet?.querySelector('table');
    if(!host||!sheet||!table)return;
    sheet.style.zoom='1';
    sheet.style.width='100%';
    const availableWidth=Math.max(320,host.clientWidth-2);
    const naturalWidth=Math.max(table.scrollWidth,sheet.scrollWidth,1);
    let scale=Math.min(1,availableWidth/naturalWidth);
    if(window.innerWidth>=900){
      scale=Math.max(scale,0.80);
    }else{
      scale=1;
    }
    sheet.style.zoom=String(scale);
    sheet.style.width=scale<1?`${100/scale}%`:'100%';
  }
  function bindScreenFit(){
    if(window.__wasteDisposalFitHandler){
      window.removeEventListener('resize',window.__wasteDisposalFitHandler);
    }
    window.__wasteDisposalFitHandler=()=>{
      window.requestAnimationFrame(()=>fitScreenForm());
    };
    window.addEventListener('resize',window.__wasteDisposalFitHandler);
  }
  function isValidState(value){
    if(!value?.text)return false;
    const weeklyValid=Array.isArray(value.weekly)&&value.weekly.length===12&&value.weekly.every(month=>Array.isArray(month)&&month.length===5);
    const legacyValid=Array.isArray(value.frequency)&&value.frequency.length===12;
    return weeklyValid||legacyValid;
  }
  async function load(date=getSelectedDate(),options={}){
    const period=String(date||'').trim();
    const background=options?.background===true||!document.getElementById('waste-disposal-view');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(period))return 'Invalid record date.';
    saveSelectedDate(period);
    const sequence=++loadSequence;
    state=defaults();
    state.text.year=getSelectedYear();
    let message='No saved record for this date.';
    let loadedState=null;
    let found=false;
    let lastUpdated='';
    let savedBy='';
    let loadError='';
    if(Number(getSelectedYear())>=2026){
      try{await refreshStructureRecords({force:true});}
      catch(error){
        console.warn('[Waste Disposal] Structure refresh unavailable; preserving dated records:',error);
      }
    }
    if(sequence!==loadSequence)return 'Superseded by a newer request.';
    try{
      const result=await fetchDateRecord(period,{background});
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
        loadError=result?.error||result?.message||'The database did not return a valid Waste Disposal response.';
      }
    }catch(error){
      if(!background)console.error('Waste Disposal database load failed:',error);
      loadError=error?.message||'Unable to load Waste Disposal from the database.';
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
      alert('Waste Disposal Maintenance Schedule is not available for printing.');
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
    clone.removeAttribute('data-waste-fit-sheet');
    clone.querySelectorAll('.waste-structure-controls,[data-waste-structure-manager],.nmsm-inline-structure-actions').forEach(element=>element.remove());
    // Convert editable spans to plain printable text.
clone.querySelectorAll('[contenteditable]').forEach(el=>{
      el.removeAttribute('contenteditable');
      el.removeAttribute('role');
      el.removeAttribute('aria-multiline');
      el.removeAttribute('data-waste-path');
    });
    clone.querySelectorAll('[data-waste-status-path]').forEach(el=>{
      const span=document.createElement('span');
      span.textContent=getStatusMark(el.dataset.wasteState||'');
      span.className='waste-status-print';
      el.replaceWith(span);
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
      .waste-print-sheet{
        width:220mm;
        max-width:220mm;
        margin:0 auto;
        padding-top:5mm;
      }
      .waste-paper{
        width:100%!important;
        min-width:0!important;
        max-width:none!important;
        margin:0 auto!important;
        padding:0!important;
        border:0!important;
        background:#fff!important;
        color:#000!important;
      }
      .waste-heading{
        width:100%!important;
        margin:0 auto 5mm!important;
        text-align:center!important;
        line-height:1.2!important;
      }
      .waste-heading>span,
      .waste-office{
        display:block!important;
        margin:.3px 0!important;
        font-size:8px!important;
      }
      .waste-office{
        font-weight:700!important;
      }
      .waste-title{
        margin-top:3mm!important;
        font-size:12px!important;
        font-weight:700!important;
      }
      .waste-year{
        display:flex!important;
        justify-content:center!important;
        align-items:center!important;
        gap:2mm!important;
        margin:1.5mm 0 5mm!important;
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
      col.waste-article{width:22mm!important}
      col.waste-task{width:28mm!important}
      .waste-heading-row{height:14mm!important}
      .waste-month-row{height:12mm!important}
      .waste-week-row{height:9mm!important}
      [contenteditable],[data-waste-path]{
        display:block!important;
        min-height:0!important;
        padding:0!important;
        outline:0!important;
        box-shadow:none!important;
        background:transparent!important;
        white-space:normal!important;
        overflow-wrap:break-word!important;
      }
      .waste-status-print{display:block!important;font:700 11px/1 Arial,sans-serif!important;color:#000!important}
      .waste-general-inline{display:none!important}
      .waste-print-component-label{display:block!important;font:700 7px Arial,sans-serif!important;margin-top:2px!important}
      .waste-empty-general-hint{display:block!important;font:italic 7px Arial,sans-serif!important}
      .waste-signatures{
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
      .waste-sign-label{
        text-align:left!important;
        margin-bottom:7mm!important;
      }
      .waste-sign-name{
        margin-top:0!important;
        font-size:9px!important;
        font-weight:700!important;
      }
      .waste-sign-role{
        margin-top:2mm!important;
        font-size:8px!important;
        font-style:italic!important;
        font-weight:400!important;
        text-align:center!important;
      }
    `;
    window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'waste-print-sheet');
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
          throw new Error('Waste Disposal database API is unavailable.');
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
          throw new Error(result?.error||result?.message||'Waste Disposal autosave failed.');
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

        const recordStatus=document.querySelector('[data-waste-record-status]');
        if(recordStatus){
          recordStatus.classList.remove('is-error');
          recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
        }
        if(status)status.textContent='Saved automatically to Waste Disposal database.';

        publishWasteAuthoritativeRecord(
          period,
          state,
          currentLastUpdated,
          currentSavedBy,
          result,
          'waste-disposal-authoritative-autosave'
        );
      }catch(error){
        console.error('Waste Disposal dedicated-sheet autosave failed:',error);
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
    const saveButton=editor?.querySelector('[data-waste-save]');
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

    let result={
      success:false,
      synced:false,
      error:'Waste Disposal database API is unavailable.'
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
        throw new Error(result?.error||result?.message||'Waste Disposal database save failed.');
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

      const recordStatus=document.querySelector('[data-waste-record-status]');
      if(recordStatus){
        recordStatus.classList.remove('is-error');
        recordStatus.textContent=formatRecordStatusLine(currentLastUpdated,currentSavedBy);
      }

      if(status)status.textContent='Saved to Waste Disposal database.';
      if(saveButton)saveButton.innerHTML='<i class="fa-solid fa-check"></i>Saved to Database';

      publishWasteAuthoritativeRecord(
        period,
        state,
        currentLastUpdated,
        currentSavedBy,
        result,
        'waste-disposal-authoritative-save'
      );
    }catch(error){
      result={
        success:false,
        synced:false,
        error:error?.message||'Waste Disposal database save failed.'
      };
      if(status)status.textContent=result.error;
      if(saveButton)saveButton.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i>Save Failed';
    }

    window.setTimeout(()=>{
      if(saveButton?.isConnected){
        saveButton.disabled=false;
        saveButton.innerHTML='<i class="fa-solid fa-cloud-arrow-up"></i>Save Waste Disposal';
      }
    },1800);

    return result;
  }

  function isMaintenanceDropdown(select){
    if(!(select instanceof HTMLSelectElement)) return false;
    const labels = [...select.options].map(option => option.textContent.trim()).join(' | ');
    return /Weekly IT Monitoring|Building & Grounds Preventive Maintenance|Biometric Preventive Maintenance|Waste Disposal Maintenance/i.test(labels);
  }
  function addOption(select){
    if(!isMaintenanceDropdown(select)) return;
    if(![...select.options].some(option => option.value === OPTION_VALUE)){
      const option = document.createElement('option');
      option.value = OPTION_VALUE;
      option.textContent = OPTION_LABEL;
      select.appendChild(option);
    }
    select.dataset.wasteDisposalEnabled = 'true';
  }
  function refreshDropdown(){ document.querySelectorAll('#app-content select').forEach(addOption); }
  function fallbackSelect(){
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Maintenance plan');
    select.innerHTML = '<option value="weekly-it-monitoring">Weekly IT Monitoring</option>';
    return select;
  }
  async function open(sourceSelect){
    const existing = document.getElementById('waste-disposal-view');
    if(existing){ existing.scrollIntoView({behavior:'smooth', block:'start'}); return; }
    if(!document.getElementById('waste-disposal-styles')){
      const style = document.createElement('style');
      style.id = 'waste-disposal-styles';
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
    view.id = 'waste-disposal-view';
    view.innerHTML = `
      <section class="waste-plan-selector">
        <div class="waste-plan-copy">
          <div class="waste-plan-eyebrow"><i class="fa-solid fa-trash-can"></i> Waste Maintenance</div>
          <h2>Waste Disposal Maintenance</h2>
          <p>Maintain the weekly waste disposal schedule using W1–W5 for every month. Records save directly to the dedicated Waste Disposal database sheet.</p>
        </div>
        <div data-waste-plan-select></div>
      </section>
      ${renderRecordBar()}
      <section class="waste-guide-grid">
        <div class="waste-guide-card">
          <div class="waste-guide-icon"><i class="fa-solid fa-calendar-day"></i></div>
          <strong>Weekly Frequency</strong>
          <span>Waste disposal is tracked weekly using W1–W5 for each month. A fifth week is disabled when the month has no day 29.</span>
        </div>
        <div class="waste-guide-card">
          <div class="waste-guide-icon"><i class="fa-solid fa-pen-to-square"></i></div>
          <strong>Editable Worksheet</strong>
          <span>Headings and signatories remain editable. Admin / IT Personnel manage General and Task labels using the controls in the schedule.</span>
        </div>
        <div class="waste-guide-card">
          <div class="waste-guide-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
          <strong>Dedicated Database Record</strong>
          <span>Saves directly to the Waste_Disposal_Monitoring worksheet. Browser storage is not used as the live maintenance database.</span>
        </div>
      </section>
      <section id="waste-disposal-editor">
        <div class="waste-editor-toolbar no-print">
          <div>
            <strong>Waste Disposal Worksheet</strong>
            <span>Automatically fits the desktop workspace. Smaller screens may scroll horizontally.</span>
          </div>
          <div class="waste-toolbar-label"><i class="fa-solid fa-table-columns"></i> Dedicated maintenance form</div>
        </div>
        <div class="waste-scroll" data-waste-fit-host><div class="waste-paper" data-waste-fit-sheet></div></div>
        <div class="waste-actions">
          <span class="waste-status" role="status" aria-live="polite"></span>
          <button type="button" class="waste-print-button" data-waste-print><i class="fa-solid fa-print"></i>Print A4</button>
</div>
      </section>`;
    content.appendChild(view);
    view.querySelector('[data-waste-plan-select]').appendChild(select);
    editor = view.querySelector('#waste-disposal-editor');
    paper = editor.querySelector('.waste-paper');
    status = editor.querySelector('[role="status"]');
    const recordDateInput=view.querySelector('[data-waste-record-date]');
    if(recordDateInput){
      recordDateInput.addEventListener('change',async event=>{
        const recordStatus=view.querySelector('[data-waste-record-status]');
        if(recordStatus){
          recordStatus.classList.remove('is-error');
          recordStatus.textContent='Loading record from database...';
        }
        const loadMessage=await load(event.target.value);
        render();
        bindScreenFit();
        fitScreenForm();
        const refreshedStatus=view.querySelector('[data-waste-record-status]');
        if(refreshedStatus){
          refreshedStatus.textContent=loadMessage;
          refreshedStatus.classList.toggle('is-error',/^Database unavailable/i.test(loadMessage));
        }
        if(status){
          status.textContent=currentRecordFound
            ? 'Loaded saved Waste Disposal record.'
            : 'No saved record for this date.';
        }
      });
    }
    render();
    status.textContent=currentRecordFound
      ? 'Loaded saved Waste Disposal record.'
      : (message.startsWith('Database unavailable') ? message : 'No saved record for this date.');
    const recordStatus=view.querySelector('[data-waste-record-status]');
    if(recordStatus){
      recordStatus.textContent=message;
      recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
    }
    bindScreenFit();
    fitScreenForm();
paper.addEventListener('input',event=>{
      const target=event.target.closest('[data-waste-path]');
      if(!target||target.hasAttribute('data-waste-status-path'))return;
      update(target.dataset.wastePath,target.innerText);
      paper.querySelectorAll('[data-waste-path]').forEach(element=>{
        if(element!==target&&element.dataset.wastePath===target.dataset.wastePath)element.textContent=target.innerText;
      });
      status.textContent='Unsaved changes';
      scheduleAutoSave();
    });
    paper.addEventListener('paste', event => {
      const target = event.target.closest('[data-waste-path]');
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
paper.addEventListener('click',event=>{
      const cell=event.target.closest('[data-waste-status-path]');
      if(!cell)return;
      const path=cell.dataset.wasteStatusPath;
      const next=nextStatus(cell.dataset.wasteState||'');
      cell.dataset.wasteState=next;
      cell.classList.toggle('is-checked',next==='checked');
      cell.classList.toggle('is-x',next==='x');
      cell.textContent=getStatusMark(next);
      update(path,next);
      status.textContent='Unsaved changes';
      scheduleAutoSave();
    });
    editor.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button||button.hasAttribute('data-waste-status-path'))return;
      const action=button.dataset.wasteStructAction;
      if(action){
        const wrap=button.closest('[data-waste-task-index]');
        if(!wrap)return;
        if(action==='toggle'){
          const open=wrap.classList.toggle('is-open');
          button.setAttribute('aria-expanded',String(open));
        }else modifyWasteTask(action,Number(wrap.dataset.wasteTaskIndex));
        return;
      }
      if(button.hasAttribute('data-waste-save'))void save();
      if(button.hasAttribute('data-waste-print'))printForm();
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
    }).catch(error=>console.warn('[Waste Disposal] Initial structure refresh deferred:',error));
    window.setTimeout(registerStructureManager,250);
    document.addEventListener('change', handleSelection, true);
    document.querySelectorAll('[data-open-waste-disposal]').forEach(button => button.addEventListener('click', () => open()));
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
  function normalizeGpmpStatus(value){const v=normalizeStatus(value);return v==='x'?'x':v==='checked'?'checked':'';}
  async function applyGpmpStatusUpdate(update={}){
    const monthIndex=Number(update.monthIndex);
    const weekIndex=Number(update.weekIndex);
    const statusValue=normalizeGpmpStatus(update.status);
    const requestedDate=String(update.date||update.period||'').trim();
    const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:getSelectedDate();

    if(!Number.isInteger(monthIndex)||monthIndex<0||monthIndex>11){
      return{success:false,synced:false,error:'Invalid Waste Disposal GPMP month target.'};
    }
    if(!Number.isInteger(weekIndex)||weekIndex<0||weekIndex>4){
      return{success:false,synced:false,error:'Invalid Waste Disposal GPMP week target.'};
    }

    const targetYear=Number(period.slice(0,4));
    if(weekIndex>=getWeekCount(monthIndex,targetYear)){
      return{success:false,synced:false,error:'Selected week is not available for that month.'};
    }

    if(typeof api==='undefined'||typeof api.post!=='function'){
      return{success:false,synced:false,error:'Waste Disposal database API is unavailable.'};
    }
    await refreshStructureRecords().catch(()=>{});

    let sourceState=null;
    try{
      const current=await fetchDateRecord(period);
      if(current?.success&&current?.found&&current?.data&&typeof current.data==='object'){
        const candidate=current.data.data&&typeof current.data.data==='object'&&!Array.isArray(current.data.data)
          ? current.data.data
          : current.data;
        sourceState=normalizeLoadedState(candidate);
      }
    }catch(error){
      console.warn('Waste Disposal GPMP source refresh failed before update:',error);
    }

    const next=sourceState||defaults();
    next.text.year=String(targetYear);
    applyEffectiveStructure(next,targetYear);
    next.weekly=Array.from({length:12},(_,m)=>
      Array.from({length:5},(_,w)=>normalizeGpmpStatus(next.weekly?.[m]?.[w]))
    );
    next.legacyMonthly=Array.from({length:12},(_,m)=>normalizeGpmpStatus(next.legacyMonthly?.[m]));
    const editBasis = JSON.parse(JSON.stringify(next));
    const taskId=String(update.taskId||update.itemId||PRIMARY_TASK_ID);
    if(taskId===PRIMARY_TASK_ID){
      if(next.primaryTaskDeleted){
        return{success:false,error:'Selected Waste Disposal task is not active.'};
      }
      next.weekly[monthIndex][weekIndex]=statusValue;
    }else{
      const target=(next.extraTasks||[]).find(task=>String(task.id)===taskId&&!task.__deleted);
      if(!target)return{success:false,error:'Selected Waste Disposal task is unavailable.'};
      target.weekly[monthIndex][weekIndex]=statusValue;
    }

    const savedBy=getCurrentSaverName()||currentSavedBy||'System User';
    const saveStartedAt=new Date().toISOString();

    next.savedBy=savedBy;
    next.savedAt=saveStartedAt;
    next.__record_meta={
      ...(next.__record_meta&&typeof next.__record_meta==='object'?next.__record_meta:{}),
      savedBy,
      savedAt:saveStartedAt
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
      data:next
    });

    if (result?.success && result.data) Object.assign(next, result.data);
    if(result?.success){
      const lastUpdated=result.lastUpdated||result.updated_at||result.updatedAt||saveStartedAt;
      const finalSavedBy=getSavedByFromRecord(result,next)||savedBy;

      if(period===getSelectedDate()){
        state=normalizeLoadedState(next)||defaults();
        state.text.year=getSelectedYear();
        applyEffectiveStructure(state);
        currentRecordFound=true;
        currentLastUpdated=lastUpdated;
        currentSavedBy=finalSavedBy;
        setCachedRecord(period,state,currentLastUpdated,currentSavedBy);
        savedState=JSON.stringify(state);
        if(paper)render();
      }

      const authoritativeRecord=publishWasteAuthoritativeRecord(
        period,
        next,
        lastUpdated,
        finalSavedBy,
        result,
        'waste-disposal-admin-override'
      );

      try{
        window.dispatchEvent(new CustomEvent('itsm:waste-disposal-occurrence-saved',{
          detail:{
            formType:FORM_TYPE,
            period,
            monthIndex,
            weekIndex,
            taskId,
            record:authoritativeRecord
          }
        }));
      }catch(error){}
    }

    return result;
  }

  function summarizeWeeklyMonth(source,monthIndex,year=Number(source?.text?.year||getSelectedYear())){
    const validWeeks=getWeekCount(monthIndex,year);
    const values=Array.from({length:validWeeks},(_,w)=>normalizeGpmpStatus(source?.weekly?.[monthIndex]?.[w]));
    if(values.some(v=>v==='x'))return'x';
    if(values.length&&values.every(v=>v==='checked'))return'checked';
    return'';
  }

  function getGpmpArticleDefinition(){
    const source=normalizeLoadedState(state)||defaults();
    const year=getSelectedYear();
    const activeRows=Number(year)>=2026&&structureReady
      ?getStructurePlan()[0]?.rows||fallbackStructureRows(source)
      :fallbackStructureRows(source);
    const groupByTask=new Map();
    activeRows.forEach(group=>(group.tasks||[]).forEach(task=>groupByTask.set(String(task.id),{
      component:String(group.component||''),componentId:String(group.id||''),
      deleted:group.deleted===true||task.deleted===true
    })));
    return{
      key:'waste_disposal_pm',
      article:String(source?.text?.article||'WASTE DISPOSAL').trim(),
      title:String(source?.text?.title||'WASTE DISPOSAL MAINTENANCE SCHEDULE').trim(),
      formType:FORM_TYPE,
      year,
      frequencyLabel:'FREQUENCY - WEEKLY',
      task:String(source?.text?.task||'Disposal of garbage/Waste baskets, clean and dry').trim(),
      tasks:[
        {id:PRIMARY_TASK_ID,text:String(source?.text?.task||'').trim(),deleted:source.primaryTaskDeleted===true,
          component:groupByTask.get(PRIMARY_TASK_ID)?.component||DEFAULT_COMPONENT_LABEL,
          componentId:groupByTask.get(PRIMARY_TASK_ID)?.componentId||DEFAULT_COMPONENT_ID,
          weeks:source.weekly},
        ...source.extraTasks.map(task=>({id:task.id,text:task.text,deleted:task.__deleted===true,
          component:groupByTask.get(String(task.id))?.component||DEFAULT_COMPONENT_LABEL,
          componentId:groupByTask.get(String(task.id))?.componentId||DEFAULT_COMPONENT_ID,
          weeks:task.weekly}))
      ],
      components:cleanStructureRows(activeRows),
      monthLabels:MONTHS.map((m,i)=>String(source?.text?.[`month${i}`]||m).trim()),
      weeks:Array.from({length:12},(_,m)=>Array.from({length:5},(_,w)=>normalizeGpmpStatus(source?.weekly?.[m]?.[w]))),
      // Backward-compatible monthly roll-up for older GPMP renderers.
      statuses:Array.from({length:12},(_,m)=>summarizeWeeklyMonth(source,m)),
      legacyMonthly:Array.from({length:12},(_,m)=>normalizeGpmpStatus(source?.legacyMonthly?.[m]))
    };
  }

  function getDefaultGpmpArticleDefinition(){
    const source=defaults();
    return{
      key:'waste_disposal_pm',
      article:String(source.text.article||'WASTE DISPOSAL').trim(),
      title:String(source.text.title||'WASTE DISPOSAL MAINTENANCE SCHEDULE').trim(),
      formType:FORM_TYPE,
      year:String(source.text.year||getSelectedYear()),
      frequencyLabel:'FREQUENCY - WEEKLY',
      task:String(source.text.task||'Disposal of garbage/Waste baskets, clean and dry').trim(),
      tasks:[{id:PRIMARY_TASK_ID,text:String(source.text.task||'').trim(),deleted:false,
        component:DEFAULT_COMPONENT_LABEL,componentId:DEFAULT_COMPONENT_ID,weeks:source.weekly}],
      components:fallbackStructureRows(source),
      monthLabels:MONTHS.map((m,i)=>String(source.text?.[`month${i}`]||m).trim()),
      weeks:Array.from({length:12},()=>Array(5).fill('')),
      statuses:Array(12).fill(''),
      legacyMonthly:Array(12).fill('')
    };
  }

  if(typeof window!=='undefined'&&!window.__itsmWasteDisposalRemoteRecordBound){
    window.__itsmWasteDisposalRemoteRecordBound=true;
    let wasteRemoteRefreshTimer=0;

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

      if(wasteRemoteRefreshTimer){
        window.clearTimeout(wasteRemoteRefreshTimer);
      }

      wasteRemoteRefreshTimer=window.setTimeout(async()=>{
        wasteRemoteRefreshTimer=0;

        try{
          const message=await load(getSelectedDate(),{background:true});
          if(paper)render();

          const recordStatus=document.querySelector('[data-waste-record-status]');
          if(recordStatus){
            recordStatus.textContent=message;
            recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
          }

          if(status){
            status.textContent=currentRecordFound
              ?'Loaded updated Waste Disposal record.'
              :'No saved record for this date.';
          }

          console.info('[Waste Disposal] Remote database update applied',{
            selectedDate:getSelectedDate(),
            triggeringPeriod:recordPeriod,
            recordId:String(record?.recordId||record?.record_id||'')
          });
        }catch(error){
          console.error('Waste Disposal remote database refresh failed:',error);
        }
      },180);
    });
  }

  if(typeof window!=='undefined'&&!window.__itsmWasteDisposalDedicatedRefreshBound){
    window.__itsmWasteDisposalDedicatedRefreshBound=true;
    window.addEventListener('itsm:maintenance-refresh',event=>{
      const detail=event?.detail||{};
      if(detail.formType&&String(detail.formType)!==FORM_TYPE)return;

      const source=String(detail.source||'');
      if(source.startsWith('waste-disposal-'))return;

      const period=getSelectedDate();
      load(period,{background:true}).then(message=>{
        if(paper)render();
        const recordStatus=document.querySelector('[data-waste-record-status]');
        if(recordStatus){
          recordStatus.textContent=message;
          recordStatus.classList.toggle('is-error',/^Database unavailable/i.test(message));
        }
      }).catch(error=>{
        console.warn('Waste Disposal refresh after database update failed:',error);
      });
    });
  }

  window.WasteDisposalSchedule = Object.freeze({
    version:MODULE_VERSION,
    open,
    load,
    save,
    getSelectedDate,
    fitScreenForm,
    bindScreenFit,
    scheduleAutoSave,
    applyGpmpStatusUpdate,
    refreshStructureRecords,
    getGpmpArticleDefinition,
    getDefaultGpmpArticleDefinition
  });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();
})();
