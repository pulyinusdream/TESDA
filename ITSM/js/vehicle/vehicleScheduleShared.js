
window.vehicleScheduleShared = (() => {
const STORAGE_KEY = 'itsm_form_vehicle_schedule';
const DATE_KEY = 'itsm_form_vehicle_schedule:selected_date';
const RECORDS_KEY = 'itsm_form_vehicle_schedule:records';
const FORM_TYPE = 'vehicle_pm_schedule';
const FORM_NAME = 'Vehicle Maintenance Plan';
const escapeVehicleHtml = value => String(value ?? '').replace(/[&<>"']/g,
char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const MODULE_VERSION = 'vehicle-nonit-year-effective-structure-pass140';
const recordMemoryCache = new Map();
const FREQUENCIES = ['D', 'W', 'M', 'Q', 'S', 'A'];
let currentDate = '';
let currentLastUpdated = '';
let currentSavedBy = '';
let currentRecordFound = false;
let currentMode = 'admin';
let loadSequence = 0;
let vehicleStructureState = null;
let vehicleStructurePeriod = '';
let vehicleStructureSnapshots = new Map();
let vehicleStructureSignature = '';
let vehicleStructureReady = false;
let vehicleStructurePending = null;
let vehicleStructureLastChecked = 0;
let vehicleStructurePollingStarted = false;
const DEFAULT_STATE = {
header:{year:String(new Date().getFullYear()),serialNo:'',preparedBy:'LAURENCE R. ARIMADO',preparedDesignation:'IT Focal',approvedBy:'MARIA BELLBA B. ATIENZA',approvedDesignation:'Supervising TESDS'},
rows: [
{ id: 'vehicle_001', component: 'Air Cleaner (Cleaning)', task: 'Cleaned Air Filter', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_002', component: 'Air Cleaner (Replacement)', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_003', component: 'A/C Air Filter (BAC)', task: 'Check and Clean', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_004', component: 'Battery', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_005', component: 'Transmission Oil (Gear Oil)', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_006', component: 'Differential Oil (Gear Oil)', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_007', component: 'Painting/Rust out Parts', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_008', component: 'Under Coating', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_009', component: 'Tire', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_010', component: 'Spindle Bearings', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } },
{ id: 'vehicle_011', component: 'Axle Bearings', task: 'Check and Inspect', checks: { d: '', w: '', m: '', q: '', s: '', a: '' } }
],
__frequencyPeriods:{}
};

function groupVehicleRowEntries(entries) {
const groups = new Map();
(entries || []).forEach(entry => {
const key = String(entry?.row?.component || '').trim().toUpperCase();
if (!groups.has(key)) groups.set(key, []);
groups.get(key).push(entry);
});
return Array.from(groups.values()).flat();
}

function groupVehicleStructureRows(rows) {
return groupVehicleRowEntries((rows || []).map(row => ({ row })))
.map(entry => entry.row);
}

function getEffectiveVehicleStructure(year) {
const selected = Number(year) || 0;
let effective = null;
vehicleStructureSnapshots.forEach(snapshot => {
if (snapshot.year <= selected && (!effective || snapshot.year > effective.year)) {
effective = snapshot;
}
});
return effective;
}

function applyEffectiveVehicleStructure(state, period = getSelectedDate()) {
if (!state) return state;
const snapshot = getEffectiveVehicleStructure(String(period).slice(0, 4));
if (!snapshot) return state;
const previousById = new Map((state.rows || [])
.map(row => [String(row?.id || ''), row]));
const oldFrequencyPeriods = state.__frequencyPeriods || {};
const newFrequencyPeriods = {};
state.rows = snapshot.rows.map(row => {
const id = String(row?.id || '');
const previous = previousById.get(id);
newFrequencyPeriods[id] = JSON.parse(JSON.stringify(oldFrequencyPeriods[id] || {}));
return {
...row,
checks: FREQUENCIES.reduce((checks, frequency) => {
const key = frequency.toLowerCase();
checks[key] = normalizeStatus(previous?.checks?.[key]);
return checks;
}, {})
};
});
state.__frequencyPeriods = newFrequencyPeriods;
return state;
}

async function refreshVehicleStructureRecords(options = {}) {
if (vehicleStructurePending) return vehicleStructurePending;
if (!options.force && vehicleStructureReady &&
Date.now() - vehicleStructureLastChecked < 5000) {
return { success: true, changed: false };
}
const getter = typeof api !== 'undefined' ? (api.getSilent || api.get) : null;
if (typeof getter !== 'function') {
vehicleStructureReady = false;
throw new Error('Vehicle structure database API is unavailable.');
}
vehicleStructurePending = (async () => {
const result = await getter.call(api, 'getMaintenanceForms', [
`&formType=${encodeURIComponent(FORM_TYPE)}`,
'&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
`&_=${Date.now()}`
].join(''));
if (!result?.success || !Array.isArray(result.records)) {
throw new Error(result?.message || result?.error ||
'Unable to load Vehicle master structure.');
}
const next = new Map();
result.records.forEach(record => {
const match = /^STRUCTURE-(\d{4})$/.exec(String(record?.period || ''));
const raw = record?.data?.data && typeof record.data.data === 'object'
? record.data.data : record?.data;
const rows = raw?.plan?.[0]?.rows;
if (!match || !Array.isArray(rows)) return;
const year = Number(match[1]);
next.set(year, {
year,
revision: Number(raw?.__structure_meta?.revision) || 0,
rows: groupVehicleStructureRows(rows.map(row => ({
id: String(row?.id || ''),
component: String(row?.component || ''),
task: String(row?.task || ''),
__deleted: row?.__deleted === true,
__deletedAt: String(row?.__deletedAt || '')
})))
});
});
const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
const changed = signature !== vehicleStructureSignature;
vehicleStructureSnapshots = next;
vehicleStructureSignature = signature;
vehicleStructureReady = true;
vehicleStructureLastChecked = Date.now();
if (changed && options.rerender !== false &&
document.querySelector('.vehicle-pm-shell')) {
const state = collectStateFromDom();
applyEffectiveVehicleStructure(state, getSelectedDate());
saveState(state);
rerenderCurrentForm(currentMode);
}
if (changed && options.rerender !== false) {
window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
detail: { planId: 'vehicle_pm', formType: FORM_TYPE,
source: 'vehicle-structure-remote' }
}));
}
return { success: true, changed };
})();
try {
return await vehicleStructurePending;
} catch (error) {
vehicleStructureReady = false;
throw error;
} finally {
vehicleStructurePending = null;
}
}

function ensureVehicleStructurePolling() {
if (vehicleStructurePollingStarted) return;
vehicleStructurePollingStarted = true;
const refreshIfVisible = () => {
if (document.visibilityState === 'hidden') return;
refreshVehicleStructureRecords({ force: true }).catch(error =>
console.warn('[Vehicle] Structure refresh deferred:', error));
};
window.addEventListener('focus', refreshIfVisible);
window.setInterval(refreshIfVisible, 30000);
}
function isVehicleStructureDeleted(row) {
return !!(row && row.__deleted === true);
}

function getVehicleStructureState() {
const period = getSelectedDate();

if (
vehicleStructureState &&
vehicleStructurePeriod === period
) {
return vehicleStructureState;
}

const cached = getCachedRecord(period);

if (
cached?.data &&
typeof cached.data === 'object'
) {
vehicleStructureState =
applyEffectiveVehicleStructure(normalizeLoadedState(cached.data), period);
} else {
vehicleStructureState =
cloneDefaultState();

vehicleStructureState.header.year =
String(
new Date(
period + 'T00:00:00'
).getFullYear()
);
applyEffectiveVehicleStructure(vehicleStructureState, period);
}

vehicleStructurePeriod = period;

return vehicleStructureState;
}

function syncVehicleStructureState(state) {
vehicleStructureState =
applyEffectiveVehicleStructure(normalizeLoadedState(state), getSelectedDate());

vehicleStructurePeriod =
getSelectedDate();

return vehicleStructureState;
}

function getNextVehicleRowId() {
let max = 0;

(DEFAULT_STATE.rows || []).forEach(row => {
const match =
String(row?.id || '')
.match(/^vehicle_(\d+)$/i);

if (!match) return;

max = Math.max(
max,
Number(match[1]) || 0
);
});

const state =
getVehicleStructureState();

(state?.rows || []).forEach(row => {
const match =
String(row?.id || '')
.match(/^vehicle_(\d+)$/i);

if (!match) return;

max = Math.max(
max,
Number(match[1]) || 0
);
});

return `vehicle_${String(max + 1).padStart(3, '0')}`;
}

function createVehicleMaintenanceRow(
component,
task = ''
) {
return {
id: getNextVehicleRowId(),
component:
String(component || '').trim(),
task:
String(task || '').trim(),
checks: {
d: '',
w: '',
m: '',
q: '',
s: '',
a: ''
},
__deleted: false
};
}

function getVehicleStructurePlan() {
const state =
getVehicleStructureState();

return [
{
article: 'VEHICLE',
rows:
Array.isArray(state?.rows)
? state.rows
: []
}
];
}

function getVehicleStructureAdapter() {
return {
getArticles(plan) {
return Array.isArray(plan)
? plan
: [];
},

getArticleLabel(article) {
return String(
article?.article || 'VEHICLE'
).trim();
},

getComponents(article) {
const rows =
Array.isArray(article?.rows)
? article.rows
: [];

const groups = [];
const byName = new Map();

rows.forEach((row, rowIndex) => {
if (isVehicleStructureDeleted(row)) {
return;
}

const label =
String(
row?.component || ''
).trim();

if (!label) return;

const key =
label.toUpperCase();

let group =
byName.get(key);

if (!group) {
group = {
__vehicleComponentGroup: true,
name: label,
rows: [],
allRows: rows
};

byName.set(key, group);
groups.push(group);
}

group.rows.push({
row,
rowIndex
});
});

return groups;
},

getComponentLabel(component) {
return String(
component?.name || ''
).trim();
},

setComponentLabel(component, value) {
const label = String(value || '').trim();
if (!label || !Array.isArray(component?.rows)) return false;
component.rows.forEach(({ row }) => {
if (row && !isVehicleStructureDeleted(row)) row.component = label;
});
component.name = label;
return true;
},

getSpecifics(component) {
return [{
__vehicleSpecificPlaceholder: true,
componentGroup: component,
name: 'Maintenance Tasks'
}];
},

getSpecificLabel(specific) {
return String(
specific?.name ||
'Maintenance Tasks'
);
},

getTasks(specific) {
const group =
specific?.componentGroup ||
(specific?.__vehicleComponentGroup ? specific : null);

if (
!group ||
!Array.isArray(group.rows)
) {
return [];
}

return group.rows
.filter(({ row }) =>
!isVehicleStructureDeleted(row) &&
String(row?.task || '').trim()
)
.map(({ row, rowIndex }) => ({
__vehicleTaskRow: row,
__vehicleTaskRowIndex: rowIndex,
text:
String(row?.task || '').trim()
}));
},

getTaskLabel(task) {
return String(
task?.text || ''
).trim();
},

setTaskLabel(task, value) {
const row = task?.__vehicleTaskRow;
const label = String(value || '').trim();
if (!row || isVehicleStructureDeleted(row) || !label) return false;
row.task = label;
task.text = label;
return true;
},

addArticle() {
return null;
},

addComponent(article, label) {
if (
!article ||
!Array.isArray(article.rows)
) {
return null;
}

const normalizedLabel =
String(label || '').trim();

if (!normalizedLabel) {
return null;
}

const duplicate =
article.rows.some(row =>
!isVehicleStructureDeleted(row) &&
String(row?.component || '')
.trim()
.toUpperCase() ===
normalizedLabel.toUpperCase()
);

if (duplicate) {
return null;
}

const row =
createVehicleMaintenanceRow(
normalizedLabel,
''
);

article.rows.push(row);

return {
__vehicleComponentGroup: true,
name: normalizedLabel,
rows: [{
row,
rowIndex:
article.rows.length - 1
}],
allRows:
article.rows
};
},

addSpecific() {
return null;
},

addTask(specific, label) {
const group =
specific?.componentGroup ||
(specific?.__vehicleComponentGroup ? specific : null);

if (
!group ||
!Array.isArray(group.allRows)
) {
return null;
}

const normalizedLabel =
String(label || '').trim();

if (!normalizedLabel) {
return null;
}

const existingBlank =
group.rows
?.map(entry => entry?.row)
.find(row =>
row &&
!isVehicleStructureDeleted(row) &&
!String(row.task || '').trim()
);

if (existingBlank) {
existingBlank.task =
normalizedLabel;

return {
__vehicleTaskRow:
existingBlank,
text:
normalizedLabel
};
}

const row =
createVehicleMaintenanceRow(
group.name,
normalizedLabel
);

const lastIndex = Math.max(-1, ...(group.rows || []).map(entry => entry.rowIndex));
group.allRows.splice(lastIndex + 1, 0, row);

return {
__vehicleTaskRow: row,
text: normalizedLabel
};
},

deleteArticle() {
return false;
},

deleteComponent(component) {
if (
!component ||
!Array.isArray(component.rows)
) {
return false;
}

let changed = false;

component.rows.forEach(({ row }) => {
if (
!row ||
isVehicleStructureDeleted(row)
) {
return;
}

row.__deleted = true;
row.__deletedAt =
new Date().toISOString();

changed = true;
});

return changed;
},

deleteSpecific() {
return false;
},

deleteTask(task) {
const row =
task?.__vehicleTaskRow;

if (
!row ||
isVehicleStructureDeleted(row)
) {
return false;
}

row.__deleted = true;
row.__deletedAt =
new Date().toISOString();

return true;
}
};
}

async function persistVehicleStructureLegacy({
plan
} = {}) {
const article =
Array.isArray(plan)
? plan[0]
: null;

if (
!article ||
!Array.isArray(article.rows)
) {
throw new Error(
'Vehicle maintenance structure is unavailable.'
);
}

const period =
getSelectedDate();

const state =
normalizeLoadedState(
getVehicleStructureState()
);

state.rows =
article.rows.map(row => ({
id:
String(row?.id || '').trim() ||
getNextVehicleRowId(),
component:
String(row?.component || ''),
task:
String(row?.task || ''),
checks:
FREQUENCIES.reduce(
(out, freq) => {
const key =
freq.toLowerCase();

out[key] =
normalizeStatus(
row?.checks?.[key]
);

return out;
},
{}
),
__deleted:
row?.__deleted === true,
__deletedAt:
String(
row?.__deletedAt || ''
)
}));

state.header.year =
String(
new Date(
period + 'T00:00:00'
).getFullYear()
);

const savedBy =
getCurrentSaverName() ||
currentSavedBy ||
'System User';

const savedAt =
new Date().toISOString();

state.__record_meta = {
...(
state.__record_meta &&
typeof state.__record_meta === 'object'
? state.__record_meta
: {}
),
savedBy,
savedAt
};

syncVehicleStructureState(state);
saveState(state);

if (
typeof api === 'undefined' ||
typeof api.post !== 'function'
) {
console.warn(
'Vehicle structure was updated locally, but the database API is unavailable.'
);

return {
success: false,
synced: false,
localOnly: true
};
}

const result =
await api.post(
'saveMaintenanceForm',
{
form_type: FORM_TYPE,
formType: FORM_TYPE,
form_name: FORM_NAME,
formName: FORM_NAME,
role: 'shared',
period,
recordId: [
FORM_TYPE,
'shared',
period
].join(':'),
saved_by: savedBy,
savedBy,
data: state
}
);

if (!result?.success) {
throw new Error(
result?.error ||
result?.message ||
'Unable to save the Vehicle maintenance structure.'
);
}

currentRecordFound = true;

currentLastUpdated =
result.lastUpdated ||
result.updated_at ||
result.updatedAt ||
savedAt;

currentSavedBy =
getSavedByFromRecord(
result,
state
) || savedBy;

state.__record_meta = {
...(state.__record_meta || {}),
savedBy:
currentSavedBy,
savedAt:
currentLastUpdated
};

syncVehicleStructureState(state);
saveState(state);

setCachedRecord(
period,
state,
currentLastUpdated,
currentSavedBy
);

publishVehicleAuthoritativeRecord(
period,
state,
currentLastUpdated,
currentSavedBy,
result,
'vehicle-structure-save'
);

return result;
}

async function persistVehicleStructure({ plan } = {}) {
const article = Array.isArray(plan) ? plan[0] : null;
if (!Array.isArray(article?.rows)) {
throw new Error('Vehicle master structure is unavailable.');
}
if (!vehicleStructureReady) {
throw new Error('Vehicle master structure is still loading. Please try again.');
}
if (typeof api === 'undefined' || typeof api.post !== 'function') {
throw new Error('Vehicle structure database API is unavailable.');
}
const period = getSelectedDate();
const effectiveYear = Number(period.slice(0, 4));
if (!Number.isInteger(effectiveYear) || effectiveYear < 2026) {
throw new Error('Vehicle structures before 2026 cannot be edited.');
}
const rows = groupVehicleStructureRows(article.rows.map(row => ({
id: String(row?.id || '').trim(),
component: String(row?.component || ''),
task: String(row?.task || ''),
__deleted: row?.__deleted === true,
__deletedAt: String(row?.__deletedAt || '')
})));
const expectedRevision = Number(vehicleStructureSnapshots.get(effectiveYear)?.revision) || 0;
const savedBy = getCurrentSaverName() || 'Admin / IT Focal';
const structurePeriod = `STRUCTURE-${effectiveYear}`;
let result;
try {
result = await api.post('saveMaintenanceForm', {
form_type: FORM_TYPE,
formType: FORM_TYPE,
form_name: FORM_NAME,
formName: FORM_NAME,
role: 'structure',
period: structurePeriod,
recordId: [FORM_TYPE, 'structure', structurePeriod].join(':'),
saved_by: savedBy,
savedBy,
saved_by_role: window.currentUser?.role || 'IT Focal',
expectedStructureRevision: expectedRevision,
data: {
effectiveYear,
plan: [{ article: 'VEHICLE', rows }],
__structure_meta: {
revision: expectedRevision,
effectiveYear,
savedBy,
savedAt: new Date().toISOString()
}
}
});
} catch (error) {
await refreshVehicleStructureRecords({ force: true, rerender: false }).catch(() => {});
throw error;
}
if (!result?.success) {
await refreshVehicleStructureRecords({ force: true, rerender: false }).catch(() => {});
throw new Error(result?.message || result?.error ||
'The Vehicle master structure was not saved.');
}
const revision = Number(result.structureRevision) || expectedRevision + 1;
vehicleStructureSnapshots.set(effectiveYear, {
year: effectiveYear,
revision,
rows: JSON.parse(JSON.stringify(rows))
});
vehicleStructureSignature = JSON.stringify(
[...vehicleStructureSnapshots].sort((a, b) => a[0] - b[0]));
vehicleStructureReady = true;
vehicleStructureLastChecked = Date.now();
const state = collectStateFromDom();
applyEffectiveVehicleStructure(state, period);
saveState(state);
window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
detail: { planId: 'vehicle_pm', formType: FORM_TYPE,
effectiveYear, revision, source: 'vehicle-structure-save' }
}));
window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
detail: { formType: FORM_TYPE, period, source: 'vehicle-structure-save' }
}));
return result;
}

function registerVehicleStructureManager() {
if (
typeof window === 'undefined' ||
!window.nonITMaintenanceStructureManager
) {
return false;
}

if (
window.nonITMaintenanceStructureManager
.hasPlan?.('vehicle_pm')
) {
return true;
}

window.nonITMaintenanceStructureManager
.registerPlan({
id: 'vehicle_pm',
label: 'Vehicle Maintenance Plan',

getPlan: () =>
getVehicleStructurePlan(),

getMode: () =>
currentMode,

canManage: () =>
currentMode === 'admin' && vehicleStructureReady &&
Number(getSelectedDate().slice(0, 4)) >= 2026,

supportedTypes: [
'general',
'task'
],

hierarchyLevels: ['article', 'general', 'task'],
taskParentType: 'general',

adapter:
getVehicleStructureAdapter(),

persistStructure:
persistVehicleStructure,

rerender: () => {
const rendered =
rerenderCurrentForm(currentMode);

window.requestAnimationFrame(() => {
bindScreenFit();
fitScreenForm();
});

return rendered;
}
});

return true;
}

function getLocalISODate(date = new Date()) {
const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
return localDate.toISOString().slice(0, 10);
}
function getSelectedDate() {
if (currentDate) return currentDate;
currentDate = getLocalISODate();
return currentDate;
}

function saveSelectedDate(date) {
const value = String(date || '').trim();
if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
currentDate = value;
}

function getRecordCache() {
const records = {};
recordMemoryCache.forEach((value, key) => {
records[key] = value;
});
return records;
}

function getCachedRecord(date) {
return recordMemoryCache.get(String(date || '').trim()) || null;
}

function setCachedRecord(date, state, lastUpdated = '', savedBy = '') {
const period = String(date || '').trim();
if (!period || !state || typeof state !== 'object' || Array.isArray(state)) return;

recordMemoryCache.set(period, {
data: JSON.parse(JSON.stringify(state)),
lastUpdated: lastUpdated || new Date().toISOString(),
savedBy: String(
savedBy ||
state?.__record_meta?.savedBy ||
''
).trim()
});
}

function removeCachedRecord(date) {
recordMemoryCache.delete(String(date || '').trim());
}

function clearCurrentState() {
removeCachedRecord(getSelectedDate());
vehicleStructureState = null;
vehicleStructurePeriod = '';
}

function formatRecordStatusDate(value) {

if (!value) return 'Not saved yet';

const parsed = new Date(value);

if (Number.isNaN(parsed.getTime())) return String(value);

return parsed.toLocaleString('en-PH', {

month: 'short',

day: 'numeric',

year: 'numeric',

hour: 'numeric',

minute: '2-digit',

hour12: true

}).replace(',', ' ·');

}

function getCurrentSaverName() {

const user = typeof window !== 'undefined' ? window.currentUser : null;
return String(
user?.name ||
user?.fullName ||
user?.full_name ||
user?.displayName ||
user?.username ||
''
).trim();
}
function publishVehicleAuthoritativeRecord(period,value,lastUpdated='',savedBy='',result=null,source='vehicle-authoritative-save'){const cleanPeriod=String(period||getSelectedDate()).trim(),record={formType:FORM_TYPE,formName:FORM_NAME,role:'shared',period:cleanPeriod,recordId:[FORM_TYPE,'shared',cleanPeriod].join(':'),savedBy:String(savedBy||'').trim(),lastUpdated:lastUpdated||new Date().toISOString(),data:JSON.parse(JSON.stringify(value||loadState()))};const cloud=typeof window!=='undefined'&&window.maintenanceCloud?window.maintenanceCloud:(typeof maintenanceCloud!=='undefined'?maintenanceCloud:null);if(cloud&&typeof cloud._broadcastSavedRecord==='function'){try{cloud._broadcastSavedRecord(record,result||{success:true});}catch(error){console.warn('Vehicle realtime broadcast failed:',error);}}try{window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh',{detail:{formType:FORM_TYPE,period:cleanPeriod,record,source}}));}catch(error){}return record;}

function getSavedByFromRecord(result, state = null, cached = null) {
return String(
result?.savedBy ||
result?.saved_by ||
result?.savedByName ||
result?.saved_by_name ||
result?.updatedBy ||
result?.updated_by ||
state?.__record_meta?.savedBy ||
cached?.savedBy ||
cached?.data?.__record_meta?.savedBy ||
''
).trim();
}
function formatRecordStatusLine(lastUpdated, savedBy = '') {

if (!lastUpdated) return 'Not saved yet';

const who = String(savedBy || '').trim();

return `Last updated ${formatRecordStatusDate(lastUpdated)}${who ? ` by ${who}` : ''}`;

}

function normalizeLoadedState(state) {

const next = cloneDefaultState();

if (!state || typeof state !== 'object' || Array.isArray(state)) {

next.header.year = String(new Date(getSelectedDate() + 'T00:00:00').getFullYear());

return next;

}

if (state.header?.year !== undefined) {

next.header.year = String(state.header.year);

} else {

next.header.year = String(new Date(getSelectedDate() + 'T00:00:00').getFullYear());

}

next.header.serialNo=String(state.header?.serialNo??state.header?.serial_no??state.header?.serialNumber??state.header?.serial_number??'').trim();

next.header.preparedBy=String(state.header?.preparedBy??state.header?.prepared_by??'LAURENCE R. ARIMADO').trim();
next.header.preparedDesignation=String(
state.header?.preparedDesignation??
state.header?.preparedRole??
state.header?.preparedPosition??
state.header?.preparedTitle??
'IT Focal'
).trim();

next.header.approvedBy=String(state.header?.approvedBy??state.header?.approved_by??'MARIA BELLBA B. ATIENZA').trim();
next.header.approvedDesignation=String(
state.header?.approvedDesignation??
state.header?.approvedRole??
state.header?.approvedPosition??
state.header?.approvedTitle??
'Supervising TESDS'
).trim();

if (Array.isArray(state.rows)) {
next.rows = state.rows.map((source, rowIndex) => {
const fallback =
DEFAULT_STATE.rows?.[rowIndex] || {};

return {
id: String(
source?.id ||
fallback?.id ||
`vehicle_${String(rowIndex + 1).padStart(3, '0')}`
).trim(),
component: String(
source?.component ??
fallback?.component ??
''
),
task: String(
source?.task ??
fallback?.task ??
''
),
checks: FREQUENCIES.reduce((checks, freq) => {
const key = freq.toLowerCase();
checks[key] =
normalizeStatus(source?.checks?.[key]);
return checks;
}, {}),
__deleted:
source?.__deleted === true,
__deletedAt:
String(source?.__deletedAt || '')
};
});
}
next.__frequencyPeriods={};
const incomingPeriods=state.__frequencyPeriods&&typeof state.__frequencyPeriods==='object'&&!Array.isArray(state.__frequencyPeriods)?state.__frequencyPeriods:{};
next.rows.forEach((row,rowIndex)=>{
const rowId=String(row.id||`vehicle_${String(rowIndex+1).padStart(3,'0')}`);
const sourceBucket=incomingPeriods[rowId]||incomingPeriods[String(rowIndex)]||{};
next.__frequencyPeriods[rowId]={};
FREQUENCIES.forEach(freq=>{
const code=freq.toLowerCase(),bucket=sourceBucket?.[code];
next.__frequencyPeriods[rowId][code]={};
if(bucket&&typeof bucket==='object'&&!Array.isArray(bucket))Object.entries(bucket).forEach(([periodKey,value])=>{next.__frequencyPeriods[rowId][code][String(periodKey)]=normalizeStatus(value);});
});
});
return next;

}

function renderDateRecordBar() {

const selectedDate = getSelectedDate();

const statusText = currentRecordFound

? formatRecordStatusLine(currentLastUpdated, currentSavedBy)

: 'No saved record for this date';

return `

<section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">

<div class="grid grid-cols-1 gap-3 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,400px)_1fr] md:items-center">

<label class="block">

<span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Viewing Date</span>

<div class="relative">

<i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>

<input type="date"

id="vehicle-pm-record-date"

value="${selectedDate}"

onchange="vehicleScheduleShared.loadDate(this.value, '${currentMode}')"

class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100">

</div>

</label>

<div class="rounded-lg border border-slate-200 bg-white px-4 py-3">

<p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Record Status</p>

<p id="vehicle-pm-record-status" class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}">

${statusText}
</p>
</div>
</div>
</section>
`;
}
function rerenderCurrentForm(mode = currentMode) {
const normalizedMode=mode==='user'?'user':'admin';
const container=normalizedMode==='user'?document.getElementById('user-maintenance-mount-point'):document.getElementById('maintenance-form-display');
if (!container) return false;
const selector=normalizedMode==='user'?document.getElementById('user-maintenance-selector'):document.getElementById('form-selector');
const activeValue=String(selector?.value||'').toLowerCase();
if(selector&&activeValue&&!activeValue.includes('vehicle'))return false;
container.innerHTML = render(normalizedMode, { skipInitialize: true });
window.requestAnimationFrame(() => {
bindScreenFit();
fitScreenForm();
});
return true;
}
function withTimeout(promise, timeoutMs = 12000) {
return Promise.race([
promise,
new Promise((_, reject) => {
window.setTimeout(() => {
reject(new Error('Vehicle Maintenance Plan database request timed out.'));
}, timeoutMs);
})
]);
}
function getVehicleRecordPayload(record){const raw=record?.data;if(raw?.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))return raw.data;return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:null;}
function getVehicleActivityCount(value){const s=normalizeLoadedState(value);let c=0;s.rows.forEach((row,i)=>{const id=String(row.id||`vehicle_${String(i+1).padStart(3,'0')}`);FREQUENCIES.forEach(freq=>{const code=freq.toLowerCase(),bucket=s.__frequencyPeriods?.[id]?.[code]||{};Object.values(bucket).forEach(v=>{if(normalizeStatus(v))c++;});if(normalizeStatus(row.checks?.[code]))c++;});});return c;}
function getVehicleRecordUpdatedAt(record){return String(record?.lastUpdated||record?.last_updated||record?.updatedAt||record?.updated_at||'');}
async function fetchVehicleRecordFromDatabase(period){
const role='shared',selectedPeriod=String(period||'').trim();
const selectedYear=/^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod)?selectedPeriod.slice(0,4):(/^\d{4}$/.test(selectedPeriod)?selectedPeriod:String(new Date(getSelectedDate()+'T00:00:00').getFullYear()));
const getter=typeof api!=='undefined'&&typeof api.getSilent==='function'?api.getSilent.bind(api):(typeof api!=='undefined'&&typeof api.get==='function'?api.get.bind(api):null);
if(!getter)return{success:false,found:false,error:'Vehicle Maintenance Plan database API is unavailable.'};
try{
const list=await withTimeout(getter('getMaintenanceForms',[`&formType=${encodeURIComponent(FORM_TYPE)}`,`&role=${encodeURIComponent(role)}`,`&periodPrefix=${encodeURIComponent(selectedYear)}`,'&fresh=1',`&_=${Date.now()}`].join('')),15000);
if(!list?.success||!Array.isArray(list.records))return{success:false,found:false,error:list?.error||list?.message||'Vehicle Maintenance Plan database request failed.'};
const candidates=list.records.filter(r=>{const ft=String(r?.formType||r?.form_type||'').trim(),rr=String(r?.role||'shared').trim().toLowerCase(),rp=String(r?.period||'').trim();return ft===FORM_TYPE&&rr==='shared'&&(rp===selectedYear||rp.startsWith(selectedYear+'-'));}).map(record=>{const data=getVehicleRecordPayload(record);return{record,data,period:String(record?.period||'').trim(),updatedAt:getVehicleRecordUpdatedAt(record),activityCount:data?getVehicleActivityCount(data):0};}).filter(x=>x.data&&typeof x.data==='object').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
if(!candidates.length)return{success:true,found:false,data:null,period:selectedPeriod,sourceSheet:'Vehicle_PM_Monitoring'};
const exactPeriodCandidates=candidates.filter(x=>x.period===selectedPeriod),selected=exactPeriodCandidates[0]||candidates[0],r=selected.record;
return{success:true,found:true,recordId:String(r?.recordId||r?.record_id||[FORM_TYPE,role,selected.period].join(':')),logicalRecordId:[FORM_TYPE,role,selected.period].join(':'),formType:FORM_TYPE,formName:String(r?.formName||r?.form_name||FORM_NAME),role,period:selectedPeriod,sourcePeriod:selected.period,savedBy:String(r?.savedBy||r?.saved_by||''),savedByRole:String(r?.savedByRole||r?.saved_by_role||''),lastUpdated:selected.updatedAt,sourceSheet:String(r?.sourceSheet||'Vehicle_PM_Monitoring'),data:selected.data,source:selected.period===selectedYear?'vehicle-year-record':'vehicle-dated-history'};
}catch(error){return{success:false,found:false,error:error?.message||'Vehicle Maintenance Plan database request failed.'};}
}

async function loadDate(date, mode = currentMode, options = {}) {
const period = String(date || '').trim();
if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
currentMode = mode === 'user' ? 'user' : 'admin';
saveSelectedDate(period);
const sequence = ++loadSequence;
const hasPendingLocalSave = () => typeof api !== 'undefined' &&
typeof api.hasLaterMaintenanceEditorSave === 'function' &&
api.hasLaterMaintenanceEditorSave(FORM_TYPE, period);
const status = document.getElementById('vehicle-pm-record-status');
if (status) {
status.textContent = 'Loading record from database...';
status.classList.remove('text-red-600');
status.classList.add('text-slate-500');
}
let loadedState = null;
let found = false;
let lastUpdated = '';
let savedBy = '';
let loadError = '';
try {
const [result] = await Promise.all([
fetchVehicleRecordFromDatabase(period),
refreshVehicleStructureRecords({ force: true, rerender: false })
.catch(error => {
console.warn('[Vehicle] Master structure refresh deferred:', error);
})
]);
if (sequence !== loadSequence) return;
const pendingLocalSave = hasPendingLocalSave();
if (
result?.success &&
result?.found &&
result?.data &&
typeof result.data === 'object'
) {
loadedState = (
result.data.data &&
typeof result.data.data === 'object' &&
!Array.isArray(result.data.data)
)
? result.data.data
: result.data;
found = true;
lastUpdated =
result.lastUpdated ||
result.updated_at ||
result.updatedAt ||
'';
savedBy = getSavedByFromRecord(result, loadedState);
if (pendingLocalSave) {
const local = loadState();
if (local && typeof local === 'object') loadedState = local;
found = currentRecordFound || found;
lastUpdated = currentLastUpdated || lastUpdated;
savedBy = currentSavedBy || savedBy;
}
} else if (result?.success && !result?.found) {
if (pendingLocalSave) {
loadedState = loadState();
found = currentRecordFound;
lastUpdated = currentLastUpdated;
savedBy = currentSavedBy;
} else {
found = false;
removeCachedRecord(period);
}
} else {
loadError =
result?.error ||
result?.message ||
'The database did not return a valid Vehicle Maintenance Plan response.';
}
} catch (error) {
console.error('Vehicle Maintenance Plan database load failed:', error);
loadError = error?.message || 'Unable to load Vehicle Maintenance Plan from the database.';
}
if (!loadedState && loadError && pendingLocalSave) {
loadedState = loadState();
found = currentRecordFound;
lastUpdated = currentLastUpdated;
savedBy = currentSavedBy;
}
if (!loadedState && loadError && !pendingLocalSave) {
clearCurrentState();
}
if (loadedState) {
loadedState = applyEffectiveVehicleStructure(normalizeLoadedState(loadedState), period);
loadedState.header.year = String(new Date(period + 'T00:00:00').getFullYear());
saveState(loadedState);
setCachedRecord(period, loadedState, lastUpdated, savedBy);
} else {
clearCurrentState();
const emptyState = cloneDefaultState();
emptyState.header.year = String(period.slice(0, 4));
applyEffectiveVehicleStructure(emptyState, period);
saveState(emptyState);
}
currentRecordFound = found;
currentLastUpdated = lastUpdated;
currentSavedBy = savedBy;
if (sequence !== loadSequence) return;
if (options.rerender !== false) {
rerenderCurrentForm(currentMode);
}
window.requestAnimationFrame(() => {
const refreshedStatus = document.getElementById('vehicle-pm-record-status');
if (!refreshedStatus) return;
refreshedStatus.classList.remove('text-red-600', 'text-slate-500');
if (found) {
refreshedStatus.textContent =
formatRecordStatusLine(lastUpdated, savedBy);
refreshedStatus.classList.add('text-slate-700');
return;
}
if (loadError) {
refreshedStatus.textContent =
'Database unavailable. No record was loaded.';
refreshedStatus.classList.add('text-red-600');
return;
}
refreshedStatus.textContent = 'No saved record for this date';
refreshedStatus.classList.add('text-slate-500');
});
}
function initialize(mode = currentMode) {
currentMode = mode === 'user' ? 'user' : 'admin';
const period = getSelectedDate();
window.setTimeout(() => {
loadDate(period, currentMode, { force: true, rerender: true });
}, 0);
}
function cloneDefaultState() {
return JSON.parse(JSON.stringify(DEFAULT_STATE));
}
function normalizeStatus(value) {
if (value === true) return 'checked';
if (value === false || value === null || value === undefined) return '';
const normalized = String(value).trim().toLowerCase();
if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) return 'checked';
if (['x', 'no', 'not inspected', 'not monitored', 'not accomplished'].includes(normalized)) return 'x';
return '';
}
function getStatusSymbol(value) {
const status = normalizeStatus(value);
if (status === 'checked') return '✓';
if (status === 'x') return 'X';
return '';
}
function vehicleRowId(row,rowIndex){return String(row?.id||`vehicle_${String(Number(rowIndex)+1).padStart(3,'0')}`).trim();}
function vehicleToday(){const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function vehicleSelectedYear(){return Number(String(getSelectedDate()).slice(0,4))||new Date().getFullYear();}
function vehicleSelectedMonth(){const s=String(getSelectedDate()||''),m=/^\d{4}-\d{2}-\d{2}$/.test(s)?Number(s.slice(5,7))-1:new Date().getMonth();return Number.isInteger(m)&&m>=0&&m<=11?m:new Date().getMonth();}
function vehicleFrequencyItems(freq){const code=String(freq||'').toLowerCase(),year=vehicleSelectedYear(),month=vehicleSelectedMonth(),pad=n=>String(n).padStart(2,'0'),monthKey=`${year}-${pad(month+1)}`;if(code==='d'){const days=new Date(year,month+1,0).getDate();return Array.from({length:days},(_,i)=>{const day=i+1,date=new Date(year,month,day),dow=date.getDay(),key=`${monthKey}-${pad(day)}`;return{key,label:String(day),subLabel:date.toLocaleDateString('en-PH',{weekday:'short'}),locked:dow===0||dow===5||dow===6,dueKey:key};});}if(code==='w'){const days=new Date(year,month+1,0).getDate();return Array.from({length:5},(_,i)=>{const start=i*7+1,end=Math.min(days,start+6),valid=start<=days;return{key:`${monthKey}-W${i+1}`,label:`W${i+1}`,subLabel:valid?`${start}-${end}`:'',locked:!valid,dueKey:`${monthKey}-${pad(end)}`};});}if(code==='m')return Array.from({length:12},(_,i)=>({key:`${year}-M${pad(i+1)}`,label:new Date(year,i,1).toLocaleDateString('en-PH',{month:'short'}).toUpperCase(),subLabel:String(year),locked:false,dueKey:`${year}-${pad(i+1)}-${pad(new Date(year,i+1,0).getDate())}`}));if(code==='q')return[1,2,3,4].map(q=>({key:`${year}-Q${q}`,label:`Q${q}`,subLabel:String(year),locked:false,dueKey:`${year}-${pad(q*3)}-${pad(new Date(year,q*3,0).getDate())}`}));if(code==='s')return[1,2].map(h=>({key:`${year}-S${h}`,label:`S${h}`,subLabel:h===1?'Jan-Jun':'Jul-Dec',locked:false,dueKey:`${year}-${h===1?'06-30':'12-31'}`}));return[{key:`${year}-CY`,label:'CY',subLabel:String(year),locked:false,dueKey:`${year}-12-31`}];}
function vehicleFrequencyBucket(state,row,rowIndex,freq,create=false){const rowId=vehicleRowId(row,rowIndex),code=String(freq||'').toLowerCase();if(create){state.__frequencyPeriods=state.__frequencyPeriods&&typeof state.__frequencyPeriods==='object'?state.__frequencyPeriods:{};state.__frequencyPeriods[rowId]=state.__frequencyPeriods[rowId]||{};state.__frequencyPeriods[rowId][code]=state.__frequencyPeriods[rowId][code]||{};}return state.__frequencyPeriods?.[rowId]?.[code]||{};}
function vehicleFrequencySummary(state,row,rowIndex,freq){const bucket=vehicleFrequencyBucket(state,row,rowIndex,freq,false),today=vehicleToday();let required=0,completed=0,exceptions=0,pending=0,upcoming=0;vehicleFrequencyItems(freq).forEach(item=>{if(item.locked)return;if(String(item.dueKey)>today){upcoming++;return;}required++;const s=normalizeStatus(bucket[item.key]);if(s==='checked')completed++;else if(s==='x')exceptions++;else pending++;});return{required,completed,exceptions,pending,upcoming,percent:required?Math.round(completed/required*100):0};}
function vehicleFrequencyName(freq){return{d:'Daily',w:'Weekly',m:'Monthly',q:'Quarterly',s:'Semi-Annual',a:'Annual'}[String(freq||'').toLowerCase()]||String(freq||'').toUpperCase();}

function loadState() {
const period = getSelectedDate();

if (
vehicleStructureState &&
vehicleStructurePeriod === period
) {
const live =
applyEffectiveVehicleStructure(normalizeLoadedState(
vehicleStructureState
), period);

live.header.year =
String(
new Date(
period + 'T00:00:00'
).getFullYear()
);

return live;
}

const cached =
getCachedRecord(period);

if (
cached?.data &&
typeof cached.data === 'object'
) {
const normalized =
applyEffectiveVehicleStructure(normalizeLoadedState(
cached.data
), period);

normalized.header.year =
String(
new Date(
period + 'T00:00:00'
).getFullYear()
);

return normalized;
}

const state =
cloneDefaultState();

applyEffectiveVehicleStructure(state, period);

state.header.year =
String(
new Date(
period + 'T00:00:00'
).getFullYear()
);

return state;
}

function saveState(state) {
const normalized =
applyEffectiveVehicleStructure(normalizeLoadedState(state), getSelectedDate());

normalized.header.year =
String(
new Date(
getSelectedDate() +
'T00:00:00'
).getFullYear()
);

vehicleStructureState =
normalized;

vehicleStructurePeriod =
getSelectedDate();

setCachedRecord(
getSelectedDate(),
normalized,
currentLastUpdated,
currentSavedBy ||
normalized?.__record_meta?.savedBy ||
''
);

return normalized;
}

function collectStateFromDom() {
const existing=loadState();
const state =
normalizeLoadedState(existing);

state.rows =
(existing.rows || []).map(row => ({
id: String(row?.id || '').trim(),
component: String(row?.component || ''),
task: String(row?.task || ''),
checks: {
...(row?.checks || {})
},
__deleted:
row?.__deleted === true,
__deletedAt:
String(row?.__deletedAt || '')
}));

state.__frequencyPeriods=
JSON.parse(
JSON.stringify(
existing.__frequencyPeriods || {}
)
);
state.header.year =
document.querySelector('[data-vehicle-key="header:year"]')?.value ||
DEFAULT_STATE.header.year;
state.header.serialNo=String(document.querySelector('[data-vehicle-key="header:serialNo"]')?.value||'').trim();
state.header.preparedBy=String(document.querySelector('[data-vehicle-key="header:preparedBy"]')?.value||'').trim();
state.header.preparedDesignation=String(document.querySelector('[data-vehicle-key="header:preparedDesignation"]')?.value||existing.header?.preparedDesignation||'IT Focal').trim();
state.header.approvedBy=String(document.querySelector('[data-vehicle-key="header:approvedBy"]')?.value||'').trim();
state.header.approvedDesignation=String(document.querySelector('[data-vehicle-key="header:approvedDesignation"]')?.value||existing.header?.approvedDesignation||'Supervising TESDS').trim();
document.querySelectorAll('[data-vehicle-key^="row:"]').forEach((element) => {
const [, rowIndex, freq] = element.dataset.vehicleKey.split(':');
if (!state.rows[Number(rowIndex)]) return;
state.rows[Number(rowIndex)].checks[freq] = normalizeStatus(element.value);
});
return state;
}
function renderYearField(value, readOnly) {
const classes = readOnly
? 'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed'
: 'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';
return `<input type="text" value="${value}" ${readOnly ? 'readonly' : ''} class="${classes}" data-vehicle-key="header:year" onchange="vehicleScheduleShared.scheduleAutoSave()">`;
}
function renderSerialNoField(value,readOnly){
const classes=readOnly?'border-b border-black bg-transparent outline-none text-center font-bold cursor-not-allowed':'border-b border-black bg-transparent outline-none text-center font-bold focus:bg-yellow-100';
const escapedValue=String(value||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
return `<input type="text" value="${escapedValue}" ${readOnly?'readonly':''} class="${classes}" data-vehicle-key="header:serialNo" placeholder="Enter vehicle serial no." onchange="vehicleScheduleShared.scheduleAutoSave()">`;
}
function renderNameField(value,key){
const escapedValue=String(value||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
return `<input type="text" value="${escapedValue}" class="w-full border-b border-slate-500 bg-transparent px-1 pb-1 text-center text-xs font-bold uppercase outline-none focus:bg-yellow-100" data-vehicle-key="header:${key}" onchange="vehicleScheduleShared.scheduleAutoSave()">`;
}
function renderDesignationField(value,key){
const escapedValue=String(value||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
return `<input type="text" value="${escapedValue}" class="vehicle-signatory-designation mt-1 w-full border-0 border-b border-dashed border-slate-300 bg-transparent px-1 pb-1 text-center text-[10px] italic text-slate-500 outline-none focus:bg-yellow-100" data-vehicle-key="header:${key}" oninput="vehicleScheduleShared.scheduleAutoSave()" onchange="vehicleScheduleShared.scheduleAutoSave()" title="Click to edit designation">`;
}
function renderStatusCell(state,row,rowIndex,freq,editable){const code=String(freq||'').toLowerCase(),summary=vehicleFrequencySummary(state,row,rowIndex,code);const tone=summary.required===0?'border-slate-200 bg-slate-50 text-slate-400':summary.percent===100?'border-emerald-200 bg-emerald-50 text-emerald-700':summary.percent>=80?'border-teal-200 bg-teal-50 text-teal-700':summary.percent>=50?'border-amber-200 bg-amber-50 text-amber-700':'border-red-200 bg-red-50 text-red-700';return`<button type="button" class="vehicle-frequency-summary mx-auto flex min-h-[42px] min-w-[62px] flex-col items-center justify-center rounded-md border ${tone} px-1 py-1" onclick="vehicleScheduleShared.openFrequencyDetail(${rowIndex},'${code}')" title="${summary.completed}/${summary.required} completed · ${summary.exceptions} X · ${summary.pending} pending · Click to open ${vehicleFrequencyName(code)} detail"><span class="text-[10px] font-black pointer-events-none">${summary.required?`${summary.completed}/${summary.required}`:'—'}</span><span class="text-[9px] font-black pointer-events-none">${summary.required?`${summary.percent}%`:'No due'}</span></button>`;}
function cycleStatus(cell){if(!cell)return;}
function ensureVehicleFrequencyDialog(){let dialog=document.getElementById('vehicle-frequency-detail-dialog');if(dialog)return dialog;dialog=document.createElement('dialog');dialog.id='vehicle-frequency-detail-dialog';dialog.className='vehicle-frequency-detail-dialog';dialog.innerHTML=`<div class="vehicle-frequency-panel"><div class="vehicle-frequency-header"><div><p class="vehicle-frequency-eyebrow">MAINTENANCE FREQUENCY DETAIL</p><h3 id="vehicle-frequency-title">Vehicle Maintenance</h3><p id="vehicle-frequency-subtitle"></p></div><button type="button" class="vehicle-frequency-close" onclick="vehicleScheduleShared.closeFrequencyDetail()" aria-label="Close">×</button></div><div id="vehicle-frequency-summary" class="vehicle-frequency-summary-grid"></div><div id="vehicle-frequency-grid" class="vehicle-frequency-grid"></div><div class="vehicle-frequency-legend"><span>✓ Completed</span><span>X Not accomplished</span><span>— Pending / Upcoming</span><span>N/A Not applicable</span></div></div>`;document.body.appendChild(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();closeFrequencyDetail();});return dialog;}
function openFrequencyDetail(rowIndex,freq){const state=loadState(),row=state.rows?.[Number(rowIndex)];if(!row)return;const code=String(freq||'').toLowerCase(),dialog=ensureVehicleFrequencyDialog(),summary=vehicleFrequencySummary(state,row,rowIndex,code),items=vehicleFrequencyItems(code),today=vehicleToday(),title=dialog.querySelector('#vehicle-frequency-title'),subtitle=dialog.querySelector('#vehicle-frequency-subtitle'),summaryHost=dialog.querySelector('#vehicle-frequency-summary'),grid=dialog.querySelector('#vehicle-frequency-grid');if(title)title.textContent=`${vehicleFrequencyName(code)} · ${String(row.component||'Vehicle')}`;if(subtitle)subtitle.textContent=String(row.task||'');if(summaryHost)summaryHost.innerHTML=`<div><span>Completed</span><strong>${summary.completed}/${summary.required}</strong></div><div><span>Compliance</span><strong>${summary.percent}%</strong></div><div><span>Pending</span><strong>${summary.pending}</strong></div><div><span>Exceptions</span><strong>${summary.exceptions}</strong></div>`;if(grid){const bucket=vehicleFrequencyBucket(state,row,rowIndex,code,false);grid.innerHTML=items.map(item=>{const status=normalizeStatus(bucket[item.key]),due=String(item.dueKey)<=today;let tone='is-upcoming',symbol='—',label='Upcoming';if(item.locked){tone='is-locked';label='Not applicable';}else if(status==='checked'){tone='is-checked';symbol='✓';label=due?'Completed':'Completed · Advance';}else if(status==='x'){tone='is-x';symbol='X';label=due?'Not accomplished':'Not accomplished · Advance';}else if(due){tone='is-pending';label='Pending';}const click=item.locked?'':`onclick="vehicleScheduleShared.cycleFrequencyOccurrence(${Number(rowIndex)},'${code}','${String(item.key).replace(/'/g,"\\'")}',this)"`;return`<button type="button" class="vehicle-frequency-item ${tone}" ${click} ${item.locked?'disabled':''}><div class="vehicle-frequency-code">${item.label}</div><div class="vehicle-frequency-sub">${item.subLabel||''}</div><div class="vehicle-frequency-symbol">${symbol}</div><div class="vehicle-frequency-status">${label}</div></button>`;}).join('');}if(!dialog.open)dialog.showModal();}
function closeFrequencyDetail(){const d=document.getElementById('vehicle-frequency-detail-dialog');if(d?.open)d.close();}
async function cycleFrequencyOccurrence(rowIndex,freq,periodKey,button){if(!button||button.disabled)return;const state=loadState(),row=state.rows?.[Number(rowIndex)];if(!row)return;const bucket=vehicleFrequencyBucket(state,row,rowIndex,freq,true),current=normalizeStatus(bucket[periodKey]),next=current===''?'checked':current==='checked'?'x':'';bucket[periodKey]=next;saveState(state);scheduleAutoSave();window.setTimeout(()=>openFrequencyDetail(rowIndex,freq),40);}

function renderRows(state, editable) {
const rows = Array.isArray(state?.rows)
? state.rows
: [];

const visibleRows = groupVehicleRowEntries(rows
.map((row, rowIndex) => ({
row,
rowIndex
}))
.filter(({ row }) =>
!isVehicleStructureDeleted(row)
));

const componentCounts = new Map();
visibleRows.forEach(({ row }) => {
const key = String(row?.component || '').trim().toUpperCase();
componentCounts.set(key, (componentCounts.get(key) || 0) + 1);
});
const renderedComponents = new Set();

return visibleRows.map(({ row, rowIndex }, visibleIndex) => {
const componentKey = String(row?.component || '').trim().toUpperCase();
const firstInComponent = !renderedComponents.has(componentKey);
renderedComponents.add(componentKey);
return `

<tr>

${visibleIndex === 0 ? `<td rowspan="${visibleRows.length}" class="border border-black p-2 text-center align-top">Vehicle</td>` : ''}

${firstInComponent ? `<td class="border border-black p-2 align-middle" rowspan="${componentCounts.get(componentKey)}">${escapeVehicleHtml(row.component)}</td>` : ''}

<td class="border border-black p-2 align-middle">${escapeVehicleHtml(row.task)}</td>

${FREQUENCIES.map((freq) => {

const key = freq.toLowerCase();

return `<td class="border border-black p-1 text-center align-middle">${renderStatusCell(state,row,rowIndex,key,editable)}</td>`;

}).join('')}

</tr>

`;
}).join('');

}

function renderActions(mode) {

if (mode === 'admin') {

return `

<div class="max-w-[1400px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">

<button onclick="vehicleScheduleShared.printForm()" class="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-black transition shadow-md">

<i class="fa-solid fa-print text-lg"></i> Print Form

</button>

<button onclick="vehicleScheduleAdmin.save()" class="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition">

Save Vehicle Form

</button>

</div>

`;

}

return `

<div class="max-w-[1400px] mx-auto flex justify-end gap-3 mt-6 no-print p-4">

<button type="button" data-maintenance-print onclick="vehicleScheduleShared.printForm()" class="bg-slate-200 text-slate-700 hover:bg-slate-300 px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition shadow-sm">

<i class="fa-solid fa-print text-lg"></i> Print Form

</button>

</div>

`;

}

function fitScreenForm() {

const host = document.querySelector('[data-vehicle-pm-fit-host]');

const sheet = document.querySelector('[data-vehicle-pm-fit-sheet]');

const table = sheet?.querySelector('.vehicle-pm-table');

if (!host || !sheet || !table) return;

sheet.style.zoom = '1';

sheet.style.width = '100%';

const availableWidth = Math.max(320, host.clientWidth - 2);

const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);

let scale = Math.min(1, availableWidth / naturalWidth);

if (window.innerWidth >= 900) {

scale = Math.max(scale, 0.80);

} else {

scale = 1;

}

sheet.style.zoom = String(scale);

sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';

}

function bindScreenFit() {

if (window.__vehiclePmFitHandler) {

window.removeEventListener('resize', window.__vehiclePmFitHandler);

}

window.__vehiclePmFitHandler = () => {

window.requestAnimationFrame(() => fitScreenForm());

};

window.addEventListener('resize', window.__vehiclePmFitHandler);

}

function render(mode = 'admin', options = {}) {

currentMode = mode === 'user' ? 'user' : 'admin';

const state = loadState();

// Both Admin and User can update D / W / M / Q / S / A status cells.

const canEditStatus = currentMode === 'admin' || currentMode === 'user';

// Keep the Year field read-only on the User side.

const readOnlyYear = currentMode === 'user';

const isAdmin = currentMode === 'admin';

if (!options.skipInitialize) {

initialize(currentMode);

}

return `

<div class="vehicle-pm-shell space-y-5">

<section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">

<div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">

<div class="min-w-0">

<div class="mb-1 flex flex-wrap items-center gap-2">

<span class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">

<i class="fa-solid fa-car-side"></i>

Vehicle Maintenance Plan

</span>

<span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">

<i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>

${isAdmin ? 'Admin / IT Focal' : 'User'}

</span>

</div>

<h3 class="text-lg font-bold text-slate-900">Vehicle Maintenance Plan</h3>

<p class="mt-1 text-xs leading-5 text-slate-500">

Record and monitor preventive maintenance status for each vehicle component using the dedicated Vehicle maintenance database.

</p>

</div>

<div class="flex flex-wrap items-center gap-2">

${
isAdmin &&
window.nonITMaintenanceStructureManager
? window.nonITMaintenanceStructureManager.renderButtons('vehicle_pm')
: ''
}

<button type="button"

data-maintenance-print
onclick="vehicleScheduleShared.printForm()"

class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">

<i class="fa-solid fa-print"></i>

Print A4

</button>

</div>

</div>

</section>

${renderDateRecordBar()}

<section class="grid grid-cols-1 gap-3 lg:grid-cols-3 no-print">

<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

<div class="flex items-start gap-3">

<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">

<i class="fa-solid fa-check-double"></i>

</div>

<div>

<p class="text-xs font-bold text-slate-800">Status Cycle</p>

<p class="mt-1 text-xs leading-5 text-slate-500">

Click any frequency cell to cycle

<strong class="text-slate-700">blank → ✓ → X → blank</strong>.

</p>

</div>

</div>

</div>

<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

<div class="flex items-start gap-3">

<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">

<i class="fa-solid fa-calendar-check"></i>

</div>

<div>

<p class="text-xs font-bold text-slate-800">Maintenance Frequency</p>

<p class="mt-1 text-xs leading-5 text-slate-500">

D = Daily · W = Weekly · M = Monthly · Q = Quarterly · S = Semi-Annual · A = Annual. Click a frequency summary to open its detailed schedule.

</p>

</div>

</div>

</div>

<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

<div class="flex items-start gap-3">

<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">

<i class="fa-solid fa-calendar"></i>

</div>

<div>

<p class="text-xs font-bold text-slate-800">Schedule Year</p>

<p class="mt-1 text-xs leading-5 text-slate-500">

${isAdmin ? 'Admin may update the schedule year.' : 'The schedule year is read-only on the User side.'}

</p>

</div>

</div>

</div>

</section>

<style>

.vehicle-status-cell {

width: 100%;

min-height: 34px;

display: flex;

align-items: center;

justify-content: center;

user-select: none;

cursor: default;

transition: background-color .15s ease, box-shadow .15s ease;

}

.vehicle-status-cell.vehicle-status-editable {

cursor: pointer;

}

.vehicle-status-cell.vehicle-status-editable:hover {

background: #eff6ff;

box-shadow: inset 0 0 0 1px #bfdbfe;

}

.vehicle-status-cell.is-checked {

background: #ecfdf5 !important;

}

.vehicle-status-cell.is-x {

background: #fef2f2 !important;

}

.vehicle-status-value {

display: none !important;

}

.vehicle-status-symbol {

display: inline-flex;

min-width: 20px;

min-height: 20px;

align-items: center;

justify-content: center;

font-family: Arial, Helvetica, sans-serif;

font-size: 18px;

line-height: 1;

font-weight: 800;

color: #047857;

}

.vehicle-status-symbol.is-x {

font-size: 16px;

color: #b91c1c;

}

[data-vehicle-pm-fit-host] {

overflow-x: auto;

overflow-y: hidden;

}

[data-vehicle-pm-fit-sheet] {

transform-origin: top left;

}

.vehicle-pm-table {

min-width: 980px;

table-layout: fixed;

border-collapse: collapse;

}

.vehicle-pm-table th,

.vehicle-pm-table td {

border-color: #cbd5e1 !important;

}

.vehicle-pm-table thead th {

background: #f8fafc !important;

color: #475569;

font-weight: 800;

letter-spacing: .035em;

}

.vehicle-pm-table tbody tr:hover > td {

background-color: #f8fafc;

}

.vehicle-signatory-designation{
cursor:text!important;
pointer-events:auto!important;
}

@media (max-width: 899px) {

[data-vehicle-pm-fit-sheet] {

width: max-content !important;

zoom: 1 !important;

}

}

.vehicle-frequency-detail-dialog{width:min(1180px,calc(100vw - 36px));max-width:1180px;border:0;border-radius:18px;padding:0;overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.35)}
.vehicle-frequency-detail-dialog::backdrop{background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}
.vehicle-frequency-panel{background:#fff;max-height:min(90vh,920px);overflow:auto}.vehicle-frequency-header{position:sticky;top:0;z-index:4;display:flex;justify-content:space-between;gap:18px;padding:20px 22px;background:#eff6ff;border-bottom:1px solid #dbeafe}.vehicle-frequency-eyebrow{margin:0;color:#2563eb;font-size:9px;font-weight:900;letter-spacing:.08em}.vehicle-frequency-header h3{margin:5px 0 0;font-size:18px;font-weight:900;color:#0f172a}.vehicle-frequency-header p:last-child{margin:5px 0 0;color:#64748b;font-size:11px}.vehicle-frequency-close{width:38px;height:38px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#64748b;font-size:24px;cursor:pointer}.vehicle-frequency-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding:16px 22px 0}.vehicle-frequency-summary-grid>div{border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;background:#fff}.vehicle-frequency-summary-grid span{display:block;color:#94a3b8;font-size:8px;font-weight:900;text-transform:uppercase}.vehicle-frequency-summary-grid strong{display:block;margin-top:4px;color:#0f172a;font-size:18px;font-weight:900}.vehicle-frequency-grid{display:grid;grid-template-columns:repeat(7,minmax(120px,1fr));gap:10px;padding:16px 22px 20px}.vehicle-frequency-item{min-height:124px;border:1px solid #e2e8f0;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:12px 8px;background:#fff;cursor:pointer}.vehicle-frequency-item.is-checked{background:#ecfdf5;border-color:#a7f3d0;color:#047857}.vehicle-frequency-item.is-x{background:#fef2f2;border-color:#fecaca;color:#b91c1c}.vehicle-frequency-item.is-pending{background:#fffbeb;border-color:#fde68a;color:#b45309}.vehicle-frequency-item.is-upcoming,.vehicle-frequency-item.is-locked{background:#f1f5f9;border-color:#e2e8f0;color:#94a3b8}.vehicle-frequency-code{font-size:12px;font-weight:900}.vehicle-frequency-sub{margin-top:2px;font-size:8px;opacity:.7}.vehicle-frequency-symbol{margin-top:18px;font-size:26px;line-height:1;font-weight:900}.vehicle-frequency-status{margin-top:auto;font-size:8px;font-weight:900;text-transform:uppercase;text-align:center}.vehicle-frequency-legend{display:flex;flex-wrap:wrap;gap:18px;padding:0 22px 20px;color:#64748b;font-size:9px;font-weight:700}@media(max-width:900px){.vehicle-frequency-grid{grid-template-columns:repeat(4,minmax(100px,1fr))}.vehicle-frequency-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media print {

@page {

size: A4 landscape;

margin: 8mm;

}

.vehicle-status-cell,

.vehicle-status-cell.is-checked,

.vehicle-status-cell.is-x {

background: transparent !important;

box-shadow: none !important;

}

.vehicle-status-symbol,

.vehicle-status-symbol.is-x {

color: #000 !important;

font-size: 16px !important;

}

}

</style>

<section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-vehicle-pm-fit-host>

<div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">

<div>

<p class="text-xs font-bold text-slate-800">Vehicle PM Worksheet</p>

<p class="mt-0.5 text-[11px] text-slate-500">

The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.

</p>

</div>

<div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">

<i class="fa-solid fa-table-columns"></i>

Dedicated maintenance form

</div>

</div>

<div class="printable-area bg-white text-black font-sans text-[11px] leading-tight" data-vehicle-pm-fit-sheet>

<div class="vehicle-print-header px-4 pb-4 pt-6 text-center">

<p class="text-xs text-slate-600">Republic of the Philippines</p>

<p class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION AND SKILLS DEVELOPMENT AUTHORITY</p>

<p class="text-xs uppercase font-bold text-slate-900">TESDA-ALBAY PROVINCIAL OFFICE</p>

<p class="text-[10px] text-slate-500">Rawis, Legazpi City</p>

<h2 class="mt-4 text-sm font-black uppercase tracking-wide text-slate-900">Vehicle Maintenance Schedule</h2>

<div class="mt-3 flex flex-wrap items-center justify-center gap-3">

<div class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">

<span class="font-semibold uppercase text-slate-500">For the Year</span>

${renderYearField(state.header.year, readOnlyYear)}

</div>

<div class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">

<span class="font-semibold uppercase text-slate-500">Serial No.</span>

${renderSerialNoField(state.header.serialNo,false)}

</div>

</div>

</div>

<div class="overflow-x-auto">

<table class="vehicle-pm-table w-full border-collapse border border-slate-300 bg-white">

<thead>

<tr class="text-center font-bold uppercase text-[10px]">

<th class="border p-2 w-28">Articles</th>

<th class="border p-2 w-64">Component</th>

<th class="border p-2 w-48">Task</th>

<th colspan="6" class="border p-2">Frequency</th>

</tr>

<tr class="text-center font-bold uppercase text-[10px]">

<th class="border p-2"></th>

<th class="border p-2"></th>

<th class="border p-2"></th>

${FREQUENCIES.map((freq) => `<th class="border p-2 w-12">${freq}</th>`).join('')}

</tr>

</thead>

<tbody>

${renderRows(state, canEditStatus)}

</tbody>

</table>

</div>

<div class="vehicle-print-signatories mt-12 grid grid-cols-1 gap-12 px-8 pb-8 md:grid-cols-2 text-xs">

<div class="text-center">

<p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Prepared By:</p>

${renderNameField(state.header.preparedBy,'preparedBy')}
${renderDesignationField(state.header.preparedDesignation||'IT Focal','preparedDesignation')}

</div>

<div class="text-center">

<p class="mb-8 text-left text-[10px] font-semibold text-slate-600">Approved by:</p>

${renderNameField(state.header.approvedBy,'approvedBy')}
${renderDesignationField(state.header.approvedDesignation||'Supervising TESDS','approvedDesignation')}


</div>

</div>

</div>

</section>

<script>

setTimeout(function () {

if (window.vehicleScheduleShared) {

if (typeof window.vehicleScheduleShared.bindScreenFit === 'function') {

window.vehicleScheduleShared.bindScreenFit();

}

if (typeof window.vehicleScheduleShared.fitScreenForm === 'function') {

window.vehicleScheduleShared.fitScreenForm();

}

}

}, 0);

<\\\\\\\\/script>

</div>

`;

}

function printForm() {

const printArea = document.querySelector('.printable-area');

if (!printArea) {

alert('Vehicle Maintenance Schedule is not available for printing.');

return;

}

const printWindow = window.open('', '_blank', 'width=1400,height=900');

if (!printWindow) {

alert('Please allow pop-ups so the A4 portrait print preview can open.');

return;

}

const clone = printArea.cloneNode(true);
window.maintenanceProgress?.restorePrintLayout(clone);

clone.style.zoom = '1';

clone.style.width = '100%';

clone.removeAttribute('data-vehicle-pm-fit-sheet');

// Keep the selected year, but print it as plain text.

const sourceYear = printArea.querySelector('[data-vehicle-key="header:year"]');

const clonedYear = clone.querySelector('[data-vehicle-key="header:year"]');

if (sourceYear && clonedYear) {

const yearText = clone.ownerDocument.createElement('span');

yearText.className = 'vehicle-print-year';

yearText.textContent = String(sourceYear.value || '').trim();

clonedYear.replaceWith(yearText);

}

const sourceSerialNo=printArea.querySelector('[data-vehicle-key="header:serialNo"]'),clonedSerialNo=clone.querySelector('[data-vehicle-key="header:serialNo"]');

if(sourceSerialNo&&clonedSerialNo){

const serialText=clone.ownerDocument.createElement('span');

serialText.className='vehicle-print-serial';

serialText.textContent=String(sourceSerialNo.value||'').trim()||'—';

clonedSerialNo.replaceWith(serialText);

}

const sourcePrepared=printArea.querySelector('[data-vehicle-key="header:preparedBy"]'),clonedPrepared=clone.querySelector('[data-vehicle-key="header:preparedBy"]');

if(sourcePrepared&&clonedPrepared){const span=clone.ownerDocument.createElement('span');span.className='vehicle-print-name';span.textContent=String(sourcePrepared.value||'').trim()||'—';clonedPrepared.replaceWith(span);}

const sourcePreparedDesignation=printArea.querySelector('[data-vehicle-key="header:preparedDesignation"]'),clonedPreparedDesignation=clone.querySelector('[data-vehicle-key="header:preparedDesignation"]');
if(sourcePreparedDesignation&&clonedPreparedDesignation){const span=clone.ownerDocument.createElement('span');span.className='vehicle-print-designation';span.textContent=String(sourcePreparedDesignation.value||'').trim()||'—';clonedPreparedDesignation.replaceWith(span);}

const sourceApproved=printArea.querySelector('[data-vehicle-key="header:approvedBy"]'),clonedApproved=clone.querySelector('[data-vehicle-key="header:approvedBy"]');

if(sourceApproved&&clonedApproved){const span=clone.ownerDocument.createElement('span');span.className='vehicle-print-name';span.textContent=String(sourceApproved.value||'').trim()||'—';clonedApproved.replaceWith(span);}

const sourceApprovedDesignation=printArea.querySelector('[data-vehicle-key="header:approvedDesignation"]'),clonedApprovedDesignation=clone.querySelector('[data-vehicle-key="header:approvedDesignation"]');
if(sourceApprovedDesignation&&clonedApprovedDesignation){const span=clone.ownerDocument.createElement('span');span.className='vehicle-print-designation';span.textContent=String(sourceApprovedDesignation.value||'').trim()||'—';clonedApprovedDesignation.replaceWith(span);}

// Synchronize the current ✓ / X marks into the cloned print copy.

const sourceStatusInputs = printArea.querySelectorAll('.vehicle-status-value');

const clonedStatusInputs = clone.querySelectorAll('.vehicle-status-value');

sourceStatusInputs.forEach((sourceInput, index) => {

const targetInput = clonedStatusInputs[index];

if (!targetInput) return;

const status = normalizeStatus(sourceInput.value);

const wrapper = targetInput.closest('.vehicle-status-cell');

const symbol = wrapper?.querySelector('.vehicle-status-symbol');

targetInput.value = status;

if (symbol) {

symbol.textContent = getStatusSymbol(status);

symbol.classList.toggle('is-x', status === 'x');

}

});

const styles = `


* {

box-sizing: border-box;

}

html,

body {

margin: 0;

padding: 0;

width: 100%;

background: #ffffff;

color: #000000;

font-family: Arial, Helvetica, sans-serif;

-webkit-print-color-adjust: exact;

print-color-adjust: exact;

}

.vehicle-print-sheet {

width: 100%;

max-width: 277mm;

margin: 0 auto;

padding-top: 1mm;

}

.printable-area {

width: 100% !important;

max-width: none !important;

margin: 0 !important;

padding: 0 !important;

border: 0 !important;

border-radius: 0 !important;

box-shadow: none !important;

background: #ffffff !important;

font-size: 8px !important;

line-height: 1.08 !important;

}

.vehicle-print-header {

text-align: center !important;

margin: 0 0 4mm 0 !important;

padding: 0 !important;

}
.vehicle-print-header p {
margin: 0.5px 0 !important;
font-size: 7px !important;
line-height: 1.08 !important;
}
.vehicle-print-header p:nth-child(2) {
font-size: 8px !important;
font-weight: 700 !important;
}
.vehicle-print-header h2 {
margin: 2mm 0 0 !important;
font-size: 12px !important;
line-height: 1.1 !important;
}
.vehicle-print-header .mt-2 {
margin-top: 1.5mm !important;
font-size: 8px !important;
}
.overflow-x-auto {
overflow: visible !important;
}
table {
width: 100% !important;
border-collapse: collapse !important;
table-layout: fixed !important;
border: 1.2px solid #000000 !important;
font-size: 7.5px !important;
}
th,
td {
border: 0.7px solid #000000 !important;
padding: 2px 2.5px !important;
vertical-align: middle !important;
line-height: 1.08 !important;
color: #000000 !important;
background: #ffffff !important;
}
th {
text-align: center !important;
font-size: 6.8px !important;
font-weight: 700 !important;
background: #f2f2f2 !important;
}
tr {
break-inside: avoid;
page-break-inside: avoid;
}
.vehicle-status-value {
display: none !important;
}
.vehicle-status-cell {
min-height: 0 !important;
height: auto !important;
display: flex !important;
align-items: center !important;
justify-content: center !important;
margin: 0 !important;
padding: 0 !important;
background: transparent !important;
}
.vehicle-status-symbol {
display: inline-block !important;
min-width: 0 !important;
min-height: 0 !important;
margin: 0 !important;
padding: 0 !important;
font-family: Arial, Helvetica, sans-serif !important;
font-size: 10px !important;
line-height: 1 !important;
font-weight: 700 !important;
color: #000000 !important;
}
.vehicle-print-year,
.vehicle-print-name{display:block;border-bottom:0.7px solid #000;padding-bottom:1mm;text-align:center;font-size:8px;font-weight:700;text-transform:uppercase;}
.vehicle-print-designation{display:block;margin-top:1mm;text-align:center;font-size:7px;font-style:italic;font-weight:400;text-transform:none;}
.vehicle-print-serial {
display: inline-block;
min-width: 22mm;
padding-bottom: 1mm;
border-bottom: 0.7px solid #000000;
text-align: center;
font-size: 9px;
font-weight: 700;
}
.vehicle-print-serial {
min-width: 42mm;
}
/* Landscape proportions */
table th:nth-child(1),
table td:nth-child(1) {
width: 23mm !important;
}
table th:nth-child(2),
table td:nth-child(2) {
width: 72mm !important;
}
table th:nth-child(3),
table td:nth-child(3) {
width: 70mm !important;
}
.vehicle-print-signatories {
margin-top: 7mm !important;
padding: 0 18mm !important;
display: grid !important;
grid-template-columns: 1fr 1fr !important;
column-gap: 30mm !important;
font-size: 7.5px !important;
break-inside: avoid !important;
page-break-inside: avoid !important;
}
.vehicle-print-signatories p {
margin-top: 1mm !important;
margin-bottom: 3mm !important;
}
.vehicle-print-signatories .border-b {
border-bottom: 0.7px solid #000000 !important;
padding-bottom: 1mm !important;
font-size: 8px !important;
}
.no-print {
display: none !important;
}
`;
window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'vehicle-print-sheet');
}
function scheduleAutoSave() {
const period = getSelectedDate();
const state = collectStateFromDom();


api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {

const savedBy =
getCurrentSaverName() ||
currentSavedBy ||
'System User';
const savedAt =
new Date().toISOString();

state.header.year = String(
new Date(period + 'T00:00:00').getFullYear()
);

state.__record_meta = {
...(state.__record_meta && typeof state.__record_meta === 'object'
? state.__record_meta
: {}),
savedBy,
savedAt
};

try {
if (
typeof api === 'undefined' ||
typeof api.post !== 'function'
) {
throw new Error(
'Vehicle Maintenance Plan database API is unavailable.'
);
}

const result = await api.post(
'saveMaintenanceForm',
{
form_type: FORM_TYPE,
formType: FORM_TYPE,
form_name: FORM_NAME,
formName: FORM_NAME,
role: 'shared',
period,
recordId: [
FORM_TYPE,
'shared',
period
].join(':'),
saved_by: savedBy,
savedBy,
editBasis: getCachedRecord(period)?.data,
maintenanceEditSource: 'editor',
data: state
}
);

if (!result?.success) {
throw new Error(
result?.error ||
result?.message ||
'Vehicle Maintenance Plan autosave failed.'
);
}

if (period !== getSelectedDate() || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
    setCachedRecord(period, state, result.lastUpdated, savedBy);
    return;
}
currentRecordFound = true;
currentLastUpdated =
result.lastUpdated ||
result.updated_at ||
result.updatedAt ||
savedAt;

currentSavedBy =
getSavedByFromRecord(
result,
state
) || savedBy;

state.__record_meta = {
...(state.__record_meta || {}),
savedBy: currentSavedBy,
savedAt: currentLastUpdated
};

saveState(state);
setCachedRecord(
period,
state,
currentLastUpdated,
currentSavedBy
);

const status =
document.getElementById(
'vehicle-pm-record-status'
);

if (status) {
status.textContent =
formatRecordStatusLine(
currentLastUpdated,
currentSavedBy
);

status.classList.remove(
'text-slate-500',
'text-red-600'
);

status.classList.add(
'text-slate-700'
);
}

publishVehicleAuthoritativeRecord(period,state,currentLastUpdated,currentSavedBy,result,'vehicle-authoritative-autosave');
} catch (error) {
console.error(
'Vehicle Maintenance Plan dedicated-sheet autosave failed:',
error
);
const status = document.getElementById('vehicle-pm-record-status');
if (status) {
status.textContent = `Save failed: ${error?.message || 'The database did not confirm the change.'}`;
status.classList.remove('text-slate-500', 'text-slate-700');
status.classList.add('text-red-600');
}
}
}, 500);

return {
success: true,
scheduled: true,
mode: 'direct-api-dedicated-sheet',
delayMs: 500
};
}

async function save() {
const state = collectStateFromDom();
const period = getSelectedDate();
const savedBy =
getCurrentSaverName() ||
currentSavedBy ||
'System User';
const saveStartedAt =
new Date().toISOString();

state.header.year = String(
new Date(period + 'T00:00:00').getFullYear()
);

state.__record_meta = {
...(state.__record_meta && typeof state.__record_meta === 'object'
? state.__record_meta
: {}),
savedBy,
savedAt: saveStartedAt
};

if (
typeof api === 'undefined' ||
typeof api.post !== 'function'
) {
return {
success: false,
synced: false,
error: 'Vehicle Maintenance Plan database API is unavailable.'
};
}

const result = await api.post(
'saveMaintenanceForm',
{
form_type: FORM_TYPE,
formType: FORM_TYPE,
form_name: FORM_NAME,
formName: FORM_NAME,
role: 'shared',
period,
recordId: [
FORM_TYPE,
'shared',
period
].join(':'),
saved_by: savedBy,
savedBy,
editBasis: getCachedRecord(period)?.data,
maintenanceEditSource: 'editor',
data: state
}
);

if (result?.success) {
currentRecordFound = true;
currentLastUpdated =
result.lastUpdated ||
result.updated_at ||
result.updatedAt ||
saveStartedAt;

currentSavedBy =
getSavedByFromRecord(
result,
state
) || savedBy;

state.__record_meta = {
...(state.__record_meta || {}),
savedBy: currentSavedBy,
savedAt: currentLastUpdated
};

saveState(state);
setCachedRecord(
period,
state,
currentLastUpdated,
currentSavedBy
);

const status =
document.getElementById(
'vehicle-pm-record-status'
);

if (status) {
status.textContent =
formatRecordStatusLine(
currentLastUpdated,
currentSavedBy
);

status.classList.remove(
'text-slate-500',
'text-red-600'
);

status.classList.add(
'text-slate-700'
);
}

publishVehicleAuthoritativeRecord(period,state,currentLastUpdated,currentSavedBy,result,'vehicle-authoritative-save');
}

return result;
}

async function applyGpmpStatusUpdate(update={}) {
const requestedRowId=String(update.rowId||'').trim();
let rowIndex=Number(update.rowIndex);
const freq=String(update.freq||'').trim().toLowerCase();
const status=normalizeStatus(update.status);
const requestedDate=String(update.date||update.period||'').trim();
const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
?requestedDate
:getSelectedDate();

if(
(!requestedRowId&&(
!Number.isInteger(rowIndex)||
rowIndex<0
))||
!['d','w','m','q','s','a'].includes(freq)
){
return{
success:false,
synced:false,
error:'Invalid Vehicle GPMP status target.'
};
}

if(
typeof api==='undefined'||
typeof api.post!=='function'
){
return{
success:false,
synced:false,
error:'Vehicle Maintenance Plan database API is unavailable.'
};
}

let sourceState=null;

try{
const current=
await fetchVehicleRecordFromDatabase(period);

if(
current?.success&&
current?.found&&
current?.data&&
typeof current.data==='object'
){
sourceState=
current.data.data&&
typeof current.data.data==='object'&&
!Array.isArray(current.data.data)
?current.data.data
:current.data;
}
}catch(error){
console.warn(
'Vehicle GPMP source refresh failed before update:',
error
);
}

const normalized = applyEffectiveVehicleStructure(
normalizeLoadedState(sourceState || cloneDefaultState()), period);

const editBasis = JSON.parse(JSON.stringify(normalized));
if(requestedRowId){
const foundIndex=
normalized.rows.findIndex(
(row,index)=>
vehicleRowId(row,index)===requestedRowId
);

if(foundIndex>=0){
rowIndex=foundIndex;
}
}

if(!normalized.rows?.[rowIndex]||isVehicleStructureDeleted(normalized.rows[rowIndex])){
return{
success:false,
synced:false,
error:'Vehicle GPMP target row no longer matches the maintenance form structure.'
};
}

normalized.rows[rowIndex].checks[freq]=status;
normalized.header.year=period.slice(0,4);

const savedBy=
getCurrentSaverName()||
currentSavedBy||
'System User';
const savedAt=
new Date().toISOString();

normalized.__record_meta={
...(normalized.__record_meta&&typeof normalized.__record_meta==='object'
?normalized.__record_meta
:{}),
savedBy,
savedAt
};

const result=
await api.post(
'saveMaintenanceForm',
{
form_type:FORM_TYPE,
formType:FORM_TYPE,
form_name:FORM_NAME,
formName:FORM_NAME,
role:'shared',
period,
recordId:[
FORM_TYPE,
'shared',
period
].join(':'),
saved_by:savedBy,
savedBy,
editBasis,
maintenanceEditSource: 'override',
data:normalized
}
);

if (result?.success && result.data) Object.assign(normalized, result.data);
if(result?.success){
const finalUpdated=
result.lastUpdated||
result.updated_at||
result.updatedAt||
savedAt;

const finalSavedBy=
getSavedByFromRecord(
result,
normalized
)||savedBy;

if(period===getSelectedDate()){
currentRecordFound=true;
currentLastUpdated=finalUpdated;
currentSavedBy=finalSavedBy;

saveState(normalized);
setCachedRecord(
period,
normalized,
currentLastUpdated,
currentSavedBy
);

rerenderCurrentForm(
currentMode
);
}

publishVehicleAuthoritativeRecord(period,normalized,currentLastUpdated,currentSavedBy,result,'vehicle-admin-override');
}

return result;
}

function getGpmpArticleDefinition(){
let source=null;
const live=document.querySelectorAll('[data-vehicle-key^="row:"]');
if(live.length)source=collectStateFromDom();
if(!source)source=loadState();
return{
key:'vehicle_pm',
article:'VEHICLE',
title:'Vehicle Maintenance Plan',
formType:FORM_TYPE,
year:String(source?.header?.year||new Date(getSelectedDate()+'T00:00:00').getFullYear()),
serialNo:String(source?.header?.serialNo||'').trim(),preparedBy:String(source?.header?.preparedBy||'').trim(),preparedDesignation:String(source?.header?.preparedDesignation||'').trim(),approvedBy:String(source?.header?.approvedBy||'').trim(),approvedDesignation:String(source?.header?.approvedDesignation||'').trim(),
rows:Array.isArray(source?.rows)?groupVehicleRowEntries(source.rows
.map((row,rowIndex)=>({row,rowIndex}))
.filter(({row})=>!isVehicleStructureDeleted(row)))
.map(({row,rowIndex})=>({
rowId:vehicleRowId(row,rowIndex),
rowIndex,
component:String(row?.component||'').trim(),
task:String(row?.task||'').trim(),
checks:FREQUENCIES.reduce((out,freq)=>{
const key=freq.toLowerCase();
out[key]=normalizeStatus(row?.checks?.[key]);
return out;
},{})
})):[]
};
}
function getDefaultGpmpArticleDefinition(){
const source=cloneDefaultState();
source.header.year=String(new Date(getSelectedDate()+'T00:00:00').getFullYear());
applyEffectiveVehicleStructure(source,getSelectedDate());
return{
key:'vehicle_pm',
article:'VEHICLE',
title:'Vehicle Maintenance Plan',
formType:FORM_TYPE,
year:source.header.year,
serialNo:String(source.header.serialNo||'').trim(),preparedBy:String(source.header.preparedBy||'').trim(),preparedDesignation:String(source.header.preparedDesignation||'').trim(),approvedBy:String(source.header.approvedBy||'').trim(),approvedDesignation:String(source.header.approvedDesignation||'').trim(),
rows:groupVehicleRowEntries(source.rows
.map((row,rowIndex)=>({row,rowIndex}))
.filter(({row})=>!isVehicleStructureDeleted(row)))
.map(({row,rowIndex})=>({
rowId:vehicleRowId(row,rowIndex),
rowIndex,
component:row.component,
task:row.task,
checks:{...row.checks}
}))
};
}
if(typeof window!=='undefined'&&!window.__itsmVehicleRemoteRecordBound){window.__itsmVehicleRemoteRecordBound=true;let vehicleRemoteRefreshTimer=0;window.addEventListener('maintenancecloud:remote-record',event=>{const record=event?.detail?.record||event?.detail?.data||null;if(!record||typeof record!=='object')return;const formType=String(record?.formType||record?.form_type||'').trim();if(formType!==FORM_TYPE)return;const rp=String(record?.period||'').trim(),year=String(vehicleSelectedYear());if(!(rp===year||rp.startsWith(year+'-')))return;if(vehicleRemoteRefreshTimer)window.clearTimeout(vehicleRemoteRefreshTimer);vehicleRemoteRefreshTimer=window.setTimeout(()=>{vehicleRemoteRefreshTimer=0;try{const raw=record?.data?.data&&typeof record.data.data==='object'&&!Array.isArray(record.data.data)?record.data.data:(record?.data&&typeof record.data==='object'&&!Array.isArray(record.data)?record.data:null);const pending=typeof api!=='undefined'&&typeof api.hasLaterMaintenanceEditorSave==='function'&&api.hasLaterMaintenanceEditorSave(FORM_TYPE,rp);if(raw&&!pending){const normalized=normalizeLoadedState(raw);saveState(normalized);currentRecordFound=true;currentLastUpdated=record?.lastUpdated||record?.last_updated||record?.updatedAt||record?.updated_at||currentLastUpdated||new Date().toISOString();currentSavedBy=record?.savedBy||record?.saved_by||currentSavedBy||'';rerenderCurrentForm(currentMode);}loadDate(getSelectedDate(),currentMode,{force:true,rerender:true}).catch(error=>console.error('Vehicle remote database refresh failed:',error));}catch(error){console.error('Vehicle remote record hydration failed:',error);}},180);});}
if (
typeof window !== 'undefined' &&
!window.__itsmVehicleDatabaseRefreshBound
) {
window.__itsmVehicleDatabaseRefreshBound = true;

window.addEventListener(
'itsm:maintenance-refresh',
(event) => {
const detail = event?.detail || {};

if (
detail.formType &&
String(detail.formType) !== FORM_TYPE
) {
return;
}
const source=String(detail.source||'');
const eventRecord=detail.record&&typeof detail.record==='object'?detail.record:null;
if(source.startsWith('vehicle-')&&eventRecord){
const pending=typeof api!=='undefined'&&typeof api.hasLaterMaintenanceEditorSave==='function'&&api.hasLaterMaintenanceEditorSave(FORM_TYPE,String(eventRecord.period||getSelectedDate()).trim());
if(pending)return;
const raw=eventRecord?.data?.data&&typeof eventRecord.data.data==='object'&&!Array.isArray(eventRecord.data.data)?eventRecord.data.data:(eventRecord?.data&&typeof eventRecord.data==='object'&&!Array.isArray(eventRecord.data)?eventRecord.data:null);
if(raw){
const normalized=normalizeLoadedState(raw);
saveState(normalized);
currentRecordFound=true;
currentLastUpdated=eventRecord?.lastUpdated||eventRecord?.last_updated||eventRecord?.updatedAt||eventRecord?.updated_at||currentLastUpdated||new Date().toISOString();
currentSavedBy=eventRecord?.savedBy||eventRecord?.saved_by||currentSavedBy||'';
rerenderCurrentForm(currentMode);
}
return;
}

loadDate(
getSelectedDate(),
currentMode,
{
force: true,
rerender: true
}
).catch((error) => {
console.error(
'Vehicle Maintenance Plan database refresh failed:',
error
);
});
}
);
}

registerVehicleStructureManager();
ensureVehicleStructurePolling();
window.setTimeout(() => {
refreshVehicleStructureRecords({ force: true, rerender: false })
.catch(error => console.warn('[Vehicle] Initial master structure load deferred:', error));
}, 0);

return {
version: MODULE_VERSION,
registerStructureManager: registerVehicleStructureManager,
scheduleAutoSave,
render,
save,
printForm,
cycleStatus,
fitScreenForm,
bindScreenFit,
initialize,
loadDate,
getSelectedDate,
renderDateRecordBar,
applyGpmpStatusUpdate,
getGpmpArticleDefinition,
getDefaultGpmpArticleDefinition,
openFrequencyDetail,
closeFrequencyDetail,
cycleFrequencyOccurrence
};
})();
