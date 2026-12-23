const ITSM_LOGIN_ACCOUNTS = Object.freeze({
  admin: Object.freeze({
    passwordVerifier: "56a6828a0f6a6d387c8dea4fc8522d7a:QH6XNa9mOTnAYy3ZW3ciUcuIvoSQmb7i070Jm_fmhAw",
    user: Object.freeze({
      userId: "ADMIN-001",
      username: "admin",
      role: "IT Focal",
      name: "Laurence R. Arimado",
      title: "Administrative Officer V"
    })
  }),
  it: Object.freeze({
    passwordVerifier: "ecb0da57c5e38ec1fa5574fd31fed771:6CXDeIv9LCLqCepCnw-uJ_fRkanLV391v0_NLV6nVec",
    user: Object.freeze({
      userId: "IT-001",
      username: "it",
      role: "IT Personnel",
      name: "IT Personnel",
      title: "IT Personnel"
    })
  }),
  user: Object.freeze({
    passwordVerifier: "0407a030ef2675416ce9ca56162b8a6f:cS-j1BjO9f1yPjUPUJBxsCClkA8nLh_IDRdt_s6LtnI",
    user: Object.freeze({
      userId: "USER-001",
      username: "user",
      role: "User",
      name: "Staff",
      title: "Staff"
    })
  })                                                                          
});
/* Second ITSM spreadsheet containing the copied AIMS asset records. */
const ITSM_DATABASE_ID = "1jE3UP4xfgcVhZqX2rdP_dTP_4pQ3USceS-u6w9UekEE";
const ITSM_ASSET_SHEET = "Semi-Expendable";
const ITSM_ASSET_FORMATTED_HEADERS = Object.freeze([
  "Property_No",
  "Asset_ID",
  "Description",
  "Category",
  "UACS",
  "Fund_Code",
  "Unit",
  "Quantity",
  "Acquisition_Cost",
  "Date_Acquired",
  "Useful_Life",
  "Salvage_Value",
  "Status",
  "Accountable_Person",
  "Remarks",
  "Source_JSON"
]);
/*
 * Dedicated maintenance worksheet routing
 * ---------------------------------------
 * Maintenance_Forms is now LEGACY/MIGRATION ONLY. New reads and writes are
 * routed by Form_Type so every maintenance plan owns its own worksheet tab.
 */
const ITSM_MAINTENANCE_LEGACY_FORM_SHEET = "Maintenance_Forms";
const ITSM_MAINTENANCE_HISTORY_SHEET = "Maintenance_Form_History";
/* HOUSEKEEPING OCCURRENCE SELF-HEAL PASS 95 */
const ITSM_MAINTENANCE_FORM_SHEETS = Object.freeze({
  weekly_monitoring: "IT_Weekly_Monitoring",
  it_daily_monitoring: "IT_Daily_Monitoring",
  it_monthly_checklist: "IT_Monthly_Monitoring",
  it_annual_monitoring: "IT_Annual_Monitoring",
  plumbing_pm_schedule: "Plumbing_Monitoring",
  vehicle_pm_schedule: "Vehicle_PM_Monitoring",
  vehicle_maintenance_schedule: "Vehicle_Maintenance_Monitoring",
  aircon_pm_schedule: "Aircon_Monitoring",
  generator_pm_schedule: "Generator_Monitoring",
  lighting_pm_schedule: "Lighting_Monitoring",
  gpmp_master_record: "GPMP_Master_Record",
  building_grounds_preventive_maintenance: "Building_Grounds_Monitoring",
  housekeeping_maintenance_schedule: "Housekeeping_Monitoring",
  biometric_preventive_maintenance: "Biometric_Monitoring",
  waste_disposal_maintenance: "Waste_Disposal_Monitoring"
});
const ITSM_MAINTENANCE_FORM_NAMES = Object.freeze({
  weekly_monitoring: "Weekly IT Monitoring",
  it_daily_monitoring: "IT Daily Monitoring",
  it_monthly_checklist: "IT Monthly Checklist",
  it_annual_monitoring: "IT Annual Monitoring",
  plumbing_pm_schedule: "Plumbing PM Schedule",
  vehicle_pm_schedule: "Vehicle PM Schedule",
  vehicle_maintenance_schedule: "Vehicle Maintenance Schedule",
  aircon_pm_schedule: "Aircon PM Schedule",
  generator_pm_schedule: "Generator PM Schedule",
  lighting_pm_schedule: "Lighting PM Schedule",
  gpmp_master_record: "GPMP Master Record",
  building_grounds_preventive_maintenance: "Building & Grounds Preventive Maintenance",
  housekeeping_maintenance_schedule: "Housekeeping Maintenance Schedule",
  biometric_preventive_maintenance: "Biometric Preventive Maintenance",
  waste_disposal_maintenance: "Waste Disposal Maintenance"
});

/* ================================================================
 * IT MAINTENANCE MONITORING POLICY
 * ================================================================ */
const ITSM_IT_MAINTENANCE_FORM_TYPES = Object.freeze([
  "it_daily_monitoring",
  "weekly_monitoring",
  "it_monthly_checklist",
  "it_annual_monitoring"
]);
const ITSM_IT_MAINTENANCE_ACTIVE_FREQUENCIES = Object.freeze(["d", "w", "m", "q", "s", "a"]);
const ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES = Object.freeze([]);
const ITSM_MAINTENANCE_MAX_JSON_LENGTH = 450000;
const ITSM_MAINTENANCE_CELL_CHUNK_SIZE = 44000;

/*
 * Maintenance period normalization
 * --------------------------------
 * Google Sheets may automatically interpret a value such as "2026-11-05"
 * as a real spreadsheet date. Apps Script then returns a Date object and
 * JSON serialization converts it to UTC (for example
 * "2026-11-04T16:00:00.000Z"). Daily/User/Admin calendars, however, use the
 * local Philippine calendar key "YYYY-MM-DD".
 *
 * This helper creates one authoritative representation at the backend
 * boundary. Non-date periods such as "2026", "2026-11", custom schedule
 * labels, etc. are preserved unchanged.
 */
const ITSM_MAINTENANCE_TIME_ZONE = "Asia/Manila";

function normalizeMaintenancePeriod_(value) {
  if (value === null || value === undefined || value === "") return "";

  const isDateObject =
    Object.prototype.toString.call(value) === "[object Date]" &&
    !isNaN(value.getTime());

  if (isDateObject) {
    return Utilities.formatDate(
      value,
      ITSM_MAINTENANCE_TIME_ZONE,
      "yyyy-MM-dd"
    );
  }

  const text = String(value).trim();
  if (!text) return "";

  // Already canonical. Never reinterpret it through UTC.
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

  // A Google/JSON ISO datetime representing a maintenance calendar date.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    const parsed = new Date(text);
    if (!isNaN(parsed.getTime())) {
      return Utilities.formatDate(
        parsed,
        ITSM_MAINTENANCE_TIME_ZONE,
        "yyyy-MM-dd"
      );
    }
  }

  return text;
}

function isITMaintenanceFormType_(formType) {
  return ITSM_IT_MAINTENANCE_FORM_TYPES.indexOf(String(formType || "").trim()) !== -1;
}

function isMaintenanceFrequencyOccurrenceFormType_(formType) {
  const type = String(formType || "").trim();
  return (
    isITMaintenanceFormType_(type) ||
    type === "housekeeping_maintenance_schedule"
  );
}
function isITMaintenanceFrequencyDisabled_(frequency) {
  return ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES.indexOf(
    String(frequency || "").trim().toLowerCase()
  ) !== -1;
}
function normalizeMaintenanceStatus_(value) {
  if (value === true) return "checked";
  if (value === false || value === null || value === undefined) return "";
  const normalized = String(value).trim().toLowerCase();
  if (["checked", "check", "✓", "yes", "done", "true"].indexOf(normalized) !== -1) return "checked";
  if (["x", "no", "not inspected", "not monitored", "not accomplished"].indexOf(normalized) !== -1) return "x";
  return "";
}
function cloneMaintenanceObject_(value) {
  return JSON.parse(JSON.stringify(value && typeof value === "object" && !Array.isArray(value) ? value : {}));
}
function stampITMaintenanceOccurrences_(previous, next, previousSavedAt, savedAt, edited = []) {
  const before = previous?.__frequencyPeriods || previous?.frequency_periods || {};
  const after = next.__frequencyPeriods || next.frequency_periods || {};
  const oldStamps = previous?.__frequencyUpdatedAt || {};
  const previousTime = Date.parse(previousSavedAt) || 0;
  const currentTime = Date.parse(savedAt);
  const stamps = Object.create(null);
  for (const [row, frequencies] of Object.entries(after)) {
    for (const [frequency, periods] of Object.entries(frequencies || {})) {
      if (!ITSM_IT_MAINTENANCE_ACTIVE_FREQUENCIES.includes(frequency) ||
          !periods || typeof periods !== "object" || Array.isArray(periods)) continue;
      for (const [key, status] of Object.entries(periods)) {
        const canonical = frequency === "s" ? key.replace(/-H([12])$/, "-S$1") : key;
        if (canonical !== key && Object.prototype.hasOwnProperty.call(periods, canonical)) continue;
        if (!normalizeITMaintenancePeriodKey_(frequency, canonical)) continue;
        const id = [row, frequency, canonical].join(":");
        const old = before[row]?.[frequency];
        const former = old?.[canonical] ?? old?.[key] ??
          (frequency === "s" ? old?.[canonical.replace(/-S([12])$/, "-H$1")] : undefined);
        stamps[id] = former === status ? (oldStamps[id] ?? previousTime) : currentTime;
      }
    }
  }
  for (const change of edited) {
    stamps[[change.rowKey, change.frequency, change.periodKey].join(":")] = currentTime;
  }
  if (Object.keys(stamps).length) next.__frequencyUpdatedAt = stamps;
  else delete next.__frequencyUpdatedAt;
}
function preserveDisabledITMaintenanceFrequencies_(incomingData, previousData) {
  const next = cloneMaintenanceObject_(incomingData);
  const previous = cloneMaintenanceObject_(previousData);
  Object.keys(next).forEach(function (key) {
    if (/(^|:)s$/i.test(String(key))) {
      if (Object.prototype.hasOwnProperty.call(previous, key)) next[key] = previous[key];
      else delete next[key];
    }
  });
  if (next.__frequencyPeriods && typeof next.__frequencyPeriods === "object" && !Array.isArray(next.__frequencyPeriods)) {
    Object.keys(next.__frequencyPeriods).forEach(function (rowKey) {
      const row = next.__frequencyPeriods[rowKey];
      if (!row || typeof row !== "object" || Array.isArray(row) || !Object.prototype.hasOwnProperty.call(row, "s")) return;
      const previousS = previous.__frequencyPeriods && previous.__frequencyPeriods[rowKey] && previous.__frequencyPeriods[rowKey].s;
      if (previousS && typeof previousS === "object" && !Array.isArray(previousS)) row.s = cloneMaintenanceObject_(previousS);
      else delete row.s;
    });
  }
  return next;
}


/*
 * OCCURRENCE WRITE PROTECTION
 * ---------------------------
 * IT User/Admin screens share one authoritative record per Form_Type + date.
 * Exact D/W/M/Q/S/A changes must be written through
 * saveITMaintenanceFrequencyPeriod().
 *
 * Ordinary saveMaintenanceForm() calls may contain an older in-memory copy of
 * __frequencyPeriods. Without this guard, a later whole-form autosave from an
 * already-open User/Admin page can overwrite a newer exact occurrence saved by
 * the other side.
 *
 * When a database row already contains occurrence state, preserve that state
 * during normal whole-form saves. Exact occurrence writes explicitly opt in to
 * replacing it after first loading the latest database record.
 */
function preserveAuthoritativeITOccurrenceState_(incomingData, previousData, allowOccurrenceReplace) {
  const next = preserveDisabledITMaintenanceFrequencies_(
    incomingData,
    previousData
  );

  if (allowOccurrenceReplace === true) return next;

  const previous = cloneMaintenanceObject_(previousData);
  const savedPeriods = previous.__frequencyPeriods || previous.frequency_periods;
  const previousPeriods =
    savedPeriods && typeof savedPeriods === "object" && !Array.isArray(savedPeriods) ? savedPeriods : null;

  /*
   * Only lock the occurrence store once the database already owns one.
   * This still allows an older pre-occurrence record to be upgraded on its
   * first modern save.
   */
  if (previousPeriods && Object.keys(previousPeriods).length) {
    next.__frequencyPeriods = cloneMaintenanceObject_(previousPeriods);
  }

  /*
   * The IT modules historically also expose flat compatibility keys such as
   * "row-key:d". Preserve the database copy of those fields as well so an
   * older whole-form autosave cannot roll an Admin/User exact occurrence back.
   */
  Object.keys(previous).forEach(function (key) {
    if (/(^|:)(d|w|m|q|s|a)$/i.test(String(key))) {
      next[key] = previous[key];
    }
  });

  return next;
}



/* ================================================================
 * SYSTEM AUDIT TRAIL
 * ================================================================
 * Append-only accountability log for meaningful ITSM business actions.
 * Routine reads, navigation, polling and no-change autosaves are excluded.
 */
const ITSM_AUDIT_SHEET = "Audit_Trail";
const ITSM_AUDIT_TIME_ZONE = "Asia/Manila";
const ITSM_AUDIT_MAX_VALUE_LENGTH = 2000;
const ITSM_AUDIT_MAX_METADATA_LENGTH = 30000;
const ITSM_AUDIT_HEADERS = Object.freeze([
  "Event_ID",
  "Timestamp",
  "User_ID",
  "User",
  "Role",
  "Module",
  "Category",
  "Action",
  "Event_Code",
  "Record_ID",
  "Field_Path",
  "Old_Value",
  "New_Value",
  "Details",
  "Source",
  "Severity",
  "Session_ID",
  "Device",
  "IP_Context",
  "Metadata_JSON"
]);

function ensureAuditTrailSheet_() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const existed = Boolean(spreadsheet.getSheetByName(ITSM_AUDIT_SHEET));
  const sheet = getOrCreateSheetWithHeaders_(
    spreadsheet,
    ITSM_AUDIT_SHEET,
    ITSM_AUDIT_HEADERS
  );
  if (!existed || sheet.getLastRow() <= 1) formatAuditTrailSheet_(sheet);
  return sheet;
}

function formatAuditTrailSheet_(sheet) {
  if (!sheet) return;
  const map = getHeaderMap_(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, lastColumn)
    .setBackground("#334155")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 36);
  const widths = {
    Event_ID: 220, Timestamp: 190, User_ID: 115, User: 180, Role: 120,
    Module: 230, Category: 130, Action: 200, Event_Code: 230,
    Record_ID: 285, Field_Path: 280, Old_Value: 220, New_Value: 220,
    Details: 520, Source: 95, Severity: 95, Session_ID: 160,
    Device: 180, IP_Context: 140, Metadata_JSON: 250
  };
  Object.keys(widths).forEach(function (header) {
    if (map[header]) sheet.setColumnWidth(map[header], widths[header]);
  });
  ["Details", "Old_Value", "New_Value"].forEach(function (header) {
    if (map[header] && sheet.getMaxRows() > 1) {
      sheet.getRange(2, map[header], Math.max(sheet.getMaxRows() - 1, 1), 1)
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    }
  });
  if (map.Metadata_JSON) {
    try { sheet.hideColumns(map.Metadata_JSON); } catch (error) {}
  }
  try { sheet.setTabColor("#475569"); } catch (error) {}
  try {
    if (!sheet.getFilter() && sheet.getLastRow() >= 1) {
      sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), lastColumn).createFilter();
    }
  } catch (error) {}
}

function setupAuditTrailSheet() {
  const sheet = ensureAuditTrailSheet_();
  formatAuditTrailSheet_(sheet);
  return {
    success: true,
    sheet: sheet.getName(),
    headers: ITSM_AUDIT_HEADERS.slice(),
    message: "Audit_Trail is ready."
  };
}

function auditGenerateEventId_(timestamp) {
  const date = timestamp ? new Date(timestamp) : new Date();
  const stamp = Utilities.formatDate(
    isNaN(date.getTime()) ? new Date() : date,
    ITSM_AUDIT_TIME_ZONE,
    "yyyyMMdd-HHmmssSSS"
  );
  return "AUD-" + stamp + "-" + Utilities.getUuid().replace(/-/g, "").slice(0, 8).toUpperCase();
}

function auditNormalizeValue_(value) {
  if (value === undefined || value === null) return "";
  if (value === true) return "TRUE";
  if (value === false) return "FALSE";
  let text = "";
  if (typeof value === "object") {
    try { text = JSON.stringify(value); } catch (error) { text = String(value); }
  } else {
    text = String(value);
  }
  text = text.replace(/\r\n/g, "\n").trim();
  return text.length > ITSM_AUDIT_MAX_VALUE_LENGTH
    ? text.slice(0, ITSM_AUDIT_MAX_VALUE_LENGTH - 3) + "..."
    : text;
}

function auditSafeMetadataJson_(metadata) {
  if (!metadata || typeof metadata !== "object") return "";
  try {
    let text = JSON.stringify(metadata);
    if (text.length > ITSM_AUDIT_MAX_METADATA_LENGTH) {
      text = JSON.stringify({ truncated: true, preview: text.slice(0, ITSM_AUDIT_MAX_METADATA_LENGTH - 100) });
    }
    return text;
  } catch (error) {
    return JSON.stringify({ serializationError: String(error) });
  }
}

function auditActorFrom_(request, fallbackName, fallbackRole) {
  const source = request || {};
  const name = String(
    source.saved_by || source.savedBy || source.updated_by || source.updatedBy ||
    source.deleted_by || source.deletedBy || source.sender_name || source.user ||
    source.name || fallbackName || "System"
  ).trim() || "System";
  const role = String(
    source.saved_by_role || source.savedByRole || source.updated_by_role ||
    source.updatedByRole || source.deleted_by_role || source.deletedByRole ||
    source.sender_role || source.role || fallbackRole || "System"
  ).trim() || "System";
  const userId = String(
    source.actor_user_id || source.user_id || source.userId || source.sender_user_id || source.senderUserId || ""
  ).trim();
  return {
    userId: userId,
    user: name,
    role: role,
    source: /admin|it focal|administrator/i.test(role) ? "Admin" : (role === "System" ? "System" : "User"),
    sessionId: String(source.session_id || source.sessionId || "").trim(),
    device: String(source.device || source.user_agent || source.userAgent || "").trim(),
    ipContext: String(source.ip_context || source.ipContext || "").trim()
  };
}

function buildAuditRecord_(event) {
  const input = event || {};
  const timestamp = String(input.timestamp || new Date().toISOString());
  const actor = auditActorFrom_(input.actorContext || {}, input.user, input.role);
  const record = {
    Event_ID: String(input.eventId || auditGenerateEventId_(timestamp)),
    Timestamp: timestamp,
    User_ID: String(input.userId || actor.userId || ""),
    User: String(input.user || actor.user || "System"),
    Role: String(input.role || actor.role || "System"),
    Module: String(input.module || "System"),
    Category: String(input.category || "System"),
    Action: String(input.action || "Updated Record"),
    Event_Code: String(input.eventCode || "system.record.updated"),
    Record_ID: String(input.recordId || ""),
    Field_Path: String(input.fieldPath || ""),
    Old_Value: auditNormalizeValue_(input.oldValue),
    New_Value: auditNormalizeValue_(input.newValue),
    Details: auditNormalizeValue_(input.details || input.action || "System event"),
    Source: String(input.source || actor.source || "System"),
    Severity: String(input.severity || "Info"),
    Session_ID: String(input.sessionId || actor.sessionId || ""),
    Device: String(input.device || actor.device || ""),
    IP_Context: String(input.ipContext || actor.ipContext || ""),
    Metadata_JSON: auditSafeMetadataJson_(input.metadata || {})
  };
  return record;
}

function auditLogEvent_(event, options) {
  const config = options || {};
  const record = buildAuditRecord_(event);
  const sheet = ensureAuditTrailSheet_();
  appendMappedRow_(sheet, record);
  const row = sheet.getLastRow();
  if (row === 2) formatAuditTrailSheet_(sheet);
  else if (row > 2) {
    try {
      sheet.setRowHeight(row, 44);
      sheet.getRange(row, 1, 1, sheet.getLastColumn()).setVerticalAlignment("middle");
    } catch (error) {}
  }
  if (config.flush === true) SpreadsheetApp.flush();
  return { success: true, eventId: record.Event_ID };
}

function writeMaintenanceFrequencyAuditBatch_(spreadsheet, changes, actor, recordId, period, data, batch, formType) {
  const formName = ITSM_MAINTENANCE_FORM_NAMES[formType];
  const sheet = getOrCreateSheetWithHeaders_(spreadsheet, ITSM_AUDIT_SHEET, ITSM_AUDIT_HEADERS);
  const map = getHeaderMap_(sheet);
  const width = sheet.getLastColumn();
  const rows = [];
  changes.forEach(function (change) {
    const { rowKey, frequency, periodKey, status, previous } = change;
    const eventId = [formType === "weekly_monitoring" ? "weekly-batch" : "frequency-batch", batch.id, rowKey, frequency, periodKey].join(":");
    if (batch.retry && findExactMaintenanceRecordRow_(sheet, map.Event_ID, eventId)) return;
    const task = auditOccurrenceTask_(data, rowKey, change.auditTask,
      formType === "housekeeping_maintenance_schedule" ? change : null);
    const label = task.taskName || task.specific || 'maintenance check';
    const oldValue = auditStatusDisplay_(previous);
    const newValue = auditStatusDisplay_(status);
    const record = buildAuditRecord_({
      eventId, user: actor.user, role: actor.role, userId: actor.userId,
      sessionId: actor.sessionId, device: actor.device, ipContext: actor.ipContext,
      module: formName, category: "Maintenance",
      action: status ? "Updated Maintenance Frequency" : "Cleared Maintenance Item",
      eventCode: status ? "maintenance.frequency.updated" : "maintenance.status.cleared",
      recordId, fieldPath: [rowKey, frequency, periodKey].join(":"),
      oldValue, newValue, source: actor.source,
      details: "Changed " + label + " " + frequency.toUpperCase() + " occurrence for " + periodKey
        + " from " + oldValue + " to " + newValue + ".",
      severity: status === "x" ? "Warning" : status === "checked" ? "Success" : "Info",
      metadata: { formType, period, frequency, periodKey, rowKey, ...task }
    });
    const row = new Array(width).fill("");
    Object.keys(record).forEach(function (key) {
      if (map[key]) row[map[key] - 1] = record[key];
    });
    rows.push(row);
  });
  if (!rows.length) return;
  const start = sheet.getLastRow() + 1;
  const extraRows = start + rows.length - 1 - sheet.getMaxRows();
  if (extraRows > 0) sheet.insertRowsAfter(sheet.getMaxRows(), extraRows);
  sheet.getRange(start, 1, rows.length, width).setValues(rows);
}

function auditSafeWrite_(event, options) {
  try {
    return auditLogEvent_(event, options || {});
  } catch (error) {
    console.error("AUDIT WRITE FAILED: " + (error && error.stack ? error.stack : error));
    return { success: false, error: String(error) };
  }
}

function auditSafeWriteMany_(events, options) {
  const list = Array.isArray(events) ? events : [];
  const results = [];
  list.forEach(function (event) {
    results.push(auditSafeWrite_(event, options || {}));
  });
  return results;
}

function getAuditTrail(parameters) {
  const request = parameters || {};
  const sheet = ensureAuditTrailSheet_();
  const all = readSheetObjects_(sheet);
  // Older audit rows duplicated the reply body. Keep it available only in the repair thread.
  all.forEach(function (row) {
    if (String(row.Event_Code || "").indexOf("repair.followup.") === 0 || row.Field_Path === "followup.message") {
      row.New_Value = "";
    }
  });
  const search = String(request.search || "").trim().toLowerCase();
  const moduleFilter = String(request.module || "").trim().toLowerCase();
  const categoryFilter = String(request.category || "").trim().toLowerCase();
  const actionFilter = String(request.auditAction || request.actionFilter || "").trim().toLowerCase();
  // IMPORTANT:
  // The shared api.get() helper automatically appends role=<signed-in role>
  // to every GET request. That role is session context, NOT an Audit Trail
  // filter. Use auditRole/roleFilter only when the Audit Trail UI explicitly
  // requests role filtering.
  const roleFilter = String(request.auditRole || request.roleFilter || "").trim().toLowerCase();
  const severityFilter = String(request.severity || "").trim().toLowerCase();
  const recordFilter = String(request.recordId || request.record_id || "").trim().toLowerCase();
  const page = Math.max(1, Number(request.page || 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(request.pageSize || request.page_size || 25) || 25));
  const filtered = all.filter(function (row) {
    if (moduleFilter && String(row.Module || "").toLowerCase() !== moduleFilter) return false;
    if (categoryFilter && String(row.Category || "").toLowerCase() !== categoryFilter) return false;
    if (actionFilter && String(row.Action || "").toLowerCase() !== actionFilter) return false;
    if (roleFilter && String(row.Role || "").toLowerCase() !== roleFilter) return false;
    if (severityFilter && String(row.Severity || "").toLowerCase() !== severityFilter) return false;
    if (recordFilter && String(row.Record_ID || "").toLowerCase() !== recordFilter) return false;
    if (!search) return true;
    return [
      row.Event_ID, row.User, row.Role, row.Module, row.Category, row.Action,
      row.Event_Code, row.Record_ID, row.Field_Path, row.Old_Value,
      row.New_Value, row.Details, row.Source, row.Severity
    ].join(" ").toLowerCase().indexOf(search) !== -1;
  }).sort(function (a, b) {
    return new Date(b.Timestamp || 0).getTime() - new Date(a.Timestamp || 0).getTime();
  });
  const start = (page - 1) * pageSize;
  const records = filtered.slice(start, start + pageSize).map(function (row) {
    let metadata = {};
    if (row.Metadata_JSON) {
      try { metadata = JSON.parse(String(row.Metadata_JSON)); } catch (error) { metadata = {}; }
    }
    return {
      event_id: String(row.Event_ID || ""),
      timestamp: normalizeSheetDate_(row.Timestamp),
      user_id: String(row.User_ID || ""),
      user: String(row.User || ""),
      role: String(row.Role || ""),
      module: String(row.Module || ""),
      category: String(row.Category || ""),
      action: String(row.Action || ""),
      event_code: String(row.Event_Code || ""),
      record_id: String(row.Record_ID || ""),
      field_path: String(row.Field_Path || ""),
      old_value: String(row.Old_Value || ""),
      new_value: String(row.New_Value || ""),
      details: String(row.Details || ""),
      source: String(row.Source || ""),
      severity: String(row.Severity || ""),
      session_id: String(row.Session_ID || ""),
      device: String(row.Device || ""),
      ip_context: String(row.IP_Context || ""),
      metadata: metadata
    };
  });
  return {
    success: true,
    records: records,
    total: filtered.length,
    page: page,
    pageSize: pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize))
  };
}

function logApprovedClientAuditEvent(payload) {
  const request = payload || {};
  const eventCode = String(request.event_code || request.eventCode || "").trim();
  const allowed = {
    "report.generated": { category: "Report", action: "Generated Report", severity: "Info" },
    "report.printed": { category: "Report", action: "Printed Report", severity: "Info" },
    "report.exported": { category: "Report", action: "Exported Report", severity: "Info" },
    "auth.logout": { category: "Security", action: "Signed Out", severity: "Info" },
    "maintenance.gpmp.override": { category: "Maintenance", action: "GPMP Admin Override", severity: "Warning" },
    "system.lock.enabled": { category: "System", action: "Enabled System Lock", severity: "Warning" },
    "system.lock.disabled": { category: "System", action: "Disabled System Lock", severity: "Warning" },
    "system.config.updated": { category: "System", action: "Updated System Configuration", severity: "Warning" },
    "system.user.role.updated": { category: "System", action: "Updated User Role", severity: "Warning" },
    "system.user.access.updated": { category: "System", action: "Updated User Access", severity: "Warning" }
  };
  const policy = allowed[eventCode];
  if (!policy) return { success: false, message: "Client audit event is not allowed." };
  const actor = auditActorFrom_(request);
  const result = auditSafeWrite_({
    actorContext: request,
    user: actor.user,
    role: actor.role,
    userId: actor.userId,
    module: String(request.module || "System"),
    category: policy.category,
    action: policy.action,
    eventCode: eventCode,
    recordId: String(request.record_id || request.recordId || ""),
    fieldPath: String(request.field_path || request.fieldPath || ""),
    oldValue: request.old_value,
    newValue: request.new_value,
    details: String(request.details || policy.action),
    source: actor.source,
    severity: policy.severity,
    metadata: request.metadata && typeof request.metadata === "object" ? request.metadata : {}
  }, { flush: true });
  return result.success
    ? { success: true, event_id: result.eventId, message: "Audit event recorded." }
    : { success: false, message: "Audit event could not be recorded." };
}

function auditFormatMoney_(value) {
  const number = Number(value || 0);
  return "₱" + (isFinite(number) ? number : 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function auditGetTicketSnapshot_(sheet, ticketId) {
  return getTicketRecordById_(sheet, ticketId) || {};
}

function auditCollectChanges_(before, after, path, changes, depth) {
  if (changes.length >= 100 || depth > 12) return;
  if (valuesEqualForMaintenanceHistory_(before, after)) return;
  const beforeObj = before && typeof before === "object";
  const afterObj = after && typeof after === "object";
  if (Array.isArray(before) || Array.isArray(after)) {
    const left = Array.isArray(before) ? before : [];
    const right = Array.isArray(after) ? after : [];
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length && changes.length < 100; index += 1) {
      auditCollectChanges_(left[index], right[index], (path ? path + "." : "") + index, changes, depth + 1);
    }
    return;
  }
  if (beforeObj && afterObj) {
    const keys = {};
    Object.keys(before || {}).forEach(function (key) { keys[key] = true; });
    Object.keys(after || {}).forEach(function (key) { keys[key] = true; });
    Object.keys(keys).sort().forEach(function (key) {
      if (changes.length >= 100) return;
      auditCollectChanges_(
        before ? before[key] : undefined,
        after ? after[key] : undefined,
        path ? path + "." + key : key,
        changes,
        depth + 1
      );
    });
    return;
  }
  changes.push({ path: path || "data", oldValue: before, newValue: after });
}

function auditOccurrenceTask_(data, rowKey, submitted, housekeepingTarget) {
  const item = Array.isArray(data?.items)
    ? data.items.find(row => String(row?.id || "") === rowKey)
    : null;
  const component = housekeepingTarget
    ? data?.rows?.[housekeepingTarget.componentIndex]
    : null;
  const housekeepingTask = component?.tasks?.[housekeepingTarget.taskIndex];
  const clip = value => typeof value === "string" ? value.trim().slice(0, 320) : "";
  return {
    taskName: clip(item?.task || housekeepingTask?.text || housekeepingTask?.task || submitted?.task),
    specific: clip(item?.specific || submitted?.specific),
    component: clip(item?.component || component?.component || component?.name || submitted?.component)
  };
}

function auditMaintenancePathLabel_(data, path) {
  const parts = String(path || "").split(".").filter(Boolean);
  let cursor = data;
  const labels = [];
  parts.forEach(function (part) {
    if (!cursor || typeof cursor !== "object") return;
    const next = Array.isArray(cursor) ? cursor[Number(part)] : cursor[part];
    if (next && typeof next === "object") {
      ["article", "component", "task", "taskName", "title", "name", "label", "description", "desc"].some(function (key) {
        if (typeof next[key] === "string" && next[key].trim()) {
          labels.push(next[key].trim());
          return true;
        }
        return false;
      });
    }
    cursor = next;
  });
  return labels.length ? labels[labels.length - 1] : "";
}

function auditMaintenanceChangeKind_(change) {
  const path = String(change.path || "");
  const lower = path.toLowerCase();
  if (lower.startsWith("__frequencyupdatedat")) return "ignore";
  if (/prepared|approved/.test(lower) && /by|name|title|designation|role|position/.test(lower)) return "signatory";
  if (/remark|note|comment/.test(lower)) return "remarks";
  if (/__frequencyperiods|frequency|checks|statusvalues|(^|\.)[dwmqsa]($|\.)/.test(lower)) return "status";
  if (/status/.test(lower)) return "status";
  if (/^(__|metadata|lastupdated|updatedat|savedat|createdat)/.test(lower)) return "ignore";
  return "field";
}

function auditStatusDisplay_(value) {
  const normalized = normalizeMaintenanceStatus_(value);
  if (normalized === "checked") return "✓";
  if (normalized === "x") return "X";
  return auditNormalizeValue_(value) || "blank";
}

function auditLogMaintenanceChanges_(context) {
  const cfg = context || {};
  const previousData = cfg.previousData && typeof cfg.previousData === "object" ? cfg.previousData : null;
  const currentData = cfg.currentData && typeof cfg.currentData === "object" ? cfg.currentData : {};
  const request = cfg.request || {};
  const formType = String(cfg.formType || "");
  const formName = String(cfg.formName || ITSM_MAINTENANCE_FORM_NAMES[formType] || formType || "Maintenance Plan");
  const recordId = String(cfg.recordId || "");
  const actor = auditActorFrom_(request, cfg.user, cfg.role);
  const common = {
    actorContext: request,
    user: actor.user,
    role: actor.role,
    userId: actor.userId,
    module: formName,
    category: "Maintenance",
    recordId: recordId,
    source: actor.source
  };
  if (!previousData) {
    return auditSafeWrite_(Object.assign({}, common, {
      action: "Created Maintenance Record",
      eventCode: "maintenance.record.created",
      details: "Created " + formName + " record for " + String(cfg.period || "the selected period") + ".",
      severity: "Success",
      metadata: { formType: formType, period: cfg.period || "" }
    }), cfg.options || {});
  }
  const changes = [];
  auditCollectChanges_(previousData, currentData, "", changes, 0);
  const meaningful = changes.filter(function (change) {
    return auditMaintenanceChangeKind_(change) !== "ignore";
  });
  if (!meaningful.length) return { success: true, skipped: true, reason: "no-change" };

  const statusChanges = meaningful.filter(function (change) {
    return auditMaintenanceChangeKind_(change) === "status";
  });
  const nonStatusChanges = meaningful.filter(function (change) {
    return auditMaintenanceChangeKind_(change) !== "status";
  });
  const contextAction = String(request.audit_context && request.audit_context.action || request.auditContext && request.auditContext.action || "").toLowerCase();
  const sameNewStatus = statusChanges.length > 1 && statusChanges.every(function (change) {
    return normalizeMaintenanceStatus_(change.newValue) === normalizeMaintenanceStatus_(statusChanges[0].newValue);
  });
  const bulk = contextAction === "check_all" || (statusChanges.length >= 5 && sameNewStatus && nonStatusChanges.length === 0);
  const events = [];
  if (bulk) {
    const newStatus = auditStatusDisplay_(statusChanges[0] && statusChanges[0].newValue);
    events.push(Object.assign({}, common, {
      action: "Check All / Bulk Maintenance Update",
      eventCode: "maintenance.check_all",
      fieldPath: String(request.audit_context && request.audit_context.field_path || request.auditContext && request.auditContext.fieldPath || "multiple"),
      oldValue: "Multiple values",
      newValue: newStatus,
      details: "Used Check All / bulk update to change " + statusChanges.length + " maintenance item" + (statusChanges.length === 1 ? "" : "s") + " to " + newStatus + ".",
      severity: newStatus === "X" ? "Warning" : "Success",
      metadata: { changes: statusChanges.slice(0, 50), changeCount: statusChanges.length, formType, period: cfg.period || "" }
    }));
  } else {
    meaningful.slice(0, 30).forEach(function (change) {
      const kind = auditMaintenanceChangeKind_(change);
      const label = auditMaintenancePathLabel_(currentData, change.path) || auditMaintenancePathLabel_(previousData, change.path);
      let action = "Updated Maintenance Field";
      let eventCode = "maintenance.record.updated";
      let severity = "Info";
      let oldDisplay = auditNormalizeValue_(change.oldValue) || "blank";
      let newDisplay = auditNormalizeValue_(change.newValue) || "blank";
      let details = "Changed " + (label ? "“" + label + "” " : "maintenance field ") + "(" + change.path + ") from “" + oldDisplay + "” to “" + newDisplay + "”.";
      if (kind === "signatory") {
        action = "Updated Signatory";
        eventCode = "maintenance.signatory.updated";
        details = "Changed maintenance signatory field " + change.path + " from “" + oldDisplay + "” to “" + newDisplay + "”.";
      } else if (kind === "remarks") {
        action = "Updated Remarks";
        eventCode = "maintenance.remarks.updated";
        details = "Updated remarks" + (label ? " for “" + label + "”" : "") + " from “" + oldDisplay + "” to “" + newDisplay + "”.";
      } else if (kind === "status") {
        oldDisplay = auditStatusDisplay_(change.oldValue);
        newDisplay = auditStatusDisplay_(change.newValue);
        action = newDisplay === "blank" ? "Cleared Maintenance Item" : "Updated Maintenance Item";
        eventCode = newDisplay === "blank" ? "maintenance.status.cleared" : "maintenance.status.updated";
        severity = newDisplay === "X" ? "Warning" : (newDisplay === "✓" ? "Success" : "Info");
        details = (newDisplay === "blank" ? "Cleared" : "Changed") + " " + (label ? "“" + label + "”" : change.path) + (newDisplay === "blank" ? " maintenance status." : " from " + oldDisplay + " to " + newDisplay + ".");
      }
      events.push(Object.assign({}, common, {
        action: action,
        eventCode: eventCode,
        fieldPath: change.path,
        oldValue: oldDisplay,
        newValue: newDisplay,
        details: details,
        severity: severity,
        metadata: { formType, period: cfg.period || "", ...(label ? { taskName: label.slice(0, 320) } : {}) }
      }));
    });
  }
  if (meaningful.length > 30 && !bulk) {
    events.push(Object.assign({}, common, {
      action: "Maintenance Update Summary",
      eventCode: "maintenance.record.updated",
      details: "Additional maintenance changes were saved. " + (meaningful.length - 30) + " change(s) were summarized to prevent audit noise.",
      severity: "Info",
      metadata: { totalChanges: meaningful.length, omittedChanges: meaningful.slice(30, 100) }
    }));
  }
  return { success: true, events: auditSafeWriteMany_(events, cfg.options || {}), count: events.length };
}

function auditGetMaintenanceOccurrenceStatus_(data, formType, rowKey, frequency, periodKey, request) {
  const source = data && typeof data === "object" ? data : {};
  if (formType === "housekeeping_maintenance_schedule") {
    let componentIndex = Number(request && request.componentIndex);
    let taskIndex = Number(request && request.taskIndex);
    const targetId = String(request && (request.rowId || request.rowKey) || "").trim();
    if (targetId && Array.isArray(source.rows)) {
      source.rows.some(function (component, ci) {
        return (component && Array.isArray(component.tasks) ? component.tasks : [])
          .some(function (task, ti) {
            if (String(task && task.id || "").trim() !== targetId) return false;
            componentIndex = ci;
            taskIndex = ti;
            return true;
          });
      });
    }
    const value = source.__frequencyPeriods &&
      source.__frequencyPeriods[String(componentIndex)] &&
      source.__frequencyPeriods[String(componentIndex)][String(taskIndex)] &&
      source.__frequencyPeriods[String(componentIndex)][String(taskIndex)][frequency] &&
      source.__frequencyPeriods[String(componentIndex)][String(taskIndex)][frequency][periodKey];
    return normalizeMaintenanceStatus_(value);
  }
  const value = source.__frequencyPeriods && source.__frequencyPeriods[rowKey] &&
    source.__frequencyPeriods[rowKey][frequency] && source.__frequencyPeriods[rowKey][frequency][periodKey];
  return normalizeMaintenanceStatus_(value || source[rowKey + ":" + frequency]);
}

function auditLogAssetUpdate_(before, after, request) {
  const oldRecord = before || {};
  const newRecord = after || {};
  const changes = [];
  [
    ["propNo", "Property No."], ["desc", "Description"], ["category", "Category"],
    ["fundCode", "Fund Code"], ["uacs", "UACS"], ["unit", "Unit"],
    ["cost", "Acquisition Cost"], ["dateAcquired", "Date Acquired"],
    ["life", "Useful Life"], ["salvage", "Salvage Value"], ["qty", "Quantity"],
    ["remarks", "Remarks"], ["status", "Status"], ["accountable", "Accountable Person"]
  ].forEach(function (pair) {
    const key = pair[0];
    if (!valuesEqualForMaintenanceHistory_(oldRecord[key], newRecord[key])) {
      changes.push({ field: key, label: pair[1], oldValue: oldRecord[key], newValue: newRecord[key] });
    }
  });
  if (!changes.length) return { success: true, skipped: true, reason: "no-change" };
  const actor = auditActorFrom_(request);
  const recordId = String(newRecord.propNo || oldRecord.propNo || newRecord.id || oldRecord.id || "");
  return auditSafeWrite_({
    actorContext: request,
    user: actor.user,
    role: actor.role,
    userId: actor.userId,
    module: "AIMS Assets",
    category: "Asset",
    action: "Updated Asset",
    eventCode: "asset.updated",
    recordId: recordId,
    fieldPath: changes.length === 1 ? changes[0].field : "multiple",
    oldValue: changes.length === 1 ? changes[0].oldValue : "Multiple values",
    newValue: changes.length === 1 ? changes[0].newValue : "Multiple values",
    details: "Updated " + changes.length + " field" + (changes.length === 1 ? "" : "s") + " for property " + recordId + ".",
    source: actor.source,
    severity: "Info",
    metadata: { changes: changes, assetName: String(newRecord.desc || oldRecord.desc || '').slice(0, 320) }
  });
}

/* ================================================================
 * REALTIME / CHANGE REVISION STATE
 * ================================================================
 *
 * Google Apps Script Web Apps do not keep persistent WebSocket/SSE
 * connections open. Instead, the frontend will poll this very small state
 * endpoint and only reload a dataset when its revision number changes.
 *
 * Script Properties are used so checking for changes does NOT scan any
 * Google Sheet. Mutating actions increment only the affected domains.
 */
const ITSM_REALTIME_PROPERTY_PREFIX = "ITSM_RT_";
const ITSM_REALTIME_DOMAINS = Object.freeze([
  "tickets",
  "repair_history",
  "assets",
  "maintenance",
  "dashboard"
]);
const ITSM_READ_CACHE_SECONDS = 90;
const ITSM_READ_CACHE_KEYS = Object.freeze({
  tickets: "ITSM_READ_TICKETS_V1",
  repair_history: "ITSM_READ_REPAIR_HISTORY_V1",
  assets: "ITSM_READ_ASSETS_V1",
  dashboard: "ITSM_READ_DASHBOARD_V1"
});
function shouldBypassReadCache_(parameters) {
  const request = parameters || {};
  return ["true", "1", "yes"].includes(String(request.fresh || request.force || "").trim().toLowerCase());
}
function getCachedReadResult_(domain, parameters) {
  if (shouldBypassReadCache_(parameters)) return null;
  const key = ITSM_READ_CACHE_KEYS[domain];
  if (!key) return null;
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}
function putCachedReadResult_(domain, value) {
  const key = ITSM_READ_CACHE_KEYS[domain];
  if (!key || value === undefined) return false;
  try {
    const raw = JSON.stringify(value);
    if (raw.length > 90000) return false;
    CacheService.getScriptCache().put(key, raw, ITSM_READ_CACHE_SECONDS);
    return true;
  } catch (error) {
    return false;
  }
}
function invalidateReadCachesForDomains_(domains) {
  const normalized = normalizeRealtimeDomains_(domains);
  const keys = [];
  normalized.forEach(function (domain) {
    const key = ITSM_READ_CACHE_KEYS[domain];
    if (key && keys.indexOf(key) === -1) keys.push(key);
  });
  if (
    normalized.indexOf("tickets") !== -1 ||
    normalized.indexOf("repair_history") !== -1 ||
    normalized.indexOf("assets") !== -1 ||
    normalized.indexOf("maintenance") !== -1
  ) {
    if (keys.indexOf(ITSM_READ_CACHE_KEYS.dashboard) === -1) {
      keys.push(ITSM_READ_CACHE_KEYS.dashboard);
    }
  }
  if (!keys.length) return;
  try {
    CacheService.getScriptCache().removeAll(keys);
  } catch (error) {}
}
function getRealtimePropertyKey_(domain) {
  return ITSM_REALTIME_PROPERTY_PREFIX + String(domain || "").toUpperCase();
}
function normalizeRealtimeDomains_(domains) {
  const requested = Array.isArray(domains) ? domains : [domains];
  const unique = [];
  requested.forEach(function (domain) {
    const normalized = String(domain || "").trim().toLowerCase();
    if (!normalized) return;
    if (ITSM_REALTIME_DOMAINS.indexOf(normalized) === -1) return;
    if (unique.indexOf(normalized) === -1) unique.push(normalized);
  });
  return unique;
}
function getRealtimeState_() {
  const properties = PropertiesService.getScriptProperties();
  const raw = properties.getProperties();
  const domains = {};
  ITSM_REALTIME_DOMAINS.forEach(function (domain) {
    const value = Number(raw[getRealtimePropertyKey_(domain)] || 0);
    domains[domain] = isFinite(value) && value >= 0 ? value : 0;
  });
  let lastEvent = null;
  const serializedEvent = raw[ITSM_REALTIME_PROPERTY_PREFIX + "LAST_EVENT"];
  if (serializedEvent) {
    try {
      lastEvent = JSON.parse(serializedEvent);
    } catch (error) {
      lastEvent = null;
    }
  }
  const globalRevision = Number(
    raw[ITSM_REALTIME_PROPERTY_PREFIX + "GLOBAL"] || 0
  );
  return {
    success: true,
    revision: isFinite(globalRevision) && globalRevision >= 0
      ? globalRevision
      : 0,
    structureRevision: Number(raw.ITSM_MAINTENANCE_STRUCTURE_REVISION || 0) || 0,
    domains: domains,
    updatedAt: raw[ITSM_REALTIME_PROPERTY_PREFIX + "UPDATED_AT"] || "",
    lastEvent: lastEvent
  };
}
function getRealtimeState() {
  return getRealtimeState_();
}
/*
 * Increment realtime revisions after a SUCCESSFUL database mutation.
 *
 * options.lockAlreadyHeld must be true when the calling function already
 * owns the script lock (asset CRUD, repair creation, maintenance form save).
 * This prevents nested LockService waits.
 */
function bumpRealtimeRevisions_(domains, options) {
  const config = options || {};
  const normalizedDomains = normalizeRealtimeDomains_(domains);
  if (!normalizedDomains.length) {
    return getRealtimeState_();
  }
  invalidateReadCachesForDomains_(normalizedDomains);
  const shouldAcquireLock = config.lockAlreadyHeld !== true;
  const lock = shouldAcquireLock ? LockService.getScriptLock() : null;
  if (lock) {
    lock.waitLock(30000);
  }
  try {
    const properties = PropertiesService.getScriptProperties();
    const raw = properties.getProperties();
    const updates = {};
    const now = new Date().toISOString();
    const previousGlobal = Number(
      raw[ITSM_REALTIME_PROPERTY_PREFIX + "GLOBAL"] || 0
    );
    const globalRevision =
      (isFinite(previousGlobal) && previousGlobal >= 0 ? previousGlobal : 0) + 1;
    updates[ITSM_REALTIME_PROPERTY_PREFIX + "GLOBAL"] = String(globalRevision);
    updates[ITSM_REALTIME_PROPERTY_PREFIX + "UPDATED_AT"] = now;
    const domainState = {};
    ITSM_REALTIME_DOMAINS.forEach(function (domain) {
      const key = getRealtimePropertyKey_(domain);
      const previous = Number(raw[key] || 0);
      const safePrevious = isFinite(previous) && previous >= 0 ? previous : 0;
      const next = normalizedDomains.indexOf(domain) !== -1
        ? safePrevious + 1
        : safePrevious;
      domainState[domain] = next;
      if (next !== safePrevious) {
        updates[key] = String(next);
      }
    });
    const event = {
      id: "rt-" + globalRevision + "-" + new Date().getTime(),
      revision: globalRevision,
      domains: normalizedDomains,
      action: String(config.action || "data.changed"),
      recordId: String(config.recordId || ""),
      actor: String(config.actor || ""),
      actorRole: String(config.actorRole || ""),
      timestamp: now
    };
    updates[ITSM_REALTIME_PROPERTY_PREFIX + "LAST_EVENT"] =
      JSON.stringify(event);
    properties.setProperties(updates, false);
    return {
      success: true,
      revision: globalRevision,
      domains: domainState,
      updatedAt: now,
      lastEvent: event
    };
  } finally {
    if (lock) {
      lock.releaseLock();
    }
  }
}
/*
 * OPTIONAL TEST UTILITY.
 * Run manually from the Apps Script editor only when you intentionally want
 * to reset realtime revision counters during development.
 */
function resetRealtimeStateForTesting() {
  const properties = PropertiesService.getScriptProperties();
  const keys = [
    ITSM_REALTIME_PROPERTY_PREFIX + "GLOBAL",
    ITSM_REALTIME_PROPERTY_PREFIX + "UPDATED_AT",
    ITSM_REALTIME_PROPERTY_PREFIX + "LAST_EVENT"
  ].concat(
    ITSM_REALTIME_DOMAINS.map(function (domain) {
      return getRealtimePropertyKey_(domain);
    })
  );
  keys.forEach(function (key) {
    properties.deleteProperty(key);
  });
  return {
    success: true,
    message: "Realtime state reset.",
    deletedRealtimeKeys: keys
  };
}
/*
 * GET router used by the dashboard, incident console, AIMS assets and
 * maintenance record loading.
 */
const ITSM_READ_ACTIONS = Object.freeze([
  "getITSMBootstrap", "getDashboard", "getTickets", "getRepairHistory", "getAssets",
  "getWeeklyMonitoring", "getMaintenanceForm", "getMaintenanceForms", "getMaintenanceFormHistory",
  "getITMaintenanceMonitoring", "getAuditTrail", "getRealtimeState", "getTicketFollowups"
]);
const ITSM_REPAIR_STAFF_ACTIONS = Object.freeze([
  "getAuditTrail", "updateTicketStatus", "updateTicketPriority",
  "updateTicketAmount", "updateTicketCancellationNote"
]);
const ITSM_FOCAL_ACTIONS = Object.freeze([
  "registerAsset", "updateAsset", "deleteAsset", "permanentlyDeleteRepairRecord"
]);
function doGet(e) {
  const parameters = e && e.parameter ? e.parameter : {};
  const action = String(parameters.action || parameters.endpoint || "").trim();
  if (action === "ping") {
    return responseGET({ success: true, message: "TESDA-ALBAY ITSM API is online." }, parameters);
  }
  // Browser clients send authenticated reads in a POST body so tokens stay out of URLs.
  const result = ITSM_READ_ACTIONS.includes(action)
    ? repairSessionRequired_()
    : { success: false, error: "Invalid Endpoint: " + (action || "missing action") };
  return responseGET(result, parameters);
}
function doPost(e) {
  try {
    const requestBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(requestBody);
    const action = String(data.action || data.endpoint || "").trim();
    const payload = data.payload || {};
    if (!action) return responseJSON({ success: false, error: "API action is required." });
    if (action === "login") return responseJSON(loginUser(payload));
    if (action === "endRepairSession") return responseJSON(endRepairSession_(payload));

    const actor = getRepairSessionActor_(payload);
    if (!actor) return responseJSON(repairSessionRequired_());
    if (!isAuthorizedItsmAction_(action, payload, actor)) {
      return responseJSON({ success: false, code: "forbidden", message: "Your account is not authorized for this action." });
    }

    const request = { ...payload };
    delete request.repair_session_token;
    if (!ITSM_READ_ACTIONS.includes(action)) {
      // The maintenance role field is a record scope (for example shared or structure).
      // The acting account comes from the verified session.
      request.saved_by = actor.name;
      request.saved_by_role = actor.role;
      request.updated_by = actor.name;
      request.deleted_by = actor.name;
      request.deleted_by_role = actor.role;
      request.actor_user_id = actor.userId;
      if (ITSM_REPAIR_STAFF_ACTIONS.includes(action) || action === "submitRepairRequest") request.role = actor.role;
    }

    switch (action) {
      case "getITSMBootstrap": return responseJSON(getITSMBootstrap(request));
      case "getDashboard": return responseJSON(getDashboardMetrics(request));
      case "getTickets": return responseJSON(getTickets(request));
      case "getRepairHistory": return responseJSON(getRepairHistory(request));
      case "getAssets": return responseJSON(getAssets(request));
      case "getWeeklyMonitoring": return responseJSON(getWeeklyMonitoring(request));
      case "getMaintenanceForm": return responseJSON(getMaintenanceForm(request));
      case "getMaintenanceForms": return responseJSON(getMaintenanceForms(request));
      case "getMaintenanceFormHistory": return responseJSON(getMaintenanceFormHistory(request));
      case "getITMaintenanceMonitoring": return responseJSON(getITMaintenanceMonitoring(request));
      case "getAuditTrail": return responseJSON(getAuditTrail(request));
      case "getRealtimeState": return responseJSON(getRealtimeState());
      case "getTicketFollowups": return responseJSON(getTicketFollowups(request, actor));
      case "submitTicketFollowup": return responseJSON(submitTicketFollowup(request, actor));
      case "submitRepairRequest": return responseJSON(submitRepairRequest(request));
      case "updateTicketStatus": return responseJSON(updateTicketStatus(request));
      case "updateTicketPriority": return responseJSON(updateTicketPriority(request));
      case "updateTicketAmount": return responseJSON(updateTicketAmount(request));
      case "updateTicketCancellationNote": return responseJSON(updateTicketCancellationNote(request));
      case "permanentlyDeleteRepairRecord": return responseJSON(permanentlyDeleteRepairRecord(request, actor));
      case "submitMaintenanceLog": return responseJSON(submitMaintenanceLog({ ...request, role: actor.role }));
      case "saveWeeklyMonitoring": return responseJSON(saveWeeklyMonitoring(request, actor));
      case "saveMaintenanceForm": return responseJSON(saveMaintenanceForm(request));
      case "saveMaintenanceRecordEditsBatch": return responseJSON(saveMaintenanceForm(request));
      case "patchMaintenanceForm": return responseJSON(patchMaintenanceForm(request));
      case "saveITMaintenanceFrequencyPeriod": return responseJSON(saveITMaintenanceFrequencyPeriod(request));
      case "saveWeeklyMaintenanceFrequencyBatch": return responseJSON(saveWeeklyMaintenanceFrequencyBatch(request));
      case "saveMaintenanceFrequencyBatch": return responseJSON(saveMaintenanceFrequencyBatch(request));
      case "registerAsset": return responseJSON(registerAsset(request));
      case "updateAsset": return responseJSON(updateAsset(request));
      case "deleteAsset": return responseJSON(deleteAsset(request));
      case "logApprovedClientAuditEvent": return responseJSON(logApprovedClientAuditEvent(request));
      default: return responseJSON({ success: false, error: "Invalid Action: " + action });
    }
  } catch (err) {
    return responseJSON({ success: false, error: "Server Error: " + err.toString() });
  }
}
function isAuthorizedItsmAction_(action, request, actor) {
  const focal = actor.role === "IT Focal";
  if (ITSM_REPAIR_STAFF_ACTIONS.includes(action)) return focal || actor.role === "IT Personnel";
  if (ITSM_FOCAL_ACTIONS.includes(action)) return focal;
  if (action === "logApprovedClientAuditEvent") {
    const eventCode = String(request.event_code || request.eventCode || "").trim();
    const restricted = ["system.config.updated", "system.user.role.updated", "system.user.access.updated", "maintenance.gpmp.override"];
    return focal || !restricted.includes(eventCode);
  }
  if (action === "saveMaintenanceForm" || action === "saveMaintenanceRecordEditsBatch" || action === "patchMaintenanceForm" || action === "saveITMaintenanceFrequencyPeriod" || action === "saveMaintenanceFrequencyBatch") {
    const form = String(request.form_type || request.formType || "").trim();
    if (form === "gpmp_master_record" && !focal && actor.role !== "IT Personnel") return false;
    const structure = [request.role, request.period, request.recordId, request.logicalRecordId, request.logical_record_id]
      .some(function (value) { return /(?:^|:)structure(?:$|[:\-])/i.test(String(value || "").trim()); });
    if (structure) {
      return action === "saveMaintenanceForm" && String(request.role || "").trim() === "structure" &&
        (focal || (actor.role === "IT Personnel" && (isITMaintenanceFormType_(form) || form === "waste_disposal_maintenance_schedule")));
    }
    if (form === "vehicle_maintenance_schedule" && focal) return false;
  }
  return true;
}
/*
 * Authenticates the portal accounts used by index.html.
 * Usernames are case-insensitive. Passwords remain case-sensitive.
 */
function loginUser(payload) {
  const request = payload || {};
  const username = String(request.username || "").trim().toLowerCase();
  const password = String(request.password || "");
  if (!username || !password) {
    auditSafeWrite_({
      user: username || "Unknown",
      role: "Unknown",
      module: "Authentication",
      category: "Security",
      action: "Failed Sign In",
      eventCode: "auth.login.failed",
      recordId: username || "unknown-user",
      details: "Login attempt failed because username or password was missing.",
      source: "Authentication",
      severity: "Warning",
      metadata: { username: username, reason: "missing-credentials" }
    });
    return { success: false, message: "Username and password are required." };
  }
  const account = getLoginAccount_(username);
  if (!verifyItsmPassword_(account, password)) {
    auditSafeWrite_({
      user: username,
      role: "Unknown",
      module: "Authentication",
      category: "Security",
      action: "Failed Sign In",
      eventCode: "auth.login.failed",
      recordId: username,
      details: "Failed login attempt for username “" + username + "”.",
      source: "Authentication",
      severity: "Warning",
      metadata: { username: username, reason: "invalid-credentials" }
    });
    return { success: false, message: "Invalid username or password." };
  }
  const repairSessionToken = startRepairSession_(username);
  if (!repairSessionToken) {
    return { success: false, message: "Sign-in is busy. Please try again." };
  }
  const result = {
    success: true,
    repairSessionToken: repairSessionToken,
    user: {
      userId: account.user.userId,
      username: account.user.username,
      role: account.user.role,
      name: account.user.name,
      title: account.user.title
    }
  };
  auditSafeWrite_({
    userId: account.user.userId,
    user: account.user.name,
    role: account.user.role,
    module: "Authentication",
    category: "Security",
    action: "Signed In",
    eventCode: "auth.login.success",
    recordId: account.user.userId,
    details: account.user.name + " signed in successfully.",
    source: /admin|it focal|administrator/i.test(account.user.role) ? "Admin" : "User",
    severity: "Success",
    metadata: { username: account.user.username }
  });
  return result;
}
function getLoginAccount_(username) {
  return Object.prototype.hasOwnProperty.call(ITSM_LOGIN_ACCOUNTS, username)
    ? ITSM_LOGIN_ACCOUNTS[username]
    : null;
}
function getRepairSessionKey_(username) {
  return "itsm_repair_sessions_" + username;
}
function readRepairSessions_(properties, username) {
  return JSON.parse(properties.getProperty(getRepairSessionKey_(username)) || "{}");
}
function hashItsmSecret_(secret) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, secret));
}
function verifyItsmPassword_(account, password) {
  if (!account || typeof password !== "string" || !password) return false;
  const [salt, expected] = account.passwordVerifier.split(":");
  const inner = hashItsmSecret_(password).replace(/=+$/, "");
  const actual = hashItsmSecret_(salt + ":" + inner).replace(/=+$/, "");
  let difference = expected.length ^ actual.length;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  return difference === 0;
}
function startRepairSession_(username) {
  const secret = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  const digest = hashItsmSecret_(secret);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return "";
  try {
    const properties = PropertiesService.getScriptProperties();
    const now = Date.now();
    const existing = readRepairSessions_(properties, username);
    const sessions = {};
    // Keep the most recent sessions so the shared Staff account works on multiple devices.
    Object.keys(existing).filter(function (key) { return existing[key] > now; })
      .sort(function (a, b) { return existing[b] - existing[a]; })
      .slice(0, 99).forEach(function (key) { sessions[key] = existing[key]; });
    sessions[digest] = now + 12 * 60 * 60 * 1000;
    properties.setProperty(getRepairSessionKey_(username), JSON.stringify(sessions));
    return username + ":" + secret;
  } finally {
    lock.releaseLock();
  }
}
function parseRepairSession_(payload) {
  const token = String(payload && payload.repair_session_token || "");
  const separator = token.lastIndexOf(":");
  if (separator <= 0) return null;
  const username = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  const account = getLoginAccount_(username);
  if (!account || !/^[a-f0-9]{64}$/i.test(secret)) return null;
  return { username: username, account: account.user, digest: hashItsmSecret_(secret) };
}
function getRepairSessionActor_(payload) {
  const session = parseRepairSession_(payload);
  if (!session || ["IT Focal", "IT Personnel", "User"].indexOf(session.account.role) === -1) return null;
  const properties = PropertiesService.getScriptProperties();
  return readRepairSessions_(properties, session.username)[session.digest] > Date.now() ? session.account : null;
}
function endRepairSession_(payload) {
  const session = parseRepairSession_(payload);
  if (!session) return { success: true };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { success: false, message: "Sign-out is busy. Please try again." };
  try {
    const properties = PropertiesService.getScriptProperties();
    const sessions = readRepairSessions_(properties, session.username);
    delete sessions[session.digest];
    properties.setProperty(getRepairSessionKey_(session.username), JSON.stringify(sessions));
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}
function repairSessionRequired_() {
  return {
    success: false,
    code: "repair_session_required",
    message: "Sign in again to access ITSM records."
  };
}
/*
 * Reads assets from either supported Semi-Expendable layout:
 *   1. the original layout containing one JSON object per row; or
 *   2. the readable column layout produced by formatSemiExpendableSheet().
 */
function getAssets(parameters) {
  const cached = getCachedReadResult_("assets", parameters);
  if (cached) return cached;
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const sheet = spreadsheet.getSheetByName(ITSM_ASSET_SHEET);
    if (!sheet) {
      return {
        success: false,
        assets: [],
        message: "Worksheet not found: " + ITSM_ASSET_SHEET
      };
    }
    const warnings = [];
    const records = readSemiExpendableAssetRecords_(sheet, warnings);
    const assets = records.map(normalizeSemiExpendableAsset_);
    const result = {
      success: true,
      assets: assets,
      total: assets.length,
      sheet: ITSM_ASSET_SHEET,
      warnings: warnings
    };
    putCachedReadResult_("assets", result);
    return result;
  } catch (error) {
    return {
      success: false,
      assets: [],
      message: "AIMS asset read failed: " + error.toString()
    };
  }
}
/*
 * ================================================================
 * ASSET REGISTRY CRUD
 * ================================================================
 * The Asset Registry UI reads from ITSM_DATABASE_ID / ITSM_ASSET_SHEET
 * through getAssets(). All create/edit/delete operations must therefore
 * write to that same worksheet so the database remains authoritative.
 */
function normalizeAssetPayload_(payload) {
  const request = payload || {};
  const incoming = request.asset && typeof request.asset === "object"
    ? request.asset
    : request;
  const source = String(
    incoming.source ||
    request.source ||
    ((incoming.propNo || incoming.property_no || "").indexOf("-PAR-") !== -1 ? "PPE" : "SEMI")
  ).trim().toUpperCase();
  const cost = parseAssetNumber_(incoming.cost);
  const qty = parseAssetNumber_(incoming.qty || 1) || 1;
  return {
    id: String(incoming.id || new Date().getTime()),
    propNo: String(incoming.propNo || incoming.property_no || "").trim(),
    source: source === "PPE" ? "PPE" : "SEMI",
    fundCode: String(incoming.fundCode || "").trim(),
    uacs: String(incoming.uacs || "").trim(),
    desc: String(incoming.desc || incoming.description || "").trim(),
    unit: String(incoming.unit || "unit").trim() || "unit",
    cost: cost,
    life: String(incoming.life || "5").trim(),
    dateAcquired: normalizeAssetDate_(incoming.dateAcquired || incoming.date || ""),
    salvage: incoming.salvage !== undefined && incoming.salvage !== null && incoming.salvage !== ""
      ? parseAssetNumber_(incoming.salvage)
      : (source === "PPE" ? cost * 0.10 : cost * 0.05),
    qty: qty,
    remarks: String(incoming.remarks || "").trim(),
    status: String(incoming.status || "Active").trim() || "Active",
    accountable: String(incoming.accountable || incoming.accountablePerson || "").trim()
  };
}
function validateAssetRecord_(record) {
  if (!record.propNo) {
    return "Property No. is required.";
  }
  if (!record.desc) {
    return "Asset description is required.";
  }
  if (!isFinite(record.cost) || record.cost < 0) {
    return "Acquisition cost must be a valid non-negative number.";
  }
  return "";
}
function findAssetSheetLocation_(sheet, assetId) {
  const matchKey = String(assetId || "").trim().toLowerCase();
  if (!matchKey) return null;
  const values = sheet.getDataRange().getValues();
  if (!values.length) return null;
  const headerMap = createAssetHeaderMap_(values[0]);
  const isFormatted =
    Object.prototype.hasOwnProperty.call(headerMap, "propertyno") ||
    Object.prototype.hasOwnProperty.call(headerMap, "sourcejson");
  if (isFormatted) {
    for (let rowIndex = 1; rowIndex < values.length; rowIndex += 1) {
      const row = values[rowIndex];
      const propertyIndex = headerMap.propertyno;
      const idIndex = headerMap.assetid;
      const sourceJsonIndex = headerMap.sourcejson;
      const propertyNo = propertyIndex === undefined ? "" : row[propertyIndex];
      const assetIdValue = idIndex === undefined ? "" : row[idIndex];
      let sourceRecord = {};
      if (sourceJsonIndex !== undefined && row[sourceJsonIndex]) {
        try {
          sourceRecord = JSON.parse(String(row[sourceJsonIndex]));
        } catch (error) {
          sourceRecord = {};
        }
      }
      const candidates = [
        propertyNo,
        assetIdValue,
        sourceRecord.propNo,
        sourceRecord.id
      ].map(function (value) {
        return String(value || "").trim().toLowerCase();
      });
      if (candidates.indexOf(matchKey) !== -1) {
        return {
          formatted: true,
          rowNumber: rowIndex + 1,
          columnNumber: 1,
          record: Object.assign({}, sourceRecord, {
            propNo: propertyNo || sourceRecord.propNo || assetIdValue || sourceRecord.id || "",
            id: assetIdValue || sourceRecord.id || propertyNo || sourceRecord.propNo || ""
          })
        };
      }
    }
    return null;
  }
  for (let rowIndex = 0; rowIndex < values.length; rowIndex += 1) {
    const row = values[rowIndex];
    for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
      const value = row[columnIndex];
      if (typeof value !== "string") continue;
      const trimmed = value.trim();
      if (!trimmed || trimmed.charAt(0) !== "{") continue;
      try {
        const record = JSON.parse(trimmed);
        const recordKey = String(record.propNo || record.id || "").trim().toLowerCase();
        if (recordKey === matchKey) {
          return {
            formatted: false,
            rowNumber: rowIndex + 1,
            columnNumber: columnIndex + 1,
            record: record
          };
        }
      } catch (error) {
        // Ignore malformed legacy cells here; getAssets() already reports them.
      }
    }
  }
  return null;
}
function assetPropertyNoExists_(sheet, propertyNo, excludeAssetId) {
  const target = String(propertyNo || "").trim().toLowerCase();
  const excluded = String(excludeAssetId || "").trim().toLowerCase();
  if (!target) return false;
  const warnings = [];
  const records = readSemiExpendableAssetRecords_(sheet, warnings);
  return records.some(function (record) {
    const key = String(record.propNo || record.id || "").trim().toLowerCase();
    if (excluded && key === excluded) {
      return false;
    }
    return key === target;
  });
}
function ensureFormattedAssetSheetCapacity_(sheet) {
  if (sheet.getMaxColumns() < ITSM_ASSET_FORMATTED_HEADERS.length) {
    sheet.insertColumnsAfter(
      sheet.getMaxColumns(),
      ITSM_ASSET_FORMATTED_HEADERS.length - sheet.getMaxColumns()
    );
  }
}
function writeAssetRecordAt_(sheet, location, record) {
  if (location && location.formatted) {
    ensureFormattedAssetSheetCapacity_(sheet);
    sheet.getRange(
      location.rowNumber,
      1,
      1,
      ITSM_ASSET_FORMATTED_HEADERS.length
    ).setValues([createFormattedAssetRow_(record)]);
    return;
  }
  if (location && !location.formatted) {
    sheet.getRange(location.rowNumber, location.columnNumber)
      .setValue(JSON.stringify(record));
    return;
  }
  const values = sheet.getDataRange().getValues();
  const headerMap = values.length ? createAssetHeaderMap_(values[0]) : {};
  const isFormatted =
    Object.prototype.hasOwnProperty.call(headerMap, "propertyno") ||
    Object.prototype.hasOwnProperty.call(headerMap, "sourcejson");
  if (isFormatted) {
    ensureFormattedAssetSheetCapacity_(sheet);
    const nextRow = Math.max(sheet.getLastRow() + 1, 2);
    sheet.getRange(
      nextRow,
      1,
      1,
      ITSM_ASSET_FORMATTED_HEADERS.length
    ).setValues([createFormattedAssetRow_(record)]);
  } else {
    sheet.appendRow([JSON.stringify(record)]);
  }
}
function verifySavedAsset_(sheet, propertyNo) {
  const location = findAssetSheetLocation_(sheet, propertyNo);
  return !!location;
}
function registerAsset(payload) {
  const record = normalizeAssetPayload_(payload);
  const validationError = validateAssetRecord_(record);
  if (validationError) {
    return { success: false, message: validationError };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const sheet = spreadsheet.getSheetByName(ITSM_ASSET_SHEET);
    if (!sheet) {
      return {
        success: false,
        message: "Worksheet not found: " + ITSM_ASSET_SHEET
      };
    }
    if (assetPropertyNoExists_(sheet, record.propNo, "")) {
      return {
        success: false,
        message: "Property No. already exists: " + record.propNo
      };
    }
    writeAssetRecordAt_(sheet, null, record);
    SpreadsheetApp.flush();
    if (!verifySavedAsset_(sheet, record.propNo)) {
      return {
        success: false,
        message: "Asset write verification failed for " + record.propNo
      };
    }
    const realtime = bumpRealtimeRevisions_(
      ["assets", "dashboard"],
      {
        lockAlreadyHeld: true,
        action: "asset.created",
        recordId: record.propNo,
        actor: String(payload && payload.saved_by || ""),
        actorRole: String(payload && payload.saved_by_role || "")
      }
    );
    const assetActor = auditActorFrom_(payload || {});
    auditSafeWrite_({
      actorContext: payload || {},
      user: assetActor.user,
      role: assetActor.role,
      userId: assetActor.userId,
      module: "AIMS Assets",
      category: "Asset",
      action: "Registered Asset",
      eventCode: "asset.created",
      recordId: record.propNo,
      newValue: record.desc || "Asset",
      details: "Registered asset " + record.propNo + " — " + (record.desc || "Asset") + ".",
      source: assetActor.source,
      severity: "Success",
      metadata: { asset: normalizeSemiExpendableAsset_(record) }
    });
    return {
      success: true,
      message: "Asset registered successfully.",
      propertyNo: record.propNo,
      asset: normalizeSemiExpendableAsset_(record),
      realtime: realtime
    };
  } catch (error) {
    return {
      success: false,
      message: "Asset registration failed: " + error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}
function updateAsset(payload) {
  const request = payload || {};
  const originalAssetId = String(
    request.original_asset_id ||
    request.asset_id ||
    request.originalPropertyNo ||
    ""
  ).trim();
  if (!originalAssetId) {
    return {
      success: false,
      message: "Original asset/property number is required."
    };
  }
  const record = normalizeAssetPayload_(request);
  const validationError = validateAssetRecord_(record);
  if (validationError) {
    return { success: false, message: validationError };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const sheet = spreadsheet.getSheetByName(ITSM_ASSET_SHEET);
    if (!sheet) {
      return {
        success: false,
        message: "Worksheet not found: " + ITSM_ASSET_SHEET
      };
    }
    const location = findAssetSheetLocation_(sheet, originalAssetId);
    if (!location) {
      return {
        success: false,
        message: "Asset not found: " + originalAssetId
      };
    }
    if (
      record.propNo.toLowerCase() !== originalAssetId.toLowerCase() &&
      assetPropertyNoExists_(sheet, record.propNo, originalAssetId)
    ) {
      return {
        success: false,
        message: "Property No. already exists: " + record.propNo
      };
    }
    // Preserve any legacy fields that are not explicitly edited.
    const previousAssetRecord = Object.assign({}, location.record || {});
    const merged = Object.assign({}, location.record || {}, record);
    writeAssetRecordAt_(sheet, location, merged);
    SpreadsheetApp.flush();
    if (!verifySavedAsset_(sheet, merged.propNo)) {
      return {
        success: false,
        message: "Asset update verification failed for " + merged.propNo
      };
    }
    const realtime = bumpRealtimeRevisions_(
      ["assets", "dashboard"],
      {
        lockAlreadyHeld: true,
        action: "asset.updated",
        recordId: merged.propNo,
        actor: String(request.saved_by || ""),
        actorRole: String(request.saved_by_role || "")
      }
    );
    auditLogAssetUpdate_(previousAssetRecord, merged, request);
    return {
      success: true,
      message: "Asset updated successfully.",
      propertyNo: merged.propNo,
      asset: normalizeSemiExpendableAsset_(merged),
      realtime: realtime
    };
  } catch (error) {
    return {
      success: false,
      message: "Asset update failed: " + error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}
function deleteAsset(payload) {
  const request = payload || {};
  const assetId = String(
    request.asset_id ||
    request.property_no ||
    request.propNo ||
    ""
  ).trim();
  if (!assetId) {
    return {
      success: false,
      message: "Asset/property number is required."
    };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const sheet = spreadsheet.getSheetByName(ITSM_ASSET_SHEET);
    if (!sheet) {
      return {
        success: false,
        message: "Worksheet not found: " + ITSM_ASSET_SHEET
      };
    }
    const location = findAssetSheetLocation_(sheet, assetId);
    if (!location) {
      return {
        success: false,
        message: "Asset not found: " + assetId
      };
    }
    const deletedAssetSnapshot = Object.assign({}, location.record || {});
    sheet.deleteRow(location.rowNumber);
    SpreadsheetApp.flush();
    if (findAssetSheetLocation_(sheet, assetId)) {
      return {
        success: false,
        message: "Asset delete verification failed for " + assetId
      };
    }
    const realtime = bumpRealtimeRevisions_(
      ["assets", "dashboard"],
      {
        lockAlreadyHeld: true,
        action: "asset.deleted",
        recordId: assetId,
        actor: String(request.deleted_by || request.saved_by || ""),
        actorRole: String(request.deleted_by_role || request.saved_by_role || "")
      }
    );
    const deletedAssetActor = auditActorFrom_(request);
    auditSafeWrite_({
      actorContext: request,
      user: deletedAssetActor.user,
      role: deletedAssetActor.role,
      userId: deletedAssetActor.userId,
      module: "AIMS Assets",
      category: "Asset",
      action: "Deleted Asset",
      eventCode: "asset.deleted",
      recordId: assetId,
      oldValue: deletedAssetSnapshot.desc || deletedAssetSnapshot.description || "Asset",
      details: "Deleted asset " + assetId + " from the Asset Registry.",
      source: deletedAssetActor.source,
      severity: "Critical",
      metadata: { deletedAsset: deletedAssetSnapshot }
    });
    return {
      success: true,
      message: "Asset deleted successfully.",
      propertyNo: assetId,
      realtime: realtime
    };
  } catch (error) {
    return {
      success: false,
      message: "Asset deletion failed: " + error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}
function normalizeSemiExpendableAsset_(record) {
  const assignedUser = getAssetAccountablePerson_(record);
  return {
    id: record.propNo || record.id || "",
    property_no: record.propNo || record.id || "",
    article: record.desc || "Asset",
    name: record.desc || "Asset",
    brand: record.fundCode || record.uacs || "SEMI",
    category: getAimsAssetCategory_(record),
    user: assignedUser,
    accountable: assignedUser,
    date: normalizeAssetDate_(record.dateAcquired),
    status: record.status || "Active",
    cost: parseAssetNumber_(record.cost),
    source: String(
      record.source ||
      ((record.propNo || record.id || "").indexOf("-PAR-") !== -1 ? "PPE" : "SEMI")
    ).trim().toUpperCase() || "SEMI",
    raw: record
  };
}
function readSemiExpendableAssetRecords_(sheet, warnings) {
  const values = sheet.getDataRange().getValues();
  if (!values.length) return [];
  const headerMap = createAssetHeaderMap_(values[0]);
  const isFormatted =
    Object.prototype.hasOwnProperty.call(headerMap, "propertyno") ||
    Object.prototype.hasOwnProperty.call(headerMap, "sourcejson");
  if (isFormatted) {
    return readFormattedAssetRecords_(values, headerMap, warnings);
  }
  return readJsonAssetRecords_(values, warnings);
}
function createAssetHeaderMap_(headerRow) {
  const map = {};
  headerRow.forEach(function (value, index) {
    const key = String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (key) map[key] = index;
  });
  return map;
}
function readFormattedAssetRecords_(values, headerMap, warnings) {
  const records = [];
  function cell(row, name) {
    const index = headerMap[name];
    return index === undefined ? "" : row[index];
  }
  function field(row, name, fallback) {
    const index = headerMap[name];
    return index === undefined ? fallback : row[index];
  }
  values.slice(1).forEach(function (row, offset) {
    const rowNumber = offset + 2;
    const propertyNo = cell(row, "propertyno");
    const assetId = cell(row, "assetid");
    const description = cell(row, "description");
    const sourceJson = cell(row, "sourcejson");
    if (!propertyNo && !assetId && !description && !sourceJson) return;
    let sourceRecord = {};
    if (sourceJson) {
      try {
        sourceRecord = JSON.parse(String(sourceJson));
      } catch (error) {
        warnings.push(
          ITSM_ASSET_SHEET + " row " + rowNumber +
          " Source_JSON: " + error.message
        );
      }
    }
    const record = Object.assign({}, sourceRecord, {
      propNo: propertyNo || sourceRecord.propNo || assetId || sourceRecord.id || "",
      id: assetId || sourceRecord.id || propertyNo || sourceRecord.propNo || "",
      desc: description || sourceRecord.desc || "Asset",
      category: field(row, "category", sourceRecord.category || ""),
      uacs: String(field(row, "uacs", sourceRecord.uacs || "")),
      fundCode: field(row, "fundcode", sourceRecord.fundCode || ""),
      unit: field(row, "unit", sourceRecord.unit || ""),
      qty: parseAssetNumber_(field(row, "quantity", sourceRecord.qty || 0)),
      cost: parseAssetNumber_(field(row, "acquisitioncost", sourceRecord.cost || 0)),
      dateAcquired: normalizeAssetDate_(
        field(row, "dateacquired", sourceRecord.dateAcquired || "")
      ),
      life: field(row, "usefullife", sourceRecord.life || ""),
      salvage: parseAssetNumber_(
        field(row, "salvagevalue", sourceRecord.salvage || 0)
      ),
      status: field(row, "status", sourceRecord.status || "Active") || "Active",
      accountable: field(
        row,
        "accountableperson",
        sourceRecord.accountable || sourceRecord.accountablePerson || ""
      ),
      remarks: field(row, "remarks", sourceRecord.remarks || "")
    });
    records.push(record);
  });
  return records;
}
function readJsonAssetRecords_(values, warnings) {
  const records = [];
  values.forEach(function (row, rowIndex) {
    let record = null;
    let parseError = null;
    for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
      const cellValue = row[columnIndex];
      if (cellValue === "" || cellValue === null) continue;
      if (typeof cellValue !== "string") continue;
      const trimmedValue = cellValue.trim();
      if (!trimmedValue || trimmedValue.charAt(0) !== "{") continue;
      try {
        record = JSON.parse(trimmedValue);
        break;
      } catch (error) {
        parseError = error;
      }
    }
    if (record) {
      records.push(record);
      return;
    }
    const hasContent = row.some(function (value) {
      return value !== "" && value !== null;
    });
    if (hasContent && parseError) {
      warnings.push(
        ITSM_ASSET_SHEET + " row " + (rowIndex + 1) +
        ": " + parseError.message
      );
    }
  });
  return records;
}
function getAssetAccountablePerson_(record) {
  return String(
    record.accountable ||
    record.accountablePerson ||
    record.remarks ||
    "Unassigned"
  ).replace(/^Issued to\s+/i, "");
}
function parseAssetNumber_(value) {
  if (typeof value === "number") return isFinite(value) ? value : 0;
  const cleaned = String(value || "")
    .replace(/[^0-9.\-]/g, "")
    .trim();
  const number = Number(cleaned);
  return isFinite(number) ? number : 0;
}
function normalizeAssetDate_(value) {
  if (!value) return "";
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value)) {
    return Utilities.formatDate(
      value,
      Session.getScriptTimeZone() || "Asia/Manila",
      "yyyy-MM-dd"
    );
  }
  return String(value).trim();
}
/*
 * Run this function ONCE from the Apps Script editor to convert the existing
 * JSON rows into a readable asset registry. A complete timestamped backup is
 * created before the original sheet is changed.
 */
function formatSemiExpendableSheet() {
  let currentStep = "opening the ITSM spreadsheet";
  let formattedSheet = null;
  let originalSheet = null;
  let originalSheetRenamed = false;
  let backupName = "";
  try {
    console.log("Asset formatter: " + currentStep);
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    currentStep = "locating the " + ITSM_ASSET_SHEET + " worksheet";
    console.log("Asset formatter: " + currentStep);
    originalSheet = spreadsheet.getSheetByName(ITSM_ASSET_SHEET);
    if (!originalSheet) {
      throw new Error("Worksheet not found: " + ITSM_ASSET_SHEET);
    }
    currentStep = "reading the existing asset records";
    console.log("Asset formatter: " + currentStep);
    const warnings = [];
    const records = readSemiExpendableAssetRecords_(originalSheet, warnings);
    if (!records.length) {
      throw new Error("No valid asset records were found. The sheet was not changed.");
    }
    currentStep = "creating a clean temporary registry";
    console.log("Asset formatter: " + currentStep);
    backupName = createAssetBackupSheetName_(spreadsheet);
    const temporaryName = createAssetTemporarySheetName_(spreadsheet);
    formattedSheet = spreadsheet.insertSheet(temporaryName);
    const columnCount = ITSM_ASSET_FORMATTED_HEADERS.length;
    if (formattedSheet.getMaxRows() < records.length + 1) {
      formattedSheet.insertRowsAfter(
        formattedSheet.getMaxRows(),
        records.length + 1 - formattedSheet.getMaxRows()
      );
    }
    if (formattedSheet.getMaxColumns() < columnCount) {
      formattedSheet.insertColumnsAfter(
        formattedSheet.getMaxColumns(),
        columnCount - formattedSheet.getMaxColumns()
      );
    }
    currentStep = "building the formatted asset rows";
    console.log("Asset formatter: " + currentStep);
    const rows = records.map(createFormattedAssetRow_);
    currentStep = "writing the readable asset registry";
    console.log("Asset formatter: " + currentStep);
    formattedSheet.getRange(1, 1, 1, columnCount)
      .setValues([ITSM_ASSET_FORMATTED_HEADERS.slice()]);
    formattedSheet.getRange(2, 1, rows.length, columnCount).setValues(rows);
    currentStep = "applying the worksheet formatting";
    console.log("Asset formatter: " + currentStep);
    formatSemiExpendableRegistrySheet_(formattedSheet, rows.length);
    currentStep = "verifying the formatted asset count";
    console.log("Asset formatter: " + currentStep);
    SpreadsheetApp.flush();
    const writtenRows = Math.max(formattedSheet.getLastRow() - 1, 0);
    if (writtenRows !== rows.length) {
      throw new Error(
        "Verification failed. Expected " + rows.length +
        " assets but wrote " + writtenRows + "."
      );
    }
    currentStep = "preserving the original sheet as " + backupName;
    console.log("Asset formatter: " + currentStep);
    const originalPosition = originalSheet.getIndex();
    originalSheet.setName(backupName);
    originalSheetRenamed = true;
    try {
      originalSheet.setTabColor("#94a3b8");
    } catch (backupColorError) {
      console.warn("Backup tab color was not changed: " + backupColorError.message);
    }
    currentStep = "activating the new " + ITSM_ASSET_SHEET + " sheet";
    console.log("Asset formatter: " + currentStep);
    formattedSheet.setName(ITSM_ASSET_SHEET);
    spreadsheet.setActiveSheet(formattedSheet);
    spreadsheet.moveActiveSheet(originalPosition);
    currentStep = "saving the completed asset registry";
    console.log("Asset formatter: " + currentStep);
    SpreadsheetApp.flush();
    const result = {
      success: true,
      message: "Semi-Expendable was converted to a readable asset registry.",
      total: rows.length,
      backup_sheet: backupName,
      warnings: warnings
    };
    console.log(JSON.stringify(result));
    return result;
  } catch (error) {
    if (originalSheetRenamed && originalSheet) {
      try {
        const spreadsheet = originalSheet.getParent();
        if (!spreadsheet.getSheetByName(ITSM_ASSET_SHEET)) {
          originalSheet.setName(ITSM_ASSET_SHEET);
          originalSheetRenamed = false;
        }
      } catch (restoreError) {
        console.error(
          "The original asset sheet could not be restored automatically: " +
          restoreError.message
        );
      }
    }
    if (formattedSheet && formattedSheet.getName() !== ITSM_ASSET_SHEET) {
      try {
        formattedSheet.getParent().deleteSheet(formattedSheet);
      } catch (cleanupError) {
        console.warn(
          "The temporary formatted sheet could not be removed: " +
          cleanupError.message
        );
      }
    }
    const detailedMessage =
      "Asset formatting failed while " + currentStep + ": " +
      (error && error.message ? error.message : String(error));
    console.error(detailedMessage);
    throw new Error(detailedMessage);
  }
}
function createFormattedAssetRow_(record) {
  const accountable = getAssetAccountablePerson_(record);
  return [
    record.propNo || record.id || "",
    record.id || record.propNo || "",
    record.desc || "Asset",
    getAimsAssetCategory_(record),
    String(record.uacs || ""),
    record.fundCode || "",
    record.unit || "",
    parseAssetNumber_(record.qty || 0),
    parseAssetNumber_(record.cost || 0),
    normalizeAssetDate_(record.dateAcquired),
    record.life || "",
    parseAssetNumber_(record.salvage || 0),
    record.status || "Active",
    accountable,
    record.remarks || "",
    JSON.stringify(record)
  ];
}
function createAssetTemporarySheetName_(spreadsheet) {
  const base = "Asset_Registry_Temp";
  let name = base;
  let suffix = 2;
  while (spreadsheet.getSheetByName(name)) {
    name = base + "_" + suffix;
    suffix += 1;
  }
  return name;
}
function createAssetBackupSheetName_(spreadsheet) {
  const timeZone = Session.getScriptTimeZone() || "Asia/Manila";
  const base = (
    ITSM_ASSET_SHEET + "_Backup_" +
    Utilities.formatDate(new Date(), timeZone, "yyyyMMdd_HHmmss")
  ).slice(0, 96);
  let name = base;
  let suffix = 2;
  while (spreadsheet.getSheetByName(name)) {
    name = (base.slice(0, 96) + "_" + suffix).slice(0, 100);
    suffix += 1;
  }
  return name;
}
function formatSemiExpendableRegistrySheet_(sheet, dataRowCount) {
  const columnCount = ITSM_ASSET_FORMATTED_HEADERS.length;
  const lastRow = dataRowCount + 1;
  const header = sheet.getRange(1, 1, 1, columnCount);
  header
    .setBackground("#166534")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 34);
  if (dataRowCount > 0) sheet.setRowHeights(2, dataRowCount, 42);
  const widths = [
    190, 150, 360, 150, 120, 110, 85, 85,
    130, 115, 100, 120, 120, 190, 300, 120
  ];
  widths.forEach(function (width, index) {
    sheet.setColumnWidth(index + 1, width);
  });
  if (dataRowCount > 0) {
    sheet.getRange(2, 1, dataRowCount, columnCount)
      .setVerticalAlignment("middle")
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.getRange(2, 8, dataRowCount, 1).setNumberFormat("0");
    sheet.getRange(2, 9, dataRowCount, 1).setNumberFormat("₱#,##0.00");
    sheet.getRange(2, 12, dataRowCount, 1).setNumberFormat("₱#,##0.00");
    sheet.getRange(2, 3, dataRowCount, 1)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    sheet.getRange(2, 14, dataRowCount, 2)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  }
  try {
    sheet.getRange(1, 1, lastRow, columnCount).createFilter();
  } catch (error) {
    console.warn("Asset filter could not be created: " + error.message);
  }
  try {
    sheet.hideColumns(columnCount);
  } catch (hideError) {
    console.warn("Source_JSON could not be hidden: " + hideError.message);
  }
  try {
    sheet.setTabColor("#2563eb");
  } catch (colorError) {
    console.warn("Asset tab color could not be changed: " + colorError.message);
  }
}
function getAimsAssetCategory_(record) {
  const savedCategory = String(record.category || "").trim();
  if (savedCategory === "IT Equipment" || savedCategory === "General Equipment") {
    return savedCategory;
  }
  const uacs = String(record.uacs || "");
  const description = String(record.desc || "").toLowerCase();
  const ictCodes = ["1060503000", "5020321002"];
  const ictTerms = [
    "computer",
    "laptop",
    "printer",
    "ups",
    "switch",
    "server",
    "hard drive",
    "signature pad",
    "usb"
  ];
  const isItEquipment =
    ictCodes.indexOf(uacs) !== -1 ||
    ictTerms.some(function (term) {
      return description.indexOf(term) !== -1;
    });
  return isItEquipment ? "IT Equipment" : "General Equipment";
}
/* ================================================================
 * INCIDENT CONSOLE AND REPAIR HISTORY
 * ================================================================ */
const ITSM_TICKET_HEADERS = [
  "ID",
  "Title",
  "Priority",
  "Status",
  "Asset",
  "Date",
  "Desc",
  "Requested_By",
  "User_ID",
  "Role",
  "Phone",
  "Email",
  "Asset_Name",
  "Asset_Category",
  "Manufacturer",
  "Model",
  "Serial_Number",
  "New_Equipment",
  "Software",
  "Estimated_Date",
  "Estimated_Time",
  "Amount",
  "Estimated_Amount",
  "Signature",
  "Form_Date",
  "SLA_Target_Minutes",
  "SLA_Due_At",
  "SLA_Tracked",
  "SLA_Status",
  "SLA_Remaining_Minutes",
  "SLA_Compliant",
  "Problem",
  "Problem_Context",
  "Is_Other_Asset",
  "Other_Asset_ID",
  "Cancellation_Note",
  "Cancellation_At",
  "Cancelled_By",
  "Completed_At",
  "Submission_Key"
];
const ITSM_REPAIR_HISTORY_HEADERS = [
  "Ticket_ID",
  "Asset_ID",
  "Date",
  "Nature_of_Repair",
  "Amount",
  "Status",
  "Requested_By",
  "Asset_Category",
  "Asset_Name",
  "Priority",
  "SLA_Target_Minutes",
  "SLA_Due_At",
  "SLA_Tracked",
  "SLA_Status",
  "SLA_Remaining_Minutes",
  "SLA_Compliant",
  "Cancellation_Note",
  "Cancellation_At",
  "Cancelled_By",
  "Completed_At"
];
const ITSM_TICKET_FOLLOWUP_SHEET = "Ticket_Followups";
const ITSM_TICKET_FOLLOWUP_HEADERS = [
  "Followup_ID",
  "Ticket_ID",
  "Timestamp",
  "Sender_User_ID",
  "Sender_Name",
  "Sender_Role",
  "Sender_Side",
  "Message"
];
/*
 * Amount columns may inherit a Time/Date format from an older worksheet.
 * Force peso-number formatting before reads and writes so a value such as
 * 5000 remains 5000 instead of being returned as a JavaScript Date.
 */
function formatRepairAmountColumns_(sheet, headerNames) {
  if (!sheet) return;
  const headerMap = getHeaderMap_(sheet);
  const rowCount = Math.max(sheet.getMaxRows() - 1, 1);
  (headerNames || []).forEach(function (headerName) {
    const columnNumber = headerMap[headerName];
    if (!columnNumber) return;
    sheet
      .getRange(2, columnNumber, rowCount, 1)
      .setNumberFormat("₱#,##0.00");
  });
}
function formatAllRepairAmountColumns_(ticketSheet, historySheet) {
  formatRepairAmountColumns_(ticketSheet, ["Amount", "Estimated_Amount"]);
  formatRepairAmountColumns_(historySheet, ["Amount"]);
}
function getSlaTargetMinutesByPriority_(priority) {
  const normalized = String(priority || "Medium").trim().toLowerCase();
  const targets = {
    critical: 240,
    high: 480,
    medium: 1440,
    normal: 1440,
    low: 2880
  };
  return targets[normalized] || targets.medium;
}
function buildSlaForTicket_(priority, createdAt) {
  const targetMinutes = getSlaTargetMinutesByPriority_(priority);
  const start = new Date(createdAt || new Date().toISOString());
  const startMs = isNaN(start.getTime()) ? Date.now() : start.getTime();
  return {
    targetMinutes: targetMinutes,
    dueAt: new Date(startMs + targetMinutes * 60000).toISOString(),
    tracked: true
  };
}
function buildRepairHistoryRecord_(ticket) {
  return {
    Ticket_ID: ticket.ID,
    Asset_ID: ticket.Asset,
    Date: ticket.Date,
    Nature_of_Repair: ticket.Desc,
    Amount: parseRepairAmount_(ticket).value,
    Status: ticket.Status,
    Requested_By: ticket.Requested_By,
    Asset_Category: ticket.Asset_Category,
    Asset_Name: ticket.Asset_Name,
    Priority: ticket.Priority,
    SLA_Target_Minutes: ticket.SLA_Target_Minutes,
    SLA_Due_At: ticket.SLA_Due_At,
    SLA_Tracked: ticket.SLA_Tracked,
    SLA_Status: ticket.SLA_Status,
    SLA_Remaining_Minutes: ticket.SLA_Remaining_Minutes,
    SLA_Compliant: ticket.SLA_Compliant,
    Cancellation_Note: ticket.Cancellation_Note || "",
    Cancellation_At: ticket.Cancellation_At || "",
    Cancelled_By: ticket.Cancelled_By || "",
    Completed_At: ticket.Completed_At || ""
  };
}

function submitRepairRequest(payload) {
  const request = payload || {};
  const requestedBy = String(request.user || "").trim();
  const description = String(request.desc || "").trim();
  const signature = String(request.signature || "").trim();
  const parsedAmount = parseRepairAmount_(request);
  const amount = parsedAmount.received && isFinite(parsedAmount.value) ? parsedAmount.value : 0;
  if (!requestedBy) {
    return { success: false, message: "Requester name is required." };
  }
  if (!description) {
    return { success: false, message: "Repair description is required." };
  }
  if (parsedAmount.received && (!isFinite(amount) || amount < 0)) {
    return { success: false, message: "Repair amount must be a valid non-negative number." };
  }
  const submissionId = String(request.submission_id || "").trim();
  if (submissionId && !/^[A-Za-z0-9-]{16,80}$/.test(submissionId)) {
    return { success: false, message: "Invalid repair submission ID." };
  }
  const submissionKey = submissionId ? String(request.actor_user_id || request.user_id || "") + ":" + submissionId : "";
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) return { success: false, message: "The repair database is busy. Please try again." };
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const ticketSheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      "Tickets",
      ITSM_TICKET_HEADERS
    );
    const historySheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      "Repair_History",
      ITSM_REPAIR_HISTORY_HEADERS
    );
    const previousTicket = submissionKey ? getTicketRowById_(ticketSheet, submissionKey, "Submission_Key") : null;
    const ticketId = previousTicket ? String(previousTicket.record.ID) : nextTicketId_(ticketSheet, historySheet);
    if (previousTicket && getTicketRowById_(historySheet, ticketId, "Ticket_ID")) {
      return {
        success: true, duplicate: true, ticket_id: ticketId, status: previousTicket.record.Status,
        amount: parseRepairAmount_(previousTicket.record).value,
        message: "Repair request already saved."
      };
    }
    const now = new Date();
    const createdAt = now.toISOString();
    const requestDate = Utilities.formatDate(now, ITSM_MAINTENANCE_TIME_ZONE, "yyyy-MM-dd");
    const preferredDate = String(request.estimated_date || "").trim();
    if (!previousTicket && preferredDate) {
      const parsed = new Date(preferredDate + "T00:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ||
          !isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== preferredDate) {
        return { success: false, message: "Enter a valid preferred repair date." };
      }
      if (preferredDate < requestDate) {
        return { success: false, message: "Preferred repair date must be today or later." };
      }
    }
    formatAllRepairAmountColumns_(ticketSheet, historySheet);
    const assetId = String(request.asset_id || "N/A").trim() || "N/A";
    const assetName = String(request.asset_name || "Manual Entry").trim();
    const assetCategory = String(request.asset_category || "IT Equipment").trim();
    const priority = String(request.priority || "Medium").trim();
    const status = "Pending Inspection";
    const sla = buildSlaForTicket_(priority, createdAt);
    const isOtherAsset =
      request.is_other_asset === true ||
      String(request.is_other_asset || request.unlisted_asset || "").toLowerCase() === "true" ||
      /^OTH-/i.test(assetId);
    const problem = String(
      request.problem ||
      request.repair_problem ||
      ""
    ).trim();
    const problemContext = String(
      request.problem_context ||
      request.context_of_problem ||
      ""
    ).trim();
    const requestTitle = String(request.title || "").trim();
    const ticketRecord = previousTicket?.record || {
      ID: ticketId,
      Title: requestTitle || ("Repair: " + (assetName || assetId)),
      Priority: priority,
      Status: status,
      Asset: assetId,
      Date: createdAt,
      Desc: description,
      Requested_By: requestedBy,
      User_ID: request.user_id || "",
      Role: request.role || "User",
      Phone: request.phone || "",
      Email: request.email || "",
      Asset_Name: assetName,
      Asset_Category: assetCategory,
      Manufacturer: request.mfr || "",
      Model: request.model || "",
      Serial_Number: request.serial_number || "",
      New_Equipment: request.new_equipment || "",
      Software: request.software || "",
      Estimated_Date: preferredDate,
      Estimated_Time: request.estimated_time || "",
      Amount: amount,
      Estimated_Amount: amount,
      Signature: signature,
      Form_Date: requestDate,
      SLA_Target_Minutes: sla.targetMinutes,
      SLA_Due_At: sla.dueAt,
      SLA_Tracked: "TRUE",
      SLA_Status: "Within PCT",
      SLA_Remaining_Minutes: sla.targetMinutes,
      SLA_Compliant: "",
      Problem: problem,
      Problem_Context: problemContext,
      Is_Other_Asset: isOtherAsset ? "TRUE" : "FALSE",
      Other_Asset_ID: isOtherAsset
        ? String(request.other_asset_id || request.other_id || assetId || "").trim()
        : "",
      Submission_Key: submissionKey
    };
    const domains = ["tickets", "repair_history", "dashboard"];
    let historyAppendAttempted = false;
    try {
      if (!previousTicket) appendMappedRow_(ticketSheet, ticketRecord);
      historyAppendAttempted = true;
      appendMappedRow_(historySheet, buildRepairHistoryRecord_(ticketRecord));
      SpreadsheetApp.flush();
    } catch (error) {
      console.warn("Repair submission write failed:", error);
      let restored = true;
      try {
        if (historyAppendAttempted) {
          getTicketRowById_(historySheet, ticketId, "Ticket_ID")?.rowRange.clearContent();
          // Keep the ticket as a retry marker until history cleanup is confirmed.
          SpreadsheetApp.flush();
        }
        if (!previousTicket) {
          getTicketRowById_(ticketSheet, ticketId, "ID")?.rowRange.clearContent();
          SpreadsheetApp.flush();
        }
      } catch (rollbackError) {
        restored = false;
        console.error("Repair submission rollback could not be confirmed:", rollbackError);
      }
      invalidateReadCachesForDomains_(domains);
      return {
        success: false,
        message: restored && !previousTicket
          ? "The repair request could not be saved. Please try again."
          : "The repair request could not be confirmed. Retry this submission to check its status."
      };
    }

    let realtime;
    try {
      realtime = bumpRealtimeRevisions_(domains, {
        lockAlreadyHeld: true,
        action: "repair.created",
        recordId: ticketId,
        actor: requestedBy,
        actorRole: String(request.role || "User")
      });
    } catch (error) {
      console.warn("Repair request saved, but the realtime refresh could not be published:", error);
    }
    const repairCreateActor = auditActorFrom_(request, requestedBy, String(request.role || "User"));
    auditSafeWrite_({
      actorContext: request,
      user: repairCreateActor.user,
      role: repairCreateActor.role,
      userId: repairCreateActor.userId,
      module: "Repair Request",
      category: "Repair Request",
      action: "Created Repair Request",
      eventCode: "repair.created",
      recordId: ticketId,
      fieldPath: "request",
      newValue: ticketId,
      details: "Submitted repair request " + ticketId + " for property " + assetId + ".",
      source: repairCreateActor.source,
      severity: "Success",
      metadata: { assetId, assetName, priority, status, amount, issue: (problem || description).slice(0, 320) }
    });
    return {
      success: true,
      ticket_id: ticketId,
      status: ticketRecord.Status,
      amount: parseRepairAmount_(ticketRecord).value,
      message: "Repair request submitted successfully.",
      realtime: realtime
    };
  } catch (error) {
    return {
      success: false,
      message: "Repair request could not be saved: " + error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}
function normalizeRepairTime_(value) {
  if (value === undefined || value === null || value === "") return "";
  const timeZone = Session.getScriptTimeZone() || "Asia/Manila";
  if (
    Object.prototype.toString.call(value) === "[object Date]" &&
    !isNaN(value)
  ) {
    return Utilities.formatDate(value, timeZone, "HH:mm");
  }
  const raw = String(value).trim();
  if (!raw) return "";
  const directMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (directMatch) {
    const hours = Number(directMatch[1]);
    const minutes = Number(directMatch[2]);
    if (
      isFinite(hours) &&
      isFinite(minutes) &&
      hours >= 0 &&
      hours <= 23 &&
      minutes >= 0 &&
      minutes <= 59
    ) {
      return String(hours).padStart(2, "0") + ":" +
        String(minutes).padStart(2, "0");
    }
  }
  const parsed = new Date(raw);
  if (!isNaN(parsed)) {
    return Utilities.formatDate(parsed, timeZone, "HH:mm");
  }
  return raw;
}
function getTicketRecordById_(sheet, ticketId, idHeader = "ID") {
  return getTicketRowById_(sheet, ticketId, idHeader)?.record || null;
}
function getTicketRowById_(sheet, ticketId, idHeader) {
  if (!sheet || sheet.getLastRow() < 2) return null;
  const target = String(ticketId || "").trim();
  if (!target) return null;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function (value) { return String(value || "").trim(); });
  const idColumn = headers.indexOf(idHeader) + 1;
  if (!idColumn) return null;
  const match = sheet.getRange(2, idColumn, sheet.getLastRow() - 1, 1)
    .createTextFinder(target)
    .matchEntireCell(true)
    .findNext();
  if (!match) return null;
  const rowNumber = match.getRow();
  const rowRange = sheet.getRange(rowNumber, 1, 1, headers.length);
  const values = rowRange.getValues()[0];
  const record = {};
  headers.forEach(function (header, index) {
    if (header) record[header] = values[index];
  });
  return { sheet, rowNumber, rowRange, headers, record };
}
function getFollowupThreadCacheKey_(ticketId) {
  return "itsm_fu_thread_" + String(ticketId || "").trim().slice(0, 80);
}
function invalidateFollowupCaches_(ticketId) {
  try {
    const cache = CacheService.getScriptCache();
    cache.remove("itsm_followup_stats_v1");
    if (ticketId) cache.remove(getFollowupThreadCacheKey_(ticketId));
  } catch (error) {}
}
function parseItsmDateMs_(value) {
  if (!value) return 0;
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value)) {
    return value.getTime();
  }
  const parsed = new Date(String(value).trim());
  return isNaN(parsed) ? 0 : parsed.getTime();
}
function getTicketFollowupStatsMap_(spreadsheet) {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get("itsm_followup_stats_v1");
    if (cached) return JSON.parse(cached);
  } catch (error) {}
  const statsByTicketId = {};
  const sheet = spreadsheet.getSheetByName(ITSM_TICKET_FOLLOWUP_SHEET);
  if (sheet && sheet.getLastRow() >= 2) {
    readSheetObjects_(sheet).forEach(function (record) {
      const ticketId = String(record.Ticket_ID || "").trim();
      if (!ticketId) return;
      const timestamp = normalizeSheetDate_(record.Timestamp);
      const timestampMs = parseItsmDateMs_(record.Timestamp);
      const senderSide = String(record.Sender_Side || "").trim().toLowerCase();
      const stats = statsByTicketId[ticketId] || {
        count: 0,
        userCount: 0,
        adminCount: 0,
        lastAt: "",
        lastMs: 0,
        lastSenderSide: "",
        lastSenderName: ""
      };
      stats.count += 1;
      if (senderSide === "user") stats.userCount += 1;
      if (senderSide === "admin") stats.adminCount += 1;
      if (timestampMs >= stats.lastMs) {
        stats.lastMs = timestampMs;
        stats.lastAt = timestamp;
        stats.lastSenderSide = senderSide;
        stats.lastSenderName = String(record.Sender_Name || "").trim();
      }
      statsByTicketId[ticketId] = stats;
    });
  }
  try {
    CacheService.getScriptCache().put(
      "itsm_followup_stats_v1",
      JSON.stringify(statsByTicketId),
      300
    );
  } catch (error) {}
  return statsByTicketId;
}
function createTicketFollowupId_() {
  const timeZone = Session.getScriptTimeZone() || "Asia/Manila";
  return "FU-" +
    Utilities.formatDate(new Date(), timeZone, "yyyyMMdd-HHmmss") +
    "-" +
    Utilities.getUuid().replace(/-/g, "").slice(0, 8).toUpperCase();
}
function getTicketFollowups(payload, verifiedActor) {
  const request = payload || {};
  // All signed-in portal roles use the same repair board, including the shared Staff account.
  if (!verifiedActor && !getRepairSessionActor_(request)) return repairSessionRequired_();
  const ticketId = String(
    request.ticket_id || request.ticketId || request.id || ""
  ).trim();
  if (!ticketId) {
    return { success: false, message: "Ticket ID is required.", messages: [] };
  }
  try {
    const cached = CacheService.getScriptCache()
      .get(getFollowupThreadCacheKey_(ticketId));
    if (cached) return JSON.parse(cached);
  } catch (error) {}
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const ticketSheet = spreadsheet.getSheetByName("Tickets");
  const ticket = getTicketRecordById_(ticketSheet, ticketId);
  if (!ticket) {
    return {
      success: false,
      message: "Repair request was not found.",
      messages: []
    };
  }
  const sheet = spreadsheet.getSheetByName(ITSM_TICKET_FOLLOWUP_SHEET);
  let messages = [];
  if (sheet && sheet.getLastRow() >= 2) {
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(function (value) {
      return String(value || "").trim();
    });
    const ticketIndex = headers.indexOf("Ticket_ID");
    if (ticketIndex >= 0) {
      messages = values.slice(1)
        .filter(function (row) {
          return String(row[ticketIndex] || "").trim() === ticketId;
        })
        .map(function (row) {
          const record = {};
          headers.forEach(function (header, index) {
            if (header) record[header] = row[index];
          });
          return {
            followup_id: String(record.Followup_ID || ""),
            ticket_id: ticketId,
            timestamp: normalizeSheetDate_(record.Timestamp),
            sender_user_id: String(record.Sender_User_ID || ""),
            sender_name: String(record.Sender_Name || ""),
            sender_role: String(record.Sender_Role || ""),
            sender_side: String(record.Sender_Side || "").trim().toLowerCase(),
            message: String(record.Message || "")
          };
        })
        .sort(function (a, b) {
          return parseItsmDateMs_(a.timestamp) - parseItsmDateMs_(b.timestamp);
        });
    }
  }
  const result = {
    success: true,
    ticket_id: ticketId,
    status: String(ticket.Status || ""),
    requested_by: String(ticket.Requested_By || ""),
    user_id: String(ticket.User_ID || ""),
    cancellation_note: String(ticket.Cancellation_Note || ""),
    cancellation_at: normalizeSheetDate_(ticket.Cancellation_At),
    cancelled_by: String(ticket.Cancelled_By || ""),
    messages: messages,
    total: messages.length
  };
  try {
    CacheService.getScriptCache().put(
      getFollowupThreadCacheKey_(ticketId),
      JSON.stringify(result),
      300
    );
  } catch (error) {}
  return result;
}
function submitTicketFollowup(payload, verifiedActor) {
  const request = payload || {};
  const actor = verifiedActor || getRepairSessionActor_(request);
  if (!actor) return repairSessionRequired_();
  const ticketId = String(
    request.ticket_id || request.ticketId || request.id || ""
  ).trim();
  const message = String(
    request.message || request.followup_message || request.reply || ""
  ).trim().slice(0, 2000);
  if (!ticketId) {
    return { success: false, message: "Ticket ID is required." };
  }
  if (!message) {
    return { success: false, message: "A follow-up message is required." };
  }
  const senderRole = actor.role;
  const senderSide = senderRole === "User" ? "user" : "admin";
  const senderName = actor.name;
  const senderUserId = actor.userId;
  const followupId = createTicketFollowupId_();
  const timestamp = new Date().toISOString();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return { success: false, message: "The repair database is busy. Please try again." };
  }
  let realtime;
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const ticketSheet = spreadsheet.getSheetByName("Tickets");
    if (!getTicketRecordById_(ticketSheet, ticketId)) {
      return { success: false, message: "Repair request was not found." };
    }
    const sheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      ITSM_TICKET_FOLLOWUP_SHEET,
      ITSM_TICKET_FOLLOWUP_HEADERS
    );
    appendMappedRow_(sheet, {
      Followup_ID: followupId,
      Ticket_ID: ticketId,
      Timestamp: timestamp,
      Sender_User_ID: senderUserId,
      Sender_Name: senderName,
      Sender_Role: senderRole,
      Sender_Side: senderSide,
      Message: message
    });
    SpreadsheetApp.flush();
    invalidateFollowupCaches_(ticketId);
    try {
      realtime = bumpRealtimeRevisions_(["tickets", "repair_history", "dashboard"], {
        lockAlreadyHeld: true,
        action: senderSide === "admin" ? "ticket.followup.admin_response" : "ticket.followup.user_message",
        recordId: ticketId,
        actor: senderName,
        actorRole: senderRole
      });
    } catch (error) {
      console.warn("Follow-up saved but the realtime refresh could not be published:", error);
    }
  } finally {
    lock.releaseLock();
  }
  const followup = {
    followup_id: followupId,
    ticket_id: ticketId,
    timestamp: timestamp,
    sender_user_id: senderUserId,
    sender_name: senderName,
    sender_role: senderRole,
    sender_side: senderSide,
    message: message
  };
  auditSafeWrite_({
    user: senderName,
    role: senderRole,
    userId: senderUserId,
    module: "Incident Console",
    category: "Repair Request",
    action: senderSide === "admin" ? "Follow-up Response" : "Follow-up Message",
    eventCode: senderSide === "admin" ? "repair.followup.admin_response" : "repair.followup.user_message",
    recordId: ticketId,
    fieldPath: "followup.message",
    details: (senderName || (senderSide === "admin" ? "Admin" : "User")) + " sent a follow-up " + (senderSide === "admin" ? "response" : "message") + " for " + ticketId + ".",
    source: senderSide === "admin" ? "Admin" : "User",
    severity: "Info",
    metadata: { followupId: followupId, senderSide: senderSide }
  });
  return {
    success: true,
    followup_id: followupId,
    ticket_id: ticketId,
    timestamp: timestamp,
    sender_side: senderSide,
    followup: followup,
    message: "Follow-up saved successfully.",
    realtime: realtime
  };
}
function normalizePCTStatus_(value) {
  const status = String(value || "").trim();
  if (status === "Within SLA") return "Within PCT";
  if (status === "Met SLA") return "Met PCT";
  return status;
}

function getTickets(parameters) {
  const cached = getCachedReadResult_("tickets", parameters);
  if (cached) return cached;
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheet = spreadsheet.getSheetByName("Tickets");
  if (!sheet || sheet.getLastRow() < 2) return [];
  /*
   * Older ticket rows were created before Tickets stored an amount. Build a
   * Ticket_ID lookup from Repair_History so those records still display their
   * correct amount in the Incident Console.
   */
  const historyAmountByTicketId = {};
  const historyCancellationNoteByTicketId = {};
  const historySheet = spreadsheet.getSheetByName("Repair_History");
  const followupStatsByTicketId = getTicketFollowupStatsMap_(spreadsheet);
  // READ-ONLY FAST PATH:
  // Amount column formatting is handled by ITSMSetup.gs / write operations,
  // not every time Incident Console is opened.
  if (historySheet && historySheet.getLastRow() >= 2) {
    readSheetObjects_(historySheet).forEach(function (historyRecord) {
      const historyTicketId = String(historyRecord.Ticket_ID || "").trim();
      if (!historyTicketId) return;
      const historyAmount = parseRepairAmount_({
        amount: historyRecord.Amount,
        estimated_amount: historyRecord.Estimated_Amount
      });
      if (historyAmount.received) {
        historyAmountByTicketId[historyTicketId] = historyAmount.value;
      }
      const historyCancellationNote = String(
        historyRecord.Cancellation_Note ||
        historyRecord.CancellationNote ||
        historyRecord.Cancel_Note ||
        ""
      ).trim();
      if (historyCancellationNote) {
        historyCancellationNoteByTicketId[historyTicketId] =
          historyCancellationNote;
      }
    });
  }
  const result = readSheetObjects_(sheet).map(function (record) {
    const ticketId = String(record.ID || "").trim();
    const parsedAmount = parseRepairAmount_({
      amount: record.Amount,
      estimated_amount: record.Estimated_Amount
    });
    const resolvedAmount = parsedAmount.received
      ? parsedAmount.value
      : Number(historyAmountByTicketId[ticketId]) || 0;
    const followupStats = followupStatsByTicketId[ticketId] || {
      count: 0,
      userCount: 0,
      adminCount: 0,
      lastAt: "",
      lastSenderSide: "",
      lastSenderName: ""
    };
    return {
      id: ticketId,
      title: record.Title || "",
      priority: record.Priority || "",
      status: record.Status || "",
      asset: record.Asset || "",
      created: normalizeSheetDate_(record.Date),
      completed_at: normalizeSheetDate_(record.Completed_At),
      desc: record.Desc || "",
      description: record.Desc || "",
      requested_by: record.Requested_By || "",
      user_id: record.User_ID || "",
      role: record.Role || "",
      asset_category: record.Asset_Category || "",
      asset_name: record.Asset_Name || "",
      preferred_date: normalizeSheetDate_(record.Estimated_Date),
      preferredDate: normalizeSheetDate_(record.Estimated_Date),
      estimated_date: normalizeSheetDate_(record.Estimated_Date),
      estimatedDate: normalizeSheetDate_(record.Estimated_Date),
      preferred_time: normalizeRepairTime_(record.Estimated_Time),
      preferredTime: normalizeRepairTime_(record.Estimated_Time),
      estimated_time: normalizeRepairTime_(record.Estimated_Time),
      estimatedTime: normalizeRepairTime_(record.Estimated_Time),
      sla_target_minutes: Number(record.SLA_Target_Minutes || 0),
      sla_due_at: normalizeSheetDate_(record.SLA_Due_At),
      sla_tracked: String(record.SLA_Tracked || "").trim().toLowerCase() === "true",
      sla_status: normalizePCTStatus_(record.SLA_Status),
      sla_remaining_minutes: Number(record.SLA_Remaining_Minutes || 0),
      sla_compliant: String(record.SLA_Compliant || "").trim().toLowerCase() === "true",
      pct_target_minutes: Number(record.SLA_Target_Minutes || 0),
      pct_due_at: normalizeSheetDate_(record.SLA_Due_At),
      pct_tracked: String(record.SLA_Tracked || "").trim().toLowerCase() === "true",
      pct_status: normalizePCTStatus_(record.SLA_Status),
      pct_remaining_minutes: Number(record.SLA_Remaining_Minutes || 0),
      pct_compliant: String(record.SLA_Compliant || "").trim().toLowerCase() === "true",
      problem: String(record.Problem || "").trim(),
      repair_problem: String(record.Problem || "").trim(),
      problem_context: String(record.Problem_Context || "").trim(),
      context_of_problem: String(record.Problem_Context || "").trim(),
      is_other_asset:
        String(record.Is_Other_Asset || "").trim().toLowerCase() === "true" ||
        /^OTH-/i.test(String(record.Asset || "")),
      other_asset_id: String(record.Other_Asset_ID || "").trim(),
      amount: resolvedAmount,
      amount_source: parsedAmount.received
        ? parsedAmount.source
        : historyAmountByTicketId[ticketId]
          ? "Repair_History.Amount"
          : "missing",
      cancellation_note: String(
        record.Cancellation_Note ||
        record.CancellationNote ||
        record.Cancel_Note ||
        historyCancellationNoteByTicketId[ticketId] ||
        ""
      ).trim(),
      cancellation_at: normalizeSheetDate_(record.Cancellation_At),
      cancelled_by: String(record.Cancelled_By || "").trim(),
      followup_count: Number(followupStats.count || 0),
      user_followup_count: Number(followupStats.userCount || 0),
      admin_followup_count: Number(followupStats.adminCount || 0),
      last_followup_at: followupStats.lastAt || "",
      last_followup_sender_side: followupStats.lastSenderSide || "",
      last_followup_sender_name: followupStats.lastSenderName || ""
    };
  }).reverse();
  putCachedReadResult_("tickets", result);
  return result;
}
/*
 * Run this function once from the Apps Script editor if you also want the
 * recovered historical amounts physically written into the Tickets sheet.
 */
function syncTicketAmountsFromRepairHistory() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const ticketSheet = getOrCreateSheetWithHeaders_(
    spreadsheet,
    "Tickets",
    ITSM_TICKET_HEADERS
  );
  const historySheet = spreadsheet.getSheetByName("Repair_History");
  formatAllRepairAmountColumns_(ticketSheet, historySheet);
  if (!historySheet || historySheet.getLastRow() < 2) {
    return { success: true, updated: 0, message: "No Repair_History records found." };
  }
  const historyAmounts = {};
  readSheetObjects_(historySheet).forEach(function (record) {
    const ticketId = String(record.Ticket_ID || "").trim();
    const parsed = parseRepairAmount_({
      amount: record.Amount,
      estimated_amount: record.Estimated_Amount
    });
    if (ticketId && parsed.received) historyAmounts[ticketId] = parsed.value;
  });
  const headerMap = getHeaderMap_(ticketSheet);
  const idColumn = headerMap.ID;
  const amountColumn = headerMap.Amount;
  const estimatedAmountColumn = headerMap.Estimated_Amount;
  let updated = 0;
  if (!idColumn || !amountColumn || !estimatedAmountColumn) {
    throw new Error("Tickets amount headers could not be prepared.");
  }
  if (ticketSheet.getLastRow() >= 2) {
    const ticketIds = ticketSheet
      .getRange(2, idColumn, ticketSheet.getLastRow() - 1, 1)
      .getDisplayValues();
    ticketIds.forEach(function (row, index) {
      const ticketId = String(row[0] || "").trim();
      const amount = historyAmounts[ticketId];
      if (!amount) return;
      const rowNumber = index + 2;
      ticketSheet.getRange(rowNumber, amountColumn).setValue(amount);
      ticketSheet.getRange(rowNumber, estimatedAmountColumn).setValue(amount);
      updated += 1;
    });
  }
  SpreadsheetApp.flush();
  return {
    success: true,
    updated: updated,
    message: updated + " ticket amount(s) synchronized from Repair_History."
  };
}
/*
 * Selects the first valid positive repair amount from supported field names.
 * Date objects and date-like strings are rejected so acquisition dates or
 * timestamps can never be returned as peso amounts.
 */
function parseRepairAmount_(record) {
  const source = record || {};
  const candidates = [
    { name: "amount", value: source.amount },
    { name: "Amount", value: source.Amount },
    { name: "estimated_amount", value: source.estimated_amount },
    { name: "Estimated_Amount", value: source.Estimated_Amount },
    { name: "estimatedAmount", value: source.estimatedAmount },
    { name: "repair_amount", value: source.repair_amount },
    { name: "repairAmount", value: source.repairAmount }
  ];
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    const raw = candidate.value;
    if (raw === undefined || raw === null || raw === "") {
      continue;
    }
    /*
     * Google Sheets returns a numeric cell as Date when that column was
     * accidentally formatted as Date/Time. Convert it back to the Sheets
     * serial number (1899-12-30 epoch) before validating the peso amount.
     */
    if (raw instanceof Date) {
      const sheetSerial = (
        raw.getTime() - Date.UTC(1899, 11, 30)
      ) / 86400000;
      if (
        isFinite(sheetSerial) &&
        sheetSerial > 0 &&
        sheetSerial < 100000000000
      ) {
        return {
          received: true,
          value: Math.round(sheetSerial * 100) / 100,
          source: candidate.name + " (recovered from date format)"
        };
      }
      continue;
    }
    const text = String(raw)
      .replace(/₱/g, "")
      .replace(/PHP/gi, "")
      .replace(/,/g, "")
      .trim();
    if (!text || /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(text)) continue;
    const value = Number(text);
    if (!isFinite(value) || value <= 0 || value >= 100000000000) continue;
    return {
      received: true,
      value: value,
      source: candidate.name
    };
  }
  return {
    received: false,
    value: 0,
    source: "none"
  };
}
function getRepairHistory(parameters) {
  const cached = getCachedReadResult_("repair_history", parameters);
  if (cached) return cached;
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheet = spreadsheet.getSheetByName("Repair_History");
  if (!sheet || sheet.getLastRow() < 2) return [];
  // READ-ONLY FAST PATH:
  // Amount formatting belongs to ITSMSetup.gs / write operations.
  const result = readSheetObjects_(sheet).map(function (record) {
    const parsedAmount = parseRepairAmount_({
      amount: record.Amount,
      estimated_amount: record.Estimated_Amount
    });
    return {
      ticket_id: record.Ticket_ID || "",
      asset_id: record.Asset_ID || "",
      date: normalizeSheetDate_(record.Date),
      completed_at: normalizeSheetDate_(record.Completed_At),
      nature: record.Nature_of_Repair || "",
      amount: parsedAmount.received ? parsedAmount.value : 0,
      status: record.Status || "Pending Inspection",
      requested_by: record.Requested_By || "",
      asset_category: record.Asset_Category || "",
      asset_name: record.Asset_Name || "",
      priority: record.Priority || "",
      sla_target_minutes: Number(record.SLA_Target_Minutes || 0),
      sla_due_at: normalizeSheetDate_(record.SLA_Due_At),
      sla_tracked: String(record.SLA_Tracked || "").trim().toLowerCase() === "true",
      sla_status: normalizePCTStatus_(record.SLA_Status),
      sla_remaining_minutes: Number(record.SLA_Remaining_Minutes || 0),
      sla_compliant: String(record.SLA_Compliant || "").trim().toLowerCase() === "true",
      pct_target_minutes: Number(record.SLA_Target_Minutes || 0),
      pct_due_at: normalizeSheetDate_(record.SLA_Due_At),
      pct_tracked: String(record.SLA_Tracked || "").trim().toLowerCase() === "true",
      pct_status: normalizePCTStatus_(record.SLA_Status),
      pct_remaining_minutes: Number(record.SLA_Remaining_Minutes || 0),
      pct_compliant: String(record.SLA_Compliant || "").trim().toLowerCase() === "true",
      cancellation_note: record.Cancellation_Note || ""
    };
  }).reverse();
  putCachedReadResult_("repair_history", result);
  return result;
}
function updateTicketAmount(payload) {
  const request = payload || {};
  const ticketId = String(
    request.id || request.ticket_id || request.ticketId || ""
  ).trim();
  const rawAmount =
    request.amount !== undefined && request.amount !== null
      ? request.amount
      : request.estimated_amount;
  const amountText = String(rawAmount === undefined || rawAmount === null ? "" : rawAmount)
    .replace(/₱/g, "")
    .replace(/PHP/gi, "")
    .replace(/,/g, "")
    .trim();
  const amount = Number(amountText);
  if (!ticketId) {
    return { success: false, message: "Ticket ID is required." };
  }
  if (!amountText || !isFinite(amount) || amount < 0 || amount >= 100000000000) {
    return { success: false, message: "Repair amount must be a valid non-negative number." };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) return { success: false, message: "The repair database is busy. Please try again." };
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const ticketSheet = getOrCreateSheetWithHeaders_(spreadsheet, "Tickets", ITSM_TICKET_HEADERS);
    const historySheet = getOrCreateSheetWithHeaders_(spreadsheet, "Repair_History", ITSM_REPAIR_HISTORY_HEADERS);
    formatAllRepairAmountColumns_(ticketSheet, historySheet);
    const ticket = getTicketRowById_(ticketSheet, ticketId, "ID");
    const history = getTicketRowById_(historySheet, ticketId, "Ticket_ID");
    if (!ticket && !history) return { success: false, message: "Ticket was not found: " + ticketId };

    const oldAmount = parseRepairAmount_((ticket || history).record).value;
    const domains = ["tickets", "repair_history", "dashboard"];
    const edits = collectRepairCellEdits_(ticket, { Amount: amount, Estimated_Amount: amount })
      .concat(collectRepairCellEdits_(history, { Amount: amount }));
    const write = commitRepairCellEdits_(edits);
    if (!write.success) {
      invalidateReadCachesForDomains_(domains);
      return { success: false, message: write.restored
        ? "Amount could not be saved. The previous amounts were restored."
        : "Repair amount could not be confirmed. Refresh the request before retrying." };
    }

    let realtime;
    try {
      realtime = bumpRealtimeRevisions_(domains, {
        lockAlreadyHeld: true,
        action: "ticket.amount.updated",
        recordId: ticketId,
        actor: String(request.updated_by || request.saved_by || ""),
        actorRole: String(request.role || request.saved_by_role || "")
      });
    } catch (error) {
      console.warn("Repair amount saved, but the realtime refresh could not be published:", error);
    }
    if (oldAmount !== amount) {
      const amountActor = auditActorFrom_(request);
      auditSafeWrite_({
        actorContext: request, user: amountActor.user, role: amountActor.role, userId: amountActor.userId,
        module: "Incident Console", category: "Repair Request", action: "Updated Repair Amount",
        eventCode: "repair.amount.updated", recordId: ticketId, fieldPath: "estimated_amount",
        oldValue: auditFormatMoney_(oldAmount), newValue: auditFormatMoney_(amount),
        details: "Changed estimated repair amount of " + ticketId + " from " + auditFormatMoney_(oldAmount) + " to " + auditFormatMoney_(amount) + ".",
        source: amountActor.source, severity: "Info"
      });
    }
    return {
      success: true,
      ticket_id: ticketId,
      amount: amount,
      estimated_amount: amount,
      realtime: realtime,
      message: "Repair amount updated successfully."
    };
  } finally {
    lock.releaseLock();
  }
}
function updateTicketPriority(payload) {
  const request = payload || {};
  const ticketId = String(
    request.id || request.ticket_id || request.ticketId || ""
  ).trim();
  let newPriority = String(
    request.priority || request.newPriority || request.new_priority || ""
  ).trim();
  if (newPriority === "Normal") newPriority = "Medium";
  const allowedPriorities = [
    "Critical",
    "High",
    "Medium",
    "Low"
  ];
  if (!ticketId) {
    return { success: false, message: "Ticket ID is required." };
  }
  if (allowedPriorities.indexOf(newPriority) === -1) {
    return {
      success: false,
      message: "Priority must be Critical, High, Medium, or Low."
    };
  }
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const ticketSheet = getOrCreateSheetWithHeaders_(
    spreadsheet,
    "Tickets",
    ITSM_TICKET_HEADERS
  );
  const historySheet = getOrCreateSheetWithHeaders_(
    spreadsheet,
    "Repair_History",
    ITSM_REPAIR_HISTORY_HEADERS
  );
  const priorityBeforeRecord = auditGetTicketSnapshot_(ticketSheet, ticketId);
  const oldPriority = String(priorityBeforeRecord.Priority || "").trim();
  const ticketUpdated = updateSheetFieldById_(
    ticketSheet,
    "ID",
    ticketId,
    "Priority",
    newPriority
  );
  const historyUpdated = updateSheetFieldById_(
    historySheet,
    "Ticket_ID",
    ticketId,
    "Priority",
    newPriority
  );
  let slaTargetMinutes = 0;
  let slaDueAt = "";
  if (ticketUpdated) {
    const ticketRecord = getTicketRecordById_(ticketSheet, ticketId) || {};
    const createdAt = ticketRecord.Date || new Date().toISOString();
    const sla = buildSlaForTicket_(newPriority, createdAt);
    slaTargetMinutes = sla.targetMinutes;
    slaDueAt = sla.dueAt;
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Target_Minutes", sla.targetMinutes);
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Due_At", sla.dueAt);
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Tracked", "TRUE");
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Status", "Within PCT");
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Remaining_Minutes", sla.targetMinutes);
    updateSheetFieldById_(ticketSheet, "ID", ticketId, "SLA_Compliant", "");
    if (historyUpdated) {
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Target_Minutes", sla.targetMinutes);
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Due_At", sla.dueAt);
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Tracked", "TRUE");
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Status", "Within PCT");
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Remaining_Minutes", sla.targetMinutes);
      updateSheetFieldById_(historySheet, "Ticket_ID", ticketId, "SLA_Compliant", "");
    }
  }
  if (!ticketUpdated && !historyUpdated) {
    return { success: false, message: "Ticket was not found: " + ticketId };
  }
  SpreadsheetApp.flush();
  const realtime = bumpRealtimeRevisions_(
    ["tickets", "repair_history", "dashboard"],
    {
      action: "ticket.priority.updated",
      recordId: ticketId,
      actor: String(request.updated_by || request.saved_by || ""),
      actorRole: String(request.role || request.saved_by_role || "")
    }
  );
  if (oldPriority !== newPriority) {
    const priorityActor = auditActorFrom_(request);
    auditSafeWrite_({
      actorContext: request, user: priorityActor.user, role: priorityActor.role, userId: priorityActor.userId,
      module: "Incident Console", category: "Repair Request", action: "Updated Priority",
      eventCode: "repair.priority.updated", recordId: ticketId, fieldPath: "priority",
      oldValue: oldPriority || "blank", newValue: newPriority,
      details: "Changed priority of " + ticketId + " from " + (oldPriority || "blank") + " to " + newPriority + ".",
      source: priorityActor.source, severity: ["Critical", "High"].indexOf(newPriority) !== -1 ? "Warning" : "Info"
    });
  }
  return {
    success: true,
    ticket_id: ticketId,
    priority: newPriority,
    sla_target_minutes: slaTargetMinutes,
    sla_due_at: slaDueAt,
    sla_tracked: true,
    pct_target_minutes: slaTargetMinutes,
    pct_due_at: slaDueAt,
    pct_tracked: true,
    pct_status: "Within PCT",
    realtime: realtime,
    message: "Ticket priority updated successfully."
  };
}
function collectRepairCellEdits_(row, updates) {
  if (!row) return [];
  const formulas = row.rowRange.getFormulas()[0];
  const edits = [];
  for (const [field, value] of Object.entries(updates)) {
    const column = row.headers.indexOf(field) + 1;
    if (!column) throw new Error("Repair database header missing: " + field);
    const previousValue = row.record[field] ?? "";
    if (previousValue === value) continue;
    edits.push({
      cell: row.sheet.getRange(row.rowNumber, column),
      before: formulas[column - 1] || asSpreadsheetText_(previousValue),
      after: asSpreadsheetText_(value)
    });
  }
  return edits;
}

function commitRepairCellEdits_(edits) {
  const attempted = [];
  try {
    for (const edit of edits) {
      attempted.push(edit);
      edit.cell.setValue(edit.after);
    }
    SpreadsheetApp.flush();
    return { success: true };
  } catch (error) {
    console.warn("Repair write failed:", error);
    let restored = true;
    for (const edit of attempted.reverse()) {
      try {
        edit.cell.setValue(edit.before);
      } catch (rollbackError) {
        restored = false;
        console.error("Repair rollback could not restore a cell:", rollbackError);
      }
    }
    try {
      SpreadsheetApp.flush();
    } catch (rollbackError) {
      restored = false;
      console.error("Repair rollback could not be confirmed:", rollbackError);
    }
    return { success: false, restored: restored };
  }
}

function updateTicketStatus(payload) {
  const request = payload || {};
  const ticketId = String(
    request.id || request.ticket_id || request.ticketId || ""
  ).trim();
  const newStatus = String(
    request.status || request.newStatus || request.new_status || ""
  ).trim();
  const allowedStatuses = [
    "Pending Inspection",
    "In Progress",
    "Resolved",
    "Closed",
    "Cancelled"
  ];
  const requestedNote = newStatus === "Cancelled"
    ? String(
      request.cancellation_note ||
      request.cancellationNote ||
      request.note ||
      ""
    ).trim().slice(0, 1000)
    : "";
  if (!ticketId) {
    return { success: false, message: "Ticket ID is required." };
  }
  if (allowedStatuses.indexOf(newStatus) === -1) {
    return { success: false, message: "Invalid ticket status." };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) return { success: false, message: "The repair database is busy. Please try again." };
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const ticketSheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      "Tickets",
      ITSM_TICKET_HEADERS
    );
    const historySheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      "Repair_History",
      ITSM_REPAIR_HISTORY_HEADERS
    );
    const ticket = getTicketRowById_(ticketSheet, ticketId, "ID");
    const history = getTicketRowById_(historySheet, ticketId, "Ticket_ID");
    if (!ticket && !history) return { success: false, message: "Ticket was not found: " + ticketId };

    const before = (ticket || history).record;
    const oldStatus = String(before.Status || "").trim();
    const now = new Date();
    const cancelled = newStatus === "Cancelled";
    const alreadyCancelled = cancelled && oldStatus === newStatus;
    const cancellationNote = cancelled
      ? (alreadyCancelled ? String(before.Cancellation_Note || "") : requestedNote)
      : "";
    const cancellationAt = cancelled ? (alreadyCancelled ? before.Cancellation_At || "" : now.toISOString()) : "";
    const cancelledBy = cancelled
      ? (alreadyCancelled ? String(before.Cancelled_By || "") : String(request.updated_by || request.saved_by || ""))
      : "";
    const completed = ["Resolved", "Closed"].includes(newStatus);
    const wasCompleted = ["Resolved", "Closed"].includes(oldStatus);
    const completedAt = completed
      ? (wasCompleted ? normalizeSheetDate_(before.Completed_At || history?.record.Completed_At) : now.toISOString())
      : "";
    const fields = { Status: newStatus, Cancellation_Note: cancellationNote, Cancellation_At: cancellationAt,
      Cancelled_By: cancelledBy, Completed_At: completedAt };
    const ticketFields = { ...fields };
    const historyFields = { ...fields };

    if (ticket && completed) {
      const dueAt = before.SLA_Due_At ? new Date(before.SLA_Due_At).getTime() : NaN;
      if (isFinite(dueAt)) {
        const compliant = dueAt >= now.getTime();
        const remaining = Math.ceil((dueAt - now.getTime()) / 60000);
        const pct = oldStatus === newStatus ? {
          SLA_Status: before.SLA_Status || "",
          SLA_Remaining_Minutes: before.SLA_Remaining_Minutes ?? "",
          SLA_Compliant: before.SLA_Compliant ?? ""
        } : {
          SLA_Status: compliant ? "Met PCT" : "Breached",
          SLA_Remaining_Minutes: remaining,
          SLA_Compliant: compliant ? "TRUE" : "FALSE"
        };
        Object.assign(ticketFields, pct);
        Object.assign(historyFields, {
          SLA_Target_Minutes: Number(before.SLA_Target_Minutes || 0),
          SLA_Due_At: before.SLA_Due_At,
          SLA_Tracked: String(before.SLA_Tracked || "TRUE"),
          ...pct
        });
      }
    }

    const edits = collectRepairCellEdits_(ticket, ticketFields)
      .concat(collectRepairCellEdits_(history, historyFields));
    if (!edits.length) {
      return { success: true, ticket_id: ticketId, status: newStatus, cancellation_note: cancellationNote,
        cancellation_at: normalizeSheetDate_(cancellationAt), cancelled_by: cancelledBy, completed_at: completedAt, unchanged: true };
    }

    const domains = ["tickets", "repair_history", "dashboard"];
    const write = commitRepairCellEdits_(edits);
    if (!write.success) {
      invalidateFollowupCaches_(ticketId);
      invalidateReadCachesForDomains_(domains);
      return { success: false, message: write.restored
        ? "Status could not be saved. The previous repair records were restored."
        : "Repair status could not be confirmed. Refresh the request and try again." };
    }

    invalidateFollowupCaches_(ticketId);
    let realtime;
    try {
      realtime = bumpRealtimeRevisions_(domains, {
        lockAlreadyHeld: true,
        action: cancelled ? "ticket.cancelled" : "ticket.status.updated",
        recordId: ticketId,
        actor: String(request.updated_by || request.saved_by || ""),
        actorRole: String(request.role || request.saved_by_role || "")
      });
    } catch (error) {
      console.warn("Repair status saved, but the realtime refresh could not be published:", error);
    }
    if (oldStatus !== newStatus) {
      const statusActor = auditActorFrom_(request);
      const statusEventCode = newStatus === "Cancelled"
        ? "repair.cancelled"
        : newStatus === "Resolved"
          ? "repair.resolved"
          : newStatus === "Closed"
            ? "repair.closed"
            : (oldStatus === "Closed" || oldStatus === "Resolved") && newStatus === "Pending Inspection"
              ? "repair.reopened"
              : "repair.status.updated";
      const statusAction = newStatus === "Cancelled" ? "Cancelled Request"
        : newStatus === "Resolved" ? "Resolved Request"
        : newStatus === "Closed" ? "Closed Request"
        : statusEventCode === "repair.reopened" ? "Reopened Request"
        : "Updated Status";
      auditSafeWrite_({
        actorContext: request, user: statusActor.user, role: statusActor.role, userId: statusActor.userId,
        module: "Incident Console", category: "Repair Request", action: statusAction,
        eventCode: statusEventCode, recordId: ticketId, fieldPath: "status",
        oldValue: oldStatus || "blank", newValue: newStatus,
        details: (newStatus === "Cancelled"
          ? "Cancelled " + ticketId + (cancellationNote ? ". Reason: " + cancellationNote : ".")
          : "Changed " + ticketId + " status from " + (oldStatus || "blank") + " to " + newStatus + "."),
        source: statusActor.source, severity: newStatus === "Cancelled" ? "Warning" : (newStatus === "Resolved" || newStatus === "Closed" ? "Success" : "Info"),
        metadata: newStatus === "Cancelled" ? { cancellationNote: cancellationNote, cancellationAt: cancellationAt, cancelledBy: cancelledBy } : {}
      });
    }
    return {
      success: true,
      ticket_id: ticketId,
      status: newStatus,
      completed_at: completedAt,
      cancellation_note: cancellationNote,
      cancellation_at: normalizeSheetDate_(cancellationAt),
      cancelled_by: cancelledBy,
      realtime: realtime
    };
  } finally {
    lock.releaseLock();
  }
}
/*
 * Permanently deletes one repair record and its related ticket/follow-up data.
 * This destructive action is restricted to Admin / IT Focal.
 */
function deleteRowsByExactId_(sheet, idHeader, recordId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;

  const target = String(recordId || "").trim();
  if (!target) return 0;

  const headerMap = getHeaderMap_(sheet);
  const idColumn = headerMap[idHeader];
  if (!idColumn) return 0;

  const rowCount = sheet.getLastRow() - 1;
  const ids = sheet
    .getRange(2, idColumn, rowCount, 1)
    .getDisplayValues();

  const rowsToDelete = [];
  for (let index = 0; index < ids.length; index += 1) {
    if (String(ids[index][0] || "").trim() === target) {
      rowsToDelete.push(index + 2);
    }
  }

  // Delete bottom-up so row numbers remain valid.
  for (let index = rowsToDelete.length - 1; index >= 0; index -= 1) {
    sheet.deleteRow(rowsToDelete[index]);
  }

  return rowsToDelete.length;
}

function updateTicketCancellationNote(payload) {
  const request = payload || {};
  const ticketId = String(request.ticket_id || request.ticketId || request.id || "").trim();
  if (!ticketId) return { success: false, message: "Ticket ID is required." };
  if (typeof request.cancellation_note !== "string") {
    return { success: false, message: "A cancellation note is required." };
  }
  const note = request.cancellation_note.trim();
  if (note.length > 1000) return { success: false, message: "Cancellation notes are limited to 1,000 characters." };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) return { success: false, message: "The repair database is busy. Please try again." };
  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const sources = [["Tickets", "ID"], ["Repair_History", "Ticket_ID"]];
    const entries = sources.map(function (source) {
      const [name, idHeader] = source;
      const sheet = spreadsheet.getSheetByName(name);
      return { name, sheet, idHeader, record: getTicketRecordById_(sheet, ticketId, idHeader) };
    }).filter(function (entry) { return entry.record; });
    if (!entries.length) return { success: false, message: "Repair request was not found." };
    if (entries.some(function (entry) { return String(entry.record.Status || "").trim() !== "Cancelled"; })) {
      return { success: false, message: "Refresh Repair History. The note can be edited while the ticket is cancelled." };
    }

    const previous = String(entries[0].record.Cancellation_Note || "");
    const changed = entries.filter(function (entry) { return String(entry.record.Cancellation_Note || "") !== note; });
    if (!changed.length) return { success: true, ticket_id: ticketId, cancellation_note: note, unchanged: true };
    changed.forEach(function (entry) {
      if (!Object.prototype.hasOwnProperty.call(entry.record, "Cancellation_Note")) {
        getOrCreateSheetWithHeaders_(spreadsheet, entry.name, ["Cancellation_Note"]);
      }
    });
    const domains = ["tickets", "repair_history", "dashboard"];
    function writeNote(entry, value) {
      const text = /^[=\x27]/.test(value) ? "'" + value : value;
      if (!updateSheetFieldById_(entry.sheet, entry.idHeader, ticketId, "Cancellation_Note", text)) {
        throw new Error("Cancellation note could not be updated in " + entry.name + ".");
      }
    }
    const written = [];
    try {
      for (const entry of changed) {
        written.push(entry);
        writeNote(entry, note);
      }
      SpreadsheetApp.flush();
    } catch (error) {
      try {
        written.forEach(function (entry) { writeNote(entry, String(entry.record.Cancellation_Note || "")); });
        SpreadsheetApp.flush();
      } catch (rollbackError) {
        console.error("Cancellation note rollback failed:", rollbackError);
        throw new Error("Refresh Repair History and try saving the cancellation note again.");
      } finally {
        invalidateReadCachesForDomains_(domains);
      }
      throw error;
    } finally {
      invalidateFollowupCaches_(ticketId);
    }
    const actor = auditActorFrom_(request);
    let realtime;
    try {
      realtime = bumpRealtimeRevisions_(domains, {
        lockAlreadyHeld: true, action: "ticket.cancellation_note.updated", recordId: ticketId,
        actor: actor.user, actorRole: actor.role
      });
    } catch (error) {
      console.warn("Cancellation note saved, but the realtime refresh could not be published:", error);
    }
    auditSafeWrite_({
      user: actor.user, role: actor.role, userId: actor.userId,
      module: "Repair History", category: "Repair Request", action: "Updated Cancellation Note",
      eventCode: "repair.cancellation_note.updated", recordId: ticketId, fieldPath: "cancellation_note",
      details: "Updated the cancellation note for " + ticketId + ".", source: actor.source,
      metadata: { previousCancellationNote: previous, cancellationNote: note }
    });
    return { success: true, ticket_id: ticketId, cancellation_note: note, realtime: realtime };
  } finally {
    lock.releaseLock();
  }
}
function permanentlyDeleteRepairRecord(payload, verifiedActor) {
  const request = payload || {};
  const ticketId = String(
    request.ticket_id ||
    request.ticketId ||
    request.id ||
    ""
  ).trim();

  if (!ticketId) {
    return {
      success: false,
      message: "Ticket ID is required."
    };
  }

  const username = String(request.username || "").trim().toLowerCase();
  const account = getLoginAccount_(username);
  const actor = account?.user;
  const role = String(actor?.role || "").trim().toLowerCase();
  if (!account || (verifiedActor && actor.userId !== verifiedActor.userId) ||
      !["admin", "it focal", "administrator"].includes(role) ||
      !verifyItsmPassword_(account, request.password)) {
    return {
      success: false,
      message: "Valid Admin / IT Focal credentials are required to permanently delete a repair record."
    };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
    const ticketSheet = spreadsheet.getSheetByName("Tickets");
    const historySheet = spreadsheet.getSheetByName("Repair_History");
    const followupSheet = spreadsheet.getSheetByName(ITSM_TICKET_FOLLOWUP_SHEET);
    const deletedRepairSnapshot = auditGetTicketSnapshot_(ticketSheet, ticketId);

    const deletedHistory = deleteRowsByExactId_(
      historySheet,
      "Ticket_ID",
      ticketId
    );
    const deletedTickets = deleteRowsByExactId_(
      ticketSheet,
      "ID",
      ticketId
    );
    const deletedFollowups = deleteRowsByExactId_(
      followupSheet,
      "Ticket_ID",
      ticketId
    );

    const totalDeleted =
      deletedHistory +
      deletedTickets +
      deletedFollowups;

    if (!totalDeleted) {
      return {
        success: false,
        message: "Repair record was not found: " + ticketId
      };
    }

    SpreadsheetApp.flush();

    invalidateFollowupCaches_(ticketId);
    invalidateReadCachesForDomains_([
      "tickets",
      "repair_history",
      "dashboard"
    ]);

    const realtime = bumpRealtimeRevisions_(
      ["tickets", "repair_history", "dashboard"],
      {
        lockAlreadyHeld: true,
        action: "repair.permanently_deleted",
        recordId: ticketId,
        actor: actor.name,
        actorRole: actor.role
      }
    );
    auditSafeWrite_({
      user: actor.name, role: actor.role, userId: actor.userId,
      module: "Incident Console", category: "Repair Request", action: "Permanently Deleted Repair Record",
      eventCode: "repair.permanently_deleted", recordId: ticketId,
      oldValue: "Repair record existed", newValue: "Deleted",
      details: "Permanently deleted repair record " + ticketId + ", including " + deletedTickets + " ticket row(s), " + deletedHistory + " repair-history row(s), and " + deletedFollowups + " follow-up row(s).",
      source: "Admin", severity: "Critical",
      metadata: { deleted: { tickets: deletedTickets, repairHistory: deletedHistory, followups: deletedFollowups }, snapshot: deletedRepairSnapshot }
    });

    const remainingTicket = ticketSheet
      ? getTicketRecordById_(ticketSheet, ticketId)
      : null;

    let remainingHistory = false;
    if (historySheet && historySheet.getLastRow() >= 2) {
      const historyMap = getHeaderMap_(historySheet);
      const historyIdColumn = historyMap.Ticket_ID;
      if (historyIdColumn) {
        const match = historySheet
          .getRange(
            2,
            historyIdColumn,
            historySheet.getLastRow() - 1,
            1
          )
          .createTextFinder(ticketId)
          .matchEntireCell(true)
          .findNext();
        remainingHistory = !!match;
      }
    }

    if (remainingTicket || remainingHistory) {
      return {
        success: false,
        message: "Permanent delete verification failed for " + ticketId
      };
    }

    return {
      success: true,
      ticket_id: ticketId,
      deleted: {
        tickets: deletedTickets,
        repair_history: deletedHistory,
        followups: deletedFollowups,
        total: totalDeleted
      },
      message: "Repair record permanently deleted.",
      realtime: realtime
    };
  } catch (error) {
    return {
      success: false,
      message: "Permanent repair record deletion failed: " + error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}

function buildITSMSlaSummary_(tickets, now = Date.now()) {
  let tracked = 0;
  let compliant = 0;
  let breached = 0;
  let atRisk = 0;
  for (const ticket of tickets) {
    const status = String(ticket.status || "").trim().toLowerCase();
    if (status === "cancelled") continue;
    const completed = status === "resolved" || status === "closed";
    const target = Number(ticket.pct_target_minutes || ticket.sla_target_minutes) ||
      getSlaTargetMinutesByPriority_(ticket.priority);
    const due = ticket.pct_due_at || ticket.sla_due_at;
    let dueMs = due ? new Date(due).getTime() : NaN;
    if (!due && !completed && ticket.created) {
      dueMs = new Date(ticket.created).getTime() + target * 60000;
    }
    if (!Number.isFinite(dueMs)) continue;
    tracked++;
    if (completed) {
      const outcome = normalizePCTStatus_(ticket.pct_status || ticket.sla_status);
      const savedCompliance = String(ticket.pct_compliant ?? ticket.sla_compliant).toLowerCase() === "true";
      if (outcome ? ["Met PCT", "Within PCT", "At Risk"].includes(outcome) : savedCompliance) compliant++;
      continue;
    }
    const remaining = Math.ceil((dueMs - now) / 60000);
    if (remaining <= 0) breached++;
    else {
      compliant++;
      if (remaining <= Math.ceil(target * 0.25)) atRisk++;
    }
  }
  return {
    sla_compliance: tracked ? Math.round(compliant / tracked * 10000) / 100 : null,
    sla_total: tracked,
    sla_compliant: compliant,
    sla_breached: breached,
    sla_at_risk: atRisk,
    sla_not_tracked: tickets.length - tracked
  };
}

function getDashboardMetrics(parameters) {
  const childParameters = shouldBypassReadCache_(parameters) ? { fresh: "true" } : {};
  const tickets = getTickets(childParameters);
  const assetResult = getAssets(childParameters);
  return {
    success: true,
    open_tickets: tickets.filter(function (ticket) {
      const status = String(ticket.status || "").trim().toLowerCase();
      return !["resolved", "closed", "cancelled"].includes(status);
    }).length,
    pending_repairs: tickets.filter(function (ticket) {
      return String(ticket.status || "").trim().toLowerCase() === "pending inspection";
    }).length,
    ...buildITSMSlaSummary_(tickets),
    total_assets: assetResult && assetResult.success
      ? assetResult.total
      : 0
  };
}
/* ================================================================
 * MAINTENANCE DATABASE
 * ================================================================ */
function submitMaintenanceLog(payload) {
  const request = payload || {};
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const headers = [
    "Timestamp",
    "User",
    "Role",
    "Asset_ID",
    "Tasks",
    "Remarks"
  ];
  const sheet = getOrCreateSheetWithHeaders_(
    spreadsheet,
    "Maintenance_Logs",
    headers
  );
  appendMappedRow_(sheet, {
    Timestamp: new Date().toISOString(),
    User: request.user || "",
    Role: request.role || "",
    Asset_ID: request.asset_id || "General",
    Tasks: request.tasks || "",
    Remarks: request.remarks || ""
  });
  SpreadsheetApp.flush();
  const realtime = bumpRealtimeRevisions_(
    ["maintenance", "dashboard"],
    {
      action: "maintenance.log.created",
      recordId: String(request.asset_id || "General"),
      actor: String(request.user || ""),
      actorRole: String(request.role || "")
    }
  );
  const maintenanceLogActor = auditActorFrom_(request);
  auditSafeWrite_({
    actorContext: request, user: maintenanceLogActor.user, role: maintenanceLogActor.role, userId: maintenanceLogActor.userId,
    module: "Maintenance Log", category: "Maintenance", action: "Created Maintenance Log",
    eventCode: "maintenance.log.created", recordId: String(request.asset_id || "General"),
    newValue: String(request.tasks || ""),
    details: "Logged maintenance completion" + (request.tasks ? " for “" + request.tasks + "”" : "") + ".",
    source: maintenanceLogActor.source, severity: "Success", metadata: { remarks: request.remarks || "" }
  });
  return {
    success: true,
    message: "Maintenance log saved.",
    realtime: realtime
  };
}
function saveWeeklyMonitoring(payload, verifiedActor) {
  const request = payload || {};
  const wrapper = request.formData && typeof request.formData === "object"
    ? request.formData
    : {};
  const nestedPayload = wrapper.formData && typeof wrapper.formData === "object"
    ? wrapper.formData
    : wrapper;
  const data = nestedPayload.data && typeof nestedPayload.data === "object"
    ? nestedPayload.data
    : nestedPayload;
  const recordId = String(
    request.recordId || nestedPayload.recordId || ""
  ).trim();
  const recordParts = recordId.split(":");
  const inferredPeriod = recordParts.length >= 3
    ? recordParts.slice(2).join(":")
    : "";
  const period = String(
    nestedPayload.period ||
    data.weekDate ||
    data.date ||
    data.year ||
    inferredPeriod ||
    new Date().toISOString().slice(0, 10)
  ).trim();
  // Compatibility endpoint only. Older frontend calls are routed into the
  // dedicated IT_Weekly_Monitoring worksheet through saveMaintenanceForm().
  const form = {
    recordId: recordId || ["weekly_monitoring", "shared", period].join(":"),
    form_type: "weekly_monitoring",
    form_name: ITSM_MAINTENANCE_FORM_NAMES.weekly_monitoring,
    role: nestedPayload.role || request.role || "shared",
    saved_by: request.saved_by || nestedPayload.saved_by || "",
    saved_by_role: request.saved_by_role || nestedPayload.saved_by_role || "",
    actor_user_id: request.actor_user_id || "",
    period: period,
    data: data
  };
  if (verifiedActor && !isAuthorizedItsmAction_("saveMaintenanceForm", form, verifiedActor)) {
    return { success: false, code: "forbidden", message: "Your account is not authorized for this action." };
  }
  return saveMaintenanceForm(form);
}
function getWeeklyMonitoring(parameters) {
  const recordId = String(parameters && parameters.recordId || "").trim();
  if (!recordId) {
    return { success: false, message: "Maintenance record ID is required." };
  }
  const result = getMaintenanceForm({
    recordId: recordId,
    formType: "weekly_monitoring",
    role: "shared"
  });
  if (!result.success) return result;
  return {
    success: true,
    formData: result.found ? result.data : null,
    lastUpdated: result.lastUpdated || "",
    sourceSheet: getMaintenanceSheetNameForFormType_("weekly_monitoring")
  };
}

function getMaintenanceSheetNameForFormType_(formType) {
  const key = String(formType || "").trim();
  return String(ITSM_MAINTENANCE_FORM_SHEETS[key] || "").trim();
}
function requireMaintenanceSheetNameForFormType_(formType) {
  const sheetName = getMaintenanceSheetNameForFormType_(formType);
  if (!sheetName) {
    throw new Error("No dedicated maintenance worksheet is configured for form type: " + String(formType || ""));
  }
  return sheetName;
}
function getOrCreateMaintenanceSheetForFormType_(spreadsheet, formType) {
  const ss = spreadsheet || SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheetName = requireMaintenanceSheetNameForFormType_(formType);
  const sheet = getOrCreateSheetWithHeaders_(
    ss,
    sheetName,
    getMaintenanceFormHeaders_()
  );
  if (sheet.getLastRow() <= 1) {
    formatMaintenanceFormSheet_(sheet);
  }
  return sheet;
}
function getExistingMaintenanceSheetForFormType_(spreadsheet, formType) {
  const ss = spreadsheet || SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheetName = getMaintenanceSheetNameForFormType_(formType);
  return sheetName ? ss.getSheetByName(sheetName) : null;
}
function listDedicatedMaintenanceSheets_(spreadsheet) {
  const ss = spreadsheet || SpreadsheetApp.openById(ITSM_DATABASE_ID);
  return Object.keys(ITSM_MAINTENANCE_FORM_SHEETS).map(function (formType) {
    return {
      formType: formType,
      sheetName: ITSM_MAINTENANCE_FORM_SHEETS[formType],
      sheet: ss.getSheetByName(ITSM_MAINTENANCE_FORM_SHEETS[formType])
    };
  });
}
function ensureAllDedicatedMaintenanceSheets() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const created = [];
  Object.keys(ITSM_MAINTENANCE_FORM_SHEETS).forEach(function (formType) {
    const sheetName = ITSM_MAINTENANCE_FORM_SHEETS[formType];
    const existed = Boolean(spreadsheet.getSheetByName(sheetName));
    const sheet = getOrCreateMaintenanceSheetForFormType_(spreadsheet, formType);
    created.push({
      formType: formType,
      sheetName: sheet.getName(),
      created: !existed
    });
  });
  SpreadsheetApp.flush();
  return { success: true, sheets: created, total: created.length };
}

/* ================================================================
 * ALL MAINTENANCE FORMS DATABASE
 * ================================================================ */

const ITSM_MAINTENANCE_RECORD_CACHE_PREFIX = "ITSM_MAINT_REC_V3_DEDICATED:";
const ITSM_MAINTENANCE_RECORD_CACHE_SECONDS = 20;
function getMaintenanceRecordCacheKey_(recordId) {
  return ITSM_MAINTENANCE_RECORD_CACHE_PREFIX + String(recordId || "").trim();
}
function getCachedMaintenanceRecord_(recordId) {
  const id = String(recordId || "").trim();
  if (!id) return null;
  try {
    const raw = CacheService.getScriptCache().get(getMaintenanceRecordCacheKey_(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.success === true && parsed.found === true ? parsed : null;
  } catch (error) {
    return null;
  }
}
function putCachedMaintenanceRecord_(record) {
  if (!record || record.success !== true || record.found !== true || !record.recordId) return false;
  try {
    const serialized = JSON.stringify(record);
    if (serialized.length > 90000) return false;
    CacheService.getScriptCache().put(
      getMaintenanceRecordCacheKey_(record.recordId),
      serialized,
      ITSM_MAINTENANCE_RECORD_CACHE_SECONDS
    );
    return true;
  } catch (error) {
    return false;
  }
}
function findExactMaintenanceRecordRow_(sheet, idColumn, recordId) {
  if (!sheet || !idColumn || sheet.getLastRow() < 2) return 0;
  const id = String(recordId || "").trim();
  if (!id) return 0;
  const match = sheet
    .getRange(2, idColumn, sheet.getLastRow() - 1, 1)
    .createTextFinder(id)
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : 0;
}
function readMappedSheetRow_(sheet, rowNumber, headerMap) {
  if (!sheet || !rowNumber || rowNumber < 1) return null;
  const map = headerMap || getHeaderMap_(sheet);
  const columnCount = Math.max(sheet.getLastColumn(), 1);
  const values = sheet.getRange(rowNumber, 1, 1, columnCount).getValues()[0];
  const record = {};
  Object.keys(map).forEach(function (header) {
    const columnNumber = map[header];
    if (columnNumber) record[header] = values[columnNumber - 1];
  });
  decodeMaintenanceSheetRecord_(record);
  return { values: values, record: record };
}
function writeMappedSheetRow_(sheet, rowNumber, headerMap, record, existingValues) {
  const map = headerMap || getHeaderMap_(sheet);
  record = encodeMaintenanceSheetRecord_(sheet, map, record);
  const columnCount = Math.max(sheet.getLastColumn(), 1);
  const row = Array.isArray(existingValues)
    ? existingValues.slice(0, columnCount)
    : new Array(columnCount).fill("");
  while (row.length < columnCount) row.push("");
  Object.keys(record || {}).forEach(function (key) {
    const columnNumber = map[key];
    if (columnNumber) row[columnNumber - 1] = asSpreadsheetText_(record[key]);
  });
  sheet.getRange(rowNumber, 1, 1, columnCount).setValues([row]);
  return row;
}
function formatMaintenanceHistoryAppendedRow_(sheet, rowNumber) {
  if (!sheet || rowNumber < 2) return;
  const headerMap = getHeaderMap_(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  sheet.setRowHeight(rowNumber, 40);
  sheet.getRange(rowNumber, 1, 1, lastColumn).setVerticalAlignment("middle");
  if (headerMap.Change_Summary) {
    sheet.getRange(rowNumber, headerMap.Change_Summary)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  }
  if (headerMap.Form_Data) {
    sheet.getRange(rowNumber, headerMap.Form_Data)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }
}


/*
 * IT DAILY + WEEKLY APPEND-ONLY EVENT MODEL
 * --------------------------------
 * Daily IT, Weekly IT and Monthly IT use append-only current-state event rows.
 * Every successful Daily/Weekly/Monthly save or override creates a NEW row in its dedicated sheet.
 * The logical key remains:
 *   it_daily_monitoring:shared:YYYY-MM-DD
 *
 * Physical event rows use:
 *   it_daily_monitoring:shared:YYYY-MM-DD:evt:<timestamp>:<token>
 *
 * Read endpoints collapse those event rows back to the latest effective
 * snapshot per date so the User/Admin UI still sees one current state.
 */
function isAppendOnlyMaintenanceEvent_(formType) {
  const type = String(formType || "").trim();

  /*
   * Append-only event rows apply to every live maintenance execution plan.
   * GPMP Master Record is intentionally excluded because it is the plan
   * definition/master record, not an occurrence/event log.
   */
  return [
    "it_daily_monitoring",
    "weekly_monitoring",
    "it_monthly_checklist",
    "it_annual_monitoring",
    "housekeeping_maintenance_schedule",
    "waste_disposal_maintenance",
    "building_grounds_preventive_maintenance",
    "plumbing_pm_schedule",
    "lighting_pm_schedule",
    "aircon_pm_schedule",
    "biometric_preventive_maintenance",
    "vehicle_pm_schedule",
    "generator_pm_schedule"
  ].indexOf(type) !== -1;
}

function getMaintenanceLogicalRecordId_(formType, role, period) {
  return [
    String(formType || "").trim(),
    normalizeMaintenanceRole_(role),
    normalizeMaintenancePeriod_(period)
  ].join(":");
}

function isRestrictedITMaintenanceEditor_(formType, request) {
  return isITMaintenanceFormType_(formType) &&
    ["user", "staff"].includes(String(request.saved_by_role || "").trim().toLowerCase());
}

function peripheralMaintenanceEditForbidden_() {
  return { success: false, code: "forbidden", message: "User accounts can edit only Peripheral Devices." };
}

function getPeripheralMaintenanceRows_(sheet, headerMap, formType) {
  const section = {
    it_daily_monitoring: "daily",
    it_monthly_checklist: "monthly",
    it_annual_monitoring: "annual",
    weekly_monitoring: "weekly"
  }[formType];
  const structureRow = findLatestMaintenanceEventRow_(sheet, headerMap, formType, "structure", "STRUCTURE");
  if (!structureRow) {
    // These are the Peripheral Devices keys in the bundled plans before the first structure save.
    if (section === "weekly") {
      return new Set(Array.from({ length: 11 }, (_, i) => "weekly_" + String(22 + i).padStart(3, "0")));
    }
    if (section === "monthly") {
      return new Set(["mouse", "keyboard", "monitor", "ups", "cleaning_header", "dust_removed",
        "cables", "no_loose_parts", "printer_header", "printing_output", "ink"]
        .map(task => "monthly:peripheral:" + task));
    }
    return new Set(["0:0", "1:0", "2:0", "3:0", "4:0", "4:1", "4:2", "4:3", "5:0", "6:0", "7:0"]
      .map(task => section + ":0:1:" + task));
  }

  const record = readMappedSheetRow_(sheet, structureRow, headerMap).record;
  const plan = JSON.parse(record.Form_Data).plan;
  if (!Array.isArray(plan)) throw new Error("The saved IT maintenance plan structure is invalid.");
  const rows = new Set();
  const otherRows = new Set();
  const isVisible = item => item != null && item.__deleted !== true && item.__structurePlaceholder !== true;
  function addRow(key, component) {
    if (!/^[A-Za-z0-9_:-]{1,180}$/.test(key) || isUnsafeMaintenancePatchKey_(key)) return;
    const peripheral = String(component || "").trim().toUpperCase() === "PERIPHERAL DEVICES";
    (peripheral ? rows : otherRows).add(key);
  }
  plan.forEach((article, articleIndex) => {
    if (!isVisible(article)) return;
    if (section === "weekly") {
      (article.items || []).filter(isVisible).forEach(item => addRow(String(item.id || "").trim(), item.component));
      return;
    }
    (article.components || []).forEach((component, componentIndex) => {
      if (!isVisible(component)) return;
      (component.specifics || []).forEach((specific, specificIndex) => {
        if (!isVisible(specific)) return;
        (specific.tasks || []).forEach((task, taskIndex) => {
          if (!isVisible(task)) return;
          const key = (section === "daily" ? "" : String(task.stateKey || "").trim()) ||
            [section, articleIndex, componentIndex, specificIndex, taskIndex].join(":");
          addRow(key, component.name);
        });
      });
    });
  });
  otherRows.forEach(key => rows.delete(key));
  return rows;
}

function canEditPeripheralField_(previous, rowKey, field, value) {
  if (typeof value !== "string" && typeof value !== "boolean") return false;
  if (field === "remarks") return typeof value === "string";
  if (/^(?:[dwma]Cp|cp_[dwma])$/.test(field)) return ["", "U", "I"].includes(value);
  const frequency = field.replace(/^freq_/, "");
  const periods = previous.__frequencyPeriods || previous.frequency_periods || {};
  return /^[dwmqsa]$/.test(frequency) &&
    !periods[rowKey]?.[frequency] &&
    ["", "checked", "x", true, false].includes(value);
}

function mergePeripheralMaintenanceSnapshot_(previousData, submitted, allowedRows, formType) {
  const previous = previousData || {};
  const result = cloneMaintenanceObject_(previous);
  for (const [key, value] of Object.entries(submitted)) {
    const split = key.lastIndexOf(":");
    const rowKey = key.slice(0, split);
    const field = key.slice(split + 1);
    if (split < 0 || !allowedRows.has(rowKey) ||
        (/^[dwmqsa]$/.test(field) && Object.prototype.hasOwnProperty.call(previous, key))) continue;
    if (canEditPeripheralField_(previous, rowKey, field, value)) result[key] = value;
  }
  if (formType === "weekly_monitoring" && Array.isArray(submitted.items)) {
    const items = Array.isArray(result.items) ? result.items : [];
    const byId = new Map(items.filter(Boolean).map(item => [item.id, item]));
    for (const item of submitted.items) {
      const key = item?.id;
      if (!allowedRows.has(key)) continue;
      const saved = byId.get(key) || { id: key };
      for (const [field, value] of Object.entries(item)) {
        if (field !== "remarks" && !/^freq_[dwmqsa]$/.test(field)) continue;
        if (field.startsWith("freq_") && (Object.prototype.hasOwnProperty.call(saved, field) ||
            Object.prototype.hasOwnProperty.call(previous, key + ":" + field.slice(5)))) continue;
        if (canEditPeripheralField_(previous, key, field, value)) saved[field] = value;
      }
      if (!byId.has(key)) {
        items.push(saved);
        byId.set(key, saved);
      }
    }
    result.items = items;
  }
  return result;
}

function isPeripheralMaintenancePatch_(patch, previous, allowedRows, formType) {
  const path = Array.isArray(patch?.path)
    ? patch.path
    : patch?.index == null || patch.index === "" ? [patch?.field] : [patch?.field, patch.index];
  if (formType === "weekly_monitoring" && path.length === 3 && path[0] === "items") {
    const rowKey = previous.items?.[path[1]]?.id;
    const field = String(path[2]);
    return allowedRows.has(rowKey) && /^(?:remarks|freq_[dwmqsa])$/.test(field) &&
      canEditPeripheralField_(previous, rowKey, field, patch.value);
  }
  if (path.length !== 1 || typeof path[0] !== "string") return false;
  const split = path[0].lastIndexOf(":");
  const rowKey = path[0].slice(0, split);
  return split > 0 && allowedRows.has(rowKey) &&
    canEditPeripheralField_(previous, rowKey, path[0].slice(split + 1), patch.value);
}

function createMaintenanceEventId_(formType, role, period) {
  const timestamp = Utilities.formatDate(
    new Date(),
    "GMT",
    "yyyyMMdd'T'HHmmssSSS'Z'"
  );
  const token = Utilities.getUuid().replace(/-/g, "").slice(0, 10);
  return [
    String(formType || "").trim(),
    normalizeMaintenanceRole_(role),
    normalizeMaintenancePeriod_(period),
    "evt",
    timestamp,
    token
  ].join(":");
}

const ITSM_WEEKLY_INDEX_PREFIX = "ITSM_WEEKLY_CURRENT_V1:";
const ITSM_WEEKLY_BATCH_RECEIPTS = "__weeklyFrequencyBatchReceipts";

function maintenanceWriteReceiptKey_(request, operation) {
  const id = String(request.batchId || "");
  return /^[A-Za-z0-9-]{16,80}$/.test(id) ? operation + ":" + id : "";
}

function preserveMaintenanceWriteReceipts_(data, previousData, receipt) {
  const prior = previousData?.[ITSM_WEEKLY_BATCH_RECEIPTS];
  delete data[ITSM_WEEKLY_BATCH_RECEIPTS];
  if (Array.isArray(prior) || receipt) {
    data[ITSM_WEEKLY_BATCH_RECEIPTS] = [...(Array.isArray(prior) ? prior : []), ...(receipt ? [receipt] : [])].slice(-80);
  }
}
const ITSM_WEEKLY_NOOP_RECEIPTS = "ITSM_WEEKLY_NOOP_RECEIPTS_V1";

function getWeeklyNoopReceipts_() {
  const value = PropertiesService.getScriptProperties().getProperty(ITSM_WEEKLY_NOOP_RECEIPTS);
  try {
    const receipts = JSON.parse(value || "[]");
    return Array.isArray(receipts) ? receipts : [];
  } catch (error) {
    return [];
  }
}

function weeklyCurrentIndexKey_(formType, role, period) {
  if (formType !== "weekly_monitoring" || role !== "shared" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(period)) return "";
  return ITSM_WEEKLY_INDEX_PREFIX + period;
}

function invalidateWeeklyCurrentRow_(formType, role, period) {
  const key = weeklyCurrentIndexKey_(formType, role, period);
  if (key) PropertiesService.getScriptProperties().deleteProperty(key);
}

function rememberWeeklyCurrentRow_(record, row) {
  const key = weeklyCurrentIndexKey_(record.Form_Type, record.Role, record.Period);
  if (!key) return;
  try {
    PropertiesService.getScriptProperties().setProperty(
      key, JSON.stringify([row, record.Record_ID])
    );
  } catch (error) {
    // The invalidated pointer falls back to the authoritative sheet.
    console.warn("Weekly current record lookup could not be updated.");
  }
}

function findIndexedWeeklyRow_(sheet, map, formType, role, period) {
  const key = weeklyCurrentIndexKey_(formType, role, period);
  if (!key || !map.Record_ID) return 0;
  try {
    const pointer = JSON.parse(PropertiesService.getScriptProperties().getProperty(key) || "null");
    if (!Array.isArray(pointer) || !Number.isInteger(pointer[0]) ||
        pointer[0] < 2 || pointer[0] > sheet.getLastRow()) return 0;
    const row = sheet.getRange(pointer[0], 1, 1, sheet.getLastColumn()).getValues()[0];
    return String(row[map.Record_ID - 1]) === pointer[1] &&
      String(row[map.Form_Type - 1]) === formType &&
      normalizeMaintenanceRole_(row[map.Role - 1]) === role &&
      normalizeMaintenancePeriod_(row[map.Period - 1]) === period
      ? pointer[0] : 0;
  } catch (error) {
    return 0;
  }
}

function findLatestMaintenanceEventRow_(sheet, headerMap, formType, role, period) {
  if (!sheet || sheet.getLastRow() < 2) return 0;

  const map = headerMap || getHeaderMap_(sheet);
  const formColumn = map.Form_Type;
  const roleColumn = map.Role;
  const periodColumn = map.Period;
  const updatedColumn = map.Last_Updated;

  if (!formColumn || !roleColumn || !periodColumn) return 0;
  const indexed = findIndexedWeeklyRow_(sheet, map, formType, role, period);
  if (indexed) return indexed;

  const rowCount = sheet.getLastRow() - 1;
  // Search only the role column for structure lookups on the interactive save path.
  const structureRows = role === "structure"
    ? sheet.getRange(2, roleColumn, rowCount, 1).createTextFinder("structure")
        .matchEntireCell(true).matchCase(true).findAll().map(cell => cell.getRow())
    : null;
  if (structureRows && !structureRows.length) return 0;
  const firstRow = structureRows ? Math.min(...structureRows) : 2;
  const lastRow = structureRows ? Math.max(...structureRows) : rowCount + 1;
  const firstColumn = Math.min(formColumn, roleColumn, periodColumn);
  const finalColumn = Math.max(formColumn, roleColumn, periodColumn);
  const values = sheet
    .getRange(firstRow, firstColumn, lastRow - firstRow + 1, finalColumn - firstColumn + 1)
    .getValues();

  const targetRole = normalizeMaintenanceRole_(role);
  const targetPeriod = normalizeMaintenancePeriod_(period);

  const matches = [];
  values.forEach(function (row, index) {
    if (String(row[formColumn - firstColumn] || "").trim() === formType &&
        normalizeMaintenanceRole_(row[roleColumn - firstColumn]) === targetRole &&
        normalizeMaintenancePeriod_(row[periodColumn - firstColumn]) === targetPeriod) {
      matches.push(firstRow + index);
    }
  });
  if (matches.length < 2 || !updatedColumn) return matches[matches.length - 1] || 0;
  const firstMatch = matches[0];
  const lastMatch = matches[matches.length - 1];
  const updated = sheet.getRange(firstMatch, updatedColumn, lastMatch - firstMatch + 1, 1).getValues();
  let selectedRow = 0;
  let selectedUpdated = "";
  for (const rowNumber of matches) {
    const timestamp = normalizeSheetDate_(updated[rowNumber - firstMatch][0]) || "";
    if (!selectedRow || timestamp.localeCompare(selectedUpdated) >= 0) {
      selectedRow = rowNumber;
      selectedUpdated = timestamp;
    }
  }
  return selectedRow;
}

function collapseLatestMaintenanceEventRecords_(records) {
  const latestByPeriod = {};

  (Array.isArray(records) ? records : []).forEach(function (record) {
    const period = normalizeMaintenancePeriod_(record && record.period);
    if (!period) return;

    const current = latestByPeriod[period];
    if (!current) {
      latestByPeriod[period] = record;
      return;
    }

    const incomingUpdated = String(record.lastUpdated || "");
    const currentUpdated = String(current.lastUpdated || "");

    if (
      incomingUpdated.localeCompare(currentUpdated) > 0 ||
      (
        incomingUpdated === currentUpdated &&
        String(record.recordId || "").localeCompare(
          String(current.recordId || "")
        ) > 0
      )
    ) {
      latestByPeriod[period] = record;
    }
  });

  return Object.keys(latestByPeriod)
    .sort()
    .map(function (period) {
      return latestByPeriod[period];
    });
}

// Apply what changed in this editor to the latest record held under the script lock.
function mergeMaintenanceEditorState_(basis, submitted, latest) {
  if (valuesEqualForMaintenanceHistory_(basis, submitted)) return latest;
  if (Array.isArray(basis) && Array.isArray(submitted)) {
    if (!Array.isArray(latest)) throw new Error("The saved maintenance structure changed.");
    const usesIds = basis.length > 0 && basis.every(item => item && typeof item.id === "string" && item.id);
    const sameLayout = basis.length === submitted.length &&
      (!usesIds || basis.every((item, index) => item.id === submitted[index]?.id));
    if (!sameLayout) {
      if (!valuesEqualForMaintenanceHistory_(basis, latest)) throw new Error("The saved maintenance rows changed.");
      return submitted;
    }
    if (!usesIds && latest.length !== basis.length) throw new Error("The saved maintenance rows changed.");
    const merged = latest.slice();
    for (let index = 0; index < basis.length; index += 1) {
      if (valuesEqualForMaintenanceHistory_(basis[index], submitted[index])) continue;
      const destination = usesIds ? merged.findIndex(item => item?.id === basis[index].id) : index;
      if (destination < 0) throw new Error("An edited maintenance row was removed.");
      merged[destination] = mergeMaintenanceEditorState_(basis[index], submitted[index], merged[destination]);
    }
    return merged;
  }
  if (submitted && typeof submitted === "object" && !Array.isArray(submitted) &&
      (basis == null || (typeof basis === "object" && !Array.isArray(basis)))) {
    const previous = basis || {};
    const merged = latest && typeof latest === "object" && !Array.isArray(latest) ? { ...latest } : {};
    for (const key of new Set([...Object.keys(previous), ...Object.keys(submitted)])) {
      if (isUnsafeMaintenancePatchKey_(key) || key === ITSM_WEEKLY_BATCH_RECEIPTS) continue;
      if (!Object.prototype.hasOwnProperty.call(submitted, key)) {
        if (valuesEqualForMaintenanceHistory_(previous[key], merged[key])) delete merged[key];
      } else if (!valuesEqualForMaintenanceHistory_(previous[key], submitted[key])) {
        merged[key] = mergeMaintenanceEditorState_(previous[key], submitted[key], merged[key]);
      }
    }
    return merged;
  }
  return submitted;
}

function saveMaintenanceForm(payload) {
  const request = payload || {};
  const formType = String(
    request.form_type || request.formType || ""
  ).trim();
  const role = normalizeMaintenanceRole_(request.role);
  const period = normalizeMaintenancePeriod_(request.period);
  const formName = ITSM_MAINTENANCE_FORM_NAMES[formType];
  const peripheralOnly = isRestrictedITMaintenanceEditor_(formType, request);
  if (peripheralOnly && (role !== "shared" || /^STRUCTURE(?:-|$)/i.test(period))) {
    return peripheralMaintenanceEditForbidden_();
  }

  /* Shared definitions are stored separately from dated accomplishments.
   * Generator, Aircon, Lighting, Plumbing, Vehicle PM, Building/Grounds, Housekeeping, Biometrics and Waste Disposal use year-effective STRUCTURE-YYYY snapshots so prior years
   * remain unchanged while later years inherit the latest eligible plan. */
  const isStructureRecord = role === "structure";
  const isGeneratorStructureRecord =
    isStructureRecord && formType === "generator_pm_schedule";
  const isAirconStructureRecord =
    isStructureRecord && formType === "aircon_pm_schedule";
  const isLightingStructureRecord =
    isStructureRecord && formType === "lighting_pm_schedule";
  const isPlumbingStructureRecord =
    isStructureRecord && formType === "plumbing_pm_schedule";
  const isVehicleStructureRecord =
    isStructureRecord && formType === "vehicle_pm_schedule";
  const isBuildingStructureRecord =
    isStructureRecord && formType === "building_grounds_preventive_maintenance";
  const isHousekeepingStructureRecord =
    isStructureRecord && formType === "housekeeping_maintenance_schedule";
  const isBiometricStructureRecord =
    isStructureRecord && formType === "biometric_preventive_maintenance";
  const isWasteStructureRecord =
    isStructureRecord && formType === "waste_disposal_maintenance";
  const validITStructure =
    isITMaintenanceFormType_(formType) && period === "STRUCTURE";
  const validGeneratorStructure =
    isGeneratorStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows);
  const validAirconStructure =
    isAirconStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 2 &&
    ["weekly", "quarterly"].every(function (section) {
      return request.data.plan.filter(function (item) {
        return item && item.section === section && Array.isArray(item.rows);
      }).length === 1;
    });
  const validLightingStructure =
    isLightingStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows);
  const validPlumbingStructure =
    isPlumbingStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 2 &&
    ["weekly", "monthly"].every(function (section) {
      return request.data.plan.filter(function (item) {
        return item && item.section === section && Array.isArray(item.groups);
      }).length === 1;
    });
  const validVehicleStructure =
    isVehicleStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows);
  const validBuildingStructure =
    isBuildingStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 3 &&
    ["daily", "weekly", "monthly"].every(function (section) {
      return request.data.plan.filter(function (item) {
        return item && item.section === section && Array.isArray(item.rows);
      }).length === 1;
    });
  const validHousekeepingStructure =
    isHousekeepingStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows) &&
    request.data.plan[0].rows.every(function (component) {
      return component && typeof component.id === "string" &&
        Array.isArray(component.tasks) && component.tasks.every(function (task) {
          return task && typeof task.id === "string";
        });
    });
  const validBiometricStructure =
    isBiometricStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows) &&
    request.data.plan[0].rows.every(function (component) {
      return component && typeof component.id === "string" &&
        Array.isArray(component.tasks) && component.tasks.every(function (task) {
          return task && typeof task.id === "string";
        });
    });
  const validWasteStructure =
    isWasteStructureRecord && /^STRUCTURE-\d{4}$/.test(period) &&
    Number(period.slice(10)) >= 2026 &&
    Number(request.data && request.data.effectiveYear) === Number(period.slice(10)) &&
    Array.isArray(request.data && request.data.plan) &&
    request.data.plan.length === 1 &&
    Array.isArray(request.data.plan[0].rows) &&
    request.data.plan[0].rows.every(function (component) {
      return component && typeof component.id === "string" &&
        Array.isArray(component.tasks) && component.tasks.every(function (task) {
          return task && typeof task.id === "string";
        });
    });
  if (isStructureRecord && (
    !(validITStructure || validGeneratorStructure || validAirconStructure || validLightingStructure || validPlumbingStructure || validVehicleStructure || validBuildingStructure || validHousekeepingStructure || validBiometricStructure || validWasteStructure) ||
    !request.data ||
    !Array.isArray(request.data.plan)
  )) {
    return {
      success: false,
      message: "Invalid maintenance structure record."
    };
  }

  if (isGeneratorStructureRecord || isAirconStructureRecord || isLightingStructureRecord || isPlumbingStructureRecord || isVehicleStructureRecord || isBuildingStructureRecord || isHousekeepingStructureRecord || isBiometricStructureRecord || isWasteStructureRecord) {
    const editorRole = String(
      request.saved_by_role || request.savedByRole || ""
    ).trim().toLowerCase();
    if (["it focal", "admin", "administrator", "super admin", "superadmin"]
      .indexOf(editorRole) === -1 &&
      !(isWasteStructureRecord && editorRole === "it personnel")) {
      return {
        success: false,
        message: isWasteStructureRecord
          ? "Only Admin / IT Personnel may change Waste Disposal structure."
          : isBiometricStructureRecord
          ? "Only Admin / IT Focal may change Biometric structure."
          : isHousekeepingStructureRecord
          ? "Only Admin / IT Focal may change Housekeeping structure."
          : isGeneratorStructureRecord
          ? "Only Admin / IT Focal may change Generator structure."
          : (isAirconStructureRecord
              ? "Only Admin / IT Focal may change Aircon structure."
              : (isLightingStructureRecord
                  ? "Only Admin / IT Focal may change Lighting structure."
                  : (isPlumbingStructureRecord
                      ? "Only Admin / IT Focal may change Plumbing structure."
                      : (isVehicleStructureRecord
                          ? "Only Admin / IT Focal may change Vehicle PM structure."
                          : "Only Admin / IT Focal may change Building & Grounds structure."))))
      };
    }
  }

  if (formType === "vehicle_maintenance_schedule") {
    const saverRole = String(
      request.saved_by_role ||
      request.savedByRole ||
      request.user_role ||
      request.userRole ||
      ""
    ).trim().toLowerCase();

    if (
      saverRole === "it focal" ||
      saverRole === "admin" ||
      saverRole.indexOf("administrator") !== -1
    ) {
      return {
        success: false,
        message:
          "Vehicle Maintenance Schedule is read-only for Admin / IT Focal. Only User/Staff may update this form."
      };
    }
  }

  if (!formName) {
    return {
      success: false,
      message: "Unsupported maintenance form type: " + formType
    };
  }

  if (!period) {
    return {
      success: false,
      message: "Maintenance form period/year is required."
    };
  }

  if (
    !request.data ||
    typeof request.data !== "object" ||
    Array.isArray(request.data)
  ) {
    return {
      success: false,
      message: "Maintenance form data is required."
    };
  }

  const logicalRecordId = String(
    request.logicalRecordId ||
    request.logical_record_id ||
    request.recordId ||
    getMaintenanceLogicalRecordId_(formType, role, period)
  ).trim();

  const appendOnlyEvent =
    isAppendOnlyMaintenanceEvent_(formType);

  const spreadsheet =
    SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheetName =
    requireMaintenanceSheetNameForFormType_(formType);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return { success: false, retryable: true, message: "The maintenance database is busy. Please try again." };
  }

  try {
    const sheet = getOrCreateMaintenanceSheetForFormType_(spreadsheet, formType);
    const historySheet = getOrCreateSheetWithHeaders_(
      spreadsheet, ITSM_MAINTENANCE_HISTORY_SHEET, getMaintenanceHistoryHeaders_());
    const now = new Date().toISOString();
    const headerMap = getHeaderMap_(sheet);
    const idColumn = headerMap.Record_ID;

    let previousData = null;
    let currentRow = null;
    let previousRowNumber = 0;

    if (appendOnlyEvent) {
      previousRowNumber =
        findLatestMaintenanceEventRow_(
          sheet,
          headerMap,
          formType,
          role,
          period
        );
    } else {
      previousRowNumber =
        findExactMaintenanceRecordRow_(
          sheet,
          idColumn,
          logicalRecordId
        );
    }

    if (previousRowNumber) {
      currentRow =
        readMappedSheetRow_(
          sheet,
          previousRowNumber,
          headerMap
        );

      if (headerMap.Form_Data && currentRow) {
        const previousSerialized = String(currentRow.record.Form_Data || "").trim();

        if (previousSerialized) {
          try {
            previousData =
              JSON.parse(previousSerialized);
          } catch (error) {
            return { success: false, message: "Stored maintenance form data is not valid JSON." };
          }
        }
      }
    }

    const retryKey = maintenanceWriteReceiptKey_(request, "save");
    if (retryKey && previousData?.[ITSM_WEEKLY_BATCH_RECEIPTS]?.includes(retryKey)) {
      return { success: true, duplicate: true, formType, role, period,
        recordId: currentRow.record.Record_ID || logicalRecordId,
        lastUpdated: normalizeSheetDate_(currentRow.record.Last_Updated), data: previousData };
    }

    /* Compare revisions while holding the script lock. Two editors must not
     * silently replace each other's Articles, General, Specific or Tasks. */
    let nextStructureRevision = 0;
    if (isStructureRecord) {
      const priorRevision = Number(
        previousData && previousData.__structure_meta &&
        previousData.__structure_meta.revision || 0
      ) || 0;
      const expectedRevision = Number(request.expectedStructureRevision);
      if (!isFinite(expectedRevision) ||
          expectedRevision !== priorRevision) {
        return {
          success: false,
          conflict: true,
          currentRevision: priorRevision,
          message: "The maintenance structure was changed in another session. Reload the latest structure before editing again."
        };
      }
      nextStructureRevision = priorRevision + 1;
    }

    const allowOccurrenceReplace =
      request.allow_frequency_occurrence_replace === true ||
      String(
        request.allow_frequency_occurrence_replace || ""
      ).trim().toLowerCase() === "true" ||
      request.allowFrequencyOccurrenceReplace === true ||
      String(
        request.allowFrequencyOccurrenceReplace || ""
      ).trim().toLowerCase() === "true";

    let submittedData = request.data;
    const editBasis = request.editBasis;
    const batchEdits = request.maintenanceEdits;
    if (batchEdits && (!Array.isArray(batchEdits) || !batchEdits.length || batchEdits.length > 20 ||
        isStructureRecord || role !== "shared" || isITMaintenanceFormType_(formType) ||
        batchEdits.some(edit => !edit?.basis || typeof edit.basis !== "object" || Array.isArray(edit.basis) ||
          !edit?.data || typeof edit.data !== "object" || Array.isArray(edit.data)))) {
      return { success: false, message: "Invalid maintenance edit batch." };
    }
    if (!isStructureRecord && role === "shared" && !isITMaintenanceFormType_(formType)) {
      try {
        if (batchEdits) {
          submittedData = batchEdits.reduce((latest, edit) =>
            latest ? mergeMaintenanceEditorState_(edit.basis, edit.data, latest) : edit.data, previousData);
        } else if (editBasis && typeof editBasis === "object" && !Array.isArray(editBasis) && previousData) {
          submittedData = mergeMaintenanceEditorState_(editBasis, submittedData, previousData);
        }
      } catch (error) {
        return { success: false, conflict: true, message: error.message + " Reload the plan before saving." };
      }
    }
    const authoritativeData = peripheralOnly
      ? mergePeripheralMaintenanceSnapshot_(previousData, submittedData,
          getPeripheralMaintenanceRows_(sheet, headerMap, formType), formType)
      : isITMaintenanceFormType_(formType)
        ? preserveAuthoritativeITOccurrenceState_(
            submittedData,
            previousData,
            allowOccurrenceReplace
          )
        : cloneMaintenanceObject_(submittedData);

    if (peripheralOnly && valuesEqualForMaintenanceHistory_(previousData || {}, authoritativeData)) {
      return { success: true, unchanged: true, formType, role, period, data: authoritativeData,
        recordId: currentRow?.record.Record_ID || logicalRecordId,
        lastUpdated: normalizeSheetDate_(currentRow?.record.Last_Updated) };
    }
    if (peripheralOnly) {
      authoritativeData.__record_meta = {
        ...authoritativeData.__record_meta, savedBy: request.saved_by, savedAt: now
      };
    }
    preserveMaintenanceWriteReceipts_(authoritativeData, previousData, retryKey);

    if (isStructureRecord) {
      authoritativeData.__structure_meta = Object.assign(
        {}, authoritativeData.__structure_meta || {}, {
          revision: nextStructureRevision,
          savedAt: now
        }
      );
    }

    if (!isStructureRecord && isITMaintenanceFormType_(formType)) {
      stampITMaintenanceOccurrences_(previousData, authoritativeData,
        normalizeSheetDate_(currentRow?.record.Last_Updated), now);
    }
    const serializedData =
      JSON.stringify(authoritativeData);

    if (
      serializedData.length >
      ITSM_MAINTENANCE_MAX_JSON_LENGTH
    ) {
      return {
        success: false,
        message:
          "Maintenance form data exceeds the configured backend limit."
      };
    }

    const readableSummary =
      buildMaintenanceReadableSummary_(
        authoritativeData,
        formType
      );

    /*
     * Append-only maintenance plans get a unique physical event ID.
     * All other plans keep their existing stable Record_ID upsert behavior.
     */
    const physicalRecordId = appendOnlyEvent
      ? createMaintenanceEventId_(
          formType,
          role,
          period
        )
      : logicalRecordId;

    const record = {
      Record_ID: physicalRecordId,
      Form_Type: formType,
      Form_Name: peripheralOnly ? formName : String(request.form_name || formName),
      Role: role,
      Period: period,
      Saved_By: String(
        request.saved_by || request.savedBy || ""
      ),
      Saved_By_Role: String(
        request.saved_by_role ||
        request.savedByRole ||
        ""
      ),
      Prepared_By: readableSummary.preparedBy,
      Approved_By: readableSummary.approvedBy,
      Item_Count: readableSummary.itemCount,
      Completed_Items: readableSummary.completedItems,
      Pending_Items: readableSummary.pendingItems,
      Progress_Status: readableSummary.progressStatus,
      Data_Summary: readableSummary.dataSummary,
      Form_Data: serializedData,
      Last_Updated: now
    };

    let rowNumber = 0;
    let saveAction = "Created";

    if (appendOnlyEvent) {
      invalidateWeeklyCurrentRow_(formType, role, period);
      record.Created_At = now;
      rowNumber = sheet.getLastRow() + 1;

      writeMappedSheetRow_(
        sheet,
        rowNumber,
        headerMap,
        record,
        null
      );

      saveAction =
        previousRowNumber
          ? "Appended"
          : "Created";
    } else {
      rowNumber = previousRowNumber;

      if (rowNumber) {
        saveAction = "Updated";

        writeMappedSheetRow_(
          sheet,
          rowNumber,
          headerMap,
          record,
          currentRow && currentRow.values
        );
      } else {
        record.Created_At = now;
        rowNumber = sheet.getLastRow() + 1;

        writeMappedSheetRow_(
          sheet,
          rowNumber,
          headerMap,
          record,
          null
        );
      }
    }

    if (rowNumber === 2) {
      formatMaintenanceFormSheet_(sheet);
    }

    const historyResult =
      appendMaintenanceFormHistory_(
        historySheet,
        record,
        authoritativeData,
        previousData,
        saveAction,
        now
      );

    SpreadsheetApp.flush();
    rememberWeeklyCurrentRow_(record, rowNumber);

    if (isStructureRecord) {
      const properties = PropertiesService.getScriptProperties();
      const last = Number(
        properties.getProperty("ITSM_MAINTENANCE_STRUCTURE_REVISION") || 0
      ) || 0;
      properties.setProperty(
        "ITSM_MAINTENANCE_STRUCTURE_REVISION", String(last + 1)
      );
    }

    const realtime =
      bumpRealtimeRevisions_(
        ["maintenance", "dashboard"],
        {
          lockAlreadyHeld: true,
          action: isStructureRecord
            ? "maintenance.structure.updated"
            : appendOnlyEvent
            ? "maintenance.event.appended"
            : (
                saveAction === "Updated"
                  ? "maintenance.form.updated"
                  : "maintenance.form.created"
              ),
          recordId: physicalRecordId,
          actor: record.Saved_By,
          actorRole: record.Saved_By_Role
        }
      );

    auditLogMaintenanceChanges_({
      previousData: previousData,
      currentData: authoritativeData,
      request: request,
      formType: formType,
      formName: record.Form_Name,
      recordId: logicalRecordId,
      period: period,
      options: { lockAlreadyHeld: true }
    });

    const currentResult = {
      success: true,
      found: true,
      recordId: physicalRecordId,
      logicalRecordId: logicalRecordId,
      formType: formType,
      formName: record.Form_Name,
      role: role,
      period: period,
      savedBy: record.Saved_By,
      savedByRole: record.Saved_By_Role,
      createdAt: now,
      lastUpdated: now,
      sourceSheet: sheetName,
      data: authoritativeData
    };

    /*
     * Cache the physical event row. Append-only logical reads intentionally bypass
     * exact-ID cache and resolve the latest row from the sheet.
     */
    putCachedMaintenanceRecord_(currentResult);

    return {
      success: true,
      structureRevision: isStructureRecord ? nextStructureRevision : undefined,
      recordId: physicalRecordId,
      logicalRecordId: logicalRecordId,
      period: period,
      lastUpdated: now,
      saveAction: saveAction,
      appended: appendOnlyEvent,
      sourceSheet: sheetName,
      historyLogged: true,
      historyId: historyResult.historyId,
      changeSummary: historyResult.changeSummary,
      message: appendOnlyEvent
        ? (
            formName +
            " event appended as a new row in " +
            sheetName +
            "."
          )
        : (
            formName +
            (
              saveAction === "Updated"
                ? " updated"
                : " saved"
            ) +
            " in " +
            sheetName +
            "."
          ),
      data: request.maintenanceEditSource === "override" || (peripheralOnly && formType === "weekly_monitoring")
        ? authoritativeData : undefined,
      realtime: realtime
    };
  } finally {
    lock.releaseLock();
  }
}

function isUnsafeMaintenancePatchKey_(key) {
  const normalized = String(key === undefined || key === null ? "" : key);
  return normalized === "__proto__" ||
    normalized === "prototype" ||
    normalized === "constructor";
}
function setMaintenancePatchPath_(root, path, value) {
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    return { success: false, message: "Maintenance record data is not an object." };
  }
  if (!Array.isArray(path) || path.length === 0 || path.length > 20) {
    return { success: false, message: "Maintenance patch path is invalid." };
  }
  let target = root;
  for (let index = 0; index < path.length; index += 1) {
    const rawKey = path[index];
    const last = index === path.length - 1;
    if (isUnsafeMaintenancePatchKey_(rawKey)) {
      return { success: false, message: "Unsafe maintenance patch key was rejected." };
    }
    if (Array.isArray(target)) {
      const arrayIndex = Number(rawKey);
      if (
        !Number.isInteger(arrayIndex) ||
        arrayIndex < 0 ||
        arrayIndex >= target.length
      ) {
        return {
          success: false,
          message: "Maintenance patch array index is out of range: " + rawKey
        };
      }
      if (last) {
        target[arrayIndex] = value;
        return { success: true };
      }
      if (
        !target[arrayIndex] ||
        typeof target[arrayIndex] !== "object"
      ) {
        return {
          success: false,
          message: "Maintenance patch path does not match the saved record structure."
        };
      }
      target = target[arrayIndex];
      continue;
    }
    const key = String(rawKey);
    if (last) {
      target[key] = value;
      return { success: true };
    }
    if (!Object.prototype.hasOwnProperty.call(target, key)) {
      return {
        success: false,
        message: "Maintenance patch path does not exist in the saved record: " + key
      };
    }
    if (!target[key] || typeof target[key] !== "object") {
      return {
        success: false,
        message: "Maintenance patch path does not match the saved record structure."
      };
    }
    target = target[key];
  }
  return { success: false, message: "Maintenance patch could not be applied." };
}
function validateITMaintenancePatches_(formType, patches) {
  if (!isITMaintenanceFormType_(formType) || !ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES.length) return { success: true };
  const list = Array.isArray(patches) ? patches : [];
  for (let index = 0; index < list.length; index += 1) {
    const patch = list[index] || {};
    const path = Array.isArray(patch.path) ? patch.path.map(String) : [];
    const keys = path.concat(String(patch.field || ""));
    for (const key of keys) {
      const frequency = key.split(":").pop().replace(/^freq_/i, "").toLowerCase();
      if (isITMaintenanceFrequencyDisabled_(frequency)) {
        return { success: false, message: frequency.toUpperCase() + " frequency is disabled for IT maintenance plans." };
      }
    }
  }
  return { success: true };
}
function applyMaintenancePatchList_(sourceData, patches) {
  const data = JSON.parse(JSON.stringify(sourceData || {}));
  const list = Array.isArray(patches) ? patches : [];
  if (!list.length) {
    return {
      success: false,
      message: "At least one maintenance patch is required."
    };
  }
  for (let index = 0; index < list.length; index += 1) {
    const patch = list[index] || {};
    let path = null;
    /*
     * Direct source-module patches:
     * {op:"set", path:["rows",0,"tasks",1,"checks","d"], value:"checked"}
     */
    if (Array.isArray(patch.path)) {
      const operation = String(patch.op || "set").trim().toLowerCase();
      if (operation !== "set") {
        return {
          success: false,
          message: "Unsupported maintenance patch operation: " + operation
        };
      }
      path = patch.path.slice();
    } else {
      /*
       * GPMP master patch autosave:
       * {field:"statusValues", index:5, value:"checked"}
       * or {field:"totalBudget", value:"1000"}
       */
      const field = String(patch.field || "").trim();
      if (!field || isUnsafeMaintenancePatchKey_(field)) {
        return {
          success: false,
          message: "Maintenance patch field is invalid."
        };
      }
      if (
        patch.index !== undefined &&
        patch.index !== null &&
        patch.index !== ""
      ) {
        const itemIndex = Number(patch.index);
        if (!Number.isInteger(itemIndex) || itemIndex < 0) {
          return {
            success: false,
            message: "Maintenance patch index is invalid."
          };
        }
        if (!Array.isArray(data[field])) {
          return {
            success: false,
            message: "Maintenance patch target is not an array: " + field
          };
        }
        if (itemIndex >= data[field].length) {
          return {
            success: false,
            message: "Maintenance patch index is out of range for " + field + "."
          };
        }
        path = [field, itemIndex];
      } else {
        path = [field];
      }
    }
    const result = setMaintenancePatchPath_(data, path, patch.value);
    if (!result.success) {
      return {
        success: false,
        message: "Patch " + (index + 1) + " failed. " + result.message
      };
    }
  }
  return {
    success: true,
    data: data
  };
}
function patchMaintenanceForm(payload) {
  const request = payload || {};
  const formType = String(
    request.form_type || request.formType || ""
  ).trim();
  const role = normalizeMaintenanceRole_(request.role);
  const period = normalizeMaintenancePeriod_(
    request.period
  );
  const formName =
    ITSM_MAINTENANCE_FORM_NAMES[formType];
  const peripheralOnly = isRestrictedITMaintenanceEditor_(formType, request);
  if (peripheralOnly && (role !== "shared" || /^STRUCTURE(?:-|$)/i.test(period))) {
    return peripheralMaintenanceEditForbidden_();
  }
  const patches =
    Array.isArray(request.patches)
      ? request.patches
      : [];

  if (!formName) {
    return {
      success: false,
      message:
        "Unsupported maintenance form type: " +
        formType
    };
  }

  if (!period) {
    return {
      success: false,
      message:
        "Maintenance form period/year is required."
    };
  }

  if (!patches.length) {
    return {
      success: false,
      message:
        "At least one maintenance patch is required."
    };
  }

  const patchPolicy =
    validateITMaintenancePatches_(
      formType,
      patches
    );

  if (!patchPolicy.success) {
    return patchPolicy;
  }

  const logicalRecordId = String(
    request.logicalRecordId ||
    request.logical_record_id ||
    request.recordId ||
    getMaintenanceLogicalRecordId_(
      formType,
      role,
      period
    )
  ).trim();

  const appendOnlyEvent = isAppendOnlyMaintenanceEvent_(formType);
  const allowFirstGpmpSave = formType === "gpmp_master_record" && role === "shared" &&
    /^\d{4}$/.test(period) && logicalRecordId === getMaintenanceLogicalRecordId_(formType, role, period);

  const spreadsheet =
    SpreadsheetApp.openById(
      ITSM_DATABASE_ID
    );

  const sheetName =
    requireMaintenanceSheetNameForFormType_(
      formType
    );

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return { success: false, retryable: true, message: "The maintenance database is busy. Please try again." };
  }

  try {
    const sheet = getOrCreateMaintenanceSheetForFormType_(spreadsheet, formType);
    const historySheet = getOrCreateSheetWithHeaders_(
      spreadsheet,
      ITSM_MAINTENANCE_HISTORY_SHEET,
      getMaintenanceHistoryHeaders_()
    );
    const headerMap =
      getHeaderMap_(sheet);
    const idColumn =
      headerMap.Record_ID;
    const dataColumn =
      headerMap.Form_Data;

    if (!idColumn || !dataColumn) {
      return {
        success: false,
        message:
          "Maintenance database headers are incomplete."
      };
    }

    /*
     * Append-only plans patch the LATEST effective event row.
     * Legacy/non-event plans still patch the exact stable Record_ID.
     */
    const sourceRowNumber =
      appendOnlyEvent
        ? findLatestMaintenanceEventRow_(
            sheet,
            headerMap,
            formType,
            role,
            period
          )
        : findExactMaintenanceRecordRow_(
            sheet,
            idColumn,
            logicalRecordId
          );

    if (!sourceRowNumber && !allowFirstGpmpSave) {
      return {
        success: false,
        message:
          "Maintenance record was not found: " +
          logicalRecordId
      };
    }

    const currentRow =
      readMappedSheetRow_(
        sheet,
        sourceRowNumber,
        headerMap
      );

    let previousData;

    try {
      previousData =
        JSON.parse(
          String(
            currentRow?.record.Form_Data ||
            "{}"
          )
        );
    } catch (error) {
      return {
        success: false,
        message:
          "Stored maintenance form data is not valid JSON."
      };
    }

    if (
      !previousData ||
      typeof previousData !== "object" ||
      Array.isArray(previousData)
    ) {
      return {
        success: false,
        message:
          "Stored maintenance form structure is invalid."
      };
    }

    const retryKey = maintenanceWriteReceiptKey_(request, "patch");
    if (retryKey && previousData?.[ITSM_WEEKLY_BATCH_RECEIPTS]?.includes(retryKey)) {
      return { success: true, duplicate: true, formType, role, period,
        recordId: currentRow.record.Record_ID || logicalRecordId,
        lastUpdated: normalizeSheetDate_(currentRow.record.Last_Updated), data: previousData };
    }

    if (peripheralOnly) {
      const allowedRows = getPeripheralMaintenanceRows_(sheet, headerMap, formType);
      if (!patches.every(patch => isPeripheralMaintenancePatch_(patch, previousData, allowedRows, formType))) {
        return peripheralMaintenanceEditForbidden_();
      }
    }

    const patchResult =
      applyMaintenancePatchList_(
        previousData,
        patches
      );

    if (!patchResult.success) {
      return patchResult;
    }

    const updatedData = patchResult.data;
    const created = !sourceRowNumber;
    if (created) updatedData.year = Number(period);

    preserveMaintenanceWriteReceipts_(updatedData, previousData, retryKey);
    const now = new Date().toISOString();
    if (isITMaintenanceFormType_(formType)) {
      stampITMaintenanceOccurrences_(previousData, updatedData,
        normalizeSheetDate_(currentRow?.record.Last_Updated), now);
    }
    const serializedData =
      JSON.stringify(updatedData);

    if (
      serializedData.length >
      ITSM_MAINTENANCE_MAX_JSON_LENGTH
    ) {
      return {
        success: false,
        message:
          "Maintenance form data exceeds the configured backend limit."
      };
    }

    const readableSummary =
      buildMaintenanceReadableSummary_(
        updatedData,
        formType
      );

    const physicalRecordId =
      appendOnlyEvent
        ? createMaintenanceEventId_(
            formType,
            role,
            period
          )
        : logicalRecordId;

    const record = {
      Record_ID:
        physicalRecordId,
      Form_Type:
        formType,
      Form_Name: peripheralOnly ? formName : String(request.form_name || request.formName || formName),
      Role:
        role,
      Period:
        period,
      Saved_By:
        String(
          request.saved_by ||
          request.savedBy ||
          ""
        ),
      Saved_By_Role:
        String(
          request.saved_by_role ||
          request.savedByRole ||
          ""
        ),
      Prepared_By:
        readableSummary.preparedBy,
      Approved_By:
        readableSummary.approvedBy,
      Item_Count:
        readableSummary.itemCount,
      Completed_Items:
        readableSummary.completedItems,
      Pending_Items:
        readableSummary.pendingItems,
      Progress_Status:
        readableSummary.progressStatus,
      Data_Summary:
        readableSummary.dataSummary,
      Form_Data:
        serializedData,
      Last_Updated:
        now
    };

    const appendRow = appendOnlyEvent || created;
    const targetRowNumber = appendRow ? sheet.getLastRow() + 1 : sourceRowNumber;
    const saveAction = created ? "Created" : appendOnlyEvent ? "Appended" : "Updated";
    if (created) record.Created_At = now;
    if (appendOnlyEvent) invalidateWeeklyCurrentRow_(formType, role, period);
    writeMappedSheetRow_(sheet, targetRowNumber, headerMap, record, appendRow ? null : currentRow.values);

    const historyResult =
      appendMaintenanceFormHistory_(
        historySheet,
        record,
        updatedData,
        previousData,
        saveAction,
        now
      );

    SpreadsheetApp.flush();
    rememberWeeklyCurrentRow_(record, targetRowNumber);

    const realtime =
      bumpRealtimeRevisions_(
        [
          "maintenance",
          "dashboard"
        ],
        {
          lockAlreadyHeld: true,
          action:
            appendOnlyEvent
              ? "maintenance.patch.event.appended"
              : "maintenance.form.patched",
          recordId:
            physicalRecordId,
          actor:
            record.Saved_By,
          actorRole:
            record.Saved_By_Role
        }
      );

    auditLogMaintenanceChanges_({
      previousData: previousData,
      currentData: updatedData,
      request: request,
      formType: formType,
      formName: record.Form_Name,
      recordId: logicalRecordId,
      period: period,
      options: { lockAlreadyHeld: true }
    });

    const result = {
      success: true,
      found: true,
      recordId:
        physicalRecordId,
      logicalRecordId:
        logicalRecordId,
      formType:
        formType,
      formName:
        record.Form_Name,
      role:
        role,
      period:
        period,
      savedBy:
        record.Saved_By,
      savedByRole:
        record.Saved_By_Role,
      createdAt: appendRow ? now : normalizeSheetDate_(currentRow.record.Created_At),
      lastUpdated:
        now,
      sourceSheet:
        sheetName,
      data:
        updatedData
    };

    putCachedMaintenanceRecord_(
      result
    );

    return {
      success: true,
      recordId:
        physicalRecordId,
      logicalRecordId:
        logicalRecordId,
      formType:
        formType,
      role:
        role,
      period:
        period,
      lastUpdated:
        now,
      saveAction:
        saveAction,
      appended:
        appendOnlyEvent,
      patched:
        patches.length,
      sourceSheet:
        sheetName,
      historyLogged:
        true,
      historyId:
        historyResult.historyId,
      changeSummary:
        historyResult.changeSummary,
      data:
        updatedData,
      message:
        appendOnlyEvent
          ? (
              formName +
              " patch appended as a new event row in " +
              sheetName +
              "."
            )
          : (
              formName +
              " updated in the database."
            ),
      realtime:
        realtime
    };
  } catch (error) {
    return {
      success: false,
      message:
        "Maintenance patch failed: " +
        error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}

function normalizeITMaintenancePeriodKey_(frequency, periodKey) {
  const freq = String(frequency || "").trim().toLowerCase();
  const key = String(periodKey || "").trim();
  if (freq === "d") return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : "";
  if (freq === "w") return /^\d{4}-\d{2}-W[1-5]$/.test(key) ? key : "";
  if (freq === "m") return /^\d{4}-M(?:0[1-9]|1[0-2])$/.test(key) ? key : "";
  if (freq === "q") return /^\d{4}-Q[1-4]$/.test(key) ? key : "";
  if (freq === "s") return /^\d{4}-S[1-2]$/.test(key) ? key : "";
  if (freq === "a") return /^\d{4}-CY$/.test(key) ? key : "";
  return "";
}
function saveWeeklyMaintenanceFrequencyBatch(payload) {
  return saveMaintenanceFrequencyBatch({ ...payload, formType: "weekly_monitoring", form_type: "weekly_monitoring" });
}

function saveMaintenanceFrequencyBatch(payload) {
  const request = payload || {};
  const formType = String(request.form_type || request.formType || "").trim();
  const period = normalizeMaintenancePeriod_(request.period);
  const role = normalizeMaintenanceRole_(request.role);
  const batchId = String(request.batchId || "");
  const housekeeping = formType === "housekeeping_maintenance_schedule";
  if (!isMaintenanceFrequencyOccurrenceFormType_(formType) || role !== "shared" || !period) {
    return { success: false, message: "Invalid maintenance form or period for this batch." };
  }
  if (formType === "weekly_monitoring") {
    const parsed = new Date(period + "T00:00:00Z");
    if (!weeklyCurrentIndexKey_(formType, role, period) || !isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== period || parsed.getUTCDay() !== 1) {
      return { success: false, message: "Select a valid Weekly Monday period." };
    }
  }
  if (!/^[A-Za-z0-9-]{16,80}$/.test(batchId) || !Array.isArray(request.changes) ||
      !request.changes.length || request.changes.length > 100) {
    return { success: false, message: "Invalid maintenance frequency batch." };
  }
  const frequencies = housekeeping ? ["d", "w", "m", "q", "s", "a"] : ITSM_IT_MAINTENANCE_ACTIVE_FREQUENCIES;
  const changes = new Map();
  for (const change of request.changes) {
    const rowKey = String(change?.rowKey || "").trim();
    const frequency = String(change?.frequency || change?.freq || "").trim().toLowerCase();
    const periodKey = normalizeITMaintenancePeriodKey_(frequency, change?.periodKey);
    const status = change?.status;
    if (!/^[A-Za-z0-9_:-]{1,180}$/.test(rowKey) || isUnsafeMaintenancePatchKey_(rowKey) ||
        !frequencies.includes(frequency) || !periodKey || !["", "checked", "x"].includes(status)) {
      return { success: false, message: "Invalid maintenance frequency change." };
    }
    const item = { rowKey, frequency, periodKey, status, auditTask: change.auditTask };
    if (housekeeping) {
      item.rowId = String(change.rowId || rowKey);
      item.componentIndex = change.componentIndex;
      item.taskIndex = change.taskIndex;
    }
    changes.set(JSON.stringify([rowKey, frequency, periodKey]), item);
  }
  const list = Array.from(changes.values());
  return saveITMaintenanceFrequencyPeriod(
    { ...request, ...list[0], formType, form_type: formType, role, period },
    { id: batchId, changes: list, retry: request.retry === true }
  );
}

function applyMaintenanceFrequencyOccurrence_(data, rowKey, frequency, periodKey, status) {
  const periods = data.__frequencyPeriods;
  if (!periods[rowKey] || typeof periods[rowKey] !== "object" || Array.isArray(periods[rowKey])) {
    periods[rowKey] = {};
  }
  if (!periods[rowKey][frequency] || typeof periods[rowKey][frequency] !== "object" ||
      Array.isArray(periods[rowKey][frequency])) {
    periods[rowKey][frequency] = {};
  }
  // Keep an explicit clear when another record still contains an older mark.
  periods[rowKey][frequency][periodKey] = status;
  data[rowKey + ":" + frequency] = status;
}

function applyHousekeepingFrequencyOccurrence_(data, request) {
  const { frequency, periodKey, status } = request;
  const componentIndex = Number(request.componentIndex);
  const taskIndex = Number(request.taskIndex);

  if (
    !Number.isInteger(componentIndex) ||
    componentIndex < 0 ||
    !Number.isInteger(taskIndex) ||
    taskIndex < 0
  ) {
    return {
      success: false,
      message: "Housekeeping component/task target is invalid."
    };
  }

  /*
   * HOUSEKEEPING OCCURRENCE SELF-HEAL PASS 95
   *
   * Older occurrence events may be structurally partial and contain only
   * __frequencyPeriods. Because the database is append-only, that partial
   * event can become the latest logical record. Do not reject the next
   * occurrence merely because data.rows is absent.
   *
   * The frontend now sends baseData containing a normalized full
   * Housekeeping state. Use it to restore rows[] while preserving the
   * latest event's occurrence history and metadata.
   */
  let requestBaseData = request.baseData || request.base_data || null;

  if (typeof requestBaseData === "string") {
    try {
      requestBaseData = JSON.parse(requestBaseData);
    } catch (error) {
      requestBaseData = null;
    }
  }

  /* Housekeeping frequency maps are indexed by component/task position.
   * A new master task may shift those positions. Rebuild the dated layout
   * from the client's current structure, transferring existing statuses
   * by immutable task ID so no other task inherits the wrong checkmark. */
  if (Array.isArray(data.rows) &&
      requestBaseData && Array.isArray(requestBaseData.rows)) {
    const idsOf = function (rows) {
      return JSON.stringify(rows.map(function (component) {
        return [String(component && component.id || ""),
          (component && Array.isArray(component.tasks) ? component.tasks : [])
            .map(function (task) { return String(task && task.id || ""); })];
      }));
    };
    if (idsOf(data.rows) !== idsOf(requestBaseData.rows)) {
      const byTaskId = {};
      data.rows.forEach(function (component, oldComponentIndex) {
        (component && Array.isArray(component.tasks) ? component.tasks : [])
          .forEach(function (task, oldTaskIndex) {
            const id = String(task && task.id || "").trim();
            if (!id) return;
            byTaskId[id] = {
              checks: cloneMaintenanceObject_(task.checks || {}),
              periods: cloneMaintenanceObject_(
                data.__frequencyPeriods &&
                data.__frequencyPeriods[String(oldComponentIndex)] &&
                data.__frequencyPeriods[String(oldComponentIndex)][String(oldTaskIndex)] || {})
            };
          });
      });
      const rebuilt = cloneMaintenanceObject_(requestBaseData);
      if (!rebuilt.__frequencyPeriods ||
          typeof rebuilt.__frequencyPeriods !== "object") {
        rebuilt.__frequencyPeriods = {};
      }
      rebuilt.rows.forEach(function (component, newComponentIndex) {
        (component && Array.isArray(component.tasks) ? component.tasks : [])
          .forEach(function (task, newTaskIndex) {
            const prior = byTaskId[String(task && task.id || "").trim()];
            if (!prior) return;
            task.checks = Object.assign({}, task.checks || {}, prior.checks);
            const compKey = String(newComponentIndex);
            const taskKey = String(newTaskIndex);
            if (!rebuilt.__frequencyPeriods[compKey]) {
              rebuilt.__frequencyPeriods[compKey] = {};
            }
            const current = rebuilt.__frequencyPeriods[compKey][taskKey] || {};
            const merged = Object.assign({}, current);
            Object.keys(prior.periods || {}).forEach(function (freq) {
              merged[freq] = Object.assign({}, current[freq] || {}, prior.periods[freq] || {});
            });
            rebuilt.__frequencyPeriods[compKey][taskKey] = merged;
          });
      });
      Object.keys(data).forEach(function (key) {
        if (key !== "rows" && key !== "__frequencyPeriods") {
          rebuilt[key] = cloneMaintenanceObject_(data[key]);
        }
      });
      Object.keys(data).forEach(function (key) { delete data[key]; });
      Object.keys(rebuilt).forEach(function (key) { data[key] = rebuilt[key]; });
    }
  }

  if (
    (
      !Array.isArray(data.rows) ||
      !data.rows[componentIndex] ||
      !Array.isArray(data.rows[componentIndex].tasks) ||
      !data.rows[componentIndex].tasks[taskIndex]
    ) &&
    requestBaseData &&
    typeof requestBaseData === "object" &&
    !Array.isArray(requestBaseData) &&
    Array.isArray(requestBaseData.rows)
  ) {
    const healed = cloneMaintenanceObject_(requestBaseData);

    /*
     * Preserve the latest occurrence map if it is newer/more complete
     * than the base state supplied by the browser.
     */
    if (
      data.__frequencyPeriods &&
      typeof data.__frequencyPeriods === "object" &&
      !Array.isArray(data.__frequencyPeriods)
    ) {
      healed.__frequencyPeriods =
        cloneMaintenanceObject_(data.__frequencyPeriods);
    }

    Object.keys(data).forEach(function(key) {
      if (key === "rows" || key === "__frequencyPeriods") return;
      healed[key] = cloneMaintenanceObject_(data[key]);
    });

    Object.keys(data).forEach(function(key) {
      delete data[key];
    });
    Object.keys(healed).forEach(function(key) {
      data[key] = healed[key];
    });
  }

  if (
    !Array.isArray(data.rows) ||
    !data.rows[componentIndex] ||
    !Array.isArray(data.rows[componentIndex].tasks) ||
    !data.rows[componentIndex].tasks[taskIndex]
  ) {
    return {
      success: false,
      message:
        "Housekeeping occurrence could not restore the full saved structure. Reload Housekeeping and try again."
    };
  }

  const requestedTaskId = String(request.rowId || "").trim();
  if (requestedTaskId && requestedTaskId.indexOf("hk-") !== 0 &&
      String(data.rows[componentIndex].tasks[taskIndex].id || "").trim() !== requestedTaskId) {
    return {
      success: false,
      message: "Housekeeping task positions changed. Reload the latest maintenance structure before saving this occurrence."
    };
  }

  const componentKey = String(componentIndex);
  const taskKey = String(taskIndex);

  data.__frequencyPeriods[componentKey] =
    data.__frequencyPeriods[componentKey] &&
    typeof data.__frequencyPeriods[componentKey] === "object" &&
    !Array.isArray(data.__frequencyPeriods[componentKey])
      ? data.__frequencyPeriods[componentKey]
      : {};

  data.__frequencyPeriods[componentKey][taskKey] =
    data.__frequencyPeriods[componentKey][taskKey] &&
    typeof data.__frequencyPeriods[componentKey][taskKey] === "object" &&
    !Array.isArray(data.__frequencyPeriods[componentKey][taskKey])
      ? data.__frequencyPeriods[componentKey][taskKey]
      : {};

  data.__frequencyPeriods[componentKey][taskKey][frequency] =
    data.__frequencyPeriods[componentKey][taskKey][frequency] &&
    typeof data.__frequencyPeriods[componentKey][taskKey][frequency] === "object" &&
    !Array.isArray(data.__frequencyPeriods[componentKey][taskKey][frequency])
      ? data.__frequencyPeriods[componentKey][taskKey][frequency]
      : {};

  if (status) {
    data.__frequencyPeriods[componentKey][taskKey][frequency][periodKey] = status;
  } else {
    delete data.__frequencyPeriods[componentKey][taskKey][frequency][periodKey];
  }

  if (
    !data.rows[componentIndex].tasks[taskIndex].checks ||
    typeof data.rows[componentIndex].tasks[taskIndex].checks !== "object"
  ) {
    data.rows[componentIndex].tasks[taskIndex].checks = {};
  }

  data.rows[componentIndex].tasks[taskIndex].checks[frequency] = status;
  return { success: true };
}

function saveITMaintenanceFrequencyPeriod(payload, batch) {
  const request = payload || {};
  const formType = String(
    request.form_type ||
    request.formType ||
    ""
  ).trim();
  const role =
    normalizeMaintenanceRole_(
      request.role
    );
  const period =
    normalizeMaintenancePeriod_(
      request.period
    );
  const rowKey = String(
    request.rowKey ||
    request.row_key ||
    ""
  ).trim();
  const frequency = String(
    request.frequency ||
    request.freq ||
    ""
  ).trim().toLowerCase();
  const periodKey =
    normalizeITMaintenancePeriodKey_(
      frequency,
      request.periodKey ||
      request.period_key ||
      ""
    );
  const status =
    normalizeMaintenanceStatus_(
      request.status
    );
  const peripheralOnly = isRestrictedITMaintenanceEditor_(formType, request);
  if (peripheralOnly && (role !== "shared" || /^STRUCTURE(?:-|$)/i.test(period))) {
    return peripheralMaintenanceEditForbidden_();
  }

  if (
    !isMaintenanceFrequencyOccurrenceFormType_(
      formType
    )
  ) {
    return {
      success: false,
      message:
        "Unsupported maintenance frequency occurrence form type."
    };
  }

  if (!period || !/^[A-Za-z0-9_:-]{1,180}$/.test(rowKey) || isUnsafeMaintenancePatchKey_(rowKey)) {
    return {
      success: false,
      message:
        "Maintenance period and row key are required."
    };
  }

  const allowedOccurrenceFrequencies =
    formType === "housekeeping_maintenance_schedule"
      ? ["d", "w", "m", "q", "s", "a"]
      : ITSM_IT_MAINTENANCE_ACTIVE_FREQUENCIES;

  if (
    allowedOccurrenceFrequencies.indexOf(
      frequency
    ) === -1 ||
    !periodKey
  ) {
    return {
      success: false,
      message:
        "Invalid maintenance frequency/period."
    };
  }

  const logicalRecordId =
    getMaintenanceLogicalRecordId_(
      formType,
      role,
      period
    );

  const appendOnlyEvent =
    isAppendOnlyMaintenanceEvent_(
      formType
    );

  const lock =
    LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return {
      success: false,
      retryable: !!batch,
      message: "The maintenance database is busy. Please try again."
    };
  }

  try {
    const spreadsheet =
      SpreadsheetApp.openById(
        ITSM_DATABASE_ID
      );
    const sheetName =
      requireMaintenanceSheetNameForFormType_(
        formType
      );
    const sheet =
      getOrCreateMaintenanceSheetForFormType_(
        spreadsheet,
        formType
      );
    const historySheet =
      getOrCreateSheetWithHeaders_(
        spreadsheet,
        ITSM_MAINTENANCE_HISTORY_SHEET,
        getMaintenanceHistoryHeaders_()
      );

    const headerMap =
      getHeaderMap_(sheet);
    if (peripheralOnly) {
      const allowedRows = getPeripheralMaintenanceRows_(sheet, headerMap, formType);
      const targets = batch ? batch.changes.map(change => change.rowKey) : [rowKey];
      if (!targets.every(key => allowedRows.has(key))) return peripheralMaintenanceEditForbidden_();
    }
    const idColumn =
      headerMap.Record_ID;
    const dataColumn =
      headerMap.Form_Data;

    let currentRowNumber = 0;

    if (appendOnlyEvent) {
      currentRowNumber =
        findLatestMaintenanceEventRow_(
          sheet,
          headerMap,
          formType,
          role,
          period
        );
    } else {
      currentRowNumber =
        findExactMaintenanceRecordRow_(
          sheet,
          idColumn,
          logicalRecordId
        );
    }

    let currentRow = null;
    let previousData = {};

    if (currentRowNumber) {
      currentRow =
        readMappedSheetRow_(
          sheet,
          currentRowNumber,
          headerMap
        );

      if (
        dataColumn &&
        currentRow
      ) {
        const serialized = String(currentRow.record.Form_Data || "").trim();

        if (serialized) {
          try {
            const parsed =
              JSON.parse(serialized);

            if (
              parsed &&
              typeof parsed ===
                "object" &&
              !Array.isArray(parsed)
            ) {
              previousData = parsed;
            }
          } catch (error) {
            return {
              success: false,
              message:
                "Stored maintenance form data is not valid JSON."
            };
          }
        }
      }
    }

    const receipts = Array.isArray(previousData[ITSM_WEEKLY_BATCH_RECEIPTS])
      ? previousData[ITSM_WEEKLY_BATCH_RECEIPTS] : [];
    const previousUpdatedAt = normalizeSheetDate_(currentRow?.record?.Last_Updated);
    const noopReceipt = batch && (formType === "weekly_monitoring" ? period : logicalRecordId) + ":" + batch.id;
    const replayedBatch = batch && (receipts.includes(batch.id) ||
      (batch.retry && (
        getWeeklyNoopReceipts_().includes(noopReceipt) ||
        findExactMaintenanceRecordRow_(sheet, idColumn, logicalRecordId + ":evt:batch:" + batch.id)
      )));
    if (replayedBatch) {
      if (currentRow) rememberWeeklyCurrentRow_(currentRow.record, currentRowNumber);
      return {
        success: true, duplicate: true, period,
        data: { __frequencyPeriods: {}, ...previousData },
        recordId: currentRow?.record?.Record_ID || logicalRecordId, lastUpdated: previousUpdatedAt
      };
    }

    const previousOccurrenceStatus = auditGetMaintenanceOccurrenceStatus_(
      previousData,
      formType,
      rowKey,
      frequency,
      periodKey,
      request
    );

    const data =
      cloneMaintenanceObject_(
        previousData
      );

    if (
      !data.__frequencyPeriods ||
      typeof data.__frequencyPeriods !== "object" ||
      Array.isArray(data.__frequencyPeriods)
    ) {
      data.__frequencyPeriods = cloneMaintenanceObject_(data.frequency_periods);
    }

    let changedOccurrences = [];
    if (batch) {
      changedOccurrences = batch.changes.map(function (change) {
        const previous = formType === "housekeeping_maintenance_schedule"
          ? auditGetMaintenanceOccurrenceStatus_(previousData, formType, change.rowKey, change.frequency, change.periodKey, change)
          : normalizeMaintenanceStatus_((previousData.__frequencyPeriods || previousData.frequency_periods)?.[change.rowKey]?.[change.frequency]?.[change.periodKey] ??
            (formType === "it_daily_monitoring" && change.frequency === "d" && change.periodKey === period
              ? previousData[change.rowKey + ":d"] : ""));
        return { ...change, previous };
      }).filter(function (change) {
        return isITMaintenanceFormType_(formType) || change.status !== change.previous;
      });
      if (!changedOccurrences.length) {
        if (currentRow) rememberWeeklyCurrentRow_(currentRow.record, currentRowNumber);
        PropertiesService.getScriptProperties().setProperty(
          ITSM_WEEKLY_NOOP_RECEIPTS, JSON.stringify(getWeeklyNoopReceipts_().concat(noopReceipt).slice(-60))
        );
        return {
          success: true, unchanged: true, period, data,
          recordId: currentRow?.record?.Record_ID || logicalRecordId,
          lastUpdated: previousUpdatedAt
        };
      }
      for (const change of changedOccurrences) {
        if (formType === "housekeeping_maintenance_schedule") {
          const applied = applyHousekeepingFrequencyOccurrence_(data, { ...request, ...change });
          if (!applied.success) return applied;
        } else {
          if (formType === "it_daily_monitoring" && change.frequency === "s") {
            const periods = data.__frequencyPeriods[change.rowKey]?.s;
            if (periods) delete periods[change.periodKey.replace(/-S([12])$/, "-H$1")];
          }
          applyMaintenanceFrequencyOccurrence_(data, change.rowKey, change.frequency, change.periodKey, change.status);
        }
      }
      data[ITSM_WEEKLY_BATCH_RECEIPTS] = receipts.concat(batch.id).slice(-80);
    } else if (formType === "housekeeping_maintenance_schedule") {
      const applied = applyHousekeepingFrequencyOccurrence_(data, { ...request, rowKey, frequency, periodKey, status });
      if (!applied.success) return applied;
    } else {
      if (formType === "it_daily_monitoring" && frequency === "s") {
        const legacyKey = periodKey.replace(/-S([12])$/, "-H$1");
        const savedPeriods = data.__frequencyPeriods?.[rowKey]?.s;
        if (savedPeriods) delete savedPeriods[legacyKey];
      }
      applyMaintenanceFrequencyOccurrence_(data, rowKey, frequency, periodKey, status);
    }

    const now = new Date().toISOString();
    if (isITMaintenanceFormType_(formType)) {
      stampITMaintenanceOccurrences_(previousData, data, previousUpdatedAt, now,
        batch ? changedOccurrences : [{ rowKey, frequency, periodKey }]);
    }
    const serializedData =
      JSON.stringify(data);

    if (
      serializedData.length >
      ITSM_MAINTENANCE_MAX_JSON_LENGTH
    ) {
      return {
        success: false,
        message:
          "Maintenance form data exceeds the configured backend limit."
      };
    }

    const formName =
      ITSM_MAINTENANCE_FORM_NAMES[
        formType
      ] || formType;
    const readableSummary =
      buildMaintenanceReadableSummary_(
        data,
        formType
      );

    const physicalRecordId =
      batch ? logicalRecordId + ":evt:batch:" + batch.id : appendOnlyEvent
        ? createMaintenanceEventId_(
            formType,
            role,
            period
          )
        : logicalRecordId;

    const record = {
      Record_ID:
        physicalRecordId,
      Form_Type:
        formType,
      Form_Name:
        formName,
      Role:
        role,
      Period:
        period,
      Saved_By:
        String(
          request.saved_by ||
          request.savedBy ||
          ""
        ),
      Saved_By_Role:
        String(
          request.saved_by_role ||
          request.savedByRole ||
          ""
        ),
      Prepared_By:
        readableSummary.preparedBy,
      Approved_By:
        readableSummary.approvedBy,
      Item_Count:
        readableSummary.itemCount,
      Completed_Items:
        readableSummary.completedItems,
      Pending_Items:
        readableSummary.pendingItems,
      Progress_Status:
        readableSummary.progressStatus,
      Data_Summary:
        readableSummary.dataSummary,
      Form_Data:
        serializedData,
      Last_Updated:
        now
    };

    let rowNumber = 0;
    let saveAction = "Created";
    let historyResult;
    if (batch) {
      saveAction = currentRowNumber ? "Appended" : "Created";
      const actor = auditActorFrom_(request, record.Saved_By, record.Saved_By_Role);
      // Stage history and audit first. A retry can resume these writes by ID
      // before the snapshot and its receipt become visible to readers.
      historyResult = appendMaintenanceFormHistory_(
        historySheet, record, data, previousData, saveAction, now,
        { id: (formType === "weekly_monitoring" ? "weekly-batch-" : "frequency-batch-") + batch.id, skipFormatting: true, retry: batch.retry }
      );
      writeMaintenanceFrequencyAuditBatch_(spreadsheet, changedOccurrences, actor, logicalRecordId, period, data, batch, formType);
    }

    if (appendOnlyEvent) {
      invalidateWeeklyCurrentRow_(formType, role, period);
      record.Created_At = now;
      rowNumber =
        sheet.getLastRow() + 1;

      writeMappedSheetRow_(
        sheet,
        rowNumber,
        headerMap,
        record,
        null
      );

      saveAction =
        currentRowNumber
          ? "Appended"
          : "Created";
    } else if (
      currentRowNumber
    ) {
      rowNumber =
        currentRowNumber;
      saveAction =
        "Updated";

      writeMappedSheetRow_(
        sheet,
        rowNumber,
        headerMap,
        record,
        currentRow &&
        currentRow.values
      );
    } else {
      record.Created_At = now;
      rowNumber =
        sheet.getLastRow() + 1;

      writeMappedSheetRow_(
        sheet,
        rowNumber,
        headerMap,
        record,
        null
      );
    }

    if (rowNumber === 2 && !batch) {
      formatMaintenanceFormSheet_(
        sheet
      );
    }

    if (!historyResult) {
      historyResult = appendMaintenanceFormHistory_(historySheet, record, data, previousData, saveAction, now);
    }

    SpreadsheetApp.flush();
    rememberWeeklyCurrentRow_(record, rowNumber);

    let realtime;
    try {
      realtime = bumpRealtimeRevisions_(
        [
          "maintenance",
          "dashboard"
        ],
        {
          lockAlreadyHeld: true,
          action:
            appendOnlyEvent
              ? "maintenance.frequency.event.appended"
              : "maintenance.frequency.updated",
          recordId:
            physicalRecordId,
          actor:
            record.Saved_By,
          actorRole:
            record.Saved_By_Role
        }
      );

    } catch (error) {
      if (!batch) throw error;
      console.warn("Maintenance frequency was committed but realtime revision could not be advanced.");
    }

    const occurrenceActor = auditActorFrom_(request, record.Saved_By, record.Saved_By_Role);
    const occurrenceNewDisplay = auditStatusDisplay_(status);
    const occurrenceOldDisplay = auditStatusDisplay_(previousOccurrenceStatus);
    if (!batch && previousOccurrenceStatus !== status) {
      const task = auditOccurrenceTask_(data, rowKey, request.auditTask,
        formType === "housekeeping_maintenance_schedule" ? request : null);
      const occurrenceLabel = task.taskName || task.specific || "maintenance check";
      auditSafeWrite_({
        actorContext: request, user: occurrenceActor.user, role: occurrenceActor.role, userId: occurrenceActor.userId,
        module: formName, category: "Maintenance",
        action: occurrenceNewDisplay === "blank" ? "Cleared Maintenance Item" : "Updated Maintenance Frequency",
        eventCode: occurrenceNewDisplay === "blank" ? "maintenance.status.cleared" : "maintenance.frequency.updated",
        recordId: logicalRecordId, fieldPath: rowKey + ":" + frequency + ":" + periodKey,
        oldValue: occurrenceOldDisplay, newValue: occurrenceNewDisplay,
        details: (occurrenceNewDisplay === "blank" ? "Cleared" : "Changed") + " " + (occurrenceLabel || rowKey) + " " + frequency.toUpperCase() + " occurrence for " + periodKey + (occurrenceNewDisplay === "blank" ? "." : " from " + occurrenceOldDisplay + " to " + occurrenceNewDisplay + "."),
        source: occurrenceActor.source, severity: occurrenceNewDisplay === "X" ? "Warning" : (occurrenceNewDisplay === "✓" ? "Success" : "Info"),
        metadata: { formType, period, frequency, periodKey, rowKey, ...task }
      });
    }

    const currentResult = {
      success: true,
      found: true,
      recordId:
        physicalRecordId,
      logicalRecordId:
        logicalRecordId,
      formType:
        formType,
      formName:
        formName,
      role:
        role,
      period:
        period,
      savedBy:
        record.Saved_By,
      savedByRole:
        record.Saved_By_Role,
      createdAt:
        now,
      lastUpdated:
        now,
      sourceSheet:
        sheetName,
      data:
        data
    };

    putCachedMaintenanceRecord_(
      currentResult
    );

    return {
      success: true,
      recordId:
        physicalRecordId,
      logicalRecordId:
        logicalRecordId,
      formType:
        formType,
      role:
        role,
      period:
        period,
      rowKey:
        rowKey,
      frequency:
        frequency,
      periodKey:
        periodKey,
      status:
        status,
      lastUpdated:
        now,
      saveAction:
        saveAction,
      appended:
        appendOnlyEvent,
      sourceSheet:
        sheetName,
      historyLogged:
        true,
      historyId:
        historyResult.historyId,
      changeSummary:
        historyResult.changeSummary,
      data:
        data,
      message:
        appendOnlyEvent
          ? (
              formName +
              " occurrence appended as a new event row."
            )
          : (
              formName +
              " occurrence updated atomically in " +
              sheetName +
              "."
            ),
      realtime:
        realtime
    };
  } catch (error) {
    return {
      success: false,
      retryable: !!batch,
      message:
        "IT maintenance occurrence save failed: " +
        error.toString()
    };
  } finally {
    lock.releaseLock();
  }
}

function getITMaintenanceMonitoring(parameters) {
  const request = parameters || {};
  const year = String(
    request.year || ""
  ).trim();
  let boundaryWeek = "";
  if (/^\d{4}$/.test(year)) {
    const firstDay = new Date(year + "-01-01T00:00:00Z");
    const daysSinceMonday = (firstDay.getUTCDay() + 6) % 7;
    if (daysSinceMonday) {
      firstDay.setUTCDate(1 - daysSinceMonday);
      boundaryWeek = firstDay.toISOString().slice(0, 10);
    }
  }
  const spreadsheet =
    SpreadsheetApp.openById(
      ITSM_DATABASE_ID
    );
  const warnings = [];
  const records = [];

  ITSM_IT_MAINTENANCE_FORM_TYPES.forEach(
    function (formType) {
      const sheet =
        getExistingMaintenanceSheetForFormType_(
          spreadsheet,
          formType
        );

      if (
        !sheet ||
        sheet.getLastRow() < 2
      ) {
        return;
      }

      const currentRecords = [];

      readSheetObjects_(sheet)
        .filter(function (row) {
          if (
            String(
              row.Form_Type || ""
            ).trim() !== formType
          ) {
            return false;
          }

          if (
            normalizeMaintenanceRole_(
              row.Role || "shared"
            ) !== "shared"
          ) {
            return false;
          }

          if (!year) {
            return true;
          }

          const period =
            normalizeMaintenancePeriod_(
              row.Period
            );

          return (
            period === year ||
            (formType === "weekly_monitoring" && boundaryWeek && period === boundaryWeek) ||
            period.indexOf(
              year + "-"
            ) === 0
          );
        })
        .forEach(function (row) {
          try {
            currentRecords.push({
              recordId:
                String(
                  row.Record_ID || ""
                ),
              logicalRecordId:
                getMaintenanceLogicalRecordId_(
                  formType,
                  row.Role || "shared",
                  row.Period
                ),
              formType:
                formType,
              formName:
                String(
                  row.Form_Name ||
                  ITSM_MAINTENANCE_FORM_NAMES[
                    formType
                  ] ||
                  ""
                ),
              role:
                String(
                  row.Role || "shared"
                ),
              period:
                normalizeMaintenancePeriod_(
                  row.Period
                ),
              savedBy:
                String(
                  row.Saved_By || ""
                ),
              savedByRole:
                String(
                  row.Saved_By_Role || ""
                ),
              lastUpdated:
                normalizeSheetDate_(
                  row.Last_Updated
                ),
              sourceSheet:
                getMaintenanceSheetNameForFormType_(
                  formType
                ),
              data:
                JSON.parse(
                  String(
                    row.Form_Data ||
                    "{}"
                  )
                )
            });
          } catch (error) {
            warnings.push(
              "Invalid JSON in " +
              getMaintenanceSheetNameForFormType_(
                formType
              ) +
              " record " +
              String(
                row.Record_ID ||
                "unknown"
              ) +
              "."
            );
          }
        });

      const effectiveRecords =
        isAppendOnlyMaintenanceEvent_(
          formType
        )
          ? collapseLatestMaintenanceEventRecords_(
              currentRecords
            )
          : currentRecords;

      effectiveRecords.forEach(
        function (record) {
          records.push(record);
        }
      );
    }
  );

  records.sort(function (a, b) {
    return String(
      b.lastUpdated || ""
    ).localeCompare(
      String(
        a.lastUpdated || ""
      )
    );
  });

  return {
    success: true,
    year: year,
    records: records,
    total: records.length,
    warnings: warnings,
    dailyStorageMode:
      "append-only-daily-weekly-collapsed-to-latest"
  };
}

function getMaintenanceForm(parameters) {
  const request = parameters || {};
  const recordId = String(
    request.recordId || ""
  ).trim();
  let formType = String(
    request.formType ||
    request.form_type ||
    ""
  ).trim();
  const role = normalizeMaintenanceRole_(request.role);
  const period =
    normalizeMaintenancePeriod_(request.period);

  if (!formType && recordId) {
    formType = String(
      recordId.split(":")[0] || ""
    ).trim();
  }

  if (!ITSM_MAINTENANCE_FORM_NAMES[formType]) {
    return {
      success: false,
      message:
        "A valid maintenance form type is required."
    };
  }

  const appendOnlyEvent =
    isAppendOnlyMaintenanceEvent_(formType);

  const bypassCache = appendOnlyEvent || shouldBypassReadCache_(request);

  if (
    recordId &&
    !bypassCache
  ) {
    const cached =
      getCachedMaintenanceRecord_(recordId);

    if (
      cached &&
      cached.formType === formType
    ) {
      return cached;
    }
  }

  const spreadsheet =
    SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheetName =
    getMaintenanceSheetNameForFormType_(formType);
  const sheet =
    getExistingMaintenanceSheetForFormType_(
      spreadsheet,
      formType
    );

  if (!sheet || sheet.getLastRow() < 2) {
    return {
      success: true,
      found: false,
      data: null,
      sourceSheet: sheetName
    };
  }

  let selected = null;

  if (appendOnlyEvent) {
    /*
     * Daily/Weekly callers may still send the logical base Record_ID. Ignore exact
     * physical ID matching and resolve the latest event for Role + Period.
     */
    const targetPeriod =
      period ||
      normalizeMaintenancePeriod_(
        recordId.split(":").slice(2, 3)[0] || ""
      );

    const headerMap = getHeaderMap_(sheet);
    const rowNumber =
      findLatestMaintenanceEventRow_(
        sheet,
        headerMap,
        formType,
        role,
        targetPeriod
      );

    if (rowNumber) {
      const row =
        readMappedSheetRow_(
          sheet,
          rowNumber,
          headerMap
        );

      selected = row
        ? row.record
        : null;
    }
  } else if (recordId) {
    const headerMap = getHeaderMap_(sheet);
    const rowNumber =
      findExactMaintenanceRecordRow_(
        sheet,
        headerMap.Record_ID,
        recordId
      );

    if (!rowNumber) {
      return {
        success: true,
        found: false,
        data: null,
        sourceSheet: sheetName
      };
    }

    const row =
      readMappedSheetRow_(
        sheet,
        rowNumber,
        headerMap
      );

    selected = row
      ? row.record
      : null;
  } else {
    const matches =
      readSheetObjects_(sheet).filter(
        function (row) {
          const sameForm =
            String(
              row.Form_Type || ""
            ).trim() === formType;

          const sameRole =
            normalizeMaintenanceRole_(
              row.Role || "shared"
            ) === role;

          const samePeriod =
            !period ||
            normalizeMaintenancePeriod_(
              row.Period
            ) === period;

          return (
            sameForm &&
            sameRole &&
            samePeriod
          );
        }
      );

    matches.sort(function (a, b) {
      const byUpdated =
        String(
          b.Last_Updated || ""
        ).localeCompare(
          String(
            a.Last_Updated || ""
          )
        );

      if (byUpdated) return byUpdated;

      return String(
        b.Record_ID || ""
      ).localeCompare(
        String(
          a.Record_ID || ""
        )
      );
    });

    selected = matches[0] || null;
  }

  if (!selected) {
    return {
      success: true,
      found: false,
      data: null,
      sourceSheet: sheetName
    };
  }

  let data;

  try {
    data = JSON.parse(
      String(
        selected.Form_Data || "{}"
      )
    );
  } catch (error) {
    return {
      success: false,
      found: false,
      data: null,
      sourceSheet: sheetName,
      message:
        "Stored maintenance form data is not valid JSON."
    };
  }

  const logicalRecordId =
    getMaintenanceLogicalRecordId_(
      formType,
      selected.Role || role,
      selected.Period || period
    );

  const result = {
    success: true,
    found: true,
    recordId:
      selected.Record_ID || "",
    logicalRecordId:
      logicalRecordId,
    formType:
      selected.Form_Type || formType,
    formName:
      selected.Form_Name ||
      ITSM_MAINTENANCE_FORM_NAMES[
        formType
      ] ||
      "",
    role:
      selected.Role || "",
    period:
      normalizeMaintenancePeriod_(
        selected.Period
      ),
    savedBy:
      selected.Saved_By || "",
    savedByRole:
      selected.Saved_By_Role || "",
    createdAt:
      normalizeSheetDate_(
        selected.Created_At
      ),
    lastUpdated:
      normalizeSheetDate_(
        selected.Last_Updated
      ),
    sourceSheet: sheetName,
    data: data
  };

  if (!appendOnlyEvent) {
    putCachedMaintenanceRecord_(result);
  }

  return result;
}

function getMaintenanceForms(parameters) {
  const request = parameters || {};
  const formType = String(
    request.formType ||
    request.form_type ||
    ""
  ).trim();
  const role = normalizeMaintenanceRole_(request.role);
  const period =
    normalizeMaintenancePeriod_(request.period);
  const periodPrefix = String(
    request.periodPrefix ||
    request.period_prefix ||
    ""
  ).trim();

  const spreadsheet =
    SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const records = [];
  const warnings = [];

  const formTypes = formType
    ? [formType]
    : Object.keys(
        ITSM_MAINTENANCE_FORM_SHEETS
      );

  if (
    formType &&
    !ITSM_MAINTENANCE_FORM_NAMES[
      formType
    ]
  ) {
    return {
      success: false,
      records: [],
      total: 0,
      warnings: [],
      message:
        "Unsupported maintenance form type: " +
        formType
    };
  }

  formTypes.forEach(function (
    currentFormType
  ) {
    const sheetName =
      getMaintenanceSheetNameForFormType_(
        currentFormType
      );
    const sheet =
      getExistingMaintenanceSheetForFormType_(
        spreadsheet,
        currentFormType
      );

    if (
      !sheet ||
      sheet.getLastRow() < 2
    ) {
      return;
    }

    const currentRecords = [];

    readSheetObjects_(sheet)
      .filter(function (row) {
        const sameForm =
          String(
            row.Form_Type || ""
          ).trim() ===
          currentFormType;

        const sameRole =
          normalizeMaintenanceRole_(
            row.Role || "shared"
          ) === role;

        const rowPeriod =
          normalizeMaintenancePeriod_(
            row.Period
          );

        const samePeriod =
          !period ||
          rowPeriod === period;

        const samePrefix =
          !periodPrefix ||
          rowPeriod.indexOf(
            periodPrefix
          ) === 0;

        return (
          sameForm &&
          sameRole &&
          samePeriod &&
          samePrefix
        );
      })
      .forEach(function (row) {
        try {
          currentRecords.push({
            recordId:
              row.Record_ID || "",
            logicalRecordId:
              getMaintenanceLogicalRecordId_(
                currentFormType,
                row.Role || role,
                row.Period
              ),
            formType:
              row.Form_Type ||
              currentFormType,
            formName:
              row.Form_Name ||
              ITSM_MAINTENANCE_FORM_NAMES[
                currentFormType
              ] ||
              "",
            role:
              row.Role || "shared",
            period:
              normalizeMaintenancePeriod_(
                row.Period
              ),
            savedBy:
              row.Saved_By || "",
            savedByRole:
              row.Saved_By_Role || "",
            createdAt:
              normalizeSheetDate_(
                row.Created_At
              ),
            lastUpdated:
              normalizeSheetDate_(
                row.Last_Updated
              ),
            sourceSheet: sheetName,
            data: JSON.parse(
              String(
                row.Form_Data || "{}"
              )
            )
          });
        } catch (error) {
          warnings.push(
            "Invalid JSON in " +
            sheetName +
            " record " +
            String(
              row.Record_ID ||
              "unknown"
            ) +
            "."
          );
        }
      });

    const effectiveRecords =
      isAppendOnlyMaintenanceEvent_(
        currentFormType
      )
        ? collapseLatestMaintenanceEventRecords_(
            currentRecords
          )
        : currentRecords;

    effectiveRecords.forEach(
      function (record) {
        records.push(record);
      }
    );
  });

  records.sort(function (a, b) {
    return String(
      b.lastUpdated || ""
    ).localeCompare(
      String(
        a.lastUpdated || ""
      )
    );
  });

  return {
    success: true,
    records: records,
    total: records.length,
    migrated: 0,
    warnings: warnings,
    sourceMode:
      formType
        ? (
            isAppendOnlyMaintenanceEvent_(
              formType
            )
              ? "append-only-event-collapsed"
              : "dedicated-sheet"
          )
        : "dedicated-sheets"
  };
}


/**
 * ONE-TIME / SAFE RE-RUN MIGRATION
 * --------------------------------
 * Copies current records from legacy Maintenance_Forms into each plan's
 * dedicated worksheet. Existing Record_ID rows are updated in place.
 * The legacy sheet is NOT deleted or modified.
 */
function MIGRATE_MaintenanceFormsToDedicatedSheets() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const legacy = spreadsheet.getSheetByName(ITSM_MAINTENANCE_LEGACY_FORM_SHEET);
  const report = {
    success: true,
    sourceSheet: ITSM_MAINTENANCE_LEGACY_FORM_SHEET,
    sourceRows: 0,
    migrated: 0,
    updated: 0,
    skipped: 0,
    errors: [],
    byFormType: {}
  };

  ensureAllDedicatedMaintenanceSheets();

  if (!legacy || legacy.getLastRow() < 2) {
    report.message = "No legacy Maintenance_Forms records were found. Dedicated sheets were created/verified.";
    return report;
  }

  const rows = readSheetObjects_(legacy);
  report.sourceRows = rows.length;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    rows.forEach(function (row) {
      const formType = String(row.Form_Type || "").trim();
      const targetSheetName = getMaintenanceSheetNameForFormType_(formType);
      if (!targetSheetName) {
        report.skipped += 1;
        return;
      }

      try {
        const target = getOrCreateMaintenanceSheetForFormType_(spreadsheet, formType);
        const headerMap = getHeaderMap_(target);
        const recordId = String(row.Record_ID || "").trim();
        if (!recordId) {
          report.skipped += 1;
          return;
        }

        let rowNumber = findExactMaintenanceRecordRow_(target, headerMap.Record_ID, recordId);
        let existing = null;
        const normalized = {};
        getMaintenanceFormHeaders_().forEach(function (header) {
          normalized[header] = row[header] === undefined ? "" : row[header];
        });
        normalized.Period = normalizeMaintenancePeriod_(normalized.Period);
        invalidateWeeklyCurrentRow_(formType, normalizeMaintenanceRole_(normalized.Role), normalized.Period);

        if (rowNumber) {
          existing = readMappedSheetRow_(target, rowNumber, headerMap);
          if (existing?.record) {
            invalidateWeeklyCurrentRow_(formType, normalizeMaintenanceRole_(existing.record.Role),
              normalizeMaintenancePeriod_(existing.record.Period));
          }
          writeMappedSheetRow_(target, rowNumber, headerMap, normalized, existing && existing.values);
          report.updated += 1;
        } else {
          rowNumber = target.getLastRow() + 1;
          writeMappedSheetRow_(target, rowNumber, headerMap, normalized, null);
          report.migrated += 1;
        }

        if (!report.byFormType[formType]) {
          report.byFormType[formType] = {
            sheetName: targetSheetName,
            migrated: 0,
            updated: 0
          };
        }
        if (existing) report.byFormType[formType].updated += 1;
        else report.byFormType[formType].migrated += 1;
      } catch (error) {
        report.errors.push({
          recordId: String(row.Record_ID || ""),
          formType: formType,
          message: error && error.message ? error.message : String(error)
        });
      }
    });

    SpreadsheetApp.flush();
    report.success = report.errors.length === 0;
    report.message = report.success
      ? "Maintenance records migrated to dedicated plan worksheets. Legacy Maintenance_Forms was preserved."
      : "Migration completed with errors. Review report.errors before archiving the legacy sheet.";
    return report;
  } finally {
    lock.releaseLock();
  }
}

function VERIFY_DedicatedMaintenanceSheets() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const result = [];
  Object.keys(ITSM_MAINTENANCE_FORM_SHEETS).forEach(function (formType) {
    const sheetName = ITSM_MAINTENANCE_FORM_SHEETS[formType];
    const sheet = spreadsheet.getSheetByName(sheetName);
    const rowCount = sheet ? Math.max(sheet.getLastRow() - 1, 0) : 0;
    result.push({
      formType: formType,
      formName: ITSM_MAINTENANCE_FORM_NAMES[formType] || "",
      sheetName: sheetName,
      exists: Boolean(sheet),
      rowCount: rowCount
    });
  });
  return { success: true, sheets: result, total: result.length };
}

function getMaintenanceFormHistory(parameters) {
  const request = parameters || {};
  const recordId = String(request.recordId || "").trim();
  const formType = String(request.formType || request.form_type || "").trim();
  const role = normalizeMaintenanceRole_(request.role);
  const period = normalizeMaintenancePeriod_(request.period);
  const limit = Math.max(
    1,
    Math.min(Number(request.limit) || 100, 500)
  );
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheet = spreadsheet.getSheetByName(ITSM_MAINTENANCE_HISTORY_SHEET);
  // READ-ONLY FAST PATH:
  // History formatting is handled by ITSMSetup.gs / save operations.
  if (!sheet || sheet.getLastRow() < 2) {
    return {
      success: true,
      records: [],
      total: 0
    };
  }
  const rows = readSheetObjects_(sheet)
    .filter(function (row) {
      const sameRecord = !recordId || String(row.Record_ID || "").trim() === recordId;
      const sameForm = !formType || String(row.Form_Type || "").trim() === formType;
      const sameRole = !request.role || String(row.Role || "shared").trim() === role;
      const samePeriod = !period || normalizeMaintenancePeriod_(row.Period) === period;
      return sameRecord && sameForm && sameRole && samePeriod;
    })
    .sort(function (a, b) {
      return String(b.Saved_At || "").localeCompare(String(a.Saved_At || ""));
    })
    .slice(0, limit);
  const records = [];
  const warnings = [];
  rows.forEach(function (row) {
    try {
      records.push({
        historyId: row.History_ID || "",
        recordId: row.Record_ID || "",
        formType: row.Form_Type || "",
        formName: row.Form_Name || "",
        role: row.Role || "shared",
        period: normalizeMaintenancePeriod_(row.Period),
        savedBy: row.Saved_By || "",
        savedByRole: row.Saved_By_Role || "",
        saveAction: row.Save_Action || "",
        changeSummary: row.Change_Summary || "",
        preparedBy: row.Prepared_By || "",
        approvedBy: row.Approved_By || "",
        itemCount: row.Item_Count || "",
        completedItems: row.Completed_Items || "",
        pendingItems: row.Pending_Items || "",
        progressStatus: row.Progress_Status || "",
        savedAt: normalizeSheetDate_(row.Saved_At),
        data: JSON.parse(String(row.Form_Data || "{}"))
      });
    } catch (error) {
      warnings.push(
        "Invalid JSON in maintenance history record " +
        String(row.History_ID || "unknown") + "."
      );
    }
  });
  return {
    success: true,
    records: records,
    total: records.length,
    warnings: warnings
  };
}
function appendMaintenanceFormHistory_(
  historySheet,
  currentRecord,
  currentData,
  previousData,
  saveAction,
  savedAt,
  options
) {
  const historyId = options?.id || createMaintenanceHistoryId_(savedAt);
  const changeSummary = buildMaintenanceChangeSummary_(
    previousData,
    currentData,
    saveAction
  );
  if (options?.retry) {
    const map = getHeaderMap_(historySheet);
    if (findExactMaintenanceRecordRow_(historySheet, map.History_ID, historyId)) {
      return { historyId, changeSummary };
    }
  }
  appendMappedRow_(historySheet, {
    History_ID: historyId,
    Record_ID: currentRecord.Record_ID || "",
    Form_Type: currentRecord.Form_Type || "",
    Form_Name: currentRecord.Form_Name || "",
    Role: currentRecord.Role || "shared",
    Period: currentRecord.Period || "",
    Saved_By: currentRecord.Saved_By || "",
    Saved_By_Role: currentRecord.Saved_By_Role || "",
    Save_Action: saveAction || "Saved",
    Change_Summary: changeSummary,
    Prepared_By: currentRecord.Prepared_By || "",
    Approved_By: currentRecord.Approved_By || "",
    Item_Count: currentRecord.Item_Count || "",
    Completed_Items: currentRecord.Completed_Items || "",
    Pending_Items: currentRecord.Pending_Items || "",
    Progress_Status: currentRecord.Progress_Status || "",
    Saved_At: savedAt || new Date().toISOString(),
    Form_Data: JSON.stringify(currentData || {})
  });
  if (!options?.skipFormatting) {
    const historyRow = historySheet.getLastRow();
    if (historyRow === 2) {
      formatMaintenanceHistorySheet_(historySheet);
    } else {
      formatMaintenanceHistoryAppendedRow_(historySheet, historyRow);
    }
  }
  return {
    historyId: historyId,
    changeSummary: changeSummary
  };
}
function createMaintenanceHistoryId_(savedAt) {
  const date = savedAt ? new Date(savedAt) : new Date();
  const timestamp = Utilities.formatDate(
    date,
    Session.getScriptTimeZone() || "Asia/Manila",
    "yyyyMMdd-HHmmss"
  );
  const suffix = Utilities.getUuid()
    .replace(/-/g, "")
    .slice(0, 8)
    .toUpperCase();
  return "MH-" + timestamp + "-" + suffix;
}
function buildMaintenanceChangeSummary_(previousData, currentData, saveAction) {
  if (!previousData || saveAction === "Created") {
    return "Initial save";
  }
  const changes = [];
  collectMaintenanceChanges_(previousData, currentData, "", changes, 0);
  if (changes.length === 0) {
    return "Saved with no detected field changes";
  }
  const visible = changes.slice(0, 8);
  const remaining = changes.length - visible.length;
  return (
    String(changes.length) +
    " change" +
    (changes.length === 1 ? "" : "s") +
    ": " +
    visible.join("; ") +
    (remaining > 0 ? "; +" + remaining + " more" : "")
  );
}
function collectMaintenanceChanges_(before, after, path, changes, depth) {
  if (changes.length >= 50 || depth > 8 || path === "__frequencyUpdatedAt") return;
  if (valuesEqualForMaintenanceHistory_(before, after)) {
    return;
  }
  const beforeIsObject =
    before && typeof before === "object" && !Array.isArray(before);
  const afterIsObject =
    after && typeof after === "object" && !Array.isArray(after);
  if (beforeIsObject && afterIsObject) {
    const keys = {};
    Object.keys(before).forEach(function (key) { keys[key] = true; });
    Object.keys(after).forEach(function (key) { keys[key] = true; });
    Object.keys(keys).sort().forEach(function (key) {
      if (changes.length >= 50) return;
      collectMaintenanceChanges_(
        before[key],
        after[key],
        path ? path + "." + key : key,
        changes,
        depth + 1
      );
    });
    return;
  }
  if (Array.isArray(before) || Array.isArray(after)) {
    changes.push(
      (path || "data") +
      " changed (" +
      summarizeMaintenanceValue_(before) +
      " → " +
      summarizeMaintenanceValue_(after) +
      ")"
    );
    return;
  }
  changes.push(
    (path || "data") +
    ": " +
    summarizeMaintenanceValue_(before) +
    " → " +
    summarizeMaintenanceValue_(after)
  );
}
function valuesEqualForMaintenanceHistory_(left, right) {
  if (left === right) return true;
  if (
    (left === null || left === undefined || left === "") &&
    (right === null || right === undefined || right === "")
  ) {
    return true;
  }
  if (
    left &&
    right &&
    typeof left === "object" &&
    typeof right === "object"
  ) {
    try {
      return JSON.stringify(left) === JSON.stringify(right);
    } catch (error) {
      return false;
    }
  }
  return String(left) === String(right);
}
function summarizeMaintenanceValue_(value) {
  if (value === undefined) return "(missing)";
  if (value === null) return "(null)";
  if (value === "") return "(blank)";
  if (value === true) return "checked";
  if (value === false) return "unchecked";
  if (Array.isArray(value)) {
    return "[array " + value.length + " item" + (value.length === 1 ? "" : "s") + "]";
  }
  if (typeof value === "object") {
    return "{object}";
  }
  const text = String(value).replace(/\s+/g, " ").trim();
  return text.length > 60 ? text.slice(0, 57) + "..." : text;
}
function getMaintenanceHistoryHeaders_() {
  return [
    "History_ID",
    "Record_ID",
    "Form_Type",
    "Form_Name",
    "Role",
    "Period",
    "Saved_By",
    "Saved_By_Role",
    "Save_Action",
    "Change_Summary",
    "Prepared_By",
    "Approved_By",
    "Item_Count",
    "Completed_Items",
    "Pending_Items",
    "Progress_Status",
    "Saved_At",
    "Form_Data"
  ];
}
function formatMaintenanceHistorySheet_(sheet) {
  if (!sheet) return;
  const headerMap = getHeaderMap_(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const lastRow = Math.max(sheet.getLastRow(), 1);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, lastColumn)
    .setBackground("#7c3aed")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 34);
  const widths = {
    History_ID: 235,
    Record_ID: 285,
    Form_Type: 230,
    Form_Name: 260,
    Role: 85,
    Period: 110,
    Saved_By: 170,
    Saved_By_Role: 120,
    Save_Action: 95,
    Change_Summary: 520,
    Prepared_By: 170,
    Approved_By: 170,
    Item_Count: 90,
    Completed_Items: 110,
    Pending_Items: 105,
    Progress_Status: 120,
    Saved_At: 190,
    Form_Data: 220
  };
  Object.keys(widths).forEach(function (header) {
    if (headerMap[header]) {
      sheet.setColumnWidth(headerMap[header], widths[header]);
    }
  });
  if (lastRow >= 2) {
    sheet.setRowHeights(2, lastRow - 1, 40);
    sheet
      .getRange(2, 1, lastRow - 1, lastColumn)
      .setVerticalAlignment("middle");
  }
  if (headerMap.Change_Summary && lastRow >= 2) {
    sheet
      .getRange(2, headerMap.Change_Summary, lastRow - 1, 1)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  }
  if (headerMap.Form_Data) {
    if (lastRow >= 2) {
      sheet
        .getRange(2, headerMap.Form_Data, lastRow - 1, 1)
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    }
    sheet.hideColumns(headerMap.Form_Data);
  }
}
function getMaintenanceFormHeaders_() {
  return [
    "Record_ID",
    "Form_Type",
    "Form_Name",
    "Role",
    "Period",
    "Saved_By",
    "Saved_By_Role",
    "Prepared_By",
    "Approved_By",
    "Item_Count",
    "Completed_Items",
    "Pending_Items",
    "Progress_Status",
    "Data_Summary",
    "Form_Data",
    "Created_At",
    "Last_Updated"
  ];
}
function getMaintenanceNestedText_(source, candidateKeys, depth) {
  if (!source || typeof source !== "object" || depth > 5) return "";
  const normalizedCandidates = candidateKeys.map(function (key) {
    return String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
  });
  const keys = Object.keys(source);
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    const normalizedKey = String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
    const value = source[key];
    if (
      normalizedCandidates.indexOf(normalizedKey) !== -1 &&
      value !== null &&
      value !== undefined &&
      typeof value !== "object" &&
      String(value).trim()
    ) {
      return String(value).trim();
    }
  }
  for (let index = 0; index < keys.length; index += 1) {
    const value = source[keys[index]];
    if (!value || typeof value !== "object") continue;
    const nested = getMaintenanceNestedText_(value, candidateKeys, depth + 1);
    if (nested) return nested;
  }
  return "";
}
function getMaintenancePrimaryItems_(data) {
  const directKeys = [
    "items",
    "rows",
    "tasks",
    "activities",
    "maintenance_items",
    "maintenanceItems"
  ];
  for (let index = 0; index < directKeys.length; index += 1) {
    const value = data && data[directKeys[index]];
    if (Array.isArray(value) && value.length > 0) return value;
  }
  if (Array.isArray(data && data.groups)) {
    const groupedRows = [];
    data.groups.forEach(function (group) {
      if (group && Array.isArray(group.rows)) {
        group.rows.forEach(function (row) {
          groupedRows.push(row);
        });
      }
    });
    if (groupedRows.length > 0) return groupedRows;
  }
  return [];
}
function getMaintenanceCompletionValue_(item) {
  if (!item || typeof item !== "object") {
    return { tracked: false, completed: false };
  }
  const completionKeys = [
    "inspected",
    "completed",
    "complete",
    "done",
    "checked",
    "performed"
  ];
  for (let index = 0; index < completionKeys.length; index += 1) {
    const key = completionKeys[index];
    if (!Object.prototype.hasOwnProperty.call(item, key)) continue;
    const value = item[key];
    const normalized = String(value).trim().toLowerCase();
    return {
      tracked: true,
      completed: value === true || ["true", "yes", "done", "completed", "checked", "1"].indexOf(normalized) !== -1
    };
  }
  const status = String(item.status || item.state || "").trim().toLowerCase();
  if (status) {
    return {
      tracked: true,
      completed: ["done", "completed", "complete", "inspected", "closed"].indexOf(status) !== -1
    };
  }
  return { tracked: false, completed: false };
}
function countMaintenanceBooleans_(source, depth) {
  const result = { total: 0, checked: 0 };
  if (!source || typeof source !== "object" || depth > 5) return result;
  Object.keys(source).forEach(function (key) {
    const value = source[key];
    if (typeof value === "boolean") {
      result.total += 1;
      if (value) result.checked += 1;
      return;
    }
    if (value && typeof value === "object") {
      const nested = countMaintenanceBooleans_(value, depth + 1);
      result.total += nested.total;
      result.checked += nested.checked;
    }
  });
  return result;
}
function buildMaintenanceReadableSummary_(data, formType) {
  const source = data && typeof data === "object" ? data : {};
  const preparedBy = getMaintenanceNestedText_(source, [
    "prepared_by",
    "preparedBy",
    "preparedName",
    "prepared_by_name"
  ], 0);
  const approvedBy = getMaintenanceNestedText_(source, [
    "approved_by",
    "approvedBy",
    "approvedName",
    "approved_by_name"
  ], 0);
  const items = getMaintenancePrimaryItems_(source);
  if (isITMaintenanceFormType_(formType)) {
    let tracked = 0;
    let completed = 0;
    let exceptions = 0;
    Object.keys(source).forEach(function (key) {
      const match = String(key).match(/:(d|w|m|q|s|a)$/i);
      if (!match || isITMaintenanceFrequencyDisabled_(match[1])) return;
      const status = normalizeMaintenanceStatus_(source[key]);
      if (!status) return;
      tracked += 1;
      if (status === "checked") completed += 1;
      if (status === "x") exceptions += 1;
    });
    const periods = source.__frequencyPeriods;
    if (periods && typeof periods === "object" && !Array.isArray(periods)) {
      Object.keys(periods).forEach(function (rowKey) {
        const row = periods[rowKey];
        if (!row || typeof row !== "object" || Array.isArray(row)) return;
        Object.keys(row).forEach(function (freq) {
          if (isITMaintenanceFrequencyDisabled_(freq)) return;
          const bucket = row[freq];
          if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) return;
          Object.keys(bucket).forEach(function (periodKey) {
            const status = normalizeMaintenanceStatus_(bucket[periodKey]);
            if (!status) return;
            tracked += 1;
            if (status === "checked") completed += 1;
            if (status === "x") exceptions += 1;
          });
        });
      });
    }
    const pending = Math.max(tracked - completed - exceptions, 0);
    const progressStatus = tracked === 0 ? "Saved" : (completed === tracked ? "Completed" : (completed > 0 ? "In Progress" : "Pending"));
    const summaryParts = [];
    if (tracked) summaryParts.push(tracked + " IT maintenance status entries");
    if (completed) summaryParts.push(completed + " completed");
    if (exceptions) summaryParts.push(exceptions + " exception(s)");
    if (preparedBy) summaryParts.push("Prepared by " + preparedBy);
    if (approvedBy) summaryParts.push("Approved by " + approvedBy);
    return {preparedBy:preparedBy, approvedBy:approvedBy, itemCount:tracked || "", completedItems:tracked ? completed : "", pendingItems:tracked ? pending + exceptions : "", progressStatus:progressStatus, dataSummary:summaryParts.join(" | ") || "IT maintenance form data saved"};
  }
  let itemCount = items.length;
  let completedItems = 0;
  let completionTracked = false;
  items.forEach(function (item) {
    const completion = getMaintenanceCompletionValue_(item);
    if (!completion.tracked) return;
    completionTracked = true;
    if (completion.completed) completedItems += 1;
  });
  if (itemCount === 0) {
    const booleans = countMaintenanceBooleans_(source, 0);
    if (booleans.total > 0) {
      itemCount = booleans.total;
      completedItems = booleans.checked;
      completionTracked = true;
    }
  }
  const pendingItems = completionTracked
    ? Math.max(itemCount - completedItems, 0)
    : "";
  let progressStatus = "Saved";
  if (completionTracked && itemCount > 0) {
    if (completedItems === itemCount) progressStatus = "Completed";
    else if (completedItems > 0) progressStatus = "In Progress";
    else progressStatus = "Pending";
  } else if (itemCount > 0) {
    progressStatus = "Scheduled";
  }
  const summaryParts = [];
  if (itemCount > 0) {
    summaryParts.push(itemCount + (completionTracked ? " checklist items" : " scheduled items"));
  }
  if (completionTracked) {
    summaryParts.push(completedItems + " completed/checked");
    summaryParts.push(pendingItems + " pending/unchecked");
  }
  if (preparedBy) summaryParts.push("Prepared by " + preparedBy);
  if (approvedBy) summaryParts.push("Approved by " + approvedBy);
  return {
    preparedBy: preparedBy,
    approvedBy: approvedBy,
    itemCount: itemCount || "",
    completedItems: completionTracked ? completedItems : "",
    pendingItems: pendingItems,
    progressStatus: progressStatus,
    dataSummary: summaryParts.join(" | ") || "Maintenance form data saved"
  };
}
function backfillMaintenanceReadableColumns_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const headerMap = getHeaderMap_(sheet);
  const dataColumn = headerMap.Form_Data;
  const summaryHeaders = [
    "Prepared_By",
    "Approved_By",
    "Item_Count",
    "Completed_Items",
    "Pending_Items",
    "Progress_Status",
    "Data_Summary"
  ];
  if (!dataColumn || summaryHeaders.some(function (header) { return !headerMap[header]; })) {
    return 0;
  }
  const rowCount = sheet.getLastRow() - 1;
  const partHeaders = Object.keys(headerMap).filter(header => /^Form_Data_\d+$/.test(header));
  const rawValues = sheet.getRange(2, 1, rowCount, sheet.getLastColumn()).getValues();
  const summaries = rawValues.map(function (row) {
    try {
      const record = { Form_Data: row[dataColumn - 1] };
      partHeaders.forEach(header => { record[header] = row[headerMap[header] - 1]; });
      decodeMaintenanceSheetRecord_(record);
      return buildMaintenanceReadableSummary_(JSON.parse(String(record.Form_Data || "{}")));
    } catch (error) {
      return {
        preparedBy: "",
        approvedBy: "",
        itemCount: "",
        completedItems: "",
        pendingItems: "",
        progressStatus: "Invalid Data",
        dataSummary: "Form_Data contains invalid JSON"
      };
    }
  });
  const valueByHeader = {
    Prepared_By: summaries.map(function (item) { return [item.preparedBy]; }),
    Approved_By: summaries.map(function (item) { return [item.approvedBy]; }),
    Item_Count: summaries.map(function (item) { return [item.itemCount]; }),
    Completed_Items: summaries.map(function (item) { return [item.completedItems]; }),
    Pending_Items: summaries.map(function (item) { return [item.pendingItems]; }),
    Progress_Status: summaries.map(function (item) { return [item.progressStatus]; }),
    Data_Summary: summaries.map(function (item) { return [item.dataSummary]; })
  };
  summaryHeaders.forEach(function (header) {
    sheet.getRange(2, headerMap[header], rowCount, 1).setValues(valueByHeader[header]);
  });
  return rowCount;
}
function formatMaintenanceFormSheet_(sheet) {
  if (!sheet) return;
  const headerMap = getHeaderMap_(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const lastRow = Math.max(sheet.getLastRow(), 1);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, lastColumn)
    .setBackground("#256f5a")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 34);
  const widths = {
    Record_ID: 260,
    Form_Type: 220,
    Form_Name: 250,
    Role: 85,
    Period: 110,
    Saved_By: 170,
    Saved_By_Role: 120,
    Prepared_By: 170,
    Approved_By: 170,
    Item_Count: 90,
    Completed_Items: 110,
    Pending_Items: 105,
    Progress_Status: 110,
    Data_Summary: 420,
    Created_At: 175,
    Last_Updated: 175,
    Form_Data: 220
  };
  Object.keys(widths).forEach(function (header) {
    if (headerMap[header]) sheet.setColumnWidth(headerMap[header], widths[header]);
  });
  if (lastRow >= 2) {
    sheet.setRowHeights(2, lastRow - 1, 38);
    sheet.getRange(2, 1, lastRow - 1, lastColumn).setVerticalAlignment("middle");
  }
  if (headerMap.Data_Summary && lastRow >= 2) {
    sheet.getRange(2, headerMap.Data_Summary, lastRow - 1, 1)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }
  if (headerMap.Form_Data) {
    if (lastRow >= 2) {
      sheet.getRange(2, headerMap.Form_Data, lastRow - 1, 1)
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    }
    sheet.hideColumns(headerMap.Form_Data);
  }
}
function normalizeMaintenanceRole_(value) {
  const role = String(value || "shared").trim() || "shared";
  const normalized = role.toLowerCase().replace(/[\s_-]+/g, " ");
  // Maintenance plans are collaborative records. Both signed-in account
  // roles must read and update the same shared plan collection.
  if (["shared", "user", "staff", "admin", "it focal"].indexOf(normalized) !== -1) {
    return "shared";
  }
  return role;
}
function migrateLegacyMaintenanceForms_(spreadsheet, targetSheet) {
  const legacySheet = spreadsheet.getSheetByName("Weekly_Monitoring");
  if (!legacySheet || legacySheet.getLastRow() < 2) return 0;
  const existingIds = new Set(
    readSheetObjects_(targetSheet).map(function (row) {
      return String(row.Record_ID || "").trim();
    })
  );
  let migrated = 0;
  readSheetObjects_(legacySheet).forEach(function (legacyRow) {
    const legacyRecordId = String(legacyRow.Record_ID || "").trim();
    if (!legacyRecordId || existingIds.has(legacyRecordId)) return;
    let payload;
    try {
      payload = JSON.parse(String(legacyRow.Form_Data || "{}"));
    } catch (error) {
      return;
    }
    const nested = payload && payload.formData && typeof payload.formData === "object"
      ? payload.formData
      : payload;
    const inferredFormType = legacyRecordId.indexOf("weekly_monitoring:") === 0
      ? "weekly_monitoring"
      : "";
    const formType = String(
      nested.form_type || nested.formType || inferredFormType
    ).trim();
    const data = nested.data && typeof nested.data === "object"
      ? nested.data
      : formType === "weekly_monitoring"
        ? nested
        : null;
    if (!ITSM_MAINTENANCE_FORM_NAMES[formType] || !data || typeof data !== "object") return;
    const legacyRecordParts = legacyRecordId.split(":");
    const inferredRole = legacyRecordParts.length >= 2
      ? legacyRecordParts[1]
      : "shared";
    const inferredPeriod = legacyRecordParts.length >= 3
      ? legacyRecordParts.slice(2).join(":")
      : "";
    const updatedAt = normalizeSheetDate_(legacyRow.Last_Updated) || new Date().toISOString();
    appendMappedRow_(targetSheet, {
      Record_ID: legacyRecordId,
      Form_Type: formType,
      Form_Name: ITSM_MAINTENANCE_FORM_NAMES[formType],
      Role: normalizeMaintenanceRole_(nested.role || inferredRole),
      Period: String(nested.period || inferredPeriod),
      Saved_By: String(nested.saved_by || ""),
      Saved_By_Role: String(nested.saved_by_role || ""),
      Form_Data: JSON.stringify(data),
      Created_At: updatedAt,
      Last_Updated: updatedAt
    });
    existingIds.add(legacyRecordId);
    migrated += 1;
  });
  return migrated;
}
/* ================================================================
 * GOOGLE SHEETS HELPERS
 * ================================================================ */
function getOrCreateSheetWithHeaders_(spreadsheet, sheetName, requiredHeaders) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    sheet.getRange(1, 1, 1, requiredHeaders.length).setFontWeight("bold");
    return sheet;
  }
  const currentLastColumn = Math.max(sheet.getLastColumn(), 1);
  const currentHeaders = sheet
    .getRange(1, 1, 1, currentLastColumn)
    .getDisplayValues()[0]
    .map(function (header) {
      return String(header || "").trim();
    });
  const missingHeaders = requiredHeaders.filter(function (header) {
    return currentHeaders.indexOf(header) === -1;
  });
  if (missingHeaders.length > 0) {
    sheet
      .getRange(1, currentHeaders.length + 1, 1, missingHeaders.length)
      .setValues([missingHeaders]);
    sheet
      .getRange(1, currentHeaders.length + 1, 1, missingHeaders.length)
      .setFontWeight("bold");
  }
  return sheet;
}
function getHeaderMap_(sheet) {
  const headers = sheet
    .getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1))
    .getDisplayValues()[0];
  const map = {};
  headers.forEach(function (header, index) {
    const key = String(header || "").trim();
    if (key) map[key] = index + 1;
  });
  return map;
}
function appendMappedRow_(sheet, record) {
  const headerMap = getHeaderMap_(sheet);
  record = encodeMaintenanceSheetRecord_(sheet, headerMap, record);
  const columnCount = Math.max(sheet.getLastColumn(), 1);
  const row = new Array(columnCount).fill("");
  Object.keys(record).forEach(function (key) {
    const columnNumber = headerMap[key];
    if (columnNumber) row[columnNumber - 1] = asSpreadsheetText_(record[key]);
  });
  sheet.appendRow(row);
}
function readSheetObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const columnCount = Math.max(sheet.getLastColumn(), 1);
  const values = sheet
    .getRange(1, 1, sheet.getLastRow(), columnCount)
    .getValues();
  const headers = values.shift().map(function (header) {
    return String(header || "").trim();
  });
  return values
    .filter(function (row) {
      return row.some(function (value) {
        return value !== "" && value !== null;
      });
    })
    .map(function (row) {
      const record = {};
      headers.forEach(function (header, index) {
        if (header) record[header] = row[index];
      });
      decodeMaintenanceSheetRecord_(record);
      return record;
    });
}
function asSpreadsheetText_(value) {
  return typeof value === "string" && /^(?:'|\s*=)/.test(value) ? "'" + value : value;
}

// Plain JSON remains readable in Form_Data. Larger payloads use numbered
// cells on the same row so all parts are committed in the same Sheets write.
function encodeMaintenanceSheetRecord_(sheet, headerMap, record) {
  if (typeof record?.Form_Data !== "string" || !headerMap.Form_Data) return record;
  const json = record.Form_Data;
  if (json.length > ITSM_MAINTENANCE_MAX_JSON_LENGTH) {
    throw new Error("Maintenance form data exceeds the configured backend limit.");
  }
  const parts = [];
  for (let start = 0; start < json.length;) {
    let end = Math.min(start + ITSM_MAINTENANCE_CELL_CHUNK_SIZE, json.length);
    const last = json.charCodeAt(end - 1);
    if (end < json.length && last >= 0xd800 && last <= 0xdbff) end--;
    parts.push(json.slice(start, end));
    start = end;
  }
  const result = { ...record };
  for (const header of Object.keys(headerMap)) {
    if (/^Form_Data_\d+$/.test(header)) result[header] = "";
  }
  const missing = [];
  for (let i = 2; i <= parts.length; i++) {
    const header = "Form_Data_" + i;
    if (!headerMap[header]) missing.push(header);
    // A prefix keeps any part that looks like a number or formula as text.
    result[header] = "ITSM_CHUNK:" + parts[i - 1];
  }
  if (parts.length > 1) {
    result.Form_Data = "ITSM_JSON_V1:" + parts.length + ":" + json.length + ":" + parts[0];
  }
  if (missing.length) {
    const first = sheet.getLastColumn() + 1;
    const capacity = sheet.getMaxColumns();
    const needed = first + missing.length - 1 - capacity;
    if (needed > 0) sheet.insertColumnsAfter(capacity, needed);
    sheet.getRange(1, first, 1, missing.length).setValues([missing]);
    sheet.hideColumns(first, missing.length);
    missing.forEach((header, index) => { headerMap[header] = first + index; });
  }
  return result;
}

function decodeMaintenanceSheetRecord_(record) {
  const cell = record.Form_Data;
  if (typeof cell !== "string" || !cell.startsWith("ITSM_JSON_V1:")) return;
  const marker = /^ITSM_JSON_V1:(\d+):(\d+):/.exec(cell);
  const count = Number(marker?.[1]);
  const length = Number(marker?.[2]);
  if (!marker || count < 2 ||
      count > Math.ceil(ITSM_MAINTENANCE_MAX_JSON_LENGTH / (ITSM_MAINTENANCE_CELL_CHUNK_SIZE - 1)) ||
      length <= ITSM_MAINTENANCE_CELL_CHUNK_SIZE || length > ITSM_MAINTENANCE_MAX_JSON_LENGTH) return;
  const parts = [cell.slice(marker[0].length)];
  for (let i = 2; i <= count; i++) {
    const part = record["Form_Data_" + i];
    // Leave the invalid marker intact so normal JSON reads report corruption.
    if (typeof part !== "string" || !part.startsWith("ITSM_CHUNK:")) return;
    parts.push(part.slice("ITSM_CHUNK:".length));
  }
  const json = parts.join("");
  if (json.length === length) record.Form_Data = json;
}
function nextTicketId_(ticketSheet, historySheet) {
  const year = new Date().getFullYear();
  const pattern = new RegExp("^REQ-" + year + "-(\\d+)$");
  let highestNumber = 0;
  for (const [sheet, header] of [[ticketSheet, "ID"], [historySheet, "Ticket_ID"]]) {
    if (!sheet || sheet.getLastRow() < 2) continue;
    const idColumn = getHeaderMap_(sheet)[header];
    if (!idColumn) continue;
    const values = sheet.getRange(2, idColumn, sheet.getLastRow() - 1, 1).getDisplayValues();
    values.forEach(function (row) {
      const match = String(row[0] || "").match(pattern);
      if (match) highestNumber = Math.max(highestNumber, Number(match[1]));
    });
  }
  return "REQ-" + year + "-" + String(highestNumber + 1).padStart(4, "0");
}
function updateSheetFieldById_(sheet, idHeader, recordId, fieldHeader, value) {
  if (!sheet || sheet.getLastRow() < 2) return false;
  const headerMap = getHeaderMap_(sheet);
  const idColumn = headerMap[idHeader];
  const fieldColumn = headerMap[fieldHeader];
  if (!idColumn || !fieldColumn) return false;
  const ids = sheet
    .getRange(2, idColumn, sheet.getLastRow() - 1, 1)
    .getDisplayValues();
  for (let index = 0; index < ids.length; index += 1) {
    if (String(ids[index][0]) === String(recordId)) {
      sheet.getRange(index + 2, fieldColumn).setValue(asSpreadsheetText_(value));
      return true;
    }
  }
  return false;
}
function normalizeSheetDate_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value)) {
    return value.toISOString();
  }
  return value || "";
}

/*
 * READ-ONLY LEGACY diagnostic.
 * Maintenance_Forms is no longer used for live maintenance reads/writes.
 * Run only when auditing the pre-migration legacy sheet.
 */
function debugLegacyMaintenancePeriodNormalization() {
  const spreadsheet = SpreadsheetApp.openById(ITSM_DATABASE_ID);
  const sheet = spreadsheet.getSheetByName(ITSM_MAINTENANCE_LEGACY_FORM_SHEET);
  if (!sheet || sheet.getLastRow() < 2) {
    return { success: true, rows: [] };
  }

  const rows = readSheetObjects_(sheet).slice(-20).map(function (row) {
    const raw = row.Period;
    return {
      recordId: String(row.Record_ID || ""),
      formType: String(row.Form_Type || ""),
      rawPeriodType: Object.prototype.toString.call(raw),
      rawPeriod: normalizeSheetDate_(raw),
      normalizedPeriod: normalizeMaintenancePeriod_(raw)
    };
  });

  Logger.log(JSON.stringify(rows, null, 2));
  return { success: true, rows: rows };
}
/*
 * Required by both doGet(e) and doPost(e).
 * Without this function Apps Script returns an HTML error page, which the
 * browser reports as a CORS/Failed to fetch error instead of readable JSON.
 */
function responseJSON(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
/*
 * GET responses support an optional, strictly validated JSONP callback.
 * Normal browser navigation and non-JSONP clients continue to receive JSON.
 * JSONP is used only as a read fallback when Google Apps Script's redirect
 * response is blocked by the browser's CORS enforcement.
 */
function responseGET(data, parameters) {
  const callback = String(
    parameters && parameters.callback || ""
  ).trim();
  if (!callback) {
    return responseJSON(data);
  }
  const validCallback = /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback);
  if (!validCallback) {
    return responseJSON({
      success: false,
      error: "Invalid JSONP callback."
    });
  }
  return ContentService
    .createTextOutput(callback + "(" + JSON.stringify(data) + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
function runBootstrapTest() {
  const result = getITSMBootstrap({
    role: "shared"
  });
  console.log(
    JSON.stringify(
      {
        success: result.success,
        generatedAt: result.generatedAt,
        revisions: result.revisions,
        dashboard: result.dashboard,
        meta: result.meta
      },
      null,
      2
    )
  );
  return result;
}
