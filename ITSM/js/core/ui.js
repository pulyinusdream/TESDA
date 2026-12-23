/**
 * TESDA-ALBAY ITSM UI
 * Shared rendering, navigation and interaction helpers.
 */

/* Core state */
const ui = {
    _loadingCount: 0,
    _renderFrame: null,
    _foundationReady: false,

    loading(show) {
        const loader = document.getElementById('loader');
        if (!loader) return;

        if (show) {
            this._loadingCount += 1;
        } else {
            this._loadingCount = Math.max(
                0,
                this._loadingCount - 1
            );
        }

        const visible = this._loadingCount > 0;
        loader.classList.toggle('hidden', !visible);
        loader.setAttribute(
            'aria-hidden',
            visible ? 'false' : 'true'
        );
    },

    resetLoading() {
        this._loadingCount = 0;

        const loader = document.getElementById('loader');
        if (loader) {
            loader.classList.add('hidden');
            loader.setAttribute('aria-hidden', 'true');
        }
    },

    openModal(id) {

        const modal = document.getElementById(id);

        if (modal) {

            modal.classList.remove('hidden');

        }

    },

    closeModal(id) {

        const modal = document.getElementById(id);

        if (modal) {

            modal.classList.add('hidden');

        }

    },

    render(html) {
        const container =
            document.getElementById('app-content');

        if (!container) return;

        if (this._renderFrame) {
            cancelAnimationFrame(this._renderFrame);
            this._renderFrame = null;
        }

        container.classList.remove('fade-in');
        container.innerHTML = html;

        this._renderFrame = requestAnimationFrame(() => {
            this._renderFrame = null;

            if (container.isConnected) {
                container.classList.add('fade-in');
            }
        });
    },

    setActiveNav(id) {
        const targetId = `nav-${id}`;

        document.querySelectorAll('.nav-item').forEach(
            (element) => {
                const active = element.id === targetId;
                element.classList.toggle('active', active);

                element.classList.toggle(
                    'bg-blue-600',
                    active
                );
                element.classList.toggle(
                    'text-white',
                    active
                );
                element.classList.toggle(
                    'shadow-lg',
                    active
                );
                element.classList.toggle(
                    'text-slate-400',
                    !active
                );
            }
        );
    },

    setPageTitle(title) {

        const pageTitle = document.getElementById('page-title');

        if (pageTitle) pageTitle.innerText = title;

    },

    followupSenderName(message) {
        const side = String(message?.sender_side || '').trim().toLowerCase();
        const role = String(message?.sender_role || '').trim();
        const name = String(message?.sender_name || '').trim();
        const staffIdentity = /^(?:admin|administrator|it focal|it personnel|it support)$/i;
        if (side === 'user') {
            return !name || staffIdentity.test(role) || staffIdentity.test(name) ? 'User' : name;
        }
        return name || 'IT Support';
    },

    escapeHtml(value) {

        return String(value ?? '')

            .replace(/&/g, '&amp;')

            .replace(/\</g, '&lt;')

            .replace(/>/g, '&gt;')

            .replace(/"/g, '&quot;')

            .replace(/'/g, '&#039;');

    },

    /* Shared foundation */
    ensureFoundation() {

        if (this._foundationReady) return;

        if (!document.getElementById('itsm-ui-foundation-styles')) {

            const style = document.createElement('style');

            style.id = 'itsm-ui-foundation-styles';

            style.textContent = `

                :root {

                    --itsm-surface: #ffffff;

                    --itsm-page: #f8fafc;

                    --itsm-border: #e2e8f0;

                    --itsm-text: #0f172a;

                    --itsm-muted: #64748b;

                    --itsm-primary: #2563eb;

                    --itsm-radius: 0.75rem;

                    --itsm-radius-lg: 1rem;

                }

                .itsm-focus-ring:focus-visible {

                    outline: 2px solid #3b82f6;

                    outline-offset: 2px;

                }

                .itsm-toast-stack {

                    position: fixed;

                    top: 1rem;

                    right: 1rem;

                    z-index: 320;

                    display: flex;

                    width: min(24rem, calc(100vw - 2rem));

                    flex-direction: column;

                    gap: .65rem;

                    pointer-events: none;

                }

                .itsm-toast {

                    pointer-events: auto;

                    display: flex;

                    align-items: flex-start;

                    gap: .75rem;

                    border: 1px solid var(--itsm-border);

                    border-radius: .9rem;

                    background: rgba(255,255,255,.98);

                    padding: .9rem 1rem;

                    box-shadow: 0 16px 40px rgba(15,23,42,.16);

                    animation: itsmToastIn .2s ease-out;

                }

                .itsm-toast.is-leaving {

                    animation: itsmToastOut .18s ease-in forwards;

                }

                @keyframes itsmToastIn {

                    from { opacity: 0; transform: translateY(-8px) scale(.98); }

                    to { opacity: 1; transform: translateY(0) scale(1); }

                }

                @keyframes itsmToastOut {

                    from { opacity: 1; transform: translateY(0); }

                    to { opacity: 0; transform: translateY(-6px); }

                }

                .itsm-drawer-backdrop {

                    position: fixed;

                    inset: 0;

                    z-index: 250;

                    background: rgba(15,23,42,.48);

                    backdrop-filter: blur(2px);

                }

                .itsm-drawer-panel {

                    position: absolute;

                    top: 0;

                    right: 0;

                    display: flex;

                    height: 100%;

                    width: min(34rem, 100%);

                    flex-direction: column;

                    background: #fff;

                    box-shadow: -18px 0 48px rgba(15,23,42,.18);

                }

                .itsm-live-dot {

                    width: .5rem;

                    height: .5rem;

                    border-radius: 999px;

                    display: inline-block;

                    background: #10b981;

                    box-shadow: 0 0 0 3px rgba(16,185,129,.12);

                }

                .itsm-live-dot.is-reconnecting {

                    background: #f59e0b;

                    box-shadow: 0 0 0 3px rgba(245,158,11,.12);

                }

                .itsm-live-dot.is-offline {

                    background: #ef4444;

                    box-shadow: 0 0 0 3px rgba(239,68,68,.12);

                }

                @media (max-width: 640px) {

                    .itsm-toast-stack {

                        top: .75rem;

                        right: .75rem;

                        width: calc(100vw - 1.5rem);

                    }

                }

            `;

            document.head.appendChild(style);

        }

        this._foundationReady = true;

    },

    /* UI components */
    pageHeader({

        title = '',

        description = '',

        icon = '',

        eyebrow = '',

        actions = '',

        className = ''

    } = {}) {

        return `

            \<section class="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between ${className}">

                \<div class="min-w-0">

                    ${eyebrow ? `\<p class="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">${this.escapeHtml(eyebrow)}\</p>` : ''}

                    \<div class="flex items-start gap-3">

                        ${icon ? `

                            \<div class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-600 shadow-sm">

                                \<i class="fa-solid ${this.escapeHtml(icon)}">\</i>

                            \</div>

                        ` : ''}

                        \<div class="min-w-0">

                            \<h2 class="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">${this.escapeHtml(title)}\</h2>

                            ${description ? `\<p class="mt-1 max-w-3xl text-sm leading-5 text-slate-500">${this.escapeHtml(description)}\</p>` : ''}

                        \</div>

                    \</div>

                \</div>

                ${actions ? `\<div class="flex shrink-0 flex-wrap items-center gap-2">${actions}\</div>` : ''}

            \</section>

        `;

    },

    button({

        label = '',

        icon = '',

        variant = 'primary',

        size = 'md',

        type = 'button',

        onclick = '',

        id = '',

        disabled = false,

        className = '',

        title = ''

    } = {}) {

        const variants = {

            primary: 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700',

            success: 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 hover:border-emerald-700',

            danger: 'bg-red-600 text-white border-red-600 hover:bg-red-700 hover:border-red-700',

            warning: 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600 hover:border-amber-600',

            secondary: 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50',

            ghost: 'bg-transparent text-slate-600 border-transparent hover:bg-slate-100'

        };

        const sizes = {

            sm: 'min-h-8 px-3 py-1.5 text-xs',

            md: 'min-h-10 px-4 py-2 text-sm',

            lg: 'min-h-11 px-5 py-2.5 text-sm'

        };

        return `

            \<button type="${this.escapeHtml(type)}"

                    ${id ? `id="${this.escapeHtml(id)}"` : ''}

                    ${onclick ? `onclick="${onclick}"` : ''}

                    ${title ? `title="${this.escapeHtml(title)}"` : ''}

                    ${disabled ? 'disabled' : ''}

                    class="itsm-focus-ring inline-flex items-center justify-center gap-2 rounded-lg border font-bold shadow-sm transition disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}">

                ${icon ? `\<i class="fa-solid ${this.escapeHtml(icon)}">\</i>` : ''}

                \<span>${this.escapeHtml(label)}\</span>

            \</button>

        `;

    },

    badge(status, options = {}) {

        const raw = String(status || options.fallback || 'Unknown').trim();

        const value = raw.toLowerCase();

        let classes = 'bg-slate-100 text-slate-700 border-slate-200';

        if (/pending|for review|awaiting|inspection/.test(value)) {

            classes = 'bg-amber-50 text-amber-700 border-amber-200';

        } else if (/progress|processing|ongoing|assigned|reserved/.test(value)) {

            classes = 'bg-blue-50 text-blue-700 border-blue-200';

        } else if (/approved|completed|complete|resolved|released|paid|success|issued/.test(value)) {

            classes = 'bg-emerald-50 text-emerald-700 border-emerald-200';

        } else if (/cancel|reject|failed|error|declined|incomplete/.test(value)) {

            classes = 'bg-red-50 text-red-700 border-red-200';

        } else if (/closed|archive|inactive|draft/.test(value)) {

            classes = 'bg-slate-100 text-slate-600 border-slate-200';

        }

        return `

            \<span class="inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${classes} ${options.className || ''}">

                ${this.escapeHtml(raw)}

            \</span>

        `;

    },

    card(content = '', options = {}) {

        return `

            \<section class="rounded-xl border border-slate-200 bg-white shadow-sm ${options.className || ''}">

                ${options.header ? `\<div class="border-b border-slate-200 px-5 py-4">${options.header}\</div>` : ''}

                \<div class="${options.bodyClass || 'p-5'}">${content}\</div>

                ${options.footer ? `\<div class="border-t border-slate-200 bg-slate-50/70 px-5 py-4">${options.footer}\</div>` : ''}

            \</section>

        `;

    },

    kpiCard({

        label = '',

        value = 0,

        hint = '',

        icon = 'fa-chart-simple',

        tone = 'blue',

        onclick = '',

        className = ''

    } = {}) {

        const tones = {

            blue: ['bg-blue-50', 'text-blue-600'],

            emerald: ['bg-emerald-50', 'text-emerald-600'],

            amber: ['bg-amber-50', 'text-amber-600'],

            red: ['bg-red-50', 'text-red-600'],

            violet: ['bg-violet-50', 'text-violet-600'],

            slate: ['bg-slate-100', 'text-slate-600']

        };

        const [iconBg, iconText] = tones[tone] || tones.blue;

        const tag = onclick ? 'button' : 'div';

        return `

            <${tag} ${onclick ? `type="button" onclick="${onclick}"` : ''}

                    class="w-full rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition ${onclick ? 'hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md' : ''} ${className}">

                \<div class="flex items-start justify-between gap-4">

                    \<div class="min-w-0">

                        \<p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">${this.escapeHtml(label)}\</p>

                        \<p class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">${this.escapeHtml(value)}\</p>

                        ${hint ? `\<p class="mt-2 text-xs leading-4 text-slate-500">${this.escapeHtml(hint)}\</p>` : ''}

                    \</div>

                    \<div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg} ${iconText}">

                        \<i class="fa-solid ${this.escapeHtml(icon)}">\</i>

                    \</div>

                \</div>

            \</${tag}>

        `;

    },

    toolbar({

        searchId = '',

        searchPlaceholder = 'Search...',

        searchValue = '',

        onSearch = '',

        filters = '',

        actions = '',

        summary = '',

        className = ''

    } = {}) {

        return `

            \<div class="mb-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm ${className}">

                \<div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">

                    \<div class="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">

                        ${searchId ? `

                            \<label class="relative block min-w-0 flex-1 sm:max-w-md">

                                \<span class="sr-only">${this.escapeHtml(searchPlaceholder)}\</span>

                                \<i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">\</i>

                                \<input id="${this.escapeHtml(searchId)}"

                                       type="search"

                                       value="${this.escapeHtml(searchValue)}"

                                       placeholder="${this.escapeHtml(searchPlaceholder)}"

                                       ${onSearch ? `oninput="${onSearch}"` : ''}

                                       class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">

                            \</label>

                        ` : ''}

                        ${filters ? `\<div class="flex flex-wrap items-center gap-2">${filters}\</div>` : ''}

                    \</div>

                    ${actions ? `\<div class="flex shrink-0 flex-wrap items-center gap-2">${actions}\</div>` : ''}

                \</div>

                ${summary ? `\<div class="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">${summary}\</div>` : ''}

            \</div>

        `;

    },

    tableShell({

        head = '',

        body = '',

        empty = '',

        className = '',

        tableClass = ''

    } = {}) {

        return `

            \<div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}">

                \<div class="w-full overflow-visible">

                    \<table class="w-full border-collapse text-left ${tableClass}">

                        ${head ? `\<thead class="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">${head}\</thead>` : ''}

                        \<tbody>${body || empty || ''}\</tbody>

                    \</table>

                \</div>

            \</div>

        `;

    },

    emptyState({

        title = 'No records found',

        message = '',

        icon = 'fa-inbox',

        action = '',

        className = ''

    } = {}) {

        return `

            \<div class="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center ${className}">

                \<div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">

                    \<i class="fa-solid ${this.escapeHtml(icon)} text-lg">\</i>

                \</div>

                \<h3 class="text-sm font-bold text-slate-700">${this.escapeHtml(title)}\</h3>

                ${message ? `\<p class="mx-auto mt-1 max-w-lg text-xs leading-5 text-slate-500">${this.escapeHtml(message)}\</p>` : ''}

                ${action ? `\<div class="mt-4 flex justify-center">${action}\</div>` : ''}

            \</div>

        `;

    },

    /* Feedback */
    setButtonLoading(buttonOrId, isLoading, options = {}) {

        const button = typeof buttonOrId === 'string'

            ? document.getElementById(buttonOrId)

            : buttonOrId;

        if (!button) return;

        if (isLoading) {

            if (!button.dataset.itsmOriginalHtml) {

                button.dataset.itsmOriginalHtml = button.innerHTML;

            }

            button.disabled = true;

            button.setAttribute('aria-busy', 'true');

            button.innerHTML = `

                \<i class="fa-solid fa-circle-notch fa-spin">\</i>

                \<span>${this.escapeHtml(options.loadingText || 'Working...')}\</span>

            `;

        } else {

            button.disabled = false;

            button.removeAttribute('aria-busy');

            if (button.dataset.itsmOriginalHtml) {

                button.innerHTML = button.dataset.itsmOriginalHtml;

                delete button.dataset.itsmOriginalHtml;

            }

        }

    },

    toast(message, options = {}) {

        this.ensureFoundation();

        let stack = document.getElementById('itsm-toast-stack');

        if (!stack) {

            stack = document.createElement('div');

            stack.id = 'itsm-toast-stack';

            stack.className = 'itsm-toast-stack';

            stack.setAttribute('aria-live', 'polite');

            document.body.appendChild(stack);

        }

        const type = String(options.type || 'info').toLowerCase();

        const config = {

            success: { icon: 'fa-circle-check', iconClass: 'text-emerald-600 bg-emerald-50' },

            warning: { icon: 'fa-triangle-exclamation', iconClass: 'text-amber-600 bg-amber-50' },

            error: { icon: 'fa-circle-xmark', iconClass: 'text-red-600 bg-red-50' },

            info: { icon: 'fa-circle-info', iconClass: 'text-blue-600 bg-blue-50' }

        }[type] || { icon: 'fa-circle-info', iconClass: 'text-blue-600 bg-blue-50' };

        const toast = document.createElement('div');

        toast.className = 'itsm-toast';

        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

        toast.innerHTML = `

            \<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${config.iconClass}">

                \<i class="fa-solid ${config.icon}">\</i>

            \</div>

            \<div class="min-w-0 flex-1">

                ${options.title ? `\<p class="text-sm font-bold text-slate-800">${this.escapeHtml(options.title)}\</p>` : ''}

                \<p class="text-sm leading-5 text-slate-600">${this.escapeHtml(message)}\</p>

            \</div>

            \<button type="button"

                    class="itsm-focus-ring shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"

                    aria-label="Dismiss notification">

                \<i class="fa-solid fa-xmark">\</i>

            \</button>

        `;

        const close = () => {

            if (!toast.isConnected) return;

            toast.classList.add('is-leaving');

            window.setTimeout(() => toast.remove(), 180);

        };

        toast.querySelector('button')?.addEventListener('click', close);

        stack.appendChild(toast);

        const duration = Number(options.duration ?? 4200);

        if (duration > 0) window.setTimeout(close, duration);

        return toast;

    },

    notify(message, type = 'info', options = {}) {

        return this.toast(message, { ...options, type });

    },

    success(message, options = {}) {

        return this.toast(message, { ...options, type: 'success' });

    },

    warning(message, options = {}) {

        return this.toast(message, { ...options, type: 'warning' });

    },

    error(message, options = {}) {

        return this.toast(message, { ...options, type: 'error' });

    },

    /* Overlays */
    showModal({

        id = 'itsm-global-modal',

        title = '',

        body = '',

        footer = '',

        icon = '',

        size = 'lg',

        closeOnBackdrop = true

    } = {}) {

        this.ensureFoundation();

        this.hideModal(id);

        const sizes = {

            sm: 'max-w-md',

            md: 'max-w-xl',

            lg: 'max-w-3xl',

            xl: 'max-w-5xl'

        };

        const overlay = document.createElement('div');

        overlay.id = id;

        overlay.className = 'fixed inset-0 z-[240] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm';

        overlay.innerHTML = `

            \<div class="flex max-h-[90vh] w-full ${sizes[size] || sizes.lg} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">

                \<div class="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">

                    \<div class="flex min-w-0 items-center gap-3">

                        ${icon ? `

                            \<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">

                                \<i class="fa-solid ${this.escapeHtml(icon)}">\</i>

                            \</div>

                        ` : ''}

                        \<h3 class="truncate text-lg font-bold text-slate-800">${this.escapeHtml(title)}\</h3>

                    \</div>

                    \<button type="button" data-ui-modal-close class="itsm-focus-ring rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">

                        \<i class="fa-solid fa-xmark text-lg">\</i>

                    \</button>

                \</div>

                \<div class="min-h-0 flex-1 overflow-auto p-5">${body}\</div>

                ${footer ? `\<div class="border-t border-slate-200 bg-slate-50 px-5 py-4">${footer}\</div>` : ''}

            \</div>

        `;

        const close = () => this.hideModal(id);

        overlay.querySelector('[data-ui-modal-close]')?.addEventListener('click', close);

        if (closeOnBackdrop) {

            overlay.addEventListener('click', (event) => {

                if (event.target === overlay) close();

            });

        }

        document.body.appendChild(overlay);

        return overlay;

    },

    hideModal(id = 'itsm-global-modal') {

        document.getElementById(id)?.remove();

    },

    openDrawer({

        id = 'itsm-detail-drawer',

        title = 'Details',

        subtitle = '',

        body = '',

        footer = '',

        icon = 'fa-circle-info'

    } = {}) {

        this.ensureFoundation();

        this.closeDrawer(id);

        const overlay = document.createElement('div');

        overlay.id = id;

        overlay.className = 'itsm-drawer-backdrop';

        overlay.innerHTML = `

            \<aside class="itsm-drawer-panel" role="dialog" aria-modal="true" aria-label="${this.escapeHtml(title)}">

                \<header class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">

                    \<div class="flex min-w-0 items-start gap-3">

                        \<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">

                            \<i class="fa-solid ${this.escapeHtml(icon)}">\</i>

                        \</div>

                        \<div class="min-w-0">

                            \<h3 class="truncate text-lg font-bold text-slate-800">${this.escapeHtml(title)}\</h3>

                            ${subtitle ? `\<p class="mt-0.5 text-xs leading-5 text-slate-500">${this.escapeHtml(subtitle)}\</p>` : ''}

                        \</div>

                    \</div>

                    \<button type="button" data-ui-drawer-close class="itsm-focus-ring rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">

                        \<i class="fa-solid fa-xmark text-lg">\</i>

                    \</button>

                \</header>

                \<div class="min-h-0 flex-1 overflow-auto p-5">${body}\</div>

                ${footer ? `\<footer class="border-t border-slate-200 bg-slate-50 px-5 py-4">${footer}\</footer>` : ''}

            \</aside>

        `;

        const close = () => this.closeDrawer(id);

        overlay.querySelector('[data-ui-drawer-close]')?.addEventListener('click', close);

        overlay.addEventListener('click', (event) => {

            if (event.target === overlay) close();

        });

        document.body.appendChild(overlay);

        return overlay;

    },

    closeDrawer(id = 'itsm-detail-drawer') {

        document.getElementById(id)?.remove();

    },

    realtimeIndicator(status = 'live', options = {}) {

        this.ensureFoundation();

        const normalized = String(status || 'live').toLowerCase();

        const config = {

            live: { label: 'Live', dot: '' },

            connected: { label: 'Live', dot: '' },

            reconnecting: { label: 'Reconnecting', dot: 'is-reconnecting' },

            offline: { label: 'Offline', dot: 'is-offline' }

        }[normalized] || { label: 'Live', dot: '' };

        return `

            \<span id="${this.escapeHtml(options.id || 'itsm-realtime-indicator')}"

                  class="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 shadow-sm">

                \<span class="itsm-live-dot ${config.dot}">\</span>

                \<span>${this.escapeHtml(options.label || config.label)}\</span>

            \</span>

        `;

    },

    updateRealtimeIndicator(status = 'live', options = {}) {

        this.ensureFoundation();

        const id = options.id || 'itsm-realtime-indicator';

        const indicator = document.getElementById(id);

        if (!indicator) return;

        const normalized = String(status || 'live').toLowerCase();

        const dot = indicator.querySelector('.itsm-live-dot');

        const label = indicator.querySelector('span:last-child');

        if (dot) {

            dot.classList.remove('is-reconnecting', 'is-offline');

            if (normalized === 'reconnecting') dot.classList.add('is-reconnecting');

            if (normalized === 'offline') dot.classList.add('is-offline');

        }

        if (label) {

            label.textContent = options.label || (

                normalized === 'offline'

                    ? 'Offline'

                    : normalized === 'reconnecting'

                        ? 'Reconnecting'

                        : 'Live'

            );

        }

    },

    addAccessoryRow() {

        const container = document.getElementById('accessories-container');

        const rowCount = container.querySelectorAll('.accessory-row').length;

        const newId = `acc-custom-${rowCount}`;

        const newRow = document.createElement('div');

        newRow.className = 'flex items-center gap-2 accessory-row bg-green-50 p-2 rounded border border-green-200 animate-fadeIn';

        newRow.innerHTML = `

            \<input type="checkbox" id="${newId}" class="w-4 h-4" checked>

            \<input type="text"&#x20;

                   placeholder="Enter equipment name (will be added to AIMS Assets)..."&#x20;

                   class="flex-1 px-2 py-1 border rounded text-sm focus:ring-2 focus:ring-green-500 outline-none"

                   data-custom-accessory="true">

            \<button onclick="ui.removeAccessoryRow(this)"&#x20;

                    class="text-red-600 hover:text-red-800 px-2 transition">

                \<i class="fa-solid fa-trash-can">\</i>

            \</button>

        `;

        container.appendChild(newRow);

        const input = newRow.querySelector('input[type="text"]');

        input.focus();

    },

    removeAccessoryRow(button) {

        const row = button.closest('.accessory-row');

        row.style.opacity = '0';

        row.style.transform = 'translateX(-10px)';

        setTimeout(() => row.remove(), 300);

    },

    getSelectedAccessories() {

        const container = document.getElementById('accessories-container');

        const accessories = [];

        container.querySelectorAll('.accessory-row').forEach(row => {

            const checkbox = row.querySelector('input[type="checkbox"]');

            const customInput = row.querySelector('input[data-custom-accessory]');

            if (checkbox && checkbox.checked && customInput) {

                const value = customInput.value.trim();

                if (value) accessories.push(value);

            }

        });

        return accessories;

    },

    clearAccessories() {

        const container = document.getElementById('accessories-container');

        container.innerHTML = '';

    },

    /* Repair asset fallback UI */
    filterAssetsByCategory(category) {
        const dropdown =
            document.getElementById('req-asset');

        if (!dropdown) return;

        const allAssets = Array.isArray(window.allAssetsData)
            ? window.allAssetsData
            : [];

        const selectedCategory =
            String(category || 'All').trim();

        const previousValue = dropdown.value;
        const fragment = document.createDocumentFragment();

        fragment.appendChild(
            new Option('-- Select an asset --', '')
        );

        allAssets.forEach((asset) => {
            const assetCategory = String(
                asset?.category ||
                asset?.asset_category ||
                ''
            ).trim();

            if (
                selectedCategory !== 'All' &&
                assetCategory !== selectedCategory
            ) {
                return;
            }

            const assetId = String(
                asset?.id ||
                asset?.property_no ||
                asset?.propertyNo ||
                asset?.propNo ||
                ''
            ).trim();

            if (!assetId) return;

            const option = new Option(
                this.getAssetOptionLabel(asset),
                assetId
            );

            option.dataset.assetData =
                JSON.stringify(asset);

            fragment.appendChild(option);
        });

        dropdown.replaceChildren(fragment);

        if (
            previousValue &&
            Array.from(dropdown.options).some(
                (option) =>
                    option.value === previousValue
            )
        ) {
            dropdown.value = previousValue;
        }

        this.clearAssetPickerSearch();
        this.renderAssetPickerOptions();
        this.setAssetPickerLabel(
            dropdown.selectedIndex > 0
                ? dropdown.options[
                    dropdown.selectedIndex
                ].textContent
                : '-- Select an asset --'
        );

        this.closeAssetPicker();

        document
            .getElementById('asset-details')
            ?.classList.add('hidden');

        this.clearAccessories();
    },

    getAssetOptionLabel(asset) {

        return `${asset.name || asset.article || 'Asset'} (${asset.id || asset.property_no || 'N/A'})`;

    },

    setAssetPickerLabel(label) {

        const labelEl = document.getElementById('req-asset-label');

        if (labelEl) labelEl.textContent = label;

    },

    clearAssetPickerSearch() {

        const search = document.getElementById('req-asset-search');

        if (search) search.value = '';

    },

    renderAssetPickerOptions(searchTerm = '') {
        const dropdown =
            document.getElementById('req-asset');

        const optionsContainer =
            document.getElementById(
                'req-asset-options'
            );

        if (!dropdown || !optionsContainer) return;

        const normalizedSearch = String(
            searchTerm || ''
        )
            .trim()
            .toLowerCase();

        const fragment =
            document.createDocumentFragment();

        Array.from(dropdown.options).forEach(
            (option, index) => {
                const text = String(
                    option.textContent || ''
                );

                if (
                    normalizedSearch &&
                    !text
                        .toLowerCase()
                        .includes(normalizedSearch)
                ) {
                    return;
                }

                const button =
                    document.createElement('button');

                button.type = 'button';
                button.className =
                    `asset-picker-option${
                        option.selected
                            ? ' active'
                            : ''
                    }`;

                button.textContent = text;
                button.title = text;

                button.addEventListener(
                    'click',
                    () =>
                        this.selectAssetFromPicker(
                            index
                        )
                );

                fragment.appendChild(button);
            }
        );

        optionsContainer.replaceChildren(fragment);

        if (!optionsContainer.children.length) {
            const empty =
                document.createElement('div');

            empty.className =
                'asset-picker-empty';

            empty.textContent =
                'No assets found.';

            optionsContainer.appendChild(empty);
        }
    },

    toggleAssetPicker() {

        const panel = document.getElementById('req-asset-panel');

        if (!panel) return;

        if (panel.classList.contains('hidden')) {

            this.renderAssetPickerOptions();

            panel.classList.remove('hidden');

            const search = document.getElementById('req-asset-search');

            if (search) setTimeout(() => search.focus(), 0);

        } else {

            this.closeAssetPicker();

        }

    },

    closeAssetPicker() {

        const panel = document.getElementById('req-asset-panel');

        if (panel) panel.classList.add('hidden');

    },

    selectAssetFromPicker(index) {

        const dropdown = document.getElementById('req-asset');

        if (!dropdown || !dropdown.options[index]) return;

        dropdown.selectedIndex = index;

        this.setAssetPickerLabel(dropdown.options[index].textContent);

        this.closeAssetPicker();

        this.handleAssetSelection(dropdown);

        this.renderAssetPickerOptions();

    },

    handleAssetSelection(selectElement) {
        if (!selectElement) return;

        const selectedOption =
            selectElement.options[
                selectElement.selectedIndex
            ];

        const detailsDiv =
            document.getElementById(
                'asset-details'
            );

        if (
            !selectedOption ||
            selectedOption.value === ''
        ) {
            this.setAssetPickerLabel(
                '-- Select an asset --'
            );

            detailsDiv?.classList.add('hidden');
            window.__itsmSelectedRepairAsset = null;
            return;
        }

        this.setAssetPickerLabel(
            selectedOption.textContent
        );

        let assetData = {};

        try {
            assetData = JSON.parse(
                selectedOption.dataset.assetData ||
                '{}'
            );
        } catch (error) {
            console.warn(
                'Invalid asset option payload:',
                error
            );
        }

        window.__itsmSelectedRepairAsset =
            assetData;

        const setText = (id, value) => {
            const element =
                document.getElementById(id);

            if (element) {
                element.textContent =
                    value || 'N/A';
            }
        };

        setText(
            'asset-type',
            assetData.type ||
            assetData.source ||
            ''
        );

        setText(
            'asset-category',
            assetData.category ||
            assetData.asset_category ||
            ''
        );

        setText(
            'asset-id',
            assetData.id ||
            assetData.property_no ||
            assetData.propertyNo ||
            assetData.propNo ||
            ''
        );

        detailsDiv?.classList.remove('hidden');

        const setValue = (id, value) => {
            const element =
                document.getElementById(id);

            if (
                element &&
                value !== undefined &&
                value !== null &&
                String(value).trim()
            ) {
                element.value = value;
            }
        };

        setValue(
            'req-mfr',
            assetData.brand ||
            assetData.raw?.brand
        );

        setValue(
            'req-model',
            assetData.model ||
            assetData.raw?.model
        );

        setValue(
            'req-sn',
            assetData.serialNumber ||
            assetData.serial_number ||
            assetData.raw?.serialNumber ||
            assetData.raw?.serial_number
        );
    },

    populateAssetsDropdown(assets) {
        const records =
            Array.isArray(assets)
                ? assets
                : [];

        window.allAssetsData = records;
        window.aimsAssets = records;

        if (
            this.__repairAssetLoaderInstalled &&
            typeof window.repairAssetLoader !==
                'undefined'
        ) {
            return;
        }

        this.filterAssetsByCategory(
            'IT Equipment'
        );
    }

};

window.ui = ui;