












const actions = {
    _publishRealtimeFallback(result, domains, meta = {}) {
        if (result?.realtime) return;
        if (
            typeof window !== 'undefined' &&
            window.itsmRealtime &&
            typeof window.itsmRealtime.notifyLocalChange === 'function'
        ) {
            window.itsmRealtime.notifyLocalChange(domains, {
                action: meta.action || '',
                reason: meta.reason || 'actions-fallback',
                revision: Number(meta.revision) || 0,
                eventId: meta.eventId || ''
            });
        }
    },
    async _refreshAfterRealtimeChange(domains, fallbackView = '') {
        if (
            typeof router !== 'undefined' &&
            typeof router.refreshRealtimeDomains === 'function'
        ) {
            await router.refreshRealtimeDomains(domains, {
                silent: true,
                preserveUiState: true,
                source: 'local-action',
                reason: 'mutation-success'
            });
            return;
        }
        if (
            fallbackView &&
            typeof router !== 'undefined' &&
            typeof router.load === 'function'
        ) {
            await router.load(fallbackView);
        }
    },
    async _logClientAuditEvent(eventCode, payload = {}) {
        if (typeof api === 'undefined' || typeof api.post !== 'function') return false;

        const request = {
            event_code: String(eventCode || '').trim(),
            module: String(payload.module || 'System'),
            record_id: String(payload.recordId || payload.record_id || ''),
            field_path: String(payload.fieldPath || payload.field_path || ''),
            old_value: payload.oldValue ?? payload.old_value ?? '',
            new_value: payload.newValue ?? payload.new_value ?? '',
            details: String(payload.details || ''),
            metadata: payload.metadata && typeof payload.metadata === 'object'
                ? payload.metadata
                : {},
            user_id: window.currentUser?.userId || window.currentUser?.id || '',
            user: window.currentUser?.name || '',
            name: window.currentUser?.name || '',
            role: window.currentUser?.role || 'User',
            source: window.currentUser?.role === 'IT Personnel' ? 'IT Portal' : (window.currentUser?.role || 'User'),
            device: navigator?.userAgent || ''
        };

        try {
            const result = await api.post('logApprovedClientAuditEvent', request);
            if (!result?.success) {
                console.warn('[Audit Trail] Client event was not recorded:', eventCode, result);
                return false;
            }
            return true;
        } catch (error) {
            console.warn('[Audit Trail] Client event logging failed:', eventCode, error);
            return false;
        }
    },

    _invalidateRouterDatasets(domains = []) {
        if (
            typeof router === 'undefined' ||
            !router._datasetLoaded
        ) {
            return;
        }
        const values = Array.isArray(domains)
            ? domains
            : [domains];
        values.forEach((value) => {
            const domain = String(value || '')
                .trim()
                .toLowerCase();
            const key =
                domain === 'repairhistory'
                    ? 'repair_history'
                    : domain;
            if (
                Object.prototype.hasOwnProperty.call(
                    router._datasetLoaded,
                    key
                )
            ) {
                router._datasetLoaded[key] = false;
            }
        });
    },
    async _syncAfterMutation(
        result,
        domains,
        fallbackView = ''
    ) {
        this._invalidateRouterDatasets(domains);
        if (result?.realtime) {
            return {
                success: true,
                deferredToRealtime: true
            };
        }
        await this._refreshAfterRealtimeChange(
            domains,
            fallbackView
        );
        return {
            success: true,
            deferredToRealtime: false
        };
    },
    /* Repair request */
    generateRepairRequesterId() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        let randomNumber;
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            const values = new Uint32Array(1);
            window.crypto.getRandomValues(values);
            randomNumber = 100000 + (values[0] % 900000);
        } else {
            randomNumber = Math.floor(100000 + Math.random() * 900000);
        }
        return `USR-${yyyy}${mm}${dd}-${randomNumber}`;
    },
    prepareRepairRequesterIdentity(forceNewId = true) {
        const idField = document.getElementById('req-id');
        const nameField = document.getElementById('req-from');
        if (idField && (forceNewId || !String(idField.value || '').trim())) {
            idField.value = this.generateRepairRequesterId();
        }
        if (nameField) {
            const role = String(window.currentUser?.role || '').trim();
            const currentName = String(
                window.currentUser?.name ||
                window.currentUser?.fullName ||
                ''
            ).trim();

            if (role === 'IT Personnel' && currentName) {
                nameField.value = currentName;
            } else {
                nameField.value = '';
            }

            nameField.removeAttribute('readonly');
        }
    },
    _repairSubmitting: false,
    _ticketStatusPromises: new Map(),
    _setRepairSubmitting(isSubmitting) {
        const form = document.getElementById('repair-request-page');
        const submitButton = document.getElementById('repair-submit-button');
        const cancelButton = document.getElementById('repair-cancel-button');
        this._repairSubmitting = Boolean(isSubmitting);
        if (submitButton) {
            submitButton.disabled = Boolean(isSubmitting);
            submitButton.classList.toggle('opacity-70', Boolean(isSubmitting));
            submitButton.classList.toggle('cursor-not-allowed', Boolean(isSubmitting));
            submitButton.innerHTML = isSubmitting
                ? '<i class="fa-solid fa-circle-notch fa-spin"></i> Submitting...'
                : '<i class="fa-solid fa-paper-plane"></i> Submit Request';
        }
        if (cancelButton) {
            cancelButton.disabled = Boolean(isSubmitting);
            cancelButton.classList.toggle('opacity-50', Boolean(isSubmitting));
            cancelButton.classList.toggle('cursor-not-allowed', Boolean(isSubmitting));
        }
        const existingOverlay = document.getElementById('repair-submit-loader');
        if (!isSubmitting) {
            existingOverlay?.remove();
            return;
        }
        if (!form || existingOverlay) return;
        form.classList.add('relative');
        const overlay = document.createElement('div');
        overlay.id = 'repair-submit-loader';
        overlay.className = 'absolute inset-0 z-[80] flex items-center justify-center bg-white/85 p-4';
        overlay.innerHTML = `<div class="w-full max-w-sm rounded-xl border border-slate-200 bg-white px-8 py-7 text-center shadow-xl"><div class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600"><i class="fa-solid fa-circle-notch fa-spin text-2xl"></i></div><h3 class="text-base font-bold text-slate-800">Submitting Repair Request</h3><p class="mt-2 text-sm text-slate-500">Saving your request to the ITSM database. Please wait...</p></div>`;
        form.appendChild(overlay);
    },
    /* Repair feedback */
    _escapeRepairReceipt(value) {
        return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
    },
    printRepairReceipt(result,payload) {
        const esc=(value)=>this._escapeRepairReceipt(value||'—');
        const submittedAt=result?.created_at||new Date().toISOString();
        const formattedSubmittedAt=(()=>{
            const parsed=new Date(submittedAt);
            return Number.isNaN(parsed.getTime())?String(submittedAt||''):parsed.toLocaleString('en-PH',{month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
        })();
        const rows=[
            ['Ticket ID',result?.ticket_id||'—'],
            ['Requested By',payload?.user||'—'],
            ['Requester Reference',payload?.user_id||'—'],
            ['Date Submitted',formattedSubmittedAt],
            ['Priority',payload?.priority||'Medium'],
            ['Property / Asset No.',payload?.asset_id||'—'],
            ['Property / Equipment',payload?.asset_name||'—'],
            ['Asset Category',payload?.asset_category||'—'],
            ['Asset Type',payload?.receipt_asset_type||'—'],
            ['Accountable Person',payload?.receipt_accountable||'—'],
            ['Software / Related Details',payload?.software||'—'],
            ['Repair Requested',payload?.desc||'—'],
            ['Form Date',payload?.date||'—']
        ];
        const receiptWindow=window.open('','_blank','width=1200,height=850');
        if(!receiptWindow){alert('Please allow pop-ups temporarily so the repair request print preview can open.');return;}
        void this._logClientAuditEvent('report.printed',{
            module:'Repair Request',
            recordId:String(result?.ticket_id||''),
            fieldPath:'repair_request.receipt',
            newValue:'Printed',
            details:`Printed the repair request receipt for ${String(result?.ticket_id||'the submitted request')}.`,
            metadata:{
                report_type:'Repair Request Receipt',
                ticket_id:String(result?.ticket_id||''),
                requester_id:String(payload?.user_id||''),
                requester_name:String(payload?.user||''),
                asset_id:String(payload?.asset_id||''),
                asset_name:String(payload?.asset_name||''),
                asset_category:String(payload?.asset_category||''),
                priority:String(payload?.priority||'Medium')
            }
        });
        const rowHtml=rows.map(([label,value])=>`<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>`).join('');
        receiptWindow.document.open();
        receiptWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Repair Request Print Preview - ${esc(result?.ticket_id||'')}</title><style>@page{size:A4 landscape;margin:6.4mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#475569;font-family:Arial,sans-serif;color:#0f172a;font-size:11px}.preview-toolbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#1f2937;color:#fff;padding:12px 18px;box-shadow:0 2px 10px rgba(15,23,42,.35)}.preview-title{font-size:13px;font-weight:700}.preview-meta{margin-top:2px;font-size:10px;color:#cbd5e1}.preview-actions{display:flex;gap:8px}.preview-btn{border:1px solid rgba(255,255,255,.18);border-radius:7px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer}.preview-btn.close{background:#374151;color:#fff}.preview-btn.print{background:#2563eb;color:#fff;border-color:#2563eb}.preview-stage{padding:18px;overflow:auto}.page{width:284.2mm;min-height:197.2mm;margin:0 auto;background:#fff;padding:10mm 12mm 9mm;display:flex;flex-direction:column;box-shadow:0 12px 30px rgba(15,23,42,.35)}.content{flex:1}.head{text-align:center;border-bottom:2px solid #0f172a;padding-bottom:9px;margin-bottom:12px}.head h1{font-size:17px;margin:0 0 3px}.head h2{font-size:13px;margin:0 0 2px}.head p{margin:0;color:#475569;font-size:10px}.ticket{display:flex;justify-content:space-between;gap:12px;border:1px solid #cbd5e1;background:#f8fafc;padding:8px 10px;margin-bottom:11px}.ticket strong{font-size:13px}.section-title{font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #cbd5e1;padding:6px 7px;vertical-align:top;text-align:left;word-break:break-word}th{width:31%;background:#f8fafc;font-weight:700}.footer{margin-top:12px;padding-top:8px;border-top:1px solid #cbd5e1;color:#64748b;font-size:9px;text-align:center}.signatures{margin-top:auto;padding-top:14mm;display:grid;grid-template-columns:1fr 1fr;gap:16mm}.signature-box{min-width:0}.signature-label{font-size:10px;margin-bottom:12mm}.signature-name{width:100%;border:0;border-bottom:1px solid #64748b;padding:3px 4px;text-align:center;font-size:12px;font-weight:700;text-transform:uppercase;outline:none;background:transparent}.signature-name::placeholder{color:#94a3b8;font-weight:400;text-transform:none}.signature-role{margin-top:4px;text-align:center;font-size:9px;font-style:italic;color:#64748b}@media print{html,body{background:#fff}.preview-toolbar{display:none!important}.preview-stage{padding:0!important;overflow:visible!important}.page{width:auto;min-height:0;height:auto;margin:0;padding:0;box-shadow:none;overflow:visible}.signature-name::placeholder{color:transparent}}</style></head><body><div class="preview-toolbar"><div><div class="preview-title">Repair Request Print Preview</div><div class="preview-meta">A4 Landscape · Narrow Margins · Fit to Page</div></div><div class="preview-actions"><button type="button" class="preview-btn close" onclick="window.close()">Close</button><button type="button" class="preview-btn print" onclick="window.print()">Print</button></div></div><div class="preview-stage"><div class="page"><div class="content"><div class="head"><h1>TESDA ALBAY PROVINCIAL OFFICE</h1><h2>ITSM Repair Request Receipt</h2><p>Repair Request Acknowledgement / Reference Copy</p></div><div class="ticket"><div><span>Ticket ID</span><br><strong>${esc(result?.ticket_id||'—')}</strong></div></div><div class="section-title">Request and Property Details</div><table>${rowHtml}</table><div class="footer"></div></div><div class="signatures"><div class="signature-box"><div class="signature-label">Prepared By:</div><input class="signature-name" type="text" placeholder="Enter name"><div class="signature-role"></div></div><div class="signature-box"><div class="signature-label">Approved By:</div><input class="signature-name" type="text" placeholder="Enter name"><div class="signature-role"></div></div></div></div></div></body></html>`);
        receiptWindow.document.close();
        receiptWindow.focus();
    },
    showRepairSuccessPopup(result,payload) {
        document.getElementById('repair-success-popup')?.remove();
        const overlay=document.createElement('div');
        overlay.id='repair-success-popup';
        overlay.className='fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/55 p-4';
        overlay.innerHTML=`<div class="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"><div class="px-6 pb-5 pt-7 text-center"><div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-green-600"><i class="fa-solid fa-check text-3xl"></i></div><h3 class="text-xl font-bold text-slate-800">Repair Request Submitted Successfully!</h3><p class="mt-2 text-sm text-slate-500">Your request has been saved. You may print a receipt for your reference.</p><div class="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left"><div class="flex items-center justify-between gap-4 py-1"><span class="text-sm font-medium text-slate-500">Ticket ID</span><span class="text-sm font-bold text-blue-600">${this._escapeRepairReceipt(result?.ticket_id||'-')}</span></div><div class="flex items-center justify-between gap-4 py-1"><span class="text-sm font-medium text-slate-500">Property / Asset</span><span class="max-w-[220px] text-right text-sm font-bold text-slate-800">${this._escapeRepairReceipt(payload?.asset_name||payload?.asset_id||'-')}</span></div><div class="flex items-center justify-between gap-4 py-1"><span class="text-sm font-medium text-slate-500">Status</span><span class="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">${this._escapeRepairReceipt(result?.status||'Pending Inspection')}</span></div></div></div><div class="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4"><button type="button" id="repair-success-print" class="rounded-lg border border-blue-200 bg-blue-50 px-5 py-2.5 text-sm font-bold text-blue-700 transition hover:bg-blue-100"><i class="fa-solid fa-print mr-2"></i>Print Receipt</button><button type="button" id="repair-success-ok" class="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700">OK</button></div></div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#repair-success-print')?.addEventListener('click',()=>this.printRepairReceipt(result,payload));
        const finish=()=>{
            overlay.remove();
            this.resetRepairForm();
            if (typeof router !== 'undefined' && router.getSavedView() === 'request-repair') router.load('repair_history');
        };
        overlay.querySelector('#repair-success-ok')?.addEventListener('click',finish,{once:true});
    },
    async submitRepair() {
        if (this._repairSubmitting) return;
        const selectedAsset = document.getElementById('req-asset');
        let selectedAssetData = null;
        if (typeof repairAssetLoader !== 'undefined' && typeof repairAssetLoader.getSelectedAsset === 'function') {
            selectedAssetData = repairAssetLoader.getSelectedAsset();
        }
        if (!selectedAssetData && window.__itsmSelectedRepairAsset) {
            selectedAssetData = window.__itsmSelectedRepairAsset;
        }
        if (!selectedAssetData && selectedAsset?.value) {
            try {
                selectedAssetData = JSON.parse(
                    selectedAsset.options[selectedAsset.selectedIndex]?.dataset?.assetData || '{}'
                );
            } catch (error) {
                console.warn('Unable to parse selected repair asset data:', error);
            }
        }
        const selectedAssetId = String(
            selectedAssetData?.id ||
            selectedAssetData?.property_no ||
            selectedAssetData?.propertyNo ||
            selectedAssetData?.propNo ||
            selectedAssetData?.asset_id ||
            selectedAsset?.value ||
            ''
        ).trim();
        const selectedAssetName = String(
            selectedAssetData?.name ||
            selectedAssetData?.article ||
            selectedAssetData?.description ||
            selectedAssetData?.desc ||
            selectedAssetData?.raw?.desc ||
            selectedAssetId ||
            ''
        ).trim();
        const requesterName = String(document.getElementById('req-from')?.value || '').trim();
        const requesterId = String(document.getElementById('req-id')?.value || '').trim();
        const repairDescription = String(document.getElementById('req-desc')?.value || '').trim();
        const requestDate = getManilaDateInputValue();
        const dateField = document.getElementById('req-date');
        if (dateField) dateField.value = requestDate;
        const preferredDateField = document.getElementById('req-preferred-date');
        if (preferredDateField) preferredDateField.min = requestDate;
        const preferredDate = String(preferredDateField?.value || '').trim();
        const assetCategory = String(document.getElementById('req-asset-category')?.value || 'IT Equipment').trim();
        const software = String(document.getElementById('req-software')?.value || '').trim();
        const priority = String(document.getElementById('req-priority')?.value || 'Medium').trim();
        if (!requesterName || !requesterId || !repairDescription) {
            alert('Please fill in your name and describe the repair needed.');
            return;
        }
        if (!selectedAssetId) {
            alert('Please select the asset or equipment for this repair request.');
            document.getElementById('req-asset-button')?.focus();
            return;
        }
        if (preferredDate && preferredDate < requestDate) {
            alert('Preferred repair date must be today or later.');
            preferredDateField.focus();
            return;
        }
        const payload = {
            user_id: requesterId,
            user: requesterName,
            role: window.currentUser?.role || 'User',
            asset_id: selectedAssetId,
            assetId: selectedAssetId,
            asset: selectedAssetId,
            property_no: selectedAssetId,
            asset_name: selectedAssetName,
            assetName: selectedAssetName,
            asset_category: assetCategory,
            title: `Repair: ${selectedAssetName}`,
            software,
            priority,
            desc: repairDescription,
            date: requestDate,
            phone: '',
            email: '',
            mfr: '',
            model: '',
            serial_number: '',
            amount: 0,
            estimated_amount: 0,
            repair_amount: 0,
            estimated_date: preferredDate,
            estimated_time: String(document.getElementById('req-preferred-time')?.value || '').trim(),
            new_equipment: '',
            is_other_asset: false,
            unlisted_asset: false,
            other_asset_id: '',
            other_id: '',
            problem: '',
            repair_problem: '',
            problem_context: '',
            context_of_problem: '',
            receipt_asset_type: String(
                selectedAssetData?.source ||
                selectedAssetData?.type ||
                selectedAssetData?.raw?.source ||
                selectedAssetData?.raw?.type ||
                ''
            ).trim(),
            receipt_accountable: String(
                selectedAssetData?.accountable ||
                selectedAssetData?.user ||
                selectedAssetData?.accountable_person ||
                selectedAssetData?.accountablePerson ||
                selectedAssetData?.raw?.accountable ||
                selectedAssetData?.raw?.accountablePerson ||
                ''
            ).trim()
        };
        const submissionSnapshot = JSON.stringify(payload);
        if (this._repairSubmission?.snapshot !== submissionSnapshot) {
            this._repairSubmission = {
                snapshot: submissionSnapshot,
                id: window.crypto?.randomUUID?.() ||
                    'repair-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
            };
        }
        payload.submission_id = this._repairSubmission.id;
        this._setRepairSubmitting(true);
        try {
            const result = await api.post('submitRepairRequest', payload);
            if (result?.success) {
                this._repairSubmission = null;
                if (!result.duplicate) {
                    this._publishRealtimeFallback(result, ['tickets', 'repair_history', 'dashboard'], {
                        action: 'repair.created',
                        reason: 'repair-submitted'
                    });
                }
                this._invalidateRouterDatasets(['tickets', 'repair_history']);
                this._setRepairSubmitting(false);
                this.showRepairSuccessPopup(result,payload);
                return result;
            }
            const detail = result?.message || result?.error || 'Unknown backend error.';
            console.error('Repair request submission failed:', result);
            alert(`❌ Failed to submit repair request.\n\n${detail}`);
        } catch (error) {
            console.error('Repair request submission error:', error);
            alert(`❌ Failed to submit repair request.\n\n${error.message || 'A connection error occurred.'}`);
        } finally {
            this._setRepairSubmitting(false);
        }
    },
    /* Ticket status */
    promptCancellationNotePopup(ticketId) {
        return new Promise((resolve) => {
            const existing = document.getElementById('ticket-cancellation-popup');
            if (existing) existing.remove();
            const overlay = document.createElement('div');
            overlay.id = 'ticket-cancellation-popup';
            overlay.className = 'fixed inset-0 z-[210] flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4';
            overlay.innerHTML = `
                \\\\\\\\\\\\\\\\<div class="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
                    \\\\\\\\\\\\\\\\<div class="px-6 py-5 border-b border-slate-200">
                        \\\\\\\\\\\\\\\\<div class="flex items-start justify-between gap-4">
                            \\\\\\\\\\\\\\\\<div>
                                \\\\\\\\\\\\\\\\<div class="flex items-center gap-3">
                                    \\\\\\\\\\\\\\\\<div class="flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                                        \\\\\\\\\\\\\\\\<i class="fa-solid fa-ban text-lg">\\\\\\\\\\\\\\\\</i>
                                    \\\\\\\\\\\\\\\\</div>
                                    \\\\\\\\\\\\\\\\<div>
                                        \\\\\\\\\\\\\\\\<h3 class="text-lg font-bold text-slate-800">Cancel Repair Request\\\\\\\\\\\\\\\\</h3>
                                        \\\\\\\\\\\\\\\\<p class="text-sm text-slate-500">Provide a cancellation note for \\\\\\\\\\\\\\\\<span class="font-semibold text-slate-700">${ticketId}\\\\\\\\\\\\\\\\</span>.\\\\\\\\\\\\\\\\</p>
                                    \\\\\\\\\\\\\\\\</div>
                                \\\\\\\\\\\\\\\\</div>
                            \\\\\\\\\\\\\\\\</div>
                            \\\\\\\\\\\\\\\\<button type="button"
                                    id="ticket-cancellation-close"
                                    class="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                    aria-label="Close">
                                \\\\\\\\\\\\\\\\<i class="fa-solid fa-xmark text-xl">\\\\\\\\\\\\\\\\</i>
                            \\\\\\\\\\\\\\\\</button>
                        \\\\\\\\\\\\\\\\</div>
                    \\\\\\\\\\\\\\\\</div>
                    \\\\\\\\\\\\\\\\<div class="px-6 py-5">
                        \\\\\\\\\\\\\\\\<label for="ticket-cancellation-note" class="block text-sm font-semibold text-slate-700 mb-2">
                            Cancellation note \\\\\\\\\\\\\\\\<span class="text-slate-400 font-normal">(optional)\\\\\\\\\\\\\\\\</span>
                        \\\\\\\\\\\\\\\\</label>
                        \\\\\\\\\\\\\\\\<textarea id="ticket-cancellation-note"
                                  rows="5"
                                  maxlength="1000"
                                  class="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-700 shadow-sm focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200"
                                  placeholder="Enter the reason for cancellation...">\\\\\\\\\\\\\\\\</textarea>
                        \\\\\\\\\\\\\\\\<p class="mt-2 text-xs text-slate-500">
                            This note will be saved in the Tickets and Repair History records.
                        \\\\\\\\\\\\\\\\</p>
                    \\\\\\\\\\\\\\\\</div>
                    \\\\\\\\\\\\\\\\<div class="border-t border-slate-200 bg-slate-50 px-6 py-4 flex items-center justify-end gap-3">
                        \\\\\\\\\\\\\\\\<button type="button"
                                id="ticket-cancellation-cancel"
                                class="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">
                            Keep Ticket
                        \\\\\\\\\\\\\\\\</button>
                        \\\\\\\\\\\\\\\\<button type="button"
                                id="ticket-cancellation-confirm"
                                class="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700">
                            Confirm Cancellation
                        \\\\\\\\\\\\\\\\</button>
                    \\\\\\\\\\\\\\\\</div>
                \\\\\\\\\\\\\\\\</div>
            `;
            const cleanup = (value) => {
                overlay.remove();
                resolve(value);
            };
            document.body.appendChild(overlay);
            const noteField = overlay.querySelector('#ticket-cancellation-note');
            const confirmButton = overlay.querySelector('#ticket-cancellation-confirm');
            const cancelButton = overlay.querySelector('#ticket-cancellation-cancel');
            const closeButton = overlay.querySelector('#ticket-cancellation-close');
            const cancelAction = () => cleanup(null);
            const confirmAction = () => cleanup(String(noteField?.value || '').trim());
            confirmButton?.addEventListener('click', confirmAction, { once: true });
            cancelButton?.addEventListener('click', cancelAction, { once: true });
            closeButton?.addEventListener('click', cancelAction, { once: true });
            overlay.addEventListener('click', (event) => {
                if (event.target === overlay) cancelAction();
            });
            overlay.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') cancelAction();
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') confirmAction();
            });
            setTimeout(() => noteField?.focus(), 0);
        });
    },
    async handleTicketStatusSelect(
        selectElement,
        ticketId,
        returnView = 'tickets'
    ) {
        if (!selectElement) return;
        const previousStatus =
            selectElement.dataset.previousStatus ||
            selectElement.getAttribute(
                'data-current-status'
            ) ||
            '';
        const newStatus = selectElement.value;
        if (newStatus === previousStatus) return;
        const key = String(ticketId || '').trim();
        if (
            key &&
            this._ticketStatusPromises.has(key)
        ) {
            selectElement.value = previousStatus;
            return;
        }
        selectElement.disabled = true;
        const request = this.updateTicketStatus(
            ticketId,
            newStatus,
            returnView
        );
        if (key) {
            this._ticketStatusPromises.set(
                key,
                request
            );
        }
        try {
            const result = await request;
            if (!result?.success) {
                selectElement.value = previousStatus;
            } else {
                selectElement.dataset.previousStatus =
                    newStatus;
                selectElement.setAttribute(
                    'data-current-status',
                    newStatus
                );
            }
        } finally {
            if (
                key &&
                this._ticketStatusPromises.get(key) === request
            ) {
                this._ticketStatusPromises.delete(key);
            }
            if (selectElement.isConnected) {
                selectElement.disabled = false;
            }
        }
    },
    async updateTicketStatus(ticketId, newStatus, returnView = 'tickets') {
        let cancellationNote = '';
        if (newStatus === 'Cancelled') {
            const note = await this.promptCancellationNotePopup(ticketId);
            if (note === null) return { cancelled: true };
            cancellationNote = note;
        }
        let result;
        try {
            result = await api.post('updateTicketStatus', {
                id: ticketId,
                status: newStatus,
                cancellation_note: cancellationNote,
                updated_by: window.currentUser?.name || '',
                role: window.currentUser?.role || ''
            });
            if (!result?.success) throw new Error(result?.message || result?.error || 'The spreadsheet did not confirm the change.');
        } catch (error) {
            console.error('Ticket status update failed:', error);
            alert(`Status change could not be confirmed.\n${error.message}`);
            return { success: false, error: error.message };
        }

        const domains = ['tickets', 'repair_history', 'dashboard'];
        try {
            this._publishRealtimeFallback(result, domains, {
                action: 'ticket.status.updated',
                reason: 'ticket-status-updated'
            });
            await this._syncAfterMutation(result, domains, returnView);
        } catch (error) {
            console.warn('Ticket status saved but the view could not refresh:', error);
        }
        return { success: true, ticketId, status: newStatus, realtime: result.realtime || null };
    },
    async updateRepairHistoryStatus(ticketId, newStatus) {
        return this.updateTicketStatus(ticketId, newStatus, 'repair_history');
    },
    /* Form reset */
    resetRepairForm() {
        this._repairSubmission = null;
        this._setRepairSubmitting(false);
        this.prepareRepairRequesterIdentity(true);
        const setValue = (id, value = '') => {
            const element = document.getElementById(id);
            if (element) element.value = value;
        };
        setValue('req-asset-category', 'IT Equipment');
        setValue('req-asset');
        setValue('req-software');
        setValue('req-desc');
        setValue('req-priority', 'Medium');
        if (document.getElementById('req-date')) setValue('req-date', getManilaDateInputValue());
        setValue('req-preferred-date');
        setValue('req-preferred-time');
        window.__itsmSelectedRepairAsset = null;
        document.getElementById('asset-details')?.classList.add('hidden');
        const label = document.getElementById('req-asset-label');
        if (label) label.textContent = '-- Select an asset --';
        if (typeof ui !== 'undefined' && typeof ui.filterAssetsByCategory === 'function') {
            ui.filterAssetsByCategory('IT Equipment');
        }
    },
    /* Maintenance */
    async logMaintenance(task) {
        if (!confirm(`Log completion for: ${task}?`)) return;
        const payload = {
            user: window.currentUser.name,
            role: window.currentUser.role,
            asset_id: 'General',
            tasks: task,
            remarks: 'Logged'
        };
        const result = await api.post('submitMaintenanceLog', payload);
        if (result?.success) {
            this._publishRealtimeFallback(
                result,
                ['maintenance', 'dashboard'],
                {
                    action: 'maintenance.log.created',
                    reason: 'maintenance-log-saved'
                }
            );
            await this._syncAfterMutation(
                result,
                ['maintenance', 'dashboard'],
                'maintenance'
            );
            alert('Maintenance logged successfully!');
        } else {
            alert(result?.message || result?.error || 'Maintenance could not be logged.');
        }
    }
};

window.actions = actions;
window.__ITSM_ACTIONS_VERSION__ = 'it-repair-requests-pass164';
