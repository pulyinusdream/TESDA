(() => {
    'use strict';

    function normalizeStatus(value) {
        const status = String(value || '').trim();
        if (status === 'Within SLA') return 'Within PCT';
        if (status === 'Met SLA') return 'Met PCT';
        return status;
    }

    const defaultTargetMinutes = { critical: 240, high: 480, medium: 1440, normal: 1440, low: 2880 };

    function getStatus(ticket, nowMs = Date.now()) {
        const source = ticket || {};
        const status = String(source.status || '').trim();
        const completed = ['Resolved', 'Closed'].includes(status);
        const explicitTarget = Number(source.pct_target_minutes || source.sla_target_minutes || source.SLA_Target_Minutes) || 0;
        const explicitDue = source.pct_due_at || source.sla_due_at || source.SLA_Due_At || '';
        const explicitTracked = source.pct_tracked === true || source.sla_tracked === true ||
            String(source.pct_tracked ?? source.sla_tracked).toLowerCase() === 'true' || Boolean(explicitDue);
        if (status === 'Cancelled') {
            return { tracked: false, status: 'Cancelled', remaining: null, target: explicitTarget, dueRaw: explicitDue, dueMs: NaN };
        }
        if (completed && !explicitTracked) {
            return { tracked: false, status: 'Not Tracked', remaining: null, target: 0, dueRaw: '', dueMs: NaN, completed: true };
        }

        const priority = String(source.priority || source.Priority || 'Medium').trim().toLowerCase();
        const target = explicitTarget || defaultTargetMinutes[priority] || 1440;
        let dueRaw = explicitDue;
        if (!dueRaw && !completed) {
            const createdRaw = source.created || source.created_at || source.date || source.request_date || '';
            const createdMs = createdRaw ? new Date(createdRaw).getTime() : NaN;
            if (Number.isFinite(createdMs)) dueRaw = new Date(createdMs + target * 60000).toISOString();
        }

        const dueMs = dueRaw ? new Date(dueRaw).getTime() : NaN;
        if (!Number.isFinite(dueMs)) {
            return { tracked: false, status: 'Not Tracked', remaining: null, target, dueRaw, dueMs };
        }
        if (completed) {
            const backend = normalizeStatus(source.pct_status || source.sla_status || '');
            const remaining = Number(source.pct_remaining_minutes ?? source.sla_remaining_minutes);
            const compliant = source.pct_compliant === true || source.sla_compliant === true ||
                String(source.pct_compliant ?? source.sla_compliant).toLowerCase() === 'true';
            return {
                tracked: true,
                status: backend || (compliant ? 'Met PCT' : 'Breached'),
                remaining: Number.isFinite(remaining) ? remaining : null,
                target,
                dueRaw,
                dueMs,
                completed: true
            };
        }

        const remaining = Math.ceil((dueMs - nowMs) / 60000);
        const atRisk = remaining > 0 && target > 0 && remaining <= Math.ceil(target * 0.25);
        return {
            tracked: true,
            status: remaining <= 0 ? 'Breached' : atRisk ? 'At Risk' : 'Within PCT',
            remaining,
            target,
            dueRaw,
            dueMs,
            completed: false
        };
    }

    function summarize(tickets, nowMs = Date.now(), getTicketStatus = getStatus) {
        let tracked = 0;
        let compliant = 0;
        let breached = 0;
        let atRisk = 0;

        for (const ticket of tickets) {
            const pct = getTicketStatus(ticket, nowMs);
            if (!pct.tracked) continue;
            tracked += 1;
            if (['Within PCT', 'At Risk', 'Met PCT'].includes(pct.status)) compliant += 1;
            if (pct.completed) continue;
            if (pct.status === 'Breached') breached += 1;
            if (pct.status === 'At Risk') atRisk += 1;
        }

        const percent = tracked ? Math.round(compliant / tracked * 10000) / 100 : null;
        return { tracked, compliant, breached, atRisk, percent };
    }

    function renderDashboardCard(summary, actions) {
        if (!summary) {
            return '<div class="dashboard-pct"><h5>PCT Compliance</h5><p class="dashboard-pct-note">Repair requests unavailable</p></div>';
        }

        const { tracked, compliant, breached, atRisk, percent } = summary;
        const value = percent === null ? '&mdash;' : `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
        const tone = percent === null ? 'text-slate-500' : breached ? 'text-red-600' : 'text-emerald-600';
        return `
            <div class="dashboard-pct">
                <div class="dashboard-pct-summary">
                    <div>
                        <h5>PCT Compliance</h5>
                        <p class="dashboard-pct-value ${tone}">${value}</p>
                    </div>
                    <div class="dashboard-pct-counts">
                        <p><strong>${tracked}</strong> tracked</p>
                        <p><strong class="text-emerald-700">${compliant}</strong> compliant</p>
                    </div>
                </div>
                ${tracked ? `
                    <div class="dashboard-pct-actions">
                        <button type="button" onclick="${actions.breached}" class="dashboard-pct-breached">
                            <span>Breached</span>
                            <strong>${breached}</strong>
                        </button>
                        <button type="button" onclick="${actions.atRisk}" class="dashboard-pct-at-risk">
                            <span>At Risk</span>
                            <strong>${atRisk}</strong>
                        </button>
                    </div>
                ` : '<p class="dashboard-pct-note">No tracked PCT tickets yet</p>'}
            </div>
        `;
    }

    window.incidentPct = { normalizeStatus, getStatus, summarize, renderDashboardCard };
})();
