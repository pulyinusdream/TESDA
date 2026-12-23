// Internal native read service. NOT an API handler: authorization must precede use.
import {createMaintenanceRepository} from '../repositories/maintenance.mjs';

function normalizePeriod(value) {
  const text = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) return new Date(date.getTime()+28800000).toISOString().slice(0,10);
  }
  return text;
}
function normalizeRole(value) {
  const role = String(value || 'shared').trim() || 'shared';
  return ['shared','user','staff','admin','it focal'].includes(role.toLowerCase().replace(/[\s_-]+/g,' ')) ? 'shared' : role;
}
const text = value => String(value || '').trim();
const historyFields = {
  historyId:'History_ID', recordId:'Record_ID', formType:'Form_Type', formName:'Form_Name',
  savedBy:'Saved_By', savedByRole:'Saved_By_Role', saveAction:'Save_Action',
  changeSummary:'Change_Summary', preparedBy:'Prepared_By', approvedBy:'Approved_By',
  itemCount:'Item_Count', completedItems:'Completed_Items', pendingItems:'Pending_Items',
  progressStatus:'Progress_Status', savedAt:'Saved_At'
};
export function createMaintenanceService(db, {decodeHistory} = {}) {
  const repository = createMaintenanceRepository(db);
  return Object.freeze({
    // First bounded operation: preserve the legacy history response and filters.
    async getMaintenanceFormHistory(request = {}) {
      const recordId = text(request.recordId);
      const formType = text(request.formType || request.form_type);
      const role = normalizeRole(request.role);
      const period = normalizePeriod(request.period);
      const limit = Math.max(1, Math.min(Number(request.limit) || 100, 500));
      const candidates = await repository.listHistoryCandidates();
      if (!candidates.length) return {success:true, records:[], total:0};
      const rows = candidates.map(row => ({...row.source_fields})).filter(row => Object.values(row).some(value => value !== "" && value !== null)).filter(row =>
        (!recordId || text(row.Record_ID) === recordId) &&
        (!formType || text(row.Form_Type) === formType) &&
        (!request.role || text(row.Role || 'shared') === role) &&
        (!period || normalizePeriod(row.Period) === period)
      ).sort((a,b) => String(b.Saved_At || '').localeCompare(String(a.Saved_At || ''))).slice(0,limit);
      const records = [], warnings = [];
      for (const row of rows) {
        try {
          if (decodeHistory) decodeHistory(row);
          const record = Object.fromEntries(Object.entries(historyFields).map(([key,field]) => [key,row[field] || '']));
          record.role = row.Role || 'shared';
          record.period = normalizePeriod(row.Period);
          record.data = JSON.parse(String(row.Form_Data || '{}'));
          records.push(record);
        } catch {
          warnings.push('Invalid JSON in maintenance history record ' + String(row.History_ID || 'unknown') + '.');
        }
      }
      return {success:true,records,total:records.length,warnings};
    }
  });
}



