// Batch 12C: native remaining maintenance-write business rules.
// Extracted source-derived rules retain the original validation and merge behavior.
// No runtime Code.gs dispatcher or Workbook on the native execution path.
import {createMaintenanceWriteRepository,NATIVE_MAINTENANCE_WRITE_REPOSITORY_VERSION} from '../repositories/maintenance-write.mjs';
import {CompatibilityFallback,ITSM_MAINTENANCE_FORM_NAMES,ITSM_WEEKLY_BATCH_RECEIPTS,ITSM_MAINTENANCE_MAX_JSON_LENGTH,ITSM_MAINTENANCE_CELL_CHUNK_SIZE,ITSM_IT_MAINTENANCE_DISABLED_FREQUENCIES,ITSM_AUDIT_HEADERS,normalizeMaintenanceRole_,normalizeMaintenancePeriod_,isRestrictedITMaintenanceEditor_,peripheralMaintenanceEditForbidden_,isITMaintenanceFormType_,getMaintenanceLogicalRecordId_,isAppendOnlyMaintenanceEvent_,getPeripheralMaintenanceRows_,normalizeSheetDate_,stampITMaintenanceOccurrences_,buildMaintenanceReadableSummary_,createMaintenanceEventId_,valuesEqualForMaintenanceHistory_,cloneMaintenanceObject_,isUnsafeMaintenancePatchKey_,isITMaintenanceFrequencyDisabled_,normalizeMaintenanceStatus_,auditNormalizeValue_,auditStatusDisplay_,auditActorFrom_,buildAuditRecord_,appendMaintenanceFormHistory_,bumpRealtimeRevisions_,rememberWeeklyCurrentRow_,getMaintenanceFormHeaders_,getMaintenanceHistoryHeaders_,decodeMaintenanceSheetRecord_,encodeMaintenanceSheetRecord_,asSpreadsheetText_,validHeaders,latestEvent} from './maintenance-occurrence-rules.mjs';
export const NATIVE_MAINTENANCE_WRITE_VERSION='12C';
if(NATIVE_MAINTENANCE_WRITE_REPOSITORY_VERSION!==NATIVE_MAINTENANCE_WRITE_VERSION)throw new Error('Mismatched Batch 12C repository.');
const HISTORY='Maintenance_Form_History',AUDIT='Audit_Trail',LOG='Maintenance_Logs';
const LOG_HEADERS=['Timestamp','User','Role','Asset_ID','Tasks','Remarks'];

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

function auditLogMaintenanceChanges_(context, output) {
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
    output.push(buildAuditRecord_(Object.assign({}, common, {
      action: "Created Maintenance Record",
      eventCode: "maintenance.record.created",
      details: "Created " + formName + " record for " + String(cfg.period || "the selected period") + ".",
      severity: "Success",
      metadata: { formType: formType, period: cfg.period || "" }
    })));
    return;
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
  output.push(...events.map(buildAuditRecord_));
}


function canonicalHeaders(collection, required) {
  const original=collection.headers;
  if(original!==null && !validHeaders(original,required))throw new CompatibilityFallback('Noncanonical collection headers.');
  const headers=[...(original||[])];
  // Missing collections initialize with required headers. Existing incomplete
  // or noncanonical layouts use compatibility handling. New chunk names can
  // be appended after a successful preflight; no existing name is remapped.
  for(const key of required)if(!headers.includes(key))headers.push(key);
  return headers;
}
function prepareFields(headers,record,prior={}) {
  // Allocate any required chunk columns before using the shared encoding rules.
  const json=record.Form_Data;
  if(typeof json==='string'&&headers.includes('Form_Data')){
    let count=0;
    for(let start=0;start<json.length;){
      let end=Math.min(start+ITSM_MAINTENANCE_CELL_CHUNK_SIZE,json.length);
      const last=json.charCodeAt(end-1);
      if(end<json.length&&last>=0xd800&&last<=0xdbff)end--;
      count++;start=end;
    }
    for(let i=2;i<=count;i++)if(!headers.includes('Form_Data_'+i))headers.push('Form_Data_'+i);
  }
  const encoded=encodeMaintenanceSheetRecord_(Object.fromEntries(headers.map((h,i)=>[h,i+1])),record);
  const result={};
  for(const h of headers){
    // An unchanged stored value is not escaped again when updating a stable ID.
    const value=Object.hasOwn(encoded,h)?asSpreadsheetText_(encoded[h]):prior[h];
    if(value!==''&&value!=null)result[h]=value;
  }
  return result;
}
function mapForms(rows,headers) {
  return rows.map(({position,fields})=>({position,fields:Object.fromEntries(headers.map(h=>[h,fields[h]??'']))}));
}
function exactRecord(forms,logicalId){
  const key=logicalId.trim().toLowerCase();
  if(!key)return;
  const hit=forms.find(x=>String(x.fields.Record_ID).toLowerCase()===key);
  if(!hit)return;
  const record={...hit.fields};decodeMaintenanceSheetRecord_(record);
  return {position:hit.position,record};
}
function headerChanges(collections,layouts){
  return [...layouts].filter(([name,headers])=>JSON.stringify(collections.get(name).headers)!==JSON.stringify(headers))
    .map(([name,headers])=>({name,headers}));
}
function currentRecord(forms,properties,type,role,period,logicalId,appendOnly){
  return appendOnly?latestEvent(forms,properties,type,role,period):exactRecord(forms,logicalId);
}
async function loadFormContext(repository,sheetName,logicalId,period){
  const collections=await repository.load(sheetName,logicalId,period);
  if(!collections)throw new CompatibilityFallback('Imported position 1 or unexpected row layout.');
  const form=collections.get(sheetName),history=collections.get(HISTORY),audit=collections.get(AUDIT);
  const formHeaders=canonicalHeaders(form,getMaintenanceFormHeaders_());
  const historyHeaders=canonicalHeaders(history,getMaintenanceHistoryHeaders_());
  const auditHeaders=canonicalHeaders(audit,ITSM_AUDIT_HEADERS);
  // Do not reinterpret any extra physical fields in old layouts when adding names.
  if(form.rows.some(({fields})=>Object.keys(fields).some(k=>!formHeaders.includes(k))))throw new CompatibilityFallback('Unmapped imported form columns.');
  return {collections,forms:mapForms(form.rows,formHeaders),lastPosition:form.lastPosition,formHeaders,historyHeaders,auditHeaders};
}

function createRules(repository,sheets,properties,verifiedActor,authorize){
  // Plan all changes first. Return compatibility fallback before any SQL mutation.
  let persistenceStarted=false, reading=false;
  const readRepository={...repository,async load(...args){
    reading=true;
    const result=await repository.load(...args);
    reading=false;
    return result;
  }};
  async function checkHeaderChanges(collections,changes){
    const names=changes.filter(item=>collections.get(item.name).headers!==null).map(item=>item.name);
    if(!names.length)return;
    reading=true;
    const safe=await repository.canExtendHeaders(names);
    reading=false;
    if(!safe)throw new CompatibilityFallback('Existing imported fields must not be remapped.');
  }
  async function commitForm(context,sheetName,formType,record,position,append,history,audit){
    const {collections,forms,formHeaders,historyHeaders,auditHeaders}=context;
    const prior=append?{}:forms.find(x=>x.position===position)?.fields;
    if(!append&&!prior)throw new Error('Missing stable maintenance record.');
    const row={position,fields:prepareFields(formHeaders,record,prior)};
    const historyRows=history.map(r=>prepareFields(historyHeaders,r));
    const auditRows=audit.map(r=>prepareFields(auditHeaders,r));
    const headers=headerChanges(collections,new Map([[sheetName,formHeaders],[HISTORY,historyHeaders],[AUDIT,auditHeaders]]));
    const changes={formType,updates:append?[]:[row],inserts:append?[row]:[],history:historyRows,audit:auditRows};
    await checkHeaderChanges(collections,headers);
    persistenceStarted=true;
    await repository.ensureHeaders(headers);
    await repository.persist(changes);
  }

async function saveMaintenanceForm(payload) {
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

  const sheetName=sheets[formType];
  const context=await loadFormContext(readRepository,sheetName,logicalRecordId,period);
  const {forms,lastPosition}=context;
  const now=new Date().toISOString();
  const currentRow=currentRecord(forms,properties,formType,role,period,logicalRecordId,appendOnlyEvent);
  const previousRowNumber=currentRow?.position||0;
  let previousData=null;
    if (previousRowNumber) {
      if (currentRow) {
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
          getPeripheralMaintenanceRows_(formType,latestEvent(forms,properties,formType,"structure","STRUCTURE")?.record), formType)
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

    const append=appendOnlyEvent||!previousRowNumber;
    const rowNumber=append?lastPosition+1:previousRowNumber;
    const saveAction=previousRowNumber?(appendOnlyEvent?"Appended":"Updated"):"Created";
    if(append)record.Created_At=now;
    const history=[],audit=[];
    const historyResult=appendMaintenanceFormHistory_(new Set(),history,record,authoritativeData,previousData,saveAction,now);
    rememberWeeklyCurrentRow_(properties,record,rowNumber);
    if(isStructureRecord){
      const last=Number(properties.ITSM_MAINTENANCE_STRUCTURE_REVISION||0)||0;
      properties.ITSM_MAINTENANCE_STRUCTURE_REVISION=String(last+1);
    }

    const realtime =
      bumpRealtimeRevisions_(properties,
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
    }, audit);

    await commitForm(context,sheetName,formType,record,rowNumber,append,history,audit);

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

}

async function patchMaintenanceForm(payload) {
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

  const sheetName=sheets[formType];
  const context=await loadFormContext(readRepository,sheetName,logicalRecordId,period);
  const {forms,lastPosition}=context;
  const currentRow=currentRecord(forms,properties,formType,role,period,logicalRecordId,appendOnlyEvent);
  const sourceRowNumber=currentRow?.position||0;
    if (!sourceRowNumber && !allowFirstGpmpSave) {
      return {
        success: false,
        message:
          "Maintenance record was not found: " +
          logicalRecordId
      };
    }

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
      const allowedRows = getPeripheralMaintenanceRows_(formType,latestEvent(forms,properties,formType,"structure","STRUCTURE")?.record);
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
    const targetRowNumber = appendRow ? lastPosition+1 : sourceRowNumber;
    const saveAction = created ? "Created" : appendOnlyEvent ? "Appended" : "Updated";
    if (created) record.Created_At = now;
    const history=[],audit=[];
    const historyResult=appendMaintenanceFormHistory_(new Set(),history,record,updatedData,previousData,saveAction,now);
    rememberWeeklyCurrentRow_(properties,record,targetRowNumber);

    const realtime =
      bumpRealtimeRevisions_(properties,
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
    }, audit);

    await commitForm(context,sheetName,formType,record,targetRowNumber,appendRow,history,audit);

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

}

function saveWeeklyMonitoring(payload) {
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
  if (verifiedActor && !authorize("saveMaintenanceForm", form, verifiedActor)) {
    return { success: false, code: "forbidden", message: "Your account is not authorized for this action." };
  }
  return saveMaintenanceForm(form);
}

async function submitMaintenanceLog(payload) {
  const request = payload || {};
  const collections=await readRepository.load(LOG,"","",true);
  if(!collections)throw new CompatibilityFallback('Noncanonical log collection.');
  const log=collections.get(LOG),auditCollection=collections.get(AUDIT);
  const logHeaders=canonicalHeaders(log,LOG_HEADERS),auditHeaders=canonicalHeaders(auditCollection,ITSM_AUDIT_HEADERS);
  const record={
    Timestamp: new Date().toISOString(),
    User: verifiedActor.name || "",
    Role: verifiedActor.role || "",
    Asset_ID: request.asset_id || "General",
    Tasks: request.tasks || "",
    Remarks: request.remarks || ""
  };
  const realtime = bumpRealtimeRevisions_(properties,
    ["maintenance", "dashboard"],
    {
      action: "maintenance.log.created",
      recordId: String(request.asset_id || "General"),
      actor: String(verifiedActor.name || ""),
      actorRole: String(verifiedActor.role || "")
    }
  );
  const maintenanceLogActor = auditActorFrom_(request);
  const audit=buildAuditRecord_({
    actorContext: request, user: maintenanceLogActor.user, role: maintenanceLogActor.role, userId: maintenanceLogActor.userId,
    module: "Maintenance Log", category: "Maintenance", action: "Created Maintenance Log",
    eventCode: "maintenance.log.created", recordId: String(request.asset_id || "General"),
    newValue: String(request.tasks || ""),
    details: "Logged maintenance completion" + (request.tasks ? " for “" + request.tasks + "”" : "") + ".",
    source: maintenanceLogActor.source, severity: "Success", metadata: { remarks: request.remarks || "" }
  });
  const fields=prepareFields(logHeaders,record);
  const auditRows=[prepareFields(auditHeaders,audit)];
  const headers=headerChanges(collections,new Map([[LOG,logHeaders],[AUDIT,auditHeaders]]));
  persistenceStarted=true;
  await repository.ensureHeaders(headers);
  await repository.persistLog(log.lastPosition+1,fields,auditRows);
  return {
    success: true,
    message: "Maintenance log saved.",
    realtime: realtime
  };
}
  return {async run(action,request){
    try{
      const response=await ({saveMaintenanceForm,saveMaintenanceRecordEditsBatch:saveMaintenanceForm,
        patchMaintenanceForm,saveWeeklyMonitoring,submitMaintenanceLog})[action](request);
      // Legacy responseJSON omits undefined fields.
      return JSON.parse(JSON.stringify(response));
    }catch(error){
      // SQL errors (including load/check) must always escape for rollback.
      if(persistenceStarted && error instanceof CompatibilityFallback)throw new Error('Unexpected compatibility failure after persistence began.',{cause:error});
      if(persistenceStarted || reading || error instanceof CompatibilityFallback)throw error;
      if(action==='patchMaintenanceForm')return {success:false,message:'Maintenance patch failed: '+error.toString()};
      return {success:false,error:'Server Error: '+error.toString()};
    }
  }};
}

export async function saveNativeMaintenanceForm(tx,action,request,state,sheets,verifiedActor,authorize){
  const properties=structuredClone(state.properties);
  const rules=createRules(createMaintenanceWriteRepository(tx,sheets),sheets,properties,verifiedActor,authorize);
  try{return {response:await rules.run(action,request),properties};}
  catch(error){if(error instanceof CompatibilityFallback)return null;throw error;}
}
    