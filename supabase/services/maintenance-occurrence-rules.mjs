// Batch 12B. Source-derived domain rules, migrated from the verified Code.gs baseline.
// No workbook, SpreadsheetApp, or runtime legacy dispatch dependency.
import {randomUUID} from 'node:crypto';
const Utilities = {getUuid:randomUUID, formatDate(value, zone, format) {
  const iso = new Date(value.getTime() + (zone === 'Asia/Manila' ? 28800000 : 0)).toISOString();
  const parts = {yyyy:iso.slice(0,4), MM:iso.slice(5,7), dd:iso.slice(8,10),
    HH:iso.slice(11,13), mm:iso.slice(14,16), ss:iso.slice(17,19), SSS:iso.slice(20,23)};
  return format.replace(/yyyy|MM|dd|HH|mm|ss|SSS|'[^']*'/g,k=>parts[k] ?? k.slice(1,-1));
}};
const Session = {getScriptTimeZone:()=> 'Asia/Manila'};
const ITSM_MAINTENANCE_TIME_ZONE = "Asia/Manila";
const ITSM_IT_MAINTENANCE_FORM_TYPES = ["it_daily_monitoring", "weekly_monitoring", "it_monthly_checklist", "it_annual_monitoring"];
const ITSM_WEEKLY_INDEX_PREFIX = "ITSM_WEEKLY_CURRENT_V1:";
const ITSM_IT_MAINTENANCE_ACTIVE_FREQUENCIES = ["d", "w", "m", "q", "s", "a"];
const ITSM_WEEKLY_BATCH_RECEIPTS = "__weeklyFrequencyBatchReceipts";
const ITSM_WEEKLY_NOOP_RECEIPTS = "ITSM_WEEKLY_NOOP_RECEIPTS_V1";
const ITSM_MAINTENANCE_MAX_JSON_LENGTH = 450000;
const ITSM_MAINTENANCE_FORM_NAMES = {"weekly_monitoring": "Weekly IT Monitoring", "it_daily_monitoring": "IT Daily Monitoring", "it_monthly_checklist": "IT Monthly Checklist", "it_annual_monitoring": "IT Annual Monitoring", "plumbing_pm_schedule": "Plumbing PM Schedule", "vehicle_pm_schedule": "Vehicle PM Schedule", "vehicle_maintenance_schedule": "Vehicle Maintenance Schedule", "aircon_pm_schedule": "Aircon PM Schedule", "generator_pm_schedule": "Generator PM Schedule", "lighting_pm_schedule": "Lighting PM Schedule", "gpmp_master_record": "GPMP Master Record", "building_grounds_preventive_maintenance": "Building & Grounds Preventive Maintenance", "housekeeping_maintenance_schedule": "Housekeeping Maintenance Schedule", "biometric_preventive_maintenance": "Biometric Preventive Maintenance", "waste_disposal_maintenance": "Waste Disposal Maintenance"};
const ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES = [];
const ITSM_AUDIT_MAX_VALUE_LENGTH = 2000;
const ITSM_AUDIT_HEADERS = ["Event_ID", "Timestamp", "User_ID", "User", "Role", "Module", "Category", "Action", "Event_Code", "Record_ID", "Field_Path", "Old_Value", "New_Value", "Details", "Source", "Severity", "Session_ID", "Device", "IP_Context", "Metadata_JSON"];
const ITSM_AUDIT_TIME_ZONE = "Asia/Manila";
const ITSM_AUDIT_MAX_METADATA_LENGTH = 30000;
const ITSM_REALTIME_DOMAINS = ["tickets", "repair_history", "assets", "maintenance", "dashboard"];
const ITSM_REALTIME_PROPERTY_PREFIX = "ITSM_RT_";
const ITSM_MAINTENANCE_CELL_CHUNK_SIZE = 44000;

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

function isMaintenanceFrequencyOccurrenceFormType_(formType) {
  const type = String(formType || "").trim();
  return (
    isITMaintenanceFormType_(type) ||
    type === "housekeeping_maintenance_schedule"
  );
}

function isITMaintenanceFormType_(formType) {
  return ITSM_IT_MAINTENANCE_FORM_TYPES.indexOf(String(formType || "").trim()) !== -1;
}

function weeklyCurrentIndexKey_(formType, role, period) {
  if (formType !== "weekly_monitoring" || role !== "shared" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(period)) return "";
  return ITSM_WEEKLY_INDEX_PREFIX + period;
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

function isUnsafeMaintenancePatchKey_(key) {
  const normalized = String(key === undefined || key === null ? "" : key);
  return normalized === "__proto__" ||
    normalized === "prototype" ||
    normalized === "constructor";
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

function cloneMaintenanceObject_(value) {
  return JSON.parse(JSON.stringify(value && typeof value === "object" && !Array.isArray(value) ? value : {}));
}

function normalizeMaintenanceStatus_(value) {
  if (value === true) return "checked";
  if (value === false || value === null || value === undefined) return "";
  const normalized = String(value).trim().toLowerCase();
  if (["checked", "check", "✓", "yes", "done", "true"].indexOf(normalized) !== -1) return "checked";
  if (["x", "no", "not inspected", "not monitored", "not accomplished"].indexOf(normalized) !== -1) return "x";
  return "";
}

function isRestrictedITMaintenanceEditor_(formType, request) {
  return isITMaintenanceFormType_(formType) &&
    ["user", "staff"].includes(String(request.saved_by_role || "").trim().toLowerCase());
}

function peripheralMaintenanceEditForbidden_() {
  return { success: false, code: "forbidden", message: "User accounts can edit only Peripheral Devices." };
}

function getMaintenanceLogicalRecordId_(formType, role, period) {
  return [
    String(formType || "").trim(),
    normalizeMaintenanceRole_(role),
    normalizeMaintenancePeriod_(period)
  ].join(":");
}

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

function normalizeSheetDate_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value)) {
    return value.toISOString();
  }
  return value || "";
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

function isITMaintenanceFrequencyDisabled_(frequency) {
  return ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES.indexOf(
    String(frequency || "").trim().toLowerCase()
  ) !== -1;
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

function auditStatusDisplay_(value) {
  const normalized = normalizeMaintenanceStatus_(value);
  if (normalized === "checked") return "✓";
  if (normalized === "x") return "X";
  return auditNormalizeValue_(value) || "blank";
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

function auditGenerateEventId_(timestamp) {
  const date = timestamp ? new Date(timestamp) : new Date();
  const stamp = Utilities.formatDate(
    isNaN(date.getTime()) ? new Date() : date,
    ITSM_AUDIT_TIME_ZONE,
    "yyyyMMdd-HHmmssSSS"
  );
  return "AUD-" + stamp + "-" + Utilities.getUuid().replace(/-/g, "").slice(0, 8).toUpperCase();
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

function getRealtimePropertyKey_(domain) {
  return ITSM_REALTIME_PROPERTY_PREFIX + String(domain || "").toUpperCase();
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

function asSpreadsheetText_(value) {
  return typeof value === "string" && /^(?:'|\s*=)/.test(value) ? "'" + value : value;
}

function getPeripheralMaintenanceRows_(formType, structureRecord) {
  const section = {
    it_daily_monitoring: "daily",
    it_monthly_checklist: "monthly",
    it_annual_monitoring: "annual",
    weekly_monitoring: "weekly"
  }[formType];
  const structureRow = structureRecord;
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

  const record = structureRecord;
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

function appendMaintenanceFormHistory_(
  existingHistoryIds, history,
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
  if (options?.retry && existingHistoryIds.has(historyId.toLowerCase())) {
    return { historyId, changeSummary };
  }
  history.push({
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

  return {
    historyId: historyId,
    changeSummary: changeSummary
  };
}

function writeMaintenanceFrequencyAuditBatch_(existingAuditIds, audit, changes, actor, recordId, period, data, batch, formType) {
  const formName = ITSM_MAINTENANCE_FORM_NAMES[formType];
  changes.forEach(function (change) {
    const { rowKey, frequency, periodKey, status, previous } = change;
    const eventId = [formType === "weekly_monitoring" ? "weekly-batch" : "frequency-batch", batch.id, rowKey, frequency, periodKey].join(":");
    if (batch.retry && existingAuditIds.has(eventId.toLowerCase())) return;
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
    audit.push(record);
  });
}

function bumpRealtimeRevisions_(properties, domains, options) {
  const config = options || {};
  const normalizedDomains = normalizeRealtimeDomains_(domains);
    const raw = properties;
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
    Object.assign(properties, updates);
    return {
      success: true,
      revision: globalRevision,
      domains: domainState,
      updatedAt: now,
      lastEvent: event
    };
}

function encodeMaintenanceSheetRecord_(headerMap, record) {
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
  if (missing.length) throw new CompatibilityFallback('Chunk columns must be initialized by the compatibility writer.');
  return result;
}

// Native service: per-request closure retains exact batch normalization while
// persistence is exclusively through the SQL repository.
export function createOccurrenceRules(repository, sheets, state) {
async function saveITMaintenanceFrequencyPeriod(payload, batch) {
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

  if (!appendOnlyEvent) throw new CompatibilityFallback("Not an append-only form.");
  const sheetName = sheets[formType];
  const context = await repository.load(sheetName, logicalRecordId, period, batch?.id, batch?.retry === true);
  if (!context) throw new CompatibilityFallback('Collection headers require compatibility handling.');
  const {historyIds, auditIds, lastPosition, formHeaders, historyHeaders, auditHeaders} = context;
  if (!validHeaders(formHeaders, getMaintenanceFormHeaders_()) ||
      !validHeaders(historyHeaders, getMaintenanceHistoryHeaders_()) ||
      !validHeaders(auditHeaders, ITSM_AUDIT_HEADERS)) throw new CompatibilityFallback('Noncanonical collection headers.');
  const forms = context.forms.map(({position,fields})=>({position,fields:Object.fromEntries(formHeaders.map(h=>[h,fields[h]??""]))}));
  const history = [];
  const audit = [];
  const properties = state.properties;
  let persistenceStarted = false;
  try {
  if (peripheralOnly) {
    const structureRecord = latestEvent(forms, properties, formType, "structure", "STRUCTURE")?.record;
    let allowedRows;
    try { allowedRows = getPeripheralMaintenanceRows_(formType, structureRecord); }
    catch (error) { return {success:false,retryable:!!batch,message:"IT maintenance occurrence save failed: "+error.toString()}; }
    const targets = batch ? batch.changes.map(change => change.rowKey) : [rowKey];
    if (!targets.every(key => allowedRows.has(key))) return peripheralMaintenanceEditForbidden_();
  }
  const currentRow = latestEvent(forms, properties, formType, role, period);
  const currentRowNumber = currentRow?.position || 0;
  let previousData = {};
  if (currentRow) {
    const serialized = String(currentRow.record.Form_Data || "").trim();
    if (serialized) {
      try {
        const parsed = JSON.parse(serialized);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) previousData = parsed;
      } catch {
        return { success: false, message: "Stored maintenance form data is not valid JSON." };
      }
    }
  }

    const receipts = Array.isArray(previousData[ITSM_WEEKLY_BATCH_RECEIPTS])
      ? previousData[ITSM_WEEKLY_BATCH_RECEIPTS] : [];
    const previousUpdatedAt = normalizeSheetDate_(currentRow?.record?.Last_Updated);
    const noopReceipt = batch && (formType === "weekly_monitoring" ? period : logicalRecordId) + ":" + batch.id;
    const replayedBatch = batch && (receipts.includes(batch.id) ||
      (batch.retry && (
        getWeeklyNoopReceipts_(properties).includes(noopReceipt) ||
        forms.some(({fields}) => String(fields.Record_ID || "").toLowerCase() === (logicalRecordId + ":evt:batch:" + batch.id).toLowerCase())
      )));
    if (replayedBatch) {
      if (currentRow) rememberWeeklyCurrentRow_(properties, currentRow.record, currentRowNumber);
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
        if (currentRow) rememberWeeklyCurrentRow_(properties, currentRow.record, currentRowNumber);
        properties[ITSM_WEEKLY_NOOP_RECEIPTS] = JSON.stringify(getWeeklyNoopReceipts_(properties).concat(noopReceipt).slice(-60));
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

    const rowNumber = lastPosition + 1;
    const saveAction = currentRowNumber ? "Appended" : "Created";
    const actor = auditActorFrom_(request, record.Saved_By, record.Saved_By_Role);
    const historyResult = appendMaintenanceFormHistory_(historyIds, history, record, data, previousData, saveAction, now,
      batch ? {id:(formType === "weekly_monitoring" ? "weekly-batch-" : "frequency-batch-") + batch.id, retry:batch.retry} : undefined);
    if (batch) writeMaintenanceFrequencyAuditBatch_(auditIds, audit, changedOccurrences, actor, logicalRecordId, period, data, batch, formType);
    record.Created_At = now;
    rememberWeeklyCurrentRow_(properties, record, rowNumber);
    const realtime = bumpRealtimeRevisions_(properties, ["maintenance","dashboard"], {
      action:"maintenance.frequency.event.appended", recordId:physicalRecordId, actor:record.Saved_By, actorRole:record.Saved_By_Role
    });

    const occurrenceActor = auditActorFrom_(request, record.Saved_By, record.Saved_By_Role);
    const occurrenceNewDisplay = auditStatusDisplay_(status);
    const occurrenceOldDisplay = auditStatusDisplay_(previousOccurrenceStatus);
    if (!batch && previousOccurrenceStatus !== status) {
      const task = auditOccurrenceTask_(data, rowKey, request.auditTask,
        formType === "housekeeping_maintenance_schedule" ? request : null);
      const occurrenceLabel = task.taskName || task.specific || "maintenance check";
      audit.push(buildAuditRecord_({
        actorContext: request, user: occurrenceActor.user, role: occurrenceActor.role, userId: occurrenceActor.userId,
        module: formName, category: "Maintenance",
        action: occurrenceNewDisplay === "blank" ? "Cleared Maintenance Item" : "Updated Maintenance Frequency",
        eventCode: occurrenceNewDisplay === "blank" ? "maintenance.status.cleared" : "maintenance.frequency.updated",
        recordId: logicalRecordId, fieldPath: rowKey + ":" + frequency + ":" + periodKey,
        oldValue: occurrenceOldDisplay, newValue: occurrenceNewDisplay,
        details: (occurrenceNewDisplay === "blank" ? "Cleared" : "Changed") + " " + (occurrenceLabel || rowKey) + " " + frequency.toUpperCase() + " occurrence for " + periodKey + (occurrenceNewDisplay === "blank" ? "." : " from " + occurrenceOldDisplay + " to " + occurrenceNewDisplay + "."),
        source: occurrenceActor.source, severity: occurrenceNewDisplay === "X" ? "Warning" : (occurrenceNewDisplay === "✓" ? "Success" : "Info"),
        metadata: { formType, period, frequency, periodKey, rowKey, ...task }
      }));
    }

    // Assemble every record before the first SQL write. A compatibility
    // fallback can only occur here, never after persistence has begun.
    const changes = {formType, inserts:[{position:rowNumber, fields:encodeFields(formHeaders, record)}],
      history:history.map(row=>encodeFields(historyHeaders,row)),
      audit:audit.map(row=>encodeFields(auditHeaders,row,!batch))};
    persistenceStarted = true;
    await repository.persist(changes);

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
    // Errors before SQL writes retain the legacy validation response.
    // Once persistence has begun, always let the transaction roll back.
    if (persistenceStarted || error instanceof CompatibilityFallback) throw error;
    return {success:false,retryable:!!batch,message:"IT maintenance occurrence save failed: "+error.toString()};
  }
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
function saveWeeklyMaintenanceFrequencyBatch(payload) {
  return saveMaintenanceFrequencyBatch({ ...payload, formType: "weekly_monitoring", form_type: "weekly_monitoring" });
}
  return {saveITMaintenanceFrequencyPeriod, saveMaintenanceFrequencyBatch, saveWeeklyMaintenanceFrequencyBatch};
}


export class CompatibilityFallback extends Error {}
function validHeaders(headers, required) {
  return Array.isArray(headers) && headers.every(h=>typeof h==='string' && h!=='' && h.trim()===h && !isUnsafeMaintenancePatchKey_(h)) &&
    new Set(headers).size===headers.length && required.every(h=>headers.includes(h));
}
function encodeFields(headers, record, escapeText=true) {
  const map=Object.fromEntries(headers.map((h,i)=>[h,i+1]));
  const encoded=encodeMaintenanceSheetRecord_(map,record);
  return Object.fromEntries(headers.filter(h=>Object.hasOwn(encoded,h)&&encoded[h]!==''&&encoded[h]!=null)
    .map(h=>[h,escapeText?asSpreadsheetText_(encoded[h]):encoded[h]]));
}
function getWeeklyNoopReceipts_(properties) {
  try {const v=JSON.parse(properties[ITSM_WEEKLY_NOOP_RECEIPTS]||'[]');return Array.isArray(v)?v:[];} catch{return [];}
}
function rememberWeeklyCurrentRow_(properties,record,position) {
  const key=weeklyCurrentIndexKey_(record.Form_Type,record.Role,record.Period);
  if(key)properties[key]=JSON.stringify([position,record.Record_ID]);
}
function latestEvent(forms,properties,type,role,period) {
  const key=weeklyCurrentIndexKey_(type,role,period);
  const mapped=forms.map(({position,fields})=>{
    const record={...fields};decodeMaintenanceSheetRecord_(record);return {position,record};
  });
  if(key)try {
    const pointer=JSON.parse(properties[key]||'null');
    if(Array.isArray(pointer)&&Number.isInteger(pointer[0])&&pointer[0]>=2){
      const selected=mapped.find(x=>x.position===pointer[0]);
      if(selected && String(selected.record.Record_ID)===pointer[1] &&
        String(selected.record.Form_Type)===type && normalizeMaintenanceRole_(selected.record.Role)===role &&
        normalizeMaintenancePeriod_(selected.record.Period)===period)return selected;
    }
  }catch{}
  let list=mapped;
  if(role==='structure'){
    const structural=mapped.filter(x=>String(x.record.Role)==='structure');
    if(!structural.length)return;
    const first=structural[0].position,last=structural.at(-1).position;
    list=list.filter(x=>x.position>=first&&x.position<=last);
  }
  let result;
  for(const item of list){
    const r=item.record;
    if(String(r.Form_Type||'').trim()!==type||normalizeMaintenanceRole_(r.Role)!==normalizeMaintenanceRole_(role)||
      normalizeMaintenancePeriod_(r.Period)!==normalizeMaintenancePeriod_(period))continue;
    // The original comparator expects serialized timestamps. Unusual imported
    // types use compatibility handling rather than changing legacy ordering.
    if(r.Last_Updated && typeof r.Last_Updated!=='string')throw new CompatibilityFallback('Nontext timestamp.');
    if(!result || String(r.Last_Updated||'').localeCompare(String(result.record.Last_Updated||''))>=0)result=item;
  }
  return result;
}

// Batch 12C shares these already-verified rules without changing 12B execution.
export {
  ITSM_MAINTENANCE_FORM_NAMES,
  ITSM_WEEKLY_BATCH_RECEIPTS,
  ITSM_MAINTENANCE_MAX_JSON_LENGTH,
  ITSM_MAINTENANCE_CELL_CHUNK_SIZE,
  ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES,
  ITSM_AUDIT_HEADERS,
  normalizeMaintenanceRole_,
  normalizeMaintenancePeriod_,
  isRestrictedITMaintenanceEditor_,
  peripheralMaintenanceEditForbidden_,
  isITMaintenanceFormType_,
  getMaintenanceLogicalRecordId_,
  isAppendOnlyMaintenanceEvent_,
  getPeripheralMaintenanceRows_,
  normalizeSheetDate_,
  stampITMaintenanceOccurrences_,
  buildMaintenanceReadableSummary_,
  createMaintenanceEventId_,
  valuesEqualForMaintenanceHistory_,
  cloneMaintenanceObject_,
  isUnsafeMaintenancePatchKey_,
  isITMaintenanceFrequencyDisabled_,
  normalizeMaintenanceStatus_,
  auditNormalizeValue_,
  auditStatusDisplay_,
  auditActorFrom_,
  buildAuditRecord_,
  appendMaintenanceFormHistory_,
  bumpRealtimeRevisions_,
  rememberWeeklyCurrentRow_,
  getMaintenanceFormHeaders_,
  getMaintenanceHistoryHeaders_,
  decodeMaintenanceSheetRecord_,
  encodeMaintenanceSheetRecord_,
  asSpreadsheetText_,
  validHeaders,
  latestEvent
};



