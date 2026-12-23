window.gpmpPrint = (() => {
    const styles = `
        @page {
            size: A4 portrait;
            margin: 10mm;
            @bottom-right { content: 'Page ' counter(page) ' of ' counter(pages); font: 8pt Arial, sans-serif; }
        }

        * { box-sizing: border-box; }
        body { margin: 0; color: #141414; background: white; font: 8.5pt/1.2 Arial, Helvetica, sans-serif; }
        .gpmp-print-page { width: 190mm; height: 275mm; margin: 0 auto; break-inside: avoid; }
        .gpmp-print-page + .gpmp-print-page { break-before: page; }
        .gpmp-print-content { display: flow-root; }
        .gpmp-print-header { text-align: center; margin-bottom: 2mm; }
        .gpmp-print-header p { margin: 0.4mm 0; }
        .gpmp-print-header .font-bold { font-weight: 700; }
        .gpmp-print-header .italic { font-style: italic; }
        .gpmp-print-header h2 { font-size: 11pt; margin: 1.6mm 0 0; }
        .gpmp-print-title { margin: 0 0 2mm; }
        .gpmp-print-category { margin: 0 0 0.5mm; font-size: 7.5pt; text-transform: uppercase; }
        .gpmp-print-plan { margin: 0; font-size: 13pt; }
        .gpmp-print-status-key { margin: 0.75mm 0 0; font-size: 7pt; }

        .gpmp-print-table {
            width: 100%; table-layout: fixed; border-collapse: collapse;
        }
        th, td { border: 0.35pt solid #555; padding: 0.58mm 0.9mm; vertical-align: top; overflow-wrap: anywhere; }
        th { text-align: center; vertical-align: middle; font-size: 8pt; background: #eee; color: #141414; }
        td.font-bold, [data-gpmp-yearly-percentage] { font-weight: 700; }
        .gpmp-print-general { display: block; margin-bottom: 0.5mm; }
        [data-gpmp-yearly-percentage], .gpmp-print-frequency {
            text-align: center; padding-inline: 0.2mm; font-size: 7.5pt; white-space: nowrap; overflow-wrap: normal;
        }
        .gpmp-status-symbol { text-align: center; }
        .gpmp-status-cell { text-align: center; }
        td.leading-4 { font-size: 7.5pt; line-height: 1.12; }
        .gpmp-print-budget { display: block; text-align: right; font-size: 8pt; }
        .gpmp-print-footer { margin-top: 3mm; }
        .gpmp-print-total { display: flex; justify-content: space-between; gap: 6mm; padding: 2mm 0; border-top: 1pt solid #555; font-weight: 700; }
        .gpmp-print-signatures { display: flex; justify-content: space-between; gap: 12mm; margin: 6mm 0 0; }
        .gpmp-print-signatures > div { flex: 1; text-align: center; }
        .gpmp-print-signatures p { margin: 1mm 0; }
        .gpmp-print-signatures p:first-child { text-align: left; margin: 0 0 5mm; }
        [data-gpmp-signature] { min-height: 1.25em; border-bottom: 0.5pt solid #333; padding-bottom: 1mm; font-weight: 700; }
        @media print { th { print-color-adjust: exact; } }
        @media screen {
            body { padding: 10mm; background: #eee; }
            .gpmp-print-page { background: white; box-shadow: 0 0 0 8mm white; }
            .gpmp-print-page + .gpmp-print-page { margin-top: 20mm; }
        }
    `;

    const individualStyles = `
        .gpmp-individual-form [data-individual-sheet],
        .gpmp-individual-form [data-individual-form] {
            width: 100% !important; min-width: 0 !important; max-width: none !important;
            height: auto !important; margin: 0 !important; padding: 0 !important;
            color: #141414 !important; background: white !important;
            font: 8.5pt/1.2 Arial, Helvetica, sans-serif !important;
            border: 0 !important; box-shadow: none !important; zoom: 1 !important;
        }
        .gpmp-individual-form .overflow-x-auto { overflow: visible !important; }
        .gpmp-individual-form table {
            width: 100% !important; min-width: 0 !important; max-width: none !important;
            border-collapse: collapse !important; font-size: 8pt !important;
        }
        .gpmp-individual-form :is(th, td) {
            border: 0.35pt solid #555 !important; padding: 0.5mm 0.65mm !important;
            line-height: 1.16 !important; color: #141414 !important;
        }
        .gpmp-individual-form th { background: #eee !important; }
        .gpmp-individual-form :is([class$="-status-cell"], [class*="-status-cell "]) {
            min-height: 0 !important; height: auto !important;
        }
        .gpmp-individual-form :is(.bio-day-header, .bg-date-head, .waste-status-print) {
            padding-inline: 0.14mm !important; white-space: nowrap; font-size: 6pt !important;
        }
        .gpmp-individual-value { white-space: pre-wrap; overflow-wrap: anywhere; }
        .gpmp-individual-period { margin: 1.5mm 0 2mm; text-align: center; font-weight: 700; }
        .gpmp-individual-signature { display: block; border-bottom: 0.5pt solid #333; font-weight: 700; }
        .gpmp-individual-form [data-individual-it-table] :is(th, td) { vertical-align: top !important; }
        .gpmp-individual-progress { text-align: center; font-weight: 700; white-space: nowrap; }
        .gpmp-individual-form .monitoring-table :is(.weekly-status-symbol, .admin-remarks) { min-height: 0 !important; }
        .gpmp-individual-form .monitoring-table .weekly-status-symbol { font-size: 8pt !important; }
        .gpmp-individual-form .plumbing-month-label { font-size: 7pt !important; overflow-wrap: normal !important; }
    `;

    function printablePercentage(element) {
        // Read the percentage on its own. Joining the count and percent spans can turn 1/1 and 90% into 190%.
        return [element.lastElementChild?.textContent, element.textContent]
            .map(value => value?.trim())
            .find(value => /^(?:\d{1,2}|100)%$/.test(value || '')) || '\u2014';
    }

    function copyPrintFields(copy, form) {
        for (const input of copy.querySelectorAll('.gpmp-note, .budget-input, #total-annual-budget')) {
            const text = copy.ownerDocument.createElement('span');
            if (input.classList.contains('budget-input')) text.className = 'gpmp-print-budget';
            text.textContent = input.value.trim();
            input.replaceWith(text);
        }
        for (const input of copy.querySelectorAll('.gpmp-status-value')) {
            const symbol = input.closest('.gpmp-status-cell')?.querySelector('.gpmp-status-symbol');
            if (symbol) symbol.textContent = form.statusSymbol(form.normalizeStatus(input.value));
            input.remove();
        }
        for (const button of copy.querySelectorAll('button.gpmp-daily-summary-card')) {
            const cell = button.closest('td');
            if (cell) cell.classList.add('gpmp-print-frequency');
            button.replaceWith(printablePercentage(button));
        }
        copy.querySelectorAll('.no-print, button, select, input, script').forEach(element => element.remove());
        copy.querySelectorAll('[contenteditable]').forEach(element => element.removeAttribute('contenteditable'));
        copy.removeAttribute('style');
    }

    function compactItStatus(table) {
        let hasSummary = false;
        for (const cell of table.querySelectorAll('td.leading-4')) {
            const value = cell.textContent.trim();
            if (!/^\d+% overall\b/.test(value)) continue;
            cell.textContent = value.replace(' overall', '')
                .replace(/(\d+) exception\(s\)/g, 'E$1')
                .replace(/(\d+) pending/g, 'P$1')
                .replace(/(\d+) no record/g, 'NR$1')
                .replaceAll(' · ', ' ');
            hasSummary = true;
        }
        return hasSummary;
    }

    function locateColumns(section) {
        const occupiedUntil = [];
        return Array.from(section.rows).map((row, index) => {
            let column = 0;
            return Array.from(row.cells).map(cell => {
                while (occupiedUntil[column] > index) column++;
                const start = column;
                const end = cell.rowSpan ? index + cell.rowSpan : section.rows.length;
                for (let offset = 0; offset < cell.colSpan; offset++) occupiedUntil[column + offset] = end;
                column += cell.colSpan;
                return { cell, start, end: column };
            });
        });
    }

    function combineItComponents(table) {
        const head = table.tHead.rows[0];
        const frequencies = table.tHead.rows[table.tHead.rows.length - 1];
        const component = head.cells[1];
        component.colSpan = 1;
        component.rowSpan = 2;
        frequencies.deleteCell(0);
        frequencies.deleteCell(0);

        for (const body of table.tBodies) {
            for (const row of locateColumns(body)) {
                const merged = row.find(({ start, end }) => start <= 1 && end > 2)?.cell;
                if (merged) {
                    merged.colSpan -= 1;
                    continue;
                }
                const general = row.find(({ start }) => start === 1)?.cell;
                const specific = row.find(({ start }) => start === 2)?.cell;
                if (general && specific) {
                    const label = table.ownerDocument.createElement('strong');
                    label.className = 'gpmp-print-general';
                    label.textContent = general.textContent.trim();
                    if (label.textContent) specific.prepend(label);
                    general.remove();
                }
            }
        }
    }

    function setColumnWidths(table, widths) {
        const doc = table.ownerDocument;
        const group = doc.createElement('colgroup');
        for (const width of widths) {
            const column = doc.createElement('col');
            column.style.width = `${width}%`;
            group.append(column);
        }
        table.querySelector(':scope > colgroup')?.remove();
        table.prepend(group);
    }

    function formatTable(table) {
        table.classList.add('gpmp-print-table');
        setColumnWidths(table, [12.5, 16, 30, ...Array(6).fill(4.1), 9.4, 7.5]);
    }

    function formatIndividualItTable(table) {
        const sections = [table.tHead, ...table.tBodies];
        const cpColumns = locateColumns(table.tHead).flat().filter(({ cell }) => cell.textContent.trim() === 'CP');
        for (const section of sections) {
            for (const { cell, start, end } of locateColumns(section).flat()) {
                const removed = cpColumns.filter(column => column.start >= start && column.start < end).length;
                if (removed === cell.colSpan) cell.remove();
                else if (removed) cell.colSpan -= removed;
            }
        }
        const head = table.tHead.rows[0];
        const frequency = Array.from(head.cells).find(cell => /frequency|maintenance progress/i.test(cell.textContent));
        if (frequency) frequency.textContent = 'Frequency';
        if (table.tHead.rows.length === 3) {
            table.tHead.deleteRow(1);
            Array.from(head.cells).filter(cell => cell.rowSpan === 3).forEach(cell => { cell.rowSpan = 2; });
        }
        combineItComponents(table);
        const weekly = table.classList.contains('weekly-monitoring-table');
        const widths = weekly ? [10, 17, 31, ...Array(6).fill(4), 7, 11] : [12, 20, 41, ...Array(6).fill(4.5)];
        setColumnWidths(table, widths);
        table.setAttribute('data-individual-it-table', '');
    }

    function separatePlans(master) {
        const doc = master.ownerDocument;
        const plans = [];
        let category = '';
        let plan;

        function startPlan(title) {
            plan = { category, title, table: null };
            plans.push(plan);
            category = '';
        }

        for (const row of Array.from(master.tBodies).flatMap(body => Array.from(body.rows))) {
            if (row.hasAttribute('data-gpmp-print-category')) {
                category = row.textContent.trim();
                plan = null;
                continue;
            }
            if (row.hasAttribute('data-gpmp-print-plan')) {
                startPlan(row.dataset.gpmpPrintPlan);
                continue;
            }
            if (row.hasAttribute('data-gpmp-print-unavailable')) startPlan(row.dataset.gpmpPrintUnavailable);
            if (!plan) startPlan(category || 'Maintenance Plan');

            const itTable = row.querySelector('table[data-gpmp-it-hierarchy]');
            if (itTable) {
                combineItComponents(itTable);
                formatTable(itTable);
                plan.table = itTable;
                continue;
            }
            if (!plan.table) {
                plan.table = doc.createElement('table');
                if (master.tHead) plan.table.append(master.tHead.cloneNode(true));
                plan.table.createTBody();
                formatTable(plan.table);
            }
            plan.table.tBodies[0].append(row);
        }
        return plans;
    }

    function buildFooter(master, signatures) {
        const doc = master.ownerDocument;
        const footer = doc.createElement('footer');
        footer.className = 'gpmp-print-footer';
        const totalRow = master.tFoot?.rows[0];
        if (totalRow) {
            const total = doc.createElement('div');
            total.className = 'gpmp-print-total';
            for (const cell of totalRow.cells) {
                const text = doc.createElement('span');
                text.textContent = cell.textContent.trim();
                total.append(text);
            }
            footer.append(total);
        }
        if (signatures) footer.append(signatures);
        return footer;
    }

    function renderPages(copy) {
        const doc = copy.ownerDocument;
        const master = copy.querySelector('.gpmp-screen-table');
        if (!master) return copy.innerHTML;

        const header = copy.querySelector('.gpmp-print-header');
        const plans = separatePlans(master);
        const pages = doc.createElement('div');
        plans.forEach(({ category, title, table }, index) => {
            const page = doc.createElement('section');
            page.className = 'gpmp-print-page';
            if (header) page.append(header.cloneNode(true));

            const heading = doc.createElement('header');
            heading.className = 'gpmp-print-title';
            if (category) {
                const categoryName = doc.createElement('p');
                categoryName.className = 'gpmp-print-category';
                categoryName.textContent = category;
                heading.append(categoryName);
            }
            const planName = doc.createElement('h3');
            planName.className = 'gpmp-print-plan';
            planName.textContent = title;
            heading.append(planName);
            if (table?.hasAttribute('data-gpmp-it-hierarchy') && compactItStatus(table)) {
                const statusKey = doc.createElement('p');
                statusKey.className = 'gpmp-print-status-key';
                statusKey.textContent = 'IT status: % = overall, E = exceptions, P = pending, NR = no record.';
                heading.append(statusKey);
            }

            const content = doc.createElement('div');
            content.className = 'gpmp-print-content';
            content.append(table || 'No maintenance tasks for this plan.');
            if (index === plans.length - 1) content.append(buildFooter(master, copy.querySelector('.gpmp-print-signatures')));
            page.append(heading, content);
            pages.append(page);
        });
        return pages.innerHTML;
    }

    function fitPrintPages() {
        for (const page of document.querySelectorAll('.gpmp-print-page')) {
            const content = page.querySelector('.gpmp-print-content');
            const pageRect = page.getBoundingClientRect();
            const available = Math.floor(pageRect.bottom - content.getBoundingClientRect().top) - 1;
            const width = Math.floor(pageRect.width);
            // Keep the full printable width while reducing text and row height only on dense plans.
            const applyScale = scale => {
                content.style.width = `${width / scale}px`;
                content.style.zoom = scale;
                return content.getBoundingClientRect().height <= available && content.scrollWidth * scale <= width + 1;
            };
            if (applyScale(1)) continue;

            let low = 0;
            let high = 1;
            for (let attempt = 0; attempt < 12; attempt++) {
                const scale = (low + high) / 2;
                if (applyScale(scale)) low = scale;
                else high = scale;
            }
            if (low) applyScale(low);
        }
    }

    function write(preview, printArea, form) {
        const copy = printArea.cloneNode(true);
        window.maintenanceProgress?.restorePrintLayout(copy);
        copyPrintFields(copy, form);
        copy.querySelector('.gpmp-print-legend')?.remove();

        writePreview(preview, renderPages(copy));
    }

    function writeIndividual(preview, copy, formStyles, sheetClass, period = '') {
        window.maintenanceProgress?.restorePrintLayout(copy);
        const doc = copy.ownerDocument;
        const controls = [
            '.no-print', 'style', 'script', 'button', '.print-page-top-spacer', '.annual-print-page-spacer',
            '[class$="-legend"]', '[class*="-legend "]', '.nmsm-inline-structure-actions',
            '.bg-daily-hint', '.bg-daily-toolbar p'
        ];
        const progressButtons = [
            '.daily-progress-button', '.weekly-progress-button', '.monthly-progress-button',
            '.annual-progress-button', '.housekeeping-progress-button', '.vehicle-frequency-summary'
        ];
        for (const button of copy.querySelectorAll(progressButtons.join(','))) {
            const cell = button.closest('td');
            if (cell) cell.classList.add('gpmp-individual-progress');
            button.replaceWith(printablePercentage(button));
        }
        copy.querySelectorAll(controls.join(',')).forEach(element => element.remove());

        for (const field of copy.querySelectorAll('input, textarea, select')) {
            if (field.type === 'hidden') {
                field.remove();
                continue;
            }
            const text = doc.createElement('span');
            text.className = 'gpmp-individual-value';
            if (field.classList.contains('weekly-signature-input')) text.classList.add('gpmp-individual-signature');
            if (field.matches('input[type="checkbox"], input[type="radio"]')) text.textContent = field.checked ? '\u2713' : '';
            else if (field.matches('select')) text.textContent = field.value ? field.selectedOptions[0]?.textContent.trim() || '' : '';
            else text.textContent = field.value.trim();
            field.replaceWith(text);
        }
        const itTable = copy.querySelector('.daily-monitoring-table, .weekly-monitoring-table, .monthly-maintenance-table, .annual-maintenance-table');
        if (itTable) formatIndividualItTable(itTable);
        if (period) {
            const label = doc.createElement('p');
            label.className = 'gpmp-individual-period';
            label.textContent = period;
            const title = copy.querySelector('h2');
            if (title) title.after(label);
            else copy.prepend(label);
        }
        const plumbing = copy.querySelector('.plumbing-table');
        if (plumbing) {
            setColumnWidths(plumbing, [16, 30, ...Array(12).fill(4.5)]);
            const weekly = Array.from(plumbing.querySelectorAll('th')).find(cell => /frequency\s*\(weekly\)/i.test(cell.textContent));
            if (weekly) weekly.textContent = 'Weekly (every weekend)';
            for (const label of plumbing.querySelectorAll('.plumbing-month-label')) {
                const text = label.textContent.trim();
                const weekend = /^Every weekend of (\S+) \d{4}$/.exec(text);
                label.textContent = (weekend ? weekend[1].slice(0, 3) : text.replace(/,\s*\d{4}$/, '')).toUpperCase();
            }
        }
        const buildingMonthly = copy.querySelector('[data-bg-monthly-table]');
        if (buildingMonthly) setColumnWidths(buildingMonthly, [18, 28, ...Array(12).fill(4.5)]);
        const housekeeping = copy.querySelector('.housekeeping-print-table');
        if (housekeeping) {
            const hasNotes = housekeeping.tHead.rows[0].cells.length > 4;
            setColumnWidths(housekeeping, hasNotes
                ? [14, 17, 30, ...Array(6).fill(4), 5, 10]
                : [14, 20, 36, ...Array(6).fill(5)]);
        }
        copy.querySelectorAll('[contenteditable]').forEach(element => element.removeAttribute('contenteditable'));
        copy.removeAttribute('style');
        copy.setAttribute('data-individual-form', '');

        const page = doc.createElement('section');
        page.className = 'gpmp-print-page';
        const content = doc.createElement('div');
        content.className = 'gpmp-print-content gpmp-individual-form';
        const sheet = doc.createElement('div');
        sheet.className = sheetClass;
        sheet.setAttribute('data-individual-sheet', '');
        sheet.append(copy);
        content.append(sheet);
        page.append(content);

        const layout = formStyles.replace(/@page\s*\{[^{}]*\}/g, '');
        writePreview(preview, page.outerHTML, layout, individualStyles);
    }

    function writePreview(preview, body, formStyles = '', overrides = '') {
        preview.document.open();
        preview.document.write(`<!DOCTYPE html>
            <html lang="en"><head><meta charset="UTF-8"><title>&nbsp;</title><style>${formStyles}\n${styles}\n${overrides}</style></head>
            <body><main class="gpmp-print-sheet">${body}</main>
            <script>
                const fitPrintPages = ${fitPrintPages.toString()};
                window.addEventListener('beforeprint', fitPrintPages);
                window.addEventListener('load', async () => {
                    await document.fonts.ready;
                    fitPrintPages();
                    window.focus();
                    setTimeout(() => window.print(), 250);
                });
                window.addEventListener('afterprint', () => window.close());
            <\/script></body></html>`);
        preview.document.close();
    }

    return { write, writeIndividual };
})();
