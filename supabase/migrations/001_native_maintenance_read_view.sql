-- Additive migration: live relational projection, no copied or stale records.
-- Run as the existing ITSM database owner. No API cutover in this migration.
BEGIN;
CREATE OR REPLACE VIEW itsm.native_maintenance_forms AS
SELECT collection AS source_collection, position AS source_position,
       fields->>'Record_ID' AS record_id,
       fields->>'Form_Type' AS form_type,
       fields->>'Form_Name' AS form_name,
       fields->>'Role' AS role,
       fields->>'Period' AS period,
       fields->>'Saved_By' AS saved_by,
       fields->>'Saved_By_Role' AS saved_by_role,
       fields->>'Created_At' AS created_at_raw,
       fields->>'Last_Updated' AS last_updated_raw,
       fields AS source_fields
FROM itsm.records
WHERE collection IN (
 'IT_Weekly_Monitoring','IT_Daily_Monitoring','IT_Monthly_Monitoring',
 'IT_Annual_Monitoring','Plumbing_Monitoring','Vehicle_PM_Monitoring',
 'Vehicle_Maintenance_Monitoring','Aircon_Monitoring','Generator_Monitoring',
 'Lighting_Monitoring','GPMP_Master_Record','Building_Grounds_Monitoring',
 'Housekeeping_Monitoring','Biometric_Monitoring','Waste_Disposal_Monitoring'
) AND position > 1 AND nullif(btrim(fields->>'Record_ID'),'') IS NOT NULL;
REVOKE ALL ON itsm.native_maintenance_forms FROM PUBLIC;
COMMIT;
-- Verification: counts only, no personal or form data.
SELECT source_collection, count(*) AS record_count
FROM itsm.native_maintenance_forms GROUP BY source_collection ORDER BY source_collection;
-- Duplicate IDs must be investigated before enforcing uniqueness.
SELECT count(*) AS duplicate_id_groups FROM (
 SELECT source_collection, record_id FROM itsm.native_maintenance_forms
 GROUP BY source_collection, record_id HAVING count(*) > 1
) AS duplicates;
-- Rollback (only if no native consumers depend on this view):
-- DROP VIEW itsm.native_maintenance_forms;



