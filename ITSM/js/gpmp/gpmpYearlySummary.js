window.gpmpYearlySummary = (() => {
    const frequencies = ['d', 'w', 'm', 'q', 's', 'a'];
    const itTypes = {
        daily: 'it_daily_monitoring', weekly: 'weekly_monitoring',
        monthly: 'it_monthly_checklist', annual: 'it_annual_monitoring'
    };
    const plans = {
        biometric_pm: ['Biometric', 'IT Monitoring & Biometrics', 'violet', 'fa-fingerprint', 'biometric_preventive_maintenance'],
        housekeeping_pm: ['Housekeeping', 'Housekeeping & Sanitation', 'emerald', 'fa-broom', 'housekeeping_maintenance_schedule'],
        waste_disposal_pm: ['WasteDisposal', 'Housekeeping & Sanitation', 'emerald', 'fa-trash-can', 'waste_disposal_maintenance', 'Waste Disposal'],
        building_grounds_pm: ['BuildingGrounds', 'Facilities, Building & Plumbing', 'blue', 'fa-building', 'building_grounds_preventive_maintenance', 'Building & Grounds'],
        plumbing_pm: ['Plumbing', 'Facilities, Building & Plumbing', 'blue', 'fa-faucet-drip', 'plumbing_pm_schedule'],
        lighting_pm: ['Lighting', 'Electrical, Lighting & Air-Conditioning', 'amber', 'fa-lightbulb', 'lighting_pm_schedule'],
        aircon_pm: ['Aircon', 'Electrical, Lighting & Air-Conditioning', 'amber', 'fa-wind', 'aircon_pm_schedule', 'Air Conditioning'],
        vehicle_pm: ['Vehicle', 'Transport & Power', 'slate', 'fa-car', 'vehicle_pm_schedule'],
        generator_pm: ['Generator', 'Transport & Power', 'slate', 'fa-bolt', 'generator_pm_schedule']
    };
    const pad = value => String(value).padStart(2, '0');
    const months = Array.from({ length: 12 }, (_, index) => index);
    const daysInMonth = (year, month) => new Date(Number(year), month + 1, 0).getDate();
    const dateKey = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;
    const yearEnd = year => `${year}-12-31`;
    const recordData = record => record.data?.data || record.data || {};
    const updatedAt = record => String(record.lastUpdated || record.last_updated || record.updatedAt || '');
    const calendars = new Map();

    async function refresh(form, selectedDate) {
        const year = selectedDate.slice(0, 4);
        const today = window.maintenanceCloud.getITPlanToday();
        const summary = { year, today, loading: true, records: new Map(), occurrences: new Map(), errors: new Set() };
        form.yearlySummary = summary;

        try {
            const query = new URLSearchParams({ role: 'shared', periodPrefix: year, fresh: '1' });
            const firstDay = new Date(`${year}-01-01T00:00:00Z`);
            const daysSinceMonday = (firstDay.getUTCDay() + 6) % 7;
            firstDay.setUTCDate(1 - daysSinceMonday);
            const boundaryWeek = firstDay.toISOString().slice(0, 10);
            const [result, previousWeek] = await Promise.all([
                api.getSilent('getMaintenanceForms', query.toString()),
                daysSinceMonday ? api.getSilent('getMaintenanceForm', new URLSearchParams({
                    role: 'shared', formType: itTypes.weekly, period: boundaryWeek, fresh: '1'
                }).toString()).catch(() => ({ success: false })) : null
            ]);
            if (!result?.success || !Array.isArray(result.records)) {
                throw new Error(result?.message || result?.error || 'Unable to load yearly maintenance records.');
            }
            const records = result.records.filter(record => {
                const period = String(record?.period || '');
                return period === year || period.startsWith(`${year}-`);
            });
            if (previousWeek?.success && previousWeek.found) {
                records.push({ ...previousWeek, formType: itTypes.weekly, period: boundaryWeek });
            } else if (daysSinceMonday && !previousWeek?.success) {
                summary.errors.add(itTypes.weekly);
            }
            records.sort((a, b) => updatedAt(b).localeCompare(updatedAt(a)) || String(b.period).localeCompare(String(a.period)));
            for (const record of records) {
                const type = record.formType || record.form_type;
                if (!summary.records.has(type)) summary.records.set(type, []);
                summary.records.get(type).push(record);
            }
            const sheetNames = window.maintenanceCloud.FORM_CONFIG;
            for (const warning of result.warnings || []) {
                console.warn('[GPMP Yearly Summary]', warning);
                const type = /^Invalid JSON in (\S+) record (\S+)/.exec(String(warning))?.[2]?.split(':')[0];
                if (type && Object.hasOwn(sheetNames, type)) summary.errors.add(type);
            }
        } catch (error) {
            console.warn('[GPMP Yearly Summary]', error);
            summary.error = true;
        } finally {
            summary.loading = false;
        }
    }

    function stateFor(form, type) {
        const state = form.yearlySummary;
        if (!state || state.year !== String(form.getSelectedYear()) || state.loading) return 'Loading…';
        return state.error || state.errors.has(type) ? 'Unavailable' : '';
    }

    function duePeriods(year, today, schedule, frequency) {
        const cacheKey = [year, today, schedule, frequency].join(':');
        if (calendars.has(cacheKey)) return calendars.get(cacheKey);
        if (calendars.size >= 180) calendars.clear();

        const cloud = window.maintenanceCloud;
        const isShortCycle = frequency === 'd' || frequency === 'w';
        const selectedMonths = isShortCycle ? months : [11];
        const periods = selectedMonths.flatMap(month => {
            if (schedule === 'housekeeping') {
                return window.housekeepingScheduleShared.getFrequencyPeriods(frequency, dateKey(year, month, 1))
                    .filter(item => !item.locked && item.dueKey <= today);
            }
            return cloud.getITPlanFrequencyItems(frequency, `${year}-${pad(month + 1)}`, {
                today, periodEnd: schedule === 'periodEnd'
            }).filter(item => item.due && !item.locked);
        });
        calendars.set(cacheKey, periods);
        return periods;
    }

    function yearScope(form) {
        const year = String(form.getSelectedYear());
        const today = form.yearlySummary?.today || window.maintenanceCloud.getITPlanToday();
        return { year, today: today < yearEnd(year) ? today : yearEnd(year) };
    }

    function percentageCell(form, slots, read, state = '') {
        let text = state || '—';
        let tone = 'text-slate-500';
        if (!state && slots.length) {
            const completed = slots.reduce((count, slot) => count + Number(form.normalizeStatus(read(slot)) === 'checked'), 0);
            const percent = Math.round(100 * completed / slots.length);
            text = `${percent}%`;
            tone = percent === 100 ? 'text-emerald-700' : percent >= 50 ? 'text-amber-700' : 'text-red-700';
        }
        return `<td data-gpmp-yearly-percentage class="border border-slate-300 px-2 py-2 text-center align-middle text-[10px] font-black whitespace-nowrap ${tone}">${text}</td>`;
    }

    function itCell(form, plan, row, frequency) {
        if (row.checks && !Object.hasOwn(row.checks, frequency) && !Object.hasOwn(row.checks, frequency.toUpperCase())) {
            return percentageCell(form, []);
        }
        const type = itTypes[plan];
        const status = stateFor(form, type);
        if (status) return percentageCell(form, [], null, status);
        const { year, today } = yearScope(form);
        const { records, occurrences } = form.yearlySummary;
        if (!occurrences.has(type)) {
            const history = records.get(type)?.slice().reverse() || [];
            occurrences.set(type, window.maintenanceCloud.getITPlanOccurrences(history, `${year}-01`, undefined, { allMonths: true }));
        }
        const allRows = occurrences.get(type);
        const rowKeys = [row.rowKey, row.id, row.rowId].filter(Boolean);
        const periods = duePeriods(year, today, plan === 'weekly' ? 'periodEnd' : 'periodStart', frequency);
        return percentageCell(form, periods, ({ key }) => {
            for (const rowKey of rowKeys) {
                const value = allRows[rowKey]?.[frequency]?.[key];
                if (value !== undefined) return value;
            }
        });
    }

    function findRow(rows, row) {
        if (!Array.isArray(rows)) return undefined;
        const id = row.rowId || row.id;
        const sameId = id && rows.find(candidate => String(candidate?.id || candidate?.rowId || '') === String(id));
        const positional = rows[row.rowIndex];
        return sameId || (!id || !(positional?.id || positional?.rowId) ? positional : undefined);
    }

    function snapshotStatus(records, read) {
        for (const record of records) {
            const value = read(recordData(record));
            if (value !== undefined && value !== null) return value;
        }
    }

    function buildIndexedPeriods(year, today, frequency) {
        if (frequency === 'q') {
            return months.filter(month => month % 3 === 2 && dateKey(year, month, daysInMonth(year, month)) <= today)
                .map(month => ({ index: Math.floor(month / 3) }));
        }
        if (frequency === 'm' || frequency === 'plumbing_w' || frequency === 'plumbing_m') {
            return months.filter(month => dateKey(year, month, frequency === 'plumbing_m' ? 2 : daysInMonth(year, month)) <= today)
                .map(month => ({ index: month }));
        }
        return months.flatMap(month => {
            const monthLength = daysInMonth(year, month);
            const length = frequency === 'w' ? Math.ceil(monthLength / 7) : monthLength;
            return Array.from({ length }, (_, index) => ({ month, index })).filter(({ index }) => {
                if (frequency === 'w') return dateKey(year, month, Math.min((index + 1) * 7, monthLength)) <= today;
                const day = index + 1;
                const weekday = new Date(Number(year), month, day).getDay();
                return weekday >= 1 && weekday <= 4 && dateKey(year, month, day) <= today;
            });
        });
    }

    function gridCell(form, records, row, frequency, scope, state, plan, sourceYear) {
        const { year, today } = scope;
        const code = plan === 'plumbing_pm' ? `plumbing_${frequency}` : frequency;
        const cacheKey = [year, today, 'worksheet', code].join(':');
        if (!calendars.has(cacheKey)) calendars.set(cacheKey, buildIndexedPeriods(year, today, code));
        const periods = calendars.get(cacheKey);
        return percentageCell(form, periods, ({ month, index }) => snapshotStatus(records, data => {
            switch (plan) {
                case 'biometric_pm':
                case 'waste_disposal_pm': {
                    const primaryId = plan === 'biometric_pm' ? 'biometric_task_0001' : 'waste_task_0001';
                    const task = row.id === primaryId ? data : findRow(data.extraTasks, row);
                    return (plan === 'biometric_pm' ? task?.dailyDates : task?.weekly)?.[month]?.[index];
                }
                case 'building_grounds_pm': {
                    const group = data.groups?.[['d', 'w', 'm'].indexOf(frequency)];
                    if (frequency === 'm') return group?.dates?.[index];
                    const task = findRow(group?.rows, row);
                    return (frequency === 'd' ? task?.dailyDates : task?.weeklyDates)?.[month]?.[index];
                }
                case 'plumbing_pm': {
                    const group = frequency === 'w' ? 'weekly' : 'monthly';
                    return data[group]?.[`${group}:${row.rowIndex}:${index}`];
                }
                case 'aircon_pm': {
                    const task = findRow(frequency === 'w' ? data.weeklyRows : data.quarterlyRows, row);
                    return frequency === 'w' ? task?.weeks?.[month]?.[index] : task?.quarters?.[index];
                }
                case 'generator_pm': return data.quarters?.[index];
            }
        }) ?? (sourceYear !== year || !records.length ? undefined : (
            plan === 'plumbing_pm' ? row.statuses?.[index] :
            frequency === 'd' ? (row.dates || row.dailyDates)?.[month]?.[index] :
            frequency === 'w' ? (row.weeks || row.weeklyDates)?.[month]?.[index] :
            frequency === 'm' ? row.months?.[index] : row.quarters?.[index]
        )), state);
    }

    function occurrenceCell(form, records, row, frequency, scope, state, plan) {
        const { year, today } = scope;
        const isHousekeeping = plan === 'housekeeping_pm';
        const schedule = isHousekeeping ? 'housekeeping' : 'periodEnd';
        const periods = duePeriods(year, today, schedule, frequency);
        const sources = records.map(record => {
            const data = recordData(record);
            if (!isHousekeeping) {
                const sourceRow = findRow(data.rows, row);
                return data.__frequencyPeriods?.[sourceRow?.id || row.rowId]?.[frequency];
            }
            let componentIndex = row.componentIndex;
            let taskIndex = row.taskIndex;
            const components = Array.isArray(data.rows) ? data.rows : [];
            const matched = components.findIndex(component => Array.isArray(component?.tasks) &&
                component.tasks.some(task => String(task?.id) === row.id));
            if (matched >= 0) {
                componentIndex = matched;
                taskIndex = components[matched].tasks.findIndex(task => String(task?.id) === row.id);
            } else if (components[componentIndex]?.tasks?.[taskIndex]?.id) {
                return undefined;
            }
            return data.__frequencyPeriods?.[componentIndex]?.[taskIndex]?.[frequency];
        }).filter(Boolean);
        if (!isHousekeeping && !sources.some(source => Object.keys(source).some(key => key.startsWith(`${year}-`)))) {
            // Older Vehicle worksheets stored one check per frequency without period keys.
            const legacy = snapshotStatus(records, data => findRow(data.rows, row)?.checks?.[frequency]);
            if (form.normalizeStatus(legacy)) return percentageCell(form, periods.length ? [year] : [], () => legacy, state);
        }
        return percentageCell(form, periods, ({ key }) => {
            for (const source of sources) {
                const value = source[key] ?? (frequency === 's' ? source[key.replace(/-S([12])$/, '-H$1')] : undefined);
                if (value !== undefined) return value;
            }
        }, state);
    }

    function planRows(key, definition) {
        const withFrequency = (rows, frequency) => (rows || []).map(row => ({ ...row, frequencies: [frequency] }));
        switch (key) {
            case 'housekeeping_pm':
                return (window.housekeepingScheduleShared?.getGpmpArticleDefinition()?.rows || [])
                    .map(row => ({ ...row, frequencies }));
            case 'biometric_pm':
            case 'waste_disposal_pm':
                return withFrequency((definition.tasks || []).filter(task => !task.deleted && !task.__deleted)
                    .map(task => ({ ...task, task: task.text })), key === 'biometric_pm' ? 'd' : 'w');
            case 'aircon_pm': return [...withFrequency(definition.weeklyRows, 'w'), ...withFrequency(definition.quarterlyRows, 'q')];
            case 'plumbing_pm': return [...withFrequency(definition.weeklyRows, 'w'), ...withFrequency(definition.monthlyRows, 'm')];
            case 'building_grounds_pm':
                return (definition.groups || []).flatMap((group, index) =>
                    withFrequency(group.rows, ['d', 'w', 'm'][index]).map(row => ({ ...row, months: group.months })));
            case 'generator_pm': return withFrequency(definition.rows, 'q').map(row => ({ ...row, quarters: definition.quarters }));
            default:
                return (definition.rows || []).map(row => ({ ...row, frequencies: frequencies.filter(freq => Object.hasOwn(row.checks || {}, freq)) }));
        }
    }

    function renderNonIT(form, key, { admin = false } = {}) {
        const [method, category, tone, icon, type, label = method] = plans[key];
        const definition = key === 'housekeeping_pm'
            ? { article: 'HOUSEKEEPING' }
            : form[`get${method}Article`]() || {};
        const rows = planRows(key, definition);
        const scope = yearScope(form);
        const state = stateFor(form, type);
        const records = form.yearlySummary?.records.get(type) || [];
        const sourceYear = String(definition.year || '');
        const controller = admin ? 'monthlyMaintenanceAdmin' : 'monthlyMaintenanceUser';
        const notePerRow = ['housekeeping_pm', 'lighting_pm', 'vehicle_pm'].includes(key);
        const labelText = form.escapeHtml(definition.article || label);
        const indicator = form.renderPlanIndicatorRow(key, label, category, tone, icon);
        if (!rows.length) {
            return `${indicator}<tr><td colspan="11" class="border p-3 text-slate-500">${state || 'No maintenance tasks for this plan.'}</td></tr>`;
        }
        return indicator + rows.map((row, index) => {
            const checked = freq => {
                if (!row.frequencies.includes(freq)) return percentageCell(form, []);
                if (key === 'housekeeping_pm' || key === 'vehicle_pm') return occurrenceCell(form, records, row, freq, scope, state, key);
                if (key !== 'lighting_pm') return gridCell(form, records, row, freq, scope, state, key, sourceYear);
                const due = `${scope.year}-01-01` <= scope.today;
                return percentageCell(form, due ? [freq] : [], () => snapshotStatus(records, data => findRow(data.rows, row)?.checks?.[freq]) ??
                    (sourceYear === scope.year && records.length ? row.checks?.[freq] : undefined), state);
            };
            const taskKey = row.id || row.rowId || `${index}:${row.component || ''}:${row.task || ''}`;
            const noteKey = form.escapeHtml(notePerRow ? `${key}:note:${taskKey}` : `${key}:note`);
            const note = notePerRow || index === 0
                ? `<input type="text" data-gpmp-key="${noteKey}" class="gpmp-note w-full bg-transparent p-1" aria-label="Maintenance remarks" oninput="${controller}.scheduleAutoSave()" ${admin ? '' : 'readonly'}>` : '';
            const budget = `<td rowspan="${rows.length}" class="border p-2 align-top"><input type="text" data-gpmp-key="${key}:budget" value="-" inputmode="decimal" class="budget-input w-full bg-transparent p-1 text-right" aria-label="Annual budget" oninput="${controller}.calculateTotal();${controller}.scheduleAutoSave()" onblur="${controller}.formatBudget(this)" ${admin ? '' : 'readonly'}></td>`;
            return `<tr>
                ${index === 0 ? `<td rowspan="${rows.length}" class="border p-2 text-center font-bold align-middle">${labelText}</td>` : ''}
                <td class="border p-2 font-bold">${form.escapeHtml(row.component || row.article || '—')}</td>
                <td class="border p-2">${form.escapeHtml(row.task || '—')}</td>
                ${frequencies.map(checked).join('')}
                <td class="border p-1">${note}</td>${index === 0 ? budget : ''}
            </tr>`;
        }).join('');
    }

    return { refresh, itCell, renderNonIT };
})();
