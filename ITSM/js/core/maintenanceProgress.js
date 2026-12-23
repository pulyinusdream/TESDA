(function maintenanceProgressModule() {
    'use strict';

    const itTables = 'table.weekly-monitoring-table, table.monthly-maintenance-table, table.annual-maintenance-table';
    const badges = [
        '.weekly-progress-button', '.monthly-progress-button', '.annual-progress-button',
        '.housekeeping-progress-button', '.vehicle-frequency-summary', 'button.gpmp-daily-summary-card', 'button[data-gpmp-monitor-progress]'
    ].join(',');
    const grids = [
        ['table[data-aircon-weekly-table]', '.aircon-status-value', 2],
        ['table[data-aircon-quarterly-table]', '.aircon-status-value', 2],
        ['table.plumbing-table', '.plumbing-status-value', 1],
        ['table.generator-maintenance-table', '.generator-status-value', 2],
        ['table.lighting-maintenance-table', '.lighting-status-value', 2],
        ['table.housekeeping-print-table', '.housekeeping-status-value', 2],
        ['table.bio-daily-table', '[data-bio-status-cell]', 1],
        ['table[data-bg-daily-table]', '[data-bg-status-value]', 2],
        ['table[data-bg-weekly-table]', '[data-bg-status-value]', 1],
        ['table[data-bg-monthly-table]', '[data-bg-status-value]', -1],
        ['table[aria-label="Waste disposal maintenance schedule"]', '[data-waste-status-path]', 1],
        ['table.gpmp-screen-table table:not([data-gpmp-it-hierarchy])', '.gpmp-status-value', null],
        ['#gpmp-monitoring-main-table table', '[data-gpmp-monitor-occurrence]', null]
    ];
    const tableSelector = [itTables, 'table.gpmp-screen-table', ...grids.map(([table]) => table)].join(',');
    const selector = [tableSelector, badges].join(',');
    const cpControls = '.weekly-cp-cell, .monthly-cp-select, .monthly-cp-readonly, .annual-cp-select, .annual-cp-readonly';
    const generated = '[data-maintenance-progress-generated]';
    const pending = new Set();
    const summaries = new WeakMap();
    let frame = 0;

    function create(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function configureCompactTable(table) {
        if (!table.matches(itTables) || !table.tHead || table.hasAttribute('data-maintenance-progress-cp')) return;
        const headers = [...table.tHead.querySelectorAll('th')];
        const cpHeaders = headers.filter(header => header.textContent.trim() === 'CP');
        if (!cpHeaders.length) return;

        table.setAttribute('data-maintenance-progress-cp', '');
        cpHeaders.forEach(cell => cell.setAttribute('data-maintenance-progress-hide', ''));
        table.querySelectorAll(cpControls).forEach(control => {
            control.closest('td')?.setAttribute('data-maintenance-progress-hide', '');
        });

        headers.filter(header => header.colSpan === 10).forEach(header => {
            header.dataset.maintenanceProgressPrintSpan = header.colSpan;
            header.colSpan -= cpHeaders.length;
            if (/Concerned Person/i.test(header.textContent)) {
                header.dataset.maintenanceProgressPrintHeading = header.textContent;
                header.textContent = 'Maintenance Progress';
            }
        });
        for (const row of [...table.tBodies].flatMap(body => [...body.rows])) {
            if (row.cells.length !== 1 || row.cells[0].colSpan <= 10) continue;
            const cell = row.cells[0];
            cell.dataset.maintenanceProgressPrintSpan = cell.colSpan;
            cell.colSpan -= cpHeaders.length;
        }
        if (table.matches('.monthly-maintenance-table')) window.itEquipmentMonthlyShared?.updateFrequencyProgressButtons();
        if (table.matches('.annual-maintenance-table')) window.itEquipmentAnnualShared?.updateFrequencyProgressButtons();
    }

    function restorePrintLayout(root) {
        if (root !== document) root.querySelectorAll(generated).forEach(element => element.remove());
        root.querySelectorAll('[data-maintenance-progress-print-span]').forEach(cell => {
            cell.colSpan = Number(cell.dataset.maintenanceProgressPrintSpan);
            if (cell.dataset.maintenanceProgressPrintHeading) cell.textContent = cell.dataset.maintenanceProgressPrintHeading;
        });
    }

    function collapsePrintLayout(root) {
        root.querySelectorAll('[data-maintenance-progress-print-span]').forEach(cell => {
            const hiddenColumns = cell.closest('table').tHead.querySelectorAll('[data-maintenance-progress-hide]').length;
            cell.colSpan = Number(cell.dataset.maintenanceProgressPrintSpan) - hiddenColumns;
            if (cell.dataset.maintenanceProgressPrintHeading) cell.textContent = 'Maintenance Progress';
        });
    }

    function updateBadge(button) {
        const children = [...button.children].filter(element => !element.matches(generated));
        const original = children.find(element => String(element.className).includes('-percent')) || children.at(-1);
        if (!original) return;
        const label = original.textContent.trim();
        const tally = children.find(element => String(element.className).includes('-count')) || children.at(-2);
        const count = tally?.textContent.trim() || '';
        const noChecks = /^\d+\/0$/.test(count) || /^no due|not applicable/i.test(label);
        const percentage = noChecks ? '\u2014' : /^\d+%$/.test(label) ? label : '\u2026';
        let compact = button.querySelector(':scope > [data-maintenance-progress-card]');
        if (!compact) {
            compact = create('span', 'maintenance-progress-card');
            compact.setAttribute('data-maintenance-progress-card', '');
            compact.setAttribute('data-maintenance-progress-generated', '');
            compact.hidden = true;
            button.append(compact);
            button.setAttribute('data-maintenance-progress-badge', '');
        }
        if (compact.textContent !== percentage) compact.textContent = percentage;
    }

    function logicalRows(rows) {
        const matrix = rows.map(() => []);
        rows.forEach((row, y) => {
            let x = 0;
            for (const cell of row.cells) {
                if (cell.matches(generated)) continue;
                while (matrix[y][x]) x++;
                const height = cell.rowSpan || rows.length - y;
                for (let dy = 0; dy < height && y + dy < rows.length; dy++) {
                    for (let dx = 0; dx < cell.colSpan; dx++) matrix[y + dy][x + dx] = cell;
                }
                x += cell.colSpan;
            }
        });
        return matrix;
    }

    function findTaskColumn(table) {
        if (!table.tHead) return -1;
        const rows = logicalRows([...table.tHead.rows]);
        for (const cells of rows) {
            const index = cells.findIndex(cell => cell.textContent.trim().toLowerCase() === 'task');
            if (index >= 0) return index;
        }
        return -1;
    }

    function completed(control) {
        const status = String(control.value ?? control.dataset.wasteState ?? control.dataset.state ?? '').trim().toLowerCase();
        return ['checked', 'true', 'yes', 'done', '\u2713'].includes(status) || control.classList.contains('is-checked');
    }

    function updateSummaryButton(button, checks) {
        const total = checks.size;
        const done = [...checks].filter(completed).length;
        const percentage = total ? Math.round(done / total * 100) + '%' : '\u2014';
        button.textContent = percentage;
        button.title = total ? done + ' of ' + total + ' scheduled checks completed' : 'No scheduled checks';
        button.classList.toggle('maintenance-progress-complete', Boolean(total && done === total));
        button.classList.toggle('maintenance-progress-partial', Boolean(total && done < total));
    }

    function updateCalendar(table, controlSelector, preferredColumn) {
        const taskColumn = preferredColumn ?? findTaskColumn(table);
        const groups = new Map();
        for (const body of table.tBodies) {
            const rows = [...body.rows];
            const cellsByRow = logicalRows(rows);
            rows.forEach((row, index) => {
                const controls = [...row.querySelectorAll(controlSelector)].filter(control => control.closest('table') === table);
                if (!controls.length) return;
                const task = cellsByRow[index][taskColumn];
                const key = task || table;
                if (!groups.has(key)) {
                    const name = task?.querySelector('.bg-task-text, .waste-task-name, [contenteditable]') || task;
                    const cleaned = name?.textContent.trim().replace(/\s+/g, ' ') || '';
                    groups.set(key, { row, name: cleaned || (taskColumn === -1 ? 'Scheduled checks' : 'Maintenance task'), checks: new Set() });
                }
                controls.forEach(control => groups.get(key).checks.add(control));
            });
        }

        let summary = summaries.get(table);
        if (!groups.size) {
            summary?.panel.remove();
            summaries.delete(table);
            table.removeAttribute('data-maintenance-progress-grid');
            return;
        }
        if (!summary) {
            const panel = create('div', 'maintenance-progress-summary no-print');
            panel.hidden = true;
            panel.setAttribute('data-maintenance-progress-generated', '');
            const toggle = create('button', 'maintenance-progress-control', 'Show schedule');
            toggle.type = 'button';
            const heading = create('div', 'maintenance-progress-summary-heading');
            heading.append(create('strong', '', 'Maintenance Progress'), toggle);
            const list = create('ul', 'maintenance-progress-summary-list');
            panel.append(heading, list);
            table.before(panel);
            summary = { panel, toggle, list, entries: new Map() };
            summaries.set(table, summary);
            table.setAttribute('data-maintenance-progress-grid', '');
            toggle.addEventListener('click', () => {
                const expanded = table.toggleAttribute('data-maintenance-progress-expanded');
                updateToggle(toggle, expanded);
            });
            updateToggle(toggle, false);
        }

        for (const [key, entry] of summary.entries) {
            if (!groups.has(key)) {
                entry.item.remove();
                summary.entries.delete(key);
            }
        }
        for (const [key, group] of groups) {
            let entry = summary.entries.get(key);
            if (!entry) {
                const item = create('li', 'maintenance-progress-summary-item');
                const name = create('span');
                const button = create('button', 'maintenance-progress-control');
                button.type = 'button';
                item.append(name, button);
                summary.list.append(item);
                entry = { item, name, button };
                summary.entries.set(key, entry);
                button.addEventListener('click', () => {
                    table.setAttribute('data-maintenance-progress-expanded', '');
                    updateToggle(summary.toggle, true);
                    const row = entry.group.row;
                    row.tabIndex = -1;
                    row.focus({ preventScroll: true });
                    row.scrollIntoView({ block: 'nearest' });
                });
            }
            entry.group = group;
            if (entry.name.textContent !== group.name) entry.name.textContent = group.name;
            updateSummaryButton(entry.button, group.checks);
            entry.button.setAttribute('aria-label', group.name + ': ' + entry.button.title + '. Open schedule.');
        }
    }

    function updateToggle(button, expanded) {
        button.textContent = expanded ? 'Hide schedule' : 'Show schedule';
        button.setAttribute('aria-expanded', String(expanded));
    }

    function updateInlineGpmpRows(table) {
        for (const body of table.tBodies) {
            for (const row of body.rows) {
                const checks = new Set([...row.querySelectorAll('.gpmp-status-value')]
                    .filter(control => control.closest('table') === table && control.closest('tr') === row));
                if (!checks.size) continue;
                const statusCells = [...new Set([...checks].map(control => control.closest('td')))];
                if (statusCells.includes(null)) continue;
                const directCells = [...row.cells].filter(cell => !cell.matches(generated));
                const first = directCells.indexOf(statusCells[0]);
                const last = directCells.indexOf(statusCells.at(-1));
                const cells = directCells.slice(first, last + 1);
                if (!cells.length || cells.some(cell => !statusCells.includes(cell) &&
                    (cell.querySelector('input,select,textarea,button') || !/^(?:N\/A|\u2014|\u2013)?$/i.test(cell.textContent.trim())))) continue;
                let compact = row.querySelector(':scope > [data-maintenance-progress-inline]');
                if (!compact) {
                    compact = create('td', 'maintenance-progress-inline no-print');
                    compact.hidden = true;
                    compact.setAttribute('data-maintenance-progress-generated', '');
                    compact.setAttribute('data-maintenance-progress-inline', '');
                    compact.colSpan = cells.reduce((total, cell) => total + cell.colSpan, 0);
                    const button = create('button', 'maintenance-progress-control');
                    button.type = 'button';
                    compact.append(button);
                    cells[0].before(compact);
                    cells.forEach(cell => cell.setAttribute('data-maintenance-progress-original', ''));
                    const hide = create('button', 'maintenance-progress-control maintenance-progress-hide-schedule no-print', 'Hide schedule');
                    hide.type = 'button';
                    hide.hidden = true;
                    hide.setAttribute('data-maintenance-progress-generated', '');
                    cells[0].append(hide);
                    hide.addEventListener('click', () => {
                        row.removeAttribute('data-maintenance-progress-expanded');
                        button.setAttribute('aria-expanded', 'false');
                        button.focus();
                    });
                    button.addEventListener('click', () => {
                        row.setAttribute('data-maintenance-progress-expanded', '');
                        button.setAttribute('aria-expanded', 'true');
                        hide.focus();
                    });
                    button.setAttribute('aria-expanded', 'false');
                }
                const button = compact.firstElementChild;
                updateSummaryButton(button, checks);
                button.setAttribute('aria-label', button.title + '. Show schedule.');
            }
        }
    }

    function update(node) {
        if (!node.isConnected) return;
        if (node.matches(badges)) {
            updateBadge(node);
            return;
        }
        if (node.closest('[data-gpmp-worksheet-layout]')) return;
        if (node.matches(itTables)) configureCompactTable(node);
        if (node.matches('table.gpmp-screen-table')) updateInlineGpmpRows(node);
        const config = grids.find(([table]) => node.matches(table));
        if (config) updateCalendar(node, config[1], config[2]);
    }

    function queue(node) {
        if (!node) return;
        pending.add(node);
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            const updates = [...pending];
            pending.clear();
            updates.forEach(update);
        });
    }

    function findNewContent(node) {
        if (node.nodeType !== Node.ELEMENT_NODE || node.closest(generated)) return;
        if (node.matches(selector)) queue(node);
        node.querySelectorAll(selector).forEach(queue);
    }

    function watch() {
        const observationRoot = document.body;
        findNewContent(observationRoot);
        new MutationObserver(records => {
            for (const record of records) {
                const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
                if (!element || element.closest(generated)) continue;
                const badge = element.closest(badges);
                const table = element.closest(tableSelector);
                if (badge) queue(badge);
                if (table && !badge && !(table.matches(itTables) && table.hasAttribute('data-maintenance-progress-cp'))) queue(table);
                record.addedNodes.forEach(findNewContent);
            }
        }).observe(observationRoot, {
            subtree: true, childList: true, characterData: true, attributes: true,
            attributeFilter: ['value', 'data-waste-state', 'data-state', 'class']
        });
        observationRoot.addEventListener('click', event => {
            if (event.target.closest(generated)) return;
            const table = event.target.closest(tableSelector);
            if (table && !table.matches(itTables)) queue(table);
        });
    }

    window.maintenanceProgress = { restorePrintLayout };
    window.addEventListener('beforeprint', () => restorePrintLayout(document));
    window.addEventListener('afterprint', () => collapsePrintLayout(document));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true });
    else watch();
})();
