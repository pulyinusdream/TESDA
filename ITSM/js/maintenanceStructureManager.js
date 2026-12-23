
window.maintenanceStructureManager = (() => {
    const VERSION = 'maintenance-structure-manager-it-cloud-revision-pass252-specific-task';
    const registry = new Map();
    let activePlanId = '';
    let addDialog = null;
    let deleteDialog = null;
    let editDialog = null;
    let quickTaskDialog = null;
    let quickAddDialog = null;
    const inlineDecorationTimers = new Map();
    let inlineCollapseObserver = null;
    let inlineCollapseEventsBound = false;
    let inlineCollapseMenuSequence = 0;

    const DEFAULT_ALLOWED_ROLES = [
        'admin',
        'administrator',
        'super admin',
        'superadmin',
        'it personnel',
        'it focal'
    ];

    function escapeHtml(value = '') {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function normalizeRole(value = '') {
        return String(value || '')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ');
    }

    function getCurrentRole() {
        const user =
            typeof window !== 'undefined'
                ? window.currentUser
                : null;

        return normalizeRole(
            user?.role ||
            user?.userRole ||
            user?.user_role ||
            ''
        );
    }

    function cloneObject(value) {
        if (
            !value ||
            typeof value !== 'object'
        ) {
            return value;
        }

        try {
            return JSON.parse(JSON.stringify(value));
        } catch (error) {
            console.warn(
                '[MaintenanceStructureManager] Clone failed:',
                error
            );
            return value;
        }
    }

    function isDeleted(item) {
        return !!(
            item &&
            typeof item === 'object' &&
            item.__deleted === true
        );
    }

    function softDelete(item) {
        if (
            !item ||
            typeof item !== 'object'
        ) {
            return false;
        }

        item.__deleted = true;
        item.__deletedAt = new Date().toISOString();

        const user =
            typeof window !== 'undefined'
                ? window.currentUser
                : null;

        item.__deletedBy = String(
            user?.name ||
            user?.fullName ||
            user?.displayName ||
            user?.username ||
            ''
        ).trim();

        return true;
    }

    function restoreItem(item) {
        if (
            !item ||
            typeof item !== 'object'
        ) {
            return false;
        }

        delete item.__deleted;
        delete item.__deletedAt;
        delete item.__deletedBy;

        return true;
    }


    let stableIdSequence = 0;

    function normalizeStableId(value = '') {
        return String(value || '')
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '');
    }

    function stableIdPrefix(type = 'item') {
        const map = {
            article: 'article',
            general: 'component',
            specific: 'specific',
            task: 'task'
        };
        return map[String(type || '').trim().toLowerCase()] || 'item';
    }

    function createStableId(type = 'item', label = '') {
        stableIdSequence += 1;

        const prefix =
            stableIdPrefix(type);

        const slug =
            normalizeStableId(label)
                .toLowerCase()
                .slice(0, 42) ||
            prefix;

        return [
            'msm',
            prefix,
            slug,
            Date.now().toString(36),
            stableIdSequence.toString(36)
        ].join('_');
    }

    function getItemStableId(item, fallback = '') {
        if (
            !item ||
            typeof item !== 'object'
        ) {
            return normalizeStableId(fallback);
        }

        return normalizeStableId(
            item.id ||
            item.rowId ||
            item.row_id ||
            item.structureId ||
            item.structure_id ||
            fallback
        );
    }

    function ensureItemStableId(
        item,
        type,
        fallback = ''
    ) {
        if (
            !item ||
            typeof item !== 'object'
        ) {
            return '';
        }

        const existing =
            getItemStableId(item);

        if (existing) {
            if (!item.id) {
                item.id = existing;
            }
            return existing;
        }

        const fallbackId =
            normalizeStableId(fallback);

        const id =
            fallbackId ||
            createStableId(
                type,
                item?.text ||
                item?.task ||
                item?.name ||
                item?.component ||
                item?.article ||
                item?.title ||
                ''
            );

        item.id = id;
        return id;
    }

    function normalizeHierarchyLevels(value) {
        const allowed =
            ['article', 'general', 'specific', 'task'];

        const requested =
            Array.isArray(value)
                ? value
                : [];

        const normalized =
            requested
                .map(level =>
                    String(level || '')
                        .trim()
                        .toLowerCase()
                )
                .filter(level =>
                    allowed.includes(level)
                );

        const unique =
            [...new Set(normalized)];

        if (!unique.length) {
            return allowed.slice();
        }

        // Task is the leaf managed by this global structure manager.
        if (!unique.includes('task')) {
            unique.push('task');
        }

        return allowed.filter(level =>
            unique.includes(level)
        );
    }

    function resolveTaskParentType(config) {
        const explicit =
            String(
                config?.taskParentType ||
                ''
            ).trim().toLowerCase();

        if (
            ['article', 'general', 'specific']
                .includes(explicit)
        ) {
            return explicit;
        }

        const hierarchy =
            Array.isArray(config?.hierarchyLevels)
                ? config.hierarchyLevels
                : [
                    'article',
                    'general',
                    'specific',
                    'task'
                ];

        if (hierarchy.includes('specific')) {
            return 'specific';
        }

        if (hierarchy.includes('general')) {
            return 'general';
        }

        return 'article';
    }

    function getDefaultStructureAdapter() {
        return {
            getArticles(plan) {
                return Array.isArray(plan)
                    ? plan
                    : [];
            },

            getArticleLabel(article) {
                return String(
                    article?.article ||
                    article?.name ||
                    article?.title ||
                    ''
                ).trim();
            },

            getComponents(article) {
                return Array.isArray(article?.components)
                    ? article.components
                    : [];
            },

            getComponentLabel(component) {
                return String(
                    component?.name ||
                    component?.component ||
                    component?.title ||
                    ''
                ).trim();
            },

            getSpecifics(component) {
                return Array.isArray(component?.specifics)
                    ? component.specifics
                    : [];
            },

            getSpecificLabel(specific) {
                return String(
                    specific?.name ||
                    specific?.specific ||
                    specific?.title ||
                    ''
                ).trim();
            },

            getTasks(specific) {
                return Array.isArray(specific?.tasks)
                    ? specific.tasks
                    : [];
            },

            getTaskLabel(task) {
                return String(
                    task?.text ||
                    task?.task ||
                    task?.name ||
                    task?.title ||
                    ''
                ).trim();
            },

            createArticle(label) {
                return {
                    id: createStableId('article', label),
                    article: label,
                    __deleted: false,
                    components: []
                };
            },

            createComponent(label) {
                return {
                    id: createStableId('general', label),
                    name: label,
                    __deleted: false,
                    specifics: [],
                    tasks: []
                };
            },

            createSpecific(label) {
                return {
                    id: createStableId('specific', label),
                    name: label,
                    __deleted: false,
                    tasks: []
                };
            },

            createTask(label) {
                return {
                    id: createStableId('task', label),
                    text: label,
                    __deleted: false
                };
            },

            addArticle(plan, label) {
                const articles = this.getArticles(plan);
                if (!Array.isArray(articles)) return null;
                const item = this.createArticle(label);
                articles.push(item);
                return item;
            },

            addComponent(article, label) {
                const components = this.getComponents(article);
                if (!Array.isArray(components)) return null;
                const item = this.createComponent(label);
                components.push(item);
                return item;
            },

            addSpecific(component, label) {
                const specifics = this.getSpecifics(component);
                if (!Array.isArray(specifics)) return null;
                const item = this.createSpecific(label);
                specifics.push(item);
                return item;
            },

            addTask(specific, label) {
                const tasks = this.getTasks(specific);
                if (!Array.isArray(tasks)) return null;
                const item = this.createTask(label);
                tasks.push(item);
                return item;
            },

            deleteArticle(article) {
                return softDelete(article);
            },

            deleteComponent(component) {
                return softDelete(component);
            },

            deleteSpecific(specific) {
                return softDelete(specific);
            },

            deleteTask(task) {
                return softDelete(task);
            }
        };
    }


    function setArticleLabel(adapter, article, value) {
        if (!article || typeof article !== 'object') return false;
        if (typeof adapter?.setArticleLabel === 'function') {
            return adapter.setArticleLabel(article, value) !== false;
        }
        if ('article' in article) article.article = value;
        else if ('name' in article) article.name = value;
        else if ('title' in article) article.title = value;
        else article.article = value;
        return true;
    }

    function setComponentLabel(adapter, component, value) {
        if (!component || typeof component !== 'object') return false;
        if (typeof adapter?.setComponentLabel === 'function') {
            return adapter.setComponentLabel(component, value) !== false;
        }
        if ('name' in component) component.name = value;
        else if ('component' in component) component.component = value;
        else if ('title' in component) component.title = value;
        else component.name = value;
        return true;
    }

    function setSpecificLabel(adapter, specific, value) {
        if (!specific || typeof specific !== 'object') return false;
        if (typeof adapter?.setSpecificLabel === 'function') {
            return adapter.setSpecificLabel(specific, value) !== false;
        }
        if ('name' in specific) specific.name = value;
        else if ('specific' in specific) specific.specific = value;
        else if ('title' in specific) specific.title = value;
        else specific.name = value;
        return true;
    }

    function setTaskLabel(adapter, task, value) {
        if (!task || typeof task !== 'object') return false;
        if (typeof adapter?.setTaskLabel === 'function') {
            return adapter.setTaskLabel(task, value) !== false;
        }
        if ('text' in task) task.text = value;
        else if ('task' in task) task.task = value;
        else if ('name' in task) task.name = value;
        else if ('title' in task) task.title = value;
        else task.text = value;
        return true;
    }

    function resolveItemByType(config, input = {}) {
        const type = String(input.type || '').trim().toLowerCase();

        if (type === 'article') {
            return findArticle(config, input.articleIndex);
        }

        if (type === 'general') {
            return findComponent(
                config,
                input.articleIndex,
                input.componentIndex
            );
        }

        if (type === 'specific') {
            return findSpecific(
                config,
                input.articleIndex,
                input.componentIndex,
                input.specificIndex
            );
        }

        if (type === 'task') {
            return findTaskForConfig(
                config,
                input.articleIndex,
                input.componentIndex,
                input.specificIndex,
                input.taskIndex
            );
        }

        return null;
    }

    async function editItem(planId, input = {}) {
        const config = getConfig(planId);

        if (!config) {
            return {
                success: false,
                error: 'Maintenance plan is not registered.'
            };
        }

        if (!canManage(config.id)) {
            return {
                success: false,
                error: 'You are not authorized to manage maintenance structure.'
            };
        }

        if (window.maintenanceCloud?.STRUCTURE_FORMS?.[config.id] &&
            !window.maintenanceCloud.isStructureReady(config.id)) {
            return { success: false, error: 'Maintenance structure is still loading. Please try again.' };
        }

        const type =
            String(input.type || '')
                .trim()
                .toLowerCase();

        if (!config.supportedTypes.includes(type)) {
            return {
                success: false,
                error: 'This hierarchy level is not used by the selected maintenance plan.'
            };
        }

        const label =
            String(
                input.label ??
                input.value ??
                ''
            ).trim();

        if (!label) {
            return {
                success: false,
                error: 'Maintenance item name is required.'
            };
        }

        const target =
            resolveItemByType(
                config,
                input
            );

        if (!target || isDeleted(target)) {
            return {
                success: false,
                error: 'Please select a valid maintenance item.'
            };
        }

        const adapter = config.adapter;

        const previousLabel = {
            article: adapter.getArticleLabel(target),
            general: adapter.getComponentLabel(target),
            specific: adapter.getSpecificLabel(target),
            task: adapter.getTaskLabel(target)
        }[type] || '';

        const updater = {
            article: setArticleLabel,
            general: setComponentLabel,
            specific: setSpecificLabel,
            task: setTaskLabel
        }[type];

        const updated =
            typeof updater === 'function'
                ? updater(
                    adapter,
                    target,
                    label
                )
                : false;

        if (!updated) {
            return {
                success: false,
                error: 'The selected maintenance item could not be updated.'
            };
        }

        const stableId =
            ensureItemStableId(
                target,
                type
            );

        const saved = await notifyStructureChanged(
            config,
            'edit',
            {
                type,
                id: stableId,
                previousLabel,
                label,
                taskParentType:
                    type === 'task'
                        ? resolveTaskParentType(config)
                        : null,
                articleIndex:
                    Number(input.articleIndex),
                componentIndex:
                    Number(input.componentIndex),
                specificIndex:
                    Number(input.specificIndex),
                taskIndex:
                    Number(input.taskIndex),
                item: target
            }
        );

        if (!saved) {
            return { success: false, error: 'The changed item could not be saved to the ITSM database.' };
        }

        return {
            success: true,
            type,
            id: stableId,
            previousLabel,
            label,
            item: target
        };
    }

    function normalizeConfig(config = {}) {
        const id = String(
            config.id ||
            config.planId ||
            ''
        ).trim();

        if (!id) {
            throw new Error(
                'Maintenance Structure Manager requires a unique plan id.'
            );
        }

        if (
            typeof config.getPlan !== 'function'
        ) {
            throw new Error(
                `Maintenance Structure Manager [${id}] requires getPlan().`
            );
        }

        const defaultAdapter =
            getDefaultStructureAdapter();

        const adapter = {
            ...defaultAdapter,
            ...(config.adapter || {})
        };

        const allowedTypes =
            ['article', 'general', 'specific', 'task'];

        const supportedTypes =
            Array.isArray(config.supportedTypes) &&
            config.supportedTypes.length
                ? [
                    ...new Set(
                        config.supportedTypes
                            .map(type =>
                                String(type || '')
                                    .trim()
                                    .toLowerCase()
                            )
                            .filter(type =>
                                allowedTypes.includes(type)
                            )
                    )
                ]
                : allowedTypes.slice();

        const hierarchyLevels =
            normalizeHierarchyLevels(
                Array.isArray(config.hierarchyLevels)
                    ? config.hierarchyLevels
                    : (
                        Array.isArray(config.levels)
                            ? config.levels
                            : allowedTypes
                    )
            );

        const configuredTaskParent =
            String(
                config.taskParentType ||
                config.taskParent ||
                ''
            ).trim().toLowerCase();

        const taskParentType =
            ['article', 'general', 'specific']
                .includes(configuredTaskParent)
                    ? configuredTaskParent
                    : (
                        hierarchyLevels.includes('specific')
                            ? 'specific'
                            : (
                                hierarchyLevels.includes('general')
                                    ? 'general'
                                    : 'article'
                            )
                    );

        return {
            id,
            label:
                String(
                    config.label ||
                    config.name ||
                    id
                ).trim(),
            getPlan:
                config.getPlan,
            rerender:
                typeof config.rerender === 'function'
                    ? config.rerender
                    : () => true,
            persistStructure:
                typeof config.persistStructure === 'function'
                    ? config.persistStructure
                    : null,
            canManage:
                typeof config.canManage === 'function'
                    ? config.canManage
                    : null,
            getMode:
                typeof config.getMode === 'function'
                    ? config.getMode
                    : null,
            supportedTypes,
            hierarchyLevels,
            taskParentType,
            allowedRoles:
                Array.isArray(config.allowedRoles)
                    ? config.allowedRoles.map(normalizeRole)
                    : DEFAULT_ALLOWED_ROLES.slice(),
            adapter,
            metadata:
                config.metadata &&
                typeof config.metadata === 'object'
                    ? { ...config.metadata }
                    : {}
        };
    }

    function registerPlan(config = {}) {
        const normalized =
            normalizeConfig(config);

        /* IT plan definitions are shared through maintenanceCloud. Resolve it at
         * save time so a plan can register before its cloud state is ready. */
        const isSharedITPlan = ['it_daily', 'weekly_it', 'monthly_it', 'annual_it']
            .includes(normalized.id);
        if (isSharedITPlan) {
            const canManageOriginal = normalized.canManage;
            normalized.canManage = () =>
                (canManageOriginal ? !!canManageOriginal() :
                    DEFAULT_ALLOWED_ROLES.includes(getCurrentRole()));
            normalized.persistStructure = context => {
                const cloud = typeof window !== 'undefined'
                    ? window.maintenanceCloud : null;
                if (typeof cloud?.persistStructure !== 'function' ||
                    !cloud.STRUCTURE_FORMS?.[normalized.id]) {
                    throw new Error('Shared IT maintenance synchronization is unavailable. Reload the page.');
                }
                return cloud.persistStructure(normalized.id, context);
            };
        }

        registry.set(
            normalized.id,
            normalized
        );

        return {
            success: true,
            id: normalized.id,
            version: VERSION
        };
    }

    function unregisterPlan(planId) {
        const id =
            String(planId || '').trim();

        if (!id) return false;

        if (activePlanId === id) {
            activePlanId = '';
        }

        return registry.delete(id);
    }

    function hasPlan(planId) {
        return registry.has(
            String(planId || '').trim()
        );
    }

    function getRegisteredPlans() {
        return Array.from(
            registry.values()
        ).map(config => ({
            id: config.id,
            label: config.label,
            supportedTypes: [...config.supportedTypes],
            hierarchyLevels: [...config.hierarchyLevels],
            taskParentType: config.taskParentType,
            metadata: { ...config.metadata }
        }));
    }

    function getConfig(planId = activePlanId) {
        const id =
            String(planId || '').trim();

        return registry.get(id) || null;
    }

    function setActivePlan(planId) {
        const id =
            String(planId || '').trim();

        if (!registry.has(id)) {
            return false;
        }

        activePlanId = id;
        return true;
    }

    function getActivePlanId() {
        return activePlanId;
    }

    function canManage(planId = activePlanId) {
        const config =
            getConfig(planId);

        if (!config) return false;

        if (config.canManage) {
            try {
                return !!config.canManage();
            } catch (error) {
                console.warn(
                    `[MaintenanceStructureManager] canManage failed [${config.id}]:`,
                    error
                );
                return false;
            }
        }

        if (config.getMode) {
            try {
                const mode =
                    String(
                        config.getMode() ||
                        ''
                    ).trim().toLowerCase();

                if (mode === 'user') {
                    return false;
                }
            } catch (error) {
                console.warn(
                    `[MaintenanceStructureManager] getMode failed [${config.id}]:`,
                    error
                );
                return false;
            }
        }

        const role =
            getCurrentRole();

        if (!role) {
            return false;
        }

        return config.allowedRoles.includes(role);
    }

    function getPlanSnapshot(planId = activePlanId) {
        const config =
            getConfig(planId);

        if (!config) return null;

        const plan =
            config.getPlan();

        return cloneObject(plan);
    }

    function getHierarchy(planId = activePlanId) {
        const config =
            getConfig(planId);

        if (!config) {
            return [];
        }

        const plan =
            config.getPlan();

        const adapter =
            config.adapter;

        const taskParentType =
            resolveTaskParentType(config);

        const articles =
            adapter.getArticles(plan);

        return (Array.isArray(articles) ? articles : [])
            .map((article, articleIndex) => {
                if (isDeleted(article)) {
                    return null;
                }

                const articleId =
                    ensureItemStableId(
                        article,
                        'article',
                        `${config.id}_article_${articleIndex}`
                    );

                const articleTasks =
                    taskParentType === 'article'
                        ? (
                            Array.isArray(
                                adapter.getTasks(article)
                            )
                                ? adapter.getTasks(article)
                                : []
                        )
                            .map((task, taskIndex) => {
                                if (isDeleted(task)) {
                                    return null;
                                }

                                return {
                                    taskIndex,
                                    id:
                                        ensureItemStableId(
                                            task,
                                            'task',
                                            `${config.id}_article_${articleIndex}_task_${taskIndex}`
                                        ),
                                    label:
                                        adapter.getTaskLabel(task),
                                    item: task
                                };
                            })
                            .filter(Boolean)
                        : [];

                const components =
                    (
                        config.hierarchyLevels.includes('general')
                            ? adapter.getComponents(article)
                            : []
                    )
                        .map((component, componentIndex) => {
                            if (isDeleted(component)) {
                                return null;
                            }

                            const componentId =
                                ensureItemStableId(
                                    component,
                                    'general',
                                    `${config.id}_article_${articleIndex}_component_${componentIndex}`
                                );

                            const componentTasks =
                                taskParentType === 'general'
                                    ? (
                                        Array.isArray(
                                            adapter.getTasks(component)
                                        )
                                            ? adapter.getTasks(component)
                                            : []
                                    )
                                        .map((task, taskIndex) => {
                                            if (isDeleted(task)) {
                                                return null;
                                            }

                                            return {
                                                taskIndex,
                                                id:
                                                    ensureItemStableId(
                                                        task,
                                                        'task',
                                                        `${config.id}_article_${articleIndex}_component_${componentIndex}_task_${taskIndex}`
                                                    ),
                                                label:
                                                    adapter.getTaskLabel(task),
                                                item: task
                                            };
                                        })
                                        .filter(Boolean)
                                    : [];

                            const specifics =
                                (
                                    config.hierarchyLevels.includes('specific')
                                        ? adapter.getSpecifics(component)
                                        : []
                                )
                                    .map((specific, specificIndex) => {
                                        if (isDeleted(specific)) {
                                            return null;
                                        }

                                        const specificId =
                                            ensureItemStableId(
                                                specific,
                                                'specific',
                                                `${config.id}_article_${articleIndex}_component_${componentIndex}_specific_${specificIndex}`
                                            );

                                        const tasks =
                                            taskParentType === 'specific'
                                                ? (
                                                    Array.isArray(
                                                        adapter.getTasks(specific)
                                                    )
                                                        ? adapter.getTasks(specific)
                                                        : []
                                                )
                                                    .map((task, taskIndex) => {
                                                        if (isDeleted(task)) {
                                                            return null;
                                                        }

                                                        return {
                                                            taskIndex,
                                                            id:
                                                                ensureItemStableId(
                                                                    task,
                                                                    'task',
                                                                    `${config.id}_article_${articleIndex}_component_${componentIndex}_specific_${specificIndex}_task_${taskIndex}`
                                                                ),
                                                            label:
                                                                adapter.getTaskLabel(task),
                                                            item: task
                                                        };
                                                    })
                                                    .filter(Boolean)
                                                : [];

                                        return {
                                            specificIndex,
                                            id: specificId,
                                            label:
                                                adapter.getSpecificLabel(specific),
                                            item: specific,
                                            tasks
                                        };
                                    })
                                    .filter(Boolean);

                            return {
                                componentIndex,
                                id: componentId,
                                label:
                                    adapter.getComponentLabel(component),
                                item: component,
                                specifics,
                                tasks: componentTasks
                            };
                        })
                        .filter(Boolean);

                return {
                    articleIndex,
                    id: articleId,
                    label:
                        adapter.getArticleLabel(article),
                    item: article,
                    components,
                    tasks: articleTasks
                };
            })
            .filter(Boolean);
    }

    function findArticle(
        config,
        articleIndex
    ) {
        const plan =
            config.getPlan();

        const articles =
            config.adapter.getArticles(plan);

        return articles?.[
            Number(articleIndex)
        ] || null;
    }

    function findComponent(
        config,
        articleIndex,
        componentIndex
    ) {
        const article =
            findArticle(
                config,
                articleIndex
            );

        return config.adapter
            .getComponents(article)?.[
                Number(componentIndex)
            ] || null;
    }

    function findSpecific(
        config,
        articleIndex,
        componentIndex,
        specificIndex
    ) {
        const component =
            findComponent(
                config,
                articleIndex,
                componentIndex
            );

        return config.adapter
            .getSpecifics(component)?.[
                Number(specificIndex)
            ] || null;
    }

    function findTask(
        config,
        articleIndex,
        componentIndex,
        specificIndex,
        taskIndex
    ) {
        const specific =
            findSpecific(
                config,
                articleIndex,
                componentIndex,
                specificIndex
            );

        return config.adapter
            .getTasks(specific)?.[
                Number(taskIndex)
            ] || null;
    }

    function findTaskForConfig(
        config,
        articleIndex,
        componentIndex,
        specificIndex,
        taskIndex
    ) {
        const parentType =
            resolveTaskParentType(config);

        let parent = null;

        if (parentType === 'specific') {
            parent =
                findSpecific(
                    config,
                    articleIndex,
                    componentIndex,
                    specificIndex
                );
        } else if (parentType === 'general') {
            parent =
                findComponent(
                    config,
                    articleIndex,
                    componentIndex
                );
        } else {
            parent =
                findArticle(
                    config,
                    articleIndex
                );
        }

        return config.adapter
            .getTasks(parent)?.[
                Number(taskIndex)
            ] || null;
    }

    function getTaskParentForConfig(
        config,
        input = {}
    ) {
        const parentType =
            resolveTaskParentType(config);

        if (parentType === 'specific') {
            return {
                type: 'specific',
                item:
                    findSpecific(
                        config,
                        input.articleIndex,
                        input.componentIndex,
                        input.specificIndex
                    )
            };
        }

        if (parentType === 'general') {
            return {
                type: 'general',
                item:
                    findComponent(
                        config,
                        input.articleIndex,
                        input.componentIndex
                    )
            };
        }

        return {
            type: 'article',
            item:
                findArticle(
                    config,
                    input.articleIndex
                )
        };
    }


    async function notifyStructureChanged(
        config,
        action,
        detail = {}
    ) {
        try {
            if (config.persistStructure) {
                await config.persistStructure({
                    action,
                    planId: config.id,
                    plan:
                        config.getPlan(),
                    detail
                });
            }

            await Promise.resolve(
                config.rerender({
                    action,
                    planId: config.id,
                    detail
                })
            );

            try {
                window.dispatchEvent(
                    new CustomEvent(
                        'itsm:maintenance-structure-changed',
                        {
                            detail: {
                                planId:
                                    config.id,
                                action,
                                ...detail
                            }
                        }
                    )
                );
            } catch (error) {}

            return true;
        } catch (error) {
            console.error(
                `[MaintenanceStructureManager] Structure refresh failed [${config.id}]:`,
                error
            );
            return false;
        }
    }

    async function addItem(
        planId,
        input = {}
    ) {
        const config =
            getConfig(planId);

        if (!config) {
            return {
                success: false,
                error: 'Maintenance plan is not registered.'
            };
        }

        if (!canManage(config.id)) {
            return {
                success: false,
                error:
                    'You are not authorized to manage maintenance structure.'
            };
        }

        if (window.maintenanceCloud?.STRUCTURE_FORMS?.[config.id] &&
            !window.maintenanceCloud.isStructureReady(config.id)) {
            return { success: false, error: 'Maintenance structure is still loading. Please try again.' };
        }

        const type =
            String(
                input.type ||
                ''
            ).trim().toLowerCase();

        const label =
            String(
                input.label ||
                input.value ||
                ''
            ).trim();

        if (
            ![
                'article',
                'general',
                'specific',
                'task'
            ].includes(type)
        ) {
            return {
                success: false,
                error: 'Invalid maintenance item type.'
            };
        }

        if (
            !config.supportedTypes.includes(type)
        ) {
            return {
                success: false,
                error:
                    'This hierarchy level is not used by the selected maintenance plan.'
            };
        }

        if (!label) {
            return {
                success: false,
                error:
                    'Maintenance item name is required.'
            };
        }

        const plan =
            config.getPlan();

        const adapter =
            config.adapter;

        if (type === 'article') {
            const newItem =
                typeof adapter.addArticle === 'function'
                    ? adapter.addArticle(plan, label)
                    : null;

            if (!newItem) {
                return {
                    success: false,
                    error:
                        'The maintenance plan could not add the new Article.'
                };
            }

            const stableId =
                ensureItemStableId(
                    newItem,
                    'article'
                );

            const saved = await notifyStructureChanged(
                config,
                'add',
                {
                    type,
                    label,
                    id: stableId,
                    item: newItem
                }
            );

            if (!saved) {
                return { success: false, error: 'The new Article could not be saved to the ITSM database.' };
            }

            return {
                success: true,
                type,
                id: stableId,
                item: newItem
            };
        }

        const article =
            findArticle(
                config,
                input.articleIndex
            );

        if (!article || isDeleted(article)) {
            return {
                success: false,
                error:
                    'Please select a valid Article.'
            };
        }

        if (type === 'general') {
            const newItem =
                typeof adapter.addComponent === 'function'
                    ? adapter.addComponent(article, label)
                    : null;

            if (!newItem) {
                return {
                    success: false,
                    error:
                        'The selected Article could not add the new General Component.'
                };
            }

            const stableId =
                ensureItemStableId(
                    newItem,
                    'general'
                );

            const saved = await notifyStructureChanged(
                config,
                'add',
                {
                    type,
                    label,
                    id: stableId,
                    articleIndex:
                        Number(input.articleIndex),
                    item: newItem
                }
            );

            if (!saved) {
                return { success: false, error: 'The new General component could not be saved to the ITSM database.' };
            }

            return {
                success: true,
                type,
                id: stableId,
                item: newItem
            };
        }

        const component =
            findComponent(
                config,
                input.articleIndex,
                input.componentIndex
            );

        if (
            !component ||
            isDeleted(component)
        ) {
            return {
                success: false,
                error:
                    'Please select a valid General Component.'
            };
        }

        if (type === 'specific') {
            const newItem =
                typeof adapter.addSpecific === 'function'
                    ? adapter.addSpecific(component, label)
                    : null;

            if (!newItem) {
                return {
                    success: false,
                    error:
                        'The selected General Component could not add the new Specific Component.'
                };
            }

            const stableId =
                ensureItemStableId(
                    newItem,
                    'specific'
                );

            const saved = await notifyStructureChanged(
                config,
                'add',
                {
                    type,
                    label,
                    id: stableId,
                    articleIndex:
                        Number(input.articleIndex),
                    componentIndex:
                        Number(input.componentIndex),
                    item: newItem
                }
            );

            if (!saved) {
                return { success: false, error: 'The new Specific component could not be saved to the ITSM database.' };
            }

            return {
                success: true,
                type,
                id: stableId,
                item: newItem
            };
        }

        const taskParent =
            getTaskParentForConfig(
                config,
                input
            );

        if (
            !taskParent?.item ||
            isDeleted(taskParent.item)
        ) {
            const parentLabel = {
                article: 'Article',
                general: 'General Component',
                specific: 'Specific Component'
            }[taskParent?.type] || 'parent item';

            return {
                success: false,
                error:
                    `Please select a valid ${parentLabel}.`
            };
        }

        const newItem =
            typeof adapter.addTask === 'function'
                ? adapter.addTask(
                    taskParent.item,
                    label
                )
                : null;

        if (!newItem) {
            return {
                success: false,
                error:
                    'The selected parent could not add the new Task.'
            };
        }

        const stableId =
            ensureItemStableId(
                newItem,
                'task'
            );

        const saved = await notifyStructureChanged(
            config,
            'add',
            {
                type,
                label,
                id: stableId,
                taskParentType:
                    taskParent.type,
                articleIndex:
                    Number(input.articleIndex),
                componentIndex:
                    Number(input.componentIndex),
                specificIndex:
                    Number(input.specificIndex),
                item: newItem
            }
        );

        if (!saved) {
            return { success: false, error: 'The new Task could not be saved to the ITSM database.' };
        }

        return {
            success: true,
            type,
            id: stableId,
            taskParentType:
                taskParent.type,
            item: newItem
        };
    }

    async function deleteItem(
        planId,
        input = {}
    ) {
        const config =
            getConfig(planId);

        if (!config) {
            return {
                success: false,
                error:
                    'Maintenance plan is not registered.'
            };
        }

        if (!canManage(config.id)) {
            return {
                success: false,
                error:
                    'You are not authorized to manage maintenance structure.'
            };
        }

        if (window.maintenanceCloud?.STRUCTURE_FORMS?.[config.id] &&
            !window.maintenanceCloud.isStructureReady(config.id)) {
            return { success: false, error: 'Maintenance structure is still loading. Please try again.' };
        }

        const type =
            String(
                input.type ||
                ''
            ).trim().toLowerCase();

        if (
            !config.supportedTypes.includes(type)
        ) {
            return {
                success: false,
                error:
                    'This hierarchy level is not used by the selected maintenance plan.'
            };
        }

        let target = null;

        if (type === 'article') {
            target =
                findArticle(
                    config,
                    input.articleIndex
                );
        } else if (type === 'general') {
            target =
                findComponent(
                    config,
                    input.articleIndex,
                    input.componentIndex
                );
        } else if (type === 'specific') {
            target =
                findSpecific(
                    config,
                    input.articleIndex,
                    input.componentIndex,
                    input.specificIndex
                );
        } else if (type === 'task') {
            target =
                findTaskForConfig(
                    config,
                    input.articleIndex,
                    input.componentIndex,
                    input.specificIndex,
                    input.taskIndex
                );
        }

        if (!target) {
            return {
                success: false,
                error:
                    'Please select a valid maintenance item.'
            };
        }

        if (isDeleted(target)) {
            return {
                success: false,
                error:
                    'The selected maintenance item is already deleted.'
            };
        }

        const deleteHandler = {
            article: config.adapter.deleteArticle,
            general: config.adapter.deleteComponent,
            specific: config.adapter.deleteSpecific,
            task: config.adapter.deleteTask
        }[type];

        const deleted =
            typeof deleteHandler === 'function'
                ? deleteHandler.call(config.adapter, target)
                : false;

        if (!deleted) {
            return {
                success: false,
                error:
                    'The selected maintenance item could not be deleted.'
            };
        }

        const stableId =
            ensureItemStableId(
                target,
                type
            );

        const saved = await notifyStructureChanged(
            config,
            'delete',
            {
                type,
                id: stableId,
                taskParentType:
                    type === 'task'
                        ? resolveTaskParentType(config)
                        : null,
                articleIndex:
                    Number(input.articleIndex),
                componentIndex:
                    Number(input.componentIndex),
                specificIndex:
                    Number(input.specificIndex),
                taskIndex:
                    Number(input.taskIndex),
                item: target
            }
        );

        if (!saved) {
            return { success: false, error: 'The archived item could not be saved to the ITSM database.' };
        }

        return {
            success: true,
            type,
            id: stableId,
            taskParentType:
                type === 'task'
                    ? resolveTaskParentType(config)
                    : null,
            item: target
        };
    }

    function ensureStyle() {
        if (
            document.getElementById(
                'maintenance-structure-manager-style'
            )
        ) {
            if (!inlineCollapseObserver) {
                setupInlineActionDisclosures();
            }
            return;
        }

        const style =
            document.createElement('style');

        style.id =
            'maintenance-structure-manager-style';

        style.textContent = `
            .msm-dialog{
                width:min(760px,calc(100vw - 28px));
                max-width:760px;
                border:0;
                border-radius:18px;
                padding:0;
                overflow:hidden;
                box-shadow:0 28px 90px rgba(15,23,42,.32)
            }
            .msm-dialog::backdrop{
                background:rgba(15,23,42,.58);
                backdrop-filter:blur(2px)
            }
            .msm-panel{margin:0;background:#fff}
            .msm-header{
                display:flex;
                align-items:flex-start;
                justify-content:space-between;
                gap:16px;
                padding:20px 24px;
                border-bottom:1px solid #e2e8f0;
                background:#f8fafc
            }
            .msm-eyebrow{
                margin:0;
                color:#2563eb;
                font-size:9px;
                font-weight:900;
                letter-spacing:.08em
            }
            .msm-header h3{
                margin:4px 0 0;
                color:#0f172a;
                font-size:19px;
                font-weight:900
            }
            .msm-header p:last-child{
                margin:5px 0 0;
                color:#64748b;
                font-size:11px
            }
            .msm-close{
                width:38px;
                height:38px;
                flex:0 0 38px;
                border:1px solid #cbd5e1;
                border-radius:10px;
                background:#fff;
                color:#64748b;
                font-size:22px;
                cursor:pointer
            }
            .msm-body{
                display:grid;
                gap:15px;
                padding:22px 24px
            }
            .msm-field{
                display:grid;
                gap:6px
            }
            .msm-field>span{
                color:#334155;
                font-size:11px;
                font-weight:800
            }
            .msm-field select,
            .msm-field textarea,
            .msm-field input{
                width:100%;
                min-height:44px;
                border:1px solid #cbd5e1;
                border-radius:10px;
                background:#fff;
                padding:10px 12px;
                color:#0f172a;
                font-size:13px;
                outline:none
            }
            .msm-field textarea{
                min-height:90px;
                resize:vertical
            }
            .msm-field select:focus,
            .msm-field textarea:focus,
            .msm-field input:focus{
                border-color:#3b82f6;
                box-shadow:0 0 0 3px rgba(59,130,246,.12)
            }
            .msm-type-grid{
                display:grid;
                grid-template-columns:repeat(2,minmax(0,1fr));
                gap:10px
            }
            .msm-type-button{
                min-height:62px;
                display:flex;
                align-items:center;
                gap:10px;
                border:1px solid #cbd5e1;
                border-radius:11px;
                background:#fff;
                padding:11px 14px;
                color:#475569;
                font-size:11px;
                font-weight:800;
                text-align:left;
                cursor:pointer
            }
            .msm-type-button i{
                width:18px;
                text-align:center;
                color:#64748b
            }
            .msm-type-button:hover{
                border-color:#93c5fd;
                background:#f8fbff
            }
            .msm-type-button.is-selected{
                border-color:#2563eb;
                background:#eff6ff;
                color:#1d4ed8;
                box-shadow:0 0 0 2px rgba(37,99,235,.08)
            }
            .msm-type-button.is-selected i{
                color:#2563eb
            }
            .msm-helper{
                min-height:18px;
                margin:0;
                color:#64748b;
                font-size:11px;
                font-weight:700
            }
            .msm-helper.is-error{
                color:#b91c1c
            }
            .msm-warning{
                display:flex;
                align-items:flex-start;
                gap:10px;
                border:1px solid #fde68a;
                border-radius:10px;
                background:#fffbeb;
                padding:11px 12px;
                color:#92400e;
                font-size:11px;
                line-height:1.45
            }
            .msm-actions{
                display:flex;
                justify-content:flex-end;
                gap:9px;
                padding:14px 24px 20px;
                border-top:1px solid #e2e8f0
            }
            .msm-actions button{
                min-height:42px;
                border-radius:9px;
                padding:0 16px;
                font-size:11px;
                font-weight:800;
                cursor:pointer
            }
            .msm-cancel{
                border:1px solid #cbd5e1;
                background:#fff;
                color:#475569
            }
            .msm-primary{
                border:1px solid #2563eb;
                background:#2563eb;
                color:#fff
            }
            .msm-danger{
                border:1px solid #dc2626;
                background:#dc2626;
                color:#fff
            }
            .msm-inline-structure-actions{
                display:inline-flex;
                flex-wrap:nowrap;
                align-items:center;
                justify-content:flex-end;
                gap:4px;
                flex:0 0 auto;
                white-space:nowrap
            }
            .msm-inline-structure-actions.msm-is-collapsible{
                position:relative;
                display:inline-flex !important;
                width:26px !important;
                min-width:26px !important;
                max-width:26px !important;
                justify-content:center !important;
                vertical-align:middle;
                overflow:visible;
                font-size:0
            }
            .msm-inline-collapse-toggle{
                display:inline-flex;
                align-items:center;
                justify-content:center;
                width:26px;
                height:26px;
                padding:0;
                border:1px solid #cbd5e1;
                border-radius:7px;
                background:#f8fafc;
                color:#334155;
                font-size:12px;
                cursor:pointer;
                transition:background .15s ease,border-color .15s ease
            }
            .msm-inline-collapse-toggle:hover,
            .msm-is-collapsible.is-open .msm-inline-collapse-toggle{
                border-color:#93c5fd;
                background:#eff6ff;
                color:#1d4ed8
            }
            .msm-inline-collapse-toggle:focus-visible{
                outline:2px solid #2563eb;
                outline-offset:2px
            }
            .msm-inline-collapse-menu{
                display:none;
                position:absolute;
                z-index:70;
                top:calc(100% + 4px);
                right:0;
                align-items:center;
                gap:4px;
                padding:5px;
                border:1px solid #cbd5e1;
                border-radius:9px;
                background:#fff;
                box-shadow:0 8px 22px rgba(15,23,42,.16);
                max-width:calc(100vw - 12px);
                overflow-x:auto;
                white-space:nowrap;
                font-size:10px
            }
            .msm-is-collapsible.is-open .msm-inline-collapse-menu{
                display:inline-flex
            }
            .msm-inline-collapse-menu .msm-inline-task-button.is-compact{
                width:auto;
                min-width:26px;
                flex:0 0 auto;
                padding:0 8px
            }
            .msm-inline-icon-button{
                width:26px;
                height:26px;
                display:inline-flex;
                align-items:center;
                justify-content:center;
                border:1px solid #cbd5e1;
                border-radius:7px;
                background:#fff;
                color:#334155;
                font-size:10px;
                cursor:pointer;
                transition:.15s ease
            }
            .msm-inline-icon-button:hover{
                border-color:#93c5fd;
                background:#eff6ff;
                color:#1d4ed8
            }
            .msm-inline-icon-button.is-danger{
                border-color:#fecaca;
                background:#fff7f7;
                color:#dc2626
            }
            .msm-inline-icon-button.is-danger:hover{
                border-color:#fca5a5;
                background:#fef2f2;
                color:#b91c1c
            }
            .msm-inline-task-button{
                min-height:26px;
                display:inline-flex;
                align-items:center;
                justify-content:center;
                gap:5px;
                border:1px solid #a7f3d0;
                border-radius:7px;
                background:#ecfdf5;
                padding:0 8px;
                color:#047857;
                font-size:8px;
                font-weight:800;
                cursor:pointer;
                transition:.15s ease
            }
            .msm-inline-task-button:hover{
                border-color:#6ee7b7;
                background:#d1fae5
            }
            .msm-inline-task-button.is-compact{
                width:26px;
                height:26px;
                min-height:26px;
                flex:0 0 26px;
                padding:0
            }
            .msm-auto-inline-host{
                display:inline-flex;
                align-items:center;
                justify-content:flex-end;
                margin-left:6px;
                vertical-align:middle
            }
            .msm-auto-inline-host.msm-auto-article{
                display:flex;
                width:100%;
                justify-content:center;
                margin:6px 0 0
            }
            .msm-auto-inline-host:not(.msm-auto-article){
                float:right
            }
            .msm-auto-decorated-cell::after{
                content:'';
                display:block;
                clear:both
            }
            @media(max-width:560px){
                .msm-type-grid{
                    grid-template-columns:1fr
                }
                .msm-actions{
                    flex-direction:column-reverse
                }
                .msm-actions button{
                    width:100%
                }
            }
        `;

        document.head.appendChild(style);
        setupInlineActionDisclosures();
    }

    // The same disclosure behavior covers manager-rendered controls and
    // plans (such as IT Daily) that render their own action buttons.
    function enhanceInlineActionGroups(root) {
        if (!root) return;

        const groups = [];
        if (root.matches?.('.msm-inline-structure-actions')) {
            groups.push(root);
        }
        root.querySelectorAll?.('.msm-inline-structure-actions')
            .forEach(group => groups.push(group));

        groups.forEach(group => {
            if (group.dataset.msmCollapseReady === '1') return;

            const buttons = Array.from(group.children)
                .filter(child => child.tagName === 'BUTTON');

            if (!buttons.length) return;

            // IT Daily renders some controls directly instead of calling
            // the manager's renderers. Keep their existing onclick handlers
            // while applying the same display labels across every plan.
            const displayLabels = {
                'Add article': 'Articles',
                'Add general component': 'General',
                'Add specific component': 'Specific'
            };
            buttons.forEach(button => {
                // The IT Daily Specific column still has a legacy hard-coded
                // "Add task" button. Adapt only that exact handler so this
                // button adds a Specific sibling without editing Daily.
                if (
                    button.title === 'Add task to this specific component' &&
                    button.getAttribute('onclick')?.includes(
                        "openQuickTaskDialog('it_daily'"
                    )
                ) {
                    const match = button.getAttribute('onclick').match(
                        /articleIndex:(-?\d+),componentIndex:(-?\d+)/
                    );
                    if (match) {
                        button.setAttribute(
                            'onclick',
                            `maintenanceStructureManager.openQuickAddDialog('it_daily','specific',{articleIndex:${match[1]},componentIndex:${match[2]}})`
                        );
                        button.title = 'Add specific component';
                    }
                }

                const label = displayLabels[button.title];
                if (label && button.querySelector('.fa-plus')) {
                    button.innerHTML =
                        `<i class="fa-solid fa-plus" aria-hidden="true"></i> ${label}`;
                }
            });

            group.dataset.msmCollapseReady = '1';
            group.classList.add('msm-is-collapsible');

            const menu = document.createElement('span');
            menu.className = 'msm-inline-collapse-menu';
            menu.id = `msm-inline-collapse-menu-${++inlineCollapseMenuSequence}`;
            menu.setAttribute('role', 'group');
            menu.setAttribute('aria-label', 'Maintenance row actions');

            buttons.forEach(button => menu.appendChild(button));

            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'msm-inline-collapse-toggle';
            toggle.title = 'Show maintenance actions';
            toggle.setAttribute('aria-label', 'Show maintenance actions');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-controls', menu.id);
            toggle.innerHTML = '<i class="fa-solid fa-ellipsis" aria-hidden="true"></i>';

            group.prepend(toggle);
            group.appendChild(menu);
        });
    }

    function closeInlineActionDisclosures(except = null) {
        document.querySelectorAll(
            '.msm-inline-structure-actions.is-open'
        ).forEach(group => {
            if (group === except) return;
            group.classList.remove('is-open');
            const toggle = group.querySelector(
                '.msm-inline-collapse-toggle'
            );
            if (!toggle) return;
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-label', 'Show maintenance actions');
            toggle.title = 'Show maintenance actions';
        });
    }

    function positionInlineCollapseMenu(group) {
        const menu = group.querySelector('.msm-inline-collapse-menu');
        if (!menu) return;

        menu.style.transform = '';

        let leftLimit = 4;
        let rightLimit = window.innerWidth - 4;

        // A scrollable maintenance table can clip a menu at the Articles
        // column even when the browser viewport has plenty of room.
        for (
            let parent = group.parentElement;
            parent && parent !== document.body;
            parent = parent.parentElement
        ) {
            const style = window.getComputedStyle(parent);
            if (!/(auto|scroll|hidden|clip)/.test(
                `${style.overflowX} ${style.overflowY}`
            )) {
                continue;
            }

            const bounds = parent.getBoundingClientRect();
            leftLimit = Math.max(leftLimit, bounds.left + 4);
            rightLimit = Math.min(rightLimit, bounds.right - 4);
        }

        if (rightLimit <= leftLimit) return;

        menu.style.maxWidth = `${rightLimit - leftLimit}px`;
        const bounds = menu.getBoundingClientRect();
        const offset = bounds.left < leftLimit
            ? leftLimit - bounds.left
            : (
                bounds.right > rightLimit
                    ? rightLimit - bounds.right
                    : 0
            );

        if (offset) {
            menu.style.transform = `translateX(${offset}px)`;
        }
    }

    function onInlineCollapseClick(event) {
        const toggle = event.target.closest?.(
            '.msm-inline-collapse-toggle'
        );

        if (toggle) {
            event.preventDefault();
            event.stopPropagation();

            const group = toggle.closest(
                '.msm-inline-structure-actions'
            );
            if (!group) return;

            const opening = !group.classList.contains('is-open');
            closeInlineActionDisclosures();
            if (opening) {
                group.classList.add('is-open');
                toggle.setAttribute('aria-expanded', 'true');
                toggle.setAttribute('aria-label', 'Hide maintenance actions');
                toggle.title = 'Hide maintenance actions';
                positionInlineCollapseMenu(group);
            }
            return;
        }

        // Keep the action button visible until its existing onclick handler
        // has finished opening the edit/add/delete workflow.
        if (event.target.closest?.('.msm-inline-collapse-menu')) {
            window.setTimeout(closeInlineActionDisclosures, 0);
            return;
        }

        closeInlineActionDisclosures();
    }

    function onInlineCollapseKeydown(event) {
        if (event.key !== 'Escape') return;

        const opened = document.querySelector(
            '.msm-inline-structure-actions.is-open'
        );
        if (!opened) return;

        const toggle = opened.querySelector(
            '.msm-inline-collapse-toggle'
        );
        closeInlineActionDisclosures();
        toggle?.focus();
        event.preventDefault();
    }

    function setupInlineActionDisclosures() {
        if (!document.body) {
            document.addEventListener(
                'DOMContentLoaded',
                setupInlineActionDisclosures,
                { once: true }
            );
            return;
        }

        if (!inlineCollapseEventsBound) {
            document.addEventListener(
                'click',
                onInlineCollapseClick,
                true
            );
            document.addEventListener(
                'keydown',
                onInlineCollapseKeydown
            );
            inlineCollapseEventsBound = true;
        }

        if (inlineCollapseObserver) return;

        enhanceInlineActionGroups(document.body);

        if (typeof MutationObserver !== 'function') return;

        inlineCollapseObserver = new MutationObserver(mutations => {
            mutations.forEach(mutation => {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === 1) {
                        enhanceInlineActionGroups(node);
                    }
                });
            });
        });
        inlineCollapseObserver.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    function createBaseDialog(
        id,
        title,
        description,
        submitLabel,
        danger = false
    ) {
        ensureStyle();

        const dialog =
            document.createElement('dialog');

        dialog.id = id;
        dialog.className = 'msm-dialog';

        dialog.innerHTML = `
            <form method="dialog"
                  class="msm-panel">
                <div class="msm-header">
                    <div>
                        <p class="msm-eyebrow">
                            MAINTENANCE STRUCTURE
                        </p>
                        <h3>${escapeHtml(title)}</h3>
                        <p>${escapeHtml(description)}</p>
                    </div>
                    <button type="button"
                            class="msm-close"
                            data-msm-close
                            aria-label="Close">×</button>
                </div>

                <div class="msm-body">
                    <div class="msm-field">
                        <span>What do you want to ${danger ? 'delete' : 'add'}?</span>
                        <div class="msm-type-grid">
                            <button type="button"
                                    class="msm-type-button"
                                    data-msm-type="article">
                                <i class="fa-solid fa-layer-group"></i>
                                <span>Article</span>
                            </button>
                            <button type="button"
                                    class="msm-type-button"
                                    data-msm-type="general">
                                <i class="fa-solid fa-folder-tree"></i>
                                <span>General Component</span>
                            </button>
                            <button type="button"
                                    class="msm-type-button"
                                    data-msm-type="specific">
                                <i class="fa-solid fa-diagram-project"></i>
                                <span>Specific Component</span>
                            </button>
                            <button type="button"
                                    class="msm-type-button is-selected"
                                    data-msm-type="task">
                                <i class="fa-solid fa-list-check"></i>
                                <span>Task</span>
                            </button>
                        </div>
                    </div>

                    <label class="msm-field"
                           data-msm-wrap="article">
                        <span>Article</span>
                        <select data-msm-field="article"></select>
                    </label>

                    <label class="msm-field"
                           data-msm-wrap="general">
                        <span>General Component</span>
                        <select data-msm-field="general"></select>
                    </label>

                    <label class="msm-field"
                           data-msm-wrap="specific">
                        <span>Specific Component</span>
                        <select data-msm-field="specific"></select>
                    </label>

                    <label class="msm-field"
                           data-msm-wrap="task">
                        <span>Task</span>
                        <select data-msm-field="task"></select>
                    </label>

                    ${
                        danger
                            ? `
                                <div class="msm-warning">
                                    <i class="fa-solid fa-triangle-exclamation"></i>
                                    <span>
                                        Delete uses soft-delete by default so existing
                                        index-based row keys remain stable.
                                    </span>
                                </div>
                            `
                            : `
                                <label class="msm-field"
                                       data-msm-wrap="new-value">
                                    <span data-msm-value-label>New Task</span>
                                    <textarea data-msm-field="value"
                                              maxlength="500"
                                              placeholder="Enter maintenance task"></textarea>
                                </label>
                            `
                    }

                    <p class="msm-helper"
                       data-msm-message
                       aria-live="polite"></p>
                </div>

                <div class="msm-actions">
                    <button type="button"
                            class="msm-cancel"
                            data-msm-close>
                        Cancel
                    </button>
                    <button type="submit"
                            class="${danger ? 'msm-danger' : 'msm-primary'}">
                        ${danger ? '<i class="fa-solid fa-trash"></i>' : '<i class="fa-solid fa-plus"></i>'}
                        ${escapeHtml(submitLabel)}
                    </button>
                </div>
            </form>
        `;

        document.body.appendChild(dialog);

        dialog.querySelectorAll(
            '[data-msm-close]'
        ).forEach(button => {
            button.addEventListener(
                'click',
                () => {
                    if (dialog.open) {
                        dialog.close();
                    }
                }
            );
        });

        dialog.addEventListener(
            'cancel',
            event => {
                event.preventDefault();
                dialog.close();
            }
        );

        return dialog;
    }

    function bindHierarchyDialog(
        dialog,
        planId,
        options = {}
    ) {
        const config =
            getConfig(planId);

        if (!config) {
            return null;
        }

        const isDelete =
            options.isDelete === true;

        const form =
            dialog.querySelector('form');

        const articleSelect =
            dialog.querySelector(
                '[data-msm-field="article"]'
            );

        const generalSelect =
            dialog.querySelector(
                '[data-msm-field="general"]'
            );

        const specificSelect =
            dialog.querySelector(
                '[data-msm-field="specific"]'
            );

        const taskSelect =
            dialog.querySelector(
                '[data-msm-field="task"]'
            );

        const valueInput =
            dialog.querySelector(
                '[data-msm-field="value"]'
            );

        const valueLabel =
            dialog.querySelector(
                '[data-msm-value-label]'
            );

        const message =
            dialog.querySelector(
                '[data-msm-message]'
            );

        const typeButtons =
            Array.from(
                dialog.querySelectorAll(
                    '[data-msm-type]'
                )
            );

        const supportedTypes =
            Array.isArray(config.supportedTypes) &&
            config.supportedTypes.length
                ? config.supportedTypes
                : [
                    'article',
                    'general',
                    'specific',
                    'task'
                ];

        const hierarchyLevels =
            Array.isArray(config.hierarchyLevels) &&
            config.hierarchyLevels.length
                ? config.hierarchyLevels
                : [
                    'article',
                    'general',
                    'specific',
                    'task'
                ];

        const taskParentType =
            resolveTaskParentType(config);

        typeButtons.forEach(button => {
            const buttonType =
                String(
                    button.dataset.msmType ||
                    ''
                ).trim().toLowerCase();

            button.style.display =
                supportedTypes.includes(buttonType)
                    ? ''
                    : 'none';
        });

        const articleWrap =
            dialog.querySelector(
                '[data-msm-wrap="article"]'
            );

        const generalWrap =
            dialog.querySelector(
                '[data-msm-wrap="general"]'
            );

        const specificWrap =
            dialog.querySelector(
                '[data-msm-wrap="specific"]'
            );

        const taskWrap =
            dialog.querySelector(
                '[data-msm-wrap="task"]'
            );

        const valueWrap =
            dialog.querySelector(
                '[data-msm-wrap="new-value"]'
            );

        let selectedType =
            supportedTypes.includes('task')
                ? 'task'
                : supportedTypes[0];

        function optionHtml(
            items,
            valueKey,
            labelKey = 'label'
        ) {
            return (Array.isArray(items) ? items : [])
                .map(item => `
                    <option value="${item[valueKey]}">
                        ${escapeHtml(
                            item[labelKey] || '(Blank)'
                        )}
                    </option>
                `)
                .join('');
        }

        function getHierarchyNow() {
            return getHierarchy(planId);
        }

        function getSelectedArticleNode() {
            return getHierarchyNow()
                .find(
                    node =>
                        node.articleIndex ===
                        Number(articleSelect.value)
                ) || null;
        }

        function getSelectedComponentNode() {
            return getSelectedArticleNode()
                ?.components
                ?.find(
                    node =>
                        node.componentIndex ===
                        Number(generalSelect.value)
                ) || null;
        }

        function getSelectedSpecificNode() {
            return getSelectedComponentNode()
                ?.specifics
                ?.find(
                    node =>
                        node.specificIndex ===
                        Number(specificSelect.value)
                ) || null;
        }

        function getTaskItems() {
            if (taskParentType === 'specific') {
                return getSelectedSpecificNode()
                    ?.tasks || [];
            }

            if (taskParentType === 'general') {
                return getSelectedComponentNode()
                    ?.tasks || [];
            }

            return getSelectedArticleNode()
                ?.tasks || [];
        }

        function refreshTasks() {
            taskSelect.innerHTML =
                optionHtml(
                    getTaskItems(),
                    'taskIndex'
                );
        }

        function refreshSpecifics() {
            const items =
                hierarchyLevels.includes('specific')
                    ? (
                        getSelectedComponentNode()
                            ?.specifics || []
                    )
                    : [];

            specificSelect.innerHTML =
                optionHtml(
                    items,
                    'specificIndex'
                );

            refreshTasks();
        }

        function refreshComponents() {
            const items =
                hierarchyLevels.includes('general')
                    ? (
                        getSelectedArticleNode()
                            ?.components || []
                    )
                    : [];

            generalSelect.innerHTML =
                optionHtml(
                    items,
                    'componentIndex'
                );

            refreshSpecifics();
        }

        function refreshArticles() {
            const items =
                getHierarchyNow();

            articleSelect.innerHTML =
                optionHtml(
                    items,
                    'articleIndex'
                );

            refreshComponents();
        }

        function needsArticleSelector(type) {
            if (!hierarchyLevels.includes('article')) {
                return false;
            }

            if (type === 'article') {
                return isDelete;
            }

            return [
                'general',
                'specific',
                'task'
            ].includes(type);
        }

        function needsGeneralSelector(type) {
            if (!hierarchyLevels.includes('general')) {
                return false;
            }

            if (type === 'general') {
                return isDelete;
            }

            if (type === 'specific') {
                return true;
            }

            return (
                type === 'task' &&
                ['general', 'specific']
                    .includes(taskParentType)
            );
        }

        function needsSpecificSelector(type) {
            if (!hierarchyLevels.includes('specific')) {
                return false;
            }

            if (type === 'specific') {
                return isDelete;
            }

            return (
                type === 'task' &&
                taskParentType === 'specific'
            );
        }

        function updateTypeUi() {
            const type =
                selectedType;

            articleWrap.style.display =
                needsArticleSelector(type)
                    ? ''
                    : 'none';

            generalWrap.style.display =
                needsGeneralSelector(type)
                    ? ''
                    : 'none';

            specificWrap.style.display =
                needsSpecificSelector(type)
                    ? ''
                    : 'none';

            taskWrap.style.display =
                isDelete &&
                type === 'task'
                    ? ''
                    : 'none';

            if (valueWrap) {
                valueWrap.style.display =
                    isDelete
                        ? 'none'
                        : '';
            }

            if (
                !isDelete &&
                valueLabel &&
                valueInput
            ) {
                const labels = {
                    article:
                        'New Article Name',
                    general:
                        'New General Component Name',
                    specific:
                        'New Specific Component Name',
                    task:
                        'New Task'
                };

                const placeholders = {
                    article:
                        'Enter article name',
                    general:
                        'Enter general component name',
                    specific:
                        'Enter specific component name',
                    task:
                        'Enter maintenance task'
                };

                valueLabel.textContent =
                    labels[type];

                valueInput.placeholder =
                    placeholders[type];
            }

            typeButtons.forEach(button => {
                const selected =
                    button.dataset.msmType ===
                    type;

                button.classList.toggle(
                    'is-selected',
                    selected
                );

                button.setAttribute(
                    'aria-pressed',
                    selected
                        ? 'true'
                        : 'false'
                );
            });

            message.classList.remove(
                'is-error'
            );

            if (isDelete) {
                message.textContent =
                    'Select the exact item you want to hide from this maintenance plan. Soft-delete preserves historical references.';
            } else if (type === 'article') {
                message.textContent =
                    'The new Article will be appended as a top-level maintenance section.';
            } else if (type === 'general') {
                message.textContent =
                    'Select the parent Article for the new General Component.';
            } else if (type === 'specific') {
                message.textContent =
                    'Select the parent Article and General Component.';
            } else if (taskParentType === 'specific') {
                message.textContent =
                    'Select the Article, General Component, and Specific Component.';
            } else if (taskParentType === 'general') {
                message.textContent =
                    'Select the Article and General Component for the new Task.';
            } else {
                message.textContent =
                    'Select the parent Article for the new Task.';
            }
        }

        function selectType(type) {
            const normalizedType =
                String(type || '')
                    .trim()
                    .toLowerCase();

            selectedType =
                supportedTypes.includes(
                    normalizedType
                )
                    ? normalizedType
                    : (
                        supportedTypes.includes('task')
                            ? 'task'
                            : supportedTypes[0]
                    );

            updateTypeUi();
        }

        typeButtons.forEach(button => {
            button.addEventListener(
                'click',
                () => {
                    selectType(
                        String(
                            button.dataset.msmType ||
                            ''
                        )
                    );
                }
            );
        });

        articleSelect.addEventListener(
            'change',
            refreshComponents
        );

        generalSelect.addEventListener(
            'change',
            refreshSpecifics
        );

        specificSelect.addEventListener(
            'change',
            refreshTasks
        );

        form.addEventListener(
            'submit',
            async event => {
                event.preventDefault();

                message.classList.remove(
                    'is-error'
                );

                const input = {
                    type:
                        selectedType,
                    articleIndex:
                        Number(
                            articleSelect.value
                        ),
                    componentIndex:
                        Number(
                            generalSelect.value
                        ),
                    specificIndex:
                        Number(
                            specificSelect.value
                        ),
                    taskIndex:
                        Number(
                            taskSelect.value
                        ),
                    label:
                        String(
                            valueInput?.value ||
                            ''
                        ).trim()
                };

                const result =
                    isDelete
                        ? await deleteItem(
                            planId,
                            input
                        )
                        : await addItem(
                            planId,
                            input
                        );

                if (!result?.success) {
                    message.classList.add(
                        'is-error'
                    );

                    message.textContent =
                        result?.error ||
                        'Unable to update maintenance structure.';

                    return;
                }

                dialog.close();
            }
        );

        dialog._msmRefresh = () => {
            refreshArticles();

            if (valueInput) {
                valueInput.value = '';
            }

            selectType(
                supportedTypes.includes('task')
                    ? 'task'
                    : supportedTypes[0]
            );
        };

        dialog._msmRefresh();

        return dialog;
    }


    function closeEditDialog() {
        if (editDialog?.open) {
            editDialog.close();
        }
    }

    function closeQuickTaskDialog() {
        if (quickTaskDialog?.open) {
            quickTaskDialog.close();
        }
    }

    function openEditDialog(planId, input = {}) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) return false;
        if (!canManage(id)) return false;

        const config =
            getConfig(id);

        if (!config) return false;

        const target =
            resolveItemByType(
                config,
                input
            );

        if (!target || isDeleted(target)) {
            return false;
        }

        const type =
            String(input.type || '')
                .trim()
                .toLowerCase();

        const currentLabel = {
            article:
                config.adapter.getArticleLabel(target),
            general:
                config.adapter.getComponentLabel(target),
            specific:
                config.adapter.getSpecificLabel(target),
            task:
                config.adapter.getTaskLabel(target)
        }[type] || '';

        if (editDialog) {
            editDialog.remove();
            editDialog = null;
        }

        editDialog =
            createBaseDialog(
                'maintenance-structure-manager-edit-dialog',
                type === 'task'
                    ? 'Edit Maintenance Task'
                    : 'Edit Maintenance Item',
                'Update the selected maintenance item. Its stable ID and historical references will be preserved.',
                'Save Changes',
                false
            );

        const typeGrid =
            editDialog.querySelector(
                '.msm-type-grid'
            );

        if (typeGrid) {
            typeGrid.style.display = 'none';
        }

        const articleWrap =
            editDialog.querySelector(
                '[data-msm-wrap="article"]'
            );
        const generalWrap =
            editDialog.querySelector(
                '[data-msm-wrap="general"]'
            );
        const specificWrap =
            editDialog.querySelector(
                '[data-msm-wrap="specific"]'
            );
        const taskWrap =
            editDialog.querySelector(
                '[data-msm-wrap="task"]'
            );

        [articleWrap, generalWrap, specificWrap, taskWrap]
            .forEach(node => {
                if (node) {
                    node.style.display = 'none';
                }
            });

        const valueLabel =
            editDialog.querySelector(
                '[data-msm-value-label]'
            );
        const valueInput =
            editDialog.querySelector(
                '[data-msm-field="value"]'
            );
        const message =
            editDialog.querySelector(
                '[data-msm-message]'
            );

        if (valueLabel) {
            valueLabel.textContent =
                type === 'task'
                    ? 'Task'
                    : (
                        type === 'general'
                            ? 'Component Name'
                            : (
                                type === 'specific'
                                    ? 'Specific Component Name'
                                    : 'Article Name'
                            )
                    );
        }

        if (valueInput) {
            valueInput.value = currentLabel;
            valueInput.placeholder =
                'Enter updated maintenance item';
        }

        if (message) {
            message.textContent =
                'Only the label will change. Stable IDs and monitoring history remain connected.';
        }

        const form =
            editDialog.querySelector('form');

        form.addEventListener(
            'submit',
            async event => {
                event.preventDefault();

                const result =
                    await editItem(
                        id,
                        {
                            ...input,
                            type,
                            label:
                                String(
                                    valueInput?.value ||
                                    ''
                                ).trim()
                        }
                    );

                if (!result?.success) {
                    message?.classList.add(
                        'is-error'
                    );
                    if (message) {
                        message.textContent =
                            result?.error ||
                            'Unable to update maintenance item.';
                    }
                    return;
                }

                editDialog.close();
            }
        );

        editDialog.showModal();

        window.requestAnimationFrame(() => {
            valueInput?.focus();
            valueInput?.select();
        });

        return true;
    }


    function openQuickAddDialog(
        planId,
        type,
        input = {}
    ) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) return false;
        if (!canManage(id)) return false;

        const config =
            getConfig(id);

        if (!config) return false;

        const normalizedType =
            String(type || '')
                .trim()
                .toLowerCase();

        if (
            !['article', 'general', 'specific']
                .includes(normalizedType)
        ) {
            return false;
        }

        if (
            !config.supportedTypes
                .includes(normalizedType)
        ) {
            return false;
        }

        let parentLabel = '';
        let title = '';
        let description = '';
        let valueLabelText = '';
        let placeholder = '';

        if (normalizedType === 'article') {
            title = 'Add Article';
            description = 'Add another Article to this maintenance plan.';
            valueLabelText = 'New Article';
            placeholder = 'Enter article name';
        } else if (normalizedType === 'general') {
            const article =
                findArticle(
                    config,
                    input.articleIndex
                );

            if (!article || isDeleted(article)) {
                return false;
            }

            parentLabel =
                config.adapter
                    .getArticleLabel(article);

            title =
                'Add General Component';

            description =
                `Add a new General Component under ${parentLabel || 'the selected Article'}.`;

            valueLabelText =
                'New General Component';

            placeholder =
                'Enter general component name';
        } else {
            const component =
                findComponent(
                    config,
                    input.articleIndex,
                    input.componentIndex
                );

            if (!component || isDeleted(component)) {
                return false;
            }

            parentLabel =
                config.adapter
                    .getComponentLabel(component);

            title =
                'Add Specific Component';

            description =
                `Add a new Specific Component under ${parentLabel || 'the selected General Component'}.`;

            valueLabelText =
                'New Specific Component';

            placeholder =
                'Enter specific component name';
        }

        if (quickAddDialog) {
            quickAddDialog.remove();
            quickAddDialog = null;
        }

        quickAddDialog =
            createBaseDialog(
                'maintenance-structure-manager-quick-add-dialog',
                title,
                description,
                {
                    article: 'Add Article',
                    general: 'Add General',
                    specific: 'Add Specific'
                }[normalizedType],
                false
            );

        const typeGrid =
            quickAddDialog.querySelector(
                '.msm-type-grid'
            );

        if (typeGrid) {
            typeGrid.style.display = 'none';
        }

        [
            '[data-msm-wrap="article"]',
            '[data-msm-wrap="general"]',
            '[data-msm-wrap="specific"]',
            '[data-msm-wrap="task"]'
        ].forEach(selector => {
            const node =
                quickAddDialog
                    .querySelector(selector);

            if (node) {
                node.style.display = 'none';
            }
        });

        const valueLabel =
            quickAddDialog.querySelector(
                '[data-msm-value-label]'
            );

        const valueInput =
            quickAddDialog.querySelector(
                '[data-msm-field="value"]'
            );

        const message =
            quickAddDialog.querySelector(
                '[data-msm-message]'
            );

        if (valueLabel) {
            valueLabel.textContent =
                valueLabelText;
        }

        if (valueInput) {
            valueInput.value = '';
            valueInput.placeholder =
                placeholder;
        }

        if (message) {
            message.textContent =
                normalizedType === 'article'
                    ? 'This Article will be added at the top level.'
                    : `Parent: ${parentLabel}`;
        }

        const form =
            quickAddDialog
                .querySelector('form');

        form.addEventListener(
            'submit',
            async event => {
                event.preventDefault();

                const result =
                    await addItem(
                        id,
                        {
                            ...input,
                            type:
                                normalizedType,
                            label:
                                String(
                                    valueInput?.value ||
                                    ''
                                ).trim()
                        }
                    );

                if (!result?.success) {
                    message?.classList
                        .add('is-error');

                    if (message) {
                        message.textContent =
                            result?.error ||
                            'Unable to add maintenance item.';
                    }

                    return;
                }

                quickAddDialog.close();
            }
        );

        quickAddDialog.showModal();

        window.requestAnimationFrame(
            () => {
                valueInput?.focus();
            }
        );

        return true;
    }

    function openQuickTaskDialog(
        planId,
        input = {}
    ) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) return false;
        if (!canManage(id)) return false;

        const config =
            getConfig(id);

        if (!config) return false;

        const taskParent =
            getTaskParentForConfig(
                config,
                input
            );

        if (
            !taskParent?.item ||
            isDeleted(taskParent.item)
        ) {
            return false;
        }

        const parentLabel = {
            article:
                config.adapter.getArticleLabel(
                    taskParent.item
                ),
            general:
                config.adapter.getComponentLabel(
                    taskParent.item
                ),
            specific:
                config.adapter.getSpecificLabel(
                    taskParent.item
                )
        }[taskParent.type] || '';

        if (quickTaskDialog) {
            quickTaskDialog.remove();
            quickTaskDialog = null;
        }

        quickTaskDialog =
            createBaseDialog(
                'maintenance-structure-manager-quick-task-dialog',
                'Add Maintenance Task',
                `Add a new task under ${parentLabel || 'the selected component'}.`,
                'Add Task',
                false
            );

        const typeGrid =
            quickTaskDialog.querySelector(
                '.msm-type-grid'
            );

        if (typeGrid) {
            typeGrid.style.display = 'none';
        }

        [
            '[data-msm-wrap="article"]',
            '[data-msm-wrap="general"]',
            '[data-msm-wrap="specific"]',
            '[data-msm-wrap="task"]'
        ].forEach(selector => {
            const node =
                quickTaskDialog.querySelector(
                    selector
                );
            if (node) {
                node.style.display = 'none';
            }
        });

        const valueLabel =
            quickTaskDialog.querySelector(
                '[data-msm-value-label]'
            );
        const valueInput =
            quickTaskDialog.querySelector(
                '[data-msm-field="value"]'
            );
        const message =
            quickTaskDialog.querySelector(
                '[data-msm-message]'
            );

        if (valueLabel) {
            valueLabel.textContent =
                'New Task';
        }

        if (valueInput) {
            valueInput.value = '';
            valueInput.placeholder =
                'Enter maintenance task';
        }

        if (message) {
            message.textContent =
                `${taskParent.type === 'general' ? 'Component' : 'Parent'}: ${parentLabel}`;
        }

        const form =
            quickTaskDialog.querySelector('form');

        form.addEventListener(
            'submit',
            async event => {
                event.preventDefault();

                const result =
                    await addItem(
                        id,
                        {
                            ...input,
                            type: 'task',
                            label:
                                String(
                                    valueInput?.value ||
                                    ''
                                ).trim()
                        }
                    );

                if (!result?.success) {
                    message?.classList.add(
                        'is-error'
                    );
                    if (message) {
                        message.textContent =
                            result?.error ||
                            'Unable to add maintenance task.';
                    }
                    return;
                }

                quickTaskDialog.close();
            }
        );

        quickTaskDialog.showModal();

        window.requestAnimationFrame(() => {
            valueInput?.focus();
        });

        return true;
    }

    async function deleteInlineItem(
        planId,
        input = {}
    ) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) {
            return {
                success: false,
                error: 'Maintenance plan is not registered.'
            };
        }

        if (!canManage(id)) {
            return {
                success: false,
                error: 'You are not authorized to manage maintenance structure.'
            };
        }

        const config =
            getConfig(id);

        const target =
            resolveItemByType(
                config,
                input
            );

        if (!target) {
            return {
                success: false,
                error: 'Maintenance item was not found.'
            };
        }

        const type =
            String(input.type || '')
                .trim()
                .toLowerCase();

        const label = {
            article:
                config.adapter.getArticleLabel(target),
            general:
                config.adapter.getComponentLabel(target),
            specific:
                config.adapter.getSpecificLabel(target),
            task:
                config.adapter.getTaskLabel(target)
        }[type] || 'this item';

        const confirmed =
            window.confirm(
                `Remove ${type === 'task' ? 'this task' : 'this maintenance item'}?\n\n${label}\n\nThis uses soft-delete so historical monitoring records remain recoverable.`
            );

        if (!confirmed) {
            return {
                success: false,
                cancelled: true
            };
        }

        return deleteItem(
            id,
            input
        );
    }


    function renderInlineArticleActions(
        planId,
        input = {},
        options = {}
    ) {
        ensureStyle();
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!canManage(id)) {
            return '';
        }

        const config = getConfig(id);
        const articleIndex =
            Number(input.articleIndex);

        const taskParentType =
            config
                ? resolveTaskParentType(config)
                : 'specific';

        const compact =
            options.compact === true;

        const showAddArticle =
            options.showAddArticle !== false &&
            !!config?.supportedTypes?.includes('article');

        const showAddTask =
            options.showAddTask === true ||
            (
                taskParentType === 'article' &&
                !!config?.supportedTypes?.includes('task')
            );

        const plusButtonClass =
            compact
                ? 'msm-inline-task-button is-compact'
                : 'msm-inline-task-button';

        return `
            <span class="msm-inline-structure-actions no-print">
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit article"
                        onclick="maintenanceStructureManager.openEditDialog('${escapeHtml(id)}',{type:'article',articleIndex:${articleIndex}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
                ${showAddArticle ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add article"
                            onclick="maintenanceStructureManager.openQuickAddDialog('${escapeHtml(id)}','article',{})">
                        <i class="fa-solid fa-plus"></i>
                        Articles
                    </button>
                ` : ''}
                ${showAddTask ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add task"
                            onclick="maintenanceStructureManager.openQuickTaskDialog('${escapeHtml(id)}',{articleIndex:${articleIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        ${compact ? '' : 'Task'}
                    </button>
                ` : ''}
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete article"
                        onclick="maintenanceStructureManager.deleteInlineItem('${escapeHtml(id)}',{type:'article',articleIndex:${articleIndex}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </span>
        `;
    }

    function renderInlineComponentActions(
        planId,
        input = {},
        options = {}
    ) {
        ensureStyle();
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!canManage(id)) {
            return '';
        }

        const config = getConfig(id);
        const articleIndex =
            Number(input.articleIndex);
        const componentIndex =
            Number(input.componentIndex);

        const compact =
            options.compact === true;

        const taskParentType =
            config
                ? resolveTaskParentType(config)
                : 'specific';

        const showAddTask =
            options.showAddTask !== undefined
                ? options.showAddTask === true
                : taskParentType === 'general';

        const showAddGeneral =
            options.showAddGeneral !== false &&
            !!config?.supportedTypes?.includes('general');

        const plusButtonClass =
            compact
                ? 'msm-inline-task-button is-compact'
                : 'msm-inline-task-button';

        return `
            <span class="msm-inline-structure-actions no-print">
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit component"
                        onclick="maintenanceStructureManager.openEditDialog('${escapeHtml(id)}',{type:'general',articleIndex:${articleIndex},componentIndex:${componentIndex}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
                ${showAddGeneral ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add general component"
                            onclick="maintenanceStructureManager.openQuickAddDialog('${escapeHtml(id)}','general',{articleIndex:${articleIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        General
                    </button>
                ` : ''}
                ${showAddTask ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add task to this component"
                            onclick="maintenanceStructureManager.openQuickTaskDialog('${escapeHtml(id)}',{articleIndex:${articleIndex},componentIndex:${componentIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        ${compact ? '' : 'Task'}
                    </button>
                ` : ''}
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete component"
                        onclick="maintenanceStructureManager.deleteInlineItem('${escapeHtml(id)}',{type:'general',articleIndex:${articleIndex},componentIndex:${componentIndex}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </span>
        `;
    }

    function renderInlineSpecificActions(
        planId,
        input = {},
        options = {}
    ) {
        ensureStyle();
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!canManage(id)) {
            return '';
        }

        const config = getConfig(id);
        const articleIndex =
            Number(input.articleIndex);
        const componentIndex =
            Number(input.componentIndex);
        const specificIndex =
            Number(input.specificIndex);

        const compact =
            options.compact === true;

        const showAddSpecific =
            options.showAddSpecific !== false &&
            !!config?.supportedTypes?.includes('specific');

        // A new Specific has no Task row yet. Expose its first Task action
        // here, while reusing the existing Task dialog and cloud save path.
        const showAddTask =
            options.showAddTask !== false &&
            !!config?.supportedTypes?.includes('task') &&
            resolveTaskParentType(config) === 'specific';

        const plusButtonClass =
            compact
                ? 'msm-inline-task-button is-compact'
                : 'msm-inline-task-button';

        return `
            <span class="msm-inline-structure-actions no-print">
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit specific component"
                        onclick="maintenanceStructureManager.openEditDialog('${escapeHtml(id)}',{type:'specific',articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
                ${showAddSpecific ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add specific component"
                            onclick="maintenanceStructureManager.openQuickAddDialog('${escapeHtml(id)}','specific',{articleIndex:${articleIndex},componentIndex:${componentIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        Specific
                    </button>
                ` : ''}
                ${showAddTask ? `
                    <button type="button"
                            class="${plusButtonClass}"
                            title="Add task under this specific component"
                            onclick="maintenanceStructureManager.openQuickTaskDialog('${escapeHtml(id)}',{articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        Task
                    </button>
                ` : ''}
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete specific component"
                        onclick="maintenanceStructureManager.deleteInlineItem('${escapeHtml(id)}',{type:'specific',articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </span>
        `;
    }

    function renderInlineTaskActions(
        planId,
        input = {}
    ) {
        ensureStyle();
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!canManage(id)) {
            return '';
        }

        const config = getConfig(id);
        const articleIndex =
            Number(input.articleIndex);
        const componentIndex =
            Number(input.componentIndex);
        const specificIndex =
            Number(input.specificIndex);
        const taskIndex =
            Number(input.taskIndex);

        return `
            <span class="msm-inline-structure-actions no-print">
                <button type="button"
                        class="msm-inline-icon-button"
                        title="Edit task"
                        onclick="maintenanceStructureManager.openEditDialog('${escapeHtml(id)}',{type:'task',articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex},taskIndex:${taskIndex}})">
                    <i class="fa-solid fa-pen"></i>
                </button>
                ${config?.supportedTypes?.includes('task') ? `
                    <button type="button"
                            class="msm-inline-task-button"
                            title="Add task to the same component"
                            onclick="maintenanceStructureManager.openQuickTaskDialog('${escapeHtml(id)}',{articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex}})">
                        <i class="fa-solid fa-plus"></i>
                        Task
                    </button>
                ` : ''}
                <button type="button"
                        class="msm-inline-icon-button is-danger"
                        title="Delete task"
                        onclick="maintenanceStructureManager.deleteInlineItem('${escapeHtml(id)}',{type:'task',articleIndex:${articleIndex},componentIndex:${componentIndex},specificIndex:${specificIndex},taskIndex:${taskIndex}})">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </span>
        `;
    }

    function normalizeInlineMatchText(value = '') {
        return String(value ?? '')
            .replace(/\u00a0/g, ' ')
            .replace(/[•·]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function getInlineCellMatchText(cell) {
        if (!cell) return '';

        const clone = cell.cloneNode(true);

        clone.querySelectorAll(
            '.msm-inline-structure-actions,.msm-auto-inline-host,script,style,button'
        ).forEach(node => node.remove());

        const values = Array.from(
            cell.querySelectorAll('input,textarea,select')
        )
            .map(node => {
                if (node.tagName === 'SELECT') {
                    return node.options?.[node.selectedIndex]?.text || '';
                }
                return node.value || '';
            })
            .filter(Boolean);

        return normalizeInlineMatchText(
            [clone.textContent || '', ...values].join(' ')
        );
    }

    function buildInlineDescriptors(config) {
        const hierarchy = getHierarchy(config.id);
        const descriptors = [];
        const supported = config.supportedTypes || [];
        const taskParentType = resolveTaskParentType(config);

        hierarchy.forEach(article => {
            if (supported.includes('article')) {
                descriptors.push({
                    type: 'article',
                    label: article.label,
                    input: {
                        articleIndex: article.articleIndex
                    }
                });
            }

            if (taskParentType === 'article' && supported.includes('task')) {
                (article.tasks || []).forEach(task => {
                    descriptors.push({
                        type: 'task',
                        label: task.label,
                        input: {
                            articleIndex: article.articleIndex,
                            componentIndex: -1,
                            specificIndex: -1,
                            taskIndex: task.taskIndex
                        }
                    });
                });
            }

            (article.components || []).forEach(component => {
                if (supported.includes('general')) {
                    descriptors.push({
                        type: 'general',
                        label: component.label,
                        input: {
                            articleIndex: article.articleIndex,
                            componentIndex: component.componentIndex
                        }
                    });
                }

                if (taskParentType === 'general' && supported.includes('task')) {
                    (component.tasks || []).forEach(task => {
                        descriptors.push({
                            type: 'task',
                            label: task.label,
                            input: {
                                articleIndex: article.articleIndex,
                                componentIndex: component.componentIndex,
                                specificIndex: -1,
                                taskIndex: task.taskIndex
                            }
                        });
                    });
                }

                (component.specifics || []).forEach(specific => {
                    if (supported.includes('specific')) {
                        descriptors.push({
                            type: 'specific',
                            label: specific.label,
                            input: {
                                articleIndex: article.articleIndex,
                                componentIndex: component.componentIndex,
                                specificIndex: specific.specificIndex
                            }
                        });
                    }

                    if (taskParentType === 'specific' && supported.includes('task')) {
                        (specific.tasks || []).forEach(task => {
                            descriptors.push({
                                type: 'task',
                                label: task.label,
                                input: {
                                    articleIndex: article.articleIndex,
                                    componentIndex: component.componentIndex,
                                    specificIndex: specific.specificIndex,
                                    taskIndex: task.taskIndex
                                }
                            });
                        });
                    }
                });
            });
        });

        return descriptors;
    }

    function renderInlineDescriptorActions(
        config,
        descriptor
    ) {
        const type = descriptor?.type;
        const input = descriptor?.input || {};
        const taskParentType = resolveTaskParentType(config);

        if (type === 'article') {
            return renderInlineArticleActions(
                config.id,
                input,
                {
                    compact: true,
                    showAddArticle:
                        config.supportedTypes.includes('article'),
                    showAddTask:
                        taskParentType === 'article' &&
                        config.supportedTypes.includes('task')
                }
            );
        }

        if (type === 'general') {
            return renderInlineComponentActions(
                config.id,
                input,
                {
                    compact: true,
                    showAddGeneral:
                        config.supportedTypes.includes('general'),
                    showAddTask:
                        taskParentType === 'general' &&
                        config.supportedTypes.includes('task')
                }
            );
        }

        if (type === 'specific') {
            return renderInlineSpecificActions(
                config.id,
                input,
                {
                    compact: true,
                    showAddSpecific:
                        config.supportedTypes.includes('specific')
                }
            );
        }

        if (type === 'task') {
            return renderInlineTaskActions(
                config.id,
                input
            );
        }

        return '';
    }

    function decoratePlanInlineActions(
        planId,
        options = {}
    ) {
        const id = String(planId || activePlanId || '').trim();
        const config = getConfig(id);

        if (!config || !canManage(id)) {
            return {
                success: false,
                decorated: 0,
                reason: 'unavailable'
            };
        }

        const root =
            options.root ||
            (
                options.rootSelector
                    ? document.querySelector(options.rootSelector)
                    : null
            ) ||
            (
                config.metadata?.structureRootSelector
                    ? document.querySelector(
                        config.metadata.structureRootSelector
                    )
                    : null
            ) ||
            document.getElementById('maintenance-form-display');

        if (!root) {
            return {
                success: false,
                decorated: 0,
                reason: 'root-not-found'
            };
        }

        root.querySelectorAll(
            `.msm-auto-inline-host[data-msm-auto-plan="${CSS.escape(id)}"]`
        ).forEach(node => node.remove());

        const cells = Array.from(
            root.querySelectorAll('tbody td,tbody th')
        ).filter(cell =>
            !cell.closest('.msm-dialog') &&
            !cell.closest('[data-maintenance-structure-plan]')
        );

        if (!cells.length) {
            return {
                success: false,
                decorated: 0,
                reason: 'cells-not-found'
            };
        }

        const descriptors =
            buildInlineDescriptors(config)
                .filter(item =>
                    normalizeInlineMatchText(item.label)
                );

        const used = new Set();
        let cursor = 0;
        let decorated = 0;

        const claimCell = label => {
            const target = normalizeInlineMatchText(label);
            if (!target) return null;

            const isMatch = cell => {
                const candidate = getInlineCellMatchText(cell);
                if (!candidate) return false;

                if (candidate === target) return true;

                if (
                    candidate.startsWith(`${target} `) &&
                    candidate.length <= target.length + 60
                ) {
                    return true;
                }

                return false;
            };

            for (let index = cursor; index < cells.length; index += 1) {
                if (used.has(cells[index])) continue;
                if (!isMatch(cells[index])) continue;

                used.add(cells[index]);
                cursor = index + 1;
                return cells[index];
            }

            for (let index = 0; index < cursor; index += 1) {
                if (used.has(cells[index])) continue;
                if (!isMatch(cells[index])) continue;

                used.add(cells[index]);
                return cells[index];
            }

            return null;
        };

        descriptors.forEach(descriptor => {
            const cell = claimCell(descriptor.label);
            if (!cell) return;

            // Daily and any plan already using explicit inline controls keep
            // their own exact renderer and are never decorated twice.
            if (
                cell.querySelector(
                    '.msm-inline-structure-actions'
                )
            ) {
                return;
            }

            const actionHtml =
                renderInlineDescriptorActions(
                    config,
                    descriptor
                );

            if (!actionHtml) return;

            const host =
                document.createElement('span');

            host.className =
                `msm-auto-inline-host msm-auto-${descriptor.type} no-print`;

            host.dataset.msmAutoPlan = id;
            host.dataset.msmAutoType = descriptor.type;
            host.innerHTML = actionHtml;

            cell.classList.add(
                'msm-auto-decorated-cell'
            );

            cell.appendChild(host);
            decorated += 1;
        });

        return {
            success: true,
            decorated,
            total: descriptors.length
        };
    }

    function scheduleInlineDecoration(
        planId,
        options = {}
    ) {
        const id = String(planId || activePlanId || '').trim();
        if (!id) return false;

        const previous = inlineDecorationTimers.get(id);
        if (previous) {
            window.clearTimeout(previous);
        }

        let attempts = 0;

        const run = () => {
            attempts += 1;

            const result =
                decoratePlanInlineActions(
                    id,
                    options
                );

            if (
                result?.success ||
                attempts >= 8
            ) {
                inlineDecorationTimers.delete(id);
                return;
            }

            const timer =
                window.setTimeout(
                    run,
                    60
                );

            inlineDecorationTimers.set(
                id,
                timer
            );
        };

        const timer =
            window.setTimeout(
                () => {
                    window.requestAnimationFrame(run);
                },
                0
            );

        inlineDecorationTimers.set(id, timer);
        return true;
    }

    function openAddDialog(planId) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) {
            return false;
        }

        if (!canManage(id)) {
            return false;
        }

        if (addDialog) {
            addDialog.remove();
            addDialog = null;
        }

        addDialog =
            createBaseDialog(
                'maintenance-structure-manager-add-dialog',
                'Add Maintenance Item',
                'Add a new Article, General Component, Specific Component, or Task.',
                'Add Item',
                false
            );

        bindHierarchyDialog(
            addDialog,
            id,
            {
                isDelete: false
            }
        );

        addDialog.showModal();
        return true;
    }

    function openDeleteDialog(planId) {
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!setActivePlan(id)) {
            return false;
        }

        if (!canManage(id)) {
            return false;
        }

        if (deleteDialog) {
            deleteDialog.remove();
            deleteDialog = null;
        }

        deleteDialog =
            createBaseDialog(
                'maintenance-structure-manager-delete-dialog',
                'Delete Maintenance Item',
                'Select an Article, General Component, Specific Component, or Task.',
                'Delete Item',
                true
            );

        bindHierarchyDialog(
            deleteDialog,
            id,
            {
                isDelete: true
            }
        );

        deleteDialog.showModal();
        return true;
    }

    function renderButtons(planId, options = {}) {
        ensureStyle();
        const id =
            String(
                planId ||
                activePlanId ||
                ''
            ).trim();

        if (!canManage(id)) {
            return '';
        }

        const addLabel =
            escapeHtml(
                options.addLabel ||
                'Add Maintenance Item'
            );

        const deleteLabel =
            escapeHtml(
                options.deleteLabel ||
                'Delete Item'
            );

        scheduleInlineDecoration(id);

        return `
            <div class="msm-inline-actions no-print"
                 data-maintenance-structure-plan="${escapeHtml(id)}"
                 style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <button type="button"
                        onclick="maintenanceStructureManager.openAddDialog('${escapeHtml(id)}')"
                        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-blue-600 bg-blue-600 px-4 text-xs font-bold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2">
                    <i class="fa-solid fa-plus"></i>
                    ${addLabel}
                </button>
                <button type="button"
                        onclick="maintenanceStructureManager.openDeleteDialog('${escapeHtml(id)}')"
                        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-4 text-xs font-bold text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-300 focus:ring-offset-2">
                    <i class="fa-solid fa-trash"></i>
                    ${deleteLabel}
                </button>
            </div>
        `;
    }

    function closeDialogs() {
        if (
            addDialog?.open
        ) {
            addDialog.close();
        }

        if (
            deleteDialog?.open
        ) {
            deleteDialog.close();
        }

        if (
            editDialog?.open
        ) {
            editDialog.close();
        }

        if (
            quickTaskDialog?.open
        ) {
            quickTaskDialog.close();
        }

        if (
            quickAddDialog?.open
        ) {
            quickAddDialog.close();
        }
    }

    function reset() {
        closeDialogs();

        addDialog?.remove();
        deleteDialog?.remove();
        editDialog?.remove();
        quickTaskDialog?.remove();
        quickAddDialog?.remove();

        addDialog = null;
        deleteDialog = null;
        editDialog = null;
        quickTaskDialog = null;
        quickAddDialog = null;
        activePlanId = '';
        registry.clear();

        inlineDecorationTimers.forEach(timer => {
            window.clearTimeout(timer);
        });
        inlineDecorationTimers.clear();

        return true;
    }

    return {
        version:
            VERSION,

        registerPlan,
        unregisterPlan,
        hasPlan,
        getRegisteredPlans,
        getPlanSnapshot,
        getHierarchy,

        setActivePlan,
        getActivePlanId,
        canManage,

        addItem,
        editItem,
        deleteItem,
        deleteInlineItem,
        softDelete,
        restoreItem,
        isDeleted,

        openAddDialog,
        openDeleteDialog,
        openEditDialog,
        openQuickAddDialog,
        openQuickTaskDialog,
        renderButtons,
        renderInlineArticleActions,
        renderInlineComponentActions,
        renderInlineSpecificActions,
        renderInlineTaskActions,
        decoratePlanInlineActions,
        scheduleInlineDecoration,
        closeDialogs,

        getDefaultStructureAdapter,
        normalizeHierarchyLevels,
        resolveTaskParentType,
        getItemStableId,
        ensureItemStableId,
        createStableId,
        reset
    };
})();




