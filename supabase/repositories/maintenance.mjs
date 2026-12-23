// Internal repository. Writes require the caller-owned state transaction lock. Call only after server-side authorization.
// Returns raw candidate rows, not legacy API responses or latest-event selection.
const FORM_SHEETS = Object.freeze({
  weekly_monitoring: 'IT_Weekly_Monitoring',
  it_daily_monitoring: 'IT_Daily_Monitoring',
  it_monthly_checklist: 'IT_Monthly_Monitoring',
  it_annual_monitoring: 'IT_Annual_Monitoring',
  plumbing_pm_schedule: 'Plumbing_Monitoring',
  vehicle_pm_schedule: 'Vehicle_PM_Monitoring',
  vehicle_maintenance_schedule: 'Vehicle_Maintenance_Monitoring',
  aircon_pm_schedule: 'Aircon_Monitoring',
  generator_pm_schedule: 'Generator_Monitoring',
  lighting_pm_schedule: 'Lighting_Monitoring',
  gpmp_master_record: 'GPMP_Master_Record',
  building_grounds_preventive_maintenance: 'Building_Grounds_Monitoring',
  housekeeping_maintenance_schedule: 'Housekeeping_Monitoring',
  biometric_preventive_maintenance: 'Biometric_Monitoring',
  waste_disposal_maintenance: 'Waste_Disposal_Monitoring'
});
function filterText(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw new TypeError('Expected string filter');
  return value.trim();
}
export function createMaintenanceRepository(db) {
  if (typeof db?.query !== 'function') throw new TypeError('Database query interface required');
  return Object.freeze({
    async listFormCandidates({formType, recordId} = {}) {
      const type = filterText(formType);
      const id = filterText(recordId);
      const args = [];
      const conditions = [];
      if (type) {
        if (!Object.hasOwn(FORM_SHEETS, type)) throw new RangeError('Unsupported maintenance form type');
        args.push(FORM_SHEETS[type]);
        conditions.push(`source_collection = $${args.length}`);
        args.push(type);
        conditions.push(`btrim(form_type) = $${args.length}`);
      }
      if (id) {
        args.push(id);
        conditions.push(`btrim(record_id) = $${args.length}`);
      }
      const {rows} = await db.query('select source_collection, source_position, source_fields from itsm.native_maintenance_forms' +
        (conditions.length ? ' where ' + conditions.join(' and ') : '') + ' order by source_collection, source_position', args);
      return rows;
    },
    async listHistoryCandidates({formType, recordId} = {}) {
      const type = filterText(formType);
      const id = filterText(recordId);
      const args = [];
      const conditions = ["collection = 'Maintenance_Form_History'", 'position > 1'];
      if (type) { args.push(type); conditions.push(`btrim(fields->>'Form_Type') = $${args.length}`); }
      if (id) { args.push(id); conditions.push(`btrim(fields->>'Record_ID') = $${args.length}`); }
      const {rows} = await db.query('select collection as source_collection, position as source_position, fields as source_fields from itsm.records where ' + conditions.join(' and ') + ' order by position', args);
      return rows;
    }
  });
}




// Batch 11B: persist existing-row changes and new append-only events.
// Caller MUST hold itsm.state FOR UPDATE in the same transaction, validate
// authorization/business rules, and update state version before committing.
// Existing collection headers must already be initialized and unchanged.
export const NATIVE_PERSISTENCE_VERSION = '11B';
export async function persistMaintenanceChanges(tx, {formType, updates = [], inserts = [], history = [], audit = []}) {
  if (!Object.hasOwn(FORM_SHEETS, formType)) throw new RangeError('Unsupported maintenance form type');
  const collection = FORM_SHEETS[formType];
  const names = [collection, 'Maintenance_Form_History', 'Audit_Trail'];
  const validFields = fields => fields && typeof fields === 'object' && !Array.isArray(fields);
  const validRow = row => row && Number.isSafeInteger(row.position) && row.position >= 2 &&
    row.position <= 2147483647 && validFields(row.fields);
  if (![updates, inserts, history, audit].every(Array.isArray)) throw new TypeError('Expected change arrays');
  const formChanges = [...updates, ...inserts];
  if (formChanges.some(row => !validRow(row)) || [...history, ...audit].some(fields => !validFields(fields))) {
    throw new TypeError('Invalid maintenance changes');
  }
  if (new Set(formChanges.map(row => row.position)).size !== formChanges.length) throw new Error('Duplicate form change position');

  // One parameterized statement for the form event, history and audit.
  // INSERT deliberately has no ON CONFLICT: unexpected position collisions
  // must abort the caller's transaction, not overwrite an existing event.
  const {rows:[counts]} = await tx.query(`
    with initialized as (
      select count(*)::integer as n from itsm.collections where name = any($1::text[])
    ), updated as (
      update itsm.records as r set fields = u.fields
      from jsonb_to_recordset($2::jsonb) as u(position integer, fields jsonb), initialized
      where r.collection = ($1::text[])[1] and r.position = u.position and initialized.n = 3
      returning r.position
    ), append_rows as (
      select ($1::text[])[1] as collection, i.position, i.fields
      from jsonb_to_recordset($3::jsonb) as i(position integer, fields jsonb)
      union all
      select ($1::text[])[2], (base.last_position + item.ordinality)::integer, item.fields
      from (select greatest(coalesce(max(position), 1), 1) as last_position from itsm.records where collection = ($1::text[])[2]) base
      cross join jsonb_array_elements($4::jsonb) with ordinality as item(fields, ordinality)
      union all
      select ($1::text[])[3], (base.last_position + item.ordinality)::integer, item.fields
      from (select greatest(coalesce(max(position), 1), 1) as last_position from itsm.records where collection = ($1::text[])[3]) base
      cross join jsonb_array_elements($5::jsonb) with ordinality as item(fields, ordinality)
    ), inserted as (
      insert into itsm.records(collection, position, fields)
      select a.collection, a.position, a.fields from append_rows a, initialized
      where initialized.n = 3
      returning collection
    )
    select (select n from initialized) as initialized,
      (select count(*)::integer from updated) as updated,
      (select count(*)::integer from inserted where collection = ($1::text[])[1]) as inserted,
      (select count(*)::integer from inserted where collection = ($1::text[])[2]) as history,
      (select count(*)::integer from inserted where collection = ($1::text[])[3]) as audit
  `, [names, JSON.stringify(updates), JSON.stringify(inserts), JSON.stringify(history), JSON.stringify(audit)]);
  if (counts.initialized !== names.length) throw new Error('Maintenance collections not initialized');
  if (counts.updated !== updates.length || counts.inserted !== inserts.length ||
      counts.history !== history.length || counts.audit !== audit.length) {
    throw new Error('Maintenance persistence count mismatch; rollback required');
  }
  return {updated: counts.updated, inserted: counts.inserted, history: counts.history, audit: counts.audit};
}